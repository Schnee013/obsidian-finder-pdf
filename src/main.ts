import { FileSystemAdapter, getLanguage, Notice, Platform, Plugin, TFile } from 'obsidian';
import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, sep } from 'node:path';
import { markdownPath, savePdf } from './files.ts';
import { messagesFor } from './i18n.ts';
import { renderNative } from './native.ts';
import { FinderPdfSettingTab, type FinderPdfSettings } from './settings.ts';
import { defaultMenuLanguage, defaultServicesDir } from './workflow.ts';

export type UriAction = {
  action?: string;
  source?: string;
  sources?: string;
  cold?: string;
  [key: string]: unknown;
};
type UriDispatch = (params: UriAction) => void;

interface HideableApp {
  hide?: () => void;
}

interface HideableWindow {
  hide?: () => void;
  isDestroyed?: () => boolean;
}

interface HostWindow {
  OBS_ACT?: UriDispatch | UriAction;
  electron?: { remote?: { app?: HideableApp } };
  electronWindow?: HideableWindow;
  setTimeout: typeof setTimeout;
}

function isFinderPdfAction(value: unknown): value is UriAction {
  return typeof value === 'object' && value !== null && (value as UriAction).action === 'finder-pdf';
}

export function extractSources(params: UriAction): string[] {
  if (typeof params.sources === 'string') {
    try {
      const parsed: unknown = JSON.parse(params.sources);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string');
      }
    } catch {
      return [];
    }
  }
  return typeof params.source === 'string' ? [params.source] : [];
}

function normalizeSettings(raw: unknown, appLanguage: string): FinderPdfSettings {
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const menuLanguage = record.menuLanguage === 'en' || record.menuLanguage === 'zh'
    ? record.menuLanguage
    : defaultMenuLanguage(appLanguage);
  const hideOnLaunch = typeof record.hideOnLaunch === 'boolean' ? record.hideOnLaunch : true;
  return { menuLanguage, hideOnLaunch };
}

function hideWindowAfterLaunch(host: HostWindow, coldStart: boolean): void {
  try {
    if (coldStart && typeof host.electron?.remote?.app?.hide === 'function') {
      host.electron.remote.app.hide();
      return;
    }
    const currentWindow = host.electronWindow;
    if (currentWindow && !currentWindow.isDestroyed?.() && typeof currentWindow.hide === 'function') {
      currentWindow.hide();
    }
  } catch (error) {
    console.error('Finder PDF:', error);
  }
}

export default class FinderPdf extends Plugin {
  settings: FinderPdfSettings = normalizeSettings(null, 'en');
  private settingTab: FinderPdfSettingTab | null = null;
  private settingsReady: Promise<void> = Promise.resolve();
  private queue: Promise<unknown> = Promise.resolve();
  private stopped = false;

  onload(): void {
    this.settings = normalizeSettings(null, getLanguage());
    this.settingTab = new FinderPdfSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    if (!Platform.isMacOS) return;

    const host = window as unknown as HostWindow;
    let startupPending = true;
    let hidForLaunch = false;
    this.settingsReady = this.loadSettings();

    const maybeHideOnLaunch = (params: UriAction, launchedWindow: boolean) => {
      if (!launchedWindow || hidForLaunch) return;
      const coldStart = params.cold === '1';
      void this.settingsReady.then(() => {
        if (this.stopped || hidForLaunch || !this.settings.hideOnLaunch) return;
        hidForLaunch = true;
        hideWindowAfterLaunch(host, coldStart);
      });
    };

    // Hide as soon as settings load when Obsidian opened this vault for a Finder request.
    if (isFinderPdfAction(host.OBS_ACT)) {
      maybeHideOnLaunch(host.OBS_ACT, true);
    }

    const handle: UriDispatch = params => {
      const sources = extractSources(params);
      if (sources.length === 0) return;
      maybeHideOnLaunch(params, startupPending);
      this.app.workspace.onLayoutReady(() => {
        for (const source of sources) {
          this.queue = this.queue.then(async () => {
            if (this.stopped) return;
            try { await this.exportFile(source); }
            catch (error) {
              console.error('Finder PDF:', error);
              new Notice(`${messagesFor(getLanguage()).exportFailed}${error instanceof Error ? error.message : String(error)}`);
            }
          });
        }
      });
    };

    this.app.workspace.onLayoutReady(() => {
      host.setTimeout(() => { startupPending = false; }, 0);
    });

    this.registerObsidianProtocolHandler('finder-pdf', handle);

    // Obsidian focuses its window before invoking registered URI handlers.
    // Bypass that step only for our action, both before and after URI startup.
    let active = true;
    this.register(() => { active = false; });
    const intercept = (original: UriDispatch): UriDispatch => function (this: unknown, params) {
      if (active && params?.action === 'finder-pdf') handle(params);
      else original.call(this, params);
    };
    const protocol = (this.app.workspace as typeof this.app.workspace & {
      protocolHandler: { dispatch: UriDispatch };
    }).protocolHandler;
    const original = protocol.dispatch;
    const dispatch = intercept(original);
    protocol.dispatch = dispatch;
    this.register(() => {
      if (protocol.dispatch === dispatch) protocol.dispatch = original;
    });
    if (typeof host.OBS_ACT === 'function') {
      const previous = host.OBS_ACT;
      const receive = intercept(previous);
      host.OBS_ACT = receive;
      this.register(() => { if (host.OBS_ACT === receive) host.OBS_ACT = previous; });
    }
  }

  onunload(): void { this.stopped = true; }

  async loadSettings(): Promise<void> {
    const saved: unknown = await this.loadData();
    this.settings = normalizeSettings(saved, getLanguage());
    if (!this.stopped) this.settingTab?.update();
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  getVaultIdentifier(): string {
    const appId = (this.app as typeof this.app & { appId?: unknown }).appId;
    if (typeof appId === 'string' && appId.trim().length > 0) return appId.trim();
    return this.app.vault.getName();
  }

  getServicesDir(): string {
    return defaultServicesDir();
  }

  async exportFile(input: string): Promise<string> {
    const messages = messagesFor(getLanguage());
    const source = await markdownPath(input, messages);
    const physical = await realpath(source);
    const adapter = this.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) throw new Error(messages.localVaultOnly);
    const root = await realpath(adapter.getBasePath());
    const inside = relative(root, physical);
    const isInside = inside !== '..' && !inside.startsWith(`..${sep}`) && !isAbsolute(inside);
    // Obsidian 1.14.4 represents external files as file:<absolute native path>.
    const file = (isInside ? this.app.vault.getFileByPath(inside) : null)
      ?? this.app.vault.getFileByPath(`file:${physical}`);
    if (!(file instanceof TFile)) throw new Error(messages.cannotReadFile);
    return savePdf(source, path => renderNative(this.app, file, path, messages), messages);
  }
}

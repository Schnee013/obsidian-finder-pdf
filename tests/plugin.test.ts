import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'esbuild';

async function loadBundledPlugin(options: {
  dir: string;
  file?: object;
  savedData?: unknown;
  initialObsAct?: unknown;
  language?: string;
  onAppHide?: () => void;
  onWindowHide?: () => void;
  onElectronRequire?: () => void;
  bytes?: string;
  onRender?: (filepath: string) => void;
  onNotice?: (message: string) => void;
}) {
  const bytes = options.bytes ?? '%PDF-1.7\nnative export fixture\n%%EOF\n';
  const cleanups: (() => void)[] = [];
  const settingTabs: unknown[] = [];
  const registeredHandlers = new Map<string, (params: Record<string, unknown>) => void>();
  let layoutReady = false;
  const layoutCallbacks: (() => void)[] = [];
  let savedStore: unknown = options.savedData ?? null;

  class Plugin {
    app: unknown;
    manifest = { id: 'finder-pdf', version: '0.3.1' };
    constructor(app: unknown) { this.app = app; }
    register(fn: () => void) { cleanups.push(fn); }
    addSettingTab(tab: unknown) { settingTabs.push(tab); }
    registerObsidianProtocolHandler(action: string, cb: (params: Record<string, unknown>) => void) {
      registeredHandlers.set(action, cb);
    }
    async loadData() { return savedStore; }
    async saveData(data: unknown) { savedStore = data; }
  }
  let settingTabUpdates = 0;
  class PluginSettingTab {
    app: unknown;
    icon = '';
    containerEl = {};
    constructor(app: unknown, _plugin: unknown) { this.app = app; }
    update() { settingTabUpdates++; }
    getControlValue(_key: string): unknown { return undefined; }
    setControlValue(_key: string, _value: unknown): void {}
  }
  class Setting {}
  class Notice {
    constructor(message: string) { options.onNotice?.(message); }
  }
  class FileSystemAdapter { getBasePath() { return options.dir; } }
  class TFile {}
  const opened: Modal[] = [];
  class Modal { open() { opened.push(this); } }
  const originalOpen = Object.getOwnPropertyDescriptor(Modal.prototype, 'open');

  let renders = 0;
  let removals = 0;
  let prints = 0;
  let mathFinishes = 0;
  const styles: { id: string; textContent: string; parent: unknown }[] = [];
  const printDocument = {
    head: {},
    getElementById: (id: string) => styles.find(style => style.id === id),
    fonts: { ready: Promise.resolve() },
  };
  const container = {
    ownerDocument: printDocument,
    querySelector: (selector: string) => selector === 'mjx-container' ? {} : null,
  };
  const file = options.file ?? new TFile();
  class PdfModal extends Modal {
    file: TFile;
    containerEl = { remove() { removals++; } };
    constructor(f: TFile) { super(); this.file = f; }
    async print(_container: unknown, _component?: unknown, _includeName?: boolean) {
      assert.equal(this.file, file);
      prints++;
    }
    async printToPdf(opts: Record<string, unknown>) {
      assert.equal(opts.open, false);
      renders++;
      await this.print(container, {}, true);
      options.onRender?.(opts.filepath as string);
      await writeFile(opts.filepath as string, bytes);
    }
  }
  class MarkdownView {
    file!: TFile;
    printToPdf() {
      new Modal().open();
      new PdfModal(this.file).open();
    }
  }
  const obsidian = {
    Plugin, PluginSettingTab, Setting, Notice, FileSystemAdapter, TFile, Modal, MarkdownView,
    Platform: { isMacOS: true },
    getLanguage: () => options.language ?? 'en',
    finishRenderMath: async () => { mathFinishes++; },
  };
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('../src/main.ts', import.meta.url))],
    bundle: true, platform: 'node', format: 'cjs',
    external: ['obsidian', 'electron'], write: false,
  });
  const nodeRequire = createRequire(import.meta.url);
  const module = { exports: {} };
  const hostWindow: Record<string, unknown> = {
    setTimeout,
    OBS_ACT: options.initialObsAct,
    electron: options.onAppHide ? { remote: { app: { hide: options.onAppHide } } } : undefined,
    electronWindow: options.onWindowHide ? { hide: options.onWindowHide, isDestroyed: () => false } : undefined,
  };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    module, Buffer, console, window: hostWindow,
    document: {
      getElementById: () => ({
        id: 'MJX-CHTML-styles',
        sheet: { cssRules: [{ cssText: 'mjx-container { color: inherit; }' }] },
      }),
    },
    createEl(tag: string, opts: { parent: unknown }) {
      assert.equal(tag, 'style');
      assert.equal(opts.parent, printDocument.head);
      const style = { id: '', textContent: '', parent: opts.parent };
      styles.push(style);
      return style;
    },
    require(name: string) {
      if (name === 'obsidian') return obsidian;
      if (name === 'electron') {
        options.onElectronRequire?.();
        throw new Error('Unexpected Electron window or save dialog request');
      }
      return nodeRequire(name);
    },
  });

  const originalDispatches: Record<string, unknown>[] = [];
  const protocolHandler = {
    dispatch(params: Record<string, unknown>) {
      originalDispatches.push(params);
    },
  };
  const app = {
    appId: 'be94f1f65cc8933f',
    vault: {
      adapter: new FileSystemAdapter(),
      getName: () => 'Example Vault',
      getFileByPath: () => file,
      getConfig: () => ({}),
    },
    workspace: {
      protocolHandler,
      onLayoutReady(cb: () => void) {
        if (layoutReady) cb();
        else layoutCallbacks.push(cb);
      },
    },
  };
  const exported = module.exports as {
    default: new (app: unknown) => {
      onload(): void;
      onunload(): void;
      exportFile(source: string): Promise<string>;
      getVaultIdentifier(): string;
    };
  };
  const plugin = new exported.default(app);
  const triggerLayoutReady = () => {
    layoutReady = true;
    while (layoutCallbacks.length > 0) layoutCallbacks.shift()!();
  };
  return {
    plugin, app, hostWindow, protocolHandler, originalDispatches, settingTabs,
    cleanups, triggerLayoutReady, Modal, opened, originalOpen, styles, bytes,
    stats: () => ({ renders, removals, prints, mathFinishes, settingTabUpdates }),
  };
}

test('plugin exports numbered copies without requesting Electron dialogs or window focus', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'finder-pdf-plugin-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'Note.md');
  const target = join(dir, 'Note.pdf');
  await writeFile(source, '# Note');
  await writeFile(target, 'old PDF');

  let electronRequests = 0;
  const ctx = await loadBundledPlugin({
    dir,
    onElectronRequire: () => { electronRequests++; },
  });

  assert.equal(await ctx.plugin.exportFile(source), join(dir, 'Note(1).pdf'));
  assert.equal(await ctx.plugin.exportFile(source), join(dir, 'Note(2).pdf'));
  assert.equal(await readFile(target, 'utf8'), 'old PDF');
  assert.equal(await readFile(join(dir, 'Note(1).pdf'), 'utf8'), ctx.bytes);
  assert.equal(await readFile(join(dir, 'Note(2).pdf'), 'utf8'), ctx.bytes);
  assert.equal(await readFile(source, 'utf8'), '# Note');
  assert.equal(electronRequests, 0);
  assert.deepEqual(ctx.stats(), { renders: 2, removals: 2, prints: 2, mathFinishes: 2, settingTabUpdates: 0 });
  assert.equal(ctx.styles.length, 1);
  assert.equal(ctx.styles[0].textContent, 'mjx-container { color: inherit; }');
  assert.equal(ctx.opened.length, 2);
  assert.ok(ctx.opened.every(modal => modal.constructor === ctx.Modal));
  assert.deepEqual(Object.getOwnPropertyDescriptor(ctx.Modal.prototype, 'open'), ctx.originalOpen);
  assert.equal((await readdir(dir)).length, 4);
});

test('cold-start URI hides the app once and exports batched sources without quitting', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'finder-pdf-cold-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const first = join(dir, 'First.md');
  const second = join(dir, 'Second.md');
  await writeFile(first, '# First');
  await writeFile(second, '# Second');

  let appHides = 0;
  let windowHides = 0;
  const initialAction = {
    action: 'finder-pdf',
    cold: '1',
    sources: JSON.stringify([first, second]),
  };
  const ctx = await loadBundledPlugin({
    dir,
    initialObsAct: initialAction,
    onAppHide: () => { appHides++; },
    onWindowHide: () => { windowHides++; },
  });

  ctx.plugin.onload();
  assert.equal(ctx.settingTabs.length, 1);
  // Simulate Obsidian's registerUriHook() calling patched protocolHandler.dispatch.
  ctx.protocolHandler.dispatch(initialAction);
  ctx.triggerLayoutReady();
  await new Promise(resolve => setTimeout(resolve, 320));

  assert.equal(appHides, 1);
  assert.equal(windowHides, 0);
  assert.equal(ctx.originalDispatches.length, 0);
  assert.equal(await readFile(join(dir, 'First.pdf'), 'utf8'), ctx.bytes);
  assert.equal(await readFile(join(dir, 'Second.pdf'), 'utf8'), ctx.bytes);
});

test('newly opened vault window hides only itself, and warm-start URI never hides or focuses', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'finder-pdf-warm-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const note = join(dir, 'Note.md');
  await writeFile(note, '# Note');

  let appHides = 0;
  let windowHides = 0;
  const ctxNewWindow = await loadBundledPlugin({
    dir,
    initialObsAct: { action: 'finder-pdf', source: note },
    onAppHide: () => { appHides++; },
    onWindowHide: () => { windowHides++; },
  });
  ctxNewWindow.plugin.onload();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(appHides, 0);
  assert.equal(windowHides, 1);

  // Warm start: vault is already loaded before the Finder URI arrives.
  let warmAppHides = 0;
  let warmWindowHides = 0;
  const ctxWarm = await loadBundledPlugin({
    dir,
    onAppHide: () => { warmAppHides++; },
    onWindowHide: () => { warmWindowHides++; },
  });
  ctxWarm.plugin.onload();
  ctxWarm.triggerLayoutReady();
  await new Promise(resolve => setTimeout(resolve, 20));

  ctxWarm.protocolHandler.dispatch({ action: 'finder-pdf', source: note });
  ctxWarm.protocolHandler.dispatch({ action: 'open', file: 'Other' });
  await new Promise(resolve => setTimeout(resolve, 180));

  assert.equal(warmAppHides, 0);
  assert.equal(warmWindowHides, 0);
  assert.deepEqual(ctxWarm.originalDispatches, [{ action: 'open', file: 'Other' }]);
  assert.equal(await readFile(join(dir, 'Note.pdf'), 'utf8'), ctxWarm.bytes);
});

test('hideOnLaunch setting disables automatic hiding on cold start', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'finder-pdf-nohide-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let appHides = 0;
  const ctx = await loadBundledPlugin({
    dir,
    savedData: { menuLanguage: 'zh', hideOnLaunch: false },
    initialObsAct: { action: 'finder-pdf', cold: '1', source: join(dir, 'Note.md') },
    onAppHide: () => { appHides++; },
  });
  ctx.plugin.onload();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(appHides, 0);
  assert.equal(ctx.plugin.getVaultIdentifier(), 'be94f1f65cc8933f');
  assert.equal(ctx.stats().settingTabUpdates, 1);
});

test('setting tab exposes declarative definitions and uses setDestructive and update', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'finder-pdf-settings-test-'));
  const servicesDir = await mkdtemp(join(tmpdir(), 'finder-pdf-services-tab-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  t.after(() => rm(servicesDir, { recursive: true, force: true }));

  const notices: string[] = [];
  const ctx = await loadBundledPlugin({
    dir,
    onNotice: message => notices.push(message),
  });
  (ctx.plugin as unknown as { getServicesDir: () => string }).getServicesDir = () => servicesDir;
  ctx.plugin.onload();
  await new Promise(resolve => setTimeout(resolve, 20));

  const tab = ctx.settingTabs[0] as {
    getSettingDefinitions(): Array<{
      type?: string;
      heading?: string;
      items?: Array<{
        name: string;
        control?: { type: string; key: string };
        render?: (setting: unknown) => void;
      }>;
    }>;
    getControlValue(key: string): unknown;
    setControlValue(key: string, value: unknown): Promise<void>;
  };

  const groups = tab.getSettingDefinitions();
  assert.equal(groups.length, 2);
  assert.equal(groups[0].type, 'group');
  assert.equal(groups[1].type, 'group');
  assert.equal(tab.getControlValue('menuLanguage'), 'en');
  assert.equal(tab.getControlValue('hideOnLaunch'), true);

  const updatesBefore = ctx.stats().settingTabUpdates;
  await tab.setControlValue('menuLanguage', 'zh');
  assert.equal(tab.getControlValue('menuLanguage'), 'zh');
  assert.equal(ctx.stats().settingTabUpdates, updatesBefore + 1);

  await tab.setControlValue('hideOnLaunch', false);
  assert.equal(tab.getControlValue('hideOnLaunch'), false);

  type MockButton = {
    label: string;
    destructive: boolean;
    cta: boolean;
    click?: () => void;
  };
  const renderStatus = () => {
    const buttons: MockButton[] = [];
    const statusDef = tab.getSettingDefinitions()[0].items![0];
    statusDef.render!({
      setDesc() { return this; },
      addButton(cb: (btn: unknown) => void) {
        const record: MockButton = { label: '', destructive: false, cta: false };
        cb({
          setButtonText(text: string) { record.label = text; return this; },
          setDisabled() { return this; },
          setCta() { record.cta = true; return this; },
          setDestructive() { record.destructive = true; return this; },
          onClick(fn: () => void) { record.click = fn; return this; },
        });
        buttons.push(record);
        return this;
      },
    });
    return buttons;
  };

  // Install via status button -> triggers update() and creates the owned Chinese workflow.
  const initialButtons = renderStatus();
  assert.equal(initialButtons.length, 1);
  assert.equal(initialButtons[0].label, 'Install');
  initialButtons[0].click!();
  assert.equal((await readdir(servicesDir)).length, 1);

  // Re-render status -> Remove button uses setDestructive().
  const afterInstall = renderStatus();
  assert.equal(afterInstall.length, 2);
  assert.equal(afterInstall[1].label, 'Remove');
  assert.equal(afterInstall[1].destructive, true);
  afterInstall[1].click!();
  assert.equal((await readdir(servicesDir)).length, 0);
  assert.equal(notices.length, 2);
});

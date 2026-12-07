import {
  App,
  getLanguage,
  Notice,
  Platform,
  Plugin,
  PluginSettingTab,
  Setting,
  type SettingDefinitionItem,
} from 'obsidian';
import { formatMessage, messagesFor, type Messages } from './i18n.ts';
import {
  BUNDLE_IDENTIFIER,
  buildShellScript,
  defaultMenuLanguage,
  inspectInstalledWorkflows,
  installWorkflow,
  SYSTEM_SETTINGS_URL,
  uninstallWorkflows,
  workflowPath,
  type MenuLanguage,
  type OwnedWorkflowEntry,
} from './workflow.ts';

export interface FinderPdfSettings {
  menuLanguage: MenuLanguage;
  hideOnLaunch: boolean;
}

type FinderPdfSettingKey = keyof FinderPdfSettings;

export interface FinderPdfSettingsHost extends Plugin {
  settings: FinderPdfSettings;
  saveSettings(): Promise<void>;
  getVaultIdentifier(): string;
  getServicesDir(): string;
}

interface QuickActionViewState {
  vaultId: string;
  servicesDir: string;
  targetPath: string;
  version: string;
  language: MenuLanguage;
  ownedEntries: OwnedWorkflowEntry[];
  statusText: string;
  primaryLabel: string;
  highlightPrimary: boolean;
  blocked: boolean;
}

export class FinderPdfSettingTab extends PluginSettingTab {
  private readonly plugin: FinderPdfSettingsHost;

  constructor(app: App, plugin: FinderPdfSettingsHost) {
    super(app, plugin);
    this.plugin = plugin;
    this.icon = 'file-down';
  }

  private describeQuickAction(messages: Messages): QuickActionViewState {
    const language = this.plugin.settings.menuLanguage;
    const vaultId = this.plugin.getVaultIdentifier();
    const vaultName = this.app.vault.getName();
    const vaultLabel = vaultId === vaultName
      ? vaultName
      : formatMessage(messages.settingsVaultLabel, { name: vaultName, id: vaultId });
    const servicesDir = this.plugin.getServicesDir();
    const targetPath = workflowPath(language, servicesDir);
    const version = this.plugin.manifest.version;
    const inspection = inspectInstalledWorkflows(servicesDir);

    const ownedEntries = inspection.entries.filter(
      (entry): entry is OwnedWorkflowEntry => entry.kind === 'owned',
    );
    const targetForeign = inspection.entries.find(
      entry => entry.kind === 'foreign' && entry.language === language,
    );
    const targetOwned = ownedEntries.find(entry => entry.language === language);
    const otherOwned = ownedEntries.find(entry => entry.language !== language);

    const reasons: string[] = [];
    if (targetOwned) {
      if (targetOwned.version !== version) {
        reasons.push(formatMessage(messages.settingsReasonVersion, { version }));
      }
      if (targetOwned.vault !== vaultId && targetOwned.vault !== vaultName) {
        reasons.push(formatMessage(messages.settingsReasonVault, { vault: vaultLabel }));
      }
      if (otherOwned) {
        reasons.push(messages.settingsReasonDuplicate);
      }
    } else if (otherOwned) {
      reasons.push(messages.settingsReasonLanguage);
      if (otherOwned.version !== version) {
        reasons.push(formatMessage(messages.settingsReasonVersion, { version }));
      }
      if (otherOwned.vault !== vaultId && otherOwned.vault !== vaultName) {
        reasons.push(formatMessage(messages.settingsReasonVault, { vault: vaultLabel }));
      }
    }

    let statusText: string;
    let primaryLabel: string;
    let blocked = false;
    if (inspection.servicesDirUnsafe) {
      statusText = messages.servicesDirUnsafe;
      primaryLabel = messages.settingsActionInstall;
      blocked = true;
    } else if (targetForeign) {
      statusText = formatMessage(messages.settingsStatusForeign, { path: targetForeign.path });
      primaryLabel = messages.settingsActionInstall;
      blocked = true;
    } else if (targetOwned && reasons.length === 0) {
      statusText = formatMessage(messages.settingsStatusUpToDate, {
        version: targetOwned.version ?? version,
        vault: vaultLabel,
        path: targetOwned.path,
      });
      primaryLabel = messages.settingsActionReinstall;
    } else if (targetOwned || otherOwned) {
      const current = targetOwned ?? otherOwned;
      statusText = formatMessage(messages.settingsStatusNeedsUpdate, {
        installedVersion: current?.version ?? messages.settingsUnknown,
        reason: reasons.join(messages.settingsReasonSeparator),
        path: current?.path ?? targetPath,
      });
      primaryLabel = messages.settingsActionUpdate;
    } else {
      statusText = messages.settingsStatusNotInstalled;
      primaryLabel = messages.settingsActionInstall;
    }

    return {
      vaultId,
      servicesDir,
      targetPath,
      version,
      language,
      ownedEntries,
      statusText,
      primaryLabel,
      highlightPrimary: !targetOwned || reasons.length > 0,
      blocked,
    };
  }

  getSettingDefinitions(): SettingDefinitionItem<FinderPdfSettingKey>[] {
    const appLanguage = getLanguage();
    const messages = messagesFor(appLanguage);

    if (!Platform.isMacOS) {
      return [{
        name: messages.settingsQuickActionHeading,
        desc: messages.settingsMacOnly,
        searchable: false,
      }];
    }

    const initialState = this.describeQuickAction(messages);

    return [
      {
        type: 'group',
        heading: messages.settingsQuickActionHeading,
        items: [
          {
            name: messages.settingsStatusName,
            desc: initialState.statusText,
            aliases: ['Finder', 'workflow', 'Quick Action', 'Services'],
            render: (setting: Setting) => {
              const currentMessages = messagesFor(getLanguage());
              const state = this.describeQuickAction(currentMessages);
              setting.setDesc(state.statusText);
              setting.addButton(button => {
                button.setButtonText(state.primaryLabel).setDisabled(state.blocked);
                if (state.highlightPrimary) button.setCta();
                button.onClick(() => {
                  try {
                    const result = installWorkflow({
                      vault: state.vaultId,
                      language: state.language,
                      version: state.version,
                      servicesDir: state.servicesDir,
                      messages: currentMessages,
                    });
                    const wasUpdate = result.replaced || result.removedOtherLanguages.length > 0;
                    new Notice(wasUpdate ? currentMessages.workflowUpdatedNotice : currentMessages.workflowInstalledNotice);
                  } catch (error) {
                    console.error('Finder PDF:', error);
                    new Notice(`${currentMessages.workflowInstallFailed}${error instanceof Error ? error.message : String(error)}`);
                  }
                  this.update();
                });
              });

              if (state.ownedEntries.length > 0) {
                setting.addButton(button => {
                  button
                    .setButtonText(currentMessages.settingsActionRemove)
                    .setDestructive()
                    .onClick(() => {
                      try {
                        const removed = uninstallWorkflows(state.servicesDir, currentMessages);
                        new Notice(removed.length > 0 ? currentMessages.workflowRemovedNotice : currentMessages.workflowNothingToRemove);
                      } catch (error) {
                        console.error('Finder PDF:', error);
                        new Notice(`${currentMessages.workflowRemoveFailed}${error instanceof Error ? error.message : String(error)}`);
                      }
                      this.update();
                    });
                });
              }
            },
          },
          {
            name: messages.settingsLanguageName,
            desc: messages.settingsLanguageDesc,
            control: {
              type: 'dropdown',
              key: 'menuLanguage',
              defaultValue: defaultMenuLanguage(appLanguage),
              options: {
                en: messages.settingsLanguageEn,
                zh: messages.settingsLanguageZh,
              },
            },
          },
          {
            name: messages.settingsEnableMacName,
            desc: messages.settingsEnableMacDesc,
            render: (setting: Setting) => {
              const currentMessages = messagesFor(getLanguage());
              setting.addButton(button => {
                button.setButtonText(currentMessages.settingsOpenSystemSettings).onClick(() => {
                  window.open(SYSTEM_SETTINGS_URL, '_external');
                });
              });
            },
          },
          {
            name: messages.settingsPreviewSummary,
            searchable: false,
            render: (setting: Setting) => {
              const currentMessages = messagesFor(getLanguage());
              const vaultId = this.plugin.getVaultIdentifier();
              const targetPath = workflowPath(this.plugin.settings.menuLanguage, this.plugin.getServicesDir());
              setting.setName('');
              setting.settingEl.addClass('finder-pdf-preview-row');
              const preview = setting.descEl.createEl('details', { cls: 'finder-pdf-preview' });
              preview.createEl('summary', { text: currentMessages.settingsPreviewSummary });
              preview.createEl('p', {
                cls: 'setting-item-description finder-pdf-preview-meta',
                text: formatMessage(currentMessages.settingsPreviewMeta, {
                  path: targetPath,
                  bundleId: BUNDLE_IDENTIFIER,
                }),
              });
              const pre = preview.createEl('pre', { cls: 'finder-pdf-preview-code' });
              pre.createEl('code', { text: buildShellScript(vaultId, currentMessages).trimEnd() });
              return () => {
                preview.remove();
                setting.settingEl.removeClass('finder-pdf-preview-row');
              };
            },
          },
        ],
      },
      {
        type: 'group',
        heading: messages.settingsWindowHeading,
        items: [
          {
            name: messages.settingsHideOnLaunchName,
            desc: messages.settingsHideOnLaunchDesc,
            control: {
              type: 'toggle',
              key: 'hideOnLaunch',
              defaultValue: true,
            },
          },
        ],
      },
    ];
  }

  getControlValue(key: string): unknown {
    if (key === 'menuLanguage') return this.plugin.settings.menuLanguage;
    if (key === 'hideOnLaunch') return this.plugin.settings.hideOnLaunch;
    return super.getControlValue(key);
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    if (key === 'menuLanguage') {
      this.plugin.settings.menuLanguage = value === 'zh' ? 'zh' : 'en';
      await this.plugin.saveSettings();
      this.update();
      return;
    }
    if (key === 'hideOnLaunch') {
      this.plugin.settings.hideOnLaunch = Boolean(value);
      await this.plugin.saveSettings();
      return;
    }
    await super.setControlValue(key, value);
  }
}

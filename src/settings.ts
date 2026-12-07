import { App, getLanguage, Notice, Platform, Plugin, PluginSettingTab, Setting } from 'obsidian';
import { formatMessage, messagesFor } from './i18n.ts';
import {
  BUNDLE_IDENTIFIER,
  buildShellScript,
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

export interface FinderPdfSettingsHost extends Plugin {
  settings: FinderPdfSettings;
  saveSettings(): Promise<void>;
  getVaultIdentifier(): string;
  getServicesDir(): string;
}

export class FinderPdfSettingTab extends PluginSettingTab {
  private readonly plugin: FinderPdfSettingsHost;

  constructor(app: App, plugin: FinderPdfSettingsHost) {
    super(app, plugin);
    this.plugin = plugin;
    this.icon = 'file-down';
  }

  display(): void {
    const { containerEl } = this;
    const messages = messagesFor(getLanguage());
    containerEl.empty();

    if (!Platform.isMacOS) {
      containerEl.createEl('p', { text: messages.settingsMacOnly, cls: 'setting-item-description' });
      return;
    }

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

    new Setting(containerEl).setName(messages.settingsQuickActionHeading).setHeading();

    const statusSetting = new Setting(containerEl)
      .setName(messages.settingsStatusName)
      .setDesc(statusText)
      .addButton(button => {
        button.setButtonText(primaryLabel).setDisabled(blocked);
        if (!targetOwned || reasons.length > 0) button.setCta();
        button.onClick(() => {
          try {
            const result = installWorkflow({
              vault: vaultId,
              language: this.plugin.settings.menuLanguage,
              version,
              servicesDir,
              messages,
            });
            const wasUpdate = result.replaced || result.removedOtherLanguages.length > 0;
            new Notice(wasUpdate ? messages.workflowUpdatedNotice : messages.workflowInstalledNotice);
          } catch (error) {
            console.error('Finder PDF:', error);
            new Notice(`${messages.workflowInstallFailed}${error instanceof Error ? error.message : String(error)}`);
          }
          this.display();
        });
      });

    if (ownedEntries.length > 0) {
      statusSetting.addButton(button => {
        button
          .setButtonText(messages.settingsActionRemove)
          .setWarning()
          .onClick(() => {
            try {
              const removed = uninstallWorkflows(servicesDir, messages);
              new Notice(removed.length > 0 ? messages.workflowRemovedNotice : messages.workflowNothingToRemove);
            } catch (error) {
              console.error('Finder PDF:', error);
              new Notice(`${messages.workflowRemoveFailed}${error instanceof Error ? error.message : String(error)}`);
            }
            this.display();
          });
      });
    }

    new Setting(containerEl)
      .setName(messages.settingsLanguageName)
      .setDesc(messages.settingsLanguageDesc)
      .addDropdown(dropdown => {
        dropdown
          .addOption('en', messages.settingsLanguageEn)
          .addOption('zh', messages.settingsLanguageZh)
          .setValue(language)
          .onChange(async value => {
            this.plugin.settings.menuLanguage = value === 'zh' ? 'zh' : 'en';
            await this.plugin.saveSettings();
            this.display();
          });
      });

    new Setting(containerEl)
      .setName(messages.settingsEnableMacName)
      .setDesc(messages.settingsEnableMacDesc)
      .addButton(button => {
        button.setButtonText(messages.settingsOpenSystemSettings).onClick(() => {
          window.open(SYSTEM_SETTINGS_URL, '_external');
        });
      });

    const preview = containerEl.createEl('details', { cls: 'finder-pdf-preview' });
    preview.createEl('summary', { text: messages.settingsPreviewSummary });
    preview.createEl('p', {
      cls: 'setting-item-description finder-pdf-preview-meta',
      text: formatMessage(messages.settingsPreviewMeta, {
        path: targetPath,
        bundleId: BUNDLE_IDENTIFIER,
      }),
    });
    const pre = preview.createEl('pre', { cls: 'finder-pdf-preview-code' });
    pre.createEl('code', { text: buildShellScript(vaultId, messages).trimEnd() });

    new Setting(containerEl).setName(messages.settingsWindowHeading).setHeading();

    new Setting(containerEl)
      .setName(messages.settingsHideOnLaunchName)
      .setDesc(messages.settingsHideOnLaunchDesc)
      .addToggle(toggle => {
        toggle.setValue(this.plugin.settings.hideOnLaunch).onChange(async value => {
          this.plugin.settings.hideOnLaunch = value;
          await this.plugin.saveSettings();
        });
      });
  }
}

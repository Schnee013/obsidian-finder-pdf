import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { messagesFor, type Messages } from './i18n.ts';

export type MenuLanguage = 'en' | 'zh';

export const BUNDLE_IDENTIFIER = 'community.finder-pdf.quick-action';
export const SYSTEM_SETTINGS_URL = 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension';

export const MENU_NAMES: Readonly<Record<MenuLanguage, string>> = {
  en: 'Export PDF with Obsidian',
  zh: '用 Obsidian 导出 PDF',
};

const LANGUAGES: readonly MenuLanguage[] = ['en', 'zh'];

export interface OwnedWorkflowEntry {
  kind: 'owned';
  language: MenuLanguage;
  path: string;
  version: string | null;
  region: string | null;
  vault: string | null;
  menuName: string | null;
}

export interface ForeignWorkflowEntry {
  kind: 'foreign';
  language: MenuLanguage;
  path: string;
}

export type WorkflowEntry = OwnedWorkflowEntry | ForeignWorkflowEntry;

export interface WorkflowInspection {
  servicesDir: string;
  servicesDirUnsafe: boolean;
  entries: WorkflowEntry[];
}

export interface InstallWorkflowOptions {
  vault: string;
  language: MenuLanguage;
  version: string;
  servicesDir?: string;
  messages?: Messages;
  uuids?: readonly [string, string, string];
}

export interface InstallWorkflowResult {
  path: string;
  replaced: boolean;
  removedOtherLanguages: string[];
}

export function defaultMenuLanguage(appLanguage = 'en'): MenuLanguage {
  return /^zh(?:[-_]|$)/i.test(appLanguage) ? 'zh' : 'en';
}

export function defaultServicesDir(home = homedir()): string {
  return join(home, 'Library', 'Services');
}

export function workflowPath(language: MenuLanguage, servicesDir = defaultServicesDir()): string {
  return join(resolve(servicesDir), `${MENU_NAMES[language]}.workflow`);
}

/** RFC 3986 percent-encoding matching Python's urllib.parse.quote(value, safe=''). */
export function encodeQueryValue(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function validateVault(vault: string, messages: Messages): string {
  if (!vault || vault.trim().length === 0 || vault.includes('\0') || /[\r\n]/.test(vault)) {
    throw new Error(messages.invalidVault);
  }
  return vault;
}

/** Build the Automator /bin/zsh script run when the user selects Markdown files in Finder. */
export function buildShellScript(vault: string, messages: Messages = messagesFor()): string {
  const encodedVault = encodeQueryValue(validateVault(vault, messages));
  return [
    'set -eu',
    'cold=0',
    'if ! /usr/bin/pgrep -x Obsidian >/dev/null 2>&1; then',
    '  cold=1',
    'fi',
    'files=()',
    'for selected_file in "$@"; do',
    '  case "$selected_file" in',
    '    *.[mM][dD]|*.[mM][aA][rR][kK][dD][oO][wW][nN]) files+=("$selected_file") ;;',
    '  esac',
    'done',
    '[ "${#files[@]}" -gt 0 ] || exit 0',
    'if [ "$cold" -eq 1 ] && [ "${#files[@]}" -gt 1 ]; then',
    '  encoded_list=$(/usr/bin/osascript -l JavaScript -e \'function run(argv) { return encodeURIComponent(JSON.stringify(argv)); }\' "${files[@]}")',
    `  /usr/bin/open -g -j -a Obsidian "obsidian://finder-pdf?vault=${encodedVault}&sources=\${encoded_list}&cold=1"`,
    'elif [ "$cold" -eq 1 ]; then',
    '  for selected_file in "${files[@]}"; do',
    '    encoded_file=$(/usr/bin/osascript -l JavaScript -e \'function run(argv) { return encodeURIComponent(argv[0]); }\' "$selected_file")',
    `    /usr/bin/open -g -j -a Obsidian "obsidian://finder-pdf?vault=${encodedVault}&source=\${encoded_file}&cold=1"`,
    '  done',
    'else',
    '  for selected_file in "${files[@]}"; do',
    '    encoded_file=$(/usr/bin/osascript -l JavaScript -e \'function run(argv) { return encodeURIComponent(argv[0]); }\' "$selected_file")',
    `    /usr/bin/open -g -a Obsidian "obsidian://finder-pdf?vault=${encodedVault}&source=\${encoded_file}"`,
    '  done',
    'fi',
    '',
  ].join('\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function wrapPlist(body: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    body,
    '</plist>',
    '',
  ].join('\n');
}

/** Build Contents/Info.plist for the Finder Quick Action bundle. */
export function buildInfoPlist(language: MenuLanguage, version: string): string {
  const menuName = escapeXml(MENU_NAMES[language]);
  return wrapPlist([
    '<dict>',
    '\t<key>CFBundleDevelopmentRegion</key>',
    `\t<string>${escapeXml(language)}</string>`,
    '\t<key>CFBundleIdentifier</key>',
    `\t<string>${BUNDLE_IDENTIFIER}</string>`,
    '\t<key>CFBundleName</key>',
    '\t<string>Finder PDF</string>',
    '\t<key>CFBundleShortVersionString</key>',
    `\t<string>${escapeXml(version)}</string>`,
    '\t<key>NSServices</key>',
    '\t<array>',
    '\t\t<dict>',
    '\t\t\t<key>NSIconName</key>',
    '\t\t\t<string>NSActionTemplate</string>',
    '\t\t\t<key>NSMenuItem</key>',
    '\t\t\t<dict>',
    '\t\t\t\t<key>default</key>',
    `\t\t\t\t<string>${menuName}</string>`,
    '\t\t\t</dict>',
    '\t\t\t<key>NSMessage</key>',
    '\t\t\t<string>runWorkflowAsService</string>',
    '\t\t\t<key>NSRequiredContext</key>',
    '\t\t\t<dict>',
    '\t\t\t\t<key>NSApplicationIdentifier</key>',
    '\t\t\t\t<string>com.apple.finder</string>',
    '\t\t\t</dict>',
    '\t\t\t<key>NSSendFileTypes</key>',
    '\t\t\t<array>',
    '\t\t\t\t<string>net.daringfireball.markdown</string>',
    '\t\t\t</array>',
    '\t\t</dict>',
    '\t</array>',
    '</dict>',
  ].join('\n'));
}

/** Build Contents/document.wflow for the Finder Quick Action bundle. */
export function buildDocumentWflow(
  vault: string,
  messages: Messages = messagesFor(),
  uuids: readonly [string, string, string] = [randomUUID(), randomUUID(), randomUUID()],
): string {
  const [inputUuid, outputUuid, actionUuid] = uuids;
  const script = escapeXml(buildShellScript(vault, messages));
  return wrapPlist([
    '<dict>',
    '\t<key>AMApplicationVersion</key>',
    '\t<string>2.10</string>',
    '\t<key>AMDocumentVersion</key>',
    '\t<string>2</string>',
    '\t<key>actions</key>',
    '\t<array>',
    '\t\t<dict>',
    '\t\t\t<key>action</key>',
    '\t\t\t<dict>',
    '\t\t\t\t<key>AMAccepts</key>',
    '\t\t\t\t<dict>',
    '\t\t\t\t\t<key>Container</key>',
    '\t\t\t\t\t<string>List</string>',
    '\t\t\t\t\t<key>Optional</key>',
    '\t\t\t\t\t<false/>',
    '\t\t\t\t\t<key>Types</key>',
    '\t\t\t\t\t<array>',
    '\t\t\t\t\t\t<string>com.apple.cocoa.string</string>',
    '\t\t\t\t\t</array>',
    '\t\t\t\t</dict>',
    '\t\t\t\t<key>AMActionVersion</key>',
    '\t\t\t\t<string>2.0.3</string>',
    '\t\t\t\t<key>AMApplication</key>',
    '\t\t\t\t<array>',
    '\t\t\t\t\t<string>Automator</string>',
    '\t\t\t\t</array>',
    '\t\t\t\t<key>AMParameterProperties</key>',
    '\t\t\t\t<dict>',
    '\t\t\t\t\t<key>COMMAND_STRING</key>',
    '\t\t\t\t\t<dict/>',
    '\t\t\t\t\t<key>inputMethod</key>',
    '\t\t\t\t\t<dict/>',
    '\t\t\t\t\t<key>shell</key>',
    '\t\t\t\t\t<dict/>',
    '\t\t\t\t\t<key>source</key>',
    '\t\t\t\t\t<dict/>',
    '\t\t\t\t</dict>',
    '\t\t\t\t<key>AMProvides</key>',
    '\t\t\t\t<dict>',
    '\t\t\t\t\t<key>Container</key>',
    '\t\t\t\t\t<string>List</string>',
    '\t\t\t\t\t<key>Types</key>',
    '\t\t\t\t\t<array>',
    '\t\t\t\t\t\t<string>com.apple.cocoa.string</string>',
    '\t\t\t\t\t</array>',
    '\t\t\t\t</dict>',
    '\t\t\t\t<key>ActionBundlePath</key>',
    '\t\t\t\t<string>/System/Library/Automator/Run Shell Script.action</string>',
    '\t\t\t\t<key>ActionName</key>',
    '\t\t\t\t<string>Run Shell Script</string>',
    '\t\t\t\t<key>ActionParameters</key>',
    '\t\t\t\t<dict>',
    '\t\t\t\t\t<key>COMMAND_STRING</key>',
    `\t\t\t\t\t<string>${script}</string>`,
    '\t\t\t\t\t<key>CheckedForUserDefaultShell</key>',
    '\t\t\t\t\t<true/>',
    '\t\t\t\t\t<key>inputMethod</key>',
    '\t\t\t\t\t<integer>1</integer>',
    '\t\t\t\t\t<key>shell</key>',
    '\t\t\t\t\t<string>/bin/zsh</string>',
    '\t\t\t\t\t<key>source</key>',
    `\t\t\t\t\t<string>${script}</string>`,
    '\t\t\t\t</dict>',
    '\t\t\t\t<key>BundleIdentifier</key>',
    '\t\t\t\t<string>com.apple.RunShellScript</string>',
    '\t\t\t\t<key>CFBundleVersion</key>',
    '\t\t\t\t<string>2.0.3</string>',
    '\t\t\t\t<key>CanShowSelectedItemsWhenRun</key>',
    '\t\t\t\t<false/>',
    '\t\t\t\t<key>CanShowWhenRun</key>',
    '\t\t\t\t<false/>',
    '\t\t\t\t<key>Category</key>',
    '\t\t\t\t<array>',
    '\t\t\t\t\t<string>AMCategoryUtilities</string>',
    '\t\t\t\t</array>',
    '\t\t\t\t<key>Class Name</key>',
    '\t\t\t\t<string>RunShellScriptAction</string>',
    '\t\t\t\t<key>InputUUID</key>',
    `\t\t\t\t<string>${escapeXml(inputUuid)}</string>`,
    '\t\t\t\t<key>OutputUUID</key>',
    `\t\t\t\t<string>${escapeXml(outputUuid)}</string>`,
    '\t\t\t\t<key>UUID</key>',
    `\t\t\t\t<string>${escapeXml(actionUuid)}</string>`,
    '\t\t\t\t<key>UnlocalizedApplications</key>',
    '\t\t\t\t<array>',
    '\t\t\t\t\t<string>Automator</string>',
    '\t\t\t\t</array>',
    '\t\t\t\t<key>isViewVisible</key>',
    '\t\t\t\t<integer>1</integer>',
    '\t\t\t</dict>',
    '\t\t\t<key>isViewVisible</key>',
    '\t\t\t<integer>1</integer>',
    '\t\t</dict>',
    '\t</array>',
    '\t<key>connectors</key>',
    '\t<dict/>',
    '\t<key>workflowMetaData</key>',
    '\t<dict>',
    '\t\t<key>serviceApplicationBundleID</key>',
    '\t\t<string>com.apple.finder</string>',
    '\t\t<key>serviceApplicationPath</key>',
    '\t\t<string>/System/Library/CoreServices/Finder.app</string>',
    '\t\t<key>serviceInputTypeIdentifier</key>',
    '\t\t<string>com.apple.Automator.fileSystemObject</string>',
    '\t\t<key>serviceOutputTypeIdentifier</key>',
    '\t\t<string>com.apple.Automator.nothing</string>',
    '\t\t<key>serviceProcessesInput</key>',
    '\t\t<false/>',
    '\t\t<key>systemImageName</key>',
    '\t\t<string>NSActionTemplate</string>',
    '\t\t<key>workflowTypeIdentifier</key>',
    '\t\t<string>com.apple.Automator.servicesMenu</string>',
    '\t</dict>',
    '</dict>',
  ].join('\n'));
}

function readPlistString(xml: string, key: string): string | null {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<key>${escapedKey}</key>\\s*<string>([\\s\\S]*?)</string>`));
  return match ? decodeXml(match[1]) : null;
}

function extractVaultFromWflow(xml: string): string | null {
  const command = readPlistString(xml, 'COMMAND_STRING');
  if (!command) return null;
  const match = command.match(/obsidian:\/\/finder-pdf\?vault=([^&"'\s]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function tryLstat(target: string): fs.Stats | null {
  try {
    return fs.lstatSync(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function inspectBundle(language: MenuLanguage, target: string): WorkflowEntry | null {
  const stat = tryLstat(target);
  if (!stat) return null;
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    return { kind: 'foreign', language, path: target };
  }
  const contentsPath = join(target, 'Contents');
  const contentsStat = tryLstat(contentsPath);
  if (!contentsStat || contentsStat.isSymbolicLink() || !contentsStat.isDirectory()) {
    return { kind: 'foreign', language, path: target };
  }
  const infoPath = join(contentsPath, 'Info.plist');
  const infoStat = tryLstat(infoPath);
  if (!infoStat || infoStat.isSymbolicLink() || !infoStat.isFile()) {
    return { kind: 'foreign', language, path: target };
  }
  let infoXml: string;
  try {
    infoXml = fs.readFileSync(infoPath, 'utf8');
  } catch {
    return { kind: 'foreign', language, path: target };
  }
  if (readPlistString(infoXml, 'CFBundleIdentifier') !== BUNDLE_IDENTIFIER) {
    return { kind: 'foreign', language, path: target };
  }
  let vault: string | null = null;
  const wflowPath = join(contentsPath, 'document.wflow');
  const wflowStat = tryLstat(wflowPath);
  if (wflowStat && !wflowStat.isSymbolicLink() && wflowStat.isFile()) {
    try {
      vault = extractVaultFromWflow(fs.readFileSync(wflowPath, 'utf8'));
    } catch {
      vault = null;
    }
  }
  return {
    kind: 'owned',
    language,
    path: target,
    version: readPlistString(infoXml, 'CFBundleShortVersionString'),
    region: readPlistString(infoXml, 'CFBundleDevelopmentRegion'),
    vault,
    menuName: readPlistString(infoXml, 'default'),
  };
}

/** Check only Finder PDF's two canonical workflow paths inside ~/Library/Services. */
export function inspectInstalledWorkflows(servicesDir = defaultServicesDir()): WorkflowInspection {
  const resolvedDir = resolve(servicesDir);
  const dirStat = tryLstat(resolvedDir);
  if (dirStat && (dirStat.isSymbolicLink() || !dirStat.isDirectory())) {
    return { servicesDir: resolvedDir, servicesDirUnsafe: true, entries: [] };
  }
  if (!dirStat) {
    return { servicesDir: resolvedDir, servicesDirUnsafe: false, entries: [] };
  }
  const entries: WorkflowEntry[] = [];
  for (const language of LANGUAGES) {
    const entry = inspectBundle(language, workflowPath(language, resolvedDir));
    if (entry) entries.push(entry);
  }
  return { servicesDir: resolvedDir, servicesDirUnsafe: false, entries };
}

function ensureSafeServicesDir(servicesDir: string, messages: Messages): string {
  const resolvedDir = resolve(servicesDir);
  const stat = tryLstat(resolvedDir);
  if (stat) {
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error(messages.servicesDirUnsafe);
    }
    return resolvedDir;
  }
  fs.mkdirSync(resolvedDir, { recursive: true });
  return resolvedDir;
}

/**
 * Write the Finder Quick Action into ~/Library/Services strictly on explicit user request.
 * Refuses symlinks and refuses to overwrite or remove any file/workflow without our bundle ID.
 */
export function installWorkflow(options: InstallWorkflowOptions): InstallWorkflowResult {
  const messages = options.messages ?? messagesFor();
  const vault = validateVault(options.vault, messages);
  const servicesDir = ensureSafeServicesDir(options.servicesDir ?? defaultServicesDir(), messages);
  const target = workflowPath(options.language, servicesDir);
  const existing = inspectBundle(options.language, target);
  if (existing && existing.kind === 'foreign') {
    throw new Error(`${messages.foreignWorkflow}${target}`);
  }

  const infoPlist = buildInfoPlist(options.language, options.version);
  const documentWflow = buildDocumentWflow(vault, messages, options.uuids);
  const staging = fs.mkdtempSync(join(servicesDir, '.finder-pdf-workflow-'));
  let backup: string | null = null;
  let movedNew = false;

  try {
    const contents = join(staging, 'Contents');
    fs.mkdirSync(contents, { recursive: true });
    fs.writeFileSync(join(contents, 'Info.plist'), infoPlist, 'utf8');
    fs.writeFileSync(join(contents, 'document.wflow'), documentWflow, 'utf8');

    if (existing) {
      backup = `${staging}-backup`;
      fs.renameSync(target, backup);
    }
    fs.renameSync(staging, target);
    movedNew = true;
    if (backup) {
      fs.rmSync(backup, { recursive: true, force: true });
      backup = null;
    }
  } catch (error) {
    if (!movedNew && backup && !tryLstat(target)) {
      try {
        fs.renameSync(backup, target);
      } catch {
        // Preserve the original installation error if restoration also fails.
      }
    }
    if (!movedNew) {
      fs.rmSync(staging, { recursive: true, force: true });
    }
    throw error;
  }

  const removedOtherLanguages: string[] = [];
  for (const other of LANGUAGES) {
    if (other === options.language) continue;
    const otherPath = workflowPath(other, servicesDir);
    const otherEntry = inspectBundle(other, otherPath);
    if (otherEntry && otherEntry.kind === 'owned') {
      fs.rmSync(otherPath, { recursive: true, force: true });
      removedOtherLanguages.push(otherPath);
    }
  }

  return { path: target, replaced: existing !== null, removedOtherLanguages };
}

/** Remove only canonical Finder PDF workflows verified by CFBundleIdentifier. */
export function uninstallWorkflows(
  servicesDir = defaultServicesDir(),
  messages: Messages = messagesFor(),
): string[] {
  const inspection = inspectInstalledWorkflows(servicesDir);
  if (inspection.servicesDirUnsafe) {
    throw new Error(messages.servicesDirUnsafe);
  }
  const removed: string[] = [];
  for (const entry of inspection.entries) {
    if (entry.kind !== 'owned') continue;
    fs.rmSync(entry.path, { recursive: true, force: true });
    removed.push(entry.path);
  }
  return removed;
}

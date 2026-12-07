# Finder PDF

English | [简体中文](README.zh-CN.md)

Export Markdown files from Finder with the native PDF renderer, including files outside your vault.

- Export `.md` and `.markdown` files from any folder using Obsidian's native PDF renderer and your vault's export settings, without importing them into a vault or opening the notes.
- Save a PDF with the same name beside the source file by default.
- If that name already exists, save as `name(1).pdf`, `name(2).pdf`, and so on, without opening a save dialog.
- Set up, update, or remove the macOS Finder Quick Action directly from the plugin settings tab in one click—no GitHub ZIP download, terminal command, or Python required.
- Export silently without activating Obsidian when the target vault is already open; on cold start, hide the briefly opened window and keep Obsidian running quietly in the background.

There is no standalone app, extra PDF renderer, HTTP server, or background daemon. Read [Compatibility and limitations](#compatibility-and-limitations) and [File access and security disclosures](#file-access-and-security-disclosures) before use.

## What's new in 0.3.x

- **One-click Quick Action setup inside Obsidian (`0.3.0`):** Earlier versions required downloading a release ZIP from GitHub and running a Python script in Terminal. Starting with `0.3.0`, open **Settings → Finder PDF** and click **Install** to generate the Finder Quick Action (`~/Library/Services/*.workflow`) directly inside Obsidian, with your current vault ID and preferred menu language pre-configured. You can preview the exact destination path and shell script before clicking **Install**, and click **Remove** anytime to uninstall it cleanly.
- **Declarative settings search (`0.3.1`):** Migrated the Settings tab to Obsidian 1.13+'s declarative `getSettingDefinitions()` API (`this.update()` + `setDestructive()`), making Finder PDF options searchable inside Obsidian's Settings modal, and cleared all automated source-code review warnings.
- **Auto-hide after Finder cold start (stays in background):** When Finder launches Obsidian from a closed state, Obsidian's main process still briefly shows the window before plugins load. In `0.3.0`, Finder PDF automatically hides that newly opened window (`app.hide()`) right after loading and leaves Obsidian running quietly in the background (without auto-quitting), so subsequent exports stay completely silent and fast. This toggle is optional in Settings.
- **Multi-file cold-start batching:** Selecting multiple Markdown files while Obsidian is closed now passes them in a single URI (`sources`) so none are dropped before Obsidian finishes registering its `open-url` listener.

## Installation and use

Requires macOS, Obsidian **1.14.4+**, and a local vault where community plugins can be enabled. Routine installation and export do not require Python, Node.js, or Terminal.

### 1. Install the plugin in Obsidian

The recommended installation route is the [Obsidian community directory](https://community.obsidian.md/plugins/finder-pdf). A release must complete directory review before it becomes installable in Obsidian; in-app search can take up to 24 hours to sync after approval, according to the [official announcement](https://obsidian.md/blog/future-of-plugins/).

1. Open **Settings → Community plugins** in the vault you want to use for PDF rendering. Turn on community plugins if needed.
2. Select **Browse** and search for **Finder PDF**.
3. Open the entry for `Schnee013/obsidian-finder-pdf`, select **Install**, then **Enable**.

<details>
<summary>Manual plugin installation alternative</summary>

1. Download `finder-pdf-VERSION.zip` from [GitHub Releases](https://github.com/Schnee013/obsidian-finder-pdf/releases) and extract it.
2. Place the `finder-pdf` folder inside the target vault's `.obsidian/plugins/` directory (or your custom config folder).
3. Enable **Finder PDF** in **Settings → Community plugins**.

</details>

### 2. Install the Finder Quick Action (one click)

Installing the plugin does **not** automatically write anything outside your vault. Create the Finder menu entry when ready:

1. Open **Settings → Finder PDF**.
2. *(Optional)* Choose **Finder menu language**: **English** (`Export PDF with Obsidian`) or **简体中文** (`用 Obsidian 导出 PDF`). You can expand **Preview target path and shell script** to inspect the exact files before writing.
3. Click **Install**. The plugin writes two local XML plist files into `~/Library/Services/<menu name>.workflow` bound to the current vault's unique ID.
4. On first install, click **Open System Settings** (or go to macOS **System Settings → General → Login Items & Extensions → Finder**) and turn on the Quick Action switch if it is not enabled yet. *(Exact menu location varies slightly by macOS version.)*
5. In Finder, select one or more Markdown files, then right-click → **Quick Actions → Export PDF with Obsidian** (or **Services** on older macOS versions).

You can also bind a keyboard shortcut (such as `⌃⌥⌘P`) in **System Settings → Keyboard → Keyboard Shortcuts → Services**.

<details>
<summary>Optional manual / CLI Quick Action setup (Python 3)</summary>

If you prefer generating the workflow outside Obsidian (for example, in dotfiles or enterprise setups), download and extract `finder-pdf-VERSION.zip` from [GitHub Releases](https://github.com/Schnee013/obsidian-finder-pdf/releases) and run:

```sh
python3 scripts/finder-action.py --vault 'Your Vault Name' \
  --output "$HOME/Library/Services/Export PDF with Obsidian.workflow"
```

Add `--language zh` for the Chinese Finder menu label. `scripts/finder-action.py` produces the exact same `Info.plist` and `document.wflow` structure as the in-app installer.

</details>

### Behavior, updating, and uninstalling

- **Languages:** Plugin messages and the Settings tab follow Obsidian's app language (Chinese locales show Chinese; other locales fall back to English). The Finder menu label is chosen independently in **Settings → Finder PDF**. Switching menu language updates the single owned workflow and removes the previous-language owned bundle automatically when you click **Update**.
- **Rendering and filenames:** The selected vault supplies the theme, CSS snippets, plugin rendering, and PDF export settings. Source Markdown is never modified, and existing PDFs are never overwritten: the plugin tries `name.pdf`, `name(1).pdf`, `name(2).pdf`, and so on using exclusive file creation (filling gaps first, retrying on concurrent collisions without rerendering or prompting).
- **Updating:** Update Finder PDF via **Settings → Community plugins → Check for updates**. If the bundled Quick Action script changed (for example, upgrading from `0.2.x` to `0.3.0`), open **Settings → Finder PDF** and click **Update**.
- **Uninstalling:** Open **Settings → Finder PDF** and click **Remove** to delete the Quick Action from `~/Library/Services/`, then disable and uninstall the plugin in **Settings → Community plugins**.

## Compatibility and limitations

- **Already-open vault (fully silent):** When Obsidian is running and the target vault window is already open (behind other apps, minimized, or hidden with `Cmd+H`), exports skip foreground activation and leave window visibility unchanged. Native rendering trust prompts (such as Mermaid) may still appear when required.
- **Cold start and closed target vault (brief flash, then background):** When Obsidian is closed—or running without the target vault window open—Obsidian's main Electron process unconditionally calls `BrowserWindow.show()` before plugins load, ignoring macOS `open -g -j`. With **Hide window after Finder launch** enabled (default), the plugin hides the app (`app.hide()` on cold start) or only the newly opened vault window (`window.hide()` when Obsidian was already running) right after loading. Focus returns to your previous app, and Obsidian **stays running in the background** (it does not auto-quit) so future exports run without any flash.
- **Multi-vault cold-start session note:** If you use multiple vaults and had both Vault A and Vault B open before quitting Obsidian, cold-starting Obsidian through any `obsidian://` URI (including Finder PDF targeting Vault A) causes Obsidian's own main process to open only Vault A and clear Vault B's "restore on next launch" flag in `obsidian.json`. No files or vault data are affected—simply reopen Vault B once from the vault switcher. Single-vault users are unaffected. Finder PDF intentionally does not modify `obsidian.json`.
- **Internal APIs:** Native PDF export, URI focus bypass, and cold-start window hiding use Obsidian's internal desktop interfaces. The declared minimum version is `1.14.4`; future Obsidian updates should be retested.
- **Platform:** macOS only (`isDesktopOnly: true`). There is no Finder Quick Action on Windows, Linux, or mobile.
- **External references:** Notes outside the vault rely on Obsidian's native external-file support. Images, links, and embeds remain subject to native resolution and access permissions; the plugin does not scan the disk for matching notes.

## File access and security disclosures

In accordance with [Obsidian's developer policies](https://docs.obsidian.md/community-directory/developer-policies), this section explicitly discloses every external-file operation, desktop API, and safety boundary:

1. **Reading and exporting outside the vault (`src/files.ts`, `src/main.ts`):** When triggered by a Finder request, the plugin validates the selected `.md` / `.markdown` absolute path via Node.js `fs`, renders it via Obsidian's native PDF exporter into a hidden temporary directory beside the source file, validates the `%PDF-` header and `%%EOF` trailer, copies it exclusively to `name.pdf` (or `name(n).pdf`), and removes its temporary directory. This triggers the community directory's expected **Direct Filesystem Access** disclosure.
2. **Writing the Finder Quick Action (`src/workflow.ts`, `src/settings.ts`):** macOS requires a `.workflow` bundle inside `~/Library/Services/` to expose a custom item in Finder's right-click menu. To avoid making users download extra archives from GitHub or run Terminal scripts, the Settings tab provides a one-click **Install / Update / Remove** control:
   - **Not a dependency installer or self-updater:** The plugin makes **zero network requests**, downloads **no external files, scripts, or binaries**, invokes **no package managers or installers**, and **never uses `child_process`** (`exec` / `spawn`). It writes only two deterministic, plain-text XML plist files (`Contents/Info.plist` and `Contents/document.wflow`) using Node.js `node:fs`.
   - **Strictly user-initiated:** Nothing is ever written or deleted during `onload()`, `onunload()`, or dropdown changes. Files are modified solely when the user explicitly clicks **Install**, **Update**, **Reinstall**, or **Remove** in Settings.
   - **Full pre-install transparency:** The Settings tab displays the exact resolved destination path, bundle identifier (`community.finder-pdf.quick-action`), file list, and complete `/bin/zsh` script preview before the user clicks **Install**.
   - **Strict path, symlink, and ownership safeguards:** The services directory is resolved via `path.join(os.homedir(), 'Library', 'Services')` (never hardcoded). Only two canonical paths are ever inspected or touched (`Export PDF with Obsidian.workflow` and `用 Obsidian 导出 PDF.workflow`). `lstat` rejects symbolic links at `~/Library/Services/`, the `.workflow` bundle, `Contents/`, `Info.plist`, and `document.wflow`. Updates and removals execute **only** when `CFBundleIdentifier` strictly equals `community.finder-pdf.quick-action`; unrelated files or third-party workflows are never overwritten or deleted. Replacements stage in a sibling temp directory and swap via `renameSync`, restoring the prior workflow if replacement fails.
   - **Opening System Settings:** The **Open System Settings** button opens `x-apple.systempreferences:com.apple.LoginItems-Settings.extension` via `window.open(..., '_external')`, going through Obsidian's built-in external-protocol confirmation dialog rather than spawning a shell command.
3. **Window hiding on Finder launch (`src/main.ts`):** When `hideOnLaunch` is enabled (default) and a window is newly created for a `finder-pdf` URI at startup, the plugin calls `window.electron.remote.app.hide()` (cold start, `cold=1`) or `window.electronWindow.hide()` (Obsidian already running, target vault was closed) without requiring Electron directly during normal exports. Already-open vault windows are never hidden or focused. The plugin never quits Obsidian.
4. **Network and privacy:** The plugin makes no network requests, starts no local HTTP server, and includes no telemetry, accounts, ads, or obfuscated code (`minify: false` in `esbuild.config.mjs`). Remote images inside a Markdown note may still be fetched by Obsidian's native renderer according to Obsidian's own permissions. All paths pass locally via the `obsidian://finder-pdf` URI scheme.

## Development and structure

Development requires Node.js **22.6+** and Python 3. Dependency versions are pinned in `package-lock.json` using the official npm registry.

```sh
npm ci --ignore-scripts --registry=https://registry.npmjs.org
npm test
npm run package
```

`npm run package` type-checks and builds the TypeScript source, validates version consistency and the embedded MIT license header, then writes release files to `dist/`. Use `npm run build` to compile without packaging.

| Path | Responsibility |
| --- | --- |
| [`src/main.ts`](src/main.ts) | Plugin lifecycle, settings persistence, URI queue, multi-file `sources` parsing, focus bypass, and cold-start window hiding |
| [`src/workflow.ts`](src/workflow.ts) | Pure TypeScript macOS Quick Action XML plist builder, inspection, safe install/update, and uninstall helpers |
| [`src/settings.ts`](src/settings.ts) | Localized Settings tab with one-click Quick Action management, script preview, System Settings link, and window-hide toggle |
| [`src/native.ts`](src/native.ts) | Native PDF adapter, MathJax stylesheet copying, and font readiness |
| [`src/files.ts`](src/files.ts) | Destination paths, temporary export, PDF validation, and automatic collision numbering |
| [`src/i18n.ts`](src/i18n.ts) | English and Chinese UI messages and language fallback |
| [`styles.css`](styles.css) | Theme-variable styling for the Settings script preview block (no inline styles) |
| [`scripts/finder-action.py`](scripts/finder-action.py) | Optional CLI Quick Action generator kept in exact structural parity with `src/workflow.ts` |
| [`scripts/release.py`](scripts/release.py) | Version consistency, reproducible ZIP archive with both guides, and SHA-256 checksums |
| [`tests/`](tests/) | Numbered saving, concurrency, plugin lifecycle & hide behavior, workflow parity/safety/`plutil`/`zsh -n`, and CLI checks |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Automated tests, build, and packaging checks on macOS |
| [`.github/workflows/release.yml`](.github/workflows/release.yml) | Build release files on `main`, attest provenance, and upload release artifacts |

The build outputs unminified CommonJS `main.js` with zero third-party runtime dependencies. After the native print child window closes, PDF validation, exclusive numbered copying, and temporary-directory cleanup run synchronously on the browser task queue to avoid an older Electron [child-window callback issue](https://github.com/electron/electron/issues/36858).

## Validation scope

- **`0.3.1` validation (2026-12-08):** Verified on macOS 26.0.1 (build 25A362) with Obsidian 1.15.1 (installer 1.15.1 / Electron 43.8.9): declarative settings definitions (`getSettingDefinitions()`), `this.update()`, `setDestructive()`, `eslint-plugin-obsidianmd` + `typescript-eslint` strict checks (0 warnings/errors across all modified and new files `src/main.ts`, `src/settings.ts`, `src/workflow.ts`, `src/files.ts`, `src/i18n.ts`), cold-start auto-hide, warm-start numbered copy, and clean exit.
- **`0.3.0` manual validation (2026-12-07):** macOS 26.0.1 (build 25A362), Obsidian 1.15.1 (installer 1.8.9 / Electron 34.3.0).
  - Replaced an existing `0.2.2` workflow in `~/Library/Services/` via `installWorkflow()`; both generated plists passed `/usr/bin/plutil -lint`.
  - **Cold start (single file, Chinese text + inline MathJax `$E = mc^2$`):** Obsidian briefly activated at ~1.15s, auto-hid into the background at ~2.53s (`(hidden)`), exported a valid 47,554-byte PDF beside the source in ~4.6s, cleaned its temporary directory, and remained running hidden in the background.
  - **Warm start (collision copy while hidden):** Stayed `(hidden)` with zero focus stealing, saved `cold-one(1).pdf` (47,554 bytes) in ~1.8s, preserved original PDF bytes, and cleaned its temporary directory.
  - **Cold start (multi-file batch, 2 files via `sources`):** Briefly activated at ~1.41s, auto-hid and returned focus to the previous app at ~2.76s, exported both valid PDFs (`batch-a.pdf` and `batch-b.pdf`) in ~4.8s, and cleaned temporary directories.
- **Earlier baseline validation (`0.1.0` / `0.2.2`, 2026-10-13):** macOS 26.0.1, Obsidian 1.14.4 (installer 1.8.9 / Electron 34.3.0) covering tables, code blocks, callouts, relative-path images, native Mermaid trust prompts, and repeated numbered exports.
- **Automated tests:** 38 tests (`node:test` + `unittest`) covering collision numbering, concurrency, localized errors, workflow plist parity between TypeScript and Python, `plutil -lint`, `zsh -n`, symlink and foreign-workflow refusal, atomic rollback on rename failure, cold-start `app.hide()`, closed-vault `window.hide()`, warm-start non-hiding/non-focusing, `hideOnLaunch: false`, batched `sources` exports, and declarative `getSettingDefinitions()` / `setDestructive()` / `update()` settings behavior.

CI does not run Obsidian and cannot substitute for native rendering checks. Fresh macOS installations and other macOS/Obsidian versions have not been manually validated.

## Versions and releases

Version changes are recorded in [CHANGELOG.md](CHANGELOG.md). To release:

1. Synchronize the version in `manifest.json`, `package.json`, and `package-lock.json`. Update `versions.json` and `CHANGELOG.md`.
2. Run `npm test` and `npm run package`, commit and push to `main`, and verify CI passes. Run the **Release artifacts** workflow on `main`, download `finder-pdf-release`, and verify build attestations before publishing. Use the exact version tag without a `v` prefix (e.g., `0.3.0`).
3. Upload `main.js`, `manifest.json`, `styles.css`, `finder-pdf-VERSION.zip`, and `SHA256SUMS` to the GitHub Release targeting that exact commit. Obsidian downloads `main.js`, `manifest.json`, and `styles.css`; the ZIP and checksums are supporting assets for manual/offline installation and verification.

Release review follows the [official submission guide](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin), [developer policies](https://docs.obsidian.md/community-directory/developer-policies), and [plugin requirements](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins).

## License

[MIT](LICENSE) © 2026 Schnee013. This is an independent community plugin and is not affiliated with Obsidian.

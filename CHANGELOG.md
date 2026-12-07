# Changelog

Versions follow [Semantic Versioning](https://semver.org/). During `0.x`, compatibility is described in each release's notes.

## [0.3.1] - 2026-12-08

- Migrate `FinderPdfSettingTab` to Obsidian 1.13+'s declarative `getSettingDefinitions()` API and refresh with `this.update()`, so Finder PDF options appear in Obsidian's settings search.
- Replace deprecated `ButtonComponent.setWarning()` with `setDestructive()` on the Quick Action removal button.
- Type `loadData()` results explicitly as `unknown` in `src/main.ts` to eliminate the `@typescript-eslint/no-unsafe-assignment` review warning.
- Refresh the declarative settings tab after `loadSettings()` resolves so persisted preferences appear accurately in settings search and initial render.

## [0.3.0] - 2026-12-07

- Add a macOS settings tab to install, update, and remove the Finder Quick Action (`~/Library/Services/*.workflow`) in one click directly inside Obsidian, without downloading a GitHub ZIP archive, opening a terminal, or installing Python 3.
- Automatically detect the current vault identifier (`appId`, falling back to vault name), support English and Chinese Finder menu labels with automatic cleanup of duplicate owned entries, preview the exact destination path and shell script before installation, and refuse to overwrite or delete symlinks or unrelated workflows.
- Add a shortcut button to open macOS **System Settings → General → Login Items & Extensions → Finder** (`x-apple.systempreferences:com.apple.LoginItems-Settings.extension`).
- Hide the newly opened window immediately after plugin load when Finder cold-starts Obsidian (`app.hide()`) or opens a previously closed vault (`window.hide()`), keeping Obsidian running quietly in the background without auto-quitting. This behavior is configurable via **Hide window after Finder launch** (enabled by default). Already-open vaults stay completely untouched in the background.
- Batch multiple Markdown files into a single URI (`sources`) during cold starts so files selected together are not dropped before Obsidian finishes initializing its `open-url` listener, while remaining backward compatible with single-file `source` workflows.
- Keep `scripts/finder-action.py` in sync as an optional manual CLI generator.
- Include `styles.css` in the release build and package for theme-compatible script preview styling without inline styles.

## [0.2.2] - 2026-10-13

- Complete PDF validation, exclusive numbered saving, and temporary-file cleanup synchronously after native printing. This avoids lost asynchronous filesystem callbacks after the print child window closes on older Electron installers, which could leave an export unfinished and block the next request.
- Preserve existing PDFs, ascending collision numbering, and one render per export.

## [0.2.1] - 2026-10-13

- Add Obsidian community-directory search, installation, update, and Finder setup instructions in English and Chinese.
- Build release assets on GitHub Actions and attach verifiable build provenance to the plugin files and manual installation package.
- Clarify why Finder export accesses files outside the vault and why the release includes manual-installation assets that Obsidian does not download.
- Make the native export callbacks' receivers explicit and use Obsidian's element helper for print-document math styles.
- Keep the automatic numbered saves and native PDF rendering introduced in 0.2.0.

## [0.2.0] - 2026-10-13

- Save filename conflicts as `name(1).pdf`, `name(2).pdf`, and so on, using the first available number without opening a save dialog.
- Preserve existing files and handle concurrent exports with exclusive file creation, reusing the rendered PDF when names collide.

- Follow Obsidian's app language for plugin messages, with Chinese support and an English fallback.
- Generate an English Finder menu entry by default; use `--language zh` to keep the Chinese entry.
- Provide English documentation with a linked Chinese guide, and include both guides in the installation package.

## [0.1.0] - 2026-10-13

First public release.

- Export Markdown from any folder through a Finder Quick Action, using Obsidian's native PDF renderer and vault settings.
- Save a same-name PDF beside the source by default; use the macOS save dialog to rename, cancel, or confirm replacement on conflicts.
- Write to the destination only after export and PDF validation, protecting files on cancellation, render failures, and detected conflicts.
- Skip URI foreground activation when the target vault is already running, while retaining conflict dialogs and native rendering trust prompts.
- Include a manual Finder Quick Action generator, automated checks, and an installation package with checksums.

Supported environments, cold-start window behavior, and internal API limitations are described in the [README](README.md#compatibility-and-limitations).

[0.1.0]: https://github.com/Schnee013/obsidian-finder-pdf/releases/tag/0.1.0
[0.2.0]: https://github.com/Schnee013/obsidian-finder-pdf/releases/tag/0.2.0
[0.2.1]: https://github.com/Schnee013/obsidian-finder-pdf/releases/tag/0.2.1
[0.2.2]: https://github.com/Schnee013/obsidian-finder-pdf/releases/tag/0.2.2

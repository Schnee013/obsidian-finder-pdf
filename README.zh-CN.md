# Finder PDF

[English](README.md) | 简体中文

使用 Obsidian 原生 PDF 渲染器，直接从 macOS Finder 右键菜单导出 Markdown（包括仓库外文件）。

- 支持任意目录的 `.md` / `.markdown`，沿用当前仓库的主题、CSS 片段与 PDF 导出设置，无须导入仓库或打开对应笔记。
- 默认在源文件同目录生成同名 PDF。
- 已有同名 PDF 时自动保存为 `name(1).pdf`、`name(2).pdf` 等，无须弹出保存窗口。
- 直接在 Obsidian 插件设置页一键安装、更新或卸载 Finder 快速操作，无须再下载 GitHub ZIP、打开终端或安装 Python。
- 目标仓库已打开时全程后台静默导出、不切到前台；冷启动导出时主窗口短暂闪现后自动隐藏，并保留 Obsidian 在后台运行（不自动退出）。

无独立应用、额外 PDF 渲染器、HTTP 服务或常驻守护进程。使用前请阅读[兼容性与限制](#兼容性与限制)及[文件访问与安全披露](#文件访问与安全披露)。

## 0.3.x 更新说明

- **插件内一键安装 Finder 快速操作（`0.3.0`）：** 旧版本需要额外前往 GitHub Release 下载 ZIP 并在终端运行 Python 脚本。从 `0.3.0` 起，直接在 **设置 → Finder PDF** 中点击 **安装** 即可在本地生成 `~/Library/Services/*.workflow`，自动填入当前仓库 ID 与所选菜单语言；安装前可展开预览完整目标路径与 Shell 脚本，随时一键 **卸载**。
- **支持 Obsidian 设置搜索（`0.3.1`）：** 设置页迁移至 Obsidian 1.13+ 声明式 `getSettingDefinitions()` API（改用 `this.update()` 与 `setDestructive()`），选项可直接被设置窗口搜索到，并清零社区目录 `Source Code` 自动审核告警。
- **冷启动闪现后自动隐藏并留在后台：** 当 Obsidian 未运行时由 Finder 触发导出，Obsidian 主程序会在插件加载前短暂显示一次主窗口。`0.3.0` 在插件加载后会立即自动隐藏该窗口（`app.hide()`），将焦点交回原应用，并让 Obsidian 保留在后台运行（不自动退出），后续导出即可真正零闪现、即时完成。该行为可在设置页关闭。
- **冷启动多选批量导出：** 在 Obsidian 未运行时同时选中多个 Markdown 文件，现已合并为单个 URI（`sources`）传入，避免后续文件在 Obsidian 完成 `open-url` 监听注册前被丢弃。

## 安装与使用

要求 macOS、Obsidian **1.14.4+**，以及一个可启用第三方插件的本地仓库。常规安装与日常导出均不需要 Python、Node.js 或终端。

### 1. 在 Obsidian 中安装插件

推荐通过 [Obsidian 社区插件目录](https://community.obsidian.md/plugins/finder-pdf) 安装。版本须完成目录审核并发布后才可在应用内安装；根据[官方公告](https://obsidian.md/blog/future-of-plugins/)，审核通过后应用内搜索最多可能延迟 24 小时同步。

1. 在用于 PDF 渲染的仓库中打开 **设置 → 第三方插件**，按需启用第三方插件。
2. 点击 **浏览**，搜索 **Finder PDF**。
3. 打开对应 `Schnee013/obsidian-finder-pdf` 的条目，点击 **安装**，然后 **启用**。

<details>
<summary>手动安装备选</summary>

1. 从 [GitHub Releases](https://github.com/Schnee013/obsidian-finder-pdf/releases) 下载 `finder-pdf-版本号.zip` 并解压。
2. 把其中的 `finder-pdf` 文件夹放到目标仓库的 `.obsidian/plugins/`（或自定义配置目录）中。
3. 在 **设置 → 第三方插件** 中启用 **Finder PDF**。

</details>

### 2. 一键安装 Finder 快速操作

安装或启用插件**不会**自动在仓库外写入任何文件。准备就绪后：

1. 打开 **设置 → Finder PDF**。
2. *（可选）* 选择 **Finder 菜单语言**：**简体中文**（`用 Obsidian 导出 PDF`）或 **English**（`Export PDF with Obsidian`）。可展开 **预览写入路径与生成的脚本** 查看将要写入的全部内容。
3. 点击 **安装**。插件会在 `~/Library/Services/<菜单名>.workflow` 下本地生成两个纯文本 XML plist 文件，并绑定当前仓库的唯一 ID。
4. 首次安装后，点击 **打开系统设置**（或手动前往 **系统设置 → 通用 → 登录项与扩展 → Finder**），如开关尚未打开则勾选启用。*（不同 macOS 版本的设置路径略有差异。）*
5. 在 Finder 中选中一个或多个 Markdown 文件，右键 → **快速操作 → 用 Obsidian 导出 PDF**（部分系统版本列在 **服务** 中）。

也可以在 **系统设置 → 键盘 → 键盘快捷键 → 服务** 中绑定快捷键（例如 `⌃⌥⌘P`）。

<details>
<summary>可选：手动 / 命令行生成快速操作（需要 Python 3）</summary>

如果你更倾向于在 Obsidian 外部（例如 dotfiles 或自动化脚本）生成工作流，可从 [GitHub Releases](https://github.com/Schnee013/obsidian-finder-pdf/releases) 下载并解压 `finder-pdf-版本号.zip`，然后运行：

```sh
python3 scripts/finder-action.py --vault '你的仓库名称' --language zh \
  --output "$HOME/Library/Services/用 Obsidian 导出 PDF.workflow"
```

该脚本与插件内置安装器生成的 `Info.plist` 和 `document.wflow` 结构完全一致。

</details>

### 语言、更新与卸载

- **语言：** 插件提示与设置页跟随 Obsidian 应用语言（中文环境显示中文，其他环境回退英文）。Finder 菜单语言在 **设置 → Finder PDF** 中独立选择；切换语言后点击 **更新** 会自动替换并清理旧语言的本插件工作流，避免菜单出现重复项。
- **渲染与编号：** 绑定仓库提供主题、CSS 片段、插件渲染与 PDF 导出设置。导出不修改源 Markdown，不覆盖已有 PDF：采用排他创建依次尝试 `name.pdf`、`name(1).pdf`、`name(2).pdf`（优先填补空位，并发重名时直接顺延编号，无须重渲染或弹窗）。
- **更新：** 在 **设置 → 第三方插件 → 检查更新** 中更新插件。若新版本调整了快速操作脚本（例如从 `0.2.x` 升至 `0.3.0`），打开 **设置 → Finder PDF** 点击 **更新** 即可。
- **卸载：** 先在 **设置 → Finder PDF** 中点击 **卸载** 移除 `~/Library/Services/` 下的快速操作，再在 **设置 → 第三方插件** 中禁用并卸载插件。

## 兼容性与限制

- **目标仓库已打开（完全静默）：** 当 Obsidian 已运行且目标仓库窗口已打开（在后台、最小化或 `Cmd+H` 隐藏）时，导出跳过前台激活且保持原窗口状态不变。文档渲染需要信任授权（如 Mermaid）时仍保留原生提示。
- **冷启动或目标仓库未打开（闪现一次后自动隐藏并常驻后台）：** 当 Obsidian 未运行，或已运行但目标仓库窗口未打开时，Obsidian 闭源 Electron 主进程会在插件加载前无条件调用 `BrowserWindow.show()`，忽略 `open -g -j`。默认开启 **从 Finder 启动后自动隐藏窗口** 时，插件加载后会立刻隐藏应用（冷启动调用 `app.hide()`）或仅隐藏本次新建的仓库窗口（Obsidian 已运行时调用 `window.hide()`），把焦点交回原应用，并**让 Obsidian 保留在后台运行**（不自动退出），之后再次导出即可全程零闪现。
- **多仓库冷启动说明：** 如果你同时使用多个仓库，例如上次退出 Obsidian（`Cmd+Q`）前同时开着 **仓库 A** 和 **仓库 B**，正常点图标打开会恢复两个窗口；但在 Obsidian 关闭状态下通过任意 `obsidian://` 链接冷启动（包括绑定仓库 A 的 Finder PDF）时，Obsidian 主程序只会打开仓库 A，并清除 `obsidian.json` 中仓库 B 的“下次自动打开”标记。之后重新手动打开一次仓库 B 即可，**不会丢失任何笔记或数据**；单仓库用户不受影响。插件不会修改 `obsidian.json`。
- **未公开接口：** 原生 PDF 导出、URI 跳过聚焦与启动后隐藏窗口使用了 Obsidian 桌面端内部接口。最低版本为 `1.14.4`，未来升级需复测。
- **平台：** 仅支持 macOS（`isDesktopOnly: true`）。Windows、Linux 和移动端不提供 Finder 入口。
- **外部引用：** 仓库外笔记依赖 Obsidian 原生外部文件支持，图片、链接与嵌入受原生解析与权限限制，不会全盘搜索同名笔记。

## 文件访问与安全披露

遵循 [Obsidian 开发者政策](https://docs.obsidian.md/community-directory/developer-policies)，以下如实披露本插件涉及的所有仓库外文件操作、桌面接口与安全护栏：

1. **仓库外 Markdown 读取与 PDF 写入（`src/files.ts`、`src/main.ts`）：** 仅在响应 Finder 请求时使用 Node.js `fs` 校验选中的 `.md` / `.markdown` 绝对路径，通过 Obsidian 原生 PDF 导出器输出到源文件旁的隐藏临时目录，校验 `%PDF-` 文件头与 `%%EOF` 文件尾后排他复制为 `name.pdf`（或 `name(n).pdf`），随后清理临时目录。这会触发社区目录预期的 **Direct Filesystem Access（直接文件访问）** 提示。
2. **Finder 快速操作写入（`src/workflow.ts`、`src/settings.ts`）：** macOS 要求在 `~/Library/Services/` 中放置 `.workflow` 才能在 Finder 右键菜单显示自定义入口。为免除用户前往 GitHub 下载压缩包并在终端跑脚本，插件设置页提供一键 **安装 / 更新 / 卸载** 功能：
   - **非依赖安装器、非自更新：** 插件**零网络请求**、**不下载**任何外部文件/脚本/二进制、**不调用**包管理器或安装程序、**不使用 `child_process`**（`exec` / `spawn`）。仅通过 Node.js `node:fs` 在本地生成两个确定性的纯文本 XML plist 文件（`Contents/Info.plist` 和 `Contents/document.wflow`）。
   - **严格由用户主动触发：** `onload()`、`onunload()` 与切换语言下拉框**绝不**写入或删除任何文件；只有用户点击设置页的 **安装 / 更新 / 重新安装 / 卸载** 按钮时才会操作磁盘。
   - **安装前完整透明预览：** 设置页在点击安装前直接展示解析后的目标路径、Bundle ID（`community.finder-pdf.quick-action`）、文件清单以及完整的 `/bin/zsh` 脚本全文。
   - **路径、符号链接与归属校验：** 目标目录通过 `path.join(os.homedir(), 'Library', 'Services')` 动态拼接（不硬编码用户名），且仅检查/触碰两个固定文件名（`Export PDF with Obsidian.workflow` 与 `用 Obsidian 导出 PDF.workflow`）。使用 `lstat` 拒绝任何符号链接（包括 `~/Library/Services/` 本身、`.workflow`、`Contents/`、`Info.plist` 和 `document.wflow`）。仅当 `CFBundleIdentifier` 严格等于 `community.finder-pdf.quick-action` 时才允许覆盖或删除；遇到无关文件或第三方工作流一律拒绝。更新时先写入同目录临时文件夹再通过 `renameSync` 原子替换，失败自动回滚旧版。
   - **打开系统设置：** 点击 **打开系统设置** 通过 `window.open('x-apple.systempreferences:com.apple.LoginItems-Settings.extension', '_external')` 触发，走 Obsidian 内置的外链协议确认弹窗，不执行外部 Shell 命令。
3. **启动后隐藏窗口（`src/main.ts`）：** 仅当开启 `hideOnLaunch`（默认开启）且窗口是在启动阶段因 `finder-pdf` URI 新建时，调用 `window.electron.remote.app.hide()`（冷启动 `cold=1`）或 `window.electronWindow.hide()`（Obsidian 已运行、仅新开目标仓库）。常规导出不直接引入 Electron；已打开的仓库窗口绝不会被隐藏或激活；插件从不退出 Obsidian。
4. **网络与隐私：** 无插件自身发起的网络请求、无本地 HTTP 服务、无遥测、无账号、无广告、无代码混淆（`esbuild.config.mjs` 使用 `minify: false`）。文档包含远程图片时，Obsidian 原生渲染器可能按自身权限访问对应地址。所有路径均通过本机 `obsidian://finder-pdf` URI 传递。

## 开发与结构

开发环境需要 Node.js **22.6+** 和 Python 3。依赖版本由 `package-lock.json` 固定，使用 npm 官方源。

```sh
npm ci --ignore-scripts --registry=https://registry.npmjs.org
npm test
npm run package
```

`npm run package` 执行 TypeScript 类型检查与构建，核对版本一致性与内嵌 MIT 许可证，并输出发布产物到 `dist/`。仅需编译时运行 `npm run build`。

| 路径 | 职责 |
| --- | --- |
| [`src/main.ts`](src/main.ts) | 插件生命周期、设置持久化、URI 队列、多文件 `sources` 解析、跳过聚焦与冷启动隐藏窗口 |
| [`src/workflow.ts`](src/workflow.ts) | 纯 TypeScript macOS 快速操作 XML plist 生成、状态检查、安全安装/更新与卸载 |
| [`src/settings.ts`](src/settings.ts) | 双语设置页：一键管理快速操作、脚本预览、打开系统设置与窗口隐藏开关 |
| [`src/native.ts`](src/native.ts) | 原生 PDF 接口适配、MathJax 样式复制与字体就绪处理 |
| [`src/files.ts`](src/files.ts) | 目标路径、临时导出、PDF 校验与自动编号保存 |
| [`src/i18n.ts`](src/i18n.ts) | 中英文提示、设置文案与语言回退 |
| [`styles.css`](styles.css) | 使用 Obsidian 主题变量的脚本预览样式（无内联样式） |
| [`scripts/finder-action.py`](scripts/finder-action.py) | 可选命令行快速操作生成器，与 `src/workflow.ts` 保持结构完全一致 |
| [`scripts/release.py`](scripts/release.py) | 版本一致性校验、可复现 ZIP 打包与 SHA-256 校验值 |
| [`tests/`](tests/) | 编号保存、并发导出、插件生命周期与隐藏逻辑、工作流一致性/安全/`plutil`/`zsh -n` 及 CLI 测试 |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | macOS 自动测试、编译与打包检查 |
| [`.github/workflows/release.yml`](.github/workflows/release.yml) | 从 `main` 构建发布产物、生成来源证明并上传 |

构建输出为未混淆的 CommonJS `main.js`，零第三方运行时依赖。打印子窗口关闭后，在浏览器事件循环中同步完成 PDF 校验、排他编号复制与临时目录清理，以规避旧版 Electron [关闭子窗口可能丢失异步回调的问题](https://github.com/electron/electron/issues/36858)。

## 验证范围

- **`0.3.1` 实测（2026-12-08）：** 在 macOS 26.0.1（25A362）、Obsidian 1.15.1（安装器 1.15.1 / Electron 43.8.9）上验证声明式设置页（`getSettingDefinitions()`）、`this.update()`、`setDestructive()`、`eslint-plugin-obsidianmd` 与 `typescript-eslint` 严格检查（`src/main.ts`、`src/settings.ts`、`src/workflow.ts`、`src/files.ts`、`src/i18n.ts` 均 0 错误 / 0 警告）、冷启动自动隐藏、热启动编号导出与正常退出。
- **`0.3.0` 人工实测（2026-12-07）：** macOS 26.0.1（25A362）、Obsidian 1.15.1（安装器 1.8.9 / Electron 34.3.0）。
  - 使用 `installWorkflow()` 就地升级已有 `0.2.2` 工作流，生成的两个 plist 均通过 `/usr/bin/plutil -lint`。
  - **冷启动（单文件，含中文与行内公式 `$E = mc^2$`）：** Obsidian 约 `1.15s` 短暂出现，约 `2.53s` 自动隐藏回后台（`(hidden)`），约 `4.6s` 在源目录生成有效的 47,554 字节 PDF，临时目录正常清理，Obsidian 保持后台隐藏运行。
  - **热启动（后台隐藏状态下同名冲突导出）：** 全程保持 `(hidden)`、零抢焦点，约 `1.8s` 保存 `cold-one(1).pdf`（47,554 字节），原 PDF 字节不变，临时目录正常清理。
  - **冷启动（多选 2 文件，经 `sources` 批量传入）：** 约 `1.41s` 短暂出现，约 `2.76s` 自动隐藏并将焦点交回原前台应用，约 `4.8s` 同时完成 `batch-a.pdf` 与 `batch-b.pdf` 导出，无丢文件，临时目录正常清理。
- **历史基线实测（`0.1.0` / `0.2.2`，2026-10-13）：** macOS 26.0.1、Obsidian 1.14.4（安装器 1.8.9 / Electron 34.3.0），覆盖表格、代码块、提示框、相对路径图片、原生 Mermaid 信任提示与连续编号导出。
- **自动化测试：** 38 项测试（`node:test` + `unittest`），覆盖编号保存、并发导出、本地化报错、TS 与 Python 工作流 plist 一致性、`plutil -lint`、`zsh -n`、符号链接与第三方工作流保护、重命名失败回滚、冷启动 `app.hide()`、新开仓库 `window.hide()`、热启动不隐藏/不聚焦、`hideOnLaunch: false`、多文件 `sources` 批量导出，以及声明式 `getSettingDefinitions()` / `setDestructive()` / `update()` 设置页行为。

CI 不运行 Obsidian，不能代替原生渲染检查；全新系统安装与其他 macOS/Obsidian 版本尚未人工验证。

## 版本与发布

版本变化记录在 [CHANGELOG.md](CHANGELOG.md)。发布时：

1. 同步 `manifest.json`、`package.json`、`package-lock.json` 中的版本，并更新 `versions.json` 与 `CHANGELOG.md`。
2. 运行 `npm test` 与 `npm run package`，提交并推送到 `main`，确认 CI 通过。在 `main` 上运行 **Release artifacts** 工作流，下载 `finder-pdf-release` 产物并核验来源证明。标签须与 manifest 版本完全一致（如 `0.3.0`，不加 `v`）。
3. 在 GitHub Release 上传 `main.js`、`manifest.json`、`styles.css`、`finder-pdf-版本号.zip` 与 `SHA256SUMS`，标签指向构建使用的准确提交。Obsidian 会下载前三个文件；ZIP 与校验值供手动安装和核验使用。

社区目录审核遵循[官方提交指南](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin)、[开发者政策](https://docs.obsidian.md/community-directory/developer-policies)与[插件要求](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins)。

## 许可证

[MIT](LICENSE) © 2026 Schnee013。本项目是独立的社区插件，与 Obsidian 官方没有隶属关系。

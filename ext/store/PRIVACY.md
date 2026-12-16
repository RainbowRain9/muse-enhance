# 隐私政策 — Enhance for Muse — 对话美化

- 生效日期：2026-12-15
- 适用范围：Microsoft Edge 加载项商店与 Chrome Web Store 上架的商店子集版
- 非官方声明：本扩展是独立的第三方工具，与 Anthropic、Muse 官方无隶属、合作或背书关系；「for Muse」仅表示与 Muse 网页界面的兼容用途。

## 一句话结论

本扩展的核心功能全部在用户浏览器本地运行：**不收集、不上传、不出售任何用户数据；不含广告、统计分析或跟踪代码；不下载、不执行任何远程代码。** 扩展没有开发者自建服务器，也不需要注册账号。

## 我们不收集什么

- 不收集对话内容、提示词、页面文本或剪贴板内容；
- 不收集姓名、邮箱、账号、设备标识、IP 地址（开发者侧）或浏览历史；
- 不读取、不上传 Muse 的登录凭据、Cookie 或令牌；
- 不向开发者或任何第三方发送使用统计、崩溃报告或行为数据；
- 不出售、出租或共享任何用户数据（因为根本不收集）。

扩展在 Muse 页面内读取 DOM，仅用于在本地应用主题、背景、字体、宽度、Timeline 等界面美化样式；这些处理不离开浏览器。

## 本地存储（storage）用途

所有持久化数据都只保存在用户自己的浏览器中，用于记住美化偏好：

| 存储位置                                       | 存什么                                                                | 用途                                                                                           |
| ---------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `chrome.storage.sync`                          | 核心外观子集：主题、明暗、字体预设、宽度、气泡、Timeline 开关等小字段 | 若用户已登录浏览器账号，由浏览器厂商的同步服务在用户自己的设备间同步偏好；开发者无法访问       |
| `chrome.storage.local`                         | 较大的本地配置（主题库、配色库等）                                    | 仅本机保存，不同步                                                                             |
| 页面 `localStorage`（muse.ai / museai.com 源） | 配置镜像                                                              | `document_start` 首帧同步读取，避免主题闪烁；与 `chrome.storage` 本地对账                      |
| IndexedDB                                      | 用户自己上传的本地背景图                                              | 仅本机保存与显示，不上传                                                                       |
| 页面 `localStorage`（审批清单与记录）          | 自动审批的可信清单（站点/操作/会话）、活动记录与「仅此一次」标记      | 仅本机保存，不同步；活动记录含域名、标题与会话名，可在设置「效率增强」栏导出，分享前请自行确认 |

说明：

- `chrome.storage.sync` 的同步由 Microsoft / Google 的浏览器账号体系完成，数据不经过开发者；未登录浏览器账号时自动降级为纯本地存储。
- 导入/导出（分享码 / JSON）只在用户主动操作时在本机生成或解析文件/文本，扩展不会自动外发。
- 自动审批功能（默认「只放行可信清单」，清单为空时不自动点任何卡；购买/结账/支付类永不自动放行）的全部判定与记录都在本机完成，不向任何服务器发送审批内容。
- 卸载扩展后，`chrome.storage` 与 IndexedDB 中的扩展数据由浏览器清除；页面源 `localStorage` 中的配置镜像可在浏览器站点数据设置中清除。

## 网络请求

- 扩展**不执行远程代码**：全部 JavaScript/CSS 均打包在扩展包内，商店子集版已删减「自定义 CSS」与「任意字体 URL」等可引入外部资源的入口（见 `LISTING.md` 子集删减说明）。
- 唯一可选的网络请求：当用户主动选用内置在线字体预设并开启 WebFont 加载时，浏览器会向公共 CDN（jsDelivr，`cdn.jsdelivr.net`）请求该预设的字体样式表与字体文件。请求不携带对话内容、配置、账号信息或扩展标识，且设置了 `referrerPolicy="no-referrer"`；CDN 仍可能按其自身政策记录常规访问日志（如 IP）。用户可关闭 WebFont 加载、改用系统字体预设来完全避免此类请求；本机已装同名字体时优先使用本机字体。
- 背景图在商店版仅使用内置渐变预设与用户本地上传的图片，不加载任意远程图片 URL。

> 上架前复核项：若商店审核口径要求「零网络请求」，则提交前须在商店构建中禁用内置在线字体预设的远程加载，并同步修订本节；二者只能取其一，不得在保留远程字体加载的同时宣称零请求。

## 权限与隐私的关系

- 主机权限仅限 `https://muse.ai/*` 与 `https://museai.com/*` 两个域名，用于在 Muse 页面注入美化样式；不申请 `<all_urls>`，不在其他网站运行，不进入 iframe。
- `storage`：保存上述本地偏好。
- `contextMenus`：在 Muse 页面右键菜单提供「打开美化设置」「安全模式开关」。
- 不申请 `tabs` 历史、`cookies`、`webRequest`、`scripting` 等与美化无关的权限（若后续版本新增，须先更新本政策与商店权限说明）。

## 儿童隐私

本扩展不面向儿童收集任何信息（事实上不收集任何人的信息）。

## 政策变更

若未来版本改变数据处理方式（例如新增任何收集或外发），将先更新本文件与商店数据声明，再发布新版本；无变化时不静默改口径。

## 联系方式

通过扩展商店页面所列支持渠道，或 GitHub 仓库 `RainbowRain9/muse-enhance` 的 Issues 联系开发者。

---

# Privacy Policy (English summary) — Enhance for Muse

Effective 2026-12-15. This is an independent third-party extension, not affiliated with or endorsed by Anthropic or Muse; "for Muse" denotes compatibility only.

- **No data collection.** The extension runs entirely in your browser. It collects, uploads, and sells no user data: no chat content, no personal information, no browsing history, no credentials or cookies, no analytics, ads, or trackers. There is no developer server and no account.
- **No remote code.** All JavaScript/CSS ships inside the extension package. The store build removes custom CSS and arbitrary font-URL features.
- **Local storage only.** Appearance preferences are stored in `chrome.storage.sync` (small core subset, synced by your browser vendor across your own devices if signed in; inaccessible to the developer), `chrome.storage.local`, the Muse sites' `localStorage` (first-frame mirror to avoid theme flashing), and IndexedDB (your own uploaded background image). Import/export happens only when you trigger it, locally.
- **One optional network request.** If you enable a built-in online font preset, your browser fetches that preset's stylesheet/font files from the jsDelivr CDN (`cdn.jsdelivr.net`) with `referrerPolicy="no-referrer"` and no chat content, settings, or identifiers attached. Disable WebFont loading or use system font presets to avoid it entirely. Store-build backgrounds use built-in gradients or your local uploads only.
- **Permissions.** Host access is limited to `https://muse.ai/*` and `https://museai.com/*` to apply beautification styles; `storage` saves preferences; `contextMenus` adds right-click entries on Muse pages. No `<all_urls>`, no iframes.
- Uninstalling removes extension storage; site `localStorage` can be cleared via browser site-data settings. Any future change to data handling will update this policy and the store data disclosures before release.

# 商店上架材料 — Enhance for Muse — 对话美化（EXT6）

> 状态：材料草案，提交前逐项勾选复核。依据 `docs/design/EXTENSION_DESIGN.md` §5–§6 的四项已定决策（方案 A popup 控制中心 + 页面内面板 / 商店功能子集 / Edge + GitHub zip 先行 / 审批助手进阶段五；自动审批 2026-12-16 修订为做、行为按上游标准，见 `docs/design/APPROVAL_DESIGN.md`；本材料描述的是当前提交的商店包，其中审批助手仍只提示不代点）。

## 1. 名称与商标口径（保守定稿）

- **商店名：`Enhance for Muse — 对话美化`**
  - 自有词「Enhance」在前，「for Muse」仅作兼容性表述（compatible-with 用法），不把 Muse 放在像官方产品的位置；
  - 不使用 Muse / Anthropic 官方名称作品牌主词，不使用官方标识或近似图形（图标为原创渐变圆角 + 星月/E 字形，见 `ext/icons/`）。
- **非官方声明（商店描述、options 页、欢迎页均须带）：**
  > 本扩展为独立第三方工具，与 Anthropic、Muse 官方无隶属、合作或背书关系；「for Muse」仅表示兼容用途。Muse 及相关商标归其权利人所有。
  >
  > This is an independent third-party extension, not affiliated with or endorsed by Anthropic or Muse. "for Muse" denotes compatibility only.
- GitHub 仓库与油猴版保留现名 Muse Enhance；README 须写明与商店名的对应关系，避免用户找不到（README 改动不在本批范围，提交前补）。

## 2. 单一用途说明（Single Purpose）

> 本扩展的单一用途是：美化 Muse 网页对话界面（`muse.ai` / `museai.com`）的外观与阅读体验——主题/配色/明暗、背景、字体、消息气泡与宽度、代码块样式与对话 Timeline 导航。所有功能都服务于这一用途，不做与界面美化无关的事。
>
> Single purpose: beautify the Muse web chat interface (themes, backgrounds, fonts, message layout, code-block styling, and a conversation timeline) on muse.ai / museai.com only.

## 3. 商店描述草案

**短描述（manifest `description`，≤132 字符，见 `locales/`）：**

- zh_CN：`为 Muse 对话界面提供主题、背景、字体与 Timeline 美化，全部本地运行，不收集数据。`
- en：`Beautify Muse chats with themes, backgrounds, fonts and a timeline. Fully local; collects no data.`

**长描述要点（提交时展开成文）：**

- 一键换主题：多套明/暗主题预设、强调色、毛玻璃背景与渐变/本地图背景；
- 阅读排版：字体预设（系统/内置）、字号、行高、消息宽度与气泡样式、代码块主题；
- Timeline：长对话侧边导航，快速跳转到任意一轮；
- popup 控制中心：总开关、主题快切、明暗三态、Timeline 开关；完整六栏设置在页面内面板（`Alt+,`）；
- 全本地、无收集、无远程代码、无广告无统计（见 `PRIVACY.md`）；
- 仅在两个 Muse 域名运行，不申请 `<all_urls>`，无需开启浏览器开发者模式或 userScripts 开关；
- 非官方声明（§1 原文置于描述末尾）；
- 商店版为功能子集，完整版（自定义 CSS / 任意字体 URL）见 GitHub（§7）。

## 4. 权限逐项说明（审核填写口径）

manifest 权限集（与 `docs/design/EXTENSION_DESIGN.md` §1.3 一致）：`permissions: ["storage", "contextMenus"]` + 两域名 `host_permissions`。不申请 `scripting` / `tabs` / `cookies` / `webRequest` / `<all_urls>`。

| 权限           | 声明值                 | 为什么需要（审核说明）                                                                                                                                          |
| -------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| host 权限 1    | `https://muse.ai/*`    | 在 Muse 主域名页面以 content script（ISOLATED world，`document_start`）注入主题/背景/字体等美化样式与 Timeline；这是扩展的唯一作用面之一                        |
| host 权限 2    | `https://museai.com/*` | 同上，Muse 的另一官方域名；两域名共用同一份配置镜像。仅此两域名，不进 iframe（`all_frames: false`），不在其他任何网站运行                                       |
| `storage`      | —                      | 在 `chrome.storage.sync` 保存核心外观偏好子集（主题/明暗/字体预设/宽度等），供用户自己设备间同步；`chrome.storage.local` 保存较大本地配置。数据不经开发者服务器 |
| `contextMenus` | —                      | 在 Muse 页面右键菜单提供「打开美化设置」「安全模式开关」两项（替代油猴版菜单命令），仅在两 Muse 域名页面上下文出现                                              |

补充口径：

- MAIN world 小桥（如 EXT2 结论保留）仅监听 `history.pushState/replaceState` 以感知 SPA 路由切换，不读配置、不写 DOM、不传业务数据——审核备注中主动说明；
- `commands` 若声明（≤2 个，如打开设置），在审核说明中逐项写用途；
- 审批助手（EXT8）若进入商店版，`notifications` 权限须单独评估并补说明；首发材料默认不含该权限，badge + 页面内提示即可。审批助手永不自动点击/放行，最终决定归用户。

## 5. 数据使用声明（Data disclosures 勾选口径）

与 `PRIVACY.md` 一致，Edge / Chrome 两商店统一口径：

- **收集用户数据：否。** 不收集个人身份信息、健康、财务、认证信息、个人通讯、位置、浏览历史、用户活动、网站内容中的任何一类；
- **出售/共享数据：否**（不收集，故无可出售/共享）；
- **远程代码：否。** 全部代码打包在扩展内；商店子集已删减自定义 CSS 与任意字体 URL（§7）；
- 唯一可选网络请求为用户启用内置在线字体预设时向 jsDelivr CDN 请求字体样式/文件（无对话/配置/标识，`no-referrer`），已在隐私政策披露；若审核要求零请求，提交前禁用该加载并同步改口径（二选一，见 `PRIVACY.md` 复核项）；
- 隐私政策 URL：提交时填 `PRIVACY.md` 的公开链接（GitHub 仓库文件页或 Pages），两商店填同一 URL；
- 认证三项（不向第三方出售、不作无关用途、不作信用评估）在开发者后台逐项勾选确认。

## 6. 素材清单与规格

### 6.1 图标

- `ext/icons/icon16.png` / `icon32.png` / `icon48.png` / `icon128.png`（本批已生成，原创渐变圆角 + 星月/E 字形）；
- 128 图标按商店规范预留边距（约 96×96 图面 + 16px 透明边），提交前目检小尺寸可辨识度；
- manifest `icons` 与 `action.default_icon` 引用上述四档。

### 6.2 截图：5 张，1280×800（一张一卖点）

| #   | 卖点          | 画面要求                                                |
| --- | ------------- | ------------------------------------------------------- |
| 1   | 主题对比      | 同一对话左右/上下明暗或两套主题对照，标题点明一键换主题 |
| 2   | 毛玻璃背景    | 渐变/本地图背景 + 毛玻璃面板的完整对话页                |
| 3   | Phycat / 排版 | 字体预设 + 气泡/宽度/代码块样式的阅读效果               |
| 4   | Timeline      | 长对话 + 侧边 Timeline 导航高亮当前轮次                 |
| 5   | 设置面板      | 页面内六栏设置面板 + popup 控制中心同框或拼图           |

规格与纪律：

- 每张 **1280×800** PNG/JPEG（商店接受 640×400，但统一按 1280×800 出图）；
- 用演示对话内容，**不出现真实对话、账号、邮箱等个人信息**；不出现 Muse 官方标识的放大特写；
- 截图须与商店子集版实际功能一致（不拍自定义 CSS / 任意字体 URL 控件）；
- Edge 与 Chrome 可复用同一套；文案语言以中文为主，英文版截图为可选加分项。

### 6.3 宣传图

- 小宣传图 **440×280**（Chrome 必备、Edge 可选）：图标 + 商店名 + 一句卖点（如「主题 · 背景 · 字体 · Timeline」），延续图标渐变配色，不用官方标识；
- 大宣传图 1400×560、Marquee 1400×560：首发可选，后补。

### 6.4 文案与 i18n

- manifest 名称/描述走 `_locales`（zh_CN + en），材料暂放 `ext/store/locales/{zh_CN,en}/messages.json`，构建时复制为包内 `_locales/`，`default_locale: "zh_CN"`；
- UI 本体 i18n 本期不做（中文单语），商店长描述提供中英双语，结论与 `docs/design/EXTENSION_DESIGN.md` §6.3 一致。

## 7. 商店子集删减说明

商店版是同一代码的构建开关子集（`VITE_EXT_STORE_SUBSET` 类开关），不是另一套实现：

| 删减项                          | 商店版行为                                                                                                                     | 理由                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| 自定义 CSS（`customCss*`）      | 控件不渲染；注入逻辑不进包；导入含该字段时保留存储但不生效并提示                                                               | 远程托管代码政策对任意 CSS 口径有张力，审核高风险面 |
| 任意字体 URL（`customFontUrl`） | 控件不渲染；只允许内置字体预设与系统字体族名                                                                                   | 任意外部资源加载是审核高风险面                      |
| 背景图任意 URL（`bgImageUrl`）  | 保守口径：商店版仅内置渐变预设 + 本地上传，任意 URL 输入不启用；EXT4/EXT6 评估结论若改，须同步改 `PRIVACY.md` 与本表后才可提交 | 图片虽非代码，但与「全本地」口径冲突，先保守        |

- 完整版（自定义 CSS / 任意字体 URL / 背景 URL）只在油猴版与 GitHub zip 提供；商店版设置页底部一行注明「完整版见 GitHub」（文案避商标主词）；
- 配置 schema 不分叉：子集版读到子集外字段由唯一清洗器钳制，导出时原样带出，不丢用户数据；
- 构建门禁：商店包产物 grep 断言不得出现自定义 CSS 注入与任意字体 URL 加载代码路径。

## 8. 分发顺序（Edge 先行）

1. **GitHub zip 完整版先行**：随 Release 附 zip，未打包加载真机验证 CSP 三验、权限、同装互斥；
2. **Edge 商店子集版**：审核相对宽松且免费，先验证本材料（隐私政策、单一用途、权限说明、素材）与子集删减是否过关；提交后把审核反馈落档回本文；
3. **Chrome 商店子集版**：Edge 过审且材料稳定后再提交（单独经 Rain 确认）；预留申诉周期，zip 始终兜底；
4. 两商店共用同一子集包与同一套材料，差异仅在后台字段与宣传图必备项（§6.3）。

## 9. 提交前勾选清单

- [ ] 商店名 `Enhance for Muse — 对话美化` 与非官方声明出现在描述、options、欢迎页
- [ ] 隐私政策公开 URL 可访问，内容与提交包行为一致（尤其在线字体二选一口径已定）
- [ ] 权限集与 §4 表格一致，无多余权限；MAIN 桥用途已写审核备注
- [ ] 数据声明按 §5 勾选，认证三项已确认
- [ ] 5 张 1280×800 截图 + 440×280 宣传图就绪，无个人信息、无子集外功能
- [ ] 图标四档尺寸正确，128 图标边距合规
- [ ] `_locales` zh_CN/en 已进包，`default_locale` 已设
- [ ] 商店子集产物断言通过（删减代码路径不进包）
- [ ] Edge 先提交，审核结果落档后再议 Chrome

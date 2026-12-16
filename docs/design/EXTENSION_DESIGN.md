# 阶段五设计稿：Chrome 扩展版（MV3）EXT0

- 日期：2026-12-15；状态：**四项决策已由 Rain 拍板（2026-12-15 11:09–11:12 CST 主聊天逐项确认），本文为 EXT0 设计定稿，EXT1 起按本文实现。**
- **2026-12-16 修订**：决策 4（审批助手）由 [APPROVAL_DESIGN.md](./APPROVAL_DESIGN.md) 修订——自动审批改为做，行为与默认值按上游 `muse-auto-approve` 的标准。本文 §9.1 的「不做自动审批器」及其「一律拒绝」条款作废，点击规则以设计稿 §7–§8 为准；§0、§1.1、§3、§9、§10、§12 已加注。
- 设计输入：调研报告 `~/workspace/your_files/muse-enhance-Chrome扩展调研-2026-12-15.md`（竞品 / MV3 官方方案 / linux.do 与 X 社区 / 设置弹窗设计）。
- 约束来源：`AGENTS.md`、`docs/ENGINEERING_SPEC.md`（零延迟/零闪烁红线、唯一清洗器、体积预算、禁止新增跨层环、一 Bug 一属性测试）。

## 0. 已定决策（Rain 2026-12-15）

| # | 决策点 | 结论 |
|---|---|---|
| 1 | 设置形态 | **方案 A**：popup 控制中心（总开关/主题快切/明暗/Timeline/打开设置）+ 完整六栏继续页面内面板；sidePanel 作二期评估，options 只放低频项 |
| 2 | 商店版功能范围 | **功能子集**：自定义 CSS、任意字体 URL 等外部资源功能只留油猴/zip 完整版，商店版以构建开关删减（清单见 §5） |
| 3 | 分发顺序 | **先 Edge 商店 + GitHub zip**，真机验证 CSP/权限/审核材料后再上 Chrome 商店 |
| 4 | 审批助手 | **进阶段五**（待审批汇总提醒、逐项解释、可信清单，决定由用户点）；~~**自动审批器明确不做**~~，边界见 §8。**2026-12-16 修订**：自动审批改为做，行为与默认值按上游标准（购买 / 支付永不放行是上游规则），见 [APPROVAL_DESIGN.md](./APPROVAL_DESIGN.md) |

## 1. MV3 架构

### 1.1 世界划分

- **ISOLATED world 主体**：现有 `src/main.ts` 单一入口的全部运行时（DomEngine、主题/背景/字体、Timeline、代码块、页面内六栏设置）声明为 ISOLATED world content script。共享 DOM、可用 `chrome.storage`/消息 API；与页面 JS 全局隔离，天然替代油猴沙箱。
- **MAIN world 小桥**（几十行，独立入口文件）：只做一件事——hook `history.pushState/replaceState`，以 `CustomEvent` 把「URL 可能变了」提示发给 ISOLATED 侧；ISOLATED 侧收到后**自己复核 `location`** 再走既有路由切换逻辑，防页面伪造事件。桥不读配置、不写 DOM、不传业务数据。对应油猴版 `unsafeWindow` + `window.onurlchange` 的职责，扩展版不再需要 unsafeWindow grant 等价物。
  - 备选（EXT2 实测二选一写明结论）：若仅 MutationObserver 兜底在真机切对话零闪烁达标，可不加 MAIN 桥；默认按有桥设计，桥的去留以 EXT2 真机对照记录为准。
  - **2026-12-16 修订**：阶段六自动审批给桥增加第二件事——读取 Muse 审批数据并标注到 `data-mcb-aa-*`，经 `mcb:aa-mark` 事件同步应答；仍然不读配置、不点击。见 [APPROVAL_DESIGN.md](./APPROVAL_DESIGN.md) §5.2。
- **service worker**：只做 contextMenus 注册、commands 快捷键转发、badge 状态更新、审批助手提醒调度（§8）；不持有业务状态（MV3 SW 随时被回收），状态一律落 `chrome.storage` 或页面侧。

### 1.2 构建模式

- 原生 Vite 新增 `ext` 构建模式（`vite build --mode ext`），手写 `manifest.json` 模板 + zip 打包脚本，零新框架。CRXJS/WXT 仅在手写模式出现明确痛点（HMR/多入口维护成本）时条件引入并在 todo 记录理由；Plasmo（维护模式）、vite-plugin-web-extension（将弃用）不选。
- **复用 web 构建的 GM shim**：`vite.config.ts` 现有 `gmShim` 插件把 `$` 解析为空实现（`GM_registerMenuCommand = undefined`，main.ts 自动跳过菜单注册）。ext 模式复用同一 shim 与 `src/main.ts` 单一入口，**不复制生命周期编排**；菜单职责由 service worker 的 contextMenus/action 接管（见 §2.3）。
- 产物目录与油猴/web 互不覆盖：ext 产物进独立目录（如 `dist-ext/`，含 manifest、content script、MAIN 桥、popup、SW、图标），zip 由脚本打包；油猴 `dist/muse-enhance.user.js` 与 web `muse-enhance.web.js` 路径与预算门禁不变。
- 商店子集与完整版（zip）是**同一 ext 模式的两个构建开关**（§5.2），不是两套代码。

### 1.3 manifest 要点

```jsonc
{
  "manifest_version": 3,
  "name": "<商店版名，见 §6.2>",
  "version": "<与 package.json 同步，构建时注入>",
  "content_scripts": [
    {
      "matches": ["https://muse.ai/*", "https://museai.com/*"],
      "js": ["content.js"],
      "css": ["core.css"],          // 静态核心 CSS 先注入保首帧（见 §7）
      "run_at": "document_start",
      "all_frames": false,           // 对应油猴 noframes，不进 iframe
      "world": "ISOLATED"
    },
    {
      "matches": ["https://muse.ai/*", "https://museai.com/*"],
      "js": ["bridge.js"],
      "run_at": "document_start",
      "all_frames": false,
      "world": "MAIN"
    }
  ],
  "action": { "default_popup": "popup.html" },
  "background": { "service_worker": "sw.js" },
  "permissions": ["storage", "contextMenus"],
  "host_permissions": ["https://muse.ai/*", "https://museai.com/*"]
}
```

- `matches`/`host_permissions` **只匹配两 Muse 域名**，不申请 `<all_urls>`、不进 iframe；这是审核的明显优势，逐项权限说明见 §6.3。
- `scripting` 权限默认**不申请**；仅当 EXT4 CSP 真机验证表明核心样式必须走 `scripting.insertCSS` 兜底时才评估加入，并同步更新权限说明。
- `commands` 最多给 1–2 个带 `suggested_key` 的命令（如打开设置）；现有 7 个 Alt+ 快捷键其余继续页面内 keydown，不全走 commands。
- 不需要 `userScripts` 权限（自带代码），用户零额外开关——相对 Tampermonkey MV3 的安装摩擦优势，写进商店文案。

## 2. 设置形态（方案 A）

### 2.1 popup 控制中心规格

popup 只做「当前页 + 高频」，几秒开关，完整设置不进 popup（六栏几十控件全量进 popup 直接出局；失焦即关、JS 停止，滑杆实时预览是致命伤）。

- **尺寸**：定宽 320–360px，高度按内容、≤600px；输入即持久化（不攒未保存状态）；键盘首焦落在主按钮，Esc 不拦截（浏览器默认关 popup）。
- **控件清单（首屏克制）**：
  1. 总开关 / 安全模式开关（与页面内同源状态，双向同步）；
  2. 当前主题快速切换（主题预设横排/下拉，选中即时生效）；
  3. 明暗三态（跟随系统 / 浅 / 深）；
  4. Timeline 开关；
  5. 「打开美化设置」主按钮——向当前标签页 content script 发消息打开页面内六栏面板，并关闭 popup。
- **不放 popup**：滑杆类（字号/行高/透明度等）、取色器、自定义 CSS/字体 URL 输入、导入导出长表单——全部留在页面内面板（实时预览不被打断）或 options 低频页。
- **状态来源**：popup 打开时向当前页 content script 查询当前有效状态（主题/明暗/开关），不自己维护第二份真相；非 Muse 页打开 popup 时显示「在 Muse 页面使用」空态 + 打开 Muse 按钮，控件禁用。
- **视觉**：延续页面内面板 token（主题强调色 + 浅白/深炭），明暗跟随当前 Muse 页有效明暗而非仅系统；字体/圆角/间距与面板一致，不另起设计语言。
- **通信协议极简**：popup↔content 只需「查询状态 / 切主题 / 切明暗 / 开关 Timeline / 打开设置」几个动作，消息类型枚举落档在实现批，不做通用 RPC 框架。

### 2.2 页面内面板（完整设置）

- 现有六栏设置面板原样复用（声明式控件、原生设置融合宿主、快捷入口触发器、`Alt+,`、原生设置「美化设置」入口全部保留），扩展版与油猴版同一套 UI 代码。
- 商店子集构建下，被删减功能的控件**不渲染**（§5），不是置灰占位；设置页底部注明「完整版见 GitHub」一行（文案避商标主词，§6.2）。

### 2.3 badge、contextMenus、options、欢迎页

- **badge**：非 Muse 页置灰（无 badge 文本）；Muse 页显示主题/明暗标记，tooltip 写当前主题名；安全模式启用时警告色。badge 由 SW 按标签页 URL 与 content 上报状态更新，不轮询。
- **contextMenus**：替代 `GM_registerMenuCommand`——「打开美化设置」「安全模式开关」两项，仅在两 Muse 域名页面上下文出现。
- **options 页**：只放低频项——导入/导出（分享码/JSON）、诊断信息、关于与非官方声明。不做完整设置第二份实现。
- **欢迎页**：仅 install 时打开一次——固定图标图示 → 选主题预设即时生效 → 快捷键速览 → 打开 Muse；不做功能巡演，不在 update 时重复弹。
- **sidePanel（二期评估点）**：本期不做。评估触发条件：popup+页面内面板出现明确痛点（如完整设置依赖页面注入在某些 Muse 页面形态下不可达），且与页面内面板二选一、共享控件代码，不双份维护；注意与 Muse 自身侧栏抢空间、Firefox 无此 API。

## 3. 功能对等表

| 功能 | 油猴版 | zip 完整版 | 商店子集版 |
|---|---|---|---|
| 主题/配色/明暗、背景预设与本地图、毛玻璃 | ✅ | ✅ | ✅ |
| 字体预设（内置） | ✅ | ✅ | ✅ |
| 任意字体 URL（`customFontUrl`） | ✅ | ✅ | ❌ 删减 |
| 自定义 CSS（`customCss*`） | ✅ | ✅ | ❌ 删减 |
| 背景图 URL（`bgImageUrl`） | ✅ | ✅ | ⚠️ 见 §5.1 末项 |
| Timeline、代码块、Phycat、宽度/气泡等 | ✅ | ✅ | ✅ |
| 分享码/JSON 导入导出 | ✅ | ✅ | ✅（导入时子集外字段走清洗器丢弃并提示，§5.3） |
| 审批助手（§8） | ❌（扩展专属；阶段六落地后油猴版也有，见设计稿 §5.4） | ✅ | ✅（审核态度单独评估，§8.4） |
| 自动放行（阶段六，[APPROVAL_DESIGN.md](./APPROVAL_DESIGN.md)） | ✅ | ✅ | ✅（不属于 §5.1 的删减类别；是否删减见设计稿 §14 R2） |
| 自动更新 | 油猴 updateURL | 手动换 zip | 商店自动更新 |

## 4. 与油猴版同装

- 同装检测：content script 启动时写页面标记（如 `document.documentElement.dataset` 专用键 + 版本），油猴版与扩展版谁后启动谁检测到对方，弹互斥提示（「检测到油猴版与扩展版同时启用，建议停用其一」），不自动禁用对方、不双跑渲染。标记键名与检测顺序在 EXT7 落档并加双装回归测试。
- 配置迁移通道：现有分享码/JSON 导入导出即迁移通道，油猴→扩展、双域名之间都走它；欢迎页与 options 页给迁移入口说明。

## 5. 商店子集：删减清单与构建开关

### 5.1 删减清单（商店版）

依据：远程托管代码政策对 CSS 口径有张力、任意外部资源加载是审核高风险面；linux.do 先例为上架版主动删功能换审核与稳定性。

| 删减项 | 配置字段 | 商店版行为 |
|---|---|---|
| 自定义 CSS | `customCssEnabled` / `customCss` / `customCssLive` | 控件不渲染；清洗器在子集构建下强制 `customCssEnabled=false` 且不注入任何自定义样式文本 |
| 任意字体 URL | `customFontUrl`（及依赖它的 `loadWebFont` 外部加载路径） | 控件不渲染；只允许内置字体预设与系统字体名（`customFont`/`customMono` 字体族名保留，不发网络请求） |
| 背景图任意 URL | `bgImageUrl` | **商店版删减（2026-12-15 实现批定）**：只保留渐变预设 + 本地上传；字段保留在存储中不加载、不丢数据。理由：与商店材料保守口径一致，任意外部资源面最小化；完整版保留 |

- 删减只发生在商店构建；油猴版与 zip 完整版功能不变。被删功能在商店版设置页以一行说明指向 GitHub 完整版（§2.2）。

### 5.2 构建开关

- 单一开关，如 `VITE_EXT_STORE_SUBSET=1`（命名实现批定），经 Vite `define` 注入编译期常量；子集代码路径以常量条件包裹，商店产物中被删功能的注入逻辑**不进包**（构建产物断言：商店包内不得出现自定义 CSS 注入与任意字体 URL 加载的代码路径，门禁脚本 grep 断言）。
- 开关只控制「功能面」，不分叉配置 schema：`MuseConfig` 字段全集不变，子集版读到子集外字段时由唯一清洗器 `sanitizeConfigPatch` 归一（§5.3），保证同一份配置在三版之间往返不损坏（I2 不变量不破）。

### 5.3 导入兼容

- 商店版导入含 `customCss`/`customFontUrl` 的分享码/JSON：字段保留在存储中但不生效（清洗器按子集规则钳制），UI 提示「含完整版功能字段，本版本不生效」；再导出时字段原样带出，不丢用户数据。

## 6. 分发顺序与命名商标

### 6.1 顺序（决策 3）

1. **GitHub zip 自用分发**（完整版）：随 Release 附 zip 资产，未打包加载/开发者模式安装；先真机验证 CSP 三验（§7）、权限与同装互斥。
2. **Edge 商店**（子集版）：审核相对宽松、免费，先行验证审核材料（隐私政策、单一用途、权限说明、素材）与子集删减是否过关。
3. **Chrome 商店**（子集版）：Edge 过审且材料稳定后提交；预留申诉周期（社区经验 1 小时到 10 天方差大），发布计划不卡单次提交，zip 始终兜底。

### 6.2 命名与商标

- 前车之鉴：Voyager（原 Gemini Voyager，约 16 万用户）2026-03 因名称含 "Gemini" 商标被 Chrome 商店下架近两周、换 ID 重上架。
- 商店版名称/图标/文案**不把 "Muse" 放在像官方产品的位置**：名称以自有品牌词为主、用途描述中以「for Muse」式兼容性表述出现（具体名称 EXT6 前定稿并落档）；图标不用 Muse 官方标识或近似图形；商店描述与 options/欢迎页带**非官方声明**（与 Anthropic/Muse 官方无关）。
- GitHub 仓库与油猴版保留现名 Muse Enhance；商店版名称与仓库名的对应关系在 README 写明，避免用户找不到。

### 6.3 审核材料清单（EXT6 逐项勾选）

- 开发者账号（Edge/Chrome 各一）、隐私政策 URL、数据使用声明（全本地、无收集、无远程代码——子集版口径）、单一用途说明（Muse 对话界面美化与效率增强）。
- 逐项权限说明：host 两域名（只在 Muse 页面注入美化）、`storage`（配置本地/同步镜像）、`contextMenus`（右键打开设置）；若 EXT4 后加入 `scripting`，补其用途说明。
- 素材：128 图标（96 图面+16 边）、5 张 1280×800 截图（一张一卖点：主题对比/毛玻璃背景/Phycat/Timeline/设置面板）、440×280 小宣传图。
- i18n：油猴版目前中文单语；商店版至少 manifest 名称/描述走 `_locales`（zh_CN + en），UI 本体 i18n 是否本期做在 EXT6 前定，结论落档。

## 7. CSP 真机验证清单（EXT4）

ISOLATED 世界注入 `<style>` 有社区实测可绕页面 style-src，但非官方承诺；外部资源仍按页面 CSP 判定。以下三验在 muse.ai 真机逐项做、用 `getComputedStyle`/网络面板断言，记录落档：

1. **注入 style**：ISOLATED content script 动态创建 `<style>` 与写 CSS 变量后，核心 token 是否实际生效（computed style 断言）；manifest `css[]` 静态核心 CSS 首帧是否在页面首绘前生效（零闪烁对照油猴版）。
2. **外部字体**：内置字体预设的 jsDelivr 样式表在 muse.ai CSP 下能否加载（`loadWebFont` 路径）；被拦时降级为系统字体并 UI 明示，不静默失败。
3. **背景图**：预设背景图、本地上传图（IndexedDB→object URL）、`bgImageUrl` 远程图三路分别验证；远程图被 CSP 拦时明示降级（回退预设/纯色），不留空白背景。

降级预案：核心样式若被拦，评估 `scripting.insertCSS`（不受页面 style-src 约束，但需 SW 发起、时机赶不上首帧，只作兜底）与 manifest css 扩围；结论与降级路径回归测试在 EXT4 落档。自定义 CSS 仅完整版有，同样纳入第 1 验的完整版真机记录。

## 8. storage 镜像策略（EXT5）

- **首帧不变**：启动首帧仍走同步 localStorage（document_start 同步读配置注入），`chrome.storage` 全异步不能替代首帧，零闪烁红线不破。
- **镜像方向**：localStorage 为运行时真相；启动后异步与 `chrome.storage` 对账，配置变更后节流写入镜像；**不回环写**（镜像回流只在启动对账与跨设备变更事件时单向应用，经唯一清洗器归一后写 localStorage 并刷新 UI）。
- **sync 只放核心子集**：`chrome.storage.sync` 配额总 100KB/单项 8KB/写 120 次每分钟。进 sync 的是核心外观子集（主题/明暗/字体预设/宽度/气泡/Timeline 开关等小字段，字段清单见 `ext/storage-mirror.ts` 的 `SYNC_KEYS`（主题/明暗/背景预设/气泡/字体预设/宽度/Timeline/代码块等 45 个小字段，单项记录断言 <7.5KB，不分片））；大字段留 `chrome.storage.local` 或仅本机：自定义 CSS（上限 32KB）、自定义主题库/配色库、本地背景图（IndexedDB，不进 chrome.storage）。
- **写入节流**：滑杆/取色器连续变更合并写入（尾随节流 800ms），不逐帧写 sync。
- **冲突对账**：以配置信封的更新时间戳为准（沿用现有信封机制），新者胜；双域名（muse.ai/museai.com）经同一镜像天然互通，顺带解决油猴版双域名各存一份的暂缓项（扩展版范围内）。
- **UI 明示**：仅本机项在设置控件旁标注「仅本机」；sync 不可用（未登录浏览器账号等）时静默降级为纯 local，不报错打扰。

## 9. 审批助手（决策 4，EXT8）

### 9.1 边界（硬性）

- **不做自动审批器**：不自动点击审批卡、不自动永久放行域名、不登录轮询审批、不代替用户做任何放行决定。最后点击永远归用户。
- 助手只做信息层：提醒、解释、核对、审计。任何「一键全批」「可信自动放行」形态的需求一律拒绝并引用本节。

### 9.2 规格

- **待审批汇总提醒**：页面内检测到审批卡出现时，badge 计数 + 可选桌面通知（`notifications` 权限是否申请在 EXT8 评估，默认先只做 badge+页面内提示，避免权限膨胀）；汇总视图列出当前待审批项。
- **逐项解释**：每张审批卡旁（或汇总视图内）给出域名用途与风险说明——域名归类（已知服务/未知）、请求动作类型（访问站点/发帖/发邮件/结账等高风险动作单独标红提示）、与可信清单的命中关系。解释文案为本地规则与内置知识，不发网络请求、不上传审批内容。
- **可信清单**：用户手动维护（增删在 options/页面内面板），助手只做命中核对并给建议（「在你的可信清单内」/「不在清单内，建议核对」），不因命中而自动放行、不预置默认可信域名。
- **审批历史审计**：本地记录审批出现时间、域名、动作类型、用户最终决定（由页面状态变化推断，推断不确定时记「未知」不编造）；仅本机存储，可导出/清空，不同步不上云。
- **与首发关系**：进阶段五但不与扩展首发绑定——EXT1–EXT7 先行，审批助手 EXT8 独立批次与验收；商店审核对审批相关功能的态度在 EXT6 材料中单独评估（子集版是否含审批助手以 Edge 审核反馈为准，结论落档）。

### 9.3 修订（2026-12-16，阶段六自动审批）

- 决策 4 修订：自动审批**做**。Rain 2026-12-16 指示参考 `homieyangg/muse-auto-approve` 抄入，同日补充「不另设边界，按上游标准来；设置归入效率增强」。完整设计见 [APPROVAL_DESIGN.md](./APPROVAL_DESIGN.md)，实施见 [PLAN-AUTO-APPROVE.md](../plans/PLAN-AUTO-APPROVE.md)。
- §9.1 **作废的边界**：「不做自动审批器」与「任何…形态的需求一律拒绝」。不再另设边界：可信清单初始为空（上游默认），购买 / 支付永不自动放行是上游自己的规则；可信清单与活动记录只存本机是「存储保持 localStorage」决策的结果。
- 点击规则与安全规则照抄上游（设计稿 §7、§8）：购买 / 结账 / 支付永不自动放行；没有数据答案的非网站卡不放行；按钮按白名单或文案规则取；默认开启「只放行可信清单」，优先点「始终允许」。
- 审批助手（信息层）随之从扩展专属变为三形态共有，由阶段六的自动审批功能取代（卡片识别用上游的两步：官方标记 `hatch-inline-approval-card` 优先，标记缺失时文本回退）。

## 10. 验收标准（阶段五整体）

与四批硬化同口径：属性测试 + 最小反例、CHANGELOG 同步、门禁全绿（`pnpm verify && pnpm check:budget`，ext 构建冒烟并入 verify 或独立门禁在 EXT1 定）、本地提交不 push，发布动作另行经 Rain 确认。

- **EXT0（本文）**：四项决策落档、设计稿引用调研报告、各项有明确结论；文档批 verify 全绿。✅ 本批
- **EXT1 构建**：manifest 字段精确断言（matches/run_at/all_frames/world/权限集）+ 未打包加载成功；商店子集产物断言（被删功能代码路径不进包）。
- **EXT2 MAIN 桥**：真机切对话零闪烁，与油猴版同口径对照记录；桥去留结论落档。
- **EXT3 popup/badge**：真机 popup 状态同步、badge 三态、键盘与原生入口回归无退化。
- **EXT4 CSP 三验**：§7 清单逐项记录 + 降级路径回归测试。
- **EXT5 storage**：双域名/跨设备同步真机验证 + 首帧时序无退化；sync 配额与节流测试。
- **EXT6 发布**：§6.3 材料逐项勾选；Edge 提交结果与审核反馈落档；Chrome 提交为其后单独确认动作。
- **EXT7 整体**：未打包加载、首帧与切对话零闪烁、六栏全功能、主题/背景/字体/Timeline/代码块与油猴版按 §3 对等表逐项核对；同装互斥提示与双装回归；分享码/JSON 迁移实测。
- **EXT8 审批助手**：§9.2 四项逐项验收 + §9.1 边界回归（无自动点击/自动放行代码路径，产物断言）；禁止写成自动审批功能。（2026-12-16 修订：该断言在阶段六 AA3 改写——自动点击只允许出现在 `src/features/auto-approve/click.ts`，其余审批相关源码零点击；见设计稿 §10。）

## 11. 未决项结论（2026-12-15 实现批定，保守默认）

| 项 | 结论 | 理由 |
| --- | --- | --- |
| 商店版名称 | **Enhance for Muse — 对话美化**（en: Enhance for Muse — Chat Beautifier） | 自有词在前、for Muse 兼容表述、非官方声明，避 Voyager 商标教训 |
| `bgImageUrl` 商店版 | 删减（预设+本地上传），字段保留不加载 | 外部资源面最小化，与隐私材料口径一致 |
| sync 字段清单 | `ext/storage-mirror.ts` `SYNC_KEYS` 45 字段，单项 <7.5KB 不分片，800ms 尾随节流 | 配额内、核心外观跨设备 |
| `notifications` 权限 | **不申请**，badge 计数 + 页面内汇总 | 避免权限膨胀；商店子集版含审批助手（本地规则、无额外权限），Edge 审核反馈后再评估 |
| UI i18n | 本期只 manifest `_locales` zh_CN/en，UI 本体中文 | 油猴版中文单语，UI i18n 成本与首发风险不成比例 |
| MAIN 桥 | **保留** | 几十行、只发路由提示；无真机证据证明仅 MutationObserver 切对话零闪烁等价，保留是保守默认 |

## 12. 实现记录（2026-12-15，本地提交未推送）

- EXT1 构建：Vite `ext` 模式逐入口单文件构建（content/bridge/sw 为经典脚本无 chunk import），`scripts/build-ext.mjs` 生成 manifest/core.css/图标/_locales 并打包 zip；`scripts/check-ext.mjs` 精确断言 manifest 字段、权限集、子集标记缺席、审批源码无 `.click()`；已并入 `pnpm verify`。
- EXT2 桥：`ext/bridge.ts` hook pushState/replaceState 发 `mcb:route-change`，ISOLATED 侧既有路由处理复核。**待真机**：切对话零闪烁对照。
- EXT3 popup/badge/menus/options/welcome 已实现，状态以 content 为真相源。**待真机**：popup 同步与 badge 三态。
- EXT4 CSP：静态 `core.css` 首帧 + ISOLATED 注入；字体 link 失败标记 `mcb-font-load-error`、背景图失败既有明示降级。**待真机三验**（注入 style computed 断言、jsDelivr 字体、远程背景图），未伪造结果；`scripting` 权限未申请。
- EXT5 storage：`ext/storage-mirror.ts` 启动对账 + onChanged 单向应用（唯一清洗器）+ 800ms 节流镜像，首帧 localStorage 不变。**待真机**：双域名/跨设备。
- EXT6 材料：`ext/store/PRIVACY.md`、`LISTING.md`、双语 locales、原创图标已备；截图与开发者账号/提交待 Rain（分发需另行批准）。内置字体预设仍请求 jsDelivr，已在隐私政策如实披露（可关闭）。
- EXT7 同装互斥标记 + 提示、分享码迁移通道复用；**待真机**未打包加载与对等表逐项核对。
- EXT8 审批助手：`ext/approval.ts` 纯逻辑 + 页面内汇总/badge/options 可信清单与审计导出；无自动点击代码路径（门禁断言）。
- 2026-12-16 阶段六（自动审批）：设计与计划落档（`docs/design/APPROVAL_DESIGN.md`、`docs/plans/PLAN-AUTO-APPROVE.md`），未开始实现；本文件的桥职责、对等表与 §9 边界已按修订加注。

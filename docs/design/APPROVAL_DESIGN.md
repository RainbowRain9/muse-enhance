# 自动审批设计稿（AA0）：参考 muse-auto-approve 的抄入方案

- 日期：2026-12-16；状态：**设计稿，按 [PLAN-AUTO-APPROVE.md](../plans/PLAN-AUTO-APPROVE.md) 从 AA1 起实施**。
- 决策来源：Rain 2026-12-16 指示「参考 homieyangg/muse-auto-approve 抄入，编写设计文件和计划，并更新对应文档」；同日补充两条：**不另设边界，按上游标准来**；**设置归入效率增强**。本稿修订 [EXTENSION_DESIGN.md](./EXTENSION_DESIGN.md) 决策 4（2026-12-15「自动审批器明确不做」），修订记录见 §1。
- 约束来源：`AGENTS.md`、[ENGINEERING_SPEC.md](../ENGINEERING_SPEC.md)（分层、唯一清洗器、零延迟红线、禁轮询、一 Bug 一属性测试）。
- 上游：`homieyangg/muse-auto-approve` 1.6.0（MIT，commit `41a1469`，Copyright (c) 2026 homieyangg）。抄入的代码须随文件保留 MIT 版权与许可声明（§4.4）。
- 旁证：`niparato/muse-remote-control-extension` 2.1.12.5 的自动审批部分即上游的拷贝（其 README 注明取自日文版 1.3.1.3），不单独抄。

---

## 0. 结论先行

| 问题 | 结论 |
|---|---|
| 做不做 | **做**（修订 2026-12-15 的「不做」）。 |
| 行为基线 | **与上游 1.6.0 一致**。上游的点击规则、默认值、降级链、后台审批、待决清单、可信清单、活动记录全部照抄，不另加限制。 |
| 默认值 | 与上游相同：开启，「只放行可信清单」，优先点「始终允许」，自动展开后台审批，「含操作类」关。可信清单初始为空，用户表达信任之前不会点任何卡。 |
| 什么不改 | 行为。包括上游的两条硬规则：购买 / 结账 / 支付永不自动放行；没有数据答案的非网站卡不放行。 |
| 什么改 | 只改实现方式，以满足本仓库工程规范：轮询改 observer、`innerText` 改 `textContent`、`chrome.storage` 改 localStorage、popup / options 改设置栏与页内浮层。 |
| 设置位置 | 第 7 栏「效率增强」的第一个分组。对话导出、快捷提示词、会话管理等后续效率功能进同一栏。 |
| 形态 | 油猴版、zip 完整版、商店子集版行为一致。油猴版读不到 Muse 审批数据时，走上游自己的文本规则路径。 |

---

## 1. 决策修订记录

| 日期 | 决策 | 出处 |
|---|---|---|
| 2026-12-15 | 审批助手进阶段五：待审批汇总提醒、逐项解释、可信清单、本地审计；**自动审批器明确不做**。 | [EXTENSION_TODO.md](../archive/EXTENSION_TODO.md)「已定决策 ④」、[EXTENSION_DESIGN.md](./EXTENSION_DESIGN.md) §9.1 |
| 2026-12-16 | **修订**：参考上游抄入自动审批。 | Rain 2026-12-16 指示（主聊天） |
| 2026-12-16 | **再修订**：不另设边界，按上游标准来；设置归入效率增强。本稿初版里比上游更保守的做法（默认关闭、无标记卡不点、无数据只点「允许一次」、本地命令单列、失控熔断、导入与同步禁止、商店版默认删减）全部撤回，不保留为可选项。 | Rain 2026-12-16 指示（主聊天） |

EXTENSION_DESIGN §9.1 原文「任何『一键全批』『可信自动放行』形态的需求一律拒绝并引用本节」自本稿起作废。

---

## 2. 上游调研结论

### 2.1 homieyangg/muse-auto-approve（抄入对象）

- **功能**：在 muse.ai 页面上自动点掉审批卡的「允许 / 始终允许」。两种模式：「只放行我信任的」（默认，未识别的站点 / 操作 / 会话留给用户）与「全部放行」。购买类永不自动放行。待决清单里可把一张卡升级为规则：此站点（任何会话 / 仅此会话）、此操作、此会话的全部、仅此一次。还有自动展开后台审批（其他会话、定时任务）、活动记录、从最近记录一键信任。
- **架构**：`shared.js`（规则、文案正则与纯函数，371 行）、`guard.js`（放行判定，27 行）、`content.js`（扫描、点击、待决与记录，748 行）、`bridge.js`（MAIN world，读 React fiber 与 react-query 审批队列并标注到 DOM，339 行）、`trust.js`（从活动记录生成规则，238 行），外加 popup / options / background / i18n。测试 10 个文件（`node --test`），覆盖四语按钮文案、购买解析、权限规则、不可读卡片、从记录生成规则。
- **质量判断**：决策核心小而清晰，安全设计成熟——
  1. **数据优先**：按钮角色取自 Muse 的 `decisionOptions`，不靠文案；读不到数据才退到文案。
  2. **白名单而非黑名单**：只有已知安全的 `(kind, labelKind, scope)` 组合可被自动点击，Muse 日后新增的选项一律不点。
  3. **点击前复核**：点之前重新读一遍数据，审批 ID 或按钮角色变了就不点。
  4. **购买硬否决**：从数据的 checkout / payment / purchase 字段判定，与界面语言无关；没有数据答案的动作卡不放行。
  5. **合并卡逐项**：一张卡多项审批时每轮只点一项，等 Muse 重绘。
  6. **按审批 ID 去重**：同一审批在面板与聊天区各一份时只点一次。
- **需要换实现方式的地方**（行为不变）：`setInterval` 2 秒轮询 + 300ms 防抖、`innerText`、`chrome.storage`、popup / options 入口、菜单等待的 100ms 循环。见 §4.2。

### 2.2 niparato/muse-remote-control-extension（不抄）

官方 Muse 扩展 2.1.12 的魔改版，加了三件事：Service Worker 保活重连、跨设备远程控制本机浏览器（`chrome.debugger` 驱动专用标签页）、自动审批。前两件依赖扩展 Service Worker 与 `chrome.debugger`，油猴没有对应 API，且其 `extension/` 目录是 Meta 专有代码，不能进本仓库。第三件即上游拷贝。

---

## 3. 真机核实记录（2026-12-16）

取证方式均为只读：响应头、公开静态分包、经 opencli 在后台标签页读取登录态页面的已加载分包文本与 React 结构。**未点击、未发送消息、未触发审批卡**，探针后关闭标签页。

| 事实 | 取证 | 状态 |
|---|---|---|
| muse.ai 的 CSP：`script-src 'self' 'nonce-…' 'strict-dynamic' blob: …`，无 `unsafe-inline`；`frame-ancestors 'self'` | `curl -I https://muse.ai/` | ✅ 已核实 |
| `HatchInlineApprovalCard` 是懒加载组件，只在出现审批卡时加载分包 | 已加载分包中的加载器 `d("approval_card", () => e.A(453421)…)` | ✅ 已核实 |
| 卡片标记：`[data-testid="hatch-inline-approval-card"]`、`[data-hatch-single-approval="true"]` | 懒加载分包文本 | ✅ 已核实（标记存在） |
| 表面与按钮：`data-hatch-approval-surface`（含 `'panel'` 变体）、`data-hatch-approval-primary-action="true"`（主按钮）、「Allow options」菜单、容器 `[data-hatch-composer-approval-stack]` / `[data-hatch-approval-card-deck]` | 分包文本 | ✅ 已核实 |
| 后台审批横幅：`HatchBackgroundApprovalSurface` ↔ `data-hatch-background-approval-surface` | 分包文本 | ✅ 已核实 |
| 决策选项枚举：`allow_once`、`allow_always`、`allow_always_scoped`（带 scope）、`allow_for_this_task`、`allow_for_this_scheduled_task`、`allow_for_this_artifact`、`allow_for_your_feed`、`allow_all_web_access_for_this_task`、`deny` 及 `deny_for_this_*` | 分包文本 | ✅ 已核实 |
| 审批记录字段（节选）：`approvalId`、`approvalType`、`policySubject`、`host`、`method`、`path`、`binaryPath`、`command`、`decisionOptions`、`serverPresentation`、`isActionable`、`isMalformed`、`initiatorLabel`、`scheduleId`、`outgoingMediaApproval`、`browserCheckoutApproval`、`shopifyCheckoutApproval`、`stripeLinkCheckoutApproval`、`paymentSetup`、`purchasePaymentSelection` | react-query 审批队列的记录键名（只取键名，未读取取值） | ✅ 已核实 |
| react-query 客户端可从 DOM 的 fiber 出发取到；审批查询数据形状为 `{ pending, recent, source }` | 页面内只读遍历 fiber 树 | ✅ 已核实 |
| 按钮组件的 key 形如 `${approvalId}-cta-${序号}-${kind}`（另有 `-safety-cta-` 变体） | 分包文本 | ✅ 已核实 |
| 界面文案走带哈希的 i18n（每条文案有 `hk`），按钮文字随语言变化 | 分包文本 | ✅ 已核实 |
| 审批对象不只是网站：还有本地可执行文件、网络出站（含 POST 等写方法）、定时任务、发布到动态、结账（Stripe Link / Shopify 等） | 分包文本与记录键名 | ✅ 已核实 |
| 真实渲染出的审批卡 DOM（各表面、各语言的按钮文字） | 需要一张真实的待审批卡 | ⏳ 未核实（AA3 真机验收时由 Rain 触发） |
| 油猴沙箱能否直接读到 DOM 节点上的 `__reactFiber$` | 取决于脚本管理器与注入模式 | ⏳ 未核实（AA1 探针） |
| `serverPresentation.decisionOptions` 与记录顶层的 `decisionOptions` 是否一致 | 只看到两处都有该字段 | ⏳ 未核实（AA2） |

对上游的结论：其选择器与数据读取方式与当前线上代码一致，可以照抄。

---

## 4. 范围

### 4.1 原样继承（语义不变，改写为 TypeScript）

- `shared.js`：四语正则、`optionRole`、`pickAllowButtons`、`takesTextRules`、`clickTarget`、`samePick`、`cleanText`、`normalizeHost`、`bareHost`、`hostMatches`、`parseCard`、`cardKey`、`isTrusted`、`isPurchase`、购买类型标记、`addSiteRule` / `addActionRule` / `addChatRule` / `ruleChange`、活动记录的证据合并（`markConflicts`、`rowsDisagree` 等）、`mergePending`、`sanitizeSettings`。
- `guard.js`：`canAutoApprove`、`combinePurchase`。
- `content.js`：两步卡片发现（官方标记 + 文本回退）、合并卡拆项、`handledElsewhere`、冷却与等重绘、`approve` 与点击前复核、菜单内「始终允许」、面板预览展开、后台审批（`openBackgroundApproval` / `backgroundEntry`）、待决清单同步、仅此一次、记录会话名、补全旧规则的权限类型、不可读卡片提示。
- `bridge.js`：全部——fiber 遍历、审批记录与按钮角色的标注、待审列表、按请求同步重标。
- `trust.js`：从活动记录生成规则与撤销。

### 4.2 只改实现方式（行为不变）

| 上游做法 | 本项目做法 | 原因 |
|---|---|---|
| `MutationObserver` + 300ms 防抖 + 2 秒轮询 | 专属 `MutationObserver` 廉价预筛 + 单帧 rAF 合并，无定时器 | 规范禁轮询与长防抖 |
| `el.innerText` | `textContent` | 规范禁 `innerText` |
| `chrome.storage.sync` / `.local` | localStorage，沿用上游的数据结构 | 存储保持 localStorage 是既定产品决策 |
| popup「等你决定」、options 页 | 设置栏「效率增强」+ 页内浮层；扩展 popup 保留入口 | 油猴没有 popup；完整设置归页面内面板 |
| 菜单等待用 100ms 循环 | 由 observer 等菜单节点出现 | 不用轮询，等待上限仍是 1 秒 |
| 界面四语 | 中文单语 | 项目既有约定；按钮文案匹配仍保留四语正则 |
| 安装后的欢迎页选模式 | 首次出现审批卡时，浮层与效率增强栏给一次性说明；默认值相同 | 油猴没有欢迎页 |

### 4.3 不抄

popup / badge / contextMenus / Service Worker 的实现（扩展已有等价物）、what's-new 与评分提示、`docker compose` 与安装脚本、niparato 的保活与远程控制。

### 4.4 许可

抄入的每个源文件头部保留：`// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)`，并在 README「作者、致谢与参考声明」加一条致谢。

---

## 5. 架构与分层

### 5.1 模块划分

| 文件 | 职责 | 分层依据 |
|---|---|---|
| `src/types/config.ts`、`src/config/defaults.ts` | 四个标量配置与默认值，清洗仍只走 `sanitizeConfigPatch` | 配置唯一归口 |
| `src/config/approval-rules.ts` | 可信清单、活动记录等数据的类型与唯一清洗器（移植上游 `sanitizeSettings`） | 复杂列表数据沿用自定义配色的「库」模式 |
| `src/core/approval-store.ts` | 上游 `shared.js` 的纯函数（规则、记录、证据合并）与 localStorage 读写、多标签页同步、扩展旧数据迁移 | 纯函数归 core；存储归 core |
| `src/features/auto-approve/labels.ts` | 四语正则与 `parseCard` | 数据表随功能 |
| `src/features/auto-approve/data.ts` | `bridge.js` 的移植：能力探测、直接读 fiber、读桥标注、同步应答 | 功能私有 |
| `src/features/auto-approve/card.ts` | DOM 发现：两步找卡 → 合并卡子项 → 按钮候选 | 功能私有 |
| `src/features/auto-approve/decide.ts` | `guard.js` 与按钮规则：`canAutoApprove`、`pickAllowButtons`、`clickTarget`、`samePick` | 纯函数可属性测试 |
| `src/features/auto-approve/click.ts` | **全仓库唯一对审批卡调用 `.click()` 的模块**：`approve`、点击前复核、菜单内始终允许、冷却 | 门禁按文件名断言 |
| `src/features/auto-approve/index.ts` | `FeaturePlugin`：扫描流程、observer 与调度、待决清单、后台审批、记录会话名 | 按 `FeaturePlugin` 解耦 |
| `src/features/auto-approve/trust.ts` | `trust.js` 的移植：从活动记录生成规则与撤销 | 功能私有 |
| `src/features/auto-approve/settings.ts` | 「效率增强」栏里自动审批分组的控件工厂 | 沿用各功能的 `settings.ts` 模式 |
| `src/features/auto-approve/style.css` | 浮层与清单样式（扁平选择器） | 样式随功能 |
| `ext/bridge.ts` | 在现有路由桥上增加 `bridge.js` 的标注职责，不读配置、不点击 | 扩展的 MAIN world 入口 |

EXT8 的 `ext/approval.ts`（域名规范化、解释文案）与 `ext/approval-content.ts`（全按钮文字扫描）由本功能取代：`normalizeDomain`、`explainApproval` 的解释文案并入待决清单；分类以上游的 `parseCard` 为准。

### 5.2 数据通路

Muse 的审批数据只存在于页面自己的 JS 环境。上游靠 MAIN world 的 `bridge.js` 恒定可读；本项目按形态分三种情况，**读不到时走上游自己的无数据路径**，不额外收紧：

| 级 | 名称 | 条件 | 对应上游的哪条路径 |
|---|---|---|---|
| A | 直接读取 | 当前执行环境能在 DOM 节点上看到 `__reactFiber$` 属性 | 有 `bridge.js` |
| B | 桥接 | MAIN world 小桥把审批 ID、权限类型、上传目标、购买标记、按钮角色、待审列表写成 `data-mcb-aa-*`，并通过 `mcb:aa-mark` 事件同步应答 | 有 `bridge.js` |
| C | 无数据 | A、B 都不可用 | `bridge.js` 未加载：按钮按文案规则取，购买按文案否决，非网站卡不放行，去重按卡片键加表面，后台审批只认横幅 |

- **扩展版**：`ext/bridge.ts` 已是 MAIN world 的 content script，B 级有保证。
- **油猴版**：B 级需要向页面世界注入脚本。muse.ai 的 CSP 没有放行内联脚本；`GM_addElement` 能绕过 CSP，但要新增 `@grant`。是否加 grant 由 AA1 探针结果定（§14 R3）。
- **探测时机**：首次需要时探测一次并缓存。当前级别显示在效率增强栏的状态行。

### 5.3 事件驱动

- 专属 observer 监听 `childList`（子树）与一组限定的属性。不监听 `characterData`，流式输出的文字 token 不触发任何工作。
- 回调先做廉价预筛：目标或新增节点本身是 / 含卡片、横幅、审批容器、拒绝按钮候选，才排一次 rAF 扫描；节点落在 `#mcb-root`、`[data-mcb-gen]` 内直接忽略。稳态重扫产生 0 次属性变更。
- 增量优先：只处理本轮涉及的卡片。路由切换、配置变化、规则变化时全量。
- 上游的各段冷却（§7.6）用时间戳判断，不定时器。

### 5.4 形态矩阵

| 能力 | 油猴版 | zip 完整版 | 商店子集版 |
|---|---|---|---|
| 自动审批（全部上游行为） | ✅ | ✅ | ✅ |
| 数据级别 | A 或 C | B | B |
| 设置入口 | 效率增强栏 + 浮层 | 同左，popup 另有入口 | 同左 |

自动放行不属于商店子集版既有的删减类别（自定义 CSS、任意字体 URL、背景图 URL 这类外部资源功能），默认不做删减。与扩展版同装沿用既有的共装提示，不另设规则。

---

## 6. 配置与数据模型

### 6.1 标量配置（`MuseConfig`）

| 键 | 类型 | 默认 | 对应上游 | 含义 |
|---|---|---|---|---|
| `approvalMode` | `'off' \| 'trusted' \| 'all'` | `'trusted'` | `enabled` + `mode` | 关闭 / 只放行可信清单 / 全部放行 |
| `approvalActions` | `boolean` | `false` | `includeActions` | 「全部放行」下含操作类 |
| `approvalAlways` | `boolean` | `true` | `preferAlways` | 优先点「始终允许」 |
| `approvalBackground` | `boolean` | `true` | `openBackground` | 自动展开后台审批 |

四个键是普通配置项，不特殊对待（§6.3）。

### 6.2 本机数据（不进 `MuseConfig`，沿用上游结构）

| 存储键 | 内容（上游字段） | 上限 |
|---|---|---|
| `muse-enhance:approval-rules:v1` | `sites` / `actions` / `chats` 三张可信清单 | 各 200 条 |
| `muse-enhance:approval-state:v1` | `log`（活动记录）、`allowOnce`（仅此一次）、`dismissed`、`purchasePolicy:*`（见过购买的权限类型）、`approvals`（累计）、`museChats`（会话名，供清单挑选）、`unreadable` | `log` 200 条（上游 `LOG_LIMIT`） |

规则记录与匹配语义照抄上游：

```ts
interface SiteRule { id: string; host: string; sub: boolean; chats: string[]; on: boolean }
interface ActionRule { id: string; title: string; policy?: string; site?: string; sub?: boolean; chats: string[]; on: boolean }
interface ChatRule { id: string; name: string; on: boolean }
```

- 主机名比对两侧去掉 `www.`；默认精确匹配，`sub` 为真才含子域；不支持通配符。
- 可信判定（上游 `isTrusted`）：命中开启的可信会话；或站点规则 / 操作规则命中且（不限会话或来源会话在限定内）。
- **扩展旧数据迁移**：`chrome.storage.local` 的 `approvalTrusted`（字符串数组，前导 `.` 表示含子域）转成 `sites`，`approvalAudit` 转成 `log` 行，一次性完成并写迁移标记。

### 6.3 导入、导出与同步

四个配置键是行为授权，导入时单独确认（2026-12-17 astra 审查 P1-1 修订，原「不另设限制」作废）：

- **配置 JSON**：随全量配置导出；导入时四个键被扣下展示变化（模式/含操作类/优先始终允许/自动展开），用户点「启用」才应用，未确认不改变审批权限。仅 `customCssEnabled: true` 不带 CSS 的导入同样扣下，不能借此重新启用本机已有 CSS。
- **分享码**：只带主题字段，不带（既有规则）。
- **同步镜像**：只镜像核心外观子集，不带（既有规则）；可信清单与活动记录只存本机。这是本项目「存储保持 localStorage」决策的结果，与上游用 `chrome.storage.sync` 不同；如需跨设备同步清单，另立条目。
- **商店子集构建**：不做专门钳制。
- 「全部恢复默认」恢复四个键；清单与记录保留（同自定义配色库）。
- 可信清单与活动记录的导出 / 导入放在效率增强栏（上游 options 页有同样的入口）。

---

## 7. 识别、决策与点击（照抄上游）

### 7.1 DOM 契约（全部登记进 `tests/host-selector-contract.test.ts`）

| 用途 | 选择器 |
|---|---|
| 审批卡 | `[data-testid="hatch-inline-approval-card"]` |
| 表面 | `[data-hatch-approval-surface]`（`chat` / `panel`） |
| 合并卡子项 | 卡内 `[role="button"][aria-expanded]` 且含主按钮 |
| 主按钮 | `[data-hatch-approval-primary-action="true"]` |
| 更多选项菜单 | `[aria-haspopup="menu"]`，选项在 `aria-controls` 指向的列表里 |
| 后台审批横幅 | `[data-testid="hatch-inline-approval-card"][data-hatch-background-approval-surface="true"]` |
| 面板预览行 | 审批面板 `section` 里未展开的 `button[aria-expanded="false"]` |
| 会话行 / 头像 | `[data-testid="hatch-thread-row"]`、`[data-hatch-avatar-interaction="true"]` |

### 7.2 卡片发现（上游两步）

1. **官方标记**：每张 `hatch-inline-approval-card`，有子项就按子项拆开，否则整卡是一个处理单元。带审批 ID 或有拒绝按钮即确认。
2. **文本回退**（标记缺失时）：找页面上的拒绝按钮（四语 `DENY_RE`），向上最多 6 层找到同时有允许按钮的容器，且容器文字像审批（四语 `CONTEXT_RE`）才认。这类卡没有数据答案，只有网站卡可能被放行。

每张卡经 `parseCard` 得到 `{ host, chat, title, action, policy, site }`：标题含访问动词且有域名的是网站卡，其余是操作卡；来源会话从卡片文字里取；上传卡的目标站点取自数据。

### 7.3 决策函数（上游 `canAutoApprove`）

```ts
// card.purchase：true / false 为数据答案，null 表示没有数据答案
function canAutoApprove(cfg, rules, card, userOnce): boolean {
  if (userOnce) return true;                                    // 用户在待决清单点了「仅此一次」
  if (isPurchase(card)) return false;                           // 数据标记，或标题命中购买文案
  if (card.purchase === null && !card.host && !card.site) return false;   // 没有数据答案：非网站卡不放行
  return (cfg.approvalMode === 'all' && !!(card.host || card.site || cfg.approvalActions))
    || isTrusted(rules, card);
}
```

`approvalMode === 'off'` 时不进入决策，直接列为待决。

### 7.4 按钮规则（上游 `optionRole` / `pickAllowButtons` / `takesTextRules`）

| `(kind, labelKind, scope)` | 角色 |
|---|---|
| `deny` / `deny_always` | 拒绝（永不点） |
| `allow_always` + 无 scope，或 `allow_always_scoped` + scope ∈ {`destination`, `destination_domain`} | 始终允许 |
| `allow_once` + 无 scope 或 scope 同上 | 允许一次 |
| 其余（`allow_for_this_task`、`allow_for_your_feed`、`connector_all_actions` 等） | 不可自动点击 |

- 数据读取结果分三态：`clean` 按白名单取始终允许与允许一次；`anomalous` 只取经确认的允许一次；无数据按文案（`ALWAYS_RE` / `ONCE_RE`，或带主按钮标记）。
- 任务级「全部网页访问」卡（`tool.web_fetch`）在数据干净且只有一项放行时按文案规则处理（`takesTextRules`）。
- 取哪一个由 `approvalAlways` 决定：开则始终允许优先，否则允许一次优先；读过数据的卡不会退而点文案认出的始终允许。

### 7.5 点击流程（上游 `approve` / `clickAllow` / `stillAllowed`）

1. 登记「已处理」（审批 ID，或卡片键加表面）与「等重绘」时间戳。
2. **复核**：重新读卡，审批 ID 不变、仍然允许；按最新属性重挑按钮，目标角色不变；目标仍在原位。
3. 需要时打开「更多选项」菜单取「始终允许」（上游 `openAlwaysItem`），打开前后各复核一次，取不到就按 Esc 关闭改点允许一次。
4. `target.click()`，写活动记录。

合并卡每轮只处理一项，卡片重绘后再处理下一项。

### 7.6 冷却与去重（上游常量）

| 机制 | 规则 |
|---|---|
| 同审批冷却 | 同一审批 ID 5 秒内不重复处理；没有 ID 时，另一表面的同键卡 5 秒内不重复 |
| 等重绘 | 同一张卡 1 秒内不再处理下一项 |
| 后台审批 | 「检阅」最多 10 秒点一次；同一批不可信的审批 10 分钟内不反复打开 |
| 不可读提示 | 卡片连续 3 秒读不到数据才计数，60 秒内不重复上报 |
| 菜单等待 | 上限 1 秒 |
| 记忆上限 | 见过的审批 ID 2000 个，活动记录 200 条 |

### 7.7 后台审批（上游 `openBackgroundApproval`）

没有可点的卡且开启 `approvalBackground` 时：有「检阅」横幅就点它；画面外还有待审（数据里的待审列表减去本页见过的）时，打开右侧面板的审批页；面板已开而里面都不可信，同一批 10 分钟内不再点。

---

## 8. 安全规则（与上游一致）

以下都是上游自己的规则，原样落地并编码为 `tests/invariants.test.ts` 的 **I11 自动审批安全规则**（任意设置 × 任意卡片的属性测试）：

1. 购买 / 结账 / 支付类永不自动放行（数据标记或购买文案）。
2. 没有数据答案的非网站卡不放行。
3. 只自动点击白名单或文案规则确认的允许按钮；拒绝类按钮永不点击。
4. 「只放行可信清单」模式下，未命中规则的卡不放行。
5. 「全部放行」下，操作卡须开启「含操作类」或命中规则。
6. 点击前复核：审批 ID 或按钮角色变了就不点。
7. 冷却期内同一审批至多点击一次。
8. `approvalMode = 'off'` 时零点击。
9. `dispose()` 后零残留：observer、监听、属性、浮层、内存状态。

---

## 9. 界面规格

### 9.1 设置面板第 7 栏「效率增强」

- **定位**：效率与工作流增强的归属栏（[ROADMAP.md](../ROADMAP.md) §一.3 的类别）。自动审批是第一个分组；之后落地的对话导出、快捷提示词库、会话文件夹与置顶各占一个分组。
- **组织方式**：一个功能一个顶层分组，内容多的部分折叠，栏位不随功能增多而变长。
- **分组 · 自动审批**：
  - 状态行（`role="status"`）：数据级别、是否读到审批卡、不可读卡片提示。
  - 模式三态：关闭 / 只放行可信清单 / 全部放行；「含操作类」；「优先点始终允许」；「自动展开后台审批」。
  - **待你决定**：当前等待的卡（站点或操作、来源会话），每项按类型给出：此站点（任何会话 / 仅此会话）、此操作（任何会话 / 仅此会话）、此会话的全部、仅此一次；购买类只有「仅此一次」。信任后立即点掉并写规则。
  - **最近活动**（折叠）：最近记录，可信的行上有「信任」按钮（任意会话 / 仅此会话），可撤销；可导出。
  - **可信清单**（折叠）：站点 / 操作 / 会话三张表，可改作用范围、停用、删除、导出 / 导入。
- **顺序**：建议放在「布局导航」之后、「通用与数据」之前，让通用类保持在最后。
- **名称**：暂定「效率增强」，id `productivity`；副标题「自动审批与工作流增强」。见 §14 R1。
- 设置壳 `src/ui/settings.ts` 已到 500 行上限，先把自定义 CSS 编辑器控件抽成 `src/ui/custom-css-controls.ts` 腾出空间。

### 9.2 页内浮层

承接上游 popup 的「等你决定」：有待决卡时出现在右下角，列出每一项与作用范围按钮；没有待决项时不出现。节点沿用 `aside[data-mcb-approval][data-mcb-gen]` 约定，样式走本功能的样式表与面板 token。首次出现审批卡时给一次性说明（上游是安装后的欢迎页）。

### 9.3 扩展侧

badge 计数沿用现有 `approvalCount` 消息，数字取待决项数。popup 增加一行待决计数与「打开效率增强设置」。`ext/options.html` 的审批区块移入效率增强栏。

一期不新增快捷键与脚本菜单项，入口是第 7 栏与浮层。

---

## 10. 门禁变更

| 门禁 | 现状 | 变更 |
|---|---|---|
| `scripts/check-ext.mjs` | 断言 `ext/approval.ts`、`ext/approval-content.ts` 零 `.click()` | 改为：自动点击只允许出现在 `src/features/auto-approve/click.ts`，其余审批相关源码零 `.click()` |
| `tests/host-selector-contract.test.ts` | 26 项宿主选择器 | 登记 §7.1 全部选择器并补卡片 fixture；真实 DOM 快照仍待 Rain 提供后补命中率断言 |
| 分栏数断言 | `=== 6`（`tests/settings.test.ts` 的 `TAB_ORDER`、`tests/settings-runtime.test.ts`、`tests/mobile-sheet.test.ts`、`tests/batch4.test.ts`、`scripts/check-web.mjs`） | 改为 7 |
| `scripts/check.mjs` + `tests/meta-header.test.ts` | grant 恰三项 | 不变（除非 §14 R3 决定加 `GM_addElement`） |
| `tests/ext-approval.test.ts` | 测 `ext/approval.ts` | 改为测 `src/core/approval-store.ts` 里对应的纯函数 |
| 新增 `tests/auto-approve.test.ts` | — | 决策、规则、按钮白名单、清洗、记录合并的属性测试与最小反例；happy-dom 卡片 fixture 的点击目标断言；dispose 零残留；稳态零属性变更 |
| `tests/invariants.test.ts`、`tests/performance.test.ts` | — | 增 I11；增操作计数用例（流式 100 批无卡片时零卡片扫描） |

---

## 11. 体积与预算

- 预估：`src/` 净增约 1,000–1,300 行，产物增加约 45–60 kB（上限以当时 `scripts/check-budget.mjs` 为准）。`ext/` 侧删重复逻辑（不计入 `src/` 预算）。
- 流程：每批实测 → 先去重与清理死代码 → 仍有缺口则三处同步上调（`scripts/check-budget.mjs`、`tests/release-budget.test.ts`、ENGINEERING_SPEC §2.4），只留约 3% 余量。不为凑体积删行为，不开 minify。

---

## 12. 与上游的差异

只剩形态与工程规范带来的差异，都不改变点击规则：

| 方面 | 上游 | 本项目 | 影响 |
|---|---|---|---|
| 调度 | 2 秒轮询 + 300ms 防抖 | observer + rAF | 无（只更及时） |
| 存储 | `chrome.storage` | localStorage；清单与记录不同步 | 换设备不跟随 |
| 入口 | popup / options | 效率增强栏 + 页内浮层 | 无 |
| 界面语言 | 四语 | 中文 | 无 |
| 首次引导 | 欢迎页选模式 | 一次性说明，默认值相同 | 无 |
| 数据读取 | 恒有 MAIN world 桥 | 油猴版可能只有无数据路径 | 油猴版购买只按文案识别、按钮按文案取 |
| 覆盖范围 | `all_frames`，含侧栏里的 muse.ai | 顶层文档（`@noframes`、入口顶层帧守卫） | iframe / 侧栏里的页面不处理 |

---

## 13. 风险与已知限制

- **提示注入**：上游自述「自动放行跳过了人对助手可访问内容的人工检查」。Muse 读了被植入指令的网页后发起的操作，只要落在放行范围内就会通过。这是上游的标准行为，写进用户文档。
- **Muse 改版**：卡片标记或数据形状变化时退到文本回退；文本回退也认不出就只提示。
- **油猴沙箱差异**：三家脚本管理器的注入模式不同，A 级是否可用因环境而异；C 级下购买只靠文案识别。
- **同装**：与 muse-auto-approve 同装会各点一次（其 README 同样说明装两份会跑两份）。
- **活动记录内容**：含域名、标题与会话名。只存本机，导出前提示。

---

## 14. 待 Rain 确认项

| # | 事项 | 结论 |
|---|---|---|
| R1 | 效率增强栏的名称与位置 | ✅ 已定（2026-12-16）：「效率增强」，id `productivity`，放在「布局导航」之后、「通用与数据」之前。 |
| R2 | 商店子集版是否随首批带上自动放行 | ✅ 已定（2026-12-16）：带上（不属于既有删减类别），§5.4 / §10 不再改。 |
| R3 | 油猴版是否加 `@grant GM_addElement` | AA1 探针后定：A 级在常用管理器下可用就不加。（取证步骤已发 Rain 2026-12-16，等结果。） |
| R4 | 发版版本号 | 发版时定；日常仍优先补丁号。 |

> 预算（2026-12-16 补充，经 Rain 决定）：设计稿 §11 预估的净增量按「一步上调到终态预估 +3% 余量」处理——上限改为 460 kB / gzip 132 kB / 8,100 行（`scripts/check-budget.mjs`、`tests/release-budget.test.ts`、ENGINEERING_SPEC §2.4 三处同步），AA8 实测后如低于预估再回收。

---

## 15. 参考

- 上游源码与说明：https://github.com/homieyangg/muse-auto-approve （README「Modes and trusted rules」「What it clicks and what it skips」「Limitations」）。
- 旁证：https://github.com/niparato/muse-remote-control-extension 。
- 本仓库：[EXTENSION_DESIGN.md](./EXTENSION_DESIGN.md) §9.3、[EXTENSION_TODO.md](../archive/EXTENSION_TODO.md)（阶段五决策 ④）、[ENGINEERING_SPEC.md](../ENGINEERING_SPEC.md)、[ROADMAP.md](../ROADMAP.md) §一.3 与 §二.3。

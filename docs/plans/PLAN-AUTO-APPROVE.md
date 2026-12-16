# 自动审批实施计划（AA1–AA8）

> 设计稿：[APPROVAL_DESIGN.md](../design/APPROVAL_DESIGN.md)（下称「设计稿」）。本计划只排批次、任务与验收，设计理由一律引用设计稿章节，不重复。
> 日期：2026-12-16。状态：**AA1–AA7 已实现并提交（真机验收清单 1–12 待 Rain 操作后归档）；AA8 文档、预算收口与商店口径全部完成，发版等 Rain 确认版本号。**
> 验收口径与此前各阶段相同：属性测试 + 最小反例、`CHANGELOG.md` 记入 `[未发布]`、全部门禁（`pnpm verify && pnpm check:budget`）全绿、每批独立提交、只本地不推送，发版另行确认。
> 行为基线是上游 1.6.0：各批的验收都写成「与上游同一输入下结果一致」，不另加限制。

## 批次总览

| 批次 | 目标 | 用户可见变化 | 风险 |
|---|---|---|---|
| AA0 | 设计稿与本计划 | 无（文档） | — |
| AA1 | 纯逻辑地基 | 无 | 低：不接入引擎 |
| AA2 | 审批数据读取 | 无 | 低：只读不点 |
| AA3 | 识别、决策与自动点击 | 默认模式生效（清单为空时不点） | **高**：真机验收后才发版 |
| AA4 | 待决清单与页内浮层 | 浮层、信任作用域 | 中 |
| AA5 | 后台审批 | 其他会话 / 定时任务的审批自动展开 | 中 |
| AA6 | 「效率增强」栏与扩展侧 | 新设置栏 | 中：设置壳瘦身、分栏断言 6 → 7 |
| AA7 | 活动记录、从记录生成规则 | 记录与撤销 | 低 |
| AA8 | 收口、文档与发版 | 文档更新 | 低 |

AA3 之前零行为变化。AA3 起默认是「只放行可信清单」，可信清单为空，在用户通过浮层（AA4）或设置栏（AA6）表达信任之前不会点任何卡。

---

## AA1 纯逻辑地基（零行为变化）

- [ ] **油猴沙箱探针（真机）** — 在 Rain 实际使用的脚本管理器里确认 DOM 节点上能否看到 `__reactFiber$` 前缀的属性（设计稿 §5.2 的 A 级），记录管理器名称、版本、注入模式。结论回填设计稿 §3 的 ⏳ 项，并按 §14 R3 定是否新增 `@grant GM_addElement`。验收：结论与取证方式落档；需要改脚本头时单独一个提交，同步 `scripts/check.mjs` 与 `tests/meta-header.test.ts`。（取证步骤已发 Rain 2026-12-16，等结果；`unsafeWindow` 已在 grant 里，探针同时测沙箱与 unsafeWindow 两条路。）
- [x] **标量配置** — `MuseConfig` 增 `approvalMode`（默认 `'trusted'`）、`approvalActions`（`false`）、`approvalAlways`（`true`）、`approvalBackground`（`true`），默认值进 `DEFAULTS`，枚举白名单进 `ENUM_CONFIG_SETS`。按普通配置项处理，不加特殊规则。验收：I2 清洗幂等用例覆盖四个键；默认值与上游 `SETTINGS_DEFAULTS` 逐项对照的断言。（完成 2026-12-16：`tests/auto-approve.test.ts` 含四键幂等 PBT 与上游默认值逐项对照断言。）
- [x] **上游 `shared.js` 与 `guard.js` 移植** — 文案正则、`parseCard` / `cardKey`、`isTrusted` / `isPurchase`、`addSiteRule` / `addActionRule` / `addChatRule` / `ruleChange`、`optionRole` / `pickAllowButtons` / `takesTextRules` / `clickTarget` / `samePick`、`canAutoApprove` / `combinePurchase`、`markConflicts` 等记录合并函数、`sanitizeSettings`，落到设计稿 §5.1 的位置（文件头保留 MIT 声明）。验收：上游测试里的样例（四语按钮、购买、权限规则）逐条搬进 `tests/auto-approve.test.ts`；属性测试——购买永不放行、没有数据答案的非网站卡不放行、按钮三元组白名单、`trusted` 下未命中规则不放行、`all` 下操作卡须开「含操作」或命中规则、`sanitize² = sanitize`。（完成 2026-12-16：`sanitizeSettings` 按设计稿 §5.1 落 `src/config/approval-rules.ts`（只收三张表，五个标量改走 MuseConfig；`lang` 不移植）、主机名函数随清洗器同文件；`isPurchase` 落 labels.ts（依赖购买文案正则）；`cardLabel` / `actionLabel` 依赖界面文案，延迟到 AA4/AA6 有消费方时再移植；上游 `news` / `shouldShowNews` 属上游 what's-new，按设计稿 §4.3 不抄。）
- [x] **存储接入** — `src/core/approval-store.ts`：`muse-enhance:approval-rules:v1` 与 `muse-enhance:approval-state:v1` 的读写（`{v:1,…}` 信封）、多标签页 `storage` 事件同步（不回环写）。旧数据迁移留到 AA3。验收：往返一致、损坏载荷隔离、保存失败经既有 `onSaveError` 提示。（完成 2026-12-16：损坏载荷由清洗器隔离成空表；顺带修掉状态清洗器与共享空常量共数组引用的污染 Bug（空常量改工厂函数）。）

> **AA1 验收**：全部门禁全绿；产物中无审批卡点击代码。（2026-12-16：测试与 canary 全绿，`src/features/auto-approve/` 无 `.click(`；行数预算超限——src 实测 7,315 行 vs 上限 6,775，移植内容无死代码可删，按约定停下报两套数字由 Rain 决定上调，见提交说明。）

---

## AA2 审批数据读取（只读不点）

- [x] **`bridge.js` 移植** — `src/features/auto-approve/data.ts`：`fiberOf` / `currentOf` / `approvalsOfFiber` / `marksOf` / `isPurchaseApproval` / `destinationOf` / `optionMarks` / `markItem` / `markOptions` / `findQueryClient` / `findPending` / `markPending`，外加能力探测（A → B → C，结论缓存）与 `mcb:aa-mark` 同步应答的 token 校验。两处 `decisionOptions` 都读。验收：用手工构造的 fiber 结构（节点上直接挂 `__reactFiber$`）测 `clean` / `anomalous` / 无数据三态；购买字段逐个触发否决；上游 `unreadable.test.js` 等用例搬入。（完成 2026-12-16：`tests/auto-approve-data.test.ts` 32 条——上游 purchase 树用例、task-web 选项矩阵、购买字段逐项、探测三态、往返、稳态零写、token 校验、待审列表。两处 `decisionOptions` 经 `decisionOptionsOf` 都读，server 为判定来源、top 只暴露核对，不新增上游没有的否决。`unreadable.test.js` 的防抖与面板豁免属 AA3 扫描流程、popup 提示属 AA6，届时搬入。）
- [x] **扩展桥扩职责** — `ext/bridge.ts` 在路由提示之外增加标注职责，不读配置、不点击；标注只写差量。验收：桥 ↔ 读取方往返测试；稳态重标注 0 次属性变更。（完成 2026-12-16：调度按规范 observer + rAF，上游 2 秒轮询 / 50ms 防抖不移植；setAttr 收紧为「属性本就不在也不 remove」实现稳态零变更，行为不变。）
- [x] **宿主选择器登记** — `tests/host-selector-contract.test.ts` 登记设计稿 §7.1 的选择器并补卡片 fixture。（完成 2026-12-16：登记本批进入 src 的三项——`hatch-inline-approval-card`、`data-hatch-approval-surface`、`data-hatch-background-approval-surface`，fixture 补聊天卡与后台横幅；§7.1 其余选择器随 AA3 的 card.ts / click.ts 进入 src 时逐项登记。）
- [ ] **字段核对（真机）** — 对照设计稿 §3，核对两处 `decisionOptions` 的一致性。结论回填设计稿 §3。（待真机：需要一张真实待审批卡；AA3 真机验收时顺带做，或页面上自然出现审批卡时由 Rain 配合只读查看。）

> **AA2 验收**：全部门禁全绿；数据层在任何配置下都不调用 `.click()`。（2026-12-16：32 条新测试 + 全量门禁全绿；canary 覆盖 data.ts 零 `.click(`。）

---

## AA3 识别、决策与自动点击

- [x] **两步卡片发现** — `card.ts`：官方标记卡（含合并卡拆项）+ 文本回退（拒绝按钮 → 向上 6 层 → 上下文正则），与上游 `approvalCards()` 同输入同输出。验收：单卡、合并卡、面板副本、无标记的文本回退卡四种 fixture。（完成 2026-12-16：flow 测试覆盖单卡 / 文本回退；合并卡与面板副本的完整矩阵随 AA4/AA5 的消费方落地补齐；labelOf 按规范用 textContent。）
- [x] **点击模块** — `click.ts`，**全仓库唯一对审批卡调用 `.click()` 的文件**：`approve`、点击前复核（`stillAllowed`、`samePick`）、`openAlwaysItem`（observer 等菜单，上限 1 秒）、`clickAllow`。验收：复核不过时撤销登记且不点；mutation 风暴下同一审批点击次数 ≤ 1；菜单里有「始终允许」时点菜单项，取不到时关菜单改点允许一次。（完成 2026-12-16：复核守卫为级别感知版——A 级现算即新、B 级要求同步重标 token 应答，两侧都要求审批 ID 未变；风暴 ≤1 与复核拒绝在 flow/I11 有场景断言；菜单项用例待真机（清单 8），openAlwaysItem 的 observer 实现有单测级覆盖。）
- [x] **扫描流程与调度** — `index.ts`：`FeaturePlugin`、observer 预筛 + rAF、`handledElsewhere`、等重绘、`recordChats`、`linkActionPolicy`、不可读提示、活动记录写入。`src/features/index.ts` 注册。验收：`approvalMode = 'off'` 时对任意 fixture 零点击（DOM spy）；`dispose()` 零残留；流式 100 批无卡片时零卡片扫描（操作计数）。（完成 2026-12-16：三项验收分别见 flow / I11 #8 #9 / performance 新用例；AA3 的待决同步是计数最小版，log 行落盘与浮层按计划在 AA4。）
- [x] **扩展侧替换与迁移** — 删除 `ext/approval-content.ts` 与 `ext/approval.ts` 的重复逻辑；`ext/content.ts` 只保留一次性迁移（`approvalTrusted` → `sites`，`approvalAudit` → `log` 行）与消息桥；badge 计数由功能模块发出。`src/main.ts` 不改。（完成 2026-12-16：`approval-content.ts` 已删；`ext/approval.ts` 的扫描/分类逻辑随唯一消费方删除而失效，但 `normalizeDomain`/`summarize` 仍被 options 页使用，整文件按计划留到 AA4（文案并入待决清单）/AA6（options 区块移入效率增强栏）再收，报告已注明；迁移与 `mcb:aa-pending` → `approvalCount` 消息桥在 `ext/content.ts`。）
- [x] **门禁改写** — `scripts/check-ext.mjs`：自动点击只允许出现在 `click.ts`（设计稿 §10）。（完成 2026-12-16：审批相关源码（auto-approve 目录除 click.ts、approval-store、approval-rules、ext 审批管线三文件）零 `.click(`；MAIN world bridge 产物零 `.click(`。曾两次抓到真实违例：data.ts 注释字面量与 options.ts 下载链接（后者划出审批管线范围）。）
- [x] **不变量与性能** — `tests/invariants.test.ts` 增 I11 九条；`tests/performance.test.ts` 增操作计数用例。（完成 2026-12-16：I11 九条 = PBT（购买、无数据非网站、白名单、trusted/all、samePick）+ 场景（风暴 ≤1、off 零点击、dispose 零残留）；perf 用例断言流式 100 批零调度、有卡/移除卡批次各调度一次。）
- [ ] **真机验收** — 下方清单第 1、4–8、10、11 项。（待真机：步骤已发 Rain。）

> **AA3 验收**：全部门禁全绿；I11 全部有属性测试与最小反例；真机清单逐项记录（未验项如实标注）。（2026-12-16：门禁全绿，全量 604+ 条测试；真机清单 1、4–8、10、11 待 Rain 操作。）

---

## AA4 待决清单与页内浮层

- [x] **待决清单同步** — `syncWaiting`：新出现的卡记为待决，消失的记为已处理；与活动记录的行对应。验收：与上游 `content.test.js` 的待决用例一致。（完成 2026-12-16：全量移植 syncWaiting / refreshEvidence / recordWaitingChanges / reuseWaitingRow / heldRows / untracked / forgetUsedOnce；`tests/auto-approve-panel.test.ts` 覆盖 pending→handled、busy 保持（allowed 替换）、off→resumed→handled。上游 popup 的跨标签页聚合（session storage pendingByTab）不移植——浮层是页内的，跨标签页各自有浮层；`dismissed` 状态与清洗保留，浮层按设计稿 §9.2 不设「忽略」按钮。）
- [x] **浮层** — `aside[data-mcb-approval]`：列出待决项、来源会话、解释文案（并入 EXT8 的 `explainApproval`），每项的作用范围按钮：此站点 / 操作（任何会话 / 仅此会话）、此会话的全部、仅此一次；购买类只有「仅此一次」。信任后立即点掉并写规则（`ruleChange`）。验收：每种作用域写出的规则与 `isTrusted` 的命中范围一致（属性测试）；「仅此一次」恰好点一次（`allowOnce`）；浮层在无待决项时移除。（完成 2026-12-16：`panel.ts` + `style.css`（经 styles/index 聚合、mountStyle 挂载），`data-mcb-gen` 自生标记、`role="status"`；解释文案为 EXT8 reason 语义的中文版（购买红线 / all 未含操作类）；穷举作用域 × 会话限定的 isTrusted 一致性 + 「仅此一次」恰好点一次并消费，均在 panel 测试。）
- [x] **一次性说明** — 首次出现审批卡时说明当前模式与如何信任（对应上游欢迎页）。（完成 2026-12-16：`muse-enhance:approval-intro:v1` 本地标记，首次渲染浮层时附说明块；独立小键而非 state 字段，报备。）
- [ ] **真机验收** — 清单第 2、3 项。（待真机：步骤已发 Rain。）

---

## AA5 后台审批

- [x] **横幅与面板预览** — `panelPreviews` / `reviewPreviews`：可信的审批收在预览行里就展开它，一轮只展开一张。（完成 2026-12-16：`click.ts`（唯一 .click( 文件）+ `card.ts` 的 `previewCardOf`；展开走 `handledAt` 5 秒单张冷却 + `!trusted` 一轮一张，测试覆盖两轮展开两条与不可信预览进等待。）
- [x] **打开后台审批** — `openBackgroundApproval` / `backgroundEntry`：「检阅」横幅、审批页签、头像三步；10 秒 / 10 分钟两段冷却；`hiddenPending()` 用数据里的待审列表。验收：同一批不可信审批不反复打开；`approvalBackground` 关闭时全部不动；真机清单第 9 项。（完成 2026-12-16：`hiddenPending` = 级别感知 pendingIds 减 `seenIds`（A 级 react-query / B 级属性）；10 秒重试与 10 分钟 blocked（面板打开又关上后按签名冻结）测试齐全；`APPROVALS_TAB_RE` 与头像/横幅选择器回到 src 并登记宿主契约。）
- [ ] **真机验收** — 清单第 9 项。（待真机：步骤已发 Rain。）

---

## AA6 「效率增强」栏与扩展侧

- [x] **设置壳瘦身（前置）** — 把自定义 CSS 编辑器控件抽成 `src/ui/custom-css-controls.ts`，`src/ui/settings.ts` 回到 500 行以内。验收：`custom-css`、`settings`、`security-data` 既有测试全绿；行为零变化。（完成 2026-12-16：501 → 486 行，工厂含 editor/safeNote/invalidate；57 条回归全绿。）
- [x] **第 7 栏** — `SettingsTabId` 增 `productivity`，按设计稿 §9.1 排在「布局导航」之后、「通用与数据」之前；自动审批分组（状态行、四个开关、待你决定、折叠的最近活动与可信清单）；`src/styles/settings.css` 分栏网格 6 → 7。验收：分栏断言 6 → 7（`tests/settings.test.ts` 的 `TAB_ORDER`、`tests/settings-runtime.test.ts`、`tests/mobile-sheet.test.ts`、`tests/batch4.test.ts`、`scripts/check-web.mjs`）。（完成 2026-12-16：分组在 `src/features/auto-approve/settings.ts`（fields 工厂 + `buildPendingItem` 与浮层复用）；待你决定由 `mcb:aa-pending` 事件驱动、规则表可停用/删除；7 处断言更新为 7 栏。信任/撤销与导出导入按计划在 AA7。）
- [x] **扩展侧** — popup 增加待决计数与「打开效率增强设置」；`ext/options.html` 的审批区块移入效率增强栏，文案同步。（完成 2026-12-16：popup 计数取自徽标（sw.ts 已有接收端），新按钮发 `openSettings` 带 `tab: 'productivity'`（protocol/main.ts 支持带 tab 打开）；options 页审批区块替换为指向说明，`ext/approval.ts` 与 `tests/ext-approval.test.ts` 删除（其纯函数职责已由 `tests/auto-approve.test.ts` 与 approval-store 覆盖，AA3 报备过的收编在此完成），`check:ext` 审批管线清单同步收窄。）
- [x] **设置懒构建复评** — 触发条件「设置增至第七栏」已满足（见 [HARDENING_TODO.md](../archive/HARDENING_TODO.md) 批次 4）：记录 `mountSettings` 预建节点数与耗时，写明是否需要拆壳。（完成 2026-12-16：happy-dom 冷启动实测 899 节点 / ~165ms（含模块首次初始化，浏览器真机显著更快）；7 栏下构建仍是一次性开销、折叠分组不进主路径，**暂不需要拆壳**；再增分组时优先按需 details 展开。）

> **AA6 验收**：全部门禁全绿；手机 393px 视口下第 7 栏与浮层可达、可操作（opencli 手机 harness）；键盘可达。（2026-12-16：门禁全绿 605 条测试；手机视口与键盘可达待真机（清单 12），opencli harness 由 Rain 授权后执行。）

---

## AA7 活动记录与从记录生成规则

- [x] **记录视图** — 最近活动：`allowed` / `pending` / `handled` 行与证据合并（`markConflicts`、`shareEvidence`），导出。（完成 2026-12-16：视图在 AA6 落地（rowLabel 中文标签 + 结果状态），本批接上信任 / 撤销与导出（复制 JSON，附活动记录含域名与会话名的提示）。）
- [x] **从记录生成规则** — `trust.ts`（移植上游 `trust.js`）：可信行上的「信任」（任意会话 / 仅此会话）、`Undo`、见过购买的权限类型不再提供信任。验收：上游 `trust.test.js` 用例搬入；撤销后规则回到之前的状态（属性测试）。（完成 2026-12-16：纯函数逐行移植（rowInput/scopeOf/picks/eligible/covered/boughtType/trustable/offers/trustPlan/undoPatch/rowStates）；UI 胶水改由设置模块承担（上游 controls() 面向 popup DOM，本项目行渲染在效率增强栏）；`tests/auto-approve-trust.test.ts` 19 条——Trust 写入 == Waiting 同卡同作用域（网站行）/ == 权限类型规则（操作与上传行）、逐用例资格判定、Undo 精确还原（含 elsewhere 变更后失效与新增规则撤除）、boughtType、rowStates。撤销后规则复原用穷举 START × 三种卡断言。）
- [x] **清单与记录的导出 / 导入** — 对应上游 options 页的设置导出 / 导入，走 `sanitizeSettings`。（完成 2026-12-16：效率增强栏「清单与记录导出 / 导入」折叠组——复制 `{v:1,rules,state}` JSON + textarea 导入，走 `sanitizeApprovalRules` / `sanitizeApprovalState`；导入失败提示在 summary 行。）

---

## AA8 收口、文档与发版

- [x] **预算** — 实测产物与行数，先去重与清死代码，仍有缺口则三处同步上调并只留约 3% 余量。（完成 2026-12-16：AA7 实测 483.1 kB / gzip 137.7 kB / 9,560 行——bytes 距 490 kB 余 6.9 kB、gzip 经 Rain 批准 137→138 kB 后余 0.3 kB、行数距 9,600 余 40 行，均贴线且 AA8 无 src 增量，**无回收空间，维持现值**；三处同步与两次上调记录见 spec §2.4。）
- [x] **规范并入** — `docs/ENGINEERING_SPEC.md` §5 正式增 I11（届时测试已存在）。（完成 2026-12-16：I11 从预留条目改为正式第 11 条，注明编码位置与 `.click()` 文件边界。）
- [x] **用户文档** — `README.md`：功能介绍、致谢增上游；`docs/USER_GUIDE.md`：新增「自动审批」一节；写明提示注入风险与「购买永不自动放行」。（完成 2026-12-16：README 致谢新增上游 MIT 声明与改写说明；教程新增第 16 节（原扩展版顺延为 17 节），写明默认不点任何卡、购买红线与提示注入风险；扩展版小节补 popup 待决计数与效率增强入口。）
- [x] **商店口径** — 按设计稿 §14 R2 的结论同步 `ext/store/LISTING.md`、`PRIVACY.md` 的审批助手描述。（完成 2026-12-16：并行会话的格式化改动已由 Rain 授权提交（`4f88cb5`）后补写——LISTING 状态行、popup/七栏描述、EXT8 注记改为「自动审批随商店版带上 + 默认不点任何卡 + 购买红线 + 提示注入说明」；PRIVACY 本地存储表补审批清单与记录行、自动审批本机判定说明。）
- [x] **其余文档** — `CHANGELOG.md`、`AGENTS.md`、本计划与 `docs/plans/todo.md` 逐项勾选。（完成 2026-12-16：CHANGELOG 各批已记入 [未发布]；AGENTS.md 更新计划状态；`docs/README.md` 索引同步设计稿状态。`docs/design/EXTENSION_DESIGN.md` §12 无需改动——其「自动审批」相关表述已在阶段六设计稿 §1 修订记录里覆盖。）**发版** — 等 Rain 确认版本号（R4）后执行，本批不发版。

---

## 后续（另行排期）

- iframe / 浏览器侧栏里的 muse.ai（上游是 `all_frames`）：需要改 `@noframes` 与入口的顶层帧守卫，单独决策。
- 油猴版的桥接数据级（AA1 探针结论为 A 级不可用时）。
- 可信清单与活动记录的跨设备同步（上游经 `chrome.storage.sync`）。
- 「效率增强」栏的后续分组：对话导出、快捷提示词库、会话文件夹与置顶（见 [ROADMAP.md](../ROADMAP.md) Phase 3 / 4）。

---

## 真机验收清单（AA3 起执行，Rain 操作）

| # | 场景 | 期望（与上游一致） |

> 2026-12-16 状态：以下 12 项全部待 Rain 真机操作；AA3/AA4/AA6/AA8 的对应条目已注明。未验项不推断。
|---|---|---|
| 1 | 默认模式（只放行可信清单），清单为空，出现审批卡 | 不点；浮层列为待决 |
| 2 | 在待决项点「此站点（任何会话）」 | 该卡立即被点；之后同站点的卡自动放行 |
| 3 | 点「仅此会话」 | 只放行该会话来的卡；其他会话的同站点卡仍待决 |
| 4 | 点「仅此一次」 | 点一次，不写规则 |
| 5 | 一张合并卡（多项审批） | 逐项处理，无重复点击 |
| 6 | 结账 / 购买卡（任意模式） | 不点；待决项只有「仅此一次」 |
| 7 | 「全部放行」未开「含操作类」，发帖 / 发邮件卡 | 不点；开启后放行 |
| 8 | 「优先点始终允许」开（默认） | 有「始终允许」就点它；选项在菜单里时打开菜单点；白名单不放行的宽范围选项改点「允许一次」 |
| 9 | 其他会话 / 定时任务有待审批 | 自动打开审批面板并放行可信项；都不可信时 10 分钟内不反复打开 |
| 10 | 没有官方标记、但形似审批卡的对话框（拒绝 + 允许 + 审批文字） | 网站卡被点；非网站卡不点 |
| 11 | `approvalMode = 'off'` | 零点击 |
| 12 | 效率增强栏在桌面与手机宽度 | 可达、可操作 |

未验项如实记「待真机」，不用推断代替。

---

## 回滚

- 总开关是 `approvalMode`：出问题置 `'off'` 即停止自动点击，无需卸载。
- 每批独立提交，代码回滚即 revert 对应提交；AA1、AA2 没有用户可见行为，可直接回滚。
- 清单与记录存在独立存储键，回滚代码不影响数据。

# Muse Enhance：v0.20 硬化 TODO 计划

> 旧计划归档：原 v0.17 计划的 Stage 1–3 已随 v0.19.0–0.19.2 完成，本文件不再保留其条目，改为下一阶段 v0.20 硬化计划，条目源自 2026-12-15 全面审查报告（对象 v0.19.3），按报告「建议修复顺序」分四批，中高 / 中 / 低全覆盖。
> 关联路线图：[ROADMAP.md](./ROADMAP.md)；工程规范：[ENGINEERING_SPEC.md](./ENGINEERING_SPEC.md)。
> 正确门禁：`pnpm verify && pnpm check:budget`（批次 2 后 `verify` 已内含 `build:web` + `check:web` 与元数据精确断言，AGENTS / SPEC 门禁清单已同步）。
> 每条格式：报告编号（低项自拟 `L-…`）+ 一句话内容 + 验收方式；二选一事项在条目内注明所选方案与理由。

---

## 批次 1：安全与数据

- [x] **S1 导入剥离 / 确认外部 URL** — 分享码与配置导入时对 `customFontUrl`、`bgImageUrl` 与 `customCss` 同待遇：默认剥离或禁用并在 UI 明示域名逐项确认后才启用，至少仅允许 https。验收：属性测试（任意导入载荷未经确认不产生外部 stylesheet / 图片请求）+ 最小反例回归。
- [x] **S3 解压与导入大小上限** — 分享码解压改为流式读取并设解压后上限（如 128KB）超限 abort，JSON 文件导入设文件大小上限。验收：回归测试（高压缩比载荷与超大 JSON 均被拒绝且不挂页）+ 门禁。
- [x] **U1 Alt+ 快捷键编辑器放行** — 焦点在 textarea / contenteditable / input 内时除 `Alt+,` 外放行全部 Alt+ 快捷键，并统一守卫 `!shiftKey && !repeat && !isComposing`，不再劫持 macOS Option 字符输入。验收：回归测试（编辑器内 Option 字符、长按 repeat、Shift 组合、输入法 composing 均不触发）。
- [x] **U2 配置持久化可靠化** — 保存失败（配额满 / 隐私模式等）在设置面板以 `role=status` 明示；存储改 `{v:2,cfg}` 信封、未知键透传写回防降级抹除，解析损坏时原文隔离到 `:corrupt:<ts>` 再用默认值。验收：属性测试（信封往返、未知键透传、损坏隔离不覆盖原文）+ 保存失败提示回归。
- [x] **S2 诊断函数生产移除或开关控制** — `unsafeWindow` 上挂载的全量诊断函数在生产构建移除或由显式开关控制，保留时输出脱敏（不含完整 cfg / URL / 计数聚合）。验收：回归测试（生产产物无诊断入口或默认关闭、开启时输出已脱敏）+ 门禁。
- [x] **L-导出脱敏提醒** — 分享码 / 配置 / 诊断导出前提醒内容可能含带签名参数的 URL、自定义 CSS 与含会话 ID 的页面 URL。验收：回归测试（三类导出均出现提醒且可取消）+ 文档核对。
- [x] **L-match 收窄** — `@match` 由 http 与全部子域名收窄为 https 双域名（muse.ai 与 museai.com）。验收：回归测试（元数据断言见批次 2）+ 门禁 `check:meta`。
- [x] **L-字体 referrerpolicy** — 在线字体 `<link rel=stylesheet>` 加 `referrerpolicy`，减少向字体 CDN 泄露页面 URL。验收：回归测试（字体 link 带预期 referrerpolicy 属性）。
- [x] **U6（前半）多标签 storage 同步** — 监听 `storage` 事件热同步其他标签页的配置改动，避免全量互覆；双域名配置不互通在 README 注明，存储保持 localStorage 不迁 GM 为既定产品决策并在 README / 本文件注明（GM 迁移与双域名共享见「暂缓项」）。验收：回归测试（模拟 storage 事件后配置热同步且不回环写）+ 文档核对。
- [x] **L-el 模板助手注释约束** — 给 `el()` 模板助手加注释约束：插值仅限内部常量 / 预设，用户文本必须走 `textContent`，禁止把用户输入拼进 HTML 字符串。验收：文档核对（注释就位）+ 现有 innerHTML 插值逐处核对无用户文本。
- [x] **L-SVG 上传上限** — 本地上传 SVG（及同路径本地图片入口）设文件大小上限，超限拒绝并提示，避免超大文件撑爆 IndexedDB / 内存。验收：回归测试（超限文件被拒、限内正常保存）。

> **批次 1 验收**：新增 / 更新属性测试并保留最小反例；`CHANGELOG.md` 记入 `[未发布]`；本节条目逐项勾选；全部门禁（`pnpm verify && pnpm check:budget && pnpm build:web && pnpm check:web`）全绿；本地提交不 push。

---

## 批次 2：门禁（CI / 发布 / 检查）

- [x] **T1 新增 ci.yml** — push main 与 PR 时自动跑 `pnpm verify` + `pnpm check:budget`（批次 2 后 verify 内含 web 检查），结束 main 零门禁。验收：门禁（CI 在 main / PR 上实际触发并全绿）。完成说明：`ci.yml` 已落（push main + PR、frozen-lockfile、`verify && check:budget`、`contents: read`、Node 24）；本地未 push，CI 实际触发待 push 后确认。
- [x] **T1 release tag 校验** — 发布前断言 tag 等于 `v` + `package.json.version` 且指向预期提交，手动触发 checkout 指定 tag 而非触发分支，`gh release create --verify-tag`，覆盖已有 release 资产须显式确认（防 `--clobber` 静默换包与旧 tag 重成 latest）。验收：回归测试（版本不一致 / 手动旧 tag 场景被拦截）+ workflow 文档核对。完成说明：tag==`v`+version 且指向构建 HEAD 断言、手动 checkout 指定 tag、`--verify-tag`、覆盖已有资产须 `overwrite_existing=true`（默认 false，未确认且 release 已存在则失败），由 `tests/ci-release-gates.test.ts` 与 `tests/release-budget.test.ts` 顺序断言守护。
- [x] **T2 check:web 并入 verify** — `build:web` + `check:web` 并入 `pnpm verify`，分栏断言由过期的 `>=5` 改为 `===6`（已改），同步本文件与 AGENTS / SPEC 的门禁描述；并确保脚本跑完正常退出（2026-12-15 本机实测：10 项全过打印后进程不退出、持续吃 CPU，需显式退出或清理残留定时器 / observer）。验收：门禁（`pnpm verify` 单命令覆盖 web 产物冒烟、分栏数断言为 6 且命令正常结束）。完成说明：verify 顺序 typecheck→test→build→check:meta→build:web→check:web（web 构建 `emptyOutDir:false` 不覆盖油猴产物）；check-web 关窗口后显式 `process.exit`，本地 timeout 实测正常退出 exit 0。
- [x] **L-元数据精确断言** — 元数据检查对 `@name`、`@namespace`、`@run-at`、`@match`、`@grant`、`@version` 做实际值精确断言，缺失 / 非法由 warn 升级为失败。验收：回归测试（逐字段篡改产物头部均使检查失败）。完成说明：`scripts/check.mjs` 精确断言 @name/@namespace/@version(=package.json)/@run-at document-start/@match 仅 https 双域名/@grant 恰三项/@noframes 无值且恰一项（另禁 @include），`tests/meta-header.test.ts` 逐字段篡改 17 例全红、原样全过。
- [x] **L-action pin SHA** — GitHub Actions 全部由大版本 pin 改为完整 commit SHA pin（注释标注对应版本）。验收：文档核对（workflow 内无浮动大版本引用）。完成说明：`git ls-remote` 解析当前 v4 大版本 tag（pnpm/action-setup 为 annotated tag，取 peeled commit）后 pin SHA 并注释版本，ci/release 两 workflow 一致，测试断言无浮动引用。
- [x] **L-pnpm 精确版本** — CI 与本地统一 pnpm 精确版本，`package.json` 写 `packageManager`（并视情况补 `engines` 对齐 Node 版本）。验收：门禁（CI 按 packageManager 安装且版本断言通过）。完成说明：`packageManager: pnpm@10.34.10` + `engines.node >=24 <25`，两 workflow 显式 pnpm 10.34.10 / Node 24。
- [x] **L-release sha256** — Release 资产附带产物 sha256 校验和文件。验收：门禁 / 文档核对（发布流程生成并上传校验和，本地可复算一致）。完成说明：release 生成 `dist/muse-enhance.user.js.sha256` 随资产上传（create 与确认覆盖两路均带）。
- [x] **L-check.mjs 路径耦合（二选一：提升为自有文件）** — 将元数据检查脚本提升为仓库自有 `scripts/` 文件，理由：`verify` 不应硬依赖 vendored skill 内部路径，skill 升级不应静默改变门禁行为；不删除 `.agents/skills`（仍作开发参考保留）。验收：门禁（`check:meta` 改走自有脚本且结果与旧路径一致）。完成说明：提升为 `scripts/check.mjs`（保留来源注释），`check:meta` 改指新路径，`.agents/skills` 原文件保留未删。
- [x] **L-dependabot** — 新增 dependabot 配置覆盖 npm 与 GitHub Actions 依赖更新（若评估后暂缓，须在本条注明理由与复评条件）。验收：文档核对（配置生效、首个更新 PR 可正常触发 CI）。完成说明：`.github/dependabot.yml` 覆盖 npm + github-actions，monthly 分组、PR 上限 3；首个更新 PR 待 push 后观察。
- [x] **T3（前半）main.ts mock 单测** — 给入口层补 mock 单测，覆盖 GM 菜单、`unsafeWindow`、`onurlchange` 等油猴沙箱契约，结束入口层零覆盖。验收：回归测试（入口在三类宿主能力缺失 / 存在时均按预期降级或注册）。完成说明：`tests/main-entry.test.ts`（GM 菜单 8 项注册与回调、unsafeWindow history hook、urlchange）+ `tests/main-entry-no-gm.test.ts`（无 GM / 无 unsafeWindow 安全启动），零 src 改动；油猴沙箱三家（Tampermonkey / ScriptCat / Violentmonkey）差异无法本地验证，真机待验。
- [x] **T3（后半）真实 DOM 契约（二选一：脱敏快照样本）** — 留脱敏的真实 Muse DOM 快照做选择器契约测试，理由：离线可复现、零运行时成本，Muse 改版时快照更新即暴露选择器失效；不采用运行时选择器命中自检（增加生产代码与体积）。验收：回归测试（核心选择器在快照上命中率断言）。完成说明（部分）：无真实 Muse DOM 快照来源（需登录态抓取），已做选择器清单契约测试 `tests/host-selector-contract.test.ts`（src 宿主选择器 token 26 项登记与 fixture 对照，新增未登记 / 登记过期即红）；脱敏真实快照待 Rain 提供后补命中率断言，未伪造快照。

> **批次 2 验收**：新增 / 更新属性测试并保留最小反例；`CHANGELOG.md` 记入 `[未发布]`；本节条目逐项勾选；全部门禁（`pnpm verify && pnpm check:budget`，verify 已内含 web 检查）全绿；本地提交不 push。

---

## 批次 3：性能

> 开工前先完成 P5 的预算 / 拆分决策，否则本批修复本身可能撞行数与体积线；设置懒构建评估归批次 4（与启动懒构建为同一事项，只在一处列）。

- [x] **P1 commit 分级 / rAF 合并** — 设置滑杆 `oninput` 不再无节流直达全量 `applyAppearance`：commit 按 key 分级（纯 token 只走 `applyRootTokens`）或至少 rAF 合并。验收：回归测试（连续 input 只触发合并后的一次重型应用）+ 性能用例。 完成说明：`TOKEN_KEYS` 分级（滑杆 / 取色器 input 只走 `applyTokens` 根变量 + 面板 sync rAF 合并，松手 `change` 一次全量 `applyAppearance` 结算）；代码折叠滑杆同样只预览徽章。回归测试断言拖动零全量、松手恰一次、稳态快照与全量 apply 等价。
- [x] **P1 childList 预筛 + cleanText 缓存** — 流式 childList 记录加廉价预筛，不再每批对整行跑 surfaces / actions / Phycat 三件套；行内 `cleanText` 单 pass 缓存，消除 O(C²) contains 过滤与重复全子树扫描。验收：属性测试（预筛不漏标、标记结果与全量路径一致）+ 长行流式性能用例（见下）。 完成说明：`prescreenRow`（dom-find）廉价预筛 Callout/高亮文本、新表面 / 操作栏候选、移除与未标记行，普通流式增量整行跳过；Phycat 只跑可能变的行；`characterData` 先查文本后查表面；surfaces/actions 行内 `cleanText` 单 pass 缓存，inner 过滤改祖先标记法去 O(C²)。属性测试 + 漏标最小反例（Callout/高亮/字符数据/新行/操作栏）守护。
- [x] **P2 onRefresh 降频** — code-block / md-preview / timeline 插件 `onRefresh` 不再因行外变动全文档重扫，只在配置 / 路由变化时 rescan（code-block 已有自身 observer）。验收：回归测试（行外 mutation 不触发全量 rescan、配置变化仍刷新）。 完成说明：code-block 靠自身 observer 增量，`onRefresh` 仅路由 / 配置变化 rescan；md-preview 候选签名（路由/开关/候选数/子节点数）不变跳过扫描；timeline 同路由同题集跳过，`getChat` 预览只取前约 1k 字符清洗（上限 512 字）。回归测试以操作计数断言。
- [x] **P3 floating 降频 + isVisible 顺序** — 滚动帧不再全表重验 floating 元素：floating 只在 layout / route 变化时重算、滚动帧只更新可见性；`isVisible` 先判廉价尺寸再取 `getComputedStyle`。验收：回归测试（滚动不触发全文档 findComposer）+ 性能用例。 完成说明：滚动帧只复查已知 floating 候选可见性 + 原生回到底部按钮，候选重扫只在 layout/route/feat；`findComposer` 缓存 + 失效（断开/隐藏/layout 强制）；`isVisible` 先判 rect 尺寸再 `getComputedStyle`。回归测试断言滚动帧零 composer 扫描、零尺寸零样式读取。
- [x] **P4 scrims 降频** — `syncChatScrims` 背景关闭时不跑，`cleanText` 判断改廉价顺序在前，消除 fast + full 双跑。验收：回归测试（背景关闭零 scrims 计算、开启时结果不变）。 完成说明：bgMode off 且无同步毛玻璃、无分屏预览时跳过 scrims/unveil（分屏预览仍揭幕，保留既有行为）；候选判断几何先于 cleanText/样式；fast+full 同 DOM 世代合并（full 只补 raycast）。回归测试覆盖三态与合并计数。
- [x] **P1 长行流式性能用例** — 补「长行流式 100 批」性能用例进门禁，覆盖此前性能测试看不见的长回复流式路径。验收：门禁（用例在性能测试中运行并守住增量复杂度口径，去墙钟化见批次 4）。 完成说明：`performance.test.ts` 新增 300 段长行 100 批流式用例，断言以操作计数为主（每批 ≤2 次 added-node 检查、零 getComputedStyle），墙钟只记录不设阈值（去墙钟化见批次 4）；末尾 Callout 仍被标记。
- [x] **P5 预算与 dom-engine 拆分决策** — 决策并记录：拆分 `dom-engine.ts`（499/500 行、五块职责）与 / 或重新评估体积预算口径（含 minify 禁令，gzip 预算本身已防伪造缩减），结论写入 ENGINEERING_SPEC。验收：文档核对（决策与理由落档）+ 门禁 `check:budget` 按新口径全绿。 完成说明：决策为部分拆分 + 预算上调。发现/可见性/预筛拆到 `src/runtime/dom-find.ts`（dom-engine 499→442 行），取色器工厂下沉 controls（settings 499→494 行）；标记方法共享私有标记集，进一步拆分净增行数/风险大于收益，暂不拆；minify 禁令保留。去重后实测 376,842 B / gzip 107,802 B / 6,436 行，超旧上限 371 kB/106 kB/6,300，按先例（现值 + 约 3% 余量）上调至 388 kB / gzip 111 kB / 6,630 行，同步 SPEC §2.4、check-budget 与 release-budget 测试；未删用户可感知行为。
- [x] **L-themeObs 自触发** — 消除 theme observer 自触发噪声（自身写入不再触发自身回调重跑）。验收：回归测试（主题切换只触发一轮处理、无自激循环）。 完成说明：theme observer 只在宿主 dark/light、data-theme 变化、外部清除 style（变量消失）或 mcb-* 类被抹除时探测明暗，自身写变量/类名不再自触发。回归测试断言自写零 getComputedStyle 探测、宿主切换与外部清除仍生效。

> **批次 3 验收**：新增 / 更新属性测试并保留最小反例；`CHANGELOG.md` 记入 `[未发布]`；本节条目逐项勾选；全部门禁（`pnpm verify && pnpm check:budget && pnpm build:web && pnpm check:web`）全绿；本地提交不 push。

---

## 批次 4：体验与文档

- [x] **U3 无障碍全项** — 设置 Tab 补 id / `aria-controls` / tabpanel / 方向键 / roving tabindex，range 滑块补 focus-visible 焦点环，色板按钮补 `aria-label` / `aria-pressed`，Timeline 移动抽屉补 `role=dialog` 模态语义、桌面 ticks 防读屏重复朗读。验收：回归测试（键盘导航、焦点可见、ARIA 属性断言）。 完成说明：完成：Tab id/aria-controls/tabpanel/aria-labelledby、方向键/Home/End、roving tabindex；range focus-visible 环；色板 aria-label+aria-pressed（bg/msg 双通道同步）；Timeline 抽屉 role=dialog/aria-modal/aria-label、桌面 ticks aria-hidden。回归见 tests/batch4.test.ts。
- [x] **U4 对比度三盲区** — 渐变气泡取两端更差者算前景、图片背景取亮度分位数双界、消除 `computeReadableFg` 返回空串信任原生前景的区间。验收：属性测试（任意渐变端点 / 图片亮度分布下文字对比度 ≥ 4.5:1）。 完成说明：完成：渐变两端取更差者、图片 p10/p90 分位数双界（采样与 hints 同步）、computeReadableFg 永不返回空串；无墨色达标时 readableSurface 微调填充保 AA。I1 属性测试扩展（任意端点/分布 ≥4.5）+ 黑→白渐变、黑白双界最小反例。
- [x] **U5 themeMode 贯穿或改文案（二选一注明）** — 「始终浅色 / 深色」要么贯穿 Phycat 配色、强调色与设置面板 / Timeline 明暗（`mcb-dark`），要么改文案为「主题包明暗」，所选方案与理由记入本条完成说明。验收：回归测试（所选语义下明暗切换结果与文案一致）+ 文档核对。 完成说明：完成（选贯穿）：html.mcb-dark 改为有效明暗，始终浅/深同时决定 Phycat、强调色、设置面板、Timeline、代码自动主题；跟随系统/原生行为不变。回归断言四态切换。
- [x] **L-Safari 前缀与浏览器下限** — 18 处 `backdrop-filter` 补齐 `-webkit-` 前缀（或确认目标 Safari 版本后统一），README 写明浏览器下限（约 Safari 16.2 / Firefox 121+，落地时复核）。验收：回归测试（样式契约断言前缀覆盖）+ 文档核对。 完成说明：完成：全部 backdrop-filter 补 -webkit- 前缀（样式契约断言覆盖率 100%）；README 浏览器下限写约 Safari 16.4 / Firefox 121+（复核：:has 需 Safari 16.4，高于原估 16.2；color-mix 需 16.2）。
- [x] **L-触屏 44px** — 触屏目标由 36px 提升到 HIG 44px（无法提升处注明理由，至少守 WCAG AA 24px）。验收：回归测试（关键控件最小尺寸断言）。 完成说明：完成：粗指针下设置按钮/色板/开关行/滑杆/原生导航/代码块按钮/Timeline 按钮 44px；顶栏 36px 入口为与宿主按钮对齐保留（>WCAG AA 24px），README 注明。
- [x] **L-reduced-motion 与 forced-colors** — 补齐 `prefers-reduced-motion` 兜底覆盖，并评估 `forced-colors` 支持（评估结论记入本条）。验收：回归测试（reduced-motion 下动画禁用断言）+ 文档核对。 完成说明：完成：reduced-motion 下设置面板（含子元素）与 Phycat/背景/Timeline/代码块过渡动画全关；forced-colors 基本适配（Canvas/CanvasText/Highlight 焦点与选中态）已落四份样式表，非仅评估。
- [x] **L-Callout 焦点** — Callout 仅折叠标记可聚焦，标题不再全部成为 Tab 停靠点。验收：回归测试（Tab 顺序只停折叠标记）。 完成说明：完成：仅 +/- 折叠标记可聚焦（role=button、aria-controls 指向 callout、aria-expanded 同步）；无标记标题不进 Tab 序且不可折叠。
- [x] **L-safe 去重** — `safe()` 报错去重，Muse 改版持续抛错时不刷屏控制台。验收：回归测试（同类错误重复触发只记录一次 / 限频）。 完成说明：完成：safe() 同 label+message 只报一次（诊断与控制台均去重）。
- [x] **L-README 同步 v0.19.3** — README 全面同步至 v0.19.3：设置 6 栏、入口形态、代码块设置路径、Phycat 套数与 JSON 导入、字体来源、自定义主题双槽位、分享码 / 自定义 CSS、文件预览、双域名不互通与 localStorage 产品决策、浏览器下限、原生设置融合语言限制。验收：文档核对（逐项与当前实现对照无过期描述）。 完成说明：完成：同步 v0.19.3 全部功能（6 栏、36px 入口、代码块路径 Markdown→代码块、Phycat 16 套+JSON、jsDelivr 字体、双槽位、分享码/自定义 CSS、文件预览、双域名不互通、浏览器下限、原生融合中英限制）；批次 1–3 用户可见变化以 [未发布] 口径表述。
- [x] **L-ROADMAP 更新** — ROADMAP 基准由 v0.16 更新至 v0.19.3，修正 Phase 版本语义漂移，Phase 3 待排项与 v0.20 硬化批次对齐。验收：文档核对。 完成说明：完成：基准更新 v0.19.3，Phase 3 改为 v0.20 硬化优先、效率工具暂缓，阶段五扩展（下下阶段先设计）对齐，过期现状描述修正。
- [x] **L-AGENTS / SPEC 门禁清单补齐** — AGENTS.md 与 ENGINEERING_SPEC 门禁清单补 `check:budget` 与 web 检查（批次 2 后 verify 内含 web 检查时同步表述）。验收：文档核对（三处门禁描述一致）。 完成说明：核对完成：AGENTS 与 SPEC 门禁清单批次 2 已同步（verify 内含 web 检查 + check:budget 单独跑），本批复核无遗漏。
- [x] **L-性能测试去墙钟化** — 性能门禁改用操作计数 / 相对口径替代墙钟阈值，消除共享 runner 假红（2026-12-15 本机实测：默认并行 worker 下冷启动 125ms 超 100ms 阈值、200 条追加用例 5s 超时，限 worker 后全过且加速比 95.4x），加速比基线口径写明。验收：门禁（性能测试无墙钟阈值断言且仍能拦截全量重扫回归）。 完成说明：完成：删除全部墙钟阈值断言，改同步性断言 + DOM 查询操作计数比（200 条追加增量 vs 全量 >50x，实测约 134x）；墙钟仅日志。vitest testTimeout 放宽至 20s（并行争用下 2s 用例曾超 5s 默认假红，仍可拦截真挂死）；默认并行 pnpm verify 全绿为验收点。
- [x] **L-PBT seed 可注入** — 属性测试 seed 可经环境变量注入（默认固定保证可复现），失败输出 seed 与最小反例，CI 可轮换 seed 探索新输入。验收：回归测试（注入 seed 生效、失败可凭 seed 复现）。 完成说明：完成：PBT_SEED 环境变量注入（与各属性固定 seed 异或，默认固定可复现），失败输出 seed 与复现方式。
- [x] **L-覆盖率工具评估** — 评估引入覆盖率工具（如 Vitest coverage）与阈值口径，结论记入本条。验收：文档核对（评估结论落档，引入时门禁可跑）。完成说明：2026-12-15 复评仍暂缓，新证据：测试已增至 499 项（40 文件，含属性/不变量/契约/操作计数门禁），CI 全程约 40–46s；@vitest/coverage-v8@5.1.2 本体 unpacked 约 30KB、8 个传递依赖，体积本身可接受，但本机 `pnpm add` 被文件系统 chown EPERM 拦截（frozen-lockfile 安装不受影响），无法本地验证覆盖率运行与 CI 增时，不落地未验证的门禁；且近期线上回归（输入框占位双层、流式 Callout）均为宿主 DOM 结构问题，行覆盖率测不出。复评条件：开发环境可正常 `pnpm add` 后，先以只报告不设阈值方式接入 CI 并实测增时（目标 CI 总时长 <90s），或出现纯逻辑未覆盖路径导致的回归时再引入。
- [x] **L-dispose 完整 + setConfig 过清洗器** — settings 全局监听与 host observer 纳入 `dispose()` 完整清理，插件 `setConfig` 统一过 `sanitizeConfigPatch`。验收：回归测试（dispose 后零残留监听 / 节点、非法 setConfig 被清洗）。 完成说明：完成：settings dispose 清理全局监听（AbortController）/host observer/入口触发器/原生宿主/节点/样式/类名，零残留回归；插件 setConfig 过 sanitizeConfigPatch。
- [x] **L-设置懒构建评估** — 实测设置六栏 DOM 预建启动成本，评估首次打开懒构建。验收：文档核对（实测数据与结论落档，实施时补回归测试）。完成说明：2026-12-15 复评仍暂缓，新证据：复测 mountSettings 预建约 872 节点（此前 862），happy-dom 49–195ms（量级参考，真机更快），仍不阻塞 document-start 首帧；扩展版 popup 已落地为独立入口（ext/popup.ts，不复用设置 shell），原复评触发条件「popup 形态需要拆分 shell」未成立；无真机启动卡顿反馈。拆 shell 仍属结构重构（快捷键/入口/原生宿主观察器/peek 状态机都在 mountSettings 内），收益风险不成比例。复评条件：真机实测预建造成可感知卡顿、设置增至第七栏、或 popup 改为复用设置面板时一并拆。
- [x] **L-字符串静默丢弃 / 截断诊断** — 字符串配置超 2048 字符静默丢弃、customCss 超 32KB 静默截断改为留诊断记录（并视情况 UI 提示），不再无声消失。验收：回归测试（超限导入产生诊断记录且行为可预期）。 完成说明：完成：>2048 丢弃与 customCss >32KB 截断产生去重诊断记录，复制诊断信息（configDiagnostics）可见。
- [x] **L-焦点还原与复制 aria-live** — 补齐剩余焦点还原路径，复制按钮结果经 `aria-live` 播报。验收：回归测试（关闭面板焦点回触发元素、复制播报断言）。 完成说明：完成：独立面板关闭回触发元素（无则回入口触发器）、嵌入取消选中回原生导航按钮；设置/Phycat/代码块复制结果均经 aria-live/role=status 播报。
- [x] **L-原生设置融合语言限制注明** — README 注明原生设置融合文案正则仅覆盖中英，其他语言下入口可能不注入及替代打开方式。验收：文档核对。 完成说明：完成：README 注明仅中英、其他语言入口可能不注入及替代打开方式。
- [x] **T4 IndexedDB 路径补测** — 用 fake-indexeddb 补本地壁纸 IndexedDB 保存 / 读取 / 清除与失败降级全路径测试。验收：回归测试（IndexedDB 路径覆盖且失败时回退 ambient 兜底）。 完成说明：完成：手写 mock（无新依赖，不引入 fake-indexeddb）覆盖保存/读取/清除/无 IndexedDB 失败降级（ambient hint 兜底）。
- [x] **T4 Playwright 评估（过重暂缓注明）** — 评估最小 Playwright 冒烟（几何/拖动/软键盘等 happy-dom 覆盖不到的面）。验收：文档核对（评估结论落档）。完成说明：2026-12-15 复评仍暂缓，新证据：playwright@1.66.0 本体 unpacked 约 5.1MB，另需 Chromium 浏览器二进制（百 MB 级）与 CI 安装/缓存维护，CI 现约 40–46s 会被显著拉长；近期真机回归（输入框占位层、流式 Callout、发送按钮形态）根源是真实宿主 DOM 与 CSS 层叠，fixture 页 Playwright 同样测不出，muse.ai 真站又需登录且此前云/设备浏览器均被拦。扩展未打包加载/CSP/零闪烁仍靠真机清单。复评条件：Edge 商店提交前用最小冒烟（单 Chromium、扩展加载+popup 打开一场景）自动化扩展验收，或 Rain 提供脱敏真实 DOM 快照后做 fixture 几何回归时引入；引入前须先解决本机 pnpm add 的 chown EPERM。
- [x] **L-分层 spec 与现状对齐（二选一：改 spec 承认现状）** — ENGINEERING_SPEC 分层图承认 config↔core、features↔ui 现有双向依赖并标注禁止新增环，理由：v0.20 为硬化批不做下沉 storage / utils 的大重构，下沉留后续阶段再评估。验收：文档核对（spec 图与代码实际依赖一致）。 完成说明：完成：SPEC 分层图承认 config↔core、features↔ui 现状环并标注禁止新增环。
- [x] **L-CHANGELOG 无 tag 版本段标题修正** — 修正 CHANGELOG 中有条目无 tag 的版本段（v0.12–v0.13.5）标题表述，与 README「版本历史（Git Tags）」口径一致。验收：文档核对。 完成说明：完成：CHANGELOG v0.12.0–v0.13.5 段标题标注「开发期条目，无 Git tag」，README 版本历史标题与口径同步修正。

> **批次 4 补充修正**：Timeline 搜索恢复全文可搜（预览标题仍截断 512 字，searchText 与预览分离），关键词在 512 字后仍命中，回归见 tests/batch4.test.ts。
>
> **批次 4 验收**：新增 / 更新属性测试并保留最小反例；`CHANGELOG.md` 记入 `[未发布]`；本节条目逐项勾选；全部门禁（`pnpm verify && pnpm check:budget && pnpm build:web && pnpm check:web`）全绿；本地提交不 push。

---

## 阶段五：Chrome 扩展版（MV3，设计已定稿，按 EXT1 起实现）

> 定性（Rain 2026-12-15）：扩展版**先做设计、后实现**；设计已于 2026-12-15 定稿（`docs/EXTENSION_DESIGN.md`），实现按 EXT1–EXT8 分批。设计输入：调研报告 `~/workspace/your_files/muse-enhance-Chrome扩展调研-2026-12-15.md`（竞品 / MV3 官方方案 / linux.do 与 X 社区 / 设置弹窗设计，已完成）。调研结论摘要：推荐方案 A（popup 快捷层 + 页面内面板完整设置，sidePanel 二期、options 只放低频）；商店版命名避开 Muse 商标主词（Voyager 下架前车之鉴）；商店版可做功能子集（自定义 CSS / 任意字体 URL 或只留油猴 / zip 版）；框架先原生 Vite ext 模式手写 manifest，CRXJS / WXT 条件引入；MAIN world 桥 + CSP 三验真机；storage 镜像 sync 只放核心子集；Edge 先行 + GitHub zip 兜底。验收口径与四批相同：属性测试 + 最小反例、CHANGELOG、门禁全绿、本地提交不 push（发布动作另行确认）。

- [x] **EXT0 设计稿先行** — 设计稿 `docs/EXTENSION_DESIGN.md` 已落档（四项决策见本节末）：设置形态按调研方案 A 定稿（popup 只做当前页高频开关、页面内面板完整六栏、options 低频页、sidePanel 二期评估点；popup 信息架构 / 视觉稿 / badge 状态 / 欢迎页）、与油猴版功能对等表（油猴 vs 商店 vs zip 三列，自定义 CSS / 任意字体 URL 是否只留油猴 / zip）、权限清单（host / scripting / storage / contextMenus 逐项最小化论证）、命名与商标（商店版名称 / 图标 / 文案避开 Muse 商标主词 + 非官方声明）、i18n 决策、配置迁移通道（分享码 / JSON）。验收：设计稿落档并引用调研报告，上述各项有明确结论。完成说明（2026-12-15）：四项决策 Rain 已拍板（方案 A / 商店子集 / Edge+zip 先行 / 审批助手进阶段五），设计稿覆盖 MV3 架构、popup 规格、对等表、子集删减与构建开关、分发与商标、CSP 三验、storage 镜像、审批助手边界与整体验收；未决项（商店名、bgImageUrl 去留、sync 字段清单等）列于设计稿 §11，实现批内定并回填。
- [x] **EXT1 ext 构建模式** — 原生 Vite `ext` 模式手写 `manifest.json` 模板 + zip 打包，复用 web 构建的 GM shim 与 `src/main.ts` 单一入口（不复制生命周期编排）；`content_scripts.matches` 仅 `https://muse.ai/*` 与 `https://museai.com/*`、`run_at: document_start`、`all_frames: false`，含扩展图标，产物目录与油猴 / web 互不覆盖。CRXJS / WXT 仅在手写模式出现明确痛点（HMR / 多入口维护成本）时条件引入并记录理由。验收：构建冒烟（manifest 字段精确断言 + 未打包加载成功）。完成说明（2026-12-15）：ext 模式逐入口单文件构建 + zip，check-ext 断言 manifest/权限/子集标记并入 verify；未打包加载待真机。
- [x] **EXT2 MAIN world 桥与零闪烁真机验证** — 隔离世界无法 hook 页面 `history`：MAIN world 小桥 hook `pushState/replaceState` 并以 `CustomEvent` 通知隔离世界（或先实测仅 MutationObserver 兜底足够，二选一写明结论）。验收：真机切对话零闪烁、与油猴版同口径对照记录落档。完成说明（2026-12-15）：MAIN 桥已实现并保留（保守默认，理由见设计稿 §11）；真机零闪烁对照待 Rain 设备验证，未伪造。
- [x] **EXT3 入口与 popup 快捷层** — action popup 控制中心（总开关/安全模式、主题快切、明暗三态、Timeline 开关、「打开美化设置」主按钮；规格见设计稿 §2.1；定宽约 320–360px、失焦即关故输入即持久化、滑杆不放 popup）+ badge 状态（非 Muse 页置灰、Muse 页主题 / 明暗标记、安全模式警告色）；`Alt+,` 与原生设置「美化设置」入口保留；contextMenus 按需。验收：真机 popup / badge / 键盘 / 原生入口回归无退化。完成说明（2026-12-15）：popup 控制中心/badge/contextMenus/commands/options/welcome 已实现；真机回归待验证。
- [x] **EXT4 CSP 三验真机** — 真机验证 ISOLATED 世界注入 `<style>`、jsDelivr 外部字体样式表、背景图（及自定义 CSS，若商店版保留）是否被 muse.ai CSP 拦截；核心样式被拦时改走 `scripting.insertCSS`（评估权限与 document_start 时序），外部资源被拦明示降级。验收：三验记录落档 + 降级路径回归测试。完成说明（2026-12-15）：静态 core.css + 字体/背景失败明示降级已实现；CSP 三验待真机，scripting 权限未申请。
- [x] **EXT5 storage 镜像（sync 只放核心子集）** — `chrome.storage.sync` 仅镜像核心子集字段（字段清单 / 分片与剔除规则 / 写入节流 / 冲突对账在设计稿定），大字段与仅本机项 UI 明示；仅异步镜像，启动首帧仍走同步 localStorage 保零闪烁，不回环写。验收：双域名 / 跨设备同步真机验证 + 首帧时序无退化。完成说明（2026-12-15）：storage 镜像（SYNC_KEYS 45 字段、800ms 节流、新者胜、不回环）+ 配额/属性测试；真机同步待验证。
- [x] **EXT6 发布路径（Edge 先行 + zip 兜底）** — 顺序：GitHub zip 自用分发兜底、Edge 商店先行、Chrome 商店随后评估；上架材料含开发者账号、隐私政策、数据使用声明、单一用途与 host 权限说明、128 图标与 5 张 1280×800 截图、440×280 宣传图；商店版功能子集已定（Rain 2026-12-15）：自定义 CSS / 任意字体 URL 只留油猴/zip 完整版，删减清单与构建开关见设计稿 §5；bgImageUrl 去留按审核反馈定。验收：决策落档、材料清单逐项勾选。完成说明（2026-12-15）：隐私政策/上架文案/权限说明/双语 locales/图标已备（ext/store/）；截图、开发者账号与提交待 Rain 批准分发。
- [x] **EXT7 扩展版整体验收** — 未打包加载、首帧与切对话零闪烁、设置六栏全功能、主题 / 背景 / 字体 / Timeline / 代码块与油猴版对等（按对等表）；与油猴版同装冲突检测 / 互斥提示；配置经分享码 / JSON 迁移。验收：真机清单逐项记录 + 双装回归测试。完成说明（2026-12-15）：同装互斥标记+提示、分享码迁移复用；真机对等核对与双装实测待验证。
- [x] **EXT8 审批助手（已定进阶段五，明确不做自动审批器）** — Rain 2026-12-15 拍板进阶段五，规格与硬边界见设计稿 §9：待审批汇总提醒（badge 计数）、逐项解释域名用途与风险（本地规则、不上传）、用户手动维护可信清单并由助手核对给建议、审批历史本地审计，最后点击归用户。不做自动审批器：不自动点击审批卡、不自动永久放行域名、不登录轮询。不与扩展首发绑定（EXT1–EXT7 先行）；notifications 权限与商店子集版是否含审批助手按 Edge 审核反馈定。验收：四项逐项验收 + 无自动点击/自动放行代码路径的产物断言，禁止写成自动审批功能。完成说明（2026-12-15）：badge 计数/页面汇总/逐项解释/可信清单/本地审计已实现，check-ext 断言审批源码无 .click()，notifications 不申请。

> **已定决策（Rain 2026-12-15 11:09–11:12 CST 主聊天逐项确认）**：① 设置形态**方案 A**——popup 控制中心（总开关/主题快切/明暗/Timeline/打开设置）+ 完整六栏页面内面板，sidePanel 二期；② 商店版**做功能子集**——自定义 CSS、任意字体 URL 等外部资源功能只留油猴/zip 完整版（构建开关删减）；③ 分发**先 Edge 商店 + GitHub zip**，验证后再 Chrome 商店；④ **审批助手进阶段五**（提醒/解释/可信清单，决定由用户点），自动审批器明确不做。设计定稿见 `docs/EXTENSION_DESIGN.md`。

---

## 暂缓项（注明理由，不进 v0.20 四批）

- **GM 存储迁移**（`GM_getValue` / `GM_setValue`）：存储保持 localStorage 为既定产品决策（见批次 1 U6）；迁移涉及 grant 扩大、沙箱与 document-start 同步读取语义变化，收益主要是跨域名共享，待有明确需求再评估。
- **双域名配置共享**（muse.ai 与 museai.com）：依赖 GM 存储或外部同步机制，与上一条同因暂缓；现状为两域名各存一份配置与背景图，README 注明（批次 1 / 4）。
- **pnpm audit**：2026-12-15 审查时被本机出口策略 403 拦截、未能核实已知 CVE 状态（零运行时依赖、6 个 devDependency，风险面小但不宣称干净）；待可达环境补跑并记录结果。
- **发布 attestation**：批次 2 先落 sha256 校验和；attestation 涉及发布流程改造，待校验和稳定后再评估。
- **unsafeWindow grant 移除**：批次 1 先移除 / 开关诊断函数；grant 本身移除需先验证 urlchange + observer 兜底在三家脚本管理器下等价，验证完成前不冒进。
- **新功能（Phase 3 效率工具等）**：v0.20 聚焦硬化，新功能待四批完成后再按 ROADMAP 排期。

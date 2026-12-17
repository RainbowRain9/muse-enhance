# Muse Enhance 工程架构与性能规范（防腐败与零延迟铁律）

> 本文档是 Muse Enhance 的强制性工程规范，面向所有人类贡献者与 AI 编程代理。
> 核心目标只有两条：**防止代码重新堆叠成不可维护的“补丁屎山”**，以及**终身守住 0ms 首屏与零闪烁会话切换性能红线**。

---

## 1. 架构分层与单向依赖

源码按职责严格分层，**严禁跨层复制逻辑或反向依赖**：

```mermaid
flowchart LR
  Types["src/types/\n纯类型契约"] --> Config["src/config/\n默认值/预设/双模主题"]
  Config --> Core["src/core/\n纯函数/存储/IO/浮层检测/插件表"]
  Core --> Runtime["src/runtime/\n0ms 零延迟 DOM 引擎与样式"]
  Core --> Features["src/features/*\n按 FeaturePlugin 独立扩展"]
  Runtime --> UI["src/ui/\n设置面板/原生宿主/入口触发器"]
  Features --> UI
  UI --> Main["src/main.ts\n薄入口编排"]
  Config -.->|"现状环：defaults→core/utils；core/storage→config/defaults"| Core
  Features -.->|"现状环：features/settings→ui/controls；ui/settings→features/*/settings"| UI
```

> **现状环（v0.20 批次 4 承认，不新增）**：`config ↔ core`（`config/defaults.ts` 用 `core/utils` 的纯函数，`core/storage.ts` / `config-io.ts` / `share-code.ts` 用 `config/defaults` 的清洗器）与 `features ↔ ui`（各 feature 的 `settings.ts` 用 `ui/controls` 工厂，`ui/settings.ts` 装配各 feature 设置控件）为既有双向依赖。v0.20 为硬化批不做下沉 storage / utils 的大重构；**禁止新增环**（新模块不得再引入新的跨层反向边），下沉留后续阶段评估。astra P2-2（2026-12-17）起由 `tests/layering.test.ts` 白名单冻结全部跨层边：`trapTab` 已下沉 `src/core/dom.ts`；`features → ui/controls` 仅限各 feature 的 `settings.ts` 与导出窗口/样式选择器复用控件工厂；`features → runtime` 仅限 md-preview 与导出复用 `runtime/phycat`（首帧/流式增强归 runtime 所有，不下沉 core 以免双份增强路径）及导出配色复用 `runtime/tokens`；`ui → features` 仅限 `ui/settings.ts` 装配。新增跨层边须先改白名单测试并同步本节。

| 目录 | 唯一职责 | 禁止事项 |
|---|---|---|
| `src/types/` | `MuseConfig`、`FeaturePlugin` 等纯 TS 类型 | 禁止包含运行时代码或默认值 |
| `src/config/` | `DEFAULTS`、唯一清洗器 `sanitizeConfigPatch`、预设与双模主题数据 | 禁止操作 DOM 或访问 `window`/`document` |
| `src/core/` | 颜色/数学纯函数、`localStorage`/IndexedDB 读写、配置导出导入、遮挡检测、插件注册表 | 禁止依赖 `src/ui/` 或具体功能模块 |
| `src/runtime/` | `document-start` 同步样式与 Token 注入、SPA 路由 Hook、增量 `DomEngine`、Phycat 增强 | 禁止耦合设置面板 DOM 或具体业务插件 |
| `src/features/*` | 独立插件（如 `timeline`、`code-block`），各自封装逻辑/视图/设置控件/样式 | 禁止修改核心运行时内部状态；关闭时必须通过 `dispose()` 100% 清理 DOM 与样式 |
| `src/ui/` | v2 设置面板、原生设置宿主融合、快捷入口触发器、主题包卡片 | 禁止维护独立于 `src/config/` 的配置校验或主题逻辑 |

> **首帧材质 vs 插件生命周期（astra P2-1）**：侧边面板、Timeline 目录与消息气泡的材质都是首帧声明式 Token——在 `runtime/tokens.ts` 同步纯函数计算（Timeline/面板共用 `surfaceMaterialVars`，follow 时同源气泡维度）、`document-start` 注入，绝不延迟到插件 init。侧边面板没有生命周期，`features/panel/` 只有设置控件、不注册空插件；Timeline 插件只拥有目录 DOM 生命周期，其材质仍走首帧 Token。

---

## 2. 防屎山铁律（Anti-Entropy Rules）

以下条款为硬性红线，Code Review 命中任意一条直接打回：

### 2.1 严禁“新旧双层寄生”与兼容垃圾堆叠
- **严禁重新引入 `src/legacy/` 或兼容 monolith**：重构某块能力时必须直接替换原实现，禁止保留旧 DOM 再由新 UI 搬运节点、隐藏旧壳、二次覆盖事件。
- **严禁死代码留存**：未调用的监听函数、废弃的快捷键分支、冗余迁移路径必须立即删除。

### 2.2 严禁逻辑与数据多处复制（Single Source of Truth）
- **配置校验唯一归口**：所有数字范围、步长、枚举白名单、合法化逻辑**只允许写在 `src/config/defaults.ts` 的 `sanitizeConfigPatch`**，`loadConfig()`、`parseImportedConfig()`、`sanitizeThemePatch()` 必须复用它，禁止另起炉灶。
- **色彩与亮度公式唯一归口**：亮度计算统一使用 `src/core/utils.ts` 的 BT.709（`rgbLuminance` / `colorLuminance`）与 WCAG 2.1 sRGB 相对亮度（`srgbRelativeLuminance` / `wcagContrast`），禁止在业务代码里手写 `0.299*r + 0.587*g + 0.114*b` 等分裂公式。
- **数据驱动优先于枚举样板**：
  - Callout 配色/图标/水印唯一写在 `CALLOUT_META`，通过 CSS 变量 `--co-l`/`--co-d`/`--co-wm` 注入，**禁止手写 N 组重复 CSS 规则**。
  - 双模主题共享字段必须通过 `dual(id, label, desc, shared, light, dark)` 声明，禁止把相同字段在 `light`/`dark` 中粘贴两遍。
  - 设置面板控件必须通过单处声明式工厂（`mkChk` / `mkRng` / `mkSeg` / `mkReset`）同时完成 DOM 生成、事件绑定与 `sync` 注册，禁止“HTML 一处、绑定一处、同步又一处”的三重复制。
  - SVG 图标、工具函数（如 `isVisible`、`SPARKLES_SVG`）跨模块复用，禁止复制粘贴。

### 2.3 样式表卫生规范
- **禁止重复同义 CSS Token**：如历史上遗留的 `--mcb-fg` 与 `--v2-fg`、`--mcb-border` 与 `--v2-border` 必须统一，避免明暗切换漏改。
- **禁止原生 CSS Nesting**：为了保持 `happy-dom` 测试环境与所有目标浏览器渲染一致，所有 `.css` 文件必须使用扁平选择器（可使用标准的 `:is()` / `:not()` / `:has()`）。
- **新增能力必须按 `FeaturePlugin` 解耦**：不要把新功能的 DOM 扫描、事件或样式塞进 `src/runtime/dom-engine.ts` 或 `src/ui/settings.ts` 主体。
- **进出场动效只由 CSS 的 `data-state` 驱动**：JS 仅用 `afterExit`（`src/core/dom.ts`）在退场动画结束后真正隐藏，没有动画在跑时立即隐藏。同一元素的进场与退场必须使用不同的 `animation-name`（同名改 `reverse` 不会重播），且 `[data-state="closed"]` 规则的优先级必须高于作用于同一元素的静止规则；由 `tests/motion.test.ts` 的级联契约守护。

### 2.4 体积与复杂度硬预算

| 指标 | 当前基线 | 警戒线（超限必须先重构删减） |
|---|---|---|
| 单文件有效代码行数 | 大部分 $\le 260$ 行 | **450 行**（核心设置面板/引擎上限 500 行） |
| `src/` 总行数 | 14,017 行（v0.24 字体/宽度自定义实测） | **14,100 行** |
| 未压缩产物 `dist/muse-enhance.user.js` | 719.8 kB（gzip 200.1 kB，同上实测） | **722 kB**（gzip **202 kB**） |
| 生产产物可读性 | `build.minify: false` | 禁止靠开启压缩混淆来伪造体积缩减 |

> **边界**：本节只治理油猴产物与 `src/`。扩展版（`ext/` → `dist-ext*`）不占用上述预算，其约束是 `scripts/check-ext.mjs` 的 manifest / 权限 / 入口结构断言与 Chrome 商店自身的包体上限；单文件行数红线同样只对 `src/` 生效。

> Stage 3（六栏设置 + 强调色对比度引擎）落地时，旧上限 350 kB / gzip 100 kB 只剩 7 字节余量，经维护者确认上调至 360 kB / gzip 103 kB，保留约 3% 余量给补丁级修复。手机端 Timeline 拖动停靠与进出场动效落地时，去重与死代码清理后仍为 360.0 kB / 6,125 行，上限再上调至现值（源码行数 6,000 → 6,300），同样只留约 3%。v0.20 批次 3（性能）落地时先拆分：`dom-engine.ts` 的发现 / 可见性 / 流式预筛拆到 `src/runtime/dom-find.ts`（引擎 499 → 442 行），设置取色器工厂下沉 `src/ui/controls.ts`（`settings.ts` 499 → 494 行），并去重后实测 376.8 kB / gzip 107.8 kB / 6,436 行，仍超旧上限，上限再上调至现值（源码行数 6,300 → 6,630），保留约 3% 余量。引擎其余标记方法共享私有标记集，进一步拆分净增行数与跨文件状态风险大于收益，暂不拆；minify 禁令保留（gzip 预算已防伪造缩减，但产物可读性仍为硬要求）。v0.20 批次 4（体验与文档）在既有上限内落地（385.3 kB / gzip 110.0 kB / 6,537 行，`settings.ts` 压缩至 498 行），未上调预算。阶段五扩展与流式 Callout 修复落地后实测 388.9 kB、无死代码可删，产物上限再上调至 390 kB（gzip/行数上限不变）。输入框占位几何统一与发送按钮主题适配落地后，经选择器压缩实测 392.1 kB / gzip 111.5 kB / 6,672 行，上限再上调至现值。高亮流式作用域化与 Timeline 增量渲染落地后压缩实测 394.6 kB / gzip 112.4 kB / 6,721 行，上限上调至 396 kB / 113 kB / 6,740 行；Callout 线条图标集与胶囊标题/折叠水印动效落地后实测 397.6 kB / gzip 113.5 kB / 6,757 行，上限再上调至 399 kB / 114.5 kB / 6,775 行。阶段六自动审批（AA1，2026-12-16）：移植上游纯函数后 src 实测 7,315 行、无死代码可删，而设计稿 §11 预估 AA1–AA8 净增 1,000–1,300 行、产物 +45–60 kB；经 Rain 决定**一次性上调到终态预估 +3% 余量**（460 kB / gzip 132 kB / 8,100 行），AA8 实测后如低于预估再回收，中途不再逐批上调。AA3 接线后实测 8,567 行 / 447.1 kB / 127.7 kB，已越过该预估（§11 低估移植体量），经 Rain 再次决定一步上调至修订终态 +3%（490 kB / gzip 137 kB / 9,600 行），仍在 AA8 回收复核。AA7（信任 + 导出导入）实测 483.1 kB / gzip 137.7 kB / 9,560 行，gzip 触顶而 bytes/行数仍余，经 Rain 决定仅 gzip 最小上调 137 → 138 kB，其余不变；AA8 回收复核不变。字重/入口/Timeline 卡片批次去重后实测 gzip 138.4 kB，上限最小上调 138 → 138.5 kB。UI 优化计划（2026-12-16，滑杆合并/字号阶梯/代码块头部与文件卡尺寸/Timeline 深度材质）去重后批次 A 实测 gzip 138.8 kB、9,595 行，一次性最小上调 gzip 138.5 → 140 kB、行数 9,600 → 9,650；批次 C（Timeline 深度材质）去重后实测 493.3 kB / gzip 140.5 kB / 9,671 行，上限再最小上调至 495 kB / gzip 141 kB / 9,700 行。2026-12-16 审查修复（Timeline 根级 CSS 变量解析、文件卡清理、材质字段同步/分享覆盖、原生设置注入扫描收窄、目录宽度上限统一）后实测 494.4 kB / gzip 140.7 kB / 9,696 行，仍在既有上限内，未上调预算。设置面板改版（效率增强重排、统一行高与控件高度、代码块 3×3 主题网格、配色生成器入口重做）后实测 499.9 kB / gzip 141.6 kB / 9,750 行，经 Rain 批准最小上调至 500 kB / gzip 142 kB / 9,760 行。原则不变：分享码移入主题分组标题行、原生导航行对齐与预览卡 Callout 样例随后实测 500.5 kB，经 Rain 批准仅字节最小上调 500 → 501 kB（gzip / 行数不变）。侧边面板材质（原生左侧会话面板与右侧状态页的毛玻璃跟随/独立材质）落地后实测 506.8 kB / gzip 142.9 kB / 9,849 行，经 Rain 拍板留约 3% 余量，一次性上调至 522 kB / gzip 148 kB / 10,150 行。v0.22 对话导出批次 1（采集模型与 Markdown/JSON 输出核心，尚未接线进产物）实测 517.9 kB / gzip 145.8 kB / 10,897 行：字节与 gzip 仍在上限内（仅导出配置默认值进产物），按 R16 仅行数上限最小上调至实测 + 约 3% 的 11,225 行，字节/gzip 不动；后续接线批次再按其实测上调，不一次放到终态估算。v0.22 对话导出批次 2（导出窗口、插件与入口接线，批次 1 采集/输出核心随之进产物）去重后实测 585.7 kB / gzip 164.4 kB / 11,435 行，按 R16 上限最小上调至实测 + 约 3% 的 603 kB / gzip 169.5 kB / 11,780 行。v0.22 对话导出批次 3（不变量/性能/隐私门禁、文档与收尾）仅测试与文档、无源码变化，预算终核实测不变（585,721 B / gzip 164,448 B / 11,435 行），上限已是实测 + 约 3%，未再回收或上调。v0.23 对话导出批次 1（PNG 长图：Canvas 自绘排版/分片/编码与窗口主题/宽度/逐片下载）去重后实测 613.7 kB / gzip 172.5 kB / 12,023 行（新增 layout+png 503 行，处设计稿 §16.2 估算低端），按 R16 上限最小上调至实测 + 约 3% 的 632 kB / gzip 177.5 kB / 12,380 行；PDF 批次再按其实测上调。v0.23 对话导出批次 2（PDF 独立打印文档 + 原位勾选/范围选择）先去重（`ROLE_LABEL` 与消息选择器在导出模块内合一）后实测 642.7 kB / gzip 179.6 kB / 12,627 行，按 R16 上限最小上调至实测 + 约 3% 的 662 kB / gzip 185 kB / 13,000 行。v0.23 对话导出批次 3（历史补采条件交付 + 文档收尾）实测 656.6 kB / gzip 183.3 kB / 12,890 行，仍在既有上限内、未再上调（余量约 0.8–0.9%）。v0.24 导出样式批次 1（统一样式解析器 + Reader 等价迁移 + Phycat 笔记风格落 PNG Canvas）先去重（旧 PNG 色板/Callout/高亮表折入解析器）后实测 673.0 kB / gzip 187.9 kB / 13,270 行，按 R16 上限最小上调至实测 + 约 3% 的 694 kB / gzip 194 kB / 13,700 行，在 Rain 批准的 v0.24 终态候选（741 kB / gzip 208 kB / 14,400 行）内分批上调，批次 2/3 再按实测调整、终态回收。v0.24 导出样式批次 2（气泡/极简文档/分享海报/开发者终端四模板 + PDF 三风格 + Markdown 三结构）先拆分去重（富文本测量/换行拆到 `export/text.ts`，六模板共用块排版与装饰带合并，不写独立渲染器）后实测 694.1 kB / gzip 193.2 kB / 13,585 行，已逼近旧上限（余量约 0.05%），按 R16 上限最小上调至实测 + 约 3% 的 714 kB / gzip 199 kB / 14,000 行，仍在终态候选内，v0.24 导出样式批次 3（样式选择器 UI + 设置同步 + 实测样图 + 文档收尾）实测 710.0 kB / gzip 197.4 kB / 13,849 行，仍在批次 2 上限内，未再上调、未用满终态候选，余量即终态回收。v0.24 字体/宽度自定义（字体族/字号/行高/自定义宽度/PDF 纸张边距）实测 719.8 kB / gzip 200.1 kB / 14,017 行，上限最小上调至 722 kB / gzip 202 kB / 14,100 行，仍在终态候选内。原则不变：**不为凑体积删减用户可感知的行为**；再次逼近上限时先做去重与死代码清理，仍有缺口再评估上调。

> **预留说明（2026-12-16，阶段六自动审批）**：[APPROVAL_DESIGN.md](./design/APPROVAL_DESIGN.md) 落地时会新增 `src/features/auto-approve/` 与第 7 栏「效率增强」的控件，预估 `src/` 净增约 1,000–1,300 行、产物增加约 45–60 kB。届时按上文原则处理：先去重与清死代码，仍有缺口再三处同步上调（`scripts/check-budget.mjs`、`tests/release-budget.test.ts`、本节），只留约 3% 余量，不为凑体积删行为。本节数字在实测前不动。

---

## 3. 零延迟加载与零闪烁性能红线

本脚本运行在高频流式渲染的 Next.js SPA 聊天页中，任何阻塞、回流或延迟都会直接表现为“首屏白闪”或“切对话跳回原生样式”。

### 3.1 启动与首绘红线（0ms Cold Start）
1. **必须保持 `@run-at document-start` 与 `noframes: true`**（见 `vite.config.ts`）。
2. **`bootRuntime()` 必须在 `document.body` 出现前同步完成**：
   - 注入 `<style id="mcb-style">`；
   - 写入 `html.mcb-*` 开关类与全部 CSS 变量（`--mcb-bg-paint`、`--mcb-bg-left`、`--mcb-bg-width`、`--mcb-width`、`--mcb-ai-*`、`--mcb-user-*` 等）；
   - 读取同步 `localStorage` 中的 `muse-chat-beautify:hints:v1`（缓存上次暗色态、本地壁纸采样色与聊天区位置/宽度），由 `html.mcb-bg-on:not(.mcb-bg-mounted)::before` 承担首帧背景绘制；
   - 若启用了本地壁纸，在 `document-start` 立即并行触发 IndexedDB 预取，等待期间由 `ambientRgb` 兜底，绝不闪原生底色。

### 3.2 会话切换与流式输出红线（Zero-Flash SPA）
1. **稳定宿主结构必须纯 CSS 零帧接管**：
   - 对具备稳定语义选择器的 Muse 容器（`[data-hatch-pane-frame]`、`[data-hatch-chat-content]`、`#hatch-chat-scroll`、`[data-hatch-chat-column]`、`[data-hatch-chat-composer-anchor]`、`[role="log"]`、`[data-hatch-status-panel-surface]`、`[data-pel-click="chat_scroll_to_bottom"]`、`[data-message-role]`）直接通过 `html.mcb-*` 纯 CSS 接管背景透明、列宽、字体与气泡对齐，不等待任何 JS 执行。
2. **SPA 路由监听必须完整覆盖 History API**：
   - Next.js App Router 使用 `history.pushState` / `replaceState` 切对话，不触发 `popstate`。必须同时 Hook `window.history` 与 `unsafeWindow.history`（防沙箱隔离漏听），并联动 `popstate` / `hashchange` / `window.onurlchange`。
   - `onRoute()` 仅处理尚未标记的新消息行，禁止在旧对话卸载前空扫旧行。
3. **绘制前微任务增量处理（$O(\text{dirty})$）**：
   - `MutationObserver` 必须在 React DOM 提交后的同一微任务中收集 `dirtyRows`，仅对受影响行同步执行 `markActionBars(dirtyRows)`、`markMessageSurfaces(dirtyRows)`、`enhancePhycat(cfg, dirtyRows)`；
   - `characterData` 监听必须先做极低成本字符串预筛（如 `includes('==') || includes('[!')`），绝不让普通流式文本 token 触发重排或 DOM 扫描；
   - 非首帧视觉项（如 `elementsFromPoint` 兜底扫描、加载胶囊、浮标、Timeline/CodeBlock 插件刷新）统一合并到单帧 `requestAnimationFrame`。
4. **Diff-and-Patch 零属性抖动**：
   - 严禁“先 `clear*Markers()` 全量移除属性，再重新 `setAttribute`”——这会在帧间制造肉眼可见闪烁并触发额外样式重算。
   - 所有动态标记集必须通过 `syncAttrSet(prev, next, attr)` 做差量更新，保证**稳态重扫产生 0 次 DOM 属性变更**。

### 3.3 严禁出现的性能反模式黑名单

| 反模式 | 为什么禁止 | 正确替代方案 |
|---|---|---|
| `setInterval` 轮询 URL / DOM | 产生最高 1000ms 切对话延迟与持续后台耗电 | History API Hook + `MutationObserver` |
| `debounce(refresh, 240 / 750)` 或 `[600, 1500, 3000]` 盲重试 | 直接导致切对话闪原生样式 0.3–1.7 秒 | 绘制前微任务处理 `dirtyRows` + 单帧 rAF 合并 |
| `el.innerText` | 每次调用强制触发同步 Style + Layout 回流（比 `textContent` 慢 50–100×） | 统一使用 `el.textContent` |
| `pane.querySelectorAll('div')` 全树扫描 | 200 条消息下扫描数千个无关子节点 | 精确属性/类名选择器（如 `div.pointer-events-none, div[style*="--hatch-panel-bg"]`） |
| 循环内重复 `getComputedStyle(el)` | 触发重复样式解析与测试/低配设备卡顿 | 先检查廉价属性与尺寸，单次扫描内用 `Map` 缓存 `getComputedStyle` |
| 流式输出时全量重扫全部消息 | 长会话中复杂度退化为 $O(N^2)$，越聊越卡 | 严格按 `dirtyRows` 做 $O(1)$ 增量更新 |

### 3.4 性能回归门禁（由 `tests/performance.test.ts` 自动守护，去墙钟化）
- 冷启动样式与变量在 `bootRuntime()` 返回前同步就绪（同步性断言，无墙钟阈值）；
- SPA `pushState` + 20 条新消息替换后全部表面/操作栏/Phycat 标记在绘制前微任务同步完成（零定时器等待断言）；
- 200 条消息会话追加单条消息：增量路径 DOM 查询操作计数相对全量重扫 **$> 50\times$ 更少**（操作计数口径与机器无关，随会话长度线性增长；墙钟只记录不设阈值，避免共享 runner 冷启动假红）。

---

## 4. React / Next.js Hydration 安全与可逆 DOM 约定

1. **绝不破坏 Hydration 锚点**：禁止向 `document.body` 头部 `prepend` 任何节点，统一 `appendChild` 到尾部。
2. **禁止破坏宿主管理的文本/按钮节点**：
   - 尽量不搬移宿主原生按钮（如代码块原生复制/下载按钮），只移动脚本自己的节点；
   - 高亮与 Callout 必须保留原文结构或可精确还原，不得吞字或误改 `<code>` / `<pre>` / `.katex` / `.MathJax`。
3. **自生节点防递归隔离**：所有脚本注入节点必须标记 `data-mcb-gen="1"` 或位于 `#mcb-root` / `#mcb-bg-layer` / `#mcb-native-embed` 内，且在所有 `MutationObserver` 回调入口第一时间过滤。
4. **严格可逆性**：任何功能开关关闭、插件 `dispose()` 或宿主 `cleanup()` 必须 100% 清理自身节点、样式、属性与事件监听（优先使用 `AbortController` 统一解绑）。

---

## 5. 终身守护的 18 条隐式不变量（Core Invariants）

任何改动不得违反以下不变量（I1–I11 编码进 `tests/invariants.test.ts` 与 `tests/bugs-property.test.ts`，I12–I16 编码进 `tests/export-invariants.test.ts`，I17–I18 编码进 `tests/export-appearance.test.ts`，核心样例另见 `tests/export-core.test.ts` / `tests/export-ui.test.ts`）：

1. **I1 对比度与亮度统一**：`colorLuminance(hex) === rgbLuminance(hexToRgb(hex))`（统一 BT.709）；`computeReadableFg` 恒返回显式已验证墨色（`#ffffff` / `#030508`，永不返回空串信任宿主前景），按渐变两端与图片背景亮度分位数双界（p10/p90，非全图平均）的更差者判定；`readableSurface` 在无墨色达标时微调填充（向极点靠拢 + 提高不透明度）保证任意渐变端点 / 图片亮度分布下实际文字 WCAG 2.1 AA 对比度 $\ge 4.5:1$（无框透明气泡除外，其文字直接落在背景上只取 maximin 墨色）。`html.mcb-dark` 为**有效明暗**：`themeMode` 始终浅/深贯穿 Phycat、强调色、设置面板、Timeline 与代码自动主题，跟随系统/原生时等于宿主明暗。
2. **I2 配置清洗全域幂等与无损往返**：`sanitizeConfigPatch` 对任意恶意 JSON 不抛错、不产出 `NaN`/`Infinity`、不将 `null`/`""`/`true`/`[]` 强转为数字，满足 $\text{sanitize}^2 = \text{sanitize}$，且所有内置主题（含 `letterSpacing: 0.005`）导出导入精确一致。
3. **I3 主题色调回退守恒**：`bgMode === 'off'` 或 `image` 且缺少有效底色时，`themeTone(patch, fallback)` 必须严格返回 `fallback`。
4. **I4 双模主题切换幂等与材质正交**：用户未覆盖材质时 `light -> dark -> light` 严格回到原主题快照；用户覆盖正交材质后切色调须保留材质；改动 `msgAiColor` 等调色板字段须自动解绑 `activeThemeId`，但不得丢失派生来源 `themeOriginId`——基于预设微调后另存的新主题，未保存的另一侧明暗须等于来源在该明暗下的样子。
5. **I5 高亮与 Callout 文法无损**：`findHighlightSpans` 绝不匹配 `===`/`====`/跨行/首尾空白，且 `revert(enhance(dom))` 精确还原原文与零残留。
6. **I6 Timeline 视口内收与边界非反转**：有空间时目录必可达，展开面板严格落在 $[0, \text{viewportWidth}]$ 内；任意重叠侧栏下 `chatBounds` 满足 $0 \le \text{left} \le \text{right} \le W$。手机端抓手始终在视口安全区内、贴其所在一侧边缘，默认位于屏幕正中（`timelineDock = 50`）；被键盘、贴边预览或输入框临时压缩时只让位不重置，`dockFraction` 与停靠高度互逆。
7. **I7 正反序滚动对称与单调**：`jumpScrollTop` 有界、未钳位时对齐误差为 0 且对 `targetTop` 单调不减；`edgeScrollTop` 绝不返回 `-0`；`max === 0` 时 `isAtBottom` 对正反序对称返回 `false`。
8. **I8 遮挡守卫与零视口安全**：己方节点与隐藏节点绝不触发阻塞；视口面积为 0 时绝不误判阻塞；全屏元素优先于普通弹窗且严格执行 60% 覆盖率阈值。
9. **I9 代码块源码与 POSIX 行数代数**：`.line` / `[data-line]` / `div` 逐行容器含 `<br>` 时绝不重复计数；`lineCount` 满足 POSIX 末尾换行语义且 `\r\n`/`\r`/`\n` 等价。
10. **I10 可见性与 DOM 标记反链/零抖动**：空字符串 `opacity` 视为可见；操作栏 `[data-mcb-actions]` 与消息表面 `[data-mcb-msg-surface]` 严格不相交且表面呈反链（无嵌套）；稳态重扫背景容器产生 0 次属性变更。

11. **I11 自动审批安全规则**（阶段六 AA3 起生效，编码进 `tests/invariants.test.ts`「I11 自动审批安全规则（九条）」；规则与上游 [muse-auto-approve](https://github.com/homieyangg/muse-auto-approve) 一致，详见 [APPROVAL_DESIGN.md](./design/APPROVAL_DESIGN.md) §8）：购买 / 结账 / 支付永不自动放行（数据标记或购买文案）；没有数据答案的非网站卡不放行；只自动点击白名单三元组或文案规则确认的允许按钮，拒绝类永不点；「只放行可信清单」下未命中规则不放行；「全部放行」下操作卡须开启「含操作类」或命中规则；点击前复核（审批 ID 或按钮角色变了就不点）；冷却期内同一审批至多点击一次；`approvalMode = 'off'` 时零点击；`dispose()` 零残留。`.click()` 对审批卡全仓库只允许出现在 `src/features/auto-approve/click.ts`（`scripts/check-ext.mjs` 断言）。

12. **I12 对话导出选择守恒**（v0.22 起生效，详见 [EXPORT_DESIGN.md](./design/EXPORT_DESIGN.md) §17.4）：只输出用户明确选中的当前会话已加载消息，任意子集选择后仍保持原序、无重复、不自动带出相邻消息，未选正文不进入 Markdown / JSON / 剪贴板；路由切换后旧任务不得输出新会话内容。
13. **I13 对话导出语义守恒**：受支持的 Markdown 子集（标题、段落、行内强调/代码/链接/删除线、列表、引用、Callout、代码、表格、公式、分隔线）导出后关键语义不丢，代码围栏恒长于代码内最长反引号游程且源码逐字保留；Callout 与高亮在 Phycat 增强前后导出块模型等价，导出不撤销原页面增强、不改折叠状态、不留残余节点。不得宣称任意 Markdown 原文逐字节往返。
14. **I14 对话导出本地边界**：导出全路径不主动上传（无 `fetch` / XHR / WebSocket / `sendBeacon`）、不把正文写入 `localStorage` / IndexedDB、不执行消息 HTML（导出源码无 `innerHTML` 拼正文，界面模板为无插值的静态字面量，正文只经 `textContent` / `value`）、控制台不输出正文、无 `eval` / `Function`；不读取隐藏审批数据（`src/features/export/` 不 import 自动审批 / 审批桥模块，审批卡只降级为占位）；危险协议、凭据与签名 URL 不进入默认导出，图片默认占位不生成可加载引用；PNG 只绘制页面已加载且经独立探测 Canvas 验证可读的位图（跨域污染/SVG/超大占位），不为导出请求外链，保留链接仍每次单独确认。PDF 打印文档只用 `createElement`/`textContent` 从快照构建（iframe 只装静态空 srcdoc，正文永不进 HTML 字符串），链接/图片再过协议白名单（绝对 http/https、图片仅 https 且已每次确认），不引用远程样式/字体、不复制宿主 HTML；选择状态（窗口/原位）只活在内存，不落盘。
15. **I15 对话导出资源有界**（文本阶段）：未触发导出时正文解析为 0——`init` / `onRefresh` / `onAppearance`、新增消息与普通流式 token 追加都不调用发现/采集、不做全会话正文查询；单条复制只解析目标 1 条且操作数不随会话总量增长，勾选 K 条只解析 K 条；稳态重复刷新零 DOM 属性写入；导出窗口反复开关自生节点、监听与 Blob 无累计；取消 / 路由切换 / `dispose()` 零残留、无后续下载。PNG 视觉输出（v0.23 批次 1 起）：单片高度 ≤ min(8192, floor(800 万/宽度))（保守模式 4096 / 400 万），单次分片 ≤ 20（保守 10）、累计 Blob ≤ 32 MiB（保守 16 MiB），同时只存活一张输出 Canvas 且编码后释放，超限明确中止/保留已生成分片并提示改小范围，绝不静默截断；取消 / 路由切换 / 关闭窗口中止生成且零残留。PDF 打印（v0.23 批次 2 起）：未触发时打印 iframe 为 0，打印文档字符/节点超限明确中止不产出半成品，afterprint/取消/路由切换/dispose/兜底超时均移除 iframe 零残留，且不宣称已保存。原位勾选未启用时零发现/零采集/零勾选节点，启用后新消息默认未选，Esc/退出/路由切换/dispose 清理复选框、操作条、选中标记与宿主 position 改动。历史补采（v0.23 批次 3 起）：未在导出窗口显式勾选授权时零滚动/零发现/零采集；容器非 `#hatch-chat-scroll`、消息无稳定 ID、不可滚动或程序滚动不生效时安全降级手动方案（提示手动上滚后重新采集），不假装补采；授权后步数 ≤80、边缘连续无新增 ≤3 窗、时长 ≤30 秒、条数 ≤2,000、正文 ≤8 MiB，取消/用户滚动/路由切换即停并恢复滚动位置（路由已变不滚动新页面），不点击宿主控件、不触发发送，逐窗快照只活在任务内存。
16. **I16 对话导出完整性诚实**：DOM 被动采集无法证明历史完整，`coverage` 永不为 `verified`（采集路径源码不产出该值）；发现或总量超限截断必为 `partial` 并带 `LIMIT_REACHED` 警告，超限不静默截断成文件；Markdown frontmatter、范围说明与 JSON 的 `coverage` / 警告 / 计数恒一致，无法证明完整时文案明示「无法确认是否包含全部历史」。历史补采停止（到边缘/连续无新增）不构成完整性证明，覆盖度仍 `unverified` 并明示无法确认全部历史；补采超限/取消/身份断裂必 `partial` + `HISTORY_PARTIAL`（超限另加 `LIMIT_REACHED`），窗口与四格式文案随结果一致更新。

17. **I17 导出样式独立性**（v0.24 起生效）：同一快照在任意合法排版模板、配色来源、明暗、字体族、字号、行高、密度、PNG 宽度与 PDF 纸张/边距组合下，消息数量、顺序、内容语义、覆盖度与选择范围保持一致；样式解析与切换不修改原消息、聊天主题、快照或授权，整个导出任务使用同一份冻结样式快照，生成中切换聊天主题不影响已生成分片；默认阅读长图输出与 v0.23 等价。样式偏好是非敏感字段，进唯一清洗器与完整配置备份/本地镜像，不进主题分享码与扩展同步子集，可关闭记忆；绝不记忆正文、选中消息、标题与授权。
18. **I18 导出视觉安全性**（v0.24 起生效）：任意内置及合法自定义配色与合法字号（13–20，0=自动）/行高（1.4–2.0，0=自动）/宽度（480–1920 吸附 20）/边距（8–28mm）下，绘制参数有限、尺寸非负、正文与重要文字在实际合成底色上对比度 ≥4.5:1（大字号标题 ≥3:1，渐变标题逐色标校验）、分片满足 I15 资源限制；非法/已删配色与未落地模板自动回退并可提示；模板不加载任意外部资源、不执行用户样式代码、不开放任意 CSS/模板脚本，颜色只来自受信任配置字段并经透明度合成与对比度校正。

---

## 6. 测试与发版门禁（Mandatory Checklist）

### 6.1 “一 Bug 一属性测试”原则
- **修完任意 Bug 后，禁止只写一个写死样例的单元测试**：必须抽象出导致 Bug 的不变量，使用 `tests/pbt.ts` 的 `forAll` 在 `tests/bugs-property.test.ts` 或 `tests/invariants.test.ts` 中新增属性测试，并保留发现的最小反例作为显式回归用例。

### 6.2 每次提交 / 发版前强制检查清单
- [ ] **元数据稳定**：`@name` 与 `@namespace`（`https://github.com/RainbowRain9/muse-enhance`）未变动，`@run-at` 保持 `document-start`。
- [ ] **无重复实现**：新增配置只在 `src/types/config.ts` 与 `src/config/defaults.ts` 定义；未复制已有预设/工具/清洗函数。
- [ ] **字体来源单一**：在线字体预设只引用 cdn.jsdelivr.net 上写死版本的样式表（国内可达，宿主已放行），按字重拆分的多份样式表写在同一个 `url` 里；没有公开 WebFont 的系统字体排在列表末尾并写明适用设备。
- [ ] **零延迟检查**：未新增 `setInterval`、长 `debounce`、`innerText`、无限定全树 `querySelectorAll('div')` 或全清重打属性逻辑。
- [ ] **体积检查**：未突破单文件与产物预算；如逼近上限，先删冗余再加功能。
- [ ] **测试覆盖**：新增功能含单测，修复 Bug 含属性测试（PBT）与不变量断言。
- [ ] **全量门禁通过**：本地执行 `pnpm verify && pnpm check:budget`（`verify` = `typecheck` + `lint` Biome 检查 + `test` + `build` + `check:meta` 元数据精确断言 + `build:web` + `check:web` Web 产物冒烟 + `build:ext` + `build:ext:store` + `check:ext` 扩展双包构建与结构断言）全部通过且 0 报错；CI 在 push `main` 与 PR 上跑同一门禁。

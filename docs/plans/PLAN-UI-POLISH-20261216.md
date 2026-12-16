# UI 优化完整方案（2026-12-16 真机反馈）

Rain 要求先设计完整方案再更改。基线：main ahead 2（78d62b3 + 1453827），未推送，版本 0.21.1。
预算基线实测：485680 B / gzip 138364 / src 9597 行（上限 490k / 138.5k / 9600，gzip 余量 136 B、行数余量 3 行）。
原则：先去重（合并同义 CSS 规则、数据驱动控件声明），仍超按先例最小上调并同步
`scripts/check-budget.mjs`、`docs/ENGINEERING_SPEC.md` §2.4、`tests/release-budget.test.ts`、CHANGELOG。
真机几何属推断：本地 happy-dom 无布局，几何结论以 CSS 契约测试锁，待 Rain 真机确认。

## 问题清单、根因与设计

### 1. Timeline 深度自定义（像气泡材质一样）
- 现状：`timelineStyle: glass|solid` 两档，目录卡片变量写死在 `features/timeline/style.css`
  （--tp/--tg/--te/--ts），与气泡材质（msgAiMode/Color/Color2/Opacity、msgBlur/Saturate/Radius/Border/Shadow）完全脱钩。
- 设计：复用气泡材质维度给 Timeline 独立一组配置，布局导航栏内呈现：
  - `timelineFollow: boolean`（默认 false）一键跟随气泡材质：开启时目录卡片直接取 msg* 维度
    （模式/双色/不透明度/模糊/饱和/圆角/边框/阴影），独立控件隐藏。
  - 独立维度：`timelineMode: auto|color|gradient|transparent`、`timelineColor`、`timelineColor2`、
    `timelineOpacity`、`timelineBlur`、`timelineSaturate`、`timelineRadius`、
    `timelineBorder: none|subtle|luminous`、`timelineShadow: none|soft|float`。
  - 默认值 = 现外观：auto、opacity 70（现 --tg 70%）、blur 26、saturate 145、radius 16、border subtle、shadow soft。
  - 旧 `timelineStyle: solid` 兼容：solid 时不透明度强制 100、模糊 0（不改写用户已存字段）；
    glass = 上述默认。`timelineStyle` 保留清洗与 data-style，不再单独出 UI 档位（由不透明度/模糊覆盖）。
  - 渲染：`view.configure` 把维度写成目录卡片 CSS 变量（--tl-bg/--tl-blur/--tl-radius/边框/阴影），
    style.css 只消费变量；rail 与抽屉 pill 同步。颜色经 color-mix 与明暗底色 --tp 混合，auto 随明暗。
  - 配置进 `ALL_CONFIG_KEYS` 自动覆盖清洗/分享导入/storage mirror；颜色键进 `COLOR_CONFIG_KEYS`；
    数值进 `RANGES`；枚举进 `ENUM_CONFIG_SETS`。重置按钮覆盖全部 Timeline 键（Object.keys(TIMELINE_DEFAULTS)）。
  - 滑杆走 token 路径：timeline 维度键进 `TOKEN_KEYS`，拖动只更新变量（见 §2），松手 settle 刷新插件。

### 2. 设置滑杆拖动卡顿
- 根因（热路径逐项）：每个 `input` 事件同步执行
  1. `clearStaleActiveTheme` + `saveConfig`：`readStored()` 全量 parse+sanitize 全部配置键、
     JSON.stringify 全配置、localStorage 同步写、扩展版再 dispatch 事件触发 storage mirror；
  2. `runtime.applyTokens()`：applyRootTokens 全套（Phycat 变量、accent、applyBackground、
     applyCustomCss）+ syncWebFonts（querySelectorAll link）——与所拖维度无关的部分也全跑；
  3. 每帧 `syncAll()`：全部 syncers + themes/timeline/codeBlock/mdPreview/phy/approval 六组 sync
     + 预览重算。
  拖动每秒数十个 input 事件 × 上述全套 = 主线程被占满，拇指跟不上手。
- 设计：
  - input 只做两件事：写 cfg 值、同步更新本滑杆徽标（controls 内直接 textContent，零 syncAll）。
  - commit 的 token 路径改为 rAF 合并：同一帧多个 input 只执行一次
    `saveConfig + applyTokens(key)`；`change`（松手）取消待执行帧并立即 settle
    （save + settleTokens + syncAll 一次），静止态与全量 applyAppearance 等价（既有 perf-v021 契约不破）。
  - `applyTokens(key)` 按维度收窄：字号/字重/行高/字距/列宽/预览宽只写根变量与开关类，
    跳过 Phycat 变量、accent、背景、自定义 CSS、WebFont 同步；气泡/背景维度保留全套 token。
  - 性能锁：操作计数基准（禁墙钟）——N 次 input 后 save/apply 调用次数 ≤ 帧数+1，settle 恰一次 syncAll。

### 3. 字体大小不统一
- 根因：三处漂移源。
  1. 设置面板继承正文字体族（--mcb-font-body）但字号阶梯散在 settings.css 各处
     （17/13/12.5/12/11.5/11/10.5/10/9.5 共 9 档），且全局字重（body font-weight）继承进面板，
     面板文字随正文设置变粗、观感大小不一。
  2. 聊天区正文字号只覆盖 p/li/blockquote/td 等列举元素，宿主其他文本节点（div/span 直挂、
     文件卡、建议按钮另有 .94 系数）不跟随，时大时小。
  3. 标题无比例阶梯：h1–h6 字号全靠宿主，与正文字号设置脱钩。
- 设计：统一字号阶梯 token。
  - 面板阶梯固定四档：标题 16 / 正文控件 13 / 标签 12.5→13 / 说明 11.5，收敛散档；
    面板 `font-weight: 400` 基线隔离全局字重，标题/选中态字重由面板规则自定；
    面板不随正文字号/字重/行高漂移（预览样例除外，它就是预览）。
  - 聊天区：正文容器 `[data-message-item]/[data-mcb-md]` 本身与文本块统一 `--mcb-font-size`；
    标题按正文比例阶梯 h1 1.5 / h2 1.32 / h3 1.18 / h4 1.08 / h5–h6 1（calc 派生，只在字号开启时）；
    代码 .9、建议按钮 .94 保留为派生档并注明。
  - 文件预览卡字号与正文协调（见 §7）。

### 4. 上传类控件只有字、没有按钮样
- 现状：Phycat 配色「上传 .json 文件」是裸 `<label>文字<input type=file></label>`，
  原生 file input 直接露在面板里（`#mcb-phy-palettes input[type=file]{display:block}`），
  无边框/背景/hover/active/focus 反馈，与其他 mcb-btn 不一致。
  背景图上传已是 mcb-btn + hidden input（合格）；审批导入是 textarea + 按钮（合格）；
  通用导入是 textarea + 按钮（合格）。全仓 file input 仅此两处。
- 设计：统一「上传按钮」形态：label 做成 mcb-btn 同款（边框、背景、圆角、hover/active/focus-visible、
  上传图标、文件名回显），原生 input visually-hidden 但保留键盘可达（focus 时 label 显示焦点环，
  `:focus-within`）。背景图上传按钮补图标与同一反馈类。CSS 单处定义 `.mcb-upload-btn` 复用。

### 5. 设置按钮大框包小字
- 现状：mcb-btn padding 6px 11px + 行容器 padding 9px 0 + 卡片 padding 6px 14px 叠加；
  分段控件按钮 padding 4px 9px 但行高由 label 行撑；配色卡片（phy chips 用 mcb-btn）同高；
  主题卡 padding 7px + 缩略图 76px。触控媒体查询 min-height 44px 在桌面粗指针设备也生效，
  进一步撑高。观感：上下留白远大于字高。
- 设计：按钮高度定档——普通按钮 min-height 30px、padding-block 4px；分段按钮 26px；
  配色 chips 28px；行容器 padding-block 9→7px；卡片 padding-block 6→4px。
  触控 44px 热区保留（粗指针），但用 min-height 而非 padding 撑，视觉框与热区分离：
  桌面细指针下收缩，粗指针下热区不缩。focus-visible 环不裁切。

### 6. 代码块头部语言与复制/下载挤在一起（截图1）
- 现状与 341ecea 的假设：`.hatch-md-code > .hatch-md-code-header` 直接子级整行 space-between。
- 截图实况：复制/下载图标在左上角重叠、无语言名、折叠箭头孤悬、整行其余空白。
  推断根因（真机几何待确认）：真实结构里 header 不是 `.hatch-md-code` 直接子级（中间有包裹层），
  或原生按钮带宿主绝对定位工具类且不在 toolbar 直接子级——现有
  `[data-mcb-code-toolbar] > :not(.mcb-code-bar):is(button,...)` 只重置直接子级，
  包裹层里的绝对定位按钮不被拉回流内，于是叠在左上；bar 被挤窄后语言/计数被容器查询隐藏，
  只剩折叠箭头。
- 设计：不只调数字，结构级兜底：
  - header 选择器改后代级 `.hatch-md-code .hatch-md-code-header`，其包裹层
    `:has(> .hatch-md-code-header)` 宽度 100%；
  - toolbar 内所有非 bar 的原生操作按钮（任意深度）强制 `position:static; inset:auto;
    transform:none; flex:none; margin:0`，其包裹容器 `display:flex; gap:4px; position:static`；
  - bar `flex:1 1 auto; min-width:0`，语言名永不被容器查询隐藏（只藏 dots/计数/折叠文字）；
  - 语言左、原生按钮右的顺序由 flex order 保证（bar order -1 已有，补原生组 margin-left:auto 兜底）；
  - 明暗两态沿用 --mcb-code-* 变量；新选择器登记 host-selector-contract。

### 7. 文件预览铺满宽度（截图2）
- 现状：聊天内文件预览卡（MD 附件卡）占满聊天列宽，预览文字极小、下半大片空白；
  侧栏 [data-mcb-md] 预览宽度默认 0 = 宿主全宽。两者都无相对尺寸约束。
- 设计（只改尺寸/布局，不复活 Callout 覆盖层）：
  - 侧栏预览：默认 max-width min(760px, 92%) 居中（mdPreviewWidth 显式设置时以设置为准），
    内容区 max-height 72dvh + 内部滚动，字号走正文阶梯（§3）。
  - 聊天内文件卡：以结构启发标记（消息内含文件名+扩展名徽标的卡片容器）加
    `data-mcb-file-card`，CSS 约束 max-width min(560px, 88%)、预览区 max-height 320px 内部滚动、
    预览字号不小于正文 .92 倍。标记走既有增量扫描、diff-and-patch、dispose 清理；
    启发不命中时不强改（宁可不动，不可误伤普通消息）。

## 批次
- A（性能与面板）：§2 滑杆热路径 + §3 字号阶梯 + §4 上传按钮 + §5 按钮收缩。verify 绿后提交。
- B（宿主结构）：§6 代码块头部 + §7 文件预览尺寸。verify 绿后提交。
- C（Timeline 深度自定义）：§1 配置/控件/渲染。verify 绿后提交。
每批：回归/契约测试先行（滑杆操作计数基准、CSS 契约、配置清洗属性），CHANGELOG [未发布] 说人话条目。

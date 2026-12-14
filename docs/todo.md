# Muse Chat 美化脚本：v0.17.0 开发 TODO 计划

> 目标里程碑：**Phase 2.5（v0.17.0）** — 双模自定义主题 + Phycat 完整渲染与 JSON 导入 + 设置面板 6 栏原生融合  
> 关联路线图：[docs/ROADMAP.md](https://www.google.com/search?q=.%2FROADMAP.md)  
> 验证命令：每个 Stage 完成后执行 `pnpm verify`（类型检查、单测、打包预算与脚本头校验）

---

## Stage 1：自定义主题亮暗双模引擎（地基）

> 解决“保存亮色主题后，系统/Muse 原生切换暗色时不适配”的问题。

### 1.1 数据结构与旧版迁移
- [x] **升级 `CustomTheme` 类型定义**（`src/config/theme-bundles.ts`）
  - 从单份 `patch` 升级为双槽位：`{ id, label, createdAt, light?: ThemePatch, dark?: ThemePatch, fallbackThemeId?: string }`。
  - 保留 `loadCustomThemes()` 对旧版 `{ patch, tone }` 数据的无感兼容迁移：按 `themeTone(patch)` 归入 `light` 或 `dark` 槽位，缺省 `fallbackThemeId` 设为 `'default'`。
- [x] **完善槽位解析与回退函数**（`src/config/theme-bundles.ts`）
  - 新增 `resolveCustomThemePatch(theme: CustomTheme, tone: ThemeTone): ThemePatch`：目标槽位存在时直接返回；未配置时回退至 `getBuiltInTheme(theme.fallbackThemeId || 'default')?.[tone] ?? BASE`。
  - 扩展 `getThemeBundleOrCustom(id)` 统一查询内置主题与自定义主题。

### 1.2 自动热切与绑定逻辑
- [x] **支持 `activeThemeId` 绑定自定义主题**（`src/config/theme-bundles.ts`、`src/main.ts` / `src/runtime/index.ts`）
  - 改造 `applyCustomTheme`、`themeIsBound`、`syncActiveThemeForTone` 与 `findActiveTheme`，使自定义主题与内置主题共享同一套绑定和热切路径。
  - 当系统或 Muse 原生切换明暗时，若当前绑定的是单槽位自定义主题，未配置的一侧自动回退至 `fallbackThemeId`（默认「原版增强」跟随 Muse 原生暗/亮色）。
  - 在 `changeMode`（切换「跟随系统 / 始终浅色 / 始终深色」）时同步支持自定义主题双槽位切换。

### 1.3 保存与更新交互（UI）
- [x] **改造保存表单与卡片展示**（`src/ui/theme-bundles.ts`、`src/styles/settings.css`）
  - 保存表单明确提示当前正在保存「浅色 / 深色」槽位（如 `保存为浅色模式`）。
  - 支持两种保存动作：**新建自定义主题**（记录当前外观的派生来源 `themeOriginId` 作为 `fallbackThemeId`；调色或换字体解绑后来源仍在，来源是自定义主题时还会带走它自己调过的另一侧槽位）或 **更新已有自定义主题的当前模式槽位**（便于用户切到暗色调好后补齐同一主题的暗色槽位）。
  - 自定义主题卡片右上/底部展示轻角标：`浅` / `深` / `双模`，并按当前有效明暗渲染对应槽位缩略图。

### 1.4 Stage 1 测试验收
- [x] **补充单元测试**（`tests/theme-bundles.test.ts`）
  - 旧版单模 `CustomTheme` 读取迁移测试。
  - 仅保存亮色槽位后切到暗色自动回退 `fallbackThemeId`（及 `'default'`）测试。
  - 更新已有自定义主题另一侧槽位后成为「双模」并自动热切测试。
  - 执行 `pnpm verify` 通过。

---

## Stage 2：Phycat 调色盘引擎、配色生成器 JSON 导入与 Markdown 渲染补齐（核心）

> 参考 `obsidian-theme-phycat`（v0.3.10）及 `color-generator/index.html`（194 / 388 项 Style Settings JSON）。

### 2.1 Phycat 调色盘模型与 JSON 解析器
- [x] **定义完整 Phycat 调色盘 Token 模型**（`src/types/config.ts`、`src/config/presets.ts`）
  - 扩展 `PhycatPalette` / 新建 `PhycatFullPalette`：涵盖主辅色、加粗色、H1–H6 标题色、H2 三段渐变与胶囊文字色、高亮色与 Hover 色、代码块（背景/顶栏/语法 Token）、表格（背景/内边框/行悬停/单元格悬停）、复选框（未选背景/边框/对勾）、15 类 Callout 独立背景/悬停/边框/标题/水印色。
  - 保留现有 8 套内置 `phycatTheme` ID（`mint` / `sakura` / `sky` / `forest` / `prune` / `amber` / `terracotta` / `mono`）向后兼容，并补齐原版经典亮/暗预设（如 `vampire`、`abyss`、`radiation`、`everforest`、`golden`、`cherry`、`prussian`、`mauve` 等）。
- [x] **新增 Style Settings JSON 解析与导出模块**（`src/config/phycat-palettes.ts` 或 `src/core/phycat-json.ts`）
  - 解析 `phycat-colors@@<token>@@light|dark` 与 `phycat-headings@@h1..h6-light|dark-color`。
  - 支持单模式（194 项）与亮暗合并（388 项）JSON 自动识别；支持 HEX / RGB / RGBA / HSL / HSLA 校验；自动忽略 Obsidian 专属界面键（侧栏文件树、Modal、Database 等）。
  - 实现反向导出函数 `exportPhycatJson(palette, mode)`，支持导出为配色生成器兼容的 JSON。

### 2.2 多套自定义 Phycat 配色库与导入导出边界
- [x] **自定义 Phycat 配色库存储与管理**（`src/config/phycat-palettes.ts`、`src/types/config.ts`）
  - 存储结构支持多套命名配色 `{ id, label, createdAt, light?: Partial<PhycatFullPalette>, dark?: Partial<PhycatFullPalette> }`，支持对同一套配色分次补导入亮色或暗色（未导入侧回退默认 Sakura/Vampire 或当前内置配色）。
  - `MuseConfig` 增加自定义 Phycat 配色 ID 与风格选项字段（并在 `src/config/defaults.ts` 做默认值与 `sanitizeConfigPatch` 校验）：`phycatH1Align`（`'left' | 'center'`）、`phycatH2Style`（`'capsule' | 'twin'`）等。
- [x] **配置导入导出与分享码边界**（`src/core/config-io.ts`、`src/core/share-code.ts`）
  - 全量配置 JSON 导出/导入包含自定义 Phycat 调色盘。
  - `MUSE1:` 短分享码默认不含完整 Phycat 调色盘（仅传内置 ID 或按需勾选附带，避免分享码过长）。

### 2.3 Markdown 渲染特性补齐
- [x] **标题体系升级**（`src/runtime/phycat.ts`、`src/runtime/style.css`）
  - H1 支持左对齐 / 居中对齐切换与底部渐变线动画。
  - H2 支持「胶囊」与「双子塔」两种风格切换，使用独立渐变三色与胶囊文字色（区分亮/暗可读性）。
  - H3–H6 应用对应标题色，H3–H6 补齐级别装饰/圆点（不遮挡点击与选择）。
- [x] **六色渐变高亮**（`src/runtime/phycat.ts`、`src/runtime/style.css`）
  - 扩展 `findHighlightSpans` 与渲染逻辑，识别 `==🔴...==`、`==🟠...==`、`==🟡...==`、`==🟢...==`、`==🔵...==`、`==🟣...==`，应用对应渐变色与悬停效果；普通 `==高亮==` 继续跟随主题主色。
- [x] **Callout 全色变量、复选框与 `<kbd>` 按键**（`src/runtime/phycat.ts`、`src/runtime/style.css`）
  - `enhanceCalloutBlock` 注入并应用每类 Callout 的完整背景、悬停背景、边框、标题色与水印色变量。
  - 美化任务列表复选框（`- [ ]` / `- [x]`）与 `<kbd>` 按键立体样式。
- [x] **代码块语法主题联动**（`src/features/code-block/theme.ts`、`src/features/code-block/style.css`）
  - 当 `cfg.codeTheme === 'auto'` 且开启 Phycat 并使用含 `code-*` 变量的自定义/扩展调色盘时，代码块背景、顶栏背景与语法高亮自动读取 Phycat `code-*` 变量；手动选定固定代码主题时保持固定主题优先。

### 2.4 Stage 2 测试验收
- [x] **补充单元测试**（`tests/phycat-json.test.ts`、`tests/code-theme.test.ts`、`tests/bugs-property.test.ts`）
  - 194 项单模式 / 388 项双模式 JSON 解析、非法颜色过滤与反向导出测试。
  - 六色渐变高亮边界匹配与反还原测试。
  - `codeTheme: 'auto'` 联动 Phycat 代码配色与手动覆盖优先级测试。
  - 执行 `pnpm verify` 通过。

---

## Stage 3：设置面板 6 栏重构 + 融入 Muse 原生表面 + 主题强调色联动（界面）

> 均衡信息架构、表面贴近 Muse 原生、控件强调色动态跟随当前主题。

### 3.1 设置面板 6 栏信息架构重构
- [x] **拆分「排版阅读」为「字体排版」与「Markdown」**（`src/types/config.ts`、`src/ui/settings.ts`）
  - `SettingsTabId` 更新为 `'appearance' | 'bubbles' | 'typography' | 'markdown' | 'layout' | 'general'`。
  - 更新 `TABS` 配置、旧版 `mapLegacyTab` 兼容映射与快捷键跳转（`Alt+F` 跳转 `typography`，`Alt+P` 跳转 `markdown`）。
  - 调整 `Markdown` 栏结构：Phycat 实时预览卡（展示 H1/H2、加粗、普通与六色高亮、Callout）+ Phycat 总开关与配色（内置 + 导入/管理 JSON + 外链配色生成器）+ 标题/高亮/Callout/水印细项 + 代码块 + 文件预览 Markdown。
  - 调整「字体排版」栏：字体预览卡 + 正文/等宽字体与阅读间距 + WebFont + 基础视觉增强（`polish`）。

### 3.2 融入 Muse 原生表面与主题强调色动态联动
- [x] **表面融入原生规范**（`src/styles/settings.css`）
  - 嵌入态背景完全透明继承 Muse 原生设置弹窗底色，统一卡片圆角、分割线透明度与文字灰阶；独立居中窗与贴边抽屉复用同款原生浅白/深炭表面，不做重度毛玻璃或大面积底色染色。
  - 宽屏顶部 Tab 栏适配 6 列等分（`repeat(6, minmax(0, 1fr))`），窄屏/贴边抽屉保持横向滚动胶囊。
- [x] **动态主题强调色与对比度保护**（`src/runtime/tokens.ts`、`src/runtime/index.ts`、`src/ui/settings.ts`、`src/styles/settings.css`）
  - 新增设置强调色解析逻辑：开启 Phycat 时优先取当前 Phycat `primary`，未开启时取当前主题/气泡主色，并做相对亮度对比度校正（确保高亮度/极浅强调色在浅白或深炭表面上文字与描边依然清晰可读）。
  - 通过 CSS 变量（如 `--v2-active-ring` / `--v2-active-bg` / `--v2-active-fg` / `--mcb-accent`）联动选中态 Tab 胶囊、分段控件、Switch 开关、滑块、数值徽章、焦点环与原生侧栏「美化设置」激活态。

### 3.3 Stage 3 测试与整体验收
- [x] **补充 UI 与集成测试**（`tests/settings.test.ts`、`tests/settings-runtime.test.ts`、`tests/tokens.test.ts`）
  - 6 栏切换、`Alt+F` / `Alt+P` 快捷键与旧 Tab 映射测试。
  - Phycat JSON 导入交互测试：面板内覆盖粘贴、补齐亮/暗槽位、导出与删除，文件上传路径见 `tests/phycat-json.test.ts`。
  - 设置强调色对比度保护（含属性测试）与暗/亮热切同步测试。
- [x] **全量校验**
  - 执行 `pnpm verify` 全绿通过；`pnpm check:budget` 通过（349,614 B / gzip 99,993 B / 5,947 行，上限已上调至 360 kB / gzip 103 kB，见 `docs/ENGINEERING_SPEC.md` §2.4）。
  - 更新 `docs/ROADMAP.md` 中 Phase 2.5 状态为已完成（v0.19.2）。

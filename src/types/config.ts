export type FontScope = 'chat' | 'global';
export type BgMode = 'off' | 'preset' | 'color' | 'image';
export type BgScope = 'chat' | 'global';
export type BgOverlayTone = 'auto' | 'light' | 'dark';
export type BgFit = 'cover' | 'contain' | 'tile';
export type BgPos = 'center' | 'top' | 'bottom';
export type PhycatThemeId =
  | 'mint' | 'sakura' | 'sky' | 'forest' | 'prune' | 'amber' | 'terracotta' | 'mono'
  | 'vampire' | 'abyss' | 'radiation' | 'everforest' | 'golden' | 'cherry' | 'prussian' | 'mauve';
export type PhycatTone = 'light' | 'dark';
export type PhycatH1Align = 'left' | 'center';
export type PhycatH2Style = 'capsule' | 'twin';
export type PhycatCalloutKind = 'note' | 'abstract' | 'info' | 'todo' | 'tip' | 'important' | 'success' | 'question' | 'warning' | 'caution' | 'failure' | 'danger' | 'bug' | 'example' | 'quote';
export type MsgPresetId = 'auto' | 'frosted' | 'crystal' | 'tinted' | 'paper' | 'minimal' | 'custom';
export type MsgAiMode = 'auto' | 'color' | 'gradient' | 'transparent';
export type MsgUserMode = 'auto' | 'color' | 'gradient' | 'native';
export type MsgBorderStyle = 'none' | 'subtle' | 'luminous';
export type MsgShadowStyle = 'none' | 'soft' | 'float';
export type EntryMode = 'native' | 'topbar' | 'floating';
export type ThemeMode = 'auto' | 'light' | 'dark';
export type ChatSuggestionStyle = 'rail' | 'pill' | 'soft';
/** 会话列表当前项高亮样式：淡底+描边 / 仅淡底 / 仅内描边 / 左侧色条+淡底。 */
export type RowActiveStyle = 'both' | 'tint' | 'ring' | 'bar';
/** 自动审批总开关；`'off'` 时零点击。上游是 `enabled` + `mode` 两个键，这里合成一个三态。 */
export type ApprovalMode = 'off' | 'trusted' | 'all';
export type SettingsTabId = 'appearance' | 'bubbles' | 'typography' | 'markdown' | 'layout' | 'productivity' | 'general';
export type CodeThemeId =
  | 'auto'
  | 'one-dark'
  | 'tokyo-night'
  | 'tokyo-night-day'
  | 'github-dark'
  | 'github-light'
  | 'catppuccin-mocha'
  | 'catppuccin-latte'
  | 'nord';

export interface CodeBlockConfig {
  codeBlocks: boolean;
  codeMacDots: boolean;
  codeLineNumbers: boolean;
  codeWrap: boolean;
  codeFoldAfter: number;
  codeTheme: CodeThemeId;
}

export interface TimelineConfig {
  timeline: boolean;
  timelinePosition: 'left' | 'right';
  timelineTrigger: 'hover' | 'click';
  timelineOffset: number;
  timelineWidth: number;
  timelineCompact: boolean;
  timelineStyle: 'glass' | 'solid';
  timelineFollow: boolean; timelineMode: MsgAiMode; timelineColor: string; timelineColor2: string;
  timelineOpacity: number; timelineBlur: number; timelineSaturate: number; timelineRadius: number;
  timelineBorder: MsgBorderStyle; timelineShadow: MsgShadowStyle;
  /** Phone handle: share (0–100) of the free vertical travel where it rests, 50 = mid-screen. Dragging rewrites it. */
  timelineDock: number;
}

export interface MdPreviewConfig {
  mdPreview: boolean;
  mdPreviewPhycat: boolean;
  mdPreviewWidth: number;
}

/** Native left chat panel & right status panel material; follow mirrors the AI bubble dims live. */
export interface PanelConfig {
  panelEnabled: boolean;
  panelFollow: boolean; panelMode: MsgAiMode; panelColor: string; panelColor2: string;
  panelOpacity: number; panelBlur: number; panelSaturate: number; panelRadius: number;
  panelBorder: MsgBorderStyle; panelShadow: MsgShadowStyle;
  /** 当前会话高亮：开关、样式与淡底浓度（%）；关闭后沿用 Muse 原生选中态。 */
  rowActive: boolean;
  rowActiveStyle: RowActiveStyle;
  rowActiveOpacity: number;
}

/** 自动审批标量配置；可信清单等活动数据不在这里，见 src/config/approval-rules.ts。 */
export interface ApprovalConfig {
  approvalMode: ApprovalMode;
  /** 「全部放行」下是否含发帖 / 发邮件等操作类（上游 includeActions）。 */
  approvalActions: boolean;
  /** 优先点「始终允许」（上游 preferAlways）。 */
  approvalAlways: boolean;
  /** 自动展开后台审批（上游 openBackground）。 */
  approvalBackground: boolean;
}

/** 导出排版模板（v0.24 多风格，调研设计 §五/§六）：与配色、明暗、字体、密度解耦组合。 */
export type ExportLayoutId = 'reader' | 'phycat' | 'bubble' | 'document' | 'poster' | 'terminal';
/** 导出配色来源：模板推荐 / 跟随当前聊天主题 / 指定 Phycat 内置 / 指定自定义配色库条目。 */
export type ExportPaletteSource = 'default' | 'current' | 'phycat' | 'custom';
export type ExportTonePref = 'auto' | 'light' | 'dark';
export type ExportFontPref = 'auto' | 'chat' | 'sans' | 'serif' | 'noto-serif' | 'noto-sans' | 'wenkai' | 'harmony' | 'misans' | 'sarasa' | 'mono';
/** PDF 纸张（打印窗口另存时生效）。 */
export type ExportPdfPaper = 'a4' | 'letter';
export type ExportDensity = 'compact' | 'normal' | 'relaxed';
/** Markdown 文本组织方式（调研设计 §七），与视觉模板独立。 */
export type ExportMdStyle = 'standard' | 'note' | 'compact';

/** 对话导出偏好（EXPORT_DESIGN §13）；图片外链等隐私选项不持久化，每次导出单独确认。
 * 样式字段是非敏感偏好（模板/配色来源/明暗/字体/密度），可记忆且可关闭记忆
 * （exportRememberStyle，S8）；不含正文、选中消息或授权。 */
export interface ExportConfig {
  exportFormat: 'markdown' | 'json' | 'png' | 'pdf';
  exportFrontmatter: boolean;
  exportTimestamps: boolean;
  exportMessageActions: boolean;
  exportLayout: ExportLayoutId;
  exportPalette: ExportPaletteSource;
  /** exportPalette 为 phycat/custom 时的配色 ID；其余来源忽略。失效时解析器回退。 */
  exportPaletteId: string;
  exportTone: ExportTonePref;
  exportFont: ExportFontPref;
  /** 导出字号（1080 宽基准 px，13–20）；0 = 自动（模板默认）。仅 PNG/PDF。 */
  exportFontSize: number;
  /** 导出行高（1.4–2.0）；0 = 自动（随密度）。仅 PNG/PDF。 */
  exportLineHeight: number;
  /** PNG 长图宽度 px（480–1920，吸附 20）。 */
  exportPngWidth: number;
  exportPdfPaper: ExportPdfPaper;
  /** PDF 页边距 mm（8–28）。 */
  exportPdfMargin: number;
  exportDensity: ExportDensity;
  exportMdStyle: ExportMdStyle;
  exportRememberStyle: boolean;
}

export interface MuseConfig extends CodeBlockConfig, TimelineConfig, PanelConfig, MdPreviewConfig, ApprovalConfig, ExportConfig {
  width: number;
  bubbles: boolean;
  polish: boolean;
  chatSuggestions: boolean;
  chatSuggestionStyle: ChatSuggestionStyle;
  fontPreset: string;
  customFont: string;
  monoPreset: string;
  customMono: string;
  fontScope: FontScope;
  fontSize: number; fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  loadWebFont: boolean;
  customFontUrl: string;
  bgMode: BgMode;
  bgPreset: string;
  bgColor: string;
  bgImageUrl: string;
  bgHasLocal: boolean;
  bgLocalMeta: string;
  bgScope: BgScope;
  bgOverlay: number;
  bgToneOverlay: number;
  bgOverlayTone: BgOverlayTone;
  bgBlur: number;
  bgFit: BgFit;
  bgPos: BgPos;
  bgGlass: boolean;
  msgPreset: MsgPresetId;
  msgAiMode: MsgAiMode;
  msgAiColor: string;
  msgAiColor2: string;
  msgAiOpacity: number;
  msgUserMode: MsgUserMode;
  msgUserColor: string;
  msgUserColor2: string;
  msgUserOpacity: number;
  msgBlur: number;
  msgSaturate: number;
  msgRadius: number;
  msgBorder: MsgBorderStyle;
  msgShadow: MsgShadowStyle;
  msgSyncComposer: boolean;
  phycat: boolean;
  phycatTheme: PhycatThemeId;
  phycatCustomId: string;
  phycatH1Align: PhycatH1Align;
  phycatH2Style: PhycatH2Style;
  phycatCallout: boolean;
  phycatMark: boolean;
  phycatHeading: boolean;
  phycatWatermark: boolean;
  entryMode: EntryMode;
  settingsPeek: boolean;
  customCssEnabled: boolean;
  customCss: string;
  customCssLive: boolean;
  themeMode: ThemeMode;
  activeThemeId: string;
  /** 当前外观派生自哪个主题；解绑后仍保留，另存新主题时另一侧明暗沿用它的。 */
  themeOriginId: string;
}

export interface PhycatPalette { primary: string; secondary: string; bold: string; grad: string }
export type CalloutField = 'background' | 'hover-background' | 'border' | 'title-color' | 'watermark-color';
export type PhycatToken = `phycat-callout-${PhycatCalloutKind}-${CalloutField}` | `h${1|2|3|4|5|6}`
  | 'bg-color' | 'text-color' | 'text-color-secondary' | 'border-color' | 'background-modifier-hover'
  | 'h1-underline-color' | 'h2-shadow-color' | 'h2-shadow-hover' | 'phycat-h2-color' | `phycat-h2-gradient-${'start'|'middle'|'end'}`
  | 'hover-background-color' | 'phycat-highlight-hover-color' | 'checkmark-color' | 'checkbox-bg-unchecked' | 'checkbox-border-unchecked' | 'phycat-task-color-2'
  | `table-${'bg'|'border-inner'|'row-hover-bg'|'cell-hover-text'}`
  | `phycat-keyboard-${'background'|'border'|'border-top'|'border-bottom'|'box-shadow'|'hover-box-shadow'}`
  | `code-${'block-bg'|'block-header-bg'|'normal'|'keyword'|'function'|'string'|'comment'|'property'|'value'|'punctuation'|'tag'|'operator'|'important'}`;
export type PhycatFullPalette = PhycatPalette & Record<PhycatToken, string>;
export type PhycatPalettePatch = Partial<Omit<PhycatFullPalette, 'grad'>>;
export interface PhycatTheme { id: PhycatThemeId; label: string; light: PhycatFullPalette; dark: PhycatFullPalette }
export interface CustomPhycatPalette { id: string; label: string; createdAt: string; light?: PhycatPalettePatch; dark?: PhycatPalettePatch; fallbackThemeId?: PhycatThemeId }
export interface CalloutMeta { wm: string; colors: string[] }
export interface BgPreset {
  id: string;
  label: string;
  tone: 'light' | 'dark';
  baseRgb: readonly [number, number, number];
  accent: string;
  css: string;
}
export interface BgColorSwatch { hex: string; label: string }
export interface FontPreset { id: string; label: string; family: string; url: string }
export interface LocalBgRecord { blob: Blob; name: string; size: number }
export interface ChatSnapshot { scroll: HTMLElement | null; questions: { element: HTMLElement; text: string; searchText?: string }[] }
export interface FeatureContext {
  getConfig: () => MuseConfig;
  isDark: () => boolean;
  getChat?: () => ChatSnapshot;
  /** Lets a feature persist the state it owns outside the settings panel (the dragged Timeline handle). */
  setConfig?: (patch: Partial<MuseConfig>) => void;
}
export interface FeaturePlugin {
  id: string;
  name: string;
  init?: (ctx: FeatureContext) => void;
  onRefresh?: (ctx: FeatureContext) => void;
  onAppearance?: (ctx: FeatureContext) => void;
  dispose?: () => void;
}

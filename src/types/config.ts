export type FontScope = 'chat' | 'global';
export type BgMode = 'off' | 'preset' | 'color' | 'image';
export type BgScope = 'chat' | 'global';
export type BgOverlayTone = 'auto' | 'light' | 'dark';
export type BgFit = 'cover' | 'contain' | 'tile';
export type BgPos = 'center' | 'top' | 'bottom';
export type PhycatThemeId = 'mint' | 'sakura' | 'sky' | 'forest' | 'prune' | 'amber' | 'terracotta' | 'mono';
export type MsgPresetId = 'auto' | 'frosted' | 'crystal' | 'tinted' | 'paper' | 'minimal' | 'custom';
export type MsgAiMode = 'auto' | 'color' | 'gradient' | 'transparent';
export type MsgUserMode = 'auto' | 'color' | 'gradient' | 'native';
export type MsgBorderStyle = 'none' | 'subtle' | 'luminous';
export type MsgShadowStyle = 'none' | 'soft' | 'float';
export type EntryMode = 'native' | 'topbar' | 'floating';
export type ThemeMode = 'auto' | 'light' | 'dark';
export type SettingsTabId = 'appearance' | 'bubbles' | 'typography' | 'layout' | 'general';

export interface CodeBlockConfig {
  codeBlocks: boolean;
  codeMacDots: boolean;
  codeLineNumbers: boolean;
  codeWrap: boolean;
  /** 超过该行数时自动折叠，0 表示仅手动折叠。 */
  codeFoldAfter: number;
}

export interface TimelineConfig {
  timeline: boolean;
  timelinePosition: 'left' | 'right';
  timelineTrigger: 'hover' | 'click';
  timelineOffset: number;
  timelineWidth: number;
  timelineCompact: boolean;
}

export interface MuseConfig extends CodeBlockConfig, TimelineConfig {
  width: number;
  bubbles: boolean;
  polish: boolean;
  fontPreset: string;
  customFont: string;
  monoPreset: string;
  customMono: string;
  fontScope: FontScope;
  fontSize: number;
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
  phycatCallout: boolean;
  phycatMark: boolean;
  phycatHeading: boolean;
  phycatWatermark: boolean;
  entryMode: EntryMode;
  settingsPeek: boolean;
  themeMode: ThemeMode;
  activeThemeId: string;
}

export interface PhycatPalette {
  primary: string;
  secondary: string;
  bold: string;
  grad: string;
}

export interface PhycatTheme {
  id: PhycatThemeId;
  label: string;
  light: PhycatPalette;
  dark: PhycatPalette;
}

export interface CalloutMeta {
  label: string;
  icon: string;
  wm: string;
}

export interface BgPreset {
  id: string;
  label: string;
  tone: 'light' | 'dark';
  css: string;
}

export interface BgColorSwatch {
  hex: string;
  label: string;
}

export interface FontPreset {
  id: string;
  label: string;
  family: string;
  url: string;
}

export interface LocalBgRecord {
  blob: Blob;
  name: string;
  size: number;
}

export interface ChatSnapshot {
  scroll: HTMLElement | null;
  questions: { element: HTMLElement; text: string }[];
}

export interface FeatureContext {
  getConfig: () => MuseConfig;
  isDark: () => boolean;
  /** 复用宿主运行时的消息识别与去重，页面挂载后可用。 */
  getChat?: () => ChatSnapshot;
}

export interface FeaturePlugin {
  id: string;
  name: string;
  init?: (ctx: FeatureContext) => void;
  onRefresh?: (ctx: FeatureContext) => void;
  onAppearance?: (ctx: FeatureContext) => void;
  dispose?: () => void;
}

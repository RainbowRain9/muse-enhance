export type ExtThemeMode = 'auto' | 'light' | 'dark';
export type ExtMessage =
  | { type: 'getState' }
  | { type: 'openSettings'; tab?: string }
  | { type: 'openConversationExport' }
  | { type: 'setTheme'; id: string }
  | { type: 'setThemeMode'; mode: ExtThemeMode }
  | { type: 'setTimeline'; on: boolean }
  | { type: 'setSafeMode'; on: boolean }
  | { type: 'setEnabled'; on: boolean }
  | { type: 'badge'; text: string; color: string; title: string }
  | { type: 'approvalCount'; count: number };
export interface ExtThemeOption {
  id: string;
  label: string;
}
// getState 的页面侧回包（src/main.ts）。扩展被禁用时走兜底回包，缺 mounted/coInstall/accent
// 三个字段，因此它们必须可选。
export interface ExtState {
  enabled: boolean;
  safeMode: boolean;
  themeMode: ExtThemeMode;
  activeThemeId: string;
  timeline: boolean;
  dark: boolean;
  themes: ExtThemeOption[];
  mounted?: boolean;
  coInstall?: boolean;
  accent?: string;
}
export type ExtReply = ExtState | { ok: boolean; reason?: string };
export const isMuseUrl = (url = ''): boolean => /^https:\/\/(muse\.ai|museai\.com)\//.test(url);

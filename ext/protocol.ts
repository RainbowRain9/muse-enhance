export type ExtMessage =
  | { type: 'getState' } | { type: 'openSettings' }
  | { type: 'setTheme'; id: string } | { type: 'setThemeMode'; mode: 'auto' | 'light' | 'dark' }
  | { type: 'setTimeline'; on: boolean } | { type: 'setSafeMode'; on: boolean }
  | { type: 'setEnabled'; on: boolean }
  | { type: 'badge'; text: string; color: string; title: string }
  | { type: 'approvalCount'; count: number };
export const isMuseUrl = (url = ''): boolean => /^https:\/\/(muse\.ai|museai\.com)\//.test(url);

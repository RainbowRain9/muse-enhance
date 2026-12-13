import type { ChatSnapshot, MuseConfig } from '../types/config';

export interface LegacyHooks {
  config?: MuseConfig;
  onRefresh?: (getChat: () => ChatSnapshot) => void;
  onAppearance?: () => void;
  onThemeToneChange?: (dark: boolean) => void;
  registerMenuCommand?: (name: string, fn: () => void) => void;
}

export interface LegacyRuntimeHandle {
  applyAppearance: () => void;
  syncSettingsUI: () => void;
}

export function bootLegacyRuntime(hooks?: LegacyHooks): LegacyRuntimeHandle;

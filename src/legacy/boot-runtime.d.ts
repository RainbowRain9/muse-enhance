import type { ChatSnapshot, MuseConfig } from '../types/config';

export interface LegacyHooks {
  config?: MuseConfig;
  onRefresh?: (getChat: () => ChatSnapshot) => void;
  onAppearance?: () => void;
  registerMenuCommand?: (name: string, fn: () => void) => void;
}

export function bootLegacyRuntime(hooks?: LegacyHooks): void;

import type { MuseConfig } from '../types/config';

export interface LegacyHooks {
  config?: MuseConfig;
  onRefresh?: () => void;
  onAppearance?: () => void;
  registerMenuCommand?: (name: string, fn: () => void) => void;
}

export function bootLegacyRuntime(hooks?: LegacyHooks): void;

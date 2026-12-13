import type { FeatureContext, FeaturePlugin } from '../types/config';

export class FeatureRegistry {
  private readonly plugins = new Map<string, FeaturePlugin>();

  register(plugin: FeaturePlugin): this {
    this.plugins.set(plugin.id, plugin);
    return this;
  }

  list(): FeaturePlugin[] {
    return [...this.plugins.values()];
  }

  runInit(ctx: FeatureContext): void {
    for (const plugin of this.plugins.values()) {
      this.safeCall(plugin.id, 'init', () => plugin.init?.(ctx));
    }
  }

  runRefresh(ctx: FeatureContext): void {
    for (const plugin of this.plugins.values()) {
      this.safeCall(plugin.id, 'onRefresh', () => plugin.onRefresh?.(ctx));
    }
  }

  runAppearance(ctx: FeatureContext): void {
    for (const plugin of this.plugins.values()) {
      this.safeCall(plugin.id, 'onAppearance', () => plugin.onAppearance?.(ctx));
    }
  }

  disposeAll(): void {
    for (const plugin of this.plugins.values()) {
      this.safeCall(plugin.id, 'dispose', () => plugin.dispose?.());
    }
  }

  private safeCall(id: string, phase: string, fn: () => void): void {
    try {
      fn();
    } catch (err) {
      console.error(`[Muse 美化][plugin:${id}:${phase}]`, err);
    }
  }
}

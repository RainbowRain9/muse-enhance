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

  runInit(ctx: FeatureContext) { this.run('init', ctx); }
  runRefresh(ctx: FeatureContext) { this.run('onRefresh', ctx); }
  runAppearance(ctx: FeatureContext) { this.run('onAppearance', ctx); }
  disposeAll() { this.run('dispose'); }

  private run(phase: 'init' | 'onRefresh' | 'onAppearance' | 'dispose', ctx?: FeatureContext) {
    for (const plugin of this.plugins.values()) {
      try { if (phase === 'dispose') plugin.dispose?.(); else plugin[phase]?.(ctx!); }
      catch (err) { console.error(`[Muse 美化][plugin:${plugin.id}:${phase}]`, err); }
    }
  }
}

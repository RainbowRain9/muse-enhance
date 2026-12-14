import { GM_registerMenuCommand } from '$';
import { version as APP_VERSION } from '../package.json';
import { ALL_CONFIG_KEYS, sanitizeConfigPatch } from './config/defaults';
import { resolveEffectiveTone, syncActiveThemeForTone } from './config/theme-bundles';
import { FeatureRegistry } from './core/plugin-registry';
import { loadConfig, saveConfig } from './core/storage';
import { FEATURE_PLUGINS } from './features';
import { bootRuntime, type RuntimeHandle } from './runtime';
import { applyCustomCss } from './runtime/custom-css';
import type { FeatureContext } from './types/config';
import { mountSettings, type SettingsHandle } from './ui/settings';

const registry = new FeatureRegistry();
for (const plugin of FEATURE_PLUGINS) registry.register(plugin);

if (window.top === window.self) {
  const config = loadConfig();
  const ctx: FeatureContext = {
    getConfig: () => ({ ...config }),
    isDark: () => document.documentElement.classList.contains('mcb-dark'),
    // 插件自己掌管的界面状态（如手机端拖动后的 Timeline 停靠点）走同一条落盘与刷新链路。
    setConfig: (patch) => { Object.assign(config, sanitizeConfigPatch(patch, ALL_CONFIG_KEYS).patch); saveConfig(config); applyPlugins(); settings?.sync(); },
  };

  let settings: SettingsHandle | null = null;
  let runtime: RuntimeHandle | undefined;
  // 首次回调是启动同步，没有“旧明暗”；之后的回调才能按旧有效明暗严格判定自定义主题绑定。
  let lastDark: boolean | undefined;

  const applyPlugins = () => registry.runAppearance(ctx);
  const refresh = () => {
    if (!runtime || !document.body) return;
    if (settings) settings.refreshHost();
    else settings = mountSettings(APP_VERSION, config, applyPlugins, runtime.applyAppearance, runtime);
    registry.runRefresh(ctx);
  };
  const handleToneChange = (dark: boolean) => {
    const before = config.activeThemeId;
    const currentTone = lastDark === undefined ? undefined : resolveEffectiveTone(config.themeMode, lastDark);
    lastDark = dark;
    const changed = syncActiveThemeForTone(config, dark, undefined, currentTone);
    if (changed) {
      saveConfig(config);
      if (runtime) runtime.applyAppearance(); else applyPlugins();
    } else if (before !== config.activeThemeId) {
      // 绑定失效被清空时也落盘，避免 localStorage 残留脏 ID。
      saveConfig(config);
    }
    settings?.sync();
  };

  // Boot runtime synchronously at document-start for zero-latency CSS & token injection.
  runtime = bootRuntime({
    config,
    onRefresh: refresh,
    onAppearance: applyPlugins,
    onThemeToneChange: handleToneChange,
    onBgStateChange: () => settings?.sync(), onConfigSync: () => settings?.refreshHost(),
  });

  ctx.getChat = runtime.getChat;
  registry.runInit(ctx);
  handleToneChange(ctx.isDark());

  refresh();

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('打开美化设置 (Alt+,)', () => settings?.toggle());
    for (const [title, tab] of [
      ['外观主题 (Alt+B)', 'appearance'], ['气泡材质 (Alt+M)', 'bubbles'],
      ['字体排版 (Alt+F)', 'typography'], ['Markdown (Alt+P)', 'markdown'],
    ] as const) GM_registerMenuCommand(title, () => settings?.open(tab));
    GM_registerMenuCommand('切换聊天宽度 (Alt+W)', () => { runtime?.cycleWidth(); settings?.sync(); });
    GM_registerMenuCommand('开关 Timeline 目录 (Alt+T)', () => {
      config.timeline = !config.timeline;
      saveConfig(config);
      applyPlugins();
      settings?.sync();
    });
    GM_registerMenuCommand('安全模式：紧急停用自定义 CSS', () => {
      config.customCssEnabled = false;
      saveConfig(config);
      applyCustomCss(config);
      settings?.sync();
    });
  }
}

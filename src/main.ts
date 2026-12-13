import { GM_registerMenuCommand } from '$';
import { version as APP_VERSION } from '../package.json';
import { syncActiveThemeForTone } from './config/theme-bundles';
import { FeatureRegistry } from './core/plugin-registry';
import { loadConfig, saveConfig } from './core/storage';
import { FEATURE_PLUGINS } from './features';
import { bootRuntime, type RuntimeHandle } from './runtime';
import { applyCustomCss } from './runtime/custom-css';
import type { FeatureContext } from './types/config';
import { mountSettingsV2, type SettingsV2Handle } from './ui/settings-v2';

const registry = new FeatureRegistry();
for (const plugin of FEATURE_PLUGINS) registry.register(plugin);

if (window.top === window.self) {
  const config = loadConfig();
  const ctx: FeatureContext = {
    getConfig: () => ({ ...config }),
    isDark: () => document.documentElement.classList.contains('mcb-dark'),
  };

  let settingsV2: SettingsV2Handle | null = null;
  let runtime: RuntimeHandle | undefined;
  let syncingTone = false;

  const ensureV2Mounted = (): SettingsV2Handle | null => {
    if (!settingsV2 && document.body) {
      settingsV2 = mountSettingsV2(
        APP_VERSION,
        config,
        () => registry.runAppearance(ctx),
        () => runtime?.applyAppearance(),
        runtime,
      );
      if (settingsV2) {
        console.info(`[Muse 美化] v${APP_VERSION} 设置面板 v2 已挂载 (入口: ${settingsV2.getTriggerTarget()})`);
      }
    }
    return settingsV2;
  };

  const handleToneChange = (dark: boolean) => {
    if (syncingTone) return;
    syncingTone = true;
    try {
      if (syncActiveThemeForTone(config, dark)) {
        saveConfig(config);
        runtime?.applyAppearance();
        registry.runAppearance(ctx);
      }
      settingsV2?.sync();
    } finally {
      syncingTone = false;
    }
  };

  // Boot runtime synchronously at document-start for zero-latency CSS & token injection.
  runtime = bootRuntime({
    config,
    onRefresh: (getChat) => {
      ctx.getChat = getChat;
      ensureV2Mounted()?.refreshHost();
      registry.runRefresh(ctx);
    },
    onAppearance: () => {
      ensureV2Mounted();
      registry.runAppearance(ctx);
    },
    onThemeToneChange: handleToneChange,
    onBgStateChange: () => settingsV2?.sync(),
  });

  registry.runInit(ctx);
  handleToneChange(ctx.isDark());

  if (document.body) ensureV2Mounted();
  else document.addEventListener('DOMContentLoaded', () => ensureV2Mounted(), { once: true });

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('打开美化设置 (Alt+,)', () => ensureV2Mounted()?.toggle());
    GM_registerMenuCommand('外观主题与背景 (Alt+B)', () => ensureV2Mounted()?.open('appearance'));
    GM_registerMenuCommand('气泡材质与毛玻璃 (Alt+M)', () => ensureV2Mounted()?.open('bubbles'));
    GM_registerMenuCommand('字体与阅读间距 (Alt+F)', () => ensureV2Mounted()?.open('typography', 'font'));
    GM_registerMenuCommand('排版阅读与 Phycat (Alt+P)', () => ensureV2Mounted()?.open('typography', 'phycat'));
    GM_registerMenuCommand('切换聊天宽度 (Alt+W)', () => { runtime?.cycleWidth(); settingsV2?.sync(); });
    GM_registerMenuCommand('开关 Timeline 目录 (Alt+T)', () => {
      config.timeline = !config.timeline;
      saveConfig(config);
      registry.runAppearance(ctx);
      settingsV2?.sync();
    });
    GM_registerMenuCommand('安全模式：紧急停用自定义 CSS', () => {
      config.customCssEnabled = false;
      saveConfig(config);
      applyCustomCss(config);
      settingsV2?.sync();
    });
  }
}

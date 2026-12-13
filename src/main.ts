import { GM_registerMenuCommand } from '$';
import { version as APP_VERSION } from '../package.json';
import { syncActiveThemeForTone } from './config/theme-bundles';
import { FeatureRegistry } from './core/plugin-registry';
import { loadConfig, saveConfig } from './core/storage';
import { FEATURE_PLUGINS } from './features';
import { bootLegacyRuntime, type LegacyRuntimeHandle } from './legacy/boot-runtime.js';
import type { FeatureContext } from './types/config';
import { mountSettingsV2, type SettingsV2Handle } from './ui/settings-v2';

const registry = new FeatureRegistry();
for (const plugin of FEATURE_PLUGINS) {
  registry.register(plugin);
}

if (window.top === window.self) {
  // 两个设置宿主和兼容层写入同一份配置，避免旧快照覆盖入口偏好。
  const config = loadConfig();
  const ctx: FeatureContext = {
    getConfig: () => ({ ...config }),
    isDark: () => document.documentElement.classList.contains('mcb-dark'),
  };
  registry.runInit(ctx);

  let settingsV2: SettingsV2Handle | null = null;
  let legacyRuntime: LegacyRuntimeHandle | undefined;
  let cycleWidthFn: (() => void) | null = null;
  let toggleTimelineFn: (() => void) | null = null;

  const ensureV2Mounted = () => {
    if (!settingsV2) {
      settingsV2 = mountSettingsV2(
        APP_VERSION,
        config,
        () => registry.runAppearance(ctx),
        () => {
          legacyRuntime?.applyAppearance();
          legacyRuntime?.syncSettingsUI();
        },
      );
      if (settingsV2) {
        console.info(`[Muse 美化] v${APP_VERSION} 设置面板 v2 已挂载 (入口: ${settingsV2.getTriggerTarget()})`);
      }
    }
    return settingsV2;
  };

  let syncingTone = false;
  const handleToneChange = (dark: boolean) => {
    if (syncingTone) return;
    syncingTone = true;
    try {
      const switched = syncActiveThemeForTone(config, dark);
      if (switched) {
        saveConfig(config);
        legacyRuntime?.applyAppearance();
        legacyRuntime?.syncSettingsUI();
        registry.runAppearance(ctx);
      }
      settingsV2?.sync();
    } finally {
      syncingTone = false;
    }
  };

  legacyRuntime = bootLegacyRuntime({
    config,
    registerMenuCommand: (name, fn) => {
      if (name.includes('宽度')) cycleWidthFn = fn;
      else if (name.includes('Timeline')) toggleTimelineFn = fn;
    },
    onRefresh: (getChat) => {
      ctx.getChat = getChat;
      const v2 = ensureV2Mounted();
      v2?.refreshHost();
      registry.runRefresh(ctx);
    },
    onAppearance: () => {
      ensureV2Mounted();
      registry.runAppearance(ctx);
    },
    onThemeToneChange: handleToneChange,
  });

  handleToneChange(ctx.isDark());

  if (document.body) {
    ensureV2Mounted();
  } else {
    document.addEventListener('DOMContentLoaded', () => ensureV2Mounted(), { once: true });
  }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('打开美化设置 (Alt+,)', () => ensureV2Mounted()?.toggle());
    GM_registerMenuCommand('外观主题与背景 (Alt+B)', () => ensureV2Mounted()?.open('appearance'));
    GM_registerMenuCommand('气泡材质与毛玻璃 (Alt+M)', () => ensureV2Mounted()?.open('bubbles'));
    GM_registerMenuCommand('字体与阅读间距 (Alt+F)', () => ensureV2Mounted()?.open('typography', 'font'));
    GM_registerMenuCommand('排版阅读与 Phycat (Alt+P)', () => ensureV2Mounted()?.open('typography', 'phycat'));
    GM_registerMenuCommand('切换聊天宽度 (Alt+W)', () => cycleWidthFn?.());
    GM_registerMenuCommand('开关 Timeline 目录 (Alt+T)', () => toggleTimelineFn?.());
  }
}

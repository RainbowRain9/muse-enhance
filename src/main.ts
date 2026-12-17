import { GM_registerMenuCommand } from '$';
import { version as APP_VERSION } from '../package.json';
import { ALL_CONFIG_KEYS, sanitizeConfigPatch } from './config/defaults';
import { applyThemeEntry, BUILT_IN_THEMES, getBuiltInTheme, resolveEffectiveTone, syncActiveThemeForTone } from './config/theme-bundles';
import { FeatureRegistry } from './core/plugin-registry';
import { loadConfig, saveConfig } from './core/storage';
import { FEATURE_PLUGINS } from './features';
import { openExportDialog } from './features/export/dialog';
import { bootRuntime, type RuntimeHandle } from './runtime';
import { applyCustomCss } from './runtime/custom-css';
import type { FeatureContext } from './types/config';
import { mountSettings, type SettingsHandle } from './ui/settings';

const registry = new FeatureRegistry();
for (const plugin of FEATURE_PLUGINS) registry.register(plugin);

const EXT_ENABLED_KEY = 'muse-enhance:ext-enabled';
const extEnabled = (): boolean => { try { return localStorage.getItem(EXT_ENABLED_KEY) !== '0'; } catch { return true; } };
if (window.top === window.self && (!__MCB_EXT__ || extEnabled())) {
  const config = loadConfig();
  document.documentElement.dataset[__MCB_EXT__ ? 'museEnhanceExt' : 'museEnhanceUserscript'] = APP_VERSION; // co-install marker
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
    // Host SPA/hydration can wipe #mcb-root: a stale handle would open a detached panel forever.
    if (settings && !settings.isMounted()) { try { settings.dispose(); } catch {} settings = null; }
    if (settings) settings.refreshHost();
    else {
      try { settings = mountSettings(APP_VERSION, config, applyPlugins, runtime.applyAppearance, runtime); }
      catch (e) { // A half-built panel leaves #mcb-root.mcb-v2 behind and every retry returns null; roll back so the next refresh can remount.
        console.warn('[muse-enhance] settings mount failed, will retry', e);
        const root = document.getElementById('mcb-root');
        root?.classList.remove('mcb-v2', 'mcb-dark', 'mcb-v2-peek', 'mcb-v2-scrubbing');
        root?.replaceChildren();
        document.getElementById('mcb-v2-style')?.remove();
        document.documentElement.classList.remove('mcb-sheet-lock');
        settings = null;
      }
    }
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

  try { refresh(); } catch (e) { console.warn('[muse-enhance] settings mount failed', e); }

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('打开美化设置 (Alt+,)', () => settings?.toggle());
    GM_registerMenuCommand('导出当前对话', () => openExportDialog(config));
    for (const [title, tab] of [
      ['外观主题 (Alt+B)', 'appearance'], ['气泡材质 (Alt+M)', 'bubbles'],
      ['字体排版 (Alt+F)', 'typography'], ['MD风格 (Alt+P)', 'markdown'],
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
  if (__MCB_EXT__) {
    // biome-ignore lint/suspicious/noExplicitAny: 油猴构建不含 chrome 类型（tsconfig types 只有 tampermonkey），桥接处只能 any
    const chromeApi = (globalThis as { chrome?: any }).chrome;
    const state = () => ({ enabled: true, mounted: !!settings?.isMounted(), coInstall: !!document.documentElement.dataset.museEnhanceUserscript, safeMode: !config.customCssEnabled, themeMode: config.themeMode,
      activeThemeId: config.activeThemeId, timeline: config.timeline, dark: ctx.isDark(), accent: document.documentElement.style.getPropertyValue('--mcb-accent') || '#4d6bfe',
      themes: BUILT_IN_THEMES.map((t) => ({ id: t.id, label: t.label })) });
    const badge = () => { try { void chromeApi?.runtime?.sendMessage({ type: 'badge',
      text: config.customCssEnabled ? '' : '!', color: config.customCssEnabled ? '#4d6bfe' : '#d97706',
      title: `Enhance for Muse · ${BUILT_IN_THEMES.find((t) => t.id === config.activeThemeId)?.label ?? '自定义'} · ${ctx.isDark() ? '深色' : '浅色'}` }); } catch {} };
    // biome-ignore lint/suspicious/noExplicitAny: 同上，扩展消息桥接无 chrome 类型可用
    chromeApi?.runtime?.onMessage?.addListener((msg: any, _sender: unknown, reply: (v: unknown) => void) => {
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === 'getState') reply(state());
      else if (msg.type === 'openSettings') { try { refresh(); if (!settings) reply({ ok: false, reason: document.documentElement.dataset.museEnhanceUserscript ? 'co-install' : 'not-ready' });
        else { settings.open(typeof msg.tab === 'string' ? msg.tab : undefined); const el = document.getElementById('mcb-settings');
          reply(el?.isConnected && !el.hidden ? { ok: true } : { ok: false, reason: 'not-visible' }); } }
        catch (e) { console.warn('[muse-enhance] openSettings failed', e); reply({ ok: false, reason: 'error' }); } }
      else if (msg.type === 'openConversationExport') { try { refresh(); openExportDialog(config); reply({ ok: !!document.getElementById('mcb-export') }); } catch { reply({ ok: false, reason: 'error' }); } }
      else if (msg.type === 'setTheme') { const t = getBuiltInTheme(String(msg.id)); if (t) { applyThemeEntry(config, t, ctx.isDark() ? 'dark' : 'light'); saveConfig(config); runtime?.applyAppearance(); applyPlugins(); settings?.sync(); } reply(state()); }
      else if (msg.type === 'setThemeMode') { config.themeMode = msg.mode; saveConfig(config); runtime?.applyAppearance(); settings?.sync(); reply(state()); }
      else if (msg.type === 'setTimeline') { config.timeline = !!msg.on; saveConfig(config); applyPlugins(); settings?.sync(); reply(state()); }
      else if (msg.type === 'setSafeMode') { config.customCssEnabled = !msg.on; saveConfig(config); applyCustomCss(config); settings?.sync(); reply(state()); }
      else if (msg.type === 'setEnabled') { try { localStorage.setItem(EXT_ENABLED_KEY, msg.on ? '1' : '0'); } catch {} reply({ ok: true }); setTimeout(() => location.reload(), 50); }
      badge();
    });
    badge();
    console.info('[muse-enhance] ext', APP_VERSION, 'mounted:', !!(settings as SettingsHandle | null)?.isMounted(), 'coInstall:', !!document.documentElement.dataset.museEnhanceUserscript, 'entry:', config.entryMode);
  }
}
else if (__MCB_EXT__ && window.top === window.self) {
  // biome-ignore lint/suspicious/noExplicitAny: 油猴构建不含 chrome 类型，禁用态兜底分支的桥接只能 any
  const chromeApi = (globalThis as { chrome?: any }).chrome;
  // biome-ignore lint/suspicious/noExplicitAny: 同上
  chromeApi?.runtime?.onMessage?.addListener((msg: any, _s: unknown, reply: (v: unknown) => void) => {
    if (msg?.type === 'getState') reply({ enabled: false, safeMode: true, themeMode: 'auto', activeThemeId: '', timeline: false, dark: false, themes: [] });
    else if (msg?.type === 'openSettings' || msg?.type === 'openConversationExport') reply({ ok: false, reason: 'disabled' });
    else if (msg?.type === 'setEnabled' && msg.on) { try { localStorage.setItem(EXT_ENABLED_KEY, '1'); } catch {} reply({ ok: true }); setTimeout(() => location.reload(), 50); }
  });
}

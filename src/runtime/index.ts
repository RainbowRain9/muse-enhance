import { version as APP_VERSION } from '../../package.json';
import { WIDTH_PRESETS } from '../config/defaults';
import { BG_PRESETS, FONT_PRESETS, MONO_PRESETS } from '../config/presets';
import { deleteLocalBgRecord, loadConfig, loadLocalBgRecord, loadRuntimeHints, saveConfig, saveLocalBgRecord, saveRuntimeHints } from '../core/storage';
import { clamp, colorLuminance, formatBytes, normalizeHex, type RgbTuple } from '../core/utils';
import type { ChatSnapshot, MuseConfig } from '../types/config';
import { applyCustomCss, CUSTOM_CSS_STYLE_ID, isSafeMode, removeCustomCss } from './custom-css';
import { DomEngine, findChatPane, findComposer, findMessageLog } from './dom-engine';
import { applyPhycatThemeVars, enhancePhycat } from './phycat';
import runtimeCss from './style.css?inline';
import { getActiveOverlay, resolveBgPaintCss, resolveBodyFont, resolveMessageStyleTokens, resolveMonoFont, resolveScrimColor } from './tokens';

export interface RuntimeHooks {
  config?: MuseConfig; onRefresh?: (getChat: () => ChatSnapshot) => void;
  onAppearance?: () => void; onThemeToneChange?: (dark: boolean) => void; onBgStateChange?: () => void;
}
export interface RuntimeHandle {
  applyAppearance: () => void; refreshNow: () => void; cycleWidth: () => void; getChat: () => ChatSnapshot;
  getDiagnostics: () => Record<string, unknown>; getLocalBgUrl: () => string; getBgLoadError: () => string;
  getSampledBgRgb: () => RgbTuple | null; uploadLocalBg: (file: File) => Promise<{ ok: boolean; error?: string }>;
  clearLocalBg: () => Promise<void>; dispose: () => void;
}

const HISTORY_HOOKED = Symbol.for('muse-enhance:history-hooked');
const ROUTE_EVENT = 'mcb:route-change';

function hookHistory(win: Window): void {
  const hist = win.history as History & { [HISTORY_HOOKED]?: boolean };
  if (!hist || hist[HISTORY_HOOKED]) return;
  hist[HISTORY_HOOKED] = true;
  for (const m of ['pushState', 'replaceState'] as const) {
    const orig = hist[m];
    if (typeof orig !== 'function') continue;
    hist[m] = function (this: History, ...args: Parameters<History['pushState']>) {
      const prev = win.location.href, res = orig.apply(this, args);
      if (win.location.href !== prev) window.dispatchEvent(new Event(ROUTE_EVENT));
      return res;
    };
  }
}

async function prepareImageBlob(file: File): Promise<Blob> {
  if (/gif|svg/i.test(file.type) || file.size <= 1.8 * 1024 * 1024 || typeof createImageBitmap !== 'function') return file;
  try {
    const bmp = await createImageBitmap(file), s = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
    if (s === 1 && file.size <= 3.5 * 1024 * 1024) { bmp.close(); return file; }
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.88)) || await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.88));
    return out && out.size < file.size ? out : file;
  } catch { return file; }
}

const setClasses = (el: Element, m: Record<string, boolean>) => { for (const [k, v] of Object.entries(m)) el.classList.toggle(k, v); };
const setVars = (el: HTMLElement, m: Record<string, string>) => { for (const [k, v] of Object.entries(m)) v ? el.style.setProperty(k, v) : el.style.removeProperty(k); };

export function bootRuntime(hooks: RuntimeHooks = {}): RuntimeHandle {
  const cfg = hooks.config ?? loadConfig(), hints = loadRuntimeHints(), engine = new DomEngine(() => cfg);
  const abort = new AbortController(), { signal } = abort, lastErrors: string[] = [];
  const safe = <T>(label: string, fn: () => T): T | undefined => {
    try { return fn(); } catch (err) {
      lastErrors.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
      if (lastErrors.length > 20) lastErrors.shift();
      console.error('[Muse 美化]', label, err); return undefined;
    }
  };

  for (const id of ['mcb-style', 'mcb-bg-layer']) document.getElementById(id)?.remove();
  const style = document.createElement('style'); style.id = 'mcb-style'; style.textContent = runtimeCss;
  (document.head || document.documentElement).appendChild(style);
  safe('customCss', () => applyCustomCss(cfg));

  const bgLayer = document.createElement('div');
  bgLayer.id = 'mcb-bg-layer'; bgLayer.setAttribute('aria-hidden', 'true');
  bgLayer.innerHTML = '<div id="mcb-bg-media"><img id="mcb-bg-img" alt="" decoding="async"></div><div id="mcb-bg-scrim"></div>';
  const bgMedia = bgLayer.querySelector<HTMLElement>('#mcb-bg-media')!, bgImg = bgLayer.querySelector<HTMLImageElement>('#mcb-bg-img')!, bgScrim = bgLayer.querySelector<HTMLElement>('#mcb-bg-scrim')!;

  let localBgUrl = '', localBgBlob: Blob | null = null, bgLoadError = '', bgImgSeq = 0;
  let sampledBgRgb: RgbTuple | null = hints.ambientRgb ?? null, cachedNativeDark: boolean | null = hints.dark ?? null, syncingTheme = false;

  const setLocalBgBlob = (blob: Blob | null) => {
    if (localBgUrl.startsWith('blob:')) try { URL.revokeObjectURL(localBgUrl); } catch {}
    localBgBlob = blob; localBgUrl = blob ? URL.createObjectURL(blob) : '';
  };

  const sampleImageRgb = (img: HTMLImageElement): boolean => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 12;
      const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return false;
      ctx.drawImage(img, 0, 0, 12, 12);
      const d = ctx.getImageData(0, 0, 12, 12).data; let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 40) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      if (n > 0) { sampledBgRgb = [Math.round(r / n), Math.round(g / n), Math.round(b / n)]; saveRuntimeHints({ ambientRgb: [...sampledBgRgb] }); return true; }
    } catch {}
    return false;
  };

  const ensureMounted = () => {
    const head = document.head || document.documentElement;
    if (head && !style.isConnected) head.appendChild(style);
    if (!document.getElementById(CUSTOM_CSS_STYLE_ID)) safe('customCss', () => applyCustomCss(cfg));
    const doc = document.documentElement;
    if (cfg.bgMode === 'off') { if (bgLayer.isConnected) bgLayer.remove(); doc.classList.remove('mcb-bg-mounted'); }
    else if (document.body) { if (!bgLayer.isConnected) document.body.appendChild(bgLayer); doc.classList.add('mcb-bg-mounted'); }
  };

  const applyMessageStyle = () => {
    const doc = document.documentElement, t = resolveMessageStyleTokens(cfg, doc.classList.contains('mcb-dark'), sampledBgRgb);
    const glassOn = t.syncComposer || (cfg.bgMode !== 'off' && !!cfg.bgGlass);
    setClasses(doc, {
      'mcb-msg-ai-on': t.aiOn, 'mcb-msg-ai-transparent': t.aiTransparent, 'mcb-msg-ai-fg': t.aiOn && !!t.aiFg,
      'mcb-msg-user-on': t.userOn, 'mcb-msg-user-fg': t.userOn && !!t.userFg, 'mcb-msg-sync-composer': t.syncComposer,
      'mcb-comp-fg': glassOn && !!t.compFg, 'mcb-side-fg': cfg.bgMode !== 'off' && cfg.bgScope === 'global' && !!t.sideFg, 'mcb-header-fg': glassOn && !!t.headerFg,
    });
    setVars(doc, {
      '--mcb-msg-radius': `${t.radiusPx}px`, '--mcb-msg-backdrop': t.backdropVal,
      '--mcb-ai-bg': t.aiBg, '--mcb-ai-backdrop': t.aiBackdrop, '--mcb-ai-border': t.aiBorder, '--mcb-ai-shadow': t.aiShadow, '--mcb-ai-pad': t.aiPad, '--mcb-ai-fg': t.aiFg,
      '--mcb-user-bg': t.userBg, '--mcb-user-backdrop': t.userBackdrop, '--mcb-user-border': t.userBorder, '--mcb-user-shadow': t.userShadow, '--mcb-user-fg': t.userFg,
      '--mcb-composer-bg': t.composerBg, '--mcb-composer-border': t.composerBorder, '--mcb-composer-shadow': t.composerShadow,
      '--mcb-header-bg': t.headerBg, '--mcb-side-bg': t.sideBg, '--mcb-side-border': t.sideBorder,
      '--mcb-comp-fg': t.compFg, '--mcb-side-fg': t.sideFg, '--mcb-header-fg': t.headerFg,
    });
  };

  const applyBackground = (scanDom = true) => {
    ensureMounted();
    const doc = document.documentElement, active = cfg.bgMode !== 'off', dark = doc.classList.contains('mcb-dark');
    setClasses(doc, { 'mcb-bg-on': active, 'mcb-bg-scope-chat': active && cfg.bgScope !== 'global', 'mcb-bg-scope-global': active && cfg.bgScope === 'global', 'mcb-bg-glass': active && !!cfg.bgGlass });
    if (!active) {
      doc.style.removeProperty('--mcb-bg-paint'); Object.assign(bgMedia.style, { background: '', filter: '' }); bgMedia.classList.remove('mcb-bg-blurred');
      bgImg.style.display = 'none'; bgImg.removeAttribute('src'); bgScrim.style.backgroundColor = 'transparent';
      bgLoadError = ''; sampledBgRgb = null; engine.clearBgMarkers(); applyMessageStyle(); return;
    }
    doc.style.setProperty('--mcb-bg-paint', resolveBgPaintCss(cfg, sampledBgRgb, dark));
    if (cfg.bgScope === 'global') { doc.style.setProperty('--mcb-bg-left', '0px'); doc.style.setProperty('--mcb-bg-width', '100vw'); }
    else if (!doc.style.getPropertyValue('--mcb-bg-width') && hints.bgWidth) {
      doc.style.setProperty('--mcb-bg-left', `${hints.bgLeft ?? 0}px`);
      doc.style.setProperty('--mcb-bg-width', `${hints.bgWidth}px`);
    }
    const blur = clamp(Number(cfg.bgBlur) || 0, 0, 24);
    bgMedia.style.filter = blur > 0 ? `blur(${blur}px)` : ''; bgMedia.classList.toggle('mcb-bg-blurred', blur > 0);
    bgScrim.style.backgroundColor = resolveScrimColor(cfg, dark);

    if (cfg.bgMode === 'preset' || cfg.bgMode === 'color') {
      bgLoadError = ''; bgImg.style.display = 'none';
      Object.assign(bgMedia.style, cfg.bgMode === 'preset' ? { background: (BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0]).css, backgroundSize: 'cover', backgroundRepeat: 'no-repeat' } : { background: normalizeHex(cfg.bgColor) });
    } else {
      const raw = String(cfg.bgImageUrl || '').trim(), src = (cfg.bgHasLocal && localBgUrl) || (/^(https?:\/\/|data:image\/|blob:)/i.test(raw) ? raw : '');
      const pos = cfg.bgPos === 'top' ? 'center top' : cfg.bgPos === 'bottom' ? 'center bottom' : 'center center';
      if (!src) { bgLoadError = ''; bgImg.style.display = 'none'; bgMedia.style.background = sampledBgRgb ? resolveBgPaintCss(cfg, sampledBgRgb, dark) : ''; }
      else {
        const req = ++bgImgSeq, onLoad = (img: HTMLImageElement) => { if (req === bgImgSeq) { bgLoadError = ''; if (sampleImageRgb(img)) applyMessageStyle(); hooks.onBgStateChange?.(); } };
        if (cfg.bgFit === 'tile') {
          bgImg.style.display = 'none'; bgMedia.style.background = `url("${src.replace(/["\\]/g, '\\$&')}") ${pos} / auto repeat`;
          const p = new Image(); p.onload = () => onLoad(p); p.onerror = () => { if (req === bgImgSeq) { bgLoadError = '图片加载失败，请检查链接或改用本地上传'; hooks.onBgStateChange?.(); } }; p.src = src;
        } else {
          bgMedia.style.background = ''; Object.assign(bgImg.style, { display: 'block', objectFit: cfg.bgFit === 'contain' ? 'contain' : 'cover', objectPosition: pos });
          bgImg.onload = () => onLoad(bgImg);
          bgImg.onerror = async () => {
            if (req !== bgImgSeq) return;
            if (src.startsWith('blob:') && localBgBlob) {
              try { const du = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = () => rej(r.error); r.readAsDataURL(localBgBlob!); }); if (req === bgImgSeq && du) { localBgUrl = du; bgImg.src = du; return; } } catch {}
            }
            bgLoadError = '图片加载失败（可能链接无效或被防盗链/CSP 拦截），建议改用本地上传'; hooks.onBgStateChange?.();
          };
          if (bgImg.getAttribute('src') !== src) bgImg.src = src;
        }
      }
    }
    if (scanDom && document.body) engine.markBgContainers(true);
    applyMessageStyle();
  };

  const syncWebFonts = () => {
    if (!document.head) return;
    const urls = new Set<string>();
    // 自定义字体 URL 属于外部 CSS：必须受总开关与安全模式约束；内置字体预设只受总开关约束。
    if (cfg.loadWebFont) {
      for (const u of [FONT_PRESETS.find((p) => p.id === cfg.fontPreset)?.url, MONO_PRESETS.find((p) => p.id === cfg.monoPreset)?.url]) if (u) urls.add(u);
      if (!isSafeMode()) {
        for (const raw of String(cfg.customFontUrl || '').split(/[\n,]+/)) { const u = raw.trim(); if (/^https?:\/\/\S+$/i.test(u)) urls.add(u); }
      }
    }
    const ex = new Map([...document.head.querySelectorAll<HTMLLinkElement>('link[data-mcb-font-link]')].map((el) => [el.dataset.mcbFontLink!, el]));
    for (const [u, el] of ex) if (!urls.has(u)) el.remove();
    for (const u of urls) if (!ex.has(u)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = u; l.dataset.mcbFontLink = u; document.head.appendChild(l); }
  };

  const applyRootTokens = () => {
    const doc = document.documentElement, bf = resolveBodyFont(cfg), mf = resolveMonoFont(cfg);
    const sz = Number(cfg.fontSize) >= 13, lh = Number(cfg.lineHeight) >= 1.4, ls = Number(cfg.letterSpacing) > 0;
    setClasses(doc, { 'mcb-bubbles': !!cfg.bubbles, 'mcb-polish': !!cfg.polish, 'mcb-font-body-on': !!bf, 'mcb-font-mono-on': !!mf, 'mcb-font-scope-chat': cfg.fontScope !== 'global', 'mcb-font-scope-global': cfg.fontScope === 'global', 'mcb-font-size-on': sz, 'mcb-line-height-on': lh, 'mcb-letter-spacing-on': ls });
    setVars(doc, { '--mcb-width': `${cfg.width}px`, '--mcb-font-body': bf, '--mcb-font-mono': mf, '--mcb-font-size': sz ? `${cfg.fontSize}px` : '', '--mcb-line-height': lh ? String(cfg.lineHeight) : '', '--mcb-letter-spacing': ls ? `${cfg.letterSpacing}em` : '' });
    applyPhycatThemeVars(cfg, doc); applyBackground(false); applyMessageStyle();
    safe('customCss', () => applyCustomCss(cfg));
  };

  const getChat = (): ChatSnapshot => { const { scroll, questions } = engine.getChat(); return { scroll, questions }; };
  const runPass = (o: { widen?: boolean; bg?: 'full' | 'fast'; rows?: Iterable<HTMLElement> | 'all'; ui?: boolean; feat?: boolean }) => {
    if (!document.body) return;
    if (o.widen) safe('widen', () => engine.discoverAndWiden());
    if (o.bg && (o.bg === 'full' || cfg.bgMode !== 'off')) safe('bg', () => engine.markBgContainers(o.bg === 'full'));
    if (o.rows) {
      const r = o.rows === 'all' ? undefined : o.rows;
      safe('actions', () => engine.markActionBars(r));
      safe('surfaces', () => engine.markMessageSurfaces(r));
      safe('phycat', () => enhancePhycat(cfg, r));
    }
    if (o.ui) { safe('loading', () => engine.markLoadingBubbles()); safe('floating', () => engine.markFloatingChatControls()); }
    if (o.feat) safe('features', () => hooks.onRefresh?.(getChat));
  };

  const applyAppearance = () => { try { hooks.onAppearance?.(); } catch {} applyRootTokens(); safe('webFonts', syncWebFonts); runPass({ bg: 'full', rows: 'all', ui: true }); };

  const detectDark = (): boolean => {
    const doc = document.documentElement, attr = (doc.dataset.theme || document.body?.dataset?.theme || '').toLowerCase();
    if (doc.classList.contains('dark') || attr === 'dark') return (cachedNativeDark = true);
    if (doc.classList.contains('light') || attr === 'light') return (cachedNativeDark = false);
    const probe = document.body && (!doc.classList.contains('mcb-bg-on') ? document.body : document.querySelector('aside:not([data-mcb-bg-side]),nav:not([data-mcb-bg-side])'));
    if (probe) { const lum = colorLuminance(getComputedStyle(probe).backgroundColor); if (Number.isFinite(lum)) return (cachedNativeDark = lum < 0.42); }
    return cachedNativeDark ?? (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)').matches : false);
  };

  const syncTheme = (initial = false) => {
    if (syncingTheme) return;
    syncingTheme = true;
    try {
      const doc = document.documentElement, dark = detectDark(), prev = doc.classList.contains('mcb-dark');
      if (hints.dark !== dark) { hints.dark = dark; saveRuntimeHints({ dark }); }
      document.getElementById('mcb-root')?.classList.toggle('mcb-dark', dark);
      const wiped = !initial && ((cfg.bgMode !== 'off' && !doc.classList.contains('mcb-bg-on')) || (cfg.bubbles && !doc.classList.contains('mcb-bubbles')) || (cfg.polish && !doc.classList.contains('mcb-polish')) || (cfg.phycat && !doc.classList.contains('mcb-phycat')));
      if (wiped) { doc.classList.toggle('mcb-dark', dark); hooks.onThemeToneChange?.(dark); applyAppearance(); return; }
      if (initial || prev !== dark) {
        doc.classList.toggle('mcb-dark', dark); hooks.onThemeToneChange?.(dark);
        applyPhycatThemeVars(cfg, doc);
        if (cfg.bgMode !== 'off') bgScrim.style.backgroundColor = resolveScrimColor(cfg, dark);
        applyMessageStyle();
      }
    } finally { syncingTheme = false; }
  };

  const refreshNow = () => { safe('mount', ensureMounted); safe('theme', () => syncTheme(false)); runPass({ widen: true, bg: 'full', rows: 'all', ui: true, feat: true }); };

  let rafId = 0, pFull = false, pBg = false, pUi = false, pFeat = false, lastHref = location.href;
  const schedule = () => {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (pFull) { pFull = pBg = pUi = pFeat = false; refreshNow(); return; }
      const bg = pBg && cfg.bgMode !== 'off' ? 'full' : undefined, ui = pUi, feat = pFeat;
      pBg = pUi = pFeat = false;
      runPass({ bg, ui, feat });
    });
  };
  const onRoute = () => {
    lastHref = location.href; safe('mount', ensureMounted);
    const pendingRows = [...document.querySelectorAll<HTMLElement>('[data-message-item],[data-message-role]')].filter((r) => !r.hasAttribute('data-mcb-msg-surface') && !r.querySelector('[data-mcb-msg-surface]'));
    runPass({ widen: true, bg: 'fast', rows: pendingRows.length ? pendingRows : undefined });
    pBg = pUi = pFeat = true; schedule();
  };

  const domObs = new MutationObserver((ms) => {
    if (location.href !== lastHref) { onRoute(); return; }
    if (!document.body) return;
    const dirtyRows = new Set<HTMLElement>(); let layout = false, ui = false;
    for (const m of ms) {
      const t = m.target instanceof Element ? m.target : m.target.parentElement;
      if (!t || t.closest('#mcb-root,#mcb-bg-layer,#mcb-native-embed,[data-mcb-gen]')) continue;
      if (m.type === 'characterData') {
        const val = m.target.nodeValue || '';
        const row = t.closest<HTMLElement>('[data-message-item],[data-message-role]');
        if (row && (val.includes('==') || val.includes('[!') || !row.querySelector('[data-mcb-msg-surface]'))) dirtyRows.add(row);
        continue;
      }
      if (m.addedNodes.length) {
        let own = true;
        for (const n of m.addedNodes) {
          if (!(n instanceof HTMLElement)) { own = false; continue; }
          if (n.dataset.mcbGen === '1' || n.classList.contains('mcb-callout-title') || n.dataset.mcbCalloutSrc === '1' || n.dataset.mcbMarkDelim === '1') continue;
          own = false;
          if (n.matches('[data-message-item],[data-message-role]')) dirtyRows.add(n);
          else if (n.querySelector('[data-message-item],[data-message-role]')) { layout = true; n.querySelectorAll<HTMLElement>('[data-message-item],[data-message-role]').forEach((r) => dirtyRows.add(r)); }
          else if (n.matches('#hatch-chat-scroll,[role="log"],[data-hatch-chat-content],[data-hatch-chat-scroll-affordance]') || (n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE' && !t.closest('[data-message-item]'))) layout = true;
          if (n.matches('button,[role="button"],a,[role="status"],[aria-busy="true"],[data-typing],[data-loading],[data-streaming]') || n.querySelector('button,[role="button"],a,[role="status"],[aria-busy="true"],[data-typing],[data-loading],[data-streaming]')) ui = true;
        }
        if (own) continue;
      }
      const row = t.closest<HTMLElement>('[data-message-item],[data-message-role]');
      if (row) dirtyRows.add(row); else if (t.closest('[role="log"]')) ui = true;
    }
    if (layout) { safe('mount', ensureMounted); pBg = pFeat = true; }
    if (dirtyRows.size) { pFeat = true; ui = true; }
    if (ui) pUi = true;
    runPass({ widen: layout, bg: layout ? 'fast' : undefined, rows: dirtyRows.size ? dirtyRows : undefined });
    if (pBg || pUi || pFeat) schedule();
  });
  const themeObs = new MutationObserver(() => safe('theme', () => syncTheme(false)));

  // Synchronous document-start boot (0ms before first paint)
  safe('themeInit', () => syncTheme(true)); safe('rootTokens', applyRootTokens); safe('webFonts', syncWebFonts);
  if (cfg.bgHasLocal) {
    loadLocalBgRecord().then((rec) => {
      if (rec?.blob) {
        setLocalBgBlob(rec.blob);
        if (!cfg.bgLocalMeta && rec.name) cfg.bgLocalMeta = `${rec.name} · ${formatBytes(rec.size || rec.blob.size)}`;
        safe('bg', () => applyBackground(true)); hooks.onBgStateChange?.();
      } else { cfg.bgHasLocal = false; cfg.bgLocalMeta = ''; saveConfig(cfg); hooks.onBgStateChange?.(); }
    }).catch(() => {});
  }

  domObs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
  matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => safe('theme', () => syncTheme(false)), { signal });
  hookHistory(window);
  try { const uw = (globalThis as { unsafeWindow?: Window }).unsafeWindow; if (uw && uw !== window) hookHistory(uw); } catch {}
  for (const ev of [ROUTE_EVENT, 'popstate', 'hashchange', 'urlchange']) window.addEventListener(ev, onRoute, { signal });
  window.addEventListener('resize', () => { pFull = true; schedule(); }, { signal, passive: true });
  document.addEventListener('scroll', (e) => {
    const sc = document.getElementById('hatch-chat-scroll') || document.querySelector('[role="log"]');
    if (e.target === document || e.target === window || (sc && e.target instanceof Element && (e.target === sc || sc.contains(e.target) || e.target.contains(sc)))) { pUi = true; schedule(); }
  }, { capture: true, passive: true, signal });
  let lastHover = 0;
  document.addEventListener('mouseover', (e) => {
    if (!cfg.bubbles) return;
    const row = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-message-item]') : null;
    if (!row || row.dataset.mcbActionDone === '1' || Date.now() - lastHover < 120) return;
    lastHover = Date.now(); requestAnimationFrame(() => engine.markActionBars([row]));
  }, { passive: true, signal });
  if (document.body) { ensureMounted(); refreshNow(); } else document.addEventListener('DOMContentLoaded', () => { ensureMounted(); refreshNow(); }, { once: true, signal });

  const getDiagnostics = (): Record<string, unknown> => {
    const { scroll, questions, via } = engine.getChat(), log = findMessageLog();
    return {
      version: APP_VERSION, url: location.href, viewport: { w: innerWidth, h: innerHeight }, cfg: { ...cfg },
      mounted: { style: style.isConnected, bgLayer: bgLayer.isConnected }, lastErrors: [...lastErrors],
      resolvedFonts: { body: resolveBodyFont(cfg) || '(default)', mono: resolveMonoFont(cfg) || '(default)' },
      background: { mode: cfg.bgMode, scope: cfg.bgScope, activeOverlay: `${getActiveOverlay(cfg)}% (${cfg.bgOverlayTone})`, paneRect: findChatPane(scroll).rect, loadError: bgLoadError || undefined },
      surfaces: { assistant: document.querySelectorAll('[data-mcb-msg-surface="assistant"]').length, user: document.querySelectorAll('[data-mcb-msg-surface="user"]').length },
      phycat: { enabled: cfg.phycat, theme: cfg.phycatTheme, callouts: document.querySelectorAll('blockquote.mcb-callout').length, marks: document.querySelectorAll('.mcb-phycat-mark').length },
      composer: !!findComposer(), scrollContainer: !!scroll, userMessages: { count: questions.length, via }, messageRowCount: log ? log.children.length : 0,
    };
  };
  (window as unknown as Record<string, unknown>).__MUSE_BEAUTIFY_DEBUG__ = getDiagnostics;
  try { const uw = (globalThis as unknown as { unsafeWindow?: Record<string, unknown> }).unsafeWindow; if (uw) uw.__MUSE_BEAUTIFY_DEBUG__ = getDiagnostics; } catch {}

  return {
    applyAppearance, refreshNow, getChat, getDiagnostics,
    cycleWidth: () => { cfg.width = WIDTH_PRESETS.find((w) => w > cfg.width + 10) ?? WIDTH_PRESETS[0]; saveConfig(cfg); applyAppearance(); },
    getLocalBgUrl: () => localBgUrl, getBgLoadError: () => bgLoadError, getSampledBgRgb: () => sampledBgRgb,
    async uploadLocalBg(file) {
      if (!/^image\//i.test(file.type)) { bgLoadError = '请选择图片文件（PNG / JPG / WebP / GIF）'; return { ok: false, error: bgLoadError }; }
      try {
        const processed = await prepareImageBlob(file);
        try { await saveLocalBgRecord({ blob: processed, name: file.name, size: processed.size }); cfg.bgLocalMeta = `${file.name} · ${formatBytes(processed.size)}`; }
        catch { cfg.bgLocalMeta = `${file.name}（仅本次会话）`; }
        setLocalBgBlob(processed); cfg.bgMode = 'image'; cfg.bgHasLocal = true; bgLoadError = ''; saveConfig(cfg); applyAppearance(); return { ok: true };
      } catch { bgLoadError = '图片读取失败，请更换文件重试'; return { ok: false, error: bgLoadError }; }
    },
    async clearLocalBg() { await deleteLocalBgRecord(); setLocalBgBlob(null); cfg.bgHasLocal = false; cfg.bgLocalMeta = ''; bgLoadError = ''; saveConfig(cfg); applyAppearance(); },
    dispose() { abort.abort(); domObs.disconnect(); themeObs.disconnect(); if (rafId) cancelAnimationFrame(rafId); engine.dispose(); removeCustomCss(); },
  };
}

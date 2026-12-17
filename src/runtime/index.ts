import { mountStyle, OWN, ROW, setVars, watchScrollAnchor, watchViewport } from '../core/dom';
import { version as APP_VERSION } from '../../package.json';
import { configDiagnostics, WIDTH_PRESETS } from '../config/defaults';
import { resolveEffectiveTone } from '../config/theme-bundles';
import { FONT_PRESETS, MONO_PRESETS } from '../config/presets';
import { deleteLocalBgRecord, loadConfig, loadLocalBgRecord, loadRuntimeHints, saveConfig, saveLocalBgRecord, saveRuntimeHints, watchConfigSync } from '../core/storage';
import { clamp, colorLuminance, formatBytes, type RgbTuple } from '../core/utils';
import type { ChatSnapshot, MuseConfig } from '../types/config';
import { applyCustomCss, CUSTOM_CSS_STYLE_ID, isSafeMode, removeCustomCss } from './custom-css';
import { DomEngine, chatScope, findChatPane, findComposer, findMessageLog, findScrollContainer } from './dom-engine';
import { OWN_GEN, prescreenRow } from './dom-find';
import { phyScope, applyPhycatThemeVars, enhancePhycat } from './phycat';
import { runtimeCss } from '../styles';
import { getActiveOverlay, resolveAccentTokens, resolveBgView, resolveBodyFont, resolveMessageStyleTokens, resolveMonoFont, resolvePanelVars, resolveScrimColor, resolveTimelineVars, type SampledBg } from './tokens';

export interface RuntimeHooks {
  config?: MuseConfig; onRefresh?: (getChat: () => ChatSnapshot) => void;
  onAppearance?: () => void; onThemeToneChange?: (dark: boolean) => void; onBgStateChange?: () => void; onConfigSync?: () => void;
}
export interface RuntimeHandle {
  applyAppearance: () => void; applyTokens: (key?: string) => void; settleTokens: () => void; refreshNow: () => void; cycleWidth: () => void; getChat: () => ChatSnapshot;
  getDiagnostics: () => Record<string, unknown>; getLocalBgUrl: () => string; getBgLoadError: () => string;
  getSampledBgRgb: () => RgbTuple | null; uploadLocalBg: (file: File) => Promise<{ ok: boolean; error?: string }>;
  clearLocalBg: () => Promise<void>; dispose: () => void;
}

const HISTORY_HOOKED = Symbol.for('muse-enhance:history-hooked');
export const MAX_LOCAL_BG_BYTES = 12 * 1024 * 1024;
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
    const encode = (type: string) => new Promise<Blob | null>(r => c.toBlob(r, type, 0.88));
    const out = await encode('image/webp') || await encode('image/jpeg');
    return out && out.size < file.size ? out : file;
  } catch { return file; }
}

const setClasses = (el: Element, m: Record<string, boolean>) => { for (const [k, v] of Object.entries(m)) el.classList.toggle(k, v); };
export function bootRuntime(hooks: RuntimeHooks = {}): RuntimeHandle {
  const doc = document.documentElement;
  const cfg = hooks.config ?? loadConfig(), hints = loadRuntimeHints(), engine = new DomEngine(() => cfg);
  const abort = new AbortController(), { signal } = abort, lastErrors: string[] = [];
  const syncViewport = () => {
    const vv = window.visualViewport, h = vv?.height || innerHeight;
    const gap = Math.max(0, innerHeight - (vv?.offsetTop || 0) - h);
    setVars(doc, { vvHeight: `${h}px`, vvBottom: `${gap}px` });
  };
  syncViewport();
  watchViewport(syncViewport, signal);
  const seenErrors = new Set<string>();
  const safe = <T>(label: string, fn: () => T): T | undefined => {
    try { return fn(); } catch (err) {
      const msg = `${label}: ${err instanceof Error ? err.message : String(err)}`;
      if (!seenErrors.has(msg)) { // same label+message reported once; a host redesign must not flood the console
        seenErrors.add(msg); lastErrors.push(msg);
        if (lastErrors.length > 20) lastErrors.shift();
        console.error('[Muse 美化]', label, err);
      }
      return undefined;
    }
  };

  for (const id of ['mcb-style', 'mcb-bg-layer']) document.getElementById(id)?.remove();
  const style = mountStyle('mcb-style', runtimeCss);
  safe('customCss', () => applyCustomCss(cfg));

  const bgLayer = document.createElement('div');
  bgLayer.id = 'mcb-bg-layer'; bgLayer.setAttribute('aria-hidden', 'true');
  bgLayer.innerHTML = '<div id="mcb-bg-media"><img id="mcb-bg-img" alt="" decoding="async"></div><div id="mcb-bg-scrim"></div>';
  const bgMedia = bgLayer.querySelector<HTMLElement>('#mcb-bg-media')!, bgImg = bgLayer.querySelector<HTMLImageElement>('#mcb-bg-img')!, bgScrim = bgLayer.querySelector<HTMLElement>('#mcb-bg-scrim')!;

  let localBgUrl = '', localBgBlob: Blob | null = null, bgLoadError = '', bgImgSeq = 0;
  let sampledBg: SampledBg | null = hints.ambientRgb ? { mean: hints.ambientRgb, lo: hints.ambientLo ?? hints.ambientRgb, hi: hints.ambientHi ?? hints.ambientRgb } : null, cachedNativeDark: boolean | null = hints.dark ?? null, syncingTheme = false;

  const setLocalBgBlob = (blob: Blob | null) => {
    if (localBgUrl.startsWith('blob:')) try { URL.revokeObjectURL(localBgUrl); } catch {}
    localBgBlob = blob; localBgUrl = blob ? URL.createObjectURL(blob) : '';
  };

  const sampleImageRgb = (img: HTMLImageElement): boolean => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 12;
      const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return false;
      ctx.drawImage(img, 0, 0, 12, 12);
      const d = ctx.getImageData(0, 0, 12, 12).data, px: [number, number, number][] = [];
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 40) px.push([d[i], d[i + 1], d[i + 2]]);
      if (px.length) {
        const mean = [0, 1, 2].map((k) => Math.round(px.reduce((a, c) => a + c[k], 0) / px.length)) as [number, number, number];
        const byLum = [...px].sort((a, b) => (0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]) - (0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2]));
        const q = (f: number) => byLum[Math.min(byLum.length - 1, Math.floor(f * byLum.length))];
        sampledBg = { mean, lo: q(0.1), hi: q(0.9) }; // p10/p90 luminance bounds, not just the mean
        saveRuntimeHints({ ambientRgb: [...mean], ambientLo: [...sampledBg.lo], ambientHi: [...sampledBg.hi] }); return true;
      }
    } catch {}
    return false;
  };

  const ensureMounted = () => {
    const head = document.head || doc, put = (el: Element | null) => { if (el && el.parentElement !== head) head.appendChild(el); };
    put(style);
    const customStyle = document.getElementById(CUSTOM_CSS_STYLE_ID);
    if (!customStyle) safe('customCss', () => applyCustomCss(cfg)); else put(customStyle);
    if (cfg.bgMode === 'off') { if (bgLayer.isConnected) bgLayer.remove(); doc.classList.remove('mcb-bg-mounted'); }
    else if (document.body) { if (!bgLayer.isConnected) document.body.appendChild(bgLayer); doc.classList.add('mcb-bg-mounted'); }
  };

  let expectAiOn = false, expectUserOn = false;
  const applyMessageStyle = () => {
    const t = resolveMessageStyleTokens(cfg, doc.classList.contains('mcb-dark'), sampledBg);
    expectAiOn = t.aiOn; expectUserOn = t.userOn;
    const glassOn = t.syncComposer || (cfg.bgMode !== 'off' && !!cfg.bgGlass);
    setClasses(doc, {
      'mcb-msg-ai-on': t.aiOn, 'mcb-msg-ai-transparent': t.aiTransparent, 'mcb-msg-ai-fg': t.aiOn && !!t.aiFg,
      'mcb-msg-user-on': t.userOn, 'mcb-msg-user-fg': t.userOn && !!t.userFg, 'mcb-msg-sync-composer': t.syncComposer,
      'mcb-glass-ui': glassOn, 'mcb-comp-fg': glassOn && !!t.compFg, 'mcb-side-fg': cfg.bgMode !== 'off' && cfg.bgScope === 'global' && !!t.sideFg, 'mcb-header-fg': glassOn && !!t.headerFg,
    });
    const { radiusPx, backdropVal, touchBackdrop, ...surfaces } = t;
    setVars(doc, { msgRadius: `${radiusPx}px`, msgBackdrop: backdropVal, msgBackdropTouch: touchBackdrop, ...surfaces });
  };

  const applyBackground = (scanDom = true) => {
    ensureMounted();
    const dark = doc.classList.contains('mcb-dark');
    const view = resolveBgView(cfg, dark, sampledBg?.mean ?? null, localBgUrl), active = view.active;
    setClasses(doc, { 'mcb-bg-on': active, 'mcb-bg-scope-chat': active && cfg.bgScope !== 'global', 'mcb-bg-scope-global': active && cfg.bgScope === 'global', 'mcb-bg-glass': active && !!cfg.bgGlass });
    if (!active) {
      doc.style.removeProperty('--mcb-bg-paint'); Object.assign(bgMedia.style, { background: '', filter: '' }); bgMedia.classList.remove('mcb-bg-blurred');
      bgImg.style.display = 'none'; bgImg.removeAttribute('src'); bgScrim.style.backgroundColor = 'transparent';
      bgLoadError = ''; sampledBg = null; engine.clearBgMarkers(); applyMessageStyle(); return;
    }
    doc.style.setProperty('--mcb-bg-paint', view.paint);
    if (cfg.bgScope === 'global') setVars(doc, { bgLeft: '0px', bgWidth: '100vw' });
    else if (!doc.style.getPropertyValue('--mcb-bg-width') && hints.bgWidth) {
      setVars(doc, { bgLeft: `${hints.bgLeft ?? 0}px`, bgWidth: `${hints.bgWidth}px` });
    }
    const blur = clamp(cfg.bgBlur, 0, 24);
    bgMedia.style.filter = blur > 0 ? `blur(${blur}px)` : ''; bgMedia.classList.toggle('mcb-bg-blurred', blur > 0);
    bgScrim.style.backgroundColor = resolveScrimColor(cfg, dark);
    Object.assign(bgMedia.style, {
      background: view.mediaBackground,
      backgroundSize: cfg.bgMode === 'preset' ? 'cover' : cfg.bgMode === 'image' && cfg.bgFit === 'tile' ? 'auto' : '',
      backgroundRepeat: cfg.bgMode === 'preset' ? 'no-repeat' : cfg.bgMode === 'image' && cfg.bgFit === 'tile' ? 'repeat' : '',
    });
    Object.assign(bgImg.style, { display: view.imgDisplay, objectFit: view.objectFit, objectPosition: view.objectPosition });
    bgLoadError = '';
    if (view.src) {
      const src = view.src, req = ++bgImgSeq, img = cfg.bgFit === 'tile' ? new Image() : bgImg;
      img.onload = () => {
        if (req !== bgImgSeq) return;
        bgLoadError = ''; if (sampleImageRgb(img)) applyMessageStyle(); hooks.onBgStateChange?.();
      };
      img.onerror = async () => {
        if (req !== bgImgSeq) return;
        if (img === bgImg && src.startsWith('blob:') && localBgBlob) {
          try {
            const data = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(reader.error); reader.readAsDataURL(localBgBlob!);
            });
            if (req !== bgImgSeq) return;
            if (data) { img.src = localBgUrl = data; return; }
          } catch {}
        }
        bgLoadError = '图片加载失败，请检查链接或上传本地图'; hooks.onBgStateChange?.();
      };
      if (img.getAttribute('src') !== src) img.src = src;
    }
    if (scanDom && document.body) engine.markBgContainers(true);
    applyMessageStyle();
  };

  const syncWebFonts = () => {
    if (!document.head) return;
    const urls = new Set<string>();
    if (cfg.loadWebFont) {
      for (const p of [FONT_PRESETS.find((p) => p.id === cfg.fontPreset), MONO_PRESETS.find((p) => p.id === cfg.monoPreset)])
        for (const u of (p?.url ?? '').split(/\s+/)) if (u) urls.add(u);
      if (!__MCB_STORE_SUBSET__ && !isSafeMode()) {
        for (const raw of String(cfg.customFontUrl || '').split(/[\n,]+/)) { const u = raw.trim(); if (/^https:\/\/\S+$/i.test(u)) urls.add(u); }
      }
    }
    const ex = new Map([...document.head.querySelectorAll<HTMLLinkElement>('link[data-mcb-font-link]')].map((el) => [el.dataset.mcbFontLink!, el]));
    for (const [u, el] of ex) if (!urls.has(u)) el.remove();
    for (const u of urls) { const l = ex.get(u) ?? document.createElement('link'); l.rel = 'stylesheet'; l.referrerPolicy = 'no-referrer'; l.onerror = () => doc.classList.add('mcb-font-load-error'); if (!ex.has(u)) { l.href = u; l.dataset.mcbFontLink = u; document.head.appendChild(l); } }
  };

  // Accent follows the same tone signal as the Phycat variables, so light/dark and theme switches stay in step.
  const applyAccent = () => setVars(doc, resolveAccentTokens(cfg, doc.classList.contains('mcb-dark')), '--');

  const applyRootTokens = (light = false) => {
    const bf = resolveBodyFont(cfg), mf = resolveMonoFont(cfg);
    const sz = Number(cfg.fontSize) >= 13, fw = !!bf || Number(cfg.fontWeight) !== 400, lh = Number(cfg.lineHeight) >= 1.4, ls = Number(cfg.letterSpacing) > 0;
    const mdW = !!cfg.mdPreview && Number(cfg.mdPreviewWidth) >= 680;
    const sug = !!cfg.chatSuggestions;
    setClasses(doc, {
      'mcb-bubbles': !!cfg.bubbles, 'mcb-panel-on': !!cfg.panelEnabled, 'mcb-row-on': !!cfg.rowActive, 'mcb-row-tint': !!cfg.rowActive && cfg.rowActiveStyle !== 'ring', 'mcb-row-ring': !!cfg.rowActive && (cfg.rowActiveStyle === 'both' || cfg.rowActiveStyle === 'ring'), 'mcb-row-bar': !!cfg.rowActive && cfg.rowActiveStyle === 'bar', 'mcb-polish': !!cfg.polish, 'mcb-md-preview': !!cfg.mdPreview, 'mcb-md-width-on': mdW,
      'mcb-sug-on': sug, 'mcb-sug-pill': sug && cfg.chatSuggestionStyle === 'pill', 'mcb-sug-soft': sug && cfg.chatSuggestionStyle === 'soft',
      'mcb-font-body-on': !!bf, 'mcb-font-mono-on': !!mf, 'mcb-font-scope-chat': cfg.fontScope !== 'global', 'mcb-font-scope-global': cfg.fontScope === 'global',
      'mcb-font-size-on': sz, 'mcb-font-weight-on': fw, 'mcb-line-height-on': lh, 'mcb-letter-spacing-on': ls,
    });
    setVars(doc, {
      width: `${cfg.width}px`, mdWidth: mdW ? `${cfg.mdPreviewWidth}px` : '',
      fontBody: bf, fontMono: mf, fontSize: sz ? `${cfg.fontSize}px` : '', fw: fw ? String(cfg.fontWeight) : '', lineHeight: lh ? String(cfg.lineHeight) : '', letterSpacing: ls ? `${cfg.letterSpacing}em` : '', rowOn: `${cfg.rowActiveOpacity}%`, ...resolveTimelineVars(cfg), ...resolvePanelVars(cfg),
    }); if (light) return;
    applyPhycatThemeVars(cfg, doc); applyAccent(); applyBackground(false);
    safe('customCss', () => applyCustomCss(cfg));
  };

  const touchQuery = window.matchMedia?.('(hover: none), (pointer: coarse)');
  const actionRows = new Set<HTMLElement>();
  let bubbles = false, actionFrame = 0, visibility: IntersectionObserver | undefined;
  const queueAction = (row: HTMLElement) => {
    if (!cfg.bubbles || signal.aborted || !row.isConnected) return;
    actionRows.add(row);
    if (!actionFrame) actionFrame = requestAnimationFrame(() => {
      actionFrame = 0; if (cfg.bubbles) safe('touchActions', () => engine.markActionBars([...actionRows])); actionRows.clear();
    });
  };
  const stopActions = () => {
    visibility?.disconnect(); visibility = undefined; cancelAnimationFrame(actionFrame); actionFrame = 0; actionRows.clear();
  };
  const observeVisibleRows = (rows?: Iterable<HTMLElement>) => {
    if (!touchQuery?.matches || typeof IntersectionObserver !== 'function') return;
    if (!visibility) {
      visibility = new IntersectionObserver(entries => {
        if (touchQuery.matches) for (const e of entries) if (e.isIntersecting) queueAction(e.target as HTMLElement);
      }, { rootMargin: '12% 0px', threshold: 0.01 });
      rows = document.querySelectorAll<HTMLElement>(ROW);
    }
    if (rows) for (const row of rows) visibility.observe(row);
  };

  const getChat = (): ChatSnapshot => engine.getChat();
  // Rows known to carry an inner (non-row) surface: plain streaming appends into them cannot change
  // surface/action marking, so the childList prescreen can skip the row without rescanning it.
  const innerSurfaceRows = new WeakSet<HTMLElement>();
  const runPass = (o: { widen?: boolean; bg?: 'full' | 'fast'; gen?: number; rows?: Iterable<HTMLElement> | 'all'; phy?: Iterable<HTMLElement>; sc?: Map<HTMLElement, Set<HTMLElement>>; ui?: boolean | 'scroll'; feat?: boolean }) => {
    if (!document.body) return;
    if (o.widen) safe('widen', () => engine.discoverAndWiden());
    if (o.bg) safe('bg', () => engine.markBgContainers(o.bg === 'full', o.gen));
    if (o.rows) {
      const r = o.rows === 'all' ? undefined : [...o.rows];
      if (cfg.bubbles || bubbles) {
        bubbles = cfg.bubbles;
        safe('actions', () => engine.markActionBars(r));
        safe('surfaces', () => engine.markMessageSurfaces(r));
        if (r) for (const row of r) { if (row.querySelector('[data-mcb-msg-surface]')) innerSurfaceRows.add(row); else innerSurfaceRows.delete(row); }
        if (bubbles) safe('touchRows', () => observeVisibleRows(r)); else stopActions();
      }
      safe('phycat', () => enhancePhycat(cfg, o.phy ?? r, o.sc));
    }
    if (o.ui === true) safe('loading', () => engine.markLoadingBubbles());
    // Scroll frames only re-check already-marked floating controls; candidate rescans happen on
    // layout / route / feature passes (ui === true), never per scroll frame.
    if (o.ui) safe('floating', () => engine.markFloatingChatControls(o.ui === true || !!o.feat || o.rows === 'all'));
    if (o.feat) safe('features', () => hooks.onRefresh?.(getChat));
  };

  // Token-only preview for slider / picker scrubbing: root vars, accent, message style, background
  // paint and webfonts — no DOM marking scans, no plugin refresh. Release settles via applyAppearance.
  const applyTokens = (key?: string) => { const light = !!key && /^(?:width|fontSize|fontWeight|lineHeight|letterSpacing|mdPreviewWidth|rowActiveOpacity|timeline(?:Opacity|Blur|Saturate|Radius|Color2?)|panel(?:Opacity|Blur|Saturate|Radius|Color2?))$/.test(key); applyRootTokens(light); if (!light) safe('webFonts', syncWebFonts); };
  let applying = false;
  const applyAppearance = () => { if (applying) return; applying = true; try { safe('theme', () => syncTheme(false)); try { hooks.onAppearance?.(); } catch {} applyTokens(); runPass({ bg: 'full', rows: 'all', ui: true }); } finally { applying = false; } };
  // Slider/picker release settle: scrubbing already applied every token live, so settling only
  // re-syncs theme/plugins and the floating/loading UI pass — no O(rows) surface/action/phycat
  // rescan. Resting-state equivalence with applyAppearance is property-tested (perf-v021).
  const settleTokens = () => { if (applying) return; applying = true; try { safe('theme', () => syncTheme(false)); try { hooks.onAppearance?.(); } catch {} applyTokens(); runPass({ ui: true }); } finally { applying = false; } };

  const darkMedia = window.matchMedia?.('(prefers-color-scheme: dark)');
  const detectDark = (): boolean => {
    const attr = (doc.dataset.theme || document.body?.dataset?.theme || '').toLowerCase();
    if (doc.classList.contains('dark') || attr === 'dark') return (cachedNativeDark = true);
    if (doc.classList.contains('light') || attr === 'light') return (cachedNativeDark = false);
    const probe = doc.classList.contains('mcb-bg-on') ? document.querySelector('aside:not([data-mcb-bg-side]),nav:not([data-mcb-bg-side])') : document.body;
    if (probe) { const lum = colorLuminance(getComputedStyle(probe).backgroundColor); if (Number.isFinite(lum)) return (cachedNativeDark = lum < 0.42); }
    return cachedNativeDark ?? !!darkMedia?.matches;
  };

  const syncTheme = (initial = false) => {
    if (syncingTheme) return;
    syncingTheme = true;
    try {
      const nativeDark = detectDark(), prev = doc.classList.contains('mcb-dark');
      if (hints.dark !== nativeDark) { hints.dark = nativeDark; saveRuntimeHints({ dark: nativeDark }); }
      // mcb-dark is the EFFECTIVE tone: 始终浅/深 overrides the host for Phycat, accent,
      // settings panel, Timeline and code auto theme; auto/native keeps host behavior.
      const dark = resolveEffectiveTone(cfg.themeMode, nativeDark) === 'dark';
      document.getElementById('mcb-root')?.classList.toggle('mcb-dark', dark);
      const need: [boolean, string][] = [[cfg.bgMode !== 'off', 'bg-on'], [expectAiOn, 'msg-ai-on'], [expectUserOn, 'msg-user-on'], [cfg.bubbles, 'bubbles'], [cfg.polish, 'polish'], [cfg.phycat, 'phycat']];
      const wiped = !initial && (!style.isConnected || !document.getElementById('mcb-phy-vars') || !doc.style.getPropertyValue('--mcb-width') || need.some(([on, k]) => on && !doc.classList.contains(`mcb-${k}`)));
      if (initial || wiped || prev !== dark) {
        doc.classList.toggle('mcb-dark', dark); hooks.onThemeToneChange?.(dark);
        if (wiped) return applyAppearance();
        if (initial) return; // applyRootTokens runs synchronously just after themeInit.
        applyPhycatThemeVars(cfg, doc); applyAccent();
        if (cfg.bgMode !== 'off') bgScrim.style.backgroundColor = resolveScrimColor(cfg, dark);
        applyMessageStyle();
      }
    } finally { syncingTheme = false; }
  };

  const pendingRows = new Set<HTMLElement>();
  const needsSurface = (r: Element) => cfg.bubbles && !r.querySelector('[data-mcb-msg-surface]') && (!r.hasAttribute('data-mcb-msg-surface') || !!r.querySelector('.hatch-chat-groupable-bubble'));
  const queuePending = (rows: Iterable<HTMLElement>) => { for (const r of rows) if (r.isConnected && needsSurface(r)) pendingRows.add(r); };
  const refreshNow = () => { pendingRows.clear(); safe('mount', ensureMounted); refreshTheme(); runPass({ widen: true, bg: 'full', rows: 'all', ui: true, feat: true }); };

  let rafId = 0, pFull = false, pBg = false, pUi = false, pFeat = false, lastHref = location.href, domGen = 0;
  const schedule = () => {
    if (rafId) return;
    const gen = domGen; // a fast bg pass at this generation lets the full pass add only the raycast
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (pFull) { pFull = pBg = pUi = pFeat = false; refreshNow(); return; }
      const bg = pBg ? 'full' : undefined, ui = pUi || 'scroll', feat = pFeat;
      const retry = [...pendingRows].filter(r => r.isConnected);
      pendingRows.clear();
      pBg = pUi = pFeat = false;
      runPass({ bg, gen, ui, feat, rows: retry.length ? retry : undefined });
    });
  };
  const onRoute = () => {
    lastHref = location.href; domGen++; anchorGuard.reset(); stopActions(); pendingRows.clear(); engine.invalidateQuestions(); safe('mount', ensureMounted);
    const routeRows = [...document.querySelectorAll<HTMLElement>(ROW)].filter(needsSurface);
    runPass({ widen: true, bg: 'fast', gen: domGen, rows: routeRows.length ? routeRows : undefined });
    queuePending(routeRows);
    pBg = pUi = pFeat = true; schedule();
  };

  const onlyOwn = (nodes: NodeList) => !!nodes.length && [...nodes].every(n => n instanceof Element && n.matches(OWN_GEN));
  const hasInnerSurface = (row: HTMLElement) => {
    if (innerSurfaceRows.has(row)) return true;
    const found = !!row.querySelector('[data-mcb-msg-surface]');
    if (found) innerSurfaceRows.add(row);
    return found;
  };
  const domObs = new MutationObserver(ms => {
    if (location.href !== lastHref) return onRoute();
    if (!document.body) return;
    domGen++;
    const dirtyRows = new Set<HTMLElement>(), phyRows = new Set<HTMLElement>(), full = new Set<HTMLElement>(), sc = new Map<HTMLElement, Set<HTMLElement>>();
    let layout = false;
    for (const m of ms) {
      const t = m.target instanceof Element ? m.target : m.target.parentElement;
      // Own nodes skipped, except streamed text in an enhanced Callout's hidden source (repair pass).
      if (!t || (t.closest(`${OWN},[data-mcb-gen]`) && !t.closest('.mcb-callout [data-mcb-callout-src]'))) continue;
      const row = t.closest<HTMLElement>(ROW);
      if (row) {
        if (m.type === 'attributes') { dirtyRows.add(row); phyRows.add(row); full.add(row); pFeat = true; continue; }
        if (onlyOwn(m.addedNodes) && !m.removedNodes.length) continue;
        if (!t.closest('[data-message-role="assistant"]')) pFeat = true;
        const hit = prescreenRow(row, t, m, cfg.bubbles, hasInnerSurface);
        if (hit.dirty) dirtyRows.add(row);
        if (hit.phy) { phyRows.add(row); phyScope(sc, full, row, t, m); }
        continue;
      }
      if (t.closest('[data-mcb-md]')) { if (!onlyOwn(m.addedNodes)) pFeat = true; continue; }
      if (m.type === 'childList' && t.closest('[class*="bg-fill-primary"],[role="textbox"]')) pFeat = true;
      for (const n of m.removedNodes) if (n instanceof Element && (n.matches(`${ROW},[data-mcb-md]`) || n.querySelector(`${ROW},[data-mcb-md]`))) pFeat = true;
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement) || n.matches(`[data-mcb-gen],script,style,${OWN}`)) continue;
        if (n.matches(ROW)) { dirtyRows.add(n); phyRows.add(n); full.add(n); pFeat = true; }
        else { layout = true; n.querySelectorAll<HTMLElement>(ROW).forEach(r => { dirtyRows.add(r); phyRows.add(r); full.add(r); }); }
      }
      if (t.closest('[role="log"]')) pUi = true;
    }
    if (layout) { safe('mount', ensureMounted); pBg = pFeat = true; }
    if (dirtyRows.size || layout) pUi = true;
    for (const r of full) sc.delete(r);
    if (dirtyRows.size || layout) runPass({ widen: layout, bg: layout ? 'fast' : undefined, gen: domGen, rows: dirtyRows.size ? dirtyRows : undefined, phy: phyRows, sc });
    if (dirtyRows.size) engine.invalidateQuestions(dirtyRows); queuePending(dirtyRows);
    if (pBg || pUi || pFeat) schedule();
  });
  const refreshTheme = () => safe('theme', () => syncTheme(false));
  // Own writes (CSS vars, mcb-* classes) must not retrigger dark detection: only a host dark/light
  // or data-theme change, an externally cleared style (vars gone), or a wiped mcb-* class probes.
  const themeObs = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.attributeName === 'data-theme') return refreshTheme();
      if (m.attributeName === 'style') { if (!doc.style.getPropertyValue('--mcb-width')) return refreshTheme(); continue; }
      const old = new Set((m.oldValue || '').split(/\s+/));
      if (doc.classList.contains('dark') !== old.has('dark') || doc.classList.contains('light') !== old.has('light')) return refreshTheme();
      if ((cfg.bubbles && !doc.classList.contains('mcb-bubbles')) || (cfg.polish && !doc.classList.contains('mcb-polish'))
        || (cfg.phycat && !doc.classList.contains('mcb-phycat')) || (cfg.bgMode !== 'off' && !doc.classList.contains('mcb-bg-on'))) return refreshTheme();
    }
  });

  // Synchronous document-start boot (0ms before first paint)
  safe('themeInit', () => syncTheme(true)); safe('rootTokens', applyRootTokens); safe('webFonts', syncWebFonts);
  const reloadLocalBg = () => loadLocalBgRecord().then((rec) => {
    if (rec?.blob) {
      setLocalBgBlob(rec.blob);
      if (!cfg.bgLocalMeta && rec.name) cfg.bgLocalMeta = `${rec.name} · ${formatBytes(rec.size || rec.blob.size)}`;
      safe('bg', () => applyBackground(true)); hooks.onBgStateChange?.();
    } else if (cfg.bgHasLocal) { cfg.bgHasLocal = false; cfg.bgLocalMeta = ''; saveConfig(cfg); hooks.onBgStateChange?.(); }
  }).catch(() => {});
  if (cfg.bgHasLocal) reloadLocalBg();
  // Another tab saved: adopt its config wholesale and repaint; never save back (no ping-pong).
  watchConfigSync((next) => {
    Object.assign(cfg, next); applyAppearance(); hooks.onConfigSync?.();
    if (cfg.bgHasLocal && !localBgUrl) reloadLocalBg();
    if (!cfg.bgHasLocal && localBgUrl) { setLocalBgBlob(null); applyAppearance(); }
  }, signal);

  domObs.observe(doc, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-message-role', 'data-message-item'] });
  themeObs.observe(doc, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'], attributeOldValue: true });
  darkMedia?.addEventListener?.('change', refreshTheme, { signal });
  // No diagnostics global on window/unsafeWindow: page scripts must not fingerprint the script
  // or read config through it. Diagnostics stay behind the settings panel copy button (redacted).
  const connect = (win: Window) => hookHistory(win);
  connect(window);
  try { const uw = (globalThis as { unsafeWindow?: Window }).unsafeWindow; if (uw && uw !== window) connect(uw); } catch {}

  const anchorGuard = watchScrollAnchor(findScrollContainer, (sc, down) => engine.syncScrollAnchor(sc, down), signal);
  for (const ev of [ROUTE_EVENT, 'popstate', 'hashchange', 'urlchange']) window.addEventListener(ev, onRoute, { signal });
  window.addEventListener('resize', () => { syncViewport(); pFull = true; schedule(); }, { signal, passive: true });
  let scrollCache: HTMLElement | null = null;
  document.addEventListener('scroll', (e) => {
    if (!scrollCache?.isConnected) scrollCache = findScrollContainer() || chatScope();
    const sc = scrollCache, t = e.target;
    if (t === document || t === window || (sc && t instanceof Element && (sc.contains(t) || t.contains(sc)))) {
      if (t === sc || t === document || t === window) anchorGuard.onScroll(sc);
      schedule();
    }
  }, { capture: true, passive: true, signal });
  let lastHover = 0;
  document.addEventListener('mouseover', (e) => {
    if (!cfg.bubbles) return;
    const row = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-message-item]') : null;
    if (!row || row.dataset.mcbActionDone === '1' || Date.now() - lastHover < 120) return;
    lastHover = Date.now(); queueAction(row);
  }, { passive: true, signal });
  document.addEventListener('pointerdown', (e) => {
    if (!cfg.bubbles || !touchQuery?.matches) return;
    const row = e.target instanceof Element ? e.target.closest<HTMLElement>(ROW) : null;
    if (row) queueAction(row);
  }, { passive: true, signal });
  if (document.body) refreshNow(); else document.addEventListener('DOMContentLoaded', refreshNow, { once: true, signal });

  function getDiagnostics(): Record<string, unknown> {
    const { scroll, questions, via } = engine.getChat(), log = findMessageLog();
    const count = (selector: string) => document.querySelectorAll(selector).length;
    // Redacted for sharing: no query strings (session ids / signatures), no customCss text, URL hosts only.
    const host = (u: string) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.host : x.protocol; } catch { return u ? '(invalid)' : ''; } };
    const { customCss, customFontUrl, bgImageUrl, bgLocalMeta, ...rest } = cfg;
    return {
      version: APP_VERSION, url: `${location.origin}${location.pathname}`, viewport: { w: innerWidth, h: innerHeight },
      cfg: { ...rest, customCss: customCss ? `(${customCss.length} chars)` : '', customFontUrl: customFontUrl.split(/[\n,]+/).map(s => host(s.trim())).filter(Boolean).join(','), bgImageUrl: host(bgImageUrl), bgLocalMeta: bgLocalMeta ? '(local file)' : '' },
      mounted: { style: style.isConnected, bgLayer: bgLayer.isConnected }, lastErrors: [...lastErrors], configDiagnostics: configDiagnostics(),
      resolvedFonts: { body: resolveBodyFont(cfg) || '(default)', mono: resolveMonoFont(cfg) || '(default)' },
      background: { mode: cfg.bgMode, scope: cfg.bgScope, activeOverlay: `${getActiveOverlay(cfg)}% (${cfg.bgOverlayTone})`, paneRect: findChatPane(scroll).rect, loadError: bgLoadError || undefined },
      surfaces: { assistant: count('[data-mcb-msg-surface="assistant"]'), user: count('[data-mcb-msg-surface="user"]') },
      phycat: { enabled: cfg.phycat, theme: cfg.phycatTheme, callouts: count('blockquote.mcb-callout'), marks: count('.mcb-phycat-mark') },
      composer: !!findComposer(), scrollContainer: !!scroll, userMessages: { count: questions.length, via }, messageRowCount: log ? log.children.length : 0,
    };
  }
  return {
    applyAppearance, applyTokens, settleTokens, refreshNow, getChat, getDiagnostics,
    cycleWidth: () => { cfg.width = WIDTH_PRESETS.find((w) => w > cfg.width + 10) ?? WIDTH_PRESETS[0]; saveConfig(cfg); applyAppearance(); },
    getLocalBgUrl: () => localBgUrl, getBgLoadError: () => bgLoadError, getSampledBgRgb: () => sampledBg?.mean ?? null,
    async uploadLocalBg(file) {
      if (!/^image\//i.test(file.type)) { bgLoadError = '请选择图片文件'; return { ok: false, error: bgLoadError }; }
      if (file.size > MAX_LOCAL_BG_BYTES) { bgLoadError = `图片超过 ${MAX_LOCAL_BG_BYTES / 1024 / 1024}MB 上限，请压缩后重试`; return { ok: false, error: bgLoadError }; }
      try {
        const processed = await prepareImageBlob(file);
        try { await saveLocalBgRecord({ blob: processed, name: file.name, size: processed.size }); cfg.bgLocalMeta = `${file.name} · ${formatBytes(processed.size)}`; }
        catch { cfg.bgLocalMeta = `${file.name}（仅本次会话）`; }
        setLocalBgBlob(processed); cfg.bgMode = 'image'; cfg.bgHasLocal = true; bgLoadError = ''; saveConfig(cfg); applyAppearance(); return { ok: true };
      } catch { bgLoadError = '图片读取失败，请重试'; return { ok: false, error: bgLoadError }; }
    },
    async clearLocalBg() { await deleteLocalBgRecord(); setLocalBgBlob(null); cfg.bgHasLocal = false; cfg.bgLocalMeta = ''; bgLoadError = ''; saveConfig(cfg); applyAppearance(); },
    dispose() {
      for (const key of ['--mcb-vv-bottom', '--mcb-vv-height']) doc.style.removeProperty(key);
      abort.abort(); stopActions(); pendingRows.clear(); domObs.disconnect(); themeObs.disconnect(); if (rafId) cancelAnimationFrame(rafId); engine.dispose(); document.getElementById('mcb-phy-vars')?.remove(); removeCustomCss();
      style.remove(); bgLayer.remove(); doc.classList.remove('mcb-dark', 'mcb-bg-mounted');
      document.head?.querySelectorAll('link[data-mcb-font-link]').forEach((l) => { l.remove(); }); },
  };
}

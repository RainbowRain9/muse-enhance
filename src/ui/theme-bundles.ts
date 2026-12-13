import {
  BUILT_IN_THEMES, activeThemeLabel, addCustomTheme, applyBuiltInTheme, applyThemePatch, findActiveTheme,
  getBuiltInTheme, loadCustomThemes, loadThemeBackups, matchesTheme, popThemeBackup, pushThemeBackup,
  removeCustomTheme, resolveEffectiveTone, resolveThemePatch, themeFontFamily, themePaletteMatches,
  themePreview, type CustomTheme, type ThemeBundle, type ThemePatch, type ThemeTone,
} from '../config/theme-bundles';
import type { MuseConfig, ThemeMode } from '../types/config';

const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 5v5m4-5v5"/></svg>';
export interface ThemeBundleControls { controls: HTMLElement; sync: () => void }

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

function paintThumb(thumb: HTMLElement, patch: ThemePatch, fallbackTone: ThemeTone): void {
  const pv = themePreview(patch, fallbackTone);
  thumb.dataset.tone = pv.tone;
  thumb.style.background = pv.background;
  for (const [k, v] of [['--t-accent', pv.accent], ['--t-accent2', pv.accent2], ['--t-ai', pv.bubbleAi], ['--t-user', pv.bubbleUser], ['--t-ink', pv.ink], ['--t-muted', pv.muted]]) thumb.style.setProperty(k, v);
  const type = thumb.querySelector<HTMLElement>('.mcb-theme-thumb-type');
  if (type) { type.style.fontFamily = themeFontFamily(patch); type.style.color = pv.ink; }
  thumb.querySelector<HTMLElement>('.mcb-theme-thumb-ai')?.classList.toggle('is-frameless', pv.aiFrameless);
  const user = thumb.querySelector<HTMLElement>('.mcb-theme-thumb-user');
  if (user) user.style.borderRadius = pv.userRadius >= 20 ? '999px' : `${Math.max(3, Math.round(pv.userRadius / 4.2))}px`;
}

function makeCard(theme: ThemeBundle | CustomTheme, patch: ThemePatch, tone: ThemeTone, custom: boolean, onApply: () => void, onDelete?: (btn: HTMLButtonElement) => void): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mcb-theme-card-wrap';
  wrap.innerHTML = `<button type="button" class="mcb-theme-card" data-theme-id="${theme.id}" data-custom="${custom ? 1 : 0}" aria-pressed="false"><span class="mcb-theme-thumb"><span class="mcb-theme-thumb-type">Aa</span><span class="mcb-theme-thumb-ai"></span><span class="mcb-theme-thumb-user"></span><span class="mcb-theme-thumb-accent"></span></span><span class="mcb-theme-meta"><span class="mcb-theme-name"></span><span class="mcb-theme-desc"></span></span></button>${custom ? `<button type="button" class="mcb-theme-del" title="删除自定义主题">${TRASH}</button>` : ''}`;
  wrap.querySelector('.mcb-theme-name')!.textContent = theme.label;
  wrap.querySelector('.mcb-theme-desc')!.textContent = custom ? '自定义搭配' : (theme as ThemeBundle).description;
  paintThumb(wrap.querySelector<HTMLElement>('.mcb-theme-thumb')!, patch, tone);
  wrap.querySelector('.mcb-theme-card')!.addEventListener('click', onApply);
  const del = wrap.querySelector<HTMLButtonElement>('.mcb-theme-del');
  if (del && onDelete) {
    del.setAttribute('aria-label', `删除自定义主题 ${theme.label}`);
    del.addEventListener('click', (e) => { e.stopPropagation(); onDelete(del); });
  }
  return wrap;
}

export function createThemeBundleControls(cfg: MuseConfig, commit: () => void, getPageDark = () => document.documentElement.classList.contains('mcb-dark')): ThemeBundleControls {
  const controls = document.createElement('div');
  controls.className = 'mcb-theme-bundles';
  controls.innerHTML = `
    <div class="mcb-theme-mode-row">
      <div class="mcb-theme-mode-text"><span class="mcb-theme-mode-label">主题明暗</span><span class="mcb-theme-mode-hint">内置主题均支持浅/深双模自动切换</span></div>
      <div class="mcb-seg" id="mcb-theme-mode-seg" role="group" aria-label="主题明暗模式">
        <button type="button" data-theme-mode="auto">跟随系统</button><button type="button" data-theme-mode="light">始终浅色</button><button type="button" data-theme-mode="dark">始终深色</button>
      </div>
    </div>
    <div class="mcb-theme-grid" id="mcb-theme-grid"></div>
    <div class="mcb-theme-actions">
      <button type="button" class="mcb-btn" id="mcb-theme-save">保存当前搭配为自定义主题</button>
      <button type="button" class="mcb-btn" id="mcb-theme-restore">恢复切换前外观</button>
    </div>
    <div class="mcb-theme-save-form" id="mcb-theme-save-form" hidden>
      <input id="mcb-theme-name" type="text" maxlength="24" placeholder="给这套搭配起个名字" autocomplete="off" spellcheck="false">
      <button type="button" class="mcb-btn mcb-btn-primary" id="mcb-theme-save-ok">保存</button>
      <button type="button" class="mcb-btn" id="mcb-theme-save-cancel">取消</button>
    </div>
    <div class="mcb-theme-status" id="mcb-theme-status" role="status" aria-live="polite"></div>`;

  const q = <T extends Element = HTMLElement>(s: string) => controls.querySelector<T>(s)!;
  const modeBtns = [...controls.querySelectorAll<HTMLButtonElement>('#mcb-theme-mode-seg button')];
  const grid = q('#mcb-theme-grid'), saveBtn = q<HTMLButtonElement>('#mcb-theme-save'), restoreBtn = q<HTMLButtonElement>('#mcb-theme-restore');
  const form = q('#mcb-theme-save-form'), nameInput = q<HTMLInputElement>('#mcb-theme-name'), statusEl = q('#mcb-theme-status');
  let custom = loadCustomThemes(), backups = loadThemeBackups(), statusTimer: ReturnType<typeof setTimeout> | undefined, delTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingDel: { id: string; btn: HTMLButtonElement } | null = null;
  const effTone = (): ThemeTone => resolveEffectiveTone(cfg.themeMode || 'auto', getPageDark());

  const status = (msg: string, err = false) => {
    statusEl.textContent = msg; statusEl.classList.toggle('is-err', err);
    clearTimeout(statusTimer); statusTimer = setTimeout(() => { statusEl.textContent = ''; statusEl.classList.remove('is-err'); }, 5000);
  };
  const resetDel = () => {
    clearTimeout(delTimer);
    if (pendingDel) { pendingDel.btn.dataset.confirm = ''; pendingDel.btn.classList.remove('is-confirm'); pendingDel.btn.title = '删除自定义主题'; }
    pendingDel = null;
  };
  const applyAny = (isBuiltIn: boolean, theme: ThemeBundle | CustomTheme) => {
    const tone = effTone();
    const same = isBuiltIn ? (cfg.activeThemeId === theme.id && matchesTheme(cfg, resolveThemePatch(theme as ThemeBundle, tone))) : (!cfg.activeThemeId && matchesTheme(cfg, (theme as CustomTheme).patch));
    if (same) { status(`「${theme.label}」已是当前搭配`); return; }
    pushThemeBackup(cfg, activeThemeLabel(cfg, custom, tone));
    if (isBuiltIn) applyBuiltInTheme(cfg, theme as ThemeBundle, tone, false);
    else { cfg.activeThemeId = ''; applyThemePatch(cfg, (theme as CustomTheme).patch); }
    commit(); backups = loadThemeBackups(); sync();
    status(isBuiltIn ? `已应用「${theme.label}」（${tone === 'dark' ? '深色' : '浅色'}），切换前外观已备份` : `已应用「${theme.label}」，切换前外观已备份`);
  };
  const onDelete = (t: CustomTheme, btn: HTMLButtonElement) => {
    if (pendingDel?.id === t.id) { resetDel(); removeCustomTheme(t.id); custom = loadCustomThemes(); render(); status(`已删除自定义主题「${t.label}」`); return; }
    resetDel(); pendingDel = { id: t.id, btn }; btn.dataset.confirm = '1'; btn.classList.add('is-confirm'); btn.title = '再次点击确认删除';
    delTimer = setTimeout(resetDel, 2600);
  };

  function render() {
    resetDel();
    const tone = effTone();
    grid.replaceChildren(
      ...BUILT_IN_THEMES.map((t) => makeCard(t, resolveThemePatch(t, tone), tone, false, () => applyAny(true, t))),
      ...custom.map((t) => makeCard(t, t.patch, t.tone, true, () => applyAny(false, t), (btn) => onDelete(t, btn))),
    );
    sync();
  }

  function sync() {
    const tone = effTone();
    if (cfg.activeThemeId) {
      const b = getBuiltInTheme(cfg.activeThemeId);
      if (!b || (!themePaletteMatches(cfg, b.light) && !themePaletteMatches(cfg, b.dark))) cfg.activeThemeId = '';
    }
    modeBtns.forEach((b) => { const on = b.dataset.themeMode === (cfg.themeMode || 'auto'); b.classList.toggle('mcb-seg-on', on); b.setAttribute('aria-pressed', String(on)); });
    const activeId = findActiveTheme(cfg, custom, tone);
    grid.querySelectorAll<HTMLButtonElement>('.mcb-theme-card').forEach((card) => {
      const id = card.dataset.themeId || '', on = id === activeId;
      card.classList.toggle('is-active', on); card.setAttribute('aria-pressed', String(on));
      if (card.dataset.custom === '0') {
        const b = getBuiltInTheme(id), th = card.querySelector<HTMLElement>('.mcb-theme-thumb');
        if (b && th) paintThumb(th, resolveThemePatch(b, tone), tone);
      }
    });
    restoreBtn.disabled = backups.length === 0;
    restoreBtn.title = backups[0] ? `恢复 ${formatTime(backups[0].at)} 的「${backups[0].label}」` : '还没有主题切换记录';
  }

  modeBtns.forEach((b) => b.addEventListener('click', () => {
    const m = b.dataset.themeMode as ThemeMode;
    if (!m || m === cfg.themeMode) return;
    cfg.themeMode = m;
    const tone = effTone(), bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : undefined;
    if (bound && bound.id !== 'default') applyBuiltInTheme(cfg, bound, tone, true);
    commit(); sync();
    const lbl = m === 'auto' ? `跟随系统/站点（当前${tone === 'dark' ? '深色' : '浅色'}）` : m === 'dark' ? '始终深色' : '始终浅色';
    status(bound && bound.id !== 'default' ? `已将「${bound.label}」设为${lbl}` : `主题明暗已设为${lbl}`);
  }));

  const hideForm = () => { form.hidden = true; nameInput.value = ''; };
  const saveCustom = () => {
    const label = nameInput.value.trim();
    if (!label) { status('请先输入主题名称', true); nameInput.focus({ preventScroll: true }); return; }
    addCustomTheme(label, cfg); custom = loadCustomThemes(); hideForm(); render(); status(`已保存自定义主题「${label}」`);
  };
  saveBtn.addEventListener('click', () => { form.hidden = false; nameInput.value = ''; nameInput.focus({ preventScroll: true }); });
  q('#mcb-theme-save-ok').addEventListener('click', saveCustom);
  q('#mcb-theme-save-cancel').addEventListener('click', hideForm);
  nameInput.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); saveCustom(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hideForm(); saveBtn.focus({ preventScroll: true }); }
  });
  restoreBtn.addEventListener('click', () => {
    const b = popThemeBackup();
    if (!b) { status('没有可恢复的切换记录', true); return; }
    applyThemePatch(cfg, b.patch); cfg.activeThemeId = b.activeThemeId || '';
    cfg.codeTheme = b.codeTheme || 'auto';
    if (typeof b.customCss === 'string') {
      cfg.customCss = b.customCss;
      cfg.customCssEnabled = !!b.customCssEnabled;
      cfg.customCssLive = !!b.customCssLive;
    }
    commit(); backups = loadThemeBackups(); sync(); status(`已恢复「${b.label}」`);
  });

  render();
  return { controls, sync };
}

import { queryIn, setVars } from '../core/dom';
import { icon as svgIcon } from '../core/icons';
import {
  BUILT_IN_THEMES, activeThemeLabel, addCustomTheme, applyBuiltInTheme, applyThemePatch, findActiveTheme,
  getBuiltInTheme, loadCustomThemes, loadThemeBackups, matchesTheme, popThemeBackup, pushThemeBackup,
  removeCustomTheme, resolveEffectiveTone, themeFontFamily, themeIsBound,
  themePreview, type CustomTheme, type ThemeBundle, type ThemePatch, type ThemeTone,
} from '../config/theme-bundles';
import { fields, el, button, selectButton } from './controls';
import type { MuseConfig } from '../types/config';

const TRASH = svgIcon('<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 5v5m4-5v5"/>');
export interface ThemeBundleControls { controls: HTMLElement; sync: () => void; backup: (label: string, includeCss?: boolean) => void }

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
  setVars(thumb, { accent: pv.accent, accent2: pv.accent2, ai: pv.bubbleAi, user: pv.bubbleUser, muted: pv.muted }, '--t-');
  Object.assign((thumb.firstElementChild as HTMLElement).style, { fontFamily: themeFontFamily(patch), color: pv.ink });
  thumb.querySelector<HTMLElement>('.mcb-theme-thumb-ai')?.classList.toggle('is-frameless', pv.aiFrameless);
  const user = thumb.querySelector<HTMLElement>('.mcb-theme-thumb-user');
  if (user) user.style.borderRadius = pv.userRadius >= 20 ? '999px' : `${Math.max(3, Math.round(pv.userRadius / 4.2))}px`;
}

export function createThemeBundleControls(cfg: MuseConfig, commit: () => void, getPageDark = () => document.documentElement.classList.contains('mcb-dark')): ThemeBundleControls {
  const controls = document.createElement('div');
  controls.className = 'mcb-theme-bundles';
  controls.innerHTML = `
    <div class="mcb-theme-mode-row">
      <div class="mcb-theme-mode-text"><span class="mcb-theme-mode-label">主题明暗</span><span class="mcb-theme-mode-hint">跟随系统或指定明暗</span></div>
    </div>
    <div class="mcb-theme-grid" id="mcb-theme-grid"></div>
    <div class="mcb-theme-actions">
      ${button('theme-save', '保存当前主题')}
      ${button('theme-restore', '恢复上次外观')}
    </div>
    <div class="mcb-theme-save-form" id="mcb-theme-save-form" hidden>
      <input id="mcb-theme-name" type="text" maxlength="24" placeholder="主题名称" autocomplete="off" spellcheck="false">
      ${button('theme-save-ok', '保存', ' mcb-btn-primary')}
      ${button('theme-save-cancel', '取消')}
    </div>
    <div class="mcb-theme-status" id="mcb-theme-status" role="status" aria-live="polite"></div>`;

  const q = queryIn(controls);
  const mode = fields(cfg, changeMode);
  const grid = q('#mcb-theme-grid'), saveBtn = q<HTMLButtonElement>('#mcb-theme-save'), restoreBtn = q<HTMLButtonElement>('#mcb-theme-restore');
  const form = q('#mcb-theme-save-form'), nameInput = q<HTMLInputElement>('#mcb-theme-name'), statusEl = q('#mcb-theme-status');
  let custom = loadCustomThemes(), latest = loadThemeBackups()[0], statusTimer: ReturnType<typeof setTimeout> | undefined, delTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingDel: { id: string; btn: HTMLButtonElement } | null = null;
  const effTone = (): ThemeTone => resolveEffectiveTone(cfg.themeMode || 'auto', getPageDark());

  const status = (msg: string, err = false) => {
    statusEl.textContent = msg; statusEl.classList.toggle('is-err', err);
    clearTimeout(statusTimer); statusTimer = setTimeout(() => { statusEl.textContent = ''; statusEl.classList.remove('is-err'); }, 5000);
  };
  const resetDel = () => {
    clearTimeout(delTimer);
    if (pendingDel) { pendingDel.btn.classList.remove('is-confirm'); pendingDel.btn.title = '删除自定义主题'; }
    pendingDel = null;
  };
  const backup = (label: string, includeCss = false) => { latest = pushThemeBackup(cfg, label, { includeCss }); };
  function apply(theme: ThemeBundle | CustomTheme) {
    const tone = effTone(), builtin = 'light' in theme;
    const patch = builtin ? theme[tone] : theme.patch;
    if ((builtin ? cfg.activeThemeId === theme.id : !cfg.activeThemeId) && matchesTheme(cfg, patch)) return status(`当前：${theme.label}`);
    backup(activeThemeLabel(cfg, custom, tone));
    if (builtin) applyBuiltInTheme(cfg, theme, tone);
    else { cfg.activeThemeId = ''; applyThemePatch(cfg, patch); }
    commit(); sync();
    status(`已应用 ${theme.label}${builtin ? (tone === 'dark' ? '（深色）' : '（浅色）') : ''}，已备份`);
  }
  const onDelete = (t: CustomTheme, btn: HTMLButtonElement) => {
    if (pendingDel?.id === t.id) { resetDel(); removeCustomTheme(t.id); custom = loadCustomThemes(); render(); status(`已删除 ${t.label}`); return; }
    resetDel(); pendingDel = { id: t.id, btn }; btn.classList.add('is-confirm'); btn.title = '再点确认删除';
    delTimer = setTimeout(resetDel, 2600);
  };

  const cards = new Map<HTMLButtonElement, ThemeBundle | CustomTheme>();
  function render() {
    resetDel(); painted = undefined; cards.clear(); grid.replaceChildren();
    for (const theme of [...BUILT_IN_THEMES, ...custom]) {
      const wrap = el('<div class="mcb-theme-card-wrap"></div>');
      const card = el<HTMLButtonElement>(`<button class="mcb-theme-card" type="button"><span class="mcb-theme-thumb"><span class="mcb-theme-thumb-type">Aa</span><span class="mcb-theme-thumb-ai"></span><span class="mcb-theme-thumb-user"></span><span class="mcb-theme-thumb-accent"></span></span><span class="mcb-theme-meta"><span class="mcb-theme-name"></span><span class="mcb-theme-desc"></span></span></button>`);
      card.dataset.themeId = theme.id; card.dataset.custom = 'patch' in theme ? '1' : '0';
      card.querySelector('.mcb-theme-name')!.textContent = theme.label;
      card.querySelector('.mcb-theme-desc')!.textContent = 'patch' in theme ? '自定义搭配' : theme.description;
      card.onclick = () => apply(theme); cards.set(card, theme); wrap.append(card);
      if ('patch' in theme) {
        paintThumb(card.firstElementChild as HTMLElement, theme.patch, theme.tone);
        const del = el<HTMLButtonElement>(`<button class="mcb-theme-del" type="button" title="删除自定义主题">${TRASH}</button>`);
        del.setAttribute('aria-label', `删除 ${theme.label}`); del.onclick = () => onDelete(theme, del); wrap.append(del);
      }
      grid.append(wrap);
    }
    sync();
  }
  let painted: ThemeTone | undefined;
  function sync() {
    const tone = effTone(), bound = getBuiltInTheme(cfg.activeThemeId);
    if (!bound || !themeIsBound(cfg, bound)) cfg.activeThemeId = '';
    mode.sync();
    const activeId = findActiveTheme(cfg, custom, tone);
    for (const [card, theme] of cards) {
      selectButton(card, theme.id === activeId);
      if (tone !== painted && 'light' in theme) paintThumb(card.firstElementChild as HTMLElement, theme[tone], tone);
    }
    painted = tone;
    restoreBtn.disabled = !latest;
    restoreBtn.title = latest ? `恢复 ${formatTime(latest.at)} 的「${latest.label}」` : '暂无备份';
  }
  function changeMode() {
    const tone = effTone(), bound = getBuiltInTheme(cfg.activeThemeId);
    if (bound && bound.id !== 'default') applyBuiltInTheme(cfg, bound, tone, true);
    commit(); sync();
    status(`${bound?.label ?? '主题'} · ${cfg.themeMode === 'auto' ? '跟随系统：' : '始终'}${tone === 'dark' ? '深色' : '浅色'}`);
  }
  const modes = mode.seg('mcb-theme-mode-seg', 'themeMode', 'theme-mode', [['auto', '跟随系统'], ['light', '始终浅色'], ['dark', '始终深色']], '主题明暗模式');
  q('.mcb-theme-mode-row').append(modes.lastElementChild!);

  const hideForm = () => { form.hidden = true; nameInput.value = ''; };
  const saveCustom = () => {
    const label = nameInput.value.trim();
    if (!label) { status('请输入主题名称', true); nameInput.focus({ preventScroll: true }); return; }
    addCustomTheme(label, cfg); custom = loadCustomThemes(); hideForm(); render(); status(`已保存 ${label}`);
  };
  saveBtn.onclick = () => { form.hidden = false; nameInput.value = ''; nameInput.focus({ preventScroll: true }); };
  q('#mcb-theme-save-ok').onclick = saveCustom;
  q('#mcb-theme-save-cancel').onclick = hideForm;
  nameInput.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); saveCustom(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hideForm(); saveBtn.focus({ preventScroll: true }); }
  };
  restoreBtn.onclick = () => {
    const b = popThemeBackup();
    if (!b) { status('暂无备份', true); return; }
    applyThemePatch(cfg, b.patch); cfg.activeThemeId = b.activeThemeId || '';
    cfg.codeTheme = b.codeTheme || 'auto';
    if (typeof b.customCss === 'string') {
      cfg.customCss = b.customCss;
      cfg.customCssEnabled = !!b.customCssEnabled;
      cfg.customCssLive = !!b.customCssLive;
    }
    latest = loadThemeBackups()[0]; commit(); sync(); status(`已恢复「${b.label}」`);
  };

  render();
  return { controls, sync, backup };
}

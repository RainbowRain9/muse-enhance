import { queryIn, setVars } from '../core/dom';
import { icon as svgIcon } from '../core/icons';
import {
  BUILT_IN_THEMES, activeThemeLabel, addCustomTheme, applyThemeEntry, applyCustomThemeTone,
  applyThemePatch, findActiveTheme, getBuiltInTheme, getThemeBundleOrCustom, isCustomTheme, loadCustomThemes,
  loadThemeBackups, matchesTheme, popThemeBackup, pushThemeBackup, removeCustomTheme, resolveEffectiveTone,
  resolveThemePatch, themeFontFamily, themeIsBound, themeOrigin, themePreview, updateCustomThemeSlot,
  type CustomTheme, type ThemeEntry, type ThemePatch, type ThemeTone,
} from '../config/theme-bundles';
import { fields, el, button, option, selectButton } from './controls';
import type { MuseConfig } from '../types/config';

const TRASH = svgIcon('<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 5v5m4-5v5"/>');
export interface ThemeBundleControls { controls: HTMLElement; sync: () => void; backup: (label: string, includeCss?: boolean) => void }

type SlotKind = 'light' | 'dark' | 'dual';
const toneLabel = (tone: ThemeTone): string => tone === 'dark' ? '深色' : '浅色';
const slotsOf = (theme: CustomTheme): SlotKind => theme.light && theme.dark ? 'dual' : theme.dark ? 'dark' : 'light';
const slotBadge = (slots: SlotKind): string => slots === 'dual' ? '双模' : slots === 'dark' ? '深' : '浅';
/** 另存或补槽时另一侧明暗沿用的内置主题：内置来源是它自己，自定义来源是它的回退。 */
const fallbackLabel = (theme?: ThemeEntry): string => (theme && (isCustomTheme(theme) ? getBuiltInTheme(theme.fallbackThemeId || 'default') : theme)?.label) ?? '原版增强';
const slotDesc = (slots: SlotKind, theme: CustomTheme): string => slots === 'dual'
  ? '双模 · 浅色 + 深色'
  : slots === 'light' ? `仅浅色 · 深色回退「${fallbackLabel(theme)}」`
  : `仅深色 · 浅色回退「${fallbackLabel(theme)}」`;

function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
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
      <select id="mcb-theme-save-target" aria-label="保存目标"></select>
      <input id="mcb-theme-name" type="text" maxlength="24" placeholder="主题名称" autocomplete="off" spellcheck="false">
      ${button('theme-save-ok', '保存', ' mcb-btn-primary')}
      ${button('theme-save-cancel', '取消')}
      <span class="mcb-theme-save-hint" id="mcb-theme-save-hint"></span>
      <span class="mcb-theme-save-hint mcb-theme-slot-hint" id="mcb-theme-slot-hint"></span>
    </div>
    <div class="mcb-theme-status" id="mcb-theme-status" role="status" aria-live="polite"></div>`;

  const q = queryIn(controls);
  const mode = fields(cfg, changeMode);
  const grid = q('#mcb-theme-grid'), saveBtn = q<HTMLButtonElement>('#mcb-theme-save'), restoreBtn = q<HTMLButtonElement>('#mcb-theme-restore');
  const form = q('#mcb-theme-save-form'), nameInput = q<HTMLInputElement>('#mcb-theme-name'), statusEl = q('#mcb-theme-status');
  const targetSelect = q<HTMLSelectElement>('#mcb-theme-save-target'), hintEl = q('#mcb-theme-slot-hint'), saveHintEl = q('#mcb-theme-save-hint'), okBtn = q<HTMLButtonElement>('#mcb-theme-save-ok');
  let custom = loadCustomThemes(), latest = loadThemeBackups()[0], statusTimer: ReturnType<typeof setTimeout> | undefined, delTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingDel: { id: string; btn: HTMLButtonElement } | null = null, saveTarget = '';
  let lastTone: ThemeTone | undefined;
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
  function apply(theme: ThemeEntry) {
    const tone = effTone();
    if (cfg.activeThemeId === theme.id && matchesTheme(cfg, resolveThemePatch(theme, tone))) return status(`当前：${theme.label}`);
    backup(activeThemeLabel(cfg, custom, tone));
    applyThemeEntry(cfg, theme, tone);
    commit(); sync();
    status(`已应用 ${theme.label}（${toneLabel(tone)}），已备份`);
  }
  const onDelete = (t: CustomTheme, btn: HTMLButtonElement) => {
    if (pendingDel?.id === t.id) {
      // 删掉的正是当前外观的来源：改指向它继承的内置预设，另存时不必无故掉回「原版增强」。
      if (cfg.themeOriginId === t.id) cfg.themeOriginId = t.fallbackThemeId || 'default';
      resetDel(); const removed = removeCustomTheme(t.id); custom = loadCustomThemes(); render(); commit();
      status(removed ? `已删除 ${t.label}` : '删除失败，存储可能已满', !removed); return;
    }
    resetDel(); pendingDel = { id: t.id, btn }; btn.classList.add('is-confirm'); btn.title = '再点确认删除';
    delTimer = setTimeout(resetDel, 2600);
  };

  const cards = new Map<HTMLButtonElement, ThemeEntry>();
  let painted: ThemeTone | undefined;
  function render() {
    resetDel(); painted = undefined; cards.clear(); grid.replaceChildren();
    for (const theme of [...BUILT_IN_THEMES, ...custom]) {
      const wrap = el('<div class="mcb-theme-card-wrap"></div>');
      const card = el<HTMLButtonElement>(`<button class="mcb-theme-card" type="button"><span class="mcb-theme-thumb"><span class="mcb-theme-thumb-type">Aa</span><span class="mcb-theme-thumb-ai"></span><span class="mcb-theme-thumb-user"></span><span class="mcb-theme-thumb-accent"></span></span><span class="mcb-theme-meta"><span class="mcb-theme-name"></span><span class="mcb-theme-desc"></span></span></button>`);
      card.dataset.themeId = theme.id; card.dataset.custom = isCustomTheme(theme) ? '1' : '0';
      card.querySelector('.mcb-theme-name')!.textContent = theme.label;
      if (isCustomTheme(theme)) {
        const slots = slotsOf(theme), meta = card.querySelector('.mcb-theme-meta')!;
        card.dataset.slots = slots;
        const badge = el('<span class="mcb-theme-badge"></span>');
        badge.textContent = slotBadge(slots); badge.title = slotDesc(slots, theme);
        meta.prepend(badge);
        card.querySelector('.mcb-theme-desc')!.textContent = '自定义搭配';
        const note = el('<span class="mcb-theme-slot-note"></span>');
        note.textContent = badge.title; meta.append(note);
      } else card.querySelector('.mcb-theme-desc')!.textContent = theme.description;
      card.onclick = () => apply(theme); cards.set(card, theme); wrap.append(card);
      if (isCustomTheme(theme)) {
        const del = el<HTMLButtonElement>(`<button class="mcb-theme-del" type="button" title="删除自定义主题">${TRASH}</button>`);
        del.setAttribute('aria-label', `删除 ${theme.label}`); del.onclick = () => onDelete(theme, del); wrap.append(del);
      }
      grid.append(wrap);
    }
    sync();
  }
  function sync() {
    const tone = effTone(), bound = getThemeBundleOrCustom(cfg.activeThemeId, custom);
    if (!bound || !themeIsBound(cfg, bound, tone)) cfg.activeThemeId = '';
    mode.sync();
    const activeId = findActiveTheme(cfg, custom, tone);
    for (const [card, theme] of cards) {
      selectButton(card, theme.id === activeId);
      if (tone !== painted) paintThumb(card.firstElementChild as HTMLElement, resolveThemePatch(theme, tone), tone);
    }
    painted = tone;
    lastTone = tone;
    restoreBtn.disabled = !latest;
    restoreBtn.title = latest ? `恢复 ${formatTime(latest.at)} 的「${latest.label}」` : '暂无备份';
    if (!form.hidden) syncForm();
  }
  function changeMode() {
    const tone = effTone(), currentTone = lastTone ?? tone, bound = getThemeBundleOrCustom(cfg.activeThemeId, custom);
    if (!bound || !themeIsBound(cfg, bound, currentTone)) cfg.activeThemeId = '';
    else if (isCustomTheme(bound)) applyCustomThemeTone(cfg, bound, tone);
    else if (bound.id !== 'default') applyThemeEntry(cfg, bound, tone, true);
    commit(); sync();
    status(`${bound?.label ?? '主题'} · ${cfg.themeMode === 'auto' ? '跟随系统：' : '始终'}${toneLabel(tone)}`);
  }
  const modes = mode.seg('mcb-theme-mode-seg', 'themeMode', 'theme-mode', [['auto', '跟随系统'], ['light', '始终浅色'], ['dark', '始终深色']], '主题明暗模式');
  q('.mcb-theme-mode-row').append(modes.lastElementChild!);

  function syncForm() {
    if (form.hidden) return;
    const tone = effTone(), other: ThemeTone = tone === 'dark' ? 'light' : 'dark';
    targetSelect.replaceChildren(option('新建自定义主题'), ...custom.map(t => option(`更新：${t.label}`, t.id, `${t[tone] ? '覆盖' : '补齐'}${toneLabel(tone)}槽位`)));
    if (!custom.some((t) => t.id === saveTarget)) saveTarget = '';
    targetSelect.value = saveTarget;
    const target = custom.find((t) => t.id === saveTarget);
    nameInput.hidden = !!target;
    saveHintEl.textContent = target ? `更新${toneLabel(tone)}槽位` : `保存为${toneLabel(tone)}模式`;
    okBtn.textContent = target ? '更新' : '保存';
    okBtn.dataset.suffix = target ? `${toneLabel(tone)}槽位` : `为${toneLabel(tone)}`;
    okBtn.setAttribute('aria-label', okBtn.textContent + okBtn.dataset.suffix);
    if (!target) {
      hintEl.textContent = `当前保存槽位：${toneLabel(tone)}；未配置的${toneLabel(other)}沿用「${fallbackLabel(themeOrigin(cfg, custom))}」`;
    } else {
      const has = !!target[tone];
      hintEl.textContent = `当前保存槽位：${toneLabel(tone)}；将${has ? '覆盖' : '补齐'}「${target.label}」的${toneLabel(tone)}槽位`
        + (target[other] ? '' : `，未配置的${toneLabel(other)}会回退到「${fallbackLabel(target)}」`);
    }
  }
  const hideForm = () => { form.hidden = true; nameInput.value = ''; saveTarget = ''; targetSelect.value = ''; };
  const saveCustom = () => {
    const tone = effTone(), label = nameInput.value.trim();
    if (!saveTarget && !label) { status('请输入主题名称', true); nameInput.focus({ preventScroll: true }); return; }
    const theme = saveTarget ? updateCustomThemeSlot(saveTarget, cfg, tone) : addCustomTheme(label, cfg, tone);
    custom = loadCustomThemes();
    if (!theme || !custom.some(t => t.id === theme.id)) { status('保存失败（存储空间不足或主题已不存在），请重试', true); render(); return; }
    status(saveTarget ? `已更新「${theme.label}」的${toneLabel(tone)}槽位` : `已保存「${label}」`);
    applyThemeEntry(cfg, theme, tone); hideForm(); commit(); render();
  };
  saveBtn.onclick = () => {
    form.hidden = false; nameInput.value = ''; saveTarget = '';
    syncForm(); nameInput.focus({ preventScroll: true });
  };
  targetSelect.onchange = () => {
    saveTarget = targetSelect.value; syncForm();
    if (!saveTarget) nameInput.focus({ preventScroll: true });
  };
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
    applyThemePatch(cfg, b.patch); cfg.activeThemeId = b.activeThemeId || ''; cfg.themeOriginId = b.themeOriginId || cfg.activeThemeId;
    cfg.codeTheme = b.codeTheme || 'auto';
    if (typeof b.customCss === 'string') {
      cfg.customCss = b.customCss;
      cfg.customCssEnabled = !!b.customCssEnabled;
      cfg.customCssLive = !!b.customCssLive;
    }
    custom = loadCustomThemes(); latest = loadThemeBackups()[0];
    sync(); commit(); status(`已恢复「${b.label}」`);
  };

  render();
  return { controls, sync, backup };
}

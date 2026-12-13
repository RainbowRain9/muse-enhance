import {
  BUILT_IN_THEMES,
  activeThemeLabel,
  addCustomTheme,
  applyBuiltInTheme,
  applyThemePatch,
  findActiveTheme,
  getBuiltInTheme,
  loadCustomThemes,
  loadThemeBackups,
  matchesTheme,
  popThemeBackup,
  pushThemeBackup,
  removeCustomTheme,
  resolveEffectiveTone,
  resolveThemePatch,
  themeFontFamily,
  themePaletteMatches,
  themePreview,
  type CustomTheme,
  type ThemeBundle,
  type ThemePatch,
  type ThemeTone,
} from '../config/theme-bundles';
import type { MuseConfig, ThemeMode } from '../types/config';

const TRASH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>';

export interface ThemeBundleControls {
  controls: HTMLElement;
  sync: () => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

function updateThumbVisual(thumb: HTMLElement, patch: ThemePatch, fallbackTone: ThemeTone): void {
  const preview = themePreview(patch, fallbackTone);
  thumb.dataset.tone = preview.tone;
  thumb.style.background = preview.background;
  thumb.style.setProperty('--t-accent', preview.accent);
  thumb.style.setProperty('--t-accent2', preview.accent2);
  thumb.style.setProperty('--t-ai', preview.bubbleAi);
  thumb.style.setProperty('--t-user', preview.bubbleUser);
  thumb.style.setProperty('--t-ink', preview.ink);
  thumb.style.setProperty('--t-muted', preview.muted);

  const type = thumb.querySelector<HTMLElement>('.mcb-theme-thumb-type');
  if (type) {
    type.style.fontFamily = themeFontFamily(patch);
    type.style.color = preview.ink;
  }
  const ai = thumb.querySelector<HTMLElement>('.mcb-theme-thumb-ai');
  if (ai) {
    ai.classList.toggle('is-frameless', preview.aiFrameless);
  }
  const user = thumb.querySelector<HTMLElement>('.mcb-theme-thumb-user');
  if (user) {
    user.style.borderRadius = preview.userRadius >= 20
      ? '999px'
      : `${Math.max(3, Math.round(preview.userRadius / 4.2))}px`;
  }
}

function makeCard(
  theme: ThemeBundle | CustomTheme,
  patch: ThemePatch,
  fallbackTone: ThemeTone,
  custom: boolean,
  onApply: () => void,
  onDelete?: () => void,
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mcb-theme-card-wrap';
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'mcb-theme-card';
  card.dataset.themeId = theme.id;
  card.dataset.custom = custom ? '1' : '0';
  card.setAttribute('aria-pressed', 'false');

  const thumb = document.createElement('span');
  thumb.className = 'mcb-theme-thumb';

  const type = document.createElement('span');
  type.className = 'mcb-theme-thumb-type';
  type.textContent = 'Aa';
  const ai = document.createElement('span');
  ai.className = 'mcb-theme-thumb-ai';
  const user = document.createElement('span');
  user.className = 'mcb-theme-thumb-user';
  const accent = document.createElement('span');
  accent.className = 'mcb-theme-thumb-accent';
  thumb.append(type, ai, user, accent);
  updateThumbVisual(thumb, patch, fallbackTone);

  const meta = document.createElement('span');
  meta.className = 'mcb-theme-meta';
  const name = document.createElement('span');
  name.className = 'mcb-theme-name';
  name.textContent = theme.label;
  const desc = document.createElement('span');
  desc.className = 'mcb-theme-desc';
  desc.textContent = custom ? '自定义搭配' : (theme as ThemeBundle).description;
  meta.append(name, desc);
  card.append(thumb, meta);
  card.addEventListener('click', onApply);
  wrap.appendChild(card);

  if (custom && onDelete) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'mcb-theme-del';
    del.title = '删除自定义主题';
    del.setAttribute('aria-label', `删除自定义主题 ${theme.label}`);
    del.innerHTML = TRASH_ICON;
    del.addEventListener('click', (event) => {
      event.stopPropagation();
      onDelete();
    });
    wrap.appendChild(del);
  }
  return wrap;
}

/**
 * 主题预设包控件：双模内置主题（亮/暗自适应）、三态明暗策略、实时预览、自定义保存与备份恢复。
 * 只修改外观字段，应用后通过 commit 触发宿主重新应用样式。
 */
export function createThemeBundleControls(
  cfg: MuseConfig,
  commit: () => void,
  getPageDark: () => boolean = () => document.documentElement.classList.contains('mcb-dark'),
): ThemeBundleControls {
  const controls = document.createElement('div');
  controls.className = 'mcb-theme-bundles';
  controls.innerHTML = `
    <div class="mcb-theme-mode-row">
      <div class="mcb-theme-mode-text">
        <span class="mcb-theme-mode-label">主题明暗</span>
        <span class="mcb-theme-mode-hint">内置主题均支持浅/深双模自动切换</span>
      </div>
      <div class="mcb-seg" id="mcb-theme-mode-seg" role="group" aria-label="主题明暗模式">
        <button type="button" data-theme-mode="auto">跟随系统</button>
        <button type="button" data-theme-mode="light">始终浅色</button>
        <button type="button" data-theme-mode="dark">始终深色</button>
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

  const modeSeg = controls.querySelector<HTMLElement>('#mcb-theme-mode-seg')!;
  const grid = controls.querySelector<HTMLElement>('#mcb-theme-grid')!;
  const saveBtn = controls.querySelector<HTMLButtonElement>('#mcb-theme-save')!;
  const restoreBtn = controls.querySelector<HTMLButtonElement>('#mcb-theme-restore')!;
  const form = controls.querySelector<HTMLElement>('#mcb-theme-save-form')!;
  const nameInput = controls.querySelector<HTMLInputElement>('#mcb-theme-name')!;
  const saveOk = controls.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!;
  const saveCancel = controls.querySelector<HTMLButtonElement>('#mcb-theme-save-cancel')!;
  const statusEl = controls.querySelector<HTMLElement>('#mcb-theme-status')!;

  let custom = loadCustomThemes();
  let backups = loadThemeBackups();
  let statusTimer: ReturnType<typeof setTimeout> | undefined;
  let deleteTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingDelete: { id: string; button: HTMLButtonElement } | null = null;

  const effectiveTone = (): ThemeTone => resolveEffectiveTone(cfg.themeMode || 'auto', getPageDark());

  const status = (message: string, error = false) => {
    statusEl.textContent = message;
    statusEl.classList.toggle('is-err', error);
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusEl.textContent = '';
      statusEl.classList.remove('is-err');
    }, 5000);
  };

  const currentThemeLabel = () => activeThemeLabel(cfg, custom, effectiveTone());

  const applyBuiltIn = (theme: ThemeBundle) => {
    const tone = effectiveTone();
    const targetPatch = resolveThemePatch(theme, tone);
    if (cfg.activeThemeId === theme.id && matchesTheme(cfg, targetPatch)) {
      status(`「${theme.label}」已是当前搭配`);
      return;
    }
    pushThemeBackup(cfg, currentThemeLabel());
    applyBuiltInTheme(cfg, theme, tone, false);
    commit();
    backups = loadThemeBackups();
    // 只更新选中态，不重建网格：重建会让点击目标脱离 DOM，被宿主的“点外部关闭”误判。
    sync();
    const modeLabel = tone === 'dark' ? '深色' : '浅色';
    status(`已应用「${theme.label}」（${modeLabel}），切换前外观已备份`);
  };

  const applyCustom = (theme: CustomTheme) => {
    if (!cfg.activeThemeId && matchesTheme(cfg, theme.patch)) {
      status(`「${theme.label}」已是当前搭配`);
      return;
    }
    pushThemeBackup(cfg, currentThemeLabel());
    cfg.activeThemeId = '';
    applyThemePatch(cfg, theme.patch);
    commit();
    backups = loadThemeBackups();
    sync();
    status(`已应用「${theme.label}」，切换前外观已备份`);
  };

  const resetDelete = () => {
    clearTimeout(deleteTimer);
    if (pendingDelete) {
      pendingDelete.button.dataset.confirm = '';
      pendingDelete.button.classList.remove('is-confirm');
      pendingDelete.button.title = '删除自定义主题';
    }
    pendingDelete = null;
  };

  const requestDelete = (theme: CustomTheme, button: HTMLButtonElement) => {
    if (pendingDelete?.id === theme.id) {
      resetDelete();
      removeCustomTheme(theme.id);
      custom = loadCustomThemes();
      render();
      status(`已删除自定义主题「${theme.label}」`);
      return;
    }
    resetDelete();
    pendingDelete = { id: theme.id, button };
    button.dataset.confirm = '1';
    button.classList.add('is-confirm');
    button.title = '再次点击确认删除';
    deleteTimer = setTimeout(resetDelete, 2600);
  };

  function render() {
    resetDelete();
    const tone = effectiveTone();
    const cards: HTMLElement[] = [];
    for (const theme of BUILT_IN_THEMES) {
      cards.push(makeCard(theme, resolveThemePatch(theme, tone), tone, false, () => applyBuiltIn(theme)));
    }
    for (const theme of custom) {
      let deleteButton: HTMLButtonElement | null = null;
      const wrap = makeCard(theme, theme.patch, theme.tone, true, () => applyCustom(theme), () => {
        if (deleteButton) requestDelete(theme, deleteButton);
      });
      deleteButton = wrap.querySelector<HTMLButtonElement>('.mcb-theme-del');
      cards.push(wrap);
    }
    grid.replaceChildren(...cards);
    sync();
  }

  function sync() {
    const tone = effectiveTone();
    // 若用户手动改了配色/背景，自动解绑 activeThemeId，避免后续明暗切换覆写自定义外观。
    if (cfg.activeThemeId) {
      const bound = getBuiltInTheme(cfg.activeThemeId);
      if (!bound || (!themePaletteMatches(cfg, bound.light) && !themePaletteMatches(cfg, bound.dark))) {
        cfg.activeThemeId = '';
      }
    }

    modeSeg.querySelectorAll<HTMLButtonElement>('button[data-theme-mode]').forEach((btn) => {
      const on = btn.dataset.themeMode === (cfg.themeMode || 'auto');
      btn.classList.toggle('mcb-seg-on', on);
      btn.setAttribute('aria-pressed', String(on));
    });

    const activeId = findActiveTheme(cfg, custom, tone);
    grid.querySelectorAll<HTMLButtonElement>('.mcb-theme-card').forEach((card) => {
      const id = card.dataset.themeId || '';
      const active = id === activeId;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-pressed', String(active));
      // 原地刷新内置双模主题缩略图，不销毁卡片 DOM。
      if (card.dataset.custom === '0') {
        const builtIn = getBuiltInTheme(id);
        const thumb = card.querySelector<HTMLElement>('.mcb-theme-thumb');
        if (builtIn && thumb) {
          updateThumbVisual(thumb, resolveThemePatch(builtIn, tone), tone);
        }
      }
    });

    restoreBtn.disabled = backups.length === 0;
    restoreBtn.title = backups[0]
      ? `恢复 ${formatTime(backups[0].at)} 的「${backups[0].label}」`
      : '还没有主题切换记录';
  }

  modeSeg.querySelectorAll<HTMLButtonElement>('button[data-theme-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.themeMode as ThemeMode;
      if (!nextMode || nextMode === cfg.themeMode) return;
      cfg.themeMode = nextMode;
      const tone = effectiveTone();
      const bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : undefined;
      if (bound && bound.id !== 'default') {
        applyBuiltInTheme(cfg, bound, tone, true);
      }
      commit();
      sync();
      const label = nextMode === 'auto'
        ? `跟随系统/站点（当前${tone === 'dark' ? '深色' : '浅色'}）`
        : nextMode === 'dark' ? '始终深色' : '始终浅色';
      status(bound && bound.id !== 'default'
        ? `已将「${bound.label}」设为${label}`
        : `主题明暗已设为${label}`);
    });
  });

  const showForm = () => {
    form.hidden = false;
    nameInput.value = '';
    nameInput.focus({ preventScroll: true });
  };

  const hideForm = () => {
    form.hidden = true;
    nameInput.value = '';
  };

  const saveCustom = () => {
    const label = nameInput.value.trim();
    if (!label) {
      status('请先输入主题名称', true);
      nameInput.focus({ preventScroll: true });
      return;
    }
    addCustomTheme(label, cfg);
    custom = loadCustomThemes();
    hideForm();
    render();
    status(`已保存自定义主题「${label}」`);
  };

  saveBtn.addEventListener('click', showForm);
  saveOk.addEventListener('click', saveCustom);
  saveCancel.addEventListener('click', hideForm);
  nameInput.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      saveCustom();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      hideForm();
      saveBtn.focus({ preventScroll: true });
    }
  });

  restoreBtn.addEventListener('click', () => {
    const backup = popThemeBackup();
    if (!backup) {
      status('没有可恢复的切换记录', true);
      return;
    }
    applyThemePatch(cfg, backup.patch);
    cfg.activeThemeId = backup.activeThemeId || '';
    commit();
    backups = loadThemeBackups();
    sync();
    status(`已恢复「${backup.label}」`);
  });

  render();
  return { controls, sync };
}

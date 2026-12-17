import { DEFAULTS } from '../config/defaults';
import { loadCustomPhycatPalettes, MAX_PHY_PALETTES, saveCustomPhycatPalettes } from '../config/phycat-palettes';
import { adoptThemeOrigin } from '../config/theme-bundles';
import { exportConfigToJson, exportWarnings } from '../core/config-io';
import { encodeThemeShareCode, parseConfigInput, SHARE_KEYS } from '../core/share-code';
import type { MuseConfig } from '../types/config';
import { pendingExternalRow } from './controls';

/** Import/export transaction controller (astra P2-3): share-code/JSON copy, import apply
 * (palette merge, pending external/behavior confirmation), diagnostics and full reset.
 * The settings panel keeps control assembly, focus, cross-tab sync and disposal; it only
 * hands this controller the shared cfg object and commit/refresh callbacks. */
export interface SettingsIoDeps {
  cfg: MuseConfig; settingsEl: HTMLElement; version: string;
  q: <T extends HTMLElement = HTMLElement>(selector: string) => T;
  ioMsgEl: HTMLElement; importBoxEl: HTMLElement; importTextEl: HTMLTextAreaElement;
  switchTab: (tab: string) => void; commit: () => void; refreshNow: () => void;
  updateTrigger: () => void; backupTheme: (label: string, includesCss: boolean) => void;
  clearImage: () => Promise<void>; cssInvalidate: () => void; getDiagnostics: () => unknown;
}

export function createSettingsIo(deps: SettingsIoDeps): void {
  const { cfg, settingsEl, q, ioMsgEl, importBoxEl, importTextEl, switchTab, commit } = deps;
  const setMsg = (el: HTMLElement, msg: string, st: 'ok' | 'err' | '' = '') => { el.textContent = msg; el.classList.toggle('is-ok', st === 'ok'); el.classList.toggle('is-err', st === 'err'); };
  const showIo = (msg: string, st: 'ok' | 'err' | '' = '') => setMsg(ioMsgEl, msg, st);
  const copy = async (target: HTMLElement, share = true) => {
    const includeCss = !__MCB_STORE_SUBSET__ && !!settingsEl.querySelector<HTMLInputElement>('#mcb-v2-share-css')?.checked && !!cfg.customCss.trim();
    const includePhycat = q<HTMLInputElement>('#mcb-v2-share-phycat').checked && !!cfg.phycatCustomId;
    let text: string;
    try { text = share ? await encodeThemeShareCode(cfg, { includeCss, includePhycat }) : exportConfigToJson(cfg); }
    catch (err) { setMsg(target, err instanceof Error ? err.message : '导出失败', 'err'); return; }
    try {
      await navigator.clipboard.writeText(text);
      const warn = exportWarnings(cfg, share ? includeCss : true);
      setMsg(target, `${share ? `分享码已复制（${includeCss ? '含' : '不含'}自定义 CSS，${includePhycat ? '含自定义 Phycat 配色' : '不含完整配色'}）` : '配置 JSON 已复制 ✓'}${warn.length ? `；注意：${warn.join('、')}，分享前请确认` : ''}`, 'ok');
    } catch {
      switchTab('general'); importBoxEl.hidden = false; importTextEl.value = text; importTextEl.select();
      showIo('请手动复制上方内容', 'err');
    }
  };
  q('#mcb-v2-share-btn').onclick = () => copy(q('#mcb-v2-share-msg'));
  q('#mcb-v2-share-code-btn').onclick = () => copy(ioMsgEl);
  q('#mcb-v2-export-btn').onclick = () => copy(ioMsgEl, false);
  q('#mcb-v2-import-toggle').onclick = () => { importBoxEl.hidden = !importBoxEl.hidden; if (!importBoxEl.hidden) importTextEl.focus(); };
  const refreshConfig = () => { commit(); deps.refreshNow(); deps.updateTrigger(); };
  q('#mcb-v2-import-apply').onclick = async () => {
    const res = await parseConfigInput(importTextEl.value);
    if (!res.ok) { showIo(res.error, 'err'); return; }
    const count = Object.keys(res.patch).length + (res.palettes?.length ?? 0), src = res.via === 'share' ? '分享码' : '配置 JSON';
    if (res.includesCss) res.patch.customCssEnabled = res.patch.customCssLive = false;
    if (res.palettes?.length) {
      const merged = new Map(res.palettes.map(p => [p.id, p]));
      for (const p of loadCustomPhycatPalettes()) if (!merged.has(p.id)) merged.set(p.id, p);
      if (merged.size > MAX_PHY_PALETTES) return showIo(`配色库上限 ${MAX_PHY_PALETTES} 套，超出 ${merged.size - MAX_PHY_PALETTES} 套，请精简后重试`, 'err');
      if (!saveCustomPhycatPalettes([...merged.values()])) return showIo('无法写入配色库', 'err');
    }
    deps.backupTheme(`导入${src}前`, res.includesCss);
    // 分享码只编码与 DEFAULTS 的差量，未附带调色盘时清除本机自定义绑定，避免旧配置残留。
    if (res.via === 'share') {
      const dst = cfg as unknown as Record<keyof MuseConfig, unknown>;
      for (const k of SHARE_KEYS) dst[k] = DEFAULTS[k];
      cfg.bgHasLocal = false; cfg.bgLocalMeta = cfg.activeThemeId = cfg.phycatCustomId = '';
    }
    Object.assign(cfg, res.patch); adoptThemeOrigin(cfg, res.patch, res.via === 'share'); refreshConfig();
    const pendingBox = q('#mcb-v2-pending-ext'); pendingBox.replaceChildren();
    for (const p of res.pendingExternal ?? [])
      pendingBox.append(pendingExternalRow(p.label, p.hosts, () => { cfg[p.key] = p.urls.join('\n'); refreshConfig(); showIo(`已启用导入的${p.label}（${p.hosts.join('、')}）`, 'ok'); }));
    if (res.pendingBehavior) { const b = res.pendingBehavior; pendingBox.append(pendingExternalRow('行为设置', b.labels, () => { Object.assign(cfg, b.patch); refreshConfig(); showIo(`已应用导入的行为设置（${b.labels.join('、')}）`, 'ok'); })); }
    const summary = count ? `已从${src}导入 ${count} 项配置` : '已从分享码还原默认外观';
    showIo(`${summary}${res.includesCss ? (__MCB_STORE_SUBSET__ ? '；含完整版功能字段，已保留但本版本不生效' : '；自定义 CSS 默认关闭，请检查后在高级自定义开启') : ''}${res.pendingExternal?.length ? '；外部链接待逐项确认，未确认前不会加载' : ''}${res.pendingBehavior ? '；审批等行为设置待确认，未确认前不生效' : ''}${res.droppedExternal?.length ? `；已丢弃非 https 链接：${res.droppedExternal.join('、')}` : ''}`, 'ok');
  };
  q('#mcb-diag').onclick = async (e) => {
    const btn = e.currentTarget as HTMLButtonElement, txt = JSON.stringify(deps.getDiagnostics() ?? { version: deps.version }, null, 2);
    showIo('诊断信息已脱敏：不含完整配置、链接参数与自定义 CSS 原文', 'ok');
    console.log('[Muse 美化] 诊断信息\n', txt);
    try { await navigator.clipboard.writeText(txt); btn.textContent = '已复制 ✓'; showIo('诊断信息已复制', 'ok'); } catch { btn.textContent = '见控制台'; showIo('复制失败，诊断信息已输出到控制台', 'err'); }
    setTimeout(() => { btn.textContent = '复制诊断信息'; }, 1600);
  };
  q('#mcb-reset').onclick = async () => {
    await deps.clearImage();
    deps.cssInvalidate(); Object.assign(cfg, DEFAULTS); refreshConfig();
  };
}

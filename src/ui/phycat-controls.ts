import { queryIn } from '../core/dom';
import { PHYCAT_THEMES } from '../config/presets';
import { exportPhycatJson, getCustomPhycatPalette, loadCustomPhycatPalettes, MAX_PHYCAT_JSON_CHARS, parsePhycatJson, saveCustomPhycatPalettes, upsertCustomPhycatPalette } from '../config/phycat-palettes';
import { THEME_GROUPS } from '../config/theme-bundles';
import type { MuseConfig } from '../types/config';
import { button, el, fields, group, option, selectButton } from './controls';

/** Two stacked groups: the switch with its palette library, then the heading / highlight / Callout switches. */
export function createPhycatControls(cfg: MuseConfig, commit: () => void) {
  const controls = el('<div></div>'), palettes = el('<div id="mcb-phy-palettes"></div>');
  const { check, seg, reset, sync, syncers } = fields(cfg, commit);
  const chips = el('<div id="mcb-phy-themes"></div>');
  for (const { id, label, light, dark } of PHYCAT_THEMES) {
    const b = el(`<button class="mcb-btn" type="button" data-phy-theme="${id}"><span style="--l:${light.grad};--d:${dark.grad}"></span>${label}</button>`);
    b.onclick = () => { cfg.phycatTheme = id; cfg.phycatCustomId = ''; commit(); };
    syncers.push(() => selectButton(b, !cfg.phycatCustomId && cfg.phycatTheme === id));
    chips.append(b);
  }
  const io = el(`<div class="mcb-col"><div class="mcb-col-head"><label for="mcb-phy-custom-select">自定义配色</label><a class="mcb-btn mcb-link-out" href="https://sumruler.github.io/obsidian-theme-phycat/color-generator/index.html" target="_blank" rel="noopener noreferrer" title="在新标签页打开 Phycat 配色生成器"><span>打开配色生成器</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a></div><select id="mcb-phy-custom-select"></select>
    <div class="mcb-v2-btn-row">${button('phy-custom-export','复制 JSON')}${button('phy-custom-delete','删除')}</div>
    <label class="mcb-field" for="mcb-phy-custom-name"><span>配色名称</span><input id="mcb-phy-custom-name" type="text" maxlength="24" placeholder="可选"></label>
    <label class="mcb-btn mcb-upload-btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg><span>上传 .json 文件</span><input type="file" accept=".json,application/json"></label>
    <label class="mcb-field" for="mcb-phy-import-text"><span>或粘贴 JSON</span><textarea id="mcb-phy-import-text" spellcheck="false" placeholder="支持浅色、深色或双模"></textarea></label>
    <div class="mcb-v2-btn-row">${button('phy-import-apply','新建并应用')}${button('phy-import-update','补入当前配色')}</div>
    <div class="mcb-v2-io-msg" role="status" aria-live="polite"></div></div>`);
  const q = queryIn(io), sel = q<HTMLSelectElement>('select'), text = q<HTMLTextAreaElement>('textarea');
  const file = q<HTMLInputElement>('[type=file]'), name = q<HTMLInputElement>('[type=text]'), msg = q('[role=status]');
  const say = (s: string) => { msg.textContent = s; };
  const selected = () => getCustomPhycatPalette(sel.value);
  sel.onchange = () => { cfg.phycatCustomId = sel.value; commit(); say(''); };
  q('#mcb-phy-custom-delete').onclick = () => {
    const rec = selected();
    if (!rec || !confirm(`删除「${rec.label}」？`)) return;
    if (!saveCustomPhycatPalettes(loadCustomPhycatPalettes().filter(r => r.id !== rec.id))) return say('删除失败');
    cfg.phycatCustomId = ''; commit(); say('配色已删除');
  };
  q('#mcb-phy-custom-export').onclick = async () => {
    const rec = selected(); if (!rec) return;
    const json = JSON.stringify(exportPhycatJson(rec, 'both'), null, 2);
    try { await navigator.clipboard.writeText(json); say('已复制配色 JSON'); }
    catch { text.value = json; text.select(); say('请手动复制'); }
  };
  file.onchange = async () => {
    const f = file.files?.[0]; if (!f) return;
    file.value = '';
    if (f.size > MAX_PHYCAT_JSON_CHARS) return say(`文件过大，上限 ${MAX_PHYCAT_JSON_CHARS / 1024}KB`);
    try { text.value = await f.text(); say(`已读取 ${f.name}，请选择新建或补入`); }
    catch { say('文件读取失败'); }
  };
  const apply = (update: boolean) => {
    const res = parsePhycatJson(text.value);
    if (!res.ok) return say(res.error);
    const old = update ? selected() : undefined;
    const rec = upsertCustomPhycatPalette({ ...res, id: old?.id, label: name.value.trim() || old?.label || `配色 ${sel.length}`, fallbackThemeId: cfg.phycatTheme });
    if (!rec) return say('配色库已满或无法保存');
    cfg.phycatCustomId = rec.id; text.value = name.value = ''; commit();
    say(`已导入 ${res.count} 项，忽略 ${res.ignored} 项，过滤 ${res.invalid} 项`);
  };
  q('#mcb-phy-import-apply').onclick = () => apply(false);
  q('#mcb-phy-import-update').onclick = () => apply(true);
  const detailGrp = group('标题、高亮与 Callout', [
    seg('mcb-phy-h1', 'phycatH1Align', 'h1', [['left', '左对齐'], ['center', '居中']], 'H1 对齐'),
    seg('mcb-phy-h2', 'phycatH2Style', 'h2', [['capsule', '胶囊'], ['twin', '双子塔']], 'H2 风格'),
    check('mcb-phy-callout', 'phycatCallout', '解析 Callout'), check('mcb-phy-mark', 'phycatMark', '加粗与高亮'),
    check('mcb-phy-heading', 'phycatHeading', '标题与分割线'), check('mcb-phy-wm', 'phycatWatermark', 'Callout 水印'),
    reset('mcb-phy-reset', '重置 Phycat 设置', THEME_GROUPS.phy),
  ]);
  const enable = check('mcb-phy-toggle', 'phycat', '启用 Phycat Markdown 风格');
  syncers.push(() => {
    palettes.hidden = detailGrp.hidden = !cfg.phycat;
    sel.replaceChildren(option('使用内置配色', ''), ...loadCustomPhycatPalettes().map(r => option(`${r.label} · ${r.light ? r.dark ? '双模' : '浅' : '深'}`, r.id)));
    sel.value = cfg.phycatCustomId;
    for (const b of io.querySelectorAll<HTMLButtonElement>('button:not(#mcb-phy-import-apply)')) b.disabled = !sel.value;
  });
  palettes.append(chips, io);
  controls.append(group('Phycat 风格与配色', [enable, palettes]), detailGrp);
  return { controls, sync };
}

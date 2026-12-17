import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { PHYCAT_PALETTE_KEY } from '../src/config/phycat-palettes';
import { closeExportDialog, openExportDialog } from '../src/features/export/dialog';
import { createExportControls } from '../src/features/export/settings';
import type { MuseConfig } from '../src/types/config';

// 操作计数：样式切换不得重采集（调研设计 §9.1/§十一）。
const counters = vi.hoisted(() => ({ discover: 0, collect: 0 }));
vi.mock('../src/features/export/discover', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/features/export/discover')>();
  return {
    ...actual,
    discoverMessages: (...args: Parameters<typeof actual.discoverMessages>) => {
      counters.discover++;
      return actual.discoverMessages(...args);
    },
  };
});
vi.mock('../src/features/export/collect', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/features/export/collect')>();
  return {
    ...actual,
    collectMessage: (...args: Parameters<typeof actual.collectMessage>) => {
      counters.collect++;
      return actual.collectMessage(...args);
    },
  };
});

const cfg = (patch: Partial<MuseConfig> = {}): MuseConfig => ({ ...DEFAULTS, ...patch });
const SECRET = '正文秘密标记XYZ';
const chat = () => {
  document.body.innerHTML = `<div id="hatch-chat-scroll">
    <div data-message-item data-message-id="a" data-message-role="user"><p>${SECRET}问题</p></div>
    <div data-message-item data-message-id="b" data-message-role="assistant"><p>第一条回复</p></div></div>`;
};
const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const thumb = (layout: string) => q<HTMLButtonElement>(`[data-layout="${layout}"]`);
const segBtn = (key: string, value: string) => q<HTMLButtonElement>(`[data-seg="${key}"][data-value="${value}"]`);
const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
};
const storedCfg = () => JSON.parse(localStorage.getItem(STORE_KEY) || '{}').cfg as MuseConfig;

let downloads: Blob[] = [];
beforeEach(() => {
  counters.discover = 0;
  counters.collect = 0;
  downloads = [];
  history.pushState({}, '', '/');
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn((blob: Blob) => {
      downloads.push(blob);
      return 'blob:picker-test';
    }),
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => {
  closeExportDialog();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('样式选择器', () => {
  it('六风格缩略图单选语义、点击切换、键盘方向键/Home/End', () => {
    chat();
    openExportDialog(cfg({ exportFormat: 'png' }));
    const thumbs = document.querySelectorAll('.mcb-export-thumb');
    expect(thumbs).toHaveLength(6);
    expect(q('.mcb-export-thumbs').getAttribute('role')).toBe('radiogroup');
    expect(thumb('reader').getAttribute('aria-checked')).toBe('true');
    expect(thumb('reader').tabIndex).toBe(0);
    expect(thumb('bubble').tabIndex).toBe(-1);
    thumb('bubble').click();
    expect(thumb('bubble').getAttribute('aria-checked')).toBe('true');
    expect(thumb('reader').getAttribute('aria-checked')).toBe('false');
    thumb('bubble').focus();
    const key = (k: string) =>
      thumb(document.querySelector('[aria-checked="true"]')!.getAttribute('data-layout')!).dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
      );
    key('ArrowRight');
    expect(thumb('document').getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(thumb('document'));
    key('End');
    expect(thumb('terminal').getAttribute('aria-checked')).toBe('true');
    key('ArrowRight'); // 末尾回绕
    expect(thumb('reader').getAttribute('aria-checked')).toBe('true');
    key('ArrowLeft');
    expect(thumb('terminal').getAttribute('aria-checked')).toBe('true');
    key('Home');
    expect(thumb('reader').getAttribute('aria-checked')).toBe('true');
  });

  it('零正文预览且切换不重采集（操作计数不变）', () => {
    chat();
    openExportDialog(cfg({ exportFormat: 'png' }));
    const picker = q('.mcb-export-style');
    expect(picker.textContent).not.toContain(SECRET);
    expect(picker.querySelectorAll('canvas,img')).toHaveLength(0);
    const before = { ...counters };
    for (const id of ['phycat', 'bubble', 'document', 'poster', 'terminal', 'reader']) thumb(id).click();
    const select = q<HTMLSelectElement>('.mcb-export-select');
    select.value = 'phycat:sky';
    select.dispatchEvent(new Event('change'));
    segBtn('tone', 'dark').click();
    const fontSelect = q<HTMLSelectElement>('[aria-label="导出字体"]');
    fontSelect.value = 'serif';
    fontSelect.dispatchEvent(new Event('change'));
    segBtn('density', 'compact').click();
    expect(counters).toEqual(before);
    expect(picker.textContent).not.toContain(SECRET);
    // 缩略图颜色变量来自解析器且为有限安全色（I18 终核）
    for (const t of document.querySelectorAll<HTMLElement>('.mcb-export-thumb'))
      expect(t.style.getPropertyValue('--tb')).toMatch(/^(#|rgb)/);
  });

  it('记住开启：选择写 cfg 并落盘，重开恢复', () => {
    chat();
    const config = cfg({ exportFormat: 'png' });
    openExportDialog(config);
    thumb('phycat').click();
    const select = q<HTMLSelectElement>('.mcb-export-select');
    select.value = 'phycat:mint';
    select.dispatchEvent(new Event('change'));
    segBtn('tone', 'dark').click();
    segBtn('density', 'relaxed').click();
    expect(config.exportLayout).toBe('phycat');
    expect(config.exportPalette).toBe('phycat');
    expect(config.exportPaletteId).toBe('mint');
    expect(config.exportTone).toBe('dark');
    expect(storedCfg().exportLayout).toBe('phycat');
    expect(storedCfg().exportPaletteId).toBe('mint');
    closeExportDialog();
    openExportDialog(config);
    expect(thumb('phycat').getAttribute('aria-checked')).toBe('true');
    expect(q<HTMLSelectElement>('.mcb-export-select').value).toBe('phycat:mint');
  });

  it('记住关闭：只覆盖本次导出，不写 cfg 样式字段（开关本身落盘）', async () => {
    chat();
    const config = cfg({ exportFormat: 'png' });
    openExportDialog(config);
    q<HTMLInputElement>('[data-opt="remember"]').click();
    thumb('bubble').click();
    q('[data-format="markdown"]').click();
    segBtn('mdStyle', 'compact').click();
    expect(config.exportRememberStyle).toBe(false);
    expect(config.exportLayout).toBe('reader');
    expect(config.exportMdStyle).toBe('standard');
    expect(storedCfg().exportRememberStyle).toBe(false);
    expect(storedCfg().exportLayout).toBe('reader');
    q('[data-act="export"]').click();
    await flush();
    const text = await downloads[0].text();
    expect(text).not.toContain('[!info]'); // 紧凑结构已生效（opts 覆盖）
    expect(text).toContain('---');
  });

  it('格式切换显隐与回退恢复：MD 文本结构、JSON 全隐藏、PDF 非三风格轻提示', () => {
    chat();
    openExportDialog(cfg({ exportFormat: 'png', exportLayout: 'bubble' }));
    expect(q('[data-visual]').hidden).toBe(false);
    expect(q('[data-md-segs]').hidden).toBe(true);
    q('[data-format="pdf"]').click();
    const note = q('[data-style-note]');
    expect(note.hidden).toBe(false);
    expect(note.textContent).toContain('不支持 PDF');
    expect(note.textContent).toContain('切回 PNG 恢复');
    q('[data-format="png"]').click();
    expect(q('[data-style-note]').hidden).toBe(true);
    expect(thumb('bubble').getAttribute('aria-checked')).toBe('true'); // 回退不改选择
    q('[data-format="markdown"]').click();
    expect(q('[data-visual]').hidden).toBe(true);
    expect(q('[data-md-segs]').hidden).toBe(false);
    segBtn('mdStyle', 'note').click();
    q('[data-format="json"]').click();
    expect(q('.mcb-export-style').hidden).toBe(true);
    q('[data-format="markdown"]').click();
    expect(segBtn('mdStyle', 'note').classList.contains('is-on')).toBe(true); // 切回恢复
  });

  it('配色选择：默认/跟随/Phycat 16 套/自定义库；失效配色 fellBack 轻提示', () => {
    localStorage.setItem(
      PHYCAT_PALETTE_KEY,
      JSON.stringify([{ id: 'mine1', label: '我的配色', createdAt: '2026-01-01', light: { primary: '#123456' } }]),
    );
    chat();
    const config = cfg({ exportFormat: 'png' });
    openExportDialog(config);
    const select = q<HTMLSelectElement>('.mcb-export-select');
    expect(select.options).toHaveLength(2 + 16 + 1);
    expect([...select.querySelectorAll('optgroup')].map((g) => g.label)).toEqual(['Phycat 内置配色', '我的自定义配色']);
    select.value = 'custom:mine1';
    select.dispatchEvent(new Event('change'));
    expect(config.exportPalette).toBe('custom');
    expect(config.exportPaletteId).toBe('mine1');
    select.value = 'current';
    select.dispatchEvent(new Event('change'));
    expect(config.exportPalette).toBe('current');
    closeExportDialog();
    openExportDialog(cfg({ exportFormat: 'png', exportPalette: 'custom', exportPaletteId: 'gone123' }));
    expect(q('[data-style-note]').textContent).toContain('已失效');
    expect(q<HTMLSelectElement>('.mcb-export-select').value).toBe('custom:gone123');
  });

  it('深色 PDF 提示背景图形；I17 终核：切风格不改选择范围与条数', () => {
    chat();
    openExportDialog(cfg({ exportFormat: 'pdf', exportTone: 'dark' }));
    expect(q('[data-style-note]').textContent).toContain('背景图形');
    q('[data-scope="selected"]').click();
    q<HTMLInputElement>('.mcb-export-item input').click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 1 / 2');
    q('[data-format="png"]').click();
    for (const id of ['phycat', 'bubble', 'document', 'poster', 'terminal', 'reader']) thumb(id).click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 1 / 2');
    expect(q('[data-act="export"]').textContent).toBe('导出 1 条');
  });

  it('设置栏同步样式偏好入口', () => {
    const config = cfg();
    const onChange = vi.fn();
    const { controls, sync } = createExportControls(config, onChange, vi.fn());
    document.body.appendChild(controls);
    q('[data-export-layout="phycat"]').click();
    expect(config.exportLayout).toBe('phycat');
    const select = q<HTMLSelectElement>('#mcb-export-palette');
    expect(select.options).toHaveLength(18);
    select.value = 'phycat:sky';
    select.dispatchEvent(new Event('change'));
    expect(config.exportPaletteId).toBe('sky');
    q('[data-export-tone="dark"]').click();
    q('[data-export-md-style="note"]').click();
    q<HTMLInputElement>('#mcb-export-remember').click();
    expect(config.exportTone).toBe('dark');
    expect(config.exportMdStyle).toBe('note');
    expect(config.exportRememberStyle).toBe(false);
    expect(onChange).toHaveBeenCalled();
    config.exportLayout = 'poster'; // 外部（导出窗口）改动后 sync 回显
    sync();
    expect(q('[data-export-layout="poster"]').getAttribute('aria-pressed')).toBe('true');
  });
});

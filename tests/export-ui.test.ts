import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { closeExportDialog, openExportDialog } from '../src/features/export/dialog';
import { exportPlugin } from '../src/features/export/index';
import { ExportSession } from '../src/features/export/session';
import { createExportControls } from '../src/features/export/settings';
import type { MuseConfig } from '../src/types/config';
import { mountSettings } from '../src/ui/settings';

// 计数包装真实实现：验证未触发零正文解析、单条复制只解析目标。
const counters = vi.hoisted(() => ({ discover: 0, collect: 0, collectedIds: [] as string[] }));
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
      counters.collectedIds.push(args[0].element.getAttribute('data-message-id') ?? '');
      return actual.collectMessage(...args);
    },
  };
});

const cfg = (patch: Partial<MuseConfig> = {}): MuseConfig => ({ ...DEFAULTS, ...patch });
const ctxOf = (config: MuseConfig) => ({ getConfig: () => config, isDark: () => false });
const msg = (id: string, role: string, inner: string, attrs = '') =>
  `<div data-message-item data-message-id="${id}" data-message-role="${role}" ${attrs}>${inner}<div data-mcb-actions><button type="button" aria-label="复制">复制</button></div></div>`;
const chat = (inner: string) => {
  document.body.innerHTML = `<div id="hatch-chat-scroll">${inner}</div>`;
};
const twoMsgs = () => chat(msg('a', 'user', '<p>第一个问题</p>') + msg('b', 'assistant', '<p>第一条回复</p>'));
const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
};
const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

let downloads: { name: string; blob: Blob }[] = [];
beforeEach(() => {
  counters.discover = 0;
  counters.collect = 0;
  counters.collectedIds = [];
  downloads = [];
  history.pushState({}, '', '/');
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn((blob: Blob) => {
      downloads.push({ name: '', blob });
      return 'blob:export-test';
    }),
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (downloads.length) downloads[downloads.length - 1].name = this.download;
  });
});
afterEach(() => {
  closeExportDialog();
  exportPlugin.dispose?.();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('导出窗口', () => {
  it('打开显示已加载条数与覆盖度，重复触发聚焦已有窗口', () => {
    twoMsgs();
    const root = openExportDialog(cfg())!;
    expect(root.querySelector('.mcb-export-status')?.textContent).toContain('当前已加载 2 条消息');
    expect(root.querySelector('.mcb-export-status')?.textContent).toContain('无法确认是否包含全部历史');
    expect(q('[data-act="export"]').textContent).toBe('导出 2 条');
    expect(openExportDialog(cfg())).toBe(root);
    expect(document.querySelectorAll('#mcb-export')).toHaveLength(1);
  });

  it('勾选默认空选、0 条禁用、全选/清空，格式切换保留选择', () => {
    twoMsgs();
    openExportDialog(cfg());
    q('[data-scope="selected"]').click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 0 / 2');
    expect(q<HTMLButtonElement>('[data-act="export"]').disabled).toBe(true);
    q('[data-act="all"]').click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 2 / 2');
    expect(q<HTMLButtonElement>('[data-act="export"]').disabled).toBe(false);
    q('[data-act="none"]').click();
    expect(q<HTMLButtonElement>('[data-act="export"]').disabled).toBe(true);
    const box = q<HTMLInputElement>('.mcb-export-item input');
    box.click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 1 / 2');
    q('[data-format="json"]').click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 1 / 2');
    expect(q('[data-ext]').textContent).toBe('.json');
    expect(q<HTMLInputElement>('.mcb-export-item input').checked).toBe(true);
    // 切回全部再切勾选：默认空选，不携带整段
    q('[data-scope="loaded"]').click();
    q('[data-scope="selected"]').click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 0 / 2');
  });

  it('重新采集恢复仍存在的勾选并更新条数', () => {
    twoMsgs();
    openExportDialog(cfg());
    q('[data-scope="selected"]').click();
    q<HTMLInputElement>('.mcb-export-item input').click();
    document.getElementById('hatch-chat-scroll')!.insertAdjacentHTML('beforeend', msg('c', 'user', '<p>追问</p>'));
    q('[data-act="reindex"]').click();
    expect(q('.mcb-export-status').textContent).toContain('当前已加载 3 条消息');
    expect(q('[data-pick-count]').textContent).toBe('已选择 1 / 3');
    expect(q<HTMLInputElement>('.mcb-export-item input').checked).toBe(true);
  });

  it('文件名清洗后加扩展名并下载 Markdown', async () => {
    twoMsgs();
    openExportDialog(cfg());
    q<HTMLInputElement>('[data-field="filename"]').value = 'a/b:c';
    q('[data-act="export"]').click();
    await flush();
    expect(downloads).toHaveLength(1);
    expect(downloads[0].name).toBe('a-b-c.md');
    const text = await downloads[0].blob.text();
    expect(text).toContain('title: "Muse 对话导出"');
    expect(text).toContain('第一个问题');
    expect(text).toContain('第一条回复');
    expect(document.getElementById('mcb-export')).toBeNull();
  });

  it('JSON 格式下载 .json 且可解析', async () => {
    twoMsgs();
    openExportDialog(cfg({ exportFormat: 'json' }));
    q('[data-act="export"]').click();
    await flush();
    expect(downloads[0].name).toMatch(/\.json$/);
    const parsed = JSON.parse(await downloads[0].blob.text());
    expect(parsed.messageCount).toBe(2);
    expect(parsed.coverage).toBe('unverified');
  });

  it('图片链接默认关、不持久化，开启时提示远程访问与过期', async () => {
    chat(msg('a', 'assistant', '<p>看图</p><img alt="图" src="https://example.com/x.png">'));
    const config = cfg();
    openExportDialog(config);
    const images = q<HTMLInputElement>('[data-opt="images"]');
    expect(images.checked).toBe(false);
    images.click();
    expect(q('[data-image-note]').hidden).toBe(false);
    expect(q('[data-image-note]').textContent).toContain('远程服务器');
    q('[data-act="export"]').click();
    await flush();
    if (downloads.length === 0) q('[data-act="export"]').click(); // 有降级警告时先确认
    await flush();
    expect(await downloads[0].blob.text()).toContain('https://example.com/x.png');
    expect(JSON.stringify(config)).not.toContain('example.com');
    openExportDialog(config);
    expect(q<HTMLInputElement>('[data-opt="images"]').checked).toBe(false);
  });

  it('有降级警告时先展开摘要确认，再下载', async () => {
    chat(msg('a', 'assistant', '<p>看图</p><img alt="图" src="https://example.com/x.png">'));
    openExportDialog(cfg());
    q('[data-act="export"]').click();
    await flush();
    expect(downloads).toHaveLength(0);
    const warnings = q<HTMLDetailsElement>('.mcb-export-warnings');
    expect(warnings.hidden).toBe(false);
    expect(warnings.open).toBe(true);
    expect(warnings.textContent).toContain('图片未嵌入');
    expect(q('[data-act="export"]').textContent).toBe('确认导出 1 条');
    q('[data-act="export"]').click();
    await flush();
    expect(downloads).toHaveLength(1);
    expect(await downloads[0].blob.text()).not.toContain('example.com');
  });

  it('未找到对话时明确提示且不导出；生成中消息有提示', () => {
    document.body.innerHTML = '<aside>侧栏</aside>';
    openExportDialog(cfg());
    expect(q('.mcb-export-status').textContent).toContain('未找到可导出的对话');
    expect(q<HTMLButtonElement>('[data-act="export"]').disabled).toBe(true);
    closeExportDialog();
    chat(msg('a', 'assistant', '<p>生成中…</p>', 'aria-busy="true"'));
    openExportDialog(cfg());
    expect(q('.mcb-export-status').textContent).toContain('仍在生成');
  });

  it('Esc 关闭并恢复焦点；路由切换后任务 stale、窗口关闭、不下载', async () => {
    twoMsgs();
    const trigger = document.createElement('button');
    trigger.textContent = '打开';
    document.body.appendChild(trigger);
    trigger.focus();
    openExportDialog(cfg());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.getElementById('mcb-export')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    openExportDialog(cfg());
    history.pushState({}, '', '/chat/other');
    exportPlugin.onRefresh?.(ctxOf(cfg()));
    expect(document.getElementById('mcb-export')).toBeNull();
    await flush();
    expect(downloads).toHaveLength(0);
  });
});

describe('导出会话状态机', () => {
  it('总量超限明确报 limit、不产出快照，可改选小范围重试', async () => {
    chat(msg('a', 'assistant', `<p>${'x'.repeat(1100 * 1024)}</p>`) + msg('b', 'user', '<p>小消息</p>'));
    const session = new ExportSession();
    expect(session.index()).toBe(true);
    const over = await session.collect(session.refs, { scope: 'loaded', title: null, imagePolicy: 'placeholder' });
    expect(over).toBeNull();
    expect(session.state).toBe('selecting');
    expect(session.limit).toContain('MiB');
    expect(session.snapshot).toBeNull();
    const small = await session.collect([session.refs[1]], {
      scope: 'selected',
      title: null,
      imagePolicy: 'placeholder',
    });
    expect(small?.messages).toHaveLength(1);
    expect(session.state).toBe('ready');
    session.close();
    expect(session.refs).toHaveLength(0);
    expect(session.selected.size).toBe(0);
  });
});

describe('消息快捷操作', () => {
  it('init/onRefresh/onAppearance 零正文解析，按钮幂等补挂', async () => {
    twoMsgs();
    const config = cfg();
    exportPlugin.init?.(ctxOf(config));
    exportPlugin.onRefresh?.(ctxOf(config));
    exportPlugin.onAppearance?.(ctxOf(config));
    expect(counters.discover).toBe(0);
    expect(counters.collect).toBe(0);
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(2);
    // 新操作区出现（属性标记）后自动补挂，不需要扫描正文
    const extra = document.createElement('div');
    extra.innerHTML = msg('c', 'user', '<p>新消息</p>');
    document.getElementById('hatch-chat-scroll')!.appendChild(extra.firstElementChild!);
    const actions = document.querySelectorAll('[data-mcb-actions]')[2];
    actions.removeAttribute('data-mcb-actions');
    actions.setAttribute('data-mcb-actions', 'true');
    await flush();
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(3);
    expect(counters.discover).toBe(0);
    expect(counters.collect).toBe(0);
  });

  it('单条复制只解析目标消息并反馈成功', async () => {
    twoMsgs();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    exportPlugin.init?.(ctxOf(cfg()));
    const buttons = document.querySelectorAll<HTMLButtonElement>('[data-mcb-export-btn]');
    expect(buttons[1].getAttribute('aria-label')).toBe('复制为 Markdown');
    buttons[1].click();
    await flush();
    expect(counters.collect).toBe(1);
    expect(counters.collectedIds).toEqual(['b']);
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('第一条回复'));
    expect(writeText).not.toHaveBeenCalledWith(expect.stringContaining('第一个问题'));
    expect(buttons[1].textContent).toContain('已复制');
  });

  it('复制失败回退只读文本框手动复制', async () => {
    twoMsgs();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(async () => {
          throw new Error('denied');
        }),
      },
    });
    exportPlugin.init?.(ctxOf(cfg()));
    q<HTMLButtonElement>('[data-mcb-export-btn]').click();
    await flush();
    const area = q<HTMLTextAreaElement>('#mcb-export-copy textarea');
    expect(area.readOnly).toBe(true);
    expect(area.value).toContain('第一个问题');
  });

  it('关闭 exportMessageActions 移除全部按钮，dispose 清理样式', () => {
    twoMsgs();
    exportPlugin.init?.(ctxOf(cfg()));
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(2);
    exportPlugin.onAppearance?.(ctxOf(cfg({ exportMessageActions: false })));
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(0);
    exportPlugin.dispose?.();
    expect(document.getElementById('mcb-export-style')).toBeNull();
  });
});

describe('设置分组与入口', () => {
  it('设置控件改默认偏好并回调打开导出', () => {
    const config = cfg();
    const onChange = vi.fn();
    const onOpen = vi.fn();
    const { controls } = createExportControls(config, onChange, onOpen);
    document.body.appendChild(controls);
    q('[data-export-format="json"]').click();
    expect(config.exportFormat).toBe('json');
    q<HTMLInputElement>('#mcb-export-actions').click();
    expect(config.exportMessageActions).toBe(false);
    expect(onChange).toHaveBeenCalled();
    q('#mcb-export-open').click();
    expect(onOpen).toHaveBeenCalledOnce();
    expect(controls.textContent).toContain('每次导出时单独确认');
  });

  it('效率增强栏含对话导出分组；导出窗口在设置之上，Esc 只关导出', async () => {
    twoMsgs();
    const handle = mountSettings('0.21.7', cfg())!;
    handle.open('productivity');
    const settings = document.getElementById('mcb-settings')!;
    expect(settings.hidden).toBe(false);
    expect(settings.textContent).toContain('对话导出');
    q('#mcb-export-open').click();
    await flush();
    expect(document.getElementById('mcb-export')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.getElementById('mcb-export')).toBeNull();
    expect(settings.hidden).toBe(false);
    handle.dispose();
  });

  it('扩展右键菜单只发 openConversationExport 控制命令', async () => {
    const created: { id: string; title: string }[] = [];
    const sent: { tabId: number; msg: unknown }[] = [];
    let installed: ((d: { reason: string }) => Promise<void>) | undefined;
    let clicked: ((info: { menuItemId: string }, tab?: { id: number }) => void) | undefined;
    vi.stubGlobal('chrome', {
      contextMenus: {
        removeAll: vi.fn(async () => {}),
        create: vi.fn((item: { id: string; title: string }) => created.push(item)),
        onClicked: {
          addListener: (fn: typeof clicked) => {
            clicked = fn;
          },
        },
      },
      runtime: {
        onInstalled: {
          addListener: (fn: typeof installed) => {
            installed = fn;
          },
        },
        onMessage: { addListener: vi.fn() },
        getURL: (p: string) => p,
      },
      commands: { onCommand: { addListener: vi.fn() } },
      tabs: {
        sendMessage: vi.fn(async (tabId: number, msg: unknown) => {
          sent.push({ tabId, msg });
        }),
        create: vi.fn(async () => {}),
        onUpdated: { addListener: vi.fn() },
      },
      action: {
        setBadgeText: vi.fn(async () => {}),
        setBadgeBackgroundColor: vi.fn(async () => {}),
        setTitle: vi.fn(async () => {}),
      },
    });
    vi.resetModules();
    await import('../ext/sw');
    await installed!({ reason: 'update' });
    expect(created).toContainEqual(expect.objectContaining({ id: 'export-conversation', title: '导出当前对话' }));
    clicked!({ menuItemId: 'export-conversation' }, { id: 7 });
    await flush();
    expect(sent).toEqual([{ tabId: 7, msg: { type: 'openConversationExport' } }]);
    vi.unstubAllGlobals();
  });
});

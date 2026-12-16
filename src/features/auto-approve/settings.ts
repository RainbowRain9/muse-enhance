// 自动审批的「效率增强」栏分组（设计稿 §9.1）：状态行、模式与开关、待你决定、
// 折叠的最近活动与可信清单。数据经 approval-store（同浮层），事件经 mcb:aa-pending / mcb:aa-scan。
// 信任/撤销（trust.js）在 AA7，导出/导入也在 AA7；本模块先提供表格的停用/删除。

import { loadApprovalRules, loadApprovalState, patchApprovalRules, saveApprovalRules, saveApprovalState } from '../../core/approval-store';
import { LOG_LIMIT, sanitizeApprovalRules, sanitizeApprovalState } from '../../config/approval-rules';
import type { ApprovalRules, WaitingItem } from '../../config/approval-rules';
import { fields } from '../../ui/controls';
import { approvalDataLevel } from './data';
import { buildPendingItem } from './panel';
import { rowLabel, rowStates, trustPlan, undoPatch, type TrustChange } from './trust';

const LEVEL_TEXT: Record<string, string> = { A: '直接读取审批数据', B: '经扩展桥读取审批数据', C: '无审批数据（按钮按文案识别，购买只靠文案判断）' };
const RESULT_TEXT: Record<string, string> = { allowed: '已放行', pending: '等待中', handled: '已处理', skipped: '已忽略' };

export function createApprovalControls(cfg: { approvalMode: 'off' | 'trusted' | 'all'; approvalActions: boolean; approvalAlways: boolean; approvalBackground: boolean }, commit: () => void) {
  const root = document.createElement('div');
  root.className = 'aa-settings';
  const statusLine = document.createElement('div');
  statusLine.className = 'aa-status';
  statusLine.setAttribute('role', 'status');
  const pendingBox = document.createElement('div');
  pendingBox.className = 'aa-pending-box';
  const overview = document.createElement('div');
  overview.className = 'aa-overview';
  overview.append(statusLine, pendingBox);
  const modeGrp = document.createElement('div');
  modeGrp.className = 'aa-controls';
  const { seg, check, sync } = fields(cfg, () => {
    sync();
    commit();
    document.dispatchEvent(new CustomEvent('mcb:aa-scan'));
  });
  const modeRow = seg('mcb-aa-mode', 'approvalMode', 'aa-mode', [['off', '关闭'], ['trusted', '只放行可信清单'], ['all', '全部放行']], '审批模式');
  modeRow.classList.add('aa-mode-row');
  modeGrp.append(
    modeRow,
    check('mcb-aa-actions', 'approvalActions', '「全部放行」含发帖 / 发邮件等操作类'),
    check('mcb-aa-always', 'approvalAlways', '优先点「始终允许」'),
    check('mcb-aa-background', 'approvalBackground', '自动展开后台审批'),
  );
  const refreshStatus = () => {
    const state = loadApprovalState();
    const unreadable = state.unreadable;
    statusLine.textContent = `数据通道：${LEVEL_TEXT[approvalDataLevel()] ?? '未知'}；不可读卡片 ${unreadable.count} 张`;
  };

  // 待你决定：事件驱动（浮层同源）
  const renderPending = (detail: { count: number; items?: WaitingItem[]; mode?: string; includeActions?: boolean }): void => {
    pendingBox.replaceChildren();
    const items = detail.items ?? [];
    if (!detail.count || !items.length) {
      const empty = document.createElement('small');
      empty.className = 'aa-muted';
      empty.textContent = '当前没有等待的审批卡。';
      pendingBox.append(empty);
      return;
    }
    for (const item of items) pendingBox.append(buildPendingItem(item, detail.mode ?? cfg.approvalMode, detail.includeActions ?? cfg.approvalActions, () => document.dispatchEvent(new CustomEvent('mcb:aa-scan'))));
  };

  // 折叠的最近活动
  const logDetails = document.createElement('details');
  logDetails.className = 'aa-fold';
  const logSummary = document.createElement('summary');
  logSummary.textContent = '最近活动';
  const logList = document.createElement('div');
  logList.className = 'aa-rows';
  logDetails.append(logSummary, logList);
  const renderLog = (): void => {
    const log = loadApprovalState().log.slice(0, 30);
    logSummary.textContent = `最近活动（${log.length}）`;
    logList.replaceChildren();
    if (!log.length) {
      const empty = document.createElement('small');
      empty.className = 'aa-muted';
      empty.textContent = '暂无记录。活动记录只存本机，含域名、标题与会话名。';
      logList.append(empty);
      return;
    }
    const rules = loadApprovalRules();
    const settings = { ...rules, mode: cfg.approvalMode === 'off' ? 'trusted' : cfg.approvalMode, includeActions: cfg.approvalActions } as ApprovalRules & { mode: 'off' | 'trusted' | 'all'; includeActions: boolean };
    const purchased = loadApprovalState().purchasePolicies;
    const states = rowStates(settings, log, log, { last: lastChange, openKey, purchased });
    let undoShown = false;
    for (const e of log) {
      const st = states.get(e) ?? { state: '' as const };
      const row = document.createElement('div');
      row.className = 'aa-row';
      const name = document.createElement('span');
      name.textContent = rowLabel(e);
      const sub = document.createElement('small');
      sub.className = 'aa-muted';
      sub.textContent = `${e.chat ? `${e.chat} · ` : ''}${RESULT_TEXT[e.result] ?? e.result}${st.state === 'trusted' ? ' · 已可信' : ''}`;
      row.append(name, sub);
      if (st.state === 'trusted' && st.undo && !undoShown) {
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.className = 'aa-mini';
        undoBtn.textContent = '撤销';
        undoBtn.addEventListener('click', () => {
          const patch = undoPatch(loadApprovalRules(), lastChange!);
          if (!patch) return;
          lastChange = null;
          patchApprovalRules(() => patch);
          renderAll();
          document.dispatchEvent(new CustomEvent('mcb:aa-scan'));
        });
        row.append(undoBtn);
        undoShown = true;
      } else if (st.state === 'offer') {
        const trustBtn = document.createElement('button');
        trustBtn.type = 'button';
        trustBtn.className = 'aa-mini';
        trustBtn.textContent = openKey === e.key ? '收起' : '信任';
        trustBtn.addEventListener('click', () => {
          openKey = openKey === e.key ? '' : e.key;
          renderLog();
        });
        row.append(trustBtn);
        if (openKey === e.key) {
          const picksBox = document.createElement('div');
          picksBox.className = 'aa-scopes';
          for (const pick of e.chat ? (['any', 'only'] as const) : (['any'] as const)) {
            const pickBtn = document.createElement('button');
            pickBtn.type = 'button';
            pickBtn.className = 'aa-mini';
            pickBtn.textContent = pick === 'any' ? '任意会话' : `仅「${e.chat}」`;
            pickBtn.addEventListener('click', () => {
              const judge = { ...loadApprovalRules(), mode: cfg.approvalMode === 'off' ? 'trusted' : cfg.approvalMode, includeActions: cfg.approvalActions } as ApprovalRules & { mode: 'off' | 'trusted' | 'all'; includeActions: boolean };
              const plan = trustPlan(judge, e, pick, loadApprovalState().purchasePolicies);
              if (!plan?.change) return;
              lastChange = plan.change;
              patchApprovalRules(() => plan.patch);
              openKey = '';
              renderAll();
              document.dispatchEvent(new CustomEvent('mcb:aa-scan'));
            });
            picksBox.append(pickBtn);
          }
          const cancel = document.createElement('button');
          cancel.type = 'button';
          cancel.className = 'aa-mini';
          cancel.textContent = '取消';
          cancel.addEventListener('click', () => {
            openKey = '';
            renderLog();
          });
          picksBox.append(cancel);
          row.append(picksBox);
        }
      }
      logList.append(row);
    }
  };
  let lastChange: TrustChange | null = null;
  let openKey = '';

  // 折叠的可信清单：三张表，行内停用 / 删除
  const rulesDetails = document.createElement('details');
  rulesDetails.className = 'aa-fold';
  const rulesSummary = document.createElement('summary');
  rulesSummary.textContent = '可信清单';
  const rulesList = document.createElement('div');
  rulesList.className = 'aa-rows';
  rulesDetails.append(rulesSummary, rulesList);
  const ruleRow = (label: string, sub: string, on: boolean, toggle: () => void, remove: () => void): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'aa-row';
    const text = document.createElement('span');
    text.textContent = label + (sub ? `（${sub}）` : '');
    if (!on) text.classList.add('aa-off');
    const btns = document.createElement('small');
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'aa-mini';
    toggleBtn.textContent = on ? '停用' : '启用';
    toggleBtn.addEventListener('click', toggle);
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'aa-mini';
    delBtn.textContent = '删除';
    delBtn.addEventListener('click', remove);
    btns.append(toggleBtn, delBtn);
    row.append(text, btns);
    return row;
  };
  const renderRules = (): void => {
    const rules = loadApprovalRules();
    const rows: HTMLElement[] = [];
    for (const s of rules.sites) rows.push(ruleRow(s.host, s.sub ? '含子域' : '', s.on, () => patchApprovalRules((d) => ({ sites: d.sites.map((x) => (x.id === s.id ? { ...x, on: !s.on } : x)) })), () => patchApprovalRules((d) => ({ sites: d.sites.filter((x) => x.id !== s.id) }))));
    for (const c of rules.chats) rows.push(ruleRow(c.name, '整个会话', c.on, () => patchApprovalRules((d) => ({ chats: d.chats.map((x) => (x.id === c.id ? { ...x, on: !c.on } : x)) })), () => patchApprovalRules((d) => ({ chats: d.chats.filter((x) => x.id !== c.id) }))));
    for (const a of rules.actions) rows.push(ruleRow(a.title || a.policy || '(按权限类型)', a.site ? `上传到 ${a.site}` : '', a.on, () => patchApprovalRules((d) => ({ actions: d.actions.map((x) => (x.id === a.id ? { ...x, on: !a.on } : x)) })), () => patchApprovalRules((d) => ({ actions: d.actions.filter((x) => x.id !== a.id) }))));
    rulesSummary.textContent = `可信清单（${rows.length}）`;
    rulesList.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('small');
      empty.className = 'aa-muted';
      empty.textContent = '清单为空：在浮层里按作用范围信任，或从活动记录一键信任。';
      rulesList.append(empty);
      return;
    }
    rulesList.replaceChildren(...rows.slice(0, LOG_LIMIT));
  };

  const renderAll = (): void => {
    refreshStatus();
    renderLog();
    renderRules();
  };
  const onPending = (e: Event) => renderPending((e as CustomEvent).detail ?? { count: 0, items: [] });
  const onScan = () => setTimeout(renderAll, 0);
  const ioDetails = document.createElement('details');
  ioDetails.className = 'aa-fold';
  const ioSummary = document.createElement('summary');
  ioSummary.textContent = '清单与记录导出 / 导入';
  const ioBox = document.createElement('div');
  ioBox.className = 'aa-rows';
  const ioText = document.createElement('textarea');
  ioText.className = 'aa-io-text';
  ioText.placeholder = '粘贴导出的 JSON 导入；活动记录含域名与会话名，分享前自行确认';
  const ioBtns = document.createElement('div');
  ioBtns.className = 'aa-scopes';
  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'aa-mini';
  exportBtn.textContent = '复制导出 JSON';
  exportBtn.addEventListener('click', async () => {
    const payload = { v: 1, rules: loadApprovalRules(), state: { ...loadApprovalState(), log: loadApprovalState().log.slice(0, LOG_LIMIT) } };
    ioText.value = JSON.stringify(payload);
    ioText.select();
    try {
      await navigator.clipboard.writeText(ioText.value);
      exportBtn.textContent = '已复制 ✓';
    } catch {
      exportBtn.textContent = '已填入下方文本框';
    }
    setTimeout(() => {
      exportBtn.textContent = '复制导出 JSON';
    }, 1600);
  });
  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.className = 'aa-mini';
  importBtn.textContent = '导入';
  importBtn.addEventListener('click', () => {
    try {
      const raw = JSON.parse(ioText.value) as { rules?: unknown; state?: unknown };
      const rules = sanitizeApprovalRules(raw.rules);
      const state = sanitizeApprovalState(raw.state);
      if (!rules.sites.length && !rules.chats.length && !rules.actions.length && !state.log.length) throw new Error('empty');
      saveApprovalRules(rules);
      saveApprovalState({ ...loadApprovalState(), ...state });
      renderAll();
      document.dispatchEvent(new CustomEvent('mcb:aa-scan'));
    } catch {
      ioSummary.textContent = '清单与记录导出 / 导入（导入失败：JSON 无效或没有可识别内容）';
      setTimeout(() => {
        ioSummary.textContent = '清单与记录导出 / 导入';
      }, 2400);
    }
  });
  ioBtns.append(exportBtn, importBtn);
  ioBox.append(ioText, ioBtns);
  ioDetails.append(ioSummary, ioBox);
  root.append(overview, modeGrp, logDetails, rulesDetails, ioDetails);
  // 首次构建即渲染；后续事件驱动
  renderPending({ count: 0, items: [] });
  renderAll();
  document.addEventListener('mcb:aa-pending', onPending);
  document.addEventListener('mcb:aa-scan', onScan);
  window.addEventListener('storage', onScan);
  sync();
  return {
    controls: root,
    sync: () => {
      sync();
      renderAll();
    },
    dispose: () => {
      document.removeEventListener('mcb:aa-pending', onPending);
      document.removeEventListener('mcb:aa-scan', onScan);
      window.removeEventListener('storage', onScan);
    },
  };
}

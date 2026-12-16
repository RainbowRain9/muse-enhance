// 自动审批 AA7：活动记录上的「信任」与撤销（上游 trust.test.js 纯函数用例搬入）。
// 覆盖：Trust 写入 == Waiting 同卡同作用域、权限类型规则、资格判定（购买 / 已覆盖 / 已见购买类型 /
// 重复 id / 最新行 / 冻结输入）、Undo 精确还原（含「 elsewhere 变更后失效」）、上传行无站点不给信任。
import { describe, expect, it } from 'vitest';
import {
  emptyApprovalState,
  sanitizeApprovalRules,
  UPLOAD_POLICY,
  type ApprovalLogEntry,
  type ApprovalRules,
  type WaitingItem,
} from '../src/config/approval-rules';
import { cardKey, isPurchase, parseCard as parse } from '../src/features/auto-approve/labels';
import { addActionRule, ruleChange } from '../src/core/approval-store';
import {
  boughtType,
  covered,
  eligible,
  offers,
  picks,
  rowStates,
  trustPlan,
  trustable,
  undoPatch,
  type TrustChange,
} from '../src/features/auto-approve/trust';

const POST = 'connector.example.post.create';
const SITE_POLICY = 'connector.example.site.open';
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// The Waiting-list input content.js freezes on a card's waiting row
const inputOf = (c: { host?: string; chat?: string; action?: string; policy?: string; site?: string }) => ({
  key: cardKey(c),
  host: c.host || '',
  chat: c.chat || '',
  action: c.action || '',
  policy: c.policy || '',
  site: c.site || '',
});

// A card as content.js reads it, and the two records it leaves: the Waiting item and the log row
function card(kind: 'website' | 'action' | 'upload', chat: string, extra: Partial<ApprovalLogEntry> = {}) {
  const from = chat ? ` This task is from ${chat}.` : '';
  const [text, policy, site] = {
    website: [`Access shop.a.example?${from}`, SITE_POLICY, ''],
    action: [`Post to Example?${from}`, POST, ''],
    upload: [`Upload a file to files.b.example?${from}`, UPLOAD_POLICY, 'files.b.example'],
  }[kind];
  const c = {
    ...parse(text, '', policy, site),
    approvalId: `appr-test-${kind}`,
    approvalPolicy: policy,
    approvalHost: '',
    purchase: false as const,
    mixed: false,
  };
  const key = cardKey(c);
  const item: WaitingItem = {
    key,
    host: c.host,
    chat: c.chat,
    title: c.title,
    action: c.action,
    policy: c.policy,
    site: c.site,
    approvalId: c.approvalId,
    approvalPolicy: policy,
    approvalHost: '',
    purchase: false,
    mixed: false,
    ts: 1000,
  };
  const row: ApprovalLogEntry = {
    ts: 1000,
    key,
    host: c.host,
    chat: c.chat,
    title: c.title,
    action: c.action,
    approvalId: c.approvalId,
    policy,
    approvalHost: '',
    purchase: false,
    mixed: false,
    site: c.site,
    result: 'handled',
    waitingInput: inputOf(item),
    ...extra,
  };
  return { item, row };
}

const KINDS = ['website', 'action', 'upload'] as const;
const rule = (id: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  chats: [],
  on: true,
  ...extra,
});
// Starting settings none of which covers Chat A or an unknown chat
const START: Record<string, ApprovalRules> = {
  none: { sites: [], chats: [], actions: [] },
  disabled: sanitizeApprovalRules({
    sites: [rule('s1', { host: 'shop.a.example', sub: false, on: false })],
    actions: [
      rule('a1', { title: 'Post to Example', policy: POST, on: false }),
      rule('a2', {
        title: 'Upload a file to files.b.example',
        policy: UPLOAD_POLICY,
        site: 'files.b.example',
        on: false,
      }),
    ],
  }),
  otherChats: sanitizeApprovalRules({
    sites: [rule('s1', { host: 'shop.a.example', sub: false, chats: ['Chat B'] })],
    actions: [
      rule('a1', { title: 'Post to Example', policy: POST, chats: ['Chat B'] }),
      rule('a2', {
        title: 'Upload a file to files.b.example',
        policy: UPLOAD_POLICY,
        site: 'files.b.example',
        chats: ['Chat B'],
      }),
    ],
  }),
  subdomain: sanitizeApprovalRules({
    sites: [
      rule('s1', { host: 'a.example', sub: true, chats: ['Chat B'] }),
      rule('s2', { host: 'www.shop.a.example', sub: true, on: false }),
    ],
    actions: [rule('a2', { title: 'Upload', policy: UPLOAD_POLICY, site: 'b.example', sub: true, chats: ['Chat B'] })],
  }),
  policyRule: sanitizeApprovalRules({
    sites: [rule('s1', { host: 'b.example', sub: false })],
    actions: [
      rule('a1', { title: 'Old post title', policy: POST, chats: ['Chat B'] }),
      rule('a2', { title: 'Old upload title', policy: UPLOAD_POLICY, site: 'files.b.example', chats: ['Chat B'] }),
      rule('a3', { title: 'Post to Example', on: false }),
    ],
  }),
};
// What Trust on an action or upload row saves: a rule with no title, for the row's permission type (and
// upload site) in the picked chats. With nothing to merge into, every START fixture just gains it
const permissionRule = (row: ApprovalLogEntry, pick: 'any' | 'only', id = 'NEW'): Record<string, unknown> => ({
  id,
  title: '',
  policy: row.waitingInput!.policy,
  ...(row.waitingInput!.site && { site: row.waitingInput!.site }),
  chats: pick === 'only' ? [row.chat] : [],
  on: true,
});
const judge = (
  rules: ApprovalRules,
  over: { mode?: string; includeActions?: boolean } = {},
): ApprovalRules & { mode: string; includeActions: boolean } => ({
  ...rules,
  mode: over.mode ?? (rules as { mode?: string }).mode ?? 'trusted',
  includeActions: over.includeActions ?? (rules as { includeActions?: boolean }).includeActions ?? false,
});
const waitingScope = (row: ApprovalLogEntry, pick: 'any' | 'only'): string =>
  row.host ? (pick === 'only' ? 'siteChat' : 'site') : pick === 'only' ? 'actionChat' : 'action';

// Rule ids made by the click are random; any id not in the starting settings reads as NEW
function normalize(patch: ApprovalRules, start: Partial<ApprovalRules>): ApprovalRules {
  const known = new Set([...(start.sites ?? []), ...(start.actions ?? []), ...(start.chats ?? [])].map((r) => r.id));
  // 部分补丁（如 ruleChange 只带 sites）补全三键，保留规则不会被误判成删除
  const out = plain(patch);
  for (const list of ['sites', 'actions', 'chats'] as const) if (!Array.isArray(out[list])) out[list] = [];
  for (const list of ['sites', 'actions', 'chats'] as const)
    for (const r of out[list] ?? []) if (!known.has(r.id)) r.id = 'NEW';
  return out;
}

describe('Trust 计划与 Waiting 写入一致（上游 trust.test.js）', () => {
  it('the pure plan matches what the pages write（上游同式：网站行 = Waiting 写入，操作/上传行 = 权限类型规则）', () => {
    for (const kind of KINDS) {
      for (const [name, start] of Object.entries(START)) {
        const { item, row } = card(kind, 'Chat A');
        for (const pick of ['any', 'only'] as const) {
          const plan = trustPlan(judge(start), row, pick, []);
          const expected =
            kind === 'website'
              ? ruleChange(judge(start), item, waitingScope(row, pick))
              : {
                  actions: addActionRule(start.actions, '', {
                    chat: pick === 'only' ? 'Chat A' : '',
                    policy: item.policy,
                    site: item.site,
                  }),
                };
          expect(plan, `${kind} ${name} ${pick}`).toBeTruthy();
          expect(normalize(plan!.patch as ApprovalRules, start)).toEqual(normalize(expected as ApprovalRules, start));
        }
      }
    }
  });

  it('each click changes exactly one rule and Undo puts back exactly that rule', () => {
    for (const [name, start] of Object.entries(START)) {
      for (const kind of KINDS) {
        const { row } = card(kind, 'Chat A');
        const plan = trustPlan(judge(start), row, 'only', []);
        if (!plan?.change) continue;
        void ruleChange;
        const rawPatch = plan.patch as ApprovalRules;
        const after = { ...plain(start), ...plain(rawPatch) } as ApprovalRules; // 部分补丁只在所列清单内生效
        const canon = (r: unknown): string =>
          JSON.stringify(
            Object.keys(r as object)
              .sort()
              .map((k) => [k, (r as Record<string, unknown>)[k]]),
          );
        // 恰好一条规则发生变化（canon 比较，规避键序）
        const changed: TrustChange[] = [];
        for (const list of ['sites', 'actions', 'chats'] as const) {
          if (!(list in (rawPatch as unknown as Record<string, unknown>))) continue; // 部分补丁不动其他清单
          const beforeList = start[list] ?? [];
          const afterList = after[list] ?? [];
          const beforeById = new Map(beforeList.map((r) => [r.id, r]));
          for (const r of afterList) {
            const prev = beforeById.get(r.id);
            if (!prev) changed.push({ key: row.key, list, id: r.id, prev: null, after: r });
            else if (canon(prev) !== canon(r)) changed.push({ key: row.key, list, id: r.id, prev, after: r });
          }
          for (const r of beforeList)
            if (!afterList.some((x) => x.id === r.id))
              changed.push({ key: row.key, list, id: r.id, prev: r, after: r });
        }
        expect(changed.length, `${name}/${kind}`).toBe(1);
        // Undo 精确还原（undo 认 rawPatch 里的原 id）
        const undo = undoPatch(rawPatch, plan.change)!;
        const restored = normalize({ ...plain(start), ...after, ...undo } as ApprovalRules, start);
        expect(restored).toEqual(normalize(start, start));
      }
    }
  });

  it('Undo does nothing once that rule changed elsewhere', () => {
    const start = START.none;
    const { row } = card('website', '');
    const plan = trustPlan(judge(start), row, 'any', [])!;
    const after = plan.patch as ApprovalRules;
    const tampered: ApprovalRules = { ...after, sites: after.sites.map((r) => ({ ...r, chats: ['Chat B'] })) };
    expect(undoPatch(tampered, plan.change!)).toBeNull();
  });

  it('Undo of a rule the click added removes it, and leaves rules added elsewhere since', () => {
    const start = START.none;
    const { row } = card('website', '');
    const plan = trustPlan(judge(start), row, 'any', [])!;
    const after = plan.patch as ApprovalRules;
    const extra: ApprovalRules = { ...after, chats: [{ id: 'c-added-later', name: 'Chat C', on: true }] };
    const undo = undoPatch(extra, plan.change!)!;
    const restored = { ...extra, ...undo } as ApprovalRules;
    expect(restored.sites).toEqual([]);
    expect(restored.chats.map((c) => c.id)).toEqual(['c-added-later']);
  });
});

describe('Trust 资格判定（上游 trust.test.js）', () => {
  const start = START.none;
  const settings = judge(start);

  it('rows of every result offer Trust while the card would still ask', () => {
    for (const result of ['allowed', 'pending', 'handled'] as const) {
      const { row } = card('website', '', { result });
      expect(trustable(settings, row, [])).toBe(true);
    }
  });

  it('only rows muse data read as no purchase offer Trust; unknown purchase state offers nothing', () => {
    const { row } = card('website', '');
    expect(trustable(settings, row, [])).toBe(true);
    expect(trustable(settings, { ...row, purchase: null }, [])).toBe(false);
    expect(trustable(settings, { ...row, purchase: undefined }, [])).toBe(false);
  });

  it('purchase rows offer nothing, by muse flag or by wording', () => {
    const flagged = card('website', '').row;
    expect(trustable(settings, { ...flagged, purchase: true }, [])).toBe(false);
    const wording = {
      ...card('action', '').row,
      action: 'Place an order',
      title: 'Place an order',
      waitingInput: { ...card('action', '').row.waitingInput!, action: 'Place an order' },
    };
    expect(isPurchase(wording as never)).toBe(true);
    expect(trustable(settings, wording, [])).toBe(false);
  });

  it('Allow everything covers website and upload rows, and action rows only with includeActions', () => {
    const all = { ...START.none, mode: 'all', includeActions: false } as ApprovalRules & {
      mode: string;
      includeActions: boolean;
    };
    expect(covered(judge(all), card('website', '').row)).toBe(true);
    expect(covered(judge(all), card('upload', '').row)).toBe(true);
    expect(covered(judge(all), card('action', '').row)).toBe(false);
    expect(covered(judge(START.none, { mode: 'all', includeActions: true }), card('action', '').row)).toBe(true);
  });

  it('rows a rule already covers offer nothing', () => {
    const { row } = card('website', '');
    const covered = { ...START.none, sites: [{ id: 's', host: 'shop.a.example', sub: false, chats: [], on: true }] };
    expect(trustable(covered, row, [])).toBe(false);
  });

  it('only the newest row of a card offers Trust', () => {
    const newest = card('website', '').row;
    const older = { ...newest, ts: 500 };
    const log = [newest, older];
    const offered = offers(settings, log, []);
    expect(offered.has(newest)).toBe(true);
    expect(offered.has(older)).toBe(false);
  });

  it('rows without what the Waiting list needs offer nothing; frozen input required', () => {
    expect(trustable(settings, { ...card('website', '').row, waitingInput: undefined }, [])).toBe(false);
    expect(trustable(settings, { ...card('website', '').row, inputChanged: true }, [])).toBe(false);
    expect(
      trustable(
        settings,
        { ...card('website', '').row, waitingInput: { ...card('website', '').row.waitingInput!, key: 'other|' } },
        [],
      ),
    ).toBe(false);
  });

  it('the rule comes from the frozen input, not from what the row logged later', () => {
    // The row's logged title differs from what Waiting showed; the rule has no title either way
    const { row } = card('action', 'Chat A');
    const later = { ...row, title: 'Share document', action: 'Share document' };
    for (const pick of ['any', 'only'] as const) {
      const plan = trustPlan(judge(START.none), later, pick, [])!;
      expect(normalize(plan.patch as ApprovalRules, {})).toEqual({
        sites: [],
        chats: [],
        actions: [permissionRule(row, pick)],
      });
    }
    // A logged policy that is not the input's offers nothing
    expect(offers(settings, [{ ...row, policy: 'connector.example.publish' }], []).size).toBe(0);
    // A website row's logged policy never reaches the rule; the input has none
    const site = card('website', 'Chat A').row;
    const plan = trustPlan(judge(START.none), { ...site, policy: 'connector.example.publish' }, 'any', [])!;
    expect(Object.keys(plan.patch)).toEqual(['sites']);
  });

  it('an upload row without a site offers nothing and saves no site-less rule', () => {
    const { row } = card('upload', '');
    const noSite = { ...row, site: '', waitingInput: { ...row.waitingInput!, site: '' } };
    expect(eligible(noSite)).toBe(false);
    expect(trustPlan(settings, noSite, 'any', [])).toBeNull();
  });

  it('a list with duplicate rule ids gets no Trust on rows that would change it', () => {
    const dup: ApprovalRules = {
      sites: [
        { id: 'd', host: 'a.example', sub: false, chats: [], on: true },
        { id: 'd', host: 'b.example', sub: false, chats: [], on: true },
      ],
      chats: [],
      actions: [],
    };
    expect(trustable(dup, card('website', '').row, [])).toBe(false);
    expect(trustable(dup, card('action', '').row, [])).toBe(true);
  });

  it('a row from an unknown chat offers Any chat only; known chats get both', () => {
    expect(picks(card('website', '').row)).toEqual(['any']);
    expect(picks(card('website', 'Chat A').row)).toEqual(['any', 'only']);
  });

  it('boughtType: 行自身或冻结输入的权限类型见过购买即不可信', () => {
    const { row } = card('action', '');
    expect(boughtType(row, [POST])).toBe(true);
    expect(boughtType(row, [row.waitingInput!.policy])).toBe(true);
    expect(boughtType(row, ['connector.other'])).toBe(false);
  });

  it('Undo lasts until the next Trust click on the page（lastChange 覆盖语义由调用方持有，此处验证 undo 只认一次快照）', () => {
    const { row } = card('website', '');
    const plan = trustPlan(judge(START.none), row, 'any', [])!;
    const first = plan.change!;
    const undo = undoPatch(plan.patch as ApprovalRules, first)!;
    // 第二次信任后旧 change 的 after 不再匹配 → undo 失效
    const second = {
      ...plan.patch,
      sites: (plan.patch as ApprovalRules).sites.map((r) => ({ ...r, chats: ['Chat C'] })),
    } as ApprovalRules;
    expect(undoPatch(second, first)).toBeNull();
    expect(undoPatch(plan.patch as ApprovalRules, first)).toEqual(undo);
  });

  it('rowStates：已信任行显示 Trusted（首行才有 Undo），purchase 同键行永不显示', () => {
    const { row } = card('website', '');
    const plan = trustPlan(judge(START.none), row, 'any', [])!;
    const after = plan.patch as ApprovalRules;
    const purchaseRow: ApprovalLogEntry = { ...row, result: 'pending', purchase: true };
    const states = rowStates(judge(after), [purchaseRow, row], [purchaseRow, row], { last: plan.change });
    expect(states.get(purchaseRow)?.state).not.toBe('trusted');
    expect(states.get(row)?.state).toBe('trusted');
    expect(states.get(row)?.undo).toBe(true);
  });

  it('emptyApprovalState 形状仍是信任判定的默认输入（冒烟）', () => {
    expect(trustable(settings, card('website', '').row, emptyApprovalState().purchasePolicies)).toBe(true);
  });
});

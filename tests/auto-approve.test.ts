// 自动审批 AA1：上游 1.6.0（homieyangg/muse-auto-approve，MIT）测试样例逐条搬入 +
// 本仓库属性测试门禁（购买永不放行 / 无数据答案非网站卡不放行 / 按钮三元组白名单 /
// trusted 未命中不放行 / all 含操作门 / 清洗幂等）+ 存储往返与损坏隔离 + 产物无点击 canary。
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cleanText,
  emptyApprovalState,
  LOG_LIMIT,
  normalizeHost,
  permissionRule,
  sanitizeApprovalRules,
  sanitizeApprovalState,
  UPLOAD_POLICY,
  type ActionRule,
  type ApprovalLogEntry,
  type ApprovalRules,
  type ApprovalState,
} from '../src/config/approval-rules';
import { ALL_CONFIG_KEYS, APPROVAL_DEFAULTS, DEFAULTS, sanitizeConfigPatch } from '../src/config/defaults';
import {
  addActionRule,
  addChatRule,
  addSiteRule,
  APPROVAL_RULES_KEY,
  APPROVAL_STATE_KEY,
  clampLog,
  isTrusted,
  markConflicts,
  mergePending,
  ruleChange,
  saveApprovalRules,
  saveApprovalState,
  loadApprovalRules,
  loadApprovalState,
  watchApprovalSync,
} from '../src/core/approval-store';
import { onSaveError } from '../src/core/storage';
import {
  canAutoApprove,
  clickTarget,
  combinePurchase,
  optionRole,
  pickAllowButtons,
  samePick,
  takesTextRules,
  type ApprovalPolicy,
  type ButtonCandidate,
  type OptionKinded,
} from '../src/features/auto-approve/decide';
import {
  ALWAYS_RE,
  APPROVALS_TAB_RE,
  CONTEXT_RE,
  DENY_RE,
  isPurchase,
  ONCE_RE,
  parseCard,
  cardKey,
  type ApprovalCardInfo,
} from '../src/features/auto-approve/labels';
import { arb, forAll } from './pbt';

// 上游 shared.js 的 SETTINGS_DEFAULTS（1.6.0，共用判定的语义来源）；lang 属上游 UI，本项目中文单语不带。
const UPSTREAM_SETTINGS_DEFAULTS = {
  enabled: true,
  mode: 'trusted',
  preferAlways: true,
  openBackground: true,
  includeActions: false,
};
const settingsWith = (patch: Partial<ApprovalPolicy> = {}): ApprovalPolicy => ({
  sites: [],
  chats: [],
  actions: [],
  mode: 'trusted',
  includeActions: false,
  ...patch,
});
const ALLOW_ALL = settingsWith({ mode: 'all', includeActions: true });
const actionCard = (title: string, policy = '', over: Partial<Parameters<typeof canAutoApprove>[1]> = {}) => ({
  ...parseCard(`${title}? Deny`),
  policy,
  purchase: false,
  ...over,
});
const uploadCard = (site: string, chat = 'Chat A') => ({
  ...parseCard('Upload a file? Deny', '', UPLOAD_POLICY, site),
  chat,
});
const siteCard = (purchase: boolean | null | undefined) => ({ ...parseCard('Access example.com? Deny'), purchase });
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const rule = (id: string, extra: Partial<ActionRule> = {}): ActionRule => ({
  id,
  title: '',
  chats: [],
  on: true,
  ...extra,
});
const POST = 'connector.example.post.create';
const SEND = 'connector.example.message.send';

// ---- detection.test.js：四语按钮文案 ----

describe('按钮文案正则（上游 detection.test.js 样例）', () => {
  it('日语允许文案', () => {
    expect('許可する').toMatch(ONCE_RE);
    expect('許可').toMatch(ONCE_RE);
    expect('一度だけ許可').toMatch(ONCE_RE);
    expect('1回だけ許可').toMatch(ONCE_RE);
    expect('常に許可').toMatch(ALWAYS_RE);
    expect('常に許可する').toMatch(ALWAYS_RE);
    expect('このサイトへのアップロードを常に許可').toMatch(ALWAYS_RE);
    expect('example.comを常に許可').toMatch(ALWAYS_RE);
    expect('example.comに対して常に許可').toMatch(ALWAYS_RE);
    expect('このコネクターを常に許可').toMatch(ALWAYS_RE);
    expect('このサイトで常に許可').toMatch(ALWAYS_RE);
    // コネクター全体を許可する広い操作は、英語・中国語と同じく自動では選ばない
    expect('すべてを常に許可').not.toMatch(ALWAYS_RE);
    expect('すべてを常に許可する').not.toMatch(ALWAYS_RE);
    expect('GitHubのすべてのメソッドを常に許可').not.toMatch(ALWAYS_RE);
  });

  it('日语拒绝文案绝不读成允许', () => {
    expect('許可しない').toMatch(DENY_RE);
    expect('承認しない').toMatch(DENY_RE);
    expect('このサイトを許可しない').toMatch(DENY_RE);
    expect('このタスクを承認しない').toMatch(DENY_RE);
    expect('却下').toMatch(DENY_RE);
    expect('拒否する').toMatch(DENY_RE);

    expect('許可しない').not.toMatch(ONCE_RE);
    expect('許可しない').not.toMatch(ALWAYS_RE);
    expect('常に許可しない').not.toMatch(ALWAYS_RE);
    expect('常に許可済み').not.toMatch(ALWAYS_RE);
    expect('このサイトへのアップロードを常に許可しない').not.toMatch(ALWAYS_RE);
    expect('このタスクを承認しない').not.toMatch(ALWAYS_RE);

    // 通常のダイアログのキャンセルを拒否ボタンと誤認しない
    expect('キャンセル').not.toMatch(DENY_RE);
    expect('やめる').not.toMatch(DENY_RE);
  });

  it('英文与中文文案继续可用', () => {
    expect('Allow').toMatch(ONCE_RE);
    expect('Allow once').toMatch(ONCE_RE);
    expect('Always allow').toMatch(ALWAYS_RE);
    expect('Allow always').toMatch(ALWAYS_RE);
    expect("Don't send").toMatch(DENY_RE);
    expect('允許').toMatch(ONCE_RE);
    expect('一律允許').toMatch(ALWAYS_RE);
    expect('拒絕').toMatch(DENY_RE);
    expect('允许').toMatch(ONCE_RE);
    expect('拒绝').toMatch(DENY_RE);
  });

  it('日语卡通过网站/操作语境检查', () => {
    expect('example.com にアクセスしますか？').toMatch(CONTEXT_RE);
    expect('Renにexample.comへのアクセスを許可しますか？').toMatch(CONTEXT_RE);
    expect('GitHub の List issues on GitHub を許可しますか？').toMatch(CONTEXT_RE);
    expect('ブラウザの権限を確認しますか？').toMatch(CONTEXT_RE);
    expect('このチャットを削除しますか？').not.toMatch(CONTEXT_RE);
    // 中国語でもよく使う語なので、フォールバック判定を広げない
    expect('外部').not.toMatch(CONTEXT_RE);
  });

  it('审批页签按钮', () => {
    expect('承認').toMatch(APPROVALS_TAB_RE);
    expect('承認待ち').toMatch(APPROVALS_TAB_RE);
    expect('許可').not.toMatch(APPROVALS_TAB_RE);
  });
});

// ---- detection.test.js：parseCard 样例 ----

describe('parseCard（上游样例逐条）', () => {
  it('日语网站卡解析出 host 与标题', () => {
    const card = parseCard('example.com にアクセスしますか？');
    expect(card.host).toBe('example.com');
    expect(card.action).toBe('');
    expect(card.policy).toBe('');
    expect(card.title).toBe('example.com にアクセスしますか');

    const live = parseCard('Renにexample.comへのアクセスを許可しますか？');
    expect(live.host).toBe('example.com');
    expect(live.action).toBe('');
  });

  it('日语上传卡保留目标站点', () => {
    const card = parseCard(
      'RenにBrowserを使用してこのファイルをアップロードを許可しますか？',
      '',
      UPLOAD_POLICY,
      'tumblr.com',
    );
    expect(card.host).toBe('');
    expect(card.site).toBe('tumblr.com');
    expect(card.action).toBe('RenにBrowserを使用してこのファイルをアップロードを許可しますか');
  });

  it('日语 GitHub 操作卡按操作解析', () => {
    const card = parseCard('GitHub の List issues on GitHub を実行しますか？', '', 'connector.github.issues.list');
    expect(card.host).toBe('');
    expect(card.action).toBe('GitHub の List issues on GitHub を実行しますか');
    expect(card.policy).toBe('connector.github.issues.list');
    expect(isPurchase(card)).toBe(false);
  });

  it('日语会话来源被记住', () => {
    expect(parseCard('このタスクは「毎朝の確認」からのものです。example.com にアクセスしますか？').chat).toBe(
      '毎朝の確認',
    );
    expect(
      parseCard('このタスクはサイドチャット「毎朝の確認」から来ています。example.com にアクセスしますか？').chat,
    ).toBe('毎朝の確認');
  });

  it('日语购买卡保持手动', () => {
    expect(isPurchase(parseCard('この注文を確定しますか？'))).toBe(true);
    expect(isPurchase(parseCard('この商品を購入しますか？'))).toBe(true);
    expect(isPurchase(parseCard('決済に進みますか？'))).toBe(true);
    expect(isPurchase(parseCard('掃除を予約する'))).toBe(false);
  });

  it('cleanText 与 normalizeHost（上游语义：不可见字符、URL、尾点、通配前缀）', () => {
    expect(cleanText('  a\u2066b\u2069c  ')).toBe('abc');
    expect(normalizeHost('https://Example.COM:443/path?q=1')).toBe('example.com');
    expect(normalizeHost('*.example.com')).toBe('example.com');
    expect(normalizeHost('example.com.')).toBe('example.com');
    expect(normalizeHost('not a host')).toBe('');
    expect(normalizeHost('')).toBe('');
  });
});

// ---- purchase.test.js：购买识别与硬否决 ----

describe('isPurchase（上游 purchase.test.js 样例）', () => {
  it('isPurchase 只认文案，语言无关的数据标记优先', () => {
    const card = parseCard('Möchtest du die Bestellung bei shop.example abschließen? Ablehnen');
    expect(isPurchase(card)).toBe(false);
    expect(isPurchase({ ...card, purchase: true })).toBe(true);
    expect(isPurchase({ ...card, host: 'shop.example', purchase: true })).toBe(true);
  });

  it('没有标记时回退到文案', () => {
    expect(isPurchase(parseCard('Place an order on Amazon? Deny'))).toBe(true);
    expect(isPurchase(parseCard('要在 Gmail 傳送郵件嗎？ 不要傳送'))).toBe(false);
  });
});

describe('canAutoApprove（上游 purchase.test.js 样例）', () => {
  it('数据标记为购买的卡永不自动放行', () => {
    const a = actionCard('Bestellung bei shop.example abschließen', '', { purchase: true });
    expect(canAutoApprove(ALLOW_ALL, a, false)).toBe(false);
    expect(canAutoApprove(ALLOW_ALL, siteCard(true), false)).toBe(false);
  });

  it('购买状态未知的操作卡即使被信任也拒绝', () => {
    const card = actionCard('Bestellung bei shop.example abschließen', '', { purchase: null });
    const trusted = settingsWith({
      mode: 'all',
      includeActions: true,
      actions: [{ id: 'x', title: card.action, chats: [], on: true }],
    });
    expect(canAutoApprove(ALLOW_ALL, card, false)).toBe(false);
    expect(canAutoApprove(trusted, card, false)).toBe(false);
    expect(canAutoApprove(ALLOW_ALL, { ...card, purchase: false }, false)).toBe(true);
  });

  it('购买状态未知的网站卡照常规则', () => {
    expect(canAutoApprove(ALLOW_ALL, siteCard(null), false)).toBe(true);
    expect(canAutoApprove(settingsWith(), siteCard(null), false)).toBe(false);
    const upload = { ...parseCard('Upload a file? Deny', '', UPLOAD_POLICY, 'tmpfiles.org'), purchase: null };
    expect(canAutoApprove(settingsWith({ mode: 'all' }), upload, false)).toBe(true);
  });

  it('仅此一次对任何购买状态都放行', () => {
    for (const purchase of [true, false, null])
      expect(canAutoApprove(settingsWith(), actionCard('x', '', { purchase }), true)).toBe(true);
  });

  it('combinePurchase：true 胜过 null，null 胜过 false，全 false 才是 false', () => {
    expect(combinePurchase([true, null])).toBe(true);
    expect(combinePurchase([null, true])).toBe(true);
    expect(combinePurchase([false, true])).toBe(true);
    expect(combinePurchase([null, false])).toBe(null);
    expect(combinePurchase([false, null])).toBe(null);
    expect(combinePurchase([false, false])).toBe(false);
    expect(combinePurchase([false])).toBe(false);
    expect(combinePurchase([null])).toBe(null);
  });
});

// ---- permission-rule.test.js：权限类型规则的匹配 / 合并 / 清洗 ----

describe('权限类型规则匹配（上游 permission-rule.test.js 样例）', () => {
  it('按权限类型匹配、绝不按标题', () => {
    const settings = settingsWith({ actions: [rule('p', { policy: POST })] });
    expect(isTrusted(settings, actionCard('Post to Example', POST))).toBe(true);
    expect(isTrusted(settings, actionCard('Anything else entirely', POST))).toBe(true);
    expect(isTrusted(settings, actionCard('Post to Example', SEND))).toBe(false);
    expect(isTrusted(settings, actionCard('Post to Example', ''))).toBe(false);
    expect(isTrusted(settings, actionCard('', POST))).toBe(false);
    expect(isTrusted(settings, actionCard('', ''))).toBe(false);
    // Website cards go by site rules only
    expect(isTrusted(settings, { host: 'a.example', chat: 'Chat A', action: '', policy: POST, site: '' })).toBe(false);
    expect(
      isTrusted(settingsWith({ actions: [rule('p', { policy: POST, on: false })] }), actionCard('Post', POST)),
    ).toBe(false);
  });

  it('既无标题也无权限类型的规则什么都不匹配', () => {
    const settings = settingsWith({ actions: [rule('x')] });
    for (const c of [actionCard('', ''), actionCard('', POST), actionCard('Post', ''), actionCard('Post', POST)]) {
      expect(isTrusted(settings, c)).toBe(false);
    }
  });

  it('上传权限类型规则匹配同站点（www 等价），其余不匹配', () => {
    const settings = settingsWith({ actions: [rule('u', { policy: UPLOAD_POLICY, site: 'files.b.example' })] });
    expect(isTrusted(settings, uploadCard('files.b.example'))).toBe(true);
    expect(isTrusted(settings, uploadCard('www.files.b.example'))).toBe(true);
    expect(isTrusted(settings, uploadCard('x.files.b.example'))).toBe(false);
    expect(isTrusted(settings, uploadCard('b.example'))).toBe(false);
    expect(isTrusted(settings, uploadCard('other.example'))).toBe(false);
    expect(isTrusted(settings, uploadCard(''))).toBe(false);
    expect(isTrusted(settings, actionCard('Upload a file', POST, { site: 'files.b.example' }))).toBe(false);
  });

  it('权限类型规则遵守会话限定', () => {
    const only = settingsWith({ actions: [rule('p', { policy: POST, chats: ['Chat A'] })] });
    expect(isTrusted(only, actionCard('Post', POST, { chat: 'Chat A' }))).toBe(true);
    expect(isTrusted(only, actionCard('Post', POST, { chat: 'Chat B' }))).toBe(false);
    expect(isTrusted(only, actionCard('Post', POST, { chat: '' }))).toBe(false);
    const any = settingsWith({ actions: [rule('p', { policy: POST })] });
    for (const chat of ['Chat A', 'Chat B', '']) expect(isTrusted(any, actionCard('Post', POST, { chat }))).toBe(true);
  });

  it('权限类型规则放不过购买或无购买答案的操作卡', () => {
    const settings = settingsWith({ actions: [rule('p', { policy: POST })] });
    expect(canAutoApprove(settings, actionCard('Post', POST), false)).toBe(true);
    expect(canAutoApprove(settings, actionCard('Post', POST, { purchase: true }), false)).toBe(false);
    expect(canAutoApprove(settings, actionCard('Post', POST, { purchase: null }), false)).toBe(false);
    expect(canAutoApprove(settings, actionCard('Place an order', POST), false)).toBe(false);
  });

  it('日语操作规则按权限类型匹配（detection.test.js）', () => {
    const settings = settingsWith({
      actions: [{ id: 'a1', title: '何かのアクション', policy: 'connector.github.issues.list', chats: [], on: true }],
    });
    expect(
      isTrusted(
        settings,
        parseCard('GitHub の List issues on GitHub を実行しますか？', '', 'connector.github.issues.list'),
      ),
    ).toBe(true);
  });
});

const START_LISTS: Record<string, ActionRule[]> = {
  none: [],
  titled: [rule('a1', { title: 'Post to Example', policy: POST, chats: ['Chat B'] })],
  titledOff: [rule('a1', { title: 'Post to Example', policy: POST, on: false })],
  legacy: [rule('a1', { title: 'Post to Example' })],
  otherPolicy: [rule('a1', { title: 'Send a message', policy: SEND }), rule('p2', { policy: SEND, chats: ['Chat B'] })],
  permission: [rule('p1', { policy: POST, chats: ['Chat B'] })],
  permissionOff: [rule('p1', { policy: POST, chats: ['Chat B'], on: false })],
  upload: [
    rule('a2', { title: 'Upload a file', policy: UPLOAD_POLICY, site: 'files.b.example', chats: ['Chat B'] }),
    rule('u1', { policy: UPLOAD_POLICY, site: 'files.b.example', sub: true, on: false }),
  ],
};
// 新规则的 id 是随机的，对照时归一成 NEW
const ids = (list: ActionRule[]) => plain(list).map((r) => ({ ...r, id: /^[a-z]\d$/.test(r.id) ? r.id : 'NEW' }));

describe('权限类型规则合并（上游 permission-rule.test.js 的 EXPECTED 表）', () => {
  const NEW = (extra: Partial<ActionRule> = {}): ActionRule => ({
    id: 'NEW',
    title: '',
    policy: POST,
    chats: [],
    on: true,
    ...extra,
  });
  const EXPECTED: Record<string, { any: ActionRule[]; only: ActionRule[] }> = {
    none: { any: [NEW()], only: [NEW({ chats: ['Chat A'] })] },
    // Titled rules with the same policy, on or off, and title-only rules are never touched
    titled: { any: [...START_LISTS.titled, NEW()], only: [...START_LISTS.titled, NEW({ chats: ['Chat A'] })] },
    titledOff: { any: [...START_LISTS.titledOff, NEW()], only: [...START_LISTS.titledOff, NEW({ chats: ['Chat A'] })] },
    legacy: { any: [...START_LISTS.legacy, NEW()], only: [...START_LISTS.legacy, NEW({ chats: ['Chat A'] })] },
    otherPolicy: {
      any: [...START_LISTS.otherPolicy, NEW()],
      only: [...START_LISTS.otherPolicy, NEW({ chats: ['Chat A'] })],
    },
    // The same permission type: "Any" clears its chat limit, "Only" adds the chat
    permission: {
      any: [rule('p1', { policy: POST })],
      only: [rule('p1', { policy: POST, chats: ['Chat B', 'Chat A'] })],
    },
    // Off: back on with the picked chats only, not the ones it had
    permissionOff: { any: [rule('p1', { policy: POST })], only: [rule('p1', { policy: POST, chats: ['Chat A'] })] },
  };

  it('权限类型保存只动同权限类型同站点且无标题的规则', () => {
    for (const [name, { any, only }] of Object.entries(EXPECTED)) {
      const actions = START_LISTS[name];
      expect(ids(addActionRule(plain(actions), '', { policy: POST })), `${name} any`).toEqual(any);
      expect(ids(addActionRule(plain(actions), '', { policy: POST, chat: 'Chat A' })), `${name} only`).toEqual(only);
    }
  });

  it('空标题绝不按标题合并（上游 1.5.0 差异回归）', () => {
    const actions = [rule('p2', { policy: SEND, chats: ['Chat B'] })];
    expect(ids(addActionRule(plain(actions), '', { policy: POST, chat: 'Chat A' }))).toEqual([
      actions[0],
      { id: 'NEW', title: '', policy: POST, chats: ['Chat A'], on: true },
    ]);
  });

  it('上传权限类型保存只合并到同站点且无子域、无标题的规则', () => {
    const actions = START_LISTS.upload;
    const added = addActionRule(plain(actions), '', { policy: UPLOAD_POLICY, site: 'files.b.example', chat: 'Chat A' });
    expect(ids(added)).toEqual([
      ...actions,
      { id: 'NEW', title: '', policy: UPLOAD_POLICY, site: 'files.b.example', chats: ['Chat A'], on: true },
    ]);
    const exact = [
      rule('u2', { policy: UPLOAD_POLICY, site: 'files.b.example', chats: ['Chat B'] }),
      rule('u3', { policy: UPLOAD_POLICY, site: 'other.example' }),
    ];
    expect(
      ids(addActionRule(plain(exact), '', { policy: UPLOAD_POLICY, site: 'files.b.example', chat: 'Chat A' })),
    ).toEqual([rule('u2', { policy: UPLOAD_POLICY, site: 'files.b.example', chats: ['Chat B', 'Chat A'] }), exact[1]]);
  });

  it('保存后除该权限类型在所选会话外，不新增任何可信', () => {
    const cards: ApprovalCardInfo[] = [];
    for (const chat of ['Chat A', 'Chat B', 'Chat C', '']) {
      for (const [action, policy] of [
        ['Post to Example', POST],
        ['Post to Example', SEND],
        ['Post to Example', ''],
        ['Other', POST],
        ['Send a message', SEND],
        ['', POST],
      ] as const) {
        cards.push({ ...actionCard(action, policy), chat });
      }
      for (const site of ['files.b.example', 'x.files.b.example', 'other.example'])
        cards.push({ ...uploadCard(site), chat });
    }
    for (const [name, actions] of Object.entries(START_LISTS)) {
      for (const [policy, site] of [
        [POST, ''],
        [UPLOAD_POLICY, 'files.b.example'],
      ] as const) {
        for (const chat of ['', 'Chat A']) {
          const before = settingsWith({ actions: plain(actions) });
          const after = settingsWith({ actions: addActionRule(plain(actions), '', { policy, site, chat }) });
          for (const c of cards) {
            if (isTrusted(before, c) || !isTrusted(after, c)) continue;
            const what = `${name} ${policy} "${chat}" -> ${JSON.stringify(c)}`;
            expect(c.policy, what).toBe(policy);
            expect(c.action, what).toBeTruthy();
            if (site) expect(c.site?.replace(/^www\./, ''), what).toBe(site);
            if (chat) expect(c.chat, what).toBe(chat);
          }
        }
      }
    }
  });

  it('有标题的合并按 1.5.0 语义（同站点同标题或同权限类型）', () => {
    const actions = START_LISTS.permission;
    const next = addActionRule(plain(actions), 'Post to Example', { policy: POST, chat: 'Chat A' });
    // 标题不同但权限类型相同 → 合并进权限规则，会话并入
    expect(ids(next)).toEqual([rule('p1', { policy: POST, chats: ['Chat B', 'Chat A'] })]);
  });

  it('addSiteRule / addChatRule / ruleChange 合并与作用域', () => {
    expect(addSiteRule([], 'a.example')).toEqual([
      { id: expect.any(String), host: 'a.example', sub: false, chats: [], on: true },
    ]);
    const again = addSiteRule([{ id: 's1', host: 'a.example', sub: false, chats: [], on: false }], 'a.example', {
      sub: true,
      chat: 'Chat A',
    });
    // 上游语义：合并时传入 chat 只并入已有限定，空限定保持不限会话
    expect(again).toEqual([{ id: 's1', host: 'a.example', sub: true, chats: [], on: true }]);
    expect(
      addSiteRule([{ id: 's2', host: 'a.example', sub: false, chats: ['B'], on: true }], 'a.example', { chat: 'A' }),
    ).toEqual([{ id: 's2', host: 'a.example', sub: false, chats: ['B', 'A'], on: true }]);
    expect(
      addSiteRule([{ id: 's1', host: 'a.example', sub: false, chats: ['B'], on: true }], 'a.example', { chat: '' }),
    ).toEqual([{ id: 's1', host: 'a.example', sub: false, chats: [], on: true }]);
    const chats = addChatRule([{ id: 'c1', name: 'Chat A', on: false }], 'Chat A');
    expect(chats).toEqual([{ id: 'c1', name: 'Chat A', on: true }]);
    expect(addChatRule([], 'Chat B').length).toBe(1);

    const item = { host: 'a.example', chat: 'Chat A', action: '', policy: '', site: '' };
    expect(ruleChange(settingsWith(), item, 'site')).toEqual({
      sites: [{ id: expect.any(String), host: 'a.example', sub: false, chats: [], on: true }],
    });
    expect(ruleChange(settingsWith(), item, 'siteChat')?.sites?.[0].chats).toEqual(['Chat A']);
    const act = { host: '', chat: 'Chat A', action: 'Post', policy: POST, site: '' };
    expect(ruleChange(settingsWith(), act, 'action')?.actions?.[0]).toMatchObject({
      title: 'Post',
      policy: POST,
      chats: [],
    });
    expect(ruleChange(settingsWith(), act, 'actionChat')?.actions?.[0]).toMatchObject({ chats: ['Chat A'] });
    expect(ruleChange(settingsWith(), item, 'once')).toBeNull();
  });
});

describe('sanitizeApprovalRules / sanitizeApprovalState（上游 import/export 样例）', () => {
  it('权限类型规则过导入导出存活；无标题无权限的规则被丢弃', () => {
    const raw = {
      actions: [
        rule('p1', { policy: POST, chats: ['Chat A'] }),
        rule('u1', { policy: UPLOAD_POLICY, site: 'files.b.example' }),
        rule('x1'),
        rule('x2', { policy: '' }),
        rule('x3', { policy: '  ' }),
        rule('x4', { policy: 'connector.a b' }),
        rule('x5', { policy: 'c'.repeat(201) }),
        rule('x6', { policy: UPLOAD_POLICY }),
        rule('x7', { policy: UPLOAD_POLICY, site: 'not a host' }),
        { id: 'x8', policy: POST, chats: [], on: true },
      ],
    };
    const once = sanitizeApprovalRules(raw);
    expect(plain(once.actions)).toEqual([
      { id: 'p1', title: '', policy: POST, on: true, chats: ['Chat A'] },
      { id: 'u1', title: '', policy: UPLOAD_POLICY, site: 'files.b.example', on: true, chats: [] },
    ]);
    const twice = sanitizeApprovalRules(JSON.parse(JSON.stringify(once)));
    expect(plain(twice)).toEqual(plain(once));
  });

  it('旧式导出按上游 1.6.0 语义清洗（站点 URL 形态、截断、非法条目丢弃）', () => {
    const old = {
      sites: [{ id: 's1', host: 'https://www.a.example/x', sub: true, chats: ['Chat A'], on: true }],
      chats: [{ id: 'c1', name: 'Chat A', on: false }, { id: 'c2' }, { id: 'c3', name: '', on: true }],
      actions: [
        { id: 'a1', title: 'Post to Example', chats: [], on: true },
        { id: 'a2', title: 'Send a message', policy: SEND, chats: ['Chat B'], on: false },
        {
          id: 'a3',
          title: 'Upload a file',
          policy: UPLOAD_POLICY,
          site: 'files.b.example',
          sub: true,
          chats: [],
          on: true,
        },
        { id: 'a4', title: 'x'.repeat(130), policy: 'p'.repeat(210), chats: [3, 'Chat A'] },
        { id: 'a5', title: '', chats: [] },
        { id: 'a6', title: 7 },
      ],
    };
    expect(plain(sanitizeApprovalRules(old))).toEqual({
      sites: [{ id: 's1', host: 'www.a.example', sub: true, chats: ['Chat A'], on: true }],
      chats: [{ id: 'c1', name: 'Chat A', on: false }],
      actions: [
        { id: 'a1', title: 'Post to Example', chats: [], on: true },
        { id: 'a2', title: 'Send a message', policy: SEND, chats: ['Chat B'], on: false },
        {
          id: 'a3',
          title: 'Upload a file',
          policy: UPLOAD_POLICY,
          site: 'files.b.example',
          sub: true,
          chats: [],
          on: true,
        },
        { id: 'a4', title: 'x'.repeat(120), policy: 'p'.repeat(200), chats: ['Chat A'], on: true },
      ],
    });
  });

  it('permissionRule 与上游一致：整段权限类型 + 上传须有站点', () => {
    expect(permissionRule({ policy: POST })).toBe(true);
    expect(permissionRule({ policy: 'a b' })).toBe(false);
    expect(permissionRule({ policy: 'c'.repeat(201) })).toBe(false);
    expect(permissionRule({ policy: UPLOAD_POLICY })).toBe(false);
    expect(permissionRule({ policy: UPLOAD_POLICY, site: 'files.b.example' })).toBe(true);
    expect(permissionRule({ policy: UPLOAD_POLICY, site: 'not a host' })).toBe(false);
    expect(permissionRule({})).toBe(false);
  });

  it('state 清洗：合法字段保留、非法丢弃、log 截到 LOG_LIMIT', () => {
    const rows: ApprovalLogEntry[] = Array.from({ length: LOG_LIMIT + 30 }, (_, i) => ({
      ts: i,
      key: `k${i}`,
      result: 'pending' as const,
    }));
    const out = sanitizeApprovalState({
      log: rows,
      allowOnce: ['a', '', 7, { key: 'k', approvalId: 'appr-1', ts: 5 }],
      dismissed: ['d'],
      approvals: 3,
      museChats: ['Chat A', 42],
      unreadable: { count: 2, lastSeen: 123, lang: 'ja', junk: 1 },
      junk: 'x',
    });
    expect(out.log.length).toBe(LOG_LIMIT);
    expect(out.log[0]).toEqual({ ts: 0, key: 'k0', result: 'pending' });
    expect(out.allowOnce).toEqual([{ key: 'k', approvalId: 'appr-1', ts: 5 }]);
    expect(out.dismissed).toEqual(['d']);
    expect(out.approvals).toBe(3);
    expect(out.museChats).toEqual(['Chat A']);
    expect(out.unreadable).toEqual({ count: 2, lastSeen: 123, lang: 'ja' });
    expect(sanitizeApprovalState(null)).toEqual(emptyApprovalState());
    expect(sanitizeApprovalState('junk')).toEqual(emptyApprovalState());
    expect(sanitizeApprovalState([])).toEqual(emptyApprovalState());
    // 非法行被逐条丢弃而不是整批拒绝
    const mixed = sanitizeApprovalState({
      log: [
        null,
        'junk',
        { ts: 1, key: 'k', result: 'weird' },
        { ts: 'x', key: 'k2' },
        { ts: 2, key: 'k3', result: 'allowed' },
      ],
    });
    expect(mixed.log).toEqual([
      { ts: 1, key: 'k', result: 'pending' },
      { ts: 2, key: 'k3', result: 'allowed' },
    ]);
  });

  it('购买权限类型列表字段（purchasePolicies，上游 purchasePolicy:* 键的等价形态）', () => {
    const out = sanitizeApprovalState({ purchasePolicies: ['connector.a', 'b b', 7, '', 'c'.repeat(300)] });
    expect(out.purchasePolicies).toEqual(['connector.a', 'b b', 'c'.repeat(200)]);
    expect(sanitizeApprovalState(null).purchasePolicies).toEqual([]);
  });

  it('clampLog 截断', () => {
    const log = Array.from({ length: LOG_LIMIT + 5 }, (_, i) => ({
      ts: i,
      key: String(i),
      result: 'pending' as const,
    }));
    expect(clampLog(log)).toHaveLength(LOG_LIMIT);
    expect(clampLog([])).toEqual([]);
  });
});

// ---- task-web.test.js 的条件表：takesTextRules 与按钮白名单 ----

describe('takesTextRules（上游 task-web.test.js 条件表）', () => {
  const grant: OptionKinded = { kind: 'allow_once', labelKind: 'allow_all_web_access_for_this_task', scope: '' };
  const deny: OptionKinded = { kind: 'deny', labelKind: 'deny', scope: '' };
  const base = { state: 'clean', policy: 'tool.web_fetch', menu: false, buttons: [grant, deny] };
  const yes = (patch: Partial<typeof base>, label: string) =>
    expect(takesTextRules({ ...base, ...patch }), label).toBe(true);
  const no = (patch: Partial<typeof base>, label: string) =>
    expect(takesTextRules({ ...base, ...patch }), label).toBe(false);

  it('条件逐项成立/不成立', () => {
    yes({}, 'recorded card');
    yes({ buttons: [deny, grant, { kind: 'deny_always', labelKind: 'deny_always', scope: '' }] }, 'deny_always too');
    yes({ buttons: [grant] }, 'grant alone');
    no({ state: 'anomalous' }, 'anomalous');
    no({ state: '' }, 'no data');
    no({ policy: '' }, 'no policy');
    no({ policy: 'connector.browser.page.open' }, 'other policy');
    no({ menu: true }, 'menu');
    no({ buttons: [] }, 'no buttons');
    no({ buttons: [deny] }, 'no grant');
    no({ buttons: [grant, grant, deny] }, 'two grants');
    no({ buttons: [grant, { kind: '', labelKind: '', scope: '' }, deny] }, 'unmarked button');
    no({ buttons: [grant, { kind: 'allow_once', labelKind: 'allow_once', scope: '' }, deny] }, 'second allow once');
    no(
      { buttons: [grant, { kind: 'allow_always', labelKind: 'allow_always_scoped', scope: 'destination' }, deny] },
      'always',
    );
    no({ buttons: [{ ...grant, scope: 'destination' }, deny] }, 'scoped grant');
    no({ buttons: [{ ...grant, scope: '?' }, deny] }, 'non-string scope');
    no({ buttons: [{ ...grant, kind: 'allow_always' }, deny] }, 'grant as always');
    no({ buttons: [grant, { kind: 'reject', labelKind: 'deny', scope: '' }] }, 'unknown kind');
  });

  it('optionRole 与 pickAllowButtons 不受影响：grant 在数据路径仍被否决', () => {
    const el = document.createElement('button');
    expect(optionRole(grant)).toBe('');
    expect(pickAllowButtons([{ ...grant, el, text: '允許', primary: true, menu: false }], 'clean')).toBeNull();
  });
});

// ---- shared.js 按钮规则（optionRole / pickAllowButtons / clickTarget / samePick） ----

const btn = (text: string, over: Partial<ButtonCandidate> = {}): ButtonCandidate => ({
  el: document.createElement('button'),
  text,
  ...over,
});

describe('optionRole 三元组白名单（设计稿 §7.4 表）', () => {
  it('拒绝类', () => {
    expect(optionRole({ kind: 'deny' })).toBe('deny');
    expect(optionRole({ kind: 'deny_always', labelKind: 'deny_always', scope: '' })).toBe('deny');
    expect(optionRole({ kind: 'deny', labelKind: 'deny', scope: 'destination' })).toBe('deny');
  });

  it('始终允许：仅白名单三元组', () => {
    expect(optionRole({ kind: 'allow_always', labelKind: 'allow_always' })).toBe('always');
    expect(optionRole({ kind: 'allow_always', labelKind: 'allow_always_scoped', scope: 'destination' })).toBe('always');
    expect(optionRole({ kind: 'allow_always', labelKind: 'allow_always_scoped', scope: 'destination_domain' })).toBe(
      'always',
    );
    expect(optionRole({ kind: 'allow_always', labelKind: 'allow_always', scope: 'destination' })).toBe('');
    expect(optionRole({ kind: 'allow_always', labelKind: 'allow_always_scoped', scope: 'other' })).toBe('');
    expect(optionRole({ kind: 'allow_always' })).toBe('');
  });

  it('允许一次：无 scope 或白名单 scope', () => {
    expect(optionRole({ kind: 'allow_once', labelKind: 'allow_once' })).toBe('once');
    expect(optionRole({ kind: 'allow_once', labelKind: 'allow_once', scope: 'destination' })).toBe('once');
    expect(optionRole({ kind: 'allow_once', labelKind: 'allow_once', scope: 'connector_all_actions' })).toBe('');
    expect(optionRole({ kind: 'allow_for_this_task', labelKind: 'allow_for_this_task' })).toBe('');
    expect(optionRole({ kind: 'allow_for_your_feed' })).toBe('');
    expect(optionRole({ kind: 'allow_once', labelKind: 'allow_all_web_access_for_this_task' })).toBe('');
    expect(optionRole({})).toBe('');
  });
});

describe('pickAllowButtons / clickTarget / samePick（上游语义）', () => {
  const alwaysBtn = btn('Always allow');
  const onceBtn = btn('Allow');

  it('无数据：文案 + primary 兜底', () => {
    expect(pickAllowButtons([btn('Deny'), alwaysBtn, onceBtn])).toEqual({
      always: alwaysBtn.el,
      once: onceBtn.el,
      data: false,
      state: '',
    });
    expect(pickAllowButtons([btn('Deny'), onceBtn])).toEqual({
      always: null,
      once: onceBtn.el,
      data: false,
      state: '',
    });
    const primary = btn('确認', { primary: true });
    expect(pickAllowButtons([btn('其他'), primary])?.once).toBe(primary.el);
    expect(pickAllowButtons([btn('其他')])).toBeNull();
    expect(pickAllowButtons([btn('キャンセル')])).toBeNull();
  });

  it('有数据：只按白名单角色，menu / 无 kind 跳过；anomalous 只取 once', () => {
    const marked = (kind: string, labelKind = kind, scope?: string): ButtonCandidate => ({
      el: document.createElement('button'),
      text: '',
      kind,
      labelKind,
      scope,
    });
    const always = marked('allow_always', 'allow_always');
    const once = marked('allow_once', 'allow_once');
    const menu = marked('allow_once', 'allow_once');
    expect(pickAllowButtons([always, once], 'clean')).toEqual({
      always: always.el,
      once: once.el,
      data: true,
      state: 'clean',
    });
    expect(pickAllowButtons([{ ...menu, menu: true }], 'clean')).toBeNull();
    expect(pickAllowButtons([btn('Always allow'), { ...once, kind: undefined }], 'clean')).toBeNull();
    expect(pickAllowButtons([always, once], 'anomalous')).toEqual({
      always: null,
      once: once.el,
      data: true,
      state: 'anomalous',
    });
    const broad = marked('allow_once', 'allow_all_web_access_for_this_task');
    expect(pickAllowButtons([broad], 'clean')).toBeNull();
  });

  it('clickTarget 按 preferAlways 取舍；读过数据后 once 不回退 always', () => {
    const buttons = { always: alwaysBtn.el, once: onceBtn.el, data: true, state: 'clean' };
    expect(clickTarget(buttons, true)).toBe(alwaysBtn.el);
    expect(clickTarget(buttons, false)).toBe(onceBtn.el);
    expect(clickTarget({ ...buttons, once: null, data: true }, false)).toBeNull();
    expect(clickTarget({ ...buttons, once: null, data: false }, false)).toBe(alwaysBtn.el);
    expect(clickTarget(null, true)).toBeNull();
    expect(clickTarget({ ...buttons, always: null }, true)).toBe(onceBtn.el);
  });

  it('samePick：状态一致且目标角色一致才通过', () => {
    const before = { always: alwaysBtn.el, once: onceBtn.el, data: true, state: 'clean' };
    expect(samePick(before, before, alwaysBtn.el)).toBe(true);
    expect(samePick(before, { ...before }, onceBtn.el)).toBe(true);
    expect(samePick(before, { ...before, state: 'anomalous' }, alwaysBtn.el)).toBe(false);
    expect(samePick(before, null, alwaysBtn.el)).toBe(false);
    // 目标换角（新的 always 是别的元素）→ 不通过
    expect(samePick(before, { ...before, always: document.createElement('button') }, alwaysBtn.el)).toBe(false);
    expect(samePick(before, { ...before }, document.createElement('button'))).toBe(false);
  });

  it('cardKey 稳定且区分上传目标', () => {
    expect(cardKey(parseCard('Access example.com? Deny'))).toBe('example.com|');
    const c = parseCard('Upload? Deny', '', UPLOAD_POLICY, 'tmpfiles.org');
    expect(cardKey(c)).toBe(`${c.policy}@tmpfiles.org|`);
    expect(cardKey({ ...c, chat: 'A' })).toBe(`${c.policy}@tmpfiles.org|A`);
  });
});

// ---- 属性测试（本仓库门禁：设计稿 §8 → I11 的 AA1 部分） ----

describe('属性测试', () => {
  const MODES = ['off', 'trusted', 'all'] as const;

  it('购买永不自动放行（任意模式 × 任意卡；仅此一次除外）', () => {
    forAll(
      arb.tuple(
        arb.constantFrom(...MODES),
        arb.bool(),
        arb.bool(),
        arb.oneOf(arb.constant(true), arb.constant(false), arb.constant(null), arb.constant(undefined)),
        arb.string({ maxLength: 24 }),
      ),
      ([mode, actions, hostFlag, purchase, word]) => {
        const host = hostFlag ? 'example.com' : '';
        const card = { ...parseCard(`${word}? Deny`), host, site: '', ...(purchase !== undefined && { purchase }) };
        const settings = settingsWith({ mode, includeActions: actions });
        if (isPurchase(card) || purchase === true) {
          expect(canAutoApprove(settings, card, false), JSON.stringify(card)).toBe(false);
          expect(
            canAutoApprove(
              { ...settings, actions: [{ id: 'x', title: card.action, chats: [], on: true }] },
              card,
              false,
            ),
          ).toBe(false);
          expect(canAutoApprove(settings, card, true)).toBe(mode !== 'off'); // 仅此一次是唯一出口；off 时零点击（astra P0-3）
        }
      },
      { runs: 300, seed: 0xaa11 },
    );
  });

  it('没有数据答案的非网站卡不放行', () => {
    forAll(
      arb.tuple(arb.constantFrom(...MODES), arb.bool(), arb.string({ maxLength: 20 })),
      ([mode, actions, word]) => {
        const card = { ...parseCard(word), host: '', site: '', purchase: null };
        expect(canAutoApprove(settingsWith({ mode, includeActions: actions }), card, false)).toBe(false);
        expect(
          canAutoApprove(settingsWith({ mode, includeActions: actions }), { ...card, chat: '已信任的会话' }, false),
        ).toBe(false);
      },
      { runs: 200, seed: 0xaa12 },
    );
  });

  it('按钮三元组白名单：非法组合永不产出可点角色', () => {
    const KINDS = [
      'allow_once',
      'allow_always',
      'deny',
      'deny_always',
      'allow_for_this_task',
      'allow_for_your_feed',
      'connector_all_actions',
      'unknown_kind',
      '',
    ];
    const LABELS = [
      'allow_once',
      'allow_always',
      'allow_always_scoped',
      'allow_all_web_access_for_this_task',
      'deny',
      'deny_always',
      'allow_for_this_task',
      '',
    ];
    const SCOPES = [undefined, '', 'destination', 'destination_domain', 'connector_all_actions', 'task', 'other'];
    forAll(
      arb.tuple(arb.constantFrom(...KINDS), arb.constantFrom(...LABELS), arb.constantFrom(...SCOPES)),
      ([kind, labelKind, scope]) => {
        const role = optionRole({ kind, labelKind, scope });
        const isDeny = kind === 'deny' || kind === 'deny_always';
        const broad = labelKind === 'allow_all_web_access_for_this_task' || scope === 'connector_all_actions';
        const whitelistedAlways =
          kind === 'allow_always' &&
          ((labelKind === 'allow_always' && !scope) ||
            (labelKind === 'allow_always_scoped' && (scope === 'destination' || scope === 'destination_domain')));
        const whitelistedOnce =
          kind === 'allow_once' && (!scope || scope === 'destination' || scope === 'destination_domain');
        // 上游 optionRole 的判定顺序：拒绝 → 宽范围否决 → 始终允许白名单 → 允许一次白名单
        expect(['always', 'once', 'deny', '']).toContain(role);
        if (isDeny) expect(role).toBe('deny');
        else if (broad) expect(role).toBe('');
        else if (whitelistedAlways) expect(role).toBe('always');
        else if (whitelistedOnce) expect(role).toBe('once');
        else expect(role).toBe('');
      },
      { runs: 400, seed: 0xaa13 },
    );
  });

  it('trusted 模式下未命中规则的卡不放行（任意卡 × 任意非空清单）', () => {
    const hostA = arb.map(
      arb.string({ minLength: 3, maxLength: 10, chars: 'abcdefghijklmnopqrstuvwxyz' }),
      (s) => `${s}.example`,
    );
    forAll(
      arb.tuple(hostA, hostA, arb.bool(), arb.string({ maxLength: 16 })),
      ([ruleHost, cardHost, sub, word]) => {
        const rules = settingsWith({ sites: [{ id: 's', host: ruleHost, sub, chats: [], on: true }] });
        const card = { ...parseCard(`${word}? Deny`), host: cardHost, site: '', purchase: false };
        if (!isTrusted(rules, card)) expect(canAutoApprove(rules, card, false)).toBe(false);
        else expect(canAutoApprove(rules, card, false)).toBe(true);
      },
      { runs: 300, seed: 0xaa14 },
    );
  });

  it('all 模式下操作卡须开「含操作类」或命中规则', () => {
    forAll(
      arb.tuple(arb.bool(), arb.bool(), arb.string({ maxLength: 16, chars: 'xyzw' })),
      ([actions, trustedListed, word]) => {
        const card = { ...parseCard(`${word}? Deny`), host: '', site: '', purchase: false };
        const settings = trustedListed
          ? settingsWith({
              mode: 'all',
              includeActions: actions,
              actions: [{ id: 'x', title: card.action, chats: [], on: true }],
            })
          : settingsWith({ mode: 'all', includeActions: actions });
        // 上游公式对操作卡的化简：mode all 下 (host||site||includeActions) === includeActions，再并上 isTrusted
        expect(canAutoApprove(settings, card, false)).toBe(actions || isTrusted(settings, card));
      },
      { runs: 200, seed: 0xaa15 },
    );
  });

  it('规则与状态清洗幂等且无损往返（sanitize² = sanitize）', () => {
    forAll(
      arb.tuple(arb.jsonValue(3), arb.jsonValue(3)),
      ([rulesRaw, stateRaw]) => {
        const once = sanitizeApprovalRules(rulesRaw);
        const twice = sanitizeApprovalRules(plain(once));
        expect(plain(twice)).toEqual(plain(once));
        const s1 = sanitizeApprovalState(stateRaw);
        const s2 = sanitizeApprovalState(plain(s1));
        expect(plain(s2)).toEqual(plain(s1));
        // 清洗器对任意输入不抛错、不产出 NaN/Infinity
        expect(JSON.stringify(twice)).not.toMatch(/NaN|Infinity/);
        expect(JSON.stringify(s2)).not.toMatch(/NaN|Infinity/);
      },
      { runs: 300, seed: 0xaa16 },
    );
  });

  it('mergePending：同 key 保留最早 ts、dismissed 过滤、按 ts 降序', () => {
    forAll(
      arb.tuple(
        arb.array(arb.record({ key: arb.string({ minLength: 1, maxLength: 6 }), ts: arb.int(0, 1000) }), {
          maxLength: 6,
        }),
        arb.array(arb.string({ maxLength: 6 }), { maxLength: 4 }),
      ),
      ([tab, dismissed]) => {
        const merged = mergePending({ t1: tab, t2: [] }, dismissed);
        const byKey = new Map<string, number>();
        for (const item of tab) {
          const prev = byKey.get(item.key);
          if (prev === undefined || item.ts < prev) byKey.set(item.key, item.ts);
        }
        const expected = [...byKey.entries()]
          .filter(([k]) => !dismissed.includes(k))
          .sort((a, b) => b[1] - a[1])
          .map(([k, ts]) => ({ key: k, ts }));
        expect(merged).toEqual(expected);
      },
      { runs: 200, seed: 0xaa17 },
    );
  });

  it('markConflicts：同审批 ID 的分歧行全体标记，购买传染，无分歧零改写', () => {
    forAll(
      arb.tuple(
        arb.array(
          arb.record({
            key: arb.string({ minLength: 1, maxLength: 4 }),
            purchase: arb.constantFrom(true, false, null),
          }),
          { maxLength: 6 },
        ),
        arb.bool(),
      ),
      ([rows, markSome]) => {
        const log: ApprovalLogEntry[] = rows.map((r, i) => ({
          ts: i,
          key: r.key,
          result: 'pending',
          approvalId: 'a',
          purchase: r.purchase,
          ...(markSome && i === 0 && { inputChanged: true }),
        }));
        const out = markConflicts(log);
        expect(out.length).toBe(log.length);
        // 购买传染：任一行 purchase === true → 同 ID 全部标为购买
        if (rows.some((r) => r.purchase === true)) for (const e of out) expect(e.purchase).toBe(true);
        // 分歧传染：行间 key 不同（CONFLICT_FIELDS 之一）或有行已标 inputChanged → 全体 inputChanged
        const disagree = markSome || new Set(rows.map((r) => r.key)).size > 1;
        if (disagree)
          for (const e of out) expect(e.inputChanged === true || e.purchase === true, JSON.stringify(e)).toBe(true);
        // 全同且无标记 → 原数组原样返回（零改写）
        if (!disagree && !rows.some((r) => r.purchase === true)) expect(out).toBe(log);
      },
      { runs: 200, seed: 0xaa18 },
    );
  });

  it('四键经 sanitizeConfigPatch：幂等、白名单外的值被拒、默认值与上游对照', () => {
    // 与上游 1.6.0 SETTINGS_DEFAULTS 逐项对照
    expect(APPROVAL_DEFAULTS.approvalMode).toBe('trusted'); // enabled:true + mode:'trusted'
    expect(APPROVAL_DEFAULTS.approvalAlways).toBe(UPSTREAM_SETTINGS_DEFAULTS.preferAlways);
    expect(APPROVAL_DEFAULTS.approvalBackground).toBe(UPSTREAM_SETTINGS_DEFAULTS.openBackground);
    expect(APPROVAL_DEFAULTS.approvalActions).toBe(UPSTREAM_SETTINGS_DEFAULTS.includeActions);
    expect(DEFAULTS.approvalMode).toBe('trusted');

    forAll(
      arb.tuple(
        arb.constantFrom<string | number | null>('off', 'trusted', 'all', 'bogus', 7, null),
        arb.bool(),
        arb.bool(),
        arb.bool(),
        arb.jsonValue(2),
      ),
      ([mode, act, always, bg, junk]) => {
        const raw = {
          approvalMode: mode,
          approvalActions: act,
          approvalAlways: always,
          approvalBackground: bg,
          unknownKey: junk,
        };
        const once = sanitizeConfigPatch(raw, ALL_CONFIG_KEYS).patch;
        const twice = sanitizeConfigPatch(once, ALL_CONFIG_KEYS).patch;
        expect(once).toEqual(twice);
        if (mode === 'off' || mode === 'trusted' || mode === 'all') {
          expect(once.approvalMode).toBe(mode);
          expect(once.approvalActions).toBe(act);
          expect(once.approvalAlways).toBe(always);
          expect(once.approvalBackground).toBe(bg);
        } else {
          expect(once.approvalMode).toBeUndefined();
        }
        expect('unknownKey' in once).toBe(false);
      },
      { runs: 200, seed: 0xaa19 },
    );
  });
});

// ---- 存储接入（envelope、损坏隔离、保存失败提示、多标签页同步） ----

describe('approval-store 存储', () => {
  const rules: ApprovalRules = {
    sites: [{ id: 's1', host: 'a.example', sub: false, chats: ['Chat A'], on: true }],
    chats: [{ id: 'c1', name: 'C', on: true }],
    actions: [],
  };

  it('往返一致：save → load 原样回来（信封 {v:1,…}）', () => {
    expect(saveApprovalRules(rules)).toBe(true);
    expect(loadApprovalRules()).toEqual(rules);
    const raw = JSON.parse(localStorage.getItem(APPROVAL_RULES_KEY)!);
    expect(raw.v).toBe(1);
    expect(raw.rules).toEqual(rules);

    const state: ApprovalState = {
      ...emptyApprovalState(),
      allowOnce: [{ key: 'k', approvalId: 'appr-1', ts: 1 }],
      approvals: 2,
      log: [{ ts: 1, key: 'k', result: 'allowed' }],
    };
    expect(saveApprovalState(state)).toBe(true);
    expect(loadApprovalState()).toEqual(state);
    expect(JSON.parse(localStorage.getItem(APPROVAL_STATE_KEY)!).v).toBe(1);
  });

  it('损坏载荷隔离：JSON 坏、信封坏、类型错都回空且不抛错；下一次保存恢复', () => {
    localStorage.setItem(APPROVAL_RULES_KEY, '{broken json');
    expect(loadApprovalRules()).toEqual({ sites: [], chats: [], actions: [] });
    localStorage.setItem(APPROVAL_STATE_KEY, JSON.stringify({ v: 1, state: { log: 'not-array', allowOnce: 42 } }));
    expect(loadApprovalState()).toEqual(emptyApprovalState());
    localStorage.setItem(
      APPROVAL_RULES_KEY,
      JSON.stringify({
        v: 1,
        rules: {
          sites: [{ id: 's', host: 'https://x.example/p', sub: false, chats: [], on: true }],
          chats: [],
          actions: [],
        },
      }),
    );
    expect(loadApprovalRules().sites[0].host).toBe('x.example');
    expect(saveApprovalRules(rules)).toBe(true);
    expect(loadApprovalRules()).toEqual(rules);
  });

  it('保存失败经 onSaveError 提示并返回 false', () => {
    const seen: (string | null)[] = [];
    const off = onSaveError((label) => seen.push(label));
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    try {
      expect(saveApprovalRules(rules)).toBe(false);
      expect(saveApprovalState(emptyApprovalState())).toBe(false);
    } finally {
      spy.mockRestore();
      off();
    }
    expect(seen).toContain('审批规则');
    expect(seen).toContain('审批记录');
  });

  it('watchApprovalSync：对应键触发对应回调，其他键与写入方不触发', () => {
    const got: ('rules' | 'state' | 'all')[] = [];
    const off = watchApprovalSync((w) => got.push(w));
    const fire = (key: string | null, newValue: string | null) =>
      window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }));
    fire(APPROVAL_RULES_KEY, '{}');
    fire(APPROVAL_STATE_KEY, '{}');
    fire('unrelated', '{}');
    fire(null, null);
    expect(got).toEqual(['rules', 'state', 'all']);
    off();
    fire(APPROVAL_RULES_KEY, '{}');
    expect(got).toEqual(['rules', 'state', 'all']);
  });
});

// ---- AA1 门禁 canary：审批模块中不允许出现任何 .click( 调用（AA3 起由 check-ext 改写为仅 click.ts） ----

describe('产物无审批卡点击代码（AA1 验收，AA3 起豁免 click.ts）', () => {
  it('审批模块中除 click.ts 外零 .click(（完整边界在 scripts/check-ext.mjs）', () => {
    const dir = join(__dirname, '../src');
    const files = readdirSync(join(dir, 'features/auto-approve'))
      .map((f) => join(dir, 'features/auto-approve', f))
      .filter((f) => /\.ts$/.test(f) && !f.endsWith('click.ts'));
    files.push(join(dir, 'core/approval-store.ts'), join(dir, 'config/approval-rules.ts'));
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/\.click\s*\(/);
    // click.ts 是唯一例外：它必须真的在做点击（有 .click( 调用），否则边界名存实亡
    expect(readFileSync(join(dir, 'features/auto-approve/click.ts'), 'utf8')).toMatch(/\.click\s*\(/);
  });
});

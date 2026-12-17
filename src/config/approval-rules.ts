// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 可信清单与活动记录的唯一归口（设计稿 §6.2）：类型、主机名清洗与 sanitizeApprovalRules /
// sanitizeApprovalState 两个唯一清洗器。上游把这些与文案正则同放 shared.js，这里按设计稿 §5.1
// 只收纯数据部分；按钮文案正则与 parseCard 在 src/features/auto-approve/labels.ts。
// 上游 enabled/mode/preferAlways/openBackground/includeActions 五个标量在本项目并入 MuseConfig
// （approvalMode / approvalActions / approvalAlways / approvalBackground），因此清单清洗器只收三张表。

/** 站点规则：默认精确匹配，`sub` 为真才含子域；`chats` 限定作用会话（空 = 任何会话）。 */
export interface SiteRule { id: string; host: string; sub: boolean; chats: string[]; on: boolean }
/** 操作规则：有 `title` 按标题（或 policy）匹配；无 `title` 的只按权限类型匹配（AA7 从记录生成）。 */
export interface ActionRule { id: string; title: string; policy?: string; site?: string; sub?: boolean; chats: string[]; on: boolean }
/** 可信会话规则。 */
export interface ChatRule { id: string; name: string; on: boolean }
export interface ApprovalRules { sites: SiteRule[]; chats: ChatRule[]; actions: ActionRule[] }

/** Muse 审批数据里的浏览器上传权限类型；上传卡按目标站点识别（设计稿 §7.2）。 */
export const UPLOAD_POLICY = 'connector.browser.page.upload';
/** 上游 LOG_LIMIT：活动记录上限。 */
export const LOG_LIMIT = 200;
/** 设计稿 §6.2：sites / chats / actions 三张表各 200 条（上游存 chrome.storage.sync 无显式上限）。 */
export const RULES_LIMIT = 200;

const INVISIBLE_RE = /[‎‏⁦-⁩]/g;
const HOST_RE = /(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}/i;

export function cleanText(text: unknown): string {
  return String(text ?? '').replace(INVISIBLE_RE, '').replace(/\s+/g, ' ').trim();
}

// 使用者貼整串網址或輸入網站都轉成小寫主機名稱，看不懂就回傳空字串
export function normalizeHost(input: unknown): string {
  let s = cleanText(input).toLowerCase().replace(/^\*\./, '');
  if (/^[a-z][a-z0-9+.-]*:\/\//.test(s)) {
    try { s = new URL(s).hostname; } catch { return ''; }
  }
  s = s.split(/[/?#]/)[0].split(':')[0].replace(/\.$/, '');
  const m = s.match(HOST_RE);
  return m && m[0] === s ? s : '';
}

// 两侧各去一个前导 www：全扩展（规则表、待决清单、匹配）都按同一语义比站点
export const bareHost = (host: string): string => host.replace(/^www\./, '');
export function hostMatches(rule: { host: string; sub?: boolean }, host: string): boolean {
  const r = bareHost(rule.host), h = bareHost(host);
  return h === r || (!!rule.sub && h.endsWith(`.${r}`));
}

/** 处理单元的键（上游 cardKey）：主体（主机 / 权限类型 / 动作）+ 上传目标 + 来源会话。 */
export function cardKey(card: { host?: string; policy?: string; action?: string; site?: string; chat?: string }): string {
  const subject = card.host || card.policy || card.action || '';
  return `${card.site ? `${subject}@${card.site}` : subject}|${card.chat || ''}`;
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** 待决条目（content.js 的 pendingItem / waitingState 形态）：卡片五字段 + 数据证据 + 冻结前的可变标记。 */
export interface WaitingItem {
  key: string;
  ts: number;
  host?: string;
  chat?: string;
  title?: string;
  action?: string;
  policy?: string;
  site?: string;
  approvalId?: string;
  approvalPolicy?: string;
  approvalHost?: string;
  purchase?: boolean | null;
  mixed?: boolean;
  inputChanged?: boolean;
}
export interface ApprovalLogEntry {
  ts: number;
  key: string;
  result: 'allowed' | 'pending' | 'handled';
  host?: string; chat?: string; title?: string; action?: string; policy?: string; site?: string;
  approvalId?: string; approvalHost?: string; purchase?: boolean | null; mixed?: boolean; kind?: string;
  waitingInput?: Record<string, string>; inputChanged?: boolean; conflictsWith?: string[];
}
export interface UnreadableState { count: number; lastSeen: number; lang: string }
/** 一次性授权记录：绑定具体审批实例（approvalId），业务键只作辅助核对，不单独构成授权。 */
export interface OnceGrant { key: string; approvalId: string; ts: number }
export interface ApprovalState {
  log: ApprovalLogEntry[];
  allowOnce: OnceGrant[];
  dismissed: string[];
  approvals: number;
  museChats: string[];
  /** 见过购买的权限类型（上游为 chrome.storage.local 顶层的 purchasePolicy:* 键；收进单信封后改列表，语义等价）。 */
  purchasePolicies: string[];
  unreadable: UnreadableState;
}
export const EMPTY_RULES: ApprovalRules = { sites: [], chats: [], actions: [] };
/** 空状态工厂：状态对象带数组字段，共享常量会被 push 污染，必须每次新建。 */
export const emptyApprovalState = (): ApprovalState => ({ log: [], allowOnce: [], dismissed: [], approvals: 0, museChats: [], purchasePolicies: [], unreadable: { count: 0, lastSeen: 0, lang: '' } });

/** 见过购买的权限类型存进 state.purchasePolicies（上游 purchasePolicy:* 顶层键的等价形态，见类型注释）。 */

const strList = (v: unknown, cap = 512): string[] => Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && !!c).slice(0, cap) : [];

// A rule without a title matches by policy alone, so it needs a whole policy (never cut short), and an upload one its site
export function permissionRule(a: { policy?: unknown; site?: unknown }): boolean {
  if (typeof a.policy !== 'string' || !/^\S{1,200}$/.test(a.policy)) return false;
  return a.policy !== UPLOAD_POLICY || (typeof a.site === 'string' && !!normalizeHost(a.site));
}

/** 可信清单的唯一清洗器（上游 sanitizeSettings 的三张表部分；标量五个键走 sanitizeConfigPatch）。 */
export function sanitizeApprovalRules(raw: unknown, limit = RULES_LIMIT): ApprovalRules {
  const out: ApprovalRules = { sites: [], chats: [], actions: [] };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.sites)) {
    out.sites = (r.sites as Record<string, unknown>[])
      .map((s) => ({ id: String(s.id || newId()), host: normalizeHost(s.host), sub: !!s.sub, on: s.on !== false, chats: strList(s.chats) }))
      .filter((s) => s.host)
      .slice(0, limit);
  }
  if (Array.isArray(r.chats)) {
    out.chats = (r.chats as Record<string, unknown>[])
      .filter((c) => c && typeof c.name === 'string' && !!c.name)
      .map((c) => ({ id: String(c.id || newId()), name: (c.name as string).slice(0, 200), on: c.on !== false }))
      .slice(0, limit);
  }
  if (Array.isArray(r.actions)) {
    out.actions = (r.actions as Record<string, unknown>[])
      .filter((a) => a && typeof a.title === 'string' && (a.title || permissionRule(a)))
      .map((a) => ({
        id: String(a.id || newId()),
        title: (a.title as string).slice(0, 120),
        ...(typeof a.policy === 'string' && a.policy && { policy: a.policy.slice(0, 200) }),
        ...(typeof a.site === 'string' && normalizeHost(a.site) && { site: normalizeHost(a.site), ...(a.sub === true && { sub: true }) }),
        on: a.on !== false,
        chats: strList(a.chats),
      }))
      .slice(0, limit);
  }
  return out;
}

const logEntry = (e: Record<string, unknown>): ApprovalLogEntry | null => {
  if (typeof e.ts !== 'number' || !Number.isFinite(e.ts) || typeof e.key !== 'string' || !e.key) return null;
  const result = e.result === 'allowed' || e.result === 'handled' ? e.result : 'pending';
  const text = (v: unknown, cap: number) => (typeof v === 'string' ? v.slice(0, cap) : undefined);
  const out: ApprovalLogEntry = { ts: Math.min(Math.max(e.ts, 0), Number.MAX_SAFE_INTEGER), key: e.key.slice(0, 512), result };
  for (const [k, cap] of [['host', 200], ['chat', 200], ['title', 120], ['action', 120], ['policy', 200], ['site', 200], ['approvalId', 200], ['approvalHost', 200], ['kind', 40]] as const) {
    const v = text(e[k], cap);
    if (v) out[k] = v;
  }
  if (typeof e.purchase === 'boolean') out.purchase = e.purchase;
  else if (e.purchase === null) out.purchase = null;
  if (e.mixed === true) out.mixed = true;
  if (e.inputChanged === true) out.inputChanged = true;
  if (e.waitingInput && typeof e.waitingInput === 'object') {
    const wi: Record<string, string> = {};
    for (const [k, v] of Object.entries(e.waitingInput as Record<string, unknown>)) if (typeof v === 'string' && v.length <= 512) wi[k] = v;
    if (Object.keys(wi).length) out.waitingInput = wi;
  }
  const cw = strList(e.conflictsWith, 40);
  if (cw.length) out.conflictsWith = cw;
  return out;
};

/** 活动记录等本机状态的唯一清洗器（上游 LOCAL_DEFAULTS 各字段；损坏载荷整字段丢弃）。 */
export function sanitizeApprovalState(raw: unknown, limit = LOG_LIMIT): ApprovalState {
  const out = emptyApprovalState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.log)) for (const e of r.log) {
    const entry = e && typeof e === 'object' ? logEntry(e as Record<string, unknown>) : null;
    if (entry) out.log.push(entry);
    if (out.log.length >= limit) break;
  }
  // 旧版 allowOnce 是纯业务键字符串数组：无实例身份，安全失效（astra P0-1），只保留绑 approvalId 的记录
  if (Array.isArray(r.allowOnce)) {
    const seen = new Set<string>();
    for (const g of r.allowOnce as Record<string, unknown>[]) {
      if (!g || typeof g !== 'object' || typeof g.key !== 'string' || !g.key || typeof g.approvalId !== 'string' || !g.approvalId) continue;
      if (seen.has(g.approvalId)) continue;
      seen.add(g.approvalId);
      out.allowOnce.push({ key: g.key.slice(0, 512), approvalId: g.approvalId.slice(0, 200), ts: typeof g.ts === 'number' && Number.isFinite(g.ts) ? Math.max(0, Math.floor(g.ts)) : 0 });
      if (out.allowOnce.length >= 64) break;
    }
  }
  out.dismissed = strList(r.dismissed, 512);
  out.museChats = strList(r.museChats, 200).map((c) => c.slice(0, 200));
  out.purchasePolicies = strList(r.purchasePolicies, 100).map((c) => c.slice(0, 200));
  if (typeof r.approvals === 'number' && Number.isFinite(r.approvals) && r.approvals >= 0) out.approvals = Math.floor(r.approvals);
  const u = r.unreadable;
  if (u && typeof u === 'object') {
    const rec = u as Record<string, unknown>;
    out.unreadable = {
      count: typeof rec.count === 'number' && Number.isFinite(rec.count) && rec.count >= 0 ? Math.floor(rec.count) : 0,
      lastSeen: typeof rec.lastSeen === 'number' && Number.isFinite(rec.lastSeen) && rec.lastSeen >= 0 ? Math.floor(rec.lastSeen) : 0,
      lang: typeof rec.lang === 'string' ? rec.lang.slice(0, 12) : '',
    };
  }
  return out;
}

/** 深拷贝工具：规则合并函数与属性测试都要「入参不被改写」的克隆。 */
export const cloneRules = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** 一次性授权是否属于这张卡：approvalId 必须严格相等，业务键也须一致；无 ID 的卡永不匹配持久化授权。 */
export function onceGrantMatches(grant: OnceGrant, key: string, approvalId?: string): boolean {
  return !!approvalId && grant.approvalId === approvalId && grant.key === key;
}
export function findOnceGrant(grants: OnceGrant[], key: string, approvalId?: string): OnceGrant | null {
  return grants.find((g) => onceGrantMatches(g, key, approvalId)) ?? null;
}

/**
 * EXT8 审批助手纯逻辑层（docs/design/EXTENSION_DESIGN.md §9）。
 *
 * 硬边界：本模块只做提醒素材、逐项解释、可信清单核对与本地审计记录的
 * 纯函数计算。不访问 DOM / 网络 / chrome API，不产生任何审批决定或动作
 * 字段；是否放行、最后点击永远归用户。可信清单只由用户维护，本模块
 * 不预置任何可信域名（已知服务归类仅用于解释文案，不等于可信）。
 *
 * 所有导出函数对任意输入（unknown）都不抛错：非法输入一律降级为
 * 「未知 / 不可信 / 空」等保守结果，绝不因解析失败而判可信。
 */

/** 一张待审批项的最小信息（由页面侧检测层填充）。seenAt 为 epoch 毫秒。 */
export interface ApprovalItem {
  domain: string;
  actionText: string;
  seenAt: number;
}

export type RiskLevel = 'high' | 'medium' | 'low';

export type ActionCategory =
  | 'post' // 发帖 / 发布
  | 'email' // 发送邮件
  | 'checkout' // 结账 / 付款
  | 'delete' // 删除
  | 'visit' // 访问站点
  | 'unknown'; // 未知动作

export interface ActionClassification {
  category: ActionCategory;
  risk: RiskLevel;
  /** 面向用户的中文短标签，如「结账付款」。 */
  label: string;
}

export interface ApprovalExplanation {
  /** 规范化后的域名；无法解析时为空字符串（不回显原始可疑文本）。 */
  domain: string;
  /** 内置已知服务归类名；未知服务时该字段不存在。已知 ≠ 可信。 */
  knownService?: string;
  actionLabel: string;
  risk: RiskLevel;
  /** 是否命中用户可信清单（规则见 isTrusted）。命中也只影响解释文案。 */
  trusted: boolean;
  /** 给用户的核对建议文案。只建议核对，不包含任何放行指令。 */
  advice: string;
}

/** 用户最终决定的审计取值；推断不确定时记 'unknown'，不编造。 */
export type AuditDecision = 'approved' | 'rejected' | 'unknown';

export interface AuditEntry {
  /** 规范化域名；无法解析时为空字符串。 */
  domain: string;
  category: ActionCategory;
  risk: RiskLevel;
  /** 审批出现时间，epoch 毫秒；非法时为 0。 */
  seenAt: number;
  decision: AuditDecision;
}

export interface AuditSummary {
  total: number;
  byCategory: Record<ActionCategory, number>;
  byRisk: Record<RiskLevel, number>;
  byDecision: Record<AuditDecision, number>;
  /** 去重后的非空域名数。 */
  distinctDomains: number;
  /** 最近一条的 seenAt；无记录时为 null。 */
  latestSeenAt: number | null;
}

export const DEFAULT_AUDIT_CAP = 500;
export const MAX_AUDIT_CAP = 5000;

/** 动作分类只扫描文本前段，避免超长文本拖慢或藏匿关键词于尾部刷屏。 */
const MAX_ACTION_SCAN_CHARS = 2000;
/** 可信清单扫描上限，防异常大列表拖慢核对。 */
const MAX_TRUSTED_SCAN = 1000;

// ---------------------------------------------------------------------------
// 内部安全工具：任意输入不抛错
// ---------------------------------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> | null {
  try {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function asArray(value: unknown): readonly unknown[] {
  try {
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** 安全读字段：getter 抛错（Proxy 等）时按缺失处理。 */
function readField(record: Record<string, unknown> | null, key: string): unknown {
  if (!record) return undefined;
  try {
    return record[key];
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// 域名规范化
// ---------------------------------------------------------------------------

const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * 把 URL 或裸主机名规范化为小写主机名，无法确认为合法主机时返回 null。
 *
 * - 接受 `https://Example.COM:443/path`、`example.com/path`、`example.com.`、
 *   `[::1]:8080` 等形态；userinfo / 端口 / 路径一律剥离，只留真实主机
 *   （`https://example.com@evil.com` → `evil.com`）。
 * - 国际化域名经 URL 解析转 punycode（`xn--…`），避免同形字冒充显示。
 * - 拒绝：非 http(s) 协议、通配符 `*`、下划线标签、空白/控制字符、
 *   数字 TLD、超长标签；单标签仅允许 `localhost`。十进制/十六进制
 *   IP 形态（如 `2130706433`）经 URL 解析归一为点分四段后按 IP 校验，
 *   不会以伪装形态命中可信清单。前导 `.` 被剥离（其「含子域」语义只在可信清单
 *   条目中由 isTrusted 解释，见下）。
 */
export function normalizeDomain(input: unknown): string | null {
  try {
    if (typeof input !== 'string') return null;
    let raw = input.trim();
    if (raw === '' || raw.length > 2048) return null;
    // 内部空白/控制字符一律拒绝，不靠 URL 编码蒙混。
    // biome-ignore lint/suspicious/noControlCharactersInRegex: 拒绝控制字符正是这条校验的本意
    if (/[\s\u0000-\u001f\u007f]/.test(raw)) return null;
    if (raw.includes('*') || raw.includes('_')) return null;
    if (raw.startsWith('.')) raw = raw.slice(1);
    if (raw === '') return null;

    let urlText: string;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) {
      urlText = raw;
    } else if (raw.startsWith('//')) {
      urlText = `https:${raw}`;
    } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !/^\[[0-9a-fA-F:]+\]/.test(raw)) {
      // 裸 `host:port` 合法；`javascript:…` / `data:…` 等无 // 的协议形态拒绝。
      // 区分：冒号后必须全是端口数字（可带 /path），否则拒绝。
      if (!/^[^/:]+:\d+(?:\/.*)?$/.test(raw)) return null;
      urlText = `https://${raw}`;
    } else {
      urlText = `https://${raw}`;
    }

    let host: string;
    try {
      const url = new URL(urlText);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      host = url.hostname;
    } catch {
      return null;
    }
    if (host === '') return null;
    // URL.hostname 对 IPv6 带方括号，剥掉后按地址校验。
    if (host.startsWith('[') && host.endsWith(']')) {
      const addr = host.slice(1, -1).toLowerCase();
      return /^[0-9a-f:]+$/.test(addr) && addr.includes(':') ? addr : null;
    }
    host = host.toLowerCase().replace(/\.$/, '');
    if (host === '' || host.length > 253) return null;
    if (host === 'localhost') return host;
    if (IPV4_RE.test(host)) {
      return host.split('.').every((part) => Number(part) <= 255) ? host : null;
    }
    const labels = host.split('.');
    if (labels.length < 2) return null; // 单标签（localhost 除外）不认
    for (const label of labels) {
      if (label.length === 0 || label.length > 63 || !LABEL_RE.test(label)) return null;
    }
    // TLD 全数字视为 IP 伪装（如 127.1 的变体、example.123），拒绝。
    if (/^\d+$/.test(labels[labels.length - 1])) return null;
    return host;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 可信清单核对
// ---------------------------------------------------------------------------

/**
 * 核对域名是否命中用户可信清单。规则（明确且保守）：
 *
 * - 默认**精确匹配**：清单条目 `example.com` 只命中 `example.com` 本身，
 *   不命中 `sub.example.com`，更不命中父域或形似域
 *   （`evil-example.com`、`example.com.evil.com` 均不命中）。
 * - 子域命中必须由用户**显式 opt-in**：条目写成 `.example.com` 才表示
 *   「example.com 及其任意子域」（点边界后缀匹配）。这样共享托管后缀
 *   （如把 `github.io` 加入清单）不会默认连带信任所有租户子域。
 * - 不支持通配符：含 `*` 的条目永远不命中；非法条目跳过。
 * - 目标域名无法规范化、清单非数组/为空时一律 false。已知服务归类
 *   与本函数无关，永不构成可信依据。
 */
export function isTrusted(domain: unknown, trustedList: unknown): boolean {
  try {
    const target = normalizeDomain(domain);
    if (target === null) return false;
    const list = asArray(trustedList);
    const limit = Math.min(list.length, MAX_TRUSTED_SCAN);
    for (let i = 0; i < limit; i++) {
      let entry: unknown;
      try {
        entry = list[i];
      } catch {
        continue;
      }
      if (typeof entry !== 'string') continue;
      const includeSubdomains = entry.trim().startsWith('.');
      const entryHost = normalizeDomain(entry);
      if (entryHost === null) continue;
      if (target === entryHost) return true;
      if (includeSubdomains && target.endsWith(`.${entryHost}`)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 动作分类
// ---------------------------------------------------------------------------

interface CategoryRule {
  category: ActionCategory;
  risk: RiskLevel;
  label: string;
  pattern: RegExp;
}

/**
 * 按风险从高到低排序匹配：同一文本命中多类时取最高风险者
 * （如「删除帖子」→ 删除而非发帖，「发送付款邮件」→ 结账付款）。
 * 英文关键词用词边界，避免 postpone / mailbox 之类误命中。
 */
const CATEGORY_RULES: readonly CategoryRule[] = [
  {
    category: 'checkout',
    risk: 'high',
    label: '结账付款',
    pattern:
      /结账|付款|支付|购买|下单|转账|汇款|充值|扣款|\b(?:checkout|pay|payment|purchase|buy|billing|wire\s+transfer)\b/i,
  },
  {
    category: 'delete',
    risk: 'high',
    label: '删除',
    pattern: /删除|移除|清除|销毁|注销账号|\b(?:delete|remove|erase|destroy|wipe)\b/i,
  },
  {
    category: 'email',
    risk: 'medium',
    label: '发送邮件',
    pattern: /邮件|\be-?mail\b|\bsend\b[^.]{0,40}\bmail\b/i,
  },
  {
    category: 'post',
    risk: 'medium',
    label: '发帖',
    pattern: /发帖|发布|帖子|评论|回复|\b(?:post|publish|tweet|comment|reply)\b/i,
  },
  {
    category: 'visit',
    risk: 'low',
    label: '访问站点',
    pattern: /访问|打开|浏览|前往|\b(?:visit|open|browse|navigate|access)\b/i,
  },
];

/**
 * 把审批卡上的动作描述归类并给出风险等级。未知动作记 medium
 * （看不懂就按需谨慎处理，不给低风险）。非字符串输入一律 unknown。
 */
export function classifyAction(text: unknown): ActionClassification {
  try {
    if (typeof text !== 'string' || text.trim() === '') {
      return { category: 'unknown', risk: 'medium', label: '未知动作' };
    }
    const scanned = text.slice(0, MAX_ACTION_SCAN_CHARS);
    for (const rule of CATEGORY_RULES) {
      if (rule.pattern.test(scanned)) {
        return { category: rule.category, risk: rule.risk, label: rule.label };
      }
    }
    return { category: 'unknown', risk: 'medium', label: '未知动作' };
  } catch {
    return { category: 'unknown', risk: 'medium', label: '未知动作' };
  }
}

// ---------------------------------------------------------------------------
// 已知服务归类（仅解释用，不预置可信）
// ---------------------------------------------------------------------------

/** 少量常见服务域名 → 归类名。命中只说明「像是某服务的域名」，不代表可信。 */
const KNOWN_SERVICES: readonly (readonly [string, string])[] = [
  ['google.com', 'Google'],
  ['youtube.com', 'YouTube'],
  ['github.com', 'GitHub'],
  ['microsoft.com', 'Microsoft'],
  ['apple.com', 'Apple'],
  ['amazon.com', 'Amazon'],
  ['paypal.com', 'PayPal'],
  ['stripe.com', 'Stripe'],
  ['openai.com', 'OpenAI'],
  ['anthropic.com', 'Anthropic'],
  ['x.com', 'X'],
  ['facebook.com', 'Facebook'],
  ['wikipedia.org', 'Wikipedia'],
  ['notion.so', 'Notion'],
  ['slack.com', 'Slack'],
  ['discord.com', 'Discord'],
];

/** 点边界后缀匹配最长已知域名；形似域（evilgoogle.com / google.com.evil.com）不命中。 */
function knownServiceOf(host: string): string | undefined {
  let best: string | undefined;
  let bestLength = -1;
  for (const [knownHost, name] of KNOWN_SERVICES) {
    if ((host === knownHost || host.endsWith(`.${knownHost}`)) && knownHost.length > bestLength) {
      best = name;
      bestLength = knownHost.length;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// 逐项解释
// ---------------------------------------------------------------------------

/**
 * 为一张待审批项生成解释：规范化域名、已知服务归类、动作标签与风险、
 * 可信清单命中关系、核对建议。纯本地规则，不发网络请求。
 * 结果不含任何决定/动作字段——助手只解释，最后点击归用户。
 */
export function explainApproval(item: unknown, trustedList?: unknown): ApprovalExplanation {
  try {
    const record = asRecord(item);
    const domain = normalizeDomain(readField(record, 'domain')) ?? '';
    const { risk, label } = classifyAction(readField(record, 'actionText'));
    const trusted = domain !== '' && isTrusted(domain, trustedList);
    const knownService = domain === '' ? undefined : knownServiceOf(domain);

    let advice: string;
    if (domain === '') {
      advice = '域名无法解析，请勿放行；先核对审批卡来源与完整域名，再由你亲自决定。';
    } else if (trusted && risk === 'high') {
      advice = '在你的可信清单内，但这是高风险动作：请逐项核对金额、对象与不可逆后果，确认无误后由你亲自点击。';
    } else if (trusted) {
      advice = '在你的可信清单内；仍请确认动作与你的预期一致，最后点击由你完成。';
    } else if (knownService !== undefined) {
      advice = `像是 ${knownService} 的域名，但不在你的可信清单内（已知服务不等于可信）；请核对域名拼写与动作内容，再由你亲自决定。`;
    } else {
      advice = '不在你的可信清单内，也不是已知服务域名；建议先核对来源与域名拼写，确认是你预期的操作再亲自点击。';
    }

    return {
      domain,
      ...(knownService !== undefined ? { knownService } : {}),
      actionLabel: label,
      risk,
      trusted,
      advice,
    };
  } catch {
    return {
      domain: '',
      actionLabel: '未知动作',
      risk: 'medium',
      trusted: false,
      advice: '无法解析这条审批信息，请勿放行；先核对来源，再由你亲自决定。',
    };
  }
}

// ---------------------------------------------------------------------------
// 本地审计记录（纯函数：不读写存储，持久化由调用方负责）
// ---------------------------------------------------------------------------

const CATEGORIES: readonly ActionCategory[] = ['post', 'email', 'checkout', 'delete', 'visit', 'unknown'];
const RISKS: readonly RiskLevel[] = ['high', 'medium', 'low'];
const DECISIONS: readonly AuditDecision[] = ['approved', 'rejected', 'unknown'];

const CATEGORY_RISK: Record<ActionCategory, RiskLevel> = {
  post: 'medium',
  email: 'medium',
  checkout: 'high',
  delete: 'high',
  visit: 'low',
  unknown: 'medium',
};

/**
 * 把任意输入清洗为一条审计记录；非对象输入返回 null（调用方丢弃）。
 * category 缺失/非法时尝试由 actionText 分类推导，risk 缺失/非法时
 * 按类别默认风险补齐——这样 ApprovalItem 形态也可直接入审计。
 */
function sanitizeAuditEntry(value: unknown): AuditEntry | null {
  const record = asRecord(value);
  if (!record) return null;
  const categoryRaw = readField(record, 'category');
  const riskRaw = readField(record, 'risk');
  const seenAtRaw = readField(record, 'seenAt');
  const decisionRaw = readField(record, 'decision');
  const category = CATEGORIES.includes(categoryRaw as ActionCategory)
    ? (categoryRaw as ActionCategory)
    : classifyAction(readField(record, 'actionText')).category;
  return {
    domain: normalizeDomain(readField(record, 'domain')) ?? '',
    category,
    risk: RISKS.includes(riskRaw as RiskLevel) ? (riskRaw as RiskLevel) : CATEGORY_RISK[category],
    seenAt: typeof seenAtRaw === 'number' && Number.isFinite(seenAtRaw) && seenAtRaw > 0 ? Math.floor(seenAtRaw) : 0,
    decision: DECISIONS.includes(decisionRaw as AuditDecision) ? (decisionRaw as AuditDecision) : 'unknown',
  };
}

function sanitizeAuditList(list: unknown): AuditEntry[] {
  const out: AuditEntry[] = [];
  for (const raw of asArray(list)) {
    const entry = sanitizeAuditEntry(raw);
    if (entry) out.push(entry);
  }
  return out;
}

/** cap 清洗：非法/缺省用 DEFAULT_AUDIT_CAP，钳制到 [0, MAX_AUDIT_CAP]。 */
function sanitizeCap(cap: unknown): number {
  if (typeof cap !== 'number' || !Number.isFinite(cap)) return DEFAULT_AUDIT_CAP;
  return Math.min(MAX_AUDIT_CAP, Math.max(0, Math.floor(cap)));
}

/**
 * 追加一条审计记录并按上限保留最新 cap 条。纯函数：不修改入参，
 * 返回新数组；既有记录与新记录都经清洗，非法条目丢弃。
 * cap 为 0 时返回空数组；非法 cap 用默认值，超大 cap 钳制到上限。
 */
export function appendAudit(list: unknown, entry: unknown, cap?: unknown): AuditEntry[] {
  try {
    const limit = sanitizeCap(cap);
    if (limit === 0) return [];
    const next = sanitizeAuditList(list);
    const sanitized = sanitizeAuditEntry(entry);
    if (sanitized) next.push(sanitized);
    return next.length > limit ? next.slice(next.length - limit) : next;
  } catch {
    return [];
  }
}

/** 汇总审计记录：总数、按类别/风险/决定计数、去重域名数、最近时间。 */
export function summarize(list: unknown): AuditSummary {
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<ActionCategory, number>;
  const byRisk = Object.fromEntries(RISKS.map((r) => [r, 0])) as Record<RiskLevel, number>;
  const byDecision = Object.fromEntries(DECISIONS.map((d) => [d, 0])) as Record<AuditDecision, number>;
  try {
    const entries = sanitizeAuditList(list);
    const domains = new Set<string>();
    let latestSeenAt: number | null = null;
    for (const entry of entries) {
      byCategory[entry.category] += 1;
      byRisk[entry.risk] += 1;
      byDecision[entry.decision] += 1;
      if (entry.domain !== '') domains.add(entry.domain);
      if (entry.seenAt > 0 && (latestSeenAt === null || entry.seenAt > latestSeenAt)) {
        latestSeenAt = entry.seenAt;
      }
    }
    return {
      total: entries.length,
      byCategory,
      byRisk,
      byDecision,
      distinctDomains: domains.size,
      latestSeenAt,
    };
  } catch {
    return { total: 0, byCategory, byRisk, byDecision, distinctDomains: 0, latestSeenAt: null };
  }
}

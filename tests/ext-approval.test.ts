import { describe, expect, it } from 'vitest';
import {
  appendAudit,
  classifyAction,
  explainApproval,
  isTrusted,
  normalizeDomain,
  summarize,
  DEFAULT_AUDIT_CAP,
  MAX_AUDIT_CAP,
  type AuditEntry,
} from '../ext/approval';
import { arb, forAll } from './pbt';

const entry = (over: Partial<AuditEntry> = {}): AuditEntry => ({
  domain: 'example.com',
  category: 'visit',
  risk: 'low',
  seenAt: 1000,
  decision: 'unknown',
  ...over,
});

describe('normalizeDomain', () => {
  it('规范化 URL / 裸主机 / 端口路径 / 尾点 / 大写', () => {
    expect(normalizeDomain('https://Example.COM:443/path?q=1')).toBe('example.com');
    expect(normalizeDomain('example.com/path')).toBe('example.com');
    expect(normalizeDomain('example.com.')).toBe('example.com');
    expect(normalizeDomain('  sub.Example.com  ')).toBe('sub.example.com');
    expect(normalizeDomain('example.com:8080/x')).toBe('example.com');
    expect(normalizeDomain('//example.com/x')).toBe('example.com');
    expect(normalizeDomain('.example.com')).toBe('example.com');
    expect(normalizeDomain('localhost:3000')).toBe('localhost');
    expect(normalizeDomain('[::1]:8080')).toBe('::1');
    expect(normalizeDomain('127.0.0.1')).toBe('127.0.0.1');
    // 十进制/十六进制 IP 伪装形态被归一为真实点分地址，不以原形命中清单。
    expect(normalizeDomain('2130706433')).toBe('127.0.0.1');
    expect(normalizeDomain('0x7f000001')).toBe('127.0.0.1');
    expect(isTrusted('2130706433', ['2130706433'])).toBe(true); // 两侧同归一到 127.0.0.1
    expect(isTrusted('2130706433', ['example.com'])).toBe(false);
  });

  it('userinfo 伪装只认真实主机', () => {
    expect(normalizeDomain('https://example.com@evil.com/')).toBe('evil.com');
    expect(normalizeDomain('https://user:pass@example.com/')).toBe('example.com');
  });

  it('国际化域名转 punycode，避免同形字显示', () => {
    const normalized = normalizeDomain('https://münchen.de/');
    expect(normalized).toMatch(/^xn--/);
  });

  it('非法输入一律 null', () => {
    for (const bad of [
      '',
      '   ',
      'not a domain',
      'exa mple.com',
      '*.example.com',
      'a_b.example.com',
      'javascript:alert(1)',
      'data:text/html,x',
      'ftp://example.com/',
      'example',
      'example.123',
      '-bad.example.com',
      'bad-.example.com',
      'example..com',
      '999.1.1.1',
      null,
      undefined,
      42,
      {},
      [],
      true,
    ]) {
      expect(normalizeDomain(bad), String(bad)).toBeNull();
    }
  });
});

describe('isTrusted（精确默认、子域显式 opt-in）', () => {
  it('精确匹配命中，大小写/尾点/URL 形态不影响', () => {
    expect(isTrusted('example.com', ['example.com'])).toBe(true);
    expect(isTrusted('EXAMPLE.com.', ['https://example.com/path'])).toBe(true);
  });

  it('默认不信任子域、父域与形似域', () => {
    expect(isTrusted('sub.example.com', ['example.com'])).toBe(false);
    expect(isTrusted('example.com', ['sub.example.com'])).toBe(false);
    expect(isTrusted('evil-example.com', ['example.com'])).toBe(false);
    expect(isTrusted('example.com.evil.com', ['example.com'])).toBe(false);
    expect(isTrusted('example.com', ['ample.com'])).toBe(false);
  });

  it('条目前导点显式 opt-in 子域（点边界）', () => {
    expect(isTrusted('sub.example.com', ['.example.com'])).toBe(true);
    expect(isTrusted('deep.sub.example.com', ['.example.com'])).toBe(true);
    expect(isTrusted('example.com', ['.example.com'])).toBe(true);
    expect(isTrusted('evil-example.com', ['.example.com'])).toBe(false);
    expect(isTrusted('example.com.evil.com', ['.example.com'])).toBe(false);
  });

  it('通配符/非法条目/空清单/非法目标永不命中', () => {
    expect(isTrusted('sub.example.com', ['*.example.com'])).toBe(false);
    expect(isTrusted('example.com', ['*'])).toBe(false);
    expect(isTrusted('example.com', [])).toBe(false);
    expect(isTrusted('example.com', null)).toBe(false);
    expect(isTrusted('example.com', 'example.com')).toBe(false);
    expect(isTrusted('', [''])).toBe(false);
    expect(isTrusted(null, [null])).toBe(false);
    expect(isTrusted('not a domain', ['not a domain'])).toBe(false);
  });

  it('已知服务不预置可信：清单为空时 google.com 也不命中', () => {
    expect(isTrusted('google.com', [])).toBe(false);
    expect(isTrusted('accounts.google.com', [])).toBe(false);
  });
});

describe('classifyAction', () => {
  it('五类动作与风险（中英文）', () => {
    expect(classifyAction('在论坛发帖')).toEqual({ category: 'post', risk: 'medium', label: '发帖' });
    expect(classifyAction('Post to timeline')).toMatchObject({ category: 'post', risk: 'medium' });
    expect(classifyAction('发送邮件给团队')).toMatchObject({ category: 'email', risk: 'medium' });
    expect(classifyAction('Send an email')).toMatchObject({ category: 'email', risk: 'medium' });
    expect(classifyAction('结账并付款 ¥99')).toEqual({
      category: 'checkout',
      risk: 'high',
      label: '结账付款',
    });
    expect(classifyAction('Complete checkout')).toMatchObject({ category: 'checkout', risk: 'high' });
    expect(classifyAction('删除这条记录')).toEqual({ category: 'delete', risk: 'high', label: '删除' });
    expect(classifyAction('Delete account data')).toMatchObject({ category: 'delete', risk: 'high' });
    expect(classifyAction('访问 example.com')).toEqual({
      category: 'visit',
      risk: 'low',
      label: '访问站点',
    });
    expect(classifyAction('Visit the site')).toMatchObject({ category: 'visit', risk: 'low' });
  });

  it('多类命中取最高风险', () => {
    expect(classifyAction('删除帖子').category).toBe('delete');
    expect(classifyAction('发送付款确认邮件').category).toBe('checkout');
    expect(classifyAction('打开页面并删除文件').category).toBe('delete');
  });

  it('未知/空/非字符串 → unknown + medium（不给低风险）', () => {
    for (const text of ['', '   ', '做点什么', null, undefined, 123, {}, []]) {
      expect(classifyAction(text)).toEqual({ category: 'unknown', risk: 'medium', label: '未知动作' });
    }
  });

  it('英文词边界避免误命中', () => {
    expect(classifyAction('Postpone the meeting').category).toBe('unknown');
    expect(classifyAction('Open mailbox settings').category).toBe('visit');
  });
});

describe('explainApproval', () => {
  it('可信命中只影响解释，不产生放行动作字段', () => {
    const result = explainApproval(
      { domain: 'example.com', actionText: '结账付款', seenAt: 1 },
      ['example.com'],
    );
    expect(result.trusted).toBe(true);
    expect(result.risk).toBe('high');
    expect(result.actionLabel).toBe('结账付款');
    expect(result.advice).toContain('可信清单');
    expect(result.advice).toContain('亲自');
    // 字段集精确锁定：无 allow/autoApprove/action/decision 等决定字段。
    expect(Object.keys(result).sort()).toEqual(
      ['actionLabel', 'advice', 'domain', 'risk', 'trusted'].sort(),
    );
    for (const key of Object.keys(result)) {
      expect(key).not.toMatch(/allow|approve|auto|action$|decision|click/i);
    }
  });

  it('已知服务归类但不在清单 → 不可信并明示已知≠可信', () => {
    const result = explainApproval(
      { domain: 'accounts.google.com', actionText: '访问站点', seenAt: 1 },
      [],
    );
    expect(result.knownService).toBe('Google');
    expect(result.trusted).toBe(false);
    expect(result.advice).toContain('不等于可信');
  });

  it('形似已知服务域名不归类', () => {
    for (const domain of ['evilgoogle.com', 'google.com.evil.com', 'google-login.example.com']) {
      const result = explainApproval({ domain, actionText: '访问', seenAt: 1 }, []);
      expect(result.knownService, domain).toBeUndefined();
      expect('knownService' in result).toBe(false);
      expect(result.trusted).toBe(false);
    }
  });

  it('未知域名不可信；非法域名不回显原文且建议勿放行', () => {
    const unknown = explainApproval({ domain: 'random-site.example', actionText: '发帖', seenAt: 1 }, [
      'example.com',
    ]);
    expect(unknown.trusted).toBe(false);
    expect(unknown.domain).toBe('random-site.example');

    const invalid = explainApproval({ domain: 'https://example.com@evil', actionText: '付款', seenAt: 1 }, [
      'example.com',
    ]);
    expect(invalid.domain).toBe('');
    expect(invalid.trusted).toBe(false);
    expect(invalid.advice).toContain('勿放行');
  });

  it('任意畸形 item 不抛错且保守降级', () => {
    for (const item of [null, undefined, 42, 'x', [], {}, { domain: 1, actionText: null }]) {
      const result = explainApproval(item, undefined);
      expect(result.trusted).toBe(false);
      expect(result.domain).toBe('');
      expect(result.risk).toBe('medium');
    }
  });
});

describe('审计 appendAudit / summarize', () => {
  it('追加返回新数组且不修改入参', () => {
    const before = [entry({ seenAt: 1 })];
    const after = appendAudit(before, entry({ seenAt: 2 }), 10);
    expect(after).toHaveLength(2);
    expect(before).toHaveLength(1);
    expect(after).not.toBe(before);
  });

  it('上限保留最新 cap 条；cap=0 清空；非法 cap 用默认；超大 cap 钳制', () => {
    const list = [entry({ seenAt: 1 }), entry({ seenAt: 2 }), entry({ seenAt: 3 })];
    expect(appendAudit(list, entry({ seenAt: 4 }), 2).map((e) => e.seenAt)).toEqual([3, 4]);
    expect(appendAudit(list, entry(), 0)).toEqual([]);
    expect(appendAudit(list, entry({ seenAt: 4 }), Number.NaN)).toHaveLength(4);
    expect(appendAudit(list, entry({ seenAt: 4 }), 'x')).toHaveLength(4);
    const huge = Array.from({ length: MAX_AUDIT_CAP + 5 }, (_, i) => entry({ seenAt: i + 1 }));
    expect(appendAudit(huge, entry({ seenAt: 99999 }), Number.MAX_SAFE_INTEGER)).toHaveLength(
      MAX_AUDIT_CAP,
    );
    expect(DEFAULT_AUDIT_CAP).toBeLessThanOrEqual(MAX_AUDIT_CAP);
  });

  it('清洗非法记录：丢弃非对象，字段降级，actionText 可推导类别', () => {
    const result = appendAudit(
      [null, 'junk', entry()],
      { domain: 'HTTPS://Example.COM/x', actionText: '删除文件', seenAt: -5, decision: 'maybe' },
      10,
    );
    expect(result).toHaveLength(2);
    expect(result[1]).toEqual({
      domain: 'example.com',
      category: 'delete',
      risk: 'high',
      seenAt: 0,
      decision: 'unknown',
    });
    expect(appendAudit(null, null, 10)).toEqual([]);
    expect(appendAudit('junk', entry(), 10)).toHaveLength(1);
  });

  it('summarize 计数/去重/最近时间，空与畸形输入全零', () => {
    const summary = summarize([
      entry({ domain: 'a.example.com', category: 'checkout', risk: 'high', seenAt: 10, decision: 'approved' }),
      entry({ domain: 'a.example.com', category: 'visit', risk: 'low', seenAt: 30, decision: 'rejected' }),
      entry({ domain: '', category: 'unknown', risk: 'medium', seenAt: 20 }),
      'junk',
    ]);
    expect(summary.total).toBe(3);
    expect(summary.byCategory.checkout).toBe(1);
    expect(summary.byRisk).toEqual({ high: 1, medium: 1, low: 1 });
    expect(summary.byDecision).toEqual({ approved: 1, rejected: 1, unknown: 1 });
    expect(summary.distinctDomains).toBe(1);
    expect(summary.latestSeenAt).toBe(30);

    const empty = summarize(undefined);
    expect(empty.total).toBe(0);
    expect(empty.latestSeenAt).toBeNull();
    expect(Object.values(empty.byCategory).every((n) => n === 0)).toBe(true);
  });
});

describe('属性测试', () => {
  it('任意输入：全部导出函数不抛错且结果保守', () => {
    forAll(
      arb.tuple(arb.jsonValue(2), arb.jsonValue(2), arb.jsonValue(1)),
      ([a, b, c]) => {
        const domain = normalizeDomain(a);
        expect(domain === null || normalizeDomain(domain) === domain).toBe(true); // 幂等
        expect(typeof isTrusted(a, b)).toBe('boolean');
        const classification = classifyAction(a);
        expect(['high', 'medium', 'low']).toContain(classification.risk);
        const explanation = explainApproval(a, b);
        expect(typeof explanation.trusted).toBe('boolean');
        if (explanation.domain === '') expect(explanation.trusted).toBe(false);
        // 解释结果永不携带决定/动作字段。
        for (const key of Object.keys(explanation)) {
          expect(key).not.toMatch(/allow|approve|auto|decision|click/i);
        }
        const appended = appendAudit(a, b, c);
        expect(Array.isArray(appended)).toBe(true);
        expect(appended.length).toBeLessThanOrEqual(MAX_AUDIT_CAP);
        const summary = summarize(a);
        expect(summary.total).toBeGreaterThanOrEqual(0);
        const counted = Object.values(summary.byCategory).reduce((sum, n) => sum + n, 0);
        expect(counted).toBe(summary.total);
      },
      { runs: 300, seed: 0xe78 },
    );
  });

  it('随机域名不在清单内 → 永不可信；清单含自身 → 精确命中', () => {
    const label = arb.string({ minLength: 1, maxLength: 10, chars: 'abcdefghijklmnopqrstuvwxyz0123456789' });
    forAll(
      arb.tuple(label, label, label),
      ([a, b, c]) => {
        const domain = `${a}.${b}.example`;
        const other = `${c}.other.example`;
        if (domain !== other) expect(isTrusted(domain, [other])).toBe(false);
        expect(isTrusted(domain, [])).toBe(false);
        expect(isTrusted(domain, [domain])).toBe(true);
        // 子域默认不连带信任。
        expect(isTrusted(`sub.${domain}`, [domain])).toBe(false);
        expect(isTrusted(`sub.${domain}`, [`.${domain}`])).toBe(true);
      },
      { runs: 200, seed: 0xe79 },
    );
  });

  it('审计上限：任意 cap 与追加次数下长度不超过清洗后 cap 且保留最新', () => {
    forAll(
      arb.tuple(arb.int(-5, 50), arb.int(0, 60)),
      ([cap, count]) => {
        let list: AuditEntry[] = [];
        for (let i = 1; i <= count; i++) list = appendAudit(list, entry({ seenAt: i }), cap);
        const effectiveCap = Math.max(0, cap);
        expect(list.length).toBe(Math.min(count, effectiveCap));
        if (list.length > 0) expect(list[list.length - 1].seenAt).toBe(count);
      },
      { runs: 100, seed: 0xe80 },
    );
  });

  it('随机动作文本：风险与类别组合恒在合法集合内', () => {
    forAll(
      arb.string({ maxLength: 60 }),
      (text) => {
        const { category, risk, label } = classifyAction(text);
        expect(['post', 'email', 'checkout', 'delete', 'visit', 'unknown']).toContain(category);
        expect(label.length).toBeGreaterThan(0);
        if (category === 'checkout' || category === 'delete') expect(risk).toBe('high');
        if (category === 'visit') expect(risk).toBe('low');
        if (category === 'unknown') expect(risk).toBe('medium');
      },
      { runs: 200, seed: 0xe81 },
    );
  });
});

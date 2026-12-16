// @vitest-environment happy-dom
/**
 * Incremental Timeline rendering: appending one question to 200 must create O(1) nodes.
 * Baseline (full rebuild): 402 createElement calls per append. Operation counts only.
 */
import { describe, expect, it, vi } from 'vitest';
import { TimelineView } from '../src/features/timeline/view';
import { arb, forAll } from './pbt';

const el = () => document.createElement('div');
const qs = (n: number, tag = '') =>
  Array.from({ length: n }, (_, i) => ({
    element: el(),
    text: `${tag}问题${i}标题`,
    searchText: `${tag}问题${i}标题全文内容`,
  }));
const snapshot = (view: TimelineView) =>
  [...view.nav.querySelectorAll('.mcb-item')]
    .map(
      (el) =>
        `${el.getAttribute('data-index')}|${el.getAttribute('title')}|${(el as HTMLElement).hidden}|${el.textContent}`,
    )
    .join('\n') +
  '##' +
  [...view.nav.querySelectorAll('.mcb-tick')].map((el) => el.getAttribute('data-index')).join(',') +
  '##' +
  view.nav.querySelector('#mcb-list-count')!.textContent;

describe('incremental timeline rendering', () => {
  it('appending 1 of 200 questions creates O(1) nodes and keeps row identity', () => {
    const view = new TimelineView(vi.fn(), vi.fn());
    document.body.append(view.nav);
    view.setQuestions(qs(200));
    const before = [...view.nav.querySelectorAll('.mcb-item')];
    const next = [...qs(200), { element: el(), text: '新问题', searchText: '新问题全文' }];
    let created = 0;
    const orig = document.createElement.bind(document);
    document.createElement = ((tag: string, opts?: ElementCreationOptions) => {
      created++;
      return orig(tag, opts);
    }) as typeof document.createElement;
    try {
      view.setQuestions(next);
    } finally {
      document.createElement = orig;
    }
    expect(created).toBeLessThanOrEqual(4); // tick + item (+ search mark only when filtering)
    const after = [...view.nav.querySelectorAll('.mcb-item')];
    expect(after).toHaveLength(201);
    expect(after[0]).toBe(before[0]);
    expect(after[199]).toBe(before[199]);
    view.dispose();
  });

  it('minimal counterexample: active, search and focus survive an append', () => {
    const view = new TimelineView(vi.fn(), vi.fn());
    document.body.append(view.nav);
    view.nav.hidden = false;
    view.setQuestions(qs(10));
    view.highlight(3);
    const input = view.nav.querySelector('input')!;
    input.value = '问题';
    input.dispatchEvent(new Event('input'));
    const focused = view.nav.querySelectorAll('.mcb-item')[3] as HTMLElement;
    focused.focus();
    view.setQuestions([...qs(10), { element: el(), text: '问题10标题', searchText: '问题10标题全文' }]);
    expect(view.nav.querySelector('.mcb-item[aria-current]')!.getAttribute('data-index')).toBe('3');
    expect(document.activeElement).toBe(focused);
    expect(view.nav.querySelector('#mcb-list-count')!.textContent).toBe('11 条匹配');
    view.dispose();
  });

  it('property: arbitrary insert/delete/edit sequences equal a fresh full render', () => {
    forAll(
      arb.record({ seed: arb.int(1, 99999), steps: arb.int(1, 8) }),
      ({ seed, steps }) => {
        let s = seed;
        const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
        const view = new TimelineView(vi.fn(), vi.fn());
        document.body.append(view.nav);
        let cur = qs(6);
        view.setQuestions(cur);
        for (let k = 0; k < steps; k++) {
          const op = Math.floor(rnd() * 4),
            at = Math.floor(rnd() * (cur.length + 1));
          const item = { element: el(), text: `插入${seed}-${k}题`, searchText: `插入${seed}-${k}题全文` };
          if (op === 0) cur = [...cur.slice(0, at), item, ...cur.slice(at)];
          else if (op === 1 && cur.length) cur = cur.filter((_, i) => i !== Math.min(at, cur.length - 1));
          else if (op === 2 && cur.length) cur = cur.map((q, i) => (i === Math.min(at, cur.length - 1) ? item : q));
          else cur = [...cur, item];
          view.setQuestions(cur);
          const fresh = new TimelineView(vi.fn(), vi.fn());
          document.body.append(fresh.nav);
          fresh.setQuestions(cur);
          expect(snapshot(view)).toBe(snapshot(fresh));
          fresh.dispose();
        }
        view.dispose();
      },
      { runs: 30 },
    );
  });
});

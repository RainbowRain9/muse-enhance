// @vitest-environment happy-dom
/**
 * Scoped streaming Phycat rescan: a change inside one block must not rescan the whole row.
 * Baseline (600-paragraph row, unclosed == in every paragraph, append to last paragraph):
 * whole-row pass = 1801 firstChild/nextSibling visits per batch; scoped pass is O(block).
 * Operation counts, not wall-clock thresholds (SPEC 3.4).
 */
import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { enhancePhycat } from '../src/runtime/phycat';
import { arb, forAll } from './pbt';

const cfg = { ...DEFAULTS, phycat: true };

function countVisits(fn: () => void): number {
  let n = 0;
  const descs: [object, string, PropertyDescriptor][] = [];
  for (const prop of ['firstChild', 'nextSibling'] as const) {
    let proto: object | null = Node.prototype;
    while (proto && !Object.getOwnPropertyDescriptor(proto, prop)) proto = Object.getPrototypeOf(proto);
    if (!proto) continue;
    const d = Object.getOwnPropertyDescriptor(proto, prop)!;
    descs.push([proto, prop, d]);
    Object.defineProperty(proto, prop, {
      ...d,
      get() {
        n++;
        return d.get!.call(this);
      },
    });
  }
  try {
    fn();
  } finally {
    for (const [p, k, d] of descs) Object.defineProperty(p, k, d);
  }
  return n;
}

const rowHtml = (paras: string[]) => `<div data-message-item="1">${paras.map((p) => `<p>${p}</p>`).join('')}</div>`;

describe('scoped highlight rescan', () => {
  it('appending to the last of 600 paragraphs visits O(block) nodes, not O(row)', () => {
    document.body.innerHTML = rowHtml(
      Array.from({ length: 600 }, (_, i) => `第${i}段普通文本 ==未闭合重点 继续填充文字内容。`),
    );
    const row = document.querySelector('[data-message-item]')!;
    enhancePhycat(cfg, [row]);
    const lastP = row.lastElementChild as HTMLElement;
    const text = lastP.firstChild as Text;
    let scoped = 0,
      full = 0;
    for (let k = 0; k < 20; k++) {
      text.nodeValue += '增';
      scoped += countVisits(() => enhancePhycat(cfg, [row], new Map([[row, [lastP]]])));
      full += countVisits(() => enhancePhycat(cfg, [row]));
    }
    expect(scoped / 20).toBeLessThan(30);
    expect(full / scoped).toBeGreaterThan(50);
  });

  it('minimal counterexample: inline strong mark and callout inside the changed block still enhance', () => {
    document.body.innerHTML = `<div data-message-item="1"><p>前段 ==甲==</p><p>==<strong>乙</strong>== 与 ==🔴丙==</p><blockquote><p>[!note] 标题</p><p>正文 ==丁==</p></blockquote></div>`;
    const row = document.querySelector('[data-message-item]')!;
    const blocks = [...row.children] as HTMLElement[];
    enhancePhycat(cfg, [row], new Map([[row, [blocks[1], blocks[2]]]]));
    expect(blocks[0].querySelector('mark')).toBeNull(); // untouched block not rescanned
    expect(blocks[1].querySelector('strong')!.dataset.mcbMarkInline).toBe('1');
    expect(blocks[1].querySelector('mark')!.textContent).toBe('丙');
    expect(blocks[2].classList.contains('mcb-callout')).toBe(true);
    expect(blocks[2].querySelector('mark')!.textContent).toBe('丁');
  });

  it('property: scoped streaming equals whole-row streaming at arbitrary split points', () => {
    const pieces = [
      '普通文本',
      '==重点==',
      '==🔴红色==',
      '==<strong>粗体</strong>==',
      'a == b',
      '===三等===',
      '结尾==未闭合',
    ];
    forAll(
      arb.record({
        seedParas: arb.int(1, 6),
        cutSeed: arb.int(0, 9999),
        pick: arb.int(0, pieces.length - 1),
      }),
      ({ seedParas, cutSeed, pick }) => {
        const paras = Array.from({ length: seedParas }, (_, i) => `第${i}段 ${pieces[(pick + i) % pieces.length]}`);
        const stream = `流式 ${pieces[pick]} 继续 ${pieces[(pick + 3) % pieces.length]}`;
        const mk = () => {
          const host = document.createElement('div');
          host.innerHTML = rowHtml([...paras, '']);
          document.body.append(host);
          return host.firstElementChild as HTMLElement;
        };
        const scopedRow = mk(),
          fullRow = mk();
        enhancePhycat(cfg, [scopedRow]);
        enhancePhycat(cfg, [fullRow]);
        // Deterministic pseudo-random cut points from cutSeed.
        let s = cutSeed + 1;
        const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
        const cuts = [...new Set(Array.from({ length: 5 }, () => Math.floor(rnd() * stream.length)))].sort(
          (a, b) => a - b,
        );
        for (const end of [...cuts, stream.length]) {
          const sp = scopedRow.lastElementChild as HTMLElement,
            fp = fullRow.lastElementChild as HTMLElement;
          sp.textContent = stream.slice(0, end);
          fp.textContent = stream.slice(0, end);
          enhancePhycat(cfg, [scopedRow], new Map([[scopedRow, [sp]]]));
          enhancePhycat(cfg, [fullRow]);
          expect(sp.innerHTML).toBe(fp.innerHTML);
        }
        expect(scopedRow.innerHTML).toBe(fullRow.innerHTML);
        scopedRow.parentElement!.remove();
        fullRow.parentElement!.remove();
      },
      { runs: 40 },
    );
  });
});

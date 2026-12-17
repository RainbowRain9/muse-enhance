import { OWN, ROW, syncAttrSet } from '../../core/dom';
import { enhancePhycat, revertCallouts, revertHighlights } from '../../runtime/phycat';
import type { FeatureContext, FeaturePlugin, MuseConfig } from '../../types/config';

const ATTR = 'data-mcb-md', PHY_ATTR = 'data-mcb-md-phy';
const PROSE = '[class*="prose"],[class*="markdown" i],[role="textbox"].max-w-none';
const CAND = `[class*="bg-fill-primary"] > [class*="overflow-y-auto"],.min-h-0.flex-1.overflow-y-auto.px-6,${PROSE}`;
const CHAT = `#hatch-chat-scroll,[role="log"],${ROW},[data-hatch-chat-composer-anchor],[data-mcb-bg-card="1"]`;
const SKIP_ANC = `${OWN},[data-mcb-gen],${CHAT},aside,nav,header,footer,[role="menu"],[role="listbox"],[role="tablist"]`;
const SKIP_IN = `${CHAT},textarea,[role="tablist"],[role="switch"]`;

export function isMarkdownPreview(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected || el.closest(SKIP_ANC) || el.querySelector(SKIP_IN) || (el.textContent || '').trim().length < 16) return false;
  let rich = 0, paras = 0;
  for (const n of el.querySelectorAll('h1,h2,h3,h4,blockquote,table,ul,ol,hr,p')) {
    if (n.closest('pre,code,button,[role="button"],nav')) continue;
    if (n.tagName === 'P') paras++; else rich++;
    if (rich && rich + paras >= 2) break;
  }
  return ((el.matches(PROSE) || !!el.querySelector(PROSE)) && rich + paras >= 1) || (rich >= 1 && rich + paras >= 2) || paras >= 2;
}

export function findMarkdownPreviews(root: ParentNode = document): HTMLElement[] {
  const cands = [...root.querySelectorAll<HTMLElement>(CAND)].filter(isMarkdownPreview);
  return cands.filter((el) => !cands.some((other) => other !== el && other.contains(el)));
}

const marked = new Set<Element>(), phyMarked = new Set<Element>(), fileMarked = new Set<Element>();
const FILE_RE = /\S+\.(md|markdown|txt|json|pdf|docx?|xlsx?|csv|png|jpe?g|zip)$/i;
/** Inline attachment preview cards in chat: a filename leaf + extension badge + preview text.
 * Smallest ancestor holding all three (never the message row itself); no match, no marking. */
export function findFileCards(root: ParentNode = document): HTMLElement[] {
  const out = new Set<HTMLElement>();
  for (const leaf of root.querySelectorAll<HTMLElement>('[data-message-item] :is(span,div,p)')) {
    if (leaf.childElementCount || leaf.closest('pre,code,a,button,[data-mcb-gen]')) continue;
    const name = (leaf.textContent || '').trim(), ext = name.match(FILE_RE)?.[1];
    if (!ext || name.length > 120) continue;
    for (let el = leaf.parentElement, d = 0; el && d < 10 && !el.matches('[data-message-item]'); el = el.parentElement, d++) {
      // Real host widget structure (2026-12-17): widget-presentation > max-w-[36rem] >
      // span.group/card > span.rounded-22 > span.p-1 > span.rounded-18 > div.overflow-hidden.
      // The card shell is the group/card ancestor at any depth; badge may be absent there.
      if (el.className.includes('group/card') && (el.textContent || '').trim().length > name.length + 40) { out.add(el); break; }
      const badge = [...el.querySelectorAll<HTMLElement>('span,div')].some((n) => !n.childElementCount && (n.textContent || '').trim().toUpperCase() === ext.toUpperCase());
      if (badge && (el.textContent || '').trim().length > name.length + 40 && el.childElementCount <= 5) { out.add(el); break; }
    }
  }
  return [...out].filter((el) => ![...out].some((o) => o !== el && o.contains(el)));
}
const revert = (el: Element) => { revertCallouts(el); revertHighlights(el); };

export function syncMarkdownPreviews(cfg: MuseConfig, root: ParentNode = document): HTMLElement[] {
  const list = cfg.mdPreview ? findMarkdownPreviews(root) : [];
  syncAttrSet(fileMarked, new Set(cfg.mdPreview ? findFileCards(root) : []), 'data-mcb-file-card');
  const next = new Set<Element>(list);
  const phyNext = new Set<Element>(cfg.mdPreview && cfg.mdPreviewPhycat ? list : []);
  for (const el of marked) if (!phyNext.has(el)) revert(el);
  syncAttrSet(marked, next, ATTR);
  syncAttrSet(phyMarked, phyNext, PHY_ATTR);
  if (phyNext.size) enhancePhycat(cfg, phyNext);
  return list;
}

let lastSig = '';
const apply = (ctx: FeatureContext) => {
  const cfg = ctx.getConfig();
  if (!cfg.mdPreview) { lastSig = ''; if (marked.size || fileMarked.size) syncMarkdownPreviews(cfg); return; }
  // Cheap signature before the candidate scan: route, flags, candidate count and their direct
  // child counts. Unchanged means the same previews; only their Phycat content may need enhancing.
  const signature = () => {
    const cands = document.querySelectorAll(CAND);
    let kids = 0; for (const c of cands) kids += c.childElementCount;
    return [location.href, cfg.mdPreviewPhycat, cfg.phycat, cfg.phycatCallout, cfg.phycatMark, cands.length, kids, marked.size, document.querySelectorAll(ROW).length, fileMarked.size].join('|');
  };
  if (signature() === lastSig && [...marked].every((el) => el.isConnected) && [...fileMarked].every((el) => el.isConnected)) {
    if (cfg.mdPreviewPhycat && marked.size) enhancePhycat(cfg, marked);
    return;
  }
  syncMarkdownPreviews(cfg);
  lastSig = signature(); // after marking, so marked.size in the signature is the resting value
};
const dispose = () => {
  lastSig = '';
  for (const el of marked) revert(el);
  syncAttrSet(marked, new Set(), ATTR);
  syncAttrSet(phyMarked, new Set(), PHY_ATTR);
  syncAttrSet(fileMarked, new Set(), 'data-mcb-file-card');
};

export const mdPreviewPlugin: FeaturePlugin = { id: 'md-preview', name: '文件预览 Markdown 美化', init: apply, onRefresh: apply, onAppearance: apply, dispose };

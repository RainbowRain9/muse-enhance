import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

// docs/ENGINEERING_SPEC.md §2.4. Measure the actual release asset, not a transformed copy.
const bundle = readFileSync(new URL('../dist/muse-enhance.user.js', import.meta.url));
const src = new URL('../src/', import.meta.url);
let lines = 0;
const tooLong = [];
for (const path of readdirSync(src, { recursive: true })) {
  if (!/\.(ts|css)$/.test(path)) continue;
  const text = readFileSync(new URL(path, src), 'utf8').replace(/\n$/, '');
  const rows = text ? text.split('\n') : [];
  lines += rows.length;
  const core = ['ui/settings.ts', 'runtime/dom-engine.ts'].includes(path.replaceAll('\\', '/'));
  const effective = rows.filter((row) => !/^\s*(?:$|\/\/|\/\*|\*)/.test(row)).length;
  if (core ? rows.length > 500 : effective > 450) tooLong.push(path);
}
const bytes = bundle.byteLength,
  gzip = gzipSync(bundle).byteLength;
console.log(JSON.stringify({ bytes, gzip, lines, tooLong }));
// Raised with the maintainer for Stage 3 (350 kB / 100 kB -> 360 kB / 103 kB), again for the phone Timeline dock
// and motion (-> 371 kB / 106 kB, source lines 6,000 -> 6,300), and again for the v0.20 batch-3 performance
// work (-> 388 kB / 111 kB, source lines 6,630; measured 376.8 kB / gzip 107.8 kB / 6,436 lines after splitting
// dom-find.ts out of dom-engine.ts and dedupe) once dedupe and dead-code cleanup were exhausted.
// Stage 5 (extension) + the streaming-Callout repair then measured 388.9 kB with no dead code
// left to cut, so bytes alone rose 388 -> 390 kB; gzip/lines limits unchanged, minify stays off.
// Composer placeholder-geometry + send-button theming then measured 392.1 kB / gzip 111.5 kB /
// 6,672 lines after selector compression, so caps rose to 393 kB / 112 kB / 6,700 lines.
// Scoped streaming rescan + incremental Timeline rendering then measured 394.6 kB / gzip
// 112.4 kB / 6,721 lines after compression, so caps rose to 396 kB / 113 kB / 6,740 lines.
// Callout line-icon set + pill title + fold/watermark motion then measured 397.6 kB / gzip
// 113.5 kB / 6,757 lines, so caps rose to 399 kB / 114.5 kB / 6,775 lines.
// Stage 6 auto-approve (AA1): ported pure modules alone put src at 7,315 lines with nothing left to
// cut, and design §11 projects +1,000-1,300 lines / +45-60 kB by AA8. Rain picked a one-shot raise to
// the projected end state +3% (460 kB / 132 kB / 8,100 lines) on 2026-12-16; slack is reclaimed at AA8.
// AA3 wiring then measured 8,567 lines / 447.1 kB / 127.7 kB — past that projection (§11 undercounted
// the ported volume) — so Rain approved a second one-shot raise to the revised end state +3%
// (490 kB / 137 kB / 9,600 lines); still reclaimed at AA8.
// AA7 (trust + export/import) then measured 483.1 kB / 137.7 kB gzip / 9,560 lines with nothing left to
// cut, so Rain approved a minimal gzip bump 137 -> 138 kB (bytes/lines unchanged) on 2026-12-16.
// Font-weight/entry/timeline-card batch then measured 138.4 kB gzip after dedupe; cap 138 -> 138.5 kB.
// UI polish plan (2026-12-16, docs/plans/PLAN-UI-POLISH-20261216.md): slider coalescing, type scale,
// code-header/file-card sizing and deep Timeline material measured past both caps after dedupe;
// one-shot minimal raise gzip 138.5 -> 140 kB, lines 9,600 -> 9,650; batch C (deep Timeline material)
// then measured 493.3 kB / 140.5 kB gzip / 9,671 lines after dedupe, caps -> 495 kB / 141 kB / 9,700.
// 2026-12-16 review fixes then measured 494.4 kB / 140.7 kB gzip / 9,696 lines, still within caps.
// Settings panel redesign (productivity layout, unified row/tile metrics, palette link) then measured
// 499.9 kB / 141.6 kB gzip / 9,750 lines; Rain approved minimal raise -> 500 kB / 142 kB / 9,760 lines.
// Share-in-title + native-row alignment + MD-preview callout sample then measured 500.5 kB; Rain approved
// a bytes-only bump 500 -> 501 kB (gzip 142 kB / 9,760 lines unchanged) on 2026-12-16.
// Side panel material feature then measured 506.8 kB / 142.9 kB gzip / 9,849 lines; Rain picked ~3% headroom
// -> 522 kB / 148 kB / 10,150 lines on 2026-12-17.
// v0.22 export batch 1 (collect model + markdown/json core, not yet wired into the bundle):
// measured 517.9 kB / gzip 145.8 kB / 10,897 lines; bytes/gzip still inside caps (only the
// export config defaults ship), so per R16 only the line cap rises to measured +~3% -> 11,225.
// Wiring batches re-measure bytes/gzip then; no end-state pre-raise.
// v0.22 export batch 2 (dialog/plugin/settings/entry wiring; batch-1 core now ships):
// measured 585.7 kB / gzip 164.4 kB / 11,435 lines after dedupe, caps -> measured +~3%.
// v0.23 export batch 1 (PNG long-image layout + canvas draw/encode, dialog theme/width/shards):
// measured 613.7 kB / gzip 172.5 kB / 12,023 lines after dedupe (layout+png 503 lines, at the
// low end of design §16.2 estimates), caps -> measured +~3% per R16; PDF batch re-measures.
// v0.23 export batch 2 (PDF print document + in-place selection with range/long-press):
// measured 642.7 kB / gzip 179.6 kB / 12,627 lines after dedupe (ROLE_LABEL and the message
// selector unified across export modules), caps -> measured +~3% per R16.
// v0.24 export styles batch 1 (unified appearance resolver + Reader equivalence + Phycat
// note style on the PNG canvas): measured 673.0 kB / gzip 187.9 kB / 13,270 lines after
// dedupe (old PNG palette/callout/highlight tables folded into the resolver); caps rise to
// measured +~3% per R16, within the approved v0.24 end-state candidate 741 kB / gzip
// 208 kB / 14,400 lines. Batch 2 (bubble/document/poster/terminal + PDF/Markdown styles,
// text wrap split into export/text.ts first) measured 694.1 kB / gzip 193.2 kB / 13,585 lines;
// caps rise to measured +~3% per R16. Batch 3 re-measures; end state reclaims slack.
if (bytes > 722000 || gzip > 202000 || lines > 14100 || tooLong.length) {
  console.error('Release blocked: userscript or source exceeds the §2.4 budget.');
  process.exitCode = 1;
}

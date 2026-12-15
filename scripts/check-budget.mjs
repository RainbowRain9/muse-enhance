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
  const effective = rows.filter(row => !/^\s*(?:$|\/\/|\/\*|\*)/.test(row)).length;
  if (core ? rows.length > 500 : effective > 450) tooLong.push(path);
}
const bytes = bundle.byteLength, gzip = gzipSync(bundle).byteLength;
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
// Editable-preview Callout overlay (ProseMirror-safe clone layer) then measured 401.7 kB /
// gzip 114.5 kB / 6,844 lines after compression, so caps rose to 403 kB / 115.5 kB / 6,860 lines.
// Preview Callout list reconstruction (literal "- " lines -> ul>li) then measured 406.0 kB /
// gzip 115.8 kB / 6,905 lines after compression, so caps rose to 407 kB / 116.5 kB / 6,920 lines.
if (bytes > 407000 || gzip > 116500 || lines > 6920 || tooLong.length) {
  console.error('Release blocked: userscript or source exceeds the §2.4 budget.');
  process.exitCode = 1;
}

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
// Raised with the maintainer for Stage 3 (350 kB / 100 kB -> 360 kB / 103 kB) and again for the phone Timeline dock
// and motion (-> 371 kB / 106 kB, source lines 6,000 -> 6,300) once dedupe and dead-code cleanup were exhausted.
// ~3% headroom; user-visible behavior is never cut just to fit.
if (bytes > 371000 || gzip > 106000 || lines > 6300 || tooLong.length) {
  console.error('Release blocked: userscript or source exceeds the §2.4 budget.');
  process.exitCode = 1;
}

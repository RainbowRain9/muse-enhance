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
// Raised with the maintainer for Stage 3: the retired 350 kB / 100 kB caps left 7 bytes of gzip headroom, which
// would fail any later fix. ~3% headroom now; user-visible behavior is never cut just to fit.
if (bytes > 360000 || gzip > 103000 || lines > 6000 || tooLong.length) {
  console.error('Release blocked: userscript or source exceeds the §2.4 budget.');
  process.exitCode = 1;
}

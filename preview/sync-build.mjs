#!/usr/bin/env node
// Copy the current userscript build into preview/muse-enhance.test.js, remove the
// top-frame guard so the same bundle also runs inside preview/frame.html's 393px iframe, and
// force the animated branch (see MOTION below). The real dist/ build is never modified.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const src = resolve(root, 'dist/muse-enhance.user.js');
const out = resolve(here, 'muse-enhance.test.js');
if (!existsSync(src)) {
  console.error('[preview] dist/muse-enhance.user.js not found — run `pnpm build` first');
  process.exit(1);
}
const code = readFileSync(src, 'utf8');
const patched = code.replace(
  /if \(window\.top === window\.self && true\) \{/,
  'if (true) {',
);
if (patched === code) {
  console.error('[preview] top-frame guard pattern not found; inspect dist/muse-enhance.user.js');
  process.exit(1);
}
// This desktop runs with reduced motion on (GTK gtk-enable-animations=false), so Chrome and the in-app
// browser report prefers-reduced-motion: reduce and every motion rule in the bundle is dead in the
// showcase (e.g. the H1 underline snaps instead of extending). Rewrite only the preview copy: the CSS
// media queries in place, plus a matchMedia shim in front for the JS-side probes (Callout fold, Timeline).
const MOTION_QUERY = /@media \(prefers-reduced-motion\s*:\s*(?:no-preference|reduce)\)/g;
const queries = (patched.match(MOTION_QUERY) ?? []).length;
if (!queries) {
  console.error('[preview] prefers-reduced-motion media queries not found; inspect dist/muse-enhance.user.js');
  process.exit(1);
}
const MOTION_SHIM = `(()=>{const o=window.matchMedia&&window.matchMedia.bind(window);if(!o)return;window.matchMedia=q=>/prefers-reduced-motion/.test(q)?{matches:!/:\\s*reduce\\b/.test(q),media:q,onchange:null,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false}}:o(q)})();\n`;
const forced = MOTION_SHIM + patched
  .replace(/@media \(prefers-reduced-motion\s*:\s*no-preference\)/g, '@media all')
  .replace(/@media \(prefers-reduced-motion\s*:\s*reduce\)/g, '@media not all');
writeFileSync(out, forced);
console.log(`[preview] synced ${src} -> ${out} (${forced.length} bytes, motion forced in ${queries} media queries)`);

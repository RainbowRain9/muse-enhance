#!/usr/bin/env node
// Assemble the static GitHub Pages demo from preview/ + the built userscript.
// preview/ is the local fidelity harness; the published site only ships the public files
// listed below plus the real release bundle (unmodified, so prefers-reduced-motion is respected).
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const preview = join(root, 'preview');
const out = join(root, 'dist-demo');
const bundle = join(root, 'dist', 'muse-enhance.user.js');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

if (!existsSync(bundle)) {
  console.error('[demo] dist/muse-enhance.user.js not found — run `pnpm build` first');
  process.exit(1);
}

const PUBLIC_FILES = ['index.html', 'preview.css', 'app.js', 'conversations.js', 'route-pages.js'];
for (const file of PUBLIC_FILES) {
  if (!existsSync(join(preview, file))) {
    console.error(`[demo] missing preview/${file}`);
    process.exit(1);
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const file of PUBLIC_FILES) copyFileSync(join(preview, file), join(out, file));
cpSync(join(preview, 'assets'), join(out, 'assets'), { recursive: true });

// Load the release bundle under its real name; local preview keeps its patched test copy.
copyFileSync(bundle, join(out, 'muse-enhance.user.js'));

let html = readFileSync(join(out, 'index.html'), 'utf8');
html = html.replace(/muse-enhance\.test\.js(\?v=[^"']+)?/g, `muse-enhance.user.js?v=${pkg.version}`);
html = html.replace(/(\.(?:js|css))\?v=[^"']+/g, `$1?v=${pkg.version}`);
if (html.includes('muse-enhance.test.js') || !html.includes(`muse-enhance.user.js?v=${pkg.version}`)) {
  console.error('[demo] index.html script rewrite failed');
  process.exit(1);
}
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, '.nojekyll'), '');

console.log(`[demo] built dist-demo for v${pkg.version} (${PUBLIC_FILES.length} files + assets + userscript)`);

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const sourcePath = resolve(rootDir, 'muse-chat-beautify.user.js');
const targetPath = resolve(rootDir, 'src/legacy/boot-runtime.js');

if (!existsSync(sourcePath)) {
  console.error(`[import-legacy] Source not found: ${sourcePath}`);
  process.exit(1);
}

const raw = readFileSync(sourcePath, 'utf8');
if (raw.includes('mountSettingsV2') || raw.includes('mcb-v2-sidebar')) {
  console.log('[import-legacy] Root script is already a built v0.13+ bundle; keeping existing src/legacy/boot-runtime.js.');
  process.exit(0);
}

const metaEndIdx = raw.indexOf('// ==/UserScript==');
const body = metaEndIdx >= 0 ? raw.slice(metaEndIdx + '// ==/UserScript=='.length).trim() : raw.trim();

const patchedBody = body
  .replace(
    /const \$ = \(s, r = document\) => r\.querySelector\(s\);\s*\n\s*const \$\$ = \(s, r = document\) => \[\.\.\.r\.querySelectorAll\(s\)\];/,
    `const $ = (s, r = document) => {
    const hit = r.querySelector(s);
    if (hit) return hit;
    if (r && r.id === 'mcb-root') {
      const emb = document.getElementById('mcb-native-embed');
      if (emb && !r.contains(emb)) return emb.querySelector(s);
    }
    return null;
  };
  const $$ = (s, r = document) => {
    const res = [...r.querySelectorAll(s)];
    if (r && r.id === 'mcb-root') {
      const emb = document.getElementById('mcb-native-embed');
      if (emb && !r.contains(emb)) res.push(...emb.querySelectorAll(s));
    }
    return res;
  };`,
  )
  .replace(
    /function refresh\(\) \{/,
    'function refresh() {\n    try { hooks.onRefresh?.(); } catch {}',
  )
  .replace(
    /function applyAppearance\(\) \{/,
    'function applyAppearance() {\n    try { hooks.onAppearance?.(); } catch {}',
  )
  .replace(
    /if \(!settingsEl\.hidden && !root\.contains\(e\.target\)\) settingsEl\.hidden = true;/,
    "if (!settingsEl.hidden && !settingsEl.classList.contains('mcb-v2-embedded') && !root.classList.contains('mcb-v2-peek') && !root.contains(e.target) && !settingsEl.contains(e.target)) settingsEl.hidden = true;",
  );

const wrapped = `// Auto-imported from muse-chat-beautify.user.js via scripts/import-legacy.mjs
// Do not edit directly if syncing from root single-file script; migrate modules into src/features/ instead.
/* eslint-disable */

export function bootLegacyRuntime(hooks = {}) {
  const __mcbRegisterMenu = hooks.registerMenuCommand;
  const GM_registerMenuCommand = typeof __mcbRegisterMenu === 'function'
    ? __mcbRegisterMenu
    : (typeof globalThis.GM_registerMenuCommand === 'function' ? globalThis.GM_registerMenuCommand : undefined);

${patchedBody}
}
`;

mkdirSync(dirname(targetPath), { recursive: true });
writeFileSync(targetPath, wrapped, 'utf8');
console.log(`[import-legacy] Generated ${targetPath} (${wrapped.length} bytes)`);

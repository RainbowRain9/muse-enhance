import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (m) => {
  console.error('check-ext:', m);
  process.exitCode = 1;
};
const readAll = (dir) =>
  readdirSync(dir, { recursive: true })
    .filter((f) => /\.(js|html|json|css)$/.test(f))
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');
for (const [dir, subset] of [
  ['dist-ext', false],
  ['dist-ext-store', true],
]) {
  const out = join(root, dir);
  if (!existsSync(join(out, 'manifest.json'))) {
    fail(`${dir} missing manifest (run build first)`);
    continue;
  }
  const m = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  if (m.manifest_version !== 3) fail(`${dir} manifest_version`);
  if (JSON.stringify(m.permissions) !== JSON.stringify(['storage', 'contextMenus']))
    fail(`${dir} permissions ${m.permissions}`);
  if (JSON.stringify(m.host_permissions) !== JSON.stringify(['https://muse.ai/*', 'https://museai.com/*']))
    fail(`${dir} host_permissions`);
  const [content, bridge] = m.content_scripts;
  if (content.run_at !== 'document_start' || content.all_frames !== false || content.world !== 'ISOLATED')
    fail(`${dir} content script`);
  if (bridge.world !== 'MAIN' || bridge.run_at !== 'document_start' || bridge.all_frames !== false)
    fail(`${dir} bridge`);
  for (const f of [
    'content.js',
    'bridge.js',
    'sw.js',
    'popup.html',
    'options.html',
    'welcome.html',
    'core.css',
    'icons/icon128.png',
    '_locales/zh_CN/messages.json',
    '_locales/en/messages.json',
  ])
    if (!existsSync(join(out, f))) fail(`${dir} missing ${f}`);
  const coreCss = existsSync(join(out, 'core.css')) ? readFileSync(join(out, 'core.css'), 'utf8') : '';
  if (!coreCss.includes('#mcb-settings') || !coreCss.includes('.mcb-native-nav-btn'))
    fail(`${dir} core.css missing settings CSS (CSP-exempt panel styles)`);
  const all = readAll(out);
  // Approval boundary: approval sources must contain no programmatic clicking at all.
  for (const f of ['ext/approval.ts', 'ext/approval-content.ts'])
    if (/\.click\s*\(/.test(readFileSync(join(root, f), 'utf8')))
      fail(`${f} contains .click() — auto-approval forbidden`);
  if (subset) {
    for (const marker of ['mcb-v2-custom-css', 'mcb-font-url', '分享码附带自定义 CSS'])
      if (all.includes(marker)) fail(`store subset still contains ${marker}`);
  } else if (!all.includes('mcb-v2-custom-css')) fail('full ext missing custom CSS editor');
  const bytes = readdirSync(out, { recursive: true }).reduce((n, f) => {
    const p = join(out, f);
    return n + (statSync(p).isFile() ? statSync(p).size : 0);
  }, 0);
  console.log(JSON.stringify({ dir, subset, bytes, version: m.version }));
}

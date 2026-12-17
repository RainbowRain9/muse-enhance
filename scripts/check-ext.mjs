import { execFileSync } from 'node:child_process';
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
// Approval-related sources: the feature directory (click.ts exempt), the approval storage/config
// layers, and the extension's approval pipeline (content / MAIN bridge).
const approvalSources = () =>
  readdirSync(join(root, 'src/features/auto-approve'), { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts') && e.name !== 'click.ts')
    .map((e) => `src/features/auto-approve/${e.name}`)
    .concat(['src/core/approval-store.ts', 'src/config/approval-rules.ts', 'ext/content.ts', 'ext/bridge.ts']);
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
  // Classic-script entries must stay IIFE-wrapped: unwrapped top-level vars land on window,
  // where accessors like window.status convert them to strings (v0.21.1 panel never mounted).
  for (const f of ['content.js', 'bridge.js', 'sw.js']) {
    const js = existsSync(join(out, f)) ? readFileSync(join(out, f), 'utf8') : '';
    if (!/^\(function|^\(\(\) ?=>/.test(js.trimStart())) fail(`${dir} ${f} not IIFE-wrapped`);
    if (/^var status\b/m.test(js)) fail(`${dir} ${f} top-level var status collides with window.status`);
  }
  const optionsHtml = existsSync(join(out, 'options.html')) ? readFileSync(join(out, 'options.html'), 'utf8') : '';
  if (!optionsHtml.includes('id="open-settings"') || !optionsHtml.includes('id="open-productivity"'))
    fail(`${dir} options page missing open-settings buttons`);
  const coreCss = existsSync(join(out, 'core.css')) ? readFileSync(join(out, 'core.css'), 'utf8') : '';
  if (!coreCss.includes('#mcb-settings') || !coreCss.includes('.mcb-native-nav-btn'))
    fail(`${dir} core.css missing settings CSS (CSP-exempt panel styles)`);
  const all = readAll(out);
  // Approval boundary (stage 6, design §10): programmatic clicking on approval cards is allowed in
  // exactly one file — src/features/auto-approve/click.ts (pre-click re-check enforced there).
  // Every other approval-related source must contain none, and the MAIN-world bridge bundle must
  // never click anything (it marks; the reader decides).
  for (const f of approvalSources())
    if (/\.click\s*\(/.test(readFileSync(join(root, f), 'utf8')))
      fail(`${f} contains .click() — only src/features/auto-approve/click.ts may click approval cards`);
  if (/\.click\s*\(/.test(readFileSync(join(out, 'bridge.js'), 'utf8')))
    fail(`${dir}/bridge.js contains .click() — the MAIN-world bridge must stay read-only`);
  if (subset) {
    for (const marker of ['mcb-v2-custom-css', 'mcb-font-url', '分享码附带自定义 CSS'])
      if (all.includes(marker)) fail(`store subset still contains ${marker}`);
  } else if (!all.includes('mcb-v2-custom-css')) fail('full ext missing custom CSS editor');
  // 验收对象是最终 ZIP 本身（astra P1-5）：条目清单必须与输出目录文件清单完全一致
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const zipPath = join(
    root,
    'dist-ext-zip',
    `enhance-for-muse-chrome-edge-${subset ? 'store' : 'full'}-v${pkg.version}.zip`,
  );
  if (!existsSync(zipPath)) fail(`${dir} missing release zip ${zipPath}`);
  else {
    const zipEntries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && !f.endsWith('/'))
      .sort();
    const dirEntries = readdirSync(out, { recursive: true })
      .filter((f) => statSync(join(out, f)).isFile())
      .map((f) => f.split('\\').join('/'))
      .sort();
    if (JSON.stringify(zipEntries) !== JSON.stringify(dirEntries))
      fail(`${dir} zip entries differ from directory: zip=${zipEntries.join(',')} dir=${dirEntries.join(',')}`);
  }
  const bytes = readdirSync(out, { recursive: true }).reduce((n, f) => {
    const p = join(out, f);
    return n + (statSync(p).isFile() ? statSync(p).size : 0);
  }, 0);
  console.log(JSON.stringify({ dir, subset, bytes, version: m.version }));
}

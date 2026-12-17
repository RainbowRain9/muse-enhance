import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const subset = process.env.VITE_EXT_STORE_SUBSET === '1';
const out = join(root, subset ? 'dist-ext-store' : 'dist-ext');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const entry of ['content', 'bridge', 'sw', 'popup', 'options', 'welcome'])
  execFileSync(join(root, 'node_modules/vite/bin/vite.js'), ['build', '--mode', 'ext'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, MCB_EXT_ENTRY: entry },
  });
const matches = ['https://muse.ai/*', 'https://museai.com/*'];
const manifest = {
  manifest_version: 3,
  name: '__MSG_name__',
  description: '__MSG_description__',
  default_locale: 'zh_CN',
  version: pkg.version,
  icons: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
  action: {
    default_popup: 'popup.html',
    default_icon: { 16: 'icons/icon16.png', 32: 'icons/icon32.png' },
    default_title: 'Enhance for Muse',
  },
  background: { service_worker: 'sw.js' },
  options_page: 'options.html',
  permissions: ['storage', 'contextMenus'],
  host_permissions: matches,
  commands: { 'open-settings': { suggested_key: { default: 'Alt+Shift+M' }, description: '打开美化设置' } },
  content_scripts: [
    { matches, js: ['content.js'], css: ['core.css'], run_at: 'document_start', all_frames: false, world: 'ISOLATED' },
    { matches, js: ['bridge.js'], run_at: 'document_start', all_frames: false, world: 'MAIN' },
  ],
};
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
// Settings CSS must ride the manifest stylesheet (CSP-exempt): a DOM-inserted <style> can be
// blocked by the host page CSP, leaving the panel/nav button unstyled and effectively invisible.
writeFileSync(
  join(out, 'core.css'),
  readFileSync(join(root, 'src/runtime/style.css'), 'utf8') +
    '\n' +
    readFileSync(join(root, 'src/styles/settings.css'), 'utf8'),
);
if (existsSync(join(root, 'ext/icons'))) cpSync(join(root, 'ext/icons'), join(out, 'icons'), { recursive: true });
if (existsSync(join(root, 'ext/store/locales')))
  cpSync(join(root, 'ext/store/locales'), join(out, '_locales'), { recursive: true });
mkdirSync(join(root, 'dist-ext-zip'), { recursive: true });
const zip = join(root, 'dist-ext-zip', `enhance-for-muse-chrome-edge-${subset ? 'store' : 'full'}-v${pkg.version}.zip`);
// 全新临时 ZIP 再替换（astra P1-5）：同版本重建时旧条目不会残留在目标包里
const tmpZip = `${zip}.tmp-${process.pid}.zip`;
rmSync(tmpZip, { force: true });
try {
  execFileSync('zip', ['-qr', tmpZip, '.'], { cwd: out, stdio: 'inherit' });
  renameSync(tmpZip, zip);
} catch (err) {
  rmSync(tmpZip, { force: true });
  throw err;
}
console.log(JSON.stringify({ subset, out, zip }));

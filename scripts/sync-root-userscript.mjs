import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const distFile = resolve(rootDir, 'dist/muse-chat-beautify.user.js');
const rootFile = resolve(rootDir, 'muse-chat-beautify.user.js');

if (!existsSync(distFile)) {
  console.error(`[sync] Build output not found: ${distFile}`);
  process.exit(1);
}

copyFileSync(distFile, rootFile);
console.log(`[sync] Copied ${distFile} -> ${rootFile}`);

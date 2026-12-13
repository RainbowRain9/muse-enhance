import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  plugins: [
    monkey({
      entry: 'src/main.ts',
      userscript: {
        name: 'Muse Chat 美化：宽屏 + Timeline + 字体 + 背景 + Phycat 渲染',
        namespace: 'local.muse.beautify',
        version: pkg.version,
        description:
          '美化 Muse Chat：无缝嵌入原版设置左侧 Tab 栏（零遮挡，右侧面板含 5 大分栏 + 贴边实时预览 + JSON 备份）、代码块增强（行号、折叠、换行、复制）、自定义消息框与毛玻璃材质（AI/用户双通道 + 随背景取色）、Phycat Markdown 渲染、自定义背景（渐变/纯色/本地上传）、自定义字体、宽屏聊天列、跟随聊天区左右停靠的可搜索 Timeline。',
        author: 'Herberht (local)',
        match: [
          '*://muse.ai/*',
          '*://*.muse.ai/*',
          '*://museai.com/*',
          '*://*.museai.com/*',
        ],
        'run-at': 'document-idle',
        grant: ['GM_registerMenuCommand', 'unsafeWindow'],
      },
      build: {
        fileName: 'muse-chat-beautify.user.js',
        autoGrant: false,
      },
      server: {
        open: false,
        prefix: (name) => `[dev] ${name}`,
      },
    }),
  ],
  build: {
    minify: false,
    target: 'es2022',
  },
});

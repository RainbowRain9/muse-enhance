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
        name: 'Muse Enhance — Muse 对话美化与效率增强',
        namespace: 'https://github.com/RainbowRain9/muse-enhance',
        version: pkg.version,
        description:
          'Muse Enhance：无缝嵌入原版设置左侧 Tab 栏（零遮挡，5 大分栏 + 贴边实时预览 + JSON 备份）、主流 AI 主题预设包（Claude/Gemini/Codex/ChatGPT 全局还原）、双通道毛玻璃气泡、Phycat Markdown 渲染、代码块增强（行号、折叠、换行、复制）、自定义背景与字体、宽屏与可搜索 Timeline。',
        author: 'RainbowRain9',
        license: 'MIT',
        homepageURL: 'https://github.com/RainbowRain9/muse-enhance',
        supportURL: 'https://github.com/RainbowRain9/muse-enhance/issues',
        downloadURL: 'https://github.com/RainbowRain9/muse-enhance/releases/latest/download/muse-enhance.user.js',
        updateURL: 'https://github.com/RainbowRain9/muse-enhance/releases/latest/download/muse-enhance.user.js',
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
        fileName: 'muse-enhance.user.js',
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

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
          'Muse Enhance：零延迟加载与零闪烁会话切换、原生设置融合面板、主流 AI 双模主题预设、双通道毛玻璃气泡、Phycat Markdown 渲染、代码块增强与可搜索 Timeline。',
        author: 'RainbowRain9',
        license: 'MIT',
        homepageURL: 'https://github.com/RainbowRain9/muse-enhance',
        supportURL: 'https://github.com/RainbowRain9/muse-enhance/issues',
        downloadURL: 'https://github.com/RainbowRain9/muse-enhance/releases/latest/download/muse-enhance.user.js',
        updateURL: 'https://github.com/RainbowRain9/muse-enhance/releases/latest/download/muse-enhance.user.js',
        match: ['*://muse.ai/*', '*://*.muse.ai/*', '*://museai.com/*', '*://*.museai.com/*'],
        'run-at': 'document-start',
        noframes: true,
        grant: ['GM_registerMenuCommand', 'unsafeWindow', 'window.onurlchange'],
      },
      build: { fileName: 'muse-enhance.user.js', autoGrant: false },
      server: { open: false, prefix: (name) => `[dev] ${name}` },
    }),
  ],
  build: { minify: false, target: 'es2022' },
});

import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import monkey from 'vite-plugin-monkey';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Web 构建没有油猴宿主：把入口里的 `$` 客户端解析为空实现。
 * 入口与启动编排仍由 src/main.ts 单一来源复用，避免复制一套生命周期。
 * `GM_registerMenuCommand` 为 undefined 时 main.ts 自动跳过菜单注册，快捷键与悬浮入口照常工作。
 */
const gmShim = (): Plugin => ({
  name: 'muse-web-gm-shim',
  enforce: 'pre',
  resolveId: (id) => (id === '$' ? '\0muse-web-gm-shim' : null),
  load: (id) => (id === '\0muse-web-gm-shim'
    ? 'export const GM_registerMenuCommand = undefined;'
    : null),
});

export default defineConfig(({ mode }) => {
  if (mode === 'web') {
    return {
      plugins: [gmShim()],
      build: {
        outDir: 'dist',
        // 与油猴产物共存：Web 构建严禁清空 dist 或改写 muse-enhance.user.js。
        emptyOutDir: false,
        copyPublicDir: false,
        minify: false,
        target: 'es2022',
        lib: {
          entry: 'src/main.ts',
          name: 'MuseEnhance',
          formats: ['iife'],
          fileName: () => 'muse-enhance.web.js',
        },
      },
    };
  }

  return {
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
    // Keep the optional Web IIFE when rebuilding the userscript; both artifacts share dist/.
    build: { minify: false, target: 'es2022', emptyOutDir: false },
  };
});

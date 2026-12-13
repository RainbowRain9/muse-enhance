import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 测试不加载构建插件，为入口的油猴虚拟模块提供可 mock 的解析目标。
    alias: { $: 'vite-plugin-monkey/dist/client/index.js' },
    css: true,
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
  },
});

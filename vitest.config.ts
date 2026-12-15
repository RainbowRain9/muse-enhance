import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __MCB_EXT__: 'false', __MCB_STORE_SUBSET__: 'false' },
  test: {
    // 测试不加载构建插件，为入口的油猴虚拟模块提供可 mock 的解析目标。
    alias: { $: 'vite-plugin-monkey/dist/client/index.js' },
    css: true,
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
    // Generous timeout: gates are operation counts, not wall clock; parallel workers on shared
    // runners must not false-red a 2s test at the 5s default. Still catches real hangs.
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});

# Muse Enhance 开发协作规范

## 项目结构

- `muse-enhance.user.js`：当前根目录单文件发行版油猴脚本（供直接安装或同步）。
- `src/`：基于 `Vite + TypeScript + vite-plugin-monkey` 的模块化脚手架源码。
  - `src/types/`：强类型配置与插件生命周期接口。
  - `src/config/`：默认配置与主题/字体/背景预设数据。
  - `src/core/`：通用纯函数、配置与 IndexedDB 存储、`FeatureRegistry` 插件注册表。
  - `src/features/`：新功能模块目录（v0.12+ 新增能力请按 `FeaturePlugin` 接口独立实现并注册）。
  - `src/legacy/boot-runtime.js`：由 `pnpm import:legacy` 从根目录单文件脚本自动抽取的兼容运行时，供渐进式拆分迁移。
- `tests/`：Vitest + happy-dom 单元测试。
- `docs/ROADMAP.md`：同类 AI 聊天美化产品调研与分阶段开发路线图。
- `.agents/skills/`：本项目已安装的专业开发与设计 Skill：
  - `tampermonkey`：油猴 API、Header 规范、沙箱模式、SPA 路由监听与常见坑位。
  - `scriptcat-userscript`：ScriptCat / Tampermonkey 兼容规范与静态元数据检查器（`scripts/check.mjs`）。
  - `frontend-design`：高质感前端视觉与交互设计原则。
  - `ui-ux-pro-max`：配色系统、字体搭配、玻璃拟态与 UI 组件规范。

## 常用开发命令

```bash
pnpm dev           # 启动 Vite + vite-plugin-monkey 开发服务（支持浏览器油猴热重载）
pnpm import:legacy # 将根目录 muse-enhance.user.js 同步导入至 src/legacy/boot-runtime.js
pnpm build         # 打包生成 dist/muse-enhance.user.js
pnpm build:sync    # 打包并覆盖同步至根目录 muse-enhance.user.js
pnpm typecheck     # TypeScript 类型检查
pnpm test          # 运行 Vitest 单元测试
pnpm check:meta    # 使用 scriptcat-userscript 静态检查构建产物的 UserScript Header 与 @grant
pnpm verify        # 依次执行 typecheck + test + build + check:meta
```

## 编码约定

1. 保持 `@name` 与 `@namespace`（`https://github.com/RainbowRain9/muse-enhance`）稳定，避免油猴将更新识别为新脚本。
2. 任何 DOM 注入（Callout、高亮、按钮栏等）必须遵循 React/Next.js Hydration 安全原则：不在 `document.body` 头部强行 `prepend`、避免破坏 React 管理的文本节点结构、保证可逆且在 `MutationObserver` 中过滤脚本自生节点。
3. 所有新增配置项须在 `src/types/config.ts` 与 `src/config/defaults.ts` 声明默认值并保证旧版本 `localStorage` 平滑向后兼容。
4. 每次改动完成后执行 `pnpm verify` 确保类型、单测、构建与油猴元数据全部通过。

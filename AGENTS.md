# Muse Enhance 开发协作规范

## 项目结构

- `dist/muse-enhance.user.js`：由 `pnpm build` 生成的单文件油猴构建产物（已被 `.gitignore` 忽略，打 `v*` 标签后由 GitHub Actions 自动上传至 GitHub Release）。
- `src/`：基于 `Vite + TypeScript + vite-plugin-monkey` 的模块化脚手架源码。
  - `src/types/`：强类型配置与插件生命周期接口。
  - `src/config/`：默认配置、唯一配置清洗器（`sanitizeConfigPatch`）、主题/字体/背景预设与双模主题包数据。
  - `src/core/`：通用纯函数（统一 BT.709 / WCAG 2.1）、配置与 IndexedDB 存储、遮挡检测、`FeatureRegistry` 插件注册表。
  - `src/runtime/`：零延迟 `document-start` 运行时、增量 `DomEngine`、Token 计算、可逆 Phycat 渲染与核心样式。
  - `src/features/`：独立插件目录（所有新增功能必须按 `FeaturePlugin` 接口独立实现并注册）。
  - `src/ui/`：声明式设置面板、原生设置融合宿主、快捷入口触发器与主题包视图。
- `tests/`：Vitest + happy-dom 单元测试、属性测试（`pbt.ts` / `bugs-property.test.ts`）、不变量形式化验证（`invariants.test.ts`）与性能基准（`performance.test.ts`）。
- `.github/workflows/ci.yml`：push `main` 与 PR 时自动执行 `pnpm verify` + `pnpm check:budget`（只读权限）。
- `.github/workflows/release.yml`：推送 `v*` 标签（或手动指定 tag）时断言 tag 与 `package.json` 版本一致且指向构建 HEAD，执行 `pnpm verify` + `pnpm check:budget` 后发布 GitHub Release 产物与 sha256 校验和；覆盖已有资产须手动显式确认。**Release notes 必须来自 `CHANGELOG.md` 对应版本段落**，由 `scripts/extract-changelog.mjs` 按 tag 自动截取（段落缺失/为空/重复时发版失败），禁止空 notes、手写简略 notes 或 `--generate-notes`（Rain 2026-12-15 定）。
- `scripts/check.mjs`：仓库自有元数据门禁（源自 scriptcat-userscript skill 的检查器，另加头部字段精确断言），`pnpm check:meta` 走此文件。
- `CHANGELOG.md`：面向用户的版本更新日志（按 Keep a Changelog 分点排版，每次发版或合入用户可见改动须同步更新）。
- `docs/ENGINEERING_SPEC.md`：**强制性工程架构、防屎山与零延迟性能规范（改动前必读）**。
- `docs/ROADMAP.md`：同类 AI 聊天美化产品调研与分阶段开发路线图。
- `.agents/skills/`：本项目已安装的专业开发与设计 Skill：
  - `tampermonkey`：油猴 API、Header 规范、沙箱模式、SPA 路由监听与常见坑位。
  - `scriptcat-userscript`：ScriptCat / Tampermonkey 兼容规范与静态元数据检查器（`scripts/check.mjs`）。
  - `frontend-design`：高质感前端视觉与交互设计原则。
  - `ui-ux-pro-max`：配色系统、字体搭配、玻璃拟态与 UI 组件规范。

## 常用开发命令

```bash
pnpm dev           # 启动 Vite + vite-plugin-monkey 开发服务（支持浏览器油猴热重载）
pnpm build         # 打包生成 dist/muse-enhance.user.js
pnpm typecheck     # TypeScript 类型检查
pnpm test          # 运行 Vitest 单元测试
pnpm check:meta    # 用 scripts/check.mjs 精确断言构建产物的 UserScript Header 字段与 @grant
pnpm verify        # 依次执行 typecheck + test + build + check:meta + build:web + check:web
pnpm check:budget  # 产物 / gzip / 源码行数预算（verify 之外单独跑，CI 与 release 均执行）
```

## 编码约定

> 完整架构边界、体积/性能红线、10 条核心不变量与“一 Bug 一属性测试”门禁见 `docs/ENGINEERING_SPEC.md`。

1. 保持 `@name`、`@namespace`（`https://github.com/RainbowRain9/muse-enhance`）与 `@run-at document-start` 稳定，避免油猴将更新识别为新脚本或退化首屏加载速度。
2. 任何 DOM 注入（Callout、高亮、按钮栏等）必须遵循 React/Next.js Hydration 安全原则：不在 `document.body` 头部强行 `prepend`、避免破坏 React 管理的文本节点结构、保证可逆且在 `MutationObserver` 中过滤脚本自生节点。
3. 严禁引入兼容层堆叠、逻辑多处复制、`setInterval` 轮询、长防抖、`innerText` 强制回流、全量清属性再重写或流式 $O(N)$ 全扫。
4. 所有新增配置项须在 `src/types/config.ts` 与 `src/config/defaults.ts`（唯一清洗器 `sanitizeConfigPatch`）声明默认值并保证旧版本 `localStorage` 平滑向后兼容。
5. 每次修复 Bug 必须补充对应的属性测试（PBT）与不变量断言；每次改动完成后执行 `pnpm verify && pnpm check:budget` 确保类型、单测、双构建、油猴元数据、Web 冒烟与体积预算全部通过。

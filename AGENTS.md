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
- `ext/`：Chrome / Edge 扩展版（MV3）源码：`content.ts` 注入入口与共装守卫、`sw.ts` Service Worker（右键菜单 / 快捷键 / badge）、`popup` 控制中心、`options` / `welcome` 页、`protocol.ts` 消息与状态类型契约、`approval` 审批助手（页面内 `approval-content`）、`storage-mirror.ts` chrome.storage 镜像；由 `scripts/build-ext.mjs` 构建到 `dist-ext/`，商店子集版以 `VITE_EXT_STORE_SUBSET=1` 构建到 `dist-ext-store/`（两者均已 gitignore）。
- `tests/`：Vitest + happy-dom 单元测试、属性测试（`pbt.ts` / `bugs-property.test.ts`）、不变量形式化验证（`invariants.test.ts`、`export-invariants.test.ts`）与性能基准（`performance.test.ts`）。
- `.github/workflows/ci.yml`：push `main` 与 PR 时自动执行 `pnpm verify` + `pnpm check:budget`（只读权限）。
- `.github/workflows/release.yml`：推送 `v*` 标签（或手动指定 tag）时断言 tag 与 `package.json` 版本一致且指向构建 HEAD，执行 `pnpm verify` + `pnpm check:budget` 后发布 GitHub Release 产物与 sha256 校验和；覆盖已有资产须手动显式确认。**Release notes 必须来自 `CHANGELOG.md` 对应版本段落**，由 `scripts/extract-changelog.mjs` 按 tag 自动截取（段落缺失/为空/重复时发版失败），禁止空 notes、手写简略 notes 或 `--generate-notes`（Rain 2026-12-15 定）。同一工作流的 `deploy-demo` job 在 release 成功后运行 `pnpm build` + `pnpm build:demo`，把 `preview/` 静态演示站经 `actions/upload-pages-artifact` / `actions/deploy-pages` 发布到 GitHub Pages（仓库设置 Pages Source 需为 GitHub Actions）。
- `preview/`：Muse 聊天页高保真静态副本与对话式说明书演示（`index.html` + `app.js` + `conversations.js` + `route-pages.js` + `preview.css` + `assets/`）；`pnpm build:demo` 用 `scripts/build-demo.mjs` 将其与当前构建的 `dist/muse-enhance.user.js`（原样，不改动动效偏好）组装到 `dist-demo/`。本地联调仍用 `node preview/sync-build.mjs` 生成被 `.gitignore` 忽略的 `preview/muse-enhance.test.js`。
- `scripts/check.mjs`：仓库自有元数据门禁（源自 scriptcat-userscript skill 的检查器，另加头部字段精确断言），`pnpm check:meta` 走此文件。
- `scripts/build-ext.mjs` / `scripts/check-ext.mjs`：扩展双包（完整版 / 商店子集版）构建与产物断言（manifest 字段、权限、入口文件、store 子集裁剪项），`pnpm build:ext*` 与 `pnpm check:ext` 走此二文件。
- `scripts/build-demo.mjs`：组装 GitHub Pages 演示站到 `dist-demo/`（只复制公开白名单文件与 `assets/`，脚本版本号改为当前 `package.json.version`，并附带 `.nojekyll` 与未修改的发布用 userscript）。
- `scripts/extract-changelog.mjs`：发版时按 tag 从 `CHANGELOG.md` 截取对应版本段落作为 Release notes（段落缺失 / 为空 / 重复即发版失败）。
- `biome.jsonc`：Biome lint + format 配置。`src/` 只跑 lint 门禁、不参与格式化——紧凑单行风格是 §2.4 行数预算的载体，格式化会让 src 行数翻倍、击穿全部行数门禁；`tests/` / `ext/` / `scripts/` / 根配置同时受 lint 与 format 门禁。
- `CHANGELOG.md`：面向用户的版本更新日志（按 Keep a Changelog 分点排版，每次发版或合入用户可见改动须同步更新）。
- `docs/ENGINEERING_SPEC.md`：**强制性工程架构、防屎山与零延迟性能规范（改动前必读）**。
- `docs/ROADMAP.md`：同类 AI 聊天美化产品调研与分阶段开发路线图。
- `docs/USER_GUIDE.md`：面向用户的分步使用教程（README 操作说明与截图位的展开）。
- `docs/README.md`：文档索引与归档规则——长期文档在顶层，`design/` 设计稿、`plans/` 进行中的计划、`archive/` 已完成。
- `docs/design/`：设计稿——`EXTENSION_DESIGN.md`（Chrome 扩展阶段五 EXT0–EXT8 定稿与商店上架物料结论）、`APPROVAL_DESIGN.md`（阶段六自动审批，参考 homieyangg/muse-auto-approve，MIT；涉及审批卡识别、自动点击或 `src/features/auto-approve/` 的改动前必读 §7–§8）、`EXPORT_DESIGN.md`（对话导出，v0.22 文本双格式、v0.23 PNG 长图/PDF 打印/原位勾选/历史补采与 v0.24 批次 1 统一样式解析器/Reader 等价/Phycat 笔记风格、批次 2 气泡/极简/海报/终端四模板与 PDF 三风格/Markdown 三结构、批次 3 样式选择器 UI 与设置同步已实现（未发版）；`EXPORT_STYLES.md`（v0.24 导出多风格调研设计，S1–S12 已按推荐落地）；涉及 `src/features/export/` 的改动前必读 §15–§17 与文首实现记录）。
- `docs/plans/`：进行中的计划——`todo.md`（滚动跟踪，只留在进行中的阶段与暂缓项）、`PLAN-AUTO-APPROVE.md`（阶段六实施计划 AA1–AA8；AA1–AA7 已实现，真机验收与收尾进行中）。
- `docs/archive/`：已完成——`EXTENSION_TODO.md`（阶段五 EXT0–EXT8）、`HARDENING_TODO.md`（v0.20 硬化四批）、`PLAN-v021-100x.md` / `INVARIANTS-v021.md`（v0.21 计划，代号；内容已随 v0.20.1–v0.20.4 发版；Bug→属性测试映射与不变量清单）。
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
pnpm lint          # Biome 检查 src / ext / scripts / tests（只查不改；src 不参与格式化，理由见 biome.jsonc）
pnpm format        # Biome 写入式格式化（tests / ext / scripts / 根配置；src 除外）
pnpm test          # 运行 Vitest 单元测试
pnpm check:meta    # 用 scripts/check.mjs 精确断言构建产物的 UserScript Header 字段与 @grant
pnpm verify        # 依次执行 typecheck + lint + test + build + check:meta + build:web + check:web + build:ext + build:ext:store + check:ext
pnpm build:demo    # 组装 GitHub Pages 演示站到 dist-demo/（需先 pnpm build）
pnpm check:budget  # 产物 / gzip / 源码行数预算（verify 之外单独跑，CI 与 release 均执行）
```

## 编码约定

> 完整架构边界、体积/性能红线、18 条核心不变量与“一 Bug 一属性测试”门禁见 `docs/ENGINEERING_SPEC.md`。

1. 保持 `@name`、`@namespace`（`https://github.com/RainbowRain9/muse-enhance`）与 `@run-at document-start` 稳定，避免油猴将更新识别为新脚本或退化首屏加载速度。
2. 任何 DOM 注入（Callout、高亮、按钮栏等）必须遵循 React/Next.js Hydration 安全原则：不在 `document.body` 头部强行 `prepend`、避免破坏 React 管理的文本节点结构、保证可逆且在 `MutationObserver` 中过滤脚本自生节点。
3. 严禁引入兼容层堆叠、逻辑多处复制、`setInterval` 轮询、长防抖、`innerText` 强制回流、全量清属性再重写或流式 $O(N)$ 全扫。
4. 所有新增配置项须在 `src/types/config.ts` 与 `src/config/defaults.ts`（唯一清洗器 `sanitizeConfigPatch`）声明默认值并保证旧版本 `localStorage` 平滑向后兼容。
5. 每次修复 Bug 必须补充对应的属性测试（PBT）与不变量断言；每次改动完成后执行 `pnpm verify && pnpm check:budget` 确保类型、lint、单测、四路构建（油猴 / Web / 扩展完整版与商店子集）、油猴元数据、Web 冒烟、扩展结构断言与体积预算全部通过。

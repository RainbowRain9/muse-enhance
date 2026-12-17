# Muse Enhance 文档

长期文档放在顶层，其余按阶段分目录：`design/` 记录怎么定的，`plans/` 是现在在做的，`archive/` 是已经做完的。

## 长期文档（顶层）

| 文档 | 内容 | 谁读 |
|---|---|---|
| [ENGINEERING_SPEC.md](./ENGINEERING_SPEC.md) | 工程架构与性能规范（强制） | 改代码前必读 |
| [ROADMAP.md](./ROADMAP.md) | 同类产品调研、设置界面规范、分阶段路线图与优先级 | 排期、找方向 |
| [USER_GUIDE.md](./USER_GUIDE.md) | 面向用户的使用教程 | 使用者；改用户可见行为时同步 |

## design/ — 设计稿

| 文档 | 阶段 | 状态 |
|---|---|---|
| [APPROVAL_DESIGN.md](./design/APPROVAL_DESIGN.md) | 阶段六：自动审批（参考 homieyangg/muse-auto-approve） | 已实现（AA1–AA7 已提交；真机验收与商店口径收尾中） |
| [EXTENSION_DESIGN.md](./design/EXTENSION_DESIGN.md) | 阶段五：Chrome / Edge 扩展版 | 已实现；真机验收与商店提交待 Rain |
| [EXPORT_DESIGN.md](./design/EXPORT_DESIGN.md) | 对话导出（v0.22 文本、v0.23 PNG/PDF、v0.24 多风格） | 已实现（批次 1–3）；真机验收与发版待做 |
| [EXPORT_STYLES.md](./design/EXPORT_STYLES.md) | v0.24 导出多风格调研与设计（S1–S12） | 已实现；真机视觉验收待做 |

## plans/ — 进行中

| 文档 | 内容 |
|---|---|
| [todo.md](./plans/todo.md) | 滚动跟踪：只留在进行中的阶段（现为阶段六）与暂缓项 |
| [PLAN-AUTO-APPROVE.md](./plans/PLAN-AUTO-APPROVE.md) | 阶段六实施计划 AA1–AA8 与真机验收清单 |

## archive/ — 已完成

| 文档 | 内容 | 完成情况 |
|---|---|---|
| [EXTENSION_TODO.md](./archive/EXTENSION_TODO.md) | 阶段五 EXT0–EXT8 逐项记录与四项已定决策 | 条目全部勾选（2026-12-16 归档） |
| [HARDENING_TODO.md](./archive/HARDENING_TODO.md) | v0.20 硬化四批（安全与数据 / 门禁 / 性能 / 体验与文档） | 随 v0.20.x 发版（2026-12-16 归档） |
| [PLAN-v021-100x.md](./archive/PLAN-v021-100x.md) | v0.21 计划（代号）：性能、删减、Bug 属性化、不变量形式化 | 批次 1–5 已发版 |
| [INVARIANTS-v021.md](./archive/INVARIANTS-v021.md) | Bug → 属性测试映射与不变量清单 | 审计落档 |

## assets/ — 配图

`assets/readme/`、`assets/guide/` 放 README 与教程的成图（入库）；`assets/raw/` 是截图工作区，不入库（见 `.gitignore`）。成图尚未产出，README 与教程里的截图位已用注释标好。

## 维护规则

- 新设计稿放 `design/`，配套的实施计划放 `plans/`。
- `plans/todo.md` 只留在进行中的阶段与暂缓项。一个阶段的条目全部勾选后，整段移到 `archive/`（一个阶段一个文件，文件头注明归档日期，内容保持原样），并在本索引登记。
- 移动或改名文档时全仓搜索文件名，同步 `AGENTS.md`、`README.md`、其他文档里的链接与源码注释。`tests/docs-sync.test.ts` 按路径读取 `docs/ENGINEERING_SPEC.md`，`docs/USER_GUIDE.md` 的配图是相对路径，这两份因此留在顶层。
- `CHANGELOG.md` 已发布段落里的旧路径是历史记录，不回头改；`[未发布]` 段落随当前路径。

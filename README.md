# Muse Enhance

Muse Chat（`muse.ai` / `museai.com`）对话美化与效率增强油猴脚本（兼容 Tampermonkey / ScriptCat / Violentmonkey）。

- **一键安装（最新 Release）**：[muse-enhance.user.js](https://github.com/RainbowRain9/muse-enhance/releases/latest/download/muse-enhance.user.js)
- **全部版本发布页**：[GitHub Releases](https://github.com/RainbowRain9/muse-enhance/releases)
- **更新日志**：[CHANGELOG.md](./CHANGELOG.md)
- **本地从源码构建**：`pnpm install && pnpm build`（产物输出至 `dist/muse-enhance.user.js`）
- **发布前检查**：`pnpm verify && pnpm check:budget`；后一步检查实际油猴产物的字节数、gzip 大小和源码行数，超限会阻止发布。
- **纯 Web 调试构建**：`pnpm build:web && pnpm check:web`（输出 `dist/muse-enhance.web.js`，不覆盖油猴产物）
- **开源协议**：[MIT License](./LICENSE)
- **数据存储**：配置与本地背景图按域名存于浏览器 localStorage / IndexedDB，`muse.ai` 与 `museai.com` 各存一份、互不相通（同域名多标签页会自动同步）；这是既定产品决策，不使用 GM 存储跨域名共享。

## 功能特性（v0.19.3）

> 下方「[未发布]」小节为 v0.20 硬化批次 1–4 的本地改动，尚未随 Release 发布；其余为 v0.19.3 已发布功能。

- **浏览器下限**：约 **Safari 16.4+ / Firefox 121+**（及同期 Chromium）。依据：样式大量使用 `:has()`（Safari 16.4 / Firefox 121 起）、`color-mix()`（Safari 16.2 / Firefox 113 起）、容器查询与 `dvh`；低于下限时部分毛玻璃、布局与选中态会降级或失效。`backdrop-filter` 已补 `-webkit-` 前缀。
- **设置面板 6 栏（`Alt+,`）**：**外观主题 / 气泡材质 / 字体排版（`Alt+F`）/ Markdown（`Alt+P`）/ 布局导航 / 通用与数据**。默认融合进 Muse 原生设置（「法律信息」下方「美化设置」），也可贴边预览（Live Peek），或在「通用与数据」改右上胶囊 / 左下悬浮入口；手机端独立设置窗为底部抽屉，顶栏入口为与宿主按钮同尺寸的 **36px** 图标并排在通话/礼物按钮旁，放不下时沿侧边下移。
  - **原生设置融合语言限制**：融合靠匹配原生设置导航文案，目前仅覆盖**中文与英文**；其他界面语言下「美化设置」入口可能不注入，此时可用 `Alt+,`、油猴菜单或右上胶囊 / 左下悬浮入口打开独立设置窗。
- **双模主题预设包**：9 套内置浅/深双模主题（原版增强 / Claude / Gemini / Codex·ChatGPT / 极光液态玻璃 / 书卷暖纸 / Catppuccin / Tokyo Night / 森语极简），「跟随系统 / 始终浅色 / 始终深色」三态；自定义主题支持**浅/深双槽位**（未配置侧回退基础主题），切换前自动备份最近 5 次外观。强调色跟随当前 Phycat 主色或气泡/背景主色并自动校正对比度。
- **气泡材质（`Alt+M`）**：4 种正交质感（保留配色）+ AI/提问双通道独立定制（随背景/随主题、纯色、双色渐变、无框/原生、独立不透明度与色板）、毛玻璃模糊/饱和/圆角/边框/阴影、同步输入框与顶栏、对话建议按钮风格。
- **背景画布（`Alt+B`）**：8 款渐变预设、纯色、网络图片 URL、本地上传（IndexedDB 缓存，上限 12MB）、聊天区/全局作用域、阅读遮罩、背景模糊与毛玻璃保护；本地壁纸按域名存本机。
- **字体排版（`Alt+F`）**：正文/等宽双通道预设，在线 WebFont 统一经 **jsDelivr** 加载（思源黑体/宋体、霞鹜文楷、HarmonyOS Sans、MiSans、更纱黑体、JetBrains Mono、Fira Code、Maple Mono、Cascadia Code 等；无公开 WebFont 的系统字体排在末尾并标注设备），可关在线加载只用本机字体；字号/行高/字间距、作用范围与自定义字体名/CSS URL。
- **Phycat Markdown（`Alt+P`）**：**16 套**内置配色（薄荷青/樱花粉/晴空蓝/森语绿/紫梅韵/暖橘秋/陶土橙/极简墨灰/吸血鬼/深渊/辐射/常青森林/午后黄昏/樱桃红/普鲁士蓝/锦葵紫），支持导入/导出 Phycat 配色生成器 **JSON**（单/双模、多套自定义库、文件或粘贴）；Callout 15 类（`+/-` 折叠）、六色高亮、标题/表格/任务框/按键样式。
- **代码块**（路径：**Markdown → 代码块**）：语言与行数顶栏、行号、三色圆点、单块换行/折叠/复制完整源码、自动折叠阈值、8 套独立代码主题（`auto` 跟随外观/Phycat）。
- **文件预览**（路径：**Markdown → 文件预览 Markdown**）：右侧文件预览 Markdown 渲染增强、联动 Phycat 与阅读宽度。
- **Timeline 提问目录（`Alt+T`）**：贴聊天区左右停靠、刻度/标题跳转、固定、回顶/直达底部、**全文关键词搜索**（预览标题截断、搜索不截断）、手机抓手可拖动并记住侧边与高度。
- **分享码 / 配置 / 自定义 CSS**（「通用与数据」）：`MUSE1:` 短分享码（可勾选附带自定义 CSS / 当前自定义 Phycat 配色）、配置 JSON 导入导出、自定义 CSS 编辑器（实时应用、安全模式紧急停用、油猴菜单可一键停用）、脱敏诊断复制、全部恢复默认。
- **数据存储**：配置与本地背景图按域名存浏览器 localStorage / IndexedDB，`muse.ai` 与 `museai.com` **各存一份、互不相通**（同域名多标签页自动同步）；这是既定产品决策，不使用 GM 存储跨域名共享。

### [未发布] v0.20 硬化（批次 1–4，本地未发布）

- 导入分享码/配置时，在线字体与背景图片链接默认不加载，面板列出域名逐项确认后才启用，非 https 链接丢弃；分享码解压与导入有大小上限；导出含带参数链接/自定义 CSS 时提醒。
- `Alt+` 快捷键在编辑器内放行（`Alt+,` 除外）；配置保存失败在面板明示，存储信封化且未知字段降级保留、损坏原文隔离；脚本只匹配 https 双域名。
- 「始终浅色 / 始终深色」贯穿 Phycat 配色、强调色、设置面板、Timeline 与代码自动主题的明暗；跟随系统/原生时行为不变。
- 对比度：渐变气泡按两端更差者、图片背景按亮度分位数双界判定文字色，不再信任宿主前景色，必要时微调填充保证 AA。
- 无障碍与触屏：设置 Tab 键盘导航与 ARIA、色板 `aria-pressed`、Timeline 抽屉模态语义、Callout 仅折叠标记可聚焦、粗指针目标 44px（顶栏 36px 入口与宿主对齐除外）、`prefers-reduced-motion` 全关过渡、`forced-colors` 基本适配、Safari 毛玻璃前缀。
- 性能：滑杆拖动只预览变量、长回复流式不全行重扫、滚动/背景计算降频；Timeline 搜索恢复全文可搜。

## 纯 Web 分发（可选）

适合把同一套美化逻辑直接注入 Muse 页面、做本地调试或由页面自行加载，不经过油猴扩展：

```bash
pnpm build:web    # 生成 dist/muse-enhance.web.js；不清理 dist，不改写 user.js
pnpm check:web    # 在 happy-dom 中实际执行 Web IIFE，检查启动、设置、路由与分享码
```

- Web 产物是无 UserScript 头、无 GM_* / unsafeWindow 强依赖的单文件 IIFE，与油猴版共用 `src/main.ts` 启动编排、设置面板、配置存储与 SPA 路由 Hook。
- 适用环境：Muse Chat 页面本身能加载/注入该脚本；设置入口、快捷键、分享码导出导入、主题与代码块增强可用。
- 与油猴版的差异：没有油猴菜单、`@match` 自动匹配和脚本管理器更新；页面刷新/路由生命周期由宿主页面决定，生产使用请自行部署并做好缓存版本管理。
- 油猴版体积与 `check:meta` 约束只针对 `dist/muse-enhance.user.js`；Web 产物用于调试/页面集成，不承诺油猴商店式分发。两产物可共存，建议先执行默认 `pnpm build`，再执行 `pnpm build:web`。

## 版本历史

完整分点更新说明见 [CHANGELOG.md](./CHANGELOG.md)。注：`v0.12.0`–`v0.13.5` 为开发期条目，无对应 Git tag；其余版本与 Git tag / Release 对应。

- `v0.9.0`：宽屏 + Timeline + 自定义字体与阅读排版增强基线
- `v0.10.0`：新增自定义背景引擎（渐变 / 纯色 / 图片 URL / IndexedDB 本地上传 / 遮罩模糊 / 毛玻璃）
- `v0.11.0`：新增 Phycat Markdown 风格渲染、Callout 提示框与加粗/高亮解析
- `v0.11.1`：加固启动顺序、避免 `body.prepend` 与 Next.js hydration 冲突、浮窗自愈与油猴沙箱兼容高亮遍历
- `v0.11.2`：修复渐变/纯色背景被白色容器或默认遮罩洗白的问题（多点视觉射线扫描自动透明遮挡层 + 伪元素清除 + 渐变/图片独立遮罩浓度 + 增强渐变预设层次）
- `v0.12.0`：新增消息框背景与毛玻璃材质自定义系统（`Alt+M`：AI/用户双通道纯色/渐变/透明度、6 套预设、随背景/壁纸自动取色、液态高光描边、输入框同步与自动文字对比度保护）
- `v0.12.1`：修复 Muse Chat IM 气泡结构下 AI 消息外层套大框、内层灰气泡未生效的问题（改为精准定位内层圆角灰气泡与工具调用卡片，去掉外层整行背景与多余内边距）
- `v0.13.0`：搭建 `Vite + TypeScript + vite-plugin-monkey` 油猴开发脚手架；推出 1:1 对齐原版 Muse 风格的双栏分组卡片设置窗（5 大栏位 + 贴边实时预览 + 滑块自动透视 + JSON 配置导入导出）
- `v0.13.1`：将「美化设置」嵌入 Muse 原生设置弹窗，顶部五栏共用一套控件，支持贴边预览与快捷键直达。
- `v0.13.2`：修复面板关闭后仍遮挡页面、未启用的控件误显示，以及调宽度或切换 Timeline 后入口偏好丢失的问题；适配短窗口、原生弹窗重绘和贴边切换。
- `v0.13.3`：新增代码块顶栏、行号、长代码自动折叠、换行及一键复制，在「排版阅读」中可独立调整或关闭。
- `v0.13.4`：代码块优先复用 Muse 原生复制和下载工具栏，语言、行数、换行和折叠同排显示，避免重复占行。
- `v0.13.5`：Timeline 改为跟随聊天区的玻璃目录，支持左右停靠、调整宽度和边距、紧凑显示、关键词搜索与临时固定。
- `v0.14.0`：新增双模自适应主题预设包（9 套全亮/暗双模内置主题，含 Claude / Gemini / Codex & ChatGPT 全局还原 + 跟随系统/始终浅色/始终深色自动热切 + 陶土橙/极简墨灰 Phycat 色板 + 真实卡片预览 + 自定义保存与备份恢复）；将气泡页重构为 4 种正交气泡质感（保留当前主题配色不冲突）；修复跨明暗表面与预览对比度、宿主切明暗类丢失及设置面板误关问题。
- `v0.15.0`：首屏 `document-start` 零延迟渲染与切对话零闪烁生效、增量消息更新与背景差量标记、移除旧版兼容脚本精简 56% 源码、修复 10 项对比度/布局/配置/语法边界问题，新增工程规范、更新日志与属性测试/性能基准。
- `v0.16.0`：分享码与自定义 CSS 等核心能力补齐（详见 CHANGELOG）。
- `v0.17.0`：手机与触屏入口、设置抽屉与触屏适配。
- `v0.18.0`：文件预览 Markdown 美化与对话建议按钮美化。
- `v0.19.0`：自定义主题浅/深双槽位热切。
- `v0.19.1`：Phycat 16 套配色与 JSON 导入/导出、完整 Markdown 渲染。
- `v0.19.2`：设置面板重组为 6 栏、强调色跟随主题。
- `v0.19.3`：手机 Timeline 抓手拖动、36px 顶栏入口并排、原生同款动效、字体改走 jsDelivr。

## 作者、致谢与参考声明

- **作者与演进说明**：本项目由 **RainbowRain9** 维护。项目最早起源于 **Herberht** 的初始本地单文件版本，现已在此基础上几乎全部重构为 `Vite + TypeScript + vite-plugin-monkey` 模块化工程，并独立重写与新增了原生设置融合、贴边实时预览、双通道毛玻璃气泡引擎、代码块美化、聊天区停靠可搜索 Timeline 与整套主题预设包等核心能力。
- **开源项目参考**（仅借鉴配色、排版或交互设计思路，相关代码均为独立实现，版权归各原作者所有）：
  - **Phycat Markdown 排版风格**：[sumruler/obsidian-theme-phycat](https://github.com/sumruler/obsidian-theme-phycat)、[sumruler/typora-theme-phycat](https://github.com/sumruler/typora-theme-phycat)（Callout 提示框、强调色加粗、荧光高亮与胶囊标题风格参考）
  - **Timeline 导航交互理念**：[voyager-crew/voyager](https://github.com/voyager-crew/voyager)（原 Gemini Voyager，长对话提问时间轴与目录交互参考）
  - **开源配色方案**：[catppuccin/catppuccin](https://github.com/catppuccin/catppuccin)（Catppuccin Mocha / Latte 配色参考）、[enkia/tokyo-night-vscode-theme](https://github.com/enkia/tokyo-night-vscode-theme)（Tokyo Night 配色参考）
  - **构建工具**：[vite-plugin-monkey](https://github.com/lisonge/vite-plugin-monkey)
- **可选在线字体资源**（仅在开启「在线 WebFont」时按需加载，遵循各自开源字体协议）：
  - 霞鹜文楷：[lxgw/LxgwWenKai](https://github.com/lxgw/LxgwWenKai)（SIL OFL 1.1）
  - 思源黑体 / 思源宋体 / JetBrains Mono / Fira Code 等在线字体：统一通过 jsDelivr 加载（SIL OFL 1.1）
- **界面风格与商标免责声明**：
  - 内置主题中的「Claude 暖纸」「Gemini 晴白」「Codex 极简」「ChatGPT 暗夜」仅为基于公开界面观感独立调配的配色与排版预设，不包含任何官方图标、字体文件或专有源码。
  - **Muse**、**Claude (Anthropic)**、**Gemini (Google)**、**ChatGPT / Codex (OpenAI)**、**Obsidian**、**Typora** 等名称及相关商标归各自权利人所有。本项目为非官方第三方浏览器美化脚本，与上述产品或公司无隶属、合作或背书关系。如有任何版权或署名异议，请提交 Issue 联系处理。

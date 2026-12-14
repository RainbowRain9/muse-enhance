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

## 功能特性（v0.17.0）

- **手机与触屏入口**：窄屏下快捷入口自动收成 32×32 图标，优先贴在顶部通话/图标按钮旁，空位不足时移到右上安全悬浮；默认「仅原生设置」也能直接点开，不必先改配置。单栏/全屏原生设置会出现唯一「美化设置」项，点击直接打开独立抽屉。
- **手机设置抽屉**：独立设置窗在 ≤640px 变为全宽底部抽屉，Live Peek 为半屏，5 个分栏可横滑；触屏设置按钮最小高度为 36px，滑块手柄为 22px，文本输入框和下拉框使用 16px 字号以减少 iOS 聚焦缩放。触屏毛玻璃与滚动帧率以真机为准，不承诺固定帧率。

- **原生设置无缝融合 + 顶部 5 栏分组卡片面板（`Alt+,`）**：
  - **默认不遮挡主界面**：打开 Muse 自带设置，在「法律信息」下方、「退出」上方选择 **「美化设置」**。点击任意原生分栏即可切回。需要额外入口时，在「通用与数据」中选择右上胶囊或左下悬浮。
  - **顶部 5 大实装分栏**：右侧面板顶部清晰划分 **外观主题 / 气泡材质 / 排版阅读 / 布局导航 / 通用与数据**，搭配 Muse 同款圆角分组卡片与配置 **JSON 导出/导入备份**。
  - **贴边实时预览（Live Peek）**：点击「贴边预览」关闭原生弹窗，将当前分栏移到右侧抽屉，边看聊天画布边调参数。未打开原生设置时，`Alt+,` 和油猴菜单可直接呼出独立设置窗；在「通用与数据」中可以改为默认贴边打开。
- **双模自适应主题预设包（v0.14.0）**：在「外观主题 → 主题预设包」一键切换背景、气泡、Phycat 配色、字体与阅读参数。
  - **全套浅/深双模 + 自动跟随系统/站点明暗**：支持「跟随系统 / 始终浅色 / 始终深色」三态切换，白天/夜晚自动无缝热切每套主题的浅色与深色版本；预览卡片实时联动当前极性。
  - **主流 AI 界面 1:1 风格还原（全局同步侧栏与主画布）**：内置 **Claude**（日间奶油暖纸 `#FAF9F5` / 夜间暖深炭 `#262624` + 陶土橙 + 无框思源宋体）、**Gemini**（日间柔白 `#FAF9F9` / 夜间深炭 `#131314` + 大圆角胶囊 + Google 蓝）、**Codex / ChatGPT**（日间纯白 `#FFFFFF` / 夜间中性炭灰 `#212121` + 单色墨灰）。
  - 同时内置 **原版增强 / 极光液态玻璃 / 书卷暖纸 / Catppuccin（Latte / Mocha）/ Tokyo Night（Day / Night）/ 森语极简**，共 **9 套双模主题**。
  - 支持把当前搭配保存为 **自定义主题**（仅存本机），切换前自动备份最近 5 次外观，可一键 **恢复切换前外观**。主题只联动外观字段，不改动聊天列宽与 Timeline 布局。
- **正交气泡质感与双通道定制（`Alt+M`）**：
  - **4 种正交气泡质感（保留当前主题配色）**：无框排版、温润实卡、冰透磨砂、液态晶透。在「气泡材质」页切换质感只调透明度、模糊度、描边与阴影，**不会冲掉当前所选主题的配色**，且切明暗后仍自动保留质感偏好；顶部提示条支持一键「还原主题默认质感」。
  - **AI 回复框 & 我的提问气泡双通道独立定制**：支持随背景/随主题、纯色、双色渐变、无框/原生，以及独立不透明度滑块与快捷色板；自动识别内嵌气泡，杜绝双层套盒。
  - **毛玻璃材质与联动**：自定义模糊度（0–32px）、透色饱和度（100–200%）、圆角、无/细边/高光玻璃边框、悬浮阴影，支持底部输入框与顶栏一键同步毛玻璃；跨明暗文字对比度自动保护。

- **代码块美化**：顶栏显示语言和行数，支持单块换行、折叠和复制完整源码。默认开启行号与三色圆点，超过 40 行自动收起。打开「美化设置 → 排版阅读 → 代码块」可调整阈值（0–200 行，0 表示只手动折叠）、设置默认换行，或关闭增强以恢复原样。
- **Phycat Markdown 风格渲染（`Alt+P`）**：参考 `obsidian-theme-phycat` / `typora-theme-phycat`
  - **Callout 提示框解析**：自动渲染 `> [!note|tip|warning|important|caution|danger|bug|success|question|abstract|example|quote|info|todo|failure]`（支持别名及 `+/-` 折叠、点击收起/展开与角落水印）。
  - **加粗与高亮**：主题强调色加粗（悬停发光下划线）、自动解析 `==高亮文本==` / `**==加粗高亮==**` / `==**高亮加粗**==` 为 Phycat 荧光笔渐层涂抹效果（自动跳过代码与数学公式）、波浪下划线斜体。
  - **完整排版与 8 套配色**：薄荷青（默认）、樱花粉、晴空蓝、森语绿、紫梅韵、暖橘秋、陶土橙（Claude 专属）、极简墨灰（Codex / ChatGPT 专属）；含胶囊 H2、渐变 H1 下划线、菱形分割线、主题色表格与普通引用卡片。
- **自定义背景（`Alt+B`）**：8 款精选渐变预设、纯色取色器、网络图片 URL 与本地上传（IndexedDB 缓存）、聊天区/全局作用域、阅读遮罩、高斯模糊与毛玻璃卡片保护。
- **自定义字体（`Alt+F`）**：正文与代码双通道预设、本机自定义字体名、可选在线 WebFont、字号/行高/字间距调节与实时预览。
- **宽屏与 Timeline（`Alt+W` / `Alt+T`）**：提问目录贴在聊天区内侧，跟随会话栏和 Agent 面板收放，不再固定在浏览器边缘。至少两条提问时出现，窄屏下收成目录按钮。
  - 在「美化设置 → 布局导航 → Timeline 提问目录」中选择左侧或右侧、悬停或点击展开、单行紧凑显示，调整边距（4–32 px）与目录宽度（260–420 px）。
  - 点击刻度或标题跳转；可固定目录、回到顶部或直达底部。搜索仅匹配当前已加载的提问，不保存搜索词。`↑` / `↓` 选取结果，`Enter` 跳转，`Esc` 清空搜索或关闭目录。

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

## 版本历史（Git Tags）

完整分点更新说明见 [CHANGELOG.md](./CHANGELOG.md)。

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

## 作者、致谢与参考声明

- **作者与演进说明**：本项目由 **RainbowRain9** 维护。项目最早起源于 **Herberht** 的初始本地单文件版本，现已在此基础上几乎全部重构为 `Vite + TypeScript + vite-plugin-monkey` 模块化工程，并独立重写与新增了原生设置融合、贴边实时预览、双通道毛玻璃气泡引擎、代码块美化、聊天区停靠可搜索 Timeline 与整套主题预设包等核心能力。
- **开源项目参考**（仅借鉴配色、排版或交互设计思路，相关代码均为独立实现，版权归各原作者所有）：
  - **Phycat Markdown 排版风格**：[sumruler/obsidian-theme-phycat](https://github.com/sumruler/obsidian-theme-phycat)、[sumruler/typora-theme-phycat](https://github.com/sumruler/typora-theme-phycat)（Callout 提示框、强调色加粗、荧光高亮与胶囊标题风格参考）
  - **Timeline 导航交互理念**：[voyager-crew/voyager](https://github.com/voyager-crew/voyager)（原 Gemini Voyager，长对话提问时间轴与目录交互参考）
  - **开源配色方案**：[catppuccin/catppuccin](https://github.com/catppuccin/catppuccin)（Catppuccin Mocha / Latte 配色参考）、[enkia/tokyo-night-vscode-theme](https://github.com/enkia/tokyo-night-vscode-theme)（Tokyo Night 配色参考）
  - **构建工具**：[vite-plugin-monkey](https://github.com/lisonge/vite-plugin-monkey)
- **可选在线字体资源**（仅在开启「在线 WebFont」时按需加载，遵循各自开源字体协议）：
  - 霞鹜文楷：[lxgw/LxgwWenKai](https://github.com/lxgw/LxgwWenKai)（SIL OFL 1.1）
  - 思源黑体 / 思源宋体 / JetBrains Mono / Fira Code：通过 Google Fonts 加载（SIL OFL 1.1）
- **界面风格与商标免责声明**：
  - 内置主题中的「Claude 暖纸」「Gemini 晴白」「Codex 极简」「ChatGPT 暗夜」仅为基于公开界面观感独立调配的配色与排版预设，不包含任何官方图标、字体文件或专有源码。
  - **Muse**、**Claude (Anthropic)**、**Gemini (Google)**、**ChatGPT / Codex (OpenAI)**、**Obsidian**、**Typora** 等名称及相关商标归各自权利人所有。本项目为非官方第三方浏览器美化脚本，与上述产品或公司无隶属、合作或背书关系。如有任何版权或署名异议，请提交 Issue 联系处理。

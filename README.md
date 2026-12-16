# Muse Enhance

给 Muse Chat（muse.ai）换皮肤、调排版的油猴脚本。装上以后，对话页面可以换成 Claude、Gemini、ChatGPT 那样的界面，AI 回复里的 Markdown 更好读，电脑和手机都能用。

<!-- 待补截图：docs/assets/readme/hero.png，放首屏：桌面端浅色主视觉，最好浅色、深色各一张并排
![浅色与深色主题下的 Muse 对话页](docs/assets/readme/hero.png)
-->

- **在线演示**：[https://rainbowrain9.github.io/muse-enhance/](https://rainbowrain9.github.io/muse-enhance/)（每次发版自动更新，无需安装脚本）
- **安装**：[点这里装最新版](https://github.com/RainbowRain9/muse-enhance/releases/latest/download/muse-enhance.user.js)，需要浏览器里已有 Tampermonkey、ScriptCat 或 Violentmonkey
- **上手**：[使用教程](./docs/USER_GUIDE.md)
- **更新**：[更新日志](./CHANGELOG.md) · [全部版本](https://github.com/RainbowRain9/muse-enhance/releases)

脚本在页面开始加载时就把样式铺好，打开页面或切换对话都不会先闪一下原版界面。

## 它能帮你做什么

### 一键换主题

内置 9 套主题，每套都带浅色和深色两个版本，系统或 Muse 切换明暗时自动跟着换。

| 主题 | 样子 |
| --- | --- |
| Claude | 奶油暖纸微透卡片，午后黄昏金 |
| Gemini | 柔白底色配大圆角胶囊气泡 |
| Codex / ChatGPT | 黑白灰，等宽代码字体 |
| 原版增强 | 沿用 Muse 原生的背景和字体，气泡随明暗切换 |
| 极光液态玻璃 | 晨雾、星云渐变配玻璃气泡，思源宋体正文 |
| 书卷暖纸 | 纸墨色配霞鹜文楷 |
| Catppuccin | 浅色 Latte、深色 Mocha |
| Tokyo Night | 灰蓝与蓝紫，适合代码和长文 |
| 森语极简 | 青瓷与墨绿 |

<!-- 待补截图：docs/assets/readme/theme-gallery-light.png 与 theme-gallery-dark.png，9 套主题各截一小块拼成九宫格，浅色、深色各一张
![9 套主题的浅色版本](docs/assets/readme/theme-gallery-light.png)

![同样 9 套主题的深色版本](docs/assets/readme/theme-gallery-dark.png)
-->

主题明暗可以设成「跟随系统」「始终浅色」或「始终深色」。自己调好的配色能存成自定义主题，浅色、深色各存一份。每次换主题前，脚本会自动备份最近 5 次外观，不满意就点「恢复上次外观」。

### AI 回复更好读

脚本用 Phycat 这套 Markdown 排版风格重画回复里的元素。一级标题带渐变下划线（可以改成居中），二级标题是胶囊或「双子塔」样式，三级到六级标题前面有等级圆点。

加粗会换成主题强调色，斜体带波浪下划线。`==文字==` 变成荧光笔效果，`==🔴文字==` 这样的写法还有红、橙、黄、绿、蓝、紫六种彩色高亮。

`> [!tip]`、`> [!warning]` 这类写法会变成带图标、能点击折叠的提示框，一共 15 种，右下角有淡水印。配色有 16 套，也能导入 Phycat 配色生成器导出的 JSON。

<!-- 待补截图：docs/assets/readme/markdown.png，一段同时有提示框、标题、高亮和表格的回复
![提示框的效果](docs/assets/readme/markdown.png)
-->

### 代码块像个编辑器

顶栏显示语言和行数，带三色圆点、行号和一键复制。超过 40 行的代码默认折叠，阈值可以调到 0 到 200 行。高亮主题有 8 套（One Dark、Tokyo Night、GitHub、Catppuccin、Nord 的昼间和夜间版），也可以设成「自动」，跟着当前外观走。

<!-- 待补截图：docs/assets/readme/code.png，带行号和顶栏的代码块，深色主题更上镜
![深色主题下的代码块](docs/assets/readme/code.png)
-->

### 气泡、背景、字体分开调

- **气泡**：提问靠右、回复靠左的两栏布局，4 种质感（无框排版、温润实卡、冰透磨砂、液态晶透），换质感不会冲掉主题配色。提问气泡和 AI 回复框能分开设置成纯色、渐变、无框或原生，毛玻璃的模糊度、饱和度、圆角、边框、阴影都有滑块，还能一键同步到输入框和顶栏。
- **背景**：8 款渐变、纯色取色器、网络图片或本地上传，可以只铺聊天区，也可以铺满整页。阅读遮罩、背景模糊和毛玻璃卡片各自有开关。
- **字体**：霞鹜文楷、思源黑体、思源宋体、HarmonyOS Sans、MiSans、更纱黑体，代码字体有 JetBrains Mono、Fira Code、Maple Mono、Cascadia Code。这些都是在线字体，选中就加载，手机上同样生效；也可以填本机字体名。字号、行高、字间距可调。
- **列宽**：聊天区宽度在 820 到 1680 像素之间可调，`Alt+W` 在几档常用宽度间循环。
- **侧边面板**：原生左侧会话面板和右侧状态页默认套用跟随气泡的毛玻璃材质，也可以在「布局导航」里单独调整颜色、不透明度、模糊、圆角、边框与阴影。

### 长对话配一份提问目录

对话里有两条以上提问时，聊天区内侧会出现 Timeline 目录。点刻度或标题跳到对应提问，可以搜索、固定，也能一键回到顶部或底部。目录贴着聊天区，跟着侧栏和 Agent 面板一起伸缩。

<!-- 待补截图：docs/assets/readme/timeline.png，展开的提问目录
![Timeline 提问目录](docs/assets/readme/timeline.png)
-->

### 设置就在 Muse 自己的设置里

打开 Muse 的设置，左栏会多出一项「美化设置」，默认不在主界面放任何悬浮按钮。面板分 6 栏：外观主题、气泡材质、字体排版、MD风格、布局导航、通用与数据。点「贴边预览」，面板会缩成右侧抽屉，边看聊天边调。

<!-- 待补截图：docs/assets/readme/settings.png，外观主题栏
![美化设置面板](docs/assets/readme/settings.png)
-->

## 电脑和手机都能用

同一份脚本，同一套设置项，在电脑和手机上各有一套合适的摆法。

| | 电脑网页端 | 手机端 |
| --- | --- | --- |
| 设置入口 | Muse 设置里的「美化设置」，或 `Alt+,` | 顶栏的圆形美化按钮，和「邀请」按钮并排放 |
| 设置面板 | 居中窗口，或右侧贴边抽屉 | 从底部滑出的抽屉，分栏横向滑动 |
| 提问目录 | 贴在聊天区内侧，悬停或点击展开 | 底部目录，屏幕侧边有一个能拖着走的抓手 |
| 气泡操作栏 | 悬停时出现 | 常显，直接点得到 |
| 字体 | 在线字体或本机字体 | 在线字体，不依赖手机装了什么字体 |

手机上还做了这些处理：触屏按钮高度不小于 36 像素，滑块手柄 22 像素，输入框用 16 像素字号，避免 iPhone 聚焦时放大页面；弹出软键盘时面板跟着上移；宽表格和长公式可以横向滑动；面板和目录的进出场动效跟随系统的「减少动态效果」设置。

<!-- 待补截图：docs/assets/readme/mobile.png，手机端浅色、深色各一张并排
![手机端浅色与深色](docs/assets/readme/mobile.png)
-->

## 安装

1. 在浏览器里装好 Tampermonkey、ScriptCat 或 Violentmonkey 中的一个。
2. 点上面的安装链接，脚本管理器会弹出安装页，点「安装」。
3. 打开 [muse.ai](https://muse.ai)，刷新页面。

Chrome 138 及以上还要多做一步：右键 Tampermonkey 图标 →「管理扩展」→ 打开「允许用户脚本」。旧版 Chrome 和 Edge 没有这个开关时，改在扩展管理页打开「开发者模式」。Firefox 不受影响。

手机上需要先有一个能装油猴脚本的浏览器，之后的步骤相同。

脚本会通过管理器自动检查更新。想手动更新，重新点一次安装链接就行。

### Chrome / Edge 扩展版（可选）

不想装脚本管理器，可以直接用扩展版：到 [Releases](https://github.com/RainbowRain9/muse-enhance/releases/latest) 下载 `enhance-for-muse-chrome-edge-full-v*.zip`（完整版），解压后打开 `chrome://extensions`，右上角打开「开发者模式」→「加载已解压的扩展程序」，选解压出的目录。Edge 在 `edge://extensions` 里操作相同。更新时下载新版 zip 覆盖解压目录，再到扩展管理页点「重新加载」。

Release 里的另一个包 `enhance-for-muse-chrome-edge-store-v*.zip` 是商店子集版，为提交 Chrome 商店去掉了自定义 CSS、任意字体 URL 与背景图 URL 三项能力（设置字段保留、导入不丢数据，其余功能相同）。商店上架后可直接从商店安装，不用手动加载。

扩展版的功能与油猴版一致，另有几样扩展专属：工具栏 popup 控制中心（总开关、安全模式、主题快切、明暗三态、Timeline 开关）、右键菜单「打开美化设置」、快捷键 `Alt+Shift+M`，以及「审批助手」——对页面上需要确认的弹窗给风险解释与可信清单核对，只提示、不自动点击。配置经 chrome.storage 同步：同浏览器的 `muse.ai` 与 `museai.com` 共用一份，不再按域名各存一份。

注意：扩展版与油猴版不要同时启用。共装时设置面板会被其中一方接管（页面和 popup 都会提示），建议只留一个。

浏览器下限约为 **Safari 16.4+ / Firefox 121+**（及同期 Chromium）：样式大量使用 `:has()`、`color-mix()`、容器查询与 `dvh`，低于下限时部分毛玻璃、布局与选中态会降级或失效。

## 快速上手

1. 打开 Muse 的设置，点左栏的「美化设置」。也可以按 `Alt+,`，或者点浏览器工具栏里脚本管理器的菜单。
2. 在「外观主题」里点一张主题卡片，右上角选「跟随系统」或固定浅色、深色。
3. 点面板右上角的「贴边预览」，面板缩到右边，边看聊天边调。

| 快捷键 | 作用 |
| --- | --- |
| `Alt` + `,` | 打开或关闭美化设置 |
| `Alt` + `B` | 外观主题 |
| `Alt` + `M` | 气泡材质 |
| `Alt` + `F` | 字体排版 |
| `Alt` + `P` | Markdown |
| `Alt` + `W` | 切换聊天列宽 |
| `Alt` + `T` | 开关提问目录 |

更多的分步操作见[使用教程](./docs/USER_GUIDE.md)。

## 常见问题

**装好了，页面没变化？**
先确认脚本管理器里脚本处于启用状态，再刷新 muse.ai。Chrome 138 及以上检查「允许用户脚本」有没有打开（见上面「安装」）。还不行就打开「通用与数据 → 复制诊断信息」，贴到 Issue 里。

**怎么临时关掉自己写的 CSS？**
在网址后面加上 `?mcb-safe=1` 打开页面，自定义 CSS 和外链字体 CSS 会暂停生效，去掉后恢复。油猴菜单里也有「安全模式：紧急停用自定义 CSS」。

**换了字体，页面没变？**
在线字体要联网从 jsDelivr 加载，稍等几秒。不想联网就关掉「自动加载在线 WebFont」，只在本机已装的字体里选。

**主题换乱了，想退回去？**
「外观主题」里点「恢复上次外观」，能退回最近 5 次换主题前的样子。「通用与数据」里还有「全部恢复默认」。

**手机上怎么打开设置？**
点顶栏那个圆形的美化按钮。顶栏放不下时，它会沿着侧边下移。也可以从 Muse 自己的设置里点「美化设置」，手机上会从底部弹出抽屉。

**我的设置会上传到哪里吗？**
不会。所有设置只存在这台设备的浏览器里（localStorage 和 IndexedDB），包括自定义主题、壁纸和换主题前的备份。换设备时，在「通用与数据」里点「复制配置 JSON」，再到新设备上粘贴导入。注意配置按域名存：`muse.ai` 与 `museai.com` 各存一份、互不相通（同域名多标签页会自动同步），这是既定产品决策，不使用 GM 存储跨域名共享。

**Muse 设置里没有「美化设置」入口？**
原生设置融合靠匹配导航文案，目前只覆盖中文与英文界面；其他语言下入口可能不注入，用 `Alt+,`、油猴菜单或悬浮入口打开独立设置窗即可。

**会和 Muse 官方有关系吗？**
没有。这是第三方脚本，与 Muse、Anthropic、Google、OpenAI 都没有隶属或合作关系。

## v0.20.0 硬化更新

- 导入分享码/配置时，在线字体与背景图片链接默认不加载，面板列出域名逐项确认后才启用，非 https 链接丢弃；分享码解压与导入有大小上限；导出含带参数链接/自定义 CSS 时提醒。
- `Alt+` 快捷键在编辑器内放行（`Alt+,` 除外）；配置保存失败在面板明示，存储信封化且未知字段降级保留、损坏原文隔离；脚本只匹配 https 双域名。
- 「始终浅色 / 始终深色」贯穿 Phycat 配色、强调色、设置面板、Timeline 与代码自动主题的明暗；跟随系统/原生时行为不变。
- 对比度：渐变气泡按两端更差者、图片背景按亮度分位数双界判定文字色，不再信任宿主前景色，必要时微调填充保证 AA。
- 无障碍与触屏：设置 Tab 键盘导航与 ARIA、色板 `aria-pressed`、Timeline 抽屉模态语义、Callout 仅折叠标记可聚焦、粗指针目标 44px（顶栏 36px 入口与宿主对齐除外）、`prefers-reduced-motion` 全关过渡、`forced-colors` 基本适配、Safari 毛玻璃前缀。
- 性能：滑杆拖动只预览变量、长回复流式不全行重扫、滚动/背景计算降频；Timeline 搜索恢复全文可搜。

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
- `v0.20.0`：全面审查硬化（导入外部链接逐项确认、配置信封与损坏隔离、CI/发布门禁、流式与滑杆性能、无障碍与对比度、明暗三态贯穿），README 重写并新增使用教程。
- `v0.20.1`：补丁版——滑杆松手不再全量重扫、配色/主题读取缓存；修复渐变内点对比度、手机 Timeline 抽屉自关、导入残留、代码复制丢行等不变量反例。
- `v0.20.2`：Chrome/Edge 扩展版（MV3）与审批助手落地；修复流式 Callout 收缩锁死、输入框占位叠影，发送按钮纳入主题美化。
- `v0.20.3`：修复输入框「消息」占位双层叠影；H2 默认样式改为「双子塔」；Release 更新日志改为自动截取 CHANGELOG 段落。
- `v0.20.4`：长回复流式只重扫变化段落、Timeline 提问目录增量渲染；Callout 视觉对齐 Phycat 生成器（胶囊标题、线条图标、折叠动画）。
- `v0.20.5`：文件预览可编辑态新增 Callout 覆盖层渲染（实验）。
- `v0.20.6`：修复覆盖层透字叠字。
- `v0.20.7`：修复覆盖层向下扩张遮挡下方内容。
- `v0.20.8`：修复折叠态大块类别色空盒与末行裁切。
- `v0.20.9`：修复折叠留白色差盒与「- 」行不渲染为列表。
- `v0.20.10`：整体回退覆盖层（v0.20.5–v0.20.9），可编辑预览恢复零 DOM 变更，体积预算随之收回。
- `v0.20.11`：Release 附带扩展双包 zip 与 sha256 校验和；popup「打开美化设置」修复与美化。
- `v0.20.12`：扩展包命名改为 `chrome-edge-full` / `chrome-edge-store` 后缀；修复扩展设置面板挂载与打开的健壮性问题。

## 从源码构建

```bash
pnpm install
pnpm build        # 生成 dist/muse-enhance.user.js
pnpm verify       # 类型检查 + 单元测试 + 构建 + 脚本头检查
pnpm build:demo   # 组装 GitHub Pages 演示站到 dist-demo/（需先 pnpm build）
pnpm check:budget # 检查产物体积和源码行数
```

不经过脚本管理器、直接由页面加载的纯 Web 版本：`pnpm build:web` 生成 `dist/muse-enhance.web.js`（无 UserScript 头、无 `GM_*` 依赖的 IIFE），`pnpm check:web` 会在 happy-dom 里实际运行一遍。Web 版本没有自动匹配网址、脚本菜单和自动更新，适合调试或自行部署。

架构边界和性能规范见 [docs/ENGINEERING_SPEC.md](./docs/ENGINEERING_SPEC.md)。

## 作者、致谢与参考声明

本项目由 **RainbowRain9** 维护。项目最早起源于 **Herberht** 的初始本地单文件版本，现已在此基础上几乎全部重构为 `Vite + TypeScript + vite-plugin-monkey` 模块化工程，并独立重写与新增了原生设置融合、贴边实时预览、双通道毛玻璃气泡引擎、代码块美化、聊天区停靠可搜索 Timeline 与整套主题预设包等核心能力。

以下项目只借鉴了配色、排版或交互思路，相关代码均为独立实现，版权归各原作者：

- Phycat Markdown 排版风格：[sumruler/obsidian-theme-phycat](https://github.com/sumruler/obsidian-theme-phycat)、[sumruler/typora-theme-phycat](https://github.com/sumruler/typora-theme-phycat)
- Timeline 导航交互：[voyager-crew/voyager](https://github.com/voyager-crew/voyager)
- 配色方案：[catppuccin/catppuccin](https://github.com/catppuccin/catppuccin)、[enkia/tokyo-night-vscode-theme](https://github.com/enkia/tokyo-night-vscode-theme)
- 构建工具：[vite-plugin-monkey](https://github.com/lisonge/vite-plugin-monkey)

自动审批功能移植自 **[homieyangg/muse-auto-approve](https://github.com/homieyangg/muse-auto-approve)** 1.6.0（MIT License, Copyright (c) 2026 homieyangg）：识别、决策与自动点击的规则、默认值、冷却常量与安全设计（购买永不自动放行、没有数据答案的非网站卡不放行、按钮白名单、点击前复核）均沿用上游，实现方式按本仓库工程规范改写（轮询改 observer、`innerText` 改 `textContent`、`chrome.storage` 改 localStorage、popup/options 改设置栏与页内浮层），移植文件头部保留上游版权与许可声明。

内置的在线字体都从 jsDelivr 加载，遵循各自的字体协议：霞鹜文楷（[lxgw/LxgwWenKai](https://github.com/lxgw/LxgwWenKai)）、思源黑体、思源宋体、JetBrains Mono、Fira Code、更纱黑体、Maple Mono、Cascadia Code 为 SIL OFL 1.1；HarmonyOS Sans 版权归华为，MiSans 版权归小米，按各自公开发布的字体许可协议使用。

内置主题里的「Claude」「Gemini」「Codex / ChatGPT」只是照着公开界面观感独立调配的配色和排版预设，不包含任何官方图标、字体文件或源码。Muse、Claude (Anthropic)、Gemini (Google)、ChatGPT / Codex (OpenAI)、Obsidian、Typora 等名称和商标归各自权利人所有。如有版权或署名异议，请提 Issue 联系。

## 许可证

[MIT](./LICENSE)

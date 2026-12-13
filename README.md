# Muse Chat 美化脚本

油猴脚本：[muse-chat-beautify.user.js](./muse-chat-beautify.user.js)

## 功能特性（v0.11.0）

- **Phycat Markdown 风格渲染（`Alt+P`）**：参考 `obsidian-theme-phycat` / `typora-theme-phycat`
  - **Callout 提示框解析**：自动渲染 `> [!note|tip|warning|important|caution|danger|bug|success|question|abstract|example|quote|info|todo|failure]`（支持别名及 `+/-` 折叠、点击收起/展开与角落水印）。
  - **加粗与高亮**：主题强调色加粗（悬停发光下划线）、自动解析 `==高亮文本==` / `**==加粗高亮==**` / `==**高亮加粗**==` 为 Phycat 荧光笔渐层涂抹效果（自动跳过代码与数学公式）、波浪下划线斜体。
  - **完整排版与 6 套配色**：薄荷青（默认）、樱花粉、晴空蓝、森语绿、紫梅韵、暖橘秋；含胶囊 H2、渐变 H1 下划线、菱形分割线、主题色表格与普通引用卡片。
- **自定义背景（`Alt+B`）**：8 款精选渐变预设、纯色取色器、网络图片 URL 与本地上传（IndexedDB 缓存）、聊天区/全局作用域、阅读遮罩、高斯模糊与毛玻璃卡片保护。
- **自定义字体（`Alt+F`）**：正文与代码双通道预设、本机自定义字体名、可选在线 WebFont、字号/行高/字间距调节与实时预览。
- **宽屏与 Timeline（`Alt+W` / `Alt+T`）**：自适应宽屏聊天列、两侧对话布局、DeepSeek 式右侧提问目录与顶底直达。

## 版本历史（Git Tags）

- `v0.9.0`：宽屏 + Timeline + 自定义字体与阅读排版增强基线
- `v0.10.0`：新增自定义背景引擎（渐变 / 纯色 / 图片 URL / IndexedDB 本地上传 / 遮罩模糊 / 毛玻璃）
- `v0.11.0`：新增 Phycat Markdown 风格渲染、Callout 提示框与加粗/高亮解析

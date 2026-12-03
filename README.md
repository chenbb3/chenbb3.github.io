# LATENT. — 老陈的 AI 观测站

> **chenbb3.github.io** · 一份聚焦人工智能架构、Agent 系统工程与机器认知边界的个人独立期刊与交互式实验室。

## 特性一览

- **出版级双主题审美**：默认「宣纸石印（Warm Archival Paper）」与可切换「黑曜观测（Obsidian Telemetry）」，融合 *Instrument Serif*、*Noto Serif SC* 与 *JetBrains Mono* 排版体系。
- **Hero 交互式概念星图**：基于高分屏 HTML5 Canvas 的 Latent Concept Graph，支持光标注意力射线追踪与点击直达深度长文。
- **三个纯前端 AI 交互实验室 (`#/lab`)**：
  1. **Multi-Head Self-Attention Explorer**：交互式多头自注意力权重弧线可视化。
  2. **Token Sampling & Entropy Playground**：实时调节 Temperature / Top-P / Top-K，观察 Softmax 概率分布坍缩与香农熵变化。
  3. **Test-Time Compute Scaling Explorer**：推演不同参数规模模型在思维链预算下的准确率演进与过度思考拐点。
- **全局命令面板 (`⌘K` / `Ctrl+K`)**：毫秒级模糊检索全部深度文章、工程笔记、经典论文信号库与快捷指令。
- **零构建纯静态架构**：纯 HTML / CSS / JS + Markdown，带 `.nojekyll`，直接推送至 GitHub Pages 即可生效。

## 目录结构

```text
.
├── .nojekyll
├── index.html              # 单页应用壳与元信息
├── favicon.svg             # 几何品牌徽标
├── css/
│   ├── tokens.css          # 双主题设计令牌与字体系统
│   ├── layout.css          # 期刊网格、Hero、文章索引与响应式布局
│   ├── article.css         # 深度长文排版、代码块、Callout 与自动目录
│   └── components.css      # 交互实验室、思考笔记、信号库与命令面板
├── js/
│   ├── data.js             # 概念图谱、思考碎片、论文信号库与沙盒预设
│   ├── markdown.js         # 零依赖 Markdown 渲染器（表格、公式、Callout、高亮）
│   ├── latent-canvas.js    # Hero 交互式概念星图画布
│   ├── labs.js             # 3 个交互式 AI 沙盒实现
│   ├── command-palette.js  # Cmd/Ctrl+K 全局检索面板
│   └── app.js              # Hash 路由、视图渲染、阅读进度条与主题管理
└── content/
    ├── posts.json          # 文章索引清单
    └── posts/*.md          # Markdown 深度长文
```

## 本地预览

由于前端通过 `fetch` 加载 `content/posts.json` 与 Markdown 文章，请在仓库根目录启动任意本地静态服务器：

```bash
# Python 3
python -m http.server 8080

# 或 Node.js
npx serve .
```

访问 `http://localhost:8080` 即可完整体验。

## 如何发布新文章

1. 在 `content/posts/` 下新建一篇 Markdown 文件，例如 `my-new-essay.md`（支持 GFM 表格、代码块、`$...$` 公式以及 `> [!INSIGHT]` / `> [!NOTE]` / `> [!WARNING]` 提示框）。
2. 在 `content/posts.json` 顶部添加对应的文章元数据条目。
3. `git commit && git push` 到 `master`，GitHub Pages 自动部署。

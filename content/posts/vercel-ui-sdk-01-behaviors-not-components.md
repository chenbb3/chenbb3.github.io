## 一、先说结论：这不是又一个组件库，而是组件库底下那一层

打开 `vercel-labs/ui` 的 README，第一句话就把话说死了：

> A library of behaviors for agents to build and drive the next generation of user interfaces. Keyboard navigation, focus, selection, dismissal, popups, drag and drop and the ARIA they need live in `@ui-sdk/core`, with adapters for React, Vue, Svelte, Solid, Web Components and Angular.

翻译过来：键盘导航、焦点管理、选中、关闭语义、弹出层、拖拽以及它们所需的 ARIA，全部收进 `@ui-sdk/core`；React、Vue、Svelte、Solid、Web Components、Angular 各有一层薄薄的适配器。

仓库根目录的 `AGENTS.md` 说得更直白：

> ui-sdk is a TypeScript library of UI behaviors for building interfaces. It isn't a component library. It's the layer underneath one.

**它不是组件库，而是组件库底下的那一层。** 这句话是理解整个仓库的钥匙。后文所有反直觉的设计——为什么没有好看的默认样式、为什么每个组件都要写六遍、为什么包里塞了一个给 AI Agent 用的 Skill——都从这句话派生出来。

截至本文写作时（克隆快照 HEAD 为 `b9e0f50`），项目处于 Beta：包版本 `0.1.0-beta.26`，Apache-2.0 许可。README 明确提醒框架、API、文档与行为都可能在正式发布前变化。不要把下面任何 API 当成已经冻结的规范。

---

## 二、为什么 Vercel 要再做一个 UI 底层库

### 1. 熟悉的组件，早就被做烂了

Dialog、Menu、Tabs 这类组件，主流库已经覆盖得很充分。真正让产品工程师头疼的，是那些**没有现成组件的界面**：一块可以拖拽排序的看板、一条可以拖动的时间轴、一个为某个任务专门定制的选择器。`AGENTS.md` 的原话是：

> Real products also need things nobody ships: a kanban board, a timeline you can scrub, a picker made for one task. Agents can now generate those interfaces, but each time they rebuild focus, arrow keys and screen reader support from scratch, and they get it subtly wrong.

Agent 现在能生成任意界面，但每次都从零重写焦点、方向键与屏幕阅读器支持，而且每次都错在细微处。UI SDK 想给的，正是这套"不会写错"的行为积木：你（或你的 Agent）把积木拼成一个从未存在过的组件，它仍然有对的键盘模型、对的焦点回收、对的 ARIA。

### 2. 与 Radix、Base UI、shadcn 的分工不同

| 对比维度 | Radix / Base UI 一类无样式组件库 | shadcn/ui 一类复制代码方案 | UI SDK (vercel-labs/ui) |
| :--- | :--- | :--- | :--- |
| 交付物 | 一套可直接渲染的无样式组件 | 一份归你所有的组件源码 | 行为原语加一份渲染契约，不交付视觉组件 |
| 样式 | 你用 CSS 或 Tailwind 自己写 | 源码自带 Tailwind 类，可改 | 核心零样式；状态以 data 属性与 CSS 变量暴露，样子完全你定 |
| 覆盖六个框架 | 以 React 为主，其他框架另起炉灶 | React 生态 | 同一份行为定义，六个框架同名同契约 |
| 自定义新组件 | 在组件外面拼，行为仍是黑盒 | 改源码分叉 | 用公开的积木在 core 里再定义一个 primitive |
| 给 Agent 用 | Agent 只能通过浏览器点击和读无障碍树操作 | 同左 | 内置 snapshot、act、query 三件工具，可编程驱动 |

注意最后一行，这正是本系列第五篇的主题：这个库的 API 设计目标用户，从一开始就包括 AI Agent 本身。作者在 AGENTS.md 里写得很坦白：API 要"small, predictable, with one shape across components and frameworks, so a model writes them correctly in few tokens"——小、且可预测、且全局只有一个形状，这样模型才能用很少的 token 写对。

> [!INSIGHT] 核心判据其实只有一条
> Radix 回答的问题是"这个 Dialog 组件怎么写才对"；UI SDK 回答的问题是"一千个不同形态的 Dialog 共同的那套行为该怎么写才对"。前者交付答案，后者交付出题的母版。后篇所有内容都建立在这一条区分上。

---

## 三、三层模型：Behaviors、Primitives、Adapters

整个仓库可以压缩成三层，再加两个侧翼：

```ascii
┌─────────────────────────────────────────────────────────┐
│  你的标记与样式 (markup + CSS, 你完全拥有)                  │
├─────────────────────────────────────────────────────────┤
│  Adapters 六框架层: createParts / render / 指令与自定义元素 │
│  packages/{react,vue,svelte,solid,web,angular}/           │
├─────────────────────────────────────────────────────────┤
│  Primitives 组件层: definePrimitive 定义的状态与交互        │
│  packages/core/src/components/<name>/ (52 个组件)          │
├─────────────────────────────────────────────────────────┤
│  Behaviors 行为层: focus / lists / popups / drag ...      │
│  packages/core/src/foundation/<job>/ 与 kernel 内核        │
└─────────────────────────────────────────────────────────┘
   侧翼一: @ui-sdk/core/testing  无障碍模式校验
   侧翼二: @ui-sdk/core/agent    Agent 快照与驱动桥
```

**行为层（Behaviors）**是最小可组合单元，例如"方向键移动焦点焦点环"（`createRovingFocus`）、"在列表里高亮与选中"（listbox 引擎）、"弹出层的关闭与焦点归还"（`createPopup`）。每一个都是独立小函数，互不依赖核心之外的任何东西。

**组件层（Primitives）**用 `definePrimitive` 把状态、选项、行为与各个部位（parts / slots）拼成一个完整组件的定义，但不含任何标记与样式。52 个组件都在 `packages/core/src/components/` 下，一组件一文件夹。

**适配器层（Adapters）**只做一件事：把同一个 primitive 定义渲染到某个框架里。每个框架包都提供同名的 `createParts`，返回 Root 与各 Part 组件。适配器是通用代码，禁止 import 任何具体组件——这是仓库写进 lint 的硬规则。

两个侧翼是这个项目最容易被忽略、也最有新意的部分：`testing` 让任何人用几行代码把自制组件按 WAI-ARIA 模式验一遍；`agent` 让运行中的页面可以被 Agent 直接读状态、调动作，而不必截图加点击。

---

## 四、仓库地图：十万行代码如何组织

本地克隆后的规模先有个数：全仓约一万个文件，`packages/` 下 TypeScript/TSX 约 2200 个文件、三十六万行；52 个核心组件；384 个 Playwright 规格文件；519 页 MDX 文档。这不是一个周末拼出来的 demo，而是一套按"六框架同契约"强约束运转的工程。

| 目录 | 是什么 | 关键事实 |
| :--- | :--- | :--- |
| `packages/core` | 行为内核 `@ui-sdk/core` | 72 条 exports；零框架依赖；含 ships 给用户的 skill |
| `packages/react` 等六包 | 六框架适配器 | 版本同步 `0.1.0-beta.26`；React 包没有根入口 |
| `apps/docs` | 文档站 ui-sdk.dev | 同时托管编译后的示例 |
| `apps/playground` | 浏览器测试夹具 | 161 个夹具目录，一组件一框架一份 |
| `examples` | 全部文档示例 | Vite 编译进文档站，六框架各一份 |
| `tests` | Playwright 全矩阵 | 按行为、无障碍、屏幕阅读器、RTL、SSR 分文件 |
| `scripts` | 工程门禁 | lint、体积预算、受影响测试筛选、文档生成 |
| `.agents/skills` | 仓库内部给 Agent 的技能 | 写代码、写文档、去 AI 味、专家评审四件套 |
| `contributing` | 给人也给 Agent 的手册 | architecture、api-guide、pitfalls 等九份文档 |

有三个组织决定值得单独点名：

**其一，core 只准向下 import。** 层次是 kernel → platform → jobs → components → page。每个 foundation 文件夹的 `index.ts` 列出允许别人 import 的名单，且跨文件夹 import 必须直达文件而非走 index——原因写在 architecture.md 里：bundler 按可达性决定模块归属，走 index 会把懒加载的 sheet 代码拉进每个入口。`pnpm lint` 里的 `import-layers` 检查会拦截违规，只有少数几处注明缘由的例外（Date Picker 依赖 Calendar、Drawer 依赖 Dialog、Menu 与 Menubar 互依等）。

**其二，适配器永不认识组件。** 六个框架包的 `use-primitive` 与 `create-parts` 全是通用的；具体组件的薄文件（如 `packages/react/src/tabs.tsx` 只有两千多字节）只是把标签名映射给 `createParts`。这意味着六个框架的行为一致性不是靠文档承诺，而是靠结构保证：行为根本只有一份实现。

**其三，体积是被预算锁死的。** 根目录 `size-budget.json` 为每个组件入口定价，例如 `@ui-sdk/react/accordion` 预算 15503 字节、autocomplete 43462 字节（另有 13891 的懒加载部分）。预算由 `scripts/size.mjs` 校验，超标直接红灯。这解释了为什么子路径 import 是强制规范：`import { Tabs } from "@ui-sdk/react/tabs"`，React 包甚至没有根入口，为的就是让打包器只拉你用到的那一个组件。

> [!NOTE] core 的根入口是给"造组件的人"的工具箱
> `@ui-sdk/core` 的 `.` 不是组件总入口，而是积木超市：`definePrimitive`、`createRovingFocus`、`createSelection`、`createFocusRecovery`、typeahead 等全在这里。渲染器专用的帮助在 `@ui-sdk/core/renderer`，内部模块 `@ui-sdk/core/internal/*` 只在本仓库内可用，外部引用会被 lint 拦下。

---

## 五、52 个组件：按"工作"而不是按"长相"分组

core 的 components 目录共有 52 个组件。若按 foundation 的 job 分类方法重新分组，能看清这套库真正的覆盖面：

- **列表族**：select、combobox、autocomplete、command、listbox、trigger-menu 共用同一套 listbox 引擎，这是全仓复用最深的一组。
- **焦点族**：tabs、radio、toggle、toolbar、menubar、carousel 在复合组件里共用 roving focus；tree 另有一套行模型。
- **弹出族**：dialog、alert-dialog、drawer、popover、menu、tooltip、hover-card、toast 以及 navigation-menu，共用 popup 层（placement、焦点陷阱、Escape 与外部点击关闭、焦点归还链）。
- **表单族**：input、number-input、password-input、otp-input、token-input、file-input、date-input、field、label、checkbox、switch、rating、segmented-control 等，全部处理 form reset、fieldset disabled、原生校验与 label 关联。
- **数值族**：slider、progress、meter、stepper、color-picker、image-cropper、resizable、scroll-area、pagination、timeline、waterfall、calendar、date-picker 等带连续值或几何计算的组件。
- **基础件**：button、avatar、separator、carousel 等没有复杂键盘模型的组件。

传递的信号很明确：**这不是"常见组件补齐计划"，而是一张按交互原语划分的地图。** 每个组件在文档上都对应一个 WAI-ARIA Authoring Practices 模式（如果存在的话），没有现成模式的组件（例如 timeline、waterfall）则沿用积木拼装、再用 testing 的 `checkPattern` 人工把关。

仓库还有一条纪律：新组件必须先抄一个已有组件的全套脚手架——core 定义、六个适配器薄文件、playground 夹具、规格、六框架示例、每框架一页文档。官方 contributing 的原话是"Start from a component that exists. A new component copies Menu or Tabs, or Popover when it opens a popup"，而且"Finishing what exists comes before new components"——先把存量打磨完，再上新组件。

---

## 六、设计原则四条，与 Beta 的不确定性

把 AGENTS.md 与 contributing 的原则浓缩成四条，后四篇会反复回到它们：

- **零运行时依赖。** 所有已发布包的 dependencies 都是空的。行为在 core，适配器是通用的。
- **服务端与水合前可用，RTL 无需 Provider，弹出层无需 Portal。** SSR 标记与客户端一致；方向从页面读取；弹出层默认留在原地。
- **一个形状，处处如此。** 每个组件同构：root 加 parts；每个框架同名契约；改元素用 `render`，永远不用 `as` prop。
- **API 小而可预测。** 面向 Agent 写代码时少犯错而设计，公共 API 改名、改形状、加依赖都要先讨论。

但必须泼一盆冷水：**Beta 26 意味着这些 API 随时可能变。** 破坏性变化通过 changeset 与版本 PR 发布到 npm。这套库现在最适合的用场是自研组件底座、内部设计系统与 Agent 生成界面的运行时；如果你的诉求是"下周上线一个用了三年不出事的 Dialog"，Radix 这类久经验证的库仍然更稳妥。系列第五篇会用官方 benchmark 数据检验证明它真正锋利的地方在哪里——那不是它替代组件库，而是它让 Agent 操作界面的方式发生了质变。

> [!WARNING] 学习成本的真实位置
> UI SDK 把组件库的"易用"换成了"可组合"。代价是：你必须理解 slots 与 props schema、理解 data 属性契约、自己写样式（或用可选的 `web.css` 与 `layer.css`），并为每个自定义组件补齐无障碍自检。它省下的是行为正确性，收走的是概念入门时间。

---

## 七、本系列的阅读路线

- **第二篇**拆内核：`definePrimitive` 如何用 options schema、store、slots、reason 与 controller 把一个组件定义成纯数据加纯函数。
- **第三篇**走六个框架：同一契约在 React、Vue、Svelte、Solid、Web Components、Angular 中的真实形态与各自的坑。
- **第四篇**看共享引擎与测试矩阵：listbox、roving focus、popup 三个引擎如何被五六个组件复用，以及 384 个规格如何分维度守住六框架。
- **第五篇**收官于 Agent 层与实战：`snapshot` / `act` / `query` 如何让 Agent 不看截图直接操作页面，并给出"用积木从零写一个组件"的完整步骤。

想先自己上手的人，官方路径最短三步：装 `@ui-sdk/core` 与某个框架包，用 `npx skills add vercel-labs/ui --skill ui-sdk` 把官方 Skill 装给你的编码 Agent，然后直接让它照着文档拼组件——作者在 README 里甚至写了一句很有性格的话：这些原语你不需要学会手写，"Your agents will. And we made them really good at it."

下一篇，我们钻进内核，看这层"母版"到底是怎么造的。

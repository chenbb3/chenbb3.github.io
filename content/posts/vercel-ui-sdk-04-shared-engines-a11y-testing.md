## 一、共享引擎：行为只有一份实现，是结构要求不是口号

前面两篇讲了内核与适配器。真正让这套库与普通"多框架组件库"拉开差距的，是中间层的共享引擎（foundation jobs）。`packages/core/src/foundation/` 下有二十个 job 文件夹，组件通过拼积木而非复制粘贴获得行为。本篇先看三个最重的引擎，再看无障碍测试体系如何把"行为正确"锁成可执行门禁。

| 引擎 | 所在目录 | 供养的组件 | 核心导出 |
| :--- | :--- | :--- | :--- |
| Lists | `foundation/lists/` | Select、Combobox、Autocomplete、Command、Trigger Menu | listbox 引擎、collection、async-options、fuzzy 匹配、virtualizer |
| Focus | `foundation/focus/` | Tabs、Radio Group、Toggle Group、Toolbar、Menubar、Carousel | `createRovingFocus`、roving-scope、collection 的 moveIndex |
| Popups | `foundation/popups/` | Dialog、Popover、Menu、Select、Tooltip 等全部浮层 | `createPopup`、`createOpenSteps`、presets、sheet 呈现 |
| Disclosure | `foundation/disclosure/` | Collapsible、Accordion、Tabs、Navigation Menu | trigger 与 panel 的绑定原语 |
| Forms | `foundation/forms/` | Checkbox、Switch、Input 家族与全部受值控件 | 表单状态、reset、原生校验、toggle control |
| Motion | `foundation/motion/` | 全部带进入离退动画的组件 | presence、`animateIn`、`animateOut` |

这张表的工程含义在依赖方向里：core 只准向下 import（kernel → platform → jobs → components → page），且 `pnpm lint` 的 `import-layers` 机械检查这一点（仅有极少数注明缘由的例外，如 Drawer 依赖 Dialog、Date Picker 依赖 Calendar）。这意味着任何组件都无法悄悄把自己的行为复制一份再绕开引擎——想复用就 import 想绕开就改门禁，改门禁需要 code review。

---

## 二、Lists 引擎：五个组件，一个大脑

Select、Combobox、Autocomplete、Command、Trigger Menu 五个组件在使用者眼里形态各异，内里却共用同一套 listbox 引擎（`lists/listbox*.ts` 系列，含键盘、搜索、虚拟化、异步选项）。架构文档的原话点出了彼此关系：Autocomplete 是"输入过滤列表"的通用核心，Command 就是内联版的 Autocomplete 加上 action 项。

这一层设计的好处有三：

**其一，行为修复一次生效五处。** 比如"打开列表时按首字母跳转（typeahead）、用 `Intl.Collator` 做本地化字符串比较、虚拟化滚动时保持高亮行可见"，全部在引擎层修，五个组件同时受益。

**其二，键盘模型只有一种方言。** 方向键移动、Home 与 End 跳首尾、Enter 选择、Escape 关闭、分页键翻页，在五个组件里语义一致。用户（与 Agent）在任一列表组件里学到的操作直接迁移到其余四个。

**其三，数据 API 与渲染 API 并存。** 只有"必须在渲染前就知道全部条目"（关闭时快捷键、未渲染条目的 typeahead、虚拟化、过滤）的组件才提供 `items` 数据 prop：Menu、Context Menu、Select、Combobox。数据与 parts 共用同一套渲染管道，bare 且无样式，用户按 data-slot 自己画。

复用引擎的代价也要承认：五个组件的薄层之外的行为差异（例如 Select 的 scroll-arrow、Combobox 的自由输入）都需要以"引擎公开参数或组件私有层"的形式安放，Select 就在自己文件夹里放了 `select-keyboard.ts` 与 `select-scroll-arrow.ts` 这类私有文件。这是健康的分界：共性进引擎，个性留组件，边界由 import-layers 与 code review 共同维护。

---

## 三、Roving Focus：一个 tab stop 如何撑起六类复合组件

"复合组件只有一个 tab stop、组内用方向键移动"是 WAI-ARIA 最经典的模式之一。UI SDK 把它实现为公开积木 `createRovingFocus`（`foundation/focus/roving-focus.ts`），供 Tabs、Radio Group、Toggle Group、Toolbar、Menubar 与 Carousel 的指示器共同使用——正如源码注释所写，"the same block an agent's component uses"：你的自制组件与官方组件共用同一引擎。

它的参数表面积体现了这个模式的全部变体：

- `slot`：组内条目的槽名，每个条目在 `bind` 时以 `roving.bind(el, part)` 加入。
- `key`：state 里保存当前 tab stop 的键，写 null 表示忘记上次停留处。
- `orientation`：vertical、horizontal 或 `"both"`（如 Rating 四向皆可）。
- `loop`：越界是否回卷，默认 false。
- `remember`：是否记住最后获得焦点的条目。Toolbar 记住，Tabs 不记住（Tabs 记住的是选中项）。
- `preferred`：首次聚焦前谁优先占 stop，如 Tabs 的选中项、Radio 的已选；`claims` 则管服务端渲染时哪个条目可先占位，保证服务端恰一个 stop。

组件自己守 Shift 键，因为引擎只报告按键、拒绝吞掉。方向感知（RTL 时左右互换）内置处理。细节之密可见一斑：这不是一个"方向键工具函数"，而是一套把焦点归属、回卷、记忆与服务端占位全部讲透的引擎。写过复合组件的人都知道，真正难的从来不是监听 keydown，而是"焦点离开组之后回来落在哪儿"与"服务端 HTML 里究竟谁有 tabindex=0"这两件事。

---

## 四、Popups 引擎：所有浮层的地基

弹出类组件是无障碍事故高发区：焦点归还、Escape 归属、多层嵌套关闭、外部点击时机、滚动锁、背景 inert。UI SDK 的纪律是 architecture.md 中加粗的一句："New overlay components must use it"——一切新浮层必须用 popup 层，不得从已有组件复制 presence、dismissal、focus return 的实现。

popup 引擎（`foundation/popups/popup.ts` 与 `create-popup.ts`）的职责清单很长：

- **在场与焦点归还合一。** 一个 store 订阅统一处理触发器按下、Escape、外部按下、controller 与受控 open 的关闭路径；关闭时的焦点归还链按优先级逐个试：`finalFocus` 设定值 → trigger → 打开前获得焦点的元素 → 打开它的那个浮层的 trigger → trigger 原位置最近的幸存元素。每一步都实际尝试聚焦。
- **Top Layer 用原生 popover，但 `popover="manual"` 在 bind 时才写。** 这样服务端渲染为打开状态的内容在水合前可见；同时备有 z-index 回退与对 React StrictMode 安全的 `hidePopover()`（StrictMode 的 detach 与 reattach 不会把焦点误弹回 trigger）。
- **模态三元组**：`consumeOutsidePress`、`trapFocus`、`inertAndLock`。组件自身的公共 `modal` 联合类型通过 `modalTriple()` 映射进来；关闭开始时先解 inert，滚动锁留到卸载。
- **四种 Tab 模式**：`"close"`（菜单）、`"flow"`（按顺序、失焦即关）、`"trap"`（模态陷阱）、`"native"`（浏览器原生顺序，供 combobox 与 tooltip）。
- **关闭语义分级**：带 `dismissible` 与 `onDismissAttempt` 的浮层可拒绝关闭并回调（如 Dialog、Menu、Select、Popover 等）；焦点或窗口离开被静默拒绝。Tooltip 与 Hover Card 则不设此项，因为 WCAG 1.4.13 要求 hover 内容可被关闭。
- **Layer 嵌套**：子浮层的父层级由 `findLayer(trigger)` 决定，默认不需要手动接线；`createOpenSteps` 统一执行每次 open 与 close 的步骤（焦点、挂载顺序、onOpenChange 的 reason），禁止组件直接调用 `popup.opening()`——由 lint 的 `popup-steps` 检查守门。
- **Sheet 呈现**：同一套浮层在小触屏上可以由 `presentation: "auto"` 自动落成 sheet，行为、焦点与关闭语义不变，只换呈现与手势物理。

观察这一层会发现，UI SDK 把浮层组件作者最常漏掉的十件事写成了地基的默认行为。组件只剩下"自己独有的部分"：modal 联合类型、role 与 ARIA 归因（`popupTriggerAttrs` 与 `popupContentAttrs`）、初始焦点解析器、hover 打开、条目注册表、typeahead、子菜单树。

> [!INSIGHT]预设（preset）是行为包，不是样式包
> `createPopup({ preset: "menu" })` 中的 preset（menu、select、combobox、popover、dialog、tooltip、hoverCard）打包的是"WAI-ARIA 模式需要的行为整包"：Tab 模式、失焦行为、外部按压时机、遮罩、触发器是否保持可用、打开时的焦点落点、失焦处理、关闭 watcher、是否阻断页面。其余各项可逐项覆盖。新造一种浮层，正确扩展点是新加一个 preset，而不是加一堆 option。

---

## 五、测试体系：@ui-sdk/core/testing 与 384 个规格

行为正确不能靠自觉。UI SDK 有两套互补的网：包内测试 helper 与 Playwright 全矩阵。

### 1. testing 入口：几行代码验模式

`@ui-sdk/core/testing` 导出的 `mount` 可不经框架、直接从 markup 挂起组件，`checkPattern(root, "tabs")` 则按 WAI-ARIA APG 模式逐项检查：roles、必填状态、名称与 id 引用、单 tab stop，然后从获得焦点的元素开始真实按下方向键、Home、End、typeahead、Escape、Enter、Space，每按键后焦点不得落到 body 或 inert、aria-hidden 内容。全部问题收集后一次性抛出，每条带元素与规则。它甚至比 APG 更严三处：listbox、tabs 与 toolbar 中 Home 与 End 被视为必需；模态 dialog 需要 `aria-modal="true"`；tablist 必须有名字。

配套的还有 `checkServer`（服务端渲染属性一致性）、`checkDirection`（RTL 键位）、`partAttrs`、`partState`、`partPresent` 等部位读取口。这套 helper 是自制组件的强制关口：自定义 primitive 写完，先用 `checkPattern` 验自己的 APG 模式，再谈样式。

### 2. Playwright 矩阵：五个维度乘以六个框架

`tests/` 下 384 个规格文件按命名分维度（同一组件一份行为规格，外加多个后缀规格）：

| 规格后缀 | 验证什么 | 规模（克隆快照） |
| :--- | :--- | :--- |
| 基础规格 `.spec.ts` | 键盘、鼠标、焦点、开关等行为 | 与其余维度合计 384 文件 |
| `.a11y.spec.ts` | roles、名称、状态、引用 | 约 42 份 |
| `.sr.spec.ts` | 虚拟屏幕阅读器下的可达性与读序 | 约 83 份 |
| `.rtl.spec.ts` | 右到左布局与键位镜像 | 约 37 份 |
| `.ssr.spec.ts` | 服务端 HTML 与水合一致性 | React 与 Vue SSR 工程 |
| `.render.spec.ts` | render 替换元素与自定义标记 | 约 27 份 |
| `.enhancements.spec.ts` | 渐进增强与无 JS 表现 | 约 32 份 |
| `.kitchen-sink.spec.ts` | 全矩阵组合场景 | 约 32 份 |
| `.counts.spec.ts` | 渲染计数门禁（高亮移动不应重渲染全表） | 约 18 份 |

运行方式是每个测试乘以每个项目（project）：react、vue、web、solid、svelte、angular 的 Chromium 工程，加上 data（数据 API 变体）、SSR、portal（容器注入变体）、sheet（呈现变体）各子工程，以及 WebKit 与 Firefox 只跑 web 入口——因为行为活在 core 里、引擎差异才是变量，框架差异在 Chromium 层已覆盖。`specsThatSkip` 逻辑会读取每个规格里 `open("<fixture>")` 调用的夹具名，自动跳过该框架没有对应夹具的组合，使新增规格不产生空跑。

夹具在 `apps/playground/src/fixtures/` 下 161 个目录，每组件每框架一份手工写的组合用法。这里有一句官方纪律值得抄进自己团队的规范：**修复缺陷必须带一个不修复就会失败的测试**（"a fix with the test that fails without it"）。

### 3. 规格之外的三道门

- **体积门**：`size-budget.json` 按入口定价（含懒加载部分），`pnpm size` 校验。
- **受影响测试筛选**：`scripts/affected-specs.mjs` 依据改动范围选规格（`pnpm test:pr`），共享代码合入后跑 `test:sweep` 全量。
- **并行槽位与端口纪律**：Playwright 与 vitest 经 `scripts/test-slot.sh` 走全机两槽位并行，服务器命令必须自带端口，避免并行会话相互顶撞。

> [!WARNING] 屏幕阅读器规格逮到过的真 bug
> pitfalls.md 留了一条极有说服力的记录：Web Components 里的包装元素（如 `ui-menu-sub`）若缺 `role="none"` 与 `display: contents`，只有"虚拟屏幕阅读器"规格能发现错误——普通的行为与视觉测试全绿。这正是 `.sr.spec.ts` 占比最高（83 份）的原因：听着不对劲，眼睛是看不出来的。

---

## 六、批评与边界

把引擎与测试夸完，必须给出对价。**第一，引擎的灵活度有门槛。** preset、data API 与 engine 参数虽多，但每个新浮层都须先回答"属于哪种 preset、Tab 落在哪种模式、焦点归还链如何试谁"。抄 Popover 的骨架是最短路径，自己裸用 `createPopup` 需要读完 popups 的行为整包。**第二，测试矩阵是成本。** 384 个规格乘以十余个 project，CI 分片跑；团队若照抄这套矩阵而不控制夹具质量，五分钟的红灯会消磨所有热情。UI SDK 能负担这笔账，是因为行为只有一份、适配器只有通用层；若你的项目有 52 个组件与六个框架，这个账算得过来，若只有两个组件，照单全收反而浪费。**第三，尺寸预算治理了体积，却治理不了概念面。** API 表面依然庞大（72 条 core exports、每组件三四十个类型导出），靠的是文档站自动生成与随包 Skill 压缩认知，而不是真正变小。

但公平地说：把行为正确性做成"引擎默认、模式可验、六框架同矩阵"的程度，在前端生态里并不多见。下一篇收官，讨论这套库对 Agent 的原生支持——snapshot、act、query 三件工具，以及官方 benchmark 如何量化"Agent 操作界面"的成本骤降，并以此落点给出从零拼一个自定义组件的实操步骤。

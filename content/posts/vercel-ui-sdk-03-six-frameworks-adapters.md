## 一、命题：同一组件，在六个框架里长成六种样子，但没有第七种样子

UI SDK 最招摇的卖点是"六框架同名同契约"。这话如果只是文档承诺，价值有限；它的真正含义是：**同一个 primitive 定义（第二篇的 `definePrimitive` 对象）经过六层互不相同的渲染机制，最终在 DOM、键盘行为、无障碍树、服务端 HTML 四个维度上逐字一致。** 本篇拆开这六层，看看"一致"是如何被结构而非纪律保证的。

先给出各框架的入口形态对照表（以 Tabs 为例）。注意：这张表里没有一个框架能绕过 core 的定义另起炉灶。

| 框架 | 包与入口 | 定义根的方式 | 改变部位元素 | 受控惯例 |
| :--- | :--- | :--- | :--- | :--- |
| React | `@ui-sdk/react/tabs` | `createParts(tabs, { root: "div", list: "div", tab: "button", panel: "div" })` | `render` prop（元素或函数） | value 加 onValueChange |
| Vue | `@ui-sdk/vue/tabs` | `createParts` 生成组件 | render 槽收 props 与 state | v-model:value 自动补 update:value |
| Svelte 5 | `@ui-sdk/svelte/tabs` | 手写 parts 加 `provideInstance` | render snippet 收 props 与 state | `$bindable` 加 getter 传递 |
| Solid 2 | `@ui-sdk/solid/tabs` | `createParts`（signals 版） | `render(props, state)` | value 加 onValueChange |
| Web Components | `@ui-sdk/web/tabs` | `createParts` 注册自定义元素 | 标签即部位，属性即 props | property 加小写 composed 事件 |
| Angular | `@ui-sdk/angular/tabs` | 指令挂到自己的元素上 | 无 render；元素子是作者的 | input 与 output 配对，`[(value)]` |

贯穿六框架的两条铁律先记住：**改一个部位的元素一律用 `render`，永远不用 `as` prop；状态一律以 `data-slot`、`data-open` 这类属性与 CSS 变量暴露，不用内联样式表达状态。** 因为 Tabs 的 tab 既可能是 `<button>` 也可能是路由库的 `<a>`，`as` 在 Vue 与 Svelte 里根本不存在对应物。

---

## 二、createParts：一行工厂调用，六种实现

每个框架适配器的面门都是同名工厂。以 React 的 tabs 薄文件（`packages/react/src/tabs.tsx`）为例，全文件只有两千多字节，主体就是：

```tsx
import { tabs } from "@ui-sdk/core/tabs"
import { createParts } from "./use-primitive"

const parts = createParts(tabs, {
  root: "div",
  list: "div",
  tab: "button",
  panel: "div",
})

const Tabs = parts.Root
const TabsList = parts.List
const TabsTab = parts.Tab
const TabsPanel = parts.Panel
```

这份薄文件之所以可以这么薄，是因为真正的渲染引擎在适配器通用文件里：React 是 `use-primitive.tsx`，单文件五万六千字节；Vue 与 Svelte 是 `create-parts.ts` 加 `use-primitive`；Web 是 `define-element.ts`；Angular 是 `use-primitive.ts` 的 `usePrimitive` 与 `usePart`。适配器只读 primitive 的 options 与 slots schema，不 import 任何具体组件——这条禁令由 lint 的 `renderer-imports` 检查强制（禁止直引 `@ui-sdk/core/internal/*`）。

工厂返回的每个 Part 都遵循同一契约：它把 core 给的属性、事件与绑定合并到真实元素上；render 函数收到该部位的公开 state（第二篇讲的 `slot<Props, State>`），可据此返回 `<a>`、`<button>` 或任何元素；className、style、children 也可以是 state 的函数。元素如何被替换、事件如何先行、ref 如何合并、属性名如何翻译（React 的 `tabIndex`、`htmlFor`、`defaultChecked`），全是适配器的翻译层职责。

有两个框架在这里有明确的取舍记录：**Svelte 的库内组件是手写的**（在 `packages/svelte/src/<name>/` 里逐个写），因为实测运行时 `createParts` 每入口约多 1KB 体积，库内组件不吃这个开销，工厂只留给库外用户。**Angular 干脆没有 render 与 createParts**：每个部位是一个 standalone 指令（`<button uiTabsTab>`），挂在作者自己的元素上；需要渲染数据或子元素的部位（如 Select 的 items 容器）才写成属性选择器的组件。没有 render 不是缺失，而是 Angular 模板语言里最诚实的表达。

> [!INSIGHT] 薄文件不是偷懒，是契约的证据
> 当 Tabs 在六个包里各有一份两千字节上下的薄文件、且行为全部来自 core 时，"跨框架一致"就不再是一句口号：任何行为差异只能来自适配器通用层，而适配器通用层有专门的规格锁死。这也是为什么新增组件时官方要求"抄 Menu 或 Tabs 的全套脚手架"，而不是自由发挥。

---

## 三、受控状态的六种方言：同一 schema 的多重翻译

第二篇的 options schema 在六个框架里翻译成各自的习惯写法，但语义严格同构：

- **React**：`value` 加 `onValueChange(value, details)`。注意事件 prop 必须传 `event.nativeEvent`，core 的 handler 只认 `ctx.el`。
- **Vue**：`on<Key>Change` 触发 `<key>Change` emit，未被 cancel 时再发 `update:<key>`，于是 `v-model:value` 天然成立。`"action"` 型 prop 保持函数 prop，因为返回值有语义（例如可等待）。可选布尔必须声明 `default: undefined`，否则 Vue 会把缺省值当成 false。
- **Svelte 5**：每个可绑定 prop 是 `$bindable`，根组件用 getter `get value() { return value }` 传给 `usePrimitive`，保证 bindable prop 永远是"受控"的——父组件不设值则组件不写回。
- **Solid 2**：与 React 同构但跑在 signals 上，部位在元素真正进入文档后才 bind；水合中则在 `hydrate()` 后的微任务 bind。
- **Web Components**：schema 决定形态。string、number、boolean、list 是属性且反射为 property，`value` 只是 property；回调函数变成小写事件名（如 `onCheckedChange` 发 `checkedchange`，detail 里带 value）。事件不向普通父节点冒泡，但已 composed，影子树外可达，容器用 capture 捕获内部一切。触发器默认包住你自己的 `<button>`（display: contents），原生按钮行为不丢。
- **Angular 21/22**：受控键是一对 `input()` 与 `output()`，刻意不用 `model()`，因为 plain input 加 output 就能自然得到 `[(value)]` 双向绑定，且"绑定了就是受控"。`on<Key>Change` 先以 `(before<Key>Change)` 发出带 `cancel()` 的 details，其次才发 `(<key>Change)`。带 `present` 的槽位默认保留元素但 `hidden`，星号写法（`*uiDialogContent`）则只在 present 时渲染。

细节分歧还有很多（Vue 的 ref 子先于父执行、Svelte 里 markup 写的 `onclick` 跑在根监听之后这些 pitfalls，第四篇展开），但观察者只该关心一条：这些都是各框架平台的真实脾气，UI SDK 没有假装它们不存在，而是逐个用绑定时序与事件合并策略消化掉。

---

## 四、服务端、RTL 与 Portal：三个"零成本"承诺如何实现

### 1. SSR 的关键：attrs 必须纯，popover 属性不能进 attrs

第二篇提过：slot 的 `attrs` 是纯函数、返回字符串、只依赖 state 与 props。这使得服务端 HTML 与客户端首帧逐字一致，包括 `aria-expanded`、`data-open` 等状态属性，从而不存在水合不一致。表单控件更进一步：React、Vue、Solid、Svelte 适配器渲染一个视觉隐藏的原生 input 放进服务端 HTML，表单在水合前就能提交；Web Components 则用 formAssociated 自定义元素与 ElementInternals，不放影子 input。

弹出层有一条隐蔽但致命的规则：**`popover` 属性绝不能进 attrs**，而是在 `bind` 里以 `popover="manual"` 设置。原因实证写在 pitfalls 里：若 attrs 写了 popover，浏览器会在水合前把内容藏起来。manual 模式下由 popup 引擎在 bind 时才 `showPopover()`，服务端标为 open 的内容在水合前可见，StrictMode 下的重复 attach 与 detach 也不会先把焦点弹回触发器。

### 2. RTL 不需要 Provider，方向从页面读

`isRTL` 直接读页面方向，roving focus 的左右键、slider 的增减方向、图标的镜像全部内部消化。Tabs 的方向键在 RTL 下自动交换左右。用户不需要包一层 `DirProvider`，组件树里也看不到任何方向上下文。

### 3. Portal 是可选项，不是地基

弹出层可以留在原地（不传送时靠原生 top layer 的 `showPopover` 实现层叠），也可以扔进 `container` 指定的容器，或者 Svelte 的 `portalTo(container)`。这意味着被 `overflow: hidden` 裁掉的菜单、被 transform 困住的弹层，仍然有门可走；而绝大多数场景连 portal 都不必碰，嵌套弹出（子菜单、菜单里开 Dialog）靠 dismissal layer 的父子层查找工作，与是否传送无关。Sheet 变体则在小触屏上自动接管呈现，第四篇讲 popup 引擎时细说。

> [!NOTE] 状态的四种出口，适配器只翻译、不发明
> 呈现状态只有四家出口：data-slot 命名部位，data-open／data-checked 等状态属性（用 `openAttrs`、`checkedAttrs` 生成，禁用 `data-state`），每组件文档列出的 CSS 变量（如 Tabs 指示器的 `--active-tab-*`），以及可选的 `@ui-sdk/core/layer.css` 与 `web.css` 样式层。适配器的活是把 core 的属性写到对的元素上，自己永不发明新状态名。

---

## 五、体积与入口的另一面：为什么 React 没有根入口

六框架一致性还有经济学的另一面。React 包没有 `.` 导出，全部子路径入口（如 `@ui-sdk/react/dialog`、`@ui-sdk/react/primitive`）。`primitive` 入口与 `render-element.ts` 是仅有的两个可被 Server Component 用的"服务端模块"，其余模块默认带 `"use client"`，由构建脚本生成并被 `scripts/build/server-modules.mjs` 检查。

core 的根入口则是另一回事：它给造组件的人用（`definePrimitive` 与全部积木）。这条分界回答了新手最常问的那句"为什么 `import { Tabs } from '@ui-sdk/react'` 报错"：根入口不存在，是为了让打包器不可能一不小心把 52 个组件全拉进来。

体积预算（`size-budget.json`）按入口定价并随懒加载拆分，例如 autocomplete 43462 字节加 13891 字节懒加载（sheet 部分）。每文件多几百字节都可能触发红灯。这也是适配器通用文件动辄五万字节的另一面：贵的翻译层只买一次，52 个薄组件文件平均摊薄。

---

## 六、六框架各自的坑位摘要

pitfalls.md 是这个仓库最值得逐字读的文档之一，因为它把跨框架真实翻车点全量留档。摘其与组件作者最相关的几条：

- **React**：`usePrimitive` 的值终生稳定，context 永不重渲染消费者；部位经 `usePart` 只为读过的属性与状态重渲染。若 lazy 数组不稳定，部位会每次变更全量重渲染。
- **Vue**：refs 先子后父执行，应用挂到页面外的容器时 bind 不能假设连通性，需等 `isConnected`；组件 ref 给的是实例，`slot()` 用缓存的 wrapper 解包 `$el`，每渲染新建 wrapper 会让 Vue 反复 detach 与 attach。
- **Svelte**：在 markup 中写的 `onclick` 从整个应用根监听分发，跑在元素监听之后，`render` snippet 元素上的 handler 无法取消内置 handler——handler 应写在组件上而非 snippet 元素上。
- **Web Components**：自定义元素会给无 value 元素自动补 id，单例槽位应以无键查询；`hidden` 的归属权在谁控制可见性谁写，未被内核写过的属性永不删除；包装元素如 `ui-menu-sub` 需要 `role="none"` 加 `display: contents`，否则只有虚拟屏幕阅读器规格能发现问题。
- **Solid 与 Svelte**：组合式 Select 在读到子元素前，服务端 HTML 只能显示 value 的 key，挂载后才纠正。

这张坑位表本身就是本系列的论点之一：跨框架不是写六遍相同的代码，而是理解六种平台的最终一致性是六种不同的失败模式，再用同一套规格分别把它们锁住。

下一篇进入共享引擎与测试矩阵，看"行为只有一份"在工程上被守到什么程度：一个 listbox 引擎如何同时供养 Select、Combobox、Autocomplete、Command 与 Trigger Menu 五个组件，384 个规格文件又如何覆盖行为、无障碍、屏幕阅读器、RTL 与 SSR 五个维度。

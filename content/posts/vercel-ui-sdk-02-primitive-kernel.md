## 一、一个组件的全部定义，只是一个普通对象

UI SDK 的核心创意浓缩在一个函数上：`definePrimitive`，位于 `packages/core/src/foundation/kernel/primitive.ts`。它的输入是一个普通对象，输出是一个可在六个框架中渲染的组件定义。整个对象只有几个固定字段：

| 字段 | 作用 | 必填性 |
| :--- | :--- | :--- |
| `name` | 组件名，同时前缀所有 data-slot，如 tabs 的 tab 槽得到 `data-slot="tabs-tab"` | 必填，kebab-case |
| `options` | 每个 option 的类型标记，如 boolean、callback、string | 有 options 时必填 |
| `state` | 初始状态工厂，吃第一份 options | 必填 |
| `sync` | 受控映射：options 变了如何写回 state | 可选 |
| `live` | 高频变化且不影响渲染的状态键名单 | 可选 |
| `controlled` | 哪些键参与受控警告名单，默认 open、value、checked | 可选 |
| `commits` | 分步变化、最后一次提交的状态键 | 可选，实验性 |
| `asleep` | 实例是否先睡着，事件或读 api 时才醒 | 可选，实验性 |
| `api` | 组件对外的方法表，slots 与 controller 都调它 | 必填 |
| `slots` | 各部位定义，由 slot 工厂产出 | 必填 |
| `agent` | 给 Agent 桥的动作白名单与元信息 | 可选，实验性 |

这张表的设计品味在于：**它是一个普通对象，而不是类，也不是 extends 继承树。** 没有生命周期钩子要在六个框架里对齐，没有模板字符串，没有 JSX。对象字面量可以直接被 esbuild 做静态分析、按需摇树（tree-shaking），这正是为什么 architecture.md 强调 options 与 props 的 schema 必须是纯对象字面量、禁止 spread——打包器要靠它判断哪些 primitive 根本没被用到。

内核文件本身六百多行，但它刻意"不认识"任何组件：primitive.ts import 的全部是 kernel 内部件（store、part、controller、derive、details）。组件行为全部在自己的文件夹里通过填这个对象实现。

---

## 二、options schema：让适配器能分辨"这是选项还是元素属性"

第一次看 `definePrimitive` 的例子时最容易困惑的是 `options` 那几行类型标记：

```ts
options: {
  open: "boolean",
  defaultOpen: "boolean",
  onOpenChange: "callback",
}
```

为什么要在运行时再声明一遍类型？因为 TypeScript 类型在运行时不存在，而适配器必须在运行时知道：用户传进根组件的 props 里，哪些是组件 option（open、defaultValue、onValueChange），哪些是要透传给真实 DOM 元素的属性（class、id、style）。React 里靠猜会猜错——例如 `value` 到底是喂给组件状态，还是写到 div 的 value 属性上？schema 就是唯一事实来源。

schema 的取值是受控词汇表：`string`、`number`、`boolean`、`list`、`value`、`callback`、`action`、`id`，以及列表项专用的 `key`。每个框架的适配器读同一份 schema 做不同的事：Vue 把 callback 变成 emit 并自动补 `update:<key>` 以支持 `v-model:value`；Web Components 把 string、number、boolean、list 变成属性，callback 变成小写命名的 composed 事件，`value` 只做 property；Angular 把受控键变成 input 与 output 配对。一份 schema，六种方言，这是"一个形状处处如此"落地的关键机关。

> [!INSIGHT] schema 同时是文档、校验与摇树的依据
> 官网的属性表直接从导出的类型与 JSDoc 生成，data 属性表从 `attrs()` 的采样与 `setAttribute` 的grep 生成，CSS 变量表从 `setProperty("--…")` 的 grep 生成。也就是说：你写的代码长什么样，文档就长什么样；写不进 grep 的隐含行为，等于没写进文档。

---

## 三、state、sync 与 live：受控状态的三种时间尺度

定义状态时最常见的是三元组：`value`、`defaultValue`、`onValueChange`。`state` 工厂读 `defaultValue` 初始化；`sync` 在每次 options 变化时把受控的 `value` 写回 state；`api` 内部的变更请求走 `createChange`：若受控则只发回调不写 state，回调里可以 `details.cancel()` 否决，事件里带着 reason 与 source 从何而来。

这里有几个细节直接决定了这套内核与"手写 useState 组件"的差距：

**第一，开发期受控警告是一等公民。** `definePrimitive` 在开发构建里检查三类错误：一份状态同时给了 `value` 与 `defaultValue`；受控键从有值切换成 undefined（或反过来）；表单控件的 value 与 defaultValue 配对缺失。警告带组件名与实例 id，并可由 `__UI_SDK_STRICT__` 提升为测试失败。生产构建通过 `#dev` 条件 import 把这些检查整段摇掉，连函数参数都不保留。

**第二，`live` 状态不触发渲染。** 像 listbox 高亮项这种每帧都在变、却不改变任何标记结构的状态，声明为 live 后只写 DOM 属性、不让框架重渲染。架构上对应 slot 的 `live()` 声明：`live((state) => ({ "data-highlighted": … }))`。移动高亮从"重渲染整个列表"变成"改一个属性"，这是列表类组件性能的命门。

**第三，`commits` 把连续变化压成一次通知。** 拖动滑块的 value 在拖动中实时变，但 `observe` 与回调只在松手提交时报一次，带上变化前的值。slider、resizable、number-input 都靠它把"过程值"与"提交值"分开。

```ts
// 内核示例(节选自 architecture.md 的官方示例形态)
state: (options) => ({
  open: options.defaultOpen ?? false,
  highlighted: null,
}),
live: ["highlighted"],
sync: (options) => (options.open === undefined ? {} : { open: options.open }),
```

> [!NOTE] asleep：为"闭着的 Tooltip"设计的懒实例
> 像 Tooltip 这类默认关闭、只有被 hover 或聚焦才需要工作的组件，可以用 `asleep` 让实例先睡着：parts 照常渲染并响应首个事件，但 api 与 bind 延迟到第一次真正的交互或读取才启动。页面上挂一百个 Tooltip，初始成本接近于一百个空壳。这是组件库很少做、但大规模页面很需要的优化。

---

## 四、slots：部位是声明，不是标记

第二篇最该看懂的部分是 slots。每个 slot 是一份纯声明，描述"这个部位在什么条件下存在、是什么角色、带什么属性、响应什么事件、绑定的副作用是什么"。官方 architecture.md 给的 menu item 示例几乎把所有字段都演示了一遍：

```ts
item: slot<{ value: string; disabled?: boolean }>({
  props: { value: "string", disabled: "boolean" },
  present: (state) => state.open,
  role: "menuitem",
  focus: "roving",
  press: ({ api }, event) => api.toggle(event),
  attrs: (state, { key, props }) => ({
    "aria-disabled": props.disabled ? "true" : undefined,
  }),
  state: (state, { key, props }) => ({
    highlighted: state.highlighted === key,
    disabled: !!props.disabled,
  }),
  on: { keydown: (event, { el, api }) => {} },
  bind: (el, part) => () => {},
})
```

逐个字段拆解它的设计意图：

**`attrs` 是纯函数且只许 HTML 字符串。** 返回值只能是字符串，布尔属性写空字符串。纯粹意味着服务端可算、测试可采样、可在水合前正确输出。框架差异（如 React 要把 `tabindex` 写成 `tabIndex`、`class` 写成 `className`）由适配器翻译，core 永远说 DOM 的方言。

**`role`、`focus`、`press`、`keys` 是角色契约而非属性。** role 声明在 slot 上而不是 attrs 里，TypeScript 会据此要求你补齐该角色必需的东西：需要焦点的角色必须给 `focus`，可激活的必须给 `press`，键盘移动的必须给 `keys` 加 `on.keydown`，实在不满足则用 `{ none: "原因" }` 明说由别的元素负责。类型系统把 WAI-ARIA 模式的硬性要求变成了编译期错误，这是全仓最聪明的一处设计。

**`state` 是这个部位对外公开的渲染状态。** `slot<Props, State>` 的第二参数类型决定了 render 函数与状态 className 函数能读到什么。Tabs 的 tab 槽对外只有 `selected` 与 `disabled` 两个布尔，而不是把整个内部 state 倒给你——读不到的东西就不触发重渲染，契约与性能在此合一。官方原话是"永远不要让 parts 急切地读 live 状态"，否则高亮一动、整列陪跑。

**`on` 与 `bind` 分管事件与副作用。** `on` 声明 DOM 事件，用户在 props 上写的 handler 先跑，可 `preventDefault()` 跳过内核 handler；`bind(el, part)` 在元素进入页面后执行部长占用（如监听 ResizeObserver、注册焦点恢复），返回清理函数。`bind` 还能通过 `onProps` 听到每次新渲染的 props，做"prop 还在才工作"的订阅。

**元素身份是 `props.id ?? props.value`。** 列表项按 value 建键，单例槽位按槽名取元素，用户自己写的 id 永远优先且会被所有引用（`aria-controls`、`aria-labelledby`、`for`）跟随。这一条消灭了一整类"服务端 id 与客户端对不上"的老 bug。

---

## 五、api 与 reason：每个变化都要交代来龙去脉

`api` 是唯一改状态的门。它返回的方法表同时服务三类调用者：slots 内部（`press` 调 `api.toggle`）、外部 controller、以及 Agent 桥。关键设计是 **reason 词表**。

每一次 `on<Key>Change` 回调都带 `details`，其中 `reason` 来自该组件专属的联合类型，且必须是全局 `ReasonVocabulary` 的子集。以真实组件 tabs 为例（`packages/core/src/components/tabs/tabs.ts`），其 `TabsValueChangeReason` 只有五个取值：

```ts
type TabsValueChangeReason =
  | "item-press"       // 点击了某个 tab
  | "list-navigation"  // 方向键移动
  | "find-in-page"     // 浏览器页内查找命中隐藏面板
  | "item-removed"     // 选中项被卸载
  | "imperative"       // controller 或 api 调用
```

为什么要为每次变化记 reason？因为真实应用里"值变了"从来不够用：埋点要知道是用户点的还是代码设的，无障碍测试要区分键盘触发与程序触发，产品分析要数"自动选中"占比。Radix 系组件把这些信息埋在实现里，UI SDK 把它升格为公共契约——新 reason 必须先登记进全局词表、写 JSDoc、补事件类型，官网的 Reason 表随即自动收录。

与 reason 并列的还有 `source`（mouse、keyboard、touch、agent 等输入来源）与 `cancel()`。`createChange` 的语义是：受控时只发回调不落状态；被 cancel 时连回调的后续 `update:` 都不发。表单重置、Agent 驱动、键盘拦截，全都走在这一条窄门里。

**Controller 是 api 的"远程开关"。** `createTabsController()` 返回一个只有方法的对象、由 Symbol 挂钩到实例上，传给任意位置的 `controller` option 即可从组件外驱动它。挂接时机很讲究：只在框架真正 keep 住实例时才挂（React 在 commit 之后、Vue 在 mount 之后），React StrictMode 下被丢弃的那次渲染不会抢走控制器。快捷键、URL 路由、页面其他角落的链接选中某个 tab，靠的都是它。

---

## 六、Feature：可选行为的拼装方式

内核还留了一类扩展点叫 Feature。像 Tabs 的指示器滑块（tab indicator）与 tab 内图标并非每个用法都要，它们以 feature 形式存在：组件根调用 `instance.use(tabsIndicator)` 后，内核把 feature 的 slots 合并进实例、必要时唤醒 asleep 实例。这一机制让"核心小而全、扩展按需挂"的分层成立：基础 tabs 不为装饰付费，用指示器的实例才付。

这正好呼应第一节的积木思想：`createRovingFocus`、`createSelection`、`createFocusRecovery`、`createTypeahead` 都是公开积木，用户自定义组件与官方组件共用同一批零件。第五篇的实战会实际拼一遍。

---

## 七、生命周期：一套 keep/destroy，六种框架对齐

多框架适配真正的难点不在渲染，而在生命周期对齐。UI SDK 的答案是把实例的"被持有（kept）"与"被销毁（destroyed）"抽象成 kernel 的 keep.ts：

- 浏览器里实例创建即 kept；服务端永远不 kept，所以服务端渲染不会泄漏跨请求状态。
- React 在 commit 后 keep，在 `<Activity>` 隐藏时 release 但保留状态，passive effect 清理（且为 StrictMode 延后一个微任务）时 destroy。
- Vue 在 mount 后 keep，`onScopeDispose` 时 destroy。
- Web Components 用 `whenGone` 判断元素离开页面。
- destroy 是终局：撤销 controller（除非已有新实例接管）、停掉对外工作、只跑一遍 `onDestroy` 回调。

为什么值得单独讲？因为市面上大多数"跨框架组件库"的翻车点——双击事件触发两次、StrictMode 下弹层关不掉、卸载后监听器残留——本质都是生命周期没对齐。UI SDK 把这一层做进内核并用测试矩阵锁死（第四篇会展开），适配器只需诚实上报"何时 keep、何时 destroy"。

---

## 八、小结：内核的三条品味

读完 kernel 与 tabs 之后，这个项目的方法论可以归纳为三条品味。**其一，用纯数据定义行为**：options schema、slots 声明、reason 词表全部是可检查的普通对象，类型系统与文档生成器都在消费同一份数据。**其二，把"谁改了、为什么改"变成一等公民**：reason、source、cancel、commits、committed once 的 observe，共同构成了一套变化的可审计账本。**其三，让性能成为声明而非优化玄学**：live 不渲染、asleep 懒启、按读追踪重渲染、子路径摇树，全部写在定义里而不是藏在实现里。

下一篇进入六个框架适配器，看同一份定义如何穿过 React 的 ref 体系、Vue 的 emit 规则、Svelte 的 `$bindable`、Angular 的定向指令，最终仍然"一个形状"。

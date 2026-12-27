## 一、为什么这套库要专门为 Agent 设一层

截至 2026 年，Agent 生成界面的瓶颈已经不在"会不会写"，而在两端：前端，Agent 每次从零重写焦点、键盘与 ARIA 还错得很细；后端，Agent 操作已有页面只能靠截图、读无障碍树、点击、打字的浏览器循环，慢且贵。UI SDK 两端都下注：行为积木解决生成质量问题（第二至四篇），Agent 桥解决操作效率问题（本篇前半）；收尾则用官方 benchmark 量化后者的收益，最后落到"用积木从零写一个组件"的实操步骤。

仓库还有一个细节透露雄心：`.agents/skills/` 下有四个仓库内部 Skill——`ui-sdk-write-code`（怎么写这个仓库的代码）、`ui-sdk-write-docs`、`ui-sdk-unslop`（给 diff 去 AI 味）、`ui-sdk-expert-review`（合并前专家评审）；六个框架各有一位"专家子 Agent"（react、vue、svelte、solid、web、angular，位于 `.agents/experts/<framework>/`）；而对外发布的 Skill `@ui-sdk/core` 包内附带，叫 `ui-sdk`，通过 `npx skills add vercel-labs/ui` 安装。**这个库把自己当作 Agent 的原生教材来维护**，不是附赠品。

---

## 二、Agent 桥：snapshot、act、query

`@ui-sdk/core/agent`（实现位于 `packages/core/src/page/agent/agent.ts`，单文件十六万字节量级）提供一个页面级的桥。它的实现要点在文件头注释里交代得很清楚：每个活着的组件通过内核的 watchers 注册进同一个 registry（与 `observe` 共享），Agent 通过组件自身的 api 读写，而不是模拟键盘与指针；Agent 做的每一处改变都以 source `"agent"` 标记上报，并由 app 写入元素的 marks 决定哪些动作必须先经人确认。

桥对外只有三件工具（另加注册到浏览器的 WebMCP 工具的 `registerTools`）：

| 工具 | 做什么 | 关键约束 |
| :--- | :--- | :--- |
| `snapshot()` | 列出页面上当前可见组件：ref、种类、label、行文本、值或状态、有限条目、内部按钮、可调用动作 | 闭着的 tabs 与 sections 只以 closed 条目出现；超长列表只报总数 |
| `act({ steps })` | 按序执行步骤：每步指定 ref 与 action 及参数 | 动作名来自组件 api；expect 步只断言不断言值之外不发请求 |
| `query({ text, within, kind, closed, from })` | 按文本、所在的列表、种类找组件与列表条目 | 可下钻进 closed 的 tabs 与 sections（`closed: true`）；`from` 分页翻长列表 |

典型步骤长这样（取自官方 agent-ready 参考）：

```ts
agent.act({
  steps: [
    { ref: "Display name", action: "setValue", args: ["Acme"] },
    { ref: "Jane Doe", action: "press", args: ["Delete"] },
    { ref: "dialog", action: "press", args: ["Delete"] },
    { ref: "Save", action: "press" },
  ],
})
```

接入方式集中在一行：从所用框架包导入 `createAgent`（如 `@ui-sdk/react/agent`），在客户端模块中创建一次，并用 `allow` 回调做自己的确认 UI；服务端若要把工具路由给模型，`agentTools` 导出了三件工具的 name、description 与 JSON Schema，浏览器侧可用 `registerTools(agent, { allow })` 注册进 WebMCP 的 `document.modelContext`，没有该 API 的浏览器里静默无事。

三件工具里的安全与审计细节值得单独展开：

**命名是一等公民。** 桥上的 `label` 等于可访问名称（FieldLabel、组件的 label 部位或者 `aria-label`），步骤按 label 找组件。于是"每个控件都要有名字"从无障碍建议升级为 Agent 可达性硬要求：重名控件靠 ref、行文本或 section 消歧；密码、卡号、一次性验证码的值默认以 `[redacted]` 出现；`data-agent-confirm` 标记的元素必须先经人同意（删除、付款、发送等），`data-agent-secret` 标记的值只许填不许读，`data-agent-hidden` 整段对 Agent 隐形。

**状态流必须走回调。** Agent 调用的是 api 方法而非键盘与指针 handler，因此在 `onKeyDown` 或 `onClick` 里写业务逻辑会完全看不见 Agent 的改动；正确姿势是统一从 `on<Key>Change` 收值，在其中以 `details.source === "agent"` 区分来源，并用 `details.cancel()` 拒绝不想要的改变。`observe`（`@ui-sdk/core/observe`）则可给整页的变化做审计流水：每个改变带组件名、reason、source 与变化前的值，拖动类分步变化在提交时只报一次。

**自定义 primitive 必须声明 agent 元信息。** `definePrimitive` 的 `agent` 键列出允许 Agent 调的动作（如 `["rate"]`）；另可声明 `closed: true`（值必属其条目，叫错名字直接拒绝并回真实条目）、`items`、 `reveals`（打开后才能看到别的组件）、`shown`（特定状态才可见）、`secret`（值永不回读）。未声明的 primitive，桥按方法命名约定猜动作（setValue、open、toggle、select、clear 一类）。这条约定让"你随手拼的新组件"天然预留了被 Agent 操作的接口。

> [!INSIGHT] 无障碍做对了，Agent 桥才成立
> Agent 桥的 label、row、text、section 全部取自可访问名称与部位结构。换言之，"给每个控件起名、给纯图标按钮写 aria-label、不要用 div 冒充 listbox"这些无障碍纪律，在 UI SDK 里同时是 Agent 可操作性的前提。无障碍与 Agent 可达性在此收敛为同一份工程清单。

---

## 三、官方 benchmark：2 次调用对 17 次

仓库 `benchmarks/agent/` 给出可复现的对照实验：同一个项目设置页，分别用 Base UI、Ark UI、Reka UI、Bits UI（浏览器工具）与 ui-sdk（浏览器工具、Agent 工具）重写，Sonnet 经 Claude Code 三轮中位数、2026 年 11 月 24 日跑完，五方结果全部正确：

| 组合 | 工具调用 | 读取文本 | 耗时 | Token | 成本 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| React + Base UI | 17 | 41.0k | 56 秒 | 291.1k | 0.138 美元 |
| React + Ark UI | 19 | 39.8k | 58 秒 | 330.3k | 0.143 美元 |
| React + ui-sdk（浏览器） | 17 | 41.3k | 59 秒 | 293.8k | 0.140 美元 |
| React + ui-sdk（Agent 桥） | 2 | 2.3k | 13 秒 | 21.8k | 0.021 美元 |
| Vue + Reka UI | 17 | 34.3k | 54 秒 | 247.7k | 0.117 美元 |
| Vue + ui-sdk（浏览器） | 17 | 41.3k | 54 秒 | 293.6k | 0.140 美元 |
| Vue + ui-sdk（Agent 桥） | 2 | 2.3k | 13 秒 | 21.8k | 0.021 美元 |
| Svelte + Bits UI | 17 | 36.2k | 53 秒 | 258.5k | 0.122 美元 |
| Svelte + ui-sdk（浏览器） | 17 | 41.3k | 49 秒 | 293.6k | 0.139 美元 |
| Svelte + ui-sdk（Agent 桥） | 2 | 2.5k | 13 秒 | 22.0k | 0.022 美元 |

数据解读需要克制：**只换组件库不换工具，什么也没变**——ui-sdk 加浏览器工具与 Base UI、Ark UI、Reka、Bits 的调用数、文本量、耗时全在同量级。省钱的是桥：调用数从 17 降到 2，读取文本从四万字符降到两千出头，总 token 从约二十九万降到两万出头，成本约降至七分之一。这个结论恰恰验证了全库的设计假设：**组件行为的价值在质量（对、稳），Agent 桥的价值在效率（结构化状态免去截图与试错点击）。** 两者不可互相冒充。

> [!NOTE] 实验的边界条件
> 这是单一设置页、单一模型、三次中位数的厂商自测，页面结构与任务预先给定。2 次调用的前提是页面控件命名规范、snapshot 条目有限、confirm 标记完备；真实应用若控件无名或列表藏在深层 closed 区域，Agent 仍需 query 下钻，收益会打折。它证明的是机制存在且量级可观，不应把 13 倍当成所有场景的承诺。

---

## 四、实战：从零拼一个组件的工单

官方 Skill 的 create-component 参考给出了完整工单，把前四篇的结论收束成一张清单。流程分三段：

### 第一段：先写规格，再写代码

1. **选 WAI-ARIA 模式**：查 Authoring Practices，写下 roles、states、keys。明确 focal point 四问：打开时焦点落在哪、Tab 进入时如何、选中是否跟随焦点（radio 跟随、多选 listbox 不跟随）、Escape 归谁管、焦点部位被卸载时焦点去哪（用 `createFocusRecovery`）。
2. **在 slots 上声明角色**：role 写在 slot 上而非 attrs 里，让 TypeScript 强制补齐 focus、press、keys。停用但可能握有焦点的按钮用 `aria-disabled` 而不是 `disabled`（后者会把焦点踢回页面）。
3. **判断复用还是新造**：先查已发布条目表，能用现成组件拼的绝不重造；积木优先从 `@ui-sdk/core` 根入口取（`createRovingFocus`、`createSelection`、`createFocusRecovery`、typeahead、`isRTL` 等）。

### 第二段：拼 definePrimitive

README 的 SearchField 是最小完整示例，把它拆开就是全库的拼法：

```ts
import { createFocusRecovery, definePrimitive } from "@ui-sdk/core"

const searchField = definePrimitive({
  name: "search-field",
  state: () => ({ value: "" }),
  api: (context) => ({
    set: (value: string) => context.store.set({ value }),
    recovery: createFocusRecovery({
      fallback: () => context.element("input"),
    }),
  }),
  slots: (slot) => ({
    input: slot({
      attrs: (state) => ({ value: state.value }),
      on: {
        input: (event, { api }) =>
          api.set((event.target as HTMLInputElement).value),
      },
    }),
    clear: slot({
      present: (state) => state.value !== "",
      attrs: () => ({ type: "button" }),
      press: ({ api }) => api.set(""),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
  }),
})
```

读法：`state` 只有一个 value；`clear` 按钮仅在值非空时 present；按下清除时焦点按 `createFocusRecovery` 回到 input（因为元素正要消失，浏览器默认会把焦点踢到 body，这是无数自制组件漏掉的细节）；`agent` 键未写则按命名约定暴露 `set`。在六个框架里，根与部位的建法照第三篇的表——React 三行 `createParts`，Web Components 注册六个自定义元素标签，Angular 为每部位写指令。

### 第三段：验、无障碍、Agent 三道关

1. **模式验证**：用 `@ui-sdk/core/testing` 的 `mount` 加 `checkPattern`（第四篇），并跑 `checkDirection` 与 `checkServer`；自定义底部件优先补一份框架内的行为规格。
2. **命名与样式**：每个控件给 label 部位或 `aria-label`；样式只对 `data-slot` 与状态属性、CSS 变量下手；全局样式最顶端 import `@ui-sdk/core/layer.css`（若用 Tailwind，须在 tailwind import 之上）；文本对比度 4.5:1、控件边缘与焦点环 3:1，须在真浏览器验，jsdom 看不见颜色。
3. **Agent 就绪**：声明 `agent` 键；页面创建一次 `createAgent({ allow })`；写一条 jsdom 的 Agent 规格（渲染、snapshot 找得到控件、act 改值、断言状态更新并经回调回来）作为每页面的验收。最后跑所改组件的规格与 `checkPattern`，回到第二篇的 reason 表，把新变化的 reason 登记入词表。

> [!WARNING] 不要手写 role
> Skill 参考中有一句近乎训斥的话：项目装了 `@ui-sdk/*` 之后，自己手写任何 `role=` 属性（尤其是 listbox、menu、dialog、tablist、separator、switch、slider、radiogroup、toolbar、tree）几乎必定是 bug——这类形态一定已有对应组件或引擎可拼。手搓 role 等于放弃焦点、键盘、SSR、RTL 与 Agent 四项现成保证，重新走一遍三万行代码踩平的路。

---

## 五、结语：这套库真正卖的是什么

五篇读完，可以给 UI SDK 下一个克制的定义：**它是一套为 AI 时代重新布线的 UI 行为层——core 负责正确，适配器负责方言，testing 负责验模式，agent 桥负责让机器直接操作。** 它没有试图取代设计系统（你仍要自己画样式），也没有打算把每个组件都做到开箱即用（Beta 与概念面摆在那里）。

它真正的参照系是：当下一个界面不是"再做一个输入框"而是"为这个任务现场拼一个选择器"时，行为层已经备齐答案；当操作界面的主角从人换成 Agent 时，界面天然长出可寻址、可调用、可拒绝的结构化接口。前者是本系列第一篇那句"layer underneath one"的兑现，后者是这项实验最超前的一笔。

尝试它时的建议顺序：先在现有 React 或 Vue 项目里用两三处官方组件（Tabs、Select、Dialog）验证契约手感，再读 `node_modules/@ui-sdk/<framework>/docs/llms.txt` 与对应组件页（随包文档与版本同步），最后才考虑用积木拼自定义组件并为它建 Agent 验收规格。Beta 阶段请锁精确版本，并关注 changeset 对行为默认值的调整。

源码入口：`https://github.com/vercel-labs/ui`；文档：`https://ui-sdk.dev/docs`；本系列基于 2026 年 12 月克隆的 HEAD `b9e0f50` 与 `0.1.0-beta.26` 版本撰写，后续 Beta 若调整 API，请以版本内文档为准。

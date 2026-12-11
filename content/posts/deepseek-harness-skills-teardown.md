## 一、先给结论：DeepSeek Harness 的 Skill 不是文档，而是“可加载的工程协议”

DeepSeek Harness（`dsh`）是一个基于 **everything-is-a-plugin** 与 Cordis 架构的开源 Agent Harness。它的仓库根部躺着一个很容易被忽略、却比大多数“Agent 框架”更值得研究的目录：

```text
.agents/skills/
├── agent-experience/                 # 6 行，纯路由桩
├── dsh-code-review/                  # PR 语义评审入口
├── dsh-prose-standard/               # 文风与契约写作规范
├── dsh-doc-writing/                  # 132 行正文 + 13 个模板/参考
├── dsh-trim-cot-leakage/             # 清理“思维链泄漏”的审计协议
├── dsh-ci-test-reliability/          # CI 并发与 flaky test 治理
├── dsh-merging-stacked-prs/          # 官方 GitHub Stack 合并流程
├── record-browser-gif/               # 录制、编码、验证并附加 GUI 证据
└── ...                               # 共 22 个 Skill
```

如果只看文件名，你会以为这是一堆“团队规范 Markdown”。真正拆开之后会发现，它们的设计目标完全不同：**每个 Skill 都在回答三个问题——什么时候该想起我、加载后按什么顺序做判断、做完之后用什么证据证明自己没有胡来。**

先看总账：

| 指标 | 数值 |
| :--- | :--- |
| Skill 数量 | **22** |
| 文件总数 | **50**（22 份 `SKILL.md` + 27 个资源文件 + 1 个 `.gitignore`） |
| 正文规模 | **1,950 行** |
| 按需参考 | **1,726 行**（`references/` + `templates/`） |
| 可执行脚本 | **1,110 行**（Python） |
| 技能之间的互链 | **44 条** |
| 指向仓库事实源的链接 | **104 条** |
| `description` 长度 | **133–584 字符**，中位 **328** |
| 带额外资源的 Skill | **9 / 22** |
| 最短 / 最长正文 | **6 行 / 250 行** |

这组数字揭穿了一个常见误解：**Skill 并不是“写得越全越好”的知识库。** 22 个 Skill 里有 13 个只有一份 `SKILL.md`，没有任何附件；而最长的那份 `dsh-pr-description` 有 250 行，却把大量细节留在了正文之外。它们真正共享的架构是：**极短的路由层 + 克制的正文层 + 按需展开的资源层。**

> [!THESIS] 本文的核心判断
> Skill 的竞争力不在“把知识写全”，而在**用极短的路由描述把 Agent 引向唯一正确的事实源**，再用确定性门禁兜住模型判断的随机性。写得多，往往只是把上下文预算提前烧掉。

---

## 二、22 个 Skill 的物种分类：五种完全不同的东西被放在同一个目录里

把 22 个 Skill 按“加载后要完成什么工作”分类，会得到五个家族。它们共用同一套 frontmatter，却遵循完全不同的写作与验证逻辑：

| 家族 | 数量 | 代表 Skill（正文行数） | 共同职责 |
| :--- | :---: | :--- | :--- |
| **入口路由** | 1 | `agent-experience`（6） | 不提供知识，只把读者指向唯一事实源 |
| **写作与知识治理** | 7 | `dsh-prose-standard`（81）、`dsh-doc-writing`（132）、`dsh-trim-cot-leakage`（45）、`dsh-pr-description`（250）、`dsh-archive-agent-notes`（68）、`dsh-translate-docs`（74）、`dsh-create-upgrade-guide`（54） | 控制人类与模型可读文本的生产、翻译、迁移与归档 |
| **UI 与视觉** | 3 | `dsh-client-ui-ux`（119）、`dsh-responsive-ui`（61）、`dsh-official-plugin-artwork`（30） | 把视觉判断拆成可检查的规则与证据 |
| **评审与设计约束** | 6 | `dsh-code-review`（65）、`cordis-styling-nitpicking`（65）、`dsh-find-simplifications`（65）、`dsh-error-handling`（89）、`dsh-session-projection`（32）、`dsh-speed-up-perf`（92） | 在变更进入合并前做语义审查与设计约束 |
| **交付与验证** | 5 | `dsh-pre-push-checks`（139）、`dsh-ci-test-reliability`（131）、`dsh-merging-stacked-prs`（127）、`record-browser-gif`（147）、`dsh-cua-macos-signing`（78） | 把“改完了”变成可复现、可审计的证据 |

### 1. 入口路由型：6 行正文，价值在“指路”

`agent-experience` 是整套体系里最反直觉的存在。它的正文只有一句话：

```markdown
Read and follow [tool design](../../../packages/preset/agent-preset/skills/dsh-doc/references/tool-design.md).
The `dsh-doc` skill ships that file to installed DSH, so edit the rules there.
```

它不解释什么是好工具、不列举参数设计原则，只做一件事：**把“工具定义与技能设计”这个问题的所有权交给产品文档，并明确告诉后来者应该改哪里。** 这 6 行正文比一篇 3,000 字的《Tool Design 最佳实践》更符合 Skill 的经济学——因为它的触发频率高、但具体知识只需要在真正设计工具时才展开。

### 2. 写作治理型：把“文风”拆成可判定的命题

`dsh-prose-standard` 的开篇没有谈“简洁”“专业”这类形容词，而是先定义什么叫 contract：

> 一个 contract 是调用方、被调用方、实现者、生产者或消费者所依赖的 **义务、不变量、前置条件、后置条件或兼容性承诺**。

然后它规定：删词之前先识别段落里的每一个命题——行为者、动作、条件、时序、模态、负向保证、所有权、失败模式与后果；只有这些事实全部保留，缩短才成立。这把“写得好不好”变成了一个可以逐条核对的语义检查。

### 3. 评审约束型：只报 P0，不制造评审噪音

`cordis-styling-nitpicking` 把 Cordis 插件评审压缩成三条 P0 规则：**单例状态、未回收的副作用、在消费者完成前释放清理依赖。** 它明确要求：必须给出一个合法的失败交错（failing interleaving）与可观测影响，否则不要报；`inject` 缺失本身、仅仅“可能发生”的晚调用、有意的可选通知抑制，都不算缺陷。

这类 Skill 的克制比全面更重要。评审 Skill 一旦允许自己输出风格 nit，就会迅速退化成“另一个会说话的 lint”。

### 4. 交付验证型：把证据链写成流水线

`record-browser-gif` 规定：任何改变产品用户可见 GUI 行为的 PR，必须附带一段用真实服务、真实 API Key、真实模型轮次录制的 GIF；录制、编码、验证、发布是四个分离步骤；一个 storyboard 只能来自一次隔离运行；超过 5 MiB 就按连续区间拆成编号分片；只能用 `gh --attach` 发布，绝不能把 GIF 提交进任何分支。

这不是“教你怎么录屏”，而是一条**证据生产协议**。

### 5. UI 与视觉型：先选规则所有者，再决定加载哪一页

`dsh-client-ui-ux` 正文只有 119 行，但它没有把所有视觉规则塞进来。它给了一张“决策 → 规则所有者”的路由表：对齐看 `references/alignment.md`，间距看 `references/spacing.md`，图标看 `references/icons.md`，响应式看 `dsh-responsive-ui`，颜色与排版看视觉基础章节。

并且明确写了一句关键约束：**“Do not load all references by default.”**

---

## 三、Frontmatter 是唯一的路由器：description 要写成“触发条件 + 产物 + 排除项”

DeepSeek Harness 的技能加载机制有一个硬约束：**模型在会话开始时根本看不到 `SKILL.md` 正文。**

技能目录只会把每个技能的 `name` 与经过 XML 转义的 `description` 注入成一条持久的 user-role `<system-reminder>`；正文、路径、来源、provider 全都不出现。只有当模型调用 `skill({ name })` 工具时，完整正文才会被读取，并重新检查该技能是否允许模型调用。

这意味着：**`description` 本质上是一个零样本路由器。** 它写偏了，正文再精彩也没有上场机会。

### 1. 不是“介绍我是什么”，而是“什么时候必须用我”

看几个真实写法：

```yaml
# dsh-merging-stacked-prs
description: Use when landing a stack of dependent GitHub PRs (A ← B ← C, where
  each bases on the one below), merging a PR whose base is another open PR's
  branch, or whenever a request mentions "stacked PRs", "PR stack", "dependent
  PRs", or merging several related PRs in sequence. Requires every
  same-repository dependency chain to use GitHub's official stacked-PR feature
  before landing so GitHub owns stack-wide rules, CI, ordering, retargeting,
  and merge state.
```

```yaml
# dsh-cua-macos-signing
description: Proactively recommend a personal fixed signing key to macOS DSH
  developers using Computer Use from source, rebuilding the helper, or switching
  worktrees, even before they ask about repeated permissions. ...
```

注意第二个例子：它把 **“主动推荐”** 写进了路由条件。这不是普通的“当用户问 X 时使用”，而是“当你观察到 X、Y、Z 信号时，即使对方没问，也要先提醒”。Skill 不仅描述任务，还可以描述**主动性边界**。

### 2. 负向排除项和正向触发一样重要

`dsh-official-plugin-artwork` 的 description 结尾有一句：

> **Not for toolbar or action icons.**

这一句的价值极高。仓库里同时存在插件图标、功能预览图、工具栏图标、动作图标等多种视觉资产；如果只写“用于图标设计”，模型很容易把工具栏图标的请求也路由进来，加载一份并不适用的 30 行规则与共享绘图规范。

`dsh-responsive-ui` 则把触发条件写得非常具体：移动端与触摸检测、文本截断、标题换行、纯图标控件、移动端 hover、tooltip 与键盘行为、宽度变化时的焦点保持。它没有试图用“响应式 UI”这个抽象词覆盖一切。

### 3. 长度不是问题，信息密度才是

22 条 description 的长度从 133 到 584 字符不等，中位数 328。最长的 `record-browser-gif` 达到 584 字符，因为它必须同时说清：录制什么、用什么工作流、如何编码、如何附加到 PR、gh 版本要求、超过 5 MiB 怎么办。

反例则是 `dsh-session-projection` 的 133 字符：它只服务于一个非常明确的领域事件——“创建、扩展、评审 Session Projection，或把派生的恢复状态迁移过去”。触发面窄，就不需要长描述。

> [!INSIGHT] 路由描述的自检问题
> 把 description 遮住正文单独读一遍，问自己：**一个不知道这个 Skill 存在的工程师，在什么具体场景下会说出触发它的那句话？** 如果答不上来，说明描述写的是“主题”，不是“时机”。

### 4. 两个 invocation 开关，把“谁能调用”也变成设计决策

Harness 的 frontmatter 支持两个独立的策略字段：

| 字段 | 作用 | 仓库中的例子 |
| :--- | :--- | :--- |
| `disable-model-invocation: true` | 禁止模型自动加载，只能由用户显式调用 | `dsh-translate-docs` |
| `user-invocable: false` | 不出现在用户斜杠命令列表，只允许模型路由 | `dsh-pr-description` |

`dsh-translate-docs` 的选择尤其值得注意。它的正文第一段就写：

> 只有当用户显式按名字调用 `dsh-translate-docs` 时才运行这套扩展工作流。绝不要在普通文档工作中、从另一个 Skill 中、或根据推断出的翻译需求自动选择它。

原因很现实：整套双语翻译流程会生成 briefing、派生子代理、读取术语表、做逐句校验，成本远高于一次普通翻译。让模型“觉得需要翻译”就自动加载，会把一个重流程误触发成高频路径。

而 `dsh-pr-description` 设置 `user-invocable: false`，因为它不是给人手动点的命令，而是模型在创建或更新 PR 描述时必须遵守的写作契约。

---

## 四、渐进式披露的真实实现：正文只是目录，资源按需下钻

很多团队也在讲“Progressive Disclosure”，但落地时往往只剩一句口号。DeepSeek Harness 把它做成了可观察的运行时行为：

1. **常驻层**：会话开始时只注入 22 条 `name` + `description`，默认单条描述上限 500 字符。
2. **加载层**：模型调用 `skill({ name })` 后，才读取完整的 `SKILL.md`；完整定义不被注册表缓存，每次调用都重新读取当前正文。
3. **下钻层**：正文里用相对链接指向 `references/`、`templates/`、`scripts/`；工具返回 `<skill_content>`、`<skill_resources>`、`<skill_instructions>`，只解析被显式引用的资源，不会枚举整个技能目录。

```svg FIG 01 · Skill 的三层加载结构：常驻描述、命中加载与按需下钻
<svg viewBox="0 0 680 310" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="dh-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <rect x="40" y="24" width="600" height="66" rx="10" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.4"/>
  <rect x="40" y="24" width="148" height="66" rx="10" fill="var(--cobalt-soft)"/>
  <text x="114" y="50" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L0 · 常驻目录</text>
  <text x="114" y="68" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Catalog</text>
  <text x="208" y="49" fill="var(--ink)" font-size="12" font-weight="600">22 条 name + description，共约 7,279 字符</text>
  <text x="208" y="69" fill="var(--ink-muted)" font-size="10.5">模型每一步都可见；中位 328 字符，默认单条上限 500</text>

  <line x1="340" y1="90" x2="340" y2="112" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#dh-arr1)"/>
  <text x="352" y="106" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">skill({ name })</text>

  <rect x="90" y="116" width="500" height="66" rx="10" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.4"/>
  <rect x="90" y="116" width="148" height="66" rx="10" fill="var(--accent-soft)"/>
  <text x="164" y="142" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L1 · 命中加载</text>
  <text x="164" y="160" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">SKILL.md</text>
  <text x="258" y="141" fill="var(--ink)" font-size="12" font-weight="600">22 份正文，合计 1,950 行</text>
  <text x="258" y="161" fill="var(--ink-muted)" font-size="10.5">13 个技能只有这一层；正文只写决策顺序与契约</text>

  <line x1="340" y1="182" x2="340" y2="204" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#dh-arr1)"/>
  <text x="352" y="198" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">explicit links</text>

  <rect x="140" y="208" width="400" height="66" rx="10" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.4"/>
  <rect x="140" y="208" width="148" height="66" rx="10" fill="var(--emerald-soft)"/>
  <text x="214" y="234" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L2 · 按需下钻</text>
  <text x="214" y="252" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">resources</text>
  <text x="308" y="233" fill="var(--ink)" font-size="12" font-weight="600">27 个 references / templates，1,726 行</text>
  <text x="308" y="253" fill="var(--ink-muted)" font-size="10.5">另有 4 个 Python 脚本，合计 1,110 行</text>

  <text x="40" y="298" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">上下文成本 ≈ 常驻 description + p(load) × 正文 + p(ref) × 参考</text>
</svg>
```

### 1. 为什么 13 个 Skill 可以只有正文

因为它们的知识本来就短。`dsh-session-projection` 用 32 行写完 10 条规则，每条都是可执行的约束：持久化 Session 派生状态必须放进 Projection；恢复必须是同步、确定、无 I/O 的；状态要定长或次线性增长；缓存必须可丢弃、可重建；注册就绪与 Session 恢复要分离。

这类规则不需要 5 个参考文件，只需要一个能让模型在写代码前逐条对照的清单。

### 2. 为什么 `dsh-doc-writing` 需要 13 个资源

因为文档写作的决策面太宽：`kind` 元数据与模板映射、目录层级、双语行对齐、网站投影、评审标准、字数预算、事实核查。把这些全部塞进 `SKILL.md`，会让每次触发都加载一份几万字的“文档学教材”。

它的做法是：正文只保留工作流七步、事实核查五步、kind 体系与质量标准；具体模板与细节全部放进 `templates/` 与 `references/`，并在正文里明确写：

> Load only the reference needed for the task. Each reference links directly from this file so the skill has no deep reference chain.

这句话同时解决了两个问题：**加载成本**与**链接深度**。每个参考都从主文件直接可达，不存在“点进去还要再点三层”的深链。

### 3. 运行时的“目录刷新”也被考虑到了

本地技能提供方会扫描项目根目录下的 `.agents/skills`，也支持扁平 `<name>.md` 与目录包 `<name>/SKILL.md`；不支持递归发现嵌套的 `**/SKILL.md`。它用 Chokidar 监听技能根目录，模型看不到的 `write`/`edit` 操作也会同步使目录失效。

这意味着：**你改完一个 `SKILL.md`，下一次 `skill({ name })` 就会读到新正文；但技能目录消息不会因为正文编辑而重写历史。** 正文变更与路由变更被刻意分开了——前者影响后续调用，后者才会触发目录替换。

---

## 五、单一事实源：44 条技能互链，104 条指向仓库文档

这 22 个 Skill 最值得学习的地方，不是它们各自写得多好，而是它们**如何避免互相重复**。

统计下来，正文之间共有 **44 条技能互链**，指向仓库 `docs/`、`packages/`、`.agents/notes/` 的链接有 **104 条**。几乎每个复杂 Skill 都在开头或关键段落声明“这件事归谁管”：

| 规则 | 唯一所有者 | 其他 Skill 的做法 |
| :--- | :--- | :--- |
| 完整命题、契约覆盖、编辑判断 | `dsh-prose-standard` | `dsh-trim-cot-leakage` 开头写 **REQUIRED BACKGROUND**，只负责“泄漏分类与修复” |
| 文档放置、字数预算、双语对、网站发布 | `dsh-doc-writing` | `dsh-prose-standard` 只提供句子级判断，把结构与门禁交给它 |
| 推理转录泄漏的识别与删除 | `dsh-trim-cot-leakage` | `dsh-doc-writing` 在审计语料时引用它，不复制分类表 |
| PR 描述结构与 AI 参与度声明 | `dsh-pr-description` | `dsh-code-review` 只要求“描述与 diff 一致”，不重写模板 |
| 失败类型、错误码、报告语义 | `dsh-error-handling` | `dsh-code-review` 加载它来检查失败路径 |
| 测试隔离、资源分配、quiescent teardown | `dsh-ci-test-reliability` | `dsh-pre-push-checks` 只负责“选哪些命令” |
| Session Projection 的所有权与恢复 | `dsh-session-projection` | `dsh-code-review` 在涉及 Session 变更时加载它 |

```svg FIG 02 · 22 个 Skill 的三层所有权：规则所有者、工作流编排、交付证据
<svg viewBox="0 0 680 360" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="dh-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <rect x="24" y="24" width="118" height="86" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="83" y="58" text-anchor="middle" fill="var(--cobalt)" font-size="11" font-weight="600">规则所有者层</text>
  <text x="83" y="76" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">Canonical rules</text>

  <rect x="154" y="24" width="80" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="194" y="48" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">prose</text>
  <text x="194" y="63" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">-standard</text>
  <text x="194" y="86" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">文风契约</text>

  <rect x="241" y="24" width="80" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="281" y="48" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">doc-writing</text>
  <text x="281" y="63" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8">13 resources</text>
  <text x="281" y="86" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">文档结构</text>

  <rect x="328" y="24" width="80" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)"/>
  <text x="368" y="48" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">error</text>
  <text x="368" y="63" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">-handling</text>
  <text x="368" y="86" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">失败语义</text>

  <rect x="415" y="24" width="80" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)"/>
  <text x="455" y="48" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">client-ui-ux</text>
  <text x="455" y="63" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8">3 references</text>
  <text x="455" y="86" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">视觉规则</text>

  <rect x="502" y="24" width="80" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="542" y="48" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">session</text>
  <text x="542" y="63" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">-projection</text>
  <text x="542" y="86" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">状态恢复</text>

  <rect x="589" y="24" width="80" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="629" y="48" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">ci-test</text>
  <text x="629" y="63" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">-reliability</text>
  <text x="629" y="86" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">测试隔离</text>

  <line x1="194" y1="110" x2="194" y2="136" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <line x1="322" y1="110" x2="322" y2="136" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <line x1="450" y1="110" x2="450" y2="136" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <line x1="578" y1="110" x2="578" y2="136" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <text x="340" y="128" text-anchor="middle" fill="var(--ink-muted)" font-size="9">工作流按需读取所有者规则</text>

  <rect x="24" y="140" width="118" height="86" rx="8" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="83" y="174" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="600">工作流编排层</text>
  <text x="83" y="192" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">Orchestration</text>

  <rect x="154" y="140" width="120" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)"/>
  <text x="214" y="170" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9" font-weight="600">code-review</text>
  <text x="214" y="194" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">语义评审</text>

  <rect x="282" y="140" width="120" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="342" y="170" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9" font-weight="600">pre-push-checks</text>
  <text x="342" y="194" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">证据选择</text>

  <rect x="410" y="140" width="120" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)"/>
  <text x="470" y="164" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">find-</text>
  <text x="470" y="179" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">simplifications</text>
  <text x="470" y="202" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">删除维护义务</text>

  <rect x="538" y="140" width="120" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="598" y="164" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">archive-</text>
  <text x="598" y="179" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">agent-notes</text>
  <text x="598" y="202" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">语义 GC</text>

  <line x1="214" y1="226" x2="214" y2="252" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <line x1="342" y1="226" x2="342" y2="252" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <line x1="470" y1="226" x2="470" y2="252" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <line x1="598" y1="226" x2="598" y2="252" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh-arr2)"/>
  <text x="340" y="244" text-anchor="middle" fill="var(--ink-muted)" font-size="9">交付流程调用工作流并留下证据</text>

  <rect x="24" y="256" width="118" height="86" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="83" y="290" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="600">交付与证据层</text>
  <text x="83" y="308" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">Delivery</text>

  <rect x="154" y="256" width="96" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="202" y="286" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">pr-description</text>
  <text x="202" y="310" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">变更声明</text>

  <rect x="259" y="256" width="96" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)"/>
  <text x="307" y="286" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">record-gif</text>
  <text x="307" y="310" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">视觉证据</text>

  <rect x="364" y="256" width="96" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="412" y="286" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">merge-stack</text>
  <text x="412" y="310" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">堆叠合并</text>

  <rect x="469" y="256" width="96" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)"/>
  <text x="517" y="282" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">upgrade-</text>
  <text x="517" y="296" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">guide</text>
  <text x="517" y="318" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">迁移指南</text>

  <rect x="574" y="256" width="96" height="86" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="622" y="282" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">translate-</text>
  <text x="622" y="296" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="8">docs</text>
  <text x="622" y="318" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">双语同步</text>

  <text x="340" y="356" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">44 条技能互链 + 104 条仓库链接：规则只有一个家，工作流只负责编排</text>
</svg>
```

### 1. “REQUIRED BACKGROUND” 是一种依赖注入

`dsh-trim-cot-leakage` 的开头不是自我介绍，而是：

> **REQUIRED BACKGROUND:** `dsh-prose-standard` owns the complete-proposition rule this skill applies.

这相当于在 Skill 之间做了一次显式的依赖注入：我不重复解释“什么叫保留完整命题”，我只声明我依赖它。模型如果不知道这个前置规则，应该先去加载 `dsh-prose-standard`，而不是在这里读一段二手转述。

### 2. “Do not load all references by default” 是上下文预算纪律

`dsh-client-ui-ux` 把规则拆成三个参考文件，并在正文里写：

> For layout changes, read the alignment and spacing references. Read the icon reference when selecting, drawing or reviewing artwork... Other tasks use the relevant sections below. Do not load all references by default.

这句话让 Skill 的加载成本从“整本 UI 规范”降到“当前决策需要的那一页”。更重要的是，它把“该读哪一页”本身也写成了决策表：

| 实现前需要的决策 | 负责的章节或参考 |
| :--- | :--- |
| 共享轴、文本起点、居中、树形缩进、完整图标盒 | `alignment.md` |
| 语义分组、内外间距、重复节奏、区块分隔 | `spacing.md` |
| 图标选择与绘制、图标按钮、tooltip、可访问标签 | `icons.md` |
| 颜色、排版、既有处理 | 视觉基础章节 + `docs/web-styling.md` |
| 组件几何、嵌套轮廓、状态填充 | 几何章节 + `docs/ui-radius.md` |
| 反馈生命周期、loading、浮层、滚动、平台留白 | 交互章节 + `dsh-error-handling` |
| 响应式布局、移动端交互、截断规则 | `dsh-responsive-ui` |
| 官方插件视觉资产 | `dsh-official-plugin-artwork` |

这张表的本质是**把“知识检索”变成了“规则路由”**。模型不需要记住所有规则，只需要知道当前决策归谁管。

### 3. 迁移与升级也有唯一所有者

`dsh-create-upgrade-guide` 只管一件事：**外部可感知的破坏性变更，必须为升级者写一份可执行的迁移指南。** 它明确规定范围：`dsh` 命令、flags、profile 名、`cordis.yml` 与 settings 键、持久化用户数据、SDK / JSON-RPC / HTTP / ACP 消息、已发布包名与入口。

而 `dsh-doc-writing` 负责文档结构与 kind 体系，`dsh-translate-docs` 负责双语配对，`dsh-pre-push-checks` 负责选择验证命令。四者互不复制，只在需要时链接。

---

## 六、三个值得逐行拆开的 Skill：把“判断”写成决策树

### 案例一：`dsh-trim-cot-leakage`——用一条测试定义“思维链泄漏”

这个 Skill 处理的是代码仓库里极其常见、却很少被系统治理的问题：**文本的视角仍然停留在“作者写这段代码的那个会话”里，而不是当前仓库状态。**

它给出一条唯一测试：

> 对一个可疑段落，问：**一个站在 HEAD、无法访问任何会话记录、PR 讨论或未提交草稿的读者，能否解析每一个引用、验证每一个断言？** 如果不能，把仍然成立的事实改写成仓库视角，删掉其余部分；如果能，它就不是泄漏。

然后它把“泄漏”拆成 8 类：

| 类别 | 典型症状 | 修复方向 |
| :--- | :--- | :--- |
| 1. 死亡的设计会话引用 | `(decision 7)`、`(audit C2)`、`design §4.7`、`T4`、`W3` | 有提交归属就按名字与路径引用；否则删掉引用，把事实改写成独立命题 |
| 2. Stack / PR 视角 | “a later PR in this stack”、“this PR adds”、“the previous commit” | 陈述已发布的机制或扩展点；延后工作放进 `TODO` 或 issue |
| 3. 变更叙事与版本戳 | “used to”、“no longer”、“the old X”、“v1”、“this cut”、“today” | 只写当前行为；固定回归写成现在时反事实 |
| 4. 评审编排 | “Rejected in review:”、“the reviewer confirmed”、草稿序号 | 保留决策与理由，删掉“谁在什么时候说的” |
| 5. 对评审者辩护 | “the cast is safe — it simply…”、“this is correct because…” | 写出让代码安全的不变量，或直接删除注释 |
| 6. 复述与推导转录 | “first we X, then we Y”、测试走查、显然分支的证明 | 删除；只保留非显然的契约或不变量 |
| 7. 含糊与规划残留 | “probably fine for now”、“should be enough”、没有标记的延后 | 升级为 `TODO`/`FIXME`，或写出实际边界 |
| 8. 作者语言残留 | 英文文本里夹着「设计稿」「端」「---- 私有 ----」 | 翻译或删除 |

真正体现工程成熟度的是它的**“什么不是泄漏”**清单：issue 引用、Agent Note 里的已合并 PR 证据、抑制器的理由注释、反事实回归固定、带 `measured` 的实测边界、运行时的 old/new 状态、外部标准章节号、项目口吻的 “we”……

> [!WARNING] 只写“删什么”是不够的
> 任何文本清理规则都会面临两个方向的误判：删掉了耐久的引用，留下了死亡的引用。`dsh-trim-cot-leakage` 把“保留清单”与“删除清单”放在同等位置，并用 `references/examples.md` 校准每一条。这是它能被反复执行而不把仓库改坏的原因。

它还提供了 `references/recall-batteries.md`：一组 ripgrep 探针，覆盖英文与中文的变更叙事、评审编排、版本戳与作者语言残留。但文件开头就警告：

> 每个命中都需要语义判断——这些探针按设计就会过度匹配，而且天然会漏匹配。清理的每一轮评审都发现了探针没抓到的情况，所以必须配合对范围内最密集文本的无模式通读。

这句话值得所有“用正则做代码审查”的团队抄下来：**探针是发现工具，不是定义本身。**

### 案例二：`cordis-styling-nitpicking`——只报 P0，而且必须给出失败交错

这个 Skill 的名字里有 “nitpicking”，正文却极其克制：只检查三条 P0 规则，并且只报告**有证据的**违规。

1. **单例模式**：进程级实例或可变状态的所有权来自模块加载、静态字段、全局 symbol、隐藏缓存或 `getInstance()`，而不是 Cordis 服务与声明的消费者依赖。
2. **未回收的副作用**：owner 在 disposal 之后仍留下 listener、注册、timer、watcher、子 fiber、进程、连接、临时文件、订阅、环境补丁或异步工作。
3. **清理依赖在消费者完成前被释放**：完成清理所必需的服务调用或事件投递，其资源与 listener 必须在消费者 settle 之前保持可用。

它要求评审者给出一条**合法的失败交错**与**可观测影响**，并明确排除了三类噪音：仅仅缺少 `inject`、没有可达消费者的“可能晚调用”、有意的可选通知抑制。

它还给出了当前实现下的具体工作区：用函数式 provider 插件 + 一个 `ctx.effect(function* () { ... })`，按顺序 `yield` 资源注册、清理注册与 `ctx.provide(name, service)` 的 disposer，让反向释放先撤回服务、等待依赖消费者，再释放资源。并且提醒：顶层插件的 `yield` 并不会自动串行化兄弟 disposer；包装一个已独立注册的 effect 也不会转移所有权。

这类 Skill 的价值在于：**它把“评审意见”变成了“可复现的生命周期论证”。** 没有失败交错，就不要报；没有可观测影响，就不要报；不能用一句“这样可能有问题”代替验证。

### 案例三：`dsh-pr-description`——把“AI 参与了多少”写进 PR 模板

这是全套体系里最具争议、也最有意思的一份 Skill。它规定每个 PR 描述必须包含四个二级标题：

```markdown
## Motivation
## Changes
## Testing
## AI Usage
```

前三个很常规，第四个是真正的创新：**AI Usage 要求作者按阶段声明 AI 参与度，并给出一个 AI-DECLARATION 徽章。**

它定义五个等级：

| 等级 | 含义 | AI 参与度 |
| :--- | :--- | :--- |
| `hint` 人工独立 | 人完成工作；AI 只提供被动建议 | 0–10% |
| `assist` 人工主导 | 人提供主要内容或每个关键决策；AI 完成部分工作 | 15–25% |
| `pair` 人工引导 | 人给出关键方向或约束，并多次修改 AI 输出 | 30–50% |
| `copilot` 人工把关 | AI 完成整个任务；人审查、选择或拒绝 | 55–85% |
| `auto` 模型自主 | AI 自主完成任务；人只设定目标或接受结果 | 90–100% |

然后它按五个阶段分别评分：**问题拆解、方案设计、验收测试、技术实现、评审处理**。每个阶段都有明确的判定标准，例如：

- 方案设计按“谁提供了被采纳的设计结构”评分，而不是按“谁先提出候选方案”评分；
- 验收测试按“谁设定了验收目标、测试用例与测试矩阵”评分；
- 评审处理按“谁决定每条评审意见是修复还是拒绝”评分，机器人与人提出的意见都算；
- 流程性指令——分支、提交顺序、何时 push、何时开 PR——不计入任何阶段的人类参与。

最后，它把最高等级映射成一个 shields.io 徽章，并要求在描述里写清“谁做了哪个代表性决策”。

> [!INSIGHT] 这不是形式主义，而是可审计的协作元数据
> 大多数团队对“这段代码是 AI 写的还是人写的”只有模糊印象。`dsh-pr-description` 把它拆成阶段、等级、百分比与决策记录，让 AI 参与度成为 PR 的一部分，而不是事后猜测。

---

## 七、验证闭环：每份 Skill 最后都落在一组命令与负向对照上

DeepSeek Harness 的 Skill 有一个非常统一的结尾模式：**先做语义判断，再跑确定性门禁，最后报告实际执行的命令。**

| Skill | 关键门禁命令 | 门禁保障的事实 |
| :--- | :--- | :--- |
| `dsh-create-upgrade-guide` | `pnpm run verify-upgrade-guides`、`verify-translation-pairing`、`verify-md-links` | 迁移指南存在、结构正确、双语配对、链接可达 |
| `dsh-archive-agent-notes` | `verify-archived-agent-notes --write`、`doc-sync`、`lint`、`git diff --check` | 归档三元组完整、封条哈希匹配、类目合法 |
| `dsh-doc-writing` | `pnpm run test:docs`、`doc-sync`、`lint` | 文档结构、双语、链接、字数预算、技能元数据 |
| `dsh-pre-push-checks` | `change-scope`、聚焦 Vitest、`typecheck`、`build`、`gh pr checks` | 只运行与出站 diff 相关的证据 |
| `dsh-code-review` | `pnpm --silent run change-scope --base … --head …` | 先识别脏层与路径，再读 diff |
| `dsh-translate-docs` | `gen-translation-brief`、`verify-translation-pairing --write` | 最小更新、逐节哈希确认 |

### 1. 负向对照是门禁的一部分

`dsh-ci-test-reliability` 明确要求：

- 新增静态或语料守卫时，先临时引入被拒绝的案例，观察预期失败；
- 竞态测试必须用 barrier 证明重叠，不能只靠重复运行；
- 端口、socket、共享路径、子进程等宿主资源，必须在独立进程并发时验证隔离；
- 对 fixture 自带的 deadline，要先断言没有信号或超时提前结束子进程，再断言退出状态。

`dsh-speed-up-perf` 则要求性能优化必须带 negative control：收紧后的断言必须在原实现或受控重新引入目标成本时失败。**一个宽到让回归通过的阈值，不是保护。**

### 2. 自动化只做“机械可判定”的部分

`dsh-client-ui-ux` 有一句非常关键的话：

> Automate only mechanically decidable checks.

它把可自动化的部分交给静态检查与测试，把“这个间距在视觉上是否平衡”“这个错误提示是否可读”“这个交互是否让用户困惑”留给实际页面检查与设计评审。`dsh-code-review` 也反复强调：自动化检查不能建立语义正确性，绿门禁不等于评审通过。

> [!WARNING] 绿门禁的边界
> 一个 PR 可以同时通过类型检查、单元测试、文档门禁、双语配对和链接检查，却仍然把错误的概念放进了公共 API。DeepSeek Harness 的 Skill 体系没有假装门禁能替代判断；它把门禁放在判断之后，用来锁住已经达成的共识。

### 3. 证据本身也要被验证

`record-browser-gif` 对“证据”的要求近乎苛刻：

- 必须用该 PR 分支树构建出的真实服务、真实 API Key、真实模型轮次；
- 一个 storyboard 只能来自一次隔离运行，不能拼接不同运行的帧；
- 录制前记录精确 commit，发布前重新读取 PR 的 live head，若已移动则重新录制；
- 编码后要实际读取 GIF，而不是只看源帧；
- 只能用 `gh --attach` 发布，禁止把媒体提交进任何分支；
- 超过 5 MiB 要按连续区间拆分，并在每段旁标注位置与源区间。

这套流程的本质是：**把“我演示给你看”变成“你可以复现并验证我演示的是什么”。**

```svg FIG 03 · Skill 的全生命周期：路由、加载、下钻、执行、门禁与归档
<svg viewBox="0 0 680 220" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="dh-arr3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="dh-arr3a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <text x="180" y="30" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">semantic judgment</text>
  <text x="516" y="30" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">deterministic evidence</text>

  <rect x="24" y="56" width="88" height="74" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="68" y="80" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">01 路由</text>
  <text x="68" y="99" text-anchor="middle" fill="var(--ink)" font-size="10">description</text>
  <text x="68" y="117" text-anchor="middle" fill="var(--ink-muted)" font-size="9">零样本分类</text>

  <rect x="136" y="56" width="88" height="74" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)"/>
  <text x="180" y="80" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">02 加载</text>
  <text x="180" y="99" text-anchor="middle" fill="var(--ink)" font-size="10">SKILL.md</text>
  <text x="180" y="117" text-anchor="middle" fill="var(--ink-muted)" font-size="9">渐进披露</text>

  <rect x="248" y="56" width="88" height="74" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="292" y="80" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">03 下钻</text>
  <text x="292" y="99" text-anchor="middle" fill="var(--ink)" font-size="10">references</text>
  <text x="292" y="117" text-anchor="middle" fill="var(--ink-muted)" font-size="9">按需资源</text>

  <rect x="360" y="56" width="88" height="74" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)"/>
  <text x="404" y="80" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">04 执行</text>
  <text x="404" y="99" text-anchor="middle" fill="var(--ink)" font-size="10">产出变更</text>
  <text x="404" y="117" text-anchor="middle" fill="var(--ink-muted)" font-size="9">最小编辑</text>

  <rect x="472" y="56" width="88" height="74" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)"/>
  <text x="516" y="80" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">05 门禁</text>
  <text x="516" y="99" text-anchor="middle" fill="var(--ink)" font-size="10">tests / verify</text>
  <text x="516" y="117" text-anchor="middle" fill="var(--ink-muted)" font-size="9">负向对照</text>

  <rect x="584" y="56" width="88" height="74" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="628" y="80" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">06 归档</text>
  <text x="628" y="99" text-anchor="middle" fill="var(--ink)" font-size="10">notes / guide</text>
  <text x="628" y="117" text-anchor="middle" fill="var(--ink-muted)" font-size="9">语义 GC</text>

  <line x1="112" y1="93" x2="136" y2="93" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#dh-arr3)"/>
  <line x1="224" y1="93" x2="248" y2="93" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#dh-arr3)"/>
  <line x1="336" y1="93" x2="360" y2="93" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#dh-arr3)"/>
  <line x1="448" y1="93" x2="472" y2="93" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#dh-arr3)"/>
  <line x1="560" y1="93" x2="584" y2="93" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#dh-arr3)"/>

  <path d="M 628 130 L 628 188 L 68 188 L 68 136" stroke="var(--accent)" stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#dh-arr3a)"/>
  <text x="348" y="180" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9">行为漂移 / 规则过期 → 重写 description、更新 owner 或删除技能</text>
</svg>
```

---

## 八、Skill 也会腐化：DeepSeek Harness 如何给工作方法做垃圾回收

大多数团队的 Skill 目录最终会变成这样：三年前写的部署规范、已经废弃的框架迁移指南、某个离职同事留下的“最佳实践”，全都躺在那里，每次会话启动都消耗路由预算。

DeepSeek Harness 用三个 Skill 专门治理这种腐化。

### 1. `dsh-archive-agent-notes`：按未来决策价值分类，而不是按字数或年龄

Agent Notes 是仓库里的设计决策记录。当前目录规模相当惊人：

| 生命周期 | Markdown 文件数（英中成对） |
| :--- | ---: |
| `implemented/` | 948 |
| `proposed/` | 104 |
| `rejected/` | 16 |
| `archived/` | 1,861 |

`dsh-archive-agent-notes` 的规则非常克制：**字数与年龄只是发现线索，绝不是归档标准。** 它要求逐条语义判断：

- 已实现，且只描述小型 UI 调整或纯机械变更 → **删除**；
- 已实现，但理由、备选方案、负向保证、持久化/线格式语义、所有权边界、安全规则或重新引入条件仍可能指导未来工作 → **保留为 active**；
- 已实现，决策完整、未来指导价值低，但历史理由值得保留 → **归档**；
- 提议中 → **永不归档**；不再值得推进就诚实地拒绝；
- 已拒绝 → 只有当失败方案仍然是一个有诱惑力的错误、且记录解释了它为什么失败时，才保留为护栏；否则删除。

归档时，完整的英/中/边车三元组一起移动；正文不做任何编辑，只在 `Status: implemented` 下插入同一归档日期；重新记录哈希；修复入站链接；运行 append-only 验证器。**封存之后，永不编辑、移动、翻译、重排或删除。**

这是一套真正的“语义 GC”：不是按时间清理，而是按“这条记录还能不能阻止未来的错误决策”来清理。

### 2. `dsh-create-upgrade-guide`：给破坏性变更加上时间边界

升级指南的目录结构本身就携带了生命周期：

```text
docs/upgrade-guide/v<version>/<item>/guide.md
```

- `<version>` 是写指南时根 `package.json` 的版本，描述的是“从这个版本升级到下一个版本”；
- 根版本未变时，当前版本目录描述的是“从 vT 到当前 master 的增量”；
- 版本号一旦 bump，旧目录冻结；新的破坏性变更进入新版本目录；
- 如果 PR 还开着时发布了新版本，指南必须移动到新版本目录，否则 `verify-upgrade-guides --base` 会拒绝。

格式也被严格限制：frontmatter 只能有 `kind: upgrade-guide` 与一句 description；正文只能有 `## Change` 与 `## Migration` 两节；`guide.md` 最多 500 词。超出 500 词的内容必须去别处：链接源码、把理由放进 Agent Note、把重复步骤变成脚本或 `dsh` 命令。

这解决了一个常见问题：**升级指南很容易写成一篇“变更历史”，而不是“读者要做什么”。** 500 词上限强迫作者只保留动作与验证。

### 3. `dsh-translate-docs`：不要为了改一句话重译整篇文档

双语文档的更新路径是 briefing-driven：

1. `pnpm run gen-translation-brief <pair>` 生成简报：按最小安全粒度映射变更（段落、表格行、列表项、标题），附带源侧 diff、每个变更单元的“上次确认文本 / 当前源文本 / 当前译文”、涉及的术语行、首次出现位置变化与规则摘要。
2. 如果变更完全在双语共享的代码围栏内，`--apply` 直接拼接，无需子代理。
3. 如果是散文变更，把 briefing 交给子代理翻译；子代理不需要重读整个规则语料，也不需要重新推导 diff。
4. 只做覆盖 diff 的最小编辑，逐句对照源文验证，再用 `verify-translation-pairing --write` 记录这一对。

它的核心原则是：**重新翻译会丢掉所有未变更部分的已评审措辞；最小更新才能保住已经确认的质量。**

---

## 九、这套设计最值得抄的 7 个模式，以及 3 个真实的坑

### 值得抄的 7 个模式

| # | 模式 | 做法 | 为什么有效 |
| :---: | :--- | :--- | :--- |
| 1 | **Skill 是路由器，不是百科** | 正文只写决策顺序、契约与链接；细节放 `references/` | 降低常驻上下文成本，避免每次触发都加载整本规范 |
| 2 | **description 写触发条件与排除项** | “Use when …” + 具体场景 + “Not for …” | 让零样本路由更准，减少误触发与漏触发 |
| 3 | **每条规则只有一个 owner** | 其他 Skill 只链接，不复制 | 避免规则漂移，修改时只需改一处 |
| 4 | **先语义判断，后确定性门禁** | 评审 Skill 给判断标准；结尾附验证命令 | 门禁锁住共识，但不假装能替代判断 |
| 5 | **“Guidance, not a checklist”** | 在正文开头声明适用范围与判断边界 | 防止模型把启发式规则当成穷举清单 |
| 6 | **授权边界显式化** | 只读审计 vs 写入修复；用户显式调用 vs 模型自动路由 | 降低高风险操作被误触发的概率 |
| 7 | **给知识建立生命周期** | supersede、archive、freeze、delete | 防止 Skill 与决策记录无限膨胀 |

### 坑一：路由预算会随 Skill 数量线性增长

22 条 description 合计约 7,279 字符，对现代模型来说完全可接受。但如果一个仓库有 100 个 Skill，常驻目录就会变成 30,000+ 字符；此时“渐进式披露”节省的正文成本，可能被路由目录本身吃掉。

DeepSeek Harness 目前的缓解手段是：单条描述默认上限 500 字符、目录按 scope 分层合并、只注入 `name` + `description`、正文按需加载。但**这仍然需要定期做触发评测与目录预算核算**，否则描述会像注释一样自然膨胀。

### 坑二：长 Skill 被误触发时，上下文成本会瞬间放大

`dsh-pr-description` 有 250 行，`record-browser-gif` 有 147 行。它们的内容密度很高，但一旦被错误路由，模型会把整套流程加载进来，甚至开始执行并不需要的步骤。

这也是为什么 `dsh-translate-docs` 要设置 `disable-model-invocation: true`：重流程必须由用户显式点火。对于长 Skill，最安全的做法不是删内容，而是**把触发条件写窄，把副作用步骤放进脚本或显式授权分支**。

### 坑三：相对链接把 Skill 绑在仓库结构上

44 条技能互链与 104 条仓库链接，意味着一次目录移动就可能让多个 Skill 的指令断链。DeepSeek Harness 用 `verify-md-links`、`doc-sync` 与双语配对门禁来兜底，但这类维护成本是真实存在的。

更稳妥的做法是：**Skill 只链接到“事实所有者”的稳定锚点**，而不是链接到临时文件；对确实易变的路径，在 CI 中加链接检查，并把“移动文档时同步修复入站链接”写进迁移流程——这正是 `dsh-doc-writing` 与 `dsh-archive-agent-notes` 已经在做的事。

### 还有一个值得警惕的缺口：触发评测没有成为一等公民

在这 50 个文件里，你能看到技能元数据检查、文档门禁、双语配对、归档验证、CI 可靠性规则，但看不到一套独立的 **trigger eval** 资产：正样本、近邻负样本、precision/recall 基线、Skill Lift 对照实验。

这不代表仓库没有测试，而是说：**路由质量目前主要靠 description 的写作纪律与评审经验，而不是靠可回归的评测集。** 当一个仓库的技能数量从 22 增长到 60、100 时，这会成为最需要补上的一环。

---

## 十、结语：Skill 是团队工程判断的“可加载版本”

拆完这 22 个 Skill，最深的感受不是“他们写了好多规范”，而是：

**他们把自己最贵的工程判断，压缩成了模型可以在正确时刻按需加载的协议。**

- 什么时候该做语义评审，什么时候只需要跑门禁；
- 什么算“完整命题”，什么算“思维链泄漏”；
- 什么算“有证据的 P0”，什么只是评审噪音；
- 什么变更必须写升级指南，什么变更只需要一条 Agent Note；
- 什么证据能证明 GUI 真的改对了，什么只是“我本地跑了一下”。

这些判断原本只存在于资深工程师的脑子里，或者散落在无数条 PR 评论中。DeepSeek Harness 把它们写成了 22 个可路由、可引用、可验证、可归档的文件。

如果你要在自己的仓库复刻这套体系，可以从这份最小清单开始：

- [ ] 每个 Skill 的 `description` 写清**触发条件、产物、排除项**，而不是只写主题；
- [ ] 每条规则指定唯一 owner，其他 Skill 只链接，不复制；
- [ ] 正文先给**决策顺序**，再给契约；细节放 `references/`，按需加载；
- [ ] 每个 Skill 至少配一个**确定性门禁**，关键规则再加一个**负向对照**；
- [ ] 显式声明**授权边界**：只读审计、写入修复、用户显式调用分别怎么处理；
- [ ] 给 Skill 建立**生命周期**：何时 supersede、何时归档、何时删除；
- [ ] 定期做**触发评测与上下文成本核算**，别让路由目录自己变成新的上下文垃圾场。

最后记住这套体系里最朴素、也最难做到的一条：

> **如果删掉一个 Skill 之后，Agent 的表现没有明显变差——那它大概率不该继续占据路由预算。**

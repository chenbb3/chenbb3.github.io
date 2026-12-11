## 一、先给结论：分层表的第三列，才是它真正的工作

上一篇拆的是 DeepSeek Harness 的 22 个 Skill 怎么被**加载**（[issue 16：拆解 22 个 Agent Skill](#/post/deepseek-harness-skills-teardown)）。这一篇拆一个更底层的问题：

> 同一句工程判断，到底该写进哪个文件？

这个问题听起来像文档洁癖，实际是 Agent 协作的核心故障源。一个仓库里如果同一条规则有两个住所，那么必然有一天，Agent 读到的是过期的那一份，然后按它把代码改错。更糟的是，没有人能立刻说清错在哪一步——因为两份都"看起来像真的"。

DeepSeek Harness 对这个问题的回答不是"写得更全"，而是把仓库切成**权威层级**，并且给每一层同时写下两条约束：

| 层级 | 唯一职责 | 不允许进入 |
| :--- | :--- | :--- |
| 根 `AGENTS.md` | 每个 session 都必须常驻的规则，1–3 行一条，附指回住所的链接 | 故事、完整示例、情境流程，以及任何能从被链接处抄来的句子 |
| 子树 `AGENTS.md` | 只对该子树成立的规则 | 根文件已经承载的仓库级规则 |
| `architecture.md` | 有序的地图：组合、核心包、循环、接缝、扩展点 | 类型定义、单包细节、决策理由、实现状态标注 |
| `subsystems/` | 每个子系统一页参考：类型定义、语义、生成的 Cordis API | 行为叙述（那是 architecture.md 的活） |
| Agent Notes | 活着的决策记录：**为什么**、放弃了什么、要求怎么验证 | 迁移计划、验收清单、fixture 走查、已交付后的 should 语气 |
| `defensive-patterns/` | 评审时执行的规则，按 artifact 分类 | 类型与语义、决策理由、写代码的设计规则 |
| `core-guidelines/` | 写代码的编号设计规则，一条一文件 | 业务域规则、按 artifact 的 bug 类检查 |
| `postmortem/` | 事故故事——**唯一**允许战地叙事的层 | 其他一切 |
| 持久化历史 | 类型变更确认、版本对比、完整历史 schema | 纯行为变更、当前运行时合约 |
| `cookbook/` | 带编号验证步骤的 how-to | 设计理由（链接到对应 Agent Note） |
| `user/` | 面向产品的指南 | 生成的参考表、贡献者流程、决策历史 |
| 包 README | 单包合约：配置、语义、限制、扩展点 | JSDoc 复述、生成目录复述、别的包的事 |
| 生成的参考 | 从源码再生成、带新鲜度门禁的穷尽事实源 | 手改英文源或生成区段 |
| Skills | 可复用的工作流与专项决策标准 | 产品与运行时合约 |

这是 `docs/AGENTS.md` 里那张 14 行分层表的原样压缩。注意最后一列：**它几乎和第一列一样长**。大多数团队的"文档规范"只写"这里放什么"，于是所有东西都能在这里放；这份规范花了一半篇幅写"这里不放什么"，分层才真的成立。

几个数字先摆出来，它们说明这套分层不是纸面设计，而是被长期使用到接近饱和的：

| 层 | 实测规模 |
| :--- | :--- |
| 常驻 `AGENTS.md` | 18 份（1 份根 + 17 份子树） |
| 根 `AGENTS.md` | 2,120 词，词数上限正好 2,120；`## Conventions` 下 39 条规则、54 条链接 |
| Skill | 22 个，50 个文件，1,950 行正文 |
| Agent Notes | 1,463 篇（52 proposed / 473 implemented / 8 rejected / 930 archived），英文正文合计 148 万词 |
| 文档 | 985 个 Markdown：495 篇英文 + 490 篇中文镜像；73 页子系统参考、255 份升级指南、14 篇 cookbook、5 页防御模式、4 篇事后复盘 |
| 核心设计规则 | 12 条编号规则（G.1–G.8、F.1、B.1–B.2、P.1） |
| 模板 | 8 份 |
| 门禁 | 97 个 `verify-*.ts` 脚本，70 个注册进统一的运行器 |

把 14 行压成 6 层，是为了看清一件事：**每层的产出其实是它右半边那句"禁止进入"**。

```svg FIG 01 · 六层知识栈：每一层的真正产出是「禁止进入」那一列
<svg viewBox="0 0 680 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="22" y="22" width="636" height="54" rx="9" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.2"/>
  <rect x="22" y="22" width="116" height="54" rx="9" fill="var(--cobalt-soft)"/>
  <text x="80" y="45" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L1 宪法</text>
  <text x="80" y="61" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">2,120 词 · 39 条</text>
  <text x="150" y="45" fill="var(--ink)" font-size="10.5">每个 session 都要在上下文里的规则：1–3 行 + 指回住所的链接</text>
  <text x="150" y="62" fill="var(--ink-muted)" font-size="9.5">✗ 故事、完整示例、情境流程、抄自被链接处的句子</text>

  <rect x="22" y="84" width="636" height="54" rx="9" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.2"/>
  <rect x="22" y="84" width="116" height="54" rx="9" fill="var(--accent-soft)"/>
  <text x="80" y="107" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L2 程序</text>
  <text x="80" y="123" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">22 个 Skill · 1,950 行</text>
  <text x="150" y="107" fill="var(--ink)" font-size="10.5">可复用的工作流与专项判断标准，命中后才加载</text>
  <text x="150" y="124" fill="var(--ink-muted)" font-size="9.5">✗ 产品与运行时合约：类型、配置、协议、字段</text>

  <rect x="22" y="146" width="636" height="54" rx="9" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.2"/>
  <rect x="22" y="146" width="116" height="54" rx="9" fill="var(--emerald-soft)"/>
  <text x="80" y="169" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L3 记忆</text>
  <text x="80" y="185" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">1,463 篇 · 148 万词</text>
  <text x="150" y="169" fill="var(--ink)" font-size="10.5">为什么这样决定、放弃了什么、要求怎么验证</text>
  <text x="150" y="186" fill="var(--ink-muted)" font-size="9.5">✗ 迁移计划、验收清单、交付之后的 should / plan</text>

  <rect x="22" y="208" width="636" height="54" rx="9" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.2"/>
  <rect x="22" y="208" width="116" height="54" rx="9" fill="var(--amber-soft)"/>
  <text x="80" y="231" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L4 参考</text>
  <text x="80" y="247" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">985 篇 · 495 en / 490 zh</text>
  <text x="150" y="231" fill="var(--ink)" font-size="10.5">当前状态的可查证描述：一个事实一个住所</text>
  <text x="150" y="248" fill="var(--ink-muted)" font-size="9.5">✗ 历史叙事、实现状态标注、手改生成区段</text>

  <rect x="22" y="270" width="636" height="54" rx="9" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.2"/>
  <rect x="22" y="270" width="116" height="54" rx="9" fill="var(--cobalt-soft)"/>
  <text x="80" y="293" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L5 模具</text>
  <text x="80" y="309" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">8 份模板</text>
  <text x="150" y="293" fill="var(--ink)" font-size="10.5">固定产出的形状，填空即交付</text>
  <text x="150" y="310" fill="var(--ink-muted)" font-size="9.5">✗ 思考过程、决策理由、可自由发挥的示例</text>

  <rect x="22" y="332" width="636" height="54" rx="9" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.2"/>
  <rect x="22" y="332" width="116" height="54" rx="9" fill="var(--emerald-soft)"/>
  <text x="80" y="355" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L6 门禁</text>
  <text x="80" y="371" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">70 注册 · 97 脚本</text>
  <text x="150" y="355" fill="var(--ink)" font-size="10.5">把能机器判断的规则变成会失败的检查</text>
  <text x="150" y="372" fill="var(--ink-muted)" font-size="9.5">✗ 需要语义判断的规则——那些留给 review</text>
</svg>
```

> [!THESIS] 本文的核心判断
> 知识分层的目标不是把目录整理好看，而是**让一句话只有一个可改的地方**。判断一套分层是否成功，不看它有多少层，而看每一层是否敢写下"禁止进入"，以及有多少"禁止进入"真的变成了会失败的检查。

后面九节，按层往下走，最后三节讲冲突、代价和移植。

---

## 二、宪法层：2,120 词装下 39 条约定，并且宪法自己受宪法约束

根 `AGENTS.md` 只有 2,120 词，9 个二级标题：

```text
## Coding standards
## Pre-stable APIs and released Session data
## Repository layout
## Commands
## Secrets / .env
## Conventions
## Type safety and documentation
## Editing these instructions
## Vendoring policy
```

`## Conventions` 一节塞了 39 条规则。平均每条不到 40 词。它们长这样：

```markdown
- **Registrations are effects**: every contribution goes through `ctx.effect()` /
  `ctx.on()`; a registry's `register()` returns the disposer, directly or through
  its documented registration handle.
- **Model-visible ⟺ logged**: anything that reaches a model request must be
  reconstructable from the session log; a new model-visible input requires a session event.
- **Waterfall listeners MUST call `next()`** to delegate; returning without it
  short-circuits the chain ([semantics](docs/cordis-primer.md#cordis-waterfall-semantics)).
```

三个特征，每一个都是刻意的：

1. **一句话说清一条不可协商的约束**，不做举例、不铺背景。
2. **反例本身就是规则的一部分**（"returning without it short-circuits the chain"）——因为 Agent 最需要的不是理解规则，是识别违规。
3. **链接指回唯一的住所**。54 条链接里，10 条指向 Skill、23 条指向 `docs/`、12 条指向 Agent Note、2 条指向门禁脚本。

第 3 点是整个分层能工作的关键。宪法层不解释，它只**指路**：想知道 waterfall 的完整语义，去 `cordis-primer.md`；想知道为什么禁止 `as unknown`，去那篇 Agent Note；想知道这条规则怎么被检查，去那个脚本。于是宪法的长度不会随知识总量增长——知识长在下面，宪法只长索引。

### 1. 改宪法的流程，写在宪法里

第 8 节叫 `## Editing these instructions`，全文只有两句：

> `CLAUDE.md` symlinks `AGENTS.md` at root and `packages/`; edit the real file. Keep each rule self-contained while linking high-level docs. Condense when clarity survives; raise a `verify-doc-budgets` ceiling when the required content needs more space.

这是很值得抄的一个动作：**修改规则的规则，和被修改的规则放在一起**。它顺便解决了一个具体的工程坑——`CLAUDE.md` 是指向 `AGENTS.md` 的符号链接（解压到 Windows 工作区时会被展开成一份内容相同的副本，我核对过，两份都是 193 行且字节一致）。如果没写明"改真文件"，模型很容易改到副本上，然后困惑为什么改动没有生效。

### 2. 预算是硬的，而且贴着天花板

`scripts/doc-budgets.manifest.json` 管 7 篇常驻文档，`verify-doc-budgets` 用 `wc -w` 口径逐篇比对上限。当前实测：

| 文件 | 词数 / 上限 | 余量 |
| :--- | ---: | ---: |
| `AGENTS.md` | 2,120 / 2,120 | 0.0% |
| `docs/AGENTS.md` | 1,425 / 1,430 | 0.3% |
| `docs/architecture.md` | 2,408 / 2,410 | 0.1% |
| `docs/cordis-primer.md` | 600 / 600 | 0.0% |
| `docs/testing.md` | 1,350 / 1,350 | 0.0% |
| `packages/AGENTS.md` | 786 / 810 | 3.0% |
| `packages/README.md` | 1,034 / 1,100 | 6.0% |

7 篇里 5 篇的余量在 0–0.3% 之间。规范还规定了处理顺序，不许直接抬上限：

1. **搬迁**——内容属于另一层的，搬走，留一行链接；
2. **压缩**——内容确实属于这里，但能更短；
3. **抬上限**——只有当文字真的需要空间，并在 PR 里论证 manifest 的 diff。

配套还有一条防松动的规则：低于目标时保留至少 5% 余量；高于目标时冻结上限，直到搬迁或压缩把它带回目标以下。翻译成人话：**预算超了，第一反应不能是加大预算**。一个 7 篇文档、合计 9,723 词的"宪法"，就这样保持住了可读性。

### 3. 分层规则自己被做成了测试用例

仓库里有一批 session 快照 fixture，路径长这样：

```text
snapshots/session/agent-instructions-budget/workspace/AGENTS.md
snapshots/session/agent-instructions-budget/workspace/.dsh/AGENTS.md
snapshots/session/agent-instructions-budget/workspace/.agents/AGENTS.md
snapshots/session/agent-instructions-budget-chains/workspace/AGENTS.md
snapshots/session/agent-instructions-group-failure/workspace/AGENTS.md
snapshots/session/ptc-workspace-context-scoped/workspace/nested/AGENTS.md
```

连"多个 `AGENTS.md` 嵌套时预算怎么叠加"、"某一层加载失败时整组怎么处理"都有专门的固定装置。这是我最想强调的一点：**他们不只在文档里声明分层，还把分层的运行时行为写进了可重放的测试**。声明和验证同时存在，分层才是系统，不是宣言。

> [!INSIGHT] "常驻"是分层的第一判据
> 判断一条规则该不该进根 `AGENTS.md`，别看它重不重要，看它**是不是每个 session 都必须付费**。常驻的代价不是磁盘，是每个请求的上下文预算。所以根的准入标准不是"重要"，而是"不在上下文里就会立刻做错"。其余的一切——重要但不常驻的——都该是链接。

---

## 三、程序层：Skill 只放方法，不放合约

分层表最后一行把 Skill 的边界钉得很死：

| Tier | Job | Does NOT belong there |
| :--- | :--- | :--- |
| Skills (`.agents/skills/`) | Reusable workflows and specialized decision standards | Product and runtime contracts (→ docs or source) |

"不放产品与运行时合约"这句话，落到 22 个 `SKILL.md` 上就是一条铁律：**里面没有一行类型定义**。

这不是巧合。`docs/subsystems/` 有 73 页子系统参考，包 README 承载单包合约，`config-catalog` / `tool-catalog` / `persistence-catalog` 由生成器产出。类型、配置、协议这些"系统现在是什么"的事实，全部住在参考层。Skill 里出现的永远是**顺序与判断**：

| Skill 里写什么 | Skill 里不写什么 | 那些东西住在哪 |
| :--- | :--- | :--- |
| 先读哪个文件、再做什么、什么时候停 | `SessionEventMap` 有哪些成员 | `docs/subsystems/` |
| 什么算"有证据的 P0"、什么算噪音 | `Config` 字段的默认值与校验 | 包 README + `config-catalog` |
| 评审时按什么顺序展开、哪些必须拒绝 | 事件 envelope 的字段语义 | `architecture.md` + subsystems |
| 改完文档要跑哪几条命令 | 持久化格式的版本号规则 | `persistence-changes/` |

这套分工有个可观察的副产品：22 个 Skill 共 44 条技能互链、104 条指向仓库文档的链接。也就是说，Skill 平均每人往外指 4.7 次。**它越像"程序"，就越依赖"参考"**，而依赖的方式是链接，不是复制。

反过来看也成立。如果某个 Skill 正文里开始出现"字段 X 的类型是 Y"，那就是一次分层事故的早期信号：这份类型定义从今天起会独立演化，而它没有生成器、没有新鲜度门禁、也没有 owner 去同步。

> [!INSIGHT] 一个便宜的判定法
> 把一句候选内容读一遍，问它回答的是哪个问题：
> - "**现在是什么？**" → 参考层（subsystems、包 README、catalog）
> - "**为什么是这样？**" → 记忆层（Agent Note）
> - "**下一次遇到同类任务，按什么顺序做？**" → 程序层（Skill / cookbook）
> - "**每个 session 都得知道，一句话就够？**" → 宪法层
>
> 四个问题只有一个答案。如果两个都像，说明这句话其实是两句，拆开各回各家。

---

## 四、记忆层：1,463 篇决策记录，只回答"为什么"

这是整套体系里体量最大、也最容易被低估的一层。

`.agents/notes/` 下不是"文档"，而是 1,463 篇 Agent Note。每篇是一个**已提出的决策**或**已做出的决策**，篇幅通常在 400–900 词。它们三轴编码在路径里：

```text
{lifecycle}/{class}/yyyy-mm-dd-topic-title.md

.agents/notes/implemented/process/2026-09-19-no-unknown-casts.md
.agents/notes/rejected/architecture/2026-06-16-typed-event-schemas.md
.agents/notes/archived/simplification/2026-06-20-truncate-interrupted-turns.md
```

- **lifecycle**（顶层目录）就是状态：`proposed` / `implemented` / `rejected` / `archived`
- **class** 是决策的种类，封闭集合：`feature`、`bug-fix`、`simplification`、`architecture`、`process`、`testing`
- **日期**是话题**首次提出**的时间，不是合并时间

实测分布：

| 生命周期 | 篇数 | 说明 |
| :--- | ---: | :--- |
| `proposed/` | 52 | 评审中、未实现或部分实现；只用了 5 个分类（没有 `testing`） |
| `implemented/` | 473 | 已交付；用现在时描述已发布现实 |
| `rejected/` | 8 | 被否；只留下 2 个分类（`architecture`、`simplification`） |
| `archived/` | 930 | 封存冻结；6 个分类齐全 |
| **合计** | **1,463** | 每篇都是 en + zh + 旁车三件套，完整率 100%（4,389 个文件） |

```svg FIG 02 · Agent Note 的生命周期：两条出口，一条通向封存，一条通向删除
<svg viewBox="0 0 680 310" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="dh2-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <rect x="250" y="22" width="180" height="60" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.3"/>
  <text x="340" y="45" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">proposed</text>
  <text x="340" y="63" text-anchor="middle" fill="var(--ink)" font-size="9">52 篇 · 未实现或部分实现</text>
  <text x="340" y="76" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">未来时在这里合法</text>

  <line x1="330" y1="82" x2="206" y2="126" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#dh2-arr)"/>
  <line x1="350" y1="82" x2="474" y2="126" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#dh2-arr)"/>
  <text x="46" y="105" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">Status: implemented</text>
  <text x="46" y="118" fill="var(--ink-muted)" font-size="8.5">Proposal → Decision · 补 Consequences</text>
  <text x="500" y="105" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">Status: rejected — 一行理由</text>
  <text x="500" y="118" fill="var(--ink-muted)" font-size="8.5">正文冻结，只加理由</text>

  <rect x="110" y="130" width="180" height="64" rx="9" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.3"/>
  <text x="200" y="150" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">implemented</text>
  <text x="200" y="168" text-anchor="middle" fill="var(--ink)" font-size="9">473 篇 · 现在时描述已发布现实</text>
  <text x="200" y="184" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">路径与命名随代码同步更新</text>

  <rect x="390" y="130" width="180" height="64" rx="9" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.3"/>
  <text x="480" y="150" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">rejected</text>
  <text x="480" y="168" text-anchor="middle" fill="var(--ink)" font-size="9">8 篇 · 状态行携带唯一理由</text>
  <text x="480" y="184" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">只在还能阻止错误时保留</text>

  <line x1="200" y1="194" x2="200" y2="228" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#dh2-arr)"/>
  <line x1="480" y1="194" x2="480" y2="228" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#dh2-arr)"/>
  <text x="206" y="214" fill="var(--ink-muted)" font-size="8.5">语义 GC：理由不再指导未来</text>
  <text x="486" y="214" fill="var(--ink-muted)" font-size="8.5">阻止不了诱人错误 → 删除三件套</text>

  <rect x="110" y="232" width="180" height="58" rx="9" fill="var(--bg-subtle)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="200" y="254" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">archived · 封存</text>
  <text x="200" y="272" text-anchor="middle" fill="var(--ink)" font-size="9">930 篇 · 只追加哈希</text>
  <text x="200" y="286" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">不可编辑 / 翻译 / 重排 / 移动</text>

  <rect x="390" y="232" width="180" height="58" rx="9" fill="none" stroke="var(--ink-muted)" stroke-width="1.2" stroke-dasharray="5 4"/>
  <text x="480" y="254" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">delete</text>
  <text x="480" y="272" text-anchor="middle" fill="var(--ink-muted)" font-size="9">en + zh + 旁车一起删</text>
  <text x="480" y="286" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">并修复所有入向链接</text>
</svg>
```

### 1. 格式是被门禁强制的，不是建议

`verify-agent-note-format` 要求每篇的前三行精确等于：

```markdown
# Agent Note: <title>

Status: <status>
```

而且 `Status:` 必须和它所在的目录互相校验——文件放错文件夹，门禁直接红。三种取值：

- `Status: proposed`
- `Status: implemented`
- `Status: rejected — <一行理由>`

最后一种是唯一**带内容**的状态，理由写在 `README` 里说得很直白：被否的提案，读者最想先知道的就是"为什么被否"。

### 2. 骨架按生命周期分叉，且禁止"提案语"残留

| 生命周期 | 必需骨架 | 禁止 |
| :--- | :--- | :--- |
| `proposed/` | `## Problem`、`## Proposal`、`## Alternatives considered`、`## Acceptance criteria`、`## Risks` | ——（未来时态在这里合法） |
| `implemented/` | `## Problem`、`## Decision`、`## Alternatives considered`、`## Consequences` | `## Proposal`、`## Plan`、`## Migration plan`、`## Acceptance criteria` |
| `rejected/` | 头部 + `## Problem` + `## Proposal` + `## Alternatives considered`，正文冻结 | —— |

`implemented/` 禁掉那四个标题，是这套体系里最锋利的一刀。因为**交付之后还留着"计划"和"验收标准"的文档，会持续误导读者**：计划描述的是一个从未成为现实的未来，验收标准描述的是一次已经结束的谈判。门禁把这种残留当作错误，而不是风格问题。

从 `proposed/` 移到 `implemented/`，也不是搬个文件：`## Proposal` 必须改写成现在时的 `## Decision`，`## Acceptance criteria` 和 `## Risks` 折叠进 `## Consequences`，计划全部换成**实际发生了什么**。移动本身会被门禁检查——不重写骨架就不让搬。

### 3. 每篇必须交代"放弃了什么"

`## Alternatives considered` 是强制的。README 给的理由是我见过对这件事最好的表述：

> A decision recorded without what it beat invites re-litigation — the failure Agent Notes exist to prevent.

没有记录对手的决策，会招来反复翻案——而这正是 Agent Note 存在的意义所在。

一条真实例子（`implemented/process/2026-09-19-no-unknown-casts.md`，587 词）里三个替代方案各一段，每段都是"方案 + Rejected because + 代价"：

```markdown
**Remove every existing assertion before enforcing the rule.** Rejected because the
cleanup spans unrelated services, wire parsers, and test doubles. Exact existing
exceptions let enforcement begin without treating a bulk substitution as a
type-safety improvement.

**Allow whole files or a repository-wide count.** Rejected because either permits a
new assertion to replace a removed one.

**Search text for `as unknown`.** Rejected because comments and strings can contain
the phrase, while whitespace, comments between tokens, and angle-bracket syntax can
conceal an actual assertion from a text pattern.
```

注意第三条：它否掉的是**最省事的实现方式**，理由是实现层面的（正则会被注释和尖括号语法骗过）。这类信息在任何"最终方案"文档里都会被删掉，而它恰恰是六个月后有人想"简化一下这个检查脚本"时最需要看到的东西。

同一个文件还有两个细节值得抄：

- `## Consequences` 写了门禁**不能**证明什么："does not establish general type safety"，并逐一列出 `unknown[]`、`Promise<unknown>`、JSDoc `@type` 等规则盲区；
- 基线的维护方式写进了决策本身：只能删条目或降计数，评审必须拒绝新增文件、新指纹和计数上调，`--prune` 在新违规存在时拒绝写入，**没有任何命令能新增例外**。

### 4. 归档是"封存"，不是"移动"

930 篇归档 note 不是被移走的旧文档，而是**被冻结的历史证据**。规则写得像法律条文：

- 只允许一次搬迁：完整的 en/zh/旁车三件套一起移动；
- 两边语言文件的 `Status: implemented` 下方插入**同一行** `Archived: YYYY-MM-DD`；
- 重新记录旁车哈希；
- 修复或删除入向链接；
- 其他任何内容改动都不允许。

封存之后，`verify-archived-agent-notes` 用哈希清单保证它**永远不会变**，连格式化都不行。唯一例外写死在一个脚本里：某次 Figma 链接清理留下了三处精确的 old→new 例外，脚本里注明"这些例外不允许任何其他内容改动、回退或删除"。

这条规则的深层动机是：**归档层一旦可编辑，它就会变成第二个"当前事实源"**，然后和现实悄悄分叉。冻死它，是让它只能当证据用。

> [!WARNING] 记忆层最容易犯的错：把"计划"永久保存
> 大多数团队的 `docs/rfc/` 之所以腐烂，是因为它同时装着提案、决策和计划，而且三者都不标状态。DeepSeek Harness 的解法不是定期清理，而是**让状态进路径**：提案在 `proposed/`、现实在 `implemented/`、否掉的在 `rejected/`、历史在 `archived/`。找信息的人先看目录，就知道该信几分。
>
> 顺带一提，`verify-agent-note-classification` 还禁止旧路径复活：如果 `docs/rfc/` 或 `docs/rfcs/` 重新出现，门禁报错"put Agent Notes under .agents/notes/"。**分层要防止的不只是新内容放错，还有旧住所被重新启用。**

---

## 五、参考层与模具层：参考只写现在，模具只定形状

### 1. 参考层：历史一律迁出

`docs/AGENTS.md` 的写作规则第一条就是"Document current state"：

> Keep history in commits, PRs, Agent Notes, postmortems, or scoped persistence records. Other prose names live mechanisms, not changes or stack positions.

落到操作上，有三类东西被明确禁止出现在参考层：

| 禁止 | 为什么 | 该去哪 |
| :--- | :--- | :--- |
| 历史叙事（"我们曾经……后来改成……"） | 读者要的是现在的行为，不是考古 | commit / Agent Note / postmortem |
| 实现状态标注（"implemented!"、"future: …"） | **状态会腐烂**——仓库布局和 manifest 才是现状 | 源码与包清单 |
| 手改生成区段 | 下次生成就被覆盖，且破坏中英一致性 | 生成器 |

最后一条有具体形态：`subsystems/` 下 134 个文件（67 英文 + 67 中文）带 `cordis-surface` 生成区段，由源码再生成并有新鲜度门禁。中英两份文档共享同一段生成字节，只允许本地化的配对路径不同——所以重新生成永远不需要手工更新中文，也不会产生新的配对记录。

### 2. 参考层的另一半：一份事实一个住所

参考层内部也继续分层。同一个"类型是什么"的问题，答案的位置是确定的：

```text
类型定义          → 声明它的包所属的 subsystems 页
单包合约          → packages/<group>/<pkg>/README.md
配置字段          → config-catalog（生成）
工具契约          → tool-catalog（生成）
会话格式/版本     → session-format-status.md（版本状态的唯一权威）
历史格式          → persistence-changes/historical-formats/
```

`docs/AGENTS.md` 还专门防止"文档之间互相复述"：一个文档只描述自己的主题和**直接子级**（按用途、职责、高层行为），更底层的一切**链接**过去。"A reference may be exhaustive only about its own subject."

### 3. 模具层：8 个模板固定的是产出形状

`.agents/skills/dsh-doc-writing/templates/` 有 8 份模板：

```text
package-bundle.md      package-group.md       package-library.md
package-reference.md   persistence-change.md  persistence-format.md
persistence-release.md upgrade-guide.md
```

模板和参考层的区别，一句话：**参考是"查证"，模板是"填空"**。模板规定章节顺序、必需小节和字数上限，产出即交付。而且模板的上限常常被门禁执行——`verify-upgrade-guides` 的脚本注释直接写着：它强制 `docs/upgrade-guide/v<version>/<item>/guide.md` 的布局、元数据、章节，以及**由 `dsh-create-upgrade-guide` skill 定义的字数上限**。

这里有一条漂亮的闭环：

```text
Skill 定义上限  →  template 体现形状  →  verify-upgrade-guides 执行上限
```

规则写在程序层，形状落在模具层，执行交给门禁层。255 份升级指南就这样保持了同一个骨架。

### 4. 唯一允许讲故事的层

`postmortem/` 是分层表里唯一明确写着"战地叙事只属于这里"的层，一共 4 篇（编号 0001–0004）。这个数量本身说明了一件事：他们**没有把每次故障都写成复盘**，只写值得成篇的。

分层表对它的描述还有一句关键限定："chronology records evidence, not a teaching sequence"——时间线记录的是证据，不是教学顺序。这句话把所有"复盘体"文档的通病点破了：把时间线当教学，读者会以为事故是按顺序发生的。

---

## 六、门禁层：能机器判断的规则，必须自带检查

到这一层，前面所有层才开始"有牙"。核心规则是 `core-guidelines` 的 G.3：

> ## G.3: Add a gate with every new rule that a script can check
>
> **Reason**: Reviewers forget rules, so the same violation comes back. A gate rejects new violations automatically. It records existing violations in a list, so the rule takes effect now and the existing code can be fixed later.

G.3 把"加规则"定义成一个原子操作，四件事必须在同一次变更里完成：

1. 加门禁，任何不在基线清单里的违规都失败；
2. 写下现存违规清单（**没有命令能生成它**）；
3. 把门禁注册进 `scripts/run-gates.ts`；
4. 在规则的 `Enforcement` 段点名这个门禁。

然后是两条防腐条款，我认为是整个体系里最反直觉、也最有效的设计：

- **清单只能缩短**。修改只能删条目或降计数；评审必须拒绝新增文件、新指纹、计数上调。
- **清单条目失配也失败**。代码修好后忘了删条目，同样红——所以清单不会积压成"陈年豁免"。

配套的 G.1 还规定了规则本身的标准格式：`Reason`、`Example, bad`、`Example`、`Alternative`、`Exception`、`Note`、`Enforcement`。**没有 Enforcement 段的规则不算写完**。这直接解释了一个反常现象：`docs/core-guidelines/data-exchange.md` 目前**一条编号规则都没有**——不是忘了写，而是那里还没有一条值得写、又能被执行的规则。空的层比塞满假规则的层诚实。

### 1. 每层至少一个门禁

97 个 `verify-*.ts` 里，70 个注册进统一运行器。按层分，文档层大约 20 个：

| 层 | 门禁 | 检查什么 |
| :--- | :--- | :--- |
| 宪法 | `verify-doc-budgets` | 7 篇常驻文档的词数上限 |
| 记忆 | `verify-agent-note-format` | 前三行、Status 与目录一致、骨架、禁用语 |
| 记忆 | `verify-agent-note-classification` | 生命周期/分类目录、日期文件名、旧路径不得复活 |
| 记忆 | `verify-archived-agent-notes` | 三件套完整、封存哈希、只允许的搬迁改动 |
| 参考 | `verify-subsystem-pages` | 子系统页覆盖与生成区段 |
| 参考 | `verify-type-equiv` | `ts type-equiv` 粘贴块与源码不漂移 |
| 参考 | `verify-md-wrap` | 一段一物理行 |
| 参考 | `verify-md-links` | 本地链接可达 |
| 参考 | `verify-package-readme-limitations` | 每个包都有规范的"已知限制"章节 |
| 参考 | `verify-upgrade-guides` | 布局、元数据、章节、字数上限 |
| 模具 | `verify-upgrade-guides` | 同上（模板即门禁） |
| 双语 | `verify-translation-pairing` | 三件套、旁车哈希、结构签名 |
| 程序 | `verify-skill-invocation-metadata` | Skill 的调用策略元数据 |
| 术语 | `verify-concrete-terms` | 禁用含糊术语 |

### 2. 门禁也要满足它自己的规则

`verify-concrete-terms` 只拦一个词。脚本里是这样写的：

```ts
const blockedTerm = 'prove' + 'nance'
```

被禁的词被拆成两段字符串拼接。原因很实在：如果直接写成字面量，这个脚本自己的源码里就包含了被禁词，它会在扫描自己时失败。**门禁本身也是被门禁约束的代码。**

### 3. 门禁的作用不是让人守规矩

> [!INSIGHT] 门禁真正改变的是"债务的产生方式"
> 规则靠人记，症状是"同一个错误反复出现"；规则靠门禁，症状变成"新错误当场失败，旧错误进入可见清单"。
>
> DeepSeek Harness 的基线设计更进一步：**存量债务被精确定位、只能减少、不能被新债替换**。G.3 的例子说得很清楚——按文件或按总数设豁免都不行，因为那样"新违规可以顶替掉一条已修好的旧违规"，总数不变而质量下降。

---

## 七、每个门禁都自述盲区

这是我在读这套体系时最意外的一点，也是我认为最值得抄的一点：**门禁的文档会主动写清它证明不了什么。**

双语门禁的原话：

> The gate's limit, stated plainly: **a green gate means the pair was confirmed consistent at these exact contents, not that the confirmation was sound.** It checks hashes and Markdown structure; it cannot judge whether the two sides say the same thing, or whether the wording is accurate, well-termed, and natural — that is the reviewer's half of the contract. A re-recorded pair with a sloppy counterpart passes the gate; it must not pass review.

翻译：绿灯只证明"在这份具体内容上，配对曾被确认过"，不证明确认本身是对的。它可以接受一份敷衍的译文——**它能通过门禁，但不该通过评审**。

`no-unknown-casts` 那篇 note 的 `## Consequences` 做的是同一件事：先说明门禁建立的是"没有未登记的 `as unknown` 断言"，再逐条列出它**不**覆盖的东西：

```text
✗ general type safety
✗ type aliases / intersections
✗ JSDoc @type assertions
✗ unknown[]、Promise<unknown> 这类容器类型
✗ 用 any 或另一个断言替换掉原断言
```

为什么这件事重要？因为门禁一旦只报绿不报边界，团队就会把"绿"当成"对"。而门禁的本质是**结构性检查**，结构能检查的东西永远是契约的一小部分。把边界写在门禁旁边，是在制度上保留"评审仍然需要人"。

> [!WARNING] 绿门禁的边界
> 每个门禁都在回答一个非常窄的问题。`verify-doc-budgets` 回答"够短吗"，不回答"值得写吗"；`verify-translation-pairing` 回答"两侧结构一致且已确认"，不回答"译得对吗"；`verify-agent-note-format` 回答"格式与状态合法吗"，不回答"这个决策合理吗"。
>
> 把门禁当成正确性的证明，比没有门禁更危险——因为它会让人停止看那些门禁看不见的地方。

---

## 八、冲突消解：同一句话出现在两处时，谁赢

分层表解决"放哪里"，但真实仓库里总会出现"两边都像"的情况。这套体系给了三组判别式。

### 1. 按 artifact 还是按原则

`core-guidelines` 与 `defensive-patterns` 的分工，README 写得极清楚：

> A rule belongs here when it would still apply if the code implemented a different feature. […] Business-domain rules do not belong here. […] Review checks for one artifact's known bug classes live in defensive patterns.

一句话判别：**换一个功能，这条规则还成立吗？**

- 成立 → `core-guidelines`（写代码的设计规则，12 条编号规则）
- 只对某个 artifact 成立 → `defensive-patterns`（5 页：包表面、远端与 API、客户端组件、会话与对话、通用）
- 只对某个业务域成立 → 包 README / subsystems / Agent Note

而 `defensive-patterns` 每页的写法本身就是"可评审"的：每条规则都写清**必须成立什么、评审用什么条件判断、边界在哪、谁来批准例外，以及正反两个例子**。它面向的是评审动作，不是知识普及。

### 2. 按时间方向

同一件事，问法不同，住所不同：

| 问法 | 住所 | 特征 |
| :--- | :--- | :--- |
| 为什么这样决定？放弃了什么？ | Agent Note | 过去时/现在时，含替代方案与代价 |
| 现在是什么？字段有哪些？ | subsystems / 包 README / catalog | 现在时，可被生成器或门禁校验 |
| 按什么顺序做一遍？ | cookbook / Skill | 祈使句，带编号验证步骤 |
| 每个 session 都要记得？ | 根 `AGENTS.md` | 一句话 + 链接 |
| 出事时到底发生了什么？ | postmortem | 时间线，只此一处 |
| 产出长什么样？ | template | 章节骨架 + 字数上限 |

把上面六种问法画成一张判别图，就是这套体系的"写在哪里"决策树：

```svg FIG 03 · 一句话该写进哪一层：六次判定与一条兜底出口
<svg viewBox="0 0 680 440" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="dh3-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <rect x="22" y="22" width="312" height="40" rx="7" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.2"/>
  <text x="38" y="47" fill="var(--ink)" font-size="10">每个 session 都必须知道？</text>
  <line x1="334" y1="42" x2="364" y2="42" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <rect x="368" y="22" width="290" height="40" rx="7" fill="var(--cobalt-soft)" stroke="var(--cobalt)" stroke-width="1.1"/>
  <text x="384" y="47" fill="var(--cobalt)" font-size="9.5" font-weight="600">根 AGENTS.md · 2,120 词上限</text>
  <line x1="178" y1="62" x2="178" y2="72" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <text x="186" y="70" fill="var(--ink-muted)" font-size="8">否</text>

  <rect x="22" y="76" width="312" height="40" rx="7" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.2"/>
  <text x="38" y="101" fill="var(--ink)" font-size="10">只对某个子树成立？</text>
  <line x1="334" y1="96" x2="364" y2="96" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <rect x="368" y="76" width="290" height="40" rx="7" fill="var(--cobalt-soft)" stroke="var(--cobalt)" stroke-width="1.1"/>
  <text x="384" y="101" fill="var(--cobalt)" font-size="9.5" font-weight="600">子树 AGENTS.md · 共 18 份</text>
  <line x1="178" y1="116" x2="178" y2="126" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <text x="186" y="124" fill="var(--ink-muted)" font-size="8">否</text>

  <rect x="22" y="130" width="312" height="40" rx="7" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.2"/>
  <text x="38" y="155" fill="var(--ink)" font-size="10">回答「为什么、放弃了什么」？</text>
  <line x1="334" y1="150" x2="364" y2="150" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <rect x="368" y="130" width="290" height="40" rx="7" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.1"/>
  <text x="384" y="155" fill="var(--emerald)" font-size="9.5" font-weight="600">Agent Note · 1,463 篇</text>
  <line x1="178" y1="170" x2="178" y2="180" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <text x="186" y="178" fill="var(--ink-muted)" font-size="8">否</text>

  <rect x="22" y="184" width="312" height="40" rx="7" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.2"/>
  <text x="38" y="209" fill="var(--ink)" font-size="10">回答「现在是什么、有哪些字段」？</text>
  <line x1="334" y1="204" x2="364" y2="204" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <rect x="368" y="184" width="290" height="40" rx="7" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.1"/>
  <text x="384" y="209" fill="var(--amber)" font-size="9.5" font-weight="600">subsystems / 包 README / catalog</text>
  <line x1="178" y1="224" x2="178" y2="234" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <text x="186" y="232" fill="var(--ink-muted)" font-size="8">否</text>

  <rect x="22" y="238" width="312" height="40" rx="7" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.2"/>
  <text x="38" y="263" fill="var(--ink)" font-size="10">回答「按什么顺序做一遍」？</text>
  <line x1="334" y1="258" x2="364" y2="258" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <rect x="368" y="238" width="290" height="40" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.1"/>
  <text x="384" y="263" fill="var(--accent)" font-size="9.5" font-weight="600">cookbook 14 篇 或 Skill 22 个</text>
  <line x1="178" y1="278" x2="178" y2="288" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <text x="186" y="286" fill="var(--ink-muted)" font-size="8">否</text>

  <rect x="22" y="292" width="312" height="40" rx="7" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.2"/>
  <text x="38" y="317" fill="var(--ink)" font-size="10">只是固定产出的形状？</text>
  <line x1="334" y1="312" x2="364" y2="312" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>
  <rect x="368" y="292" width="290" height="40" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.1"/>
  <text x="384" y="317" fill="var(--accent)" font-size="9.5" font-weight="600">template · 8 份</text>
  <line x1="178" y1="332" x2="178" y2="346" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#dh3-arr)"/>

  <rect x="22" y="350" width="636" height="64" rx="9" fill="var(--bg-subtle)" stroke="var(--ink-muted)" stroke-width="1.1"/>
  <text x="38" y="372" fill="var(--ink)" font-size="10">六个问题都不命中：能用脚本判断吗？</text>
  <text x="38" y="391" fill="var(--emerald)" font-size="9.5">能 → 同一次变更里加门禁 + 只减不增的基线（G.3）</text>
  <text x="38" y="407" fill="var(--ink-muted)" font-size="9.5">不能 → 写成 review 规则：core-guidelines 12 条 / defensive-patterns 5 页</text>

  <text x="22" y="430" fill="var(--ink-muted)" font-size="8.5">横箭头 = 这句话归这一层 · 竖线 = 继续往下问</text>
</svg>
```

### 3. 去重没有门禁——这是这套体系唯一靠人的地方

`docs/AGENTS.md` 的"slop 清单"第一条就是：

> **Duplicated rules**: search a distinctive phrase; keep one home and link the rest.

九条清单（重复规则、历史越界、状态标注、手抄目录、推理过程、理由重复、段落墙、强调通胀、implemented 里的提案语）里，**只有一部分能被脚本检查**。重复规则这一条明确依赖人：搜一个特征短语，保留一个家，其余改成链接。

这是诚实的边界。分层能做的是给"一个家"提供位置、给漂移提供门禁，但**判断两句话是不是同一个事实**，仍然需要语义能力。所以这套体系把去重放在评审清单里，而不是假装它可自动化。

### 4. 记忆层自己也有删除标准

这点很容易被忽略：`rejected/` 只有 8 篇。规则是——

> Keep it only while its rationale prevents a tempting, meaningful mistake; otherwise delete the complete triplet.

只有当理由还能阻止一个**诱人的**错误时才保留，否则三件套一起删。archived 的准入同样不是"够老"，而是"决策已完结、理由不再指导未来工作，但仍有历史价值"；`dsh-archive-agent-notes` 这个 skill 明确反对按字数、年龄或配额判断。

所以 1,463 这个数字不是"攒出来的"，是"筛出来的"。一个只增不减的记忆层，三年后就是没人敢读的考古现场。

---

## 九、代价：宪法是满的，记忆是海量的，双语是双倍的

拆到这里必须停下来算账，否则这篇文章就变成了软文。

### 1. 宪法已经贴着天花板

7 篇受预算管控的常驻文档里，5 篇余量在 0–0.3%。这意味着**任何一条新规则都要先找到一条旧规则搬走或压短**。这不是缺陷，是设计的必然结果：如果预算永远宽松，规则就会无限增长；贴着天花板，扩张就必须付摩擦成本。

但也要看清它的代价：**想加一条真正重要的常驻规则，可能要花半天做搬迁**。这套体系选择了"摩擦"而不是"膨胀"。

### 2. 预算表只覆盖 7 个文件

`doc-budgets.manifest.json` 只有 7 项，而仓库里有 18 份常驻 `AGENTS.md`。最大的那份 `packages/client/AGENTS.md` 有 4,814 词——是根文件的两倍多，且不受预算管。规范用一句话兜底："Review governs unbudgeted tiers."

这是这套体系里一个明确的、被承认的取舍：预算花在**最常驻、最贵**的几份文件上，其余靠评审。移植时如果只抄"设预算"，会漏掉"选择给谁设预算"这个真正重要的决定。

### 3. 记忆是海量的，所以禁止集中索引

1,463 篇 note、148 万词。这个体量下最自然的冲动是建一个 `INDEX.md`，而 README 明确禁止：

> Do not add a centralized `INDEX.md`: it duplicates path metadata and makes unrelated note changes contend on one generated file.

理由非常工程化：索引会重复路径元数据，并且让**互不相关的改动争用同一个文件**（每次新增 note 都改索引 → 所有 PR 冲突）。替代方案是让路径本身成为索引：生命周期 + 分类 + 日期，已经足够定位。

### 4. 双语让每篇文档的工作量翻倍

490 对文档（`docs/` 下的英文与中文镜像；Agent Notes 另各有 1,463 对三件套），每对是三件套。一致性记录 `foo.i18n.yaml` 按标题区段分别存英文块与中文块的哈希：

```yaml
/agent-note-source-owned-session-immutability:
  en: cf33ffdd07df7257
  zh: 3d6895c9c80b0b1f
/agent-note-source-owned-session-immutability/decision:
  en: 821a886d365a2271
  zh: 4ba5d74a7772150d
```

结构签名还要逐项对齐：标题深度、列表种类、有序列表起始值、条目数、表格行列数、语义链接目标（含 fragment）、逐字代码块。改一侧不改另一侧，CI 红。

`--write` 还必须**点名**你确认了哪些配对（`--write --all` 是显式的全量形式）——因为那次 yaml diff 就是"我确认这两侧说的是同一件事"的签字。

成本很清楚：**任何一次文档改动，工作量至少乘二**。收益也很清楚：中英文永远同步，且同步是可审计的。要不要付这个成本，取决于你的读者里有多少人只读中文。这套仓库的答案是要，因为文档的读者既包括公司内外的工程师，也包括 Agent。

### 5. 移植时最容易抄错的地方

| 容易抄的 | 真正起作用的部分 | 漏了会怎样 |
| :--- | :--- | :--- |
| 分层表本身的分类名 | 每行的"禁止进入"列 | 每一层都会重新长满所有东西 |
| "要写 Agent Note" | 强制的 `## Alternatives considered` | 半年后同样的提案被重新提出，没人记得当初为什么否 |
| "要设字数上限" | 搬迁→压缩→抬上限的处理顺序 | 预算一红就抬上限，上限失去意义 |
| "要加门禁" | 基线只减不增 + 失配也失败 | 豁免清单变成陈年垃圾场 |
| "要写文档" | 参考层只写当前状态 | 文档变成历史与现状的混合物，没人敢信 |
| "要归档" | 封存后不可编辑 + 哈希清单 | 归档层变成第二个"当前事实源" |

> [!WARNING] 只抄目录结构，不抄权威关系
> 我见过不止一个团队照搬了 `docs/`、`adr/`、`.agents/skills/` 的目录形状，但没有任何一条规则说明"同一事实以哪份为准"。结果是分层越细，冲突越多——因为每一层都在自愿产出内容，却没有一层负责裁决。
>
> 分层的产物不是目录树，是**权威关系**。目录只是权威关系的可视化。

---

## 十、结语：把"一个事实一个家"变成可执行的五步

拆完这套知识分层，最深的感受是：它把"文档工程"从写作问题变成了**状态管理问题**。

- 每句话有唯一住所（分层表的第三列）；
- 每个住所标着生命周期（proposed / implemented / rejected / archived）；
- 每个状态有格式门禁（前三行、骨架、禁用语）；
- 每个能被脚本判断的规则都有检查，且存量债务只能减少；
- 每个门禁都写清自己证明不了什么。

这套东西的规模不小：2,120 词的宪法、22 个 Skill、1,463 篇决策记录、985 篇文档、70 个门禁。但它的**心智负担反而更低**，因为任何时候你只需要回答一个问题：这句话的"家"在哪一层？

如果要在自己的仓库复刻，最小动作只有五条：

- [ ] 建一份常驻规则文件，给**词数上限**，每条规则 1–3 行 + 指回住所的链接；
- [ ] 写一张分层表，**第三列必须填"禁止进入"**，否则分层不成立；
- [ ] 决策记录只回答"为什么"，并强制写"考虑过哪些替代方案、为什么输了"；
- [ ] 参考层只写当前状态，历史一律迁到决策记录或复盘；
- [ ] 凡是能用脚本判断的规则，同一次变更里加门禁 + 只减不增的基线；并在门禁文档里写清它的**盲区**。

最后记住这套体系里最朴素、也最难做到的一条：

> **如果一条规则有两个住所，那么总有一天，Agent 会读到错的那一份。**

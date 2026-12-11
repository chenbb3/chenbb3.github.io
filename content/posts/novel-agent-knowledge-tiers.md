> [!NOTE] 本文的位置
> 这是把 **DeepSeek Harness 的方法**用到 **长篇小说创作** 上的一篇实践稿。前置阅读：[总纲 · 百万字长篇小说 Agent 架构](#/post/long-form-novel-agent-architecture)（四层记忆、图编排、双门禁、Lorekeeper）→ [RFC-01 世界圣经与记忆引擎](#/post/novel-spec-01-canon-memory-engine) → [RFC-02 图编排与 HITL](#/post/novel-spec-02-graph-architect-hitl) → [RFC-03 执笔与审稿循环](#/post/novel-spec-03-writer-guards-critic-loop) → [RFC-04 书记官与一致性对账](#/post/novel-spec-04-lorekeeper-canon-reconciler) → [RFC-05 评测与 CLI](#/post/novel-spec-05-evals-observability-cli)。
> 方法论来源：[拆解 22 个 Agent Skill](#/post/deepseek-harness-skills-teardown) · [一个事实只有一个家：知识分层宪法](#/post/deepseek-harness-knowledge-tiers)。前面五篇 RFC 回答的是「系统怎么做」；这一篇回答的是「**Agent 在工作时，该读到什么、什么时候读、读不到什么**」。

---

## 一、先给结论：小说崩掉的不是文笔，是「谁有权记住什么」

我们复盘过大量 AI 长篇的失败现场，死因几乎都能归到同一类：**模型在错误的时间读到了错误的版本。**

- 第 22 章让第 8 章断臂的角色用双手推门——因为「断臂」这个事实，只存在于第 8 章正文和某次对话的上下文里，没进入任何可被查询的状态；
- 第 31 章重新抛出第 12 章已经用过的「身世反转」——因为「不采用这个方向」的决定，只存在于作者脑子里，仓库里没有留下任何痕迹；
- 第 40 章的文风突然变成「眼底闪过一丝复杂的光芒」——因为文风规范写在某个 3,000 词的 Prompt 里，随着上下文窗口滚动被挤掉了。

对照 DeepSeek Harness 的知识分层，这三件事其实是同一个问题的三个投影：**没有给「事实」「决定」「规则」「文风」分别指定唯一住所，也没有给它们设定不同的加载时机。**

RFC-01 到 05 已经把「状态怎么存」解决得很干净：canon 进 SQLite、章节进 Git、风格进向量库。但**存取机制不等于知识结构**。一个能存 30 万字的数据库，如果宪法、流程、决定、参考、模具全糊在一个 `.agents/skills/novel/SKILL.md` 里，模型第 20 章照样会读错东西。

所以这一篇要做的，是把 harness 的两件事搬进小说仓库：

| Harness 的方法 | 在小说仓库里对应什么 | 解决的问题 |
| :--- | :--- | :--- |
| 知识分层（六层，每层有「禁止进入」列） | 宪法 / 程序 / 记忆 / 参考 / 模具 / 门禁 | 一句话只有一个可改的地方 |
| Skill 的路由描述 + 渐进式披露 | 5 个写作 Skill，按章节阶段命中，正文按需下钻 | 常驻上下文只留目录，不烧预算 |
| Agent Note 的「为什么 + 放弃了什么」 | 剧情决定记录，含被否掉的走向 | 模型不会反复重提已否决的方案 |
| 生成区段 + 新鲜度门禁 | 世界圣经页面由 canon 库生成 | 圣经永不与数据库分叉 |
| 确定性门禁 + 只减不增的基线 | 诈尸、AI 套话、伏笔孤儿、章纲字段 | 硬伤毫秒级拦住，不给模型辩解机会 |

> [!THESIS] 本文的核心判断
> 长篇小说 Agent 的上下文预算，应该花在**这一章需要判断的那几件事**上，而不是花在「整本书的设定」上。知识分层决定「事实住在哪」，Skill 路由决定「这一章该读哪几页」，门禁决定「哪些错不许靠模型自觉」。三者缺一，第 15 章必崩。

---

## 二、小说仓库的六层地图：canon 是唯一的太阳，其余都是投影或程序

先看一张完整的仓库地图。它和 RFC-01 的代码目录不冲突：`app/` 是运行时，下面的目录是**Agent 的工作知识库**，两者通过 `novelctl` 连接。

```text
novel/
├── AGENTS.md                       # 宪法：每章会话都必须付费的规则
├── .agents/
│   ├── skills/                     # 程序：5 个可路由的写作工作流
│   │   ├── chapter-outline/
│   │   ├── scene-draft/
│   │   ├── continuity-audit/
│   │   ├── deai-polish/
│   │   └── chapter-review/
│   └── notes/                      # 记忆：剧情决定与被否掉的走向
│       ├── proposed/  implemented/  rejected/  archived/
├── canon/
│   ├── novel.db                    # 唯一事实源（SQLite，6 表）
│   ├── bible/                      # 生成视图：角色卡 / 地点 / 时间线（禁手改）
│   └── schema/
├── chapters/vol-01/ch-013.md       # 正文：一章一文件，Git 是历史
├── templates/                      # 模具：章纲卡 / 场景卡 / 审稿卡 / 伏笔条目
├── evals/poisoned/                 # 埋雷章节：反向验证门禁与审稿
└── scripts/gates/                  # 门禁：6 个确定性检查（4 个交稿前 + 2 个结构检查）
```

这张图里最重要的一句话是：**只有 `canon/novel.db` 有权定义「现在是什么」。** 其余六类文件，要么是它的只读投影（`bible/`），要么是围绕它的程序（skills）、记忆（notes）、模具（templates）与检查（gates）。`chapters/` 里的正文是**交付物**，不是事实源——第 8 章写了「他左臂齐肩而断」，这句话之所以能约束第 22 章，是因为它被 Lorekeeper 提取、被 Reconciler 验真、写进了 `character_state`，而不是因为它在正文里出现过。

| 层 | 小说仓库里的载体 | 唯一职责 | 禁止进入 |
| :--- | :--- | :--- | :--- |
| 宪法 | 根 `AGENTS.md`（≤ 1,600 词） | 每个章节会话都必须知道的硬约束，1–3 行一条 | 文风偏好、完整示例、卷纲、剧情梗概 |
| 程序 | `.agents/skills/`（5 个） | 按阶段执行的工作流与判断标准 | canon 字段定义、角色档案、正文 |
| 记忆 | `.agents/notes/` | 为什么这样写、放弃了什么 | 「第 13 章发生了什么」这种事实（那是 canon） |
| 参考 | `canon/bible/`（生成） | 当前世界的可查证快照 | 历史、变更叙事、手写编辑 |
| 模具 | `templates/`（4 张卡） | 固定产出的形状与必需字段 | 创作判断、文风示范 |
| 门禁 | `scripts/gates/`（6 个） | 可机器判定的硬伤检查 | 「这章好不好看」这种语义判断 |

注意最后一列的写法。如果只能填「禁止进入」，这张表才真的能挡住 80% 的知识污染。举例：一旦允许「文风偏好」进入宪法，宪法就会从 1,600 词膨胀到 6,000 词，然后每一章都在为它付费——而它本该只在该润色时，由 `deai-polish` 这个 Skill 加载。

### 1. 六层在「一章的一生」里各自出场一次

把章节流程摊开，能看清分层不是静态归类，而是**加载时机**的设计：

```svg FIG 01 · 一章的一生：六层知识在哪个阶段被加载、被写入、被检查
<svg viewBox="0 0 680 330" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="nv2-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <text x="24" y="26" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">PLAN</text>
  <text x="176" y="26" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">DRAFT</text>
  <text x="328" y="26" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">GATE</text>
  <text x="480" y="26" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">REVIEW</text>
  <text x="600" y="26" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">COMMIT</text>

  <rect x="24" y="36" width="136" height="74" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="92" y="58" text-anchor="middle" fill="var(--cobalt)" font-size="11" font-weight="600">章纲</text>
  <text x="92" y="76" text-anchor="middle" fill="var(--ink)" font-size="9">模具 + 北极星</text>
  <text x="92" y="92" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">chapter-outline</text>

  <line x1="160" y1="73" x2="184" y2="73" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv2-arr)"/>

  <rect x="188" y="36" width="136" height="74" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.3"/>
  <text x="256" y="58" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="600">初稿</text>
  <text x="256" y="76" text-anchor="middle" fill="var(--ink)" font-size="9">程序 + 6K canon</text>
  <text x="256" y="92" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">scene-draft</text>

  <line x1="324" y1="73" x2="348" y2="73" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv2-arr)"/>

  <rect x="352" y="36" width="120" height="74" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.3"/>
  <text x="412" y="58" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="600">硬伤检查</text>
  <text x="412" y="76" text-anchor="middle" fill="var(--ink)" font-size="9">门禁 ×4</text>
  <text x="412" y="92" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">0 token</text>

  <line x1="472" y1="73" x2="496" y2="73" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv2-arr)"/>

  <rect x="500" y="36" width="100" height="74" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.3"/>
  <text x="550" y="58" text-anchor="middle" fill="var(--amber)" font-size="11" font-weight="600">盲审</text>
  <text x="550" y="76" text-anchor="middle" fill="var(--ink)" font-size="9">新上下文</text>
  <text x="550" y="92" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">chapter-review</text>

  <line x1="600" y1="73" x2="620" y2="73" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv2-arr)"/>

  <rect x="624" y="36" width="34" height="74" rx="8" fill="var(--ink)"/>
  <text x="641" y="66" text-anchor="middle" fill="var(--bg)" font-size="9" font-weight="600">入</text>
  <text x="641" y="82" text-anchor="middle" fill="var(--bg)" font-size="9" font-weight="600">库</text>

  <line x1="92" y1="110" x2="92" y2="146" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#nv2-arr)"/>
  <line x1="256" y1="110" x2="256" y2="146" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#nv2-arr)"/>
  <line x1="412" y1="110" x2="412" y2="146" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#nv2-arr)"/>
  <line x1="550" y1="110" x2="550" y2="146" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#nv2-arr)"/>
  <line x1="641" y1="110" x2="641" y2="146" stroke="var(--ink-muted)" stroke-width="1.2" marker-end="url(#nv2-arr)"/>

  <rect x="24" y="150" width="634" height="64" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="40" y="172" fill="var(--ink)" font-size="10.5" font-weight="600">常驻层：宪法（约 2,100 token）+ Skill 目录（6 条描述，约 1,600 字符）</text>
  <text x="40" y="192" fill="var(--ink-muted)" font-size="9.5">五个阶段全程可见，但只占目录体积；正文与 references 只在命中时加载。</text>
  <text x="40" y="207" fill="var(--ink-muted)" font-size="9.5">写作阶段一次性装入 6K canon Pack；审稿阶段换一个干净上下文，避免自写自夸。</text>

  <rect x="24" y="228" width="306" height="78" rx="9" fill="var(--bg-subtle)" stroke="var(--cobalt)" stroke-width="1.1"/>
  <text x="40" y="249" fill="var(--cobalt)" font-size="10.5" font-weight="600">读：参考层是投影</text>
  <text x="40" y="268" fill="var(--ink)" font-size="9.5">章纲引用角色 id / 地点 id / 伏笔 id</text>
  <text x="40" y="284" fill="var(--ink)" font-size="9.5">正文只拿 canon Pack，不拿 bible 全文</text>
  <text x="40" y="300" fill="var(--ink-muted)" font-size="9">bible 给人看，Pack 给模型看</text>

  <rect x="352" y="228" width="306" height="78" rx="9" fill="var(--bg-subtle)" stroke="var(--emerald)" stroke-width="1.1"/>
  <text x="368" y="249" fill="var(--emerald)" font-size="10.5" font-weight="600">写：只有一条写路径</text>
  <text x="368" y="268" fill="var(--ink)" font-size="9.5">Lorekeeper 提取 → Reconciler 验真</text>
  <text x="368" y="284" fill="var(--ink)" font-size="9.5">→ CanonStore 原子提交 → 重建 bible</text>
  <text x="368" y="300" fill="var(--ink-muted)" font-size="9">Writer 与 Critic 只有只读权限</text>
</svg>
```

这张图里有一条容易被忽略的线：**bible 给人看，canon Pack 给模型看**。很多团队让 Writer 直接读「世界圣经 Markdown」，结果是 8K 预算被角色小传挤爆，本章真正需要的「三条待收伏笔 + 上一章尾声」反而没进去。分层在这里不是审美，是**预算分配**。

---

## 三、宪法层：每章都要付费的 18 条小说铁律

小说仓库的根 `AGENTS.md` 只放一类东西：**不遵守就会立刻写错、并且每一章都必须知道**的约束。目标词数是 1,600 以内，平均每条不超过 60 词。

```markdown
# AGENTS.md — 《洛阳雨》创作仓库

本仓库只写这一本书。写作前读 canon/bible/README.md 了解生成视图，
动 canon 前读 canon/schema/README.md。

## 写作铁律

- **canon 只有一个写入口**：只有 `novelctl commit` → `CanonStore.commit_chapter_atomically()`
  能修改 SQLite；Writer、Critic、Skill 一律只读。
- **死人不可复活**：`status='dead'` 的角色出现在正文即视为缺陷，除非本章 `brief.revive` 显式声明
  并附作者批注；否则门禁直接拒绝。
- **断肢、失明、失语等不可逆伤势是硬约束**：初稿前必须查 `characters.status_flags`。
- **一章一个 POV**：POV 由章纲的 `pov` 字段指定，正文不得切换视角；需要切换就拆章。
- **正文不写设定注释**：不要写「（注：青铜符已在第 8 章损毁）」；设定由 canon 负责，正文只叙述。
- **章号单调递增且不可复用**：`chapters/vol-XX/ch-NNN.md`，删除章节要同时回滚 canon。
- **没有章纲不写正文**：`brief` 必须通过 `BriefValidator`；预检失败时先改纲，不要边写边想。
- **交稿前四个门禁必须全绿**：诈尸、AI 套话密度、伏笔孤儿、章纲必需字段。
- **文风问题交给 `deai-polish`**：宪法不列禁用词表，词表在 Skill 的 references 里维护。
- **本书不写「多年以后」式跳跃**：时间线只能前进，跨度 > 7 天必须写过渡章。
- **改名走迁移**：角色改名用 `novelctl rename`，禁止在正文里悄悄换称呼。
- **未出版设定不进正文**：作者脑内的设定若未写入 canon，视为不存在。
- **每章结尾必须留一个可回收的钩子**：钩子写入 `foreshadowing` 表，不写在正文注释里。
- **作者否决的走向写进 notes/rejected/**：避免下一轮规划重新提出。
- **禁止把正文当记忆**：跨章一致性只信 canon，不信「前面某章好像提过」。
- **风格样例只从已定稿章节取**：不得引用被 rollback 的章节。
- **一章只解决一个主要矛盾**：多线并进需要拆成多章，或在纲里标 `parallel`。
- **所有门禁红灯先修因，不许改阈值**：基线只能删除条目，不能新增豁免。

## 改这份文件

宪法改动必须同时改对应的门禁或 Skill，否则视为未完成。
预算：`wc -w` ≤ 1,600，超出先搬去 Skill 或 notes。
```

这 18 条有两个特征值得单独说。

### 1. 每条都指向一个「可执行的动作」，不是一种「审美」

「文笔要克制」是审美，模型读完不知道做什么；「一章一个 POV，由 `brief.pov` 指定」是动作，模型知道去看哪个字段。「设定要一致」是愿望；「跨章一致性只信 canon，不信前面某章好像提过」是**禁止一种具体的错误行为**。

对比 harness 的写法：`Waterfall listeners MUST call next()` 之所以有效，是因为它同时给出了违规形态（returning without it short-circuits the chain）。小说宪法同理——每条铁律最好能配一句「违规长什么样」。

### 2. 宪法不写词表，词表住进 Skill 的 references

「禁止 AI 套话」如果展开成 200 个词的清单，宪法立刻超预算，而且每次改词表都要动宪法。正确做法是：宪法只写一句「文风问题交给 `deai-polish`」，词表放在 `.agents/skills/deai-polish/references/slop-patterns.md`，由 Skill 按需加载。

这正是 harness 里「单一事实源 + 链接」的用法：**宪法负责指路，不负责展开。**

> [!WARNING] 宪法最常见的两种腐烂
> 一是**膨胀**：把卷纲、人物小传、文风示例都塞进来，三万字后宪法变成 6,000 词，每章都在为早已背下来的内容付费。
> 二是**失联**：宪法写「交稿前跑门禁」，但门禁脚本改名了、目录挪了，没人同步。第二种更危险——模型会以为自己检查过了。
> 对策和 harness 一样：宪法设词数上限；每条能机器检查的规则，同一次变更里加门禁，并让门禁在失败信息里回链宪法条目。

---

## 四、程序层：五个 Skill，把「写一章」拆成五次不同的判断

小说创作最容易犯的工程错误，是把「写小说」当成一个 Skill。它不是。它至少是五个判断不同、上下文不同、失败模式也不同的阶段：

| Skill | 何时命中 | 产出 | 明确排除 |
| :--- | :--- | :--- | :--- |
| `chapter-outline` | 有卷纲、要写第 N 章，但还没有章纲 | `ChapterBrief`（POV、地点、时间、节拍、待收伏笔、字数带） | 不写正文；不修改 canon |
| `scene-draft` | 已有通过预检的章纲 | 章节初稿 Markdown | 不做一致性检查；不做文风润色 |
| `continuity-audit` | 有初稿、尚未提交 | 冲突清单（引用原文行号 + canon 字段） | 不改正文；不评价文学质量 |
| `deai-polish` | 初稿已通过一致性检查 | 润色后的正文 + 改动说明 | 不改剧情事实；不新增设定 |
| `chapter-review` | 准备入库前 | 审稿卡（OOC / 节奏 / 逻辑 / 钩子） | 不替代门禁；不给「通过」以外的裁决 |

### 1. 路由描述必须写「什么时候用」和「什么时候别用」

以 `continuity-audit` 为例，它的 frontmatter 是整篇文章里最值得抄的 8 行：

```yaml
---
name: continuity-audit
description: Use when a chapter draft exists and before it is committed — checks the draft
  against canon facts (character status, inventory, location, timeline, active
  foreshadowing) and reports every conflict with the draft line and the canon field.
  Not for prose polishing (use deai-polish) and not for judging literary quality
  (use chapter-review).
---
```

三个要素缺一不可：

1. **触发时机**：「a chapter draft exists and before it is committed」——不是「用于检查一致性」这种主题描述；
2. **检查范围**：列出五类事实，模型据此知道要查什么；
3. **排除条款**：「Not for prose polishing… not for judging literary quality…」——这一句直接消灭了最常见的误路由。

harness 的 22 个 Skill 里，描述带排除从句的比例很高，原因不是洁癖：**当两个 Skill 的描述都只写主题时，模型的命中是随机的**；写清「别用我做什么」，等于给路由器加了负样本。

### 2. 正文只给顺序，细节全部下钻

`continuity-audit` 的 SKILL.md 只有 60 行左右，核心是一张**按成本排序的检查顺序**：

```markdown
# 一致性审查

**这是审查，不是改写。** 只读 `.agents/skills/continuity-audit/references/conflict-taxonomy.md`
当需要判断某条差异算不算冲突时。

## 检查顺序（从最便宜到最贵）

1. **死人 / 重伤**：列出初稿中所有具名角色，对照 `characters.status_flags`。
   任何 `dead` 或 `missing_limb` 与动作描写冲突 → P0。
2. **道具**：初稿中出现的道具名，对照 `inventory` 与 `destroyed_items`。
3. **地点与时间**：本章 `brief.location` / `brief.time`，与初稿叙述比对；
   时间倒退或跨度 > 7 天 → P1。
4. **伏笔**：本章应推进的 `foreshadow_id` 是否出现；未出现 → P1。
5. **称呼**：角色当前称呼是否与 `display_name` 一致；别名是否在 `aliases` 中。

## 报告格式

每条冲突一行：`P0|P1 · ch-NNN:LINE · 初稿原文摘录 · canon 字段=值 · 建议`
没有冲突时输出 `NO CONFLICT`，不要编造问题来显得尽责。

## 不要做的事

- 不要改正文；不要提出「更好的写法」；不要评价节奏与文笔。
- 不要用「可能」「大概」描述冲突——要么给出确切字段，要么不报。
```

注意最后两段。「不要编造问题来显得尽责」和「不要用可能/大概」不是修辞，是在压制一类非常具体的模型行为：审稿模型倾向于多报以显得有用，而多报会让返工预算被噪音吃光。RFC-03 用「连续同错熔断」处理这个问题，Skill 层则用**输出契约**提前约束。

### 3. Skill 之间的依赖写成「REQUIRED BACKGROUND」

`scene-draft` 依赖章纲的字段定义，但它不应该复制一份字段表——那会立刻产生双写。它的开头是：

```markdown
## REQUIRED BACKGROUND

写正文前必须已读：
- `canon/schema/chapter-brief.md`：`ChapterBrief` 的字段与校验规则（唯一事实源）
- 本章 `brief.context_pack_path` 指向的 6K canon Pack（不要自己查库拼上下文）

缺任何一项，停止并报告 `MISSING_BRIEF`，不要凭印象开写。
```

这是 harness 里「REQUIRED BACKGROUND」的用法：**Skill 声明依赖，但不复制依赖的内容**。模型被强制去读唯一事实源，Skill 本身永远只有几十行。

---

## 五、记忆层：用 Note 记住「为什么这样写」，并且把「否掉的走向」也写下来

小说的 canon 记录「发生了什么」，但真正让续写变难的，是**没有记录「为什么不那样写」**。

举一个真实会反复发生的场景：作者在第 9 章决定不让主角拿到完整传承，因为它会提前引爆第 20 章的底牌。三个月后，模型规划第 26 章时，看到主角实力不足、剧情需要推力，于是非常合理地提议：「让他在古墓中得到完整传承」。这个提议在局部是最优解，在全局是灾难——而仓库里没有任何东西告诉它「这条路走过，被否了」。

所以小说仓库的 `.agents/notes/` 不是「剧情梗概」，而是**决策记录**：

| 生命周期 | 小说里的含义 | 例子 |
| :--- | :--- | :--- |
| `proposed/` | 作者和 Agent 讨论中、尚未写进章纲的走向 | 「第三卷让师妹黑化」 |
| `implemented/` | 已写进正文、成为既定事实的**决定**（事实本身在 canon） | 「第 8 章断左臂，换取第 20 章的识破」 |
| `rejected/` | 评估过、明确不采用的走向 | 「让主角在第 9 章获得完整传承」 |
| `archived/` | 整卷完结、决定不再指导后续创作，但保留历史价值 | 「第一卷的叙事视角为何从三人称改为一人称」 |

### 1. 一篇 implemented note 长什么样

```markdown
# Agent Note: 第 8 章让主角失去左臂

Status: implemented

## Problem

第 20 章需要主角在无法拔剑的情况下识破伪装的师父。若他四肢健全，
这场戏只能靠「他忘了带剑」这种廉价巧合成立，读者不会信。

## Decision

第 8 章断左臂，且为不可逆伤势。写入 `characters.status_flags = ['missing_arm_left']`，
后续所有动作描写必须遵守。识破戏改为「用左手残肢试探剑鞘重量」的触觉线索。

## Alternatives considered

**让右臂受伤但可恢复。** 否掉：可恢复的伤势不构成约束，第 20 章仍会回到「拔剑」，
等于没有付出代价。

**让主角失明。** 否掉：第二卷有大量夜战与环境描写依赖视觉，失明会把整卷的
空间叙事改写成听觉叙事，成本远超收益。

**不改身体，改剑。** 否掉：断剑可以被重铸，读者对「失去」的感知弱于身体。

## Consequences

- 所有后续章节的动作描写需要遵守单臂约束；`gate_dead_characters` 同时检查
  `missing_arm_left` 与双手动作。
- 第 12、17 章的武打设计需要重写；已在 RFC-03 的埋雷集里加入两篇单臂违例样本。
- 代价：主角的武力上限被永久压低，第三卷的成长线必须转向「判断力」而非「战力」。
```

这篇 note 的结构和 harness 的 `implemented/` 完全一致：`Problem` 说明动机（第 20 章那场戏需要一个物理约束），`Decision` 是现在时的事实，`Alternatives considered` 记录三个被否掉的方案及原因，`Consequences` 记录代价与后续影响。

关键在 `Alternatives considered`：**它是给未来的模型看的负样本**。没有它，第 26 章的规划器会重新发明「获得传承」这个方案；有了它，规划器在检索到这篇 note 时会看到「否掉：会提前引爆第 20 章底牌」，从而避开。

### 2. 生命周期要跟着卷走，而不是跟着时间走

```svg FIG 02 · 小说仓库里的 Agent Note：从提案到封存，两条出口
<svg viewBox="0 0 680 300" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="nv3-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <rect x="250" y="20" width="180" height="58" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.3"/>
  <text x="340" y="42" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">proposed</text>
  <text x="340" y="60" text-anchor="middle" fill="var(--ink)" font-size="9">剧情提案 · 尚未进章纲</text>
  <text x="340" y="72" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">可以写未来时</text>

  <line x1="330" y1="78" x2="204" y2="122" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv3-arr)"/>
  <line x1="350" y1="78" x2="476" y2="122" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv3-arr)"/>
  <text x="40" y="100" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">写进正文并入库</text>
  <text x="40" y="113" fill="var(--ink-muted)" font-size="8.5">Status: implemented</text>
  <text x="500" y="100" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">评估后不用</text>
  <text x="500" y="113" fill="var(--ink-muted)" font-size="8.5">Status: rejected — 一行理由</text>

  <rect x="104" y="126" width="180" height="62" rx="9" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.3"/>
  <text x="194" y="148" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">implemented</text>
  <text x="194" y="166" text-anchor="middle" fill="var(--ink)" font-size="9">决定已成事实，事实在 canon</text>
  <text x="194" y="181" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">Consequences 写代价</text>

  <rect x="392" y="126" width="180" height="62" rx="9" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.3"/>
  <text x="482" y="148" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">rejected</text>
  <text x="482" y="166" text-anchor="middle" fill="var(--ink)" font-size="9">防止规划器重新提案</text>
  <text x="482" y="181" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">理由写在 Status 行</text>

  <line x1="194" y1="188" x2="194" y2="220" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv3-arr)"/>
  <line x1="482" y1="188" x2="482" y2="220" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#nv3-arr)"/>
  <text x="200" y="208" fill="var(--ink-muted)" font-size="8.5">整卷完结 + 不再指导后续</text>
  <text x="488" y="208" fill="var(--ink-muted)" font-size="8.5">错误不再诱人 → 删除三件套</text>

  <rect x="104" y="224" width="180" height="56" rx="9" fill="var(--bg-subtle)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="194" y="246" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">archived · 封存</text>
  <text x="194" y="264" text-anchor="middle" fill="var(--ink)" font-size="9">冻结，不再当作当前依据</text>
  <text x="194" y="276" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">哈希清单只追加</text>

  <rect x="392" y="224" width="180" height="56" rx="9" fill="none" stroke="var(--ink-muted)" stroke-width="1.2" stroke-dasharray="5 4"/>
  <text x="482" y="246" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">delete</text>
  <text x="482" y="264" text-anchor="middle" fill="var(--ink-muted)" font-size="9">提案、中文、旁车一起删</text>
  <text x="482" y="276" text-anchor="middle" fill="var(--ink-muted)" font-size="8.5">并修复所有入向链接</text>
</svg>
```

三个规则决定了这一层能不能长期用下去：

1. **`implemented/` 里只写「决定」，不写「剧情」**。剧情事实进 canon；note 写的是「为什么让他在第 8 章断臂」以及「这带来什么代价」。一旦 note 开始复述剧情，它就和 canon 形成双写，三个月后必然分叉。
2. **`rejected/` 不是垃圾桶，是负样本库**。只保留那些「还能阻止一次诱人错误」的否决；错误不再诱人就整套删掉，否则记忆层会变成没人读的考古现场。
3. **`archived/` 只封存，不修改**。整卷完结后，把不再指导后续卷的决定封存；封存后不可编辑、不可翻译、不可重排，只能作为历史证据被引用。

> [!INSIGHT] 给模型看的「否决」比给作者看的「回顾」值钱
> 作者写创作复盘，通常会写「我为什么这样写」；但模型最需要的恰恰是反面：「不要这样写，因为会破坏 X」。
> 把「否掉的走向」当成一等公民，等于给每一轮规划预先装好了刹车片。

---

## 六、参考层：世界圣经是投影，不是手稿

小说创作里最经典的腐烂形态，是「世界圣经 Markdown」和「正文」各说各话：正文第 14 章写死了配角，圣经页面还写着「受伤休养」；或者角色在第 27 章改了称呼，人物卡还停留在旧名。

根本原因不是更新不及时，而是**同一个事实有了两个可写的地方**。只要你允许人手改圣经，就一定会分叉。所以参考层要按 harness 的「生成区段」原则来设计：

- **事实源**：`canon/novel.db`（SQLite，6 表）；
- **投影**：`canon/bible/*.md` 由 `novelctl bible build` 从库生成，**禁止手改**；
- **新鲜度门禁**：`gate_bible_freshness` 比对各页面头部的 `generated_from: <db-sha>` 与当前库指纹，不一致即失败。

```text
canon/
├── novel.db
├── schema/
│   ├── README.md                 # 6 表字段与不变量（唯一事实源）
│   └── chapter-brief.md          # ChapterBrief 契约
└── bible/                        # 全部由 novelctl 生成，禁止手改
    ├── README.md                 # generated_from: sha256:…
    ├── characters/lin-mo.md
    ├── locations/luoyang.md
    ├── timeline/vol-01.md
    └── foreshadowing/active.md
```

每个生成页面开头固定三行：

```markdown
<!-- generated_from: sha256:9f2c… -->
<!-- generated_at: 2026-12-11T09:20:31+08:00 -->
<!-- regenerate: novelctl bible build --book luoyang -->
```

这三行是给门禁和模型共读的：门禁解析哈希判断新鲜度；模型读到 `generated_from` 就知道这页不是人写的，不该在这里寻找「作者的意图」。

### 1. 参考层内部还要再分一次家

「角色是什么样」和「角色在哪些章节出现过」是两个不同的问题，混在一页里就会越长越乱：

| 页面 | 回答 | 由谁维护 | 适合谁读 |
| :--- | :--- | :--- | :--- |
| `bible/characters/<id>.md` | 当前状态：身份、伤势、持有物、关系、称呼 | 生成（canon 投影） | 作者、审稿人、需要查证的 Agent |
| `canon/schema/README.md` | 字段定义、状态机、不变量 | 手写（受预算管） | 实现者、写门禁的人 |
| `chapters/vol-XX/ch-NNN.md` | 正文 | 写作流程产出 | 读者 |
| `.agents/notes/` | 为什么这样决定 | 作者与 Agent | 规划器、审稿人 |

`bible/characters/lin-mo.md` 只写现在：

```markdown
<!-- generated_from: sha256:9f2c… -->
# 林默

- 当前状态：`alive`，左臂自肘部以下缺失（自第 8 章）
- 位置：洛阳，城南客栈
- 持有：青铜符残片（第 11 章损毁后剩余一角）
- 关系：与师父陈渡关系紧张；欠苏九一条命
- 当前称呼：林默（苏九称「林公子」，陈渡称「阿默」）
- 待收伏笔：`fs-014` 残片的来历（已放置 6 章未回收）
```

这一页里没有任何「他曾经……后来……」的历史叙事。历史在 Git 和 notes 里，不在角色卡里。模型读这一页，得到的是**此刻可执行的约束**：不能双手拔剑、不能用完整青铜符、称呼要和场景里的说话人对上。

> [!WARNING] 不要让 bible 变成第二个「设定笔记」
> 一旦允许作者往角色卡里写「人物小传」「创作灵感」「未采用设定」，它就从投影退化成手稿，新鲜度门禁立刻失效。
> 判断标准很简单：**删库重建后，这一行还能自动生成吗？** 不能，就说明它不该在这一层。

---

## 七、模具层：四张卡把「写一章」变成填空题

模具固定的是**产出的形状**，不是思考过程。小说仓库只需要四张卡：

| 卡 | 用在哪一步 | 固定什么 | 不固定什么 |
| :--- | :--- | :--- | :--- |
| `chapter-brief.md` | 章纲 | POV、地点、时间、字数带、节拍（3–5 个）、待收伏笔 id | 具体场景怎么演 |
| `scene-card.md` | 单场景初稿 | 目标、障碍、转折、出口钩子、出场角色 id | 对话内容、意象选择 |
| `critique-card.md` | 盲审 | 五维评分、P0/P1 问题、引用原文、修改建议 | 替作者重写 |
| `foreshadow-entry.md` | 伏笔台账 | id、放置章、预期回收窗口、回收条件 | 具体怎么回收 |

### 1. 章纲卡：让 `BriefValidator` 能检查，而不是让模型自由发挥

`templates/chapter-brief.md`：

```markdown
---
chapter: 13
volume: 1
pov: lin-mo
location: luoyang/chengnan-inn
time: "day 24, dusk"
word_target: 3200        # 允许 2800–3600
beats: 4
foreshadow_ids: [fs-014, fs-021]
revive: []               # 本章允许复活的角色，必须为空或附作者批注
---

## 本章目标

林默用残片换取进入城南密道的资格。

## 节拍

1. 客栈对峙：陈渡索要残片，林默拒绝。
2. 交换：苏九提出以消息换残片一角。
3. 代价：林默暴露左臂残缺，被对方看见。
4. 钩子：密道入口出现不属于这个时代的纹样 → `fs-021`。
```

这张卡的每一个字段都对应 `BriefValidator` 的一条硬检查：

| 字段 | 检查 | 失败动作 |
| :--- | :--- | :--- |
| `pov` | 必须是 `characters` 中存在的 id，且不是 `dead` | 拒绝出纲 |
| `location` | 必须是 `locations` 中的 id | 拒绝出纲 |
| `time` | 必须晚于上一章，跨度 ≤ 7 天 | 拒绝出纲 |
| `word_target` | 在卷级字数带的 ±15% 内 | 拒绝出纲 |
| `beats` | 3–5 个，每个 ≤ 120 字 | 拒绝出纲 |
| `foreshadow_ids` | 必须存在于台账且状态为 `active` | 拒绝出纲 |
| `revive` | 非空时必须带作者批注 | 挂起等作者 |

注意最后两行：预检不是「提醒」，是**在动笔前拒绝**。RFC-02 的 `BriefValidator` 之所以值钱，就是因为它把「这一章根本不该这么写」的判断，从写完 3,000 字之后提前到写之前。

### 2. 模具也要有预算

`chapter-brief.md` 的模板正文不超过 30 行，`critique-card.md` 不超过 40 行。理由和 harness 的字数预算一样：模具太长，模型会把「填卡」当成任务本身，产出漂亮但空洞的章纲。

---

## 八、门禁层：把「穿帮」交给代码，把「乏味」留给人

小说门禁和代码门禁的边界要划得比想象中更狠。**门禁只回答能机械判定的问题。** 下面 6 道里，前 4 道在交稿前跑，后 2 道分别在出纲与提交时跑。

| 门禁 | 检查 | 成本 | 红灯后 |
| :--- | :--- | :--- | :--- |
| `gate_dead_characters` | 初稿具名角色 ∩ `dead` / `missing_limb`，与动作描写冲突 | 毫秒 | 阻断提交 |
| `gate_slop_density` | AI 套话词表命中密度 > 阈值（每千字 2 次） | 毫秒 | 阻断提交 |
| `gate_foreshadow_orphans` | `active` 伏笔放置超过 8 章未推进 | 毫秒 | 警告 + 写入待办 |
| `gate_bible_freshness` | bible 页面 `generated_from` 与库指纹一致 | 毫秒 | 阻断提交 |
| `gate_brief_fields` | 章纲必需字段齐全、id 可解析 | 毫秒 | 拒绝出纲 |
| `gate_chapter_numbering` | 章号单调、无复用、目录与 canon 一致 | 毫秒 | 阻断提交 |

### 1. 诈尸门禁：确定性检查长什么样

```python
# scripts/gates/gate_dead_characters.py
import re, sqlite3, sys

ACTION_VERBS = re.compile(r"(双手|双臂|抱|捧|握住|拔出|扶起|拱手|作揖)")
NAME_RE = re.compile(r"林默|陈渡|苏九")  # 由 bible 生成，勿手改

def main(draft_path: str, db_path: str) -> int:
    text = open(draft_path, encoding="utf-8").read()
    db = sqlite3.connect(db_path)
    rows = db.execute(
        "select name, status_flags from characters where status_flags != '[]'"
    ).fetchall()
    problems = []
    for name, flags in rows:
        if "missing_arm_left" in flags:
            for m in re.finditer(name + r".{0,12}(" + ACTION_VERBS.pattern + ")", text):
                problems.append((name, m.group(0)))
        if "dead" in flags and name in text:
            problems.append((name, "dead character appears"))
    for name, snippet in problems:
        print(f"P0 {name}: {snippet}")
    return 1 if problems else 0
```

这个脚本只有 25 行，但它拦住的是最贵的一类错误：**第 22 章让断臂角色双手推门**。这类错误一旦进正文，就要么改正文、要么回滚 canon，两种修复都远超 25 行的成本。

### 2. 套话门禁：基线只能减，不能增

`gate_slop_density` 的规则设计与 harness 的 `no-unknown-casts` 同构：

- 词表在 `.agents/skills/deai-polish/references/slop-patterns.md`，由 `deai-polish` 维护；
- 门禁只读词表，不内置；
- 已定稿章节的命中是**历史遗留**，记入 `scripts/gates/slop-baseline.json`，按章号与次数登记；
- 基线只能删除条目或降低次数；评审必须拒绝新增条目、上调次数；
- 新章命中超阈值 → 阻断。

为什么用基线而不是「全仓库零容忍」？因为要求一次性改完 12 万字不现实，而允许「整体豁免」又会让新债务顶替旧债务。基线把债务**精确定位到章**，并且只允许变少——这正是 harness 里「按文件或按总数设豁免都不行」的原因。

### 3. 门禁必须自述盲区

`chapter-review` 的结尾固定一段：

> 本门禁建立的是「没有未登记的穿帮」，不建立「这一章好看」。
> 它不检查：节奏是否拖沓、对话是否像人话、意象是否陈词滥调、情绪转折是否有说服力。
> 这些交给盲审与作者。绿灯不等于可发表。

同理，`gate_slop_density` 只能说「套话密度低于阈值」，不能证明文风好；阈值调低会误杀正常比喻，调高会放过套话。**把边界写进门禁旁边，是在制度上承认「机器只能管一部分」。**

> [!WARNING] 最常见的一种门禁误用：用门禁卡文笔
> 有团队把「句子长度方差」「形容词密度」「比喻新颖度」也做成门禁，结果模型开始写一种「为了通过检查」的句子——短句堆积、形容词清零、比喻绝迹。
> 这是 Goodhart 定律的教科书案例。门禁的职责是**排除硬伤**，不是**定义好文笔**。好文笔只有一个裁判：读过很多小说的人。

---

## 九、把两者接起来：一次章节会话实际加载了什么

分层的最终检验标准不是「目录整齐」，而是**一次真实的章节会话，上下文里到底有什么**。以第 13 章为例：

| 阶段 | 加载内容 | 约合 token | 为什么是这些 |
| :--- | ---: | ---: | :--- |
| 会话开始 | 宪法（1,600 词）+ 5 条 Skill 描述 | ~2,600 | 每章都需要的硬约束与路由表 |
| `chapter-outline` 命中 | 该 Skill 正文 60 行 + `templates/chapter-brief.md` | ~900 | 出纲只需要形状与检查项 |
| 章纲预检 | `brief` 本身 + `BriefValidator` 输出 | ~700 | 模型只需要看错误码与修复建议 |
| `scene-draft` 命中 | 该 Skill 正文 + 6K canon Pack + 2 段风格样例 | ~7,600 | 写作需要事实与语感，不需要全量 bible |
| `gate_*` 四连 | 无（纯代码） | 0 | 硬伤不该消耗推理预算 |
| `chapter-review` 命中 | 干净上下文 + 初稿 + 审稿卡 | ~4,200 | 换上下文是为了消灭自写自夸 |
| `continuity-audit` | 初稿 + canon 字段子集 | ~3,400 | 只比对，不创作 |
| 提交后 | Lorekeeper 提取 → Reconciler 验真 | ~1,500 | 只处理本章 diff |

把这张表和 RFC-01 的「8K 上下文预算」放在一起看，会发现两者是同一件事的两面：**RFC 解决「怎么裁到 8K」，分层解决「哪 8K 该进来」**。

```svg FIG 03 · 第 13 章会话的上下文构成：常驻部分只占 12%
<svg viewBox="0 0 680 250" fill="none" xmlns="http://www.w3.org/2000/svg">
  <text x="24" y="24" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">TOKENS PER PHASE · 单章约 21K，其中 88% 是阶段性的</text>

  <rect x="24" y="40" width="120" height="22" rx="4" fill="var(--cobalt)"/>
  <text x="154" y="56" fill="var(--ink)" font-size="10">常驻：宪法 + Skill 目录</text>
  <text x="404" y="56" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">2,600</text>

  <rect x="24" y="72" width="74" height="22" rx="4" fill="var(--accent)"/>
  <text x="108" y="88" fill="var(--ink)" font-size="10">出纲 + 章纲预检</text>
  <text x="404" y="88" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">1,600</text>

  <rect x="24" y="104" width="350" height="22" rx="4" fill="var(--accent)"/>
  <text x="38" y="120" fill="var(--bg)" font-size="10" font-weight="600">写作：6K canon Pack + 风格样例</text>
  <text x="404" y="120" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">7,600</text>

  <rect x="24" y="136" width="194" height="22" rx="4" fill="var(--emerald)"/>
  <text x="228" y="152" fill="var(--ink)" font-size="10">盲审（全新上下文）</text>
  <text x="404" y="152" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">4,200</text>

  <rect x="24" y="168" width="157" height="22" rx="4" fill="var(--emerald)"/>
  <text x="191" y="184" fill="var(--ink)" font-size="10">一致性对账</text>
  <text x="404" y="184" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">3,400</text>

  <rect x="24" y="200" width="69" height="22" rx="4" fill="var(--amber)"/>
  <text x="103" y="216" fill="var(--ink)" font-size="10">书记官提取</text>
  <text x="404" y="216" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">1,500</text>

  <line x1="560" y1="38" x2="560" y2="224" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="3 3"/>
  <text x="572" y="60" fill="var(--ink-muted)" font-size="9">任何时刻</text>
  <text x="572" y="74" fill="var(--ink-muted)" font-size="9">都只装</text>
  <text x="572" y="88" fill="var(--ink-muted)" font-size="9">当前阶段</text>
  <text x="572" y="102" fill="var(--ink-muted)" font-size="9">需要的那</text>
  <text x="572" y="116" fill="var(--ink-muted)" font-size="9">一份材料</text>
</svg>
```

### 四个坑，每个都交过学费

1. **把文风偏好写进宪法**：宪法从 1,600 涨到 4,000 词，每章多付 3,000 token，而文风只在润色时需要。→ 文风进 `deai-polish/references/`。
2. **让 note 记录剧情事实**：note 和 canon 双写，三个月后角色卡和 note 说两套。→ note 只写 why 与代价，事实只进库。
3. **让门禁卡文笔**：模型开始写「检查器友好」的句子。→ 门禁只管硬伤，好文笔交给盲审。
4. **Skill 描述互相撞车**：`deai-polish` 和 `chapter-review` 都写「提升质量」，模型随机命中。→ 每个描述都带排除条款与明确产出。

---

## 十、四周落地：把现有小说 Agent 改造成知识分层仓库

不需要重写 RFC-01 到 05 的任何代码。改造只发生在**知识层**，四周足够：

| 周 | 动作 | 验收 |
| :--- | :--- | :--- |
| 第 1 周 | 写宪法（18 条以内）；把 canon 写入口收窄到 `CanonStore`；上线 4 个门禁 | 故意让断臂角色双手推门，门禁必须红 |
| 第 2 周 | 写 3 个 Skill：`chapter-outline` / `scene-draft` / `continuity-audit`；上线章纲模板与 `BriefValidator` | 给一个缺 `pov` 的纲，预检必须拒绝 |
| 第 3 周 | 建 notes 生命周期；把过去被否掉的 5 个走向补写成 `rejected/` 三件套 | 规划器检索到否决记录后，不再重提同一方案 |
| 第 4 周 | 把 bible 改成生成物 + 新鲜度门禁；接入 20 篇埋雷章节 | 手改 bible 后门禁红；埋雷集拦截率 100% |

最后给一份最小自检清单，可以直接贴进 `AGENTS.md` 的附录：

- [ ] 宪法 ≤ 1,600 词，每条规则 1–3 行，并指向唯一住所；
- [ ] canon 只有一个写入口，Writer / Critic / Skill 全部只读；
- [ ] 每个 Skill 的 description 写清**触发时机、产出、排除项**；
- [ ] 文风词表、伏笔台账、章纲字段各自只有一个家；
- [ ] 每一条能机器检查的规则，都有同名门禁，且基线只减不增；
- [ ] 每个门禁都写清它**证明不了什么**；
- [ ] `rejected/` 里至少有一条「还能阻止未来错误」的否决；
- [ ] bible 删库后可重建，且没有任何一行需要手写。

拆到这里，其实可以回到最开始那个问题：为什么 99% 的 AI 小说 Agent 在第 15 章写崩？

不是因为模型不会写小说，而是因为**到第 15 章时，它已经不知道该信谁了**：信正文里的记忆、信某个 3,000 词 Prompt 的残片、信上一轮对话里的印象。知识分层做的唯一一件事，就是把「该信谁」变成仓库结构的一部分——宪法管约束，Skill 管流程，Note 管理由，canon 管事实，bible 管查询，门禁管下限。

> **写作是模型的事；让模型在正确的时刻读到正确的那一页，是你的事。**

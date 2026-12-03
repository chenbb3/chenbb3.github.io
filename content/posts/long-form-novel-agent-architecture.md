> [!NOTE] 设计基石与工程详设系列导航
> 本文为 **《长篇小说 Agent 架构与工程详设系列》总纲**，基于 [《用 Gemini Neon 4 构建可靠 AI Agent》](#/post/reliable-agents-gemini-neon-4) 的核心方法论落地百万字长篇小说创作系统。若你是准备直接动手编码的工程师或 Coding Agent，请按顺序阅读以下 **5 篇可直接施工的模块 RFC 详设**：
> - **[RFC-01 · 世界圣经数据库、版本快照与四层记忆引擎](#/post/novel-spec-01-canon-memory-engine)**（6 表 SQLite DDL、幂等提交、级联回滚与 8K 裁剪）
> - **[RFC-02 · 卷纲图编排、总编剧规划器与 HITL 状态机](#/post/novel-spec-02-graph-architect-hitl)**（FSM 拓扑、`BriefValidator` 预检与 4 种 `resume` 事件）
> - **[RFC-03 · 执笔作家、L1 代码门禁与 L2 独立审稿循环](#/post/novel-spec-03-writer-guards-critic-loop)**（上下文物理隔离、反 AI 味引擎与 Best-Draft Selector）
> - **[RFC-04 · 设定书记官、事实提取与一致性对账引擎](#/post/novel-spec-04-lorekeeper-canon-reconciler)**（原文引证验真、三态冲突裁决与异步向量队列）
> - **[RFC-05 · 30 章长程评测、埋雷反向测试与 `novelctl` CLI](#/post/novel-spec-05-evals-observability-cli)**（JSONL Trace、20 篇埋雷测试、双盲 A/B 与 CLI 退出码）

---

## 一、第一性原理：为什么 99% 的 AI 小说 Agent 在第 15 章写崩？

让大模型写一个抓人的第 1 章只需要一段还不错的 Prompt；但让它连载 100 章、写完 30 万字且**设定不穿帮、伏笔能回收、人设不崩塌、文笔不退化成“AI 味流水账”**，本质上是一道极其硬核的分布式状态机与上下文工程难题。

绝大多数开源或自研的小说 Agent 撑不过第 15 章，死因高度趋同：

1. **把上下文当无限硬盘（Context Rot）**：把前 30 章正文硬塞进上下文或一股脑塞进单一向量库，导致注意力严重稀释——角色第 8 章断臂或阵亡，第 22 章又完好无损地端起茶杯。
2. **用自然语言祈求“记住精确事实”**：靠 Prompt 嘱咐模型“注意时间线与道具”，但自回归模型天生不擅长做跨 50 章的精确账本核算。
3. **同上下文自写自夸与 AI 味坍缩（AI Slop）**：让生成正文的同一个上下文给自己打分，模型永远自我感觉良好，满屏充斥着“嘴角勾起一抹不易察觉的弧度”“眼底闪过一丝复杂的光芒”“仿佛空气都凝固了”。
4. **单循环企图一步登天**：缺少卷级/章级图编排，也没有在关键剧情拐点应用层挂起等待人类作者拍板的机制，一旦第 12 章跑偏，后面 20 章全盘报废。

严格落实 **“凡是代码能 100% 保证准确的地方，绝不求模型准确”** 的铁律：

$$
\begin{aligned}
\text{Novel Agent} =\;& \text{Model} + \text{Canon State} + \text{Graph Pipeline} \\
&+ \text{Bounded Loop} + \text{Independent Critic} + \text{Literary Evals}
\end{aligned}
$$

| 创作环节 | 负责执行者 | 工程分工依据 |
| :--- | :--- | :--- |
| **角色生死、伤势、位置、道具、时间轴、伏笔账本** | **确定性代码 + SQLite/Postgres** | 客观事实必须强一致存储与事务更新，零容忍模型遗忘 |
| **字数红线、死亡角色防诈尸、AI 套话密度、句式重复度** | **L1 确定性代码门禁** | 毫秒级、零 Token 成本拦截 80% 低级硬伤 |
| **人物心理张力、冲突节拍、潜台词、场景意象与文笔** | **Gemini Neon 4** | 把昂贵的推理与创作算力全部留给文学性与叙事张力 |
| **卷纲 → 章纲 → 并发装填 → 写作 → 双门禁 → 事务入库** | **图工作流（Graph Workflow）** | 强制必经节点、支持高危剧情持久化挂起与按章回滚 |
| **单章草稿打磨与针对性返工** | **有界精修循环（Bounded Loop）** | 硬预算（`max_iter=3`）+ 独立毒舌审稿人 + 连续同错熔断 |

---

## 二、生产级系统架构全景

整套系统采用 **宏观图编排 + 并发上下文装配 + 单章有界打磨 + 独立审稿 + 事务级世界观入库** 的五段式生产拓扑，并在核心创作节点周围布设 **Learn / Guard / Review / Score** 四层防护体系：

```svg FIG 01 · 百万字长篇小说创作 Agent 生产级系统架构全景
<svg viewBox="0 0 680 392" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="nv-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="nv-arr1a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Row 1: Author Intent -> Architect -> HITL Gate -->
  <rect x="18" y="16" width="128" height="46" rx="8" fill="var(--ink)"/>
  <text x="82" y="37" text-anchor="middle" fill="var(--bg)" font-size="11.5" font-weight="600">作者立项 / 指令</text>
  <text x="82" y="52" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="9" opacity="0.8">Premise &amp; Beat</text>

  <line x1="146" y1="39" x2="174" y2="39" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr1)"/>

  <rect x="180" y="16" width="188" height="46" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="274" y="36" text-anchor="middle" fill="var(--cobalt)" font-size="11.5" font-weight="600">总编剧 Architect</text>
  <text x="274" y="52" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">卷纲 / 章节细纲 / 伏笔调度表</text>

  <line x1="368" y1="39" x2="396" y2="39" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#nv-arr1a)"/>

  <rect x="402" y="16" width="260" height="46" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="532" y="36" text-anchor="middle" fill="var(--amber)" font-size="11.5" font-weight="600">关键拐点人工审批 (HITL 挂起)</text>
  <text x="532" y="52" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">卷纲定稿 / 主角退场 / 重大反转必须作者确认</text>

  <!-- Connector down to Row 2 -->
  <path d="M 532 62 L 532 82 L 94 82 L 94 98" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr1)"/>

  <!-- Row 2: Parallel Context Assembly -> Writer -> Guards + Critic -->
  <rect x="18" y="104" width="152" height="92" rx="9" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="94" y="125" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">FAN-OUT 装填器</text>
  <text x="30" y="145" fill="var(--ink-secondary)" font-size="10">• SQL 登场角色状态</text>
  <text x="30" y="162" fill="var(--ink-secondary)" font-size="10">• 活跃待收伏笔清单</text>
  <text x="30" y="179" fill="var(--ink-secondary)" font-size="10">• 近 2 章尾声 + 风格样例</text>

  <line x1="170" y1="150" x2="196" y2="150" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#nv-arr1a)"/>

  <rect x="202" y="104" width="156" height="92" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.5"/>
  <text x="280" y="126" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">SCENE WRITER</text>
  <text x="280" y="147" text-anchor="middle" fill="var(--ink)" font-size="12.5" font-weight="600">执笔作家节点</text>
  <text x="280" y="167" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Gemini Neon 4 仅吃</text>
  <text x="280" y="182" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">≤ 8K 高信噪比上下文</text>

  <line x1="358" y1="150" x2="384" y2="150" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#nv-arr1)"/>

  <rect x="390" y="104" width="272" height="92" rx="9" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="526" y="125" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">DUAL GATE · 确定性护栏 + 独立毒舌审稿</text>
  <rect x="404" y="135" width="118" height="48" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="463" y="155" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">L1 代码护栏</text>
  <text x="463" y="172" text-anchor="middle" fill="var(--ink-muted)" font-size="9">字数/诈尸/AI套话</text>
  <rect x="532" y="135" width="118" height="48" rx="6" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="591" y="155" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="600">L2 独立审稿人</text>
  <text x="591" y="172" text-anchor="middle" fill="var(--ink-muted)" font-size="9">OOC/节奏/逻辑盲审</text>

  <!-- Revision loop arrow -->
  <path d="M 526 196 L 526 218 L 280 218 L 280 202" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#nv-arr1a)"/>
  <text x="403" y="212" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9">有界精修循环（≤ 3 轮，超预算升级作者）</text>

  <!-- Pass down to Commit Layer -->
  <line x1="600" y1="196" x2="600" y2="246" stroke="var(--emerald)" stroke-width="1.5" marker-end="url(#nv-arr1)"/>
  <text x="612" y="232" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9">PASS</text>

  <!-- Row 3: Canon Commit & Four Memory Stores -->
  <rect x="18" y="252" width="644" height="72" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="34" y="272" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">CANON COMMIT &amp; MEMORY LAYER · 设定书记官事务落库（幂等章号提交）</text>

  <rect x="32" y="282" width="144" height="32" rx="6" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="104" y="302" text-anchor="middle" fill="var(--cobalt)" font-size="10.5" font-weight="600">SQL 圣经状态同步写</text>

  <rect x="188" y="282" width="144" height="32" rx="6" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="260" y="302" text-anchor="middle" fill="var(--ink)" font-size="10.5">伏笔账本状态流转</text>

  <rect x="344" y="282" width="148" height="32" rx="6" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="418" y="302" text-anchor="middle" fill="var(--ink)" font-size="10.5">向量风格记忆异步写</text>

  <rect x="504" y="282" width="144" height="32" rx="6" fill="var(--bg-subtle)" stroke="var(--emerald)"/>
  <text x="576" y="302" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="600">Git 章节正文落盘</text>

  <!-- Bottom Observability & Eval Bar -->
  <rect x="18" y="340" width="644" height="38" rx="8" fill="var(--ink)"/>
  <text x="340" y="363" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="10.5">TRACE &amp; LITERARY EVALS · 全章追踪 · 连续性回归 · AI 味指数监控 · 单章 Token 成本台账</text>
</svg>
```

---

## 三、数据基石：可执行 SQL 世界圣经库与四层记忆设计

长篇小说成败的 70% 取决于**状态建模**。严格遵循“不把所有记忆塞进同一个向量库”原则，我们将小说记忆拆为四层：

| 记忆层级 | 小说领域存放内容 | 存储介质 | 读写策略 |
| :--- | :--- | :--- | :--- |
| **1. 会话工作台（Session State）** | 本章细纲、当前场景草稿 v1/v2、审稿批注 | 内存 / JSON | 仅单章生命周期内读写，定稿即归档清空 |
| **2. 世界圣经库（Structured Canon）** | 角色状态机（含**知识边界**）、时间轴、道具、伏笔账本 | **SQLite / PostgreSQL** | **精确主键查询；审过即同步事务写入** |
| **3. 风格与意象库（Semantic Memory）** | 人物口癖样本、高光情绪段落、环境意象 | **向量库（Chroma / pgvector）** | 相似度按需召回；**异步后台提取，绝不阻塞主链** |
| **4. 原始制品库（Raw Artifacts）** | 定稿 Markdown、版本 Diff、角色立绘、EPUB 导出 | **Git + 本地/对象存储** | 显式文件路径引用，支持任意章节一键回滚 |

```svg FIG 02 · 世界圣经库核心实体关系（ER）与伏笔状态机流转图
<svg viewBox="0 0 680 286" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="nv-arr2a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="nv-arr2c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Top Row: 3 Core Tables -->
  <rect x="18" y="16" width="198" height="142" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <rect x="18" y="16" width="198" height="28" rx="8" fill="var(--cobalt-soft)"/>
  <text x="30" y="34" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">TABLE · characters</text>
  <text x="30" y="60" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9.5">PK char_id / name / aliases</text>
  <text x="30" y="77" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">status: alive|dead|missing</text>
  <text x="30" y="94" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">location / timeline_day</text>
  <text x="30" y="111" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">injuries[] / inventory[]</text>
  <text x="30" y="128" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5">knowledge_boundary[]</text>
  <text x="30" y="145" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">voice_profile / last_ch</text>

  <rect x="240" y="16" width="200" height="142" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <rect x="240" y="16" width="200" height="28" rx="8" fill="var(--bg-subtle)"/>
  <text x="252" y="34" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">TABLE · chapters</text>
  <text x="252" y="60" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9.5">PK chapter_id (幂等键)</text>
  <text x="252" y="77" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">volume_no / story_day</text>
  <text x="252" y="94" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">state: DRAFT|WAIT|COMMIT</text>
  <text x="252" y="111" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">brief_json / md_path</text>
  <text x="252" y="128" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">word_count / slop_score</text>
  <text x="252" y="145" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">cost_usd / git_sha</text>

  <rect x="464" y="16" width="198" height="142" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.3"/>
  <rect x="464" y="16" width="198" height="28" rx="8" fill="var(--emerald-soft)"/>
  <text x="476" y="34" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">TABLE · canon_commits</text>
  <text x="476" y="60" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9.5">PK commit_id / chapter_id</text>
  <text x="476" y="77" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">idempotency_key (UNIQUE)</text>
  <text x="476" y="94" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">before_snapshot_json</text>
  <text x="476" y="111" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="9.5">diff_payload_json</text>
  <text x="476" y="128" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9.5">支持按 chapter_id 回滚</text>
  <text x="476" y="145" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">created_at / actor</text>

  <line x1="216" y1="88" x2="236" y2="88" stroke="var(--ink-muted)" stroke-width="1.3" stroke-dasharray="3 2"/>
  <line x1="440" y1="88" x2="460" y2="88" stroke="var(--ink-muted)" stroke-width="1.3" stroke-dasharray="3 2"/>

  <!-- Bottom Box: Foreshadowing State Machine -->
  <rect x="18" y="176" width="644" height="94" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="34" y="198" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">TABLE · foreshadowing（伏笔账本状态机：防止埋坑不填）</text>

  <rect x="34" y="212" width="118" height="42" rx="7" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="93" y="231" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">PLANTED</text>
  <text x="93" y="246" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">第 N 章埋下线索</text>

  <line x1="152" y1="233" x2="188" y2="233" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr2a)"/>

  <rect x="194" y="212" width="124" height="42" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="256" y="231" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">HINTED</text>
  <text x="256" y="246" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">中段二次轻呼应</text>

  <line x1="318" y1="233" x2="354" y2="233" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr2a)"/>

  <rect x="360" y="212" width="126" height="42" rx="7" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="423" y="231" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">PAYOFF</text>
  <text x="423" y="246" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">窗口内高潮回收</text>

  <line x1="486" y1="233" x2="520" y2="233" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="3 2" marker-end="url(#nv-arr2c)"/>

  <rect x="526" y="212" width="120" height="42" rx="7" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="586" y="231" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">OVERDUE 告警</text>
  <text x="586" y="246" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">超 due_ch 强制提醒</text>
</svg>
```

### 1. 可直接执行的 SQLite 建表脚本（`migrations/001_canon_schema.sql`）

```sql
CREATE TABLE IF NOT EXISTS chapters (
    chapter_id       INTEGER PRIMARY KEY,
    volume_no        INTEGER NOT NULL DEFAULT 1,
    title            TEXT NOT NULL,
    story_day        INTEGER NOT NULL,
    state            TEXT NOT NULL CHECK (state IN ('DRAFTING','REVIEWING','WAITING_AUTHOR','COMMITTED')),
    brief_json       TEXT NOT NULL,
    md_path          TEXT,
    summary_text     TEXT,
    word_count       INTEGER DEFAULT 0,
    slop_hits        INTEGER DEFAULT 0,
    cost_usd         REAL DEFAULT 0.0,
    git_sha          TEXT,
    updated_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS characters (
    char_id            TEXT PRIMARY KEY,
    name               TEXT NOT NULL,
    aliases_json       TEXT NOT NULL DEFAULT '[]',
    status             TEXT NOT NULL CHECK (status IN ('alive','dead','missing','retired')),
    died_chapter       INTEGER,
    location           TEXT NOT NULL,
    timeline_day       INTEGER NOT NULL,
    injuries_json      TEXT NOT NULL DEFAULT '[]',
    inventory_json     TEXT NOT NULL DEFAULT '[]',
    knowledge_json     TEXT NOT NULL DEFAULT '[]',  -- 显式知识边界，防上帝视角剧透
    voice_profile      TEXT NOT NULL,
    last_updated_ch    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS foreshadowing (
    hook_id            TEXT PRIMARY KEY,
    summary            TEXT NOT NULL,
    planted_chapter    INTEGER NOT NULL,
    due_start_chapter  INTEGER NOT NULL,
    due_end_chapter    INTEGER NOT NULL,
    status             TEXT NOT NULL CHECK (status IN ('PLANTED','HINTED','PAYOFF','DROPPED')),
    payoff_chapter     INTEGER,
    payoff_requirement TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS canon_commits (
    commit_id            INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id           INTEGER NOT NULL,
    idempotency_key      TEXT NOT NULL UNIQUE,
    before_snapshot_json TEXT NOT NULL,             -- 回滚锚点：提交前完整状态快照
    diff_payload_json    TEXT NOT NULL,
    created_at           TEXT NOT NULL
);
```

### 2. 单章 8K Token Context Pack 预算分配（防上下文腐化）

无论整本书写到第 10 章还是第 300 章，执笔作家每次看到的上下文体积必须被**硬锁定在 8,000 Token 以内**，并通过并发 Fan-out 装填器精准拼装：

```svg FIG 03 · 单章 8K Token Context Pack 预算切分与静态前缀 KV-Cache 布局
<svg viewBox="0 0 680 198" fill="none" xmlns="http://www.w3.org/2000/svg">
  <text x="20" y="24" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">CHAPTER CONTEXT PACK BUDGET · TOTAL ≤ 8,000 TOKENS（按变更频率从左到右排列吃满 KV-Cache）</text>

  <!-- Stacked Horizontal Bar (Total width = 640px from x=20 to 660) -->
  <!-- 15% = 96px -->
  <rect x="20" y="38" width="96" height="44" rx="5" fill="var(--ink)"/>
  <text x="68" y="57" text-anchor="middle" fill="var(--bg)" font-size="10" font-weight="600">风格宪章</text>
  <text x="68" y="72" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="9" opacity="0.8">1.2K (15%)</text>

  <!-- 20% = 128px -->
  <rect x="120" y="38" width="128" height="44" rx="5" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="184" y="57" text-anchor="middle" fill="var(--cobalt)" font-size="10" font-weight="600">登场角色 SQL 状态</text>
  <text x="184" y="72" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">1.6K (20%)</text>

  <!-- 12% = 76px -->
  <rect x="252" y="38" width="76" height="44" rx="5" fill="var(--amber-soft)" stroke="var(--amber)"/>
  <text x="290" y="57" text-anchor="middle" fill="var(--amber)" font-size="10" font-weight="600">到期伏笔</text>
  <text x="290" y="72" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">1.0K</text>

  <!-- 18% = 116px -->
  <rect x="332" y="38" width="116" height="44" rx="5" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="390" y="57" text-anchor="middle" fill="var(--ink)" font-size="10" font-weight="600">本章细纲 Beats</text>
  <text x="390" y="72" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">1.4K (18%)</text>

  <!-- 23% = 148px -->
  <rect x="452" y="38" width="148" height="44" rx="5" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="526" y="57" text-anchor="middle" fill="var(--emerald)" font-size="10" font-weight="600">前 1 章尾声原文</text>
  <text x="526" y="72" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">1.8K (23%)</text>

  <!-- 12% = 56px -->
  <rect x="604" y="38" width="56" height="44" rx="5" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="632" y="57" text-anchor="middle" fill="var(--accent)" font-size="9.5" font-weight="600">语感</text>
  <text x="632" y="72" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">1.0K</text>

  <!-- Cache prefix bracket -->
  <line x1="20" y1="96" x2="248" y2="96" stroke="var(--cobalt)" stroke-width="1.6"/>
  <text x="134" y="112" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="9.5">高稳定前缀（同卷高命中 KV-Cache）</text>

  <line x1="252" y1="96" x2="660" y2="96" stroke="var(--accent)" stroke-width="1.6" stroke-dasharray="4 3"/>
  <text x="456" y="112" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5">每章动态装载区（按出场角色与到期伏笔精准切片）</text>

  <!-- 3 Golden Rules Strip -->
  <rect x="20" y="130" width="640" height="54" rx="8" fill="var(--bg-elevated)" stroke="var(--border)"/>
  <text x="34" y="151" fill="var(--ink)" font-size="11" font-weight="600">装填三条硬规则：</text>
  <text x="148" y="151" fill="var(--ink-secondary)" font-size="10.5">① 未在本章登场的角色档案一律不装入；② 上一章保留末尾 800 字原文承接情绪，更早章节仅用 100 字摘要；</text>
  <text x="34" y="171" fill="var(--ink-secondary)" font-size="10.5">③ 向量库仅召回 2–3 段“高光文风/对话样例”，绝不拿向量检索代替 SQL 查事实！</text>
</svg>
```

---

## 四、核心可执行代码实现（四大关键工程模块）

以下四段代码构成可直接运行的最小引擎骨架，已包含并行取数、确定性反 AI 味门禁、有界循环熔断、幂等事务落库与章节回滚逻辑。

### 模块 1：并发上下文装填器（`app/memory/context_packer.py`）

```python
import asyncio
import json
import sqlite3
from pathlib import Path


async def build_chapter_context_pack(
    db_path: str,
    chapter_id: int,
    brief: dict,
    vector_store,
) -> dict:
    """并发 Fan-out 装配单章最小高信噪比上下文包（严格控制 <= 8K tokens）"""
    cast_ids = brief["cast_character_ids"]

    async def load_cast_canon():
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        placeholders = ",".join("?" for _ in cast_ids)
        rows = conn.execute(
            f"SELECT * FROM characters WHERE char_id IN ({placeholders})",
            cast_ids,
        ).fetchall()
        dead_rows = conn.execute(
            "SELECT name, aliases_json, died_chapter FROM characters WHERE status = 'dead'"
        ).fetchall()
        conn.close()
        return [dict(r) for r in rows], [dict(r) for r in dead_rows]

    async def load_due_hooks():
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            """
            SELECT hook_id, summary, planted_chapter, due_end_chapter, payoff_requirement
            FROM foreshadowing
            WHERE status IN ('PLANTED', 'HINTED')
              AND due_start_chapter <= ?
            ORDER BY due_end_chapter ASC
            LIMIT 6
            """,
            (chapter_id,),
        ).fetchall()
        conn.close()
        return [dict(r) for r in rows]

    async def load_prev_tail():
        if chapter_id <= 1:
            return {"tail_prose": "", "recent_summaries": []}
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        prev = conn.execute(
            "SELECT md_path FROM chapters WHERE chapter_id = ? AND state = 'COMMITTED'",
            (chapter_id - 1,),
        ).fetchone()
        recent = conn.execute(
            "SELECT chapter_id, title, summary_text FROM chapters "
            "WHERE chapter_id < ? AND state = 'COMMITTED' ORDER BY chapter_id DESC LIMIT 3",
            (chapter_id,),
        ).fetchall()
        conn.close()
        tail = ""
        if prev and prev["md_path"] and Path(prev["md_path"]).exists():
            tail = Path(prev["md_path"]).read_text(encoding="utf-8")[-900:]
        return {"tail_prose": tail, "recent_summaries": [dict(r) for r in reversed(recent)]}

    async def load_style_samples():
        return await vector_store.search_style_exemplars(
            query=brief["scene_mood"],
            cast_ids=cast_ids,
            top_k=3,
        )

    (cast_canon, dead_roster), due_hooks, prev_ctx, style_samples = await asyncio.gather(
        load_cast_canon(), load_due_hooks(), load_prev_tail(), load_style_samples()
    )

    return {
        "chapter_id": chapter_id,
        "brief": brief,
        "cast_canon": cast_canon,
        "dead_roster": dead_roster,
        "due_foreshadowing": due_hooks,
        "previous_tail": prev_ctx["tail_prose"],
        "recent_summaries": prev_ctx["recent_summaries"],
        "style_exemplars": style_samples,
    }
```

### 模块 2：L1 确定性代码护栏与“反 AI 味”引擎（`app/guards/l1_guards.py`）

```python
import json
import re
import statistics
from dataclasses import dataclass, field

# 高频中文 AI 味陈词滥调词典（可随团队审美持续扩充）
AI_SLOP_PATTERNS = [
    r"嘴角勾起一抹不易察觉的弧度",
    r"眼底闪过一丝(?:复杂|不易察觉|冷冽|戏谑)",
    r"仿佛(?:时间|空气|世界)在这一刻(?:静止|凝固)",
    r"深吸一口气，(?:强压下|试图平复)",
    r"空气中弥漫着一种(?:难以言喻|微妙|诡异)的",
    r"心中涌起一股(?:莫名|难以名状)的",
    r"不知过了多久",
    r"话音未落",
]

# 回忆语境白名单：若已死角色仅出现在回忆/墓碑语境中，不判诈尸
MEMORY_CONTEXT_WORDS = ("回忆", "想起", "梦里", "生前", "遗物", "墓碑", "当年", "祭奠")


@dataclass
class GuardResult:
    passed: bool
    errors: list[dict] = field(default_factory=list)
    metrics: dict = field(default_factory=dict)

    def signature(self) -> str:
        return "|".join(sorted(e["code"] for e in self.errors))


def run_l1_novel_guards(
    draft: str,
    dead_roster: list[dict],
    word_range: tuple[int, int] = (2800, 4200),
    max_slop_hits: int = 2,
) -> GuardResult:
    errors = []
    clean_chars = len(re.sub(r"\s+", "", draft))

    # 1. 字数硬区间校验
    if not (word_range[0] <= clean_chars <= word_range[1]):
        errors.append({
            "code": "WORD_COUNT_OUT_OF_RANGE",
            "detail": f"当前正文字数 {clean_chars}，要求区间 {word_range[0]}~{word_range[1]}。",
        })

    # 2. 死亡角色防“诈尸”校验
    for dead in dead_roster:
        names = [dead["name"]] + json.loads(dead.get("aliases_json") or "[]")
        for n in names:
            if not n:
                continue
            for m in re.finditer(re.escape(n), draft):
                snippet = draft[max(0, m.start() - 25): m.end() + 25]
                if not any(w in snippet for w in MEMORY_CONTEXT_WORDS):
                    errors.append({
                        "code": f"DEAD_CHAR_RESURRECTION:{dead['name']}",
                        "detail": f"已于第 {dead['died_chapter']} 章死亡的角色「{n}」出现在非回忆语境：「{snippet}」",
                    })
                    break

    # 3. 高频 AI 套话密度检测
    slop_matches = []
    for pat in AI_SLOP_PATTERNS:
        slop_matches.extend(re.findall(pat, draft))
    if len(slop_matches) > max_slop_hits:
        errors.append({
            "code": "AI_SLOP_DENSITY_EXCEEDED",
            "detail": f"命中 {len(slop_matches)} 处 AI 套话（上限 {max_slop_hits}）：{slop_matches[:5]}",
        })

    # 4. 句长节奏变异度（Burstiness）检测，防止全篇匀速排比流水账
    sentences = [s.strip() for s in re.split(r"[。！？!?]", draft) if len(s.strip()) > 2]
    std_len = statistics.pstdev([len(s) for s in sentences]) if len(sentences) >= 10 else 10.0
    if std_len < 6.5:
        errors.append({
            "code": "LOW_SENTENCE_BURSTINESS",
            "detail": f"句长标准差仅 {std_len:.1f}（过低），行文过于机械平均，请增加长短句错落。",
        })

    return GuardResult(
        passed=len(errors) == 0,
        errors=errors,
        metrics={"word_count": clean_chars, "slop_hits": len(slop_matches), "burstiness_std": round(std_len, 2)},
    )
```

### 模块 3：单章有界精修循环 + 熔断（`app/workflows/chapter_loop.py`）

```svg FIG 04 · 单章有界创作精修循环（L1 确定性代码护栏 + L2 独立审稿 + 熔断升级作者）
<svg viewBox="0 0 680 250" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="nv-arr3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="nv-arr3a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
    <marker id="nv-arr3e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--emerald)"/>
    </marker>
  </defs>

  <!-- Step 1: Writer -->
  <rect x="18" y="34" width="114" height="48" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="75" y="55" text-anchor="middle" fill="var(--accent)" font-size="11.5" font-weight="600">执笔起草/精修</text>
  <text x="75" y="71" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Scene Writer</text>

  <line x1="132" y1="58" x2="156" y2="58" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr3)"/>

  <!-- Step 2: L1 Deterministic Guard -->
  <rect x="162" y="34" width="142" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.4"/>
  <text x="233" y="55" text-anchor="middle" fill="var(--cobalt)" font-size="11.5" font-weight="600">L1 确定性代码门禁</text>
  <text x="233" y="71" text-anchor="middle" fill="var(--ink-muted)" font-size="9">字数 · 诈尸 · AI套话 · 节奏</text>

  <line x1="304" y1="58" x2="328" y2="58" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr3)"/>

  <!-- Step 3: L2 Independent Critic -->
  <rect x="334" y="34" width="146" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="407" y="55" text-anchor="middle" fill="var(--emerald)" font-size="11.5" font-weight="600">L2 独立毒舌审稿人</text>
  <text x="407" y="71" text-anchor="middle" fill="var(--ink-muted)" font-size="9">新上下文盲审 OOC/张力</text>

  <!-- Pass Exit -->
  <line x1="480" y1="58" x2="544" y2="58" stroke="var(--emerald)" stroke-width="1.6" marker-end="url(#nv-arr3e)"/>
  <text x="512" y="50" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9.5">PASS</text>
  <rect x="550" y="34" width="112" height="48" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="606" y="55" text-anchor="middle" fill="var(--emerald)" font-size="11.5" font-weight="600">定稿原子入库</text>
  <text x="606" y="71" text-anchor="middle" fill="var(--ink-muted)" font-size="9">SQL + Git 提交</text>

  <!-- Fail down to Circuit Breaker -->
  <line x1="233" y1="82" x2="233" y2="128" stroke="var(--ink-muted)" stroke-width="1.3" stroke-dasharray="3 3"/>
  <line x1="407" y1="82" x2="407" y2="128" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr3)"/>
  <text x="418" y="108" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9">BLOCKING ISSUES</text>

  <!-- Circuit Breaker -->
  <rect x="210" y="134" width="278" height="52" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="349" y="155" text-anchor="middle" fill="var(--amber)" font-size="11.5" font-weight="600">预算与熔断控制器 Circuit Breaker</text>
  <text x="349" y="173" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.8">max_iter=3 · max_cost · repeat_same_issue ≥ 2</text>

  <!-- Loop back -->
  <path d="M 210 160 L 75 160 L 75 88" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#nv-arr3a)"/>
  <text x="142" y="151" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9">带批注精准重写</text>

  <!-- Escalate to Author -->
  <line x1="488" y1="160" x2="544" y2="160" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#nv-arr3a)"/>
  <rect x="550" y="136" width="112" height="48" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="606" y="157" text-anchor="middle" fill="var(--accent)" font-size="11.5" font-weight="600">挂起交由作者</text>
  <text x="606" y="173" text-anchor="middle" fill="var(--ink-muted)" font-size="9">WAIT_AUTHOR</text>

  <!-- Footer Note -->
  <rect x="18" y="204" width="644" height="32" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="340" y="224" text-anchor="middle" fill="var(--ink-secondary)" font-size="10.5">关键成本杠杆：L1 代码门禁未过直接打回重写，不消耗 L2 审稿人 Token；连续 2 次触发同错立即熔断交由人类</text>
</svg>
```

```python
async def run_chapter_pipeline(chapter_id: int, brief: dict, budget: dict, deps):
    # 0. 高风险剧情检查：若本章涉及核心角色死亡/重大反转，先应用层挂起待作者拍板
    if brief.get("has_irreversible_plot_twist") and not brief.get("author_approved"):
        return deps.state_store.suspend_chapter(
            chapter_id, reason="IRREVERSIBLE_PLOT_TWIST_NEEDS_APPROVAL", payload=brief
        )

    pack = await build_chapter_context_pack(deps.db_path, chapter_id, brief, deps.vector_store)
    revision_notes, last_sig, repeat_fail = [], None, 0

    for attempt in range(1, budget["max_iterations"] + 1):
        draft, cost = await deps.writer.write(pack, revision_notes=revision_notes)
        deps.tracer.record(chapter_id, attempt, "writer", cost)

        # L1：零 LLM 成本确定性代码护栏
        l1 = run_l1_novel_guards(draft, pack["dead_roster"])
        if not l1.passed:
            sig = l1.signature()
            repeat_fail = repeat_fail + 1 if sig == last_sig else 1
            last_sig = sig
            revision_notes.append({"stage": "L1_CODE_GUARD", "issues": l1.errors})
            if repeat_fail >= 2 or deps.tracer.chapter_cost(chapter_id) >= budget["max_cost_usd"]:
                break
            continue

        # L2：干净独立上下文的毒舌总编盲审
        verdict, c_cost = await deps.critic.review(brief=brief, canon=pack["cast_canon"], draft=draft)
        deps.tracer.record(chapter_id, attempt, "critic", c_cost)

        if verdict["verdict"] == "pass":
            canon_diff = await deps.lorekeeper.extract_diff(chapter_id, draft, pack["cast_canon"])
            return deps.canon_repo.commit_atomically(
                chapter_id=chapter_id,
                draft=draft,
                canon_diff=canon_diff,
                metrics=l1.metrics,
                idempotency_key=f"book:{deps.book_id}:ch:{chapter_id}:v{attempt}",
            )

        revision_notes.append({"stage": "L2_CRITIC", "issues": verdict["blocking_issues"]})
        if deps.tracer.chapter_cost(chapter_id) >= budget["max_cost_usd"]:
            break

    # 预算耗尽或反复犯错：持久化当前最佳草稿与审稿历史，挂起等待作者决策
    return deps.state_store.suspend_chapter(
        chapter_id, reason="BUDGET_EXHAUSTED_OR_REPEATED_FAILURE", payload={"notes": revision_notes}
    )
```

### 模块 4：人类作者在环（HITL）挂起与章节级联回滚机制

写长篇小说经常出现一个极其真实的需求：**写到第 15 章时，人类作者灵光一闪，决定改写第 12 章的结局！** 如果没有快照回滚机制，SQL 圣经库里已经混入了第 13–15 章的脏状态，整本书直接废掉。

借助 `canon_commits.before_snapshot_json`，我们可以像 Git 一样实现**章节级状态时光机**：

```svg FIG 05 · 人类作者在环（HITL）持久化挂起、事件唤醒与章节级联回滚状态机
<svg viewBox="0 0 680 218" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="nv-arr5" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="nv-arr5a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Normal HITL Flow -->
  <rect x="18" y="24" width="124" height="46" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="80" y="45" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">触发高危拐点</text>
  <text x="80" y="60" text-anchor="middle" fill="var(--ink-muted)" font-size="9">主角退场/卷纲定稿</text>

  <line x1="142" y1="47" x2="174" y2="47" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#nv-arr5a)"/>

  <rect x="174" y="24" width="150" height="46" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="249" y="45" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">WAITING_AUTHOR</text>
  <text x="249" y="60" text-anchor="middle" fill="var(--ink-muted)" font-size="9">持久化挂起（零资源空转）</text>

  <line x1="324" y1="47" x2="380" y2="47" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr5)"/>
  <text x="352" y="37" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.5">resume()</text>

  <rect x="384" y="24" width="128" height="46" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="448" y="45" text-anchor="middle" fill="var(--cobalt)" font-size="11" font-weight="600">注入作者批注</text>
  <text x="448" y="60" text-anchor="middle" fill="var(--ink-muted)" font-size="9">批准 / 改纲 / 接管</text>

  <line x1="512" y1="47" x2="544" y2="47" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr5)"/>

  <rect x="550" y="24" width="112" height="46" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="606" y="45" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="600">继续流水线</text>
  <text x="606" y="60" text-anchor="middle" fill="var(--ink-muted)" font-size="9">事务提交入库</text>

  <!-- Rollback Bar -->
  <rect x="18" y="100" width="644" height="100" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-dasharray="4 3"/>
  <text x="34" y="122" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">CASCADE ROLLBACK · 作者修改历史章节（如改写 Ch.12）时的状态时光机</text>

  <rect x="34" y="138" width="136" height="44" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="102" y="157" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">1. 读取 Ch.12 快照</text>
  <text x="102" y="172" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.8">before_snapshot</text>

  <line x1="170" y1="160" x2="196" y2="160" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#nv-arr5a)"/>

  <rect x="202" y="138" width="144" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="274" y="157" text-anchor="middle" fill="var(--accent)" font-size="10.5" font-weight="600">2. 还原 SQL 圣经库</text>
  <text x="274" y="172" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Ch.13+ 标为 STALE</text>

  <line x1="346" y1="160" x2="372" y2="160" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr5)"/>

  <rect x="378" y="138" width="134" height="44" rx="7" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="445" y="157" text-anchor="middle" fill="var(--cobalt)" font-size="10.5" font-weight="600">3. 重跑 Ch.12 入库</text>
  <text x="445" y="172" text-anchor="middle" fill="var(--ink-muted)" font-size="9">生成新时间线分支</text>

  <line x1="512" y1="160" x2="538" y2="160" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#nv-arr5)"/>

  <rect x="544" y="138" width="104" height="44" rx="7" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="596" y="157" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="600">4. 续写新主线</text>
  <text x="596" y="172" text-anchor="middle" fill="var(--ink-muted)" font-size="9">零状态污染</text>
</svg>
```

---

## 五、四份可直接复用的生产级 System Prompt 模板

四名专家严格隔离职责，所有结构化交接均须在应用层做 JSON Schema 校验：

### 1. 总编剧（`prompts/architect.md`）

```markdown
# Role
你是长篇小说总编剧（Architect）。只负责规划章节冲突节拍、视角人物与伏笔调度，严禁撰写正文。

# Hard Rules
1. 只能使用圣经库中确认存活且地理位置可达的角色。
2. 若存在即将超期的伏笔（due_end_chapter <= current_chapter + 2），必须在本章安排呼应或回收。
3. 涉及主角死亡、核心阵营叛变或颠覆世界观的设定变更，必须标记 `has_irreversible_plot_twist: true`。

# Output JSON Contract
{
  "chapter_id": 13,
  "pov_character": "char_lin_mo",
  "story_day": 14,
  "cast_character_ids": ["char_lin_mo", "char_innkeeper"],
  "scene_mood": "雨夜茶楼暗流涌动、试探与反试探",
  "beats": [
    "场景1：林默带伤入茶楼，察觉掌柜袖口暗卫刺青（呼应 hook_007）",
    "场景2：双方借斟茶试探密信下落，冲突在茶杯碎裂瞬间爆发",
    "场景3：章末留钩子——门外马蹄声骤停，来者竟是失踪的二师兄"
  ],
  "foreshadowing_actions": [{ "hook_id": "hook_007", "action": "HINT" }],
  "has_irreversible_plot_twist": false
}
```

### 2. 执笔作家（`prompts/writer.md`）

```markdown
# Role
你是中文长篇小说执笔作家（Scene Writer）。只依据传入的 Context Pack 创作本章正文。

# Hard Craft Rules
1. 严格遵守 `cast_canon` 的伤势、持有物品与 `knowledge_boundary`：角色绝不能说出超出其已知范围的秘密。
2. 遵循 Show, Don't Tell：用动作细节、环境感官与潜台词传达情绪，禁止总结式心理说教。
3. 禁用高频 AI 套话（如“嘴角勾起一抹弧度”“眼底闪过一丝复杂”“仿佛空气凝固”）。
4. 严格贴合每个角色的 `voice_profile` 说话，避免所有人物变成同一种播音腔。
5. 若传入了 `revision_notes`，必须逐条定点修复，不得推倒破坏原本优秀的段落。
```

### 3. 独立毒舌审稿人（`prompts/critic.md`）

```markdown
# Role
你是独立审稿主编（Independent Critic）。你未参与正文撰写，严禁替作家辩护，也严禁直接代写修改。

# Review Checklist (逐条独立审查)
1. 连续性：角色伤势、道具、时间地点是否与 `canon` 100% 吻合？
2. 知识边界：是否有角色泄露了其当前不该知道的信息？
3. 人设与语感（OOC）：对话是否符合 `voice_profile`？
4. 叙事张力：是否完成了 `brief.beats` 的所有冲突推进？章末是否有读下去的钩子？

# Output JSON Contract
{
  "verdict": "pass | revise",
  "blocking_issues": [
    { "category": "continuity | knowledge_leak | ooc | pacing", "location": "第X段", "evidence": "原句证据与具体矛盾点" }
  ],
  "non_blocking_suggestions": []
}
```

### 4. 设定书记官（`prompts/lorekeeper.md`）

```markdown
# Role
你是设定书记官（Lorekeeper）。仅从已过审的正文里提取**明确发生**的世界状态变更，绝不脑补未写出的推论。

# Output JSON Contract
{
  "chapter_summary": "100字以内客观剧情摘要",
  "character_updates": [
    { "char_id": "char_lin_mo", "location": "城南破庙", "add_inventory": [], "remove_inventory": ["密信（未拆封）"], "add_knowledge": ["茶楼掌柜是暗卫眼线"] }
  ],
  "foreshadowing_updates": [{ "hook_id": "hook_007", "new_status": "HINTED" }],
  "new_foreshadowing": []
}
```

---

## 六、成本经济学与六阶段落地路线图

很多人担心“多专家 + 独立审稿”会不会写一本书贵到离谱。实际上，通过 **≤ 8K Context Pack 硬截断 + KV-Cache 前缀锁死 + L1 零成本代码门禁拦截 + 轻量模型跑书记官**，写一本 **30 万字（100 章）长篇小说** 的算力账本非常可控：

| 环节（按单章 ~3,500 字、平均返工 1.4 轮测算） | 模型层级建议 | 单章预估 Token | 百章（30 万字）成本占比 |
| :--- | :--- | :--- | :--- |
| **总编剧出细纲（Architect）** | 前沿推理模型 | ~6K in / 1K out | ~10% |
| **执笔作家正文生成（Writer × 1.4 轮）** | 前沿文笔模型 | ~11K in / 5K out | ~52% |
| **L1 确定性代码护栏（字数/诈尸/套话）** | **纯 Python 代码** | **0 Token** | **0%**（却省掉约 35% 无效审稿） |
| **独立审稿人（Critic × 1.2 轮）** | 高逻辑推理模型 | ~10K in / 1K out | ~28% |
| **设定书记官 + 异步向量提取（Lorekeeper）** | 高性价比快模型 | ~6K in / 1K out | ~10% |

```svg FIG 06 · 长篇小说创作 Agent 六阶段务实落地路线图
<svg viewBox="0 0 680 250" fill="none" xmlns="http://www.w3.org/2000/svg">
  <!-- Row 1 -->
  <rect x="16" y="16" width="204" height="102" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="30" y="38" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 01 · 单章基线</text>
  <text x="30" y="58" fill="var(--ink-secondary)" font-size="10.5">• 固定大纲 + 执笔作家单轮出稿</text>
  <text x="30" y="75" fill="var(--ink-secondary)" font-size="10.5">• 上线 L1 字数与 AI 套话门禁</text>
  <text x="30" y="92" fill="var(--ink-secondary)" font-size="10.5">• 建 15 篇风格评测样章</text>

  <rect x="238" y="16" width="204" height="102" rx="9" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="252" y="38" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 02 · 世界圣经库</text>
  <text x="252" y="58" fill="var(--ink-secondary)" font-size="10.5">• 落地 SQLite 4 表 + 伏笔账本</text>
  <text x="252" y="75" fill="var(--ink-secondary)" font-size="10.5">• 设定书记官完章事务提取 Diff</text>
  <text x="252" y="92" fill="var(--ink-secondary)" font-size="10.5">• 死亡角色防诈尸硬校验上线</text>

  <rect x="460" y="16" width="204" height="102" rx="9" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="474" y="38" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 03 · 有界精修环</text>
  <text x="474" y="58" fill="var(--ink-secondary)" font-size="10.5">• 独立上下文毒舌审稿人</text>
  <text x="474" y="75" fill="var(--ink-secondary)" font-size="10.5">• max_iter=3 + 同错熔断控制</text>
  <text x="474" y="92" fill="var(--ink-secondary)" font-size="10.5">• 埋雷章节反向测试审稿人</text>

  <!-- Row 2 -->
  <rect x="16" y="134" width="204" height="102" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="30" y="156" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 04 · 图编排与回滚</text>
  <text x="30" y="176" fill="var(--ink-secondary)" font-size="10.5">• 卷纲 → 章纲 → 并发装填图</text>
  <text x="30" y="193" fill="var(--ink-secondary)" font-size="10.5">• 重大反转应用层持久化挂起</text>
  <text x="30" y="210" fill="var(--ink-secondary)" font-size="10.5">• canon_commits 时光机回滚</text>

  <rect x="238" y="134" width="204" height="102" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="252" y="156" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 05 · 风格语义记忆</text>
  <text x="252" y="176" fill="var(--ink-secondary)" font-size="10.5">• 异步提取人物口癖与高光场景</text>
  <text x="252" y="193" fill="var(--ink-secondary)" font-size="10.5">• 角色知识边界防上帝视角剧透</text>
  <text x="252" y="210" fill="var(--ink-secondary)" font-size="10.5">• 作者可随时手动编辑圣经记忆</text>

  <rect x="460" y="134" width="204" height="102" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="474" y="156" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 06 · 30 章长程压测</text>
  <text x="474" y="176" fill="var(--ink)" font-size="10.5">• 自动化连跑 30 章连续性基准</text>
  <text x="474" y="193" fill="var(--ink)" font-size="10.5">• 盲评 A/B 对比版本文笔升级</text>
  <text x="474" y="210" fill="var(--ink)" font-size="10.5">• 返工率、AI 味与成本监控</text>
</svg>
```

---

## 七、专属长程评测与 10 分钟本地 Quickstart

### 1. 用“埋雷章节”反向测试你的审稿系统

在正式开书前，先准备 20 篇人工故意注入硬伤的坏章节（`evals/poisoned_chapters/`）跑一遍 `L1 + L2` 门禁：
- 5 篇：已死配角在非回忆语境复活（要求 L1 100% 拦截）；
- 5 篇：角色说出超出 `knowledge_boundary` 的秘密（要求 L2 100% 拦截）；
- 5 篇：塞满 8 句高频 AI 套话与机械排比句（要求 L1 100% 拦截）；
- 5 篇：高冷角色突然 OOC 变成话痨说教机（要求 L2 100% 拦截）。

### 2. 本地跑通最小原型（CLI 工作流）

```bash
# 1. 初始化一本书的 SQLite 世界圣经库与 Git 制品目录
python cli.py init-book --slug rain-over-luoyang --schema migrations/001_canon_schema.sql

# 2. 反向验证门禁（确保 L1 代码护栏与 L2 审稿人不会放水）
python cli.py eval-guards --suite evals/poisoned_chapters/

# 3. 生成第 1 章细纲（触发 HITL 确认）
python cli.py plan-chapter --book rain-over-luoyang --chapter 1

# 4. 作者审批细纲后，启动单章并发装填 + 有界精修循环 + 事务入库
python cli.py approve-and-write --book rain-over-luoyang --chapter 1 --max-iter 3

# 5. 如需修改第 12 章，一键回滚圣经状态到 Ch.12 之前并重开分支
python cli.py rollback --book rain-over-luoyang --to-before-chapter 12
```

---

## 八、长篇小说 Agent 架构自检清单（可直接勾选）

- [ ] 精确设定（生死/伤势/位置/时间线/道具/伏笔）已落入 SQLite/Postgres，绝未全部塞进向量库
- [ ] 执笔作家每章 Context Pack 硬预算 ≤ 8K Token，未登场角色档案绝不混入上下文
- [ ] 角色档案包含 `knowledge_boundary`（知识边界），并已纳入独立审稿人必查项
- [ ] L1 确定性代码门禁在审稿前自动拦截字数违规、死亡角色诈尸、AI 套话密度与低句长变异度
- [ ] 审稿人运行在完全独立的新上下文中，强制输出结构化 `blocking_issues`，绝不同上下文自夸
- [ ] 单章精修循环具备硬预算（`max_iterations=3`、单章成本上限、连续同错熔断）与挂起通道
- [ ] 卷纲定稿、核心角色退场与重大反转在应用层真正挂起状态（`WAITING_AUTHOR`），等待作者唤醒
- [ ] 完稿入库带有 `idempotency_key` 与 `before_snapshot_json`，支持任意章节级联回滚重写
- [ ] 审稿系统已通过 20 篇“人为埋雷的坏章节”反向测试，已知硬伤拦截率 100%
- [ ] 已跑过至少 20–30 章连续生成压测，长程事实冲突 = 0、到期伏笔回收率 ≥ 90%

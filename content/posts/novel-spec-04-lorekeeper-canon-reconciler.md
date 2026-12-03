> [!NOTE] 长篇小说 Agent 工程详设系列 · RFC-04
> **所属系列**：[总纲 · 架构蓝图](#/post/long-form-novel-agent-architecture) → [01 记忆与圣经引擎](#/post/novel-spec-01-canon-memory-engine) → [02 图编排与总编剧](#/post/novel-spec-02-graph-architect-hitl) → [03 执笔、门禁与审稿循环](#/post/novel-spec-03-writer-guards-critic-loop) → **【04 书记官与一致性对账】** → [05 评测、追踪与 CLI](#/post/novel-spec-05-evals-observability-cli)
> **目标读者**：实现完稿事实提取、原文引证验真、冲突对账与异步向量索引的工程师或 Coding Agent。

---

## 1. 为什么完稿提取比写正文更容易“悄悄污染整本书”？

在长篇连载中，一个极其隐蔽的灾难源头发生在**章节定稿入库的那一秒**：如果负责更新世界圣经的 LLM（书记官）出现了轻微幻觉——比如把正文里一句“林默险些丢了青铜符”误提取成 `remove_inventory: ["青铜符"]`，或者把角色一句反话当真写进了 `status: "dead"`——这个错误就会被永久写进 SQL 数据库，并在后续 50 章里引发连锁设定雪崩！

因此，RFC-04 的核心设计哲学是：**绝不让 LLM 提取的 `CanonDiff` 直接落库，必须经过纯确定性代码编写的 `CanonReconciler`（一致性对账引擎）逐条验真！**

### 负责交付的文件路径

```text
app/reconcile/
  __init__.py
  lorekeeper.py           # Stage 1：调用高性价比模型抽取带原文引证的 CanonDiffProposal
  reconciler.py           # Stage 2：纯确定性对账器（原文存在性 + 物品守恒 + 冲突分级）
  semantic_worker.py      # Stage 3：后台异步消费队列，提炼语感切片与高光描写写入向量库
tests/reconcile/
  test_reconciler.py      # 伪造引证拦截、冲突转人工、静默合并单测
  test_semantic_worker.py # 异步队列重试、降级与回滚清理单测
```

---

## 2. 两阶段提取与原文引证对账流水线

```svg FIG 01 · 完稿后“抽取 → 原文引证验真 → 冲突分级 → 双轨落库”全链路
<svg viewBox="0 0 680 232" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s4-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s4-arr1a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
    <marker id="s4-arr1e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--emerald)"/>
    </marker>
  </defs>

  <!-- Stage 1 -->
  <rect x="18" y="28" width="146" height="62" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="91" y="51" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">STAGE 1 · EXTRACT</text>
  <text x="91" y="69" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">Lorekeeper 抽取</text>
  <text x="91" y="83" text-anchor="middle" fill="var(--ink-muted)" font-size="9">强制每条附 evidence_quote</text>

  <line x1="164" y1="59" x2="196" y2="59" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s4-arr1)"/>

  <!-- Stage 2 -->
  <rect x="202" y="18" width="212" height="82" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="308" y="40" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">STAGE 2 · RECONCILER (纯代码)</text>
  <text x="216" y="60" fill="var(--ink)" font-size="10">1. 原文子串校验：quote 必须在正文中</text>
  <text x="216" y="76" fill="var(--ink)" font-size="10">2. 物理守恒：移除物品须已持有</text>
  <text x="216" y="92" fill="var(--ink)" font-size="10">3. 突变拦截：非计划死亡阻断人工</text>

  <!-- Outputs from Stage 2 -->
  <line x1="414" y1="44" x2="454" y2="44" stroke="var(--emerald)" stroke-width="1.5" marker-end="url(#s4-arr1e)"/>
  <text x="434" y="36" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="8.5">CLEAN</text>
  <rect x="460" y="20" width="184" height="48" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="552" y="41" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="600">CanonStore 事务提交</text>
  <text x="552" y="57" text-anchor="middle" fill="var(--ink-muted)" font-size="9">同步写 SQL + Git 归档</text>

  <path d="M 414 78 L 438 78 L 438 126 L 454 126" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s4-arr1a)"/>
  <text x="428" y="112" text-anchor="end" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="8.5">CONFLICT</text>
  <rect x="460" y="102" width="184" height="48" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="552" y="123" text-anchor="middle" fill="var(--amber)" font-size="11" font-weight="600">挂起人工裁决对账单</text>
  <text x="552" y="139" text-anchor="middle" fill="var(--ink-muted)" font-size="9">严禁静默覆盖圣经库</text>

  <!-- Stage 3 Async (routed cleanly outside amber box along right edge) -->
  <path d="M 644 44 L 664 44 L 664 164 L 552 164 L 552 172" stroke="var(--emerald)" stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#s4-arr1e)"/>
  <rect x="18" y="176" width="644" height="42" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="340" y="201" text-anchor="middle" fill="var(--ink-secondary)" font-family="JetBrains Mono, monospace" font-size="10">STAGE 3 · ASYNC SEMANTIC WORKER：后台提炼人物金句、情绪段落与伏笔语义向量（失败自动指数退避重试）</text>
</svg>
```

---

## 3. 原文引证验真与三态冲突裁决（`app/reconcile/reconciler.py`）

每一条事实变更都必须在代码层过三关，并归入**三态裁决矩阵**：

| 裁决级别 | 触发条件示例 | 系统处理动作 |
| :--- | :--- | :--- |
| **`AUTO_MERGE`（自动合并）** | 原文引证精确命中正文 + 满足所有不变量（如常规地点移动、新增已知秘密、常规物品拾取） | 直接进入 `CanonStore.commit_chapter_atomically()` |
| **`DROP_WITH_WARN`（丢弃并告警）** | 某条次要关系/摘要引证在正文中找不到匹配子串（疑似书记官脑补） | 自动剔除该条不可信补丁，记录 `HALLUCINATED_PATCH_DROPPED` 告警，不污染主库 |
| **`BLOCK_FOR_HUMAN`（硬阻断转人工）** | 正文出现细纲未计划的角色死亡、主角关键信物莫名消失、或时间线冲突 | 拒绝入库并生成结构化对账单，挂起等待作者确认“以正文为准”还是“修正文” |

### 可执行对账器核心代码

```python
import re
from dataclasses import dataclass, field
from app.memory.models import CanonDiff


def normalize_for_quote_match(text: str) -> str:
    """去除空白与中英文标点差异，避免因全角/半角引号导致误判"""
    return re.sub(r"[\s，。！？、“”‘’\"'；：,.!?;:（）()]+", "", text)


@dataclass
class ReconcileDecision:
    status: str  # "AUTO_MERGE" | "BLOCK_FOR_HUMAN"
    accepted_diff: CanonDiff
    dropped_warnings: list[dict] = field(default_factory=list)
    blocking_conflicts: list[dict] = field(default_factory=list)


def reconcile_canon_diff(
    draft_md: str,
    proposal: CanonDiff,
    planned_deaths: set[str],
    current_characters: dict[str, dict],
) -> ReconcileDecision:
    norm_body = normalize_for_quote_match(draft_md)
    accepted_patches = []
    warnings, conflicts = [], []

    for patch in proposal.character_patches:
        # 1. 原文引证验真：杜绝书记官凭空脑补事实
        norm_quote = normalize_for_quote_match(patch.evidence_quote)
        if len(norm_quote) < 6 or norm_quote not in norm_body:
            warnings.append({
                "code": "QUOTE_NOT_FOUND_IN_DRAFT",
                "char_id": patch.char_id,
                "quote": patch.evidence_quote,
            })
            continue

        # 2. 意外死亡硬阻断：细纲没计划写死，正文却写死了 → 必须人工裁决
        if patch.status == "dead" and patch.char_id not in planned_deaths:
            conflicts.append({
                "code": "UNPLANNED_CHARACTER_DEATH",
                "char_id": patch.char_id,
                "quote": patch.evidence_quote,
            })
            continue

        # 3. 角色必须已建档
        if patch.char_id not in current_characters:
            conflicts.append({"code": "UNREGISTERED_CHARACTER", "char_id": patch.char_id})
            continue

        accepted_patches.append(patch)

    clean_diff = proposal.model_copy(update={"character_patches": accepted_patches})
    status = "BLOCK_FOR_HUMAN" if conflicts else "AUTO_MERGE"
    return ReconcileDecision(
        status=status,
        accepted_diff=clean_diff,
        dropped_warnings=warnings,
        blocking_conflicts=conflicts,
    )
```

---

## 4. 异步语义索引队列（`app/reconcile/semantic_worker.py`）

为了保证完章提交延迟稳定在毫秒级，同时支持回滚时清除脏向量，语义索引层采用 **SQLite 本地任务队列表 `semantic_jobs` + 独立后台消费协程**：

```svg FIG 02 · 非阻塞异步语义索引架构与回滚一致性清理
<svg viewBox="0 0 680 156" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s4-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <rect x="18" y="24" width="144" height="50" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="90" y="46" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="600">主链路完章提交</text>
  <text x="90" y="62" text-anchor="middle" fill="var(--ink-muted)" font-size="9">INSERT semantic_jobs</text>
  <line x1="162" y1="49" x2="196" y2="49" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s4-arr2)"/>

  <rect x="202" y="24" width="150" height="50" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="277" y="46" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">semantic_jobs 表</text>
  <text x="277" y="62" text-anchor="middle" fill="var(--ink-muted)" font-size="9">PENDING / DONE / RETRY</text>
  <line x1="352" y1="49" x2="386" y2="49" stroke="var(--ink-muted)" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#s4-arr2)"/>

  <rect x="392" y="24" width="134" height="50" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="459" y="46" text-anchor="middle" fill="var(--cobalt)" font-size="11" font-weight="600">Worker 后台消费</text>
  <text x="459" y="62" text-anchor="middle" fill="var(--ink-muted)" font-size="9">提取金句/角色语感</text>
  <line x1="526" y1="49" x2="554" y2="49" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s4-arr2)"/>

  <rect x="560" y="24" width="102" height="50" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="611" y="46" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">向量库写入</text>
  <text x="611" y="62" text-anchor="middle" fill="var(--ink-muted)" font-size="9">带 chapter_id</text>

  <rect x="18" y="96" width="644" height="42" rx="7" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="340" y="121" text-anchor="middle" fill="var(--ink-secondary)" font-size="10.5">回滚联动契约：每条向量记录强制携带 metadata.chapter_id；执行 rollback(k) 时按 chapter_id &gt;= k 批量 delete，杜绝幽灵记忆</text>
</svg>
```

---

## 5. 自动化验收测试规格（`pytest tests/reconcile/ -v`）

| 测试用例 ID | 构造输入与操作 | 断言验收标准 |
| :--- | :--- | :--- |
| `test_hallucinated_quote_dropped` | 书记官输出了一条正文里根本不存在的 `evidence_quote` | 返回 `AUTO_MERGE` 但该条补丁被剔除，且 `dropped_warnings` 含 `QUOTE_NOT_FOUND_IN_DRAFT` |
| `test_unplanned_death_blocks_commit` | 正文写死了某角色，但 `planned_deaths` 为空 | 返回 `status == "BLOCK_FOR_HUMAN"` 且 `blocking_conflicts` 含 `UNPLANNED_CHARACTER_DEATH` |
| `test_punctuation_normalized_match` | 正文用全角引号，书记官引证用半角引号 | 归一化后正常匹配放行，不误杀真实变更 |
| `test_rollback_purges_stale_vectors` | 写入 Ch.1–3 向量后回滚至 Ch.2 前 | 向量库查询结果中不再出现任何 `chapter_id >= 2` 的切片 |

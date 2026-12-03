> [!NOTE] 长篇小说 Agent 工程详设系列 · RFC-03
> **所属系列**：[总纲 · 架构蓝图](#/post/long-form-novel-agent-architecture) → [01 记忆与圣经引擎](#/post/novel-spec-01-canon-memory-engine) → [02 图编排与总编剧](#/post/novel-spec-02-graph-architect-hitl) → **【03 执笔、门禁与审稿循环】** → [04 书记官与一致性对账](#/post/novel-spec-04-lorekeeper-canon-reconciler) → [05 评测、追踪与 CLI](#/post/novel-spec-05-evals-observability-cli)
> **目标读者**：实现正文生成、确定性护栏、独立毒舌审稿与有界循环控制器的工程师或 Coding Agent。

---

## 1. 模块边界与交付清单

本模块对应单章生成的最核心执行环（`WRITING_LOOP`），负责解决长篇 AI 创作最痛的三大质量问题：**同上下文自吹自擂**、**满屏 AI 味套话**、以及**无休止返工烧钱**。

### 负责交付的文件路径

```text
app/agents/
  writer.py               # SceneWriter：首稿生成 + 定点局部精修模式
  critic.py               # IndependentCritic：零共享历史上下文的独立盲审器
app/guards/
  l1_rules.py             # L1 规则引擎（字数 / 防诈尸 / AI 套话 / Burstiness / 重复句首）
  cliche_lexicon.json     # 可热更新的中文 AI 味套话正则词典
app/workflows/
  revision_loop.py        # BoundedRevisionLoop：预算控制、错误签名熔断、最佳草稿保留
tests/writing/
  test_l1_guards.py       # 逐条护栏的正反例确定性测试
  test_revision_loop.py   # 熔断、预算耗尽挂起、最佳草稿择优单测
```

---

## 2. 上下文物理隔离架构（Writer 与 Critic 绝不共享历史）

为什么很多团队加了“自我反思节点”后文笔依然没有改善？因为反思节点读到了写手之前的思考过程，产生了强烈的**确认偏误（Confirmation Bias）**。

本模块在代码层强制执行**物理上下文隔离**：

```svg FIG 01 · SceneWriter、L1 确定性门禁与 IndependentCritic 的上下文物理隔离架构
<svg viewBox="0 0 680 230" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s3-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s3-arr1a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Writer Sandbox -->
  <rect x="18" y="20" width="194" height="148" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="115" y="42" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">CONTEXT A · WRITER</text>
  <text x="32" y="64" fill="var(--ink)" font-size="10.5">可见输入：</text>
  <text x="32" y="82" fill="var(--ink-secondary)" font-size="10">• 8K Chapter Context Pack</text>
  <text x="32" y="99" fill="var(--ink-secondary)" font-size="10">• 上轮草稿 + 结构化批注</text>
  <text x="32" y="122" fill="var(--accent)" font-size="10" font-weight="600">严格禁止：</text>
  <text x="32" y="139" fill="var(--ink-muted)" font-size="9.5">无写库权限 · 不见审稿人打分公式</text>
  <text x="32" y="155" fill="var(--ink-muted)" font-size="9.5">不得自行宣称通过</text>

  <line x1="212" y1="94" x2="246" y2="94" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#s3-arr1)"/>

  <!-- L1 Pure Code Wall -->
  <rect x="252" y="20" width="166" height="148" rx="9" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.4"/>
  <text x="335" y="42" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">L1 · PURE CODE</text>
  <text x="266" y="65" fill="var(--ink)" font-size="10.5">5 条零成本硬规则：</text>
  <text x="266" y="84" fill="var(--ink-secondary)" font-size="10">1. 字数区间 [2800, 4200]</text>
  <text x="266" y="102" fill="var(--ink-secondary)" font-size="10">2. 死亡角色防诈尸</text>
  <text x="266" y="120" fill="var(--ink-secondary)" font-size="10">3. AI 套话正则密度</text>
  <text x="266" y="138" fill="var(--ink-secondary)" font-size="10">4. 句长 Burstiness</text>
  <text x="266" y="156" fill="var(--ink-secondary)" font-size="10">5. 段落重复句首检测</text>

  <line x1="418" y1="94" x2="452" y2="94" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#s3-arr1)"/>

  <!-- Critic Fresh Sandbox -->
  <rect x="458" y="20" width="204" height="148" rx="9" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="560" y="42" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">CONTEXT B · FRESH CRITIC</text>
  <text x="472" y="64" fill="var(--ink)" font-size="10.5">每次全新会话，仅见：</text>
  <text x="472" y="82" fill="var(--ink-secondary)" font-size="10">• 本章细纲 Brief</text>
  <text x="472" y="99" fill="var(--ink-secondary)" font-size="10">• SQL 圣经事实快照</text>
  <text x="472" y="116" fill="var(--ink-secondary)" font-size="10">• 本轮纯文本草稿</text>
  <text x="472" y="139" fill="var(--emerald)" font-size="10" font-weight="600">隔离原则：</text>
  <text x="472" y="155" fill="var(--ink-muted)" font-size="9.5">绝不传入 Writer 对话历史与解释</text>

  <!-- Bottom note -->
  <rect x="18" y="184" width="644" height="32" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="340" y="204" text-anchor="middle" fill="var(--ink-secondary)" font-size="10.5">只传递纯净草稿 + 客观圣经给 Critic，彻底杜绝“作家在思考过程里说服审稿人放水”的上下文污染</text>
</svg>
```

---

## 3. L1 确定性规则引擎完整设计（`app/guards/l1_rules.py`）

每一条 L1 规则都必须返回**机器可聚合的错误码（`code`）+ 原文精确位置（`span`）+ 面向写手的定点修改建议（`fix_hint`）**，这样写手下一轮才能像外科手术一样局部修复，而不是把整章推倒重来。

```svg FIG 02 · L1 多规则流水线、错误签名去重与定向精修触发机制
<svg viewBox="0 0 680 154" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s3-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <rect x="18" y="26" width="108" height="48" rx="7" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="72" y="47" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">草稿输入</text>
  <text x="72" y="63" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">draft_md</text>
  <line x1="126" y1="50" x2="148" y2="50" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s3-arr2)"/>

  <rect x="154" y="18" width="246" height="64" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="277" y="39" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">5 条确定性规则并发评估（&lt; 8ms）</text>
  <text x="277" y="57" text-anchor="middle" fill="var(--ink)" font-size="9.5">word_range · dead_char · anti_slop</text>
  <text x="277" y="72" text-anchor="middle" fill="var(--ink)" font-size="9.5">burstiness_std · para_head_dedup</text>
  <line x1="400" y1="50" x2="422" y2="50" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s3-arr2)"/>

  <rect x="428" y="18" width="234" height="64" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)"/>
  <text x="545" y="39" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">ErrorSignature 签名器</text>
  <text x="545" y="57" text-anchor="middle" fill="var(--ink-secondary)" font-size="9.5">提取排序后的错误码哈希</text>
  <text x="545" y="72" text-anchor="middle" fill="var(--ink-muted)" font-size="9">连续两轮签名一致 → 立即熔断防死循环</text>

  <rect x="18" y="102" width="644" height="36" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="340" y="124" text-anchor="middle" fill="var(--ink-secondary)" font-size="10.5">新增规则 5（段落句首重复）：连续 3 段以上以“他/她/林默”开头即告警，倒逼模型交替使用环境/动作/对话起段</text>
</svg>
```

### L1 规则完整错误码表与修复提示规范

| 错误码 `code` | 判定条件 | 自动注入写手的 `fix_hint` |
| :--- | :--- | :--- |
| `WORD_COUNT_LOW` / `HIGH` | 正文非空白字数不在 `[2800, 4200]` | 明确告知需扩写场景冲突细节或压缩重复心理描写 |
| `DEAD_CHAR_RESURRECTION` | 死亡角色名/别名出现在非回忆语境 | 指出具体句子，要求改为回忆提及或替换为在场角色 |
| `AI_SLOP_EXCEEDED` | 命中 `cliche_lexicon.json` 超过 `2` 次 | 逐句列出命中的套话原词，要求替换为具象动作描写 |
| `LOW_BURSTINESS` | 句长总体标准差 `< 6.5` | 要求在紧张对峙处插入 3–6 字极短句，打破匀速排比 |
| `MONOTONOUS_PARA_START` | 连续 `>= 3` 段以同一主语/代词起首 | 指出起始段落编号，改用感官细节、对话或环境切入 |

---

## 4. L2 独立审稿裁决模型与局部精修路由

不是所有返工都要重写整章！当只有 1–2 处局部瑕疵时，推倒重写整章容易引入新错误。因此 `SceneWriter` 支持两种模式：
- **`PATCH_MODE`（局部定点精修）**：当所有 `blocking_issues` 均局限于不超过 2 个段落且无结构性节奏问题时，只重写受影响段落并无缝拼接；
- **`REWRITE_MODE`（全章重构）**：当出现主线偏离 `brief.beats`、整体 OOC 或核心逻辑坍塌时，保留细纲彻底重写。

### `CriticVerdict` 强类型契约与量化评分公式

```python
from typing import Literal
from pydantic import BaseModel, Field


class CriticIssue(BaseModel):
    category: Literal["continuity", "knowledge_leak", "ooc", "pacing", "beat_missing"]
    severity: Literal["blocking", "minor"]
    paragraph_index: int = Field(ge=1)
    quote: str = Field(min_length=6)
    reason: str
    fix_instruction: str


class CriticVerdict(BaseModel):
    verdict: Literal["pass", "revise"]
    scores: dict[Literal["continuity", "character_voice", "pacing", "prose_craft"], float]
    blocking_issues: list[CriticIssue] = Field(default_factory=list)
    non_blocking_notes: list[str] = Field(default_factory=list)

    @property
    def weighted_score(self) -> float:
        return (
            0.35 * self.scores["continuity"]
            + 0.25 * self.scores["character_voice"]
            + 0.20 * self.scores["pacing"]
            + 0.20 * self.scores["prose_craft"]
        )
```

---

## 5. 有界循环与“最佳草稿保留”算法（`app/workflows/revision_loop.py`）

工程实践中一个极易忽略的细节：第 1 轮草稿综合得分 `82` 分（仅 1 处小瑕疵），第 2 轮改完反而掉到 `74` 分，第 3 轮触达预算上限被迫挂起——**千万不要把最烂的第 3 轮塞给人类作者，而应追踪 `best_candidate` 把历轮中综合最优的草稿连同全部批注呈交作者！**

```svg FIG 03 · BoundedRevisionLoop 熔断条件与 Best-Draft Selector 状态流
<svg viewBox="0 0 680 178" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s3-arr3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s3-arr3a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <rect x="18" y="24" width="150" height="58" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="93" y="48" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">每轮草稿入池</text>
  <text x="93" y="66" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">记录 (draft, l1, critic)</text>
  <line x1="168" y1="53" x2="202" y2="53" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s3-arr3)"/>

  <rect x="208" y="24" width="212" height="58" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="314" y="46" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">4 条任一命中即停机</text>
  <text x="314" y="65" text-anchor="middle" fill="var(--ink-secondary)" font-size="9.5">iter≥3 · cost≥上限 · 同错≥2 · 超时</text>
  <line x1="420" y1="53" x2="454" y2="53" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#s3-arr3a)"/>

  <rect x="460" y="24" width="202" height="58" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="561" y="46" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="600">Best-Draft Selector</text>
  <text x="561" y="65" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">择优呈交作者（而非最后 1 轮）</text>

  <rect x="18" y="106" width="644" height="54" rx="8" fill="var(--bg-elevated)" stroke="var(--border)"/>
  <text x="34" y="128" fill="var(--ink)" font-size="10.5" font-weight="600">择优排序键（元组降序）：</text>
  <text x="192" y="128" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10">(l1_passed, -len(blocking_issues), critic.weighted_score, -slop_hits)</text>
  <text x="34" y="148" fill="var(--ink-muted)" font-size="10">确保哪怕循环被迫熔断，交给人类作者接管的也是硬伤最少、文笔最稳的那一版草稿，大幅降低人工兜底成本。</text>
</svg>
```

---

## 6. 自动化验收测试规格（`pytest tests/writing/ -v`）

| 测试用例 ID | 构造输入与操作 | 断言验收标准 |
| :--- | :--- | :--- |
| `test_dead_char_in_memory_allowed` | 草稿含“林默想起已故师父生前的叮嘱” | `run_l1_novel_guards` 判定通过，不误报诈尸 |
| `test_dead_char_active_blocked` | 草稿含“师父推门走进茶楼坐下” | 返回 `DEAD_CHAR_RESURRECTION`，拦截率 100% |
| `test_slop_and_burstiness_caught` | 构造含 4 处 AI 套话、每句均为 15 字的机械文本 | 同时报 `AI_SLOP_EXCEEDED` 与 `LOW_BURSTINESS` |
| `test_repeated_signature_breaks_early` | Mock Writer 连续两轮触发相同 `WORD_COUNT_LOW` | 第 2 轮结束立即熔断，不消耗第 3 轮与 L2 Critic 费用 |
| `test_best_draft_selected_on_escalation` | 第 1 轮 85 分（1 blocking）、第 2 轮 70 分（3 blocking）、第 3 轮超预算 | 挂起载荷中的 `recommended_draft` 严格等于第 1 轮草稿 |

> [!NOTE] 长篇小说 Agent 工程详设系列 · RFC-02
> **所属系列**：[总纲 · 架构蓝图](#/post/long-form-novel-agent-architecture) → [01 记忆与圣经引擎](#/post/novel-spec-01-canon-memory-engine) → **【02 图编排与总编剧】** → [03 执笔、门禁与审稿循环](#/post/novel-spec-03-writer-guards-critic-loop) → [04 书记官与一致性对账](#/post/novel-spec-04-lorekeeper-canon-reconciler) → [05 评测、追踪与 CLI](#/post/novel-spec-05-evals-observability-cli)
> **目标读者**：实现工作流引擎与编剧规划模块的工程师或 Coding Agent。

---

## 1. 模块边界与交付清单

本模块负责将长篇创作拆解为**可暂停、可恢复、可审计的确定性状态图**，包含三大子组件：
1. **双层状态图引擎（`BookGraphEngine`）**：管理“卷级规划 → 章级细纲 → 写作精修 → 事务入库”的强制拓扑流转；
2. **总编剧规划器与确定性预检器（`ArchitectPlanner` + `BriefValidator`）**：生成强类型 `ChapterBrief`，并在**动笔写正文之前**用代码拦截不合法的剧情安排；
3. **应用层持久化挂起与唤醒机制（`CheckpointStore`）**：在卷纲定稿、不可逆剧情反转或循环预算耗尽时，真正落库暂停工作流，零资源空转等待人类作者拍板后 `resume(author_event)`。

### 负责交付的文件路径

```text
app/workflows/
  __init__.py
  state.py                # BookRunState / GraphNode / AuthorEvent 强类型模型
  checkpoint_store.py     # SQLite Checkpoint 持久化与 resume() 唤醒
  book_graph.py           # 确定性状态图调度器（禁止提示词模拟流程）
app/agents/
  architect.py            # 总编剧规划器（调用 Gemini Neon 4 + BriefValidator 预检）
  brief_validator.py      # 细纲确定性预检器（查死人/时间倒流/超期伏笔/不可逆标记）
tests/workflows/
  test_book_graph.py      # 全状态流转、挂起唤醒、改纲重跑单测
  test_brief_validator.py # 细纲硬伤拦截单测
```

---

## 2. 确定性状态图拓扑与合法迁移表

严禁把流程控制权交给大模型的自然语言自由发挥。整本小说的推进必须严格遵循以下 8 状态有限状态机（FSM）：

```svg FIG 01 · 卷级与章级双层确定性工作流状态图（含两处强制 HITL 挂起点）
<svg viewBox="0 0 680 272" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s2-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s2-arr1a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
    <marker id="s2-arr1e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--emerald)"/>
    </marker>
  </defs>

  <!-- Row 1: Volume Level -->
  <rect x="18" y="20" width="96" height="44" rx="8" fill="var(--ink)"/>
  <text x="66" y="46" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">INIT_BOOK</text>
  <line x1="114" y1="42" x2="144" y2="42" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr1)"/>

  <rect x="150" y="20" width="144" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="222" y="39" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">VOLUME_PLANNING</text>
  <text x="222" y="54" text-anchor="middle" fill="var(--ink-muted)" font-size="9">总编剧生成本卷弧光</text>
  <line x1="294" y1="42" x2="328" y2="42" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s2-arr1a)"/>

  <rect x="334" y="20" width="168" height="44" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="418" y="39" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">WAIT_VOLUME_APPROVAL</text>
  <text x="418" y="54" text-anchor="middle" fill="var(--ink-muted)" font-size="9">HITL #1 · 必经卷纲审批</text>
  <line x1="502" y1="42" x2="534" y2="42" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr1)"/>

  <rect x="540" y="20" width="122" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="601" y="39" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">CHAPTER_BRIEF</text>
  <text x="601" y="54" text-anchor="middle" fill="var(--ink-muted)" font-size="9">细纲 + 确定性预检</text>

  <!-- Connector down -->
  <path d="M 601 64 L 601 94 L 94 94 L 94 114" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr1)"/>

  <!-- Row 2: Risk Router & Chapter Execution -->
  <rect x="18" y="120" width="152" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="94" y="140" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">RISK_GATE_ROUTER</text>
  <text x="94" y="156" text-anchor="middle" fill="var(--ink-muted)" font-size="9">检测不可逆反转/角色死亡</text>

  <!-- High risk branch -->
  <line x1="94" y1="168" x2="94" y2="196" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s2-arr1a)"/>
  <text x="104" y="186" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="8.5">HIGH RISK</text>
  <rect x="18" y="202" width="194" height="48" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="115" y="222" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">WAIT_TWIST_APPROVAL</text>
  <text x="115" y="238" text-anchor="middle" fill="var(--ink-muted)" font-size="9">HITL #2 · 高危剧情挂起</text>

  <path d="M 212 226 L 278 226 L 278 174" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr1)"/>

  <!-- Low risk branch -->
  <line x1="170" y1="144" x2="212" y2="144" stroke="var(--emerald)" stroke-width="1.5" marker-end="url(#s2-arr1e)"/>
  <text x="191" y="136" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="8.5">SAFE</text>

  <rect x="218" y="120" width="142" height="48" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="289" y="140" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">WRITING_LOOP</text>
  <text x="289" y="156" text-anchor="middle" fill="var(--ink-muted)" font-size="9">详见 RFC-03 有界循环</text>
  <line x1="360" y1="144" x2="390" y2="144" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr1)"/>

  <rect x="396" y="120" width="128" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="460" y="140" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">RECONCILE</text>
  <text x="460" y="156" text-anchor="middle" fill="var(--ink-muted)" font-size="9">详见 RFC-04 书记官对账</text>
  <line x1="524" y1="144" x2="554" y2="144" stroke="var(--emerald)" stroke-width="1.5" marker-end="url(#s2-arr1e)"/>

  <rect x="560" y="120" width="102" height="48" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="611" y="140" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">COMMITTED</text>
  <text x="611" y="156" text-anchor="middle" fill="var(--ink-muted)" font-size="9">推进至 Ch+1</text>

  <!-- Loop back to next chapter -->
  <path d="M 611 168 L 611 226 L 460 226" stroke="var(--emerald)" stroke-width="1.3" stroke-dasharray="4 3"/>
  <text x="536" y="218" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9">未到本卷末章 → 下一章</text>
</svg>
```

---

## 3. 总编剧输出契约与确定性预检器（`BriefValidator`）

很多小说写崩并不是写手文笔差，而是**细纲阶段就已经埋下了死逻辑**（比如把已经死了的师父写进出场名单，或者连续 10 章忘记回收到期伏笔）。

在动笔写正文前，必须用毫秒级确定性代码先审查 `ChapterBrief`：

```svg FIG 02 · 总编剧细纲生成与确定性预检循环（写正文前先消灭 100% 设定硬伤）
<svg viewBox="0 0 680 162" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s2-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s2-arr2a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <rect x="18" y="24" width="138" height="52" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="87" y="47" text-anchor="middle" fill="var(--cobalt)" font-size="11.5" font-weight="600">Architect 规划</text>
  <text x="87" y="64" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">输出 ChapterBrief JSON</text>
  <line x1="156" y1="50" x2="186" y2="50" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr2)"/>

  <rect x="192" y="24" width="286" height="52" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="335" y="45" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">BriefValidator（纯 Python 确定性预检）</text>
  <text x="335" y="64" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">1. 角色存在且存活 · 2. 时间轴递增 · 3. 超期伏笔必排 · 4. 高危动作标红</text>

  <line x1="478" y1="50" x2="520" y2="50" stroke="var(--emerald)" stroke-width="1.5" marker-end="url(#s2-arr2)"/>
  <text x="499" y="42" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9">OK</text>

  <rect x="526" y="24" width="136" height="52" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="594" y="47" text-anchor="middle" fill="var(--emerald)" font-size="11.5" font-weight="600">放行至风险路由</text>
  <text x="594" y="64" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">进入写作或 HITL</text>

  <!-- Fail loop back -->
  <path d="M 335 76 L 335 124 L 87 124 L 87 82" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#s2-arr2a)"/>
  <text x="211" y="116" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5">预检失败（最多重试 2 次，附精确错误码打回重规划）</text>
</svg>
```

### `BriefValidator` 可执行实现（`app/agents/brief_validator.py`）

```python
from typing import Literal
from pydantic import BaseModel, Field


class ForeshadowingAction(BaseModel):
    hook_id: str
    action: Literal["HINT", "PAYOFF"]


class ChapterBrief(BaseModel):
    chapter_id: int = Field(ge=1)
    volume_no: int = Field(ge=1)
    title: str = Field(min_length=2, max_length=40)
    story_day: int = Field(ge=1)
    pov_character: str
    cast_character_ids: list[str] = Field(min_length=1, max_length=8)
    scene_mood: str
    beats: list[str] = Field(min_length=2, max_length=6)
    foreshadowing_actions: list[ForeshadowingAction] = Field(default_factory=list)
    planned_character_deaths: list[str] = Field(default_factory=list)
    has_irreversible_plot_twist: bool = False


def validate_chapter_brief(
    brief: ChapterBrief,
    canon_characters: dict[str, dict],
    overdue_hooks: list[dict],
    prev_story_day: int,
) -> list[dict]:
    """写正文前的确定性硬检查：返回空列表表示全部通过"""
    errors = []

    # 1. POV 必须在出场名单内，且所有出场角色必须存在且存活
    if brief.pov_character not in brief.cast_character_ids:
        errors.append({"code": "POV_NOT_IN_CAST", "detail": f"视角角色 {brief.pov_character} 未列入出场名单。"})

    for cid in brief.cast_character_ids:
        c = canon_characters.get(cid)
        if not c:
            errors.append({"code": f"UNKNOWN_CAST:{cid}", "detail": f"细纲引用了未建档角色 {cid}。"})
        elif c["status"] == "dead":
            errors.append({"code": f"DEAD_CAST:{cid}", "detail": f"角色 {c['name']} 已阵亡，禁止作为在场角色排入细纲。"})

    # 2. 故事主时间轴不可倒流（回忆章除外，需显式走 flashback 标记）
    if brief.story_day < prev_story_day:
        errors.append({"code": "STORY_DAY_REGRESSION", "detail": f"本章第 {brief.story_day} 天早于前章第 {prev_story_day} 天。"})

    # 3. 强制督办：已有超期伏笔（due_end_chapter <= current_chapter）必须安排至少一条回收/呼应
    planned_hook_ids = {a.hook_id for a in brief.foreshadowing_actions}
    critical_overdue = [h for h in overdue_hooks if h["due_end_chapter"] <= brief.chapter_id]
    if critical_overdue and not any(h["hook_id"] in planned_hook_ids for h in critical_overdue):
        ids = [h["hook_id"] for h in critical_overdue]
        errors.append({"code": "OVERDUE_HOOK_IGNORED", "detail": f"以下伏笔已达回收死线，细纲必须处理至少一条：{ids}"})

    # 4. 风险标记自洽：计划写死角色时，强制开启不可逆标记，触发 HITL 审批
    if brief.planned_character_deaths and not brief.has_irreversible_plot_twist:
        brief.has_irreversible_plot_twist = True

    return errors
```

---

## 4. HITL 持久化挂起与四种 `resume(event)` 唤醒分支

严禁用 Prompt 嘱咐模型“请你等待人类回复”！挂起必须发生在应用层——将当前 `run_id`、节点名称、待审载荷完整写入 `workflow_checkpoints` 表并立即结束进程；当作者几小时或几天后审批完成，调用 `BookGraphEngine.resume(run_id, author_event)` 从断点精准继续。

```svg FIG 03 · HITL Checkpoint 持久化与四种 AuthorEvent 唤醒路由
<svg viewBox="0 0 680 198" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s2-arr3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s2-arr3a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <rect x="18" y="68" width="150" height="62" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="93" y="94" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">CHECKPOINT DB</text>
  <text x="93" y="113" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">run_id + node + payload</text>

  <line x1="168" y1="99" x2="210" y2="99" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr3)"/>

  <rect x="216" y="68" width="134" height="62" rx="8" fill="var(--ink)"/>
  <text x="283" y="94" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">resume(event)</text>
  <text x="283" y="113" text-anchor="middle" fill="var(--bg)" font-size="9.5" opacity="0.8">确定性事件分流</text>

  <!-- 4 Branches -->
  <path d="M 350 84 L 386 84 L 386 30 L 416 30" stroke="var(--emerald)" stroke-width="1.4" marker-end="url(#s2-arr3)"/>
  <path d="M 386 84 L 386 76 L 416 76" stroke="var(--cobalt)" stroke-width="1.4" marker-end="url(#s2-arr3)"/>
  <path d="M 350 112 L 386 112 L 386 122 L 416 122" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s2-arr3a)"/>
  <path d="M 386 112 L 386 168 L 416 168" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s2-arr3)"/>

  <rect x="422" y="12" width="240" height="36" rx="6" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="434" y="34" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">APPROVE</text>
  <text x="502" y="34" fill="var(--ink)" font-size="10.5">原样批准 → 进入 WRITING_LOOP</text>

  <rect x="422" y="58" width="240" height="36" rx="6" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="434" y="80" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">EDIT_BRIEF</text>
  <text x="514" y="80" fill="var(--ink)" font-size="10.5">合并作者修改 → 重跑预检</text>

  <rect x="422" y="104" width="240" height="36" rx="6" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="434" y="126" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">REJECT</text>
  <text x="494" y="126" fill="var(--ink)" font-size="10.5">附退回理由 → 打回 Architect</text>

  <rect x="422" y="150" width="240" height="36" rx="6" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="434" y="172" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">TAKEOVER</text>
  <text x="504" y="172" fill="var(--ink-muted)" font-size="10.5">作者提交手写正文 → 直进对账</text>
</svg>
```

### `AuthorEvent` 与唤醒分发代码（`app/workflows/book_graph.py`）

```python
from typing import Literal
from pydantic import BaseModel


class AuthorEvent(BaseModel):
    action: Literal["APPROVE", "EDIT_BRIEF", "REJECT", "TAKEOVER"]
    feedback: str = ""
    edited_brief_json: dict | None = None
    manual_draft_md: str | None = None


def dispatch_author_resume(checkpoint: dict, event: AuthorEvent) -> dict:
    """确定性路由：按作者事件决定下一跳状态节点"""
    if event.action == "APPROVE":
        brief = {**checkpoint["payload"], "author_approved": True}
        return {"next_node": "WRITING_LOOP", "payload": brief}

    if event.action == "EDIT_BRIEF":
        if not event.edited_brief_json:
            raise ValueError("EDIT_BRIEF requires edited_brief_json")
        return {"next_node": "CHAPTER_BRIEF_VALIDATE", "payload": event.edited_brief_json}

    if event.action == "REJECT":
        return {"next_node": "CHAPTER_BRIEF", "payload": {"reject_reason": event.feedback}}

    if event.action == "TAKEOVER":
        if not event.manual_draft_md:
            raise ValueError("TAKEOVER requires manual_draft_md")
        return {"next_node": "RECONCILE", "payload": {"draft": event.manual_draft_md, "author_written": True}}
```

---

## 5. 自动化验收测试规格（`pytest tests/workflows/ -v`）

| 测试用例 ID | 构造输入与操作 | 断言验收标准 |
| :--- | :--- | :--- |
| `test_dead_character_in_brief_rejected` | 细纲 `cast_character_ids` 包含已阵亡角色 | `validate_chapter_brief` 返回含 `DEAD_CAST:` 的错误列表 |
| `test_overdue_hook_enforced` | 库内有 `due_end_chapter=10` 的未收伏笔，规划第 10 章却未提及 | 返回 `OVERDUE_HOOK_IGNORED` 错误并触发重规划 |
| `test_death_auto_triggers_hitl` | 细纲含 `planned_character_deaths=["char_a"]` 且标志为 `False` | 预检自动置 `has_irreversible_plot_twist=True`，图引擎停在 `WAIT_TWIST_APPROVAL` |
| `test_checkpoint_survives_process_restart` | 挂起后重新实例化 `CheckpointStore` 并调用 `resume(APPROVE)` | 状态成功推进到 `WRITING_LOOP` 且保留原 `brief` 字段 |
| `test_author_takeover_skips_writer` | 挂起后发送 `AuthorEvent(action="TAKEOVER", manual_draft_md=...)` | 跳过 `WRITING_LOOP`，直接进入 `RECONCILE` 对账节点 |

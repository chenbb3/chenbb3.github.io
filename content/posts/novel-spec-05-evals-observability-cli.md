> [!NOTE] 长篇小说 Agent 工程详设系列 · RFC-05
> **所属系列**：[总纲 · 架构蓝图](#/post/long-form-novel-agent-architecture) → [01 记忆与圣经引擎](#/post/novel-spec-01-canon-memory-engine) → [02 图编排与总编剧](#/post/novel-spec-02-graph-architect-hitl) → [03 执笔、门禁与审稿循环](#/post/novel-spec-03-writer-guards-critic-loop) → [04 书记官与一致性对账](#/post/novel-spec-04-lorekeeper-canon-reconciler) → **【05 评测、追踪与 CLI】**
> **目标读者**：实现可观测性事件总线、埋雷反向评测、30 章长程压测引擎与 `novelctl` CLI 入口的工程师或 Coding Agent。

---

## 1. 模块边界与交付清单

没有观测与评测的小说 Agent 永远无法判断“改完一版 Prompt 到底是文笔变好了，还是悄悄写崩了第 25 章”。RFC-05 给出整套系统的**神经末梢（Observability）**、**质检实验室（Eval Suite）**与**操作界面（`novelctl` CLI）**。

### 负责交付的文件路径

```text
app/observability/
  __init__.py
  events.py               # 12 类标准 TraceEvent Schema（JSONL 落盘 + 脱敏）
  ledger.py               # CostLedger：单章/全书 Token、延迟、返工轮次与 AI 味统计
evals/
  poisoned_chapters/      # 20 篇结构化埋雷坏章节夹具（反向测试 L1/L2 拦截率）
  eval_guards.py          # 审稿系统反向校验脚本（要求已知硬伤拦截率 = 100%）
  blind_ab_judge.py       # 双盲 A/B 顺序交换文笔对比器（v2 vs v1）
  long_horizon_runner.py  # 30 章无人值守连跑压测器（统计硬冲突、伏笔闭环率、Pass^k）
cli/
  novelctl.py             # 统一 CLI 入口与标准退出码规范
```

---

## 2. 全链路可观测性事件总线（`app/observability/events.py`）

每次章节运行必须向 `books/<slug>/traces/ch_<id>.jsonl` 追加结构化事件，**严禁将 API Key 或敏感配置写入日志**。

```svg FIG 01 · 全链路 Trace 事件总线与单章成本/质量台账架构
<svg viewBox="0 0 680 186" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s5-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <!-- Producers -->
  <rect x="18" y="20" width="150" height="146" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="93" y="42" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">EVENT PRODUCERS</text>
  <text x="32" y="66" fill="var(--ink)" font-size="10.5">• BookGraphEngine</text>
  <text x="32" y="86" fill="var(--ink)" font-size="10.5">• ContextPacker</text>
  <text x="32" y="106" fill="var(--ink)" font-size="10.5">• Writer / L1 / Critic</text>
  <text x="32" y="126" fill="var(--ink)" font-size="10.5">• Reconciler / Store</text>
  <text x="32" y="146" fill="var(--ink-muted)" font-size="9.5">统一携带 run_id + ch_id</text>

  <line x1="168" y1="93" x2="206" y2="93" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s5-arr1)"/>

  <!-- Bus -->
  <rect x="212" y="20" width="212" height="146" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="318" y="42" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">TRACE BUS (JSONL)</text>
  <text x="226" y="64" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9">1. chapter_started</text>
  <text x="226" y="80" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9">2. context_packed (tokens)</text>
  <text x="226" y="96" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9">3. draft_generated (cost)</text>
  <text x="226" y="112" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9">4. l1_checked / l2_reviewed</text>
  <text x="226" y="128" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9">5. hitl_suspended / resumed</text>
  <text x="226" y="144" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="9">6. reconciled / committed</text>

  <line x1="424" y1="93" x2="462" y2="93" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s5-arr1)"/>

  <!-- Consumers -->
  <rect x="468" y="20" width="194" height="66" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="565" y="43" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">COST &amp; QUALITY LEDGER</text>
  <text x="565" y="62" text-anchor="middle" fill="var(--ink)" font-size="10">单章成本 / 返工轮次 / AI 味曲线</text>
  <text x="565" y="76" text-anchor="middle" fill="var(--ink-muted)" font-size="9">实时预算熔断依据</text>

  <rect x="468" y="100" width="194" height="66" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="565" y="123" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">OFFLINE EVAL REPLAY</text>
  <text x="565" y="142" text-anchor="middle" fill="var(--ink)" font-size="10">坏章节自动沉淀为埋雷样本</text>
  <text x="565" y="156" text-anchor="middle" fill="var(--ink-muted)" font-size="9">驱动 Prompt 与规则迭代</text>
</svg>
```

---

## 3. 埋雷反向评测与双盲 A/B 对比器（`evals/`）

在信任任何自动化审稿或修改写手 Prompt 之前，必须跑通两套评测引擎：

```svg FIG 02 · 埋雷章节反向验审（Eval the Critic）与双盲顺序交换 A/B 文笔评测
<svg viewBox="0 0 680 218" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="s5-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="s5-arr2a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Suite A: Poisoned Chapters -->
  <rect x="18" y="16" width="644" height="88" rx="9" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.3"/>
  <text x="34" y="38" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">SUITE A · 埋雷章节反向评测（20 篇已知硬伤样本 → 校验 L1+L2 拦截率）</text>

  <rect x="34" y="50" width="166" height="40" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="117" y="68" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">20 篇埋雷夹具</text>
  <text x="117" y="83" text-anchor="middle" fill="var(--ink-muted)" font-size="9">诈尸/剧透/套话/OOC</text>
  <line x1="200" y1="70" x2="232" y2="70" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s5-arr2)"/>

  <rect x="238" y="50" width="182" height="40" rx="6" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="329" y="68" text-anchor="middle" fill="var(--cobalt)" font-size="10.5" font-weight="600">L1 Guard + L2 Critic</text>
  <text x="329" y="83" text-anchor="middle" fill="var(--ink-muted)" font-size="9">逐篇输出 pass / revise</text>
  <line x1="420" y1="70" x2="452" y2="70" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#s5-arr2a)"/>

  <rect x="458" y="50" width="188" height="40" rx="6" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="552" y="68" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">RECALL = 100% 门禁</text>
  <text x="552" y="83" text-anchor="middle" fill="var(--ink-muted)" font-size="9">漏放任一已知雷区即阻断发布</text>

  <!-- Suite B: Blind A/B -->
  <rect x="18" y="116" width="644" height="88" rx="9" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.3"/>
  <text x="34" y="138" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">SUITE B · 双盲顺序交换文笔对比（v2 vs v1，消除大模型位置偏差）</text>

  <rect x="34" y="150" width="166" height="40" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="117" y="168" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">同细纲生成 v1 / v2</text>
  <text x="117" y="183" text-anchor="middle" fill="var(--ink-muted)" font-size="9">匿名标记为甲 / 乙</text>
  <line x1="200" y1="170" x2="232" y2="170" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s5-arr2)"/>

  <rect x="238" y="150" width="182" height="40" rx="6" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="329" y="168" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">正反两轮盲评</text>
  <text x="329" y="183" text-anchor="middle" fill="var(--ink-muted)" font-size="9">(甲,乙) 与 (乙,甲) 交叉</text>
  <line x1="420" y1="170" x2="452" y2="170" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#s5-arr2)"/>

  <rect x="458" y="150" width="188" height="40" rx="6" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="552" y="168" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">CONSISTENT WIN</text>
  <text x="552" y="183" text-anchor="middle" fill="var(--ink-muted)" font-size="9">两轮一致胜出才计有效胜场</text>
</svg>
```

### 30 章长程压测发布门禁（`evals/release_gate.yaml`）

```yaml
novel_agent_release_gate:
  poisoned_chapter_catch_rate: 1.00        # 20 篇埋雷坏章节必须 100% 拦下
  continuity_hard_errors_30ch: 0           # 连跑 30 章硬事实冲突必须为 0
  foreshadowing_payoff_rate: ">= 0.90"     # 到期伏笔回收率 >= 90%
  avg_slop_hits_per_1k_chars: "<= 0.8"     # 每千字 AI 套话命中 <= 0.8 次
  avg_revisions_per_chapter: "<= 1.8"      # 平均每章返工轮次 <= 1.8
  blind_ab_win_rate_vs_prev: ">= 0.60"     # 改版后双盲一致胜率 >= 60%
```

---

## 4. 统一 CLI 接口与退出码规范（`cli/novelctl.py`）

为便于人类作者与 CI 脚本统一调用，所有能力收敛到单个命令行入口 `novelctl`，并严格约定退出码：

| 子命令 | 参数示例 | 作用 | 标准退出码 |
| :--- | :--- | :--- | :--- |
| `init-book` | `--slug luoyang --title 洛阳雨 --charter charter.md` | 初始化 SQLite 6 表、Git 仓库与初始角色档案 | `0` 成功 / `2` 参数错误 |
| `plan-volume` | `--book luoyang --volume 1` | 生成卷纲并停在 `WAIT_VOLUME_APPROVAL` | `10` 已挂起待人审 |
| `plan-chapter` | `--book luoyang --chapter 13` | 运行 Architect + `BriefValidator` 预检 | `0` 可直接写 / `10` 高危挂起 |
| `write-chapter` | `--book luoyang --chapter 13 --max-iter 3` | 执行 ContextPack → Writer → L1/L2 → Reconcile → Commit | `0` 入库 / `10` 熔断挂起 / `1` 异常 |
| `resume` | `--run-id <id> --action APPROVE\|EDIT_BRIEF\|REJECT\|TAKEOVER` | 唤醒 `WAITING_AUTHOR` 断点继续执行 | `0` 完成 / `10` 再次挂起 |
| `rollback` | `--book luoyang --before-chapter 12` | 还原 SQL 圣经快照 + 清理向量 + 后续章标 `STALE` | `0` 成功 |
| `eval` | `--suite poisoned\|long30\|blind-ab` | 执行离线质量门禁并输出 JSON 报告 | `0` 达标 / `20` 门禁未通过 |

---

## 5. 给 Coding Agent 的端到端实施顺序（Build Order）

如果你把本系列 5 篇 RFC 交给 Coding Agent 逐模块开发，请严格按以下依赖顺序推进，每完成一阶立刻跑通对应 `pytest` 门禁再进入下一阶：

1. **Milestone 1（RFC-01）**：先建 `app/memory/`（SQLite 6 表 + `CanonStore` 幂等提交/回滚 + `ContextPacker`），跑通 `pytest tests/memory/`。
2. **Milestone 2（RFC-02）**：实现 `app/workflows/book_graph.py`、`checkpoint_store.py` 与 `brief_validator.py`，跑通 `pytest tests/workflows/`。
3. **Milestone 3（RFC-03）**：实现 `l1_rules.py`、`writer.py`、`critic.py` 与 `revision_loop.py`，跑通 `pytest tests/writing/`。
4. **Milestone 4（RFC-04）**：实现 `lorekeeper.py`、`reconciler.py` 与 `semantic_worker.py`，跑通 `pytest tests/reconcile/`。
5. **Milestone 5（RFC-05）**：接入 `events.py`、`novelctl.py` 与 20 篇 `poisoned_chapters/`，跑通 `novelctl eval --suite poisoned` 达 100% 拦截后，正式启动第一本 30 章端到端试写！

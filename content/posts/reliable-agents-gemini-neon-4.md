> [!NOTE] 译注与阅读说明
> 本文译自 *Building Reliable AI Agents with Gemini Neon 4*（基于 8 场 Google / 业界生产级 Agent 工程分享提炼的系统实战手册），并补充绘制了 7 幅全链路矢量架构图与流程图。文中以 `Gemini Neon 4` 指代所选的推理模型，实际落地时可替换为你的 SDK 中的具体模型标识；整套架构与模型和开发框架完全解耦。

---

## 1. 核心理念：Agent 不是巨型 Prompt，而是软件系统

一个可靠的 AI Agent 绝不是一段写得很长的 Prompt，而是**围绕大语言模型构建的一套完整软件系统**。

分工原则极其明确：把**语义理解、不确定性下的推理与决策**交给模型；把**精确计算、强制校验、权限控制、关键时序以及不可逆操作**交给确定性代码。

$$
\text{Agent System} = \text{Model} + \text{Tools} + \text{State} + \text{Control Flow} + \text{Guardrails} + \text{Evals}
$$

工程实践黄金映射法则：

| 工作性质 | 负责执行者 | 设计原因 |
| :--- | :--- | :--- |
| **确定性逻辑（计算、权限、状态约束）** | 普通函数或后端服务 | 凡是代码能 100% 保证准确的地方，绝不要去“求模型准确” |
| **模糊语境下的推理与决策** | Gemini Neon 4 | 发挥大模型处理非结构化意图与复杂权衡的强项 |
| **强制执行顺序与合规节点** | 工作流（Workflow）或图（Graph） | 用应用层拓扑锁死必经步骤，杜绝跳步 |
| **需要反复迭代打磨的任务** | 有界循环（Bounded Loop） | 配合外部验证器与硬预算，直到满足客观标准 |
| **不可逆的高风险副作用操作** | 校验 + 人工确认 + 审计日志 | 防止模型幻觉或重复调用造成资金/数据损失 |

> [!INSIGHT] 第一铁律
> **永远不要要求模型“尽量准确”，如果准确性本身可以通过代码来保证。**

---

## 2. 架构选型：从最小可行设计出发

永远从能够解决问题的**最小架构**起步，只在出现**可度量的瓶颈或约束**时才引入更高复杂度。

| 架构形态 | 最适用场景 | 核心优势 | 主要风险 |
| :--- | :--- | :--- | :--- |
| **单智能体（Single Agent）** | 任务范围小、工具少、执行顺序灵活 | 架构极简、自适应强 | 复杂度上升后容易失控跑偏 |
| **顺序工作流（Sequential）** | 步骤始终按固定顺序执行 | 高度可预测、易调试 | 缺乏灵活性，难应对异常分支 |
| **并行工作流（Parallel）** | 存在多个彼此独立的子任务 | 显著降低端到端延迟 | 成本上升、结果归并逻辑变复杂 |
| **智能体团队（Agent Team）** | 拥有稳定且独立的专业职责边界 | 指令、工具与上下文彻底隔离 | 任务委派错误与交接信息丢失 |
| **图工作流（Graph Workflow）** | 含必经步骤、条件分支、人工审批与暂停 | 强控制力与完整可审计性 | 工程编排与状态持久化开销较高 |
| **动态图（Dynamic Graph）** | 工作流形态随输入动态生成 | 极高的任务适应度 | 难以全面测试与约束安全边界 |

### 架构选型决策树

```svg FIG 01 · AI Agent 架构渐进式选型决策树（从极简单 Agent 到有界循环与图编排）
<svg viewBox="0 0 680 390" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arr-1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="arr-1a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Q1 -->
  <rect x="24" y="18" width="356" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="40" y="39" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">STEP 01</text>
  <text x="98" y="39" fill="var(--ink)" font-size="12.5" font-weight="600">单个模型 + 2~5 个工具能否稳定完成？</text>
  <text x="40" y="56" fill="var(--ink-muted)" font-size="10.5">最小起点原则：能简单就绝不过度设计</text>

  <line x1="380" y1="42" x2="452" y2="42" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arr-1a)"/>
  <text x="415" y="35" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10">YES</text>
  <rect x="460" y="20" width="196" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="558" y="40" text-anchor="middle" fill="var(--accent)" font-size="12.5" font-weight="600">单智能体 Single Agent</text>
  <text x="558" y="55" text-anchor="middle" fill="var(--ink-muted)" font-size="10">快速上线 + 追踪验证</text>

  <!-- Down 1->2 -->
  <line x1="202" y1="66" x2="202" y2="90" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>
  <text x="212" y="82" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">NO</text>

  <!-- Q2 -->
  <rect x="24" y="96" width="356" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="40" y="117" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">STEP 02</text>
  <text x="98" y="117" fill="var(--ink)" font-size="12.5" font-weight="600">是否存在稳定、独立的专业职责边界？</text>
  <text x="40" y="134" fill="var(--ink-muted)" font-size="10.5">如物流、账单、风控等各自独立的工具与规范</text>

  <line x1="380" y1="120" x2="452" y2="120" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>
  <text x="415" y="113" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="10">YES</text>
  <rect x="460" y="98" width="196" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.4"/>
  <text x="558" y="118" text-anchor="middle" fill="var(--cobalt)" font-size="12.5" font-weight="600">引入专家子智能体 Team</text>
  <text x="558" y="133" text-anchor="middle" fill="var(--ink-muted)" font-size="10">隔离上下文 + 结构化 Handoff</text>

  <!-- Down 2->3 -->
  <line x1="202" y1="144" x2="202" y2="168" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>

  <!-- Q3 -->
  <rect x="24" y="174" width="356" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="40" y="195" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">STEP 03</text>
  <text x="98" y="195" fill="var(--ink)" font-size="12.5" font-weight="600">有必经步骤、资金操作、审批或合规政策？</text>
  <text x="40" y="212" fill="var(--ink-muted)" font-size="10.5">不可依赖提示词软约束的关键流程</text>

  <line x1="380" y1="198" x2="452" y2="198" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>
  <text x="415" y="191" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="10">YES</text>
  <rect x="460" y="176" width="196" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="558" y="196" text-anchor="middle" fill="var(--accent)" font-size="12.5" font-weight="600">图编排 + 确定性策略节点</text>
  <text x="558" y="211" text-anchor="middle" fill="var(--ink-muted)" font-size="10">Graph Workflow + 持久化暂停</text>

  <!-- Down 3->4 -->
  <line x1="202" y1="222" x2="202" y2="246" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>

  <!-- Q4 -->
  <rect x="24" y="252" width="356" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="40" y="273" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">STEP 04</text>
  <text x="98" y="273" fill="var(--ink)" font-size="12.5" font-weight="600">存在彼此独立的读取或调研子任务？</text>
  <text x="40" y="290" fill="var(--ink-muted)" font-size="10.5">多个查询无数据先后依赖</text>

  <line x1="380" y1="276" x2="452" y2="276" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>
  <text x="415" y="269" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="10">YES</text>
  <rect x="460" y="254" width="196" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="558" y="274" text-anchor="middle" fill="var(--emerald)" font-size="12.5" font-weight="600">并行 Fan-out + Join 归并</text>
  <text x="558" y="289" text-anchor="middle" fill="var(--ink-muted)" font-size="10">压缩延迟、类型化汇聚</text>

  <!-- Down 4->5 -->
  <line x1="202" y1="300" x2="202" y2="324" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>

  <!-- Q5 -->
  <rect x="24" y="330" width="356" height="48" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="40" y="351" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">STEP 05</text>
  <text x="98" y="351" fill="var(--ink)" font-size="12.5" font-weight="600">必须反复迭代直至满足客观质量标准？</text>
  <text x="40" y="368" fill="var(--ink-muted)" font-size="10.5">如代码修复、测试通过、严格格式达标</text>

  <line x1="380" y1="354" x2="452" y2="354" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-1)"/>
  <text x="415" y="347" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="10">YES</text>
  <rect x="460" y="332" width="196" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="558" y="352" text-anchor="middle" fill="var(--amber)" font-size="12.5" font-weight="600">有界循环 + 外部评估器</text>
  <text x="558" y="367" text-anchor="middle" fill="var(--ink-muted)" font-size="10">硬预算 + 失败熔断 + 人工兜底</text>
</svg>
```

### 什么时候不要使用图（Graph）？

不要仅仅因为系统贴了“Agentic”标签就强行上 Graph 框架。很多时候，几个普通函数加上一个单 Agent 更快、更便宜、也更容易维护。只有在你需要**显式控制**以下要素时才引入图编排：
- 强制必经步骤（Required Steps）；
- 并行执行与汇聚（Parallel Execution）；
- 严格的数据依赖（Data Dependencies）；
- 明确的暂停与恢复点（Stopping Points）；
- 人工审批决策点（Human Decisions）；
- 结果生成路径的完整可追溯性（Auditability）。

---

## 3. 推荐的生产级架构与四层防护环

在真实的生产环境中，推理模型绝不应该直接暴露在用户请求与外部世界之间。我们需要用确定性入口、智能路由与四层外围工程体系把模型严密包裹起来：

```svg FIG 02 · 推荐生产级 Agent 架构全景与环绕模型的四层防护体系（Learn / Guard / Review / Score）
<svg viewBox="0 0 680 410" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arr-2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="arr-2a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Top Entry Row -->
  <rect x="20" y="16" width="128" height="42" rx="8" fill="var(--ink)"/>
  <text x="84" y="41" text-anchor="middle" fill="var(--bg)" font-size="12" font-weight="600">User / Event</text>

  <line x1="148" y1="37" x2="180" y2="37" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#arr-2)"/>

  <rect x="186" y="16" width="214" height="42" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="293" y="34" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">输入校验 + 认证鉴权</text>
  <text x="293" y="50" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">Input Validation &amp; AuthN/AuthZ</text>

  <line x1="400" y1="37" x2="432" y2="37" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arr-2a)"/>

  <rect x="438" y="16" width="222" height="42" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="549" y="34" text-anchor="middle" fill="var(--accent)" font-size="12" font-weight="600">确定性路由器 Router</text>
  <text x="549" y="50" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">Deterministic Route Dispatch</text>

  <!-- Routing branches -->
  <path d="M 549 58 L 549 78 L 88 78 L 88 94" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#arr-2)"/>
  <path d="M 244 78 L 244 94" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#arr-2)"/>
  <path d="M 402 78 L 402 94" stroke="var(--ink-muted)" stroke-width="1.3" marker-end="url(#arr-2)"/>
  <path d="M 549 78 L 549 94" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arr-2a)"/>

  <!-- Execution Paths -->
  <rect x="20" y="100" width="136" height="44" rx="7" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="88" y="120" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">简单直接响应</text>
  <text x="88" y="135" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Simple Response</text>

  <rect x="174" y="100" width="140" height="44" rx="7" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="244" y="120" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">单 Agent 循环</text>
  <text x="244" y="135" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Single-Agent Loop</text>

  <rect x="332" y="100" width="140" height="44" rx="7" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="402" y="120" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">顺序工作流</text>
  <text x="402" y="135" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Sequential Flow</text>

  <rect x="490" y="100" width="170" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="575" y="120" text-anchor="middle" fill="var(--accent)" font-size="11.5" font-weight="600">图工作流 Graph</text>
  <text x="575" y="135" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">核心生产编排引擎</text>

  <!-- Graph Internal Box -->
  <rect x="20" y="164" width="640" height="94" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-dasharray="4 3"/>
  <text x="34" y="182" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">GRAPH WORKFLOW NODES · 图引擎内部六类标准节点</text>
  <line x1="575" y1="144" x2="575" y2="164" stroke="var(--accent)" stroke-width="1.4"/>

  <rect x="34" y="194" width="94" height="50" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="81" y="216" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">数据检索</text>
  <text x="81" y="232" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Retrieval</text>

  <rect x="138" y="194" width="102" height="50" rx="6" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="189" y="216" text-anchor="middle" fill="var(--accent)" font-size="10.5" font-weight="600">Gemini 推理</text>
  <text x="189" y="232" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Neon 4 Node</text>

  <rect x="250" y="194" width="96" height="50" rx="6" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="298" y="216" text-anchor="middle" fill="var(--cobalt)" font-size="10.5" font-weight="600">确定性策略</text>
  <text x="298" y="232" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Policy Code</text>

  <rect x="356" y="194" width="94" height="50" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="403" y="216" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">工具执行</text>
  <text x="403" y="232" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Action/Tool</text>

  <rect x="460" y="194" width="94" height="50" rx="6" fill="var(--bg-subtle)" stroke="var(--emerald)"/>
  <text x="507" y="216" text-anchor="middle" fill="var(--emerald)" font-size="10.5" font-weight="600">独立审稿人</text>
  <text x="507" y="232" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Reviewer</text>

  <rect x="564" y="194" width="82" height="50" rx="6" fill="var(--bg-subtle)" stroke="var(--amber)"/>
  <text x="605" y="216" text-anchor="middle" fill="var(--amber)" font-size="10.5" font-weight="600">人工审批</text>
  <text x="605" y="232" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Approval</text>

  <!-- 4 Layers Strip -->
  <rect x="20" y="276" width="150" height="56" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="32" y="296" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">L1 · LEARN 学习</text>
  <text x="32" y="314" fill="var(--ink-muted)" font-size="10">按需加载上下文与技能</text>

  <rect x="183" y="276" width="150" height="56" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="195" y="296" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">L2 · GUARD 护栏</text>
  <text x="195" y="314" fill="var(--ink-muted)" font-size="10">Schema、权限与预算</text>

  <rect x="346" y="276" width="150" height="56" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="358" y="296" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">L3 · REVIEW 审查</text>
  <text x="358" y="314" fill="var(--ink-muted)" font-size="10">生成与评判严格分离</text>

  <rect x="509" y="276" width="151" height="56" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="521" y="296" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">L4 · SCORE 评测</text>
  <text x="521" y="314" fill="var(--ink-muted)" font-size="10">全轨迹评测与回归门禁</text>

  <!-- Bottom Output Bar -->
  <line x1="340" y1="258" x2="340" y2="350" stroke="var(--ink-muted)" stroke-width="1.3" stroke-dasharray="3 3" marker-end="url(#arr-2)"/>
  <rect x="20" y="354" width="640" height="40" rx="8" fill="var(--ink)"/>
  <text x="340" y="378" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="11.5">输出校验 Output Validation  ──▶  不可篡改审计日志 Audit Log  ──▶  返回响应 Response</text>
</svg>
```

### 环绕模型的四层工程体系

1. **第一层 · Learn（精准供给上下文）**：只给 Agent 当前相关的鲜活信息——精简的仓库/领域地图、当前计划与任务状态、相关文档、按需加载的 Skills、确凿用户事实与相关语义记忆。**绝不要把一整本员工手册塞进 System Prompt。**
2. **第二层 · Guard（确定性硬护栏）**：用代码筑牢防线——Schema 校验、类型检查与编译、单元测试与集成测试、Linter、密钥扫描、SAST 与依赖漏洞扫描、时间/步数/Token/费用硬预算、工具与路径白名单，以及**服务端强制鉴权**。
3. **第三层 · Review（独立审查）**：将“生成者”与“评判者”彻底隔离——让 Reviewer 运行在干净独立的新上下文中，逐条对照需求与评分细则（Rubric）；UI 改动检查截图/录屏；代码改动审查 Diff、架构与范围；关键操作保留人工最终审批权。
4. **第四层 · Score（全链路评分）**：评测整个系统脚手架（Harness），而不只是最终回复——覆盖工具选择、参数准确性、调用顺序、交接质量、真实世界结果、延迟与成本、多次运行稳定性，以及改动模型/Prompt/工具后的回归风险。

---

## 4. 工具设计：把工具当作严格契约

工具是模型触达真实世界的接口契约。**工具对外暴露的表面积，必须比底层后端服务更窄、更克制。**

### 优秀工具的 9 项标准

- **职责单一明确**：一个工具只做一件事；
- **严格输入 Schema**：禁止任意扩展字段（`additionalProperties: false`）；
- **结构化返回值**：便于程序校验与后续节点消费；
- **显式错误类型**：区分可重试错误、参数错误与权限拒绝；
- **最小权限原则**：只授予完成该职责所需的最低访问权限；
- **超时控制（Timeout）**：防止慢 I/O 拖死整个 Agent 会话；
- **幂等性（Idempotency）**：写操作务必带幂等键，防止网络重试造成重复扣款/退款；
- **全链路 Trace ID**：便于事后回溯与审计；
- **读写严格分离**：明确标注 `side_effect` 与是否需要人工确认。

```json
{
  "name": "create_refund",
  "description": "仅在退款资格通过服务端校验后执行退款",
  "input_schema": {
    "type": "object",
    "required": ["order_id", "amount", "eligibility_token"],
    "properties": {
      "order_id": { "type": "string" },
      "amount": { "type": "number", "minimum": 0 },
      "eligibility_token": { "type": "string" },
      "idempotency_key": { "type": "string" }
    },
    "additionalProperties": false
  },
  "side_effect": true,
  "requires_confirmation": true
}
```

**反模式（避免宽泛的万能工具）**：
```text
manage_order(order_id, action, options)
```

**推荐做法（拆分为窄而锋利的原子操作）**：
```text
get_order(order_id)
check_refund_eligibility(order_id)
preview_refund(order_id, amount)
create_refund(order_id, amount, eligibility_token, idempotency_key)
```

> [!WARNING] 不可逾越的红线
> 模型绝不应该自己计算精确退款金额、自己审批自己的权限、或在未收到工具确认前宣称操作已成功。这些必须由服务端确定性代码完成。

---

## 5. 图工程（Graph Engineering）核心模式

图（Graph）用数学结构清晰定义工作单元之间的关系，由三要素构成：
- **节点（Node）**：函数、模型调用、子 Agent、等待状态或人工动作；
- **边（Edge）**：流转条件与数据契约；
- **状态（State）**：强类型的工作流状态对象。

```svg FIG 03 · 图工程三大生产级模式：并行扇出扇入（Fan-out/Fan-in）与人工在环暂停恢复（Human-in-the-Loop）
<svg viewBox="0 0 680 310" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arr-3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="arr-3a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Panel A: Fan-out / Fan-in -->
  <rect x="16" y="14" width="648" height="132" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="30" y="34" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PATTERN A · FAN-OUT &amp; FAN-IN (独立只读并发扇出与类型化汇聚)</text>

  <rect x="32" y="64" width="84" height="36" rx="7" fill="var(--ink)"/>
  <text x="74" y="86" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="11">START</text>

  <path d="M 116 82 L 154 82 L 154 54 L 184 54" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-3)"/>
  <line x1="116" y1="82" x2="184" y2="82" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-3)"/>
  <path d="M 154 82 L 154 110 L 184 110" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-3)"/>

  <rect x="190" y="40" width="132" height="26" rx="5" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="256" y="57" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">get_order()</text>

  <rect x="190" y="69" width="132" height="26" rx="5" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="256" y="86" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">get_payment()</text>

  <rect x="190" y="98" width="132" height="26" rx="5" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="256" y="115" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">get_history()</text>

  <path d="M 322 54 L 354 54 L 354 82 L 386 82" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-3)"/>
  <line x1="322" y1="82" x2="386" y2="82" stroke="var(--ink-muted)" stroke-width="1.4"/>
  <path d="M 322 110 L 354 110 L 354 82" stroke="var(--ink-muted)" stroke-width="1.4"/>

  <rect x="392" y="64" width="96" height="36" rx="7" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="440" y="86" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">JOIN 汇聚</text>

  <line x1="488" y1="82" x2="520" y2="82" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-3)"/>

  <rect x="526" y="64" width="120" height="36" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="586" y="86" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">policy_check</text>

  <!-- Panel B: Human in the Loop -->
  <rect x="16" y="162" width="648" height="134" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="30" y="182" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PATTERN B · HUMAN-IN-THE-LOOP (应用层持久化暂停与事件唤醒，而非 Prompt 假装等待)</text>

  <rect x="32" y="218" width="114" height="38" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="89" y="241" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">proposed_action</text>

  <line x1="146" y1="237" x2="176" y2="237" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-3)"/>

  <rect x="182" y="218" width="102" height="38" rx="7" fill="var(--bg-subtle)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="233" y="241" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">risk_check</text>

  <!-- High risk branch -->
  <path d="M 284 228 L 326 208 L 352 208" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arr-3a)"/>
  <text x="316" y="203" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5">HIGH RISK</text>
  <rect x="358" y="191" width="154" height="34" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="435" y="212" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">WAITING_FOR_APPROVAL</text>

  <path d="M 512 208 L 534 208 L 534 228 L 548 228" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#arr-3a)"/>
  <text x="530" y="198" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">resume(event)</text>

  <!-- Low risk branch -->
  <path d="M 284 246 L 326 266 L 520 266 L 534 246 L 548 246" stroke="var(--emerald)" stroke-width="1.4" marker-end="url(#arr-3)"/>
  <text x="396" y="280" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9.5">LOW RISK · 自动放行</text>

  <rect x="554" y="218" width="96" height="38" rx="7" fill="var(--ink)"/>
  <text x="602" y="241" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="10.5">execute()</text>
</svg>
```

### 确定性路由 vs 模型路由

当候选项集合是封闭的，且判断信号已经存在于结构化数据中时，**务必用确定性代码做路由**：

```python
def route(case):
    if case.missing_fields:
        return "request_information"
    if case.requires_exception:
        return "human_review"
    if case.eligible:
        return "execute_action"
    return "reject"
```

只有当输入是开放式自然语言、普通规则无法可靠分类时，才让 `Gemini Neon 4` 充当路由器——而且**模型输出路由目标后，必须在应用层对照白名单做校验**。

关于 **Human-in-the-Loop（人工在环）**：绝不要在 Prompt 里写“请你等待人类回复后再执行”来模拟审批，而必须在**应用层真正挂起工作流、持久化当前状态**，等外部收到人工审批事件（`resume(event)`）后再唤醒执行。

---

## 6. 循环工程（Loop Engineering）：给自主性套上缰绳

循环非常适合**有界、重复、可客观验证**的任务（如修 Bug、跑测试、打磨结构化产物）。

```svg FIG 04 · 有界自修正循环（Bounded Loop）与硬预算 / 连续失败熔断机制
<svg viewBox="0 0 680 250" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arr-4" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="arr-4a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
    <marker id="arr-4e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--emerald)"/>
    </marker>
  </defs>

  <!-- Main Loop Steps -->
  <rect x="20" y="34" width="102" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="71" y="54" text-anchor="middle" fill="var(--ink)" font-size="12" font-weight="600">Plan 规划</text>
  <text x="71" y="69" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Gemini Neon 4</text>

  <line x1="122" y1="56" x2="148" y2="56" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#arr-4)"/>

  <rect x="154" y="34" width="106" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.3"/>
  <text x="207" y="54" text-anchor="middle" fill="var(--cobalt)" font-size="12" font-weight="600">Act 校验执行</text>
  <text x="207" y="69" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Allowlist Guard</text>

  <line x1="260" y1="56" x2="286" y2="56" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#arr-4)"/>

  <rect x="292" y="34" width="104" height="44" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="344" y="54" text-anchor="middle" fill="var(--ink)" font-size="12" font-weight="600">Observe 观测</text>
  <text x="344" y="69" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">外部真实反馈</text>

  <line x1="396" y1="56" x2="422" y2="56" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#arr-4)"/>

  <rect x="428" y="34" width="114" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="485" y="54" text-anchor="middle" fill="var(--accent)" font-size="12" font-weight="600">Check 评估</text>
  <text x="485" y="69" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">独立外部评估器</text>

  <!-- Pass Exit -->
  <line x1="542" y1="56" x2="574" y2="56" stroke="var(--emerald)" stroke-width="1.6" marker-end="url(#arr-4e)"/>
  <text x="558" y="48" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="9.5">PASS</text>
  <rect x="580" y="34" width="80" height="44" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="620" y="60" text-anchor="middle" fill="var(--emerald)" font-size="12" font-weight="600">成功交付</text>

  <!-- Circuit Breaker Check -->
  <line x1="485" y1="78" x2="485" y2="122" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-4)"/>
  <text x="495" y="104" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">FAIL</text>

  <rect x="282" y="128" width="266" height="54" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="415" y="149" text-anchor="middle" fill="var(--amber)" font-size="11.5" font-weight="600">硬预算与熔断检查 Circuit Breaker</text>
  <text x="415" y="168" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="8.6">max_iter · duration · cost · repeat_fail ≥ 2</text>

  <!-- Retry loop back -->
  <path d="M 282 155 L 71 155 L 71 84" stroke="var(--ink-muted)" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#arr-4)"/>
  <text x="176" y="147" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">预算未耗尽 · Improve 下一轮迭代</text>

  <!-- Escalate to human -->
  <line x1="548" y1="155" x2="574" y2="155" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arr-4a)"/>
  <rect x="580" y="133" width="80" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="620" y="152" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="600">升级人工</text>
  <text x="620" y="167" text-anchor="middle" fill="var(--ink-muted)" font-size="9">Escalate</text>

  <!-- Footer Note -->
  <rect x="20" y="204" width="640" height="32" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="340" y="224" text-anchor="middle" fill="var(--ink-secondary)" font-size="11">四大反模式：无终止条件的失控烧钱 · 同上下文自卖自夸 · “把它改好点”等模糊目标 · 单个循环企图产出庞大系统</text>
</svg>
```

每一个生产循环都必须配备 7 项硬约束：`max_iterations`、`max_duration`、`max_tokens / max_cost`、客观可测的成功条件、动作白名单、连续失败熔断规则，以及预算耗尽后的**人工升级兜底**：

```python
def run_loop(task, budget, evaluator):
    state = create_state(task)

    for attempt in range(budget.max_iterations):
        proposal = gemini_neon_4.act(state)
        action = validate_action(proposal.action)
        observation = execute(action)
        score = evaluator.evaluate(task, observation)
        state.record(proposal, observation, score)

        if score.passed:
            return success(state)
        if state.cost >= budget.max_cost:
            break
        if state.repeated_failure_count >= 2:
            break

    return escalate_to_human(state)
```

---

## 7. 智能体团队与结构化交接（Handoffs）

只有当一个“专家 Agent”确实拥有独立的**指令集、专属工具、隔离上下文、完成标准与职责边界**时，拆分多智能体才有意义。所有专家完全可以共用同一个底层推理模型——区分角色的是契约与上下文，而不是换壳。

**绝不要用自由文本摘要做跨 Agent 交接**，尽可能采用强类型 JSON 交接契约：

```json
{
  "task_id": "case-123",
  "from": "shipping_agent",
  "to": "billing_agent",
  "status": "completed",
  "facts": {
    "carrier_status": "lost",
    "tracking_id": "TRK-42"
  },
  "evidence": ["carrier-api:response-991"],
  "uncertainties": [],
  "requested_next_action": "check_refund_eligibility"
}
```

多智能体系统必须专项评估两点：
1. **委派准确性**：协调者是否把任务交给了正确的专家？
2. **信息保真度**：交接过程是否准确传递了事实，有没有悄悄弄丢用户中途补充的最新变更？

---

## 8. 上下文与技能（Skills）：渐进式披露

臃肿的 System Prompt 不仅容易过时，还会挤占宝贵的推理注意力。成熟系统应当采用 **Progressive Disclosure（渐进式披露）**，将技能加载拆分为三阶段：

1. **发现阶段（Discovery）**：仅读取技能名称与简短描述；
2. **激活阶段（Activation）**：当任务匹配时，再加载主说明书 `SKILL.md`；
3. **执行阶段（Execution）**：按需加载配套参考文档与校验脚本。

```text
skills/
  refund-processing/
    SKILL.md
    references/
      policy.md
      error-codes.md
    scripts/
      validate_refund.py
```

同时，用一份简明扼要的**仓库地图（Repository Map）**替代动辄上万字的手册：

```markdown
# Repository map

- API: `src/api/`
- Domain rules: `src/domain/`
- Tool adapters: `src/tools/`
- Agent workflows: `src/agents/`
- Evals: `evals/`
- Commands: `docs/development.md`

Before editing, locate the nearest tests and read the relevant domain rule.
```

---

## 9. Agent 记忆架构：切忌全部塞进同一个向量库

记忆不是单一数据库，而应按照**精确度与生命周期**拆分为四种截然不同的存储层：

| 记忆类型 | 典型示例 | 存储介质 | 检索方式 |
| :--- | :--- | :--- | :--- |
| **会话状态（Session State）** | 当前目标、中间工具结果 | 运行时 / Session 存储 | 精确读取 |
| **结构化事实（Structured Facts）** | 订单号、日期、订阅状态 | SQL / 事务型数据库 | 基于主键精确查询 |
| **语义理解（Semantic Memory）** | 稳定的用户偏好与行为模式 | 向量库 / Memory Bank | 相似度检索 |
| **原始制品（Raw Artifacts）** | 音频、视频、大文件、日志 | 对象存储（Object Storage） | 显式引用指针 |

```svg FIG 05 · 四层混合记忆架构与会话全生命周期（精确事实同步写 · 语义记忆异步提取）
<svg viewBox="0 0 680 280" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arr-5" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <!-- Phase 1: Session Start -->
  <rect x="16" y="20" width="196" height="238" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="32" y="44" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">01 · SESSION START</text>
  <text x="32" y="61" fill="var(--ink)" font-size="13" font-weight="600">会话启动：组装有界上下文</text>

  <rect x="30" y="78" width="168" height="44" rx="7" fill="var(--bg-subtle)" stroke="var(--cobalt)"/>
  <text x="42" y="97" fill="var(--ink)" font-size="11" font-weight="600">读取 SQL 精确事实</text>
  <text x="42" y="112" fill="var(--ink-muted)" font-size="9.5">订单 / 权限 / 订阅状态</text>

  <rect x="30" y="132" width="168" height="44" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="42" y="151" fill="var(--ink)" font-size="11" font-weight="600">检索相关语义记忆</text>
  <text x="42" y="166" fill="var(--ink-muted)" font-size="9.5">长期偏好 / 交互模式</text>

  <rect x="30" y="186" width="168" height="54" rx="7" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="114" y="209" text-anchor="middle" fill="var(--cobalt)" font-size="11.5" font-weight="600">构建 Bounded Context</text>
  <text x="114" y="226" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">严格控制 Token 预算上限</text>

  <line x1="212" y1="138" x2="238" y2="138" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#arr-5)"/>

  <!-- Phase 2: During Session -->
  <rect x="244" y="20" width="194" height="238" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="260" y="44" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">02 · DURING SESSION</text>
  <text x="260" y="61" fill="var(--ink)" font-size="13" font-weight="600">会话中：快慢双轨写入</text>

  <rect x="258" y="84" width="166" height="68" rx="7" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="270" y="106" fill="var(--accent)" font-size="11.5" font-weight="600">同步落库（Sync）</text>
  <text x="270" y="124" fill="var(--ink-secondary)" font-size="10">已确认事实立即写入</text>
  <text x="270" y="140" fill="var(--ink-muted)" font-size="9.5">保证强一致性与可回滚</text>

  <rect x="258" y="168" width="166" height="68" rx="7" fill="var(--bg-subtle)" stroke="var(--border-strong)"/>
  <text x="270" y="190" fill="var(--ink)" font-size="11.5" font-weight="600">异步入队（Async）</text>
  <text x="270" y="208" fill="var(--ink-secondary)" font-size="10">语义提取移出主链路</text>
  <text x="270" y="224" fill="var(--ink-muted)" font-size="9.5">绝不阻塞实时响应延迟</text>

  <line x1="438" y1="138" x2="464" y2="138" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#arr-5)"/>

  <!-- Phase 3: Session End -->
  <rect x="470" y="20" width="194" height="238" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="486" y="44" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">03 · SESSION END</text>
  <text x="486" y="61" fill="var(--ink)" font-size="13" font-weight="600">会话结束：沉淀与治理</text>

  <rect x="484" y="78" width="166" height="44" rx="7" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="496" y="97" fill="var(--ink)" font-size="11" font-weight="600">提炼高信号持久认知</text>
  <text x="496" y="112" fill="var(--ink-muted)" font-size="9.5">拒绝把原始媒体直接当记忆</text>

  <rect x="484" y="132" width="166" height="44" rx="7" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="496" y="151" fill="var(--ink)" font-size="11" font-weight="600">去重 / 合并 / TTL 过期</text>
  <text x="496" y="166" fill="var(--ink-muted)" font-size="9.5">防止陈旧偏好污染记忆库</text>

  <rect x="484" y="186" width="166" height="54" rx="7" fill="var(--emerald-soft)" stroke="var(--emerald)"/>
  <text x="567" y="208" text-anchor="middle" fill="var(--emerald)" font-size="11" font-weight="600">溯源 + 置信度 + 用户可控</text>
  <text x="567" y="225" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">支持用户查看、修正与删除</text>
</svg>
```

每条语义记忆都应当记录来源（Provenance）、时间、归属人、置信度与过期/删除策略：

```json
{
  "memory_id": "mem-123",
  "user_id": "user-42",
  "statement": "Prefers concise technical answers",
  "confidence": 0.86,
  "source_session_ids": ["session-7", "session-12"],
  "created_at": "2026-11-01T10:00:00Z",
  "last_confirmed_at": "2026-11-28T08:30:00Z",
  "expires_at": null,
  "sensitivity": "low"
}
```

---

## 10. 评测策略：结果与轨迹双重验证

评测 Agent 必须覆盖两个层次：**结果（Outcome，最终答案对不对）** 与 **轨迹（Trajectory，中间步骤走得对不对）**。一段听起来极其有说服力的回复，并不能证明外部世界的操作真的发生了。

| 评测对象 | 评测方法 | 最佳适用场景 |
| :--- | :--- | :--- |
| **参考答案** | 精确比对或语义相似度比对 | 答案唯一稳定的基准任务 |
| **需求约束** | 规则检查器（Checker） | 存在多种合法解的开放任务 |
| **精确事实与规则** | 确定性代码断言 | 日期、限额、Schema、权限合规 |
| **语义质量与完整性** | LLM-as-a-Judge 裁判 | 清晰度、完备性与评分细则（Rubric）对齐 |

**优先使用确定性代码校验，只在评判标准确实需要语义理解时才动用裁判模型。**

### 评测集必须覆盖的 10 类场景
1. 正常成功路径；2. 边界值；3. 缺失或相互冲突的数据；4. 工具不可用或超时；5. 重复触发副作用请求（测幂等）；6. 多轮对话中需求临时变更；7. 提示词注入攻击（Prompt Injection）；8. 错误的跨 Agent 交接；9. 延迟与预算超限；10. 用户中途取消或拒绝确认。

### 工具评测与“评测评估器本身”
- **工具专项核查**：是否选对工具、参数是否精确、调用顺序是否合规、有无多余调用、有无重复副作用、以及最终回复是否与真实工具返回值一致（涉及资金与写操作务必在沙盒/Mock 下运行）。
- **测试你的裁判（Test the Evaluator）**：在信任任何评估器之前，必须先用标注样本验证——已知正确解能过、已知错误解必挂、多种合法解均能通过、评估器不会默默替不完整回答脑补加分、且换种措辞后评分保持一致。
- **稳定性发布门禁**：一次跑通不代表可靠，关键用例必须多次重复执行统计通过率：

```yaml
release_gate:
  critical_cases_pass_rate: 100%
  overall_pass_rate: ">= 95%"
  side_effect_errors: 0
  p95_latency: "<= target"
  mean_cost: "<= budget"
```

---

## 11. CI/CD 与确定性质量门禁

在动用昂贵的语义审查与人工审批之前，先用便宜、客观、毫秒级的确定性检查挡掉绝大多数低级错误：

```svg FIG 06 · 分层 CI/CD 确定性门禁流水线（从低成本静态检查到语义审查与人工发布）
<svg viewBox="0 0 680 226" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="arr-6" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="arr-6a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Row 1: Cheap Deterministic Gates -->
  <text x="20" y="24" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">STAGE 1 · 低成本确定性门禁（毫秒~秒级，客观零歧义）</text>

  <rect x="20" y="34" width="90" height="36" rx="6" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="65" y="56" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">format</text>
  <line x1="110" y1="52" x2="124" y2="52" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="130" y="34" width="84" height="36" rx="6" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="172" y="56" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">lint</text>
  <line x1="214" y1="52" x2="228" y2="52" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="234" y="34" width="98" height="36" rx="6" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="283" y="56" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">typecheck</text>
  <line x1="332" y1="52" x2="346" y2="52" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="352" y="34" width="102" height="36" rx="6" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="403" y="56" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">unit tests</text>
  <line x1="454" y1="52" x2="468" y2="52" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="474" y="34" width="186" height="36" rx="6" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="567" y="56" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5">integration + secret/SAST</text>

  <!-- Connector down -->
  <path d="M 567 70 L 567 88 L 79 88 L 79 112" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#arr-6a)"/>

  <!-- Row 2: Policy, Evals, Review, Deploy -->
  <text x="100" y="107" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">STAGE 2 · 策略合规、Agent 回归评测与独立审批</text>

  <rect x="20" y="118" width="118" height="42" rx="7" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="79" y="143" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">策略合规校验</text>
  <line x1="138" y1="139" x2="154" y2="139" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="160" y="118" width="124" height="42" rx="7" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="222" y="143" text-anchor="middle" fill="var(--accent)" font-size="11.5" font-weight="600">Agent Evals</text>
  <line x1="284" y1="139" x2="300" y2="139" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="306" y="118" width="126" height="42" rx="7" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="369" y="143" text-anchor="middle" fill="var(--emerald)" font-size="11.5" font-weight="600">独立语义审查</text>
  <line x1="432" y1="139" x2="448" y2="139" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="454" y="118" width="102" height="42" rx="7" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.4"/>
  <text x="505" y="143" text-anchor="middle" fill="var(--amber)" font-size="11.5" font-weight="600">人工审批</text>
  <line x1="556" y1="139" x2="572" y2="139" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#arr-6)"/>

  <rect x="578" y="118" width="82" height="42" rx="7" fill="var(--ink)"/>
  <text x="619" y="143" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">DEPLOY</text>

  <!-- Anti-gaming footer -->
  <rect x="20" y="178" width="640" height="34" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="340" y="199" text-anchor="middle" fill="var(--ink-secondary)" font-size="10.5">防作弊铁律：门禁配置移出 Agent 写权限 · 拦截擅自 skip/删断言 · 新测试须先在旧代码上变红 · 失败返回精确行号与规则 ID</text>
</svg>
```

### 防止 Agent “糊弄测试”（Prevent Gaming the Tests）
- 新增测试用例必须**先在旧实现上运行失败**，证明其有效捕获问题；
- 修改既有测试必须走单独的人工审批；
- 自动拦截异常的 `skip` 标记、被削弱的断言以及被关闭的 Linter 规则；
- 禁止测试覆盖率或测试数量无故下降；
- 强制锁定依赖文件（Lock File）并扫描新增依赖；
- **将门禁配置本身置于 Agent 的写权限范围之外**；
- 重复执行测试以揪出不稳定用例（Flakiness）。

当门禁失败时，把**原始诊断信号**（规则 ID、文件路径、行号、断言差异）直接返还给 Agent 自我修复；超过有限重试次数后立即停机并升级人工。

---

## 12. 可观测性（Observability）

每一次 Agent 运行都必须产出可用于调试与离线评测的完整追踪记录（Trace）。

**最小标准事件流**：
```text
run_started → context_loaded → model_called → tool_requested → tool_validated
→ tool_completed → route_selected → approval_requested → approval_received
→ memory_written → evaluation_completed → run_completed / run_failed / run_escalated
```

**必录核心字段**：`run_id` / `trace_id` / `user_id`、时间戳与各阶段耗时、模型/Prompt/工具版本号、工具名称与**脱敏过滤后的参数**、Token 用量与费用、校验结果、图状态流转路径、以及最终终止原因。**严禁将密钥或未脱敏敏感数据写入日志。**

---

## 13. 推荐项目目录结构

```text
agent-system/
  app/
    api/
    models/
    agents/
      coordinator.py
      specialists/
    workflows/
      main_graph.py
      state.py
      routes.py
    tools/
      read/
      write/
      schemas/
    memory/
      session.py
      structured.py
      semantic.py
    policies/
    reviewers/
    observability/
  skills/
  prompts/
    system.md
    reviewer.md
  evals/
    cases/
    rubrics/
    metrics/
    regression/
  tests/
  docs/
    architecture.md
    repository-map.md
    operations.md
```

---

## 14. Gemini Neon 4 系统提示词模板

用提示词明确定义行为边界与输出契约，但**绝不用它替代应用层控制**（JSON 必须在应用层强制校验并拒绝未知动作）：

```markdown
# Role
You are the reasoning component of an agent system. You may act only through the provided tools and within the current workflow.

# Objective
Achieve the user's goal using confirmed facts and the minimum necessary number of actions.

# Rules
1. Never invent tool results, external facts, or completed actions.
2. Validate required arguments before requesting a tool.
3. Do not claim success until a tool returns confirmation.
4. If data conflicts, expose the conflict and request a decision.
5. Do not perform an irreversible action without required confirmation.
6. Stop once the success criteria are satisfied.
7. Do not repeat an action indefinitely; return a structured blocker.
8. Separate facts, inferences, and assumptions.

# Output contract (JSON)
{
  "status": "continue | done | needs_input | blocked",
  "reasoning_summary": "brief explanation",
  "facts_used": [],
  "next_action": { "type": "tool | response | handoff", "name": "...", "arguments": {} },
  "uncertainties": [],
  "success_evidence": []
}
```

---

## 15. 独立审查者（Independent Reviewer）提示词模板

```markdown
# Role
You are an independent reviewer. You did not create the result and must not defend the primary agent's decisions.

# Inputs
- original task
- acceptance criteria
- facts and evidence
- tool trace
- produced result

# Review procedure
1. Evaluate every acceptance criterion separately.
2. Verify that claims are supported by evidence.
3. Identify missing requirements and unintended side effects.
4. Separate blocking defects from recommendations.
5. Do not silently repair the result.

# Output (JSON)
{
  "verdict": "pass | fail | uncertain",
  "score": 0.0,
  "blocking_issues": [],
  "non_blocking_issues": [],
  "evidence_checked": [],
  "recommended_next_step": "accept | revise | human_review"
}
```

---

## 16. 六阶段落地演进路线图

```svg FIG 07 · AI Agent 从原型到生产加固的六阶段演进路线图
<svg viewBox="0 0 680 264" fill="none" xmlns="http://www.w3.org/2000/svg">
  <!-- Row 1: Phases 1-3 -->
  <rect x="16" y="16" width="204" height="106" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="30" y="38" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 01 · 基线 Baseline</text>
  <text x="30" y="58" fill="var(--ink-secondary)" font-size="10.5">• 单 Agent + 2~5 只读工具</text>
  <text x="30" y="75" fill="var(--ink-secondary)" font-size="10.5">• 严格 Schema + 全量追踪</text>
  <text x="30" y="92" fill="var(--ink-secondary)" font-size="10.5">• 步数/费用硬上限</text>
  <text x="30" y="109" fill="var(--ink-secondary)" font-size="10.5">• 20–30 条基础评测集</text>

  <rect x="238" y="16" width="204" height="106" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="252" y="38" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 02 · 安全写操作</text>
  <text x="252" y="58" fill="var(--ink-secondary)" font-size="10.5">• 读写工具严格分离</text>
  <text x="252" y="75" fill="var(--ink-secondary)" font-size="10.5">• 幂等键 + 策略校验</text>
  <text x="252" y="92" fill="var(--ink-secondary)" font-size="10.5">• 副作用确认 + 审计日志</text>
  <text x="252" y="109" fill="var(--ink-secondary)" font-size="10.5">• 评测引入 Mock 工具</text>

  <rect x="460" y="16" width="204" height="106" rx="9" fill="var(--bg-elevated)" stroke="var(--cobalt)"/>
  <text x="474" y="38" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 03 · 工作流编排</text>
  <text x="474" y="58" fill="var(--ink-secondary)" font-size="10.5">• 强类型状态 + 策略节点</text>
  <text x="474" y="75" fill="var(--ink-secondary)" font-size="10.5">• 确定性路由分发</text>
  <text x="474" y="92" fill="var(--ink-secondary)" font-size="10.5">• 状态持久化与人工审批恢复</text>
  <text x="474" y="109" fill="var(--ink-secondary)" font-size="10.5">• 独立只读并发 Fan-out</text>

  <!-- Row 2: Phases 4-6 -->
  <rect x="16" y="140" width="204" height="106" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="30" y="162" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 04 · 专家拆分</text>
  <text x="30" y="182" fill="var(--ink-secondary)" font-size="10.5">• 仅按稳定边界拆分专家</text>
  <text x="30" y="199" fill="var(--ink-secondary)" font-size="10.5">• 强类型结构化 Handoff</text>
  <text x="30" y="216" fill="var(--ink-secondary)" font-size="10.5">• 专家与协调者独立评测</text>
  <text x="30" y="233" fill="var(--ink-secondary)" font-size="10.5">• 多智能体总成本控制</text>

  <rect x="238" y="140" width="204" height="106" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="252" y="162" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 05 · 分层记忆</text>
  <text x="252" y="182" fill="var(--ink-secondary)" font-size="10.5">• 会话状态 + 结构化事实</text>
  <text x="252" y="199" fill="var(--ink-secondary)" font-size="10.5">• 带溯源的语义记忆库</text>
  <text x="252" y="216" fill="var(--ink-secondary)" font-size="10.5">• 异步离线语义提取</text>
  <text x="252" y="233" fill="var(--ink-secondary)" font-size="10.5">• 用户自助查看与删除</text>

  <rect x="460" y="140" width="204" height="106" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="474" y="162" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">PHASE 06 · 生产加固</text>
  <text x="474" y="182" fill="var(--ink)" font-size="10.5">• 确定性门禁 + 独立审稿人</text>
  <text x="474" y="199" fill="var(--ink)" font-size="10.5">• CI 自动化回归评测</text>
  <text x="474" y="216" fill="var(--ink)" font-size="10.5">• 灰度发布与一键回滚</text>
  <text x="474" y="233" fill="var(--ink)" font-size="10.5">• 每次线上事故沉淀为用例</text>
</svg>
```

---

## 17. 十五条典型反模式（Anti-Patterns）

- 用一段巨型 Prompt 替代系统架构；
- 给模型授予执行任意动作的超级权限；
- 不对工具的输入或输出做 Schema 校验；
- 让 Agent 在同一个被污染的上下文里给自己打分；
- 循环缺少步数、时长与费用硬预算；
- 把验收目标写成模糊的“把它改得更好”；
- 把所有类型的记忆一股脑塞进一个向量数据库；
- 执行带副作用的操作却没有幂等键（Idempotency Key）；
- 仅靠 Prompt 措辞实现“人工审批”；
- 把一次成功的 Demo 演示当成生产可靠的证据；
- 允许 Agent 修改测试代码和质量门禁配置；
- 一遇到瓶颈就本能地“再多加几个 Agent”；
- 对存在先后依赖的步骤强行并发；
- 把整段原始聊天记录丢给下游，而不是传递结构化 Handoff；
- 缺乏外部真实反馈证据就宣称任务成功。

---

## 18. 生产级上线交互检查清单（可直接勾选自检）

### 架构设计
- [ ] 每一次模型调用都有清晰、不可替代的存在理由
- [ ] 所有精确规则均由确定性代码实现
- [ ] 强制时序由工作流或图引擎保证
- [ ] 并行分支之间确实不存在数据依赖
- [ ] 每个 Agent 都有清晰的职责边界

### 工具与安全
- [ ] 所有工具输入输出均具备严格 Schema
- [ ] 只读操作与写操作彻底分离
- [ ] 副作用操作具备幂等键且触发人工确认
- [ ] 权限校验在服务端强制执行
- [ ] 密钥对模型不可见且绝不进入日志
- [ ] Agent 无法修改自身的质量门禁与测试规则

### 循环与预算
- [ ] 已配置迭代次数、时长、Token 与成本硬预算
- [ ] 成功条件客观可程序化检验
- [ ] 连续重复失败自动熔断停止
- [ ] 具备完善的人工升级通道

### 记忆体系
- [ ] 会话状态、结构化事实、语义记忆与原始制品已分层存储
- [ ] 记忆附带来源溯源与置信度
- [ ] 语义提取异步执行，不阻塞实时请求链路
- [ ] 支持 TTL 过期、用户修正与删除

### 评测与可观测性
- [ ] 同时评测最终结果（Outcome）与执行轨迹（Trajectory）
- [ ] 覆盖工具选择、参数、顺序、多轮变更与跨 Agent 交接
- [ ] 评估器本身已通过标注样本验证，关键用例多次重复运行
- [ ] 回归失败会阻断发布，每次运行均有完整 Trace 与版本号记录，线上事故沉淀为回归用例

---

## 19. 十句浓缩工程口诀

> [!INSIGHT] Compact Operating Formula
> 1. 从单个 Agent 起步。
> 2. 只给它窄而锋利的工具。
> 3. 把精确规则搬进确定性代码。
> 4. 把必经步骤放进图（Graph）里。
> 5. 让彼此独立的步骤并行执行。
> 6. 为每个循环套上硬预算与可度量目标。
> 7. 将生成与评判彻底隔离。
> 8. 精确存储事实，语义存储理解。
> 9. 同时评测结果与执行路径。
> 10. 没有确定性门禁与回归评测，绝不上线发布。

---

## 20. 参考资料来源

本实战手册综合整理自以下 8 场深度技术分享视频的字幕与笔记（按工程主题重新编排而非逐字转录）：

1. [Graph Engineering with ADK](https://youtu.be/Mzr7byMFy_4)
2. [Why everyone is talking about graphs in AI (and when to skip them)](https://youtu.be/2sS9XS-Fw90)
3. [4 ways loop engineering fails (and how to fix them)](https://youtu.be/ruNekO9De8E)
4. [Building a custom evaluation for your agent](https://youtu.be/GatM9XV0gOw)
5. [3 ways to design your agentic system](https://youtu.be/czosBPhFnDI)
6. [AI Agent Memory Architecture](https://youtu.be/8C4bh59FtsI)
7. [How Google engineers build AI agents in production](https://youtu.be/BKVDdL1InsA)
8. [AI agent design patterns](https://youtu.be/GDm_uH6VxPY)

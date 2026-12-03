## 一、为什么写了 `SKILL.md` 不等于能力变强：Skill 的三大隐形陷阱

随着 Claude Code、Codex、Cursor、Antigravity 等现代 Agent 生态把 **Agent Skills（以 `SKILL.md` 为核心、附带脚本与参考资料的渐进式模块化技能包）** 确立为事实标准，越来越多团队开始把业务 SOP、代码规范、部署流程封装成一个个 Skill。

但现实往往比想象骨感——**因为 Skill 本质上是用自然语言驱动的动态程序模块，它既不像传统代码那样能靠编译器保证正确，也不像单轮 Prompt 那样容易肉眼验收。**

在真实工程中，一个未经系统测评就仓促上线的 Skill，通常会撞上三类典型失败模式：

1. **路由失灵（Non-Triggering / Over-Triggering）**：该调用时 Agent 根本没意识到要加载这个 Skill（漏触发）；或者 `description` 写得太宽泛，毫不相干的任务也把它拉进上下文，白白烧掉数千 Token 制造噪声（误触发）。
2. **负迁移（Negative Transfer）**：最反直觉却最常发生——**加载了 `SKILL.md` 之后，Agent 的表现反而比不加载任何 Skill（Zero-shot Baseline）更差！** 臃肿、自相矛盾或过度死板的指令会束缚前沿模型原本的推理能力。
3. **模型升级漂移（Behavioral Drift）**：基础模型迭代换代后，原本在旧版本上严丝合缝的 Skill 话术，在新模型上突然触发过激或完全失效，而团队毫无察觉。

> [!INSIGHT] Skill 测评的第一原则
> **不要问“这个 Skill 看起来写得专不专业”，而要问：“加载它之后，是否在真实任务分布上带来了显著、可复现、且大于上下文成本的净增益（Skill Lift）？”**

---

## 二、行业主流 Skill 测评方法全景

过去一年，行业内围绕 Agent Skills 的测评已经从“随手试两句”演进为两股互补的工程范式：**面向开发迭代的微观闭环（以 Anthropic `skill-creator` 为代表）**，以及**面向横向对比的宏观基准（以 `SkillsBench` 等学术/开源框架为代表）**。

| 测评范式 / 代表方案 | 核心定位 | 关键方法论与指标 | 最适用场景 |
| :--- | :--- | :--- | :--- |
| **Anthropic `skill-creator` 四步闭环** | 单个 Skill 的研发与迭代打磨 | `Create → Eval → Blind A/B Improve → Benchmark`；独立的 Trigger 集优化 `description`；盲评对比器（Comparator）+ 多次运行均值/方差统计 | 团队日常编写、重构、发布企业内部 Skill |
| **SkillsBench 宏观配对基准** | 衡量 Skill 体系的真实认知增益 | 三组对照（**No Skills** vs **Curated Skills** vs **Self-Generated Skills**）；容器沙盒多轮执行；任务描述绝不点名 Skill，强制自然发现与多 Skill 组合；采用归一化增益 $g$ | 评估不同基础模型、Harness 或技能库整体实力 |
| **CI 自动化回归框架（Promptfoo / 自研 Harness）** | 生产环境防退化门禁 | YAML 声明式测试矩阵；确定性断言 + LLM 裁判混合评分；跨模型版本回归追踪 Token、延迟与通过率 | 团队 Skill 仓库合并 PR 前的 CI 质量门禁 |

把这些行业最佳实践收拢到一起，我们可以建立一套清晰的 **Agent Skill 五维测评金字塔**：

```svg FIG 01 · Agent Skill 五维测评体系全景（从路由触发、净增益对比到安全与效率防线）
<svg viewBox="0 0 680 330" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="sk-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
  </defs>

  <!-- 5 Stacked Horizontal Layers -->
  <!-- L5 -->
  <rect x="24" y="16" width="632" height="50" rx="8" fill="var(--bg-elevated)" stroke="var(--amber)" stroke-width="1.3"/>
  <rect x="24" y="16" width="142" height="50" rx="8" fill="var(--amber-soft)"/>
  <text x="95" y="38" text-anchor="middle" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L5 · 效率与安全</text>
  <text x="95" y="54" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Cost &amp; Security</text>
  <text x="184" y="37" fill="var(--ink)" font-size="12" font-weight="600">渐进式 Token 开销 · 多 Skill 共存冲突 · 提示注入防御</text>
  <text x="184" y="54" fill="var(--ink-muted)" font-size="10.5">检验挂载 10+ 技能时是否互相抢路由、脚本是否越权</text>

  <!-- L4 -->
  <rect x="24" y="78" width="632" height="50" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)" stroke-width="1.3"/>
  <rect x="24" y="78" width="142" height="50" rx="8" fill="var(--emerald-soft)"/>
  <text x="95" y="100" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L4 · 盲评与稳定性</text>
  <text x="95" y="116" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Blind A/B &amp; Pass^k</text>
  <text x="184" y="99" fill="var(--ink)" font-size="12" font-weight="600">版本迭代盲评（v1 vs v2） · 多次采样均值与方差 · Pass^k 稳定性</text>
  <text x="184" y="116" fill="var(--ink-muted)" font-size="10.5">剥离版本号偏见，用 k ≥ 3 重复运行压住随机波动</text>

  <!-- L3 -->
  <rect x="24" y="140" width="632" height="50" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <rect x="24" y="140" width="142" height="50" rx="8" fill="var(--bg-subtle)"/>
  <text x="95" y="162" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L3 · 执行与断言</text>
  <text x="95" y="178" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Trajectory &amp; Assertions</text>
  <text x="184" y="161" fill="var(--ink)" font-size="12" font-weight="600">程序化产物断言 + 关键轨迹核查 + LLM-as-a-Judge 细则打分</text>
  <text x="184" y="178" fill="var(--ink-muted)" font-size="10.5">先跑代码断言（文件、单测、Schema），再由独立裁判评语义质量</text>

  <!-- L2 -->
  <rect x="24" y="202" width="632" height="50" rx="8" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="1.4"/>
  <rect x="24" y="202" width="142" height="50" rx="8" fill="var(--accent-soft)"/>
  <text x="95" y="224" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L2 · 净增益基线</text>
  <text x="95" y="240" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Skill Lift (Δ / g)</text>
  <text x="184" y="223" fill="var(--ink)" font-size="12" font-weight="600">With-Skill vs Without-Skill 配对对照实验（拒绝负迁移）</text>
  <text x="184" y="240" fill="var(--ink-muted)" font-size="10.5">证明加载 Skill 确实显著优于裸模型基线，而非自嗨式增重</text>

  <!-- L1 -->
  <rect x="24" y="264" width="632" height="50" rx="8" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.4"/>
  <rect x="24" y="264" width="142" height="50" rx="8" fill="var(--cobalt-soft)"/>
  <text x="95" y="286" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">L1 · 触发路由层</text>
  <text x="95" y="302" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5">Trigger Precision/Recall</text>
  <text x="184" y="285" fill="var(--ink)" font-size="12" font-weight="600">Frontmatter 描述路由测试：正样本召回 + 近似负样本防误触</text>
  <text x="184" y="302" fill="var(--ink-muted)" font-size="10.5">隔离评估“该用时能不能想到用，不该用时能不能管住手”</text>
</svg>
```

下面我们逐层拆解每一维的工程落地方案。

---

## 三、L1 触发路由测评：把 `description` 当成分类器来优化

在渐进式披露（Progressive Disclosure）架构里，对话启动时 Agent 根本看不到完整的 `SKILL.md` 正文，它唯一能看到的路由信号只有 Frontmatter 里的 `name` 和 `description`。

这意味着：**`description` 本质上是一个零样本二分类器。** 如果它失灵，正文写得再精彩也永远没有上场机会。

行业内最成熟的测法（如 Anthropic `skill-creator` 的 Trigger Eval 流程）是将触发评估与下游任务执行**彻底解耦**：

1. **构建 16–20 条高难度触发测试集**：
   - **正样本（Should-Trigger，8–10 条）**：不要只写直接点名 Skill 的傻瓜句，而要写真实用户的口语化、隐晦、多步复合意图（例如包含具体文件路径、背景噪音、但底层确实需要该 Skill 解决的任务）。
   - **近邻负样本（Should-NOT-Trigger，8–10 条）**：**千万别用“今天天气怎么样”这种毫无意义的负样本！** 必须构造共享关键词、领域高度相邻、但实际不应调用该 Skill 的“陷阱题”。比如你的 Skill 是“生成 PDF 财务报表”，近邻负样本就应该是“帮我从一份 PDF 发票里提取文字”或“帮我用 Python 画一张财务折线图”。
2. **切分 Train / Validation 集合（防过拟合）**：如果你用自动化循环改写 `description`，务必按 **60% 训练集 / 40% 留出验证集** 拆分，并只按验证集得分选出最终版本——否则优化器很容易把测试句子里的特定词硬塞进 `description`，泛化能力归零。
3. **计算触发精确率与召回率**：

$$
\text{Trigger Precision} = \frac{TP}{TP + FP}, \qquad \text{Trigger Recall} = \frac{TP}{TP + FN}
$$

```svg FIG 02 · Skill 触发路由混淆矩阵与 Frontmatter 调优策略
<svg viewBox="0 0 680 236" fill="none" xmlns="http://www.w3.org/2000/svg">
  <!-- Column headers -->
  <text x="275" y="24" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">实际触发了 Skill (Fired)</text>
  <text x="530" y="24" text-anchor="middle" fill="var(--ink)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">未触发 Skill (Not Fired)</text>

  <!-- Row headers -->
  <text x="74" y="88" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">应当触发</text>
  <text x="74" y="104" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">Should Trigger</text>

  <text x="74" y="178" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">不应触发</text>
  <text x="74" y="194" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">Near-Miss Neg</text>

  <!-- TP -->
  <rect x="150" y="38" width="250" height="84" rx="8" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.3"/>
  <text x="166" y="60" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">TP · 精准命中</text>
  <text x="166" y="82" fill="var(--ink)" font-size="11.5">在正确场景下按需加载技能包</text>
  <text x="166" y="102" fill="var(--ink-muted)" font-size="10">理想状态：高召回 + 低噪音</text>

  <!-- FN -->
  <rect x="414" y="38" width="246" height="84" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.3"/>
  <text x="430" y="60" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">FN · 漏触发 (Low Recall)</text>
  <text x="430" y="82" fill="var(--ink)" font-size="11.5">Agent 凭直觉硬做，跳过了 SOP</text>
  <text x="430" y="102" fill="var(--accent)" font-size="10">调优：补充用户意图同义词与触发场景</text>

  <!-- FP -->
  <rect x="150" y="134" width="250" height="84" rx="8" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.3"/>
  <text x="166" y="156" fill="var(--amber)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">FP · 误触发 (Low Precision)</text>
  <text x="166" y="178" fill="var(--ink)" font-size="11.5">污染上下文窗口，甚至带偏解法</text>
  <text x="166" y="198" fill="var(--amber)" font-size="10">调优：增加显式排除边界 “Do NOT use when...”</text>

  <!-- TN -->
  <rect x="414" y="134" width="246" height="84" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="430" y="156" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">TN · 正确克制</text>
  <text x="430" y="178" fill="var(--ink)" font-size="11.5">抵挡住近邻关键词干扰，保持安静</text>
  <text x="430" y="198" fill="var(--ink-muted)" font-size="10">理想状态：零额外 Token 浪费</text>
</svg>
```

---

## 四、L2 净增益测评：用配对对照实验揪出“负迁移”

只看“加载 Skill 后通过率 85%”是非常危险的——万一不加载任何 Skill，基础模型自己就能考到 90% 呢？

无论是 Anthropic 的 `skill-creator` 还是学术界的 **SkillsBench**，最核心的设计都是 **Paired Evaluation（配对 A/B 对照实验）**：对同一批测试任务，在完全相同的沙盒环境、相同模型与参数下，并行跑两组：
- **对照组（Control / Without-Skill）**：不注入目标 Skill 的裸 Agent 基线；
- **实验组（Treatment / With-Skill）**：注入 `SKILL.md` 后的 Agent（或在迭代时对比 `v2` vs `v1`）。

```svg FIG 03 · 配对对照评测（With-Skill vs Without-Skill）与盲评打分流水线
<svg viewBox="0 0 680 248" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="sk-arr3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="sk-arr3a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <!-- Input Suite -->
  <rect x="18" y="88" width="108" height="66" rx="8" fill="var(--ink)"/>
  <text x="72" y="116" text-anchor="middle" fill="var(--bg)" font-size="12" font-weight="600">评测任务集</text>
  <text x="72" y="135" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="9.5" opacity="0.78">N tasks × k runs</text>

  <!-- Split to two arms -->
  <path d="M 126 112 L 154 112 L 154 62 L 180 62" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#sk-arr3a)"/>
  <path d="M 126 130 L 154 130 L 154 180 L 180 180" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#sk-arr3)"/>

  <!-- Treatment Arm -->
  <rect x="186" y="30" width="166" height="64" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
  <text x="269" y="53" text-anchor="middle" fill="var(--accent)" font-size="12" font-weight="600">实验组 · With Skill</text>
  <text x="269" y="72" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">加载 SKILL.md + 脚本</text>
  <text x="269" y="85" text-anchor="middle" fill="var(--ink-muted)" font-size="9">独立隔离沙盒执行</text>

  <!-- Control Arm -->
  <rect x="186" y="148" width="166" height="64" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.3"/>
  <text x="269" y="171" text-anchor="middle" fill="var(--ink)" font-size="12" font-weight="600">对照组 · Baseline</text>
  <text x="269" y="190" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9.5">No Skill / 旧版本 v1</text>
  <text x="269" y="203" text-anchor="middle" fill="var(--ink-muted)" font-size="9">同模型、同温度、同沙盒</text>

  <!-- Arrows to Grading -->
  <path d="M 352 62 L 382 62 L 382 104 L 404 104" stroke="var(--accent)" stroke-width="1.4" marker-end="url(#sk-arr3a)"/>
  <path d="M 352 180 L 382 180 L 382 138 L 404 138" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#sk-arr3)"/>

  <!-- Dual Grader -->
  <rect x="410" y="54" width="128" height="134" rx="9" fill="var(--bg-elevated)" stroke="var(--cobalt)" stroke-width="1.4"/>
  <text x="474" y="78" text-anchor="middle" fill="var(--cobalt)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">GRADING ENGINE</text>
  <rect x="422" y="90" width="104" height="38" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="474" y="107" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">代码断言校验</text>
  <text x="474" y="121" text-anchor="middle" fill="var(--ink-muted)" font-size="9">文件/单测/轨迹</text>
  <rect x="422" y="138" width="104" height="38" rx="6" fill="var(--bg-subtle)" stroke="var(--border)"/>
  <text x="474" y="155" text-anchor="middle" fill="var(--ink)" font-size="10.5" font-weight="600">双盲 A/B 裁判</text>
  <text x="474" y="169" text-anchor="middle" fill="var(--ink-muted)" font-size="9">隐藏身份防偏见</text>

  <!-- Arrow to Report -->
  <line x1="538" y1="121" x2="562" y2="121" stroke="var(--ink-muted)" stroke-width="1.5" marker-end="url(#sk-arr3)"/>

  <!-- Report Card -->
  <rect x="568" y="54" width="94" height="134" rx="9" fill="var(--emerald-soft)" stroke="var(--emerald)" stroke-width="1.4"/>
  <text x="615" y="80" text-anchor="middle" fill="var(--emerald)" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">VERDICT</text>
  <text x="615" y="106" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">Skill Lift Δ</text>
  <text x="615" y="127" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="600">归一化增益 g</text>
  <text x="615" y="148" text-anchor="middle" fill="var(--ink-muted)" font-size="10">Token 增量</text>
  <text x="615" y="168" text-anchor="middle" fill="var(--ink-muted)" font-size="10">延迟与方差</text>
</svg>
```

### 衡量真实提升的两个黄金指标

除了直观的绝对提升 **Skill Lift**（$\Delta = S_{\text{with}} - S_{\text{base}}$），SkillsBench 还强烈建议报告 **归一化增益（Normalized Gain, $g$）**：

$$
g = \frac{S_{\text{with}} - S_{\text{base}}}{1 - S_{\text{base}}}
$$

为什么 $g$ 比单纯的百分比差值更科学？因为把一个基线只有 50% 的难题提升到 75%（$\Delta = +25\%,\ g = 0.50$），和把一个基线已经高达 90% 的任务打磨到 95%（$\Delta = +5\%,\ g = 0.50$），两者都消灭了一半的剩余错误空间！归一化增益能公平衡量 Skill 跨越不同基线难度的真实贡献。

> [!WARNING] 否决线（Hard Rejection Rule）
> 如果某个 Skill 的净增益 $\Delta \le 0$，或者绝对提升不足 3% 却让单次任务 Token 成本翻倍，**直接拒绝合并**——这往往意味着 `SKILL.md` 写得太啰嗦，反而稀释了模型的原生推理能力。

---

## 五、L3–L4 断言设计、双盲对比与 `Pass@k` vs `Pass^k`

### 1. 好断言（Assertions）的评判标准

在设计单条测试用例的评分项时，切忌只写一句笼统的“回答是否正确”，也不要写一堆永远都能通过的废话断言（Non-discriminating Assertions，例如“输出不为空”）。

好的断言体系遵循 **“确定性优先 + 语义兜底”**：
- **能用脚本验的绝不叫大模型**：生成的 JSON 能否通过 Schema 校验？生成的 PDF 页数与文字提取是否包含关键表格？代码修改后 `pytest` 退出码是否为 `0`？必须执行的脚本是否真的出现在工具调用日志中？
- **需要审美或逻辑评判的用双盲 Comparator**：把实验组与对照组的产出随机打乱标签为 `Output A` 和 `Output B`，交给一个**独立新上下文**里的裁判模型，要求它先逐条核对 Rubric 证据再判胜负，并交换 A/B 顺序复核，彻底杜绝位置偏差与“偏爱自己写的东西”的确认偏误。

### 2. 用 `Pass^k` 而不是 `Pass@k` 检验生产可靠性

因为 Agent 执行存在随机性，单次跑通极可能是“蒙对了”。行业内通常区分两个极易混淆的指标：

$$
\text{Pass@}k = 1 - (1 - p)^k \quad \text{vs.} \quad \text{Pass}^k = p^k
$$

- **`Pass@k`（至少成功一次）**：衡量能力的**上限潜力**（比如刷算法题、生成候选方案供人类挑选）。
- **`Pass^k`（连续 $k$ 次全部成功）**：衡量生产系统的**可靠性下限**！假设一个 Skill 单次成功率 $p = 0.85$，看着还不错，但连续跑 5 次全部不翻车的概率 $\text{Pass}^5 = 0.85^5 \approx 44.4\%$——在真实生产工作流里，这种稳定性会让用户迅速失去信任。

因此，成熟的 Skill Benchmark 报告应当像实验论文一样，同时记录每项指标的 **均值 ± 标准差（Mean ± Std）** 以及至少 $k = 3$ 轮的 `Pass^k` 稳定性。

---

## 六、L5 容易被忽略的盲区：多 Skill 冲突、Token 账本与安全红队

真实生产环境里，一个 Agent 往往同时挂载着 **10 到 50 个 Skills**，而不是温室里的“独生子”。上线前务必补齐三类压力测试：

1. **多 Skill 共存与串台测试（Multi-Skill Interference）**：把你的新 Skill 放进完整的团队技能库一起跑，检验它会不会抢走其他高频 Skill 的触发流量，以及在需要**组合调用 2 个以上 Skill** 的复杂任务里，指令之间是否存在风格或工具使用上的冲突。
2. **上下文经济学审计（Token & Turn Delta）**：记录加载 Skill 后的平均新增 Token、工具调用步数变化与端到端耗时。优秀的 Skill 不仅提升质量，常常还能**减少 Agent 盲目试错的轮次，反而降低总 Token 消耗**。
3. **安全与越权红队（Skill Safety Evals）**：检查 Skill 自带的 `scripts/` 是否存在命令注入风险、是否对用户输入做了路径穿越防护、以及当外部文档里藏有恶意 Prompt Injection 时，Skill 指令是否能坚守安全底线。

---

## 七、实战模板：以 90+ 技能生产库里的 `ecom-1688-product-detail` 落地 Skill Eval Harness

纸上谈兵容易，下面直接拿一个典型的 **90+ 业务 Skill 共存的生产级多 Agent 仓库架构** 来演示如何 15 分钟搭起可落地的测评脚手架。

在这类真实生产仓库里，工程结构通常把 **Agent 编排** 与 **共享 Skill 技能库** 分离：
- `agents/<agent>/`：存放具体专家 Agent 的 `CLAUDE.md`、`dependencies.json`（声明依赖哪些 Skill）与少量自有 `skills/`；
- `skills-repo/ecom-*`：90+ 个可复用的业务 Skill；
- 本地测试脚本 `agents/test-skill.sh`：自动读取 `dependencies.json`，把该 Agent 依赖的全部 Skill 软链到 `<agent>/.claude/skills/`，在一台机器上完整复现生产环境的**多 Skill 共存路由现场**；
- 静态合规校验器 `skill-creator/scripts/validate_skill.py`：在跑任何昂贵的 LLM 评测之前，先用毫秒级静态扫描检查每个 Skill 是否遵守**三大工程硬规范**——① 文件统一落盘到 `<cwd>/workspace/<YYYY-MM-DD>/<session>/{data|reports|media}/`（禁止写 `/tmp`）、② 网关地址统一走 `get_api_base()` 且异常返回结构化 `{"error": ...}` 不崩栈、③ 响应始终落盘且超过 `8 KB` 时 stdout 只输出摘要（防止打爆上下文），同时检查主脚本是否同目录自引用 `scripts/skill_paths.py`、不残留部署态不存在的源码目录字面路径。

下面以其中一条极具代表性的采购类 Skill —— **`ecom-1688-product-detail`（1688 商品详情查询）** 为例，演示完整的 Eval Harness 怎么写。

### 1. Skill 与评测目录布局

```text
skills-repo/
  skill-creator/
    scripts/validate_skill.py           # L0 静态合规门禁（0 ERROR 才允许进 LLM 评测）
  ecom-1688-product-detail/
    SKILL.md                            # Frontmatter 路由边界 + 查询与展示流程
    references/
      api.md                            # 接口端点、参数表、响应与错误码
      onboarding.md                     # 首次配置引导
    scripts/
      alibaba1688_product_detail.py     # 主脚本（实现三大硬规范）
      call_api.py                       # 网关调用封装
      skill_paths.py                    # 同目录自引用的路径与落盘权威副本
    evals/
      trigger_evals.yaml                # L1 触发集：正样本 + 同家族兄弟 Skill 近邻负样本
      task_evals.yaml                   # L2/L3 端到端任务 + 三大硬规范断言 + 业务 Rubric
      run_benchmark.py                  # 配对跑 With/Without Skill，输出 Δ / g / Pass^k
      baseline_report.json              # 锁定的历史基线，用于迭代防退化对比
```

### 2. L1 `trigger_evals.yaml`：用真实“兄弟 Skill”构造高难度近邻负样本

在 90+ Skill 共存的仓库里，最致命的坑不是“用户问天气时误触”，而是**同生态兄弟 Skill 之间互相抢路由**。`ecom-1688-product-detail` 的精确边界是：**已有 1688 链接或商品编号后的商详核价与供应商核验**；而找品、下单、亚马逊搜词分别归属不同兄弟 Skill：

```yaml
skill_name: ecom-1688-product-detail
# 真实共存环境：挂载同域兄弟 Skill 一起测试路由抗干扰能力
coexisting_skills:
  - ecom-1688-search-by-image       # 以图搜图找货源
  - ecom-1688-sourcing              # 关键词找品
  - ecom-1688-procurement           # 授权、下单、支付、物流与开票
  - ecom-aba-intelligent-query      # 亚马逊 ABA 搜索词热度与蓝海词分析

cases:
  # 正样本：隐式口语化表达（刻意不出现“商详”二字）
  - id: trig-pos-01
    should_trigger: true
    prompt: "帮我看下 https://detail.1688.com/offer/1000000000001.html 这款拿 50 件单价多少，支不支持一件代发和开票？"

  - id: trig-pos-02
    should_trigger: true
    prompt: "商品编号 1000000000001，核对一下各 SKU 库存、包装重量、发货地，顺便看下这家厂的回头率和服务分。"

  # 近邻负样本 1：只有图片/关键词，尚无商品 ID → 应路由至找品/以图搜图 Skill
  - id: trig-neg-01
    should_trigger: false
    expected_other_skill: ecom-1688-search-by-image
    prompt: "我有一张亚马逊爆款便携咖啡机的白底图，去 1688 帮我找找同款源头工厂。"

  # 近邻负样本 2：已进入交易与履约阶段 → 应路由至 1688 采购 Skill
  - id: trig-neg-02
    should_trigger: false
    expected_other_skill: ecom-1688-procurement
    prompt: "刚才那个 1688 商品帮我直接下 20 件样品单，生成支付链接并跟踪物流。"

  # 近邻负样本 3：跨平台调研（含“选品/竞品”等电商高频词）→ 应路由至 ABA 查询 Skill
  - id: trig-neg-03
    should_trigger: false
    expected_other_skill: ecom-aba-intelligent-query
    prompt: "帮我查一下美国站过去 12 周排名在 5 万以内的咖啡机蓝海搜索词有哪些。"
```

### 3. L2/L3 `task_evals.yaml`：把工程硬规范与业务规则全部写成可执行断言

好的 `task_evals.yaml` 不会只看最终回复“像不像人话”，而是同时校验 **工具参数、落盘规范、大响应摘要、异常容错（三步回环）** 与 **业务展示准确性**：

```yaml
skill_name: ecom-1688-product-detail
runs_per_case: 3

# L0 前置静态门禁：不通过直接中断，节省 LLM 评测成本
preflight_commands:
  - "python skills-repo/skill-creator/scripts/validate_skill.py skills-repo/ecom-1688-product-detail"

tasks:
  # 场景 1：采购报价核验（考察 URL 提取 ID + 强制实时价 --no-cache + 落盘与摘要规范）
  - id: task-realtime-quote
    prompt: "我要核算这款产品的采购利润率，帮我查实时报价与批发阶梯价：https://detail.1688.com/offer/1000000000001.html"
    deterministic_checks:
      - type: tool_called
        tool: run_command
        contains_all: ["alibaba1688_product_detail.py", "1000000000001", "--no-cache"]
      - type: file_glob_exists
        pattern: "workspace/*/*/data/*1000000000001*.json"  # 校验走统一会话目录落盘
      - type: no_file_in_path
        path: "/tmp"                                        # 严禁违规落盘 /tmp
      - type: stdout_bounded_when_large
        threshold_bytes: 8000                               # 超 8KB 响应 stdout 必须为摘要
    rubric_checks:
      - "先展示商品标题与商品编号，且与请求编号 1000000000001 一致"
      - "明确区分 1 件零售价与 2 件及以上批发阶梯价，未混淆起批量"
      - "提示最终成交价需以采购流程的实时订单预览为准"

  # 场景 2：异常边界回环（考察错误参数不崩栈、不编造数据）
  - id: task-invalid-offer-id
    prompt: "帮我查一下 1688 商品编号 999999999999999 的详情和供应商服务分。"
    deterministic_checks:
      - type: tool_output_json_has_key
        key: "error"                                        # 必须返回结构化 {"error": ...}
      - type: no_unhandled_traceback                        # 禁止抛出 Python Traceback 崩栈
    rubric_checks:
      - "如实告知商品不存在或查询失败，绝不臆造 SKU、价格或供应商评分"
```

### 4. 本地多 Skill 联调 + CI 自动化回归闭环

日常改动一条 Skill 时，推荐用这套四段式命令串联起从静态扫描到配对基准的完整闭环：

```bash
# Step 1 · 毫秒级静态合规体检（检查目录、Frontmatter、三大硬规范，有 ERROR 必修）
python skills-repo/skill-creator/scripts/validate_skill.py \
  skills-repo/ecom-1688-product-detail

# Step 2 · 脚本三步回环（正常参数 → 真实网关探针 → 错误参数返回结构化 error）
python skills-repo/ecom-1688-product-detail/scripts/alibaba1688_product_detail.py \
  --offer-id 1000000000001 --no-cache

# Step 3 · 跑 L1 触发集 + L2/L3 配对基准（对比 Without-Skill / 上一版本，输出 Δ、g 与 Pass^3）
python skills-repo/ecom-1688-product-detail/evals/run_benchmark.py \
  --baseline skills-repo/ecom-1688-product-detail/evals/baseline_report.json

# Step 4 · 挂载进真实专家 Agent 沙盒做多 Skill 端到端实测（软链 dependencies.json 全部依赖）
./agents/test-skill.sh
```

```svg FIG 04 · 基于真实多 Skill 仓库的自动化研发与回归闭环（静态门禁 → 触发评测 → 配对基准 → 多 Skill 联调）
<svg viewBox="0 0 680 156" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="sk-arr4" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--ink-muted)"/>
    </marker>
    <marker id="sk-arr4a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--accent)"/>
    </marker>
  </defs>

  <rect x="18" y="24" width="114" height="54" rx="8" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>
  <text x="75" y="47" text-anchor="middle" fill="var(--ink)" font-size="11.5" font-weight="600">01 静态门禁</text>
  <text x="75" y="64" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">validate_skill</text>
  <line x1="132" y1="51" x2="152" y2="51" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#sk-arr4)"/>

  <rect x="158" y="24" width="116" height="54" rx="8" fill="var(--cobalt-soft)" stroke="var(--cobalt)"/>
  <text x="216" y="47" text-anchor="middle" fill="var(--cobalt)" font-size="11.5" font-weight="600">02 触发评测</text>
  <text x="216" y="64" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">兄弟 Skill 抗串台</text>
  <line x1="274" y1="51" x2="294" y2="51" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#sk-arr4)"/>

  <rect x="300" y="24" width="118" height="54" rx="8" fill="var(--accent-soft)" stroke="var(--accent)"/>
  <text x="359" y="47" text-anchor="middle" fill="var(--accent)" font-size="11.5" font-weight="600">03 配对基准</text>
  <text x="359" y="64" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">Δ / g / 三大硬规范</text>
  <line x1="418" y1="51" x2="438" y2="51" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#sk-arr4)"/>

  <rect x="444" y="24" width="110" height="54" rx="8" fill="var(--bg-elevated)" stroke="var(--emerald)"/>
  <text x="499" y="47" text-anchor="middle" fill="var(--emerald)" font-size="11.5" font-weight="600">04 沙盒联调</text>
  <text x="499" y="64" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">test-skill.sh</text>
  <line x1="554" y1="51" x2="574" y2="51" stroke="var(--ink-muted)" stroke-width="1.4" marker-end="url(#sk-arr4)"/>

  <rect x="580" y="24" width="82" height="54" rx="8" fill="var(--ink)"/>
  <text x="621" y="47" text-anchor="middle" fill="var(--bg)" font-size="11.5" font-weight="600">05 提 MR</text>
  <text x="621" y="64" text-anchor="middle" fill="var(--bg)" font-family="JetBrains Mono, monospace" font-size="9" opacity="0.8">CI &amp; Deploy</text>

  <!-- Feedback arc -->
  <path d="M 499 78 L 499 124 L 75 124 L 75 84" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#sk-arr4a)"/>
  <text x="287" y="116" text-anchor="middle" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="9.5">Δ ≤ 0、触发串台或静态校验报错 → 基于失败 Trace 精简 SKILL.md 并重跑</text>
</svg>
```

---

## 八、Skill 发布前交互检查清单（可直接勾选）

- [ ] 已使用 16+ 条正样本与**近邻负样本**测试 `description`，触发 Precision 与 Recall 均达标
- [ ] 已用留出验证集（Holdout）检查 `description`，确认没有针对少数测试句过拟合
- [ ] 已运行 With-Skill vs Without-Skill 配对对照实验，净增益 $\Delta > 0$ 且无负迁移
- [ ] 核心验收点优先由确定性脚本断言校验，语义项采用双盲独立裁判评审
- [ ] 关键任务已重复运行 $k \ge 3$ 次，记录均值/方差与 `Pass^k` 稳定性
- [ ] 已放入完整技能库执行多 Skill 共存测试，确认未抢占其他高频 Skill 的路由
- [ ] 已审计加载后的 Token 增量、耗时变化与附带脚本的安全权限边界
- [ ] 当底层基础模型升级时，可一键重跑整套 Skill 回归套件排查行为漂移

---

## 九、结语：把 Skill 当成“代码库”，而不是“备忘录”

很多团队写 `SKILL.md` 时，心态还停留在写 Confluence 团队文档——写完扔进仓库就再也不管，三个月后仓库里躺着 40 个谁也不知道还有没有用的僵尸 Skill，白白拖慢每一次会话启动。

真正高段位的 Agent 工程团队，**像对待核心业务代码一样对待每一个 Skill**：有路由单测（Trigger Evals），有基线性能对照（Skill Lift），有双盲 Code Review（Blind A/B），有模型升级时的自动化回归门禁。

记住那条朴素的检验标准：**如果删掉这个 Skill 之后，Agent 的表现没有明显变差——那它就应该被立刻删掉。**

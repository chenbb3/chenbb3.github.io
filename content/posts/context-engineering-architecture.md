## 一、从“写好一段提示词”到“管理一块有限内存”

两年前，行业里最热门的岗位叫 **Prompt Engineer**。那时候我们与大模型交互的模式是单轮的、静态的：把问题包装成一个精美的模板，加上几条 Few-shot 示例，祈祷模型一次吐出完美答案。

但在多轮自主 Agent 成为主角之后，这套心智模型彻底失效了。

一个真实的 Coding Agent 或研究型 Agent 在完成一次任务的过程中，往往要经历 20 到 80 轮工具调用。每一轮都会往对话历史里倾倒大量外部观测：整份源码文件、终端报错堆栈、网页抓取结果、JSON Schema、以及模型自己的中间思考。

这时你面临的核心难题不再是“怎么措辞更礼貌”，而是：**在每一轮模型推理之前，如何在有限的注意力预算内，精确编排进入上下文窗口的信息集合？**

这就是 **Context Engineering（上下文工程）** 的本质。

> [!INSIGHT] 操作系统隐喻
> 如果把大语言模型（LLM）看作一颗全新的 **CPU**，那么上下文窗口（Context Window）就是它的 **RAM（工作内存）**，而文件系统、向量库与数据库则是它的 **磁盘**。Context Engineering 做的正是操作系统的内存分页、缓存替换与进程隔离。

---

## 二、为什么百万上下文窗口依然会“变笨”：Context Rot 现象

许多开发者都有过这样的错觉：“既然模型标称支持 200K 甚至 1M Token 上下文，那我把整个代码库和历史聊天记录全塞进去不就完事了吗？”

实战结果往往非常残酷：当上下文堆到 60K–100K 以上时，模型的指令遵循率、逻辑严密性与工具调用准确率会出现肉眼可见的滑坡。学术界与工程界把这种现象称为 **Context Rot（上下文腐化）**。

背后的根源来自 Transformer 架构本身的两个硬约束：

1. **注意力是零和博弈（Attention Budget Dilution）**：自注意力经过 Softmax 归一化后，所有位置的权重之和恒等于 $1$。上下文里每多出一万个无关的日志行或过时的工具输出，真正关键的那三行约束分到的注意力权重就被稀释一分。
2. **上下文中毒与干扰（Context Poisoning & Distraction）**：早期轮次里一次失败的探索假设、一段已经被改掉的旧代码、或者一个长得非常像目标接口的废弃函数，会像磁铁一样把模型的条件概率分布拽偏。

```ascii
[ System Prompt ] + [ 45 个工具定义 ] + [ 30 轮原始报错日志 ] + [ 当前真正的问题 ]
       │                  │                     │                     │
       ▼                  ▼                     ▼                     ▼
   稳定规则           Schema 噪声           历史干扰源            被淹没的信号
```

> [!WARNING] 工程反直觉结论
> 在绝大多数生产级 Agent 场景中，**删掉 50% 低信噪比的历史上下文，带来的准确率提升远大于把模型从上一代升级到下一代。**

---

## 三、上下文工程的四根支柱

如果我们用系统工程的视角来治理上下文，所有成熟的实践都可以归纳为四个原子操作：**写入（Write）、筛选（Select）、压缩（Compress）、隔离（Isolate）**。

| 支柱策略 | 解决的核心痛点 | 典型工程实现 |
| :--- | :--- | :--- |
| **Write（写入外部）** | 防止长任务中间状态占满窗口 | 维护结构化 Scratchpad、任务清单、文件系统笔记 |
| **Select（按需筛选）** | 避免一股脑加载全部文档与工具 | 混合检索（BM25 + Embedding）、Just-in-Time 读文件、动态工具加载 |
| **Compress（主动压缩）** | 多轮对话滚雪球导致注意力衰减 | 分层摘要（Compaction）、折叠已完成的旧工具返回体 |
| **Isolate（上下文隔离）** | 探索性子任务污染主线决策记忆 | Subagent 独立上下文执行调研，仅向主 Agent 返回精炼结论 |

### 1. Just-in-Time 加载，而非提前全量注入

早期 RAG 系统喜欢在对话第 0 轮就一次性检索出 Top-20 文档切片塞进 Prompt。这种 **预加载（Eager Loading）** 策略在复杂任务中非常脆弱——因为在第 0 轮时，连模型自己都还不知道真正需要查什么。

更现代的架构倾向于 **轻量化索引 + 按需读取（Just-in-Time Retrieval）**：
- 在上下文里只保留文件路径、符号目录、轻量级摘要（指针）；
- 赋予 Agent 精确的检索与分页读取工具（如 `grep` + 指定行号范围读文件）；
- 像人类高级工程师一样，顺着线索逐层下钻，而不是在动手前把整个公司的 Wiki 打印出来背诵。

### 2. 折叠历史工具输出（Observation Masking）

在长程 Agent 轨迹中，**占掉 70% 以上 Token 体积的往往不是对话本身，而是工具返回的原始载荷**（例如一次 `npm test` 输出的 400 行日志，或者一个巨大的 JSON 响应）。

一旦 Agent 已经从某次工具返回中提炼出了结论并执行了下一步，三轮前的那 400 行原始日志就彻底变成了纯噪声。在上下文组装层，我们可以实现一个极其轻量却高效的折叠器：

```python
def compact_observations(messages: list[dict], keep_recent: int = 4) -> list[dict]:
    """保留最近 N 轮完整工具输出，对更早的大体积观测值替换为结构化占位摘要"""
    compacted = []
    tool_indices = [i for i, m in enumerate(messages) if m.get("role") == "tool"]
    protected = set(tool_indices[-keep_recent:])

    for idx, msg in enumerate(messages):
        if msg.get("role") == "tool" and idx not in protected:
            content = msg.get("content", "")
            if len(content) > 600:
                summary = f"[Compacted tool output: {len(content)} chars omitted. Key status preserved in assistant notes.]"
                compacted.append({**msg, "content": summary})
                continue
        compacted.append(msg)
    return compacted
```

### 3. 子代理隔离（Subagent Context Isolation）

设想你的主 Agent 正在重构一个核心支付模块，突然需要调研仓库里 15 个微服务是如何解析某个 Header 的。如果主 Agent 亲自打开 15 个文件，它的上下文窗口会瞬间塞满几万 Token 的边角代码，回头改支付模块时极易忘记最初的约束。

解法就是 **Fork 一个干净的 Subagent**：让子代理在独立上下文里疯狂翻阅这 15 个文件，最后只向主 Agent 递交一份 300 字的结构化报告（包含精确文件路径与行号）。主 Agent 的工作内存始终保持手术室般的洁净。

---

## 四、容易被忽视的隐形杀手：KV-Cache 经济学

聊上下文工程，绝对不能只看准确率，还要算一笔冷酷的账：**Prefix Caching（KV-Cache 前缀缓存）**。

在 Transformer 推理阶段，模型为前序 Token 计算出的 Key / Value 矩阵会被服务端缓存在显存中。只要新一轮请求的 Token 前缀与上一轮 **逐字节完全一致**，服务端就能跳过庞大的 Prefill 计算，不仅首字延迟（TTFT）骤降，API 账单也会直降 **50%–90%**。

但在实战中，无数团队在不经意间亲手击穿了 KV-Cache：

1. **在 System Prompt 顶部注入动态时间**：比如 `Current time: 2026-11-26 14:32:09`。每秒都在变，导致每一轮 Prefill 100% 缓存未命中！
2. **动态增删或乱序排列 Tools 列表**：Tools 定义通常位于请求最前部，哪怕只是打乱了两个工具的顺序，后面几万 Token 的缓存都会瞬间失效。
3. **频繁改写历史消息中间的某一段**：前缀匹配一旦在中间断开，其后的所有 Token 都需要重新计算。

> [!NOTE] 黄金缓存布局法则
> 永远把上下文按**变化频率从低到高**严格分层：**静态 System 指令 → 固定顺序的 Tools Schema → 长期稳定参考资料 → 只增不改的历史对话流 → 最末尾附加的动态时间与当前状态。** 只有在触发明确的周期性 Compaction 阈值时，才做一次有计划的缓存重建。

---

## 五、结语：好上下文像一张手术台

回到文章开头的问题：为什么优秀的 AI 工程师越来越像系统架构师，而不是“咒语大师”？

因为决定一个 Agent 表现的，从来不是某一句神奇的 *"Take a deep breath and think step by step"*，而是你是否把模型的注意力当成最稀缺的资源来尊重。

把该记住的写到外部文件，把该查的留到需要时再查，把探索脏活丢给隔离的子代理，把静态前缀锁死吃满 KV-Cache——当你用这套秩序去打理每一次推理的输入时，同样的基础模型，会展现出判若两人的稳定与锐利。

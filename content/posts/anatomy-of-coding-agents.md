## 一、剥开炫目概念，Coding Agent 的内核其实只有 30 行代码

如果你打开社交媒体，会看到无数让人眼花缭乱的 Agent 架构图：动辄七八个角色扮演智能体（产品经理 Agent、架构师 Agent、QA Agent、安全官 Agent）通过复杂的消息总线互相投票协作。

但如果你真正拆开过去一年里口碑最好、真正在生产代码库中替工程师修好复杂 Bug 的 Coding Agent，你会惊讶地发现：**它们的底层控制流几乎全都克制到了极致——就是一个单线程、强反馈的 `while` 循环。**

```python
def run_coding_agent(goal: str, tools: list, max_steps: int = 40):
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": goal},
    ]

    for step in range(max_steps):
        response = llm.generate(messages=messages, tools=tools)
        messages.append(response.to_message())

        # 没有工具调用，说明模型认为任务已收敛或需要人类输入
        if not response.tool_calls:
            return response.text

        for call in response.tool_calls:
            observation = execute_in_sandbox(call.name, call.arguments)
            messages.append({
                "role": "tool",
                "tool_call_id": call.id,
                "content": truncate_with_signal(observation),
            })

    raise RuntimeError("Exceeded max agent steps without convergence")
```

没错，骨架就这么简单。那么问题来了：**既然内核都是一个 `while` 循环，为什么有的 Coding Agent 像资深 Staff Engineer 一样稳健，有的却像醉酒实习生一样把整个仓库改得面目全非？**

答案不在编排图里，而在 **Harness Engineering（脚手架工程）** 与 **ACI（Agent-Computer Interface，智能体-计算机交互界面）** 的魔鬼细节里。

---

## 二、ACI 设计：像打磨 UI 一样为模型打磨工具

人类工程师用 IDE（UI），而大模型用的是工具定义与返回值（ACI）。如果你把一个为人类设计的蹩脚 CLI 原封不动塞给模型，它照样会抓狂。

### 1. 工具数量宁缺毋滥：6 个锋利原语胜过 60 个粗糙包装

一个常见反模式是给 Coding Agent 挂载 50 个细碎工具：`get_git_branch`、`get_git_status`、`run_pytest`、`run_eslint`、`read_package_json`……

每增加一个工具，不仅永久消耗几百 Token 的 System Prompt 预算，还会制造大量**语义重叠**，让模型在挑选工具时出现选择困难。最优雅的 Coding Agent 通常只保留 **5–6 个正交的原子原语**：

| 工具原语 | 核心职责 | 设计精髓 |
| :--- | :--- | :--- |
| `read_file` | 按行号范围读取文件内容 | 必须带行号输出，并明确告知总行数与是否截断 |
| `edit_file` | 基于精确上下文锚点做局部替换 | 拒绝盲目全量重写；锚点不唯一时直接报错拒绝 |
| `grep_search` | 正则/字面量全文检索 | 默认忽略 `node_modules`/`.git`，限制返回条数防爆窗 |
| `find_files` | 快速按文件名/Glob 定位结构 | 帮助模型先画地图，再精确开挖 |
| `run_shell` | 在沙盒内执行任意命令 | 把 Git、测试、构建、脚本全部统一到 Unix 哲学之下 |

### 2. 编辑工具的生死细节：为什么“锚点替换”远胜“行号补丁”？

让大模型直接输出标准 `unified diff`（带严格 `@@ -42,7 +42,9 @@` 行号计数）是经典的翻车重灾区——LLM 天生对精确数行数极不擅长，经常差一两行导致 `git apply` 失败。

相反，如果工具接口设计为 `edit_file(path, old_string, new_string)`：
- 模型只需要原样复制目标代码块作为 `old_string`（带有 2–3 行周围上下文保证唯一性），再给出 `new_string`；
- 宿主程序负责校验 `old_string` 是否**恰好出现一次**；若 0 次或多次，返回清晰可读的错误提示指导模型补充上下文。

就这一个接口细节的改进，在实际基准测试中常常能把文件修改一次成功率从 65% 拉升到 **96% 以上**。

> [!INSIGHT] 报错信息就是最好的 Prompt
> 不要把工具报错当成冷冰冰的异常栈。把每一次工具失败的返回文本，都当成写给模型看的一条**即时指导语**。例如不要只返回 `Error: not found`，而要返回 `Error: old_string matched 3 occurrences in src/router.ts (lines 18, 54, 112). Include 2 more surrounding lines to disambiguate.`

---

## 三、反馈闭环：没有验证的 Agent 只是在盲飞

Coding Agent 之所以比写文案、做 PPT 的 Agent 领先整整一个身位，核心红利在于**软件工程天然拥有客观、即时的验证信号**：
- 静态类型检查（TypeScript / mypy / Rust borrow checker）
- Linter 与格式化检查
- 单元测试、集成测试与端到端浏览器截图验证

一个成熟的 Harness 会把这些验证信号无缝编织进循环里：

```ascii
  理解仓库与复现问题 ──▶ 制定最小改动计划 ──▶ 精确修改代码
          ▲                                      │
          │                                      ▼
    分析失败堆栈 ◀─────── 失败 ◀─── 运行类型检查与测试套件 ──▶ 全部通过 ──▶ 清理交付
```

工程实践中有一个极其有效的技巧叫 **TDD-First Agent Prompting**：对于复杂 Bug 修复，先要求 Agent 写一个能够稳定复现该 Bug 的最小失败测试，亲眼看到测试变红，再去改业务代码，直到测试变绿且回归集全部通过。这一步把模糊的“我觉得改好了”变成了铁板钉钉的证据。

---

## 四、脚手架的哲学：为“明天更强的模型”留出拆除通道

在构建自己的 Coding Agent 时，最容易掉进的陷阱是**过度工程化（Over-scaffolding）**：为了弥补当前模型某一个小毛病，写下 2,000 行脆弱的正则清洗器、硬编码状态机和强行介入的拦截器。

六个月后，下一代基础模型发布，那些当年费劲心血写的“拐杖”不仅不再需要，反而会锁死新模型原本更聪明的自主规划能力。

> [!WARNING] 脚手架自检清单
> 每次打算往 Agent Harness 里加一条复杂硬编码规则前，先问自己三个问题：
> 1. 这个问题能不能通过**更清晰的工具返回信息**让模型自己解决？
> 2. 能不能通过**更好的仓库测试/文档环境**来约束，而不是写死在调度代码里？
> 3. 如果明天基础模型智商翻倍，我能不能在 10 分钟内删掉这段脚手架？

最好的 Coding Agent 架构，像一把经过千次打磨的厨师刀：没有任何多余装饰，重心平衡，反馈清晰，把最大的发挥空间留给模型本身的推理智能与真实环境的反馈闭环。

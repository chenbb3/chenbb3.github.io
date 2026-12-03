/* ==========================================================================
   LATENT. — Curated Knowledge Graph, Field Notes, Signal Shelf & Lab Presets
   ========================================================================== */

window.LATENT_DATA = {
  site: {
    name: 'LATENT.',
    author: '老陈',
    handle: 'chenbb3',
    github: 'https://github.com/chenbb3',
    email: 'fzucbb@gmail.com',
    status: 'EXPLORING · CONTEXT ENGINEERING & AGENTIC SYSTEMS'
  },

  // Interactive Hero Latent-Space Constellation Nodes
  constellation: [
    {
      id: 'context',
      label: 'Context Engineering',
      cn: '上下文工程',
      x: 0.24,
      y: 0.28,
      r: 7,
      slug: 'context-engineering-architecture',
      thesis: '把有限的注意力窗口当作操作系统内存来管理，而不是无限堆砌的垃圾桶。',
      links: ['agent', 'evals', 'attention']
    },
    {
      id: 'ttc',
      label: 'Test-Time Compute',
      cn: '推理时计算',
      x: 0.79,
      y: 0.30,
      r: 7.5,
      slug: 'test-time-compute-paradigm',
      thesis: '用推理阶段的搜索与验证换取智能上限——从“脱口而出”走向“深思熟虑”。',
      links: ['rlvr', 'attention', 'agent']
    },
    {
      id: 'agent',
      label: 'Reliable Agents',
      cn: '可靠智能体架构',
      x: 0.48,
      y: 0.50,
      r: 8.5,
      slug: 'reliable-agents-gemini-neon-4',
      thesis: '可靠 Agent 是围绕模型构建的软件系统：用代码守住规则与护栏，用图与有界循环驾驭自主性。',
      links: ['context', 'ttc', 'evals', 'edge']
    },
    {
      id: 'attention',
      label: 'Compression & Attention',
      cn: '注意力与压缩',
      x: 0.20,
      y: 0.72,
      r: 6.5,
      slug: 'attention-and-compression',
      thesis: '预测下一个 Token 本质上是极端高效的无损压缩，而压缩逼出了对世界结构的理解。',
      links: ['context', 'ttc', 'rlvr']
    },
    {
      id: 'evals',
      label: 'Evals & Verification',
      cn: '评测闭环',
      x: 0.76,
      y: 0.68,
      r: 7,
      slug: 'evals-are-the-new-specs',
      thesis: '没有 Evals 的 AI 产品只是昂贵的演示品；评测集正在取代传统 PRD 成为新的规格说明书。',
      links: ['agent', 'context', 'rlvr']
    },
    {
      id: 'edge',
      label: 'Small Models & Routing',
      cn: '端侧与路由',
      x: 0.50,
      y: 0.82,
      r: 6,
      slug: 'small-models-local-intelligence',
      thesis: '80% 的日常认知任务不需要前沿巨兽：量化小模型 + 级联路由才是务实的生产架构。',
      links: ['agent', 'evals']
    },
    {
      id: 'rlvr',
      label: 'RLVR / Verifiable RL',
      cn: '可验证强化学习',
      x: 0.50,
      y: 0.17,
      r: 5.5,
      slug: 'test-time-compute-paradigm',
      thesis: '只要结果能被代码编译器或数学证明器客观验证，强化学习就能自发涌现出反思与回溯。',
      links: ['ttc', 'evals', 'attention']
    }
  ],

  // Field Notes: Short, sharp, opinionated AI engineering dispatches
  notes: [
    {
      id: 'FN-24',
      date: '2026-11-28',
      tag: 'Agent Craft',
      title: '工具数量与 Agent 智商成反比',
      body: '每往 System Prompt 里塞入 20 个定义模糊的 MCP 工具，模型的工具调用准确率就会明显滑坡。实战中最强的 Coding Agent 往往只有不到 6 个原子原语：读文件、精确编辑、目录检索、终端执行。把复杂性推给 Bash 和文件系统，而不是造 50 个互相重叠的 JSON Schema。'
    },
    {
      id: 'FN-23',
      date: '2026-11-19',
      tag: 'Post-Training',
      title: 'KV-Cache 命中率是 Agent 成本的隐形杠杆',
      body: '很多人优化 Token 费用只盯着模型单价，却在每次请求时往 System Prompt 头部注入动态时间戳或随机打乱的工具列表，直接击穿 Prefix Caching。保持静态前缀稳定、把动态状态追加到末尾，往往能把多轮 Agent 的真实账单直接砍掉 60% 以上。'
    },
    {
      id: 'FN-22',
      date: '2026-11-08',
      tag: 'Evals',
      title: '“看数据”是最被低估的 AI 工程超能力',
      body: '在引入任何复杂的 LLM-as-a-Judge 之前，先老老实实人工通读 50 条线上真实失败轨迹（Traces）。你会在第 15 条时就发现：80% 的翻车根本不是模型不够聪明，而是检索切片截断了表头，或者工具报错信息写得像天书。'
    },
    {
      id: 'FN-21',
      date: '2026-10-25',
      tag: 'Reasoning',
      title: '警惕推理模型的“过度思考税”',
      body: '对一个简单分类任务强行开启高强度 Thinking Budget，不仅延迟暴涨 10 倍，有时准确率还会下降——模型会开始自我怀疑，给显而易见的答案编造边缘反例。会“看菜下碟”的自适应思考预算，比无脑拉满思维链更接近真正的智慧。'
    },
    {
      id: 'FN-20',
      date: '2026-10-12',
      tag: 'Architecture',
      title: '文件系统就是最好的 Agent 外部记忆',
      body: '与其一上来就上重型向量数据库 + 图数据库，不如先让 Agent 像人类工程师一样读写结构化的 Markdown 笔记、计划清单与 scratch 目录。可读、可 diff、可版本控制，且人类随时能直接介入修正记忆。'
    },
    {
      id: 'FN-19',
      date: '2026-09-30',
      tag: 'Philosophy',
      title: '《苦涩的教训》在 Agent 时代的回响',
      body: '今天我们花大力气手写的复杂工作流编排（Workflow DAG）和硬编码 Guardrails，很大一部分会在下一代基础模型发布后变成累赘。优雅的 AI 系统设计应该是“脚手架”思维：今天用来弥补模型短板，明天模型变强时可以干净地拆除。'
    },
    {
      id: 'FN-18',
      date: '2026-09-14',
      tag: 'UX for AI',
      title: 'Chat 框不应该是 AI 交互的终局',
      body: '对话框适合开放式探索，却极其不适合高频、精确、需要反复微调的生产工作。真正好用的 AI 产品把模型藏在画布、差异视图（Diff）、实时预览和局部重绘里，让用户做“策展人”和“审稿人”，而不是打字机操作员。'
    },
    {
      id: 'FN-17',
      date: '2026-08-29',
      tag: 'Local AI',
      title: '4-bit 量化让个人电脑重获主权',
      body: '当一个 14B–32B 的开源权重模型在消费级笔记本上就能以 40+ tok/s 流畅运行时，很多涉及隐私的代码审查、笔记整理、邮件草稿再也不必离开本地硬盘。云端巨兽负责攻坚，端侧小模型负责常驻陪伴，这是最健康的智能分层。'
    }
  ],

  // Signal Index: Landmark Papers & Essays Distilled
  signals: [
    {
      year: '2017',
      category: 'Architecture',
      title: 'Attention Is All You Need',
      authors: 'Vaswani et al. · Google Brain',
      url: 'https://arxiv.org/abs/1706.03762',
      takeaway: '用完全可并行的自注意力取代循环结构，打通了用算力堆出通用语言智能的高速公路。现代 AI 世界的创世论文。'
    },
    {
      year: '2019',
      category: 'Philosophy',
      title: 'The Bitter Lesson',
      authors: 'Rich Sutton',
      url: 'http://www.incompleteideas.net/IncIdeas/BitterLesson.html',
      takeaway: '七十年 AI 史最刺耳也最正确的法则：利用算力扩展的通用方法（搜索与学习），长期来看总会碾压人类手工塞进去的领域先验。'
    },
    {
      year: '2020',
      category: 'Scaling',
      title: 'Scaling Laws for Neural Language Models',
      authors: 'Kaplan et al. · OpenAI',
      url: 'https://arxiv.org/abs/2001.08361',
      takeaway: '首次揭示测试集 Loss 与参数量、数据量、算力之间惊人的幂律关系——让大模型研发从“炼丹玄学”变成了可预测的工程投资。'
    },
    {
      year: '2022',
      category: 'Mechanistic',
      title: 'In-context Learning and Induction Heads',
      authors: 'Olsson et al. · Anthropic',
      url: 'https://transformer-circuits.pub/2022/in-context-learning-and-induction-heads/index.html',
      takeaway: '打开 Transformer 黑盒的代表作：精准定位了在训练相变期自发形成的“归纳头”，解释了模型为何能在不改权重的情况下学会上下文规律。'
    },
    {
      year: '2022',
      category: 'Agents',
      title: 'ReAct: Synergizing Reasoning and Acting in Language Models',
      authors: 'Yao et al. · Princeton & Google',
      url: 'https://arxiv.org/abs/2210.03629',
      takeaway: '把“内心独白（Thought）”与“外部行动（Action）”交织进同一个自回归序列，奠定了几乎所有现代工具调用型 Agent 的基本骨架。'
    },
    {
      year: '2024',
      category: 'Inference',
      title: 'Scaling LLM Test-Time Compute Optimally',
      authors: 'Snell et al. · UC Berkeley & Google DeepMind',
      url: 'https://arxiv.org/abs/2408.03314',
      takeaway: '系统证明了推理时算力与预训练算力的可替代边界：面对中等难度问题，小模型配更聪明的搜索验证，可以击败 14 倍参数的大模型。'
    },
    {
      year: '2024',
      category: 'Engineering',
      title: 'Building Effective Agents',
      authors: 'Erik Schluntz & Barry Zhang · Anthropic',
      url: 'https://www.anthropic.com/research/building-effective-agents',
      takeaway: 'Agent 工程领域最清醒的实践指南：先分清固定工作流（Workflows）与自主智能体（Agents），克制过度封装，把精力花在 ACI（Agent-Computer Interface）设计上。'
    },
    {
      year: '2025',
      category: 'Post-Training',
      title: 'DeepSeek-R1: Incentivizing Reasoning Capability via RL',
      authors: 'DeepSeek-AI',
      url: 'https://arxiv.org/abs/2501.12948',
      takeaway: '证明纯靠基于规则的可验证强化学习（GRPO / RLVR），无需海量人工思维链标注，模型就能自发涌现出反思、验算和“顿悟时刻（Aha Moment）”。'
    },
    {
      year: '2025',
      category: 'Context',
      title: 'Effective Context Engineering for AI Agents',
      authors: 'Anthropic Engineering',
      url: 'https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents',
      takeaway: '标志着“Prompt Engineering”正式演进为系统化的上下文工程：通过按需检索、结构化摘要、工具精简与子代理隔离来对抗 Context Rot。'
    }
  ],

  // Lab 1 Presets: Self-Attention sentences
  attentionPresets: [
    {
      id: 'coref-en',
      name: '指代消解 (English)',
      tokens: ['The', 'animal', "didn't", 'cross', 'the', 'street', 'because', 'it', 'was', 'too', 'tired'],
      defaultIndex: 7,
      heads: {
        coref: {
          label: 'Head 04 · 指代消解 (Coreference)',
          desc: '观察代词 "it" 如何跳过近处的 "street"，把高注意力权重精准投向语义主语 "animal" 和状态线索 "tired"。',
          weights: {
            7: [0.03, 0.44, 0.02, 0.04, 0.01, 0.09, 0.05, 0.06, 0.03, 0.04, 0.19],
            10: [0.02, 0.36, 0.05, 0.04, 0.01, 0.03, 0.04, 0.24, 0.07, 0.08, 0.06]
          }
        },
        syntax: {
          label: 'Head 01 · 局部句法 (Local Syntax)',
          desc: '句法头倾向于捕捉相邻词元与主谓宾骨架，呈现强烈的局部对角线聚集特征。',
          weights: {
            7: [0.01, 0.05, 0.02, 0.03, 0.02, 0.08, 0.31, 0.14, 0.28, 0.04, 0.02],
            3: [0.04, 0.22, 0.34, 0.11, 0.08, 0.16, 0.02, 0.01, 0.01, 0.01, 0.00]
          }
        },
        semantic: {
          label: 'Head 09 · 全局语义因果 (Causal Semantics)',
          desc: '高层语义头负责把因果连词 "because" 两侧的动作 "cross" 与原因 "tired" 关联起来。',
          weights: {
            7: [0.02, 0.28, 0.11, 0.12, 0.01, 0.06, 0.12, 0.05, 0.02, 0.04, 0.17],
            6: [0.02, 0.10, 0.19, 0.21, 0.02, 0.06, 0.08, 0.06, 0.03, 0.05, 0.18]
          }
        }
      }
    },
    {
      id: 'compress-zh',
      name: '压缩即智能 (中文)',
      tokens: ['大模型', '之所以', '像', '在理解', '世界', '是因为', '它', '学会了', '极致的', '压缩'],
      defaultIndex: 6,
      heads: {
        coref: {
          label: 'Head 04 · 主体锚定 (Entity Anchor)',
          desc: '“它”把绝大部分注意力跨越 5 个词元直接回溯到句首的“大模型”，同时关联动作“学会了”。',
          weights: {
            6: [0.51, 0.03, 0.02, 0.05, 0.04, 0.07, 0.06, 0.14, 0.02, 0.06],
            9: [0.22, 0.02, 0.04, 0.24, 0.16, 0.04, 0.03, 0.09, 0.11, 0.05]
          }
        },
        syntax: {
          label: 'Head 01 · 关联词框架 (Clause Structure)',
          desc: '捕捉汉语中“之所以……是因为……”的长距离因果关联框架。',
          weights: {
            5: [0.05, 0.43, 0.03, 0.06, 0.05, 0.12, 0.16, 0.06, 0.02, 0.02],
            6: [0.11, 0.04, 0.02, 0.03, 0.04, 0.28, 0.15, 0.26, 0.04, 0.03]
          }
        },
        semantic: {
          label: 'Head 09 · 概念映射 (Concept Bridge)',
          desc: '将抽象谓词“在理解”“世界”与核心解释“压缩”建立高维语义共振。',
          weights: {
            6: [0.34, 0.03, 0.04, 0.15, 0.11, 0.05, 0.04, 0.09, 0.03, 0.12],
            9: [0.14, 0.02, 0.03, 0.30, 0.25, 0.03, 0.02, 0.06, 0.09, 0.06]
          }
        }
      }
    }
  ],

  // Lab 2 Presets: Next-token logits for Sampling Playground
  samplingPresets: [
    {
      id: 'agent-future',
      label: '“下一代 AI Agent 的核心壁垒在于 _____”',
      prompt: '下一代 AI Agent 的核心壁垒在于',
      candidates: [
        { token: '上下文工程', logit: 4.8 },
        { token: '评测闭环', logit: 4.35 },
        { token: '工具设计', logit: 3.9 },
        { token: '可靠验证', logit: 3.45 },
        { token: '记忆系统', logit: 2.85 },
        { token: '算力堆叠', logit: 1.9 },
        { token: '美学品味', logit: 1.35 },
        { token: '玄学咒语', logit: 0.4 }
      ]
    },
    {
      id: 'code-attn',
      label: 'Python: `scores = (Q @ K.T) / _____`',
      prompt: 'scores = (Q @ K.T) / ',
      candidates: [
        { token: 'math.sqrt(d_k)', logit: 5.6 },
        { token: 'np.sqrt(d_k)', logit: 4.7 },
        { token: '(d_k ** 0.5)', logit: 3.9 },
        { token: 'scale', logit: 2.6 },
        { token: 'temperature', logit: 1.8 },
        { token: 'head_dim', logit: 1.2 },
        { token: 'len(Q)', logit: 0.3 },
        { token: '42', logit: -0.6 }
      ]
    },
    {
      id: 'creative-essay',
      label: '“夜深了，显卡风扇发出像 _____ 一样的低鸣”',
      prompt: '夜深了，显卡风扇发出像',
      candidates: [
        { token: '潮汐', logit: 3.6 },
        { token: '远方海浪', logit: 3.45 },
        { token: '夏夜蝉鸣', logit: 3.1 },
        { token: '老式胶片机', logit: 2.95 },
        { token: '星际引擎', logit: 2.75 },
        { token: '暴雨前夕', logit: 2.35 },
        { token: '呼吸', logit: 2.1 },
        { token: '咖啡机', logit: 1.4 }
      ]
    }
  ]
};

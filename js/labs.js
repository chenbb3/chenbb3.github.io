/* ==========================================================================
   Interactive AI Micro-Labs
   01. Multi-Head Self-Attention Explorer
   02. Token Sampling & Softmax Entropy Playground
   03. Test-Time Compute vs. Overthinking Scaling Curve
   ========================================================================== */

window.LatentLabs = (function () {
  function softmax(logits, temperature) {
    var t = Math.max(0.05, temperature);
    var scaled = logits.map(function (v) { return v / t; });
    var maxVal = Math.max.apply(null, scaled);
    var exps = scaled.map(function (v) { return Math.exp(v - maxVal); });
    var sum = exps.reduce(function (a, b) { return a + b; }, 0);
    return exps.map(function (e) { return e / sum; });
  }

  // Generate plausible attention distribution for any token if not explicitly authored
  function computeAttentionWeights(preset, headKey, activeIdx, temperature) {
    var n = preset.tokens.length;
    var head = preset.heads[headKey];
    var base;

    if (head.weights[activeIdx]) {
      base = head.weights[activeIdx].slice();
    } else {
      base = [];
      for (var i = 0; i < n; i++) {
        var dist = Math.abs(i - activeIdx);
        var val;
        if (headKey === 'syntax') {
          val = Math.exp(-dist * 0.95) + (i === activeIdx - 1 ? 0.35 : 0);
        } else if (headKey === 'coref') {
          val = (i === 0 || i === 1 ? 0.55 : 0.15) + Math.exp(-dist * 0.45) * 0.45;
        } else {
          val = 0.25 + (i === n - 1 || i === 1 ? 0.55 : 0) + Math.exp(-dist * 0.3) * 0.3;
        }
        base.push(val);
      }
    }

    // Convert base scores to log-space and apply temperature sharpness
    var logits = base.map(function (w) { return Math.log(Math.max(0.005, w)); });
    return softmax(logits, temperature);
  }

  function renderAttentionLab(container) {
    var presets = window.LATENT_DATA.attentionPresets;
    var state = {
      presetId: presets[0].id,
      head: 'coref',
      activeIdx: presets[0].defaultIndex,
      temp: 1.0
    };

    function getPreset() {
      return presets.find(function (p) { return p.id === state.presetId; }) || presets[0];
    }

    function draw() {
      var preset = getPreset();
      var weights = computeAttentionWeights(preset, state.head, state.activeIdx, state.temp);
      var tokens = preset.tokens;
      var n = tokens.length;

      var svgW = 760;
      var svgH = 175;
      var padX = 38;
      var step = (svgW - padX * 2) / Math.max(1, n - 1);
      var xPos = tokens.map(function (_, idx) { return padX + idx * step; });
      var srcX = xPos[state.activeIdx];

      var arcs = weights.map(function (w, idx) {
        var dstX = xPos[idx];
        var dist = Math.abs(dstX - srcX);
        var height = idx === state.activeIdx ? 34 : Math.min(148, 34 + dist * 0.28);
        var midX = (srcX + dstX) / 2;
        var opacity = Math.max(0.06, Math.min(0.95, w * 2.1));
        var strokeW = Math.max(1, w * 9.5);
        var color = w > 0.22 ? 'var(--accent)' : 'var(--ink)';

        if (idx === state.activeIdx) {
          return '<path d="M ' + srcX + ' 164 C ' + (srcX - 24) + ' 124, ' + (srcX + 24) + ' 124, ' + srcX + ' 164" fill="none" stroke="' + color + '" stroke-opacity="' + opacity.toFixed(2) + '" stroke-width="' + strokeW.toFixed(1) + '" />';
        }
        return '<path d="M ' + srcX + ' 164 Q ' + midX + ' ' + (164 - height) + ' ' + dstX + ' 164" fill="none" stroke="' + color + '" stroke-opacity="' + opacity.toFixed(2) + '" stroke-width="' + strokeW.toFixed(1) + '" stroke-linecap="round" />';
      }).join('');

      var dots = xPos.map(function (x, idx) {
        var isSrc = idx === state.activeIdx;
        var w = weights[idx];
        var r = isSrc ? 6 : 3 + w * 5;
        return '<circle cx="' + x + '" cy="164" r="' + r.toFixed(1) + '" fill="' + (isSrc || w > 0.22 ? 'var(--accent)' : 'var(--ink-muted)') + '" />';
      }).join('');

      var tokenBtns = tokens.map(function (tok, idx) {
        var isSel = idx === state.activeIdx;
        var pct = (weights[idx] * 100).toFixed(1) + '%';
        return '<button type="button" class="attn-tok' + (isSel ? ' is-selected' : '') + '" data-tok="' + idx + '">' +
          '<span>' + tok + '</span>' +
          '<span class="tok-weight">' + pct + '</span>' +
        '</button>';
      }).join('');

      // Find strongest attended key (excluding self if possible)
      var topIdx = 0;
      var topVal = -1;
      weights.forEach(function (w, idx) {
        if (idx !== state.activeIdx && w > topVal) {
          topVal = w;
          topIdx = idx;
        }
      });

      container.innerHTML =
        '<div class="lab-panel-head">' +
          '<div>' +
            '<h2>Multi-Head Self-Attention Explorer</h2>' +
            '<p>点击或切换任意词元（Query），观察不同注意力头如何在上下文中分配语义权重。</p>' +
          '</div>' +
          '<span class="badge">LAB 01 · TRANSFORMER</span>' +
        '</div>' +
        '<div class="lab-controls">' +
          '<div class="control-group">' +
            '<label class="control-label">语料预设 PRESET</label>' +
            '<select class="lab-select" id="attn-preset">' +
              presets.map(function (p) {
                return '<option value="' + p.id + '"' + (p.id === state.presetId ? ' selected' : '') + '>' + p.name + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="control-group">' +
            '<label class="control-label">注意力头 ATTENTION HEAD</label>' +
            '<select class="lab-select" id="attn-head">' +
              Object.keys(preset.heads).map(function (k) {
                return '<option value="' + k + '"' + (k === state.head ? ' selected' : '') + '>' + preset.heads[k].label + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="control-group">' +
            '<label class="control-label"><span>SOFTMAX 锐度 τ</span><strong>' + state.temp.toFixed(2) + '</strong></label>' +
            '<input type="range" class="lab-range" id="attn-temp" min="0.35" max="2.0" step="0.05" value="' + state.temp + '" />' +
          '</div>' +
        '</div>' +
        '<div class="lab-body">' +
          '<div class="attn-stage">' +
            '<svg class="attn-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" preserveAspectRatio="none">' + arcs + dots + '</svg>' +
            '<div class="attn-tokens">' + tokenBtns + '</div>' +
          '</div>' +
          '<div class="attn-explain">' +
            '<div><strong>解读：</strong>' + preset.heads[state.head].desc + '</div>' +
            '<div class="mono">QUERY "' + tokens[state.activeIdx] + '" → TOP KEY "' + tokens[topIdx] + '" (' + (topVal * 100).toFixed(1) + '%)</div>' +
          '</div>' +
        '</div>';

      container.querySelector('#attn-preset').addEventListener('change', function (e) {
        state.presetId = e.target.value;
        state.activeIdx = getPreset().defaultIndex;
        draw();
      });
      container.querySelector('#attn-head').addEventListener('change', function (e) {
        state.head = e.target.value;
        draw();
      });
      container.querySelector('#attn-temp').addEventListener('input', function (e) {
        state.temp = parseFloat(e.target.value);
        draw();
      });
      container.querySelectorAll('[data-tok]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.activeIdx = Number(btn.getAttribute('data-tok'));
          draw();
        });
      });
    }

    draw();
  }

  function renderSamplingLab(container) {
    var presets = window.LATENT_DATA.samplingPresets;
    var state = {
      presetId: presets[0].id,
      temp: 0.8,
      topP: 0.9,
      topK: 8,
      sampledToken: null,
      history: []
    };

    function getPreset() {
      return presets.find(function (p) { return p.id === state.presetId; }) || presets[0];
    }

    function computeDistribution() {
      var preset = getPreset();
      var logits = preset.candidates.map(function (c) { return c.logit; });
      var rawProbs = softmax(logits, state.temp);

      var items = preset.candidates.map(function (c, i) {
        return { token: c.token, logit: c.logit, rawProb: rawProbs[i], kept: false, finalProb: 0 };
      });

      // Apply Top-K then Top-P (nucleus) filtering
      var cum = 0;
      for (var i = 0; i < items.length; i++) {
        if (i < state.topK && (i === 0 || cum < state.topP)) {
          items[i].kept = true;
          cum += items[i].rawProb;
        }
      }

      var keptSum = items.reduce(function (s, it) { return s + (it.kept ? it.rawProb : 0); }, 0);
      items.forEach(function (it) {
        it.finalProb = it.kept && keptSum > 0 ? it.rawProb / keptSum : 0;
      });

      // Shannon Entropy in bits
      var entropy = items.reduce(function (h, it) {
        return it.finalProb > 0 ? h - it.finalProb * Math.log2(it.finalProb) : h;
      }, 0);

      return {
        items: items,
        entropy: entropy,
        perplexity: Math.pow(2, entropy),
        keptCount: items.filter(function (it) { return it.kept; }).length
      };
    }

    function draw() {
      var preset = getPreset();
      var dist = computeDistribution();
      var maxProb = Math.max.apply(null, dist.items.map(function (it) { return it.finalProb || it.rawProb; }));

      var rowsHtml = dist.items.map(function (it) {
        var displayProb = it.kept ? it.finalProb : it.rawProb;
        var widthPct = Math.max(2, (displayProb / Math.max(0.01, maxProb)) * 100);
        var isWinner = state.sampledToken === it.token;
        return '<div class="prob-row' + (!it.kept ? ' is-pruned' : '') + (isWinner ? ' is-winner' : '') + '">' +
          '<div class="prob-token" title="' + it.token + '">' + it.token + '</div>' +
          '<div class="prob-track"><div class="prob-bar" style="width:' + widthPct.toFixed(1) + '%"></div></div>' +
          '<div class="prob-pct">' + (it.kept ? (it.finalProb * 100).toFixed(1) + '%' : 'PRUNED') + '</div>' +
        '</div>';
      }).join('');

      var tempNote = state.temp <= 0.35
        ? '极低温度 · 接近贪心解码（适合代码与事实抽取）'
        : state.temp >= 1.35
          ? '高温度 · 分布扁平化（富有发散性但幻觉风险上升）'
          : '均衡采样区 · 兼具准确性与语言自然度';

      container.innerHTML =
        '<div class="lab-panel-head">' +
          '<div>' +
            '<h2>Token Sampling &amp; Entropy Playground</h2>' +
            '<p>实时调节 Temperature、Top-P（核采样）与 Top-K，观察 Softmax 概率分布的坍缩与熵变。</p>' +
          '</div>' +
          '<span class="badge">LAB 02 · DECODING</span>' +
        '</div>' +
        '<div class="lab-controls">' +
          '<div class="control-group" style="min-width:230px">' +
            '<label class="control-label">上下文 PROMPT</label>' +
            '<select class="lab-select" id="samp-preset">' +
              presets.map(function (p) {
                return '<option value="' + p.id + '"' + (p.id === state.presetId ? ' selected' : '') + '>' + p.label + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="control-group">' +
            '<label class="control-label"><span>TEMPERATURE</span><strong>' + state.temp.toFixed(2) + '</strong></label>' +
            '<input type="range" class="lab-range" id="samp-temp" min="0.1" max="2.0" step="0.05" value="' + state.temp + '" />' +
          '</div>' +
          '<div class="control-group">' +
            '<label class="control-label"><span>TOP-P (NUCLEUS)</span><strong>' + state.topP.toFixed(2) + '</strong></label>' +
            '<input type="range" class="lab-range" id="samp-topp" min="0.2" max="1.0" step="0.05" value="' + state.topP + '" />' +
          '</div>' +
          '<div class="control-group">' +
            '<label class="control-label"><span>TOP-K</span><strong>' + state.topK + '</strong></label>' +
            '<input type="range" class="lab-range" id="samp-topk" min="1" max="8" step="1" value="' + state.topK + '" />' +
          '</div>' +
        '</div>' +
        '<div class="lab-body">' +
          '<div class="sampling-grid">' +
            '<div class="prob-list">' + rowsHtml + '</div>' +
            '<div class="telemetry-card">' +
              '<div class="stat-pair"><span>香农熵 Entropy</span><strong>' + dist.entropy.toFixed(2) + ' bits</strong></div>' +
              '<div class="stat-pair"><span>有效困惑度 Perplexity</span><strong>' + dist.perplexity.toFixed(2) + '</strong></div>' +
              '<div class="stat-pair"><span>保留候选词 Active Vocab</span><strong>' + dist.keptCount + ' / ' + dist.items.length + '</strong></div>' +
              '<div style="font-size:0.8rem;color:var(--ink-muted)">' + tempNote + '</div>' +
              '<button type="button" class="btn btn-primary" id="samp-roll" style="justify-content:center">掷骰采样 Sample Token</button>' +
              '<div class="sample-output">' +
                preset.prompt + ' <mark>' + (state.sampledToken || '_____') + '</mark>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';

      container.querySelector('#samp-preset').addEventListener('change', function (e) {
        state.presetId = e.target.value;
        state.sampledToken = null;
        draw();
      });
      container.querySelector('#samp-temp').addEventListener('input', function (e) {
        state.temp = parseFloat(e.target.value);
        draw();
      });
      container.querySelector('#samp-topp').addEventListener('input', function (e) {
        state.topP = parseFloat(e.target.value);
        draw();
      });
      container.querySelector('#samp-topk').addEventListener('input', function (e) {
        state.topK = parseInt(e.target.value, 10);
        draw();
      });
      container.querySelector('#samp-roll').addEventListener('click', function () {
        var r = Math.random();
        var acc = 0;
        var chosen = dist.items[0].token;
        for (var i = 0; i < dist.items.length; i++) {
          if (!dist.items[i].kept) continue;
          acc += dist.items[i].finalProb;
          if (r <= acc) {
            chosen = dist.items[i].token;
            break;
          }
        }
        state.sampledToken = chosen;
        draw();
      });
    }

    draw();
  }

  function renderComputeLab(container) {
    var state = {
      difficulty: 0.72, // 0.2 easy -> 1.0 frontier math/code
      budget: 8192      // thinking tokens 0 -> 32768
    };

    // Parametric model of accuracy vs thinking budget with graceful scaling & overthinking decay
    function evalAcc(modelTier, diff, budgetTokens) {
      var baseMap = { small: 0.56, mid: 0.70, frontier: 0.82 };
      var gainMap = { small: 0.30, mid: 0.26, frontier: 0.18 };
      var base = baseMap[modelTier] - diff * (modelTier === 'small' ? 0.42 : modelTier === 'mid' ? 0.34 : 0.26);
      var normB = budgetTokens / 32768;
      var gain = gainMap[modelTier] * (1 - Math.exp(-normB * (2.6 + diff * 1.4)));
      // Overthinking penalty when budget is huge on easy problems
      var overthink = diff < 0.45 && budgetTokens > 6000
        ? (0.45 - diff) * 0.18 * ((budgetTokens - 6000) / 26000)
        : 0;
      return Math.max(0.08, Math.min(0.97, base + gain - overthink));
    }

    function draw() {
      var svgW = 740;
      var svgH = 290;
      var pad = { l: 52, r: 28, t: 24, b: 42 };
      var plotW = svgW - pad.l - pad.r;
      var plotH = svgH - pad.t - pad.b;

      var budgets = [0, 512, 1024, 2048, 4096, 8192, 16384, 24576, 32768];
      function xOf(b) {
        return pad.l + (b / 32768) * plotW;
      }
      function yOf(acc) {
        return pad.t + (1 - acc) * plotH;
      }

      function curvePath(tier) {
        return budgets.map(function (b, i) {
          return (i === 0 ? 'M ' : 'L ') + xOf(b).toFixed(1) + ' ' + yOf(evalAcc(tier, state.difficulty, b)).toFixed(1);
        }).join(' ');
      }

      var curX = xOf(state.budget);
      var accSmall = evalAcc('small', state.difficulty, state.budget);
      var accMid = evalAcc('mid', state.difficulty, state.budget);
      var accFrontier = evalAcc('frontier', state.difficulty, state.budget);
      var accFrontierZero = evalAcc('frontier', state.difficulty, 0);

      var yGrid = [0.2, 0.4, 0.6, 0.8, 1.0].map(function (v) {
        var y = yOf(v);
        return '<line x1="' + pad.l + '" y1="' + y + '" x2="' + (svgW - pad.r) + '" y2="' + y + '" stroke="var(--border)" stroke-dasharray="3 4" />' +
          '<text x="' + (pad.l - 10) + '" y="' + (y + 4) + '" text-anchor="end" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="10">' + Math.round(v * 100) + '%</text>';
      }).join('');

      var xTicks = [0, 8192, 16384, 24576, 32768].map(function (b) {
        var x = xOf(b);
        return '<text x="' + x + '" y="' + (svgH - 14) + '" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="10">' + (b === 0 ? '0 (Fast)' : Math.round(b / 1024) + 'k tok') + '</text>';
      }).join('');

      var verdict = accMid >= accFrontierZero
        ? '在当前预算下，70B 慢思考模型已追平甚至超越零思考的前沿巨兽！'
        : '难题仍需要前沿底座与推理时搜索协同发力。';

      container.innerHTML =
        '<div class="lab-panel-head">' +
          '<div>' +
            '<h2>Test-Time Compute Scaling Explorer</h2>' +
            '<p>模拟不同参数量模型在推理时增加思维链（CoT）预算后的准确率演进与边际递减规律。</p>' +
          '</div>' +
          '<span class="badge">LAB 03 · REASONING</span>' +
        '</div>' +
        '<div class="lab-controls">' +
          '<div class="control-group" style="min-width:210px">' +
            '<label class="control-label"><span>任务复杂度 DIFFICULTY</span><strong>' + (state.difficulty < 0.4 ? '简单' : state.difficulty < 0.75 ? '中等工程' : '奥赛 / 硬核调试') + ' (' + Math.round(state.difficulty * 100) + '%)</strong></label>' +
            '<input type="range" class="lab-range" id="ttc-diff" min="0.15" max="0.95" step="0.05" value="' + state.difficulty + '" />' +
          '</div>' +
          '<div class="control-group" style="min-width:220px">' +
            '<label class="control-label"><span>思考预算 THINKING BUDGET</span><strong>' + state.budget.toLocaleString() + ' tokens</strong></label>' +
            '<input type="range" class="lab-range" id="ttc-budget" min="0" max="32768" step="1024" value="' + state.budget + '" />' +
          '</div>' +
        '</div>' +
        '<div class="lab-body">' +
          '<div class="curve-wrap">' +
            '<svg class="curve-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '">' +
              yGrid + xTicks +
              '<path d="' + curvePath('small') + '" fill="none" stroke="var(--ink-muted)" stroke-width="2" stroke-dasharray="5 4" />' +
              '<path d="' + curvePath('mid') + '" fill="none" stroke="var(--cobalt)" stroke-width="2.5" />' +
              '<path d="' + curvePath('frontier') + '" fill="none" stroke="var(--accent)" stroke-width="2.8" />' +
              '<line x1="' + curX + '" y1="' + pad.t + '" x2="' + curX + '" y2="' + (svgH - pad.b) + '" stroke="var(--ink)" stroke-opacity="0.35" stroke-dasharray="2 3" />' +
              '<circle cx="' + curX + '" cy="' + yOf(accSmall) + '" r="4.5" fill="var(--ink-muted)" />' +
              '<circle cx="' + curX + '" cy="' + yOf(accMid) + '" r="5" fill="var(--cobalt)" />' +
              '<circle cx="' + curX + '" cy="' + yOf(accFrontier) + '" r="5.5" fill="var(--accent)" />' +
            '</svg>' +
          '</div>' +
          '<div class="curve-summary">' +
            '<div class="curve-kpi"><div class="curve-kpi-label">FRONTIER MODEL (红线)</div><div class="curve-kpi-val" style="color:var(--accent)">' + (accFrontier * 100).toFixed(1) + '%</div></div>' +
            '<div class="curve-kpi"><div class="curve-kpi-label">70B + SEARCH (蓝线)</div><div class="curve-kpi-val" style="color:var(--cobalt)">' + (accMid * 100).toFixed(1) + '%</div></div>' +
            '<div class="curve-kpi"><div class="curve-kpi-label">7B EDGE MODEL (虚线)</div><div class="curve-kpi-val">' + (accSmall * 100).toFixed(1) + '%</div></div>' +
          '</div>' +
          '<div class="attn-explain" style="margin-top:14px"><strong>观测结论：</strong>' + verdict + '</div>' +
        '</div>';

      container.querySelector('#ttc-diff').addEventListener('input', function (e) {
        state.difficulty = parseFloat(e.target.value);
        draw();
      });
      container.querySelector('#ttc-budget').addEventListener('input', function (e) {
        state.budget = parseInt(e.target.value, 10);
        draw();
      });
    }

    draw();
  }

  function mount(root, activeTab) {
    var tab = activeTab || 'attention';
    var tabs = [
      { id: 'attention', num: '01', label: '注意力可视化 Attention' },
      { id: 'sampling', num: '02', label: '解码采样与熵 Sampling' },
      { id: 'compute', num: '03', label: '推理时算力曲线 Compute' }
    ];

    function render() {
      root.innerHTML =
        '<div class="lab-tabs">' +
          tabs.map(function (t) {
            return '<button type="button" class="lab-tab' + (t.id === tab ? ' is-active' : '') + '" data-tab="' + t.id + '">' +
              '<span>' + t.num + '</span> ' + t.label +
            '</button>';
          }).join('') +
        '</div>' +
        '<div class="lab-panel" id="lab-stage"></div>';

      var stage = root.querySelector('#lab-stage');
      if (tab === 'attention') renderAttentionLab(stage);
      else if (tab === 'sampling') renderSamplingLab(stage);
      else renderComputeLab(stage);

      root.querySelectorAll('[data-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          tab = btn.getAttribute('data-tab');
          render();
        });
      });
    }

    render();
  }

  return { mount: mount };
})();

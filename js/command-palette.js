/* ==========================================================================
   Global Command Palette (Cmd/Ctrl + K)
   Instant search across Essays, Field Notes, Signal Papers, Labs & Actions
   ========================================================================== */

window.LatentCommandPalette = (function () {
  var isOpen = false;
  var selectedIdx = 0;
  var items = [];
  var filtered = [];

  var backdrop, input, resultsEl, closeBtn, triggerBtn;

  function buildIndex(posts) {
    var list = [];

    (posts || []).forEach(function (p) {
      list.push({
        type: 'ESSAY',
        title: p.title,
        sub: p.category + ' · ' + p.tags.join(' / '),
        keywords: (p.title + ' ' + p.subtitle + ' ' + p.category + ' ' + p.tags.join(' ')).toLowerCase(),
        action: function () { window.location.hash = '#/post/' + p.slug; }
      });
    });

    list.push(
      {
        type: 'LAB',
        title: 'Lab 01 · Multi-Head Self-Attention Explorer',
        sub: '交互式可视化 Transformer 多头注意力权重弧线',
        keywords: 'lab attention transformer 注意力 实验室',
        action: function () { window.location.hash = '#/lab/attention'; }
      },
      {
        type: 'LAB',
        title: 'Lab 02 · Token Sampling & Entropy Playground',
        sub: '实时调节 Temperature / Top-P / Top-K 与香农熵',
        keywords: 'lab sampling softmax temperature top-p 采样 实验室',
        action: function () { window.location.hash = '#/lab/sampling'; }
      },
      {
        type: 'LAB',
        title: 'Lab 03 · Test-Time Compute Scaling Explorer',
        sub: '预训练参数量 vs 推理时思考预算权衡曲线',
        keywords: 'lab compute scaling test-time reasoning 算力 推理 实验室',
        action: function () { window.location.hash = '#/lab/compute'; }
      }
    );

    window.LATENT_DATA.notes.forEach(function (n) {
      list.push({
        type: 'NOTE',
        title: n.title,
        sub: n.id + ' · ' + n.tag,
        keywords: (n.title + ' ' + n.body + ' ' + n.tag).toLowerCase(),
        action: function () { window.location.hash = '#/notes'; }
      });
    });

    window.LATENT_DATA.signals.forEach(function (s) {
      list.push({
        type: 'PAPER',
        title: s.title,
        sub: s.year + ' · ' + s.authors,
        keywords: (s.title + ' ' + s.authors + ' ' + s.takeaway).toLowerCase(),
        action: function () { window.location.hash = '#/signals'; }
      });
    });

    list.push(
      {
        type: 'ACTION',
        title: '切换主题（宣纸石印 / 黑曜观测）',
        sub: 'Toggle Light / Dark Editorial Theme',
        keywords: 'theme dark light 主题 夜间 深色 浅色',
        action: function () { window.LatentApp && window.LatentApp.toggleTheme(); }
      },
      {
        type: 'ACTION',
        title: '随机漫步：打开一篇深度长文',
        sub: 'Feeling Lucky · Jump to a Random AI Essay',
        keywords: 'random lucky 随机 文章',
        action: function () {
          if (posts && posts.length) {
            var pick = posts[Math.floor(Math.random() * posts.length)];
            window.location.hash = '#/post/' + pick.slug;
          }
        }
      },
      {
        type: 'PAGE',
        title: '关于老陈 & Colophon',
        sub: 'About chenbb3 · 写作宣言与技术栈',
        keywords: 'about author chenbb3 关于 作者 联系',
        action: function () { window.location.hash = '#/about'; }
      }
    );

    items = list;
  }

  function renderResults(query) {
    var q = (query || '').trim().toLowerCase();
    filtered = !q
      ? items.slice(0, 10)
      : items.filter(function (it) {
          return it.title.toLowerCase().indexOf(q) !== -1 || it.keywords.indexOf(q) !== -1;
        }).slice(0, 12);

    selectedIdx = 0;

    if (!filtered.length) {
      resultsEl.innerHTML = '<div class="cmd-empty">未找到与 “' + q.replace(/</g, '&lt;') + '” 匹配的内容。</div>';
      return;
    }

    resultsEl.innerHTML = filtered.map(function (it, idx) {
      return '<button type="button" class="cmd-item' + (idx === 0 ? ' is-selected' : '') + '" data-cmd-idx="' + idx + '">' +
        '<div>' +
          '<div class="cmd-item-title">' + it.title + '</div>' +
          '<div class="cmd-item-sub">' + it.sub + '</div>' +
        '</div>' +
        '<span class="cmd-item-type">' + it.type + '</span>' +
      '</button>';
    }).join('');

    resultsEl.querySelectorAll('[data-cmd-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-cmd-idx'));
        execute(idx);
      });
    });
  }

  function highlightSelection() {
    var nodes = resultsEl.querySelectorAll('[data-cmd-idx]');
    nodes.forEach(function (el, idx) {
      el.classList.toggle('is-selected', idx === selectedIdx);
      if (idx === selectedIdx) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function execute(idx) {
    var target = filtered[idx];
    if (!target) return;
    close();
    target.action();
  }

  function open() {
    isOpen = true;
    backdrop.hidden = false;
    input.value = '';
    renderResults('');
    setTimeout(function () { input.focus(); }, 10);
  }

  function close() {
    isOpen = false;
    backdrop.hidden = true;
  }

  function init(posts) {
    backdrop = document.getElementById('cmd-backdrop');
    input = document.getElementById('cmd-input');
    resultsEl = document.getElementById('cmd-results');
    closeBtn = document.getElementById('cmd-close');
    triggerBtn = document.getElementById('cmd-trigger');

    buildIndex(posts);

    if (triggerBtn) triggerBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (backdrop) {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) close();
      });
    }

    if (input) {
      input.addEventListener('input', function () {
        renderResults(input.value);
      });
    }

    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        isOpen ? close() : open();
        return;
      }
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filtered.length) {
          selectedIdx = (selectedIdx + 1) % filtered.length;
          highlightSelection();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filtered.length) {
          selectedIdx = (selectedIdx - 1 + filtered.length) % filtered.length;
          highlightSelection();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        execute(selectedIdx);
      }
    });
  }

  return { init: init, open: open, close: close };
})();

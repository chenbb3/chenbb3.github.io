/* ==========================================================================
   LATENT. — Main SPA Router, Views, Theme Controller & Scroll Telemetry
   ========================================================================== */

window.LatentApp = (function () {
  var posts = [];
  var activeCategory = 'ALL';
  var scrollCleanup = null;

  var appEl = document.getElementById('app');
  var progressEl = document.getElementById('reading-progress');
  var themeBtn = document.getElementById('theme-toggle');
  var mobileBtn = document.getElementById('mobile-menu-btn');
  var mobileNav = document.getElementById('mobile-nav');

  function toggleTheme() {
    var current = document.documentElement.getAttribute('data-theme') || 'light';
    var next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('latent-theme', next); } catch (e) {}
  }

  function setActiveNav(routeKey) {
    document.querySelectorAll('.nav-link, .mobile-nav-link').forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('data-route') === routeKey);
    });
  }

  function clearScrollListeners() {
    if (scrollCleanup) {
      scrollCleanup();
      scrollCleanup = null;
    }
    if (progressEl) progressEl.style.width = '0%';
  }

  // Procedural Swiss-geometric artwork for featured story cover
  function featuredArtworkSvg() {
    return (
      '<svg viewBox="0 0 240 240" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<rect x="12" y="12" width="216" height="216" rx="14" stroke="var(--border-strong)" stroke-dasharray="3 4"/>' +
        '<circle cx="120" cy="120" r="74" stroke="var(--ink)" stroke-opacity="0.16" stroke-width="1.2"/>' +
        '<circle cx="120" cy="120" r="46" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="1.4"/>' +
        '<line x1="28" y1="120" x2="212" y2="120" stroke="var(--border-strong)"/>' +
        '<line x1="120" y1="28" x2="120" y2="212" stroke="var(--border-strong)"/>' +
        '<path d="M54 166 Q120 44 186 88" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M54 92 Q120 190 186 146" stroke="var(--cobalt)" stroke-width="1.6" stroke-dasharray="4 4"/>' +
        '<circle cx="54" cy="166" r="5" fill="var(--ink)"/>' +
        '<circle cx="120" cy="120" r="6" fill="var(--accent)"/>' +
        '<circle cx="186" cy="88" r="5" fill="var(--ink)"/>' +
        '<circle cx="186" cy="146" r="4" fill="var(--cobalt)"/>' +
        '<text x="24" y="216" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-size="9">CTX_WINDOW // ATTN_BUDGET</text>' +
      '</svg>'
    );
  }

  /* ------------------------------------------------------------------------
     VIEW 1: HOME (Masthead + Interactive Constellation + Featured + Archive)
     ------------------------------------------------------------------------ */
  function renderHome() {
    setActiveNav('home');
    document.title = 'LATENT. — 老陈的 AI 观测站 | Artificial Intelligence Journal & Lab';

    var featured = posts.find(function (p) { return p.featured; }) || posts[0];
    var categories = ['ALL'].concat(
      posts.map(function (p) { return p.category; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; })
    );

    var visiblePosts = activeCategory === 'ALL'
      ? posts
      : posts.filter(function (p) { return p.category === activeCategory; });

    var totalWords = posts.reduce(function (acc, p) { return acc + (p.words || 2000); }, 0);

    appEl.innerHTML =
      '<section class="hero-section">' +
        '<div class="container">' +
          '<div class="hero-grid">' +
            '<div class="hero-copy">' +
              '<div>' +
                '<div class="telemetry-pill"><span class="pulse-dot"></span><span>' + window.LATENT_DATA.site.status + '</span></div>' +
                '<h1 class="hero-title" style="margin-top:20px">在噪声之外，<br/>观测<em>机器智能</em>的真实纹理。</h1>' +
                '<p class="hero-lead" style="margin-top:16px">这里是老陈（chenbb3）的 AI 独立期刊与实验台。我们不追逐每日标题党，而是用工程拆解、第一性原理与交互式可视化，记录 Agent 架构、上下文工程、推理时计算与评测闭环的长期演进。</p>' +
                '<div class="hero-actions" style="margin-top:24px">' +
                  '<a href="#/post/' + featured.slug + '" class="btn btn-primary">阅读本期封面长文 →</a>' +
                  '<a href="#/lab" class="btn btn-secondary">打开 AI 交互实验室</a>' +
                '</div>' +
              '</div>' +
              '<div class="hero-metrics">' +
                '<div><div class="metric-val">' + String(posts.length).padStart(2, '0') + '</div><div class="metric-label">深度专论 Essays</div></div>' +
                '<div><div class="metric-val">' + Math.round(totalWords / 1000) + 'k+</div><div class="metric-label">原创技术字数</div></div>' +
                '<div><div class="metric-val">03</div><div class="metric-label">交互式 AI 沙盒</div></div>' +
              '</div>' +
            '</div>' +

            '<div class="latent-stage">' +
              '<div class="stage-bar">' +
                '<span>LATENT CONCEPT GRAPH · 2026</span>' +
                '<span class="stage-coords" id="latent-coords">EMBEDDING DIM · 1536</span>' +
              '</div>' +
              '<div class="latent-canvas-wrap">' +
                '<canvas id="latent-canvas" aria-label="AI 核心概念交互式注意力星图"></canvas>' +
              '</div>' +
              '<div class="stage-caption">' +
                '<span class="stage-caption-tag" id="latent-cap-tag">INTERACTIVE</span>' +
                '<span id="latent-cap-text">悬停探索核心概念的注意力连接，点击节点直达深度长文。</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="section-block">' +
        '<div class="container">' +
          '<div class="section-head">' +
            '<div>' +
              '<div class="section-kicker">ISSUE ' + featured.issue + ' // COVER MONOGRAPH</div>' +
              '<h2 class="section-title">封面特稿</h2>' +
            '</div>' +
            '<span class="mono" style="font-size:0.76rem;color:var(--ink-muted)">CURATED BY LAOCHEN</span>' +
          '</div>' +
          '<a href="#/post/' + featured.slug + '" class="featured-card">' +
            '<div class="featured-body">' +
              '<div>' +
                '<div class="meta-row">' +
                  '<span class="badge">' + featured.category + '</span>' +
                  '<span>' + featured.date + '</span>' +
                  '<span>·</span>' +
                  '<span>' + featured.readTime + '</span>' +
                '</div>' +
                '<h3 class="featured-title" style="margin-top:14px">' + featured.title + '</h3>' +
                '<p class="featured-excerpt" style="margin-top:12px">' + featured.excerpt + '</p>' +
              '</div>' +
              '<div class="featured-thesis">' +
                '<strong>CORE THESIS // 核心论点</strong>' +
                featured.thesis +
              '</div>' +
            '</div>' +
            '<div class="featured-art">' + featuredArtworkSvg() + '</div>' +
          '</a>' +
        '</div>' +
      '</section>' +

      '<section class="section-block">' +
        '<div class="container">' +
          '<div class="section-head">' +
            '<div>' +
              '<div class="section-kicker">ESSAY ARCHIVE // 深度索引</div>' +
              '<h2 class="section-title">全部文章</h2>' +
            '</div>' +
            '<div class="filter-bar" id="cat-filters">' +
              categories.map(function (c) {
                return '<button type="button" class="filter-chip' + (c === activeCategory ? ' is-active' : '') + '" data-cat="' + c + '">' + (c === 'ALL' ? '全部 All' : c) + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="essay-list">' +
            visiblePosts.map(function (p) {
              return '<a href="#/post/' + p.slug + '" class="essay-row">' +
                '<div class="essay-index">' + p.issue + '</div>' +
                '<div>' +
                  '<h3 class="essay-row-title">' + p.title + '</h3>' +
                  '<p class="essay-row-excerpt">' + p.excerpt + '</p>' +
                  '<div class="tag-row">' +
                    '<span class="badge badge-neutral">' + p.category + '</span>' +
                    p.tags.map(function (t) { return '<span class="tag-pill">#' + t + '</span>'; }).join('') +
                  '</div>' +
                '</div>' +
                '<div class="essay-row-meta">' +
                  '<span>' + p.date + '</span>' +
                  '<span>' + p.readTime + '</span>' +
                  '<span class="essay-arrow">→</span>' +
                '</div>' +
              '</a>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="section-block">' +
        '<div class="container">' +
          '<div class="home-duo-grid">' +
            '<a href="#/lab" class="promo-card">' +
              '<div>' +
                '<div class="section-kicker">INTERACTIVE SANDBOXES</div>' +
                '<h3>AI 交互式实验室</h3>' +
                '<p style="margin-top:8px">把抽象公式变成可触摸的直觉：亲手拨动 Softmax 温度、观察 Transformer 多头注意力弧线、推演推理时算力的边际收益曲线。</p>' +
              '</div>' +
              '<span class="link-arrow">进入 3 个交互沙盒 →</span>' +
            '</a>' +
            '<a href="#/notes" class="promo-card">' +
              '<div>' +
                '<div class="section-kicker">FIELD DISPATCHES · ' + window.LATENT_DATA.notes.length + ' ENTRIES</div>' +
                '<h3>一线工程思考碎片</h3>' +
                '<p style="margin-top:8px">来自真实 Agent 开发与模型评测现场的短评：KV-Cache 命中率陷阱、MCP 工具数量悖论、以及为什么文件系统是最好的外部记忆。</p>' +
              '</div>' +
              '<span class="link-arrow">翻阅观测笔记 →</span>' +
            '</a>' +
          '</div>' +
        '</div>' +
      '</section>';

    // Bind category filters
    appEl.querySelectorAll('[data-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeCategory = btn.getAttribute('data-cat');
        renderHome();
      });
    });

    // Mount interactive hero canvas
    window.LatentCanvas.mount(
      document.getElementById('latent-canvas'),
      document.getElementById('latent-coords'),
      document.getElementById('latent-cap-tag'),
      document.getElementById('latent-cap-text')
    );
  }

  /* ------------------------------------------------------------------------
     VIEW 2: ARTICLE READING MONOGRAPH
     ------------------------------------------------------------------------ */
  function renderPost(slug) {
    setActiveNav('home');
    var idx = posts.findIndex(function (p) { return p.slug === slug; });
    if (idx === -1) {
      renderNotFound();
      return;
    }

    var post = posts[idx];
    var prevPost = posts[idx + 1] || null;
    var nextPost = posts[idx - 1] || null;
    document.title = post.title + ' — LATENT.';

    appEl.innerHTML = '<div class="loading-shell"><span class="pulse-dot"></span><span class="mono">LOADING MONOGRAPH...</span></div>';

    fetch('./content/posts/' + post.slug + '.md')
      .then(function (res) {
        if (!res.ok) throw new Error('Failed to fetch essay');
        return res.text();
      })
      .then(function (md) {
        var parsed = window.LatentMarkdown.parse(md);
        var tocHtml = parsed.toc.map(function (item) {
          return '<li><a href="#' + item.id + '" class="toc-link toc-h' + item.level + '" data-toc-id="' + item.id + '">' + item.text + '</a></li>';
        }).join('');

        var labLink = post.relatedLab ? '#/lab/' + post.relatedLab : '#/lab';

        appEl.innerHTML =
          '<article class="article-page">' +
            '<div class="container">' +
              '<a href="#/" class="article-back">← 返回文章目录 BACK TO INDEX</a>' +
              '<header class="article-header">' +
                '<div class="meta-row">' +
                  '<span class="badge">' + post.category + '</span>' +
                  '<span>ISSUE ' + post.issue + '</span>' +
                  '<span>·</span>' +
                  '<span>' + post.date + '</span>' +
                  '<span>·</span>' +
                  '<span>' + post.readTime + '</span>' +
                '</div>' +
                '<h1 class="article-title">' + post.title + '</h1>' +
                '<p class="article-subtitle">' + post.subtitle + '</p>' +
                '<div class="tag-row">' +
                  post.tags.map(function (t) { return '<span class="tag-pill">#' + t + '</span>'; }).join('') +
                '</div>' +
                '<div class="article-thesis-box">' +
                  '<div class="thesis-label">TL;DR // 核心论点</div>' +
                  post.thesis +
                '</div>' +
              '</header>' +

              '<div class="article-layout">' +
                '<div class="prose" id="article-prose">' + parsed.html + '</div>' +
                '<aside class="article-toc" aria-label="文章目录">' +
                  '<div class="toc-heading">ON THIS PAGE</div>' +
                  '<ul class="toc-list">' + tocHtml + '</ul>' +
                  '<div class="toc-meta-card">' +
                    '<span>AUTHOR · 老陈 (chenbb3)</span>' +
                    '<span>WORDS · ~' + (post.words || 2500) + ' 字</span>' +
                    '<a href="' + labLink + '" class="toc-lab-cta">◈ 打开关联 AI 实验室 →</a>' +
                  '</div>' +
                '</aside>' +
              '</div>' +

              '<nav class="article-nav" aria-label="上下篇导航">' +
                (prevPost
                  ? '<a href="#/post/' + prevPost.slug + '" class="article-nav-card"><span class="article-nav-dir">← PREVIOUS</span><span class="article-nav-title">' + prevPost.title + '</span></a>'
                  : '<div></div>') +
                (nextPost
                  ? '<a href="#/post/' + nextPost.slug + '" class="article-nav-card is-next"><span class="article-nav-dir">NEXT →</span><span class="article-nav-title">' + nextPost.title + '</span></a>'
                  : '<div></div>') +
              '</nav>' +
            '</div>' +
          '</article>';

        // Smooth TOC anchor clicks (without clobbering hash route)
        appEl.querySelectorAll('[data-toc-id]').forEach(function (a) {
          a.addEventListener('click', function (e) {
            e.preventDefault();
            var target = document.getElementById(a.getAttribute('data-toc-id'));
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        });

        // Copy code buttons
        appEl.querySelectorAll('[data-copy]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var codeEl = btn.closest('.code-wrap').querySelector('pre code');
            if (!codeEl) return;
            navigator.clipboard.writeText(codeEl.textContent || '').then(function () {
              btn.textContent = 'COPIED ✓';
              setTimeout(function () { btn.textContent = 'COPY'; }, 1500);
            }).catch(function () {});
          });
        });

        // Reading progress bar + TOC scrollspy
        var headings = parsed.toc.map(function (t) { return document.getElementById(t.id); }).filter(Boolean);
        function onScroll() {
          var docH = document.documentElement.scrollHeight - window.innerHeight;
          var pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
          if (progressEl) progressEl.style.width = pct.toFixed(1) + '%';

          var activeId = headings[0] ? headings[0].id : null;
          for (var i = 0; i < headings.length; i++) {
            if (headings[i].getBoundingClientRect().top <= 130) {
              activeId = headings[i].id;
            }
          }
          appEl.querySelectorAll('[data-toc-id]').forEach(function (link) {
            link.classList.toggle('is-active', link.getAttribute('data-toc-id') === activeId);
          });
        }

        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
        scrollCleanup = function () {
          window.removeEventListener('scroll', onScroll);
        };
      })
      .catch(function () {
        renderNotFound();
      });
  }

  /* ------------------------------------------------------------------------
     VIEW 3: INTERACTIVE AI LAB
     ------------------------------------------------------------------------ */
  function renderLab(subTab) {
    setActiveNav('lab');
    document.title = 'AI 交互实验室 — LATENT.';

    appEl.innerHTML =
      '<section class="page-banner">' +
        '<div class="container">' +
          '<div class="section-kicker">INTERACTIVE PLAYGROUNDS // 交互实验台</div>' +
          '<h1 class="page-title">把直觉变成可操作的模型</h1>' +
          '<p class="page-desc">阅读论文能建立概念，但亲手拨动参数才能建立肌肉记忆。这三个纯前端数学沙盒用于直观理解 Transformer 注意力机制、自回归解码采样与推理时算力缩放规律。</p>' +
        '</div>' +
      '</section>' +
      '<section class="container" id="lab-root"></section>';

    window.LatentLabs.mount(document.getElementById('lab-root'), subTab || 'attention');
  }

  /* ------------------------------------------------------------------------
     VIEW 4: FIELD NOTES
     ------------------------------------------------------------------------ */
  function renderNotes() {
    setActiveNav('notes');
    document.title = '观测笔记 Notes — LATENT.';

    appEl.innerHTML =
      '<section class="page-banner">' +
        '<div class="container">' +
          '<div class="section-kicker">FIELD DISPATCHES // 思考碎片</div>' +
          '<h1 class="page-title">来自工程现场的短评与备忘</h1>' +
          '<p class="page-desc">不追求面面俱到，只记录那些在踩坑、读论文和写 Agent 时真正让我停下来思考一瞬的观察。</p>' +
        '</div>' +
      '</section>' +
      '<section class="container">' +
        '<div class="notes-grid">' +
          window.LATENT_DATA.notes.map(function (n) {
            return '<article class="note-card">' +
              '<div class="note-meta"><span>' + n.id + ' · ' + n.date + '</span><span class="badge badge-neutral">' + n.tag + '</span></div>' +
              '<h2 class="note-title">' + n.title + '</h2>' +
              '<p class="note-body">' + n.body + '</p>' +
            '</article>';
          }).join('') +
        '</div>' +
      '</section>';
  }

  /* ------------------------------------------------------------------------
     VIEW 5: SIGNAL INDEX (CURATED AI PAPERS)
     ------------------------------------------------------------------------ */
  function renderSignals() {
    setActiveNav('signals');
    document.title = '信号库 Signals — LATENT.';

    appEl.innerHTML =
      '<section class="page-banner">' +
        '<div class="container">' +
          '<div class="section-kicker">SIGNAL OVER NOISE // 必读信号库</div>' +
          '<h1 class="page-title">穿越周期的 AI 经典文献</h1>' +
          '<p class="page-desc">AI 领域每天有上百篇 ArXiv 新论文，但真正重塑范式的锚点屈指可数。这里收录了值得反复重读的论文与工程长文，并附上我的一句话提炼。</p>' +
        '</div>' +
      '</section>' +
      '<section class="container">' +
        '<div class="signals-list">' +
          window.LATENT_DATA.signals.map(function (s) {
            return '<article class="signal-item">' +
              '<div class="signal-year">' + s.year + '</div>' +
              '<div>' +
                '<h2 class="signal-title">' + s.title + '</h2>' +
                '<div class="signal-authors">' + s.authors + ' · ' + s.category + '</div>' +
                '<p class="signal-takeaway">' + s.takeaway + '</p>' +
              '</div>' +
              '<a href="' + s.url + '" target="_blank" rel="noopener noreferrer" class="signal-link">SOURCE ↗</a>' +
            '</article>';
          }).join('') +
        '</div>' +
      '</section>';
  }

  /* ------------------------------------------------------------------------
     VIEW 6: ABOUT & MANIFESTO
     ------------------------------------------------------------------------ */
  function renderAbout() {
    setActiveNav('about');
    document.title = '关于老陈 & Colophon — LATENT.';

    appEl.innerHTML =
      '<section class="page-banner">' +
        '<div class="container">' +
          '<div class="section-kicker">ABOUT &amp; COLOPHON // 关于本站</div>' +
          '<h1 class="page-title">你好，我是老陈。</h1>' +
          '<p class="page-desc">一个痴迷于软件工艺与机器智能交界地带的工程师。相信好的工具应当安静、锋利且诚实。</p>' +
        '</div>' +
      '</section>' +
      '<section class="container">' +
        '<div class="about-grid">' +
          '<div class="prose">' +
            '<h2 style="margin-top:0">为什么建立 LATENT.</h2>' +
            '<p>过去几年，AI 信息流变得前所未有地嘈杂——每一周都有“颠覆一切”的新模型、每一天都有十篇大同小异的框架教程。我想在互联网的角落里，保留一块节奏更慢、密度更高、审美更克制的自留地。</p>' +
            '<p>我关注的并不是“如何用 30 秒生成一个炫酷 Demo”，而是那些决定 AI 系统能否在真实生产环境长期存活的深水区问题：<strong>上下文窗口的内存管理、Agent 工具原语设计、可验证的评测体系、以及推理时计算的经济学。</strong></p>' +

            '<h2>写作与研究原则</h2>' +
            '<ul class="manifesto-list">' +
              '<li><span class="manifesto-num">01</span><div><strong>第一性原理优先。</strong>尽量把流行术语还原回信息论、系统工程与激励机制，不人云亦云。</div></li>' +
              '<li><span class="manifesto-num">02</span><div><strong>动手验证，拒绝云评测。</strong>所有观点都来自亲手写 Agent、看真实 Traces、搭评测集之后的复盘。</div></li>' +
              '<li><span class="manifesto-num">03</span><div><strong>把复杂讲清楚是最高审美。</strong>如果一个概念能用一个交互沙盒讲明白，就不要只堆砌晦涩公式。</div></li>' +
            '</ul>' +

            '<h2>Colophon（制作说明）</h2>' +
            '<p>本站彻底抛弃了臃肿的构建链，完全采用原生 HTML5、现代 CSS Design Tokens 与零依赖 JavaScript 手工打造，文章以纯 Markdown 维护，直接托管于 GitHub Pages。排版融合了 <em>Instrument Serif</em>、<em>Noto Serif SC</em> 与 <em>JetBrains Mono</em>，致敬经典印刷期刊与 Distill.pub 的交互科学写作传统。</p>' +
          '</div>' +

          '<aside class="about-aside-card">' +
            '<div>' +
              '<div class="section-kicker">PROFILE</div>' +
              '<div style="font-family:var(--font-serif);font-size:1.45rem;font-weight:600">老陈 · chenbb3</div>' +
              '<div class="mono" style="font-size:0.75rem;color:var(--ink-muted);margin-top:4px">AI Systems &amp; Full-Stack Builder</div>' +
            '</div>' +
            '<div>' +
              '<div class="section-kicker">FOCUS STACK</div>' +
              '<div class="stack-list">' +
                ['LLM & Agents', 'Context Engineering', 'Evals', 'Python', 'TypeScript', 'React / Vue', 'Node.js', 'Docker'].map(function (s) {
                  return '<span class="tag-pill">' + s + '</span>';
                }).join('') +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div class="section-kicker">CONNECT</div>' +
              '<div class="footer-col" style="margin-top:8px">' +
                '<a href="https://github.com/chenbb3" target="_blank" rel="noopener noreferrer">GitHub · @chenbb3 ↗</a>' +
                '<a href="mailto:fzucbb@gmail.com">Email · fzucbb@gmail.com ↗</a>' +
              '</div>' +
            '</div>' +
          '</aside>' +
        '</div>' +
      '</section>';
  }

  function renderNotFound() {
    setActiveNav('');
    appEl.innerHTML =
      '<section class="container" style="padding:100px 24px;text-align:center">' +
        '<div class="mono" style="color:var(--accent);font-size:0.85rem">404 // OUT OF DISTRIBUTION</div>' +
        '<h1 class="page-title" style="margin-top:12px">这个坐标不在隐空间内</h1>' +
        '<p style="color:var(--ink-muted);margin-bottom:24px">你访问的路径可能已被迁移或尚未撰写。</p>' +
        '<a href="#/" class="btn btn-primary">返回首页</a>' +
      '</section>';
  }

  /* ------------------------------------------------------------------------
     Hash Router
     ------------------------------------------------------------------------ */
  function route() {
    window.LatentCanvas.stop();
    clearScrollListeners();
    if (mobileNav) mobileNav.hidden = true;
    if (mobileBtn) mobileBtn.setAttribute('aria-expanded', 'false');

    var hash = (window.location.hash || '#/').replace(/^#/, '');
    var parts = hash.split('/').filter(Boolean);

    window.scrollTo({ top: 0, behavior: 'instant' });

    if (parts.length === 0) {
      renderHome();
    } else if (parts[0] === 'post' && parts[1]) {
      renderPost(parts[1]);
    } else if (parts[0] === 'lab') {
      renderLab(parts[1]);
    } else if (parts[0] === 'notes') {
      renderNotes();
    } else if (parts[0] === 'signals') {
      renderSignals();
    } else if (parts[0] === 'about') {
      renderAbout();
    } else {
      renderNotFound();
    }
  }

  function init() {
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
    if (mobileBtn && mobileNav) {
      mobileBtn.addEventListener('click', function () {
        var nextHidden = !mobileNav.hidden;
        mobileNav.hidden = nextHidden;
        mobileBtn.setAttribute('aria-expanded', String(!nextHidden));
      });
    }

    fetch('./content/posts.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        posts = data;
        window.LatentCommandPalette.init(posts);
        window.addEventListener('hashchange', route);
        route();
      })
      .catch(function (err) {
        appEl.innerHTML = '<div class="loading-shell"><span class="mono">ERROR LOADING INDEX: ' + err.message + '</span></div>';
      });
  }

  document.addEventListener('DOMContentLoaded', init);

  return { toggleTheme: toggleTheme };
})();

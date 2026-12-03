/* ==========================================================================
   Hero Interactive Latent-Space Constellation Canvas
   Organic concept graph with cursor-reactive attention rays & click routing
   ========================================================================== */

window.LatentCanvas = (function () {
  var rafId = null;
  var cleanupFns = [];

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    cleanupFns.forEach(function (fn) { fn(); });
    cleanupFns = [];
  }

  function mount(canvas, coordsEl, captionTagEl, captionTextEl) {
    stop();
    if (!canvas) return;

    var ctx = canvas.getContext('2d');
    var rawNodes = window.LATENT_DATA.constellation;
    var nodes = rawNodes.map(function (n, idx) {
      return Object.assign({}, n, {
        phaseX: idx * 1.37,
        phaseY: idx * 2.11,
        px: 0,
        py: 0
      });
    });

    var nodeMap = {};
    nodes.forEach(function (n) { nodeMap[n.id] = n; });

    var mouse = { x: -999, y: -999, active: false };
    var hovered = null;
    var width = 0;
    var height = 0;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      var rect = canvas.parentElement.getBoundingClientRect();
      width = Math.max(280, rect.width);
      height = Math.max(260, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function readPalette() {
      var style = getComputedStyle(document.documentElement);
      return {
        bg: style.getPropertyValue('--canvas-bg').trim() || '#EFECE4',
        grid: style.getPropertyValue('--canvas-grid').trim() || 'rgba(20,20,19,0.055)',
        ink: style.getPropertyValue('--ink').trim() || '#141413',
        muted: style.getPropertyValue('--ink-muted').trim() || '#6A675F',
        accent: style.getPropertyValue('--accent').trim() || '#D64526',
        edge: style.getPropertyValue('--canvas-edge').trim() || 'rgba(20,20,19,0.14)'
      };
    }

    function onMove(e) {
      var rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.active = true;

      if (coordsEl) {
        var nx = ((mouse.x / width) * 2 - 1).toFixed(2);
        var ny = (1 - (mouse.y / height) * 2).toFixed(2);
        coordsEl.textContent = 'VEC [' + nx + ', ' + ny + ']';
      }
    }

    function onLeave() {
      mouse.active = false;
      hovered = null;
      canvas.style.cursor = 'crosshair';
      if (coordsEl) coordsEl.textContent = 'EMBEDDING DIM · 1536';
      if (captionTagEl) captionTagEl.textContent = 'INTERACTIVE';
      if (captionTextEl) captionTextEl.textContent = '悬停探索核心概念的注意力连接，点击节点直达深度长文。';
    }

    function onClick() {
      if (hovered && hovered.slug) {
        window.location.hash = '#/post/' + hovered.slug;
      }
    }

    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', onLeave);
    canvas.addEventListener('click', onClick);

    cleanupFns.push(function () {
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('mousemove', onMove);
      canvas.removeEventListener('mouseleave', onLeave);
      canvas.removeEventListener('click', onClick);
    });

    function draw(ts) {
      var t = ts * 0.00055;
      var pal = readPalette();

      ctx.clearRect(0, 0, width, height);

      // Subtle architectural coordinate grid
      var step = 36;
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = step; gx < width; gx += step) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (var gy = step; gy < height; gy += step) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();

      // Update positions with gentle organic breathing
      var closest = null;
      var minDist = 36;
      nodes.forEach(function (n) {
        n.px = n.x * width + Math.sin(t + n.phaseX) * 7;
        n.py = n.y * height + Math.cos(t * 0.9 + n.phaseY) * 6;
        if (mouse.active) {
          var d = Math.hypot(mouse.x - n.px, mouse.y - n.py);
          if (d < minDist) {
            minDist = d;
            closest = n;
          }
        }
      });

      if (closest !== hovered) {
        hovered = closest;
        canvas.style.cursor = hovered ? 'pointer' : 'crosshair';
        if (hovered) {
          if (captionTagEl) captionTagEl.textContent = hovered.cn;
          if (captionTextEl) captionTextEl.textContent = hovered.thesis + ' (点击阅读 →)';
        } else {
          if (captionTagEl) captionTagEl.textContent = 'INTERACTIVE';
          if (captionTextEl) captionTextEl.textContent = '悬停探索核心概念的注意力连接，点击节点直达深度长文。';
        }
      }

      // Draw semantic edges
      var drawnEdges = {};
      nodes.forEach(function (a) {
        a.links.forEach(function (targetId) {
          var key = a.id < targetId ? a.id + ':' + targetId : targetId + ':' + a.id;
          if (drawnEdges[key]) return;
          drawnEdges[key] = true;
          var b = nodeMap[targetId];
          if (!b) return;

          var isHot = hovered && (hovered.id === a.id || hovered.id === b.id);
          ctx.beginPath();
          ctx.moveTo(a.px, a.py);
          var cx = (a.px + b.px) * 0.5 + (b.py - a.py) * 0.08;
          var cy = (a.py + b.py) * 0.5 - (b.px - a.px) * 0.08;
          ctx.quadraticCurveTo(cx, cy, b.px, b.py);
          ctx.strokeStyle = isHot ? pal.accent : pal.edge;
          ctx.lineWidth = isHot ? 1.8 : 1;
          ctx.stroke();

          // Travelling attention pulse along active edges
          if (isHot) {
            var u = (ts * 0.0012) % 1;
            var px = (1 - u) * (1 - u) * a.px + 2 * (1 - u) * u * cx + u * u * b.px;
            var py = (1 - u) * (1 - u) * a.py + 2 * (1 - u) * u * cy + u * u * b.py;
            ctx.beginPath();
            ctx.arc(px, py, 2.8, 0, Math.PI * 2);
            ctx.fillStyle = pal.accent;
            ctx.fill();
          }
        });
      });

      // Cursor soft query rays
      if (mouse.active && !hovered) {
        nodes.forEach(function (n) {
          var dist = Math.hypot(mouse.x - n.px, mouse.y - n.py);
          if (dist < 150) {
            var alpha = (1 - dist / 150) * 0.35;
            ctx.beginPath();
            ctx.moveTo(mouse.x, mouse.y);
            ctx.lineTo(n.px, n.py);
            ctx.strokeStyle = 'rgba(214, 69, 38, ' + alpha.toFixed(3) + ')';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        });
      }

      // Draw concept nodes & labels
      nodes.forEach(function (n) {
        var isCurrent = hovered && hovered.id === n.id;
        var isNeighbor = hovered && hovered.links.indexOf(n.id) !== -1;

        if (isCurrent) {
          ctx.beginPath();
          ctx.arc(n.px, n.py, n.r + 9, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(214, 69, 38, 0.14)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.px, n.py, isCurrent ? n.r + 1.5 : n.r, 0, Math.PI * 2);
        ctx.fillStyle = isCurrent || isNeighbor ? pal.accent : pal.ink;
        ctx.fill();

        // Crisp label
        ctx.font = (isCurrent ? '600 11.5px ' : '500 10.5px ') + '"JetBrains Mono", monospace';
        ctx.fillStyle = isCurrent ? pal.accent : pal.ink;
        ctx.textAlign = 'center';
        ctx.fillText(n.label, n.px, n.py - n.r - 8);

        ctx.font = '400 10.5px "Inter", "Noto Sans SC", sans-serif';
        ctx.fillStyle = pal.muted;
        ctx.fillText(n.cn, n.px, n.py + n.r + 15);
      });

      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
  }

  return { mount: mount, stop: stop };
})();

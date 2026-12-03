/* ==========================================================================
   Editorial Markdown Engine
   Supports: Headings + Auto-TOC, GFM Tables, Callouts, Math, Syntax Highlight
   ========================================================================== */

window.LatentMarkdown = (function () {
  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function slugify(text, usedIds) {
    var base = text
      .toLowerCase()
      .replace(/[^\w\u4e00-\u9fa5\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';
    var id = base;
    var n = 2;
    while (usedIds[id]) {
      id = base + '-' + n++;
    }
    usedIds[id] = true;
    return id;
  }

  function highlightCode(code, lang) {
    var safe = escapeHtml(code);
    if (!lang || lang === 'text' || lang === 'ascii' || lang === 'diagram' || lang === 'plain') {
      return safe;
    }

    var placeholders = [];
    function hold(html) {
      var idx = placeholders.length;
      placeholders.push(html);
      return '\u0000TOK' + idx + '\u0000';
    }

    // Comments (# or //)
    safe = safe.replace(/(^|\s)(\/\/[^\n]*|#[^\n]*)/gm, function (m, pre, com) {
      return pre + hold('<span class="tok-com">' + com + '</span>');
    });

    // Strings
    safe = safe.replace(/(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;|'(?:\\.|[^'])*?'|`(?:\\.|[^`])*?`)/g, function (m) {
      return hold('<span class="tok-str">' + m + '</span>');
    });

    // Keywords
    var kwPattern = /\b(def|class|return|import|from|as|if|elif|else|for|while|in|not|and|or|async|await|try|except|with|yield|lambda|None|True|False|const|let|var|function|export|default|interface|type|new|throw|switch|case|break|continue|true|false|null)\b/g;
    safe = safe.replace(kwPattern, '<span class="tok-kw">$1</span>');

    // Numbers
    safe = safe.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');

    // Function calls
    safe = safe.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)(?=\s*\()/g, '<span class="tok-fn">$1</span>');

    // Restore placeholders
    safe = safe.replace(/\u0000TOK(\d+)\u0000/g, function (_, idx) {
      return placeholders[Number(idx)];
    });

    return safe;
  }

  function formatLatexFallback(raw) {
    var s = escapeHtml(raw.trim());
    // Strip \left and \right sizing directives
    s = s.replace(/\\left|\\right/g, '');
    // \text{...} -> upright text span
    s = s.replace(/\\text\{([^}]*)\}/g, '<span class="math-text">$1</span>');
    // \mathcal{L} -> calligraphic italic
    s = s.replace(/\\mathcal\{([^}]*)\}/g, '<span class="math-cal">$1</span>');
    // \sqrt{...}
    s = s.replace(/\\sqrt\{([^}]*)\}/g, '√($1)');
    // \frac{a}{b}
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '<span class="math-frac"><span class="math-num">$1</span><span class="math-den">$2</span></span>');
    // Common symbols
    var symbols = {
      '\\sum': '∑',
      '\\prod': '∏',
      '\\theta': 'θ',
      '\\alpha': 'α',
      '\\beta': 'β',
      '\\tau': 'τ',
      '\\dots': '…',
      '\\cdots': '⋯',
      '\\cdot': '·',
      '\\times': '×',
      '\\in': '∈',
      '\\mid': ' | ',
      '\\le': '≤',
      '\\ge': '≥',
      '\\neq': '≠',
      '\\approx': '≈',
      '\\to': '→',
      '\\rightarrow': '→',
      '\\{': '{',
      '\\}': '}',
      '\\log': 'log'
    };
    Object.keys(symbols).forEach(function (k) {
      s = s.split(k).join(symbols[k]);
    });
    // Subscripts & superscripts: _{...}, _x, ^{...}, ^x
    s = s.replace(/_\{([^}]+)\}/g, '<sub>$1</sub>');
    s = s.replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>');
    s = s.replace(/_([a-zA-Z0-9θ]+)/g, '<sub>$1</sub>');
    s = s.replace(/\^([a-zA-Z0-9]+)/g, '<sup>$1</sup>');
    return s;
  }

  function renderMath(expr, displayMode) {
    var clean = (expr || '').trim();
    if (window.katex && typeof window.katex.renderToString === 'function') {
      try {
        return window.katex.renderToString(clean, {
          displayMode: !!displayMode,
          throwOnError: false,
          strict: 'ignore'
        });
      } catch (e) {}
    }
    return formatLatexFallback(clean);
  }

  function renderInline(text) {
    // Protect raw inline code and inline math BEFORE escapeHtml
    var rawSlots = [];
    var staged = text.replace(/`([^`]+)`/g, function (_, code) {
      var idx = rawSlots.length;
      rawSlots.push('<code>' + escapeHtml(code) + '</code>');
      return '\u0001RAW' + idx + '\u0001';
    });

    staged = staged.replace(/\$([^$\n]+)\$/g, function (_, expr) {
      var idx = rawSlots.length;
      rawSlots.push('<span class="math-inline">' + renderMath(expr, false) + '</span>');
      return '\u0001RAW' + idx + '\u0001';
    });

    var out = escapeHtml(staged);

    // Links [label](url)
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function (_, label, url) {
      var isExternal = /^https?:\/\//i.test(url);
      var attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      return '<a href="' + url + '"' + attrs + '>' + label + '</a>';
    });

    // Bold & Italic
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Restore protected inline code & math
    out = out.replace(/\u0001RAW(\d+)\u0001/g, function (_, idx) {
      return rawSlots[Number(idx)];
    });

    return out;
  }

  function parseTable(lines, startIdx) {
    var headerCells = lines[startIdx].trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
    var rows = [];
    var i = startIdx + 2;
    while (i < lines.length && lines[i].trim().indexOf('|') !== -1) {
      var row = lines[i].trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
      rows.push(row);
      i++;
    }

    var html = '<div class="table-wrap"><table><thead><tr>' +
      headerCells.map(function (c) { return '<th>' + renderInline(c) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + renderInline(c) + '</td>'; }).join('') + '</tr>';
      }).join('') +
      '</tbody></table></div>';

    return { html: html, nextIdx: i };
  }

  function parse(markdown) {
    var text = markdown.replace(/\r\n/g, '\n');
    // Strip YAML frontmatter if present
    text = text.replace(/^---\n[\s\S]*?\n---\n*/, '');

    var lines = text.split('\n');
    var html = [];
    var toc = [];
    var usedIds = {};
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];
      var trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Fenced Code Block (including bespoke inline SVG diagrams: ```svg Caption)
      var fenceMatch = trimmed.match(/^```([\w-]*)(?:\s+(.*))?$/);
      if (fenceMatch) {
        var lang = fenceMatch[1] || 'text';
        var fenceCaption = (fenceMatch[2] || '').trim();
        var codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing fence
        var rawCode = codeLines.join('\n');
        if (lang === 'svg') {
          html.push(
            '<figure class="diagram-figure">' +
              '<div class="diagram-frame">' + rawCode + '</div>' +
              (fenceCaption ? '<figcaption class="diagram-caption">' + renderInline(fenceCaption) + '</figcaption>' : '') +
            '</figure>'
          );
          continue;
        }
        var highlighted = highlightCode(rawCode, lang);
        html.push(
          '<div class="code-wrap">' +
            '<div class="code-head">' +
              '<span>' + escapeHtml(lang) + '</span>' +
              '<button type="button" class="code-copy" data-copy>COPY</button>' +
            '</div>' +
            '<pre><code>' + highlighted + '</code></pre>' +
          '</div>'
        );
        continue;
      }

      // Block Math $$ ... $$
      if (trimmed.startsWith('$$')) {
        var mathLines = [];
        if (trimmed.length > 2 && trimmed.endsWith('$$')) {
          mathLines.push(trimmed.slice(2, -2).trim());
          i++;
        } else {
          i++;
          while (i < lines.length && !lines[i].trim().startsWith('$$')) {
            mathLines.push(lines[i]);
            i++;
          }
          i++;
        }
        html.push('<div class="math-block">' + renderMath(mathLines.join('\n'), true) + '</div>');
        continue;
      }

      // Headings
      var hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        var level = hMatch[1].length;
        var title = hMatch[2].trim();
        var id = slugify(title, usedIds);
        if (level === 2 || level === 3) {
          toc.push({ id: id, level: level, text: title });
        }
        html.push('<h' + level + ' id="' + id + '">' + renderInline(title) + '</h' + level + '>');
        i++;
        continue;
      }

      // Horizontal Rule
      if (/^([-*_]){3,}$/.test(trimmed)) {
        html.push('<hr />');
        i++;
        continue;
      }

      // GFM Table
      if (
        trimmed.indexOf('|') !== -1 &&
        i + 1 < lines.length &&
        /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())
      ) {
        var tbl = parseTable(lines, i);
        html.push(tbl.html);
        i = tbl.nextIdx;
        continue;
      }

      // Blockquote & Editorial Callouts (> [!INSIGHT], > [!NOTE], > [!WARNING])
      if (trimmed.startsWith('>')) {
        var bqLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          bqLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        var calloutMatch = bqLines[0] && bqLines[0].match(/^\[!(INSIGHT|NOTE|WARNING|THESIS)\]\s*(.*)$/i);
        if (calloutMatch) {
          var cType = calloutMatch[1].toLowerCase();
          var cKind = cType === 'thesis' ? 'insight' : cType;
          var cTitle = calloutMatch[2] || calloutMatch[1].toUpperCase();
          var cBody = bqLines.slice(1).filter(Boolean).map(function (l) {
            return '<p>' + renderInline(l) + '</p>';
          }).join('');
          html.push(
            '<div class="callout callout-' + cKind + '">' +
              '<div class="callout-title">◆ ' + escapeHtml(cTitle) + '</div>' +
              cBody +
            '</div>'
          );
        } else {
          html.push('<blockquote>' + bqLines.filter(Boolean).map(function (l) {
            return '<p>' + renderInline(l) + '</p>';
          }).join('') + '</blockquote>');
        }
        continue;
      }

      // Unordered List (including interactive GFM task checklists - [ ] / - [x])
      if (/^[-*+]\s+/.test(trimmed)) {
        var ulItems = [];
        var isTaskList = false;
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          var itemRaw = lines[i].trim().replace(/^[-*+]\s+/, '');
          var taskMatch = itemRaw.match(/^\[([ xX])\]\s+(.*)$/);
          if (taskMatch) {
            isTaskList = true;
            var checked = taskMatch[1].toLowerCase() === 'x' ? ' checked' : '';
            ulItems.push(
              '<li class="task-item"><label class="task-label">' +
                '<input type="checkbox" class="task-check"' + checked + ' />' +
                '<span>' + renderInline(taskMatch[2]) + '</span>' +
              '</label></li>'
            );
          } else {
            ulItems.push('<li>' + renderInline(itemRaw) + '</li>');
          }
          i++;
        }
        html.push('<ul' + (isTaskList ? ' class="task-list"' : '') + '>' + ulItems.join('') + '</ul>');
        continue;
      }

      // Ordered List
      if (/^\d+\.\s+/.test(trimmed)) {
        var olItems = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          olItems.push('<li>' + renderInline(lines[i].trim().replace(/^\d+\.\s+/, '')) + '</li>');
          i++;
        }
        html.push('<ol>' + olItems.join('') + '</ol>');
        continue;
      }

      // Paragraph
      var pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s|```|\$\$|>|[-*+]\s|\d+\.\s|([-*_]){3,}$)/.test(lines[i].trim())
      ) {
        if (
          lines[i].trim().indexOf('|') !== -1 &&
          i + 1 < lines.length &&
          /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())
        ) {
          break;
        }
        pLines.push(lines[i].trim());
        i++;
      }
      html.push('<p>' + renderInline(pLines.join(' ')) + '</p>');
    }

    return {
      html: html.join('\n'),
      toc: toc
    };
  }

  return { parse: parse };
})();

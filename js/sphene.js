(function() {
  'use strict';

  var configNode = document.getElementById('sphene-config');
  var config = {};
  try {
    config = JSON.parse(configNode ? configNode.textContent : '{}');
  } catch (err) {
    config = {};
  }

  function toArray(list) {
    return Array.prototype.slice.call(list);
  }

  function codeText(block) {
    var code = block.querySelector('td.code pre') || block.querySelector('pre') || block;
    var lines = code.querySelectorAll('.line');
    if (lines.length) {
      return toArray(lines).map(function(line) { return line.textContent; }).join('\n');
    }
    return code.innerText;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function(resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (err) {
        ok = false;
      }
      document.body.removeChild(area);
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }

  function setupCopyButtons() {
    var strings = config.copy;
    if (!strings) return;
    var blocks = toArray(document.querySelectorAll('.prose figure.highlight, .prose pre'))
      .filter(function(node) {
        return node.tagName !== 'PRE' || (!node.closest('figure.highlight') && !node.querySelector('figure.highlight'));
      });
    blocks.forEach(function(block) {
      var wrapper = document.createElement('div');
      wrapper.className = 'code-block';
      block.parentNode.insertBefore(wrapper, block);
      wrapper.appendChild(block);

      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'code-copy';
      button.textContent = strings.copy;
      wrapper.appendChild(button);

      var timer = null;
      button.addEventListener('click', function() {
        var done = function(label) {
          button.textContent = label;
          button.classList.add('is-done');
          clearTimeout(timer);
          timer = setTimeout(function() {
            button.textContent = strings.copy;
            button.classList.remove('is-done');
          }, 1600);
        };
        copyText(codeText(block)).then(function() {
          done(strings.copied);
        }, function() {
          done(strings.failed);
        });
      });
    });
  }

  // Scrolls a list so that the top of one of its entries sits at its middle.
  function centerIn(box, link) {
    var top = link.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = Math.max(0, top - box.clientHeight / 2);
  }

  function headingOf(link) {
    try {
      return document.getElementById(decodeURIComponent(link.getAttribute('href').slice(1)));
    } catch (err) {
      return null;
    }
  }

  // Focuses a heading the reader jumped to, so that the keyboard carries on
  // from there; the tabindex goes once focus moves on.
  function focusHeading(heading) {
    if (!heading.hasAttribute('tabindex')) {
      heading.setAttribute('tabindex', '-1');
      heading.addEventListener('blur', function() { heading.removeAttribute('tabindex'); }, { once: true });
    }
    heading.focus({ preventScroll: true });
  }

  // post.toc.position: float. A seal above back-to-top, shown once the folded
  // contents above the text are out of view, opens an index card with a copy
  // of them. The seal's arc tracks reading progress and its centre shows the
  // number of the chapter being read. Runs before setupToc, which then marks
  // the current section in the copy too.
  function setupTocDrawer() {
    var strings = config.toc;
    var fold = document.querySelector('.post.toc-float .toc-fold');
    var source = fold && fold.querySelector('.toc-nav');
    var body = document.querySelector('.post-body');
    if (!strings || !source || !body) return;

    var mark = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'toc-toggle' + (config.top ? '' : ' is-alone');
    button.setAttribute('aria-label', strings.label);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'toc-drawer');
    button.title = strings.label;
    button.innerHTML =
      '<svg class="toc-seal-ring" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      '<circle class="toc-seal-track" cx="24" cy="24" r="23.5"/>' +
      '<circle class="toc-seal-arc" cx="24" cy="24" r="20" pathLength="100"/></svg>' +
      '<span class="toc-seal-num" aria-hidden="true">§</span>' +
      '<span class="toc-seal-x">' + mark + '</span>';

    var drawer = document.createElement('div');
    drawer.className = 'toc-drawer';
    drawer.setAttribute('inert', '');
    var backdrop = document.createElement('div');
    backdrop.className = 'toc-drawer-backdrop';
    var panel = document.createElement('div');
    panel.className = 'toc-drawer-panel';
    panel.id = 'toc-drawer';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'toc-drawer-title');
    var head = document.createElement('div');
    head.className = 'toc-drawer-head';
    var title = document.createElement('p');
    title.className = 'toc-drawer-title';
    title.id = 'toc-drawer-title';
    title.textContent = strings.label;
    var count = document.createElement('span');
    count.className = 'toc-drawer-count';
    count.setAttribute('aria-hidden', 'true');
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'toc-drawer-close';
    close.innerHTML = mark;
    close.setAttribute('aria-label', strings.close);
    close.title = strings.close;
    var nav = source.cloneNode(true);
    nav.classList.add('toc-drawer-nav');
    nav.removeAttribute('aria-label');
    nav.setAttribute('aria-labelledby', 'toc-drawer-title');
    head.appendChild(title);
    head.appendChild(count);
    head.appendChild(close);
    panel.appendChild(head);
    panel.appendChild(nav);
    drawer.appendChild(backdrop);
    drawer.appendChild(panel);
    document.body.appendChild(drawer);
    document.body.appendChild(button);

    // The chapters are the top-level entries; each knows its heading.
    var chapters = toArray(fold.querySelectorAll('.toc-nav > .toc > .toc-item > .toc-link')).map(headingOf).filter(Boolean);
    var arc = button.querySelector('.toc-seal-arc');
    var num = button.querySelector('.toc-seal-num');
    var pad = function(n) { return (n < 10 ? '0' : '') + n; };

    // Matches $narrow in _variables.styl: there the card covers nearly the
    // whole width, so it closes once the reader picks a section.
    var narrow = window.matchMedia ? window.matchMedia('(max-width: 719px)') : null;
    var jumped = null;

    function isOpen() {
      return drawer.classList.contains('is-open');
    }

    function showButton() {
      button.classList.toggle('is-visible', isOpen() || fold.getBoundingClientRect().bottom < 0);
    }

    // The arc, the seal's number and the count in the head follow the scroll.
    // Progress is the reading bar's measure: from the top of the text to its
    // end reaching the bottom of the window.
    function seal() {
      var current = 0;
      for (var i = 0; i < chapters.length; i++) {
        if (chapters[i].getBoundingClientRect().top - 96 <= 0) current = i + 1;
        else break;
      }
      var rect = body.getBoundingClientRect();
      var total = rect.height - window.innerHeight;
      var done = Math.min(1, Math.max(0, total > 0 ? -rect.top / total : (rect.top < 0 ? 1 : 0)));
      arc.style.strokeDashoffset = String(100 - done * 100);
      num.textContent = current ? pad(current) : '§';
      count.innerHTML = current ? '<b>' + pad(current) + '</b> / ' + pad(chapters.length) : pad(chapters.length);
    }

    function open() {
      if (isOpen()) return;
      jumped = null;
      drawer.removeAttribute('inert');
      drawer.classList.add('is-open');
      button.setAttribute('aria-expanded', 'true');
      showButton();
      var link = nav.querySelector('.toc-link[aria-current]');
      if (link) centerIn(nav, link);
      else nav.scrollTop = 0;
      (link || nav.querySelector('.toc-link') || close).focus({ preventScroll: true });
    }

    // Focus goes to the section the reader jumped to, else back to the seal,
    // or to the fold when the seal hides again.
    function shut() {
      if (!isOpen()) return;
      drawer.classList.remove('is-open');
      drawer.setAttribute('inert', '');
      button.setAttribute('aria-expanded', 'false');
      showButton();
      if (jumped) focusHeading(jumped);
      else if (button.classList.contains('is-visible')) button.focus({ preventScroll: true });
      else fold.querySelector('summary').focus({ preventScroll: true });
    }

    button.addEventListener('click', function() {
      if (isOpen()) shut(); else open();
    });
    close.addEventListener('click', shut);
    backdrop.addEventListener('click', shut);

    // Following the link moves focus into the page and, in a browser that
    // takes the heading's default jump, out of the open card. Taking the jump
    // over keeps the address, the scroll and the focus the same everywhere:
    // the heading comes into view by its own scroll-margin, and the focus
    // stays on the entry on wide screens, or moves to the heading as the
    // narrow card closes.
    nav.addEventListener('click', function(event) {
      var link = event.target.closest('a[href^="#"]');
      var heading = link && headingOf(link);
      if (!heading) return;
      event.preventDefault();
      jumped = heading;
      history.pushState(null, '', link.getAttribute('href'));
      heading.scrollIntoView();
      if (narrow && narrow.matches) {
        shut();
        return;
      }
      link.focus({ preventScroll: true });
    });

    panel.addEventListener('keydown', function(event) {
      if (event.key !== 'Tab') return;
      var items = toArray(panel.querySelectorAll('a[href], button'));
      var first = items[0];
      var last = items[items.length - 1];
      if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    });

    document.addEventListener('keydown', function(event) {
      if (event.key === 'Escape' && isOpen() && !event.defaultPrevented) {
        event.preventDefault();
        shut();
      }
    });

    onScroll(function() {
      showButton();
      seal();
    });
  }

  // post.toc.position: float on a wide screen with room in the margin: the
  // contents dock to the right of the text as side notes once the folded copy
  // above it is out of view, every chapter with the sections of the one being
  // read. When the margin is too narrow the seal and card take over, so the
  // list is built either way and the width decides which shows.
  function setupTocDock() {
    var strings = config.toc;
    var fold = document.querySelector('.post.toc-float .toc-fold');
    var body = document.querySelector('.post-body');
    if (!strings || !fold || !body) return;
    var root = document.documentElement;
    var pad = function(n) { return (n < 10 ? '0' : '') + n; };

    function el(tag, cls, parent) {
      var node = document.createElement(tag);
      if (cls) node.className = cls;
      if (parent) parent.appendChild(node);
      return node;
    }

    var dock = el('nav', 'toc-dock', document.body);
    dock.setAttribute('aria-label', strings.label);
    var head = el('p', 'toc-dock-head', dock);
    el('span', '', head).textContent = strings.label;
    var pct = el('span', 'toc-dock-pct', head);
    pct.setAttribute('aria-hidden', 'true');
    var list = el('ol', 'toc-dock-list', dock);

    // Each chapter carries its sections; a fourth-level entry counts towards
    // the section above it.
    var marks = [];
    var chapters = [];
    toArray(fold.querySelectorAll('.toc-nav > .toc > .toc-item')).forEach(function(item, i) {
      var top = item.querySelector(':scope > .toc-link');
      if (!top) return;
      var li = el('li', 'toc-dock-chapter', list);
      var link = el('a', '', li);
      link.href = top.getAttribute('href');
      el('span', 'toc-dock-num', link).textContent = pad(i + 1);
      el('span', '', link).textContent = top.textContent;
      chapters.push(li);
      marks.push({ heading: headingOf(top), chapter: li, link: link });
      var subs = toArray(item.querySelectorAll(':scope > .toc-child > .toc-item'));
      if (!subs.length) return;
      var ol = el('ol', 'toc-dock-sections', li);
      subs.forEach(function(sub) {
        var own = sub.querySelector(':scope > .toc-link');
        if (!own) return;
        var entry = el('a', '', el('li', '', ol));
        entry.href = own.getAttribute('href');
        entry.textContent = own.textContent;
        // A section and anything nested under it share one entry.
        toArray(sub.querySelectorAll('.toc-link')).forEach(function(inner) {
          marks.push({ heading: headingOf(inner), chapter: li, link: entry });
        });
      });
    });
    marks = marks.filter(function(m) { return m.heading; });
    marks.sort(function(a, b) {
      return a.heading.compareDocumentPosition(b.heading) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

    // The dock fits when the margin right of the text holds a column wide
    // enough to read; otherwise the seal and card take over.
    function layout() {
      var rect = body.getBoundingClientRect();
      var x = Math.round(rect.right + 40);
      var width = Math.min(240, window.innerWidth - x - 24);
      root.classList.toggle('has-toc-dock', width >= 176);
      dock.style.setProperty('--dock-x', x + 'px');
      dock.style.setProperty('--dock-width', width + 'px');
      update();
    }

    var currentLink = null;
    function update() {
      var rect = body.getBoundingClientRect();
      var total = rect.height - window.innerHeight;
      var done = Math.min(1, Math.max(0, total > 0 ? -rect.top / total : (rect.top < 0 ? 1 : 0)));
      pct.textContent = Math.round(done * 100) + '%';
      dock.classList.toggle('is-visible', fold.getBoundingClientRect().bottom < 0);
      var current = null;
      for (var i = 0; i < marks.length; i++) {
        if (marks[i].heading.getBoundingClientRect().top - 96 <= 0) current = marks[i];
        else break;
      }
      chapters.forEach(function(li) {
        li.classList.toggle('is-current', !!current && current.chapter === li);
      });
      var link = current ? current.link : null;
      if (link === currentLink) return;
      if (currentLink) currentLink.removeAttribute('aria-current');
      currentLink = link;
      if (!link) return;
      link.setAttribute('aria-current', 'location');
      // Keep the entry in view when the list is taller than the window.
      if (dock.scrollHeight > dock.clientHeight) {
        var top = link.getBoundingClientRect().top - dock.getBoundingClientRect().top + dock.scrollTop;
        dock.scrollTop = Math.max(0, top - dock.clientHeight / 2);
      }
    }

    // As in the card, take the heading's default jump over so the address, the
    // scroll and the focus land the same way in every browser.
    dock.addEventListener('click', function(event) {
      var link = event.target.closest('a[href^="#"]');
      var heading = link && headingOf(link);
      if (!heading) return;
      event.preventDefault();
      history.pushState(null, '', link.getAttribute('href'));
      heading.scrollIntoView();
      link.focus({ preventScroll: true });
    });

    var pending = false;
    window.addEventListener('scroll', function() {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(function() { pending = false; update(); });
    }, { passive: true });
    window.addEventListener('resize', layout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    layout();
  }

  function setupToc() {
    var links = toArray(document.querySelectorAll('.toc-nav .toc-link[href^="#"]'));
    if (!links.length) return;

    var byId = {};
    var headings = [];
    links.forEach(function(link) {
      var target = headingOf(link);
      if (!target) return;
      var id = target.id;
      if (!byId[id]) {
        byId[id] = [];
        headings.push(target);
      }
      byId[id].push(link);
    });
    if (!headings.length) return;
    headings.sort(function(a, b) {
      return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

    var scrollers = toArray(document.querySelectorAll('.toc-side, .toc-drawer-nav'));
    var currentId = null;

    function activate(id) {
      if (id === currentId) return;
      currentId = id;
      links.forEach(function(link) {
        link.classList.remove('active');
        link.removeAttribute('aria-current');
      });
      if (!id) return;
      byId[id].forEach(function(link) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'location');
        var item = link.parentNode;
        while (item && item.classList && !item.classList.contains('toc-nav')) {
          if (item.tagName === 'LI') {
            var own = item.querySelector(':scope > .toc-link');
            if (own) own.classList.add('active');
          }
          item = item.parentNode;
        }
      });
      scrollers.forEach(function(box) {
        if (box.scrollHeight <= box.clientHeight) return;
        var inBox = byId[id].filter(function(link) { return box.contains(link); })[0];
        if (inBox) centerIn(box, inBox);
      });
    }

    function update() {
      var offset = 96;
      var found = null;
      for (var i = 0; i < headings.length; i++) {
        if (headings[i].getBoundingClientRect().top - offset <= 0) found = headings[i];
        else break;
      }
      activate(found ? found.id : null);
    }

    onScroll(update);
  }

  function htmlToText(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    toArray(doc.querySelectorAll('td.gutter, script, style')).forEach(function(node) {
      node.parentNode.removeChild(node);
    });
    return (doc.body ? doc.body.textContent : '').replace(/\s+/g, ' ').trim();
  }

  function parseIndex(xmlText) {
    var xml = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (xml.getElementsByTagName('parsererror').length) throw new Error('bad index');
    return toArray(xml.getElementsByTagName('entry')).map(function(entry) {
      var field = function(name) {
        var node = entry.getElementsByTagName(name)[0];
        return node ? node.textContent : '';
      };
      var title = field('title').trim();
      var text = htmlToText(field('content'));
      return {
        title: title,
        url: field('url').trim(),
        text: text,
        titleLower: title.toLowerCase(),
        textLower: text.toLowerCase()
      };
    });
  }

  function countOf(haystack, needle) {
    var count = 0;
    var from = 0;
    var at;
    while ((at = haystack.indexOf(needle, from)) !== -1) {
      count++;
      if (count >= 20) break;
      from = at + needle.length;
    }
    return count;
  }

  function search(entries, query, limit) {
    var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    var results = [];
    entries.forEach(function(entry) {
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var inTitle = entry.titleLower.indexOf(terms[i]) !== -1;
        var inText = countOf(entry.textLower, terms[i]);
        if (!inTitle && !inText) return;
        score += (inTitle ? 20 : 0) + inText;
      }
      results.push({ entry: entry, score: score });
    });
    results.sort(function(a, b) { return b.score - a.score; });
    return results.slice(0, limit).map(function(result) { return result.entry; });
  }

  // Builds text and <mark> nodes instead of HTML so that indexed content is never parsed as markup.
  function highlighted(text, terms) {
    var fragment = document.createDocumentFragment();
    var lower = text.toLowerCase();
    var pos = 0;
    while (pos < text.length) {
      var next = -1;
      var length = 0;
      terms.forEach(function(term) {
        var at = lower.indexOf(term, pos);
        if (at !== -1 && (next === -1 || at < next || (at === next && term.length > length))) {
          next = at;
          length = term.length;
        }
      });
      if (next === -1) {
        fragment.appendChild(document.createTextNode(text.slice(pos)));
        break;
      }
      if (next > pos) fragment.appendChild(document.createTextNode(text.slice(pos, next)));
      var mark = document.createElement('mark');
      mark.textContent = text.slice(next, next + length);
      fragment.appendChild(mark);
      pos = next + length;
    }
    return fragment;
  }

  function snippet(entry, terms) {
    var first = -1;
    terms.forEach(function(term) {
      var at = entry.textLower.indexOf(term);
      if (at !== -1 && (first === -1 || at < first)) first = at;
    });
    if (first === -1) first = 0;
    var start = Math.max(0, first - 40);
    var end = Math.min(entry.text.length, start + 160);
    return (start > 0 ? '…' : '') + entry.text.slice(start, end) + (end < entry.text.length ? '…' : '');
  }

  function setupSearch() {
    var strings = config.search;
    var root = document.getElementById('search');
    if (!strings || !root) return;
    var input = root.querySelector('.search-input');
    var form = root.querySelector('.search-form');
    var status = root.querySelector('.search-status');
    var list = root.querySelector('.search-results');
    var entries = null;
    var loading = null;
    var lastFocus = null;
    var timer = null;

    function load() {
      if (!loading) {
        status.textContent = strings.loading;
        loading = fetch(strings.path, { credentials: 'same-origin' })
          .then(function(response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
          })
          .then(function(text) {
            entries = parseIndex(text);
            status.textContent = '';
          })
          .catch(function(err) {
            loading = null;
            status.textContent = strings.failed;
            throw err;
          });
      }
      return loading;
    }

    function render() {
      list.textContent = '';
      var query = input.value.trim();
      if (!entries) return;
      if (!query) {
        status.textContent = '';
        return;
      }
      var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      var results = search(entries, query, strings.limit || 30);
      status.textContent = results.length ? strings.hits.replace('%s', results.length) : strings.empty;
      results.forEach(function(entry) {
        var item = document.createElement('li');
        var link = document.createElement('a');
        link.href = entry.url;
        var title = document.createElement('span');
        title.className = 'search-result-title';
        title.appendChild(highlighted(entry.title, terms));
        var text = document.createElement('span');
        text.className = 'search-result-snippet';
        text.appendChild(highlighted(snippet(entry, terms), terms));
        link.appendChild(title);
        link.appendChild(text);
        item.appendChild(link);
        list.appendChild(item);
      });
    }

    function open() {
      if (!root.hidden) return;
      lastFocus = document.activeElement;
      root.hidden = false;
      document.documentElement.classList.add('search-open');
      input.focus();
      input.select();
      load().then(render, function() {});
    }

    function close() {
      if (root.hidden) return;
      root.hidden = true;
      document.documentElement.classList.remove('search-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    toArray(document.querySelectorAll('[data-search-open]')).forEach(function(button) {
      button.addEventListener('click', open);
    });
    toArray(root.querySelectorAll('[data-search-close]')).forEach(function(node) {
      node.addEventListener('click', close);
    });

    input.addEventListener('input', function() {
      clearTimeout(timer);
      timer = setTimeout(render, 120);
    });

    form.addEventListener('submit', function(event) {
      event.preventDefault();
      var first = list.querySelector('a');
      if (first) window.location.href = first.href;
    });

    root.addEventListener('keydown', function(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      var items = toArray(list.querySelectorAll('a'));
      if (!items.length) return;
      event.preventDefault();
      var index = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown') index = index < items.length - 1 ? index + 1 : index;
      else index = index > 0 ? index - 1 : -1;
      if (index === -1) input.focus(); else items[index].focus();
    });

    if (!strings.hotkey) return;
    document.addEventListener('keydown', function(event) {
      if (event.isComposing) return;
      var target = event.target;
      var typing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      var shortcut = (event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey);
      if (shortcut || (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey)) {
        event.preventDefault();
        if (root.hidden) open(); else input.focus();
      }
    });
  }

  // With code.wrap the stylesheet numbers lines with a counter; a block whose
  // gutter starts at another number (Hexo's first_line) gets its offset here.
  function setupWrappedCode() {
    if (!config.wrap) return;
    toArray(document.querySelectorAll('.prose figure.highlight td.gutter')).forEach(function(gutter) {
      var first = parseInt((gutter.querySelector('.line') || gutter).textContent, 10);
      var code = gutter.parentNode.querySelector('td.code pre');
      if (code && first > 1) code.style.setProperty('--line-start', String(first - 1));
    });
  }

  // A code block or table wider than the text scrolls sideways; while it does,
  // it takes focus so that keyboard users can scroll it with the arrow keys.
  function setupScrollRegions() {
    var regions = toArray(document.querySelectorAll('.prose figure.highlight, .prose pre, .prose table'))
      .filter(function(node) {
        if (node.tagName === 'TABLE') return !node.closest('figure.highlight');
        return node.tagName !== 'PRE' || (!node.closest('figure.highlight') && !node.querySelector('figure.highlight'));
      });
    if (!regions.length) return;
    var pending = false;
    var update = function() {
      pending = false;
      regions.forEach(function(node) {
        var scrolls = node.scrollWidth > node.clientWidth + 1;
        if (scrolls && !node.hasAttribute('tabindex')) {
          node.tabIndex = 0;
          node.setAttribute('data-scroll-region', '');
        } else if (!scrolls && node.hasAttribute('data-scroll-region')) {
          node.removeAttribute('tabindex');
          node.removeAttribute('data-scroll-region');
        }
      });
    };
    window.addEventListener('resize', function() {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(update);
    });
    window.addEventListener('load', update);
    update();
  }

  function onScroll(callback) {
    var pending = false;
    var run = function() {
      pending = false;
      callback();
    };
    window.addEventListener('scroll', function() {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(run);
    }, { passive: true });
    window.addEventListener('resize', callback);
    callback();
  }

  function setupBackToTop() {
    if (!config.top) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'back-to-top';
    button.setAttribute('aria-label', config.top.label);
    button.title = config.top.label;
    button.innerHTML = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false"><path d="M8 13V3.5M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    document.body.appendChild(button);
    button.addEventListener('click', function() {
      var smooth = !window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      var main = document.getElementById('main');
      if (main) {
        main.setAttribute('tabindex', '-1');
        main.focus({ preventScroll: true });
      }
    });
    onScroll(function() {
      button.classList.toggle('is-visible', window.scrollY > window.innerHeight);
    });
  }

  // Progress runs from the top of the post text to its end reaching the
  // bottom of the window.
  function setupProgress() {
    var body = document.querySelector('.post-body');
    if (!config.progress || !body) return;
    var bar = document.createElement('div');
    bar.className = 'reading-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    onScroll(function() {
      var rect = body.getBoundingClientRect();
      var total = rect.height - window.innerHeight;
      var done = total > 0 ? -rect.top / total : (rect.top < 0 ? 1 : 0);
      bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, done)) + ')';
    });
  }

  function setupZoom() {
    if (!config.zoom) return;
    var images = toArray(document.querySelectorAll('.prose img')).filter(function(img) {
      return !img.closest('a') && !img.classList.contains('no-zoom');
    });
    if (!images.length) return;
    var overlay = null;
    var lastFocus = null;

    function close() {
      if (!overlay) return;
      var node = overlay;
      overlay = null;
      document.documentElement.classList.remove('zoom-open');
      node.classList.remove('is-open');
      setTimeout(function() { node.parentNode && node.parentNode.removeChild(node); }, 200);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }

    function open(img) {
      lastFocus = document.activeElement;
      overlay = document.createElement('div');
      overlay.className = 'zoom';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', img.alt || config.zoom.close);
      overlay.tabIndex = -1;
      var large = document.createElement('img');
      large.src = img.currentSrc || img.src;
      large.alt = img.alt || '';
      overlay.appendChild(large);
      overlay.addEventListener('click', close);
      document.body.appendChild(overlay);
      document.documentElement.classList.add('zoom-open');
      overlay.focus({ preventScroll: true });
      window.requestAnimationFrame(function() {
        if (overlay) overlay.classList.add('is-open');
      });
    }

    images.forEach(function(img) {
      img.classList.add('zoomable');
      img.tabIndex = 0;
      img.addEventListener('click', function() { open(img); });
      img.addEventListener('keydown', function(event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open(img);
        }
      });
    });
    document.addEventListener('keydown', function(event) {
      if (overlay && (event.key === 'Escape' || event.key === 'Tab')) {
        event.preventDefault();
        if (event.key === 'Escape') close();
      }
    });
  }

  setupCopyButtons();
  setupWrappedCode();
  setupScrollRegions();
  setupTocDrawer();
  setupTocDock();
  setupToc();
  setupSearch();
  setupBackToTop();
  setupProgress();
  setupZoom();
})();

// Page of all tags: draws the server-rendered tag list as a graph, a sphere or
// a word cloud, and adds a card with each tag's posts to every style. The list
// stays in the page, hidden from view, for screen readers and keyboard users.
(function() {
  'use strict';

  var root = document.getElementById('sphene-tags');
  var dataNode = document.getElementById('sphene-tags-data');
  if (!root || !dataNode) return;

  var data = null;
  try {
    data = JSON.parse(dataNode.textContent);
  } catch (err) {
    data = null;
  }
  var style = root.getAttribute('data-style');
  var height = parseInt(getComputedStyle(root).getPropertyValue('--tags-height'), 10) || 640;
  // Below this container width the drawings switch to their narrow layout.
  var NARROW = 640;
  var MAX_TITLES = 10;
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function give(ok) {
    root.classList.remove('is-loading');
    if (ok) root.classList.add('is-drawn');
  }

  if (!data || !data.tags || !data.tags.length) {
    give(false);
    return;
  }

  var tags = data.tags;
  var maxCount = tags.reduce(function(max, tag) { return Math.max(max, tag.count); }, 1);

  function weight(tag) {
    return Math.sqrt(tag.count / maxCount);
  }

  function isMajor(tag) {
    return tag.count >= 2 && tag.count / maxCount > 0.6;
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // ---- Card with the posts of a tag ----

  var card = null;
  var cardTag = null;
  var lastPointer = 'mouse';

  function showCard(tag, x, y) {
    if (!card) {
      card = element('div', 'tags-card');
      card.setAttribute('aria-hidden', 'true');
      document.body.appendChild(card);
    }
    if (cardTag !== tag) {
      card.textContent = '';
      card.appendChild(element('p', 'tags-card-count', tag.label));
      card.appendChild(element('p', 'tags-card-name', tag.name));
      var titles = element('ul', 'tags-card-posts');
      tag.posts.slice(0, MAX_TITLES).forEach(function(i) {
        titles.appendChild(element('li', '', data.posts[i].title));
      });
      if (tag.posts.length > MAX_TITLES) titles.appendChild(element('li', 'tags-card-more', '…'));
      card.appendChild(titles);
      cardTag = tag;
    }
    card.classList.add('is-visible');
    moveCard(x, y);
  }

  function moveCard(x, y) {
    if (!card) return;
    var w = card.offsetWidth;
    var h = card.offsetHeight;
    var left = Math.max(8, Math.min(x + 16, window.innerWidth - w - 8));
    var top = y + 18;
    if (top + h > window.innerHeight - 8) top = Math.max(8, y - h - 14);
    card.style.left = left + 'px';
    card.style.top = top + 'px';
  }

  function hideCard() {
    if (card) card.classList.remove('is-visible');
    cardTag = null;
  }

  // Touch screens have no hover: the first tap on a tag shows its card and
  // the second follows the link.
  function previewFirst(tag, event, node) {
    if (lastPointer !== 'touch' || (cardTag === tag && card.classList.contains('is-visible'))) return false;
    event.preventDefault();
    var box = node.getBoundingClientRect();
    showCard(tag, box.left + box.width / 2 - 16, box.bottom - 10);
    return true;
  }

  document.addEventListener('pointerdown', function(event) {
    lastPointer = event.pointerType || 'mouse';
    if (lastPointer === 'touch' && cardTag && !root.contains(event.target)) {
      hideCard();
      if (current && current.reset) current.reset();
    }
  }, true);

  window.addEventListener('scroll', function() {
    if (lastPointer === 'touch') hideCard();
  }, { passive: true });

  function follow(tag) {
    window.location.href = tag.url;
  }

  // ---- Graph: d3-force layout of tags linked by shared posts ----

  function drawGraph(view) {
    var d3 = window.d3;
    if (!d3 || !d3.forceSimulation) return null;
    var width = view.clientWidth;
    // A narrow container gets a taller canvas, drawn smaller, so that the
    // labels keep their spacing instead of piling up.
    var narrow = width < NARROW;
    var W = narrow ? 460 : width;
    var H = narrow ? Math.round(Math.max(height, 640) * 1.35) : height;
    var font = narrow ? 16 : 13;
    var radius = function(d) { return (narrow ? 6 : 5) + weight(d.tag) * (narrow ? 18 : 16); };

    var nodes = tags.map(function(tag, i) { return { tag: tag, index: i }; });
    var links = data.links.map(function(link) { return { source: link[0], target: link[1], weight: link[2] }; });
    var neighbours = nodes.map(function() { return {}; });
    links.forEach(function(link) {
      neighbours[link.source][link.target] = true;
      neighbours[link.target][link.source] = true;
    });

    var svg = d3.select(view).append('svg')
      .attr('class', 'tags-graph')
      .attr('viewBox', '0 0 ' + W + ' ' + H)
      .attr('aria-hidden', 'true')
      .style('--graph-font', font + 'px');
    var lines = svg.append('g').attr('class', 'tags-graph-links').selectAll('line').data(links).join('line')
      .attr('stroke-width', function(d) { return Math.min(3, 0.8 + 0.6 * d.weight); });
    var groups = svg.append('g').selectAll('a').data(nodes).join('a')
      .attr('class', function(d) { return 'tags-graph-node' + (isMajor(d.tag) ? ' is-major' : ''); })
      .attr('href', function(d) { return d.tag.url; })
      .attr('tabindex', '-1');
    groups.append('circle').attr('r', radius);
    groups.append('text').text(function(d) { return d.tag.name; })
      .attr('x', function(d) { return radius(d) + 4; })
      .attr('y', font * 0.33);
    groups.each(function(d) { d.label = this.lastChild.getComputedTextLength() || d.tag.name.length * font; });

    function clamp(d) {
      var r = radius(d);
      d.x = Math.max(r + 2, Math.min(W - r - d.label - 8, d.x));
      d.y = Math.max(r + 2, Math.min(H - r - 2, d.y));
    }

    // forceCollide keeps circles apart; this keeps each circle and the label
    // to its right clear of the others, pushing along the shallower overlap.
    // With move set it shifts the nodes themselves instead of their velocity.
    function overlaps(k, move) {
      var gap = narrow ? 5 : 4;
      for (var a = 0; a < nodes.length; a++) {
        var p = nodes[a];
        var pr = radius(p);
        var ph = Math.max(pr, font * 0.7);
        for (var b = a + 1; b < nodes.length; b++) {
          var q = nodes[b];
          var qr = radius(q);
          var qh = Math.max(qr, font * 0.7);
          var ox = Math.min(p.x + pr + 4 + p.label, q.x + qr + 4 + q.label) - Math.max(p.x - pr, q.x - qr) + gap;
          var oy = Math.min(p.y + ph, q.y + qh) - Math.max(p.y - ph, q.y - qh) + gap;
          if (ox <= 0 || oy <= 0) continue;
          var axis = ox < oy ? 'x' : 'y';
          var push = (axis === 'x' ? ox : oy) * k * (p[axis] < q[axis] ? -1 : 1);
          var key = move ? axis : 'v' + axis;
          if (p.fx === undefined || p.fx === null || move) p[key] += push;
          if (q.fx === undefined || q.fx === null || move) q[key] -= push;
        }
      }
    }

    function labelCollide() {
      var force = function(alpha) { overlaps(alpha * 0.5, false); };
      force.initialize = function() {};
      return force;
    }

    var simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).distance(narrow ? 64 : 58).strength(0.5))
      .force('charge', d3.forceManyBody().strength(narrow ? -170 : -150))
      // Pull every cluster towards the middle: tags that share no post with
      // the rest would otherwise drift to the edges.
      .force('x', d3.forceX(W / 2).strength(narrow ? 0.12 : 0.07))
      .force('y', d3.forceY(H / 2).strength(narrow ? 0.05 : 0.1))
      .force('center', d3.forceCenter(W / 2, H / 2))
      .force('collide', d3.forceCollide(function(d) { return radius(d) + (narrow ? 22 : 26); }))
      .force('labels', labelCollide())
      .stop();
    // Settle the layout before the first paint, so nothing flies in, then
    // clear the overlaps the cooled-down forces left behind.
    for (var i = 0; i < 400; i++) {
      simulation.tick();
      nodes.forEach(clamp);
    }
    for (i = 0; i < 80; i++) {
      overlaps(0.25, true);
      nodes.forEach(clamp);
    }

    function draw() {
      lines.attr('x1', function(d) { return d.source.x; }).attr('y1', function(d) { return d.source.y; })
        .attr('x2', function(d) { return d.target.x; }).attr('y2', function(d) { return d.target.y; });
      groups.attr('transform', function(d) { return 'translate(' + d.x + ',' + d.y + ')'; });
    }
    draw();
    simulation.on('tick', function() {
      nodes.forEach(clamp);
      draw();
    });

    function focus(d) {
      groups.classed('is-dim', function(o) { return o !== d && !neighbours[d.index][o.index]; })
        .classed('is-focus', function(o) { return o === d; });
      lines.classed('is-dim', function(l) { return l.source !== d && l.target !== d; })
        .classed('is-focus', function(l) { return l.source === d || l.target === d; });
    }

    function reset() {
      groups.classed('is-dim', false).classed('is-focus', false);
      lines.classed('is-dim', false).classed('is-focus', false);
      hideCard();
    }

    svg.on('click', function(event) {
      if (event.target === this) reset();
    });
    // d3-drag starts a gesture on every press, a plain tap included; the
    // layout only wakes up once the pointer actually moves.
    var dragging = false;
    groups
      .on('mouseenter', function(event, d) {
        if (dragging || lastPointer === 'touch') return;
        focus(d);
        showCard(d.tag, event.clientX, event.clientY);
      })
      .on('mousemove', function(event) {
        if (!dragging && lastPointer !== 'touch') moveCard(event.clientX, event.clientY);
      })
      .on('mouseleave', function() {
        if (!dragging && lastPointer !== 'touch') reset();
      })
      .on('click', function(event, d) {
        if (previewFirst(d.tag, event, this)) focus(d);
      })
      .call(d3.drag()
        .on('drag', function(event, d) {
          if (!dragging) {
            dragging = true;
            reset();
            simulation.alphaTarget(0.3).restart();
          }
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', function(event, d) {
          if (!dragging) return;
          dragging = false;
          simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }));

    return {
      reset: reset,
      destroy: function() {
        simulation.stop();
        svg.remove();
      }
    };
  }

  // ---- Sphere: tags spread over a rotating ball, no library ----

  function drawSphere(view) {
    var width = view.clientWidth;
    var narrow = width < NARROW;
    // The ball is drawn R wide and R * stretch tall: a narrow screen gets a
    // taller shape so that its labels do not pile on one another.
    var R = Math.round(narrow ? width * 0.36 : Math.min(width * 0.36, height * 0.42));
    var stretch = narrow ? 1.6 : 1;
    var stageHeight = narrow ? Math.round(2 * R * stretch + 70) : height;
    var scale = narrow ? 0.64 : Math.max(0.72, Math.min(1, R / 290));
    var stage = element('div', 'tags-sphere-stage');
    stage.style.height = stageHeight + 'px';
    stage.style.perspective = Math.round(3.1 * R) + 'px';
    stage.setAttribute('aria-hidden', 'true');
    var n = tags.length;
    // Unit vectors spread evenly over the sphere along a golden-angle spiral.
    var items = tags.map(function(tag, i) {
      var phi = Math.acos(-1 + (2 * i + 1) / n);
      var theta = Math.sqrt(n * Math.PI) * phi;
      var link = element('a', 'tags-sphere-tag' + (tag.count >= 2 && weight(tag) > 0.6 ? ' is-major' : ''), tag.name);
      link.href = tag.url;
      link.tabIndex = -1;
      link.style.fontSize = ((14 + weight(tag) * 16) * scale).toFixed(1) + 'px';
      stage.appendChild(link);
      var item = { tag: tag, node: link, x: Math.cos(theta) * Math.sin(phi), y: Math.sin(theta) * Math.sin(phi), z: Math.cos(phi) };
      link.addEventListener('mouseenter', function(event) {
        if (lastPointer === 'touch') return;
        paused = true;
        showCard(tag, event.clientX, event.clientY);
      });
      link.addEventListener('mousemove', function(event) {
        if (lastPointer !== 'touch') moveCard(event.clientX, event.clientY);
      });
      link.addEventListener('mouseleave', function() {
        if (lastPointer === 'touch') return;
        paused = false;
        hideCard();
      });
      link.addEventListener('click', function(event) {
        if (previewFirst(tag, event, link)) paused = true;
      });
      return item;
    });
    view.appendChild(stage);

    // Radians per 60th of a second around the x and y axes.
    var idleX = reducedMotion ? 0 : 0.004;
    var idleY = reducedMotion ? 0 : 0.006;
    var vx = idleX;
    var vy = idleY;
    var paused = false;
    var visible = true;
    var frame = 0;
    var last = 0;
    var touchX = null;

    stage.addEventListener('pointermove', function(event) {
      if (event.pointerType === 'touch') {
        if (touchX === null) return;
        vy = Math.max(-0.05, Math.min(0.05, (event.clientX - touchX) * 0.0015));
        vx = 0;
        touchX = event.clientX;
        return;
      }
      var box = stage.getBoundingClientRect();
      vy = ((event.clientX - box.left) / box.width - 0.5) * 0.03;
      vx = -((event.clientY - box.top) / box.height - 0.5) * 0.03;
    });
    stage.addEventListener('pointerdown', function(event) {
      if (event.pointerType === 'touch') touchX = event.clientX;
    });
    var release = function(event) {
      if (event.pointerType === 'touch') {
        touchX = null;
        return;
      }
      vx = idleX;
      vy = idleY;
    };
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('pointerleave', release);

    function place() {
      items.forEach(function(item) {
        var depth = (item.z + 2) / 3;
        item.node.style.transform = 'translate(-50%, -50%) translate3d(' + (item.x * R).toFixed(1) + 'px, ' + (item.y * R * stretch).toFixed(1) + 'px, ' + (item.z * R).toFixed(1) + 'px)';
        item.node.style.opacity = (0.25 + 0.75 * depth).toFixed(3);
        item.node.style.zIndex = Math.round(depth * 100);
      });
    }

    function rotate(ax, ay) {
      var cx = Math.cos(ax);
      var sx = Math.sin(ax);
      var cy = Math.cos(ay);
      var sy = Math.sin(ay);
      items.forEach(function(item) {
        var y = item.y * cx - item.z * sx;
        var z = item.y * sx + item.z * cx;
        var x = item.x * cy + z * sy;
        item.z = -item.x * sy + z * cy;
        item.x = x;
        item.y = y;
      });
    }

    function step(time) {
      frame = 0;
      var dt = last ? Math.min(4, (time - last) / (1000 / 60)) : 1;
      last = time;
      if (!paused && (vx || vy)) {
        rotate(vx * dt, vy * dt);
        place();
      }
      if (touchX === null && lastPointer === 'touch' && !reducedMotion) {
        vx += (idleX - vx) * 0.02 * dt;
        vy += (idleY - vy) * 0.02 * dt;
      }
      schedule();
    }

    function schedule() {
      if (!frame && visible) frame = requestAnimationFrame(step);
    }

    place();
    schedule();
    var observer = null;
    if (window.IntersectionObserver) {
      observer = new IntersectionObserver(function(entries) {
        visible = entries[0].isIntersecting;
        last = 0;
        schedule();
      });
      observer.observe(stage);
    }

    return {
      reset: function() {
        paused = false;
        hideCard();
      },
      destroy: function() {
        if (frame) cancelAnimationFrame(frame);
        frame = -1;
        visible = false;
        if (observer) observer.disconnect();
        stage.remove();
      }
    };
  }

  // ---- Word cloud: wordcloud2.js lays the names out as spans ----

  function drawWordcloud(view) {
    var WordCloud = window.WordCloud;
    if (!WordCloud || !WordCloud.isSupported) return null;
    var width = view.clientWidth;
    var narrow = width < NARROW;
    var scale = Math.max(0.42, Math.min(1, width / 1000));
    var box = element('div', 'tags-wordcloud-box');
    box.style.height = (narrow ? Math.round(Math.min(height, width * 1.15)) : height) + 'px';
    box.setAttribute('aria-hidden', 'true');
    view.appendChild(box);
    var byName = {};
    var list = tags.map(function(tag, i) {
      byName[tag.name] = tag;
      // The weight is the font size itself: wordcloud2 shrinks a weight that
      // does not fit by a quarter and tries again, which ends only when the
      // size reaches minSize.
      return { word: tag.name, weight: (18 + weight(tag) * 46) * scale, attributes: { 'data-tag': String(i) } };
    }).sort(function(a, b) { return b.weight - a.weight; });
    WordCloud(box, {
      list: list,
      fontFamily: getComputedStyle(view).fontFamily,
      weightFactor: 1,
      minSize: 4,
      gridSize: Math.max(5, Math.round(10 * scale)),
      color: '',
      classes: function(word) {
        var tag = byName[word];
        if (isMajor(tag)) return 'is-major';
        return tags.indexOf(tag) % 3 === 1 ? 'is-muted' : '';
      },
      rotateRatio: 0.25,
      rotationSteps: 2,
      backgroundColor: 'transparent',
      shuffle: false,
      drawOutOfBound: false,
      shrinkToFit: true
    });

    function tagOf(event) {
      var node = event.target.closest && event.target.closest('[data-tag]');
      return node && box.contains(node) ? { tag: tags[Number(node.getAttribute('data-tag'))], node: node } : null;
    }
    box.addEventListener('mouseover', function(event) {
      var hit = tagOf(event);
      if (hit && lastPointer !== 'touch') showCard(hit.tag, event.clientX, event.clientY);
    });
    box.addEventListener('mousemove', function(event) {
      if (lastPointer !== 'touch') moveCard(event.clientX, event.clientY);
    });
    box.addEventListener('mouseout', function(event) {
      var hit = tagOf(event);
      if (hit && lastPointer !== 'touch' && !(event.relatedTarget && hit.node.contains(event.relatedTarget))) hideCard();
    });
    box.addEventListener('click', function(event) {
      var hit = tagOf(event);
      if (hit && !previewFirst(hit.tag, event, hit.node)) follow(hit.tag);
    });

    return {
      reset: hideCard,
      destroy: function() {
        if (WordCloud.stop) WordCloud.stop();
        box.remove();
      }
    };
  }

  // ---- Index: the server renders it; only the card is added ----

  function enhanceIndex() {
    root.addEventListener('mouseover', function(event) {
      var summary = event.target.closest && event.target.closest('summary[data-tag]');
      if (summary && lastPointer !== 'touch') showCard(tags[Number(summary.getAttribute('data-tag'))], event.clientX, event.clientY);
    });
    root.addEventListener('mousemove', function(event) {
      if (lastPointer !== 'touch' && cardTag) moveCard(event.clientX, event.clientY);
    });
    root.addEventListener('mouseout', function(event) {
      var summary = event.target.closest && event.target.closest('summary[data-tag]');
      if (summary && !(event.relatedTarget && summary.contains(event.relatedTarget))) hideCard();
    });
  }

  // ---- Start ----

  if (style === 'index') {
    enhanceIndex();
    return;
  }

  var DRAW = { graph: drawGraph, sphere: drawSphere, wordcloud: drawWordcloud };
  var LIBRARY = { graph: 'd3', wordcloud: 'WordCloud' };
  var view = null;
  var current = null;
  var drawnWidth = 0;

  function render() {
    if (!view) {
      view = element('div', 'tags-drawing tags-drawing-' + style);
      root.insertBefore(view, root.firstChild);
    }
    if (current) current.destroy();
    hideCard();
    drawnWidth = view.clientWidth;
    current = DRAW[style](view);
    if (!current) {
      view.remove();
      view = null;
    }
    return !!current;
  }

  // The word cloud measures every name once, so the glyphs it draws with must
  // be loaded first: web fonts split into unicode-range files only fetch the
  // ones a page has used. Files that still arrive later lay it out again.
  function whenGlyphsLoad(callback) {
    var fonts = document.fonts;
    var called = false;
    var go = function() {
      if (!called) {
        called = true;
        callback();
      }
    };
    if (!fonts || !fonts.load) return go();
    var text = tags.map(function(tag) { return tag.name; }).join('');
    var load = function() {
      fonts.load('16px ' + getComputedStyle(root).fontFamily, text)
        .then(function() { return fonts.ready; })
        .then(go, go);
    };
    if (document.readyState === 'complete') load();
    else window.addEventListener('load', load);
    setTimeout(go, 2000);
  }

  // Only a regular-weight file of one of the cloud's families that covers a
  // character of some tag name changes the layout; the card's titles, for
  // one, pull in files of their own.
  function drawsNames(face) {
    var families = getComputedStyle(root).fontFamily.toLowerCase();
    var family = String(face.family).replace(/^["']|["']$/g, '').toLowerCase();
    if (families.indexOf(family) < 0 || !/normal|400|\d+ \d+/.test(String(face.weight))) return false;
    var ranges = String(face.unicodeRange || 'U+0-10FFFF').split(',').map(function(range) {
      var ends = range.trim().replace(/^U\+/i, '').split('-');
      var low = parseInt(ends[0].replace(/\?/g, '0'), 16);
      var high = parseInt((ends[1] || ends[0]).replace(/\?/g, 'F'), 16);
      return [low, high];
    });
    return tags.some(function(tag) {
      return Array.from(tag.name).some(function(ch) {
        var code = ch.codePointAt(0);
        return ranges.some(function(r) { return code >= r[0] && code <= r[1]; });
      });
    });
  }

  function relayoutOnLateFonts() {
    var fonts = document.fonts;
    if (!fonts || !fonts.addEventListener) return;
    var left = 2;
    var timer = 0;
    var later = function(event) {
      if (!(event.fontfaces || []).some(drawsNames)) return;
      clearTimeout(timer);
      timer = setTimeout(function() {
        if (current && !cardTag) render();
        if (--left <= 0) fonts.removeEventListener('loadingdone', later);
      }, 150);
    };
    fonts.addEventListener('loadingdone', later);
  }

  function start() {
    var draw = function() {
      give(render());
      var timer = 0;
      window.addEventListener('resize', function() {
        clearTimeout(timer);
        timer = setTimeout(function() {
          if (view && Math.abs(view.clientWidth - drawnWidth) > 1) render();
        }, 200);
      });
      if (style === 'wordcloud') relayoutOnLateFonts();
    };
    if (style === 'wordcloud') whenGlyphsLoad(draw);
    else draw();
  }

  var url = root.getAttribute('data-library');
  if (!DRAW[style] || (LIBRARY[style] && !url)) {
    give(false);
  } else if (!LIBRARY[style] || window[LIBRARY[style]]) {
    start();
  } else {
    var script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = start;
    script.onerror = function() { give(false); };
    document.head.appendChild(script);
  }
})();

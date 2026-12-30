(function () {
  var VISIBLE = 10;
  var CENTER = 5;
  var STEP = 180 / (VISIBLE - 1);
  var AUTO_SPEED = 0.06;

  var wheel = document.getElementById('wheel');
  var infoEl = document.getElementById('wheelInfo');
  var resultPillEl = document.getElementById('resultPill');
  var prevBtn = document.getElementById('prevBtn');
  var nextBtn = document.getElementById('nextBtn');
  var searchInput = document.getElementById('instrumentSearch');
  var lightbox = document.getElementById('lightbox');
  var lightboxImg = document.getElementById('lightboxImg');
  var centerLabelEl = document.getElementById('centerLabel');
  var centerLabelTextEl = document.getElementById('centerLabelText');
  var totalCountEl = document.getElementById('totalCount');

  var allCards = [];
  var N = 0;

  var cardEls = [];
  var items = [];
  var frontIndex = 0;

  var hoverPaused = false;
  var searchMode = false;
  var lightboxOpen = false;

  var matchedSet = new Set();
  var searchResults = [];
  var searchPos = 0;

  var leaveTimer = null;
  var imgCache = {};

  var animState = null;
  var trackEl = null;

  // =====================
  // CSV 解析 + 编码自动识别
  // =====================

  function decodeBuffer(buf) {
    var utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    var utf8Bad = (utf8.match(/\ufffd/g) || []).length;
    if (utf8Bad === 0) return utf8;

    try {
      var gbk = new TextDecoder('gbk', { fatal: false }).decode(buf);
      var gbkBad = (gbk.match(/\ufffd/g) || []).length;
      if (gbkBad < utf8Bad) return gbk;
    } catch (e) {}

    return utf8;
  }

  function parseCSV(text) {
    var lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (l) {
      return l.trim() !== '';
    });

    var rows = [];
    for (var i = 1; i < lines.length; i++) {
      var line = lines[i];
      var cols = [];
      var cur = '';
      var inQuote = false;

      for (var j = 0; j < line.length; j++) {
        var ch = line[j];
        if (ch === '"') {
          if (inQuote && line[j + 1] === '"') {
            cur += '"';
            j++;
          } else {
            inQuote = !inQuote;
          }
        } else if (ch === ',' && !inQuote) {
          cols.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur);

      if (cols.length >= 3) {
        var id = parseInt(cols[0], 10);
        if (!isNaN(id)) {
          rows.push({
            index: id - 1,
            file: cols[1].trim(),
            text: cols[2].trim()
          });
        }
      }
    }
    return rows;
  }

  // =====================
  // 图片预加载
  // =====================

  function preloadImage(index) {
    if (index < 0 || index >= allCards.length) return;
    var file = allCards[index].file;
    if (imgCache[file]) return;
    imgCache[file] = 'loading';
    var img = new Image();
    img.onload = function () { imgCache[file] = 'loaded'; };
    img.onerror = function () { imgCache[file] = 'error'; };
    img.src = 'img/' + file;
  }

  function preloadRange(start, count) {
    for (var i = 0; i < count; i++) {
      preloadImage(((start + i) % N + N) % N);
    }
  }

  // =====================
  // 卡片 DOM 创建
  // =====================

  function createCardEls() {
    for (var i = 0; i < VISIBLE; i++) {
      (function (idx) {
        var el = document.createElement('div');
        el.className = 'wheel-card';
        el.innerHTML = '<div class="card-lift"><div class="card-inner"><img alt=""></div></div>';
        wheel.appendChild(el);
        cardEls.push(el);

        el.addEventListener('mouseenter', function () {
          if (lightboxOpen) return;
          clearTimeout(leaveTimer);
          hoverPaused = true;
          cardEls.forEach(function (c) {
            c.classList.remove('hovered');
          });
          var idx2 = parseInt(el.dataset.index, 10);
          if (searchMode && !matchedSet.has(idx2)) return;
          el.classList.add('hovered');
        });

        el.addEventListener('mouseleave', function () {
          if (lightboxOpen) return;
          el.classList.remove('hovered');
          clearTimeout(leaveTimer);
          leaveTimer = setTimeout(function () {
            hoverPaused = false;
          }, 60);
        });

        el.addEventListener('click', function () {
          var dataIndex = parseInt(el.dataset.index, 10);
          if (!isNaN(dataIndex)) openLightbox(dataIndex);
        });
      })(i);
    }
  }

  // =====================
  // 转盘基础
  // =====================

  function initItems() {
    frontIndex = 0;
    items = [];
    for (var i = 0; i < VISIBLE; i++) {
      items.push({
        dataIndex: i % N,
        angle: i * STEP
      });
    }
  }

  function recycleForward() {
    while (items.length && items[items.length - 1].angle > 180 + STEP / 2) {
      items.pop();
      frontIndex = (frontIndex - 1 + N) % N;
      var minAngle = items.length ? items[0].angle : 0;
      items.unshift({
        dataIndex: frontIndex,
        angle: minAngle - STEP
      });
      preloadImage((frontIndex + VISIBLE) % N);
      preloadImage((frontIndex + VISIBLE + 1) % N);
    }
  }

  function centerOnIndex(target) {
    if (animState) {
      applyRotation(animState.totalDelta - animState.applied);
      animState = null;
    }
    frontIndex = (target - CENTER + N) % N;
    items = [];
    for (var i = 0; i < VISIBLE; i++) {
      items.push({
        dataIndex: (frontIndex + i) % N,
        angle: i * STEP
      });
    }
    updateCards();
    preloadRange(frontIndex, VISIBLE + 3);
  }

  // =====================
  // 平滑旋转
  // =====================

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function findTargetDelta(target) {
    var pos = -1;
    for (var i = 0; i < items.length; i++) {
      if (items[i].dataIndex === target) {
        pos = i;
        break;
      }
    }

    if (pos >= 0) {
      return (CENTER - pos) * STEP;
    }

    var vp = (target - frontIndex + N) % N;
    var deltaPos = (CENTER - vp) * STEP;
    var deltaNeg = (CENTER - (vp - N)) * STEP;
    return Math.abs(deltaPos) < Math.abs(deltaNeg) ? deltaPos : deltaNeg;
  }

  function applyRotation(delta) {
    if (Math.abs(delta) < 0.0001) return;

    for (var i = 0; i < items.length; i++) {
      items[i].angle += delta;
    }

    if (delta > 0) {
      while (items.length && items[items.length - 1].angle > 180 + STEP / 2) {
        items.pop();
        frontIndex = (frontIndex - 1 + N) % N;
        var minAngle = items.length ? items[0].angle : 0;
        items.unshift({
          dataIndex: frontIndex,
          angle: minAngle - STEP
        });
      }
    } else {
      while (items.length && items[0].angle < -STEP / 2) {
        items.shift();
        frontIndex = (frontIndex + 1) % N;
        var maxAngle = items.length ? items[items.length - 1].angle : 180;
        items.push({
          dataIndex: (frontIndex + items.length) % N,
          angle: maxAngle + STEP
        });
      }
    }
  }

  function startRotation(target) {
    if (animState) {
      applyRotation(animState.totalDelta - animState.applied);
      animState = null;
    }

    var delta = findTargetDelta(target);
    if (Math.abs(delta) < 0.5) return;

    preloadImage(target);
    for (var i = -2; i <= 2; i++) {
      var idx = searchPos + i;
      if (idx >= 0 && idx < searchResults.length) {
        preloadImage(searchResults[idx]);
      }
    }

    var duration = Math.min(1500, Math.max(500, Math.abs(delta) * 5));

    animState = {
      startTime: performance.now(),
      duration: duration,
      totalDelta: delta,
      applied: 0
    };
  }

  // =====================
  // 渲染位置
  // =====================

  function updateCards() {
    if (!N) return;

    var w = window.innerWidth;
    var h = window.innerHeight;
    var cx = w / 2;
    var cy = h * 1.4;
    var R = Math.min(w * 1, h * 0.9);

    // 轨道弧线
    if (trackEl) {
      var trackR = R + 16;
      var trackSize = trackR * 2;
      trackEl.style.left = cx + 'px';
      trackEl.style.top = cy + 'px';
      trackEl.style.width = trackSize + 'px';
      trackEl.style.height = trackSize + 'px';
    }

    var centerDataIndex = -1;
    var centerMinDiff = Infinity;
    var centerElRef = null;

    for (var i = 0; i < cardEls.length; i++) {
      var el = cardEls[i];
      var item = items[i];
      if (!item) {
        el.style.display = 'none';
        continue;
      }

      var a = item.angle;
      if (a < -STEP / 2 || a > 180 + STEP / 2) {
        el.style.display = 'none';
        continue;
      }

      el.style.display = 'block';

      var rad = a * Math.PI / 180;
      var x = cx + R * Math.cos(rad);
      var y = cy - R * Math.sin(rad);

      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.setProperty('--rot', (90 - a) + 'deg');

      // 记录最靠近中心的卡片
      var diff = Math.abs(a - 90);
      if (diff < centerMinDiff) {
        centerMinDiff = diff;
        centerDataIndex = item.dataIndex;
        centerElRef = el;
      }

      var dataIndex = item.dataIndex;
      if (el.dataset.index !== String(dataIndex)) {
        el.dataset.index = dataIndex;
        var img = el.querySelector('img');
        var card = allCards[dataIndex];
        if (card) {
          img.src = 'img/' + card.file;
          img.alt = card.text;
        } else {
          img.removeAttribute('src');
          img.alt = '';
        }
      }

      // 景深模糊（非高亮 + 离中心较远时）
      var depth = diff / 90;
      var isHighlighted = matchedSet.has(dataIndex) || el.classList.contains('hovered');
      if (!isHighlighted && depth > 0.6) {
        el.style.filter = 'blur(' + ((depth - 0.6) * 1.5).toFixed(2) + 'px)';
      } else {
        el.style.filter = '';
      }

      el.classList.toggle('matched', matchedSet.has(dataIndex));
    }

    // 居中标签
    if (centerLabelEl && centerLabelTextEl) {
      if (centerDataIndex >= 0 && centerMinDiff < STEP / 2 && !searchMode && centerElRef) {
        var cCard = allCards[centerDataIndex];
        if (cCard) {
          centerLabelTextEl.textContent =
            (centerDataIndex + 1) + '　' +
            cCard.text.split(' ').slice(0, 2).join(' · ');
          var rect = centerElRef.getBoundingClientRect();
          centerLabelEl.style.top = (rect.bottom + 26) + 'px';
          centerLabelEl.classList.add('visible');
        }
      } else {
        centerLabelEl.classList.remove('visible');
      }
    }
  }

  // =====================
  // 动画循环
  // =====================

  var lastTime = performance.now();

  function tick(now) {
    var dt = Math.min(50, now - lastTime);
    lastTime = now;

    if (animState) {
      var t = (now - animState.startTime) / animState.duration;
      if (t >= 1) {
        applyRotation(animState.totalDelta - animState.applied);
        animState = null;
      } else {
        var eased = easeInOutCubic(t);
        var currentTotal = animState.totalDelta * eased;
        var step = currentTotal - animState.applied;
        animState.applied = currentTotal;
        applyRotation(step);
      }
      updateCards();
      requestAnimationFrame(tick);
      return;
    }

    if (!hoverPaused && !searchMode && !lightboxOpen && N) {
      var move = AUTO_SPEED * (dt / 16.67);
      for (var i = 0; i < items.length; i++) {
        items[i].angle += move;
      }
      recycleForward();
    }

    updateCards();
    requestAnimationFrame(tick);
  }

  // =====================
  // 弹窗
  // =====================

  function openLightbox(index) {
    var card = allCards[index];
    if (!card) return;
    lightboxImg.src = 'img/' + card.file;
    lightboxImg.alt = card.text;
    lightbox.classList.add('open');
    lightboxOpen = true;
  }

  function closeLightbox() {
    lightbox.classList.remove('open');
    lightboxOpen = false;
  }

  lightbox.addEventListener('click', function (e) {
    if (e.target === lightbox) closeLightbox();
  });

  lightboxImg.addEventListener('click', function (e) {
    e.stopPropagation();
  });

  // =====================
  // 检索
  // =====================

  function updateInfo() {
    if (!searchMode) {
      resultPillEl.classList.remove('visible', 'no-result');
      return;
    }

    if (searchResults.length === 0) {
      resultPillEl.classList.add('visible', 'no-result');
      infoEl.textContent = '未检索到相关结果，换一个关键词试试';
      return;
    }

    resultPillEl.classList.add('visible');
    resultPillEl.classList.remove('no-result');
    infoEl.textContent = '共检索到 ' + searchResults.length + ' 个结果，当前显示第 ' + (searchPos + 1) + ' 个';
  }

  function runSearch(raw) {
    var q = String(raw || '').trim().toLowerCase();

    if (!q) {
      if (animState) {
        applyRotation(animState.totalDelta - animState.applied);
        animState = null;
      }
      searchMode = false;
      matchedSet = new Set();
      searchResults = [];
      searchPos = 0;
      updateInfo();
      updateCards();
      return;
    }

    var results = [];
    for (var i = 0; i < allCards.length; i++) {
      var card = allCards[i];
      var hay = (card.text + ' ' + card.file).toLowerCase();
      if (hay.indexOf(q) !== -1) {
        results.push(i);
      }
    }

    searchResults = results;
    searchPos = 0;
    searchMode = true;
    matchedSet = new Set(results);

    if (results.length > 0) {
      centerOnIndex(results[0]);
    }

    updateInfo();
    updateCards();
  }

  prevBtn.addEventListener('click', function () {
    if (!searchResults.length) return;
    searchPos = (searchPos - 1 + searchResults.length) % searchResults.length;
    startRotation(searchResults[searchPos]);
    updateInfo();
  });

  nextBtn.addEventListener('click', function () {
    if (!searchResults.length) return;
    searchPos = (searchPos + 1) % searchResults.length;
    startRotation(searchResults[searchPos]);
    updateInfo();
  });

  // =====================
  // 清除按钮
  // =====================

  var searchBox = searchInput.closest('.search-box');
  var clearBtn = searchBox ? searchBox.querySelector('.clear-btn') : null;

  function updateClearBtn() {
    if (!searchBox) return;
    searchBox.classList.toggle('has-value', searchInput.value.length > 0);
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      searchInput.value = '';
      searchInput.focus();
      updateClearBtn();
      runSearch('');
    });
  }

  var searchTimer = null;
  searchInput.addEventListener('input', function () {
    updateClearBtn();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      runSearch(searchInput.value);
    }, 200);
  });

  updateClearBtn();

  // =====================
  // 窗口大小变化
  // =====================

  window.addEventListener('resize', function () {
    updateCards();
  });

  // =====================
  // 加载 CSV 并启动
  // =====================

  fetch('card.csv')
    .then(function (res) {
      if (!res.ok) throw new Error('card.csv load failed');
      return res.arrayBuffer();
    })
    .then(function (buf) {
      var text = decodeBuffer(buf);
      allCards = parseCSV(text);
      N = allCards.length;

      if (!N) {
        resultPillEl.classList.add('visible');
        infoEl.textContent = '未读取到乐器图片数据';
        return;
      }

      if (totalCountEl) totalCountEl.textContent = N;

      // 创建轨道元素
      trackEl = document.createElement('div');
      trackEl.className = 'wheel-track';
      wheel.appendChild(trackEl);

      createCardEls();
      initItems();
      preloadRange(0, VISIBLE + 5);
      updateCards();
      requestAnimationFrame(tick);
    })
    .catch(function (err) {
      console.error(err);
      resultPillEl.classList.add('visible');
      infoEl.textContent = 'card.csv 加载失败，请确认文件位于站点根目录';
    });
})();
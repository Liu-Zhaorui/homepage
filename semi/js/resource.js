(function () {
  var DATA = null;
  var currentSheet = 'village';
  var keyword = '';

  var labels = {
    village: '村级及具体点位',
    township: '乡镇级',
    county: '县区级',
    city: '市级及州市'
  };

  var tbody = document.getElementById('resourceTbody');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('#resourceTabs .tab'));
  var searchInput = document.getElementById('resourceSearch');

  var searchBox = searchInput.closest('.search-box');
  var clearBtn = searchBox ? searchBox.querySelector('.clear-btn') : null;

  function updateClearBtn() {
    if (!searchBox) return;
    searchBox.classList.toggle('has-value', searchInput.value.length > 0);
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function filterSheet(sheet, kw) {
    var list = DATA[sheet] || [];
    var q = String(kw || '').trim().toLowerCase();
    if (!q) return list;

    return list.filter(function (row) {
      var hay = [
        row.region,
        row.type,
        row.ethnicity,
        row.instrument,
        row.performer,
        row.date
      ].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function renderTable(rows) {
    if (!rows || !rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty">暂无数据</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      html += '<tr>' +
        '<td>' + esc(r.region) + '</td>' +
        '<td>' + esc(r.type) + '</td>' +
        '<td>' + esc(r.ethnicity) + '</td>' +
        '<td>' + esc(r.instrument) + '</td>' +
        '<td>' + esc(r.performer) + '</td>' +
        '<td>' + esc(r.date) + '</td>' +
        '</tr>';
    }
    tbody.innerHTML = html;
  }

  function render() {
    if (!DATA) return;

    var counts = {};
    Object.keys(labels).forEach(function (key) {
      counts[key] = filterSheet(key, keyword).length;
    });

    // 跨表搜索：当前表无结果但其他表有结果时，自动切换到第一个有结果的表
    if (keyword.trim()) {
      if (counts[currentSheet] === 0) {
        var keys = Object.keys(labels);
        for (var i = 0; i < keys.length; i++) {
          if (counts[keys[i]] > 0) {
            currentSheet = keys[i];
            break;
          }
        }
      }
    }

    tabs.forEach(function (tab) {
      var key = tab.getAttribute('data-sheet');
      tab.classList.toggle('active', key === currentSheet);
      var text = labels[key];
      if (keyword.trim()) {
        text += ' (' + counts[key] + ')';
      }
      tab.textContent = text;
    });

    renderTable(filterSheet(currentSheet, keyword));
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      currentSheet = tab.getAttribute('data-sheet');
      render();
    });
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      searchInput.value = '';
      searchInput.focus();
      keyword = '';
      updateClearBtn();
      render();
    });
  }

  var timer = null;
  searchInput.addEventListener('input', function () {
    updateClearBtn();
    clearTimeout(timer);
    timer = setTimeout(function () {
      keyword = searchInput.value;
      render();
    }, 180);
  });

  updateClearBtn();

  fetch('data/resources.json')
    .then(function (res) {
      if (!res.ok) throw new Error('resources.json load failed');
      return res.json();
    })
    .then(function (json) {
      DATA = json;
      render();
    })
    .catch(function (err) {
      console.error(err);
      tbody.innerHTML = '<tr><td colspan="6" class="empty">数据加载失败，请先运行 build_resources.py 生成 data/resources.json</td></tr>';
    });
})();
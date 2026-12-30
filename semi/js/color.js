(function () {
  // 西南少数民族常用色：彝族红/黄、苗族靛蓝、傣族绿、藏族深红、白族蓝、
  // 布依族蓝、侗族紫、佤族红/褐、傈僳族橙、纳西族青、景颇族藏青、
  // 瑶族洋红、哈尼族蓝、壮族青、阿昌族金
  var palette = [
    '#b83a2e', '#d4a017', '#1e3a5f', '#2e7d5b', '#7d1f1f',
    '#3a6ea5', '#2a5d7c', '#6b3a7c', '#a83232', '#c96a1f',
    '#2a7a7a', '#1a3a5c', '#a8365e', '#34568b', '#2c6e8f',
    '#7a4a1f', '#b8860b'
  ];

  function rand() {
    return palette[Math.floor(Math.random() * palette.length)];
  }

  function apply() {
    var selector = '.clear-btn, .enter-btn, .wheel-controls button, .resource-tabs .tab';
    document.querySelectorAll(selector).forEach(function (el) {
      el.style.setProperty('--btn-color', rand());
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
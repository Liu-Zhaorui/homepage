document.addEventListener('DOMContentLoaded', function () {
  var btn = document.getElementById('navToggle');
  var nav = document.getElementById('navOverlay');
  if (!btn || !nav) return;

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    nav.classList.toggle('open');
    btn.classList.toggle('active');
  });

  nav.addEventListener('click', function (e) {
    if (e.target === nav) {
      nav.classList.remove('open');
      btn.classList.remove('active');
    }
  });
});
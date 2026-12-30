(function () {
  var audio = document.getElementById('bgm');
  var btn = document.getElementById('bgmToggle');
  if (!audio || !btn) return;

  audio.volume = 0.3;

  var started = false;

  function setPlayingUI(isPlaying) {
    btn.classList.toggle('playing', isPlaying);
    btn.setAttribute('aria-label', isPlaying ? '暂停背景音乐' : '播放背景音乐');
  }

  function tryPlay() {
    var p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        started = true;
        setPlayingUI(true);
      }).catch(function () {
        setPlayingUI(false);
        waitForInteraction();
      });
    } else {
      started = true;
      setPlayingUI(true);
    }
  }

  function waitForInteraction() {
    if (waitForInteraction._armed) return;
    waitForInteraction._armed = true;

    var once = function () {
      document.removeEventListener('pointerdown', once);
      document.removeEventListener('keydown', once);
      document.removeEventListener('touchstart', once);
      waitForInteraction._armed = false;
      if (!started && audio.paused) {
        tryPlay();
      }
    };

    document.addEventListener('pointerdown', once);
    document.addEventListener('keydown', once);
    document.addEventListener('touchstart', once);
  }

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.paused) {
      audio.play().then(function () {
        started = true;
        setPlayingUI(true);
      }).catch(function () {});
    } else {
      audio.pause();
      setPlayingUI(false);
    }
  });

  audio.addEventListener('play', function () { setPlayingUI(true); });
  audio.addEventListener('pause', function () { setPlayingUI(false); });

  // =====================
  // 跨页面续播
  // =====================

  var savedTime = parseFloat(sessionStorage.getItem('bgm-time'));
  var savedPlaying = sessionStorage.getItem('bgm-playing');
  var shouldAutoPlay = (savedPlaying === null) ? true : (savedPlaying === '1');

  console.log('[bgm] 读到 sessionStorage:', 'time=', savedTime, 'playing=', savedPlaying, 'shouldAutoPlay=', shouldAutoPlay);

  // 稳健 seek：等 seekable 覆盖目标位置后再设 currentTime
  function restoreTime(cb) {
    if (isNaN(savedTime) || savedTime <= 0) {
      console.log('[bgm] 无保存进度，跳过恢复');
      cb && cb();
      return;
    }

    function trySeek() {
      var seekable = audio.seekable;
      var canSeek = false;

      if (seekable && seekable.length > 0) {
        for (var i = 0; i < seekable.length; i++) {
          if (savedTime >= seekable.start(i) && savedTime <= seekable.end(i)) {
            canSeek = true;
            break;
          }
        }
      }

      if (canSeek) {
        try {
          audio.currentTime = savedTime;
          console.log('[bgm] 已 seek 到', savedTime, '，当前 currentTime=', audio.currentTime);
        } catch (e) {
          console.warn('[bgm] seek 失败', e);
        }
        cb && cb();
        return true;
      }
      return false;
    }

    // 立即试一次
    if (trySeek()) return;

    // 不行就监听 canplay / progress / seeked，直到成功或超时
    var attempts = 0;
    var maxAttempts = 40; // 40 * 250ms = 10s

    var timer = setInterval(function () {
      attempts++;
      if (trySeek()) {
        clearInterval(timer);
        return;
      }
      if (attempts >= maxAttempts) {
        clearInterval(timer);
        console.warn('[bgm] seek 超时，放弃恢复，从 0 开始');
        cb && cb();
      }
    }, 250);

    audio.addEventListener('loadedmetadata', trySeek);
    audio.addEventListener('canplay', trySeek);
    audio.addEventListener('seeked', function onSeeked() {
      audio.removeEventListener('seeked', onSeeked);
      clearInterval(timer);
      cb && cb();
    });
  }

  function afterRestore() {
    if (shouldAutoPlay) {
      tryPlay();
    } else {
      console.log('[bgm] 上次为暂停状态，不自动播放');
    }
  }

  if (audio.readyState >= 1) {
    restoreTime(afterRestore);
  } else {
    audio.addEventListener('loadedmetadata', function onMeta() {
      audio.removeEventListener('loadedmetadata', onMeta);
      restoreTime(afterRestore);
    });
  }

  // 卸载前保存
  window.addEventListener('pagehide', function () {
    try {
      var t = audio.currentTime;
      var p = audio.paused ? '0' : '1';
      sessionStorage.setItem('bgm-time', String(t));
      sessionStorage.setItem('bgm-playing', p);
      console.log('[bgm] pagehide 保存 time=', t, 'playing=', p);
    } catch (e) {
      console.warn('[bgm] 保存失败', e);
    }
  });

})();
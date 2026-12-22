(function () {
  'use strict';
  const player = document.getElementById('compare-player');
  if (!player) return;
  const stage = document.getElementById('compare-stage');
  const before = document.getElementById('compare-original');
  const after = document.getElementById('compare-graded');
  const play = document.getElementById('compare-play');
  const seek = document.getElementById('compare-seek');
  const wipe = document.getElementById('compare-wipe');
  const mute = document.getElementById('compare-mute');
  const full = document.getElementById('compare-full');
  const time = document.getElementById('compare-time');
  const status = document.getElementById('compare-status');
  const videos = [before, after];
  let loaded = false, requested = false, playPending = false, ready = false, failed = false, dragging = false, seeking = false;
  const duration = 15.6;
  const clock = t => '0:' + String(Math.max(0, Math.floor(t))).padStart(2, '0');
  const say = t => { if (status.textContent !== t) status.textContent = t; };
  function setWipe(value) {
    const split = Math.min(100, Math.max(0, Number(value)));
    wipe.value = split;
    stage.style.setProperty('--split', split + '%');
    wipe.setAttribute('aria-valuetext', Math.round(split) + '% original, ' + Math.round(100 - split) + '% graded');
  }
  function updateTransport() {
    play.textContent = requested ? 'Pause' : (loaded ? 'Play' : 'Play 4K');
    play.setAttribute('aria-label', requested ? 'Pause both videos' : 'Play synchronized 4K videos');
    if (!seeking) seek.value = Math.min(duration, after.currentTime || 0);
    time.textContent = clock(after.currentTime || 0) + ' / ' + clock(duration);
  }
  function stop() {
    requested = false;
    videos.forEach(v => v.pause());
    before.playbackRate = 1;
    updateTransport();
  }
  function failure() {
    if (failed) return;
    failed = true;
    stop();
    play.disabled = true;
    seek.disabled = true;
    mute.disabled = true;
    stage.classList.remove('live');
    say('This browser could not play both 4K clips. The still comparison remains available; use the individual video links below.');
  }
  function setTime(value) {
    const target = Math.min(duration, Math.max(0, Number(value)));
    if (videos.every(v => v.readyState >= 1)) {
      videos.forEach(v => { if (Math.abs(v.currentTime - target) > .002) v.currentTime = target; });
      time.textContent = clock(target) + ' / ' + clock(duration);
    }
  }
  async function startBoth() {
    if (!requested || failed || playPending || videos.some(v => v.readyState < 3 || v.seeking)) return;
    if (videos.every(v => !v.paused)) return;
    playPending = true;
    try {
      if (Math.abs(before.currentTime - after.currentTime) > .055) before.currentTime = after.currentTime;
      await Promise.all(videos.map(v => v.play()));
      if (!requested) videos.forEach(v => v.pause());
    } catch (e) {
      if (requested && !failed && e.name !== 'AbortError') {
        stop();
        say('Press Play to resume. If playback is unsupported, use the individual video links below.');
      }
    } finally { playPending = false; }
  }
  function tick() {
    if (failed) return;
    if (!ready && videos.every(v => v.readyState >= 2)) {
      ready = true;
      stage.classList.add('live');
      seek.disabled = false;
      mute.disabled = false;
      say('Drag the divider while playing or paused to compare the grade.');
    }
    if (ready) updateTransport();
    if (!requested) return;
    if (after.ended || after.currentTime >= duration - .01) {
      stop();
      say('Comparison complete. Press Play to replay or move the timeline.');
      return;
    }
    if (videos.some(v => v.readyState < 3 || v.seeking)) {
      videos.forEach(v => { if (!v.paused) v.pause(); });
      say('Buffering synchronized 4K clips…');
      return;
    }
    if (videos.some(v => v.paused)) { void startBoth(); return; }
    const drift = before.currentTime - after.currentTime;
    if (Math.abs(drift) > .115) before.currentTime = after.currentTime;
    else before.playbackRate = Math.max(.96, Math.min(1.04, 1 - drift * .7));
    say('Drag the divider while playing or paused to compare the grade.');
  }
  function begin() {
    if (failed) return;
    if (requested) { stop(); say('Paused. Drag the divider or seek to compare any frame.'); return; }
    requested = true;
    updateTransport();
    if (!loaded) {
      loaded = true;
      before.muted = true;
      after.muted = true;
      say('Loading both 4K clips…');
      videos.forEach(v => { v.preload = 'auto'; v.src = v.dataset.src; v.load(); });
    } else if (after.ended || after.currentTime >= duration - .05) setTime(0);
    tick();
  }
  play.addEventListener('click', begin);
  videos.forEach(v => {
    v.addEventListener('loadeddata', tick);
    v.addEventListener('canplay', tick);
    v.addEventListener('seeked', tick);
    v.addEventListener('error', failure);
  });
  after.addEventListener('ended', () => { stop(); say('Comparison complete. Press Play to replay or move the timeline.'); });
  wipe.addEventListener('input', () => setWipe(wipe.value));
  function wipeAt(e) { const bounds = stage.getBoundingClientRect(); setWipe((e.clientX - bounds.left) * 100 / bounds.width); }
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    dragging = true;
    stage.setPointerCapture(e.pointerId);
    wipeAt(e);
  });
  stage.addEventListener('pointermove', e => { if (dragging) wipeAt(e); });
  stage.addEventListener('pointerup', () => { dragging = false; });
  stage.addEventListener('pointercancel', () => { dragging = false; });
  seek.addEventListener('pointerdown', () => { seeking = true; });
  seek.addEventListener('pointerup', () => { seeking = false; });
  seek.addEventListener('pointercancel', () => { seeking = false; });
  seek.addEventListener('input', () => {
    setTime(seek.value);
    if (!requested) say('Paused. Drag the divider or seek to compare any frame.');
  });
  mute.addEventListener('click', () => {
    after.muted = !after.muted;
    before.muted = true;
    mute.textContent = after.muted ? 'Sound off' : 'Sound on';
    mute.setAttribute('aria-pressed', String(!after.muted));
  });
  if (!player.requestFullscreen) full.hidden = true;
  else full.addEventListener('click', async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await player.requestFullscreen(); }
    catch (e) { say('Fullscreen is not available in this browser.'); }
  });
  document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement === player ? 'Exit fullscreen' : 'Fullscreen'; });
  setWipe(50);
  window.setInterval(tick, 100);
})();

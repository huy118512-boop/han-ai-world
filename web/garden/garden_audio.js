(() => {
  'use strict';
  if (window.GardenAudio) return;

  const CDN_BASE = 'https://cdn.jsdelivr.net/gh/huy118512-boop/han-assets@ch%C3%ADnh/%C3%A2m%20thanh/%20m%C3%B4i%20tr%C6%B0%E1%BB%9Dng%20xung%20quanh/';
  const FILES = {
    water:   'tuoi-cay.mp3',
    dig:     'xuc-dat.mp3',
    harvest: 'thu-hoach.mp3',
    levelup: 'cay-lon-len.mp3',
    coin:    'tien-xu-keng.mp3',
    pomo:    'chuong-pomodoro.mp3',
    pet:     'vuot-ve-thu-cung.mp3',
    drizzle: 'mua-phun.mp3',
    breeze:  'gio-la-xao-xac.mp3',
    clear:   'chim-hot.mp3',
    mist:    'suoi-chay.mp3'
  };

  let enabled = false;
  let volume = 0.45;
  let bgEl = null;
  let ctx = null;

  function getCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function synthTone(kind) {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = kind === 'water' ? 'sine' : 'triangle';
    const f0 = kind === 'coin' || kind === 'pomo' ? 880 : (kind === 'levelup' ? 660 : 420);
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.35, now + 0.16);
    g.gain.setValueAtTime(Math.max(0.01, volume * 0.12), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g); g.connect(c.destination);
    osc.start(now); osc.stop(now + 0.24);
  }

  function play(kind) {
    if (!enabled) return;
    const file = FILES[kind];
    if (window.HAN_ROOM_AUDIO && typeof window.HAN_ROOM_AUDIO.triggerSfx === 'function') {
      const mapKey = { water: 'farm_water', dig: 'farm_dig', harvest: 'farm_harvest', levelup: 'farm_levelup', coin: 'econ_coin', pomo: 'study_pomo', pet: 'pet_happy' }[kind];
      if (mapKey) { window.HAN_ROOM_AUDIO.triggerSfx(mapKey, { force: true }); return; }
    }
    if (!file) return synthTone(kind);
    const el = new Audio(CDN_BASE + file);
    el.crossOrigin = 'anonymous';
    el.volume = Math.min(1, volume * 1.15);
    el.play().catch(() => synthTone(kind));
  }

  function syncMood(moodId) {
    if (!enabled) return;
    const mood = window.GardenCore?.MOODS.find((m) => m.id === moodId);
    const wKey = mood ? mood.weather : 'clear';
    const file = FILES[wKey] || FILES.clear;
    if (!bgEl) {
      bgEl = new Audio();
      bgEl.loop = true;
      bgEl.crossOrigin = 'anonymous';
    }
    const targetSrc = CDN_BASE + file;
    if (bgEl.src !== targetSrc) {
      bgEl.src = targetSrc;
      bgEl.volume = volume * 0.65;
      bgEl.play().catch(() => {});
    }
  }

  function toggle() {
    enabled = !enabled;
    if (!enabled && bgEl) { try { bgEl.pause(); } catch (_) {} }
    else if (enabled) syncMood(window.GardenCore?.state.mood || 'calm');
    return enabled;
  }

  window.GardenAudio = {
    play, syncMood, toggle,
    isEnabled: () => enabled,
    setVolume: (v) => { volume = Math.max(0, Math.min(1, Number(v) || 0)); if (bgEl) bgEl.volume = volume * 0.65; }
  };
})();

/* ============================================================
   PHÒNG HỌC CÙNG HÂN — study_room.js
   - Phòng học ảo (Public / Private với mã mời 6 ký tự)
   - Supabase Realtime Presence (hiện danh sách người đang học)
   - Đồng hồ Pomodoro 25p học / 5p nghỉ + cộng nước Vườn 2D
   - Âm thanh nền tạo bằng Web Audio API (Free: Mưa; Pro: Gió đêm, Quán cà phê)
   - Gọi thoại nhóm Jitsi Meet (chỉ hiện trong Phòng riêng)
   ============================================================ */
(function () {
  'use strict';

  const STUDY_DURATION_SEC = 25 * 60;
  const BREAK_DURATION_SEC = 5 * 60;

  const state = {
    configLoaded: false,
    supabaseUrl: '',
    supabaseAnonKey: '',
    isPro: false,
    userName: 'Bạn',
    supabaseClient: null,
    channel: null,
    presenceKey: 'u-' + Math.random().toString(36).slice(2, 10),

    inRoom: false,
    roomId: '',
    isPrivateRoom: false,
    subject: 'Ôn bài',

    mode: 'study', // 'study' | 'break'
    secondsLeft: STUDY_DURATION_SEC,
    timerRunning: false,
    timerInterval: null,

    activeSound: 'off', // 'off' | 'rain' | 'wind' | 'cafe'
    audioCtx: null,
    soundNodes: [],

    jitsiOpen: false,
  };

  /* -------------------- HELPERS -------------------- */
  function safeToast(msg) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    } else {
      console.log('[StudyRoom]', msg);
    }
  }

  function openProUpgradePopup(reason) {
    if (reason) safeToast(reason);
    if (typeof window.hanProOpen === 'function') {
      window.hanProOpen(false);
    }
  }

  function fetchWithAuth(path, opts) {
    const url = typeof window.apiUrl === 'function' ? window.apiUrl(path) : path;
    if (typeof window.authFetch === 'function') {
      return window.authFetch(url, opts || {});
    }
    const token = localStorage.getItem('giahan_auth_token_v1') || '';
    const headers = Object.assign({}, (opts && opts.headers) || {});
    if (token) headers['Authorization'] = 'Bearer ' + token;
    return fetch(url, Object.assign({}, opts || {}, { headers }));
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function getPresenceStatusLabel() {
    if (!state.timerRunning) return 'Sẵn sàng';
    return state.mode === 'study' ? 'Đang học' : 'Đang nghỉ';
  }

  /* -------------------- CSS + MODAL UI -------------------- */
  function injectStyles() {
    if (document.getElementById('han-study-room-style')) return;
    const style = document.createElement('style');
    style.id = 'han-study-room-style';
    style.textContent = `
      .sr-overlay{position:fixed;inset:0;z-index:99990;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(28,22,50,.58);backdrop-filter:blur(5px);}
      .sr-overlay[hidden]{display:none !important;}
      .sr-modal{position:relative;width:min(860px,100%);max-height:92vh;overflow:auto;padding:22px;border-radius:24px;background:#fff;color:#2f2c40;box-shadow:0 28px 80px rgba(35,26,70,.35);font-family:inherit;}
      .sr-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid rgba(105,88,178,.14);}
      .sr-head h2{margin:0;font-size:1.25rem;display:flex;align-items:center;gap:8px;}
      .sr-badge{display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;font-size:.72rem;font-weight:800;background:rgba(123,100,214,.12);color:#5d4fa0;}
      .sr-badge.is-pro{background:linear-gradient(135deg,#fff3cf,#ffe3a1);color:#7a4b00;}
      .sr-close{width:36px;height:36px;border-radius:12px;border:1px solid rgba(105,88,178,.18);background:#fff;color:#5d4fa0;font-weight:800;cursor:pointer;}
      .sr-status{margin:0 0 12px;font-size:.86rem;color:#665c82;}
      .sr-lobby{display:grid;gap:14px;}
      .sr-field{display:grid;gap:6px;}
      .sr-field label{font-size:.82rem;font-weight:700;color:#473f63;}
      .sr-input{width:100%;box-sizing:border-box;padding:10px 13px;border:1px solid rgba(105,88,178,.22);border-radius:13px;font:inherit;font-size:.92rem;outline:none;}
      .sr-input:focus{border-color:#7b64d6;box-shadow:0 0 0 3px rgba(123,100,214,.14);}
      .sr-lobby-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
      .sr-card{padding:16px;border:1px solid rgba(105,88,178,.15);border-radius:18px;background:#faf9ff;display:flex;flex-direction:column;gap:10px;}
      .sr-card h3{margin:0;font-size:1rem;color:#352e4d;}
      .sr-card p{margin:0;font-size:.82rem;color:#726b88;line-height:1.45;}
      .sr-btn{appearance:none;border:0;border-radius:12px;padding:10px 14px;font:inherit;font-size:.86rem;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#7b64d6,#9b82ec);color:#fff;box-shadow:0 6px 16px rgba(123,100,214,.25);}
      .sr-btn:hover{filter:brightness(1.03);}
      .sr-btn:disabled{opacity:.6;cursor:not-allowed;}
      .sr-btn-ghost{background:#fff;color:#58499a;border:1px solid rgba(105,88,178,.24);box-shadow:none;}
      .sr-btn-danger{background:#e0566b;color:#fff;box-shadow:none;}
      .sr-join-row{display:flex;gap:8px;}
      .sr-join-row .sr-input{flex:1;text-transform:uppercase;letter-spacing:.08em;font-weight:700;}
      .sr-room-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:16px;background:#f5f2ff;border:1px solid rgba(105,88,178,.16);margin-bottom:14px;}
      .sr-room-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:.86rem;}
      .sr-code-pill{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-weight:900;padding:4px 9px;border-radius:9px;background:#fff;border:1px dashed #8a74d6;color:#4a3a8c;}
      .sr-room-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:14px;}
      .sr-pomo-box{padding:18px;border-radius:20px;border:1px solid rgba(105,88,178,.15);background:linear-gradient(160deg,#fbfaff,#f3f0ff);text-align:center;}
      .sr-pomo-tabs{display:inline-flex;gap:6px;padding:4px;border-radius:999px;background:rgba(123,100,214,.10);margin-bottom:12px;}
      .sr-pomo-tab{border:0;background:transparent;padding:6px 14px;border-radius:999px;font:inherit;font-size:.8rem;font-weight:800;color:#625596;cursor:pointer;}
      .sr-pomo-tab.is-active{background:#7b64d6;color:#fff;}
      .sr-timer-display{font-size:clamp(2.8rem,6vw,3.8rem);font-weight:900;letter-spacing:.04em;color:#322854;margin:6px 0 14px;font-variant-numeric:tabular-nums;}
      .sr-pomo-controls{display:flex;justify-content:center;flex-wrap:wrap;gap:8px;}
      .sr-complete-banner{margin-top:12px;padding:11px 13px;border-radius:14px;background:#edf9f2;border:1px solid rgba(47,158,99,.25);color:#206a43;font-size:.85rem;font-weight:700;text-align:left;}
      .sr-sound-box{margin-top:14px;padding:14px;border-radius:18px;border:1px solid rgba(105,88,178,.14);background:#fff;}
      .sr-sound-title{font-size:.82rem;font-weight:800;color:#4b4268;margin:0 0 8px;}
      .sr-sound-list{display:flex;flex-wrap:wrap;gap:8px;}
      .sr-sound-btn{border:1px solid rgba(105,88,178,.2);background:#faf9ff;color:#4a4068;border-radius:11px;padding:7px 11px;font:inherit;font-size:.8rem;font-weight:700;cursor:pointer;}
      .sr-sound-btn.is-active{background:#7b64d6;color:#fff;border-color:#7b64d6;}
      .sr-presence-box{padding:14px;border-radius:18px;border:1px solid rgba(105,88,178,.14);background:#faf9ff;display:flex;flex-direction:column;gap:10px;max-height:380px;}
      .sr-presence-head{display:flex;align-items:center;justify-content:space-between;font-size:.84rem;font-weight:800;color:#423960;}
      .sr-presence-list{display:grid;gap:8px;overflow:auto;}
      .sr-member{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:12px;background:#fff;border:1px solid rgba(105,88,178,.12);}
      .sr-member strong{display:block;font-size:.86rem;color:#2f2c40;}
      .sr-member small{display:block;font-size:.74rem;color:#78718e;}
      .sr-member-status{font-size:.72rem;font-weight:800;padding:3px 8px;border-radius:999px;background:#efeafd;color:#5d4fa0;white-space:nowrap;}
      .sr-member-status.is-break{background:#fff4df;color:#996000;}
      .sr-jitsi-dock{position:fixed;right:18px;bottom:18px;z-index:99995;width:min(340px,calc(100vw - 24px));border-radius:18px;overflow:hidden;background:#1b1729;color:#fff;box-shadow:0 18px 50px rgba(15,10,30,.45);border:1px solid rgba(255,255,255,.15);}
      .sr-jitsi-dock[hidden]{display:none !important;}
      .sr-jitsi-head{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#2a2342;font-size:.8rem;font-weight:800;}
      .sr-jitsi-close{border:0;border-radius:8px;padding:4px 9px;background:#e0566b;color:#fff;font:inherit;font-size:.74rem;font-weight:800;cursor:pointer;}
      .sr-jitsi-frame{width:100%;height:220px;border:0;display:block;background:#110e1c;}
      .sr-2d-banner{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:13px 15px;border-radius:18px;border:1.5px solid rgba(132,102,68,.24);background:linear-gradient(135deg,#fffaf0 0%,#f5efe1 60%,#eaf4e3 100%);color:#3b2d20;}
      .sr-2d-banner strong{display:block;font-size:.94rem;color:#3a2a1d;}
      .sr-2d-banner small{display:block;font-size:.79rem;color:#685746;margin-top:2px;}
      .sr-2d-actions{display:flex;gap:8px;flex-wrap:wrap;}
      .sr-btn-acad{appearance:none;border:0;border-radius:12px;padding:9px 13px;font:inherit;font-size:.82rem;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#6f8f52,#56753d);color:#fffdf7;box-shadow:0 5px 14px rgba(78,108,52,.24);}
      @media(max-width:720px){
        .sr-lobby-grid,.sr-room-grid{grid-template-columns:1fr;}
      }
    `;
    document.head.appendChild(style);
  }

  function injectModal() {
    if (document.getElementById('hanStudyRoomModal')) return;
    const overlay = document.createElement('div');
    overlay.id = 'hanStudyRoomModal';
    overlay.className = 'sr-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'srTitle');
    overlay.hidden = true;

    overlay.innerHTML = `
      <div class="sr-modal">
        <div class="sr-head">
          <h2 id="srTitle">📚 Phòng học cùng Hân <span class="sr-badge" id="srPlanBadge">Free</span></h2>
          <button type="button" class="sr-close" id="srCloseBtn" aria-label="Đóng">✕</button>
        </div>
        <p class="sr-status" id="srStatus">Đang tải cấu hình phòng học…</p>

        <!-- SẢNH CHỌN PHÒNG -->
        <div class="sr-lobby" id="srLobbyView" hidden>
          <div class="sr-2d-banner">
            <div>
              <strong>🏫 Thế giới trường học 2D — Hân Academy</strong>
              <small>Đi dạo Sân trường · ngồi bàn Thư viện hỏi Hân AI · chat bong bóng &amp; chơi Cờ Caro Căn tin.</small>
            </div>
            <div class="sr-2d-actions">
              <button type="button" class="sr-btn-acad" id="srOpenAcademyBtn">🚪 Vào trường 2D</button>
            </div>
          </div>

          <div class="sr-field">
            <label for="srSubjectInput">Môn đang học hôm nay</label>
            <input id="srSubjectInput" class="sr-input" type="text" maxlength="60" placeholder="VD: Ôn Toán, Làm bài tập Lý, Học từ vựng..." value="Ôn bài">
          </div>

          <div class="sr-lobby-grid">
            <div class="sr-card">
              <h3>🌍 Phòng chung (Public)</h3>
              <p>Ngồi học chung cùng các bạn khác đang online. Ai cũng có thể tham gia ngay.</p>
              <button type="button" class="sr-btn" id="srJoinPublicBtn">Vào phòng chung</button>
            </div>

            <div class="sr-card">
              <h3>🔒 Phòng riêng (Mã mời)</h3>
              <p>Tạo phòng riêng kèm gọi thoại nhóm Jitsi (dành cho Pro), hoặc nhập mã mời 6 ký tự từ bạn bè.</p>
              <button type="button" class="sr-btn" id="srCreatePrivateBtn">✨ Tạo phòng riêng</button>
              <div class="sr-join-row">
                <input id="srInviteCodeInput" class="sr-input" type="text" maxlength="10" placeholder="Nhập mã mời...">
                <button type="button" class="sr-btn sr-btn-ghost" id="srJoinPrivateBtn">Vào</button>
              </div>
            </div>
          </div>
        </div>

        <!-- GIAO DIỆN TRONG PHÒNG HỌC -->
        <div id="srRoomView" hidden>
          <div class="sr-room-bar">
            <div class="sr-room-meta">
              <strong id="srRoomTitle">🌍 Phòng chung</strong>
              <span class="sr-code-pill" id="srRoomCodePill" hidden></span>
              <button type="button" class="sr-btn sr-btn-ghost" id="srCopyCodeBtn" style="padding:5px 10px;font-size:.76rem" hidden>📋 Copy mã</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="sr-btn" id="srVoiceToggleBtn" style="padding:7px 12px;font-size:.8rem" hidden>🎙️ Bật gọi thoại nhóm</button>
              <button type="button" class="sr-btn sr-btn-ghost" id="srLeaveRoomBtn" style="padding:7px 12px;font-size:.8rem">Rời phòng</button>
            </div>
          </div>

          <div class="sr-room-grid">
            <div>
              <div class="sr-pomo-box">
                <div class="sr-pomo-tabs">
                  <button type="button" class="sr-pomo-tab is-active" id="srTabStudy">🎯 Học 25p</button>
                  <button type="button" class="sr-pomo-tab" id="srTabBreak">☕ Nghỉ 5p</button>
                </div>
                <div class="sr-timer-display" id="srTimerDisplay">25:00</div>
                <div class="sr-pomo-controls">
                  <button type="button" class="sr-btn" id="srStartPauseBtn">▶ Bắt đầu</button>
                  <button type="button" class="sr-btn sr-btn-ghost" id="srResetBtn">↺ Reset</button>
                </div>
                <div class="sr-complete-banner" id="srCompleteBanner" hidden></div>
              </div>

              <div class="sr-sound-box">
                <p class="sr-sound-title">🎧 Âm thanh nền học bài</p>
                <div class="sr-sound-list">
                  <button type="button" class="sr-sound-btn is-active" data-sr-sound="off">🔇 Tắt</button>
                  <button type="button" class="sr-sound-btn" data-sr-sound="rain">🌧️ Tiếng mưa (Free)</button>
                  <button type="button" class="sr-sound-btn" data-sr-sound="wind">🌙 Gió đêm (Pro)</button>
                  <button type="button" class="sr-sound-btn" data-sr-sound="cafe">☕ Quán cà phê (Pro)</button>
                </div>
              </div>
            </div>

            <div class="sr-presence-box">
              <div class="sr-presence-head">
                <span>👥 Đang học cùng</span>
                <span id="srOnlineCount">0 người</span>
              </div>
              <div class="sr-presence-list" id="srPresenceList"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    const jitsiDock = document.createElement('div');
    jitsiDock.id = 'srJitsiDock';
    jitsiDock.className = 'sr-jitsi-dock';
    jitsiDock.hidden = true;
    jitsiDock.innerHTML = `
      <div class="sr-jitsi-head">
        <span>🎙️ Gọi thoại nhóm</span>
        <button type="button" class="sr-jitsi-close" id="srJitsiCloseBtn">Tắt gọi thoại</button>
      </div>
      <div id="srJitsiFrameWrap"></div>
    `;

    document.body.appendChild(overlay);
    document.body.appendChild(jitsiDock);
    bindEvents();
  }

  /* -------------------- WEB AUDIO AMBIENT SOUNDS -------------------- */
  function stopAmbientSound() {
    state.soundNodes.forEach((node) => {
      try {
        if (typeof node.stop === 'function') node.stop();
        if (typeof node.disconnect === 'function') node.disconnect();
      } catch (_) {}
    });
    state.soundNodes = [];
    state.activeSound = 'off';
    updateSoundButtons();
  }

  function createNoiseBuffer(ctx, type) {
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (type === 'brown') {
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      } else {
        data[i] = white * 0.5;
      }
    }
    return buffer;
  }

  function playAmbientSound(kind) {
    if (kind === 'off') {
      stopAmbientSound();
      return;
    }
    if ((kind === 'wind' || kind === 'cafe') && !state.isPro) {
      openProUpgradePopup('Âm thanh này dành cho gói Hân Pro 10k/tháng nha ✨');
      return;
    }
    stopAmbientSound();

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      safeToast('Trình duyệt không hỗ trợ Web Audio API.');
      return;
    }
    if (!state.audioCtx) state.audioCtx = new AudioCtx();
    if (state.audioCtx.state === 'suspended') {
      state.audioCtx.resume().catch(() => {});
    }

    const ctx = state.audioCtx;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, kind === 'rain' ? 'white' : 'brown');
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (kind === 'rain') {
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      gain.gain.value = 0.12;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      state.soundNodes = [src, filter, gain];
    } else if (kind === 'wind') {
      filter.type = 'bandpass';
      filter.frequency.value = 380;
      filter.Q.value = 3.2;
      gain.gain.value = 0.16;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      state.soundNodes = [src, filter, gain, lfo, lfoGain];
    } else if (kind === 'cafe') {
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.9;
      gain.gain.value = 0.14;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.35;
      lfoGain.gain.value = 0.03;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      lfo.start();

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      state.soundNodes = [src, filter, gain, lfo, lfoGain];
    }

    src.start();
    state.activeSound = kind;
    updateSoundButtons();
  }

  function playCompletionChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!state.audioCtx) state.audioCtx = new AudioCtx();
      const ctx = state.audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.85);
    } catch (_) {}
  }

  function updateSoundButtons() {
    document.querySelectorAll('[data-sr-sound]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-sr-sound') === state.activeSound);
    });
  }

  /* -------------------- JITSI VOICE CALL (PRIVATE ROOM ONLY) -------------------- */
  function openJitsiVoice() {
    if (!state.inRoom || !state.isPrivateRoom) return;
    const dock = document.getElementById('srJitsiDock');
    const wrap = document.getElementById('srJitsiFrameWrap');
    const toggleBtn = document.getElementById('srVoiceToggleBtn');
    if (!dock || !wrap) return;

    const cleanRoom = encodeURIComponent(state.roomId);
    const displayName = encodeURIComponent(state.userName || 'Bạn');
    const jitsiUrl = `https://meet.jit.si/HanAI-Study-${cleanRoom}#config.startWithVideoMuted=true&config.prejoinPageEnabled=false&userInfo.displayName="${displayName}"`;

    wrap.innerHTML = `<iframe class="sr-jitsi-frame" src="${jitsiUrl}" allow="microphone; camera; autoplay" title="Gọi thoại nhóm Phòng học cùng Hân"></iframe>`;
    dock.hidden = false;
    state.jitsiOpen = true;
    if (toggleBtn) toggleBtn.textContent = '🔇 Tắt gọi thoại';
  }

  function closeJitsiVoice() {
    const dock = document.getElementById('srJitsiDock');
    const wrap = document.getElementById('srJitsiFrameWrap');
    const toggleBtn = document.getElementById('srVoiceToggleBtn');
    if (wrap) wrap.innerHTML = '';
    if (dock) dock.hidden = true;
    state.jitsiOpen = false;
    if (toggleBtn) toggleBtn.textContent = '🎙️ Bật gọi thoại nhóm';
  }

  /* -------------------- SUPABASE REALTIME PRESENCE -------------------- */
  function renderPresenceList() {
    const listEl = document.getElementById('srPresenceList');
    const countEl = document.getElementById('srOnlineCount');
    if (!listEl || !countEl) return;

    const members = [];
    if (state.channel) {
      const presenceState = state.channel.presenceState();
      Object.keys(presenceState).forEach((key) => {
        const entries = presenceState[key];
        if (Array.isArray(entries) && entries.length > 0) {
          members.push(entries[0]);
        }
      });
    }

    if (!members.length && state.inRoom) {
      members.push({
        user_name: state.userName,
        subject: state.subject,
        status: getPresenceStatusLabel(),
        is_pro: state.isPro,
      });
    }

    countEl.textContent = `${members.length} người`;
    listEl.innerHTML = members
      .map((m) => {
        const isBreak = String(m.status || '').includes('nghỉ');
        const proStar = m.is_pro ? ' ✨' : '';
        return `
          <div class="sr-member">
            <div>
              <strong>${escapeHtml(m.user_name || 'Bạn')}${proStar}</strong>
              <small>📖 ${escapeHtml(m.subject || 'Đang học bài')}</small>
            </div>
            <span class="sr-member-status${isBreak ? ' is-break' : ''}">${escapeHtml(m.status || 'Đang học')}</span>
          </div>
        `;
      })
      .join('');
  }

  async function updatePresenceState() {
    if (!state.channel) {
      renderPresenceList();
      return;
    }
    try {
      await state.channel.track({
        user_name: state.userName,
        subject: state.subject,
        status: getPresenceStatusLabel(),
        is_pro: state.isPro,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('[StudyRoom] Lỗi cập nhật presence:', err);
    }
    renderPresenceList();
  }

  async function disconnectRealtime() {
    if (state.channel && state.supabaseClient) {
      try {
        await state.supabaseClient.removeChannel(state.channel);
      } catch (_) {}
    }
    state.channel = null;
  }

  async function connectRealtime(roomId) {
    await disconnectRealtime();
    if (!state.supabaseUrl || !state.supabaseAnonKey || !window.supabase) {
      renderPresenceList();
      return;
    }
    if (!state.supabaseClient) {
      if (window.hanSupabase && typeof window.hanSupabase.channel === 'function') {
        state.supabaseClient = window.hanSupabase;
      } else {
        state.supabaseClient = window.supabase.createClient(
          state.supabaseUrl,
          state.supabaseAnonKey,
          { realtime: { params: { eventsPerSecond: 12 } } }
        );
        window.hanSupabase = state.supabaseClient;
      }
    }

    const channelName = `study-room-${roomId}`;
    const channel = state.supabaseClient.channel(channelName, {
      config: { presence: { key: state.presenceKey } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        renderPresenceList();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await updatePresenceState();
        }
      });

    state.channel = channel;
  }

  /* -------------------- POMODORO TIMER -------------------- */
  function updateTimerDisplay() {
    const display = document.getElementById('srTimerDisplay');
    const startBtn = document.getElementById('srStartPauseBtn');
    const tabStudy = document.getElementById('srTabStudy');
    const tabBreak = document.getElementById('srTabBreak');
    if (display) display.textContent = formatTime(state.secondsLeft);
    if (startBtn) startBtn.textContent = state.timerRunning ? '⏸ Tạm dừng' : '▶ Bắt đầu';
    tabStudy?.classList.toggle('is-active', state.mode === 'study');
    tabBreak?.classList.toggle('is-active', state.mode === 'break');
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    state.timerRunning = false;
    updateTimerDisplay();
  }

  function switchPomodoroMode(mode) {
    stopTimer();
    state.mode = mode === 'break' ? 'break' : 'study';
    state.secondsLeft = state.mode === 'study' ? STUDY_DURATION_SEC : BREAK_DURATION_SEC;
    updateTimerDisplay();
    void updatePresenceState();
  }

  async function handleStudyCompleted() {
    playCompletionChime();
    const banner = document.getElementById('srCompleteBanner');

    if (state.mode === 'study') {
      try {
        const res = await fetchWithAuth('/api/study/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ duration_minutes: 25 }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Không lưu được phiên học');

        const msg =
          data.message ||
          'Giỏi quá! Bạn vừa hoàn thành phiên học và nhận thêm nước tưới vườn rồi nè.';
        const water = Number(data.water_earned || (state.isPro ? 2 : 1));
        if (banner) {
          banner.textContent = `🎉 ${msg} (+${water} 💧 nước tưới vườn)`;
          banner.hidden = false;
        }
        safeToast(`Hoàn thành 25 phút! +${water} 💧 nước tưới vườn`);
      } catch (err) {
        if (banner) {
          banner.textContent = '🎉 Hoàn thành 25 phút học! (Chưa đồng bộ được nước: ' + err.message + ')';
          banner.hidden = false;
        }
      }
      switchPomodoroMode('break');
    } else {
      safeToast('Hết giờ nghỉ 5 phút rồi, vào phiên học mới thôi nào!');
      switchPomodoroMode('study');
    }
  }

  function toggleTimer() {
    if (state.timerRunning) {
      stopTimer();
      void updatePresenceState();
      return;
    }
    const banner = document.getElementById('srCompleteBanner');
    if (banner) banner.hidden = true;

    state.timerRunning = true;
    updateTimerDisplay();
    void updatePresenceState();

    state.timerInterval = setInterval(() => {
      state.secondsLeft -= 1;
      if (state.secondsLeft <= 0) {
        state.secondsLeft = 0;
        stopTimer();
        void handleStudyCompleted();
      } else {
        updateTimerDisplay();
      }
    }, 1000);
  }

  function resetTimer() {
    stopTimer();
    state.secondsLeft = state.mode === 'study' ? STUDY_DURATION_SEC : BREAK_DURATION_SEC;
    updateTimerDisplay();
    void updatePresenceState();
  }

  /* -------------------- ROOM FLOW -------------------- */
  async function enterRoom(roomId, isPrivate) {
    const subjectInput = document.getElementById('srSubjectInput');
    state.subject = (subjectInput?.value || '').trim() || 'Ôn bài';
    state.roomId = roomId;
    state.isPrivateRoom = !!isPrivate;
    state.inRoom = true;

    document.getElementById('srLobbyView').hidden = true;
    document.getElementById('srRoomView').hidden = false;

    const titleEl = document.getElementById('srRoomTitle');
    const codePill = document.getElementById('srRoomCodePill');
    const copyBtn = document.getElementById('srCopyCodeBtn');
    const voiceBtn = document.getElementById('srVoiceToggleBtn');

    if (state.isPrivateRoom) {
      titleEl.textContent = '🔒 Phòng riêng';
      codePill.textContent = `Mã: ${state.roomId}`;
      codePill.hidden = false;
      copyBtn.hidden = false;
      voiceBtn.hidden = false;
    } else {
      titleEl.textContent = '🌍 Phòng chung (Public)';
      codePill.hidden = true;
      copyBtn.hidden = true;
      voiceBtn.hidden = true;
      closeJitsiVoice();
    }

    document.getElementById('srStatus').textContent = `Xin chào ${state.userName} · Môn đang học: ${state.subject}`;
    updateTimerDisplay();
    await connectRealtime(state.roomId);
  }

  async function leaveRoom() {
    stopTimer();
    closeJitsiVoice();
    await disconnectRealtime();
    state.inRoom = false;
    state.roomId = '';
    state.isPrivateRoom = false;

    document.getElementById('srRoomView').hidden = true;
    document.getElementById('srLobbyView').hidden = false;
    document.getElementById('srStatus').textContent = `Xin chào ${state.userName}! Chọn phòng để bắt đầu học cùng Hân nhé.`;
  }

  async function openStudyRoomModal() {
    injectStyles();
    injectModal();
    const modal = document.getElementById('hanStudyRoomModal');
    const statusEl = document.getElementById('srStatus');
    const lobbyEl = document.getElementById('srLobbyView');
    const roomEl = document.getElementById('srRoomView');
    const badgeEl = document.getElementById('srPlanBadge');

    modal.hidden = false;
    if (!state.inRoom) {
      lobbyEl.hidden = true;
      roomEl.hidden = true;
      statusEl.textContent = 'Đang kết nối Phòng học cùng Hân…';
    }

    try {
      const res = await fetchWithAuth('/api/study/config', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        statusEl.textContent = 'Cậu cần đăng nhập Hân trước khi vào Phòng học nhé.';
        safeToast('Vui lòng đăng nhập trước');
        return;
      }
      if (!res.ok) throw new Error(data.detail || 'HTTP ' + res.status);

      state.configLoaded = true;
      state.supabaseUrl = data.supabase_url || '';
      state.supabaseAnonKey = data.supabase_anon_key || '';
      state.isPro = data.is_pro === true;
      state.userName = data.user_name || 'Bạn';
      if (state.supabaseUrl && state.supabaseAnonKey) {
        window.HAN_SUPABASE_CONFIG = {
          url: state.supabaseUrl,
          anonKey: state.supabaseAnonKey,
          isPro: state.isPro,
          userName: state.userName,
        };
      }

      if (badgeEl) {
        badgeEl.textContent = state.isPro ? 'Pro ✨' : 'Free';
        badgeEl.classList.toggle('is-pro', state.isPro);
      }

      if (!state.inRoom) {
        lobbyEl.hidden = false;
        statusEl.textContent = `Xin chào ${state.userName}! Chọn phòng để bắt đầu học cùng Hân nhé.`;
      }
    } catch (err) {
      statusEl.textContent = 'Không tải được cấu hình phòng học: ' + (err.message || 'Lỗi mạng');
    }
  }

  async function closeStudyRoomModal() {
    const modal = document.getElementById('hanStudyRoomModal');
    if (modal) modal.hidden = true;
    stopAmbientSound();
    if (state.inRoom) {
      await leaveRoom();
    }
  }

  /* -------------------- EVENTS -------------------- */
  function bindEvents() {
    const modal = document.getElementById('hanStudyRoomModal');
    document.getElementById('srCloseBtn')?.addEventListener('click', () => {
      void closeStudyRoomModal();
    });
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) void closeStudyRoomModal();
    });

    document.getElementById('srOpenAcademyBtn')?.addEventListener('click', async () => {
      await closeStudyRoomModal();
      if (window.HanAcademy && typeof window.HanAcademy.open === 'function') {
        window.HanAcademy.open({ from: 'study' });
      } else {
        safeToast('Chưa tìm thấy module Hân Academy 2D.');
      }
    });

    document.getElementById('srJoinPublicBtn')?.addEventListener('click', () => {
      void enterRoom('public-room', false);
    });

    document.getElementById('srCreatePrivateBtn')?.addEventListener('click', () => {
      if (!state.isPro) {
        openProUpgradePopup('Tạo phòng riêng & gọi thoại nhóm dành cho gói Hân Pro 10k/tháng ✨');
        return;
      }
      const code = generateRoomCode();
      void enterRoom(code, true);
    });

    document.getElementById('srJoinPrivateBtn')?.addEventListener('click', () => {
      const raw = (document.getElementById('srInviteCodeInput')?.value || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      if (!raw || raw.length < 4) {
        safeToast('Nhập mã mời hợp lệ (ít nhất 4 ký tự) nha.');
        return;
      }
      void enterRoom(raw, true);
    });

    document.getElementById('srCopyCodeBtn')?.addEventListener('click', async () => {
      if (!state.roomId) return;
      try {
        await navigator.clipboard.writeText(state.roomId);
        safeToast(`Đã copy mã phòng: ${state.roomId}`);
      } catch (_) {
        safeToast(`Mã phòng của bạn: ${state.roomId}`);
      }
    });

    document.getElementById('srLeaveRoomBtn')?.addEventListener('click', () => {
      void leaveRoom();
    });

    document.getElementById('srVoiceToggleBtn')?.addEventListener('click', () => {
      if (state.jitsiOpen) closeJitsiVoice();
      else openJitsiVoice();
    });

    document.getElementById('srJitsiCloseBtn')?.addEventListener('click', closeJitsiVoice);

    document.getElementById('srTabStudy')?.addEventListener('click', () => switchPomodoroMode('study'));
    document.getElementById('srTabBreak')?.addEventListener('click', () => switchPomodoroMode('break'));
    document.getElementById('srStartPauseBtn')?.addEventListener('click', toggleTimer);
    document.getElementById('srResetBtn')?.addEventListener('click', resetTimer);

    document.querySelectorAll('[data-sr-sound]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playAmbientSound(btn.getAttribute('data-sr-sound') || 'off');
      });
    });
  }

  function handleTriggerClick(e) {
    // Tránh mở 2 lần khi cả click trực tiếp và click ủy quyền cùng chạy
    if (e.__srHandled) return;
    e.__srHandled = true;
    e.preventDefault();
    void openStudyRoomModal();
  }

  function initTriggerButton() {
    // Cách 1: gắn click trực tiếp vào nút (nếu nút đã có trong trang)
    const btn = document.getElementById('openStudyRoomBtn');
    if (btn && !btn.dataset.srBound) {
      btn.dataset.srBound = '1';
      btn.addEventListener('click', handleTriggerClick);
    }
  }

  // Cách 2: ủy quyền sự kiện ở document — vẫn chạy nếu nút được render/thay thế sau
  if (!window.__hanStudyRoomDelegated) {
    window.__hanStudyRoomDelegated = true;
    document.addEventListener('click', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('#openStudyRoomBtn') : null;
      if (target) handleTriggerClick(e);
    });
  }

  window.openHanStudyRoom = openStudyRoomModal;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTriggerButton, { once: true });
  } else {
    initTriggerButton();
  }
})();
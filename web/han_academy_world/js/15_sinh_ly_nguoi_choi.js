'use strict';
/* ===== MODULE 15: HỆ THỐNG SINH LÝ NGƯỜI CHƠI (ĐÓI · MỆT · BUỒN NGỦ · NGHỈ NGƠI & NGỦ ĐỦ GIẤC) ===== */
(()=>{
  const VITAL_KEY = 'han_vital_v1';
  const BUFF_DURATION_MIN = 360; // 6 giờ trong game = 360 phút game

  const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : lo));

  /* --- 1. TRẠNG THÁI LƯU LOCALSTORAGE (han_vital_v1) --- */
  const st = {
    hunger: 90,          // Độ no (mặc định 90)
    stamina: 100,        // Thể lực (mặc định 100)
    sleep: 95,           // Tỉnh táo (mặc định 95)
    wellRestedUntil: 0,  // Thời điểm hết buff "Ngủ đủ giấc" (tính theo phút game tích lũy gMin hoặc epoch ms)
    gMin: 0,             // Bộ đếm phút game đơn điệu đồng bộ với HAN_CLOCK
    lastWkMin: null
  };

  const curWeekMin = () => {
    const c = window.HAN_CLOCK;
    if (c && typeof c.min === 'number') {
      return ((c.day | 0) % 7 + 7) % 7 * 1440 + (((c.min % 1440) + 1440) % 1440);
    }
    return null;
  };

  function loadVital() {
    try {
      const raw = JSON.parse(localStorage.getItem(VITAL_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (raw.hunger != null) st.hunger = clamp(raw.hunger, 0, 100);
        if (raw.stamina != null) st.stamina = clamp(raw.stamina, 0, 100);
        if (raw.sleep != null) st.sleep = clamp(raw.sleep, 0, 100);
        if (raw.wellRestedUntil != null && Number.isFinite(+raw.wellRestedUntil)) {
          st.wellRestedUntil = Math.max(0, +raw.wellRestedUntil);
        }
        if (raw.gMin != null && Number.isFinite(+raw.gMin)) {
          st.gMin = Math.max(0, +raw.gMin);
        }
        if (raw.lastWkMin != null && Number.isFinite(+raw.lastWkMin)) {
          st.lastWkMin = +raw.lastWkMin;
        }
      }
    } catch (e) {}
    const wk = curWeekMin();
    if (wk != null && st.lastWkMin == null) {
      st.lastWkMin = wk;
      if (st.gMin === 0) st.gMin = wk;
    }
  }

  let _saveAcc = 0;
  function saveVital() {
    _saveAcc = 0;
    try {
      localStorage.setItem(VITAL_KEY, JSON.stringify({
        hunger: +st.hunger.toFixed(2),
        stamina: +st.stamina.toFixed(2),
        sleep: +st.sleep.toFixed(2),
        wellRestedUntil: +st.wellRestedUntil.toFixed(2),
        gMin: +st.gMin.toFixed(2),
        lastWkMin: st.lastWkMin != null ? +st.lastWkMin.toFixed(2) : null
      }));
    } catch (e) {}
  }

  loadVital();
  addEventListener('pagehide', saveVital);

  function isWellRested() {
    if (st.wellRestedUntil <= 0) return false;
    if (st.wellRestedUntil > 1e11) return Date.now() < st.wellRestedUntil;
    return st.gMin < st.wellRestedUntil;
  }

  function wellRestedMinLeft() {
    if (!isWellRested()) return 0;
    if (st.wellRestedUntil > 1e11) return Math.max(0, Math.ceil((st.wellRestedUntil - Date.now()) / 1000));
    return Math.max(0, Math.ceil(st.wellRestedUntil - st.gMin));
  }

  function getGameHour() {
    if (window.HAN_CLOCK && typeof window.HAN_CLOCK.hour === 'function') return window.HAN_CLOCK.hour();
    if (window.HAN_HOUSE && typeof window.HAN_HOUSE.hour === 'function') return window.HAN_HOUSE.hour();
    if (typeof LIGHTING !== 'undefined' && LIGHTING.mode && LIGHTING.mode !== 'auto') {
      return { day: 12, sunset: 17.8, night: 23 }[LIGHTING.mode] || 12;
    }
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  }

  function isNightTime() {
    const h = getGameHour();
    if (h >= 19 || h < 6) return true;
    if (typeof LIGHTING !== 'undefined' && typeof LIGHTING.eff === 'function' && LIGHTING.eff() === 'night') return true;
    return false;
  }

  function isDriving() {
    return Boolean(
      (window.DRV && (window.DRV.on || window.DRV.inCar)) ||
      (window.HAN_DRIVE && (window.HAN_DRIVE.inCar || window.HAN_DRIVE.on))
    );
  }

  function forceDismount() {
    try {
      if (window.HAN_DRIVE && (window.HAN_DRIVE.inCar || window.HAN_DRIVE.on) && typeof window.HAN_DRIVE.dismount === 'function') {
        window.HAN_DRIVE.dismount();
      } else if (window.DRV && (window.DRV.on || window.DRV.inCar) && typeof window.DRV.dismount === 'function') {
        window.DRV.dismount();
      }
    } catch (e) {}
  }

  /* --- 2. BỘ TỔNG HỢP ÂM THANH SINH LÝ WEB AUDIO API (0₫, KHÔNG CẦN FILE AUDIO) --- */
  let _ac = null;
  function getAudioCtx() {
    if (typeof ITM !== 'undefined' && ITM.ac) return ITM.ac;
    if (_ac) return _ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    _ac = new AC();
    if (typeof ITM !== 'undefined' && !ITM.ac) ITM.ac = _ac;
    return _ac;
  }

  // Tiếng bụng kêu "ọt ọt" trầm nhỏ khi hunger < 25
  function playStomachGrowl() {
    try {
      const ac = getAudioCtx();
      if (!ac) return;
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const t0 = ac.currentTime;
      [0, 0.22].forEach((off, idx) => {
        const osc = ac.createOscillator();
        const flt = ac.createBiquadFilter();
        const gain = ac.createGain();
        osc.type = 'sawtooth';
        const fStart = idx === 0 ? 118 : 96;
        const fMid = idx === 0 ? 64 : 52;
        const fEnd = idx === 0 ? 88 : 68;
        osc.frequency.setValueAtTime(fStart, t0 + off);
        osc.frequency.exponentialRampToValueAtTime(fMid, t0 + off + 0.11);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + off + 0.19);

        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(240, t0 + off);
        flt.Q.value = 3.2;

        gain.gain.setValueAtTime(0.001, t0 + off);
        gain.gain.linearRampToValueAtTime(0.052, t0 + off + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + off + 0.20);

        osc.connect(flt);
        flt.connect(gain);
        gain.connect(ac.destination);
        osc.start(t0 + off);
        osc.stop(t0 + off + 0.21);
      });
    } catch (e) {}
  }

  // Tiếng ngáp nhẹ / thở dài khi sleep < 25 hoặc stamina < 25
  function playYawnOrSigh(kind) {
    try {
      const ac = getAudioCtx();
      if (!ac) return;
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const t0 = ac.currentTime;
      const osc = ac.createOscillator();
      const flt = ac.createBiquadFilter();
      const gain = ac.createGain();

      if (kind === 'yawn') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(235, t0);
        osc.frequency.linearRampToValueAtTime(325, t0 + 0.22);
        osc.frequency.exponentialRampToValueAtTime(168, t0 + 0.62);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(520, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.045, t0 + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.64);
        osc.connect(flt);
        flt.connect(gain);
        gain.connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.65);
      } else {
        // Thở dài nhẹ khi mệt
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(245, t0);
        osc.frequency.exponentialRampToValueAtTime(142, t0 + 0.42);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(420, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.038, t0 + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.44);
        osc.connect(flt);
        flt.connect(gain);
        gain.connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.45);
      }
    } catch (e) {}
  }

  /* --- 3. GIAO DIỆN HUD GỌN (#vitalHud), HIỆU ỨNG CHỚP MI MẮT, CẢNH BÁO LÁI XE & BẢNG NGỦ --- */
  const styleEl = document.createElement('style');
  styleEl.id = 'hanVitalStyles';
  styleEl.textContent = `
    #vitalHud{display:flex;align-items:center;flex-wrap:wrap;gap:5px 7px;margin-top:4px;padding-top:4px;border-top:1px solid rgba(245,216,106,.2);font:11px/1.1 'Segoe UI',Roboto,Arial,sans-serif;user-select:none}
    .vh-item{display:inline-flex;align-items:center;gap:3px;background:rgba(15,12,24,.52);padding:2px 5px;border-radius:999px;border:1px solid rgba(255,244,222,.14)}
    .vh-ico{font-size:11px;line-height:1}
    .vh-bar{width:38px;height:6px;background:rgba(255,255,255,.14);border-radius:999px;overflow:hidden;position:relative}
    .vh-fill{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#22c55e,#4ade80);transition:width .22s ease,background .25s ease}
    .vh-val{font-size:9.5px;font-weight:700;color:#d9fbe5;min-width:20px;text-align:right;font-variant-numeric:tabular-nums}
    .vh-item.warn{border-color:rgba(250,204,21,.38)}
    .vh-item.warn .vh-fill{background:linear-gradient(90deg,#eab308,#fde047)}
    .vh-item.warn .vh-val{color:#fef08a}
    .vh-item.crit{border-color:rgba(248,113,113,.75);animation:vitalCritPulse .85s ease-in-out infinite}
    .vh-item.crit .vh-fill{background:linear-gradient(90deg,#dc2626,#ff7b72)}
    .vh-item.crit .vh-val{color:#fecaca}
    .vh-buff{display:inline-flex;align-items:center;gap:2px;padding:2px 6px;border-radius:999px;background:linear-gradient(90deg,rgba(217,169,58,.28),rgba(52,211,153,.28));border:1px solid #f5d86a;color:#fef08a;font-size:10px;font-weight:700;letter-spacing:.1px;box-shadow:0 0 8px rgba(245,216,106,.22)}
    @keyframes vitalCritPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.48;transform:scale(.98)}}

    #vitalEyelids{position:fixed;inset:0;pointer-events:none;z-index:8;opacity:0;display:none}
    #vitalEyelids.on{display:block;animation:vitalEyelidCycle 4.6s ease-in-out infinite}
    #vitalEyelids::before,#vitalEyelids::after{content:'';position:absolute;left:0;right:0;height:44vh;pointer-events:none}
    #vitalEyelids::before{top:0;background:linear-gradient(180deg,rgba(8,6,16,.92) 0%,rgba(12,9,22,.58) 46%,rgba(12,9,22,0) 100%)}
    #vitalEyelids::after{bottom:0;background:linear-gradient(0deg,rgba(8,6,16,.92) 0%,rgba(12,9,22,.58) 46%,rgba(12,9,22,0) 100%)}
    @keyframes vitalEyelidCycle{
      0%,52%,100%{opacity:.08}
      66%{opacity:.78}
      74%{opacity:.22}
      84%{opacity:.86}
      93%{opacity:.12}
    }

    #vitalDrvWarn{position:fixed;top:62px;left:50%;transform:translateX(-50%);z-index:16;display:none;pointer-events:none;padding:6px 13px;border-radius:8px;background:rgba(127,29,29,.93);border:2px solid #fde047;color:#fffbeb;font:700 12.5px/1.35 'Segoe UI',Roboto,Arial,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.48);text-align:center;max-width:90vw;animation:vitalWarnFloat 1.1s ease-in-out infinite}
    @keyframes vitalWarnFloat{0%,100%{transform:translateX(-50%) scale(1)}50%{transform:translateX(-50%) scale(1.03)}}

    #vitalSleepBox{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:15;display:none;min-width:250px;max-width:min(360px,92vw);padding:9px 12px;border-radius:8px;background:rgba(24,19,38,.94);border:2px solid #93c5fd;color:#fff4de;font:12px/1.35 'Segoe UI',Roboto,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.5)}
    #vitalSleepBox .vs-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:700;color:#bae6fd;margin-bottom:5px}
    #vitalSleepBox .vs-track{position:relative;height:9px;background:rgba(255,255,255,.14);border-radius:999px;overflow:hidden;margin-bottom:5px}
    #vitalSleepBox .vs-bar{height:100%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#818cf8,#34d399);transition:width .18s linear}
    #vitalSleepBox .vs-mark{position:absolute;top:0;bottom:0;left:90%;width:2px;background:#fde047;opacity:.9}
    #vitalSleepBox .vs-sub{font-size:11px;color:#e2e8f0;opacity:.9}
    #vitalSleepBox .vs-acts{display:flex;gap:6px;margin-top:7px;flex-wrap:wrap}
    #vitalSleepBox .vs-acts button{flex:1;min-width:112px;padding:5px 8px;border-radius:6px;border:1px solid #7dd3fc;background:#26324d;color:#fff4de;font:700 11.5px/1.2 'Segoe UI',Roboto,Arial,sans-serif;cursor:pointer}
    #vitalSleepBox .vs-acts button.primary{background:linear-gradient(90deg,#1d4ed8,#4338ca);border-color:#fde047;color:#fef9c3}
    #vitalSleepBox .vs-acts button.active{border-color:#86efac;background:#1e3a34}

    body.modal-open #vitalHud,body.photo-mode #vitalHud,
    body.photo-mode #vitalEyelids,body.photo-mode #vitalDrvWarn,body.photo-mode #vitalSleepBox{display:none!important}
    @media(max-width:720px){
      #vitalHud{gap:4px 5px;margin-top:3px;padding-top:3px}
      .vh-item{padding:1.5px 4px;gap:2.5px}
      .vh-bar{width:27px;height:5px}
      .vh-val{font-size:8.5px;min-width:17px}
      .vh-ico{font-size:10px}
      .vh-buff{font-size:9px;padding:1.5px 5px}
      #vitalSleepBox{bottom:86px;padding:8px 10px}
      #vitalDrvWarn{top:54px;font-size:11.5px;padding:5px 10px}
    }
  `;
  document.head.appendChild(styleEl);

  // Khởi tạo thanh HUD ngay trong #hud (dưới #hudStat để không bị syncHudStat ghi đè innerHTML)
  const hudBox = document.getElementById('hud');
  const hudStatEl = document.getElementById('hudStat');
  const vitalHud = document.createElement('div');
  vitalHud.id = 'vitalHud';
  vitalHud.setAttribute('aria-label', 'Chỉ số sinh lý người chơi');
  vitalHud.innerHTML =
    '<div class="vh-item" id="vhHunger" title="Độ no (🍖)">' +
      '<span class="vh-ico">🍖</span><div class="vh-bar"><i class="vh-fill" id="vhHungerFill"></i></div><span class="vh-val" id="vhHungerVal">90</span>' +
    '</div>' +
    '<div class="vh-item" id="vhStamina" title="Thể lực (⚡)">' +
      '<span class="vh-ico">⚡</span><div class="vh-bar"><i class="vh-fill" id="vhStaminaFill"></i></div><span class="vh-val" id="vhStaminaVal">100</span>' +
    '</div>' +
    '<div class="vh-item" id="vhSleep" title="Tỉnh táo (😴)">' +
      '<span class="vh-ico">😴</span><div class="vh-bar"><i class="vh-fill" id="vhSleepFill"></i></div><span class="vh-val" id="vhSleepVal">95</span>' +
    '</div>' +
    '<span class="vh-buff" id="vhBuff" style="display:none" title="Buff Khỏe khoắn (+10% tốc độ đi, -25% hao thể lực & tỉnh táo)">✨ Đủ giấc</span>';

  if (hudStatEl && hudStatEl.parentNode) {
    hudStatEl.insertAdjacentElement('afterend', vitalHud);
  } else if (hudBox) {
    hudBox.appendChild(vitalHud);
  } else {
    document.body.appendChild(vitalHud);
  }

  // Lớp phủ chớp mi mắt mờ nhẹ khi sleep < 10
  const eyelidsEl = document.createElement('div');
  eyelidsEl.id = 'vitalEyelids';
  document.body.appendChild(eyelidsEl);

  // Cảnh báo nổi khi đang lái xe mà quá buồn ngủ (sleep < 10)
  const drvWarnEl = document.createElement('div');
  drvWarnEl.id = 'vitalDrvWarn';
  drvWarnEl.textContent = '⚠️ Bạn đang quá buồn ngủ, hãy dừng xe nghỉ ngơi!';
  document.body.appendChild(drvWarnEl);

  // Bảng tiến độ ngủ trên giường + 2 lựa chọn ban đêm
  const sleepBoxEl = document.createElement('div');
  sleepBoxEl.id = 'vitalSleepBox';
  sleepBoxEl.innerHTML =
    '<div class="vs-hd"><span id="vsTitle">🛏️ Đang nằm ngủ trên giường</span><span id="vsPct">95%</span></div>' +
    '<div class="vs-track"><div class="vs-bar" id="vsBar" style="width:95%"></div><i class="vs-mark" title="Mốc 90%: Ngủ đủ giấc"></i></div>' +
    '<div class="vs-sub" id="vsSub">Đang hồi nhanh Tỉnh táo & Thể lực (≥90% nhận buff ✨ Đủ giấc 6h)</div>' +
    '<div class="vs-acts" id="vsActs" style="display:none">' +
      '<button type="button" id="vsNapBtn" class="active">💤 Chợp mắt</button>' +
      '<button type="button" id="vsMorningBtn" class="primary">🌙 Ngủ sâu đến sáng (06:30)</button>' +
    '</div>';
  document.body.appendChild(sleepBoxEl);

  const domRefs = {
    hItem: document.getElementById('vhHunger'),
    hFill: document.getElementById('vhHungerFill'),
    hVal:  document.getElementById('vhHungerVal'),
    sItem: document.getElementById('vhStamina'),
    sFill: document.getElementById('vhStaminaFill'),
    sVal:  document.getElementById('vhStaminaVal'),
    zItem: document.getElementById('vhSleep'),
    zFill: document.getElementById('vhSleepFill'),
    zVal:  document.getElementById('vhSleepVal'),
    buff:  document.getElementById('vhBuff'),
    vsTitle: document.getElementById('vsTitle'),
    vsPct:   document.getElementById('vsPct'),
    vsBar:   document.getElementById('vsBar'),
    vsSub:   document.getElementById('vsSub'),
    vsActs:  document.getElementById('vsActs'),
    vsNap:   document.getElementById('vsNapBtn'),
    vsMorn:  document.getElementById('vsMorningBtn')
  };

  // Cache giá trị DOM để 0 tốn reflow ở 60 FPS
  const _hudCache = { h: -1, s: -1, z: -1, hc: '', sc: '', zc: '', bf: null, bMin: -1 };
  function tierClass(v) {
    return v < 20 ? 'vh-item crit' : (v < 40 ? 'vh-item warn' : 'vh-item');
  }

  function syncVitalHud() {
    const h = Math.round(clamp(st.hunger));
    const s = Math.round(clamp(st.stamina));
    const z = Math.round(clamp(st.sleep));
    const hc = tierClass(h), sc = tierClass(s), zc = tierClass(z);

    if (h !== _hudCache.h) {
      _hudCache.h = h;
      domRefs.hFill.style.width = h + '%';
      domRefs.hVal.textContent = h;
      domRefs.hItem.title = 'Độ no: ' + h + '%';
    }
    if (hc !== _hudCache.hc) { _hudCache.hc = hc; domRefs.hItem.className = hc; }

    if (s !== _hudCache.s) {
      _hudCache.s = s;
      domRefs.sFill.style.width = s + '%';
      domRefs.sVal.textContent = s;
      domRefs.sItem.title = 'Thể lực: ' + s + '%';
    }
    if (sc !== _hudCache.sc) { _hudCache.sc = sc; domRefs.sItem.className = sc; }

    if (z !== _hudCache.z) {
      _hudCache.z = z;
      domRefs.zFill.style.width = z + '%';
      domRefs.zVal.textContent = z;
      domRefs.zItem.title = 'Tỉnh táo: ' + z + '%';
    }
    if (zc !== _hudCache.zc) { _hudCache.zc = zc; domRefs.zItem.className = zc; }

    const wr = isWellRested();
    const remM = wr ? wellRestedMinLeft() : 0;
    if (wr !== _hudCache.bf) {
      _hudCache.bf = wr;
      domRefs.buff.style.display = wr ? 'inline-flex' : 'none';
    }
    if (wr && Math.floor(remM / 5) !== _hudCache.bMin) {
      _hudCache.bMin = Math.floor(remM / 5);
      const hh = Math.floor(remM / 60), mm = remM % 60;
      domRefs.buff.title = '✨ Khỏe khoắn (Đủ giấc): +10% tốc độ, -25% hao thể lực & tỉnh táo (còn ' + (hh ? hh + 'h ' : '') + mm + 'p trong game)';
    }
  }

  /* --- 4. KIỂM TRA TRẠNG THÁI NGỦ GIƯỜNG, NGỒI NGHỈ, MODAL LỚN & CHỤP ẢNH --- */
  let passOutActive = false;
  let passOutT = 0;
  let passOutOrigY = 0;
  let passOutZzzAcc = 0;
  let _deepSleeping = false;
  let bedSleepElapsed = 0;
  let bedBuffGrantedThisNap = false;

  const baseKindKey = (k) => String(k || '').split('~')[0];

  function isSleepingOnBed() {
    if (typeof ENGINE === 'undefined' || !ENGINE.p) return false;
    const p = ENGINE.p;
    if (!p.sleep || passOutActive || p._faintSleep) return false;
    if (p.so && baseKindKey(p.so.k) === 'bathtub') return false;
    if (p.so && typeof KIND !== 'undefined' && KIND[p.so.k] && KIND[p.so.k].bed) return true;
    return Boolean(p.sleep);
  }

  function isRestingSit() {
    if (typeof ENGINE === 'undefined' || !ENGINE.p) return false;
    const p = ENGINE.p;
    if (!p.sit || p.sleep || passOutActive || isDriving()) return false;
    if (p.so && baseKindKey(p.so.k) === 'toilet') return false;
    return true;
  }

  function isPhotoMode() {
    return Boolean(
      document.body.classList.contains('photo-mode') ||
      (window.HAN_CIVIC && window.HAN_CIVIC.photoMode)
    );
  }

  function isActiveMinigame() {
    return Boolean(
      window.HAN_CIVIC && window.HAN_CIVIC.open &&
      (window.HAN_CIVIC.kind === 'bball' || window.HAN_CIVIC.kind === 'cafe_brew')
    );
  }

  function isBuildModalOpen() {
    const hm = document.getElementById('hm');
    return Boolean(hm && hm.style.display && hm.style.display !== 'none');
  }

  function isLargeModalPaused() {
    if (typeof WMAP !== 'undefined' && WMAP && typeof WMAP.on === 'function' && WMAP.on()) return true;
    const wm = document.getElementById('wm');
    if (wm && wm.classList.contains('show')) return true;
    const modalIds = ['gar', 'coliv', 'mn', 'settingsModal', 'welcomeModal'];
    for (let i = 0; i < modalIds.length; i++) {
      const el = document.getElementById(modalIds[i]);
      if (el && el.style.display && el.style.display !== 'none') return true;
    }
    const civic = document.getElementById('civic');
    if (civic && civic.style.display && civic.style.display !== 'none' && !isActiveMinigame()) return true;
    if (isBuildModalOpen()) return true;
    return false;
  }

  /* --- 5. KÍCH HOẠT BUFF "NGỦ ĐỦ GIẤC" & TUA NHANH TỚI SÁNG 06:30 --- */
  function grantWellRestedBuff(silent) {
    st.wellRestedUntil = +(st.gMin + BUFF_DURATION_MIN).toFixed(2);
    saveVital();
    syncVitalHud();
    if (!silent && typeof UI !== 'undefined') {
      if (typeof ITM !== 'undefined') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => ITM.snd(f, 0.14, 'triangle', 0.08), i * 75));
        ITM.burst(10, '✨', '#f5d86a');
      }
      UI.toast('✨ Khỏe khoắn (Đủ giấc)! +10% tốc độ đi, -25% hao Thể lực & Tỉnh táo trong 6 giờ!');
    }
  }

  function wakeUpFromBed() {
    if (typeof ENGINE === 'undefined' || !ENGINE.p) return;
    const p = ENGINE.p;
    const bed = p.so;
    p.sit = 0;
    p.sleep = 0;
    p.bedH = 0;
    if (bed && typeof KIND !== 'undefined' && KIND[bed.k] && KIND[bed.k].bed) {
      p.x = bed.x;
      p.y = bed.y + 12;
    } else {
      p.y += 10;
    }
  }

  function sleepDeepUntilMorning() {
    if (!isSleepingOnBed()) return;
    _deepSleeping = true;
    try {
      const clk = window.HAN_CLOCK;
      const targetMin = 6 * 60 + 30; // 06:30 sáng = 390 phút
      let jump = 360;
      if (clk && typeof clk.min === 'number') {
        const cur = ((clk.min % 1440) + 1440) % 1440;
        jump = cur >= targetMin ? (1440 - cur + targetMin) : (targetMin - cur);
        if (jump < 15) jump += 1440;
        if (typeof clk.jumpMinutes === 'function') {
          clk.jumpMinutes(Math.round(jump));
        } else if (typeof clk.advance === 'function') {
          clk.advance(Math.round(jump));
          if (typeof clk.syncUI === 'function') clk.syncUI();
          if (typeof clk.save === 'function') clk.save();
        }
        const wk = curWeekMin();
        if (wk != null) st.lastWkMin = wk;
      }
      st.gMin += Math.round(jump);
      // Ngủ qua đêm hồi đầy 100% Tỉnh táo & Thể lực, bụng tiêu hóa nhẹ buổi sáng
      st.sleep = 100;
      st.stamina = 100;
      st.hunger = clamp(st.hunger - Math.min(12, jump * 0.02), 25, 100);
      bedBuffGrantedThisNap = true;
      grantWellRestedBuff(true);
      sleepBoxEl.style.display = 'none';
      wakeUpFromBed();
      if (typeof ENGINE !== 'undefined' && ENGINE.fade && !ENGINE.fade.ph) {
        // Chớp sáng bình minh êm dịu
        if (typeof ITM !== 'undefined') ITM.fl = 0.45;
      }
      if (typeof ITM !== 'undefined') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => ITM.snd(f, 0.15, 'sine', 0.08), i * 80));
        ITM.burst(12, '✨', '#fde047');
        ITM.say('Chào buổi sáng 06:30! Ngủ ngon sảng khoái quá ✨');
      }
      if (typeof UI !== 'undefined') {
        UI.toast('🌅 Đã ngủ sâu tới 06:30 sáng! Hồi đầy 100% Tỉnh táo & Thể lực · Nhận buff ✨ Đủ giấc 6 giờ!');
      }
      saveVital();
      syncVitalHud();
    } finally {
      _deepSleeping = false;
    }
  }

  domRefs.vsNap.addEventListener('click', (e) => {
    e.stopPropagation();
    domRefs.vsNap.classList.add('active');
    if (typeof UI !== 'undefined') {
      UI.toast('💤 Đang chợp mắt hồi sức trên giường — bấm [E] hoặc di chuyển khi muốn thức dậy!');
    }
  });
  domRefs.vsMorn.addEventListener('click', (e) => {
    e.stopPropagation();
    sleepDeepUntilMorning();
  });

  function syncSleepOverlayUI() {
    if (!isSleepingOnBed() || isPhotoMode()) {
      if (sleepBoxEl.style.display !== 'none') sleepBoxEl.style.display = 'none';
      return;
    }
    const z = Math.round(clamp(st.sleep));
    const s = Math.round(clamp(st.stamina));
    const night = isNightTime();
    sleepBoxEl.style.display = 'block';
    domRefs.vsTitle.textContent = night ? '🌙 Đang nằm ngủ ban đêm' : '🛏️ Đang nằm nghỉ trên giường';
    domRefs.vsPct.textContent = '😴 ' + z + '% · ⚡ ' + s + '%';
    domRefs.vsBar.style.width = z + '%';
    domRefs.vsSub.textContent = z >= 90
      ? '✨ Đã ngủ đủ giấc (≥90%)! Buff Khỏe khoắn 6 giờ đã sẵn sàng — bấm [E] để dậy.'
      : 'Đang hồi nhanh Tỉnh táo & Thể lực (đạt 90% nhận buff ✨ Đủ giấc 6 giờ)';
    domRefs.vsActs.style.display = night ? 'flex' : 'none';
  }

  /* --- 6. XỬ LÝ TỤT VỀ 0 (TỤT ĐƯỜNG HUYẾT ĐƯA VỀ BỆNH VIỆN / GỤC NGỦ TẠI CHỖ 4 GIÂY) --- */
  let _hypoCooldown = 0;

  function triggerHypoglycemia() {
    if (_hypoCooldown > 0) return;
    if (typeof ENGINE !== 'undefined' && ENGINE.fade && ENGINE.fade.ph) return;
    _hypoCooldown = 4.5;
    forceDismount();
    if (typeof ENGINE !== 'undefined' && ENGINE.p) {
      ENGINE.p.sit = 0;
      ENGINE.p.sleep = 0;
      ENGINE.p.bedH = 0;
      ENGINE.p._faintSleep = 0;
    }
    st.hunger = 35;
    st.stamina = 40;
    saveVital();
    syncVitalHud();

    playStomachGrowl();
    if (typeof ITM !== 'undefined') {
      ITM.snd(240, 0.22, 'sawtooth', 0.07);
      setTimeout(() => ITM.snd(180, 0.28, 'triangle', 0.07), 180);
      ITM.say('😵 Bạn bị tụt đường huyết vì quá đói!');
    }
    if (typeof UI !== 'undefined') {
      UI.toast('😵 Bạn bị tụt đường huyết vì quá đói! Đã đưa về Bệnh viện cấp cứu (Độ no 35%, Thể lực 40%).');
    }

    if (typeof ENGINE !== 'undefined' && typeof MAPS !== 'undefined') {
      if (MAPS.hospital) {
        if (ENGINE.m && ENGINE.m.id === 'hospital') {
          ENGINE.p.x = 12.5 * T;
          ENGINE.p.y = 8.5 * T;
        } else {
          ENGINE.go('hospital', 12.5, 8.5);
        }
      } else if (MAPS.home0) {
        ENGINE.go('home0', 10.5, 15.5);
      } else if (window.HAN_HOUSE && typeof window.HAN_HOUSE.myPlotPos === 'function') {
        const hp = window.HAN_HOUSE.myPlotPos();
        ENGINE.go('city', hp.x + 0.5, hp.y + 1.6);
      }
    }
  }

  function triggerPassOutSleep() {
    if (passOutActive || isSleepingOnBed()) return;
    forceDismount();
    passOutActive = true;
    passOutT = 4.0;
    passOutZzzAcc = 0;
    if (typeof ENGINE !== 'undefined' && ENGINE.p) {
      const p = ENGINE.p;
      // Nếu trước đó đang ngồi ghế thì trả lại độ cao chân thật
      passOutOrigY = p.sit ? p.y + 10 : p.y;
      p.mv = 0;
      p.sit = 1;
      p.sleep = 1;
      p.bedH = 1;
      p._faintSleep = 1;
      ENGINE.keys = {};
      ENGINE.joy = { x: 0, y: 0 };
    }
    playYawnOrSigh('yawn');
    if (typeof ITM !== 'undefined') {
      ITM.burst(5, '💤', '#93c5fd');
      ITM.say('💤 Buồn ngủ quá... gục ngủ tại chỗ mất rồi!');
    }
    if (typeof UI !== 'undefined') {
      UI.toast('😴 Bạn đã kiệt sức gục ngủ tại chỗ 4 giây...');
    }
  }

  function finishPassOutSleep() {
    passOutActive = false;
    passOutT = 0;
    if (typeof ENGINE !== 'undefined' && ENGINE.p) {
      const p = ENGINE.p;
      p.sit = 0;
      p.sleep = 0;
      p.bedH = 0;
      p._faintSleep = 0;
      if (passOutOrigY) p.y = passOutOrigY;
    }
    st.sleep = 20;
    saveVital();
    syncVitalHud();
    if (typeof ITM !== 'undefined') {
      ITM.snd(440, 0.12, 'triangle', 0.07);
      ITM.say('🥱 Phải về giường ngủ đàng hoàng thôi...');
    }
    if (typeof UI !== 'undefined') {
      UI.toast('🥱 Bạn tỉnh dậy với Tỉnh táo 20% — hãy về giường ngủ đàng hoàng để hồi phục đủ giấc nhé!');
    }
  }

  /* --- 7. BẢNG DINH DƯỠNG & HOOK ĂN UỐNG (TÚI ĐỒ [F], QUÁN CAFÉ, MINIMART, RẠP PHIM, CHỢ, BẾP NHÀ) --- */
  // Đồ ăn hồi hunger (+25 đến +55); Cà phê / Trà hồi stamina (+20) và sleep (+15)
  const NUTRITION = {
    // Nhóm Cà phê & Trà: hồi stamina +20, sleep +15 (+ nhẹ độ no)
    iced_coffee: [10, 20, 15],
    hot_coffee:  [10, 20, 15],
    matcha:      [12, 20, 15],
    peach_tea:   [10, 20, 15],
    teapot:      [8,  20, 15],
    boba:        [18, 20, 15],
    // Đồ uống giải khát khác
    strawberry:  [16, 20, 10],
    soda:        [12, 20, 12],
    // Nhóm Đồ ăn no & Bữa chính (+25 đến +55 hunger)
    fresh_meat:  [55, 12, 0],
    cup_noodle:  [52, 10, 0],
    fresh_fish:  [50, 10, 0],
    sandwich:    [46, 10, 0],
    tiramisu:    [36, 10, 4],
    croissant:   [34, 8,  0],
    fruit_plate: [32, 12, 0],
    veggies:     [30, 10, 0],
    donut:       [28, 8,  0],
    popcorn:     [26, 6,  0],
    icecream:    [25, 10, 4],
    // Y tế / Vitamin
    med_kit:     [25, 30, 15],
    first_aid:   [15, 35, 10]
  };

  function nutritionForItem(itemId) {
    if (!itemId) return null;
    if (NUTRITION[itemId]) return NUTRITION[itemId];
    if (typeof ITEMS_CATALOG !== 'undefined' && ITEMS_CATALOG[itemId]) {
      const cat = ITEMS_CATALOG[itemId];
      if (cat.g === 'food') return [32, 8, 0];
      if (cat.g === 'drink') return [10, 20, 15];
    }
    return null;
  }

  function applyEat(hungerGain = 0, staminaGain = 0, sleepGain = 0, opts = {}) {
    const dh = +hungerGain || 0;
    const ds = +staminaGain || 0;
    const dz = +sleepGain || 0;
    st.hunger = clamp(st.hunger + dh, 0, 100);
    st.stamina = clamp(st.stamina + ds, 0, 100);
    st.sleep = clamp(st.sleep + dz, 0, 100);
    saveVital();
    syncVitalHud();

    if (!opts.silent && (dh > 0 || ds > 0 || dz > 0)) {
      const parts = [];
      if (dh > 0) parts.push('+' + Math.round(dh) + ' Độ no 🍖');
      if (ds > 0) parts.push('+' + Math.round(ds) + ' Thể lực ⚡');
      if (dz > 0) parts.push('+' + Math.round(dz) + ' Tỉnh táo 😴');
      if (opts.label && typeof UI !== 'undefined') {
        UI.toast('🍽️ ' + opts.label + ' (' + parts.join(' · ') + ')');
      }
    }
    return HAN_VITAL.get();
  }

  // 7A. Hook dùng đồ ăn/uống trong túi hoặc trên bàn ([F] -> ITM.use)
  if (typeof ITM !== 'undefined' && typeof ITM.use === 'function') {
    const _origItmUse = ITM.use;
    ITM.use = function() {
      const target = this.held || (typeof ENGINE !== 'undefined' ? this.nearItem(ENGINE) : null);
      const beforeState = target ? (target.state | 0) : -1;
      const itemId = target ? target.itemId : null;
      const paidOnBuy = target && target._vitalPaidOnBuy;

      const res = _origItmUse.apply(this, arguments);

      if (target && itemId) {
        const nut = nutritionForItem(itemId);
        const cat = (typeof ITEMS_CATALOG !== 'undefined') ? ITEMS_CATALOG[itemId] : null;
        if (cat && (cat.g === 'food' || cat.g === 'drink')) {
          // Chỉ cộng khi thực sự ăn/uống thêm 1 nấc (state tăng từ 0->1, 1->2, 2->3)
          if ((target.state | 0) > beforeState && nut) {
            if (beforeState === 0 && !paidOnBuy) {
              // Miếng đầu tiên (hoặc đồ lấy miễn phí từ tủ lạnh / bàn café): hồi đủ chỉ số chuẩn (+25..+55 hunger hoặc +20 stamina, +15 sleep)
              applyEat(nut[0], nut[1], nut[2], { silent: true });
            } else {
              // Các nấc nhâm nhi tiếp theo: hồi nhẹ thêm 30%
              applyEat(Math.round(nut[0] * 0.3), Math.round(nut[1] * 0.3), Math.round(nut[2] * 0.3), { silent: true });
            }
          }
        } else if ((itemId === 'first_aid' || itemId === 'med_kit') && nut && !target._vitalUsedOnce) {
          target._vitalUsedOnce = 1;
          applyEat(nut[0], nut[1], nut[2], { label: cat ? cat.n : 'Hồi sức' });
        }
      }
      return res;
    };
  }

  // 7B. Hook mua đồ ăn/uống tại Quán Café / MiniMart / Rạp Phim / Chợ (06_cong_trinh_va_xu.js & 07_nha_kinh_doanh.js)
  let _recentSpend = null;
  if (typeof ITM !== 'undefined' && typeof ITM.give === 'function') {
    const _origGive = ITM.give;
    ITM.give = function(id) {
      const hadHeld = Boolean(this.held);
      const res = _origGive.apply(this, arguments);
      if (!hadHeld && this.held && this.held.itemId === id) {
        const nut = nutritionForItem(id);
        const isPaidShop = _recentSpend && (performance.now() - _recentSpend.t < 120);
        if (nut && isPaidShop) {
          _recentSpend.handled = true;
          this.held._vitalPaidOnBuy = 1;
          const nm = (typeof ITEMS_CATALOG !== 'undefined' && ITEMS_CATALOG[id]) ? ITEMS_CATALOG[id].n : 'Món ngon';
          applyEat(nut[0], nut[1], nut[2], { label: 'Thưởng thức ' + nm });
        }
      }
      return res;
    };
  }

  if (window.HAN_WALLET && typeof window.HAN_WALLET.spend === 'function') {
    const _origSpend = window.HAN_WALLET.spend.bind(window.HAN_WALLET);
    window.HAN_WALLET.spend = function(cost, note) {
      const ok = _origSpend(cost, note);
      if (ok) {
        const rec = { note: String(note || ''), t: performance.now(), handled: false };
        _recentSpend = rec;
        // Kiểm tra sau khi handler click kết thúc: nếu là mua ăn/uống trực tiếp tại chỗ (không qua ITM.give) ở Chợ / Quán Café / Khách sạn
        setTimeout(() => {
          if (rec.handled) return;
          const s = rec.note.toLowerCase();
          if (/cà phê|cafe|trà|matcha|espresso|latte|cappuccino|americano/.test(s)) {
            applyEat(10, 20, 15, { label: rec.note });
          } else if (/soda|sinh tố|nước|giải khát/.test(s)) {
            applyEat(12, 20, 10, { label: rec.note });
          } else if (/ăn|phở|bún|cơm|mì|bánh|thịt|cá|rau|trái cây|bắp|kem|lẩu|nướng|bữa|minimart|siêu thị|chợ/.test(s) &&
                     !/cần câu|mồi|đèn|hoa|vé|xăng|pin|phạt|tiết kiệm|sơn|biển/.test(s)) {
            const hGain = (+cost >= 40) ? 52 : (+cost >= 25 ? 40 : 30);
            applyEat(hGain, 10, 0, { label: rec.note });
          } else if (/thuê phòng|nghỉ qua đêm|khách sạn/.test(s)) {
            st.sleep = 100;
            st.stamina = 100;
            grantWellRestedBuff(true);
            saveVital();
            syncVitalHud();
          }
        }, 0);
      }
      return ok;
    };
  }

  // 7C. Hook Giường hồi sức Bệnh viện (HAN_CIVIC.healNow)
  let _homeCookCd = 0, _homeTeaCd = 0;
  if (window.HAN_CIVIC && typeof window.HAN_CIVIC.healNow === 'function') {
    const _origHeal = window.HAN_CIVIC.healNow.bind(window.HAN_CIVIC);
    window.HAN_CIVIC.healNow = function() {
      const r = _origHeal();
      st.stamina = 100;
      if (st.hunger < 40) st.hunger = 40;
      if (st.sleep < 45) st.sleep = 45;
      saveVital();
      syncVitalHud();
      return r;
    };
  }

  // Tiêu hao nhẹ thể lực khi bấm thao tác xây nhà (#hm) hoặc nút mini-game (#bbShoot / pha chế)
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const restMul = isWellRested() ? 0.75 : 1;
    if (t.id === 'bbShoot' || (t.dataset && t.dataset.st != null)) {
      st.stamina = clamp(st.stamina - 1.4 * restMul, 0, 100);
      syncVitalHud();
    } else if (t.closest('#hm button')) {
      st.stamina = clamp(st.stamina - 0.8 * restMul, 0, 100);
      syncVitalHud();
    }
  }, true);

  /* --- 8. BIỂU HIỆN TRÊN NHÂN VẬT, BONG BÓNG THOẠI, HẠT MỒ HÔI 💦 & TỐC ĐỘ DI CHUYỂN --- */
  let moveStreak = 0;
  let symptomTimer = 6.5;
  let symptomTurn = 0;
  let clutchTimer = 7.5;
  let clutchT = 0;
  let sweatDrops = [];
  let sweatAcc = 0;
  let prevLowH = st.hunger < 25;
  let prevLowS = st.stamina < 25;
  let prevLowZ = st.sleep < 25;

  const HUNGER_LINES = ['🤤 Đói bụng quá...', '🍜 Cần kiếm gì ăn...'];
  const SLEEP_LINES  = ['🥱 Ngáp...', '💤 Buồn ngủ quá...'];
  let hungerLineIdx = 0, sleepLineIdx = 0;

  function showPlayerBubble(text, dur = 3.0) {
    if (typeof ENGINE === 'undefined' || !ENGINE.p) return;
    // Không ghi đè khi người chơi đang trò chuyện với NPC
    if (ENGINE.bub && ENGINE.bub.n && ENGINE.bub.n !== 'Bạn') return;
    ENGINE.bub = { s: text, x: ENGINE.p.x, y: ENGINE.p.y, t: dur, n: 'Bạn' };
  }

  // Điều chỉnh tốc độ đi bộ / chạy & dáng đi loạng choạng qua ENGINE.step
  if (typeof ENGINE !== 'undefined' && typeof ENGINE.step === 'function') {
    const _origStep = ENGINE.step;
    ENGINE.step = function(x, y, dx, dy) {
      if (this.p && x === this.p.x && y === this.p.y && !isDriving()) {
        let mult = 1.0;
        if (isWellRested()) mult *= 1.10;          // Buff Đủ giấc: +10% tốc độ đi
        if (st.hunger < 10) mult *= 0.70;          // Quá đói (<10): giảm 30% tốc độ
        if (st.stamina < 25) mult *= 0.80;         // Mệt (<25): giảm 20% tốc độ
        if (clutchT > 0) mult *= 0.12;             // Khựng nhẹ ôm bụng

        let ndx = dx * mult;
        let ndy = dy * mult;

        // Quá buồn ngủ (<10): nhân vật đi hơi loạng choạng lệch nhịp mềm
        if (st.sleep < 10 && (ndx !== 0 || ndy !== 0)) {
          const wob = Math.sin((this.t || 0) * 5.6) * 0.30;
          const cs = Math.cos(wob), sn = Math.sin(wob);
          const rx = ndx * cs - ndy * sn;
          const ry = ndx * sn + ndy * cs;
          ndx = rx;
          ndy = ry;
        }
        return _origStep.call(this, x, y, ndx, ndy);
      }
      return _origStep.call(this, x, y, dx, dy);
    };
  }

  // Chặn phím [E] tự đứng dậy khi đang bị gục ngủ cưỡng bức 4 giây + hook nấu ăn (stove) / thưởng trà (teaset) mọi phong cách phòng
  if (typeof ENGINE !== 'undefined' && typeof ENGINE.use === 'function') {
    const _origUse = ENGINE.use;
    ENGINE.use = function() {
      if (passOutActive) {
        if (typeof UI !== 'undefined') {
          UI.toast('💤 Bạn đang gục ngủ vì quá kiệt sức (' + Math.ceil(passOutT) + 's)...');
        }
        return;
      }
      const wasSitting = Boolean(this.p && this.p.sit);
      const t = (!wasSitting && typeof this.tg === 'function') ? this.tg() : null;
      const bk = (t && t.t === 'act' && t.o) ? baseKindKey(t.o.k) : '';
      const res = _origUse.apply(this, arguments);
      if (bk === 'stove' && _homeCookCd <= 0) {
        _homeCookCd = 10;
        applyEat(38, 8, 0, { label: 'Bữa cơm nhà nóng hổi' });
      } else if (bk === 'teaset' && _homeTeaCd <= 0) {
        _homeTeaCd = 10;
        applyEat(6, 20, 15, { label: 'Thưởng trà nóng tỉnh táo' });
      }
      return res;
    };
  }

  // Vẽ dáng khựng nhẹ ôm bụng (<10 hunger) & hạt mồ hôi 💦 cạnh đầu (<25 stamina)
  if (typeof chibi === 'function') {
    const _origChibi = chibi;
    chibi = function(g, X, Y, c, t) {
      const isPlayer = Boolean(c && c.isPl);
      if (isPlayer && clutchT > 0 && !c.sleep && !c.sit && !(ENGINE && ENGINE.p && ENGINE.p.swim)) {
        // Hơi khom người xuống 2px + hai tay ôm trước bụng + ký hiệu bụng kêu
        _origChibi(g, X, Y + 2, { ...c, mv: 0 }, t);
        if (typeof R === 'function' && typeof OUT !== 'undefined') {
          R(g, X - 5, Y - 11, 10, 4, OUT);
          R(g, X - 4, Y - 10, 8, 2, '#f5d3b3');
          // Hai vệt sóng "ọt ọt" nhỏ bên hông bụng
          const wave = ((t * 10) | 0) % 2;
          R(g, X - 10 - wave, Y - 12, 1, 3, '#fbbf24');
          R(g, X + 9 + wave, Y - 12, 1, 3, '#fbbf24');
        }
      } else {
        _origChibi(g, X, Y, c, t);
      }

      // Vẽ hạt mồ hôi 💦 rơi cạnh đầu nhân vật khi Mệt (stamina < 25)
      if (isPlayer && st.stamina < 25 && !c.sleep) {
        g.save();
        g.font = "9px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
        g.textAlign = 'center';
        for (let i = 0; i < sweatDrops.length; i++) {
          const d = sweatDrops[i];
          g.globalAlpha = Math.max(0, Math.min(1, d.a));
          g.fillText('💦', X + d.ox, Y + d.oy);
        }
        g.restore();
      }
    };
  }

  // Vẽ nhãn nổi "☕ Đang nghỉ ngơi..." khi ngồi ghế/sofa/quán café & biểu tượng "💤" khi gục ngủ 4 giây
  if (typeof ITM !== 'undefined' && typeof ITM.drawFx === 'function') {
    const _origDrawFx = ITM.drawFx;
    ITM.drawFx = function(g) {
      _origDrawFx.call(this, g);
      if (typeof ENGINE === 'undefined' || !ENGINE.m || !ENGINE.p || isDriving()) return;
      const p = ENGINE.p;

      if (passOutActive) {
        const bob = Math.sin((ENGINE.t || 0) * 4) * 2;
        const txt = '💤 Gục ngủ... ' + Math.max(1, Math.ceil(passOutT)) + 's';
        g.save();
        g.font = "bold 8px 'Segoe UI',Roboto,Arial,sans-serif";
        g.textAlign = 'center';
        const w = Math.max(66, g.measureText(txt).width + 12);
        const bx = p.x, by = p.y - 46 + bob;
        g.fillStyle = 'rgba(20,16,36,0.9)';
        g.fillRect(bx - w / 2, by - 10, w, 13);
        g.strokeStyle = '#93c5fd';
        g.lineWidth = 1;
        g.strokeRect(bx - w / 2 + 0.5, by - 9.5, w - 1, 12);
        g.fillStyle = '#e0f2fe';
        g.fillText(txt, bx, by - 1);
        g.restore();
        return;
      }

      if (isRestingSit()) {
        const hasBub = Boolean(ENGINE.bub && ENGINE.bub.n === 'Bạn');
        const bob = Math.sin((ENGINE.t || 0) * 3.2) * 1.2;
        const pct = Math.round(st.stamina);
        const txt = pct < 100 ? ('☕ Đang nghỉ ngơi... ' + pct + '%') : '☕ Đang nghỉ ngơi... ✨';
        g.save();
        g.font = "bold 7.5px 'Segoe UI',Roboto,Arial,sans-serif";
        g.textAlign = 'center';
        const w = Math.max(78, g.measureText(txt).width + 10);
        const bx = p.x;
        const by = p.y - (hasBub ? 67 : 45) + bob;
        g.fillStyle = 'rgba(26,20,38,0.88)';
        g.fillRect(bx - w / 2, by - 10, w, 12);
        g.strokeStyle = '#86efac';
        g.lineWidth = 1;
        g.strokeRect(bx - w / 2 + 0.5, by - 9.5, w - 1, 11);
        g.fillStyle = '#dcfce7';
        g.fillText(txt, bx, by - 1.5);
        g.restore();
      }
    };
  }

  /* --- 9. VÒNG LẶP CẬP NHẬT MỖI KHUNG HÌNH (60 FPS, ZERO GC THRASH) --- */
  function syncClockDelta(dt) {
    const wk = curWeekMin();
    if (wk != null) {
      if (st.lastWkMin == null) st.lastWkMin = wk;
      let dMin = ((wk - st.lastWkMin) % 10080 + 10080) % 10080;
      if (dMin > 5040) dMin = 0; // đồng hồ bị chỉnh lùi
      st.lastWkMin = wk;
      if (dMin === 0 && dt > 0) {
        // Trường hợp chạy trong môi trường test gọi update(dt) trực tiếp mà CLK đứng yên
        const spd = (window.HAN_CLOCK && window.HAN_CLOCK.speed) ? window.HAN_CLOCK.speed : 1;
        dMin = dt * spd;
      }
      st.gMin += dMin;
      return dMin;
    }
    st.gMin += dt;
    return dt;
  }

  let _eyelidsOn = false;
  let _drvWarnOn = false;

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.update === 'function') {
    const _origUpdate = ENGINE.update;
    ENGINE.update = function(dt) {
      if (_homeCookCd > 0) _homeCookCd = Math.max(0, _homeCookCd - dt);
      if (_homeTeaCd > 0) _homeTeaCd = Math.max(0, _homeTeaCd - dt);
      if (_hypoCooldown > 0) _hypoCooldown = Math.max(0, _hypoCooldown - dt);

      // Khi đang gục ngủ tại chỗ 4 giây: khóa phím di chuyển trước khi _origUpdate chạy để không tự bật dậy
      if (passOutActive) {
        this.keys = {};
        this.joy = { x: 0, y: 0 };
        if (this.p) {
          this.p.mv = 0;
          this.p.sit = 1;
          this.p.sleep = 1;
          this.p.bedH = 1;
          this.p._faintSleep = 1;
        }
      }

      _origUpdate.call(this, dt);
      if (!this.m || !this.p || _deepSleeping) return;

      const p = this.p;
      // Giữ bong bóng thoại của chính người chơi bám mượt theo tọa độ nhân vật khi bước đi
      if (this.bub && this.bub.n === 'Bạn') {
        this.bub.x = p.x;
        this.bub.y = p.y;
      }

      const dMin = syncClockDelta(dt);
      const clkSpd = (window.HAN_CLOCK && window.HAN_CLOCK.speed) ? window.HAN_CLOCK.speed : 1;
      const tickMin = Math.min(dMin, Math.max(dt * clkSpd, dt) * 2.5);

      // 1. Đếm ngược 4 giây gục ngủ tại chỗ khi sleep về 0
      if (passOutActive) {
        passOutT -= dt;
        if ((passOutZzzAcc += dt) >= 0.75) {
          passOutZzzAcc = 0;
          if (typeof ITM !== 'undefined') ITM.burst(1, '💤', '#93c5fd');
        }
        if (passOutT <= 0) finishPassOutSleep();
        syncSleepOverlayUI();
        syncScreenEffects();
        return;
      }

      // 2. Nằm ngủ trên giường trong nhà: tạm dừng tụt chỉ số, hồi nhanh sleep & stamina
      if (isSleepingOnBed()) {
        bedSleepElapsed += dt;
        st.sleep = clamp(st.sleep + 8.5 * dt, 0, 100);
        st.stamina = clamp(st.stamina + 10.0 * dt, 0, 100);
        if (st.sleep >= 90 && !bedBuffGrantedThisNap && bedSleepElapsed >= 0.6) {
          bedBuffGrantedThisNap = true;
          grantWellRestedBuff(false);
        }
        if ((_saveAcc += dt) >= 2.5) saveVital();
        syncVitalHud();
        syncSleepOverlayUI();
        syncScreenEffects();
        return;
      } else {
        bedSleepElapsed = 0;
        bedBuffGrantedThisNap = false;
        if (sleepBoxEl.style.display !== 'none') sleepBoxEl.style.display = 'none';
      }

      // 3. Tạm dừng tụt chỉ số khi mở modal lớn, chế độ chụp ảnh hoặc đang chuyển cảnh
      const paused = isPhotoMode() || isLargeModalPaused() || Boolean(this.fade && this.fade.ph > 0);
      if (!paused) {
        const driving = isDriving();
        const resting = isRestingSit();
        const inBath = Boolean(p.sleep && p.so && baseKindKey(p.so.k) === 'bathtub');
        const onFootMove = Boolean(p.mv && !driving && !p.sit && !p.sleep);
        const sprinting = Boolean(onFootMove && (this.keys.Shift || this.keys.shift));
        const restMul = isWellRested() ? 0.75 : 1.0; // Buff Đủ giấc: giảm 25% tốc độ tụt stamina & sleep
        const hour = getGameHour();
        const lateNight = (hour >= 22 || hour < 5);  // Sau 22:00 đêm: sleep giảm nhanh gấp 1.8x

        // --- A. HUNGER (Độ no) ---
        let hDecay = 0.11 * tickMin;
        if (onFootMove) hDecay *= (sprinting ? 1.65 : 1.35);
        st.hunger = clamp(st.hunger - hDecay, 0, 100);

        // --- B. SLEEP (Tỉnh táo) ---
        let zDecay = 0.095 * tickMin * (lateNight ? 1.8 : 1.0) * restMul;
        if (resting) zDecay *= 0.65;
        st.sleep = clamp(st.sleep - zDecay, 0, 100);

        // --- C. STAMINA (Thể lực) ---
        if (resting) {
          // Ngồi ghế/sofa/quán café: hồi nhanh +6/giây
          moveStreak = 0;
          st.stamina = clamp(st.stamina + 6.0 * dt, 0, 100);
        } else if (inBath) {
          moveStreak = 0;
          st.stamina = clamp(st.stamina + 6.5 * dt, 0, 100);
        } else if (isActiveMinigame()) {
          st.stamina = clamp(st.stamina - 1.1 * dt * restMul, 0, 100);
        } else if (onFootMove) {
          moveStreak = Math.min(12, moveStreak + dt);
          const contFactor = 1 + Math.min(0.45, moveStreak * 0.05);
          const swimFactor = p.swim ? 1.25 : 1.0;
          const sDecay = (sprinting ? 0.92 : 0.46) * contFactor * swimFactor * tickMin * restMul;
          st.stamina = clamp(st.stamina - sDecay, 0, 100);
        } else {
          // Đứng yên: tự hồi nhẹ
          moveStreak = Math.max(0, moveStreak - dt * 2);
          st.stamina = clamp(st.stamina + (driving ? 0.45 : 1.1) * dt, 0, 100);
        }

        // --- D. Khựng nhẹ ôm bụng khi quá đói (hunger < 10) ---
        if (clutchT > 0) clutchT = Math.max(0, clutchT - dt);
        if (st.hunger < 10 && st.hunger > 0 && onFootMove) {
          if ((clutchTimer -= dt) <= 0) {
            clutchTimer = 7.5 + Math.random() * 3.0;
            clutchT = 0.65;
            playStomachGrowl();
            showPlayerBubble('🤢 Đói lả cả người...', 2.2);
          }
        }

        // --- E. Hạt mồ hôi 💦 rơi cạnh đầu khi mệt (stamina < 25) ---
        if (st.stamina < 25) {
          if ((sweatAcc += dt) >= 0.48 && sweatDrops.length < 3) {
            sweatAcc = 0;
            sweatDrops.push({ ox: (p.dir === 2 ? -10 : 10), oy: -25, vy: 13, a: 1.0 });
          }
        }
        for (let i = sweatDrops.length - 1; i >= 0; i--) {
          const d = sweatDrops[i];
          d.oy += d.vy * dt;
          d.a -= dt * 1.15;
          if (d.a <= 0) sweatDrops.splice(i, 1);
        }

        // --- F. Bong bóng biểu hiện & âm thanh định kỳ khi < 25 ---
        const lowH = st.hunger < 25, lowS = st.stamina < 25, lowZ = st.sleep < 25;
        if ((lowH && !prevLowH) || (lowS && !prevLowS) || (lowZ && !prevLowZ)) {
          symptomTimer = Math.min(symptomTimer, 0.35);
        }
        prevLowH = lowH; prevLowS = lowS; prevLowZ = lowZ;

        if (lowH || lowS || lowZ) {
          if ((symptomTimer -= dt) <= 0) {
            symptomTimer = 13.5 + Math.random() * 4.0;
            const active = [];
            if (lowH) active.push('h');
            if (lowS) active.push('s');
            if (lowZ) active.push('z');
            const pick = active[symptomTurn++ % active.length];
            if (pick === 'h') {
              playStomachGrowl();
              showPlayerBubble(HUNGER_LINES[hungerLineIdx++ % HUNGER_LINES.length], 3.0);
            } else if (pick === 's') {
              playYawnOrSigh('sigh');
              showPlayerBubble('😮‍💨 Mệt quá, ngồi nghỉ chút thôi...', 3.0);
            } else {
              playYawnOrSigh('yawn');
              showPlayerBubble(SLEEP_LINES[sleepLineIdx++ % SLEEP_LINES.length], 3.0);
            }
          }
        } else {
          symptomTimer = 4.0;
        }

        // --- G. Kiểm tra chạm ngưỡng 0 ---
        if (st.hunger <= 0) {
          triggerHypoglycemia();
        } else if (st.sleep <= 0) {
          triggerPassOutSleep();
        }
      }

      if ((_saveAcc += dt) >= 3.5) saveVital();
      syncVitalHud();
      syncScreenEffects();
    };
  }

  function syncScreenEffects() {
    const sleepyBlind = st.sleep < 10 && !isSleepingOnBed() && !passOutActive && !isPhotoMode();
    if (sleepyBlind !== _eyelidsOn) {
      _eyelidsOn = sleepyBlind;
      eyelidsEl.classList.toggle('on', sleepyBlind);
    }
    const warnDrv = sleepyBlind && isDriving();
    if (warnDrv !== _drvWarnOn) {
      _drvWarnOn = warnDrv;
      drvWarnEl.style.display = warnDrv ? 'block' : 'none';
    }
  }

  /* --- 10. PUBLIC API CHO MODULE "ĐI LÀM" & HỆ THỐNG NGOÀI (window.HAN_VITAL) --- */
  // Tâm trạng 0–100: lưu key riêng để không đụng dữ liệu sinh lý cũ
  const MOOD_KEY = 'han_mood_v1';
  let mood = 70;
  try {
    const raw = localStorage.getItem(MOOD_KEY);
    if (raw !== null && Number.isFinite(Number(raw))) mood = clamp(Number(raw), 0, 100);
  } catch (e) {}

  const HAN_VITAL = {
    get() {
      return {
        hunger: +st.hunger.toFixed(1),
        stamina: +st.stamina.toFixed(1),
        sleep: +st.sleep.toFixed(1),
        wellRested: isWellRested(),
        mood
      };
    },
    addMood(delta) {
      const d = Number(delta);
      if (!Number.isFinite(d)) return mood;
      mood = clamp(mood + d, 0, 100);
      try { localStorage.setItem(MOOD_KEY, String(mood)); } catch (e) {}
      return mood;
    },
    eat(hungerGain = 0, staminaGain = 0, sleepGain = 0) {
      return applyEat(hungerGain, staminaGain, sleepGain, { silent: false });
    },
    useWorkEffort(effort = {}) {
      const { stamina = 0, hunger = 0, sleep = 0 } = effort || {};
      const wasOkH = st.hunger >= 25, wasOkS = st.stamina >= 25, wasOkZ = st.sleep >= 25;
      const restMul = isWellRested() ? 0.75 : 1.0;
      st.stamina = clamp(st.stamina - Math.max(0, (+stamina || 0) * restMul), 0, 100);
      st.hunger = clamp(st.hunger - Math.max(0, +hunger || 0), 0, 100);
      st.sleep = clamp(st.sleep - Math.max(0, (+sleep || 0) * restMul), 0, 100);
      if ((wasOkH && st.hunger < 25) || (wasOkS && st.stamina < 25) || (wasOkZ && st.sleep < 25)) {
        symptomTimer = Math.min(symptomTimer, 0.35);
      }
      saveVital();
      syncVitalHud();
      syncScreenEffects();
      if (st.hunger <= 0) triggerHypoglycemia();
      else if (st.sleep <= 0) triggerPassOutSleep();
      return this.get();
    },
    canWork() {
      if (st.hunger < 15) {
        return { ok: false, reason: 'Quá đói, hãy ăn trước khi đi làm!' };
      }
      if (st.stamina < 15) {
        return { ok: false, reason: 'Quá mệt, hãy ngồi nghỉ hồi thể lực trước khi đi làm!' };
      }
      if (st.sleep < 15) {
        return { ok: false, reason: 'Quá buồn ngủ, hãy đi ngủ hoặc uống cà phê trước khi đi làm!' };
      }
      return { ok: true, reason: '' };
    }
  };

  window.HAN_VITAL = HAN_VITAL;
  syncVitalHud();
  syncScreenEffects();
})();
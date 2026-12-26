'use strict';
/* ===== MODULE 20: HỆ THỐNG BIẾN CỐ THÀNH PHỐ · 9 RISK_TAGS · 6 CHỈ SỐ · ĐIỂM NÓNG · BÃO (ĐỢT 5) ===== */
(() => {
  if (window.HAN_EVENTS) return;

  const TS = (typeof T === 'number') ? T : 32;
  const PEACE_KEY = 'han_events_peace_v1';
  const INDICES_KEY = 'han_city_indices_v1';
  const rnd = Math.round;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  function getSbCfg() {
    const ext = window.HanExt || {};
    const u = ext.user || {};
    const url = ext.supabaseUrl || window.SUPABASE_URL || '';
    const key = ext.supabaseAnonKey || window.SUPABASE_ANON_KEY || '';
    const uid = u.userId || u.id || window.HAN_USER_ID || '';
    return { url: String(url).replace(/\/$/, ''), key, uid: String(uid || 'guest_local'), online: Boolean(url && key && uid && !String(uid).startsWith('guest_')) };
  }

  async function callRpc(fn, body) {
    const c = getSbCfg();
    if (!c.online) return { _offline: true };
    try {
      const res = await fetch(c.url + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': c.key, 'Authorization': 'Bearer ' + c.key },
        body: JSON.stringify(body || {})
      });
      return await res.json().catch(() => ({ ok: false }));
    } catch (e) { return { ok: false }; }
  }

  /* --- 1. BẢNG ÁNH XẠ RISK_TAGS CHO 28 TÒA & KHÔNG GIAN MỞ --- */
  const BUILDING_RISK_TAGS = [
    { id: 'restaurant_night', name: 'Nhà hàng & Phố Đêm', tx: 32.0, ty: 92.8, tags: ['fire_elec', 'food', 'crowd'] },
    { id: 'cafe', name: 'Quán Café Ven Sông', tx: 26.5, ty: 62.5, tags: ['fire_elec', 'food', 'cash'] },
    { id: 'bank', name: 'Ngân hàng Trung tâm', tx: 23.5, ty: 75.5, tags: ['cash', 'records'] },
    { id: 'garage', name: 'Trạm Xăng & Gara', tx: 32.5, ty: 74.5, tags: ['fire_elec', 'vehicle'] },
    { id: 'pet_shop', name: 'Trạm Thú Cưng', tx: 41.8, ty: 58.6, tags: ['pet'] },
    { id: 'recycle_station', name: 'Trạm Tái chế & Bãi biển', tx: 102.5, ty: 61.0, tags: ['water', 'fire_elec'] },
    { id: 'post_office', name: 'Bưu điện & Trạm Shipper', tx: 50.5, ty: 88.2, tags: ['vehicle', 'cash'] },
    { id: 'culture_center', name: 'Trung tâm Văn hóa', tx: 56.0, ty: 34.4, tags: ['crowd', 'injury'] },
    { id: 'realestate_court', name: 'Sàn BĐS & Tòa án', tx: 48.0, ty: 76.4, tags: ['records', 'cash'] },
    { id: 'plaza', name: 'Quảng trường Trung tâm', tx: 35.0, ty: 44.0, tags: ['crowd', 'injury', 'pet'] },
    { id: 'bridge_led', name: 'Cầu Đèn LED Ven Sông', tx: 60.0, ty: 52.0, tags: ['vehicle', 'water'] },
    { id: 'beach_east', name: 'Bãi biển phía Đông', tx: 104.0, ty: 48.0, tags: ['water', 'pet'] }
  ];

  const EVENT_TEMPLATES = [
    // 3 Biến cố trụ cột (Lượt 5.2)
    { id: 'fire', title: 'Cháy bùng phát!', tag: 'fire_elec', sev: 'medium', hotline: '114', reward: 80, idxKey: 'satisfaction', delta: 4, actionLabel: '🧯 Dập lửa khẩn cấp [E]' },
    { id: 'theft', title: 'Móc túi / Trộm cắp!', tag: 'cash', sev: 'medium', hotline: '113', reward: 60, idxKey: 'security', delta: 4, actionLabel: '🚔 Khống chế nghi phạm [E]' },
    { id: 'traffic_crash', title: 'Va chạm giao thông & kẹt xe!', tag: 'vehicle', sev: 'medium', hotline: '113', reward: 70, idxKey: 'traffic', delta: 4, actionLabel: '🚧 Điều tiết & sơ cứu [E]' },
    // 4 Biến cố nhẹ (Lượt 5.3)
    { id: 'lost_pet', title: 'Thú cưng đi lạc!', tag: 'pet', sev: 'mild', hotline: '113', reward: 40, idxKey: 'satisfaction', delta: 2, actionLabel: '🐾 Dắt thú lạc về Trạm [E]' },
    { id: 'faint', title: 'Người dân bị ngất / kiệt sức!', tag: 'injury', sev: 'mild', hotline: '115', reward: 45, idxKey: 'health', delta: 4, actionLabel: '🚑 Sơ cứu & gọi 115 [E]' },
    { id: 'beach_trash', title: 'Rác tràn ngập bãi biển!', tag: 'water', sev: 'mild', hotline: '114', reward: 35, idxKey: 'environment', delta: 4, actionLabel: '♻️ Thu gom rác khẩn [E]' },
    { id: 'car_breakdown', title: 'Xe hỏng giữa đường!', tag: 'vehicle', sev: 'mild', hotline: '113', reward: 35, idxKey: 'traffic', delta: 2, actionLabel: '🔧 Gọi cứu hộ Gara [E]' },
    // Biến cố vui (Lượt 5.3)
    { id: 'fun_fair', title: 'Lễ hội Hội chợ Quảng trường (+30% Xu)!', tag: 'crowd', sev: 'fun', hotline: 'LỄ', reward: 50, idxKey: 'economy', delta: 3, actionLabel: '🎉 Tham gia nhận lộc Hội chợ [E]' },
    // Biến cố lớn (Lượt 5.4)
    { id: 'storm_tide', title: 'Bão & Triều cường ven biển!', tag: 'water', sev: 'severe', hotline: '114', reward: 120, idxKey: 'environment', delta: 5, actionLabel: '🌊 Phát đồ cứu trợ & dọn bão [E]' }
  ];

  let peaceMode = localStorage.getItem(PEACE_KEY) === '1';
  let indices = (() => {
    const def = { security: 75, traffic: 75, health: 75, environment: 75, economy: 75, satisfaction: 75 };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(INDICES_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveIndices = () => { try { localStorage.setItem(INDICES_KEY, JSON.stringify(indices)); } catch (e) {} };

  const activeEvents = []; // max 2
  const cooldownByBld = {};
  const startTimeMs = Date.now();
  let stormRainTimer = 0;

  /* --- 2. THANH LOA BÁO ĐỘNG 113 / 114 / 115 GỌN Ở MÉP TRÊN --- */
  const bar = document.createElement('div');
  bar.id = 'hanEventBar';
  bar.style.cssText = 'position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:28;display:none;max-width:92vw;background:rgba(24,20,34,.92);border:1.5px solid #f59e0b;border-radius:6px;padding:6px 10px;color:#fff4de;font-size:12px;align-items:center;gap:8px;flex-wrap:wrap;box-shadow:0 8px 24px rgba(0,0,0,.45)';
  document.body.appendChild(bar);

  // Xếp banner ngay dưới #gps khi GPS đang mở để hai thanh không đè nhau
  let gpsWatched = false;
  function placeEventBar() {
    const gps = document.getElementById('gps');
    const r = gps && gps.classList.contains('on') ? gps.getBoundingClientRect() : null;
    bar.style.top = r && r.height ? Math.ceil(r.bottom) + 8 + 'px' : '54px';
    if (gps && !gpsWatched) {
      gpsWatched = true;
      new MutationObserver(placeEventBar).observe(gps, { attributes: true, attributeFilter: ['class'] });
      if (window.ResizeObserver) new ResizeObserver(placeEventBar).observe(gps);
    }
  }
  window.addEventListener('resize', placeEventBar);

  function renderEventBar() {
    if (!activeEvents.length) { bar.style.display = 'none'; return; }
    const ev = activeEvents[0];
    const leftSec = Math.max(0, Math.ceil((ev.expireAt - Date.now()) / 1000));
    bar.style.display = 'flex';
    placeEventBar();
    bar.style.borderColor = ev.sev === 'fun' ? '#22c55e' : (ev.sev === 'severe' ? '#ef4444' : '#f59e0b');
    bar.innerHTML =
      '<span><b>[' + esc(ev.hotline) + '] ' + esc(ev.title) + '</b> · ' + esc(ev.place.name) + ' (' + leftSec + 's)</span>' +
      '<button id="evGoBtn" class="on" style="padding:2px 7px;font-size:11px">📍 Tới hiện trường</button>' +
      '<button id="evHotBtn" style="padding:2px 7px;font-size:11px">🗺️ Điểm nóng (' + activeEvents.length + ')</button>';
    bar.querySelector('#evGoBtn').onclick = () => {
      if (typeof ENGINE !== 'undefined' && ENGINE.load) ENGINE.load('city', ev.place.tx, ev.place.ty);
    };
    bar.querySelector('#evHotBtn').onclick = () => openHotspotsModal();
  }

  /* --- 3. PHÁT SINH & XỬ LÝ BIẾN CỐ --- */
  async function spawnEvent(templateId) {
    if (activeEvents.length >= 2) return null;
    const now = Date.now();
    const newbie = (now - startTimeMs) < 300000; // 5 phút đầu bảo vệ người mới
    let tpl = templateId ? EVENT_TEMPLATES.find((x) => x.id === templateId) : null;
    if (!tpl) {
      const pool = EVENT_TEMPLATES.filter((t) => {
        if (peaceMode && (t.sev === 'medium' || t.sev === 'severe')) return false;
        if (newbie && t.sev === 'severe') return false;
        return true;
      });
      tpl = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!tpl) return null;

    const places = BUILDING_RISK_TAGS.filter((b) => b.tags.includes(tpl.tag) && (cooldownByBld[b.id] || 0) < now);
    const place = (places.length ? places : BUILDING_RISK_TAGS)[Math.floor(Math.random() * (places.length || BUILDING_RISK_TAGS.length))];
    cooldownByBld[place.id] = now + 180000;

    const ev = {
      localId: Date.now() + Math.floor(Math.random() * 999),
      dbId: null,
      templateId: tpl.id,
      title: tpl.title,
      sev: tpl.sev,
      hotline: tpl.hotline,
      reward: tpl.reward,
      idxKey: tpl.idxKey,
      delta: tpl.delta,
      actionLabel: tpl.actionLabel,
      place,
      x: place.tx * TS,
      y: place.ty * TS,
      expireAt: now + 90000 // 90s không ai xử lý -> NPC tự dọn
    };

    const rpc = await callRpc('rpc_spawn_event', {
      p_template_id: tpl.id, p_title: tpl.title, p_severity: tpl.sev,
      p_building_id: place.id, p_reward_xu: tpl.reward
    });
    if (rpc && rpc.ok) ev.dbId = rpc.event_id;

    activeEvents.push(ev);
    if (tpl.id === 'storm_tide') stormRainTimer = 45;
    snd(tpl.sev === 'fun' ? 760 : 480, 0.14, 'triangle', 0.08);
    toast('📢 [' + tpl.hotline + '] ' + tpl.title + ' tại ' + place.name + '!');
    renderEventBar();
    return ev;
  }

  async function resolveEvent(ev, byPlayer) {
    const idx = activeEvents.indexOf(ev);
    if (idx < 0) return;
    activeEvents.splice(idx, 1);

    const c = getSbCfg();
    const dlt = byPlayer ? ev.delta : -Math.max(2, Math.floor(ev.delta / 2));
    indices[ev.idxKey] = Math.max(0, Math.min(100, (indices[ev.idxKey] || 75) + dlt));
    indices.satisfaction = Math.max(0, Math.min(100, indices.satisfaction + (byPlayer ? 2 : -3)));
    saveIndices();

    if (ev.dbId) {
      await callRpc('rpc_resolve_event', {
        p_event_id: ev.dbId,
        p_user_id: byPlayer ? c.uid : 'npc_auto',
        p_role: 'citizen',
        p_success: !!byPlayer,
        p_index_key: ev.idxKey,
        p_index_delta: dlt
      });
    }

    if (byPlayer) {
      if (window.HAN_VITAL && typeof window.HAN_VITAL.useWorkEffort === 'function' && ev.sev !== 'fun') {
        window.HAN_VITAL.useWorkEffort({ stamina: 10, hunger: 6, sleep: 4 });
      }
      if (window.HAN_WALLET && ev.reward > 0) {
        window.HAN_WALLET.add(ev.reward, 'Thưởng xử lý biến cố: ' + ev.title, { buildingId: ev.place.id });
      }
      snd(880, 0.12, 'triangle', 0.09);
      if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(10, ev.sev === 'fun' ? '🎉' : '✅', '#4ade80');
      toast('✅ Đã xử lý "' + ev.title + '"! Thưởng +' + ev.reward + ' Xu & tăng chỉ số thành phố!');
    } else {
      toast('🤖 Đội NPC đã tự tới dọn hiện trường "' + ev.title + '" (chậm trễ → giảm nhẹ chỉ số).');
    }
    renderEventBar();
  }

  /* --- 4. MODAL BẢNG 6 CHỈ SỐ THÀNH PHỐ & ĐIỂM NÓNG --- */
  function openHotspotsModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'events_dashboard';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const LABELS = [
      ['security', '🛡️ An ninh'], ['traffic', '🚦 An toàn giao thông'],
      ['health', '🏥 Y tế'], ['environment', '🌿 Môi trường'],
      ['economy', '💰 Kinh tế'], ['satisfaction', '😊 Hài lòng của dân']
    ];

    let html = '<h3><span>🚨 ĐIỂM NÓNG BIẾN CỐ & 6 CHỈ SỐ THÀNH PHỐ</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;padding:7px 10px">' +
      '<span>Chế độ Yên bình: <b>' + (peaceMode ? '🟢 ĐANG BẬT (chỉ biến cố nhẹ/vui)' : '🟠 TẮT (đầy đủ biến cố)') + '</b></span>' +
      '<div style="display:flex;gap:5px"><button id="evTogglePeace">' + (peaceMode ? 'Tắt Yên bình' : 'Bật Yên bình') + '</button>' +
      '<button id="evSpawnNow" class="on">⚡ Thử phát sinh biến cố</button></div></div>';

    html += '<div class="card" style="margin-top:6px"><b>📍 Điểm nóng đang mở (' + activeEvents.length + '/2)</b>';
    if (!activeEvents.length) html += '<div style="font-size:12px;opacity:.8;margin-top:4px">Thành phố hiện đang yên bình.</div>';
    else {
      activeEvents.forEach((ev, i) => {
        html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:5px">' +
          '<span>[' + esc(ev.hotline) + '] <b>' + esc(ev.title) + '</b> · ' + esc(ev.place.name) + ' (+' + ev.reward + ' Xu)</span>' +
          '<button class="on evTp" data-i="' + i + '">Điều động tới</button></div>';
      });
    }
    html += '</div>';

    html += '<div class="card" style="margin-top:6px"><b>📊 6 Chỉ số Thành phố (Hành chính)</b>';
    LABELS.forEach(([k, lb]) => {
      const val = Math.round(indices[k] || 75);
      const col = val < 60 ? '#ef4444' : (val < 75 ? '#f59e0b' : '#22c55e');
      html += '<div style="margin-top:5px"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>' + lb + (val < 60 ? ' (Cần ưu tiên bỏ phiếu ngân sách!)' : '') + '</span><b>' + val + '/100</b></div>' +
        '<div style="height:6px;background:#1e293b;border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:' + val + '%;background:' + col + '"></i></div></div>';
    });
    html += '</div>';

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#evTogglePeace').onclick = () => {
      peaceMode = !peaceMode;
      localStorage.setItem(PEACE_KEY, peaceMode ? '1' : '0');
      openHotspotsModal();
    };
    boxEl.querySelector('#evSpawnNow').onclick = async () => { await spawnEvent(); openHotspotsModal(); };
    boxEl.querySelectorAll('.evTp').forEach((b) => {
      b.onclick = () => {
        const ev = activeEvents[Number(b.dataset.i)];
        if (ev && typeof ENGINE !== 'undefined' && ENGINE.load) {
          window.HAN_CIVIC.close();
          ENGINE.load('city', ev.place.tx, ev.place.ty);
        }
      };
    });
  }

  /* --- 5. HOOK ENGINE: VẼ HIỆN TRƯỜNG SẮC NÉT + MƯA BÃO + [E] XỬ LÝ --- */
  let spawnAcc = 0, barAcc = 0;
  if (typeof ENGINE !== 'undefined') {
    const _upd = ENGINE.update;
    ENGINE.update = function (dt) {
      const r = _upd.call(this, dt);
      if (stormRainTimer > 0) stormRainTimer = Math.max(0, stormRainTimer - dt);
      if ((spawnAcc += dt) >= 95) { // ~1.5 phút thật kiểm tra phát sinh 1 lần
        spawnAcc = 0;
        if (activeEvents.length < 1 && Math.random() < 0.65) spawnEvent();
      }
      if ((barAcc += dt) >= 1) {
        barAcc = 0;
        const now = Date.now();
        for (let i = activeEvents.length - 1; i >= 0; i--) {
          if (now >= activeEvents[i].expireAt) resolveEvent(activeEvents[i], false);
        }
        renderEventBar();
      }
      return r;
    };

    const _tg = ENGINE.tg;
    ENGINE.tg = function () {
      const base = _tg.call(this);
      if (this.m && this.m.id === 'city' && this.p) {
        for (const ev of activeEvents) {
          const d = Math.hypot(this.p.x - ev.x, this.p.y - ev.y);
          if (d < 78) return { d, t: 'city_event', o: ev, l: ev.actionLabel };
        }
      }
      return base;
    };

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'city_event' && t.o) { resolveEvent(t.o, true); return; }
      return _use.apply(this, arguments);
    };

    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      if (!m || m.id !== 'city') return;
      activeEvents.forEach((ev) => {
        L.push({
          y: ev.y + 4,
          ex() {
            const x = rnd(ev.x), y = rnd(ev.y);
            ctx.save();
            if (ev.templateId === 'fire') {
              // Ngọn lửa 3 lớp sắc nét (không shadowBlur)
              const f = Math.sin(t * 14) * 3;
              ctx.fillStyle = '#ea580c'; ctx.fillRect(x - 10, y - 16 - f, 20, 18 + f);
              ctx.fillStyle = '#facc15'; ctx.fillRect(x - 6, y - 12 - f * 0.7, 12, 13 + f * 0.7);
              ctx.fillStyle = '#fffbeb'; ctx.fillRect(x - 3, y - 7, 6, 7);
            } else if (ev.templateId === 'traffic_crash') {
              // Cọc tiêu phản quang sọc đỏ-trắng + đèn chớp
              [-14, 14].forEach((dx) => {
                ctx.fillStyle = '#dc2626'; ctx.fillRect(x + dx - 3, y - 10, 6, 10);
                ctx.fillStyle = '#ffffff'; ctx.fillRect(x + dx - 3, y - 7, 6, 3);
              });
              ctx.fillStyle = ((t * 6 | 0) % 2) ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)';
              ctx.beginPath(); ctx.arc(x, y - 8, 16, 0, Math.PI * 2); ctx.fill();
            } else {
              // Vòng điểm nóng chuẩn
              ctx.strokeStyle = ev.sev === 'fun' ? '#22c55e' : '#ef4444';
              ctx.lineWidth = 2;
              ctx.beginPath(); ctx.arc(x, y, 16 + Math.sin(t * 6) * 3, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.restore();
          }
        });
      });

      if (stormRainTimer > 0) {
        L.push({
          y: 1e9,
          ex() {
            const vw = (typeof VW === 'number') ? VW : 960;
            const vh = (typeof VH === 'number') ? VH : 600;
            ctx.save();
            ctx.fillStyle = 'rgba(15,23,42,0.22)';
            ctx.fillRect(cx, cy, vw, vh);
            ctx.strokeStyle = 'rgba(186,230,253,0.55)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let i = 0; i < 65; i++) {
              const rx = cx + ((i * 73 + t * 240) % vw);
              const ry = cy + ((i * 41 + t * 520) % vh);
              ctx.moveTo(rnd(rx), rnd(ry));
              ctx.lineTo(rnd(rx - 5), rnd(ry + 12));
            }
            ctx.stroke();
            ctx.restore();
          }
        });
      }
    });
  }

  const ctl = document.getElementById('ctl');
  if (ctl && !document.getElementById('evQuickBtn')) {
    const btn = document.createElement('button');
    btn.id = 'evQuickBtn';
    btn.textContent = '🚨 Điểm nóng & Chỉ số';
    btn.onclick = () => openHotspotsModal();
    ctl.appendChild(btn);
  }

  window.HAN_EVENTS = { spawn: spawnEvent, open: openHotspotsModal, active: activeEvents, indices: () => indices, riskTags: BUILDING_RISK_TAGS };
})();
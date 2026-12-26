/* =====================================================================
   web/js/han_academy.js — 🏫 Hân Academy (PHẦN 1 + 2 + 3 — BẢN HOÀN CHỈNH)
   ---------------------------------------------------------------------
   Thế giới trường học 2D top-down, module ĐỘC LẬP (không sửa code cũ):
     • 1 map liên thông: Cổng trường & Sân chính, Thư viện, Căn tin
       + lối đi tới Dãy phòng học / Khu CLB / Sân thể thao ("Sắp mở cửa")
     • Camera mượt, va chạm, Y-sorting, bóng đổ mềm, ánh đèn, lá rơi, hạt nắng
     • Nhân vật dùng skin từ user_skins (qua /api/skin/me + cache của Xưởng Skin)
       và cấp độ từ user_progress (qua /api/progress/me) — chỉ gọi 1 lần khi vào map
     • WASD / phím mũi tên / Joystick cảm ứng
   API:  window.HanAcademy = { open, close, isOpen }
   Map 2D DUY NHẤT của app (Kho Map cũ đã xóa): world_map.js chỉ còn là lớp chuyển tiếp sang file này.
   Nhân vật vẽ bằng HanSkinRenderer (Pony Town pixel) khi có skin_config, không có thì dùng ảnh tĩnh.
   ===================================================================== */
(function () {
  'use strict';

  /* ---------------------------- 1. HẰNG SỐ & CẤU HÌNH MÁY YẾU ---------------------------- */
  const TOKEN_KEY = 'giahan_auth_token_v1';          // trùng app.js
  const USER_KEY = 'giahan_auth_user_v1';            // trùng app.js
  const ACTIVE_SKIN_KEY = 'han_skin_active_v1';      // cache skin do hub_and_skin.js ghi
  const STATS_KEY = 'han_world_stats_v1';            // cache level dùng chung với world_map.js
  const PERF_KEY = 'han_perf_lite_v1';               // '1' = chế độ Máy yếu (tiết kiệm RAM/CPU), '0' = Chuẩn
  const SKIN_CACHE_MAX = 32;                         // giới hạn số skin lưu trong RAM (LRU)
  const MW = 1920, MH = 1440;                        // kích thước thế giới (đơn vị logic)
  const SPRITE_H = 58;                               // chiều cao nhân vật
  const SPEED = 135;                                 // tốc độ đi (đv/giây)

  function detectLowSpec() { // tự nhận diện điện thoại/máy tính RAM thấp hoặc nhân CPU yếu
    try {
      const mem = Number(navigator.deviceMemory) || 0;
      const cores = Number(navigator.hardwareConcurrency) || 0;
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (conn && conn.saveData) return true;
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      if (mem > 0 && mem <= 4) return true;
      const sw = Math.min((window.screen && screen.width) || innerWidth, (window.screen && screen.height) || innerHeight);
      if (cores > 0 && cores <= 4 && sw <= 820) return true;
    } catch (_) {}
    return false;
  }
  function loadPerfPref() {
    try {
      const v = localStorage.getItem(PERF_KEY);
      if (v === '1') return { lite: true, manual: true };
      if (v === '0') return { lite: false, manual: true };
    } catch (_) {}
    return { lite: detectLowSpec(), manual: false };
  }

  /* ---------------------------- 2. TIỆN ÍCH & TEXTURE DÙNG CHUNG (0 CẤP PHÁT MỖI FRAME) ---------------------------- */
  function api(p) { // dùng apiUrl của app nếu có, không tạo API mới
    if (typeof window.apiUrl === 'function') return window.apiUrl(p);
    const saved = (localStorage.getItem('giahan_api_base') || '').trim();
    const isLocal = ['localhost', '127.0.0.1', ''].indexOf(location.hostname) !== -1;
    const base = saved || (isLocal ? 'http://127.0.0.1:3000' : (window.__giaHanApiBase || location.origin));
    return base.replace(/\/+$/, '') + '/' + String(p || '').replace(/^\/+/, '');
  }
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function readJson(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } }
  function token() { return localStorage.getItem(TOKEN_KEY) || ''; }
  function user() { return readJson(USER_KEY) || {}; }
  function scope() { const u = String(user().username || '').trim().toLowerCase(); return u ? encodeURIComponent(u) : 'guest'; }
  function myName() { const u = user(); return String(u.display_name || u.displayName || u.name || u.username || 'Bạn').trim().slice(0, 24) || 'Bạn'; }
  function prng(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function ell(g, x, y, rx, ry, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
  function rr(g, x, y, w, h, r, keep) { if (!keep) g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fillRR(g, x, y, w, h, r, c) { g.fillStyle = c; rr(g, x, y, w, h, r); g.fill(); }

  // Các texture gradient nhỏ vẽ sẵn 1 lần (~28KB tổng) để không phải gọi createRadialGradient mỗi khung hình
  const sharedTex = { shadow: null, light: null, pro: null, auras: {} };
  function makeRadialTex(sz, stops) {
    const c = document.createElement('canvas'); c.width = sz; c.height = sz;
    const g = c.getContext('2d'), h = sz / 2, gr = g.createRadialGradient(h, h, 0, h, h, h);
    for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = gr; g.fillRect(0, 0, sz, sz);
    return c;
  }
  function softShadow(g, x, y, rx, ry, a) { // bóng đổ mềm siêu nhẹ bằng drawImage (0 gradient/frame)
    if (rx <= 0 || ry <= 0 || a <= 0.005) return;
    if (!sharedTex.shadow) sharedTex.shadow = makeRadialTex(48, [[0, 'rgba(40,30,20,1)'], [0.6, 'rgba(40,30,20,0.6)'], [1, 'rgba(40,30,20,0)']]);
    const prev = g.globalAlpha;
    g.globalAlpha = prev * a;
    g.drawImage(sharedTex.shadow, x - rx, y - ry, rx * 2, ry * 2);
    g.globalAlpha = prev;
  }
  function warmLightTex() {
    if (!sharedTex.light) sharedTex.light = makeRadialTex(72, [[0, 'rgba(255,200,120,1)'], [0.55, 'rgba(255,200,120,0.42)'], [1, 'rgba(255,200,120,0)']]);
    return sharedTex.light;
  }
  function proHaloTex() {
    if (!sharedTex.pro) sharedTex.pro = makeRadialTex(64, [[0.12, 'rgba(255,232,162,0.88)'], [0.65, 'rgba(242,188,88,0.92)'], [1, 'rgba(242,188,88,0)']]);
    return sharedTex.pro;
  }
  function auraBackTex(rgb) {
    if (!sharedTex.auras[rgb]) sharedTex.auras[rgb] = makeRadialTex(56, [[0.15, 'rgba(' + rgb + ',0.62)'], [0.6, 'rgba(' + rgb + ',0.25)'], [1, 'rgba(' + rgb + ',0)']]);
    return sharedTex.auras[rgb];
  }
  function blob(g, cx, cy, rx, ry, rnd, n) { // đa giác bo mềm, méo nhẹ (đá, bụi, tán lá)
    n = n || 7; const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = 0.82 + rnd() * 0.3; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    g.beginPath();
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p[0], p[1], mx, my); }
    const p0 = pts[0], q0 = pts[1]; g.quadraticCurveTo(p0[0], p0[1], (p0[0] + q0[0]) / 2, (p0[1] + q0[1]) / 2); g.closePath();
  }

  /* ---------------------------- 3. DỮ LIỆU MAP ---------------------------- */
  const LIB = { x: 200, y: 240, w: 580, h: 470, d0: 450, d1: 530 };   // Thư viện
  const CAN = { x: 1180, y: 300, w: 540, h: 410, d0: 1410, d1: 1490 }; // Căn tin
  const PLAZA = { x: 960, y: 1070, r: 175 };                          // Sân chính
  const SPAWN = { x: 960, y: 1262 };                                   // ngay trong cổng trường
  const PATHS = [ // lối lát đá [x,y,w,h]
    [56, 1036, 1808, 84],   // trục Đông – Tây (CLB ↔ Sân thể thao)
    [918, 130, 84, 940],    // lên Dãy phòng học
    [918, 1070, 84, 340],   // xuống Cổng trường
    [448, 700, 84, 350],    // vào Thư viện
    [1408, 700, 84, 350]    // vào Căn tin
  ];
  const ZONES = [ // tên khu vực hiển thị ở HUD
    { n: '📚 Thư viện', r: [LIB.x, LIB.y, LIB.w, LIB.h + 10] },
    { n: '🥤 Căn tin', r: [CAN.x, CAN.y, CAN.w, CAN.h + 10] },
    { n: '🏫 Dãy phòng học', r: [880, 40, 160, 520] },
    { n: '🎨 Khu CLB', r: [40, 980, 300, 200] },
    { n: '⚽ Sân thể thao', r: [1600, 980, 300, 200] },
    { n: '🌳 Sân chính', r: [600, 820, 720, 470] },
    { n: '🚪 Cổng trường', r: [700, 1290, 520, 150] }
  ];
  function zoneAt(x, y) { for (let i = 0; i < ZONES.length; i++) { const r = ZONES[i].r; if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) return ZONES[i].n; } return '🍃 Khuôn viên'; }

  /* ---------------------------- 4. NỀN TĨNH (vẽ 1 lần) ---------------------------- */
  function drawGrass(g) {
    g.fillStyle = '#9cc47a'; g.fillRect(0, 0, MW, MH);
    const r = prng(11);
    for (let i = 0; i < 260; i++) { // mảng cỏ đậm/nhạt mềm
      const x = r() * MW, y = r() * MH, rad = 40 + r() * 120;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const c = r() < 0.5 ? '120,170,90' : '178,210,128';
      gr.addColorStop(0, 'rgba(' + c + ',.35)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) { // bụi cỏ nhỏ
      const x = r() * MW, y = r() * MH, h = 3 + r() * 4;
      g.strokeStyle = r() < 0.6 ? 'rgba(92,140,70,.55)' : 'rgba(190,220,140,.6)'; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(x - 2, y - h); g.lineTo(x, y); g.lineTo(x + 2, y - h * 0.9); g.stroke();
    }
    const fl = ['#fff6e8', '#ffe08a', '#f7b6c8', '#c9b8f0'];
    for (let i = 0; i < 520; i++) { // hoa dại lấm tấm theo cụm
      const cx = r() * MW, cy = r() * MH, c = fl[Math.floor(r() * fl.length)];
      for (let k = 0; k < 3; k++) { const x = cx + (r() - 0.5) * 18, y = cy + (r() - 0.5) * 12; ell(g, x, y + 1, 2.4, 1.2, 'rgba(60,90,40,.25)'); ell(g, x, y, 2, 2, c); ell(g, x, y, 0.8, 0.8, '#e9a03b'); }
    }
  }
  function stones(g, clipFn, seed, cell) { // lát đá không đều trong vùng cắt
    const r = prng(seed); cell = cell || 22;
    g.save(); clipFn(); g.clip();
    g.fillStyle = '#b39f80'; g.fillRect(0, 0, MW, MH); // mạch đất giữa đá
    const cols = ['#d9ccb2', '#cfc1a5', '#e3d7bf', '#c8b899', '#d4c4a6'];
    for (let y = 0, row = 0; y < MH; y += cell * 0.78, row++) {
      for (let x = (row % 2) * cell * 0.5; x < MW; x += cell) {
        const cx = x + (r() - 0.5) * 5, cy = y + (r() - 0.5) * 4;
        blob(g, cx, cy + 1.5, cell * 0.47, cell * 0.36, r, 7); g.fillStyle = 'rgba(90,70,50,.25)'; g.fill();
        blob(g, cx, cy, cell * 0.46, cell * 0.35, r, 7); g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fill();
        if (r() < 0.25) { g.fillStyle = 'rgba(120,160,90,.35)'; g.beginPath(); g.arc(cx + cell * 0.4, cy + 3, 2, 0, 7); g.fill(); } // rêu lấm tấm
      }
    }
    g.restore();
  }
  function pathClip(g) { return function () { g.beginPath(); PATHS.forEach(function (p) { rr(g, p[0], p[1], p[2], p[3], 30, true); }); g.moveTo(PLAZA.x + PLAZA.r, PLAZA.y); g.arc(PLAZA.x, PLAZA.y, PLAZA.r, 0, Math.PI * 2); }; }
  function woodFloor(g, R, base, seed) {
    const r = prng(seed);
    g.fillStyle = base; g.fillRect(R.x, R.y, R.w, R.h);
    for (let y = R.y, row = 0; y < R.y + R.h; y += 18, row++) {
      g.fillStyle = row % 2 ? 'rgba(110,60,25,.10)' : 'rgba(255,225,180,.08)'; g.fillRect(R.x, y, R.w, 18);
      g.fillStyle = 'rgba(90,50,20,.22)'; g.fillRect(R.x, y + 17, R.w, 1);
      for (let x = R.x + (row % 3) * 40 + r() * 30; x < R.x + R.w; x += 90 + r() * 50) g.fillRect(x, y, 1.2, 18);
    }
  }
  function tileFloor(g, R) {
    g.save(); g.beginPath(); g.rect(R.x, R.y, R.w, R.h); g.clip(); g.fillStyle = '#cdb38c'; g.fillRect(R.x, R.y, R.w, R.h);
    for (let y = R.y, i = 0; y < R.y + R.h; y += 34, i++) for (let x = R.x, j = 0; x < R.x + R.w; x += 34, j++) {
      fillRR(g, x + 1, y + 1, 32, 32, 4, (i + j) % 2 ? '#efe1c6' : '#e2cba6');
    }
    g.fillStyle = 'rgba(255,240,210,.12)'; g.fillRect(R.x, R.y, R.w, R.h); g.restore();
  }
  function backWall(g, R, face, trim, kind) { // tường sau (nhìn thấy mặt tường)
    g.fillStyle = trim; g.fillRect(R.x - 4, R.y - 12, R.w + 8, 14); // mép mái
    const gr = g.createLinearGradient(0, R.y, 0, R.y + 70); gr.addColorStop(0, face); gr.addColorStop(1, kind === 'lib' ? '#a8784f' : '#dcc7a0');
    g.fillStyle = gr; g.fillRect(R.x, R.y, R.w, 70);
    if (kind === 'lib') { g.fillStyle = 'rgba(80,45,20,.18)'; for (let x = R.x; x < R.x + R.w; x += 22) g.fillRect(x, R.y, 1.5, 70); }
    g.fillStyle = trim; g.fillRect(R.x, R.y + 64, R.w, 8); // len chân tường
    softShadowRect(g, R.x, R.y + 72, R.w, 16);
    g.fillStyle = trim; g.fillRect(R.x - 4, R.y, 20, R.h + 10); g.fillRect(R.x + R.w - 16, R.y, 20, R.h + 10); // tường hai bên
  }
  function softShadowRect(g, x, y, w, h) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(50,30,15,.28)'); gr.addColorStop(1, 'rgba(50,30,15,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h); }
  function windowOnWall(g, x, y, w, h) {
    fillRR(g, x - 5, y - 5, w + 10, h + 10, 6, '#7a4f2c');
    const sky = g.createLinearGradient(0, y, 0, y + h); sky.addColorStop(0, '#bfe3f2'); sky.addColorStop(1, '#fbe7c3');
    g.fillStyle = sky; g.fillRect(x, y, w, h);
    ell(g, x + w * 0.3, y + h * 0.8, w * 0.35, h * 0.3, '#8fc27a'); ell(g, x + w * 0.75, y + h * 0.85, w * 0.3, h * 0.25, '#7eb46b'); // cây ngoài cửa sổ
    g.fillStyle = '#7a4f2c'; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h / 2 - 2, w, 4);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x + 6, y + h - 4); g.lineTo(x + 18, y + 4); g.lineTo(x + 26, y + 4); g.lineTo(x + 14, y + h - 4); g.fill();
  }
  function hedgeBand(g) { // hàng rào cây bao quanh map
    const r = prng(5);
    const put = function (x, y) { softShadow(g, x, y + 10, 26, 10, 0.25); blob(g, x, y, 24, 20, r, 8); g.fillStyle = '#5f9a55'; g.fill(); blob(g, x - 5, y - 6, 14, 10, r, 7); g.fillStyle = '#7db86a'; g.fill(); };
    for (let x = 0; x <= MW; x += 30) { put(x, 18 + r() * 8); if (Math.abs(x - 960) > 80) put(x, MH - 18 - r() * 6); }
    for (let y = 0; y <= MH; y += 30) { put(14 + r() * 6, y); put(MW - 14 - r() * 6, y); }
  }
  function buildGround(gs) {
    gs = gs || 1;
    const c = document.createElement('canvas');
    c.width = Math.round(MW * gs); c.height = Math.round(MH * gs);
    const g = c.getContext('2d', { alpha: false }) || c.getContext('2d');
    if (gs !== 1) g.scale(gs, gs);
    drawGrass(g);
    // viền đất mềm quanh lối đi (không dùng g.filter blur để tránh tốn thêm 11–22MB bộ đệm trên điện thoại yếu)
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    pathClip(g)();
    g.strokeStyle = 'rgba(150,130,90,.24)'; g.lineWidth = 16; g.stroke();
    g.strokeStyle = 'rgba(150,130,90,.32)'; g.lineWidth = 8; g.stroke();
    g.restore();
    stones(g, pathClip(g), 77, 22);
    // vòng đá trang trí ở sân chính
    g.strokeStyle = 'rgba(140,120,95,.5)'; g.lineWidth = 3; g.beginPath(); g.arc(PLAZA.x, PLAZA.y, PLAZA.r - 6, 0, 7); g.stroke();
    // Thư viện
    woodFloor(g, LIB, '#c8915c', 3);
    g.save(); g.globalAlpha = 0.9; fillRR(g, 610, 360, 150, 110, 26, '#c9867a'); fillRR(g, 618, 368, 134, 94, 22, '#e2a493'); g.restore(); // thảm góc chill
    backWall(g, LIB, '#c48d5c', '#6b4429', 'lib');
    windowOnWall(g, 625, 254, 110, 46);
    const beam = g.createLinearGradient(680, 300, 700, 470); beam.addColorStop(0, 'rgba(255,236,190,.45)'); beam.addColorStop(1, 'rgba(255,236,190,0)'); // vệt nắng qua cửa sổ
    g.fillStyle = beam; g.beginPath(); g.moveTo(628, 312); g.lineTo(738, 312); g.lineTo(770, 480); g.lineTo(650, 480); g.closePath(); g.fill();
    g.fillStyle = '#f6ecd8'; g.font = '700 15px Georgia,serif'; g.textAlign = 'center'; g.fillText('Thư viện', 330, LIB.y - 18);
    // Căn tin
    tileFloor(g, CAN);
    backWall(g, CAN, '#f3e4c6', '#8a5a36', 'can');
    fillRR(g, 1250, 308, 150, 36, 6, '#3f4a3c'); // bảng menu phấn
    g.fillStyle = '#f4efe2'; g.font = '600 11px Georgia,serif'; g.textAlign = 'left';
    g.fillText('Trà sữa 15k · Nước cam 12k', 1260, 323); g.fillText('Bánh mì 15k · Sữa chua 10k', 1260, 337);
    windowOnWall(g, 1560, 318, 90, 38);
    g.fillStyle = '#6b4429'; g.font = '700 15px Georgia,serif'; g.textAlign = 'center'; g.fillText('Căn tin', 1300, CAN.y - 18);
    // nắp tường trước (chỉ phần nền, mặt tường là prop để Y-sort)
    hedgeBand(g);
    return c;
  }

  /* ---------------------------- 5. ĐỒ VẬT (sprite cache + Y-sort) ---------------------------- */
  const spriteCache = new Map();
  function spriteScale() { return S.lite ? 1 : (S.isTouch ? 1.4 : 1.75); }
  function sprite(key, w, h, ax, ay, fn) { // vẽ 1 lần vào canvas nhỏ theo mức RAM thiết bị, dùng lại mãi
    let s = spriteCache.get(key); if (s) return s;
    const sc = spriteScale();
    const c = document.createElement('canvas'); c.width = Math.ceil(w * sc); c.height = Math.ceil(h * sc);
    const g = c.getContext('2d'); g.scale(sc, sc); g.translate(ax, ay); fn(g);
    s = { c: c, w: w, h: h, ax: ax, ay: ay }; spriteCache.set(key, s); return s;
  }
  function blit(g, s, x, y) { g.drawImage(s.c, x - s.ax, y - s.ay, s.w, s.h); }

  function sTrunk(v) { return sprite('trunk' + v, 90, 40, 45, 20, function (g) {
    softShadow(g, 4, 6, 40, 13, 0.32);
    g.fillStyle = '#7a5235'; g.beginPath(); g.moveTo(-7, 4); g.quadraticCurveTo(-5, -14, -4, -22); g.lineTo(5, -22); g.quadraticCurveTo(5, -12, 8, 4); g.quadraticCurveTo(0, 7, -7, 4); g.fill();
    g.fillStyle = 'rgba(255,220,180,.18)'; g.fillRect(-4, -20, 2.5, 22);
  }); }
  function sCanopy(v) { return sprite('canopy' + v, 120, 120, 60, 112, function (g) {
    const r = prng(40 + v * 7), tones = [['#5d9650', '#78b05f', '#9ccc7a'], ['#4f8a52', '#6aa563', '#93c784'], ['#6c9a4a', '#88b65c', '#b5d888']][v % 3];
    g.fillStyle = 'rgba(40,60,30,.25)'; blob(g, 2, -46, 50, 42, r, 9); g.fill();
    for (let i = 0; i < 7; i++) { blob(g, (r() - 0.5) * 46, -52 + (r() - 0.5) * 36, 24 + r() * 8, 20 + r() * 6, r, 8); g.fillStyle = tones[0]; g.fill(); }
    for (let i = 0; i < 6; i++) { blob(g, (r() - 0.6) * 38, -60 + (r() - 0.6) * 30, 17 + r() * 6, 14 + r() * 5, r, 7); g.fillStyle = tones[1]; g.fill(); }
    for (let i = 0; i < 5; i++) { blob(g, -10 + (r() - 0.6) * 26, -70 + (r() - 0.6) * 20, 9 + r() * 5, 7 + r() * 4, r, 7); g.fillStyle = tones[2]; g.fill(); }
    if (v === 2) for (let i = 0; i < 10; i++) ell(g, (r() - 0.5) * 70, -50 + (r() - 0.5) * 50, 2.2, 2.2, '#f7c6d4'); // cây hoa
  }); }
  function sBush(v) { return sprite('bush' + v, 60, 46, 30, 36, function (g) {
    const r = prng(90 + v); softShadow(g, 2, 2, 26, 8, 0.3);
    blob(g, 0, -12, 24, 15, r, 8); g.fillStyle = '#5f9a55'; g.fill(); blob(g, -5, -17, 15, 10, r, 7); g.fillStyle = '#7db86a'; g.fill();
    if (v % 2) for (let i = 0; i < 6; i++) ell(g, (r() - 0.5) * 36, -14 + (r() - 0.5) * 16, 2.2, 2.2, ['#fff3e0', '#ffd27a', '#f5a8bd'][i % 3]);
  }); }
  function sBench() { return sprite('bench', 80, 50, 40, 40, function (g) {
    softShadow(g, 0, 2, 36, 9, 0.3);
    g.fillStyle = '#8f8a82'; fillRR(g, -30, -12, 8, 14, 2, '#8f8a82'); fillRR(g, 22, -12, 8, 14, 2, '#8f8a82'); // chân đá
    fillRR(g, -34, -24, 68, 14, 5, '#b9b3a8'); fillRR(g, -34, -24, 68, 6, 4, '#d4cfc5'); // mặt ghế đá
    g.fillStyle = 'rgba(110,150,90,.4)'; g.beginPath(); g.arc(-26, -14, 3, 0, 7); g.fill();
  }); }
  function sLamp() { return sprite('lamp', 40, 100, 20, 92, function (g) {
    softShadow(g, 3, 2, 12, 5, 0.3);
    fillRR(g, -6, -6, 12, 8, 3, '#4a4038'); g.fillStyle = '#5a4e44'; g.fillRect(-2, -70, 4, 66);
    fillRR(g, -9, -84, 18, 16, 5, '#4a4038'); fillRR(g, -6, -81, 12, 10, 3, '#ffe2a0'); g.fillStyle = '#4a4038'; g.beginPath(); g.moveTo(-11, -84); g.lineTo(0, -91); g.lineTo(11, -84); g.fill();
  }); }
  function sBoard() { return sprite('board', 90, 90, 45, 80, function (g) {
    softShadow(g, 0, 2, 36, 8, 0.3);
    g.fillStyle = '#6e4a2e'; g.fillRect(-32, -50, 5, 52); g.fillRect(27, -50, 5, 52);
    fillRR(g, -38, -74, 76, 44, 5, '#7b5233'); fillRR(g, -34, -70, 68, 36, 3, '#c7a77c');
    const notes = [['#fff4d6', -28, -66], ['#ffd9e1', -6, -64], ['#dff0d0', 14, -67], ['#e3e6ff', -20, -50]];
    notes.forEach(function (n, i) { g.save(); g.translate(n[1] + 8, n[2] + 7); g.rotate((i % 2 ? 1 : -1) * 0.08); fillRR(g, -8, -7, 16, 14, 1.5, n[0]); g.fillStyle = 'rgba(80,60,50,.35)'; g.fillRect(-5, -3, 10, 1); g.fillRect(-5, 0, 7, 1); g.restore(); });
    ell(g, -20, -66, 1.6, 1.6, '#d9534f'); ell(g, 2, -64, 1.6, 1.6, '#3d7cc9');
  }); }
  function sSign(label) { return sprite('sign' + label, 120, 80, 60, 70, function (g) {
    softShadow(g, 0, 2, 22, 6, 0.3);
    g.fillStyle = '#7a5235'; g.fillRect(-3, -36, 6, 38);
    g.save(); g.rotate(-0.03); fillRR(g, -46, -62, 92, 32, 6, '#8d6038'); fillRR(g, -43, -59, 86, 26, 4, '#b98a59');
    g.fillStyle = 'rgba(90,55,25,.25)'; g.fillRect(-43, -48, 86, 1);
    g.fillStyle = '#4a2e18'; g.textAlign = 'center'; g.font = '700 9.5px Georgia,serif'; g.fillText(label, 0, -49); g.font = 'italic 8.5px Georgia,serif'; g.fillText('Sắp mở cửa', 0, -38); g.restore();
  }); }
  function sFence(len, vertical) { return sprite('fence' + len + vertical, vertical ? 30 : len + 20, vertical ? len + 40 : 50, vertical ? 15 : 10, vertical ? len + 30 : 40, function (g) {
    g.fillStyle = '#9b7048';
    if (!vertical) { softShadowRect(g, 0, 0, len, 8); for (let x = 0; x <= len; x += 20) fillRR(g, x - 3, -30, 6, 32, 2, '#8d6038'); fillRR(g, -2, -24, len + 4, 5, 2, '#b98a59'); fillRR(g, -2, -12, len + 4, 5, 2, '#b98a59'); }
    else { g.fillStyle = 'rgba(40,30,20,.18)'; g.fillRect(3, -len - 8, 8, len + 10); fillRR(g, -2.5, -len - 16, 5, len + 4, 2, '#b98a59'); for (let y = -len; y <= 0; y += 25) { fillRR(g, -5, y - 16, 10, 18, 3, '#8d6038'); ell(g, 0, y - 16, 5, 2.5, '#a8794c'); } }
  }); }
  function sPillar() { return sprite('pillar', 50, 120, 25, 110, function (g) {
    softShadow(g, 3, 2, 24, 8, 0.32);
    fillRR(g, -16, -96, 32, 98, 4, '#d8cbb3'); fillRR(g, -16, -96, 32, 10, 4, '#b8a78b'); fillRR(g, -19, -104, 38, 10, 3, '#a8977c');
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(6, -86, 10, 86);
    ell(g, 0, -110, 7, 5, '#ffe2a0');
  }); }
  function sArch() { return sprite('arch', 200, 60, 100, 130, function (g) { // vòm cổng (vẽ cao trên đầu)
    g.fillStyle = '#7a5235'; g.beginPath(); g.moveTo(-76, -100); g.quadraticCurveTo(0, -128, 76, -100); g.lineTo(76, -90); g.quadraticCurveTo(0, -116, -76, -90); g.fill();
    fillRR(g, -46, -116, 92, 20, 6, '#8d6038'); fillRR(g, -43, -113, 86, 14, 4, '#e9d6ae');
    g.fillStyle = '#5a3a20'; g.font = '700 10px Georgia,serif'; g.textAlign = 'center'; g.fillText('HÂN ACADEMY', 0, -102);
    for (let i = -3; i <= 3; i++) ell(g, i * 20, -96 - (9 - Math.abs(i) * 2), 3, 3, i % 2 ? '#f7b6c8' : '#9fcf84'); // dây hoa
  }); }
  function sShelf(seed) { return sprite('shelf' + seed, 90, 110, 45, 100, function (g) {
    softShadow(g, 0, 2, 44, 8, 0.32);
    fillRR(g, -40, -96, 80, 98, 4, '#6b4429'); fillRR(g, -36, -92, 72, 90, 3, '#4f311d');
    const r = prng(seed), bc = ['#b5584a', '#4f7aa6', '#6a9a5b', '#d7a24a', '#8a6aa8', '#c97e5a', '#e8dcc0', '#5f8f8a'];
    for (let row = 0; row < 3; row++) {
      const by = -92 + row * 30 + 28; let x = -34;
      while (x < 30) { const w = 4 + r() * 5, h = 16 + r() * 8, lean = r() < 0.08; g.save(); g.translate(x, by); if (lean) g.rotate(0.25); fillRR(g, 0, -h, w, h, 1, bc[Math.floor(r() * bc.length)]); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(1, -h + 3, w - 2, 1.5); g.restore(); x += w + 0.8 + (r() < 0.12 ? 6 : 0); }
      g.fillStyle = '#7a4f2c'; g.fillRect(-36, by, 72, 3);
    }
  }); }
  function sTable(seed) { return sprite('ltable' + seed, 150, 80, 75, 50, function (g) { // bàn học nhóm
    softShadow(g, 0, 4, 72, 16, 0.3);
    fillRR(g, -64, -30, 128, 40, 8, '#7a4d2a'); fillRR(g, -64, -34, 128, 36, 8, '#b98454');
    g.strokeStyle = 'rgba(120,70,30,.25)'; g.lineWidth = 1; for (let i = -24; i < 0; i += 7) { g.beginPath(); g.moveTo(-58, i); g.quadraticCurveTo(0, i + 2, 58, i); g.stroke(); }
    const r = prng(seed);
    g.save(); g.translate(-28, -18); g.rotate(-0.12); fillRR(g, -12, -8, 24, 15, 2, '#fff7e6'); g.fillStyle = '#d8c9a8'; g.fillRect(-0.5, -8, 1, 15); g.restore(); // sách mở
    g.save(); g.translate(8, -14); g.rotate(0.1); fillRR(g, -9, -6, 18, 5, 1, ['#4f7aa6', '#b5584a', '#6a9a5b'][Math.floor(r() * 3)]); fillRR(g, -8, -11, 16, 5, 1, '#d7a24a'); g.restore(); // chồng sách
    ell(g, 26, -12, 4.5, 3, '#f1ece2'); ell(g, 26, -13, 3, 1.8, '#9a6a44'); // cốc
    // đèn bàn
    ell(g, 48, -16, 6, 3, '#5a4a3a'); g.strokeStyle = '#5a4a3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(48, -16); g.lineTo(44, -34); g.stroke();
    g.fillStyle = '#e7b94f'; g.beginPath(); g.moveTo(36, -32); g.lineTo(52, -36); g.lineTo(50, -28); g.lineTo(38, -26); g.fill();
  }); }
  function sChair(front) { return sprite('chair' + front, 40, 50, 20, 40, function (g) {
    softShadow(g, 0, 2, 15, 5, 0.28);
    if (front) { fillRR(g, -13, -16, 26, 16, 4, '#8a5a33'); fillRR(g, -13, -16, 26, 6, 3, '#a8703f'); }
    else { fillRR(g, -13, -30, 26, 12, 4, '#8a5a33'); fillRR(g, -13, -20, 26, 18, 4, '#a8703f'); }
  }); }
  function sBeanbag(c) { return sprite('bean' + c, 50, 40, 25, 30, function (g) { softShadow(g, 0, 2, 20, 7, 0.28); const r = prng(3); blob(g, 0, -10, 19, 14, r, 8); g.fillStyle = c; g.fill(); ell(g, -5, -15, 8, 5, 'rgba(255,255,255,.2)'); }); }
  function sPlant(v) { return sprite('plant' + v, 50, 70, 25, 60, function (g) {
    softShadow(g, 0, 2, 15, 5, 0.3); const r = prng(60 + v);
    g.fillStyle = v ? '#c77a52' : '#b8805a'; g.beginPath(); g.moveTo(-11, -18); g.lineTo(11, -18); g.lineTo(8, 0); g.quadraticCurveTo(0, 3, -8, 0); g.fill(); fillRR(g, -12, -21, 24, 5, 2, '#a5653f');
    for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.2, L = 16 + r() * 14; g.save(); g.translate(0, -20); g.rotate(a + Math.PI / 2); ell(g, 0, -L / 2, 4.5, L / 2, i % 2 ? '#6aa563' : '#4f8a52'); g.restore(); }
  }); }
  function sCounter() { return sprite('counter', 330, 90, 165, 70, function (g) { // quầy nước căn tin
    softShadow(g, 0, 4, 160, 14, 0.3);
    fillRR(g, -150, -34, 300, 38, 6, '#8a5a36'); g.fillStyle = 'rgba(0,0,0,.08)'; for (let x = -140; x < 150; x += 24) g.fillRect(x, -28, 1.5, 30);
    fillRR(g, -154, -46, 308, 16, 6, '#d9b98a'); fillRR(g, -154, -46, 308, 6, 5, '#ead2a8');
    const drinks = [['#f2a65a', -120], ['#e9c46a', -96], ['#c97f9a', -72]];
    drinks.forEach(function (d) { fillRR(g, d[1] - 8, -70, 16, 26, 5, 'rgba(255,255,255,.55)'); fillRR(g, d[1] - 6, -60, 12, 15, 4, d[0]); fillRR(g, d[1] - 9, -73, 18, 5, 2, '#8a5a36'); }); // bình nước
    for (let i = 0; i < 4; i++) { const x = -30 + i * 16; fillRR(g, x - 4, -56, 8, 11, 2, '#fff8ee'); ell(g, x, -56, 4, 1.6, ['#c59563', '#f2a65a', '#9bc67a', '#e8b4c4'][i]); } // cốc trà sữa
    fillRR(g, 50, -62, 30, 18, 3, '#5d6a72'); fillRR(g, 54, -60, 22, 7, 2, '#b7e0c4'); // máy tính tiền
    fillRR(g, 100, -58, 40, 13, 5, '#f3e3c3'); ell(g, 110, -56, 7, 3.5, '#d79a5a'); ell(g, 127, -56, 7, 3.5, '#d79a5a'); // khay bánh mì
  }); }
  function sFridge() { return sprite('fridge', 70, 120, 35, 110, function (g) {
    softShadow(g, 0, 2, 30, 7, 0.3); fillRR(g, -26, -100, 52, 102, 6, '#e8eef0'); fillRR(g, -22, -94, 44, 70, 4, '#bfe0ea');
    const c = ['#f2a65a', '#9bc67a', '#e86f6f', '#f5d76e']; for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) fillRR(g, -18 + i * 10, -88 + r * 22, 6, 15, 2, c[(i + r) % 4]);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(-20, -92, 4, 66); fillRR(g, 16, -60, 3, 18, 1.5, '#9aa4a8');
  }); }
  function sRoundTable() { return sprite('rtable', 80, 60, 40, 40, function (g) {
    softShadow(g, 0, 4, 30, 9, 0.3); g.fillStyle = '#6b4429'; g.fillRect(-3, -14, 6, 16);
    ell(g, 0, -16, 28, 15, '#8a5a36'); ell(g, 0, -19, 28, 14, '#c6915f');
    ell(g, -8, -21, 4, 2.5, '#fff8ee'); ell(g, 9, -18, 4, 2.5, '#fff8ee'); ell(g, 9, -19, 2.5, 1.2, '#f2a65a');
  }); }
  function sGameTable() { return sprite('gtable', 80, 60, 40, 40, function (g) { // bàn cờ Caro gỗ ở Căn tin
    softShadow(g, 0, 4, 30, 9, 0.3); g.fillStyle = '#6b4429'; g.fillRect(-3, -14, 6, 16);
    ell(g, 0, -16, 29, 15.5, '#7c4f2d'); ell(g, 0, -19, 29, 14.5, '#c99663');
    fillRR(g, -13, -26, 22, 13, 2, '#f2dfc0'); g.strokeStyle = 'rgba(110,72,38,.45)'; g.lineWidth = 0.7;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(-13 + i * 5.5, -25); g.lineTo(-13 + i * 5.5, -14); g.moveTo(-12, -26 + i * 3.2); g.lineTo(8, -26 + i * 3.2); g.stroke(); }
    ell(g, -5, -21, 1.5, 1.1, '#5c3b22'); ell(g, 0.5, -18, 1.5, 1.1, '#3d7a68'); ell(g, -5, -18, 1.5, 1.1, '#3d7a68');
    ell(g, 16, -18, 3.8, 2.3, '#fff8ee'); ell(g, 16, -18.8, 2.3, 1.1, '#d99b52');
  }); }
  function sStool() { return sprite('stool', 30, 34, 15, 26, function (g) { softShadow(g, 0, 2, 11, 4, 0.28); g.fillStyle = '#6b4429'; g.fillRect(-1.5, -10, 3, 10); ell(g, 0, -11, 10, 6, '#8a5a36'); ell(g, 0, -13, 10, 5.5, '#b77d4c'); }); }
  function sWallFront(w, face, cap) { return sprite('wf' + w + face, w + 8, 46, 4, 36, function (g) { // tường trước (thấp) có Y-sort
    softShadowRect(g, 0, 8, w, 10); fillRR(g, 0, -10, w, 18, 2, face); g.fillStyle = cap; g.fillRect(-2, -16, w + 4, 8); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 2, w, 6);
  }); }

  /* ---------------------------- 6. DỰNG THẾ GIỚI ---------------------------- */
  const WORLD = { props: [], cols: [], lights: [], trees: [], tufts: [] };
  function add(s, x, y, col, extra) { const p = { s: s, x: x, y: y }; if (extra) Object.assign(p, extra); WORLD.props.push(p); if (col) WORLD.cols.push([x + col[0], y + col[1], col[2], col[3]]); return p; }
  function onPath(x, y, pad) { for (let i = 0; i < PATHS.length; i++) { const p = PATHS[i]; if (x > p[0] - pad && x < p[0] + p[2] + pad && y > p[1] - pad && y < p[1] + p[3] + pad) return true; } return Math.hypot(x - PLAZA.x, y - PLAZA.y) < PLAZA.r + pad; }
  function inBuilding(x, y, pad) { return [LIB, CAN].some(function (R) { return x > R.x - pad && x < R.x + R.w + pad && y > R.y - 60 - pad && y < R.y + R.h + pad; }); }
  function buildWorld() {
    if (WORLD.props.length) return;
    // biên map + tường
    WORLD.cols.push([0, 0, MW, 50], [0, 0, 46, MH], [MW - 46, 0, 46, MH], [0, 1392, MW, 48]);
    WORLD.cols.push([LIB.x, 180, LIB.w, 140], [LIB.x - 4, LIB.y, 20, LIB.h], [LIB.x + LIB.w - 16, LIB.y, 20, LIB.h]);
    WORLD.cols.push([CAN.x, 240, CAN.w, 140], [CAN.x - 4, CAN.y, 20, CAN.h], [CAN.x + CAN.w - 16, CAN.y, 20, CAN.h]);
    [[LIB, '#b98454', '#6b4429'], [CAN, '#ead9b8', '#8a5a36']].forEach(function (b) {
      const R = b[0], y = R.y + R.h - 6, wl = R.d0 - R.x, wr = R.x + R.w - R.d1;
      add(sWallFront(wl, b[1], b[2]), R.x, y, [0, -16, wl, 22]); add(sWallFront(wr, b[1], b[2]), R.d1, y, [0, -16, wr, 22]);
    });
    // Thư viện
    [250, 340, 430, 520].forEach(function (x, i) { add(sShelf(100 + i * 17), x, 336, [-40, -14, 80, 16]); });
    add(sBeanbag('#e7a86b'), 655, 432, [-16, -8, 32, 10]); add(sBeanbag('#9bbfa0'), 728, 418, [-16, -8, 32, 10]);
    add(sPlant(0), 750, 346, [-10, -6, 20, 8]); add(sPlant(1), 234, 676, [-10, -6, 20, 8]); add(sPlant(0), 746, 676, [-10, -6, 20, 8]);
    [[330, 470], [330, 610], [590, 610]].forEach(function (t, i) {
      add(sChair(false), t[0] - 30, t[1] - 34, [-11, -8, 22, 8]); add(sChair(false), t[0] + 30, t[1] - 34, [-11, -8, 22, 8]);
      add(sTable(i + 1), t[0], t[1], [-64, -30, 128, 36]);
      add(sChair(true), t[0] - 30, t[1] + 26, [-11, -8, 22, 8]); add(sChair(true), t[0] + 30, t[1] + 26, [-11, -8, 22, 8]);
      WORLD.lights.push({ x: t[0] + 44, y: t[1] - 24, r: 70, a: 0.38, f: i });
    });
    WORLD.lights.push({ x: 690, y: 380, r: 110, a: 0.16, f: 9 }); // nắng góc cửa sổ
    // Căn tin (bàn số 2 [1610, 520] dưới cửa sổ là bàn cờ Caro giải trí)
    add(sCounter(), 1370, 440, [-154, -46, 308, 48]); add(sFridge(), 1640, 394, [-26, -14, 52, 16]);
    add(sPlant(1), 1212, 400, [-10, -6, 20, 8]); add(sPlant(0), 1208, 680, [-10, -6, 20, 8]); add(sPlant(1), 1692, 680, [-10, -6, 20, 8]);
    [[1290, 520], [1610, 520], [1290, 640], [1610, 640]].forEach(function (t, i) {
      add(sStool(), t[0] - 42, t[1] - 4, [-9, -6, 18, 8]); add(sStool(), t[0] + 42, t[1] - 4, [-9, -6, 18, 8]);
      add(i === 1 ? sGameTable() : sRoundTable(), t[0], t[1], [-26, -14, 52, 18]);
      WORLD.lights.push({ x: t[0], y: t[1] - 26, r: 80, a: 0.26, f: i + 3 });
    });
    // Cổng trường & sân chính
    add(sPillar(), 900, 1404, [-16, -12, 32, 14]); add(sPillar(), 1020, 1404, [-16, -12, 32, 14]); add(sArch(), 960, 1406);
    WORLD.lights.push({ x: 900, y: 1294, r: 60, a: 0.3, f: 1 }, { x: 1020, y: 1294, r: 60, a: 0.3, f: 2 });
    add(null, PLAZA.x, PLAZA.y + 30, [PLAZA.x - 62 - PLAZA.x, -54, 124, 52], { dyn: drawFountain });
    [[840, 985], [1080, 985], [840, 1190], [1080, 1190]].forEach(function (b) { add(sBench(), b[0], b[1], [-34, -22, 68, 24]); });
    add(sBoard(), 1095, 1300, [-36, -8, 72, 10]);
    [[870, 1236], [1050, 1236], [868, 902], [1052, 902], [300, 1030], [640, 1030], [1280, 1030], [1620, 1030]].forEach(function (l, i) { add(sLamp(), l[0], l[1], [-6, -6, 12, 8]); WORLD.lights.push({ x: l[0], y: l[1] - 78, r: 85, a: 0.34, f: i + 5 }); });
    [[700, 960, 0], [1220, 960, 1], [690, 1250, 2], [1230, 1250, 0], [800, 1350, 1], [1120, 1355, 2], [300, 880, 1], [620, 880, 0], [160, 1250, 2], [420, 1310, 0],
      [1340, 880, 2], [1660, 880, 1], [1500, 1270, 0], [1760, 1290, 2], [290, 1355, 1], [840, 420, 0], [1080, 440, 1], [840, 690, 2], [1090, 700, 0], [110, 420, 1],
      [110, 700, 2], [1820, 420, 0], [1820, 780, 1], [580, 1240, 1], [1370, 1230, 2], [1100, 170, 1], [820, 180, 2], [1500, 170, 0], [420, 150, 2]
    ].forEach(function (t) { const p = add(null, t[0], t[1], [-8, -6, 16, 8], { tree: t[2], ph: (t[0] * 0.013) % 6 }); WORLD.trees.push(p); });
    [[250, 770, 1], [700, 770, 0], [1240, 770, 1], [1660, 770, 0], [520, 1365, 1], [1400, 1365, 0], [210, 1000, 1], [1720, 1180, 0], [960, 880, 1]].forEach(function (b) { if (!onPath(b[0], b[1], 8)) add(sBush(b[2]), b[0], b[1], [-20, -10, 40, 12]); });
    // 3 khu "Sắp mở cửa": rào gỗ + biển
    add(sFence(120, false), 900, 152, [0, -10, 120, 14]); add(sSign('Dãy phòng học'), 1060, 196, [-6, -6, 12, 8]);
    add(sFence(100, true), 70, 1134, [-8, -104, 16, 108]); add(sSign('Khu CLB'), 150, 1028, [-6, -6, 12, 8]);
    add(sFence(100, true), 1850, 1134, [-8, -104, 16, 108]); add(sSign('Sân thể thao'), 1770, 1028, [-6, -6, 12, 8]);
    // cỏ cao lay nhẹ (chỉ vẽ trong khung nhìn)
    const r = prng(321);
    for (let i = 0; i < 420; i++) { const x = 60 + r() * (MW - 120), y = 70 + r() * (MH - 140); if (!onPath(x, y, 14) && !inBuilding(x, y, 20)) WORLD.tufts.push([x, y, r() * 6, 0.7 + r() * 0.5]); }
  }
  function sFountainBase() { // vẽ tĩnh bồn đá + gradient mặt nước 1 lần duy nhất
    return sprite('fountain_base', 164, 110, 82, 50, function (g) {
      softShadow(g, 4, 26, 76, 22, 0.3);
      ell(g, 0, 6, 66, 38, '#a99a82'); ell(g, 0, 0, 64, 36, '#cfc3ad'); ell(g, 0, 2, 54, 29, '#6fa9b8');
      g.save(); g.beginPath(); g.ellipse(0, 2, 54, 29, 0, 0, Math.PI * 2); g.clip();
      const wg = g.createLinearGradient(0, -28, 0, 30); wg.addColorStop(0, '#9fd2dc'); wg.addColorStop(1, '#5d97a8');
      g.fillStyle = wg; g.fillRect(-60, -30, 120, 64);
      g.restore();
    });
  }
  function drawFountain(g, p, t) { // đài phun nước nhỏ: dùng nền bồn cache sẵn, chỉ vẽ gợn nước nhẹ
    const cx = PLAZA.x, cy = PLAZA.y;
    blit(g, sFountainBase(), cx, cy);
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.2;
    const rings = S.lite ? 2 : 3;
    for (let i = 0; i < rings; i++) {
      const k = ((t * 0.35 + i / rings) % 1);
      g.globalAlpha = 1 - k;
      g.beginPath(); g.ellipse(cx, cy + 2, 10 + k * 42, 5 + k * 21, 0, 0, Math.PI * 2); g.stroke();
    }
    if (!S.lite) {
      g.globalAlpha = 1;
      for (let i = 0; i < 5; i++) { const a = t * 0.4 + i; ell(g, cx + Math.cos(a) * 34, cy + 4 + Math.sin(a * 1.3) * 14, 3, 0.9, 'rgba(255,255,255,.42)'); }
    }
    g.globalAlpha = 1;
    fillRR(g, cx - 7, cy - 26, 14, 28, 4, '#d8cbb3'); ell(g, cx, cy - 26, 13, 6, '#cfc3ad'); ell(g, cx, cy - 27, 10, 4, '#7fb8c6');
    const drops = S.lite ? 4 : 8;
    for (let i = 0; i < drops; i++) {
      const k = (t * 0.9 + i / drops) % 1, a = i / drops * Math.PI * 2;
      g.globalAlpha = 1 - k;
      ell(g, cx + Math.cos(a) * k * 18, cy - 30 - Math.sin(k * Math.PI) * 14 + k * 20, 1.6, 1.6, '#e6f6fa');
    }
    g.globalAlpha = 1;
  }
  function freeWorldGraphics() { // giải phóng sạch bộ nhớ Canvas nền & sprite cache khi thoát hoặc đổi chế độ Nhẹ
    spriteCache.forEach(function (s) { if (s && s.c) { s.c.width = 0; s.c.height = 0; } });
    spriteCache.clear();
    WORLD.props.length = 0; WORLD.cols.length = 0; WORLD.lights.length = 0; WORLD.trees.length = 0; WORLD.tufts.length = 0;
    if (S.ground) { S.ground.width = 0; S.ground.height = 0; S.ground = null; S.gs = 0; }
  }


  /* ---------------------------- 7. GHẾ NGỒI & BÀN GIẢI TRÍ CĂN TIN ---------------------------- */
  const SEATS = [];
  const GAME_SPOT = { x: 1610, y: 520, px: 1610, py: 486 }; // bàn Cờ Caro dưới cửa sổ Căn tin
  function buildSeats() {
    if (SEATS.length) return;
    // 3 bàn học nhóm Thư viện (mỗi bàn 4 ghế: 2 sau, 2 trước)
    [[330, 470], [330, 610], [590, 610]].forEach(function (t, i) {
      [-35, 35].forEach(function (dx, j) {
        const d = j === 0 ? 1 : -1;
        SEATS.push({ id: 'lib_b_' + i + '_' + j, zone: 'lib', study: true, desk: true, sx: t[0] + dx, sy: t[1] - 23, sortY: t[1] - 33, dir: d, ax: t[0] + dx, ay: t[1] - 40, px: t[0] + dx, py: t[1] - 38, ex: t[0] + dx, ey: t[1] - 46 });
        SEATS.push({ id: 'lib_f_' + i + '_' + j, zone: 'lib', study: true, desk: true, sx: t[0] + dx, sy: t[1] + 21, sortY: t[1] + 27, dir: d, ax: t[0] + dx, ay: t[1] + 28, px: t[0] + dx, py: t[1] + 10, ex: t[0] + dx, ey: t[1] + 36 });
      });
    });
    // 2 ghế lười góc cửa sổ chill trong Thư viện
    SEATS.push({ id: 'lib_bean_0', zone: 'lib', study: false, desk: false, sx: 655, sy: 427, sortY: 433, dir: 1, ax: 655, ay: 432, px: 655, py: 410, ex: 655, ey: 452 });
    SEATS.push({ id: 'lib_bean_1', zone: 'lib', study: false, desk: false, sx: 728, sy: 413, sortY: 419, dir: -1, ax: 728, ay: 418, px: 728, py: 396, ex: 728, ey: 438 });
    // 4 bàn tròn Căn tin (bàn i === 1 tại [1610, 520] là bàn Cờ Caro giải trí)
    [[1290, 520], [1610, 520], [1290, 640], [1610, 640]].forEach(function (t, i) {
      const gm = i === 1;
      SEATS.push({ id: 'can_' + i + '_l', zone: 'can', game: gm, sx: t[0] - 42, sy: t[1] - 9, sortY: t[1] - 3, dir: 1, ax: t[0] - 42, ay: t[1] - 4, px: gm ? t[0] : t[0] - 42, py: gm ? t[1] + 12 : t[1] - 26, ex: t[0] - 42, ey: t[1] + 14 });
      SEATS.push({ id: 'can_' + i + '_r', zone: 'can', game: gm, sx: t[0] + 42, sy: t[1] - 9, sortY: t[1] - 3, dir: -1, ax: t[0] + 42, ay: t[1] - 4, px: gm ? t[0] : t[0] + 42, py: gm ? t[1] + 12 : t[1] - 26, ex: t[0] + 42, ey: t[1] + 14 });
    });
    // 4 ghế đá Sân chính (mỗi ghế 2 chỗ trái/phải)
    [[840, 985], [1080, 985], [840, 1190], [1080, 1190]].forEach(function (b, i) {
      SEATS.push({ id: 'bench_' + i + '_l', zone: 'yard', bench: true, sx: b[0] - 16, sy: b[1] - 10, sortY: b[1] + 1, dir: 1, ax: b[0] - 16, ay: b[1] - 6, px: b[0] - 16, py: b[1] - 28, ex: b[0] - 16, ey: b[1] + 14 });
      SEATS.push({ id: 'bench_' + i + '_r', zone: 'yard', bench: true, sx: b[0] + 16, sy: b[1] - 10, sortY: b[1] + 1, dir: -1, ax: b[0] + 16, ay: b[1] - 6, px: b[0] + 16, py: b[1] - 28, ex: b[0] + 16, ey: b[1] + 14 });
    });
  }
  function seatById(id) { if (!id) return null; for (let i = 0; i < SEATS.length; i++) if (SEATS[i].id === id) return SEATS[i]; return null; }

  /* ---------------------------- 8. DANH HIỆU 21 CẤP, PRO, SKIN & PROGRESS ---------------------------- */
  function writeJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  function myUid() { const u = user(); return String(u.id || u.user_id || u.username || 'guest'); }
  let sbClient = null;
  function getSupabase() { // tái sử dụng client Supabase có sẵn (hỗ trợ cả Realtime channel & Database)
    if (sbClient && typeof sbClient.channel === 'function') return sbClient;
    const names = ['hanSupabase', 'supabaseClient', 'supabase_client', 'sb', '_supabase'];
    for (let i = 0; i < names.length; i++) {
      const c = window[names[i]];
      if (c && typeof c.channel === 'function') { sbClient = c; return sbClient; }
    }
    const cfg = window.HAN_SUPABASE_CONFIG || {};
    const meta = function (n) { const m = document.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute('content') : ''; };
    const url = cfg.url || meta('supabase-url') || localStorage.getItem('han_supabase_url') || '';
    const key = cfg.anonKey || meta('supabase-anon-key') || localStorage.getItem('han_supabase_anon_key') || '';
    if (url && key && window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        sbClient = window.supabase.createClient(url, key, { realtime: { params: { eventsPerSecond: 12 } } });
        window.__hanSharedSupabase = sbClient;
      } catch (_) { sbClient = null; }
    }
    return sbClient;
  }
  function isPro() {
    if (ME.proOverride != null) return !!ME.proOverride;
    if (window.HanHub && typeof window.HanHub.isPro === 'function') return !!window.HanHub.isPro();
    if (($('hanVipChip') && !$('hanVipChip').hidden) || ($('hanPlanBadge') && $('hanPlanBadge').classList.contains('is-pro'))) return true;
    const u = user();
    return !!(ME.dbPro || u.is_pro || u.pro || u.plan === 'pro' || u.tier === 'pro');
  }
  function rankOf(lv, t) {
    const L = Math.max(1, parseInt(lv, 10) || 1);
    let title, color;
    if (L <= 2) { title = 'Tiểu học'; color = '#ffffff'; }
    else if (L <= 4) { title = 'THCS'; color = '#ffffff'; }
    else if (L <= 6) { title = 'THPT'; color = '#ffffff'; }
    else if (L <= 9) { title = 'Sinh viên I'; color = '#86efac'; }
    else if (L <= 12) { title = 'Sinh viên II'; color = '#86efac'; }
    else if (L <= 15) { title = 'Cử nhân'; color = '#38bdf8'; }
    else if (L <= 18) { title = 'Cử nhân Xuất sắc'; color = '#38bdf8'; }
    else if (L <= 21) { title = 'Thạc sĩ I'; color = '#fde047'; }
    else if (L <= 24) { title = 'Thạc sĩ II'; color = '#fde047'; }
    else if (L <= 27) { title = 'Thạc sĩ Ưu tú'; color = '#fde047'; }
    else if (L <= 31) { title = 'Tiến sĩ I'; color = '#fb923c'; }
    else if (L <= 35) { title = 'Tiến sĩ II'; color = '#fb923c'; }
    else if (L <= 39) { title = 'Tiến sĩ Khoa học'; color = '#fb923c'; }
    else if (L <= 44) { title = 'Phó Giáo sư'; color = '#f87171'; }
    else if (L <= 49) { title = 'Giáo sư'; color = '#f87171'; }
    else if (L <= 54) { title = 'Giáo sư Đầu ngành'; color = '#f87171'; }
    else if (L <= 64) { title = 'Học giả I'; color = 'rainbow'; }
    else if (L <= 79) { title = 'Học giả II'; color = 'rainbow'; }
    else { title = 'Học giả Vĩnh cửu'; color = 'rainbow'; }
    if (color === 'rainbow') color = 'hsl(' + Math.floor(((t || 0) * 34) % 360) + ',80%,78%)';
    return { title: title, color: color };
  }
  function levelFromXp(xp) { return Math.max(1, Math.floor(Math.max(0, Number(xp) || 0) / 100) + 1); }

  let defaultChibi = null;
  const GUEST_CFGS = [
    { shirt: '#8fb3d9', hair: '#6b4a3a' },
    { shirt: '#98bfa0', hair: '#543c2e', style: 'short' },
    { shirt: '#d8a48f', hair: '#624034', style: 'long', clip: '#f5dfa2' },
    { shirt: '#c9b38c', hair: '#4d392e', glasses: true },
    { shirt: '#a9a6cf', hair: '#5d4238' }
  ];
  const guestSprites = [null, null, null, null, null];
  function makeStudentChibi(o) {
    o = o || {};
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    const shirt = o.shirt || '#8fb3d9', hair = o.hair || '#6b4a3a', skin = o.skin || '#ffe4cf', shoe = o.shoe || '#5b4a6e';
    ell(g, 52, 121, 10, 5, shoe); ell(g, 76, 121, 10, 5, shoe);
    if (o.style === 'long') ell(g, 64, 62, 31, 26, hair);
    g.fillStyle = shirt; g.beginPath(); g.moveTo(38, 116); g.quadraticCurveTo(36, 80, 64, 76); g.quadraticCurveTo(92, 80, 90, 116); g.closePath(); g.fill();
    g.fillStyle = o.collar || '#f6f0e4'; g.beginPath(); g.moveTo(56, 78); g.lineTo(64, 90); g.lineTo(72, 78); g.fill();
    if (o.tie) { g.fillStyle = o.tie; g.beginPath(); g.moveTo(64, 86); g.lineTo(60, 98); g.lineTo(64, 103); g.lineTo(68, 98); g.closePath(); g.fill(); }
    ell(g, 64, 50, 29, 28, skin);
    g.fillStyle = hair; g.beginPath(); g.ellipse(64, 42, 32, 25, 0, Math.PI * 0.95, Math.PI * 2.05); g.fill();
    if (o.style === 'short') { ell(g, 41, 50, 5.5, 10, hair); ell(g, 87, 50, 5.5, 10, hair); }
    else if (o.style === 'long') { ell(g, 39, 58, 7.5, 19, hair); ell(g, 89, 58, 7.5, 19, hair); }
    else { ell(g, 40, 54, 7, 14, hair); ell(g, 88, 54, 7, 14, hair); }
    if (o.clip) fillRR(g, 78, 39, 10, 4.5, 2, o.clip);
    ell(g, 54, 56, 3.2, 4.4, '#3b3040'); ell(g, 74, 56, 3.2, 4.4, '#3b3040'); ell(g, 55, 54.5, 1.1, 1.3, '#fff'); ell(g, 75, 54.5, 1.1, 1.3, '#fff');
    if (o.glasses) {
      g.strokeStyle = '#5c4638'; g.lineWidth = 1.8;
      g.beginPath(); g.arc(54, 56, 7.2, 0, 7); g.stroke();
      g.beginPath(); g.arc(74, 56, 7.2, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(61.2, 56); g.lineTo(66.8, 56); g.stroke();
    }
    ell(g, 47, 64, 4.5, 2.8, 'rgba(244,140,150,.45)'); ell(g, 81, 64, 4.5, 2.8, 'rgba(244,140,150,.45)');
    g.strokeStyle = '#7a4a40'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.arc(64, 62, 4.5, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    return c;
  }
  function guestSpriteOf(keyStr) { // khởi tạo lười (lazy) từng mẫu khi thực sự cần để tiết kiệm RAM
    let h = 0; const s = String(keyStr || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    const idx = Math.abs(h) % GUEST_CFGS.length;
    if (!guestSprites[idx]) guestSprites[idx] = makeStudentChibi(GUEST_CFGS[idx]);
    return guestSprites[idx];
  }

  const ME = {
    isMe: true, key: '', uid: 'guest',
    x: SPAWN.x, y: SPAWN.y, sortY: SPAWN.y, vx: 0, vy: 0, dir: 1, moving: false,
    img: null, skinConfig: null, aura: 'none', name: 'Bạn', nameOverride: '', level: 1, xp: 0, walkT: 0, ph: 0,
    seat: null, sitK: 0, sitAt: 0, standX: SPAWN.x, standY: SPAWN.y,
    bubble: null, emote: null,
    dbPro: false, proOverride: null
  };
  const skinCache = new Map(); // uid -> { img, aura } | null (giới hạn LRU tránh phình RAM)
  const skinQueue = new Set();
  let skinTimer = 0;
  const configCache = new Map(); // uid -> skin_config (Pixel động) lấy từ /api/skin/batch hoặc user_skins
  const badConfigs = new WeakSet(); // skin_config làm HanSkinRenderer báo lỗi -> bỏ qua, dùng ảnh tĩnh
  const CONFIG_MAX_CHARS = 4000; // giới hạn độ dài skin_config gửi/nhận qua Presence
  function cleanSkinConfig(cfg) { // chỉ nhận skin_config là object JSON gọn, chống dữ liệu lạ từ người khác
    try { // JSON hỏng không được làm chết vòng lặp
      if (cfg == null || cfg === '') return null; // rỗng -> dùng ảnh tĩnh
      const text = typeof cfg === 'string' ? cfg : JSON.stringify(cfg); // chấp nhận cả chuỗi JSON từ database
      if (!text || text.length > CONFIG_MAX_CHARS) return null; // quá lớn -> bỏ
      const obj = JSON.parse(text); // tạo bản sao sạch
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null; // chỉ nhận object
    } catch (_) { return null; } // không đọc được -> null
  } // hết cleanSkinConfig
  function readMySkinConfig() { // lấy skin_config hiện tại của mình từ Xưởng Skin
    try { // phòng skin_studio.js chưa nạp
      const st = window.HanSkinStudio; // API Xưởng Skin
      return st && typeof st.getConfig === 'function' ? cleanSkinConfig(st.getConfig()) : null; // làm sạch trước khi dùng
    } catch (_) { return null; } // lỗi thì dùng ảnh tĩnh
  } // hết readMySkinConfig
  function rememberConfig(id, item) { // nhớ skin_config server trả về cho một người chơi
    const raw = item && (item.skin_config || (item.skin && item.skin.skin_config)); // hai dạng JSON có thể gặp
    const cfg = raw ? cleanSkinConfig(raw) : null; // làm sạch
    if (!id || !cfg) return; // không có gì để nhớ
    if (configCache.has(id)) configCache.delete(id); // đẩy xuống cuối để thành "mới dùng gần nhất"
    configCache.set(id, cfg); // lưu theo uid
    while (configCache.size > SKIN_CACHE_MAX) configCache.delete(configCache.keys().next().value); // giữ RAM gọn (LRU)
  } // hết rememberConfig
  function onSkinChanged(e) { // người chơi vừa lưu skin mới ở Xưởng Skin
    const d = (e && e.detail) || {}; // dữ liệu sự kiện
    ME.skinConfig = d.config !== undefined ? cleanSkinConfig(d.config) : readMySkinConfig(); // cập nhật config của mình
    if (d.image) cacheSkinImg(myUid(), String(d.image), String(d.aura || 'none'), true); // cập nhật cả ảnh tĩnh (fallback)
    if (S.on) netTrackProfile(); // báo lại cho người cùng phòng qua Presence
  } // hết onSkinChanged
  function resolveSkinConfig(a, isMe) { // chọn skin_config để vẽ; null = dùng ảnh tĩnh
    if (isMe) return ME.skinConfig || null; // mình: config từ Xưởng Skin
    if (a.isNpc) return null; // NPC luôn dùng ảnh tĩnh
    if (a.skinConfig) return a.skinConfig; // người khác: config nhận qua Presence
    if (a.uid && configCache.has(a.uid)) return configCache.get(a.uid); // hoặc config lấy từ server
    if (a.uid && a.uid !== 'guest' && a.uid === ME.uid) return ME.skinConfig || null; // cùng tài khoản mở 2 tab
    return null; // chưa có -> ảnh tĩnh
  } // hết resolveSkinConfig
  function trimSkinCache(keepSelfOnly) {
    if (keepSelfOnly) {
      Array.from(skinCache.keys()).forEach(function (k) {
        if (k !== ME.uid) skinCache.delete(k);
      });
      Array.from(configCache.keys()).forEach(function (k) { if (k !== ME.uid) configCache.delete(k); }); // dọn cả skin_config người khác
      return;
    }
    if (skinCache.size <= SKIN_CACHE_MAX) return;
    const onlineUids = new Set([ME.uid]);
    PLAYERS.forEach(function (p) { if (p.uid) onlineUids.add(p.uid); });
    for (const k of skinCache.keys()) {
      if (skinCache.size <= SKIN_CACHE_MAX) break;
      if (!onlineUids.has(k)) skinCache.delete(k);
    }
    for (const k of skinCache.keys()) {
      if (skinCache.size <= SKIN_CACHE_MAX) break;
      if (k !== ME.uid) skinCache.delete(k);
    }
  }
  function absSrc(src) { return (src.indexOf('data:') === 0 || /^https?:/i.test(src)) ? src : api(src); }
  function cacheSkinImg(uid, src, aura, isSelf) {
    if (!src) return;
    const img = new Image();
    img.decoding = 'async';
    if (src.indexOf('data:') !== 0) img.crossOrigin = 'anonymous';
    img.onload = function () {
      const rec = { img: img, aura: String(aura || 'none') };
      if (skinCache.has(uid)) skinCache.delete(uid);
      skinCache.set(uid, rec);
      if (isSelf) { ME.img = img; ME.aura = rec.aura; }
      trimSkinCache(false);
    };
    img.src = absSrc(String(src));
  }
  function skinRender(u) { // link nhẹ cho Canvas: chèn f_auto,q_auto:good (hàm dùng chung do world_map.js tạo, có bản dự phòng)
    if (typeof window.hanSkinRender === 'function') return window.hanSkinRender(u);
    const x = String(u || '');
    if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(x) || /\/upload\/[^/]*f_auto/i.test(x)) return x;
    return x.replace('/upload/', '/upload/f_auto,q_auto:good/');
  }
  function pickSkinField(s) {
    if (!s || typeof s !== 'object') return null;
    const cloud = s.skin_url ? skinRender(String(s.skin_url)) : ''; // skin mới: link Cloudinary
    const src = cloud || s.image || s.image_data || s.data_url || s.url; // không có thì dùng ảnh base64 cũ (tương thích ngược)
    return src ? { src: String(src), aura: String(s.aura || 'none') } : null;
  }
  async function loadSkin() { // tải skin của mình 1 lần khi vào map (user_skins)
    const uid = myUid();
    if (!ME.skinConfig) ME.skinConfig = readMySkinConfig(); // Xưởng Skin có thể nạp xong sau lúc mở map
    const cached = readJson(ACTIVE_SKIN_KEY + ':' + scope());
    if (cached && cached.image) cacheSkinImg(uid, cached.image, cached.aura, true);
    if (!token()) return;
    try {
      const r = await fetch(api('/api/skin/me'), { headers: { Authorization: 'Bearer ' + token() }, cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json(); let s = (d && d.skin) || d || {};
      if (d && Array.isArray(d.skins)) { const act = Number(d.active_slot) || 0; s = d.skins.find(function (x) { return x && Number(x.slot) === act; }) || {}; }
      const info = pickSkinField(s);
      if (info) cacheSkinImg(uid, info.src, info.aura, true);
      if (!ME.skinConfig) { // Xưởng Skin chưa có config -> thử lấy từ server
        const sc = cleanSkinConfig((s && s.skin_config) || (d && d.skin_config));
        if (sc) { ME.skinConfig = sc; if (S.on) netTrackProfile(); } // có thì báo lại cho người cùng phòng
      }
    } catch (_) {}
  }
  function queueSkins(uids) { // gom lô tải skin người chơi khác từ user_skins
    uids.forEach(function (u) {
      if (u && u !== 'guest' && !skinCache.has(u)) { skinCache.set(u, null); skinQueue.add(u); }
    });
    if (skinQueue.size && !skinTimer) skinTimer = setTimeout(flushSkins, 300);
  }
  async function flushSkins() {
    skinTimer = 0;
    const ids = Array.from(skinQueue).slice(0, 40);
    ids.forEach(function (u) { skinQueue.delete(u); });
    if (skinQueue.size) skinTimer = setTimeout(flushSkins, 300);
    if (!ids.length) return;
    // thử qua /api/skin/batch trước, dự phòng đọc bảng user_skins nếu có client Supabase
    if (token()) {
      try {
        const r = await fetch(api('/api/skin/batch'), {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_ids: ids })
        });
        if (r.ok) {
          const d = await r.json();
          const box = (d && (d.skins || d.items || d.data)) || d || {};
          if (Array.isArray(box)) box.forEach(function (it) { const id = String(it.user_id || it.id || it.uid || ''); rememberConfig(id, it); const inf = pickSkinField(it.skin || it); if (id && inf) cacheSkinImg(id, inf.src, inf.aura, false); });
          else Object.keys(box).forEach(function (id) { rememberConfig(id, box[id]); const inf = pickSkinField(box[id] && (box[id].skin || box[id])); if (inf) cacheSkinImg(id, inf.src, inf.aura, false); });
          return;
        }
      } catch (_) {}
    }
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const res = await sb.from('user_skins').select('*').in('user_id', ids);
        if (res && Array.isArray(res.data)) {
          res.data.forEach(function (row) {
            const id = String(row.user_id || '');
            rememberConfig(id, row);
            const inf = pickSkinField(row);
            if (id && inf && (!skinCache.get(id) || row.is_active)) cacheSkinImg(id, inf.src, inf.aura, false);
          });
        }
      } catch (_) {}
    }
  }
  function syncHud() {
    const rk = rankOf(ME.level, 0);
    if (el.lv) el.lv.textContent = (isPro() ? '✦ ' : '') + rk.title + ' · Lv.' + ME.level;
  }
  function applyProgressData(d) {
    if (!d || typeof d !== 'object') return;
    if (d.is_banned === true) {
      ME.isBanned = true;
      if (S.on) {
        close();
        showAdminKickOverlay('⛔ Tài khoản của cậu đã bị Admin khóa quyền truy cập Hân Academy.');
      }
      return;
    }
    if (d.muted_until) {
      const mTs = new Date(d.muted_until).getTime();
      if (Number.isFinite(mTs) && mTs > Date.now()) ME.mutedUntil = mTs;
    }
    const rawXp = d.xp != null ? d.xp : (d.exp != null ? d.exp : d.total_xp);
    if (rawXp != null) ME.xp = Math.max(0, parseInt(rawXp, 10) || 0);
    if (d.level != null) ME.level = Math.max(1, parseInt(d.level, 10) || 1);
    else if (rawXp != null) ME.level = levelFromXp(ME.xp);
    else if (!ME.xp && ME.level > 1) ME.xp = (ME.level - 1) * 100;
    if (d.is_pro || d.pro || d.plan === 'pro') ME.dbPro = true;
    writeJson(STATS_KEY + ':' + scope(), { level: ME.level, xp: ME.xp, title: rankOf(ME.level, 0).title });
    syncHud();
    netTrackProfile();
  }
  async function loadProgress() { // tải cấp độ/EXP 1 lần khi vào map (user_progress)
    const st = readJson(STATS_KEY + ':' + scope()); if (st) applyProgressData(st);
    let loaded = false;
    if (token()) {
      try {
        const r = await fetch(api('/api/progress/me'), { headers: { Authorization: 'Bearer ' + token() }, cache: 'no-store' });
        if (r.ok) { const d = await r.json(); applyProgressData((d && d.progress) || d); loaded = true; }
      } catch (_) {}
    }
    if (!loaded) {
      const sb = getSupabase(), uid = myUid();
      if (sb && typeof sb.from === 'function' && uid && uid !== 'guest') {
        try {
          const res = await sb.from('user_progress').select('*').eq('user_id', uid).maybeSingle();
          if (res && res.data) applyProgressData(res.data);
        } catch (_) {}
      }
    }
    syncHud();
  }
  function auraGlow(a, t) { if (a === 'gold') return '#ffcf40'; if (a === 'neon') return 'hsl(' + Math.floor((t * 60) % 360) + ',80%,65%)'; if (a === 'sakura') return '#ff9fc0'; return null; }

  /* ---------------------------- 9. HỘI 4 NPC BẠN HỌC (0 TOKEN AI) ---------------------------- */
  const NPC_LINES = [
    { z: 'lib', t: 'Đề Lý câu cuối khoai ghê, đọc ba lần chưa ra hướng...' },
    { z: 'lib', t: 'Còn 10 phút nữa xong phiên Pomodoro rồi, cố lên!' },
    { z: 'lib', t: 'Ngồi góc cửa sổ thư viện nắng ấm dễ tập trung thật.' },
    { z: 'lib', t: 'Hôm nay quyết tâm cày xong chương Hàm số mới về.' },
    { z: 'lib', t: 'Có ai nhớ công thức tích phân từng phần không cứu mình với...' },
    { z: 'lib', t: 'Chỗ nào bí hỏi Hân AI gợi ý từng bước dễ hiểu phết.' },
    { z: 'lib', t: 'Viết nốt trang đề cương này rồi qua căn tin mua ly trà sữa.' },
    { z: 'lib', t: 'Thư viện yên tĩnh thật, nghe tiếng lật trang giấy cũng thấy chill.' },
    { z: 'lib', t: 'Làm đề Tiếng Anh bài đọc dài muốn hoa cả mắt...' },
    { z: 'lib', t: 'Bật đồng hồ 25 phút cái là đỡ xao nhãng hẳn luôn.' },
    { z: 'lib', t: 'Sắp kiểm tra rồi, ráng mỗi ngày hai phiên học đều đặn thôi.' },
    { z: 'lib', t: 'Tóm tắt lại bằng sơ đồ ý chính dễ thuộc hơn hẳn.' },
    { z: 'can', t: 'Ai đi căn tin mua nước không, mình lấy hộ luôn cho?' },
    { z: 'can', t: 'Trà sữa căn tin 15k mà ngon phết, tỉnh ngủ hẳn.' },
    { z: 'can', t: 'Nghỉ giải lao 5 phút làm ván cờ Caro cho giãn đầu óc!' },
    { z: 'can', t: 'Bánh mì căn tin tầm này vẫn còn ấm giòn nè.' },
    { z: 'can', t: 'Ngồi học hai ca xong qua đây thả lỏng một chút đã ghê.' },
    { z: 'can', t: 'Nạp năng lượng xong rồi, tý nữa vào thư viện chiến tiếp!' },
    { z: 'can', t: 'Ngồi căn tin nhìn ra sân cây xanh thấy bình yên ghê.' },
    { z: 'yard', t: 'Đi dạo quanh đài phun nước một vòng cho đỡ mỏi lưng...' },
    { z: 'yard', t: 'Gió ngoài sân trường chiều nay mát dịu thích thật.' },
    { z: 'yard', t: 'Không biết chừng nào khu CLB với sân thể thao mở cửa nhỉ?' },
    { z: 'yard', t: 'Ghế đá dưới tán cây mát rượi, ngồi hóng gió xíu rồi vào học.' },
    { z: 'yard', t: 'Trên bảng tin mới dán lịch ôn tập tuần này kìa.' },
    { z: 'yard', t: 'Hôm nay nắng nhẹ mà có lá rơi lất phất nhìn êm ghê.' },
    { z: 'yard', t: 'Mỏi mắt thì ra sân nhìn cây cối vài phút dễ chịu hẳn.' },
    { z: 'any', t: 'Mỗi ngày tích thêm một ít EXP nhìn danh hiệu lên vui ghê.' },
    { z: 'any', t: 'Đợi đứa bạn vào học chung mà chưa thấy tới cổng...' },
    { z: 'any', t: 'Bài Hóa phần este nhìn vậy mà dễ sập bẫy thật sự.' },
    { z: 'any', t: 'Cố thêm chút nữa thôi, tối về nghỉ ngơi cho thảnh thơi!' }
  ];
  const VY_ROUTE = [
    { x: 960, y: 996 },
    { x: 1068, y: 1070 },
    { x: 1042, y: 1146, bench: 'bench_3_l' },
    { x: 960, y: 1218 },
    { x: 1038, y: 1280, pause: 3.5 },
    { x: 960, y: 1218 },
    { x: 878, y: 1146, bench: 'bench_2_r' },
    { x: 852, y: 1070 },
    { x: 876, y: 1012, bench: 'bench_0_r' }
  ];
  const NPCS = [];
  const PLAYERS = new Map(); // key -> remote player
  function buildNpcs() {
    if (NPCS.length) return;
    const defs = [
      { id: 'npc_minh', name: 'Minh', level: 14, zone: 'lib', seatId: 'lib_b_0_0', ph: 0.4, cfg: { shirt: '#7fa382', hair: '#4a372d', style: 'short', glasses: true, tie: '#526b56' } },
      { id: 'npc_linh', name: 'Linh', level: 20, zone: 'lib', seatId: 'lib_b_2_0', ph: 1.9, cfg: { shirt: '#d89b88', hair: '#6b4232', style: 'long', clip: '#f7d89c' } },
      { id: 'npc_khang', name: 'Khang', level: 9, zone: 'can', seatId: 'can_0_l', ph: 3.1, cfg: { shirt: '#d9ad62', hair: '#543b2c', style: 'short', collar: '#fff5e4' } },
      { id: 'npc_vy', name: 'Vy', level: 5, zone: 'yard', seatId: null, ph: 4.5, walker: true, cfg: { shirt: '#9ea8cf', hair: '#5b4036', clip: '#f3b6c6' } }
    ];
    defs.forEach(function (d) {
      const st = d.seatId ? seatById(d.seatId) : null;
      NPCS.push({
        id: d.id, isNpc: true, name: d.name, level: d.level, zone: d.zone, ph: d.ph,
        img: makeStudentChibi(d.cfg), aura: 'none',
        x: st ? st.sx : VY_ROUTE[0].x, y: st ? st.sy : VY_ROUTE[0].y,
        dir: st ? st.dir : 1, moving: false, walkT: 0,
        homeSeat: st, seat: st, sitK: st ? 1 : 0,
        walker: !!d.walker, wp: 1, wait: 1.2, state: st ? 'sit' : 'walk',
        visible: true, alpha: 1, bubble: null
      });
    });
  }
  function resetNpcs() {
    buildNpcs();
    NPCS.forEach(function (n) {
      n.visible = true; n.alpha = 1; n.bubble = null;
      if (n.homeSeat) { n.seat = n.homeSeat; n.x = n.seat.sx; n.y = n.seat.sy; n.dir = n.seat.dir; n.sitK = 1; n.moving = false; }
      else { n.seat = null; n.sitK = 0; n.x = VY_ROUTE[0].x; n.y = VY_ROUTE[0].y; n.wp = 1; n.state = 'walk'; n.wait = 1; }
    });
    updateNpcVisibility(1 + PLAYERS.size);
  }
  const WorldCfg = {
    npc_enabled: true,
    max_characters: 5,
    npc_mode: 'natural', // 'natural' | 'study'
    dialogue_interval_sec: 18,
    custom_lines: null
  };
  function activeNpcLines() {
    return (Array.isArray(WorldCfg.custom_lines) && WorldCfg.custom_lines.length) ? WorldCfg.custom_lines : NPC_LINES;
  }
  function updateNpcVisibility(realPlayerCount) { // duy trì tổng nhân vật theo WorldCfg.max_characters; tắt hẳn khi npc_enabled = false
    const real = Math.max(1, parseInt(realPlayerCount, 10) || 1);
    S.realCount = real;
    const keep = WorldCfg.npc_enabled ? clamp(WorldCfg.max_characters - real, 0, NPCS.length) : 0;
    const order = [3, 2, 1, 0];
    for (let i = 0; i < NPCS.length; i++) {
      const idx = order[order.length - 1 - i];
      const show = i < keep;
      NPCS[idx].visible = show;
      if (!show) NPCS[idx].bubble = null;
    }
    return keep;
  }
  function seatTaken(seat, ignoreNpc) {
    if (!seat) return true;
    if (ME.seat && ME.seat.id === seat.id) return true;
    let takenByPeer = false;
    PLAYERS.forEach(function (p) { if (p.seat && p.seat.id === seat.id) takenByPeer = true; });
    if (takenByPeer) return true;
    for (let i = 0; i < NPCS.length; i++) {
      const n = NPCS[i];
      if (n === ignoreNpc || (!n.visible && n.alpha < 0.1)) continue;
      if (n.seat && n.seat.id === seat.id) return true;
    }
    return false;
  }

  /* ---------------------------- 10. POMODORO & GIA SƯ HÂN AI (THƯ VIỆN) ---------------------------- */
  const Pomo = { fast: false, phase: 'focus', left: 25 * 60, running: false, endAt: 0, open: false };
  function pomoDur(phase, fast) { return fast ? (phase === 'focus' ? 10 : 5) : (phase === 'focus' ? 25 * 60 : 5 * 60); }
  function fmtTime(sec) { const m = Math.floor(sec / 60), s = sec % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function isStudyingNow() { return !!(Pomo.running && Pomo.phase === 'focus' && ME.seat && ME.seat.desk); }
  function toast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg; el.toast.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { if (el.toast) el.toast.classList.remove('on'); }, 3600);
  }
  function spawnSparks(x, y, n) {
    for (let i = 0; i < (n || 14); i++) {
      const a = Math.random() * Math.PI * 2, sp = 16 + Math.random() * 34;
      S.sparks.push({ x: x + (Math.random() - 0.5) * 20, y: y - 24 + (Math.random() - 0.5) * 16, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 22, life: 1 + Math.random() * 0.5 });
    }
  }
  function renderPomoUi() {
    if (!el.pomoBtn) return;
    const tm = fmtTime(Pomo.left);
    el.pomoBtn.textContent = Pomo.running ? ('🍅 ' + tm) : '🍅 Pomodoro';
    el.pomoTime.textContent = tm;
    el.pomoPhase.textContent = (Pomo.phase === 'focus' ? 'Phiên tập trung' : 'Giải lao nhẹ') + (isPro() ? ' · Pro x1.5 EXP' : '');
    el.pomoToggle.textContent = Pomo.running ? '⏸ Tạm dừng' : '▶ Bắt đầu';
    el.pomoMode.textContent = Pomo.fast ? '⚡ Test nhanh (10s/5s)' : '🕒 Chuẩn (25p/5p)';
    if (el.miniPomo) {
      const showMini = Pomo.running && !(ME.seat && ME.seat.desk);
      el.miniPomo.hidden = !showMini;
      if (showMini) el.miniPomo.textContent = '🍅 ' + (Pomo.phase === 'focus' ? 'Học ' : 'Nghỉ ') + tm;
    }
  }
  function pomoStartPause() {
    if (Pomo.running) {
      Pomo.left = Math.max(0, Math.ceil((Pomo.endAt - Date.now()) / 1000));
      Pomo.running = false;
    } else {
      if (Pomo.left <= 0) Pomo.left = pomoDur(Pomo.phase, Pomo.fast);
      Pomo.running = true;
      Pomo.endAt = Date.now() + Pomo.left * 1000;
    }
    renderPomoUi();
    netTrackProfile();
  }
  function pomoReset() {
    Pomo.running = false; Pomo.phase = 'focus'; Pomo.left = pomoDur('focus', Pomo.fast);
    renderPomoUi();
    netTrackProfile();
  }
  function pomoSwitchMode() { Pomo.fast = !Pomo.fast; pomoReset(); }

  async function persistExpToProgress(earned, mins, pro, sourceMode) { // ghi nhận EXP vào user_progress (không gọi liên tục)
    let savedViaApi = false;
    if (token()) {
      try {
        const body = JSON.stringify({
          duration_minutes: mins, minutes: mins, mode: sourceMode || 'pomodoro', map: 'han_academy',
          xp: earned, xp_earned: earned, is_pro: pro, exp_multiplier: pro ? 1.5 : 1,
          completed_at: new Date().toISOString()
        });
        const r = await fetch(api('/api/study/complete'), {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
          body: body
        });
        if (r.ok) {
          savedViaApi = true;
          const d = await r.json();
          const srvXp = d && (d.xp != null ? d.xp : d.exp);
          if (srvXp != null && srvXp > ME.xp) ME.xp = parseInt(srvXp, 10) || ME.xp;
          if (d && d.level && d.level > ME.level) ME.level = parseInt(d.level, 10) || ME.level;
          syncHud();
        }
      } catch (_) {}
    }
    const sb = getSupabase(), uid = myUid();
    if (!savedViaApi && sb && typeof sb.from === 'function' && uid && uid !== 'guest') {
      try {
        const cur = await sb.from('user_progress').select('*').eq('user_id', uid).maybeSingle();
        const row = (cur && cur.data) || null;
        if (row) {
          const xpCol = 'xp' in row ? 'xp' : ('exp' in row ? 'exp' : 'total_xp');
          const nextXp = Math.max(ME.xp, (parseInt(row[xpCol], 10) || 0) + earned);
          const nextLv = Math.max(ME.level, parseInt(row.level, 10) || 1, levelFromXp(nextXp));
          const patch = {}; patch[xpCol] = nextXp; if ('level' in row) patch.level = nextLv;
          await sb.from('user_progress').update(patch).eq('user_id', uid);
          ME.xp = nextXp; ME.level = nextLv; syncHud();
        } else {
          await sb.from('user_progress').upsert({ user_id: uid, xp: ME.xp, level: ME.level }, { onConflict: 'user_id' });
        }
      } catch (_) {}
    }
    writeJson(STATS_KEY + ':' + scope(), { level: ME.level, xp: ME.xp, title: rankOf(ME.level, 0).title });
    netTrackProfile();
  }
  function onPomoComplete() {
    Pomo.running = false;
    if (Pomo.phase === 'focus') {
      const pro = isPro(), base = Pomo.fast ? 20 : 50, earned = pro ? Math.round(base * 1.5) : base;
      const prevLv = ME.level;
      ME.xp = (ME.xp || 0) + earned;
      ME.level = Math.max(ME.level, levelFromXp(ME.xp));
      syncHud();
      spawnSparks(ME.x, ME.y, 18);
      const rk = rankOf(ME.level, 0);
      if (ME.level > prevLv) toast('🎓 +' + earned + ' EXP' + (pro ? ' (Pro x1.5)' : '') + ' · Lên Lv.' + ME.level + ' (' + rk.title + ')!');
      else toast('✨ Hoàn thành phiên học! +' + earned + ' EXP' + (pro ? ' (Pro x1.5)' : '') + ' · Nghỉ 5p nhé');
      persistExpToProgress(earned, Pomo.fast ? 1 : 25, pro, 'pomodoro');
      Pomo.phase = 'break'; Pomo.left = pomoDur('break', Pomo.fast);
      Pomo.running = true; Pomo.endAt = Date.now() + Pomo.left * 1000;
    } else {
      Pomo.phase = 'focus'; Pomo.left = pomoDur('focus', Pomo.fast);
      toast('📖 Hết giờ giải lao rồi, sẵn sàng phiên học mới nhé!');
    }
    renderPomoUi();
    netTrackProfile();
  }
  function tickPomo() {
    if (!Pomo.running) return;
    const left = Math.max(0, Math.ceil((Pomo.endAt - Date.now()) / 1000));
    if (left !== Pomo.left) { Pomo.left = left; renderPomoUi(); }
    if (left <= 0) onPomoComplete();
  }

  // Gia sư Hân AI nổi gọn tại bàn Thư viện (tái sử dụng kết nối hiện có)
  const Ai = { open: false, busy: false, hist: [], customFn: null };
  function appendAiMsg(role, text) {
    if (!el.aiList) return null;
    const d = document.createElement('div');
    d.className = 'ha-aim ' + (role === 'user' ? 'me' : 'han');
    d.textContent = text;
    el.aiList.appendChild(d);
    el.aiList.scrollTop = el.aiList.scrollHeight;
    return d;
  }
  function pickAiReply(d) {
    if (!d) return '';
    if (typeof d === 'string') return d;
    return String(
      d.reply || d.response || d.answer || d.output || d.text || d.content ||
      (d.message && (d.message.content || d.message)) ||
      (d.data && (d.data.reply || d.data.content || d.data.text)) ||
      (d.choices && d.choices[0] && ((d.choices[0].message && d.choices[0].message.content) || (d.choices[0].delta && d.choices[0].delta.content))) || ''
    );
  }
  async function callExistingHanAi(promptText, onChunk) {
    const fn = Ai.customFn || window.hanAskAI || (window.HanHub && window.HanHub.ask);
    if (typeof fn === 'function') { const ans = await fn(promptText, Ai.hist.slice()); return pickAiReply(ans) || String(ans || ''); }
    const headers = { 'Content-Type': 'application/json' };
    if (token()) headers.Authorization = 'Bearer ' + token();
    const tries = [
      [api('/api/chat'), { message: promptText, history: Ai.hist.slice(-8), context: 'han_academy_library' }],
      [api('/api/chat'), { messages: Ai.hist.slice(-8).concat([{ role: 'user', content: promptText }]) }],
      [api('/chat'), { message: promptText, history: Ai.hist.slice(-8) }]
    ];
    for (let i = 0; i < tries.length; i++) {
      try {
        const r = await fetch(tries[i][0], { method: 'POST', headers: headers, body: JSON.stringify(tries[i][1]) });
        if (r.status === 404 || r.status === 422) continue;
        if (!r.ok) break;
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('text/event-stream') !== -1 && r.body && r.body.getReader) {
          const reader = r.body.getReader(), dec = new TextDecoder();
          let buf = '', full = '';
          while (true) {
            const st = await reader.read(); if (st.done) break;
            buf += dec.decode(st.value, { stream: true });
            const lines = buf.split('\n'); buf = lines.pop() || '';
            lines.forEach(function (ln) {
              const s = ln.trim(); if (s.indexOf('data:') !== 0) return;
              const raw = s.slice(5).trim(); if (!raw || raw === '[DONE]') return;
              try { const j = JSON.parse(raw); const piece = pickAiReply(j) || j.token || j.delta || ''; if (piece) { full += piece; onChunk(full); } }
              catch (_) { full += raw; onChunk(full); }
            });
          }
          if (full.trim()) return full.trim();
        } else {
          const d = await r.json();
          const txt = pickAiReply(d).trim();
          if (txt) return txt;
        }
      } catch (_) { break; }
    }
    return '';
  }
  async function sendAiQuestion(raw) {
    const q = String(raw || '').trim();
    if (!q || Ai.busy) return;
    el.aiIn.value = '';
    appendAiMsg('user', q);
    const waitNode = appendAiMsg('han', 'Hân đang suy nghĩ…');
    Ai.busy = true;
    const ans = await callExistingHanAi(q, function (partial) { if (waitNode) { waitNode.textContent = partial; el.aiList.scrollTop = el.aiList.scrollHeight; } });
    Ai.busy = false;
    if (ans) {
      if (waitNode) waitNode.textContent = ans;
      Ai.hist.push({ role: 'user', content: q }, { role: 'assistant', content: ans });
      if (Ai.hist.length > 16) Ai.hist.splice(0, Ai.hist.length - 16);
    } else if (waitNode) {
      waitNode.textContent = 'Hiện chưa nối tới máy chủ Hân AI (chế độ xem thử). Khi ghép vào trang chính có phiên đăng nhập, cậu có thể hỏi bài trực tiếp ngay tại bàn thư viện nha!';
    }
    el.aiList.scrollTop = el.aiList.scrollHeight;
  }

  /* ---------------------------- 11. MULTIPLAYER REALTIME, CHAT & BIỂU CẢM ---------------------------- */
  const CHANNEL_NAME = 'han-academy-world';
  const MV_GAP = 115;         // ~8.7 lần/giây khi đang di chuyển (0 gói tin khi đứng yên)
  const CHAT_MAX = 100;       // tối đa 100 ký tự
  const CHAT_CD = 1800;       // cooldown gửi chat 1.8 giây
  const PEER_CHAT_CD = 1400;  // chống spam phía nhận theo từng người
  const EMOTE_CD = 1200;      // cooldown biểu cảm 1.2 giây
  const BUBBLE_MS = 5600;     // bong bóng chat hiện 5.6 giây
  const EMOTE_MS = 3400;      // biểu cảm nổi 3.4 giây
  const EMOTES = [
    { i: '👋', n: 'Vẫy tay' },
    { i: '💛', n: 'Thả tim' },
    { i: '😊', n: 'Cười vui' },
    { i: '📖', n: 'Tập trung' },
    { i: '😪', n: 'Buồn ngủ' },
    { i: '🙌', n: 'Cổ vũ' },
    { i: '☕', n: 'Giải lao' }
  ];
  const BAD_RE = /\b(đm|dm|địt|dit|đéo|deo|vcl|vl|clm|cc|đụ|lồn|lon|cặc|cac|đĩ|fuck|shit|bitch|asshole)\b/gi;

  const Net = {
    mode: 'off', ch: null, bc: null, hbTimer: 0, trackTimer: 0,
    localPeers: new Map(), // dùng khi test 2 tab cục bộ chưa cấu hình Supabase
    sent: { x: -1, y: -1, d: 1, m: 0, s: '' },
    lastMv: 0, lastChat: 0, lastEmote: 0,
    peerChatAt: new Map(), peerEmoteAt: new Map()
  };

  function cleanChat(raw) { // chống XSS (text thuần, loại thẻ), giới hạn 100 ký tự, lọc từ phản cảm
    let s = String(raw || '').replace(/<[^>]*>/g, ' ').replace(/[\x00-\x1F\x7F<>]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (s.length > CHAT_MAX) s = s.slice(0, CHAT_MAX).trim();
    return s.replace(BAD_RE, '***');
  }
  function presencePayload() {
    return {
      key: ME.key, uid: ME.uid, name: ME.name,
      level: ME.level, pro: isPro(), studying: isStudyingNow(), aura: ME.aura || 'none',
      x: Math.round(ME.x), y: Math.round(ME.y), dir: ME.dir,
      seat: ME.seat ? ME.seat.id : '',
      skin_config: ME.skinConfig || null // Pixel động gửi kèm để người khác vẽ đúng skin của mình
    };
  }
  function mvPayload() {
    return {
      k: ME.key,
      x: Math.round(ME.x), y: Math.round(ME.y),
      d: ME.dir === -1 ? -1 : 1,
      m: ME.moving ? 1 : 0,
      s: ME.seat ? ME.seat.id : ''
    };
  }
  function netSend(event, payload) {
    if (Net.ch && Net.mode === 'supabase') {
      try { Net.ch.send({ type: 'broadcast', event: event, payload: payload }); } catch (_) {}
    } else if (Net.bc) {
      try { Net.bc.postMessage({ ev: event, p: payload }); } catch (_) {}
    }
  }
  function netTrackProfile() { // cập nhật Presence có điều tiết khi đổi cấp/Pro/trạng thái học
    if (!S.on) return;
    clearTimeout(Net.trackTimer);
    Net.trackTimer = setTimeout(function () {
      if (!S.on) return;
      if (Net.ch && Net.mode === 'supabase') {
        try { Net.ch.track(presencePayload()); } catch (_) {}
      } else if (Net.bc) {
        try { Net.bc.postMessage({ ev: 'pres', p: presencePayload() }); } catch (_) {}
      }
    }, 180);
  }
  function updateOnlineBadge() {
    const total = 1 + PLAYERS.size;
    if (el.online) el.online.textContent = '🟢 ' + total + ' đang học';
    updateNpcVisibility(total);
    if (Caro.open && Caro.mode === 'pvp') renderCaroPeers();
    try { window.dispatchEvent(new CustomEvent('han:academy:presence', { detail: { total: total } })); } catch (_) {}
  }
  function upsertPeerMeta(key, m) {
    if (!key || key === ME.key || !m || typeof m !== 'object') return null;
    let p = PLAYERS.get(key);
    const st = m.seat ? seatById(String(m.seat)) : null;
    const nx = clamp(Number(m.x) || SPAWN.x, 48, MW - 48);
    const ny = clamp(Number(m.y) || SPAWN.y, 56, MH - 48);
    if (!p) {
      p = {
        key: key, isPeer: true,
        uid: String(m.uid || 'guest').slice(0, 64),
        name: String(m.name || 'Bạn học').replace(/[<>]/g, '').trim().slice(0, 24) || 'Bạn học',
        x: st ? st.sx : nx, y: st ? st.sy : ny,
        tx: nx, ty: ny,
        dir: m.dir === -1 ? -1 : 1, moving: false, walkT: 0,
        ph: (key.length * 0.7) % 6,
        level: clamp(parseInt(m.level, 10) || 1, 1, 999),
        isPro: !!m.pro, studying: !!m.studying,
        aura: String(m.aura || 'none'),
        seat: st, sitK: st ? 1 : 0,
        fallbackImg: guestSpriteOf(key),
        skinConfig: m.skin_config ? cleanSkinConfig(m.skin_config) : null, // skin_config nhận qua Presence
        bubble: null, emote: null
      };
      PLAYERS.set(key, p);
    } else {
      p.uid = String(m.uid || p.uid || 'guest').slice(0, 64);
      p.name = String(m.name || p.name || 'Bạn học').replace(/[<>]/g, '').trim().slice(0, 24) || 'Bạn học';
      p.level = clamp(parseInt(m.level, 10) || 1, 1, 999);
      p.isPro = !!m.pro;
      p.studying = !!m.studying;
      if (m.aura) p.aura = String(m.aura);
      if (m.skin_config !== undefined) p.skinConfig = m.skin_config ? cleanSkinConfig(m.skin_config) : null; // đổi skin giữa chừng
      if (m.seat !== undefined) p.seat = st;
    }
    return p;
  }
  function syncPeersFromMap(metaMap) { // đồng bộ danh sách người chơi online
    const seen = new Set(), uids = [];
    metaMap.forEach(function (m, key) {
      if (key === ME.key) return;
      const p = upsertPeerMeta(key, m);
      if (p) { seen.add(key); if (p.uid && p.uid !== 'guest') uids.push(p.uid); }
    });
    Array.from(PLAYERS.keys()).forEach(function (k) {
      if (!seen.has(k)) {
        PLAYERS.delete(k);
        Net.peerChatAt.delete(k);
        Net.peerEmoteAt.delete(k);
        if (Caro.peerKey === k) onCaroPeerLeft();
      }
    });
    if (uids.length) queueSkins(uids);
    updateOnlineBadge();
  }
  function onSupabasePresenceSync() {
    if (!Net.ch) return;
    const st = Net.ch.presenceState() || {};
    const map = new Map();
    Object.keys(st).forEach(function (k) {
      const arr = st[k];
      const m = arr && arr[arr.length - 1];
      if (m) map.set(k, m);
    });
    syncPeersFromMap(map);
  }
  function onNetMove(p) {
    if (!p || typeof p !== 'object') return;
    const pl = PLAYERS.get(String(p.k || ''));
    if (!pl) return;
    pl.tx = clamp(Number(p.x) || pl.tx, 48, MW - 48);
    pl.ty = clamp(Number(p.y) || pl.ty, 56, MH - 48);
    pl.dir = p.d === -1 ? -1 : 1;
    pl.moving = !!p.m;
    pl.seat = p.s ? seatById(String(p.s)) : null;
  }
  function onNetChat(p) {
    if (!p || typeof p.t !== 'string') return;
    const k = String(p.k || ''), pl = PLAYERS.get(k);
    if (!pl) return;
    const now = Date.now();
    if (now - (Net.peerChatAt.get(k) || 0) < PEER_CHAT_CD) return;
    Net.peerChatAt.set(k, now);
    const txt = cleanChat(p.t);
    if (!txt) return;
    pl.bubble = { text: txt, born: now, until: now + BUBBLE_MS, lines: null };
  }
  function onNetEmote(p) {
    if (!p) return;
    const k = String(p.k || ''), pl = PLAYERS.get(k);
    if (!pl) return;
    const idx = parseInt(p.e, 10);
    if (!(idx >= 0 && idx < EMOTES.length)) return;
    const now = Date.now();
    if (now - (Net.peerEmoteAt.get(k) || 0) < 900) return;
    Net.peerEmoteAt.set(k, now);
    pl.emote = { i: EMOTES[idx].i, born: now, until: now + EMOTE_MS };
  }
  function netConnect() {
    netDisconnect();
    const sb = getSupabase();
    if (sb) {
      const ch = sb.channel(CHANNEL_NAME, { config: { presence: { key: ME.key }, broadcast: { self: false } } });
      Net.ch = ch; Net.mode = 'connecting';
      ch.on('presence', { event: 'sync' }, onSupabasePresenceSync);
      ch.on('presence', { event: 'join' }, function (ev) {
        if (ev && ev.key && ev.key !== ME.key) {
          // gửi 1 gói tọa độ hiện tại để người mới vào thấy đúng vị trí mà không cần ghi lại Presence
          setTimeout(function () { if (S.on) netSend('mv', mvPayload()); }, 90 + Math.random() * 160);
        }
      });
      ch.on('broadcast', { event: 'mv' }, function (m) { onNetMove(m && m.payload); });
      ch.on('broadcast', { event: 'chat' }, function (m) { onNetChat(m && m.payload); });
      ch.on('broadcast', { event: 'emote' }, function (m) { onNetEmote(m && m.payload); });
      ch.on('broadcast', { event: 'caro' }, function (m) { onNetCaro(m && m.payload); });
      ch.on('broadcast', { event: 'admin_action' }, function (m) { onAdminAction(m && m.payload); });
      ch.subscribe(function (status) {
        if (Net.ch !== ch) return;
        if (status === 'SUBSCRIBED') {
          Net.mode = 'supabase';
          try { ch.track(presencePayload()); } catch (_) {}
          updateOnlineBadge();
        }
      });
      // Cầu nối phụ BroadcastChannel để Sở Chỉ Huy mở ở tab khác trên cùng trình duyệt luôn bắt sóng 0ms
      if (typeof window.BroadcastChannel === 'function') {
        try {
          const abc = new BroadcastChannel(CHANNEL_NAME + '-local');
          Net.adminBc = abc;
          abc.onmessage = function (ev) {
            const d = ev && ev.data; if (!d || !d.ev) return;
            if (d.ev === 'admin_action') onAdminAction(d.p);
            else if (d.ev === 'admin_radar_ping' && S.on) {
              try { abc.postMessage({ ev: 'pres', p: presencePayload() }); } catch (_) {}
            }
          };
          abc.postMessage({ ev: 'pres', p: presencePayload() });
        } catch (_) {}
      }
    } else if (typeof window.BroadcastChannel === 'function') {
      // Dự phòng tự động cho chế độ mở 2 tab trình duyệt cục bộ khi chưa cấu hình Supabase
      Net.mode = 'local';
      const bc = new BroadcastChannel(CHANNEL_NAME + '-local');
      Net.bc = bc;
      Net.localPeers.clear();
      const refreshLocal = function () {
        const now = Date.now(), active = new Map();
        Net.localPeers.forEach(function (rec, k) {
          if (now - rec.at < 7000) active.set(k, rec.m); else Net.localPeers.delete(k);
        });
        syncPeersFromMap(active);
      };
      bc.onmessage = function (ev) {
        const d = ev && ev.data; if (!d || !d.ev) return;
        if (d.ev === 'pres' && d.p && d.p.key && d.p.key !== ME.key) {
          const isNew = !Net.localPeers.has(d.p.key);
          Net.localPeers.set(d.p.key, { m: d.p, at: Date.now() });
          refreshLocal();
          if (isNew) {
            try { bc.postMessage({ ev: 'pres', p: presencePayload() }); bc.postMessage({ ev: 'mv', p: mvPayload() }); } catch (_) {}
          }
        } else if (d.ev === 'bye' && d.p && d.p.k) {
          Net.localPeers.delete(d.p.k); refreshLocal();
        } else if (d.ev === 'admin_radar_ping' && S.on) {
          try { bc.postMessage({ ev: 'pres', p: presencePayload() }); } catch (_) {}
        } else if (d.ev === 'admin_action') onAdminAction(d.p);
        else if (d.ev === 'mv') onNetMove(d.p);
        else if (d.ev === 'chat') onNetChat(d.p);
        else if (d.ev === 'emote') onNetEmote(d.p);
        else if (d.ev === 'caro') onNetCaro(d.p);
      };
      try { bc.postMessage({ ev: 'pres', p: presencePayload() }); } catch (_) {}
      Net.hbTimer = setInterval(function () {
        if (!Net.bc) return;
        try { bc.postMessage({ ev: 'pres', p: presencePayload() }); } catch (_) {}
        refreshLocal();
      }, 2400);
    }
    updateOnlineBadge();
  }
  function netDisconnect() {
    clearTimeout(Net.trackTimer); Net.trackTimer = 0;
    if (Net.hbTimer) { clearInterval(Net.hbTimer); Net.hbTimer = 0; }
    const ch = Net.ch; Net.ch = null;
    if (ch) {
      try { ch.untrack(); } catch (_) {}
      try { if (sbClient) sbClient.removeChannel(ch); else ch.unsubscribe(); } catch (_) {}
    }
    const abc = Net.adminBc; Net.adminBc = null;
    if (abc) {
      try { abc.postMessage({ ev: 'bye', p: { k: ME.key } }); abc.close(); } catch (_) {}
    }
    const bc = Net.bc; Net.bc = null;
    if (bc) {
      try { bc.postMessage({ ev: 'bye', p: { k: ME.key } }); bc.close(); } catch (_) {}
    }
    Net.localPeers.clear();
    PLAYERS.clear();
    Net.peerChatAt.clear();
    Net.peerEmoteAt.clear();
    Net.mode = 'off';
    Net.sent = { x: -1, y: -1, d: 1, m: 0, s: '' };
  }
  function netPumpMove(nowMs) { // throttle gửi tọa độ 8–10 lần/giây, đứng yên không gửi
    const p = mvPayload(), s = Net.sent;
    const moved = Math.abs(p.x - s.x) >= 1 || Math.abs(p.y - s.y) >= 1 || p.d !== s.d || p.m !== s.m || p.s !== s.s;
    if (!moved) return;
    const urgent = (p.s !== s.s) || (p.m === 0 && s.m === 1); // vừa ngồi/đứng hoặc vừa dừng bước -> gửi ngay
    if (!urgent && nowMs - Net.lastMv < MV_GAP) return;
    Net.lastMv = nowMs;
    Net.sent = { x: p.x, y: p.y, d: p.d, m: p.m, s: p.s };
    netSend('mv', p);
  }

  /* ---------------------------- 11B. BỘ LẮNG NGHE REALTIME & LỆNH CHAT QUYỀN LỰC ADMIN ---------------------------- */
  const ADMIN_BANNER_MS = 8000;
  const WORLD_CACHE_KEY = 'han_world_settings_v1';
  const MUTE_CACHE_PREFIX = 'han_mute_until_v1:';
  const seenAdminCmds = new Set();
  let adminBannerTimer = 0;

  function normCmp(s) {
    return String(s || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .trim().toLowerCase().replace(/^@+/, '').replace(/\s+/g, ' ');
  }
  function ensureAdminOverlayStyle() {
    if ($('hanAcademyAdminStyle')) return;
    const st = document.createElement('style');
    st.id = 'hanAcademyAdminStyle';
    st.textContent = [
      '.ha-adm-banner{position:fixed;top:max(14px,calc(env(safe-area-inset-top) + 10px));left:50%;transform:translate(-50%,-18px);z-index:9985;width:min(640px,calc(100vw - 24px));padding:13px 18px 15px;border-radius:16px;background:linear-gradient(135deg,rgba(7,8,13,.95),rgba(20,24,38,.94));border:1.5px solid #fbbf24;box-shadow:0 18px 46px rgba(0,0,0,.62),0 0 28px rgba(245,158,11,.35);color:#fef3c7;font-family:inherit;opacity:0;pointer-events:none;transition:opacity .26s ease,transform .26s cubic-bezier(.22,1,.36,1);overflow:hidden}',
      '.ha-adm-banner.on{opacity:1;transform:translate(-50%,0)}',
      '.ha-adm-banner-top{display:flex;align-items:center;gap:8px;font-size:.72rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:#fbbf24;margin-bottom:4px}',
      '.ha-adm-banner-msg{font-size:.96rem;font-weight:700;color:#fffbeb;line-height:1.42;word-break:break-word}',
      '.ha-adm-banner-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;background:linear-gradient(90deg,#f59e0b,#fde68a);transform-origin:left center}',
      '.ha-adm-banner.on .ha-adm-banner-bar{animation:haAdmBar 8s linear forwards}',
      '@keyframes haAdmBar{from{transform:scaleX(1)}to{transform:scaleX(0)}}',
      '.ha-adm-kick{position:fixed;inset:0;z-index:9990;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(7,8,13,.84);backdrop-filter:blur(8px)}',
      '.ha-adm-kick-card{width:min(400px,100%);padding:22px 20px;border-radius:18px;background:#0c101b;border:1.5px solid #ef4444;color:#f8fafc;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.75)}',
      '.ha-adm-kick-card h3{margin:0 0 8px;color:#f87171;font-size:1.12rem}',
      '.ha-adm-kick-card p{margin:0 0 16px;color:#cbd5e1;font-size:.88rem;line-height:1.5}',
      '.ha-adm-kick-card button{appearance:none;border:0;padding:9px 20px;border-radius:11px;background:#ef4444;color:#fff;font:inherit;font-weight:800;cursor:pointer}'
    ].join('\n');
    document.head.appendChild(st);
  }
  function showAdminBroadcastBanner(message, sender) {
    const clean = String(message || '').replace(/[\x00-\x1F\x7F<>]/g, ' ').trim().slice(0, 240);
    if (!clean) return;
    ensureAdminOverlayStyle();
    let box = $('haAdminBanner');
    if (!box) {
      box = document.createElement('div');
      box.id = 'haAdminBanner';
      box.className = 'ha-adm-banner';
      box.setAttribute('role', 'alert');
      document.body.appendChild(box);
    }
    box.classList.remove('on');
    box.innerHTML = '';
    const top = document.createElement('div');
    top.className = 'ha-adm-banner-top';
    top.textContent = '👑 THÔNG BÁO TOÀN TRƯỜNG' + (sender ? ' · ' + String(sender).slice(0, 24) : '');
    const msg = document.createElement('div');
    msg.className = 'ha-adm-banner-msg';
    msg.textContent = clean;
    const bar = document.createElement('div');
    bar.className = 'ha-adm-banner-bar';
    box.appendChild(top); box.appendChild(msg); box.appendChild(bar);
    void box.offsetWidth;
    box.classList.add('on');
    clearTimeout(adminBannerTimer);
    adminBannerTimer = setTimeout(function () { if (box) box.classList.remove('on'); }, ADMIN_BANNER_MS);
  }
  function showAdminKickOverlay(reason) {
    ensureAdminOverlayStyle();
    let ov = $('haAdminKickOverlay');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'haAdminKickOverlay';
    ov.className = 'ha-adm-kick';
    const card = document.createElement('div');
    card.className = 'ha-adm-kick-card';
    const h3 = document.createElement('h3');
    h3.textContent = '⚡ LỆNH TRỤC XUẤT TỪ SỞ CHỈ HUY';
    const p = document.createElement('p');
    p.textContent = String(reason || 'Admin đã đưa cậu rời khỏi bản đồ Hân Academy.');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Đã hiểu';
    btn.addEventListener('click', function () { ov.remove(); });
    card.appendChild(h3); card.appendChild(p); card.appendChild(btn);
    ov.appendChild(card);
    document.body.appendChild(ov);
  }

  function parseCustomNpcLines(rawLines) {
    if (!Array.isArray(rawLines) || !rawLines.length) return null;
    const parsed = [];
    rawLines.forEach(function (item) {
      if (item && typeof item === 'object' && item.t) {
        parsed.push({ z: item.z || 'any', t: String(item.t).trim().slice(0, 140) });
      } else if (typeof item === 'string') {
        const s = item.trim();
        if (!s) return;
        const m = s.match(/^\[(lib|can|yard|any)\]\s*(.+)$/i);
        if (m) parsed.push({ z: m[1].toLowerCase(), t: m[2].trim().slice(0, 140) });
        else parsed.push({ z: 'any', t: s.slice(0, 140) });
      }
    });
    return parsed.length ? parsed : null;
  }
  function applyWorldConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    if (cfg.npc_enabled !== undefined) WorldCfg.npc_enabled = !!cfg.npc_enabled;
    if (cfg.max_characters !== undefined && Number.isFinite(Number(cfg.max_characters))) {
      WorldCfg.max_characters = clamp(parseInt(cfg.max_characters, 10), 0, 20);
    }
    if (cfg.npc_mode === 'study' || cfg.npc_mode === 'natural') {
      WorldCfg.npc_mode = cfg.npc_mode;
    }
    if (cfg.dialogue_interval_sec !== undefined && Number.isFinite(Number(cfg.dialogue_interval_sec))) {
      WorldCfg.dialogue_interval_sec = clamp(Number(cfg.dialogue_interval_sec), 3, 300);
    }
    if (Array.isArray(cfg.npc_lines)) {
      WorldCfg.custom_lines = parseCustomNpcLines(cfg.npc_lines);
    }
    try { localStorage.setItem(WORLD_CACHE_KEY, JSON.stringify(cfg)); } catch (_) {}
    if (NPCS.length) {
      updateNpcVisibility(1 + PLAYERS.size);
      // Chế độ Ngồi yên học: đưa cả NPC đi dạo (Vy) về ngồi ghế yên tĩnh
      NPCS.forEach(function (n) {
        if (!n.walker) return;
        if (WorldCfg.npc_mode === 'study') {
          const st = seatById('bench_0_r') || seatById('lib_bean_0');
          if (st) { n.seat = st; n.x = st.sx; n.y = st.sy; n.dir = st.dir; n.sitK = 1; n.moving = false; n.state = 'bench'; n.wait = 99999; }
        } else if (n.wait > 1000) {
          n.wait = 0.5;
        }
      });
      S.npcTalkT = Math.min(S.npcTalkT, WorldCfg.dialogue_interval_sec);
    }
  }
  async function loadWorldSettingsOnce() {
    const cached = readJson(WORLD_CACHE_KEY);
    if (cached) applyWorldConfig(cached);
    const sb = getSupabase();
    if (sb && typeof sb.from === 'function') {
      try {
        const res = await sb.from('world_settings').select('*').eq('id', 1).maybeSingle();
        if (res && res.data) applyWorldConfig(res.data);
      } catch (_) {}
    }
  }

  function matchesMeTarget(p) {
    if (!p) return false;
    if (p.target_key && p.target_key === ME.key) return true;
    const myU = normCmp(ME.uid), myN = normCmp(ME.name);
    const tU = normCmp(p.target_uid), tN = normCmp(p.target_name);
    if (tU && tU !== 'guest' && tU === myU) return true;
    if (tN && (tN === myN || (myU !== 'guest' && tN === myU))) return true;
    return false;
  }
  function findNpcByTarget(idOrName) {
    buildNpcs();
    const q = normCmp(idOrName);
    if (!q) return null;
    for (let i = 0; i < NPCS.length; i++) {
      const n = NPCS[i];
      if (normCmp(n.id) === q || normCmp(n.name) === q || normCmp(n.id).replace(/^npc_/, '') === q) return n;
    }
    return null;
  }
  function onAdminAction(p) {
    if (!p || typeof p !== 'object' || !p.type) return;
    if (p.cmd_id) {
      if (seenAdminCmds.has(p.cmd_id)) return;
      seenAdminCmds.add(p.cmd_id);
      if (seenAdminCmds.size > 160) seenAdminCmds.clear();
    }
    const type = String(p.type);
    if (type === 'broadcast_notice') {
      showAdminBroadcastBanner(p.message, p.sender);
    } else if (type === 'kick') {
      if (S.on && matchesMeTarget(p)) {
        close();
        showAdminKickOverlay(p.reason || (p.ban ? '⛔ Tài khoản của cậu đã bị khóa truy cập.' : '🚪 Admin đã mời cậu rời khỏi bản đồ Hân Academy.'));
      }
    } else if (type === 'mute') {
      if (matchesMeTarget(p)) {
        const mins = Number(p.minutes) || 0;
        const until = p.muted_until ? new Date(p.muted_until).getTime() : (mins > 0 ? Date.now() + mins * 60000 : 0);
        ME.mutedUntil = until > Date.now() ? until : 0;
        try {
          if (ME.mutedUntil) localStorage.setItem(MUTE_CACHE_PREFIX + scope(), String(ME.mutedUntil));
          else localStorage.removeItem(MUTE_CACHE_PREFIX + scope());
        } catch (_) {}
        if (ME.mutedUntil) {
          ME.bubble = null;
          toast('🔇 Admin đã tạm khóa chat của cậu trong ' + (mins || Math.ceil((ME.mutedUntil - Date.now()) / 60000)) + ' phút.');
        } else {
          toast('🔊 Admin đã mở khóa chat cho cậu.');
        }
      }
    } else if (type === 'config_updated') {
      applyWorldConfig(p.config || p);
    } else if (type === 'npc_speak') {
      const npc = findNpcByTarget(p.npc_id || p.npc_name);
      const line = String(p.text || '').replace(/[\x00-\x1F\x7F<>]/g, ' ').trim().slice(0, 140);
      if (npc && line) {
        npc.visible = true;
        npc.alpha = 1;
        const now = Date.now();
        npc.bubble = { text: line, born: now, until: now + 7500, lines: null };
      }
    } else if (type === 'skin_reset') {
      const tUid = normCmp(p.target_uid);
      Array.from(skinCache.keys()).forEach(function (k) {
        if (normCmp(k) === tUid) skinCache.delete(k);
      });
      Array.from(configCache.keys()).forEach(function (k) { if (normCmp(k) === tUid) configCache.delete(k); }); // xóa skin_config đã nhớ
      PLAYERS.forEach(function (pl) { if (normCmp(pl.uid) === tUid) pl.skinConfig = null; }); // người bị reset quay về ảnh mặc định
      if (matchesMeTarget(p)) {
        ME.skinConfig = null; // mình bị reset -> bỏ Pixel động
        ME.img = defaultChibi;
        ME.aura = 'none';
        try { localStorage.removeItem(ACTIVE_SKIN_KEY + ':' + scope()); } catch (_) {}
        toast('🛡️ Skin của cậu đã được Admin đưa về mặc định.');
      }
    } else if (type === 'pro_updated') {
      if (matchesMeTarget(p)) {
        ME.proOverride = !!p.is_pro;
        syncHud(); renderPomoUi(); netTrackProfile();
        toast(p.is_pro ? '👑 Cậu vừa được Admin kích hoạt đặc quyền PRO!' : 'Gói PRO của cậu đã được thu hồi.');
      }
    }
  }

  function dispatchAdminPacket(payload) {
    const packet = Object.assign({
      cmd_id: 'cmd_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
      sender: ME.name,
      ts: Date.now()
    }, payload);
    netSend('admin_action', packet);
    if (Net.adminBc) {
      try { Net.adminBc.postMessage({ ev: 'admin_action', p: packet }); } catch (_) {}
    }
    onAdminAction(packet);
  }

  async function verifyInGameAdmin() {
    if (ME.adminVerified === true) return true;
    if (window.HanSovereignAdmin && typeof window.HanSovereignAdmin.isVerifiedAdmin === 'function' && window.HanSovereignAdmin.isVerifiedAdmin()) {
      ME.adminVerified = true; return true;
    }
    if (window.__hanPlan && window.__hanPlan.loaded && window.__hanPlan.isAdmin === true) {
      ME.adminVerified = true; return true;
    }
    const isLocal = ['localhost', '127.0.0.1', ''].indexOf(location.hostname) !== -1;
    if (isLocal && sessionStorage.getItem('han_sov_local_admin_v1') === '1') {
      ME.adminVerified = true; return true;
    }
    if (token()) {
      try {
        const r = await fetch(api('/api/subscription/status'), { headers: { Authorization: 'Bearer ' + token() }, cache: 'no-store' });
        if (r.ok) {
          const d = await r.json();
          if (d && d.is_admin === true) { ME.adminVerified = true; return true; }
        }
      } catch (_) {}
    }
    const admTok = localStorage.getItem('giaHanAdminToken') || '';
    const admKey = sessionStorage.getItem('giahan_admin_key') || '';
    if (admTok || admKey) {
      try {
        const h = {};
        if (admTok) h.Authorization = 'Bearer ' + admTok;
        if (admKey) h['X-Admin-Key'] = admKey;
        const r = await fetch(api('/api/admin/users'), { headers: h, cache: 'no-store' });
        if (r.ok) { ME.adminVerified = true; return true; }
      } catch (_) {}
    }
    return false;
  }

  function findOnlinePeerByName(query) {
    const q = normCmp(query);
    if (!q) return null;
    let found = null;
    PLAYERS.forEach(function (p) {
      if (found) return;
      if (normCmp(p.name) === q || normCmp(p.uid) === q) found = p;
    });
    if (!found) {
      PLAYERS.forEach(function (p) {
        if (found) return;
        if (normCmp(p.name).indexOf(q) !== -1 || normCmp(p.uid).indexOf(q) !== -1) found = p;
      });
    }
    return found;
  }

  async function resetSkinInDb(uid) { // Admin reset: đặt skin_url = null, skin_public_id = null (và xóa ảnh base64 cũ) trong user_skins
    const sb = getSupabase();
    if (!sb || typeof sb.from !== 'function' || !uid || uid === 'guest') return false;
    try {
      const cur = await sb.from('user_skins').select('skins_json').eq('user_id', uid).maybeSingle();
      if (!cur || cur.error || !cur.data) return false; // không có dòng skin thì không có gì để reset
      let list = cur.data.skins_json;
      if (typeof list === 'string') { try { list = JSON.parse(list); } catch (_) { list = []; } } // cột jsonb đôi khi về dạng chuỗi
      if (!Array.isArray(list)) list = [];
      const cleared = list.map(function (x) {
        return x && typeof x === 'object' ? Object.assign({}, x, { skin_url: null, skin_public_id: null, image_data: null }) : x;
      }); // xóa cả image_data để skin cũ không "sống lại" nhờ cơ chế tương thích ngược
      const up = await sb.from('user_skins').update({ skins_json: cleared, updated_at: new Date().toISOString() }).eq('user_id', uid).select('user_id');
      return !!(up && !up.error && Array.isArray(up.data) && up.data.length);
    } catch (_) { return false; }
  }

  async function executeAdminSlashCommand(rawCmd) {
    const ok = await verifyInGameAdmin();
    if (!ok) {
      toast('⛔ Chỉ tài khoản Admin tối cao mới dùng được lệnh chỉ huy!');
      return;
    }
    const line = String(rawCmd || '').trim();
    const sp = line.indexOf(' ');
    const cmd = (sp === -1 ? line : line.slice(0, sp)).toLowerCase();
    const rest = sp === -1 ? '' : line.slice(sp + 1).trim();

    if (cmd === '/tb') {
      if (!rest) { toast('Cú pháp: /tb [nội dung thông báo]'); return; }
      dispatchAdminPacket({ type: 'broadcast_notice', message: rest });
      return;
    }
    if (cmd === '/mute') {
      const m = rest.match(/^(.+?)\s+(\d+)$/);
      const targetStr = m ? m[1].trim() : rest;
      const mins = m ? clamp(parseInt(m[2], 10) || 10, 0, 10080) : 10;
      if (!targetStr) { toast('Cú pháp: /mute [tên] [số phút]'); return; }
      const peer = findOnlinePeerByName(targetStr);
      const untilIso = mins > 0 ? new Date(Date.now() + mins * 60000).toISOString() : null;
      const tUid = peer ? peer.uid : normCmp(targetStr);
      const sb = getSupabase();
      if (sb && typeof sb.from === 'function' && tUid && tUid !== 'guest') {
        try { await sb.from('user_progress').upsert({ user_id: tUid, muted_until: untilIso }, { onConflict: 'user_id' }); } catch (_) {}
      }
      dispatchAdminPacket({
        type: 'mute',
        target_uid: tUid,
        target_key: peer ? peer.key : '',
        target_name: peer ? peer.name : targetStr,
        minutes: mins,
        muted_until: untilIso
      });
      toast('🔇 Đã phát lệnh cấm chat "' + (peer ? peer.name : targetStr) + '" (' + mins + ' phút).');
      return;
    }
    if (cmd === '/kick') {
      if (!rest) { toast('Cú pháp: /kick [tên người chơi]'); return; }
      const peer = findOnlinePeerByName(rest);
      dispatchAdminPacket({
        type: 'kick',
        target_uid: peer ? peer.uid : normCmp(rest),
        target_key: peer ? peer.key : '',
        target_name: peer ? peer.name : rest
      });
      toast('🚪 Đã phát lệnh đá "' + (peer ? peer.name : rest) + '" khỏi bản đồ.');
      return;
    }
    if (cmd === '/bot') {
      const sp2 = rest.indexOf(' ');
      if (sp2 === -1) { toast('Cú pháp: /bot [Minh|Linh|Khang|Vy] [câu nói]'); return; }
      const npcKey = rest.slice(0, sp2).trim();
      const speech = rest.slice(sp2 + 1).trim();
      const npc = findNpcByTarget(npcKey);
      if (!npc || !speech) { toast('Không tìm thấy NPC "' + npcKey + '" (chọn Minh, Linh, Khang hoặc Vy).'); return; }
      dispatchAdminPacket({ type: 'npc_speak', npc_id: npc.id, npc_name: npc.name, text: speech });
      toast('🎭 Đã ép NPC ' + npc.name + ' phát ngôn!');
      return;
    }
    if (cmd === '/resetskin') { // Admin đưa skin của một người chơi về mặc định
      if (!rest) { toast('Cú pháp: /resetskin [tên người chơi]'); return; }
      const peer = findOnlinePeerByName(rest);
      const tUid = peer ? peer.uid : normCmp(rest);
      const done = await resetSkinInDb(tUid); // xóa skin_url + skin_public_id (và ảnh cũ) trên Supabase
      dispatchAdminPacket({
        type: 'skin_reset',
        target_uid: tUid,
        target_key: peer ? peer.key : '',
        target_name: peer ? peer.name : rest
      });
      toast(done ? '🧹 Đã reset skin của "' + (peer ? peer.name : rest) + '" về mặc định.' : '⚠️ Đã phát lệnh nhưng chưa ghi được Supabase (kiểm tra tên người chơi hoặc quyền bảng user_skins).');
      return;
    }
    toast('Lệnh Admin hỗ trợ: /tb, /mute, /kick, /bot, /resetskin');
  }

  function sendChatMessage(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return false;
    // Lệnh quyền lực Admin bắt đầu bằng "/" -> ẩn hoàn toàn khỏi bong bóng chat thường
    if (trimmed.charAt(0) === '/') {
      void executeAdminSlashCommand(trimmed);
      return true;
    }
    const now = Date.now();
    if (ME.mutedUntil && now < ME.mutedUntil) {
      const remSec = Math.max(1, Math.ceil((ME.mutedUntil - now) / 1000));
      const remTxt = remSec >= 60 ? (Math.ceil(remSec / 60) + ' phút') : (remSec + ' giây');
      toast('🔇 Cậu đang bị tạm cấm chat bởi Admin (còn ' + remTxt + ').');
      return false;
    }
    const txt = cleanChat(trimmed);
    if (!txt) return false;
    if (now - Net.lastChat < CHAT_CD) {
      toast('Nhắn chậm một chút nha (khoảng 2 giây/tin)');
      return false;
    }
    Net.lastChat = now;
    ME.bubble = { text: txt, born: now, until: now + BUBBLE_MS, lines: null };
    netSend('chat', { k: ME.key, uid: ME.uid, t: txt });
    return true;
  }
  function sendEmote(idx) {
    if (!(idx >= 0 && idx < EMOTES.length)) return;
    const now = Date.now();
    if (now - Net.lastEmote < EMOTE_CD) return;
    Net.lastEmote = now;
    ME.emote = { i: EMOTES[idx].i, born: now, until: now + EMOTE_MS };
    netSend('emote', { k: ME.key, uid: ME.uid, e: idx });
  }

  /* ---------------------------- 12. MINI GAME CỜ CARO CĂN TIN (AI & 2 NGƯỜI) ---------------------------- */
  const CARO_N = 11;
  const GAME_CD_KEY = 'han_academy_game_cd_v1';
  const GAME_CD_MS = 3 * 60 * 1000; // giới hạn thưởng EXP mỗi 3 phút chống cày lạm dụng
  const Caro = {
    open: false, mode: 'ai', // 'ai' | 'pvp'
    board: [], turn: 'X', mySym: 'X', over: false, winLine: null, last: null, moves: 0,
    gid: '', peerKey: '', peerName: '', aiTimer: 0, pendingInv: null
  };
  function resetCaroBoard(mySym, startTurn) {
    clearTimeout(Caro.aiTimer);
    Caro.board = [];
    for (let r = 0; r < CARO_N; r++) {
      const row = []; for (let c = 0; c < CARO_N; c++) row.push('');
      Caro.board.push(row);
    }
    Caro.mySym = mySym || 'X';
    Caro.turn = startTurn || 'X';
    Caro.over = false; Caro.winLine = null; Caro.last = null; Caro.moves = 0;
    renderCaroUi();
  }
  function checkCaroWin(b, r, c, sym) {
    const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (let d = 0; d < 4; d++) {
      const dr = dirs[d][0], dc = dirs[d][1], line = [[r, c]];
      for (let s = 1; s < 5; s++) { const nr = r + dr * s, nc = c + dc * s; if (nr >= 0 && nr < CARO_N && nc >= 0 && nc < CARO_N && b[nr][nc] === sym) line.push([nr, nc]); else break; }
      for (let s = 1; s < 5; s++) { const nr = r - dr * s, nc = c - dc * s; if (nr >= 0 && nr < CARO_N && nc >= 0 && nc < CARO_N && b[nr][nc] === sym) line.unshift([nr, nc]); else break; }
      if (line.length >= 5) return line.slice(0, 5);
    }
    return null;
  }
  function scoreCaroCell(b, r, c, sym) {
    const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    let total = (5 - Math.hypot(r - 5, c - 5)) * 1.2;
    for (let d = 0; d < 4; d++) {
      const dr = dirs[d][0], dc = dirs[d][1];
      let cnt = 1, open = 0;
      for (let s = 1; s < 5; s++) { const nr = r + dr * s, nc = c + dc * s; if (nr < 0 || nr >= CARO_N || nc < 0 || nc >= CARO_N) break; if (b[nr][nc] === sym) cnt++; else { if (!b[nr][nc]) open++; break; } }
      for (let s = 1; s < 5; s++) { const nr = r - dr * s, nc = c - dc * s; if (nr < 0 || nr >= CARO_N || nc < 0 || nc >= CARO_N) break; if (b[nr][nc] === sym) cnt++; else { if (!b[nr][nc]) open++; break; } }
      if (cnt >= 5) total += 100000;
      else if (cnt === 4 && open === 2) total += 12000;
      else if (cnt === 4 && open === 1) total += 2600;
      else if (cnt === 3 && open === 2) total += 1500;
      else if (cnt === 3 && open === 1) total += 180;
      else if (cnt === 2 && open === 2) total += 95;
      else if (cnt === 2 && open === 1) total += 18;
    }
    return total;
  }
  function pickCaroAiMove() {
    let best = null, bestSc = -1;
    for (let r = 0; r < CARO_N; r++) {
      for (let c = 0; c < CARO_N; c++) {
        if (Caro.board[r][c]) continue;
        const atk = scoreCaroCell(Caro.board, r, c, 'O');
        const def = scoreCaroCell(Caro.board, r, c, 'X');
        const sc = atk * 1.06 + def + Math.random() * 6;
        if (sc > bestSc) { bestSc = sc; best = [r, c]; }
      }
    }
    return best || [5, 5];
  }
  function grantMiniGameExp(didWin) {
    if (!didWin && Caro.moves < 6) return;
    const cdKey = GAME_CD_KEY + ':' + scope();
    const lastAt = Number(readJson(cdKey)) || 0, now = Date.now();
    if (now - lastAt < GAME_CD_MS) {
      const waitMin = Math.max(1, Math.ceil((GAME_CD_MS - (now - lastAt)) / 60000));
      toast((didWin ? '🎉 Thắng ván Caro đẹp lắm!' : '🎲 Ván đấu vui ghê!') + ' (Thưởng EXP giải trí hồi sau ~' + waitMin + 'p)');
      return;
    }
    writeJson(cdKey, now);
    const pro = isPro(), base = didWin ? 15 : 5, earned = pro ? Math.round(base * 1.5) : base;
    const prevLv = ME.level;
    ME.xp = (ME.xp || 0) + earned;
    ME.level = Math.max(ME.level, levelFromXp(ME.xp));
    syncHud();
    spawnSparks(ME.x, ME.y, 12);
    if (ME.level > prevLv) toast('🎓 +' + earned + ' EXP giải trí · Lên Lv.' + ME.level + ' (' + rankOf(ME.level, 0).title + ')!');
    else toast((didWin ? '🎉 Thắng cờ Caro! +' : '🎲 Chơi xong ván Caro! +') + earned + ' EXP' + (pro ? ' (Pro x1.5)' : ''));
    persistExpToProgress(earned, 2, pro, 'minigame_caro');
  }
  function applyCaroMove(r, c, sym) {
    if (Caro.over || r < 0 || r >= CARO_N || c < 0 || c >= CARO_N || Caro.board[r][c]) return false;
    Caro.board[r][c] = sym;
    Caro.last = [r, c];
    Caro.moves++;
    const win = checkCaroWin(Caro.board, r, c, sym);
    if (win) {
      Caro.over = true; Caro.winLine = win;
      renderCaroUi();
      const iWon = sym === Caro.mySym;
      grantMiniGameExp(iWon);
      return true;
    }
    if (Caro.moves >= CARO_N * CARO_N) {
      Caro.over = true; renderCaroUi(); grantMiniGameExp(false);
      return true;
    }
    Caro.turn = sym === 'X' ? 'O' : 'X';
    renderCaroUi();
    return true;
  }
  function onCaroCellClick(r, c) {
    if (Caro.over || Caro.board[r][c]) return;
    if (Caro.mode === 'pvp' && !Caro.peerKey) { toast('Hãy mời 1 bạn học trong danh sách để bắt đầu ván 2 người nha!'); return; }
    if (Caro.turn !== Caro.mySym) return;
    if (!applyCaroMove(r, c, Caro.mySym)) return;
    if (Caro.mode === 'ai' && !Caro.over) {
      Caro.aiTimer = setTimeout(function () {
        if (!Caro.open || Caro.mode !== 'ai' || Caro.over) return;
        const mv = pickCaroAiMove();
        applyCaroMove(mv[0], mv[1], 'O');
      }, 250);
    } else if (Caro.mode === 'pvp' && Caro.peerKey) {
      netSend('caro', { op: 'mv', gid: Caro.gid, from: ME.key, to: Caro.peerKey, r: r, c: c, sym: Caro.mySym });
    }
  }
  function openCaroWindow() {
    Ai.open = false; if (el.aiWin) el.aiWin.hidden = true;
    Pomo.open = false; if (el.pomoPop) el.pomoPop.hidden = true;
    Caro.open = true;
    if (!Caro.board.length) resetCaroBoard('X', 'X');
    if (el.caroWin) el.caroWin.hidden = false;
    renderCaroUi();
  }
  function closeCaroWindow(notifyPeer) {
    clearTimeout(Caro.aiTimer);
    if (notifyPeer !== false && Caro.mode === 'pvp' && Caro.peerKey) {
      netSend('caro', { op: 'leave', gid: Caro.gid, from: ME.key, to: Caro.peerKey });
      Caro.peerKey = ''; Caro.peerName = '';
    }
    Caro.open = false;
    if (el.caroWin) el.caroWin.hidden = true;
  }
  function inviteCaroPeer(targetKey) {
    const pl = PLAYERS.get(targetKey);
    if (!pl) { toast('Bạn học này vừa rời trường rồi.'); renderCaroPeers(); return; }
    Caro.mode = 'pvp';
    Caro.gid = ME.key + '_' + Date.now().toString(36);
    Caro.peerKey = ''; Caro.peerName = pl.name;
    netSend('caro', { op: 'inv', gid: Caro.gid, from: ME.key, fromName: ME.name, to: targetKey });
    toast('🎲 Đã gửi lời mời đấu Cờ Caro tới ' + pl.name + '…');
  }
  function onCaroPeerLeft() {
    const old = Caro.peerName || 'Bạn chơi';
    Caro.peerKey = ''; Caro.peerName = ''; Caro.over = true;
    if (Caro.open) { toast(old + ' đã rời bàn cờ.'); renderCaroUi(); }
  }
  function onNetCaro(m) {
    if (!m || typeof m !== 'object' || m.to !== ME.key) return;
    if (m.op === 'inv') {
      Caro.pendingInv = { gid: String(m.gid || ''), from: String(m.from || ''), name: String(m.fromName || 'Bạn học').replace(/[<>]/g, '').slice(0, 24) };
      if (el.invText && el.invBox) {
        el.invText.textContent = '🎲 ' + Caro.pendingInv.name + ' rủ cậu đấu Cờ Caro!';
        el.invBox.hidden = false;
      }
    } else if (m.op === 'acc' && m.gid === Caro.gid) {
      Caro.mode = 'pvp';
      Caro.peerKey = String(m.from || '');
      Caro.peerName = String(m.fromName || 'Bạn học').replace(/[<>]/g, '').slice(0, 24);
      openCaroWindow();
      resetCaroBoard('X', 'X');
      toast('🎲 ' + Caro.peerName + ' đã nhận lời! Cậu đi trước (✕).');
    } else if (m.op === 'mv' && m.gid === Caro.gid && m.from === Caro.peerKey) {
      const sym = Caro.mySym === 'X' ? 'O' : 'X';
      if (Caro.turn === sym) applyCaroMove(Number(m.r), Number(m.c), sym);
    } else if (m.op === 'rematch' && m.gid === Caro.gid && m.from === Caro.peerKey) {
      const nextStart = m.start === 'O' ? 'O' : 'X';
      resetCaroBoard(Caro.mySym, nextStart);
      toast('🔄 ' + Caro.peerName + ' bắt đầu ván Caro mới!');
    } else if (m.op === 'leave' && m.from === Caro.peerKey) {
      onCaroPeerLeft();
    }
  }
  function acceptCaroInvite() {
    const inv = Caro.pendingInv; Caro.pendingInv = null;
    if (el.invBox) el.invBox.hidden = true;
    if (!inv || !PLAYERS.has(inv.from)) { toast('Lời mời đã hết hiệu lực.'); return; }
    Caro.mode = 'pvp'; Caro.gid = inv.gid; Caro.peerKey = inv.from; Caro.peerName = inv.name;
    openCaroWindow();
    resetCaroBoard('O', 'X');
    netSend('caro', { op: 'acc', gid: inv.gid, from: ME.key, fromName: ME.name, to: inv.from });
  }
  function renderCaroPeers() {
    if (!el.caroPeers) return;
    el.caroPeers.innerHTML = '';
    if (Caro.mode !== 'pvp' || Caro.peerKey) { el.caroPeers.hidden = true; return; }
    el.caroPeers.hidden = false;
    if (!PLAYERS.size) {
      const empty = document.createElement('div');
      empty.className = 'ha-cempty';
      empty.textContent = 'Chưa có bạn học khác online. Mở thêm 1 tab trình duyệt nữa để rủ đấu 2 người nha!';
      el.caroPeers.appendChild(empty);
      return;
    }
    const arr = Array.from(PLAYERS.values()).sort(function (a, b) {
      return Math.hypot(a.x - GAME_SPOT.x, a.y - GAME_SPOT.y) - Math.hypot(b.x - GAME_SPOT.x, b.y - GAME_SPOT.y);
    });
    arr.slice(0, 5).forEach(function (p) {
      const row = document.createElement('div'); row.className = 'ha-cpeer';
      const nm = document.createElement('span');
      const near = Math.hypot(p.x - GAME_SPOT.x, p.y - GAME_SPOT.y) < 120;
      nm.textContent = p.name + (near ? ' · cạnh bàn' : '');
      const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = 'Mời đấu';
      bt.addEventListener('click', function () { inviteCaroPeer(p.key); });
      row.appendChild(nm); row.appendChild(bt);
      el.caroPeers.appendChild(row);
    });
  }
  function renderCaroUi() {
    if (!el.caroGrid) return;
    el.caroTabAi.classList.toggle('on', Caro.mode === 'ai');
    el.caroTabPvp.classList.toggle('on', Caro.mode === 'pvp');
    renderCaroPeers();
    let st = '';
    if (Caro.mode === 'pvp' && !Caro.peerKey) st = 'Chọn 1 bạn học bên dưới để mời đấu';
    else if (Caro.over) {
      if (Caro.winLine) {
        const wSym = Caro.board[Caro.winLine[0][0]][Caro.winLine[0][1]];
        st = wSym === Caro.mySym ? '🎉 Cậu thắng ván này rồi!' : ('👏 ' + (Caro.mode === 'ai' ? 'Máy Căn tin' : Caro.peerName) + ' thắng ván này!');
      } else st = '🤝 Hòa cờ rồi!';
    } else {
      const myTurn = Caro.turn === Caro.mySym;
      st = myTurn ? ('Lượt của cậu (' + (Caro.mySym === 'X' ? '✕' : '○') + ')') : ('Đợi ' + (Caro.mode === 'ai' ? 'máy nghĩ…' : (Caro.peerName + ' đi…')));
    }
    el.caroStatus.textContent = st;
    const winSet = new Set();
    if (Caro.winLine) Caro.winLine.forEach(function ( cell) { winSet.add(cell[0] + ',' + cell[1]); });
    const cells = el.caroGrid.children;
    for (let r = 0; r < CARO_N; r++) {
      for (let c = 0; c < CARO_N; c++) {
        const idx = r * CARO_N + c, btn = cells[idx];
        if (!btn) continue;
        const v = Caro.board[r][c];
        btn.textContent = v === 'X' ? '✕' : (v === 'O' ? '○' : '');
        btn.dataset.v = v;
        btn.classList.toggle('last', !!(Caro.last && Caro.last[0] === r && Caro.last[1] === c));
        btn.classList.toggle('win', winSet.has(r + ',' + c));
      }
    }
  }

  /* ---------------------------- 13. VA CHẠM, NGỒI GHẾ, NỘI SUY & CẬP NHẬT ---------------------------- */
  function hit(x, y) { // khung chân 18x8 (giữ nguyên của Phần 1)
    const x0 = x - 9, x1 = x + 9, y0 = y - 7, y1 = y + 1, c = WORLD.cols;
    for (let i = 0; i < c.length; i++) { const o = c[i]; if (x1 > o[0] && x0 < o[0] + o[2] && y1 > o[1] && y0 < o[1] + o[3]) return true; }
    return false;
  }
  function findNearSeat() {
    if (ME.seat) return null;
    let best = null, bestD = 56;
    for (let i = 0; i < SEATS.length; i++) {
      const s = SEATS[i];
      if (seatTaken(s, null)) continue;
      const d = Math.hypot(ME.x - s.ax, ME.y - s.ay);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (!best && Math.hypot(ME.x - GAME_SPOT.x, ME.y - GAME_SPOT.y) < 68) {
      return { id: '_game_only', onlyGame: true, game: true, px: GAME_SPOT.px, py: GAME_SPOT.py };
    }
    return best;
  }
  function syncStudyUi() {
    const atDesk = !!(ME.seat && ME.seat.desk);
    const atGame = !!(ME.seat && ME.seat.game);
    if (el.studyBar) el.studyBar.hidden = !atDesk;
    if (el.gameBar) el.gameBar.hidden = !atGame;
    if (!atDesk) {
      Pomo.open = false; if (el.pomoPop) el.pomoPop.hidden = true;
      Ai.open = false; if (el.aiWin) el.aiWin.hidden = true;
    }
    if (!atGame && Caro.open) closeCaroWindow(true);
    renderPomoUi();
  }
  function sitOn(seat) {
    if (!seat) return;
    if (seat.onlyGame) { openCaroWindow(); hideHint(); return; }
    if (seatTaken(seat, null)) return;
    ME.standX = !hit(ME.x, ME.y) ? ME.x : seat.ex;
    ME.standY = !hit(ME.x, ME.y) ? ME.y : seat.ey;
    ME.seat = seat; ME.dir = seat.dir; ME.vx = ME.vy = 0; ME.moving = false;
    ME.sitAt = performance.now();
    S.nearSeat = null;
    syncStudyUi();
    if (seat.game) openCaroWindow();
    hideHint();
    netPumpMove(Date.now());
    netTrackProfile();
  }
  function standUp(nudgeX, nudgeY) {
    if (!ME.seat) return;
    const st = ME.seat;
    ME.seat = null;
    let tx = ME.standX, ty = ME.standY;
    if (hit(tx, ty)) { tx = st.ex; ty = st.ey; }
    if ((nudgeX || nudgeY) && !hit(tx + nudgeX * 4, ty + nudgeY * 4)) { tx += nudgeX * 4; ty += nudgeY * 4; }
    ME.x = tx; ME.y = ty;
    syncStudyUi();
    netPumpMove(Date.now());
    netTrackProfile();
  }
  function inputVec() {
    const k = S.keys, out = S.ivec; let dx = 0, dy = 0;
    if (k.a || k.arrowleft) dx -= 1; if (k.d || k.arrowright) dx += 1; if (k.w || k.arrowup) dy -= 1; if (k.s || k.arrowdown) dy += 1;
    if (dx || dy) { const l = Math.hypot(dx, dy); out[0] = dx / l; out[1] = dy / l; return out; }
    if (S.joy.on) { out[0] = S.joy.vx; out[1] = S.joy.vy; return out; }
    out[0] = 0; out[1] = 0; return out;
  }
  function updatePeers(dt, nowMs) { // nội suy mượt (lerp) vị trí người chơi khác
    PLAYERS.forEach(function (p) {
      if (p.bubble && nowMs > p.bubble.until) p.bubble = null;
      if (p.emote && nowMs > p.emote.until) p.emote = null;
      if (p.seat) {
        p.x += (p.seat.sx - p.x) * Math.min(1, dt * 11);
        p.y += (p.seat.sy - p.y) * Math.min(1, dt * 11);
        p.sitK += (1 - p.sitK) * Math.min(1, dt * 10);
        p.dir = p.seat.dir;
        p.moving = false;
        p.renderMoving = false;
      } else {
        p.sitK += (0 - p.sitK) * Math.min(1, dt * 10);
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
        if (d > 260) { p.x = p.tx; p.y = p.ty; }
        else {
          const k = Math.min(1, dt * 11);
          p.x += dx * k; p.y += dy * k;
        }
        const walking = d > 2.2 || (p.moving && d > 0.4);
        if (walking) p.walkT += dt;
        p.renderMoving = walking;
      }
    });
  }
  function triggerNpcBubble(nowMs) {
    if (!WorldCfg.npc_enabled) return;
    const vw = S.cw / S.z, vh = S.ch / S.z;
    const vis = NPCS.filter(function (n) { return n.visible && n.alpha > 0.85; });
    if (!vis.length) return;
    const inView = vis.filter(function (n) { return n.x > S.cx - 80 && n.x < S.cx + vw + 80 && n.y > S.cy - 40 && n.y < S.cy + vh + 80; });
    const poolN = inView.length ? inView : vis;
    const npc = poolN[Math.floor(Math.random() * poolN.length)];
    const cand = [], linesPool = activeNpcLines();
    linesPool.forEach(function (ln, idx) {
      if ((ln.z === 'any' || ln.z === npc.zone) && S.recentLines.indexOf(idx) === -1) cand.push([ln.t, idx]);
    });
    if (!cand.length) {
      linesPool.forEach(function (ln, idx) { if (ln.z === 'any' || ln.z === npc.zone) cand.push([ln.t, idx]); });
    }
    if (!cand.length) return;
    const pick = cand[Math.floor(Math.random() * cand.length)];
    S.recentLines.push(pick[1]); if (S.recentLines.length > 6) S.recentLines.shift();
    npc.bubble = { text: pick[0], born: nowMs, until: nowMs + BUBBLE_MS, lines: null };
  }
  function updateNpcs(dt, nowMs) {
    for (let i = 0; i < NPCS.length; i++) {
      const n = NPCS[i];
      const tgtA = n.visible ? 1 : 0;
      n.alpha += (tgtA - n.alpha) * Math.min(1, dt * 2.6);
      if (Math.abs(tgtA - n.alpha) < 0.005) n.alpha = tgtA;
      if (n.bubble && nowMs > n.bubble.until) n.bubble = null;
      if (n.alpha < 0.02) { if (n.walker && n.seat) n.seat = null; continue; }
      if (!n.walker || WorldCfg.npc_mode === 'study') { n.sitK = 1; n.moving = false; continue; }
      if (n.state === 'bench' && n.seat) {
        n.moving = false;
        n.x += (n.seat.sx - n.x) * Math.min(1, dt * 8);
        n.y += (n.seat.sy - n.y) * Math.min(1, dt * 8);
        n.sitK += (1 - n.sitK) * Math.min(1, dt * 7);
        n.dir = n.seat.dir;
        n.wait -= dt;
        if (n.wait <= 0 || !n.visible) {
          n.x = n.seat.ex; n.y = n.seat.ey; n.seat = null;
          n.state = 'walk'; n.wp = (n.wp + 1) % VY_ROUTE.length;
        }
      } else if (n.state === 'idle') {
        n.moving = false; n.sitK += (0 - n.sitK) * Math.min(1, dt * 8);
        n.wait -= dt;
        if (n.wait <= 0) { n.state = 'walk'; n.wp = (n.wp + 1) % VY_ROUTE.length; }
      } else {
        n.sitK += (0 - n.sitK) * Math.min(1, dt * 8);
        const wp = VY_ROUTE[n.wp], dx = wp.x - n.x, dy = wp.y - n.y, d = Math.hypot(dx, dy);
        if (d < 5) {
          n.moving = false;
          const bs = wp.bench ? seatById(wp.bench) : null;
          if (bs && Math.random() < 0.55 && !seatTaken(bs, n) && Math.hypot(ME.x - bs.sx, ME.y - bs.sy) > 36) {
            n.seat = bs; n.state = 'bench'; n.wait = 10 + Math.random() * 6;
          } else {
            n.state = 'idle'; n.wait = wp.pause || (0.8 + Math.random() * 1.4);
          }
        } else {
          const sp = 56, vx = dx / d * sp, vy = dy / d * sp;
          const nx = n.x + vx * dt, ny = n.y + vy * dt;
          if (!hit(nx, n.y)) n.x = nx;
          if (!hit(n.x, ny)) n.y = ny;
          if (Math.abs(vx) > 4) n.dir = vx < 0 ? -1 : 1;
          n.moving = true; n.walkT += dt * 0.72;
        }
      }
    }
    S.npcTalkT -= dt;
    if (S.npcTalkT <= 0) {
      const baseGap = Math.max(4, Number(WorldCfg.dialogue_interval_sec) || 18);
      S.npcTalkT = baseGap * (0.75 + Math.random() * 0.5);
      triggerNpcBubble(nowMs);
    }
  }
  function update(dt) {
    const nowMs = Date.now();
    if (ME.bubble && nowMs > ME.bubble.until) ME.bubble = null;
    if (ME.emote && nowMs > ME.emote.until) ME.emote = null;
    const v = inputVec();
    if (ME.seat) {
      if ((Math.abs(v[0]) > 0.2 || Math.abs(v[1]) > 0.2) && performance.now() - ME.sitAt > 220) {
        standUp(v[0], v[1]);
      } else {
        ME.vx = ME.vy = 0; ME.moving = false;
        ME.x += (ME.seat.sx - ME.x) * Math.min(1, dt * 11);
        ME.y += (ME.seat.sy - ME.y) * Math.min(1, dt * 11);
        ME.sitK += (1 - ME.sitK) * Math.min(1, dt * 10);
      }
    }
    if (!ME.seat) {
      ME.sitK += (0 - ME.sitK) * Math.min(1, dt * 10);
      const tgtX = v[0] * SPEED, tgtY = v[1] * SPEED, acc = Math.min(1, dt * 12);
      ME.vx += (tgtX - ME.vx) * acc; ME.vy += (tgtY - ME.vy) * acc;
      if (Math.abs(ME.vx) < 2 && !v[0]) ME.vx = 0; if (Math.abs(ME.vy) < 2 && !v[1]) ME.vy = 0;
      const nx = ME.x + ME.vx * dt, ny = ME.y + ME.vy * dt;
      if (!hit(nx, ME.y)) ME.x = nx; else ME.vx = 0;
      if (!hit(ME.x, ny)) ME.y = ny; else ME.vy = 0;
      if (Math.abs(ME.vx) > 8) ME.dir = ME.vx < 0 ? -1 : 1;
      ME.moving = Math.hypot(ME.vx, ME.vy) > 20; if (ME.moving) ME.walkT += dt;
      S.nearSeat = findNearSeat();
    }
    netPumpMove(nowMs);
    updatePeers(dt, nowMs);
    // camera lerp mượt
    const vw = S.cw / S.z, vh = S.ch / S.z;
    const tx = clamp(ME.x - vw / 2, 0, Math.max(0, MW - vw)), ty = clamp(ME.y - 20 - vh / 2, 0, Math.max(0, MH - vh));
    const k = S.camInit ? Math.min(1, dt * 5) : 1; S.camInit = true;
    S.cx += (tx - S.cx) * k; S.cy += (ty - S.cy) * k;
    // khu vực
    const z = zoneAt(ME.x, ME.y); if (z !== S.zone) { S.zone = z; if (el.zone) { el.zone.textContent = z; el.zone.classList.remove('pulse'); void el.zone.offsetWidth; el.zone.classList.add('pulse'); } }
    // lá rơi + hạt sáng cộng EXP (nén mảng tại chỗ, 0 cấp phát mảng mới mỗi frame)
    const maxLeaves = S.lite ? 4 : 12;
    S.leafT -= dt;
    if (S.leafT <= 0 && S.leaves.length < maxLeaves) {
      S.leafT = (S.lite ? 1.2 : 0.55) + Math.random() * 0.9;
      S.visTrees.length = 0;
      for (let i = 0; i < WORLD.trees.length; i++) {
        const tr = WORLD.trees[i];
        if (tr.x > S.cx - 60 && tr.x < S.cx + vw + 60 && tr.y > S.cy && tr.y < S.cy + vh + 120) S.visTrees.push(tr);
      }
      if (S.visTrees.length) {
        const tr = S.visTrees[Math.floor(Math.random() * S.visTrees.length)];
        S.leaves.push({ x: tr.x + (Math.random() - 0.5) * 70, y: tr.y - 70 - Math.random() * 30, gy: tr.y + (Math.random() - 0.3) * 40, life: 0, ph: Math.random() * 6, c: Math.random() < 0.5 ? '#c9a55a' : '#9cc47a' });
      }
    }
    let lw = 0;
    for (let i = 0; i < S.leaves.length; i++) {
      const l = S.leaves[i]; l.life += dt;
      if (l.y < l.gy) { l.y += 16 * dt; l.x += Math.sin(l.life * 2 + l.ph) * 18 * dt; }
      if (l.life < 9 && lw < maxLeaves) S.leaves[lw++] = l;
    }
    S.leaves.length = lw;
    let swIdx = 0;
    for (let i = 0; i < S.sparks.length; i++) {
      const p = S.sparks[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 10 * dt;
      if (p.life > 0) S.sparks[swIdx++] = p;
    }
    S.sparks.length = swIdx;
    tickPomo();
    updateNpcs(dt, nowMs);
  }

  /* ---------------------------- 14. VẼ KHUNG HÌNH (TỐI ƯU RAM & MÁY YẾU) ---------------------------- */
  const initPerf = loadPerfPref();
  const S = {
    on: false, raf: 0, bgTimer: 0, resizeT: 0, lastT: 0, lastDrawMs: 0, fpsSlow: 0,
    lite: initPerf.lite, liteManual: initPerf.manual,
    cv: null, g: null, ground: null, gs: 0,
    cw: 0, ch: 0, dpr: 1, z: 1, cx: 0, cy: 0, camInit: false,
    keys: {}, ivec: [0, 0], drawList: [], charList: [], visTrees: [],
    joy: { on: false, id: -1, bx: 0, by: 0, vx: 0, vy: 0 },
    zone: '', leaves: [], leafT: 0, motes: [], sparks: [],
    nearSeat: null, sitLastX: -999, sitLastY: -999, sitLastTxt: '',
    npcTalkT: 5, recentLines: [], realCount: 1,
    chatOpen: false, emoteOpen: false, chatIdleT: 0,
    isTouch: false, from: '', handlers: [], ro: null
  };
  const el = {};

  function syncPerfUi() {
    if (el.root) el.root.classList.toggle('ha-lite', !!S.lite);
    if (el.perfHigh) {
      el.perfHigh.classList.toggle('on', !S.lite);
      el.perfHigh.setAttribute('aria-pressed', String(!S.lite));
    }
    if (el.perfLow) {
      el.perfLow.classList.toggle('on', !!S.lite);
      el.perfLow.setAttribute('aria-pressed', String(!!S.lite));
    }
  }
  function applyLiteMode(on, isManual, showNotice) {
    const next = !!on;
    if (isManual) {
      S.liteManual = true;
      try { localStorage.setItem(PERF_KEY, next ? '1' : '0'); } catch (_) {}
    }
    if (S.lite === next && S.ground) { syncPerfUi(); return; }
    S.lite = next; S.fpsSlow = 0;
    syncPerfUi();
    if (S.on) {
      if (S.lite) {
        if (S.leaves.length > 4) S.leaves.length = 4;
        S.motes.length = 0;
      } else if (!S.motes.length) {
        for (let i = 0; i < 18; i++) S.motes.push({ x: Math.random() * (S.cw || innerWidth), y: Math.random() * (S.ch || innerHeight), r: 0.8 + Math.random() * 1.8, s: 0.08 + Math.random() * 0.18, p: Math.random() * 6 });
      }
      freeWorldGraphics();
      buildWorld();
      resizeNow();
      if (showNotice) {
        toast(S.lite
          ? (isManual ? '🍃 Chế độ Máy yếu: giảm ~70% RAM đồ họa, chạy siêu nhẹ & mát máy' : '🍃 Máy hơi tụt khung hình — đã tự chuyển sang Máy yếu cho mượt hơn')
          : '✨ Chế độ Máy mạnh: bật đủ hiệu ứng nắng, lá rơi & độ nét cao (60 FPS)');
      }
    }
  }
  function resizeNow() {
    if (!S.cv || !el.root) return;
    const r = el.root.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return;
    const mobile = Math.min(r.width, r.height) < 640;
    const rawDpr = window.devicePixelRatio || 1;
    // Giới hạn DPR thông minh: Máy yếu = 1.0; Điện thoại = tối đa 1.3; Máy tính = tối đa 1.5 (tránh framebuffer 4K ngốn 50–66MB VRAM)
    let dpr = S.lite ? 1 : Math.min(mobile ? 1.3 : 1.5, rawDpr);
    const maxPx = S.lite ? 1050000 : 2100000; // trần tổng điểm ảnh khung hình
    if (r.width * r.height * dpr * dpr > maxPx) dpr = Math.max(0.85, Math.sqrt(maxPx / (r.width * r.height)));
    S.dpr = Math.round(dpr * 20) / 20;
    S.cw = r.width; S.ch = r.height;
    S.cv.width = Math.round(S.cw * S.dpr); S.cv.height = Math.round(S.ch * S.dpr);
    S.z = clamp(Math.sqrt(S.cw * S.ch) / 700, 0.9, 1.8);
    // Nền tĩnh vẽ trực tiếp 1 lần ở tỉ lệ 0.72 (Máy yếu ~5.7MB) hoặc 1.0 (Chuẩn ~11MB, giảm hơn một nửa so với 25MB cũ)
    const gs = S.lite ? 0.72 : 1;
    if (!S.ground || gs !== S.gs) {
      if (S.ground) { S.ground.width = 0; S.ground.height = 0; }
      S.gs = gs;
      S.ground = buildGround(gs);
    }
    S.camInit = false;
  }
  function resize() { // chống gọi dồn dập khi xoay màn hình hoặc kéo cửa sổ
    if (!S.ground) { resizeNow(); return; }
    clearTimeout(S.resizeT);
    S.resizeT = setTimeout(resizeNow, 90);
  }
  function drawProHalo(g, x, y, t, sitK) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.9);
    const rx = (20 + pulse * 1.8) * (1 - 0.12 * sitK), ry = (7.6 + pulse * 0.7) * (1 - 0.12 * sitK);
    const prevA = g.globalAlpha;
    g.globalAlpha = prevA * (0.26 + 0.08 * pulse);
    g.drawImage(proHaloTex(), x - rx * 1.3, y + 1.5 - ry * 1.3, rx * 2.6, ry * 2.6);
    g.globalAlpha = prevA;
    g.strokeStyle = 'rgba(238,184,82,' + (0.48 + 0.16 * pulse).toFixed(3) + ')';
    g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(x, y + 1.5, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    const nMotes = S.lite ? 2 : 4;
    for (let i = 0; i < nMotes; i++) {
      const p = (t * 0.26 + i * (1 / nMotes)) % 1, ang = t * 0.65 + i * (6.28 / nMotes);
      const mx = x + Math.cos(ang) * (15 - p * 3), my = y - 2 - p * 36;
      const a = Math.sin(p * Math.PI);
      if (!S.lite) {
        g.fillStyle = 'rgba(235,175,65,' + (a * 0.45).toFixed(3) + ')';
        g.beginPath(); g.arc(mx, my, 2.3, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = 'rgba(255,248,214,' + (a * 0.88).toFixed(3) + ')';
      g.beginPath(); g.arc(mx, my, 1.35, 0, Math.PI * 2); g.fill();
    }
  }
  function resolveCharSkin(a, isMe) {
    if (isMe) return { img: a.img || defaultChibi, aura: a.aura || 'none', pro: isPro() };
    if (a.isNpc) return { img: a.img || defaultChibi, aura: 'none', pro: false };
    const sc = a.uid ? skinCache.get(a.uid) : null;
    const sameSelf = a.uid && a.uid !== 'guest' && a.uid === ME.uid && ME.img;
    const img = (sc && sc.img) || (sameSelf ? ME.img : null) || a.fallbackImg || defaultChibi;
    const aura = (sc && sc.aura && sc.aura !== 'none') ? sc.aura : (a.aura || 'none');
    return { img: img, aura: aura, pro: !!a.isPro };
  }
  function drawPixelPerson(g, a, t, cfg, al, isMe) { // vẽ nhân vật bằng HanSkinRenderer (Pony Town); trả false nếu phải dùng ảnh tĩnh
    const R = window.HanSkinRenderer; // bộ vẽ chibi pixel 64x64 do Xưởng Skin cung cấp
    if (!cfg || !R || typeof R.draw !== 'function' || badConfigs.has(cfg)) return false; // thiếu config/bộ vẽ -> fallback ảnh tĩnh
    const sk = a.sitK || 0; // mức ngồi 0..1
    const isMov = a.isPeer ? !!a.renderMoving : !!a.moving; // đang di chuyển?
    const pose = sk > 0.5 ? 'sit' : (isMov && sk < 0.2 ? 'walk' : 'idle'); // ngồi ghế -> sit, đi -> walk, đứng yên -> idle
    const k = SPRITE_H / 64; // quy đổi từ 64px của bộ vẽ sang chiều cao nhân vật trong thế giới
    const asPro = isMe ? isPro() : !!a.isPro; // có quầng Pro không
    g.save(); // lưu trạng thái canvas
    if (al < 0.995) g.globalAlpha = al; // mờ dần khi xuất hiện/biến mất
    if (asPro) drawProHalo(g, a.x, a.y, t, sk); // giữ quầng sáng Pro như cũ
    softShadow(g, a.x, a.y + 1, 15 * (1 - 0.2 * sk), 5.5 * (1 - 0.2 * sk), 0.36); // bóng mềm dưới chân
    g.translate(a.x, a.y + 2.5 * sk); // gốc tại chân (hạ thấp nhẹ khi ngồi)
    g.scale(k, k); // thu về cỡ nhân vật
    g.imageSmoothingEnabled = false; // giữ pixel vuông, không nhòe
    let ok = true; // vẽ thành công?
    try { // dữ liệu lạ của người khác không được làm chết vòng lặp
      R.draw(g, 0, -16, cfg, { // y = -16 vì chân nằm ở +16 so với tâm 64x64
        frame: Math.floor((t + (a.ph || 0)) * 60), // khung hoạt ảnh (lệch pha mỗi người)
        pose: pose, // sit / walk / idle
        direction: a.dir === -1 ? 'left' : 'right', // hướng mặt
        showTitle: true // hiện danh hiệu Luxury
      }); // hết gọi bộ vẽ
    } catch (_) { ok = false; badConfigs.add(cfg); } // lỗi thì nhớ config hỏng và dùng ảnh tĩnh từ frame sau
    g.restore(); // khôi phục canvas
    return ok; // báo kết quả
  } // hết drawPixelPerson
  function drawPerson(g, a, t, isMe) {
    const al = a.alpha == null ? 1 : a.alpha;
    if (al < 0.02) return;
    const pxCfg = resolveSkinConfig(a, isMe); // skin_config Pixel động (nếu có)
    if (pxCfg && drawPixelPerson(g, a, t, pxCfg, al, isMe)) return; // vẽ xong bằng Pixel; không có/lỗi -> chạy tiếp phần ảnh tĩnh bên dưới
    const skInfo = resolveCharSkin(a, isMe), sk = a.sitK || 0;
    const isMov = a.isPeer ? !!a.renderMoving : !!a.moving;
    const w9 = (a.walkT || 0) * 10, walking = isMov && sk < 0.2;
    const lift = walking ? Math.abs(Math.sin(w9)) : 0, bounce = lift * 4.5;
    const tilt = walking ? Math.sin(w9) * 0.07 : 0, br = Math.sin(t * 2.3 + (a.ph || 0));
    const sy = walking ? (1 - lift * 0.04 + 0.04) : ((1 - 0.09 * sk) + 0.024 * br);
    const sx = walking ? (1 + lift * 0.03 - 0.02) : ((1 + 0.025 * sk) - 0.012 * br);
    g.save();
    if (al < 0.995) g.globalAlpha = al;
    if (skInfo.pro) drawProHalo(g, a.x, a.y, t, sk);
    softShadow(g, a.x, a.y + 1, 15 * (1 - 0.25 * lift - 0.2 * sk), 5.5 * (1 - 0.25 * lift - 0.2 * sk), 0.36 - 0.1 * lift);
    g.translate(a.x, a.y - bounce + 2.5 * sk);
    g.rotate(tilt);
    g.scale(a.dir === -1 ? -sx : sx, sy);
    if (skInfo.aura && skInfo.aura !== 'none') {
      if (S.lite || S.isTouch) {
        // Trên điện thoại & máy yếu: dùng quầng sáng vẽ sẵn thay cho shadowBlur (nhanh hơn ~8 lần, không tụt FPS)
        const rgb = skInfo.aura === 'gold' ? '255,207,64' : (skInfo.aura === 'sakura' ? '255,159,192' : '125,220,255');
        g.drawImage(auraBackTex(rgb), -SPRITE_H * 0.72, -SPRITE_H * 0.98, SPRITE_H * 1.44, SPRITE_H * 1.05);
      } else {
        const gl = auraGlow(skInfo.aura, t);
        if (gl) { g.shadowColor = gl; g.shadowBlur = 9; }
      }
    }
    g.drawImage(skInfo.img, -SPRITE_H / 2, -SPRITE_H, SPRITE_H, SPRITE_H);
    g.restore();
  }
  function drawTree(g, p, t) {
    blit(g, sTrunk(p.tree), p.x, p.y);
    const behind = ME.y < p.y - 2 && ME.y > p.y - 130 && Math.abs(ME.x - p.x) < 52;
    p.al = (p.al == null ? 1 : p.al) + ((behind ? 0.5 : 1) - (p.al == null ? 1 : p.al)) * 0.12;
    const s = sCanopy(p.tree);
    if (S.lite && Math.abs(p.al - 1) < 0.02) {
      g.drawImage(s.c, p.x - s.ax, p.y - s.ay, s.w, s.h);
      return;
    }
    const sway = S.lite ? 0 : Math.sin(t * 0.9 + p.ph) * 1.6;
    g.save();
    if (p.al < 0.99) g.globalAlpha = p.al;
    if (sway) { g.translate(p.x, p.y - 18); g.transform(1, 0, sway * 0.006, 1, 0, 0); g.drawImage(s.c, -s.ax + sway, -s.ay + 18, s.w, s.h); }
    else g.drawImage(s.c, p.x - s.ax, p.y - s.ay, s.w, s.h);
    g.restore();
  }
  function wrapLines(g, text, maxW) {
    const words = String(text || '').split(' '), out = []; let cur = '';
    words.forEach(function (w) {
      let piece = w;
      while (g.measureText(piece).width > maxW && piece.length > 4) { // cắt từ quá dài không khoảng trắng
        let cut = piece.length - 1;
        while (cut > 2 && g.measureText(piece.slice(0, cut)).width > maxW) cut--;
        if (cur) { out.push(cur); cur = ''; }
        out.push(piece.slice(0, cut));
        piece = piece.slice(cut);
      }
      const tst = cur ? cur + ' ' + piece : piece;
      if (g.measureText(tst).width > maxW && cur) { out.push(cur); cur = piece; } else cur = tst;
    });
    if (cur) out.push(cur);
    return out.slice(0, 4);
  }
  function drawBubble(g, bub, sx, sy, nowMs, baseAl) { // trả về chiều cao đã chiếm để đặt biểu cảm bên trên nếu có
    const age = nowMs - bub.born, rem = bub.until - nowMs;
    const fade = Math.min(1, age / 240, Math.max(0, rem / 480)) * baseAl;
    if (fade <= 0.02) return 0;
    g.save();
    g.globalAlpha = fade;
    g.font = '500 11.5px system-ui,sans-serif';
    if (!bub.lines) bub.lines = wrapLines(g, bub.text, 174);
    let tw = 0; for (let i = 0; i < bub.lines.length; i++) tw = Math.max(tw, g.measureText(bub.lines[i]).width);
    const bw = tw + 18, bh = bub.lines.length * 15 + 10, liftY = (1 - Math.min(1, age / 240)) * 4;
    const bx = sx - bw / 2, by = sy - bh - 7 + liftY;
    g.fillStyle = 'rgba(40,28,18,.15)'; rr(g, bx + 1, by + 2, bw, bh, 11); g.fill();
    g.fillStyle = 'rgba(255,250,240,.96)'; g.strokeStyle = 'rgba(120,88,58,.25)'; g.lineWidth = 1;
    rr(g, bx, by, bw, bh, 11); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(sx - 5, by + bh); g.lineTo(sx + 5, by + bh); g.lineTo(sx, by + bh + 5); g.closePath();
    g.fillStyle = 'rgba(255,250,240,.96)'; g.fill();
    g.fillStyle = '#433022'; g.textAlign = 'center'; g.textBaseline = 'top';
    for (let i = 0; i < bub.lines.length; i++) g.fillText(bub.lines[i], sx, by + 5 + i * 15);
    g.restore();
    return bh + 10;
  }
  function drawEmote(g, em, sx, sy, nowMs, baseAl) { // biểu cảm nổi trên đầu với hiệu ứng nảy êm
    const age = (nowMs - em.born) / 1000, rem = (em.until - nowMs) / 1000;
    if (rem <= 0) return;
    const fade = Math.min(1, age / 0.16, rem / 0.42) * baseAl;
    if (fade <= 0.02) return;
    let sc = 1;
    if (age < 0.16) sc = 0.35 + (age / 0.16) * 0.85;
    else if (age < 0.30) sc = 1.20 - ((age - 0.16) / 0.14) * 0.20;
    const bob = Math.sin(age * 5.2) * 2.4 - Math.min(6, age * 2.2);
    const cy = sy - 19 + bob;
    g.save();
    g.globalAlpha = fade;
    g.translate(sx, cy);
    g.scale(sc, sc);
    g.fillStyle = 'rgba(40,28,18,.15)'; g.beginPath(); g.arc(0, 1.5, 16.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,250,238,.94)'; g.strokeStyle = 'rgba(130,96,64,.26)'; g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.fill(); g.stroke();
    g.font = '17px system-ui,"Apple Color Emoji","Segoe UI Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(em.i, 0, 1);
    g.restore();
  }
  function strokedText(g, txt, x, y, fill) {
    g.strokeStyle = 'rgba(32,22,14,.78)'; g.lineWidth = 2.8; g.lineJoin = 'round';
    g.strokeText(txt, x, y);
    g.fillStyle = fill; g.fillText(txt, x, y);
  }
  function drawCharOverlay(g, ch, t, nowMs, isMe, dxTag) {
    const al = ch.alpha == null ? 1 : ch.alpha;
    if (al < 0.02) return;
    const sk = ch.sitK || 0;
    const sx = (ch.x - S.cx) * S.z + (dxTag || 0);
    const sy = (ch.y - SPRITE_H * (1 - 0.08 * sk) - 6 - S.cy) * S.z;
    if (sx < -140 || sx > S.cw + 140 || sy < -100 || sy > S.ch + 100) return;
    const rk = rankOf(ch.level, t);
    const studying = isMe ? isStudyingNow() : !!ch.studying;
    const nameTxt = (studying ? '📖 ' : '') + ch.name;
    const rankTxt = rk.title + ' · Lv.' + ch.level;
    g.save();
    g.globalAlpha = al * (ch.isNpc ? 0.92 : 1);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 12px system-ui,sans-serif';
    const nw = g.measureText(nameTxt).width + (ch.isNpc ? 32 : 0);
    g.font = '600 10px system-ui,sans-serif';
    const rw = g.measureText(rankTxt).width;
    const pw = Math.max(nw, rw) + 11, ph = 32, py = sy - ph;
    g.fillStyle = 'rgba(38,28,20,.25)'; rr(g, sx - pw / 2, py, pw, ph, 9); g.fill();
    g.font = '700 12px system-ui,sans-serif';
    if (ch.isNpc) {
      const badge = '[NPC]';
      const wName = g.measureText(nameTxt).width;
      g.font = '600 9.5px system-ui,sans-serif';
      const wBadge = g.measureText(badge).width;
      const total = wName + 5 + wBadge, left = sx - total / 2;
      g.font = '700 12px system-ui,sans-serif';
      strokedText(g, nameTxt, left + wName / 2, py + 10, '#fff8ec');
      g.font = '600 9.5px system-ui,sans-serif';
      strokedText(g, badge, left + wName + 5 + wBadge / 2, py + 10.5, '#e8d5b5');
    } else {
      strokedText(g, nameTxt, sx, py + 10, '#fffaf0');
    }
    g.font = '600 10px system-ui,sans-serif';
    strokedText(g, rankTxt, sx, py + 23.5, rk.color);
    g.restore();
    let topY = py - 2;
    if (ch.bubble) topY -= drawBubble(g, ch.bubble, sx, topY, nowMs, al);
    if (ch.emote) drawEmote(g, ch.emote, sx, topY, nowMs, al);
  }
  function syncSitPrompt(t) {
    if (!el.sitBtn) return;
    const st = S.nearSeat;
    if (!st || ME.seat) {
      if (!el.sitBtn.hidden) { el.sitBtn.hidden = true; S.sitLastX = -999; }
      return;
    }
    const sx = (st.px - S.cx) * S.z;
    let sy = (st.py - S.cy) * S.z + (S.lite ? 0 : Math.sin(t * 3.2) * 2);
    const meSx = (ME.x - S.cx) * S.z, meFootY = (ME.y - S.cy) * S.z, meTopY = (ME.y - SPRITE_H - 6 - S.cy) * S.z - 34;
    if (Math.abs(sx - meSx) < 76 && sy > meTopY - 14 && sy < meFootY + 6) sy = meTopY - 18;
    let label;
    if (st.game) label = S.isTouch ? '🎲 Chạm giải trí' : '[E] Giải trí';
    else if (st.desk) label = S.isTouch ? '📖 Chạm ngồi học' : '[E] Ngồi học';
    else label = S.isTouch ? '🪑 Chạm để ngồi' : '[E] Ngồi';
    if (S.sitLastTxt !== label) { S.sitLastTxt = label; el.sitBtn.textContent = label; }
    if (el.sitBtn.hidden) el.sitBtn.hidden = false;
    const lx = Math.round(clamp(sx, 58, S.cw - 58)), ly = Math.round(clamp(sy, 52, S.ch - 34));
    if (lx !== S.sitLastX) { S.sitLastX = lx; el.sitBtn.style.left = lx + 'px'; }
    if (ly !== S.sitLastY) { S.sitLastY = ly; el.sitBtn.style.top = ly + 'px'; }
  }
  function sortByDepth(a, b) {
    return (a.sortY != null ? a.sortY : a.y) - (b.sortY != null ? b.sortY : b.y);
  }
  function draw(t) {
    const g = S.g; if (!g || !S.ground) return;
    const Z = S.z * S.dpr, vw = S.cw / S.z, vh = S.ch / S.z;
    const ox = Math.round(-S.cx * Z), oy = Math.round(-S.cy * Z);
    if (vw > MW || vh > MH) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#7fae66'; g.fillRect(0, 0, S.cv.width, S.cv.height);
    }
    g.setTransform(Z, 0, 0, Z, ox, oy);
    const x0 = Math.max(0, S.cx - 2), y0 = Math.max(0, S.cy - 2), sw = Math.min(MW - x0, vw + 4), sh = Math.min(MH - y0, vh + 4);
    g.drawImage(S.ground, x0 * S.gs, y0 * S.gs, sw * S.gs, sh * S.gs, x0, y0, sw, sh);
    // cỏ cao lay nhẹ (chế độ Máy yếu vẽ thưa 1/3 để nhẹ CPU)
    g.lineCap = 'round'; g.lineWidth = 1.6; g.strokeStyle = 'rgba(96,146,72,.85)'; g.beginPath();
    const tuftStep = S.lite ? 3 : 1;
    for (let i = 0; i < WORLD.tufts.length; i += tuftStep) {
      const u = WORLD.tufts[i];
      if (u[0] < x0 - 10 || u[0] > x0 + sw + 10 || u[1] < y0 || u[1] > y0 + sh + 10) continue;
      const s = S.lite ? 0.6 : (Math.sin(t * 1.6 + u[2]) * 2.2 * u[3]), h = 9 * u[3];
      g.moveTo(u[0] - 3, u[1]); g.quadraticCurveTo(u[0] - 3, u[1] - h * 0.6, u[0] - 4 + s, u[1] - h);
      g.moveTo(u[0], u[1]); g.quadraticCurveTo(u[0], u[1] - h * 0.7, u[0] + s, u[1] - h * 1.25);
      g.moveTo(u[0] + 3, u[1]); g.quadraticCurveTo(u[0] + 3, u[1] - h * 0.6, u[0] + 4 + s, u[1] - h * 0.9);
    }
    g.stroke();
    // lá rơi
    for (let i = 0; i < S.leaves.length; i++) {
      const l = S.leaves[i], a = l.life > 7 ? (9 - l.life) / 2 : 1;
      g.globalAlpha = Math.max(0, a); g.save(); g.translate(l.x, l.y); g.rotate(Math.sin(l.life * 3 + l.ph) * 0.8); ell(g, 0, 0, 3.4, 1.8, l.c); g.restore();
    }
    g.globalAlpha = 1;
    // Y-sort: tái sử dụng mảng S.drawList, không tạo object wrapper mỗi frame (0 GC)
    const list = S.drawList; list.length = 0;
    for (let i = 0; i < WORLD.props.length; i++) {
      const p = WORLD.props[i];
      if (p.x > x0 - 180 && p.x < x0 + sw + 180 && p.y > y0 - 20 && p.y < y0 + sh + 160) list.push(p);
    }
    PLAYERS.forEach(function (p) {
      p.sortY = p.seat ? p.seat.sortY : p.y;
      if (p.x > x0 - 90 && p.x < x0 + sw + 90 && p.y > y0 - 30 && p.y < y0 + sh + 110) list.push(p);
    });
    for (let i = 0; i < NPCS.length; i++) {
      const n = NPCS[i];
      if (n.alpha > 0.02 && n.x > x0 - 90 && n.x < x0 + sw + 90 && n.y > y0 - 30 && n.y < y0 + sh + 110) {
        n.sortY = n.seat ? n.seat.sortY : n.y;
        list.push(n);
      }
    }
    ME.sortY = ME.seat ? ME.seat.sortY : ME.y;
    list.push(ME);
    list.sort(sortByDepth);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p === ME) drawPerson(g, ME, t, true);
      else if (p.isPeer || p.isNpc) drawPerson(g, p, t, false);
      else if (p.tree != null) drawTree(g, p, t);
      else if (p.dyn) p.dyn(g, p, t);
      else blit(g, p.s, p.x, p.y);
    }
    // hạt sáng ấm khi cộng EXP
    for (let i = 0; i < S.sparks.length; i++) {
      const p = S.sparks[i];
      g.fillStyle = 'rgba(255,235,165,' + Math.max(0, Math.min(1, p.life)).toFixed(3) + ')';
      g.beginPath(); g.arc(p.x, p.y, 2.1, 0, Math.PI * 2); g.fill();
    }
    // ánh đèn vàng dịu (dùng texture vẽ sẵn 1 lần thay vì createRadialGradient mỗi frame)
    const lt = warmLightTex();
    if (!S.lite) g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < WORLD.lights.length; i++) {
      const L = WORLD.lights[i];
      if (L.x < x0 - L.r || L.x > x0 + sw + L.r || L.y < y0 - L.r || L.y > y0 + sh + L.r) continue;
      g.globalAlpha = L.a * (S.lite ? 0.72 : (0.9 + 0.1 * Math.sin(t * 1.3 + L.f * 1.7)));
      g.drawImage(lt, L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    }
    g.globalAlpha = 1;
    if (!S.lite) g.globalCompositeOperation = 'source-over';
    // lớp màn hình: hạt nắng (tắt ở chế độ Máy yếu), nhãn tên + danh hiệu + bong bóng chat + biểu cảm
    g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    if (!S.lite) {
      for (let i = 0; i < S.motes.length; i++) {
        const m = S.motes[i];
        m.x += Math.sin(t * 0.3 + m.p) * 0.15; m.y -= m.s;
        if (m.y < -10) { m.y = S.ch + 10; m.x = Math.random() * S.cw; }
        const a = 0.25 + 0.25 * Math.sin(t * 1.5 + m.p);
        g.fillStyle = 'rgba(255,240,200,' + a.toFixed(3) + ')';
        g.beginPath(); g.arc(m.x, m.y, m.r, 0, Math.PI * 2); g.fill();
      }
    }
    const nowMs = Date.now();
    const chars = S.charList; chars.length = 0;
    for (let i = 0; i < NPCS.length; i++) if (NPCS[i].alpha > 0.02) chars.push(NPCS[i]);
    PLAYERS.forEach(function (p) { chars.push(p); });
    chars.push(ME);
    chars.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      let dxTag = 0;
      for (let j = 0; j < chars.length; j++) {
        const o = chars[j];
        if (o !== c && Math.abs(o.y - c.y) < 14 && Math.abs(o.x - c.x) < 80) dxTag += (c.x < o.x ? -9 : 9);
      }
      drawCharOverlay(g, c, t, nowMs, c === ME, dxTag);
    }
    syncSitPrompt(t);
  }
  function hasActiveMotion() {
    if (ME.moving || Math.abs(ME.vx) > 1 || Math.abs(ME.vy) > 1 || S.sparks.length) return true;
    if (ME.bubble || ME.emote || S.joy.on) return true;
    let act = false;
    PLAYERS.forEach(function (p) { if (p.renderMoving || p.bubble || p.emote) act = true; });
    return act;
  }
  function frame(now) {
    if (!S.on) return;
    S.raf = requestAnimationFrame(frame);
    if (document.hidden) { S.lastT = now / 1000; return; } // ẩn tab -> 0% CPU/GPU
    if (S.lite) {
      // Máy yếu: ~36 FPS khi di chuyển, hạ xuống ~20 FPS khi ngồi học tĩnh để máy mát & tiết kiệm pin
      const minGap = hasActiveMotion() ? 27 : 48;
      if (now - S.lastDrawMs < minGap) return;
    }
    S.lastDrawMs = now;
    const t = now / 1000, rawDt = t - S.lastT, dt = Math.min(0.05, Math.max(0, rawDt));
    S.lastT = t;
    // Tự nhận biết máy giật (<29 FPS liên tục) để tự chuyển sang chế độ Nhẹ nếu người dùng chưa khóa cứng
    if (!S.lite && !S.liteManual && rawDt > 0.001 && rawDt < 0.25) {
      S.fpsSlow = rawDt > 0.034 ? (S.fpsSlow + 1) : Math.max(0, S.fpsSlow - 0.5);
      if (S.fpsSlow > 45) {
        S.fpsSlow = 0;
        applyLiteMode(true, false, true);
        return;
      }
    }
    update(dt); draw(t);
  }

  /* ---------------------------- 15. ĐIỀU KHIỂN ---------------------------- */
  const MOVE = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  function listen(tg, ty, fn, o) { tg.addEventListener(ty, fn, o); S.handlers.push([tg, ty, fn, o]); }
  function setChatOpen(on, focusIn) {
    S.chatOpen = !!on;
    clearTimeout(S.chatIdleT);
    if (el.chatCol && el.chatForm) {
      el.chatCol.hidden = S.chatOpen;
      el.chatForm.hidden = !S.chatOpen;
    }
    if (S.chatOpen && focusIn && el.chatIn) {
      setTimeout(function () { try { el.chatIn.focus(); } catch (_) {} }, 20);
      armChatAutoCollapse();
    } else if (!S.chatOpen && el.chatIn) {
      try { el.chatIn.blur(); } catch (_) {}
    }
  }
  function armChatAutoCollapse() {
    clearTimeout(S.chatIdleT);
    S.chatIdleT = setTimeout(function () {
      if (S.chatOpen && el.chatIn && !el.chatIn.value.trim()) setChatOpen(false, false);
    }, 6500);
  }
  function setEmoteOpen(on) {
    S.emoteOpen = !!on;
    if (el.emoteBar) el.emoteBar.hidden = !S.emoteOpen;
  }
  function onKey(e) {
    if (!S.on) return;
    const k = String(e.key).toLowerCase();
    const tg = e.target;
    const inChat = tg === el.chatIn;
    const typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable);
    if (k === 'escape' && e.type === 'keydown') {
      if (inChat || S.chatOpen) { e.preventDefault(); if (el.chatIn) el.chatIn.value = ''; setChatOpen(false, false); return; }
      if (S.emoteOpen) { setEmoteOpen(false); return; }
      if (Caro.open) { closeCaroWindow(true); return; }
      if (Ai.open) { Ai.open = false; el.aiWin.hidden = true; return; }
      if (Pomo.open) { Pomo.open = false; el.pomoPop.hidden = true; return; }
      if (ME.seat) { standUp(0, 0); return; }
      close(); return;
    }
    if (k === 'enter' && e.type === 'keydown' && !typing) {
      e.preventDefault();
      hideHint();
      setChatOpen(true, true);
      return;
    }
    if (typing) return;
    if (k === 'e' && e.type === 'keydown' && !e.repeat) {
      e.preventDefault();
      if (ME.seat) {
        if (ME.seat.game && !Caro.open) openCaroWindow();
        else standUp(0, 0);
      } else if (S.nearSeat) sitOn(S.nearSeat);
      return;
    }
    if (MOVE.indexOf(k) === -1) return;
    e.preventDefault(); S.keys[k] = e.type === 'keydown'; hideHint();
  }
  function joyDown(e) {
    if (S.joy.on || e.target.closest('.ha-ui')) return;
    if (S.emoteOpen) setEmoteOpen(false);
    if (S.chatOpen && el.chatIn && !el.chatIn.value.trim()) setChatOpen(false, false);
    const r = el.root.getBoundingClientRect(); S.joy = { on: true, id: e.pointerId, bx: e.clientX - r.left, by: e.clientY - r.top, vx: 0, vy: 0 };
    el.joy.style.left = S.joy.bx + 'px'; el.joy.style.top = S.joy.by + 'px'; el.knob.style.transform = 'translate(-50%,-50%)'; el.joy.classList.add('on');
    try { el.root.setPointerCapture(e.pointerId); } catch (_) {} hideHint();
  }
  function joyMove(e) {
    if (!S.joy.on || e.pointerId !== S.joy.id) return;
    const r = el.root.getBoundingClientRect(); let dx = e.clientX - r.left - S.joy.bx, dy = e.clientY - r.top - S.joy.by; const d = Math.hypot(dx, dy), R = 46;
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    const m = d > 6 ? Math.min(1, d / R) : 0, l = Math.max(1, Math.hypot(dx, dy));
    S.joy.vx = dx / l * m; S.joy.vy = dy / l * m;
    el.knob.style.transform = 'translate(calc(-50% + ' + dx + 'px),calc(-50% + ' + dy + 'px))';
  }
  function joyUp(e) { if (e.pointerId !== S.joy.id) return; S.joy.on = false; S.joy.vx = S.joy.vy = 0; el.joy.classList.remove('on'); }
  function hideHint() { if (el.hint && !el.hint.classList.contains('off')) el.hint.classList.add('off'); }

  /* ---------------------------- 16. GIAO DIỆN COZY TỐI GIẢN ---------------------------- */
  const CSS = [
    '.ha-root{position:fixed;top:0;right:0;bottom:0;left:84px;z-index:9300;background:#7fae66;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;font-family:inherit}',
    '.ha-root[hidden],.ha-root [hidden]{display:none!important}',
    '@media (max-width:860px){.ha-root{left:0;bottom:64px}}', /* chừa thanh #shellNav: desktop bên trái 84px, mobile bên dưới 64px */
    '.ha-root canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.ha-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 50% 50%,rgba(255,214,150,.03) 36%,rgba(70,45,25,.26) 100%)}',
    '.ha-top{position:absolute;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;pointer-events:none}',
    '.ha-pill{pointer-events:auto;display:flex;flex-direction:column;gap:1px;padding:8px 14px;border-radius:16px;background:rgba(48,36,26,.38);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#fff8ec;box-shadow:0 4px 14px rgba(40,25,10,.15)}',
    '.ha-pill b{font-size:.78rem;font-weight:700;opacity:.85;letter-spacing:.02em}',
    '.ha-pill span{font-size:.92rem;font-weight:700;white-space:nowrap}',
    '.ha-pill span.pulse{animation:haP .6s ease}@keyframes haP{0%{opacity:0;transform:translateY(3px)}100%{opacity:1;transform:none}}',
    '.ha-right{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:7px;pointer-events:auto}',
    '.ha-chip{padding:8px 12px;border-radius:14px;background:rgba(48,36,26,.38);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#ffe7b0;font-size:.79rem;font-weight:700;white-space:nowrap}',
    '.ha-chip.onl{color:#eef8e8}',
    '.ha-pgrp{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:14px;background:rgba(48,36,26,.42);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid rgba(255,244,220,.2)}',
    '.ha-popt{appearance:none;border:0;padding:5px 10px;border-radius:11px;background:transparent;color:rgba(255,248,236,.78);font:inherit;font-size:.76rem;font-weight:700;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s}',
    '.ha-popt:hover{color:#fff9ef}',
    '.ha-popt.on{background:rgba(255,248,236,.92);color:#523824;box-shadow:0 2px 6px rgba(35,20,8,.16)}',
    '.ha-popt.low.on{background:rgba(225,243,208,.94);color:#2c5426}',
    '.ha-btn{appearance:none;border:0;padding:8px 14px;border-radius:14px;background:rgba(255,248,236,.86);color:#5a3e2b;font:inherit;font-size:.81rem;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(40,25,10,.15);white-space:nowrap}',
    '.ha-btn:focus-visible,.ha-popt:focus-visible,.ha-sbtn:focus-visible,.ha-sit:focus-visible,.ha-copen:focus-visible{outline:2px solid #e6b56a;outline-offset:2px}',
    // Chế độ Máy yếu (.ha-lite): tắt toàn bộ backdrop-filter blur để giảm mạnh tải GPU/RAM trên điện thoại yếu mà vẫn giữ màu ấm
    '.ha-lite .ha-pill,.ha-lite .ha-chip,.ha-lite .ha-pgrp,.ha-lite .ha-copen,.ha-lite .ha-cemo-btn,.ha-lite .ha-study{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(52,38,26,.74)}',
    '.ha-lite .ha-sit,.ha-lite .ha-emos,.ha-lite .ha-toast{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(52,38,26,.88)}',
    '.ha-lite .ha-inv,.ha-lite .ha-cform,.ha-lite .ha-pomo,.ha-lite .ha-ai,.ha-lite .ha-caro{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(253,247,236,.98)}',
    '.ha-hint{position:absolute;left:50%;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 46px);transform:translateX(-50%);padding:7px 15px;border-radius:999px;background:rgba(48,36,26,.36);color:#fff8ec;font-size:.79rem;pointer-events:none;transition:opacity .8s ease;white-space:nowrap}',
    '.ha-hint.off{opacity:0}',
    '.ha-joy{position:absolute;width:104px;height:104px;margin:-52px 0 0 -52px;border-radius:50%;background:rgba(255,248,236,.16);border:1.5px solid rgba(255,248,236,.4);opacity:0;transition:opacity .15s;pointer-events:none}',
    '.ha-joy.on{opacity:1}',
    '.ha-knob{position:absolute;left:50%;top:50%;width:44px;height:44px;border-radius:50%;background:rgba(255,248,236,.75);box-shadow:0 3px 10px rgba(40,25,10,.2);transform:translate(-50%,-50%)}',
    // Gợi ý [E] Ngồi / [E] Giải trí
    '.ha-sit{position:absolute;z-index:4;transform:translate(-50%,-50%);appearance:none;border:1px solid rgba(255,244,220,.38);padding:6px 13px;border-radius:999px;background:rgba(52,38,26,.74);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#fff9ee;font:inherit;font-size:.78rem;font-weight:700;cursor:pointer;box-shadow:0 6px 16px rgba(32,20,10,.22);white-space:nowrap;transition:transform .14s ease}',
    '.ha-sit:active{transform:translate(-50%,-50%) scale(.95)}',
    '.ha-toast{position:absolute;top:max(60px,calc(env(safe-area-inset-top) + 52px));left:50%;transform:translate(-50%,-8px);z-index:8;padding:8px 16px;border-radius:999px;background:rgba(52,38,26,.85);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid rgba(255,235,190,.3);color:#fff7e6;font-size:.81rem;font-weight:600;opacity:0;pointer-events:none;transition:opacity .3s ease,transform .3s ease;white-space:nowrap;max-width:calc(100vw - 24px);overflow:hidden;text-overflow:ellipsis}',
    '.ha-toast.on{opacity:1;transform:translate(-50%,0)}',
    // Lời mời đấu Caro nổi gọn
    '.ha-inv{position:absolute;top:max(98px,calc(env(safe-area-inset-top) + 90px));left:50%;transform:translateX(-50%);z-index:8;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:16px;background:rgba(253,247,236,.94);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(130,96,64,.26);color:#4a3525;font-size:.8rem;font-weight:700;box-shadow:0 10px 24px rgba(35,22,10,.24);max-width:calc(100vw - 24px)}',
    '.ha-inv button{appearance:none;border:0;padding:5px 10px;border-radius:10px;background:#7c5a3c;color:#fff9ef;font:inherit;font-size:.76rem;font-weight:700;cursor:pointer}',
    '.ha-inv button.no{background:rgba(124,90,60,.14);color:#5c4028}',
    // Thanh Chat + Biểu cảm tối giản tự thu gọn ở đáy màn hình
    '.ha-cdock{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:5;display:flex;flex-direction:column;align-items:center;gap:7px}',
    '.ha-emos{display:flex;gap:5px;padding:5px 8px;border-radius:999px;background:rgba(52,38,26,.68);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,242,218,.24);box-shadow:0 8px 20px rgba(30,18,8,.22)}',
    '.ha-emo{appearance:none;border:0;width:33px;height:33px;border-radius:50%;background:rgba(255,249,238,.16);font-size:1.05rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:transform .14s,background .14s}',
    '.ha-emo:hover{background:rgba(255,249,238,.34);transform:translateY(-2px) scale(1.08)}',
    '.ha-ccol{display:flex;gap:6px;align-items:center}',
    '.ha-copen,.ha-cemo-btn{appearance:none;border:1px solid rgba(255,242,218,.24);height:36px;padding:0 13px;border-radius:999px;background:rgba(52,38,26,.46);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#fff8ec;font:inherit;font-size:.79rem;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(30,18,8,.16)}',
    '.ha-cemo-btn{padding:0 11px;font-size:.96rem}',
    '.ha-cform{display:flex;align-items:center;gap:6px;width:min(350px,calc(100vw - 24px));padding:4px 5px 4px 13px;border-radius:999px;background:rgba(253,248,238,.93);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(130,96,64,.25);box-shadow:0 8px 24px rgba(30,18,8,.24)}',
    '.ha-cform input{flex:1;min-width:0;border:0;background:transparent;color:#3f2c1e;font:inherit;font-size:.84rem;outline:none}',
    '.ha-cform button{appearance:none;border:0;width:30px;height:30px;border-radius:50%;background:#7c5a3c;color:#fff9ef;font-size:.82rem;cursor:pointer;flex:0 0 auto}',
    '.ha-cform button.em{background:rgba(124,90,60,.13);color:#4f3725;font-size:.95rem}',
    // Thanh công cụ góc phải dưới (Thư viện / Bàn Caro Căn tin)
    '.ha-study{position:absolute;right:14px;bottom:max(14px,env(safe-area-inset-bottom));z-index:5;display:flex;gap:8px;padding:6px;border-radius:18px;background:rgba(54,39,27,.46);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,242,218,.22);box-shadow:0 8px 24px rgba(35,22,12,.22)}',
    '.ha-sbtn{appearance:none;border:0;padding:8px 13px;border-radius:13px;background:rgba(255,249,238,.9);color:#4f3725;font:inherit;font-size:.81rem;font-weight:700;cursor:pointer;font-variant-numeric:tabular-nums;transition:background .15s}',
    '.ha-sbtn.alt{background:rgba(244,226,196,.92);color:#5a3b22}',
    '.ha-sbtn:hover{background:#fffdf8}',
    // Pomodoro & Hân AI
    '.ha-pomo{position:absolute;right:14px;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 56px);z-index:6;width:min(242px,calc(100vw - 28px));padding:13px 14px;border-radius:20px;background:rgba(252,246,235,.93);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(130,96,64,.22);color:#4a3525;box-shadow:0 12px 30px rgba(40,25,12,.24)}',
    '.ha-pomo-top{display:flex;justify-content:space-between;align-items:center;font-size:.75rem;color:#7d624c;font-weight:600}',
    '.ha-pomo-time{margin:4px 0 8px;font-size:1.75rem;font-weight:800;letter-spacing:.03em;color:#3f2c1e;font-variant-numeric:tabular-nums;text-align:center}',
    '.ha-pomo-row{display:flex;gap:6px}',
    '.ha-pbtn{appearance:none;flex:1;border:0;padding:8px 10px;border-radius:12px;background:#7c5a3c;color:#fff9ef;font:inherit;font-size:.79rem;font-weight:700;cursor:pointer}',
    '.ha-pbtn.sub{flex:0 0 auto;background:rgba(124,90,60,.14);color:#5c4028;padding:8px 11px}',
    '.ha-pmode{appearance:none;width:100%;margin-top:7px;border:1px dashed rgba(124,90,60,.3);padding:6px 8px;border-radius:10px;background:transparent;color:#6e523b;font:inherit;font-size:.73rem;font-weight:600;cursor:pointer}',
    '.ha-ai{position:absolute;right:14px;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 56px);z-index:6;width:min(316px,calc(100vw - 28px));height:min(360px,56vh);display:flex;flex-direction:column;border-radius:20px;background:rgba(253,248,239,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(130,96,64,.24);color:#463222;box-shadow:0 14px 34px rgba(38,24,12,.26);overflow:hidden;user-select:text;-webkit-user-select:text}',
    '.ha-ai-hd{display:flex;align-items:center;justify-content:space-between;padding:10px 13px;background:rgba(236,222,199,.65);border-bottom:1px solid rgba(130,96,64,.15);font-size:.82rem;font-weight:700}',
    '.ha-ai-x{appearance:none;border:0;width:26px;height:26px;border-radius:50%;background:rgba(120,88,58,.14);color:#5a3e2b;font-size:.95rem;line-height:1;cursor:pointer}',
    '.ha-ai-list{flex:1;overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px;font-size:.81rem;line-height:1.45}',
    '.ha-aim{max-width:86%;padding:8px 11px;border-radius:14px;word-break:break-word;white-space:pre-wrap}',
    '.ha-aim.han{align-self:flex-start;background:rgba(235,222,201,.7);color:#433022;border-bottom-left-radius:4px}',
    '.ha-aim.me{align-self:flex-end;background:#7c5a3c;color:#fff9f0;border-bottom-right-radius:4px}',
    '.ha-ai-fm{display:flex;gap:6px;padding:8px 10px;border-top:1px solid rgba(130,96,64,.14);background:rgba(248,240,226,.7)}',
    '.ha-ai-fm input{flex:1;min-width:0;border:1px solid rgba(130,96,64,.25);border-radius:12px;padding:7px 11px;background:#fffdf9;color:#3f2c1e;font:inherit;font-size:.81rem;outline:none}',
    '.ha-ai-fm input:focus{border-color:#9b7048}',
    '.ha-ai-fm button{appearance:none;border:0;padding:0 13px;border-radius:12px;background:#7c5a3c;color:#fff9ef;font:inherit;font-size:.8rem;font-weight:700;cursor:pointer}',
    // Cửa sổ nổi Cờ Caro Căn tin
    '.ha-caro{position:absolute;right:14px;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 56px);z-index:6;width:min(302px,calc(100vw - 24px));padding:11px 12px 12px;border-radius:20px;background:rgba(252,246,234,.95);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(130,96,64,.26);color:#463222;box-shadow:0 14px 34px rgba(38,24,12,.26)}',
    '.ha-caro-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:7px;font-size:.83rem;font-weight:800}',
    '.ha-ctabs{display:flex;gap:5px;margin-bottom:7px}',
    '.ha-ctab{appearance:none;flex:1;border:1px solid rgba(130,96,64,.22);padding:5px 8px;border-radius:10px;background:rgba(235,222,201,.45);color:#5c422c;font:inherit;font-size:.74rem;font-weight:700;cursor:pointer}',
    '.ha-ctab.on{background:#7c5a3c;color:#fff9ef;border-color:#7c5a3c}',
    '.ha-cst{margin-bottom:7px;font-size:.76rem;font-weight:700;color:#6b4e37;text-align:center}',
    '.ha-cpeers{display:grid;gap:5px;margin-bottom:7px;max-height:92px;overflow-y:auto}',
    '.ha-cpeer{display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border-radius:10px;background:rgba(235,222,201,.55);font-size:.75rem;font-weight:600}',
    '.ha-cpeer button{appearance:none;border:0;padding:4px 9px;border-radius:8px;background:#7c5a3c;color:#fff9ef;font:inherit;font-size:.72rem;font-weight:700;cursor:pointer}',
    '.ha-cempty{padding:6px 8px;border-radius:10px;background:rgba(235,222,201,.45);font-size:.73rem;color:#6e523b;line-height:1.4;text-align:center}',
    '.ha-cgrid{display:grid;grid-template-columns:repeat(11,1fr);gap:2px;padding:5px;border-radius:12px;background:#c99b68;box-shadow:inset 0 2px 5px rgba(70,40,15,.22)}',
    '.ha-ccell{appearance:none;border:0;aspect-ratio:1/1;padding:0;border-radius:4px;background:#fbf3e2;font:inherit;font-size:.82rem;font-weight:900;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#5c3b22}',
    '.ha-ccell[data-v="O"]{color:#2e7462}',
    '.ha-ccell.last{box-shadow:inset 0 0 0 1.6px #d48b3b}',
    '.ha-ccell.win{background:#ffe39a}',
    '.ha-cfoot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:.71rem;color:#7d624c}',
    '.ha-cfoot button{appearance:none;border:0;padding:5px 11px;border-radius:10px;background:rgba(124,90,60,.16);color:#4f3725;font:inherit;font-size:.74rem;font-weight:700;cursor:pointer}',
    '@media(max-width:640px){.ha-study{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 48px)}.ha-pomo,.ha-ai,.ha-caro{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 100px)}}',
    '@media(max-width:480px){.ha-pill{padding:6px 11px}.ha-pill b{font-size:.68rem}.ha-pill span{font-size:.8rem}.ha-btn,.ha-chip{padding:6px 9px;font-size:.72rem}.ha-popt{padding:4px 7px;font-size:.7rem}}',
  ];

  function buildUi() {
    if (el.root) return;
    const st = document.createElement('style'); st.id = 'hanAcademyStyle'; st.textContent = CSS.join('\n'); document.head.appendChild(st);
    const root = document.createElement('div'); root.className = 'ha-root'; root.id = 'hanAcademy'; root.hidden = true;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Hân Academy');
    S.isTouch = matchMedia('(pointer:coarse)').matches;
    const emoBtns = EMOTES.map(function (em, idx) {
      return '<button type="button" class="ha-emo" data-emo="' + idx + '" title="' + em.n + '" aria-label="' + em.n + '">' + em.i + '</button>';
    }).join('');
    root.innerHTML =
      '<canvas aria-label="Bản đồ Hân Academy"></canvas>' +
      '<div class="ha-vig" aria-hidden="true"></div>' +
      '<div class="ha-top">' +
        '<div class="ha-pill ha-ui"><b>Hân Academy</b><span id="haZone"></span></div>' +
        '<div class="ha-right ha-ui">' +
          '<span class="ha-chip onl" id="haOnline">🟢 1 đang học</span>' +
          '<span class="ha-chip" id="haMiniPomo" hidden></span>' +
          '<span class="ha-chip" id="haLv">Tiểu học · Lv.1</span>' +
          '<div class="ha-pgrp" role="group" aria-label="Chế độ cấu hình máy">' +
            '<button type="button" class="ha-popt" id="haPerfHigh" title="Hiệu ứng đầy đủ, sắc nét 60 FPS">✨ Máy mạnh</button>' +
            '<button type="button" class="ha-popt low" id="haPerfLow" title="Tiết kiệm ~70% RAM đồ họa, chạy mát & mượt trên máy yếu">🍃 Máy yếu</button>' +
          '</div>' +
          '<button type="button" class="ha-btn" id="haExit">Rời trường</button>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="ha-sit ha-ui" id="haSitBtn" hidden>[E] Ngồi</button>' +
      '<div class="ha-toast" id="haToast" role="status" aria-live="polite"></div>' +
      '<div class="ha-inv ha-ui" id="haInvBox" hidden>' +
        '<span id="haInvText"></span>' +
        '<button type="button" id="haInvYes">Chơi luôn</button>' +
        '<button type="button" class="no" id="haInvNo">Để sau</button>' +
      '</div>' +
      '<div class="ha-cdock ha-ui" id="haChatDock">' +
        '<div class="ha-emos" id="haEmoteBar" hidden>' + emoBtns + '</div>' +
        '<div class="ha-ccol" id="haChatCol">' +
          '<button type="button" class="ha-copen" id="haChatOpen">' + (S.isTouch ? '💬 Nhắn tin' : '💬 Nhắn tin · Enter') + '</button>' +
          '<button type="button" class="ha-cemo-btn" id="haEmoToggle" aria-label="Biểu cảm">😊</button>' +
        '</div>' +
        '<form class="ha-cform" id="haChatForm" autocomplete="off" hidden>' +
          '<input id="haChatIn" maxlength="220" placeholder="Nhắn gì đó… (tối đa 100 ký tự)" aria-label="Chat bong bóng">' +
          '<button type="button" class="em" id="haEmoToggle2" aria-label="Biểu cảm">😊</button>' +
          '<button type="submit" aria-label="Gửi">➤</button>' +
        '</form>' +
      '</div>' +
      '<div class="ha-study ha-ui" id="haStudyBar" hidden>' +
        '<button type="button" class="ha-sbtn" id="haPomoBtn">🍅 Pomodoro</button>' +
        '<button type="button" class="ha-sbtn alt" id="haAiBtn">✨ Hỏi Hân AI</button>' +
      '</div>' +
      '<div class="ha-study ha-ui" id="haGameBar" hidden>' +
        '<button type="button" class="ha-sbtn" id="haCaroBtn">🎲 Bàn Cờ Caro</button>' +
      '</div>' +
      '<div class="ha-pomo ha-ui" id="haPomoPop" hidden>' +
        '<div class="ha-pomo-top"><span id="haPomoPhase">Phiên tập trung</span><button type="button" class="ha-ai-x" id="haPomoClose" aria-label="Đóng">×</button></div>' +
        '<div class="ha-pomo-time" id="haPomoTime">25:00</div>' +
        '<div class="ha-pomo-row">' +
          '<button type="button" class="ha-pbtn" id="haPomoToggle">▶ Bắt đầu</button>' +
          '<button type="button" class="ha-pbtn sub" id="haPomoReset" title="Đặt lại">↺</button>' +
        '</div>' +
        '<button type="button" class="ha-pmode" id="haPomoMode">🕒 Chuẩn (25p/5p)</button>' +
      '</div>' +
      '<div class="ha-ai ha-ui" id="haAiWin" hidden>' +
        '<div class="ha-ai-hd"><span>🌷 Hân AI · Góc học tập</span><button type="button" class="ha-ai-x" id="haAiClose" aria-label="Đóng">×</button></div>' +
        '<div class="ha-ai-list" id="haAiList"></div>' +
        '<form class="ha-ai-fm" id="haAiForm" autocomplete="off">' +
          '<input id="haAiIn" maxlength="320" placeholder="Hỏi Hân bài đang ôn…" aria-label="Nhập câu hỏi cho Hân AI">' +
          '<button type="submit">Gửi</button>' +
        '</form>' +
      '</div>' +
      '<div class="ha-caro ha-ui" id="haCaroWin" hidden>' +
        '<div class="ha-caro-hd"><span>🎲 Cờ Caro Căn tin</span><button type="button" class="ha-ai-x" id="haCaroClose" aria-label="Đóng">×</button></div>' +
        '<div class="ha-ctabs">' +
          '<button type="button" class="ha-ctab on" id="haCaroTabAi">🤖 Đấu với máy</button>' +
          '<button type="button" class="ha-ctab" id="haCaroTabPvp">👥 Đấu 2 người</button>' +
        '</div>' +
        '<div class="ha-cst" id="haCaroStatus">Lượt của cậu (✕)</div>' +
        '<div class="ha-cpeers" id="haCaroPeers" hidden></div>' +
        '<div class="ha-cgrid" id="haCaroGrid"></div>' +
        '<div class="ha-cfoot"><span>5 quân liên tiếp là thắng</span><button type="button" id="haCaroNew">🔄 Ván mới</button></div>' +
      '</div>' +
      '<div class="ha-hint" id="haHint">' + (S.isTouch ? 'Chạm kéo để đi · lại gần ghế/bàn để tương tác' : 'WASD để đi · E ngồi ghế/chơi Caro · Enter chat') + '</div>' +
      '<div class="ha-joy" id="haJoy"><div class="ha-knob" id="haKnob"></div></div>';
    document.body.appendChild(root);

    el.root = root; el.cv = root.querySelector('canvas');
    el.zone = $('haZone'); el.online = $('haOnline'); el.lv = $('haLv'); el.miniPomo = $('haMiniPomo');
    el.perfHigh = $('haPerfHigh'); el.perfLow = $('haPerfLow');
    el.hint = $('haHint'); el.joy = $('haJoy'); el.knob = $('haKnob');
    el.sitBtn = $('haSitBtn'); el.toast = $('haToast');
    el.invBox = $('haInvBox'); el.invText = $('haInvText');
    el.emoteBar = $('haEmoteBar'); el.chatCol = $('haChatCol'); el.chatForm = $('haChatForm'); el.chatIn = $('haChatIn');
    el.studyBar = $('haStudyBar'); el.gameBar = $('haGameBar'); el.pomoBtn = $('haPomoBtn'); el.aiBtn = $('haAiBtn');
    el.pomoPop = $('haPomoPop'); el.pomoPhase = $('haPomoPhase'); el.pomoTime = $('haPomoTime');
    el.pomoToggle = $('haPomoToggle'); el.pomoMode = $('haPomoMode');
    el.aiWin = $('haAiWin'); el.aiList = $('haAiList'); el.aiIn = $('haAiIn');
    el.caroWin = $('haCaroWin'); el.caroTabAi = $('haCaroTabAi'); el.caroTabPvp = $('haCaroTabPvp');
    el.caroStatus = $('haCaroStatus'); el.caroPeers = $('haCaroPeers'); el.caroGrid = $('haCaroGrid');

    for (let r = 0; r < CARO_N; r++) {
      for (let c = 0; c < CARO_N; c++) {
        const cell = document.createElement('button');
        cell.type = 'button'; cell.className = 'ha-ccell';
        (function (rrIdx, ccIdx) {
          cell.addEventListener('click', function () { onCaroCellClick(rrIdx, ccIdx); });
        })(r, c);
        el.caroGrid.appendChild(cell);
      }
    }

    $('haExit').addEventListener('click', close);
    el.perfHigh.addEventListener('click', function () { applyLiteMode(false, true, true); });
    el.perfLow.addEventListener('click', function () { applyLiteMode(true, true, true); });
    el.sitBtn.addEventListener('click', function (e) { e.stopPropagation(); if (S.nearSeat) sitOn(S.nearSeat); });
    $('haChatOpen').addEventListener('click', function () { setChatOpen(true, true); });
    $('haEmoToggle').addEventListener('click', function () { setEmoteOpen(!S.emoteOpen); });
    $('haEmoToggle2').addEventListener('click', function () { setEmoteOpen(!S.emoteOpen); });
    el.emoteBar.addEventListener('click', function (e) {
      const b = e.target.closest('[data-emo]');
      if (!b) return;
      sendEmote(Number(b.dataset.emo));
      setEmoteOpen(false);
    });
    el.chatIn.addEventListener('input', armChatAutoCollapse);
    el.chatIn.addEventListener('blur', armChatAutoCollapse);
    el.chatForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const val = el.chatIn.value;
      if (!val.trim()) { setChatOpen(false, false); return; }
      if (sendChatMessage(val)) { el.chatIn.value = ''; setChatOpen(false, false); }
    });

    el.pomoBtn.addEventListener('click', function () {
      Ai.open = false; el.aiWin.hidden = true;
      Pomo.open = !Pomo.open; el.pomoPop.hidden = !Pomo.open;
      renderPomoUi();
    });
    $('haPomoClose').addEventListener('click', function () { Pomo.open = false; el.pomoPop.hidden = true; });
    el.pomoToggle.addEventListener('click', pomoStartPause);
    $('haPomoReset').addEventListener('click', pomoReset);
    el.pomoMode.addEventListener('click', pomoSwitchMode);
    el.aiBtn.addEventListener('click', function () {
      Pomo.open = false; el.pomoPop.hidden = true;
      Ai.open = !Ai.open; el.aiWin.hidden = !Ai.open;
      if (Ai.open) {
        if (!el.aiList.children.length) appendAiMsg('han', 'Chào ' + ME.name + ' 🌷 Cậu đang ngồi ôn bài gì ở Thư viện đó? Chỗ nào vướng cứ hỏi Hân nha!');
        setTimeout(function () { try { el.aiIn.focus(); } catch (_) {} }, 40);
      }
    });
    $('haAiClose').addEventListener('click', function () { Ai.open = false; el.aiWin.hidden = true; });
    $('haAiForm').addEventListener('submit', function (e) { e.preventDefault(); sendAiQuestion(el.aiIn.value); });

    $('haCaroBtn').addEventListener('click', function () { if (Caro.open) closeCaroWindow(true); else openCaroWindow(); });
    $('haCaroClose').addEventListener('click', function () { closeCaroWindow(true); });
    el.caroTabAi.addEventListener('click', function () {
      if (Caro.mode === 'pvp' && Caro.peerKey) netSend('caro', { op: 'leave', gid: Caro.gid, from: ME.key, to: Caro.peerKey });
      Caro.mode = 'ai'; Caro.peerKey = ''; Caro.peerName = '';
      resetCaroBoard('X', 'X');
    });
    el.caroTabPvp.addEventListener('click', function () {
      clearTimeout(Caro.aiTimer);
      Caro.mode = 'pvp';
      if (!Caro.peerKey) resetCaroBoard('X', 'X');
      else renderCaroUi();
    });
    $('haCaroNew').addEventListener('click', function () {
      if (Caro.mode === 'ai') resetCaroBoard('X', 'X');
      else if (Caro.peerKey) {
        const nextStart = Caro.mySym === 'X' ? 'O' : 'X';
        resetCaroBoard(Caro.mySym, nextStart);
        netSend('caro', { op: 'rematch', gid: Caro.gid, from: ME.key, to: Caro.peerKey, start: nextStart });
      } else resetCaroBoard('X', 'X');
    });
    $('haInvYes').addEventListener('click', acceptCaroInvite);
    $('haInvNo').addEventListener('click', function () { Caro.pendingInv = null; el.invBox.hidden = true; });
    syncPerfUi();
  }
  /* ---------------------------- 17. VÀO / RA & API CÔNG KHAI ---------------------------- */
  function open(opts) {
    buildUi(); if (S.on) return;
    const pf = loadPerfPref();
    S.lite = pf.lite; S.liteManual = pf.manual; S.fpsSlow = 0; S.lastDrawMs = 0;
    syncPerfUi();
    if (!defaultChibi) defaultChibi = makeStudentChibi();
    buildWorld(); buildSeats();
    S.from = (opts && opts.from) || ''; S.on = true; S.keys = {}; S.leaves.length = 0; S.sparks.length = 0; S.joy.on = false;
    S.nearSeat = null; S.sitLastX = -999; S.sitLastY = -999; S.sitLastTxt = '';
    S.npcTalkT = 6 + Math.random() * 6; S.recentLines = [];
    ME.uid = myUid();
    ME.skinConfig = readMySkinConfig(); // skin_config Pixel động của mình (null = dùng ảnh tĩnh)
    ME.key = ME.uid + ':' + Math.random().toString(36).slice(2, 8);
    ME.seat = null; ME.sitK = 0; ME.bubble = null; ME.emote = null;
    ME.x = (opts && opts.x) || SPAWN.x; ME.y = (opts && opts.y) || SPAWN.y;
    ME.standX = ME.x; ME.standY = ME.y;
    ME.vx = ME.vy = 0; ME.dir = 1;
    ME.name = ME.nameOverride || ((opts && opts.name) ? String(opts.name).slice(0, 24) : myName());
    S.zone = '';
    resetNpcs();
    setChatOpen(false, false); setEmoteOpen(false); closeCaroWindow(false);
    if (el.invBox) el.invBox.hidden = true;
    S.motes.length = 0;
    if (!S.lite) {
      for (let i = 0; i < 18; i++) S.motes.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 0.8 + Math.random() * 1.8, s: 0.08 + Math.random() * 0.18, p: Math.random() * 6 });
    }
    syncStudyUi(); syncHud();
    el.root.hidden = false; document.documentElement.style.overflow = 'hidden'; el.hint.classList.remove('off');
    S.cv = el.cv; S.g = S.cv.getContext('2d', { alpha: false }) || S.cv.getContext('2d'); resizeNow();
    if (window.ResizeObserver) { S.ro = new ResizeObserver(resize); S.ro.observe(el.root); } else listen(window, 'resize', resize);
    listen(window, 'keydown', onKey); listen(window, 'keyup', onKey); listen(window, 'blur', function () { S.keys = {}; });
    listen(window, 'pagehide', netDisconnect);
    listen(el.root, 'pointerdown', joyDown); listen(el.root, 'pointermove', joyMove); listen(el.root, 'pointerup', joyUp); listen(el.root, 'pointercancel', joyUp);
    S.bgTimer = setInterval(tickPomo, 1000); // giữ Pomodoro chính xác ngay cả khi ẩn tab (0% vẽ Canvas)
    setTimeout(hideHint, 7500);
    loadSkin(); loadProgress();
    try {
      const savedMute = Number(localStorage.getItem(MUTE_CACHE_PREFIX + scope())) || 0;
      ME.mutedUntil = savedMute > Date.now() ? savedMute : 0;
    } catch (_) { ME.mutedUntil = 0; }
    ME.adminVerified = null;
    void loadWorldSettingsOnce();
    try { window.dispatchEvent(new CustomEvent('han:academy:will-open')); } catch (_) {}
    netConnect();
    S.lastT = performance.now() / 1000; S.raf = requestAnimationFrame(frame);
  }
  function close() {
    if (!S.on) return; S.on = false; cancelAnimationFrame(S.raf);
    if (S.bgTimer) { clearInterval(S.bgTimer); S.bgTimer = 0; }
    clearTimeout(S.resizeT);
    closeCaroWindow(true);
    netDisconnect();
    Pomo.running = false; Pomo.open = false; Ai.open = false;
    clearTimeout(S.chatIdleT);
    if (skinTimer) { clearTimeout(skinTimer); skinTimer = 0; }
    S.handlers.forEach(function (h) { h[0].removeEventListener(h[1], h[2], h[3]); }); S.handlers = [];
    if (S.ro) { S.ro.disconnect(); S.ro = null; }
    // Giải phóng triệt để toàn bộ Canvas nền, sprite cache & mảng tạm để trả lại RAM cho trình duyệt
    freeWorldGraphics();
    trimSkinCache(true);
    S.drawList.length = 0; S.charList.length = 0; S.visTrees.length = 0;
    S.leaves.length = 0; S.sparks.length = 0; S.motes.length = 0;
    if (S.cv) { S.cv.width = 0; S.cv.height = 0; }
    S.g = null;
    el.root.hidden = true; document.documentElement.style.overflow = '';
    try { window.dispatchEvent(new CustomEvent('han:academy:closed')); } catch (_) {}
  }
  function getOnlinePlayersSnapshot() {
    if (!S.on) return [];
    const list = [Object.assign(presencePayload(), { isSelf: true })];
    PLAYERS.forEach(function (p) {
      list.push({
        key: p.key, uid: p.uid, name: p.name, level: p.level,
        pro: !!p.isPro, studying: !!p.studying, aura: p.aura || 'none',
        x: Math.round(p.x), y: Math.round(p.y), seat: p.seat ? p.seat.id : ''
      });
    });
    return list;
  }
  function onShellNavClick(e) { // tự đóng map khi người dùng chuyển sang tab khác của App Shell
    if (!S.on) return; // map đang đóng thì bỏ qua
    const tab = e.target && e.target.closest ? e.target.closest('#shellNav .shell-tab') : null; // tìm tab vừa bấm
    if (!tab) return; // không phải tab trên thanh điều hướng
    if (tab.matches('[data-shell-view="map"]')) return; // bấm lại tab Map 2D thì giữ nguyên
    close(); // tab khác -> đóng map để không đè lên trang khác
  } // hết onShellNavClick
  function init() {
    window.HanAcademy = {
      open: open,
      close: close,
      isOpen: function () { return S.on; },
      isLite: function () { return !!S.lite; },
      setLite: function (v) { applyLiteMode(!!v, true, true); },
      updateNpcVisibility: updateNpcVisibility,
      setChatHandler: function (fn) { Ai.customFn = typeof fn === 'function' ? fn : null; },
      setPro: function (v) { ME.proOverride = v == null ? null : !!v; syncHud(); renderPomoUi(); netTrackProfile(); },
      setProgress: function (lv, xp) { applyProgressData({ level: lv, xp: xp }); },
      setName: function (nm) { ME.nameOverride = String(nm || '').replace(/[<>]/g, '').trim().slice(0, 24); if (ME.nameOverride) { ME.name = ME.nameOverride; netTrackProfile(); } },
      teleport: function (x, y) { if (ME.seat) standUp(0, 0); ME.x = x; ME.y = y; S.camInit = false; netPumpMove(Date.now()); },
      getOnlinePlayers: getOnlinePlayersSnapshot,
      sendAdminAction: dispatchAdminPacket,
      resetPlayerSkin: resetSkinInDb, // để trang quản trị gọi: HanAcademy.resetPlayerSkin(uid)
      applyWorldConfig: applyWorldConfig
    };
    window.addEventListener('han:skin:changed', onSkinChanged); // nghe Xưởng Skin đổi skin (đăng ký 1 lần cho cả vòng đời trang)
    window.addEventListener('click', onShellNavClick, true); // pha capture: bấm tab khác trên #shellNav thì tự đóng map
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
'use strict';
/* ===== MODULE 23 (V11): ĐỒ HỌA HD-2D & 2.5D TOÀN DIỆN (60 FPS) =====
   Nâng cấp đồng bộ TOÀN BỘ THẾ GIỚI khi chuyển chế độ đồ họa:
   1. TÒA NHÀ: Mái 2.5D nổi khối theo góc camera (Noel phủ tuyết/nhũ băng/đèn Noel/★2027★ · Hồn Việt ngói âm dương/đèn lồng · Hiện đại HD), không che mặt tiền, tự làm mờ mái bảo vệ Skin nhân vật 100%.
   2. XE CỘ: Bóng gầm 2.5D bám đường + chùm đèn pha hình nón chiếu sáng mặt đường ban đêm/mùa đông + đèn hậu đỏ dịu (hỗ trợ cả xe người chơi lái lẫn xe NPC nếu có).
   3. ĐỘNG VẬT & THÚ CƯNG: Bóng tiếp đất mềm dưới chân thú cưng & động vật, không bị cảm giác trôi trên nền đất.
   4. ĐƯỜNG ĐI & SÔNG NƯỚC: Chỉnh chu mép đường (viền vỉa hè sắc nét, tuyết đọng mép lề mùa Noel, vạch phản quang & quầng đèn đường hắt xuống mặt nhựa ban đêm), mặt nước lấp lánh ánh sáng.
   5. ĐỒ DÙNG TRONG NHÀ: Khi vào bất kỳ tòa nhà nào, tự thêm bóng tiếp đất cho bàn ghế/tủ kệ + quầng đèn trần vàng ấm áp (tắt sạch khi về Siêu 2D cho máy yếu).
   - 0 ctx.shadowBlur trong vòng lặp -> dùng sprite pre-render & Math.round giữ chắc 60 FPS. */
(() => {
  if (window.HAN_GFX) return;

  const TS = (typeof T === 'number') ? T : 32;
  const MODE_KEY = 'han_gfx_mode_v4';
  const SKIN_GUARD_KEY = 'han_gfx_skin_guard_v1';
  const ATMOS_KEY = 'han_gfx_atmos_v1';
  const rnd = Math.round;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const MODES = [
    { id: 'xmas_ny',    short: '🎄 Noel & 2027',  name: 'Noel & Đón Năm Mới 2027 (HD-2.5D)', desc: 'Mái tuyết, đèn Noel, xe có đèn pha, đường viền tuyết, thú cưng & phòng trong nhà đều lên HD.' },
    { id: 'hon_viet',   short: '🏮 Hồn Việt HD',  name: 'Hồn Việt HD-2D (Tết cổ truyền)',    desc: 'Mái ngói âm dương, tường vàng Hội An, đèn lồng đung đưa, hoàng hôn ấm & đèn đêm.' },
    { id: '25d_strong', short: '🌆 2.5D Mạnh HD', name: '2.5D Mạnh HD (Hiện đại toàn diện)', desc: 'Cao tầng nổi khối, bóng nắng xiên, đèn pha xe, mặt đường bóng đèn đêm & phòng ấm.' },
    { id: '25d_gta2',   short: '🏙️ 2.5D GTA 2',   name: '2.5D GTA 2 (Nổi khối vừa)',         desc: 'Nổi khối mái vừa phải + bóng gầm xe/thú cưng + đường nét chỉnh chu, nhẹ máy.' },
    { id: '2d',         short: '🗺️ 2D Nét',       name: '2D Nét (Tiêu chuẩn)',               desc: 'Góc nhìn 2D nguyên bản + bóng tiếp đất nhẹ & viền đường sắc nét.' },
    { id: 'super2d',    short: '⚡ Siêu 2D',      name: 'Siêu 2D (Siêu mượt)',               desc: 'Tắt bóng đổ, tuyết & đèn mờ, ưu tiên 60 FPS tuyệt đối cho điện thoại yếu.' }
  ];

  let curMode = localStorage.getItem(MODE_KEY) || 'xmas_ny';
  if (!MODES.some((m) => m.id === curMode)) curMode = 'xmas_ny';
  let skinGuard = localStorage.getItem(SKIN_GUARD_KEY) !== '0';
  let atmosOn = localStorage.getItem(ATMOS_KEY) !== '0';

  function applyCanvasCrispCss() {
    const cv = document.getElementById('cv');
    if (!cv) return;
    cv.style.imageRendering = (curMode === 'super2d' || curMode === '2d') ? 'pixelated' : 'auto';
  }

  /* --- 1. PRE-RENDER SPRITE ÁNH SÁNG (0 SHADOWBLUR -> 60 FPS) --- */
  function makeGlowSprite(size, c0, c1, c2) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    const gr = g.createRadialGradient(r, r, 2, r, r, r - 2);
    gr.addColorStop(0, c0);
    gr.addColorStop(0.45, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }

  const warmGlow = makeGlowSprite(96, 'rgba(255,232,163,0.62)', 'rgba(245,158,11,0.24)', 'rgba(245,158,11,0)');
  const goldNyGlow = makeGlowSprite(84, 'rgba(254,243,199,0.65)', 'rgba(234,179,8,0.24)', 'rgba(234,179,8,0)');
  const indoorLampGlow = makeGlowSprite(128, 'rgba(255,241,196,0.34)', 'rgba(251,191,36,0.12)', 'rgba(251,191,36,0)');
  const redGlow = makeGlowSprite(64, 'rgba(255,100,80,0.58)', 'rgba(220,38,38,0.20)', 'rgba(220,38,38,0)');
  const iceGlow = makeGlowSprite(64, 'rgba(186,230,253,0.52)', 'rgba(56,189,248,0.16)', 'rgba(56,189,248,0)');

  /* --- 2. HẠT TUYẾT RƠI 2 LỚP, HẠT SÁNG & MÂY TRÔI --- */
  const SNOW_COUNT = (typeof innerWidth === 'number' && innerWidth < 720) ? 32 : 55;
  const SNOWFLAKES = Array.from({ length: SNOW_COUNT }, (_, i) => ({
    x: (i * 173) % 1280, y: (i * 97) % 820,
    vy: 26 + (i % 5) * 11, vx: -10 - (i % 3) * 6,
    sz: (i % 4 === 0) ? 3 : ((i % 2 === 0) ? 2 : 1.5),
    ph: i * 0.91, al: (i % 4 === 0) ? 0.92 : 0.65
  }));

  const MOTES = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 197) % 1200, y: (i * 113) % 800,
    sp: 7 + (i % 5) * 3.5, ph: i * 1.23,
    sz: (i % 4 === 0) ? 3 : 2,
    col: (i % 3 === 0) ? '#fde68a' : ((i % 3 === 1) ? '#fbcfe8' : '#99f6e4')
  }));

  const CLOUDS = [
    { x: 110, y: 120, rx: 165, ry: 62, sp: 13 },
    { x: 560, y: 290, rx: 210, ry: 76, sp: 10 },
    { x: 960, y: 170, rx: 185, ry: 68, sp: 15 },
    { x: 320, y: 510, rx: 220, ry: 80, sp: 11 }
  ];

  function setMode(id) {
    if (!MODES.some((m) => m.id === id)) return;
    curMode = id;
    try { localStorage.setItem(MODE_KEY, id); } catch (e) {}
    window.HAN_GFX_LOW = (id === 'super2d');
    applyCanvasCrispCss();
    updateQuickBtn();
    renderPopover();
    if (typeof UI !== 'undefined' && UI.toast) {
      const m = MODES.find((x) => x.id === id);
      UI.toast('🎨 Đã chuyển đồ họa: ' + (m ? m.name : id));
    }
  }

  /* --- 3. PHÂN TẦNG KIẾN TRÚC TÒA NHÀ --- */
  // WHITELIST: chỉ những công trình trong danh sách này mới được đội mái 2.5D.
  // Muốn thêm công trình mới -> thêm đúng tên kind (chữ thường) vào đây.
  const ROOF_KINDS = new Set([
    'admin_hq', 'police_hq', 'hospital_hq', 'bank_hq', 'garage_hq', 'fire_hq', 'cinema_hq',
    'minimart_hq', 'billiards_hq', 'market_hq', 'hr_hq', 'apt_hq', 'fishing_hq', 'school_hq',
    'hotel_hq', 'pet_shop', 'vet_clinic_wing', 'post_office_bld', 'culture_center_bld',
    'realestate_court_bld', 'han_cinema_bld', 'supply_depot_bld', 'showroom', 'bld', 'myhouse', 'nvilla'
  ]);
  // Công trình được treo biển "★ 2027 ★": tòa cao tầng + tòa realestate_court_bld
  const NY_SIGN_KINDS = new Set(['hotel_hq', 'apt_hq', 'realestate_court_bld']);

  // Đồ trang trí (dây đèn, tuyết mái... của file 10) và object tự xin bỏ qua 2.5D
  function isDeco(ob) {
    return !!(ob.o && ob.o._skip25d) || String(ob.k || '').startsWith('xdeco_');
  }

  function getBuildingProfile(ob) {
    if (isDeco(ob) || (ob.o && ob.o._xmas)) return null;
    const k = String(ob.k || '').toLowerCase();
    if (!ROOF_KINDS.has(k)) return null;
    const K = (typeof KIND !== 'undefined' && KIND[ob.k]) ? KIND[ob.k] : null;
    const w = ob.w || (K && K.w) || 0;
    const h = ob.h || (K && K.h) || 0;
    if (w < 84 || h < 84) return null;

    let tier = 1.0, roof = '#3f4e63', parapet = '#64748b', wallSide = '#334155', heli = false, neon = '#fde047';
    let hvRoof = '#9c3d28', hvRoofHi = '#c85a3a', hvWall = '#d9b56c', hvTrim = '#4a2518', hasFlowers = false;
    let xmWall = '#8c3b32', xmTrim = '#1e293b', hasChimney = false;
    const hasNySign = NY_SIGN_KINDS.has(k);

    if (/skyview|chung|tower|hotel|khach/.test(k)) {
      tier = 1.75; roof = '#2d3a4b'; parapet = '#64748b'; wallSide = '#1e293b'; heli = true; neon = '#38bdf8';
      hvRoof = '#7c2d24'; hvRoofHi = '#a84434'; hvWall = '#c9a66b';
      xmWall = '#475569'; xmTrim = '#0f172a';
    } else if (/bank|ngan|corp|admin|hanh_chinh|court|realestate/.test(k)) {
      tier = 1.42; roof = '#1f3654'; parapet = '#4b6b94'; wallSide = '#1e293b'; neon = '#facc15';
      hvRoof = '#1e5c55'; hvRoofHi = '#2d8278'; hvWall = '#e3c47e';
      xmWall = '#64748b'; xmTrim = '#1e3a5f';
    } else if (/hosp|benh/.test(k)) {
      tier = 1.32; roof = '#115e59'; parapet = '#2dd4bf'; wallSide = '#134e4a'; heli = true; neon = '#5eead4';
      hvRoof = '#1d6b63'; hvRoofHi = '#2d9489'; hvWall = '#f0e2c0';
      xmWall = '#cbd5e1'; xmTrim = '#0f766e';
    } else if (/fire|114|police|csgt|school|truong|culture|van_hoa|cathedral|pagoda/.test(k)) {
      tier = 1.25; roof = '#7c2d2d'; parapet = '#b95454'; wallSide = '#451a1a'; neon = '#fbbf24';
      hvRoof = '#a33327'; hvRoofHi = '#cf4d38'; hvWall = '#e6c373'; hasFlowers = true;
      xmWall = '#993d33'; xmTrim = '#3b1d1a'; hasChimney = true;
    } else if (/post|buu|restaur|am_thuc|cafe|gym|salon|cinema|club|luxury/.test(k)) {
      tier = 1.05; roof = '#7c4a21'; parapet = '#b4763e'; wallSide = '#452811'; neon = '#fb923c';
      hvRoof = '#b5492b'; hvRoofHi = '#d9693f'; hvWall = '#edd082'; hasFlowers = true;
      xmWall = '#a14636'; xmTrim = '#451a03'; hasChimney = true;
    } else if (/recycle|tai_che|gara|vet|pet/.test(k)) {
      tier = 0.88; roof = '#14532d'; parapet = '#22c55e'; wallSide = '#052e16'; neon = '#4ade80';
      hvRoof = '#8c4227'; hvRoofHi = '#b55d3b'; hvWall = '#dec283'; hasFlowers = true;
      xmWall = '#5c4033'; xmTrim = '#1e293b'; hasChimney = true;
    }
    return { w, h, tier, roof, parapet, wallSide, heli, neon, hvRoof, hvRoofHi, hvWall, hvTrim, hasFlowers, xmWall, xmTrim, hasChimney, hasNySign };
  }

  function getGameHour() {
    if (window.HAN_CLOCK && typeof window.HAN_CLOCK.hour === 'number') return window.HAN_CLOCK.hour;
    if (typeof ENGINE !== 'undefined' && typeof ENGINE.hr === 'number') return ENGINE.hr;
    return 18.5;
  }

  function drawQuad(g, p1, p2, p3, p4, fill, stroke) {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(rnd(p1[0]), rnd(p1[1]));
    g.lineTo(rnd(p2[0]), rnd(p2[1]));
    g.lineTo(rnd(p3[0]), rnd(p3[1]));
    g.lineTo(rnd(p4[0]), rnd(p4[1]));
    g.closePath();
    g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  }

  /* --- 4. CHỈNH CHU ĐƯỜNG ĐI & SÔNG NƯỚC (VIỀN VỈA HÈ SẮC NÉT, TUYẾT MÉP LỀ, LẤP LÁNH NƯỚC) --- */
  function drawRoadAndWaterPolish(g, m, cx, cy, vw, vh, t, isXmas, isNight) {
    const grid = m.g || m.grid || m.tiles;
    if (!Array.isArray(grid) || !grid.length) return;
    const rows = grid.length;
    const cols = Array.isArray(grid[0]) ? grid[0].length : (typeof grid[0] === 'string' ? grid[0].length : 0);
    if (!cols) return;

    const c0 = Math.max(0, Math.floor(cx / TS) - 1);
    const c1 = Math.min(cols - 1, Math.ceil((cx + vw) / TS) + 1);
    const r0 = Math.max(0, Math.floor(cy / TS) - 1);
    const r1 = Math.min(rows - 1, Math.ceil((cy + vh) / TS) + 1);

    const tileAt = (r, c) => (r >= 0 && r < rows && c >= 0 && c < cols) ? grid[r][c] : '';
    const isRoad = (ch) => (ch === 'r' || ch === 'R' || ch === 'a' || ch === 'A');
    const isWater = (ch) => (ch === 'q' || ch === 'Q' || ch === 'w' || ch === 'W' || ch === '~'); // 'q' = nước theo genCity (file 02)

    g.save();
    for (let r = r0; r <= r1; r++) {
      const y = r * TS;
      for (let c = c0; c <= c1; c++) {
        const ch = tileAt(r, c);
        const x = c * TS;

        if (isRoad(ch)) {
          // Chỉnh chu mép vỉa hè (curb edge) ở nơi mặt đường tiếp giáp cỏ/vỉa hè
          const topRoad = isRoad(tileAt(r - 1, c));
          const botRoad = isRoad(tileAt(r + 1, c));
          const leftRoad = isRoad(tileAt(r, c - 1));
          const rightRoad = isRoad(tileAt(r, c + 1));

          if (!topRoad) {
            // Mép vỉa hè trên nổi 2.5D + tuyết đọng nhẹ nếu là mùa Noel
            g.fillStyle = isXmas ? 'rgba(241,245,249,0.78)' : 'rgba(226,232,240,0.42)';
            g.fillRect(x, y, TS, 3);
            g.fillStyle = 'rgba(15,23,42,0.38)';
            g.fillRect(x, y + 3, TS, 1.5);
          }
          if (!botRoad) {
            g.fillStyle = isXmas ? 'rgba(226,232,240,0.68)' : 'rgba(148,163,184,0.36)';
            g.fillRect(x, y + TS - 2.5, TS, 2.5);
          }
          if (!leftRoad) {
            g.fillStyle = isXmas ? 'rgba(241,245,249,0.65)' : 'rgba(203,213,225,0.32)';
            g.fillRect(x, y, 2.5, TS);
          }
          if (!rightRoad) {
            g.fillStyle = isXmas ? 'rgba(226,232,240,0.60)' : 'rgba(148,163,184,0.30)';
            g.fillRect(x + TS - 2.5, y, 2.5, TS);
          }

          // Độ bóng nhẹ mặt nhựa đường ban đêm (phản xạ ánh đèn phố)
          if (isNight && ((r + c) % 4 === 0)) {
            g.fillStyle = 'rgba(148,163,184,0.06)';
            g.fillRect(x + 4, y + 8, TS - 8, 4);
          }
        } else if (isWater(ch)) {
          // Sóng nước lấp lánh nhẹ trên sông / biển (60 FPS)
          if (((r * 7 + c * 13) % 5) === 0) {
            const wave = Math.sin(t * 2.4 + r * 0.9 + c * 0.7);
            if (wave > 0.25) {
              g.fillStyle = isNight ? 'rgba(186,230,253,0.22)' : 'rgba(255,255,255,0.32)';
              g.fillRect(rnd(x + 6 + wave * 5), rnd(y + 12), 10, 2);
            }
          }
        }
      }
    }
    g.restore();
  }

  /* --- 5. NÂNG CẤP XE CỘ (BÓNG GẦM 2.5D + ĐÈN PHA CHIẾU NÓN BAN ĐÊM + ĐÈN HẬU) --- */
  function collectVehicles() {
    const out = [];
    // Xe người chơi đang lái (hỗ trợ cả DRV lẫn HAN_DRIVE)
    const drv = window.HAN_DRIVE || window.DRV;
    if (drv && (drv.on || drv.inCar || drv.active) && typeof ENGINE !== 'undefined' && ENGINE.p) {
      const ang = (typeof drv.ang === 'number') ? drv.ang
        : ([Math.PI / 2, -Math.PI / 2, Math.PI, 0][ENGINE.p.dir || 0] || 0);
      out.push({ x: ENGINE.p.x, y: ENGINE.p.y, ang, isPlayer: true });
    }
    // Xe NPC lưu thông (nếu hệ thống giao thông lưu mảng cars / vehs / list)
    const tr = window.TRAFFIC || window.HAN_TRAFFIC;
    const arr = (tr && (tr.cars || tr.vehs || tr.list)) || (typeof ENGINE !== 'undefined' && ENGINE.m && (ENGINE.m.cars || ENGINE.m.vehs));
    if (Array.isArray(arr)) {
      for (const v of arr) {
        if (v && typeof v.x === 'number' && typeof v.y === 'number') {
          const ang = (typeof v.ang === 'number') ? v.ang
            : (typeof v.vx === 'number' || typeof v.vy === 'number') ? Math.atan2(v.vy || 0, v.vx || 1) : 0;
          out.push({ x: v.x, y: v.y, ang, isPlayer: false });
        }
      }
    }
    return out;
  }

  function drawVehicle25DFx(g, v, isNight, isXmas, strong) {
    const x = rnd(v.x), y = rnd(v.y);
    g.save();
    // 1. Bóng gầm 2.5D bám sát mặt nhựa đường (đậm hơn bóng người)
    g.fillStyle = 'rgba(10,15,30,0.34)';
    g.beginPath();
    g.ellipse(x + 2, y + 4, 22, 10, 0, 0, Math.PI * 2);
    g.fill();

    // 2. Nón đèn pha chiếu sáng mặt đường (vào ban đêm, chiều tối hoặc chế độ Noel 2027)
    if (isNight || isXmas || strong) {
      g.translate(x, y);
      g.rotate(v.ang || 0);
      g.globalCompositeOperation = 'lighter';
      const beamLen = strong ? 92 : 68;
      const beamA = isNight ? 0.30 : 0.14;
      const gr = g.createLinearGradient(12, 0, 12 + beamLen, 0);
      gr.addColorStop(0, 'rgba(254, 249, 195, ' + beamA + ')');
      gr.addColorStop(1, 'rgba(254, 249, 195, 0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(12, -7);
      g.lineTo(12 + beamLen, -24);
      g.lineTo(12 + beamLen, 24);
      g.lineTo(12, 7);
      g.closePath();
      g.fill();

      // Đèn hậu đỏ nhẹ phía sau xe
      if (isNight) {
        g.drawImage(redGlow, -24, -12, 24, 24);
      }
    }
    g.restore();
  }

  /* --- 6. NÂNG CẤP ĐỘNG VẬT / THÚ CƯNG (BÓNG CHÂN BÁM ĐẤT) --- */
  function collectPets() {
    const out = [];
    if (window.HAN_PETS) {
      const list = (typeof window.HAN_PETS.list === 'function') ? window.HAN_PETS.list()
        : (Array.isArray(window.HAN_PETS.active) ? window.HAN_PETS.active : []);
      if (Array.isArray(list)) {
        for (const p of list) {
          if (p && typeof p.x === 'number' && typeof p.y === 'number') out.push(p);
        }
      }
      if (window.HAN_PETS.follow && typeof window.HAN_PETS.follow.x === 'number') out.push(window.HAN_PETS.follow);
    }
    return out;
  }

  /* --- 7. VẼ MÁI 2.5D NOEL / HỒN VIỆT / HIỆN ĐẠI --- */
  function drawWreath(g, cx, cy) {
    const x = rnd(cx), y = rnd(cy);
    g.strokeStyle = '#15803d'; g.lineWidth = 3.2;
    g.beginPath(); g.arc(x, y, 5.2, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#4ade80'; g.lineWidth = 1;
    g.beginPath(); g.arc(x, y, 5.2, -1.2, 1.4); g.stroke();
    g.fillStyle = '#dc2626'; g.fillRect(x - 3, y - 7, 6, 3);
    g.fillStyle = '#fde047'; g.fillRect(x - 4, y + 1, 2, 2); g.fillRect(x + 2, y + 1, 2, 2);
  }

  function drawMiniXmasTree(g, tx, ty, t) {
    const x = rnd(tx), y = rnd(ty);
    g.fillStyle = '#5c3520'; g.fillRect(x - 2, y - 4, 4, 6);
    g.fillStyle = '#14532d';
    g.beginPath(); g.moveTo(x, y - 24); g.lineTo(x - 10, y - 4); g.lineTo(x + 10, y - 4); g.closePath(); g.fill();
    g.fillStyle = '#166534';
    g.beginPath(); g.moveTo(x, y - 26); g.lineTo(x - 8, y - 11); g.lineTo(x + 8, y - 11); g.closePath(); g.fill();
    g.fillStyle = '#f1f5f9';
    g.fillRect(x - 6, y - 12, 4, 1.5); g.fillRect(x + 2, y - 16, 4, 1.5); g.fillRect(x - 4, y - 20, 3, 1.5);
    const blink = ((t * 3 | 0) % 2) === 0;
    g.fillStyle = '#fde047'; g.fillRect(x - 2, y - 28, 4, 4);
    g.fillStyle = blink ? '#ef4444' : '#38bdf8'; g.fillRect(x - 4, y - 9, 2, 2);
    g.fillStyle = blink ? '#fde047' : '#ef4444'; g.fillRect(x + 3, y - 13, 2, 2);
    g.fillStyle = blink ? '#38bdf8' : '#fde047'; g.fillRect(x - 1, y - 17, 2, 2);
  }

  function drawXmasCrown(g, ob, prof, camCx, camCy, px, py, t, isNight) {
    const cw = prof.w * 0.90, ch = Math.max(20, prof.h * 0.25);
    const bx = ob.x, baseTopY = ob.y - prof.h + 18;
    const x1 = bx - cw / 2, x2 = bx + cw / 2, y1 = baseTopY, y2 = baseTopY + ch;
    const lift = 12 * Math.min(1.6, prof.tier), factor = 0.056 * Math.min(1.45, prof.tier);
    const ox = clamp((bx - camCx) * factor, -19, 19);
    const oy = -lift + clamp((baseTopY - camCy) * (factor * 0.42), -9, 5);
    const rx1 = x1 + ox, rx2 = x2 + ox, ry1 = y1 + oy, ry2 = y2 + oy;

    let alpha = 0.96;
    if (skinGuard && typeof px === 'number' && typeof py === 'number') {
      const minX = Math.min(x1, rx1) - 24, maxX = Math.max(x2, rx2) + 24;
      const minY = Math.min(y1, ry1) - 34, maxY = Math.max(y2, ry2) + 12;
      if (px >= minX && px <= maxX && py >= minY && py <= maxY) alpha = 0.20;
    }

    g.save(); g.globalAlpha = alpha;
    const wallBotY = ob.y - 6;
    if (ox > 1.5) {
      drawQuad(g, [x1, y1], [x1, wallBotY], [rx1, wallBotY + oy * 0.32], [rx1, ry1], prof.xmWall, '#0f172a');
      if (Math.abs(ox) > 5) {
        g.fillStyle = isNight ? 'rgba(253,224,71,0.72)' : 'rgba(254,240,138,0.45)';
        for (let wy = y2 + 10; wy < wallBotY - 14; wy += 16) g.fillRect(rnd(x1 + ox * 0.35), rnd(wy), Math.max(2, rnd(ox * 0.35)), 7);
      }
    } else if (ox < -1.5) {
      drawQuad(g, [x2, y1], [x2, wallBotY], [rx2, wallBotY + oy * 0.32], [rx2, ry1], prof.xmWall, '#0f172a');
      if (Math.abs(ox) > 5) {
        g.fillStyle = isNight ? 'rgba(253,224,71,0.72)' : 'rgba(254,240,138,0.45)';
        for (let wy = y2 + 10; wy < wallBotY - 14; wy += 16) g.fillRect(rnd(x2 + ox * 0.7), rnd(wy), Math.max(2, rnd(Math.abs(ox) * 0.35)), 7);
      }
    }

    drawQuad(g, [x1, y2], [x2, y2], [rx2, ry2], [rx1, ry2], prof.xmTrim, '#0f172a');
    const rx = rnd(rx1) - 2, ry = rnd(ry1), rw = rnd(rx2 - rx1) + 4, rh = rnd(ry2 - ry1);
    g.fillStyle = '#e2eef8'; g.fillRect(rx, ry, rw, rh);
    g.fillStyle = '#ffffff'; g.fillRect(rx + 2, ry + 1, rw - 4, Math.max(4, Math.floor(rh * 0.55)));
    g.fillStyle = '#cbdceb'; g.fillRect(rx + 1, ry + rh - 4, rw - 2, 3);
    g.strokeStyle = '#334155'; g.lineWidth = 1.1; g.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

    g.fillStyle = '#bae6fd';
    for (let ix = rx + 6; ix < rx + rw - 6; ix += 11) g.fillRect(ix, ry + rh, 2, 3 + ((ix * 7) % 4));

    const lightCols = ['#fde047', '#ef4444', '#22c55e', '#38bdf8'];
    const tick = Math.floor(t * 2.2);
    g.strokeStyle = 'rgba(15,23,42,0.75)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(rx + 2, ry + rh + 1); g.lineTo(rx + rw - 2, ry + rh + 1); g.stroke();
    for (let lx = rx + 6, idx = 0; lx < rx + rw - 5; lx += 9, idx++) {
      g.fillStyle = lightCols[(idx + tick) % lightCols.length];
      g.fillRect(lx - 1, ry + rh, 3, 3);
    }

    if (prof.hasNySign && rw > 58) {
      const bx2 = rnd(rx + rw / 2 - 22), by2 = rnd(ry + Math.max(2, rh / 2 - 7));
      g.fillStyle = '#0f172a'; g.fillRect(bx2, by2, 44, 13);
      g.strokeStyle = '#facc15'; g.lineWidth = 1; g.strokeRect(bx2 + 0.5, by2 + 0.5, 43, 12);
      g.fillStyle = '#fef08a'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
      g.fillText('★ 2027 ★', bx2 + 22, by2 + 9.5);
    } else {
      drawWreath(g, rx + rw / 2, ry + rh + 2);
    }

    if (prof.hasChimney && rw > 42) {
      const chx = rx + rw - 18, chy = ry - 7;
      g.fillStyle = '#7f1d1d'; g.fillRect(chx, chy, 10, 10);
      g.fillStyle = '#ffffff'; g.fillRect(chx - 1, chy - 2, 12, 3);
      g.strokeStyle = '#1e293b'; g.strokeRect(chx + 0.5, chy + 0.5, 9, 9);
      const sm = (t * 14) % 16;
      g.fillStyle = 'rgba(241,245,249,0.45)';
      g.beginPath(); g.arc(rnd(chx + 5 + Math.sin(t * 2) * 3), rnd(chy - 5 - sm), 3.5, 0, Math.PI * 2); g.fill();
    }
    if (prof.hasChimney || prof.hasNySign) drawMiniXmasTree(g, ob.x - prof.w * 0.48, ob.y - 2, t);
    g.restore();
  }

  function drawLantern(g, lx, ly, t, phase, kind, glowAlpha) {
    const sway = Math.sin(t * 2.2 + phase) * 2.2;
    const x = rnd(lx + sway), y = rnd(ly);
    g.strokeStyle = '#2b1b17'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(rnd(lx), rnd(ly - 6)); g.lineTo(x, y - 2); g.stroke();
    if (glowAlpha > 0.05) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = glowAlpha;
      g.drawImage(kind === 'red' ? redGlow : (kind === 'teal' ? iceGlow : warmGlow), x - 22, y - 20, 44, 44);
      g.restore();
    }
    g.fillStyle = kind === 'red' ? '#e03e2d' : (kind === 'teal' ? '#2dd4bf' : '#f5b027');
    g.beginPath(); g.ellipse(x, y + 3, 4.5, 5.5, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2b1b17'; g.lineWidth = 0.9;
    g.beginPath(); g.ellipse(x, y + 3, 4.5, 5.5, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#fbbf24'; g.fillRect(x - 1, y + 8, 2, 3);
  }

  function drawHonVietCrown(g, ob, prof, camCx, camCy, px, py, t, isNight, isSunset) {
    const cw = prof.w * 0.92, ch = Math.max(20, prof.h * 0.25);
    const bx = ob.x, baseTopY = ob.y - prof.h + 18;
    const x1 = bx - cw / 2, x2 = bx + cw / 2, y1 = baseTopY, y2 = baseTopY + ch;
    const lift = 11 * Math.min(1.5, prof.tier), factor = 0.052 * Math.min(1.4, prof.tier);
    const ox = clamp((bx - camCx) * factor, -18, 18);
    const oy = -lift + clamp((baseTopY - camCy) * (factor * 0.4), -8, 5);
    const rx1 = x1 + ox, rx2 = x2 + ox, ry1 = y1 + oy, ry2 = y2 + oy;

    let alpha = 0.96;
    if (skinGuard && typeof px === 'number' && typeof py === 'number') {
      const minX = Math.min(x1, rx1) - 24, maxX = Math.max(x2, rx2) + 24;
      const minY = Math.min(y1, ry1) - 34, maxY = Math.max(y2, ry2) + 12;
      if (px >= minX && px <= maxX && py >= minY && py <= maxY) alpha = 0.20;
    }

    g.save(); g.globalAlpha = alpha;
    const wallBotY = ob.y - 6;
    if (ox > 1.5) drawQuad(g, [x1, y1], [x1, wallBotY], [rx1, wallBotY + oy * 0.3], [rx1, ry1], prof.hvWall, '#2b1b17');
    else if (ox < -1.5) drawQuad(g, [x2, y1], [x2, wallBotY], [rx2, wallBotY + oy * 0.3], [rx2, ry1], prof.hvWall, '#2b1b17');

    drawQuad(g, [x1, y2], [x2, y2], [rx2, ry2], [rx1, ry2], prof.hvTrim, '#2b1b17');
    const rx = rnd(rx1) - 3, ry = rnd(ry1), rw = rnd(rx2 - rx1) + 6, rh = rnd(ry2 - ry1);
    g.fillStyle = prof.hvRoof; g.fillRect(rx, ry, rw, rh);
    for (let gx = rx + 4; gx < rx + rw - 3; gx += 7) {
      g.fillStyle = prof.hvRoofHi; g.fillRect(gx, ry + 2, 3, rh - 4);
      g.fillStyle = 'rgba(43,27,23,0.38)'; g.fillRect(gx + 3, ry + 2, 1, rh - 4);
    }
    g.fillStyle = '#e6b85c'; g.fillRect(rx - 2, ry - 1, rw + 4, 2.5);
    g.strokeStyle = '#2b1b17'; g.lineWidth = 1.2; g.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

    const glowA = isNight ? 0.65 : (isSunset ? 0.42 : 0.16);
    const seed = Math.abs(Math.floor(ob.x + ob.y));
    drawLantern(g, rx + 8, ry + rh + 4, t, seed * 0.1, (seed % 2) ? 'red' : 'gold', glowA);
    drawLantern(g, rx + rw - 8, ry + rh + 4, t, seed * 0.1 + 1.4, (seed % 3 === 0) ? 'teal' : 'gold', glowA);
    g.restore();
  }

  function drawModern25DCrown(g, ob, prof, camCx, camCy, px, py, strong, isNight) {
    const cw = prof.w * 0.88, ch = Math.max(18, prof.h * 0.24);
    const bx = ob.x, baseTopY = ob.y - prof.h + 18;
    const x1 = bx - cw / 2, x2 = bx + cw / 2, y1 = baseTopY, y2 = baseTopY + ch;
    const lift = strong ? (14 * prof.tier) : (8 * Math.min(1.25, prof.tier));
    const factor = strong ? (0.068 * prof.tier) : (0.042 * Math.min(1.2, prof.tier));
    const maxShift = strong ? (20 * prof.tier) : 14;
    const ox = clamp((bx - camCx) * factor, -maxShift, maxShift);
    const oy = -lift + clamp((baseTopY - camCy) * (factor * 0.45), -10, 6);
    const rx1 = x1 + ox, rx2 = x2 + ox, ry1 = y1 + oy, ry2 = y2 + oy;

    let alpha = 0.94;
    if (skinGuard && typeof px === 'number' && typeof py === 'number') {
      const minX = Math.min(x1, rx1) - 24, maxX = Math.max(x2, rx2) + 24;
      const minY = Math.min(y1, ry1) - 34, maxY = Math.max(y2, ry2) + 12;
      if (px >= minX && px <= maxX && py >= minY && py <= maxY) alpha = 0.20;
    }

    g.save(); g.globalAlpha = alpha;
    const wallBotY = ob.y - 6;
    if (ox > 1.5) drawQuad(g, [x1, y1], [x1, wallBotY], [rx1, wallBotY + oy * 0.35], [rx1, ry1], prof.wallSide, 'rgba(15,23,42,0.75)');
    else if (ox < -1.5) drawQuad(g, [x2, y1], [x2, wallBotY], [rx2, wallBotY + oy * 0.35], [rx2, ry1], prof.wallSide, 'rgba(15,23,42,0.75)');

    drawQuad(g, [x1, y2], [x2, y2], [rx2, ry2], [rx1, ry2], prof.parapet, 'rgba(15,23,42,0.75)');
    const rw = rnd(rx2 - rx1), rh = rnd(ry2 - ry1), rx = rnd(rx1), ry = rnd(ry1);
    g.fillStyle = prof.roof; g.fillRect(rx, ry, rw, rh);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(rx + 1, ry + 1, rw - 2, 1.5);
    g.strokeStyle = 'rgba(15,23,42,0.88)'; g.lineWidth = 1.2; g.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

    if (rw > 34 && rh > 14) {
      g.fillStyle = isNight ? 'rgba(254,240,138,0.45)' : 'rgba(125,211,252,0.36)';
      g.fillRect(rx + 8, ry + 4, 16, Math.min(10, rh - 8));
      g.fillStyle = '#cbd5e1'; g.fillRect(rx + rw - 22, ry + 4, 8, 7); g.fillRect(rx + rw - 12, ry + 4, 6, 7);
      if (strong && prof.heli && rw > 60 && rh > 20) {
        const hx = rnd(rx + rw / 2), hy = rnd(ry + rh / 2);
        g.strokeStyle = '#facc15'; g.lineWidth = 1.3; g.beginPath(); g.arc(hx, hy, 8, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#facc15'; g.font = "bold 9px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center'; g.fillText('H', hx, hy + 3);
      }
      if (isNight && strong) { g.fillStyle = prof.neon; g.fillRect(rx + 3, ry + rh - 3, rw - 6, 1.5); }
    }
    g.restore();
  }

  /* --- 8. HOOK VÀO ENGINE.EXTRAS (TOÀN DIỆN NGOÀI TRỜI + TRONG NHÀ + BẢO VỆ SKIN 100%) --- */
  if (typeof ENGINE !== 'undefined') {
    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      const vw = (typeof VW === 'number') ? VW : 960;
      const vh = (typeof VH === 'number') ? VH : 600;
      if (typeof ctx !== 'undefined') {
        ctx.imageSmoothingEnabled = (curMode !== 'super2d' && curMode !== '2d');
      }
      if (curMode === 'super2d') return;

      const hr = getGameHour();
      const isNight = (hr >= 18.5 || hr < 5.5);
      const isSunset = (hr >= 16 && hr < 18.5);
      const isDawn = (hr >= 5.5 && hr < 7.5);
      const isDay = !isNight;
      const isXmas = (curMode === 'xmas_ny');
      const isHonViet = (curMode === 'hon_viet');
      const strong = (curMode === '25d_strong');
      const is25d = (isXmas || isHonViet || strong || curMode === '25d_gta2');

      // A. BÓNG TIẾP ĐẤT CHO NHÂN VẬT, NPC & THÚ CƯNG (VẼ DƯỚI CHÂN -> KHÔNG BAO GIỜ CHE SKIN)
      if (ENGINE.p) {
        const px = ENGINE.p.x, py = ENGINE.p.y;
        L.push({
          y: py - 3,
          ex() {
            ctx.fillStyle = isXmas ? 'rgba(15,23,48,0.28)' : 'rgba(10,15,30,0.26)';
            ctx.beginPath(); ctx.ellipse(rnd(px + 1), rnd(py + 2), 11.5, 5, 0, 0, Math.PI * 2); ctx.fill();
          }
        });
      }
      if (m && Array.isArray(m.ns)) {
        for (const n of m.ns) {
          if (n.x < cx - 40 || n.x > cx + vw + 40 || n.y < cy - 40 || n.y > cy + vh + 40) continue;
          L.push({
            y: n.y - 3,
            ex() {
              ctx.fillStyle = 'rgba(15,23,42,0.22)';
              ctx.beginPath(); ctx.ellipse(rnd(n.x + 1), rnd(n.y + 2), 10, 4.5, 0, 0, Math.PI * 2); ctx.fill();
            }
          });
        }
      }
      const pets = collectPets();
      for (const pt of pets) {
        if (pt.x < cx - 40 || pt.x > cx + vw + 40 || pt.y < cy - 40 || pt.y > cy + vh + 40) continue;
        L.push({
          y: pt.y - 2,
          ex() {
            ctx.fillStyle = 'rgba(15,23,42,0.24)';
            ctx.beginPath(); ctx.ellipse(rnd(pt.x + 1), rnd(pt.y + 2), 8, 3.8, 0, 0, Math.PI * 2); ctx.fill();
          }
        });
      }

      // B. TRONG NHÀ: BÓNG ĐỔ ĐỒ NỘI THẤT + ĐÈN TRẦN ẤM ÁP (KHI BẬT 2.5D)
      if (m && m.id !== 'city') {
        if (is25d && Array.isArray(m.objs)) {
          for (const ob of m.objs) {
            if (isDeco(ob)) continue; // dây đèn treo trần không có bóng dưới đất
            if (ob.x < cx - 100 || ob.x > cx + vw + 100 || ob.y < cy - 100 || ob.y > cy + vh + 100) continue;
            const bw = Math.min(86, (ob.w || 40) * 0.85);
            L.push({
              y: ob.y - 22,
              ex() {
                ctx.fillStyle = 'rgba(15,23,42,0.16)';
                ctx.beginPath();
                ctx.ellipse(rnd(ob.x + 2), rnd(ob.y + 2), rnd(bw * 0.48), 7, 0, 0, Math.PI * 2);
                ctx.fill();
              }
            });
          }
        }
        if (atmosOn && is25d) {
          const mw = (m.w || 24) * TS, mh = (m.h || 18) * TS;
          L.push({
            y: 1e9 - 6,
            ex() {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = 0.42;
              // 3 quầng đèn trần ấm rải đều không gian phòng
              ctx.drawImage(indoorLampGlow, rnd(mw * 0.25 - 90), rnd(mh * 0.42 - 90), 180, 180);
              ctx.drawImage(indoorLampGlow, rnd(mw * 0.50 - 110), rnd(mh * 0.48 - 110), 220, 220);
              ctx.drawImage(indoorLampGlow, rnd(mw * 0.75 - 90), rnd(mh * 0.42 - 90), 180, 180);
              ctx.restore();
            }
          });
        }
        return;
      }

      // C. NGOÀI TRỜI (CITY): ĐƯỜNG ĐI CHỈNH CHU + SÔNG NƯỚC + XE CỘ + TÒA NHÀ 2.5D + KHÍ QUYỂN
      if (m && m.id === 'city') {
        // 1. Chỉnh chu mép đường, vỉa hè, tuyết lề & sóng nước (vẽ sát mặt đất)
        L.push({
          y: -1e8,
          ex() { drawRoadAndWaterPolish(ctx, m, cx, cy, vw, vh, t, isXmas, isNight); }
        });

        // 2. Bóng gầm & đèn pha 2.5D cho toàn bộ xe cộ
        if (is25d) {
          const vehs = collectVehicles();
          for (const v of vehs) {
            if (v.x < cx - 120 || v.x > cx + vw + 120 || v.y < cy - 120 || v.y > cy + vh + 120) continue;
            L.push({
              y: v.y - 4,
              ex() { drawVehicle25DFx(ctx, v, isNight, isXmas, strong); }
            });
          }
        }

        // 3. Tòa nhà 2.5D
        if (Array.isArray(m.objs)) {
          const camCx = cx + vw / 2, camCy = cy + vh / 2;
          const px = ENGINE.p ? ENGINE.p.x : -9999;
          const py = ENGINE.p ? ENGINE.p.y : -9999;
          const sunDx = isDay ? ((hr - 12) * 3.4) : 0;
          const sunDy = isDay ? (9 + Math.abs(hr - 12) * 1.4) : 0;

          for (const ob of m.objs) {
            if (isDeco(ob)) continue; // bỏ sớm: không mái, không bóng, không quầng đèn
            if (ob.x < cx - 220 || ob.x > cx + vw + 220 || ob.y < cy - 220 || ob.y > cy + vh + 220) continue;
            const prof = getBuildingProfile(ob);
            if (!prof) continue;

            // Góc nghiêng (radian) của nhà. Chỉ nvilla / bld được xoay.
            const ang = ((ob.k === 'nvilla' || ob.k === 'bld') && ob.o && Number(ob.o.ang)) || 0;
            const cos = Math.cos(ang), sin = Math.sin(ang);

            L.push({
              y: ob.y - prof.h - 24,
              ex() {
                const bw = prof.w * 0.90;
                ctx.save();
                if (ang) { // xoay quanh chân nhà (ob.x, ob.y)
                  ctx.translate(ob.x, ob.y); ctx.rotate(ang); ctx.translate(-ob.x, -ob.y);
                }
                ctx.fillStyle = isXmas ? 'rgba(15,23,48,0.22)' : 'rgba(10,15,30,0.20)';
                ctx.fillRect(rnd(ob.x - bw / 2 + 4), rnd(ob.y - 10), rnd(bw), 12);
                if ((strong || isHonViet || isXmas) && isDay) {
                  const sh = prof.h * 0.34;
                  ctx.fillStyle = isXmas ? 'rgba(30,58,95,0.14)' : 'rgba(15,23,42,0.15)';
                  // Đổi hướng nắng sang hệ trục đã xoay để bóng vẫn đổ đúng một phía
                  const sx = (sunDx * cos + sunDy * sin) * prof.tier;
                  const sy = (sunDy * cos - sunDx * sin) * prof.tier;
                  ctx.fillRect(rnd(ob.x - bw / 2 + sx), rnd(ob.y - sh + sy), rnd(bw), rnd(sh));
                }
                ctx.restore();
              }
            });

            if (is25d) {
              const sortY = (py > ob.y - 8) ? (ob.y - 0.5) : (ob.y + 0.5);
              // Đưa camera & người chơi về hệ trục của nhà (xoay ngược góc ang),
              // nhờ đó độ nghiêng phối cảnh và việc làm mờ mái che Skin vẫn đúng.
              const toLocalX = (wx, wy) => ob.x + (wx - ob.x) * cos + (wy - ob.y) * sin;
              const toLocalY = (wx, wy) => ob.y - (wx - ob.x) * sin + (wy - ob.y) * cos;
              const lcx = ang ? toLocalX(camCx, camCy) : camCx, lcy = ang ? toLocalY(camCx, camCy) : camCy;
              const lpx = ang ? toLocalX(px, py) : px, lpy = ang ? toLocalY(px, py) : py;
              L.push({
                y: sortY,
                ex() {
                  if (ang) {
                    ctx.save();
                    ctx.translate(ob.x, ob.y); ctx.rotate(ang); ctx.translate(-ob.x, -ob.y);
                  }
                  if (isXmas) drawXmasCrown(ctx, ob, prof, lcx, lcy, lpx, lpy, t, isNight);
                  else if (isHonViet) drawHonVietCrown(ctx, ob, prof, lcx, lcy, lpx, lpy, t, isNight, isSunset);
                  else drawModern25DCrown(ctx, ob, prof, lcx, lcy, lpx, lpy, strong, isNight);
                  if (ang) ctx.restore();
                }
              });
            }

            if (atmosOn && (isNight || isXmas || (isHonViet && isSunset)) && is25d) {
              L.push({
                y: ob.y + 8,
                ex() {
                  ctx.save();
                  ctx.globalCompositeOperation = 'lighter';
                  ctx.globalAlpha = isNight ? 0.52 : (isXmas ? 0.28 : 0.24);
                  ctx.drawImage(isXmas ? goldNyGlow : warmGlow, rnd(ob.x - 46), rnd(ob.y - 42), 92, 68);
                  ctx.restore();
                }
              });
            }
          }
        }

        // 4. Lớp khí quyển (Tuyết rơi Noel · Mây trôi · Hoàng hôn · Đom đóm · Viền ống kính)
        if (!atmosOn) return;
        L.push({
          y: 1e9 - 5,
          ex() {
            ctx.save();
            if (isXmas) {
              const gr = ctx.createLinearGradient(cx, cy, cx, cy + vh);
              if (isNight) {
                gr.addColorStop(0, 'rgba(15, 23, 54, 0.22)');
                gr.addColorStop(0.65, 'rgba(30, 58, 108, 0.10)');
                gr.addColorStop(1, 'rgba(180, 83, 9, 0.08)');
              } else {
                gr.addColorStop(0, 'rgba(186, 230, 253, 0.14)');
                gr.addColorStop(1, 'rgba(224, 242, 254, 0.08)');
              }
              ctx.fillStyle = gr; ctx.fillRect(cx, cy, vw, vh);
              // File 10 đang bật thì nó đã vẽ tuyết world-space -> ở đây không vẽ nữa (tránh tuyết kép)
              const worldSnow = !!(window.HAN_XMAS && window.HAN_XMAS.isOn());
              if (!worldSnow) for (const sf of SNOWFLAKES) {
                const sx = cx + (((sf.x + t * sf.vx + Math.sin(t * 1.4 + sf.ph) * 14) % vw) + vw) % vw;
                const sy = cy + (((sf.y + t * sf.vy) % vh) + vh) % vh;
                ctx.globalAlpha = sf.al; ctx.fillStyle = '#ffffff';
                ctx.fillRect(rnd(sx), rnd(sy), sf.sz, sf.sz);
              }
              ctx.globalAlpha = 1;
            } else {
              if ((strong || isHonViet) && isDay) {
                ctx.fillStyle = isHonViet ? 'rgba(255,244,214,0.06)' : 'rgba(15,23,42,0.05)';
                for (const cl of CLOUDS) {
                  const mx = cx + ((cl.x + t * cl.sp) % (vw + 360)) - 180;
                  const my = cy + (cl.y % vh);
                  ctx.beginPath(); ctx.ellipse(rnd(mx), rnd(my), cl.rx, cl.ry, -0.12, 0, Math.PI * 2); ctx.fill();
                }
              }
              if (isHonViet || isSunset || isDawn) {
                const gr = ctx.createLinearGradient(cx, cy, cx + vw * 0.6, cy + vh);
                if (isHonViet && !isNight) {
                  gr.addColorStop(0, 'rgba(49, 46, 129, 0.12)');
                  gr.addColorStop(0.55, 'rgba(245, 158, 11, 0.08)');
                  gr.addColorStop(1, 'rgba(234, 88, 12, 0.10)');
                } else if (isSunset) {
                  gr.addColorStop(0, 'rgba(251, 146, 60, 0.16)');
                  gr.addColorStop(1, 'rgba(30, 27, 75, 0.16)');
                } else {
                  gr.addColorStop(0, 'rgba(244, 114, 182, 0.10)');
                  gr.addColorStop(1, 'rgba(56, 189, 248, 0.06)');
                }
                ctx.fillStyle = gr; ctx.fillRect(cx, cy, vw, vh);
              }
              if (isHonViet || (isNight && is25d)) {
                for (const mt of MOTES) {
                  const mx = cx + ((mt.x + Math.sin(t * 0.7 + mt.ph) * 28 + t * mt.sp * 0.35) % vw);
                  const my = cy + ((mt.y + Math.cos(t * 0.9 + mt.ph) * 20) % vh);
                  ctx.globalAlpha = 0.22 + 0.65 * Math.abs(Math.sin(t * 1.9 + mt.ph));
                  ctx.fillStyle = isHonViet ? mt.col : '#fef08a';
                  ctx.fillRect(rnd(mx), rnd(my), mt.sz, mt.sz);
                }
                ctx.globalAlpha = 1;
              }
            }

            const vg = ctx.createRadialGradient(
              cx + vw / 2, cy + vh / 2, Math.min(vw, vh) * 0.38,
              cx + vw / 2, cy + vh / 2, Math.max(vw, vh) * 0.74
            );
            vg.addColorStop(0, 'rgba(0,0,0,0)');
            vg.addColorStop(1, isXmas ? 'rgba(10,18,38,0.26)' : (isNight ? 'rgba(6,10,24,0.34)' : 'rgba(10,15,28,0.18)'));
            ctx.fillStyle = vg; ctx.fillRect(cx, cy, vw, vh);
            ctx.restore();
          }
        });
      }
    });
  }

  /* --- 9. BẢNG CHỌN NHANH 6 CHẾ ĐỘ ĐỒ HỌA --- */
  const pop = document.createElement('div');
  pop.id = 'hanGfxPop';
  pop.style.cssText = 'position:fixed;top:48px;right:12px;z-index:40;display:none;width:296px;background:rgba(15,23,42,0.96);border:1.5px solid #38bdf8;border-radius:8px;padding:10px;color:#f8fafc;font-size:12px;box-shadow:0 12px 30px rgba(0,0,0,0.58)';
  document.body.appendChild(pop);

  function renderPopover() {
    let html = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
      '<b>🎄 Đồ họa HD-2D & 2.5D Toàn Diện</b><button id="gfxClose" style="padding:1px 6px">✕</button></div>';
    MODES.forEach((m) => {
      const on = (m.id === curMode);
      html += '<button class="gfxPick" data-id="' + m.id + '" style="display:block;width:100%;text-align:left;margin-top:5px;padding:6px 8px;border-radius:6px;cursor:pointer;border:1px solid ' + (on ? '#38bdf8' : '#334155') + ';background:' + (on ? 'rgba(56,189,248,0.20)' : 'rgba(30,41,59,0.85)') + ';color:#f8fafc">' +
        '<div style="font-weight:700">' + m.short + (on ? ' ✓' : '') + '</div>' +
        '<div style="font-size:10.5px;opacity:.82;margin-top:2px">' + m.desc + '</div></button>';
    });
    html += '<div style="margin-top:8px;padding-top:7px;border-top:1px solid #334155;display:flex;flex-direction:column;gap:5px;font-size:11.5px">' +
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="gfxSkinGuard" type="checkbox"' + (skinGuard ? ' checked' : '') + '> 👁️ Tự làm mờ mái khi che Skin nhân vật</label>' +
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input id="gfxAtmos" type="checkbox"' + (atmosOn ? ' checked' : '') + '> ❄️ Tuyết, đèn pha xe, đèn phòng & ánh sáng đêm</label>' +
      '</div>';

    pop.innerHTML = html;
    pop.querySelector('#gfxClose').onclick = () => { pop.style.display = 'none'; };
    pop.querySelectorAll('.gfxPick').forEach((b) => { b.onclick = () => setMode(b.dataset.id); });
    pop.querySelector('#gfxSkinGuard').onchange = (e) => {
      skinGuard = !!e.target.checked;
      try { localStorage.setItem(SKIN_GUARD_KEY, skinGuard ? '1' : '0'); } catch (err) {}
    };
    pop.querySelector('#gfxAtmos').onchange = (e) => {
      atmosOn = !!e.target.checked;
      try { localStorage.setItem(ATMOS_KEY, atmosOn ? '1' : '0'); } catch (err) {}
    };
  }

  let quickBtn = null;
  function updateQuickBtn() {
    if (!quickBtn) return;
    const m = MODES.find((x) => x.id === curMode) || MODES[0];
    quickBtn.textContent = m.short;
  }

  const ctl = document.getElementById('ctl');
  if (ctl && !document.getElementById('gfxQuickBtn')) {
    quickBtn = document.createElement('button');
    quickBtn.id = 'gfxQuickBtn';
    quickBtn.onclick = () => {
      if (pop.style.display === 'none') { renderPopover(); pop.style.display = 'block'; }
      else { pop.style.display = 'none'; }
    };
    ctl.appendChild(quickBtn);
    updateQuickBtn();
  }

  applyCanvasCrispCss();
  window.HAN_GFX_LOW = (curMode === 'super2d');
  window.HAN_GFX = { setMode, getMode: () => curMode, modes: MODES };
})();
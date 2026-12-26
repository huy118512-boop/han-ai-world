'use strict';
/* ===== MODULE 26: HỆ SINH THÁI BIỂN · TẮM BIỂN · LƯỚT SÓNG · DU THUYỀN · CÂU CÁ ĐỦ LOÀI · BẢO VỆ BỜ BIỂN · CẢNH SÁT BIỂN =====
   - Bãi biển phía Đông & Bến Cảng:
     1. Cầu Cảng Câu Cá (Fishing Pier): vẽ trực quan đàn cá ĐỦ LOẠI bơi lượn dưới mặt nước
        (Cá bống cát, Cá thu xanh, Cá mú đỏ, Cá ngừ đại dương, Cá đuối, Tôm hùm, Cá hề rạn san hô),
        thả cần câu mini-game giật cá bán lấy Xu.
     2. Tắm biển, Lướt sóng (Surfing) & Đi Du thuyền (Yacht): người chơi chọn hoạt động trực tiếp,
        có hiệu ứng ván lướt sóng rẽ bọt trắng, phao bơi & du thuyền sang trọng.
     3. Tàu Đánh Bắt Cá Việt Nam (thân xanh-đỏ, lá cờ đỏ sao vàng) hoạt động ngoài khơi.
     4. Đội Bảo vệ Bãi biển (Lifeguard): khi GẦN TỐI (>= 18:00 hoặc < 5:30), SÓNG TO hoặc MƯA BÃO,
        đội bảo vệ tự động ra kéo Cờ Đỏ cảnh báo, phát loa & CHẶN KHÔNG CHO DÂN TẮM BIỂN / LƯỚT SÓNG
        (mời người đang bơi lên bờ an toàn).
     5. Cảnh sát biển Việt Nam (Tàu CSB thân trắng sọc xanh-đỏ, đèn chớp tuần tra): tuần tra trên biển
        và xử lý biến cố VA CHẠM TÀU THUYỀN hoặc XUNG ĐỘT TRÊN BIỂN (phối hợp giải quyết nhận thưởng Xu).
   - Đồ họa 2.5D sắc nét (bevel shading, Math.round, 0 shadowBlur -> giữ chắc 60 FPS). */
(() => {
  if (window.HAN_SEA) return;

  const TS = (typeof T === 'number') ? T : 32;
  const rnd = Math.round;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  // Tọa độ khu Bãi biển phía Đông (khớp với bản đồ city)
  const PIER_TX = 107.5, PIER_TY = 54.0;   // Cầu cảng câu cá
  const BEACH_TX = 106.0, BEACH_TY = 30.0; // Trạm Bảo vệ & Tắm biển / Lướt sóng / Du thuyền
  const SEA_X = 108.5 * TS;                // Vùng mặt nước ngoài khơi

  const SEA_SAVE_KEY = 'han_sea_life_v1';
  const seaSave = (() => {
    const def = { caught: {}, totalFish: 0, csbResolved: 0 };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(SEA_SAVE_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveSea = () => { try { localStorage.setItem(SEA_SAVE_KEY, JSON.stringify(seaSave)); } catch (e) {} };

  function box(g, x, y, w, h, fill, bd) {
    x = rnd(x); y = rnd(y); w = rnd(w); h = rnd(h);
    if (w <= 0 || h <= 0) return;
    g.fillStyle = fill; g.fillRect(x, y, w, h);
    if (h >= 5 && w >= 5) {
      g.fillStyle = 'rgba(255,255,255,0.20)'; g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 1, y + h - 2, w - 2, 1);
    }
    g.strokeStyle = bd || '#1e293b'; g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawStar(g, cx, cy, r, col) {
    g.fillStyle = col || '#facc15';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (Math.PI * i) / 5;
      const rr = (i % 2 === 0) ? r : r * 0.42;
      const sx = cx + Math.cos(ang) * rr, sy = cy + Math.sin(ang) * rr;
      if (i === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
    }
    g.closePath();
    g.fill();
  }

  /* --- 1. DANH SÁCH 7 LOÀI CÁ BƠI DƯỚI NƯỚC QUANH CẦU CẢNG CÂU CÁ --- */
  const FISH_SPECIES = [
    { id: 'ca_bong',   name: 'Cá Bống Cát',       price: 15, col: '#d6b48c', fin: '#a17a4d', sz: 1.0, rarity: 'Phổ biến' },
    { id: 'ca_he',     name: 'Cá Hề Rạn San Hô',  price: 22, col: '#f97316', fin: '#ffffff', sz: 0.9, rarity: 'Phổ biến' },
    { id: 'ca_thu',    name: 'Cá Thu Xanh',       price: 35, col: '#38bdf8', fin: '#0369a1', sz: 1.25, rarity: 'Khá hiếm' },
    { id: 'ca_mu_do',  name: 'Cá Mú Đỏ',          price: 48, col: '#ef4444', fin: '#fca5a5', sz: 1.2, rarity: 'Hiếm' },
    { id: 'ca_ngu',    name: 'Cá Ngừ Đại Dương',  price: 65, col: '#1d4ed8', fin: '#fde047', sz: 1.45, rarity: 'Hiếm' },
    { id: 'ca_duoi',   name: 'Cá Đuối Biển',      price: 55, col: '#64748b', fin: '#cbd5e1', sz: 1.35, rarity: 'Hiếm' },
    { id: 'tom_hum',   name: 'Tôm Hùm Bông',      price: 90, col: '#dc2626', fin: '#facc15', sz: 1.15, rarity: 'Cực hiếm' }
  ];

  // Đàn 14 con cá thật bơi lượn liên tục dưới mặt nước quanh khu vực Cầu Cảng Câu Cá
  const SWIMMING_FISH = Array.from({ length: 14 }, (_, i) => {
    const sp = FISH_SPECIES[i % FISH_SPECIES.length];
    return {
      sp,
      bx: (PIER_TX + 2.4 + (i % 4) * 1.4) * TS,
      by: (PIER_TY - 2.2 + Math.floor(i / 4) * 1.8) * TS,
      rx: 26 + (i % 3) * 16,
      ry: 14 + (i % 4) * 8,
      spd: 0.55 + (i % 5) * 0.16,
      ph: i * 1.37
    };
  });

  /* --- 2. TRẠNG THÁI BIỂN: SÓNG TO · MƯA BÃO · GẦN TỐI · HOẠT ĐỘNG NGƯỜI CHƠI · SỰ CỐ CSB --- */
  let seaMode = 'none'; // 'none' | 'swim' | 'surf' | 'yacht'
  let roughSeaForced = false; // Cho phép test sóng to / bão biển bất kỳ lúc nào
  let seaIncident = null; // { type: 'collision' | 'conflict', title, x, y, reward, timer }

  function getGameHour() {
    if (window.HAN_CLOCK && typeof window.HAN_CLOCK.hour === 'number') return window.HAN_CLOCK.hour;
    if (typeof ENGINE !== 'undefined' && typeof ENGINE.hr === 'number') return ENGINE.hr;
    return 14.0;
  }

  function isStormActive() {
    if (roughSeaForced) return true;
    if (window.HAN_EVENTS && Array.isArray(window.HAN_EVENTS.active)) {
      if (window.HAN_EVENTS.active.some((e) => e.templateId === 'storm_tide')) return true;
    }
    return false;
  }

  function getBeachSafety() {
    const hr = getGameHour();
    const storm = isStormActive();
    const late = (hr >= 18.0 || hr < 5.5);
    if (storm) return { safe: false, reason: 'Đang có SÓNG TO / MƯA BÃO! Đội Bảo vệ bãi biển đã kéo cờ đỏ cấm tắm biển & lướt sóng!' };
    if (late) return { safe: false, reason: 'Trời đã GẦN TỐI / BAN ĐÊM (sau 18:00)! Đội Bảo vệ bãi biển yêu cầu toàn bộ người dân lên bờ!' };
    return { safe: true, reason: 'Biển êm, cờ xanh — An toàn để tắm biển, lướt sóng & đi du thuyền.' };
  }

  /* --- 3. ĐỒ HỌA 2.5D: CẦU CẢNG CÂU CÁ · CHÒI BẢO VỆ BỜ BIỂN · TÀU ĐÁNH CÁ · TÀU CẢNH SÁT BIỂN --- */
  function registerSeaKinds() {
    if (typeof KIND === 'undefined') return;

    if (!KIND.fishing_pier_post) {
      KIND.fishing_pier_post = {
        w: 118, h: 52, col: [48, 14], sh: 16,
        act: 'open_fishing_pier',
        lab: 'Cầu Cảng Câu Cá · Xem đàn cá bơi & Thả cần câu [E]',
        d(g) {
          // Cầu gỗ vươn ra mặt biển có cọc trụ & xô đựng cá
          g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(6, 26, 108, 22);
          box(g, 4, 14, 110, 26, '#9a5b32', '#451a03');
          for (let x = 10; x < 108; x += 9) {
            g.fillStyle = 'rgba(69,26,3,0.45)'; g.fillRect(x, 15, 1, 24);
          }
          // Cọc gỗ 4 góc + dây thừng
          [[4, 8], [106, 8], [4, 34], [106, 34]].forEach(([cx, cy]) => box(g, cx, cy, 8, 12, '#78350f', '#2b180e'));
          // Biển gỗ "KHU CÂU CÁ" + Xô cá xanh
          box(g, 28, 2, 56, 12, '#1e3a8a', '#0f172a');
          g.fillStyle = '#fde047'; g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
          g.fillText('🎣 KHU CÂU CÁ', 56, 10.5);
          box(g, 88, 20, 12, 12, '#0284c7', '#0c4a6e');
        }
      };
    }

    if (!KIND.lifeguard_tower) {
      KIND.lifeguard_tower = {
        w: 84, h: 98, col: [36, 18], sh: 26, lt: [0, -34, 72, 0.5],
        act: 'open_beach_hub',
        lab: 'Trạm Bảo vệ Bãi biển · Tắm biển · Lướt sóng · Du thuyền · Tàu Cá · CSB [E]',
        d(g) {
          g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(10, 48, 66, 46);
          // Chân sàn gỗ cao chống sóng
          box(g, 14, 52, 8, 42, '#78350f', '#451a03');
          box(g, 62, 52, 8, 42, '#78350f', '#451a03');
          // Chòi quan sát trắng-đỏ cứu hộ biển
          box(g, 10, 22, 64, 34, '#f8fafc', '#475569');
          box(g, 6, 10, 72, 14, '#dc2626', '#7f1d1d');
          box(g, 18, 28, 48, 16, '#7dd3fc', '#0284c7');
          // Phao cứu sinh đỏ-trắng treo trước chòi
          g.strokeStyle = '#ef4444'; g.lineWidth = 3;
          g.beginPath(); g.arc(42, 66, 7, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#ffffff'; g.fillRect(41, 58, 2, 3); g.fillRect(41, 71, 2, 3);
        }
      };
    }
  }

  function placeSeaStructures(m) {
    if (!m || m.id !== 'city') return;
    registerSeaKinds();
    const put = (k, tx, ty) => {
      if (!KIND[k] || m.objs.some((o) => o.k === k)) return;
      const K = KIND[k];
      const ob = { k, x: (tx + 0.5) * TS, y: (ty + 1) * TS, o: {}, w: K.w, h: K.h };
      m.objs.push(ob);
      m.sol.push([ob.x - K.col[0], ob.y - K.col[1], ob.x + K.col[0], ob.y]);
      if (K.lt) m.lights.push({ x: ob.x + K.lt[0], y: ob.y + K.lt[1], r: K.lt[2], a: K.lt[3] });
    };
    put('fishing_pier_post', PIER_TX, PIER_TY);
    put('lifeguard_tower', BEACH_TX, BEACH_TY);

    // Đội Bảo vệ Bãi biển (Lifeguard) đứng trực tại bờ biển
    if (Array.isArray(m.ns) && !m.ns.some((n) => n._seaGuard)) {
      m.ns.push(
        { _seaGuard: 1, n: 'Bảo vệ Bãi biển Tuấn', x: (BEACH_TX + 1.4) * TS, y: (BEACH_TY + 1.8) * TS, dir: 3, hair: '#1e293b', shirt: '#dc2626', pants: '#facc15', say: ['Mình trực an toàn bãi biển! Sóng êm ban ngày thì tắm biển/lướt sóng thoải mái, còn sóng to mưa bão hay sau 18h là tụi mình kéo cờ đỏ không cho xuống nước đâu nhé!'] },
        { _seaGuard: 1, n: 'Ngư dân Chú Bảy', x: (PIER_TX - 0.8) * TS, y: (PIER_TY + 1.5) * TS, dir: 3, hair: '#475569', shirt: '#0284c7', pants: '#1e293b', say: ['Dưới cầu cảng đang có cả đàn Cá Thu, Cá Mú Đỏ với Tôm Hùm bơi kìa! Bấm [E] thả cần câu thử vận may đi cháu!'] }
      );
    }

    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      if (!WMAP._z.some((z) => z.id === 'sea_pier_hub')) {
        const x = BEACH_TX / GEO.W * 380, y = BEACH_TY / GEO.H * 240;
        WMAP._z.push({
          id: 'sea_pier_hub', open: 1, to: ['city', BEACH_TX - 1.5, BEACH_TY + 1.5],
          l: 'Bãi biển · Câu cá · Du thuyền & Cảnh sát biển', s: '🌊 Biển & Câu cá', gp: 'Bờ biển phía Đông',
          tx: BEACH_TX, ty: BEACH_TY, col: '#0284c7',
          d: 'Tắm biển, lướt sóng, đi du thuyền, câu cá đủ loài, tàu đánh cá & Cảnh sát biển tuần tra.',
          x, y, hv: 0, rc: [x - 20, y - 16, 40, 32]
        });
      }
    }
  }

  /* --- 4. VẼ TRỰC QUAN: ĐÀN CÁ ĐỦ LOÀI · TÀU ĐÁNH CÁ · TÀU CẢNH SÁT BIỂN · CỜ CẢNH BÁO · SỰ CỐ BIỂN --- */
  function drawFish(g, x, y, sp, flip) {
    const s = sp.sz;
    g.save();
    g.translate(rnd(x), rnd(y));
    if (flip) g.scale(-1, 1);
    // Bóng cá chìm dưới nước
    g.fillStyle = 'rgba(7,30,54,0.28)';
    g.beginPath(); g.ellipse(0, 3, 7 * s, 3 * s, 0, 0, Math.PI * 2); g.fill();
    // Đuôi cá
    g.fillStyle = sp.fin;
    g.beginPath(); g.moveTo(-5 * s, 0); g.lineTo(-10 * s, -4 * s); g.lineTo(-10 * s, 4 * s); g.closePath(); g.fill();
    // Thân cá
    g.fillStyle = sp.col;
    g.beginPath(); g.ellipse(0, 0, 6.5 * s, 3.2 * s, 0, 0, Math.PI * 2); g.fill();
    // Sọc đặc trưng (cá hề / tôm hùm)
    if (sp.id === 'ca_he' || sp.id === 'tom_hum') {
      g.fillStyle = sp.fin; g.fillRect(-1 * s, -3 * s, 2 * s, 6 * s);
    }
    // Mắt cá
    g.fillStyle = '#0f172a'; g.fillRect(3.5 * s, -1.2 * s, 1.5, 1.5);
    g.restore();
  }

  function drawFishingBoat(g, x, y, t) {
    const bob = Math.sin(t * 2.2) * 2.5;
    x = rnd(x); y = rnd(y + bob);
    g.save();
    // Sóng rẽ quanh thân tàu
    g.strokeStyle = 'rgba(224,242,254,0.65)'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(x, y + 10, 34, 10, 0, 0, Math.PI * 2); g.stroke();
    // Thân tàu đánh cá Việt Nam (xanh dương đậm + viền đỏ)
    box(g, x - 28, y - 4, 56, 16, '#1d4ed8', '#0f172a');
    g.fillStyle = '#dc2626'; g.fillRect(x - 27, y + 7, 54, 4);
    // Cabin gỗ + lưới đánh cá
    box(g, x - 12, y - 18, 22, 15, '#f8fafc', '#475569');
    box(g, x - 8, y - 14, 14, 7, '#7dd3fc', '#0284c7');
    box(g, x + 12, y - 8, 12, 8, '#78350f', '#451a03'); // cuộn lưới
    // Cột cờ đỏ sao vàng trên nóc cabin
    g.fillStyle = '#e2e8f0'; g.fillRect(x - 2, y - 32, 2, 14);
    g.fillStyle = '#dc2626'; g.fillRect(x, y - 32, 12, 8);
    drawStar(g, x + 6, y - 28, 2.5, '#facc15');
    g.restore();
  }

  function drawCoastGuardShip(g, x, y, t, alertOn) {
    const bob = Math.sin(t * 2.6 + 1.2) * 2;
    x = rnd(x); y = rnd(y + bob);
    g.save();
    g.strokeStyle = 'rgba(224,242,254,0.75)'; g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(x, y + 11, 42, 11, 0, 0, Math.PI * 2); g.stroke();
    // Tàu Cảnh sát biển Việt Nam: thân trắng, sọc chéo xanh dương + đỏ, số hiệu CSB
    box(g, x - 36, y - 5, 72, 18, '#f8fafc', '#334155');
    g.fillStyle = '#0284c7'; g.fillRect(x - 24, y - 4, 10, 16);
    g.fillStyle = '#dc2626'; g.fillRect(x - 13, y - 4, 5, 16);
    // Cabin chỉ huy 2 tầng
    box(g, x - 16, y - 22, 34, 18, '#f1f5f9', '#475569');
    box(g, x - 12, y - 18, 26, 7, '#0f172a', '#020617');
    // Chữ CSB trên mạn tàu
    g.fillStyle = '#0f172a'; g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
    g.fillText('CSB-VN', x + 14, y + 7);
    // Đèn chớp tuần tra xanh-đỏ trên nóc
    const fl = ((t * 7 | 0) % 2) === 0;
    g.fillStyle = alertOn ? (fl ? '#ef4444' : '#3b82f6') : '#38bdf8';
    g.fillRect(x - 2, y - 26, 6, 4);
    g.restore();
  }

  /* --- 5. SỰ CỐ TRÊN BIỂN (VA CHẠM TÀU / XUNG ĐỘT TRÊN BIỂN) --- */
  function triggerSeaIncident(type) {
    const isCol = (type === 'collision');
    seaIncident = {
      type: isCol ? 'collision' : 'conflict',
      title: isCol ? 'Va chạm tàu thuyền ngoài khơi!' : 'Xung đột tranh chấp vùng đánh bắt trên biển!',
      x: SEA_X + 60,
      y: (PIER_TY + 4) * TS,
      reward: isCol ? 95 : 110,
      expireAt: Date.now() + 90000
    };
    snd(520, 0.16, 'triangle', 0.08);
    toast('🚨 [CẢNH SÁT BIỂN] ' + seaIncident.title + ' — Tàu CSB-VN đang tiếp cận, bấm [E] tại Trạm Biển để phối hợp xử lý!');
  }

  function resolveSeaIncident() {
    if (!seaIncident) return;
    const inc = seaIncident;
    seaIncident = null;
    seaSave.csbResolved++;
    saveSea();
    if (window.HAN_WALLET) window.HAN_WALLET.add(inc.reward, 'Phối hợp Cảnh sát biển xử lý: ' + inc.title);
    snd(880, 0.14, 'triangle', 0.09);
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(10, '⚓', '#38bdf8');
    toast('✅ Đã phối hợp cùng Cảnh sát biển Việt Nam xử lý an toàn "' + inc.title + '"! Thưởng +' + inc.reward + ' Xu!');
  }

  /* --- 6. MODAL CÂU CÁ & MODAL TRUNG TÂM BIỂN (TẮM · LƯỚT SÓNG · DU THUYỀN · TÀU CÁ · CSB) --- */
  function openFishingModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'fishing_pier';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const caughtList = Object.entries(seaSave.caught || {}).map(([id, cnt]) => {
      const sp = FISH_SPECIES.find((x) => x.id === id);
      return sp ? (sp.name + ' (×' + cnt + ')') : '';
    }).filter(Boolean).join(', ');

    boxEl.innerHTML =
      '<h3><span>🎣 CẦU CẢNG CÂU CÁ BIỂN ĐÔNG</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:10px">' +
      '<b>🐟 Các loài cá đang bơi dưới cầu cảng:</b>' +
      '<div style="font-size:11.5px;margin-top:4px">' + FISH_SPECIES.map((s) => s.name + ' (' + s.price + ' Xu)').join(' · ') + '</div>' +
      '<div style="font-size:12px;margin-top:6px">Tổng số cá bạn đã câu: <b>' + seaSave.totalFish + '</b>' + (caughtList ? ('<br>Bộ sưu tập: ' + esc(caughtList)) : '') + '</div></div>' +
      '<div class="card" style="margin-top:6px;padding:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      '<button id="fishCastBtn" class="on">🎣 Thả cần câu ngay</button>' +
      '<span id="fishStatus" style="font-size:12px;color:#fde047"></span></div>';

    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    const castBtn = boxEl.querySelector('#fishCastBtn');
    const stEl = boxEl.querySelector('#fishStatus');
    castBtn.onclick = () => {
      castBtn.disabled = true;
      stEl.textContent = '🌊 Đang thả mồi... chờ cá cắn câu...';
      setTimeout(() => {
        // Chọn ngẫu nhiên loài cá theo tỷ lệ thực tế
        const r = Math.random();
        const sp = r < 0.06 ? FISH_SPECIES[6]
          : r < 0.16 ? FISH_SPECIES[4]
          : r < 0.28 ? FISH_SPECIES[5]
          : r < 0.42 ? FISH_SPECIES[3]
          : r < 0.62 ? FISH_SPECIES[2]
          : r < 0.82 ? FISH_SPECIES[1] : FISH_SPECIES[0];

        seaSave.totalFish++;
        seaSave.caught[sp.id] = (seaSave.caught[sp.id] || 0) + 1;
        saveSea();
        if (window.HAN_WALLET) window.HAN_WALLET.add(sp.price, 'Câu được ' + sp.name);
        snd(820, 0.12, 'triangle', 0.09);
        if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(8, '🐟', '#38bdf8');
        toast('🎣 Giật trúng ' + sp.name + ' (' + sp.rarity + ')! Bán tươi nhận +' + sp.price + ' Xu!');
        openFishingModal();
      }, 1400);
    };
  }

  function openBeachHubModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'beach_hub';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const safety = getBeachSafety();
    boxEl.innerHTML =
      '<h3><span>🌊 TRẠM BIỂN · BẢO VỆ BỜ BIỂN & CẢNH SÁT BIỂN</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:9px 10px;border-left:3px solid ' + (safety.safe ? '#22c55e' : '#ef4444') + '">' +
      '<b>' + (safety.safe ? '🟢 CỜ XANH AN TOÀN' : '🔴 CỜ ĐỎ CẤM TẮM BIỂN') + '</b>' +
      '<div style="font-size:12px;margin-top:3px">' + esc(safety.reason) + '</div></div>' +
      '<div class="card" style="margin-top:6px;padding:10px"><b>🏄 Hoạt động trên biển (Hiện tại: ' + esc(seaMode) + ')</b>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
      '<button id="bmSwim" class="on">🏊 Tắm biển (Miễn phí)</button>' +
      '<button id="bmSurf" class="on">🏄 Lướt sóng (20 Xu)</button>' +
      '<button id="bmYacht" class="on">🛥️ Đi Du thuyền (50 Xu)</button>' +
      '<button id="bmFish">🎣 Tới Cầu Cảng Câu Cá</button>' +
      (seaMode !== 'none' ? '<button id="bmShore">🏖️ Lên bờ</button>' : '') +
      '</div></div>' +
      '<div class="card" style="margin-top:6px;padding:10px"><b>🚢 Tàu Đánh Cá & ⚓ Cảnh sát biển Việt Nam (CSB-VN)</b>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
      '<button id="bmFishBoat">🚤 Ra khơi cùng Tàu Đánh Cá (+55 Xu)</button>' +
      '<button id="bmToggleStorm">' + (roughSeaForced ? '☀️ Tắt sóng to / bão thử nghiệm' : '🌊 Thử bật Sóng to (Đội Bảo vệ ra cấm tắm)') + '</button>' +
      (seaIncident
        ? '<button id="bmResolveCsb" class="on">⚓ Phối hợp CSB xử lý: ' + esc(seaIncident.title) + ' (+' + seaIncident.reward + ' Xu)</button>'
        : '<button id="bmDemoCol">🚨 Thử sự cố Va chạm tàu</button><button id="bmDemoConf">🚨 Thử Xung đột trên biển</button>') +
      '</div></div>';

    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#bmSwim').onclick = () => {
      if (!safety.safe) return toast('🔴 Đội Bảo vệ bãi biển: ' + safety.reason);
      seaMode = 'swim'; window.HAN_CIVIC.close();
      toast('🏊 Bạn đã mặc phao xuống tắm biển mát rượi!');
    };
    boxEl.querySelector('#bmSurf').onclick = () => {
      if (!safety.safe) return toast('🔴 Đội Bảo vệ bãi biển: ' + safety.reason);
      if (window.HAN_WALLET && !window.HAN_WALLET.spend(20, 'Thuê ván Lướt sóng Bãi biển')) return;
      seaMode = 'surf'; window.HAN_CIVIC.close();
      toast('🏄 Đang lướt sóng rẽ bọt trắng cực đã!');
    };
    boxEl.querySelector('#bmYacht').onclick = () => {
      if (isStormActive()) return toast('🔴 Sóng bão lớn, Cảng vụ tạm dừng xuất bến Du thuyền để đảm bảo an toàn!');
      if (window.HAN_WALLET && !window.HAN_WALLET.spend(50, 'Vé đi Du thuyền ngắm biển')) return;
      seaMode = 'yacht'; window.HAN_CIVIC.close();
      toast('🛥️ Đang vi vu trên Du thuyền ngắm toàn cảnh bờ biển!');
    };
    boxEl.querySelector('#bmFish').onclick = () => openFishingModal();
    const sh = boxEl.querySelector('#bmShore');
    if (sh) sh.onclick = () => { seaMode = 'none'; window.HAN_CIVIC.close(); toast('🏖️ Bạn đã lên bờ cát an toàn.'); };

    boxEl.querySelector('#bmFishBoat').onclick = () => {
      if (isStormActive()) return toast('🔴 Có bão biển, Tàu đánh cá đã vào bờ tránh trú!');
      if (window.HAN_WALLET) window.HAN_WALLET.add(55, 'Phụ ngư dân kéo lưới trên Tàu đánh cá');
      toast('🚤 Ra khơi kéo lưới đầy khoang cùng Chú Bảy! Nhận công +55 Xu!');
      window.HAN_CIVIC.close();
    };
    boxEl.querySelector('#bmToggleStorm').onclick = () => {
      roughSeaForced = !roughSeaForced;
      if (roughSeaForced && (seaMode === 'swim' || seaMode === 'surf')) {
        seaMode = 'none';
        toast('🔴 Sóng to nổi lên! Đội Bảo vệ bãi biển lập tức mời bạn lên bờ an toàn!');
      }
      openBeachHubModal();
    };
    const rCsb = boxEl.querySelector('#bmResolveCsb');
    if (rCsb) rCsb.onclick = () => { resolveSeaIncident(); openBeachHubModal(); };
    const dCol = boxEl.querySelector('#bmDemoCol');
    if (dCol) dCol.onclick = () => { triggerSeaIncident('collision'); openBeachHubModal(); };
    const dConf = boxEl.querySelector('#bmDemoConf');
    if (dConf) dConf.onclick = () => { triggerSeaIncident('conflict'); openBeachHubModal(); };
  }

  /* --- 7. HOOK ENGINE: VẼ ĐÀN CÁ · TÀU ĐÁNH CÁ · TÀU CSB · ĐỘI BẢO VỆ CỜ ĐỎ · HIỆU ỨNG LƯỚT SÓNG/DU THUYỀN --- */
  registerSeaKinds();

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      if (id !== 'city') seaMode = 'none';
      const r = _ld.call(this, id, ...a);
      placeSeaStructures(this.m);
      return r;
    };
    if (ENGINE.m) placeSeaStructures(ENGINE.m);

    const _upd = ENGINE.update;
    ENGINE.update = function (dt) {
      const r = _upd.call(this, dt);
      // Nếu trời chuyển tối hoặc nổi bão khi người chơi đang tắm/lướt sóng -> Đội Bảo vệ mời lên bờ ngay
      if ((seaMode === 'swim' || seaMode === 'surf') && !getBeachSafety().safe) {
        seaMode = 'none';
        toast('📢 Đội Bảo vệ bãi biển thổi còi: ' + getBeachSafety().reason);
      }
      if (seaIncident && Date.now() >= seaIncident.expireAt) {
        seaIncident = null;
        toast('⚓ Tàu Cảnh sát biển CSB-VN đã hoàn tất xử lý sự cố ngoài khơi.');
      }
      return r;
    };

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
        const ac = KIND[t.o.k].act;
        if (ac === 'open_fishing_pier') { openFishingModal(); return; }
        if (ac === 'open_beach_hub') { openBeachHubModal(); return; }
      }
      return _use.apply(this, arguments);
    };

    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      if (!m || m.id !== 'city') return;
      const vw = (typeof VW === 'number') ? VW : 960;
      const vh = (typeof VH === 'number') ? VH : 600;
      const safety = getBeachSafety();

      // 1. Đàn cá đủ loại bơi dưới nước quanh Cầu Cảng Câu Cá
      if (PIER_TX * TS > cx - 260 && PIER_TX * TS < cx + vw + 260 && PIER_TY * TS > cy - 260 && PIER_TY * TS < cy + vh + 260) {
        L.push({
          y: -1e7,
          ex() {
            for (const f of SWIMMING_FISH) {
              const ang = t * f.spd + f.ph;
              const fx = f.bx + Math.cos(ang) * f.rx;
              const fy = f.by + Math.sin(ang * 1.3) * f.ry;
              const flip = (-Math.sin(ang) < 0);
              drawFish(ctx, fx, fy, f.sp, flip);
            }
          }
        });
      }

      // 2. Tàu Đánh Cá Việt Nam & Tàu Cảnh Sát Biển (CSB-VN) tuần tra ngoài khơi
      if (SEA_X > cx - 320 && SEA_X < cx + vw + 320) {
        const boatY = (PIER_TY - 1.5) * TS + Math.sin(t * 0.45) * 48;
        const csbY = seaIncident ? (seaIncident.y - 26) : ((BEACH_TY + 2.5) * TS + Math.cos(t * 0.35) * 64);
        const csbX = seaIncident ? (seaIncident.x - 18) : (SEA_X + 46);
        L.push({
          y: boatY,
          ex() { drawFishingBoat(ctx, SEA_X + 18, boatY, t); }
        });
        L.push({
          y: csbY,
          ex() { drawCoastGuardShip(ctx, csbX, csbY, t, !!seaIncident); }
        });

        // Vẽ điểm nóng sự cố trên biển (nếu có va chạm/xung đột)
        if (seaIncident) {
          const inc = seaIncident;
          L.push({
            y: inc.y,
            ex() {
              ctx.save();
              ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
              ctx.beginPath(); ctx.arc(rnd(inc.x), rnd(inc.y), 20 + Math.sin(t * 8) * 4, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = '#fde047'; ctx.font = "bold 9px 'Segoe UI',Arial,sans-serif"; ctx.textAlign = 'center';
              ctx.fillText('⚠️ ' + (inc.type === 'collision' ? 'VA CHẠM TÀU' : 'XUNG ĐỘT BIỂN'), rnd(inc.x), rnd(inc.y - 24));
              ctx.restore();
            }
          });
        }
      }

      // 3. Cờ cảnh báo (Cờ Xanh an toàn / Cờ Đỏ cấm tắm khi sóng to, bão hoặc tối) trước Trạm Bảo vệ
      L.push({
        y: (BEACH_TY + 1.2) * TS,
        ex() {
          const fx = rnd((BEACH_TX + 2.2) * TS), fy = rnd((BEACH_TY + 0.6) * TS);
          ctx.fillStyle = '#e2e8f0'; ctx.fillRect(fx, fy - 24, 2, 26);
          ctx.fillStyle = safety.safe ? '#22c55e' : '#dc2626';
          ctx.fillRect(fx + 2, fy - 24, 16, 10);
          if (!safety.safe) {
            ctx.fillStyle = '#fef08a'; ctx.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; ctx.textAlign = 'center';
            ctx.fillText('CẤM TẮM!', fx + 10, fy - 28);
          }
        }
      });

      // 4. Hiệu ứng Tắm biển (phao), Lướt sóng (ván + bọt trắng) & Du thuyền ngay dưới chân người chơi (không che Skin!)
      if (seaMode !== 'none' && ENGINE.p) {
        const px = rnd(ENGINE.p.x), py = rnd(ENGINE.p.y);
        L.push({
          y: py - 2,
          ex() {
            ctx.save();
            if (seaMode === 'swim') {
              ctx.strokeStyle = 'rgba(224,242,254,0.85)'; ctx.lineWidth = 1.6;
              ctx.beginPath(); ctx.ellipse(px, py + 2, 16 + Math.sin(t * 5) * 2, 7, 0, 0, Math.PI * 2); ctx.stroke();
              ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3.5;
              ctx.beginPath(); ctx.ellipse(px, py + 1, 11, 5, 0, 0, Math.PI * 2); ctx.stroke();
            } else if (seaMode === 'surf') {
              // Ván lướt sóng sọc vàng-xanh & vệt bọt trắng
              ctx.fillStyle = 'rgba(255,255,255,0.65)';
              ctx.beginPath(); ctx.ellipse(px - 8, py + 6, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#facc15';
              ctx.beginPath(); ctx.ellipse(px, py + 4, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 1.5; ctx.stroke();
            } else if (seaMode === 'yacht') {
              // Du thuyền trắng-xanh sang trọng dưới chân nhân vật
              ctx.strokeStyle = 'rgba(224,242,254,0.75)'; ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.ellipse(px, py + 8, 34, 11, 0, 0, Math.PI * 2); ctx.stroke();
              box(ctx, px - 26, py - 2, 52, 14, '#f8fafc', '#334155');
              ctx.fillStyle = '#0284c7'; ctx.fillRect(px - 24, py + 7, 48, 3);
            }
            ctx.restore();
          }
        });
      }
    });
  }

  window.HAN_SEA = { openBeach: openBeachHubModal, openFishing: openFishingModal, triggerIncident: triggerSeaIncident, safety: getBeachSafety };
})();
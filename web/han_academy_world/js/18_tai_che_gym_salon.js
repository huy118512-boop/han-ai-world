'use strict';
/* ===== MODULE 18: TRẠM TÁI CHẾ (recycle_station) · NHẶT RÁC → CÂN → ĐỔI XU =====
   Bản Gọn: 3 NPC chạy thuần client (Quản lý kiêm cân · Nhân viên cân/đổi Xu · Lao công môi trường).
   - 8–12 điểm rác ngẫu nhiên ở Đảo Công viên Đom đóm + Bãi biển phía Đông (hồi lại mỗi 2–3 phút thật).
   - [E] nhặt vào túi tạm (tối đa 15 món), trừ nhẹ 2–3 Thể lực qua HAN_VITAL.useWorkEffort.
   - Mang về quầy cân trong recycle_station, đổi Xu theo bảng giá (5–12 Xu/món) qua HAN_WALLET.add.
   - Việc làm thêm dễ: chỉ cần Thẻ Công dân, không phỏng vấn, không thử việc.
   PHẦN 2 (Lượt 3.1 & 3.3): tòa gym_salon (bản Gọn 4 NPC: Quản lý kiêm lễ tân · HLV · 2 Thợ tóc).
   - Phòng Gym: tập 30 Xu → thanh tập 6–8s → buff "Khỏe khoắn" +35% hồi Thể lực trong 10 phút thật.
   - Salon: ngồi ghế 40 Xu → đổi kiểu tóc / màu tóc / phụ kiện (kính, mũ, nơ) trên nhân vật 2D. */
(() => {
  if (window.HAN_RECYCLE) return;

  /* --- 0. HẰNG SỐ & TIỆN ÍCH --- */
  const TS = (typeof T === 'number') ? T : 32;           // kích thước 1 ô (px)
  const MAP_ID = 'recycle_station';
  const BAG_MAX = 15;
  const SPAWN_MIN = 8, SPAWN_MAX = 12;
  const WAVE_MIN_S = 120, WAVE_MAX_S = 180;               // 2–3 phút thật
  const BAG_KEY = 'han_recycle_bag_v1';

  // Bảng giá thu mua (5–12 Xu/món)
  const TYPES = {
    bottle: { id: 'bottle', n: 'Chai nhựa',    price: 6,  kind: 'rc_bottle', col: '#6fa3bd', w: 35 },
    paper:  { id: 'paper',  n: 'Giấy',         price: 5,  kind: 'rc_paper',  col: '#cfc6ae', w: 25 },
    can:    { id: 'can',    n: 'Lon kim loại', price: 9,  kind: 'rc_can',    col: '#9ea5ad', w: 25 },
    glass:  { id: 'glass',  n: 'Thủy tinh',    price: 12, kind: 'rc_glass',  col: '#6f9a74', w: 15 }
  };
  const TYPE_IDS = Object.keys(TYPES);

  // Chọn ô đặt mặt tiền đầu tiên không đè ROAD/WATER và vùng cấm (avoid: [x, y, w, h] theo ô)
  function isSafeSpot(tx, ty, w, h, avoid) {
    const cx = (tx + 0.5) * TS, by = (ty + 1) * TS, x0 = cx - w / 2, y0 = by - h;
    if ((avoid || []).some(([ax, ay, aw, ah]) =>
      x0 < (ax + aw) * TS && x0 + w > ax * TS && y0 < (ay + ah) * TS && by > ay * TS)) return false;
    if (typeof CITY === 'undefined') return true;
    const bad = (x, y) => !!((CITY.isRoad && CITY.isRoad(x, y)) || (CITY.isWater && CITY.isWater(x, y)));
    for (let i = 0; i <= 8; i++) {
      for (let j = 0; j <= 8; j++) {
        if (bad(x0 + 1 + (w - 2) * i / 8, y0 + 1 + (h - 2) * j / 8)) return false;
      }
    }
    return !bad(cx, by + 1.5 * TS); // chỗ đứng khi bước ra cửa
  }
  function safeSpot(name, list, w, h, avoid) {
    const found = list.find(([tx, ty]) => isSafeSpot(tx, ty, w, h, avoid));
    if (!found) console.warn('[HAN] ' + name + ': không có vị trí an toàn, dùng vị trí mặc định', list[0]);
    return found || list[0];
  }

  // Cổng Trạm Tái chế ở Khu rìa Nam (tile), tránh bãi đỗ và chừa mép bản đồ (H = 96)
  const GATE_W = 112, GATE_H = 96;
  const [GATE_TX, GATE_TY] = safeSpot('Trạm Tái chế',
    [[25, 90], [25, 89], [26.5, 90], [26.5, 89], [25, 88], [28, 89]],
    GATE_W, GATE_H, [[17.75, 90.5, 4.4, 3]]);

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const rnd = Math.round;
  const toast = (s) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(s); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  /* --- 1. TÚI RÁC TẠM (lưu localStorage, có try/catch) --- */
  const bag = { bottle: 0, paper: 0, can: 0, glass: 0 };
  const bagCount = () => TYPE_IDS.reduce((s, id) => s + (bag[id] || 0), 0);
  function saveBag() { try { localStorage.setItem(BAG_KEY, JSON.stringify(bag)); } catch (e) { /* bỏ qua */ } }
  function loadBag() {
    try {
      const raw = JSON.parse(localStorage.getItem(BAG_KEY) || 'null');
      if (!raw) return;
      let left = BAG_MAX;
      TYPE_IDS.forEach((id) => {
        const v = Math.max(0, Math.min(left, Math.floor(+raw[id] || 0)));
        bag[id] = v; left -= v;
      });
    } catch (e) { /* bỏ qua */ }
  }
  loadBag();

  /* --- 2. THẺ CÔNG DÂN: việc làm thêm dễ, chỉ cần Thẻ --- */
  function hasCitizenCard() {
    if (window.HAN_CIVIC && typeof window.HAN_CIVIC.getDocs === 'function') {
      try { return !!window.HAN_CIVIC.getDocs().citizenId; } catch (e) { return true; }
    }
    return true; // chưa có hệ thống Hành chính → không chặn
  }
  const NEED_CARD_MSG = 'Cần Thẻ Công dân (cấp miễn phí tại Trung tâm Hành chính) để làm việc nhặt rác.';

  /* --- 3. HÀM VẼ: nét sắc (tọa độ số nguyên), viền mảnh tối hơn ~25%, bóng đổ lệch phải-dưới --- */
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const k = f < 0 ? 0 : 255, a = Math.abs(f);
    r = rnd(r + (k - r) * a); g = rnd(g + (k - g) * a); b = rnd(b + (k - b) * a);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  function box(g, x, y, w, h, fill) {
    x = rnd(x); y = rnd(y); w = rnd(w); h = rnd(h);
    g.fillStyle = fill; g.fillRect(x, y, w, h);
    g.strokeStyle = shade(fill, -0.25);
    g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
  function shadowRect(g, x, y, w, h, dx, dy) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(rnd(x + (dx == null ? 5 : dx)), rnd(y + (dy == null ? 4 : dy)), rnd(w), rnd(h));
  }
  // Vỉa hè lát gạch có mạch vữa
  function pave(g, x, y, w, h) {
    x = rnd(x); y = rnd(y); w = rnd(w); h = rnd(h);
    g.fillStyle = '#b8b1a3'; g.fillRect(x, y, w, h);
    g.fillStyle = '#918b7f';
    for (let yy = 0; yy < h; yy += 6) {
      g.fillRect(x, y + yy, w, 1);
      const off = (yy / 6) % 2 ? 5 : 0;
      const hh = Math.min(6, h - yy);
      for (let xx = off; xx < w; xx += 10) g.fillRect(x + xx, y + yy, 1, hh);
    }
  }
  // Mái tôn có gân sọc
  function roof(g, x, y, w, h, base) {
    box(g, x, y, w, h, base);
    for (let xx = 2; xx < w - 2; xx += 4) {
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(rnd(x + xx), rnd(y + 1), 1, h - 2);
      g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(rnd(x + xx + 2), rnd(y + 1), 1, h - 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(rnd(x + 1), rnd(y + 1), w - 2, 1);
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(rnd(x + 1), rnd(y + h - 2), w - 2, 1);
  }
  // Cửa kính có 2 vệt phản sáng chéo trắng mờ; lit = đèn vàng hắt qua kính (ban đêm)
  function glass(g, x, y, w, h, lit) {
    x = rnd(x); y = rnd(y); w = rnd(w); h = rnd(h);
    box(g, x, y, w, h, lit ? '#e3c882' : '#8fb2c0');
    g.save();
    g.beginPath(); g.rect(x + 1, y + 1, w - 2, h - 2); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 2;
    const run = rnd(h * 0.6);
    [rnd(w * 0.28), rnd(w * 0.28) + 7].forEach((o) => {
      g.beginPath(); g.moveTo(x + o, y + h); g.lineTo(x + o + run, y); g.stroke();
    });
    g.restore();
  }
  const isNight = () => {
    try { return typeof LIGHTING !== 'undefined' && LIGHTING.eff && LIGHTING.eff() === 'night'; } catch (e) { return false; }
  };
  function glow(g, cx, cy, r, rgb, a) {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(rnd(cx - r), rnd(cy - r), r * 2, r * 2);
  }
  const FONT = "'Segoe UI',Roboto,Arial,sans-serif";

  /* --- 4. ĐĂNG KÝ KIND: cổng, 4 loại rác, quầy cân, bảng giá, thùng phân loại, kiện, xe đẩy --- */
  function registerKinds() {
    if (typeof KIND === 'undefined') return;

    // Cổng/tòa nhỏ Trạm Tái chế ở Khu rìa Nam (vẽ động để đổi sáng/tối)
    KIND.rc_gate = {
      w: GATE_W, h: GATE_H, dyn: 1,
      cols: (ob) => [
        [ob.x - 52, ob.y - 40, ob.x - 22, ob.y - 16],   // cánh trái
        [ob.x + 22, ob.y - 40, ob.x + 52, ob.y - 16],   // cánh phải (chừa lối vào giữa)
        [ob.x - 52, ob.y - 68, ob.x + 52, ob.y - 40]    // phần thân phía sau
      ],
      d(g, o, t) {
        const night = isNight();
        g.save();
        g.translate(4, 0);                               // căn giữa cổng theo tâm vật thể
        pave(g, 0, 80, 104, 16);                         // vỉa hè lát gạch trước cửa
        shadowRect(g, 4, 28, 96, 52, 7, 5);              // bóng đổ lệch phải-dưới
        box(g, 4, 28, 96, 52, '#a4a8a2');                // thân nhà
        box(g, 4, 66, 96, 14, '#7f8781');                // chân tường
        roof(g, 0, 12, 104, 18, '#587468');              // mái tôn
        if (night) {
          glow(g, 52, 41, 46, '110,255,190', 0.2);      // hắt sáng hộp đèn
          glow(g, 52, 88, 44, '255,214,120', 0.26);      // đèn vàng hắt ra vỉa hè
        }
        box(g, 26, 33, 52, 14, night ? '#3f9f6f' : '#2e7a58'); // hộp đèn biển hiệu
        g.fillStyle = night ? '#f2fff7' : '#e4f1e9';
        g.font = 'bold 7px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('TRẠM TÁI CHẾ', 52, 40);
        glass(g, 10, 51, 22, 15, night);                 // cửa sổ trái
        glass(g, 72, 51, 22, 15, night);                 // cửa sổ phải
        glass(g, 40, 50, 24, 30, night);                 // cửa kính đôi
        g.fillStyle = '#3d4348'; g.fillRect(52, 51, 1, 28);
        g.fillStyle = '#d7d9db'; g.fillRect(49, 64, 2, 6); g.fillRect(55, 64, 2, 6);
        g.restore();
      }
    };

    // 4 loại rác ngoài trời (có điểm lấp lánh nhẹ để dễ thấy)
    const sparkle = (g, t, o, x, y) => {
      const a = 0.22 + 0.2 * Math.sin((t || 0) * 3 + (o ? o.x * 0.05 : 0));
      g.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
      g.fillRect(rnd(x), rnd(y - 1), 1, 3); g.fillRect(rnd(x - 1), rnd(y), 3, 1);
    };
    const trashBase = { w: 24, h: 20, dyn: 1, act: 'recycle_pick' };
    KIND.rc_bottle = Object.assign({}, trashBase, {
      lab: 'Nhặt chai nhựa',
      d(g, o, t) {
        shadowRect(g, 5, 11, 14, 6, 2, 2);
        box(g, 5, 11, 14, 6, '#a9cbd8');
        box(g, 19, 12, 3, 4, '#3b6f93');
        g.fillStyle = '#e6e9ec'; g.fillRect(9, 12, 5, 4);
        sparkle(g, t, o, 18, 8);
      }
    });
    KIND.rc_paper = Object.assign({}, trashBase, {
      lab: 'Nhặt giấy',
      d(g, o, t) {
        shadowRect(g, 6, 9, 12, 8, 2, 2);
        box(g, 6, 9, 12, 8, '#e8e2d2');
        box(g, 9, 6, 10, 8, '#efe9da');
        g.fillStyle = '#c4bda7'; g.fillRect(11, 9, 6, 1); g.fillRect(11, 11, 5, 1);
        sparkle(g, t, o, 19, 6);
      }
    });
    KIND.rc_can = Object.assign({}, trashBase, {
      lab: 'Nhặt lon kim loại',
      d(g, o, t) {
        shadowRect(g, 8, 6, 8, 11, 2, 2);
        box(g, 8, 6, 8, 11, '#b5b9bc');
        g.fillStyle = '#a2473f'; g.fillRect(9, 10, 6, 3);
        g.fillStyle = '#d8dbde'; g.fillRect(9, 7, 6, 1);
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(10, 7, 1, 9);
        sparkle(g, t, o, 18, 6);
      }
    });
    KIND.rc_glass = Object.assign({}, trashBase, {
      lab: 'Nhặt chai thủy tinh',
      d(g, o, t) {
        shadowRect(g, 8, 8, 7, 9, 2, 2);
        box(g, 8, 8, 7, 9, '#6f9a74');
        box(g, 10, 3, 3, 5, '#5c8662');
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(9, 9, 1, 7);
        sparkle(g, t, o, 17, 6);
      }
    });

    // Quầy cân trong trạm (mở modal đổi Xu)
    KIND.rc_scale = {
      w: 112, h: 66, col: [50, 12], lt: [0, -34, 90, 0.4],
      act: 'open_recycle', lab: 'Quầy cân · Đổi rác lấy Xu',
      d(g) {
        shadowRect(g, 4, 22, 100, 40, 6, 4);
        box(g, 4, 22, 100, 40, '#6e7882');               // thân quầy thép
        box(g, 2, 16, 104, 8, '#c8cbcf');                // mặt quầy
        g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(4, 17, 100, 1);
        for (let x = 10; x < 98; x += 18) box(g, x, 32, 14, 22, '#5d6670');
        // bàn cân
        box(g, 8, 8, 34, 9, '#8d949c');
        g.fillStyle = '#6d747b'; for (let x = 11; x < 40; x += 6) g.fillRect(x, 10, 1, 5);
        // màn hình hiển thị
        box(g, 52, 2, 26, 15, '#2b3138');
        g.fillStyle = '#9fd9ac'; g.font = 'bold 8px ' + FONT; g.textAlign = 'center';
        g.fillText('0.0 kg', 65, 13);
        // khay Xu
        box(g, 86, 10, 16, 7, '#c9a24a');
        g.fillStyle = '#e8cb7a'; g.fillRect(89, 12, 4, 2); g.fillRect(95, 12, 4, 2);
        g.textAlign = 'left';
      }
    };

    // Bảng giá thu mua
    KIND.rc_board = {
      w: 64, h: 74, col: [24, 8], act: 'open_recycle', lab: 'Xem bảng giá thu mua',
      d(g) {
        shadowRect(g, 4, 6, 56, 56, 5, 4);
        box(g, 4, 6, 56, 56, '#8a6a46');
        box(g, 8, 10, 48, 48, '#2f4a3f');
        g.fillStyle = '#e9efe9'; g.font = 'bold 7px ' + FONT; g.textAlign = 'center';
        g.fillText('BẢNG GIÁ', 32, 20);
        g.font = '6.5px ' + FONT; g.textAlign = 'left';
        TYPE_IDS.forEach((id, i) => {
          g.fillStyle = TYPES[id].col; g.fillRect(12, 25 + i * 9, 4, 4);
          g.fillStyle = '#dfe7df'; g.fillText(TYPES[id].n, 19, 29 + i * 9);
          g.textAlign = 'right'; g.fillText(String(TYPES[id].price), 52, 29 + i * 9); g.textAlign = 'left';
        });
        g.fillStyle = '#6b5236'; g.fillRect(14, 62, 4, 10); g.fillRect(46, 62, 4, 10);
      }
    };

    // Thùng phân loại (màu + nhãn theo o.t / o.c)
    KIND.rc_bin = {
      w: 38, h: 46, col: [15, 7],
      d(g, o) {
        const c = (o.o && o.o.c) || '#6f8fa8', tx = (o.o && o.o.t) || '';
        shadowRect(g, 5, 14, 28, 30, 4, 3);
        box(g, 5, 14, 28, 30, c);
        box(g, 3, 9, 32, 7, shade(c, -0.12));
        g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(6, 17, 2, 24);
        box(g, 11, 22, 16, 10, '#e9ece9');
        g.fillStyle = '#2a3036'; g.font = 'bold 5.5px ' + FONT; g.textAlign = 'center';
        g.fillText(tx, 19, 29);
        g.fillStyle = '#2a2d31'; g.fillRect(8, 44, 4, 2); g.fillRect(26, 44, 4, 2);
        g.textAlign = 'left';
      }
    };

    // Kiện rác ép (trang trí)
    KIND.rc_bale = {
      w: 44, h: 40, col: [18, 8],
      d(g, o) {
        const c = (o.o && o.o.c) || '#bfae85';
        shadowRect(g, 4, 8, 36, 30, 5, 3);
        box(g, 4, 8, 36, 30, c);
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(5, 9, 34, 4);
        g.fillStyle = '#4f5962'; g.fillRect(12, 8, 2, 30); g.fillRect(30, 8, 2, 30);
        g.fillStyle = 'rgba(0,0,0,0.14)'; for (let y = 16; y < 36; y += 5) g.fillRect(5, y, 34, 1);
      }
    };

    // Xe đẩy (trang trí)
    KIND.rc_cart = {
      w: 44, h: 30, col: [16, 6],
      d(g) {
        shadowRect(g, 4, 8, 34, 16, 4, 3);
        box(g, 4, 8, 34, 16, '#6b7b86');
        g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(5, 9, 32, 2);
        box(g, 36, 4, 3, 14, '#4e5963');
        g.fillStyle = '#25282c'; g.fillRect(9, 24, 5, 4); g.fillRect(28, 24, 5, 4);
      }
    };
  }

  /* --- 5. KHÔNG GIAN BÊN TRONG recycle_station (24×18) + 3 NPC + CỔNG NGOÀI THÀNH PHỐ --- */
  const CITY_EXIT = [GATE_TX + 0.5, GATE_TY + 1 + 1.5]; // đứng dưới vùng cửa

  function buildStation() {
    if (typeof MAPS === 'undefined') return;

    MAPS.recycle_station = {
      n: 'Trạm Tái chế Thành phố',
      w: 24,
      h: 18,
      sp: [12, 15.6],
      rk: null,
      base: 'h',
      fill: [
        ['o', 1, 3, 22, 13],     // sân xưởng lát bê tông
        ['fc', 1, 3, 10, 5],     // khu cân & văn phòng (gạch sạch)
        ['u', 9, 16, 6, 2]       // thảm chùi chân cửa
      ],
      obj: [
        // Quầy cân + bảng giá
        ['rc_scale', 5, 7],
        ['rc_board', 11.2, 6],
        ['clock', 9.5, 2.2],
        // 4 thùng phân loại
        ['rc_bin', 9, 10, { c: '#c2a23a', t: 'NHỰA' }],
        ['rc_bin', 12, 10, { c: '#4f7fa8', t: 'GIẤY' }],
        ['rc_bin', 15, 10, { c: '#7d858c', t: 'KIM LOẠI' }],
        ['rc_bin', 18, 10, { c: '#4f8a63', t: 'THỦY TINH' }],
        // Kiện ép + xe đẩy
        ['rc_bale', 20.4, 6, { c: '#bfae85' }],
        ['rc_bale', 20.4, 8, { c: '#8aa6b8' }],
        ['rc_cart', 15.5, 6.5],
        ['plant', 1.6, 15], ['plant', 22.4, 15],
        ['lantern', 3.2, 3.4], ['lantern', 18.5, 3.4]
      ],
      door: [[10, 16.3, 4, 1.5, 'city', CITY_EXIT[0], CITY_EXIT[1], 'Ra Khu rìa Nam']],
      npc: [
        {
          n: 'Quản lý Bình', x: 4.4, y: 5.9,
          say: [
            'Trạm mình thu mua chai nhựa, giấy, lon và thủy tinh nhé.',
            'Nhặt rác ở Đảo Đom đóm với Bãi biển, mang về đây cân là có Xu.',
            'Mỗi lần mang tối đa 15 món thôi, nhớ phân loại cho gọn.'
          ],
          hair: '#2b2a30', shirt: '#2f7d57', pants: '#3b4550'
        },
        {
          n: 'Chị Hà (cân & đổi Xu)', x: 6.8, y: 5.9,
          say: [
            'Lại quầy bấm [E] để đổi rác lấy Xu nha.',
            'Thủy tinh giá cao nhất, 12 Xu một chai.',
            'Giấy 5, chai nhựa 6, lon kim loại 9, thủy tinh 12.'
          ],
          hair: '#5a3a2a', shirt: '#e4e7ea', pants: '#3b4550'
        },
        {
          n: 'Chú Sơn (lao công)',
          x: 8, y: 13.4,
          rt: [[8, 13.4], [20, 13.4], [20, 15], [8, 15]], pp: 0, rd: 1, sp: 18,
          say: [
            'Giữ môi trường sạch là việc của cả thành phố đó.',
            'Rác nào cũng có chỗ của nó, bỏ đúng thùng nghen.'
          ],
          hair: '#6b6b6b', shirt: '#4d7a8c', pants: '#444b52'
        }
      ]
    };

    // Cổng ở Khu rìa Nam (một lần): vật thể + cửa vào
    if (MAPS.city && Array.isArray(MAPS.city.obj) && !MAPS.city._rcGate) {
      MAPS.city._rcGate = 1;
      MAPS.city.obj.push(['rc_gate', GATE_TX, GATE_TY]);
      MAPS.city.door.push([
        (GATE_TX + 0.5) - 24 / TS, (GATE_TY + 1) - 6 / TS, 48 / TS, 28 / TS,
        MAP_ID, MAPS.recycle_station.sp[0], MAPS.recycle_station.sp[1], 'Trạm Tái chế'
      ]);
      // Nếu thành phố đã nạp xong trước khi module này chạy → thêm trực tiếp vào map đang chạy
      if (typeof ENGINE !== 'undefined' && ENGINE.m && ENGINE.m.id === 'city' && KIND.rc_gate) {
        const K = KIND.rc_gate;
        const ob = { k: 'rc_gate', x: (GATE_TX + 0.5) * TS, y: (GATE_TY + 1) * TS, o: {}, w: K.w, h: K.h };
        ENGINE.m.objs.push(ob);
        K.cols(ob).forEach((c) => ENGINE.m.sol.push(c));
        ENGINE.m.doors.push({
          x: ob.x - 24, y: ob.y - 6, w: 48, h: 28,
          to: MAP_ID, sx: MAPS.recycle_station.sp[0], sy: MAPS.recycle_station.sp[1], l: 'Trạm Tái chế'
        });
      }
    }

    // Điểm dịch chuyển trên Bản đồ Thế giới [M]
    try {
      if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
        if (!WMAP._z.some((z) => z.id === MAP_ID)) {
          const MW = 380, MH = 240, tx = GATE_TX + 0.5, ty = GATE_TY;
          const x = tx / GEO.W * MW, y = ty / GEO.H * MH;
          WMAP._z.push({
            id: MAP_ID, open: 1,
            to: ['city', CITY_EXIT[0], CITY_EXIT[1]],
            l: 'Trạm Tái chế', s: 'Tái chế', gp: 'Khu rìa Nam',
            tx, ty, col: '#2e7a58',
            d: 'Nhặt rác ở Đảo Đom đóm và Bãi biển, mang về quầy cân đổi Xu (5–12 Xu/món).',
            x, y, hv: 0, rc: [x - 20, y - 16, 40, 32]
          });
        }
      }
    } catch (e) { /* không chặn game nếu bản đồ thế giới khác cấu trúc */ }
  }

  /* --- 6. ĐIỂM RÁC NGẪU NHIÊN (chỉ sinh khi đang ở map city để kiểm tra va chạm đúng) --- */
  const spots = [];            // {id, type, zone, x, y}  (x,y = tọa độ chân vật thể, px)
  const liveObjs = new Map();  // id -> vật thể trong ENGINE.m.objs
  let uid = 0, inited = false, nextWaveAt = 0, pathCv = null;

  function pathCtx() {
    if (!pathCv) { pathCv = document.createElement('canvas'); pathCv.width = pathCv.height = 2; }
    return pathCv.getContext('2d');
  }
  const inIsland = (tx, ty) => { const g = pathCtx(); GEO.islandPath(g, 1); return g.isPointInPath(tx, ty); };
  const inSand = (tx, ty) => { const g = pathCtx(); GEO.sandPath(g, 1); return g.isPointInPath(tx, ty); };

  function pickType() {
    let r = Math.random() * TYPE_IDS.reduce((s, id) => s + TYPES[id].w, 0);
    for (const id of TYPE_IDS) { r -= TYPES[id].w; if (r <= 0) return id; }
    return TYPE_IDS[0];
  }

  function sampleZone(zone) {
    const m = ENGINE.m;
    for (let i = 0; i < 40; i++) {
      let tx, ty;
      if (zone === 'island') {
        tx = 56 + Math.random() * 11; ty = 61 + Math.random() * 15.5;
        if (!(inIsland(tx, ty) && inIsland(tx - 0.8, ty) && inIsland(tx + 0.8, ty) &&
              inIsland(tx, ty - 0.8) && inIsland(tx, ty + 0.8))) continue;
      } else {
        ty = 5 + Math.random() * 84; tx = 101.5 + Math.random() * 7.5;
        if (!inSand(tx, ty) || tx > GEO.seaEdgeX(ty) - 1.8) continue;
      }
      const px = rnd(tx * TS), py = rnd(ty * TS);
      if (CITY.isRoad(px, py) || CITY.isWater(px, py)) continue;
      if (ENGINE.hit(px, py)) continue;
      let ok = true;
      for (const o of m.objs) { if (Math.abs(o.x - px) < 28 && Math.abs(o.y - py) < 24) { ok = false; break; } }
      if (!ok) continue;
      for (const s of spots) { if (Math.hypot(s.x - px, s.y - py) < 40) { ok = false; break; } }
      if (!ok) continue;
      return { x: px, y: py };
    }
    return null;
  }

  function addLive(spot) {
    const m = ENGINE.m;
    if (!m || m.id !== 'city') return;
    const K = KIND[TYPES[spot.type].kind];
    const ob = { k: TYPES[spot.type].kind, x: spot.x, y: spot.y, o: { rc: 1, id: spot.id }, w: K.w, h: K.h };
    m.objs.push(ob);
    liveObjs.set(spot.id, ob);
  }
  function removeLive(id) {
    const ob = liveObjs.get(id);
    liveObjs.delete(id);
    const m = ENGINE.m;
    if (ob && m && m.objs) { const i = m.objs.indexOf(ob); if (i >= 0) m.objs.splice(i, 1); }
  }
  function injectAll() { // sau mỗi lần nạp map city
    liveObjs.clear();
    spots.forEach(addLive);
  }

  function spawnOne(zone) {
    const pos = sampleZone(zone);
    if (!pos) return false;
    const spot = { id: ++uid, type: pickType(), zone, x: pos.x, y: pos.y };
    spots.push(spot); addLive(spot);
    return true;
  }
  function fillTo(target) {
    const count = (z) => spots.filter((s) => s.zone === z).length;
    let guard = 40;
    while (spots.length < target && guard-- > 0) {
      const a = count('island'), b = count('beach');
      const first = a < b ? 'island' : (b < a ? 'beach' : (Math.random() < 0.5 ? 'island' : 'beach'));
      const second = first === 'island' ? 'beach' : 'island';
      if (!spawnOne(first) && !spawnOne(second)) break;
    }
  }
  function scheduleWave() { nextWaveAt = Date.now() + randInt(WAVE_MIN_S, WAVE_MAX_S) * 1000; }
  function maybeWave(force) {
    if (!ENGINE.m || ENGINE.m.id !== 'city') return;
    if (!inited) { inited = true; scheduleWave(); fillTo(randInt(SPAWN_MIN, SPAWN_MAX)); return; }
    if (force || Date.now() >= nextWaveAt) { scheduleWave(); fillTo(randInt(SPAWN_MIN, SPAWN_MAX)); }
  }

  /* --- 7. NHẶT RÁC [E] --- */
  function pickTrash(ob) {
    if (!hasCitizenCard()) { toast(NEED_CARD_MSG); return; }
    const id = ob && ob.o && ob.o.id;
    const spot = spots.find((s) => s.id === id);
    if (!spot) { // vật thể cũ không còn trong dữ liệu → gỡ khỏi map để khỏi chặn tương tác
      const m = ENGINE.m, i = m && m.objs ? m.objs.indexOf(ob) : -1;
      if (i >= 0) m.objs.splice(i, 1);
      return;
    }
    if (bagCount() >= BAG_MAX) { toast('Túi rác đã đầy (' + BAG_MAX + '/' + BAG_MAX + '). Mang về Trạm Tái chế để đổi Xu.'); return; }
    if (window.HAN_VITAL && typeof window.HAN_VITAL.canWork === 'function') {
      const chk = window.HAN_VITAL.canWork();
      if (chk && chk.ok === false) { toast(chk.reason || 'Bạn chưa đủ sức để làm việc.'); return; }
    }
    bag[spot.type] = (bag[spot.type] || 0) + 1;
    saveBag();
    spots.splice(spots.indexOf(spot), 1);
    removeLive(spot.id);
    if (window.HAN_VITAL && typeof window.HAN_VITAL.useWorkEffort === 'function') {
      window.HAN_VITAL.useWorkEffort({ stamina: +(2 + Math.random()).toFixed(1) });
    }
    snd(520, 0.06, 'triangle', 0.05);
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(3, '+', '#9fd9ac');
    toast('Nhặt được ' + TYPES[spot.type].n.toLowerCase() + ' · Túi ' + bagCount() + '/' + BAG_MAX);
  }

  /* --- 8. ĐỔI XU Ở QUẦY CÂN --- */
  function sell(typeId) { // typeId = null → đổi tất cả
    if (!hasCitizenCard()) { toast(NEED_CARD_MSG); return; }
    const W = window.HAN_WALLET;
    if (!W || typeof W.add !== 'function') { toast('Ví Xu chưa sẵn sàng, thử lại sau.'); return; }
    const ids = typeId ? [typeId] : TYPE_IDS;
    let total = 0, n = 0;
    ids.forEach((id) => { const c = bag[id] || 0; total += c * TYPES[id].price; n += c; });
    if (!n) { toast('Túi rác đang trống.'); return; }
    const r = W.add(total, 'Đổi rác tái chế');
    if (r === false) { toast('Chưa cộng được Xu, thử lại sau.'); return; }
    ids.forEach((id) => { bag[id] = 0; });
    saveBag();
    snd(740, 0.08, 'sine', 0.07);
    toast('Đã đổi ' + n + ' món · +' + fmtXu(total));
    renderModal();
  }

  /* --- 9. MODAL QUẦY CÂN (trên khung #civic chuẩn, giao diện gọn) --- */
  const css = document.createElement('style');
  css.id = 'hanRecycleStyles';
  css.textContent = `
    #civic:has(> .rc-root){background:#171d22;border:1px solid #33414b;border-radius:12px;box-shadow:0 18px 46px rgba(0,0,0,.55);padding:16px 18px;width:min(520px,94vw)}
    #civic .rc-root{color:#e6ebef;font-size:13px;line-height:1.45}
    #civic .rc-root .rc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:12px;border-bottom:1px solid #2b363e}
    #civic .rc-root .rc-title{font-size:17px;font-weight:700;color:#f1f5f7}
    #civic .rc-root .rc-sub{font-size:11.5px;color:#8fa0ab;margin-top:2px}
    #civic .rc-root .rc-btn{padding:6px 11px;border-radius:6px;border:1px solid #3a4852;background:#26323a;color:#e6ebef;font-size:12px;cursor:pointer}
    #civic .rc-root .rc-btn:hover:not(:disabled){background:#2e3d46}
    #civic .rc-root .rc-btn:disabled{opacity:.4;cursor:default}
    #civic .rc-root .rc-btn.pri{background:#2f7d57;border-color:#3f9a6e;color:#fff;font-weight:600}
    #civic .rc-root .rc-btn.pri:hover:not(:disabled){background:#37906a}
    #civic .rc-root .rc-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
    #civic .rc-root .rc-stat{background:#1f272d;border:1px solid #2b363e;border-radius:8px;padding:8px 10px}
    #civic .rc-root .rc-stat span{display:block;font-size:11px;color:#8fa0ab}
    #civic .rc-root .rc-stat b{font-size:15px;color:#f1f5f7;font-variant-numeric:tabular-nums}
    #civic .rc-root .rc-bar{height:4px;border-radius:2px;background:#2b363e;margin-top:6px;overflow:hidden}
    #civic .rc-root .rc-bar i{display:block;height:100%;background:#4fae83}
    #civic .rc-root .rc-list{border:1px solid #2b363e;border-radius:8px;overflow:hidden}
    #civic .rc-root .rc-row{display:grid;grid-template-columns:1fr 52px 40px 68px 60px;align-items:center;gap:8px;padding:9px 10px;font-size:12.5px;font-variant-numeric:tabular-nums}
    #civic .rc-root .rc-row+.rc-row{border-top:1px solid #2b363e}
    #civic .rc-root .rc-row.hd{font-size:11px;color:#8fa0ab;background:#1b2227}
    #civic .rc-root .rc-row .r{text-align:right}
    #civic .rc-root .rc-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px}
    #civic .rc-root .rc-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px}
    #civic .rc-root .rc-total span{display:block;font-size:11px;color:#8fa0ab}
    #civic .rc-root .rc-total b{font-size:18px;color:#f1f5f7;font-variant-numeric:tabular-nums}
    #civic .rc-root .rc-note{margin-top:10px;font-size:11.5px;color:#8fa0ab}
    #civic .rc-root .rc-warn{background:#2a2420;border:1px solid #5a4630;color:#e9cf9d;border-radius:8px;padding:8px 10px;font-size:12px;margin-top:12px}
    @media (max-width:420px){#civic .rc-root .rc-row{grid-template-columns:1fr 44px 34px 58px 54px;gap:6px;padding:8px}}
  `;
  document.head.appendChild(css);

  function closeCivic() {
    if (window.HAN_CIVIC && typeof window.HAN_CIVIC.close === 'function') window.HAN_CIVIC.close();
    else { const b = document.getElementById('civic'); if (b) b.style.display = 'none'; }
  }

  function renderModal() {
    const box = document.getElementById('civic');
    if (!box || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'recycle';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const cnt = bagCount();
    let total = 0;
    TYPE_IDS.forEach((id) => { total += (bag[id] || 0) * TYPES[id].price; });

    let h =
      '<div class="rc-root">' +
        '<div class="rc-head">' +
          '<div><div class="rc-title">Trạm Tái chế</div>' +
          '<div class="rc-sub">Quầy cân · Đổi rác lấy Xu</div></div>' +
          '<button id="cvX" class="rc-btn">Đóng</button>' +
        '</div>' +
        '<div class="rc-stats">' +
          '<div class="rc-stat"><span>Ví Xu</span><b>' + esc(fmtXu(xu)) + '</b></div>' +
          '<div class="rc-stat"><span>Túi rác</span><b>' + cnt + ' / ' + BAG_MAX + '</b>' +
            '<div class="rc-bar"><i style="width:' + Math.round(cnt / BAG_MAX * 100) + '%"></i></div></div>' +
        '</div>' +
        '<div class="rc-list">' +
          '<div class="rc-row hd"><span>Loại</span><span class="r">Giá</span><span class="r">SL</span><span class="r">Thành tiền</span><span></span></div>';

    TYPE_IDS.forEach((id) => {
      const t = TYPES[id], c = bag[id] || 0;
      h +=
        '<div class="rc-row">' +
          '<span><i class="rc-dot" style="background:' + t.col + '"></i>' + esc(t.n) + '</span>' +
          '<span class="r">' + t.price + '</span>' +
          '<span class="r">' + c + '</span>' +
          '<span class="r">' + (c * t.price) + '</span>' +
          '<button class="rc-btn" data-sell="' + id + '"' + (c ? '' : ' disabled') + '>Đổi</button>' +
        '</div>';
    });

    h +=
        '</div>' +
        '<div class="rc-foot">' +
          '<div class="rc-total"><span>Tổng nhận được</span><b>' + esc(fmtXu(total)) + '</b></div>' +
          '<button id="rcSellAll" class="rc-btn pri"' + (cnt ? '' : ' disabled') + '>Đổi tất cả</button>' +
        '</div>';

    if (!hasCitizenCard()) h += '<div class="rc-warn">' + esc(NEED_CARD_MSG) + '</div>';

    h +=
        '<div class="rc-note">Nhặt rác ở Đảo Công viên Đom đóm và Bãi biển phía Đông. ' +
        'Mỗi món nhặt tốn 2–3 Thể lực. Rác mới xuất hiện lại sau mỗi 2–3 phút.</div>' +
      '</div>';

    box.innerHTML = h;
    box.style.display = 'block';

    const x = box.querySelector('#cvX');
    if (x) x.onclick = closeCivic;
    const all = box.querySelector('#rcSellAll');
    if (all) all.onclick = () => sell(null);
    box.querySelectorAll('[data-sell]').forEach((b) => { b.onclick = () => sell(b.dataset.sell); });
  }

  /* --- 10. KHỞI TẠO & GẮN HOOK VÀO ENGINE (LOAD · UPDATE · USE) --- */
  registerKinds();
  buildStation();

  if (typeof ENGINE !== 'undefined' && ENGINE.m && ENGINE.m.id === 'city') { maybeWave(); }

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.load === 'function') {
    const _origLoad = ENGINE.load;
    ENGINE.load = function(id, ...args) {
      const r = _origLoad.call(this, id, ...args);
      if (id === 'city') {
        liveObjs.clear();
        if (!inited) maybeWave();            // lần đầu: sinh rác
        else { injectAll(); maybeWave(); }   // các lần sau: dựng lại + hồi rác nếu đã tới giờ
      }
      return r;
    };
  }

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.update === 'function') {
    const _origUpdate = ENGINE.update;
    ENGINE.update = function(dt) {
      const r = _origUpdate.call(this, dt);
      if (this.m && this.m.id === 'city') maybeWave();
      return r;
    };
  }

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.use === 'function') {
    const _origUse = ENGINE.use;
    ENGINE.use = function() {
      const p = this.p;
      if (p && !p.sit && typeof this.tg === 'function') {
        const t = this.tg();
        if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
          const ac = KIND[t.o.k].act;
          if (ac === 'recycle_pick') { pickTrash(t.o); return; }
          if (ac === 'open_recycle') { renderModal(); return; }
        }
      }
      return _origUse.apply(this, arguments);
    };
  }

  /* ===== PHẦN 2 · PHÒNG GYM & SALON (tòa gym_salon · bản Gọn 4 NPC chạy client) ===== */
  const GS_ID = 'gym_salon'; // id map nội thất của tòa Gym & Salon
  const GS_W = 176, GS_H = 112; // kích thước khung mặt tiền (px)
  // Phía Tây Đại lộ Ven Sông: giữa garage_hq (mép phải ~36.7) và vỉa hè ROAD 0 (~43.2)
  const [GS_TX, GS_TY] = safeSpot('Gym & Salon',
    [[39.5, 73], [39.25, 73], [39, 73], [39.5, 72], [39.5, 74], [39, 71]], GS_W, GS_H);
  const GS_EXIT = [GS_TX + 0.5, GS_TY + 2.5]; // chỗ đứng khi bước ra khỏi cửa tòa nhà
  const GYM_COST = 30, SALON_COST = 40; // giá tập Gym / cắt tóc Salon (Xu)
  const GYM_MIN_MS = 6000, GYM_MAX_MS = 8000; // thời gian chạy thanh tập: 6–8 giây
  const BUFF_MS = 10 * 60 * 1000; // buff Khỏe khoắn kéo dài 10 phút thật
  const BUFF_BONUS = 0.35; // +35% tốc độ hồi Thể lực khi có buff
  const BUFF_KEY = 'han_gym_buff_v1', LOOK_KEY = 'han_salon_look_v1'; // khóa lưu localStorage
  const rng = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }; // random có hạt giống để họa tiết sàn luôn giống nhau

  /* --- 12. ADAPTER CHỈ SỐ SINH LÝ (đọc/ghi Thể lực, Độ no an toàn, không có thì bỏ qua) --- */
  const VKEYS = { stamina: ['stamina', 'energy', 'sta'], satiety: ['satiety', 'fullness', 'food', 'hunger'] }; // tên trường có thể gặp trong 15_sinh_ly_nguoi_choi.js
  function vitalObj() { // lấy đối tượng chỉ số đang sống của người chơi
    const V = window.HAN_VITAL; // module sinh lý
    if (!V) return null; // chưa có module → bỏ qua
    try { // phòng module trả lỗi
      const s = V.state || V.stats || V.data || (typeof V.get === 'function' ? V.get() : null); // thử các chỗ chứa chỉ số
      return (s && typeof s === 'object') ? s : null; // chỉ nhận object
    } catch (e) { return null; } // lỗi thì coi như không có
  }
  function vitalKey(s, k) { return VKEYS[k].find((n) => typeof s[n] === 'number') || null; } // tìm tên trường số thật sự tồn tại
  function vitalGet(k) { const s = vitalObj(); const key = s && vitalKey(s, k); return key ? s[key] : null; } // đọc 1 chỉ số (null nếu không đọc được)
  function vitalAdd(k, d) { // cộng/trừ 1 chỉ số, trả true nếu ghi thành công
    const s = vitalObj(); const key = s && vitalKey(s, k); // lấy đối tượng + tên trường
    if (!key) return false; // không tìm thấy trường
    const want = Math.max(0, Math.min(100, s[key] + d)); // giá trị mong muốn, kẹp 0–100
    s[key] = want; // ghi trực tiếp
    return s[key] === want; // kiểm tra ghi có "ăn" không (tránh bản sao)
  }

  /* --- 13. BUFF "KHỎE KHOẮN": lưu mốc hết hạn, icon HUD, hook hồi Thể lực --- */
  let buffUntil = 0; // mốc hết buff (ms epoch)
  try { buffUntil = +localStorage.getItem(BUFF_KEY) || 0; } catch (e) { buffUntil = 0; } // đọc buff đã lưu từ lần chơi trước
  const buffLeft = () => Math.max(0, buffUntil - Date.now()); // ms còn lại của buff
  const buffOn = () => buffLeft() > 0; // buff có đang bật không
  function giveBuff() { // cấp (hoặc làm mới) buff 10 phút
    buffUntil = Date.now() + BUFF_MS; // đặt mốc hết hạn mới
    try { localStorage.setItem(BUFF_KEY, String(buffUntil)); } catch (e) { /* bỏ qua */ } // lưu lại để F5 không mất
    refreshHud(); // cập nhật icon ngay
  }
  const hud = document.createElement('div'); // icon buff nhỏ trên HUD
  hud.id = 'hanGymBuff'; // id để dễ chỉnh CSS
  hud.style.cssText = 'position:fixed;right:12px;top:72px;z-index:60;display:none;padding:3px 9px;border-radius:12px;background:rgba(23,29,34,.88);border:1px solid #3f9a6e;color:#e6ebef;font:600 12px/1.5 sans-serif;cursor:default;user-select:none'; // kiểu viên thuốc nhỏ
  hud.title = 'Khỏe khoắn: +35% tốc độ hồi Thể lực'; // chú thích khi rê chuột
  (document.body || document.documentElement).appendChild(hud); // gắn vào trang
  function refreshHud() { // vẽ lại icon + đếm ngược
    const ms = buffLeft(); // thời gian còn lại
    if (ms <= 0) { hud.style.display = 'none'; return; } // hết buff → ẩn icon
    const sec = Math.ceil(ms / 1000); // đổi sang giây
    hud.textContent = '\uD83D\uDCAA Khỏe khoắn ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); // hiện "💪 Khỏe khoắn m:ss"
    hud.style.display = 'block'; // hiện icon
  }

  /* --- 14. TẬP GYM: trừ 30 Xu → thanh tập 6–8s → trừ nhẹ Độ no/Thể lực → cấp buff --- */
  const gym = { on: false, ob: null, t0: 0, dur: 0 }; // trạng thái lượt tập hiện tại
  const bar = document.createElement('div'); // khung thanh tập
  bar.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:70;display:none;width:min(260px,80vw);padding:10px 12px;border-radius:10px;background:rgba(23,29,34,.92);border:1px solid #33414b;color:#e6ebef;font:600 12px/1.4 sans-serif;text-align:center'; // khung giữa màn hình, phía dưới
  bar.innerHTML = '<div id="hanGymLbl">Đang tập…</div>' + // dòng nhãn
    '<div style="height:6px;border-radius:3px;background:#2b363e;margin-top:8px;overflow:hidden"><i id="hanGymFill" style="display:block;height:100%;width:0;background:#4fae83"></i></div>'; // thanh tiến độ
  (document.body || document.documentElement).appendChild(bar); // gắn vào trang
  const barFill = bar.querySelector('#hanGymFill'); // phần tô của thanh
  const barLbl = bar.querySelector('#hanGymLbl'); // nhãn của thanh
  const GYM_LABEL = { gs_treadmill: 'Đang chạy bộ…', gs_rack: 'Đang nâng tạ…', gs_bench: 'Đang đẩy tạ ghế…' }; // nhãn theo loại máy

  function startGym(ob) { // bắt đầu 1 lượt tập
    if (gym.on) { toast('Bạn đang tập rồi, chờ xong lượt nhé.'); return; } // không tập chồng
    const W = window.HAN_WALLET; // ví Xu
    if (!W || typeof W.spend !== 'function') { toast('Ví Xu chưa sẵn sàng, thử lại sau.'); return; } // ví chưa nạp
    if (window.HAN_VITAL && typeof window.HAN_VITAL.canWork === 'function') { // kiểm tra còn đủ sức không
      const chk = window.HAN_VITAL.canWork(); // kết quả kiểm tra
      if (chk && chk.ok === false) { toast(chk.reason || 'Bạn chưa đủ sức để tập.'); return; } // quá mệt thì không cho tập
    }
    if (typeof W.get === 'function' && W.get() < GYM_COST) { toast('Không đủ Xu: tập Gym cần ' + fmtXu(GYM_COST) + '.'); return; } // báo thiếu Xu thân thiện
    if (W.spend(GYM_COST, 'Tập Gym') === false) { toast('Chưa trừ được Xu, thử lại sau.'); return; } // trừ 30 Xu
    gym.on = true; gym.ob = ob; gym.t0 = Date.now(); gym.dur = randInt(GYM_MIN_MS, GYM_MAX_MS); // mở lượt tập, 6–8 giây
    barLbl.textContent = GYM_LABEL[ob && ob.k] || 'Đang tập…'; // đặt nhãn theo máy
    barFill.style.width = '0'; bar.style.display = 'block'; // hiện thanh từ 0%
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {}; // nhả phím đang giữ
    snd(240, 0.1, 'sawtooth', 0.04); // tiếng bắt đầu
  }
  function finishGym() { // kết thúc lượt tập
    gym.on = false; gym.ob = null; bar.style.display = 'none'; // tắt trạng thái + ẩn thanh
    if (window.HAN_VITAL && typeof window.HAN_VITAL.useWorkEffort === 'function') window.HAN_VITAL.useWorkEffort({ stamina: +(1.5 + Math.random()).toFixed(1) }); // tốn ít Thể lực tức thời
    vitalAdd('satiety', -4); // trừ nhẹ Độ no
    giveBuff(); // cấp buff Khỏe khoắn 10 phút
    snd(660, 0.12, 'triangle', 0.06); // tiếng hoàn thành
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(5, '+', '#7fe0a0'); // hiệu ứng nổ nhỏ
    toast('Tập xong! Nhận buff Khỏe khoắn: hồi Thể lực +35% trong 10 phút.'); // thông báo
  }
  function gymTick() { // chạy 5 lần/giây: cập nhật thanh tập + icon buff
    refreshHud(); // đếm ngược buff trên HUD
    if (!gym.on) return; // không tập thì thôi
    const k = Math.min(1, (Date.now() - gym.t0) / gym.dur); // tiến độ 0..1
    barFill.style.width = Math.round(k * 100) + '%'; // cập nhật thanh
    if (k >= 1) finishGym(); // đủ thời gian → hoàn tất
  }
  setInterval(gymTick, 200); // đặt nhịp cập nhật

  /* --- 15. SALON: kiểu tóc / màu tóc / phụ kiện, tính 40 Xu mỗi lần ngồi ghế --- */
  const HAIRS = [{ id: 'short', n: 'Tóc ngắn' }, { id: 'long', n: 'Tóc dài' }, { id: 'bob', n: 'Tóc bob' }, { id: 'pony', n: 'Đuôi ngựa' }, { id: 'spiky', n: 'Tóc nhọn' }, { id: 'bun', n: 'Búi tóc' }]; // 6 kiểu tóc
  const COLORS = ['#2b2a30', '#5a3a2a', '#b5732e', '#e6c15a', '#c9473f', '#d878a8', '#5aa0d8', '#8a62c8']; // 8 màu tóc
  const ACCS = [{ id: 'none', n: 'Không' }, { id: 'glasses', n: 'Kính' }, { id: 'hat', n: 'Mũ' }, { id: 'bow', n: 'Nơ' }]; // phụ kiện nhỏ
  const sameLook = (a, b) => a.style === b.style && a.color === b.color && a.acc === b.acc; // so sánh 2 kiểu
  function loadLook() { // đọc kiểu đã lưu (null nếu chưa có)
    try { // phòng JSON hỏng
      const r = JSON.parse(localStorage.getItem(LOOK_KEY) || 'null'); // đọc chuỗi lưu
      if (r && HAIRS.some((h) => h.id === r.style) && /^#[0-9a-f]{6}$/i.test(r.color) && ACCS.some((a) => a.id === r.acc)) return r; // chỉ nhận dữ liệu hợp lệ
    } catch (e) { /* bỏ qua */ } // lỗi thì coi như chưa lưu
    return null; // chưa có kiểu đã lưu
  }
  let look = loadLook(); // kiểu đang áp lên nhân vật
  const hasSavedLook = !!look; // đã từng cắt tóc ở Salon?
  if (!look) { // chưa có thì lấy mặc định
    const ph = (typeof ENGINE !== 'undefined' && ENGINE.p && ENGINE.p.hair) || ''; // màu tóc hiện tại của nhân vật nếu có
    look = { style: 'short', color: /^#[0-9a-f]{6}$/i.test(ph) ? ph : COLORS[0], acc: 'none' }; // kiểu mặc định
  }
  let draft = null; // bản nháp đang chọn trong Salon
  function isPhotoSkin() { // người chơi đang dùng skin ảnh tĩnh?
    try { // phòng module khác lỗi
      const sk = window.HAN_SKIN || window.HAN_AVATAR; // module skin/avatar nếu có
      if (sk && typeof sk.isPhoto === 'function') return !!sk.isPhoto(); // hỏi trực tiếp module skin
    } catch (e) { /* bỏ qua */ } // lỗi thì xét tiếp
    const p = typeof ENGINE !== 'undefined' ? ENGINE.p : null; // nhân vật
    return !!(p && (p.skinImg || p.photoSkin || p.imgSkin)); // dò cờ skin ảnh phổ biến
  }
  function applyLook(l) { // áp kiểu lên nhân vật 2D hiện tại
    const p = typeof ENGINE !== 'undefined' ? ENGINE.p : null; // nhân vật đang chơi
    if (p) { p.hair = l.color; p.hairStyle = l.style; p.acc = l.acc; } // ghi thuộc tính để bộ vẽ nhân vật đọc
    try { if (window.HAN_AVATAR && typeof window.HAN_AVATAR.set === 'function') window.HAN_AVATAR.set({ hair: l.color, hairStyle: l.style, acc: l.acc }); } catch (e) { /* bỏ qua */ } // báo module avatar nếu có
    try { window.dispatchEvent(new CustomEvent('han:look', { detail: Object.assign({}, l) })); } catch (e) { /* bỏ qua */ } // phát sự kiện cho module khác lắng nghe
  }
  function drawLook(g, x, y, u, l) { // vẽ đầu + tóc + phụ kiện theo lưới 16×16 (x,y = góc trên trái, u = px/ô)
    const R = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(rnd(x + a * u), rnd(y + b * u), rnd(w * u), rnd(h * u)); }; // vẽ 1 khối theo ô lưới
    const hc = l.color, hd = shade(hc, -0.25), hl = shade(hc, 0.25); // màu tóc, tối, sáng
    if (l.style === 'long') { R(2, 6, 2, 9, hd); R(12, 6, 2, 9, hd); } // tóc dài: mảng sau hai bên
    if (l.style === 'bob') { R(2, 6, 2, 5, hd); R(12, 6, 2, 5, hd); } // tóc bob: ngang cằm
    if (l.style === 'pony') { R(13, 4, 2, 2, hd); R(14, 6, 2, 5, hd); } // đuôi ngựa buộc sau đầu
    R(4, 5, 8, 8, '#f1c9a5'); // khuôn mặt
    R(3, 7, 1, 3, '#e3b894'); R(12, 7, 1, 3, '#e3b894'); // hai tai
    R(6, 8, 1, 1, '#2a2a2a'); R(9, 8, 1, 1, '#2a2a2a'); // hai mắt
    R(7, 11, 2, 1, '#b5574f'); // miệng
    R(3, 2, 10, 4, hc); R(4, 3, 3, 1, hl); // chỏm tóc + vệt sáng
    R(4, 5, 8, 1, hc); R(3, 6, 1, 2, hc); R(12, 6, 1, 2, hc); // mái và tóc mai
    if (l.style === 'spiky') { R(3, 1, 2, 2, hc); R(6, 0, 2, 3, hc); R(9, 0, 2, 3, hc); R(12, 1, 2, 2, hc); } // tóc nhọn: các gai trên đầu
    if (l.style === 'bun') { R(6, 0, 4, 3, hc); R(7, 0, 2, 1, hl); } // búi tóc trên đỉnh
    if (l.style === 'long') { R(2, 6, 2, 9, hc); R(12, 6, 2, 9, hc); } // tóc dài: mảng trước hai bên
    if (l.acc === 'glasses') { // kính tròn khung đen
      [5, 8].forEach((a) => { R(a, 7, 3, 1, '#1d1f22'); R(a, 9, 3, 1, '#1d1f22'); R(a, 7, 1, 3, '#1d1f22'); R(a + 2, 7, 1, 3, '#1d1f22'); }); // 2 gọng kính vuông
    }
    if (l.acc === 'hat') { R(4, 0, 8, 3, '#3f6fb0'); R(2, 3, 12, 1, '#2f5590'); R(4, 2, 8, 1, '#e6c15a'); } // mũ: chỏm + vành + dải vàng
    if (l.acc === 'bow') { R(10, 2, 4, 3, '#e65f9a'); R(11, 3, 2, 1, '#b83c75'); } // nơ hồng cài bên đầu
  }

  const gsCss = document.createElement('style'); // CSS riêng cho bảng Salon
  gsCss.id = 'hanSalonStyles'; // id style
  gsCss.textContent = [ // ghép từng dòng CSS
    '#civic:has(> .gs-root){background:#171d22;border:1px solid #33414b;border-radius:12px;box-shadow:0 18px 46px rgba(0,0,0,.55);padding:16px 18px;width:min(520px,94vw)}', // khung ngoài bảng Salon
    '#civic .gs-root{color:#e6ebef;font-size:13px;line-height:1.45}', // chữ chung
    '#civic .gs-root .gs-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:12px;border-bottom:1px solid #2b363e}', // đầu bảng
    '#civic .gs-root .gs-title{font-size:17px;font-weight:700;color:#f1f5f7}', // tiêu đề
    '#civic .gs-root .gs-sub{font-size:11.5px;color:#8fa0ab;margin-top:2px}', // dòng phụ
    '#civic .gs-root .gs-main{display:flex;gap:14px;margin-top:12px;align-items:flex-start}', // hàng xem trước + lựa chọn
    '#civic .gs-root .gs-pv{flex:0 0 auto;border:1px solid #2b363e;border-radius:10px;background:#232d34;width:112px;height:112px}', // khung ảnh xem trước
    '#civic .gs-root .gs-opts{flex:1;min-width:0}', // cột lựa chọn
    '#civic .gs-root .gs-sec{font-size:11px;color:#8fa0ab;margin:8px 0 5px}', // nhãn từng nhóm
    '#civic .gs-root .gs-row{display:flex;flex-wrap:wrap;gap:6px}', // hàng nút
    '#civic .gs-root .gs-btn{padding:5px 10px;border-radius:6px;border:1px solid #3a4852;background:#26323a;color:#e6ebef;font-size:12px;cursor:pointer}', // nút thường
    '#civic .gs-root .gs-btn:hover:not(:disabled){background:#2e3d46}', // rê chuột
    '#civic .gs-root .gs-btn.on{border-color:#3f9a6e;background:#2a4a3c}', // nút đang chọn
    '#civic .gs-root .gs-btn.pri{background:#2f7d57;border-color:#3f9a6e;color:#fff;font-weight:600}', // nút chính
    '#civic .gs-root .gs-btn:disabled{opacity:.4;cursor:default}', // nút bị khóa
    '#civic .gs-root .gs-sw{width:24px;height:24px;border-radius:50%;border:2px solid #3a4852;cursor:pointer;padding:0}', // ô màu tóc
    '#civic .gs-root .gs-sw.on{border-color:#fff}', // ô màu đang chọn
    '#civic .gs-root .gs-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px}', // chân bảng
    '#civic .gs-root .gs-xu{font-size:12px;color:#8fa0ab}', // chữ ví Xu
    '#civic .gs-root .gs-warn{background:#2a2420;border:1px solid #5a4630;color:#e9cf9d;border-radius:8px;padding:8px 10px;font-size:12px;margin-top:12px}', // hộp cảnh báo
    '@media (max-width:420px){#civic .gs-root .gs-main{flex-direction:column;align-items:center}}' // gọn lại trên điện thoại
  ].join(''); // nối thành 1 chuỗi CSS
  document.head.appendChild(gsCss); // gắn CSS vào trang

  function openSalon() { // mở bảng chọn kiểu khi ngồi ghế
    draft = Object.assign({}, look); // bản nháp bắt đầu từ kiểu hiện tại
    renderSalon(); // vẽ bảng
  }
  function renderSalon() { // vẽ bảng Salon lên khung #civic chuẩn
    const bx = document.getElementById('civic'); // khung modal dùng chung
    if (!bx || !window.HAN_CIVIC) { toast('Bảng Salon chưa sẵn sàng.'); return; } // thiếu khung thì báo
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'salon'; // báo hệ thống đang mở modal
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {}; // nhả phím để nhân vật không trôi
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0; // số Xu hiện có
    const photo = isPhotoSkin(); // đang dùng skin ảnh?
    const pick = (list, key, cur) => list.map((it) => '<button class="gs-btn' + (cur === it.id ? ' on' : '') + '" data-' + key + '="' + it.id + '">' + esc(it.n) + '</button>').join(''); // sinh nhóm nút chọn
    let h = '<div class="gs-root">' + // mở khung gốc
      '<div class="gs-head"><div><div class="gs-title">Salon · Ghế cắt tóc</div>' + // tiêu đề
      '<div class="gs-sub">' + SALON_COST + ' Xu mỗi lần · đổi thoải mái kiểu, màu, phụ kiện</div></div>' + // dòng phụ
      '<button id="cvX" class="gs-btn">Đóng</button></div>' + // nút đóng
      '<div class="gs-main"><canvas id="gsPv" class="gs-pv" width="112" height="112"></canvas>' + // ảnh xem trước
      '<div class="gs-opts"><div class="gs-sec">Kiểu tóc</div><div class="gs-row">' + pick(HAIRS, 'st', draft.style) + '</div>' + // nhóm kiểu tóc
      '<div class="gs-sec">Màu tóc</div><div class="gs-row">' + // nhãn màu tóc
      COLORS.map((c) => '<button class="gs-sw' + (draft.color === c ? ' on' : '') + '" data-co="' + c + '" style="background:' + c + '"></button>').join('') + '</div>' + // các ô màu
      '<div class="gs-sec">Phụ kiện</div><div class="gs-row">' + pick(ACCS, 'ac', draft.acc) + '</div></div></div>' + // nhóm phụ kiện
      '<div class="gs-foot"><div class="gs-xu">Ví Xu: ' + esc(fmtXu(xu)) + '</div>' + // hiển thị ví
      '<button id="gsOk" class="gs-btn pri"' + (photo ? ' disabled' : '') + '>Xác nhận · ' + SALON_COST + ' Xu</button></div>'; // nút xác nhận
    if (photo) h += '<div class="gs-warn">Bạn đang dùng skin ảnh. Salon chỉ áp lên nhân vật 2D nên skin ảnh được giữ nguyên, chưa tốn Xu.</div>'; // cảnh báo skin ảnh
    h += '</div>'; // đóng khung gốc
    bx.innerHTML = h; bx.style.display = 'block'; // đổ HTML ra và hiện khung
    const pv = bx.querySelector('#gsPv'); // canvas xem trước
    if (pv) { const g = pv.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#232d34'; g.fillRect(0, 0, 112, 112); drawLook(g, 8, 14, 6, draft); } // vẽ đầu nhân vật với kiểu nháp
    const x = bx.querySelector('#cvX'); if (x) x.onclick = closeCivic; // nút Đóng
    const ok = bx.querySelector('#gsOk'); if (ok) ok.onclick = confirmSalon; // nút Xác nhận
    bx.querySelectorAll('[data-st]').forEach((b) => { b.onclick = () => { draft.style = b.dataset.st; renderSalon(); }; }); // chọn kiểu tóc
    bx.querySelectorAll('[data-co]').forEach((b) => { b.onclick = () => { draft.color = b.dataset.co; renderSalon(); }; }); // chọn màu tóc
    bx.querySelectorAll('[data-ac]').forEach((b) => { b.onclick = () => { draft.acc = b.dataset.ac; renderSalon(); }; }); // chọn phụ kiện
  }
  function confirmSalon() { // bấm Xác nhận: trừ 40 Xu và áp kiểu mới
    if (!draft) return; // chưa mở bảng
    if (isPhotoSkin()) { toast('Đang dùng skin ảnh: giữ nguyên, chưa tốn Xu.'); return; } // không đụng skin ảnh
    if (sameLook(draft, look)) { toast('Bạn chưa đổi gì nên chưa tốn Xu.'); return; } // không đổi gì thì không thu phí
    const W = window.HAN_WALLET; // ví Xu
    if (!W || typeof W.spend !== 'function') { toast('Ví Xu chưa sẵn sàng, thử lại sau.'); return; } // ví chưa nạp
    if (typeof W.get === 'function' && W.get() < SALON_COST) { toast('Không đủ Xu: cắt tóc cần ' + fmtXu(SALON_COST) + '.'); return; } // báo thiếu Xu
    if (W.spend(SALON_COST, 'Cắt tóc Salon') === false) { toast('Chưa trừ được Xu, thử lại sau.'); return; } // trừ 40 Xu
    look = Object.assign({}, draft); // chốt kiểu mới
    try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch (e) { /* bỏ qua */ } // lưu để lần sau còn
    applyLook(look); // áp lên nhân vật
    snd(700, 0.1, 'sine', 0.06); // tiếng "ting"
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(5, '*', '#f0c96a'); // hiệu ứng lấp lánh
    toast('Xong! Kiểu tóc mới trông rất hợp với bạn · -' + fmtXu(SALON_COST)); // thông báo
    closeCivic(); // đóng bảng
  }

  /* --- 16. ĐĂNG KÝ KIND: mặt tiền chia đôi, sàn, máy tập Gym, ghế/gương/bồn gội Salon --- */
  const floorCache = {}; // cache ảnh sàn để khỏi vẽ lại mỗi khung
  function floorImg(type, w, h) { // tạo ảnh sàn w×h theo loại
    const key = type + '|' + w + '|' + h; // khóa cache
    if (floorCache[key]) return floorCache[key]; // có sẵn thì dùng luôn
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; // canvas ngoài màn hình
    const c = cv.getContext('2d'); const r = rng(type === 'gym' ? 7 : 11); // ngữ cảnh vẽ + random có hạt giống
    if (type === 'gym') { // sàn cao su đen chấm xám
      c.fillStyle = '#1c1d20'; c.fillRect(0, 0, w, h); // nền cao su đen
      for (let i = 0; i < (w * h) / 55; i++) { c.fillStyle = r() < 0.5 ? '#5a5d62' : '#3b3e43'; c.fillRect(rnd(r() * w), rnd(r() * h), r() < 0.2 ? 2 : 1, 1); } // rắc chấm xám
      c.fillStyle = '#121315'; // màu mạch nối tấm
      for (let x = 0; x < w; x += TS) c.fillRect(x, 0, 1, h); // mạch dọc giữa các tấm cao su
      for (let y = 0; y < h; y += TS) c.fillRect(0, y, w, 1); // mạch ngang giữa các tấm cao su
    } else { // sàn gạch men sáng vân đá
      c.fillStyle = '#ece7dd'; c.fillRect(0, 0, w, h); // nền gạch sáng
      for (let ty = 0; ty < h / TS; ty++) for (let tx = 0; tx < w / TS; tx++) { if ((tx + ty) % 2) { c.fillStyle = 'rgba(0,0,0,0.025)'; c.fillRect(tx * TS, ty * TS, TS, TS); } } // gạch xen kẽ đậm nhạt nhẹ
      c.strokeStyle = 'rgba(150,142,128,0.35)'; c.lineWidth = 1; // nét vân đá
      for (let i = 0; i < (w * h) / 2600; i++) { let x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 3; k++) { x += 6 + r() * 10; y += (r() - 0.4) * 10; c.lineTo(x, y); } c.stroke(); } // vẽ các đường vân gãy khúc
      c.fillStyle = '#cfc9bb'; // màu mạch gạch
      for (let x = 0; x < w; x += TS) c.fillRect(x, 0, 1, h); // mạch dọc
      for (let y = 0; y < h; y += TS) c.fillRect(0, y, w, 1); // mạch ngang
    }
    floorCache[key] = cv; return cv; // lưu cache và trả về
  }

  function registerGymKinds() { // đăng ký toàn bộ vật thể của tòa Gym & Salon
    if (typeof KIND === 'undefined') return; // chưa có KIND thì thôi

    KIND.gs_floor = { // sàn trang trí (vẽ trước mọi thứ vì chân vật thể nằm ở mép trên sàn)
      w: 8, h: 8, dyn: 1, // khung nhỏ, vẽ động
      d(g, o) { const p = o.o || {}; g.drawImage(floorImg(p.t, p.w, p.h), 4 - TS / 2, 8); } // vẽ ảnh sàn lệch cho khớp mép ô
    };

    KIND.gs_front = { // MẶT TIỀN chia đôi: trái Gym (sắt đen + kính), phải Salon (gỗ sáng + barber pole)
      w: GS_W, h: GS_H, dyn: 1, // vẽ động để đèn xoay chạy
      cols: (ob) => [ // vùng va chạm
        [ob.x - 84, ob.y - 44, ob.x - 14, ob.y - 16], // cánh trái (chừa lối vào giữa)
        [ob.x + 14, ob.y - 44, ob.x + 84, ob.y - 16], // cánh phải
        [ob.x - 84, ob.y - 80, ob.x + 84, ob.y - 44] // thân phía sau
      ],
      d(g, o, t) { // hàm vẽ mặt tiền
        const night = isNight(); // ban đêm?
        g.save(); // lưu trạng thái canvas
        g.translate(4, 0); // căn nội dung 168px vào giữa khung 176px
        pave(g, 0, 96, 168, 16); // vỉa hè lát gạch trước cửa
        shadowRect(g, 4, 34, 160, 62, 8, 5); // bóng đổ lệch phải-dưới
        box(g, 0, 32, 84, 64, '#2c2f33'); // thân nửa Gym: khung sắt đen
        box(g, 84, 32, 84, 64, '#d8b88a'); // thân nửa Salon: ốp gỗ sáng
        g.fillStyle = 'rgba(120,80,40,0.28)'; // màu thớ ván gỗ
        for (let y = 38; y < 96; y += 6) g.fillRect(85, y, 82, 1); // các thớ ván ngang
        roof(g, 0, 14, 84, 20, '#3a3d43'); // mái nửa Gym
        roof(g, 84, 14, 84, 20, '#a67c4e'); // mái nửa Salon
        if (night) { // hắt sáng ban đêm
          glow(g, 36, 68, 52, '150,210,255', 0.18); // ánh lạnh từ phòng Gym
          glow(g, 132, 68, 52, '255,214,120', 0.26); // ánh vàng ấm từ Salon
          glow(g, 84, 100, 40, '255,214,120', 0.2); // đèn hắt ra vỉa hè
        }
        glass(g, 8, 46, 58, 44, night); // mảng kính lớn nửa Gym
        g.save(); // lưu để cắt vùng kính
        g.beginPath(); g.rect(9, 47, 56, 42); g.clip(); // chỉ vẽ trong khung kính
        g.fillStyle = 'rgba(12,18,24,0.5)'; g.fillRect(9, 47, 56, 42); // phủ tối để thấy lờ mờ
        g.fillStyle = 'rgba(8,10,14,0.6)'; // màu bóng máy tập bên trong
        [14, 30, 46].forEach((x) => { g.fillRect(x, 62, 10, 24); g.fillRect(x + 1, 54, 8, 8); }); // 3 bóng máy chạy bộ (thân + bảng điều khiển)
        g.fillRect(20, 80, 26, 3); g.fillRect(18, 77, 4, 9); g.fillRect(44, 77, 4, 9); // bóng thanh tạ đòn
        g.restore(); // bỏ vùng cắt
        g.fillStyle = '#0f1113'; // màu khung sắt đen
        [8, 27, 46, 64].forEach((x) => g.fillRect(x, 46, 3, 44)); // các thanh sắt đứng
        g.fillRect(8, 46, 58, 3); g.fillRect(8, 66, 58, 2); g.fillRect(8, 88, 58, 3); // các thanh sắt ngang
        box(g, 18, 19, 48, 12, '#101214'); // bảng hiệu Gym
        g.fillStyle = night ? '#ffb15c' : '#ff8a2a'; // màu chữ cam
        g.font = 'bold 9px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; // kiểu chữ
        g.fillText('GYM', 42, 26); // chữ GYM
        box(g, 102, 19, 48, 12, '#f5ebd6'); // bảng hiệu Salon
        g.fillStyle = '#6b4528'; g.fillText('SALON', 126, 26); // chữ SALON
        glass(g, 114, 46, 46, 44, night); // cửa sổ nửa Salon
        g.fillStyle = '#8c6a3a'; // màu khung gỗ
        g.fillRect(114, 46, 46, 3); g.fillRect(114, 88, 46, 3); g.fillRect(114, 46, 3, 44); g.fillRect(157, 46, 3, 44); g.fillRect(136, 46, 3, 44); // khung + nẹp giữa cửa sổ
        glass(g, 70, 54, 28, 42, night); // cửa kính đôi ở giữa
        g.fillStyle = '#1a1c1f'; g.fillRect(70, 54, 28, 2); g.fillRect(83, 56, 2, 40); // nẹp trên + gân giữa hai cánh
        g.fillStyle = '#d7d9db'; g.fillRect(79, 74, 2, 8); g.fillRect(87, 74, 2, 8); // hai tay nắm cửa
        box(g, 99, 90, 10, 6, '#555a60'); box(g, 99, 56, 10, 6, '#555a60'); g.fillRect(103, 53, 2, 3); // đế + nắp + núm trụ barber pole sát cửa
        g.save(); // lưu để cắt vùng ống
        g.beginPath(); g.rect(101, 62, 6, 28); g.clip(); // chỉ vẽ sọc trong ống
        g.fillStyle = '#f4f4f2'; g.fillRect(101, 62, 6, 28); // nền trắng
        const off = ((t || 0) * 14) % 12; // độ lệch làm sọc chạy
        g.lineWidth = 3; // bề dày sọc
        for (let k = -12; k < 40; k += 12) { // lặp cặp sọc đỏ + xanh
          g.strokeStyle = '#d23c3c'; g.beginPath(); g.moveTo(100, 62 + k + off + 6); g.lineTo(108, 62 + k + off - 2); g.stroke(); // sọc đỏ chéo
          g.strokeStyle = '#2f5fbf'; g.beginPath(); g.moveTo(100, 62 + k + off + 12); g.lineTo(108, 62 + k + off + 4); g.stroke(); // sọc xanh chéo
        }
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(102, 63, 1, 26); // vệt phản sáng trên ống
        g.restore(); // bỏ vùng cắt
        if (night) glow(g, 104, 76, 22, '255,235,190', 0.22); // trụ đèn tỏa sáng ban đêm
        g.restore(); // trả canvas về trạng thái cũ
      }
    };

    KIND.gs_treadmill = { // MÁY CHẠY BỘ có băng tải
      w: 44, h: 62, dyn: 1, col: [17, 8], act: 'gym_train', lab: 'Chạy bộ · Tập Gym (' + GYM_COST + ' Xu)', // tương tác [E]
      d(g, o, t) { // vẽ máy chạy bộ
        const run = gym.on && gym.ob === o; // máy này đang được dùng?
        shadowRect(g, 6, 16, 34, 44, 5, 4); // bóng đổ
        box(g, 4, 22, 36, 38, '#2c2f34'); // khung sườn máy
        box(g, 9, 26, 26, 30, '#141517'); // băng tải cao su
        const off = run ? Math.floor((t || 0) * 24) % 4 : 0; // băng tải chuyển động khi đang tập
        g.fillStyle = '#2d3035'; // màu vạch băng tải
        for (let y = 27 + off; y < 55; y += 4) g.fillRect(10, y, 24, 1); // các vạch ngang trên băng tải
        g.fillStyle = '#d9a43a'; g.fillRect(9, 26, 1, 30); g.fillRect(34, 26, 1, 30); // viền vàng hai bên băng tải
        box(g, 2, 14, 4, 30, '#7b8188'); box(g, 38, 14, 4, 30, '#7b8188'); // tay vịn trái và phải
        box(g, 6, 4, 32, 14, '#3a3e44'); // bảng điều khiển
        box(g, 11, 7, 22, 7, '#16262b'); // màn hình
        g.fillStyle = run ? '#7fe0a0' : '#3f6f55'; g.fillRect(13, 9, run ? 12 : 6, 2); g.fillRect(13, 12, 8, 1); // chỉ số trên màn hình
        g.fillStyle = '#16181b'; g.fillRect(6, 58, 6, 2); g.fillRect(32, 58, 6, 2); // chân đế cao su
      }
    };

    KIND.gs_rack = { // GIÁ TẠ ĐÔI xếp hàng
      w: 84, h: 52, col: [38, 8], act: 'gym_train', lab: 'Giá tạ · Tập Gym (' + GYM_COST + ' Xu)', // tương tác [E]
      d(g) { // vẽ giá tạ hai tầng
        shadowRect(g, 6, 14, 74, 36, 5, 4); // bóng đổ
        box(g, 4, 12, 4, 38, '#3a3e44'); box(g, 76, 12, 4, 38, '#3a3e44'); // hai trụ đứng
        box(g, 4, 24, 76, 4, '#5b6168'); box(g, 4, 38, 76, 4, '#5b6168'); // hai tầng kệ thép
        for (let i = 0; i < 5; i++) { // 5 cặp tạ trên mỗi tầng
          const x = 12 + i * 13; // vị trí cặp tạ
          g.fillStyle = '#9aa0a6'; g.fillRect(x + 3, 21, 4, 2); g.fillRect(x + 3, 35, 4, 2); // tay cầm tạ
          g.fillStyle = '#16181b'; g.fillRect(x, 17, 3, 6); g.fillRect(x + 7, 17, 3, 6); // hai đầu tạ tầng trên
          g.fillStyle = '#2a2d31'; g.fillRect(x - 1, 30, 4, 7); g.fillRect(x + 7, 30, 4, 7); // hai đầu tạ tầng dưới (to hơn)
        }
        g.fillStyle = '#16181b'; g.fillRect(6, 48, 8, 2); g.fillRect(70, 48, 8, 2); // chân cao su
      }
    };

    KIND.gs_bench = { // GHẾ TẬP có thanh tạ đòn
      w: 64, h: 48, col: [28, 8], act: 'gym_train', lab: 'Ghế tập · Tập Gym (' + GYM_COST + ' Xu)', // tương tác [E]
      d(g) { // vẽ ghế đẩy tạ
        shadowRect(g, 6, 18, 54, 28, 5, 4); // bóng đổ
        box(g, 11, 8, 3, 24, '#6c7178'); box(g, 50, 8, 3, 24, '#6c7178'); // hai trụ đỡ thanh tạ
        box(g, 12, 28, 40, 10, '#2a2d31'); // thân ghế
        box(g, 10, 24, 44, 8, '#b2332f'); // đệm da đỏ
        g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(11, 25, 42, 1); // vệt sáng trên đệm
        g.fillStyle = '#2a2d31'; g.fillRect(16, 38, 3, 8); g.fillRect(45, 38, 3, 8); // chân ghế
        g.fillStyle = '#c4c8cc'; g.fillRect(3, 12, 58, 3); // thanh tạ đòn
        box(g, 3, 6, 4, 15, '#16181b'); box(g, 57, 6, 4, 15, '#16181b'); // đĩa tạ ngoài
        box(g, 7, 8, 3, 11, '#2a2d31'); box(g, 54, 8, 3, 11, '#2a2d31'); // đĩa tạ trong
      }
    };

    KIND.gs_mirror = { // GƯƠNG DÀI sát tường phòng Gym
      w: 128, h: 72, dyn: 1, cols: (ob) => [[ob.x - 64, ob.y - 18, ob.x + 64, ob.y]], // chặn không cho bước vào tường
      d(g, o, t) { // vẽ gương dài
        box(g, 0, 8, 128, 58, '#2a2d31'); // khung gương đen
        box(g, 3, 11, 122, 52, '#a9c0cd'); // mặt gương
        g.save(); // lưu để cắt vùng gương
        g.beginPath(); g.rect(4, 12, 120, 50); g.clip(); // chỉ vẽ trong mặt gương
        g.fillStyle = 'rgba(40,55,68,0.35)'; g.fillRect(4, 40, 120, 22); // phản chiếu nền sàn tối
        g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 3; // vệt sáng chéo
        for (let x = 10; x < 124; x += 38) { g.beginPath(); g.moveTo(x, 62); g.lineTo(x + 26, 12); g.stroke(); } // các vệt phản sáng
        g.restore(); // bỏ vùng cắt
        g.fillStyle = '#1a1c1f'; g.fillRect(0, 66, 128, 4); // thanh chân tường
      }
    };

    KIND.gs_desk = { // QUẦY LỄ TÂN ở giữa tòa nhà
      w: 112, h: 46, col: [50, 10], act: 'gs_info', lab: 'Quầy lễ tân · Bảng giá Gym & Salon', // tương tác [E]
      d(g) { // vẽ quầy
        shadowRect(g, 4, 14, 104, 30, 6, 4); // bóng đổ
        box(g, 4, 16, 104, 26, '#7a5736'); // thân quầy gỗ
        box(g, 2, 10, 108, 8, '#d9b98a'); // mặt quầy sáng
        g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(3, 11, 106, 1); // vệt sáng mặt quầy
        box(g, 14, 0, 16, 11, '#2b3138'); box(g, 18, 11, 8, 2, '#6c7178'); // màn hình máy tính + chân đế
        g.fillStyle = '#f0e2c6'; g.font = 'bold 7px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; // kiểu chữ bảng quầy
        g.fillText('LỄ TÂN', 56, 30); // chữ trên thân quầy
        box(g, 84, 6, 8, 5, '#d4af37'); // chuông bấm trên quầy
        box(g, 64, 3, 12, 9, '#2b3138'); // máy quét thẻ trên quầy
        g.fillStyle = '#7fe0a0'; g.fillRect(67, 5, 6, 2); g.fillRect(66, 9, 2, 1); // đèn xanh + khe quét thẻ
      }
    };

    KIND.gs_div = { // VÁCH NGĂN giữa Gym và Salon (nửa sắt đen, nửa gỗ sáng)
      w: 12, h: 7 * TS, cols: (ob) => [[ob.x - 6, ob.y - 7 * TS, ob.x + 6, ob.y - 8]], // chặn đi xuyên vách
      d(g) { box(g, 0, 0, 6, 7 * TS, '#2c2f33'); box(g, 6, 0, 6, 7 * TS, '#d8b88a'); } // hai nửa vách hai màu
    };

    KIND.gs_chair = { // GHẾ CẮT TÓC da xoay (màu theo o.c)
      w: 44, h: 56, col: [14, 8], act: 'salon_sit', lab: 'Ngồi ghế cắt tóc (' + SALON_COST + ' Xu)', // tương tác [E]
      d(g, o) { // vẽ ghế
        const c = (o.o && o.o.c) || '#7a4a2a'; // màu da ghế
        shadowRect(g, 8, 30, 30, 24, 4, 3); // bóng đổ
        g.fillStyle = '#2a2d31'; g.fillRect(8, 51, 28, 3); g.fillRect(12, 54, 4, 2); g.fillRect(28, 54, 4, 2); // chân sao + bánh xe
        g.fillStyle = '#9aa0a6'; g.fillRect(20, 40, 4, 11); // trụ thủy lực
        box(g, 10, 6, 24, 24, c); // lưng ghế
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(12, 8, 3, 20); // vệt sáng da
        box(g, 14, 0, 16, 8, shade(c, 0.1)); // tựa đầu
        box(g, 9, 28, 26, 12, c); // mặt ngồi
        box(g, 5, 22, 5, 16, shade(c, -0.2)); box(g, 34, 22, 5, 16, shade(c, -0.2)); // hai tay vịn
        box(g, 13, 44, 18, 4, '#9aa0a6'); // chỗ gác chân
      }
    };

    KIND.gs_smirror = { // GƯƠNG SOI viền đèn vàng ấm
      w: 64, h: 76, dyn: 1, lt: [0, -30, 70, 0.35], act: 'salon_sit', lab: 'Soi gương · Đổi kiểu tóc (' + SALON_COST + ' Xu)', // tương tác [E] + ánh sáng
      cols: (ob) => [[ob.x - 30, ob.y - 14, ob.x + 30, ob.y]], // chặn không bước vào tường
      d(g, o, t) { // vẽ gương viền đèn
        const night = isNight(); // ban đêm?
        box(g, 2, 6, 60, 64, '#8c6a3a'); // khung gỗ
        box(g, 8, 12, 48, 52, '#c4d8e2'); // mặt gương
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(12, 14, 3, 46); // vệt sáng trên gương
        const bulbs = []; // danh sách bóng đèn viền
        for (let x = 10; x <= 54; x += 11) { bulbs.push([x, 9]); bulbs.push([x, 67]); } // hàng đèn trên và dưới
        for (let y = 20; y <= 58; y += 12) { bulbs.push([5, y]); bulbs.push([59, y]); } // hàng đèn trái và phải
        bulbs.forEach((b) => { // vẽ từng bóng
          if (night) glow(g, b[0], b[1], 9, '255,214,120', 0.45); // quầng sáng ban đêm
          g.fillStyle = night ? '#fff2b8' : '#f0dc9c'; g.fillRect(b[0] - 1, b[1] - 1, 3, 3); // lõi bóng đèn vàng ấm
        });
      }
    };

    KIND.gs_locker = { // TỦ ĐỒ khu Gym
      w: 36, h: 56, col: [16, 7], act: 'gs_locker', lab: 'Tủ đồ', // tương tác [E]
      d(g, o) { // vẽ dãy tủ đồ
        shadowRect(g, 4, 10, 30, 44, 4, 3); // bóng đổ
        box(g, 2, 6, 32, 48, '#4a5560'); // thân tủ thép xanh xám
        g.fillStyle = '#2f373e'; g.fillRect(18, 7, 1, 46); // khe chia 2 cánh
        g.fillStyle = '#2f373e'; for (let y = 12; y < 50; y += 5) { g.fillRect(6, y, 8, 1); g.fillRect(22, y, 8, 1); } // các khe thông gió
        g.fillStyle = '#d9a43a'; g.fillRect(15, 30, 2, 4); g.fillRect(20, 30, 2, 4); // hai khóa/tay nắm vàng
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(3, 7, 1, 46); // vệt sáng mép tủ
        g.fillStyle = '#16181b'; g.fillRect(4, 54, 5, 2); g.fillRect(27, 54, 5, 2); // chân tủ
      }
    };

    KIND.gs_accrack = { // GIÁ PHỤ KIỆN Salon (kính, mũ, nơ)
      w: 56, h: 64, col: [24, 8], act: 'salon_sit', lab: 'Giá phụ kiện · Chọn kính/mũ/nơ (' + SALON_COST + ' Xu)', // mở bảng Salon
      d(g) { // vẽ giá treo phụ kiện
        shadowRect(g, 4, 12, 48, 50, 4, 3); // bóng đổ
        box(g, 4, 6, 48, 52, '#8c6a3a'); // khung giá gỗ
        box(g, 8, 10, 40, 44, '#e9dcc0'); // tấm nền
        g.fillStyle = '#6b4528'; g.fillRect(8, 28, 40, 2); g.fillRect(8, 44, 40, 2); // hai thanh kệ
        g.fillStyle = '#1d1f22'; g.fillRect(12, 20, 6, 2); g.fillRect(20, 20, 6, 2); g.fillRect(18, 21, 2, 1); // kính trên kệ trên
        g.fillStyle = '#3f6fb0'; g.fillRect(32, 16, 10, 5); g.fillStyle = '#2f5590'; g.fillRect(30, 21, 14, 2); // mũ xanh trên kệ trên
        g.fillStyle = '#e65f9a'; g.fillRect(12, 36, 8, 5); g.fillRect(24, 36, 8, 5); g.fillStyle = '#b83c75'; g.fillRect(16, 38, 2, 2); g.fillRect(28, 38, 2, 2); // các chiếc nơ hồng
        g.fillStyle = '#e6c15a'; g.fillRect(36, 33, 8, 3); g.fillStyle = '#c9473f'; g.fillRect(14, 49, 6, 4); g.fillRect(30, 49, 6, 4); // mũ vàng + kẹp tóc đỏ
        g.fillStyle = '#16181b'; g.fillRect(8, 58, 4, 4); g.fillRect(44, 58, 4, 4); // chân giá
      }
    };

    KIND.gs_cashier = { // QUẦY THU NGÂN Salon (máy POS)
      w: 96, h: 46, col: [44, 9], act: 'gs_info', lab: 'Quầy thu ngân Salon · Bảng giá', // tương tác [E]
      d(g) { // vẽ quầy thu ngân
        shadowRect(g, 4, 14, 88, 30, 5, 4); // bóng đổ
        box(g, 4, 16, 88, 26, '#e9e4da'); // thân quầy sáng
        box(g, 2, 10, 92, 8, '#8c6a3a'); // mặt quầy gỗ
        g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(3, 11, 90, 1); // vệt sáng mặt quầy
        box(g, 12, 1, 18, 10, '#2b3138'); box(g, 18, 11, 6, 2, '#6c7178'); // màn hình POS + chân đế
        g.fillStyle = '#9fd9ac'; g.fillRect(14, 3, 14, 2); g.fillRect(14, 6, 9, 2); // dòng chữ trên màn hình POS
        box(g, 40, 4, 12, 7, '#c8cbcf'); // ngăn kéo/máy in hóa đơn
        box(g, 66, 5, 14, 6, '#c9a24a'); // khay Xu
        g.fillStyle = '#6b4528'; g.font = 'bold 7px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; // kiểu chữ bảng quầy
        g.fillText('THU NGÂN', 48, 30); // chữ trên thân quầy
      }
    };

    KIND.gs_office = { // BÀN làm việc văn phòng quản lý
      w: 72, h: 48, col: [30, 8], // va chạm
      d(g) { // vẽ bàn quản lý
        shadowRect(g, 4, 14, 64, 32, 5, 3); // bóng đổ
        box(g, 4, 20, 64, 22, '#7a5736'); // thân bàn gỗ
        box(g, 2, 14, 68, 8, '#a8845a'); // mặt bàn
        g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(3, 15, 66, 1); // vệt sáng mặt bàn
        box(g, 10, 3, 14, 11, '#2b3138'); box(g, 14, 14, 6, 2, '#6c7178'); // màn hình máy tính
        box(g, 40, 9, 12, 6, '#efe9da'); g.fillStyle = '#c4bda7'; g.fillRect(42, 11, 8, 1); // chồng giấy tờ
        box(g, 56, 8, 6, 7, '#c9473f'); // cốc bút
        g.fillStyle = '#4a3622'; g.fillRect(8, 28, 20, 1); g.fillRect(8, 34, 20, 1); g.fillRect(44, 28, 20, 1); // rãnh ngăn kéo
      }
    };

    KIND.gs_cabinet = { // TỦ HỒ SƠ văn phòng quản lý
      w: 32, h: 56, col: [14, 7], // va chạm
      d(g) { // vẽ tủ hồ sơ
        shadowRect(g, 4, 10, 26, 44, 4, 3); // bóng đổ
        box(g, 2, 6, 28, 48, '#6e7882'); // thân tủ thép
        for (let y = 9; y < 50; y += 11) { box(g, 5, y, 22, 9, '#7f8a95'); g.fillStyle = '#d7d9db'; g.fillRect(13, y + 3, 6, 2); } // 4 ngăn kéo + tay nắm
        g.fillStyle = '#16181b'; g.fillRect(4, 54, 5, 2); g.fillRect(23, 54, 5, 2); // chân tủ
      }
    };

    KIND.gs_wash = { // BỒN GỘI ĐẦU
      w: 52, h: 58, col: [22, 9], act: 'salon_wash', lab: 'Bồn gội đầu', // tương tác [E]
      d(g) { // vẽ ghế gội + bồn
        shadowRect(g, 6, 20, 42, 36, 4, 3); // bóng đổ
        box(g, 24, 30, 26, 22, '#f4efe6'); // tủ bồn trắng
        box(g, 26, 14, 22, 16, '#e9eef0'); // bồn sứ
        box(g, 29, 17, 16, 9, '#b8c9d1'); // lòng bồn
        g.fillStyle = '#9aa0a6'; g.fillRect(44, 6, 3, 10); g.fillRect(38, 6, 9, 3); // vòi nước
        box(g, 4, 18, 12, 18, '#2a2d31'); // lưng ghế gội
        box(g, 4, 34, 22, 12, '#2a2d31'); // mặt ghế gội
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(6, 20, 2, 14); // vệt sáng da ghế
        g.fillStyle = '#16181b'; g.fillRect(8, 46, 4, 6); g.fillRect(20, 46, 4, 6); // chân ghế
      }
    };
  }

  /* --- 17. DỰNG MAP NỘI THẤT gym_salon + MẶT TIỀN NGOÀI PHỐ + 4 NPC --- */
  function buildGymSalon() {
    if (typeof MAPS === 'undefined') return; // chưa có MAPS thì thôi
    if (!MAPS[GS_ID]) MAPS[GS_ID] = { n: 'Phòng Gym & Salon', w: 28, h: 18, sp: [14, 15.6], rk: null, base: 'h', fill: [], obj: [], door: [], npc: [] }; // dựng khung map nếu chưa tồn tại
    const M = MAPS[GS_ID]; // map nội thất
    if (!M._gsInit) { // chỉ nạp nội thất 1 lần
      M._gsInit = 1; // đánh dấu đã nạp
      const FL = (t, tx, ty, wt, ht) => ['gs_floor', tx, ty - 1, { t, w: wt * TS, h: ht * TS }]; // sàn phủ ô (tx,ty) rộng wt, cao ht (tile)
      M.fill = (M.fill || []).concat([['o', 1, 3, 13, 13], ['fc', 15, 3, 13, 13], ['u', 12, 16, 4, 2]]); // nền gốc: Gym / Salon / thảm cửa
      M.obj = (M.obj || []).concat([ // toàn bộ vật thể nội thất
        FL('gym', 1, 3, 13, 14), FL('salon', 15, 3, 13, 14), // sàn cao su đen (Gym) + gạch vân đá (Salon)
        ['gs_div', 14, 9], // vách ngăn giữa hai khu (chừa lối ở khu lễ tân)
        ['gs_mirror', 2, 3], ['gs_mirror', 6, 3], ['gs_mirror', 10, 3], // gương dài sát tường Gym
        ['gs_treadmill', 2, 5], ['gs_treadmill', 4, 5], ['gs_treadmill', 6, 5], // hàng máy chạy bộ
        ['gs_rack', 9, 5], ['gs_rack', 12, 5], // hàng giá tạ đôi
        ['gs_bench', 3, 10], ['gs_bench', 6, 10], ['gs_bench', 9, 10], // ghế tập có tạ đòn
        ['gs_smirror', 17, 3, {}], ['gs_smirror', 20, 3, {}], ['gs_smirror', 23, 3, {}], // gương viền đèn bên Salon
        ['gs_chair', 17, 5, { c: '#7a4a2a' }], ['gs_chair', 20, 5, { c: '#26262a' }], ['gs_chair', 23, 5, { c: '#7a4a2a' }], // ghế da nâu/đen
        ['gs_wash', 17, 10], ['gs_wash', 20, 10], // hai bồn gội đầu
        ['gs_desk', 14, 12], // quầy lễ tân (có máy quét thẻ) ở giữa
        ['gs_locker', 3, 15], ['gs_locker', 4, 15], ['gs_locker', 5, 15], // dãy tủ đồ khu Gym
        ['gs_office', 8, 15], ['gs_cabinet', 10, 15], // văn phòng quản lý: bàn + tủ hồ sơ
        ['gs_accrack', 25, 9], // giá phụ kiện Salon
        ['gs_cashier', 22, 14], // quầy thu ngân Salon
        ['clock', 14, 2.2], ['plant', 1.6, 15], ['plant', 26.4, 15], ['lantern', 14.6, 15] // đồng hồ, cây, đèn lồng
      ]);
      M.door = (M.door || []).concat([[12, 16.3, 4, 1.5, 'city', GS_EXIT[0], GS_EXIT[1], 'Ra phố']]); // cửa ra phố
      M.npc = (M.npc || []).concat([ // 4 NPC bản Gọn
        { n: 'Chị Mai (quản lý · lễ tân)', x: 14.5, y: 11.1, say: ['Chào mừng đến Gym & Salon!', 'Tập Gym ' + GYM_COST + ' Xu một lượt, xong là có buff Khỏe khoắn 10 phút.', 'Cắt tóc ' + SALON_COST + ' Xu, đổi kiểu thoải mái nha.'], hair: '#2b2a30', shirt: '#34506b', pants: '#2e3238' }, // quản lý kiêm lễ tân sau quầy
        { n: 'HLV Cường', x: 2.6, y: 8, rt: [[2.6, 8], [11.6, 8], [11.6, 12], [2.6, 12]], pp: 0, rd: 1, sp: 18, say: ['Thở đều nhé, đừng gồng vai.', 'Tập xong bạn sẽ hồi sức nhanh hơn một lúc đó.'], hair: '#1f1f22', shirt: '#d6682a', pants: '#2a2d31' }, // huấn luyện viên đi tuần khu Gym
        { n: 'Thợ tóc Linh', x: 18.7, y: 5.8, say: ['Ngồi ghế đi, mình đổi kiểu cho bạn.', 'Màu tóc nào cũng làm được hết.'], hair: '#8a3a2a', shirt: '#f2f2f0', pants: '#26262a' }, // thợ tóc số 1
        { n: 'Thợ tóc Duy', x: 21.7, y: 5.8, say: ['Mũ, kính hay nơ đều có sẵn nè.', 'Gội đầu thư giãn thì cứ ghé bồn bên kia.'], hair: '#2b2a30', shirt: '#f2f2f0', pants: '#26262a' } // thợ tóc số 2
      ]);
    }

    const C = MAPS.city; // map thành phố
    const hasDoor = !!(C && Array.isArray(C.door) && C.door.some((d) => d[4] === GS_ID)); // thành phố đã có cửa vào tòa này chưa?
    if (C && Array.isArray(C.obj) && !C._gsFront && !hasDoor) { // chưa có thì thêm mặt tiền + cửa
      C._gsFront = 1; // đánh dấu đã thêm
      C.obj.push(['gs_front', GS_TX, GS_TY]); // mặt tiền chia đôi
      C.door.push([(GS_TX + 0.5) - 20 / TS, (GS_TY + 1) - 6 / TS, 40 / TS, 28 / TS, GS_ID, M.sp[0], M.sp[1], 'Phòng Gym & Salon']); // cửa vào
      if (typeof ENGINE !== 'undefined' && ENGINE.m && ENGINE.m.id === 'city' && KIND.gs_front) { // map city đang chạy sẵn → thêm trực tiếp
        const K = KIND.gs_front; // định nghĩa mặt tiền
        const ob = { k: 'gs_front', x: (GS_TX + 0.5) * TS, y: (GS_TY + 1) * TS, o: {}, w: K.w, h: K.h }; // vật thể mặt tiền
        ENGINE.m.objs.push(ob); // thêm vào danh sách vẽ
        K.cols(ob).forEach((c) => ENGINE.m.sol.push(c)); // thêm vùng va chạm
        ENGINE.m.doors.push({ x: ob.x - 20, y: ob.y - 6, w: 40, h: 28, to: GS_ID, sx: M.sp[0], sy: M.sp[1], l: 'Phòng Gym & Salon' }); // thêm cửa vào
      }
    }
    try { // điểm dịch chuyển trên Bản đồ Thế giới [M]
      if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined' && !hasDoor) { // chỉ thêm nếu chưa có
        if (!WMAP._z.some((z) => z.id === GS_ID)) { // chưa có điểm này
          const MW = 380, MH = 240, tx = GS_TX + 0.5, ty = GS_TY; // kích thước bản đồ thu nhỏ + vị trí
          const x = tx / GEO.W * MW, y = ty / GEO.H * MH; // đổi sang tọa độ bản đồ thu nhỏ
          WMAP._z.push({ id: GS_ID, open: 1, to: ['city', GS_EXIT[0], GS_EXIT[1]], l: 'Phòng Gym & Salon', s: 'Gym · Salon', gp: 'Đại lộ Ven Sông Tây', tx, ty, col: '#d6682a', d: 'Tập Gym (' + GYM_COST + ' Xu) nhận buff Khỏe khoắn, hoặc cắt tóc Salon (' + SALON_COST + ' Xu).', x, y, hv: 0, rc: [x - 20, y - 16, 40, 32] }); // thêm điểm dịch chuyển
        }
      }
    } catch (e) { /* không chặn game nếu bản đồ thế giới khác cấu trúc */ } // bỏ qua lỗi cấu trúc
  }

  registerGymKinds(); // đăng ký các loại vật thể
  buildGymSalon(); // dựng map + mặt tiền
  if (hasSavedLook) applyLook(look); // áp lại kiểu tóc đã lưu lên nhân vật
  refreshHud(); // hiện icon buff nếu còn hạn

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.load === 'function') { // hook nạp map
    const _gsLoad = ENGINE.load; // giữ hàm gốc
    ENGINE.load = function(id, ...args) { // bọc hàm nạp map
      const r = _gsLoad.call(this, id, ...args); // gọi hàm gốc
      if (hasSavedLook) applyLook(look); // nhân vật có thể được tạo lại → áp lại kiểu tóc
      return r; // trả kết quả gốc
    };
  }

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.update === 'function') { // hook vòng cập nhật (khóa phím khi tập + hồi Thể lực)
    const _gsUpdate = ENGINE.update; // giữ hàm gốc
    ENGINE.update = function(dt) { // bọc vòng cập nhật
      if (gym.on) this.keys = {}; // đang tập thì đứng yên tại máy
      const s0 = buffOn() ? vitalGet('stamina') : null; // Thể lực trước khung (chỉ đọc khi có buff)
      const r = _gsUpdate.call(this, dt); // chạy vòng cập nhật gốc (gồm 15_sinh_ly_nguoi_choi.js)
      if (s0 !== null) { // có buff và đọc được Thể lực
        const d = (vitalGet('stamina') || 0) - s0; // lượng Thể lực vừa hồi trong khung này
        if (d > 0 && d < 3) vitalAdd('stamina', d * BUFF_BONUS); // cộng thêm 35% (bỏ qua các cú nhảy lớn như ăn đồ)
      }
      return r; // trả kết quả gốc
    };
  }

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.use === 'function') { // hook phím tương tác [E]
    const _gsUse = ENGINE.use; // giữ hàm gốc
    ENGINE.use = function() { // bọc hàm tương tác
      const p = this.p; // nhân vật
      if (p && !p.sit && typeof this.tg === 'function') { // đang đứng và có hàm tìm mục tiêu
        const t = this.tg(); // mục tiêu gần nhất
        if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) { // mục tiêu là vật thể tương tác
          const ac = KIND[t.o.k].act; // loại hành động
          if (ac === 'gym_train') { startGym(t.o); return; } // bấm tập Gym
          if (ac === 'salon_sit') { openSalon(); return; } // ngồi ghế Salon
          if (ac === 'salon_wash') { toast('Gội đầu thư giãn một lát… (miễn phí, chỉ để cho đã)'); return; } // bồn gội: chỉ thông báo
          if (ac === 'gs_locker') { toast('Tủ đồ của phòng Gym: cất đồ rồi hãy tập cho nhẹ người nhé.'); return; } // tủ đồ: chỉ thông báo
          if (ac === 'gs_info') { toast('Gym ' + GYM_COST + ' Xu/lượt (buff Khỏe khoắn 10 phút) · Salon ' + SALON_COST + ' Xu/lần cắt tóc.'); return; } // quầy lễ tân: báo giá
        }
      }
      return _gsUse.apply(this, arguments); // không phải việc của mình → giao lại hàm gốc
    };
  }

  /* --- 11. PUBLIC API (window.HAN_RECYCLE) --- */
  window.HAN_RECYCLE = {
    types: TYPES,
    bagMax: BAG_MAX,
    getBag: () => Object.assign({}, bag),
    bagCount,
    spotCount: () => spots.length,
    openExchange: renderModal,
    positions: { recycle: { tx: GATE_TX, ty: GATE_TY }, gymSalon: { tx: GS_TX, ty: GS_TY } }, // cho 17b (Shipper)
    sellAll: () => sell(null),
    respawnNow: () => maybeWave(true)   // dùng khi test
  };

  window.HAN_GYM_SALON = { // API cho module khác + dùng khi test
    regenMul: () => (buffOn() ? 1 + BUFF_BONUS : 1), // hệ số hồi Thể lực (15_sinh_ly có thể đọc trực tiếp)
    buffLeftMs: buffLeft, // ms còn lại của buff Khỏe khoắn
    giveBuff, // cấp buff ngay (test)
    openSalon, // mở bảng Salon (test)
    getLook: () => Object.assign({}, look), // kiểu tóc hiện tại
    applyLook, // áp kiểu lên nhân vật
    drawLook, // vẽ đầu/tóc/phụ kiện (bộ vẽ nhân vật có thể gọi)
    isPhotoSkin // đang dùng skin ảnh?
  };
})();
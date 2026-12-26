'use strict';
/* ===== MODULE 19: TRUNG TÂM VĂN HÓA · SÀN BĐS & TÒA ÁN NHỎ · BỎ PHIẾU TUẦN · PHẠT & AUDIT_LOG (ĐỢT 4) ===== */
(() => {
  if (window.HAN_CIVIC_LAW) return;

  const TS = (typeof T === 'number') ? T : 32;
  // Ô ưu tiên; vị trí cuối do resolvePositions() tìm chỗ trống gần nhất
  let CUL_TX = 28.0, CUL_TY = 38.0; // phía Tây Quảng trường
  let CRT_TX = 39.5, CRT_TY = 66.0; // phía Tây Đại lộ Ven Sông
  let posLocked = false;

  // Vùng cấm [x1, y1, x2, y2] theo ô
  const PLAZA = [33, 32.5, 45, 46];
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const toRect = (p) => Array.isArray(p) ? [p[0], p[1], p[0] + p[2], p[1] + p[3]]
    : [p.x != null ? p.x : p.tx, p.y != null ? p.y : p.ty, (p.x != null ? p.x : p.tx) + p.w, (p.y != null ? p.y : p.ty) + p.h];

  // CITY.surfAt / isRoad / isWater nhận tọa độ pixel; surfAt == 0 là đất trống
  function isOpenGround(r) {
    if (typeof CITY === 'undefined') return true;
    const nx = Math.ceil((r[2] - r[0]) * 2), ny = Math.ceil((r[3] - r[1]) * 2);
    for (let i = 0; i <= nx; i++) {
      for (let j = 0; j <= ny; j++) {
        const x = (r[0] + (r[2] - r[0]) * i / nx) * TS, y = (r[1] + (r[3] - r[1]) * j / ny) * TS;
        if (CITY.surfAt && CITY.surfAt(x, y) !== 0) return false;
        if ((CITY.isRoad && CITY.isRoad(x, y)) || (CITY.isWater && CITY.isWater(x, y))) return false;
      }
    }
    return true;
  }

  function isFree(tx, ty, K, m, taken) {
    const cx = tx + 0.5, by = ty + 1, hw = K.w / 2 / TS;
    const body = [cx - hw, by - K.h / TS, cx + hw, by];
    const entry = [tx - 1, by, tx + 2, ty + 3]; // cửa vào + chỗ bước ra
    const pad = [body[0] - 0.5, body[1] - 0.5, body[2] + 0.5, body[3] + 0.5]; // cách đường/vỉa hè 0.5 ô
    const both = (r) => hit(body, r) || hit(entry, r);
    const G = typeof GEO !== 'undefined' ? GEO : {};
    const br = G.WOOD_BR ? toRect(G.WOOD_BR) : [48, 63.9, 56.5, 66.1];
    if (both(PLAZA) || both(br) || taken.some(both)) return false;
    if ((G.PLOTS || []).some((p) => both(toRect(p)))) return false;
    if (!isOpenGround(pad) || !isOpenGround(entry)) return false;
    if (!m) return true;
    const px = (r) => r.map((v) => v * TS);
    const a = px(body), b = px(entry);
    const clash = (r) => hit(a, r) || hit(b, r);
    const own = (k) => k === 'culture_center_bld' || k === 'realestate_court_bld';
    return !(m.sol || []).some(clash) && !(m.objs || []).some((o) => {
      const k = KIND[o.k] || {}, w = o.w || k.w, h = o.h || k.h;
      return !own(o.k) && w >= 2 * TS && h && clash([o.x - w / 2, o.y - h, o.x + w / 2, o.y]);
    });
  }

  // Quét các ô quanh vị trí ưu tiên, gần trước xa sau
  function nearest(name, ax, ay, K, m, taken) {
    const list = [];
    for (let dx = -12; dx <= 12; dx += 0.5) for (let dy = -12; dy <= 12; dy += 0.5) list.push([ax + dx, ay + dy, dx * dx + dy * dy]);
    list.sort((a, b) => a[2] - b[2]);
    const f = list.find(([tx, ty]) => isFree(tx, ty, K, m, taken));
    if (!f) console.warn('[HAN_CIVIC_LAW] ' + name + ': không tìm được đất trống, dùng vị trí ưu tiên', ax, ay);
    return f ? [f[0], f[1]] : [ax, ay];
  }

  function resolvePositions(m) {
    if (posLocked || typeof KIND === 'undefined' || !KIND.culture_center_bld || !KIND.realestate_court_bld) return;
    // Chừa chỗ Gym & Salon (file 18) kể cả khi chưa có m
    const gs = window.HAN_RECYCLE && window.HAN_RECYCLE.positions && window.HAN_RECYCLE.positions.gymSalon;
    const taken = gs ? [[gs.tx + 0.5 - 88 / TS, gs.ty + 1 - 112 / TS, gs.tx + 0.5 + 88 / TS, gs.ty + 2.5]] : [];
    const K1 = KIND.culture_center_bld, K2 = KIND.realestate_court_bld;
    [CUL_TX, CUL_TY] = nearest('Văn hóa', 28, 38, K1, m, taken);
    taken.push([CUL_TX + 0.5 - K1.w / 2 / TS, CUL_TY + 1 - K1.h / TS, CUL_TX + 0.5 + K1.w / 2 / TS, CUL_TY + 3]);
    [CRT_TX, CRT_TY] = nearest('Tòa án', 39.5, 66, K2, m, taken);
    if (m) posLocked = true;
    syncPositions();
  }

  // Đồng bộ cửa thoát, cửa vào thành phố và điểm trên bản đồ theo CUL_* / CRT_*
  function syncPositions() {
    [['culture_center', CUL_TX, CUL_TY], ['realestate_court', CRT_TX, CRT_TY]].forEach(([id, tx, ty]) => {
      if (typeof MAPS !== 'undefined') {
        const exit = MAPS[id] && MAPS[id].door && MAPS[id].door.find((d) => d[4] === 'city');
        if (exit) { exit[5] = tx; exit[6] = ty + 2.3; }
        const enter = MAPS.city && MAPS.city.door && MAPS.city.door.find((d) => d[4] === id);
        if (enter) { enter[0] = tx - 1; enter[1] = ty + 0.6; }
      }
      const z = typeof WMAP !== 'undefined' && WMAP && WMAP._z && WMAP._z.find((v) => v.id === id);
      if (z && typeof GEO !== 'undefined') {
        const x = tx / GEO.W * 380, y = ty / GEO.H * 240;
        Object.assign(z, { to: ['city', tx, ty + 2.4], tx, ty, x, y, rc: [x - 20, y - 16, 40, 32] });
      }
    });
  }
  const LOCAL_KEY = 'han_law_culture_v1';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const rnd = Math.round;
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  function getSbCfg() {
    const ext = window.HanExt || {};
    const u = ext.user || {};
    const url = ext.supabaseUrl || window.SUPABASE_URL || '';
    const key = ext.supabaseAnonKey || window.SUPABASE_ANON_KEY || '';
    const uid = u.userId || u.id || window.HAN_USER_ID || '';
    const name = u.name || u.displayName || 'Công dân';
    return { url: String(url).replace(/\/$/, ''), key, uid: String(uid || 'guest_local'), name: String(name), online: Boolean(url && key && uid && !String(uid).startsWith('guest_')) };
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
      const data = await res.json().catch(() => ({}));
      return res.ok ? data : { ok: false, error: data.message || ('HTTP ' + res.status) };
    } catch (e) { return { ok: false, error: 'network_error' }; }
  }

  async function queryTable(path) {
    const c = getSbCfg();
    if (!c.online) return null;
    try {
      const res = await fetch(c.url + '/rest/v1/' + path, {
        headers: { 'apikey': c.key, 'Authorization': 'Bearer ' + c.key }
      });
      return res.ok ? await res.json() : null;
    } catch (e) { return null; }
  }

  const localDb = (() => {
    const def = {
      quizDay: -1,
      votedPolls: {},
      pollCounts: [3, 2, 1],
      violations: [],
      leases: [],
      audit: []
    };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveLocal = () => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(localDb)); } catch (e) {} };

  function hasCitizenCard() {
    if (window.HAN_CIVIC && typeof window.HAN_CIVIC.getDocs === 'function') {
      try { return !!window.HAN_CIVIC.getDocs().citizenId; } catch (e) { return true; }
    }
    return true;
  }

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

  /* --- 1. ĐỒ HỌA 2.5D SẮC NÉT CHO 2 TÒA CUỐI (26 & 28) --- */
  function registerKindsAndMaps() {
    if (typeof KIND !== 'undefined') {
      if (!KIND.culture_center_bld) {
        KIND.culture_center_bld = {
          w: 176, h: 142, col: [80, 26], sh: 42, lt: [0, -50, 92, 0.58],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(14, 52, 156, 86);
            box(g, 10, 44, 156, 90, '#efe8dc', '#8c8070');
            // Mái vòm cổ điển + gờ đá
            box(g, 4, 24, 168, 22, '#991b1b', '#450a0a');
            box(g, 30, 10, 116, 16, '#1e293b', '#0f172a');
            g.fillStyle = '#fde047'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('TRUNG TÂM VĂN HÓA & BẢO TÀNG', 88, 21);
            // Hàng cột mặt tiền + áp phích triển lãm
            [20, 46, 120, 146].forEach((x) => box(g, x, 50, 10, 74, '#f8fafc', '#94a3b8'));
            box(g, 33, 62, 10, 24, '#b45309', '#78350f');
            box(g, 133, 62, 10, 24, '#0f766e', '#134e4a');
            // Bậc tam cấp + cửa chính
            box(g, 66, 74, 44, 54, '#7f1d1d', '#450a0a');
            box(g, 56, 126, 64, 8, '#cbd5e1', '#64748b');
          }
        };
      }
      if (!KIND.realestate_court_bld) {
        KIND.realestate_court_bld = {
          w: 184, h: 142, col: [84, 26], sh: 42, lt: [0, -50, 92, 0.58],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(12, 52, 166, 86);
            // Cánh trái: Sàn BĐS hiện đại kính xanh
            box(g, 8, 42, 84, 92, '#e2e8f0', '#475569');
            box(g, 14, 54, 72, 46, '#7dd3fc', '#0369a1');
            g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(20, 56, 8, 42); g.fillRect(34, 56, 4, 42);
            // Cánh phải: Tòa án nhỏ ốp đá kem cổ điển + cột trụ
            box(g, 92, 42, 84, 92, '#f5eedc', '#8c7d63');
            [98, 162].forEach((x) => box(g, x, 48, 8, 76, '#ffffff', '#94a3b8'));
            box(g, 118, 78, 32, 54, '#5c3520', '#2b180e');
            // Mái + biển tên kép
            box(g, 4, 22, 176, 22, '#1e3a5f', '#0f172a');
            g.fillStyle = '#fef08a'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('SÀN BĐS  |  TÒA ÁN NHỎ ⚖', 92, 36);
          }
        };
      }
      if (!KIND.cul_stage_desk) {
        KIND.cul_stage_desk = {
          w: 96, h: 50, col: [44, 14], sh: 26,
          act: 'open_culture_quiz', lab: 'Sân khấu Đố vui cuối tuần & Bảng Vinh danh [E]',
          d(g) {
            box(g, 4, 12, 88, 36, '#7f1d1d', '#450a0a');
            box(g, 10, 16, 76, 26, '#9a5b32', '#451a03');
            box(g, 38, 6, 20, 16, '#1e293b', '#0f172a');
            g.fillStyle = '#fde047'; g.fillRect(44, 10, 8, 4);
          }
        };
      }
      if (!KIND.bds_desk) {
        KIND.bds_desk = {
          w: 78, h: 48, col: [34, 14], sh: 24,
          act: 'open_realestate', lab: 'Sàn Giao dịch BĐS · Thuê mặt bằng kinh doanh [E]',
          d(g) {
            box(g, 4, 14, 70, 32, '#1e3a8a', '#0f172a');
            box(g, 12, 6, 54, 16, '#86efac', '#15803d'); // sa bàn khu đất
            box(g, 18, 9, 10, 8, '#f8fafc', '#475569');
            box(g, 34, 8, 12, 9, '#fbbf24', '#92400e');
          }
        };
      }
      if (!KIND.court_bench) {
        KIND.court_bench = {
          w: 84, h: 50, col: [38, 14], sh: 26,
          act: 'open_court_law', lab: 'Tòa án nhỏ · Khiếu nại phạt nguội · Bỏ phiếu & Nhật ký [E]',
          d(g) {
            box(g, 4, 14, 76, 34, '#5c3520', '#2b180e');
            box(g, 10, 18, 64, 8, '#9a5b32', '#451a03');
            box(g, 36, 4, 12, 12, '#dc2626', '#7f1d1d');
            g.fillStyle = '#fde047'; g.fillRect(40, 8, 4, 4);
          }
        };
      }
      if (!KIND.cul_speaker) {
        KIND.cul_speaker = {
          w: 24, h: 42, col: [10, 9], sh: 12,
          d(g) {
            box(g, 3, 4, 18, 34, '#1e293b', '#0f172a');
            g.fillStyle = '#475569';
            g.beginPath(); g.arc(12, 14, 5, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.arc(12, 28, 6, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#0f172a';
            g.beginPath(); g.arc(12, 14, 2, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.arc(12, 28, 2.5, 0, Math.PI * 2); g.fill();
          }
        };
      }
      if (!KIND.cul_glass_case) {
        KIND.cul_glass_case = {
          w: 44, h: 48, col: [19, 12], sh: 16,
          d(g) {
            box(g, 4, 24, 36, 20, '#5c3520', '#2b180e');
            box(g, 5, 5, 34, 20, '#bae6fd', '#0284c7');
            // Hiện vật gốm / trống đồng nhỏ bên trong tủ kính
            box(g, 16, 12, 12, 10, '#d97706', '#78350f');
            g.fillStyle = 'rgba(255,255,255,0.34)';
            g.fillRect(8, 7, 4, 16); g.fillRect(15, 7, 2, 16);
          }
        };
      }
      if (!KIND.cul_trophy_board) {
        KIND.cul_trophy_board = {
          w: 62, h: 52, col: [28, 12], sh: 16,
          d(g) {
            box(g, 3, 4, 56, 42, '#7f1d1d', '#450a0a');
            box(g, 7, 8, 48, 34, '#fef3c7', '#b45309');
            // Cúp vàng & giấy khen
            [14, 28, 42].forEach((x) => {
              box(g, x, 14, 8, 10, '#f59e0b', '#92400e');
              g.fillStyle = '#b45309'; g.fillRect(x + 2, 24, 4, 4);
            });
            g.fillStyle = '#991b1b'; g.fillRect(12, 32, 38, 3);
            g.fillStyle = '#78350f'; g.fillRect(16, 37, 30, 2);
          }
        };
      }
      if (!KIND.cul_aud_bench) {
        KIND.cul_aud_bench = {
          w: 68, h: 26, col: [30, 8], sh: 10,
          d(g) {
            box(g, 2, 4, 64, 9, '#991b1b', '#450a0a');
            box(g, 2, 13, 64, 9, '#b91c1c', '#450a0a');
            for (let x = 18; x < 62; x += 16) {
              g.fillStyle = '#450a0a'; g.fillRect(x, 4, 1, 18);
            }
          }
        };
      }
      if (!KIND.law_file_cab) {
        KIND.law_file_cab = {
          w: 38, h: 48, col: [16, 11], sh: 14,
          d(g) {
            box(g, 3, 4, 32, 40, '#64748b', '#1e293b');
            [14, 24, 34].forEach((y) => {
              g.fillStyle = '#1e293b'; g.fillRect(4, y, 30, 1);
              g.fillStyle = '#e2e8f0'; g.fillRect(15, y - 6, 8, 3);
            });
          }
        };
      }
      if (!KIND.bds_price_board) {
        KIND.bds_price_board = {
          w: 64, h: 48, col: [28, 10], sh: 14,
          d(g) {
            box(g, 3, 4, 58, 36, '#1e3a8a', '#0f172a');
            box(g, 7, 8, 50, 28, '#f8fafc', '#64748b');
            g.fillStyle = '#0284c7'; g.fillRect(10, 11, 44, 4);
            g.fillStyle = '#16a34a'; g.fillRect(10, 18, 26, 3);
            g.fillStyle = '#f59e0b'; g.fillRect(10, 24, 32, 3);
            g.fillStyle = '#dc2626'; g.fillRect(10, 30, 22, 3);
            box(g, 14, 40, 5, 7, '#475569', '#0f172a');
            box(g, 45, 40, 5, 7, '#475569', '#0f172a');
          }
        };
      }
      if (!KIND.court_party_desk) {
        KIND.court_party_desk = {
          w: 58, h: 34, col: [26, 10], sh: 12,
          d(g) {
            box(g, 3, 8, 52, 22, '#78350f', '#451a03');
            box(g, 5, 10, 48, 10, '#92400e', '#451a03');
            box(g, 10, 11, 14, 8, '#f8fafc', '#64748b'); // tập hồ sơ
            box(g, 36, 12, 8, 6, '#1e293b', '#0f172a'); // micro
          }
        };
      }
      if (!KIND.court_gallery_bench) {
        KIND.court_gallery_bench = {
          w: 68, h: 24, col: [30, 8], sh: 10,
          d(g) {
            box(g, 2, 4, 64, 8, '#5c3520', '#2b180e');
            box(g, 2, 12, 64, 8, '#78350f', '#2b180e');
          }
        };
      }
    }

    if (typeof MAPS !== 'undefined') {
      if (!MAPS.culture_center) {
        MAPS.culture_center = {
          n: 'Trung tâm Văn hóa & Bảo tàng', w: 26, h: 18, sp: [13, 15.2], rk: null, base: 'h',
          fill: [['w', 1, 3, 24, 13], ['c', 11, 8, 4, 8], ['u', 11, 16, 4, 2]],
          obj: [
            // Sân khấu chính & loa 2 bên
            ['cul_stage_desk', 13.0, 6.0],
            ['cul_speaker', 9.2, 5.8], ['cul_speaker', 16.8, 5.8],
            // Hàng ghế khán giả đối xứng 2 bên lối đi giữa
            ['cul_aud_bench', 9.6, 9.6], ['cul_aud_bench', 16.4, 9.6],
            ['cul_aud_bench', 9.6, 11.8], ['cul_aud_bench', 16.4, 11.8],
            ['cul_aud_bench', 9.6, 14.0], ['cul_aud_bench', 16.4, 14.0],
            // Khu Bảo tàng & Bảng Vinh danh (cánh trái)
            ['cul_trophy_board', 4.2, 5.2],
            ['cul_glass_case', 3.0, 8.2],
            ['cul_glass_case', 3.0, 11.2],
            ['cul_glass_case', 3.0, 14.2],
            ['table', 6.0, 12.8], ['chair', 5.0, 13.1], ['chair', 7.0, 13.1],
            // Khu Đố vui & Tra cứu triển lãm (cánh phải)
            ['cul_trophy_board', 21.8, 5.2],
            ['cul_glass_case', 23.0, 8.2],
            ['cul_glass_case', 23.0, 11.2],
            ['table', 20.4, 11.2], ['chair', 19.3, 11.5], ['chair', 21.5, 11.5],
            ['table', 20.4, 14.2], ['chair', 19.3, 14.5], ['chair', 21.5, 14.5],
            ['plant', 1.8, 5.2], ['plant', 24.2, 5.2],
            ['plant', 1.8, 15.2], ['plant', 24.2, 15.2]
          ],
          door: [[11, 16.4, 4, 1.6, 'city', CUL_TX, CUL_TY + 2.3, 'Ra Quảng trường Văn hóa']],
          npc: [
            { n: 'Giám đốc · MC Thảo', x: 13 * TS, y: 4.8 * TS, dir: 0, hair: '#1e293b', shirt: '#991b1b', pants: '#1e293b', say: ['Chào mừng đến Trung tâm Văn hóa! Bấm [E] lên sân khấu để chơi Đố vui cuối tuần (+40 Xu) và xem Bảng Vinh danh!'] },
            { n: 'Hướng dẫn viên An', x: 6 * TS, y: 9.8 * TS, dir: 0, hair: '#451a03', shirt: '#0f766e', pants: '#1e293b', say: ['Khu bảo tàng trưng bày thành tích xuất sắc của học viên Hân Academy!'] },
            { n: 'Kỹ thuật sân khấu Bình', x: 20 * TS, y: 9.8 * TS, dir: 2, hair: '#334155', shirt: '#475569', pants: '#0f172a', say: ['Hệ thống loa, đèn sân khấu luôn sẵn sàng cho hội diễn và lễ hội!'] }
          ]
        };
      }
      if (!MAPS.realestate_court) {
        MAPS.realestate_court = {
          n: 'Sàn Giao dịch BĐS & Tòa án nhỏ', w: 26, h: 18, sp: [13, 15.2], rk: null, base: 'h',
          fill: [['o', 1, 3, 11, 13], ['w', 13, 3, 12, 13], ['c', 11, 8, 4, 8], ['u', 11, 16, 4, 2]],
          obj: [
            // Cánh trái: Sàn Giao dịch BĐS (sa bàn, bảng giá, tủ hồ sơ, 3 bàn tư vấn)
            ['bds_price_board', 3.8, 5.0],
            ['law_file_cab', 9.2, 5.0],
            ['bds_desk', 6.5, 7.2],
            ['table', 3.6, 10.4], ['chair', 2.5, 10.7], ['chair', 4.7, 10.7],
            ['table', 8.4, 10.4], ['chair', 7.3, 10.7], ['chair', 9.5, 10.7],
            ['table', 4.2, 13.8], ['chair', 3.1, 14.1], ['chair', 5.3, 14.1],
            ['court_gallery_bench', 8.4, 14.0],
            // Cánh phải: Tòa án nhỏ (bục thẩm phán, bàn nguyên đơn/bị đơn, 2 hàng dự thính, góc tư vấn)
            ['court_bench', 19.0, 6.0],
            ['law_file_cab', 15.2, 5.2],
            ['law_file_cab', 22.8, 5.2],
            ['court_party_desk', 16.4, 9.2], ['chair', 15.5, 10.2], ['chair', 17.3, 10.2],
            ['court_party_desk', 21.6, 9.2], ['chair', 20.7, 10.2], ['chair', 22.5, 10.2],
            ['court_gallery_bench', 16.6, 12.2], ['court_gallery_bench', 21.4, 12.2],
            ['court_gallery_bench', 16.6, 14.2],
            ['table', 21.6, 14.2], ['chair', 20.5, 14.5], ['chair', 22.7, 14.5],
            ['plant', 1.8, 5.0], ['plant', 24.2, 5.0],
            ['plant', 1.8, 15.0], ['plant', 24.2, 15.0]
          ],
          door: [[11, 16.4, 4, 1.6, 'city', CRT_TX, CRT_TY + 2.3, 'Ra Đại lộ Hành chính']],
          npc: [
            { n: 'Giám đốc Sàn BĐS Khang', x: 6.5 * TS, y: 5.4 * TS, dir: 0, hair: '#1e293b', shirt: '#1d4ed8', pants: '#0f172a', say: ['Muốn thuê Sạp chợ, Quầy nhỏ hay Cửa hàng kinh doanh? Bấm [E] tại bàn sa bàn nhé!'] },
            { n: 'Môi giới Huyền', x: 4.5 * TS, y: 8.5 * TS, dir: 3, hair: '#78350f', shirt: '#0284c7', pants: '#1e293b', say: ['Giá thuê mặt bằng niêm yết rõ ràng từ 150 đến 2.500 Xu/tuần theo Mục 10.5!'] },
            { n: 'Thẩm phán Minh', x: 19.0 * TS, y: 4.9 * TS, dir: 0, hair: '#334155', shirt: '#111827', pants: '#0f172a', say: ['Bị phạt nguội chưa thỏa đáng? Bấm [E] tại bục Tòa án để nộp đơn khiếu nại công bằng!'] },
            { n: 'Tư vấn pháp lý Trang', x: 22.0 * TS, y: 8.5 * TS, dir: 2, hair: '#451a03', shirt: '#475569', pants: '#1e293b', say: ['Bạn cũng có thể xem Bỏ phiếu tuần và Nhật ký minh bạch (audit_log) ngay tại đây!'] }
          ]
        };
      }
    }

    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      const addZ = (id, tx, ty, l, s, gp, col, d) => {
        if (WMAP._z.some((z) => z.id === id)) return;
        const x = tx / GEO.W * 380, y = ty / GEO.H * 240;
        WMAP._z.push({ id, open: 1, to: ['city', tx, ty + 2.4], l, s, gp, tx, ty, col, d, x, y, hv: 0, rc: [x - 20, y - 16, 40, 32] });
      };
      addZ('culture_center', CUL_TX, CUL_TY, 'Trung tâm Văn hóa & Bảo tàng', '🏛️ Văn hóa', 'Khu Trung tâm', '#b91c1c', 'Sân khấu Đố vui cuối tuần kiếm Xu, Bảo tàng & Bảng Vinh danh học viên.');
      addZ('realestate_court', CRT_TX, CRT_TY, 'Sàn BĐS & Tòa án nhỏ', '⚖️ BĐS & Tòa án', 'Khu Hành chính', '#1e40af', 'Thuê mặt bằng kinh doanh, khiếu nại phạt nguội, bỏ phiếu tuần & Nhật ký minh bạch.');
    }
  }

  function placeBuildingsOnCity(m) {
    if (!m || m.id !== 'city') return;
    resolvePositions(m);
    const put = (k, tx, ty, toMap, lbl) => {
      if (!KIND[k]) return;
      if (!m.objs.some((o) => o.k === k)) {
        const K = KIND[k];
        const ob = { k, x: (tx + 0.5) * TS, y: (ty + 1) * TS, o: {}, w: K.w, h: K.h };
        m.objs.push(ob);
        m.sol.push([ob.x - K.col[0], ob.y - K.col[1], ob.x + K.col[0], ob.y]);
        m.lights.push({ x: ob.x + K.lt[0], y: ob.y + K.lt[1], r: K.lt[2], a: K.lt[3] });
      }
      if (Array.isArray(MAPS.city && MAPS.city.door) && !MAPS.city.door.some((d) => d[4] === toMap)) {
        MAPS.city.door.push([tx - 1, ty + 0.6, 3, 1.4, toMap, 13, 14.8, lbl]);
      }
      // Cửa của map đang chạy
      if (Array.isArray(m.doors)) {
        const door = { x: (tx - 1) * TS, y: (ty + 0.6) * TS, w: 3 * TS, h: 1.4 * TS, to: toMap, sx: 13, sy: 14.8, l: lbl };
        const old = m.doors.find((d) => d.to === toMap);
        if (old) Object.assign(old, { x: door.x, y: door.y });
        else m.doors.push(door);
      }
    };
    put('culture_center_bld', CUL_TX, CUL_TY, 'culture_center', 'Vào Trung tâm Văn hóa & Bảo tàng');
    put('realestate_court_bld', CRT_TX, CRT_TY, 'realestate_court', 'Vào Sàn BĐS & Tòa án nhỏ');
  }

  /* --- 2. ĐỐ VUI CUỐI TUẦN & BẢNG VINH DANH (TRUNG TÂM VĂN HÓA) --- */
  const QUIZ_BANK = [
    { q: 'Thủ tục làm Thẻ Công dân lần đầu tại Trung tâm Hành chính có lệ phí bao nhiêu?', opts: ['0 Xu (Miễn phí)', '50 Xu', '100 Xu'], ans: 0 },
    { q: 'Thuế TNCN cuối tuần tại Thành phố Hân Academy miễn thuế ở mức thu nhập tuần nào?', opts: ['Đến 300 Xu', 'Đến 700 Xu', 'Đến 1.500 Xu'], ans: 1 },
    { q: 'Khi làm việc từ ca thứ 4 trở đi trong cùng 1 ngày game, lương ca thay đổi thế nào?', opts: ['Tăng gấp đôi', 'Giữ nguyên 100%', 'Giảm còn 50% để chống cày quá sức'], ans: 2 },
    { q: 'Mức phạt chuẩn cho hành vi vượt đèn đỏ theo Mục 10.4 là bao nhiêu Xu?', opts: ['40 Xu', '80 Xu', '200 Xu'], ans: 1 },
    { q: 'Nộp tiền phạt sớm trong vòng 1 ngày game được giảm bao nhiêu phần trăm?', opts: ['Giảm 10%', 'Giảm 20%', 'Không giảm'], ans: 1 },
    { q: 'Tiền phạt vi phạm giao thông được chuyển vào đâu để đảm bảo công bằng?', opts: ['Ví cá nhân CSGT', 'Quỹ Ngân sách Nhà nước', 'Xóa bỏ khỏi hệ thống'], ans: 1 },
    { q: 'Nơi nào dùng để khiếu nại biên bản phạt nguội và xét xử hoàn tiền?', opts: ['Showroom xe', 'Tòa án nhỏ', 'Quán Café'], ans: 1 },
    { q: 'Loại pháo hoa nào người dân có Thẻ Công dân được phép dùng ở khu an toàn dịp lễ?', opts: ['Pháo nổ', 'Pháo hoa không gây tiếng nổ', 'Mọi loại pháo'], ans: 1 },
    { q: 'Mỗi người chơi được gửi tối đa bao nhiêu Xu Lì xì cho 1 người bạn mỗi ngày?', opts: ['50 Xu (miễn thuế)', '500 Xu', 'Không giới hạn'], ans: 0 },
    { q: 'Số điện thoại đường dây nóng của Trạm Cứu hỏa Thành phố là gì?', opts: ['113', '114', '115'], ans: 1 }
  ];

  let quizSession = null;

  async function openCultureModal(tab) {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'culture';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const curTab = tab || 'quiz';
    const dayIdx = (window.HAN_CLOCK && typeof window.HAN_CLOCK.day === 'number') ? window.HAN_CLOCK.day : new Date().getDay();
    const isWeekend = (dayIdx === 0 || dayIdx === 6);
    const reward = isWeekend ? 60 : 40;

    let html = '<h3><span>🏛️ TRUNG TÂM VĂN HÓA & BẢO TÀNG</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="tabs">' +
      '<button id="culTabQ" class="' + (curTab === 'quiz' ? 'on' : '') + '">🔔 Đố vui kiến thức (+' + reward + ' Xu)</button>' +
      '<button id="culTabH" class="' + (curTab === 'hall' ? 'on' : '') + '">🏆 Bảng Vinh danh</button>' +
      '</div>';

    if (curTab === 'quiz') {
      if (localDb.quizDay === dayIdx) {
        html += '<div class="card" style="padding:12px">Bạn đã nhận thưởng Đố vui hôm nay rồi! Quay lại vào ngày game tiếp theo nhé.</div>';
      } else if (!quizSession) {
        html += '<div class="card" style="padding:12px">' +
          '<b>🔔 Đố vui Kiến thức & Luật Thành phố</b>' +
          '<p style="margin:6px 0;font-size:12px">Trả lời đúng ít nhất <b>3/5 câu</b> để nhận ngay <b>' + reward + ' Xu</b>' + (isWeekend ? ' (Đang nhân ×1.5 Cuối tuần!)' : '') + '.</p>' +
          '<button id="culStartQuiz" class="on">Bấm chuông bắt đầu</button></div>';
      } else {
        const qObj = quizSession.qs[quizSession.idx];
        html += '<div class="card" style="padding:10px">' +
          '<div style="font-size:11.5px;opacity:.85">Câu ' + (quizSession.idx + 1) + '/5 · Đúng: <b>' + quizSession.score + '</b></div>' +
          '<div style="font-weight:700;margin:6px 0">' + esc(qObj.q) + '</div>' +
          qObj.opts.map((op, i) => '<button class="culOpt" data-i="' + i + '" style="display:block;width:100%;text-align:left;margin-top:5px;padding:7px 9px">' + esc(op) + '</button>').join('') +
          '</div>';
      }
    } else {
      const topW = await queryTable('wallets?select=display_name,balance&order=balance.desc&limit=8');
      html += '<div class="card" style="padding:10px"><b>🏆 Bảng Vinh danh Công dân Tiêu biểu</b>';
      if (Array.isArray(topW) && topW.length) {
        html += topW.map((w, i) => '<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.08)"><span>#' + (i + 1) + ' ' + esc(w.display_name || 'Công dân') + '</span><b>' + fmtXu(w.balance) + '</b></div>').join('');
      } else {
        const myXu = window.HAN_WALLET ? window.HAN_WALLET.get() : 300;
        html += '<div style="padding:6px 0">#1 ' + esc(getSbCfg().name) + ' — <b>' + fmtXu(myXu) + '</b></div>';
      }
      html += '</div>';
    }

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => { quizSession = null; window.HAN_CIVIC.close(); };
    boxEl.querySelector('#culTabQ').onclick = () => openCultureModal('quiz');
    boxEl.querySelector('#culTabH').onclick = () => openCultureModal('hall');

    const stBtn = boxEl.querySelector('#culStartQuiz');
    if (stBtn) {
      stBtn.onclick = () => {
        const pool = QUIZ_BANK.slice().sort(() => Math.random() - 0.5).slice(0, 5);
        quizSession = { qs: pool, idx: 0, score: 0 };
        openCultureModal('quiz');
      };
    }
    boxEl.querySelectorAll('.culOpt').forEach((b) => {
      b.onclick = () => {
        const picked = Number(b.dataset.i);
        const curQ = quizSession.qs[quizSession.idx];
        if (picked === curQ.ans) { quizSession.score++; snd(780, 0.08, 'triangle', 0.08); }
        else { snd(220, 0.1, 'sawtooth', 0.06); }
        quizSession.idx++;
        if (quizSession.idx >= 5) {
          const sc = quizSession.score;
          quizSession = null;
          if (sc >= 3) {
            localDb.quizDay = dayIdx;
            saveLocal();
            if (window.HAN_WALLET) window.HAN_WALLET.add(reward, 'Thưởng Đố vui Trung tâm Văn hóa', { buildingId: 'culture_center' });
            toast('🏆 Đúng ' + sc + '/5 câu! Nhận thưởng +' + reward + ' Xu!');
          } else {
            toast('Bạn đúng ' + sc + '/5 câu (cần ít nhất 3/5). Thử lại lần nữa nhé!');
          }
        }
        openCultureModal('quiz');
      };
    });
  }

  /* --- 3. SÀN BĐS · TÒA ÁN NHỎ · BỎ PHIẾU TUẦN · PHẠT & AUDIT_LOG --- */
  const PROPERTIES = [
    { id: 'market_stall', name: 'Sạp Chợ Truyền thống', rent: 150, desc: 'Phù hợp bán nông sản, đồ ăn vặt (miễn thuế DN nếu doanh thu < 1.000 Xu/tuần).' },
    { id: 'small_kiosk', name: 'Quầy Kinh doanh nhỏ', rent: 400, desc: 'Vị trí mặt tiền Quảng trường / Phố đêm.' },
    { id: 'shop_front', name: 'Cửa hàng Đại lộ', rent: 1000, desc: 'Cửa hàng tiêu chuẩn khu thương mại.' },
    { id: 'grand_venue', name: 'Mặt bằng lớn (Nhà hàng / Quán)', rent: 2500, desc: 'Mặt bằng lớn tuyển nhân sự qua Hân Corp.' }
  ];

  const FINES_CATALOG = {
    no_helmet: { label: 'Không đội mũ bảo hiểm', amount: 50 },
    bad_park: { label: 'Đỗ xe sai nơi quy định', amount: 40 },
    red_light: { label: 'Vượt đèn đỏ / đi sai đường', amount: 80 },
    speeding: { label: 'Chạy quá tốc độ', amount: 100 },
    no_license: { label: 'Lái xe không có bằng lái', amount: 200 },
    illegal_firework: { label: 'Đốt pháo nổ trái phép', amount: 200 }
  };

  async function issueFine(codeOrReason, baseAmount, actorId) {
    const f = FINES_CATALOG[codeOrReason];
    const reason = f ? f.label : String(codeOrReason || 'Vi phạm trật tự');
    const base = f ? f.amount : (Math.max(30, Math.floor(+baseAmount || 50)));
    const c = getSbCfg();
    const res = await callRpc('rpc_issue_fine', { p_actor_id: actorId || 'csgt_auto', p_target_id: c.uid, p_reason: reason, p_base_amount: base });
    if (res._offline) {
      const bal = window.HAN_WALLET ? window.HAN_WALLET.get() : 300;
      const cap = Math.min(500, Math.max(30, Math.floor(bal * 0.5)));
      const finalAmt = Math.min(base, cap);
      const vid = Date.now();
      localDb.violations.unshift({ id: vid, reason, amount: finalAmt, paid_amount: 0, status: 'unpaid', created_at: new Date().toISOString() });
      localDb.audit.unshift({ actor_id: actorId || 'csgt_auto', action: 'issue_fine', target_id: c.uid, details: { reason, amount: finalAmt }, created_at: new Date().toISOString() });
      saveLocal();
      toast('🚔 Biên bản phạt: ' + reason + ' (' + fmtXu(finalAmt) + '). Nộp sớm giảm 20% hoặc khiếu nại tại Tòa án nhỏ!');
      return { ok: true, amount: finalAmt, violation_id: vid };
    }
    if (res.ok) toast('🚔 Biên bản phạt: ' + reason + ' (' + fmtXu(res.amount) + '). Nộp sớm giảm 20% tại Tòa án/Đồn!');
    return res;
  }

  let lawTab = 'court';
  async function openLawModal(tab) {
    lawTab = tab || 'court';
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'law_court';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const c = getSbCfg();
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;

    let html = '<h3><span>⚖️ PHÁP LUẬT · SÀN BĐS · BỎ PHIẾU TUẦN</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="tabs">' +
      '<button id="lwCourt" class="' + (lawTab === 'court' ? 'on' : '') + '">⚖️ Phạt & Khiếu nại</button>' +
      '<button id="lwVote" class="' + (lawTab === 'vote' ? 'on' : '') + '">🗳️ Bỏ phiếu tuần</button>' +
      '<button id="lwBds" class="' + (lawTab === 'bds' ? 'on' : '') + '">🏢 Sàn BĐS</button>' +
      '<button id="lwAudit" class="' + (lawTab === 'audit' ? 'on' : '') + '">📜 Nhật ký minh bạch</button>' +
      '</div>';

    if (lawTab === 'bds') {
      html += '<div class="card" style="padding:8px 10px;margin-bottom:6px">Ví Xu: <b>' + fmtXu(xu) + '</b> · Yêu cầu có Thẻ Công dân.</div>';
      PROPERTIES.forEach((p) => {
        html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<div><b>' + esc(p.name) + '</b><div style="font-size:11.5px;opacity:.85">' + esc(p.desc) + '</div></div>' +
          '<button class="on lwRent" data-id="' + p.id + '">Thuê ' + fmtXu(p.rent) + '/tuần</button></div>';
      });
    } else if (lawTab === 'vote') {
      const polls = await queryTable('polls?status=eq.open&order=id.desc&limit=1');
      const poll = (Array.isArray(polls) && polls[0]) || { id: 1, title: 'Sự kiện cuối tuần của Thành phố Hân Academy', options: ['Đêm nhạc & Đố vui tại Trung tâm Văn hóa', 'Ngày hội Phố Ẩm thực giảm 20%', 'Giải đua xe & Bi-a mở rộng'] };
      const votes = await queryTable('votes?poll_id=eq.' + poll.id);
      const opts = Array.isArray(poll.options) ? poll.options : [];
      const counts = opts.map((_, i) => Array.isArray(votes) ? votes.filter((v) => v.option_index === i).length : (localDb.pollCounts[i] || 0));
      const total = Math.max(1, counts.reduce((a, b) => a + b, 0));
      const voted = Array.isArray(votes) ? votes.some((v) => v.user_id === c.uid) : !!localDb.votedPolls[poll.id];

      html += '<div class="card" style="padding:10px"><b>🗳️ ' + esc(poll.title) + '</b>' +
        '<div style="font-size:11.5px;margin:4px 0 8px">' + (voted ? '<span class="badge ok">Bạn đã bỏ phiếu cuộc này</span>' : 'Mỗi công dân có Thẻ Công dân được bỏ đúng 1 phiếu duy nhất.') + '</div>';
      opts.forEach((op, idx) => {
        const pct = Math.round((counts[idx] / total) * 100);
        html += '<div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px">' +
          '<div style="flex:1">' + esc(op) + ' <b>(' + pct + '%)</b></div>' +
          '<button class="lwCast ' + (voted ? '' : 'on') + '" data-pid="' + poll.id + '" data-idx="' + idx + '"' + (voted ? ' disabled' : '') + '>Bỏ phiếu</button></div>';
      });
      html += '</div>';
    } else if (lawTab === 'court') {
      const list = (await queryTable('violations?user_id=eq.' + encodeURIComponent(c.uid) + '&order=id.desc&limit=15')) || localDb.violations;
      html += '<div class="card" style="padding:8px 10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">' +
        '<span>Nộp phạt sớm giảm <b>20%</b> · Tiền chảy vào Ngân sách Nhà nước.</span>' +
        '<button id="lwDemoFine">🧪 Tạo biên bản mẫu để test</button></div>';
      if (!list.length) {
        html += '<div class="card" style="padding:12px;margin-top:6px">Hồ sơ công dân sạch sẽ, không có biên bản vi phạm nào!</div>';
      } else {
        list.forEach((v) => {
          const early = Math.round(v.amount * 0.8);
          html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<div><b>#' + v.id + ' · ' + esc(v.reason) + '</b><div style="font-size:11.5px">Mức phạt: <b>' + fmtXu(v.amount) + '</b> · Trạng thái: <b>' + esc(v.status) + '</b></div></div>' +
            '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
            (v.status === 'unpaid' ? '<button class="on lwPay" data-id="' + v.id + '">Nộp sớm ' + fmtXu(early) + '</button>' : '') +
            ((v.status === 'unpaid' || v.status === 'paid') ? '<button class="lwAppeal" data-id="' + v.id + '">⚖️ Khiếu nại</button>' : '') +
            '</div></div>';
        });
      }
    } else {
      const logs = (await queryTable('audit_log?order=id.desc&limit=20')) || localDb.audit;
      html += '<div class="card" style="padding:10px"><b>📜 Nhật ký minh bạch (audit_log)</b>';
      if (!logs.length) html += '<div style="margin-top:6px;opacity:.8">Chưa có bản ghi nhật ký nào.</div>';
      else {
        logs.slice(0, 15).forEach((l) => {
          html += '<div style="font-size:11.5px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.08)">' +
            '<b>' + esc(l.action) + '</b> · Bởi: ' + esc(l.actor_id) + ' → ' + esc(l.target_id || '-') + '</div>';
        });
      }
      html += '</div>';
    }

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#lwCourt').onclick = () => openLawModal('court');
    boxEl.querySelector('#lwVote').onclick = () => openLawModal('vote');
    boxEl.querySelector('#lwBds').onclick = () => openLawModal('bds');
    boxEl.querySelector('#lwAudit').onclick = () => openLawModal('audit');

    const demoBtn = boxEl.querySelector('#lwDemoFine');
    if (demoBtn) demoBtn.onclick = async () => { await issueFine('red_light', 80, 'csgt_demo'); openLawModal('court'); };

    boxEl.querySelectorAll('.lwRent').forEach((b) => {
      b.onclick = async () => {
        if (!hasCitizenCard()) return toast('Cần Thẻ Công dân (Hành chính) để thuê mặt bằng!');
        const prop = PROPERTIES.find((x) => x.id === b.dataset.id);
        if (!prop) return;
        const res = await callRpc('rpc_rent_property', { p_user_id: c.uid, p_property_id: prop.id, p_property_name: prop.name, p_weekly_rent: prop.rent });
        if (res._offline) {
          if (window.HAN_WALLET && !window.HAN_WALLET.spend(prop.rent, 'Thuê mặt bằng BĐS: ' + prop.name)) return;
          localDb.leases.push({ property_id: prop.id, property_name: prop.name, weekly_rent: prop.rent });
          localDb.audit.unshift({ actor_id: c.uid, action: 'rent_property', target_id: prop.id });
          saveLocal();
          toast('🏢 Đã thuê ' + prop.name + ' (−' + fmtXu(prop.rent) + ')!');
        } else if (res.ok) {
          if (window.HAN_ECON && window.HAN_ECON.syncWallet) window.HAN_ECON.syncWallet();
          toast('🏢 Thuê mặt bằng ' + prop.name + ' thành công!');
        } else {
          toast('⚠️ ' + (res.error === 'insufficient_funds' ? 'Không đủ Xu!' : (res.error || 'Lỗi thuê BĐS')));
        }
        openLawModal('bds');
      };
    });

    boxEl.querySelectorAll('.lwCast').forEach((b) => {
      b.onclick = async () => {
        if (!hasCitizenCard()) return toast('Cần Thẻ Công dân để tham gia bỏ phiếu tuần!');
        const pid = Number(b.dataset.pid), idx = Number(b.dataset.idx);
        const res = await callRpc('rpc_cast_vote', { p_poll_id: pid, p_user_id: c.uid, p_option_index: idx });
        if (res._offline) {
          if (localDb.votedPolls[pid]) return toast('Bạn đã bỏ phiếu rồi!');
          localDb.votedPolls[pid] = idx;
          localDb.pollCounts[idx] = (localDb.pollCounts[idx] || 0) + 1;
          localDb.audit.unshift({ actor_id: c.uid, action: 'cast_vote', target_id: String(pid) });
          saveLocal();
          toast('🗳️ Đã ghi nhận lá phiếu của bạn!');
        } else if (res.ok) {
          toast('🗳️ Đã bỏ phiếu thành công!');
        } else {
          toast('⚠️ ' + (res.error === 'already_voted' ? 'Mỗi công dân chỉ được bỏ 1 phiếu!' : res.error));
        }
        openLawModal('vote');
      };
    });

    boxEl.querySelectorAll('.lwPay').forEach((b) => {
      b.onclick = async () => {
        const vid = Number(b.dataset.id);
        const res = await callRpc('rpc_pay_fine', { p_user_id: c.uid, p_violation_id: vid, p_early_discount: true });
        if (res._offline) {
          const v = localDb.violations.find((x) => x.id === vid);
          if (!v || v.status !== 'unpaid') return;
          const pay = Math.round(v.amount * 0.8);
          if (window.HAN_WALLET && !window.HAN_WALLET.spend(pay, 'Nộp phạt: ' + v.reason)) {
            toast('Không đủ Xu! Bạn có thể ra Trạm Tái chế nhặt rác lao động công ích để kiếm Xu.');
            return;
          }
          v.status = 'paid'; v.paid_amount = pay;
          localDb.audit.unshift({ actor_id: c.uid, action: 'pay_fine', target_id: String(vid) });
          saveLocal();
          toast('✅ Đã nộp phạt sớm (giảm 20%): −' + fmtXu(pay));
        } else if (res.ok) {
          if (window.HAN_ECON && window.HAN_ECON.syncWallet) window.HAN_ECON.syncWallet();
          toast('✅ Đã nộp phạt sớm: −' + fmtXu(res.paid));
        } else {
          toast('⚠️ ' + (res.error === 'insufficient_funds' ? 'Không đủ Xu! Hãy qua Trạm Tái chế nhặt rác kiếm Xu.' : res.error));
        }
        openLawModal('court');
      };
    });

    boxEl.querySelectorAll('.lwAppeal').forEach((b) => {
      b.onclick = async () => {
        const vid = Number(b.dataset.id);
        const reason = (prompt('Nhập lý do khiếu nại gửi Thẩm phán Tòa án nhỏ:', 'Biển báo bị khuất tầm nhìn / không cố ý vi phạm') || '').trim();
        if (!reason) return;
        const approved = reason.length >= 12 && Math.random() < 0.65;
        const note = approved ? 'Tòa chấp nhận lý do chính đáng, hủy phạt & hoàn tiền.' : 'Chứng cứ camera rõ ràng, giữ nguyên quyết định xử phạt.';
        const res = await callRpc('rpc_resolve_complaint', { p_violation_id: vid, p_user_id: c.uid, p_reason: reason, p_approved: approved, p_verdict_note: note });
        if (res._offline) {
          const v = localDb.violations.find((x) => x.id === vid);
          if (v && approved) {
            if (v.paid_amount > 0 && window.HAN_WALLET) window.HAN_WALLET.add(v.paid_amount, 'Hoàn tiền thắng kiện Tòa án nhỏ #' + vid);
            v.status = 'refunded';
          }
          localDb.audit.unshift({ actor_id: 'court_judge', action: 'resolve_complaint', target_id: c.uid });
          saveLocal();
          toast('⚖️ Phán quyết: ' + note);
        } else if (res.ok) {
          if (approved && res.refund > 0 && window.HAN_ECON && window.HAN_ECON.syncWallet) window.HAN_ECON.syncWallet();
          toast('⚖️ Phán quyết: ' + note + (approved && res.refund > 0 ? (' (Hoàn +' + fmtXu(res.refund) + ')') : ''));
        }
        openLawModal('court');
      };
    });
  }

  registerKindsAndMaps();
  resolvePositions(null); // vị trí tạm cho tới khi map city được nạp

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      syncPositions(); // ghi lại tọa độ cửa phòng khi file khác ghi đè
      const r = _ld.call(this, id, ...a);
      placeBuildingsOnCity(this.m);
      return r;
    };
    if (ENGINE.m) placeBuildingsOnCity(ENGINE.m);

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'act' && t.o && KIND[t.o.k]) {
        const ac = KIND[t.o.k].act;
        if (ac === 'open_culture_quiz') { openCultureModal('quiz'); return; }
        if (ac === 'open_realestate') { openLawModal('bds'); return; }
        if (ac === 'open_court_law') { openLawModal('court'); return; }
      }
      return _use.apply(this, arguments);
    };
  }

  // Nút truy cập nhanh Pháp luật / Bỏ phiếu trên thanh công cụ
  const ctl = document.getElementById('ctl');
  if (ctl && !document.getElementById('lawQuickBtn')) {
    const btn = document.createElement('button');
    btn.id = 'lawQuickBtn';
    btn.textContent = '⚖️ Luật & Bỏ phiếu';
    btn.onclick = () => openLawModal('vote');
    ctl.appendChild(btn);
  }

  window.HAN_CIVIC_LAW = {
    get positions() { return { culture: { tx: CUL_TX, ty: CUL_TY }, court: { tx: CRT_TX, ty: CRT_TY } }; },
    openCulture: openCultureModal, openLaw: openLawModal, issueFine };
})();
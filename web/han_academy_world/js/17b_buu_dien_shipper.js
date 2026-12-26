'use strict';
/* ===== MODULE 17B: BƯU ĐIỆN (GỬI THƯ / QUÀ OFFLINE) & NGHỀ SHIPPER (ĐỢT 2 - LƯỢT 2.4) ===== */
(() => {
  if (window.HAN_POST) return;

  const TS = (typeof T === 'number') ? T : 32;
  const MAIL_LOCAL_KEY = 'han_post_mail_v1';
  const SHIP_LOCAL_KEY = 'han_shipper_v1';
  /* VỊ TRÍ BƯU ĐIỆN
     Cũ (50.5, 86.0): kẹt giữa Đại lộ Ven Sông (48.7) và vỉa hè ven sông (52.2..54.9).
     Ưu tiên mới (42.0, 86.0), được kiểm tra lại khi nạp map 'city'; nếu vướng sẽ dò ô hợp lệ gần nhất.
     ĐỒNG BỘ: lấy tọa độ thật từ console "[HAN_POST] vị trí" hoặc HAN_POST.pos(), rồi sửa:
       - file 02, GEO.PARKING: gợi ý (TX + 5.0, TY + 1.0), id có chữ "post" (nằm ngoài nền bưu điện)
       - file 31, rd_4: trỏ tới điểm trước cửa (TX + 0.5, TY + 2.4)
     Sau khi chốt, ghi tọa độ đó vào POST_PREF. */
  const POST_OLD = { tx: 50.5, ty: 86.0 };
  const POST_PREF = { tx: 42.0, ty: 86.0 };
  let POST_TX = POST_PREF.tx, POST_TY = POST_PREF.ty;
  let postResolved = false;

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const rnd = Math.round;
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  /* --- 1. KẾT NỐI SUPABASE RPC (FALLBACK LOCALSTORAGE KHI CHẾ ĐỘ KHÁCH) --- */
  function getSbCfg() {
    const ext = window.HanExt || {};
    const u = ext.user || {};
    const url = ext.supabaseUrl || window.SUPABASE_URL || (ext.cfg && ext.cfg.supabaseUrl) || '';
    const key = ext.supabaseAnonKey || window.SUPABASE_ANON_KEY || (ext.cfg && ext.cfg.supabaseAnonKey) || '';
    const uid = u.userId || u.id || window.HAN_USER_ID || '';
    const name = u.name || u.displayName || 'Công dân';
    const online = Boolean(url && key && uid && !String(uid).startsWith('guest_'));
    return { url: String(url).replace(/\/$/, ''), key, uid: String(uid || 'guest_local'), name: String(name), online };
  }

  async function callRpc(fn, body) {
    const c = getSbCfg();
    if (!c.online) return { _offline: true };
    try {
      const res = await fetch(c.url + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': c.key,
          'Authorization': 'Bearer ' + c.key
        },
        body: JSON.stringify(body || {})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.message || ('HTTP ' + res.status) };
      return data;
    } catch (e) {
      return { ok: false, error: 'network_error' };
    }
  }

  async function fetchInboxOnline() {
    const c = getSbCfg();
    if (!c.online) return null;
    try {
      const q = encodeURIComponent(c.uid);
      const res = await fetch(c.url + '/rest/v1/mail?to_user_id=eq.' + q + '&order=created_at.desc&limit=30', {
        headers: { 'apikey': c.key, 'Authorization': 'Bearer ' + c.key }
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      return null;
    }
  }

  function loadLocalMail() {
    try { return JSON.parse(localStorage.getItem(MAIL_LOCAL_KEY) || '[]') || []; } catch (e) { return []; }
  }
  function saveLocalMail(list) {
    try { localStorage.setItem(MAIL_LOCAL_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) {}
  }

  /* --- 2. ĐỒ HỌA 2.5D SẮC NÉT CHO BƯU ĐIỆN & NỘI THẤT --- */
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

  function registerKindsAndMaps() {
    if (typeof KIND !== 'undefined') {
      if (!KIND.post_office_bld) {
        KIND.post_office_bld = {
          w: 168, h: 138, col: [76, 26], sh: 40,
          lt: [0, -48, 86, 0.58],
          d(g) {
            // Bóng đổ 2.5D lệch phải-dưới
            g.fillStyle = 'rgba(0,0,0,0.18)';
            g.fillRect(14, 52, 148, 84);
            // Thân nhà màu vàng kem bưu điện Việt Nam
            box(g, 8, 44, 152, 90, '#f3ebd8', '#8c7a5b');
            box(g, 10, 120, 148, 14, '#c7b89c', '#7c6d53');
            // Mái sọc xanh-cam bưu điện
            box(g, 4, 24, 160, 22, '#d97706', '#78350f');
            for (let x = 10; x < 158; x += 12) {
              g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(x, 26, 2, 18);
            }
            // Biển hiệu
            box(g, 24, 10, 120, 18, '#1e3a8a', '#0f172a');
            g.fillStyle = '#fde047';
            g.font = "bold 9px 'Segoe UI',Arial,sans-serif";
            g.textAlign = 'center';
            g.fillText('BƯU ĐIỆN & SHIPPER', 84, 22);
            // Cửa kính phản sáng chéo
            box(g, 64, 80, 40, 54, '#334155', '#0f172a');
            box(g, 67, 83, 34, 48, '#7dd3fc', '#0284c7');
            g.fillStyle = 'rgba(255,255,255,0.28)';
            g.fillRect(71, 86, 6, 40); g.fillRect(82, 86, 3, 40);
            // 2 cửa sổ hai bên
            [[18, 66, 36, 32], [114, 66, 36, 32]].forEach(([x, y, w, h]) => {
              box(g, x, y, w, h, '#93c5fd', '#1e3a8a');
              g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x + 4, y + 4, 5, h - 8);
            });
            // Hòm thư đỏ đặc trưng bên trái cửa
            box(g, 48, 104, 12, 24, '#dc2626', '#7f1d1d');
            g.fillStyle = '#1e293b'; g.fillRect(50, 109, 8, 2);
            // Vạch ô đậu xe Shipper phía phải
            g.strokeStyle = '#facc15'; g.lineWidth = 1;
            g.strokeRect(114.5, 114.5, 38, 16);
          }
        };
      }
      if (!KIND.post_counter) {
        KIND.post_counter = {
          w: 92, h: 52, col: [42, 16], sh: 30,
          act: 'open_post_mail', lab: 'Quầy Bưu điện · Gửi & Nhận Thư / Quà offline [E]',
          lt: [0, -24, 68, 0.5],
          d(g) {
            box(g, 2, 18, 88, 32, '#92400e', '#451a03');
            box(g, 0, 14, 92, 6, '#f59e0b', '#78350f');
            box(g, 10, 4, 22, 12, '#1e293b', '#0f172a');
            g.fillStyle = '#38bdf8'; g.fillRect(12, 6, 18, 7);
            // Cân bưu kiện + hộp quà
            box(g, 40, 6, 16, 10, '#cbd5e1', '#475569');
            box(g, 64, 4, 18, 12, '#dc2626', '#7f1d1d');
            g.fillStyle = '#fde047'; g.fillRect(72, 4, 2, 12); g.fillRect(64, 9, 18, 2);
          }
        };
      }
      if (!KIND.shipper_board) {
        KIND.shipper_board = {
          w: 64, h: 58, col: [28, 10], sh: 18,
          act: 'open_shipper_board', lab: 'Bảng Đơn Shipper · Nhận đơn chạy xe giao hàng [E]',
          lt: [0, -24, 60, 0.45],
          d(g) {
            box(g, 4, 4, 56, 44, '#1e3a8a', '#0f172a');
            box(g, 8, 8, 48, 36, '#f8fafc', '#64748b');
            box(g, 12, 12, 18, 12, '#fde047', '#ca8a04');
            box(g, 34, 12, 18, 12, '#86efac', '#16a34a');
            box(g, 12, 28, 40, 10, '#fed7aa', '#ea580c');
            box(g, 14, 48, 6, 10, '#475569', '#1e293b');
            box(g, 44, 48, 6, 10, '#475569', '#1e293b');
          }
        };
      }
      if (!KIND.post_conveyor) {
        KIND.post_conveyor = {
          w: 96, h: 36, col: [44, 12], sh: 16,
          d(g) {
            box(g, 2, 10, 92, 22, '#475569', '#1e293b');
            box(g, 6, 13, 84, 12, '#334155', '#0f172a');
            for (let x = 10; x < 86; x += 10) {
              g.fillStyle = '#64748b'; g.fillRect(x, 14, 2, 10);
            }
            // Các thùng bưu kiện trên băng chuyền
            box(g, 14, 4, 16, 12, '#d97706', '#78350f');
            box(g, 42, 6, 14, 10, '#b45309', '#451a03');
            box(g, 66, 3, 18, 13, '#f59e0b', '#78350f');
          }
        };
      }
      if (!KIND.post_rack) {
        KIND.post_rack = {
          w: 58, h: 52, col: [26, 12], sh: 18,
          d(g) {
            box(g, 3, 4, 52, 44, '#64748b', '#1e293b');
            [10, 22, 34].forEach((y) => {
              box(g, 5, y, 48, 3, '#cbd5e1', '#475569');
            });
            box(g, 8, 2, 14, 9, '#d97706', '#78350f');
            box(g, 26, 3, 12, 8, '#f59e0b', '#78350f');
            box(g, 40, 2, 10, 9, '#dc2626', '#7f1d1d');
            box(g, 8, 14, 16, 9, '#b45309', '#451a03');
            box(g, 28, 13, 20, 10, '#eab308', '#854d0e');
            box(g, 10, 26, 18, 9, '#d97706', '#78350f');
            box(g, 32, 26, 16, 9, '#0284c7', '#0c4a6e');
          }
        };
      }
      if (!KIND.post_parcel_stack) {
        KIND.post_parcel_stack = {
          w: 38, h: 36, col: [16, 10], sh: 12,
          d(g) {
            box(g, 2, 16, 20, 16, '#b45309', '#451a03');
            box(g, 18, 18, 18, 14, '#d97706', '#78350f');
            box(g, 8, 6, 18, 13, '#f59e0b', '#78350f');
            g.fillStyle = '#fef3c7'; g.fillRect(14, 6, 4, 13);
          }
        };
      }
      if (!KIND.post_locker) {
        KIND.post_locker = {
          w: 54, h: 52, col: [24, 12], sh: 16,
          d(g) {
            box(g, 3, 4, 48, 44, '#3b82f6', '#1e3a8a');
            [19, 35].forEach((x) => { g.fillStyle = '#1e3a8a'; g.fillRect(x, 5, 1, 42); });
            [8, 24, 40].forEach((x) => {
              g.fillStyle = '#1e293b'; g.fillRect(x, 10, 6, 2); g.fillRect(x, 14, 6, 2);
              g.fillStyle = '#fde047'; g.fillRect(x + 6, 24, 2, 5);
            });
          }
        };
      }
      if (!KIND.post_bench) {
        KIND.post_bench = {
          w: 62, h: 28, col: [28, 9], sh: 10,
          d(g) {
            box(g, 3, 4, 56, 8, '#1d4ed8', '#1e3a8a');
            box(g, 3, 12, 56, 10, '#2563eb', '#1e3a8a');
            box(g, 7, 22, 5, 5, '#475569', '#0f172a');
            box(g, 50, 22, 5, 5, '#475569', '#0f172a');
          }
        };
      }
      if (!KIND.post_cooler) {
        KIND.post_cooler = {
          w: 24, h: 42, col: [10, 8], sh: 10,
          d(g) {
            box(g, 4, 18, 16, 22, '#f8fafc', '#64748b');
            box(g, 6, 4, 12, 14, '#7dd3fc', '#0284c7');
            g.fillStyle = '#ef4444'; g.fillRect(8, 22, 3, 3);
            g.fillStyle = '#3b82f6'; g.fillRect(13, 22, 3, 3);
          }
        };
      }
    }

    if (typeof MAPS !== 'undefined' && !MAPS.post_office) {
      MAPS.post_office = {
        n: 'Bưu điện & Trạm Giao hàng Shipper',
        w: 24, h: 18, sp: [12, 15.2], rk: null, base: 'h',
        fill: [
          ['o', 1, 3, 22, 13],
          ['c', 10, 8, 4, 8],
          ['u', 10, 16, 4, 2]
        ],
        obj: [
          // Quầy giao dịch & hậu cần bưu điện (trái trên)
          ['post_counter', 7.5, 6.2],
          ['post_rack', 2.6, 5.2],
          ['post_rack', 12.0, 5.2],
          ['post_parcel_stack', 4.4, 5.6],
          // Khu phân loại & kho bưu kiện (trái giữa)
          ['post_conveyor', 5.2, 9.6],
          ['post_rack', 2.5, 11.6],
          ['post_parcel_stack', 5.4, 11.8],
          ['post_parcel_stack', 7.8, 11.8],
          // Khu bàn điền phiếu & ghế chờ khách hàng (dưới trái)
          ['table', 4.6, 14.2], ['chair', 3.4, 14.5], ['chair', 5.8, 14.5],
          ['post_bench', 8.2, 14.4],
          ['post_cooler', 10.6, 5.2],
          // Khu Shipper & phòng nghỉ (phải)
          ['shipper_board', 16.5, 6.0],
          ['post_locker', 20.6, 5.4],
          ['post_parcel_stack', 19.8, 8.2],
          ['table', 16.4, 10.8], ['chair', 15.1, 11.1], ['chair', 17.7, 11.1],
          ['table', 20.2, 11.4], ['chair', 18.9, 11.7], ['chair', 21.5, 11.7],
          ['post_bench', 16.4, 14.2],
          ['table', 20.2, 14.4], ['chair', 19.0, 14.6], ['chair', 21.4, 14.6],
          ['plant', 1.8, 15.0], ['plant', 22.2, 15.0], ['plant', 13.8, 5.2]
        ],
        door: [[10, 16.4, 4, 1.6, 'city', POST_TX, POST_TY + 2.3, 'Ra Đại lộ Bưu điện']],
        npc: [
          { n: 'Bưu điện trưởng Hùng', x: 7.5 * TS, y: 4.9 * TS, dir: 0, hair: '#1e293b', shirt: '#1d4ed8', pants: '#0f172a', say: ['Chào mừng đến Bưu điện Hân Academy! Bấm [E] tại Quầy để gửi thư/quà cho bạn bè kể cả khi họ đang offline!'] },
          { n: 'Nhân viên Quầy Mai', x: 9.2 * TS, y: 5.0 * TS, dir: 0, hair: '#451a03', shirt: '#f59e0b', pants: '#1e293b', say: ['Mọi phong thư và Xu tặng đều được bảo vệ chống nhận trùng qua hệ thống máy chủ nhé!'] },
          { n: 'Phân loại hàng Tín', x: 3.5 * TS, y: 7.5 * TS, dir: 3, hair: '#334155', shirt: '#0284c7', pants: '#1e293b', say: ['Mình đang phân loại bưu kiện giao nhanh toàn thành phố!'] },
          { n: 'Shipper Nam', x: 15.5 * TS, y: 8.5 * TS, dir: 0, hair: '#1e293b', shirt: '#ea580c', pants: '#1e293b', say: ['Có Thẻ Công dân + Bằng lái + xe máy là nhận đơn ở Bảng Đơn chạy kiếm 25 Xu/đơn ngon lành!'] },
          { n: 'Shipper Linh', x: 18.2 * TS, y: 8.5 * TS, dir: 2, hair: '#78350f', shirt: '#ea580c', pants: '#1e293b', say: ['Mỗi ca Shipper giao 3 đơn thưởng nóng 25 Xu/đơn cộng 60 Xu lương ca đó!'] }
        ]
      };
    }

    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      if (!WMAP._z.some((z) => z.id === 'post_office')) {
        const MW = 380, MH = 240;
        const x = POST_TX / GEO.W * MW, y = POST_TY / GEO.H * MH;
        WMAP._z.push({
          id: 'post_office', open: 1, to: ['city', POST_TX, POST_TY + 2.4],
          l: 'Bưu điện & Trạm Shipper', s: '📮 Bưu điện', gp: 'Khu Dịch vụ Nam',
          tx: POST_TX, ty: POST_TY, col: '#ea580c',
          d: 'Gửi thư/quà/Xu cho bạn bè kể cả khi offline & nhận đơn chạy xe Shipper kiếm Xu.',
          x, y, hv: 0, rc: [x - 20, y - 16, 40, 32]
        });
      }
    }
  }

  /* Giả định: CITY.isRoad/isWater nhận tọa độ Ô; m.sol là [x1,y1,x2,y2] theo PIXEL;
     GEO.PLOTS/PARKING theo Ô, dạng {x,y,w,h}, {tx,ty,w,h}, {x0,y0,x1,y1} hoặc [x,y,w,h]. */
  function toRect(e) {
    if (!e) return null;
    let r = null;
    if (Array.isArray(e)) r = [e[0], e[1], e[0] + (e[2] || 1), e[1] + (e[3] || 1)];
    else if (Array.isArray(e.rc)) return toRect(e.rc);
    else if (e.x0 != null) r = [e.x0, e.y0, e.x1, e.y1];
    else {
      const x = e.tx ?? e.x, y = e.ty ?? e.y;
      r = [x, y, x + (e.w || 1), y + (e.h || 1)];
    }
    return r.every(Number.isFinite) ? r : null;
  }
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

  function siteIsFree(m, tx, ty, blocked) {
    // Nền gồm cả hình vẽ, cửa vào và điểm bước ra
    const f = [tx - 2.2, ty - 3.4, tx + 3.2, ty + 3.0];
    if (f[0] < 0 || f[1] < 0 || f[2] > GEO.W || f[3] > GEO.H) return false;
    if (blocked.some((r) => hit(f, r))) return false;
    if (m.sol.some((r) => hit(f, [r[0] / TS, r[1] / TS, r[2] / TS, r[3] / TS]))) return false;
    for (let y = f[1]; y <= f[3] + 0.45; y += 0.5) {
      for (let x = f[0]; x <= f[2] + 0.45; x += 0.5) {
        const sx = Math.min(x, f[2]), sy = Math.min(y, f[3]);
        if (CITY.isRoad(sx, sy) || CITY.isWater(sx, sy)) return false;
      }
    }
    return true;
  }

  function resolvePostSite(m) {
    if (postResolved) return;
    postResolved = true;
    if (typeof CITY === 'undefined' || typeof CITY.isRoad !== 'function' ||
        typeof CITY.isWater !== 'function' || typeof GEO === 'undefined') {
      POST_TX = POST_OLD.tx; POST_TY = POST_OLD.ty;
      console.warn('[HAN_POST] Thiếu CITY/GEO, không kiểm tra được đất: giữ vị trí cũ.');
      return;
    }
    const blocked = [];
    [GEO.PLOTS, GEO.PARKING].forEach((src) => {
      Object.values(src || {}).forEach((e) => {
        if (e && String(e.id || '').includes('post')) return; // bãi xe của chính bưu điện
        const r = toRect(e);
        if (r) blocked.push(r);
        else console.warn('[HAN_POST] Không đọc được ô PLOTS/PARKING:', e);
      });
    });
    const offs = [];
    for (let dx = -20; dx <= 20; dx++) for (let dy = -20; dy <= 20; dy++) offs.push([dx, dy]);
    offs.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
    const found = offs.find(([dx, dy]) => siteIsFree(m, POST_PREF.tx + dx, POST_PREF.ty + dy, blocked));
    if (found) {
      POST_TX = POST_PREF.tx + found[0]; POST_TY = POST_PREF.ty + found[1];
      console.info('[HAN_POST] vị trí: (' + POST_TX + ', ' + POST_TY + ')');
    } else {
      POST_TX = POST_OLD.tx; POST_TY = POST_OLD.ty;
      console.warn('[HAN_POST] Không tìm thấy đất trống: giữ vị trí cũ.');
    }
  }

  // Cập nhật cửa thoát trong nhà và WMAP._z theo vị trí đã chốt
  function syncPostRefs() {
    const door = typeof MAPS !== 'undefined' && MAPS.post_office?.door?.[0];
    if (door) { door[5] = POST_TX + 0.5; door[6] = POST_TY + 2.3; }
    const z = typeof WMAP !== 'undefined' && WMAP?._z?.find((v) => v.id === 'post_office');
    if (z && typeof GEO !== 'undefined') {
      const x = POST_TX / GEO.W * 380, y = POST_TY / GEO.H * 240;
      Object.assign(z, { to: ['city', POST_TX + 0.5, POST_TY + 2.4], tx: POST_TX, ty: POST_TY, x, y, rc: [x - 20, y - 16, 40, 32] });
    }
  }

  function placePostOfficeOnCity(m) {
    if (!m || m.id !== 'city') return;
    resolvePostSite(m);
    syncPostRefs();
    if (shipState.activeOrder) {
      // Đơn đã lưu từ trước có thể mang tọa độ cũ
      const fresh = getDeliveryTargets().find((v) => v.id === shipState.activeOrder.target.id);
      if (fresh) { shipState.activeOrder.target = fresh; saveShip(); }
    }
    if (!m.objs.some((o) => o.k === 'post_office_bld') && KIND.post_office_bld) {
      const K = KIND.post_office_bld;
      const ob = { k: 'post_office_bld', x: (POST_TX + 0.5) * TS, y: (POST_TY + 1) * TS, o: {}, w: K.w, h: K.h };
      m.objs.push(ob);
      m.sol.push([ob.x - K.col[0], ob.y - K.col[1], ob.x + K.col[0], ob.y]);
      m.lights.push({ x: ob.x + K.lt[0], y: ob.y + K.lt[1], r: K.lt[2], a: K.lt[3] });
    }
    if (Array.isArray(MAPS.city && MAPS.city.door) && !MAPS.city.door.some((d) => d[4] === 'post_office')) {
      MAPS.city.door.push([POST_TX - 1, POST_TY + 0.6, 3, 1.4, 'post_office', 12, 14.8, 'Vào Bưu điện & Trạm Shipper']);
    }
  }

  /* --- 3. HỆ THỐNG NGHỀ SHIPPER (NHẬN ĐƠN -> GPS MŨI TÊN -> GIAO HÀNG) --- */
  // Đọc {tx,ty}, {x,y} hoặc [x,y]; số vượt kích thước map được hiểu là pixel
  function readPoint(p) {
    if (!p) return null;
    let x = Array.isArray(p) ? p[0] : (p.tx ?? p.x);
    let y = Array.isArray(p) ? p[1] : (p.ty ?? p.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const W = (typeof GEO !== 'undefined' && GEO.W) || 400, H = (typeof GEO !== 'undefined' && GEO.H) || 400;
    if (x > W || y > H) { x /= TS; y /= TS; }
    return { tx: x, ty: y };
  }
  function fromZone(ids) {
    const list = (typeof WMAP !== 'undefined' && WMAP?._z) || [];
    const z = list.find((v) => ids.includes(v.id));
    if (!z) return null;
    // Ưu tiên điểm đến đi bộ được (to) hơn tâm công trình
    return readPoint(z.to?.[0] === 'city' ? [z.to[1], z.to[2]] : z);
  }
  function fromCivic(ids) {
    const src = window.CIVIC_BUILDINGS;
    if (!src) return null;
    const e = Array.isArray(src)
      ? src.find((v) => v && ids.includes(v.id))
      : ids.map((k) => src[k]).find(Boolean);
    return readPoint(e);
  }

  function getDeliveryTargets() {
    const T_ = (id, name, live, tx, ty) => Object.assign({ id, name }, live || { tx, ty });
    return [
      T_('cafe', 'Quán Café Ven Sông', fromZone(['cafe']), 26.5, 62.5),
      T_('bank', 'Ngân hàng Trung tâm', fromCivic(['bank']) || fromZone(['bank']), 23.5, 75.5),
      T_('restaurant_night', 'Nhà hàng & Phố Đêm', fromZone(['restaurant_night', 'restaurant']), 32.0, 92.8),
      T_('pet_shop', 'Trạm Thú Cưng',
        readPoint(window.HAN_PETS?.shopPos) || fromZone(['pet_shop', 'pets']), 41.8, 58.6),
      T_('recycle_station', 'Trạm Tái chế Môi trường',
        readPoint(window.HAN_RECYCLE?.positions?.recycle) || fromZone(['recycle_station', 'recycle']), 102.5, 61.0),
      T_('admin', 'Trung tâm Hành chính', fromCivic(['admin']), 27.5, 42.8),
      T_('police', 'Đồn Cảnh sát & CSGT', fromCivic(['police']) || fromZone(['police']), 40.2, 28.0)
    ];
  }

  let shipState = { activeOrder: null, doneInShift: 0, totalDone: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(SHIP_LOCAL_KEY) || 'null');
    if (raw && typeof raw === 'object') shipState = Object.assign(shipState, raw);
  } catch (e) {}
  function saveShip() { try { localStorage.setItem(SHIP_LOCAL_KEY, JSON.stringify(shipState)); } catch (e) {} }

  function checkShipperEligible() {
    const docs = (window.HAN_CIVIC && typeof window.HAN_CIVIC.getDocs === 'function') ? window.HAN_CIVIC.getDocs() : null;
    if (docs && !docs.citizenId) return { ok: false, msg: 'Cần Thẻ Công dân (cấp miễn phí tại Hành chính) để làm Shipper.' };
    if (docs && !docs.licA2 && !docs.licB2) {
      return { ok: false, msg: 'Nghề Shipper yêu cầu có Bằng lái A2 hoặc B2 (thi tại Trung tâm Hành chính).' };
    }
    const hasVeh = Boolean(
      window.HAN_DRIVE?.inCar ||
      window.HAN_DRIVE?.v ||
      (window.HAN_GARAGE?.state?.()?.owned?.length > 0)
    );
    if (!hasVeh) return { ok: false, msg: 'Cần sở hữu ít nhất 1 xe (Showroom Hân Motors) hoặc đang lái xe để nhận đơn Shipper.' };
    return { ok: true };
  }

  function startShipperOrder() {
    const chk = checkShipperEligible();
    if (!chk.ok) { toast('📦 ' + chk.msg); return false; }
    if (shipState.activeOrder) {
      toast('📦 Bạn đang có đơn giao tới ' + shipState.activeOrder.target.name + '!');
      return false;
    }
    if (window.HAN_VITAL && typeof window.HAN_VITAL.canWork === 'function' && !window.HAN_VITAL.canWork()) {
      toast('⚠️ Thể lực hoặc Độ no đang quá thấp, hãy ăn uống/nghỉ ngơi trước khi chạy đơn!');
      return false;
    }
    const targets = getDeliveryTargets();
    const target = targets[Math.floor(Math.random() * targets.length)];
    const items = ['Bưu kiện hỏa tốc', 'Hộp quà sinh nhật', 'Túi đồ ăn nóng', 'Hồ sơ công chứng', 'Thùng linh kiện'];
    shipState.activeOrder = {
      code: 'GH-' + (1000 + Math.floor(Math.random() * 9000)),
      item: items[Math.floor(Math.random() * items.length)],
      target,
      deadlineMs: Date.now() + 180000 // 3 phút thật
    };
    saveShip();
    snd(620, 0.09, 'triangle', 0.08);
    toast('🛵 Đã nhận đơn ' + shipState.activeOrder.code + ' (' + shipState.activeOrder.item + ') → Giao tới ' + target.name + '!');
    if (window.HAN_CIVIC && window.HAN_CIVIC.open) window.HAN_CIVIC.close();
    return true;
  }

  function completeShipperOrder() {
    const ord = shipState.activeOrder;
    if (!ord) return;
    const onTime = Date.now() <= ord.deadlineMs;
    const bonus = onTime ? 25 : 10;
    if (window.HAN_VITAL && typeof window.HAN_VITAL.useWorkEffort === 'function') {
      window.HAN_VITAL.useWorkEffort({ stamina: 8, hunger: 6, sleep: 3 });
    }
    shipState.activeOrder = null;
    shipState.doneInShift = (shipState.doneInShift || 0) + 1;
    shipState.totalDone = (shipState.totalDone || 0) + 1;

    let shiftWage = 0;
    if (shipState.doneInShift >= 3) {
      shipState.doneInShift = 0;
      shiftWage = 60;
    }
    saveShip();

    const totalPay = bonus + shiftWage;
    if (window.HAN_WALLET && typeof window.HAN_WALLET.add === 'function') {
      window.HAN_WALLET.add(totalPay, 'Shipper giao đơn ' + ord.code + (shiftWage ? ' (+Lương ca 60 Xu)' : ''), { buildingId: 'post_office' });
    }
    snd(880, 0.12, 'triangle', 0.09);
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(8, '📦', '#fde047');
    toast('✅ Giao thành công ' + ord.code + ' tại ' + ord.target.name + '! Nhận +' + totalPay + ' Xu' + (shiftWage ? ' (Hoàn thành đủ 3 đơn/ca!)' : ''));
  }

  /* HUD nhỏ góc màn hình: khoảng cách (ô) + đếm ngược 3 phút */
  let hud = null;
  function updateShipHud() {
    const ord = shipState.activeOrder;
    if (!ord) { if (hud) hud.style.display = 'none'; return; }
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'shipHud';
      hud.style.cssText = 'position:fixed;top:calc(64px + env(safe-area-inset-top,0px));right:8px;z-index:20;' +
        'pointer-events:none;padding:5px 9px;border-radius:8px;border:1px solid #f97316;' +
        'background:rgba(15,23,42,.82);color:#fff;font:600 12px/1.45 Segoe UI,Arial,sans-serif;text-align:right';
      document.body.appendChild(hud);
    }
    const left = Math.max(0, Math.ceil((ord.deadlineMs - Date.now()) / 1000));
    const time = left
      ? '⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
      : '⏱ Trễ hạn';
    let dist = '';
    if (typeof ENGINE !== 'undefined' && ENGINE.m?.id === 'city' && ENGINE.p) {
      dist = ' · ' + Math.round(Math.hypot(ENGINE.p.x / TS - ord.target.tx, ENGINE.p.y / TS - ord.target.ty)) + ' ô';
    }
    const text = '📦 ' + ord.target.name + '\n' + time + dist;
    if (hud.textContent !== text) hud.textContent = text;
    hud.style.whiteSpace = 'pre';
    hud.style.color = left <= 30 ? '#fca5a5' : '#fff';
    hud.style.display = 'block';
  }
  if (typeof document !== 'undefined') setInterval(updateShipHud, 250);

  /* --- 4. GIAO DIỆN MODAL BƯU ĐIỆN (GỬI THƯ/QUÀ OFFLINE + HÒM THƯ ĐẾN + BẢNG SHIPPER) --- */
  let postTab = 'inbox';
  let cachedInbox = [];

  async function refreshInbox() {
    const onlineList = await fetchInboxOnline();
    if (Array.isArray(onlineList)) {
      cachedInbox = onlineList;
    } else {
      const c = getSbCfg();
      cachedInbox = loadLocalMail().filter((m) => m.to_user_id === c.uid || m.to_user_id === c.name || m.to_user_id === 'all');
    }
  }

  async function openPostModal(tab) {
    postTab = tab || 'inbox';
    await refreshInbox();
    renderPostModal();
  }

  function renderPostModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'post_office';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const c = getSbCfg();
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const unread = cachedInbox.filter((m) => !m.claimed).length;

    let html =
      '<h3><span>📮 BƯU ĐIỆN & TRẠM GIAO HÀNG SHIPPER</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:7px 10px">' +
      '<span>Tài khoản: <b>' + esc(c.name) + '</b> (' + (c.online ? '🟢 Online RPC' : '🟡 Khách Local') + ')</span>' +
      '<span>Ví Xu: <b>' + esc(fmtXu(xu)) + '</b></span></div>' +
      '<div class="tabs">' +
      '<button id="poTabIn" class="' + (postTab === 'inbox' ? 'on' : '') + '">📥 Hòm thư đến (' + unread + ' chưa nhận)</button>' +
      '<button id="poTabSend" class="' + (postTab === 'send' ? 'on' : '') + '">✉️ Gửi thư / Quà offline</button>' +
      '<button id="poTabShip" class="' + (postTab === 'shipper' ? 'on' : '') + '">🛵 Bảng Đơn Shipper</button>' +
      '</div>';

    if (postTab === 'inbox') {
      if (!cachedInbox.length) {
        html += '<div class="card" style="padding:12px;opacity:.85">Hòm thư trống. Bạn bè gửi thư, quà hoặc Lì xì (kể cả lúc bạn offline) sẽ hiện tại đây.</div>';
      } else {
        cachedInbox.forEach((m) => {
          const isLixi = m.mail_type === 'lixi';
          html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<div><b>' + (isLixi ? '🧧 Lì xì từ ' : '✉️ Từ ') + esc(m.from_name || m.from_user_id) + '</b>' +
            '<div style="font-size:12px;margin-top:2px">' + esc(m.message || '(Không có lời nhắn)') + '</div>' +
            (m.xu_gift > 0 ? '<div style="color:#86efac;font-weight:700;font-size:12px">🎁 Kèm ' + fmtXu(m.xu_gift) + '</div>' : '') +
            '</div>' +
            (m.claimed
              ? '<span class="badge">Đã nhận</span>'
              : '<button class="on poClaim" data-id="' + esc(m.id) + '">Nhận quà</button>') +
            '</div>';
        });
      }
    } else if (postTab === 'send') {
      html += '<div class="card" style="display:flex;flex-direction:column;gap:7px;margin-top:6px">' +
        '<label>Người nhận (ID tài khoản hoặc tên bạn bè):<br><input id="poTo" style="width:100%;padding:6px;box-sizing:border-box" placeholder="Ví dụ: user_ban_be hoặc tên hiển thị"></label>' +
        '<label>Lời nhắn:<br><input id="poMsg" style="width:100%;padding:6px;box-sizing:border-box" maxlength="250" placeholder="Gửi chút quà ăn khuya nhé!"></label>' +
        '<label>Tặng kèm Xu (0 – 20.000 Xu):<br><input id="poXu" type="number" min="0" max="20000" value="0" style="width:140px;padding:6px"></label>' +
        '<button id="poSendBtn" class="on">📮 Gửi thư / Quà ngay</button>' +
        '</div>';
    } else {
      const ord = shipState.activeOrder;
      html += '<div class="card" style="margin-top:6px">' +
        '<b>🛵 Nghề Giao hàng Shipper (Mục 10.2)</b>' +
        '<div style="font-size:12px;margin:5px 0">Điều kiện: Thẻ Công dân + Bằng lái A2/B2 + có xe. Thưởng <b>25 Xu/đơn</b> đúng hạn + <b>60 Xu lương ca</b> sau mỗi 3 đơn (Đã giao trong ca: <b>' + shipState.doneInShift + '/3</b> · Tổng: <b>' + shipState.totalDone + '</b>).</div>' +
        (ord
          ? '<div style="padding:8px;background:rgba(234,88,12,.2);border:1px solid #f97316;border-radius:6px">Đang giao đơn <b>' + esc(ord.code) + '</b> (' + esc(ord.item) + ') → <b>' + esc(ord.target.name) + '</b>.<br>Hãy chạy xe theo mũi tên cam tới nơi và bấm <b>[E]</b> để giao!</div>'
          : '<button id="poTakeOrder" class="on">📦 Nhận đơn giao hàng mới</button>') +
        '</div>';
    }

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';

    const bx = boxEl.querySelector('#cvX');
    if (bx) bx.onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#poTabIn').onclick = () => openPostModal('inbox');
    boxEl.querySelector('#poTabSend').onclick = () => { postTab = 'send'; renderPostModal(); };
    boxEl.querySelector('#poTabShip').onclick = () => { postTab = 'shipper'; renderPostModal(); };

    const takeBtn = boxEl.querySelector('#poTakeOrder');
    if (takeBtn) takeBtn.onclick = () => startShipperOrder();

    const sendBtn = boxEl.querySelector('#poSendBtn');
    if (sendBtn) {
      sendBtn.onclick = async () => {
        const to = (boxEl.querySelector('#poTo').value || '').trim();
        const msg = (boxEl.querySelector('#poMsg').value || '').trim();
        const gift = Math.max(0, Math.min(20000, Math.floor(+(boxEl.querySelector('#poXu').value) || 0)));
        if (!to) return toast('Nhập ID hoặc tên người nhận trước nhé!');
        if (gift > 0 && window.HAN_WALLET && window.HAN_WALLET.get() < gift) return toast('Số dư Ví Xu không đủ!');
        const res = await callRpc('rpc_send_mail', {
          p_from_id: c.uid, p_from_name: c.name, p_to_id: to,
          p_type: gift > 0 ? 'gift' : 'letter', p_message: msg, p_item_payload: {}, p_xu_gift: gift
        });
        if (res._offline) {
          if (gift > 0 && window.HAN_WALLET && !window.HAN_WALLET.spend(gift, 'Gửi quà Bưu điện cho ' + to)) return;
          const arr = loadLocalMail();
          arr.unshift({ id: Date.now(), from_user_id: c.uid, from_name: c.name, to_user_id: to, mail_type: gift > 0 ? 'gift' : 'letter', message: msg, xu_gift: gift, claimed: false });
          saveLocalMail(arr);
          toast('📮 Đã gửi thư/quà (chế độ Khách local) tới ' + to + '!');
        } else if (res.ok) {
          if (gift > 0 && window.HAN_ECON && typeof window.HAN_ECON.syncWallet === 'function') window.HAN_ECON.syncWallet();
          toast('📮 Đã gửi thư/quà thành công tới ' + to + ' (kể cả khi họ offline)!');
        } else {
          toast('⚠️ Không gửi được: ' + (res.error || 'lỗi hệ thống'));
          return;
        }
        snd(700, 0.09, 'triangle', 0.08);
        openPostModal('inbox');
      };
    }

    boxEl.querySelectorAll('.poClaim').forEach((btn) => {
      btn.onclick = async () => {
        const mid = btn.dataset.id;
        const res = await callRpc('rpc_claim_mail', { p_user_id: c.uid, p_mail_id: Number(mid) });
        if (res._offline) {
          const arr = loadLocalMail();
          const item = arr.find((x) => String(x.id) === String(mid));
          if (!item || item.claimed) return toast('Thư này đã nhận rồi!');
          item.claimed = true;
          saveLocalMail(arr);
          if (item.xu_gift > 0 && window.HAN_WALLET) window.HAN_WALLET.add(item.xu_gift, 'Nhận quà Bưu điện');
          toast('🎁 Đã nhận quà từ ' + (item.from_name || item.from_user_id) + '!');
        } else if (res.ok) {
          if (res.xu_gift > 0 && window.HAN_ECON && typeof window.HAN_ECON.syncWallet === 'function') window.HAN_ECON.syncWallet();
          toast('🎁 Đã nhận quà Bưu điện' + (res.xu_gift > 0 ? (' (+' + fmtXu(res.xu_gift) + ')') : '') + '!');
        } else {
          toast('⚠️ ' + (res.error === 'already_claimed' ? 'Quà này đã được nhận trước đó!' : (res.error || 'Lỗi nhận quà')));
        }
        snd(820, 0.1, 'triangle', 0.08);
        openPostModal('inbox');
      };
    });
  }

  /* --- 5. HOOK ENGINE: VẼ MŨI TÊN GPS SHIPPER & GIAO HÀNG [E] --- */
  registerKindsAndMaps();

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      const r = _ld.call(this, id, ...a);
      placePostOfficeOnCity(this.m);
      return r;
    };
    if (ENGINE.m) placePostOfficeOnCity(ENGINE.m);

    const _tg = ENGINE.tg;
    ENGINE.tg = function () {
      const base = _tg.call(this);
      if (shipState.activeOrder && this.m && this.m.id === 'city' && this.p) {
        const tg = shipState.activeOrder.target;
        const d = Math.hypot(this.p.x - tg.tx * TS, this.p.y - tg.ty * TS);
        if (d < 86) {
          return { d, t: 'shipper_drop', l: '📦 Giao đơn ' + shipState.activeOrder.code + ' tại ' + tg.name + ' [E]' };
        }
      }
      return base;
    };

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'shipper_drop') { completeShipperOrder(); return; }
      if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
        const ac = KIND[t.o.k].act;
        if (ac === 'open_post_mail') { openPostModal('inbox'); return; }
        if (ac === 'open_shipper_board') { openPostModal('shipper'); return; }
      }
      return _use.apply(this, arguments);
    };

    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      if (!shipState.activeOrder || !m || m.id !== 'city' || !ENGINE.p) return;
      const tg = shipState.activeOrder.target;
      const tx = tg.tx * TS, ty = tg.ty * TS;
      const px = ENGINE.p.x, py = ENGINE.p.y;
      L.push({
        y: 1e9,
        ex() {
          // Vòng sáng đích đến
          const pulse = 18 + Math.sin(t * 6) * 4;
          ctx.save();
          ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(rnd(tx), rnd(ty), pulse, 0, Math.PI * 2); ctx.stroke();
          // Mũi tên chỉ hướng quanh nhân vật
          const ang = Math.atan2(ty - py, tx - px);
          const ax = rnd(px + Math.cos(ang) * 34), ay = rnd(py - 12 + Math.sin(ang) * 34);
          ctx.translate(ax, ay); ctx.rotate(ang);
          ctx.fillStyle = '#f97316';
          ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5); ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });
    });
  }

  window.HAN_POST = { open: openPostModal, startOrder: startShipperOrder, state: () => shipState, pos: () => ({ tx: POST_TX, ty: POST_TY }), targets: getDeliveryTargets };
})();
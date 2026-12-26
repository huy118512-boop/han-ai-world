'use strict';
/* ===== MODULE 25: BƯNG BÀN GHẾ TẠI NHÀ · BÀN THỜ GIA TIÊN UY NGHIÊM · THĂM MỘ TỔ =====
   - Tại nhà / căn hộ của người chơi:
     1. Bưng & dời bàn, ghế, chậu cây, sofa, tủ và Bàn Thờ Gia Tiên bằng phím [F] hoặc nút HUD
        (nhân vật bưng vật thể đi lại trực quan trên đầu/trước mặt, bấm [F] lần nữa để đặt xuống).
     2. Bàn Thờ Gia Tiên lớn & uy nghiêm (gỗ gụ chạm rồng, hoành phi "CỬU HUYỀN THẤT TỔ",
        câu đối đỏ, lư đồng thắp hương, đèn dầu, mâm ngũ quả & hoa cúc vàng) — người chơi tự chọn
        vị trí đặt trong nhà và tự động lưu lại bố cục nhà vào localStorage.
     3. Cúng bái & thắp hương theo từng dịp lễ (Thắp hương hàng ngày, Rằm – Mùng 1, Giao thừa / Tết,
        Thanh minh, Đoan Ngọ, Vu Lan, Trung thu, Ngày Giỗ Tổ Tiên).
   - Thăm Mộ Tổ Dòng Họ (tại Nghĩa trang Nhân dân):
     * Đi tắt ngay từ Bàn Thờ tại nhà hoặc vào Nghĩa trang Nhân dân.
     * Tảo mộ (quét lá, làm sạch phần mộ), dâng hoa cúc vàng, thắp hương & khấn nguyện báo công. */
(() => {
  if (window.HAN_HOME_ALTAR) return;

  const TS = (typeof T === 'number') ? T : 32;
  const rnd = Math.round;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  const LAYOUT_KEY = 'han_home_furniture_v1';
  const WORSHIP_KEY = 'han_ancestral_worship_v1';

  const savedLayouts = (() => {
    try { return JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}') || {}; } catch (e) { return {}; }
  })();
  const worshipLog = (() => {
    const def = { incenseCount: 0, offerings: [], tombCleaned: 0, tombVisits: 0, lastOccasion: '' };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(WORSHIP_KEY) || '{}')); } catch (e) { return def; }
  })();

  const saveLayouts = () => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(savedLayouts)); } catch (e) {} };
  const saveWorship = () => { try { localStorage.setItem(WORSHIP_KEY, JSON.stringify(worshipLog)); } catch (e) {} };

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

  function playChime() {
    snd(246.9, 0.45, 'sine', 0.075);
    setTimeout(() => snd(370, 0.32, 'triangle', 0.035), 110);
  }

  /* --- 1. NHẬN DIỆN ĐANG Ở TRONG NHÀ / CĂN HỘ CỦA NGƯỜI CHƠI --- */
  function isPlayerHome(m) {
    if (!m || !m.id || m.id === 'city') return false;
    const id = String(m.id).toLowerCase();
    const nm = String(m.n || '').toLowerCase();
    // Khớp các mã nhà, lô đất, căn hộ Skyview, penthouse, phòng trọ/nhà riêng
    if (/home|house|nha|can_ho|apt|skyview|room|lot|villa|penthouse|my_/.test(id)) return true;
    if (/nhà riêng|căn hộ|phòng ở|skyview|lô nhà|biệt thự/.test(nm)) return true;
    return false;
  }

  /* --- 2. ĐỒ HỌA 2.5D MẪU BÀN THỜ GIA TIÊN LỚN & UY NGHIÊM --- */
  function registerAltarKind() {
    if (typeof KIND === 'undefined') return;
    if (!KIND.ancestral_altar_grand) {
      KIND.ancestral_altar_grand = {
        w: 112, h: 86, col: [48, 18], sh: 28,
        lt: [0, -34, 88, 0.58],
        act: 'open_home_altar',
        lab: 'Bàn Thờ Gia Tiên · Thắp hương & Cúng bái dịp lễ [E] · Bưng dời [F]',
        d(g) {
          // Bóng đổ 2.5D
          g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(8, 36, 98, 48);
          // Bức hoành phi sơn son thếp vàng phía trên ("CỬU HUYỀN THẤT TỔ")
          box(g, 18, 2, 76, 15, '#7f1d1d', '#450a0a');
          g.strokeStyle = '#facc15'; g.lineWidth = 1; g.strokeRect(20.5, 4.5, 71, 10);
          g.fillStyle = '#fde047'; g.font = "bold 6.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
          g.fillText('CỬU HUYỀN THẤT TỔ', 56, 12);
          // Cặp câu đối đỏ chữ vàng hai bên vách gỗ
          [[6, 14], [96, 14]].forEach(([cx, cy]) => {
            box(g, cx, cy, 10, 40, '#991b1b', '#450a0a');
            g.fillStyle = '#fde047';
            for (let dy = 6; dy <= 30; dy += 7) g.fillRect(cx + 3, cy + dy, 4, 3);
          });
          // Vách ốp gỗ gụ trầm phía sau bài vị
          box(g, 18, 18, 76, 24, '#451a03', '#270f02');
          // Khám thờ & Bài vị chạm vàng ở chính giữa
          box(g, 44, 20, 24, 20, '#78350f', '#270f02');
          box(g, 48, 23, 16, 15, '#991b1b', '#450a0a');
          g.fillStyle = '#facc15'; g.fillRect(54, 25, 4, 11);
          // Tủ thờ gỗ gụ lớn chạm trổ uy nghiêm
          box(g, 10, 40, 92, 42, '#5c240c', '#270f02');
          box(g, 8, 36, 96, 7, '#7c3312', '#270f02');
          // Hoa văn chữ Thọ / rồng mạ vàng trước mặt tủ thờ
          g.strokeStyle = '#eab308'; g.lineWidth = 1;
          g.strokeRect(16.5, 46.5, 79, 28);
          g.fillStyle = '#d97706'; g.beginPath(); g.arc(56, 60, 7, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#fde047'; g.beginPath(); g.arc(56, 60, 7, 0, Math.PI * 2); g.stroke();
          // Bát hương đồng lớn ở giữa + 3 nén hương đỏ đang cháy
          box(g, 48, 31, 16, 11, '#d97706', '#78350f');
          [53, 56, 59].forEach((ix) => {
            g.fillStyle = '#92400e'; g.fillRect(ix, 24, 1, 7);
            g.fillStyle = '#ef4444'; g.fillRect(ix, 23, 1.5, 1.5);
          });
          // Đôi đèn dầu / chân nến đồng sáng ấm hai bên
          [24, 84].forEach((lx) => {
            box(g, lx, 31, 5, 9, '#ca8a04', '#713f12');
            g.fillStyle = '#fde047'; g.fillRect(lx + 1, 27, 3, 4);
          });
          // Mâm ngũ quả (trái) & Bình hoa cúc vàng (phải)
          g.fillStyle = '#22c55e'; g.fillRect(32, 34, 5, 4);
          g.fillStyle = '#f97316'; g.fillRect(36, 33, 5, 5);
          g.fillStyle = '#eab308'; g.fillRect(34, 31, 4, 4);
          box(g, 70, 32, 8, 8, '#1d4ed8', '#1e3a8a');
          g.fillStyle = '#facc15'; g.fillRect(69, 27, 10, 5);
        }
      };
    }
    // Bàn gỗ & ghế rời cho phép đặt thêm tại nhà nếu muốn
    if (!KIND.home_wood_table) {
      KIND.home_wood_table = {
        w: 44, h: 32, col: [18, 10], sh: 10,
        d(g) {
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(4, 14, 38, 16);
          box(g, 4, 6, 36, 18, '#9a5b32', '#451a03');
          box(g, 6, 8, 32, 12, '#c27b48', '#78350f');
          box(g, 7, 24, 4, 6, '#5c3520', '#2b180e');
          box(g, 33, 24, 4, 6, '#5c3520', '#2b180e');
        }
      };
    }
    if (!KIND.home_wood_chair) {
      KIND.home_wood_chair = {
        w: 24, h: 28, col: [9, 8], sh: 8,
        d(g) {
          g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(4, 14, 18, 12);
          box(g, 4, 4, 16, 10, '#78350f', '#451a03');
          box(g, 4, 13, 16, 8, '#b45309', '#451a03');
          box(g, 5, 21, 3, 5, '#451a03', '#270f02');
          box(g, 16, 21, 3, 5, '#451a03', '#270f02');
        }
      };
    }
  }

  /* --- 3. CƠ CHẾ BƯNG BÀN, BƯNG GHẾ & ĐẶT LẠI ĐỒ TRONG NHÀ --- */
  const MOVABLE_RE = /table|chair|sofa|stool|bench|plant|lamp|desk|bed|shelf|cab|cooler|altar|dec_|home_wood/;
  let carried = null; // { k, w, h, col, label }

  function isMovableObj(ob) {
    if (!ob || !ob.k) return false;
    const k = String(ob.k).toLowerCase();
    if (/door|wall|stair|exit/.test(k)) return false;
    return MOVABLE_RE.test(k);
  }

  function rebuildSolidsForMap(m) {
    if (!m || !Array.isArray(m.objs)) return;
    // Giữ lại tường bao / vật cản gốc không thuộc m.objs? Tránh mất tường -> chỉ cập nhật solid của từng ob có _solRef
    m.sol = m.sol.filter((s) => !s._fromHomeItem);
    for (const ob of m.objs) {
      if (!ob._homeManaged) continue;
      const K = (typeof KIND !== 'undefined' && KIND[ob.k]) ? KIND[ob.k] : null;
      const rx = (K && K.col && K.col[0]) || 16;
      const ry = (K && K.col && K.col[1]) || 10;
      const boxSol = [ob.x - rx, ob.y - ry, ob.x + rx, ob.y];
      boxSol._fromHomeItem = true;
      m.sol.push(boxSol);
    }
  }

  function snapshotHomeLayout(m) {
    if (!m || !isPlayerHome(m)) return;
    const items = m.objs.filter((o) => isMovableObj(o)).map((o) => ({ k: o.k, x: rnd(o.x), y: rnd(o.y) }));
    savedLayouts[m.id] = { items, updatedAt: Date.now() };
    saveLayouts();
  }

  function applySavedHomeLayout(m) {
    if (!m || !isPlayerHome(m) || m._homeLayoutApplied) return;
    registerAltarKind();
    m._homeLayoutApplied = true;
    const data = savedLayouts[m.id];
    if (!data || !Array.isArray(data.items) || !data.items.length) return;

    // Gỡ đồ di động mặc định và nạp lại đúng vị trí người chơi đã sắp xếp
    const removedBoxes = [];
    m.objs = m.objs.filter((o) => {
      if (isMovableObj(o)) {
        const K = (typeof KIND !== 'undefined' && KIND[o.k]) ? KIND[o.k] : null;
        const rx = (K && K.col && K.col[0]) || 20;
        const ry = (K && K.col && K.col[1]) || 12;
        removedBoxes.push([o.x - rx, o.y - ry, o.x + rx, o.y]);
        return false;
      }
      return true;
    });
    // Loại solid cũ của các đồ di động đã gỡ
    m.sol = m.sol.filter((s) => !removedBoxes.some((rb) =>
      Math.abs(s[0] - rb[0]) < 6 && Math.abs(s[1] - rb[1]) < 6 && Math.abs(s[2] - rb[2]) < 6 && Math.abs(s[3] - rb[3]) < 6
    ));

    for (const it of data.items) {
      const K = (typeof KIND !== 'undefined' && KIND[it.k]) ? KIND[it.k] : null;
      if (!K) continue;
      const ob = { k: it.k, x: rnd(it.x), y: rnd(it.y), o: {}, w: K.w, h: K.h, _homeManaged: true };
      m.objs.push(ob);
    }
    rebuildSolidsForMap(m);
  }

  function findNearestMovable(m, px, py) {
    let best = null, bestD = 72;
    for (const ob of m.objs) {
      if (!isMovableObj(ob)) continue;
      const d = Math.hypot(px - ob.x, py - ob.y);
      if (d < bestD) { bestD = d; best = ob; }
    }
    return best;
  }

  function toggleCarryOrPlace() {
    if (typeof ENGINE === 'undefined' || !ENGINE.m || !ENGINE.p) return;
    const m = ENGINE.m;
    if (!isPlayerHome(m)) {
      toast('🏠 Chỉ có thể bưng bàn ghế và sắp xếp nội thất khi đang ở trong nhà / căn hộ của bạn!');
      return;
    }

    if (!carried) {
      const ob = findNearestMovable(m, ENGINE.p.x, ENGINE.p.y);
      if (!ob) {
        toast('🪑 Hãy lại gần bàn, ghế, chậu cây hoặc Bàn Thờ rồi bấm [F] để bưng lên!');
        return;
      }
      const K = (typeof KIND !== 'undefined' && KIND[ob.k]) ? KIND[ob.k] : {};
      const rx = (K.col && K.col[0]) || 18, ry = (K.col && K.col[1]) || 12;
      // Gỡ khỏi map & gỡ solid tương ứng
      const idx = m.objs.indexOf(ob);
      if (idx >= 0) m.objs.splice(idx, 1);
      m.sol = m.sol.filter((s) => !(Math.abs(s[0] - (ob.x - rx)) < 6 && Math.abs(s[2] - (ob.x + rx)) < 6 && Math.abs(s[3] - ob.y) < 6));
      carried = { k: ob.k, w: K.w || ob.w || 32, h: K.h || ob.h || 32 };
      snd(420, 0.08, 'triangle', 0.07);
      toast('🙌 Đang bưng "' + (ob.k === 'ancestral_altar_grand' ? 'Bàn Thờ Gia Tiên' : ob.k) + '" — Di chuyển tới vị trí mới rồi bấm [F] để đặt xuống!');
      updateHomeHud();
    } else {
      const K = (typeof KIND !== 'undefined' && KIND[carried.k]) ? KIND[carried.k] : null;
      if (!K) { carried = null; updateHomeHud(); return; }
      // Đặt ngay phía trước hướng nhân vật đứng (tránh kẹt người)
      const dir = ENGINE.p.dir || 0;
      const off = [[0, 26], [0, -24], [-26, 0], [26, 0]][dir] || [0, 24];
      const nx = rnd(ENGINE.p.x + off[0]);
      const ny = rnd(ENGINE.p.y + off[1]);

      // Kiểm tra không đặt đè ra ngoài phòng
      const mw = (m.w || 22) * TS, mh = (m.h || 16) * TS;
      if (nx < TS * 1.6 || nx > mw - TS * 1.6 || ny < TS * 3.8 || ny > mh - TS * 1.6) {
        toast('⚠️ Vị trí này sát tường/cửa quá, bước vào trong một chút rồi bấm [F] đặt xuống nhé!');
        return;
      }

      const ob = { k: carried.k, x: nx, y: ny, o: {}, w: K.w, h: K.h, _homeManaged: true };
      m.objs.push(ob);
      const rx = (K.col && K.col[0]) || 16, ry = (K.col && K.col[1]) || 10;
      const sbox = [ob.x - rx, ob.y - ry, ob.x + rx, ob.y];
      sbox._fromHomeItem = true;
      m.sol.push(sbox);

      const label = (carried.k === 'ancestral_altar_grand') ? 'Bàn Thờ Gia Tiên' : carried.k;
      carried = null;
      snapshotHomeLayout(m);
      snd(320, 0.09, 'triangle', 0.07);
      toast('✅ Đã đặt "' + label + '" và lưu bố cục nhà của bạn!');
      updateHomeHud();
    }
  }

  function spawnItemToCarry(kindName, label) {
    if (typeof ENGINE === 'undefined' || !ENGINE.m || !isPlayerHome(ENGINE.m)) {
      return toast('🏠 Hãy vào bên trong nhà / căn hộ của bạn để đặt đồ nhé!');
    }
    registerAltarKind();
    if (carried) return toast('Bạn đang bưng 1 món đồ rồi, bấm [F] đặt xuống trước đã!');
    const K = (typeof KIND !== 'undefined' && KIND[kindName]) ? KIND[kindName] : null;
    if (!K) return;
    // Nếu là Bàn Thờ Gia Tiên và trong nhà đã có sẵn -> nhắc dùng [F] bưng dời thay vì đặt 2 cái
    if (kindName === 'ancestral_altar_grand' && ENGINE.m.objs.some((o) => o.k === 'ancestral_altar_grand')) {
      return toast('🪔 Trong nhà đã có Bàn Thờ Gia Tiên rồi! Hãy lại gần bấm [F] nếu muốn dời vị trí.');
    }
    carried = { k: kindName, w: K.w, h: K.h };
    if (window.HAN_CIVIC && window.HAN_CIVIC.open) window.HAN_CIVIC.close();
    snd(520, 0.09, 'triangle', 0.07);
    toast('🙌 Đang bưng ' + label + ' — Đi tới nơi trang trọng nhất trong nhà rồi bấm [F] để đặt!');
    updateHomeHud();
  }

  /* --- 4. MODAL CÚNG BÁI BÀN THỜ GIA TIÊN & MODAL THĂM MỘ TỔ --- */
  const OCCASIONS = [
    { id: 'daily', name: 'Thắp hương hàng ngày / Rằm – Mùng 1', cost: 0, note: 'Thành tâm dâng 3 nén hương cầu bình an & học hành tấn tới.' },
    { id: 'tet', name: 'Cúng Giao thừa & Tết Nguyên đán', cost: 0, note: 'Bày mâm ngũ quả, bánh chưng, hoa đào/mai kính mời Gia tiên về ăn Tết.' },
    { id: 'thanh_minh', name: 'Lễ Tết Thanh minh', cost: 0, note: 'Tưởng nhớ cội nguồn, chuẩn bị lễ đi tảo mộ Tổ tiên.' },
    { id: 'vu_lan', name: 'Lễ Vu Lan báo hiếu & Trung thu', cost: 0, note: 'Bày mâm cỗ chay, hoa sen & bánh trung thu báo hiếu ông bà.' },
    { id: 'gio', name: 'Ngày Giỗ Tổ Tiên / Gia đình', cost: 0, note: 'Dâng mâm cơm cúng trang trọng, tưởng niệm công đức sinh thành.' }
  ];

  function openAltarModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'home_altar';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    let html = '<h3><span>🪔 BÀN THỜ GIA TIÊN — CỬU HUYỀN THẤT TỔ</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:10px;border-left:3px solid #eab308">' +
      '<b>Thành kính dâng hương Tổ tiên</b>' +
      '<div style="font-size:12px;margin-top:3px">Số lượt thắp hương: <b>' + worshipLog.incenseCount + '</b> · Lượt thăm Mộ Tổ: <b>' + worshipLog.tombVisits + '</b></div></div>' +
      '<div class="card" style="margin-top:6px;padding:10px"><b>📅 Chọn dịp lễ cúng bái (Miễn phí)</b>' +
      OCCASIONS.map((oc) => '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:6px;flex-wrap:wrap">' +
        '<div><b>' + esc(oc.name) + '</b><div style="font-size:11px;opacity:.82">' + esc(oc.note) + '</div></div>' +
        '<button class="on alOffer" data-id="' + oc.id + '">🪔 Thắp hương</button></div>').join('') +
      '</div>' +
      '<div class="card" style="margin-top:6px;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<span>🕊️ Muốn đi thăm và tảo mộ Tổ tiên?</span>' +
      '<button id="alGoTomb" class="on">🕊️ Đi thăm Mộ Tổ ngay</button></div>';

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelectorAll('.alOffer').forEach((b) => {
      b.onclick = () => {
        const oc = OCCASIONS.find((x) => x.id === b.dataset.id);
        if (!oc) return;
        worshipLog.incenseCount++;
        worshipLog.lastOccasion = oc.name;
        worshipLog.offerings.unshift({ name: oc.name, at: new Date().toLocaleDateString('vi-VN') });
        worshipLog.offerings = worshipLog.offerings.slice(0, 12);
        saveWorship();
        playChime();
        if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(8, '🪔', '#fde047');
        if (window.HAN_VITAL && typeof window.HAN_VITAL.addMood === 'function') window.HAN_VITAL.addMood(15);
        toast('🪔 Đã thành kính thắp hương: ' + oc.name + '. Tâm an, gia đạo bình an!');
        openAltarModal();
      };
    });
    boxEl.querySelector('#alGoTomb').onclick = () => {
      window.HAN_CIVIC.close();
      if (typeof ENGINE !== 'undefined' && ENGINE.load) {
        ENGINE.load('civil_cemetery', 13, 10.5);
        toast('🕊️ Đã tới Khu Mộ Tổ Dòng Họ tại Nghĩa trang Nhân dân.');
      }
    };
  }

  const STELE_LOCAL_KEY = 'han_ancestral_stele_v1';

  function getSbCfgStele() {
    const ext = window.HanExt || {};
    const u = ext.user || {};
    const url = ext.supabaseUrl || window.SUPABASE_URL || '';
    const key = ext.supabaseAnonKey || window.SUPABASE_ANON_KEY || '';
    const uid = u.userId || u.id || window.HAN_USER_ID || '';
    const name = u.name || u.displayName || 'Công dân';
    return { url: String(url).replace(/\/$/, ''), key, uid: String(uid || 'guest_local'), name: String(name), online: Boolean(url && key && uid && !String(uid).startsWith('guest_')) };
  }

  async function fetchSteleEntries() {
    const c = getSbCfgStele();
    if (c.online) {
      try {
        const res = await fetch(c.url + '/rest/v1/ancestral_stele?select=user_id,family_name,tribute_note,updated_at&order=updated_at.desc&limit=40', {
          headers: { 'apikey': c.key, 'Authorization': 'Bearer ' + c.key }
        });
        if (res.ok) return await res.json();
      } catch (e) {}
    }
    try { return JSON.parse(localStorage.getItem(STELE_LOCAL_KEY) || '[]') || []; } catch (e) { return []; }
  }

  async function saveSteleEntry(familyName, tributeNote) {
    const c = getSbCfgStele();
    const cleanName = String(familyName || '').trim().slice(0, 50);
    const cleanNote = String(tributeNote || '').trim().slice(0, 120);
    if (cleanName.length < 2) return { ok: false, error: 'Tên dòng họ / tổ tiên cần ít nhất 2 ký tự!' };

    if (c.online) {
      try {
        const res = await fetch(c.url + '/rest/v1/rpc/rpc_upsert_stele_name', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': c.key, 'Authorization': 'Bearer ' + c.key },
          body: JSON.stringify({ p_user_id: c.uid, p_family_name: cleanName, p_tribute_note: cleanNote })
        });
        const data = await res.json().catch(() => ({ ok: false }));
        if (res.ok && data && data.ok) return { ok: true, online: true };
      } catch (e) {}
    }
    // Fallback localStorage
    let list = [];
    try { list = JSON.parse(localStorage.getItem(STELE_LOCAL_KEY) || '[]') || []; } catch (e) {}
    const idx = list.findIndex((x) => x.user_id === c.uid);
    const item = { user_id: c.uid, family_name: cleanName, tribute_note: cleanNote, updated_at: new Date().toISOString() };
    if (idx >= 0) list[idx] = item; else list.unshift(item);
    try { localStorage.setItem(STELE_LOCAL_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) {}
    return { ok: true, online: false };
  }

  async function openAncestralTombModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'ancestral_tomb';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const c = getSbCfgStele();
    const entries = await fetchSteleEntries();
    const myEntry = entries.find((x) => x.user_id === c.uid);

    const steleHtml = entries.length
      ? entries.map((e) =>
          '<div style="padding:5px 8px;margin-top:4px;background:rgba(15,23,42,0.55);border:1px solid rgba(250,204,21,0.35);border-radius:4px">' +
          '<b style="color:#fde047">🪦 ' + esc(e.family_name) + '</b>' +
          (e.tribute_note ? '<div style="font-size:11px;opacity:.88;margin-top:2px">"' + esc(e.tribute_note) + '"</div>' : '') +
          '</div>'
        ).join('')
      : '<div style="font-size:12px;opacity:.8;margin-top:4px">Bia đá chưa có tên nào. Hãy là người đầu tiên khắc tên dòng họ / tổ tiên nhà mình lên Bia Đá chung nhé!</div>';

    boxEl.innerHTML =
      '<h3><span>🪦 KHU MỘ TỔ CHUNG & BIA ĐÁ GHI DANH</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:10px;border-left:3px solid #eab308">' +
      '<b>Khu Mộ Tổ Chung của cư dân Thành phố — Ai cũng có thể khắc tên dòng họ mình lên Bia Đá, không lo nhầm mộ nhà người khác!</b>' +
      '<div style="font-size:12px;margin-top:4px">Số lần thăm mộ: <b>' + worshipLog.tombVisits + '</b> · Số lần tảo mộ sạch đẹp: <b>' + worshipLog.tombCleaned + '</b></div></div>' +
      '<div class="card" style="margin-top:6px;padding:10px;background:linear-gradient(180deg,rgba(51,65,85,.78),rgba(30,41,59,.9));border:1.5px solid #94a3b8">' +
      '<div style="text-align:center;font-weight:700;color:#fde047;letter-spacing:.5px;margin-bottom:6px">═══ BIA ĐÁ GHI DANH TỔ TIÊN CÁC DÒNG HỌ (' + entries.length + ') ═══</div>' +
      '<div style="max-height:135px;overflow-y:auto;padding-right:3px">' + steleHtml + '</div>' +
      '<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.15);display:flex;flex-direction:column;gap:5px">' +
      '<input id="stFamName" maxlength="50" value="' + esc(myEntry ? myEntry.family_name : '') + '" placeholder="Khắc tên lên bia (VD: Dòng họ Trương, Tổ tiên họ Nguyễn...)" style="padding:6px;width:100%;box-sizing:border-box">' +
      '<input id="stNote" maxlength="120" value="' + esc(myEntry ? myEntry.tribute_note : '') + '" placeholder="Lời tri ân ngắn (không bắt buộc, VD: Con cháu đời đời ghi nhớ)" style="padding:6px;width:100%;box-sizing:border-box">' +
      '<button id="stSaveBtn" class="on">🪨 ' + (myEntry ? 'Cập nhật tên trên Bia Đá' : 'Khắc tên lên Bia Đá (Miễn phí)') + '</button>' +
      '</div></div>' +
      '<div class="card" style="margin-top:6px;padding:10px;display:flex;gap:7px;flex-wrap:wrap">' +
      '<button id="tbClean" class="on">🧹 Tảo mộ · Quét lá sạch đẹp</button>' +
      '<button id="tbIncense" class="on">🪔 Thắp hương & Đặt hoa cúc vàng</button>' +
      '<button id="tbPray">🙏 Khấn nguyện báo công</button>' +
      '</div>';

    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#stSaveBtn').onclick = async () => {
      const fn = (boxEl.querySelector('#stFamName').value || '').trim();
      const nt = (boxEl.querySelector('#stNote').value || '').trim();
      const r = await saveSteleEntry(fn, nt);
      if (!r.ok) return toast('⚠️ ' + (r.error || 'Không thể khắc tên!'));
      playChime();
      toast('🪨 Đã khắc "' + fn + '" lên Bia Đá Mộ Tổ Chung' + (r.online ? ' (đồng bộ toàn server)!' : '!'));
      openAncestralTombModal();
    };
    boxEl.querySelector('#tbClean').onclick = () => {
      worshipLog.tombCleaned++;
      worshipLog.tombVisits++;
      saveWorship();
      playChime();
      toast('🧹 Đã quét sạch lá khô và chỉnh trang Khu Mộ Tổ Chung thật trang nghiêm!');
      openAncestralTombModal();
    };
    boxEl.querySelector('#tbIncense').onclick = () => {
      worshipLog.incenseCount++;
      worshipLog.tombVisits++;
      saveWorship();
      playChime();
      if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(8, '🌼', '#facc15');
      toast('🪔 Đã thắp nén hương thơm và dâng bó hoa cúc vàng kính viếng Tổ tiên.');
      openAncestralTombModal();
    };
    boxEl.querySelector('#tbPray').onclick = () => {
      const msg = (prompt('Lời khấn nguyện báo cáo Tổ tiên:', 'Con cháu xin báo cáo luôn chăm chỉ học tập, mong ông bà phù hộ gia đình bình an!') || '').trim();
      if (!msg) return;
      worshipLog.tombVisits++;
      saveWorship();
      playChime();
      toast('🙏 Đã thành tâm khấn nguyện trước Bia Mộ Tổ Chung.');
      openAncestralTombModal();
    };
  }

  function openHomeDecorModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'home_decor';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    boxEl.innerHTML =
      '<h3><span>🏠 BỐ TRÍ NHÀ CỬA & BÀN THỜ GIA TIÊN</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:10px">' +
      '<b>🪑 Bưng & dời bàn ghế trực tiếp trong nhà</b>' +
      '<div style="font-size:12px;margin-top:4px">Đứng gần bất kỳ bàn, ghế, tủ, chậu cây hoặc Bàn Thờ nào trong nhà rồi bấm phím <b>[F]</b> (hoặc nút Bưng đồ) để nhấc lên mang đi chỗ khác và bấm <b>[F]</b> lần nữa để đặt xuống. Bố cục tự lưu lại!</div></div>' +
      '<div class="card" style="margin-top:6px;padding:10px;display:flex;flex-direction:column;gap:7px">' +
      '<button id="hdAltar" class="on">🪔 Lấy & Đặt Bàn Thờ Gia Tiên Lớn (Uy nghiêm · Miễn phí)</button>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
      '<button id="hdTable">🪵 Lấy thêm Bàn gỗ để tự kê</button>' +
      '<button id="hdChair">🪑 Lấy thêm Ghế gỗ để tự kê</button>' +
      '<button id="hdGoTomb">🕊️ Đi thăm Mộ Tổ dòng họ</button>' +
      '</div></div>';
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#hdAltar').onclick = () => spawnItemToCarry('ancestral_altar_grand', 'Bàn Thờ Gia Tiên lớn');
    boxEl.querySelector('#hdTable').onclick = () => spawnItemToCarry('home_wood_table', 'Bàn gỗ');
    boxEl.querySelector('#hdChair').onclick = () => spawnItemToCarry('home_wood_chair', 'Ghế gỗ');
    boxEl.querySelector('#hdGoTomb').onclick = () => {
      window.HAN_CIVIC.close();
      if (typeof ENGINE !== 'undefined' && ENGINE.load) ENGINE.load('civil_cemetery', 13, 10.5);
    };
  }

  /* --- 5. THANH NÚT NHANH KHI Ở TRONG NHÀ + PHÍM [F] BƯNG/ĐẶT ĐỒ --- */
  const homeBar = document.createElement('div');
  homeBar.id = 'hanHomeCarryBar';
  homeBar.style.cssText = 'position:fixed;bottom:108px;left:50%;white-space:nowrap;transform:translateX(-50%);z-index:32;display:none;background:rgba(20,16,28,0.92);border:1.5px solid #eab308;border-radius:8px;padding:5px 10px;color:#fff7e6;font-size:12px;gap:7px;align-items:center;box-shadow:0 8px 22px rgba(0,0,0,0.45)';
  document.body.appendChild(homeBar); // bottom:108px để nằm hẳn phía trên nút "➕ Đặt phòng mới" (bottom:52px)

  function updateHomeHud() {
    const inHome = (typeof ENGINE !== 'undefined' && ENGINE.m && isPlayerHome(ENGINE.m));
    if (!inHome) {
      carried = null;
      homeBar.style.display = 'none';
      return;
    }
    homeBar.style.display = 'flex';
    homeBar.innerHTML =
      '<button id="hbCarry" class="on" style="padding:4px 9px;font-size:12px">' +
      (carried ? '⬇️ Đặt đồ xuống [F]' : '🙌 Bưng bàn / ghế [F]') + '</button>' +
      '<button id="hbDecor" style="padding:4px 9px;font-size:12px">🪔 Đặt Bàn Thờ & Đồ nhà</button>';
    homeBar.querySelector('#hbCarry').onclick = () => toggleCarryOrPlace();
    homeBar.querySelector('#hbDecor').onclick = () => openHomeDecorModal();
  }

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'f' && e.key !== 'F') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.activeElement && (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable)) return;
    if (typeof WMAP !== 'undefined' && WMAP.on()) return;
    if (window.HAN_CIVIC && window.HAN_CIVIC.open) return;
    if (window.HAN_COMPUTER && window.HAN_COMPUTER.isOpen && window.HAN_COMPUTER.isOpen()) return;
    if (typeof ENGINE !== 'undefined' && ENGINE.m && isPlayerHome(ENGINE.m)) {
      e.preventDefault();
      toggleCarryOrPlace();
    }
  });

  /* --- 6. HOOK ENGINE: VẼ VẬT ĐANG BƯNG TRÊN ĐẦU NHÂN VẬT + KHÓI HƯƠNG BÀN THỜ --- */
  registerAltarKind();

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      carried = null;
      const r = _ld.call(this, id, ...a);
      applySavedHomeLayout(this.m);
      updateHomeHud();
      return r;
    };
    if (ENGINE.m) {
      applySavedHomeLayout(ENGINE.m);
      updateHomeHud();
    }

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
        if (KIND[t.o.k].act === 'open_home_altar') { openAltarModal(); return; }
      }
      return _use.apply(this, arguments);
    };

    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      // 1. Vẽ đồ đang bưng ngay phía trên đầu nhân vật (kèm khung xanh gợi ý vị trí đặt)
      if (carried && ENGINE.p && m && isPlayerHome(m)) {
        const K = (typeof KIND !== 'undefined' && KIND[carried.k]) ? KIND[carried.k] : null;
        const px = ENGINE.p.x, py = ENGINE.p.y;
        const dir = ENGINE.p.dir || 0;
        const off = [[0, 26], [0, -24], [-26, 0], [26, 0]][dir] || [0, 24];
        L.push({
          y: py + 8,
          ex() {
            ctx.save();
            // Khung nét đứt báo vị trí sẽ đặt xuống
            ctx.strokeStyle = 'rgba(250,204,21,0.75)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(rnd(px + off[0] - 18), rnd(py + off[1] - 12), 36, 20);
            ctx.setLineDash([]);
            // Vẽ thu nhỏ 0.65x món đồ đang bưng trên đầu nhân vật
            if (K && typeof K.d === 'function') {
              ctx.translate(rnd(px - (K.w * 0.65) / 2), rnd(py - 46 - (K.h * 0.65) * 0.5));
              ctx.scale(0.65, 0.65);
              ctx.globalAlpha = 0.92;
              K.d(ctx);
            }
            ctx.restore();
          }
        });
      }

      // 2. Làn khói hương bay nhẹ từ Bàn Thờ Gia Tiên (trong nhà) hoặc Mộ Tổ (nghĩa trang)
      if (m && Array.isArray(m.objs)) {
        for (const ob of m.objs) {
          if (ob.k !== 'ancestral_altar_grand' && ob.k !== 'ancestral_tomb') continue;
          L.push({
            y: ob.y + 4,
            ex() {
              ctx.save();
              ctx.fillStyle = 'rgba(241,245,249,0.42)';
              for (let i = 0; i < 3; i++) {
                const lift = ((t * 14 + i * 9) % 24);
                const sx = rnd(ob.x + Math.sin(t * 2 + i) * 3.5);
                const sy = rnd(ob.y - 36 - lift);
                ctx.globalAlpha = Math.max(0, 0.45 - lift / 56);
                ctx.beginPath(); ctx.arc(sx, sy, 2.2 + lift * 0.06, 0, Math.PI * 2); ctx.fill();
              }
              ctx.restore();
            }
          });
        }
      }
    });
  }

  window.HAN_HOME_ALTAR = {
    toggleCarry: toggleCarryOrPlace,
    openDecor: openHomeDecorModal,
    openAltar: openAltarModal,
    openTomb: openAncestralTombModal,
    placeAltar: () => spawnItemToCarry('ancestral_altar_grand', 'Bàn Thờ Gia Tiên lớn'),
    saveLayout: snapshotHomeLayout,
    isHome: isPlayerHome
  };
})();
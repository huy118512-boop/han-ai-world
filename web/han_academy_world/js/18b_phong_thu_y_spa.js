'use strict';
/* ===== MODULE 18B: PHÒNG KHÁM THÚ Y & SPA THÚ CƯNG (ĐỢT 3 - LƯỢT 3.4) =====
   Hook gọn vào window.HAN_PETS (11_thu_cung_va_dong_vat.js) mà không làm hỏng file cũ.
   - Đặt góc Phòng Thú y & Spa (vách kính y tế + bồn tắm sứ) sát Trạm Thú Cưng.
   - Tắm rửa & Spa (25 Xu): bong bóng xà phòng, hồi 100% tâm trạng/sạch sẽ.
   - Khám & Điều trị thú bị đói lâu ngày (40 Xu): hồi 100% sức khỏe & Độ no. */
(() => {
  if (window.HAN_VET) return;

  const TS = (typeof T === 'number') ? T : 32;
  const PARKING = [33.5, 50.25, 8, 4]; // [x, y, w, h] theo ô
  const CLOSE_HOUR = 21; // cờ cho file 12 đồng bộ tắt đèn
  let vetPos = null;

  // Đọc muộn để luôn bám theo Trạm Thú Cưng (file 11); số dự phòng chỉ dùng khi thiếu shopPos
  const shopPos = () => (window.HAN_PETS && window.HAN_PETS.shopPos) || { tx: 38.6, ty: 56.8, w: 160, h: 146 };

  // CITY.isRoad nhận tọa độ pixel
  const isRoad = (x, y) => typeof CITY !== 'undefined' && !!CITY.isRoad && !!CITY.isRoad(x, y);
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

  // Vị trí pixel của 2 NPC trước cửa: ưu tiên như cũ, nếu trúng đường thì nép sát nhà hơn
  function staffSpots(tx, ty) {
    const cx = (tx + 0.5) * TS, by = (ty + 1) * TS;
    return [-1.1, 0.7].map((dx) => {
      const spots = [0.8, 0.5, 0.25].map((dy) => ({ x: cx + dx * TS, y: by + dy * TS }));
      return spots.find((p) => !isRoad(p.x, p.y)) || null;
    });
  }

  // Điểm phạt của một vị trí (0 = hợp lệ)
  function penalty(m, tx, ty, K) {
    const cx = (tx + 0.5) * TS, by = (ty + 1) * TS;
    const r = [cx - K.w / 2, by - K.h, cx + K.w / 2, by];
    let score = 0, onRoad = false;
    for (let i = 0; i <= 8 && !onRoad; i++) {
      for (let j = 0; j <= 8 && !onRoad; j++) {
        onRoad = isRoad(r[0] + 1 + (K.w - 2) * i / 8, r[1] + 1 + (K.h - 2) * j / 8);
      }
    }
    if (onRoad) score += 100;
    if (staffSpots(tx, ty).some((p) => !p)) score += 50;
    const [px, py, pw, ph] = PARKING;
    if (hit(r, [px * TS, py * TS, (px + pw) * TS, (py + ph) * TS])) score += 20;
    if (m) {
      // Công trình rộng từ 2 ô (showroom, café, pet_shop...) và mọi vùng va chạm
      const blocked = m.objs.some((o) => {
        if (o.k === 'vet_clinic_wing') return false;
        const k = KIND[o.k] || {}, w = o.w || k.w, h = o.h || k.h;
        return w >= 2 * TS && h && hit(r, [o.x - w / 2, o.y - h, o.x + w / 2, o.y]);
      }) || (m.sol || []).some((b) => hit(r, b));
      if (blocked) score += 10;
    }
    return score;
  }

  function findSpot(m, K) {
    const s = shopPos();
    const gap = (s.w / 2 + K.w / 2) / TS + 0.5;
    const list = [];
    // 1) Bên trái (Tây), được nhích nhẹ xuống Nam hoặc ra xa thêm
    [0, 0.5, 1].forEach((dx) => [0, 0.3, 0.6].forEach((dy) => list.push([s.tx - gap - dx, s.ty + dy])));
    // 2) Phía Bắc Trạm Thú Cưng
    [0.1, 0.5, 1].forEach((d) => [0, gap].forEach((dx) => list.push([s.tx - dx, s.ty - s.h / TS - d])));
    let best = null;
    for (const [tx, ty] of list) {
      const score = penalty(m, tx, ty, K);
      if (!best || score < best.score) best = { tx, ty, score };
      if (!score) break;
    }
    if (best.score) console.warn('[HAN_VET] Không tìm được vị trí trống hoàn toàn, điểm phạt:', best.score, best);
    return best;
  }

  // Thêm/cập nhật điểm dịch chuyển nhanh, chung nhóm với pet_shop
  function syncMapPoint(tx, ty) {
    if (typeof WMAP === 'undefined' || !WMAP._z || typeof GEO === 'undefined') return;
    let z = WMAP._z.find((v) => v.id === 'vet_clinic');
    if (!z) {
      z = { id: 'vet_clinic', open: 1, l: 'Phòng Khám Thú y & Spa', s: '🩺 Thú y', gp: 'Đại lộ Ven Sông Tây', col: '#059669', d: 'Tắm Spa và khám chữa cho thú cưng.', hv: 0 };
      WMAP._z.push(z);
    }
    const x = tx / GEO.W * 380, y = ty / GEO.H * 240;
    Object.assign(z, { to: ['city', tx, ty + 1.8], tx, ty, x, y, rc: [x - 8, y - 8, 16, 16] });
  }
  const rnd = Math.round;
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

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

  if (typeof KIND !== 'undefined' && !KIND.vet_clinic_wing) {
    KIND.vet_clinic_wing = {
      w: 112, h: 122, col: [52, 22], sh: 34,
      offAt: CLOSE_HOUR,
      lt: [0, -40, 74, 0.52],
      act: 'open_vet_clinic',
      lab: 'Phòng Khám Thú y & Spa Thú cưng (Tắm 25 Xu · Khám 40 Xu) [E]',
      d(g) {
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(10, 44, 98, 76);
        box(g, 6, 36, 100, 82, '#f0fdfa', '#0f766e');
        box(g, 2, 20, 108, 18, '#059669', '#065f46');
        // Biển chữ thập y tế xanh lá
        box(g, 22, 6, 68, 16, '#ffffff', '#059669');
        g.fillStyle = '#10b981'; g.fillRect(28, 11, 8, 2); g.fillRect(31, 8, 2, 8);
        g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'left'; g.fillStyle = '#065f46';
        g.fillText('THÚ Y & SPA', 40, 17);
        // Vách kính phòng khám + bàn inox + bồn tắm sứ
        box(g, 14, 52, 40, 36, '#bae6fd', '#0284c7');
        g.fillStyle = 'rgba(255,255,255,0.32)'; g.fillRect(18, 55, 5, 30);
        box(g, 62, 52, 36, 36, '#e0f2fe', '#0284c7');
        box(g, 68, 64, 24, 14, '#ffffff', '#94a3b8'); // bồn tắm sứ
        box(g, 42, 84, 28, 34, '#0d9488', '#115e59');
      }
    };
  }

  function placeVetWing(m) {
    if (!m || m.id !== 'city' || !KIND.vet_clinic_wing) return;
    if (m.objs.some((o) => o.k === 'vet_clinic_wing')) return;
    const K = KIND.vet_clinic_wing;
    vetPos = findSpot(m, K);
    const { tx, ty } = vetPos;
    const spots = staffSpots(tx, ty).map((p, i) => p || { x: (tx + 0.5 + [-1.1, 0.7][i]) * TS, y: (ty + 1.25) * TS });
    const ob = { k: 'vet_clinic_wing', x: (tx + 0.5) * TS, y: (ty + 1) * TS, o: {}, w: K.w, h: K.h, offAt: CLOSE_HOUR };
    m.objs.push(ob);
    m.sol.push([ob.x - K.col[0], ob.y - K.col[1], ob.x + K.col[0], ob.y]);
    m.lights.push({ x: ob.x + K.lt[0], y: ob.y + K.lt[1], r: K.lt[2], a: K.lt[3], offAt: CLOSE_HOUR });
    syncMapPoint(tx, ty);
    // 3 NPC bản gọn đứng trực trước/bên Phòng Thú y
    const staff = [
      { _vetNpc: 1, n: 'Bác sĩ Thú y Thảo', x: spots[0].x, y: spots[0].y, dir: 0, hair: '#1e293b', shirt: '#f8fafc', pants: '#0f766e', say: ['Thú cưng bị bỏ đói lâu ngày hay mệt? Đưa vào Phòng Thú y khám 40 Xu là khỏe 100% ngay!'] },
      { _vetNpc: 1, n: 'Spa Thú cưng Vy', x: spots[1].x, y: spots[1].y, dir: 0, hair: '#78350f', shirt: '#38bdf8', pants: '#1e293b', say: ['Tắm rửa bong bóng & chải lông thơm tho chỉ 25 Xu thôi nè!'] }
    ];
    if (Array.isArray(m.ns) && !m.ns.some((n) => n._vetNpc)) m.ns = m.ns.concat(staff);
  }

  function spaPet(pet) {
    if (!pet) return;
    if (window.HAN_WALLET && !window.HAN_WALLET.spend(25, 'Tắm rửa & Spa thú cưng: ' + pet.name, { buildingId: 'pet_shop' })) return;
    pet.mood = 100;
    pet.clean = 100;
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(12, '🫧', '#7dd3fc');
    if (window.HAN_PETS && window.HAN_PETS.sound) window.HAN_PETS.sound((pet.cid || 'cat').split('_')[0], 'happy', 1);
    toast('🫧 Đã tắm rửa & làm đẹp cho ' + pet.name + ' (−25 Xu · Tâm trạng 100%)!');
    openVetModal();
  }

  function healPet(pet) {
    if (!pet) return;
    if (window.HAN_WALLET && !window.HAN_WALLET.spend(40, 'Khám & điều trị thú y: ' + pet.name, { buildingId: 'pet_shop' })) return;
    pet.hunger = 100;
    pet.mood = 100;
    pet.sick = false;
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(10, '💚', '#4ade80');
    if (window.HAN_PETS && window.HAN_PETS.sound) window.HAN_PETS.sound((pet.cid || 'cat').split('_')[0], 'happy', 1);
    toast('🩺 Bác sĩ Thú y đã khám & điều trị hồi phục 100% cho ' + pet.name + ' (−40 Xu)!');
    openVetModal();
  }

  function openVetModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'vet_clinic';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const pets = (window.HAN_PETS && typeof window.HAN_PETS.list === 'function') ? window.HAN_PETS.list() : [];
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;

    let html = '<h3><span>🩺 PHÒNG KHÁM THÚ Y & SPA THÚ CƯNG</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="display:flex;justify-content:space-between;padding:7px 10px">' +
      '<span>Bản gọn: Quản lý · Bác sĩ Thú y Thảo · Spa Vy</span><span>Ví: <b>' + xu.toLocaleString('vi-VN') + ' Xu</b></span></div>';

    if (!pets.length) {
      html += '<div class="card" style="padding:12px;margin-top:6px">Bạn chưa nhận nuôi thú cưng nào. Ghé Trạm Thú Cưng bên cạnh để đón một bé Mèo, Chó hoặc Chim trước nhé!</div>';
    } else {
      pets.forEach((o) => {
        const weak = (o.hunger < 35 || o.mood < 35);
        html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<div><b>🐾 ' + esc(o.name) + '</b> ' + (weak ? '<span class="badge no">Đang yếu / đói</span>' : '<span class="badge ok">Khỏe mạnh</span>') +
          '<div style="font-size:11.5px;margin-top:2px">Độ no: <b>' + Math.round(o.hunger) + '%</b> · Tâm trạng: <b>' + Math.round(o.mood) + '%</b></div></div>' +
          '<div style="display:flex;gap:6px">' +
          '<button class="on vetSpa" data-u="' + esc(o.uid) + '">🫧 Tắm Spa (25 Xu)</button>' +
          '<button class="on vetHeal" data-u="' + esc(o.uid) + '">🩺 Khám & Chữa (40 Xu)</button>' +
          '</div></div>';
      });
    }

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    const bx = boxEl.querySelector('#cvX');
    if (bx) bx.onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelectorAll('.vetSpa').forEach((b) => {
      b.onclick = () => spaPet(pets.find((x) => x.uid === b.dataset.u));
    });
    boxEl.querySelectorAll('.vetHeal').forEach((b) => {
      b.onclick = () => healPet(pets.find((x) => x.uid === b.dataset.u));
    });
  }

  if (typeof KIND !== 'undefined' && KIND.vet_clinic_wing) {
    const p = findSpot(null, KIND.vet_clinic_wing);
    syncMapPoint(p.tx, p.ty);
  }

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      const r = _ld.call(this, id, ...a);
      placeVetWing(this.m);
      return r;
    };
    if (ENGINE.m) placeVetWing(ENGINE.m);

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'act' && t.o && KIND[t.o.k] && KIND[t.o.k].act === 'open_vet_clinic') {
        openVetModal();
        return;
      }
      return _use.apply(this, arguments);
    };
  }

  window.HAN_VET = { pos: () => vetPos, open: openVetModal, spa: spaPet, heal: healPet };
})();
'use strict';
/* ===== MODULE 22: PHỦ DÀY NỘI THẤT THÔNG MINH CHO TẤT CẢ TÒA NHÀ TRONG THÀNH PHỐ =====
   - Tự động quét mọi bản đồ trong nhà (m.id !== 'city') khi người chơi bước vào.
   - Tự chọn bộ đồ nội thất đúng chủ đề từng tòa (Bàn ghế quán ăn, Bàn làm việc văn phòng,
     Sofa tiếp khách, Kệ sách/Tủ hồ sơ, Ghế băng chờ, Cây nước, Đèn cây, Chậu cây...).
   - Tự né toàn bộ cửa ra vào, điểm spawn, NPC, lối đi giữa phòng và vật thể đã có (không kẹt nhân vật).
   - Đồ họa 2.5D sắc nét (Math.round, viền mảnh 1px, bóng đổ nhẹ, không lạm dụng shadowBlur -> 60 FPS). */
(() => {
  if (window.HAN_RICH_INTERIOR) return;

  const TS = (typeof T === 'number') ? T : 32;
  const rnd = Math.round;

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

  /* --- 1. THƯ VIỆN ĐỒ NỘI THẤT 2.5D SẮC NÉT --- */
  function registerDecorKinds() {
    if (typeof KIND === 'undefined') return;

    // Bộ bàn gỗ + 2 ghế hai bên (dùng cho quán ăn, café, phòng chờ, văn phòng)
    if (!KIND.dec_table_chairs) {
      KIND.dec_table_chairs = {
        w: 64, h: 36, col: [28, 12], sh: 12,
        d(g) {
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(4, 14, 58, 20);
          // Ghế trái
          box(g, 3, 10, 12, 16, '#78350f', '#451a03');
          box(g, 5, 13, 8, 9, '#b45309', '#451a03');
          // Ghế phải
          box(g, 49, 10, 12, 16, '#78350f', '#451a03');
          box(g, 51, 13, 8, 9, '#b45309', '#451a03');
          // Mặt bàn gỗ ở giữa + ly/sổ nhỏ
          box(g, 16, 7, 32, 22, '#9a5b32', '#451a03');
          box(g, 18, 9, 28, 14, '#c27b48', '#78350f');
          box(g, 22, 12, 6, 6, '#f8fafc', '#64748b');
          box(g, 36, 13, 6, 5, '#fde68a', '#b45309');
        }
      };
    }

    // Bàn tròn quán ăn / café + 2 ghế đẩu
    if (!KIND.dec_cafe_set) {
      KIND.dec_cafe_set = {
        w: 58, h: 36, col: [25, 12], sh: 12,
        d(g) {
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(6, 14, 48, 20);
          box(g, 3, 12, 11, 13, '#92400e', '#451a03');
          box(g, 44, 12, 11, 13, '#92400e', '#451a03');
          box(g, 16, 6, 26, 22, '#f5efe6', '#8c7a62');
          box(g, 20, 10, 18, 12, '#e7dccb', '#a8967c');
          // Tách cà phê / đĩa bánh
          box(g, 23, 13, 5, 5, '#ffffff', '#64748b');
          g.fillStyle = '#451a03'; g.fillRect(24, 14, 3, 3);
          box(g, 31, 14, 5, 4, '#f59e0b', '#92400e');
        }
      };
    }

    // Bàn làm việc văn phòng (máy tính + giấy tờ + ghế xoay)
    if (!KIND.dec_office_desk) {
      KIND.dec_office_desk = {
        w: 62, h: 42, col: [27, 13], sh: 14,
        d(g) {
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(5, 14, 54, 24);
          // Bàn làm việc
          box(g, 4, 8, 54, 20, '#cbd5e1', '#475569');
          box(g, 6, 10, 50, 13, '#e2e8f0', '#64748b');
          // Màn hình máy tính + bàn phím + tập hồ sơ
          box(g, 20, 4, 20, 11, '#1e293b', '#0f172a');
          g.fillStyle = '#38bdf8'; g.fillRect(22, 6, 16, 7);
          box(g, 22, 17, 16, 4, '#475569', '#1e293b');
          box(g, 8, 13, 9, 7, '#ffffff', '#94a3b8');
          // Ghế xoay phía trước
          box(g, 23, 28, 16, 11, '#1e293b', '#0f172a');
          box(g, 25, 30, 12, 6, '#334155', '#0f172a');
        }
      };
    }

    // Sofa tiếp khách + bàn trà nhỏ
    if (!KIND.dec_sofa_lounge) {
      KIND.dec_sofa_lounge = {
        w: 68, h: 42, col: [30, 13], sh: 14,
        d(g) {
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(5, 12, 60, 28);
          // Ghế sofa bọc vải xám-xanh thực tế
          box(g, 4, 4, 60, 10, '#334155', '#0f172a');
          box(g, 4, 14, 60, 11, '#475569', '#1e293b');
          box(g, 4, 8, 8, 17, '#334155', '#0f172a');
          box(g, 56, 8, 8, 17, '#334155', '#0f172a');
          // Bàn trà gỗ phía trước
          box(g, 18, 28, 32, 12, '#9a5b32', '#451a03');
          box(g, 28, 31, 12, 6, '#f8fafc', '#94a3b8');
        }
      };
    }

    // Kệ sách / Tủ trưng bày gỗ nhiều tầng
    if (!KIND.dec_bookshelf) {
      KIND.dec_bookshelf = {
        w: 48, h: 50, col: [21, 11], sh: 15,
        d(g) {
          box(g, 3, 4, 42, 42, '#78350f', '#451a03');
          [14, 25, 36].forEach((y) => {
            box(g, 5, y, 38, 3, '#b45309', '#451a03');
          });
          const colors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#475569', '#0d9488'];
          [6, 17, 28].forEach((ry, ri) => {
            for (let x = 7, i = 0; x < 39; x += 6, i++) {
              box(g, x, ry, 5, 8, colors[(i + ri * 2) % colors.length], '#1e293b');
            }
          });
        }
      };
    }

    // Tủ hồ sơ kim loại / Tủ thuốc y tế
    if (!KIND.dec_cabinet) {
      KIND.dec_cabinet = {
        w: 40, h: 48, col: [17, 11], sh: 14,
        d(g) {
          box(g, 4, 4, 32, 40, '#94a3b8', '#334155');
          [15, 26, 37].forEach((y) => {
            g.fillStyle = '#334155'; g.fillRect(5, y, 30, 1);
            box(g, 16, y - 6, 8, 3, '#f8fafc', '#475569');
          });
        }
      };
    }

    // Băng ghế chờ 3 chỗ (bệnh viện, hành chính, ngân hàng, rạp phim)
    if (!KIND.dec_wait_bench) {
      KIND.dec_wait_bench = {
        w: 66, h: 26, col: [29, 8], sh: 10,
        d(g) {
          box(g, 3, 4, 60, 8, '#1e40af', '#1e3a8a');
          box(g, 3, 12, 60, 9, '#2563eb', '#1e3a8a');
          [23, 43].forEach((x) => { g.fillStyle = '#1e3a8a'; g.fillRect(x, 4, 1, 17); });
          box(g, 8, 21, 5, 4, '#475569', '#0f172a');
          box(g, 53, 21, 5, 4, '#475569', '#0f172a');
        }
      };
    }

    // Kệ hàng siêu thị / tủ trưng bày hàng hóa
    if (!KIND.dec_shop_shelf) {
      KIND.dec_shop_shelf = {
        w: 58, h: 46, col: [26, 11], sh: 14,
        d(g) {
          box(g, 3, 4, 52, 38, '#e2e8f0', '#475569');
          [14, 26].forEach((y) => box(g, 5, y, 48, 3, '#94a3b8', '#475569'));
          const cols = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#eab308', '#14b8a6'];
          [6, 17, 29].forEach((ry, ri) => {
            for (let x = 7, i = 0; x < 48; x += 8, i++) {
              box(g, x, ry, 6, 8, cols[(i + ri) % cols.length], '#1e293b');
            }
          });
        }
      };
    }

    // Cây nước nóng lạnh + chậu cây cảnh cao
    if (!KIND.dec_cooler) {
      KIND.dec_cooler = {
        w: 24, h: 42, col: [10, 8], sh: 10,
        d(g) {
          box(g, 4, 18, 16, 22, '#f8fafc', '#64748b');
          box(g, 6, 4, 12, 14, '#7dd3fc', '#0284c7');
          g.fillStyle = '#ef4444'; g.fillRect(8, 22, 3, 3);
          g.fillStyle = '#3b82f6'; g.fillRect(13, 22, 3, 3);
        }
      };
    }

    if (!KIND.dec_plant_pot) {
      KIND.dec_plant_pot = {
        w: 26, h: 38, col: [10, 8], sh: 10,
        d(g) {
          box(g, 6, 24, 14, 12, '#b45309', '#78350f');
          g.fillStyle = '#15803d';
          g.fillRect(7, 10, 12, 14);
          g.fillStyle = '#22c55e';
          g.fillRect(4, 13, 18, 8);
          g.fillRect(9, 6, 8, 8);
          g.strokeStyle = '#14532d'; g.lineWidth = 1;
          g.strokeRect(6.5, 9.5, 13, 15);
        }
      };
    }
  }

  /* --- 2. CHỌN CHỦ ĐỀ NỘI THẤT THEO TỪNG LOẠI TÒA NHÀ --- */
  function pickTheme(mapId, mapName) {
    const s = (String(mapId || '') + ' ' + String(mapName || '')).toLowerCase();
    if (/cafe|restaur|am_thuc|quan|pho|cho|market|food/.test(s)) {
      return {
        wall: ['dec_shop_shelf', 'dec_plant_pot', 'dec_cooler'],
        floor: ['dec_cafe_set', 'dec_table_chairs', 'dec_cafe_set']
      };
    }
    if (/super|mini|mart|shop|luxury|pet|showroom/.test(s)) {
      return {
        wall: ['dec_shop_shelf', 'dec_cabinet', 'dec_plant_pot'],
        floor: ['dec_shop_shelf', 'dec_table_chairs', 'dec_wait_bench']
      };
    }
    if (/hosp|benh|clinic|vet|y_te/.test(s)) {
      return {
        wall: ['dec_cabinet', 'dec_cooler', 'dec_plant_pot'],
        floor: ['dec_wait_bench', 'dec_office_desk', 'dec_table_chairs']
      };
    }
    if (/hotel|khach|skyview|chung_cu|home|house|club|cinema|rap|gym|salon/.test(s)) {
      return {
        wall: ['dec_bookshelf', 'dec_plant_pot', 'dec_cooler'],
        floor: ['dec_sofa_lounge', 'dec_table_chairs', 'dec_wait_bench']
      };
    }
    if (/school|truong|lib|thu_vien|sach|hoc/.test(s)) {
      return {
        wall: ['dec_bookshelf', 'dec_bookshelf', 'dec_plant_pot'],
        floor: ['dec_table_chairs', 'dec_office_desk', 'dec_table_chairs']
      };
    }
    // Mặc định: Hành chính, Ngân hàng, Hân Corp, Đồn CSGT, Cứu hỏa, Gara, Tái chế...
    return {
      wall: ['dec_cabinet', 'dec_bookshelf', 'dec_cooler', 'dec_plant_pot'],
      floor: ['dec_office_desk', 'dec_table_chairs', 'dec_wait_bench']
    };
  }

  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  /* --- Khung chữ nhật (AABB) của một món đồ; (x, y) là điểm giữa cạnh đáy --- */
  function footprint(K, x, y, w, h) { // gộp khung hình vẽ và khung va chạm
    const hw = (w || (K && K.w) || TS) / 2; // nửa bề rộng hình vẽ
    const b = [x - hw, y - (h || (K && K.h) || TS), x + hw, y]; // [trái, trên, phải, dưới] của hình vẽ
    const cols = (K && K.cols) ? K.cols({ x, y, o: {}, w, h }) // đồ có nhiều khối va chạm
      : (K && K.col) ? [[x - K.col[0], y - K.col[1], x + K.col[0], y]] : []; // hoặc một khối, hoặc không có
    cols.forEach((c) => { // nới khung nếu va chạm rộng hơn hình vẽ
      b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); // mép trái, mép trên
      b[2] = Math.max(b[2], c[2]); b[3] = Math.max(b[3], c[3]); // mép phải, mép dưới
    }); // hết các khối
    return b; // trả khung cuối cùng
  }

  /* --- 3. TỰ ĐỘNG RẢI ĐỒ VÀO KHOẢNG TRỐNG AN TOÀN (KHÔNG ĐÈ CỬA / NPC / ĐỒ CŨ) --- */
  function enrichIndoorMap(m) {
    if (!m || !m.id || m.id === 'city' || m._autoFurnished) return;
    if (!Array.isArray(m.objs) || !Array.isArray(m.sol)) return;
    // Các tòa mới ở 17b & 19 đã tự bố trí dày đặc rồi -> bỏ qua để giữ đúng layout chuẩn
    if (['post_office', 'culture_center', 'realestate_court', 'cathedral', 'pagoda', 'civil_cemetery', 'martyrs_cemetery', 'hantech_factory'].includes(m.id)) {
      m._autoFurnished = true;
      return;
    }

    registerDecorKinds();
    m._autoFurnished = true;

    const md = (typeof MAPS !== 'undefined' && MAPS[m.id]) ? MAPS[m.id] : {};
    const mw = m.w || md.w || 22;
    const mh = m.h || md.h || 16;
    if (mw < 10 || mh < 10) return;

    const theme = pickTheme(m.id, m.n || md.n || '');
    const seed = hashSeed(m.id);
    const sp = Array.isArray(md.sp) ? md.sp : [mw / 2, mh - 2.5];
    const doors = Array.isArray(md.door) ? md.door : (Array.isArray(m.doors) ? m.doors : []);
    const npcs = Array.isArray(m.ns) ? m.ns : [];

    // Kiểm tra 1 ô (tx, ty) với kích thước va chạm (rx, ry px) có hoàn toàn trống và không chắn lối đi không
    function canPlace(tx, ty, rx, ry, K) { // K = loại đồ sắp đặt, để biết kích thước thật
      const px = tx * TS, py = ty * TS;
      const pad = 16;
      const x1 = px - rx - pad, y1 = py - ry - pad, x2 = px + rx + pad, y2 = py + 12;

      // 1. Giữ khoảng thoáng quanh spawn & lối đi thẳng vào tâm phòng
      if (Math.hypot(tx - sp[0], ty - sp[1]) < 3.0) return false;
      if (Math.abs(tx - sp[0]) < 1.7 && ty > 5.0) return false;

      // 2. Tránh toàn bộ cửa ra vào
      for (const d of doors) {
        const dx = d[0] + (d[2] || 2) / 2, dy = d[1] + (d[3] || 2) / 2;
        if (Math.hypot(tx - dx, ty - dy) < 3.2) return false;
      }

      // 3. Tránh NPC
      for (const n of npcs) {
        if (Math.hypot(px - n.x, py - n.y) < 54) return false;
      }

      // 4. Tránh vật thể đã có (kể cả vật không có col)
      const a = footprint(K, px, py); // khung chữ nhật của món sắp đặt
      const gap = 12; // khoảng đệm tối thiểu giữa hai món (px)
      for (const o of m.objs) { // so với từng món đã có
        const b = footprint(KIND[o.k], o.x, o.y, o.w, o.h); // khung của món cũ, ưu tiên o.w / o.h
        if (a[0] < b[2] + gap && a[2] > b[0] - gap && // chồng nhau theo chiều ngang
            a[1] < b[3] + gap && a[3] > b[1] - gap) return false; // và theo chiều dọc thì không đặt
      }

      // 5. Tránh mọi hộp va chạm hiện có
      for (const s of m.sol) {
        if (!(x2 < s[0] || x1 > s[2] || y2 < s[1] || y1 > s[3])) return false;
      }

      return true;
    }

    function place(kindName, tx, ty) {
      const K = (typeof KIND !== 'undefined') ? KIND[kindName] : null;
      if (!K) return false;
      const rx = (K.col && K.col[0]) || 20;
      const ry = (K.col && K.col[1]) || 12;
      if (!canPlace(tx, ty, rx, ry, K)) return false; // truyền K để tính khung thật
      const ob = { k: kindName, x: rnd(tx * TS), y: rnd(ty * TS), o: {}, w: K.w, h: K.h };
      m.objs.push(ob);
      m.sol.push([ob.x - rx, ob.y - ry, ob.x + rx, ob.y]);
      return true;
    }

    let added = 0;
    const maxAdd = Math.min(22, Math.max(8, Math.floor((mw * mh) / 28)));

    // Bước A: Đặt tủ / kệ / cây dọc tường trên (ty = 4.6) và 2 mép tường trái-phải
    for (let tx = 2.6, i = 0; tx <= mw - 2.6 && added < maxAdd; tx += 3.2, i++) {
      const k = theme.wall[(seed + i) % theme.wall.length];
      if (place(k, tx, 4.6)) added++;
    }
    for (let ty = 7.4, i = 0; ty <= mh - 3.0 && added < maxAdd; ty += 3.0, i++) {
      if (place(theme.wall[(seed + i + 1) % theme.wall.length], 2.4, ty)) added++;
      if (added < maxAdd && place(theme.wall[(seed + i + 2) % theme.wall.length], mw - 2.4, ty)) added++;
    }

    // Bước B: Rải cụm bàn ghế / sofa / ghế chờ vào các khoảng trống giữa sàn theo lưới gọn gàng
    for (let ty = 7.6, r = 0; ty <= mh - 3.2 && added < maxAdd; ty += 3.1, r++) {
      for (let tx = 5.4, c = 0; tx <= mw - 5.4 && added < maxAdd; tx += 3.8, c++) {
        const k = theme.floor[(seed + r + c) % theme.floor.length];
        if (place(k, tx, ty)) added++;
      }
    }

    // Bước C: Đặt chậu cây 4 góc phòng nếu còn trống
    [[1.8, 4.6], [mw - 1.8, 4.6], [1.8, mh - 2.4], [mw - 1.8, mh - 2.4]].forEach(([tx, ty]) => {
      place('dec_plant_pot', tx, ty);
    });
  }

  registerDecorKinds();

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      const r = _ld.call(this, id, ...a);
      enrichIndoorMap(this.m);
      return r;
    };
    if (ENGINE.m) enrichIndoorMap(ENGINE.m);
  }

  window.HAN_RICH_INTERIOR = { enrich: enrichIndoorMap };
})();
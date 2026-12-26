'use strict';
/* ===== MODULE 17: NHÀ HÀNG & PHỐ ẨM THỰC ĐÊM (MỤC 24 · GIÁ MỤC 10.8 · ĐỘ NO HAN_VITAL · NGỒI ĂN CÙNG BẠN BÈ) ===== */
(() => {
  if (window.HAN_DINING) return;

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';

  /* --- 1. KHUNG GIỜ PHỐ ĐÊM (17:00 → 02:00 THEO 08_dong_ho_va_cai_dat.js) & CA NHÀ HÀNG --- */
  function getGameHour() {
    if (window.HAN_CLOCK && typeof window.HAN_CLOCK.hour === 'function') {
      const h = window.HAN_CLOCK.hour();
      if (Number.isFinite(h)) return ((h % 24) + 24) % 24;
    }
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  }

  function getGameHHMM() {
    if (window.HAN_CLOCK && typeof window.HAN_CLOCK.hhmm === 'function') return window.HAN_CLOCK.hhmm();
    const h = getGameHour();
    const hh = Math.floor(h) % 24;
    const mm = Math.floor((h - Math.floor(h)) * 60);
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  // Phố Ẩm thực đêm mở đúng từ 17:00 đến 02:00 sáng hôm sau
  function isNightMarketOpen(h = getGameHour()) {
    return h >= 17 || h < 2;
  }

  // Nhà hàng sôi động nhất vào ca Trưa (10:30–14:30) và ca Tối (17:00–22:30), các giờ khác vẫn phục vụ khách ghé ăn
  function getRestaurantShiftInfo(h = getGameHour()) {
    if (h >= 10.5 && h < 14.5) return { code: 'lunch', label: '☀️ Ca Trưa cao điểm (10:30–14:30)', busy: true };
    if (h >= 17 && h < 22.5) return { code: 'dinner', label: '🏮 Ca Tối cao điểm (17:00–22:30)', busy: true };
    if (h >= 6 && h < 10.5) return { code: 'morning', label: '🌅 Điểm tâm & chuẩn bị bếp', busy: false };
    if (h >= 14.5 && h < 17) return { code: 'prep', label: '🍲 Bếp chuẩn bị ca Tối (vẫn phục vụ món chính)', busy: false };
    return { code: 'late', label: '🌙 Khuya — Bếp trực đêm nhẹ nhàng', busy: false };
  }

  function minutesUntilNightOpen(h = getGameHour()) {
    if (isNightMarketOpen(h)) return 0;
    return Math.max(1, Math.round((17 - h) * 60));
  }

  /* --- 2. ĐĂNG KÝ ITEM ĐỒ ĂN MỚI + NỘI THẤT NHÀ HÀNG (BÀN NHÓM, BẾP, QUẦY THU NGÂN POS, BẢNG MENU, WC) --- */
  function registerCatalogAndKinds() {
    if (typeof SH !== 'undefined') {
      if (!SH.hotpot) {
        SH.hotpot = (g) => {
          OL(g, 2, 7, 10, 5, '#b91c1c');
          R(g, 3, 6, 8, 2, '#f97316');
          R(g, 4, 6, 2, 1, '#fde047');
          R(g, 8, 6, 2, 1, '#dcfce7');
          R(g, 1, 8, 1, 2, OUT);
          R(g, 12, 8, 1, 2, OUT);
          R(g, 5, 2, 1, 3, 'rgba(255,255,255,.7)');
          R(g, 8, 1, 1, 4, 'rgba(255,255,255,.65)');
        };
      }
      if (!SH.ricepl) {
        SH.ricepl = (g) => {
          OL(g, 1, 8, 12, 4, '#f8fafc');
          disc(g, 5, 7, 2, '#fffbeb');
          R(g, 8, 6, 3, 3, '#b45309');
          R(g, 3, 9, 3, 1, '#22c55e');
        };
      }
      if (!SH.skewer) {
        SH.skewer = (g) => {
          for (let i = 0; i < 3; i++) {
            const x = 3 + i * 3;
            R(g, x + 1, 2, 1, 10, '#8c5a3c');
            OL(g, x, 3, 3, 3, '#c2410c');
            OL(g, x, 7, 3, 3, '#eab308');
          }
        };
      }
    }

    if (typeof ITEMS_CATALOG !== 'undefined' && typeof I === 'function') {
      Object.assign(ITEMS_CATALOG, {
        pho_bo:     I('Phở bò gia truyền',     'food', 'bowl',   ['#b91c1c'], 'Phở bò nước trong, thơm nức quế hồi! 🍜'),
        com_phan:   I('Cơm phần sườn nướng',   'food', 'ricepl', [],          'Cơm tấm sườn nướng nóng hổi chắc bụng! 🍛'),
        lau_nuong:  I('Set Lẩu nướng sum vầy', 'food', 'hotpot', [],          'Lẩu nướng xèo xèo ăn cùng bạn bè hết sẩy! 🍲'),
        combo_doi:  I('Combo Tiệc Đôi & Bạn bè','food','hotpot', [],          'Bàn tiệc đôi đầy ắp món ngon ấm cúng! 🥂'),
        xien_nuong: I('Xiên nướng Phố Đêm',    'food', 'skewer', [],          'Xiên thịt nướng than hoa thơm phức! 🍢'),
        banh_trang: I('Bánh tráng nướng Đà Lạt','food','croi',   [],          'Bánh tráng nướng giòn rụm sốt phô mai! 🥙'),
        che_khuc:   I('Chè khúc bạch nhãn lồng','drink','glass', ['#fde68a', '#f8fafc', '#fb7185'], 'Chè mát lạnh ngọt thanh giải nhiệt đêm! 🍨'),
        tra_chanh:  I('Trà chanh giã tay Phố Đêm','drink','glass',['#bef264', '#fef08a', '#22c55e'], 'Trà chanh thơm mát, tán gẫu cực vui! 🍋')
      });
    }

    if (typeof SL !== 'undefined') {
      SL.rest_table_duo = [[-12, -20], [12, -20]];
      SL.rest_table_group = [[-24, -22], [0, -22], [24, -22]];
    }

    if (typeof KIND !== 'undefined') {
      Object.assign(KIND, {
        // Quầy Thu ngân & POS sảnh Nhà hàng
        rest_cashier: {
          w: 84, h: 56, col: [38, 18], sh: 34,
          act: 'open_rest_menu', lab: 'Quầy Thu ngân · Đặt món Nhà hàng (~25 Xu)',
          lt: [0, -28, 72, 0.55],
          d(g) {
            OL(g, 2, 20, 80, 34, '#6b271f');
            OL(g, 0, 15, 84, 7, '#d9a066');
            R(g, 2, 16, 80, 2, '#f3cfa4');
            R(g, 8, 28, 68, 2, '#f5d86a');
            for (let x = 10; x < 74; x += 16) OL(g, x, 33, 12, 16, '#521c16');
            // Máy POS + khay hóa đơn + chuông gọi phục vụ
            OL(g, 12, 3, 20, 13, '#1e293b');
            R(g, 14, 5, 16, 8, '#38bdf8');
            R(g, 16, 7, 8, 2, '#e0f2fe');
            OL(g, 38, 7, 14, 9, '#334155');
            R(g, 41, 4, 8, 4, '#f8fafc');
            disc(g, 64, 11, 4, OUT);
            disc(g, 64, 11, 3, '#f5d86a');
            R(g, 63, 7, 2, 2, '#fef08a');
          }
        },
        // Bảng thực đơn gỗ treo/đứng ở sảnh
        rest_menu_board: {
          w: 52, h: 64, col: [20, 8], sh: 16,
          act: 'open_rest_menu', lab: 'Xem Thực đơn Nhà hàng (Phở · Cơm · Lẩu nướng)',
          d(g) {
            OL(g, 8, 50, 5, 12, '#4a2c1c');
            OL(g, 39, 50, 5, 12, '#4a2c1c');
            OL(g, 3, 4, 46, 48, '#5c3520');
            R(g, 6, 7, 40, 42, '#1f242d');
            R(g, 6, 7, 40, 10, '#991b1b');
            g.font = "bold 6.5px 'Segoe UI',Roboto,Arial,sans-serif";
            g.textAlign = 'center';
            g.fillStyle = '#fde047';
            g.fillText('MENU 25 XU', 26, 14);
            [['#f97316', 22], ['#eab308', 30], ['#ef4444', 38]].forEach(([c, y]) => {
              disc(g, 12, y, 2, c);
              R(g, 17, y - 1, 18, 2, '#f4efe6');
              R(g, 38, y - 1, 5, 2, '#fde047');
            });
          }
        },
        // Bếp nấu nhà hàng (bếp lửa đôi + nồi nước dùng phở lớn + chảo gang)
        rest_kitchen_stove: {
          w: 92, h: 54, col: [42, 16], sh: 34,
          act: 'rest_kitchen_peek', lab: 'Xem Bếp Nhà hàng đang đỏ lửa',
          lt: [0, -24, 68, 0.5],
          d(g) {
            OL(g, 2, 18, 88, 34, '#64748b');
            R(g, 3, 19, 86, 4, '#cbd5e1');
            R(g, 6, 28, 80, 2, '#334155');
            [14, 42, 68].forEach((x) => {
              OL(g, x, 33, 14, 14, '#475569');
              disc(g, x + 4, 25, 2, '#ef4444');
            });
            // Nồi hầm xương phở inox lớn bốc khói
            OL(g, 10, 4, 24, 16, '#94a3b8');
            R(g, 12, 2, 20, 3, '#e2e8f0');
            R(g, 16, 0, 2, 3, 'rgba(255,255,255,.7)');
            R(g, 23, 0, 2, 2, 'rgba(255,255,255,.55)');
            // Chảo áp chảo lửa hồng + vỉ nướng
            OL(g, 42, 10, 18, 8, '#1e293b');
            R(g, 45, 17, 12, 2, '#f97316');
            R(g, 46, 12, 10, 3, '#dc2626');
            OL(g, 66, 9, 18, 9, '#334155');
            for (let x = 68; x < 82; x += 3) R(g, x, 10, 1, 7, '#f59e0b');
          }
        },
        // Tủ mát bảo quản nguyên liệu nhà hàng
        rest_fridge: {
          w: 44, h: 66, col: [18, 10], sh: 18,
          act: 'rest_kitchen_peek', lab: 'Tủ lạnh bảo quản nguyên liệu tươi',
          d(g) {
            OL(g, 3, 4, 38, 60, '#cbd5e1');
            R(g, 5, 6, 34, 3, '#f8fafc');
            OL(g, 7, 12, 13, 44, '#38bdf8');
            OL(g, 24, 12, 13, 44, '#38bdf8');
            R(g, 8, 13, 11, 42, '#bae6fd');
            R(g, 25, 13, 11, 42, '#bae6fd');
            [24, 36, 46].forEach((y) => {
              R(g, 8, y, 11, 2, '#64748b');
              R(g, 25, y, 11, 2, '#64748b');
            });
            R(g, 10, 18, 6, 5, '#ef4444');
            R(g, 27, 18, 6, 5, '#22c55e');
            R(g, 10, 29, 7, 5, '#f59e0b');
            R(g, 27, 29, 7, 5, '#3b82f6');
          }
        },
        // Bàn đôi ấm cúng (có nến/hoa nhỏ, cho phép hẹn bạn bè / người thương ngồi đối diện)
        rest_table_duo: {
          w: 54, h: 40, col: [22, 10], sh: 22,
          lt: [0, -24, 54, 0.48],
          d(g) {
            OL(g, 4, 9, 46, 20, '#9a3412');
            R(g, 6, 10, 42, 16, '#fff1e6');
            R(g, 6, 25, 42, 3, '#fed7aa');
            OL(g, 22, 29, 10, 9, '#5c3520');
            // Nến bàn hẹn hò & lọ hoa hồng nhỏ
            OL(g, 24, 4, 6, 8, '#fef3c7');
            R(g, 26, 1, 2, 3, '#f97316');
            disc(g, 18, 12, 2, '#f43f5e');
          }
        },
        // Bàn tiệc nhóm 4 chỗ có bếp lẩu nướng âm bàn ở giữa
        rest_table_group: {
          w: 88, h: 46, col: [40, 12], sh: 34,
          lt: [0, -24, 72, 0.52],
          d(g) {
            OL(g, 3, 11, 82, 22, '#7c2d12');
            R(g, 5, 12, 78, 3, '#c2410c');
            R(g, 5, 30, 78, 2, '#431407');
            OL(g, 10, 33, 8, 11, '#4a2c1c');
            OL(g, 70, 33, 8, 11, '#4a2c1c');
            // Bếp lẩu nướng tròn âm giữa bàn
            disc(g, 44, 21, 9, OUT);
            disc(g, 44, 21, 8, '#334155');
            disc(g, 44, 21, 6, '#dc2626');
            R(g, 41, 19, 3, 2, '#fde047');
            R(g, 45, 21, 3, 2, '#86efac');
            // 4 bộ chén đũa
            [[16, 16], [70, 16], [16, 25], [70, 25]].forEach(([x, y]) => {
              disc(g, x, y, 3, '#f8fafc');
              R(g, x + 4, y - 2, 1, 5, '#d9a066');
            });
          }
        },
        // Bồn rửa tay & WC góc kín đáo của Nhà hàng (đúng Mục 24)
        rest_wc_wash: {
          w: 48, h: 44, col: [20, 10], sh: 16,
          act: 'rest_use_wc', lab: 'Rửa tay & Chỉnh trang tại Khu WC Nhà hàng',
          d(g) {
            OL(g, 4, 18, 40, 24, '#e2e8f0');
            OL(g, 8, 4, 32, 14, '#38bdf8');
            R(g, 10, 6, 28, 10, '#bae6fd');
            R(g, 12, 7, 5, 8, '#f0f9ff');
            OL(g, 14, 20, 20, 9, '#f8fafc');
            R(g, 23, 16, 2, 5, '#64748b');
            R(g, 37, 19, 4, 6, '#f472b6'); // bình xà phòng rửa tay
          }
        },
        // Gian hàng Phố Ẩm thực đêm có bạt sọc, bảng đèn & nồi xiên/bánh tráng (mở 17:00 → 02:00)
        night_stall: {
          w: 72, h: 66, col: [30, 10], sh: 28,
          act: 'open_night_stall', lab: 'Gian hàng Phố Đêm (10–15 Xu · Mở 17:00–02:00)',
          lt: [0, -38, 68, 0.58],
          d(g, o) {
            const cMain = (o && o.o && o.o.c) || '#dc2626';
            for (let x = 2; x < 70; x += 8) {
              R(g, x, 6, Math.min(8, 70 - x), 11, ((x / 8) | 0) % 2 ? '#fffbeb' : cMain);
            }
            R(g, 2, 17, 68, 2, OUT);
            OL(g, 6, 19, 3, 23, '#5c3520');
            OL(g, 63, 19, 3, 23, '#5c3520');
            // Đèn tròn treo dưới bạt + biển nhỏ
            disc(g, 22, 22, 3, '#fde047');
            disc(g, 50, 22, 3, '#fde047');
            OL(g, 16, 1, 40, 8, '#1e1b4b');
            g.font = "bold 6px 'Segoe UI',Roboto,Arial,sans-serif";
            g.textAlign = 'center';
            g.fillStyle = '#fde047';
            g.fillText((o && o.o && o.o.t) || 'PHỐ ĐÊM', 36, 7);
            // Quầy gỗ + khay đồ nướng / chè
            OL(g, 4, 40, 64, 22, '#9a5b32');
            R(g, 6, 41, 60, 3, '#d99b66');
            OL(g, 10, 31, 18, 10, '#475569');
            for (let i = 0; i < 4; i++) R(g, 13 + i * 3, 28, 2, 5, '#ea580c');
            OL(g, 34, 33, 14, 8, '#fef3c7');
            R(g, 36, 35, 10, 3, '#f59e0b');
            OL(g, 51, 31, 11, 10, '#bae6fd');
            R(g, 53, 34, 7, 5, '#fb7185');
          }
        }
      });

      // Chuyển quầy ra món & xe đẩy phố đêm sẵn có sang mở đúng thực đơn Module 17
      if (KIND.food_counter) {
        KIND.food_counter.act = 'open_rest_menu';
        KIND.food_counter.lab = 'Quầy Ra Món · Đặt bữa Nhà hàng (~25 Xu)';
      }
      if (KIND.food_cart) {
        KIND.food_cart.act = 'open_night_stall';
        KIND.food_cart.lab = 'Gian hàng Phố Đêm (10–15 Xu · Mở 17:00–02:00)';
      }
    }
  }

  /* --- 3. DANH MỤC THỰC ĐƠN CHUẨN MỤC 10.8 (NHÀ HÀNG ~25 XU · PHỐ ĐÊM 10–15 XU · ĐỘ NO +45 → +70) --- */
  const RESTAURANT_MENU = [
    {
      id: 'pho_bo',
      itemId: 'pho_bo',
      ico: '🍜',
      name: 'Phở Bò Tái Nạm Gia Truyền',
      desc: 'Nước hầm xương 12 giờ thơm thảo quả, bánh phở mềm nóng hổi.',
      price: 25,
      hunger: 55,
      stamina: 12,
      sleep: 0,
      cat: 'restaurant'
    },
    {
      id: 'com_phan',
      itemId: 'com_phan',
      ico: '🍛',
      name: 'Cơm Phần Sườn Nướng Mật Ong',
      desc: 'Cơm trắng dẻo, sườn nướng than vàng ươm kèm canh rau ngọt mát.',
      price: 24,
      hunger: 58,
      stamina: 10,
      sleep: 0,
      cat: 'restaurant'
    },
    {
      id: 'lau_nuong',
      itemId: 'lau_nuong',
      ico: '🍲',
      name: 'Set Lẩu Nướng Uyên Ương',
      desc: 'Nồi lẩu hai ngăn cay thanh & thịt bò ba chỉ nướng xèo xèo tại bàn.',
      price: 26,
      hunger: 65,
      stamina: 15,
      sleep: 0,
      cat: 'restaurant'
    },
    {
      id: 'combo_doi',
      itemId: 'combo_doi',
      ico: '🥂',
      name: 'Mâm Lẩu Nướng Sum Vầy Bạn Bè',
      desc: 'Phần đại tiệc cho bàn đôi / bàn nhóm — nạp căng tràn Độ no!',
      price: 28,
      hunger: 70,
      stamina: 18,
      sleep: 4,
      cat: 'restaurant',
      shareBonus: true
    }
  ];

  const NIGHT_STREET_MENU = [
    {
      id: 'xien_nuong',
      itemId: 'xien_nuong',
      ico: '🍢',
      name: 'Xiên Thịt & Hải Sản Nướng Phố Đêm',
      desc: 'Gian hàng Cô Tư — nướng than hoa phết sốt mật ong cay nhẹ.',
      price: 15,
      hunger: 52,
      stamina: 10,
      sleep: 0,
      cat: 'night',
      stall: 'Gian Xiên Nướng Cô Tư'
    },
    {
      id: 'banh_trang',
      itemId: 'banh_trang',
      ico: '🥙',
      name: 'Bánh Tráng Nướng Trứng Phô Mai',
      desc: 'Gian hàng Chú Bảy — giòn rụm nóng hổi vừa thổi vừa ăn dưới đèn lồng.',
      price: 12,
      hunger: 48,
      stamina: 9,
      sleep: 0,
      cat: 'night',
      stall: 'Gian Bánh Tráng Chú Bảy'
    },
    {
      id: 'my_xao_dem',
      itemId: 'cup_noodle',
      ico: '🍝',
      name: 'Mì Xào Giòn Bò Lúc Lắc Đêm Khuya',
      desc: 'Chảo lửa lớn xào nhanh tay cho người đi làm ca tối về muộn.',
      price: 15,
      hunger: 55,
      stamina: 11,
      sleep: 0,
      cat: 'night',
      stall: 'Gian Xiên Nướng Cô Tư'
    },
    {
      id: 'combo_an_vat',
      itemId: 'che_khuc',
      ico: '🍨',
      name: 'Chè Khúc Bạch & Cá Viên Chiên',
      desc: 'Combo ăn vặt + chè mát lạnh ngồi bàn nhựa tán gẫu cùng hội bạn.',
      price: 10,
      hunger: 45,
      stamina: 12,
      sleep: 5,
      cat: 'night',
      stall: 'Gian Bánh Tráng Chú Bảy'
    }
  ];

  const ALL_DISHES = {};
  RESTAURANT_MENU.concat(NIGHT_STREET_MENU).forEach((d) => { ALL_DISHES[d.id] = d; });

  /* --- 4. XÂY DỰNG KHÔNG GIAN BÊN TRONG TÒA restaurant_night (30×22) & 2 GIAN HÀNG PHỐ ĐÊM --- */
  // Danh sách Bàn ăn có gắn nhãn để chọn ngồi ăn cùng bạn bè gần đó
  const INDOOR_TABLES = [
    { id: 'tb_duo_1',   label: '💑 Bàn Đôi Hẹn Hò #1 (Góc đèn lồng)',   kind: 'rest_table_duo',   tx: 4.5,  ty: 10.6, seats: [[3.2, 11.2, 3], [5.8, 11.2, 2]] },
    { id: 'tb_duo_2',   label: '💑 Bàn Đôi Hẹn Hò #2 (Cạnh cửa sổ)',    kind: 'rest_table_duo',   tx: 4.5,  ty: 15.2, seats: [[3.2, 15.8, 3], [5.8, 15.8, 2]] },
    { id: 'tb_grp_1',   label: '🍲 Bàn Nhóm Lẩu Nướng #3 (Giữa sảnh)',  kind: 'rest_table_group', tx: 11.2, ty: 10.8, seats: [[9.5, 11.5, 3], [12.9, 11.5, 2], [9.5, 9.7, 0], [12.9, 9.7, 0]] },
    { id: 'tb_grp_2',   label: '🍲 Bàn Nhóm Bạn Bè #4 (Sảnh chính)',    kind: 'rest_table_group', tx: 11.2, ty: 15.4, seats: [[9.5, 16.1, 3], [12.9, 16.1, 2], [9.5, 14.3, 0], [12.9, 14.3, 0]] },
    { id: 'tb_patio_1', label: '🏮 Bàn Phố Đêm #5 (Hiên đèn lồng Bắc)', kind: 'table',            tx: 21.2, ty: 11.6, seats: [[19.9, 12.2, 3], [22.5, 12.2, 2]] },
    { id: 'tb_patio_2', label: '🏮 Bàn Phố Đêm #6 (Hiên đèn lồng Nam)', kind: 'table',            tx: 25.4, ty: 15.4, seats: [[24.1, 16.0, 3], [26.7, 16.0, 2]] }
  ];

  const CITY_NIGHT_TABLES = [
    { id: 'ct_night_1', label: '🏮 Bàn Ngoài Trời Phố Đêm (Tây cửa quán)', tx: 29.4, ty: 92.6, seats: [[28.4, 92.6, 3], [30.4, 92.6, 2]] },
    { id: 'ct_night_2', label: '🏮 Bàn Ngoài Trời Phố Đêm (Đông cửa quán)', tx: 35.4, ty: 92.6, seats: [[34.4, 92.6, 3], [36.4, 92.6, 2]] }
  ];

  function buildRestaurantInterior() {
    if (typeof MAPS === 'undefined') return;
    MAPS.restaurant_night = {
      n: 'Nhà hàng & Phố Ẩm thực đêm',
      w: 30,
      h: 22,
      sp: [14, 19.4],
      rk: null,
      base: 'h',
      fill: [
        // Sảnh nhà hàng sàn gỗ ấm + thảm đỏ lối vào
        ['w', 1, 3, 17, 17],
        ['fc', 1, 3, 11, 4],     // Nền gạch khu Bếp sạch sẽ phía Bắc trái
        ['fm', 15, 3, 3, 4],     // Khu WC & Bồn rửa tay gọn gàng góc Bắc giữa
        ['c', 12, 8, 4, 12],     // Thảm đỏ đón khách từ cửa chính vào quầy
        ['u', 12, 20, 4, 2],     // Thảm chùi chân cửa chính
        ['o', 18, 3, 11, 17]     // Sân hiên đá lát khu Gian hàng Phố Ẩm thực đêm bên phải
      ],
      obj: [
        // 1. Khu Bếp mở (Bếp lửa đôi + Tủ lạnh nguyên liệu + Quầy ra món)
        ['rest_kitchen_stove', 4.4, 4.7],
        ['rest_fridge', 8.8, 4.9],
        ['food_counter', 5.8, 7.0],
        ['stool', 3.8, 8.3], ['stool', 5.8, 8.3], ['stool', 7.8, 8.3],

        // 2. Quầy Thu ngân & POS + Bảng thực đơn sảnh + Khu WC rửa tay
        ['rest_cashier', 12.6, 6.8],
        ['rest_menu_board', 15.3, 7.2],
        ['rest_wc_wash', 16.5, 4.8],
        ['paint', 11.5, 2.2], ['clock', 14.0, 2.1],
        ['lantern', 10.6, 7.0], ['lantern', 16.8, 7.4],

        // 3. Sảnh Nhà hàng: 2 Bàn đôi hẹn hò + 2 Bàn nhóm lẩu nướng 4 ghế
        ['rest_table_duo', 4.5, 10.6],   ['chair', 3.2, 11.2], ['chair', 5.8, 11.2],
        ['rest_table_duo', 4.5, 15.2],   ['chair', 3.2, 15.8], ['chair', 5.8, 15.8],
        ['rest_table_group', 11.2, 10.8],['chair', 9.5, 11.5], ['chair', 12.9, 11.5], ['chair', 9.5, 9.7],  ['chair', 12.9, 9.7],
        ['rest_table_group', 11.2, 15.4],['chair', 9.5, 16.1], ['chair', 12.9, 16.1], ['chair', 9.5, 14.3], ['chair', 12.9, 14.3],

        // 4. Khu Gian hàng Phố Ẩm thực đêm (2 gian hàng + dây đèn lồng + bàn ghế ăn đêm)
        ['night_stall', 21.0, 6.2, { c: '#dc2626', t: 'XIÊN NƯỚNG' }],
        ['night_stall', 26.2, 6.2, { c: '#d97706', t: 'BÁNH TRÁNG' }],
        ['lantern_string', 23.5, 8.8],
        ['lantern_string', 23.5, 18.2],
        ['table', 21.2, 11.6], ['chair', 19.9, 12.2], ['chair', 22.5, 12.2],
        ['table', 25.4, 15.4], ['chair', 24.1, 16.0], ['chair', 26.7, 16.0],

        // Cây cảnh & trang trí góc sảnh
        ['plant', 1.6, 8.6], ['plant', 1.6, 18.8], ['plant', 17.6, 18.8], ['plant', 28.4, 18.8]
      ],
      door: [[12, 20.4, 4, 1.6, 'city', 32.0, 92.8, 'Ra Phố Ẩm thực đêm']],
      npc: [] // 7 NPC Bản gọn được khởi tạo & điều khiển thuần client theo giờ game bên dưới
    };

    // Đồng bộ tọa độ cửa vào từ thành phố (`city`) sang thảm cửa mới (14, 18.9) của map 30×22
    if (MAPS.city && Array.isArray(MAPS.city.door)) {
      MAPS.city.door.forEach((d) => {
        if (d[4] === 'restaurant_night') {
          d[5] = MAPS.restaurant_night.sp[0];
          d[6] = MAPS.restaurant_night.sp[1] - 0.5;
        }
      });
    }

    // Đặt thêm 2 gian hàng phố đêm có biển tên ngoài Phố Ẩm thực đêm trên map city (nếu chưa gắn)
    if (MAPS.city && Array.isArray(MAPS.city.obj) && !MAPS.city._m17StallsAdded) {
      MAPS.city._m17StallsAdded = 1;
      MAPS.city.obj.push(
        ['night_stall', 20.4, 92.3, { c: '#dc2626', t: 'XIÊN NƯỚNG' }],
        ['night_stall', 41.2, 92.3, { c: '#d97706', t: 'BÁNH TRÁNG' }]
      );
    }

    // Gieo sẵn vài món ấm cúng trên bàn nhà hàng
    if (typeof SEED !== 'undefined') {
      SEED.restaurant_night = {
        rest_table_duo: [['teapot', 'pho_bo'], ['candle']],
        rest_table_group: [['lau_nuong', 'peach_tea'], ['com_phan', 'teapot']]
      };
      if (typeof ITM !== 'undefined' && ITM.sd) delete ITM.sd.restaurant_night;
    }

    // Đăng ký điểm dịch chuyển Nhà hàng & Phố Ẩm thực đêm lên Bản đồ Thế giới [M]
    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      if (!WMAP._z.some((z) => z.id === 'restaurant_night')) {
        const MW = 380, MH = 240, tx = 32.0, ty = 91.0;
        const x = tx / GEO.W * MW, y = ty / GEO.H * MH;
        WMAP._z.push({
          id: 'restaurant_night',
          open: 1,
          to: ['city', 32.0, 92.8],
          l: 'Nhà hàng & Phố Ẩm thực đêm',
          s: '🍜 Ẩm thực đêm',
          gp: 'Bờ Tây Nam',
          tx, ty,
          col: '#ea580c',
          d: 'Nhà hàng Phở · Cơm · Lẩu nướng (~25 Xu) nạp mạnh Độ no & Phố Ẩm thực đêm đèn lồng (17:00–02:00).',
          x, y, hv: 0,
          rc: [x - 20, y - 16, 40, 32]
        });
      }
    }
  }

  /* --- 5. HỆ THỐNG 7 NPC BẢN GỌN CHẠY THUẦN CLIENT THEO GIỜ GAME (MỤC 24: 15 / 7) ---
     Đúng cơ cấu Bản gọn (7 người):
     1. Quản lý kiêm Thu ngân (1)
     2. Bếp trưởng (1)
     3. Phụ bếp (1)
     4. Phục vụ (2)
     5. Chủ gian hàng phố đêm (2) — hoạt động rộn ràng từ 17:00 đến 02:00 */
  const STAFF_ROSTER = [
    {
      id: 'mgr_cashier',
      n: 'Quản lý · Thu ngân Lan',
      role: 'Quản lý kiêm Thu ngân',
      hair: '#2b2030', shirt: '#7f1d1d', pants: '#1f2937',
      schedule(h) {
        const sh = getRestaurantShiftInfo(h);
        if (sh.busy) {
          return {
            x: 12.6, y: 5.5, dir: 0,
            say: [
              'Chào quý khách! Đang là ' + getGameHHMM() + ' (' + sh.label + '). Bấm [E] tại quầy Thu ngân để đặt Phở, Cơm phần, Lẩu nướng (~25 Xu) nhé! 🍜',
              'Đi cùng bạn bè nhớ chọn ghế ngay tại bàn đôi hoặc bàn nhóm lẩu nướng để ngồi ăn chung cực vui!'
            ]
          };
        }
        return {
          x: 13.4, y: 5.6, dir: 0,
          say: [
            'Mình là Lan — Quản lý kiêm Thu ngân Nhà hàng. Giờ là ' + getGameHHMM() + ', bếp vẫn phục vụ đủ món chính nạp mạnh Độ no (+55 đến +70)!',
            isNightMarketOpen(h)
              ? 'Phố Ẩm thực đêm bên hiên phải và ngoài phố đang sáng đèn tới 02:00 sáng đó!'
              : 'Gian hàng Phố Ẩm thực đêm sẽ lên đèn bán đồ ăn vặt 10–15 Xu từ 17:00 đến 02:00 nhé!'
          ]
        };
      }
    },
    {
      id: 'head_chef',
      n: 'Bếp trưởng Tùng',
      role: 'Bếp trưởng Nhà hàng',
      hair: '#2b2030', shirt: '#f8fafc', pants: '#334155',
      schedule(h) {
        const sh = getRestaurantShiftInfo(h);
        if (sh.busy) {
          return {
            x: 4.4, y: 5.5, dir: 0,
            rt: [[3.8, 5.5], [5.8, 5.7], [4.4, 5.5]], pp: 1, sp: 18,
            say: [
              'Nước dùng Phở bò hầm xương 12 tiếng đang sôi sùng sục! Gọi một tô 25 Xu là hồi ngay +55 Độ no! 🔥',
              'Ca cao điểm ' + getGameHHMM() + ' bếp đỏ lửa liên tục — Lẩu nướng sum vầy +70 Độ no luôn sẵn sàng!'
            ]
          };
        }
        return {
          x: 5.6, y: 5.7, dir: 0,
          say: [
            'Bây giờ là ' + getGameHHMM() + ', Bếp trưởng đang ninh nước lèo và ướp sườn mật ong cho mẻ mới.',
            'Đói bụng cứ bấm [E] vào quầy gọi món nhé, bếp làm nóng ngay trong tích tắc!'
          ]
        };
      }
    },
    {
      id: 'sous_chef',
      n: 'Phụ bếp Khôi',
      role: 'Phụ bếp Sơ chế',
      hair: '#6b4028', shirt: '#e2e8f0', pants: '#475569',
      schedule(h) {
        const sh = getRestaurantShiftInfo(h);
        if (sh.busy) {
          return {
            x: 8.2, y: 5.7, dir: 2,
            rt: [[8.5, 5.7], [6.6, 5.8], [8.5, 5.7]], pp: 1, sp: 20,
            say: [
              'Mình đang lấy thịt bò tươi từ tủ mát và xếp khay rau nấm cho bàn Lẩu nướng!',
              'Nguyên liệu nhập mới từ Chợ Phố mỗi sáng nên món nào cũng tươi ngọt!'
            ]
          };
        }
        return {
          x: 8.6, y: 5.8, dir: 0,
          say: [
            'Giờ vắng khách (' + getGameHHMM() + ') mình tranh thủ rửa rau, lau kệ bếp sạch bong.',
            'Cậu đi làm ca ở Hân Corp mệt và đói thì ghé ăn Cơm phần sườn nướng 24 Xu nha!'
          ]
        };
      }
    },
    {
      id: 'waiter_1',
      n: 'Phục vụ Hà',
      role: 'Phục vụ Sảnh bàn đôi',
      hair: '#6b4028', shirt: '#b91c1c', pants: '#1f2937',
      schedule(h) {
        const sh = getRestaurantShiftInfo(h);
        if (sh.busy) {
          return {
            x: 7.4, y: 11.4, dir: 0,
            rt: [[7.2, 8.8], [7.2, 12.8], [7.2, 16.0], [7.2, 11.4]], pp: 1, sp: 24,
            say: [
              'Mời quý khách chọn bàn! Bàn đôi bên trái có nến ấm cúng để rủ bạn thân hoặc người thương ngồi ăn tối~ ✨',
              'Đặt món xong hệ thống tự bưng lên bàn và mời bạn ngồi vào ghế trống ngay!'
            ]
          };
        }
        return {
          x: 7.4, y: 9.2, dir: 0,
          say: [
            'Sảnh Nhà hàng luôn lau dọn tinh tươm lúc ' + getGameHHMM() + '. Bấm [E] vào quầy hay bảng Menu để chọn món nhé!',
            'Ngồi ghế trong nhà hàng còn giúp hồi nhanh Thể lực ⚡ nữa đó!'
          ]
        };
      }
    },
    {
      id: 'waiter_2',
      n: 'Phục vụ Minh',
      role: 'Phục vụ Bàn nhóm & Sân hiên',
      hair: '#3b2a24', shirt: '#b91c1c', pants: '#1f2937',
      schedule(h) {
        const nightOn = isNightMarketOpen(h);
        if (nightOn || getRestaurantShiftInfo(h).busy) {
          return {
            x: 15.2, y: 13.0, dir: 0,
            rt: [[14.8, 9.6], [15.4, 14.8], [18.8, 13.2], [14.8, 9.6]], pp: 1, sp: 24,
            say: [
              'Bàn nhóm giữa sảnh có bếp lẩu nướng âm bàn — rủ hội bạn online lại ngồi chung 4 ghế là hết ý! 🍲',
              nightOn
                ? 'Khu Phố Đêm bên phải đã mở cửa rồi kìa (17:00–02:00), xiên nướng thơm lừng cả sảnh!'
                : 'Chiều 17:00 là hai gian hàng Phố Đêm bên hiên phải bắt đầu nổi lửa nướng xiên đó!'
            ]
          };
        }
        return {
          x: 15.0, y: 10.2, dir: 2,
          say: [
            'Chào bạn! Cần rửa tay trước bữa ăn thì ghé góc WC & bồn rửa phía Bắc sảnh nhé.',
            'Một bữa ăn 24–28 Xu nạp tới +55..+70 Độ no, đủ sức làm liền mấy ca ở Hân Corp!'
          ]
        };
      }
    },
    {
      id: 'stall_1',
      n: 'Cô Tư Xiên Nướng',
      role: 'Chủ gian hàng Phố Đêm #1',
      hair: '#3b2a24', shirt: '#ea580c', pants: '#292524',
      schedule(h) {
        if (isNightMarketOpen(h)) {
          return {
            x: 21.0, y: 7.5, dir: 0,
            rt: [[20.2, 7.5], [21.8, 7.5]], pp: 1, sp: 15,
            say: [
              'Xèo xèo! 🍢 Xiên nướng than hoa 15 Xu (+52 Độ no) và Mì xào đêm nóng hổi đây cháu ơi!',
              'Phố Ẩm thực đêm mở xuyên từ 17:00 chiều tới 02:00 sáng — bấm [E] vào quầy Cô Tư chọn món nha!'
            ]
          };
        }
        return {
          x: 20.6, y: 8.0, dir: 1,
          say: [
            'Bây giờ mới ' + getGameHHMM() + ', Cô Tư đang xiên thịt ướp sốt. Phố Ẩm thực đêm mở bán từ 17:00 đến 02:00 nhé!',
            'Ban ngày đói bụng cháu qua quầy Nhà hàng bên trái ăn Phở bò hoặc Cơm sườn trước nha!'
          ]
        };
      }
    },
    {
      id: 'stall_2',
      n: 'Chú Bảy Bánh Tráng',
      role: 'Chủ gian hàng Phố Đêm #2',
      hair: '#4b5563', shirt: '#d97706', pants: '#1e293b',
      schedule(h) {
        if (isNightMarketOpen(h)) {
          return {
            x: 26.2, y: 7.5, dir: 0,
            rt: [[25.4, 7.5], [27.0, 7.5]], pp: 1, sp: 15,
            say: [
              'Bánh tráng nướng Đà Lạt 12 Xu giòn rụm, Chè khúc bạch 10 Xu mát lạnh đây! 🥙🍨',
              'Đèn lồng Phố Đêm bật sáng rồi (' + getGameHHMM() + ') — gọi đồ ăn vặt rồi rủ bạn ngồi bàn hiên tán gẫu nào!'
            ]
          };
        }
        return {
          x: 26.2, y: 8.0, dir: 1,
          say: [
            'Gian Bánh tráng nướng & Chè đêm của Chú Bảy hẹn cháu đúng 17:00 chiều tới 02:00 khuya nha! (Hiện tại: ' + getGameHHMM() + ')',
            'Trong lúc chờ Phố Đêm lên đèn, sảnh Nhà hàng bên cạnh vẫn mở bán Phở, Cơm, Lẩu nướng đó!'
          ]
        };
      }
    }
  ];

  // 2 NPC đại diện đứng tại 2 gian hàng ngoài Phố Ẩm thực đêm trên map `city` vào khung 17:00–02:00
  const CITY_NIGHT_VENDORS = [
    {
      id: 'city_stall_1',
      n: 'Cô Tư · Gian Xiên Nướng',
      tx: 20.4, ty: 93.1,
      hair: '#3b2a24', shirt: '#ea580c', pants: '#292524',
      openSay: ['🍢 Xiên nướng Phố Đêm 15 Xu thơm phức đây! Bấm [E] vào xe/gian hàng để gọi món ăn khuya nhé!'],
      closedSay: ['Gian hàng Phố Đêm mở từ 17:00 đến 02:00 sáng nha! Giờ mời bạn vào trong Nhà hàng dùng bữa trước.']
    },
    {
      id: 'city_stall_2',
      n: 'Chú Bảy · Bánh Tráng & Chè',
      tx: 41.2, ty: 93.1,
      hair: '#4b5563', shirt: '#d97706', pants: '#1e293b',
      openSay: ['🥙 Bánh tráng nướng 12 Xu · Chè khúc bạch 10 Xu! Ngồi bàn ngoài trời dưới đèn lồng ăn cùng bạn bè cực chill!'],
      closedSay: ['Đúng 17:00 chiều Phố Ẩm thực đêm mới nổi lửa bán tới 02:00 sáng nhé!']
    }
  ];

  let _lastScheduleBucket = -1;

  function syncDiningNpcs(force) {
    if (typeof ENGINE === 'undefined' || !ENGINE.m || typeof T === 'undefined') return;
    const m = ENGINE.m;
    const h = getGameHour();
    // Chia bucket mỗi 15 phút game + trạng thái mở phố đêm để không tạo lại mảng mỗi frame (giữ mượt 60 FPS)
    const bucket = ((Math.floor(h * 4) << 1) | (isNightMarketOpen(h) ? 1 : 0));
    if (!force && bucket === _lastScheduleBucket && m._m17NpcMap === m.id) return;
    _lastScheduleBucket = bucket;
    m._m17NpcMap = m.id;

    if (m.id === 'restaurant_night') {
      const existingById = {};
      (m.ns || []).forEach((n) => { if (n && n._m17Id) existingById[n._m17Id] = n; });
      const staffList = STAFF_ROSTER.map((cfg) => {
        const sc = cfg.schedule(h);
        const prev = existingById[cfg.id];
        const nx = sc.x * T, ny = sc.y * T;
        if (prev) {
          prev.say = sc.say;
          prev.rt = sc.rt || null;
          prev.pp = sc.pp || 0;
          prev.sp = sc.sp || 22;
          if (!sc.rt) {
            prev.x = nx;
            prev.y = ny;
            prev.dir = sc.dir || 0;
            prev.mv = 0;
          }
          return prev;
        }
        return {
          _m17: 1,
          _m17Id: cfg.id,
          n: cfg.n,
          role: cfg.role,
          x: nx, y: ny, hx: nx, hy: ny,
          dir: sc.dir || 0, mv: 0, sit: 0, ln: 0, tt: 0,
          rt: sc.rt || null, pp: sc.pp || 0, rd: 1, ri: 0, sp: sc.sp || 22,
          hair: cfg.hair, shirt: cfg.shirt, pants: cfg.pants,
          say: sc.say
        };
      });
      const others = (m.ns || []).filter((n) => !n._m17);
      m.ns = staffList.concat(others);
      m._baseNs = staffList.slice();
    } else if (m.id === 'city') {
      // Gắn 2 chủ gian hàng đứng trực ngoài Phố Đêm khi vào khung 17:00–02:00 (và nghỉ ban ngày để đúng ca)
      const nightOn = isNightMarketOpen(h);
      const kept = (m.ns || []).filter((n) => !n._m17CityVendor);
      if (nightOn) {
        CITY_NIGHT_VENDORS.forEach((v) => {
          kept.push({
            _m17CityVendor: 1,
            n: v.n,
            x: v.tx * T, y: v.ty * T, hx: v.tx * T, hy: v.ty * T,
            dir: 0, mv: 0, sit: 0, ln: 0,
            hair: v.hair, shirt: v.shirt, pants: v.pants,
            say: v.openSay
          });
        });
      }
      m.ns = kept;
    }
  }

  /* --- 6. NHẬN DIỆN BẠN BÈ GẦN BÀN ĂN & NGỒI BÀN ĂN CÙNG BẠN BÈ --- */
  function getTablesForCurrentMap() {
    if (typeof ENGINE === 'undefined' || !ENGINE.m) return [];
    if (ENGINE.m.id === 'restaurant_night') return INDOOR_TABLES;
    if (ENGINE.m.id === 'city') return CITY_NIGHT_TABLES;
    return [];
  }

  // Tìm người chơi online (qua HanExt.remotes) + cư dân thân quen đang đứng/ngồi gần khu bàn ăn
  function getNearbyFriends(maxDistPx = 280) {
    if (typeof ENGINE === 'undefined' || !ENGINE.m || !ENGINE.p) return [];
    const curMap = ENGINE.m.id;
    const px = ENGINE.p.x, py = ENGINE.p.y;
    const out = [];

    // 1. Bạn bè Multiplayer thật đang cùng map (13_multiplayer_chat_mic.js)
    const ext = window.HanExt;
    if (ext && ext.remotes && typeof ext.remotes.forEach === 'function') {
      ext.remotes.forEach((r) => {
        if (!r || String(r.mapId) !== curMap) return;
        const rx = Number.isFinite(r.x) ? r.x : r.tx;
        const ry = Number.isFinite(r.y) ? r.y : r.ty;
        if (!Number.isFinite(rx) || !Number.isFinite(ry)) return;
        const dist = Math.hypot(rx - px, ry - py);
        if (dist <= maxDistPx) {
          out.push({
            type: 'player',
            uid: r.uid || r.sid,
            name: String(r.name || 'Bạn chơi').slice(0, 24),
            x: rx,
            y: ry,
            sit: !!r.sit,
            dist: Math.round(dist)
          });
        }
      });
    }

    // 2. NPC cư dân sống (08_dong_ho_va_cai_dat.js) nếu đang ghé ăn/dạo gần bàn
    (ENGINE.m.ns || []).forEach((n) => {
      if (!n || n._m17 || n._m17CityVendor) return;
      const dist = Math.hypot(n.x - px, n.y - py);
      if (dist <= 150) {
        out.push({
          type: 'npc',
          uid: n.cid || n.n,
          name: String(n.n || 'Cư dân'),
          x: n.x,
          y: n.y,
          sit: !!n.sit,
          dist: Math.round(dist)
        });
      }
    });

    out.sort((a, b) => (a.type === b.type ? a.dist - b.dist : (a.type === 'player' ? -1 : 1)));
    return out;
  }

  function findSeatChairObj(m, sxPx, syPx) {
    if (!m || !Array.isArray(m.objs)) return null;
    let best = null, bd = 26;
    for (let i = 0; i < m.objs.length; i++) {
      const o = m.objs[i];
      const K = typeof KIND !== 'undefined' ? KIND[o.k] : null;
      if (!K || !K.seat) continue;
      const d = Math.hypot(o.x - sxPx, o.y - syPx);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  function findTableObj(m, txTile, tyTile) {
    if (!m || !Array.isArray(m.objs)) return null;
    const wx = (txTile + 0.5) * T, wy = (tyTile + 1) * T;
    let best = null, bd = 32;
    for (let i = 0; i < m.objs.length; i++) {
      const o = m.objs[i];
      const d = Math.hypot(o.x - wx, o.y - wy);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // Đưa nhân vật ngồi vào ghế trống của bàn đã chọn (ưu tiên ghế đối diện bạn bè đang ngồi ở bàn đó)
  function sitAtDiningTable(tableId, dishItemId) {
    if (typeof ENGINE === 'undefined' || !ENGINE.m || !ENGINE.p || typeof T === 'undefined') return null;
    if (window.HAN_DRIVE && window.HAN_DRIVE.inCar && typeof window.HAN_DRIVE.dismount === 'function') {
      window.HAN_DRIVE.dismount();
    }
    const tables = getTablesForCurrentMap();
    if (!tables.length) return null;

    let tb = tables.find((t) => t.id === tableId) || null;
    if (!tb) {
      // Mặc định chọn bàn gần người chơi nhất (hoặc bàn đang có bạn bè đứng/ngồi cạnh)
      const friends = getNearbyFriends(320);
      if (friends.length) {
        const f0 = friends[0];
        let bestD = 1e9;
        tables.forEach((cand) => {
          const d = Math.hypot((cand.tx + 0.5) * T - f0.x, (cand.ty + 1) * T - f0.y);
          if (d < bestD) { bestD = d; tb = cand; }
        });
      }
      if (!tb) {
        let bestD = 1e9;
        tables.forEach((cand) => {
          const d = Math.hypot((cand.tx + 0.5) * T - ENGINE.p.x, (cand.ty + 1) * T - ENGINE.p.y);
          if (d < bestD) { bestD = d; tb = cand; }
        });
      }
    }
    if (!tb) return null;

    const peers = getNearbyFriends(340);
    let chosenSeat = tb.seats[0];
    for (let i = 0; i < tb.seats.length; i++) {
      const s = tb.seats[i];
      const sx = (s[0] + 0.5) * T, sy = (s[1] + 1) * T;
      const occupied = peers.some((pr) => Math.hypot(pr.x - sx, pr.y - sy) < 18);
      if (!occupied) { chosenSeat = s; break; }
    }

    const sxPx = (chosenSeat[0] + 0.5) * T;
    const syPx = (chosenSeat[1] + 1) * T;
    const chairObj = findSeatChairObj(ENGINE.m, sxPx, syPx);

    const p = ENGINE.p;
    p.mv = 0;
    p.sleep = 0;
    p.sit = 1;
    p.dir = chosenSeat[2] != null ? chosenSeat[2] : 0;
    if (chairObj) {
      p.x = chairObj.x;
      p.y = chairObj.y - 4;
      p.so = chairObj;
    } else {
      p.x = sxPx;
      p.y = syPx - 4;
      p.so = null;
    }

    // Đặt món vừa gọi lên mặt bàn (nếu còn ô trống trên bàn) hoặc cầm trên tay để nhâm nhi thêm bằng [F]
    if (dishItemId && typeof ITM !== 'undefined' && typeof ITEMS_CATALOG !== 'undefined' && ITEMS_CATALOG[dishItemId]) {
      const tblObj = findTableObj(ENGINE.m, tb.tx, tb.ty);
      let placedOnTable = false;
      if (tblObj && typeof SL !== 'undefined' && SL[tblObj.k] && typeof tableItems !== 'undefined') {
        const slots = ITM.slots(tblObj);
        for (let i = 0; i < slots.length; i++) {
          if (!ITM.at(ENGINE.m, tblObj, slots[i].i)) {
            tableItems.push({
              mapId: ENGINE.m.id,
              tableId: Math.round(tblObj.x) + '_' + Math.round(tblObj.y),
              slotIdx: slots[i].i,
              itemId: dishItemId,
              state: 0,
              on: 0,
              noteText: '',
              t0: 0,
              _vitalPaidOnBuy: 1
            });
            placedOnTable = true;
            break;
          }
        }
      }
      if (!placedOnTable && !ITM.held) {
        ITM.held = { itemId: dishItemId, state: 0, on: 0, noteText: '', t0: 0, _vitalPaidOnBuy: 1 };
      }
    }

    // Kiểm tra có bạn bè đang ở sát bàn này không (bán kính ~3.2 ô quanh tâm bàn)
    const tcx = (tb.tx + 0.5) * T, tcy = (tb.ty + 1) * T;
    const tableMates = peers.filter((pr) => Math.hypot(pr.x - tcx, pr.y - tcy) <= 108);

    return { table: tb, mates: tableMates };
  }

  // Phát lời mời ngồi bàn ăn chung cho bạn bè gần đó (hiện bong bóng tại chỗ & gửi qua kênh chat multiplayer nếu đang kết nối)
  function inviteFriendsToTable(tableId) {
    const tables = getTablesForCurrentMap();
    const tb = tables.find((t) => t.id === tableId) || tables[0];
    if (!tb) return;
    const sitRes = sitAtDiningTable(tb.id, null);
    const friends = getNearbyFriends(320);
    const cleanLabel = tb.label.replace(/^[^\wÀ-ỹ]+/, '').trim();
    const msg = friends.length
      ? ('🍽️ Mời ' + friends.slice(0, 2).map((f) => f.name).join(', ') + ' lại ' + cleanLabel + ' ăn tối cùng mình nhé!')
      : ('🍽️ Mình đang ngồi ở ' + cleanLabel + ' — ai gần đây ghé ăn chung cho vui nha!');

    if (typeof ITM !== 'undefined') {
      ITM.snd(660, 0.09, 'triangle', 0.08);
      setTimeout(() => ITM.snd(880, 0.12, 'triangle', 0.08), 85);
      ITM.burst(8, '🍽️', '#fde047');
      ITM.say(msg);
    }
    const ext = window.HanExt;
    if (ext && ext.chan && ext.user) {
      try {
        ext.chan.send({
          type: 'broadcast',
          event: 'chat',
          payload: {
            sid: ext.me ? ext.me().sid : '',
            uid: ext.user.userId,
            name: ext.user.name,
            text: msg,
            mapId: (typeof ENGINE !== 'undefined' && ENGINE.m) ? ENGINE.m.id : 'restaurant_night'
          }
        });
        if (typeof ext.logSys === 'function') ext.logSys('📨 Đã gửi lời mời ngồi bàn ăn: ' + cleanLabel);
      } catch (e) {}
    }
    if (window.HAN_CIVIC && window.HAN_CIVIC.open && window.HAN_CIVIC.kind === 'dining') {
      window.HAN_CIVIC.close();
    }
    if (typeof UI !== 'undefined') {
      UI.toast(
        sitRes && sitRes.mates.length
          ? ('🥂 Đã ngồi vào ' + cleanLabel + ' cùng ' + sitRes.mates.map((m) => m.name).join(', ') + '!')
          : ('🪑 Đã ngồi vào ' + cleanLabel + ' & vẫy gọi bạn bè gần đó!')
      );
    }
  }

  /* --- 7. ĐẶT MÓN: TRỪ XU QUA HAN_WALLET.spend (NỐI RPC Ở MODULE 16) + NẠP ĐỘ NO QUA HAN_VITAL.eat (MODULE 15) --- */
  let activeTab = 'restaurant'; // 'restaurant' | 'night'
  let selectedTableId = '';

  function orderDish(dishId, sitAfterOrder) {
    const dish = ALL_DISHES[dishId];
    if (!dish) return false;

    const h = getGameHour();
    if (dish.cat === 'night' && !isNightMarketOpen(h)) {
      if (typeof ITM !== 'undefined') ITM.snd(210, 0.12, 'sawtooth', 0.06);
      if (typeof UI !== 'undefined') {
        UI.toast('🏮 Gian hàng Phố Ẩm thực đêm chỉ mở từ 17:00 đến 02:00 (hiện tại ' + getGameHHMM() + ')!');
      }
      return false;
    }

    const W = window.HAN_WALLET;
    if (!W || typeof W.spend !== 'function') {
      if (typeof UI !== 'undefined') UI.toast('⚠️ Hệ thống Ví Xu chưa sẵn sàng!');
      return false;
    }

    // 1. Trừ Xu qua window.HAN_WALLET.spend(..., meta) -> kích hoạt listener onTx ở 16_viec_lam_kinh_te.js đồng bộ rpc_xu_tx
    // Lưu ý: lý do thanh toán dùng mã món gọn để không kích hoạt bộ regex fallback setTimeout(0) trong 15_sinh_ly_nguoi_choi.js (tránh cộng trùng Độ no 2 lần với HAN_VITAL.eat bên dưới)
    const cleanCode = ({
      pho_bo: 'Tô Bò Tái Nạm #1',
      com_phan: 'Suất Sườn Mật Ong #2',
      lau_nuong: 'Set Uyên Ương #3',
      combo_doi: 'Combo Sum Vầy #4',
      xien_nuong: 'Xiên Than Hoa #5',
      banh_trang: 'Tráng Trứng Phô Mai #6',
      my_xao_dem: 'Đĩa Bò Lúc Lắc #7',
      combo_an_vat: 'Chè Khúc Bạch #8'
    })[dish.id] || ('Món #' + dish.id);
    const txReason = 'Thanh toán ' + cleanCode + (dish.cat === 'night' ? ' · Phố Đêm' : ' · Nhà hàng');
    if (!W.spend(dish.price, txReason, { buildingId: 'restaurant_night', sector: 'private' })) {
      return false;
    }

    // 2. Nếu chọn ngồi bàn ăn (mặc định bật): đưa nhân vật vào ghế và kiểm tra bạn bè ngồi cùng bàn
    let sitInfo = null;
    if (sitAfterOrder) {
      sitInfo = sitAtDiningTable(selectedTableId, dish.itemId);
    } else if (typeof ITM !== 'undefined' && !ITM.held && dish.itemId && typeof ITEMS_CATALOG !== 'undefined' && ITEMS_CATALOG[dish.itemId]) {
      ITM.held = { itemId: dish.itemId, state: 0, on: 0, noteText: '', t0: 0, _vitalPaidOnBuy: 1 };
    }

    const eatingWithFriends = Boolean(sitInfo && sitInfo.mates && sitInfo.mates.length > 0);
    // Thưởng nhẹ tinh thần (+3 Độ no tối đa 70, +4 Thể lực, +4 Tỉnh táo) khi ngồi ăn cùng bạn bè gần đó
    const hungerGain = Math.min(70, dish.hunger + (eatingWithFriends ? 3 : 0));
    const staminaGain = dish.stamina + (eatingWithFriends ? 4 : 0);
    const sleepGain = (dish.sleep || 0) + (eatingWithFriends ? 4 : 0);

    // 3. Nạp mạnh Độ no (+45 đến +70) qua window.HAN_VITAL.eat(...) trong 15_sinh_ly_nguoi_choi.js
    if (window.HAN_VITAL && typeof window.HAN_VITAL.eat === 'function') {
      window.HAN_VITAL.eat(hungerGain, staminaGain, sleepGain);
    }

    if (typeof ITM !== 'undefined') {
      [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => ITM.snd(f, 0.11, 'triangle', 0.08), i * 65));
      ITM.burst(9, dish.ico, '#fde047');
      const mateTxt = eatingWithFriends
        ? ('Ăn ' + dish.name + ' cùng ' + sitInfo.mates.map((m) => m.name).join(', ') + ' ngon gấp đôi! 🥂')
        : ('Ngon quá! ' + dish.name + ' nóng hổi vừa thổi vừa ăn~ ' + dish.ico);
      ITM.say(mateTxt);
    }

    if (window.HAN_CIVIC && window.HAN_CIVIC.open && window.HAN_CIVIC.kind === 'dining') {
      if (sitAfterOrder) {
        window.HAN_CIVIC.close();
      } else {
        renderDiningModal();
      }
    }

    if (typeof UI !== 'undefined') {
      const friendNote = eatingWithFriends
        ? (' · 🥂 Dùng bữa cùng ' + sitInfo.mates.map((m) => m.name).join(', '))
        : '';
      UI.toast(
        dish.ico + ' Đã thưởng thức ' + dish.name + ' (−' + dish.price + ' Xu · +' + hungerGain +
        ' Độ no 🍖 · +' + staminaGain + ' Thể lực ⚡' + friendNote + ')'
      );
    }
    return true;
  }

  /* --- 8. GIAO DIỆN MODAL THỰC ĐƠN NHÀ HÀNG & PHỐ ẨM THỰC ĐÊM (TRÊN KHUNG #civic CHUẨN) --- */
  const css = document.createElement('style');
  css.id = 'hanDiningStyles';
  css.textContent = `
    #civic .dn-top{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px}
    #civic .dn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(228px,1fr));gap:7px;margin-top:6px}
    #civic .dn-card{display:flex;flex-direction:column;justify-content:space-between;gap:6px;background:rgba(42,30,48,.86);border:1px solid rgba(245,216,106,.38);border-radius:6px;padding:8px 10px}
    #civic .dn-card.locked{opacity:.68;border-color:rgba(148,163,184,.35)}
    #civic .dn-hd{display:flex;justify-content:space-between;align-items:flex-start;gap:6px}
    #civic .dn-pr{padding:2px 7px;border-radius:999px;background:rgba(234,179,8,.22);border:1px solid #fde047;color:#fef08a;font-weight:700;font-size:11.5px;white-space:nowrap}
    #civic .dn-tags{display:flex;gap:5px;flex-wrap:wrap;font-size:11px}
    #civic .dn-tag{padding:1.5px 6px;border-radius:999px;background:rgba(34,197,94,.2);border:1px solid rgba(74,222,128,.55);color:#dcfce7;font-weight:700}
    #civic .dn-tag.st{background:rgba(56,189,248,.18);border-color:rgba(125,211,252,.5);color:#e0f2fe}
    #civic .dn-acts{display:flex;gap:5px;margin-top:2px}
    #civic .dn-acts button{flex:1;padding:5px 7px;font-size:11.5px}
    #civic .dn-seatbar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:rgba(26,20,38,.82);border:1px solid rgba(245,158,11,.42);border-radius:6px;padding:7px 10px;margin-top:6px}
    #civic .dn-seatbar select{flex:1;min-width:185px;padding:4px 7px;border-radius:5px;background:#1e1930;color:#fff4de;border:1px solid #f5d86a;font-size:12px}
  `;
  document.head.appendChild(css);

  function openDiningModal(defaultTab) {
    activeTab = defaultTab === 'night' ? 'night' : 'restaurant';
    const tables = getTablesForCurrentMap();
    if (tables.length && !tables.some((t) => t.id === selectedTableId)) {
      selectedTableId = tables[0].id;
    }
    renderDiningModal();
  }

  function renderDiningModal() {
    const box = document.getElementById('civic');
    if (!box || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'dining';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const h = getGameHour();
    const hhmm = getGameHHMM();
    const nightOpen = isNightMarketOpen(h);
    const shift = getRestaurantShiftInfo(h);
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const vit = (window.HAN_VITAL && typeof window.HAN_VITAL.get === 'function')
      ? window.HAN_VITAL.get()
      : { hunger: 90, stamina: 100, sleep: 95 };
    const tables = getTablesForCurrentMap();
    const friends = getNearbyFriends(320);

    if (tables.length && !tables.some((t) => t.id === selectedTableId)) {
      selectedTableId = tables[0].id;
    }

    let html =
      '<h3><span>🍜 NHÀ HÀNG & PHỐ ẨM THỰC ĐÊM (MỤC 24 · GIÁ MỤC 10.8)</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card dn-top">' +
        '<div>' +
          '<span class="badge ok">🕒 ' + esc(hhmm) + ' · ' + esc(shift.label) + '</span> ' +
          '<span class="badge ' + (nightOpen ? 'ok' : 'no') + '">' +
            (nightOpen ? '🏮 Phố Đêm: ĐANG MỞ (17:00–02:00)' : ('🏮 Phố Đêm: Đóng · Mở lúc 17:00 (còn ~' + minutesUntilNightOpen(h) + 'p)')) +
          '</span>' +
        '</div>' +
        '<div style="font-size:12px">🪙 Ví: <b>' + esc(fmtXu(xu)) + '</b> · 🍖 Độ no: <b>' + Math.round(vit.hunger) + '%</b> · ⚡ <b>' + Math.round(vit.stamina) + '%</b></div>' +
      '</div>' +
      '<div class="tabs">' +
        '<button id="dnTabRest" class="' + (activeTab === 'restaurant' ? 'on' : '') + '">🍲 Thực đơn Nhà hàng (~25 Xu)</button>' +
        '<button id="dnTabNight" class="' + (activeTab === 'night' ? 'on' : '') + '">🏮 Ăn vặt Phố Đêm (10–15 Xu · 17:00–02:00)</button>' +
      '</div>';

    // Thanh chọn Bàn ăn & Rủ bạn bè gần đó ngồi ăn chung
    if (tables.length) {
      const friendSummary = friends.length
        ? ('👥 Bạn ở gần (' + friends.length + '): <b>' + friends.slice(0, 3).map((f) => esc(f.name)).join(', ') + '</b>')
        : '💡 Chọn bàn bên dưới — nếu có bạn bè đứng gần bàn sẽ được ngồi ăn chung & nhận thêm +3 Độ no, +4 Thể lực!';
      html +=
        '<div class="dn-seatbar">' +
          '<div style="width:100%;font-size:11.5px;color:#fde68a">' + friendSummary + '</div>' +
          '<select id="dnTableSel" aria-label="Chọn bàn ngồi ăn">' +
            tables.map((t) => '<option value="' + esc(t.id) + '"' + (t.id === selectedTableId ? ' selected' : '') + '>' + esc(t.label) + '</option>').join('') +
          '</select>' +
          '<button id="dnSitTogether" class="on">🪑 Ngồi bàn & Rủ bạn gần đó</button>' +
        '</div>';
    }

    if (activeTab === 'night' && !nightOpen) {
      html +=
        '<div class="card" style="border-color:#fbbf24;background:rgba(92,52,16,.62);margin-top:6px">' +
          '🏮 <b>Phố Ẩm thực đêm chưa tới giờ mở cửa!</b> Hai gian hàng Xiên nướng & Bánh tráng nướng chỉ bán từ <b>17:00 chiều đến 02:00 sáng</b> theo đồng hồ game (hiện tại <b>' + esc(hhmm) + '</b>). Bạn có thể chuyển sang tab <b>Thực đơn Nhà hàng (~25 Xu)</b> để dùng bữa ngay!' +
        '</div>';
    }

    const list = activeTab === 'night' ? NIGHT_STREET_MENU : RESTAURANT_MENU;
    html += '<div class="dn-grid">';
    list.forEach((d) => {
      const locked = d.cat === 'night' && !nightOpen;
      const canAfford = xu >= d.price;
      html +=
        '<div class="dn-card' + (locked ? ' locked' : '') + '">' +
          '<div>' +
            '<div class="dn-hd">' +
              '<b>' + d.ico + ' ' + esc(d.name) + '</b>' +
              '<span class="dn-pr">' + d.price + ' Xu</span>' +
            '</div>' +
            '<div style="font-size:11.5px;color:#e2e8f0;margin:4px 0 6px">' + esc(d.desc) + '</div>' +
            '<div class="dn-tags">' +
              '<span class="dn-tag">🍖 +' + d.hunger + ' Độ no</span>' +
              '<span class="dn-tag st">⚡ +' + d.stamina + ' Thể lực</span>' +
              (d.stall ? '<span class="badge ok">' + esc(d.stall) + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<div class="dn-acts">' +
            '<button data-order="' + esc(d.id) + '" data-sit="1" class="' + (!locked && canAfford ? 'on' : '') + '"' + (locked ? ' disabled' : '') + '>' +
              (locked ? '🕔 Mở 17:00–02:00' : '🍽️ Đặt & Ngồi ăn') +
            '</button>' +
            (!locked
              ? '<button data-order="' + esc(d.id) + '" data-sit="0" title="Đặt mang tay & ăn ngay tại quầy">🥡 Ăn nhanh</button>'
              : '') +
          '</div>' +
        '</div>';
    });
    html += '</div>';

    // Chân trang tóm tắt nhân sự Bản gọn (7 NPC) đang trực theo giờ
    html +=
      '<div class="card" style="margin-top:7px;font-size:11px;color:#cbd5e1">' +
        '👨‍🍳 <b>Nhân sự Bản gọn (7/7 thuần client):</b> Quản lý·Thu ngân Lan · Bếp trưởng Tùng · Phụ bếp Khôi · Phục vụ Hà & Minh · Cô Tư Xiên Nướng & Chú Bảy Bánh Tráng ' +
        (nightOpen ? '(Phố Đêm đang đỏ lửa 🔥)' : '(Phố Đêm nghỉ ca ngày, mở 17:00–02:00)') + '.' +
      '</div>';

    box.innerHTML = html;
    box.style.display = 'block';

    const closeBtn = box.querySelector('#cvX');
    if (closeBtn) closeBtn.onclick = () => window.HAN_CIVIC.close();

    const tabRest = box.querySelector('#dnTabRest');
    if (tabRest) tabRest.onclick = () => { activeTab = 'restaurant'; renderDiningModal(); };

    const tabNight = box.querySelector('#dnTabNight');
    if (tabNight) tabNight.onclick = () => { activeTab = 'night'; renderDiningModal(); };

    const sel = box.querySelector('#dnTableSel');
    if (sel) sel.onchange = () => { selectedTableId = sel.value; };

    const sitBtn = box.querySelector('#dnSitTogether');
    if (sitBtn) sitBtn.onclick = () => inviteFriendsToTable(selectedTableId);

    box.querySelectorAll('[data-order]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.order;
        const sit = btn.dataset.sit === '1';
        orderDish(id, sit);
      };
    });
  }

  /* --- 9. KHỞI TẠO & GẮN HOOK VÀO ENGINE (LOAD · UPDATE · USE) --- */
  registerCatalogAndKinds();
  buildRestaurantInterior();

  // Nếu người chơi đang đứng sẵn trong restaurant_night hoặc city khi nạp script, đồng bộ ngay
  if (typeof ENGINE !== 'undefined' && ENGINE.m) {
    if (ENGINE.m.id === 'restaurant_night') {
      ENGINE.load('restaurant_night', MAPS.restaurant_night.sp[0], MAPS.restaurant_night.sp[1]);
    }
    syncDiningNpcs(true);
  }

  if (typeof ENGINE !== 'undefined' && typeof ENGINE.load === 'function') {
    const _origLoad = ENGINE.load;
    ENGINE.load = function(id, ...args) {
      const r = _origLoad.call(this, id, ...args);
      if (id === 'restaurant_night' || id === 'city') {
        syncDiningNpcs(true);
      }
      return r;
    };
  }

  let _npcCheckAcc = 0;
  if (typeof ENGINE !== 'undefined' && typeof ENGINE.update === 'function') {
    const _origUpdate = ENGINE.update;
    ENGINE.update = function(dt) {
      const r = _origUpdate.call(this, dt);
      if (this.m && (this.m.id === 'restaurant_night' || this.m.id === 'city')) {
        if ((_npcCheckAcc += dt) >= 0.8) {
          _npcCheckAcc = 0;
          syncDiningNpcs(false);
        }
      }
      return r;
    };
  }

  let _wcCooldown = 0;
  if (typeof ENGINE !== 'undefined' && typeof ENGINE.use === 'function') {
    const _origUse = ENGINE.use;
    ENGINE.use = function() {
      const p = this.p;
      if (p && !p.sit && typeof this.tg === 'function') {
        const t = this.tg();
        if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
          const ac = KIND[t.o.k].act;
          if (ac === 'open_rest_menu') {
            openDiningModal('restaurant');
            return;
          }
          if (ac === 'open_night_stall') {
            openDiningModal('night');
            return;
          }
          if (ac === 'rest_kitchen_peek') {
            const sh = getRestaurantShiftInfo();
            if (typeof ITM !== 'undefined') ITM.snd(540, 0.08, 'triangle', 0.06);
            if (typeof UI !== 'undefined') {
              UI.toast('👨‍🍳 Bếp Nhà hàng (' + sh.label + '): Lại Quầy Thu ngân hoặc Quầy Ra Món bấm [E] để đặt Phở · Cơm · Lẩu nướng!');
            }
            return;
          }
          if (ac === 'rest_use_wc') {
            const now = performance.now();
            if (now - _wcCooldown > 4000) {
              _wcCooldown = now;
              if (window.HAN_VITAL && typeof window.HAN_VITAL.eat === 'function') {
                window.HAN_VITAL.eat(0, 5, 6);
              }
            }
            if (typeof ITM !== 'undefined') {
              ITM.snd(740, 0.08, 'sine', 0.07);
              ITM.burst(5, '💧', '#7dd3fc');
            }
            if (typeof UI !== 'undefined') UI.toast('🧼 Đã rửa tay sạch mát trước bữa ăn (+5 Thể lực · +6 Tỉnh táo)!');
            return;
          }
        }
      }
      return _origUse.apply(this, arguments);
    };
  }

  // Hỗ trợ fallback nếu bất kỳ vật thể nào bên trong `restaurant_night` vẫn gọi UI.menu('cafe')
  if (typeof UI !== 'undefined' && typeof UI.menu === 'function') {
    const _origMenu = UI.menu.bind(UI);
    UI.menu = function(kind, obj) {
      if (kind === 'cafe' && typeof ENGINE !== 'undefined' && ENGINE.m && ENGINE.m.id === 'restaurant_night') {
        openDiningModal('restaurant');
        return;
      }
      return _origMenu(kind, obj);
    };
  }

  /* --- 10. PUBLIC API (window.HAN_DINING) --- */
  window.HAN_DINING = {
    restaurantMenu: RESTAURANT_MENU,
    nightStreetMenu: NIGHT_STREET_MENU,
    staffRoster: STAFF_ROSTER,
    isNightMarketOpen,
    getRestaurantShiftInfo,
    getNearbyFriends,
    openMenu: openDiningModal,
    orderDish,
    sitAtDiningTable,
    inviteFriendsToTable,
    syncNpcs: () => syncDiningNpcs(true)
  };
})();

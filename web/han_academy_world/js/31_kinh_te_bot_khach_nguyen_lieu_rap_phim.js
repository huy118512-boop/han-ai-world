'use strict';
/* ===== MODULE 31 (V16.0): HỆ THỐNG BOT KHÁCH HÀNG ĐÔNG ĐÚC THEO GIỜ & THỨ · RẠP CHIẾU PHIM · NGUYÊN LIỆU & XE CONTAINER / ĐÔNG LẠNH / SHOPI · APP SHOPIHÂN =====
   1. RẠP CHIẾU PHIM HÂN CINEMA IMAX 4K (tòa ngoài trời + nội thất phòng chiếu, quầy vé, quầy bắp nước, lịch phim theo giờ/thứ).
   2. HỆ THỐNG BOT KHÁCH HÀNG AI ĐỦ THỂ LOẠI ĐÔNG ĐÚC THEO GIỜ & THỨ:
      - 8 nhóm khách: Chủ tịch Tập đoàn (VIP), Giám đốc, Nhân viên Văn phòng, Học sinh/Sinh viên,
        Gia đình, Cặp đôi, Khách Du lịch, Kỹ sư/Công nhân — di chuyển thật trên đường phố City!
      - Đông đúc theo khung giờ (Sáng đông Café · Trưa đông Nhà hàng · Tối & Cuối tuần T7-CN cực đông Rạp phim, Phố Đêm, Khách sạn, Showroom).
      - Tự động ghé mua đồ / mua vé -> tiêu thụ nguyên liệu kho & cộng doanh thu Xu trực tiếp, ghi sổ Trợ lý Hân Assistant.
   3. CHUỖI CUNG ỨNG NGUYÊN LIỆU & GIAO HÀNG TẬN NƠI (CONTAINER · XE ĐÔNG LẠNH · XE SHOPI):
      - Đặt nguyên liệu cho Nhà máy Chip, Nhà hàng & Khách sạn, Quán Café, Rạp Chiếu Phim (tính rõ tổng tiền hàng + phí vận chuyển).
      - Số lượng nhiều (>= 50 hoặc đơn Nhà máy/Khách sạn lớn) -> 🚛 Xe Container 40ft chạy tận nơi!
      - Đơn thực phẩm vừa (15–49) -> 🚚 Xe Đông Lạnh (Reefer) chạy tận nơi!
      - Đơn nhỏ (< 15) -> 🛵 Xe giao hàng Shopi bình thường!
      - Xe tới nơi -> Chính tay Người đứng đầu (Chủ tịch / Giám đốc) hoặc Quản lý ký tên trên Biên bản giao nhận để nhập kho!
   4. APP MUA ĐỒ GIAO TẬN NHÀ SHOPIHÂN ([O] hoặc mở từ Smartphone [P]):
      - Chọn giỏ hàng nhiều món, chọn địa chỉ giao (Nhà riêng / Vị trí hiện tại), tự tính phí ship (miễn ship đơn >= 150 Xu), xe Shopi chạy tới giao tận tay!
   - 0 shadowBlur trong vòng lặp render -> giữ chắc 60 FPS! */
(() => {
  if (window.HAN_COMMERCE) return;

  const TS = (typeof T === 'number') ? T : 32;
  const CINEMA_TX = 76.0, CINEMA_TY = 44.0; // Rạp Chiếu Phim Hân Cinema (khu trung tâm giải trí)
  const DEPOT_TX = 87.0, DEPOT_TY = 72.0;   // Kho Đầu Mối & Bãi Xe Container (phía bắc Đại lộ Nam, đông Cầu 4)
  const SAVE_KEY = 'han_commerce_v16_state';

  const rnd = Math.round;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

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

  /* --- 1. TRẠNG THÁI KHO NGUYÊN LIỆU · DOANH THU BOT KHÁCH · ĐƠN VẬN CHUYỂN --- */
  const state = (() => {
    const def = {
      stock: { chip: 45, restaurant: 40, cafe: 35, cinema: 40 },
      revByVenue: { chip: 0, restaurant: 0, cafe: 0, cinema: 0 },
      totalSupplySpend: 0,
      totalBotSales: 0,
      signedCount: 0,
      shopiOrdersDone: 0,
      cinemaTicketsSold: 0,
      pendingDeliveries: [], // { id, venueId, venueName, matName, qty, totalCost, vehicleType, tx, ty, x, y, progress, arrived, signed }
      activeShopiOrders: [], // { id, itemsText, subtotal, shipFee, total, destName, x, y, destX, destY, arrived }
      // Quản trị Nhượng bộ Bot -> Người chơi · Khai báo Nhà nước · Lãi/Lỗ thực tế (V16.1)
      biz: {
        chip:       { owner: 'bot', botMgr: 'Kỹ sư trưởng Quang', handoverFee: 120, opCost: 65, declared: false, taxCode: '', cycleRev: 0, totalProfit: 0, totalLoss: 0, taxDue: 0, lastReport: '' },
        restaurant: { owner: 'bot', botMgr: 'Quản lý Phố Đêm Minh', handoverFee: 80, opCost: 45, declared: false, taxCode: '', cycleRev: 0, totalProfit: 0, totalLoss: 0, taxDue: 0, lastReport: '' },
        cafe:       { owner: 'bot', botMgr: 'Chủ quán Café Lan', handoverFee: 40, opCost: 25, declared: false, taxCode: '', cycleRev: 0, totalProfit: 0, totalLoss: 0, taxDue: 0, lastReport: '' },
        cinema:     { owner: 'bot', botMgr: 'Quản lý Rạp Phim Ngân', handoverFee: 60, opCost: 38, declared: false, taxCode: '', cycleRev: 0, totalProfit: 0, totalLoss: 0, taxDue: 0, lastReport: '' }
      },
      handoverPapers: [], // Lưu lịch sử Giấy Nhượng Bộ đã ký
      totalTaxPaid: 0
    };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveState = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} };

  function getClockInfo() {
    let hr = 19.0, day = new Date().getDay();
    if (window.HAN_CLOCK) {
      if (typeof window.HAN_CLOCK.hour === 'number') hr = window.HAN_CLOCK.hour;
      if (typeof window.HAN_CLOCK.day === 'number') day = window.HAN_CLOCK.day % 7;
    } else if (typeof ENGINE !== 'undefined' && typeof ENGINE.hr === 'number') {
      hr = ENGINE.hr;
    }
    const dayNames = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
    const isWeekend = (day === 0 || day === 6);
    return { hr, day, dayName: dayNames[day] || 'Thứ 7', isWeekend };
  }

  // Độ sáng đèn ban đêm (0 ban ngày, mượt 0..1 từ 17h30–19h và 5h–6h30) -> 0 shadowBlur, giữ 60 FPS
  function getNightGlowAlpha() {
    const hr = getClockInfo().hr;
    if (hr >= 19.0 || hr < 5.0) return 1.0;
    if (hr >= 17.5 && hr < 19.0) return (hr - 17.5) / 1.5;
    if (hr >= 5.0 && hr < 6.5) return 1.0 - (hr - 5.0) / 1.5;
    return 0;
  }

  function drawRadialGlow(g, x, y, r, innerCol, outerCol) {
    const gr = g.createRadialGradient(x, y, 2, x, y, r);
    gr.addColorStop(0, innerCol);
    gr.addColorStop(1, outerCol || 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }

  /* --- 2. CÁC CƠ SỞ KINH DOANH & DANH MỤC NGUYÊN LIỆU --- */
  const VENUES = [
    {
      id: 'chip', name: 'Nhà máy Chip HânTech', short: 'Nhà máy Chip', tx: 66.0, ty: 80.5,
      prefer: 'container', sellPrice: 28,
      mats: [
        { id: 'wafer', name: 'Tấm Silicon Wafer tinh khiết', unitPrice: 4, minBulk: 50 },
        { id: 'chem',  name: 'Hóa chất Quang khắc Cleanroom', unitPrice: 3, minBulk: 40 },
        { id: 'case',  name: 'Khung vỏ Hợp kim & Chipset',    unitPrice: 5, minBulk: 50 }
      ]
    },
    {
      id: 'restaurant', name: 'Nhà hàng & Khách sạn Phố Đêm', short: 'Nhà hàng · KS', tx: 32.0, ty: 92.8,
      prefer: 'reefer', sellPrice: 18,
      mats: [
        { id: 'seafood', name: 'Hải sản tươi sống Biển Đông', unitPrice: 3, minBulk: 20 },
        { id: 'wagyu',   name: 'Thịt bò cao cấp & Gia vị',    unitPrice: 4, minBulk: 20 },
        { id: 'veg',     name: 'Rau củ sạch & Đồ phòng KS',   unitPrice: 2, minBulk: 30 }
      ]
    },
    {
      id: 'cafe', name: 'Quán Café Ven Sông', short: 'Quán Café', tx: 26.5, ty: 62.5,
      prefer: 'reefer', sellPrice: 12,
      mats: [
        { id: 'beans', name: 'Hạt Cà phê Arabica rang mộc', unitPrice: 2, minBulk: 20 },
        { id: 'milk',  name: 'Sữa tươi thanh trùng & Kem',  unitPrice: 2, minBulk: 20 },
        { id: 'syrup', name: 'Trà lá & Syrup pha chế',      unitPrice: 1, minBulk: 15 }
      ]
    },
    {
      id: 'cinema', name: 'Rạp Chiếu Phim Hân Cinema', short: 'Rạp Phim IMAX', tx: CINEMA_TX, ty: CINEMA_TY + 2.5,
      prefer: 'reefer', sellPrice: 22,
      mats: [
        { id: 'corn',  name: 'Hạt Bắp Mỹ & Bơ phô mai', unitPrice: 2, minBulk: 25 },
        { id: 'soda',  name: 'Thùng Nước ngọt & Ly IMAX', unitPrice: 2, minBulk: 30 },
        { id: 'glass', name: 'Kính 3D & Cuộn vé nhiệt',   unitPrice: 3, minBulk: 20 }
      ]
    }
  ];

  // Quy tắc tự động chọn xe vận chuyển theo số lượng & ngành hàng
  function pickDeliveryVehicle(venueId, qty) {
    if (qty >= 50 || (venueId === 'chip' && qty >= 30)) {
      return { type: 'container', name: '🚛 Xe Container 40ft', fee: 35 };
    }
    if (qty >= 15) {
      return { type: 'reefer', name: '🚚 Xe Đông Lạnh', fee: 18 };
    }
    return { type: 'shopi', name: '🛵 Xe Giao hàng Shopi', fee: 8 };
  }

  /* --- 3. HỆ THỐNG BOT KHÁCH HÀNG ĐỦ THỂ LOẠI ĐÔNG ĐÚC THEO GIỜ & THỨ --- */
  const CUSTOMER_TYPES = [
    { id: 'chairman', label: '👔 Chủ tịch Cty',  shirt: '#0f172a', pants: '#1e293b', hat: '#facc15', spendMult: 2.4, favs: ['chip', 'restaurant', 'cinema'] },
    { id: 'director', label: '💼 Giám đốc',      shirt: '#1e3a8a', pants: '#0f172a', hat: '#94a3b8', spendMult: 1.8, favs: ['restaurant', 'cafe', 'chip'] },
    { id: 'office',   label: '👩‍💻 Nhân viên VP', shirt: '#0284c7', pants: '#334155', hat: null,      spendMult: 1.1, favs: ['cafe', 'restaurant', 'cinema'] },
    { id: 'student',  label: '🎒 Học sinh',      shirt: '#f8fafc', pants: '#1d4ed8', hat: null,      spendMult: 0.9, favs: ['cinema', 'cafe'] },
    { id: 'couple',   label: '💑 Cặp đôi',       shirt: '#ec4899', pants: '#1e293b', hat: null,      spendMult: 1.5, favs: ['cinema', 'cafe', 'restaurant'] },
    { id: 'family',   label: '👨‍👩‍👧 Gia đình',  shirt: '#16a34a', pants: '#1e293b', hat: null,      spendMult: 1.9, favs: ['restaurant', 'cinema'] },
    { id: 'tourist',  label: '🧳 Du khách',      shirt: '#f97316', pants: '#78350f', hat: '#fde047', spendMult: 1.6, favs: ['restaurant', 'cafe', 'cinema', 'chip'] },
    { id: 'engineer', label: '🔧 Kỹ sư',         shirt: '#64748b', pants: '#0f172a', hat: '#38bdf8', spendMult: 1.3, favs: ['chip', 'cafe', 'restaurant'] }
  ];

  function getCrowdMultiplier(venueId) {
    const { hr, isWeekend } = getClockInfo();
    let m = 1.0;
    if (venueId === 'cafe') m = (hr >= 7 && hr < 11) ? 1.8 : ((hr >= 18 && hr < 22) ? 1.5 : 1.0);
    else if (venueId === 'restaurant') m = ((hr >= 11 && hr < 14) || (hr >= 18 && hr < 22)) ? 2.0 : 0.9;
    else if (venueId === 'cinema') m = (hr >= 18 && hr < 23) ? 2.3 : ((hr >= 13 && hr < 18) ? 1.4 : 0.6);
    else if (venueId === 'chip') m = (hr >= 8 && hr < 18) ? 1.7 : 0.8;
    if (isWeekend) m *= (venueId === 'cinema' || venueId === 'restaurant' || venueId === 'cafe') ? 1.45 : 1.1;
    return m;
  }

  // Khởi tạo 26 Bot Khách hàng đủ thể loại di chuyển trên bản đồ City
  const BOTS = Array.from({ length: 26 }, (_, i) => {
    const tp = CUSTOMER_TYPES[i % CUSTOMER_TYPES.length];
    const vId = tp.favs[i % tp.favs.length];
    const v = VENUES.find((x) => x.id === vId) || VENUES[0];
    return {
      id: i,
      tp,
      venueId: v.id,
      x: (v.tx + ((i % 5) - 2) * 1.4) * TS,
      y: (v.ty + 1.5 + (i % 3) * 0.9) * TS,
      tx: v.tx * TS,
      ty: (v.ty + 1.2) * TS,
      spd: 26 + (i % 5) * 6,
      wait: 2 + (i % 7) * 1.1,
      popText: '',
      popTimer: 0
    };
  });

  function pickNextVenueForBot(bot) {
    // Ưu tiên điểm đang đông khách theo Giờ & Thứ
    const pool = bot.tp.favs.map((id) => ({ id, w: getCrowdMultiplier(id) }));
    const totalW = pool.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * totalW;
    for (const p of pool) {
      if ((r -= p.w) <= 0) return VENUES.find((v) => v.id === p.id) || VENUES[0];
    }
    return VENUES[0];
  }

  function botBuyAtVenue(bot, venue) {
    const bInfo = state.biz && state.biz[venue.id];
    const isPlayerOwned = Boolean(bInfo && bInfo.owner === 'player');
    const curStock = state.stock[venue.id] || 0;
    if (isPlayerOwned && curStock <= 0) {
      bot.popText = 'Hết nguyên liệu!';
      bot.popTimer = 2.6;
      return;
    }
    const units = (bot.tp.id === 'chairman' || bot.tp.id === 'family') ? 2 : 1;
    if (isPlayerOwned) state.stock[venue.id] = Math.max(0, curStock - Math.min(curStock, units));

    const earn = Math.max(6, Math.round(venue.sellPrice * bot.tp.spendMult * (window._hanAdminEconMult || 1) * (0.85 + Math.random() * 0.3)));
    state.totalBotSales++;
    if (venue.id === 'cinema') state.cinemaTicketsSold += units;

    if (isPlayerOwned) {
      state.revByVenue[venue.id] = (state.revByVenue[venue.id] || 0) + earn;
      bInfo.cycleRev = (bInfo.cycleRev || 0) + earn;
      saveState();
      if (window.HAN_WALLET && typeof window.HAN_WALLET.add === 'function') {
        window.HAN_WALLET.add(earn, 'Khách ' + bot.tp.label + ' mua tại ' + venue.short);
      } else if (window.HAN_COMPUTER && window.HAN_COMPUTER.recordTx) {
        window.HAN_COMPUTER.recordTx(earn, 'Khách ' + bot.tp.label + ' mua tại ' + venue.short, 'Doanh thu Khách & Rạp');
      }
      bot.popText = '+' + earn + ' Xu';
    } else {
      // Bot đang tự vận hành cơ sở này (người chơi chưa ký giấy nhượng bộ)
      bot.popText = 'Bot bán ' + earn + ' Xu';
    }
    bot.popTimer = 2.8;
  }

  /* --- 3B. CHỐT KỲ KINH DOANH (CÓ ĂN CÓ LỖ) · THANH TRA NHÀ NƯỚC · KÊ KHAI THUẾ --- */
  function settleBusinessCycle(vId, manual) {
    const bInfo = state.biz && state.biz[vId];
    const venue = VENUES.find((x) => x.id === vId);
    if (!bInfo || !venue || bInfo.owner !== 'player') return null;

    // 1. Nếu chưa khai báo kinh doanh với Nhà nước -> 35% bị Thanh tra kiểm tra & phạt nguội!
    let fined = 0;
    const lawCfg = window._hanAdminLaws || {};
    const undeclaredFine = Math.max(10, Number(lawCfg.undeclaredFine) || 60);
    if (!bInfo.declared && (manual || Math.random() < 0.35)) {
      fined = undeclaredFine;
      if (window.HAN_CIVIC_LAW && typeof window.HAN_CIVIC_LAW.issueFine === 'function') {
        window.HAN_CIVIC_LAW.issueFine('Kinh doanh ' + venue.short + ' chưa khai báo Nhà nước', undeclaredFine, 'thanh_tra_nn');
      } else if (window.HAN_WALLET) {
        window.HAN_WALLET.spend(fined, 'Phạt Thanh tra Nhà nước (chưa khai báo ' + venue.short + ')');
      }
    }

    // 2. Tính chi phí vận hành thực tế (điện, nước, thuê chỗ, lương phụ) + biến động thị trường
    const rev = bInfo.cycleRev || 0;
    const stock = state.stock[vId] || 0;
    let extraCost = 0;
    let eventNote = 'Vận hành bình thường';
    const r = Math.random();
    if (stock <= 0) {
      extraCost = 12;
      eventNote = 'Kho cạn nguyên liệu, mất khách & tốn phí chờ (+12 Xu)';
    } else if (r < 0.25) {
      extraCost = 15;
      eventNote = 'Giá điện nước & bảo trì tăng đột xuất (+15 Xu)';
    } else if (r < 0.45) {
      extraCost = 10;
      eventNote = 'Khách đổi trả / giảm giá khuyến mãi (+10 Xu)';
    } else if (r > 0.80) {
      extraCost = -8; // tiết kiệm chi phí
      eventNote = 'Quản lý tối ưu điện nước (−8 Xu chi phí)';
    }

    const totalCost = Math.max(10, bInfo.opCost + extraCost);
    const net = rev - totalCost;
    bInfo.cycleRev = 0;

    let tax = 0;
    if (net > 0) {
      // CÓ ĂN (LÃI): Trừ chi phí vận hành (vì doanh thu đã cộng dần khi bot mua), ghi nhận Lãi & 10% Thuế Nhà nước
      if (window.HAN_WALLET) window.HAN_WALLET.spend(totalCost, 'Chi phí vận hành ' + venue.short);
      const taxPct = Math.max(0, Math.min(50, Number((window._hanAdminLaws && window._hanAdminLaws.taxRate) != null ? window._hanAdminLaws.taxRate : 10)));
      tax = taxPct > 0 ? Math.max(1, Math.round(net * (taxPct / 100))) : 0;
      bInfo.totalProfit = (bInfo.totalProfit || 0) + net;
      bInfo.taxDue = (bInfo.taxDue || 0) + tax;
      bInfo.lastReport = '🟢 CÓ LÃI +' + fmtXu(net) + ' (Thu ' + fmtXu(rev) + ' − Chi ' + fmtXu(totalCost) + ') · Thuế NN +10%: ' + fmtXu(tax) + ' · ' + eventNote;
      if (manual) toast('📈 ' + venue.short + ' chốt kỳ LÃI +' + fmtXu(net) + ' (Thuế NN: ' + fmtXu(tax) + ')!');
    } else {
      // BỊ LỖ: Doanh thu không đủ bù chi phí vận hành -> trừ phần chi phí, MIỄN THUẾ 0 Xu!
      const loss = Math.abs(net);
      if (window.HAN_WALLET) {
        const curXu = window.HAN_WALLET.get ? window.HAN_WALLET.get() : 0;
        const payNow = Math.min(curXu, totalCost);
        if (payNow > 0) window.HAN_WALLET.spend(payNow, 'Bù lỗ & chi phí vận hành ' + venue.short);
      }
      bInfo.totalLoss = (bInfo.totalLoss || 0) + loss;
      bInfo.lastReport = '🔴 BỊ LỖ −' + fmtXu(loss) + ' (Thu ' + fmtXu(rev) + ' − Chi ' + fmtXu(totalCost) + ') · Miễn thuế NN (0 Xu) · ' + eventNote;
      if (manual) toast('📉 ' + venue.short + ' chốt kỳ BỊ LỖ −' + fmtXu(loss) + ' (được miễn thuế Nhà nước 0 Xu)!');
    }
    saveState();
    return { rev, totalCost, net, tax, fined, eventNote };
  }

  /* --- 3C. MODAL NHƯỢNG BỘ CÔNG VIỆC TỪ BOT · KHAI BÁO NHÀ NƯỚC · NỘP THUẾ · LÃI/LỖ --- */
  function openBusinessModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'han_business';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const totalTaxDue = VENUES.reduce((s, v) => s + ((state.biz[v.id] && state.biz[v.id].taxDue) || 0), 0);

    let html = '<h3><span>🏢 QUẢN LÝ DOANH NGHIỆP · NHƯỢNG BỘ BOT & KHAI BÁO NHÀ NƯỚC</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:8px 10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
      '<span>Ví Xu: <b>' + fmtXu(xu) + '</b> · Thuế NN đã nộp: <b style="color:#7dd3fc">' + fmtXu(state.totalTaxPaid || 0) + '</b></span>' +
      '<span>Thuế NN chờ kê khai/nộp: <b style="color:' + (totalTaxDue > 0 ? '#facc15' : '#4ade80') + '">' + fmtXu(totalTaxDue) + '</b>' +
      (totalTaxDue > 0 ? ' <button id="bizPayAllTax" class="on" style="margin-left:5px">🏛️ Nộp thuế NN</button>' : '') + '</span></div>';

    VENUES.forEach((v) => {
      const b = state.biz[v.id];
      const owned = (b.owner === 'player');
      html += '<div class="card" style="margin-top:6px;padding:9px 10px;border-left:3px solid ' + (owned ? (b.declared ? '#22c55e' : '#f59e0b') : '#64748b') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">' +
        '<div><b>' + esc(v.name) + '</b> ' +
        (owned
          ? (b.declared ? '<span class="badge ok">✅ Đã khai báo NN (' + esc(b.taxCode) + ')</span>' : '<span class="badge no">⚠️ Chưa khai báo NN (dễ bị phạt!)</span>')
          : '<span class="badge">🤖 Bot đang quản lý: ' + esc(b.botMgr) + '</span>') +
        '<div style="font-size:11px;margin-top:3px">Kho: <b>' + (state.stock[v.id] || 0) + '</b> · Chi phí vận hành/kỳ: <b>' + fmtXu(b.opCost) + '</b>' +
        (owned ? (' · Thu kỳ này: <b style="color:#4ade80">' + fmtXu(b.cycleRev || 0) + '</b> · Tổng Lãi: <b>' + fmtXu(b.totalProfit || 0) + '</b> · Tổng Lỗ: <b style="color:#f87171">' + fmtXu(b.totalLoss || 0) + '</b>') : '') +
        '</div>' +
        (b.lastReport ? '<div style="font-size:11px;margin-top:3px;color:#fde047">' + esc(b.lastReport) + '</div>' : '') +
        '</div>' +
        '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
        (!owned
          ? '<button class="on bizTakeover" data-id="' + v.id + '">✍️ Ký Giấy Nhượng Bộ từ Bot (' + fmtXu(b.handoverFee) + ')</button>'
          : (!b.declared ? '<button class="on bizDeclare" data-id="' + v.id + '">🏛️ Khai báo Nhà nước (15 Xu)</button>' : '') +
            '<button class="bizSettle" data-id="' + v.id + '">📊 Chốt kỳ (Lãi/Lỗ)</button>' +
            '<button class="bizRestock" data-id="' + v.id + '">🚛 Nhập hàng</button>' +
            '<button class="bizReturn" data-id="' + v.id + '">🔄 Trả lại Bot</button>') +
        '</div></div></div>';
    });

    if (state.handoverPapers && state.handoverPapers.length) {
      html += '<div class="card" style="margin-top:6px;padding:8px 10px"><b>📜 Giấy Nhượng Bộ & Bàn Giao đã ký (' + state.handoverPapers.length + ')</b>' +
        state.handoverPapers.slice(0, 4).map((p) => '<div style="font-size:11px;margin-top:3px">• ' + esc(p) + '</div>').join('') + '</div>';
    }

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();

    const payTaxBtn = boxEl.querySelector('#bizPayAllTax');
    if (payTaxBtn) {
      payTaxBtn.onclick = () => {
        if (totalTaxDue <= 0) return;
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(totalTaxDue, 'Nộp thuế kinh doanh cho Nhà nước')) return;
        VENUES.forEach((v) => { if (state.biz[v.id]) state.biz[v.id].taxDue = 0; });
        state.totalTaxPaid = (state.totalTaxPaid || 0) + totalTaxDue;
        saveState();
        snd(840, 0.12, 'triangle', 0.08);
        toast('🏛️ Đã kê khai & nộp đủ ' + fmtXu(totalTaxDue) + ' thuế kinh doanh vào Ngân sách Nhà nước!');
        openBusinessModal();
      };
    }

    boxEl.querySelectorAll('.bizTakeover').forEach((btn) => {
      btn.onclick = () => {
        const v = VENUES.find((x) => x.id === btn.dataset.id);
        const b = v && state.biz[v.id];
        if (!v || !b) return;
        const signer = (prompt('GIẤY NHƯỢNG BỘ CÔNG VIỆC\nBên bàn giao: ' + b.botMgr + ' (Bot)\nCơ sở: ' + v.name + '\nPhí ký nhượng bộ: ' + fmtXu(b.handoverFee) + '\n\nNhập tên của bạn để ký nhận quyền điều hành:', 'Trương Văn Gia Huy') || '').trim();
        if (!signer) return;
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(b.handoverFee, 'Ký giấy nhượng bộ từ Bot: ' + v.short)) return;
        b.owner = 'player';
        b.declared = false;
        b.cycleRev = 0;
        b.lastReport = '✍️ Đã ký Giấy Nhượng Bộ với ' + b.botMgr + '. Nhớ bấm "Khai báo Nhà nước" để hoạt động hợp pháp!';
        state.handoverPapers.unshift(b.botMgr + ' đã ký nhượng bộ ' + v.name + ' cho ' + signer + ' (' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ')');
        state.handoverPapers = state.handoverPapers.slice(0, 12);
        saveState();
        snd(780, 0.14, 'triangle', 0.09);
        toast('✍️ ' + b.botMgr + ' đã ký Giấy Nhượng Bộ ' + v.short + ' cho bạn! Hãy khai báo với Nhà nước ngay nhé!');
        openBusinessModal();
      };
    });

    boxEl.querySelectorAll('.bizDeclare').forEach((btn) => {
      btn.onclick = () => {
        const v = VENUES.find((x) => x.id === btn.dataset.id);
        const b = v && state.biz[v.id];
        if (!v || !b) return;
        if (window.HAN_CIVIC && window.HAN_CIVIC.getDocs && !window.HAN_CIVIC.getDocs().citizenId) {
          return toast('🪪 Cần có Thẻ Công dân (Hành chính) mới được khai báo kinh doanh với Nhà nước!');
        }
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(15, 'Lệ phí khai báo Nhà nước & cấp MST: ' + v.short)) return;
        b.declared = true;
        b.taxCode = 'MST-43-' + v.id.toUpperCase() + '-2027';
        b.lastReport = '🏛️ Đã khai báo Nhà nước thành công (' + b.taxCode + '). Miễn thuế khi lỗ, nộp 10% khi có lãi!';
        saveState();
        snd(880, 0.14, 'triangle', 0.09);
        toast('🏛️ Đã khai báo ' + v.short + ' với Nhà nước! Cấp mã số thuế: ' + b.taxCode);
        openBusinessModal();
      };
    });

    boxEl.querySelectorAll('.bizSettle').forEach((btn) => {
      btn.onclick = () => { settleBusinessCycle(btn.dataset.id, true); openBusinessModal(); };
    });
    boxEl.querySelectorAll('.bizRestock').forEach((btn) => {
      btn.onclick = () => openSupplyModal(btn.dataset.id);
    });
    boxEl.querySelectorAll('.bizReturn').forEach((btn) => {
      btn.onclick = () => {
        const v = VENUES.find((x) => x.id === btn.dataset.id);
        const b = v && state.biz[v.id];
        if (!v || !b) return;
        const refund = Math.round(b.handoverFee * 0.5);
        b.owner = 'bot';
        b.declared = false;
        b.cycleRev = 0;
        b.lastReport = '🔄 Đã bàn giao lại quyền vận hành cho ' + b.botMgr + ' (hoàn 50% cọc: +' + fmtXu(refund) + ').';
        if (window.HAN_WALLET) window.HAN_WALLET.add(refund, 'Hoàn cọc bàn giao lại ' + v.short + ' cho Bot');
        saveState();
        toast('🔄 Đã ký trả lại ' + v.short + ' cho ' + b.botMgr + ' (hoàn +' + fmtXu(refund) + ')!');
        openBusinessModal();
      };
    });
  }

  /* --- 4. ĐỒ HỌA 2.5D: RẠP CHIẾU PHIM · KHO ĐẦU MỐI · XE CONTAINER · XE ĐÔNG LẠNH · XE SHOPI --- */
  function registerCommerceKindsAndMaps() {
    if (typeof KIND !== 'undefined') {
      if (!KIND.han_cinema_bld) {
        KIND.han_cinema_bld = {
          w: 192, h: 154, col: [88, 28], sh: 44, lt: [0, -56, 106, 0.65],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(14, 58, 170, 92);
            // Mặt tiền Rạp chiếu phim màu đỏ đô + đen sang trọng
            box(g, 10, 44, 172, 104, '#1e1b4b', '#0f172a');
            box(g, 14, 52, 164, 92, '#7f1d1d', '#450a0a');
            // Mái hộp đèn Marquee IMAX 4K rực sáng
            box(g, 6, 16, 180, 30, '#0f172a', '#facc15');
            g.fillStyle = '#fde047'; g.font = "bold 9.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('★ HÂN CINEMA · IMAX 4K ★', 96, 34);
            // Dãy bóng đèn viền marquee
            for (let lx = 12; lx <= 180; lx += 12) {
              g.fillStyle = (lx % 24 === 0) ? '#fde047' : '#f97316';
              g.fillRect(lx, 18, 3, 3); g.fillRect(lx, 41, 3, 3);
            }
            // 2 Poster phim lớn hai bên + thảm đỏ cửa chính
            box(g, 22, 64, 34, 48, '#0284c7', '#facc15');
            box(g, 136, 64, 34, 48, '#9333ea', '#facc15');
            box(g, 72, 86, 48, 60, '#0f172a', '#facc15');
            box(g, 76, 90, 40, 52, '#bae6fd', '#0284c7');
            g.fillStyle = '#dc2626'; g.fillRect(72, 142, 48, 8); // thảm đỏ
          }
        };
      }
      if (!KIND.supply_depot_bld) {
        KIND.supply_depot_bld = {
          w: 184, h: 146, col: [84, 26], sh: 40, lt: [0, -50, 96, 0.56],
          act: 'open_supply_hub', lab: 'Kho Đầu Mối Nguyên Liệu & Bãi Xe Container · Đặt hàng & Ký nhận [E]',
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(14, 54, 162, 88);
            box(g, 10, 44, 164, 96, '#cbd5e1', '#334155');
            box(g, 6, 20, 172, 26, '#0f766e', '#042f2e');
            g.fillStyle = '#fde047'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('KHO NGUYÊN LIỆU · CONTAINER', 92, 36);
            // 2 Thùng container xếp tại bãi kho (đỏ & xanh dương)
            box(g, 18, 62, 64, 32, '#dc2626', '#7f1d1d');
            box(g, 102, 62, 64, 32, '#1d4ed8', '#1e3a8a');
            // Cửa kho xuất hàng lớn
            box(g, 66, 100, 52, 40, '#334155', '#0f172a');
            for (let y = 106; y < 138; y += 6) { g.fillStyle = '#64748b'; g.fillRect(68, y, 48, 2); }
          }
        };
      }
      if (!KIND.cin_ticket_desk) {
        KIND.cin_ticket_desk = {
          w: 92, h: 48, col: [42, 14], sh: 20,
          act: 'open_cinema_modal', lab: 'Quầy Vé & Bắp Nước Hân Cinema · Xem Lịch phim & Doanh thu [E]',
          d(g) {
            box(g, 4, 14, 84, 30, '#7f1d1d', '#450a0a');
            box(g, 10, 6, 26, 14, '#0f172a', '#facc15');
            g.fillStyle = '#fde047'; g.fillRect(14, 9, 18, 8);
            // Máy nổ bắp rang bơ màu vàng
            box(g, 52, 4, 24, 18, '#dc2626', '#450a0a');
            g.fillStyle = '#fef08a'; g.fillRect(55, 7, 18, 10);
          }
        };
      }
      if (!KIND.cin_screen) {
        KIND.cin_screen = {
          w: 220, h: 42, col: [104, 12], sh: 16,
          act: 'open_cinema_modal', lab: 'Màn hình IMAX 4K · Xem phim đang chiếu [E]',
          d(g) {
            box(g, 4, 4, 212, 34, '#0f172a', '#facc15');
            const gr = g.createLinearGradient(8, 8, 212, 34);
            gr.addColorStop(0, '#38bdf8'); gr.addColorStop(0.5, '#a855f7'); gr.addColorStop(1, '#f97316');
            g.fillStyle = gr; g.fillRect(8, 8, 204, 26);
          }
        };
      }
      if (!KIND.cin_seat_row) {
        KIND.cin_seat_row = {
          w: 84, h: 24, col: [38, 8], sh: 10,
          d(g) {
            box(g, 2, 4, 80, 9, '#991b1b', '#450a0a');
            box(g, 2, 13, 80, 9, '#dc2626', '#450a0a');
            for (let x = 18; x < 80; x += 16) { g.fillStyle = '#450a0a'; g.fillRect(x, 4, 1, 18); }
          }
        };
      }
    }

    if (typeof MAPS !== 'undefined' && !MAPS.han_cinema) {
      MAPS.han_cinema = {
        n: 'Rạp Chiếu Phim Hân Cinema IMAX 4K', w: 26, h: 18, sp: [13, 15.2], rk: null, base: 'h',
        fill: [['o', 1, 3, 24, 13], ['c', 11, 8, 4, 8], ['u', 11, 16, 4, 2]],
        obj: [
          ['cin_screen', 13.0, 4.8],
          ['cin_seat_row', 7.8, 8.2],  ['cin_seat_row', 18.2, 8.2],
          ['cin_seat_row', 7.8, 10.4], ['cin_seat_row', 18.2, 10.4],
          ['cin_seat_row', 7.8, 12.6], ['cin_seat_row', 18.2, 12.6],
          ['cin_ticket_desk', 5.2, 14.8],
          ['table', 20.6, 14.8], ['chair', 19.5, 15.0], ['chair', 21.7, 15.0],
          ['plant', 2.0, 5.2], ['plant', 24.0, 5.2]
        ],
        door: [[11, 16.4, 4, 1.6, 'city', CINEMA_TX, CINEMA_TY + 2.5, 'Ra sảnh Rạp Chiếu Phim']],
        npc: [
          { n: 'Quản lý Rạp Phim Ngân', x: 5.2 * TS, y: 13.6 * TS, dir: 0, hair: '#451a03', shirt: '#dc2626', pants: '#0f172a', say: ['Chào mừng đến Hân Cinema IMAX! Buổi tối và cuối tuần cực kỳ đông cặp đôi, gia đình và cả Chủ tịch ghé xem phim! Bấm [E] mua vé hoặc xem doanh thu nhé!'] }
        ]
      };
    }

    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      const addZ = (id, tx, ty, l, s, gp, col, d) => {
        if (WMAP._z.some((z) => z.id === id)) return;
        const x = tx / GEO.W * 380, y = ty / GEO.H * 240;
        WMAP._z.push({ id, open: 1, to: ['city', tx, ty + 2.5], l, s, gp, tx, ty, col, d, x, y, hv: 0, rc: [x - 20, y - 16, 40, 32] });
      };
      addZ('han_cinema', CINEMA_TX, CINEMA_TY, 'Rạp Chiếu Phim Hân Cinema IMAX', '🎬 Rạp Phim', 'Khu Giải trí', '#b91c1c', 'Rạp chiếu phim IMAX 4K đông khách buổi tối & cuối tuần, bán vé & bắp nước.');
      addZ('supply_depot', DEPOT_TX, DEPOT_TY, 'Kho Đầu Mối Nguyên Liệu & Bãi Container', '🚛 Kho Container', 'Khu Công nghiệp', '#0f766e', 'Đặt mua nguyên liệu cho Nhà máy Chip, Nhà hàng, Khách sạn, Café, Rạp phim & ký nhận xe Container/Đông lạnh.');
    }
  }

  function placeCommerceOnCity(m) {
    if (!m || m.id !== 'city') return;
    const put = (k, tx, ty, toMap, lbl) => {
      if (!KIND[k]) return;
      if (!m.objs.some((o) => o.k === k)) {
        const K = KIND[k];
        const ob = { k, x: (tx + 0.5) * TS, y: (ty + 1) * TS, o: {}, w: K.w, h: K.h };
        m.objs.push(ob);
        m.sol.push([ob.x - K.col[0], ob.y - K.col[1], ob.x + K.col[0], ob.y]);
        if (K.lt) m.lights.push({ x: ob.x + K.lt[0], y: ob.y + K.lt[1], r: K.lt[2], a: K.lt[3] });
      }
      if (toMap && Array.isArray(MAPS.city && MAPS.city.door) && !MAPS.city.door.some((d) => d[4] === toMap)) {
        MAPS.city.door.push([tx - 1, ty + 0.6, 3, 1.4, toMap, 13, 14.8, lbl]);
      }
    };
    put('han_cinema_bld', CINEMA_TX, CINEMA_TY, 'han_cinema', 'Vào Rạp Chiếu Phim Hân Cinema');
    put('supply_depot_bld', DEPOT_TX, DEPOT_TY, null, null);
    syncDynamicCollisions();
  }

  /* --- 5. MODAL RẠP CHIẾU PHIM (LỊCH CHIẾU THEO GIỜ/THỨ · MUA VÉ · DOANH THU BOT) --- */
  const MOVIES = [
    { id: 'm1', title: 'Đế Chế Bán Dẫn 2027 (IMAX 4K)', price: 35, slots: '10:00 · 14:30 · 19:30 · 21:30' },
    { id: 'm2', title: 'Siêu Xe V12 Trên Phố Biển',     price: 30, slots: '11:30 · 16:00 · 20:00 · 22:00' },
    { id: 'm3', title: 'Thám Tử & Bí Ẩn Đảo Đom Đóm',  price: 28, slots: '09:30 · 15:00 · 18:30 · 20:45' },
    { id: 'm4', title: 'Tết Sum Vầy Hội An (Gia đình)', price: 25, slots: '13:00 · 17:30 · 19:00 · 21:00' }
  ];

  function openCinemaModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'han_cinema';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const clk = getClockInfo();
    const mult = getCrowdMultiplier('cinema');
    let html = '<h3><span>🎬 RẠP CHIẾU PHIM HÂN CINEMA IMAX 4K</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:8px 10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
      '<span>🕒 ' + esc(clk.dayName) + ' (' + Math.floor(clk.hr) + 'h) · Mật độ khách: <b style="color:#fde047">×' + mult.toFixed(1) + (mult >= 2 ? ' 🔥 Rất đông!' : '') + '</b></span>' +
      '<span>Kho bắp/nước: <b>' + (state.stock.cinema || 0) + '</b> · Doanh thu bot: <b style="color:#4ade80">' + fmtXu(state.revByVenue.cinema || 0) + '</b></span></div>';

    MOVIES.forEach((mv) => {
      html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<div><b>🎥 ' + esc(mv.title) + '</b><div style="font-size:11px;color:#7dd3fc">Suất chiếu: ' + esc(mv.slots) + '</div></div>' +
        '<button class="on cinBuy" data-id="' + mv.id + '">🎟️ Mua vé ' + fmtXu(mv.price) + '</button></div>';
    });
    html += '<div class="card" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' +
      '<button id="cinPopcorn" class="on">🍿 Mua Combo Bắp + Nước (18 Xu)</button>' +
      '<button id="cinRestock">🚛 Nhập nguyên liệu cho Rạp Phim</button></div>';

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelectorAll('.cinBuy').forEach((b) => {
      b.onclick = () => {
        const mv = MOVIES.find((x) => x.id === b.dataset.id);
        if (!mv) return;
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(mv.price, 'Mua vé xem phim: ' + mv.title)) return;
        if (window.HAN_VITAL && typeof window.HAN_VITAL.addMood === 'function') window.HAN_VITAL.addMood(25);
        snd(760, 0.12, 'triangle', 0.08);
        toast('🎬 Chúc bạn xem "' + mv.title + '" cực đã (+25 Tâm trạng)!');
        openCinemaModal();
      };
    });
    boxEl.querySelector('#cinPopcorn').onclick = () => {
      if (window.HAN_WALLET && !window.HAN_WALLET.spend(18, 'Mua Combo Bắp nước Rạp Phim')) return;
      toast('🍿 Đã mua Combo Bắp phô mai + Nước ngọt IMAX (−18 Xu)!');
      openCinemaModal();
    };
    boxEl.querySelector('#cinRestock').onclick = () => openSupplyModal('cinema');
  }

  /* --- 6. MODAL NHẬP NGUYÊN LIỆU · XE CONTAINER / ĐÔNG LẠNH / SHOPI · CHỦ TỊCH / QUẢN LÝ KÝ NHẬN --- */
  let curSupVenue = 'chip';
  function openSupplyModal(vId) {
    curSupVenue = vId || curSupVenue || 'chip';
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'supply_chain';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const v = VENUES.find((x) => x.id === curSupVenue) || VENUES[0];
    const pending = state.pendingDeliveries || [];

    let html = '<h3><span>🚛 NHẬP NGUYÊN LIỆU · CONTAINER · ĐÔNG LẠNH · KÝ NHẬN</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:7px 10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
      '<span>Ví Xu: <b>' + fmtXu(xu) + '</b> · Tổng chi nguyên liệu: <b style="color:#f87171">' + fmtXu(state.totalSupplySpend || 0) + '</b></span>' +
      '<span>Doanh thu Bot Khách: <b style="color:#4ade80">+' + fmtXu(Object.values(state.revByVenue).reduce((a, b) => a + b, 0)) + '</b> (' + state.totalBotSales + ' lượt mua)</span></div>' +
      '<div class="tabs">' +
      VENUES.map((vn) => '<button class="supTab ' + (vn.id === curSupVenue ? 'on' : '') + '" data-id="' + vn.id + '">' + esc(vn.short) + ' (Kho: ' + (state.stock[vn.id] || 0) + ')</button>').join('') +
      '</div>';

    // Danh sách nguyên liệu cho cơ sở đang chọn
    html += '<div class="card" style="margin-top:6px;padding:9px 10px"><b>📦 Đặt mua nguyên liệu cho: ' + esc(v.name) + '</b>' +
      '<div style="font-size:11px;opacity:.85;margin-top:2px">≥ 50 thùng: <b>🚛 Xe Container 40ft</b> (Ship 35 Xu) · 15–49 thùng: <b>🚚 Xe Đông Lạnh</b> (Ship 18 Xu) · &lt; 15 thùng: <b>🛵 Shopi</b> (Ship 8 Xu)</div>';
    v.mats.forEach((mt, idx) => {
      html += '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-top:7px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)">' +
        '<div><b>' + esc(mt.name) + '</b> <span style="font-size:11px;color:#fde047">(' + mt.unitPrice + ' Xu/đơn vị)</span></div>' +
        '<div style="display:flex;gap:4px;flex-wrap:wrap">' +
        '<button class="supOrder" data-m="' + idx + '" data-q="10">🛵 10 (' + (mt.unitPrice * 10 + 8) + ' Xu)</button>' +
        '<button class="supOrder" data-m="' + idx + '" data-q="25">🚚 25 (' + (mt.unitPrice * 25 + 18) + ' Xu)</button>' +
        '<button class="on supOrder" data-m="' + idx + '" data-q="60">🚛 60 Container (' + (mt.unitPrice * 60 + 35) + ' Xu)</button>' +
        '</div></div>';
    });
    html += '</div>';

    // Danh sách xe đang chạy / đã tới chờ Người đứng đầu hoặc Quản lý ký nhận
    html += '<div class="card" style="margin-top:6px;padding:9px 10px"><b>✍️ Biên bản giao nhận chờ Chủ tịch / Quản lý ký (' + pending.length + ')</b>';
    if (!pending.length) {
      html += '<div style="font-size:11.5px;opacity:.8;margin-top:4px">Chưa có chuyến xe nào đang giao. Đặt hàng ở trên để gọi Xe Container / Xe Đông Lạnh chạy tới tận nơi!</div>';
    } else {
      pending.forEach((d) => {
        const vehLabel = d.vehicleType === 'container' ? '🚛 Xe Container 40ft' : (d.vehicleType === 'reefer' ? '🚚 Xe Đông Lạnh' : '🛵 Xe Shopi');
        html += '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px;padding:6px 8px;background:rgba(15,23,42,0.55);border-radius:6px;border:1px solid ' + (d.arrived ? '#4ade80' : '#f59e0b') + '">' +
          '<div><b>' + vehLabel + ' → ' + esc(d.venueName) + '</b><div style="font-size:11px">' + esc(d.matName) + ' ×<b>' + d.qty + '</b> · Tổng chi: <b>' + fmtXu(d.totalCost) + '</b> · ' + (d.arrived ? '<b style="color:#4ade80">🟢 ĐÃ TỚI CỬA — CHỜ KÝ NHẬN!</b>' : ('🟡 Đang vận chuyển (' + Math.round(d.progress * 100) + '%)')) + '</div></div>' +
          (d.arrived ? '<button class="on supSign" data-id="' + d.id + '">✍️ Ký nhận & Nhập kho</button>' : '<button class="supFast" data-id="' + d.id + '">⏩ Cho xe tới ngay</button>') +
          '</div>';
      });
    }
    html += '</div>';

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelectorAll('.supTab').forEach((b) => { b.onclick = () => openSupplyModal(b.dataset.id); });

    boxEl.querySelectorAll('.supOrder').forEach((b) => {
      b.onclick = () => {
        const mt = v.mats[Number(b.dataset.m)];
        const qty = Number(b.dataset.q);
        if (!mt || !qty) return;
        const veh = pickDeliveryVehicle(v.id, qty);
        const goodsCost = mt.unitPrice * qty;
        const totalCost = goodsCost + veh.fee;
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(totalCost, 'Nhập nguyên liệu ' + mt.name + ' (' + veh.name + ')')) return;
        state.totalSupplySpend = (state.totalSupplySpend || 0) + totalCost;
        state.pendingDeliveries.unshift({
          id: Date.now() + Math.floor(Math.random() * 999),
          venueId: v.id, venueName: v.short, matName: mt.name, qty, goodsCost, shipFee: veh.fee, totalCost,
          vehicleType: veh.type,
          sx: DEPOT_TX * TS, sy: DEPOT_TY * TS,
          tx: v.tx * TS, ty: (v.ty + 1.4) * TS,
          x: DEPOT_TX * TS, y: DEPOT_TY * TS,
          progress: 0, arrived: false
        });
        saveState();
        snd(640, 0.1, 'triangle', 0.08);
        toast(veh.name + ' đã xuất bến chở ' + qty + ' ' + mt.name + ' tới ' + v.short + ' (Tổng chi ' + fmtXu(totalCost) + ')!');
        openSupplyModal(curSupVenue);
      };
    });

    boxEl.querySelectorAll('.supFast').forEach((b) => {
      b.onclick = () => {
        const d = state.pendingDeliveries.find((x) => String(x.id) === String(b.dataset.id));
        if (d) { d.progress = 1; d.arrived = true; d.x = d.tx; d.y = d.ty; saveState(); openSupplyModal(curSupVenue); }
      };
    });

    boxEl.querySelectorAll('.supSign').forEach((b) => {
      b.onclick = () => {
        const idx = state.pendingDeliveries.findIndex((x) => String(x.id) === String(b.dataset.id));
        if (idx < 0) return;
        const d = state.pendingDeliveries[idx];
        const signer = (prompt('Biên bản giao hàng (' + d.matName + ' ×' + d.qty + '). Nhập tên & chức vụ người ký nhận (Chủ tịch / Giám đốc / Quản lý):', 'Chủ tịch Trương Văn Gia Huy') || '').trim();
        if (!signer) return;
        state.stock[d.venueId] = (state.stock[d.venueId] || 0) + d.qty;
        state.signedCount = (state.signedCount || 0) + 1;
        state.pendingDeliveries.splice(idx, 1);
        saveState();
        snd(880, 0.14, 'triangle', 0.09);
        if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(10, '📦', '#4ade80');
        toast('✍️ ' + signer + ' đã ký nhận thành công +' + d.qty + ' nguyên liệu vào kho ' + d.venueName + '!');
        openSupplyModal(curSupVenue);
      };
    });
  }

  /* --- 7. APP MUA ĐỒ GIAO TẬN NHÀ SHOPIHÂN (CHỌN ĐƠN + TÍNH PHÍ SHIP + GIAO TẬN NƠI) --- */
  const SHOPI_ITEMS = [
    { id: 'sp_pho',   name: '🍜 Phở Bò Đặc Biệt (nóng)',       price: 22, wt: 1 },
    { id: 'sp_cafe',  name: '☕ Combo 2 Ly Cà Phê Sữa Đá',      price: 18, wt: 1 },
    { id: 'sp_sushi', name: '🍱 Set Hải Sản Tươi Sống',        price: 45, wt: 2 },
    { id: 'sp_pop',   name: '🍿 Bắp Phô Mai & 2 Nước IMAX',    price: 24, wt: 1 },
    { id: 'sp_pet',   name: '🦴 Hạt Dinh Dưỡng Thú Cưng (2kg)',price: 30, wt: 2 },
    { id: 'sp_ssd',   name: '💾 Ổ Cứng Di Động HânTech 1TB',   price: 65, wt: 1 },
    { id: 'sp_decor', name: '🪴 Chậu Cây Phong Thủy Để Bàn',   price: 35, wt: 3 },
    { id: 'sp_box',   name: '📦 Thùng Nguyên Liệu Nhanh (+12)',price: 40, wt: 4, addStock: 12 }
  ];

  let shopiCart = {}; // { itemId: qty }
  let shopiDest = 'here'; // 'here' | 'home'

  function openShopiModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'shopi_app';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    let subtotal = 0, totalWt = 0, totalQty = 0;
    Object.entries(shopiCart).forEach(([id, q]) => {
      const it = SHOPI_ITEMS.find((x) => x.id === id);
      if (it && q > 0) { subtotal += it.price * q; totalWt += it.wt * q; totalQty += q; }
    });
    const baseShip = totalQty > 0 ? (8 + Math.min(20, totalWt * 2) + (shopiDest === 'home' ? 4 : 0)) : 0;
    const shipFee = (subtotal >= 150) ? 0 : baseShip;
    const grandTotal = subtotal + shipFee;

    let html = '<h3><span>🛒 SHOPIHÂN — APP MUA ĐỒ GIAO TẬN NHÀ</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:7px 10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
      '<span>Ví Xu: <b>' + fmtXu(xu) + '</b> · Đơn đã nhận: <b>' + (state.shopiOrdersDone || 0) + '</b></span>' +
      '<span>Giao tới: <button id="spDestHere" class="' + (shopiDest === 'here' ? 'on' : '') + '">📍 Chỗ đang đứng</button> <button id="spDestHome" class="' + (shopiDest === 'home' ? 'on' : '') + '">🏠 Nhà riêng</button></span></div>';

    html += '<div style="max-height:220px;overflow-y:auto">';
    SHOPI_ITEMS.forEach((it) => {
      const q = shopiCart[it.id] || 0;
      html += '<div class="card" style="margin-top:5px;padding:7px 10px;display:flex;justify-content:space-between;align-items:center;gap:6px">' +
        '<div><b>' + esc(it.name) + '</b> <span style="color:#fde047;font-size:11.5px">(' + fmtXu(it.price) + ')</span></div>' +
        '<div style="display:flex;align-items:center;gap:5px">' +
        '<button class="spSub" data-id="' + it.id + '">−</button><b>' + q + '</b><button class="on spAdd" data-id="' + it.id + '">+</button></div></div>';
    });
    html += '</div>';

    html += '<div class="card" style="margin-top:6px;padding:9px 10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      '<div>Tiền hàng: <b>' + fmtXu(subtotal) + '</b> · Phí ship: <b style="color:' + (shipFee === 0 && totalQty > 0 ? '#4ade80' : '#fb923c') + '">' + (totalQty === 0 ? '0 Xu' : (shipFee === 0 ? 'MIỄN PHÍ (≥150 Xu)' : fmtXu(shipFee))) + '</b><br>' +
      'Tổng thanh toán: <b style="color:#fde047;font-size:14px">' + fmtXu(grandTotal) + '</b></div>' +
      '<button id="spCheckout" class="on"' + (totalQty === 0 ? ' disabled' : '') + '>🛵 Đặt giao tận nhà ngay</button></div>';

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#spDestHere').onclick = () => { shopiDest = 'here'; openShopiModal(); };
    boxEl.querySelector('#spDestHome').onclick = () => { shopiDest = 'home'; openShopiModal(); };
    boxEl.querySelectorAll('.spAdd').forEach((b) => { b.onclick = () => { shopiCart[b.dataset.id] = (shopiCart[b.dataset.id] || 0) + 1; openShopiModal(); }; });
    boxEl.querySelectorAll('.spSub').forEach((b) => { b.onclick = () => { shopiCart[b.dataset.id] = Math.max(0, (shopiCart[b.dataset.id] || 0) - 1); openShopiModal(); }; });

    boxEl.querySelector('#spCheckout').onclick = () => {
      if (totalQty <= 0) return;
      if (window.HAN_WALLET && !window.HAN_WALLET.spend(grandTotal, 'Đặt ShopiHân (gồm phí ship ' + shipFee + ' Xu)')) return;
      let bonusStock = 0;
      const names = [];
      Object.entries(shopiCart).forEach(([id, q]) => {
        const it = SHOPI_ITEMS.find((x) => x.id === id);
        if (it && q > 0) {
          names.push(it.name + ' ×' + q);
          if (it.addStock) bonusStock += it.addStock * q;
        }
      });
      const px = (typeof ENGINE !== 'undefined' && ENGINE.p) ? ENGINE.p.x : 35 * TS;
      const py = (typeof ENGINE !== 'undefined' && ENGINE.p) ? ENGINE.p.y : 44 * TS;
      state.activeShopiOrders.push({
        id: Date.now(), itemsText: names.join(', '), total: grandTotal, bonusStock,
        x: px + 180, y: py - 40, destX: px, destY: py, arrived: false
      });
      shopiCart = {};
      saveState();
      window.HAN_CIVIC.close();
      snd(720, 0.1, 'triangle', 0.08);
      toast('🛵 Đơn ShopiHân đã xác nhận (Phí ship ' + fmtXu(shipFee) + ')! Shipper đang chạy tới giao tận nơi cho bạn!');
    };
  }

  /* --- 7C. HỆ THỐNG BOT NHÀ NƯỚC & HỌC SINH TOÀN TP · TỐI VỀ NHÀ TRỐNG · CHỦ NHÀ VÀO THÌ DỌN SANG KHÁCH SẠN / CHUNG CƯ --- */
  const DEFAULT_HOME_LOTS = [
    { id: 'house_1', lotNo: 'Lô A-01', name: 'Nhà Ven Sông 01',   tx: 22.0, ty: 54.0, price: 250, occupiedByPlayer: false },
    { id: 'house_2', lotNo: 'Lô A-02', name: 'Nhà Phố Đêm 02',    tx: 38.0, ty: 88.0, price: 300, occupiedByPlayer: false },
    { id: 'house_3', lotNo: 'Lô A-03', name: 'Biệt thự Đông 03',  tx: 94.0, ty: 38.0, price: 480, occupiedByPlayer: false },
    { id: 'house_4', lotNo: 'Lô A-04', name: 'Nhà Vườn Nam 04',   tx: 58.0, ty: 92.0, price: 280, occupiedByPlayer: false },
    { id: 'house_5', lotNo: 'Lô A-05', name: 'Nhà Công nghệ 05',  tx: 74.0, ty: 68.0, price: 360, occupiedByPlayer: false }
  ];
  let HOME_LOTS = DEFAULT_HOME_LOTS.map((h) => Object.assign({}, h));
  const FALLBACK_SHELTERS = [
    { name: '🏨 Khách sạn Phố Đêm',  tx: 32.0, ty: 92.8 },
    { name: '🏢 Chung cư Skyview',    tx: 44.0, ty: 42.0 }
  ];

  // Bot Nhà nước & Bot Học sinh phủ khắp các khu trong thành phố, ban đêm tự về nhà trống (hoặc Khách sạn/Chung cư nếu bị chiếm)
  const CITY_RESIDENT_BOTS = [
    // 6 Bot Nhà nước (Công an, CSGT, Hành chính, Cứu hỏa, Y tế 115, Cảnh sát biển)
    { role: 'gov',     label: '🚔 Bot Công an',    shirt: '#1d4ed8', pants: '#0f172a', hat: '#1e3a8a', homeId: 'house_1', workTx: 40.2, workTy: 28.0 },
    { role: 'gov',     label: '🚦 Bot CSGT',       shirt: '#eab308', pants: '#0f172a', hat: '#facc15', homeId: 'house_1', workTx: 60.0, workTy: 52.0 },
    { role: 'gov',     label: '🏛️ Bot Hành chính', shirt: '#334155', pants: '#0f172a', hat: null,      homeId: 'house_2', workTx: 23.0, workTy: 28.5 },
    { role: 'gov',     label: '🧯 Bot Cứu hỏa',    shirt: '#dc2626', pants: '#1e293b', hat: '#ef4444', homeId: 'house_2', workTx: 45.0, workTy: 30.0 },
    { role: 'gov',     label: '🚑 Bot Y tế 115',   shirt: '#f8fafc', pants: '#0f766e', hat: '#10b981', homeId: 'house_3', workTx: 36.0, workTy: 30.0 },
    { role: 'gov',     label: '⚓ Bot CSB',        shirt: '#0284c7', pants: '#0f172a', hat: '#38bdf8', homeId: 'house_3', workTx: 103.0, workTy: 51.5 },
    // 6 Bot Học sinh (Sân trường, Thư viện, Café, Quảng trường, Rạp phim)
    { role: 'student', label: '🎒 HS Minh',        shirt: '#f8fafc', pants: '#1d4ed8', hat: null,      homeId: 'house_4', workTx: 23.0, workTy: 28.5 },
    { role: 'student', label: '🎒 HS Vy',          shirt: '#fbcfe8', pants: '#1e293b', hat: null,      homeId: 'house_4', workTx: 26.5, workTy: 62.5 },
    { role: 'student', label: '🎒 HS Trung',       shirt: '#e2e8f0', pants: '#0f172a', hat: null,      homeId: 'house_4', workTx: 66.0, workTy: 80.5 },
    { role: 'student', label: '🎒 HS Nam',         shirt: '#bfdbfe', pants: '#1d4ed8', hat: null,      homeId: 'house_5', workTx: 35.0, workTy: 44.0 },
    { role: 'student', label: '🎒 HS Ngân',        shirt: '#fef08a', pants: '#1e293b', hat: null,      homeId: 'house_5', workTx: CINEMA_TX, workTy: CINEMA_TY + 2.5 },
    { role: 'student', label: '🎒 HS Khang',       shirt: '#f8fafc', pants: '#1d4ed8', hat: null,      homeId: 'house_5', workTx: 35.0, workTy: 40.4 }
  ].map((rb, idx) => ({
    id: idx,
    role: rb.role,
    label: rb.label,
    shirt: rb.shirt,
    pants: rb.pants,
    hat: rb.hat,
    homeId: rb.homeId,
    shelterIdx: idx % FALLBACK_SHELTERS.length,
    x: (rb.workTx + ((idx % 3) - 1) * 1.1) * TS,
    y: (rb.workTy + 1.2) * TS,
    workTx: rb.workTx,
    workTy: rb.workTy,
    mode: 'work', // 'work' | 'home' | 'shelter'
    evictedMsgTimer: 0
  }));

  function claimPlayerHouse(houseId) {
    const lot = HOME_LOTS.find((h) => h.id === houseId) || HOME_LOTS[0];
    lot.occupiedByPlayer = true;
    let movedCount = 0;
    for (const rb of CITY_RESIDENT_BOTS) {
      if (rb.homeId === lot.id) {
        const sh = FALLBACK_SHELTERS[rb.shelterIdx % FALLBACK_SHELTERS.length];
        rb.mode = 'shelter';
        rb.evictedMsgTimer = 4.2;
        movedCount++;
      }
    }
    toast('🏠 Bạn đã nhận ' + lot.name + '! ' + movedCount + ' Bot đã tự dọn sang Khách sạn / Chung cư!');
    return movedCount;
  }

  function releasePlayerHouse(houseId) {
    const lot = HOME_LOTS.find((h) => h.id === houseId);
    if (!lot) return;
    lot.occupiedByPlayer = false;
    for (const rb of CITY_RESIDENT_BOTS) {
      if (rb.homeId === lot.id) rb.mode = 'home';
    }
    toast('🔄 Đã trả ' + lot.name + ' — Bot có thể quay lại ở nhà trống vào buổi tối.');
  }

  /* --- 7D. ĐỘI CÔNG AN HÙNG HẬU (12 CHIẾN SĨ CƠ ĐỘNG/CSGT + 3 XE TUẦN TRA CHỚP ĐÈN) & PHIÊN TÒA TRỰC TIẾP --- */
  const COURT_TX = 48.0, COURT_TY = 68.0; // Tòa án Thành phố — gộp với Sàn BĐS & Tòa án (CRT_TX, CRT_TY ở module 19)
  const POLICE_HQ_TX = 40.2, POLICE_HQ_TY = 28.0;

  const POLICE_SQUAD = {
    active: false,
    mode: 'standby', // 'standby' | 'patrol' | 'surround' | 'court_guard'
    targetName: '',
    targetTx: COURT_TX,
    targetTy: COURT_TY,
    officers: [],
    cars: []
  };

  const LIVE_COURT = {
    active: false,
    caseTitle: '',
    defendant: '',
    charges: '',
    verdict: ''
  };

  function deployPoliceSquad(mode, targetName, tx, ty, count) {
    const n = Math.max(4, Math.min(16, Number(count) || 12));
    POLICE_SQUAD.active = (mode !== 'standby');
    POLICE_SQUAD.mode = mode || 'patrol';
    POLICE_SQUAD.targetName = targetName || '';
    const pTx = (typeof ENGINE !== 'undefined' && ENGINE.p) ? (ENGINE.p.x / TS) : COURT_TX;
    const pTy = (typeof ENGINE !== 'undefined' && ENGINE.p) ? (ENGINE.p.y / TS) : COURT_TY;
    POLICE_SQUAD.targetTx = Number.isFinite(Number(tx)) ? Number(tx) : (mode === 'surround' ? pTx : COURT_TX);
    POLICE_SQUAD.targetTy = Number.isFinite(Number(ty)) ? Number(ty) : (mode === 'surround' ? pTy : COURT_TY);

    if (!POLICE_SQUAD.active) {
      POLICE_SQUAD.officers = [];
      POLICE_SQUAD.cars = [];
      toast('🏠 Đội Công an đã thu quân về Đồn!');
      return;
    }

    const roles = ['🚔 CSCĐ', '🛡️ Đặc nhiệm', '👮 Công an', '🚦 CSGT'];
    POLICE_SQUAD.officers = Array.from({ length: n }, (_, i) => {
      const ang = (i / n) * Math.PI * 2;
      const rad = mode === 'court_guard' ? 2.8 : (mode === 'surround' ? 2.2 : 6.0);
      return {
        id: i,
        label: roles[i % roles.length] + ' #' + (i + 1),
        shirt: i % 3 === 0 ? '#0f172a' : (i % 3 === 1 ? '#1d4ed8' : '#1e3a8a'),
        pants: '#020617',
        hat: i % 2 === 0 ? '#2563eb' : '#ef4444',
        x: (POLICE_HQ_TX + ((i % 4) - 1.5)) * TS,
        y: (POLICE_HQ_TY + Math.floor(i / 4)) * TS,
        ang,
        rad,
        phase: i * 0.85
      };
    });

    POLICE_SQUAD.cars = Array.from({ length: 3 }, (_, i) => ({
      id: i,
      x: (POLICE_HQ_TX + (i - 1) * 2.5) * TS,
      y: (POLICE_HQ_TY + 2.0) * TS,
      ang: 0,
      phase: i * 2.1
    }));

    snd(620, 0.16, 'sawtooth', 0.08);
    setTimeout(() => snd(820, 0.16, 'sawtooth', 0.08), 180);
    const modeLabel = mode === 'surround' ? ('Vây bắt & Áp giải ' + (targetName || 'đối tượng'))
      : (mode === 'court_guard' ? 'Bảo vệ Phiên Tòa Trực Tiếp' : 'Tuần tra Hùng hậu Toàn Thành phố');
    toast('🚨 ĐÃ ĐIỀU ĐỘNG ' + n + ' CÔNG AN + 3 XE TUẦN TRA: ' + modeLabel + '!');
  }

  function drawPoliceCar(g, car, nowSec) {
    g.save();
    g.translate(rnd(car.x), rnd(car.y));
    g.rotate(car.ang || 0);
    g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(-22, -10, 46, 22);
    box(g, -22, -10, 44, 20, '#f8fafc', '#0f172a');
    g.fillStyle = '#1d4ed8'; g.fillRect(-20, -2, 40, 4); // sọc xanh công an
    g.fillStyle = '#bae6fd'; g.fillRect(8, -7, 8, 14); // kính lái
    // Đèn còi chớp xanh - đỏ liên tục
    const flash = Math.floor(nowSec * 8) % 2 === 0;
    g.fillStyle = flash ? '#ef4444' : '#3b82f6'; g.fillRect(-4, -8, 5, 7);
    g.fillStyle = flash ? '#3b82f6' : '#ef4444'; g.fillRect(-4, 1, 5, 7);
    g.restore();
  }

  function drawPoliceOfficer(g, of, nowSec) {
    const x = rnd(of.x), y = rnd(of.y);
    g.save();
    g.fillStyle = 'rgba(15,23,42,0.28)';
    g.beginPath(); g.ellipse(x, y + 2, 8, 3.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = of.pants; g.fillRect(x - 4, y - 6, 8, 7);
    g.fillStyle = of.shirt; g.fillRect(x - 5, y - 15, 10, 10);
    // Khiên / Dùi cui cơ động
    g.fillStyle = '#38bdf8'; g.fillRect(x + 5, y - 14, 3, 9);
    g.fillStyle = '#fed7aa'; g.fillRect(x - 4, y - 22, 8, 7);
    g.fillStyle = of.hat; g.fillRect(x - 5, y - 25, 10, 3);
    // Chấm đèn xanh/đỏ nhỏ trên mũ
    g.fillStyle = (Math.floor(nowSec * 6 + of.id) % 2 === 0) ? '#ef4444' : '#38bdf8';
    g.fillRect(x - 1, y - 26, 2, 2);
    g.font = "bold 7px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
    g.fillStyle = 'rgba(15,23,42,0.82)'; g.fillRect(x - 28, y - 36, 56, 10);
    g.fillStyle = '#93c5fd'; g.fillText(of.label, x, y - 28.5);
    g.restore();
  }

  function showLiveCourtOverlay(show, info) {
    let ov = document.getElementById('hanLiveCourtBanner');
    if (!show) { if (ov) ov.style.display = 'none'; return; }
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'hanLiveCourtBanner';
      ov.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9990;background:linear-gradient(135deg,rgba(127,29,29,0.94),rgba(15,23,42,0.94));color:#fff;padding:10px 18px;border-radius:16px;border:1.5px solid #facc15;box-shadow:0 12px 32px rgba(0,0,0,0.45);font-family:Segoe UI,sans-serif;max-width:92vw;text-align:center';
      document.body.appendChild(ov);
    }
    ov.innerHTML = '<div style="font-weight:800;color:#fde047;font-size:13px">⚖️ PHIÊN TÒA TRỰC TIẾP ĐANG DIỄN RA — ' + esc(info.caseTitle || 'Xét xử công khai') + '</div>' +
      '<div style="font-size:12px;margin-top:3px">Bị cáo: <b>@' + esc(info.defendant || 'công dân') + '</b> · Cáo buộc: ' + esc(info.charges || 'Vi phạm luật TP') + (info.verdict ? (' · <b style="color:#4ade80">PHÁN QUYẾT: ' + esc(info.verdict) + '</b>') : '') + '</div>';
    ov.style.display = 'block';
  }

  function drawResidentBot(g, rb) {
    const x = rnd(rb.x), y = rnd(rb.y);
    g.save();
    g.fillStyle = 'rgba(15,23,42,0.25)';
    g.beginPath(); g.ellipse(x, y + 2, 8, 3.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = rb.pants; g.fillRect(x - 4, y - 6, 8, 7);
    g.fillStyle = rb.shirt; g.fillRect(x - 5, y - 15, 10, 10);
    g.fillStyle = '#fed7aa'; g.fillRect(x - 4, y - 22, 8, 7);
    if (rb.hat) { g.fillStyle = rb.hat; g.fillRect(x - 5, y - 24, 10, 3); }
    g.font = "bold 7.2px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
    g.fillStyle = 'rgba(15,23,42,0.75)'; g.fillRect(x - 30, y - 34, 60, 10);
    g.fillStyle = rb.role === 'gov' ? '#7dd3fc' : '#fef08a';
    g.fillText(rb.label, x, y - 26.5);
    if (rb.evictedMsgTimer > 0) {
      g.fillStyle = '#fb923c'; g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif";
      g.fillText('Dọn sang KS/CC!', x, y - 38);
    }
    g.restore();
  }

  /* --- 7B. ĐƯỜNG NHỰA & VỈA HÈ NỐI CỐ ĐỊNH TỚI 13 CÔNG TRÌNH MỚI · 8 BOT PHỤC VỤ · 6 BOT SHIPPER GIAO HÀNG AI --- */
  // Danh sách sân gạch & đường nhựa nối thẳng từ cửa các công trình mới ra trục đường chính (tọa độ tile)
  const MAP_STUDIO_KEY = 'han_admin_map_studio_v1';
  const WORLD_TELE_KEY = 'han_world_telemetry_v1';

  const DEFAULT_CONNECTOR_ROADS = [
    { id: 'rd_2',  name: 'Nhà máy Chip',      tx: 66.0, ty: 79.4, toX: 66.0, toY: 84.0, style: 'asphalt', width: 28 },
    { id: 'rd_3',  name: 'Kho Container',     tx: DEPOT_TX, ty: DEPOT_TY + 1.4, toX: DEPOT_TX, toY: 78.0, style: 'asphalt', width: 28 },
    { id: 'rd_4',  name: 'Bưu điện Shipper',  tx: 50.5, ty: 87.2, toX: 50.5, toY: 91.0, style: 'asphalt', width: 28 },
    { id: 'rd_7',  name: 'Thú y & Spa',       tx: 46.2, ty: 57.8, toX: 46.2, toY: 61.0, style: 'asphalt', width: 28 },
    { id: 'rd_8',  name: 'Nhà thờ Lớn',       tx: 14.0, ty: 45.2, toX: 19.0, toY: 45.2, style: 'brick',   width: 26 },
    { id: 'rd_10', name: 'NT Nhân dân',       tx: 86.0, ty: 19.2, toX: 86.0, toY: 24.0, style: 'brick',   width: 24 },
    { id: 'rd_11', name: 'NT Liệt sĩ',        tx: 98.0, ty: 19.2, toX: 86.0, toY: 24.0, style: 'brick',   width: 24 }
  ];

  let CONNECTOR_ROADS = DEFAULT_CONNECTOR_ROADS.map((r) => Object.assign({}, r));
  let ADMIN_CUSTOM_ZONES = [];   // { id, name, icon, tx, ty, col, group }
  let ADMIN_CUSTOM_HOUSES = [];  // { id, lotNo, name, tx, ty, price, col, occupiedByPlayer }
  let ADMIN_CLONED_BLDS = [];    // { id, sourceKind, name, tx, ty, botCount, col }
  let CLONED_BOTS = [];          // Bot đi kèm các tòa nhà được Admin nhân đôi
  let ADMIN_RESTRICTED_ZONES = []; // { id, name, tx, ty, radius }

  function syncDynamicCollisions() {
    if (typeof ENGINE === 'undefined' || !ENGINE.m || ENGINE.m.id !== 'city' || !Array.isArray(ENGINE.m.sol)) return;
    // Xóa khung va chạm động cũ trước khi dựng lại
    ENGINE.m.sol = ENGINE.m.sol.filter((s) => !s._dynAdmin);
    const addBoxSol = (x1, y1, x2, y2) => {
      const rec = [x1, y1, x2, y2];
      rec._dynAdmin = true;
      ENGINE.m.sol.push(rec);
    };
    HOME_LOTS.forEach((h) => {
      if (!h.isCustomHouse) return;
      const hx = ((Number(h.tx) || 0) + 0.5) * TS, hy = ((Number(h.ty) || 0) + 0.5) * TS;
      addBoxSol(hx - 42, hy - 34, hx + 42, hy + 10);
    });
    ADMIN_CLONED_BLDS.forEach((cb) => {
      const bx = ((Number(cb.tx) || 0) + 0.5) * TS, by = ((Number(cb.ty) || 0) + 0.5) * TS;
      addBoxSol(bx - 60, by - 52, bx + 60, by + 12);
    });
    ADMIN_CUSTOM_ZONES.forEach((z) => {
      const zx = ((Number(z.tx) || 0) + 0.5) * TS, zy = ((Number(z.ty) || 0) + 0.5) * TS;
      addBoxSol(zx - 52, zy - 40, zx + 52, zy + 10);
    });
  }

  function rebuildClonedBotsAndLots() {
    // 1. Gộp 5 căn nhà gốc + nhà/số lô mới do Admin tạo (giữ nguyên trạng thái occupiedByPlayer)
    const prevOcc = {};
    HOME_LOTS.forEach((h) => { prevOcc[h.id] = !!h.occupiedByPlayer; });
    HOME_LOTS = DEFAULT_HOME_LOTS.map((h) => Object.assign({}, h, { occupiedByPlayer: !!prevOcc[h.id] }));
    ADMIN_CUSTOM_HOUSES.forEach((ch) => {
      const hid = ch.id || ('lot_' + String(ch.lotNo || 'new').replace(/[^a-zA-Z0-9]/g, ''));
      HOME_LOTS.push({
        id: hid,
        lotNo: ch.lotNo || 'Lô Mới',
        name: ch.name || ('Nhà ' + (ch.lotNo || 'Mới')),
        tx: Number(ch.tx) || 50,
        ty: Number(ch.ty) || 50,
        price: Number(ch.price) || 300,
        col: ch.col || '#0ea5e9',
        isCustomHouse: true,
        occupiedByPlayer: (ch.occupiedByPlayer != null) ? !!ch.occupiedByPlayer : !!prevOcc[hid]
      });
    });

    // 2. Tạo đội Bot riêng cho mỗi tòa nhà được Admin nhân đôi (1 nửa Phục vụ, 1 nửa Khách hàng)
    CLONED_BOTS = [];
    ADMIN_CLONED_BLDS.forEach((cb, cIdx) => {
      const cnt = Math.max(0, Math.min(10, Number(cb.botCount) || 3));
      const baseTx = Number(cb.tx) || 50;
      const baseTy = (Number(cb.ty) || 50) + 1.8;
      for (let i = 0; i < cnt; i++) {
        const isStaff = (i % 2 === 0);
        CLONED_BOTS.push({
          id: 'cb_' + cIdx + '_' + i,
          cloneId: cb.id,
          bldName: cb.name || 'Chi nhánh mới',
          role: isStaff ? 'staff' : 'customer',
          label: isStaff ? ('🧑‍💼 NV ' + String(cb.name || 'CN').slice(0, 10)) : ('🛍️ Khách #' + (i + 1)),
          shirt: isStaff ? (cb.col || '#0ea5e9') : '#f97316',
          pants: '#0f172a',
          bx: (baseTx + ((i % 3) - 1) * 1.6) * TS,
          by: (baseTy + Math.floor(i / 3) * 1.1) * TS,
          x: (baseTx + ((i % 3) - 1) * 1.6) * TS,
          y: (baseTy + Math.floor(i / 3) * 1.1) * TS,
          phase: cIdx * 1.7 + i * 1.3
        });
      }
    });

    // 3. Đồng bộ toàn bộ Khu mới, Nhà/Số lô & Tòa nhà nhân đôi lên Bản đồ dịch chuyển nhanh [M]
    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      WMAP._z = WMAP._z.filter((z) => !z._adminCustom);
      const pushZ = (id, tx, ty, l, s, gp, col, d) => {
        const x = (Number(tx) || 50) / GEO.W * 380;
        const y = (Number(ty) || 50) / GEO.H * 240;
        WMAP._z.push({
          id, _adminCustom: true, open: 1,
          to: ['city', Number(tx) || 50, (Number(ty) || 50) + 2.2],
          l, s, gp, tx: Number(tx) || 50, ty: Number(ty) || 50,
          col: col || '#0ea5e9', d, x, y, hv: 0, rc: [x - 20, y - 16, 40, 32]
        });
      };
      ADMIN_CUSTOM_ZONES.forEach((z) => {
        pushZ(z.id || ('adm_z_' + Math.round(z.tx)), z.tx, z.ty, z.name || 'Khu mới Admin', (z.icon || '📍') + ' ' + (z.name || 'Khu mới'), z.group || 'Khu Admin tạo', z.col, 'Công trình do Admin tạo.');
      });
      ADMIN_CUSTOM_HOUSES.forEach((h) => {
        pushZ(h.id || ('adm_h_' + Math.round(h.tx)), h.tx, h.ty, (h.lotNo ? '[' + h.lotNo + '] ' : '') + (h.name || 'Nhà mới'), '🏠 ' + (h.lotNo || h.name), 'Khu Dân cư (Admin)', h.col || '#10b981', 'Lô nhà ở mới do Admin phân lô.');
      });
      ADMIN_CLONED_BLDS.forEach((cb) => {
        pushZ(cb.id || ('adm_c_' + Math.round(cb.tx)), cb.tx, cb.ty, cb.name || 'Chi nhánh nhân đôi', '🏢 ' + String(cb.name || 'Chi nhánh').slice(0, 14), 'Chi nhánh Nhân đôi', cb.col || '#f59e0b', 'Tòa nhà nhân đôi kèm ' + (cb.botCount || 0) + ' Bot hoạt động.');
      });
    }
  }

  function applyStudioData(raw) {
    if (!raw || typeof raw !== 'object') return;
    if (Array.isArray(raw.roads) && raw.roads.length) {
      // Bản đồ đã lưu từ trước vẫn giữ đường nối Kho ở vị trí cũ -> thay bằng đường mặc định mới
      CONNECTOR_ROADS = raw.roads.map((r) => (r && r.id === 'rd_3' && Number(r.tx) === 78 && Number(r.ty) === 79.4)
        ? Object.assign({}, DEFAULT_CONNECTOR_ROADS.find((d) => d.id === 'rd_3')) : r);
    }
    if (Array.isArray(raw.zones)) ADMIN_CUSTOM_ZONES = raw.zones;
    if (Array.isArray(raw.houses)) ADMIN_CUSTOM_HOUSES = raw.houses;
    if (Array.isArray(raw.clones)) ADMIN_CLONED_BLDS = raw.clones;
    if (raw.laws && typeof raw.laws === 'object') {
      window._hanAdminLaws = raw.laws;
      try { localStorage.setItem('han_admin_laws_v1', JSON.stringify(raw.laws)); } catch (_) {}
    }
    if (Array.isArray(raw.restricted_zones)) ADMIN_RESTRICTED_ZONES = raw.restricted_zones;
    rebuildClonedBotsAndLots();
    syncDynamicCollisions();
  }

  function loadMapStudioFromStorage() {
    try {
      const raw = JSON.parse(localStorage.getItem(MAP_STUDIO_KEY) || 'null');
      if (raw) applyStudioData(raw);
      else rebuildClonedBotsAndLots();
    } catch (e) {
      rebuildClonedBotsAndLots();
    }
  }

  function getSbRestCfg() {
    const ext = window.HanExt || {};
    const cfg = window.HAN_SUPABASE_CONFIG || {};
    const url = cfg.url || ext.supabaseUrl || window.SUPABASE_URL || localStorage.getItem('han_supabase_url') || '';
    const key = cfg.anonKey || ext.supabaseAnonKey || window.SUPABASE_ANON_KEY || localStorage.getItem('han_supabase_anon_key') || '';
    return { url: String(url).replace(/\/+$/, ''), key: String(key) };
  }

  async function syncMapStudioFromSupabase(silent) {
    const sb = getSbRestCfg();
    if (!sb.url || !sb.key) return false;
    try {
      const res = await fetch(sb.url + '/rest/v1/world_map_studio?id=eq.1&select=roads,zones,houses,clones,laws,restricted_zones,updated_at', {
        headers: { 'apikey': sb.key, 'Authorization': 'Bearer ' + sb.key },
        cache: 'no-store'
      });
      if (!res.ok) return false;
      const rows = await res.json();
      if (Array.isArray(rows) && rows[0]) {
        const d = rows[0];
        applyStudioData(d);
        try { localStorage.setItem(MAP_STUDIO_KEY, JSON.stringify(d)); } catch (_) {}
        if (!silent) toast('☁️ Đã đồng bộ Bản đồ, Số lô & Tòa nhà mới từ Admin!');
        return true;
      }
    } catch (e) {}
    return false;
  }

  loadMapStudioFromStorage();
  setTimeout(() => { void syncMapStudioFromSupabase(true); }, 900);
  setInterval(() => { void syncMapStudioFromSupabase(true); }, 35000);

  function drawConnectorRoads(g, cx, cy, vw, vh) {
    g.save();
    for (const r of CONNECTOR_ROADS) {
      const sx = rnd(((Number(r.tx) || 0) + 0.5) * TS), sy = rnd(((Number(r.ty) || 0) + 0.5) * TS);
      const ex = rnd(((Number(r.toX) || 0) + 0.5) * TS), ey = rnd(((Number(r.toY) || 0) + 0.5) * TS);
      const minX = Math.min(sx, ex) - 64, maxX = Math.max(sx, ex) + 64;
      const minY = Math.min(sy, ey) - 64, maxY = Math.max(sy, ey) + 64;
      if (maxX < cx || minX > cx + vw || maxY < cy || minY > cy + vh) continue;

      const style = r.style || 'asphalt';
      const rw = Math.max(16, Math.min(44, Number(r.width) || 28));
      const hw = Math.round(rw / 2);
      const borderCol = style === 'brick' ? '#92400e' : (style === 'pedestrian' ? '#0ea5e9' : '#94a3b8');
      const roadCol   = style === 'brick' ? '#d97706' : (style === 'pedestrian' ? '#e2e8f0' : '#334155');
      const dashCol   = style === 'brick' ? '#fef3c7' : (style === 'pedestrian' ? '#38bdf8' : '#f8fafc');

      // 1. Sân lát gạch gọn gàng ngay điểm đầu đường
      g.fillStyle = style === 'brick' ? '#fde68a' : '#cbd5e1';
      g.fillRect(sx - 40, sy - 12, 80, 24);
      g.strokeStyle = '#64748b'; g.lineWidth = 1;
      g.strokeRect(sx - 39.5, sy - 11.5, 79, 23);

      // 2. Nhánh đường nối chữ L (dọc trước rồi ngang)
      const drawSeg = (ax, ay, bx, by) => {
        const horiz = Math.abs(bx - ax) >= Math.abs(by - ay);
        const x0 = Math.min(ax, bx), y0 = Math.min(ay, by);
        const len = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
        if (len < 4) return;
        if (horiz) {
          g.fillStyle = borderCol; g.fillRect(x0 - hw - 2, y0 - hw - 3, len + rw + 4, rw + 6);
          g.fillStyle = roadCol;   g.fillRect(x0 - hw, y0 - hw, len + rw, rw);
          g.fillStyle = dashCol;
          for (let dx = 4; dx < len; dx += 18) g.fillRect(x0 + dx, y0 - 1, 9, 2);
        } else {
          g.fillStyle = borderCol; g.fillRect(x0 - hw - 3, y0 - hw - 2, rw + 6, len + rw + 4);
          g.fillStyle = roadCol;   g.fillRect(x0 - hw, y0 - hw, rw, len + rw);
          g.fillStyle = dashCol;
          for (let dy = 4; dy < len; dy += 18) g.fillRect(x0 - 1, y0 + dy, 2, 9);
        }
      };
      drawSeg(sx, sy + 12, sx, ey);
      drawSeg(sx, ey, ex, ey);
    }

    // 3. Vẽ các Công trình / Khu vực mới do Admin tạo thêm từ Map Studio
    for (const z of ADMIN_CUSTOM_ZONES) {
      const zx = rnd(((Number(z.tx) || 0) + 0.5) * TS), zy = rnd(((Number(z.ty) || 0) + 0.5) * TS);
      if (zx < cx - 120 || zx > cx + vw + 120 || zy < cy - 120 || zy > cy + vh + 120) continue;
      g.fillStyle = 'rgba(15,23,42,0.24)'; g.fillRect(zx - 54, zy - 26, 112, 46);
      box(g, zx - 56, zy - 44, 112, 58, '#f8fafc', '#334155');
      box(g, zx - 60, zy - 62, 120, 22, z.col || '#0ea5e9', '#0f172a');
      box(g, zx - 18, zy - 14, 36, 28, '#bae6fd', '#0284c7');
      g.fillStyle = '#ffffff'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
      g.fillText((z.icon || '📍') + ' ' + String(z.name || 'Khu mới').slice(0, 18), zx, zy - 48);
    }

    // 4. Vẽ Nhà ở & Số Lô mới do Admin phân lô (có biển Số Lô + trạng thái Trống / Có chủ)
    for (const h of HOME_LOTS) {
      if (!h.isCustomHouse) continue;
      const hx = rnd(((Number(h.tx) || 0) + 0.5) * TS), hy = rnd(((Number(h.ty) || 0) + 0.5) * TS);
      if (hx < cx - 120 || hx > cx + vw + 120 || hy < cy - 120 || hy > cy + vh + 120) continue;
      g.fillStyle = 'rgba(15,23,42,0.22)'; g.fillRect(hx - 46, hy - 18, 96, 38);
      box(g, hx - 44, hy - 38, 88, 50, '#fefce8', '#78350f');
      box(g, hx - 48, hy - 54, 96, 18, h.col || '#059669', '#064e3b');
      box(g, hx - 12, hy - 14, 24, 26, '#78350f', '#451a03'); // cửa nhà
      const ngH = getNightGlowAlpha();
      const winFill = ngH > 0.15 ? '#fef08a' : '#bae6fd';
      const winBd = ngH > 0.15 ? '#f59e0b' : '#0284c7';
      box(g, hx - 36, hy - 26, 16, 14, winFill, winBd); // cửa sổ
      box(g, hx + 20, hy - 26, 16, 14, winFill, winBd);
      if (ngH > 0.15) {
        g.save(); g.globalAlpha = ngH * 0.55;
        drawRadialGlow(g, hx, hy - 12, 48, 'rgba(253, 224, 71, 0.55)', 'rgba(253, 224, 71, 0)');
        g.restore();
      }
      // Biển Số Lô nổi bật
      box(g, hx - 38, hy - 70, 76, 14, h.occupiedByPlayer ? '#f59e0b' : '#0f172a', '#fde047');
      g.fillStyle = h.occupiedByPlayer ? '#0f172a' : '#fde047';
      g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
      g.fillText((h.lotNo || 'Lô Mới') + (h.occupiedByPlayer ? ' · CÓ CHỦ' : ' · TRỐNG'), hx, hy - 60);
    }

    // 5. Vẽ các Tòa nhà được Admin nhân đôi (dùng đúng đồ họa KIND gốc nếu có + biển chi nhánh)
    for (const cb of ADMIN_CLONED_BLDS) {
      const bx = rnd(((Number(cb.tx) || 0) + 0.5) * TS), by = rnd(((Number(cb.ty) || 0) + 0.5) * TS);
      if (bx < cx - 160 || bx > cx + vw + 160 || by < cy - 160 || by > cy + vh + 160) continue;
      const K = (typeof KIND !== 'undefined' && cb.sourceKind && KIND[cb.sourceKind]) ? KIND[cb.sourceKind] : null;
      if (K && typeof K.d === 'function') {
        g.save();
        g.translate(rnd(bx - (K.w || 160) / 2), rnd(by - (K.h || 140) + 20));
        K.d(g);
        g.restore();
      } else {
        g.fillStyle = 'rgba(15,23,42,0.25)'; g.fillRect(bx - 64, by - 26, 132, 48);
        box(g, bx - 64, by - 58, 128, 72, '#e2e8f0', '#334155');
        box(g, bx - 68, by - 78, 136, 22, cb.col || '#0284c7', '#0f172a');
        box(g, bx - 20, by - 16, 40, 30, '#bae6fd', '#0284c7');
      }
      // Biển tên chi nhánh nhân đôi phía trên
      box(g, bx - 54, by - 96, 108, 15, '#0f172a', '#38bdf8');
      g.fillStyle = '#7dd3fc'; g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
      g.fillText('🏢 ' + String(cb.name || 'Chi nhánh').slice(0, 18), bx, by - 85.5);
    }

    // 6. Vẽ Khu vực Cấm vào (Restricted Zones) do Admin khoanh vùng
    for (const rz of ADMIN_RESTRICTED_ZONES) {
      const rx = rnd(((Number(rz.tx) || 0) + 0.5) * TS), ry = rnd(((Number(rz.ty) || 0) + 0.5) * TS);
      const radPx = Math.max(2, Number(rz.radius) || 4) * TS;
      if (rx + radPx < cx || rx - radPx > cx + vw || ry + radPx < cy || ry - radPx > cy + vh) continue;
      g.fillStyle = 'rgba(239, 68, 68, 0.18)';
      g.beginPath(); g.arc(rx, ry, radPx, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ef4444'; g.lineWidth = 2; g.setLineDash([6, 4]);
      g.beginPath(); g.arc(rx, ry, radPx, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#fecaca'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
      g.fillText('⛔ KHU CẤM: ' + String(rz.name || 'Đang thi công'), rx, ry);
    }
    g.restore();
  }

  // 8 Bot Phục vụ hoạt động thực tế tại 4 cơ sở (bưng khay đồ ăn, cà phê, bắp nước, linh kiện)
  const SERVICE_BOTS = [
    { name: '☕ Phục vụ Lan',   venueId: 'cafe',       shirt: '#78350f', apron: '#fef3c7', tray: '#f59e0b', say: '☕ Cà phê nóng đây!',  ox: -1.4, oy: 1.4, phase: 0.0 },
    { name: '☕ Phục vụ Minh',  venueId: 'cafe',       shirt: '#78350f', apron: '#fef3c7', tray: '#38bdf8', say: '🧋 Trà sữa tới bàn!',  ox:  1.4, oy: 1.8, phase: 2.1 },
    { name: '🍜 Phục vụ Hùng',  venueId: 'restaurant', shirt: '#dc2626', apron: '#ffffff', tray: '#facc15', say: '🍜 Mời quý khách!',    ox: -1.8, oy: 1.5, phase: 0.8 },
    { name: '🍜 Phục vụ Thảo',  venueId: 'restaurant', shirt: '#dc2626', apron: '#ffffff', tray: '#fb923c', say: '🍱 Hải sản tươi!',     ox:  1.8, oy: 1.9, phase: 3.4 },
    { name: '🍿 Soát vé Ngân',  venueId: 'cinema',     shirt: '#1e1b4b', apron: '#facc15', tray: '#ef4444', say: '🍿 Bắp phô mai IMAX!', ox: -1.6, oy: 1.4, phase: 1.5 },
    { name: '🍿 Phục vụ Duy',   venueId: 'cinema',     shirt: '#1e1b4b', apron: '#facc15', tray: '#38bdf8', say: '🎟️ Mời vào rạp!',      ox:  1.6, oy: 1.8, phase: 4.2 },
    { name: '🔧 Kỹ thuật Nam',  venueId: 'chip',       shirt: '#0284c7', apron: '#e2e8f0', tray: '#facc15', say: '💾 Kiểm tra Wafer!',   ox: -1.6, oy: 1.5, phase: 2.6 },
    { name: '🔧 Kho vận Tuấn',  venueId: 'chip',       shirt: '#0284c7', apron: '#e2e8f0', tray: '#4ade80', say: '📦 Nhập linh kiện!',   ox:  1.6, oy: 1.9, phase: 5.0 }
  ].map((sb) => {
    const v = VENUES.find((x) => x.id === sb.venueId) || VENUES[0];
    return Object.assign(sb, {
      bx: (v.tx + sb.ox) * TS, by: (v.ty + sb.oy) * TS,
      x: (v.tx + sb.ox) * TS, y: (v.ty + sb.oy) * TS,
      popTimer: 0
    });
  });

  // 6 Bot Shipper Giao hàng AI chạy xe máy cam giao hàng liên tục ngoài đường phố City (theo trục chữ L)
  const SHIPPER_STOPS = [
    { name: 'Bưu điện',     tx: 50.5, ty: 88.5 },
    { name: 'Quán Café',    tx: 26.5, ty: 63.5 },
    { name: 'Nhà hàng',     tx: 32.0, ty: 93.5 },
    { name: 'Rạp Phim',     tx: CINEMA_TX, ty: CINEMA_TY + 3.0 }, // tự đi theo vị trí Rạp Phim
    { name: 'Nhà máy Chip', tx: 66.0, ty: 81.5 },
    { name: 'Kho Container',tx: DEPOT_TX, ty: DEPOT_TY + 3.5 }, // tự đi theo vị trí Kho
    { name: 'Quảng trường', tx: 35.0, ty: 45.0 }
  ];

  const AI_SHIPPERS = Array.from({ length: 6 }, (_, i) => {
    const s0 = SHIPPER_STOPS[i % SHIPPER_STOPS.length];
    const s1 = SHIPPER_STOPS[(i + 2) % SHIPPER_STOPS.length];
    return {
      id: i,
      label: '🛵 Shipper #' + (i + 1),
      sx: s0.tx * TS, sy: s0.ty * TS,
      tx: s1.tx * TS, ty: s1.ty * TS,
      x: s0.tx * TS, y: s0.ty * TS,
      ang: 0,
      progress: (i * 0.17) % 1,
      spd: 0.09 + (i % 3) * 0.025,
      wait: 0,
      destName: s1.name,
      popText: '🛵 Giao → ' + s1.name
    };
  });

  function drawServiceBot(g, sb) {
    const x = rnd(sb.x), y = rnd(sb.y);
    g.save();
    g.fillStyle = 'rgba(15,23,42,0.24)';
    g.beginPath(); g.ellipse(x, y + 2, 8, 3.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0f172a'; g.fillRect(x - 4, y - 6, 8, 7);
    g.fillStyle = sb.shirt; g.fillRect(x - 5, y - 15, 10, 10);
    g.fillStyle = sb.apron; g.fillRect(x - 3, y - 12, 6, 8); // tạp dề phục vụ
    g.fillStyle = '#fed7aa'; g.fillRect(x - 4, y - 22, 8, 7);
    // Khay đồ bưng trên tay
    g.fillStyle = '#94a3b8'; g.fillRect(x + 4, y - 13, 8, 2);
    g.fillStyle = sb.tray; g.fillRect(x + 5, y - 16, 6, 3);
    g.font = "bold 7.2px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
    g.fillStyle = 'rgba(15,23,42,0.74)'; g.fillRect(x - 28, y - 34, 56, 10);
    g.fillStyle = '#fde047'; g.fillText(sb.name, x, y - 26.5);
    if (sb.popTimer > 0) {
      g.fillStyle = '#ffffff'; g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif";
      g.fillText(sb.say, x, y - 38);
    }
    g.restore();
  }

  function drawAiShipper(g, sh) {
    drawShipperMotorbike(g, sh.x, sh.y, sh.ang);
    const x = rnd(sh.x), y = rnd(sh.y);
    g.save();
    g.font = "bold 7.2px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
    g.fillStyle = 'rgba(15,23,42,0.76)'; g.fillRect(x - 34, y - 34, 68, 10);
    g.fillStyle = '#fb923c'; g.fillText(sh.popText || sh.label, x, y - 26.5);
    g.restore();
  }

  /* Xe máy shipper nhìn ngang: mặc định quay sang phải, lật lại khi chạy sang trái (không xoay để người lái không bị lộn ngược) */
  function drawShipperMotorbike(g, x, y, ang) {
    g.save();
    g.translate(rnd(x), rnd(y));
    if (Math.cos(ang || 0) < -0.01) g.scale(-1, 1);

    const line = (color, width, pts) => {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.stroke();
    };
    const dot = (color, cx, cy, r) => {
      g.fillStyle = color; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    };

    // Bóng đổ
    g.fillStyle = 'rgba(0,0,0,0.26)';
    g.beginPath(); g.ellipse(0, 6, 15, 3, 0, 0, Math.PI * 2); g.fill();

    // 2 bánh đen + mâm xám
    for (const wx of [-9, 10]) {
      dot('#0b0f19', wx, 2, 4.8);
      dot('#94a3b8', wx, 2, 1.8);
    }

    // Phuộc trước + ống xả
    line('#64748b', 1.6, [10, 2, 7, -9]);
    line('#94a3b8', 1.8, [-11, 2, -3, 3]);

    // Thân xe gọn (đuôi - sàn để chân - yếm trước)
    g.fillStyle = '#2563eb';
    g.beginPath();
    g.moveTo(-13, -5); g.lineTo(-2, -5); g.lineTo(1, 0); g.lineTo(5, 0);
    g.lineTo(6, -8); g.lineTo(9, -8); g.lineTo(9, 1); g.lineTo(-4, 2); g.lineTo(-11, -2);
    g.closePath(); g.fill();
    line('#1e293b', 2.4, [-9, -6, -1, -6]); // yên xe

    // Thùng giao hàng nhỏ sau yên
    g.fillStyle = '#334155'; g.fillRect(-15, -12, 7, 6);
    g.fillStyle = '#e2e8f0'; g.fillRect(-14, -10, 5, 1);

    // Người shipper: chân, thân, tay
    line('#1f2937', 2.6, [-4, -7, 2, -6, 3, -1]);
    line('#16a34a', 4.2, [-4, -8, -1, -14]);
    line('#16a34a', 2, [-1, -13, 6, -10]);

    // Ghi-đông
    line('#0f172a', 1.6, [7, -9, 6, -11, 4, -11]);

    // Mũ bảo hiểm + kính
    dot('#fed7aa', 0.5, -17, 3);
    g.fillStyle = '#dc2626';
    g.beginPath(); g.arc(0, -18, 4.2, Math.PI * 0.8, Math.PI * 2.1); g.fill();
    g.fillStyle = '#7dd3fc'; g.fillRect(1.5, -18, 3, 2.4);

    // Đèn pha trước + đèn hậu đỏ
    dot('#fef9c3', 10, -8, 1.8);
    dot('#ef4444', -13, -4, 1.6);

    // Luồng đèn pha khi trời tối
    const ngV = getNightGlowAlpha();
    if (ngV > 0.15) {
      const gr = g.createLinearGradient(11, 0, 45, 0);
      gr.addColorStop(0, 'rgba(254, 249, 195, ' + (0.52 * ngV).toFixed(2) + ')');
      gr.addColorStop(1, 'rgba(254, 249, 195, 0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(11, -9);
      g.lineTo(45, -16);
      g.lineTo(45, 6);
      g.lineTo(11, -7);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  /* --- 8. VẼ TRỰC QUAN XE CONTAINER 40FT · XE ĐÔNG LẠNH · XE SHOPI · 26 BOT KHÁCH HÀNG --- */
  function drawDeliveryTruck(g, x, y, type, ang) {
    // Đơn đi bằng xe máy (vehicleType 'shopi') không phải xe tải
    if (type !== 'container' && type !== 'reefer') {
      drawShipperMotorbike(g, x, y, ang);
      return;
    }
    g.save();
    g.translate(rnd(x), rnd(y));
    g.rotate(ang || 0);
    if (type === 'container') {
      // Xe Container 40ft cực ngầu (đầu kéo đỏ + thùng container xanh dài)
      g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(-44, -12, 92, 28);
      box(g, -44, -12, 62, 24, '#1d4ed8', '#0f172a'); // Thùng container
      g.fillStyle = '#fde047'; g.font = "bold 6.5px Arial"; g.textAlign = 'center'; g.fillText('HÂN LOGISTICS', -13, 2);
      box(g, 20, -11, 22, 22, '#dc2626', '#7f1d1d'); // Đầu kéo
      g.fillStyle = '#bae6fd'; g.fillRect(34, -8, 6, 16);
    } else {
      // Xe Đông Lạnh trắng viền xanh băng + biểu tượng tuyết
      g.fillStyle = 'rgba(0,0,0,0.30)'; g.fillRect(-30, -10, 64, 24);
      box(g, -30, -11, 40, 22, '#f8fafc', '#0284c7');
      g.fillStyle = '#38bdf8'; g.fillRect(-26, -8, 32, 4); g.fillRect(-26, 4, 32, 4);
      g.fillStyle = '#0284c7'; g.font = "bold 7px Arial"; g.textAlign = 'center'; g.fillText('❄ ĐÔNG LẠNH', -10, 2.5);
      box(g, 11, -10, 17, 20, '#0284c7', '#0f172a');
      g.fillStyle = '#e0f2fe'; g.fillRect(21, -7, 5, 14);
    }
    // Đèn pha quét phía trước khi trời tối (Container, Đông Lạnh)
    const ngV = getNightGlowAlpha();
    if (ngV > 0.15) {
      const fx = type === 'container' ? 42 : 28;
      const beamLen = type === 'container' ? 68 : 54;
      const gr = g.createLinearGradient(fx, 0, fx + beamLen, 0);
      gr.addColorStop(0, 'rgba(254, 249, 195, ' + (0.52 * ngV).toFixed(2) + ')');
      gr.addColorStop(1, 'rgba(254, 249, 195, 0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(fx, -6);
      g.lineTo(fx + beamLen, -22);
      g.lineTo(fx + beamLen, 22);
      g.lineTo(fx, 6);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  function drawNightCityLights(g, cx, cy, vw, vh) {
    const ng = getNightGlowAlpha();
    if (ng <= 0.05) return;
    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Đèn đường cao áp vàng ấm dọc các tuyến đường (cố định + Admin tự vẽ)
    for (const r of CONNECTOR_ROADS) {
      const sx = ((Number(r.tx) || 0) + 0.5) * TS, sy = ((Number(r.ty) || 0) + 0.5) * TS;
      const ex = ((Number(r.toX) || 0) + 0.5) * TS, ey = ((Number(r.toY) || 0) + 0.5) * TS;
      const pts = [[sx, sy], [sx, ey], [ex, ey]];
      for (const [px, py] of pts) {
        if (px < cx - 70 || px > cx + vw + 70 || py < cy - 70 || py > cy + vh + 70) continue;
        // Cột đèn nhỏ + quầng sáng vàng ấm
        g.globalAlpha = ng * 0.42;
        drawRadialGlow(g, px, py - 10, 46, 'rgba(254, 240, 138, 0.75)', 'rgba(254, 240, 138, 0)');
        g.globalAlpha = ng * 0.9;
        g.fillStyle = '#fef9c3';
        g.beginPath(); g.arc(px, py - 14, 2.5, 0, Math.PI * 2); g.fill();
      }
    }

    // 2. Hào quang đèn Neon rực rỡ cho các khu trung tâm (Rạp Phim, Phố Đêm, Café, Nhà máy Chip, Kho)
    const neonHubs = [
      { tx: CINEMA_TX, ty: CINEMA_TY, r: 95, col: 'rgba(244, 63, 94, 0.42)' },   // Đỏ-hồng IMAX
      { tx: 32.0, ty: 92.8,           r: 90, col: 'rgba(251, 146, 60, 0.40)' },  // Vàng cam Phố Đêm
      { tx: 26.5, ty: 62.5,           r: 72, col: 'rgba(250, 204, 21, 0.36)' },  // Vàng ấm Quán Café
      { tx: 66.0, ty: 80.5,           r: 86, col: 'rgba(56, 189, 248, 0.40)' },  // Xanh cyan Nhà máy Chip
      { tx: DEPOT_TX, ty: DEPOT_TY,   r: 76, col: 'rgba(45, 212, 191, 0.36)' }   // Xanh ngọc Kho Container
    ];
    for (const hb of neonHubs) {
      const hx = (hb.tx + 0.5) * TS, hy = (hb.ty + 0.5) * TS;
      if (hx < cx - hb.r || hx > cx + vw + hb.r || hy < cy - hb.r || hy > cy + vh + hb.r) continue;
      g.globalAlpha = ng * 0.72;
      drawRadialGlow(g, hx, hy, hb.r, hb.col, 'rgba(0,0,0,0)');
    }

    // 3. Ánh sáng neon cho các tòa nhà nhân đôi & khu vực mới do Admin tạo
    for (const cb of ADMIN_CLONED_BLDS) {
      const bx = ((Number(cb.tx) || 0) + 0.5) * TS, by = ((Number(cb.ty) || 0) + 0.5) * TS;
      if (bx < cx - 90 || bx > cx + vw + 90 || by < cy - 90 || by > cy + vh + 90) continue;
      g.globalAlpha = ng * 0.55;
      drawRadialGlow(g, bx, by - 16, 74, 'rgba(56, 189, 248, 0.55)', 'rgba(56, 189, 248, 0)');
    }
    for (const z of ADMIN_CUSTOM_ZONES) {
      const zx = ((Number(z.tx) || 0) + 0.5) * TS, zy = ((Number(z.ty) || 0) + 0.5) * TS;
      if (zx < cx - 80 || zx > cx + vw + 80 || zy < cy - 80 || zy > cy + vh + 80) continue;
      g.globalAlpha = ng * 0.5;
      drawRadialGlow(g, zx, zy - 12, 64, 'rgba(168, 85, 247, 0.50)', 'rgba(168, 85, 247, 0)');
    }
    g.restore();
  }

  function drawCustomerBot(g, b) {
    const x = rnd(b.x), y = rnd(b.y);
    g.save();
    // Bóng tiếp đất
    g.fillStyle = 'rgba(15,23,42,0.26)';
    g.beginPath(); g.ellipse(x, y + 2, 8, 3.5, 0, 0, Math.PI * 2); g.fill();
    // Thân & quần
    g.fillStyle = b.tp.pants; g.fillRect(x - 4, y - 6, 8, 7);
    g.fillStyle = b.tp.shirt; g.fillRect(x - 5, y - 15, 10, 10);
    // Đầu
    g.fillStyle = '#fed7aa'; g.fillRect(x - 4, y - 22, 8, 7);
    if (b.tp.hat) { g.fillStyle = b.tp.hat; g.fillRect(x - 5, y - 24, 10, 3); }
    // Cặp vàng cho Chủ tịch / Giám đốc
    if (b.tp.id === 'chairman' || b.tp.id === 'director') {
      g.fillStyle = '#eab308'; g.fillRect(x + 5, y - 10, 4, 5);
    }
    // Nhãn loại khách gọn phía trên đầu
    g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
    g.fillStyle = 'rgba(15,23,42,0.72)'; g.fillRect(x - 28, y - 35, 56, 10);
    g.fillStyle = b.tp.id === 'chairman' ? '#fde047' : '#f8fafc';
    g.fillText(b.tp.label, x, y - 27.5);
    if (b.popTimer > 0 && b.popText) {
      g.fillStyle = '#4ade80'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif";
      g.fillText(b.popText, x, y - 39);
    }
    g.restore();
  }

  /* --- 9. HOOK ENGINE & PHÍM TẮT [O] MỞ SHOPIHÂN --- */
  registerCommerceKindsAndMaps();

  // [O] thuộc về nhà (đèn phòng) hoặc xe (cửa xe): trong nhà, đang lái, hoặc cách xe đỗ <= 92px
  function oKeyIsTaken() {
    const E = typeof ENGINE !== 'undefined' ? ENGINE : null, d = window.HAN_DRIVE;
    if (String(E?.m?.id ?? '').startsWith('home')) return true;
    if (d?.inCar) return true;
    return !!(d?.v && E?.p && E?.m && d.v.map == E.m.id && Math.hypot(E.p.x - d.v.x, E.p.y - d.v.y) <= 92);
  }

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // giữ Ctrl+O của trình duyệt
    if (document.activeElement && (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable)) return;
    if (typeof WMAP !== 'undefined' && WMAP.on?.()) return;
    if (window.HAN_CIVIC && window.HAN_CIVIC.open) return;
    if (window.HAN_COMPUTER && window.HAN_COMPUTER.isOpen && window.HAN_COMPUTER.isOpen()) return;
    if ((e.key === 'o' || e.key === 'O') && !oKeyIsTaken()) {
      e.preventDefault();
      if (window.HAN_PHONE && window.HAN_PHONE.close) window.HAN_PHONE.close();
      openShopiModal();
    }
  });

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      const r = _ld.call(this, id, ...a);
      placeCommerceOnCity(this.m);
      return r;
    };
    if (ENGINE.m) placeCommerceOnCity(ENGINE.m);

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
        const ac = KIND[t.o.k].act;
        if (ac === 'open_cinema_modal') { openCinemaModal(); return; }
        if (ac === 'open_supply_hub') { openSupplyModal(); return; }
      }
      return _use.apply(this, arguments);
    };

    const _upd = ENGINE.update;
    ENGINE.update = function (dt) {
      const r = _upd.call(this, dt);
      const stepDt = Math.min(0.1, dt || 0.016);

      // 1. Cập nhật 26 Bot Khách hàng AI di chuyển né tòa nhà (m.sol), giữ trong biên bản đồ & mua đồ theo Giờ/Thứ
      const sols = (this.m && this.m.id === 'city' && Array.isArray(this.m.sol)) ? this.m.sol : [];
      const maxX = ((this.m && this.m.w) ? this.m.w : 120) * TS - TS * 2;
      const maxY = ((this.m && this.m.h) ? this.m.h : 100) * TS - TS * 2;
      const hitsSol = (nx, ny) => sols.some((s) => nx + 7 > s[0] && nx - 7 < s[2] && ny + 5 > s[1] && ny - 5 < s[3]);

      for (const b of BOTS) {
        if (b.popTimer > 0) b.popTimer = Math.max(0, b.popTimer - stepDt);
        const dx = b.tx - b.x, dy = b.ty - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
          const step = b.spd * stepDt;
          const vx = (dx / dist) * step, vy = (dy / dist) * step;
          const nx = Math.max(TS * 2, Math.min(maxX, b.x + vx));
          const ny = Math.max(TS * 2, Math.min(maxY, b.y + vy));
          if (!hitsSol(nx, ny)) {
            b.x = nx; b.y = ny;
          } else if (!hitsSol(nx, b.y)) {
            b.x = nx; // Trượt theo trục X né tòa nhà
          } else if (!hitsSol(b.x, ny)) {
            b.y = ny; // Trượt theo trục Y né tòa nhà
          } else {
            // Đang kẹt góc tường -> dịch nhẹ ra đường thoáng
            b.y = Math.min(maxY, b.y + step);
          }
        } else {
          if ((b.wait -= stepDt) <= 0) {
            const curV = VENUES.find((v) => v.id === b.venueId) || VENUES[0];
            botBuyAtVenue(b, curV);
            const nextV = pickNextVenueForBot(b);
            b.venueId = nextV.id;
            b.tx = Math.max(TS * 3, Math.min(maxX - TS, (nextV.tx + (Math.random() - 0.5) * 3.2) * TS));
            b.ty = Math.max(TS * 3, Math.min(maxY - TS, (nextV.ty + 1.2 + Math.random() * 1.4) * TS));
            b.wait = Math.max(4, 11 / getCrowdMultiplier(nextV.id)) + Math.random() * 4;
          }
        }
      }

      // 1B. Tự động chốt kỳ kinh doanh (có ăn / có lỗ) mỗi 45s cho các cơ sở người chơi đang điều hành
      if (!window._hanBizTick) window._hanBizTick = 0;
      if ((window._hanBizTick += stepDt) >= 45) {
        window._hanBizTick = 0;
        VENUES.forEach((vn) => {
          if (state.biz && state.biz[vn.id] && state.biz[vn.id].owner === 'player') {
            settleBusinessCycle(vn.id, false);
          }
        });
      }

      // 1C. Cập nhật 8 Bot Phục vụ chạy bưng đồ quanh cửa cơ sở & 6 Bot Shipper giao hàng AI chạy theo đường chữ L
      const nowSec = performance.now() * 0.001;
      for (const sb of SERVICE_BOTS) {
        sb.x = sb.bx + Math.cos(nowSec * 1.1 + sb.phase) * 24;
        sb.y = sb.by + Math.sin(nowSec * 1.4 + sb.phase) * 10;
        if (sb.popTimer > 0) sb.popTimer = Math.max(0, sb.popTimer - stepDt);
        else if (Math.random() < 0.006) sb.popTimer = 2.4;
      }
      for (const cb of CLONED_BOTS) {
        cb.x = cb.bx + Math.cos(nowSec * 0.95 + cb.phase) * 28;
        cb.y = cb.by + Math.sin(nowSec * 1.25 + cb.phase) * 14;
      }
      // Cập nhật Đội Công an hùng hậu (12 chiến sĩ + 3 xe tuần tra chớp đèn)
      if (POLICE_SQUAD.active) {
        const cxT = (POLICE_SQUAD.mode === 'surround' && this.p) ? this.p.x : (POLICE_SQUAD.targetTx * TS);
        const cyT = (POLICE_SQUAD.mode === 'surround' && this.p) ? this.p.y : (POLICE_SQUAD.targetTy * TS);
        for (const of of POLICE_SQUAD.officers) {
          let gx, gy;
          if (POLICE_SQUAD.mode === 'patrol') {
            gx = (48 + Math.cos(nowSec * 0.25 + of.phase) * 24) * TS;
            gy = (52 + Math.sin(nowSec * 0.22 + of.phase) * 22) * TS;
          } else {
            gx = cxT + Math.cos(of.ang + nowSec * 0.35) * of.rad * TS;
            gy = cyT + Math.sin(of.ang + nowSec * 0.35) * of.rad * TS;
          }
          const dx = gx - of.x, dy = gy - of.y, dist = Math.hypot(dx, dy);
          if (dist > 6) { const sp = 68 * stepDt; of.x += (dx / dist) * Math.min(dist, sp); of.y += (dy / dist) * Math.min(dist, sp); }
        }
        for (const car of POLICE_SQUAD.cars) {
          const radCar = POLICE_SQUAD.mode === 'patrol' ? 26 : 4.2;
          const gx = (POLICE_SQUAD.mode === 'patrol' ? 50 * TS : cxT) + Math.cos(nowSec * 0.45 + car.phase) * radCar * TS;
          const gy = (POLICE_SQUAD.mode === 'patrol' ? 54 * TS : cyT) + Math.sin(nowSec * 0.45 + car.phase) * radCar * TS;
          const dx = gx - car.x, dy = gy - car.y, dist = Math.hypot(dx, dy);
          if (dist > 8) {
            car.ang = Math.atan2(dy, dx);
            const sp = 95 * stepDt;
            car.x += (dx / dist) * Math.min(dist, sp);
            car.y += (dy / dist) * Math.min(dist, sp);
          }
        }
      }
      for (const sh of AI_SHIPPERS) {
        if (sh.wait > 0) {
          sh.wait = Math.max(0, sh.wait - stepDt);
          if (sh.wait <= 0) {
            const nxt = SHIPPER_STOPS[Math.floor(Math.random() * SHIPPER_STOPS.length)];
            sh.sx = sh.tx; sh.sy = sh.ty;
            sh.tx = nxt.tx * TS; sh.ty = nxt.ty * TS;
            sh.progress = 0; sh.destName = nxt.name;
            sh.popText = '🛵 Giao → ' + nxt.name;
          }
          continue;
        }
        sh.progress = Math.min(1, sh.progress + stepDt * sh.spd);
        if (sh.progress < 0.5) {
          const p = sh.progress * 2;
          sh.x = sh.sx + (sh.tx - sh.sx) * p; sh.y = sh.sy;
          sh.ang = Math.atan2(0, sh.tx - sh.sx);
        } else {
          const p = (sh.progress - 0.5) * 2;
          sh.x = sh.tx; sh.y = sh.sy + (sh.ty - sh.sy) * p;
          sh.ang = Math.atan2(sh.ty - sh.sy, 0);
        }
        if (sh.progress >= 1) {
          sh.wait = 2.5 + Math.random() * 2.5;
          sh.popText = '📦 Đã giao xong!';
        }
      }

      // 1D. Bot Nhà nước & Học sinh: ban ngày làm việc/học tập, tối (19h–5h) về nhà trống; chủ nhà vào thì dọn sang Khách sạn/Chung cư
      const clkNow = getClockInfo();
      const isNightHome = (clkNow.hr >= 19.0 || clkNow.hr < 5.0);
      for (const rb of CITY_RESIDENT_BOTS) {
        if (rb.evictedMsgTimer > 0) rb.evictedMsgTimer = Math.max(0, rb.evictedMsgTimer - stepDt);
        const lot = HOME_LOTS.find((h) => h.id === rb.homeId) || HOME_LOTS[0];
        let destTx = rb.workTx, destTy = rb.workTy;
        if (isNightHome) {
          if (lot.occupiedByPlayer) {
            const sh = FALLBACK_SHELTERS[rb.shelterIdx % FALLBACK_SHELTERS.length];
            if (rb.mode !== 'shelter') { rb.mode = 'shelter'; rb.evictedMsgTimer = 4.0; }
            destTx = sh.tx; destTy = sh.ty;
          } else {
            rb.mode = 'home';
            destTx = lot.tx; destTy = lot.ty;
          }
        } else {
          rb.mode = 'work';
        }
        const dx = destTx * TS - rb.x, dy = destTy * TS - rb.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
          const sp = 34 * stepDt;
          rb.x += (dx / dist) * Math.min(dist, sp);
          rb.y += (dy / dist) * Math.min(dist, sp);
        }
      }

      // 2. Cập nhật Xe Container / Xe Đông Lạnh / Xe Shopi chở nguyên liệu
      let dirty = false;
      for (const d of state.pendingDeliveries) {
        if (d.arrived) continue;
        const spd = d.vehicleType === 'container' ? 0.085 : (d.vehicleType === 'reefer' ? 0.11 : 0.15);
        d.progress = Math.min(1, (d.progress || 0) + stepDt * spd);
        if (d.progress < 0.5) {
          const p = d.progress * 2;
          d.x = d.sx + (d.tx - d.sx) * p;
          d.y = d.sy;
          d.ang = Math.atan2(0, d.tx - d.sx);
        } else {
          const p = (d.progress - 0.5) * 2;
          d.x = d.tx;
          d.y = d.sy + (d.ty - d.sy) * p;
          d.ang = Math.atan2(d.ty - d.sy, 0);
        }
        if (d.progress >= 1) {
          d.arrived = true; dirty = true;
          snd(580, 0.14, 'triangle', 0.08);
          toast('🚛 Xe chở ' + d.qty + ' ' + d.matName + ' đã tới ' + d.venueName + '! Mở App Nhập Hàng trên ĐT [P] để Chủ tịch / Quản lý ký nhận!');
        }
      }

      // 3. Cập nhật Shipper ShopiHân giao tận nhà cho người chơi
      for (let i = state.activeShopiOrders.length - 1; i >= 0; i--) {
        const o = state.activeShopiOrders[i];
        const dx = o.destX - o.x, dy = o.destY - o.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14) {
          o.x += (dx / dist) * 58 * stepDt;
          o.y += (dy / dist) * 58 * stepDt;
        } else {
          state.shopiOrdersDone = (state.shopiOrdersDone || 0) + 1;
          if (o.bonusStock > 0) state.stock.restaurant = (state.stock.restaurant || 0) + o.bonusStock;
          if (window.HAN_VITAL && typeof window.HAN_VITAL.addMood === 'function') window.HAN_VITAL.addMood(15);
          state.activeShopiOrders.splice(i, 1);
          dirty = true;
          snd(860, 0.12, 'triangle', 0.09);
          toast('📦 Shipper ShopiHân đã giao tận tay: ' + o.itemsText + '!');
        }
      }
      // Đẩy người chơi ra ngoài nếu đi vào Khu vực Cấm vào (Restricted Zone)
      if (this.m && this.m.id === 'city' && this.p && ADMIN_RESTRICTED_ZONES.length) {
        for (const rz of ADMIN_RESTRICTED_ZONES) {
          const rx = ((Number(rz.tx) || 0) + 0.5) * TS, ry = ((Number(rz.ty) || 0) + 0.5) * TS;
          const radPx = Math.max(2, Number(rz.radius) || 4) * TS;
          const dx = this.p.x - rx, dy = this.p.y - ry, dist = Math.hypot(dx, dy);
          if (dist < radPx) {
            const ang = dist > 0.1 ? Math.atan2(dy, dx) : 0;
            this.p.x = rx + Math.cos(ang) * (radPx + 6);
            this.p.y = ry + Math.sin(ang) * (radPx + 6);
            if (!window._hanRzToastAt || Date.now() - window._hanRzToastAt > 2500) {
              window._hanRzToastAt = Date.now();
              toast('⛔ Khu vực "' + (rz.name || 'Cấm vào') + '" đang bị Admin phong tỏa!');
            }
          }
        }
      }
      if (dirty) saveState();
      return r;
    };

    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      if (!m || m.id !== 'city') return;
      const vw = (typeof VW === 'number') ? VW : 960;
      const vh = (typeof VH === 'number') ? VH : 600;

      // 0. Vẽ sân gạch & đường nhựa 2 làn nối cố định tới 13 công trình mới (lớp sát mặt đất)
      L.push({
        y: -1e8 + 5,
        ex() { drawConnectorRoads(ctx, cx, cy, vw, vh); }
      });

      // 0B. Vẽ 8 Bot Phục vụ bưng đồ tại Café, Nhà hàng, Rạp phim & Nhà máy Chip
      for (const sb of SERVICE_BOTS) {
        if (sb.x < cx - 60 || sb.x > cx + vw + 60 || sb.y < cy - 60 || sb.y > cy + vh + 60) continue;
        L.push({ y: sb.y, ex() { drawServiceBot(ctx, sb); } });
      }

      // 0C. Vẽ 6 Bot Shipper Giao hàng AI chạy xe cam ngoài đường phố
      for (const sh of AI_SHIPPERS) {
        if (sh.x < cx - 80 || sh.x > cx + vw + 80 || sh.y < cy - 80 || sh.y > cy + vh + 80) continue;
        L.push({ y: sh.y + 3, ex() { drawAiShipper(ctx, sh); } });
      }

      // 0D. Vẽ Bot Nhà nước & Bot Học sinh (đi làm/học ban ngày, tối về nhà trống hoặc Khách sạn/Chung cư)
      for (const rb of CITY_RESIDENT_BOTS) {
        if (rb.x < cx - 60 || rb.x > cx + vw + 60 || rb.y < cy - 60 || rb.y > cy + vh + 60) continue;
        L.push({ y: rb.y, ex() { drawResidentBot(ctx, rb); } });
      }

      // 0E. Vẽ Bot đi kèm các Tòa nhà nhân đôi do Admin tạo
      for (const cb of CLONED_BOTS) {
        if (cb.x < cx - 60 || cb.x > cx + vw + 60 || cb.y < cy - 60 || cb.y > cy + vh + 60) continue;
        L.push({ y: cb.y, ex() { drawResidentBot(ctx, cb); } });
      }

      // 0F. Vẽ Đội Công an hùng hậu & 3 Xe tuần tra chớp đèn xanh-đỏ
      if (POLICE_SQUAD.active) {
        const nowSec = performance.now() * 0.001;
        for (const car of POLICE_SQUAD.cars) {
          if (car.x < cx - 100 || car.x > cx + vw + 100 || car.y < cy - 100 || car.y > cy + vh + 100) continue;
          L.push({ y: car.y + 4, ex() { drawPoliceCar(ctx, car, nowSec); } });
        }
        for (const of of POLICE_SQUAD.officers) {
          if (of.x < cx - 60 || of.x > cx + vw + 60 || of.y < cy - 60 || of.y > cy + vh + 60) continue;
          L.push({ y: of.y, ex() { drawPoliceOfficer(ctx, of, nowSec); } });
        }
      }

      // Vẽ 26 Bot Khách hàng AI (chỉ vẽ bot nằm trong khung camera -> 60 FPS)
      for (const b of BOTS) {
        if (b.x < cx - 60 || b.x > cx + vw + 60 || b.y < cy - 60 || b.y > cy + vh + 60) continue;
        L.push({ y: b.y, ex() { drawCustomerBot(ctx, b); } });
      }
      // Vẽ Xe Container / Xe Đông Lạnh / Xe Shopi đang giao nguyên liệu
      for (const d of state.pendingDeliveries) {
        if (d.x < cx - 100 || d.x > cx + vw + 100 || d.y < cy - 100 || d.y > cy + vh + 100) continue;
        const ang = (typeof d.ang === 'number') ? d.ang : Math.atan2(d.ty - d.sy, d.tx - d.sx);
        L.push({ y: d.y + 4, ex() { drawDeliveryTruck(ctx, d.x, d.y, d.vehicleType, ang); } });
      }
      // Vẽ Xe Shipper ShopiHân đang giao hàng tận nhà
      for (const o of state.activeShopiOrders) {
        const ang = Math.atan2(o.destY - o.y, o.destX - o.x);
        L.push({ y: o.y + 4, ex() { drawShipperMotorbike(ctx, o.x, o.y, ang); } });
      }
      // 4. Lớp ánh đèn thành phố rực rỡ ban đêm (đèn đường, neon trung tâm, nhà mới -> 0 shadowBlur, 60 FPS)
      L.push({
        y: 1e8,
        ex() { drawNightCityLights(ctx, cx, cy, vw, vh); }
      });
    });
  }

  function getAdminSnapshot() {
    const clk = getClockInfo();
    return {
      ts: Date.now(),
      clock: clk,
      totals: {
        customerBots: BOTS.length,
        serviceBots: SERVICE_BOTS.length,
        shipperBots: AI_SHIPPERS.length,
        residentBots: CITY_RESIDENT_BOTS.length,
        clonedBots: CLONED_BOTS.length,
        totalBots: BOTS.length + SERVICE_BOTS.length + AI_SHIPPERS.length + CITY_RESIDENT_BOTS.length + CLONED_BOTS.length,
        totalBotSales: state.totalBotSales || 0,
        totalSupplySpend: state.totalSupplySpend || 0,
        totalTaxPaid: state.totalTaxPaid || 0,
        shopiOrdersDone: state.shopiOrdersDone || 0,
        cinemaTicketsSold: state.cinemaTicketsSold || 0
      },
      venues: VENUES.map((v) => ({
        id: v.id, name: v.name, short: v.short, tx: v.tx, ty: v.ty,
        stock: state.stock[v.id] || 0,
        rev: state.revByVenue[v.id] || 0,
        biz: state.biz[v.id] || {}
      })),
      houses: HOME_LOTS.map((h) => ({
        id: h.id, lotNo: h.lotNo || '', name: h.name, tx: h.tx, ty: h.ty, price: h.price || 300,
        isCustomHouse: !!h.isCustomHouse, occupiedByPlayer: !!h.occupiedByPlayer,
        botsAssigned: CITY_RESIDENT_BOTS.filter((r) => r.homeId === h.id).map((r) => ({ label: r.label, mode: r.mode }))
      })),
      clonedBuildings: ADMIN_CLONED_BLDS,
      clonedBots: CLONED_BOTS.map((cb) => ({ label: cb.label, role: cb.role, bldName: cb.bldName, tx: +(cb.x / TS).toFixed(1), ty: +(cb.y / TS).toFixed(1) })),
      bots: BOTS.map((b) => ({ id: b.id, label: b.tp.label, venueId: b.venueId, tx: +(b.x / TS).toFixed(1), ty: +(b.y / TS).toFixed(1), spd: b.spd, pop: b.popText || '' })),
      serviceBots: SERVICE_BOTS.map((sb) => ({ name: sb.name, venueId: sb.venueId, tx: +(sb.x / TS).toFixed(1), ty: +(sb.y / TS).toFixed(1), say: sb.say })),
      shipperBots: AI_SHIPPERS.map((sh) => ({ label: sh.label, dest: sh.destName, progress: Math.round((sh.progress || 0) * 100), tx: +(sh.x / TS).toFixed(1), ty: +(sh.y / TS).toFixed(1) })),
      residents: CITY_RESIDENT_BOTS.map((rb) => ({ label: rb.label, role: rb.role, homeId: rb.homeId, mode: rb.mode, tx: +(rb.x / TS).toFixed(1), ty: +(rb.y / TS).toFixed(1) })),
      roads: CONNECTOR_ROADS,
      customZones: ADMIN_CUSTOM_ZONES
    };
  }

  function publishWorldTelemetry() {
    const snap = getAdminSnapshot();
    try { localStorage.setItem(WORLD_TELE_KEY, JSON.stringify(snap)); } catch (e) {}
    if (window._hanWorldAdminBc) {
      try { window._hanWorldAdminBc.postMessage({ ev: 'world_telemetry', p: snap }); } catch (e) {}
    }
  }

  // Cầu nối 2 chiều với Admin V2.1 (cả cùng tab lẫn khác tab qua BroadcastChannel & storage)
  if (typeof window.BroadcastChannel === 'function') {
    try {
      const bc = new BroadcastChannel('han-academy-world-local');
      window._hanWorldAdminBc = bc;
      bc.onmessage = (ev) => {
        const d = ev && ev.data;
        if (!d || !d.ev) return;
        if (d.ev === 'admin_action' && d.p) {
          if (d.p.type === 'map_studio_updated') {
            if (d.p.studio) applyStudioData(d.p.studio);
            else { loadMapStudioFromStorage(); void syncMapStudioFromSupabase(true); }
            toast('🗺️ Admin vừa cập nhật Bản đồ, Nhà/Số lô & Tòa nhà nhân đôi!');
            publishWorldTelemetry();
          } else if (d.p.type === 'claim_house' && d.p.house_id) {
            claimPlayerHouse(d.p.house_id);
            publishWorldTelemetry();
          } else if (d.p.type === 'release_house' && d.p.house_id) {
            releasePlayerHouse(d.p.house_id);
            publishWorldTelemetry();
          } else if (d.p.type === 'gift_xu') {
            const myU = (() => { try { const u = JSON.parse(localStorage.getItem('giahan_auth_user_v1') || '{}'); return String(u.username || u.display_name || '').toLowerCase(); } catch (_) { return ''; } })();
            const tg = String(d.p.target_uid || 'ALL').toLowerCase();
            if (tg === 'all' || !myU || tg === myU) {
              const amt = Math.max(1, Math.floor(Number(d.p.amount) || 0));
              if (window.HAN_WALLET && typeof window.HAN_WALLET.add === 'function') {
                window.HAN_WALLET.add(amt, '🎁 Quà từ Admin: ' + (d.p.reason || 'Thưởng hệ thống'));
              }
              snd(880, 0.16, 'triangle', 0.1);
              if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(12, '💰', '#facc15');
              toast('🎁 ADMIN TẶNG QUÀ: +' + fmtXu(amt) + ' — ' + (d.p.reason || 'Chúc bạn chơi vui vẻ!'));
            }
          } else if (d.p.type === 'system_notice') {
            const myU = (() => { try { const u = JSON.parse(localStorage.getItem('giahan_auth_user_v1') || '{}'); return String(u.username || u.display_name || '').toLowerCase(); } catch (_) { return ''; } })();
            const tg = String(d.p.target_uid || 'ALL').toLowerCase();
            if (tg === 'all' || !myU || tg === myU) {
              const ico = d.p.level === 'warn' ? '⚠️' : (d.p.level === 'gift' ? '🎉' : '📢');
              snd(660, 0.12, 'triangle', 0.08);
              toast(ico + ' [THÔNG BÁO HỆ THỐNG' + (tg === 'all' ? '' : ' RIÊNG') + ']: ' + (d.p.message || ''));
            }
          } else if (d.p.type === 'admin_chat') {
            const myU = (() => { try { const u = JSON.parse(localStorage.getItem('giahan_auth_user_v1') || '{}'); return String(u.username || u.display_name || '').toLowerCase(); } catch (_) { return ''; } })();
            const tg = String(d.p.target_uid || '').toLowerCase();
            if (!tg || tg === 'all' || !myU || tg === myU) {
              try {
                const msgs = JSON.parse(localStorage.getItem('han_social_msgs_v1') || '[]') || [];
                msgs.unshift({ from: '👑 Admin ' + (d.p.sender || ''), to: 'me', body: d.p.message || '', at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) });
                localStorage.setItem('han_social_msgs_v1', JSON.stringify(msgs.slice(0, 50)));
              } catch (_) {}
              snd(740, 0.1, 'sine', 0.08);
              toast('💬 Tin nhắn từ Admin: ' + String(d.p.message || '').slice(0, 80));
            }
          } else if (d.p.type === 'set_world_time') {
            const hr = Number(d.p.hour);
            if (Number.isFinite(hr)) {
              if (window.HAN_CLOCK) window.HAN_CLOCK.hour = hr;
              if (typeof ENGINE !== 'undefined') ENGINE.hr = hr;
              toast('🕒 Admin đã chỉnh giờ Thành phố sang ' + Math.floor(hr) + ':00!');
              publishWorldTelemetry();
            }
          } else if (d.p.type === 'set_weather') {
            const w = String(d.p.weather || 'clear');
            if (w === 'fireworks' && window.HAN_FESTIVAL && window.HAN_FESTIVAL.startFireworks) {
              window.HAN_FESTIVAL.startFireworks('🎆 Pháo hoa do Admin kích hoạt!', 35);
            } else if (w === 'snow' && window.HAN_GFX && window.HAN_GFX.setMode) {
              window.HAN_GFX.setMode('xmas_ny');
            } else if (w === 'storm' && window.HAN_EVENTS && window.HAN_EVENTS.spawn) {
              window.HAN_EVENTS.spawn('storm_tide');
            }
            toast('🌤️ Admin đã đổi thời tiết / sự kiện thành: ' + w.toUpperCase());
          } else if (d.p.type === 'set_economy_mult') {
            window._hanAdminEconMult = Math.max(0.5, Math.min(5, Number(d.p.mult) || 1));
            toast('💰 Admin đã bật hệ số sự kiện kinh tế ×' + window._hanAdminEconMult + '!');
          } else if (d.p.type === 'maintenance_mode') {
            let ov = document.getElementById('hanMaintOverlay');
            if (d.p.enabled) {
              if (!ov) {
                ov = document.createElement('div');
                ov.id = 'hanMaintOverlay';
                ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(7,19,31,0.92);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:Segoe UI,sans-serif';
                document.body.appendChild(ov);
              }
              ov.innerHTML = '<div style="font-size:44px;margin-bottom:10px">🛠️</div><h2 style="margin:0 0 8px;color:#38bdf8">HỆ THỐNG ĐANG BẢO TRÌ</h2><p style="max-width:460px;opacity:.9">' + esc(d.p.message || 'Admin đang nâng cấp bản đồ & tính năng mới. Vui lòng quay lại sau ít phút!') + '</p>';
              ov.style.display = 'flex';
            } else if (ov) {
              ov.style.display = 'none';
              toast('✅ Hệ thống đã mở lại sau bảo trì!');
            }
          } else if (d.p.type === 'laws_updated' && d.p.laws) {
            window._hanAdminLaws = d.p.laws;
            try { localStorage.setItem('han_admin_laws_v1', JSON.stringify(d.p.laws)); } catch (_) {}
            snd(700, 0.14, 'triangle', 0.08);
            toast('⚖️ Quốc hội / Admin vừa ban hành Bộ Luật mới (Thuế: ' + (d.p.laws.taxRate ?? 10) + '% · Phạt: ' + (d.p.laws.undeclaredFine ?? 60) + ' Xu)!');
          } else if (d.p.type === 'admin_fine') {
            const myU = (() => { try { const u = JSON.parse(localStorage.getItem('giahan_auth_user_v1') || '{}'); return String(u.username || u.display_name || '').toLowerCase(); } catch (_) { return ''; } })();
            const tg = String(d.p.target_uid || '').toLowerCase();
            if (!tg || tg === 'all' || !myU || tg === myU) {
              const fineAmt = Math.max(0, Math.floor(Number(d.p.amount) || 0));
              if (fineAmt > 0 && window.HAN_WALLET && typeof window.HAN_WALLET.spend === 'function') {
                window.HAN_WALLET.spend(fineAmt, '⚖️ Phạt hành chính Tòa án: ' + (d.p.reason || 'Vi phạm luật TP'));
              }
              snd(260, 0.22, 'sawtooth', 0.09);
              toast('⚖️ [BIÊN BẢN PHẠT TÒA ÁN]: −' + fmtXu(fineAmt) + ' — ' + (d.p.reason || 'Vi phạm quy định thành phố'));
            }
          } else if (d.p.type === 'admin_pardon') {
            const myU = (() => { try { const u = JSON.parse(localStorage.getItem('giahan_auth_user_v1') || '{}'); return String(u.username || u.display_name || '').toLowerCase(); } catch (_) { return ''; } })();
            const tg = String(d.p.target_uid || '').toLowerCase();
            if (!tg || tg === 'all' || !myU || tg === myU) {
              snd(820, 0.14, 'triangle', 0.09);
              toast('🕊️ [LỆNH ÂN XÁ]: Admin đã xóa án phạt & khôi phục quyền công dân cho bạn!');
            }
          } else if (d.p.type === 'live_court_open') {
            LIVE_COURT.active = true;
            LIVE_COURT.caseTitle = d.p.caseTitle || 'Phiên tòa công khai';
            LIVE_COURT.defendant = d.p.defendant || '';
            LIVE_COURT.charges = d.p.charges || '';
            LIVE_COURT.verdict = '';
            showLiveCourtOverlay(true, LIVE_COURT);
            deployPoliceSquad('court_guard', LIVE_COURT.defendant, COURT_TX, COURT_TY, 12);
            if (d.p.summon && typeof ENGINE !== 'undefined' && ENGINE.load) {
              ENGINE.load('city', COURT_TX, COURT_TY + 2.2);
            }
            snd(520, 0.18, 'triangle', 0.1);
            toast('⚖️ CHÁNH ÁN ADMIN ĐÃ KHAI MẠC PHIÊN TÒA TRỰC TIẾP: ' + LIVE_COURT.caseTitle + '!');
          } else if (d.p.type === 'live_court_verdict') {
            LIVE_COURT.verdict = d.p.verdictText || 'Đã tuyên án';
            showLiveCourtOverlay(true, LIVE_COURT);
            snd(440, 0.16, 'triangle', 0.1);
            setTimeout(() => snd(330, 0.22, 'triangle', 0.1), 220);
            toast('🔨 GÕ BÚA TUYÊN ÁN: ' + LIVE_COURT.verdict);
          } else if (d.p.type === 'live_court_close') {
            LIVE_COURT.active = false;
            showLiveCourtOverlay(false);
            toast('⚖️ Phiên tòa trực tiếp đã bế mạc.');
          } else if (d.p.type === 'deploy_police') {
            deployPoliceSquad(d.p.mode || 'patrol', d.p.target_uid || '', d.p.tx, d.p.ty, d.p.count || 12);
            publishWorldTelemetry();
          } else if (d.p.type === 'teleport_player') {
            const myU = (() => { try { const u = JSON.parse(localStorage.getItem('giahan_auth_user_v1') || '{}'); return String(u.username || u.display_name || '').toLowerCase(); } catch (_) { return ''; } })();
            const tg = String(d.p.target_uid || '').toLowerCase();
            if (!tg || tg === 'all' || !myU || tg === myU) {
              const tx = Number(d.p.tx), ty = Number(d.p.ty);
              if (Number.isFinite(tx) && Number.isFinite(ty) && typeof ENGINE !== 'undefined' && ENGINE.load) {
                ENGINE.load('city', tx, ty);
                snd(780, 0.12, 'sine', 0.08);
                toast('✨ Admin đã dịch chuyển bạn tới tọa độ (' + tx + ', ' + ty + ')!');
              }
            }
          }
        } else if (d.ev === 'request_world_snapshot') {
          publishWorldTelemetry();
        }
      };
    } catch (e) {}
  }
  window.addEventListener('storage', (e) => {
    if (e && e.key === MAP_STUDIO_KEY) loadMapStudioFromStorage();
  });
  setInterval(publishWorldTelemetry, 2200);
  setTimeout(publishWorldTelemetry, 600);

  window.HAN_COMMERCE = {
    openCinema: openCinemaModal,
    openSupply: openSupplyModal,
    openShopi: openShopiModal,
    openBusiness: openBusinessModal,
    settleCycle: settleBusinessCycle,
    state: () => state,
    bots: () => BOTS,
    venues: VENUES,
    houses: HOME_LOTS,
    residents: CITY_RESIDENT_BOTS,
    roads: () => CONNECTOR_ROADS,
    customZones: () => ADMIN_CUSTOM_ZONES,
    applyMapStudio: (data) => { if (data) applyStudioData(data); else loadMapStudioFromStorage(); publishWorldTelemetry(); },
    syncFromSupabase: syncMapStudioFromSupabase,
    getAdminSnapshot,
    deployPolice: deployPoliceSquad,
    policeSquad: () => POLICE_SQUAD,
    liveCourt: () => LIVE_COURT,
    claimHouse: claimPlayerHouse,
    releaseHouse: releasePlayerHouse,
    replyToAdmin: (text) => {
      const msg = String(text || '').trim();
      if (!msg) return false;
      const u = (() => { try { return JSON.parse(localStorage.getItem('giahan_auth_user_v1') || '{}'); } catch (_) { return {}; } })();
      const uid = String(u.username || u.display_name || 'guest').toLowerCase();
      if (window._hanWorldAdminBc) {
        try { window._hanWorldAdminBc.postMessage({ ev: 'user_chat_reply', p: { uid, name: u.display_name || uid, text: msg, at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) } }); } catch (_) {}
      }
      return true;
    }
  };
})();
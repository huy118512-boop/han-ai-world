'use strict';
/* ===== MODULE 27: SMARTPHONE CÁ NHÂN (HÂN-OS) · DỌN GỌN HUD · CỬA HÀNG ĐIỆN THOẠI =====
   - Giải quyết hoàn toàn tình trạng nhiều nút/khung rườm rà trên màn hình:
     * Tự động ẩn & gom toàn bộ nút rời (Luật & Bỏ phiếu, Điểm nóng & Chỉ số, Lễ hội & Pháo hoa,
       Đồ họa 2.5D...) vào gọn bên trong chiếc SMARTPHONE cầm tay ở góc dưới phải.
     * Bấm phím [P] hoặc nút "📱 Điện thoại" để rút máy lên xem ngay, không che mất nhân vật.
   - Hệ thống mua & nâng cấp đời máy Smartphone cho từng người chơi:
     * Máy Phổ thông (0 Xu — tặng kèm): Nghe gọi 113/114/115 & Cài đặt Đồ họa.
     * HânPhone Lite (80 Xu): Mở thêm Bưu điện, Công dân/Bỏ phiếu, Văn hóa, Biển & Câu cá.
     * HânPhone Pro (220 Xu): Mở thêm Lễ hội/Pháo hoa, Nhà & Bàn Thờ, Thú y & Spa, Camera Check-in.
     * HânPhone Ultra 5G (450 Xu): Khung Titan Vàng, mở full toàn bộ App + Gọi xe dịch chuyển nhanh + 5 Hình nền đẹp. */
(() => {
  if (window.HAN_PHONE) return;

  const PHONE_KEY = 'han_smartphone_v1';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  const MODELS = [
    { id: 'basic', name: 'Máy Phổ Thông', price: 0, tier: 0, frame: '#334155', accent: '#94a3b8', desc: 'Miễn phí · Gọi khẩn cấp 113/114/115 & Chỉnh đồ họa.' },
    { id: 'lite',  name: 'HânPhone Lite', price: 80, tier: 1, frame: '#1e3a8a', accent: '#38bdf8', desc: 'Mở app Bưu điện, Công dân/Luật, Biển & Văn hóa.' },
    { id: 'pro',   name: 'HânPhone Pro',  price: 220, tier: 2, frame: '#312e81', accent: '#a855f7', desc: 'Mở thêm Lễ hội, Nhà & Bàn Thờ, Thú y, Camera Check-in.' },
    { id: 'ultra', name: 'HânPhone Ultra 5G', price: 450, tier: 3, frame: '#78350f', accent: '#facc15', desc: 'Khung Titan Vàng · Full App + Gọi xe dịch chuyển nhanh + Hình nền.' }
  ];

  const WALLPAPERS = [
    { id: 'xmas',   name: 'Đêm Noel 2027',    bg: 'linear-gradient(165deg,#0f172a 0%,#1e3a5f 55%,#7f1d1d 100%)' },
    { id: 'ocean',  name: 'Biển Đông Xanh',   bg: 'linear-gradient(165deg,#0c4a6e 0%,#0284c7 55%,#0f766e 100%)' },
    { id: 'sunset', name: 'Hoàng Hôn Hội An', bg: 'linear-gradient(165deg,#451a03 0%,#b45309 55%,#7c2d12 100%)' },
    { id: 'dark',   name: 'Đen Titan Tối Giản', bg: 'linear-gradient(165deg,#090d16 0%,#1e293b 100%)' },
    { id: 'aurora', name: 'Cực Quang Tím',    bg: 'linear-gradient(165deg,#1e1b4b 0%,#4c1d95 55%,#0f766e 100%)' }
  ];

  const state = (() => {
    const def = { modelId: 'basic', wallpaper: 'xmas', silent: false, battery: 98 };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(PHONE_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveState = () => { try { localStorage.setItem(PHONE_KEY, JSON.stringify(state)); } catch (e) {} };
  const getModel = () => MODELS.find((m) => m.id === state.modelId) || MODELS[0];
  const getWall = () => WALLPAPERS.find((w) => w.id === state.wallpaper) || WALLPAPERS[0];

  /* --- 1. DỌN GỌN TOÀN BỘ NÚT RỜI RẠC TRÊN THANH HUD #ctl --- */
  const CLUTTER_BTN_IDS = [ // danh sách nút có id cần ẩn khỏi HUD
    'mb', 'garBtn', 'hanActBtn', 'hanAiBtn', 'hanOnline', 'setBtn', // bản đồ, gara, hành động, AI, online, cài đặt
    'skiQuickBtn', 'petQuickBtn', 'topTrunkBtn', // trượt tuyết, thú cưng, cốp xe
    'lawQuickBtn', 'evQuickBtn', 'festQuickBtn', 'gfxQuickBtn' // luật, sự kiện, lễ hội, đồ họa
  ]; // hết danh sách
  const hideSt = document.createElement('style'); // tạo thẻ style riêng cho việc ẩn nút
  hideSt.textContent = '#ctl > *:not(#clkPill):not(#menuToggleBtn):not(:has(#clkPill)) { display: none !important; }'; // ẩn cả nút Xây, Nhà, zoom và nút thêm vào sau
  document.head.appendChild(hideSt); // gắn style vào trang
  function declutterHud() { // ẩn thêm theo id, phòng khi nút nằm ngoài #ctl
    CLUTTER_BTN_IDS.forEach((id) => { // duyệt từng id
      const el = document.getElementById(id); // tìm phần tử
      if (el) el.style.setProperty('display', 'none', 'important'); // có thì ẩn hẳn
    }); // hết vòng lặp
  } // hết hàm
  declutterHud();
  setTimeout(declutterHud, 300);
  setTimeout(declutterHud, 1200);

  /* --- 2. TẠO CSS & KHUNG SMARTPHONE HIỆN ĐẠI GÓC DƯỚI PHẢI --- */
  const st = document.createElement('style');
  st.textContent = `
    #hanPhoneToggle {
      position: fixed; right: 14px; bottom: 16px; z-index: 44;
      display: flex; align-items: center; gap: 6px;
      padding: 8px 13px; border-radius: 999px; cursor: pointer;
      background: rgba(15,23,42,0.92); color: #f8fafc;
      border: 1.5px solid #38bdf8; font-weight: 700; font-size: 12.5px;
      box-shadow: 0 8px 22px rgba(0,0,0,0.48); transition: transform .15s ease;
    }
    #hanPhoneToggle:hover { transform: translateY(-2px); }
    #hanPhoneShell {
      position: fixed; right: 14px; bottom: 62px; z-index: 45;
      width: min(276px, calc(100vw - 24px)); height: min(472px, calc(100vh - 82px));
      max-height: calc(100vh - 82px); border-radius: 28px; padding: 9px;
      box-sizing: border-box; display: none; flex-direction: column;
      box-shadow: 0 20px 50px rgba(0,0,0,0.68), inset 0 0 0 2px rgba(255,255,255,0.14);
      font-family: 'Segoe UI', Arial, sans-serif; color: #f8fafc; user-select: none;
    }
    #civic {
      max-height: 86vh !important; overflow-y: auto !important; z-index: 46 !important;
      box-sizing: border-box;
    }
    #hanPhoneScreen {
      flex: 1; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column;
      position: relative; border: 1px solid rgba(255,255,255,0.15);
      min-height: 0; /* cho phép màn hình co vừa khung máy */
    }
    .hpStatus {
      display: flex; justify-content: space-between; align-items: center;
      padding: 7px 13px 4px; font-size: 10.5px; font-weight: 700; letter-spacing: .2px;
      background: rgba(0,0,0,0.22);
    }
    .hpIsland {
      width: 68px; height: 14px; border-radius: 10px; background: #020617;
      margin: 0 auto; display: flex; align-items: center; justify-content: center; font-size: 8px; color: #94a3b8;
    }
    .hpBody {
      flex: 1; padding: 8px 10px; overflow-y: auto; /* chiếm phần còn lại, dài quá thì cuộn dọc */
      min-height: 0; /* thiếu dòng này thì flex item không co lại nên không cuộn được */
      scroll-behavior: smooth; overscroll-behavior: contain; /* cuộn mượt, không kéo theo trang game */
    }
    .hpGrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 6px; padding-bottom: 8px; } /* chừa đáy để nhãn hàng cuối không sát viền */
    .hpApp {
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 4px; padding: 7px 3px; border-radius: 13px; border: 1px solid rgba(255,255,255,0.14);
      background: rgba(15,23,42,0.56); color: #f8fafc; cursor: pointer; font-size: 10px;
      transition: transform .12s ease, background .12s ease;
    }
    .hpApp:hover { transform: scale(1.04); background: rgba(30,41,59,0.82); }
    .hpApp.locked { opacity: 0.45; }
    .hpAppIco { font-size: 20px; line-height: 1; }
    .hpHomeBar {
      height: 18px; display: flex; align-items: center; justify-content: center;
      background: rgba(0,0,0,0.25); cursor: pointer;
    }
    .hpHomeBar i { width: 88px; height: 4px; border-radius: 4px; background: rgba(255,255,255,0.65); display: block; }
    .hpRow {
      display: flex; justify-content: space-between; align-items: center; gap: 6px;
      padding: 6px 8px; margin-top: 5px; border-radius: 9px;
      background: rgba(15,23,42,0.66); border: 1px solid rgba(255,255,255,0.12); font-size: 11px;
    }
    .hpBtn {
      padding: 4px 8px; border-radius: 7px; border: 1px solid #38bdf8;
      background: rgba(56,189,248,0.22); color: #f8fafc; font-size: 10.5px; cursor: pointer; font-weight: 600;
    }
  `;
  document.head.appendChild(st);

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'hanPhoneToggle';
  document.body.appendChild(toggleBtn);

  const shell = document.createElement('div');
  shell.id = 'hanPhoneShell';
  shell.innerHTML = '<div id="hanPhoneScreen"></div>';
  document.body.appendChild(shell);

  let isOpen = false;
  let curView = 'home'; // 'home' | 'store' | 'gfx' | 'taxi'

  function getClockStr() {
    const clk = window.HAN_CLOCK; // đồng hồ game (module 08)
    if (clk && typeof clk.hhmm === 'function') return clk.hhmm(); // ưu tiên chuỗi giờ có sẵn
    let hr = 14.5; // giờ dự phòng nếu không có đồng hồ nào
    if (clk && typeof clk.hour === 'function') hr = clk.hour(); // hour là hàm thì phải gọi
    else if (clk && typeof clk.hour === 'number') hr = clk.hour; // vẫn hỗ trợ kiểu số
    else if (typeof ENGINE !== 'undefined' && typeof ENGINE.hr === 'number') hr = ENGINE.hr; // lấy giờ từ ENGINE
    const h = Math.floor(hr) % 24;
    const m = Math.floor((hr - Math.floor(hr)) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  function updateToggleBadge() {
    const md = getModel();
    const evCnt = (window.HAN_EVENTS && Array.isArray(window.HAN_EVENTS.active)) ? window.HAN_EVENTS.active.length : 0;
    toggleBtn.style.borderColor = md.accent;
    toggleBtn.innerHTML = '📱 ' + esc(md.name) + ' [P]' +
      (evCnt > 0 ? ' <span style="background:#ef4444;color:#fff;border-radius:99px;padding:0 5px;font-size:10px">' + evCnt + '</span>' : '');
  }

  function closePhone() {
    isOpen = false;
    shell.style.display = 'none';
  }

  function openPhone(view) {
    isOpen = true;
    curView = view || 'home';
    declutterHud();
    renderPhone();
    shell.style.display = 'flex';
  }

  function togglePhone() {
    if (isOpen) closePhone(); else openPhone('home');
  }

  /* --- 3. DANH SÁCH ỨNG DỤNG TRÊN SMARTPHONE --- */
  function findCtl(id, re, skip) { // tìm nút gốc đã ẩn, theo id hoặc theo chữ trên nút
    if (id) return document.getElementById(id); // có id thì lấy thẳng
    const list = document.querySelectorAll('#ctl button, #ctl span, #mobileMenu button'); // các nút ứng viên
    return Array.from(list).find((el) => { // lấy nút đầu tiên khớp
      const t = (el.textContent || '').trim(); // chữ trên nút
      return re.test(t) && !(skip && skip.test(t)); // khớp mẫu và không thuộc mẫu loại trừ
    }); // hết tìm
  } // hết findCtl
  function pressCtl(id, re, skip) { // bấm hộ nút gốc
    const el = findCtl(id, re, skip); // tìm nút
    if (!el) return toast('Tính năng này chưa sẵn sàng ở đây!'); // không thấy thì báo
    closePhone(); // cất điện thoại
    setTimeout(() => el.click(), 0); // bấm sau khi cú chạm hiện tại xử lý xong
  } // hết pressCtl
  const ZOOM_OUT = /^(🔍)?\s*[-−–➖]$/; // chữ của nút thu nhỏ
  const ZOOM_PCT = /\d+\s*%/; // chữ của nút phần trăm
  const ZOOM_IN = /^(🔍)?\s*[+＋➕]$/; // chữ của nút phóng to

  const APPS = [
    { id: 'sos',     ico: '🚨', name: '113·114·115', minTier: 0, run() { closePhone(); if (window.HAN_EVENTS) window.HAN_EVENTS.open(); } },
    { id: 'gfx',     ico: '🎨', name: 'Đồ họa 2.5D', minTier: 0, run() { curView = 'gfx'; renderPhone(); } },
    { id: 'store',   ico: '🏪', name: 'Mua Máy',     minTier: 0, run() { curView = 'store'; renderPhone(); } },
    { id: 'post',    ico: '📮', name: 'Bưu điện',    minTier: 1, run() { closePhone(); if (window.HAN_POST) window.HAN_POST.open('inbox'); } },
    { id: 'law',     ico: '⚖️', name: 'Công dân',    minTier: 1, run() { closePhone(); if (window.HAN_CIVIC_LAW) window.HAN_CIVIC_LAW.openLaw('vote'); } },
    { id: 'sea',     ico: '🌊', name: 'Biển & CSB',  minTier: 1, run() { closePhone(); if (window.HAN_SEA) window.HAN_SEA.openBeach(); } },
    { id: 'culture', ico: '🏛️', name: 'Văn hóa',     minTier: 1, run() { closePhone(); if (window.HAN_CIVIC_LAW) window.HAN_CIVIC_LAW.openCulture('quiz'); } },
    { id: 'fest',    ico: '🎆', name: 'Lễ hội',      minTier: 2, run() { closePhone(); if (window.HAN_FESTIVAL) window.HAN_FESTIVAL.open('fireworks'); } },
    { id: 'home',    ico: '🪔', name: 'Nhà & Thờ',   minTier: 2, run() { closePhone(); if (window.HAN_HOME_ALTAR) window.HAN_HOME_ALTAR.openDecor(); } },
    { id: 'vet',     ico: '🩺', name: 'Thú y Spa',   minTier: 2, run() { closePhone(); if (window.HAN_VET) window.HAN_VET.open(); } },
    { id: 'cam',     ico: '📸', name: 'Chụp Ảnh',    minTier: 2, run() {
      closePhone();
      const cv = document.getElementById('cv');
      if (!cv) return toast('Không tìm thấy khung hình!');
      const a = document.createElement('a');
      a.download = 'hanphone_photo_' + Date.now() + '.png';
      a.href = cv.toDataURL('image/png');
      a.click();
      snd(920, 0.08, 'triangle', 0.08);
      toast('📸 Đã chụp & lưu ảnh từ ' + getModel().name + '!');
    } },
    { id: 'taxi',    ico: '🚖', name: 'Gọi Xe TP',   minTier: 3, run() { curView = 'taxi'; renderPhone(); } },
    { id: 'hantech', ico: '🔬', name: 'HânTech PC',  minTier: 0, run() { closePhone(); if (window.HAN_TECH) window.HAN_TECH.openShowroom('laptop'); } },
    { id: 'laptop',  ico: '💻', name: 'Mở Laptop',   minTier: 0, run() { closePhone(); if (window.HAN_COMPUTER) window.HAN_COMPUTER.open('laptop'); } },
    { id: 'social',  ico: '💬', name: 'Bạn & Vị trí',minTier: 0, run() { curView = 'social'; renderPhone(); } },
    { id: 'garage',  ico: '🏎️', name: 'Gara Siêu xe',minTier: 0, run() { closePhone(); if (window.HAN_GARAGE) window.HAN_GARAGE.open('super'); } },
    { id: 'shopi',   ico: '🛒', name: 'ShopiHân',    minTier: 0, run() { closePhone(); if (window.HAN_COMMERCE) window.HAN_COMMERCE.openShopi(); } },
    { id: 'supply',  ico: '🚛', name: 'Nhập Hàng',   minTier: 0, run() { closePhone(); if (window.HAN_COMMERCE) window.HAN_COMMERCE.openSupply(); } },
    { id: 'cinema',  ico: '🎬', name: 'Rạp Phim',    minTier: 0, run() { closePhone(); if (window.HAN_COMMERCE) window.HAN_COMMERCE.openCinema(); } },
    { id: 'biz',     ico: '🏢', name: 'Quản Lý DN',  minTier: 0, run() { closePhone(); if (window.HAN_COMMERCE) window.HAN_COMMERCE.openBusiness(); } },
    { id: 'map',     ico: '🗺️', name: 'Bản đồ',      minTier: 0, run() { pressCtl('mb'); } }, // mở bản đồ
    { id: 'build',   ico: '🔨', name: 'Xây nhà',     minTier: 0, run() { pressCtl(null, /xây/i); } }, // nút Xây
    { id: 'coliv',   ico: '🏠', name: 'Ở chung nhà', minTier: 0, run() { pressCtl(null, /nhà/i, /xây/i); } }, // nút Nhà
    { id: 'mycar',   ico: '🚗', name: 'Xe của tôi',  minTier: 0, run() { pressCtl('garBtn'); } }, // gara xe
    { id: 'action',  ico: '🙌', name: 'Hành động',   minTier: 0, run() { pressCtl('hanActBtn'); } }, // hành động
    { id: 'ai',      ico: '🤖', name: 'Hân AI',      minTier: 0, run() { pressCtl('hanAiBtn'); } }, // trợ lý Hân
    { id: 'online',  ico: '🟢', name: 'Online',      minTier: 0, run() { pressCtl('hanOnline'); } }, // người đang online
    { id: 'zoom',    ico: '🔍', name: 'Thu phóng',   minTier: 0, run() { curView = 'zoom'; renderPhone(); } }, // màn zoom
    { id: 'setting', ico: '⚙️', name: 'Cài đặt',     minTier: 0, run() { pressCtl('setBtn'); } }, // cài đặt
    { id: 'pet',     ico: '🐾', name: 'Thú cưng',    minTier: 0, run() { pressCtl('petQuickBtn'); } }, // thú cưng
    { id: 'trunk',   ico: '🧳', name: 'Cốp xe',      minTier: 0, run() { pressCtl('topTrunkBtn'); } }, // cốp xe
    { id: 'ski',     ico: '⛷️', name: 'Trượt tuyết', minTier: 0, run() { pressCtl('skiQuickBtn'); } } // trượt tuyết
  ];

  const TAXI_STOPS = [
    { name: 'Quảng trường Trung tâm', tx: 35.0, ty: 44.0 },
    { name: '🌊 Bãi biển & Cầu Câu cá', tx: 101.5, ty: 53.0 },
    { name: '⛪ Nhà thờ Lớn', tx: 4.0, ty: 54.0 }, // khớp vị trí Nhà thờ Lớn ở module 24
    { name: '🛕 Chùa An Lạc', tx: 4.0, ty: 70.0 }, // khớp vị trí Chùa An Lạc ở module 24
    { name: '⭐ Nghĩa trang Liệt sĩ', tx: 86.0, ty: 90.0 }, // khớp vị trí Nghĩa trang Liệt sĩ ở module 24
    { name: '🪦 Nghĩa trang & Bia Mộ Tổ', tx: 80.0, ty: 90.0 }, // khớp vị trí Nghĩa trang Dân sự ở module 24
    { name: '📮 Bưu điện & Shipper', tx: 50.5, ty: 88.5 },
    { name: '🔬 Nhà máy Chip HânTech', tx: 66.0, ty: 80.5 },
    { name: '🎬 Rạp Chiếu Phim Hân Cinema', tx: 64.0, ty: 44.5 },
    { name: '🚛 Kho Đầu Mối & Container', tx: 78.0, ty: 80.5 }
  ];

  function buyModel(m) {
    const cur = getModel();
    if (m.tier <= cur.tier) {
      state.modelId = m.id;
      saveState();
      toast('📱 Đang sử dụng ' + m.name + '!');
      renderPhone();
      updateToggleBadge();
      return;
    }
    const diff = Math.max(0, m.price - cur.price);
    if (diff > 0 && window.HAN_WALLET && !window.HAN_WALLET.spend(diff, 'Mua / Nâng cấp ' + m.name)) return;
    state.modelId = m.id;
    saveState();
    snd(860, 0.14, 'triangle', 0.09);
    if (typeof ITM !== 'undefined' && ITM.burst) ITM.burst(10, '📱', m.accent);
    toast('🎉 Chúc mừng! Bạn đã sở hữu ' + m.name + (diff > 0 ? (' (bù ' + fmtXu(diff) + ')') : '') + '!');
    curView = 'home';
    renderPhone();
    updateToggleBadge();
  }

  function fitAppRows(scr) { // giãn khe hàng để mép dưới không cắt ngang một hàng app
    const body = scr.querySelector('.hpBody'), grid = scr.querySelector('.hpGrid'); // vùng cuộn + lưới app
    if (!body || !grid || !body.clientHeight) return; // không ở màn chính hoặc đang ẩn thì thôi
    const apps = [...grid.querySelectorAll('.hpApp')]; // toàn bộ icon
    const top = grid.offsetTop, limit = body.offsetTop + body.clientHeight - 4; // đỉnh lưới + đáy nhìn thấy (chừa 4px)
    const ends = []; // đáy của từng hàng (3 app một hàng)
    for (let i = 0; i < apps.length; i += 3) ends.push(Math.max(...apps.slice(i, i + 3).map((a) => a.offsetTop + a.offsetHeight))); // lấy app cao nhất hàng
    const n = ends.filter((e) => e <= limit).length; // số hàng nằm trọn trong khung
    if (n < 2 || n === ends.length || ends[0] <= top) return; // không cần hoặc không thể giãn
    grid.style.rowGap = (8 + (limit - ends[n - 1]) / (n - 1)) + 'px'; // chia phần dư vào các khe hàng
  }

  function renderPhone() {
    const md = getModel();
    const wl = getWall();
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    shell.style.background = md.frame;

    const scr = shell.querySelector('#hanPhoneScreen');
    scr.style.background = wl.bg;

    let bodyHtml = '';
    if (curView === 'home') {
      const safety = (window.HAN_SEA && window.HAN_SEA.safety) ? window.HAN_SEA.safety() : { safe: true };
      bodyHtml =
        '<div style="background:rgba(0,0,0,0.28);border-radius:12px;padding:7px 9px;display:flex;justify-content:space-between;align-items:center">' +
        '<div><div style="font-size:11px;opacity:.85">' + esc(md.name) + '</div><div style="font-size:13.5px;font-weight:800;color:#fde047">💰 ' + esc(fmtXu(xu)) + '</div></div>' +
        '<div style="text-align:right;font-size:10px">' + (safety.safe ? '🟢 Biển êm' : '🔴 Cấm tắm') + '<br>' + (window.HAN_GFX ? esc(window.HAN_GFX.getMode()) : '2.5D') + '</div></div>' +
        '<div class="hpGrid">' +
        APPS.map((a) => {
          const locked = md.tier < a.minTier;
          return '<button class="hpApp' + (locked ? ' locked' : '') + '" data-app="' + a.id + '">' +
            '<span class="hpAppIco">' + a.ico + '</span>' +
            '<span>' + esc(a.name) + (locked ? ' 🔒' : '') + '</span></button>';
        }).join('') +
        '</div>' +
        (md.tier < 3
          ? '<div style="margin-top:9px;text-align:center"><button id="hpUpNow" class="hpBtn">✨ Nâng cấp đời máy để mở khóa full App</button></div>'
          : '<div style="margin-top:8px;text-align:center;font-size:10px;opacity:.8">👑 HânPhone Ultra 5G · Đã mở khóa 100% tính năng</div>');
    } else if (curView === 'store') {
      bodyHtml =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">' +
        '<b>🏪 Cửa hàng Hân Mobile</b><button id="hpBack" class="hpBtn">← Home</button></div>' +
        '<div style="font-size:10.5px;opacity:.85;margin-bottom:4px">Thu cũ đổi mới: chỉ cần bù phần chênh lệch Xu!</div>' +
        MODELS.map((m) => {
          const owned = (m.id === md.id);
          const diff = Math.max(0, m.price - md.price);
          return '<div class="hpRow"><div><b>' + esc(m.name) + '</b><div style="font-size:10px;opacity:.82">' + esc(m.desc) + '</div></div>' +
            (owned ? '<span style="color:#4ade80;font-weight:700;font-size:10px">Đang dùng</span>'
              : '<button class="hpBtn hpBuyM" data-id="' + m.id + '">' + (m.tier < md.tier ? 'Đổi' : fmtXu(diff)) + '</button>') +
            '</div>';
        }).join('') +
        '<div style="margin-top:8px;font-size:11px;font-weight:700">🖼️ Đổi Hình nền (Wallpaper)</div>' +
        '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">' +
        WALLPAPERS.map((w) => '<button class="hpBtn hpWall" data-id="' + w.id + '" style="border-color:' + (w.id === state.wallpaper ? '#facc15' : '#475569') + '">' + esc(w.name) + '</button>').join('') +
        '</div>';
    } else if (curView === 'gfx') {
      const modes = (window.HAN_GFX && window.HAN_GFX.modes) || [];
      const curG = window.HAN_GFX ? window.HAN_GFX.getMode() : 'xmas_ny';
      bodyHtml =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">' +
        '<b>🎨 Cài đặt Đồ họa</b><button id="hpBack" class="hpBtn">← Home</button></div>' +
        modes.map((m) => '<div class="hpRow"><div><b>' + esc(m.short) + '</b><div style="font-size:9.5px;opacity:.8">' + esc(m.desc) + '</div></div>' +
          '<button class="hpBtn hpSetGfx" data-id="' + m.id + '">' + (m.id === curG ? '✓' : 'Chọn') + '</button></div>').join('');
    } else if (curView === 'taxi') {
      bodyHtml =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">' +
        '<b>🚖 Hân-Go (Gọi xe nhanh)</b><button id="hpBack" class="hpBtn">← Home</button></div>' +
        '<div style="font-size:10.5px;opacity:.85;margin-bottom:4px">Đặc quyền HânPhone Ultra 5G · Miễn phí dịch chuyển nhanh:</div>' +
        TAXI_STOPS.map((s, i) => '<div class="hpRow"><span>' + esc(s.name) + '</span>' +
          '<button class="hpBtn hpGoStop" data-i="' + i + '">Đi ngay</button></div>').join('');
    } else if (curView === 'zoom') { // màn hình thu phóng
      const pct = findCtl(null, ZOOM_PCT); // nút phần trăm gốc
      bodyHtml = // dựng giao diện
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">' + // hàng tiêu đề
        '<b>🔍 Thu phóng</b><button id="hpBack" class="hpBtn">← Home</button></div>' + // nút quay lại
        '<div class="hpRow"><button class="hpBtn hpZoom" data-z="out">−</button>' + // nút thu nhỏ
        '<button class="hpBtn hpZoom" data-z="pct">' + esc(pct ? pct.textContent.trim() : '%') + '</button>' + // mức hiện tại
        '<button class="hpBtn hpZoom" data-z="in">+</button></div>'; // nút phóng to
    } else if (curView === 'social') {
      const FRIENDS = [
        { name: 'Cao Sỹ Thành Trung', shared: true,  loc: 'Nhà máy Chip HânTech', tx: 66.0, ty: 80.5 },
        { name: 'Vy',                 shared: true,  loc: 'Quán Café Ven Sông',   tx: 26.5, ty: 62.5 },
        { name: 'Shipper Nam',        shared: false, loc: 'Đang ẩn vị trí',       tx: 50.5, ty: 88.0 },
        { name: 'Bác sĩ Thú y Thảo',  shared: true,  loc: 'Phòng Khám Thú y',     tx: 46.2, ty: 58.6 }
      ];
      let msgs = [];
      try { msgs = JSON.parse(localStorage.getItem('han_social_msgs_v1') || '[]') || []; } catch (e) {}
      if (!msgs.length) msgs = [{ from: 'Vy', body: 'Mình đang ở Quán Café Ven Sông nè!', at: '20:10' }];
      const locMode = localStorage.getItem('han_loc_mode_v1') || state.locationMode || 'off';
      const locTxt = { off: '🔒 Ẩn', close: '👥 Bạn thân', all: '🌐 Tất cả' }[locMode] || '🔒 Ẩn';
      bodyHtml =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">' +
        '<b>💬 Bạn bè & Vị trí</b><button id="hpBack" class="hpBtn">← Home</button></div>' +
        '<div class="hpRow"><span>Vị trí của bạn: <b>' + locTxt + '</b></span>' +
        '<span style="display:flex;gap:3px"><button class="hpBtn hpLocSet" data-m="off">Ẩn</button><button class="hpBtn hpLocSet" data-m="close">Thân</button><button class="hpBtn hpLocSet" data-m="all">Mở</button></span></div>' +
        FRIENDS.map((f, i) => '<div class="hpRow"><div><b>' + esc(f.name) + '</b><div style="font-size:9.5px;opacity:.82">' + (f.shared ? ('🟢 ' + esc(f.loc)) : '🔒 Ẩn vị trí') + '</div></div>' +
          '<span style="display:flex;gap:3px"><button class="hpBtn hpCallFr" data-n="' + esc(f.name) + '">📞</button>' +
          (f.shared ? '<button class="hpBtn hpGoFr" data-tx="' + f.tx + '" data-ty="' + f.ty + '" data-n="' + esc(f.name) + '">📍</button>' : '') + '</span></div>').join('') +
        '<div style="margin-top:6px;max-height:92px;overflow-y:auto;background:rgba(0,0,0,0.3);border-radius:8px;padding:5px;font-size:10px">' +
        msgs.slice(0, 6).map((m) => '<div style="margin-bottom:3px"><b>' + esc(m.from) + ':</b> ' + esc(m.body) + '</div>').join('') + '</div>' +
        '<div style="display:flex;gap:4px;margin-top:5px"><input id="hpMsgTxt" placeholder="Nhắn tin..." style="flex:1;padding:4px 6px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:10.5px">' +
        '<button id="hpMsgSend" class="hpBtn">Gửi</button></div>';
    }

    scr.innerHTML =
      '<div class="hpStatus"><span>' + getClockStr() + '</span><span class="hpIsland">' + (md.tier >= 3 ? '5G · HânOS' : '4G') + '</span><span>🔋 ' + state.battery + '%</span></div>' +
      '<div class="hpBody">' + bodyHtml + '</div>' +
      '<div class="hpHomeBar" title="Về màn hình chính / Đóng"><i></i></div>';

    requestAnimationFrame(() => fitAppRows(scr)); // đợi khung hiện ra rồi mới đo

    // Bind events
    scr.querySelector('.hpHomeBar').onclick = () => {
      if (curView !== 'home') { curView = 'home'; renderPhone(); }
      else closePhone();
    };
    const back = scr.querySelector('#hpBack');
    if (back) back.onclick = () => { curView = 'home'; renderPhone(); };
    const up = scr.querySelector('#hpUpNow');
    if (up) up.onclick = () => { curView = 'store'; renderPhone(); };

    scr.querySelectorAll('.hpApp').forEach((b) => {
      b.onclick = () => {
        const app = APPS.find((x) => x.id === b.dataset.app);
        if (!app) return;
        if (md.tier < app.minTier) {
          const req = MODELS.find((m) => m.tier === app.minTier);
          toast('🔒 App "' + app.name + '" yêu cầu nâng cấp lên ' + (req ? req.name : 'máy cao hơn') + ' tại Cửa hàng Hân Mobile!');
          curView = 'store'; renderPhone();
          return;
        }
        snd(640, 0.05, 'triangle', 0.05);
        app.run();
      };
    });

    scr.querySelectorAll('.hpZoom').forEach((b) => { // gắn sự kiện 3 nút zoom
      b.onclick = () => { // khi bấm
        const re = { out: ZOOM_OUT, pct: ZOOM_PCT, in: ZOOM_IN }[b.dataset.z]; // chọn mẫu chữ
        const el = findCtl(null, re); // tìm nút zoom gốc
        if (!el) return toast('Không tìm thấy nút thu phóng!'); // không thấy thì báo
        el.click(); // bấm nút gốc, giữ điện thoại mở
        setTimeout(renderPhone, 50); // vẽ lại để cập nhật phần trăm
      }; // hết onclick
    }); // hết vòng lặp
    scr.querySelectorAll('.hpBuyM').forEach((b) => {
      b.onclick = () => {
        const m = MODELS.find((x) => x.id === b.dataset.id);
        if (m) buyModel(m);
      };
    });
    scr.querySelectorAll('.hpWall').forEach((b) => {
      b.onclick = () => { state.wallpaper = b.dataset.id; saveState(); renderPhone(); };
    });
    scr.querySelectorAll('.hpSetGfx').forEach((b) => {
      b.onclick = () => {
        if (window.HAN_GFX && window.HAN_GFX.setMode) window.HAN_GFX.setMode(b.dataset.id);
        renderPhone();
      };
    });
    scr.querySelectorAll('.hpGoStop').forEach((b) => {
      b.onclick = () => {
        const s = TAXI_STOPS[Number(b.dataset.i)];
        if (s && typeof ENGINE !== 'undefined' && ENGINE.load) {
          closePhone();
          ENGINE.load('city', s.tx, s.ty);
          toast('🚖 Hân-Go đã đưa bạn tới ' + s.name + '!');
        }
      };
    });
    scr.querySelectorAll('.hpLocSet').forEach((b) => {
      b.onclick = () => { state.locationMode = b.dataset.m; try { localStorage.setItem('han_loc_mode_v1', b.dataset.m); } catch (e) {} saveState(); toast('📍 Đã đổi chế độ chia sẻ vị trí (đồng bộ ĐT & Máy tính)!'); renderPhone(); };
    });
    scr.querySelectorAll('.hpCallFr').forEach((b) => {
      b.onclick = () => {
        snd(520, 0.14, 'sine', 0.07); setTimeout(() => snd(660, 0.14, 'sine', 0.07), 160);
        toast('📞 Đang gọi cho ' + b.dataset.n + '... Đã kết nối!');
      };
    });
    scr.querySelectorAll('.hpGoFr').forEach((b) => {
      b.onclick = () => {
        if (typeof ENGINE !== 'undefined' && ENGINE.load) {
          closePhone();
          ENGINE.load('city', Number(b.dataset.tx), Number(b.dataset.ty));
          toast('📍 Đã tới vị trí của ' + b.dataset.n + '!');
        }
      };
    });
    const mSend = scr.querySelector('#hpMsgSend');
    if (mSend) mSend.onclick = () => {
      const inp = scr.querySelector('#hpMsgTxt');
      const txt = (inp && inp.value || '').trim();
      if (!txt) return;
      let msgs = [];
      try { msgs = JSON.parse(localStorage.getItem('han_social_msgs_v1') || '[]') || []; } catch (e) {}
      msgs.unshift({ from: 'Bạn', to: 'all', body: txt.slice(0, 200), at: getClockStr() });
      try { localStorage.setItem('han_social_msgs_v1', JSON.stringify(msgs.slice(0, 50))); } catch (e) {}
      snd(720, 0.06, 'triangle', 0.06);
      renderPhone();
    };
  }

  toggleBtn.onclick = () => togglePhone();

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'p' && e.key !== 'P') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return; // giữ Ctrl+P in trang
    if (document.activeElement && (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable)) return;
    if (typeof WMAP !== 'undefined' && WMAP.on?.()) return;
    if (window.HAN_DRIVE?.inCar) return; // đang lái: P là số Đỗ
    if (window.HAN_CIVIC && window.HAN_CIVIC.open) return;
    if (window.HAN_COMPUTER && window.HAN_COMPUTER.isOpen && window.HAN_COMPUTER.isOpen()) return;
    e.preventDefault();
    togglePhone();
  });

  setInterval(() => {
    declutterHud();
    if (isOpen && window.HAN_CIVIC && window.HAN_CIVIC.open) closePhone();
    updateToggleBadge();
  }, 600);

  updateToggleBadge();
  window.HAN_PHONE = { open: openPhone, close: closePhone, toggle: togglePhone, state: () => state, models: MODELS };
})();
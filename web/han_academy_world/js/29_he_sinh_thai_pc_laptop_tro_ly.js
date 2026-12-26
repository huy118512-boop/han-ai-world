'use strict';
/* ===== MODULE 29: HỆ SINH THÁI LAPTOP [L] · PC ĐỂ BÀN [K] · HÂNSTORE · NHẮN TIN & VỊ TRÍ BẠN BÈ · TRỢ LÝ BÁO CÁO · APP NHÀ NƯỚC =====
   - Hoạt động đồng bộ hoàn hảo với Smartphone (27) và Nhà máy Chip HânTech (28):
     1. Màn hình Laptop [L] (mang đi mọi nơi) & Màn hình Desktop PC [K] (rộng, chia cột, +8% đến +15% thưởng).
     2. Kho App tự tải (HânStore): mỗi App có dung lượng (GB) & yêu cầu RAM/Chip theo cấu hình thật của máy!
     3. Nhắn tin, Gọi điện (đổ chuông) & Radar Vị trí Bạn bè (mặc định TẮT bảo vệ quyền riêng tư, 3 chế độ: Ẩn / Bạn thân / Tất cả).
     4. App theo Nghề nghiệp (Sổ Bán hàng Thu-Chi, Vận đơn Shipper, KPI Nhà máy Chip).
     5. Con Trợ lý Ảo Hân Assistant (0₫ — chạy tức thì): tự đọc lịch sử thu/chi ví Xu, tính Lãi ròng,
        vẽ biểu đồ thanh & tự viết Bản Báo Cáo hoàn chỉnh (tải được file .txt về máy!).
     6. Bộ App Nhà nước 2 tầng: Công dân số (VNeID Hân) & Cổng Công vụ (Điều phối 113-114-115, CSB, 6 Chỉ số TP). */
(() => {
  if (window.HAN_COMPUTER) return;

  const COMP_KEY = 'han_computer_os_v1';
  const MSG_KEY = 'han_social_msgs_v1';
  const TX_LOG_KEY = 'han_wallet_txlog_v1';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  const state = (() => {
    const def = {
      laptopId: null,
      pcId: null,
      installed: {
        laptop: ['hanstore', 'social', 'assistant', 'gov_citizen'],
        pc: ['hanstore', 'social', 'assistant', 'job_hub', 'b2b', 'gov_citizen', 'gov_admin']
      },
      locationMode: 'off', // 'off' | 'close' | 'all'
      role: 'citizen'      // 'citizen' | 'merchant' | 'engineer' | 'officer'
    };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(COMP_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveState = () => { try { localStorage.setItem(COMP_KEY, JSON.stringify(state)); } catch (e) {} };

  /* --- 1. GHI NHẬN TỰ ĐỘNG LỊCH SỬ THU / CHI CỘNG DỒN VĨNH VIỄN & THEO NGÀNH NGHỀ --- */
  const TX_SUM_KEY = 'han_wallet_txsum_v2';
  const txLog = (() => {
    try { return JSON.parse(localStorage.getItem(TX_LOG_KEY) || '[]') || []; } catch (e) { return []; }
  })();
  const txSum = (() => {
    const def = { totalIn: 0, totalOut: 0, byCat: {} };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(TX_SUM_KEY) || '{}')); } catch (e) { return def; }
  })();
  function detectCategory(reason) {
    const r = String(reason || '').toLowerCase();
    if (/thuế kinh doanh|khai báo nhà nước|nhượng bộ|bù lỗ|vận hành/.test(r)) return 'Kinh Doanh, Lãi/Lỗ & Thuế NN';
    if (/nguyên liệu|container|đông lạnh|nhập kho/.test(r)) return 'Nhập Nguyên Liệu';
    if (/khách hàng|bot khách|bán hàng|bán vé|rạp phim/.test(r)) return 'Doanh thu Khách & Rạp';
    if (/shopihân|giao tận nhà|phí ship/.test(r)) return 'Mua sắm ShopiHân';
    if (/shipper|bưu điện/.test(r)) return 'Shipper & Bưu điện';
    if (/vi mạch|wafer|lắp ráp|b2b|hântech|laptop|pc/.test(r)) return 'Nhà máy Chip & B2B';
    if (/câu được|tàu đánh cá|cảnh sát biển|biển|du thuyền/.test(r)) return 'Kinh tế Biển & CSB';
    if (/biến cố|113|114|115|phạt/.test(r)) return '113·114·115 & Pháp luật';
    if (/đố vui|bánh chưng|lì xì|tết|văn hóa/.test(r)) return 'Văn hóa & Lễ hội';
    return 'Khác';
  }
  function pushTx(delta, reason, forcedCat) {
    const d = Math.trunc(delta || 0);
    if (!d) return;
    const cat = forcedCat || detectCategory(reason);
    if (d > 0) txSum.totalIn += d; else txSum.totalOut += Math.abs(d);
    if (!txSum.byCat[cat]) txSum.byCat[cat] = { in: 0, out: 0 };
    if (d > 0) txSum.byCat[cat].in += d; else txSum.byCat[cat].out += Math.abs(d);
    txLog.unshift({ delta: d, reason: String(reason || 'Giao dịch'), cat, at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) });
    try {
      localStorage.setItem(TX_LOG_KEY, JSON.stringify(txLog.slice(0, 80)));
      localStorage.setItem(TX_SUM_KEY, JSON.stringify(txSum));
    } catch (e) {}
  }
  // Hook nhẹ vào HAN_WALLET.add & spend để Trợ lý có số liệu thật 100%
  setTimeout(() => {
    if (window.HAN_WALLET && !window.HAN_WALLET._txHooked) {
      window.HAN_WALLET._txHooked = true;
      const _add = window.HAN_WALLET.add;
      const _sp = window.HAN_WALLET.spend;
      if (typeof _add === 'function') {
        window.HAN_WALLET.add = function (amt, reason, ...rest) {
          pushTx(Math.abs(+amt || 0), reason || 'Thu nhập');
          return _add.call(this, amt, reason, ...rest);
        };
      }
      if (typeof _sp === 'function') {
        window.HAN_WALLET.spend = function (amt, reason, ...rest) {
          const ok = _sp.call(this, amt, reason, ...rest);
          if (ok !== false) pushTx(-Math.abs(+amt || 0), reason || 'Chi tiêu');
          return ok;
        };
      }
    }
  }, 500);

  /* --- 2. DANH MỤC ỨNG DỤNG TRÊN HÂNSTORE (CÓ DUNG LƯỢNG SSD & YÊU CẦU RAM) --- */
  const APP_CATALOG = [
    { id: 'hanstore',    ico: '🛍️', name: 'HânStore',       sizeGb: 4,  minRam: 8,  desc: 'Kho tải & gỡ ứng dụng theo cấu hình máy.' },
    { id: 'social',      ico: '💬', name: 'Tin nhắn & Vị trí', sizeGb: 8, minRam: 8, desc: 'Nhắn tin, gọi bạn bè & Radar vị trí (tôn trọng quyền riêng tư).' },
    { id: 'assistant',   ico: '🤖', name: 'Trợ lý Báo cáo', sizeGb: 18, minRam: 8,  desc: 'Tự tổng hợp Thu-Chi, Lãi ròng & xuất file báo cáo chuẩn.' },
    { id: 'job_hub',     ico: '💼', name: 'App Nghề nghiệp',sizeGb: 24, minRam: 8,  desc: 'Sổ Bán hàng, Vận đơn Shipper, KPI Nhà máy Chip HânTech.' },
    { id: 'b2b',         ico: '🤝', name: 'Hợp tác B2B',    sizeGb: 22, minRam: 16, desc: 'Ký hợp đồng cung ứng thiết bị giữa các công ty.' },
    { id: 'gov_citizen', ico: '🪪', name: 'VNeID Công dân', sizeGb: 12, minRam: 8,  desc: 'Thẻ Công dân, Thuế, Phạt nguội, Bỏ phiếu tuần.' },
    { id: 'gov_admin',   ico: '🏛️', name: 'Cổng Công vụ',   sizeGb: 36, minRam: 16, desc: 'Điều phối 113·114·115, Cảnh sát biển & 6 Chỉ số Thành phố.' },
    { id: 'showroom',    ico: '🔬', name: 'HânTech Shop',   sizeGb: 10, minRam: 8,  desc: 'Đặt mua / nâng cấp cấu hình Laptop & PC từ xa.' }
  ];

  // Danh sách bạn bè mẫu + kết nối thực (khi online có thể đồng bộ qua phone_messages)
  const FRIENDS = [
    { id: 'trung_dev', name: 'Cao Sỹ Thành Trung', shared: true,  loc: 'Nhà máy Bán dẫn HânTech', tx: 66.0, ty: 80.5 },
    { id: 'vy_cute',   name: 'Vy',                 shared: true,  loc: 'Quán Café Ven Sông',      tx: 26.5, ty: 62.5 },
    { id: 'nam_ship',  name: 'Shipper Nam',        shared: false, loc: 'Đang ẩn vị trí',          tx: 50.5, ty: 88.0 },
    { id: 'thao_vet',  name: 'Bác sĩ Thú y Thảo',  shared: true,  loc: 'Phòng Khám Thú y & Spa',  tx: 46.2, ty: 58.6 }
  ];

  const messages = (() => {
    const def = [
      { from: 'Cao Sỹ Thành Trung', to: 'me', body: 'Ê qua Nhà máy Chip HânTech làm ca khắc Wafer kiếm Xu mua PC không?', at: '19:45' },
      { from: 'Vy', to: 'me', body: 'Mình đang ngồi ở Quán Café Ven Sông nè, bật vị trí rồi đó!', at: '20:10' }
    ];
    try { return JSON.parse(localStorage.getItem(MSG_KEY) || 'null') || def; } catch (e) { return def; }
  })();
  const saveMsgs = () => { try { localStorage.setItem(MSG_KEY, JSON.stringify(messages.slice(0, 50))); } catch (e) {} };

  function getSpec(kind) {
    if (!window.HAN_TECH) return null;
    if (kind === 'laptop') return window.HAN_TECH.laptopSpecs.find((x) => x.id === state.laptopId) || null;
    if (kind === 'pc') return window.HAN_TECH.pcSpecs.find((x) => x.id === state.pcId) || null;
    return null;
  }

  function getBonusPct() {
    const p = getSpec('pc'), l = getSpec('laptop');
    return Math.max(p ? p.bonusPct : 0, l ? l.bonusPct : 0);
  }

  /* --- 3. GIAO DIỆN OS MÁY TÍNH (LAPTOP & PC DESKTOP) --- */
  const st = document.createElement('style');
  st.textContent = `
    #hanCompOverlay {
      position: fixed; inset: 0; z-index: 48; display: none;
      align-items: center; justify-content: center; background: rgba(2,6,23,0.62);
      font-family: 'Segoe UI', Arial, sans-serif; color: #f8fafc;
    }
    #hanCompWindow {
      width: min(860px, 94vw); height: min(560px, 88vh); border-radius: 16px;
      background: linear-gradient(150deg, #0f172a 0%, #1e293b 55%, #0f172a 100%);
      border: 2px solid #38bdf8; box-shadow: 0 24px 60px rgba(0,0,0,0.72);
      display: flex; flex-direction: column; overflow: hidden;
    }
    .hcTop {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      padding: 8px 14px; background: rgba(2,6,23,0.72); border-bottom: 1px solid #334155; font-size: 12px;
    }
    .hcMain { flex: 1; display: flex; min-height: 0; }
    .hcDock {
      width: 168px; background: rgba(2,6,23,0.52); border-right: 1px solid #334155;
      padding: 8px; overflow-y: auto; display: flex; flex-direction: column; gap: 5px;
    }
    .hcDock button {
      text-align: left; padding: 7px 9px; border-radius: 8px; border: 1px solid transparent;
      background: rgba(30,41,59,0.65); color: #f8fafc; cursor: pointer; font-size: 12px;
    }
    .hcDock button.on { background: rgba(56,189,248,0.22); border-color: #38bdf8; font-weight: 700; }
    .hcPane { flex: 1; padding: 12px 14px; overflow-y: auto; font-size: 12.5px; }
    .hcCard {
      background: rgba(15,23,42,0.78); border: 1px solid #334155;
      border-radius: 10px; padding: 10px 12px; margin-bottom: 8px;
    }
    .hcBtn {
      padding: 5px 10px; border-radius: 7px; border: 1px solid #38bdf8;
      background: rgba(56,189,248,0.22); color: #f8fafc; cursor: pointer; font-size: 11.5px; font-weight: 600;
    }
    @media (max-width: 640px) {
      #hanCompWindow { width: 96vw; height: 90vh; border-radius: 12px; }
      .hcTop { flex-wrap: wrap; padding: 7px 10px; font-size: 11px; }
      .hcMain { flex-direction: column; }
      .hcDock {
        width: 100%; box-sizing: border-box; flex-direction: row;
        overflow-x: auto; overflow-y: hidden; border-right: none; border-bottom: 1px solid #334155;
        padding: 6px; gap: 6px;
      }
      .hcDock button { white-space: nowrap; flex-shrink: 0; padding: 6px 8px; font-size: 11.5px; }
      .hcPane { padding: 10px; }
    }
  `;
  document.head.appendChild(st);

  const overlay = document.createElement('div');
  overlay.id = 'hanCompOverlay';
  overlay.innerHTML = '<div id="hanCompWindow"></div>';
  document.body.appendChild(overlay);

  let curDevice = 'laptop'; // 'laptop' | 'pc'
  let curApp = 'assistant';

  function closeComputer() {
    overlay.style.display = 'none';
  }

  function openComputer(deviceKind, appId) {
    const kind = deviceKind || (state.pcId ? 'pc' : 'laptop');
    const spec = getSpec(kind);
    if (!spec) {
      toast((kind === 'pc' ? '🖥️ Bạn chưa mua Dàn PC Để bàn!' : '💻 Bạn chưa mua Laptop HânBook!') + ' Hãy ghé Showroom HânTech (Map [M] -> 🔬 Nhà máy Chip) để chọn cấu hình nhé!');
      if (window.HAN_TECH) window.HAN_TECH.openShowroom(kind);
      return;
    }
    curDevice = kind;
    const inst = state.installed[kind] || ['hanstore'];
    curApp = (appId && inst.includes(appId)) ? appId : (inst[0] || 'hanstore');
    if (window.HAN_PHONE && window.HAN_PHONE.close) window.HAN_PHONE.close();
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};
    renderComputer();
    overlay.style.display = 'flex';
  }

  function generateReportText() {
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const totalIn = txSum.totalIn || txLog.filter((t) => t.delta > 0).reduce((s, t) => s + t.delta, 0);
    const totalOut = txSum.totalOut || txLog.filter((t) => t.delta < 0).reduce((s, t) => s + Math.abs(t.delta), 0);
    const net = totalIn - totalOut;
    const catLines = Object.entries(txSum.byCat || {}).map(([k, v]) => '   - ' + k + ': Thu +' + fmtXu(v.in) + ' | Chi -' + fmtXu(v.out));
    const fac = (window.HAN_TECH && window.HAN_TECH.factoryState) ? window.HAN_TECH.factoryState() : {};
    const spec = getSpec(curDevice);
    const lines = [
      '=== BÁO CÁO TỔNG HỢP TÀI CHÍNH & CÔNG VIỆC — HÂN ASSISTANT ===',
      'Thiết bị lập báo cáo: ' + (spec ? (spec.name + ' (' + spec.chip + ', RAM ' + spec.ramGb + 'GB)') : curDevice),
      'Thời gian xuất: ' + new Date().toLocaleString('vi-VN'),
      '------------------------------------------------------------',
      '1. SỐ DƯ VÍ XU HIỆN TẠI: ' + fmtXu(xu),
      '2. TỔNG THU GHI NHẬN:   +' + fmtXu(totalIn),
      '3. TỔNG CHI GHI NHẬN:   -' + fmtXu(totalOut),
      '4. LÃI / LỖ RÒNG:       ' + (net >= 0 ? '+' : '-') + fmtXu(Math.abs(net)),
      '------------------------------------------------------------',
      '5. HIỆU SUẤT SẢN XUẤT HÂNTECH:',
      '   - Bản thiết kế Vi mạch: ' + (fac.designsDone || 0),
      '   - Đĩa Wafer bán dẫn:    ' + (fac.wafersDone || 0),
      '   - Lô máy lắp ráp QC:    ' + (fac.unitsAssembled || 0),
      '   - Hợp đồng B2B đã ký:   ' + ((fac.b2bCompleted && fac.b2bCompleted.length) || 0),
      '------------------------------------------------------------',
      '6. PHÂN TÍCH DOANH THU & CHI PHÍ THEO NGÀNH:',
      ...(catLines.length ? catLines : ['   - Chưa phát sinh giao dịch ngành nào.']),
      '------------------------------------------------------------',
      '7. KHUYẾN NGHỊ TỪ TRỢ LÝ:',
      net >= 0
        ? '   - Dòng tiền dương tốt! Có thể cân nhắc nâng cấp PC/Laptop cấu hình cao hơn hoặc ký thêm hợp đồng B2B.'
        : '   - Chi tiêu đang vượt thu nhập. Nên nhận thêm ca Khắc Wafer (+55 Xu) hoặc chạy đơn Shipper để cân bằng ví.'
    ];
    return lines.join('\n');
  }

  function renderComputer() {
    const spec = getSpec(curDevice);
    if (!spec) return closeComputer();
    const inst = state.installed[curDevice] || ['hanstore'];
    const usedGb = inst.reduce((s, id) => {
      const a = APP_CATALOG.find((x) => x.id === id);
      return s + (a ? a.sizeGb : 0);
    }, 18); // +18GB hệ điều hành HânOS
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;

    const win = overlay.querySelector('#hanCompWindow');
    win.style.borderColor = (curDevice === 'pc') ? '#facc15' : '#38bdf8';

    let paneHtml = '';
    if (curApp === 'hanstore') {
      paneHtml = '<div class="hcCard"><b>🛍️ Kho Ứng dụng HânStore (' + esc(spec.name) + ')</b>' +
        '<div style="font-size:11.5px;color:#7dd3fc;margin-top:3px">Cấu hình máy: ' + esc(spec.chip) + ' · RAM ' + spec.ramGb + 'GB · Ổ cứng đã dùng ' + usedGb + '/' + spec.ssdGb + 'GB · Đã cài ' + inst.length + '/' + spec.maxApps + ' App</div></div>';
      APP_CATALOG.forEach((a) => {
        const has = inst.includes(a.id);
        const lowRam = spec.ramGb < a.minRam;
        paneHtml += '<div class="hcCard" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<div><b>' + a.ico + ' ' + esc(a.name) + '</b> <span style="font-size:11px;opacity:.8">(' + a.sizeGb + 'GB · Yêu cầu RAM ' + a.minRam + 'GB+)</span>' +
          '<div style="font-size:11.5px;opacity:.85">' + esc(a.desc) + '</div></div>' +
          (a.id === 'hanstore' ? '<span style="opacity:.7;font-size:11px">Hệ thống</span>'
            : has ? '<button class="hcBtn hcUninst" data-id="' + a.id + '">Gỡ cài đặt</button>'
            : '<button class="hcBtn hcInst" data-id="' + a.id + '"' + (lowRam ? ' disabled' : '') + '>' + (lowRam ? '🔒 Thiếu RAM' : '⬇️ Tải về máy') + '</button>') +
          '</div>';
      });
    } else if (curApp === 'social') {
      const curLoc = localStorage.getItem('han_loc_mode_v1') || state.locationMode || 'off';
      const modeLbl = { off: '🔒 Đang ẨN vị trí của bạn', close: '👥 Chỉ chia sẻ cho Bạn thân', all: '🌐 Chia sẻ cho Tất cả bạn bè' }[curLoc] || '🔒 Ẩn';
      paneHtml = '<div class="hcCard"><b>📍 Quyền riêng tư & Radar Vị trí Bạn bè</b>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-top:5px">' +
        '<span>Chế độ của bạn: <b style="color:#fde047">' + modeLbl + '</b></span>' +
        '<div style="display:flex;gap:5px"><button class="hcBtn hcLoc" data-m="off">Ẩn</button><button class="hcBtn hcLoc" data-m="close">Bạn thân</button><button class="hcBtn hcLoc" data-m="all">Tất cả</button></div></div>' +
        '<div style="margin-top:8px">' + FRIENDS.map((f, i) =>
          '<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-top:1px solid #334155">' +
          '<span><b>' + esc(f.name) + '</b> — ' + (f.shared ? ('🟢 ' + esc(f.loc)) : '🔒 Chưa bật chia sẻ vị trí') + '</span>' +
          '<div style="display:flex;gap:5px"><button class="hcBtn hcCall" data-i="' + i + '">📞 Gọi</button>' +
          (f.shared ? '<button class="hcBtn hcGoto" data-i="' + i + '">🗺️ Tới chỗ bạn</button>' : '') + '</div></div>'
        ).join('') + '</div></div>' +
        '<div class="hcCard"><b>💬 Tin nhắn nhanh</b>' +
        '<div style="max-height:140px;overflow-y:auto;margin:6px 0">' +
        messages.slice(0, 12).map((m) => '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,.07)"><b>' + esc(m.from) + '</b> <span style="opacity:.6;font-size:10px">(' + esc(m.at) + ')</span>: ' + esc(m.body) + '</div>').join('') +
        '</div><div style="display:flex;gap:6px"><input id="hcMsgIn" placeholder="Nhập tin nhắn gửi bạn bè / nhóm công ty..." style="flex:1;padding:6px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#fff">' +
        '<button id="hcSendMsg" class="hcBtn">Gửi</button></div></div>';
    } else if (curApp === 'assistant') {
      const totalIn = txSum.totalIn || txLog.filter((t) => t.delta > 0).reduce((s, t) => s + t.delta, 0);
      const totalOut = txSum.totalOut || txLog.filter((t) => t.delta < 0).reduce((s, t) => s + Math.abs(t.delta), 0);
      const net = totalIn - totalOut;
      const maxBar = Math.max(1, totalIn, totalOut);
      paneHtml = '<div class="hcCard"><b>🤖 Trợ lý Ảo Hân Assistant — Tổng hợp Thu · Chi & Viết Báo Cáo (0₫)</b>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px">' +
        '<div style="background:rgba(34,197,94,0.16);padding:8px;border-radius:8px">Tổng Thu<br><b style="color:#4ade80;font-size:15px">+' + fmtXu(totalIn) + '</b></div>' +
        '<div style="background:rgba(239,68,68,0.16);padding:8px;border-radius:8px">Tổng Chi<br><b style="color:#f87171;font-size:15px">-' + fmtXu(totalOut) + '</b></div>' +
        '<div style="background:rgba(56,189,248,0.16);padding:8px;border-radius:8px">Lãi Ròng<br><b style="color:#fde047;font-size:15px">' + (net >= 0 ? '+' : '-') + fmtXu(Math.abs(net)) + '</b></div></div>' +
        '<div style="margin-top:8px"><div style="font-size:11px">Biểu đồ Thu vs Chi:</div>' +
        '<div style="height:8px;background:#1e293b;border-radius:4px;overflow:hidden;margin-top:3px"><div style="height:100%;width:' + Math.round((totalIn / maxBar) * 100) + '%;background:#22c55e"></div></div>' +
        '<div style="height:8px;background:#1e293b;border-radius:4px;overflow:hidden;margin-top:4px"><div style="height:100%;width:' + Math.round((totalOut / maxBar) * 100) + '%;background:#ef4444"></div></div></div></div>' +
        '<div class="hcCard"><b>📄 Bản Báo Cáo Trợ lý vừa tổng hợp tự động</b>' +
        '<pre style="white-space:pre-wrap;font-size:11px;background:#020617;padding:8px;border-radius:8px;max-height:165px;overflow-y:auto;margin:6px 0">' + esc(generateReportText()) + '</pre>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button id="hcDlRep" class="hcBtn">⬇️ Tải file Báo cáo (.txt)</button>' +
        '<button id="hcCopyRep" class="hcBtn">📋 Sao chép Báo cáo</button></div></div>';
    } else if (curApp === 'job_hub') {
      const fac = (window.HAN_TECH && window.HAN_TECH.factoryState) ? window.HAN_TECH.factoryState() : {};
      paneHtml = '<div class="hcCard"><b>💼 Trung tâm Ứng dụng Nghề nghiệp (+' + spec.bonusPct + '% Hiệu suất từ ' + esc(spec.name) + ')</b>' +
        '<div style="font-size:12px;margin-top:4px">Chọn vai trò để mở nhanh bộ công cụ công việc của bạn:</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
        '<button id="jhChip" class="hcBtn">🔬 Nhà máy Chip (' + (fac.designsDone || 0) + ' thiết kế · ' + (fac.wafersDone || 0) + ' Wafer)</button>' +
        '<button id="jhShip" class="hcBtn">🛵 App Vận đơn Shipper</button>' +
        '<button id="jhBds" class="hcBtn">🏢 Quản lý Sàn BĐS / Quán</button>' +
        '<button id="jhVet" class="hcBtn">🩺 Sổ Phòng khám Thú y</button></div></div>' +
        '<div class="hcCard"><b>🧾 Nhật ký giao dịch gần nhất (' + txLog.length + ')</b>' +
        (txLog.length ? txLog.slice(0, 8).map((t) => '<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.07)"><span>' + esc(t.at) + ' · ' + esc(t.reason) + '</span><b style="color:' + (t.delta >= 0 ? '#4ade80' : '#f87171') + '">' + (t.delta >= 0 ? '+' : '-') + fmtXu(Math.abs(t.delta)) + '</b></div>').join('')
          : '<div style="opacity:.8;margin-top:4px">Chưa có giao dịch mới trong phiên này.</div>') +
        '</div>';
    } else if (curApp === 'b2b') {
      paneHtml = '<div class="hcCard"><b>🤝 Cổng Hợp tác Công ty (B2B)</b>' +
        '<p style="margin:6px 0">Quản lý hợp đồng cung ứng chip bán dẫn & máy tính giữa HânTech với Ngân hàng, Bệnh viện, Trường học và các chuỗi cửa hàng.</p>' +
        '<button id="hcOpenB2B" class="hcBtn">✍️ Mở Sàn Hợp đồng B2B ngay</button></div>';
    } else if (curApp === 'gov_citizen') {
      paneHtml = '<div class="hcCard"><b>🪪 Cổng Dịch vụ công — Công dân số (VNeID Hân)</b>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
        '<button id="gcVote" class="hcBtn">🗳️ Bỏ phiếu Sự kiện Tuần</button>' +
        '<button id="gcCourt" class="hcBtn">⚖️ Tra cứu Phạt nguội & Khiếu nại</button>' +
        '<button id="gcPost" class="hcBtn">📮 Hòm thư Bưu điện & Lì xì</button>' +
        '<button id="gcFest" class="hcBtn">🎆 Lịch Lễ hội & Pháo hoa</button></div></div>';
    } else if (curApp === 'gov_admin') {
      paneHtml = '<div class="hcCard"><b>🏛️ Cổng Công vụ Nhà nước (Dành cho Cán bộ & Điều phối)</b>' +
        '<div style="font-size:11.5px;opacity:.88;margin-top:3px">Theo dõi 6 Chỉ số Thành phố, điều phối khẩn cấp 113·114·115, Cảnh sát biển & Nhật ký minh bạch.</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
        '<button id="gaEvents" class="hcBtn">🚨 Bảng 6 Chỉ số & Điều phối 113·114·115</button>' +
        '<button id="gaSea" class="hcBtn">⚓ Điều phối Bảo vệ Biển & Cảnh sát biển</button>' +
        '<button id="gaAudit" class="hcBtn">📜 Tra cứu Nhật ký minh bạch (audit_log)</button></div></div>';
    } else if (curApp === 'showroom') {
      paneHtml = '<div class="hcCard"><b>🔬 HânTech Official Online Store</b>' +
        '<p style="margin:6px 0">Nâng cấp cấu hình Chip, RAM, SSD cho Laptop & PC hoặc đặt dàn PC về nhà riêng.</p>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button id="hsLap" class="hcBtn">💻 Xem cấu hình Laptop</button>' +
        '<button id="hsPc" class="hcBtn">🖥️ Xem cấu hình PC Để bàn</button>' +
        '<button id="hsPlacePc" class="hcBtn">🏠 Đặt Dàn PC lên bàn trong nhà [F]</button></div></div>';
    }

    win.innerHTML =
      '<div class="hcTop">' +
      '<span><b>' + (curDevice === 'pc' ? '🖥️ ' : '💻 ') + esc(spec.name) + '</b> · ' + esc(spec.chip) + ' · RAM ' + spec.ramGb + 'GB · SSD ' + usedGb + '/' + spec.ssdGb + 'GB</span>' +
      '<div style="display:flex;gap:6px;align-items:center"><span>💰 ' + fmtXu(xu) + '</span>' +
      (state.laptopId && state.pcId ? '<button id="hcSwitchDev" class="hcBtn">Đổi sang ' + (curDevice === 'pc' ? 'Laptop' : 'PC') + '</button>' : '') +
      '<button id="hcClose" class="hcBtn" style="border-color:#ef4444;background:rgba(239,68,68,0.22)">✕ Đóng</button></div></div>' +
      '<div class="hcMain">' +
      '<div class="hcDock">' +
      inst.map((id) => {
        const a = APP_CATALOG.find((x) => x.id === id);
        if (!a) return '';
        return '<button class="hcDockBtn' + (curApp === id ? ' on' : '') + '" data-id="' + id + '">' + a.ico + ' ' + esc(a.name) + '</button>';
      }).join('') +
      '</div><div class="hcPane">' + paneHtml + '</div></div>';

    // Bind events
    win.querySelector('#hcClose').onclick = () => closeComputer();
    const sw = win.querySelector('#hcSwitchDev');
    if (sw) sw.onclick = () => openComputer(curDevice === 'pc' ? 'laptop' : 'pc');
    win.querySelectorAll('.hcDockBtn').forEach((b) => {
      b.onclick = () => { curApp = b.dataset.id; snd(600, 0.04, 'triangle', 0.05); renderComputer(); };
    });

    win.querySelectorAll('.hcInst').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.id;
        const a = APP_CATALOG.find((x) => x.id === id);
        if (!a) return;
        if (inst.length >= spec.maxApps) return toast('⚠️ Máy đã đầy giới hạn ' + spec.maxApps + ' App! Hãy nâng cấp cấu hình hoặc gỡ bớt App.');
        if (usedGb + a.sizeGb > spec.ssdGb) return toast('⚠️ Ổ cứng SSD không đủ dung lượng trống!');
        inst.push(id);
        state.installed[curDevice] = inst;
        saveState();
        snd(780, 0.08, 'triangle', 0.07);
        toast('⬇️ Đã cài đặt "' + a.name + '" lên ' + spec.name + '!');
        renderComputer();
      };
    });
    win.querySelectorAll('.hcUninst').forEach((b) => {
      b.onclick = () => {
        state.installed[curDevice] = inst.filter((x) => x !== b.dataset.id);
        saveState();
        toast('🗑️ Đã gỡ ứng dụng để giải phóng dung lượng SSD.');
        renderComputer();
      };
    });

    win.querySelectorAll('.hcLoc').forEach((b) => {
      b.onclick = () => { state.locationMode = b.dataset.m; try { localStorage.setItem('han_loc_mode_v1', b.dataset.m); } catch (e) {} saveState(); toast('📍 Đã cập nhật quyền chia sẻ vị trí (đồng bộ ĐT & Máy tính)!'); renderComputer(); };
    });
    win.querySelectorAll('.hcCall').forEach((b) => {
      b.onclick = () => {
        const f = FRIENDS[Number(b.dataset.i)];
        if (!f) return;
        snd(520, 0.14, 'sine', 0.07); setTimeout(() => snd(660, 0.14, 'sine', 0.07), 160);
        toast('📞 Đang gọi cho ' + f.name + '... Đã kết nối thoại!');
      };
    });
    win.querySelectorAll('.hcGoto').forEach((b) => {
      b.onclick = () => {
        const f = FRIENDS[Number(b.dataset.i)];
        if (f && f.shared && typeof ENGINE !== 'undefined' && ENGINE.load) {
          closeComputer();
          ENGINE.load('city', f.tx, f.ty);
          toast('📍 Đã chỉ đường tới vị trí của ' + f.name + ' (' + f.loc + ')!');
        }
      };
    });
    const sendM = win.querySelector('#hcSendMsg');
    if (sendM) sendM.onclick = () => {
      const inp = win.querySelector('#hcMsgIn');
      const txt = (inp && inp.value || '').trim();
      if (!txt) return;
      messages.unshift({ from: 'Bạn', to: 'all', body: txt.slice(0, 240), at: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) });
      saveMsgs();
      snd(720, 0.06, 'triangle', 0.06);
      renderComputer();
    };

    const dlR = win.querySelector('#hcDlRep');
    if (dlR) dlR.onclick = () => {
      const blob = new Blob([generateReportText()], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.download = 'bao_cao_han_assistant_' + Date.now() + '.txt';
      a.href = URL.createObjectURL(blob);
      a.click();
      toast('📄 Đã tải file Báo cáo của Trợ lý Hân Assistant!');
    };
    const cpR = win.querySelector('#hcCopyRep');
    if (cpR) cpR.onclick = () => {
      if (navigator.clipboard) navigator.clipboard.writeText(generateReportText()).catch(() => {});
      toast('📋 Đã sao chép toàn bộ nội dung Báo cáo!');
    };

    const bind = (sel, fn) => { const el = win.querySelector(sel); if (el) el.onclick = () => { closeComputer(); fn(); }; };
    bind('#jhChip', () => { if (typeof ENGINE !== 'undefined' && ENGINE.load) ENGINE.load('hantech_factory', 14, 16.5); });
    bind('#jhShip', () => { if (window.HAN_POST) window.HAN_POST.open('shipper'); });
    bind('#jhBds',  () => { if (window.HAN_CIVIC_LAW) window.HAN_CIVIC_LAW.openLaw('bds'); });
    bind('#jhVet',  () => { if (window.HAN_VET) window.HAN_VET.open(); });
    bind('#hcOpenB2B', () => { if (window.HAN_TECH) window.HAN_TECH.openB2B(); });
    bind('#gcVote', () => { if (window.HAN_CIVIC_LAW) window.HAN_CIVIC_LAW.openLaw('vote'); });
    bind('#gcCourt', () => { if (window.HAN_CIVIC_LAW) window.HAN_CIVIC_LAW.openLaw('court'); });
    bind('#gcPost', () => { if (window.HAN_POST) window.HAN_POST.open('inbox'); });
    bind('#gcFest', () => { if (window.HAN_FESTIVAL) window.HAN_FESTIVAL.open('fireworks'); });
    bind('#gaEvents', () => { if (window.HAN_EVENTS) window.HAN_EVENTS.open(); });
    bind('#gaSea', () => { if (window.HAN_SEA) window.HAN_SEA.openBeach(); });
    bind('#gaAudit', () => { if (window.HAN_CIVIC_LAW) window.HAN_CIVIC_LAW.openLaw('audit'); });
    bind('#hsLap', () => { if (window.HAN_TECH) window.HAN_TECH.openShowroom('laptop'); });
    bind('#hsPc', () => { if (window.HAN_TECH) window.HAN_TECH.openShowroom('pc'); });

    const plPc = win.querySelector('#hsPlacePc');
    if (plPc) plPc.onclick = () => {
      if (!state.pcId) return toast('Bạn cần mua 1 bộ PC Để bàn trước đã!');
      closeComputer();
      if (typeof ENGINE !== 'undefined' && ENGINE.m && window.HAN_HOME_ALTAR && window.HAN_HOME_ALTAR.isHome && window.HAN_HOME_ALTAR.isHome(ENGINE.m)) {
        // Đặt ngay dàn PC lên sàn/bàn trong nhà để người chơi bấm [F] dời tùy thích
        const K = (typeof KIND !== 'undefined') ? KIND.home_pc_desk : null;
        if (K && ENGINE.p) {
          if (ENGINE.m.objs.some((o) => o.k === 'home_pc_desk')) {
            return toast('🖥️ Trong nhà đã có Dàn PC rồi! Hãy lại gần bấm [F] để bưng dời hoặc [E] để bật máy.');
          }
          const ob = { k: 'home_pc_desk', x: Math.round(ENGINE.p.x), y: Math.round(ENGINE.p.y - 28), o: {}, w: K.w, h: K.h, _homeManaged: true };
          ENGINE.m.objs.push(ob);
          const rx = (K.col && K.col[0]) || 28, ry = (K.col && K.col[1]) || 13;
          const sbox = [ob.x - rx, ob.y - ry, ob.x + rx, ob.y];
          sbox._fromHomeItem = true;
          if (Array.isArray(ENGINE.m.sol)) ENGINE.m.sol.push(sbox);
          if (window.HAN_HOME_ALTAR && window.HAN_HOME_ALTAR.saveLayout) window.HAN_HOME_ALTAR.saveLayout(ENGINE.m);
          toast('🖥️ Đã bày & lưu dàn PC HânOS ngay trước mặt! Bấm [F] để bưng dời vị trí hoặc [E] để bật máy!');
        }
      } else {
        toast('🏠 Hãy bước vào bên trong nhà riêng của bạn rồi bấm nút này để bày dàn PC lên bàn nhé!');
      }
    };
  }

  /* --- 4. PHÍM TẮT [L] MỞ LAPTOP & [K] MỞ PC ĐỂ BÀN --- */
  // Cùng điều kiện bật đèn xe trong 05_xe_va_csgt.js: đang lái, hoặc cách xe đỗ dưới 64px
  function lKeyIsForCar() {
    const d = window.HAN_DRIVE; if (!d) return false; if (d.inCar) return true;
    const v = d.v, E = typeof ENGINE !== 'undefined' ? ENGINE : null;
    return !!(v && E && E.p && E.m && v.map == E.m.id && Math.hypot(E.p.x - v.x, E.p.y - v.y) < 64);
  }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // giữ Ctrl+L của trình duyệt
    if (document.activeElement && (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable)) return;
    if (e.key === 'Escape' && overlay.style.display === 'flex') { closeComputer(); return; }
    if (window.HAN_CIVIC && window.HAN_CIVIC.open) return;
    if (typeof WMAP !== 'undefined' && WMAP.on?.()) return;
    if ((e.key === 'l' || e.key === 'L') && !lKeyIsForCar()) { e.preventDefault(); openComputer('laptop'); }
    if (e.key === 'k' || e.key === 'K') { e.preventDefault(); openComputer('pc'); }
  });

  window.HAN_COMPUTER = {
    open: openComputer,
    close: closeComputer,
    setLaptop: (id) => { state.laptopId = id; saveState(); },
    setPc: (id) => { state.pcId = id; saveState(); },
    getState: () => state,
    getBonusPct,
    recordTx: pushTx,
    getSummary: () => txSum,
    isOpen: () => overlay.style.display === 'flex'
  };
})();
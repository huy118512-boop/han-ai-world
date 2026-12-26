'use strict';
/* ===== MODULE 28: TẬP ĐOÀN CÔNG NGHỆ & NHÀ MÁY BÁN DẪN HÂNTECH · HÂNSEMI =====
   - Tổ hợp công nghiệp công nghệ cao trên bản đồ City (Map [M] -> 🔬 Nhà máy Chip HânTech):
     1. Khu Phòng Sạch & Xưởng Sản xuất Chip Bán dẫn (Cleanroom):
        * Kỹ sư Thiết kế Vi mạch (mini-game kiểm tra mạch logic -> +45 Xu + tăng Chip Thiết kế)
        * Kỹ thuật viên Khắc Wafer Bán dẫn (căn nhiệt độ/áp suất -> +55 Xu + tăng Lô Wafer)
        * Kỹ sư Lắp ráp & QC (lắp Smartphone / Laptop / PC -> +60 Xu + tăng Kho Thành phẩm)
        * Đạt mốc sản lượng tuần (>= 10 sản phẩm) -> tự động giảm giá 10% toàn Showroom HânTech!
     2. Showroom HânTech (Bán thiết bị theo CẤU HÌNH THẬT — Chip, RAM, SSD, Hiệu suất):
        * 4 đời Smartphone (tích hợp đồng bộ với HânPhone).
        * 3 cấu hình Laptop (HânBook Air / Pro / Studio) mang theo người bấm [L] mở mọi nơi.
        * 3 cấu hình PC Để bàn (HânPC Office / Workstation / Quantum) tặng +8% đến +15% hiệu suất
          & có thể lấy dàn PC đặt trực tiếp trong nhà riêng bằng phím [F]!
     3. Trung tâm Hợp tác Doanh nghiệp (B2B):
        * Ký & thực hiện hợp đồng cung cấp máy tính/chip giữa HânTech với Ngân hàng, Bệnh viện,
          Trường học, Chuỗi Café, Bưu điện... nhận hoa hồng Xu & ghi vào nhật ký minh bạch. */
(() => {
  if (window.HAN_TECH) return;

  const TS = (typeof T === 'number') ? T : 32;
  const HT_TX = 4.0, HT_TY = 62.0; // Đất trống rìa Tây (khu Đông Nam không đủ chỗ)
  const TECH_KEY = 'han_tech_factory_v1';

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

  /* --- 1. DANH MỤC CẤU HÌNH PHẦN CỨNG CHUẨN (CHIP · RAM · SSD · HIỆU SUẤT) --- */
  const LAPTOP_SPECS = [
    { id: 'hb_air',    name: 'HânBook Air 14"',    tier: 1, price: 160, chip: 'HânChip H1 (6 nhân)',  ramGb: 8,  ssdGb: 256, maxApps: 6,  bonusPct: 4,  desc: 'Nhẹ gọn mang đi Café · Mở App cơ bản & Nghề nghiệp.' },
    { id: 'hb_pro',    name: 'HânBook Pro 16"',    tier: 2, price: 320, chip: 'HânChip H2 Pro (10 nhân)', ramGb: 16, ssdGb: 512, maxApps: 10, bonusPct: 8,  desc: 'Mạnh mẽ · Chạy Trợ lý Báo cáo, B2B & Cổng Dịch vụ công.' },
    { id: 'hb_studio', name: 'HânBook Studio Ultra', tier: 3, price: 520, chip: 'HânChip H3 Ultra (14 nhân)', ramGb: 32, ssdGb: 1024, maxApps: 16, bonusPct: 12, desc: 'Cấu hình đỉnh di động · Cài không giới hạn mọi App.' }
  ];

  const PC_SPECS = [
    { id: 'pc_office', name: 'HânPC Office Gen-1',     tier: 1, price: 240, chip: 'HânCore H1 Desktop',   ramGb: 16, ssdGb: 512,  maxApps: 10, bonusPct: 8,  desc: 'Đặt tại nhà [F] · Màn hình rộng +8% thưởng báo cáo/ca.' },
    { id: 'pc_work',   name: 'HânPC Workstation Pro',  tier: 2, price: 420, chip: 'HânCore H2 Pro 16C',   ramGb: 32, ssdGb: 1024, maxApps: 14, bonusPct: 12, desc: 'Màn hình kép · Quản trị công ty & B2B (+12% hiệu suất).' },
    { id: 'pc_quantum',name: 'HânPC Quantum 2027 Max', tier: 3, price: 680, chip: 'HânCore H3 Max 24C',   ramGb: 64, ssdGb: 2048, maxApps: 20, bonusPct: 15, desc: 'Dàn PC khủng nhất TP · Full App Nhà nước & +15% thưởng.' }
  ];

  const B2B_POOL = [
    { id: 'b2b_bank',   issuer: 'HânTech Semi', partner: 'Ngân hàng Trung tâm',      title: 'Cung cấp 5 dàn HânPC Workstation bảo mật', reward: 110, reqJob: 'Chủ DN / Kỹ sư' },
    { id: 'b2b_hosp',   issuer: 'HânTech Semi', partner: 'Bệnh viện Đa khoa TP',     title: 'Lắp đặt hệ thống Chip quản lý hồ sơ Y tế', reward: 125, reqJob: 'Chủ DN / Kỹ sư' },
    { id: 'b2b_cafe',   issuer: 'HânTech Semi', partner: 'Chuỗi Café & Phố Đêm',     title: 'Cung cấp 8 máy POS & HânBook quản lý thu-chi', reward: 95,  reqJob: 'Chủ DN / Kỹ sư' },
    { id: 'b2b_school', issuer: 'HânTech Semi', partner: 'Trường Hân Academy',       title: 'Trang bị phòng máy thực hành bán dẫn 2027', reward: 135, reqJob: 'Chủ DN / Kỹ sư' },
    { id: 'b2b_gov',    issuer: 'HânTech Semi', partner: 'Trung tâm Hành chính TP',  title: 'Triển khai máy chủ Cổng Dịch vụ công điện tử', reward: 150, reqJob: 'Chủ DN / Kỹ sư' }
  ];

  const factoryState = (() => {
    const def = {
      designsDone: 0, wafersDone: 0, unitsAssembled: 0, shiftsToday: 0, shiftsDay: '',
      b2bCompleted: [], customContracts: []
    };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(TECH_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveFactory = () => { try { localStorage.setItem(TECH_KEY, JSON.stringify(factoryState)); } catch (e) {} };

  function getDiscountFactor() {
    // Khi tổng sản lượng nhà máy đạt >= 10 -> giảm giá 10% toàn Showroom HânTech
    const total = (factoryState.designsDone || 0) + (factoryState.wafersDone || 0) + (factoryState.unitsAssembled || 0);
    return total >= 10 ? 0.90 : 1.0;
  }

  /* --- 2. ĐỒ HỌA 2.5D SẮC NÉT CHO TỔ HỢP NHÀ MÁY BÁN DẪN & DÀN PC ĐỂ BÀN --- */
  function registerTechKindsAndMap() {
    if (typeof KIND !== 'undefined') {
      if (!KIND.hantech_factory_bld) {
        KIND.hantech_factory_bld = {
          w: 196, h: 156, col: [90, 28], sh: 44, lt: [0, -56, 102, 0.62],
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(14, 56, 174, 96);
            // Khối nhà máy công nghệ cao vỏ hợp kim bạc-xanh + kính phản quang
            box(g, 10, 46, 176, 104, '#cbd5e1', '#334155');
            // Tháp phòng sạch Cleanroom bên trái
            box(g, 16, 20, 62, 30, '#0f172a', '#020617');
            box(g, 22, 26, 50, 18, '#38bdf8', '#0284c7');
            // Biển hiệu lớn HÂNTECH · BÁN DẪN & PC
            box(g, 82, 18, 98, 22, '#1e3a8a', '#0f172a');
            g.fillStyle = '#fde047'; g.font = "bold 8.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
            g.fillText('HÂNTECH · CHIP & PC', 131, 32);
            // Biểu tượng con chip vàng bên cánh trái
            box(g, 24, 62, 42, 42, '#0f172a', '#334155');
            box(g, 33, 71, 24, 24, '#eab308', '#854d0e');
            g.fillStyle = '#fef08a'; g.fillRect(39, 77, 12, 12);
            // Mặt kính showroom hiện đại bên phải
            box(g, 118, 58, 58, 46, '#7dd3fc', '#0369a1');
            g.fillStyle = 'rgba(255,255,255,0.32)'; g.fillRect(124, 62, 7, 38); g.fillRect(138, 62, 4, 38);
            // Cửa kính tự động lớn ở giữa
            box(g, 76, 92, 36, 58, '#1e293b', '#0f172a');
            box(g, 79, 96, 30, 50, '#bae6fd', '#0284c7');
          }
        };
      }
      if (!KIND.ht_chip_desk) {
        KIND.ht_chip_desk = {
          w: 78, h: 48, col: [34, 14], sh: 16,
          act: 'ht_job_design', lab: 'Trạm Thiết kế Vi mạch Bán dẫn · Làm ca (+45 Xu) [E]',
          d(g) {
            box(g, 4, 14, 70, 30, '#334155', '#0f172a');
            box(g, 10, 4, 28, 16, '#0f172a', '#020617');
            g.fillStyle = '#22c55e'; g.fillRect(13, 7, 22, 10);
            box(g, 42, 4, 24, 16, '#0f172a', '#020617');
            g.fillStyle = '#38bdf8'; g.fillRect(45, 7, 18, 10);
          }
        };
      }
      if (!KIND.ht_wafer_machine) {
        KIND.ht_wafer_machine = {
          w: 84, h: 56, col: [38, 16], sh: 18,
          act: 'ht_job_wafer', lab: 'Máy Khắc Quang học Wafer (Phòng sạch) · Làm ca (+55 Xu) [E]',
          d(g) {
            box(g, 4, 8, 76, 44, '#e2e8f0', '#475569');
            box(g, 12, 14, 36, 26, '#0f172a', '#020617');
            // Đĩa Wafer silicon ánh tím-xanh bên trong buồng kính
            g.fillStyle = '#38bdf8'; g.beginPath(); g.arc(30, 27, 9, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#facc15'; g.fillRect(28, 18, 4, 18);
            box(g, 54, 14, 20, 26, '#1e293b', '#0f172a');
            g.fillStyle = '#4ade80'; g.fillRect(58, 18, 12, 5);
            g.fillStyle = '#ef4444'; g.fillRect(58, 26, 6, 4);
          }
        };
      }
      if (!KIND.ht_assembly_line) {
        KIND.ht_assembly_line = {
          w: 96, h: 44, col: [44, 14], sh: 16,
          act: 'ht_job_assembly', lab: 'Dây chuyền Lắp ráp & QC (Phone/Laptop/PC) · Làm ca (+60 Xu) [E]',
          d(g) {
            box(g, 2, 12, 92, 26, '#475569', '#1e293b');
            box(g, 6, 16, 84, 14, '#1e293b', '#0f172a');
            // Linh kiện Phone, Laptop, PC trên băng chuyền
            box(g, 14, 18, 10, 10, '#38bdf8', '#0284c7');
            box(g, 40, 16, 18, 12, '#cbd5e1', '#475569');
            box(g, 68, 15, 16, 14, '#facc15', '#854d0e');
          }
        };
      }
      if (!KIND.ht_showroom_desk) {
        KIND.ht_showroom_desk = {
          w: 88, h: 48, col: [40, 14], sh: 16,
          act: 'ht_open_showroom', lab: 'Showroom HânTech · Mua Smartphone, Laptop & PC theo Cấu hình [E]',
          d(g) {
            box(g, 4, 14, 80, 30, '#f8fafc', '#64748b');
            box(g, 10, 6, 12, 14, '#0f172a', '#38bdf8');  // Smartphone
            box(g, 30, 6, 22, 14, '#1e293b', '#94a3b8');  // Laptop
            g.fillStyle = '#38bdf8'; g.fillRect(32, 8, 18, 9);
            box(g, 58, 4, 20, 16, '#0f172a', '#facc15');  // PC
            g.fillStyle = '#a855f7'; g.fillRect(60, 6, 16, 10);
          }
        };
      }
      if (!KIND.ht_b2b_desk) {
        KIND.ht_b2b_desk = {
          w: 76, h: 46, col: [34, 14], sh: 16,
          act: 'ht_open_b2b', lab: 'Bàn Hợp tác Doanh nghiệp (B2B) · Ký hợp đồng cung ứng [E]',
          d(g) {
            box(g, 4, 14, 68, 28, '#1e3a8a', '#0f172a');
            box(g, 12, 6, 22, 12, '#f8fafc', '#64748b');
            box(g, 42, 6, 20, 12, '#facc15', '#854d0e');
          }
        };
      }
      // Dàn PC Để bàn đặt trong nhà riêng (kết hợp cơ chế bưng đồ [F] của Module 25!)
      if (!KIND.home_pc_desk) {
        KIND.home_pc_desk = {
          w: 66, h: 46, col: [28, 13], sh: 14, lt: [0, -18, 52, 0.35],
          act: 'open_desktop_pc',
          lab: 'Dàn PC Để bàn HânOS · Mở Máy tính (+Hiệu suất) [E] · Bưng dời [F]',
          d(g) {
            g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(4, 16, 58, 26);
            // Bàn máy tính hiện đại
            box(g, 4, 14, 58, 24, '#334155', '#0f172a');
            box(g, 6, 16, 54, 14, '#475569', '#1e293b');
            // Màn hình chính + màn hình phụ
            box(g, 10, 4, 24, 14, '#0f172a', '#38bdf8');
            g.fillStyle = '#38bdf8'; g.fillRect(12, 6, 20, 10);
            box(g, 36, 6, 14, 12, '#0f172a', '#a855f7');
            g.fillStyle = '#a855f7'; g.fillRect(38, 8, 10, 8);
            // Thùng Case PC có đèn LED RGB
            box(g, 52, 8, 9, 18, '#0f172a', '#facc15');
            g.fillStyle = '#22c55e'; g.fillRect(55, 11, 3, 12);
            // Bàn phím & chuột
            box(g, 18, 22, 18, 4, '#1e293b', '#020617');
            box(g, 40, 22, 5, 4, '#cbd5e1', '#475569');
          }
        };
      }
    }

    if (typeof MAPS !== 'undefined' && !MAPS.hantech_factory) {
      MAPS.hantech_factory = {
        n: 'Tập đoàn Công nghệ & Nhà máy Bán dẫn HânTech',
        w: 28, h: 20, sp: [14, 17.2], rk: null, base: 'h',
        fill: [
          ['o', 1, 3, 13, 15],  // Cánh trái: Sàn phòng sạch Cleanroom sáng
          ['w', 14, 3, 13, 15], // Cánh phải: Sàn gỗ Showroom & Văn phòng B2B
          ['c', 12, 10, 4, 8],
          ['u', 12, 18, 4, 2]
        ],
        obj: [
          // Khu Phòng sạch & Xưởng Bán dẫn (trái)
          ['ht_chip_desk', 4.5, 6.0],
          ['ht_wafer_machine', 9.8, 6.2],
          ['ht_assembly_line', 6.8, 11.2],
          ['table', 4.5, 14.8], ['chair', 3.4, 15.1], ['chair', 5.6, 15.1],
          ['plant', 2.0, 5.0], ['plant', 2.0, 16.0],
          // Khu Showroom & Hợp tác B2B (phải)
          ['ht_showroom_desk', 20.5, 6.4],
          ['ht_b2b_desk', 20.5, 11.4],
          ['table', 17.5, 14.8], ['chair', 16.4, 15.1], ['chair', 18.6, 15.1],
          ['table', 23.5, 14.8], ['chair', 22.4, 15.1], ['chair', 24.6, 15.1],
          ['plant', 26.0, 5.0], ['plant', 26.0, 16.0]
        ],
        door: [[12, 18.4, 4, 1.6, 'city', HT_TX, HT_TY + 2.5, 'Ra Khu Công nghệ cao HânTech']],
        npc: [
          { n: 'Kỹ sư trưởng Quang (Cleanroom)', x: 7.2 * TS, y: 4.8 * TS, dir: 0, hair: '#1e293b', shirt: '#f8fafc', pants: '#e2e8f0', say: ['Chào mừng đến Xưởng Bán dẫn HânSemi! Bạn có thể chọn nghề Thiết kế Vi mạch, Khắc Wafer hoặc Lắp ráp Phone/Laptop/PC ngay tại 3 trạm bên trái!'] },
          { n: 'Quản lý Showroom Nhi', x: 20.5 * TS, y: 5.0 * TS, dir: 0, hair: '#451a03', shirt: '#0284c7', pants: '#1e293b', say: ['Bên mình bán đủ cấu hình HânPhone, Laptop HânBook & PC Để bàn HânPC! Càng nhiều người làm xưởng, Showroom càng giảm giá 10%!'] },
          { n: 'Giám đốc Đối ngoại B2B Đức', x: 20.5 * TS, y: 10.0 * TS, dir: 0, hair: '#334155', shirt: '#1e3a8a', pants: '#0f172a', say: ['Bấm [E] tại bàn B2B để ký hợp đồng cung cấp máy tính cho các công ty và cơ quan Nhà nước nhé!'] }
        ]
      };
    }

    if (typeof WMAP !== 'undefined' && WMAP && Array.isArray(WMAP._z) && typeof GEO !== 'undefined') {
      if (!WMAP._z.some((z) => z.id === 'hantech_factory')) {
        const x = HT_TX / GEO.W * 380, y = HT_TY / GEO.H * 240;
        WMAP._z.push({
          id: 'hantech_factory', open: 1, to: ['city', HT_TX, HT_TY + 2.5],
          l: 'Nhà máy Bán dẫn & Showroom HânTech', s: '🔬 Nhà máy Chip', gp: 'Khu Công nghệ cao',
          tx: HT_TX, ty: HT_TY, col: '#0284c7',
          d: 'Sản xuất chip bán dẫn, lắp ráp Smartphone/Laptop/PC, mua máy theo cấu hình & ký hợp đồng B2B.',
          x, y, hv: 0, rc: [x - 20, y - 16, 40, 32]
        });
      }
    }
  }

  function placeTechOnCity(m) {
    if (!m || m.id !== 'city') return;
    if (!m.objs.some((o) => o.k === 'hantech_factory_bld') && KIND.hantech_factory_bld) {
      const K = KIND.hantech_factory_bld;
      const ob = { k: 'hantech_factory_bld', x: (HT_TX + 0.5) * TS, y: (HT_TY + 1) * TS, o: {}, w: K.w, h: K.h };
      m.objs.push(ob);
      m.sol.push([ob.x - K.col[0], ob.y - K.col[1], ob.x + K.col[0], ob.y]);
      m.lights.push({ x: ob.x + K.lt[0], y: ob.y + K.lt[1], r: K.lt[2], a: K.lt[3] });
    }
    if (Array.isArray(MAPS.city && MAPS.city.door) && !MAPS.city.door.some((d) => d[4] === 'hantech_factory')) {
      MAPS.city.door.push([HT_TX - 1, HT_TY + 0.6, 3, 1.4, 'hantech_factory', 14, 16.8, 'Vào Nhà máy Bán dẫn HânTech']);
    }
  }

  /* --- 3. MINI-GAME 3 NGHỀ PHÒNG SẠCH BÁN DẪN --- */
  function openTechJobModal(jobKind) {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'hantech_job';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const curDayKey = (window.HAN_CLOCK && typeof window.HAN_CLOCK.day === 'number')
      ? ('d_' + window.HAN_CLOCK.day) : new Date().toISOString().slice(0, 10);
    if (factoryState.shiftsDay !== curDayKey) {
      factoryState.shiftsDay = curDayKey;
      factoryState.shiftsToday = 0;
      saveFactory();
    }
    const overShift = (factoryState.shiftsToday >= 3);
    const mult = overShift ? 0.5 : 1.0;

    if (jobKind === 'design') {
      const pay = Math.round(45 * mult);
      const q = [
        { p: 'Cổng logic AND nhận đầu vào (1, 1) sẽ xuất ra mức tín hiệu nào?', opts: ['1 (Bật)', '0 (Tắt)', 'Lỗi mạch'], ans: 0 },
        { p: 'Để giảm tỏa nhiệt cho HânChip H3 Ultra, nên ưu tiên tiến trình nào?', opts: ['Tiến trình 3nm', 'Tiến trình 90nm', 'Bỏ qua tản nhiệt'], ans: 0 },
        { p: 'Thành phần nào lưu dữ liệu tạm thời siêu tốc cho CPU xử lý?', opts: ['RAM & Bộ nhớ đệm Cache', 'Vỏ máy', 'Dây nguồn'], ans: 0 }
      ][Math.floor(Math.random() * 3)];

      boxEl.innerHTML =
        '<h3><span>🔬 KỸ SƯ THIẾT KẾ VI MẠCH (+' + pay + ' Xu)</span><button id="cvX">✕ Đóng</button></h3>' +
        '<div class="card" style="padding:10px"><b>Kiểm tra bản vẽ HânChip:</b><div style="margin:6px 0">' + esc(q.p) + '</div>' +
        q.opts.map((o, i) => '<button class="htAns" data-i="' + i + '" style="display:block;width:100%;text-align:left;margin-top:5px;padding:7px">' + esc(o) + '</button>').join('') +
        '</div>';
      boxEl.style.display = 'block';
      boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
      boxEl.querySelectorAll('.htAns').forEach((b) => {
        b.onclick = () => {
          if (Number(b.dataset.i) === q.ans) {
            factoryState.designsDone++; factoryState.shiftsToday++; saveFactory();
            if (window.HAN_WALLET) window.HAN_WALLET.add(pay, 'Lương Kỹ sư Thiết kế Vi mạch HânTech');
            snd(820, 0.12, 'triangle', 0.08);
            toast('✅ Bản thiết kế vi mạch đạt chuẩn! Nhận +' + pay + ' Xu' + (overShift ? ' (Ca 4+ giảm 50%)' : '') + '!');
            window.HAN_CIVIC.close();
          } else {
            snd(220, 0.1, 'sawtooth', 0.06);
            toast('❌ Chưa chính xác, kiểm tra lại sơ đồ mạch nhé!');
          }
        };
      });
    } else if (jobKind === 'wafer') {
      const pay = Math.round(55 * mult);
      let temp = 40;
      boxEl.innerHTML =
        '<h3><span>🧪 KỸ THUẬT VIÊN KHẮC WAFER (+' + pay + ' Xu)</span><button id="cvX">✕ Đóng</button></h3>' +
        '<div class="card" style="padding:10px"><b>Căn nhiệt độ buồng quang khắc vào vùng xanh (65°C – 75°C) rồi bấm Khắc Wafer:</b>' +
        '<div style="margin:8px 0;font-size:15px">Nhiệt độ hiện tại: <b id="htTempVal" style="color:#fde047">40°C</b></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button id="htPlus">+10°C</button><button id="htPlus3">+3°C</button><button id="htMinus">-5°C</button>' +
        '<button id="htRunWafer" class="on">⚡ Khắc đĩa Wafer ngay</button></div></div>';
      boxEl.style.display = 'block';
      const valEl = boxEl.querySelector('#htTempVal');
      const upd = () => { valEl.textContent = temp + '°C'; valEl.style.color = (temp >= 65 && temp <= 75) ? '#4ade80' : '#fde047'; };
      boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
      boxEl.querySelector('#htPlus').onclick = () => { temp += 10; upd(); };
      boxEl.querySelector('#htPlus3').onclick = () => { temp += 3; upd(); };
      boxEl.querySelector('#htMinus').onclick = () => { temp = Math.max(20, temp - 5); upd(); };
      boxEl.querySelector('#htRunWafer').onclick = () => {
        if (temp >= 65 && temp <= 75) {
          factoryState.wafersDone++; factoryState.shiftsToday++; saveFactory();
          if (window.HAN_WALLET) window.HAN_WALLET.add(pay, 'Lương Kỹ thuật viên Wafer HânSemi');
          snd(860, 0.12, 'triangle', 0.08);
          toast('✅ Đĩa Wafer silicon hoàn hảo (0 lỗi nano)! Nhận +' + pay + ' Xu!');
          window.HAN_CIVIC.close();
        } else {
          toast('⚠️ Nhiệt độ chưa nằm trong khoảng chuẩn 65°C – 75°C!');
        }
      };
    } else {
      const pay = Math.round(60 * mult);
      boxEl.innerHTML =
        '<h3><span>🔧 KỸ SƯ LẮP RÁP & QC PHẦN CỨNG (+' + pay + ' Xu)</span><button id="cvX">✕ Đóng</button></h3>' +
        '<div class="card" style="padding:10px"><b>Chọn dòng máy xuất xưởng cho ca lắp ráp này:</b>' +
        '<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:8px">' +
        '<button class="on htAsm" data-n="HânPhone Ultra 5G">📱 Lắp HânPhone</button>' +
        '<button class="on htAsm" data-n="Laptop HânBook Pro">💻 Lắp Laptop HânBook</button>' +
        '<button class="on htAsm" data-n="Dàn PC HânPC Quantum">🖥️ Lắp Dàn PC Để bàn</button>' +
        '</div></div>';
      boxEl.style.display = 'block';
      boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
      boxEl.querySelectorAll('.htAsm').forEach((b) => {
        b.onclick = () => {
          factoryState.unitsAssembled++; factoryState.shiftsToday++; saveFactory();
          if (window.HAN_WALLET) window.HAN_WALLET.add(pay, 'Lương Lắp ráp & QC: ' + b.dataset.n);
          snd(900, 0.12, 'triangle', 0.09);
          toast('✅ Xuất xưởng lô ' + b.dataset.n + ' đạt chuẩn QC! Nhận +' + pay + ' Xu!');
          window.HAN_CIVIC.close();
        };
      });
    }
  }

  /* --- 4. SHOWROOM MUA LAPTOP & PC THEO CẤU HÌNH + HỢP TÁC B2B --- */
  function openShowroomModal(tab) {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'hantech_showroom';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const curTab = tab || 'laptop';
    const disc = getDiscountFactor();
    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const eq = (window.HAN_COMPUTER && window.HAN_COMPUTER.getState) ? window.HAN_COMPUTER.getState() : { laptopId: null, pcId: null };

    let html = '<h3><span>🖥️ SHOWROOM HÂNTECH (CẤU HÌNH CHUẨN)</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:7px 10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
      '<span>Ví Xu: <b>' + fmtXu(xu) + '</b></span>' +
      '<span>' + (disc < 1 ? '🔥 Đang GIẢM 10% (nhờ đạt mốc sản lượng nhà máy!)' : 'Sản lượng xưởng: ' + (factoryState.designsDone + factoryState.wafersDone + factoryState.unitsAssembled) + '/10 để mở giảm 10%') + '</span></div>' +
      '<div class="tabs">' +
      '<button id="srLap" class="' + (curTab === 'laptop' ? 'on' : '') + '">💻 Laptop (Cầm tay [L])</button>' +
      '<button id="srPc" class="' + (curTab === 'pc' ? 'on' : '') + '">🖥️ PC Để bàn ([K] / Đặt nhà)</button>' +
      '<button id="srPh" class="' + (curTab === 'phone' ? 'on' : '') + '">📱 Smartphone (HânPhone)</button>' +
      '</div>';

    if (curTab === 'laptop') {
      LAPTOP_SPECS.forEach((l) => {
        const finalP = Math.round(l.price * disc);
        const owned = (eq.laptopId === l.id);
        html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<div><b>💻 ' + esc(l.name) + '</b>' +
          '<div style="font-size:11px;color:#7dd3fc">Chip: ' + esc(l.chip) + ' · RAM ' + l.ramGb + 'GB · SSD ' + l.ssdGb + 'GB · Tối đa ' + l.maxApps + ' App</div>' +
          '<div style="font-size:11px;opacity:.85">' + esc(l.desc) + '</div></div>' +
          (owned ? '<span class="badge ok">Đang dùng</span>' : '<button class="on srBuyLap" data-id="' + l.id + '">Mua ' + fmtXu(finalP) + '</button>') +
          '</div>';
      });
    } else if (curTab === 'pc') {
      PC_SPECS.forEach((p) => {
        const finalP = Math.round(p.price * disc);
        const owned = (eq.pcId === p.id);
        html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<div><b>🖥️ ' + esc(p.name) + '</b>' +
          '<div style="font-size:11px;color:#fde047">Chip: ' + esc(p.chip) + ' · RAM ' + p.ramGb + 'GB · SSD ' + p.ssdGb + 'GB · +' + p.bonusPct + '% Hiệu suất</div>' +
          '<div style="font-size:11px;opacity:.85">' + esc(p.desc) + '</div></div>' +
          (owned ? '<span class="badge ok">Đang dùng</span>' : '<button class="on srBuyPc" data-id="' + p.id + '">Mua ' + fmtXu(finalP) + '</button>') +
          '</div>';
      });
    } else {
      html += '<div class="card" style="padding:12px;margin-top:6px">Các dòng <b>HânPhone Lite / Pro / Ultra 5G</b> được bán & thu cũ đổi mới trực tiếp ngay trong App <b>🏪 Mua Máy</b> trên điện thoại của bạn!<br><button id="srOpenPh" class="on" style="margin-top:8px">📱 Mở Cửa hàng Hân Mobile ngay</button></div>';
    }

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#srLap').onclick = () => openShowroomModal('laptop');
    boxEl.querySelector('#srPc').onclick = () => openShowroomModal('pc');
    boxEl.querySelector('#srPh').onclick = () => openShowroomModal('phone');

    const opPh = boxEl.querySelector('#srOpenPh');
    if (opPh) opPh.onclick = () => { window.HAN_CIVIC.close(); if (window.HAN_PHONE) window.HAN_PHONE.open('store'); };

    boxEl.querySelectorAll('.srBuyLap').forEach((b) => {
      b.onclick = () => {
        const l = LAPTOP_SPECS.find((x) => x.id === b.dataset.id);
        if (!l) return;
        const finalP = Math.round(l.price * disc);
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(finalP, 'Mua Laptop ' + l.name)) return;
        if (window.HAN_COMPUTER && window.HAN_COMPUTER.setLaptop) window.HAN_COMPUTER.setLaptop(l.id);
        snd(880, 0.14, 'triangle', 0.09);
        toast('💻 Đã mua ' + l.name + '! Bấm phím [L] ở bất cứ đâu để mở Laptop lên làm việc!');
        openShowroomModal('laptop');
      };
    });
    boxEl.querySelectorAll('.srBuyPc').forEach((b) => {
      b.onclick = () => {
        const p = PC_SPECS.find((x) => x.id === b.dataset.id);
        if (!p) return;
        const finalP = Math.round(p.price * disc);
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(finalP, 'Mua Dàn PC ' + p.name)) return;
        if (window.HAN_COMPUTER && window.HAN_COMPUTER.setPc) window.HAN_COMPUTER.setPc(p.id);
        snd(880, 0.14, 'triangle', 0.09);
        toast('🖥️ Đã mua ' + p.name + '! Bấm [K] để mở Desktop PC hoặc vào nhà đặt dàn PC lên bàn!');
        openShowroomModal('pc');
      };
    });
  }

  function openB2BModal() {
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'hantech_b2b';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const pcBonus = (window.HAN_COMPUTER && window.HAN_COMPUTER.getBonusPct) ? window.HAN_COMPUTER.getBonusPct() : 0;
    const doneSet = new Set(factoryState.b2bCompleted || []);

    let html = '<h3><span>🤝 HỢP TÁC CÔNG TY (B2B) · HÂNTECH</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:9px 10px">Ký & nghiệm thu hợp đồng cung ứng thiết bị giữa <b>HânTech Semi</b> với các Công ty / Cơ quan Nhà nước.' +
      (pcBonus > 0 ? (' <b style="color:#4ade80">(Đang cộng +' + pcBonus + '% thưởng nhờ cấu hình PC/Laptop!)</b>') : '') + '</div>';

    B2B_POOL.forEach((ct) => {
      const done = doneSet.has(ct.id);
      const finalR = Math.round(ct.reward * (1 + pcBonus / 100));
      html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<div><b>' + esc(ct.issuer) + ' ⇄ ' + esc(ct.partner) + '</b>' +
        '<div style="font-size:12px">' + esc(ct.title) + '</div></div>' +
        (done ? '<span class="badge ok">Đã nghiệm thu</span>'
          : '<button class="on b2bSign" data-id="' + ct.id + '">✍️ Ký & Bàn giao (+' + finalR + ' Xu)</button>') +
        '</div>';
    });

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelectorAll('.b2bSign').forEach((b) => {
      b.onclick = () => {
        const ct = B2B_POOL.find((x) => x.id === b.dataset.id);
        if (!ct) return;
        const finalR = Math.round(ct.reward * (1 + pcBonus / 100));
        factoryState.b2bCompleted.push(ct.id);
        saveFactory();
        if (window.HAN_WALLET) window.HAN_WALLET.add(finalR, 'Hợp đồng B2B: ' + ct.partner);
        snd(880, 0.14, 'triangle', 0.09);
        toast('🤝 Ký & bàn giao thành công hợp đồng với ' + ct.partner + '! Nhận +' + finalR + ' Xu!');
        openB2BModal();
      };
    });
  }

  /* --- 5. HOOK ENGINE --- */
  registerTechKindsAndMap();

  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      const r = _ld.call(this, id, ...a);
      placeTechOnCity(this.m);
      return r;
    };
    if (ENGINE.m) placeTechOnCity(ENGINE.m);

    const _use = ENGINE.use;
    ENGINE.use = function () {
      const t = this.tg ? this.tg() : null;
      if (t && t.t === 'act' && t.o && typeof KIND !== 'undefined' && KIND[t.o.k]) {
        const ac = KIND[t.o.k].act;
        if (ac === 'ht_job_design') { openTechJobModal('design'); return; }
        if (ac === 'ht_job_wafer') { openTechJobModal('wafer'); return; }
        if (ac === 'ht_job_assembly') { openTechJobModal('assembly'); return; }
        if (ac === 'ht_open_showroom') { openShowroomModal('laptop'); return; }
        if (ac === 'ht_open_b2b') { openB2BModal(); return; }
        if (ac === 'open_desktop_pc') {
          if (window.HAN_COMPUTER) window.HAN_COMPUTER.open('pc');
          return;
        }
      }
      return _use.apply(this, arguments);
    };
  }

  window.HAN_TECH = {
    openShowroom: openShowroomModal,
    openB2B: openB2BModal,
    openJob: openTechJobModal,
    laptopSpecs: LAPTOP_SPECS,
    pcSpecs: PC_SPECS,
    factoryState: () => factoryState
  };
})();
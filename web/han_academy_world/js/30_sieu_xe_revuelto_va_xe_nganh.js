'use strict';
/* ===== MODULE 30 (V15.3 VERIFIED): LAMBORGHINI REVUELTO V12 ULTRA HD 3.2x & HỆ THỐNG XE NHÀ NƯỚC / CÔNG TY =====
   - Nâng cấp đồ họa Revuelto lên chuẩn Ultra HD 3.2x Supersampled Offscreen Sprite (240x132 -> hiển thị 76x42):
     1. LAMBORGHINI REVUELTO V12 (5 màu sơn ánh kim):
        * Cản trước carbon splitter sắc lẹm, mũi nhọn khí động học & đường gân dập nổi nắp capo.
        * Cụm đèn LED định vị chữ Y chuẩn Revuelto nằm trong hốc đèn đen bóng (trước trắng-xanh, sau đỏ rực).
        * Gương chiếu hậu khí động học 2 bên, kính lái dốc phản quang, mui đen carbon thể thao.
        * Hốc gió hông lớn hình chữ Y đặc trưng, khoang động cơ V12 lộ máy 2 hàng xi-lanh ánh đồng/titan phía sau.
        * Cánh gió sau chủ động + cặp ống xả lục giác đặt cao phụt lửa xanh-cam + khói lốp khi tăng tốc [Shift] / nẹt bô [R].
        * Tiếng bô V12 nổ rền đa tầng + backfire pop "pằng-pằng" bằng Web Audio API.
     2. XE NHÀ NƯỚC (BIỂN XANH · BIỂN ĐỎ · BIỂN NG) · BỆNH VIỆN 115 · XE ĐẶC TRƯNG TỪNG CÔNG TY:
        * Đều nâng cấp lên HD 2x có kính lái phản sáng, gương chiếu hậu, ánh kim thân xe, đèn pha ban đêm & biển số chuẩn VN.
   - 0 shadowBlur trong vòng lặp render -> giữ chắc 60 FPS!
   - Phím tắt: [V] Mở Gara · [G] Lên/Xuống xe · [R] Nẹt bô V12 phụt lửa · [H] Còi / Còi ưu tiên · [Shift] Tăng tốc. */
(() => {
  if (window.HAN_GARAGE) return;

  const SAVE_KEY = 'han_garage_revuelto_v1';
  const rnd = Math.round;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };

  const REVUELTO_COLORS = [
    { id: 'orange', name: 'Cam Arancio',  hi: '#fb923c', body: '#f97316', dark: '#9a3412', rim: '#f97316' },
    { id: 'sv_red', name: 'Đỏ Đen SV',    hi: '#ef4444', body: '#dc2626', dark: '#7f1d1d', rim: '#ef4444' },
    { id: 'yellow', name: 'Vàng Giallo',  hi: '#fef08a', body: '#facc15', dark: '#a16207', rim: '#facc15' },
    { id: 'white',  name: 'Trắng Bianco', hi: '#ffffff', body: '#e2e8f0', dark: '#94a3b8', rim: '#38bdf8' },
    { id: 'verde',  name: 'Xanh Rêu',     hi: '#65a30d', body: '#3f6212', dark: '#1a2e05', rim: '#a3e635' }
  ];

  const VEHICLES = [
    {
      id: 'lambo_revuelto', cat: 'super', name: 'Lamborghini Revuelto V12',
      price: 380, speedMult: 1.78, style: 'revuelto', plateType: 'white', plate: '43A-999.99',
      role: 'Mọi công dân (Siêu xe cá nhân)', loudV12: true, siren: false,
      desc: 'Siêu xe V12 1.001 mã lực · HD 2x cực nét · Đèn chữ Y · Nẹt bô [R] nổ rền phụt lửa!'
    },
    {
      id: 'gov_police', cat: 'gov', name: 'Xe Tuần tra Công an / CSGT',
      price: 0, speedMult: 1.48, style: 'police', plateType: 'blue', plate: '43A-001.13',
      role: 'Công an / CSGT (Biển xanh)', loudV12: false, siren: 'police',
      desc: 'Xe tuần tra trắng–xanh, đèn chớp ưu tiên đỏ-xanh & còi hụ [H] (Biển xanh).'
    },
    {
      id: 'gov_vip', cat: 'gov', name: 'Xe Lãnh đạo / Chức lớn',
      price: 0, speedMult: 1.42, style: 'vip_sedan', plateType: 'blue', plate: '80A-001.68',
      role: 'Cán bộ Hành chính / Chức lớn (Biển xanh)', loudV12: false, siren: 'vip',
      desc: 'Sedan hạng sang đen bóng ánh kim, gắn cờ đầu xe & biển xanh Trung ương 80A.'
    },
    {
      id: 'gov_military', cat: 'gov', name: 'Xe Chỉ huy Quân đội',
      price: 0, speedMult: 1.40, style: 'military', plateType: 'red', plate: 'QP-05.88',
      role: 'Quân đội / Quốc phòng (Biển đỏ)', loudV12: false, siren: 'vip',
      desc: 'SUV địa hình màu xanh rêu quân sự, phù hiệu sao vàng & Biển Đỏ chữ trắng.'
    },
    {
      id: 'gov_diplomat', cat: 'gov', name: 'Xe Ngoại giao (NG)',
      price: 0, speedMult: 1.40, style: 'diplomat', plateType: 'ng', plate: '80-NG-001',
      role: 'Đoàn Ngoại giao (Biển NG)', loudV12: false, siren: false,
      desc: 'Sedan đen ngoại giao gắn quốc kỳ đầu xe, biển trắng ký hiệu NG đỏ.'
    },
    {
      id: 'gov_ambulance', cat: 'gov', name: 'Xe Cấp cứu Bệnh viện 115',
      price: 0, speedMult: 1.52, style: 'ambulance', plateType: 'blue', plate: '43A-001.15',
      role: 'Bác sĩ / Nhân viên Bệnh viện (Miễn phí)', loudV12: false, siren: 'ambulance',
      desc: 'Ai làm Bệnh viện đều lấy lái miễn phí · Chữ thập đỏ 115, đèn chớp & còi cấp cứu [H].'
    },
    {
      id: 'co_hantech', cat: 'company', name: 'Xe Công nghệ HânTech Semi',
      price: 0, speedMult: 1.38, style: 'co_hantech', plateType: 'white', plate: '43C-888.01',
      role: 'Nhân sự Nhà máy Chip HânTech', loudV12: false, siren: false,
      desc: 'Xe điện chuyên chở thiết bị bán dẫn màu bạc–xanh dương, in logo Chip vàng.'
    },
    {
      id: 'co_post', cat: 'company', name: 'Xe Van Giao hàng Bưu điện',
      price: 0, speedMult: 1.36, style: 'co_post', plateType: 'white', plate: '43C-555.24',
      role: 'Shipper / Bưu điện Thành phố', loudV12: false, siren: false,
      desc: 'Xe van thùng cam–vàng đặc trưng Bưu điện, chuyên giao bưu kiện toàn thành phố.'
    },
    {
      id: 'co_bank', cat: 'company', name: 'Xe Bọc thép Ngân hàng',
      price: 0, speedMult: 1.32, style: 'co_bank', plateType: 'white', plate: '43A-999.01',
      role: 'Nhân sự Ngân hàng Trung tâm', loudV12: false, siren: false,
      desc: 'Xe chuyên dụng bọc thép xanh đậm–vàng có đèn cảnh báo trên nóc.'
    },
    {
      id: 'co_vet', cat: 'company', name: 'Xe Cứu hộ Thú cưng & Spa',
      price: 0, speedMult: 1.36, style: 'co_vet', plateType: 'white', plate: '43A-333.18',
      role: 'Bác sĩ Thú y & Spa', loudV12: false, siren: false,
      desc: 'Xe trắng–xanh ngọc in dấu chân thú cưng đón các bé đi khám và làm đẹp.'
    },
    {
      id: 'co_bds', cat: 'company', name: 'Xe VIP Sàn BĐS & Văn hóa',
      price: 0, speedMult: 1.38, style: 'co_bds', plateType: 'white', plate: '43A-666.88',
      role: 'Sàn BĐS / Trung tâm Văn hóa', loudV12: false, siren: false,
      desc: 'Xe sang màu trắng ngọc trai đưa đón khách đi xem mặt bằng & sự kiện.'
    }
  ];

  const state = (() => {
    const def = {
      owned: ['gov_police', 'gov_vip', 'gov_military', 'gov_diplomat', 'gov_ambulance', 'co_hantech', 'co_post', 'co_bank', 'co_vet', 'co_bds'],
      activeId: null,
      revColor: 'orange',
      muted: false
    };
    try { return Object.assign(def, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { return def; }
  })();
  const saveState = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} };

  let driving = false;
  let carAng = 0;
  let prevX = null, prevY = null;
  let exhaustFlameTimer = 0;
  let sirenOn = false;
  let sirenTick = 0;

  // Lên xe Mod 30: xuống xe của HAN_DRIVE trước để không chạy 2 hệ thống xe cùng lúc
  function startDrive() {
    const drv = window.HAN_DRIVE;
    if (drv && drv.inCar && drv.dismount) drv.dismount();
    driving = true; prevX = null; prevY = null;
  }

  /* --- VA CHẠM KHI LÁI: NƯỚC + XE NPC --- */
  const CAR_POINTS = [[26, -10], [26, 10], [0, -10], [0, 10], [-26, -10], [-26, 10]]; // [dọc thân, ngang thân]
  const NPC_GAP = 26; // khoảng cách tối thiểu (px) từ thân xe mình tới tâm xe NPC

  // Đếm số điểm trên thân xe đang nằm dưới nước
  function waterCount(x, y, ang) {
    if (typeof CITY === 'undefined' || !CITY.isWater) return 0;
    const c = Math.cos(ang), s = Math.sin(ang);
    return CAR_POINTS.filter(([a, b]) => CITY.isWater(x + a * c - b * s, y + a * s + b * c)).length;
  }

  // Khoảng cách từ xe mình (đuôi - giữa - đầu) tới một xe NPC
  function carDist(x, y, ang, npc) {
    return Math.min(...[-20, 0, 20].map((a) => Math.hypot(x + a * Math.cos(ang) - npc.x, y + a * Math.sin(ang) - npc.y)));
  }

  // Có được đi từ (ox, oy) tới (nx, ny) không? Nếu đang lỡ chạm sẵn thì vẫn cho lùi ra, tránh kẹt
  function canDrive(engine, ox, oy, nx, ny, ang) {
    if (engine.hit && engine.hit(nx, ny)) return false; // tường, nhà, nước, biên bản đồ
    if (waterCount(nx, ny, ang) > waterCount(ox, oy, ang)) return false;
    return !(engine.m.cars || []).some((npc) => {
      const d = carDist(nx, ny, ang, npc);
      return d < NPC_GAP && d < carDist(ox, oy, ang, npc);
    });
  }

  /* --- 1. BỘ TỔNG HỢP TIẾNG BÔ V12 CỰC TO & CÒI ƯU TIÊN --- */
  let actx = null;
  function getAudio() {
    if (state.muted) return null;
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) actx = new AC();
    }
    if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }

  function playV12Rev(intense) {
    const ac = getAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const dur = intense ? 1.05 : 0.45;
    // 4 tầng sóng tạo âm trầm lực + tiếng gầm V12 gắt đặc trưng Lamborghini
    [55, 110, 165, 220].forEach((baseF, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = (idx % 2 === 0) ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(baseF, now);
      osc.frequency.exponentialRampToValueAtTime(baseF * (intense ? 3.5 : 2.2), now + dur * 0.40);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.12, now + dur);

      const vol = (idx === 0 ? 0.16 : (idx === 1 ? 0.10 : 0.055)) * (intense ? 1.25 : 0.85);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain); gain.connect(ac.destination);
      osc.start(now); osc.stop(now + dur + 0.02);
    });

    if (intense) {
      [0.44, 0.58, 0.70, 0.82].forEach((delay) => {
        const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.075), ac.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ch.length * 0.22));
        const src = ac.createBufferSource();
        src.buffer = buf;
        const g = ac.createGain();
        g.gain.setValueAtTime(0.24, now + delay);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.075);
        src.connect(g); g.connect(ac.destination);
        src.start(now + delay);
      });
    }
  }

  function playHornOrSiren(veh) {
    const ac = getAudio();
    if (!ac) return;
    const now = ac.currentTime;
    if (veh && veh.siren) {
      const osc = ac.createOscillator(), g = ac.createGain();
      osc.type = 'triangle';
      const hi = veh.siren === 'ambulance' ? 880 : 960;
      const lo = veh.siren === 'ambulance' ? 620 : 540;
      osc.frequency.setValueAtTime(lo, now);
      osc.frequency.linearRampToValueAtTime(hi, now + 0.22);
      osc.frequency.linearRampToValueAtTime(lo, now + 0.44);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(g); g.connect(ac.destination);
      osc.start(now); osc.stop(now + 0.48);
    } else {
      [420, 525].forEach((f) => {
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(g); g.connect(ac.destination);
        osc.start(now); osc.stop(now + 0.24);
      });
    }
  }

  /* --- 2. BỘ CACHE SPRITE HD 2x SUPERSAMPLED (160x88 -> VẼ 74x40 SIÊU NÉT, 60 FPS) --- */
  const spriteCache = {};

  function buildRevueltoSprite(colId) {
    // Nâng cấp chuẩn 3.2x Supersampling (240x132 -> hiển thị 76x42) siêu nét khi xoay 360°
    const c = document.createElement('canvas');
    c.width = 240; c.height = 132;
    const g = c.getContext('2d');
    const col = REVUELTO_COLORS.find((x) => x.id === colId) || REVUELTO_COLORS[0];

    g.save();
    g.translate(120, 66);
    g.scale(3.2, 3.2);

    // 1. Bóng gầm siêu xe sát đường (mềm, không shadowBlur -> 60 FPS)
    g.fillStyle = 'rgba(2,6,23,0.44)';
    g.beginPath(); g.ellipse(0, 2.2, 35, 16.5, 0, 0, Math.PI * 2); g.fill();

    // 2. Cản chia gió trước Carbon Splitter nhọn & Bộ khuếch tán sau (Rear Diffuser)
    g.fillStyle = '#090d16';
    g.beginPath();
    g.moveTo(33.2, -5.8); g.lineTo(35.4, 0); g.lineTo(33.2, 5.8);
    g.lineTo(26.5, 11.2); g.lineTo(26.5, -11.2); g.closePath(); g.fill();
    g.fillRect(-33.2, -11.8, 5.5, 23.6);

    // 3. 4 bánh lốp bản rộng + kẹp phanh gốm-carbon cùng tông sơn xe (đối xứng 100%)
    g.fillStyle = '#0b0f19';
    [[11.5, -14.8, 11.5, 3.0], [11.5, 11.8, 11.5, 3.0], [-20.5, -15.4, 13.0, 3.4], [-20.5, 12.0, 13.0, 3.4]].forEach(([x, y, w, h]) => {
      g.fillRect(x, y, w, h);
    });
    g.fillStyle = col.rim;
    g.fillRect(15.2, -14.2, 4.0, 1.1); g.fillRect(15.2, 13.1, 4.0, 1.1);
    g.fillRect(-15.5, -14.7, 4.5, 1.1); g.fillRect(-15.5, 13.6, 4.5, 1.1);

    // 4. Thân xe Lamborghini Revuelto góc cạnh ánh kim 3D (tỷ lệ chuẩn 2.35:1)
    const bodyGr = g.createLinearGradient(0, -14.5, 0, 14.5);
    bodyGr.addColorStop(0, col.dark);
    bodyGr.addColorStop(0.22, col.body);
    bodyGr.addColorStop(0.50, col.hi);
    bodyGr.addColorStop(0.78, col.body);
    bodyGr.addColorStop(1, col.dark);
    g.fillStyle = bodyGr;
    g.beginPath();
    g.moveTo(32.0, -5.0);
    g.lineTo(34.0, 0);
    g.lineTo(32.0, 5.0);
    g.lineTo(23.0, 13.2);
    g.lineTo(8.5, 13.5);
    g.lineTo(-4.0, 14.5);
    g.lineTo(-24.5, 14.5);
    g.lineTo(-31.2, 10.2);
    g.lineTo(-31.2, -10.2);
    g.lineTo(-24.5, -14.5);
    g.lineTo(-4.0, -14.5);
    g.lineTo(8.5, -13.5);
    g.lineTo(23.0, -13.2);
    g.closePath();
    g.fill();
    g.strokeStyle = '#090d16'; g.lineWidth = 0.8; g.stroke();

    // 5. Đường gân dập nổi hình chữ V nắp capo & hông xe cơ bắp
    g.strokeStyle = 'rgba(255,255,255,0.52)'; g.lineWidth = 0.65;
    g.beginPath();
    g.moveTo(31.2, -3.2); g.lineTo(16.0, -8.2);
    g.moveTo(31.2, 3.2);  g.lineTo(16.0, 8.2);
    g.moveTo(28.5, 0);    g.lineTo(17.0, 0);
    g.moveTo(-6.5, -12.6); g.lineTo(-25.5, -11.4);
    g.moveTo(-6.5, 12.6);  g.lineTo(-25.5, 11.4);
    g.stroke();

    // Logo bò tót vàng trên chóp mũi xe
    g.fillStyle = '#facc15'; g.fillRect(29.4, -1.0, 2.0, 2.0);

    // 6. Hốc gió hông Carbon chữ Y đặc trưng Revuelto (đối xứng 2 bên)
    [[-1], [1]].forEach(([s]) => {
      g.fillStyle = '#090d16';
      g.beginPath();
      g.moveTo(7.0, s * 13.3); g.lineTo(-11.5, s * 14.3); g.lineTo(-7.5, s * 8.8); g.lineTo(7.5, s * 9.3);
      g.closePath(); g.fill();
      // Cánh chia gió mảnh giữa hốc gió hông
      g.strokeStyle = col.body; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(4.0, s * 12.2); g.lineTo(-8.5, s * 11.6); g.stroke();
    });

    // 7. Gương chiếu hậu khí động học vuốt CHUẨN VỀ PHÍA SAU (-X)
    [[-1], [1]].forEach(([s]) => {
      g.fillStyle = col.body;
      g.beginPath();
      g.moveTo(11.5, s * 11.4);
      g.lineTo(8.5, s * 15.6);
      g.lineTo(6.2, s * 15.0);
      g.lineTo(8.5, s * 11.4);
      g.closePath(); g.fill();
      g.strokeStyle = '#090d16'; g.lineWidth = 0.5; g.stroke();
    });

    // 8. Khoang lái lục giác đen bóng + Kính lái phản sáng chéo mượt
    g.fillStyle = '#090d16';
    g.beginPath();
    g.moveTo(17.0, -6.4); g.lineTo(17.0, 6.4);
    g.lineTo(5.8, 9.5); g.lineTo(-9.0, 8.6);
    g.lineTo(-9.0, -8.6); g.lineTo(5.8, -9.5);
    g.closePath(); g.fill();

    const glassGr = g.createLinearGradient(16.5, -7, 4.5, 7);
    glassGr.addColorStop(0, 'rgba(186,230,253,0.82)');
    glassGr.addColorStop(0.45, 'rgba(56,189,248,0.28)');
    glassGr.addColorStop(1, 'rgba(15,23,42,0.88)');
    g.fillStyle = glassGr;
    g.beginPath();
    g.moveTo(16.0, -5.7); g.lineTo(16.0, 5.7); g.lineTo(5.8, 8.2); g.lineTo(5.8, -8.2);
    g.closePath(); g.fill();

    // Vệt phản quang kính lái
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.moveTo(14.8, -4.4); g.lineTo(12.4, -4.4); g.lineTo(8.4, 6.4); g.lineTo(10.8, 6.4); g.closePath(); g.fill();

    // Mui xe vuốt khí động học + 2 trụ bay (Flying Buttresses) nối liền về khoang V12!
    g.fillStyle = (colId === 'sv_red') ? '#090d16' : col.body;
    g.beginPath();
    g.moveTo(5.2, -6.2); g.lineTo(5.2, 6.2);
    g.lineTo(-8.5, 5.4); g.lineTo(-8.5, -5.4);
    g.closePath(); g.fill();
    // 2 trụ bay (Flying Buttresses) kẹp 2 bên khoang máy V12
    [[-1], [1]].forEach(([s]) => {
      g.fillStyle = (colId === 'sv_red') ? '#111827' : col.dark;
      g.beginPath();
      g.moveTo(-7.5, s * 5.6); g.lineTo(-24.8, s * 7.8); g.lineTo(-24.8, s * 5.8); g.lineTo(-7.5, s * 4.4);
      g.closePath(); g.fill();
    });
    g.fillStyle = 'rgba(255,255,255,0.24)'; g.fillRect(-6.0, -4.2, 9.5, 2.0);

    // 9. Khoang động cơ V12 lộ thiên đặc trưng Revuelto phía sau (2 hàng cổ hút ánh đồng + thanh giằng chữ X)
    g.fillStyle = '#0b0f19';
    g.beginPath();
    g.moveTo(-8.8, -5.5); g.lineTo(-24.8, -5.8); g.lineTo(-24.8, 5.8); g.lineTo(-8.8, 5.5);
    g.closePath(); g.fill();
    g.fillStyle = '#f59e0b';
    for (let vx = -22.5; vx <= -10.5; vx += 2.4) {
      g.fillRect(vx, -4.5, 1.4, 2.8);
      g.fillRect(vx, 1.7, 1.4, 2.8);
    }
    g.strokeStyle = '#cbd5e1'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(-23.5, -4.5); g.lineTo(-9.8, 4.5); g.moveTo(-23.5, 4.5); g.lineTo(-9.8, -4.5); g.stroke();

    // 10. Cánh gió sau Carbon chủ động + Cặp ống xả lục giác ĐỐI XỨNG TUYỆT ĐỐI (tâm y = ±3.0)
    g.fillStyle = '#090d16';
    g.fillRect(-32.2, -12.0, 3.6, 24.0);
    g.fillStyle = 'rgba(255,255,255,0.26)'; g.fillRect(-31.7, -11.0, 0.9, 22.0);
    [-4.6, 1.4].forEach((ey) => {
      g.fillStyle = '#e2e8f0'; g.fillRect(-29.8, ey, 3.8, 3.2);
      g.fillStyle = '#090d16'; g.fillRect(-29.3, ey + 0.6, 2.8, 2.0);
    });

    // 11. Hốc đèn trước đen bóng + ĐÈN LED CHỮ Y CHUẨN REVUELTO (trước trắng-xanh, sau đỏ rực)
    [[-1], [1]].forEach(([s]) => {
      g.fillStyle = '#090d16';
      g.beginPath();
      g.moveTo(31.2, s * 5.0); g.lineTo(23.0, s * 12.2); g.lineTo(19.2, s * 8.6); g.lineTo(27.2, s * 4.2);
      g.closePath(); g.fill();

      // Đèn LED chữ Y ngang mở rộng ôm trọn hốc đèn trước
      g.strokeStyle = '#bae6fd'; g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(20.6, s * 9.0); g.lineTo(25.2, s * 8.0); g.lineTo(30.0, s * 5.6);
      g.moveTo(25.2, s * 8.0); g.lineTo(27.8, s * 11.2);
      g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 0.85; g.stroke();

      // Đèn hậu LED chữ Y đỏ rực phía sau (nằm gọn 2 bên ống xả)
      g.strokeStyle = '#ef4444'; g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(-24.0, s * 8.4); g.lineTo(-27.2, s * 7.6); g.lineTo(-30.2, s * 9.8);
      g.moveTo(-27.2, s * 7.6); g.lineTo(-29.8, s * 5.8);
      g.stroke();
    });

    g.restore();
    return c;
  }

  function buildOfficialSprite(veh) {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 88;
    const g = c.getContext('2d');
    const st = veh.style;

    g.save();
    g.translate(80, 44);
    g.scale(2.05, 2.05);

    g.fillStyle = 'rgba(2,6,23,0.38)';
    g.beginPath(); g.ellipse(0, 2.5, 31, 14.5, 0, 0, Math.PI * 2); g.fill();

    let body = '#f8fafc', hi = '#ffffff', dark = '#cbd5e1', stripe = '#1d4ed8', isVan = false, hasFlag = false, flagCol = '#dc2626';
    if (st === 'police') { body = '#f1f5f9'; hi = '#ffffff'; dark = '#94a3b8'; stripe = '#1d4ed8'; }
    else if (st === 'vip_sedan') { body = '#111827'; hi = '#374151'; dark = '#030712'; stripe = '#1f2937'; hasFlag = true; }
    else if (st === 'military') { body = '#365314'; hi = '#4d7c0f'; dark = '#1a2e05'; stripe = '#1a2e05'; isVan = true; }
    else if (st === 'diplomat') { body = '#0f172a'; hi = '#334155'; dark = '#020617'; stripe = '#1e293b'; hasFlag = true; flagCol = '#2563eb'; }
    else if (st === 'ambulance') { body = '#ffffff'; hi = '#ffffff'; dark = '#cbd5e1'; stripe = '#dc2626'; isVan = true; }
    else if (st === 'co_hantech') { body = '#cbd5e1'; hi = '#f1f5f9'; dark = '#64748b'; stripe = '#0284c7'; isVan = true; }
    else if (st === 'co_post') { body = '#f97316'; hi = '#fb923c'; dark = '#c2410c'; stripe = '#facc15'; isVan = true; }
    else if (st === 'co_bank') { body = '#1e3a5f'; hi = '#2563eb'; dark = '#0f172a'; stripe = '#eab308'; isVan = true; }
    else if (st === 'co_vet') { body = '#f0fdfa'; hi = '#ffffff'; dark = '#99f6e4'; stripe = '#0d9488'; isVan = true; }
    else if (st === 'co_bds') { body = '#f8fafc'; hi = '#ffffff'; dark = '#cbd5e1'; stripe = '#eab308'; }

    // 4 bánh
    g.fillStyle = '#090d16';
    g.fillRect(11, -13.8, 10, 2.8); g.fillRect(11, 11.0, 10, 2.8);
    g.fillRect(-19, -13.8, 10, 2.8); g.fillRect(-19, 11.0, 10, 2.8);

    // Thân xe có gradient ánh kim 3D
    const x1 = isVan ? -28 : -27, w = isVan ? 56 : 54;
    const gr = g.createLinearGradient(0, -12, 0, 12);
    gr.addColorStop(0, dark); gr.addColorStop(0.28, body); gr.addColorStop(0.5, hi); gr.addColorStop(0.75, body); gr.addColorStop(1, dark);
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect ? g.roundRect(x1, -12.2, w, 24.4, 4.5) : g.rect(x1, -12.2, w, 24.4);
    g.fill();
    g.strokeStyle = '#0f172a'; g.lineWidth = 1; g.stroke();

    // Đường sọc đặc trưng ngành/công ty
    g.fillStyle = stripe;
    g.fillRect(x1 + 3, -11.5, w - 6, 2.8);
    g.fillRect(x1 + 3, 8.7, w - 6, 2.8);

    // Gương chiếu hậu 2 bên
    g.fillStyle = body;
    g.fillRect(10, -14.8, 3, 2.6); g.fillRect(10, 12.2, 3, 2.6);

    // Kính lái & kính sau phản sáng
    const gl = g.createLinearGradient(16, -9, 8, 9);
    gl.addColorStop(0, '#bae6fd'); gl.addColorStop(0.5, '#0284c7'); gl.addColorStop(1, '#0f172a');
    g.fillStyle = gl;
    g.fillRect(9.5, -9.2, 7.5, 18.4);
    if (!isVan) { g.fillStyle = '#1e293b'; g.fillRect(-20, -8.5, 5.5, 17); }

    // Mui xe
    g.fillStyle = body;
    g.fillRect(isVan ? -24 : -14.5, -9.0, isVan ? 33 : 23.5, 18.0);
    g.strokeStyle = 'rgba(15,23,42,0.35)'; g.lineWidth = 0.8;
    g.strokeRect(isVan ? -24 : -14.5, -9.0, isVan ? 33 : 23.5, 18.0);

    // Biểu tượng đặc trưng trên nóc
    if (st === 'ambulance') {
      g.fillStyle = '#dc2626'; g.fillRect(-13, -2.2, 11, 4.4); g.fillRect(-9.7, -5.5, 4.4, 11);
    } else if (st === 'military') {
      g.fillStyle = '#facc15'; g.beginPath(); g.arc(-7, 0, 4.5, 0, Math.PI * 2); g.fill();
    } else if (st === 'co_hantech') {
      g.fillStyle = '#0f172a'; g.fillRect(-14, -5.5, 11, 11);
      g.fillStyle = '#facc15'; g.fillRect(-11.5, -3, 6, 6);
    } else if (st === 'co_post') {
      g.fillStyle = '#ffffff'; g.fillRect(-14, -4.5, 13, 9);
      g.strokeStyle = '#dc2626'; g.lineWidth = 1; g.strokeRect(-13.5, -4, 12, 8);
    } else if (st === 'co_bank') {
      g.fillStyle = '#eab308'; g.fillRect(-14, -4, 12, 8);
      g.fillStyle = '#0f172a'; g.font = 'bold 6px Arial'; g.textAlign = 'center'; g.fillText('$', -8, 2.2);
    }

    if (hasFlag) {
      g.fillStyle = flagCol; g.fillRect(20, -11.5, 6.5, 4.2);
      if (st === 'vip_sedan') { g.fillStyle = '#facc15'; g.fillRect(22.2, -10.3, 2, 2); }
    }

    // Đèn pha LED sáng & Đèn hậu đỏ
    g.fillStyle = '#fef9c3'; g.fillRect(x1 + w - 2.5, -9.8, 2.5, 4.5); g.fillRect(x1 + w - 2.5, 5.3, 2.5, 4.5);
    g.fillStyle = '#ef4444'; g.fillRect(x1, -9.8, 2.2, 4.5); g.fillRect(x1, 5.3, 2.2, 4.5);

    g.restore();
    return c;
  }

  function getVehicleSprite(veh) {
    const key = (veh.style === 'revuelto') ? ('rev_' + state.revColor) : veh.id;
    if (!spriteCache[key]) {
      spriteCache[key] = (veh.style === 'revuelto') ? buildRevueltoSprite(state.revColor) : buildOfficialSprite(veh);
    }
    return spriteCache[key];
  }

  function drawPlateBadge(g, x, y, plate, plateType) {
    const w = 56, h = 13;
    g.save();
    g.translate(rnd(x), rnd(y));
    g.scale(0.75, 0.75); // thu nhỏ biển còn khoảng 42 x 10 px
    const bx = -w / 2, by = 0;
    const bg = plateType === 'blue' ? '#1d4ed8' : (plateType === 'red' ? '#dc2626' : '#f8fafc');
    const fg = (plateType === 'blue' || plateType === 'red') ? '#ffffff' : '#0f172a';
    g.fillStyle = bg; g.fillRect(bx, by, w, h);
    g.strokeStyle = '#0f172a'; g.lineWidth = 1; g.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);
    g.font = "bold 7.5px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center';
    if (plateType === 'ng') {
      g.fillStyle = '#0f172a'; g.fillText('80-', bx + 11, by + 9.5);
      g.fillStyle = '#dc2626'; g.fillText('NG', bx + 26, by + 9.5);
      g.fillStyle = '#0f172a'; g.fillText('-001', bx + 43, by + 9.5);
    } else {
      g.fillStyle = fg; g.fillText(plate, bx + w / 2, by + 9.5);
    }
    g.restore();
  }

  /* --- 3. GIAO DIỆN GARA SIÊU XE & XE CÔNG VỤ / CÔNG TY ([V]) --- */
  let garTab = 'super';
  function openGarageModal(tab) {
    garTab = tab || garTab || 'super';
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1; window.HAN_CIVIC.kind = 'han_garage';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const list = VEHICLES.filter((v) => v.cat === garTab);

    let html = '<h3><span>🏎️ GARA SIÊU XE REVUELTO HD & XE NGÀNH NGHỀ</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="card" style="padding:7px 10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px">' +
      '<span>Ví Xu: <b>' + fmtXu(xu) + '</b> · Trạng thái: <b>' + (driving ? '🟢 Đang lái ([G] xuống xe)' : '⚪ Đi bộ') + '</b></span>' +
      '<div style="display:flex;gap:5px">' +
      (driving ? '<button id="garExit" class="on">🚶 Xuống xe [G]</button>' : '') +
      '<button id="garMute">' + (state.muted ? '🔇 Đang tắt bô' : '🔊 Tiếng bô V12') + '</button></div></div>' +
      '<div class="tabs">' +
      '<button id="gtSuper" class="' + (garTab === 'super' ? 'on' : '') + '">🔥 Siêu xe Revuelto</button>' +
      '<button id="gtGov" class="' + (garTab === 'gov' ? 'on' : '') + '">🚨 Xe Nhà nước & Bệnh viện</button>' +
      '<button id="gtComp" class="' + (garTab === 'company' ? 'on' : '') + '">🏢 Xe Đặc trưng Công ty</button>' +
      '</div>';

    if (garTab === 'super') {
      const prevUrl = getVehicleSprite(VEHICLES[0]).toDataURL();
      html += '<div class="card" style="margin-top:6px;padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
        '<div><b>🎨 Chọn màu sơn Lamborghini Revuelto HD:</b>' +
        '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px">' +
        REVUELTO_COLORS.map((c) => '<button class="garCol" data-c="' + c.id + '" style="border:2px solid ' + (state.revColor === c.id ? '#facc15' : '#475569') + ';background:' + c.body + ';color:' + (c.id === 'white' || c.id === 'yellow' ? '#0f172a' : '#fff') + ';padding:4px 8px;border-radius:6px;font-weight:700">' + esc(c.name) + '</button>').join('') +
        '</div></div>' +
        '<img src="' + prevUrl + '" alt="Lamborghini Revuelto" style="width:120px;height:66px;object-fit:contain;background:rgba(2,6,23,0.45);border-radius:8px;border:1px solid #334155"></div>';
    }

    list.forEach((v) => {
      const owned = state.owned.includes(v.id);
      const isCur = (driving && state.activeId === v.id);
      const plateBg = v.plateType === 'blue' ? '#1d4ed8' : (v.plateType === 'red' ? '#dc2626' : '#f8fafc');
      const plateFg = (v.plateType === 'blue' || v.plateType === 'red') ? '#fff' : '#0f172a';
      html += '<div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<div><b>' + esc(v.name) + '</b> <span style="background:' + plateBg + ';color:' + plateFg + ';padding:1px 6px;border-radius:4px;font-size:10.5px;font-weight:800;border:1px solid #0f172a">' + esc(v.plate) + '</span>' +
        '<div style="font-size:11px;color:#7dd3fc">' + esc(v.role) + ' · Tốc độ ×' + v.speedMult + '</div>' +
        '<div style="font-size:11px;opacity:.85">' + esc(v.desc) + '</div></div>' +
        (isCur ? '<span class="badge ok">Đang lái</span>'
          : owned ? '<button class="on garDrive" data-id="' + v.id + '">🔑 Lấy xe chạy ngay</button>'
          : '<button class="on garBuy" data-id="' + v.id + '">Mua ' + fmtXu(v.price) + '</button>') +
        '</div>';
    });

    html += '<div style="margin-top:7px;font-size:11px;opacity:.85">💡 Phím nhanh khi lái: <b>[R]</b> Nẹt bô V12 phụt lửa · <b>[H]</b> Còi / Còi ưu tiên 113–115 · <b>[Shift]</b> Tăng tốc · <b>[G]</b> Lên/Xuống xe.</div>';

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#gtSuper').onclick = () => openGarageModal('super');
    boxEl.querySelector('#gtGov').onclick = () => openGarageModal('gov');
    boxEl.querySelector('#gtComp').onclick = () => openGarageModal('company');
    boxEl.querySelector('#garMute').onclick = () => { state.muted = !state.muted; saveState(); openGarageModal(garTab); };
    const exBtn = boxEl.querySelector('#garExit');
    if (exBtn) exBtn.onclick = () => { driving = false; sirenOn = false; window.HAN_CIVIC.close(); toast('🚶 Bạn đã đỗ xe gọn gàng và bước xuống.'); };

    boxEl.querySelectorAll('.garCol').forEach((b) => {
      b.onclick = () => { state.revColor = b.dataset.c; saveState(); openGarageModal('super'); };
    });
    boxEl.querySelectorAll('.garBuy').forEach((b) => {
      b.onclick = () => {
        const v = VEHICLES.find((x) => x.id === b.dataset.id);
        if (!v) return;
        if (v.price > 0 && window.HAN_WALLET && !window.HAN_WALLET.spend(v.price, 'Mua ' + v.name)) return;
        if (!state.owned.includes(v.id)) state.owned.push(v.id);
        const onCity = (typeof ENGINE !== 'undefined' && ENGINE.m && ENGINE.m.id === 'city');
        state.activeId = v.id; if (onCity) startDrive(); else driving = false; saveState();
        if (onCity && v.loudV12) { exhaustFlameTimer = 1.0; playV12Rev(true); }
        window.HAN_CIVIC.close();
        toast(onCity
          ? ('🔥 Đã rước ' + v.name + ' (' + v.plate + ')! Bấm [R] nẹt bô V12 phụt lửa ngay!')
          : ('🔥 Đã mua ' + v.name + ' (' + v.plate + ')! Bước ra đường phố rồi bấm [G] để lái ngay!'));
      };
    });
    boxEl.querySelectorAll('.garDrive').forEach((b) => {
      b.onclick = () => {
        const v = VEHICLES.find((x) => x.id === b.dataset.id);
        if (!v) return;
        const onCity = (typeof ENGINE !== 'undefined' && ENGINE.m && ENGINE.m.id === 'city');
        state.activeId = v.id; saveState();
        window.HAN_CIVIC.close();
        if (!onCity) {
          driving = false; sirenOn = false;
          toast('🚗 Đã chọn ' + v.name + ' [' + v.plate + ']! Hãy bước ra ngoài đường phố rồi bấm [G] để lấy xe chạy.');
          return;
        }
        startDrive();
        if (v.loudV12) { exhaustFlameTimer = 0.85; playV12Rev(true); } else playHornOrSiren(v);
        toast('🔑 Đang cầm lái ' + v.name + ' [' + v.plate + ']! Bấm [G] để xuống xe.');
      };
    });
  }

  /* --- 4. PHÍM TẮT [V] · [G] · [R] · [H] --- */
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.activeElement && (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable)) return;
    if (typeof WMAP !== 'undefined' && WMAP.on?.()) return;
    const k = e.key.toLowerCase(), drv = window.HAN_DRIVE;
    // [G] khi gara Mod 30 đang mở: đóng nó, không cho file 05 mở gara chồng lên
    if (k === 'g' && window.HAN_CIVIC?.open && window.HAN_CIVIC.kind === 'han_garage') {
      e.stopImmediatePropagation();
      if (!e.repeat) window.HAN_CIVIC.close();
      return;
    }
    if (window.HAN_CIVIC && window.HAN_CIVIC.open) return;
    if (window.HAN_COMPUTER && window.HAN_COMPUTER.isOpen && window.HAN_COMPUTER.isOpen()) return;
    // Đang lái xe của file 05 (không phải xe Mod 30): nhường V, R, H, G
    if (drv?.inCar && !driving && ['v', 'r', 'h', 'g'].includes(k)) return;
    if (k === 'v') { e.preventDefault(); if (drv?.gOpen) drv.closeGar(); if (window.HAN_PHONE && window.HAN_PHONE.close) window.HAN_PHONE.close(); openGarageModal(); return; }
    if (k === 'g') {
      if (e.repeat || drv?.gOpen) return; // gara file 05 đang mở: để file 05 đóng nó
      if (!state.activeId) { if (!drv) openGarageModal(); return; }
      if (!driving && (typeof ENGINE === 'undefined' || !ENGINE.m || ENGINE.m.id !== 'city')) {
        if (!drv) toast('🚗 Hãy bước ra ngoài đường phố (City) rồi bấm [G] để lấy xe chạy nhé!');
        return;
      }
      e.stopImmediatePropagation(); // Mod 30 đã dùng [G], không mở thêm gara file 05
      if (driving) { driving = false; sirenOn = false; }
      else startDrive();
      const v = VEHICLES.find((x) => x.id === state.activeId);
      if (driving && v && v.loudV12) { exhaustFlameTimer = 0.8; playV12Rev(true); }
      toast(driving ? ('🔑 Đã lên xe ' + (v ? v.name : '')) : '🚶 Đã xuống xe.');
      return;
    }
    if (!driving) return;
    const v = VEHICLES.find((x) => x.id === state.activeId);
    if (!v) return;
    if (k === 'r') {
      e.preventDefault();
      exhaustFlameTimer = v.loudV12 ? 1.0 : 0.35;
      playV12Rev(v.loudV12);
      if (v.loudV12) toast('🔥 VROOM!! Bô V12 Lamborghini Revuelto nổ rền phụt lửa!');
    } else if (k === 'h') {
      e.preventDefault();
      if (v.siren) {
        sirenOn = !sirenOn;
        playHornOrSiren(v);
        toast(sirenOn ? '🚨 Đã bật còi & đèn ưu tiên!' : '🔕 Đã tắt còi ưu tiên.');
      } else playHornOrSiren(v);
    }
  }, true); // capture: chạy trước listener của file 05

  /* --- 5. HOOK ENGINE: CHẠY MƯỢT + VẼ SPRITE HD 2x + LỬA BÔ + ĐÈN CHỚP + CHÙM ĐÈN PHA --- */
  if (typeof ENGINE !== 'undefined') {
    const _ld = ENGINE.load;
    ENGINE.load = function (id, ...a) {
      if (id !== 'city') { driving = false; sirenOn = false; }
      return _ld.call(this, id, ...a);
    };

    const _upd = ENGINE.update;
    ENGINE.update = function (dt) {
      const m0 = this.m;
      // Nếu HAN_DRIVE vừa cho người chơi lên xe khác thì Mod 30 tự nhường
      if (driving && window.HAN_DRIVE && window.HAN_DRIVE.inCar) { driving = false; sirenOn = false; }
      const r = _upd.call(this, dt);
      if (exhaustFlameTimer > 0) exhaustFlameTimer = Math.max(0, exhaustFlameTimer - dt);
      if (!driving || !this.m || this.m.id !== 'city' || !this.p) { prevX = null; prevY = null; return r; }

      const v = VEHICLES.find((x) => x.id === state.activeId);
      // prevX/prevY là vị trí hợp lệ ở khung trước; bỏ qua khi vừa đổi map hoặc dịch chuyển xa
      if (v && prevX !== null && this.m === m0 && Math.hypot(this.p.x - prevX, this.p.y - prevY) < 40) {
        const dx = this.p.x - prevX, dy = this.p.y - prevY;
        if (Math.hypot(dx, dy) > 0.35) {
          const ang = Math.atan2(dy, dx);
          const boost = (this.keys && this.keys.Shift) ? 1.25 : 1.0;
          const mult = 1 + Math.max(0, v.speedMult * boost - 1) * 0.72;
          let x = prevX, y = prevY;
          // Xét từng trục để xe trượt dọc bờ sông thay vì dính cứng
          for (const k of [mult, 1]) { // thử tốc độ xe trước, không được thì tốc độ thường
            const okX = canDrive(this, x, y, prevX + dx * k, y, ang);
            if (okX) x = prevX + dx * k;
            const okY = canDrive(this, x, y, x, prevY + dy * k, ang);
            if (okY) y = prevY + dy * k;
            if (x !== prevX || y !== prevY) break;
          }
          if (x !== prevX || y !== prevY) carAng = ang;
          this.p.x = x; this.p.y = y;
          if (v.loudV12 && this.keys && this.keys.Shift && exhaustFlameTimer <= 0.05) {
            exhaustFlameTimer = 0.28;
            if (Math.random() < 0.25) playV12Rev(false);
          }
        }
        if (sirenOn && v.siren && (sirenTick += dt) >= 0.9) {
          sirenTick = 0; playHornOrSiren(v);
        }
      }
      prevX = this.p.x; prevY = this.p.y;
      return r;
    };

    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      if (!driving || !m || m.id !== 'city' || !ENGINE.p) return;
      const v = VEHICLES.find((x) => x.id === state.activeId);
      if (!v) return;
      const px = rnd(ENGINE.p.x), py = rnd(ENGINE.p.y);
      const spr = getVehicleSprite(v);

      L.push({
        y: py + 6,
        ex() {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(carAng);

          // 1. Chùm đèn pha LED sắc nét phía trước xe
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const gr = ctx.createLinearGradient(28, 0, 110, 0);
          gr.addColorStop(0, 'rgba(224,242,254,0.28)');
          gr.addColorStop(1, 'rgba(224,242,254,0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.moveTo(28, -9); ctx.lineTo(110, -28); ctx.lineTo(110, 28); ctx.lineTo(28, 9);
          ctx.closePath(); ctx.fill();
          ctx.restore();

          // 2. Lửa bô đôi xanh–cam phụt mạnh phía sau Lamborghini Revuelto khi nẹt [R] / tăng tốc
          if (v.style === 'revuelto' && exhaustFlameTimer > 0) {
            const fl = 14 + Math.sin(t * 54) * 6;
            [-3.0, 3.0].forEach((ey) => {
              ctx.fillStyle = '#f97316';
              ctx.beginPath(); ctx.moveTo(-31, ey - 2.6); ctx.lineTo(-31 - fl, ey); ctx.lineTo(-31, ey + 2.6); ctx.closePath(); ctx.fill();
              ctx.fillStyle = '#38bdf8';
              ctx.beginPath(); ctx.moveTo(-31, ey - 1.4); ctx.lineTo(-31 - fl * 0.6, ey); ctx.lineTo(-31, ey + 1.4); ctx.closePath(); ctx.fill();
            });
          }

          // 3. Vẽ Sprite HD 2x siêu nét (1 lệnh drawImage -> 60 FPS)
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(spr, -38, -21, 76, 42);

          // 4. Đèn chớp ưu tiên động trên nóc Công an / Cấp cứu 115
          if (v.style === 'police' || v.style === 'ambulance') {
            const fl = ((t * 10 | 0) % 2) === 0;
            ctx.fillStyle = fl ? '#ef4444' : '#3b82f6'; ctx.fillRect(-2, -6, 4, 6);
            ctx.fillStyle = fl ? '#3b82f6' : '#ef4444'; ctx.fillRect(-2, 0, 4, 6);
          }
          ctx.restore();

          // 5. Biển số xe chuẩn Việt Nam dưới gầm
          // Đặt ngay dưới mép xe theo hướng đang quay (xe dọc thì biển xuống thấp hơn)
          const halfH = Math.abs(Math.sin(carAng)) * 35 + Math.abs(Math.cos(carAng)) * 16;
          drawPlateBadge(ctx, px, py + halfH + 1, v.plate, v.plateType);
        }
      });
    });
  }

  window.HAN_GARAGE = { open: openGarageModal, vehicles: VEHICLES, state: () => state, rev: () => playV12Rev(true), isDriving: () => driving };
})();
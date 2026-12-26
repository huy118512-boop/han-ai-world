'use strict';
/* ===== MODULE 21: VĂN HÓA VIỆT NAM · LỄ HỘI · PHÁO HOA 5 PHẦN · NGHỊ ĐỊNH 137 · TẾT & LÌ XÌ (ĐỢT 6) ===== */
(() => {
  if (window.HAN_FESTIVAL) return;

  const TS = (typeof T === 'number') ? T : 32;
  const BADGE_KEY = 'han_badges_v1';
  const FW_DAY_KEY = 'han_fw_daily_v1';
  const rnd = Math.round;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtXu = (n) => (Math.trunc(+n || 0)).toLocaleString('vi-VN') + ' Xu';
  const toast = (m) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); };
  const snd = (f, d, ty, v) => { if (typeof ITM !== 'undefined' && ITM.snd) ITM.snd(f, d, ty, v); };

  function getSbCfg() {
    const ext = window.HanExt || {};
    const u = ext.user || {};
    const url = ext.supabaseUrl || window.SUPABASE_URL || '';
    const key = ext.supabaseAnonKey || window.SUPABASE_ANON_KEY || '';
    const uid = u.userId || u.id || window.HAN_USER_ID || '';
    const name = u.name || u.displayName || 'Công dân';
    return { url: String(url).replace(/\/$/, ''), key, uid: String(uid || 'guest_local'), name: String(name), online: Boolean(url && key && uid && !String(uid).startsWith('guest_')) };
  }

  async function callRpc(fn, body) {
    const c = getSbCfg();
    if (!c.online) return { _offline: true };
    try {
      const res = await fetch(c.url + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': c.key, 'Authorization': 'Bearer ' + c.key },
        body: JSON.stringify(body || {})
      });
      return await res.json().catch(() => ({ ok: false }));
    } catch (e) { return { ok: false }; }
  }

  /* --- 1. LỊCH LỄ HỘI VIỆT NAM (QUY ĐỔI ÂM-DƯƠNG 2026–2028) & ĐỒNG BỘ GIỜ MÁY CHỦ --- */
  const FESTIVALS = [
    { id: 'new_year', name: 'Tết Dương lịch', dates: ['2026-12-31', '2027-01-01', '2028-01-01'], fireworks: true },
    { id: 'tet', name: 'Tết Nguyên đán', dates: ['2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2028-01-26'], fireworks: true },
    { id: 'ram_thang_gieng', name: 'Rằm tháng Giêng (Đèn lồng)', dates: ['2027-02-20', '2028-02-10'], fireworks: false },
    { id: 'hung_kings', name: 'Giỗ Tổ Hùng Vương (10/3 ÂL)', dates: ['2027-04-16', '2028-04-04'], fireworks: true },
    { id: 'reunification', name: '30/4 & 1/5', dates: ['2027-04-30', '2027-05-01'], fireworks: true },
    { id: 'doan_ngo', name: 'Tết Đoan Ngọ (5/5 ÂL)', dates: ['2027-06-09'], fireworks: false },
    { id: 'mid_autumn', name: 'Tết Trung thu (15/8 ÂL)', dates: ['2027-09-15'], fireworks: false },
    { id: 'national_day', name: 'Quốc khánh 2/9', dates: ['2027-09-02'], fireworks: true },
    { id: 'teachers_women', name: 'Tri ân 20/10 & 20/11', dates: ['2027-10-20', '2027-11-20'], fireworks: false },
    { id: 'xmas', name: 'Giáng sinh', dates: ['2026-12-24', '2026-12-25', '2027-12-24'], fireworks: false }
  ];

  const VIEW_SPOTS = [
    { id: 'plaza', name: 'Quảng trường Trung tâm', tx: 35, ty: 44, price: 0, cap: 40 },
    { id: 'led_bridge', name: 'Cầu Đèn LED (Đẹp nhất)', tx: 60, ty: 52, price: 0, cap: 20 },
    { id: 'marina', name: 'Bến Du thuyền', tx: 52, ty: 64, price: 50, cap: 15 },
    { id: 'beach', name: 'Bãi biển phía Đông', tx: 104, ty: 48, price: 0, cap: 50 },
    { id: 'firefly', name: 'Đảo Công viên Đom đóm', tx: 62, ty: 68, price: 0, cap: 25 },
    { id: 'vip_hotel', name: 'Penthouse / VIP Khách sạn', tx: 38, ty: 40, price: 200, cap: 10 }
  ];

  let serverOffsetMs = 0;
  async function syncServerTime() {
    const r = await callRpc('rpc_get_server_time', {});
    if (r && r.epoch_ms) serverOffsetMs = r.epoch_ms - Date.now();
  }
  syncServerTime();

  /* --- 2. HỆ THỐNG HẠT PHÁO HOA 5 PHẦN (60 FPS, GIỚI HẠN HẠT, CÓ TẮT ÂM) --- */
  const MAX_PARTICLES = (typeof innerWidth === 'number' && innerWidth < 720) ? 110 : 220;
  const particles = [];
  let showState = { active: false, countdown: 0, elapsed: 0, duration: 45, title: '', muted: false, nextBurst: 0 };

  function spawnFireworkBurst(x, y, phase) {
    const palettes = [
      ['#fde047', '#fb923c', '#ffffff'],          // 1. Khai màn
      ['#f472b6', '#fde047', '#fbcfe8'],          // 2. Hoa đào / hoa mai / sen
      ['#f59e0b', '#ef4444', '#fef08a'],          // 3. Rồng bay
      ['#ef4444', '#fde047'],                     // 4. Sao vàng & cờ đỏ
      ['#38bdf8', '#f472b6', '#fde047', '#4ade80']// 5. Cao trào
    ];
    const cols = palettes[Math.min(4, Math.max(0, phase))];
    const count = Math.min(28, Math.max(10, MAX_PARTICLES - particles.length));
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const spd = 45 + Math.random() * 75;
      particles.push({
        x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 20,
        life: 0.9 + Math.random() * 0.6, maxLife: 1.5,
        col: cols[i % cols.length]
      });
    }
    if (!showState.muted) snd(180 + Math.random() * 140, 0.14, 'triangle', 0.06);
  }

  function startFireworksShow(title, durationSec) {
    showState.active = true;
    showState.countdown = 10;
    showState.elapsed = 0;
    showState.duration = durationSec || 45;
    showState.title = title || 'Màn Pháo hoa Thành phố Hân Academy';
    showState.nextBurst = 0;
    toast('🎆 Chuẩn bị đếm ngược 10 giây bắn pháo hoa: ' + showState.title + '!');
    awardBadge('firework_viewer', '🎆 Đón Pháo hoa Lễ hội');
  }

  /* --- 3. PHÁO HOA KHÔNG TIẾNG NỔ (NGHỊ ĐỊNH 137) + AN TOÀN KHU VỰC --- */
  const SAFE_ZONES = [
    { name: 'Quảng trường', tx: 35, ty: 44, r: 12 },
    { name: 'Bãi biển phía Đông', tx: 104, ty: 48, r: 16 },
    { name: 'Sân Trường', tx: 23, ty: 28, r: 10 }
  ];

  function getTodayKey() { return new Date(Date.now() + serverOffsetMs).toISOString().slice(0, 10); }
  function getFwUsedToday() {
    try {
      const d = JSON.parse(localStorage.getItem(FW_DAY_KEY) || '{}');
      return d.day === getTodayKey() ? (d.count || 0) : 0;
    } catch (e) { return 0; }
  }
  function incFwUsedToday() {
    try { localStorage.setItem(FW_DAY_KEY, JSON.stringify({ day: getTodayKey(), count: getFwUsedToday() + 1 })); } catch (e) {}
  }

  function isInSafeFireworkZone() {
    if (typeof ENGINE === 'undefined' || !ENGINE.m || ENGINE.m.id !== 'city' || !ENGINE.p) return false;
    const ptx = ENGINE.p.x / TS, pty = ENGINE.p.y / TS;
    // Chặn gần Trạm xăng (32.5, 73.2) hoặc Cầu Đèn LED (60, 52)
    if (Math.hypot(ptx - 32.5, pty - 73.2) < 9) return false;
    if (Math.hypot(ptx - 60, pty - 52) < 7) return false;
    return SAFE_ZONES.some((z) => Math.hypot(ptx - z.tx, pty - z.ty) <= z.r);
  }

  function usePersonalFirework(name, price) {
    if (window.HAN_CIVIC && window.HAN_CIVIC.getDocs && !window.HAN_CIVIC.getDocs().citizenId) {
      return toast('Cần Thẻ Công dân (Hành chính) mới được mua & sử dụng pháo hoa không tiếng nổ!');
    }
    if (getFwUsedToday() >= 5) return toast('Giới hạn tối đa 5 cây pháo hoa không tiếng nổ mỗi người/ngày!');
    if (!isInSafeFireworkZone()) {
      return toast('⚠️ An toàn pháo hoa: Chỉ được đốt ở Quảng trường, Bãi biển phía Đông hoặc Sân Trường (cấm trong nhà, trên cầu, gần Trạm xăng)!');
    }
    if (window.HAN_WALLET && !window.HAN_WALLET.spend(price, 'Mua ' + name + ' (không tiếng nổ)')) return;
    incFwUsedToday();
    const px = ENGINE.p.x, py = ENGINE.p.y - 24;
    for (let k = 0; k < 4; k++) setTimeout(() => spawnFireworkBurst(px + (Math.random() - 0.5) * 40, py - 30, 1), k * 900);
    toast('✨ Đang đốt ' + name + ' (cháy sáng an toàn 20s, không tiếng nổ)!');
  }

  /* --- 4. HUY HIỆU, LÌ XÌ (MAX 50 XU/NGÀY), BÁNH CHƯNG / LỒNG ĐÈN, ÔNG ĐỒ, CHECK-IN PNG --- */
  const badges = (() => { try { return JSON.parse(localStorage.getItem(BADGE_KEY) || '[]'); } catch (e) { return []; } })();
  async function awardBadge(id, name) {
    if (badges.some((b) => b.id === id)) return;
    badges.push({ id, name, at: new Date().toISOString() });
    try { localStorage.setItem(BADGE_KEY, JSON.stringify(badges)); } catch (e) {}
    const c = getSbCfg();
    await callRpc('rpc_award_badge', { p_user_id: c.uid, p_badge_id: id, p_badge_name: name });
  }

  function exportCheckinPng() {
    const cv = document.getElementById('cv');
    if (!cv) return toast('Không tìm thấy khung hình bản đồ!');
    const out = document.createElement('canvas');
    out.width = cv.width; out.height = cv.height;
    const g = out.getContext('2d');
    g.drawImage(cv, 0, 0);
    // Khung viền lễ hội sạch sẽ
    g.strokeStyle = '#d9a93a'; g.lineWidth = 10;
    g.strokeRect(5, 5, out.width - 10, out.height - 10);
    g.fillStyle = 'rgba(20,16,32,0.78)';
    g.fillRect(16, out.height - 54, Math.min(420, out.width - 32), 38);
    g.fillStyle = '#fde047'; g.font = "bold 16px 'Segoe UI',Arial,sans-serif";
    g.fillText('Hân Academy · Check-in Lễ hội · ' + getSbCfg().name + ' (' + getTodayKey() + ')', 28, out.height - 30);
    const a = document.createElement('a');
    a.download = 'han_academy_checkin_' + getTodayKey() + '.png';
    a.href = out.toDataURL('image/png');
    a.click();
    awardBadge('checkin_bridge', '📸 Check-in Cầu Đèn LED');
    toast('📸 Đã lưu ảnh Check-in Lễ hội (.png) về máy!');
  }

  /* --- 5. GIAO DIỆN TRUNG TÂM LỄ HỘI, PHÁO HOA, TẾT & LÌ XÌ --- */
  let festTab = 'fireworks';
  function openFestivalModal(tab) {
    festTab = tab || 'fireworks';
    const boxEl = document.getElementById('civic');
    if (!boxEl || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'festival';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    let html = '<h3><span>🎆 VĂN HÓA VIỆT NAM · LỄ HỘI & PHÁO HOA</span><button id="cvX">✕ Đóng</button></h3>' +
      '<div class="tabs">' +
      '<button id="fsTabFw" class="' + (festTab === 'fireworks' ? 'on' : '') + '">🎆 Pháo hoa & Điểm xem</button>' +
      '<button id="fsTabTet" class="' + (festTab === 'tet' ? 'on' : '') + '">🧧 Tết · Lì xì · Trung thu</button>' +
      '<button id="fsTabBd" class="' + (festTab === 'badges' ? 'on' : '') + '">🏅 Huy hiệu & Check-in</button>' +
      '</div>';

    if (festTab === 'fireworks') {
      html += '<div class="card" style="padding:10px">' +
        '<b>🎆 Màn Pháo hoa 5 phần (Đếm ngược 10s · Đồng bộ UTC+7)</b>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
        '<button id="fsDemoFw" class="on">▶ Bắn Demo Pháo hoa ngay</button>' +
        '<button id="fsMuteFw">' + (showState.muted ? '🔇 Đang tắt âm' : '🔊 Đang bật âm') + '</button>' +
        '<button id="fsBadFw">🚨 Thử biến cố Pháo nổ trái phép</button></div></div>' +
        '<div class="card" style="margin-top:6px;padding:10px"><b>✨ Pháo hoa không tiếng nổ (Nghị định 137 · Đã dùng ' + getFwUsedToday() + '/5 hôm nay)</b>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
        '<button class="fsBuyFw" data-n="Pháo hoa phun viên" data-p="10">Phun viên (10 Xu)</button>' +
        '<button class="fsBuyFw" data-n="Ống phun hoa" data-p="20">Ống phun hoa (20 Xu)</button>' +
        '<button class="fsBuyFw" data-n="Cây nhấp nháy hoa sen" data-p="30">Hoa sen (30 Xu)</button></div></div>' +
        '<div class="card" style="margin-top:6px;padding:10px"><b>📍 6 Điểm xem Pháo hoa</b>' +
        VIEW_SPOTS.map((s) => '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:12px">' +
          '<span>' + esc(s.name) + ' (Sức chứa: ' + s.cap + ')</span>' +
          '<button class="fsSpot" data-id="' + s.id + '">' + (s.price > 0 ? ('Vé ' + s.price + ' Xu') : 'Tới miễn phí') + '</button></div>').join('') +
        '</div>';
    } else if (festTab === 'tet') {
      html += '<div class="card" style="padding:10px"><b>🧧 Gửi Phong bao Lì xì đỏ (Tối đa 50 Xu/người/ngày · Miễn thuế)</b>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
        '<input id="lxTo" placeholder="ID/tên bạn bè" style="padding:5px;flex:1;min-width:120px">' +
        '<input id="lxAmt" type="number" min="1" max="50" value="20" style="width:70px;padding:5px">' +
        '<button id="lxSend" class="on">🧧 Gửi Lì xì</button></div></div>' +
        '<div class="card" style="margin-top:6px;padding:10px"><b>🌸 Chợ Hoa Tết (Giá mùa lễ +25%) & Hoạt động Văn hóa</b>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
        '<button id="fsBanhChung" class="on">🍲 Nấu Bánh chưng / Lồng đèn (+35 Xu)</button>' +
        '<button id="fsOngDo">🖌️ Xin chữ Ông đồ (20 Xu)</button>' +
        '<button id="fsHoaTet">🌼 Mua Đào/Mai/Quất (35 Xu)</button></div></div>';
    } else {
      html += '<div class="card" style="padding:10px"><b>📸 Chụp ảnh Check-in Mùa lễ</b>' +
        '<div style="margin-top:6px"><button id="fsCheckin" class="on">📷 Chụp & Tải ảnh Check-in (.png)</button></div></div>' +
        '<div class="card" style="margin-top:6px;padding:10px"><b>🏅 Bộ sưu tập Huy hiệu (' + badges.length + ')</b>' +
        (badges.length ? badges.map((b) => '<div style="margin-top:4px">' + esc(b.name) + '</div>').join('') : '<div style="opacity:.8;margin-top:4px">Tham gia xem pháo hoa, gửi lì xì hoặc chụp check-in để nhận huy hiệu!</div>') +
        '</div>';
    }

    boxEl.innerHTML = html;
    boxEl.style.display = 'block';
    boxEl.querySelector('#cvX').onclick = () => window.HAN_CIVIC.close();
    boxEl.querySelector('#fsTabFw').onclick = () => openFestivalModal('fireworks');
    boxEl.querySelector('#fsTabTet').onclick = () => openFestivalModal('tet');
    boxEl.querySelector('#fsTabBd').onclick = () => openFestivalModal('badges');

    const demoFw = boxEl.querySelector('#fsDemoFw');
    if (demoFw) demoFw.onclick = () => { window.HAN_CIVIC.close(); startFireworksShow('Happy New Year 2027 · Countdown Pháo hoa Quốc tế', 45); };
    const muteFw = boxEl.querySelector('#fsMuteFw');
    if (muteFw) muteFw.onclick = () => { showState.muted = !showState.muted; openFestivalModal('fireworks'); };
    const badFw = boxEl.querySelector('#fsBadFw');
    if (badFw) badFw.onclick = () => {
      window.HAN_CIVIC.close();
      if (window.HAN_EVENTS && window.HAN_EVENTS.spawn) window.HAN_EVENTS.spawn('theft');
      toast('🚨 Phát hiện NPC đốt pháo nổ trái phép! Công an xử lý phạt 150–300 Xu theo Nghị định 137!');
    };
    boxEl.querySelectorAll('.fsBuyFw').forEach((b) => {
      b.onclick = () => usePersonalFirework(b.dataset.n, Number(b.dataset.p));
    });
    boxEl.querySelectorAll('.fsSpot').forEach((b) => {
      b.onclick = () => {
        const s = VIEW_SPOTS.find((x) => x.id === b.dataset.id);
        if (!s) return;
        if (s.price > 0 && window.HAN_WALLET && !window.HAN_WALLET.spend(s.price, 'Vé xem pháo hoa: ' + s.name)) return;
        window.HAN_CIVIC.close();
        if (typeof ENGINE !== 'undefined' && ENGINE.load) ENGINE.load('city', s.tx, s.ty);
        toast('📍 Đã tới điểm xem pháo hoa: ' + s.name + '!');
      };
    });

    const lxBtn = boxEl.querySelector('#lxSend');
    if (lxBtn) lxBtn.onclick = async () => {
      const to = (boxEl.querySelector('#lxTo').value || '').trim();
      const amt = Math.max(1, Math.min(50, Math.floor(+(boxEl.querySelector('#lxAmt').value) || 0)));
      if (!to) return toast('Nhập ID/tên người nhận Lì xì!');
      const c = getSbCfg();
      const res = await callRpc('rpc_send_lucky_money', { p_from_id: c.uid, p_from_name: c.name, p_to_id: to, p_amount: amt, p_wish: 'Chúc mừng năm mới vạn sự như ý!' });
      if (res._offline) {
        if (window.HAN_WALLET && !window.HAN_WALLET.spend(amt, 'Gửi Lì xì Tết (miễn thuế)')) return;
        toast('🧧 Đã gửi phong bao Lì xì ' + fmtXu(amt) + ' cho ' + to + '!');
      } else if (res.ok) {
        if (window.HAN_ECON && window.HAN_ECON.syncWallet) window.HAN_ECON.syncWallet();
        toast('🧧 Đã gửi Lì xì ' + fmtXu(amt) + ' tới hòm thư của ' + to + '!');
      } else {
        return toast('⚠️ ' + (res.error === 'daily_lixi_limit_50' ? 'Đã chạm giới hạn 50 Xu Lì xì cho bạn này hôm nay!' : res.error));
      }
      awardBadge('loc_xuan', '🧧 Lộc Xuân (Gửi Lì xì)');
      openFestivalModal('tet');
    };

    const bcBtn = boxEl.querySelector('#fsBanhChung');
    if (bcBtn) bcBtn.onclick = () => {
      if (window.HAN_WALLET) window.HAN_WALLET.add(35, 'Hoàn thành Nấu Bánh chưng / Làm Lồng đèn');
      awardBadge('tet_artisan', '🍲 Nghệ nhân Bánh chưng & Lồng đèn');
      toast('🍲 Hoàn thành gói Bánh chưng / Lồng đèn cực khéo! Nhận +35 Xu!');
    };
    const odBtn = boxEl.querySelector('#fsOngDo');
    if (odBtn) odBtn.onclick = () => {
      if (window.HAN_WALLET && !window.HAN_WALLET.spend(20, 'Xin chữ Ông đồ thư pháp')) return;
      const words = ['AN KHANG', 'ĐỖ ĐẠT', 'BÌNH AN', 'TRÍ TUỆ', 'VẠN SỰ NHƯ Ý'];
      toast('🖌️ Ông đồ tặng bạn bức thư pháp: "' + words[Math.floor(Math.random() * words.length)] + '"!');
    };
    const hoaBtn = boxEl.querySelector('#fsHoaTet');
    if (hoaBtn) hoaBtn.onclick = () => {
      if (window.HAN_WALLET && !window.HAN_WALLET.spend(35, 'Mua Hoa Tết Chợ Hoa (+25% mùa lễ)')) return;
      toast('🌸 Đã mua chậu Đào / Mai vàng trang trí đón Tết (−35 Xu)!');
    };
    const chkBtn = boxEl.querySelector('#fsCheckin');
    if (chkBtn) chkBtn.onclick = () => { window.HAN_CIVIC.close(); setTimeout(exportCheckinPng, 120); };
  }

  /* --- 6. VÒNG LẶP CẬP NHẬT & VẼ PHÁO HOA + ĐẾM NGƯỢC + MÚA LÂN QUẢNG TRƯỜNG --- */
  if (typeof ENGINE !== 'undefined') {
    const _upd = ENGINE.update;
    ENGINE.update = function (dt) {
      const r = _upd.call(this, dt);
      if (showState.active) {
        if (showState.countdown > 0) {
          showState.countdown = Math.max(0, showState.countdown - dt);
        } else {
          showState.elapsed += dt;
          if ((showState.nextBurst -= dt) <= 0 && this.p) {
            showState.nextBurst = 0.55 + Math.random() * 0.45;
            const phase = Math.min(4, Math.floor((showState.elapsed / showState.duration) * 5));
            spawnFireworkBurst(this.p.x + (Math.random() - 0.5) * 280, this.p.y - 90 - Math.random() * 90, phase);
          }
          if (showState.elapsed >= showState.duration) {
            showState.active = false;
            toast('🎆 Màn pháo hoa kết thúc rực rỡ! Chúc cả thành phố một mùa lễ an lành!');
          }
        }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 68 * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      return r;
    };

    (ENGINE.extras = ENGINE.extras || []).push(function (L, cx, cy, t, m) {
      if (!m || m.id !== 'city') return;
      if (particles.length || (showState.active && showState.countdown > 0)) {
        L.push({
          y: 1e9,
          ex() {
            ctx.save();
            for (const pt of particles) {
              ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
              ctx.fillStyle = pt.col;
              ctx.fillRect(rnd(pt.x), rnd(pt.y), 3, 3);
            }
            ctx.globalAlpha = 1;
            if (showState.active && showState.countdown > 0) {
              const vw = (typeof VW === 'number') ? VW : 960;
              const sec = Math.ceil(showState.countdown);
              ctx.fillStyle = 'rgba(15,23,42,0.78)';
              ctx.fillRect(rnd(cx + vw / 2 - 90), rnd(cy + 70), 180, 44);
              ctx.fillStyle = '#fde047';
              ctx.font = "bold 22px 'Segoe UI',Arial,sans-serif";
              ctx.textAlign = 'center';
              ctx.fillText('🎆 ' + sec + 's', rnd(cx + vw / 2), rnd(cy + 100));
            }
            ctx.restore();
          }
        });
      }
    });
  }

  const ctl = document.getElementById('ctl');
  if (ctl && !document.getElementById('festQuickBtn')) {
    const btn = document.createElement('button');
    btn.id = 'festQuickBtn';
    btn.textContent = '🎆 Lễ hội & Pháo hoa';
    btn.onclick = () => openFestivalModal('fireworks');
    ctl.appendChild(btn);
  }

  window.HAN_FESTIVAL = { open: openFestivalModal, startFireworks: startFireworksShow, festivals: FESTIVALS, badges: () => badges };
})();

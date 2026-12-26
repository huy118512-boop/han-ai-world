/* =====================================================================
   web/js/hub_and_skin.js
   ---------------------------------------------------------------------
   Bổ sung cho Hân AI (KHÔNG sửa giao diện/tính năng cũ):
     1) 🏠 Sảnh chính (Hub): nhân vật đang đứng thở + 4 thẻ chọn lớn
     2) 🎨 Xưởng nhân vật (Skin Studio): tự vẽ 256x256 / tải ảnh anime,
        xem trước hoạt ảnh, hào quang Pro 10k, slot lưu, nút Lưu -> 96x96
   Luồng:  đăng nhập xong -> Hub -> (Chat | Vườn | Phòng học | Xưởng)
   Mọi lệnh fetch đều đi qua apiUrl(...).
   ===================================================================== */
(function () { // mở IIFE để không làm bẩn biến toàn cục
  'use strict'; // bật chế độ nghiêm ngặt cho an toàn

  if (typeof apiUrl !== 'function') { // nếu app.js chưa phơi hàm apiUrl ra phạm vi toàn cục
    window.apiUrl = function (path) { // tự dựng hàm apiUrl dự phòng (cùng quy tắc API_BASE)
      const saved = (localStorage.getItem('giahan_api_base') || '').trim(); // đọc địa chỉ API đã lưu (nếu có)
      const isLocal = ['localhost', '127.0.0.1', ''].indexOf(location.hostname) !== -1; // đang chạy trên máy cục bộ?
      const base = saved || (isLocal ? 'http://127.0.0.1:3000' : (window.__giaHanApiBase || location.origin)); // chọn gốc API
      return base.replace(/\/+$/, '') + '/' + String(path || '').replace(/^\/+/, ''); // ghép gốc + đường dẫn
    }; // hết hàm apiUrl dự phòng
  } // hết khối kiểm tra apiUrl

  window.HAN_MEDIA_CDN = window.HAN_MEDIA_CDN || "https://cdn.jsdelivr.net/gh/huy118512-boop/han-assets@v1"; // gốc CDN nhạc mưa/lofi/sfx (GitHub + jsDelivr), dùng: `${window.HAN_MEDIA_CDN}/audio/ambient/mua_dem.mp3`

  if (typeof window.hanSkinRender !== 'function') { // world_map.js thường đã tạo sẵn; nếu chưa thì tạo bản dự phòng giống hệt
    window.hanSkinRender = function (url) { // đổi link Cloudinary gốc thành link nhẹ để vẽ lên Canvas 2D
      const u = String(url || ''); // luôn làm việc với chuỗi
      if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(u)) return u; // không phải link Cloudinary thì giữ nguyên
      if (/\/upload\/[^/]*f_auto/i.test(u)) return u; // đã có biến đổi f_auto rồi thì không chèn thêm
      return u.replace('/upload/', '/upload/f_auto,q_auto:good/'); // chèn biến đổi nhẹ: tự chọn định dạng + chất lượng tốt
    }; // hết hanSkinRender
  } // hết khối dự phòng

  /* ============================ 1. HẰNG SỐ ============================ */
  const TOKEN_KEY = 'giahan_auth_token_v1'; // khóa localStorage chứa token đăng nhập (trùng app.js)
  const USER_KEY = 'giahan_auth_user_v1'; // khóa localStorage chứa thông tin người dùng (trùng app.js)
  const ACTIVE_KEY = 'han_skin_active_v1'; // khóa lưu nhân vật đang dùng (kèm tên tài khoản)
  const SLOT_KEY = 'han_skin_slot_v1'; // khóa lưu bản sao từng slot (kèm tài khoản + số slot)
  const DRAW = 256; // cạnh khung vẽ/khung ảnh gốc (px)
  const CLOUD_UPLOAD_URL = 'https://api.cloudinary.com/v1_1/hvmv3qte/image/upload'; // địa chỉ upload ảnh của Cloudinary (cloud name: hvmv3qte)
  const CLOUD_PRESET = 'han_skin_unsigned'; // upload preset kiểu unsigned (không cần khóa bí mật ở trình duyệt)
  const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // dung lượng ảnh tối đa được phép upload: 2MB
  const ALLOWED_EXT = ['png', 'jpg', 'jpeg', 'webp']; // đuôi file được phép
  const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp']; // kiểu ảnh được phép
  const CELL = 8; // cạnh một ô pixel khi bật lưới (256/8 = lưới 32x32)
  const FREE_SLOTS = 1; // số slot của gói Free
  const PRO_SLOTS = 3; // số slot của gói Pro
  const AURAS = [ // danh sách hào quang
    { id: 'none', label: '🚫 Không', pro: false }, // không hào quang (miễn phí)
    { id: 'gold', label: '✨ Vàng kim', pro: true }, // hào quang vàng (Pro)
    { id: 'neon', label: '💠 Neon', pro: true }, // hào quang neon đổi màu (Pro)
    { id: 'sakura', label: '🌸 Sakura', pro: true } // hào quang hoa anh đào (Pro)
  ]; // hết danh sách hào quang
  const SWATCHES = ['#2f2c40', '#ffffff', '#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc']; // bảng màu nhanh

  /* ====================== 2. TRẠNG THÁI & THAM CHIẾU ====================== */
  const el = {}; // nơi giữ các phần tử DOM sau khi dựng giao diện
  const S = { // trạng thái của Xưởng nhân vật
    mode: 'draw', // tab đang mở: 'draw' (tự vẽ) hoặc 'upload' (tải ảnh)
    color: '#7b64d6', // màu cọ hiện tại
    size: 8, // độ dày nét vẽ
    eraser: false, // đang dùng tẩy?
    pixel: false, // đang bật lưới vẽ pixel?
    drawing: false, // đang kéo chuột/ngón tay để vẽ?
    last: null, // điểm vẽ trước đó
    undo: null, // ảnh chụp 1 bước để hoàn tác
    drawInk: false, // khung vẽ đã có nét nào chưa
    uploadImg: null, // ảnh người dùng đã tải lên
    circle: true, // cắt khung tròn cho ảnh tải lên
    walking: false, // đang thử đi bộ?
    facing: 1, // hướng nhìn: 1 = phải, -1 = trái
    scroll: 0, // độ trôi của cỏ khi đi bộ
    aura: 'none', // hào quang đã chọn
    slot: 1, // slot lưu đã chọn (bắt đầu từ 1)
    saving: false // đang gửi lên server?
  }; // hết trạng thái
  let dctx = null; // ngữ cảnh 2D của khung vẽ
  let uctx = null; // ngữ cảnh 2D của khung ảnh tải lên
  let defaultSprite = null; // nhân vật mặc định (vẽ bằng code)
  let hubSprite = null; // hình nhân vật hiện tại hiển thị ở Sảnh chính
  let hubAura = 'none'; // hào quang của nhân vật hiện tại
  let hubConfig = null; // skin_config của Xưởng Skin mới (null = dùng ảnh tĩnh cũ)
  let proFromServer = false; // kết quả gói Pro hỏi từ server
  let planAt = 0; // thời điểm gần nhất hỏi gói
  let loopId = 0; // id của requestAnimationFrame đang chạy
  let lastT = 0; // mốc thời gian khung hình trước
  let lastScope = null; // tài khoản của lần kiểm tra trước
  let autoShownFor = null; // tài khoản đã được tự mở Sảnh chính
  let wantOpen = false; // có ai gọi HanHub.open() trước khi giao diện dựng xong -> mở ngay khi dựng xong
  let inited = false; // đã khởi động xong chưa (tránh init chạy 2 lần)

  /* Phơi API NGAY KHI file được nạp (các hàm bên dưới được hoist), để window.HanHub không bao giờ là undefined
     dù một bước trong init() có lỗi. open = show (dùng cho app_shell.js). */
  function exposeApi() { // gán/gộp API vào window.HanHub
    window.HanHub = Object.assign(window.HanHub || {}, { // gộp để không mất thuộc tính script khác đã thêm
      open: showHub, show: showHub, hide: hideHub, close: hideHub, // mở/đóng Sảnh
      openStudio: openStudio, closeStudio: closeStudio, // Xưởng nhân vật
      isPro: isPro, openProPopup: openProPopup, // gói Pro
      isOpen: function () { return !!(el.hub && !el.hub.hidden); }, // Sảnh đang hiện?
      isReady: function () { return !!el.hub; } // giao diện đã dựng xong?
    }); // hết gộp API
  } // hết exposeApi
  exposeApi(); // phơi ngay lập tức

  /* ============================ 3. TIỆN ÍCH ============================ */
  function $(id) { return document.getElementById(id); } // rút gọn getElementById

  function readJson(key) { // đọc JSON từ localStorage (lỗi thì trả null)
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; } // an toàn khi dữ liệu hỏng
  } // hết readJson

  function writeJson(key, val) { // ghi JSON vào localStorage (lỗi thì bỏ qua)
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) { /* hết dung lượng thì thôi */ } // không làm app vỡ
  } // hết writeJson

  function authToken() { return localStorage.getItem(TOKEN_KEY) || ''; } // lấy token đăng nhập
  function isLoggedIn() { return !!authToken(); } // có token nghĩa là đã đăng nhập

  function authUser() { // lấy object người dùng đã lưu
    return readJson(USER_KEY) || {}; // không có thì trả object rỗng
  } // hết authUser

  function scope() { // tên tài khoản dùng làm khóa riêng cho từng người
    const u = String(authUser().username || '').trim().toLowerCase(); // chuẩn hóa username
    return u ? encodeURIComponent(u) : 'guest'; // không có thì coi là khách
  } // hết scope

  function displayName() { // tên hiển thị thân thiện
    const u = authUser(); // thông tin người dùng
    return String(u.display_name || u.displayName || u.name || u.username || 'bạn').trim() || 'bạn'; // ưu tiên tên hiển thị
  } // hết displayName

  function authHeaders(json) { // tạo header gửi kèm mọi request
    const h = { Authorization: 'Bearer ' + authToken() }; // luôn kèm token
    if (json) h['Content-Type'] = 'application/json'; // gửi JSON thì khai báo kiểu nội dung
    return h; // trả về header
  } // hết authHeaders

  function isVisible(node) { // kiểm tra một phần tử có đang hiện trên màn hình không
    if (!node) return false; // không tồn tại thì coi như ẩn
    const cs = getComputedStyle(node); // lấy style thực tế
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false; // ẩn bằng CSS
    const r = node.getBoundingClientRect(); // lấy khung hình chữ nhật
    if (r.width <= 0 || r.height <= 0) return false; // không có diện tích
    return !(r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth); // nằm ngoài màn hình thì ẩn
  } // hết isVisible


  /* ========================== 4. GÓI PRO 10K ========================== */
  function isPro() { // người dùng đang ở gói Pro?
    const chip = $('hanVipChip'); // chip VIP của app.js
    if (chip && !chip.hidden) return true; // chip đang hiện = Pro
    const badge = $('hanPlanBadge'); // huy hiệu gói của app.js
    if (badge && badge.classList.contains('is-pro')) return true; // huy hiệu Pro
    return proFromServer; // cuối cùng dùng kết quả hỏi server
  } // hết isPro

  async function fetchPlan(force) { // hỏi server gói hiện tại (tối đa 30 giây/lần)
    if (!isLoggedIn()) return; // chưa đăng nhập thì thôi
    const now = Date.now(); // thời điểm hiện tại
    if (!force && now - planAt < 30000) return; // vừa hỏi xong thì bỏ qua
    planAt = now; // ghi nhận lần hỏi
    try { // bắt lỗi mạng
      const r = await fetch(apiUrl('/api/subscription/status'), { headers: authHeaders(false), cache: 'no-store' }); // gọi API gói
      if (!r.ok) return; // lỗi thì giữ nguyên trạng thái cũ
      const d = await r.json(); // đọc JSON
      const plan = String(d.plan || d.tier || (d.subscription && d.subscription.plan) || '').toLowerCase(); // tên gói
      proFromServer = plan === 'pro' || d.is_pro === true || d.pro === true; // suy ra Pro hay Free
      refreshProUi(); // cập nhật giao diện theo gói mới
    } catch (_) { /* mất mạng thì dùng trạng thái hiện có */ } // không làm hỏng giao diện
  } // hết fetchPlan

  function isLowSpec() { // đồng bộ chế độ Máy yếu (han_perf_lite_v1) với Kho Map & Hân Academy
    try {
      const v = localStorage.getItem('han_perf_lite_v1');
      if (v === '1') return true;
      if (v === '0') return false;
      const mem = Number(navigator.deviceMemory) || 0;
      if (mem > 0 && mem <= 4) return true;
    } catch (_) {}
    return false;
  }

  function openProPopup() { // bật popup nâng cấp Pro 10k có sẵn của app.js
    if (typeof window.hanProOpen === 'function') { window.hanProOpen(false); return; } // hàm chuẩn của app.js
    if (typeof window.hanOpenProModal === 'function') { window.hanOpenProModal(); return; } // nếu app.js có hàm mở riêng
    const btn = $('hanUpgradeBtn'); // nút "Nạp Pro 10k" trong menu tài khoản
    if (btn) btn.click(); // bấm hộ để chạy đúng logic cũ
    setTimeout(function () { // chờ handler cũ chạy xong
      const m = $('hanProModal'); // popup Pro
      if (m && m.hidden) m.hidden = false; // nếu chưa mở thì mở trực tiếp
    }, 60); // đợi 60ms
  } // hết openProPopup

  function refreshProUi() { // cập nhật mọi thứ phụ thuộc gói
    const pro = isPro(); // đang là Pro?
    const chip = $('hhPlan'); // nhãn gói ở Sảnh chính
    if (chip) { chip.textContent = pro ? '💎 Gói Pro 10k' : 'Gói Free'; chip.classList.toggle('is-pro', pro); } // đổi chữ và màu
    if (!pro) { // nếu là Free thì bỏ các lựa chọn của Pro
      const a = AURAS.find(function (x) { return x.id === S.aura; }); // hào quang đang chọn
      if (a && a.pro) S.aura = 'none'; // hào quang Pro -> về "Không"
      if (S.slot > FREE_SLOTS) S.slot = FREE_SLOTS; // slot Pro -> về slot 1
    } // hết nhánh Free
    if (el.auras) renderPickers(); // vẽ lại danh sách hào quang + slot
  } // hết refreshProUi

  function observePlan() { // theo dõi app.js đổi chip/huy hiệu gói
    if (!window.MutationObserver) return; // trình duyệt quá cũ thì bỏ qua
    const mo = new MutationObserver(refreshProUi); // mỗi lần đổi thì cập nhật lại
    ['hanVipChip', 'hanPlanBadge'].forEach(function (id) { // hai phần tử cần theo dõi
      const n = $(id); // tìm phần tử
      if (n) mo.observe(n, { attributes: true, attributeFilter: ['hidden', 'class'] }); // theo dõi thuộc tính hidden/class
    }); // hết vòng lặp
  } // hết observePlan

  /* ====================== 5. VẼ NHÂN VẬT + CẢNH CỎ ====================== */
  function readHubConfig() { // hỏi Xưởng Skin mới lấy skin_config hiện tại
    try { // phòng trường hợp skin_studio.js lỗi hoặc chưa nạp
      const st = window.HanSkinStudio; // API Xưởng Skin
      return (st && typeof st.getConfig === 'function' && st.getConfig()) || null; // không có thì null
    } catch (_) { return null; } // lỗi thì quay về ảnh tĩnh
  } // hết readHubConfig

  function makeDefaultSprite() { // nhân vật mặc định: canvas rỗng trong suốt (đã bỏ hình tròn màu tím)
    const c = document.createElement('canvas'); // tạo canvas ẩn, chưa vẽ gì nên trong suốt
    c.width = DRAW; c.height = DRAW; // giữ cỡ 256x256 để code cũ vẫn dùng được
    return c; // trả canvas rỗng
  } // hết makeDefaultSprite

  function getDefaultSprite() { // lấy (hoặc tạo lần đầu) nhân vật mặc định
    if (!defaultSprite) defaultSprite = makeDefaultSprite(); // tạo một lần rồi dùng lại
    return defaultSprite; // trả về
  } // hết getDefaultSprite

  function fitCanvas(cv) { // đổi độ phân giải canvas theo kích thước hiển thị
    const r = cv.getBoundingClientRect(); // kích thước CSS hiện tại
    if (r.width < 2 || r.height < 2) return null; // đang ẩn thì bỏ qua
    const dpr = isLowSpec() ? 1 : Math.min(2, window.devicePixelRatio || 1); // máy yếu dùng DPR=1 nhẹ RAM
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); // kích thước thật theo pixel
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } // chỉ đổi khi lệch
    const g = cv.getContext('2d'); // lấy ngữ cảnh 2D
    g.setTransform(dpr, 0, 0, dpr, 0, 0); // quy đổi về toạ độ CSS
    return { g: g, W: r.width, H: r.height }; // trả ngữ cảnh + kích thước logic
  } // hết fitCanvas

  function drawGrass(g, W, H, ground, scroll) { // vẽ nền trời + bãi cỏ nhỏ
    const sky = g.createLinearGradient(0, 0, 0, H); // nền chuyển màu từ trên xuống
    sky.addColorStop(0, '#cfeeff'); sky.addColorStop(0.55, '#e8f8e0'); sky.addColorStop(1, '#a9dc8f'); // 3 mốc màu
    g.fillStyle = sky; g.fillRect(0, 0, W, H); // tô nền
    g.fillStyle = '#8fd16f'; // màu đồi cỏ
    g.beginPath(); g.ellipse(W / 2, ground + H * 0.38, W * 0.85, H * 0.55, 0, 0, Math.PI * 2); g.fill(); // đồi cỏ phía dưới
    g.strokeStyle = '#5fa94a'; g.lineWidth = 2; g.lineCap = 'round'; // nét cọng cỏ
    const span = W + 60; // chiều rộng vòng lặp của cỏ
    for (let i = 0; i < 18; i++) { // vẽ 18 cụm cỏ
      const x = (((i * 67 + scroll) % span) + span) % span - 30; // vị trí ngang (trôi theo scroll)
      const y = ground - 2 + ((i * 41) % Math.max(24, H * 0.15)); // vị trí dọc cố định theo chỉ số
      g.beginPath(); // bắt đầu một cụm
      g.moveTo(x, y); g.lineTo(x - 4, y - 9); // cọng trái
      g.moveTo(x, y); g.lineTo(x, y - 12); // cọng giữa
      g.moveTo(x, y); g.lineTo(x + 4, y - 9); // cọng phải
      g.stroke(); // vẽ cụm cỏ
    } // hết vòng lặp cỏ
  } // hết drawGrass

  function auraColor(aura, t) { // màu của từng loại hào quang
    if (aura === 'gold') return '#ffcf40'; // vàng kim
    if (aura === 'neon') return 'hsl(' + Math.floor((t * 80) % 360) + ',100%,60%)'; // neon đổi màu theo thời gian
    if (aura === 'sakura') return '#ff8fb8'; // hồng sakura
    return null; // không có hào quang
  } // hết auraColor

  function auraBack(g, aura, color, cx, ground, h, t) { // hiệu ứng nằm SAU nhân vật
    if (!color) return; // không hào quang thì thôi
    g.save(); // lưu trạng thái vẽ
    g.globalAlpha = 0.28 + 0.08 * Math.sin(t * 3); // quầng sáng nhấp nháy nhẹ
    g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 46; // quầng mềm
    g.beginPath(); g.ellipse(cx, ground - h * 0.5, h * 0.3, h * 0.46, 0, 0, Math.PI * 2); g.fill(); // quầng quanh thân
    g.restore(); // khôi phục trạng thái
    if (aura === 'neon') { // neon có thêm vòng xoay
      g.save(); // lưu trạng thái
      g.strokeStyle = color; g.lineWidth = 3; g.shadowColor = color; g.shadowBlur = 14; // nét sáng
      for (let k = 0; k < 2; k++) { // hai cung đối xứng
        g.beginPath(); // bắt đầu cung
        g.ellipse(cx, ground - h * 0.5, h * 0.42, h * 0.56, 0, t * 2 + k * Math.PI, t * 2 + k * Math.PI + Math.PI * 0.7); g.stroke(); // cung quay quanh nhân vật
      } // hết 2 cung
      g.restore(); // khôi phục
    } // hết nhánh neon
  } // hết auraBack

  function auraFront(g, aura, cx, ground, h, t) { // hiệu ứng nằm TRƯỚC nhân vật
    if (aura === 'gold') { // vàng kim: lấp lánh
      g.fillStyle = '#fff2a8'; // màu tia sáng
      for (let k = 0; k < 7; k++) { // 7 tia lấp lánh
        const a = t * 0.9 + k * 0.9; // góc quay
        const x = cx + Math.cos(a) * h * 0.36 * (0.8 + 0.2 * Math.sin(k)); // vị trí ngang
        const y = ground - h * 0.5 + Math.sin(a * 1.3) * h * 0.48; // vị trí dọc
        const s = 2 + 3 * Math.abs(Math.sin(t * 3 + k)); // kích thước nhấp nháy
        g.beginPath(); g.moveTo(x, y - s * 1.6); g.lineTo(x + s * 0.6, y); g.lineTo(x, y + s * 1.6); g.lineTo(x - s * 0.6, y); g.closePath(); g.fill(); // hình thoi nhỏ
      } // hết vòng lặp tia
    } // hết nhánh vàng
    if (aura === 'sakura') { // sakura: cánh hoa rơi
      for (let k = 0; k < 9; k++) { // 9 cánh hoa
        const p = (t * 0.14 + k / 9) % 1; // tiến độ rơi 0..1
        const x = cx + (k - 4) * h * 0.11 + Math.sin(t * 1.6 + k) * 14; // lắc ngang khi rơi
        const y = ground - h * 1.08 + p * h * 1.15; // rơi từ trên xuống
        g.save(); // lưu trạng thái
        g.translate(x, y); g.rotate(t * 1.4 + k); // dời tới cánh hoa và xoay
        g.globalAlpha = 0.85 * Math.sin(p * Math.PI); // mờ dần ở hai đầu
        g.fillStyle = k % 2 ? '#ffb7d1' : '#ff8fb8'; // hai tông hồng xen kẽ
        g.beginPath(); g.ellipse(0, 0, 6, 3.4, 0, 0, Math.PI * 2); g.fill(); // cánh hoa hình bầu dục
        g.restore(); // khôi phục
      } // hết vòng lặp cánh hoa
    } // hết nhánh sakura
  } // hết auraFront

  function renderScene(cv, o, t) { // vẽ toàn cảnh: cỏ + bóng + hào quang + nhân vật
    const f = fitCanvas(cv); // chỉnh độ phân giải canvas
    if (!f) return; // canvas đang ẩn
    const g = f.g, W = f.W, H = f.H; // gom biến cho gọn
    const h = Math.min(H * 0.62, W * 0.72); // chiều cao nhân vật
    const cx = W / 2, ground = H * 0.82; // tâm ngang + đường chân
    const walking = !!o.walking; // đang đi bộ?
    const facing = o.facing === -1 ? -1 : 1; // hướng nhìn
    const w9 = t * 9; // pha bước chân
    const lift = walking ? Math.abs(Math.sin(w9)) : 0; // độ nhún 0..1 (dùng Math.sin)
    const bounce = lift * h * 0.07; // nhún lên xuống tối đa 7% chiều cao
    const tilt = walking ? Math.sin(w9) * (5 * Math.PI / 180) : 0; // lắc nhẹ tối đa 5 độ
    const br = Math.sin(t * 2.2); // nhịp thở
    const sy = walking ? 1 : 1 + 0.03 * br; // thở: giãn/co chiều cao
    const sx = walking ? 1 : 1 - 0.015 * br; // thở: co/giãn chiều ngang ngược lại
    drawGrass(g, W, H, ground, o.scroll || 0); // nền cỏ
    const pixelSkin = !!(o.config && window.HanSkinRenderer); // có skin_config và có bộ vẽ mới?
    const sw = h * 0.3 * (1 - 0.3 * lift); // bán kính bóng: nhún lên thì thu nhỏ
    g.fillStyle = 'rgba(30,55,25,' + (0.3 - 0.12 * lift).toFixed(3) + ')'; // bóng nhạt hơn khi nhảy lên
    g.beginPath(); g.ellipse(cx, ground + 2, sw, sw * 0.28, 0, 0, Math.PI * 2); g.fill(); // bóng đổ hình bầu dục dưới chân
    const color = auraColor(o.aura, t); // màu hào quang (nếu có)
    auraBack(g, o.aura, color, cx, ground - bounce, h, t); // hiệu ứng phía sau nhân vật
    if (pixelSkin) { // vẽ chibi pixel art 64x64
      const dpr = cv.width / W || 1; // mật độ điểm ảnh thật của canvas
      const k = Math.max(1, Math.round(h * dpr / 64)) / dpr; // phóng theo số nguyên điểm ảnh để nét vuông
      g.save(); // lưu trạng thái
      g.imageSmoothingEnabled = false; // tắt làm mịn
      g.translate(Math.round(cx * dpr) / dpr, Math.round(ground * dpr) / dpr); // gốc đặt tại chân
      g.scale(k, k); // phóng to (không lật ở đây vì bộ vẽ tự xử lý direction)
      try { // lỗi bộ vẽ không được làm chết vòng lặp
        window.HanSkinRenderer.draw(g, 0, -16, o.config, { frame: Math.floor(t * 60), pose: walking ? 'walk' : 'idle', direction: facing === -1 ? 'left' : 'right', showTitle: true }); // chân nằm ở y = -16 + 16 = 0
      } catch (err) { console.warn('HanSkinRenderer lỗi:', err); o.config = null; } // báo lỗi ra console
      g.restore(); // khôi phục
      if (o.config) { auraFront(g, o.aura, cx, ground, h, t); return; } // vẽ xong thì bỏ qua ảnh cũ
    } // hết nhánh pixel art
    g.save(); // lưu trạng thái trước khi biến đổi
    g.translate(cx, ground - bounce); // dời gốc về chân nhân vật (đã nhún)
    g.rotate(tilt); // lắc nhẹ quanh chân
    g.scale(facing, 1); // lật ngang khi đổi hướng (scale(-1, 1))
    g.scale(sx, sy); // áp hiệu ứng thở
    g.imageSmoothingEnabled = !o.crisp; // chế độ pixel thì giữ nét vuông
    g.globalAlpha = o.ghost ? 0.4 : 1; // chưa có hình thì làm mờ
    const low = isLowSpec();
    if (color && !low) { g.shadowColor = color; g.shadowBlur = 20 + 8 * Math.sin(t * 3); } // viền sáng theo hình dáng (tắt trên máy yếu)
    g.drawImage(o.sprite, -h / 2, -h, h, h); // vẽ nhân vật (chân nằm ở đường chân)
    if (color && !low) g.drawImage(o.sprite, -h / 2, -h, h, h); // vẽ lần 2 cho viền sáng đậm hơn
    g.restore(); // khôi phục trạng thái
    auraFront(g, o.aura, cx, ground - bounce, h, t); // hiệu ứng phía trước nhân vật
  } // hết renderScene

  function tick(now) { // vòng lặp hoạt ảnh duy nhất cho Sảnh chính + Xưởng
    loopId = 0; // đánh dấu khung hình này đã chạy
    const hubOpen = !!(el.hub && !el.hub.hidden);
    const studioOpen = !!(el.studio && !el.studio.hidden);
    if (!hubOpen && !studioOpen) return; // cả hai đều ẩn -> 0% CPU
    if (document.hidden) { lastT = now / 1000; loopId = requestAnimationFrame(tick); return; } // ẩn tab -> không vẽ Canvas
    const t = now / 1000; // đổi mili-giây sang giây
    const dt = Math.min(0.05, Math.max(0, t - lastT)); // thời gian giữa 2 khung (giới hạn 50ms)
    lastT = t; // nhớ mốc thời gian
    if (hubOpen) { // Sảnh chính đang mở
      renderScene(el.stage, { sprite: hubSprite || getDefaultSprite(), config: hubConfig, aura: hubAura, walking: false, facing: 1, scroll: 0 }, t); // nhân vật đứng thở
    } // hết nhánh Sảnh chính
    if (studioOpen) { // Xưởng nhân vật đang mở
      if (S.walking) S.scroll += -S.facing * dt * 70; // cỏ trôi ngược hướng đi
      const ink = currentInk(); // đã có hình để xem trước chưa
      renderScene(el.preview, { sprite: ink ? activeSource() : getDefaultSprite(), ghost: !ink, aura: S.aura, walking: S.walking, facing: S.facing, scroll: S.scroll, crisp: S.mode === 'draw' && S.pixel }, t); // khung xem trước
    } // hết nhánh Xưởng
    loopId = requestAnimationFrame(tick); // còn màn mở thì chạy tiếp
  } // hết tick

  function ensureLoop() { if (!loopId) loopId = requestAnimationFrame(tick); } // khởi động vòng lặp nếu chưa chạy

  /* ===================== 6. NHÂN VẬT HIỆN TẠI CỦA USER ===================== */
  function setHubSkin(src, aura) { // đặt hình nhân vật cho Sảnh chính
    hubAura = aura || 'none'; // lưu hào quang
    if (!src) { hubSprite = null; return; } // không có hình thì dùng nhân vật mặc định
    const img = new Image(); // tạo ảnh để nạp
    if (src.indexOf('data:') !== 0) img.crossOrigin = 'anonymous'; // ảnh từ URL cần CORS để vẽ lên canvas
    img.onload = function () { hubSprite = img; }; // nạp xong thì dùng
    img.onerror = function () { /* lỗi ảnh thì giữ nhân vật cũ */ }; // không làm gì thêm
    img.src = src; // bắt đầu nạp
  } // hết setHubSkin

  function skinSrcOf(x) { // lấy link/ảnh dùng để vẽ từ một bản ghi skin (ưu tiên Cloudinary, dự phòng ảnh cũ)
    if (!x || typeof x !== 'object') return ''; // không có dữ liệu
    if (x.skin_url) return window.hanSkinRender(String(x.skin_url)); // skin mới: link Cloudinary đã thêm f_auto,q_auto:good
    return String(x.image || x.image_data || x.data_url || x.url || ''); // skin cũ: ảnh base64 trong database (tương thích ngược)
  } // hết skinSrcOf

  async function loadActiveSkin() { // nạp nhân vật đang dùng (cache trước, server sau)
    const sc = scope(); // tài khoản hiện tại
    const cached = readJson(ACTIVE_KEY + ':' + sc); // đọc bản lưu trên máy
    if (cached && cached.image) setHubSkin(cached.image, cached.aura); else setHubSkin(null, 'none'); // có thì dùng, không thì mặc định
    if (!isLoggedIn()) return; // chưa đăng nhập thì dừng
    try { // hỏi server (nếu backend có endpoint này)
      const r = await fetch(apiUrl('/api/skin/me'), { headers: authHeaders(false), cache: 'no-store' }); // lấy skin đang dùng
      if (!r.ok || sc !== scope()) return; // lỗi hoặc đã đổi tài khoản thì bỏ qua
      const d = await r.json(); // đọc JSON
      let s = (d && d.skin) || d || {}; // chấp nhận cả {skin:{...}} lẫn {...}
      if (d && Array.isArray(d.skins)) { // backend mới: danh sách các ô, slot tính từ 0
        const act = Number(d.active_slot) || 0; // ô đang dùng
        const have = {}; // ghi nhớ ô nào server còn ảnh
        d.skins.forEach(function (x) { // duyệt từng ô server trả về
          const xs = skinSrcOf(x); // link hoặc ảnh cũ của ô này
          if (!x || !xs) return; // ô trống (hoặc Admin đã reset) thì bỏ qua
          const n = (Number(x.slot) || 0) + 1; // slot UI tính từ 1
          have[n] = true; // đánh dấu ô này còn ảnh
          writeJson(SLOT_KEY + ':' + sc + ':' + n, { image: xs, aura: x.aura || 'none', at: Date.now() }); // đồng bộ ảnh thu nhỏ từng ô
        }); // hết duyệt
        for (let n = 1; n <= PRO_SLOTS; n++) { if (!have[n]) { try { localStorage.removeItem(SLOT_KEY + ':' + sc + ':' + n); } catch (_) {} } } // ô server đã trống (Admin reset) thì xóa bản sao trên máy
        const hit = d.skins.find(function (x) { return x && Number(x.slot) === act; }); // skin của ô đang dùng
        s = hit ? { image: skinSrcOf(hit), aura: hit.aura, slot: act + 1 } : {}; // đổi về dạng {image, aura, slot} (slot UI tính từ 1)
        if (el.slots) renderPickers(); // vẽ lại ảnh thu nhỏ các ô
        if (!s.image) { try { localStorage.removeItem(ACTIVE_KEY + ':' + sc); } catch (_) {} setHubSkin(null, 'none'); return; } // server không còn skin (bị reset) -> về nhân vật mặc định
      } // hết nhánh backend mới
      const src = s.image || s.image_data || s.data_url || s.url; // chấp nhận vài tên trường phổ biến
      if (!src) return; // không có hình thì thôi
      const full = (src.indexOf('data:') === 0 || /^https?:/i.test(src)) ? src : apiUrl(src); // đường dẫn tương đối -> ghép gốc API
      setHubSkin(full, s.aura); // hiển thị lên Sảnh chính
      writeJson(ACTIVE_KEY + ':' + sc, { image: full, aura: s.aura || 'none', slot: Number(s.slot) || 1 }); // nhớ lại cho lần sau
    } catch (_) { /* server chưa có endpoint thì dùng bản cache */ } // bỏ qua lỗi
  } // hết loadActiveSkin

  /* ============================ 7. SẢNH CHÍNH ============================ */
  function syncLock() { // khóa cuộn trang nền khi một lớp phủ đang mở
    const open = (el.hub && !el.hub.hidden) || (el.studio && !el.studio.hidden); // có lớp phủ nào mở không
    document.documentElement.classList.toggle('hh-lock', !!open); // bật/tắt lớp CSS khóa cuộn
  } // hết syncLock

  function updateGreeting() { // cập nhật lời chào theo tên người dùng
    const n = displayName(); // lấy tên
    if (el.greet) el.greet.textContent = 'Chào ' + n + '! 👋'; // lời chào lớn
    if (el.stageName) el.stageName.textContent = 'Nhân vật của ' + n; // nhãn dưới nhân vật
  } // hết updateGreeting

  function showHub() { // mở Sảnh chính (cả Khách lẫn đã đăng nhập)
    if (!el.hub) { wantOpen = true; return false; } // giao diện chưa dựng xong -> nhớ lại, init() sẽ mở sau
    closeStudio(true); // đóng Xưởng (không bật lại Sảnh)
    el.hub.hidden = false; // hiện Sảnh chính
    el.hub.scrollTop = 0; // cuộn lên đầu
    syncLock(); // khóa cuộn nền
    updateGreeting(); // cập nhật lời chào
    hubConfig = readHubConfig(); // nạp lại skin_config mới nhất
    refreshProUi(); // cập nhật nhãn gói
    fetchPlan(false); // hỏi gói (nếu đã quá 30 giây)
    ensureLoop(); // chạy hoạt ảnh
    const first = el.hub.querySelector('.hh-card-main'); // thẻ đầu tiên
    if (first) { try { first.focus({ preventScroll: true }); } catch (_) {} } // đưa focus vào thẻ để dùng bàn phím
    return true; // báo đã mở thành công
  } // hết showHub

  function hideHub() { // ẩn Sảnh chính
    if (el.hub) el.hub.hidden = true; // ẩn lớp phủ
    syncLock(); // mở khóa cuộn nếu không còn lớp phủ nào
  } // hết hideHub

  function openOldGarden() { // mở Vườn 2D cũ (giữ nguyên cách cũ)
    hideHub(); // ẩn Sảnh chính
    if (window.HanGardenUI && typeof window.HanGardenUI.openGarden === 'function') { window.HanGardenUI.openGarden(); return; } // dùng API sẵn có
    const b = $('hanGardenNavBtn'); // nút Vườn trên thanh tiêu đề
    if (b) { b.click(); return; } // bấm hộ nút cũ
    location.href = (localStorage.getItem('han_garden_url') || '').trim() || './garden/index.html'; // dự phòng: đi thẳng tới trang vườn
  } // hết openOldGarden

  function goTo(dest) { // xử lý bấm vào 4 thẻ của Sảnh chính
    if (dest === 'chat') { // 💬 Tâm sự cùng Hân AI
      hideHub(); // ẩn Sảnh để lộ giao diện chat cũ
      const inp = $('input'); // ô nhập tin nhắn
      if (inp) setTimeout(function () { try { inp.focus(); } catch (_) {} }, 80); // đưa con trỏ vào ô chat
    } else if (dest === 'garden') { // 🌿 Vườn cây tâm hồn
      openOldGarden(); // mở Vườn 2D cũ
    } else if (dest === 'academy') { // 🏫 Vào thẳng Hân Academy 2D
      hideHub(); // ẩn Sảnh chính
      if (window.HanAcademy && typeof window.HanAcademy.open === 'function') { window.HanAcademy.open({ from: 'hub' }); return; }
      if (window.HanWorldMap && typeof window.HanWorldMap.openAcademy === 'function') { window.HanWorldMap.openAcademy({ from: 'hub' }); return; }
      if (window.HanWorldMap && typeof window.HanWorldMap.open === 'function') { window.HanWorldMap.open(); return; }
    } else if (dest === 'map') { // 🗺️ Thế giới học tập (Kho Map 2D + Hân Academy)
      hideHub(); // ẩn Sảnh chính
      if (window.HanWorldMap && typeof window.HanWorldMap.open === 'function') { window.HanWorldMap.open(); return; } // mở Kho Map 2D (world_map.js)
      if (window.HanAcademy && typeof window.HanAcademy.open === 'function') { window.HanAcademy.open({ from: 'hub' }); return; }
      const b = $('openStudyRoomBtn'); // dự phòng: nút Phòng học cũ
      if (b) b.click(); // mở Phòng học hiện tại
    } else if (dest === 'studio') { // 🎨 Xưởng nhân vật & Pro 10k
      openStudio(); // mở Xưởng Skin
    } // hết các nhánh
  } // hết goTo

  /* ============================ 8. XƯỞNG SKIN ============================ */
  function openStudio() {	  // mở Xưởng nhân vật
    if (window.HanSkinStudio && typeof window.HanSkinStudio.open === 'function') {
      hideHub();
      window.HanSkinStudio.open();
      return;
    }
    if (!el.studio) return; // chưa dựng giao diện thì thôi
    hideHub(); // ẩn Sảnh chính phía dưới
    el.studio.hidden = false; // hiện Xưởng
    el.studio.scrollTop = 0; // cuộn lên đầu
    syncLock(); // khóa cuộn nền
    fetchPlan(true); // hỏi lại gói để khóa/mở đúng mục Pro
    refreshProUi(); // cập nhật giao diện theo gói
    updateHint(); // cập nhật dòng gợi ý
    ensureLoop(); // chạy hoạt ảnh xem trước
  } // hết openStudio

  function closeStudio(silent) { // đóng Xưởng; mặc định quay về Sảnh chính
    if (!el.studio) return; // chưa dựng giao diện thì thôi
    const wasOpen = !el.studio.hidden; // Xưởng có đang mở không
    el.studio.hidden = true; // ẩn Xưởng
    S.drawing = false; // dừng mọi nét vẽ dở
    syncLock(); // cập nhật khóa cuộn
    if (wasOpen && !silent) showHub(); // quay về Sảnh chính
  } // hết closeStudio

  function setMode(m) { // chuyển giữa tab Tự vẽ và tab Tải ảnh
    S.mode = m === 'upload' ? 'upload' : 'draw'; // chỉ nhận 2 giá trị
    el.paneDraw.hidden = S.mode !== 'draw'; // hiện/ẩn tab vẽ
    el.paneUpload.hidden = S.mode !== 'upload'; // hiện/ẩn tab tải ảnh
    el.tabDraw.setAttribute('aria-selected', String(S.mode === 'draw')); // trạng thái trợ năng
    el.tabUpload.setAttribute('aria-selected', String(S.mode === 'upload')); // trạng thái trợ năng
    el.tabDraw.classList.toggle('on', S.mode === 'draw'); // tô đậm tab đang chọn
    el.tabUpload.classList.toggle('on', S.mode === 'upload'); // tô đậm tab đang chọn
    updateHint(); // cập nhật gợi ý
  } // hết setMode

  function activeSource() { return S.mode === 'draw' ? el.draw : el.upload; } // canvas nguồn của tab đang mở
  function currentInk() { return S.mode === 'draw' ? S.drawInk : !!S.uploadImg; } // tab hiện tại đã có hình chưa

  function updateHint() { // dòng gợi ý dưới khung xem trước
    if (!el.hint) return; // chưa dựng xong
    if (currentInk()) { el.hint.textContent = 'Nhân vật đang đứng trên bãi cỏ — thử bật "Đi bộ" nhé!'; return; } // đã có hình
    el.hint.textContent = S.mode === 'draw' ? '✏️ Hãy vẽ nhân vật ở khung bên cạnh — đây là bản xem trước mờ.' : '🖼️ Hãy chọn một ảnh để xem nhân vật chuyển động.'; // chưa có hình
  } // hết updateHint

  function setStatus(msg, kind) { // hiện thông báo nhỏ dưới nút Lưu
    if (!el.status) return; // chưa dựng xong
    el.status.textContent = msg || ''; // nội dung
    el.status.dataset.kind = kind || ''; // loại: error / ok / warn
  } // hết setStatus

  /* --------------------------- 8a. Tab Tự vẽ --------------------------- */
  function hasInk(cv) { // khung canvas có điểm ảnh nào không trong suốt?
    try { // getImageData có thể ném lỗi
      const d = cv.getContext('2d').getImageData(0, 0, DRAW, DRAW).data; // đọc toàn bộ điểm ảnh
      for (let i = 3; i < d.length; i += 4) { if (d[i] > 8) return true; } // thấy 1 điểm có màu là đủ
    } catch (_) { /* bỏ qua */ } // lỗi thì coi như trống
    return false; // toàn trong suốt
  } // hết hasInk

  function refreshInk() { S.drawInk = hasInk(el.draw); updateHint(); } // cập nhật cờ "đã có nét vẽ" + gợi ý

  function pushUndo() { // chụp lại khung vẽ trước mỗi nét để hoàn tác 1 bước
    S.undo = dctx.getImageData(0, 0, DRAW, DRAW); // lưu ảnh hiện tại
    el.undoBtn.disabled = false; // cho phép bấm Hoàn tác
  } // hết pushUndo

  function doUndo() { // Hoàn tác 1 bước
    if (!S.undo) return; // không có gì để hoàn tác
    dctx.putImageData(S.undo, 0, 0); // trả lại ảnh trước đó
    S.undo = null; // chỉ hoàn tác được 1 bước
    el.undoBtn.disabled = true; // khóa nút
    refreshInk(); // tính lại có nét hay không
  } // hết doUndo

  function doClear() { // Xóa sạch khung vẽ
    pushUndo(); // vẫn cho hoàn tác việc xóa
    dctx.clearRect(0, 0, DRAW, DRAW); // xóa toàn bộ
    refreshInk(); // cập nhật cờ
  } // hết doClear

  function pointOf(e) { // đổi toạ độ con trỏ sang toạ độ khung 256x256
    const r = el.draw.getBoundingClientRect(); // khung hiển thị thật
    return { x: (e.clientX - r.left) * DRAW / r.width, y: (e.clientY - r.top) * DRAW / r.height }; // co giãn về 256
  } // hết pointOf

  function stampLine(a, b) { // vẽ nét mượt từ a đến b
    dctx.save(); // lưu trạng thái
    dctx.lineCap = 'round'; dctx.lineJoin = 'round'; dctx.lineWidth = S.size; // đầu nét tròn, độ dày theo thanh trượt
    dctx.globalCompositeOperation = S.eraser ? 'destination-out' : 'source-over'; // tẩy = xóa điểm ảnh
    dctx.strokeStyle = S.color; dctx.fillStyle = S.color; // màu cọ
    dctx.beginPath(); dctx.moveTo(a.x, a.y); dctx.lineTo(b.x, b.y); dctx.stroke(); // nét nối hai điểm
    dctx.beginPath(); dctx.arc(b.x, b.y, S.size / 2, 0, Math.PI * 2); dctx.fill(); // chấm tròn (bấm 1 lần cũng ra chấm)
    dctx.restore(); // khôi phục trạng thái
  } // hết stampLine

  function paintCell(cx, cy, n) { // tô (hoặc tẩy) một khối n×n ô pixel
    const px = cx * CELL, py = cy * CELL, sz = n * CELL; // đổi từ chỉ số ô sang toạ độ pixel
    if (S.eraser) { dctx.clearRect(px, py, sz, sz); return; } // tẩy: xóa khối
    dctx.fillStyle = S.color; dctx.fillRect(px, py, sz, sz); // vẽ: tô khối
  } // hết paintCell

  function stampCells(a, b) { // vẽ theo ô pixel dọc đoạn a→b (thuật toán Bresenham)
    let x0 = Math.floor(a.x / CELL), y0 = Math.floor(a.y / CELL); // ô bắt đầu
    const x1 = Math.floor(b.x / CELL), y1 = Math.floor(b.y / CELL); // ô kết thúc
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0); // chênh lệch hai trục
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; // hướng bước
    let err = dx - dy; // sai số ban đầu
    const n = Math.max(1, Math.round(S.size / CELL)); // số ô mỗi cạnh của cọ
    const off = Math.floor((n - 1) / 2); // lệch để cọ nằm giữa con trỏ
    while (true) { // đi qua từng ô trên đường thẳng
      paintCell(x0 - off, y0 - off, n); // tô khối n×n
      if (x0 === x1 && y0 === y1) break; // tới đích thì dừng
      const e2 = 2 * err; // sai số nhân đôi
      if (e2 > -dy) { err -= dy; x0 += sx; } // bước theo trục x
      if (e2 < dx) { err += dx; y0 += sy; } // bước theo trục y
    } // hết vòng lặp
  } // hết stampCells

  function stamp(a, b) { if (S.pixel) stampCells(a, b); else stampLine(a, b); } // chọn kiểu vẽ theo chế độ lưới

  function bindDraw() { // gắn sự kiện chuột/cảm ứng cho khung vẽ
    el.draw.addEventListener('pointerdown', function (e) { // bắt đầu một nét
      e.preventDefault(); // chặn cuộn trang trên điện thoại
      try { el.draw.setPointerCapture(e.pointerId); } catch (_) {} // giữ con trỏ khi kéo ra ngoài khung
      pushUndo(); // chụp trước khi vẽ
      S.drawing = true; // đang vẽ
      S.last = pointOf(e); // điểm đầu
      stamp(S.last, S.last); // vẽ chấm đầu tiên
    }); // hết pointerdown
    el.draw.addEventListener('pointermove', function (e) { // đang kéo
      if (!S.drawing) return; // chưa nhấn thì bỏ qua
      e.preventDefault(); // chặn cuộn trang
      const p = pointOf(e); // điểm mới
      stamp(S.last, p); // nối từ điểm cũ
      S.last = p; // nhớ điểm mới
    }); // hết pointermove
    const stop = function () { // kết thúc nét vẽ
      if (!S.drawing) return; // không vẽ thì bỏ qua
      S.drawing = false; // dừng vẽ
      refreshInk(); // cập nhật cờ có nét
    }; // hết stop
    el.draw.addEventListener('pointerup', stop); // nhả chuột/ngón tay
    el.draw.addEventListener('pointercancel', stop); // bị hệ thống ngắt
    el.draw.addEventListener('lostpointercapture', stop); // mất quyền giữ con trỏ
  } // hết bindDraw

  /* ------------------------ 8b. Tab Tải ảnh Anime ------------------------ */
  function renderUpload() { // vẽ ảnh đã tải vào khung 256x256 (có/không cắt tròn)
    uctx.clearRect(0, 0, DRAW, DRAW); // xóa khung cũ
    const img = S.uploadImg; // ảnh nguồn
    el.uploadEmpty.hidden = !!img; // ẩn dòng "chưa có ảnh" khi đã có ảnh
    if (!img) return; // chưa có ảnh thì dừng
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; // kích thước gốc
    uctx.imageSmoothingQuality = 'high'; // phóng/thu chất lượng cao
    if (S.circle) { // cắt khung tròn cho ảnh có nền
      const side = Math.min(iw, ih); // cạnh hình vuông cắt ở giữa
      const sx = (iw - side) / 2, sy = (ih - side) / 2; // góc trên-trái của vùng cắt
      uctx.save(); // lưu trạng thái
      uctx.beginPath(); uctx.arc(DRAW / 2, DRAW / 2, DRAW / 2, 0, Math.PI * 2); uctx.closePath(); uctx.clip(); // vùng cắt hình tròn
      uctx.drawImage(img, sx, sy, side, side, 0, 0, DRAW, DRAW); // vẽ phần ảnh ở giữa
      uctx.restore(); // bỏ vùng cắt
    } else { // giữ nguyên dáng nhân vật (PNG đã tách nền)
      const k = Math.min(DRAW / iw, DRAW / ih); // tỉ lệ vừa khung, không méo
      const w = iw * k, h = ih * k; // kích thước sau khi thu
      uctx.drawImage(img, (DRAW - w) / 2, DRAW - h, w, h); // căn giữa ngang, chân chạm đáy khung
    } // hết nhánh cắt/không cắt
  } // hết renderUpload

  function onFile(e) { // người dùng chọn một file ảnh
    const f = e.target.files && e.target.files[0]; // lấy file đầu tiên
    if (!f) return; // không chọn gì
    const bad = checkImage(f); // kiểm tra định dạng (png/jpg/jpeg/webp) và dung lượng (tối đa 2MB)
    if (bad) { setStatus(bad, 'error'); e.target.value = ''; return; } // sai định dạng hoặc quá nặng thì báo gọn rồi dừng
    const url = URL.createObjectURL(f); // tạo URL tạm để đọc ảnh
    const img = new Image(); // đối tượng ảnh
    img.onload = function () { // đọc xong
      S.uploadImg = img; // nhớ ảnh
      renderUpload(); // vẽ vào khung 256x256
      URL.revokeObjectURL(url); // giải phóng URL tạm
      setStatus('', ''); // xóa thông báo cũ
      updateHint(); // cập nhật gợi ý
    }; // hết onload
    img.onerror = function () { URL.revokeObjectURL(url); setStatus('Không đọc được ảnh này, thử ảnh khác nha.', 'error'); }; // ảnh hỏng
    img.src = url; // bắt đầu đọc
    e.target.value = ''; // cho phép chọn lại đúng file đó lần sau
  } // hết onFile

  /* ------------------------- 8c. Hào quang + Slot ------------------------- */
  function renderPickers() { // vẽ lại nút hào quang và nút slot theo gói hiện tại
    const pro = isPro(); // đang là Pro?
    el.auras.innerHTML = ''; // xóa nút cũ
    AURAS.forEach(function (a) { // mỗi hào quang một nút
      const locked = a.pro && !pro; // khóa nếu là mục Pro mà đang Free
      const b = document.createElement('button'); // tạo nút
      b.type = 'button'; // không submit form
      b.className = 'hs-chip' + (S.aura === a.id ? ' on' : '') + (locked ? ' locked' : ''); // class trạng thái
      b.dataset.aura = a.id; // ghi id để bắt sự kiện
      b.textContent = a.label + (locked ? ' 🔒' : ''); // nhãn (kèm ổ khóa)
      b.setAttribute('aria-pressed', String(S.aura === a.id)); // trạng thái trợ năng
      el.auras.appendChild(b); // thêm vào danh sách
    }); // hết vòng lặp hào quang
    el.slots.innerHTML = ''; // xóa nút slot cũ
    for (let n = 1; n <= PRO_SLOTS; n++) { // tạo 3 nút slot
      const locked = n > FREE_SLOTS && !pro; // slot 2,3 chỉ dành cho Pro
      const saved = readJson(SLOT_KEY + ':' + scope() + ':' + n); // bản đã lưu của slot (nếu có)
      const b = document.createElement('button'); // tạo nút
      b.type = 'button'; // không submit form
      b.className = 'hs-slot' + (S.slot === n ? ' on' : '') + (locked ? ' locked' : ''); // class trạng thái
      b.dataset.slot = String(n); // ghi số slot
      b.setAttribute('aria-pressed', String(S.slot === n)); // trạng thái trợ năng
      if (saved && saved.image) { // slot đã có nhân vật
        const im = document.createElement('img'); // ảnh thu nhỏ
        im.src = saved.image; im.alt = 'Slot ' + n; // nguồn + mô tả
        b.appendChild(im); // đặt vào nút
      } else { // slot còn trống
        const sp = document.createElement('span'); // dấu cộng
        sp.className = 'plus'; sp.textContent = '＋'; // nội dung dấu cộng
        b.appendChild(sp); // đặt vào nút
      } // hết nhánh trống/đã có
      const cap = document.createElement('small'); // dòng chữ nhỏ
      cap.textContent = 'Ô ' + n + (locked ? ' 🔒' : ''); // tên slot
      b.appendChild(cap); // đặt vào nút
      el.slots.appendChild(b); // thêm vào danh sách
    } // hết vòng lặp slot
    el.slotNote.textContent = pro ? '(Pro: 3 ô)' : '(Free: 1 ô)'; // ghi chú số ô theo gói
  } // hết renderPickers

  function pickAura(id) { // bấm chọn một hào quang
    const a = AURAS.find(function (x) { return x.id === id; }); // tìm hào quang
    if (!a) return; // id lạ thì bỏ qua
    if (a.pro && !isPro()) { setStatus('🔒 Hào quang này dành cho Pro 10k.', 'warn'); openProPopup(); return; } // Free bấm mục Pro -> popup nâng cấp
    S.aura = id; // áp dụng hào quang
    renderPickers(); // vẽ lại trạng thái nút
    setStatus('', ''); // xóa cảnh báo cũ
  } // hết pickAura

  function pickSlot(n) { // bấm chọn một slot
    if (n < 1 || n > PRO_SLOTS) return; // ngoài phạm vi
    if (n > FREE_SLOTS && !isPro()) { setStatus('🔒 Free chỉ có 1 ô lưu. Nâng cấp Pro 10k để có 3 ô.', 'warn'); openProPopup(); return; } // Free bấm slot Pro -> popup nâng cấp
    S.slot = n; // áp dụng slot
    renderPickers(); // vẽ lại trạng thái nút
    setStatus('', ''); // xóa cảnh báo cũ
  } // hết pickSlot

  /* ------------------------------ 8d. Lưu ------------------------------ */
  function checkImage(f) { // kiểm tra 1 file/blob ảnh trước khi upload; trả '' nếu ổn, ngược lại trả câu báo lỗi gọn
    if (!f) return 'Chưa có ảnh để tải lên.'; // không có file
    const name = String(f.name || ''); // tên file (Blob từ canvas thì không có tên)
    const ext = name.indexOf('.') > -1 ? name.split('.').pop().toLowerCase() : ''; // đuôi file
    const extOk = !name || ALLOWED_EXT.indexOf(ext) !== -1; // có tên thì đuôi phải nằm trong danh sách cho phép
    const mimeOk = ALLOWED_MIME.indexOf(String(f.type || '').toLowerCase()) !== -1; // kiểu ảnh phải nằm trong danh sách cho phép
    if (!extOk || !mimeOk) return 'Chỉ nhận ảnh PNG, JPG, JPEG hoặc WebP nha.'; // sai định dạng
    if (f.size > MAX_UPLOAD_BYTES) return 'Ảnh nặng quá (tối đa 2MB).'; // quá dung lượng
    return ''; // hợp lệ
  } // hết checkImage

  function canvasToBlob(cv) { // xuất canvas 256x256 thành file PNG (giữ nguyên viền pixel, giữ nền trong suốt)
    return new Promise(function (resolve, reject) { // gói thành Promise để dùng await
      try { cv.toBlob(function (b) { if (b) resolve(b); else reject(new Error('Không xuất được ảnh từ khung vẽ.')); }, 'image/png'); } // toBlob trả file ảnh
      catch (err) { reject(err); } // canvas bị lỗi thì báo ra ngoài
    }); // hết Promise
  } // hết canvasToBlob

  async function uploadToCloudinary(blob) { // upload thẳng từ trình duyệt lên Cloudinary (không đi qua server Render)
    const fd = new FormData(); // dữ liệu form gửi đi
    fd.append('file', blob, 'skin.png'); // file ảnh skin
    fd.append('upload_preset', CLOUD_PRESET); // preset unsigned đã tạo trên Cloudinary
    const res = await fetch(CLOUD_UPLOAD_URL, { method: 'POST', body: fd }); // POST lên Cloudinary (không gửi token đăng nhập của Hân)
    let data = null; // kết quả JSON
    try { data = await res.json(); } catch (_) { data = null; } // đọc JSON (lỗi thì để null)
    if (!res.ok || !data || !data.secure_url || !data.public_id) { // upload không thành công
      const m = data && data.error && data.error.message ? String(data.error.message) : ''; // câu lỗi do Cloudinary trả về
      throw new Error(m || ('mã ' + res.status)); // ném lỗi để saveSkin báo cho người dùng
    } // hết kiểm tra thành công
    return data; // trả {secure_url, public_id, ...}
  } // hết uploadToCloudinary

  async function readError(res) { // đọc câu báo lỗi từ server
    try { // body có thể không phải JSON
      const d = await res.json(); // đọc JSON
      const v = d.detail || d.error || d.message || ''; // các tên trường phổ biến
      return typeof v === 'string' ? v : JSON.stringify(v); // luôn trả chuỗi
    } catch (_) { return ''; } // không đọc được thì trả rỗng
  } // hết readError

  async function saveSkin() { // nút 💾 Lưu nhân vật
    if (S.saving) return; // đang lưu thì chặn bấm đúp
    if (!currentInk()) { setStatus('Chưa có hình để lưu — hãy vẽ hoặc tải ảnh trước nha.', 'error'); return; } // chưa có hình
    if (!isLoggedIn()) { setStatus('Cậu cần đăng nhập để lưu nhân vật.', 'error'); return; } // chưa đăng nhập
    if (!isPro() && (S.slot > FREE_SLOTS || S.aura !== 'none')) { setStatus('🔒 Mục Pro 10k — hãy nâng cấp để lưu kiểu này.', 'warn'); openProPopup(); return; } // Free chọn mục Pro
    S.saving = true; el.save.disabled = true; // khóa nút trong lúc lưu
    try { // bắt mọi lỗi
      setStatus('Đang chuẩn bị ảnh…', ''); // báo tiến độ
      const blob = await canvasToBlob(activeSource()); // xuất canvas 256x256 thành PNG
      const bad = checkImage(blob); // kiểm tra lại định dạng + dung lượng (tối đa 2MB)
      if (bad) { setStatus(bad, 'error'); return; } // vượt giới hạn thì báo gọn rồi dừng
      setStatus('Đang tải ảnh lên Cloudinary…', ''); // báo tiến độ
      let up = null; // kết quả từ Cloudinary
      try { up = await uploadToCloudinary(blob); } // upload trực tiếp từ trình duyệt
      catch (upErr) { setStatus('Tải ảnh lên thất bại: ' + (upErr && upErr.message ? upErr.message : 'lỗi mạng') + '.', 'error'); return; } // lỗi riêng của bước upload
      setStatus('Đang lưu liên kết ảnh…', ''); // báo tiến độ
      const body = JSON.stringify({ slot: S.slot - 1, name: '', skin_url: up.secure_url, skin_public_id: up.public_id, is_circle: S.mode === 'upload' && !!S.circle, aura: S.aura }); // chỉ gửi 2 trường chữ thuần thay cho ảnh base64
      const res = await fetch(apiUrl('/api/skin/save'), { method: 'POST', headers: authHeaders(true), body: body }); // gọi API lưu skin_url + skin_public_id vào user_skins
      if (res.status === 401) { setStatus('Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.', 'error'); return; } // hết phiên
      if (res.status === 402 || res.status === 403) { setStatus('🔒 Tính năng này cần gói Pro 10k.', 'warn'); openProPopup(); return; } // cần nâng cấp
      if (!res.ok) { const m = await readError(res); setStatus('Lưu thất bại' + (m ? ': ' + m : ' (mã ' + res.status + ')'), 'error'); return; } // lỗi khác
      const sc = scope(); // tài khoản hiện tại
      const shown = window.hanSkinRender(up.secure_url); // link nhẹ dùng để vẽ (f_auto,q_auto:good)
      writeJson(SLOT_KEY + ':' + sc + ':' + S.slot, { image: shown, aura: S.aura, at: Date.now() }); // lưu bản sao slot trên máy
      writeJson(ACTIVE_KEY + ':' + sc, { image: shown, aura: S.aura, slot: S.slot }); // đặt làm nhân vật đang dùng
      setHubSkin(shown, S.aura); // cập nhật nhân vật ở Sảnh chính
      try { window.dispatchEvent(new CustomEvent('han:skin:changed', { detail: { image: shown, aura: S.aura, slot: S.slot } })); } catch (_) {} // báo cho Hân Academy & Kho Map cập nhật skin ngay
      renderPickers(); // vẽ lại ảnh thu nhỏ của slot
      setStatus('✅ Đã lưu vào ô ' + S.slot + ' (PNG, ' + (blob.size / 1024).toFixed(1) + 'KB)', 'ok'); // báo thành công
    } catch (err) { // lỗi mạng hoặc lỗi bất ngờ
      setStatus('Không kết nối được máy chủ, thử lại sau nha.', 'error'); // báo lỗi thân thiện
    } finally { // luôn chạy
      S.saving = false; el.save.disabled = false; // mở khóa nút
    } // hết try/catch/finally
  } // hết saveSkin
  /* ============================== 9. CSS ============================== */
  const STYLE_RULES = [ // mỗi phần tử là một luật CSS
    '.hh-overlay,.hs-overlay{position:fixed;inset:0;overflow-y:auto;-webkit-overflow-scrolling:touch;color:#2f2c40;font-family:inherit}', // lớp phủ toàn màn hình
    '.hh-overlay{z-index:9000;background:linear-gradient(160deg,#f3eeff 0%,#eaf6ff 48%,#eafaf0 100%)}', // nền Sảnh chính
    '.hs-overlay{z-index:9100;background:linear-gradient(160deg,#f6f1ff 0%,#eef7ff 55%,#f1fbf4 100%)}', // nền Xưởng (nằm trên Sảnh)
    '.hh-overlay[hidden],.hs-overlay[hidden]{display:none !important}', // thuộc tính hidden luôn thắng
    'html.hh-lock,html.hh-lock body{overflow:hidden !important}', // khóa cuộn trang nền
    '.hh-blob{position:absolute;border-radius:50%;opacity:.62;pointer-events:none}', // đốm màu mờ bằng radial-gradient (0 tốn GPU blur trên máy yếu)
    '.hh-blob.b1{width:380px;height:380px;left:-100px;top:-80px;background:radial-gradient(circle,#d9ccff 0%,rgba(217,204,255,0) 70%)}', // đốm tím
    '.hh-blob.b2{width:420px;height:420px;right:-120px;top:26%;background:radial-gradient(circle,#bfe6ff 0%,rgba(191,230,255,0) 70%)}', // đốm xanh dương
    '.hh-blob.b3{width:360px;height:360px;left:22%;bottom:-140px;background:radial-gradient(circle,#c9f3d6 0%,rgba(201,243,214,0) 70%)}', // đốm xanh lá
    '.hh-wrap{position:relative;z-index:1;width:min(1100px,100%);margin:0 auto;padding:max(18px,env(safe-area-inset-top)) 18px max(28px,env(safe-area-inset-bottom));box-sizing:border-box}', // khung nội dung Sảnh
    '.hh-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:16px}', // hàng tiêu đề
    '.hh-head small{display:block;font-size:.72rem;font-weight:900;letter-spacing:.1em;color:#7465ae}', // dòng nhỏ "SẢNH CHÍNH"
    '.hh-head h2{margin:4px 0 2px;font-size:clamp(1.4rem,4.5vw,2rem);letter-spacing:-.02em}', // lời chào lớn
    '.hh-head p{margin:0;color:#6a6580;font-size:.92rem}', // câu hỏi thân thiện
    '.hh-plan{flex:0 0 auto;padding:7px 13px;border-radius:999px;font-size:.78rem;font-weight:800;color:#5d4fa0;background:rgba(119,99,206,.12);border:1px solid rgba(105,88,178,.18)}', // nhãn gói Free
    '.hh-plan.is-pro{color:#7a4b00;background:linear-gradient(135deg,#fff3cf,#ffe3a1);border-color:rgba(214,158,46,.45)}', // nhãn gói Pro
    '.hh-body{display:grid;grid-template-columns:minmax(260px,380px) 1fr;gap:18px;align-items:start}', // 2 cột: nhân vật | 4 thẻ
    '.hh-stage{position:relative;border-radius:26px;overflow:hidden;background:#fff;border:1px solid rgba(105,88,178,.16);box-shadow:0 18px 44px rgba(70,55,120,.14)}', // khung sân khấu nhân vật
    '.hh-stage canvas{display:block;width:100%;height:clamp(230px,38vw,330px)}', // canvas nhân vật
    '.hh-stage-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:rgba(255,255,255,.94)}', // thanh dưới nhân vật
    '.hh-stage-name{font-weight:800;font-size:.92rem;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}', // tên nhân vật
    '.hh-chip-btn{appearance:none;flex:0 0 auto;min-height:36px;padding:0 12px;border-radius:11px;border:1px solid rgba(105,88,178,.2);background:#fff;color:#5d4fa0;font:inherit;font-size:.8rem;font-weight:800;cursor:pointer}', // nút "Chỉnh sửa"
    '.hh-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}', // lưới 2x2 cho 4 thẻ
    '.hh-card{position:relative;min-height:170px;border-radius:24px;overflow:hidden;border:1px solid rgba(105,88,178,.14);box-shadow:0 12px 30px rgba(70,55,120,.1);transition:transform .18s ease,box-shadow .18s ease}', // thẻ lớn
    '.hh-card:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(70,55,120,.18)}', // nhấc thẻ khi rê chuột
    '.hh-card.c-chat{background:linear-gradient(145deg,#f1ebff,#fff)}', // màu thẻ Chat
    '.hh-card.c-garden{background:linear-gradient(145deg,#e6f8ec,#fff)}', // màu thẻ Vườn
    '.hh-card.c-map{background:linear-gradient(145deg,#e4f3ff,#fff)}', // màu thẻ Thế giới học tập
    '.hh-card.c-studio{background:linear-gradient(145deg,#fff1e0,#fff)}', // màu thẻ Xưởng
    '.hh-card-main{appearance:none;display:flex;flex-direction:column;align-items:flex-start;gap:6px;width:100%;height:100%;min-height:170px;padding:18px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}', // nút phủ kín thẻ
    '.hh-card-main:focus-visible,.hs-btn:focus-visible,.hs-chip:focus-visible,.hs-slot:focus-visible{outline:3px solid #a58bf0;outline-offset:2px}', // viền focus bàn phím
    '.hh-card-icon{font-size:2.3rem;line-height:1}', // biểu tượng lớn
    '.hh-card-main strong{font-size:1.08rem;line-height:1.25}', // tiêu đề thẻ
    '.hh-card-main .d{font-size:.84rem;color:#6a6580;line-height:1.45}', // mô tả thẻ
    '.hh-card-go{margin-top:auto;font-weight:900;color:#7b64d6;font-size:.86rem}', // chữ "Vào ngay"
    '.hh-card-pro{position:absolute;top:12px;right:12px;appearance:none;min-height:32px;padding:0 11px;border:0;border-radius:999px;background:linear-gradient(135deg,#ffe58f,#ffc53d);color:#6b4200;font:inherit;font-size:.74rem;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(214,158,46,.45)}', // nút nhanh Pro 10k
    '.hh-card-acad{position:absolute;top:12px;right:12px;appearance:none;min-height:32px;padding:0 11px;border:0;border-radius:999px;background:linear-gradient(135deg,#6f8f52,#56753d);color:#fffdf7;font:inherit;font-size:.73rem;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(78,108,52,.3)}', // nút vào nhanh Hân Academy
    '.han-hub-nav-btn{appearance:none;border:1px solid rgba(105,88,178,.14);background:linear-gradient(135deg,rgba(255,255,255,.96),rgba(248,246,255,.96));color:var(--text,#302c3f);min-width:44px;height:40px;padding:0 13px;border-radius:13px;display:inline-flex;align-items:center;justify-content:center;gap:7px;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 5px 16px rgba(80,63,125,.06)}', // nút "Sảnh chính" trên thanh tiêu đề
    '.han-hub-nav-btn:hover{border-color:rgba(105,88,178,.28)}', // viền đậm hơn khi rê chuột
    '.hs-wrap{width:min(1100px,100%);margin:0 auto;padding:max(14px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom));box-sizing:border-box}', // khung nội dung Xưởng
    '.hs-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}', // hàng tiêu đề Xưởng
    '.hs-head h2{margin:0;font-size:clamp(1.1rem,3.6vw,1.5rem);text-align:center;flex:1}', // tiêu đề Xưởng
    '.hs-btn{appearance:none;min-height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(105,88,178,.22);background:#fff;color:#5d4fa0;font:inherit;font-size:.84rem;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}', // nút phụ chung
    '.hs-btn:disabled{opacity:.45;cursor:not-allowed}', // nút bị khóa
    '.hs-btn.on{background:#7b64d6;color:#fff;border-color:#7b64d6}', // nút đang bật (tẩy/lưới)
    '.hs-btn-pro{background:linear-gradient(135deg,#ffe58f,#ffc53d);color:#6b4200;border-color:rgba(214,158,46,.5)}', // nút Pro 10k
    '.hs-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px;align-items:start}', // 2 cột: chỉnh sửa | xem trước
    '.hs-card{padding:16px;border-radius:22px;background:rgba(255,255,255,.9);border:1px solid rgba(105,88,178,.14);box-shadow:0 12px 30px rgba(70,55,120,.1)}', // thẻ trắng chứa nội dung
    '.hs-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:14px;background:rgba(119,99,206,.1);margin-bottom:12px}', // thanh tab
    '.hs-tab{appearance:none;min-height:40px;border:0;border-radius:11px;background:transparent;color:#5d4fa0;font:inherit;font-size:.86rem;font-weight:800;cursor:pointer}', // một tab
    '.hs-tab.on{background:#fff;box-shadow:0 4px 12px rgba(80,63,125,.14)}', // tab đang chọn
    '.hs-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px}', // hàng công cụ
    '.hs-tool{display:inline-flex;align-items:center;gap:6px;font-size:.82rem;font-weight:700}', // nhãn công cụ
    '.hs-grow{flex:1;min-width:150px}', // công cụ giãn hết chỗ
    '.hs-grow input[type=range]{flex:1;min-width:80px}', // thanh trượt độ dày
    '.hs-tool input[type=color]{width:42px;height:36px;padding:0;border:1px solid rgba(105,88,178,.25);border-radius:10px;background:#fff;cursor:pointer}', // ô chọn màu
    '.hs-swatches{display:flex;gap:5px;flex-wrap:wrap}', // hàng màu nhanh
    '.hs-sw{width:26px;height:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.2);cursor:pointer;padding:0}', // một ô màu nhanh
    '.hs-check{display:inline-flex;align-items:center;gap:8px;font-size:.84rem;font-weight:700}', // ô tick "Cắt khung tròn"
    '.hs-note{margin:0 0 10px;color:#6a6580;font-size:.8rem;line-height:1.45}', // ghi chú nhỏ
    '.hs-canvas-wrap{position:relative;width:min(100%,420px);aspect-ratio:1/1;margin:0 auto;border-radius:16px;overflow:hidden;border:2px solid rgba(105,88,178,.25);background-color:#fff;background-image:linear-gradient(45deg,#ececf3 25%,transparent 25%,transparent 75%,#ececf3 75%),linear-gradient(45deg,#ececf3 25%,transparent 25%,transparent 75%,#ececf3 75%);background-size:16px 16px;background-position:0 0,8px 8px}', // khung canvas có nền caro báo trong suốt
    '.hs-canvas-wrap canvas{position:absolute;inset:0;width:100%;height:100%}', // canvas phủ kín khung
    '#hsDraw{touch-action:none;cursor:crosshair}', // chặn cuộn khi vẽ bằng ngón tay
    '.hs-grid-ov{position:absolute;inset:0;pointer-events:none;display:none;background-image:linear-gradient(to right,rgba(0,0,0,.16) 1px,transparent 1px),linear-gradient(to bottom,rgba(0,0,0,.16) 1px,transparent 1px);background-size:3.125% 3.125%}', // lưới 32x32
    '.hs-grid-ov.on{display:block}', // bật lưới
    '.hs-empty{position:absolute;inset:0;display:grid;place-items:center;color:#8a8497;font-size:.86rem;font-weight:700;pointer-events:none}', // dòng "Chưa có ảnh"
    '.hs-empty[hidden]{display:none}', // ẩn dòng "Chưa có ảnh"
    '.hs-preview{display:block;width:100%;height:clamp(220px,36vw,300px);border-radius:18px;background:#e8f8e0}', // canvas xem trước hoạt ảnh
    '.hs-hint{margin:8px 0 10px;min-height:1.2em;color:#6a6580;font-size:.8rem;text-align:center}', // gợi ý dưới khung xem trước
    '.hs-toggle{appearance:none;display:inline-flex;align-items:center;gap:10px;min-height:40px;padding:0 14px 0 6px;border-radius:999px;border:1px solid rgba(105,88,178,.22);background:#fff;color:#5d4fa0;font:inherit;font-size:.84rem;font-weight:800;cursor:pointer}', // nút gạt đi bộ
    '.hs-toggle .knob{width:34px;height:22px;border-radius:999px;background:#cfc8e6;position:relative;transition:background .18s ease}', // rãnh của nút gạt
    '.hs-toggle .knob::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .18s ease}', // núm tròn
    '.hs-toggle[aria-pressed=true]{background:#f1ecff;border-color:#7b64d6}', // nền khi bật
    '.hs-toggle[aria-pressed=true] .knob{background:#7b64d6}', // rãnh khi bật
    '.hs-toggle[aria-pressed=true] .knob::after{transform:translateX(12px)}', // núm trượt sang phải
    '.hs-h{margin:16px 0 6px;font-size:1rem}', // tiêu đề mục Pro
    '.hs-label{margin:10px 0 6px;font-size:.78rem;font-weight:900;letter-spacing:.04em;color:#7465ae}', // nhãn nhỏ
    '.hs-label small{font-weight:700;color:#8a8497}', // ghi chú số ô
    '.hs-chips{display:flex;flex-wrap:wrap;gap:8px}', // hàng nút hào quang
    '.hs-chip{appearance:none;min-height:38px;padding:0 13px;border-radius:999px;border:1px solid rgba(105,88,178,.22);background:#fff;color:#4a4558;font:inherit;font-size:.82rem;font-weight:800;cursor:pointer}', // nút hào quang
    '.hs-chip.on{background:#7b64d6;border-color:#7b64d6;color:#fff}', // hào quang đang chọn
    '.hs-chip.locked,.hs-slot.locked{opacity:.6}', // mục Pro bị khóa
    '.hs-slots{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}', // lưới 3 slot
    '.hs-slot{appearance:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:84px;padding:6px;border-radius:14px;border:2px solid rgba(105,88,178,.18);background:#fff;color:#4a4558;font:inherit;cursor:pointer}', // một slot
    '.hs-slot.on{border-color:#7b64d6;background:#f4f0ff}', // slot đang chọn
    '.hs-slot img{width:48px;height:48px;object-fit:contain;image-rendering:auto}', // ảnh thu nhỏ trong slot
    '.hs-slot .plus{font-size:1.6rem;line-height:48px;color:#a69fc4}', // dấu cộng slot trống
    '.hs-slot small{font-size:.72rem;font-weight:800}', // tên slot
    '.hs-save{appearance:none;width:100%;min-height:48px;margin-top:14px;border:0;border-radius:14px;background:linear-gradient(135deg,#7b64d6,#a58bf0);color:#fff;font:inherit;font-size:1rem;font-weight:800;cursor:pointer;box-shadow:0 10px 24px rgba(123,100,214,.35)}', // nút Lưu nhân vật
    '.hs-save:disabled{opacity:.65;cursor:wait}', // nút Lưu khi đang xử lý
    '.hs-status{min-height:1.3em;margin-top:8px;font-size:.84rem;font-weight:700;text-align:center;color:#6a6580}', // dòng thông báo
    '.hs-status[data-kind=error]{color:#b4323f}', // thông báo lỗi
    '.hs-status[data-kind=warn]{color:#a15c00}', // thông báo cảnh báo
    '.hs-status[data-kind=ok]{color:#2f9e63}', // thông báo thành công
    '@media(max-width:900px){.hh-body{grid-template-columns:1fr}.hs-grid{grid-template-columns:1fr}}', // tablet/điện thoại: xếp 1 cột
    '@media(max-width:560px){.hh-cards{grid-template-columns:1fr}.hh-card,.hh-card-main{min-height:118px}.hh-card-icon{font-size:1.9rem}.hh-nav-label{display:none}.hs-head h2{font-size:1rem}}' // điện thoại nhỏ: thẻ xếp dọc, ẩn chữ nút Sảnh
  ]; // hết danh sách CSS

  /* ============================ 10. DỰNG GIAO DIỆN ============================ */
  function cardHtml(cls, go, icon, title, desc, extra) { // dựng HTML một thẻ lớn của Sảnh chính
    return '<div class="hh-card ' + cls + '">' + // khung thẻ
      '<button type="button" class="hh-card-main" data-hub-go="' + go + '">' + // nút chính phủ kín thẻ
      '<span class="hh-card-icon" aria-hidden="true">' + icon + '</span>' + // biểu tượng lớn
      '<strong>' + title + '</strong>' + // tiêu đề
      '<span class="d">' + desc + '</span>' + // mô tả ngắn
      '<span class="hh-card-go">Vào ngay →</span>' + // chữ dẫn
      '</button>' + (extra || '') + '</div>'; // nút phụ (nếu có) rồi đóng thẻ
  } // hết cardHtml

  function hubHtml() { // HTML của Sảnh chính
    return [ // ghép các dòng lại
      '<div class="hh-blob b1"></div><div class="hh-blob b2"></div><div class="hh-blob b3"></div>', // ba đốm màu nền
      '<div class="hh-wrap">', // khung nội dung
      '<header class="hh-head">', // hàng tiêu đề
      '<div><small>🌷 SẢNH CHÍNH</small><h2 id="hhGreet">Chào cậu!</h2><p>Hôm nay cậu muốn đi đâu cùng Hân?</p></div>', // lời chào
      '<span class="hh-plan" id="hhPlan">Gói Free</span>', // nhãn gói
      '</header>', // hết tiêu đề
      '<div class="hh-body">', // lưới 2 cột
      '<section class="hh-stage" aria-label="Nhân vật của bạn">', // sân khấu nhân vật
      '<canvas id="hhStage" aria-label="Nhân vật đang đứng thở"></canvas>', // canvas hoạt ảnh
      '<div class="hh-stage-bar"><span class="hh-stage-name" id="hhStageName">Nhân vật của cậu</span><button type="button" class="hh-chip-btn" data-hub-go="studio">🎨 Chỉnh sửa</button></div>', // tên + nút chỉnh sửa
      '</section>', // hết sân khấu
      '<nav class="hh-cards" aria-label="Chọn nơi muốn đến">', // lưới 4 thẻ
      cardHtml('c-chat', 'chat', '💬', 'Tâm sự cùng Hân AI', 'Mở khung chat với Hân — kể chuyện, hỏi bài, được lắng nghe.'), // thẻ 1
      cardHtml('c-garden', 'garden', '🌿', 'Vườn cây tâm hồn', 'Chăm cây, ghi lại điều nhỏ và dành vài phút yên tĩnh.'), // thẻ 2
      cardHtml('c-map', 'map', '🗺️', 'Thế giới học tập (Map 2D)', 'Vào Hân Academy &amp; Kho Map 2D: đi dạo, học chung, chat bong bóng &amp; lên cấp danh hiệu.', '<button type="button" class="hh-card-acad" data-hub-go="academy">🏫 Hân Academy</button>'), // thẻ 3 + nút nhanh Hân Academy
      cardHtml('c-studio', 'studio', '🎨', 'Xưởng nhân vật &amp; Pro 10k', 'Tự vẽ hoặc tải ảnh anime làm nhân vật, thêm hào quang và lưu nhiều ô.', '<button type="button" class="hh-card-pro" id="hhQuickPro">💎 Pro 10k</button>'), // thẻ 4 + nút nhanh Pro
      '</nav>', // hết lưới thẻ
      '</div>', // hết hh-body
      '</div>' // hết hh-wrap
    ].join(''); // nối thành một chuỗi
  } // hết hubHtml

  function studioHtml() { // HTML của Xưởng nhân vật
    return [ // ghép các dòng lại
      '<div class="hs-wrap">', // khung nội dung
      '<header class="hs-head">', // hàng tiêu đề
      '<button type="button" class="hs-btn" id="hsBack">← Sảnh chính</button>', // nút quay về Sảnh
      '<h2>🎨 Xưởng nhân vật</h2>', // tiêu đề
      '<button type="button" class="hs-btn hs-btn-pro" id="hsPro">💎 Pro 10k</button>', // nút mở popup Pro
      '</header>', // hết tiêu đề
      '<div class="hs-grid">', // lưới 2 cột
      '<section class="hs-card" aria-label="Tạo hình nhân vật">', // thẻ bên trái: tạo hình
      '<div class="hs-tabs" role="tablist">', // thanh tab
      '<button type="button" class="hs-tab on" id="hsTabDraw" role="tab" aria-selected="true">🎨 Tự vẽ</button>', // tab Tự vẽ
      '<button type="button" class="hs-tab" id="hsTabUpload" role="tab" aria-selected="false">🖼️ Tải ảnh Anime / Cá nhân</button>', // tab Tải ảnh
      '</div>', // hết thanh tab
      '<div id="hsPaneDraw">', // nội dung tab Tự vẽ
      '<div class="hs-tools">', // hàng công cụ 1
      '<label class="hs-tool">Màu <input type="color" id="hsColor" value="#7b64d6"></label>', // chọn màu
      '<div class="hs-swatches" id="hsSwatches"></div>', // màu nhanh
      '</div>', // hết hàng 1
      '<div class="hs-tools">', // hàng công cụ 2
      '<label class="hs-tool hs-grow">Nét <input type="range" id="hsSize" min="1" max="40" value="8"><b id="hsSizeVal">8</b></label>', // độ dày nét
      '</div>', // hết hàng 2
      '<div class="hs-tools">', // hàng công cụ 3
      '<button type="button" class="hs-btn" id="hsEraser" aria-pressed="false">🧽 Tẩy</button>', // nút tẩy
      '<button type="button" class="hs-btn" id="hsUndo" disabled>↩️ Hoàn tác</button>', // nút hoàn tác 1 bước
      '<button type="button" class="hs-btn" id="hsClear">🗑️ Xóa sạch</button>', // nút xóa sạch
      '<button type="button" class="hs-btn" id="hsGrid" aria-pressed="false">▦ Lưới Pixel</button>', // nút bật/tắt lưới pixel
      '</div>', // hết hàng 3
      '<div class="hs-canvas-wrap"><canvas id="hsDraw" width="256" height="256" aria-label="Khung vẽ 256x256"></canvas><div class="hs-grid-ov" id="hsGridOv"></div></div>', // khung vẽ + lớp lưới
      '</div>', // hết tab Tự vẽ
      '<div id="hsPaneUpload" hidden>', // nội dung tab Tải ảnh
      '<div class="hs-tools">', // hàng công cụ
      '<button type="button" class="hs-btn" id="hsPick">📁 Chọn ảnh (PNG/JPG/WebP)</button>', // nút chọn file
      '<input type="file" id="hsFile" accept="image/png,image/jpeg,image/webp" hidden>', // ô file ẩn
      '<label class="hs-check"><input type="checkbox" id="hsCircle" checked> Cắt khung tròn (cho ảnh có nền)</label>', // tick cắt tròn
      '</div>', // hết hàng công cụ
      '<p class="hs-note">Ảnh PNG đã tách nền? Bỏ tick ô trên để giữ nguyên dáng nhân vật.</p>', // ghi chú
      '<div class="hs-canvas-wrap"><canvas id="hsUpload" width="256" height="256" aria-label="Ảnh đã tải lên"></canvas><div class="hs-empty" id="hsUploadEmpty">Chưa có ảnh nào</div></div>', // khung ảnh tải lên
      '</div>', // hết tab Tải ảnh
      '</section>', // hết thẻ trái
      '<section class="hs-card" aria-label="Xem trước và tùy chỉnh">', // thẻ bên phải: xem trước + tùy chỉnh
      '<canvas id="hsPreview" class="hs-preview" aria-label="Xem trước nhân vật chuyển động"></canvas>', // canvas xem trước
      '<p class="hs-hint" id="hsHint"></p>', // dòng gợi ý
      '<div class="hs-tools" style="justify-content:center">', // hàng nút xem trước
      '<button type="button" class="hs-toggle" id="hsWalk" aria-pressed="false"><span class="knob"></span>🏃 Thử đi bộ</button>', // nút gạt đi bộ
      '<button type="button" class="hs-btn" id="hsFlip">🔄 Đổi hướng</button>', // nút đổi hướng
      '</div>', // hết hàng nút
      '<h3 class="hs-h">💎 Tùy chỉnh Pro 10k</h3>', // tiêu đề mục Pro
      '<div class="hs-label">HÀO QUANG</div><div class="hs-chips" id="hsAuras"></div>', // danh sách hào quang
      '<div class="hs-label">Ô LƯU NHÂN VẬT <small id="hsSlotNote"></small></div><div class="hs-slots" id="hsSlots"></div>', // danh sách slot
      '<button type="button" class="hs-save" id="hsSave">💾 Lưu nhân vật</button>', // nút Lưu
      '<div class="hs-status" id="hsStatus" role="status" aria-live="polite"></div>', // thông báo
      '</section>', // hết thẻ phải
      '</div>', // hết lưới
      '</div>' // hết khung nội dung
    ].join(''); // nối thành một chuỗi
  } // hết studioHtml

  function buildUi() { // dựng toàn bộ giao diện (chỉ chạy một lần)
    if ($('hanHub')) return; // đã dựng rồi thì thôi
    const st = document.createElement('style'); // thẻ <style>
    st.id = 'hanHubSkinStyle'; st.textContent = STYLE_RULES.join('\n'); // nội dung CSS
    document.head.appendChild(st); // nhúng vào trang
    const hub = document.createElement('div'); // lớp phủ Sảnh chính
    hub.id = 'hanHub'; hub.className = 'hh-overlay'; hub.hidden = true; // id + class + mặc định ẩn
    hub.setAttribute('role', 'dialog'); hub.setAttribute('aria-modal', 'true'); hub.setAttribute('aria-label', 'Sảnh chính'); // trợ năng
    hub.innerHTML = hubHtml(); // đổ HTML tĩnh vào
    document.body.appendChild(hub); // gắn vào trang
    const studio = document.createElement('div'); // lớp phủ Xưởng nhân vật
    studio.id = 'hanSkinStudio'; studio.className = 'hs-overlay'; studio.hidden = true; // id + class + mặc định ẩn
    studio.setAttribute('role', 'dialog'); studio.setAttribute('aria-modal', 'true'); studio.setAttribute('aria-label', 'Xưởng nhân vật'); // trợ năng
    studio.innerHTML = studioHtml(); // đổ HTML tĩnh vào
    document.body.appendChild(studio); // gắn vào trang
    el.hub = hub; el.studio = studio; // nhớ hai lớp phủ
    el.greet = $('hhGreet'); el.stageName = $('hhStageName'); el.stage = $('hhStage'); // phần tử của Sảnh
    el.tabDraw = $('hsTabDraw'); el.tabUpload = $('hsTabUpload'); // hai tab
    el.paneDraw = $('hsPaneDraw'); el.paneUpload = $('hsPaneUpload'); // hai khung nội dung tab
    el.draw = $('hsDraw'); el.upload = $('hsUpload'); el.uploadEmpty = $('hsUploadEmpty'); // các canvas nguồn
    el.undoBtn = $('hsUndo'); el.preview = $('hsPreview'); el.hint = $('hsHint'); // nút hoàn tác + xem trước + gợi ý
    el.auras = $('hsAuras'); el.slots = $('hsSlots'); el.slotNote = $('hsSlotNote'); // danh sách hào quang + slot
    el.save = $('hsSave'); el.status = $('hsStatus'); // nút Lưu + thông báo
    el.walk = $('hsWalk'); el.gridOv = $('hsGridOv'); // nút gạt đi bộ + lớp lưới
    dctx = el.draw.getContext('2d', { willReadFrequently: true }); // ngữ cảnh khung vẽ
    uctx = el.upload.getContext('2d'); // ngữ cảnh khung ảnh tải lên
  } // hết buildUi

  function installTopButton() { // thêm nút "🏠 Sảnh chính" lên thanh tiêu đề
    if ($('hanHubBtn')) return; // đã có rồi thì thôi
    const actions = document.querySelector('.top-actions'); // cụm nút bên phải thanh tiêu đề
    if (!actions) return; // không thấy thanh tiêu đề
    const b = document.createElement('button'); // tạo nút
    b.type = 'button'; b.id = 'hanHubBtn'; b.className = 'han-hub-nav-btn'; // thuộc tính cơ bản
    b.title = 'Về Sảnh chính'; b.setAttribute('aria-label', 'Về Sảnh chính'); // chú thích + trợ năng
    b.innerHTML = '<span aria-hidden="true">🏠</span><span class="hh-nav-label">Sảnh chính</span>'; // biểu tượng + chữ (chữ ẩn trên điện thoại)
    const home = $('homeBtn'); // nút Home cũ
    if (home && home.parentNode === actions) actions.insertBefore(b, home); else actions.insertBefore(b, actions.firstChild); // đặt trước nút Home
    b.addEventListener('click', showHub); // bấm là về Sảnh chính
  } // hết installTopButton

  /* ============================== 11. GẮN SỰ KIỆN ============================== */
  function bindHub() { // sự kiện của Sảnh chính
    el.hub.addEventListener('click', function (e) { // ủy quyền sự kiện cho cả Sảnh
      const t = e.target.closest ? e.target.closest('[data-hub-go]') : null; // tìm nút có data-hub-go
      if (t) { goTo(t.getAttribute('data-hub-go')); return; } // đi tới đích tương ứng
      if (e.target.closest && e.target.closest('#hhQuickPro')) openProPopup(); // nút nhanh Pro 10k
    }); // hết sự kiện click
  } // hết bindHub

  function bindStudio() { // sự kiện của Xưởng nhân vật
    $('hsBack').addEventListener('click', function () { closeStudio(false); }); // ← Sảnh chính
    $('hsPro').addEventListener('click', openProPopup); // 💎 Pro 10k
    el.tabDraw.addEventListener('click', function () { setMode('draw'); }); // chuyển sang tab Tự vẽ
    el.tabUpload.addEventListener('click', function () { setMode('upload'); }); // chuyển sang tab Tải ảnh
    const sw = $('hsSwatches'); // hàng màu nhanh
    SWATCHES.forEach(function (c) { // mỗi màu một nút
      const b = document.createElement('button'); // tạo nút màu
      b.type = 'button'; b.className = 'hs-sw'; b.style.background = c; b.title = c; b.setAttribute('aria-label', 'Màu ' + c); // giao diện nút
      b.addEventListener('click', function () { S.color = c; $('hsColor').value = c; setEraser(false); }); // chọn màu -> tắt tẩy
      sw.appendChild(b); // thêm vào hàng
    }); // hết vòng lặp màu
    $('hsColor').addEventListener('input', function (e) { S.color = e.target.value; setEraser(false); }); // đổi màu bằng bảng màu
    $('hsSize').addEventListener('input', function (e) { S.size = Number(e.target.value) || 8; $('hsSizeVal').textContent = String(S.size); }); // đổi độ dày nét
    $('hsEraser').addEventListener('click', function () { setEraser(!S.eraser); }); // bật/tắt tẩy
    el.undoBtn.addEventListener('click', doUndo); // hoàn tác 1 bước
    $('hsClear').addEventListener('click', doClear); // xóa sạch
    $('hsGrid').addEventListener('click', function () { // bật/tắt lưới pixel
      S.pixel = !S.pixel; // đảo chế độ
      this.setAttribute('aria-pressed', String(S.pixel)); this.classList.toggle('on', S.pixel); // cập nhật nút
      el.gridOv.classList.toggle('on', S.pixel); // hiện/ẩn lưới
    }); // hết sự kiện lưới
    $('hsPick').addEventListener('click', function () { $('hsFile').click(); }); // nút mở hộp chọn file
    $('hsFile').addEventListener('change', onFile); // đã chọn file
    $('hsCircle').addEventListener('change', function (e) { S.circle = !!e.target.checked; renderUpload(); }); // đổi cắt tròn -> vẽ lại
    el.walk.addEventListener('click', function () { S.walking = !S.walking; el.walk.setAttribute('aria-pressed', String(S.walking)); }); // nút gạt đi bộ
    $('hsFlip').addEventListener('click', function () { S.facing = -S.facing; }); // đổi hướng (lật ngang)
    el.auras.addEventListener('click', function (e) { const b = e.target.closest('[data-aura]'); if (b) pickAura(b.dataset.aura); }); // chọn hào quang
    el.slots.addEventListener('click', function (e) { const b = e.target.closest('[data-slot]'); if (b) pickSlot(Number(b.dataset.slot)); }); // chọn slot
    el.save.addEventListener('click', saveSkin); // nút 💾 Lưu nhân vật
    bindDraw(); // sự kiện vẽ trên canvas
  } // hết bindStudio

  function setEraser(on) { // bật/tắt tẩy và cập nhật nút
    S.eraser = !!on; // lưu trạng thái
    const b = $('hsEraser'); // nút tẩy
    b.setAttribute('aria-pressed', String(S.eraser)); b.classList.toggle('on', S.eraser); // đổi giao diện nút
  } // hết setEraser

  /* ===================== 12. THEO DÕI ĐĂNG NHẬP + KHỞI ĐỘNG ===================== */
  function introBlocking() { // intro / landing / cổng đăng nhập còn đang che màn hình?
    return isVisible($('hanCinematicIntro')) || isVisible($('landing')) || isVisible($('authGate')); // một trong ba còn hiện là còn chặn
  } // hết introBlocking

  function watch() { try { watchInner(); } catch (err) { console.error('[hub_and_skin] watch lỗi', err); } } // bọc try/catch để vòng lặp không chết

  function watchInner() { // kiểm tra định kỳ: đăng nhập xong thì tự mở Sảnh chính
    const sc = isLoggedIn() ? scope() : null; // tài khoản hiện tại (null = chưa đăng nhập)
    if (sc !== lastScope) { // đăng nhập / đăng xuất / đổi tài khoản
      lastScope = sc; autoShownFor = null; // cho phép tự mở Sảnh lại
      if (!sc) { hubConfig = null; closeStudio(true); setHubSkin(null, 'none'); updateGreeting(); } else { hubConfig = readHubConfig(); loadActiveSkin(); updateGreeting(); fetchPlan(true); } // đăng xuất thì đóng hết; đăng nhập thì nạp dữ liệu
    } // hết nhánh đổi tài khoản
    if (sc && autoShownFor !== sc && !introBlocking()) { autoShownFor = sc; showHub(); } // đã vào app xong thì mở Sảnh chính một lần
  } // hết watch

  function onKey(e) { // phím tắt
    if (e.key === 'Escape' && el.studio && !el.studio.hidden) { // Esc khi đang ở Xưởng
      const pro = $('hanProModal'); // popup Pro (nếu đang mở thì để nó xử lý)
      if (pro && !pro.hidden) return; // popup Pro đang mở thì bỏ qua
      closeStudio(false); // quay về Sảnh chính
    } // hết nhánh Esc
  } // hết onKey

  function step(name, fn) { // chạy 1 bước khởi động; lỗi thì ghi log và đi tiếp (không làm chết cả file)
    try { fn(); return true; } catch (err) { console.error('[hub_and_skin] lỗi ở bước "' + name + '"', err); return false; } // nuốt lỗi có log
  } // hết step

  function init() { // khởi động mọi thứ
    if (inited) return; // đã chạy rồi thì thôi
    inited = true; // đánh dấu
    exposeApi(); // chắc chắn window.HanHub tồn tại
    const built = step('buildUi', buildUi); // dựng giao diện
    step('installTopButton', installTopButton); // thêm nút 🏠 Sảnh chính
    if (built) { // chỉ gắn sự kiện khi giao diện đã dựng
      step('bindHub', bindHub); // gắn sự kiện Sảnh
      step('bindStudio', bindStudio); // gắn sự kiện Xưởng
      step('setMode', function () { setMode('draw'); }); // mở tab Tự vẽ mặc định
      step('renderUpload', renderUpload); // vẽ khung ảnh trống
      step('renderPickers', renderPickers); // vẽ nút hào quang + slot
    } // hết nhánh built
    step('observePlan', observePlan); // theo dõi thay đổi gói từ app.js
    window.addEventListener('han:account:changed', watch); // app.js báo đổi tài khoản
    window.addEventListener('han:skin:changed', function (e) { // cập nhật nhân vật ở Sảnh ngay khi lưu skin mới
      const d = (e && e.detail) || {}; // dữ liệu sự kiện
      hubConfig = d.config !== undefined ? d.config : readHubConfig(); // ưu tiên config gửi kèm
      if (d.image) setHubSkin(d.image, d.aura || 'none'); // cập nhật hubSprite
      else if (d.aura) hubAura = d.aura; // chỉ đổi hào quang
    }); // hết sự kiện đổi skin
    window.addEventListener('storage', function (e) { if (e.key === TOKEN_KEY) watch(); }); // đăng nhập/đăng xuất ở tab khác
    document.addEventListener('keydown', onKey); // phím tắt Esc
    setInterval(watch, 600); // kiểm tra đăng nhập + intro mỗi 0,6 giây
    watch(); // kiểm tra ngay lần đầu
    exposeApi(); // phơi lại cho chắc (gộp, không mất gì)
    if (wantOpen && el.hub) { wantOpen = false; step('showHub', showHub); } // có người đã đòi mở Sảnh từ trước -> mở ngay
    try { window.dispatchEvent(new CustomEvent('han:hub:ready')); } catch (_) {} // báo cho app_shell.js biết Sảnh đã sẵn sàng
  } // hết init

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init(); // chạy init khi DOM sẵn sàng
})(); // đóng IIFE và chạy ngay
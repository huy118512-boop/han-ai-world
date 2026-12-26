/* =====================================================================
   HÂN — APP SHELL (Đợt 2)
   Chỉ lo đúng 1 việc: chuyển mượt giữa 4 tab chính
   (Academy · Hân AI · Live · Cá nhân), đồng bộ nút active trên PC lẫn
   điện thoại, và gọi resize canvas khi quay lại Hân Academy.
   KHÔNG sửa app.js: các nút trong tab Cá nhân / Live chỉ "bấm hộ"
   nút gốc (data-shell-proxy="idNútGốc") nên logic cũ chạy y nguyên.
   ===================================================================== */
(function () {
  'use strict';

  var TABS = ['academy', 'ai', 'live', 'me'];
  var DEFAULT_TAB = 'academy';
  var current = null;

  /* Lớp Sảnh / Bản đồ 2D do hub_and_skin.js, world_map.js tự tạo và gắn vào <body>.
     Ta không biết chắc tên id nên nhận diện theo tên (hub / academy / world map).
     Đợt 3 có thể gọi thẳng window.HanShell.registerAcademy(phanTu) cho chắc chắn. */
  var ACADEMY_NAME_RE = /hub|academy|world-?map/i;

  var $ = function (id) { return document.getElementById(id); };
  var shell, body = document.body;

  /* ---------------- Gọi hàm theo tên an toàn (vd 'HanHub.open') ---------------- */
  function callByPath(path) {
    var parts = path.split('.'), obj = window, ctx = window;
    for (var i = 0; i < parts.length; i++) {
      if (obj == null) return false;
      ctx = obj; obj = obj[parts[i]];
    }
    if (typeof obj !== 'function') return false;
    try { obj.call(ctx); return true; } catch (e) { console.warn('[app_shell] lỗi khi gọi', path, e); return false; }
  }
  function tryCall(list) { for (var i = 0; i < list.length; i++) if (callByPath(list[i])) return true; return false; }

  /* ---------------- Bấm hộ nút gốc ---------------- */
  function proxyClick(id) {
    var el = $(id);
    if (!el) return false;
    el.click();
    return true;
  }

  /* ---------------- Resize canvas (gọi 2 nhịp để layout kịp ổn định) ---------------- */
  function kickResize() {
    var fire = function () { try { window.dispatchEvent(new Event('resize')); } catch (e) {} };
    requestAnimationFrame(function () { fire(); requestAnimationFrame(fire); });
    setTimeout(fire, 260);
  }

  /* ---- Mục con của Academy: Sảnh / Map 2D / Skin ---- */
  var view = 'hub';
  var CARD_RE = { map: /🗺|map\s*2d|bản đồ|thế giới học/i, skin: /xưởng|skin/i };
  var BACK_RE = /sảnh|quay lại|trở về|đóng|thoát|✕|×|←/i;
  var CLICKABLE = 'button,a,[role="button"],[data-action],[class*="card" i]';

  function labelOf(el) {
    return ((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim();
  }
  function paint() {
    document.querySelectorAll('.shell-tab').forEach(function (btn) {
      var target = btn.getAttribute('data-shell-target');
      var v = btn.getAttribute('data-shell-view');
      var on = current === 'academy' ? v === view : target === current;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }
  function setView(v) { view = v; paint(); }

  // Nghe cú bấm ngay trong Sảnh/Map/Skin để nút trên thanh đổi theo
  function watchAcademyClick(e) {
    var el = e.target.closest(CLICKABLE);
    if (!el || !el.closest('.shell-academy-layer')) return;
    var label = labelOf(el);
    if (!label || label.length > 120) return;
    if (BACK_RE.test(label)) setView('hub');
    else if (CARD_RE.map.test(label)) setView('map');
    else if (CARD_RE.skin.test(label)) setView('skin');
  }
  function findInAcademy(re, visibleOnly) {
    var list = document.querySelectorAll('.shell-academy-layer :is(' + CLICKABLE + ')');
    for (var i = 0; i < list.length; i++) {
      var label = labelOf(list[i]);
      if (visibleOnly && !list[i].getClientRects().length) continue;
      if (label.length <= 120 && re.test(label)) return list[i];
    }
    return null;
  }
  function backToHub() {
    if (view !== 'hub') {
      var back = findInAcademy(BACK_RE, true);
      if (back) back.click();
    }
    setView('hub');
  }
  function openView(name) {
    go('academy');
    if (view === name) return;
    backToHub();
    refreshAcademyLayer();
    var card = findInAcademy(CARD_RE[name], false);
    if (card) { card.click(); setView(name); return; } // bấm hộ đúng thẻ ở Sảnh
    var names = name === 'map' ? ['openWorldMap', 'HanWorldMap.open']
      : ['openSkinStudio', 'openHanSkinStudio', 'HanSkinStudio.open', 'HanHub.openSkinStudio'];
    if (tryCall(names)) setView(name);
    else toast('Sảnh đang tải, cậu thử lại sau chút nhé.');
  }

  /* ================= MỞ SẢNH CHÍNH (window.HanHub.open) ================= */
  var HUB_RETRY_MS = 100, HUB_RETRY_MAX_MS = 3000; // chờ nhẹ: 100ms/lần, tối đa 3 giây
  var hubRetryTimer = 0;

  function isHubTab() { return current === 'academy' && view === 'hub'; }

  function openHubNow() { // gọi thẳng HanHub.open(); true nếu đã mở được
    try {
      if (window.HanHub && typeof window.HanHub.open === 'function') {
        return window.HanHub.open() !== false;
      }
    } catch (e) { console.warn('[app_shell] HanHub.open lỗi', e); }
    return false;
  }

  /* Mở Sảnh ngay; nếu hub_and_skin.js chưa nạp xong thì thử lại mỗi 100ms (tối đa 3 giây) */
  function ensureHubOpen() {
    if (openHubNow()) { clearTimeout(hubRetryTimer); hubRetryTimer = 0; setTimeout(refreshAcademyLayer, 60); return true; }
    if (hubRetryTimer) return false;                  // đã có vòng chờ đang chạy
    var waited = 0;
    (function tick() {
      hubRetryTimer = 0;
      if (!isHubTab()) return;                        // người dùng đã rời tab Sảnh thì thôi
      if (openHubNow()) { setTimeout(refreshAcademyLayer, 60); return; }
      waited += HUB_RETRY_MS;
      if (waited >= HUB_RETRY_MAX_MS) { console.warn('[app_shell] window.HanHub chưa sẵn sàng sau 3 giây'); return; }
      hubRetryTimer = setTimeout(tick, HUB_RETRY_MS);
    })();
    return false;
  }

  /* ---------------- Chuyển tab ---------------- */
  function go(tab, opts) {
    if (TABS.indexOf(tab) < 0) tab = DEFAULT_TAB;
    opts = opts || {};
    if (tab === current && !opts.force) return;
    current = tab;

    shell.setAttribute('data-shell-tab', tab);
    body.setAttribute('data-shell-tab', tab);

    document.querySelectorAll('[data-shell-pane]').forEach(function (pane) {
      pane.classList.toggle('is-active', pane.getAttribute('data-shell-pane') === tab);
    });
    paint();

    if (tab === 'academy') { refreshAcademyLayer(); kickResize(); if (view === 'hub') ensureHubOpen(); }
    if (tab === 'ai') { kickResize(); }
    if (tab === 'me') { syncProfile(); syncProgress(); }

    try { sessionStorage.setItem('han_shell_tab', tab); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('han:shell:tab', { detail: { tab: tab } })); } catch (e) {}
  }

  /* ================= HÂN ACADEMY ================= */
  function isAcademyCandidate(el) {
    if (!el || el.nodeType !== 1 || el.closest('#appShell') || el.classList.contains('modal') || /^(SCRIPT|STYLE|LINK)$/.test(el.tagName)) return false;
    if (el.classList.contains('shell-academy-layer')) return true;
    var name = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '');
    if (!ACADEMY_NAME_RE.test(name)) return false;
    var pos = getComputedStyle(el).position;
    return pos === 'fixed' || pos === 'absolute';
  }
  function markAcademy(el) {
    if (!el.classList.contains('shell-academy-layer')) el.classList.add('shell-academy-layer');
  }
  function academyVisible() {
    var layers = document.querySelectorAll('.shell-academy-layer');
    for (var i = 0; i < layers.length; i++) {
      var cs = getComputedStyle(layers[i]);
      if (cs.display !== 'none' && layers[i].getClientRects().length) return true;
    }
    return false;
  }
  function refreshAcademyLayer() {
    Array.prototype.forEach.call(body.children, function (el) { if (isAcademyCandidate(el)) markAcademy(el); });
    shell.classList.toggle('has-academy-layer', academyVisible());
    liftJoysticks();
  }
  function openAcademy() {
    var ok = openHubNow() || tryCall(['HanShellAcademyOpen', 'openHanHub', 'openHub', 'hanHub.open',
      'openHanAcademy', 'HanAcademy.open', 'openWorldMap', 'HanWorldMap.open']);
    if (!ok) ensureHubOpen();
    setTimeout(refreshAcademyLayer, 120);
    return ok;
  }

  /* Joystick gắn vào body với position:fixed → đẩy lên trên thanh đáy (CSS .shell-lift) */
  function liftJoysticks() {
    document.querySelectorAll('[id*="joystick" i],[class*="joystick" i]').forEach(function (el) {
      if (el.closest('.shell-academy-layer')) return; // nằm trong Sảnh đã được dời sẵn
      if (getComputedStyle(el).position === 'fixed') el.classList.add('shell-lift');
    });
  }

  /* ================= LIVE ================= */
  function liveOn() {
    var b = $('liveModeBtn');
    return body.classList.contains('live-active') ||
      (b && (b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on')));
  }
  var lastLive = false;
  function syncLive() {
    var on = !!liveOn();
    var st = $('shellLiveState'), txt = $('shellLiveStateText'), btn = $('shellLiveStartBtn');
    if (st) st.classList.toggle('is-on', on);
    if (txt) txt.textContent = on ? 'Đang trong Phiên Live' : 'Chưa bắt đầu';
    if (btn) btn.textContent = on ? 'Kết thúc Phiên Live' : 'Bắt đầu Phiên Live';
    document.querySelectorAll('[data-shell-target="live"]').forEach(function (b) { b.classList.toggle('has-live', on); });
    // Phiên Live vừa bật (từ bất kỳ đâu) → chuyển sang tab Live để thấy lớp phủ
    if (on && !lastLive && current !== 'live') go('live');
    lastLive = on;
  }

  /* ================= CÁ NHÂN ================= */
  function text(id) { var el = $(id); return el ? (el.textContent || '').trim() : ''; }
  function isHidden(el) { return !el || el.hidden || el.hasAttribute('hidden') || getComputedStyle(el).display === 'none'; }

  function syncProfile() {
    var auth = window.getHanAuthState ? window.getHanAuthState() : { user: null, restoring: false };
    var guest = !auth.user;
    if ($('shellMeLoginBtn')) $('shellMeLoginBtn').hidden = !guest;
    if ($('shellMeLogoutBtn')) $('shellMeLogoutBtn').hidden = guest;
    if (guest) { // Chế độ Khách: không đọc tên/avatar cũ
      if ($('shellMeName')) $('shellMeName').textContent = auth.restoring ? 'Đang khôi phục phiên…' : 'Khách · Học thử';
      if ($('shellMeUser')) $('shellMeUser').textContent = 'Chưa đăng nhập';
      if ($('shellMeAvatar')) { $('shellMeAvatar').style.backgroundImage = ''; $('shellMeAvatar').textContent = 'H'; }
      if ($('shellMePlan')) { $('shellMePlan').textContent = ''; $('shellMePlan').classList.remove('is-pro'); }
      if ($('shellProRow')) $('shellProRow').hidden = false; // Khách vẫn thấy mục Pro, bấm vào sẽ mời đăng nhập
      document.querySelectorAll('[data-shell-admin]').forEach(function (el) { el.hidden = true; });
      return;
    }
    var name = text('accountMenuDisplayName'), user = text('accountMenuUsername');
    // Menu gốc chưa kịp điền thì lấy từ tài khoản đang đăng nhập
    if (!name || name === 'Tài khoản') name = auth.user.display_name || auth.user.username;
    if (!user || user === '@username') user = '@' + auth.user.username;
    if ($('shellMeName') && name) $('shellMeName').textContent = name;
    if ($('shellMeUser') && user) $('shellMeUser').textContent = user;

    // Ảnh đại diện: chép từ avatar lớn trong menu tài khoản (app.js đang cập nhật nó)
    var src = $('accountMenuAvatarLarge'), dst = $('shellMeAvatar');
    if (src && dst) {
      var img = src.querySelector('img');
      var bg = src.style.backgroundImage || getComputedStyle(src).backgroundImage;
      if (img && img.src) { dst.style.backgroundImage = 'url("' + img.src + '")'; dst.textContent = ''; }
      else if (bg && bg !== 'none' && /url\(/.test(bg)) { dst.style.backgroundImage = bg; dst.textContent = ''; }
      else { dst.style.backgroundImage = ''; dst.textContent = (src.textContent || 'H').trim().slice(0, 2) || 'H'; }
    }

    // Gói: lấy chữ từ huy hiệu gói của Pro 10k
    var badge = $('hanPlanBadge'), plan = $('shellMePlan');
    if (plan) {
      var show = badge && !isHidden($('hanPlanRow'));
      plan.textContent = show ? (badge.textContent || '').trim() : '';
      plan.classList.toggle('is-pro', !!(badge && badge.classList.contains('is-pro')));
    }
    var up = $('hanUpgradeBtn'), row = $('shellProRow');
    if (row) {
      row.hidden = !up || up.hasAttribute('hidden');
      var lbl = text('hanUpgradeLabel');
      if (lbl) row.querySelector('strong').textContent = lbl;
    }

    // Admin: chỉ hiện khi nút "Duyệt đơn" (Pro 10k chỉ mở cho admin) đang hiện
    var orders = $('hanAdminOrdersBtn');
    var isAdmin = !!(orders && !orders.hasAttribute('hidden'));
    document.querySelectorAll('[data-shell-admin]').forEach(function (el) { el.hidden = !isAdmin; });
  }

  /* Danh hiệu 21 cấp / EXP.
     Nhận dữ liệu qua 1 trong 3 đường (để Đợt 3 nối thẳng):
       - window.HanShell.setProgress({level, title, exp, expNext})
       - sự kiện window 'han:progress' với detail như trên
       - window.HanAcademy.getProgress() nếu han_academy.js có sẵn hàm này */
  var progress = null;
  function setProgress(p) {
    if (!p || typeof p !== 'object') return;
    progress = p; syncProgress();
  }
  function syncProgress() {
    if (!progress) {
      try {
        if (window.HanAcademy && typeof window.HanAcademy.getProgress === 'function') progress = window.HanAcademy.getProgress();
      } catch (e) {}
    }
    if (!progress) return;
    var lv = Number(progress.level) || 0, exp = Number(progress.exp) || 0, next = Number(progress.expNext) || 0;
    var pct = next > 0 ? Math.max(0, Math.min(100, Math.round(exp / next * 100))) : (lv >= 21 ? 100 : 0);
    if ($('shellRankTitle') && progress.title) $('shellRankTitle').textContent = progress.title;
    if ($('shellRankLevel')) $('shellRankLevel').textContent = 'Cấp ' + (lv || '—') + ' / 21';
    if ($('shellExpFill')) $('shellExpFill').style.width = pct + '%';
    if ($('shellExpBar')) $('shellExpBar').setAttribute('aria-valuenow', String(pct));
    if ($('shellExpText')) {
      $('shellExpText').textContent = lv >= 21 ? 'Cậu đã đạt danh hiệu cao nhất rồi.'
        : (next > 0 ? exp + ' / ' + next + ' EXP để lên cấp tiếp theo' : 'Học ở Hân Academy để tích EXP và lên danh hiệu.');
    }
  }

  function openSkinStudio() { openView('skin'); }

  /* Vườn cây: dùng nút Vườn mà script vườn đã tạo sẵn → giữ nguyên toàn bộ logic web/garden/ */
  function openGarden() {
    if (proxyClick('hanGardenNavBtn') || proxyClick('hanGardenNoticeBtn')) return;
    location.href = './garden/index.html';
  }

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  /* Nhận diện nút "Mở Sảnh" của khung chờ dự phòng (không biết chắc id nên nhận theo nhiều dấu hiệu) */
  var HUB_BTN_SELECTOR = '[data-shell-action="academy-open"],[data-hub-open],#shellAcademyOpenBtn,#shellHubOpenBtn,#hanHubOpenBtn';
  var HUB_BTN_LABEL_RE = /^\W*(🏠\s*)?mở\s+sảnh(\s+chính)?\W*$/i;
  function isHubFallbackBtn(target) {
    if (!target || !target.closest) return false;
    if (target.closest('.shell-tab')) return false;                 // nút tab trên thanh điều hướng đã có xử lý riêng
    if (target.closest(HUB_BTN_SELECTOR)) return true;
    var b = target.closest('button,a,[role="button"]');
    return !!(b && b.closest('#appShell') && HUB_BTN_LABEL_RE.test((b.textContent || '').trim()));
  }

  /* Khi Xưởng Skin (#skin-studio-modal) đóng mà đang ở tab Sảnh → mở lại Sảnh, không để lộ khung chờ trắng */
  var skinWasOpen = false, skinObs = null, skinNode = null;
  function skinModalOpen(m) {
    if (!m || !m.isConnected) return false;
    if (m.hidden || m.hasAttribute('hidden') || m.getAttribute('aria-hidden') === 'true') return false;
    var cs = getComputedStyle(m);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && m.getClientRects().length > 0;
  }
  function checkSkinModal() {
    var m = $('skin-studio-modal');
    var open = skinModalOpen(m);
    if (m && m !== skinNode) { // modal vừa xuất hiện hoặc được tạo lại → gắn lại bộ theo dõi
      if (skinObs) skinObs.disconnect();
      skinNode = m;
      skinObs = new MutationObserver(checkSkinModal);
      skinObs.observe(m, { attributes: true, attributeFilter: ['hidden', 'class', 'style', 'aria-hidden', 'open'] });
    }
    if (skinWasOpen && !open && isHubTab()) { // vừa đóng Xưởng Skin
      setTimeout(function () { if (isHubTab()) ensureHubOpen(); }, 0);
    }
    skinWasOpen = open;
  }

  /* ================= GẮN SỰ KIỆN ================= */
  function bind() {
    document.addEventListener('click', function (e) {
      // Nút "Mở Sảnh" trên khung chờ dự phòng → gọi thẳng window.HanHub.open()
      if (isHubFallbackBtn(e.target)) {
        e.preventDefault();
        go('academy'); setView('hub');
        if (!ensureHubOpen()) toast('Sảnh đang tải, cậu đợi chút nhé.');
        return;
      }

      var viewBtn = e.target.closest('.shell-tab[data-shell-view]');
      if (viewBtn) {
        var v = viewBtn.getAttribute('data-shell-view');
        if (v === 'map' || v === 'skin') { openView(v); return; }
        if (v === 'hub') { go('academy'); backToHub(); ensureHubOpen(); return; } // bấm tab Sảnh → luôn mở Sảnh
      }

      var tabBtn = e.target.closest('[data-shell-target]');
      if (tabBtn) {
        var t = tabBtn.getAttribute('data-shell-target');
        go(t);
        if (t === 'academy' && view === 'hub') ensureHubOpen(); // bấm lại tab Academy đang ở Sảnh cũng mở lại Sảnh
        return;
      }

      var proxy = e.target.closest('[data-shell-proxy]');
      if (proxy) {
        var id = proxy.getAttribute('data-shell-proxy');
        if (!proxyClick(id)) toast('Tính năng này chưa sẵn sàng, cậu thử lại sau nhé.');
        return;
      }

      var act = e.target.closest('[data-shell-action]');
      if (act) {
        var a = act.getAttribute('data-shell-action');
        if (a === 'skin') openSkinStudio();
        else if (a === 'garden') openGarden();
        else if (a === 'academy-open') { go('academy'); setView('hub'); if (!ensureHubOpen()) toast('Sảnh đang tải, cậu đợi chút nhé.'); }
      }
    });

    document.addEventListener('click', watchAcademyClick, true);

    // Bàn phím: Alt + 1..4 để chuyển tab nhanh trên PC
    document.addEventListener('keydown', function (e) {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      var i = ['1', '2', '3', '4'].indexOf(e.key);
      if (i >= 0) { e.preventDefault(); go(TABS[i]); }
    });

    // Theo dõi: Live bật/tắt, thông tin tài khoản đổi, Sảnh 2D được thêm vào body
    var liveBtn = $('liveModeBtn');
    if (liveBtn) new MutationObserver(syncLive).observe(liveBtn, { attributes: true, attributeFilter: ['aria-pressed', 'class'] });
    new MutationObserver(syncLive).observe(body, { attributes: true, attributeFilter: ['class'] });

    var watchIds = ['accountMenuDisplayName', 'accountMenuUsername', 'accountMenuAvatarLarge', 'hanPlanRow',
      'hanPlanBadge', 'hanUpgradeBtn', 'hanUpgradeLabel', 'hanAdminOrdersBtn'];
    var profObs = new MutationObserver(function () { if (current === 'me') syncProfile(); });
    watchIds.forEach(function (id) {
      var el = $(id);
      if (el) profObs.observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
    });

    var pending = false;
    new MutationObserver(function () {
      if (pending) return; pending = true;
      requestAnimationFrame(function () { pending = false; refreshAcademyLayer(); });
    }).observe(body, { childList: true, subtree: false, attributes: false });
    // Sảnh có thể tự ẩn/hiện bằng class/style → kiểm tra lại nhẹ nhàng mỗi 1.5 giây khi đang ở Academy
    setInterval(function () { if (current === 'academy') refreshAcademyLayer(); }, 1500);

    window.addEventListener('han:auth:ui', syncProfile); // Đăng nhập/đăng xuất → vẽ lại tab Cá nhân
    window.addEventListener('han:hub:ready', function () { if (isHubTab()) ensureHubOpen(); }); // hub_and_skin.js nạp xong → mở Sảnh ngay

    // Theo dõi Xưởng Skin đóng lại (modal nằm trong body: thêm/xoá/ẩn đều bắt được)
    new MutationObserver(checkSkinModal).observe(body, { childList: true });
    checkSkinModal();
    window.addEventListener('han:progress', function (e) { setProgress(e && e.detail); });
  }

  /* ================= KHỞI ĐỘNG ================= */
  function init() {
    shell = $('appShell');
    if (!shell) return;
    bind();
    body.classList.add('shell-ready');
    go(DEFAULT_TAB, { force: true });  // Vào app luôn mở Hân Academy (go() đã gọi ensureHubOpen khi ở view Sảnh)
    syncLive(); syncProfile();
    ensureHubOpen();                   // Khách hay đã đăng nhập đều mở Sảnh ngay; nếu hub_and_skin.js chưa nạp thì chờ 100ms/lần tối đa 3 giây
    // Script khác nạp xong (hub, world map) thì soát lại lớp Sảnh
    window.addEventListener('load', function () { refreshAcademyLayer(); kickResize(); if (isHubTab()) ensureHubOpen(); });
  }

  // API nhỏ cho các script khác (và Đợt 3)
  window.HanShell = {
    go: go,
    current: function () { return current; },
    registerAcademy: function (el) { if (el) { markAcademy(el); refreshAcademyLayer(); } },
    setProgress: setProgress,
    openHub: ensureHubOpen
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
/* Hòm thư + Kết bạn Hân. Module độc lập, chỉ chạm vào phần giao diện của chính nó. */
(function () { // Bọc toàn bộ code trong một hàm tự chạy để biến không bị lẫn với file khác
  'use strict'; // Bật chế độ nghiêm ngặt: JavaScript báo lỗi sớm khi viết sai

  // ====== 1. DỮ LIỆU DÙNG CHUNG ======

  const TOKEN_KEY = 'giahan_auth_token_v1'; // Tên ô nhớ trong trình duyệt chứa mã đăng nhập
  const CONTEXT_KEY = 'han_social_context_friend'; // Tên ô nhớ chứa bạn bè được cho Hân dùng ngữ cảnh
  const state = { // Hộp chứa trạng thái hiện tại của cửa sổ Hòm thư
    tab: 'search', // Tab đang mở (mặc định là Tìm người)
    selectedFriend: '', // Bạn bè đang được chọn để chỉnh quyền
    friends: [], // Danh sách bạn bè
    incoming: [], // Lời mời kết bạn gửi đến mình
    outgoing: [], // Lời mời mình đã gửi đi
    inbox: [], // Thư đến
    sent: [], // Thư đã gửi
    searchResults: [] // Kết quả tìm người
  }; // Hết hộp state

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }; // Bảng đổi ký tự nguy hiểm thành mã an toàn

  const $ = selector => document.querySelector(selector); // Viết tắt: $('#id') là tìm phần tử trên trang

  // ====== 2. HÀM TIỆN ÍCH ======

  function token() { // Hàm lấy mã đăng nhập
    return localStorage.getItem(TOKEN_KEY) || ''; // Đọc mã từ ô nhớ, không có thì trả về chuỗi rỗng
  } // Hết hàm token

  async function api(path, opts = {}) { // Hàm gọi server, path là đuôi địa chỉ, opts là tùy chọn gửi
    const headers = new Headers(opts.headers || {}); // Tạo bộ tiêu đề gửi kèm request
    if (token()) headers.set('Authorization', 'Bearer ' + token()); // Nếu đã đăng nhập thì gắn mã đăng nhập vào tiêu đề
    if (opts.body && typeof opts.body === 'string' && !headers.has('Content-Type')) { // Nếu gửi dữ liệu dạng chữ mà chưa khai báo loại
      headers.set('Content-Type', 'application/json'); // Khai báo đó là dữ liệu JSON
    } // Hết if
    const apiBase = String(window.__giaHanApiBase || '').replace(/\/+$/, ''); // Lấy địa chỉ backend do app.js khai báo (Render khi chạy trên workers.dev)
    const r = await fetch(apiBase + '/api/social' + path, { ...opts, headers, credentials: 'same-origin' }); // Gửi request tới đúng backend và chờ trả lời
    const d = await r.json().catch(() => ({})); // Đọc nội dung JSON, nếu lỗi thì dùng đối tượng rỗng
    if (!r.ok) throw new Error(d.detail || `HTTP ${r.status}`); // Server báo lỗi thì ném lỗi kèm lời giải thích
    return d; // Trả dữ liệu về cho nơi gọi
  } // Hết hàm api

  function esc(v) { // Hàm làm sạch chữ trước khi chèn vào HTML (chống chèn mã độc)
    return String(v ?? '').replace(/[&<>'"]/g, m => ESC_MAP[m]); // Đổi từng ký tự nguy hiểm theo bảng ESC_MAP
  } // Hết hàm esc

  function avatar(p) { // Hàm tạo ảnh đại diện của một người
    if (p?.avatar_data_url) { // Nếu người đó có ảnh đại diện
      return '<span class="han-social-avatar"><img src="' + esc(p.avatar_data_url) + '" alt=""></span>'; // Trả về thẻ ảnh
    } // Hết if
    const chuCai = (p?.display_name || p?.username || '?').slice(0, 1).toUpperCase(); // Không có ảnh thì lấy chữ cái đầu của tên, viết hoa
    return '<span class="han-social-avatar">' + esc(chuCai) + '</span>'; // Trả về vòng tròn chứa chữ cái đó
  } // Hết hàm avatar

  function setStatus(msg) { // Hàm hiện một dòng thông báo nhỏ
    const el = $('#hanSocialStatus'); // Tìm ô thông báo trên trang
    if (el) el.textContent = msg; // Có ô đó thì ghi thông báo vào
  } // Hết hàm setStatus

  // ====== 3. NÚT MỞ VÀ KHUNG GIAO DIỆN ======

  function ensureButton() { // Hàm đảm bảo có nút "Hòm thư & Bạn bè" trong menu tài khoản
    const menu = $('#accountMenu'); // Tìm menu tài khoản
    if (!menu) return; // Không có menu thì dừng
    const existing = $('#hanSocialButton'); // Tìm nút đã có sẵn trong index.html
    if (existing) { // Nếu nút đã có
      if (!existing.dataset.hanBound) { // Nếu chưa gắn sự kiện click
        existing.dataset.hanBound = '1'; // Đánh dấu đã gắn, để không gắn hai lần
        existing.addEventListener('click', () => { // Khi bấm vào nút
          menu.classList.remove('open'); // Đóng menu tài khoản
          open(); // Mở cửa sổ Hòm thư
        }); // Hết sự kiện click
      } // Hết if chưa gắn
      return; // Xong, không cần tạo nút mới
    } // Hết if nút có sẵn
    const btn = document.createElement('button'); // Chưa có thì tạo nút mới
    btn.type = 'button'; // Đặt loại nút thường
    btn.className = 'account-menu-item'; // Cho giống các mục khác trong menu
    btn.id = 'hanSocialButton'; // Đặt id để tìm lại về sau
    btn.innerHTML = '<span>📮</span><span>Hòm thư & Bạn bè</span><b>›</b><span id="hanSocialBadge">0</span>'; // Nội dung nút: biểu tượng, chữ, mũi tên và số thư chưa đọc
    const settings = $('#accountMenuSettingsBtn'); // Tìm nút Cài đặt trong menu
    if (settings) settings.insertAdjacentElement('afterend', btn); // Chèn nút mới ngay sau nút Cài đặt
    btn.addEventListener('click', () => { // Khi bấm vào nút mới
      menu.classList.remove('open'); // Đóng menu tài khoản
      open(); // Mở cửa sổ Hòm thư
    }); // Hết sự kiện click
  } // Hết hàm ensureButton

  function ensureUI() { // Hàm đảm bảo khung cửa sổ Hòm thư đã được tạo
    if ($('#hanSocialOverlay')) return; // Đã tạo rồi thì không tạo lại
    const o = document.createElement('div'); // Tạo lớp phủ toàn màn hình
    o.id = 'hanSocialOverlay'; // Đặt id cho lớp phủ
    o.className = 'han-social-overlay'; // Gán class để có kiểu dáng
    o.innerHTML = [ // Ghép các mảnh HTML của cửa sổ lại với nhau
      '<div class="han-social-panel" role="dialog" aria-modal="true" aria-labelledby="hanSocialTitle">', // Khung cửa sổ chính
      '<div class="han-social-head">', // Phần đầu cửa sổ
      '<div>', // Nhóm tiêu đề và mô tả
      '<div class="han-social-title" id="hanSocialTitle">📮 Hòm thư & Bạn bè</div>', // Tiêu đề
      '<div class="han-social-sub">Kết nối với nhau bằng quyền chia sẻ rõ ràng — dữ liệu riêng tư mặc định không chia sẻ.</div>', // Dòng mô tả
      '</div>', // Hết nhóm tiêu đề
      '<button class="han-social-close" id="hanSocialClose" type="button">×</button>', // Nút đóng
      '</div>', // Hết phần đầu
      '<div class="han-social-tabs" id="hanSocialTabs"></div>', // Chỗ chứa các tab
      '<div class="han-social-body" id="hanSocialBody"></div>', // Chỗ chứa nội dung từng tab
      '</div>' // Hết khung cửa sổ
    ].join(''); // Nối tất cả mảnh thành một chuỗi HTML
    document.body.appendChild(o); // Đưa lớp phủ vào trang
    $('#hanSocialClose').onclick = close; // Bấm nút × thì đóng cửa sổ
    o.addEventListener('click', e => { // Khi bấm vào lớp phủ
      if (e.target === o) close(); // Chỉ đóng nếu bấm đúng vùng nền bên ngoài khung
    }); // Hết sự kiện click nền
    const dsTab = [ // Danh sách các tab: [mã tab, chữ hiển thị]
      ['search', '🔍 Tìm người'], // Tab tìm người
      ['friends', '👥 Bạn bè'], // Tab bạn bè
      ['requests', '📨 Lời mời'], // Tab lời mời
      ['inbox', '📥 Thư đến'], // Tab thư đến
      ['sent', '📤 Đã gửi'], // Tab thư đã gửi
      ['privacy', '🔐 Quyền riêng tư'] // Tab quyền riêng tư
    ]; // Hết danh sách tab
    $('#hanSocialTabs').innerHTML = dsTab.map(([id, chu]) => // Biến mỗi tab thành một nút bấm
      '<button type="button" class="han-social-tab" data-tab="' + id + '">' + chu + '</button>' // HTML của một nút tab
    ).join(''); // Nối các nút lại và đưa vào thanh tab
    $('#hanSocialTabs').querySelectorAll('[data-tab]').forEach(b => { // Với từng nút tab
      b.onclick = () => { // Khi bấm vào nút
        state.tab = b.dataset.tab; // Ghi nhớ tab được chọn
        renderTab(); // Vẽ lại nội dung theo tab đó
      }; // Hết sự kiện click
    }); // Hết vòng lặp các nút tab
  } // Hết hàm ensureUI

  function open() { // Hàm mở cửa sổ Hòm thư
    ensureUI(); // Đảm bảo khung đã được tạo
    $('#hanSocialOverlay').classList.add('open'); // Cho cửa sổ hiện ra
    loadAll().then(renderTab).catch(e => setStatus(e.message)); // Tải dữ liệu xong thì vẽ tab, lỗi thì báo
  } // Hết hàm open

  function close() { // Hàm đóng cửa sổ Hòm thư
    const o = $('#hanSocialOverlay'); // Tìm lớp phủ
    if (o) o.classList.remove('open'); // Có thì cho ẩn đi
  } // Hết hàm close

  // ====== 4. TẢI DỮ LIỆU VÀ VẼ TAB ======

  async function loadAll() { // Hàm tải toàn bộ dữ liệu từ server
    const [f, r, i, s] = await Promise.all([ // Gửi 4 request cùng lúc cho nhanh
      api('/friends'), // Lấy danh sách bạn bè
      api('/requests'), // Lấy lời mời kết bạn
      api('/letters/inbox'), // Lấy thư đến
      api('/letters/sent') // Lấy thư đã gửi
    ]); // Hết 4 request
    state.friends = f.friends || []; // Lưu bạn bè (không có thì mảng rỗng)
    state.incoming = r.incoming || []; // Lưu lời mời đến
    state.outgoing = r.outgoing || []; // Lưu lời mời đã gửi
    state.inbox = i.letters || []; // Lưu thư đến
    state.sent = s.letters || []; // Lưu thư đã gửi
    const badge = document.getElementById('hanSocialBadge'); // Tìm số đỏ báo thư chưa đọc
    const chuaDoc = state.inbox.filter(x => !x.read_at).length; // Đếm số thư chưa đọc
    if (badge) { // Nếu có ô số đó
      badge.textContent = String(chuaDoc); // Ghi số thư chưa đọc vào
      badge.style.display = chuaDoc ? 'grid' : 'none'; // Có thư chưa đọc thì hiện, không thì ẩn
    } // Hết if badge
  } // Hết hàm loadAll

  function renderTab() { // Hàm vẽ nội dung theo tab đang chọn
    ensureUI(); // Đảm bảo khung đã có
    $('#hanSocialTabs').querySelectorAll('[data-tab]').forEach(b => { // Với từng nút tab
      b.classList.toggle('active', b.dataset.tab === state.tab); // Chỉ nút của tab đang chọn được tô sáng
    }); // Hết vòng lặp
    const b = $('#hanSocialBody'); // Tìm vùng nội dung
    if (!b) return; // Không có thì dừng
    if (state.tab === 'search') renderSearch(b); // Tab Tìm người
    else if (state.tab === 'friends') renderFriends(b); // Tab Bạn bè
    else if (state.tab === 'requests') renderRequests(b); // Tab Lời mời
    else if (state.tab === 'inbox') renderInbox(b, false); // Tab Thư đến
    else if (state.tab === 'sent') renderInbox(b, true); // Tab Thư đã gửi
    else renderPrivacy(b); // Còn lại là tab Quyền riêng tư
  } // Hết hàm renderTab

  // ====== 5. TAB TÌM NGƯỜI ======

  function renderSearch(b) { // Hàm vẽ tab Tìm người
    b.innerHTML = [ // Ghép HTML của tab
      '<div class="han-social-grid">', // Lưới chia hai cột
      '<section class="han-social-card">', // Thẻ bên trái: ô tìm kiếm
      '<h3>🔍 Tìm người bằng @username hoặc tên</h3>', // Tiêu đề thẻ
      '<div class="han-social-search">', // Hàng chứa ô nhập và nút
      '<input id="hanSocialSearchInput" placeholder="ví dụ: @minhanh123 hoặc Minh Anh">', // Ô nhập tên cần tìm
      '<button class="han-social-btn primary" id="hanSocialSearchBtn">Tìm</button>', // Nút Tìm
      '</div>', // Hết hàng tìm kiếm
      '<div class="han-social-list" id="hanSocialResults">', // Chỗ hiện kết quả
      '<div class="han-social-empty">Nhập tên để tìm tài khoản.</div>', // Dòng nhắc ban đầu
      '</div>', // Hết chỗ kết quả
      '</section>', // Hết thẻ bên trái
      '<section class="han-social-card">', // Thẻ bên phải: nguyên tắc riêng tư
      '<h3>🛡️ Nguyên tắc riêng tư</h3>', // Tiêu đề thẻ
      '<div class="han-social-status">Kết bạn không đồng nghĩa chia sẻ dữ liệu. Mỗi người tự bật/tắt từng quyền: hồ sơ, khu vườn, tính cách Hân, ký ức và dùng ngữ cảnh với Hân.</div>', // Giải thích quyền
      '<div class="han-social-status">Thư chỉ gửi được trong quan hệ bạn bè và có thể tắt quyền nhận thư.</div>', // Giải thích về thư
      '</section>', // Hết thẻ bên phải
      '</div>' // Hết lưới
    ].join(''); // Nối các mảnh HTML lại
    $('#hanSocialSearchBtn').onclick = doSearch; // Bấm nút Tìm thì chạy hàm tìm
    $('#hanSocialSearchInput').onkeydown = e => { // Khi gõ phím trong ô nhập
      if (e.key === 'Enter') doSearch(); // Nhấn Enter cũng tìm
    }; // Hết sự kiện phím
  } // Hết hàm renderSearch

  function htmlKetQuaTim(p) { // Hàm tạo HTML cho một người trong kết quả tìm
    const trangThai = p.online ? '🟢 đang online' : '⚪ offline'; // Chữ báo đang online hay không
    return [ // Ghép HTML của một dòng kết quả
      '<div class="han-social-item">', // Khung một dòng
      avatar(p), // Ảnh đại diện
      '<div class="han-social-main">', // Phần tên
      '<strong>' + esc(p.display_name) + '</strong>', // Tên hiển thị
      '<small>@' + esc(p.username) + ' · ' + trangThai + '</small>', // Username và trạng thái
      '</div>', // Hết phần tên
      '<div class="han-social-actions">', // Phần nút bấm
      '<button class="han-social-btn primary" data-add="' + esc(p.username) + '">Kết bạn</button>', // Nút Kết bạn
      '</div>', // Hết phần nút
      '</div>' // Hết khung một dòng
    ].join(''); // Nối thành một chuỗi
  } // Hết hàm htmlKetQuaTim

  async function doSearch() { // Hàm thực hiện tìm người
    const q = $('#hanSocialSearchInput').value.trim().replace(/^@/, ''); // Lấy chữ đã nhập, bỏ khoảng trắng và dấu @ đầu
    if (!q) return; // Chưa nhập gì thì dừng
    try { // Thử chạy, có lỗi thì nhảy xuống catch
      const d = await api('/search?q=' + encodeURIComponent(q)); // Hỏi server, mã hóa chữ để đưa vào địa chỉ an toàn
      state.searchResults = d.users || []; // Lưu danh sách người tìm được
      const box = $('#hanSocialResults'); // Tìm chỗ hiện kết quả
      if (state.searchResults.length) { // Nếu tìm thấy ít nhất một người
        box.innerHTML = state.searchResults.map(htmlKetQuaTim).join(''); // Vẽ từng người ra
      } else { // Nếu không thấy ai
        box.innerHTML = '<div class="han-social-empty">Không tìm thấy tài khoản phù hợp.</div>'; // Báo không tìm thấy
      } // Hết if/else
      box.querySelectorAll('[data-add]').forEach(x => { // Với từng nút Kết bạn
        x.onclick = () => sendRequest(x.dataset.add); // Bấm thì gửi lời mời cho username đó
      }); // Hết vòng lặp nút
    } catch (e) { // Nếu có lỗi
      setStatus(e.message); // Hiện lỗi ra
    } // Hết try/catch
  } // Hết hàm doSearch

  async function sendRequest(u) { // Hàm gửi lời mời kết bạn cho username u
    try { // Thử chạy
      const msg = prompt('Lời nhắn kèm lời mời (có thể bỏ trống):', ''); // Hỏi người dùng muốn nhắn gì kèm theo
      await api('/requests', { // Gửi lời mời lên server
        method: 'POST', // Kiểu gửi: tạo mới
        body: JSON.stringify({ recipient_username: u, message: msg || '' }) // Nội dung: người nhận và lời nhắn
      }); // Hết request
      alert('✅ Đã gửi lời mời kết bạn.'); // Báo thành công
      await loadAll(); // Tải lại dữ liệu
      renderTab(); // Vẽ lại tab
    } catch (e) { // Nếu có lỗi
      alert(e.message); // Hiện lỗi cho người dùng
    } // Hết try/catch
  } // Hết hàm sendRequest

  // ====== 6. TAB BẠN BÈ ======

  function htmlMotNguoiBan(x) { // Hàm tạo HTML cho một người bạn
    const p = x.profile || {}; // Lấy hồ sơ của bạn (không có thì rỗng)
    const choPhep = x.my_permissions && x.my_permissions.can_use_shared_context_with_han; // Mình đã cho Hân dùng ngữ cảnh của bạn này chưa
    const chuNguCanh = choPhep ? '🧠 Hân có thể dùng ngữ cảnh đã cấp' : '🔒 ngữ cảnh Hân đang tắt'; // Chữ mô tả trạng thái đó
    const ten = esc(p.username); // Username đã làm sạch, dùng cho 3 nút bên dưới
    return [ // Ghép HTML của một dòng bạn bè
      '<div class="han-social-item">', // Khung một dòng
      avatar(p), // Ảnh đại diện
      '<div class="han-social-main">', // Phần tên
      '<strong>' + esc(p.display_name) + '</strong>', // Tên hiển thị
      '<small>@' + ten + ' · ' + chuNguCanh + '</small>', // Username và trạng thái ngữ cảnh
      '</div>', // Hết phần tên
      '<div class="han-social-actions">', // Phần nút bấm
      '<button class="han-social-btn" data-priv="' + ten + '">Quyền</button>', // Nút chỉnh quyền
      '<button class="han-social-btn" data-letter="' + ten + '">Viết thư</button>', // Nút viết thư
      '<button class="han-social-btn danger" data-remove="' + ten + '">Xóa bạn</button>', // Nút xóa bạn
      '</div>', // Hết phần nút
      '</div>' // Hết khung một dòng
    ].join(''); // Nối thành một chuỗi
  } // Hết hàm htmlMotNguoiBan

  function renderFriends(b) { // Hàm vẽ tab Bạn bè
    const list = state.friends || []; // Lấy danh sách bạn bè
    const noiDung = list.length // Nếu có bạn bè
      ? list.map(htmlMotNguoiBan).join('') // Vẽ từng người
      : '<div class="han-social-empty">Chưa có bạn bè. Hãy tìm một người ở tab “Tìm người”.</div>'; // Chưa có ai thì hiện lời nhắc
    b.innerHTML = '<div class="han-social-card"><h3>👥 Bạn bè của bạn</h3><div class="han-social-list">' + noiDung + '</div></div>'; // Đưa vào khung của tab
    b.querySelectorAll('[data-priv]').forEach(x => { // Với từng nút Quyền
      x.onclick = () => { // Khi bấm
        state.selectedFriend = x.dataset.priv; // Nhớ người được chọn
        state.tab = 'privacy'; // Chuyển sang tab Quyền riêng tư
        renderTab(); // Vẽ lại
      }; // Hết sự kiện
    }); // Hết vòng lặp nút Quyền
    b.querySelectorAll('[data-letter]').forEach(x => { // Với từng nút Viết thư
      x.onclick = () => openCompose(x.dataset.letter); // Khi bấm thì mở khung soạn thư (đã sửa: trước đây gọi ngay lúc vẽ)
    }); // Hết vòng lặp nút Viết thư
    b.querySelectorAll('[data-remove]').forEach(x => { // Với từng nút Xóa bạn
      x.onclick = () => removeFriend(x.dataset.remove); // Khi bấm mới hỏi xóa (đã sửa: trước đây hỏi ngay lúc vẽ)
    }); // Hết vòng lặp nút Xóa bạn
  } // Hết hàm renderFriends

  async function removeFriend(u) { // Hàm xóa một người bạn
    if (!confirm('Xóa người này khỏi danh sách bạn bè?')) return; // Hỏi lại cho chắc, bấm Hủy thì dừng
    try { // Thử chạy
      await api('/friends/' + encodeURIComponent(u), { method: 'DELETE' }); // Báo server xóa bạn này
      if (localStorage.getItem(CONTEXT_KEY) === u) localStorage.removeItem(CONTEXT_KEY); // Nếu đang cho Hân dùng ngữ cảnh người này thì tắt luôn
      await loadAll(); // Tải lại dữ liệu
      renderTab(); // Vẽ lại tab
    } catch (e) { // Nếu có lỗi
      alert(e.message); // Hiện lỗi
    } // Hết try/catch
  } // Hết hàm removeFriend

  // ====== 7. TAB LỜI MỜI ======

  function htmlLoiMoiDen(x) { // Hàm tạo HTML cho một lời mời gửi đến mình
    const ten = esc((x.profile && x.profile.display_name) || x.request.requester_username); // Tên hiển thị, không có thì dùng username
    const loiNhan = x.request.message ? ' · “' + esc(x.request.message) + '”' : ''; // Lời nhắn kèm theo (nếu có)
    return [ // Ghép HTML của một dòng lời mời
      '<div class="han-social-item">', // Khung một dòng
      avatar(x.profile), // Ảnh đại diện
      '<div class="han-social-main">', // Phần tên
      '<strong>' + ten + '</strong>', // Tên người gửi
      '<small>@' + esc(x.request.requester_username) + loiNhan + '</small>', // Username và lời nhắn
      '</div>', // Hết phần tên
      '<div class="han-social-actions">', // Phần nút bấm
      '<button class="han-social-btn primary" data-accept="' + x.request.id + '">Đồng ý</button>', // Nút Đồng ý
      '<button class="han-social-btn" data-reject="' + x.request.id + '">Từ chối</button>', // Nút Từ chối
      '</div>', // Hết phần nút
      '</div>' // Hết khung một dòng
    ].join(''); // Nối thành một chuỗi
  } // Hết hàm htmlLoiMoiDen

  function htmlLoiMoiDi(x) { // Hàm tạo HTML cho một lời mời mình đã gửi
    const ten = esc((x.profile && x.profile.display_name) || x.request.recipient_username); // Tên hiển thị, không có thì dùng username
    return [ // Ghép HTML
      '<div class="han-social-item">', // Khung một dòng
      avatar(x.profile), // Ảnh đại diện
      '<div class="han-social-main">', // Phần tên
      '<strong>' + ten + '</strong>', // Tên người nhận
      '<small>@' + esc(x.request.recipient_username) + ' · đang chờ</small>', // Username và trạng thái chờ
      '</div>', // Hết phần tên
      '</div>' // Hết khung một dòng
    ].join(''); // Nối thành một chuỗi
  } // Hết hàm htmlLoiMoiDi

  function renderRequests(b) { // Hàm vẽ tab Lời mời
    const incoming = state.incoming || []; // Lời mời đến
    const outgoing = state.outgoing || []; // Lời mời đã gửi
    const htmlDen = incoming.length // Nếu có lời mời đến
      ? incoming.map(htmlLoiMoiDen).join('') // Vẽ từng lời mời
      : '<div class="han-social-empty">Không có lời mời mới.</div>'; // Không có thì báo
    const htmlDi = outgoing.length // Nếu có lời mời đã gửi
      ? outgoing.map(htmlLoiMoiDi).join('') // Vẽ từng lời mời
      : '<div class="han-social-empty">Không có lời mời đang chờ.</div>'; // Không có thì báo
    b.innerHTML = [ // Ghép HTML của tab
      '<div class="han-social-split">', // Chia hai nửa
      '<section class="han-social-card"><h3>📨 Lời mời đến</h3><div class="han-social-list">' + htmlDen + '</div></section>', // Nửa trái: lời mời đến
      '<section class="han-social-card"><h3>📤 Đã gửi</h3><div class="han-social-list">' + htmlDi + '</div></section>', // Nửa phải: lời mời đã gửi
      '</div>' // Hết phần chia đôi
    ].join(''); // Nối thành một chuỗi
    b.querySelectorAll('[data-accept]').forEach(x => { // Với từng nút Đồng ý
      x.onclick = () => respondRequest(x.dataset.accept, 'accept'); // Bấm thì chấp nhận lời mời
    }); // Hết vòng lặp
    b.querySelectorAll('[data-reject]').forEach(x => { // Với từng nút Từ chối
      x.onclick = () => respondRequest(x.dataset.reject, 'reject'); // Bấm thì từ chối lời mời
    }); // Hết vòng lặp
  } // Hết hàm renderRequests

  async function respondRequest(id, action) { // Hàm trả lời lời mời (action là accept hoặc reject)
    try { // Thử chạy
      await api('/requests/' + encodeURIComponent(id) + '/' + action, { method: 'POST' }); // Báo server kết quả
      await loadAll(); // Tải lại dữ liệu
      renderTab(); // Vẽ lại tab
    } catch (e) { // Nếu có lỗi
      alert(e.message); // Hiện lỗi
    } // Hết try/catch
  } // Hết hàm respondRequest

  // ====== 8. TAB THƯ ĐẾN / THƯ ĐÃ GỬI ======

  function htmlMotLaThu(l, sent) { // Hàm tạo HTML cho một lá thư (sent = true nếu là thư đã gửi)
    const nguoiKia = sent ? l.recipient_username : l.sender_username; // Người ở đầu bên kia của lá thư
    const chuaDoc = !sent && !l.read_at; // Thư đến mà chưa đọc thì chuaDoc = true
    const ngay = new Date(l.created_at).toLocaleString('vi-VN'); // Ngày giờ viết theo kiểu Việt Nam
    const nutDoc = chuaDoc // Nếu thư chưa đọc
      ? '<div style="margin-top:7px"><button class="han-social-btn" data-read="' + l.id + '">Đánh dấu đã đọc</button></div>' // Thêm nút Đánh dấu đã đọc
      : ''; // Đã đọc thì không có nút
    return [ // Ghép HTML của lá thư
      '<article class="han-social-letter ' + (chuaDoc ? 'unread' : '') + '">', // Khung thư, thêm class unread nếu chưa đọc
      '<div class="han-social-letter-head">', // Phần đầu thư
      '<span>' + (sent ? 'Đến' : 'Từ') + ': <b>' + esc(nguoiKia) + '</b></span>', // Ghi "Đến" hoặc "Từ" kèm tên
      '<span>' + esc(ngay) + '</span>', // Ngày giờ
      '</div>', // Hết phần đầu thư
      '<div class="han-social-letter-body">' + esc(l.body) + '</div>', // Nội dung thư
      nutDoc, // Nút đánh dấu đã đọc (nếu có)
      '</article>' // Hết khung thư
    ].join(''); // Nối thành một chuỗi
  } // Hết hàm htmlMotLaThu

  function renderInbox(b, sent) { // Hàm vẽ tab thư (sent = true là thư đã gửi)
    const list = (sent ? state.sent : state.inbox) || []; // Chọn danh sách thư đã gửi hoặc thư đến
    const tieuDe = sent ? '📤 Thư đã gửi' : '📥 Hộp thư'; // Chọn tiêu đề cho đúng tab
    const noiDung = list.length // Nếu có thư
      ? list.map(l => htmlMotLaThu(l, sent)).join('') // Vẽ từng lá thư
      : '<div class="han-social-empty">Chưa có thư.</div>'; // Chưa có thì báo
    b.innerHTML = '<div class="han-social-card"><h3>' + tieuDe + '</h3><div class="han-social-list">' + noiDung + '</div></div>'; // Đưa vào khung của tab
    b.querySelectorAll('[data-read]').forEach(x => { // Với từng nút Đánh dấu đã đọc
      x.onclick = async () => { // Khi bấm
        try { // Thử chạy
          await api('/letters/' + encodeURIComponent(x.dataset.read) + '/read', { method: 'POST' }); // Báo server thư này đã đọc
          await loadAll(); // Tải lại dữ liệu
          renderTab(); // Vẽ lại tab
        } catch (e) { // Nếu có lỗi
          alert(e.message); // Hiện lỗi
        } // Hết try/catch
      }; // Hết sự kiện click
    }); // Hết vòng lặp
  } // Hết hàm renderInbox

  // ====== 9. TAB QUYỀN RIÊNG TƯ ======

  function oCongTac(khoa, tieuDe, moTa, bat) { // Hàm tạo một hàng công tắc quyền
    return [ // Ghép HTML của một hàng
      '<div class="han-social-switch">', // Khung một hàng
      '<div><b>' + tieuDe + '</b><small> ' + moTa + '</small></div>', // Tên quyền và mô tả
      '<input type="checkbox" data-k="' + khoa + '" ' + (bat ? 'checked' : '') + '>', // Ô tick, tick sẵn nếu quyền đang bật
      '</div>' // Hết một hàng
    ].join(''); // Nối thành một chuỗi
  } // Hết hàm oCongTac

  async function renderPrivacy(b) { // Hàm vẽ tab Quyền riêng tư
    if (!state.selectedFriend && state.friends[0]) { // Chưa chọn ai mà đã có bạn
      state.selectedFriend = state.friends[0].profile.username; // Tự chọn người bạn đầu tiên
    } // Hết if
    if (!state.selectedFriend) { // Vẫn chưa có ai để chọn
      b.innerHTML = '<div class="han-social-empty">Hãy kết bạn trước rồi vào đây để chỉnh quyền chia sẻ.</div>'; // Nhắc kết bạn trước
      return; // Dừng
    } // Hết if
    const u = state.selectedFriend; // Username người đang chỉnh quyền
    try { // Thử chạy
      const d = await api('/permissions/' + encodeURIComponent(u)); // Hỏi server các quyền hiện tại
      const p = d.my_permissions || {}; // Quyền mình đã cấp cho người này
      const ban = state.friends.find(x => x.profile.username === u); // Tìm người bạn đó trong danh sách
      const hoSo = (ban && ban.profile) || {}; // Hồ sơ của họ để lấy ảnh đại diện
      b.innerHTML = [ // Ghép HTML của tab
        '<div class="han-social-card">', // Khung ngoài
        '<div class="han-social-perm-head">' + avatar(hoSo), // Phần đầu: ảnh đại diện
        '<div><h3 style="margin:0">🔐 Quyền chia sẻ với @' + esc(u) + '</h3>', // Tiêu đề
        '<div class="han-social-sub">Bạn quyết định dữ liệu của mình được người này nhìn thấy.</div></div></div>', // Mô tả rồi hết phần đầu
        '<div class="han-social-split">', // Chia hai nửa
        '<section>', // Nửa trái: các công tắc
        oCongTac('can_view_profile', '👤 Hồ sơ', 'Tên hiển thị + avatar', p.can_view_profile), // Quyền xem hồ sơ
        oCongTac('can_view_garden', '🌳 Khu vườn', 'Snapshot khu vườn đã chia sẻ', p.can_view_garden), // Quyền xem khu vườn
        oCongTac('can_view_personality', '🧠 Tính cách Hân', 'Chỉ phần tính cách được phép', p.can_view_personality), // Quyền xem tính cách
        oCongTac('can_view_memories', '📜 Ký ức', 'Không bao gồm toàn bộ chat', p.can_view_memories), // Quyền xem ký ức
        oCongTac('can_receive_letters', '💌 Nhận thư', 'Cho phép người này gửi thư', p.can_receive_letters !== false), // Quyền nhận thư (mặc định bật)
        oCongTac('can_use_shared_context_with_han', '🤖 Cho Hân dùng ngữ cảnh', 'Chỉ dữ liệu đã cấp quyền ở trên', p.can_use_shared_context_with_han), // Quyền cho Hân dùng ngữ cảnh
        '</section>', // Hết nửa trái
        '<section>', // Nửa phải: xem thử và viết thư
        '<div class="han-social-card" style="background:#fbfdfb">', // Thẻ xem thử
        '<h3 style="margin-top:0">👀 Xem thử dữ liệu đã chia sẻ</h3>', // Tiêu đề thẻ
        '<button class="han-social-btn" id="hanSocialSharedBtn">Xem</button>', // Nút Xem
        '<div id="hanSocialSharedBox"></div>', // Chỗ hiện dữ liệu
        '</div>', // Hết thẻ xem thử
        '<div class="han-social-card" style="margin-top:8px;background:#fffaf8">', // Thẻ viết thư
        '<h3 style="margin-top:0">📮 Viết thư</h3>', // Tiêu đề thẻ
        '<button class="han-social-btn primary" id="hanSocialComposeBtn">Soạn thư cho @' + esc(u) + '</button>', // Nút soạn thư
        '</div>', // Hết thẻ viết thư
        '</section>', // Hết nửa phải
        '</div>', // Hết phần chia đôi
        '<div id="hanSocialStatus" class="han-social-status">Chỉ lưu quyền đã bật. Các quyền còn lại mặc định là tắt.</div>', // Dòng thông báo
        '</div>' // Hết khung ngoài
      ].join(''); // Nối thành một chuỗi
      b.querySelectorAll('[data-k]').forEach(inp => { // Với từng ô tick quyền
        inp.onchange = async () => { // Khi người dùng tick hoặc bỏ tick
          const k = inp.dataset.k; // Tên quyền vừa đổi
          try { // Thử lưu
            const body = {}; // Tạo gói dữ liệu rỗng
            body[k] = inp.checked; // Ghi trạng thái mới (true hoặc false) của quyền đó
            await api('/permissions/' + encodeURIComponent(u), { method: 'PUT', body: JSON.stringify(body) }); // Gửi lên server lưu
            if (k === 'can_use_shared_context_with_han') { // Nếu là quyền cho Hân dùng ngữ cảnh
              if (inp.checked) localStorage.setItem(CONTEXT_KEY, u); // Bật thì ghi nhớ người này
              else if (localStorage.getItem(CONTEXT_KEY) === u) localStorage.removeItem(CONTEXT_KEY); // Tắt thì xóa nếu đúng là người này
            } // Hết if quyền ngữ cảnh
            setStatus('✅ Đã lưu quyền.'); // Báo đã lưu
          } catch (e) { // Nếu lưu lỗi
            inp.checked = !inp.checked; // Trả ô tick về trạng thái cũ
            setStatus(e.message); // Hiện lỗi
          } // Hết try/catch
        }; // Hết sự kiện onchange
      }); // Hết vòng lặp các ô tick
      $('#hanSocialSharedBtn').onclick = loadShared; // Bấm Xem thì tải dữ liệu đã chia sẻ
      $('#hanSocialComposeBtn').onclick = () => openCompose(u); // Bấm Soạn thư thì mở khung soạn thư
    } catch (e) { // Nếu tải quyền bị lỗi
      b.innerHTML = '<div class="han-social-danger-note">' + esc(e.message) + '</div>'; // Hiện lỗi trong khung
    } // Hết try/catch
  } // Hết hàm renderPrivacy

  async function loadShared() { // Hàm xem thử dữ liệu bạn bè đã chia sẻ
    const u = state.selectedFriend; // Người đang chọn
    try { // Thử chạy
      const d = await api('/shared/' + encodeURIComponent(u)); // Hỏi server dữ liệu được chia sẻ
      const box = $('#hanSocialSharedBox'); // Tìm chỗ hiện dữ liệu
      box.innerHTML = '<div class="han-social-shared"><pre>' + esc(JSON.stringify(d, null, 2)) + '</pre></div>'; // Hiện dữ liệu dạng chữ thụt đầu dòng cho dễ đọc
    } catch (e) { // Nếu có lỗi
      setStatus(e.message); // Hiện lỗi
    } // Hết try/catch
  } // Hết hàm loadShared

  // ====== 10. KHUNG SOẠN THƯ ======

  function openCompose(u) { // Hàm mở khung soạn thư gửi cho username u
    ensureUI(); // Đảm bảo cửa sổ chính đã có
    state.tab = 'inbox'; // Chuyển nền phía sau sang tab Thư đến
    renderTab(); // Vẽ lại tab nền
    const box = document.createElement('div'); // Tạo lớp phủ cho khung soạn thư
    box.className = 'han-social-overlay open'; // Cho hiện ngay
    box.style.zIndex = '505'; // Đặt lên trên cửa sổ chính
    box.innerHTML = [ // Ghép HTML của khung soạn thư
      '<div class="han-social-panel" style="max-width:560px">', // Khung soạn thư
      '<div class="han-social-head">', // Phần đầu
      '<div>', // Nhóm tiêu đề
      '<div class="han-social-title">✉️ Viết thư cho @' + esc(u) + '</div>', // Tiêu đề
      '<div class="han-social-sub">Thư riêng giữa hai người bạn.</div>', // Dòng mô tả
      '</div>', // Hết nhóm tiêu đề
      '<button class="han-social-close" type="button">×</button>', // Nút đóng
      '</div>', // Hết phần đầu
      '<div class="han-social-body">', // Phần thân
      '<div class="han-social-compose">', // Khung soạn
      '<textarea id="hanSocialComposeText" placeholder="Viết điều cậu muốn gửi..."></textarea>', // Ô gõ thư
      '<div style="display:flex;justify-content:flex-end;gap:7px">', // Hàng nút
      '<button class="han-social-btn" type="button">Hủy</button>', // Nút Hủy
      '<button class="han-social-btn primary" id="hanSocialSendLetter" type="button">Gửi thư</button>', // Nút Gửi thư
      '</div>', // Hết hàng nút
      '</div>', // Hết khung soạn
      '</div>', // Hết phần thân
      '</div>' // Hết khung soạn thư
    ].join(''); // Nối thành một chuỗi
    document.body.appendChild(box); // Đưa khung soạn thư vào trang
    const dongThu = () => box.remove(); // Hàm đóng khung soạn thư (xóa khỏi trang)
    box.querySelectorAll('.han-social-close, .han-social-btn').forEach(btn => { // Với nút × và các nút thường
      if (btn.id !== 'hanSocialSendLetter') btn.onclick = dongThu; // Trừ nút Gửi thư, các nút còn lại bấm là đóng
    }); // Hết vòng lặp
    box.querySelector('#hanSocialSendLetter').onclick = async () => { // Khi bấm Gửi thư
      try { // Thử chạy
        const text = box.querySelector('#hanSocialComposeText').value; // Lấy nội dung thư đã gõ
        await api('/letters', { // Gửi thư lên server
          method: 'POST', // Kiểu gửi: tạo mới
          body: JSON.stringify({ recipient_username: u, body: text }) // Nội dung: người nhận và lời thư
        }); // Hết request
        dongThu(); // Đóng khung soạn thư
        alert('💌 Đã gửi thư.'); // Báo thành công
        await loadAll(); // Tải lại dữ liệu
      } catch (e) { // Nếu có lỗi
        alert(e.message); // Hiện lỗi
      } // Hết try/catch
    }; // Hết sự kiện Gửi thư
  } // Hết hàm openCompose

  // ====== 11. GẮN NGỮ CẢNH BẠN BÈ VÀO REQUEST CHAT ======

  function installFetchBridge() { // Hàm "chặn đường" fetch để gắn thêm tiêu đề cho request chat
    if (window.__hanSocialFetchBridge) return; // Đã cài rồi thì không cài lần nữa
    const original = window.fetch.bind(window); // Giữ lại fetch gốc của trình duyệt
    window.fetch = function (input, init) { // Thay fetch bằng phiên bản của ta
      const url = typeof input === 'string' ? input : ((input && input.url) || ''); // Lấy địa chỉ đang gọi
      const laChat = url.includes('/api/chat') || url.includes('/api/chat/stream'); // Có phải request chat không
      if (laChat) { // Nếu là request chat
        const ctx = localStorage.getItem(CONTEXT_KEY) || ''; // Lấy bạn bè được cho Hân dùng ngữ cảnh
        if (ctx) { // Nếu có
          init = { ...(init || {}), headers: new Headers((init && init.headers) || {}) }; // Sao chép tùy chọn và tạo bộ tiêu đề mới
          init.headers.set('X-Han-Shared-Friend', ctx); // Gắn đúng tên tiêu đề mà server (main.py) đang đọc
        } // Hết if ctx
      } // Hết if laChat
      return original(input, init); // Gọi fetch gốc như bình thường
    }; // Hết hàm fetch mới
    window.__hanSocialFetchBridge = true; // Đánh dấu đã cài xong
  } // Hết hàm installFetchBridge

  // ====== 12. KHỞI ĐỘNG ======

  function boot() { // Hàm khởi động module
    ensureButton(); // Tạo hoặc gắn nút mở Hòm thư
    ensureUI(); // Tạo sẵn khung cửa sổ
    installFetchBridge(); // Cài cầu nối ngữ cảnh bạn bè
  } // Hết hàm boot

  if (document.readyState === 'loading') { // Nếu trang còn đang tải
    document.addEventListener('DOMContentLoaded', boot, { once: true }); // Đợi tải xong rồi chạy boot một lần
  } else { // Nếu trang đã tải xong
    boot(); // Chạy boot ngay
  } // Hết if/else

  window.HanSocial = { // Mở một số hàm cho file khác dùng
    open, // Mở cửa sổ
    close, // Đóng cửa sổ
    reload: loadAll, // Tải lại dữ liệu (tên cũ, giữ lại để file khác không bị lỗi)
    loadAll, // Tải lại dữ liệu (tên mới)
    getSelectedContext: () => localStorage.getItem(CONTEXT_KEY) || '' // Cho biết bạn bè đang được dùng ngữ cảnh
  }; // Hết đối tượng HanSocial
})(); // Hết hàm tự chạy bọc ngoài cùng
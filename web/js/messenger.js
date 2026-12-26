/* Messenger của Hân (kiểu Messenger của Meta): file độc lập. Dùng lại token đăng nhập, apiUrl, requireHanAccount, showToast của app. */
(function () { // bọc IIFE để không làm rò biến ra global
  'use strict'; // bật strict mode cho an toàn
  const CLOUD = 'https://api.cloudinary.com/v1_1/hvmv3qte/image/upload', PRESET = 'han_skin_unsigned'; // địa chỉ upload ảnh + preset không cần ký
  const JITSI = 'https://meet.jit.si/'; // tiền tố phòng gọi Jitsi
  const TOKEN_KEY = 'giahan_auth_token_v1'; // khoá localStorage chứa token đăng nhập của app
  let ses, db, root, call, convs = [], last = {}, cur = null, tab = 'all', q = '', seen = new Set(), tail = null, passOld = false; // ses: phiên; db: Supabase; root: DOM; call: khung gọi; convs: danh sách chat; last: tin cuối mỗi chat; cur: chat đang mở (có thể là bản nháp Admin); tab/q: bộ lọc; seen: id tin đã vẽ; tail: tin cuối đã vẽ (để gom cụm); passOld: cho nút cũ chạy

  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }; // tạo thẻ + gán thuộc tính + gắn con (dùng textContent nên không dính XSS)
  const btn = (text, onclick, className = '') => el('button', { type: 'button', textContent: text, onclick, className }); // tạo nút nhanh
  const say = m => (window.showToast ? window.showToast(m) : alert(m)); // báo lỗi/thông tin bằng toast của app, không có thì alert
  const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { console.warn('[messenger]', e); say(e.message || 'Có lỗi, cậu thử lại nhé.'); } }; // bọc hàm async: lỗi thì báo, không làm sập UI
  const hue = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7); // đổi tên thành số 0-359 để mỗi người một màu avatar cố định
  const avatar = (name, small, icon) => el('span', { className: 'hm-av' + (small ? ' sm' : ''), textContent: icon || (name.trim()[0] || '?').toUpperCase(), style: `background:hsl(${hue(name)} 38% 42%)` }); // avatar tròn: chữ cái đầu hoặc biểu tượng (🛟 cho Admin)
  const hhmm = d => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); // giờ:phút
  const stamp = d => { const t = new Date(d); return t.toDateString() === new Date().toDateString() ? hhmm(t) : t.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }); }; // hôm nay hiện giờ, ngày khác hiện ngày/tháng
  const callKind = room => /-a$/.test(room) ? 'thoại' : 'video'; // đuôi -a = gọi thoại, còn lại = video (tin cũ không có đuôi)
  let unread = {}, rd = null; // unread: số tin chưa đọc theo từng chat; rd: mốc đã đọc lưu trong máy
  let letters = { in: [], sent: [] }, lbox = 'in', openLid = null; // thư đến / thư đã gửi, hộp đang xem, thư đang mở
  let fin = null; // ô nhập "Thêm bạn mới" (giữ nguyên một ô để gõ không bị mất con trỏ)
  let reqs = { incoming: [], outgoing: [] }, found = null, ftimer = null; // lời mời kết bạn, kết quả tìm người, bộ hẹn giờ gõ tìm
  const isMine = c => c.kind === 'admin' && c.dm_key === 'admin:' + ses.username; // đây có phải cuộc hỗ trợ Admin của chính mình không

  async function api(path, body, method) { // gọi backend Render kèm token đăng nhập
    const url = window.apiUrl ? window.apiUrl(path) : path; // dùng apiUrl của app (trỏ sang Render khi chạy trên Workers)
    const r = await fetch(url, { // gửi request
      method: method || (body ? 'POST' : 'GET'), cache: 'no-store', // có body thì POST, không thì GET; không cache
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem(TOKEN_KEY) }, // gửi JSON + token
      body: body && JSON.stringify(body) // chuyển body thành chuỗi JSON
    }); // hết fetch
    const d = await r.json().catch(() => ({})); // đọc JSON, lỗi thì coi như rỗng
    if (!r.ok) throw new Error(d.detail || 'Máy chủ báo lỗi ' + r.status); // lỗi HTTP thì ném ra để guard báo
    return d; // trả dữ liệu
  } // hết api

  async function connect() { // kết nối Supabase một lần
    if (db) return; // đã kết nối rồi thì thôi
    ses = await api('/api/messenger/session'); // xin token Supabase ngắn hạn + danh sách bạn bè + cờ is_admin từ server
    db = window.supabase.createClient(ses.url, ses.anon_key, { // tạo client Supabase từ thư viện đã nạp ở index.html
      auth: { persistSession: false, storageKey: 'han-messenger' }, // không lưu phiên Supabase (ta tự quản token)
      accessToken: async () => { // Supabase gọi hàm này mỗi lần cần token
        if (Date.now() / 1000 > ses.expires_at - 60) ses = await api('/api/messenger/session'); // sắp hết hạn (còn <60s) thì xin token mới
        return ses.token; // trả token hiện tại
      } // hết accessToken
    }); // hết createClient
    await db.realtime.setAuth(ses.token); // đưa token cho kênh realtime để RLS lọc tin đúng người
    db.channel('han-messenger') // mở kênh realtime
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, guard(async p => { // nghe tin nhắn mới (RLS chỉ cho thấy tin thuộc chat của mình)
        const m = p.new; // dòng tin vừa chèn
        const known = convs.some(c => c.id === m.conversation_id); // chat đã có trong danh sách chưa
        if (!known) { last[m.conversation_id] = m; await loadList(); } // chat chưa có trong danh sách (vừa được mời / người dùng vừa nhắn Admin) thì tải lại
        else touch(m); // chat đã biết thì cập nhật tin cuối + đưa lên đầu
        if (cur && cur.id === m.conversation_id) addMsg(m); // đang mở đúng chat thì vẽ ngay
        incoming(m, !known); // tin của người khác: tăng số chưa đọc + báo (chat mới thì loadList đã đếm rồi)
      })) // hết handler
      .subscribe(status => { if (status === 'SUBSCRIBED' && cur && cur.id) guard(loadMsgs)(); }); // nối lại thì tải bù tin bị lỡ
    setInterval(() => db && db.realtime.setAuth(ses.token).catch(() => {}), 45 * 60000); // định kỳ làm mới token realtime
    setInterval(() => { if (db) loadList().catch(() => {}); }, 60000); // 1 phút đồng bộ lại một lần phòng lỡ tin realtime
  } // hết connect

  /* ---------- Danh sách (bạn bè + Admin gộp chung một chỗ) ---------- */
  const nameOf = c => c.kind === 'group' ? (c.title || 'Nhóm') // nhóm: tên nhóm
    : c.kind === 'admin' ? (isMine(c) ? 'Admin Hân' : String(c.dm_key || '').slice(6) || 'Hỗ trợ') // Admin: người dùng thấy "Admin Hân"; Admin thấy tên người đang cần hỗ trợ
    : (c.chat_members.find(m => m.username !== ses.username) || {}).username || 'Trò chuyện'; // chat riêng: tên người kia
  const preview = c => { // dòng xem trước tin cuối
    const m = last[c.id]; // tin cuối của chat
    if (!m) return 'Chưa có tin nhắn'; // chat mới tinh
    const who = m.sender === ses.username ? 'Bạn: ' : (c.kind === 'group' ? m.sender + ': ' : ''); // thêm tiền tố người gửi
    const what = m.msg_type === 'image' ? 'đã gửi một ảnh' : m.msg_type === 'call' ? 'đã bắt đầu cuộc gọi ' + callKind(m.body) : m.body; // nội dung theo loại tin
    return who + what; // ghép lại
  }; // hết preview
  const visible = () => !!root && !root.box.hidden; // Messenger đang hiện?
  const RK = () => 'han_msg_read_v1:' + (ses && ses.username); // khoá lưu mốc đã đọc theo từng tài khoản
  function rdLoad() { // đọc mốc đã đọc từ localStorage
    if (rd) return rd; // đã có trong bộ nhớ
    try { rd = JSON.parse(localStorage.getItem(RK()) || 'null'); } catch (e) { rd = null; } // đọc, lỗi thì bỏ
    if (!rd || typeof rd !== 'object') { rd = { init: Date.now(), read: {} }; rdSave(); } // lần đầu: chỉ tính tin đến SAU lúc này, khỏi báo dồn tin cũ
    rd.read = rd.read || {}; return rd; // đảm bảo có bảng read
  } // hết rdLoad
  function rdSave() { try { localStorage.setItem(RK(), JSON.stringify(rd)); } catch (e) { /* không lưu được thì bỏ qua */ } } // lưu mốc
  const readAt = cid => Math.max(rdLoad().init, rd.read[cid] || 0); // mốc đã đọc của một chat
  function updateBadge() { // cập nhật số +N trên nút Tin nhắn
    const n = Object.values(unread).reduce((a, b) => a + b, 0), nb = document.getElementById('hmNavBtn'); // tổng chưa đọc + nút
    if (!nb) return; // không có nút thì thôi
    let b = nb.querySelector('.hm-badge'); // huy hiệu hiện có
    if (!n) { if (b) b.remove(); return; } // hết chưa đọc thì gỡ huy hiệu
    if (!b) { b = el('b', { className: 'hm-badge' }); nb.append(b); } // chưa có thì tạo
    b.textContent = n > 99 ? '99+' : '+' + n; // hiện +1, +2, +3…
    nb.setAttribute('aria-label', 'Tin nhắn, ' + n + ' tin chưa đọc'); // đọc được bằng trình đọc màn hình
  } // hết updateBadge
  function markRead(cid) { // đánh dấu đã đọc một chat
    const m = last[cid]; rdLoad().read[cid] = Math.max(rd.read[cid] || 0, m ? Date.parse(m.created_at) : Date.now()); rdSave(); // mốc = tin cuối của chat
    if (unread[cid]) { delete unread[cid]; if (root) drawList(); } // xoá số chưa đọc + vẽ lại danh sách
    updateBadge(); // cập nhật huy hiệu
  } // hết markRead
  function recalc(rows) { // đếm lại chưa đọc từ các tin mới nhất tải về
    const u = {}; // kết quả
    rows.forEach(m => { if (m.sender !== ses.username && Date.parse(m.created_at) > readAt(m.conversation_id)) u[m.conversation_id] = (u[m.conversation_id] || 0) + 1; }); // tin người khác mới hơn mốc đã đọc
    unread = u; // lưu
    if (visible() && cur && cur.id) markRead(cur.id); // đang xem chat nào thì chat đó coi như đã đọc
    updateBadge(); // cập nhật huy hiệu
  } // hết recalc
  function incoming(m, counted) { // có tin của người khác vừa tới
    if (m.sender === ses.username) return; // tin của mình thì bỏ
    if (visible() && cur && cur.id === m.conversation_id) return markRead(m.conversation_id); // đang xem đúng chat: coi như đã đọc
    if (!counted) unread[m.conversation_id] = (unread[m.conversation_id] || 0) + 1; // +1 chưa đọc
    updateBadge(); if (root) drawList(); // cập nhật huy hiệu + danh sách
    const c = convs.find(x => x.id === m.conversation_id), who = c && c.kind === 'group' ? m.sender + ': ' : ''; // trong nhóm thì ghi tên người gửi
    say('💬 ' + (c ? nameOf(c) : m.sender) + ' — ' + who + (m.msg_type === 'image' ? 'đã gửi một ảnh' : m.msg_type === 'call' ? 'đang gọi cho cậu' : String(m.body).slice(0, 60))); // thông báo ngắn
  } // hết incoming
  function touch(m) { // cập nhật tin cuối và đưa chat lên đầu danh sách
    last[m.conversation_id] = m; // lưu tin cuối
    const c = convs.find(x => x.id === m.conversation_id); // tìm chat
    if (c) convs = [c, ...convs.filter(x => x !== c)]; // chuyển lên đầu
    drawList(); // vẽ lại
  } // hết touch
  async function loadList() { // tải danh sách cuộc trò chuyện + tin cuối
    const { data, error } = await db.from('chat_conversations').select('*, chat_members(username)').order('updated_at', { ascending: false }); // lấy chat + thành viên, mới nhất trước
    if (error) throw error; // lỗi thì ném ra
    convs = data; // lưu danh sách
    if (!convs.length) { unread = {}; updateBadge(); } // không có chat thì không có tin chưa đọc
    if (convs.length) { // có chat thì lấy tin cuối
      const r = await db.from('chat_messages').select('conversation_id,sender,msg_type,body,created_at').in('conversation_id', convs.map(c => c.id)).order('created_at', { ascending: false }).limit(300); // 300 tin mới nhất của các chat
      if (!r.error) { const fresh = {}; r.data.forEach(m => { if (!fresh[m.conversation_id]) fresh[m.conversation_id] = m; }); last = Object.assign({}, last, fresh); recalc(r.data); } // lấy tin đầu tiên (mới nhất) của mỗi chat
    } // hết if
    drawList(); // vẽ danh sách
  } // hết loadList
  function row(av, name, sub, time, on, onclick, n) { // dựng một hàng trong danh sách
    return el('button', { type: 'button', className: 'hm-row' + (on ? ' on' : '') + (n ? ' unread' : ''), onclick: guard(onclick) }, // hàng bấm được, hàng đang mở được tô màu
      av, el('span', { className: 'hm-row-main' }, el('strong', { textContent: name }), el('small', { textContent: sub })), // avatar + tên + dòng phụ
      el('span', { className: 'hm-row-side' }, el('small', { className: 'hm-row-time', textContent: time || '' }), n ? el('b', { className: 'hm-pill', textContent: n > 99 ? '99+' : '+' + n }) : '')); // giờ tin cuối + huy hiệu +N chưa đọc
  } // hết row
  function drawList() { // vẽ cột trái: Admin ghim đầu → các chat → bạn bè chưa nhắn
    if (!root) return; // chưa dựng giao diện (đang chạy nền để đếm tin chưa đọc) thì chưa vẽ
    markTabs(); root.search.placeholder = tab === 'friends' ? '🔍 Tìm người theo tên hoặc username' : tab === 'letters' ? '🔍 Tìm thư tay theo người hoặc nội dung' : '🔍 Tìm kiếm cuộc trò chuyện'; // tô tab + đổi gợi ý ô tìm
    root.search.hidden = tab === 'friends'; // tab Bạn bè có ô "Thêm bạn mới" riêng nên ẩn ô tìm chung
    if (tab === 'friends') return drawFriends(); // tab Bạn bè có giao diện riêng
    if (tab === 'letters') return drawLetters(); // tab Thư có giao diện riêng
    const S = ses || { friends: [], is_admin: false }; // chưa kết nối xong thì vẫn vẽ được hàng Admin ngay
    const shown = convs.filter(c => (tab === 'all' || c.kind === tab) && nameOf(c).toLowerCase().includes(q)); // lọc theo tab + từ khoá
    const ordered = [...shown.filter(isMine), ...shown.filter(c => !isMine(c))]; // cuộc hỗ trợ Admin của mình luôn ghim trên cùng
    const rows = []; // các hàng sẽ vẽ
    if (tab === 'all' && !S.is_admin && !convs.some(isMine) && 'admin hân hỗ trợ'.includes(q)) // người dùng thường chưa từng nhắn Admin: vẫn hiện sẵn một hàng Admin
      rows.push(row(avatar('Admin Hân'), 'Admin Hân', 'Nhắn để được hỗ trợ', '', cur && cur.draft, () => openAdmin())); // bấm là hiện khung chat ngay, chưa cần tạo gì
    ordered.forEach(c => rows.push(row(avatar(nameOf(c)), nameOf(c), preview(c), last[c.id] && stamp(last[c.id].created_at), cur && cur.id === c.id, () => openConv(c.id), unread[c.id]))); // mỗi chat một hàng
    if (tab === 'all') { // tab Tất cả: thêm bạn bè chưa có chat riêng
      const fr = S.friends.filter(f => f.toLowerCase().includes(q) && !convs.some(c => c.kind === 'dm' && c.chat_members.some(m => m.username === f))); // bạn chưa nhắn
      if (fr.length) rows.push(el('p', { className: 'hm-sec', textContent: 'Bạn bè' }), ...fr.map(f => row(avatar(f), f, 'Bắt đầu trò chuyện', '', false, () => create({ kind: 'dm', members: [f] })))); // tiêu đề nhóm + từng bạn
    } // hết if
    root.list.replaceChildren(...(rows.length ? rows : [el('p', { className: 'hm-empty', textContent: 'Chưa có cuộc trò chuyện nào.' })])); // không có gì thì hiện dòng thông báo
    root.tabs.forEach(b => b.classList.toggle('on', b.dataset.k === tab)); // tô màu tab đang chọn
  } // hết drawList
  function markTabs() { // tô tab đang chọn; tab Bạn bè hiện số lời mời đang chờ
    root.tabs.forEach(b => { b.classList.toggle('on', b.dataset.k === tab); if (b.dataset.k === 'friends') b.textContent = 'Bạn bè' + (reqs.incoming.length ? ' (' + reqs.incoming.length + ')' : ''); if (b.dataset.k === 'letters') { const n = letters.in.filter(l => !l.read_at).length; b.textContent = 'Thư tay' + (n ? ' (' + n + ')' : ''); } }); // cập nhật chữ (số lời mời / thư chưa đọc) + màu
  } // hết markTabs
  const loadReqs = async () => { const d = await api('/api/social/requests'); reqs = { incoming: d.incoming || [], outgoing: d.outgoing || [] }; if (root) { markTabs(); if (tab === 'friends') drawList(); } }; // tải lời mời đang chờ (gửi + nhận)
  const refreshFriends = async () => { ses = await api('/api/messenger/session'); await loadReqs(); }; // sau khi kết bạn xong: lấy lại danh sách bạn + lời mời
  function searchPeople() { // gõ tìm người (chờ 350ms sau lần gõ cuối rồi mới gọi server)
    clearTimeout(ftimer); // huỷ hẹn cũ
    if (q.length < 2) { found = null; drawList(); return; } // chưa đủ 2 ký tự thì chỉ lọc bạn bè
    found = null; drawList(); // hiện "Đang tìm…"
    ftimer = setTimeout(guard(async () => { const term = q; const d = await api('/api/social/search?q=' + encodeURIComponent(term)); if (term !== q) return; found = d.users || []; drawList(); }), 350); // gọi server tìm người
  } // hết searchPeople
  function person(user, name, sub, ...actions) { // một hàng người (không phải button vì bên trong có nút)
    return el('div', { className: 'hm-row hm-person' }, avatar(user), el('span', { className: 'hm-row-main' }, el('strong', { textContent: name || user }), el('small', { textContent: sub || '@' + user })), el('span', { className: 'hm-act' }, ...actions)); // avatar + tên + các nút bên phải
  } // hết person
  const chatWith = u => guard(async () => { tab = 'all'; q = ''; root.search.value = ''; await create({ kind: 'dm', members: [u] }); }); // bấm Nhắn tin: mở chat riêng
  function drawFriends() { // vẽ tab Bạn bè: tìm người, lời mời, danh sách bạn
    const S = ses || { friends: [] }, rows = [], sec = t => el('p', { className: 'hm-sec', textContent: t }); // nhãn nhóm
    const mine = new Set(S.friends.map(f => f.toLowerCase())); // tập bạn bè để so khớp nhanh
    const pname = p => (p && (p.display_name || p.username)) || ''; // tên hiển thị của hồ sơ
    if (!fin) fin = el('input', { className: 'hm-addin', placeholder: '@username hoặc tên, ví dụ @minhanh', maxLength: 60, oninput: () => { q = fin.value.trim().replace(/^@/, '').toLowerCase(); searchPeople(); } }); // ô thêm bạn: gõ là tìm
    if (fin.value.trim().replace(/^@/, '').toLowerCase() !== q) fin.value = q; // đồng bộ khi q bị xoá ở nơi khác
    rows.push(el('div', { className: 'hm-add' }, el('strong', { textContent: '➕ Thêm bạn mới' }), fin, el('small', { textContent: 'Gõ ít nhất 2 ký tự. Người kia sẽ nhận lời mời và cần bấm Chấp nhận.' }))); // thẻ nổi bật ở đầu tab Bạn bè
    if (q.length >= 2) { // đang tìm người
      rows.push(sec('Kết quả tìm kiếm')); // nhãn
      if (found === null) rows.push(el('p', { className: 'hm-empty', textContent: 'Đang tìm…' })); // chờ server
      else if (!found.length) rows.push(el('p', { className: 'hm-empty', textContent: 'Không tìm thấy ai.' })); // không có kết quả
      else found.forEach(p => { // mỗi người một hàng
        const u = String(p.username || '').toLowerCase(); if (!u) return; // bỏ hồ sơ lỗi
        const sent = reqs.outgoing.some(r => r.request.recipient_username === u); // đã gửi lời mời chưa
        rows.push(person(u, pname(p), mine.has(u) ? 'Đã là bạn bè' : sent ? 'Đã gửi lời mời' : '', // dòng phụ theo trạng thái
          mine.has(u) ? btn('Nhắn tin', chatWith(u), 'go') : sent ? el('span') : btn('Kết bạn', guard(async () => { await api('/api/social/requests', { recipient_username: u, message: '' }); say('Đã gửi lời mời kết bạn.'); await loadReqs(); }), 'go'))); // nút theo trạng thái
      }); // hết duyệt kết quả
    } // hết tìm người
    if (reqs.incoming.length) { // lời mời đang chờ mình trả lời
      rows.push(sec('Lời mời kết bạn')); // nhãn
      reqs.incoming.forEach(it => { const u = it.request.requester_username, id = it.request.id; // người gửi + id lời mời
        rows.push(person(u, pname(it.profile), it.request.message || 'Muốn kết bạn với cậu', // dòng phụ là lời nhắn
          btn('Chấp nhận', guard(async () => { await api('/api/social/requests/' + id + '/accept', {}, 'POST'); say('Đã trở thành bạn bè 🎉'); await refreshFriends(); }), 'go'), // chấp nhận
          btn('Từ chối', guard(async () => { await api('/api/social/requests/' + id + '/reject', {}, 'POST'); await loadReqs(); })))); // từ chối
      }); // hết duyệt lời mời
    } // hết lời mời
    const fl = S.friends.filter(f => f.toLowerCase().includes(q)); // bạn bè (lọc theo ô tìm)
    rows.push(sec('Bạn bè (' + fl.length + ')')); // nhãn + số lượng
    if (fl.length) rows.push(el('p', { className: 'hm-meta hm-pad', textContent: 'Bấm “⚙️ Cài đặt” để chọn bạn được xem gì của cậu, chặn hoặc huỷ kết bạn.' })); // chỉ chỗ cài đặt
    if (!fl.length) rows.push(el('p', { className: 'hm-empty', textContent: q ? 'Không có bạn nào khớp.' : 'Chưa có bạn bè. Gõ tên vào ô tìm kiếm để kết bạn nhé.' })); // gợi ý khi trống
    fl.forEach(f => { const r = person(f, f, 'Bạn bè', btn('💬 Nhắn tin', chatWith(f), 'go'), btn('⚙️ Cài đặt', () => openPerms(f))); r.classList.add('stack'); rows.push(r); }); // mỗi bạn một hàng: Nhắn tin + Cài đặt (xếp dòng dưới tên cho đủ chỗ)
    if (reqs.outgoing.length && q.length < 2) { rows.push(sec('Đã gửi lời mời')); reqs.outgoing.forEach(it => rows.push(person(it.request.recipient_username, pname(it.profile), 'Đang chờ đồng ý'))); } // lời mời mình đã gửi
    const had = fin && document.activeElement === fin; // đang gõ trong ô thêm bạn không
    root.list.replaceChildren(...rows); // vẽ ra
    if (had) fin.focus(); // vẽ lại xong trả con trỏ về ô đang gõ
  } // hết drawFriends
  async function create(body) { // tạo chat (dm/nhóm) qua backend
    const { id } = await api('/api/messenger/conversations', body); // server kiểm tra bạn bè rồi tạo bằng service key
    await loadList(); // tải lại danh sách
    if (id) await openConv(id); // có id thì mở luôn
  } // hết create

  /* ---------- Khung chat ---------- */
  function showHeader() { // vẽ đầu khung chat + hiện ô nhập (dùng chung cho chat thật và bản nháp Admin)
    const sub = cur.kind === 'group' ? cur.chat_members.length + ' thành viên' : cur.kind === 'admin' ? (ses.is_admin ? 'Hỗ trợ người dùng' : 'Đội ngũ Admin') : 'Bạn bè'; // dòng phụ theo loại chat
    root.peer.replaceChildren(avatar(nameOf(cur), true), el('div', {}, el('strong', { textContent: nameOf(cur) }), el('small', { textContent: sub }))); // avatar + tên + dòng phụ
    root.form.hidden = false; root.phone.hidden = false; // hiện ô nhập + nút gọi ngay (bản nháp Admin sẽ được tạo thật khi gọi/gửi)
    root.notes.hidden = !(cur.kind === 'admin' && !ses.is_admin); // nút 📢 thông báo Admin cũ chỉ hiện trong chat Admin của người dùng
    root.panel.hidden = true; root.log.hidden = false; // tắt khung thư/quyền, hiện lại nhật ký chat
    root.pick.hidden = true; root.win.classList.add('chat'); // đóng form nhóm; trên mobile chuyển sang khung chat
  } // hết showHeader
  async function openConv(id) { // mở một cuộc trò chuyện có sẵn
    cur = convs.find(c => c.id === id); // tìm chat theo id
    if (!cur) return; // không thấy thì thôi
    showHeader(); drawList(); await loadMsgs(); // vẽ đầu, danh sách rồi tải tin nhắn
    markRead(id); // mở chat là đã đọc
  } // hết openConv
  async function openAdmin() { // mở chat với Admin: bấm là hiện khung chat + nút gọi ngay, Admin chưa cần nhắn trước
    if (!db) { await connect(); await loadList(); } // chưa kết nối (hoặc lần trước lỗi) thì kết nối lại ở đây
    if (ses.is_admin) return say('Cậu là Admin: tin nhắn hỗ trợ của mọi người sẽ hiện trong danh sách bên trái.'); // Admin không tự nhắn mình
    const mine = convs.find(isMine); // đã có cuộc hỗ trợ trước đó chưa
    if (mine) return openConv(mine.id); // có rồi thì mở lại
    cur = { id: null, kind: 'admin', draft: true, dm_key: 'admin:' + ses.username, chat_members: [] }; // chưa có: dựng bản nháp, chỉ tạo thật khi gửi tin đầu tiên
    seen = new Set(); tail = null; // xoá trạng thái gom cụm
    root.log.replaceChildren(el('p', { className: 'hm-empty', textContent: 'Chào cậu 👋 Nhắn cho Admin Hân để được hỗ trợ nhé.' })); // lời chào thay cho nhật ký trống
    showHeader(); drawList(); // vẽ đầu khung + tô hàng Admin
    root.input.focus(); // đưa con trỏ vào ô nhập để gõ luôn
  } // hết openAdmin
  async function ensureConv() { // đảm bảo cuộc trò chuyện đã tồn tại trước khi gửi (bản nháp Admin thì tạo ở đây)
    if (!cur) throw new Error('Cậu chọn một cuộc trò chuyện trước nhé.'); // chưa mở chat nào
    if (!cur.draft) return cur.id; // chat thật: dùng id sẵn có
    const { id } = await api('/api/messenger/conversations', { kind: 'admin' }); // tạo cuộc hỗ trợ Admin phía server
    if (!id) throw new Error('Không tạo được cuộc trò chuyện với Admin.'); // server không trả id
    await loadList(); // tải lại để có bản thật
    cur = convs.find(c => c.id === id) || cur; // chuyển từ bản nháp sang bản thật
    if (cur.draft) throw new Error('Chưa mở được cuộc trò chuyện, cậu thử lại nhé.'); // vẫn chưa thấy (hiếm)
    showHeader(); // vẽ lại đầu khung (bật nút gọi)
    return id; // trả id thật
  } // hết ensureConv
  async function loadMsgs() { // tải 100 tin gần nhất
    const id = cur.id; // nhớ id để kiểm tra chuyển chat giữa chừng
    const { data, error } = await db.from('chat_messages').select('*').eq('conversation_id', id).order('created_at', { ascending: false }).limit(100); // lấy tin mới nhất trước
    if (error) throw error; // lỗi thì ném ra
    if (!cur || cur.id !== id) return; // người dùng đã sang chat khác thì bỏ kết quả này
    seen = new Set(); tail = null; root.log.replaceChildren(); // xoá nhật ký cũ và trạng thái gom cụm
    data.reverse().forEach(addMsg); // đảo lại thứ tự cũ → mới rồi vẽ
  } // hết loadMsgs
  function addMsg(m) { // vẽ một tin nhắn theo kiểu Messenger
    if (seen.has(m.id)) return; // tin đã vẽ rồi (do realtime + insert trùng) thì bỏ
    seen.add(m.id); // đánh dấu đã vẽ
    const hint = root.log.querySelector('.hm-empty'); if (hint) hint.remove(); // có tin rồi thì bỏ lời chào/gợi ý
    const mine = m.sender === ses.username, t = new Date(m.created_at).getTime(); // tin của mình? + mốc thời gian
    const same = !!tail && tail.sender === m.sender && t - tail.t < 5 * 60000; // cùng người gửi trong 5 phút = cùng một cụm
    if (!tail || t - tail.t > 15 * 60000) root.log.append(el('div', { className: 'hm-time', textContent: new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) })); // cách nhau >15 phút thì chèn mốc giờ ở giữa
    if (!mine && !same && cur && cur.kind === 'group') root.log.append(el('small', { className: 'hm-who', textContent: m.sender })); // trong nhóm: ghi tên người gửi ở đầu cụm
    const box = el('div', { className: 'hm-msg' + (mine ? ' me' : '') + (same ? ' cont' : '') + (m.msg_type === 'image' ? ' img' : ''), title: new Date(t).toLocaleString('vi-VN') }); // bong bóng; rê chuột thấy giờ đầy đủ
    if (same) tail.box.classList.add('cont-next'); // bong bóng liền trước được bo góc nối với bong bóng này
    if (m.msg_type === 'image') { // tin ảnh
      box.append(el('img', { src: m.media_url, alt: 'Ảnh đã gửi', loading: 'lazy', onclick: () => { // ảnh tải lười, bấm để phóng to
        const z = el('div', { className: 'hm-zoom', onclick: () => z.remove() }, el('img', { src: m.media_url, alt: 'Ảnh phóng to' })); // lớp phủ phóng to, bấm để đóng
        root.box.append(z); // gắn lớp phủ vào cửa sổ Messenger
      } })); // hết ảnh
    } else if (m.msg_type === 'call') { // tin thẻ cuộc gọi
      box.append(el('div', { className: 'hm-callcard' }, el('b', { textContent: (callKind(m.body) === 'video' ? '📹 Cuộc gọi video' : '📞 Cuộc gọi thoại') }), el('small', { textContent: (mine ? 'Bạn' : m.sender) + ' đã bắt đầu cuộc gọi' + (cur && cur.kind === 'group' ? ' nhóm' : '') }), btn('Tham gia cuộc gọi', () => joinCall(m.body), 'go'))); // nút vào phòng (m.body là mã phòng)
    } else box.append(m.body); // tin chữ: append chuỗi = text thuần, không chạy HTML
    root.log.append(box); // thêm vào khung
    tail = { sender: m.sender, t, box }; // nhớ tin cuối để gom cụm cho tin sau
    root.log.scrollTop = root.log.scrollHeight; // cuộn xuống tin mới nhất
  } // hết addMsg
  async function send(msg_type, body, media_url = null, conversation_id = null) { // gửi tin vào Supabase
    const cid = conversation_id || await ensureConv(); // chưa có chat thật (bản nháp Admin) thì tạo trước
    const { data, error } = await db.from('chat_messages').insert({ conversation_id: cid, sender: ses.username, msg_type, body, media_url }).select().single(); // chèn và lấy lại dòng vừa tạo
    if (error) throw error; // lỗi thì ném ra
    touch(data); // cập nhật tin cuối + đưa chat lên đầu
    if (cur && cur.id === cid) addMsg(data); // vẽ ngay tin của mình nếu vẫn đang ở chat đó
  } // hết send
  async function sendImage(file) { // kiểm tra + upload ảnh lên Cloudinary
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Chỉ gửi được ảnh JPG, PNG hoặc WEBP.'); // kiểm tra định dạng
    if (file.size > 3 * 1024 * 1024) throw new Error('Ảnh phải từ 3MB trở xuống.'); // kiểm tra dung lượng ≤ 3MB
    const target = await ensureConv(), form = new FormData(); // nhớ chat đích phòng khi người dùng đổi chat lúc đang upload
    form.append('file', file); form.append('upload_preset', PRESET); // gói file + preset
    say('Đang gửi ảnh…'); // báo đang tải
    const r = await fetch(CLOUD, { method: 'POST', body: form }); // upload thẳng lên Cloudinary
    const d = await r.json().catch(() => ({})); // đọc phản hồi
    if (!r.ok || !d.secure_url) throw new Error('Tải ảnh lên không thành công.'); // không có secure_url là thất bại
    await send('image', '', d.secure_url, target); // lưu secure_url vào media_url với msg_type = image
  } // hết sendImage

  /* ---------- Gọi ---------- */
  function joinCall(room) { // mở cửa sổ nổi Jitsi
    if (!/^han-call-[0-9a-f-]{36}-\d+(-[av])?$/.test(room)) return say('Mã phòng không hợp lệ.'); // chỉ nhận mã đúng dạng để tránh nhúng link lạ
    endCall(); // đóng cuộc gọi cũ nếu có
    const url = JITSI + room + (callKind(room) === 'thoại' ? '#config.startWithVideoMuted=true' : ''); // gọi thoại thì tắt camera ngay từ đầu
    const mini = btn('Thu gọn', () => { mini.textContent = call.classList.toggle('mini') ? 'Mở rộng' : 'Thu gọn'; }); // nút thu gọn/mở rộng, đổi chữ theo trạng thái
    call = el('div', { id: 'hm-call' }, // khung nổi
      el('div', {}, btn('Mở tab mới', () => { window.open(url, '_blank', 'noopener'); endCall(); }), mini, btn('Kết thúc', endCall)), // thanh nút: mở tab mới / thu gọn / kết thúc
      el('iframe', { src: url, allow: 'camera; microphone; fullscreen; display-capture; autoplay', title: 'Cuộc gọi' })); // iframe Jitsi có quyền cam/mic
    document.body.append(call); // gắn vào trang
  } // hết joinCall
  function endCall() { if (call) call.remove(); call = null; } // tắt cuộc gọi: gỡ iframe là rời phòng

  /* ---------- Thư + Quyền riêng tư (gộp từ popup Hòm thư cũ) ---------- */
  const fmtDT = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); }; // giờ + ngày ngắn gọn
  function showPanel(title, ...nodes) { // dùng cột phải để hiện thư / quyền riêng tư thay cho khung chat
    cur = null; // không còn chat nào đang mở
    root.peer.replaceChildren(el('strong', { textContent: title })); // tiêu đề
    root.log.hidden = true; root.form.hidden = true; root.phone.hidden = true; root.notes.hidden = true; // ẩn phần chat
    root.panel.replaceChildren(...nodes); root.panel.hidden = false; root.win.classList.add('chat'); // hiện khung nội dung; mobile chuyển sang cột phải
  } // hết showPanel
  function resetMain() { // về trạng thái "chưa chọn gì"
    cur = null; openLid = null; root.panel.hidden = true; root.log.hidden = false; root.form.hidden = true; root.phone.hidden = true; root.notes.hidden = true; // ẩn khung phụ
    root.peer.replaceChildren(el('strong', { textContent: 'Chọn một cuộc trò chuyện' })); // tiêu đề mặc định
    root.log.replaceChildren(el('p', { className: 'hm-empty', textContent: 'Chọn một cuộc trò chuyện để bắt đầu nhắn tin 💬' })); // gợi ý mặc định
    root.win.classList.remove('chat'); drawList(); // mobile quay về danh sách
  } // hết resetMain
  const loadLetters = async () => { const [a, b] = await Promise.all([api('/api/social/letters/inbox'), api('/api/social/letters/sent')]); letters = { in: a.letters || [], sent: b.letters || [] }; if (root) { markTabs(); if (tab === 'letters') drawList(); } }; // tải thư đến + thư đã gửi
  function drawLetters() { // vẽ tab Thư: Thư đến / Đã gửi / Viết thư + danh sách
    const sub = el('div', { className: 'hm-bar hm-sub' }, ...[['in', 'Thư đến'], ['sent', 'Đã gửi']].map(([k, t]) => { const b = btn(t, () => { lbox = k; drawList(); }); if (lbox === k) b.classList.add('on'); return b; }), btn('✉️ Viết thư tay', () => composeLetter(), 'hm-outline')); // hàng nút chọn hộp thư + viết thư (nút viền, khác màu nút đang chọn)
    const who = L => lbox === 'in' ? L.sender_username : L.recipient_username; // người đối diện của thư
    const rows = letters[lbox].filter(L => (who(L) + ' ' + (L.body || '')).toLowerCase().includes(q)).map(L => { // lọc theo ô tìm
      const r = row(avatar(who(L)), who(L), (L.body || '📎 Tệp đính kèm').replace(/\s+/g, ' ').slice(0, 60), fmtDT(L.created_at), openLid === L.id, () => openLetter(L), 0); // mỗi thư một hàng
      if (lbox === 'in' && !L.read_at) r.classList.add('unread'); // thư chưa đọc thì đậm
      return r; // trả hàng
    }); // hết map
    const hint = el('p', { className: 'hm-meta hm-pad', textContent: 'Thư tay là lá thư dài gửi cho một người bạn, họ đọc và trả lời khi rảnh. Muốn nhắn nhanh thì dùng tab Tất cả.' }); // giải thích để khỏi nhầm với chat
    root.list.replaceChildren(sub, hint, ...(rows.length ? rows : [el('p', { className: 'hm-empty', textContent: lbox === 'in' ? 'Chưa có thư nào gửi đến.' : 'Cậu chưa gửi thư nào.' })])); // vẽ ra
  } // hết drawLetters
  function openLetter(L) { // đọc một thư ở cột phải
    const incomingBox = lbox === 'in', other = incomingBox ? L.sender_username : L.recipient_username; // thư đến hay đã gửi
    openLid = L.id; // nhớ thư đang mở để tô hàng
    const nodes = [el('div', { className: 'hm-meta', textContent: (incomingBox ? 'Từ @' : 'Gửi tới @') + other + ' · ' + fmtDT(L.created_at) }), el('div', { className: 'hm-letter-body', textContent: L.body || '(Thư không có nội dung chữ)' })]; // thông tin + nội dung
    if (L.attachment_url && /^https?:\/\//i.test(L.attachment_url)) nodes.push(el('a', { href: L.attachment_url, target: '_blank', rel: 'noopener noreferrer', textContent: '📎 Mở tệp đính kèm' })); // chỉ nhận link http(s)
    nodes.push(el('div', { className: 'hm-act' }, btn(incomingBox ? '↩︎ Trả lời' : '✉️ Viết thư mới', () => composeLetter(other, incomingBox ? L.id : null), 'go'), btn('💬 Nhắn tin', chatWith(other)))); // nút hành động
    showPanel(incomingBox ? 'Thư từ @' + other : 'Thư gửi @' + other, ...nodes); drawList(); // hiện thư + tô hàng
    if (incomingBox && !L.read_at) api('/api/social/letters/' + L.id + '/read', {}, 'POST').then(() => { L.read_at = new Date().toISOString(); markTabs(); drawList(); }).catch(() => {}); // đánh dấu đã đọc
  } // hết openLetter
  function composeLetter(to, replyId) { // form viết thư
    if (!ses || !ses.friends.length) return showPanel('Viết thư tay', el('p', { className: 'hm-meta', textContent: 'Cậu cần có bạn bè để gửi thư tay. Qua tab Bạn bè để tìm người nhé.' })); // chưa có bạn
    const sel = el('select', {}, ...ses.friends.map(f => el('option', { value: f, textContent: '@' + f }))); // chọn người nhận
    if (to) sel.value = to; // có sẵn người nhận (trả lời)
    const ta = el('textarea', { placeholder: 'Viết thư tay cho bạn…', maxLength: 5000, rows: 8 }); // nội dung thư
    showPanel('✉️ Viết thư tay', el('div', { className: 'hm-meta', textContent: 'Người nhận' }), sel, ta, el('div', { className: 'hm-act' }, btn('Gửi thư', guard(async () => { // nút gửi
      if (!ta.value.trim()) throw new Error('Thư chưa có nội dung nhé.'); // thiếu nội dung
      await api('/api/social/letters', { recipient_username: sel.value, body: ta.value.trim(), reply_to_id: replyId || null }); // server kiểm tra bạn bè + quyền nhận thư
      say('Đã gửi thư ✉️'); lbox = 'sent'; tab = 'letters'; await loadLetters(); resetMain(); // gửi xong về hộp Đã gửi
    }), 'go'))); // hết form
  } // hết composeLetter
  const PERMS = [['can_view_profile', 'Xem hồ sơ của tôi'], ['can_view_garden', 'Xem khu vườn của tôi'], ['can_view_personality', 'Xem tính cách Hân của tôi'], ['can_view_memories', 'Xem ký ức của tôi'], ['can_use_shared_context_with_han', 'Dùng ngữ cảnh của tôi khi trò chuyện với Hân'], ['can_receive_letters', 'Gửi thư tay cho tôi']]; // các quyền riêng tư: khoá + nhãn
  const openPerms = guard(async u => { // quyền riêng tư với một người bạn
    const d = await api('/api/social/permissions/' + encodeURIComponent(u)), mp = d.my_permissions || {}; // quyền mình đang cho người đó
    const sw = PERMS.map(([k, t]) => { // mỗi quyền một công tắc
      const c = el('input', { type: 'checkbox', checked: mp[k] ?? (k === 'can_receive_letters') }); // mặc định chỉ nhận thư là bật
      c.onchange = guard(async () => { try { await api('/api/social/permissions/' + encodeURIComponent(u), { [k]: c.checked }, 'PUT'); } catch (e) { c.checked = !c.checked; throw e; } }); // lỗi thì trả công tắc về
      return el('label', { className: 'hm-switch' }, c, el('span', { textContent: '@' + u + ' được phép: ' + t })); // nhãn
    }); // hết công tắc
    showPanel('⚙️ Cài đặt riêng tư · @' + u, el('p', { className: 'hm-meta', textContent: 'Kết bạn không đồng nghĩa chia sẻ dữ liệu. Cậu tự bật/tắt từng quyền cho người này.' }), ...sw, // giải thích + công tắc
      el('div', { className: 'hm-act' }, btn('💬 Nhắn tin', chatWith(u), 'go'),
        btn('Chặn', guard(async () => { if (!confirm('Chặn @' + u + '?')) return; await api('/api/social/block/' + encodeURIComponent(u), {}, 'POST'); say('Đã chặn @' + u); await refreshFriends(); resetMain(); })), // chặn
        btn('Huỷ kết bạn', guard(async () => { if (!confirm('Huỷ kết bạn với @' + u + '?')) return; await api('/api/social/friends/' + encodeURIComponent(u), {}, 'DELETE'); say('Đã huỷ kết bạn.'); await refreshFriends(); resetMain(); })))); // huỷ kết bạn
  }); // hết openPerms

  /* ---------- Tạo nhóm ---------- */
  function groupForm() { // form tạo nhóm trong cột trái
    const title = el('input', { placeholder: 'Tên nhóm', maxLength: 60 }); // ô tên nhóm
    const extra = el('input', { placeholder: 'Username bạn bè, cách nhau dấu phẩy' }); // ô nhập thêm username
    const checks = ses.friends.map(f => el('label', {}, el('input', { type: 'checkbox', value: f }), ' ' + f)); // checkbox cho từng bạn
    root.pick.replaceChildren(title, ...checks, extra, btn('Tạo nhóm', guard(async () => { // dựng form + nút Tạo nhóm
      const members = checks.map(l => l.firstChild).filter(c => c.checked).map(c => c.value) // lấy bạn đã tích
        .concat(extra.value.split(',').map(s => s.trim().replace(/^@/, '').toLowerCase()).filter(Boolean)); // cộng username gõ tay (bỏ @, viết thường)
      if (!title.value.trim() || !members.length) throw new Error('Cậu nhập tên nhóm và chọn ít nhất 1 bạn nhé.'); // thiếu tên hoặc thành viên thì báo
      await create({ kind: 'group', title: title.value.trim(), members }); // server sẽ từ chối nếu ai đó không phải bạn bè
      root.pick.hidden = true; // đóng form
    }), 'go'), btn('Hủy', () => { root.pick.hidden = true; })); // nút Hủy
    root.pick.hidden = false; // hiện form
  } // hết groupForm

  /* ---------- Dựng cửa sổ ---------- */
  function build() { // dựng DOM một lần
    const tabs = [['all', 'Tất cả'], ['group', 'Nhóm'], ['friends', 'Bạn bè'], ['letters', 'Thư tay']] // Tất cả (gồm Admin), Nhóm, Bạn bè (tìm người, lời mời, quyền riêng tư), Thư (đến / đã gửi / viết thư)
      .map(([k, t]) => { const b = btn(t, guard(async () => { tab = k; q = ''; root.search.value = ''; found = null; drawList(); if (k === 'friends') await loadReqs(); if (k === 'letters') await loadLetters(); })); b.dataset.k = k; return b; }); // mỗi tab là nút, bấm thì đổi tab và vẽ lại
    const old = id => () => { close(); passOld = true; document.getElementById(id)?.click(); passOld = false; }; // mở chức năng cũ (lời mời kết bạn, thông báo Admin cũ) bằng cách bấm hộ nút gốc
    const list = el('div', { className: 'hm-list' }), pick = el('div', { className: 'hm-pick', hidden: true }); // vùng danh sách + vùng form nhóm
    const search = el('input', { className: 'hm-search', placeholder: '🔍 Tìm kiếm cuộc trò chuyện', oninput: () => { q = search.value.trim().toLowerCase(); if (tab === 'friends') searchPeople(); else drawList(); } }); // ô tìm kiếm lọc theo tên
    const peer = el('div', { className: 'hm-peer' }, el('strong', { textContent: 'Chọn một cuộc trò chuyện' })); // khối avatar + tên trên đầu khung chat
    const panel = el('div', { className: 'hm-panel', hidden: true }); // khung phụ ở cột phải (thư, quyền riêng tư)
    const log = el('div', { className: 'hm-log' }, el('p', { className: 'hm-empty', textContent: 'Chọn một cuộc trò chuyện để bắt đầu nhắn tin 💬' })); // nhật ký chat, ban đầu hiện gợi ý
    const input = el('input', { className: 'hm-in', placeholder: 'Aa', maxLength: 2000 }); // ô nhập tin, tối đa 2000 ký tự
    const file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true }); // ô chọn ảnh ẩn
    file.onchange = guard(async () => { const f = file.files[0]; file.value = ''; if (f) await sendImage(f); }); // chọn xong thì gửi, reset để chọn lại cùng ảnh được
    const form = el('form', { className: 'hm-bar', hidden: true }, btn('🖼️', () => file.click(), 'hm-round'), file, input, el('button', { textContent: '➤', className: 'go hm-round', title: 'Gửi' })); // thanh nhập: nút ảnh + ô nhập + nút gửi tròn
    form.onsubmit = guard(async e => { // khi bấm Gửi/Enter
      e.preventDefault(); // không tải lại trang
      const text = input.value.trim(); if (!text) return; // tin rỗng thì bỏ
      input.value = ''; // xoá ô nhập cho mượt
      try { await send('text', text); } catch (err) { input.value = text; throw err; } // lỗi thì trả chữ lại ô nhập để không mất tin
    }); // hết onsubmit
    const startCall = k => guard(async () => { const id = await ensureConv(); const room = `han-call-${id}-${Date.now()}-${k}`; await send('call', room, null, id); joinCall(room); }); // gửi thẻ call cho cả chat/nhóm rồi tự vào phòng luôn
    const voice = btn('📞', startCall('a'), 'hm-round'); voice.title = 'Gọi thoại'; // nút gọi thoại
    const video = btn('📹', startCall('v'), 'hm-round'); video.title = 'Gọi video'; // nút gọi video
    const phone = el('span', { className: 'hm-calls', hidden: true }, voice, video); // cụm 2 nút gọi, ẩn tới khi mở chat (dùng chung cho chat riêng và nhóm)
    const notes = btn('📢', old('accountMenuAdminMessagesBtn'), 'hm-round'); notes.hidden = true; notes.title = 'Thông báo Admin cũ'; // lối vào thông báo Admin cũ, đặt ngay trong chat Admin
    const back = btn('‹', () => win.classList.remove('chat'), 'hm-round hm-back'); // nút quay lại danh sách (mobile)
    const win = el('div', { className: 'hm-win' }, // cửa sổ chính
      el('div', { className: 'hm-side' }, // cột trái
        el('div', { className: 'hm-bar' }, el('b', { className: 'hm-head', textContent: 'Đoạn chat' }), btn('＋ Bạn', guard(async () => { tab = 'friends'; q = ''; found = null; drawList(); if (fin) fin.focus(); await loadReqs(); })), btn('＋ Nhóm', groupForm), btn('✕', close, 'hm-round')), // đầu cột: tiêu đề, thêm bạn, tạo nhóm, đóng
        search, el('div', { className: 'hm-bar hm-tabs' }, ...tabs), pick, list), // ô tìm, hàng tab, form nhóm, danh sách (thư + quyền riêng tư đã gộp vào các tab)
      el('div', { className: 'hm-main' }, el('div', { className: 'hm-bar' }, back, peer, notes, phone, btn('✕', close, 'hm-round')), log, panel, form)); // cột phải: thanh tiêu đề + nhật ký + ô nhập
    const box = el('div', { id: 'hm', hidden: true }, win); // lớp phủ ngoài cùng
    const host = document.getElementById('shellStage'); // vùng nội dung bên phải thanh điều hướng
    if (host) { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; box.classList.add('hm-docked'); host.append(box); } // gắn vào vùng nội dung: thanh trái và các tab khác không bị che
    else document.body.append(box); // không tìm thấy thì quay về kiểu phủ toàn trang
    [document.documentElement, document.body].forEach(n => new MutationObserver(applyTone).observe(n, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })); // đổi giao diện sáng/tối trong app thì Messenger đổi theo
    root = { box, win, search, tabs, list, pick, peer, log, panel, form, phone, notes, input }; // giữ tham chiếu để các hàm khác dùng
  } // hết build
  const darkNow = () => { // app đang ở giao diện tối hay sáng? (đọc theo thuộc tính theme, không có thì đo độ sáng nền)
    const flag = [document.documentElement, document.body].map(n => (n.className || '') + ' ' + (n.dataset.theme || '')).join(' ').toLowerCase(); // class + data-theme của html/body
    if (/dark|toi/.test(flag)) return true; // có chữ dark = tối
    if (/light|default|sang/.test(flag)) return false; // có chữ light/default = sáng
    for (let n = document.getElementById('shellStage'); n; n = n.parentElement) { // đi từ vùng nội dung lên, tìm lớp nền đặc đầu tiên
      const m = getComputedStyle(n).backgroundColor.match(/[\d.]+/g) || []; // rgb(a)
      if (m.length >= 3 && (m.length < 4 || +m[3] > .6)) return (.299 * m[0] + .587 * m[1] + .114 * m[2]) < 110; // nền đủ đặc: đo độ sáng
    } // hết vòng
    return false; // không biết thì để sáng
  }; // hết darkNow
  const applyTone = () => { if (root) root.box.dataset.tone = darkNow() ? 'dark' : 'light'; }; // gắn tone cho Messenger
  let prevTab = null; // tab đang sáng trước khi mở Tin nhắn
  function show() { // hiện Messenger + làm sáng nút Tin nhắn, tắt sáng tab cũ
    root.box.hidden = false; applyTone(); // hiện + đồng bộ sáng/tối với app
    const nav = document.getElementById('hmNavBtn'), a = document.querySelector('.shell-tab.is-active'); // nút Tin nhắn + tab đang sáng
    if (a && a !== nav) { prevTab = a; a.classList.remove('is-active'); } // nhớ rồi tắt sáng tab cũ
    if (nav) nav.classList.add('is-active'); // sáng nút Tin nhắn
  } // hết show
  function close(fromTab) { // đóng; fromTab === true nghĩa là đóng do người dùng bấm sang tab khác (app tự lo tab sáng)
    if (!root || root.box.hidden) return; // chưa mở thì thôi
    root.box.hidden = true; // ẩn (giữ DOM để mở lại nhanh)
    const nav = document.getElementById('hmNavBtn'); if (nav) nav.classList.remove('is-active'); // tắt sáng nút Tin nhắn
    if (prevTab && fromTab !== true) prevTab.classList.add('is-active'); // đóng bằng ✕ thì trả lại tab cũ
    prevTab = null; // xoá nhớ
  } // hết close
  const open = guard(async which => { // mở Messenger; which = 'admin' thì vào thẳng khung chat với Admin
    if (window.requireHanAccount && !window.requireHanAccount()) return; // chưa đăng nhập thì app tự hiện form đăng nhập
    if (!root) build(); // lần đầu mới dựng
    show(); tab = which === 'friends' ? 'friends' : 'all'; drawList(); // hiện ngay + vẽ liền hàng Admin, không chờ mạng
    await connect(); await loadList(); // rồi mới kết nối và tải danh sách thật
    drawList(); // vẽ lại với dữ liệu thật
    if (cur && cur.id) markRead(cur.id); // mở lại đúng chat đang xem thì coi như đã đọc
    loadReqs().catch(() => {}); loadLetters().catch(() => {}); // lấy lời mời kết bạn + thư (không chặn giao diện)
    if (which === 'admin') await openAdmin(); // mở thẳng khung chat Admin (hiện ngay)
  }); // hết open

  // Bắt cú bấm: nút Tin nhắn ở thanh trái + 2 nút cũ (kể cả khi tab Cá nhân "bấm hộ"), chạy trước code cũ
  window.addEventListener('click', e => { // nghe ở window, pha capture; file này nạp đầu tiên nên chạy trước mọi handler cũ
    const t = e.target.closest && e.target.closest('.shell-tab'); if (t && t.id !== 'hmNavBtn') close(true); // bấm sang tab khác (Sảnh, Vườn…) thì đóng Messenger, vẫn để app xử lý tab đó
    const b = e.target.closest && e.target.closest('#hmNavBtn,#hanSocialButton,#accountMenuAdminMessagesBtn'); // có phải bấm vào nút Tin nhắn hoặc 1 trong 2 nút cũ không
    if (!b || passOld) return; // không phải, hoặc đang cố tình cho nút cũ chạy thì bỏ qua
    e.preventDefault(); e.stopImmediatePropagation(); // chặn handler cũ (app_shell.js cũng không xử lý nút Tin nhắn như một tab)
    open(b.id === 'accountMenuAdminMessagesBtn' ? 'admin' : b.id === 'hanSocialButton' ? 'friends' : 'all'); // nút Tin Admin cũ → vào thẳng Admin; còn lại → danh sách chung
  }, true); // true = pha capture

  // Đổi tài khoản: bỏ hết dữ liệu của người trước
  window.addEventListener('han:account:changed', () => { // app phát sự kiện này khi đổi/đăng xuất tài khoản
    if (db) db.removeAllChannels(); // ngắt realtime
    if (root) root.box.remove(); // xoá giao diện cũ
    endCall(); prevTab = null; // tắt cuộc gọi
    unread = {}; rd = null; updateBadge(); // xoá số chưa đọc của người trước
    db = ses = root = cur = tail = null; convs = []; last = {}; seen = new Set(); reqs = { incoming: [], outgoing: [] }; letters = { in: [], sent: [] }; lbox = 'in'; openLid = null; found = null; q = ''; // xoá sạch trạng thái
  }); // hết handler
  function boot(n = 0) { // chạy nền ngay khi vào trang: kết nối realtime để có huy hiệu +N dù chưa mở Messenger
    if (db || !localStorage.getItem(TOKEN_KEY)) return; // đã kết nối hoặc chưa đăng nhập thì thôi
    if (!window.supabase) { if (n < 6) setTimeout(() => boot(n + 1), 1500); return; } // thư viện Supabase chưa nạp xong thì đợi
    connect().then(loadList).catch(e => console.warn('[messenger] chạy nền:', e && e.message)); // lỗi thì im lặng, lần mở Messenger sẽ thử lại
  } // hết boot
  window.addEventListener('han:account:changed', () => setTimeout(boot, 800)); // đăng nhập/đổi tài khoản xong thì chạy nền lại
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 1500)); else setTimeout(boot, 1500); // chạy nền khi trang tải xong
  window.HanMessenger = { open, close }; // cho code khác gọi tay nếu cần
})(); // chạy ngay
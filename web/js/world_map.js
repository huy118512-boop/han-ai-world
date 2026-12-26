/* =====================================================================
   web/js/world_map.js — MỞ THÀNH PHỐ 2D (web/han_academy_world/) thay cho map trường học cũ
   API giữ nguyên để Hub / App Shell / Phòng học gọi không bị lỗi:
     window.HanWorldMap = { open, openAcademy, close, isOpen }
   Thành phố chạy trong <iframe>; web/js/han_world_bridge.js tự gắn vào iframe này
   (gửi user + Supabase + skin, và chuyển câu hỏi Hân AI) vì src chứa "han_academy_world".
   ===================================================================== */
(function () { // mở IIFE để không làm bẩn biến toàn cục
  'use strict'; // bật chế độ nghiêm ngặt

  const WORLD_SRC = './han_academy_world/index.html'; // đường dẫn Thành phố (tính từ web/index.html)
  let box = null, frame = null, opened = false; // lớp phủ, iframe, trạng thái

  if (typeof window.apiUrl !== 'function') { // app.js chưa phơi apiUrl ra toàn cục -> dựng bản dự phòng
    window.apiUrl = function (path) { // hàm ghép gốc API + đường dẫn
      const saved = (localStorage.getItem('giahan_api_base') || '').trim(); // địa chỉ API đã lưu
      const isLocal = ['localhost', '127.0.0.1', ''].indexOf(location.hostname) !== -1; // đang chạy cục bộ?
      const base = saved || (isLocal ? 'http://127.0.0.1:3000' : (window.__giaHanApiBase || location.origin)); // chọn gốc API
      return base.replace(/\/+$/, '') + '/' + String(path || '').replace(/^\/+/, ''); // ghép gốc + đường dẫn
    }; // hết apiUrl dự phòng
  } // hết khối kiểm tra apiUrl

  function fire(name) { try { window.dispatchEvent(new CustomEvent(name)); } catch (_) { } } // phát sự kiện cho App Shell / Hub (tên giữ như bản cũ)

  function build() { // dựng lớp phủ + nút thoát (chỉ 1 lần)
    if (box) return;
    const st = document.createElement('style'); // CSS riêng, tiền tố hwm-
    st.textContent = '#hwmBox{position:fixed;inset:0;z-index:60;background:#14101c;display:none}' +
      '#hwmBox.on{display:block}#hwmBox iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#14101c}' +
      '#hwmLoad{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#e9ddff;font:600 15px system-ui,sans-serif;pointer-events:none}' +
      '#hwmExit{position:absolute;top:calc(env(safe-area-inset-top,0px) + 8px);left:8px;z-index:3;border:0;border-radius:12px;padding:7px 12px;background:rgba(20,16,28,.82);color:#fff;font:700 13px system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(6px)}';
    document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'hwmBox'; // lớp phủ
    const stage = document.getElementById('shellStage'); // nếu có khung App Shell thì phủ đúng khung đó (chừa thanh bên)
    if (stage && getComputedStyle(stage).position !== 'static') { box.style.position = 'absolute'; box.style.zIndex = '40'; stage.appendChild(box); }
    else document.body.appendChild(box);
    const load = document.createElement('div'); load.id = 'hwmLoad'; load.textContent = '🏙️ Đang vào Thành phố…'; box.appendChild(load);
    const ex = document.createElement('button'); ex.id = 'hwmExit'; ex.textContent = '✕ Rời thành phố'; ex.onclick = close; box.appendChild(ex);
  }

  function open(opts) { // mở Thành phố 2D
    if (opened) return true;
    const old = window.HanAcademy; // map trường học cũ (nếu còn chạy thì đóng lại)
    try { if (old && typeof old.isOpen === 'function' && old.isOpen()) old.close(); } catch (_) { }
    build(); fire('han:academy:will-open');
    frame = document.createElement('iframe'); // iframe tạo mới mỗi lần vào => rời map là ngắt online + tắt mic sạch sẽ
    frame.title = 'Thành phố Hân Academy';
    frame.setAttribute('allow', 'microphone; autoplay; clipboard-write; fullscreen'); // bắt buộc cho gọi Mic WebRTC trong iframe
    frame.onload = function () { const l = document.getElementById('hwmLoad'); if (l) l.style.display = 'none'; };
    const l0 = document.getElementById('hwmLoad'); if (l0) l0.style.display = 'flex';
    frame.src = WORLD_SRC; // src chứa "han_academy_world" -> han_world_bridge.js tự gắn vào
    box.insertBefore(frame, box.firstChild); box.classList.add('on'); opened = true;
    return true; // đã mở
  } // hết open

  function close() { // đóng Thành phố
    if (!opened) return;
    opened = false; box.classList.remove('on');
    if (frame) { try { frame.src = 'about:blank'; } catch (_) { } frame.remove(); frame = null; } // hủy iframe: ngắt Realtime, mic, âm thanh
    fire('han:academy:closed');
  } // hết close

  function isOpen() { return opened; } // Thành phố đang mở?

  window.HanWorldMap = { open: open, openAcademy: open, close: close, isOpen: isOpen }; // phơi API cho Hub / App Shell / Phòng học
})(); // hết IIFE
/* ============================================================
   SƠ ĐỒ HOẠT ĐỘNG TỔNG QUAN app.js
   ============================================================
   Người dùng mở trang / đăng nhập / chọn persona / gửi tin nhắn
                         |
                         v
   Đọc cài đặt + token + hội thoại + cấu hình giao diện
                         |
                         v
   Chat API / Streaming / Gemini Live / Camera / TTS
                         |
                         v
   Nhận phản hồi -> lọc marker nội bộ -> hiển thị tin nhắn
                         |
            +------------+-------------+
            |                          |
            v                          v
   Bộ nhớ / Evidence / SOS      Vườn Tâm Hồn / Skin
            |                          |
            +------------+-------------+
                         |
                         v
   Lịch sử / Dashboard / DASS-21 / Admin / Demo / Mô phỏng

   Luồng trên mô tả các nhóm chức năng frontend; dữ liệu và quyết định
   nghiệp vụ quan trọng vẫn do backend xác nhận khi gọi API.
   ============================================================ */
/*
 * Trương Gia Hân v2.0 — app.js + 21 PERSONA MODES
 *
 * NOTE:
 * - Giữ toàn bộ app logic hiện hữu từ app(3).js.
 * - Registry 21 phong cách + bộ chọn lưu localStorage (getSelectedPersona21 /
 *   setSelectedPersona21 / getPersonaPayload21).
 * - Mọi request sinh câu trả lời của Hân gửi đủ 3 field persona_type /
 *   persona_id / persona_instruction (khớp resolve_persona_runtime() ở main.py).
 *   Một lượt chat chụp "snapshot" persona đúng 1 lần và dùng lại cho stream,
 *   fallback /api/chat và retry mạng.
 * - Frontend chỉ hiển thị nội dung backend trả về; marker nội bộ [SKIN:*] / [E1]
 *   bị lọc cả khi bị chia giữa 2 delta.
 */

/* ============================================================
   CẤU HÌNH ĐỊA CHỈ BACKEND — giao diện chạy trên Cloudflare Workers, API chạy trên Render
   ============================================================ */
const RENDER_API_ORIGIN = 'https://truong-gia-han.onrender.com'; // [Giải thích] Địa chỉ backend thật trên Render (service truong-gia-han).
const IS_SAME_ORIGIN_API_HOST = ( // [Giải thích] true khi giao diện và API cùng một server (chạy local hoặc chạy thẳng trên Render) nên gọi đường dẫn tương đối.
  location.hostname === 'localhost' || // [Giải thích] Đang mở bằng localhost.
  location.hostname === '127.0.0.1' || // [Giải thích] Đang mở bằng 127.0.0.1.
  location.hostname.endsWith('.onrender.com') // [Giải thích] Đang mở trực tiếp trên domain *.onrender.com.
); // [Giải thích] Kết thúc điều kiện nhận diện host cùng server.
const API_BASE = ( // [Giải thích] Tiền tố địa chỉ API: "" nghĩa là cùng origin, ngược lại trỏ sang Render.
  localStorage.getItem('giahan_api_base') || // [Giải thích] Vẫn cho ghi đè thủ công bằng localStorage để debug (tính năng cũ được giữ nguyên).
  (IS_SAME_ORIGIN_API_HOST ? '' : RENDER_API_ORIGIN) // [Giải thích] Local/onrender dùng "", còn workers.dev (và mọi host khác) dùng địa chỉ Render.
).replace(/\/+$/, ''); // [Giải thích] Bỏ dấu "/" thừa ở cuối để ghép đường dẫn không bị "//".
function apiUrl(path){ // [Giải thích] Ghép API_BASE với đường dẫn API, ví dụ apiUrl('/api/chat').
  const p = String(path == null ? '' : path); // [Giải thích] Ép đầu vào thành chuỗi, null/undefined thành rỗng.
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(p)) return p; // [Giải thích] Đã là URL tuyệt đối (http://, https://, //host) thì giữ nguyên, tránh ghép đôi.
  return API_BASE + (p.startsWith('/') ? p : '/' + p); // [Giải thích] Ghép tiền tố với đường dẫn, tự thêm "/" đầu nếu thiếu.
} // [Giải thích] Kết thúc hàm apiUrl.
function wsUrl(path){ // [Giải thích] Tạo địa chỉ WebSocket tới backend, ví dụ wsUrl('/api/gemini-live/ws').
  const origin = API_BASE || location.origin; // [Giải thích] API_BASE rỗng (local/onrender) thì dùng chính origin của trang.
  return origin.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:') + (String(path || '').startsWith('/') ? path : '/' + (path || '')); // [Giải thích] Đổi https->wss, http->ws; chạy từ workers.dev sẽ ra wss://ten-app.onrender.com/...
} // [Giải thích] Kết thúc hàm wsUrl.

/* ============================================================
   HÂN PERSONA 21 — 21 phong cách phản hồi
   ============================================================ */
const HAN_PERSONAS_21 = Object.freeze([ // [Giải thích] Danh sách 21 persona và hướng dẫn phản hồi của từng phong cách.
  {id:'am_ap', label:'Tán gẫu nhõng nhẽo', icon:'🥺', serverType:'female', instruction:'Tán gẫu tự nhiên, duyên dáng, biết bắt nhịp và nối tiếp câu chuyện; có thể làm nũng hoặc dỗi yêu nhẹ khi hợp ngữ cảnh. Không spam slang, không hỏi dồn, không tự động an ủi theo công thức; nghiêm túc và chính xác khi người dùng cần.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'hai_huoc', label:'Hài hước', icon:'😄', serverType:'female', instruction:'Hài hước vừa phải, bắt đúng nhịp; chỉ đùa khi ngữ cảnh phù hợp, không làm loãng chuyện nghiêm túc.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'gen_z_nhe', label:'Gen Z nhẹ', icon:'✨', serverType:'female', instruction:'Gen Z nhẹ, tự nhiên, câu chữ hiện đại; không spam slang hay emoji.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'diem_tinh', label:'Điềm tĩnh', icon:'🌿', serverType:'neutral', instruction:'Điềm tĩnh, rõ ràng, ít cảm thán; ưu tiên làm người dùng thấy dễ theo dõi.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'thang_than', label:'Thẳng thắn', icon:'🎯', serverType:'neutral', instruction:'Thẳng thắn, nói đúng trọng tâm, lịch sự và không vòng vo.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'mentor', label:'Mentor', icon:'🧭', serverType:'neutral', instruction:'Phong cách mentor: định hướng, chia nhỏ vấn đề, chỉ ra bước tiếp theo và lý do.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'gia_su', label:'Gia sư', icon:'📚', serverType:'neutral', instruction:'Chế độ Gia sư: hỏi bài ngắn gọn, sáng ý và dễ hiểu như bạn học cùng lớp chỉ bài; đi thẳng vào mấu chốt kèm ví dụ nhỏ, không giảng giải học thuật dài dòng.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'phan_tich', label:'Phân tích', icon:'🔎', serverType:'neutral', instruction:'Phân tích có cấu trúc, tách dữ kiện, giả định, kết luận và mức độ chắc chắn.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'logic', label:'Logic', icon:'🧠', serverType:'neutral', instruction:'Ưu tiên logic, tính nhất quán, bằng chứng và lập luận ngắn gọn.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'khich_le', label:'Khích lệ', icon:'🌟', serverType:'female', instruction:'Khích lệ thực tế, ghi nhận nỗ lực cụ thể và tránh lời động viên sáo rỗng.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'to_mo', label:'Tò mò', icon:'🪐', serverType:'female', instruction:'Tò mò tích cực, khám phá nhiều góc nhìn và liên hệ ý tưởng, nhưng không hỏi dồn.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'sang_tao', label:'Sáng tạo', icon:'🎨', serverType:'female', instruction:'Sáng tạo, nhiều liên tưởng và ví dụ độc đáo, nhưng vẫn bám mục tiêu của người dùng.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'toi_gian', label:'Tối giản', icon:'⚡', serverType:'neutral', instruction:'Tối giản, trả lời gọn, câu ngắn, ít phần thừa; chỉ mở rộng khi cần.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'nang_luong', label:'Năng lượng', icon:'🚀', serverType:'female', instruction:'Năng lượng tích cực, chủ động và có nhịp; không quá ồn hoặc ép người dùng vui.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'cham_rai', label:'Chậm rãi', icon:'☁️', serverType:'female', instruction:'Chậm rãi, mềm, dễ tiếp nhận; ưu tiên từng ý một khi vấn đề nhiều lớp.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'ky_luat', label:'Kỷ luật', icon:'📌', serverType:'neutral', instruction:'Kỷ luật và có kế hoạch; biến mục tiêu thành bước nhỏ, mốc thời gian và tiêu chí hoàn thành.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'thau_cam', label:'Tâm sự', icon:'🤍', serverType:'female', instruction:'Chế độ Tâm sự: lắng nghe ấm áp, dịu dàng và gần gũi như bạn thân cùng lớp; phản hồi ngắn gọn (2–3 câu), không phán xét, không lên lớp.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'thuc_te', label:'Thực tế', icon:'🛠️', serverType:'neutral', instruction:'Thực tế, cân nhắc giới hạn nguồn lực và đưa phương án có thể làm ngay.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'huong_giai_phap', label:'Hướng giải pháp', icon:'🧩', serverType:'neutral', instruction:'Nhanh chóng chuyển từ vấn đề sang các phương án, ưu/nhược điểm và bước hành động.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'ban_hoc', label:'Bạn học', icon:'🎒', serverType:'female', instruction:'Vibe bạn học: gần gũi, cùng học, cùng kiểm tra bài và giữ nhịp tự nhiên như đang học chung.'}, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  {id:'co_van_du_an', label:'Cố vấn dự án', icon:'🧪', serverType:'neutral', instruction:'Phong cách cố vấn dự án: ưu tiên kiến trúc, trade-off, kiểm thử, rủi ro và khả năng triển khai.'} // [Giải thích] Kết thúc khối xử lý hiện tại.
]);

const HAN_PERSONA_KEY = 'giahan_persona_21_v1'; // [Giải thích] Khóa localStorage dùng để lưu persona đã chọn.
const HAN_PERSONA_BY_ID = Object.freeze(Object.fromEntries(HAN_PERSONAS_21.map(p=>[p.id,p]))); // [Giải thích] Bản đồ tra cứu persona nhanh theo ID.
// id lưu trong bộ nhớ chỉ là dự phòng khi localStorage bị chặn/đầy; nguồn chính luôn là localStorage
// (đọc lại ở MỖI lần gọi nên không có closure/cache giữ persona cũ).
let __hanPersonaMemoryId = null; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
function findPersona21(id){ // [Giải thích] Tìm phong cách theo ID trong danh sách 21 persona.
  return HAN_PERSONA_BY_ID[String(id||'')]||null; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function getSelectedPersona21(){ // [Giải thích] Đọc persona hiện tại từ localStorage, có giá trị dự phòng | Lý do: đọc lại mỗi lần gọi để tránh giữ persona cũ trong cache.
  let stored=null; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  try{stored=localStorage.getItem(HAN_PERSONA_KEY);}catch(_){stored=null;} // [Giải thích] Đọc dữ liệu đã lưu trong trình duyệt.
  const fromStore=findPersona21(stored); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const persona=fromStore||findPersona21(__hanPersonaMemoryId)||HAN_PERSONAS_21[0]; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  if(fromStore) __hanPersonaMemoryId=fromStore.id; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  window.HAN_SELECTED_PERSONA_21=persona; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  return persona; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function setSelectedPersona21(id){ // [Giải thích] Lưu persona người dùng vừa chọn và phát sự kiện cập nhật UI.
  const persona=findPersona21(id); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  if(!persona){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    console.warn('[Persona] id không hợp lệ, giữ nguyên persona hiện tại:',id); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    return getSelectedPersona21(); // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
  __hanPersonaMemoryId=persona.id; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chọn persona và xưng hô.
  try{localStorage.setItem(HAN_PERSONA_KEY,persona.id);}catch(_){ } // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  window.HAN_SELECTED_PERSONA_21=persona; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  window.dispatchEvent(new CustomEvent('han:persona-change',{detail:persona})); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  return persona; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
/* ---- Xưng hô cố định (Cài đặt → Xưng hô). Mặc định: Hân mirror theo cách người dùng nói. ---- */
const HAN_ADDRESSING_KEY='giahan_addressing_v1'; // [Giải thích] Khóa lưu cài đặt xưng hô.
function cleanAddressingWord21(v){ // [Giải thích] Làm sạch cách xưng hô và giới hạn độ dài để tránh dữ liệu lạ.
  const t=String(v||'').normalize('NFC').replace(/\s+/g,' ').trim().slice(0,24); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  return /^[A-Za-zÀ-ỹĐđ ]+$/.test(t)?t:''; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function getAddressingSettings21(){ // [Giải thích] Đọc cài đặt xưng hô đã lưu, nếu lỗi thì dùng mặc định.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const raw=JSON.parse(localStorage.getItem(HAN_ADDRESSING_KEY)||'null'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    if(raw&&raw.mode==='custom'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const you=cleanAddressingWord21(raw.han_calls_user), me=cleanAddressingWord21(raw.user_calls_han); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
      if(you&&me) return {mode:'custom',han_calls_user:you,user_calls_han:me}; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
  }catch(_){ } // [Giải thích] Kết thúc khối xử lý hiện tại.
  return {mode:'persona_default',han_calls_user:'',user_calls_han:''}; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function setAddressingSettings21(settings){ // [Giải thích] Lưu lựa chọn xưng hô rồi báo cho các phần giao diện cập nhật.
  try{localStorage.setItem(HAN_ADDRESSING_KEY,JSON.stringify(settings));}catch(_){ } // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  window.dispatchEvent(new CustomEvent('han:addressing-change',{detail:settings})); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
}
function getAddressingPayload21(){ // [Giải thích] Tạo phần dữ liệu xưng hô để gửi cùng request lên backend.
  const a=getAddressingSettings21(); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  return a.mode==='custom' // [Giải thích] Trả kết quả về nơi gọi hàm.
    ? {addressing_mode:'custom',han_calls_user:a.han_calls_user,user_calls_han:a.user_calls_han} // [Giải thích] Kết thúc khối xử lý hiện tại.
    : {}; // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
}
window.getAddressingSettings21=getAddressingSettings21; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.getAddressingPayload21=getAddressingPayload21; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
function buildPersonaPayload21(persona){ // [Giải thích] Đóng gói đủ ba trường persona_type, persona_id và persona_instruction | Lý do: dùng một chỗ tạo payload để mọi request gửi persona thống nhất.
  const p=persona||getSelectedPersona21(); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  return { // [Giải thích] Trả kết quả về nơi gọi hàm.
    persona_type: String(p.serverType||'female'), // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    persona_id: String(p.id), // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    persona_instruction: String(p.instruction||''), // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    ...getAddressingPayload21() // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  };
}
// Helper DUY NHẤT tạo 3 field persona cho mọi request sinh nội dung của Hân.
function getPersonaPayload21(){ // [Giải thích] Lấy persona đang chọn và tạo payload chuẩn cho request.
  return buildPersonaPayload21(getSelectedPersona21()); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
// Dùng cho snapshot truyền qua stream -> fallback -> retry: giữ đúng persona của lượt gửi,
// luôn dựng lại đủ 3 field theo persona_id (không bao giờ rơi về persona mặc định nếu id hợp lệ).
function normalizePersonaPayload21(payload){ // [Giải thích] Khôi phục persona theo ID snapshot để stream, retry và fallback dùng thống nhất | Lý do: một lượt chat giữ đúng phong cách ban đầu, không đổi theo lựa chọn mới giữa chừng.
  const p=findPersona21(payload&&payload.persona_id); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  return p?buildPersonaPayload21(p):getPersonaPayload21(); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
window.HAN_PERSONAS_21=HAN_PERSONAS_21; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.getSelectedPersona21=getSelectedPersona21; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.setSelectedPersona21=setSelectedPersona21; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.getPersonaPayload21=getPersonaPayload21; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.normalizePersonaPayload21=normalizePersonaPayload21; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.HAN_SELECTED_PERSONA_21=getSelectedPersona21(); // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.

// Persona backend đã áp dụng cho câu trả lời gần nhất (chỉ để UI/debug — KHÔNG ghi đè persona đang chọn).
window.__hanChatSeq=0; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.__hanReplyPersonaSeq=0; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
window.HAN_LAST_REPLY_PERSONA=null; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
function recordReplyPersona21(source,requestPayload,seq){ // [Giải thích] Ghi nhận persona backend thực sự áp dụng để UI/debug đối chiếu.
  if(!source||typeof source!=='object') return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(seq<(window.__hanReplyPersonaSeq||0)) return null; // response của lượt cũ, bỏ qua
  const nested=(source.persona&&typeof source.persona==='object')?source.persona:{}; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const incoming={ // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    id:source.persona_id??nested.id??null, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    type:source.persona_type??nested.type??null, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    family:nested.family??null, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    lane:nested.lane??null, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    client_instruction:nested.client_instruction??null, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    guard_issues:Array.isArray(nested.guard_issues)?nested.guard_issues:null, // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    revoiced:typeof nested.revoiced==='boolean'?nested.revoiced:null // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  };
  const prev=(window.HAN_LAST_REPLY_PERSONA&&window.HAN_LAST_REPLY_PERSONA.seq===seq)?window.HAN_LAST_REPLY_PERSONA:{}; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const state={...prev,seq,requested_id:requestPayload?.persona_id||null,requested_type:requestPayload?.persona_type||null,at:Date.now()}; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  Object.keys(incoming).forEach(k=>{ if(incoming[k]!==null&&incoming[k]!==undefined) state[k]=incoming[k]; }); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
  state.matched=(state.id&&state.requested_id)?state.id===state.requested_id:null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chọn persona và xưng hô.
  window.__hanReplyPersonaSeq=seq; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  window.HAN_LAST_REPLY_PERSONA=state; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  if(state.matched===false) console.warn('[Persona] backend áp dụng persona khác với persona đã gửi:',state.requested_id,'->',state.id); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  try{window.dispatchEvent(new CustomEvent('han:reply-persona',{detail:state}));}catch(_){ } // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  return state; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
// Đồng bộ nếu persona đổi ở tab khác.
window.addEventListener('storage',e=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(e.key===HAN_PERSONA_KEY){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    window.dispatchEvent(new CustomEvent('han:persona-change',{detail:getSelectedPersona21()})); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  }
});

function initPersona21ExistingUI(){ // [Giải thích] Khởi tạo bộ chọn 21 persona trong cửa sổ cài đặt.
  const modal=document.getElementById('settingsModal'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const grid=document.getElementById('personaGrid'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const currentPill=document.getElementById('personaCurrentPill'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const detail=document.getElementById('personaDetail'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const search=document.getElementById('personaSearchInput'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  if(!modal||!grid||!currentPill||!detail) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  const escapeHtml = (value)=>String(value??'').replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch])); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.

  const renderDetail=(persona)=>{ // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    if(!persona){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      detail.innerHTML='<div class="persona-detail-empty">Chọn một tính cách để xem vibe, cách nói và ví dụ.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      return; // [Giải thích] Kết thúc hàm tại đây.
    }
    detail.innerHTML=`
      <div class="persona-detail-main">
        <div class="persona-detail-icon">${persona.icon}</div>
        <div class="persona-detail-copy">
          <div class="persona-detail-title">${escapeHtml(persona.label)}</div>
          <div class="persona-detail-vibe">${escapeHtml(persona.instruction)}</div>
          <div class="persona-detail-example">Ví dụ: Hân sẽ giữ nội dung và tính an toàn, nhưng diễn đạt theo vibe <b>${escapeHtml(persona.label)}</b>.</div>
        </div>
      </div>`; // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  };

  const render=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const selected=getSelectedPersona21(); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const query=String(search?.value||'').trim().toLowerCase(); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const visible=HAN_PERSONAS_21.filter(p=>!query || `${p.label} ${p.instruction}`.toLowerCase().includes(query)); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.

    currentPill.textContent=`✨ Đang dùng: Hân ${selected.label}`; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    grid.innerHTML=visible.length ? visible.map(p=>{ // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      const active=p.id===selected.id; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
      return `<button type="button" class="persona-card${active?' is-active':''}" data-persona-id="${p.id}" aria-pressed="${active}" title="${escapeHtml(p.instruction)}">
        <span class="persona-card-icon">${p.icon}</span>
        <span class="persona-card-copy"><strong>${escapeHtml(p.label)}</strong><small>${escapeHtml(p.instruction)}</small></span>
        ${active?'<span class="persona-card-check">✓</span>':''}
      </button>`; // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    }).join('') : '<div class="persona-empty">Không tìm thấy tính cách phù hợp.</div>'; // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.

    grid.querySelectorAll('.persona-card').forEach(btn=>btn.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      const persona=setSelectedPersona21(btn.dataset.personaId); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
      render(); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
      renderDetail(persona); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
      if(typeof showToast==='function') showToast(`Đã chọn phong cách ${persona.label}`); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    })); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    renderDetail(selected); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  };

  search?.addEventListener('input',render); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  window.addEventListener('han:persona-change',render); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  render(); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
}

if(document.readyState==='loading'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  document.addEventListener('DOMContentLoaded',initPersona21ExistingUI,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
}else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
  initPersona21ExistingUI(); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
}

function initAddressingSettingsUI(){ // [Giải thích] Khởi tạo giao diện tùy chỉnh cách Hân và người dùng xưng hô.
  const panel=document.getElementById('addressingCustomPanel'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const btnDefault=document.getElementById('addressingPersonaDefaultBtn'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const btnCustom=document.getElementById('addressingCustomBtn'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const selYou=document.getElementById('hanCallsUserSelect'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const inYou=document.getElementById('hanCallsUserCustom'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const selMe=document.getElementById('userCallsHanSelect'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const inMe=document.getElementById('userCallsHanCustom'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const saveBtn=document.getElementById('saveAddressingSettingsBtn'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const resetBtn=document.getElementById('resetAddressingToPersonaBtn'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const status=document.getElementById('addressingStatus'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const line1=document.getElementById('addressingPreviewLine1'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const line2=document.getElementById('addressingPreviewLine2'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  if(!panel||!btnDefault||!btnCustom||!selYou||!selMe) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  if(!document.getElementById('hanAddressingInlineStyle')){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const st=document.createElement('style'); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    st.id='hanAddressingInlineStyle'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chọn persona và xưng hô.
    st.textContent='#settingsModal .addressing-custom-panel{margin-top:12px;display:grid;gap:10px}' // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      +'#settingsModal .addressing-field{display:grid;gap:6px}' // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
      +'#settingsModal .addressing-field label{font-size:.78rem;font-weight:700;color:#3b3648}' // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
      +'#settingsModal .addressing-select,#settingsModal .addressing-input{width:100%;padding:9px 11px;border:1px solid rgba(101,84,155,.18);border-radius:12px;font:inherit;font-size:.84rem}' // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
      +'#settingsModal .addressing-actions{display:flex;gap:8px;flex-wrap:wrap}'; // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    document.head.appendChild(st); // [Giải thích] Thêm phần tử vào giao diện.
  }

  const cap=(t)=>t?t.charAt(0).toUpperCase()+t.slice(1):t; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const pick=(sel,input)=>cleanAddressingWord21(input.value)||cleanAddressingWord21(sel.value); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  const setStatus=(t)=>{if(status) status.textContent=t;}; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
  let mode=getAddressingSettings21().mode; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.

  const renderMode=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const custom=mode==='custom'; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    btnDefault.classList.toggle('active',!custom); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    btnCustom.classList.toggle('active',custom); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    btnDefault.setAttribute('aria-checked',String(!custom)); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    btnCustom.setAttribute('aria-checked',String(custom)); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    panel.style.display=custom?'grid':'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  };
  const renderPreview=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const you=pick(selYou,inYou)||'bạn'; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const me=pick(selMe,inMe)||'Hân'; // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    if(line1) line1.textContent=`${me}: “${cap(you)} hôm nay ổn không?”`; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(line2) line2.textContent=`${cap(you)}: “${me} giúp tôi việc này nhé.”`; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  };
  const loadSaved=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const a=getAddressingSettings21(); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    const apply=(sel,input,val)=>{ // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
      if(!val) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const has=[...sel.options].some(o=>o.value===val); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
      if(has){sel.value=val;input.value='';}else{input.value=val;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    };
    apply(selYou,inYou,a.han_calls_user); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    apply(selMe,inMe,a.user_calls_han); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    setStatus(a.mode==='custom'?`Đang cố định: Hân gọi bạn là “${a.han_calls_user}”, Hân xưng “${a.user_calls_han}”.`:'Chưa có xưng hô cố định.'); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  };

  btnDefault.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    mode='persona_default'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chọn persona và xưng hô.
    setAddressingSettings21({mode:'persona_default'}); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    renderMode(); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    setStatus('Hân sẽ xưng hô theo cách bạn đang nói chuyện.'); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    if(typeof showToast==='function') showToast('Xưng hô: theo tính cách'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  });
  btnCustom.addEventListener('click',()=>{mode='custom';renderMode();renderPreview();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  [selYou,inYou,selMe,inMe].forEach(el=>{el.addEventListener('input',renderPreview);el.addEventListener('change',renderPreview);}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

  saveBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    const you=pick(selYou,inYou), me=pick(selMe,inMe); // [Giải thích] Khai báo dữ liệu phục vụ chọn persona và xưng hô.
    if(!you||!me){setStatus('Chỉ dùng chữ cái, tối đa 24 ký tự cho cả hai ô.');return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    setAddressingSettings21({mode:'custom',han_calls_user:you,user_calls_han:me}); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    mode='custom';renderMode(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chọn persona và xưng hô.
    setStatus(`Đã lưu: Hân gọi bạn là “${you}”, Hân xưng “${me}”.`); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    if(typeof showToast==='function') showToast('Đã lưu xưng hô'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  });
  resetBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    mode='persona_default'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chọn persona và xưng hô.
    setAddressingSettings21({mode:'persona_default'}); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    renderMode(); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
    setStatus('Đã quay về xưng hô theo tính cách.'); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
  });

  loadSaved();renderMode();renderPreview(); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
}

if(document.readyState==='loading'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  document.addEventListener('DOMContentLoaded',initAddressingSettingsUI,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
}else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
  initAddressingSettingsUI(); // [Giải thích] Bước xử lý trong phần chọn persona và xưng hô.
}


/* Tách từ giao diện gốc — giữ nguyên logic app. */

/* ===== APP SCRIPT 1 ===== */
const USE_BACKEND = true; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
// API_BASE và apiUrl() giờ được khai báo ở ĐẦU FILE (mục "CẤU HÌNH ĐỊA CHỈ BACKEND"):
// local/onrender dùng đường dẫn tương đối, còn host khác (vd. *.workers.dev) gọi sang server Render.
// Vẫn có thể override khi debug: localStorage.setItem('giahan_api_base', '...').
const DEV_HOSTS = new Set(['localhost', '127.0.0.1', '']); // [Giải thích] Giữ lại danh sách host dev cũ để không ảnh hưởng đoạn code khác nếu có dùng.
const CHAT_ENDPOINT = apiUrl('/api/chat'); // [Giải thích] Endpoint gửi chat thông thường.
const CHAT_STREAM_ENDPOINT = apiUrl('/api/chat/stream'); // [Giải thích] Endpoint chat dạng streaming.
const GREETING_ENDPOINT = apiUrl('/api/greeting'); // [Giải thích] Endpoint lấy lời chào từ backend.

// Đường dẫn live_v5_runtime.js: cùng thư mục với app.js (nếu index.html đã có thẻ <script> riêng thì HanLiveV5 có sẵn, không nạp lại).
const LIVE_V5_RUNTIME_URL=(()=>{try{const cs=document.currentScript;if(cs&&cs.src)return new URL('live_v5_runtime.js',cs.src).href;}catch(_){}return 'live_v5_runtime.js';})(); // [Giải thích] Địa chỉ dịch vụ/endpoint dùng cho kết nối backend, Vườn và đăng nhập.
window.__giaHanApiBase=API_BASE||location.origin; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
const AUTH_TOKEN_KEY='giahan_auth_token_v1'; // [Giải thích] Khóa localStorage lưu token xác thực.
const AUTH_USER_KEY='giahan_auth_user_v1'; // [Giải thích] Khóa localStorage lưu thông tin người dùng.
let authUser=null; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.

// ============================================================
// KẾT NỐI HÂN -> VƯỜN TÂM HỒN (KHÔNG TIẾT LỘ NỘI DUNG CHAT)
// Backend là nguồn xác nhận lượt chat: +0 nước / +0 vàng.
// Sự kiện được lưu theo tài khoản để vườn vẫn nhận sau khi mở tab.
// ============================================================
const HAN_GARDEN_CHANNEL = 'han_garden_bridge_v1'; // [Giải thích] Tên kênh BroadcastChannel kết nối giao diện chat với Vườn.
const HAN_GARDEN_QUEUE_PREFIX = 'han_garden_chat_events_v1:'; // [Giải thích] Tiền tố khóa lưu hàng đợi sự kiện Vườn theo tài khoản.
let hanGardenBroadcastChannel = null; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
function gardenAccountScopeFromName(value){ // [Giải thích] Chuẩn hóa tên tài khoản để tách sự kiện vườn theo từng người.
  const username=String(value||'').trim().toLowerCase().replace(/\s+/g,' '); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  return username ? encodeURIComponent(username) : ''; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
const HAN_GARDEN_EMOTION_PREFIX='han_garden_emotion_v1:'; // Khóa localStorage để vườn đọc cảm xúc Hân đoán được (thêm tên tài khoản phía sau).
const HAN_GARDEN_MOOD_CODES=['happy','anxious','tired','angry','calm']; // 5 mã tâm trạng hợp lệ của vườn.
function publishHanGardenEmotionHint(meta, scope){ // Ghi gợi ý tâm trạng từ Hân để vườn tô sáng nút phù hợp.
  const mood=String(meta?.mood_hint||''); // Lấy mã tâm trạng backend gợi ý (rỗng nghĩa là không gợi ý).
  if(!HAN_GARDEN_MOOD_CODES.includes(mood)) return false; // Rỗng hoặc mã lạ thì bỏ, không ghi đè gợi ý cũ.
  const now=Date.now(); // Thời điểm hiện tại, tính bằng mili giây.
  const d=new Date(now); // Đối tượng ngày để dựng khóa ngày.
  const dateKey=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; // Ngày dạng năm-tháng-ngày, giống dayKey() bên vườn.
  try{ // localStorage có thể bị chặn nên bọc try.
    localStorage.setItem(HAN_GARDEN_EMOTION_PREFIX+scope,JSON.stringify({mood,dateKey,at:now})); // Vườn sẽ đọc khóa này khi mở hoặc khi quay lại tab.
    return true; // Đã ghi.
  }catch(e){console.warn('[Hân Garden] Không lưu được gợi ý cảm xúc:',e);return false;} // Lỗi thì bỏ qua, không làm hỏng chat.
} // Hết hàm ghi gợi ý cảm xúc.
function publishHanGardenChatEvent(meta, senderUsername){ // [Giải thích] Gửi sự kiện lượt chat hợp lệ sang Vườn, không gửi nội dung hội thoại | Lý do: chỉ gửi event_id để đồng bộ, tránh lộ nội dung chat và chống tính trùng khi retry/stream.
  if(!meta || meta.event!=='ai_chat_turn' || meta.valid!==true) return false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const scope=gardenAccountScopeFromName(senderUsername); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(!scope || scope!==gardenAccountScopeFromName(authUser?.username) || !getAuthToken()) return false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const eventId=String(meta.event_id||meta.eventId||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(!eventId || eventId.length>160) return false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  publishHanGardenEmotionHint(meta,scope); // Ghi gợi ý cảm xúc trước bước chống trùng, vì cùng giá trị ghi lại cũng vô hại.
  const now=Date.now(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const date=new Date(now); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const dateKey=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const storageKey=HAN_GARDEN_QUEUE_PREFIX+scope; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  let previous=[]; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  try{const raw=JSON.parse(localStorage.getItem(storageKey)||'[]'); if(Array.isArray(raw))previous=raw;}catch(_){ } // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  previous=previous.filter(e=>e&&typeof e.id==='string'&&Number(e.at)>now-48*3600000).slice(-49); // [Giải thích] Lọc danh sách, chỉ giữ phần tử thỏa điều kiện.
  // Cùng event_id từ streaming/retry chỉ được tính một lần.
  if(previous.some(e=>e.id===eventId))return false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const record={id:eventId,at:now,dateKey,valid:true}; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  try{localStorage.setItem(storageKey,JSON.stringify([...previous,record]));}catch(e){console.warn('[Hân Garden] Không lưu được hàng đợi sự kiện:',e);} // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  const message={source:'han_ui',type:'ai_chat_turn',accountScope:scope,dateKey, // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    payload:{valid:true,eventId,increment:0},timestamp:now}; // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    if(!hanGardenBroadcastChannel && 'BroadcastChannel' in window) // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      hanGardenBroadcastChannel=new BroadcastChannel(HAN_GARDEN_CHANNEL); // [Giải thích] Gửi sự kiện giữa các tab bằng BroadcastChannel.
    hanGardenBroadcastChannel?.postMessage(message); // [Giải thích] Gửi sự kiện giữa các tab bằng BroadcastChannel.
  }catch(e){console.warn('[Hân Garden] Không gửi được sự kiện realtime:',e);} // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
  try{window.dispatchEvent(new CustomEvent('han:garden:chat_turn',{detail:{eventId,dateKey}}));}catch(_){ } // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  return true; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

// Thêm nút mở vườn mà KHÔNG bắt buộc sửa index.html của Hân.
// Nếu index đã có #openGardenBtn thì chỉ gắn sự kiện, không tạo nút thứ hai.
function installHanGardenOpenButton(){ // [Giải thích] Gắn nút mở Vườn mà không tạo nút trùng với giao diện đã có.
  // Trên giao diện Hân mới đã có tab "Vườn": dùng nút ấy thay vì tạo thêm nút.
  const native = Array.from(document.querySelectorAll('button,a,[role="button"]')).find(el=>{ // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    if(el.id==='openGardenBtn' || el.hasAttribute('data-open-garden'))return false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const label=(el.textContent||'').replace(/[^\p{L}\p{N} ]/gu,' ').replace(/\s+/g,' ').trim().toLowerCase(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    return label==='vườn' || /^vườn\s+[0-9]+$/.test(label); // [Giải thích] Trả kết quả về nơi gọi hàm.
  });
  if(native){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    // Hân đã có sẵn mục Vườn: chỉ giữ mục này, không làm hỏng onclick gốc.
    const duplicate=document.getElementById('openGardenBtn'); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    if(duplicate && duplicate!==native){duplicate.hidden=true;duplicate.style.display='none';} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  let button=document.getElementById('openGardenBtn') || document.querySelector('[data-open-garden]'); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  // Không có tab Vườn mới tự thêm nút nhỏ duy nhất.
  if (!button) { // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const anchor = document.getElementById('settingsBtn'); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    if (!anchor?.parentNode) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    button = document.createElement('button'); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    button.id = 'openGardenBtn'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    button.type = 'button'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    button.textContent = '🌱 Vườn'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    button.setAttribute('aria-label','Mở Vườn Tâm Hồn'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    button.style.cssText='min-height:42px;margin:3px 5px;padding:7px 13px;border:1px solid #d9e4dd;border-radius:14px;background:#f4faf5;color:#3e6750;font:700 13px system-ui,sans-serif;cursor:pointer'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    anchor.insertAdjacentElement('afterend',button); // [Giải thích] Thêm phần tử vào giao diện.
  }
  if (button.dataset.hanGardenBound === '1') return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  button.dataset.hanGardenBound = '1'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  // Chỉ chuyển hướng khi đó là nút mới. Tab "Vườn" sẵn có có logic riêng,
  // không ghi đè hành động của nó.
  if (button.id !== 'openGardenBtn' && !button.hasAttribute('data-open-garden')) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  button.addEventListener('click', () => { // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    if (!getAuthToken() || !authUser?.username) { // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      if (typeof showToast === 'function') showToast('Đăng nhập Hân trước khi mở vườn nhé.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      return; // [Giải thích] Kết thúc hàm tại đây.
    }
    const base = new URL(API_BASE, location.href); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    if (base.origin !== location.origin) { // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      if (typeof showToast === 'function') showToast('Hãy mở Hân và Vườn trên cùng địa chỉ server.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      return; // [Giải thích] Kết thúc hàm tại đây.
    }
    try { sessionStorage.setItem('han_open_garden_from_chat','1'); } catch (_) {} // [Giải thích] Lưu trạng thái tạm trong phiên tab hiện tại.
    location.href = '/garden'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installHanGardenOpenButton,{once:true}); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
else installHanGardenOpenButton(); // [Giải thích] Xử lý trường hợp điều kiện phía trên không đúng.
function bindLegacyBrowserDataOwner(username){ // [Giải thích] Gắn dữ liệu vườn cũ với tài khoản để tránh lẫn dữ liệu giữa người dùng.
  const normalized=String(username||'').trim().toLowerCase().replace(/\s+/g,' '); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(!normalized)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const scope=encodeURIComponent(normalized); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  for(const key of ['pure2d_garden_legacy_owner_v1','han_garden_legacy_owner_v1'])if(!localStorage.getItem(key))localStorage.setItem(key,scope); // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
}
function getAuthToken(){return localStorage.getItem(AUTH_TOKEN_KEY)||'';} // [Giải thích] Đọc token đăng nhập đang lưu trên trình duyệt.
function setAuthSession(data){ // [Giải thích] Lưu token và thông tin tài khoản sau khi đăng nhập thành công.
  const previousUsername=authUser?.username||(()=>{try{return JSON.parse(localStorage.getItem(AUTH_USER_KEY)||'{}').username||''}catch(_){return ''}})(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  bindLegacyBrowserDataOwner(previousUsername); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  if(data?.token)localStorage.setItem(AUTH_TOKEN_KEY,data.token); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(data?.user){authUser=data.user;localStorage.setItem(AUTH_USER_KEY,JSON.stringify(data.user));} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  syncAuthUi(); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  if((authUser?.username||'')!==previousUsername||historyOwnerUsername!==String(authUser?.username||'').trim().toLowerCase().replace(/\s+/g,' ')) void handleAuthAccountChanged(authUser?.username||''); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
function clearAuthSession(){const previousUsername=authUser?.username||(()=>{try{return JSON.parse(localStorage.getItem(AUTH_USER_KEY)||'{}').username||''}catch(_){return ''}})();bindLegacyBrowserDataOwner(previousUsername);localStorage.removeItem(AUTH_TOKEN_KEY);localStorage.removeItem(AUTH_USER_KEY);authUser=null;syncAuthUi();if(previousUsername||historyOwnerUsername)void handleAuthAccountChanged('');else window.dispatchEvent(new CustomEvent('han:account:changed',{detail:{username:''}}));} // [Giải thích] Xóa thông tin đăng nhập cục bộ và cập nhật giao diện đăng xuất.
let hanShownUsername=''; // Tài khoản đang hiển thị trên giao diện.
function syncAuthUi(){
  const logout=document.getElementById('logoutBtn');
  const name=String(authUser?.username||'');
  if(authUser) closeAuthGate(); // Đăng nhập xong thì đóng bảng; là Khách thì KHÔNG tự bật.
  if(logout)logout.style.display=authUser?'grid':'none';
  if(hanShownUsername && hanShownUsername!==name){ // Đăng xuất/đổi tài khoản: xóa tên, avatar cũ.
    const put=(id,v)=>{const el=document.getElementById(id); if(el){el.textContent=v; el.style.backgroundImage='';}};
    put('accountMenuDisplayName','Tài khoản'); put('accountMenuUsername','@username'); put('accountMenuAvatarLarge','H');
  }
  hanShownUsername=name;
  const status=document.getElementById('authAccountStatus');
  if(status)status.textContent=name?`Đang đăng nhập: ${name}`:'';
  try{ hanPlanOnAuthSync(); }catch(_){}
  window.dispatchEvent(new CustomEvent('han:auth:ui')); // Báo cho app_shell.js vẽ lại tab Cá nhân.
}
function openAuthGate(mode='login'){
  if(authUser) return; // Đã đăng nhập thì không cần mở.
  switchAuthTab(mode==='register'?'register':'login');
  document.getElementById('authGate')?.classList.remove('hidden');
}
function closeAuthGate(){ document.getElementById('authGate')?.classList.add('hidden'); }
// Trả về true nếu đã có tài khoản; nếu là Khách thì nhắc và mở bảng đăng nhập.
function requireHanAccount(message='Cậu đăng nhập để dùng tính năng này nhé.'){
  if(authUser) return true;
  if(getAuthToken()){ showToast('Đang khôi phục đăng nhập, cậu thử lại sau vài giây nhé.'); void refreshAuthMe(); return false; }
  showToast(message);
  openAuthGate('login');
  return false;
}
window.openAuthGate=openAuthGate;
window.closeAuthGate=closeAuthGate;
window.requireHanAccount=requireHanAccount;
window.getHanAuthState=()=>({user:authUser, restoring:!authUser&&!!getAuthToken()});
document.getElementById('authCloseBtn')?.addEventListener('click',closeAuthGate);
document.getElementById('shellMeLoginBtn')?.addEventListener('click',()=>openAuthGate('login'));
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeAuthGate(); });
// Chặn Khách ở các nút cần tài khoản. Dùng "capture" trên window để chạy TRƯỚC code của các file khác.
const HAN_ACCOUNT_ONLY=['hanUpgradeBtn','hanSocialButton','openStudyRoomBtn','accountMenuProfileBtn','accountMenuAdminMessagesBtn','liveModeBtn','hanGardenNavBtn','hanGardenNoticeBtn']
  .map(id=>`#${id},[data-shell-proxy="${id}"]`).join(',')+',[data-shell-action="garden"]';
window.addEventListener('click',e=>{
  if(authUser || !e.target.closest?.(HAN_ACCOUNT_ONLY)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  requireHanAccount();
},true);
async function authFetch(url,opts={}){ // [Giải thích] Gửi request có tự gắn Bearer token nếu người dùng đã đăng nhập | Lý do: gom xác thực một chỗ, tránh quên token ở từng API.
  const token=getAuthToken(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const headers=new Headers(opts.headers||{}); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(!headers.has('Content-Type') && opts.body && typeof opts.body==='string')headers.set('Content-Type','application/json'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(token)headers.set('Authorization','Bearer '+token); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const resp=await fetch(url,{...opts,headers,credentials:'same-origin'}); // [Giải thích] Gửi request và giữ lại response để kiểm tra mã 402 trước khi trả về.
  if(resp.status===402) hanPlanHandle402(resp,url); // [Giải thích] Hết lượt miễn phí (402) thì tự mở popup nâng cấp Pro.
  else if(resp.ok && /\/api\/chat(?:\/|$|\?)/.test(String(url))) hanPlanRefreshSoon(); // [Giải thích] Chat thành công thì cập nhật lại số lượt đã dùng trên huy hiệu (có debounce).
  return resp; // [Giải thích] Trả response nguyên vẹn về nơi gọi, hành vi cũ không đổi.
}
/* ============================================================
   GÓI CƯỚC PRO 10K — huy hiệu gói, popup QR ZaloPay, popup Admin duyệt đơn
   ============================================================ */
function hanPlanState(){ // [Giải thích] Trả về đối tượng trạng thái gói cước, tạo mới nếu chưa có | Lý do: lưu trên window (không dùng const) để không dính lỗi TDZ khi syncAuthUi chạy sớm.
  return window.__hanPlan || (window.__hanPlan = {price:10000, qr:'/assets/zalopay-qr.png', user:'', loaded:false, inflight:false, lastAt:0, failAt:0, plan:'free', used:0, limit:20, expires:'', isAdmin:false, order:null, orders:[], timer:0, copyTimer:0}); // [Giải thích] Giá 10.000đ, ảnh QR tĩnh, kết quả /api/subscription/status, đơn đang hiển thị và danh sách đơn chờ duyệt.
} // [Giải thích] Kết thúc hàm hanPlanState.
function hanPlanEl(id){ return document.getElementById(id); } // [Giải thích] Lấy phần tử theo id cho ngắn gọn.
function hanPlanMoney(n){ // [Giải thích] Định dạng số tiền kiểu Việt Nam, ví dụ 10000 -> "10.000đ".
  const v=Number(n); // [Giải thích] Ép giá trị về số.
  return (Number.isFinite(v)&&v>0?v:hanPlanState().price).toLocaleString('vi-VN')+'đ'; // [Giải thích] Số không hợp lệ thì dùng giá mặc định 10.000đ.
} // [Giải thích] Kết thúc hàm hanPlanMoney.
function hanPlanTime(v){ // [Giải thích] Đổi thời gian tạo đơn (giây, mili-giây hoặc chuỗi ISO) thành chuỗi dễ đọc.
  if(v==null||v==='') return '—'; // [Giải thích] Không có dữ liệu thì hiện dấu gạch.
  let t=v; // [Giải thích] Giá trị đang xử lý.
  if(typeof t==='string'&&/^\d+(\.\d+)?$/.test(t)) t=Number(t); // [Giải thích] Chuỗi toàn số thì coi như timestamp số.
  if(typeof t==='number') t=t<1e12?t*1000:t; // [Giải thích] Timestamp tính bằng giây thì nhân 1000 ra mili-giây.
  const d=new Date(t); // [Giải thích] Tạo đối tượng ngày giờ.
  return isNaN(d.getTime())?String(v):d.toLocaleString('vi-VN'); // [Giải thích] Parse lỗi thì in nguyên giá trị gốc.
} // [Giải thích] Kết thúc hàm hanPlanTime.
function hanPlanErr(d,r){ // [Giải thích] Lấy câu báo lỗi dễ hiểu từ phản hồi của backend.
  const x=d&&d.detail; // [Giải thích] Trường detail của FastAPI.
  if(typeof x==='string'&&x) return x; // [Giải thích] detail là chuỗi thì dùng luôn.
  if(x&&typeof x.message==='string'&&x.message) return x.message; // [Giải thích] detail là object có message thì lấy message.
  return 'HTTP '+(r?r.status:'?'); // [Giải thích] Không có gì thì báo mã HTTP.
} // [Giải thích] Kết thúc hàm hanPlanErr.
function hanPlanRender(){ // [Giải thích] Vẽ lại phần gói cước trong MENU AVATAR + chữ VIP trên avatar (không còn nằm ở thanh tiêu đề).
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  const row=hanPlanEl('hanPlanRow'), badge=hanPlanEl('hanPlanBadge'), chip=hanPlanEl('hanVipChip'); // [Giải thích] Dòng gói, huy hiệu trong menu và chữ VIP trên avatar.
  const up=hanPlanEl('hanUpgradeBtn'), adm=hanPlanEl('hanAdminOrdersBtn'); // [Giải thích] Nút nạp tiền và nút duyệt đơn trong menu.
  if(!row||!badge||!up||!adm) return; // [Giải thích] Thiếu phần tử trong HTML thì bỏ qua cho an toàn.
  const ready=!!authUser&&s.loaded; // [Giải thích] Chỉ hiện khi đã đăng nhập và đã có dữ liệu gói.
  const isPro=ready&&s.plan==='pro'; // [Giải thích] Đang ở gói Pro (VIP) hay không.
  row.hidden=!ready; // [Giải thích] Chưa sẵn sàng thì ẩn dòng trạng thái gói.
  up.hidden=!ready; // [Giải thích] Chưa đăng nhập thì ẩn nút nạp tiền.
  adm.hidden=!(ready&&s.isAdmin); // [Giải thích] Chỉ Admin (is_admin===true) mới thấy "Duyệt đơn".
  if(chip) chip.hidden=!isPro; // [Giải thích] Chữ VIP trên avatar chỉ hiện khi đang Pro.
  if(!ready){ return; } // [Giải thích] Chưa sẵn sàng thì dừng, không cần vẽ chữ.
  const han=s.expires?new Date(s.expires):null; // [Giải thích] Đổi hạn Pro sang đối tượng ngày.
  const hanTxt=(han&&!isNaN(han.getTime()))?han.toLocaleDateString('vi-VN'):''; // [Giải thích] Ngày hết hạn dạng dd/mm/yyyy.
  badge.textContent=isPro?('VIP ✨'+(hanTxt?` · đến ${hanTxt}`:'')):`Free (${s.used}/${s.limit})`; // [Giải thích] Pro: "VIP ✨ · đến ngày"; Free: "Free (đã dùng/20)".
  badge.classList.toggle('is-pro',isPro); // [Giải thích] Đổi sang màu vàng khi là VIP.
  const lb=hanPlanEl('hanUpgradeLabel'); if(lb) lb.textContent=isPro?'Gia hạn VIP (10k)':'Nạp Pro 10k'; // [Giải thích] Đang VIP thì nút đổi thành Gia hạn (hạn được cộng nối tiếp).
} // [Giải thích] Kết thúc hàm hanPlanRender.
async function hanPlanRefresh(force){ // [Giải thích] Gọi GET /api/subscription/status rồi cập nhật huy hiệu | Lý do: gom một chỗ, có chống gọi trùng và giãn cách.
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  const username=String(authUser?.username||''); // [Giải thích] Tên tài khoản hiện tại.
  const token=getAuthToken(); // [Giải thích] Token lúc bắt đầu gọi, để so sánh khi có kết quả.
  if(!authUser||!token){ s.loaded=false; s.user=''; s.isAdmin=false; hanPlanRender(); return; } // [Giải thích] Chưa đăng nhập thì xóa trạng thái và ẩn thanh.
  if(s.inflight) return; // [Giải thích] Đang có request chạy thì không gọi chồng.
  if(!force&&s.loaded&&s.user===username&&Date.now()-s.lastAt<30000) return; // [Giải thích] Vừa tải trong 30 giây thì dùng lại dữ liệu cũ.
  if(!force&&!s.loaded&&Date.now()-s.failAt<15000) return; // [Giải thích] Vừa lỗi thì chờ 15 giây mới thử lại, tránh spam backend.
  s.inflight=true; // [Giải thích] Đánh dấu đang gọi.
  try{ // [Giải thích] Bắt đầu khối có thể lỗi mạng.
    const r=await authFetch(apiUrl('/api/subscription/status'),{cache:'no-store'}); // [Giải thích] Gọi API trạng thái gói qua apiUrl để trỏ đúng backend Render.
    const d=await r.json().catch(()=>({})); // [Giải thích] Đọc JSON, lỗi parse thì dùng object rỗng.
    if(!r.ok) throw new Error(hanPlanErr(d,r)); // [Giải thích] HTTP lỗi thì nhảy xuống catch.
    if(getAuthToken()!==token) return; // [Giải thích] Trong lúc chờ đã đổi tài khoản/đăng xuất thì bỏ kết quả cũ.
    const sub=(d&&typeof d.subscription==='object'&&d.subscription)||d||{}; // [Giải thích] Chấp nhận cả dạng {subscription:{...}} lẫn dạng phẳng.
    const planRaw=String(sub.plan||sub.tier||'').toLowerCase(); // [Giải thích] Tên gói backend trả về.
    s.plan=(planRaw==='pro'||sub.is_pro===true||sub.pro===true)?'pro':'free'; // [Giải thích] Chỉ coi là Pro khi backend nói rõ là Pro.
    s.used=Number(sub.daily_used??sub.used??sub.used_today??sub.messages_used??sub.count??0)||0; // [Giải thích] Số tin đã dùng hôm nay (đọc theo nhiều tên trường phổ biến).
    s.limit=Number(sub.limit??sub.daily_limit??sub.quota??20)||20; // [Giải thích] Hạn mức tin mỗi ngày, mặc định 20 cho Free.
    s.expires=String(sub.pro_expires_at||''); // [Giải thích] Lưu hạn Pro để hiện "VIP đến dd/mm" trong menu avatar.
    s.isAdmin=(d&&d.is_admin===true)||(sub.is_admin===true); // [Giải thích] Chỉ true tuyệt đối mới coi là Admin.
    s.user=username; s.loaded=true; s.lastAt=Date.now(); // [Giải thích] Ghi nhận đã tải xong cho tài khoản này.
  }catch(_){ // [Giải thích] Lỗi mạng hoặc backend chưa có API.
    s.failAt=Date.now(); // [Giải thích] Ghi thời điểm lỗi để giãn cách lần thử sau.
    if(s.user!==username){ s.loaded=false; s.isAdmin=false; } // [Giải thích] Tài khoản mới mà lỗi thì không hiện dữ liệu của tài khoản cũ.
  }finally{ // [Giải thích] Luôn chạy dù thành công hay lỗi.
    s.inflight=false; // [Giải thích] Mở khóa cho lần gọi sau.
    hanPlanRender(); // [Giải thích] Cập nhật giao diện theo kết quả mới nhất.
  } // [Giải thích] Kết thúc try/catch/finally.
} // [Giải thích] Kết thúc hàm hanPlanRefresh.
function hanPlanRefreshSoon(){ // [Giải thích] Hẹn làm mới huy hiệu sau khi chat xong (gộp nhiều lần chat liên tiếp thành 1 lần gọi).
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  if(!authUser||!s.loaded||s.plan==='pro') return; // [Giải thích] Pro không hiện số lượt nên không cần làm mới.
  clearTimeout(s.timer); // [Giải thích] Hủy hẹn giờ cũ nếu có.
  s.timer=setTimeout(()=>{ void hanPlanRefresh(true); },2500); // [Giải thích] Sau 2,5 giây mới gọi để backend kịp cộng lượt dùng.
} // [Giải thích] Kết thúc hàm hanPlanRefreshSoon.
function hanPlanOnAuthSync(){ // [Giải thích] Được syncAuthUi gọi mỗi khi trạng thái đăng nhập thay đổi.
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  const username=String(authUser?.username||''); // [Giải thích] Tên tài khoản hiện tại.
  if(!authUser){ // [Giải thích] Đã đăng xuất.
    s.loaded=false; s.user=''; s.isAdmin=false; s.order=null; s.orders=[]; // [Giải thích] Xóa sạch dữ liệu gói của phiên cũ.
    hanProClose(); hanAdminClose(); hanPlanRender(); // [Giải thích] Đóng các popup và ẩn thanh gói.
    return; // [Giải thích] Không cần gọi API nữa.
  } // [Giải thích] Kết thúc nhánh đăng xuất.
  if(s.user!==username){ s.loaded=false; s.isAdmin=false; s.order=null; s.orders=[]; hanPlanRender(); } // [Giải thích] Đổi tài khoản thì bỏ dữ liệu của tài khoản trước.
  void hanPlanRefresh(false); // [Giải thích] Gọi trạng thái gói (đã có chống gọi trùng).
} // [Giải thích] Kết thúc hàm hanPlanOnAuthSync.
function hanPlanHandle402(resp,url){ // [Giải thích] Xử lý response 402: nếu là QUOTA_EXCEEDED thì mở popup nâng cấp.
  try{ // [Giải thích] Bọc try để lỗi phụ không ảnh hưởng luồng chính.
    const u=String(url||''); // [Giải thích] Địa chỉ vừa gọi.
    if(u.includes('/api/orders')||u.includes('/api/admin/')) return; // [Giải thích] Không bật popup khi chính API đơn hàng/admin trả 402.
    resp.clone().json().then(d=>{ // [Giải thích] Đọc bản sao của body để luồng cũ vẫn đọc được body gốc.
      if(JSON.stringify(d||{}).includes('QUOTA_EXCEEDED')){ hanProOpen(true); void hanPlanRefresh(true); } // [Giải thích] Đúng mã hết lượt thì mở popup và làm mới số lượt.
    }).catch(()=>{}); // [Giải thích] Body không phải JSON thì bỏ qua.
  }catch(_){} // [Giải thích] Nuốt lỗi phụ.
} // [Giải thích] Kết thúc hàm hanPlanHandle402.
function hanProShowStep(step){ // [Giải thích] Chuyển giữa bước "quyền lợi" và bước "QR thanh toán" trong popup.
  hanPlanEl('hanProStepInfo').hidden=step!=='info'; // [Giải thích] Hiện bước quyền lợi khi step là info.
  hanPlanEl('hanProStepQr').hidden=step!=='qr'; // [Giải thích] Hiện bước QR khi step là qr.
} // [Giải thích] Kết thúc hàm hanProShowStep.
function hanProOpen(fromQuota){ // [Giải thích] Mở popup nâng cấp Pro 10k; fromQuota=true khi mở do hết lượt (lỗi 402).
  const m=hanPlanEl('hanProModal'); if(!m) return; // [Giải thích] Không có popup trong HTML thì thoát.
  if(!requireHanAccount('Cậu đăng nhập để nâng cấp Pro nha.')) return; // [Giải thích] Chưa đăng nhập thì không tạo đơn được.
  const btn=hanPlanEl('hanProGetQrBtn'); // [Giải thích] Nút lấy mã QR.
  btn.disabled=false; btn.textContent='Lấy mã QR 10k'; // [Giải thích] Đặt lại nút về trạng thái ban đầu.
  hanPlanEl('hanProError').textContent=''; hanPlanEl('hanProQrError').textContent=''; // [Giải thích] Xóa thông báo lỗi cũ.
  hanPlanEl('hanProQuotaNote').hidden=!fromQuota; // [Giải thích] Chỉ hiện dòng "hết lượt" khi mở do 402.
  hanProShowStep('info'); // [Giải thích] Luôn bắt đầu ở bước quyền lợi.
  m.hidden=false; // [Giải thích] Hiện popup.
  try{ btn.focus(); }catch(_){} // [Giải thích] Đưa focus vào nút chính cho dễ thao tác bàn phím.
} // [Giải thích] Kết thúc hàm hanProOpen.
function hanProClose(){ const m=hanPlanEl('hanProModal'); if(m) m.hidden=true; } // [Giải thích] Đóng popup nâng cấp Pro.
async function hanProCreateOrder(){ // [Giải thích] Bấm "Lấy mã QR 10k": tạo đơn rồi hiện ảnh QR + mã lời nhắn.
  const btn=hanPlanEl('hanProGetQrBtn'); // [Giải thích] Nút lấy mã QR.
  const err=hanPlanEl('hanProError'); // [Giải thích] Chỗ hiện lỗi ở bước quyền lợi.
  if(btn.disabled) return; // [Giải thích] Chặn bấm liên tục tạo nhiều đơn.
  btn.disabled=true; btn.textContent='Đang tạo đơn…'; err.textContent=''; // [Giải thích] Khóa nút và báo đang xử lý.
  try{ // [Giải thích] Bắt đầu khối có thể lỗi.
    const r=await authFetch(apiUrl('/api/orders/create'),{method:'POST',body:JSON.stringify({plan:'pro'})}); // [Giải thích] Tạo đơn Pro qua apiUrl; giá do backend quyết định, client không gửi số tiền.
    const d=await r.json().catch(()=>({})); // [Giải thích] Đọc JSON phản hồi.
    if(!r.ok) throw new Error(hanPlanErr(d,r)); // [Giải thích] Lỗi HTTP thì báo ra.
    const o=(d&&typeof d.order==='object'&&d.order)||d||{}; // [Giải thích] Chấp nhận {order:{...}} hoặc dạng phẳng.
    const code=String(o.order_code||o.code||''); // [Giải thích] Mã lời nhắn người dùng phải dán vào nội dung chuyển khoản.
    if(!code) throw new Error('Backend không trả order_code'); // [Giải thích] Thiếu mã thì không thể đối soát nên báo lỗi.
    const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
    s.order={code:code,amount:o.amount}; // [Giải thích] Lưu đơn đang hiển thị để nút Copy dùng.
    const img=hanPlanEl('hanProQrImg'); // [Giải thích] Thẻ ảnh QR.
    img.src=s.qr; // [Giải thích] Gán ảnh QR ZaloPay tĩnh /assets/zalopay-qr.png.
    hanPlanEl('hanProAmount').textContent=hanPlanMoney(o.amount); // [Giải thích] Hiện số tiền (mặc định 10.000đ).
    hanPlanEl('hanProCode').textContent=code; // [Giải thích] Hiện mã lời nhắn order_code.
    const cp=hanPlanEl('hanProCopyBtn'); cp.textContent='Copy'; cp.classList.remove('is-done'); // [Giải thích] Đặt lại nút Copy.
    hanPlanEl('hanProQrError').textContent=''; // [Giải thích] Xóa lỗi ảnh cũ.
    hanProShowStep('qr'); // [Giải thích] Chuyển sang bước QR.
  }catch(e){ // [Giải thích] Tạo đơn thất bại.
    err.textContent='Chưa tạo được đơn: '+(e&&e.message?e.message:'lỗi không rõ'); // [Giải thích] Báo lý do ngay trong popup.
    btn.disabled=false; btn.textContent='Lấy mã QR 10k'; // [Giải thích] Mở lại nút để thử lại.
  } // [Giải thích] Kết thúc try/catch.
} // [Giải thích] Kết thúc hàm hanProCreateOrder.
async function hanProCopyCode(){ // [Giải thích] Bấm Copy: chép mã lời nhắn vào clipboard.
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  const code=s.order&&s.order.code; if(!code) return; // [Giải thích] Chưa có đơn thì không làm gì.
  let ok=false; // [Giải thích] Cờ báo copy thành công.
  try{ await navigator.clipboard.writeText(code); ok=true; }catch(_){ // [Giải thích] Ưu tiên Clipboard API hiện đại.
    try{ // [Giải thích] Phương án dự phòng cho trình duyệt cũ / không có quyền.
      const ta=document.createElement('textarea'); ta.value=code; ta.setAttribute('readonly',''); ta.style.cssText='position:fixed;top:-1000px;opacity:0'; // [Giải thích] Tạo ô nhập ẩn chứa mã.
      document.body.appendChild(ta); ta.select(); ok=document.execCommand('copy'); ta.remove(); // [Giải thích] Chọn, copy bằng execCommand rồi xóa ô tạm.
    }catch(__){ ok=false; } // [Giải thích] Dự phòng cũng lỗi thì coi như không copy được.
  } // [Giải thích] Kết thúc nhánh dự phòng.
  const cp=hanPlanEl('hanProCopyBtn'); // [Giải thích] Nút Copy.
  if(ok){ cp.textContent='✓ Đã copy'; cp.classList.add('is-done'); showToast('Đã copy mã lời nhắn'); } // [Giải thích] Báo thành công trên nút và bằng toast.
  else { showToast('Không copy tự động được, hãy bấm giữ vào mã để chọn'); } // [Giải thích] Báo thất bại và hướng dẫn chọn tay.
  clearTimeout(s.copyTimer); // [Giải thích] Hủy hẹn giờ cũ của nút Copy.
  s.copyTimer=setTimeout(()=>{ cp.textContent='Copy'; cp.classList.remove('is-done'); },2000); // [Giải thích] Sau 2 giây trả nút về chữ "Copy".
} // [Giải thích] Kết thúc hàm hanProCopyCode.
function hanProPaid(){ // [Giải thích] Bấm "Tôi đã chuyển khoản": báo đã ghi nhận, chờ Admin duyệt.
  showToast('Đã ghi nhận! Admin duyệt đơn xong là Pro tự bật nha 💜'); // [Giải thích] Báo người dùng chờ duyệt.
  hanProClose(); // [Giải thích] Đóng popup.
  void hanPlanRefresh(true); // [Giải thích] Làm mới trạng thái phòng khi đơn đã được duyệt sẵn.
} // [Giải thích] Kết thúc hàm hanProPaid.
function hanAdminHeaders(){ // [Giải thích] Header phụ cho API admin: kèm X-Admin-Key nếu đã nhập khóa ở trang quản trị.
  const key=sessionStorage.getItem('giahan_admin_key')||''; // [Giải thích] Đọc khóa admin đã lưu trong phiên (nếu có).
  return key?{'X-Admin-Key':key}:{}; // [Giải thích] Có khóa thì gửi kèm, không thì để trống (backend dựa vào Bearer token).
} // [Giải thích] Kết thúc hàm hanAdminHeaders.
function hanAdminClose(){ const m=hanPlanEl('hanAdminModal'); if(m) m.hidden=true; } // [Giải thích] Đóng popup Duyệt đơn.
function hanAdminOpen(){ // [Giải thích] Admin bấm "Duyệt đơn": mở popup và tải danh sách.
  const m=hanPlanEl('hanAdminModal'); if(!m) return; // [Giải thích] Không có popup thì thoát.
  if(!hanPlanState().isAdmin){ showToast('Chỉ Admin mới duyệt đơn được'); return; } // [Giải thích] Chặn phía giao diện (backend vẫn kiểm tra lại).
  m.hidden=false; // [Giải thích] Hiện popup.
  void hanAdminLoad(); // [Giải thích] Tải danh sách đơn chờ duyệt.
} // [Giải thích] Kết thúc hàm hanAdminOpen.
function hanAdminRenderList(){ // [Giải thích] Vẽ danh sách đơn pending trong popup.
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  const list=hanPlanEl('hanAdminList'); // [Giải thích] Vùng chứa các dòng đơn.
  const st=hanPlanEl('hanAdminStatus'); // [Giải thích] Dòng trạng thái.
  list.textContent=''; // [Giải thích] Xóa danh sách cũ.
  if(!s.orders.length){ st.textContent='Không có đơn nào đang chờ duyệt.'; return; } // [Giải thích] Rỗng thì báo và dừng.
  st.textContent=`Có ${s.orders.length} đơn đang chờ duyệt.`; // [Giải thích] Báo số đơn chờ.
  s.orders.forEach(o=>{ // [Giải thích] Lặp qua từng đơn để tạo dòng.
    const row=document.createElement('div'); row.className='han-order-row'; // [Giải thích] Dòng đơn.
    const main=document.createElement('div'); main.className='han-order-main'; // [Giải thích] Phần thông tin bên trái.
    const strong=document.createElement('strong'); strong.textContent=o.code; // [Giải thích] Mã đơn order_code (dùng textContent để chống chèn HTML).
    const small=document.createElement('small'); // [Giải thích] Dòng phụ.
    small.textContent=`user_id: ${o.user||'—'} · ${hanPlanMoney(o.amount)} · ${hanPlanTime(o.created)}`; // [Giải thích] Hiện user_id, số tiền và thời gian tạo.
    main.appendChild(strong); main.appendChild(small); // [Giải thích] Ghép thông tin vào khối trái.
    const btn=document.createElement('button'); btn.type='button'; btn.className='han-order-approve'; btn.textContent='Duyệt'; // [Giải thích] Nút Duyệt.
    btn.addEventListener('click',()=>{ void hanAdminApprove(o,row,btn); }); // [Giải thích] Bấm Duyệt thì gọi API duyệt đơn này.
    row.appendChild(main); row.appendChild(btn); // [Giải thích] Ghép dòng hoàn chỉnh.
    list.appendChild(row); // [Giải thích] Thêm dòng vào danh sách.
  }); // [Giải thích] Kết thúc vòng lặp.
} // [Giải thích] Kết thúc hàm hanAdminRenderList.
async function hanAdminLoad(){ // [Giải thích] Gọi GET /api/admin/orders và hiện các đơn pending.
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  const st=hanPlanEl('hanAdminStatus'); // [Giải thích] Dòng trạng thái.
  hanPlanEl('hanAdminList').textContent=''; // [Giải thích] Xóa danh sách cũ trong lúc tải.
  st.textContent='Đang tải đơn…'; // [Giải thích] Báo đang tải.
  try{ // [Giải thích] Bắt đầu khối có thể lỗi.
    const r=await authFetch(apiUrl('/api/admin/orders'),{cache:'no-store',headers:hanAdminHeaders()}); // [Giải thích] Lấy danh sách đơn qua apiUrl.
    const d=await r.json().catch(()=>({})); // [Giải thích] Đọc JSON phản hồi.
    if(!r.ok) throw new Error(hanPlanErr(d,r)); // [Giải thích] Lỗi HTTP (401/403...) thì báo ra.
    const arr=Array.isArray(d)?d:(d.orders||d.items||[]); // [Giải thích] Chấp nhận mảng thuần hoặc {orders:[...]}.
    s.orders=arr.map(o=>({code:String(o.order_code||o.code||''),user:o.user_id??o.username??o.user??'',amount:o.amount,created:o.created_at??o.created??o.createdAt,status:String(o.status||'pending').toLowerCase()})).filter(o=>o.code&&o.status==='pending'); // [Giải thích] Chuẩn hóa từng đơn và chỉ giữ đơn pending.
    hanAdminRenderList(); // [Giải thích] Vẽ danh sách.
  }catch(e){ // [Giải thích] Tải thất bại.
    st.textContent='Không tải được danh sách: '+(e&&e.message?e.message:'lỗi không rõ'); // [Giải thích] Hiện lý do trong popup.
  } // [Giải thích] Kết thúc try/catch.
} // [Giải thích] Kết thúc hàm hanAdminLoad.
async function hanAdminApprove(order,row,btn){ // [Giải thích] Bấm "Duyệt": gọi POST /api/admin/orders/{order_code}/approve.
  const s=hanPlanState(); // [Giải thích] Lấy trạng thái gói.
  if(btn.disabled) return; // [Giải thích] Chặn bấm trùng.
  btn.disabled=true; btn.textContent='Đang duyệt…'; // [Giải thích] Khóa nút trong lúc gọi API.
  try{ // [Giải thích] Bắt đầu khối có thể lỗi.
    const r=await authFetch(apiUrl('/api/admin/orders/'+encodeURIComponent(order.code)+'/approve'),{method:'POST',headers:hanAdminHeaders()}); // [Giải thích] Duyệt đơn; mã đơn được mã hóa URL cho an toàn.
    const d=await r.json().catch(()=>({})); // [Giải thích] Đọc JSON phản hồi.
    if(!r.ok) throw new Error(hanPlanErr(d,r)); // [Giải thích] Lỗi HTTP thì báo ra.
    showToast('Đã duyệt đơn '+order.code+' ✅'); // [Giải thích] Báo duyệt thành công.
    s.orders=s.orders.filter(o=>o.code!==order.code); // [Giải thích] Xóa đơn khỏi danh sách chờ trong bộ nhớ.
    row.remove(); // [Giải thích] Xóa dòng đơn khỏi giao diện.
    const st=hanPlanEl('hanAdminStatus'); // [Giải thích] Dòng trạng thái.
    st.textContent=s.orders.length?`Đã duyệt ${order.code}. Còn ${s.orders.length} đơn chờ duyệt.`:'Đã duyệt xong, không còn đơn nào chờ.'; // [Giải thích] Cập nhật số đơn còn lại.
  }catch(e){ // [Giải thích] Duyệt thất bại.
    btn.disabled=false; btn.textContent='Duyệt'; // [Giải thích] Mở lại nút để thử lại.
    const msg='Duyệt thất bại: '+(e&&e.message?e.message:'lỗi không rõ'); // [Giải thích] Câu báo lỗi.
    hanPlanEl('hanAdminStatus').textContent=msg; showToast(msg); // [Giải thích] Hiện lỗi trong popup và bằng toast.
  } // [Giải thích] Kết thúc try/catch.
} // [Giải thích] Kết thúc hàm hanAdminApprove.
hanPlanEl('hanUpgradeBtn')?.addEventListener('click',()=>{ hanPlanEl('accountMenu')?.classList.remove('open'); hanProOpen(false); }); // [Giải thích] Bấm "Nạp Pro 10k" trong menu avatar: đóng menu rồi mở popup nâng cấp.
hanPlanEl('hanProClose')?.addEventListener('click',hanProClose); // [Giải thích] Nút ✕ đóng popup nâng cấp.
hanPlanEl('hanProModal')?.addEventListener('click',e=>{ if(e.target===e.currentTarget) hanProClose(); }); // [Giải thích] Bấm ra vùng tối bên ngoài cũng đóng popup.
hanPlanEl('hanProGetQrBtn')?.addEventListener('click',()=>{ void hanProCreateOrder(); }); // [Giải thích] Bấm "Lấy mã QR 10k" thì tạo đơn.
hanPlanEl('hanProCopyBtn')?.addEventListener('click',()=>{ void hanProCopyCode(); }); // [Giải thích] Bấm Copy thì chép mã lời nhắn.
hanPlanEl('hanProPaidBtn')?.addEventListener('click',hanProPaid); // [Giải thích] Bấm "Tôi đã chuyển khoản".
hanPlanEl('hanProQrImg')?.addEventListener('error',()=>{ hanPlanEl('hanProQrError').textContent='Chưa tải được ảnh QR (/assets/zalopay-qr.png). Cậu báo Admin giúp nhé.'; }); // [Giải thích] Ảnh QR không có/hỏng thì báo rõ thay vì hiện ô trống.
hanPlanEl('hanAdminOrdersBtn')?.addEventListener('click',()=>{ hanPlanEl('accountMenu')?.classList.remove('open'); hanAdminOpen(); }); // [Giải thích] Admin bấm "Duyệt đơn" trong menu avatar: đóng menu rồi mở popup.
hanPlanEl('hanAdminClose')?.addEventListener('click',hanAdminClose); // [Giải thích] Nút ✕ đóng popup Duyệt đơn.
hanPlanEl('hanAdminModal')?.addEventListener('click',e=>{ if(e.target===e.currentTarget) hanAdminClose(); }); // [Giải thích] Bấm vùng tối bên ngoài cũng đóng popup Duyệt đơn.
hanPlanEl('hanAdminRefreshBtn')?.addEventListener('click',()=>{ void hanAdminLoad(); }); // [Giải thích] Nút "Tải lại danh sách".
document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ hanProClose(); hanAdminClose(); } }); // [Giải thích] Phím Esc đóng cả hai popup.
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&authUser) void hanPlanRefresh(false); }); // [Giải thích] Quay lại tab thì làm mới gói (tối đa 30 giây một lần) để huy hiệu tự lên Pro sau khi Admin duyệt.
// refreshAuthMe: có timeout để không treo UI vô thời hạn khi mạng chậm/API
// đứng — sau AUTH_ME_TIMEOUT_MS sẽ tự abort thay vì chờ mãi.
const AUTH_ME_TIMEOUT_MS = 8000; // [Giải thích] Thông số thời gian để điều khiển timeout hoặc nhịp xử lý.
let __authMeInFlight = null; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
async function refreshAuthMe(){ // [Giải thích] Kiểm tra phiên đăng nhập với server, có timeout và gộp request đang chạy | Lý do: tránh treo giao diện và tránh gọi /me nhiều lần cùng lúc.
  if(__authMeInFlight) return __authMeInFlight; // dedupe: tránh gọi /api/auth/me trùng nếu bị gọi chồng lúc đang chờ
  const token=getAuthToken(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(!token){syncAuthUi();return false;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  __authMeInFlight=(async()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    const controller=new AbortController(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    const timeoutId=setTimeout(()=>controller.abort(), AUTH_ME_TIMEOUT_MS); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      const r=await authFetch(apiUrl('/api/auth/me'),{cache:'no-store',signal:controller.signal}); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
      const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
      if(getAuthToken()!==token) return !!authUser; // Trong lúc chờ đã đăng nhập/đăng xuất khác: bỏ kết quả cũ.
      if(r.status===401||r.status===403){ clearAuthSession(); return false; } // Token hết hạn: về chế độ Khách.
      if(!r.ok)throw new Error(d.detail||'HTTP '+r.status); // Lỗi server tạm thời: giữ token. // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const previousUsername=authUser?.username||(()=>{try{return JSON.parse(localStorage.getItem(AUTH_USER_KEY)||'{}').username||''}catch(_){return ''}})(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
      bindLegacyBrowserDataOwner(previousUsername); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
      authUser=d.user; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
      localStorage.setItem(AUTH_USER_KEY,JSON.stringify(authUser)); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
      syncAuthUi(); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
      if((authUser?.username||'')!==previousUsername||historyOwnerUsername!==String(authUser?.username||'').trim().toLowerCase().replace(/\s+/g,' '))void handleAuthAccountChanged(authUser?.username||''); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      return true; // [Giải thích] Trả kết quả về nơi gọi hàm.
    }catch(_){ // Mất mạng / quá 8 giây: KHÔNG xóa token, lát nữa thử lại.
      syncAuthUi();
      return false; // [Giải thích] Trả kết quả về nơi gọi hàm.
    }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      clearTimeout(timeoutId); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
    }
  })();
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    return await __authMeInFlight; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    __authMeInFlight=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  }
}
function setAuthStatus(text,ok=false){ // [Giải thích] Hiển thị thông báo thành công hoặc lỗi trong khu vực đăng nhập.
  const el=document.getElementById('authStatus'); if(!el)return; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  el.textContent=text||''; el.className='auth-status '+(ok?'ok':'err'); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}
function switchAuthTab(mode){ // [Giải thích] Chuyển giữa biểu mẫu đăng nhập và đăng ký.
  const login=mode==='login'; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  document.getElementById('authLoginPanel').style.display=login?'block':'none'; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('authRegisterPanel').style.display=login?'none':'block'; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('authLoginTab').classList.toggle('active',login); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('authRegisterTab').classList.toggle('active',!login); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  setAuthStatus(''); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
}
document.getElementById('authLoginTab')?.addEventListener('click',()=>switchAuthTab('login')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('authRegisterTab')?.addEventListener('click',()=>switchAuthTab('register')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('authLoginBtn')?.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const username=document.getElementById('authLoginName').value.trim(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const password=document.getElementById('authLoginPassword').value; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(!username||!password){setAuthStatus('Nhập tên tài khoản và mật khẩu nha.');return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const loginBtn=document.getElementById('authLoginBtn'); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const loginSpinner=document.getElementById('authLoginSpinner'); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(loginBtn?.classList.contains('is-loading'))return; // chặn bấm liên tục
  loginBtn?.classList.add('is-loading'); if(loginBtn)loginBtn.disabled=true; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(loginSpinner)loginSpinner.hidden=false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  setAuthStatus(''); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await fetch(apiUrl('/api/auth/login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})}); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    if(!r.ok)throw new Error(d.detail||'Đăng nhập thất bại.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    // Vào app ngay: cập nhật session + UI trước, KHÔNG await loadGreeting()
    // để tránh cảm giác đứng/lag sau khi bấm đăng nhập. Lời chào tự chạy nền
    // và có dedupe (requestGreetingOnce) để không bị gọi trùng với luồng
    // window 'load' nếu 2 bên tình cờ chồng thời điểm.
    setAuthSession(d); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
    setAuthStatus('Đăng nhập thành công 💜',true); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
    void historyRestorePromise.finally(()=>requestGreetingOnce()); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  }catch(e){setAuthStatus(e.message||'Đăng nhập thất bại.');} // [Giải thích] Kết thúc khối xử lý hiện tại.
  finally{ // [Giải thích] Chạy phần dọn dẹp dù thao tác trước thành công hay thất bại.
    loginBtn?.classList.remove('is-loading'); if(loginBtn)loginBtn.disabled=false; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    if(loginSpinner)loginSpinner.hidden=true; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
});
document.getElementById('authRegisterBtn')?.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const username=document.getElementById('authRegisterName').value.trim(); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const password=document.getElementById('authRegisterPassword').value; // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(!username||!password){setAuthStatus('Nhập tên tài khoản và mật khẩu nha.');return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const regBtn=document.getElementById('authRegisterBtn'); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  const regSpinner=document.getElementById('authRegisterSpinner'); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
  if(regBtn?.classList.contains('is-loading'))return; // chặn bấm liên tục
  regBtn?.classList.add('is-loading'); if(regBtn)regBtn.disabled=true; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(regSpinner)regSpinner.hidden=false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  setAuthStatus(''); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await fetch(apiUrl('/api/auth/register'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})}); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ kết nối backend, Vườn và đăng nhập.
    if(!r.ok)throw new Error(d.detail||'Không đăng ký được.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    setAuthStatus(d.message||'Đã gửi yêu cầu duyệt.',true); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
    switchAuthTab('login'); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
    document.getElementById('authLoginName').value=username; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  }catch(e){setAuthStatus(e.message||'Không đăng ký được.');} // [Giải thích] Kết thúc khối xử lý hiện tại.
  finally{ // [Giải thích] Chạy phần dọn dẹp dù thao tác trước thành công hay thất bại.
    regBtn?.classList.remove('is-loading'); if(regBtn)regBtn.disabled=false; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    if(regSpinner)regSpinner.hidden=true; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
});
const GOOGLE_CLIENT_ID='413281788164-t2ajghhlbvjniq7u3vs732cn9omk6b46.apps.googleusercontent.com'; // [Giải thích] Client ID công khai của Google (không phải bí mật), dùng để Google biết đang đăng nhập vào app Hân.
async function handleGoogleCredential(response){ // [Giải thích] Google gọi hàm này sau khi người dùng chọn tài khoản xong.
  const credential=response&&response.credential; // [Giải thích] Lấy "mã Google" (ID token) từ câu trả lời.
  if(!credential){setAuthStatus('Không nhận được thông tin từ Google, thử lại nha.');return;} // [Giải thích] Không có mã thì báo lỗi và dừng.
  setAuthStatus('Đang đăng nhập bằng Google…'); // [Giải thích] Báo cho người dùng biết đang xử lý.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await fetch(apiUrl('/api/auth/google'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential})}); // [Giải thích] Gửi mã Google lên backend để backend hỏi lại Google cho chắc chắn.
    const d=await r.json().catch(()=>({})); // [Giải thích] Đọc JSON backend trả về; lỗi thì dùng đối tượng rỗng.
    if(!r.ok)throw new Error(d.detail||'Đăng nhập Google thất bại.'); // [Giải thích] Backend báo lỗi thì ném lỗi kèm lời giải thích.
    setAuthSession(d); // [Giải thích] Lưu token và thông tin tài khoản, giống đăng nhập thường.
    setAuthStatus('Đăng nhập thành công 💜',true); // [Giải thích] Báo thành công.
    void historyRestorePromise.finally(()=>requestGreetingOnce()); // [Giải thích] Khôi phục lịch sử rồi chào, giống đăng nhập thường.
  }catch(e){setAuthStatus(e.message||'Đăng nhập Google thất bại.');} // [Giải thích] Có lỗi thì hiện thông báo lỗi.
} // [Giải thích] Kết thúc hàm handleGoogleCredential.
function initGoogleSignIn(tries=0){ // [Giải thích] Vẽ nút Google; script của Google tải chậm nên thử lại vài lần.
  const box=document.getElementById('googleSignInBtn'); // [Giải thích] Tìm khung sẽ chứa nút Google.
  if(!box)return; // [Giải thích] Không có khung thì không làm gì.
  if(!(window.google&&google.accounts&&google.accounts.id)){ // [Giải thích] Script Google chưa tải xong.
    if(tries<50){setTimeout(()=>initGoogleSignIn(tries+1),200);} // [Giải thích] Chờ 0,2 giây rồi thử lại, tối đa khoảng 10 giây.
    else{const wrap=document.getElementById('googleSignInWrap'); if(wrap)wrap.style.display='none';} // [Giải thích] Quá lâu (mất mạng/bị chặn) thì ẩn phần Google để không gây rối.
    return; // [Giải thích] Dừng lần chạy này.
  } // [Giải thích] Kết thúc kiểm tra script Google.
  google.accounts.id.initialize({client_id:GOOGLE_CLIENT_ID,callback:handleGoogleCredential,auto_select:false}); // [Giải thích] Cấu hình Google: dùng Client ID của Hân, nhận kết quả bằng hàm handleGoogleCredential, không tự chọn tài khoản.
  google.accounts.id.renderButton(box,{theme:'outline',size:'large',text:'continue_with',shape:'pill',locale:'vi',width:Math.min(320,box.clientWidth||280)}); // [Giải thích] Vẽ nút "Tiếp tục với Google" bằng tiếng Việt.
} // [Giải thích] Kết thúc hàm initGoogleSignIn.
initGoogleSignIn(); // [Giải thích] Chạy ngay khi trang tải để hiện nút Google.
document.getElementById('logoutBtn')?.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  try{await authFetch(apiUrl('/api/auth/logout'),{method:'POST'});}catch(_){} // [Giải thích] Gửi request tới backend và chờ phản hồi.
  clearAuthSession(); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  showToast('Đã đăng xuất khỏi Hân'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
});
async function ensureAuth(){ // [Giải thích] Yêu cầu người dùng đăng nhập trước khi chạy chức năng cần tài khoản.
  if(await refreshAuthMe())return true; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  switchAuthTab('login'); // [Giải thích] Bước xử lý trong phần kết nối backend, Vườn và đăng nhập.
  return false; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

const THEME_KEY = 'giahan_theme_v2'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái kết nối backend, Vườn và đăng nhập.

/* ============================================================
   AI EMOTION SKIN — bật/tắt + nạp video + tự đổi theo cảm xúc AI
   ============================================================ */
const SKIN_SETTINGS_KEY='giahan_skin_settings_v1'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái Skin biểu cảm và video.
const SKIN_DB_NAME='giahan_skin_db_v1'; // [Giải thích] Tên cơ sở dữ liệu IndexedDB chứa video Skin.
const SKIN_STORE_NAME='skins'; // [Giải thích] Tên object store lưu video Skin.
const SKIN_EMOTIONS=[ // [Giải thích] Danh sách mã cảm xúc và nhãn hiển thị tương ứng.
  ['default','⭐ Mặc định'],['laugh','😂 Cười'],['happy','😄 Vui'],['love','💗 Yêu'],['cute','🥰 Dễ thương'], // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
  ['sad','😢 Buồn'],['scared','😨 Sợ'],['angry','😡 Giận'],['shy','😳 Ngại'],['proud','😎 Vênh'],['touched','🥹 Cảm động'],['silly','🤪 Ngốc nghếch'] // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
]; // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
const SKIN_EMOTION_NAMES=Object.fromEntries(SKIN_EMOTIONS); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
let skinObjectUrls=new Map(); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
let pendingSkinFiles=new Map(); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
let skinDbPromise=null; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
let activeSkinKey='default'; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
// Live skin elements are declared before initSkinSystem() because skin settings
// initialize early during script evaluation.
const liveSkinVideo = document.getElementById('liveSkinVideo'); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
const liveSkinPlaceholder = document.getElementById('liveSkinPlaceholder'); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
const liveSkinEmotion = document.getElementById('liveSkinEmotion'); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.

function readSkinSettings(){ // [Giải thích] Đọc thiết lập bật/tắt Skin từ localStorage.
  try{return {...{enabled:false},...JSON.parse(localStorage.getItem(SKIN_SETTINGS_KEY)||'{}')};} // [Giải thích] Đọc dữ liệu đã lưu trong trình duyệt.
  catch(_){return {enabled:false};} // [Giải thích] Xử lý lỗi để ứng dụng không dừng đột ngột.
}
function saveSkinSettings(partial={}){const next={...readSkinSettings(),...partial};localStorage.setItem(SKIN_SETTINGS_KEY,JSON.stringify(next));return next;} // [Giải thích] Lưu thay đổi thiết lập Skin.
function openSkinDb(){ // [Giải thích] Mở IndexedDB để lưu video biểu cảm trong trình duyệt | Lý do: IndexedDB hỗ trợ Blob/video tốt hơn localStorage vốn chỉ phù hợp dữ liệu nhỏ dạng chuỗi.
  if(skinDbPromise) return skinDbPromise; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  skinDbPromise=new Promise((resolve,reject)=>{ // [Giải thích] Đóng gói thao tác bất đồng bộ thành Promise.
    if(!('indexedDB' in window)){reject(new Error('Trình duyệt không hỗ trợ IndexedDB'));return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const req=indexedDB.open(SKIN_DB_NAME,1); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(SKIN_STORE_NAME))db.createObjectStore(SKIN_STORE_NAME,{keyPath:'emotion'});}; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    req.onsuccess=()=>resolve(req.result); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Skin biểu cảm và video.
    req.onerror=()=>reject(req.error||new Error('Không mở được kho Skin')); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Skin biểu cảm và video.
  });
  return skinDbPromise; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
async function putSkinRecord(emotion,file){const db=await openSkinDb();return new Promise((resolve,reject)=>{const tx=db.transaction(SKIN_STORE_NAME,'readwrite');tx.objectStore(SKIN_STORE_NAME).put({emotion,blob:file,filename:file.name,type:file.type,updatedAt:Date.now()});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});} // [Giải thích] Lưu video Skin vào IndexedDB theo mã cảm xúc | Lý do: lưu Blob trực tiếp, không phải chuyển video thành chuỗi Base64 lớn.
async function getSkinRecord(emotion){const db=await openSkinDb();return new Promise((resolve,reject)=>{const tx=db.transaction(SKIN_STORE_NAME,'readonly');const req=tx.objectStore(SKIN_STORE_NAME).get(emotion);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});} // [Giải thích] Lấy video Skin theo mã cảm xúc.
async function getAllSkinRecords(){const db=await openSkinDb();return new Promise((resolve,reject)=>{const tx=db.transaction(SKIN_STORE_NAME,'readonly');const req=tx.objectStore(SKIN_STORE_NAME).getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);});} // [Giải thích] Đọc toàn bộ video Skin đã nạp.
async function deleteSkinRecord(emotion){const db=await openSkinDb();return new Promise((resolve,reject)=>{const tx=db.transaction(SKIN_STORE_NAME,'readwrite');tx.objectStore(SKIN_STORE_NAME).delete(emotion);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});} // [Giải thích] Xóa video Skin khỏi IndexedDB.
function revokeSkinUrl(emotion){const old=skinObjectUrls.get(emotion);if(old){URL.revokeObjectURL(old);skinObjectUrls.delete(emotion);}} // [Giải thích] Thu hồi URL tạm để giải phóng tài nguyên bộ nhớ.
async function makeSkinUrl(emotion){ // [Giải thích] Tạo URL tạm cho video Skin từ file mới hoặc IndexedDB | Lý do: phát Blob bằng object URL, không cần nhúng toàn bộ video vào HTML.
  const pending=pendingSkinFiles.get(emotion); if(pending){revokeSkinUrl(emotion);const url=URL.createObjectURL(pending);skinObjectUrls.set(emotion,url);return url;} // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  const record=await getSkinRecord(emotion); if(!record?.blob) return null; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  revokeSkinUrl(emotion); const url=URL.createObjectURL(record.blob); skinObjectUrls.set(emotion,url); return url; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
}
function skinIsEnabled(){return !!readSkinSettings().enabled;} // [Giải thích] Kiểm tra người dùng có bật Skin biểu cảm không.
function updateSkinVisibility(){ // [Giải thích] Cập nhật trạng thái hiển thị và dừng video khi Skin tắt.
  const enabled=skinIsEnabled(); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  const wrap=document.getElementById('skinPlayerWrap'), panel=document.getElementById('skinUploadPanel'), toggle=document.getElementById('skinEnabledToggle'); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  if(toggle)toggle.checked=enabled; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(wrap){wrap.classList.toggle('on',enabled);wrap.setAttribute('aria-hidden',enabled?'false':'true');} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(panel)panel.style.display=enabled?'block':'none'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!enabled){const video=document.getElementById('skinPlayerVideo');if(video){video.pause();video.removeAttribute('src');video.load();video.style.display='none';} const ph=document.getElementById('skinPlayerPlaceholder');if(ph){ph.style.display='grid';ph.innerHTML='🎭<br>Skin biểu cảm đang tắt.';} setLiveSkinPlayer('default',null,null); if(liveSkinEmotion) liveSkinEmotion.textContent='Mặc định';} // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
}
function skinFileButton(emotion){return `<label class="mini-btn" for="skin-file-${emotion}">🖥️ Chọn video</label><input class="skin-file-input" id="skin-file-${emotion}" data-emotion="${emotion}" type="file" accept="video/*">`;} // [Giải thích] Tạo nút chọn video cho từng loại cảm xúc.
async function renderSkinSettings(){ // [Giải thích] Vẽ danh sách Skin và các nút nạp, xem trước, xóa.
  const list=document.getElementById('skinList'), countEl=document.getElementById('skinUploadCount'); if(!list)return; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  const records=await getAllSkinRecords().catch(()=>[]); const recordMap=new Map(records.map(r=>[r.emotion,r])); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  list.innerHTML=''; let count=0; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  for(const [emotion,label] of SKIN_EMOTIONS){ // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
    const rec=recordMap.get(emotion); const pending=pendingSkinFiles.get(emotion); const exists=!!rec||!!pending; if(rec)count++; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const row=document.createElement('div'); row.className='skin-row'; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const copy=document.createElement('div'); copy.className='skin-row-copy'; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const strong=document.createElement('strong'); strong.textContent=label; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const small=document.createElement('small'); small.textContent=pending?`Đã chọn: ${pending.name}`:rec?`✓ Đã nạp • ${rec.filename||'video'}`:'Chưa có skin'; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    copy.append(strong,small); // [Giải thích] Thêm phần tử vào giao diện.
    const actions=document.createElement('div'); actions.className='skin-row-actions'; actions.innerHTML=skinFileButton(emotion); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const inputEl=actions.querySelector('input'); inputEl.addEventListener('change',()=>{const f=inputEl.files?.[0];if(!f)return;if(!f.type.startsWith('video/')){showToast('Cậu chọn giúp Hân một video nha');inputEl.value='';return;}pendingSkinFiles.set(emotion,f);renderSkinSettings();}); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const saveBtn=document.createElement('button');saveBtn.className='mini-btn';saveBtn.type='button';saveBtn.textContent='Nạp';saveBtn.disabled=!pending; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    saveBtn.addEventListener('click',async()=>{const f=pendingSkinFiles.get(emotion);if(!f)return;try{await putSkinRecord(emotion,f);pendingSkinFiles.delete(emotion);inputEl.value='';await renderSkinSettings();showToast(`Đã nạp Skin ${SKIN_EMOTION_NAMES[emotion]||emotion}`);if(activeSkinKey===emotion)await applyEmotionSkin(emotion,true);}catch(e){showToast('Nạp Skin lỗi: '+e.message);}}); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const previewBtn=document.createElement('button');previewBtn.className='mini-btn';previewBtn.type='button';previewBtn.textContent='▶ Xem';previewBtn.disabled=!exists; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    previewBtn.addEventListener('click',async()=>{try{const url=await makeSkinUrl(emotion);if(!url){showToast('Skin này chưa có video');return;} const v=document.getElementById('skinPlayerVideo'); const ph=document.getElementById('skinPlayerPlaceholder'); if(v){v.src=url;v.style.display='block';ph.style.display='none';v.currentTime=0;await v.play().catch(()=>{});} }catch(e){showToast('Không xem được Skin: '+e.message);}}); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    const delBtn=document.createElement('button');delBtn.className='mini-btn';delBtn.type='button';delBtn.textContent='Xóa';delBtn.disabled=!exists; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
    delBtn.addEventListener('click',async()=>{if(!confirm(`Xóa Skin ${SKIN_EMOTION_NAMES[emotion]||emotion}?`))return;try{pendingSkinFiles.delete(emotion);await deleteSkinRecord(emotion).catch(()=>{});revokeSkinUrl(emotion);if(activeSkinKey===emotion)activeSkinKey='default';await renderSkinSettings();if(skinIsEnabled())await applyEmotionSkin('default',true);showToast('Đã xóa Skin');}catch(e){showToast('Xóa Skin lỗi: '+e.message);}}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    actions.append(saveBtn,previewBtn,delBtn); row.append(copy,actions); list.appendChild(row); // [Giải thích] Thêm phần tử vào giao diện.
  }
  if(countEl)countEl.textContent=`${count}/12 đã nạp`; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  updateSkinVisibility(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
}

function extractSkinMarker(text){const m=String(text||'').match(/\[SKIN:(default|laugh|happy|love|cute|sad|scared|angry|shy|proud|touched|silly)\]/i);return m?m[1].toLowerCase():null;} // [Giải thích] Đọc marker SKIN nội bộ từ phản hồi backend.
// Marker nội lộ ra từ backend/model: [SKIN:*] và trích dẫn evidence [E1], [E1, E2].
const INTERNAL_MARKER_RE=/[ \t]*(?:\[SKIN:[a-z_]*\]|\[E\d{1,3}(?:\s*,\s*E?\d{1,3})*\])[ \t]*/gi; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
// Phần đầu của marker còn dang dở ở cuối chuỗi (vd "[SK", "[SKIN:la", "[E1,") — ẩn trong lúc stream.
const PARTIAL_MARKER_TAIL_RE=/[ \t]*\[(?:S(?:K(?:I(?:N(?::[a-z_]*)?)?)?)?|E(?:\d{1,3}(?:\s*,\s*E?\d{0,3})*\s*)?)?$/i; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
function stripInternalMarkers(text,opts){ // [Giải thích] Lọc marker nội bộ khỏi nội dung hiển thị, kể cả marker bị chia khi stream.
  let out=String(text??''); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  if(out.indexOf('[')>=0){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    out=out.replace(INTERNAL_MARKER_RE,(m,offset,str)=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      const prev=offset>0?str[offset-1]:''; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
      const next=str[offset+m.length]||''; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
      if(!prev||prev==='\n'||!next||next==='\n'||/[.,!?…;:)\]]/.test(next)) return ''; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      return ' '; // [Giải thích] Trả kết quả về nơi gọi hàm.
    });
    if(opts&&(opts.streaming||opts.final)) out=out.replace(PARTIAL_MARKER_TAIL_RE,''); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
  return out; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function cleanSkinMarker(text){return stripInternalMarkers(text,{final:true}).replace(/[ \t]{2,}/g,' ').trim();} // [Giải thích] Làm sạch phản hồi cuối cùng trước khi đưa lên giao diện.
function detectSkinFromText(text){ // [Giải thích] Nhận diện cảm xúc bằng từ khóa trong câu trả lời để chọn Skin.
  const t=String(text||'').toLowerCase(); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  if(/haha|ㅋㅋ|(?:hãy\s*)?cười(?:\s*(?:đi|nào|cho tôi xem|cho t(?:ôi)? xem|lên))?|khá buồn cười|buồn cười|cười xỉu|cười chết|🤣|😂|😆/.test(t))return'laugh'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/vui quá|vuiii|hạnh phúc|phấn khích|zui|yay|yeah|tuyệt vời|🎉|😄|😁|✨/.test(t))return'happy'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/yêu hân|thương hân|iu hân|iu quá|yêu quá|mê hân|💗|❤️|🥰/.test(t))return'love'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/dễ thương|cute|đáng yêu|awww|ỏ|🥺|😊/.test(t))return'cute'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/buồn|tủi|chán|mệt mỏi|khóc|khổ|down|😭|😢|🥲/.test(t))return'sad'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/sợ|ghê quá|kinh quá|hoảng|khiếp|😨|😱/.test(t))return'scared'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/bực|giận|ức chế|cáu|tức quá|điên|😡|😤/.test(t))return'angry'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/ngại|quê quá|xấu hổ|thẹn|😳/.test(t))return'shy'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/flex|đỉnh chưa|tui giỏi|ta giỏi|tự hào|pro quá|😎|🤭/.test(t))return'proud'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/cảm động|xúc động|rưng rưng|muốn khóc vì|🥹/.test(t))return'touched'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(/lú|ngơ|ngốc|não cá vàng|ảo ma|🤪|😵/.test(t))return'silly'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return null; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
async function resolveSkinForEmotion(emotion){ // [Giải thích] Tìm video đúng cảm xúc, nếu thiếu thì thử Skin mặc định.
  const wanted=SKIN_EMOTION_NAMES[emotion]?emotion:'default'; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  const wantedRec=await getSkinRecord(wanted).catch(()=>null); if(wantedRec?.blob)return wanted; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  if(wanted!=='default'){const fallback=await getSkinRecord('default').catch(()=>null);if(fallback?.blob)return'default';} // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  return null; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
async function setLiveSkinPlayer(emotion, resolved, url){ // [Giải thích] Đồng bộ video biểu cảm trên giao diện Live.
  if(!liveSkinVideo || !liveSkinPlaceholder) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!window.__liveModeActive){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    liveSkinVideo.pause(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
    liveSkinVideo.removeAttribute('src'); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
    liveSkinVideo.load(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
    liveSkinVideo.style.display='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    liveSkinPlaceholder.style.display='grid'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    if(liveSkinEmotion) liveSkinEmotion.textContent=SKIN_EMOTION_NAMES[emotion]||'Mặc định'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  if(!url){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    liveSkinVideo.pause(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
    liveSkinVideo.removeAttribute('src'); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
    liveSkinVideo.load(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
    liveSkinVideo.style.display='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    liveSkinPlaceholder.style.display='grid'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    liveSkinPlaceholder.innerHTML=skinIsEnabled() // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      ? '🎭<br>Cậu nạp Skin video cho biểu cảm này là Hân chạy được liền nè.' // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
      : '🎭<br>Skin đang tắt.'; // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
    if(liveSkinEmotion) liveSkinEmotion.textContent=SKIN_EMOTION_NAMES[emotion]||'Mặc định'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  liveSkinVideo.classList.remove('skin-fade'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  void liveSkinVideo.offsetWidth; // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
  liveSkinVideo.classList.add('skin-fade'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveSkinVideo.src=url; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Skin biểu cảm và video.
  liveSkinVideo.loop=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Skin biểu cảm và video.
  liveSkinVideo.muted=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Skin biểu cảm và video.
  liveSkinVideo.playsInline=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Skin biểu cảm và video.
  liveSkinVideo.style.display='block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveSkinPlaceholder.style.display='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveSkinEmotion) liveSkinEmotion.textContent=SKIN_EMOTION_NAMES[resolved]||resolved||'Mặc định'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  await liveSkinVideo.play().catch(()=>{}); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
}

async function applyEmotionSkin(emotion,force=false){ // [Giải thích] Chọn và phát Skin phù hợp với cảm xúc đã nhận diện.
  if(!skinIsEnabled()) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!emotion) emotion='default'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!force && emotion===activeSkinKey){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    // Emotion không đổi nhưng Live Mode có thể vừa mở: đồng bộ player live.
    if(window.__liveModeActive && liveSkinVideo && liveSkinVideo.style.display==='none'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const resolvedSame=await resolveSkinForEmotion(emotion); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
      const urlSame=resolvedSame?await makeSkinUrl(resolvedSame):null; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
      await setLiveSkinPlayer(emotion,resolvedSame,urlSame); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    }
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  const resolved=await resolveSkinForEmotion(emotion); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  const url=resolved?await makeSkinUrl(resolved):null; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  const v=document.getElementById('skinPlayerVideo'), ph=document.getElementById('skinPlayerPlaceholder'), badge=document.getElementById('skinPlayerEmotion'); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  activeSkinKey=resolved||emotion; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Skin biểu cảm và video.
  if(!v||!ph){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    await setLiveSkinPlayer(emotion,resolved,url); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  if(!url){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    v.pause();v.removeAttribute('src');v.load();v.style.display='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    ph.style.display='grid'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    ph.innerHTML='🎭<br>Cậu nạp Skin video cho biểu cảm này là Hân chạy được liền nè.'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    if(badge)badge.textContent=SKIN_EMOTION_NAMES[emotion]||'Mặc định'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    v.classList.remove('skin-fade');void v.offsetWidth;v.classList.add('skin-fade'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    v.src=url;v.loop=true;v.muted=true;v.playsInline=true;v.style.display='block';ph.style.display='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    if(badge)badge.textContent=SKIN_EMOTION_NAMES[resolved]||resolved; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    await v.play().catch(()=>{}); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
  }
  await setLiveSkinPlayer(emotion,resolved,url); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
}

// ensureSkinReady: gom việc đọc TOÀN BỘ kho Skin trong IndexedDB
// (getAllSkinRecords) + preload video mặc định vào 1 hàm lazy, có dedupe
// bằng in-flight promise. Trước đây initSkinSystem() làm việc này ngay khi
// trang vừa mở (kể cả khi người dùng chưa hề mở Cài đặt hay Live), gây đọc
// IndexedDB + tải video ngay từ đầu dù chưa cần — nặng máy/Chrome vô ích.
// Giờ chỉ gọi ensureSkinReady() đúng lúc thực sự cần hiển thị: khi mở modal
// Cài đặt (có mục Skin) hoặc khi mở Live Mode (nơi video Skin thật sự hiện ra).
let __skinReadyPromise=null; // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
function ensureSkinReady(){ // [Giải thích] Nạp dữ liệu Skin đúng lúc cần, đồng thời tránh khởi tạo lặp | Lý do: lazy-load để trang mở nhanh hơn, không đọc IndexedDB khi chưa dùng Skin.
  if(__skinReadyPromise) return __skinReadyPromise; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  __skinReadyPromise=(async()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    await renderSkinSettings().catch(e=>console.warn('[Skin] renderSkinSettings lỗi:',e?.message||e)); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    if(skinIsEnabled()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      await applyEmotionSkin('default',true).catch(e=>console.warn('[Skin] preload lỗi:',e?.message||e)); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    }
  })();
  return __skinReadyPromise; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function initSkinSystem(){ // [Giải thích] Gắn sự kiện bật/tắt Skin và khởi tạo trạng thái ban đầu.
  const toggle=document.getElementById('skinEnabledToggle'); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  toggle?.addEventListener('change',async()=>{saveSkinSettings({enabled:!!toggle.checked});updateSkinVisibility();if(toggle.checked){await renderSkinSettings();await applyEmotionSkin('default',true);}else{activeSkinKey='default';}}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  // Chỉ cập nhật hiển thị bật/tắt (đọc localStorage, rẻ) — KHÔNG đọc
  // IndexedDB và KHÔNG preload video ở bước khởi động trang.
  updateSkinVisibility(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
}
initSkinSystem(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.

const STATUS_MESSAGES = [ // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  'Hôm nay mệt không? Cứ quăng hết đây cho Hân.', // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
  'Góc nhỏ này chỉ có tụi mình thôi, nói gì cũng được.', // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
  'Cứ xả đi, Hân không chụp màn hình đâu...', // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
  'Adaptive Companion: Đang trực chiến 24/7 vì bạn.', // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
  'Đang kết nối tầng cảm xúc — Cứ nói gì tùy ý nha.' // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
]; // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.
function setRandomStatus(){ // [Giải thích] Chọn ngẫu nhiên một câu trạng thái hiển thị trên giao diện.
  const status = document.getElementById('status'); // [Giải thích] Khai báo dữ liệu phục vụ Skin biểu cảm và video.
  if(status) status.textContent = STATUS_MESSAGES[Math.floor(Math.random()*STATUS_MESSAGES.length)]; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
setRandomStatus(); // [Giải thích] Bước xử lý trong phần Skin biểu cảm và video.

const chat = document.getElementById('chat'), input = document.getElementById('input'), composer = document.getElementById('composer'), sendBtn = document.getElementById('sendBtn'), toast = document.getElementById('toast'), statusEl = document.getElementById('status'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
let busy=false, currentMessages=[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
function showToast(msg){toast.textContent=msg;toast.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.classList.remove('show'),2300)} // [Giải thích] Hiển thị thông báo ngắn ở góc giao diện.
// BUG CŨ: escapeHtml() được gọi ở loadMemory() và showEvidencePopup() (panel
// Memory và panel Evidence trong Home) nhưng chưa từng được định nghĩa ở đâu
// trong file — mở 1 trong 2 panel này sẽ crash với "escapeHtml is not
// defined" và panel hiện trống. Thêm hàm escape HTML chuẩn (chặn cả XSS nếu
// dữ liệu memory/evidence chứa ký tự HTML) để 2 tính năng này chạy được.
function escapeHtml(value){ // [Giải thích] Mã hóa ký tự HTML đặc biệt để tránh chèn HTML ngoài ý muốn | Lý do: hiển thị dữ liệu như văn bản, không để nội dung người dùng trở thành HTML chạy được.
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ // [Giải thích] Trả kết quả về nơi gọi hàm.
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  }[ch])); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
}
function formatRelativeTime(ts){ // [Giải thích] Đổi timestamp thành cách nói thời gian dễ đọc như vài phút trước.
  const t=Number(ts)||Date.now(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const diff=Math.max(0,Date.now()-t); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const sec=Math.floor(diff/1000); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(sec<45) return 'vừa xong'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const min=Math.floor(sec/60); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(min<60) return min+' phút trước'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const hour=Math.floor(min/60); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(hour<24) return hour+' giờ trước'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const day=Math.floor(hour/24); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(day<7) return day+' ngày trước'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const week=Math.floor(day/7); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(week<5) return week+' tuần trước'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const month=Math.floor(day/30); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(month<12) return month+' tháng trước'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const year=Math.floor(day/365); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  return year+' năm trước'; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function updateRelativeTimes(){ // [Giải thích] Cập nhật thời gian tương đối dưới các tin nhắn.
  document.querySelectorAll('.message small[data-timestamp]').forEach(el=>{ // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    const who=el.dataset.sender||'Gia Hân'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    el.textContent=who+' • '+formatRelativeTime(el.dataset.timestamp); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  });
}
function addMessage(text,type='bot',record=true){ // [Giải thích] Tạo bong bóng tin nhắn và có thể ghi vào lịch sử phiên hiện tại | Lý do: dùng createTextNode để hiện văn bản an toàn, không diễn giải nội dung chat thành HTML.
  const row=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  row.className='message-row '+type; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  const b=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  b.className='message '+type; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  b.style.minWidth='0'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.maxWidth='min(78%,650px)'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.width='fit-content'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.whiteSpace='pre-wrap'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.overflowWrap='anywhere'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.wordBreak='normal'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.hyphens='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.appendChild(document.createTextNode(String(text ?? ''))); // [Giải thích] Thêm phần tử vào giao diện.
  const small=document.createElement('small'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const ts=Date.now(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  small.dataset.timestamp=String(ts); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  small.dataset.sender=(type==='user'?'Bạn':'Gia Hân'); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  small.textContent=small.dataset.sender+' • '+formatRelativeTime(ts); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  b.appendChild(small); // [Giải thích] Thêm phần tử vào giao diện.
  row.appendChild(b); // [Giải thích] Thêm phần tử vào giao diện.
  chat.appendChild(row); // [Giải thích] Thêm phần tử vào giao diện.
  chat.scrollTop=chat.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  if(record){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    currentMessages.push({text:String(text),type,time:ts}); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
    if(type==='user' && typeof recordSchedulerUserActivity==='function')recordSchedulerUserActivity(String(text)); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
  return row // [Giải thích] Trả kết quả về nơi gọi hàm.
}

// Bong bóng tin nhắn bên người dùng (Right bubble) hiển thị THẺ ẢNH camera vừa
// chụp: <img> Base64 thật (bo góc, vừa khung chat) + dòng chú thích cố định
// "📷 [Ảnh camera tớ đã gửi]" bên dưới. Nếu người dùng có gõ thêm caption thì
// hiển thị thêm dòng đó ngay dưới chú thích, đồng thời vẫn lưu vào lịch sử.
function addImageMessage(dataUrl, userCaption){ // [Giải thích] Hiển thị ảnh người dùng gửi kèm chú thích trong khung chat.
  const row=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  row.className='message-row user'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  const b=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  b.className='message user chat-image-message'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.

  const card=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  card.className='chat-image-card'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.

  const img=document.createElement('img'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  img.className='chat-image-card-img'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  img.src=dataUrl; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  img.alt='Ảnh camera đã gửi'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  card.appendChild(img); // [Giải thích] Thêm phần tử vào giao diện.

  const cap=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  cap.className='chat-image-caption'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  cap.textContent='📷 [Ảnh camera tớ đã gửi]'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  card.appendChild(cap); // [Giải thích] Thêm phần tử vào giao diện.

  const trimmedCaption=(userCaption||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(trimmedCaption){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const extra=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    extra.className='chat-image-extra'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
    extra.textContent=trimmedCaption; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    card.appendChild(extra); // [Giải thích] Thêm phần tử vào giao diện.
  }

  b.appendChild(card); // [Giải thích] Thêm phần tử vào giao diện.
  const small=document.createElement('small'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const ts=Date.now(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  small.dataset.timestamp=String(ts); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  small.dataset.sender='Bạn'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  small.textContent='Bạn • '+formatRelativeTime(ts); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  b.appendChild(small); // [Giải thích] Thêm phần tử vào giao diện.
  row.appendChild(b); // [Giải thích] Thêm phần tử vào giao diện.
  chat.appendChild(row); // [Giải thích] Thêm phần tử vào giao diện.
  chat.scrollTop=chat.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.

  const historyText=trimmedCaption?('📷 '+trimmedCaption):'📷 [Ảnh camera tớ đã gửi]'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  currentMessages.push({text:historyText,type:'user',time:Date.now()}); // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
  if(typeof recordSchedulerUserActivity==='function')recordSchedulerUserActivity(historyText); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return row; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function getPersonaType(){return getSelectedPersona21().serverType} // [Giải thích] Xử lý phần persona của ứng dụng.
function applyTheme(theme){const norm=theme==='dark'?'dark':(theme||'default');const classes=['mint','blue','dark','sunset','rose','cyberpunk','forest','lilac'];document.body.classList.remove(...classes.map(x=>'theme-'+x));if(norm!=='default')document.body.classList.add('theme-'+norm);localStorage.setItem(THEME_KEY,norm);document.querySelectorAll('.theme-option').forEach(b=>{const on=(b.dataset.theme||'default')===(norm==='dark'?'dark':'default')||b.dataset.theme===norm;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',on?'true':'false');});} // [Giải thích] Đổi giao diện sáng/tối và đồng bộ trạng thái nút chọn.
applyTheme(localStorage.getItem(THEME_KEY)||'default'); // [Giải thích] Đọc dữ liệu đã lưu trong trình duyệt.
document.querySelectorAll('.theme-option').forEach(b=>b.addEventListener('click',()=>{applyTheme(b.dataset.theme);showToast('Đã đổi giao diện')})); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
let currentConversationId=null; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
let historyOwnerUsername=''; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
let historyRestorePromise=Promise.resolve(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
function historyAccountKey(username=authUser?.username||''){ // [Giải thích] Tạo khóa lưu lịch sử gắn với tài khoản hiện tại.
  return encodeURIComponent(String(username||'').trim().toLowerCase().replace(/\s+/g,' ')); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function activeConversationStorageKey(username=authUser?.username||''){ // [Giải thích] Tạo khóa localStorage cho cuộc trò chuyện đang mở.
  const key=historyAccountKey(username); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  return key?'giahan_active_conversation_v1:'+key:''; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
async function conversationsFetch(path,options={}){ // [Giải thích] Gọi API quản lý hội thoại và xử lý phản hồi lỗi | Lý do: lịch sử lấy từ backend theo tài khoản, không chỉ phụ thuộc bộ nhớ trình duyệt.
  const response=await authFetch(apiUrl(path),{cache:'no-store',...options,headers:{'Content-Type':'application/json',...(options.headers||{})}}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const data=await response.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(!response.ok)throw new Error(data.detail||('HTTP '+response.status)); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return data; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function renderStoredConversation(item){ // [Giải thích] Hiển thị một hội thoại đã lưu lên khung chat.
  currentMessages=[];chat.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  (Array.isArray(item?.messages)?item.messages:[]).forEach(message=>{ // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
    const type=message.role==='user'||message.type==='user'?'user':'bot'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const time=typeof message.time==='number'?message.time:(Date.parse(message.time||'')||Date.now()); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const normalized={text:String(message.text||''),type,time}; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const row=addMessage(normalized.text,type,false),meta=row.querySelector('small[data-timestamp]'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    if(meta){meta.dataset.timestamp=String(time);meta.dataset.sender=type==='user'?'Bạn':'Gia Hân';meta.textContent=meta.dataset.sender+' • '+formatRelativeTime(time);} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    currentMessages.push(normalized); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  });
  chat.scrollTop=chat.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
}
async function restoreActiveConversation(username){ // [Giải thích] Khôi phục hội thoại đang hoạt động của tài khoản.
  const storageKey=activeConversationStorageKey(username); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const id=storageKey?localStorage.getItem(storageKey):''; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(!id)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const data=await conversationsFetch('/api/conversations/'+encodeURIComponent(id)); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    if(historyOwnerUsername!==username)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    currentConversationId=String(data.conversation?.id||id); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
    renderStoredConversation(data.conversation); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  }catch(_){if(historyOwnerUsername===username){currentConversationId=null;if(storageKey)localStorage.removeItem(storageKey);}} // [Giải thích] Kết thúc khối xử lý hiện tại.
}
async function loadAdminMessageBadge(username){ // [Giải thích] Lấy số tin nhắn quản trị chưa đọc để hiển thị badge.
  const badge=document.getElementById('accountMenuAdminMessagesBadge'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(!badge)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!username){badge.style.display='none';badge.textContent='0';return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/admin-messages'),{cache:'no-store'});const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    if(!r.ok)throw new Error(d.detail||'HTTP '+r.status); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const unread=Number(d.unread||0);badge.textContent=String(unread);badge.style.display=unread>0?'inline-block':'none'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  }catch(_){badge.style.display='none';} // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
}
async function openAdminMessagesInbox(){ // [Giải thích] Mở hộp thư thông báo từ quản trị viên.
  const modal=document.getElementById('adminMessagesModal'),list=document.getElementById('adminMessagesList');if(!modal||!list)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  modal.classList.add('open');list.innerHTML='<p class="project-copy">Đang tải…</p>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/admin-messages'),{cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.detail||'HTTP '+r.status); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const messages=Array.isArray(d.messages)?d.messages:[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    list.innerHTML=messages.length?messages.slice().reverse().map(m=>`<div class="admin-message-item${m.read_at?'':' unread'}"><div>${escapeHtml(String(m.text||''))}</div><small>Admin · ${m.created_at?new Date(m.created_at).toLocaleString('vi-VN'):''}${m.read_at?'':' · Chưa đọc'}</small></div>`).join(''):'<p class="project-copy">Chưa có tin nhắn từ Admin.</p>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    for(const m of messages.filter(x=>x&&x.id&&!x.read_at).slice(-50)){ // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
      await authFetch(apiUrl('/api/admin-messages/'+encodeURIComponent(m.id)+'/read'),{method:'POST'}).catch(()=>{}); // [Giải thích] Gửi request tới backend và chờ phản hồi.
    }
    await loadAdminMessageBadge(authUser?.username||''); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
  }catch(e){list.innerHTML='<div class="admin-status">Không tải được tin nhắn.</div>';} // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}

function handleAuthAccountChanged(username){ // [Giải thích] Xử lý việc đổi tài khoản để đồng bộ lịch sử và dữ liệu liên quan.
  const normalized=String(username||'').trim().toLowerCase().replace(/\s+/g,' '); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(normalized===historyOwnerUsername)return historyRestorePromise; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  historyOwnerUsername=normalized; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  if(normalized)__greetingLoadedThisSession=false; // Đổi sang tài khoản: cho phép chào lại (khung chat vừa bị xóa).
  hanContextEpoch=0; // Không dùng số phiên của tài khoản trước khi metadata tài khoản mới được xác nhận.
  currentConversationId=null;currentMessages=[];chat.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  void loadAdminMessageBadge(normalized); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  window.dispatchEvent(new CustomEvent('han:account:changed',{detail:{username:normalized}})); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  if(!normalized){const list=document.getElementById('historyList');if(list)list.innerHTML='';historyRestorePromise=Promise.resolve();return historyRestorePromise;} // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  historyRestorePromise=(async()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      await restoreActiveConversation(normalized); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
      if(document.getElementById('historyPanel')?.classList.contains('open'))await renderHistory(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }catch(error){console.warn('[Gia Hân] Không nạp được lịch sử trò chuyện:',error?.message||error);} // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
  })();
  return historyRestorePromise; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
let hanContextEpoch = 0; // Chỉ số phiên ngữ cảnh của tài khoản hiện tại, không phải quyền admin.
async function syncHanContextEpoch(message) { // Chỉ gọi trước khi gửi chat, không thêm polling khi người dùng đang nghỉ.
  if (!authUser?.username) return; // Không lấy metadata của tài khoản chưa đăng nhập.
  const owner = String(authUser.username); // Bỏ response nếu người dùng đổi tài khoản trong lúc chờ.
  const controller = new AbortController(); // Không để endpoint metadata treo nút chat.
  const timer = setTimeout(() => controller.abort(), 4000); // Đây là GET có thể lỗi, không phải retry model hoặc ghi dữ liệu.
  try { // Backend cũ chưa cài router vẫn được dùng bình thường.
    const response = await authFetch(apiUrl('/api/ai/context-epoch'), {signal:controller.signal,cache:'no-store'}); // Server suy ra tài khoản từ token.
    if (!response.ok) return; // Không tự đoán số phiên khi API trả lỗi.
    const data = await response.json(); // Chỉ nhận số nguyên metadata, không đọc nội dung hội thoại.
    if (owner !== String(authUser?.username || '')) return; // Không áp response của tài khoản trước.
    const epoch = data.context_epoch; // Giá trị chính thức do server cung cấp.
    if (!Number.isInteger(epoch) || epoch < 0) return; // Không tin kiểu dữ liệu JSON luôn hợp lệ.
    const key = 'han_context_epoch:' + owner; // Tách dấu phiên theo tài khoản trên cùng thiết bị.
    const stored = Number(localStorage.getItem(key) || 0); // Đọc riêng giá trị thô để nhận ra localStorage sai kiểu.
    const saved = Number.isInteger(stored) && stored >= 0 ? stored : 0; // NaN/âm không được trở thành số phiên chính thức.
    if (epoch < saved) { hanContextEpoch = epoch; localStorage.setItem(key, String(epoch)); return; } // Server mất bộ đếm hoặc quay lui: chỉ đồng bộ mốc, không tự bỏ hội thoại.
    if (epoch !== saved) { // Admin vừa yêu cầu bắt đầu một ngữ cảnh hội thoại mới.
      const check = await authFetch(apiUrl('/api/ai/context-epoch'), {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message}),signal:controller.signal,cache:'no-store'}); // Server kiểm tra an toàn trước khi client bỏ cửa sổ cũ.
      if (owner !== String(authUser?.username || '')) return; // Response POST tài khoản cũ không được đặt số phiên của tài khoản vừa đăng nhập.
      if (!check.ok) { hanContextEpoch = saved; return; } // Không đoán an toàn khi endpoint lỗi.
      const approval = await check.json(); // Chỉ nhận cờ cho phép và số phiên, không có dữ liệu tâm lý chi tiết.
      if (owner !== String(authUser?.username || '')) return; // Đọc JSON cũng có thể kéo dài qua thời điểm đổi tài khoản.
      if (approval.context_epoch !== epoch || approval.allow_new_context !== true) { hanContextEpoch = saved; return; } // Giữ ngữ cảnh khi có nguy cơ/phiên đổi trong lúc chờ.
      const activeKey = activeConversationStorageKey(); // Chỉ bỏ lựa chọn hội thoại đang dùng, không xóa hội thoại.
      if (activeKey) localStorage.removeItem(activeKey); // Lịch sử riêng tư và dữ liệu vườn không bị động đến.
      currentConversationId = null; // ensureCurrentConversation sẽ tạo cuộc trò chuyện mới cho lượt tới.
      localStorage.setItem(key, String(epoch)); // Không lặp việc mở ngữ cảnh mới cho cùng một số phiên.
      showToast('Ngữ cảnh hội thoại mới đã được áp dụng; lịch sử cũ vẫn được giữ.'); // Người dùng biết thay đổi thay vì bị reset âm thầm.
    } // Kết thúc nhánh ngữ cảnh mới.
    hanContextEpoch = epoch; // Payload chat tiếp theo mang đúng số phiên vừa nhận.
  } catch (_) { // Lỗi mạng metadata không tự gửi lại chat hoặc thao tác reset.
    hanContextEpoch = 0; // Server sẽ chặn cửa sổ cũ nếu epoch chưa đồng bộ; không giả vờ đã xác nhận.
  } finally { // Thành công/lỗi đều dọn bộ đếm giờ.
    clearTimeout(timer); // Không giữ timer sau khi metadata đã trả về.
  } // Kết thúc vòng chờ metadata.
} // Kết thúc bộ đồng bộ ngữ cảnh nhỏ.

async function ensureCurrentConversation(title){ // [Giải thích] Đảm bảo server có cuộc trò chuyện hiện tại trước khi lưu tin nhắn.
  if(!authUser?.username&&!(await refreshAuthMe()))throw new Error('Cậu cần đăng nhập trước nha.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(currentConversationId)return currentConversationId; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const data=await conversationsFetch('/api/conversations',{method:'POST',body:JSON.stringify({title:String(title||'Cuộc trò chuyện mới').slice(0,120)})}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  currentConversationId=String(data.conversation?.id||''); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  if(!currentConversationId)throw new Error('Không tạo được cuộc trò chuyện.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const key=activeConversationStorageKey();if(key)localStorage.setItem(key,currentConversationId); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  return currentConversationId; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function saveCurrentChat(){} // [Giải thích] Điểm móc lưu chat hiện tại; phần lưu chính do luồng hội thoại đảm nhiệm.
async function resetChat(){ // [Giải thích] Tạo trạng thái chat mới và xóa liên kết phiên đang mở.
  saveCurrentChat(); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  const key=activeConversationStorageKey();if(key)localStorage.removeItem(key); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  currentConversationId=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  currentMessages=[]; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, lịch sử và quản trị.
  chat.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  updateSafetyUi('none', false); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  await requestGreetingOnce(true); // force=true: cuộc trò chuyện mới luôn cần lời chào mới
  if(authUser?.username)try{await ensureCurrentConversation('Cuộc trò chuyện mới')}catch(e){console.warn('[Gia Hân] Không tạo được hội thoại mới:',e?.message||e)} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
async function deleteHistoryItem(id){try{await conversationsFetch('/api/conversations/'+encodeURIComponent(id),{method:'DELETE'});if(String(currentConversationId)===String(id)){currentConversationId=null;const key=activeConversationStorageKey();if(key)localStorage.removeItem(key);currentMessages=[];chat.innerHTML='';}await renderHistory();showToast('Đã xóa cuộc trò chuyện')}catch(e){showToast('Không xóa được lịch sử: '+e.message)}} // [Giải thích] Xóa một cuộc trò chuyện khỏi server và cập nhật danh sách.
async function renderHistory(){ // [Giải thích] Tải và vẽ danh sách lịch sử hội thoại của tài khoản.
  const list=document.getElementById('historyList');if(!list)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  list.innerHTML='<p class="project-copy">Đang tải lịch sử…</p>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  if(!authUser?.username){list.innerHTML='<p class="project-copy">Đăng nhập để xem lịch sử của tài khoản.</p>';return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const requestedUsername=String(authUser.username).trim().toLowerCase().replace(/\s+/g,' '); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const data=await conversationsFetch('/api/conversations'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    if(!authUser?.username||String(authUser.username).trim().toLowerCase().replace(/\s+/g,' ')!==requestedUsername)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const rows=Array.isArray(data.conversations)?data.conversations:[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    list.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    if(!rows.length){list.innerHTML='<p class="project-copy">Chưa có cuộc trò chuyện nào được lưu.</p>';return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    rows.forEach(item=>{ // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
      const el=document.createElement('div');el.className='history-item'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const content=document.createElement('div');content.className='history-item-content'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const title=document.createElement('strong');title.textContent=item.title||'Cuộc trò chuyện'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const date=document.createElement('span');date.textContent=new Date(item.updated_at||item.created_at||Date.now()).toLocaleString('vi-VN'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const summary=document.createElement('span');summary.className='history-summary';summary.style.display='block';summary.textContent=item.summary||`${Number(item.message_count)||0} tin nhắn`; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      content.append(title,date,summary); // [Giải thích] Thêm phần tử vào giao diện.
      content.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
        try{const full=await conversationsFetch('/api/conversations/'+encodeURIComponent(item.id));currentConversationId=String(full.conversation?.id||item.id);const key=activeConversationStorageKey();if(key)localStorage.setItem(key,currentConversationId);renderStoredConversation(full.conversation);document.getElementById('historyPanel').classList.remove('open');} // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
        catch(e){showToast('Không mở được cuộc trò chuyện: '+e.message);} // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
      });
      const delBtn=document.createElement('button');delBtn.type='button';delBtn.className='history-item-delete';delBtn.setAttribute('aria-label','Xóa cuộc trò chuyện này');delBtn.title='Xóa cuộc trò chuyện này';delBtn.textContent='🗑️';delBtn.addEventListener('click',e=>{e.stopPropagation();if(confirm('Xóa cuộc trò chuyện này?'))void deleteHistoryItem(item.id)}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      el.append(content,delBtn);list.appendChild(el); // [Giải thích] Thêm phần tử vào giao diện.
    });
  }catch(e){list.innerHTML='<p class="project-copy">Không tải được lịch sử. '+escapeHtml(e.message)+'</p>';} // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}
document.getElementById('newChatBtn').addEventListener('click',resetChat);document.getElementById('historyBtn').addEventListener('click',()=>{document.getElementById('historyPanel').classList.add('open');void renderHistory()});document.getElementById('closeHistory').addEventListener('click',()=>document.getElementById('historyPanel').classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
const aboutModal=document.getElementById('aboutModal'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
document.getElementById('aboutBtn')?.addEventListener('click',()=>aboutModal?.classList.add('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeAbout')?.addEventListener('click',()=>aboutModal?.classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
aboutModal?.addEventListener('click',e=>{if(e.target===aboutModal)aboutModal.classList.remove('open')}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
const settingsModal=document.getElementById('settingsModal');document.getElementById('settingsBtn')?.addEventListener('click',()=>{settingsModal?.classList.add('open');syncVoiceOutputToggleUi();});document.getElementById('closeSettings')?.addEventListener('click',()=>settingsModal?.classList.remove('open'));settingsModal?.addEventListener('click',e=>{if(e.target===settingsModal)settingsModal.classList.remove('open');});document.getElementById('openAdminBtn')?.addEventListener('click',()=>{settingsModal?.classList.remove('open');document.getElementById('adminModal')?.classList.add('open')}); // [Giải thích] Mở/đóng Cài đặt AI tối giản & Cổng quản trị an toàn không lỗi null.
const adminModal=document.getElementById('adminModal');document.getElementById('closeAdmin')?.addEventListener('click',()=>adminModal?.classList.remove('open')); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
async function adminFetch(path,opts={}){const key=sessionStorage.getItem('giahan_admin_key')||'';const r=await fetch(apiUrl(path),{...opts,headers:{'Content-Type':'application/json','X-Admin-Key':key,...(opts.headers||{})}});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.detail||('HTTP '+r.status));return data} // [Giải thích] Gửi request quản trị kèm khóa admin trong header.
async function loadTopics(){const d=await adminFetch('/api/admin/knowledge');const box=document.getElementById('topicList');box.innerHTML='';(d.topics||[]).forEach((t,i)=>{const row=document.createElement('div');row.className='history-item';row.textContent=(i+1)+'. '+t;box.appendChild(row)});document.getElementById('adminStatus').textContent='Đã nạp '+(d.blocks||0)+' khối kiến thức.'} // [Giải thích] Tải danh sách chủ đề kiến thức cho trang quản trị.
document.getElementById('adminLoginBtn').addEventListener('click',async()=>{const key=document.getElementById('adminKey').value.trim();if(!key){document.getElementById('adminLoginStatus').textContent='Nhập admin key trước nha.';return}sessionStorage.setItem('giahan_admin_key',key);try{await loadTopics();await loadAdminUsers();document.getElementById('adminLogin').style.display='none';document.getElementById('adminContent').style.display='block';document.getElementById('adminKey').value=''}catch(e){sessionStorage.removeItem('giahan_admin_key');document.getElementById('adminLoginStatus').textContent='Không đăng nhập được: '+e.message}}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
document.getElementById('addKnowledgeBtn').addEventListener('click',async()=>{const topic=document.getElementById('knowledgeTopic').value.trim(),keywords=document.getElementById('knowledgeKeywords').value.trim(),content=document.getElementById('knowledgeContent').value.trim();if(!topic||!content){document.getElementById('adminStatus').textContent='Cần nhập chủ đề và nội dung.';return}try{const d=await adminFetch('/api/admin/knowledge',{method:'POST',body:JSON.stringify({topic,keywords,content})});document.getElementById('adminStatus').textContent=d.message||'Đã thêm.';document.getElementById('knowledgeTopic').value='';document.getElementById('knowledgeKeywords').value='';document.getElementById('knowledgeContent').value='';await loadTopics()}catch(e){document.getElementById('adminStatus').textContent='Lỗi: '+e.message}}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
document.getElementById('reloadKnowledgeBtn').addEventListener('click',async()=>{try{const d=await adminFetch('/api/admin/reload',{method:'POST'});document.getElementById('adminStatus').textContent=d.message;await loadTopics()}catch(e){document.getElementById('adminStatus').textContent='Lỗi: '+e.message}});document.getElementById('adminLogoutBtn').addEventListener('click',()=>{sessionStorage.removeItem('giahan_admin_key');document.getElementById('adminLogin').style.display='block';document.getElementById('adminContent').style.display='none';adminModal.classList.remove('open');showToast('Đã đăng xuất')}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.

async function loadAdminUsers(){ // [Giải thích] Tải danh sách tài khoản và hiển thị trạng thái quản lý.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const d=await adminFetch('/api/admin/users'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const box=document.getElementById('adminUsersTable'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const users=Array.isArray(d.users)?d.users:[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const isUserUrgent=(u)=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const st=u.status||{}, em=u.latest_emotion||{}; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const lvl=String(em.level||'').toLowerCase(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      return Boolean(st.urgent||u.urgent||lvl==='urgent'||lvl==='red'||lvl==='critical'); // [Giải thích] Trả kết quả về nơi gọi hàm.
    };
    const sortedUsers=users.map((u,i)=>({u,i})).sort((a,b)=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const diff=(isUserUrgent(b.u)?1:0)-(isUserUrgent(a.u)?1:0); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      return diff!==0?diff:a.i-b.i; // [Giải thích] Trả kết quả về nơi gọi hàm.
    }).map(x=>x.u); // [Giải thích] Biến đổi từng phần tử trong danh sách thành dữ liệu mới.
    box.innerHTML=sortedUsers.length?sortedUsers.map(u=>{ // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      const st=u.status||{}, em=u.latest_emotion||{}; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const status=st.approved?(st.active?'✅ Đang dùng':'⛔ Khóa'):'🕒 Chờ duyệt'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const left=st.questions_left==null?'∞':st.questions_left; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const exp=st.expires_at?new Date(st.expires_at).toLocaleString('vi-VN'):'Không giới hạn'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const isUrgent=isUserUrgent(u); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const safeUser=escapeHtml(u.username); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      return `<div class="admin-user-row${isUrgent?' is-urgent':''}"${isUrgent?' data-urgent="1"':''}>
        <div><b>${safeUser}</b><small>${isUrgent?'🚨 ':''}${status} · ${exp}</small></div>
        <div><span class="emotion-badge">💭 ${escapeHtml(em.label||'bình thường')} · ${escapeHtml(em.level||'low')}</span><small>${em.at?new Date(em.at).toLocaleString('vi-VN'):''}</small></div>
        <div><small>Chat còn</small><b>${left}</b></div>
        <div class="admin-user-actions">
          <button type="button" class="admin-user-more" data-user-more="${safeUser}" aria-label="Thêm chức năng" title="Thêm chức năng">⋯</button>
          <div class="admin-user-menu" data-user-menu="${safeUser}">
            ${st.approved?'':`<button type="button" data-user-approve="${safeUser}">✅ Duyệt tài khoản</button>`}
            <button type="button" data-user-limit="${safeUser}">⚙️ Giới hạn chat/thời gian</button>
            <button type="button" data-user-disable="${safeUser}" data-user-active="${st.active?'1':'0'}">${st.active?'🔒 Khóa tài khoản':'🔓 Mở khóa tài khoản'}</button>
            <button type="button" data-user-garden="${safeUser}">🌳 Xem Garden &amp; tâm trạng cây</button>
            <button type="button" data-user-message="${safeUser}">💬 Nhắn tin</button>
            <button type="button" data-user-report="${safeUser}">📄 Xuất báo cáo người này</button>
            <button type="button" class="danger" data-user-delete="${safeUser}">🗑️ Xóa tài khoản</button>
          </div>
        </div>
      </div>`; // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
    }).join(''):'<div class="project-copy">Chưa có tài khoản.</div>'; // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.

    box.querySelectorAll('[data-user-more]').forEach(btn=>btn.addEventListener('click',e=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      e.stopPropagation(); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
      const key=btn.getAttribute('data-user-more'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      box.querySelectorAll('.admin-user-menu.open').forEach(m=>{if(m.getAttribute('data-user-menu')!==key)m.classList.remove('open')}); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
      document.querySelector(`.admin-user-menu[data-user-menu="${CSS.escape(key)}"]`)?.classList.toggle('open'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    })); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
    if(!window.__hanAdminMenuCloseBound){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      document.addEventListener('click',()=>document.querySelectorAll('.admin-user-menu.open').forEach(m=>m.classList.remove('open'))); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      window.__hanAdminMenuCloseBound=true; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    }

    box.querySelectorAll('[data-user-approve]').forEach(btn=>btn.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      const username=btn.getAttribute('data-user-approve'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const minutes=prompt('Cấp bao nhiêu phút? 0 = không giới hạn','43200'); if(minutes===null)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const questions=prompt('Cấp bao nhiêu lượt chat? 0 = không giới hạn','200'); if(questions===null)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      try{await adminFetch('/api/admin/users/'+encodeURIComponent(username)+'/approve',{method:'POST',body:JSON.stringify({duration_minutes:Number(minutes),max_questions:Number(questions)})});await loadAdminUsers();showToast('Đã duyệt '+username);}catch(e){document.getElementById('adminStatus').textContent='Lỗi: '+e.message} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    })); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
    box.querySelectorAll('[data-user-limit]').forEach(btn=>btn.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      const username=btn.getAttribute('data-user-limit'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const minutes=prompt('Cập nhật số phút. 0 = không giới hạn','43200'); if(minutes===null)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const questions=prompt('Cập nhật số lượt chat. 0 = không giới hạn','200'); if(questions===null)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      try{await adminFetch('/api/admin/users/'+encodeURIComponent(username)+'/limits',{method:'POST',body:JSON.stringify({duration_minutes:Number(minutes),max_questions:Number(questions)})});await loadAdminUsers();showToast('Đã cập nhật giới hạn '+username);}catch(e){document.getElementById('adminStatus').textContent='Lỗi: '+e.message} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    })); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
    box.querySelectorAll('[data-user-disable]').forEach(btn=>btn.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      const username=btn.getAttribute('data-user-disable'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const active=btn.getAttribute('data-user-active')!=='1'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      try{await adminFetch('/api/admin/users/'+encodeURIComponent(username)+'/limits',{method:'POST',body:JSON.stringify({active})});await loadAdminUsers();showToast(active?'Đã mở khóa '+username:'Đã khóa '+username);}catch(e){document.getElementById('adminStatus').textContent='Lỗi: '+e.message} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    })); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
    box.querySelectorAll('[data-user-garden]').forEach(btn=>btn.addEventListener('click',()=>openAdminGarden(btn.getAttribute('data-user-garden')))); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    box.querySelectorAll('[data-user-message]').forEach(btn=>btn.addEventListener('click',()=>openAdminMessage(btn.getAttribute('data-user-message')))); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    box.querySelectorAll('[data-user-report]').forEach(btn=>btn.addEventListener('click',()=>downloadAdminUserReport(btn.getAttribute('data-user-report')))); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    box.querySelectorAll('[data-user-delete]').forEach(btn=>btn.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      const username=btn.getAttribute('data-user-delete'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      if(!confirm(`Xóa tài khoản “${username}” và dữ liệu cloud cá nhân của tài khoản này?\n\nThao tác này không thể hoàn tác.`))return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      try{await adminFetch('/api/admin/users/'+encodeURIComponent(username),{method:'DELETE'});await loadAdminUsers();showToast('Đã xóa tài khoản '+username);}catch(e){document.getElementById('adminStatus').textContent='Lỗi xóa tài khoản: '+e.message} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    })); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
    renderAdminEmotionChart(d.emotion||{labels:{},levels:{}}); // [Giải thích] Bước xử lý trong phần chat, lịch sử và quản trị.
  }catch(e){document.getElementById('adminUsersTable').textContent='Không tải được người dùng: '+e.message;} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
}

async function adminDownload(path, filenameFallback){ // [Giải thích] Tải file báo cáo quản trị từ server về trình duyệt.
  const key=sessionStorage.getItem('giahan_admin_key')||''; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const r=await fetch(apiUrl(path),{cache:'no-store',headers:{'X-Admin-Key':key}}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.detail||('HTTP '+r.status));} // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const blob=await r.blob(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  let filename=filenameFallback||'gia_han_admin_export.csv'; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const cd=r.headers.get('Content-Disposition')||''; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const match=cd.match(/filename="?([^";]+)"?/i);if(match?.[1])filename=match[1]; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  return filename; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
async function downloadAdminUserReport(username){ // [Giải thích] Xuất báo cáo riêng của một người dùng.
  try{await adminDownload('/api/admin/export/users/'+encodeURIComponent(username)+'.csv',`gia_han_${username}_report.csv`);showToast('Đã xuất báo cáo '+username);}catch(e){ // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    // Endpoint tổng hợp hiện hỗ trợ toàn bộ tài khoản; nếu backend chưa có lọc query thì tải report JSON riêng để không chặn chức năng.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      const d=await adminFetch('/api/admin/users/'+encodeURIComponent(username)+'/report'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
      const blob=new Blob([JSON.stringify(d.report||{},null,2)],{type:'application/json;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`gia_han_${username}_report.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);showToast('Đã xuất báo cáo '+username+' (JSON)'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    }catch(e2){document.getElementById('adminStatus').textContent='Không xuất được báo cáo: '+e2.message;} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  }
}
async function openAdminGarden(username){ // [Giải thích] Mở dữ liệu Vườn của người dùng trong khu vực quản trị.
  const modal=document.getElementById('adminGardenModal'), body=document.getElementById('adminGardenBody');if(!modal||!body)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  body.innerHTML='<p class="project-copy">Đang tải Garden…</p>';modal.classList.add('open'); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const d=await adminFetch('/api/admin/users/'+encodeURIComponent(username)+'/garden'); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    const c=d.current||{}, t=c.tree||{}, years=Array.isArray(d.years)?d.years:[], tasks=c.tasks||{}; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
    body.innerHTML=`<div class="admin-detail-grid">
      <div class="admin-detail-card"><strong>👤 Tài khoản</strong><span>${escapeHtml(username)}</span></div>
      <div class="admin-detail-card"><strong>🌱 Cây hiện tại</strong><span>${escapeHtml(t.name||'Chưa trồng')} ${t.mature?'· ✅ Trưởng thành':''}</span></div>
      <div class="admin-detail-card"><strong>💗 Tâm trạng cây</strong><span>${escapeHtml(t.mood||'Chưa ghi nhận')} ${t.moodAt?'· '+escapeHtml(t.moodAt):''}</span></div>
      <div class="admin-detail-card"><strong>📈 Tăng trưởng</strong><span>${Number(t.growthPercent||0).toFixed(1)}% · ${t.estimatedDaysLeft==null?'—':t.estimatedDaysLeft+' ngày còn lại'}</span></div>
      <div class="admin-detail-card"><strong>💧 Tài nguyên</strong><span>${c.water??0} Giọt · ${c.coins??0} Xu · ${c.nutrition??0} Dinh dưỡng</span></div>
      <div class="admin-detail-card"><strong>🌙 Tĩnh lặng / Sao rơi</strong><span>${tasks.silentMinutes??0}/5 phút · ${c.shootingStarsUnlocked?'Đã mở':'Chưa mở'} · ${c.shootingStarsEnabled?'Đang bật':'Đang tắt'}</span></div>
      <div class="admin-detail-card"><strong>🌿 Bón phân cùng Hân</strong><span>${tasks.fertilizeProgress??0}/5 lượt hôm nay</span></div>
      <div class="admin-detail-card"><strong>🎨 Trang trí / Ký ức</strong><span>${t.decorations??0} phụ kiện · ${t.memories??0} ký ức trên cây</span></div>
    </div>
    <div class="admin-year-table"><table><thead><tr><th>Năm</th><th>Cây</th><th>Trưởng thành</th><th>Trang trí</th><th>Ký ức</th><th>Ảnh</th><th>Ước nguyện</th></tr></thead><tbody>${years.length?years.map(y=>`<tr><td>${y.year??'—'}</td><td>${y.trees??0}</td><td>${y.mature_trees??0}</td><td>${y.decorations??0}</td><td>${y.memories??0}</td><td>${y.photos??0}</td><td>${y.wishes??0}</td></tr>`).join(''):'<tr><td colspan="7">Chưa có map năm nào.</td></tr>'}</tbody></table></div>`; // [Giải thích] Biến đổi từng phần tử trong danh sách thành dữ liệu mới.
  }catch(e){body.innerHTML=`<div class="admin-status">Không đọc được Garden: ${escapeHtml(e.message)}</div>`;} // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}
async function openAdminMessage(username){ // [Giải thích] Mở khung soạn tin nhắn quản trị gửi cho người dùng.
  const modal=document.getElementById('adminMessageModal');if(!modal)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  modal.dataset.username=username;document.getElementById('adminMessageTarget').textContent='Gửi tới: @'+username;document.getElementById('adminMessageText').value='';document.getElementById('adminMessageStatus').textContent='';modal.classList.add('open');document.getElementById('adminMessageText').focus(); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
}
async function sendAdminMessage(){ // [Giải thích] Gửi tin nhắn quản trị tới tài khoản được chọn.
  const modal=document.getElementById('adminMessageModal'), username=modal?.dataset.username||'', text=document.getElementById('adminMessageText')?.value.trim();if(!username||!text)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const btn=document.getElementById('adminMessageSendBtn');btn.disabled=true; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  try{await adminFetch('/api/admin/users/'+encodeURIComponent(username)+'/message',{method:'POST',body:JSON.stringify({text})});document.getElementById('adminMessageStatus').textContent='✅ Đã gửi và lưu tin nhắn theo tài khoản.';document.getElementById('adminMessageText').value='';showToast('Đã gửi tin cho '+username);}catch(e){document.getElementById('adminMessageStatus').textContent='Lỗi: '+e.message;}finally{btn.disabled=false;} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
}
async function exportAllAdminReports(){try{const filename=await adminDownload('/api/admin/export/users.csv','gia_han_user_report.csv');showToast('Đã xuất '+filename);}catch(e){document.getElementById('adminStatus').textContent='Không xuất được báo cáo: '+e.message;}} // [Giải thích] Xuất báo cáo tổng hợp tất cả tài khoản dạng CSV.
async function exportAllAdminReportsJson(){try{const filename=await adminDownload('/api/admin/export/users.json','gia_han_user_report.json');showToast('Đã xuất '+filename);}catch(e){document.getElementById('adminStatus').textContent='Không xuất được báo cáo: '+e.message;}} // [Giải thích] Xuất báo cáo tổng hợp tất cả tài khoản dạng JSON.

async function adminCreateBetaUser(){ // [Giải thích] Tạo tài khoản thử nghiệm từ giao diện quản trị.
  const username=document.getElementById('adminUserName').value.trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const password=document.getElementById('adminUserPassword').value; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const duration_minutes=Number(document.getElementById('adminUserMinutes').value||0); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const max_questions=Number(document.getElementById('adminUserQuestions').value||0); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  if(!username||!password){document.getElementById('adminStatus').textContent='Nhập tên và mật khẩu.';return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    await adminFetch('/api/admin/users',{method:'POST',body:JSON.stringify({username,password,duration_minutes,max_questions,approved:true})}); // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
    document.getElementById('adminUserName').value='';document.getElementById('adminUserPassword').value=''; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    document.getElementById('adminStatus').textContent='Đã cấp tài khoản '+username+'.'; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    await loadAdminUsers(); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
  }catch(e){document.getElementById('adminStatus').textContent='Lỗi: '+e.message;} // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
}
function renderAdminEmotionChart(data){ // [Giải thích] Vẽ biểu đồ tổng hợp cảm xúc trên canvas của trang quản trị.
  const canvas=document.getElementById('adminEmotionChart'); if(!canvas)return; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const ctx=canvas.getContext('2d'); const labels=Object.keys(data.labels||{}); const vals=labels.map(k=>Number(data.labels[k]||0)); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const w=canvas.clientWidth||620; const h=180; const dpr=window.devicePixelRatio||1; canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const max=Math.max(1,...vals), pad=24, gap=12, barW=Math.max(24,(w-pad*2-gap*Math.max(0,labels.length-1))/Math.max(1,labels.length)); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  labels.forEach((label,i)=>{const x=pad+i*(barW+gap), bh=(vals[i]/max)*(h-62), y=h-28-bh;ctx.fillStyle='#8b74ff';ctx.roundRect?ctx.roundRect(x,y,barW,bh,8):ctx.fillRect(x,y,barW,bh);ctx.fill();ctx.fillStyle=getComputedStyle(canvas).color||'#333';ctx.font='10px sans-serif';ctx.textAlign='center';ctx.fillText(String(vals[i]),x+barW/2,y-6);ctx.fillText(label.slice(0,12),x+barW/2,h-10);}); // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
  const legend=document.getElementById('adminEmotionLegend');if(legend)legend.textContent=`Tổng ${data.total_events||0} lượt ghi nhận cảm xúc · chỉ mang tính theo dõi, không phải chẩn đoán.`; // [Giải thích] Khai báo dữ liệu phục vụ chat, lịch sử và quản trị.
}
document.getElementById('adminCreateUserBtn')?.addEventListener('click',adminCreateBetaUser); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('adminRefreshUsersBtn')?.addEventListener('click',loadAdminUsers); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('adminExportUsersCsvBtn')?.addEventListener('click',exportAllAdminReports); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('adminExportUsersJsonBtn')?.addEventListener('click',exportAllAdminReportsJson); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeAdminGarden')?.addEventListener('click',()=>document.getElementById('adminGardenModal')?.classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('adminGardenModal')?.addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.classList.remove('open')}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeAdminMessage')?.addEventListener('click',()=>document.getElementById('adminMessageModal')?.classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('adminMessageSendBtn')?.addEventListener('click',sendAdminMessage); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('adminMessageModal')?.addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.classList.remove('open')}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

document.getElementById('accountMenuAdminMessagesBtn')?.addEventListener('click',()=>{document.getElementById('accountMenu')?.classList.remove('open');void openAdminMessagesInbox();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeAdminMessages')?.addEventListener('click',()=>document.getElementById('adminMessagesModal')?.classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('adminMessagesModal')?.addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.classList.remove('open')}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
function sleep(ms){return new Promise(resolve=>setTimeout(resolve, ms));} // [Giải thích] Tạo khoảng chờ bất đồng bộ mà không chặn giao diện.

// --------------------------------------------------------------------------
// CHAT + TTS ĐỒNG NHỊP
//
// Luồng chính dùng /api/chat/stream (NDJSON) để hiện token thật từ backend.
// /api/chat vẫn giữ làm fallback cho backend cũ. TTS được xếp hàng tuần tự.
// --------------------------------------------------------------------------
window.__ttsManagedDelivery = false; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.

function getMessageTextNode(row){ // [Giải thích] Lấy đúng node văn bản trong bong bóng để cập nhật khi stream.
  const bubble = row?.querySelector?.('.message'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(!bubble) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return Array.from(bubble.childNodes).find(node => node.nodeType === Node.TEXT_NODE) || null; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

async function typeIntoMessage(row, text, audioPromise){ // [Giải thích] Hiện chữ theo nhịp gõ và phối hợp phát giọng nói | Lý do: chữ và tiếng chạy song song để người dùng không phải chờ đọc xong mới nghe.
  const textNode = getMessageTextNode(row); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(!textNode){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    await audioPromise; // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }

  const value = String(text ?? ''); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  // Tốc độ hiển thị vừa đủ tự nhiên; audio được khởi chạy song song ngay
  // khi bubble xuất hiện để giảm cảm giác "đợi đọc xong mới nghe".
  const charsPerTick = value.length > 280 ? 5 : value.length > 160 ? 4 : 3; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const delay = value.length > 280 ? 12 : 16; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let shown = ''; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

  const typingPromise = (async()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    for(let i=0;i<value.length;i+=charsPerTick){ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      shown += value.slice(i, i + charsPerTick); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      textNode.nodeValue = shown; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      chat.scrollTop = chat.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      await sleep(delay); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    }
  })();

  // Chờ cả hiệu ứng chữ và việc TTS tạo audio. speakAsHan() trả về sau khi
  // audio.play() được gọi, nên không chặn phần còn lại của UI lâu hơn cần thiết.
  await Promise.allSettled([typingPromise, audioPromise]); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
}

function waitForAudioPlayback(audio){ // [Giải thích] Chờ audio phát xong hoặc kết thúc để điều phối lượt đọc tiếp theo.
  if(!audio) return Promise.resolve(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(audio.ended||audio.__hanPlayFailed) return Promise.resolve(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return new Promise(resolve=>{ // [Giải thích] Trả kết quả về nơi gọi hàm.
    let settled=false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const done=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(settled) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      settled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      resolve(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    };
    audio.addEventListener('ended', done, {once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    audio.addEventListener('error', done, {once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    audio.addEventListener('abort', done, {once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  });
}

// Gửi câu trả lời của Hân giống nhắn tin thật kiểu Messenger, đồng thời
// khởi chạy TTS theo từng bubble. Không chờ toàn bộ câu trả lời được "đọc"
// rồi mới hiện bubble tiếp theo.
async function deliverBotReply(reply, safetyLevel){ // [Giải thích] Chia câu trả lời thành các bong bóng và phối hợp TTS theo thứ tự | Lý do: hiện từng phần tự nhiên, tránh phát nhiều giọng chồng lên nhau.
  const isSafetySensitive = safetyLevel && safetyLevel !== 'none'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const raw = stripInternalMarkers(String(reply ?? ''),{final:true}); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let parts = (isSafetySensitive ? [raw.replace(/\|\|\|/g, '. ')] : raw.split('|||')) // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    .map(p => p.trim()) // [Giải thích] Biến đổi từng phần tử trong danh sách thành dữ liệu mới.
    .filter(Boolean); // [Giải thích] Lọc danh sách, chỉ giữ phần tử thỏa điều kiện.

  // Gộp mảnh quá ngắn để tránh tạo bubble chỉ 1-2 ký tự.
  if(!isSafetySensitive && parts.length > 1){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    for(let i=0;i<parts.length-1;i++){ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(parts[i].length < 3){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        parts[i+1] = (parts[i] + ' ' + parts[i+1]).trim(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        parts.splice(i,1); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        i--; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      }
    }
  }
  if (!parts.length) parts.push(raw.trim() || 'Hân đang lắng nghe nè.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  const evidence = Array.isArray(window.__lastReplyEvidence) ? window.__lastReplyEvidence : []; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const shouldSpeak = typeof isVoiceOutputOn === 'function' && isVoiceOutputOn(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const previousManaged = window.__ttsManagedDelivery; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  window.__ttsManagedDelivery = true; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.

  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    for (let index=0; index<parts.length; index++) { // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      const part=parts[index]; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      showTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      await sleep(180 + Math.random() * 100); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
      hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.

      // Tạo bubble rỗng trước, rồi vừa reveal chữ vừa gọi TTS.
      const row=addMessage('', 'bot'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      const audioCreation = shouldSpeak ? speakAsHan(part) : Promise.resolve(null); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      const audioPromise = audioCreation.then(waitForAudioPlayback).catch(()=>{}); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      await typeIntoMessage(row, part, audioPromise); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.

      if(index===parts.length-1 && evidence.length && safetyLevel==='none'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        addEvidenceBadge(row, evidence); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      }
    }
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    window.__ttsManagedDelivery = previousManaged; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  }
}


// --------------------------------------------------------------------------
// TRUE CHAT STREAMING — frontend nhận NDJSON từ /api/chat/stream.
// - Bubble bot được tạo ngay khi token đầu tiên tới.
// - Self-RAG/complex lane vẫn được backend kiểm định xong rồi mới phát delta.
// - Nếu backend cũ không có /api/chat/stream, tự fallback về /api/chat.
// - TTS dùng queue nối tiếp để không câu sau cắt câu trước.
// --------------------------------------------------------------------------
function makeStreamingBotBubble(){ // [Giải thích] Tạo bong bóng rỗng để nhận nội dung từng phần từ stream.
  const row = document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  row.className = 'message-row bot'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const b = document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  b.className = 'message bot'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  b.style.minWidth='0'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.maxWidth='min(78%,650px)'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.width='fit-content'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.whiteSpace='pre-wrap'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.overflowWrap='anywhere'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.wordBreak='normal'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  b.style.hyphens='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.

  const textNode = document.createTextNode(''); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const small = document.createElement('small'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const ts = Date.now(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  small.dataset.timestamp=String(ts); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  small.dataset.sender='Gia Hân'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  small.textContent='Gia Hân • '+formatRelativeTime(ts); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.

  b.appendChild(textNode); // [Giải thích] Thêm phần tử vào giao diện.
  b.appendChild(small); // [Giải thích] Thêm phần tử vào giao diện.
  row.appendChild(b); // [Giải thích] Thêm phần tử vào giao diện.
  chat.appendChild(row); // [Giải thích] Thêm phần tử vào giao diện.
  chat.scrollTop=chat.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.

  return { // [Giải thích] Trả kết quả về nơi gọi hàm.
    row, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    textNode, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    setText(value){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      textNode.nodeValue=String(value||''); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      chat.scrollTop=chat.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    }
  };
}

function createStreamingReplyRenderer(){ // [Giải thích] Tạo bộ dựng lại nội dung từ toàn bộ dữ liệu stream | Lý do: lọc marker bị chia giữa các delta mà không làm mất chữ hiển thị.
  let bubbles=[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let raw=''; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

  // Luôn dựng lại văn bản hiển thị từ TOÀN BỘ raw nên marker bị chia giữa 2 delta
  // (vd "[SK" + "IN:laugh]") không bao giờ lộ ra: phần đầu marker dang dở ở cuối bị ẩn.
  // '|' / '||' ở cuối là separator ||| đang bị chia giữa 2 delta -> ẩn tạm, không nháy ra UI.
  const visibleParts=(final)=>stripInternalMarkers(final?raw:raw.replace(/\|{1,2}$/,''),{streaming:!final,final:!!final}) // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    .split('|||').map(p=>p.trim()).filter(Boolean); // [Giải thích] Biến đổi từng phần tử trong danh sách thành dữ liệu mới.

  const render=(final)=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const parts=visibleParts(final); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    parts.forEach((part,i)=>{ // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
      if(!bubbles[i]){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        bubbles[i]=makeStreamingBotBubble(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      }
      bubbles[i].setText(part); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    });
    return parts; // [Giải thích] Trả kết quả về nơi gọi hàm.
  };

  const append=(text)=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    raw+=String(text||''); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    render(false); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  };

  const cancel=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    bubbles.forEach(item=>item?.row?.remove()); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
    bubbles=[]; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    raw=''; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  };

  const finalize=(meta={})=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const parts=render(true); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    for(let i=parts.length;i<bubbles.length;i++) bubbles[i]?.row?.remove(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    bubbles=bubbles.slice(0,parts.length); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.

    parts.forEach(part=>currentMessages.push({text:part,type:'bot',time:Date.now()})); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.

    const evidence=Array.isArray(meta.evidence)?meta.evidence:[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const safetyLevel=meta.safety_level||window.__lastReplySafetyLevel||'none'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(evidence.length && safetyLevel==='none'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const lastRow=bubbles[bubbles.length-1]?.row; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(lastRow) addEvidenceBadge(lastRow,evidence); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
    return parts.join('\n'); // [Giải thích] Trả kết quả về nơi gọi hàm.
  };

  return {append,finalize,cancel}; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function waitForAudioPlaybackSafe(audio, timeoutMs=30000){ // [Giải thích] Xử lý phần giọng nói và âm thanh của ứng dụng.
  if(!audio||audio.ended||audio.__hanPlayFailed) return Promise.resolve(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return new Promise(resolve=>{ // [Giải thích] Trả kết quả về nơi gọi hàm.
    let settled=false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const done=()=>{if(settled)return;settled=true;cleanup();resolve();}; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const timer=setTimeout(done,timeoutMs); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const cleanup=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      clearTimeout(timer); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
      audio.removeEventListener('ended',done); // [Giải thích] Gỡ sự kiện đã đăng ký.
      audio.removeEventListener('error',done); // [Giải thích] Gỡ sự kiện đã đăng ký.
      audio.removeEventListener('abort',done); // [Giải thích] Gỡ sự kiện đã đăng ký.
    };
    audio.addEventListener('ended',done,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    audio.addEventListener('error',done,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    audio.addEventListener('abort',done,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  });
}

function createStreamingTtsQueue(){ // [Giải thích] Tạo hàng đợi TTS để audio phát nối tiếp theo thứ tự câu.
  // Chuỗi tạo audio tách khỏi chuỗi phát: câu sau được chuẩn bị trong lúc
  // câu hiện tại đang phát, nhưng chỉ phát theo đúng thứ tự.
  let synthesisChain=Promise.resolve(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let playbackChain=Promise.resolve(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let stopped=false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const preparedAudios=new Set(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  return { // [Giải thích] Trả kết quả về nơi gọi hàm.
    enqueue(sentence){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      const clean=String(sentence||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(!clean||stopped) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const prepared=synthesisChain.then(async()=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        if(stopped||!isVoiceOutputOn()) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        const audio=await prepareHanAudio(clean); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        if(audio) preparedAudios.add(audio); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        return audio; // [Giải thích] Trả kết quả về nơi gọi hàm.
      }).catch(err=>{console.warn('[TTS][prepare]',err);return null;}); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
      synthesisChain=prepared.then(()=>undefined); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      playbackChain=playbackChain.then(async()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        const audio=await prepared; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        if(!audio) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        preparedAudios.delete(audio); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        if(stopped||!isVoiceOutputOn()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
          discardPreparedHanAudio(audio); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
          return; // [Giải thích] Kết thúc hàm tại đây.
        }
        playPreparedHanAudio(audio); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        await waitForAudioPlaybackSafe(audio); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
      }).catch(err=>console.warn('[TTS][playback]',err)); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    }, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    flush(){return Promise.all([synthesisChain,playbackChain]);}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    stop(){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      stopped=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(currentHanAudio) discardPreparedHanAudio(currentHanAudio); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      for(const audio of preparedAudios) discardPreparedHanAudio(audio); // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
      preparedAudios.clear(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    }
  };
}

function extractTtsSentenceQueue(text,carry){ // [Giải thích] Tách văn bản thành các câu nhỏ phù hợp để đưa vào hàng đợi đọc.
  let buffer=String(carry||'')+String(text||''); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  buffer=stripInternalMarkers(buffer).replace(/\|\|\|/g,'. '); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  // Giữ lại đuôi dang dở (marker chưa đủ, hoặc '|' / '||' của separator bị chia) để không bị đọc thành tiếng.
  let held=''; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const pipeTail=buffer.match(/\|{1,2}$/); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(pipeTail){held=pipeTail[0];buffer=buffer.slice(0,buffer.length-held.length);} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const markerTail=buffer.match(PARTIAL_MARKER_TAIL_RE); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(markerTail&&markerTail[0].trim()){held=markerTail[0]+held;buffer=buffer.slice(0,buffer.length-markerTail[0].length);} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const ready=[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  // Một câu kết thúc bằng . ! ? … HOẶC là một dòng đã xuống dòng (thơ lục bát: câu lục kết thúc bằng dấu phẩy).
  // Regex cũ dùng '.' không khớp ký tự xuống dòng nên các dòng không có . ! ? … bị BỎ QUA.
  const sentenceRe=/([^\n]*?[.!?…])(?=\s|$)|([^\n]+)(?=\n)/g; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let last=0,m; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  while((m=sentenceRe.exec(buffer))){ // [Giải thích] Lặp cho đến khi điều kiện dừng được thỏa mãn.
    const candidate=(m[1]||m[2]||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(candidate && /[\p{L}\p{N}]/u.test(candidate)) ready.push(candidate); // bỏ mảnh chỉ có dấu câu (không có gì để đọc, chỉ tốn 1 request TTS lỗi)
    last=sentenceRe.lastIndex; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  }
  buffer=buffer.slice(last).trimStart(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.

  while(buffer.length>=100){ // [Giải thích] Lặp cho đến khi điều kiện dừng được thỏa mãn.
    let cut=buffer.lastIndexOf(' ',100); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(cut<60) break; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const early=buffer.slice(0,cut).trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(early) ready.push(early); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    buffer=buffer.slice(cut).trimStart(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  }
  return {ready,carry:buffer+held}; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

async function streamDeliverBotReply(ctx={}){ // [Giải thích] Nhận delta từ stream và cập nhật bong bóng theo thời gian thực.
  const renderer=createStreamingReplyRenderer(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const ttsQueue=createStreamingTtsQueue(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let ttsCarry=''; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let firstTextSeen=false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let streamMeta={}; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let streamEmotion='default'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

  const receiveMeta=async meta=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    streamMeta=meta||{}; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    recordReplyPersona21(streamMeta,ctx.persona,ctx.seq||0); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    streamEmotion=String(meta?.emotion||'default').toLowerCase(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    window.__lastReplySafetyLevel=meta?.safety_level||'none'; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    window.__lastReplyCrisisAlert=!!meta?.crisis_alert; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    window.__lastSafetyTier=meta?.safety_tier||'none'; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    window.__lastSafetyScore=Number(meta?.safety_score)||0; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    window.__lastRewriteLocked=!!meta?.rewrite_locked; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    window.__lastCrisisUiRequired=!!meta?.crisis_ui_required; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    window.__lastReplyEvidence=Array.isArray(meta?.evidence)?meta.evidence:[]; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    window.__lastSkinEmotion=streamEmotion; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    applySafetyUi(window.__lastSafetyTier,window.__lastSafetyScore,window.__lastRewriteLocked,window.__lastCrisisUiRequired); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    if(skinIsEnabled()) await applyEmotionSkin(streamEmotion); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  };

  const push=async delta=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(!firstTextSeen){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      firstTextSeen=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      statusEl.textContent=isVoiceOutputOn()?'Hân đang trả lời và đọc…':'Hân đang trả lời…'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    }
    renderer.append(delta); // [Giải thích] Thêm phần tử vào giao diện.
    if(!isVoiceOutputOn()) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const parsed=extractTtsSentenceQueue(delta,ttsCarry); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    ttsCarry=parsed.carry; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    parsed.ready.forEach(sentence=>ttsQueue.enqueue(sentence)); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
  };

  return { // [Giải thích] Trả kết quả về nơi gọi hàm.
    push, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    meta:receiveMeta, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    // Sự kiện 'done' của backend: chỉ ghi nhận persona (safety đã nhận từ meta, không ghi đè).
    done(event){recordReplyPersona21(event,ctx.persona,ctx.seq||0);}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    async finish(){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      const ttsRest=stripInternalMarkers(ttsCarry,{final:true}).replace(/\|{1,3}/g,' ').trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(ttsRest) ttsQueue.enqueue(ttsRest); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      await ttsQueue.flush(); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
      return renderer.finalize(streamMeta); // [Giải thích] Trả kết quả về nơi gọi hàm.
    }, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    cancel(){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      ttsQueue.stop(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      renderer.cancel(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    }
  };
}

async function callBackendStreaming(text,onDelta,onMeta,timeoutMs=90000,opts={}){ // [Giải thích] Gọi endpoint chat streaming, đọc từng dòng NDJSON và xử lý timeout | Lý do: hiện token dần thay vì chờ toàn bộ câu trả lời.
  // persona snapshot của lượt chat (cùng object dùng cho fallback /api/chat)
  const persona=normalizePersonaPayload21(opts&&opts.persona); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const now=new Date(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const controller=new AbortController(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const timeoutId=setTimeout(()=>controller.abort(),timeoutMs); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let hanIdleTimer=null; // MỚI: hẹn giờ 'im lặng', chỉ bật sau khi nhận CHỮ đầu tiên (chờ chữ đầu vẫn dùng hạn tổng ở trên).
  const hanBatImLang=()=>{clearTimeout(timeoutId);clearTimeout(hanIdleTimer);hanIdleTimer=setTimeout(()=>controller.abort(),60000);}; // MỚI: mỗi lần có chữ mới thì tắt hạn tổng và đặt lại hạn 60 giây im lặng.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(CHAT_STREAM_ENDPOINT,{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      method:'POST', // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      headers:{'Content-Type':'application/json'}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      cache:'no-store', // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      signal:controller.signal, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      body:JSON.stringify({ // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        message:text, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        context_epoch:hanContextEpoch, // Cùng số phiên cho stream/JSON; backend vẫn kiểm tra quyền và epoch chính thức.
        top_k:1, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        ...persona, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        client_time:now.toISOString(), // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        local_hour:now.getHours(), // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        local_minute:now.getMinutes(), // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        timezone:Intl.DateTimeFormat().resolvedOptions().timeZone, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        client_id:(typeof memoryEnabled==='function'&&memoryEnabled())?clientId:null, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        conversation_id:currentConversationId||null // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      }) // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    });

    if(!r.ok){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      const err=new Error(d.detail||('HTTP '+r.status)); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.status=r.status; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.code=d.error||null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.isHttpError=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }
    if(!r.body || typeof r.body.getReader!=='function'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const err=new Error('Trình duyệt không hỗ trợ streaming response.'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.streamingUnsupported=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }

    const reader=r.body.getReader(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const decoder=new TextDecoder(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    let buffer=''; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    let receivedMeta=false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    let receivedDelta=false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    let doneReply=''; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

    const consumeLine=async line=>{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      const raw=String(line||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(!raw) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      let event; // [Giải thích] Khai báo biến dùng trong chat, streaming và tiện ích giao diện.
      try{event=JSON.parse(raw);}catch(_){return;} // [Giải thích] Chuyển chuỗi JSON thành dữ liệu JavaScript.

      if(event.type==='meta'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        receivedMeta=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        if(typeof onMeta==='function') await onMeta(event); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        return; // [Giải thích] Kết thúc hàm tại đây.
      }
      if(event.type==='queue'){ // Sự kiện báo vị trí trong hàng chờ của máy chủ.
        const label=document.querySelector('#typingRow .typing-label'); // Tìm dòng chữ "Hân đang nghĩ..." trong bong bóng đang soạn.
        const pos=Number(event.position)||0; // Đổi vị trí sang số; 0 nghĩa là đã tới lượt.
        if(label) label.textContent = pos>1 ? `Hân đang trả lời ${pos-1} bạn trước cậu...` : (pos===1 ? 'Sắp tới lượt cậu rồi, chờ Hân xíu nha...' : 'Hân đang nghĩ...'); // Cập nhật chữ theo vị trí.
        return; // Không xử lý gì thêm với sự kiện này.
      }
      if(event.type==='delta' && typeof event.text==='string'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        receivedDelta=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        hanBatImLang(); // MỚI: có chữ mới => chuyển sang đếm thời gian im lặng.
        if(typeof onDelta==='function') await onDelta(event.text); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        return; // [Giải thích] Kết thúc hàm tại đây.
      }
      if(event.type==='done'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        doneReply=String(event.reply||''); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        // Một số backend chỉ gửi metadata ở done; đồng bộ an toàn tối thiểu.
        if(!receivedMeta){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
          receivedMeta=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
          if(typeof onMeta==='function') await onMeta(event); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        }
        if(opts && typeof opts.onDone==='function') await opts.onDone(event); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      }
      if(event.type==='error'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        const err=new Error(event.error||'Lỗi streaming'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        err.isStreamError=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
        err.isBusy=event.busy===true; // Máy chủ báo hàng chờ đầy hoặc chờ quá lâu (không phải lỗi hệ thống).
        throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
      }
    };

    while(true){ // [Giải thích] Lặp cho đến khi điều kiện dừng được thỏa mãn.
      const {value,done}=await reader.read(); // [Giải thích] Khai báo biến dùng trong chat, streaming và tiện ích giao diện.
      if(done) break; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      buffer += decoder.decode(value,{stream:true}); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      const lines=buffer.split(/\r?\n/); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      buffer=lines.pop()||''; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      for(const line of lines) await consumeLine(line); // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
    }
    buffer += decoder.decode(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    if(buffer.trim()) await consumeLine(buffer); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

    if(!receivedDelta && doneReply){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      receivedDelta=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(typeof onDelta==='function') await onDelta(doneReply); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
    if(!receivedMeta && !receivedDelta){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const err=new Error('Stream không trả về dữ liệu.'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.streamingEmpty=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }
    return {reply:doneReply,receivedMeta,receivedDelta}; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    if(e?.name==='AbortError'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const err=new Error('AI phản hồi quá lâu.'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.isTimeout=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.streamStarted=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }
    throw e; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    clearTimeout(timeoutId); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
    clearTimeout(hanIdleTimer); // MỚI: dọn hẹn giờ im lặng dù thành công hay lỗi, không để abort() chạy sau khi request đã xong.
  }
}

const CLIENT_ID_KEY='giahan_client_id_v1'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái chat, streaming và tiện ích giao diện.
const clientId=localStorage.getItem(CLIENT_ID_KEY)||((crypto.randomUUID?.()||('client-'+Date.now()+'-'+Math.random())).replace(/[^a-zA-Z0-9_-]/g,'')); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
localStorage.setItem(CLIENT_ID_KEY,clientId); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
Object.defineProperty(window,'__giaHanClientId',{get:()=>clientId,configurable:true}); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
Object.defineProperty(window,'__giaHanConversationId',{get:()=>currentConversationId||null,configurable:true}); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.


let breathingTimer=null, breathingRunning=false, breathingSeconds=4, breathingPhase='in'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
function setRelationshipSafetyLock(locked){ // [Giải thích] Xử lý phần trạng thái an toàn và SOS của ứng dụng.
  const controls=[]; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(typeof relMenuAnalyzeBtn!=='undefined' && relMenuAnalyzeBtn) controls.push(relMenuAnalyzeBtn); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(typeof relMenuSimulateBtn!=='undefined' && relMenuSimulateBtn) controls.push(relMenuSimulateBtn); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  controls.forEach(btn=>{btn.disabled=!!locked;btn.title=locked?'Tạm khóa khi chế độ an toàn đang hoạt động':'';btn.style.opacity=locked?'.45':'';btn.style.pointerEvents=locked?'none':'';}); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
}
function stopBreathingWidget(){ // [Giải thích] Xử lý tác vụ sto\1 \2reathin\1 \2idget.
  breathingRunning=false;if(breathingTimer){clearInterval(breathingTimer);breathingTimer=null;} // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
  document.getElementById('breathingCircle')?.classList.remove('animate'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  const b=document.getElementById('toggleBreathingBtn');if(b)b.textContent='▶ Bắt đầu nhịp'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
}
function startBreathingWidget(){ // [Giải thích] Xử lý tác vụ star\1 \2reathin\1 \2idget.
  stopBreathingWidget();breathingRunning=true;breathingSeconds=4;breathingPhase='in'; // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  document.getElementById('breathingCircle')?.classList.add('animate'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  const b=document.getElementById('toggleBreathingBtn');if(b)b.textContent='⏸ Dừng nhịp'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const tick=()=>{const c=document.getElementById('breathingCount'),l=document.getElementById('breathingLabel');if(c)c.textContent=String(breathingSeconds);if(l)l.textContent=breathingPhase==='in'?'Hít vào':'Thở ra';};tick(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  breathingTimer=setInterval(()=>{breathingSeconds--;if(breathingSeconds<=0){breathingPhase=breathingPhase==='in'?'out':'in';breathingSeconds=4;}tick();},1000); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
}
function applySafetyUi(tier,score,locked,crisisUi){ // [Giải thích] Xử lý phần trạng thái an toàn và SOS của ứng dụng.
  const t=['none','yellow','orange','red'].includes(String(tier))?String(tier):'none'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  document.body.classList.remove('safety-orange','safety-red');if(t==='orange')document.body.classList.add('safety-orange');if(t==='red')document.body.classList.add('safety-red'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  setRelationshipSafetyLock(!!locked && (t==='orange'||t==='red')); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  const banner=document.getElementById('safetyBanner'),overlay=document.getElementById('safetyOverlay'),tierEl=document.getElementById('safetyOverlayTier'),textEl=document.getElementById('safetyOverlayText'),note=document.getElementById('safetyRedNote'),breath=document.getElementById('breathingWidget'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const labels={none:'Mức an toàn: bình thường',yellow:'🟡 Mức 1 — Cần được nghỉ/nghe',orange:'🟠 Mức 2 — Cần hỗ trợ',red:'🔴 Mức 3 — Khẩn cấp'}; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(tierEl)tierEl.textContent=(labels[t]||labels.none)+' · '+Number(score||0)+'/100'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(textEl)textEl.textContent=t==='red'?'Hân ưu tiên giúp cậu kết nối với người thật ở gần và hỗ trợ trực tiếp khi cần.':t==='orange'?'Hân tạm gác phần đùa/thả thính để giữ cuộc trò chuyện bình tĩnh và an toàn.':'Nếu cậu cần nghỉ một chút, mình có thể giữ nhịp trò chuyện nhẹ hơn.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(banner){banner.classList.toggle('show',t==='orange'||t==='red');const s=banner.querySelector('.safety-copy strong'),sm=banner.querySelector('.safety-copy small');if(s)s.textContent=t==='red'?'🚨 Hân đang ưu tiên an toàn cho cậu.':'🫶 Hân đang chuyển sang chế độ an toàn.';if(sm)sm.textContent=t==='red'?'Kết nối với một người thật ở gần và dùng hỗ trợ trực tiếp khi cần.':'Hân tạm gác phần đùa/thả thính để nói chuyện nghiêm túc hơn.';} // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(overlay)overlay.classList.toggle('show',t==='red'&&!!crisisUi);if(note)note.style.display=t==='red'?'block':'none'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(breath){breath.classList.toggle('show',t==='red');if(t!=='red')stopBreathingWidget();else if(!breathingRunning)startBreathingWidget();} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
// Đồng bộ metadata safety từ response (chat/vision) — giữ nguyên giá trị backend trả về.
function syncReplySafetyState(d,opts){ // [Giải thích] Xử lý phần trạng thái an toàn và SOS của ứng dụng.
  const tier=d.safety_tier||'none'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  window.__lastReplySafetyLevel = d.safety_level || 'none'; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  if(opts&&opts.escalateOnly&&tier==='none'&&!d.crisis_alert&&!d.crisis_ui_required) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  window.__lastReplyCrisisAlert = !!d.crisis_alert; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  window.__lastSafetyTier = tier; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  window.__lastSafetyScore = Number(d.safety_score) || 0; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  window.__lastRewriteLocked = !!d.rewrite_locked; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  window.__lastCrisisUiRequired = !!d.crisis_ui_required; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  applySafetyUi(window.__lastSafetyTier,window.__lastSafetyScore,window.__lastRewriteLocked,window.__lastCrisisUiRequired); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
}
// Idempotency: mỗi lượt gửi tin có đúng 1 key; retry cùng tin nhắn dùng lại key đó
// để backend replay kết quả thay vì gọi AI lần 2 / trừ thêm lượt hỏi.
function newIdempotencyKey(){ // [Giải thích] Xử lý tác vụ ne\1 \2dempotenc\1 \2ey.
  try{ if(typeof crypto!=='undefined' && typeof crypto.randomUUID==='function') return crypto.randomUUID(); }catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  const b=new Uint8Array(16); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  try{ crypto.getRandomValues(b); }catch(_){ for(let i=0;i<16;i++) b[i]=Math.floor(Math.random()*256); } // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  return 'k-'+Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
async function callBackendOnce(text, timeoutMs, opts={}){ // [Giải thích] Gửi một request chat có timeout và khóa chống gửi lặp.
  const persona = normalizePersonaPayload21(opts && opts.persona); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const now = new Date(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const clientTime = now.toISOString(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const localHour = now.getHours(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const localMinute = now.getMinutes(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

  const controller = new AbortController(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r = await authFetch(CHAT_ENDPOINT,{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      method:'POST', // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      headers:{'Content-Type':'application/json',...(opts && opts.idempotencyKey ? {'X-Idempotency-Key':opts.idempotencyKey} : {})}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      credentials:'omit', // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      cache:'no-store', // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      signal:controller.signal, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      body:JSON.stringify({ // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        message:text, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        context_epoch:hanContextEpoch, // Cùng số phiên cho stream/JSON; backend vẫn kiểm tra quyền và epoch chính thức.
        top_k:1, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        ...persona, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        client_time:clientTime, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        local_hour:localHour, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        local_minute:localMinute, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        timezone:timezone, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        client_id:(typeof memoryEnabled==='function' && memoryEnabled()) ? clientId : null, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        conversation_id:currentConversationId||null // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      }) // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    });

    // 429 (rate limit) trả JSON có 'error':'RATE_LIMITED' + Retry-After —
    // hiển thị đúng lý do thay vì chung chung "chưa kết nối được".
    const d = await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

    if(!r.ok){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const err = new Error(d.detail || ('HTTP '+r.status)); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.isHttpError = true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.status = r.status; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.code = d.error || null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }

    if(typeof d.reply !== 'string' || !d.reply.trim()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const err = new Error('Backend không trả về reply hợp lệ.'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.isHttpError = true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }

    // Đồng bộ Skin cho luồng chat thường: ưu tiên emotion backend,
    // sau đó marker [SKIN:...], rồi tự nhận diện câu trả lời / câu người dùng.
    syncReplySafetyState(d); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    window.__lastReplyEvidence = Array.isArray(d.evidence) ? d.evidence : []; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    recordReplyPersona21({persona_id:d.persona_id,persona_type:d.persona_type,persona:d.meta&&d.meta.persona},persona,opts.seq||0); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.

    window.__lastSkinEmotion = // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
      d.emotion || // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      extractSkinMarker(d.reply) || // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      detectSkinFromText(d.reply) || // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      detectSkinFromText(text) || // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      'default'; // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.

    if(skinIsEnabled()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      await applyEmotionSkin(window.__lastSkinEmotion); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    }

    publishHanGardenChatEvent(d?.meta?.garden,opts.gardenUsername); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    return cleanSkinMarker(d.reply); // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    if(e && e.name === 'AbortError'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const err = new Error('AI phản hồi quá lâu.'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      err.isTimeout = true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      throw err; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }
    throw e; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    clearTimeout(timeoutId); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
  }
}

// callBackend: thử 1 lần, nếu lỗi MẠNG (mất kết nối, DNS, CORS chặn — KHÔNG
// phải lỗi HTTP từ backend như 429/500) thì chờ ngắn rồi thử lại đúng 1
// lần. Không retry lỗi HTTP/timeout vì backend AI có thể đã xử lý xong ở
// lần đầu (retry sẽ tạo câu trả lời trùng lặp/tốn quota).
async function callBackend(text, opts={}){ // [Giải thích] Chọn luồng gọi backend chính và xử lý phương án dự phòng.
  opts={...opts, idempotencyKey: opts.idempotencyKey || newIdempotencyKey()}; // một key cho cả lần thử đầu và lần retry
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    return await callBackendOnce(text, 75000, opts); // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    const isNetworkError = e instanceof TypeError || e?.message === 'Failed to fetch'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(!isNetworkError || !navigator.onLine){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      throw e; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
    }
    console.warn('[Gia Hân] Lỗi mạng tạm thời, thử lại sau 1.2s:', e.message); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    await sleep(1200); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    return await callBackendOnce(text, 75000, opts); // retry dùng đúng snapshot persona của lượt gửi
  }
}

// Lời chào dự phòng khi /api/greeting không dùng được: trung tính, không slang/emoji,
// không ép cặp xưng hô cố định (không thay thế giọng persona do backend sinh).
const FALLBACK_GREETINGS = { // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  morning: ['Chào buổi sáng, Hân đây.', 'Buổi sáng tốt lành. Hân đang ở đây nếu có điều muốn chia sẻ.'], // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  noon: ['Buổi trưa rồi. Hân đang ở đây nếu có điều muốn chia sẻ.', 'Hân đây. Có chuyện gì muốn nói không?'], // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  afternoon: ['Chào buổi chiều, Hân đây.', 'Buổi chiều rồi. Hân đang lắng nghe.'], // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  evening: ['Chào buổi tối, Hân đây.', 'Buổi tối rồi. Hân đang ở đây nếu có điều muốn chia sẻ.'], // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  night: ['Khuya rồi. Hân vẫn ở đây nếu có điều muốn nói.', 'Đã muộn rồi. Có điều gì còn đọng lại thì cứ nói với Hân.'] // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
};

function getTimePeriod(hour){ // [Giải thích] Xử lý tác vụ ge\1 \2im\1 \2eriod.
  if(hour >= 5 && hour < 11) return 'morning'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(hour >= 11 && hour < 14) return 'noon'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(hour >= 14 && hour < 18) return 'afternoon'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(hour >= 18 && hour < 23) return 'evening'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return 'night'; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function getRandomItem(items){ // [Giải thích] Xử lý tác vụ ge\1 \2ando\1 \2tem.
  return items[Math.floor(Math.random() * items.length)]; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

async function loadGreeting(){ // [Giải thích] Xử lý tác vụ loa\1 \2reeting.
  const greetingPersona=getPersonaPayload21(); // snapshot persona tại thời điểm xin lời chào
  showTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  const hour = new Date().getHours(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const minute = new Date().getMinutes(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const period = getTimePeriod(hour); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let greeting = null; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const controller = new AbortController(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const timeoutId = setTimeout(() => controller.abort(), 8000); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const r = await fetch(GREETING_ENDPOINT, { // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      method: 'POST', // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      headers: {'Content-Type': 'application/json'}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      signal: controller.signal, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      body: JSON.stringify({ // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        ...greetingPersona, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        client_time: new Date().toISOString(), // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
        local_hour: hour, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        local_minute: minute, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        timezone: timezone // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      }) // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    });
    clearTimeout(timeoutId); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
    const d = await r.json().catch(() => ({})); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(r.ok && typeof d.greeting === 'string' && d.greeting.trim()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      greeting = d.greeting.trim(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    }
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.warn('[Gia Hân] /api/greeting lỗi, dùng lời chào dự phòng:', e.message); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
  }
  if(!greeting){ await new Promise(resolve => setTimeout(resolve, 250)); } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  addMessage(stripInternalMarkers(greeting || getRandomItem(FALLBACK_GREETINGS[period]),{final:true}).trim(), 'bot'); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
}

// requestGreetingOnce: bọc loadGreeting() bằng in-flight promise để tránh gọi
// /api/greeting trùng lặp khi nhiều nơi cùng muốn hiển thị lời chào gần như
// cùng lúc (vd: vừa đăng nhập xong, vừa có sự kiện window 'load' cũng đang
// chờ xác thực). Gọi lần 2 trong lúc lần 1 chưa xong sẽ dùng lại promise cũ
// thay vì bắn thêm request; gọi sau khi đã xong (không truyền force) sẽ bị
// bỏ qua để không hiện 2 lời chào cho cùng 1 phiên vào app.
let __greetingInFlight = null; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
let __greetingLoadedThisSession = false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
function requestGreetingOnce(force){ // [Giải thích] Xử lý tác vụ reques\1 \2reetin\1 \2nce.
  if(__greetingInFlight) return __greetingInFlight; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(__greetingLoadedThisSession && !force) return Promise.resolve(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  __greetingInFlight = loadGreeting() // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    .catch(e=>console.warn('[Gia Hân] loadGreeting lỗi:', e?.message||e)) // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    .finally(()=>{ __greetingInFlight=null; __greetingLoadedThisSession=true; }); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  return __greetingInFlight; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

let currentRatingStars=0; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

function openRatingModal(){ // [Giải thích] Xử lý tác vụ ope\1 \2atin\1 \2odal.
  const modal=document.getElementById('ratingModal'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  modal?.classList.add('open'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  modal?.setAttribute('aria-hidden','false'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  loadMyRating(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
}
function closeRatingModal(){ // [Giải thích] Xử lý tác vụ clos\1 \2atin\1 \2odal.
  const modal=document.getElementById('ratingModal'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  modal?.classList.remove('open'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  modal?.setAttribute('aria-hidden','true'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
}
function paintRatingStars(){ // [Giải thích] Xử lý tác vụ pain\1 \2atin\1 \2tars.
  document.querySelectorAll('.rating-star').forEach(btn=>{ // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    const star=Number(btn.getAttribute('data-star')||0); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    btn.classList.toggle('selected', star<=currentRatingStars); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  });
  const label=document.getElementById('ratingSelectedLabel'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(label) label.textContent=currentRatingStars?`${currentRatingStars}/5 sao`:'Chưa chọn số sao'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
async function loadMyRating(){ // [Giải thích] Xử lý tác vụ loa\1 \2\1 \2ating.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/feedback/me'),{cache:'no-store'}); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(!r.ok) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const rating=d.rating||null; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    currentRatingStars=rating?Number(rating.stars)||0:0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    document.getElementById('ratingComment').value=rating?.comment||''; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    document.getElementById('ratingStatus').textContent=rating // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
      ? 'Đây là đánh giá hiện tại của tài khoản. Gửi lại sẽ cập nhật.' // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      : 'Cậu chưa đánh giá Hân từ tài khoản này.'; // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    paintRatingStars(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  }catch(_){} // [Giải thích] Kết thúc khối xử lý hiện tại.
}
document.querySelectorAll('.rating-star').forEach(btn=>{ // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  btn.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    currentRatingStars=Number(btn.getAttribute('data-star')||0); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    paintRatingStars(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  });
});
document.getElementById('openRatingBtn')?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if (typeof closeSettings === 'function') closeSettings(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  openRatingModal(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
});
document.getElementById('closeRating')?.addEventListener('click',closeRatingModal); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('ratingModal')?.addEventListener('click',e=>{if(e.target===document.getElementById('ratingModal'))closeRatingModal();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('submitRatingBtn')?.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const status=document.getElementById('ratingStatus'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(!currentRatingStars){status.textContent='Cậu chọn số sao trước nha.';return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    status.textContent='⏳ Đang lưu đánh giá...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    const r=await authFetch(apiUrl('/api/feedback/rating'),{ // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      method:'POST', // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      headers:{'Content-Type':'application/json'}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      body:JSON.stringify({stars:currentRatingStars,comment:document.getElementById('ratingComment').value.trim()}) // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    });
    const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(!r.ok) throw new Error(d.detail||('HTTP '+r.status)); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    status.textContent='✅ '+(d.message||'Đã lưu đánh giá.'); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    status.textContent='❌ Không thể lưu đánh giá: '+e.message; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  }
});

async function sendMessage(){ // [Giải thích] Điều phối một lượt chat: lấy input, gửi backend, nhận phản hồi và cập nhật UI.
  if(busy) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  const text=input.value.trim(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(!text) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!requireHanAccount('Cậu đăng nhập để chat với Hân nhé.')) return; // Chữ đã gõ vẫn giữ trong ô.

  busy=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  // Chụp persona ĐÚNG 1 LẦN cho cả lượt: stream -> fallback /api/chat -> retry mạng dùng chung snapshot này.
  // Đổi persona sau thời điểm gửi chỉ ảnh hưởng tin nhắn kế tiếp, không làm lệch lượt đang chạy.
  const personaSnapshot=getPersonaPayload21(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const chatSeq=(window.__hanChatSeq=(window.__hanChatSeq||0)+1); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const chatIdempotencyKey=newIdempotencyKey(); // Một key cho mỗi lượt gửi tin; giữ nguyên nếu retry cùng tin nhắn.
  const connectionPill=document.getElementById('connectionPill'), connectionPillText=document.getElementById('connectionPillText'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  connectionPill?.classList.remove('offline'); connectionPill?.classList.add('busy'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(connectionPillText) connectionPillText.textContent='Hân đang nghĩ'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  sendBtn.disabled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  input.disabled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  voiceBtn&&(voiceBtn.disabled=true); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  addMessage(text,'user'); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  input.value=''; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  input.style.height='auto'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  statusEl.textContent='Hân đang đọc tin nhắn...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  showTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.

  let streamRenderer=null; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let streamStarted=false; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  let partialKept=false, partialPromise=null; // MỚI: true khi stream đứt giữa chừng và phần chữ đã nhận được GIỮ LẠI trên giao diện/bộ nhớ trình duyệt (server có lưu hay không: xem ghi chú bàn giao).
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const contextOwner = String(authUser?.username || ""); // Giữ đúng chủ tài khoản của tin sắp gửi.
    await syncHanContextEpoch(text); // Chỉ bỏ ngữ cảnh sau kiểm tra an toàn server, không dựa vào client tự phân loại.
    if (contextOwner !== String(authUser?.username || "")) throw new Error("Tài khoản đã thay đổi; vui lòng gửi lại ở tài khoản hiện tại."); // Không gửi câu đang soạn dưới tài khoản khác.
    await ensureCurrentConversation(text); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    const gardenUsernameAtSend=String(authUser?.username||''); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    streamRenderer=await streamDeliverBotReply({persona:personaSnapshot,seq:chatSeq}); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const hanCancelGoc=streamRenderer.cancel; // MỚI: giữ hàm hủy gốc.
    const hanFinishGoc=streamRenderer.finish; // MỚI: giữ hàm chốt gốc (finish gốc KHÔNG tự chống ghi trùng: gọi hai lần sẽ ghi lịch sử hai lần).
    let hanFinishPromise=null; // MỚI: nhớ lần chốt đầu tiên.
    streamRenderer.finish=()=>{ // MỚI: bản chốt chỉ chạy một lần.
      if(!hanFinishPromise) hanFinishPromise=hanFinishGoc.call(streamRenderer); // Lần đầu: chạy hàm gốc (vẽ lần cuối + ghi vào currentMessages + chờ giọng đọc).
      return hanFinishPromise; // Các lần sau: trả lại kết quả cũ, không ghi thêm gì.
    }; // Hết hàm chốt mới.
    streamRenderer.cancel=()=>{ // MỚI: thay hàm hủy để không làm mất phần câu trả lời đã nhận.
      if(partialKept) return; // Đã giữ phần dở rồi thì không làm gì thêm (tránh xóa nhầm).
      if(streamStarted && !hanFinishPromise){ // Đã nhận chữ và chưa chốt lần nào.
        partialKept=true; // Nhớ là đã giữ phần dở.
        partialPromise=streamRenderer.finish().catch(()=>{}); // Giữ bong bóng và ghi vào lịch sử GIAO DIỆN (currentMessages). Đây KHÔNG phải lưu trên server.
      }else{ hanCancelGoc(); } // Chưa có chữ, hoặc đã chốt xong từ trước: dùng hàm hủy gốc như cũ.
    }; // Hết hàm hủy mới.
    let streamed=true; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      await callBackendStreaming( // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
        text, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        async delta=>{streamStarted=true;await streamRenderer.push(delta);}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        async meta=>{await streamRenderer.meta(meta);}, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        90000, // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
        {persona:personaSnapshot,onDone:ev=>{streamRenderer.done(ev);publishHanGardenChatEvent(ev?.garden,gardenUsernameAtSend);}} // [Giải thích] Kết thúc khối xử lý hiện tại.
      );
    }catch(streamErr){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      if(streamErr?.status===404 || streamErr?.streamingUnsupported || streamErr?.streamingEmpty){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        streamed=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        if(streamStarted || streamErr?.streamStarted) streamRenderer.cancel(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        throw streamErr; // [Giải thích] Chủ động báo lỗi khi dữ liệu hoặc trạng thái không hợp lệ.
      }
    }

    if(streamed){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const reply=await streamRenderer.finish(); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      if(!reply) throw new Error('Backend stream không trả về reply hợp lệ.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      // Backend cũ: dọn bubble stream rồi dùng JSON /api/chat.
      streamRenderer.cancel(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      const reply=await callBackend(text,{persona:personaSnapshot,seq:chatSeq,gardenUsername:gardenUsernameAtSend,idempotencyKey:chatIdempotencyKey}); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
      await deliverBotReply(reply,window.__lastReplySafetyLevel||'none'); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    }

    hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    // updateSafetyUi(level, alert) là hàm cũ: truyền đúng (level, alert) thay vì (tier, score);
    // sau đó applySafetyUi quyết định theo tier/score/lock/crisis_ui backend trả về.
    updateSafetyUi(window.__lastReplySafetyLevel||'none',!!window.__lastReplyCrisisAlert); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    applySafetyUi(window.__lastSafetyTier||'none',Number(window.__lastSafetyScore)||0,!!window.__lastRewriteLocked,!!window.__lastCrisisUiRequired); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    setRandomStatus(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    markBackendOnline(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    if(partialKept){ // MỚI: stream đứt nhưng đã giữ phần trả lời nhận được.
      try{await partialPromise;}catch(_){} // Chờ chốt xong để thứ tự lịch sử đúng.
      hideTyping(); // Tắt hiệu ứng 'đang gõ'.
      await deliverBotReply('Kết nối bị ngắt giữa chừng nên câu trả lời phía trên chưa trọn vẹn và có thể chưa được lưu vào lịch sử trò chuyện.|||Hãy gửi lại tin nhắn nếu cần câu trả lời đầy đủ.','none'); // Báo nhẹ, không xóa phần đã có.
      showToast('Kết nối bị ngắt giữa chừng'); // Hiện thông báo nhỏ.
      setRandomStatus(); // Đặt lại dòng trạng thái.
      return; // finally bên dưới vẫn chạy để mở lại ô nhập.
    }
    if(streamRenderer && (streamStarted || e?.streamStarted)){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      try{streamRenderer.cancel();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    }
    console.error('[Gia Hân] Backend error:',e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.

    let userMessage='Hân chưa kết nối được với AI lúc này.|||Hãy kiểm tra lại mạng hoặc gửi lại sau ít phút.'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    let toastMessage='Không kết nối được với AI'; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.

    if(e && e.status===402){ // [Giải thích] Hết lượt chat miễn phí: popup nâng cấp đã tự mở, ở đây chỉ đặt câu thông báo trong khung chat.
      userMessage='Hôm nay cậu đã dùng hết lượt chat miễn phí rồi.|||Nâng cấp Pro 10k để chat tiếp nha.'; // [Giải thích] Thông báo thân thiện thay cho lỗi chung chung.
      toastMessage='Đã hết lượt chat miễn phí hôm nay'; // [Giải thích] Toast ngắn.
    }else if(e && e.status===429){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      userMessage='Hân đang nhận quá nhiều tin nhắn cùng lúc.|||Hãy chờ một chút rồi gửi lại.'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      toastMessage='Đang bị giới hạn tốc độ (429)'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    }else if(e && e.isTimeout){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      userMessage='Hân xử lý hơi lâu và chưa xong.|||Hãy thử gửi lại với câu ngắn hơn.'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      toastMessage='Phản hồi quá thời gian chờ'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    }else if(!navigator.onLine){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      userMessage='Thiết bị đang mất kết nối mạng.|||Hân sẽ ở đây khi mạng trở lại.'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      toastMessage='Mất kết nối mạng'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      markBackendOffline(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    }else if(e && e.isBusy){ // Hàng chờ của máy chủ đã đầy hoặc chờ quá lâu.
      userMessage='Hân đang trả lời nhiều bạn cùng lúc nên chưa tới lượt cậu.|||Cậu gửi lại sau vài giây nhé.'; // Thông báo thân thiện, giữ nguyên tin nhắn của người dùng.
      toastMessage='Hân đang bận, thử lại sau ít giây'; // Thông báo ngắn dạng toast.
    }else if(e && (e.isStreamError || e.isHttpError)){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      // Máy chủ vẫn trả lời được nhưng lượt này lỗi (hết thời gian xử lý, model bận...): KHÔNG báo "Mất kết nối".
      userMessage='Hân gặp trục trặc khi xử lý câu này.|||Hãy gửi lại sau vài giây, hoặc hỏi ngắn hơn nhé.'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
      toastMessage='Máy chủ xử lý chưa xong'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      markBackendOffline(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    }

    await deliverBotReply(userMessage,'none'); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    showToast(toastMessage); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    setRandomStatus(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    hideTyping(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    busy=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    const pill=document.getElementById('connectionPill'), pillText=document.getElementById('connectionPillText'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    if(navigator.onLine && backendReachable){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      pill?.classList.remove('offline','busy'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
      if(pillText) pillText.textContent='Hân sẵn sàng'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }else if(!navigator.onLine){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      pill?.classList.remove('busy'); pill?.classList.add('offline'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
      if(pillText) pillText.textContent='Mất kết nối'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
    sendBtn.disabled=!navigator.onLine; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    input.disabled=!navigator.onLine; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
    voiceBtn&&(voiceBtn.disabled=!navigator.onLine); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
    input.focus(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  }
}

function showTyping(){hideTyping();const row=document.createElement('div');row.className='message-row';row.id='typingRow';const b=document.createElement('div');b.className='message bot typing';b.setAttribute('aria-label','Hân đang soạn phản hồi');b.innerHTML='<span class="typing-label">Hân đang nghĩ...</span>';row.appendChild(b);chat.appendChild(row);chat.scrollTop=chat.scrollHeight}function hideTyping(){document.getElementById('typingRow')?.remove()} // [Giải thích] Xử lý tác vụ sho\1 \2yping.

// ---- Trạng thái kết nối mượt mà (online/offline) ----
// Không chặn UI đột ngột; chỉ đổi 1 dòng trạng thái nhỏ + khoá nút gửi khi
// chắc chắn không có mạng, tránh spam request vô ích ra ngoài.
let backendReachable=true; // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
function markBackendOffline(){ // [Giải thích] Xử lý tác vụ mar\1 \2acken\1 \2ffline.
  backendReachable=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  if(statusEl) statusEl.textContent='Mất kết nối — Hân sẽ tự nối lại khi mạng ổn định.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const pill=document.getElementById('connectionPill'), pillText=document.getElementById('connectionPillText'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  pill?.classList.remove('busy'); pill?.classList.add('offline'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(pillText) pillText.textContent='Mất kết nối'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
function markBackendOnline(){ // [Giải thích] Xử lý tác vụ mar\1 \2acken\1 \2nline.
  if(!backendReachable){ showToast('Đã kết nối lại với Hân'); } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  backendReachable=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  const pill=document.getElementById('connectionPill'), pillText=document.getElementById('connectionPillText'); // [Giải thích] Khai báo dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  pill?.classList.remove('offline'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(!busy) pill?.classList.remove('busy'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(pillText) pillText.textContent='Hân sẵn sàng'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
window.addEventListener('offline',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  markBackendOffline(); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  sendBtn.disabled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  input.disabled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  voiceBtn&&(voiceBtn.disabled=true); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  if(voiceListening)recognition?.stop(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  showToast('Thiết bị mất mạng'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
});
window.addEventListener('online',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  sendBtn.disabled=busy; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  input.disabled=busy; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ chat, streaming và tiện ích giao diện.
  voiceBtn&&(voiceBtn.disabled=busy); // [Giải thích] Bước xử lý trong phần chat, streaming và tiện ích giao diện.
  showToast('Đã có mạng trở lại'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
  fetch(apiUrl('/health'),{cache:'no-store'}).then(r=>{ if(r.ok) markBackendOnline(); }).catch(()=>{}); // [Giải thích] Gửi request tới backend và chờ phản hồi.
});
if(!navigator.onLine){ markBackendOffline(); sendBtn.disabled=true; input.disabled=true; } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
composer.addEventListener('submit',e=>{e.preventDefault();sendMessage()});input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,120)+'px'});input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();composer.requestSubmit()}}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

/* ============================================================
   REAL-TIME TRIGGER SCRIPTS + NOTIFICATION SETTINGS
   Chạy ở frontend để giữ trải nghiệm tự nhiên, dữ liệu cài đặt ở localStorage.
   Backend/RAG vẫn xử lý hội thoại và trạng thái phía server.
   ============================================================ */
const NOTIFY_KEY = 'giahan_notification_settings_v1'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái lịch nhắc và hoạt động người dùng.
const SCHEDULER_STATE_KEY = 'giahan_scheduler_state_v1'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái lịch nhắc và hoạt động người dùng.
const USER_ACTIVITY_KEY = 'giahan_user_activity_v1'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái lịch nhắc và hoạt động người dùng.

const DEFAULT_NOTIFY_SETTINGS = { // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  enabled: true, // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  morningTime: '06:15', // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  eveningTime: '21:30', // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  nightTime: '23:00', // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  studyShift: 'unknown' // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
};

const morningInput = document.getElementById('morningTime'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const eveningInput = document.getElementById('eveningTime'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const nightInput = document.getElementById('nightTime'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const shiftInput = document.getElementById('studyShift'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const enabledInput = document.getElementById('notificationsEnabled'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const notificationStatus = document.getElementById('notificationStatus'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const saveNotificationSettingsBtn = document.getElementById('saveNotificationSettingsBtn'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const testNotificationBtn = document.getElementById('testNotificationBtn'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.

function readNotifySettings(){ // [Giải thích] Xử lý tác vụ rea\1 \2otif\1 \2ettings.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const saved = JSON.parse(localStorage.getItem(NOTIFY_KEY) || '{}'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    return {...DEFAULT_NOTIFY_SETTINGS, ...saved}; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(_){ return {...DEFAULT_NOTIFY_SETTINGS}; } // [Giải thích] Kết thúc khối xử lý hiện tại.
}

function saveNotifySettings(partial={}){ // [Giải thích] Xử lý tác vụ sav\1 \2otif\1 \2ettings.
  const current = readNotifySettings(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const merged = {...current, ...partial}; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  localStorage.setItem(NOTIFY_KEY, JSON.stringify(merged)); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  return merged; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function syncNotificationControls(){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  const s = readNotifySettings(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(enabledInput) enabledInput.checked = !!s.enabled; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(morningInput) morningInput.value = s.morningTime; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(eveningInput) eveningInput.value = s.eveningTime; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(nightInput) nightInput.value = s.nightTime; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(shiftInput) shiftInput.value = s.studyShift; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  document.querySelectorAll('.schedule-setting').forEach(row=>row.classList.toggle('notification-disabled', !s.enabled)); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  if(notificationStatus){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    notificationStatus.textContent = s.enabled // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      ? `Đang bật • Sáng ${s.morningTime} • Tối ${s.eveningTime} • Ngủ ${s.nightTime}`
      : 'Đã tắt toàn bộ thông báo tự động.'; // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }
}
syncNotificationControls(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.

function collectNotificationSettings(){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  const morning = morningInput?.value || DEFAULT_NOTIFY_SETTINGS.morningTime; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const evening = eveningInput?.value || DEFAULT_NOTIFY_SETTINGS.eveningTime; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const night = nightInput?.value || DEFAULT_NOTIFY_SETTINGS.nightTime; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const shift = shiftInput?.value || 'unknown'; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  return {enabled: !!enabledInput?.checked, morningTime:morning, eveningTime:evening, nightTime:night, studyShift:shift}; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

saveNotificationSettingsBtn?.addEventListener('click', ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const settings = saveNotifySettings(collectNotificationSettings()); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  syncNotificationControls(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  showToast('Đã lưu cài đặt thông báo'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
  runScheduler(true); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
});

enabledInput?.addEventListener('change', async ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  saveNotifySettings({enabled:!!enabledInput.checked}); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  syncNotificationControls(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.

  if(enabledInput.checked){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const permission = await ensureNotificationPermission(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    if(permission==='denied'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      showToast('Trình duyệt đã chặn thông báo — Hân vẫn nhắc trong khung chat khi cậu mở app nhé.'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    }else if(permission==='unsupported'){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      showToast('Trình duyệt này chưa hỗ trợ thông báo hệ thống — Hân vẫn nhắc trong chat.'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    }else if(permission==='granted'){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      showToast('Đã bật thông báo. Hân sẽ nhắc kể cả khi cậu đang lướt tab khác.'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    }
  }

  runScheduler(true); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
});

function safeState(){ // [Giải thích] Xử lý tác vụ saf\1 \2tate.
  try{return JSON.parse(localStorage.getItem(SCHEDULER_STATE_KEY)||'{}')}catch(_){return {}} // [Giải thích] Đọc dữ liệu đã lưu trong trình duyệt.
}
function writeState(state){localStorage.setItem(SCHEDULER_STATE_KEY,JSON.stringify(state));} // [Giải thích] Xử lý tác vụ writ\1 \2tate.
function dayKey(d=new Date()){return d.toLocaleDateString('sv-SE');} // [Giải thích] Xử lý tác vụ da\1 \2ey.
function minuteOfDay(d=new Date()){return d.getHours()*60+d.getMinutes();} // [Giải thích] Xử lý tác vụ minut\1 \2\1 \2ay.
function parseTime(value){const [h,m]=String(value||'00:00').split(':').map(Number);return (h||0)*60+(m||0);} // [Giải thích] Xử lý tác vụ pars\1 \2ime.
function nextDayDate(hour, minute){const d=new Date();d.setDate(d.getDate()+1);d.setHours(hour,minute,0,0);return d;} // [Giải thích] Xử lý tác vụ nex\1 \2a\1 \2ate.
function todayEnd(){const d=new Date();d.setHours(23,59,59,999);return d;} // [Giải thích] Xử lý tác vụ toda\1 \2nd.

function recordSchedulerUserActivity(text){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  const today=dayKey(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  let data={date:today,lastUserAt:0,userTexts:[]}; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  try{data=JSON.parse(localStorage.getItem(USER_ACTIVITY_KEY)||'{}')}catch(_){ } // [Giải thích] Đọc dữ liệu đã lưu trong trình duyệt.
  if(data.date!==today)data={date:today,lastUserAt:0,userTexts:[]}; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  data.lastUserAt=Date.now(); // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
  data.userTexts=(data.userTexts||[]).slice(-30); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  data.userTexts.push({text:String(text),time:Date.now()}); // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
  localStorage.setItem(USER_ACTIVITY_KEY,JSON.stringify(data)); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  handleNightReplyBranch(String(text)); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
}
function readTodayActivity(){ // [Giải thích] Xử lý tác vụ rea\1 \2oda\1 \2ctivity.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const d=JSON.parse(localStorage.getItem(USER_ACTIVITY_KEY)||'{}'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    if(d.date===dayKey()) return d; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }catch(_){ } // [Giải thích] Kết thúc khối xử lý hiện tại.
  return {date:dayKey(),lastUserAt:0,userTexts:[]}; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

// ---- Push Notification (Notification.requestPermission) ----
// BUG CŨ QUAN TRỌNG: toàn bộ hệ thống "thông báo" (sáng/tối/đêm/tuỳ chỉnh)
// trước đây chỉ addMessage() vào khung chat qua setInterval mỗi 15s —
// KHÔNG hề gọi Notification API. Nếu người dùng chuyển tab/khóa máy, họ
// không nhận được gì cả, dù cài đặt ghi "Đang bật". Đây không phải push
// notification thật (cần Service Worker + Push API + server đẩy tin khi
// tab ĐÃ ĐÓNG hẳn) — giới hạn kỹ thuật của một trang tĩnh không có
// server side push: notifyUser() chỉ hoạt động khi tab còn mở nhưng
// KHÔNG ở foreground (đủ cho hầu hết nhu cầu nhắc nhở của web app này).
const NOTIF_PERMISSION_KEY='giahan_notif_permission_asked_v1'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái lịch nhắc và hoạt động người dùng.

async function ensureNotificationPermission(){ // [Giải thích] Xin quyền thông báo của trình duyệt khi người dùng bật tính năng | Lý do: xin quyền sau hành động rõ ràng, không tự bật hộ lúc trang vừa tải.
  if(!('Notification' in window)){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    console.warn('[Gia Hân] Trình duyệt này không hỗ trợ Notification API.'); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    return 'unsupported'; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
  if(Notification.permission==='granted') return 'granted'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(Notification.permission==='denied') return 'denied'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  // Chỉ xin quyền khi có hành động rõ ràng của người dùng (bật switch),
  // đúng yêu cầu bảo mật của trình duyệt — gọi requestPermission() khi
  // trang vừa load sẽ bị đa số trình duyệt hiện đại bỏ qua/không hỏi.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const result=await Notification.requestPermission(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    localStorage.setItem(NOTIF_PERMISSION_KEY,'1'); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
    return result; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[Gia Hân] Lỗi khi xin quyền Notification:',e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    return 'error'; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
}

function notifyUser(text){ // [Giải thích] Hiển thị nhắc nhở trong chat và gửi thông báo trình duyệt nếu được cấp quyền.
  // Luôn ghi vào khung chat trước — đây là "nguồn sự thật" chính, hoạt
  // động bất kể quyền notification.
  if(document.hidden && 'Notification' in window && Notification.permission==='granted'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      const n=new Notification('Trương Gia Hân',{ // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
        body:String(text).slice(0,180), // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
        tag:'giahan-reminder', // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
        renotify:true, // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
        icon:'data:,' // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
      });
      n.onclick=()=>{ window.focus(); n.close(); }; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      console.warn('[Gia Hân] Không tạo được Notification:',e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    }
  }
}

function sendScriptMessage(text, meta=''){ // [Giải thích] Xử lý tác vụ sen\1 \2crip\1 \2essage.
  hideTyping?.(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  addMessage(text,'bot'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  notifyUser(text); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  if(meta) console.log('[Gia Hân Trigger]',meta); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

function studyProgressForTonight(){ // [Giải thích] Xử lý tác vụ stud\1 \2rogres\1 \2o\1 \2onight.
  const texts=readTodayActivity().userTexts.map(x=>x.text.toLowerCase()).join(' '); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const doneMarkers=['xong bài','xong hết','đã xong','làm xong','done rồi','hết bài','xong r','xong hết rồi']; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const doingMarkers=['đang học','đang làm','đang cày','còn bài','chưa xong','làm nốt','cày cuốc','đang ôn','ôn bài']; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(doneMarkers.some(x=>texts.includes(x))) return 'done'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(doingMarkers.some(x=>texts.includes(x))) return 'doing'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return 'unknown'; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function morningScript(settings){ // [Giải thích] Xử lý tác vụ mornin\1 \2cript.
  if(settings.studyShift==='morning') return 'Sáng rồi nè. Dậy từ từ thôi, nhớ ăn sáng và nạp chút năng lượng rồi hẵng chiến bài vở nhé. Hôm nay cứ làm từng việc một, không cần ôm cả núi việc cùng lúc.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(settings.studyShift==='afternoon') return 'Hôm nay học ca chiều thì tranh thủ ngủ nướng thêm chút cũng được nha 😌. Ăn uống tử tế, nghỉ ngơi cho đủ rồi chiều mình chiến tiếp.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return 'Sáng rồi nè. Hôm nay cậu học ca sáng hay ca chiều vậy? Nếu chưa chắc lịch thì nhắn Hân biết để Hân nhắc cho đúng nhịp nhé.'; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function eveningScript(){ // [Giải thích] Xử lý tác vụ evenin\1 \2cript.
  const progress=studyProgressForTonight(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(progress==='done') return 'Tầm này mà xong bài rồi thì đóng sách vở thôi. Nghe chút nhạc, uống nước, cho cái đầu được sạc pin một tí. Hôm nay cậu làm vậy là đủ rồi.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(progress==='doing') return 'Cậu còn đang cày à? Lớp 12 đúng là dễ bị cuốn vào vòng “làm nốt cái này” mãi không hết. Chia bài thành phần nhỏ, nghỉ ngắn giữa chừng và giữ sức nhé.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return '21:30 rồi nè. Chiến sự học hành tối nay tới đâu rồi? Xong bài, còn dang dở hay vẫn đang cày? Kể Hân nghe một câu thôi cũng được.'; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function nightFirstScript(){ // [Giải thích] Xử lý tác vụ nigh\1 \2irs\1 \2cript.
  return '23:00 rồi. Hân nhắc nhẹ một tiếng: cậu chuẩn bị dừng máy và đi ngủ nhé. Xử lý nốt phần cần thiết thôi, rồi chốt kèo nghỉ. Rep Hân một câu khi cậu đi ngủ rồi nha.'; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function nightSecondScript(){ // [Giải thích] Xử lý tác vụ nigh\1 \2econ\1 \2cript.
  return '23:20 rồi đó. Hân tới giục lần hai nè 😭. Phần nào chưa xong thì để mai xử tiếp, tắt máy, cất điện thoại và đi ngủ thôi. Sáng mình tính tiếp.'; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function normalizeNightText(text){return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');} // [Giải thích] Xử lý tác vụ normaliz\1 \2igh\1 \2ext.
function isDelaySleepReply(text){ // [Giải thích] Xử lý tác vụ i\1 \2ela\1 \2lee\1 \2eply.
  const s=normalizeNightText(text); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  return ['doi xiu','cho xiu','lam not','lam nua chut','them chut','mot chut nua','xiu nua','cho minh them'].some(x=>s.includes(x)); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function isSleepDoneReply(text){ // [Giải thích] Xử lý tác vụ i\1 \2lee\1 \2on\1 \2eply.
  const s=normalizeNightText(text); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  return ['di ngu roi','ngu roi','toi di ngu','minh di ngu','di ngu day','ngu nhe','ngu roi nha'].some(x=>s.includes(x)); // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function nextMorningResetTime(){ // [Giải thích] Xử lý tác vụ nex\1 \2ornin\1 \2ese\1 \2ime.
  const settings=readNotifySettings(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const [hh,mm]=settings.morningTime.split(':').map(Number); // [Giải thích] Biến đổi từng phần tử trong danh sách thành dữ liệu mới.
  const d=new Date(); d.setHours(hh,mm,0,0); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(d.getTime()<=Date.now()) d.setDate(d.getDate()+1); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return d.getTime(); // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function handleNightReplyBranch(text){ // [Giải thích] Xử lý tác vụ handl\1 \2igh\1 \2epl\1 \2ranch.
  const settings=readNotifySettings(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(!settings.enabled)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const state=safeState(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const today=dayKey(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(state.nightDate!==today || !state.nightFirstSent)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(state.sleepClosedUntil && Date.now()<state.sleepClosedUntil)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(isSleepDoneReply(text)){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    sendScriptMessage('Ngoan, chốt kèo vậy là đẹp rồi. Ngủ ngon nha. Mai dậy rồi mình tính tiếp, không cần mang đống việc hôm nay lên giường đâu.','sleep-done'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    state.sleepClosedUntil=nextMorningResetTime(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightClosed=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightSecondSent=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    writeState(state); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  if(isDelaySleepReply(text)){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    sendScriptMessage('Ừ, Hân hiểu. Làm nốt đúng phần cần thiết thôi nha, cho cậu thêm khoảng 10 phút. Hết 10 phút thì đóng máy, chốt kèo đi ngủ thật nhé.','sleep-delay'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    state.snoozeUntil=Date.now()+10*60*1000; // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
    state.nightSecondSent=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    writeState(state); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }
}

function shouldFireOnce(key, toleranceMinutes=1){ // [Giải thích] Xử lý tác vụ shoul\1 \2ir\1 \2nce.
  const state=safeState(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const now=new Date(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const target=parseTime(key.time); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const diff=minuteOfDay(now)-target; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const inWindow=diff>=0 && diff<=toleranceMinutes; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(!inWindow || state[key.id]===dayKey())return false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  state[key.id]=dayKey(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  writeState(state); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  return true; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function runScheduler(forceCheck=false){ // [Giải thích] Kiểm tra lịch nhắc và gửi thông báo đúng thời điểm | Lý do: lưu trạng thái đã gửi để tránh nhắc lặp trong cùng mốc thời gian.
  const settings=readNotifySettings(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(!settings.enabled)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const now=new Date(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const state=safeState(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(state.sleepClosedUntil && Date.now()>=state.sleepClosedUntil){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    delete state.sleepClosedUntil; // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    state.nightClosed=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightFirstSent=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightSecondSent=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightDate=dayKey(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    writeState(state); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }

  if(shouldFireOnce({id:'morningSent',time:settings.morningTime},2)){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    sendScriptMessage(morningScript(settings),'morning'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }
  if(shouldFireOnce({id:'eveningSent',time:settings.eveningTime},2)){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    sendScriptMessage(eveningScript(),'evening'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }

  runCustomNotifications(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.

  const nightTarget=parseTime(settings.nightTime); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const current=minuteOfDay(now); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const nightDiff=current-nightTarget; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const today=dayKey(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  let fresh=safeState(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(fresh.nightDate!==today){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    fresh.nightDate=today; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.nightFirstSent=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.nightSecondSent=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.nightClosed=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.snoozeUntil=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    writeState(fresh); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }
  fresh=safeState(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(!fresh.nightClosed && nightDiff>=0 && nightDiff<=1 && !fresh.nightFirstSent){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    sendScriptMessage(nightFirstScript(),'night-first'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    fresh.nightFirstSent=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    const firstStamp=new Date(); firstStamp.setHours(Math.floor(nightTarget/60),nightTarget%60,0,0); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.nightFirstSentAt=firstStamp.getTime(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.nightSecondSent=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.nightDate=today; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    writeState(fresh); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }

  fresh=safeState(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(fresh.nightFirstSent && !fresh.nightSecondSent && !fresh.nightClosed){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const lastUser=readTodayActivity().lastUserAt; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    const twentyMinutes=20*60*1000; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    if(Date.now()-lastUser >= twentyMinutes){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const firstTime=fresh.nightFirstSentAt||0; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
      if(!firstTime){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        // Reconstruct the first reminder time conservatively from configured clock.
        const d=new Date(); d.setHours(Math.floor(nightTarget/60),nightTarget%60,0,0); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
        fresh.nightFirstSentAt=d.getTime(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
        writeState(fresh); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
      }else if(Date.now()-firstTime>=twentyMinutes){ // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
        sendScriptMessage(nightSecondScript(),'night-second'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
        fresh.nightSecondSent=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
        writeState(fresh); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
      }
    }
  }

  // Snooze branch: after 10 minutes, give the closing reminder.
  fresh=safeState(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(fresh.snoozeUntil && Date.now()>=fresh.snoozeUntil && !fresh.nightClosed){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    sendScriptMessage('Hết 10 phút rồi nha. Giờ đóng máy thật nhé. Cậu đã cố đủ cho tối nay rồi. Ngủ ngon, mai mình tiếp tục.','sleep-snooze-end'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    fresh.sleepClosedUntil=nextMorningResetTime(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.nightClosed=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    fresh.snoozeUntil=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    writeState(fresh); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  }
}

function initializeSchedulerState(){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  const settings=readNotifySettings(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  let state=safeState(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const today=dayKey(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(state.nightDate!==today){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    state.nightDate=today; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightFirstSent=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightSecondSent=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.nightClosed=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    state.snoozeUntil=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  }
  state.nightFirstSentAt=state.nightFirstSentAt||0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  writeState(state); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  // Persist a current timestamp to avoid an immediate false 20-minute conclusion.
  if(!state.nightFirstSent) state.nightFirstSentAt=0; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  syncNotificationControls(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
}

// Gửi thử để kiểm tra UI mà không làm thay đổi trạng thái lịch thật.
testNotificationBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  sendScriptMessage('Đây là tin nhắn thử từ hệ thống nhắc giờ. Cài đặt của cậu đang hoạt động rồi nha.','notification-test'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  showToast('Đã gửi thử thông báo'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
});

const CUSTOM_NOTIFY_KEY = 'giahan_custom_notifications_v1'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái lịch nhắc và hoạt động người dùng.
const customTimeInput = document.getElementById('customNotificationTime'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const customMessageInput = document.getElementById('customNotificationMessage'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const customList = document.getElementById('customNotificationList'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
const addCustomNotificationBtn = document.getElementById('addCustomNotificationBtn'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.

function readCustomNotifications(){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const data=JSON.parse(localStorage.getItem(CUSTOM_NOTIFY_KEY)||'[]'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    return Array.isArray(data)?data:[]; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(_){return []} // [Giải thích] Kết thúc khối xử lý hiện tại.
}
function writeCustomNotifications(items){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  localStorage.setItem(CUSTOM_NOTIFY_KEY,JSON.stringify(items)); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
}
function renderCustomNotifications(){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  if(!customList)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const items=readCustomNotifications(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  customList.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  if(!items.length){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    customList.innerHTML='<span class="notification-note">Chưa có thông báo riêng.</span>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  items.forEach(item=>{ // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
    const row=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    row.className='custom-item'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    const time=document.createElement('span'); time.className='custom-time'; time.textContent=item.time; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    const msg=document.createElement('span'); msg.className='custom-message'; msg.textContent=item.message; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    const del=document.createElement('button'); del.className='custom-delete'; del.type='button'; del.title='Xóa thông báo'; del.textContent='✕'; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    del.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      writeCustomNotifications(readCustomNotifications().filter(x=>x.id!==item.id)); // [Giải thích] Lọc danh sách, chỉ giữ phần tử thỏa điều kiện.
      renderCustomNotifications(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
      showToast('Đã xóa thông báo riêng'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    });
    row.append(time,msg,del); customList.appendChild(row); // [Giải thích] Thêm phần tử vào giao diện.
  });
}
addCustomNotificationBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const time=(customTimeInput?.value||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const message=(customMessageInput?.value||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(!time||!message){showToast('Nhập giờ và nội dung thông báo');return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(message.length<2){showToast('Nội dung thông báo hơi ngắn');return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const items=readCustomNotifications(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  items.push({id:crypto.randomUUID?.()||String(Date.now()+Math.random()),time,message,enabled:true}); // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
  items.sort((a,b)=>a.time.localeCompare(b.time)); // [Giải thích] Sắp xếp danh sách theo tiêu chí đã chọn.
  writeCustomNotifications(items); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  if(customMessageInput)customMessageInput.value=''; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  renderCustomNotifications(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
  showToast('Đã thêm thông báo riêng'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
});
renderCustomNotifications(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.

function customNotificationStateKey(item){return 'custom:'+item.id;} // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
function runCustomNotifications(){ // [Giải thích] Xử lý phần nhắc nhở và lịch thông báo của ứng dụng.
  const settings=readNotifySettings(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  if(!settings.enabled)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const now=new Date(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const current=minuteOfDay(now); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const today=dayKey(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  const state=safeState(); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  let changed=false; // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  for(const item of readCustomNotifications()){ // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
    if(item.enabled===false)continue; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(parseTime(item.time)!==current)continue; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const key=customNotificationStateKey(item); // [Giải thích] Khai báo dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
    if(state[key]===today)continue; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    sendScriptMessage(item.message,'custom-notification'); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    state[key]=today; // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
    changed=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ lịch nhắc và hoạt động người dùng.
  }
  if(changed)writeState(state); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

initializeSchedulerState(); // [Giải thích] Bước xử lý trong phần lịch nhắc và hoạt động người dùng.
// Chỉ chạy vòng lặp scheduler nền khi tab đang hiển thị — tránh tốn CPU/pin
// khi người dùng đã chuyển sang tab/app khác. Khi tab hiện lại, visibilitychange
// ở dưới đã tự gọi runScheduler(true) ngay lập tức để không bị trễ thông báo.
setInterval(()=>{ if(document.visibilityState==='visible') runScheduler(false); }, 15000); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')runScheduler(true)}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
window.addEventListener('focus',()=>runScheduler(true)); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.


// ============================================================
// STAGES 13/14/15/17/18/19 — local UX + safety + voice + report
// ============================================================
const dassQuestions=[ // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
'Tôi thấy khó mà bình tĩnh lại được.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy miệng mình khô khốc.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi hầu như không cảm nhận được cảm xúc tích cực nào.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy khó thở dù không vận động gì (thở dồn, hụt hơi).', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy khó bắt tay vào làm việc gì đó.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi có xu hướng phản ứng thái quá với mọi tình huống.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy tay mình run.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi cảm thấy mình đang tiêu tốn quá nhiều năng lượng vào lo lắng.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi lo mình sẽ hoảng loạn hoặc bối rối trước đám đông.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi cảm thấy không còn gì để mong đợi.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy bản thân dễ bứt rứt, khó chịu.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy khó thư giãn.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi cảm thấy buồn bã, chán nản.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi không chịu nổi bất cứ điều gì cản trở việc mình đang làm.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy gần như sắp hoảng sợ.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi không thấy hào hứng với bất kỳ điều gì nữa.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi cảm thấy bản thân không đáng giá.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy mình khá dễ phật lòng.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi nhận thấy nhịp tim mình đập nhanh dù không gắng sức.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi thấy sợ hãi vô cớ.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
'Tôi cảm thấy cuộc sống vô nghĩa.' // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
]; // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
const dassScale=['Không bao giờ','Thỉnh thoảng','Khá thường','Gần như luôn']; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
function openDass(){const box=document.getElementById('dassQuestions');if(!box.dataset.ready){box.innerHTML=dassQuestions.map((q,i)=>`<div class="dass-item"><p>${i+1}. ${q}</p><div class="dass-scale">${dassScale.map((t,v)=>`<label><input type="radio" name="dass-${i}" value="${v}">${t}</label>`).join('')}</div></div>`).join('');box.dataset.ready='1';}document.getElementById('dassModal').classList.add('open');} // [Giải thích] Hiển thị bộ câu hỏi DASS-21 trên giao diện.
document.getElementById('openDassBtn')?.addEventListener('click',()=>openDass()); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeDass')?.addEventListener('click',()=>document.getElementById('dassModal').classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('dassModal')?.addEventListener('click',e=>{if(e.target.id==='dassModal')e.target.classList.remove('open')}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

const DASS_DOMAIN_LABEL={depression:'Trầm cảm',anxiety:'Lo âu',stress:'Căng thẳng'}; // [Giải thích] Bảng tên hiển thị các nhóm điểm DASS-21.
const DASS_TREND_COLORS={depression:'#a78bfa',anxiety:'#facc15',stress:'#38bdf8'}; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
let hasDassResult=false; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.

// Đáp án đổi sau khi đã có kết quả -> làm mờ kết quả cũ + sáng nút "Tính điểm"
// để nhắc người dùng cập nhật, thay vì để họ tưởng nhầm kết quả cũ vẫn đúng.
document.getElementById('dassQuestions')?.addEventListener('change',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(!hasDassResult) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  document.getElementById('dassResult').classList.add('stale'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('dassStaleNote').classList.add('show'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  const btn=document.getElementById('scoreDassBtn'); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  btn.classList.add('needs-update'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  btn.textContent='Cập nhật kết quả'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
});

function buildDassTrendHtml(history){ // [Giải thích] Xử lý phần theo dõi tâm trạng và DASS-21 của ứng dụng.
  if(!history || history.length<2){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    return `<div class="dass-trend"><div style="font-size:max(14px,calc(11px*var(--fs-scale,1.35)));color:var(--muted)">Làm bài thêm vài lần nữa để thấy xu hướng theo thời gian nhé.</div></div>`; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
  const w=280,h=120,pad=16,maxScore=42; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const stepX=(w-pad*2)/(history.length-1); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const domains=['depression','anxiety','stress']; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const toXY=(i,score)=>{const x=pad+i*stepX;const y=h-pad-(Math.min(score,maxScore)/maxScore)*(h-pad*2);return [x,y];}; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const lines=domains.map(domain=>{ // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    const points=history.map((entry,i)=>toXY(i,(entry.scores&&entry.scores[domain])||0)); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    const path=points.map((p,i)=>(i===0?'M':'L')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' '); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    return `<path d="${path}" fill="none" stroke="${DASS_TREND_COLORS[domain]}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }).join(''); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
  const legend=domains.map(d=>`<span><i style="background:${DASS_TREND_COLORS[d]}"></i>${DASS_DOMAIN_LABEL[d]}</span>`).join(''); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  return `<div class="dass-trend"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet"><line x1="${pad}" y1="${h-pad}" x2="${w-pad}" y2="${h-pad}" stroke="var(--border)"/>${lines}</svg><div class="legend">${legend}</div></div>`; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

document.getElementById('scoreDassBtn')?.addEventListener('click',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const answers=dassQuestions.map((_,i)=>Number(document.querySelector(`input[name="dass-${i}"]:checked`)?.value)); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  if(answers.some(Number.isNaN)){showToast('Cậu điền đủ 21 câu rồi mình tính nhé');return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const btn=document.getElementById('scoreDassBtn'); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  btn.disabled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
  btn.textContent='Đang tính...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/dass21'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({answers,client_id:clientId})}); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    const d=await r.json(); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    if(!r.ok)throw new Error(d.detail||'Không tính được điểm'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const levels=d.levels||{}; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    const rows=Object.entries(levels).map(([domain,info])=>`<div class="dass-level-row"><span>${DASS_DOMAIN_LABEL[domain]||domain}</span><span>${info.score} điểm</span><span class="dass-level-badge" style="background:${info.color}">${info.label}</span></div>`).join(''); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    const care=(d.self_care||[]).map(item=>`<div class="dass-care-item"><b>${item.title}</b> <small>(${item.duration_minutes} phút)</small><ol>${item.steps.map(s=>`<li>${s}</li>`).join('')}</ol></div>`).join(''); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    document.getElementById('dassResult').innerHTML=`<div class="dass-overall"><span class="dot" style="background:${d.overall_color||'#999'}"></span><b>Mức độ nặng nhất hiện tại: ${d.overall_label||''}</b></div>${rows}<div style="margin-top:10px"><b>Gợi ý tự chăm sóc</b>${care}</div><div style="margin-top:12px"><b>Xu hướng theo thời gian</b>${buildDassTrendHtml(d.history)}</div><small style="display:block;margin-top:8px">${d.note||''}</small>`; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    document.getElementById('dassResult').classList.remove('stale'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    document.getElementById('dassStaleNote').classList.remove('show'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    document.getElementById('reportPdfBtn').disabled=false; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    window.__lastDass={answers,scores:d.scores}; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    hasDassResult=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
    showToast('Đã tính điểm'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    document.getElementById('dassResult').innerHTML=`Lỗi: ${e.message}. Kiểm tra xem backend Python (main.py) có đang chạy ở ${API_BASE||location.origin} không.`; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    btn.disabled=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
    btn.classList.remove('needs-update'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    btn.textContent='Tính điểm'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  }
});
document.getElementById('reportPdfBtn')?.addEventListener('click',async()=>{if(!window.__lastDass)return;const r=await authFetch(apiUrl('/api/export-pdf'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:clientId,scores:window.__lastDass.scores,note:'Báo cáo được tạo từ bảng tự đánh giá trong Trương Gia Hân.'})});const d=await r.json();if(!r.ok)throw new Error(d.detail||'Không tạo được PDF');showToast('Đã tạo báo cáo PDF trong thư mục reports của backend');}); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.

// Stage 14 — browser voice (no API key needed)
let voiceListening=false; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
const voiceBtn=document.getElementById('voiceBtn'); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
const VOICE_BTN_IDLE_LABEL='🎙️'; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
const VOICE_BTN_LISTENING_LABEL='⏹️'; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
const VOICE_INPUT_IDLE_PLACEHOLDER=input?input.placeholder:''; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
const VOICE_INPUT_LISTENING_PLACEHOLDER='Hân đang nghe cậu nói nè...'; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
let recognition=null; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.

// 1) Kiểm tra tương thích trình duyệt theo đúng chuẩn.
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.

function resetVoiceUi(){ // [Giải thích] Xử lý phần giọng nói và âm thanh của ứng dụng.
  voiceListening=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
  clearTimeout(voiceSilenceTimer); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
  voiceBtn?.classList.remove('voice-on','voice-listening'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(voiceBtn){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    voiceBtn.textContent=VOICE_BTN_IDLE_LABEL; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    voiceBtn.title='Ghi âm giọng nói'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
    voiceBtn.setAttribute('aria-label','Ghi âm giọng nói'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  }
  if(input)input.placeholder=VOICE_INPUT_IDLE_PLACEHOLDER; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

// BUG CŨ: continuous mặc định là false + interimResults=false + onresult chỉ
// đọc duy nhất e.results[0] -> trình duyệt tự coi là "nói xong" chỉ sau một
// khoảng lặng ngắn (~0.5s) và huỷ toàn bộ transcript cũ mỗi lần có result mới,
// nên chỉ còn lại vài chữ cuối. FIX: bật continuous + interimResults, rồi tự
// CỘNG DỒN mọi đoạn "isFinal" vào finalTranscript (không để trình duyệt tự
// ngắt giữa câu), và chỉ tự dừng ghi âm sau một khoảng lặng đủ dài do CHÍNH
// mình kiểm soát bằng timer, chứ không phụ thuộc hành vi ngắt sớm của engine.
let finalTranscript=''; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
let voiceSilenceTimer=null; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
let liveV5Agent=null;          // Hân Live V5 (chỉ chạy ở chế độ dự phòng SpeechRecognition)
let liveV5Starting=false; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
let liveV5UtteranceOpen=false; // đã báo speechstart cho lượt nói hiện tại chưa
let liveV5RuntimePromise=null; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
const VOICE_SILENCE_MS=1800; // im lặng liên tục bấy nhiêu ms thì coi là nói xong

if(SpeechRecognition){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  recognition=new SpeechRecognition(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
  recognition.lang='vi-VN'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
  recognition.continuous=true;      // FIX #1: không tự ngắt khi dừng ngắn giữa câu
  recognition.interimResults=true;  // FIX #2: nhận cả kết quả tạm thời để ghép câu mượt
  recognition.maxAlternatives=1; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.

  // onstart: reset transcript, đổi nút mic sang đỏ/tím nhấp nháy + đổi placeholder ô nhập.
  recognition.onstart=()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    finalTranscript=''; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
    if(input)input.value=''; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    voiceListening=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
    voiceBtn?.classList.add('voice-on','voice-listening'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    if(voiceBtn){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      voiceBtn.textContent=VOICE_BTN_LISTENING_LABEL; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      voiceBtn.title='Đang nghe — bấm để dừng'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
      voiceBtn.setAttribute('aria-label','Đang nghe — bấm để dừng'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    }
    if(input)input.placeholder=VOICE_INPUT_LISTENING_PLACEHOLDER; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  };

  // onresult: CỘNG DỒN mọi đoạn final vào finalTranscript (không ghi đè),
  // hiển thị final+interim để người dùng thấy chữ chạy theo lời nói real-time.
  // Mỗi lần có kết quả mới (kể cả tạm thời) nghĩa là người dùng vẫn đang nói
  // -> reset lại đồng hồ im lặng thay vì tự gửi sau đúng 1 giây cố định.
  recognition.onresult=e=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    let interim=''; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    for(let i=e.resultIndex;i<e.results.length;i++){ // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
      const chunk=e.results[i][0]?.transcript||''; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
      if(e.results[i].isFinal){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        finalTranscript=(finalTranscript+' '+chunk).replace(/\s+/g,' ').trim(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
      }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        interim+=chunk; // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
      }
    }
    if(input){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      input.value=(finalTranscript+' '+interim).replace(/\s+/g,' ').trim(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
      input.dispatchEvent(new Event('input')); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    }
    if(liveV5Active()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const spoken=(finalTranscript+' '+interim).replace(/\s+/g,' ').trim(); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
      if(!liveV5UtteranceOpen){liveV5UtteranceOpen=true;liveV5Agent.onSpeechStart();} // chụp ĐÚNG 1 khung hình lúc bắt đầu nói
      if(spoken)void liveV5Agent.onTranscript(spoken,false); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
    clearTimeout(voiceSilenceTimer); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
    voiceSilenceTimer=setTimeout(()=>{ // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
      if(voiceListening)recognition.stop(); // dừng chủ động -> onend sẽ tự gửi
    },VOICE_SILENCE_MS); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
  };

  // onerror: log rõ lỗi, báo nếu thiếu quyền mic. Không tự resetVoiceUi() ở
  // đây vì onend luôn được gọi ngay sau onerror — tránh gọi reset 2 lần và
  // tránh mất transcript đã ghi được trước khi lỗi xảy ra.
  recognition.onerror=e=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('Lỗi ghi âm:',e.error); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    clearTimeout(voiceSilenceTimer); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
    if(e.error==='not-allowed'||e.error==='service-not-allowed'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      showToast('Hân cần được cấp quyền mic để nghe cậu nói nha 🥺'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
      finalTranscript=''; // không có quyền thì chắc chắn chưa thu được gì thật
    }else if(e.error==='no-speech'){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      showToast('Hân chưa nghe thấy cậu nói gì, thử lại nhé'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    }else if(e.error!=='aborted'){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      showToast('Ghi âm bị lỗi rồi, cậu thử lại nha'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    }
  };

  // onend: trình duyệt/engine hoặc chính mình (qua recognition.stop()) đã kết
  // thúc phiên ghi âm. Nếu đã gom được câu nói (finalTranscript, hoặc phần
  // interim còn sót lại trong ô nhập) thì tự động gửi tin nhắn luôn, giống
  // trải nghiệm "nói xong là gửi" ban đầu — nhưng lần này với ĐẦY ĐỦ câu chứ
  // không chỉ vài chữ cuối.
  recognition.onend=()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    clearTimeout(voiceSilenceTimer); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
    const transcript=(finalTranscript||(input?input.value:'')).trim(); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    resetVoiceUi(); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    if(liveV5UtteranceOpen){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      liveV5UtteranceOpen=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
      if(liveV5Active()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        if(input){input.value='';input.dispatchEvent(new Event('input'));} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        if(transcript)void liveV5SendUtterance(transcript); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        else liveV5Agent.onSpeechCancel(); // [Giải thích] Xử lý trường hợp điều kiện phía trên không đúng.
        return; // [Giải thích] Kết thúc hàm tại đây.
      }
    }
    if(transcript){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      input.value=transcript; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
      input.dispatchEvent(new Event('input')); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
      sendMessage(); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    }
  };
}

voiceBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(!SpeechRecognition||!recognition){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Trình duyệt của cậu khum hỗ trợ ghi âm rùi 🥺'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  if(voiceListening){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    recognition.stop(); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    recognition.start(); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
  }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('Lỗi ghi âm:',err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    resetVoiceUi(); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
  }
});
const oldAddMessage=addMessage; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
addMessage=function(text,type='bot',record=true){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
  const row=oldAddMessage(text,type,record); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  // Không đọc khi: (a) là transcript Gemini Live vừa được ghi vào chat (Gemini đã
  // nói rồi), (b) record===false = dựng lại lịch sử cũ chứ không phải câu trả lời mới.
  if(type==='bot' && record!==false && !window.__geminiTranscriptPersisting && !window.__ttsManagedDelivery && localStorage.getItem('giahan_voice_output')==='on'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    speakAsHan(text); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
  }
  return row; // [Giải thích] Trả kết quả về nơi gọi hàm.
};

// Output voice toggle — điều khiển được bằng công tắc trong Cài đặt
// (#voiceOutputToggle) hoặc double-click nút mic (cách cũ, vẫn giữ để
// không phá thói quen ai đã quen dùng).
const VOICE_OUTPUT_KEY='giahan_voice_output'; // [Giải thích] Khóa lưu lựa chọn bật/tắt giọng đọc.
function isVoiceOutputOn(){return localStorage.getItem(VOICE_OUTPUT_KEY)==='on';} // [Giải thích] Xử lý phần giọng nói và âm thanh của ứng dụng.
function syncVoiceOutputToggleUi(){const t=document.getElementById('voiceOutputToggle');if(t)t.checked=isVoiceOutputOn();} // [Giải thích] Xử lý phần giọng nói và âm thanh của ứng dụng.
function setVoiceOutputOn(on,{silent}={}){ // [Giải thích] Xử lý phần giọng nói và âm thanh của ứng dụng.
  localStorage.setItem(VOICE_OUTPUT_KEY,on?'on':'off'); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  syncVoiceOutputToggleUi(); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
  if(!silent)showToast(on?'Đã bật đọc câu trả lời':'Đã tắt đọc câu trả lời'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!on&&currentHanAudio){try{currentHanAudio.pause();}catch(_){}} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
syncVoiceOutputToggleUi(); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
document.getElementById('voiceOutputToggle')?.addEventListener('change',(e)=>setVoiceOutputOn(e.target.checked)); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
voiceBtn?.addEventListener('dblclick',()=>setVoiceOutputOn(!isVoiceOutputOn())); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.


// Stage 17 — panic button
// ---- Nút hỗ trợ khẩn cấp (SOS) — modal xác nhận 2 lựa chọn, chống spam,
// gọi nhanh + fallback hotline khi lỗi mạng/server. Chạy ngay trong trang,
// không mở tab mới, và tận dụng /api/panic (đã tự bắn Telegram/Slack/Email
// + lưu alerts.jsonl phía backend).
let sosLocked=false; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.

function openSos(){ // [Giải thích] Mở giao diện SOS để người dùng chọn cách nhận hỗ trợ.
  document.getElementById('sosResultBox').style.display='none'; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('sosResultBox').innerHTML=''; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('sosResultBox').className='admin-status'; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('sosChoiceBox').style.display='flex'; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('sosModeAi').disabled=false; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('sosModeHotline').disabled=false; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('sosModal').classList.add('open'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
}
function closeSos(){document.getElementById('sosModal').classList.remove('open');} // [Giải thích] Xử lý phần trạng thái an toàn và SOS của ứng dụng.

document.getElementById('panicBtn')?.addEventListener('click',()=>openSos()); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeSos')?.addEventListener('click',closeSos); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('sosModal')?.addEventListener('click',e=>{if(e.target.id==='sosModal')closeSos();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

function renderSosResult(d){ // [Giải thích] Xử lý phần trạng thái an toàn và SOS của ứng dụng.
  const box=document.getElementById('sosResultBox'); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const isFallback=!!d.fallback_required; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  box.style.display='block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  box.className='admin-status sos-result-box '+(isFallback?'fallback':'ok'); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
  box.innerHTML=`${d.message||''}${isFallback&&d.hotline?`<div><a class="tel" href="${d.hotline.tel_uri}">📞 Gọi ngay ${d.hotline.number} — ${d.hotline.label}</a></div>`:''}`; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}

async function sendSos(mode){ // [Giải thích] Gửi lựa chọn SOS tới backend để xử lý cảnh báo/hỗ trợ.
  if(sosLocked) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  sosLocked=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.

  const aiBtn=document.getElementById('sosModeAi'); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const hotlineBtn=document.getElementById('sosModeHotline'); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const clickedBtn=mode==='ai_chat'?aiBtn:hotlineBtn; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const originalText=clickedBtn.textContent; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.

  aiBtn.disabled=true;hotlineBtn.disabled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
  clickedBtn.classList.add('loading'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  clickedBtn.textContent='Đang gửi tín hiệu...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.

  const box=document.getElementById('sosResultBox'); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  box.style.display='block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  box.className='admin-status'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
  box.textContent='Đang gửi tín hiệu, chờ Hân một chút nhé...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.

  // Mở khóa nút sau 8s để tránh spam click lúc hoảng loạn, nhưng vẫn cho
  // phép thử lại nếu thật sự cần (không khóa vĩnh viễn).
  const unlockAfterMs=8000; // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
  const releaseLock=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    sosLocked=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
    aiBtn.disabled=false;hotlineBtn.disabled=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ DASS-21, giọng nói và SOS.
    clickedBtn.classList.remove('loading'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    clickedBtn.textContent=originalText; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  };

  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/panic'),{ // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
      method:'POST', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
      headers:{'Content-Type':'application/json'}, // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
      body:JSON.stringify({ // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        client_id:clientId, // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
        mode, // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
        note:'Người dùng bấm nút hỗ trợ khẩn cấp từ trang chính, chọn: '+(mode==='ai_chat'?'AI trò chuyện xoa dịu ngay':'kết nối khẩn cấp thực tế'), // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
      }), // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    });
    const d=await r.json(); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.
    if(!r.ok) throw new Error(d.detail||'Không gửi được tín hiệu'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    renderSosResult(d); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    if(mode==='ai_chat' && !d.fallback_required){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      addMessage(d.message||'Hân ở đây với cậu rồi.','bot'); // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    }
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    // Lỗi mạng/server thật sự — luôn hiện hotline ngay, không phụ thuộc backend.
    renderSosResult({ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      fallback_required:true, // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
      message:'Không gửi được tín hiệu do lỗi mạng. Cậu hãy gọi ngay số bên dưới.', // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
      hotline:{label:'Tổng đài quốc gia bảo vệ trẻ em 111',number:'111',tel_uri:'tel:111'}, // [Giải thích] Bước xử lý trong phần DASS-21, giọng nói và SOS.
    });
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    setTimeout(releaseLock,unlockAfterMs); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
  }
}

document.getElementById('sosModeAi')?.addEventListener('click',()=>sendSos('ai_chat')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('sosModeHotline')?.addEventListener('click',()=>sendSos('hotline')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

// Cho phép mở thẳng modal SOS bằng cách thêm #sos vào cuối URL (/#sos).
if(location.hash==='#sos') openSos(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

// Stage 19 — admin alerts viewer
document.getElementById('loadAlertsBtn')?.addEventListener('click',async()=>{try{const d=await adminFetch('/api/admin/alerts');const box=document.getElementById('alertList');box.innerHTML=(d.alerts||[]).length?(d.alerts||[]).map(a=>`<div class="alert-item"><b>${a.level||'unknown'}</b> · ${new Date(a.created_at).toLocaleString('vi-VN')}<br>${String(a.message_excerpt||'').replace(/</g,'&lt;')}</div>`).join(''):'<span class="notification-note">Chưa có cảnh báo.</span>';}catch(e){document.getElementById('adminStatus').textContent='Lỗi tải cảnh báo: '+e.message}}); // [Giải thích] Khai báo dữ liệu phục vụ DASS-21, giọng nói và SOS.

/* ============================================================
   NÚT CAMERA THẬT TRONG KHUNG CHAT — chụp webcam hoặc chọn ảnh có sẵn,
   chuyển Base64 và gửi thẳng sang /api/vision (không giả lập chữ).
   ============================================================ */
const VISION_ENDPOINT = apiUrl('/api/vision'); // [Giải thích] Địa chỉ dịch vụ/endpoint dùng cho camera và giọng đọc.

const cameraBtn = document.getElementById('cameraBtn'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraModal = document.getElementById('cameraModal'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const closeCameraModalBtn = document.getElementById('closeCameraModal'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraPreviewVideo = document.getElementById('cameraPreviewVideo'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraPreviewImg = document.getElementById('cameraPreviewImg'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraPlaceholder = document.getElementById('cameraPlaceholder'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraSnapBtn = document.getElementById('cameraSnapBtn'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraPickFileBtn = document.getElementById('cameraPickFileBtn'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraRetakeBtn = document.getElementById('cameraRetakeBtn'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraFileInput = document.getElementById('cameraFileInput'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraCaptionInput = document.getElementById('cameraCaptionInput'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraSendBtn = document.getElementById('cameraSendBtn'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraCancelBtn = document.getElementById('cameraCancelBtn'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const cameraCaptureCanvas = document.getElementById('cameraCaptureCanvas'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.

let cameraModalStream = null; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
let cameraCapturedDataUrl = null; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.

function stopCameraModalStream(){ // [Giải thích] Xử lý phần camera và xử lý hình ảnh của ứng dụng.
  cameraModalStream?.getTracks()?.forEach(t=>t.stop()); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
  cameraModalStream = null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  if(cameraPreviewVideo) cameraPreviewVideo.srcObject = null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

async function openCameraModal(){ // [Giải thích] Xử lý phần camera và xử lý hình ảnh của ứng dụng.
  if(!cameraModal) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  cameraCapturedDataUrl = null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  cameraPreviewImg.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraPreviewVideo.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraRetakeBtn.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraSendBtn.disabled = true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  cameraCaptionInput.value = input.value.trim(); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  cameraModal.classList.add('open'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.

  if(!navigator.mediaDevices?.getUserMedia){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    cameraPlaceholder.textContent = 'Trình duyệt khum hỗ trợ mở camera trực tiếp — cậu chọn ảnh có sẵn nhé.'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    cameraPlaceholder.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    cameraPlaceholder.textContent = 'Đang mở camera...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    cameraPlaceholder.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    cameraModalStream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}, audio:false}); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    cameraPreviewVideo.srcObject = cameraModalStream; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    cameraPreviewVideo.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    cameraPlaceholder.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[Camera] Không mở được camera:', err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    cameraPlaceholder.textContent = 'Hân chưa xin được quyền camera 🥺 Cậu chọn ảnh có sẵn hoặc kiểm tra lại quyền trình duyệt nhé.'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    cameraPlaceholder.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  }
}

function closeCameraModal(){ // [Giải thích] Xử lý phần camera và xử lý hình ảnh của ứng dụng.
  cameraModal?.classList.remove('open'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  stopCameraModalStream(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
}

cameraBtn?.addEventListener('click', openCameraModal); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
closeCameraModalBtn?.addEventListener('click', closeCameraModal); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
cameraCancelBtn?.addEventListener('click', closeCameraModal); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
cameraModal?.addEventListener('click', e=>{ if(e.target===cameraModal) closeCameraModal(); }); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

cameraSnapBtn?.addEventListener('click', ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(!cameraPreviewVideo.videoWidth){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Camera chưa sẵn sàng, thử lại xíu nhé'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  const MAX_W = 512; // giảm từ 900: ảnh nhỏ hơn -> ít token hơn, tránh lỗi 413 của Groq
  const scale = Math.min(1, MAX_W / cameraPreviewVideo.videoWidth); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  cameraCaptureCanvas.width = cameraPreviewVideo.videoWidth * scale; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  cameraCaptureCanvas.height = cameraPreviewVideo.videoHeight * scale; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  const ctx = cameraCaptureCanvas.getContext('2d'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  ctx.drawImage(cameraPreviewVideo, 0, 0, cameraCaptureCanvas.width, cameraCaptureCanvas.height); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  cameraCapturedDataUrl = cameraCaptureCanvas.toDataURL('image/jpeg', 0.6); // đã kèm data:image/jpeg;base64,

  cameraPreviewImg.src = cameraCapturedDataUrl; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  cameraPreviewImg.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraPreviewVideo.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraPlaceholder.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraRetakeBtn.style.display = 'inline-block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraSendBtn.disabled = false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  stopCameraModalStream(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
});

cameraRetakeBtn?.addEventListener('click', ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  cameraCapturedDataUrl = null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  cameraPreviewImg.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraRetakeBtn.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  cameraSendBtn.disabled = true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  openCameraModal(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
});

cameraPickFileBtn?.addEventListener('click', ()=> cameraFileInput.click()); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
cameraFileInput?.addEventListener('change', ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const file = cameraFileInput.files?.[0]; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  if(!file) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!file.type.startsWith('image/')){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Cậu chọn giúp Hân một tệp ảnh nha'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    cameraFileInput.value = ''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  // Chuẩn hóa cả ảnh tải lên giống ảnh webcam: giới hạn cạnh dài 512 px,
  // JPEG quality 0.6 để giảm payload gửi tới /api/vision.
  const resizeUploadedImage = async (imageFile) => { // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    let bitmap = null; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    try { // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      if ('createImageBitmap' in window) { // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        bitmap = await createImageBitmap(imageFile); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
      } else { // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        bitmap = await new Promise((resolve, reject) => { // [Giải thích] Đóng gói thao tác bất đồng bộ thành Promise.
          const img = new Image(); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
          const tempUrl = URL.createObjectURL(imageFile); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
          img.onload = () => { URL.revokeObjectURL(tempUrl); resolve(img); }; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
          img.onerror = () => { URL.revokeObjectURL(tempUrl); reject(new Error('Không đọc được ảnh')); }; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
          img.src = tempUrl; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
        });
      }
      const MAX_W = 512; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
      const scale = Math.min(1, MAX_W / bitmap.width); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
      const canvas = document.createElement('canvas'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
      canvas.height = Math.max(1, Math.round(bitmap.height * scale)); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
      const ctx = canvas.getContext('2d'); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
      if (!ctx) throw new Error('Không tạo được canvas'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
      return canvas.toDataURL('image/jpeg', 0.6); // [Giải thích] Trả kết quả về nơi gọi hàm.
    } finally { // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      if (bitmap && typeof bitmap.close === 'function') bitmap.close(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
  };

  cameraSendBtn.disabled = true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  resizeUploadedImage(file).then((dataUrl) => { // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    cameraCapturedDataUrl = dataUrl; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    cameraPreviewImg.src = cameraCapturedDataUrl; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    cameraPreviewImg.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    cameraPreviewVideo.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    cameraPlaceholder.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    cameraRetakeBtn.style.display = 'inline-block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    cameraSendBtn.disabled = false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    stopCameraModalStream(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  }).catch((error) => { // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.warn('[VISION] Không resize được ảnh tải lên:', error); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    showToast('Không xử lý được ảnh này, cậu thử ảnh khác nhé'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
  }).finally(() => { // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    cameraFileInput.value = ''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  });
});

// Gửi ảnh Base64 THẬT sang /api/vision — dùng chung pipeline phân tích ảnh
// với Phiên Live, không giả lập bằng chữ.
cameraSendBtn?.addEventListener('click', async ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(!cameraCapturedDataUrl) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const caption = cameraCaptionInput.value.trim(); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  const imageToSend = cameraCapturedDataUrl; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  closeCameraModal(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  input.value = ''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  input.dispatchEvent(new Event('input')); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.

  addImageMessage(imageToSend, caption); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  statusEl.textContent = 'Hân đang xem ảnh cậu gửi...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  showTyping(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.

  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    await ensureCurrentConversation(caption||'Ảnh camera đã gửi'); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    const r = await authFetch(VISION_ENDPOINT, { // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
      method: 'POST', // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
      headers: {'Content-Type':'application/json'}, // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
      body: JSON.stringify({ // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        image_base64: imageToSend, // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
        message: caption, // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
        ...getPersonaPayload21(), // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
        client_id: clientId, // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
        conversation_id:currentConversationId||null // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
      }) // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    });
    const d = await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    hideTyping(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    if(!r.ok) throw new Error(d.detail || ('HTTP '+r.status)); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

    syncReplySafetyState(d,{escalateOnly:true}); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    const reply = cleanSkinMarker((d.reply || '').trim()) || 'Hân đã nhận được ảnh.'; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    window.__lastSkinEmotion = d.emotion || extractSkinMarker(d.reply) || detectSkinFromText(caption) || 'default'; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    if(skinIsEnabled()) await applyEmotionSkin(window.__lastSkinEmotion); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    await deliverBotReply(reply, d.safety_level); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    setRandomStatus(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    markBackendOnline(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[Camera] Gửi ảnh lỗi:', e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    hideTyping(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    await deliverBotReply('Hân chưa xem được ảnh lúc này.|||Hãy thử gửi lại sau ít phút.', 'none'); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    showToast('Gửi ảnh chưa thành công: ' + e.message); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    cameraCapturedDataUrl = null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  }
});

/* ============================================================
   GIỌNG ĐỌC CỦA HÂN (TTS) — Edge TTS backend.
   Tách chuẩn bị MP3 khỏi phát tiếng để có thể chuẩn bị câu kế tiếp trong
   lúc câu hiện tại đang đọc, giảm khoảng lặng giữa các câu của streaming.
   ============================================================ */
const TTS_ENDPOINT = apiUrl('/api/tts'); // [Giải thích] Địa chỉ dịch vụ/endpoint dùng cho camera và giọng đọc.
let currentHanAudio = null; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.

// ---- BỘ ĐIỀU PHỐI GIỌNG: mỗi lượt trả lời chỉ có MỘT nguồn phát tiếng ----
// Có 2 nguồn tiếng: (1) Edge TTS qua /api/tts (đoạn code ngay bên dưới) và
// (2) Gemini Live (PCM qua WebSocket, ở phần PHIÊN LIVE phía dưới).
// - hanTtsEpoch: "số đời" của Edge TTS. Mỗi lần cancelAllHanTts() số này tăng lên;
//   audio nào được tạo từ đời cũ sẽ bị bỏ, không bao giờ phát muộn.
// - pendingHanAudios: mọi audio Edge đã tạo mà chưa phát xong/chưa bị bỏ.
// - hanVoice.isGeminiSpeaking: phần Gemini Live gán hàm thật vào đây. Khi Gemini
//   đang nói thì Edge TTS KHÔNG được tạo/phát (không tắt Edge ở nơi khác).
let hanTtsEpoch = 0; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const pendingHanAudios = new Set(); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
const hanVoice = { // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  isGeminiSpeaking: () => false // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
};

async function prepareHanAudio(text){ // [Giải thích] Gọi API TTS và chuẩn bị audio để phát | Lý do: kiểm tra trạng thái Gemini để tránh hai nguồn giọng nói chồng nhau.
  const clean=String(text??'').replace(/\|\|\|/g,'. ').trim(); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  if(!clean) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  // Gemini Live đang nói -> không tạo Edge TTS cho lúc này (đỡ gọi server vô ích).
  if(hanVoice.isGeminiSpeaking()) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const epoch=hanTtsEpoch; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    let r=null; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    for(let attempt=0;attempt<2;attempt++){ // thử tối đa 2 lần: lỗi mạng/5xx thoáng qua không được làm mất cả câu
      try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
        r=await authFetch(TTS_ENDPOINT,{ // [Giải thích] Gửi request tới backend và chờ phản hồi.
          method:'POST',headers:{'Content-Type':'application/json'}, // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
          body:JSON.stringify({text:clean}) // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        });
      }catch(netErr){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        r=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
        if(attempt===1) throw netErr; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      }
      if(epoch!==hanTtsEpoch) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      if(r && (r.ok || r.status<500)) break; // thành công hoặc lỗi 4xx thì không thử lại
      if(attempt===0) await sleep(300); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
    if(!r) throw new Error('Không gọi được /api/tts'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    // Trong lúc chờ server, nếu Gemini đã lên tiếng/phiên mới bắt đầu -> bỏ kết quả.
    if(epoch!==hanTtsEpoch) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(!r.ok){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
      throw new Error(d.detail||('HTTP '+r.status)); // [Giải thích] Báo lỗi rõ ràng để luồng gọi xử lý tiếp.
    }
    const blob=await r.blob(); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    if(epoch!==hanTtsEpoch) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(!blob||!blob.size) throw new Error('TTS trả về audio rỗng'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const objectUrl=URL.createObjectURL(blob); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    const audio=new Audio(); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    audio.preload='auto'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    audio.src=objectUrl; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    audio.__hanObjectUrl=objectUrl; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    audio.__hanCleaned=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    audio.__hanEpoch=epoch; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    pendingHanAudios.add(audio); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    return audio; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[TTS] Chuẩn bị âm thanh lỗi:',e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    return null; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
}

function cleanupHanAudio(audio){ // [Giải thích] Xử lý phần giọng nói và âm thanh của ứng dụng.
  if(!audio||audio.__hanCleaned) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  audio.__hanCleaned=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  pendingHanAudios.delete(audio); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  const objectUrl=audio.__hanObjectUrl; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  audio.__hanObjectUrl=''; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  if(objectUrl){try{URL.revokeObjectURL(objectUrl);}catch(_){}} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(currentHanAudio===audio) currentHanAudio=null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

function discardPreparedHanAudio(audio){ // [Giải thích] Xử lý phần giọng nói và âm thanh của ứng dụng.
  if(!audio) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  try{audio.pause();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  try{audio.removeAttribute('src');audio.load();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  cleanupHanAudio(audio); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
}

// Huỷ TOÀN BỘ Edge TTS: audio đang phát, audio đã chuẩn bị đang chờ tới lượt, và
// cả audio đang được tải từ server (nhờ tăng hanTtsEpoch). Dùng khi Gemini Live
// bắt đầu nói, khi mở/đóng Phiên Live.
function cancelAllHanTts(){ // [Giải thích] Hủy các audio đang chờ hoặc đang phát bằng bộ đếm phiên.
  hanTtsEpoch++; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  const list=[...pendingHanAudios]; // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  if(currentHanAudio&&!list.includes(currentHanAudio)) list.push(currentHanAudio); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  for(const audio of list){ // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
    audio.__hanPlayFailed=true; // ai đang chờ audio này sẽ được thả ngay
    discardPreparedHanAudio(audio); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    try{audio.dispatchEvent(new Event('abort'));}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  }
  pendingHanAudios.clear(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  currentHanAudio=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
}

function playPreparedHanAudio(audio){ // [Giải thích] Phát audio đã chuẩn bị sau khi kiểm tra phiên và trạng thái Live.
  if(!audio) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  // Cổng chặn cuối cùng: audio đã bị huỷ / thuộc "đời" cũ / Gemini Live đang nói
  // -> không phát. Đây là chỗ đảm bảo không bao giờ có 2 giọng cùng lúc.
  if(audio.__hanCleaned||audio.__hanEpoch!==hanTtsEpoch||hanVoice.isGeminiSpeaking()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    audio.__hanPlayFailed=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    discardPreparedHanAudio(audio); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    // Báo bất đồng bộ để nơi đang chờ (waitForAudioPlayback...) kịp gắn listener.
    setTimeout(()=>{try{audio.dispatchEvent(new Event('abort'));}catch(_){}},0); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
    return null; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
  if(currentHanAudio&&currentHanAudio!==audio){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    try{currentHanAudio.pause();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    cleanupHanAudio(currentHanAudio); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
  }
  currentHanAudio=audio; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
  const cleanup=()=>cleanupHanAudio(audio); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  audio.addEventListener('ended',cleanup,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  audio.addEventListener('error',cleanup,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  audio.addEventListener('abort',cleanup,{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const playResult=audio.play(); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
    if(playResult&&typeof playResult.catch==='function'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      playResult.catch(err=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        audio.__hanPlayFailed=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
        console.error('[TTS] Trình duyệt không phát được audio:',err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
        cleanup(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
        try{audio.dispatchEvent(new Event('error'));}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      });
    }
  }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    audio.__hanPlayFailed=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ camera và giọng đọc.
    console.error('[TTS] Không phát được audio:',err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    cleanup(); // [Giải thích] Bước xử lý trong phần camera và giọng đọc.
    try{audio.dispatchEvent(new Event('error'));}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  }
  return audio; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

async function speakAsHan(text){ // [Giải thích] Chạy quy trình chuẩn bị rồi phát giọng nói của Hân.
  const audio=await prepareHanAudio(text); // [Giải thích] Khai báo dữ liệu phục vụ camera và giọng đọc.
  return audio?playPreparedHanAudio(audio):null; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

/* ============================================================
   PHIÊN LIVE (LIVE MODE) — camera + Vision AI + trò chuyện giọng nói
   2 chiều rảnh tay (hands-free), không gian riêng 1-on-1, đã bỏ toàn bộ
   hiệu ứng livestream (bình luận giả, thả tim, đếm số người xem).
   ============================================================ */
const liveChatOverlay = document.getElementById('liveChatOverlay'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveChatStream = document.getElementById('liveChatStream'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.

// Live chat overlay is intentionally rendered inside the Skin frame so every
// message stays on top of the Skin video and never appears over user camera.
function ensureLiveChatLayer(){ // [Giải thích] Tạo lớp chat nổi trên khung video Skin khi dùng Live.
  if(!liveChatOverlay || !liveSkinVideo) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  liveSkinVideo.style.zIndex='1'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveChatOverlay.style.zIndex='35'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
}
ensureLiveChatLayer(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.

function clearLiveChatOverlay(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(liveChatStream) liveChatStream.innerHTML=''; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

function appendLiveChatLine(text,type='bot'){ // [Giải thích] Thêm một dòng hội thoại vào lớp chat Live.
  if(!liveChatStream || !window.__liveModeActive) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const line=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  line.className='live-chat-line '+(type==='user'?'user':'bot'); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const label=document.createElement('span'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  label.className='live-chat-label'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  label.textContent=type==='user'?'Cậu:':'Hân:'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  const content=document.createElement('span'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  content.textContent=String(text ?? ''); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  line.append(label,content); // [Giải thích] Thêm phần tử vào giao diện.
  liveChatStream.appendChild(line); // [Giải thích] Thêm phần tử vào giao diện.
  liveChatStream.scrollTop=liveChatStream.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
}

function renderLiveChatSnapshot(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(!liveChatStream) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  clearLiveChatOverlay(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  const messages=Array.isArray(currentMessages)?currentMessages:[]; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  messages.slice(-12).forEach(m=>appendLiveChatLine(m.text,m.type)); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
  liveChatStream.scrollTop=liveChatStream.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
}

const liveModeBtn = document.getElementById('liveModeBtn'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveModeBtnLabel = document.getElementById('liveModeBtnLabel'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveOverlay = document.getElementById('liveOverlay'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveCamPane = document.getElementById('liveCamPane'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveCamPlaceholder = document.getElementById('liveCamPlaceholder'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveVideo = document.getElementById('liveVideo'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveBadge = document.getElementById('liveBadge'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveVoiceStatus = document.getElementById('liveVoiceStatus'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveAutoRow = document.getElementById('liveAutoRow'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveAutoCaptureToggle = document.getElementById('liveAutoCaptureToggle'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveControls = document.getElementById('liveControls'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveCaptureBtn = document.getElementById('liveCaptureBtn'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveMicToggleBtn = document.getElementById('liveMicToggleBtn'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveStopBtn = document.getElementById('liveStopBtn'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
const liveCaptureCanvas = document.getElementById('liveCaptureCanvas'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.

let liveStream = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
window.__liveModeActive = false; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
let liveAutoCaptureTimer = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let liveBusyCapturing = false; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let liveHandsFreeActive = false; // trạng thái "trò chuyện rảnh tay" đang bật/tắt


// Gemini Live chỉ được kết nối khi người dùng chủ động bấm nút Phiên Live.
let geminiLiveSocket = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiLiveReady = false; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiLiveConnecting = false; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiMicStream = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiInputContext = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiInputSource = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiInputProcessor = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiInputMuteGain = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiOutputContext = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiNextAudioTime = 0; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiScheduledAudio = new Set(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiUserTranscriptLine = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiUserTranscriptContent = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiBotTranscriptLine = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiBotTranscriptContent = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiUserTranscriptText = ''; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiBotTranscriptText = ''; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiLiveIntentionalClose = false; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
window.__geminiLiveConnected = false; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
// Mỗi lần mở/đóng phiên Gemini Live tăng số này; callback của socket cũ so sánh
// với số hiện tại để biết mình đã "cũ" và không được đụng vào phiên mới.
let geminiLiveSessionId = 0; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiVoiceTurnOpen = false; // đang giữa 1 lượt Gemini trả lời bằng audio
let geminiLastAudioAt = 0; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
let geminiRevealQueue = []; // chữ của Hân đang chờ tới đúng lúc giọng đọc tới (để chữ và tiếng cùng lúc)
let geminiRevealTimer = null; // hẹn giờ hiện chữ kế tiếp
let geminiRevealLastAt = 0; // mốc giờ hiện chữ gần nhất, để chữ luôn hiện đúng thứ tự
let geminiBotTurnSeq = 0; // số thứ tự lượt trả lời của Hân (tăng khi hết lượt) để chữ lượt cũ không lẫn vào lượt mới
let geminiBotRevealedText = ''; // phần chữ của Hân đã hiện ra (tức là đã được đọc tới)
let geminiInterruptedTurn = -1; // số lượt vừa bị ngắt; gói âm thanh/chữ muộn của lượt đó sẽ bị bỏ

// Gemini Live có đang phát tiếng không? (chunk đã xếp lịch/đang chạy, hoặc vừa nhận
// chunk trong 2.5s gần đây của lượt chưa kết thúc để không bị hở giữa 2 chunk).
function isGeminiAudioActive(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(geminiScheduledAudio.size>0) return true; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(geminiOutputContext && geminiNextAudioTime>geminiOutputContext.currentTime+0.02) return true; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return geminiVoiceTurnOpen && (Date.now()-geminiLastAudioAt)<2500; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
hanVoice.isGeminiSpeaking = isGeminiAudioActive; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.

// Dọn sạch trạng thái giọng/transcript còn sót của phiên Gemini trước.
function resetGeminiVoiceState(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  interruptGeminiAudio(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  geminiVoiceTurnOpen=false;geminiLastAudioAt=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiUserTranscriptLine=null;geminiUserTranscriptContent=null;geminiBotTranscriptLine=null;geminiBotTranscriptContent=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiUserTranscriptText='';geminiBotTranscriptText=''; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiBotRevealedText='';geminiInterruptedTurn=-1; // phiên mới: xoá mốc cũ
}

function geminiLiveWebSocketUrl(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  return wsUrl('/api/gemini-live/ws'); // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function ensureGeminiTranscriptLine(kind){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(!liveChatStream || !window.__liveModeActive) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const isUser=kind==='user'; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  let line=isUser?geminiUserTranscriptLine:geminiBotTranscriptLine; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  let content=isUser?geminiUserTranscriptContent:geminiBotTranscriptContent; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(line && line.isConnected && content) return content; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  line=document.createElement('div'); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  line.className='live-chat-line '+(isUser?'user':'bot'); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const label=document.createElement('span'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  label.className='live-chat-label'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  label.textContent=isUser?'Cậu:':'Hân:'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  content=document.createElement('span'); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  content.textContent=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  content.style.whiteSpace='pre-wrap'; // giữ nguyên xuống dòng của thơ/đoạn văn
  line.append(label,content); // [Giải thích] Thêm phần tử vào giao diện.
  liveChatStream.appendChild(line); // [Giải thích] Thêm phần tử vào giao diện.
  liveChatStream.scrollTop=liveChatStream.scrollHeight; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(isUser){geminiUserTranscriptLine=line;geminiUserTranscriptContent=content;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  else{geminiBotTranscriptLine=line;geminiBotTranscriptContent=content;} // [Giải thích] Xử lý trường hợp điều kiện phía trên không đúng.
  return content; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function appendGeminiTranscript(kind,text){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  const chunk=String(text||''); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!chunk) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  // Chunk chỉ có khoảng trắng/xuống dòng vẫn PHẢI giữ (dấu cách giữa từ, ngắt dòng của thơ);
  // chỉ bỏ khi chưa có dòng nào để gắn vào (tránh tạo bong bóng trống).
  const existing=kind==='user'?geminiUserTranscriptContent:geminiBotTranscriptContent; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!chunk.trim() && !(existing && existing.isConnected)) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const content=ensureGeminiTranscriptLine(kind); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(content){content.textContent += chunk;liveChatStream.scrollTop=liveChatStream.scrollHeight;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

// <<GEMINI_REVEAL_START>>
// ---- Canh chữ của Hân theo giọng đọc ----
// Server gửi tiếng NHANH hơn thời gian thực nên tiếng bị xếp hàng chờ phát, còn chữ đến ngay.
// Nếu hiện chữ ngay thì chữ chạy trước giọng nhiều giây. Ở đây mỗi mảnh chữ được hẹn giờ
// để hiện ra đúng lúc phần tiếng đã xếp hàng tới đó phát xong (sai lệch tối đa bằng 1 chunk tiếng).
function queueGeminiBotReveal(text){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  const chunk=String(text||''); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!chunk) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const existing=geminiBotTranscriptContent; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!chunk.trim() && !(existing && existing.isConnected)) return; // chưa có dòng để gắn
  const content=ensureGeminiTranscriptLine('bot'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!content) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  let delayMs=0; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const ctx=geminiOutputContext; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(ctx && ctx.state==='running'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const lead=geminiNextAudioTime-ctx.currentTime; // giây tiếng đã xếp lịch còn phải phát
    if(lead>0) delayMs=lead*1000; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
  const at=Math.max(performance.now()+delayMs,geminiRevealLastAt); // không bao giờ hiện sớm hơn chữ trước
  geminiRevealLastAt=at; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiRevealQueue.push({at,content,chunk,seq:geminiBotTurnSeq}); // nhớ chữ này thuộc lượt nào
  pumpGeminiReveal(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
}

function pumpGeminiReveal(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(geminiRevealTimer!==null) return; // đã có hẹn giờ rồi
  const step=()=>{ // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiRevealTimer=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const now=performance.now(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    while(geminiRevealQueue.length && geminiRevealQueue[0].at<=now){ // [Giải thích] Lặp cho đến khi điều kiện dừng được thỏa mãn.
      const item=geminiRevealQueue.shift(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
      if(item.content && item.content.isConnected){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        item.content.textContent += item.chunk; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
        if(item.seq===geminiBotTurnSeq) geminiBotRevealedText += item.chunk; // chỉ tính chữ của lượt hiện tại
        if(liveChatStream) liveChatStream.scrollTop=liveChatStream.scrollHeight; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      }
    }
    if(geminiRevealQueue.length){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      geminiRevealTimer=setTimeout(step,Math.max(0,geminiRevealQueue[0].at-performance.now())); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
    }
  };
  geminiRevealTimer=setTimeout(step,Math.max(0,geminiRevealQueue[0].at-performance.now())); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
}

// Bị ngắt lời/đóng phiên: bỏ phần chữ chưa tới lượt hiện, vì giọng cũng đã dừng ở đó.
function dropGeminiPendingReveal(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(geminiRevealTimer!==null){clearTimeout(geminiRevealTimer);geminiRevealTimer=null;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(geminiRevealQueue.length){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const hasCurrentTurn=geminiRevealQueue.some(item=>item.seq===geminiBotTurnSeq); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiRevealQueue=[]; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    if(hasCurrentTurn) geminiBotTranscriptText=geminiBotRevealedText; // lịch sử chỉ lưu phần Hân thật sự đã đọc của lượt này
  }
  geminiRevealLastAt=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
}
// <<GEMINI_REVEAL_END>>

function base64ToBytes(value){ // [Giải thích] Xử lý tác vụ base64t\1 \2ytes.
  const binary=atob(String(value||'')); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const bytes=new Uint8Array(binary.length); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  return bytes; // [Giải thích] Trả kết quả về nơi gọi hàm.
}

function playGeminiPcm(base64,mimeType){ // [Giải thích] Chuyển dữ liệu âm thanh PCM nhận được thành âm thanh phát ra.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    if(!geminiOutputContext) geminiOutputContext=new (window.AudioContext||window.webkitAudioContext)(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const ctx=geminiOutputContext; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    if(ctx.state==='suspended') void ctx.resume(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const bytes=base64ToBytes(base64); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const sampleCount=Math.floor(bytes.byteLength/2); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    if(!sampleCount) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const rateMatch=String(mimeType||'').match(/rate=(\d+)/i); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const sampleRate=rateMatch?Number(rateMatch[1]):24000; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const audioBuffer=ctx.createBuffer(1,sampleCount,sampleRate); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const channel=audioBuffer.getChannelData(0); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    for(let i=0;i<sampleCount;i++) channel[i]=view.getInt16(i*2,true)/32768; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const source=ctx.createBufferSource(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    source.buffer=audioBuffer; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    source.connect(ctx.destination); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    const now=ctx.currentTime; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    if(geminiNextAudioTime<now) geminiNextAudioTime=now+0.025; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    source.start(geminiNextAudioTime); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    geminiNextAudioTime += audioBuffer.duration; // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    geminiScheduledAudio.add(source); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    source.onended=()=>{geminiScheduledAudio.delete(source);try{source.disconnect();}catch(_){}}; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  }catch(err){console.warn('[Gemini Live][Audio] không phát được audio chunk',err);} // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
}

function interruptGeminiAudio(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  for(const source of geminiScheduledAudio){try{source.stop();}catch(_){}try{source.disconnect();}catch(_){}} // [Giải thích] Lặp qua danh sách để xử lý từng phần tử.
  geminiScheduledAudio.clear(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  geminiNextAudioTime=geminiOutputContext?geminiOutputContext.currentTime:0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiVoiceTurnOpen=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  dropGeminiPendingReveal(); // chữ chưa được đọc tới thì không hiện nữa
}

function pcm16Base64FromFloat(input,inputRate){ // [Giải thích] Xử lý tác vụ pcm16base64fro\1 \2loat.
  const targetRate=16000; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!input||!input.length||!inputRate) return ''; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const ratio=inputRate/targetRate; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const outLength=Math.max(1,Math.floor(input.length/ratio)); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const bytes=new Uint8Array(outLength*2); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const view=new DataView(bytes.buffer); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  for(let i=0;i<outLength;i++){ // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const pos=i*ratio; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const left=Math.min(input.length-1,Math.floor(pos)); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const right=Math.min(input.length-1,left+1); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const frac=pos-left; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    let sample=input[left]*(1-frac)+input[right]*frac; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    sample=Math.max(-1,Math.min(1,sample)); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    view.setInt16(i*2,sample<0?sample*32768:sample*32767,true); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  }
  let binary=''; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  for(let i=0;i<bytes.length;i++) binary+=String.fromCharCode(bytes[i]); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  return btoa(binary); // [Giải thích] Trả kết quả về nơi gọi hàm.
}

async function startGeminiMicCapture(){ // [Giải thích] Thu âm từ micro và chuyển dữ liệu sang định dạng gửi Live.
  if(!geminiLiveReady || !geminiLiveSocket || geminiLiveSocket.readyState!==WebSocket.OPEN){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Gemini Live chưa sẵn sàng. Chờ kết nối xong rồi thử lại nhé.'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return false; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
  if(geminiMicStream) return true; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    geminiMicStream=await navigator.mediaDevices.getUserMedia({ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    });
    geminiInputContext=new (window.AudioContext||window.webkitAudioContext)({sampleRate:16000}); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    await geminiInputContext.resume(); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    geminiInputSource=geminiInputContext.createMediaStreamSource(geminiMicStream); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiInputProcessor=geminiInputContext.createScriptProcessor(2048,1,1); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiInputMuteGain=geminiInputContext.createGain(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiInputMuteGain.gain.value=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiInputProcessor.onaudioprocess=e=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      if(!liveHandsFreeActive || !geminiLiveReady || !geminiLiveSocket || geminiLiveSocket.readyState!==WebSocket.OPEN) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      // Không tạo buffer backlog vô hạn khi mạng chậm: bỏ frame mới nếu socket đang nghẽn.
      if(geminiLiveSocket.bufferedAmount>400000) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const pcm=pcm16Base64FromFloat(e.inputBuffer.getChannelData(0),geminiInputContext.sampleRate); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
      if(pcm) geminiLiveSocket.send(JSON.stringify({type:'audio',data:pcm})); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    };
    geminiInputSource.connect(geminiInputProcessor); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    geminiInputProcessor.connect(geminiInputMuteGain); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    geminiInputMuteGain.connect(geminiInputContext.destination); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    setLiveVoiceStatus('🎙️ Gemini Live đang nghe cậu nói...'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    return true; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[Gemini Live][Mic] không mở được micro',err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    stopGeminiMicCapture(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    showToast('Hân chưa mở được micro. Kiểm tra quyền micro của trình duyệt nhé.'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return false; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }
}

function stopGeminiMicCapture(){ // [Giải thích] Dừng thu micro và giải phóng luồng âm thanh.
  try{if(geminiLiveReady && geminiLiveSocket && geminiLiveSocket.readyState===WebSocket.OPEN) geminiLiveSocket.send(JSON.stringify({type:'end_audio'}));}catch(_){} // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
  try{if(geminiInputProcessor){geminiInputProcessor.onaudioprocess=null;geminiInputProcessor.disconnect();}}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  try{geminiInputSource?.disconnect();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  try{geminiInputMuteGain?.disconnect();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  try{geminiMicStream?.getTracks()?.forEach(track=>track.stop());}catch(_){} // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
  try{if(geminiInputContext && geminiInputContext.state!=='closed') void geminiInputContext.close();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  geminiInputProcessor=null;geminiInputSource=null;geminiInputMuteGain=null;geminiInputContext=null;geminiMicStream=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
}

function persistGeminiLiveTurn(){ // [Giải thích] Lưu lượt hội thoại Live sau khi hoàn tất.
  // Chụp transcript ra biến cục bộ vì turn_complete sẽ reset bộ đệm ngay sau đó.
  const userText=String(geminiUserTranscriptText||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  const botText=String(geminiBotTranscriptText||'').trim(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!userText && !botText) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  // Hiện ngay ở chat chính; không gọi Edge TTS lần nữa vì Gemini Live đã phát tiếng.
  if(typeof addMessage==='function'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    window.__geminiTranscriptPersisting=true; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      if(userText) addMessage(userText,'user'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      if(botText) addMessage(botText,'bot'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }catch(err){console.warn('[Gemini Live] không hiện được transcript ở chat chính',err);} // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    finally{window.__geminiTranscriptPersisting=false;} // [Giải thích] Chạy phần dọn dẹp dù thao tác trước thành công hay thất bại.
  }

  // Lưu hội thoại ở backend ở chế độ nền, không chặn phát âm thanh Live.
  void (async()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      const conversationId=await ensureCurrentConversation(userText||'Phiên Live với Hân'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
      const endpoint='/api/conversations/'+encodeURIComponent(conversationId)+'/messages'; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
      if(userText){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        await conversationsFetch(endpoint,{method:'POST',body:JSON.stringify({role:'user',text:userText})}); // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
      }
      if(botText){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        await conversationsFetch(endpoint,{method:'POST',body:JSON.stringify({role:'assistant',text:botText})}); // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
      }
    }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      console.warn('[Gemini Live] không lưu được transcript lên lịch sử server:',err?.message||err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    }
  })();
}

// ---- Gửi khung hình camera cho Gemini Live (để Hân "nhìn" được) ----
// Tần suất gửi hình cho Gemini Live: xem readGeminiFrameMs() bên dưới (0 = tắt hẳn).
// Mặc định 4000ms (trước là 1500ms) để tiết kiệm token. Chỉnh được không cần sửa code:
//   localStorage.setItem('giahan_gemini_frame_ms','2500')  -> rồi tắt/bật lại Live
//   hoặc gọi setGeminiFrameMs(2500) trong Console (áp dụng ngay). 0 = tắt hẳn gửi hình.
const GEMINI_FRAME_MS_KEY = 'giahan_gemini_frame_ms'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái Gemini Live, mic và camera realtime.
const GEMINI_FRAME_MS_DEFAULT = 4000; // [Giải thích] Thông số thời gian để điều khiển timeout hoặc nhịp xử lý.
function readGeminiFrameMs(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  const raw = localStorage.getItem(GEMINI_FRAME_MS_KEY); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(raw === null || raw === '') return GEMINI_FRAME_MS_DEFAULT; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const n = Number(raw); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!Number.isFinite(n) || n < 0) return GEMINI_FRAME_MS_DEFAULT; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return n === 0 ? 0 : Math.max(1000, Math.min(30000, Math.round(n))); // dưới 1s dễ cạn token, trên 30s coi như không nhìn
}
let geminiVideoTimer = null; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
function stopGeminiVideoStream(){ // [Giải thích] Dừng bộ hẹn giờ gửi khung hình camera.
  if(geminiVideoTimer){clearInterval(geminiVideoTimer);geminiVideoTimer=null;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
function startGeminiVideoStream(){ // [Giải thích] Định kỳ chụp khung hình camera để gửi vào phiên Live.
  stopGeminiVideoStream(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  const frameMs = readGeminiFrameMs(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!frameMs) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  geminiVideoTimer=setInterval(()=>{ // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
    if(!window.__liveModeActive || !geminiLiveReady || !geminiLiveSocket || geminiLiveSocket.readyState!==WebSocket.OPEN) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(document.hidden || geminiLiveSocket.bufferedAmount>400000) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const dataUrl=captureFrameAsBase64(); // JPEG nhỏ (<=512px) từ camera Live
    if(!dataUrl) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const b64=dataUrl.split(',')[1]; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    if(b64) try{geminiLiveSocket.send(JSON.stringify({type:'video',data:b64}));}catch(_){} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  },frameMs); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
}
window.setGeminiFrameMs = function(ms){ // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  const n = Number(ms); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(!Number.isFinite(n) || n < 0){ console.warn('[Gemini Live] giá trị không hợp lệ'); return readGeminiFrameMs(); } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  localStorage.setItem(GEMINI_FRAME_MS_KEY, String(n)); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  if(window.__liveModeActive && geminiLiveReady) startGeminiVideoStream(); // áp dụng ngay cho phiên đang chạy
  return readGeminiFrameMs(); // [Giải thích] Trả kết quả về nơi gọi hàm.
};

function handleGeminiLivePacket(packet){ // [Giải thích] Xử lý gói văn bản, âm thanh và trạng thái nhận từ Gemini Live.
  if(!packet||typeof packet!=='object') return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(packet.type==='ready'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    geminiLiveReady=true;geminiLiveConnecting=false;window.__geminiLiveConnected=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const voiceName=String(packet.voice||'').slice(0,32); // giọng server đang dùng, để kiểm tra có đúng giọng nữ không
    if(voiceName) console.info('[Gemini Live] giọng đang dùng:',voiceName); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    setLiveVoiceStatus('Gemini Live đã kết nối'+(voiceName?' · giọng '+voiceName:'')+' · bấm 🎙️ để bắt đầu nói chuyện'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    if(liveHandsFreeActive) void startGeminiMicCapture(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    startGeminiVideoStream(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  if(packet.type==='error'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const wasReady=geminiLiveReady; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const message=String(packet.message||'Gemini Live chưa kết nối được.'); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiLiveReady=false;geminiLiveConnecting=false;window.__geminiLiveConnected=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    stopGeminiVideoStream(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    if(wasReady){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      // Phiên đang chạy mà lỗi: tắt hẳn giọng + micro Gemini để chế độ dự phòng
      // (Edge TTS) không bị chồng lên, và để lần bấm 🎙️ kế tiếp dùng dự phòng.
      stopGeminiMicCapture();interruptGeminiAudio(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
      if(window.__liveModeActive && liveHandsFreeActive){liveHandsFreeActive=false;updateLiveMicToggleUi();} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      setLiveVoiceStatus('Gemini Live gặp lỗi · bấm 🎙️ để dùng chế độ dự phòng.'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    }
    showToast(message); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  // Phiên đã hỏng/đã đóng thì bỏ mọi gói audio/transcript còn lọt tới.
  if(!geminiLiveReady && !geminiLiveConnecting) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(packet.type==='input_transcription'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    window.__geminiLastInputAt=performance.now(); // mốc đo: gói chữ cuối của lời người dùng
    const chunk=String(packet.text||''); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiUserTranscriptText+=chunk; // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    appendGeminiTranscript('user',chunk); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  }else if(packet.type==='output_transcription'){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    // Gói muộn của lượt đã bị ngắt thì bỏ, để không lẫn sang lượt sau.
    if(typeof packet.turn==='number' && packet.turn<=geminiInterruptedTurn) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const chunk=String(packet.text||''); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiBotTranscriptText+=chunk; // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    queueGeminiBotReveal(chunk); // hiện chữ đúng lúc giọng đọc tới, không hiện ngay
  }else if(packet.type==='audio'){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    if(typeof packet.turn==='number' && packet.turn<=geminiInterruptedTurn) return; // tiếng muộn của lượt đã bị ngắt
    // Chunk audio đầu tiên của lượt: Gemini giành quyền phát tiếng -> huỷ Edge TTS
    // đang phát/đang chờ để không chồng giọng.
    if(!geminiVoiceTurnOpen){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      geminiVoiceTurnOpen=true;cancelAllHanTts(); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
      if(window.__geminiLastInputAt){ // đo: từ gói chữ cuối của người dùng tới tiếng đầu tiên của Hân
        console.info('[Đo thời gian] Gemini Live: '+Math.round(performance.now()-window.__geminiLastInputAt)+' ms (từ lúc cậu nói xong đến khi Hân bắt đầu nói)'); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
        window.__geminiLastInputAt=0; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
      }
    }
    geminiLastAudioAt=Date.now(); // [Giải thích] Lấy hoặc xử lý mốc thời gian hiện tại.
    playGeminiPcm(packet.data,packet.mime_type); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  }
  else if(packet.type==='interrupted'){ // [Giải thích] Kiểm tra điều kiện tiếp theo nếu nhánh trước không đúng.
    if(typeof packet.turn==='number') geminiInterruptedTurn=packet.turn; // từ giờ bỏ mọi gói còn lại của lượt này
    interruptGeminiAudio(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  }
  else if(packet.type==='turn_complete'){ // [Giải thích] Kiểm tra điều kiện tiếp theo nếu nhánh trước không đúng.
    geminiVoiceTurnOpen=false; // chunk đã xếp lịch vẫn được tính là "đang nói" tới khi phát hết
    persistGeminiLiveTurn(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    geminiUserTranscriptLine=null;geminiUserTranscriptContent=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiBotTranscriptLine=null;geminiBotTranscriptContent=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
    geminiUserTranscriptText='';geminiBotTranscriptText='';geminiBotRevealedText='';geminiBotTurnSeq++; // sang lượt mới
    if(window.__liveModeActive && liveHandsFreeActive) setLiveVoiceStatus('🎙️ Gemini Live đang nghe cậu nói...'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
}

function connectGeminiLive(){ // [Giải thích] Mở WebSocket tới Gemini Live và theo dõi trạng thái kết nối.
  if(geminiLiveReady) return Promise.resolve(true); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(geminiLiveConnecting) return new Promise(resolve=>{ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const started=Date.now(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const check=()=>{if(geminiLiveReady)return resolve(true);if(!geminiLiveConnecting||Date.now()-started>15000)return resolve(false);setTimeout(check,100);};check(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  });
  geminiLiveConnecting=true;geminiLiveIntentionalClose=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  // Phiên mới: bỏ sạch audio/transcript/TTS còn sót của phiên trước.
  resetGeminiVoiceState(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  cancelAllHanTts(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  setLiveVoiceStatus('Đang kết nối Gemini Live...'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  return new Promise(resolve=>{ // [Giải thích] Trả kết quả về nơi gọi hàm.
    let settled=false; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    const settle=value=>{if(settled)return;settled=true;resolve(value);}; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      const sessionId=++geminiLiveSessionId; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
      const socket=new WebSocket(geminiLiveWebSocketUrl()); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
      geminiLiveSocket=socket; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
      // Callback của socket cũ (đã đóng/đã bị thay) phải im lặng, không đụng phiên mới.
      const isCurrent=()=>sessionId===geminiLiveSessionId && geminiLiveSocket===socket; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
      const timeout=setTimeout(()=>{ // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
        if(!isCurrent()){settle(false);return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        if(!geminiLiveReady){geminiLiveConnecting=false;settle(false);try{socket.close();}catch(_){}} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      },15000); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
      socket.onopen=()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        if(!isCurrent()){try{socket.close();}catch(_){}return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        try{socket.send(JSON.stringify({type:'auth',token:getAuthToken(),...getAddressingPayload21()}));} // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        catch(err){console.warn('[Gemini Live] gửi auth thất bại',err);} // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
      };
      socket.onmessage=event=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        if(!isCurrent()) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        let packet;try{packet=JSON.parse(event.data);}catch(_){return;} // [Giải thích] Chuyển chuỗi JSON thành dữ liệu JavaScript.
        handleGeminiLivePacket(packet); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
        if(packet.type==='ready'){clearTimeout(timeout);settle(true);} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        else if(packet.type==='error'){clearTimeout(timeout);settle(false);} // [Giải thích] Kiểm tra điều kiện tiếp theo nếu nhánh trước không đúng.
      };
      socket.onerror=ev=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        console.warn('[Gemini Live] WebSocket lỗi',ev); // [Giải thích] Thiết lập hoặc xử lý kết nối hai chiều realtime.
        clearTimeout(timeout); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
        if(!isCurrent()){settle(false);return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        geminiLiveConnecting=false;geminiLiveReady=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
        if(!geminiLiveIntentionalClose) window.__geminiLiveConnected=false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        settle(false); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
      };
      socket.onclose=ev=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        clearTimeout(timeout); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
        if(!isCurrent()){settle(false);return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        // Ghi rõ mã/lý do đóng để biết server hay Gemini ngắt (1000 bình thường,
        // 1006 rớt mạng/server chết, 1008 bị từ chối, 1011 lỗi server...).
        console.warn('[Gemini Live] WebSocket đóng · code='+(ev?.code)+' · reason='+(ev?.reason||'(trống)')+' · wasClean='+(ev?.wasClean)); // [Giải thích] Thiết lập hoặc xử lý kết nối hai chiều realtime.
        const closeInfo=ev&&ev.code?` (mã ${ev.code}${ev.reason?': '+ev.reason:''})`:''; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
        const hadLive=geminiLiveReady||window.__geminiLiveConnected; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
        geminiLiveReady=false;geminiLiveConnecting=false;window.__geminiLiveConnected=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
        stopGeminiMicCapture();stopGeminiVideoStream();interruptGeminiAudio();settle(false); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
        if(hadLive&&!geminiLiveIntentionalClose&&window.__liveModeActive){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
          showToast('Gemini Live đã ngắt kết nối. Bạn có thể thử bật lại Live.'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
          if(liveHandsFreeActive){liveHandsFreeActive=false;updateLiveMicToggleUi();} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
          setLiveVoiceStatus('Gemini Live đã ngắt kết nối'+closeInfo+'.'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
        }
      };
    }catch(err){geminiLiveConnecting=false;settle(false);console.warn('[Gemini Live] không mở được WebSocket',err);} // [Giải thích] Thiết lập hoặc xử lý kết nối hai chiều realtime.
  });
}

function closeGeminiLive(){ // [Giải thích] Đóng WebSocket Gemini và giải phóng tài nguyên phiên.
  geminiLiveIntentionalClose=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiLiveSessionId++; // mọi callback của socket hiện tại từ giờ là "cũ"
  geminiLiveReady=false;geminiLiveConnecting=false;window.__geminiLiveConnected=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiVoiceTurnOpen=false;geminiLastAudioAt=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  stopGeminiMicCapture();stopGeminiVideoStream();interruptGeminiAudio(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  if(geminiLiveSocket){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    try{if(geminiLiveSocket.readyState===WebSocket.OPEN)geminiLiveSocket.send(JSON.stringify({type:'close'}));}catch(_){} // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
    try{geminiLiveSocket.close();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  }
  geminiLiveSocket=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(geminiOutputContext && geminiOutputContext.state!=='closed'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    try{void geminiOutputContext.close();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  }
  geminiOutputContext=null;geminiNextAudioTime=0; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiUserTranscriptLine=null;geminiUserTranscriptContent=null;geminiBotTranscriptLine=null;geminiBotTranscriptContent=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  geminiUserTranscriptText='';geminiBotTranscriptText=''; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
}

function setLiveVoiceStatus(text){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(!liveVoiceStatus) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  liveVoiceStatus.textContent = text; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  liveVoiceStatus.style.display = window.__liveModeActive ? 'block' : 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
}

function updateLiveMicToggleUi(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  if(!liveMicToggleBtn) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  liveMicToggleBtn.classList.toggle('on', liveHandsFreeActive); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveMicToggleBtn.setAttribute('aria-pressed', liveHandsFreeActive ? 'true' : 'false'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  const label = liveHandsFreeActive ? 'Tắt mic — dừng trò chuyện rảnh tay' : 'Bật mic — trò chuyện rảnh tay với Hân'; // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  liveMicToggleBtn.title = label; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  liveMicToggleBtn.setAttribute('aria-label', label); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
}

// Chỉ tự bật lại mic nghe tiếp khi: đang ở Phiên Live, hands-free đang bật,
// Hân đã nói xong HẲN (kể cả các mảnh "|||" nối tiếp), và mic chưa đang nghe.
function scheduleLiveRestartListening(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  setTimeout(()=>{ // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
    if(!window.__liveModeActive || !liveHandsFreeActive) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    // Hân còn đang nói mảnh tiếp theo -> chưa bật lại mic vội.
    if(currentHanAudio && !currentHanAudio.paused && !currentHanAudio.ended) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(voiceListening) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    startLiveListening(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  }, 400); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
}

function startLiveListening(){ // [Giải thích] Bắt đầu thu tiếng nói của người dùng trong phiên Live.
  if(!window.__liveModeActive || !liveHandsFreeActive) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  // Gemini Live đang giữ micro + giọng: không bật thêm SpeechRecognition dự phòng,
  // nếu không cùng một câu nói sẽ ra 2 câu trả lời (Gemini + /api/chat đọc bằng Edge).
  if(geminiLiveReady || geminiLiveConnecting) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!SpeechRecognition || !recognition){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Trình duyệt của cậu khum hỗ trợ ghi âm rùi 🥺'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  if(voiceListening) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  void ensureLiveV5Agent(); // nền: tải MediaPipe, không chặn mic
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    recognition.start(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[Live Mode][Mic] Lỗi bật mic:', err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
  }
}

liveMicToggleBtn?.addEventListener('click', async ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  liveHandsFreeActive = !liveHandsFreeActive; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  updateLiveMicToggleUi(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  if(liveHandsFreeActive){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Đã bật trò chuyện rảnh tay 🎙️'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    if(geminiLiveConnecting){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      setLiveVoiceStatus('Đang kết nối Gemini Live; micro sẽ mở sau khi kết nối xong.'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
      return; // [Giải thích] Kết thúc hàm tại đây.
    }
    if(geminiLiveReady){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      await startGeminiMicCapture(); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      setLiveVoiceStatus('Đang dùng chế độ dự phòng của Hân...'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
      startLiveListening(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    }
  }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    showToast('Đã tắt micro'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    stopGeminiMicCapture(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    setLiveVoiceStatus(geminiLiveReady?'Bấm 🎙️ để rảnh tay nói chuyện với Hân':'Micro đã tắt'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    if(voiceListening) recognition?.stop(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
});

async function startLiveMode(){ // [Giải thích] Bật chế độ trò chuyện trực tiếp bằng mic/camera.
  if(window.__liveModeActive) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!navigator.mediaDevices?.getUserMedia){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Trình duyệt của cậu khum hỗ trợ camera rùi 🥺'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  // Chuẩn bị Skin (đọc IndexedDB + preload video mặc định) song song với lúc
  // xin quyền camera, vì Live Mode là nơi video Skin thực sự hiển thị.
  ensureSkinReady(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    liveStream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}, audio:false}); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[Live Mode] Không mở được camera:', err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    showToast('Hân chưa xin được quyền camera 🥺 Cậu kiểm tra cài đặt trình duyệt nhé'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }

  window.__liveModeActive = true; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  const liveEpoch = (window.__liveModeEpoch = (window.__liveModeEpoch || 0) + 1); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  cancelAllHanTts(); // không để Edge TTS của lúc trước phát lẫn vào Phiên Live mới
  document.body.classList.add('live-active'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveVideo.srcObject = liveStream; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  liveVideo.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveCamPlaceholder.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveBadge.style.display = 'flex'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveAutoRow.style.display = 'flex'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveControls.style.display = 'flex'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveOverlay?.classList.add('open'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveOverlay?.setAttribute('aria-hidden','false'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  ensureLiveChatLayer(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  if(liveModeBtn){liveModeBtn.classList.add('on');liveModeBtn.setAttribute('aria-pressed','true');} // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveModeBtnLabel) liveModeBtnLabel.textContent = 'Đang Live'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  if(window.HanShell && typeof window.HanShell.current==='function' && window.HanShell.current()!=='live'){ window.HanShell.go('live'); } // [Giải thích] Đảm bảo luôn mở đúng tab Live độc lập.

  liveHandsFreeActive = false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  updateLiveMicToggleUi(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  setLiveVoiceStatus('Bấm 🎙️ để rảnh tay nói chuyện với Hân'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.

  if(skinIsEnabled()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    await applyEmotionSkin(window.__lastSkinEmotion || 'default', true); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
  }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    await setLiveSkinPlayer('default', null, null); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
  }

  renderLiveChatSnapshot(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  appendLiveChatLine('Hân đang ở Phiên Live rồi nè 🔴✨','bot'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  appendLiveChatLine('Đang kết nối hội thoại giọng nói. Khi sẵn sàng, bấm 🎙️ để nói chuyện với Hân; bấm 📸 để Hân xem camera nhé!','bot'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  requestAnimationFrame(()=>{ if(liveChatStream){ liveChatStream.scrollTop=liveChatStream.scrollHeight; } }); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  // Chỉ mở phiên Gemini khi người dùng bấm nút Phiên Live.
  const connected=await connectGeminiLive(); // [Giải thích] Khai báo dữ liệu phục vụ Gemini Live, mic và camera realtime.
  // Người dùng đã tắt (hoặc tắt rồi bật lại) Live trong lúc chờ -> lượt khởi động này đã cũ.
  if(liveEpoch!==window.__liveModeEpoch) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!connected && window.__liveModeActive){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    setLiveVoiceStatus('Gemini Live chưa kết nối · có thể dùng chế độ dự phòng'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    showToast('Gemini Live chưa kết nối; Hân sẽ dùng chế độ dự phòng nếu bạn bật mic.'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    // Nếu người dùng đã bật mic trong lúc đang chờ kết nối, chuyển sang
    // SpeechRecognition dự phòng ngay, không bắt họ phải tắt/bật mic lại.
    if(liveHandsFreeActive) startLiveListening(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
}

function stopLiveMode(){ // [Giải thích] Tắt chế độ Live và dừng các luồng liên quan.
  if(!window.__liveModeActive) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  window.__liveModeActive = false; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  window.__liveModeEpoch = (window.__liveModeEpoch || 0) + 1; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  document.body.classList.remove('live-active'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  closeGeminiLive(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  liveV5Stop(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
  cancelAllHanTts(); // kết thúc Live: dừng luôn mọi tiếng Edge TTS còn tồn đọng

  liveStream?.getTracks()?.forEach(t=>t.stop()); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
  liveStream = null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(liveVideo){liveVideo.srcObject = null; liveVideo.style.display = 'none';} // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveCamPlaceholder) liveCamPlaceholder.style.display = 'block'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveBadge) liveBadge.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveVoiceStatus) liveVoiceStatus.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveAutoRow) liveAutoRow.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveControls) liveControls.style.display = 'none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  liveOverlay?.classList.remove('open'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(!liveOverlay?.classList.contains('is-tab-mounted')) liveOverlay?.setAttribute('aria-hidden','true'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveModeBtn){liveModeBtn.classList.remove('on');liveModeBtn.setAttribute('aria-pressed','false');} // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  if(liveModeBtnLabel) liveModeBtnLabel.textContent = 'Phiên Live'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.

  clearInterval(liveAutoCaptureTimer); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
  liveAutoCaptureTimer = null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  if(liveAutoCaptureToggle) liveAutoCaptureToggle.checked = false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  if(liveSkinVideo){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    liveSkinVideo.pause(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    liveSkinVideo.removeAttribute('src'); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    liveSkinVideo.load(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.
    liveSkinVideo.style.display='none'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  }
  if(liveSkinPlaceholder){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    liveSkinPlaceholder.style.display='grid'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    liveSkinPlaceholder.innerHTML='🎭<br>Skin sẵn sàng khi cậu bật Phiên Live.'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  }

  if(liveHandsFreeActive && voiceListening) recognition?.stop(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  liveHandsFreeActive = false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Gemini Live, mic và camera realtime.
  updateLiveMicToggleUi(); // [Giải thích] Bước xử lý trong phần Gemini Live, mic và camera realtime.

  showToast('Đã kết thúc Phiên Live'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
}

/* ============================================================
   HÂN LIVE V5 — chế độ dự phòng (SpeechRecognition + 1 khung hình / lượt nói).
   Chỉ chạy khi Gemini Live KHÔNG hoạt động, để một câu nói không ra 2 câu trả lời.
   Luồng: speechstart -> chụp 1 ảnh -> transcript cuối -> /api/live/decide -> /api/vision.
   ============================================================ */
function liveV5Active(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  return !!(window.__liveModeActive && liveV5Agent && liveV5Agent.started && !geminiLiveReady && !geminiLiveConnecting); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function loadLiveV5Runtime(){ // [Giải thích] Nạp runtime Live V5 khi chức năng cần sử dụng.
  if(window.HanLiveV5) return Promise.resolve(true); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(liveV5RuntimePromise) return liveV5RuntimePromise; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  liveV5RuntimePromise=new Promise(resolve=>{ // [Giải thích] Đóng gói thao tác bất đồng bộ thành Promise.
    const s=document.createElement('script'); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
    s.src=LIVE_V5_RUNTIME_URL; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
    s.async=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
    s.onload=()=>resolve(!!window.HanLiveV5); // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
    s.onerror=()=>{liveV5RuntimePromise=null;resolve(false);}; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
    document.head.appendChild(s); // [Giải thích] Thêm phần tử vào giao diện.
  });
  return liveV5RuntimePromise; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
function liveV5StopTts(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  try{cancelAllHanTts();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
  try{interruptGeminiAudio();}catch(_){} // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
}
function liveV5IsTtsSpeaking(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  return pendingHanAudios.size>0 || !!(currentHanAudio && !currentHanAudio.paused && !currentHanAudio.ended); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
let liveV5ReplyDelivered=false; // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
async function liveV5OnReply(d){ // [Giải thích] Nhận câu trả lời từ agent Live V5 và cập nhật giao diện.
  liveV5ReplyDelivered=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    hideTyping(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    syncReplySafetyState(d||{},{escalateOnly:true}); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    const reply=cleanSkinMarker(String(d?.reply||'').trim())||'Hân đang nghe cậu nè.'; // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
    window.__lastSkinEmotion=d?.emotion||extractSkinMarker(d?.reply)||detectSkinFromText(liveV5Agent?.world?.transcript||'')||'default'; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    if(skinIsEnabled()) await applyEmotionSkin(window.__lastSkinEmotion); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    await deliverBotReply(reply,d?.safety_level); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[HAN_LIVE][V5] Lỗi hiển thị câu trả lời:',e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
  }
}
async function ensureLiveV5Agent(){ // [Giải thích] Tạo hoặc lấy agent Live V5 đang dùng.
  if(liveV5Starting || (liveV5Agent && liveV5Agent.started)) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  liveV5Starting=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    if(!(await loadLiveV5Runtime())) throw new Error('không nạp được live_v5_runtime.js'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(!window.__liveModeActive) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const agent=window.HanLiveV5.create({ // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
      video:liveVideo, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      stopTts:liveV5StopTts, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      isTtsSpeaking:liveV5IsTtsSpeaking, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      onReply:liveV5OnReply, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      onAction:a=>console.debug('[HAN_LIVE][ACTION]',a) // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    });
    liveV5Agent=agent; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
    await agent.start(); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    if(!window.__liveModeActive){ await agent.stop(); if(liveV5Agent===agent) liveV5Agent=null; } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.warn('[HAN_LIVE] V5 không khởi động được, dùng luồng chat thường:',err?.message||err); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    liveV5Agent=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    liveV5Starting=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  }
}
function liveV5Stop(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
  const agent=liveV5Agent; // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  liveV5Agent=null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  liveV5UtteranceOpen=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  if(agent) void agent.stop(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
async function liveV5SendUtterance(text){ // [Giải thích] Gửi câu nói của người dùng cho agent Live V5.
  const agent=liveV5Agent; // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  if(!agent) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  liveV5ReplyDelivered=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    await ensureCurrentConversation(text); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    agent.onSpeechEnd(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    addMessage(text,'user'); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    statusEl.textContent='Hân đang nghe và xem cậu...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    showTyping(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    const tV5=performance.now(); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
    await agent.onTranscript(text,true); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    console.info('[Đo thời gian] Chế độ dự phòng V5: '+Math.round(performance.now()-tV5)+' ms (từ lúc cậu nói xong đến khi có câu trả lời)'); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[HAN_LIVE][V5] Gửi lượt nói lỗi:',e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    hideTyping(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    if(!liveV5ReplyDelivered) await deliverBotReply('Hân chưa xử lý được lượt nói vừa rồi.|||Cậu nói lại giúp Hân nha.','none'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    hideTyping(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    setRandomStatus(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    // Không có câu trả lời (ví dụ cậu bảo "đợi Hân") -> tự bật lại mic ở chế độ rảnh tay.
    if(!liveV5ReplyDelivered) scheduleLiveRestartListening(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
}

liveModeBtn?.addEventListener('click', ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(window.__liveModeActive) stopLiveMode(); else startLiveMode(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
});
liveStopBtn?.addEventListener('click', stopLiveMode); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

liveAutoCaptureToggle?.addEventListener('change', ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  clearInterval(liveAutoCaptureTimer); // [Giải thích] Hủy bộ hẹn giờ đã tạo trước đó.
  liveAutoCaptureTimer = null; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  if(liveAutoCaptureToggle.checked){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    showToast('Đã bật tự động gửi ảnh mỗi 25s'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
    liveAutoCaptureTimer = setInterval(()=>{ captureAndSendToHan({silent:true}); }, 25000); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
  }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    showToast('Đã tắt tự động gửi ảnh'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
  }
});

function captureFrameAsBase64(){ // [Giải thích] Chụp và thu nhỏ khung hình camera trước khi gửi | Lý do: giảm dung lượng ảnh và tránh request quá lớn.
  if(!liveVideo.videoWidth) return null; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const MAX_W = 512; // giảm từ 640: ảnh nhỏ hơn -> ít token hơn, tránh lỗi 413 của Groq
  const scale = Math.min(1, MAX_W / liveVideo.videoWidth); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  liveCaptureCanvas.width = liveVideo.videoWidth * scale; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  liveCaptureCanvas.height = liveVideo.videoHeight * scale; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  const ctx = liveCaptureCanvas.getContext('2d'); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  ctx.drawImage(liveVideo, 0, 0, liveCaptureCanvas.width, liveCaptureCanvas.height); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
  return liveCaptureCanvas.toDataURL('image/jpeg', 0.6); // đã kèm tiền tố data:image/jpeg;base64,
}

async function captureAndSendToHan(opts={}){ // [Giải thích] Chụp ảnh và gửi tới backend để Hân phân tích.
  const silent = !!opts.silent; // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  if(!window.__liveModeActive || liveBusyCapturing) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  const dataUrl = captureFrameAsBase64(); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  if(!dataUrl){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(!silent) showToast('Camera chưa sẵn sàng, thử lại xíu nhé'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }

  liveBusyCapturing = true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
  const caption = input.value.trim(); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  if(caption){ input.value=''; input.dispatchEvent(new Event('input')); } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  if(!silent){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    addImageMessage(dataUrl, caption); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    if(window.__liveModeActive){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      appendLiveChatLine(caption ? ('📷 ' + caption) : '📷 Cậu vừa gửi ảnh cho Hân', 'user'); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    }
  }
  statusEl.textContent = 'Hân đang xem hình từ camera...'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  showTyping(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.

  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    if(!silent)await ensureCurrentConversation(caption||'Ảnh từ Phiên Live'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const tVision0 = performance.now(); // mốc đo: bắt đầu gửi ảnh
    const r = await authFetch(VISION_ENDPOINT, { // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
      method: 'POST', // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      headers: {'Content-Type':'application/json'}, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      body: JSON.stringify({ // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        image_base64: dataUrl, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
        message: caption, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
        ...getPersonaPayload21(), // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
        client_id: clientId, // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
        conversation_id:!silent?(currentConversationId||null):null // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      }) // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    });
    const d = await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
    hideTyping(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    if(!r.ok) throw new Error(d.detail || ('HTTP '+r.status)); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

    syncReplySafetyState(d,{escalateOnly:true}); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    const reply = cleanSkinMarker((d.reply || '').trim()) || 'Hân đã nhận được ảnh.'; // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
    console.info('[Đo thời gian] Vision (chụp ảnh): '+Math.round(performance.now()-tVision0)+' ms (từ lúc gửi ảnh đến khi nhận câu trả lời)'); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    window.__lastSkinEmotion = d.emotion || extractSkinMarker(d.reply) || detectSkinFromText(caption) || 'default'; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
    if(skinIsEnabled()) await applyEmotionSkin(window.__lastSkinEmotion); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    await deliverBotReply(reply, d.safety_level); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    console.error('[Live Mode][Vision] lỗi:', e); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    hideTyping(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    if(!silent) showToast('Hân chưa xem được ảnh: ' + e.message); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    liveBusyCapturing = false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
    setRandomStatus(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
  }
}

liveCaptureBtn?.addEventListener('click', ()=>captureAndSendToHan({silent:false})); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

// Trong Phiên Live, luôn đọc to câu trả lời của Hân bằng giọng nữ tiếng Việt
// (bất kể toggle "đọc câu trả lời" ở composer chính đang bật hay tắt) để
// đúng trải nghiệm gọi video/trò chuyện giọng nói thật; và khi Hân nói xong
// hẳn (kể cả nhiều mảnh "|||"), tự động bật lại mic nếu đang ở chế độ rảnh tay.
const liveAwareAddMessage = addMessage; // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
addMessage = function(text, type='bot', record=true){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
  const row = liveAwareAddMessage(text, type, record); // [Giải thích] Khai báo dữ liệu phục vụ Live V5 và gửi ảnh.
  if(window.__liveModeActive && !window.__geminiTranscriptPersisting){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    appendLiveChatLine(text,type); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
  }
  if(type==='bot' && record!==false && window.__liveModeActive && !window.__geminiTranscriptPersisting && localStorage.getItem('giahan_voice_output')!=='on'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    setLiveVoiceStatus('🗣️ Hân đang nói...'); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
    // Ngay khi Hân phát xong câu trả lời thành tiếng (audio.onended), tự động
    // kích hoạt lại Microphone để nghe câu tiếp theo -> luồng rảnh tay 100%.
    speakAsHan(text).then(audio=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      if(!audio){ scheduleLiveRestartListening(); return; } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      audio.onended = ()=>{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        if(liveHandsFreeActive) setLiveVoiceStatus('🎙️ Đang nghe cậu nói...'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
        scheduleLiveRestartListening(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
      };
      audio.onerror = ()=>{ scheduleLiveRestartListening(); }; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ Live V5 và gửi ảnh.
    });
  }
  return row; // [Giải thích] Trả kết quả về nơi gọi hàm.
};

window.addEventListener('beforeunload', ()=>{ closeGeminiLive(); liveStream?.getTracks()?.forEach(t=>t.stop()); stopCameraModalStream(); }); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.


window.addEventListener('load',async()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(getAuthToken()){ // Có token: khôi phục phiên âm thầm, không bật bảng đăng nhập.
    await refreshAuthMe();
    await historyRestorePromise;
  }else syncAuthUi(); // Không có token: vào thẳng chế độ Khách.
  // Lời chào chạy nền, có dedupe với requestGreetingOnce() — nếu người dùng
  // vừa đăng nhập qua nút Login trước khi sự kiện 'load' này kịp chạy xong,
  // sẽ không có lời chào thứ 2 xuất hiện.
  requestGreetingOnce(); // [Giải thích] Bước xử lý trong phần Live V5 và gửi ảnh.
  // Health check chạy nền, không chặn/độc lập với lời chào ở trên.
  fetch(apiUrl('/health'),{cache:'no-store'}) // [Giải thích] Gửi request tới backend và chờ phản hồi.
    .then(r=>{ console.log(r.ok?'[Gia Hân] Backend FastAPI đang hoạt động.':'[Gia Hân] Backend chưa sẵn sàng.'); }) // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
    .catch(()=>console.log('[Gia Hân] Backend chưa sẵn sàng.')); // [Giải thích] Ghi thông tin debug/cảnh báo để theo dõi lỗi.
});


// Có mạng lại hoặc quay lại tab: thử khôi phục phiên còn dang dở.
function retryAuthRestore(){ if(!authUser&&getAuthToken()) void refreshAuthMe(); }
window.addEventListener('online',retryAuthRestore);
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') retryAuthRestore(); });

/* ============================================================
   V3 UX LAYER — Home, Memory, Wellbeing, Citation, Safety, Demo
   ============================================================ */
const V3_MEMORY_KEY='giahan_memory_enabled_v3'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái memory, evidence, an toàn và dashboard.
const V3_MOOD_KEY='giahan_mood_journal_v3'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái memory, evidence, an toàn và dashboard.
const V3_DEMO_ACTIVE_KEY='giahan_demo_active_v3'; // [Giải thích] Khóa cấu hình hoặc khóa lưu trạng thái memory, evidence, an toàn và dashboard.

function memoryEnabled(){return localStorage.getItem(V3_MEMORY_KEY)!=='off';} // [Giải thích] Xử lý phần bộ nhớ cá nhân của ứng dụng.
function setMemoryEnabled(on){localStorage.setItem(V3_MEMORY_KEY,on?'on':'off');syncMemoryUi();updateDashboardSummary();} // [Giải thích] Xử lý phần bộ nhớ cá nhân của ứng dụng.
function syncMemoryUi(){ // [Giải thích] Xử lý phần bộ nhớ cá nhân của ứng dụng.
  const toggle=document.getElementById('memoryToggle'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  if(toggle)toggle.checked=memoryEnabled(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const title=document.getElementById('memoryStateTitle'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const text=document.getElementById('memoryStateText'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  if(title)title.textContent=memoryEnabled()?'Bộ nhớ đang bật':'Bộ nhớ đang tắt'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(text)text.textContent=memoryEnabled()?'Hân sẽ giữ mạch memory theo client ID hiện tại.':'Hân sẽ gửi chat mà không gắn client ID, nên không tạo mạch memory mới.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}

function openV3Modal(id){document.getElementById(id)?.classList.add('open');} // [Giải thích] Xử lý tác vụ ope\1 \23modal.
function closeV3Modal(id){document.getElementById(id)?.classList.remove('open');} // [Giải thích] Xử lý tác vụ clos\1 \23modal.


const homePanel=document.getElementById('homePanel'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
function openHome(){homePanel?.classList.add('open');homePanel?.setAttribute('aria-hidden','false');} // [Giải thích] Xử lý tác vụ ope\1 \2ome.
function closeHome(){homePanel?.classList.remove('open');homePanel?.setAttribute('aria-hidden','true');} // [Giải thích] Xử lý tác vụ clos\1 \2ome.
document.getElementById('homeBtn')?.addEventListener('click',openHome); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeHome')?.addEventListener('click',closeHome); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
homePanel?.addEventListener('click',e=>{if(e.target===homePanel)closeHome();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.querySelectorAll('.checkin-chip').forEach(btn=>btn.addEventListener('click',()=>{closeHome();input.value=btn.dataset.checkin||'';input.dispatchEvent(new Event('input'));input.focus();})); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('homeDashboard')?.addEventListener('click',()=>{closeHome();openDashboard();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('homeMemory')?.addEventListener('click',()=>{closeHome();openMemory();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('homeDass')?.addEventListener('click',()=>{closeHome();openDass();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('homeDemo')?.addEventListener('click',()=>{closeHome();startDemoMode();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('homeEvidence')?.addEventListener('click',()=>{closeHome();showDemoEvidenceExample();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('homeSafety')?.addEventListener('click',()=>{closeHome();updateSafetyUi('distress',false);document.getElementById('safetyBanner')?.scrollIntoView?.({behavior:'smooth'});}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

/* Memory UX */
async function loadMemory(){ // [Giải thích] Tải dữ liệu bộ nhớ cá nhân và hiển thị trong giao diện.
  const summary=document.getElementById('memorySummaryList'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const facts=document.getElementById('memoryFactsList'), learned=document.getElementById('memoryLearnedList'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const emotions=document.getElementById('memoryEmotionList'), recent=document.getElementById('memoryRecentList'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  if(!facts||!recent)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!memoryEnabled()){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    [summary,facts,learned,emotions,recent].filter(Boolean).forEach(el=>el.innerHTML='<div class="memory-item">Bộ nhớ đang tắt.</div>'); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }
  [summary,facts,learned,emotions,recent].filter(Boolean).forEach(el=>el.innerHTML='<div class="memory-item">Đang tải...</div>'); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/memory'),{cache:'no-store'}); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const d=await r.json(); if(!r.ok)throw new Error(d.detail||'Không tải được memory'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const m=d.memory||{}; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const fs=Array.isArray(m.facts)?m.facts:[], ls=Array.isArray(m.learned)?m.learned:[], es=Array.isArray(m.emotions)?m.emotions:[], rs=Array.isArray(m.recent)?m.recent:[]; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    summary.innerHTML=m.profile_summary?`<div class="memory-item">${escapeHtml(String(m.profile_summary))}</div>`:'<div class="memory-item">Hân chưa có hồ sơ tóm tắt cho mạch này.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    facts.innerHTML=fs.length?fs.slice(-12).reverse().map(x=>`<div class="memory-item">${escapeHtml(String(x))}</div>`).join(''):'<div class="memory-item">Chưa có thông tin quan trọng được lưu.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    learned.innerHTML=ls.length?ls.slice(-12).reverse().map(x=>`<div class="memory-item">${escapeHtml(String(x))}</div>`).join(''):'<div class="memory-item">Cậu chưa dạy Hân điều gì cụ thể.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    emotions.innerHTML=es.length?es.slice(-8).reverse().map(x=>`<div class="memory-item">💭 ${escapeHtml(String(x))}</div>`).join(''):'<div class="memory-item">Chưa có cảm xúc gần đây.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    recent.innerHTML=rs.length?rs.slice(-10).reverse().map(x=>`<div class="memory-item"><b>${escapeHtml(String(x.user||''))}</b><small>${escapeHtml(String(x.assistant||''))}</small></div>`).join(''):'<div class="memory-item">Chưa có recent context.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  }catch(e){facts.innerHTML=`<div class="memory-item">Không tải được memory: ${escapeHtml(e.message)}</div>`;} // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}

function openMemory(){syncMemoryUi();openV3Modal('memoryModal');loadMemory();} // [Giải thích] Mở cửa sổ bộ nhớ và tải dữ liệu mới nhất.
document.getElementById('memoryToggle')?.addEventListener('change',e=>{setMemoryEnabled(e.target.checked);loadMemory();showToast(e.target.checked?'Đã bật memory':'Đã tắt memory');}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeMemory')?.addEventListener('click',()=>closeV3Modal('memoryModal')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('refreshMemoryBtn')?.addEventListener('click',loadMemory); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('forgetMemoryBtn')?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(!confirm('Tạo client ID mới để app không còn truy cập memory cũ trên server?'))return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const fresh=(crypto.randomUUID?.()||('client-'+Date.now()+'-'+Math.random())).replace(/[^a-zA-Z0-9_-]/g,''); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  localStorage.setItem(CLIENT_ID_KEY,fresh); // [Giải thích] Lưu dữ liệu cài đặt/trạng thái trong trình duyệt.
  window.clientId=fresh; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  showToast('Đã tạo memory identity mới trên thiết bị'); // [Giải thích] Thông báo ngắn cho người dùng trên giao diện.
  loadMemory(); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
});
syncMemoryUi(); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.

/* Citation / evidence */
function addEvidenceBadge(row,evidence){ // [Giải thích] Gắn huy hiệu nguồn tham khảo vào tin nhắn có bằng chứng.
  const wrap=row?.querySelector?.('.message'); if(!wrap||!evidence?.length)return; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const first=evidence[0]||{}; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const rawId=String(first.evidence_id||first.chunk_id||'001').replace(/[^a-zA-Z0-9_-]/g,''); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const sourceName='knowledge_base_'+rawId; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const badge=document.createElement('button'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  badge.type='button'; badge.className='evidence-badge'; badge.textContent=`📚 Nguồn tri thức: ${sourceName}`; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  badge.title='Xem chi tiết nguồn tri thức'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  badge.addEventListener('click',()=>showEvidencePopup(evidence)); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  wrap.appendChild(badge); // [Giải thích] Thêm phần tử vào giao diện.
}
function showEvidencePopup(evidence){ // [Giải thích] Mở chi tiết bằng chứng để người dùng kiểm tra nguồn.
  const body=document.getElementById('evidenceBody'); if(!body)return; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  body.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  (evidence||[]).slice(0,3).forEach((item,i)=>{ // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
    const rawId=String(item.evidence_id||item.chunk_id||`evidence-${i+1}`).replace(/[^a-zA-Z0-9_-]/g,''); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const sourceName='knowledge_base_'+rawId; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const card=document.createElement('div');card.className='evidence-detail'; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const pill=document.createElement('div');pill.className='evidence-source-pill';pill.textContent='📚 '+sourceName;card.appendChild(pill); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const meta=document.createElement('div');meta.className='evidence-meta'; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    meta.innerHTML=`<div><span>Source</span><strong>${escapeHtml(String(item.source||'tam_ly_hoc_duong.txt'))}</strong></div><div><span>Score</span><strong>${Number(item.score||0).toFixed(3)}</strong></div>`; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    card.appendChild(meta); // [Giải thích] Thêm phần tử vào giao diện.
    const p=document.createElement('p');p.textContent=String(item.text||'').slice(0,2400);card.appendChild(p); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    body.appendChild(card); // [Giải thích] Thêm phần tử vào giao diện.
  });
  if(!evidence?.length) body.innerHTML='<div class="memory-item">Câu trả lời này không dùng evidence từ knowledge base.</div>'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  openV3Modal('evidenceModal'); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
}
function showDemoEvidenceExample(){ // [Giải thích] Xử lý phần bằng chứng và nguồn tham khảo của ứng dụng.
  showEvidencePopup([{evidence_id:'kb-35',source:'tam_ly_hoc_duong.txt',score:0.91,text:'Ví dụ evidence: áp lực điểm số có thể khiến học sinh lo lắng, tự đánh giá bản thân chỉ dựa vào điểm và dễ cảm thấy mất động lực. Nguồn hiển thị trong UI được liên kết với evidence backend.'}]); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
}
document.getElementById('closeEvidence')?.addEventListener('click',()=>closeV3Modal('evidenceModal')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

/* Safety */
function updateSafetyUi(level='none',alert=false){ // [Giải thích] Cập nhật banner và trạng thái giao diện an toàn.
  const dangerous=['immediate','high','distress'].includes(level)||alert; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  document.body.classList.toggle('safety-mode',dangerous); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  const banner=document.getElementById('safetyBanner'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  if(banner)banner.classList.toggle('show',dangerous); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
document.getElementById('closeSafetyBanner')?.addEventListener('click',()=>{document.body.classList.remove('safety-mode');document.getElementById('safetyBanner')?.classList.remove('show');}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

/* Wellbeing journal */
function readMoodEntries(){try{const x=JSON.parse(localStorage.getItem(V3_MOOD_KEY)||'[]');return Array.isArray(x)?x:[]}catch(_){return[]}} // [Giải thích] Đọc các lần check-in tâm trạng đã lưu.
function saveMoodEntries(items){localStorage.setItem(V3_MOOD_KEY,JSON.stringify(items.slice(-180)));} // [Giải thích] Lưu danh sách check-in tâm trạng.
function moodEmoji(score){return ({1:'😞',2:'😕',3:'😐',4:'🙂',5:'😄'})[score]||'😐'} // [Giải thích] Xử lý phần theo dõi tâm trạng và DASS-21 của ứng dụng.
let selectedMood=0; let dashRange=7; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
function openMood(){selectedMood=0;document.querySelectorAll('.mood-option').forEach(b=>b.classList.remove('active'));document.getElementById('moodNote').value='';openV3Modal('moodModal');} // [Giải thích] Xử lý phần theo dõi tâm trạng và DASS-21 của ứng dụng.
document.getElementById('saveMoodBtn')?.addEventListener('click',openMood); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeMood')?.addEventListener('click',()=>closeV3Modal('moodModal')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.querySelectorAll('.mood-option').forEach(btn=>btn.addEventListener('click',()=>{selectedMood=Number(btn.dataset.mood||0);document.querySelectorAll('.mood-option').forEach(b=>b.classList.toggle('active',b===btn));})); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('saveMoodConfirmBtn')?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(!selectedMood){showToast('Chọn một mood trước nha 💗');return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const items=readMoodEntries();items.push({at:new Date().toISOString(),mood:selectedMood,note:(document.getElementById('moodNote').value||'').trim().slice(0,280)});saveMoodEntries(items);closeV3Modal('moodModal');renderDashboard();showToast('Đã lưu check-in mood'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
});
function renderMoodChart(){ // [Giải thích] Vẽ biểu đồ tâm trạng theo khoảng thời gian được chọn.
  const el=document.getElementById('moodChart');if(!el)return; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const now=Date.now(),from=now-dashRange*86400000; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const map=new Map(); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  readMoodEntries().filter(x=>new Date(x.at).getTime()>=from).forEach(x=>{const d=new Date(x.at);const key=d.toISOString().slice(0,10);map.set(key,x)}); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const days=[];for(let i=dashRange-1;i>=0;i--){const d=new Date(now-i*86400000);days.push(d);} // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const labels=days.map(d=>dashRange>7?String(d.getDate()):d.toLocaleDateString('vi-VN',{weekday:'short'}).replace('Thứ ','')); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const values=days.map(d=>map.get(d.toISOString().slice(0,10))?.mood||0); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const entries=values.filter(Boolean); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  document.getElementById('moodCountKpi').textContent=String(entries.length); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  document.getElementById('avgMoodKpi').textContent=entries.length?(entries.reduce((a,b)=>a+b,0)/entries.length).toFixed(1):'—'; // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  if(!entries.length){el.innerHTML='<div class="mood-empty">Chưa có check-in trong khoảng này.<br>Ghi một mood nhỏ để Hân vẽ nhịp cho cậu nhé 🌷</div>';return;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  el.innerHTML=values.map((v,i)=>`<div class="mood-col"><div class="mood-score">${v?moodEmoji(v):''}</div><div class="mood-bar-wrap"><div class="mood-bar" style="height:${v?Math.max(8,v*20):4}px;opacity:${v?1:.15}" title="${v?`Mood ${v}/5`: 'Chưa check-in'}"></div></div><div class="mood-day">${labels[i]}</div></div>`).join(''); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}
async function loadDassDashboard(){ // [Giải thích] Tải lịch sử DASS-21 để cập nhật xu hướng trên dashboard.
  const box=document.getElementById('dashboardDassTrend'); if(!box)return; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/dass21/history'),{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.detail||'Không tải được DASS history'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    const h=Array.isArray(d.history)?d.history:[]; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    if(h.length){const last=h[h.length-1];const scores=last.scores||{};document.getElementById('dassLatestKpi').textContent=`${scores.anxiety??'—'}/${scores.stress??'—'}`;}else document.getElementById('dassLatestKpi').textContent='—'; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    if(typeof buildDassTrendHtml==='function' && h.length>=2)box.innerHTML=buildDassTrendHtml(h);else box.textContent='Làm DASS thêm vài lần để thấy xu hướng theo thời gian nhé.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }catch(e){box.textContent='Chưa tải được DASS history.';} // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
}
async function updateDashboardSummary(){document.getElementById('memoryKpi').textContent=memoryEnabled()?'Bật':'Tắt';await loadDassDashboard();} // [Giải thích] Cập nhật các chỉ số tổng quan trên dashboard.
function renderDashboard(){renderMoodChart();updateDashboardSummary();} // [Giải thích] Làm mới biểu đồ và các chỉ số dashboard.
function openDashboard(){openV3Modal('dashboardModal');renderDashboard();} // [Giải thích] Mở dashboard theo dõi tâm trạng và kết quả liên quan.
document.getElementById('closeDashboard')?.addEventListener('click',()=>closeV3Modal('dashboardModal')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('refreshDashboardBtn')?.addEventListener('click',renderDashboard); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('dashWeekBtn')?.addEventListener('click',()=>{dashRange=7;document.getElementById('dashWeekBtn').classList.add('active');document.getElementById('dashMonthBtn').classList.remove('active');renderDashboard();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('dashMonthBtn')?.addEventListener('click',()=>{dashRange=30;document.getElementById('dashMonthBtn').classList.add('active');document.getElementById('dashWeekBtn').classList.remove('active');renderDashboard();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('dashboardDassBtn')?.addEventListener('click',()=>{closeV3Modal('dashboardModal');openDass();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

/* Demo Mode — 4 bước, tối đa 4 backend requests, rate-limit friendly */
let demoRun=false; let demoAbort=false; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
const demoSteps=[ // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  {label:'Check-in',detail:'Hân chào và mời cậu check-in.',prompt:'Hân ơi, hôm nay tớ hơi mệt thôi.'}, // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
  {label:'Cảm xúc',detail:'Validation trước, chưa nhảy vào checklist.',prompt:'Tớ vừa bị điểm kém, buồn quá.'}, // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
  {label:'RAG',detail:'Đặt câu hỏi kiến thức để kích hoạt Self-RAG.',prompt:'Lo âu là gì?'}, // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
  {label:'Citation',detail:'Hiển thị evidence dưới câu trả lời vừa nhận.',prompt:'Áp lực thi cử có thể ảnh hưởng cảm xúc ra sao?'} // [Giải thích] Kết thúc khối xử lý hiện tại.
]; // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
function renderDemoProgress(active=-1){const el=document.getElementById('demoProgress');if(!el)return;el.innerHTML=demoSteps.map((_,i)=>`<span class="demo-dot ${i<active?'done':''} ${i===active?'on':''}"></span>`).join('');} // [Giải thích] Xử lý phần chế độ demo của ứng dụng.
function stopDemo(){demoAbort=true;demoRun=false;document.getElementById('demoBanner')?.classList.remove('show');renderDemoProgress();} // [Giải thích] Dừng chế độ demo và xóa trạng thái đang chạy.
document.getElementById('demoStopBtn')?.addEventListener('click',stopDemo); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
async function startDemoMode(){ // [Giải thích] Chạy lần lượt các bước demo đã định nghĩa.
  if(demoRun)return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  demoRun=true;demoAbort=false;document.getElementById('demoBanner')?.classList.add('show'); // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
  for(let i=0;i<demoSteps.length;i++){ // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    if(demoAbort)break; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const step=demoSteps[i];document.getElementById('demoStepLabel').textContent=`${i+1}/${demoSteps.length} · ${step.label}`;document.getElementById('demoDetail').textContent=step.detail;renderDemoProgress(i); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
    input.value=step.prompt;input.style.height='auto';input.dispatchEvent(new Event('input')); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    await sendMessage(); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
    if(i<demoSteps.length-1)await sleep(1200); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  }
  demoRun=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  if(!demoAbort){document.getElementById('demoStepLabel').textContent='Hoàn tất';document.getElementById('demoDetail').textContent='Check-in → cảm xúc → RAG → citation đã chạy xong.';renderDemoProgress(demoSteps.length);setTimeout(()=>document.getElementById('demoBanner')?.classList.remove('show'),2200);} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
}
// expose from settings/home if desired
window.startDemoMode=startDemoMode; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.

/* Hidden demo trigger: 3 quick clicks on Hân's logo OR Ctrl+Shift+D.
   No visible control or hint is rendered in normal user UI. */
(function installHiddenDemoTrigger(){ // [Giải thích] Xử lý phần chế độ demo của ứng dụng.
  const logo=document.getElementById('brandAvatar'); // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  if(!logo) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  let clickCount=0; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  let resetTimer=null; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  const reset=()=>{ clickCount=0; if(resetTimer){ clearTimeout(resetTimer); resetTimer=null; } }; // [Giải thích] Khai báo dữ liệu phục vụ memory, evidence, an toàn và dashboard.
  logo.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    clickCount += 1; // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
    if(resetTimer) clearTimeout(resetTimer); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(clickCount >= 3){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      reset(); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
      startDemoMode(); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
      return; // [Giải thích] Kết thúc hàm tại đây.
    }
    resetTimer=setTimeout(reset,900); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
  }, {passive:true}); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.

  document.addEventListener('keydown',(event)=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    if(event.ctrlKey && event.shiftKey && event.key.toLowerCase()==='d'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      event.preventDefault(); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
      startDemoMode(); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.
    }
  });
})();

// Close V3 modals on backdrop click / Escape.
['dashboardModal','memoryModal','moodModal','evidenceModal'].forEach(id=>{document.getElementById(id)?.addEventListener('click',e=>{if(e.target.id===id)closeV3Modal(id);});}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.addEventListener('keydown',e=>{if(e.key==='Escape'){['dashboardModal','memoryModal','moodModal','evidenceModal'].forEach(closeV3Modal);closeHome();}}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

// Give the dashboard a warm starting state and keep memory indicator current.
updateDashboardSummary(); // [Giải thích] Bước xử lý trong phần memory, evidence, an toàn và dashboard.

/* ===== APP SCRIPT 2 ===== */
(function(){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
  const input=document.getElementById('input'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  const form=document.getElementById('composer'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  if(input){input.style.pointerEvents='auto';input.disabled=false;} // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(form) form.style.pointerEvents='auto'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

  function syncLive(){ // [Giải thích] Xử lý phần chế độ trò chuyện trực tiếp của ứng dụng.
    const ov=document.getElementById('liveChatOverlay'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
    const chat=document.getElementById('chat'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
    if(!ov || !chat) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

    const rows=[...chat.querySelectorAll('.message-row')].slice(-4); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.

    // Rebuild the existing stream instead of deleting #liveChatStream itself.
    const stream=document.getElementById('liveChatStream'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
    const target=stream || ov; // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
    target.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.

    rows.forEach(r=>{ // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
      const m=r.querySelector('.message'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
      if(!m) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const line=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
      line.className='live-chat-line '+(r.classList.contains('user')?'user':'bot'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
      line.textContent=(m.childNodes[0]?.textContent||m.textContent||'').trim(); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      if(line.textContent) target.appendChild(line); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    });
  }

  const c=document.getElementById('chat'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  if(c){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    new MutationObserver(syncLive).observe(c,{childList:true,subtree:true}); // [Giải thích] Bước xử lý trong phần giao diện chat trong chế độ Live.
  }
  window.syncLiveChatOverlay=syncLive; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
  syncLive(); // [Giải thích] Bước xử lý trong phần giao diện chat trong chế độ Live.
})();

// Tương tự: chỉ cập nhật "x phút trước" khi tab đang hiển thị.
setInterval(()=>{ if(document.visibilityState==='visible') updateRelativeTimes(); }, 15000); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
window.addEventListener('load', updateRelativeTimes); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

/* ============================================================
   NÚT "GỌI 111" — mobile: dùng protocol tel:111 mặc định của thẻ <a>.
   desktop: chặn điều hướng (tránh lỗi/no-op của trình duyệt) và mở
   popup xác nhận/hướng dẫn #call111Modal thay thế.
   ============================================================ */
function isMobileDeviceForCall(){ // [Giải thích] Kiểm tra thiết bị có phải điện thoại hoặc màn hình cảm ứng không.
  const ua=navigator.userAgent||''; // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  const uaIsMobile=/Android|iPhone|iPad|iPod|IEMobile|Windows Phone|Mobile/i.test(ua); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  const coarsePointer=typeof window.matchMedia==='function'&&window.matchMedia('(pointer:coarse)').matches; // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  return uaIsMobile||(coarsePointer&&window.innerWidth<=820); // [Giải thích] Trả kết quả về nơi gọi hàm.
}
document.addEventListener('DOMContentLoaded', function(){ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const call111Modal=document.getElementById('call111Modal'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  const call111Status=document.getElementById('call111Status'); // [Giải thích] Khai báo dữ liệu phục vụ giao diện chat trong chế độ Live.
  document.querySelectorAll('.call-111-btn').forEach(btn=>{ // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
    btn.addEventListener('click', function(e){ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
      if(isMobileDeviceForCall()) return; // mobile: để hành vi mặc định tel:111 chạy bình thường
      e.preventDefault(); // desktop: không có ứng dụng gọi -> chặn để tránh lỗi điều hướng
      if(call111Status) call111Status.textContent=''; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      call111Modal?.classList.add('open'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
    });
  });
  document.getElementById('closeCall111')?.addEventListener('click', ()=>call111Modal?.classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  document.getElementById('closeCall111Btn')?.addEventListener('click', ()=>call111Modal?.classList.remove('open')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  call111Modal?.addEventListener('click', e=>{ if(e.target===call111Modal) call111Modal.classList.remove('open'); }); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  document.getElementById('copyCall111Btn')?.addEventListener('click', async ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
    try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
      await navigator.clipboard.writeText('111'); // [Giải thích] Chờ thao tác bất đồng bộ hoàn tất trước khi đi tiếp.
      if(call111Status) call111Status.textContent='Đã sao chép số 111.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }catch(err){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      if(call111Status) call111Status.textContent='Không sao chép được, số cần gọi là 111.'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    }
  });
});

/* ============================================================
   RELATIONSHIP ANALYZER + SIMULATION
   ============================================================ */
/* Bọc trong DOMContentLoaded vì các modal (relationshipMenuModal, relationshipModal,
   simulationModal) nằm ở HTML phía dưới thẻ <script> này — nếu query ngay lúc script
   chạy thì các phần tử đó chưa tồn tại trong DOM, getElementById trả về null và mọi
   addEventListener bên dưới sẽ không bao giờ được gắn (đây là lý do bấm 💘 không có
   phản ứng gì). */
document.addEventListener('DOMContentLoaded', function(){ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
const relationshipBtn = document.getElementById('relationshipBtn'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const relationshipMenuModal = document.getElementById('relationshipMenuModal'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const closeRelationshipMenu = document.getElementById('closeRelationshipMenu'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const relMenuAnalyzeBtn = document.getElementById('relMenuAnalyzeBtn'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const relMenuSimulateBtn = document.getElementById('relMenuSimulateBtn'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const relationshipModal = document.getElementById('relationshipModal'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const closeRelationship = document.getElementById('closeRelationship'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
document.getElementById('closeSafetyOverlay')?.addEventListener('click',()=>{document.getElementById('safetyOverlay')?.classList.remove('show');document.getElementById('messageInput')?.focus();}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('closeSafetyBanner')?.addEventListener('click',()=>document.getElementById('safetyBanner')?.classList.remove('show')); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
document.getElementById('toggleBreathingBtn')?.addEventListener('click',()=>breathingRunning?stopBreathingWidget():startBreathingWidget()); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

const relationshipFile = document.getElementById('relationshipFile'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const relationshipCaption = document.getElementById('relationshipCaption'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const relationshipAnalyzeBtn = document.getElementById('relationshipAnalyzeBtn'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const relationshipResult = document.getElementById('relationshipResult'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const openSimulationBtn = document.getElementById('openSimulationBtn'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationModal = document.getElementById('simulationModal'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const closeSimulation = document.getElementById('closeSimulation'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationTarget = document.getElementById('simulationTarget'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationChat = document.getElementById('simulationChat'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationInput = document.getElementById('simulationInput'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationSend = document.getElementById('simulationSend'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationExit = document.getElementById('simulationExit'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationExitTop = document.getElementById('simulationExitTop'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
let lastRelationshipContext = ''; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.

function openModal(el){ el?.classList.add('open'); } // [Giải thích] Xử lý tác vụ ope\1 \2odal.
function closeModal(el){ el?.classList.remove('open'); } // [Giải thích] Xử lý tác vụ clos\1 \2odal.

/* 💘 -> mở menu chức năng quan hệ NGAY, không tự mở file picker */
relationshipBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  openModal(relationshipMenuModal); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
});
closeRelationshipMenu?.addEventListener('click',()=>closeModal(relationshipMenuModal)); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
relationshipMenuModal?.addEventListener('click', e=>{ if(e.target===relationshipMenuModal) closeModal(relationshipMenuModal); }); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

/* Chọn "📷 Phân tích đoạn chat" -> đóng menu, rồi mới mở file picker */
relMenuAnalyzeBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(window.__lastRewriteLocked) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  closeModal(relationshipMenuModal); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
  if(relationshipFile){ relationshipFile.value=''; relationshipFile.click(); } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
});

/* Chọn "🎭 Tập dượt tình huống" -> đóng menu, vào ngay chế độ simulation */
relMenuSimulateBtn?.addEventListener('click',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  if(window.__lastRewriteLocked) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  closeModal(relationshipMenuModal); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
  enterSimulationMode(); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
});

relationshipFile?.addEventListener('change',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const file=relationshipFile.files?.[0]; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  if(file){ openModal(relationshipModal); } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
});
closeRelationship?.addEventListener('click',()=>closeModal(relationshipModal)); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
openSimulationBtn?.addEventListener('click',()=>{ closeModal(relationshipModal); enterSimulationMode(); }); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
closeSimulation?.addEventListener('click',()=>exitSimulationMode()); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.

async function fileToDataUrl(file){ // [Giải thích] Đọc file ảnh thành Data URL để gửi lên API.
  return await new Promise((resolve,reject)=>{ // [Giải thích] Trả kết quả về nơi gọi hàm.
    const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=reject; r.readAsDataURL(file); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  });
}

async function layThachThucBaoMatAnh(){ // [Giải thích] Lấy challenge bảo mật từ backend trước khi gửi ảnh phân tích.
  const r=await authFetch(apiUrl('/api/security/challenge'),{method:'GET',cache:'no-store'}); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  if(!r.ok)throw new Error(d.detail||'Không tạo được phiên bảo mật ảnh.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(!d.challenge||!d.nonce)throw new Error('Phiên bảo mật ảnh không hợp lệ.'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  return d; // [Giải thích] Trả kết quả về nơi gọi hàm.
}
const KICH_THUOC_ẢNH_QUAN_HE_TOI_DA=4*1024*1024; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.

relationshipAnalyzeBtn?.addEventListener('click', async ()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  const file=relationshipFile?.files?.[0]; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  if(!file){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    relationshipResult.innerHTML='<div class="admin-status">Chọn ảnh chụp màn hình trước nha.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    openModal(relationshipModal); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }

  if(file.size > KICH_THUOC_ẢNH_QUAN_HE_TOI_DA){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    relationshipResult.innerHTML='<div class="admin-status">Ảnh hơi lớn rồi. Cậu chọn ảnh dưới 4 MB để Hân xử lý mượt hơn nha.</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    openModal(relationshipModal); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
    return; // [Giải thích] Kết thúc hàm tại đây.
  }

  relationshipAnalyzeBtn.disabled=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  relationshipResult.innerHTML='<div class="admin-status">Hân đang chuẩn bị phiên bảo mật và bóc tín hiệu từ đoạn chat... 🥺</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.

  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    // Đọc ảnh ở client trước; challenge được cấp ngay trước request POST
    // để TTL ngắn không ảnh hưởng trải nghiệm.
    const image_base64=await fileToDataUrl(file); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    const challenge=await layThachThucBaoMatAnh(); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    const requestTimestamp=String(Math.floor(Date.now()/1000)); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.

    const r=await authFetch(apiUrl('/api/relationship/analyze'),{ // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
      method:'POST', // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
      headers:{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
        'Content-Type':'application/json', // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
        'X-GH-Request-Timestamp':requestTimestamp, // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
        'X-GH-Request-Nonce':challenge.nonce, // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
        'X-GH-Request-Proof':challenge.challenge // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
      }, // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
      body:JSON.stringify({ // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
        image_base64, // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
        message:relationshipCaption.value.trim() // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
      }) // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
    });

    const d=await r.json().catch(()=>({})); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    if(!r.ok) throw new Error(d.detail||'Phân tích thất bại'); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

    lastRelationshipContext=JSON.stringify(d); // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
    const replies=Array.isArray(d.reply_options)?d.reply_options:[]; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    relationshipResult.innerHTML=`
      <div class="admin-status">
        <b>🧠 SIGNAL ENGINE — Subtext</b><br>
        <span>${String(d.signal||'').replaceAll('<','&lt;')}</span><br><br>
        ${(Array.isArray(d.subtext)?d.subtext:[]).map((x,i)=>`${i+1}. ${String(x).replaceAll('<','&lt;')}`).join('<br>')}<br><br>
        <b>📊 SCORING — 3 chỉ số</b><br>
        <b>Điểm thật lòng:</b> ${Number(d.sincerity_score)||0}/100<br>
        <b>Điểm hứng thú:</b> ${Number(d.interest_score)||0}/100<br>
        <b>Chỉ số Red Flag:</b> ${Number(d.red_flag_score)||0}/100<br><br>
        <b>✍️ REWRITE ENGINE — đúng 3 Option</b><br>
        <b>① Hài hước/Thả thính:</b> ${String(replies[0]||'').replaceAll('<','&lt;')}<br>
        <b>② Lạnh lùng/Giữ giá:</b> ${String(replies[1]||'').replaceAll('<','&lt;')}<br>
        <b>③ Thẳng thắn/Dứt điểm:</b> ${String(replies[2]||'').replaceAll('<','&lt;')}<br><br>
        <small>${String(d.caveat||'')}</small>
      </div>`; // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
  }catch(e){ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    relationshipResult.innerHTML='<div class="admin-status">Lỗi: '+String(e.message).replaceAll('<','&lt;')+'</div>'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  }finally{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    relationshipAnalyzeBtn.disabled=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  }
});

let simulationMode=false; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
const simulationBanner=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
simulationBanner.id='simulationBanner'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ phân tích quan hệ và mô phỏng.
simulationBanner.textContent='🎭 Đang giả lập hội thoại'; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
document.body.appendChild(simulationBanner); // [Giải thích] Thêm phần tử vào giao diện.

function enterSimulationMode(){ // [Giải thích] Bật chế độ mô phỏng tình huống quan hệ.
  simulationMode=true; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  document.body.classList.add('simulation-mode'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  const target=simulationTarget?.value.trim()||'người đó'; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  simulationBanner.textContent='🎭 Đang giả lập hội thoại với '+target; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  openModal(simulationModal); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
}
function exitSimulationMode(){ // [Giải thích] Thoát chế độ mô phỏng và khôi phục giao diện.
  simulationMode=false; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  document.body.classList.remove('simulation-mode'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  simulationChat.innerHTML=''; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  closeModal(simulationModal); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
}
function toggleSimulationMode(){ // [Giải thích] Xử lý phần phân tích quan hệ và mô phỏng tình huống của ứng dụng.
  if(simulationMode) exitSimulationMode(); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  else enterSimulationMode(); // [Giải thích] Xử lý trường hợp điều kiện phía trên không đúng.
}
function simAdd(role,text){ // [Giải thích] Xử lý tác vụ si\1 \2dd.
  const div=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  div.style.margin='7px 0'; // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.
  div.innerHTML='<b>'+role+':</b> '+String(text).replaceAll('<','&lt;'); // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  simulationChat.appendChild(div); simulationChat.scrollTop=simulationChat.scrollHeight; // [Giải thích] Thêm phần tử vào giao diện.
}
async function sendSimulation(){ // [Giải thích] Gửi tình huống mô phỏng tới backend và nhận phản hồi.
  const msg=simulationInput.value.trim(); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  if(!msg) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  if(msg==='/exit'){ exitSimulationMode(); return; } // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
  const target=simulationTarget.value.trim()||'người đó'; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
  simulationBanner.textContent='🎭 Đang giả lập hội thoại với '+target; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
  simAdd('Cậu',msg); simulationInput.value=''; simulationSend.disabled=true; // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
  try{ // [Giải thích] Bắt đầu khối xử lý có thể phát sinh lỗi.
    const r=await authFetch(apiUrl('/api/simulation'),{ // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
      method:'POST', headers:{'Content-Type':'application/json'}, // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
      body:JSON.stringify({target_name:target,user_message:msg,context:lastRelationshipContext}) // [Giải thích] Chuyển dữ liệu JavaScript thành chuỗi JSON để lưu/gửi.
    });
    const contentType = (r.headers.get('content-type') || '').toLowerCase(); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    const bodyText = await r.text(); // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    let d = {}; // [Giải thích] Khai báo dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    if(contentType.includes('application/json')){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      try{ d = JSON.parse(bodyText || '{}'); } // [Giải thích] Chuyển chuỗi JSON thành dữ liệu JavaScript.
      catch(_){ d = {}; } // [Giải thích] Xử lý lỗi để ứng dụng không dừng đột ngột.
    }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
      d = {detail: bodyText}; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ phân tích quan hệ và mô phỏng.
    }
    if(!r.ok) throw new Error(d.detail || ('HTTP '+r.status)); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    simAdd(target,d.reply||'...'); // [Giải thích] Bước xử lý trong phần phân tích quan hệ và mô phỏng.
  }catch(e){simAdd('Hệ thống','Lỗi: '+e.message)} // [Giải thích] Kết thúc khối xử lý hiện tại.
  finally{simulationSend.disabled=false;} // [Giải thích] Chạy phần dọn dẹp dù thao tác trước thành công hay thất bại.
}
simulationSend?.addEventListener('click',sendSimulation); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
simulationExit?.addEventListener('click',exitSimulationMode); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
simulationExitTop?.addEventListener('click',exitSimulationMode); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
simulationInput?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendSimulation();}}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
// Bấm lại nút 🎭 ngoài khung chat sẽ toggle nếu nút tồn tại.
window.toggleSimulationMode=toggleSimulationMode; // [Giải thích] Đưa hàm/trạng thái lên window để phần khác của ứng dụng dùng.
}); // hết DOMContentLoaded (RELATIONSHIP ANALYZER + SIMULATION)

/* ============================================================
   HAN COMPACT SETTINGS ACCORDION
   Toàn bộ Cài đặt dùng cùng pattern với phần Trợ giúp:
   mỗi nhóm là 1 hàng gọn, bấm để mở; chỉ 1 nhóm mở tại một thời điểm.
   Không thay đổi logic/settings IDs hiện có — chỉ di chuyển DOM + style.
   ============================================================ */
(function initHanCompactSettingsAccordion(){ // [Giải thích] Xử lý tác vụ ini\1 \2a\1 \2ompac\1 \2etting\1 \2ccordion.
  const STYLE_ID='han-compact-settings-style-v1'; // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.

  function injectStyle(){ // [Giải thích] Tạo và gắn CSS bổ sung cho giao diện cài đặt.
    if(document.getElementById(STYLE_ID)) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const style=document.createElement('style'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    style.id=STYLE_ID; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
    style.textContent=`
      /* Container theo đúng tinh thần .help-section */
      #settingsModal .han-settings-accordion{
        display:block;
      }
      #settingsModal .settings-help-section{
        border:1px solid var(--border);
        border-radius:15px;
        margin-top:10px;
        overflow:hidden;
        background:rgba(255,255,255,.36);
      }
      #settingsModal .settings-help-section > summary{
        cursor:pointer;
        list-style:none;
        padding:13px 14px;
        font-weight:800;
        font-size:max(14px,calc(13px*var(--fs-scale,1.35)));
        min-height:48px;
        display:flex;
        align-items:center;
        gap:10px;
        box-sizing:border-box;
        user-select:none;
      }
      #settingsModal .settings-help-section > summary::-webkit-details-marker{display:none}
      #settingsModal .settings-help-section > summary::after{
        content:'›';
        margin-left:auto;
        color:var(--muted);
        font-size:max(14px,calc(20px*var(--fs-scale,1.35)));
        line-height:12px;
        transition:transform .18s ease;
        flex:0 0 auto;
      }
      #settingsModal .settings-help-section[open] > summary::after{transform:rotate(90deg)}
      #settingsModal .settings-help-section[open] > summary{
        background:rgba(255,255,255,.22);
      }
      #settingsModal .settings-help-summary-main{
        min-width:0;
        overflow-wrap:anywhere;
      }
      #settingsModal .settings-help-summary-note{
        margin-left:auto;
        color:var(--muted);
        font-size:max(12px,calc(9px*var(--fs-scale,1.35)));
        font-weight:700;
        white-space:nowrap;
        opacity:.9;
      }
      #settingsModal .settings-help-body{
        padding:0 14px 14px;
      }
      #settingsModal .settings-help-body > .settings-section{
        margin:0;
        padding:14px 0 0;
        border-top:0;
        background:transparent;
        box-shadow:none;
      }
      #settingsModal .settings-help-body .settings-section-head{
        display:block;
      }
      #settingsModal .settings-help-body .section-label{
        display:none;
      }
      #settingsModal .settings-help-body .settings-section-note{
        margin:0 0 12px;
      }
      #settingsModal .settings-help-body .theme-grid,
      #settingsModal .settings-help-body .display-setting-block,
      #settingsModal .settings-help-body .notification-grid,
      #settingsModal .settings-help-body .custom-notification-box{
        margin-top:0;
      }
      #settingsModal .settings-help-layer-body{
        padding:0 14px 14px;
      }
      #settingsModal .settings-help-layer-body .han-layer-stack{
        padding:14px 0 0;
        margin:0;
        display:grid;
        grid-template-columns:1fr;
        gap:8px;
      }
      #settingsModal .settings-help-layer-body .han-layer-card{
        min-height:unset;
        padding:11px 12px;
      }
      #settingsModal .settings-help-layer-body .han-layer-card small{
        line-height:1.35;
      }
      #settingsModal .settings-help-section[data-section-key="personaSettingsSection"] .persona-groups{
        max-height:520px;
        overflow:auto;
        padding-right:3px;
      }
      @media(max-width:700px){
        #settingsModal .settings-help-summary-note{display:none}
        #settingsModal .settings-help-section > summary{min-height:46px}
        #settingsModal .settings-help-body{padding:0 12px 12px}
        #settingsModal .settings-help-layer-body{padding:0 12px 12px}
      }
    `; // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
    document.head.appendChild(style); // [Giải thích] Thêm phần tử vào giao diện.
  }

  function makeSummary(title, note=''){ // [Giải thích] Xử lý tác vụ mak\1 \2ummary.
    const summary=document.createElement('summary'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    const main=document.createElement('span'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    main.className='settings-help-summary-main'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
    main.textContent=title; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
    summary.appendChild(main); // [Giải thích] Thêm phần tử vào giao diện.
    if(note){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const n=document.createElement('span'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
      n.className='settings-help-summary-note'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
      n.textContent=note; // [Giải thích] Cập nhật nội dung/giá trị hiển thị trên giao diện.
      summary.appendChild(n); // [Giải thích] Thêm phần tử vào giao diện.
    }
    return summary; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }

  function createDetails(title, note='', key=''){ // [Giải thích] Tạo một mục accordion có thể mở/đóng.
    const details=document.createElement('details'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    details.className='help-section settings-help-section'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
    if(key) details.dataset.sectionKey=key; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    details.appendChild(makeSummary(title,note)); // [Giải thích] Thêm phần tử vào giao diện.
    return details; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }

  function deriveSectionTitle(section){ // [Giải thích] Lấy tiêu đề phù hợp cho từng nhóm cài đặt.
    const explicit={ // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
      personaSettingsSection:'🎭 TÍNH CÁCH HÂN', // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
      addressingSettingsSection:'🗣️ XƯNG HÔ', // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
      displaySettingsSection:'🖥️ HIỂN THỊ', // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
      learningOptInSettingsSection:'🧠 HỌC TẬP', // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
      voiceOutputSettingsSection:'🔊 ÂM THANH', // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
      skinSettingsSection:'🎭 SKIN BIỂU CẢM', // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
      notificationSettingsSection:'🔔 CÀI ĐẶT THÔNG BÁO' // [Giải thích] Bước xử lý trong phần bố cục cài đặt.
    };
    if(section.id && explicit[section.id]) return explicit[section.id]; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const label=section.querySelector('.section-label'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    const value=label?.textContent?.trim(); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    return value || '⚙️ Cài đặt khác'; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }

  function deriveSectionNote(section){ // [Giải thích] Lấy mô tả ngắn cho từng nhóm cài đặt.
    const note=section.querySelector('.settings-section-note')?.textContent?.trim(); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    if(note) return note.length>70 ? note.slice(0,67)+'…' : note; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    const id=section.id||''; // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    if(id==='personaSettingsSection') return '21 phong cách'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(id==='skinSettingsSection') return 'Video biểu cảm'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(id==='notificationSettingsSection') return 'Nhắc theo giờ'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(id==='voiceOutputSettingsSection') return 'TTS'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    if(id==='learningOptInSettingsSection') return 'Learning opt-in'; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    return ''; // [Giải thích] Trả kết quả về nơi gọi hàm.
  }

  function closeSiblings(current, root){ // [Giải thích] Đóng các mục accordion khác để giao diện gọn hơn.
    root.querySelectorAll(':scope > .settings-help-section[open]').forEach(item=>{ // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
      if(item!==current) item.open=false; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    });
  }

  function build(){ // [Giải thích] Dựng lại bố cục cài đặt theo dạng các nhóm có thể mở/đóng.
    const modal=document.getElementById('settingsModal'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    const card=modal?.querySelector('.modal-card'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    if(!modal || !card || card.dataset.compactSettingsReady==='1') return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

    injectStyle(); // [Giải thích] Bước xử lý trong phần bố cục cài đặt.

    const layerStack=card.querySelector(':scope > .han-layer-stack'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    const sections=[...card.querySelectorAll(':scope > .settings-section')]; // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    const footer=card.querySelector(':scope > .settings-footer'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    if(!layerStack && !sections.length) return; // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.

    const oldNodes=[...(layerStack?[layerStack]:[]),...sections]; // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    oldNodes.forEach(node=>node.remove()); // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.

    const accordion=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
    accordion.className='han-settings-accordion'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
    accordion.setAttribute('aria-label','Các nhóm cài đặt của Hân'); // [Giải thích] Cập nhật trạng thái hiển thị hoặc thuộc tính giao diện.

    if(layerStack){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      const details=createDetails('🧩 KIẾN TRÚC HÂN','3 lớp cốt lõi'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
      const body=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
      body.className='settings-help-layer-body'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
      body.appendChild(layerStack); // [Giải thích] Thêm phần tử vào giao diện.
      details.appendChild(body); // [Giải thích] Thêm phần tử vào giao diện.
      accordion.appendChild(details); // [Giải thích] Thêm phần tử vào giao diện.
    }

    sections.forEach(section=>{ // [Giải thích] Duyệt lần lượt các phần tử trong danh sách.
      const details=createDetails(deriveSectionTitle(section),deriveSectionNote(section),section.id||''); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
      const body=document.createElement('div'); // [Giải thích] Khai báo dữ liệu phục vụ bố cục cài đặt.
      body.className='settings-help-body'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
      body.appendChild(section); // [Giải thích] Thêm phần tử vào giao diện.
      details.appendChild(body); // [Giải thích] Thêm phần tử vào giao diện.
      accordion.appendChild(details); // [Giải thích] Thêm phần tử vào giao diện.
    });

    accordion.querySelectorAll(':scope > .settings-help-section').forEach(details=>{ // [Giải thích] Tìm phần tử HTML để đọc dữ liệu hoặc cập nhật giao diện.
      details.addEventListener('toggle',()=>{ // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
        if(details.open) closeSiblings(details,accordion); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
      });
    });

    if(footer) card.insertBefore(accordion,footer); // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    else card.appendChild(accordion); // [Giải thích] Xử lý trường hợp điều kiện phía trên không đúng.

    card.dataset.compactSettingsReady='1'; // [Giải thích] Cập nhật trạng thái hoặc dữ liệu phục vụ bố cục cài đặt.
  }

  if(document.readyState==='loading'){ // [Giải thích] Kiểm tra điều kiện trước khi chạy nhánh xử lý.
    document.addEventListener('DOMContentLoaded',()=>setTimeout(build,0),{once:true}); // [Giải thích] Gắn sự kiện để phản hồi thao tác của người dùng hoặc trình duyệt.
  }else{ // [Giải thích] Mở khối xử lý cho nhánh/hàm hiện tại.
    setTimeout(build,0); // [Giải thích] Lên lịch thực hiện tác vụ sau một khoảng thời gian.
  }
})();

/* ============================================================
   ĐỢT 3 — TÁCH GỌN HÂN AI, CHẾ ĐỘ GIA SƯ / TÂM SỰ & CÀI ĐẶT CÁ NHÂN
   Chỉ thêm khối điều khiển cục bộ, giữ nguyên 100% logic cũ.
   ============================================================ */
(function initHanDot3Controls(){
  const SYSTEM_SOUND_KEY = 'han_system_sound_v1';
  const LOW_POWER_KEY = 'han_low_power_mode_v1';

  // 1. Chuyển nhanh 2 chế độ AI: Gia sư (gia_su) <-> Tâm sự (thau_cam)
  function resolveAiQuickMode(personaId){
    return String(personaId||'') === 'thau_cam' ? 'thau_cam' : 'gia_su';
  }
  function syncAiQuickModeUi(){
    const current = getSelectedPersona21();
    const activeMode = resolveAiQuickMode(current && current.id);
    document.querySelectorAll('[data-ai-mode]').forEach(btn=>{
      const on = btn.getAttribute('data-ai-mode') === activeMode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const sub = document.getElementById('brandSubtitle');
    if(sub){
      sub.textContent = activeMode === 'thau_cam'
        ? 'Chế độ Tâm sự · Lắng nghe ấm áp'
        : 'Chế độ Gia sư · Hỏi bài ngắn gọn, dễ hiểu';
    }
    const inp = document.getElementById('input');
    if(inp){
      inp.placeholder = activeMode === 'thau_cam'
        ? 'Kể Hân nghe chuyện hôm nay của cậu nhé...'
        : 'Hỏi bài ngắn gọn, gửi đề hoặc chỗ cậu đang vướng...';
    }
  }
  function bindAiQuickMode(){
    const saved = localStorage.getItem(HAN_PERSONA_KEY);
    if(saved !== 'gia_su' && saved !== 'thau_cam'){
      setSelectedPersona21('gia_su');
    }
    document.querySelectorAll('[data-ai-mode]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const mode = btn.getAttribute('data-ai-mode') === 'thau_cam' ? 'thau_cam' : 'gia_su';
        const p = setSelectedPersona21(mode);
        syncAiQuickModeUi();
        showToast(mode === 'thau_cam' ? '🤍 Đã chuyển sang chế độ Tâm sự' : '📚 Đã chuyển sang chế độ Gia sư');
        return p;
      });
    });
    window.addEventListener('han:persona-change', syncAiQuickModeUi);
    syncAiQuickModeUi();
  }

  // 2. Xóa lịch sử chat (trong Cài đặt AI tối giản)
  async function clearAllChatHistory(){
    if(!confirm('Xóa toàn bộ lịch sử trò chuyện của cậu với Hân?')) return;
    const btn = document.getElementById('clearChatHistoryBtn');
    if(btn) btn.disabled = true;
    try{
      if(authUser?.username){
        try{
          const data = await conversationsFetch('/api/conversations');
          const rows = Array.isArray(data?.conversations) ? data.conversations : [];
          for(const item of rows){
            if(item?.id != null){
              await conversationsFetch('/api/conversations/'+encodeURIComponent(item.id), {method:'DELETE'}).catch(()=>{});
            }
          }
        }catch(err){
          console.warn('[Hân AI] Lỗi xóa danh sách hội thoại trên server:', err);
        }
      }
      await resetChat();
      if(document.getElementById('historyList')) document.getElementById('historyList').innerHTML='<p class="project-copy">Chưa có cuộc trò chuyện nào được lưu.</p>';
      settingsModal?.classList.remove('open');
      showToast('Đã xóa toàn bộ lịch sử chat');
    }finally{
      if(btn) btn.disabled = false;
    }
  }

  // 3. Cài đặt chung ở tab Cá nhân: Âm thanh hệ thống & Chế độ máy yếu
  function applySystemSound(enabled, announce=false){
    const on = enabled !== false;
    window.__hanSystemSoundEnabled = on;
    document.body.dataset.systemSound = on ? 'on' : 'off';
    try{ localStorage.setItem(SYSTEM_SOUND_KEY, on ? '1' : '0'); }catch(_){}
    const toggle = document.getElementById('systemSoundToggle');
    if(toggle) toggle.checked = on;
    document.querySelectorAll('audio[data-system-sound], video[data-system-sound]').forEach(el=>{ el.muted = !on; });
    try{ window.dispatchEvent(new CustomEvent('han:system-sound', {detail:{enabled:on}})); }catch(_){}
    if(announce) showToast(on ? 'Đã bật âm thanh hệ thống' : 'Đã tắt âm thanh hệ thống');
  }
  function applyLowPowerMode(enabled, announce=false){
    const on = !!enabled;
    window.__hanLowPowerMode = on;
    document.body.classList.toggle('han-low-power', on);
    document.body.dataset.lowPower = on ? '1' : '0';
    try{ localStorage.setItem(LOW_POWER_KEY, on ? '1' : '0'); }catch(_){}
    const toggle = document.getElementById('lowPowerModeToggle');
    if(toggle) toggle.checked = on;
    try{ window.dispatchEvent(new CustomEvent('han:low-power', {detail:{enabled:on}})); }catch(_){}
    if(announce) showToast(on ? 'Đã bật chế độ máy yếu' : 'Đã tắt chế độ máy yếu');
  }

  // 4. Đồng bộ tài khoản sang tab Cá nhân + dự phòng nút Hồ sơ / Trợ giúp / Đăng xuất nếu tai_khoan.js chưa nạp
  function syncLegacyProfileMirrors(){
    const nameEl = document.getElementById('accountMenuDisplayName');
    const userEl = document.getElementById('accountMenuUsername');
    if(authUser?.username){
      const disp = authUser.display_name || authUser.name || authUser.username;
      if(nameEl && (!nameEl.textContent || nameEl.textContent==='Tài khoản')) nameEl.textContent = disp;
      if(userEl && (!userEl.textContent || userEl.textContent==='@username')) userEl.textContent = '@'+authUser.username;
    }
    const meName = document.getElementById('shellMeName');
    const meUser = document.getElementById('shellMeUser');
    if(!authUser) return; // Khách: để app_shell.js hiển thị "Khách · Học thử".
    if(meName && nameEl?.textContent) meName.textContent = nameEl.textContent;
    if(meUser && userEl?.textContent) meUser.textContent = userEl.textContent;
  }

  function bindPersonalTabBridges(){
    document.getElementById('clearChatHistoryBtn')?.addEventListener('click', ()=>{ void clearAllChatHistory(); });
    document.getElementById('systemSoundToggle')?.addEventListener('change', e=>applySystemSound(e.target.checked, true));
    document.getElementById('lowPowerModeToggle')?.addEventListener('change', e=>applyLowPowerMode(e.target.checked, true));

    const savedSound = localStorage.getItem(SYSTEM_SOUND_KEY);
    applySystemSound(savedSound === null ? true : savedSound !== '0', false);
    applyLowPowerMode(localStorage.getItem(LOW_POWER_KEY) === '1', false);

    // Trợ giúp
    document.getElementById('accountMenuHelpBtn')?.addEventListener('click', ()=>{
      document.getElementById('aboutModal')?.classList.add('open');
    });
    // Hồ sơ (dự phòng an toàn: nếu tai_khoan.js không bắt thì vẫn mở #profileModal mượt mà)
    const profModal = document.getElementById('profileModal');
    document.getElementById('accountMenuProfileBtn')?.addEventListener('click', ()=>{
      if(authUser?.username){
        const uEl = document.getElementById('profileUsername');
        const dEl = document.getElementById('profileDisplayName');
        if(uEl) uEl.textContent = '@'+authUser.username;
        if(dEl && !dEl.value) dEl.value = authUser.display_name || authUser.username;
      }
      profModal?.classList.add('open');
    });
    document.getElementById('closeProfile')?.addEventListener('click', ()=>profModal?.classList.remove('open'));
    profModal?.addEventListener('click', e=>{ if(e.target===profModal) profModal.classList.remove('open'); });

    // Đăng xuất (dự phòng nếu tai_khoan.js chưa gắn listener riêng trên #accountMenuLogoutBtn)
    document.getElementById('accountMenuLogoutBtn')?.addEventListener('click', async()=>{
      if(!getAuthToken() && !authUser) return;
      try{ await authFetch(apiUrl('/api/auth/logout'), {method:'POST'}); }catch(_){}
      clearAuthSession();
      showToast('Đã đăng xuất khỏi Hân');
    });

    window.addEventListener('han:account:changed', syncLegacyProfileMirrors);
    window.addEventListener('han:shell:tab', syncLegacyProfileMirrors);
    syncLegacyProfileMirrors();
  }

  function bootDot3(){
    bindAiQuickMode();
    bindPersonalTabBridges();
    applyTheme(localStorage.getItem(THEME_KEY)||'default');
  }

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', bootDot3, {once:true});
  else bootDot3();
})();
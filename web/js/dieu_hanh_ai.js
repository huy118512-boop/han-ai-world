/* Nhiệm vụ: dựng tab điều hành từ metadata server đã xác thực.
 * Đầu vào: API admin; đầu ra: thẻ model, context shaper, pipeline và số đo.
 * Không đọc chat riêng, không probe LLM, không giữ API key.
 * Dùng: tải sau quan_tri.js trên /admin; preview có nhãn dữ liệu giả riêng.
 */
(() => { // Gói biến để không đụng giao diện quản trị hiện hữu.
  "use strict"; // Không tạo biến toàn cục khi gõ nhầm.
  const preview = window.HanAdminPreview || null; // Chỉ file preview khai báo mô phỏng; bản production không khai báo nó.
  const state = {snapshot:null,pending:null,userPending:null,userPendingOwner:null,userMessage:"",resetPending:false,saving:false,draft:null,revision:null,dirty:false,dialog:null,username:null,activity:null,selected:null,timer:null,live:false}; // Chỉ giữ metadata và trạng thái UI nhỏ.
  const $ = id => document.getElementById(id); // Tra phần tử trong DOM đã dựng.
  const roles = {chat_main:"Trả lời chính: câu kiến thức, học tập, suy luận",chat_small:"Trả lời nhanh: chào hỏi, tâm sự ngắn",router:"Phân loại câu dễ hay khó (không trả lời học sinh)",vision:"Xem ảnh từ camera (chính)",vision_fallback:"Xem ảnh từ camera (dự phòng)",speech_to_text:"Nghe giọng nói và chuyển thành chữ",web_search:"Tìm web (Groq browser_search)",safeguard:"An toàn lớp 2: đọc lại tin nhắn, chỉ nâng mức cảnh báo",gemini_flash:"Tìm web bằng Google Search và dự phòng khi Groq lỗi",gemini_live:"Nói chuyện bằng giọng trong Vườn 2D"}; // Vai trò thật do main đăng ký; viết bằng lời thường để admin không phải đoán.
  const steps = {safety:"Đánh giá an toàn",routing:"Chọn tuyến xử lý",retrieval:"Truy xuất RAG",generation:"Sinh câu trả lời",verification:"Kiểm chứng RAG",delivery:"Chốt phản hồi"}; // Sáu bước không đồng nghĩa sáu model.
  const errors = {request_size:"Payload quá lớn",context:"Vượt context",auth:"Lỗi quyền / key",organization:"Quyền tổ chức",rate_limit:"Giới hạn quota",timeout:"Quá thời gian chờ",connection:"Lỗi kết nối",server:"Lỗi provider",configuration:"Kiểm tra cấu hình",busy:"Hết chỗ xử lý",circuit:"Provider đang nghỉ",cancelled:"Lượt gọi bị hủy"}; // Timeout không tự mang mã HTTP 504.
  const sessions = {running:"Đang xử lý",completed:"Hoàn tất",fallback:"Dự phòng",error:"Có lỗi",cancelled:"Đã ngắt"}; // Không gọi fallback là model thành công.
  const httpErrors = {409:"Phiên bản đã thay đổi. Tải lại và xem cấu hình mới trước khi lưu.",401:"Cần đăng nhập quản trị.",403:"Tài khoản không có quyền quản trị.",404:"Chưa có API điều hành. Cần ghép cả backend.",422:"Cấu hình không hợp lệ hoặc chưa thể lưu.",503:"Chưa lưu được cấu hình; bản đang dùng vẫn được giữ."}; // Không đưa raw body vào giao diện.
  const number = x => typeof x === "number" && Number.isFinite(x) ? x.toLocaleString("vi-VN",{maximumFractionDigits:1}) : "—"; // Null không bị đổi thành 0.
  const ms = x => typeof x === "number" ? (x>=1000 ? number(x/1000)+" s" : number(x)+" ms") : "Chưa đo"; // Chỉ đổi đơn vị của số thật.
  const clock = x => typeof x === "number" ? new Date(x*1000).toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit",second:"2-digit"}) : "Chưa quan sát"; // API gửi epoch giây.

  function el(tag,cls,text) { // Dùng textContent để dữ liệu API không thành HTML thực thi.
    const item = document.createElement(tag); // Không cần thư viện nặng.
    if (cls) item.className = cls; // Các tên lớp đến từ source đã kiểm tra.
    if (text !== undefined && text !== null) item.textContent = String(text); // Trình duyệt tự escape dữ liệu.
    return item; // Caller đặt phần tử vào đúng vùng.
  } // Kết thúc helper DOM.
  function add(parent,...items) { // Gom các cập nhật DOM theo khối có ý nghĩa.
    items.filter(Boolean).forEach(item=>parent.appendChild(item)); // Không gắn các node thiếu.
    return parent; // Cho phép ghép các khối nhỏ dễ đọc.
  } // Kết thúc helper ghép.
  function button(text,callback,cls="") { // Nút không tự submit form cũ.
    const item = el("button","hc-button "+cls,text); // Giữ kiểu trình bày thống nhất.
    item.type = "button"; // Không tạo thao tác ghi ngoài ý muốn.
    if (callback) item.addEventListener("click",callback); // Chỉ gắn một listener lúc tạo.
    return item; // Không tự bấm nút hoặc gọi API.
  } // Kết thúc helper nút.
  function pill(text,tone="muted") { // Trạng thái dùng chữ và màu cùng nhau.
    return add(el("span","hc-pill "+tone),el("i","hc-dot"),el("span","",text)); // Đèn không thay nhãn chữ.
  } // Kết thúc helper nhãn.
  function heading(eyebrow,title,subtitle) { // Mỗi vùng có nhiệm vụ và phạm vi rõ.
    return add(el("div"),el("p","hc-eyebrow",eyebrow),el("h3","hc-title",title),subtitle ? el("p","hc-subtitle",subtitle) : null); // Giải thích nằm cạnh số liệu.
  } // Kết thúc tiêu đề.
  function metric(label,value,note) { // Số liệu luôn kèm đơn vị hoặc giới hạn.
    return add(el("div","hc-metric"),el("div","hc-metric-label",label),el("div","hc-metric-value",value),el("div","hc-metric-note",note)); // Không suy ra năng lực 80 người từ vài lượt.
  } // Kết thúc thẻ chỉ số.
  function status(message,tone="") { // Không dùng ô JSON cũ làm trạng thái model.
    const host = $("hc-status"); // Vùng aria-live riêng cho thao tác điều hành.
    if (host) {host.textContent=message;host.className="hc-status "+tone;} // Không chèn thông báo bằng HTML.
  } // Kết thúc báo trạng thái.
  async function api(path,body) { // Chỉ endpoint cùng origin, không nhận URL ngoài từ client.
    if (preview) return preview.request(path,body); // Mô phỏng không gọi Render hoặc LLM.
    const headers = {"Content-Type":"application/json"}; // Chỉ JSON metadata/cấu hình nhỏ.
    const token = localStorage.getItem("giaHanAdminToken") || ""; // Phiên admin hiện hữu, không phải API key AI.
    const key = $("key")?.value.trim() || ""; // Giữ phương án đăng nhập admin dự phòng.
    if (token) headers.Authorization="Bearer "+token; // Quyền thực vẫn do server xác nhận.
    else if (key) headers["X-Admin-Key"]=key; // Không đặt key vào URL hoặc log.
    const controller = new AbortController(); // Request điều hành có hạn chờ.
    const timer = setTimeout(()=>controller.abort(),8000); // Không để UI chờ vô hạn.
    try { // Không retry POST cấu hình/reset nếu chưa biết server đã ghi hay chưa.
      const response = await fetch(path,{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined,cache:"no-store",credentials:"same-origin",signal:controller.signal}); // Chỉ một request cho một thao tác.
      if (!response.ok) {const error=new Error(httpErrors[response.status]||"Chưa lấy được metadata điều hành.");error.status=response.status;throw error;} // Không phản chiếu raw body.
      return await response.json(); // Backend đã lọc trường theo danh sách cho phép.
    } finally {clearTimeout(timer);} // Dọn timer cả khi lỗi/abort.
  } // Kết thúc helper mạng.

  function renderMetrics(data) { // Cập nhật vùng nhỏ, không dựng lại toàn trang.
    const m=data.metrics||{},r=data.resources||{}; // Thiếu dữ liệu không tự đoán số.
    const ratio=m.completed ? Math.round(m.fallbacks/m.completed*100)+"%" : "—"; // Chỉ tính khi có mẫu.
    const cpu=typeof r.cpu_one_core_percent==="number" ? number(r.cpu_one_core_percent)+"%" : "chưa có mẫu"; // Mẫu CPU đầu chưa có khoảng đo.
    $("hc-metrics").replaceChildren(metric("LƯỢT ĐANG XỬ LÝ",number(m.active),"Trong tiến trình hiện tại"),metric("P95 THỜI GIAN CHAT",ms(m.p95_ms),number(m.completed)+" lượt · gồm cả dự phòng"),metric("TỶ LỆ DỰ PHÒNG",ratio,number(m.fallbacks)+" lượt · đọc cùng độ trễ"),metric("RAM TIẾN TRÌNH",typeof r.rss_mib==="number"?number(r.rss_mib)+" MiB":"Chưa đo","CPU một lõi: "+cpu)); // Đây không phải tổng RAM dịch vụ Render.
  } // Kết thúc chỉ số chính.
  function modelName(id) { // Tên gọn, thống nhất; ID đầy đủ vẫn hiện dưới thẻ.
    const names={"openai/gpt-oss-120b":"GPT-OSS 120B","openai/gpt-oss-20b":"GPT-OSS 20B","openai/gpt-oss-safeguard-20b":"GPT-OSS Safeguard 20B","qwen/qwen3.8-27b":"Qwen 3.8 27B","qwen/qwen3.6-27b":"Qwen 3.6 27B","whisper-large-v3-turbo":"Whisper Large v3 Turbo","whisper-large-v3":"Whisper Large v3","gemini-3.8-flash":"Gemini 3.8 Flash","gemini-3.8-live":"Gemini 3.8 Live"};
    if (!id) return "Chưa xác định ID";
    if (names[id]) return names[id];
    const tail=String(id).split("/").pop().replace(/[-_]+/g," ").trim(); // Model mới: bỏ tiền tố nhà cung cấp, đổi gạch nối thành khoảng trắng.
    return tail.charAt(0).toUpperCase()+tail.slice(1);
  } // Kết thúc tên model.
  function legend() { // Chú thích cách đọc trạng thái, gập sẵn cho gọn.
    const box=el("details","hc-legend");
    box.style.cssText="margin:6px 0 12px;font-size:12.5px;line-height:1.6";
    const head=el("summary","","Cách đọc bảng này");head.style.cssText="cursor:pointer;font-weight:700";
    add(box,head);
    [["Chưa quan sát","Từ lúc bật server chưa có lượt nào gọi model này. Đây không phải lỗi."],
     ["Lần gần nhất tốt","Lượt gọi gần nhất thành công."],
     ["HTTP … · tên lỗi","Lượt gọi gần nhất bị lỗi (ví dụ hết hạn mức, quá thời gian chờ, sai khóa). Xem tên lỗi để biết cách xử lý."],
     ["Số liệu đã cũ","Lần gọi gần nhất đã lâu nên chưa chắc model còn hoạt động."],
     ["Chưa cấu hình","Thiếu khóa API hoặc tên model trong .env."],
     ["Độ trễ / Số lần gọi","Tính từ lúc bật server, khởi động lại thì về 0. Chỉ tính các lần gọi thật."]
    ].forEach(([term,text])=>{const row=el("div");add(row,el("strong","",term+": "),document.createTextNode(text));add(box,row);});
    return box;
  } // Kết thúc chú thích.
  function health(model) { // Có cấu hình và đã gọi thành công là hai trạng thái khác nhau.
    if (model.active_calls>0) return ["Đang xử lý · "+number(model.active_calls),"warn"]; // Có call thật đang chờ không đồng nghĩa provider đã trả thành công.
    if (!model.configured) return ["Chưa cấu hình","muted"]; // Không tô online khi thiếu cấu hình.
    if (!model.last_observed_at) return ["Chưa quan sát","muted"]; // Không probe LLM chỉ để có đèn xanh.
    if (model.stale) return ["Số liệu đã cũ","warn"]; // Lần thành công cũ không chứng minh kết nối hiện tại.
    if (model.last_result==="success") return ["Lần gần nhất tốt","good"]; // Gắn với thời điểm quan sát cụ thể.
    const text=(model.last_http_status?"HTTP "+model.last_http_status+" · ":"")+(errors[model.last_error]||"Có lỗi"); // Chỉ mã HTTP thật từ SDK.
    return [text,model.last_error==="cancelled"?"warn":"bad"]; // Hủy cục bộ không đồng nghĩa provider sập.
  } // Kết thúc sức khỏe model.
  function setMode(value) { // Nút trên thẻ chỉ chuẩn bị bản nháp.
    $("hc-mode").value=value;state.dirty=true; // Không áp cấu hình vào server khi chưa lưu.
    status("Đã chọn bản nháp. Bấm Lưu cấu hình để áp dụng ở lượt mới."); // Giữ thay đổi có thể xem xét.
    $("hc-save").focus(); // Bàn phím đi tới hành động cuối.
  } // Kết thúc đổi bản nháp.
  function renderModels(models) { // Mỗi ID khác nhau có một thẻ, không ép đúng bốn thẻ.
    const host=$("hc-models");host.replaceChildren(); // Thẻ cũ cùng listener được thu hồi.
    models.forEach(model=>{ // Một Qwen có thể dùng cho router và vision.
      const [text,tone]=health(model),card=el("article","hc-model"); // Trạng thái chỉ từ quan sát.
      const icon=model.provider==="gemini"?"G":model.roles?.includes("speech_to_text")?"≈":"✦"; // Icon chữ nhẹ, không tải ảnh ngoài.
      add(card,add(el("div","hc-model-top"),el("span","hc-model-icon",icon),pill(text,tone))); // Chữ đầy đủ đi cùng đèn.
      add(card,el("h4","hc-model-name",modelName(model.model)),el("div","hc-model-id",(model.provider==="gemini"?"Google Gemini":"Groq")+" · "+model.model),el("div","hc-model-role",(model.roles||[]).map(role=>roles[role]||role).join(" · "))); // Hiện đúng vai trò code.
      const latency=add(el("div"),el("span","","ĐỘ TRỄ LẦN GỌI GẦN NHẤT"),el("strong","",ms(model.last_latency_ms)));latency.title="Thời gian model trả lời ở lần gọi gần nhất. Chưa đo = chưa có lượt nào từ lúc bật server."; // Không có usage/latency thì ghi chưa đo.
      const count=add(el("div"),el("span","","SỐ LẦN GỌI / LỖI"),el("strong","",number(model.calls)+" / "+number(model.failures)));count.title="Tính từ lúc bật server (khởi động lại thì về 0)."; // Call sinh/chấm/retry được đếm riêng.
      add(card,add(el("div","hc-model-data"),latency,count),el("div","hc-model-observed",model.last_observed_at?"Lần gọi gần nhất lúc "+clock(model.last_observed_at):"Chưa có lượt gọi nào từ lúc bật server")); // Thời điểm giải thích tuổi đèn.
      if (model.roles?.includes("chat_main")) add(card,button("↓ Cho chat thường dùng model nhỏ (nhanh hơn)",()=>setMode("small"),"hc-model-action")); // Không hạ model grade/SOS.
      if (model.roles?.includes("chat_small")) add(card,button("↗ Cho chat thường dùng model chính (chất lượng hơn)",()=>setMode("main"),"hc-model-action")); // Chỉ chọn giữa ID server đã có.
      if (model.configured && model.last_result==="error" && (model.last_http_status===404||model.last_error==="configuration")) add(card,el("div","hc-warning","Model này có thể đã bị nhà cung cấp gỡ hoặc tên bị sai. Kiểm tra lại biến cấu hình của nó trong .env.")); // Cảnh báo dựa trên lỗi thật, không đoán theo tên model.
      host.appendChild(card); // Không giữ thẻ trùng qua các lần refresh.
    }); // Kết thúc registry.
    if (!models.length) host.appendChild(el("div","hc-empty","Chưa nhận registry model từ backend.")); // Không tạo bốn thẻ online giả.
  } // Kết thúc grid model.

  function slider(id,title,min,max,unit) { // Dùng range HTML chuẩn cho máy yếu và bàn phím.
    const box=el("div","hc-field"),label=el("label","hc-field-title",title),out=el("output"),input=el("input","hc-range"); // Nhóm nhãn và giá trị cùng nhau.
    input.id=id;input.type="range";input.min=String(min);input.max=String(max);input.step=id==="hc-chars"?"500":"1"; // Các khoảng trùng server.
    input.setAttribute("aria-label",title); // Nhãn ổn định, không bị nối thêm giá trị output khi dùng bàn phím/trình đọc màn hình.
    label.htmlFor=id;out.htmlFor=id;add(label,out); // Kết nối điều khiển cho trợ năng.
    input.addEventListener("input",()=>{out.value=input.value+unit;state.dirty=true;}); // Kéo chỉ đổi phía client.
    box.update=value=>{input.value=String(value);out.value=input.value+unit;}; // Polling không gắn lại listener.
    add(box,label,input);return box; // Caller bổ sung ghi chú theo nhiệm vụ.
  } // Kết thúc thanh trượt.
  function buildConfig(host) { // Giá trị sẽ nạp từ server, chưa có hiệu lực khi dựng UI.
    const top=slider("hc-top-k","Giới hạn đoạn trích",1,5," đoạn"),recent=slider("hc-recent","Lịch sử gửi model",1,6," cặp"); // Một cặp là user/assistant.
    const chars=slider("hc-chars","Ngân sách văn bản RAG",1000,12000," ký tự"); // Không gọi ký tự là token.
    state.sliders={top,recent,chars}; // Chỉ giữ helper UI nhỏ.
    add(top,el("div","hc-field-note","Đây là trần; request đang chọn 1 đoạn vẫn giữ 1.")); // Không ép tăng lượng RAG.
    add(recent,el("div","hc-field-note","Chỉ cắt bản gửi, giữ lịch sử đã lưu.")); // Không xóa chat riêng.
    const toggle=el("input");toggle.id="hc-cap-enabled";toggle.type="checkbox"; // Bật budget là thao tác chủ động.
    toggle.addEventListener("change",()=>{$("hc-chars").disabled=!toggle.checked;state.dirty=true;}); // Không lưu ngầm.
    const mode=el("select","hc-select");mode.id="hc-mode";mode.setAttribute("aria-label","Chế độ model cho chat thường"); // Không điều khiển model safety.
    [["auto","Tự động: model nhỏ cho câu dễ, model chính cho câu khó"],["small","Luôn dùng model nhỏ cho chat thường (nhanh hơn)"],["main","Luôn dùng model chính cho chat thường (chất lượng hơn)"]].forEach(([value,text])=>{const option=el("option","",text);option.value=value;mode.appendChild(option);}); // Chỉ ba lựa chọn đã kiểm tra ở server.
    mode.addEventListener("change",()=>{state.dirty=true;}); // Vẫn chỉ là bản nháp.
    const save=button("Lưu cấu hình",saveConfig,"primary");save.id="hc-save"; // Chỉ một POST khi bấm.
    const undo=button("Hủy bản nháp",()=>{state.dirty=false;renderConfig(state.snapshot?.config);status("Đã nạp cấu hình server.");}); // Không ghi server khi hủy.
    add(host,heading("CONTEXT SHAPER","Giữ prompt vừa đủ","Hiệu lực ở lượt mới. Luồng nguy cơ giữ chính sách an toàn hiện hữu."),add(el("div","hc-form-grid"),top,recent),add(el("label","hc-checkbox"),toggle,el("span","","Bật giới hạn độ dài đoạn RAG")),chars); // Điều khiển không sửa nội dung kho.
    add(host,el("div","hc-field-note","Giảm context có thể mất chi tiết; cần thử lại chất lượng và citation. Bỏ chọn để giữ độ dài cũ."),add(el("div","hc-actions"),mode,save,undo,button("Chính sách gốc",restoreConfig))); // Đánh đổi được giải thích ngay tại thao tác.
    const output=el("div","hc-status");output.id="hc-status";output.setAttribute("aria-live","polite");host.appendChild(output); // Xung đột/lỗi không bị nuốt.
  } // Kết thúc cấu hình.
  function renderConfig(config) { // Không ghi đè bản người dùng đang kéo.
    if (!config||state.dirty) return; // Chỉ bỏ bản nháp khi lưu/hủy tường minh.
    state.revision=config.revision;state.draft={...config.values}; // Giữ revision đúng với nội dung đang xem.
    const effective=config.effective||{}; // Render có thể dùng biến môi trường khác mặc định source.
    state.sliders.top.update(effective.rag_top_k||3);state.sliders.recent.update(Math.min(6,effective.recent_turns||4)); // Trần UI giữ đúng khoảng backend.
    state.sliders.chars.update(config.values.rag_chars||6000); // 6000 chưa có hiệu lực khi checkbox tắt.
    $("hc-cap-enabled").checked=config.values.rag_chars!==null;$("hc-chars").disabled=!$("hc-cap-enabled").checked; // None nghĩa kế thừa.
    $("hc-mode").value=config.values.conversation_mode||"auto"; // Không dùng tên model minh họa.
    if (config.warning) status("File cấu hình cần được xem xét; chưa cho phép ghi đè.","error"); // Không che file hỏng.
  } // Kết thúc render config.
  function draftValues() { // Chỉ gửi trường được server cho phép.
    return {recent_turns:Number($("hc-recent").value),rag_top_k:Number($("hc-top-k").value),rag_chars:$("hc-cap-enabled").checked?Number($("hc-chars").value):null,conversation_mode:$("hc-mode").value}; // Không có key hoặc safety switch.
  } // Kết thúc đọc bản nháp.
  async function writeConfig(values) { // Dùng chung cho lưu và bỏ override, không tự retry.
    if(state.saving)return;state.saving=true; // Chặn cả nút khôi phục khi một POST cấu hình còn đang chờ.
    $("hc-save").disabled=true; // Tránh bấm dồn cùng revision.
    try { // Chỉ đổi UI sau khi server xác nhận ghi.
      const data=await api("/api/admin/ai/config",{values,expected_revision:state.revision}); // Tab cũ sẽ nhận 409.
      state.dirty=false;if(state.snapshot)state.snapshot.config=data.config;renderConfig(data.config); // Đồng bộ số phiên mới.
      status("Đã lưu phiên bản "+data.config.revision+". Các lượt đang chạy giữ snapshot cũ.","success"); // Không khẳng định chất lượng đã được kiểm thử.
    } catch(error) { // POST timeout có thể đã ghi nên cần đọc lại trước khi thử tiếp.
      status(error.name==="AbortError"?"Chưa xác nhận kết quả lưu. Tải lại trước khi thử tiếp.":error.message,"error"); // Không phản chiếu raw body.
    } finally {state.saving=false;$("hc-save").disabled=false;} // Không khóa nút vĩnh viễn.
  } // Kết thúc ghi cấu hình.
  async function saveConfig() {return writeConfig(draftValues());} // Bấm lưu mới áp bản nháp.
  async function restoreConfig() { // Chỉ bỏ override, không xóa dữ liệu.
    if(!window.confirm("Khôi phục chính sách model/context gốc? Lịch sử, cây và tài khoản vẫn được giữ."))return; // Xác nhận đúng lúc thao tác có hiệu lực.
    return writeConfig({recent_turns:null,rag_top_k:null,rag_chars:null,conversation_mode:"auto"}); // Giữ mặc định thật của main.
  } // Kết thúc khôi phục.

  function renderVolume(data) { // Đây là context lượt gần nhất, không phải toàn dung lượng kho.
    const latest=(data.sessions||[]).find(row=>row.rag),rag=latest?.rag,host=$("hc-volume");host.replaceChildren(); // Không giữ nguồn hoặc chat trong DOM.
    add(host,heading("PROMPT BUDGET","Context thực gửi","Lượt RAG gần nhất được quan sát trong cửa sổ đo.")); // Ghi rõ phạm vi.
    if(!rag){add(host,el("div","hc-volume","—"),el("p","hc-subtitle","Chưa có lượt RAG. Chat thường có thể bỏ qua truy xuất."));return;} // Không lấp số liệu bằng dữ liệu mô phỏng.
    add(host,add(el("div","hc-volume"),document.createTextNode("~"+number(rag.estimated_tokens)),el("small","","token ước lượng")),el("div","hc-inline-note",number(rag.documents)+" đoạn · "+number(rag.utf8_bytes)+" byte UTF-8 · "+number(rag.characters)+" ký tự")); // Luôn phân biệt các đơn vị.
    const cap=data.config?.effective?.rag_chars,meter=el("div","hc-meter"),bar=el("i"); // Chỉ đo theo giới hạn ký tự admin chọn.
    bar.style.width=cap?Math.min(100,Number(rag.characters||0)/cap*100)+"%":"0%";add(meter,bar);add(host,meter); // Không gọi đây là tỷ lệ context window token.
    add(host,el("div","hc-inline-note",cap?"Giới hạn đã chọn: "+number(cap)+" ký tự":"Chưa bật trần ký tự riêng"),rag.truncated?pill("Đã cắt context theo cấu hình","warn"):pill("Không cắt theo trần ký tự","muted")); // Đánh dấu thay đổi có thể ảnh hưởng chất lượng.
    add(host,el("p","hc-footnote","Ước lượng thô = byte UTF-8 ÷ 4. Không thay token SDK, chưa gồm system/persona/history/ảnh và không xác nhận vừa TPM/context.")); // Không hứa bộ đếm ngăn mọi 413.
  } // Kết thúc context widget.
  function pipeline(row) { // Chỉ tô trạng thái từ điểm đo thật của lượt đã chọn.
    const host=el("div","hc-pipeline"); // Sáu bước chia nhiều hàng, không dựng chuỗi model giả.
    Object.entries(steps).forEach(([key,label],index)=>{ // Persona là hướng dẫn trong generation.
      const item=row?.stages?.[key]||{status:"not_observed",ms:null,visits:0}; // Chưa quan sát khác đã hoàn tất.
      const text=item.status==="running"?"Đang xử lý":item.status==="done"?"Đã thực thi":item.status==="error"?"Có lỗi / bị ngắt":"Không ghi nhận"; // Không vẽ % suy đoán.
      const box=el("div","hc-step "+item.status); // Trạng thái là enum server, không có text học sinh.
      add(box,add(el("div","hc-step-code"),document.createTextNode(String(index+1).padStart(2,"0")),el("i","hc-dot")),el("div","hc-step-name",label),el("div","hc-step-state",text),el("div","hc-step-state",item.ms!==null?ms(item.ms)+(item.visits>1?" · "+item.visits+" lần":""):"—")); // Tổng các bước có thể chồng nhau.
      host.appendChild(box); // Chỉ sáu node nhẹ, không có rAF JavaScript.
    }); // Kết thúc các bước.
    return host; // Dùng lại trong hộp tài khoản.
  } // Kết thúc pipeline.
  function renderPipeline(data) { // Giữ lựa chọn trace qua mỗi lần polling.
    const rows=data.sessions||[],select=$("hc-trace-select"); // Không lấy history để điền stage.
    const chosen=rows.find(row=>row.id===state.selected)||rows[0]||null; // Lượt hết TTL được thay bằng lượt mới nhất còn có.
    state.selected=chosen?.id||null;select.replaceChildren(); // Không nhân bản option.
    if(!rows.length){const option=el("option","","Chưa có lượt được quan sát");option.value="";select.appendChild(option);} // Không tự chạy mô phỏng trong production.
    rows.forEach(row=>{const option=el("option","","@"+row.username+" · "+clock(row.created_at)+" · "+row.id.slice(0,6));option.value=row.id;select.appendChild(option);}); // Chỉ mã ngẫu nhiên và tài khoản.
    select.value=state.selected||"";$("hc-pipeline").replaceChildren(pipeline(chosen)); // Không đổi trace sang tài khoản khác nếu còn lựa chọn cũ.
  } // Kết thúc chọn trace.
  function sessionPill(row) { // Giữ nhãn fallback tách khỏi hoàn tất bằng model.
    return pill(sessions[row.status]||"Chưa rõ",row.status==="completed"?"good":row.status==="running"?"warn":row.status==="error"?"bad":"muted"); // Màu xanh không chứng nhận nội dung đúng.
  } // Kết thúc nhãn phiên.
  function renderSessions(data) { // Bảng chỉ chứa metadata được server cho phép.
    const host=$("hc-sessions"),table=el("table","hc-table"),head=el("tr"),body=el("tbody"); // Cuộn ngang chỉ bên trong bảng trên mobile.
    ["THỜI GIAN","TÀI KHOẢN","MODEL ĐÃ GỌI","LỜI GỌI","THỜI GIAN CHAT","TRẠNG THÁI"].forEach(text=>head.appendChild(el("th","",text))); // Không có cột chat riêng.
    add(table,add(el("thead"),head),body); // Cấu trúc bảng chuẩn.
    (data.sessions||[]).slice(0,12).forEach(row=>{ // Trần số hàng giúp máy yếu.
      const tr=el("tr"),ids=[...new Set((row.events||[]).map(event=>event.model))]; // Không đếm trùng ID vì retry/grade.
      add(tr,el("td","hc-mono",clock(row.created_at)),add(el("td"),button("@"+row.username,()=>openUser(row.username),"hc-link")),el("td","hc-mono",ids.length?ids.map(modelName).join(" · "):"Chưa ghi nhận"),el("td","hc-mono",number(row.calls)),el("td","hc-mono",ms(row.elapsed_ms)),add(el("td"),sessionPill(row))); // Tổng chat gồm nội bộ/lưu dữ liệu nếu có.
      body.appendChild(tr); // Một listener cho đúng nút tài khoản.
    }); // Kết thúc hàng dữ liệu.
    host.replaceChildren((data.sessions||[]).length?table:el("div","hc-empty","Lượt mới sẽ hiện sau khi ghép backend. Không tải chat cũ để lấp bảng.")); // Không bịa số liệu demo.
  } // Kết thúc bảng hoạt động.

  function mount() { // Chỉ thay vùng runtime trong tab system, giữ khu nạp kiến thức hiện hữu.
    const panel=$("panel-system"),legacy=$("systemStatus"); // Hai phần tử có trên /admin được main tạo.
    if(!panel||$("han-ai-control"))return false; // Không gắn trùng hoặc chạy trên trang học sinh.
    const root=el("section");root.id="han-ai-control"; // CSS giới hạn theo root mới.
    const live=button("Bật theo dõi trực tiếp",()=>{state.live=!state.live;live.textContent=state.live?"Tạm dừng theo dõi":"Bật theo dõi trực tiếp";if(state.live)void refresh();}); // Người dùng chủ động bật polling nhanh.
    const tools=add(el("div","hc-row"),pill("Chỉ metadata · giữ riêng tư"),live,button("↻ Làm mới",()=>refresh())); // Không có probe LLM trên nút làm mới.
    add(root,add(el("div","hc-between"),heading("HAN AI · OPERATIONS","Điều hành đa mô hình","Theo dõi model, lượng context và các bước thực sự được chạy."),tools)); // Không giả SYSTEM ONLINE khi chưa có quan sát.
    if(preview)add(root,el("div","hc-preview-note","BẢN XEM THỬ · DỮ LIỆU MÔ PHỎNG · không kết nối Render, không gọi LLM và không áp thay đổi thật.")); // Nhãn luôn hiện trên preview.
    const metrics=el("div","hc-metrics");metrics.id="hc-metrics"; // Bốn số vận hành, không phải bốn model.
    const models=el("div","hc-model-grid");models.id="hc-models"; // Registry quyết định số thẻ.
    const modelSurface=add(el("section","hc-surface"),heading("DANH SÁCH MODEL","Từng model làm việc gì","Mỗi thẻ là một model Hân đang dùng, kèm việc nó phụ trách. Trạng thái chỉ dựa trên các lần gọi thật; hệ thống không gọi thử vì tốn phí."),legend(),models); // Có key khác gọi được API.
    const config=el("section","hc-surface"),volume=el("section","hc-surface");volume.id="hc-volume";buildConfig(config); // Chỉ dựng bản nháp UI.
    const select=el("select","hc-select hc-trace-select");select.id="hc-trace-select";select.setAttribute("aria-label","Chọn lượt để xem pipeline"); // Bàn phím dùng được.
    select.addEventListener("change",()=>{state.selected=select.value;if(state.snapshot)renderPipeline(state.snapshot);}); // Chỉ đổi góc nhìn.
    const trace=el("div");trace.id="hc-pipeline"; // Đèn từ stage backend thật.
    const traceSurface=add(el("section","hc-surface"),add(el("div","hc-between"),heading("PIPELINE · OBSERVED","Luồng xử lý có thể kiểm tra","Các bước có điều kiện; không phải mọi lượt đều dùng RAG."),select),trace); // Không vẽ bốn model luôn chạy nối tiếp.
    add(traceSurface,el("p","hc-footnote","Sáng đèn từ điểm đo thực. Thời gian bước có thể chồng nhau. “Đã thực thi” không có nghĩa kiểm chứng đạt. Persona nằm trong hướng dẫn sinh câu trả lời.")); // Không có phần trăm hoàn thành bịa.
    const rows=el("div","hc-table-wrap");rows.id="hc-sessions"; // Không tạo bản sao hội thoại.
    const sessionSurface=add(el("section","hc-surface"),heading("USER AI ACTIVITY","Hoạt động gần nhất","Bấm tài khoản để xem số đo, mã lỗi và bắt đầu ngữ cảnh mới ở lượt tiếp."),rows); // Không quy lỗi provider cho học sinh.
    const scope=el("div","hc-footnote");scope.id="hc-scope"; // PID/uptime giúp nhận biết tiến trình restart.
    add(root,metrics,modelSurface,add(el("div","hc-two-columns"),config,volume),traceSurface,sessionSurface,scope); // Các khối cập nhật độc lập.
    const original=legacy?.closest(".panel-card"); // Chỉ bỏ ô runtime JSON trống.
    if(original)original.replaceWith(root);else panel.prepend(root); // Giữ toàn bộ tab/module ngoài vùng sửa.
    status("Chưa lấy dữ liệu. Bấm Làm mới hoặc mở tab Hệ thống."); // Không giả số trong lúc chưa xác thực.
    models.appendChild(el("div","hc-empty","Đang chờ registry model từ server…")); // Chưa đo thì chưa có đèn xanh.
    return true; // Báo đã gắn UI.
  } // Kết thúc dựng khung một lần.
  async function refresh() { // Mọi nút/timer dùng chung một promise đang bay.
    if(!$("han-ai-control")&&!mount())return; // Không tạo UI trên trang khác.
    if(state.pending)return state.pending; // Không dồn request khi mạng chậm.
    state.pending=(async()=>{ // Chỉ giữ một vòng đọc metadata.
      try { // Lỗi dashboard không đồng nghĩa provider sập.
        const data=await api("/api/admin/ai/runtime"); // Backend xác nhận quyền admin.
        state.snapshot=data;renderMetrics(data);renderModels(data.models||[]);renderConfig(data.config);renderVolume(data);renderPipeline(data);renderSessions(data); // Không gọi history hoặc đọc chat.
        $("hc-scope").textContent="Cập nhật "+clock(data.observed_at)+" · PID "+data.pid+" · uptime "+number(data.uptime_seconds)+" s · cửa sổ "+number(data.window_seconds/60)+" phút / tối đa "+number(data.max_sessions)+" lượt · chỉ tiến trình này. Chưa phải kết quả thử tải 80 người."; // Giới hạn phép đo hiện rõ.
        if(!state.dirty&&!data.config?.warning)status("Đã đọc số liệu server. Không có request thăm dò LLM."); // GET thành công không làm tất cả model xanh.
      } catch(error) { // Giữ thông báo lỗi mạng/quyền/404 dễ hiểu.
        status(error.name==="AbortError"?"Quá thời gian lấy metadata; chưa thể kết luận model lỗi.":error.message,"error"); // Không phản chiếu raw exception.
      } // Kết thúc đọc response.
    })(); // Chạy ngay vòng đọc hiện tại.
    try{await state.pending;}finally{state.pending=null;} // Lượt sau chỉ bắt đầu khi lượt này xong.
  } // Kết thúc refresh.

  function makeDialog() { // Dialog chuẩn có focus trap và Escape sẵn.
    if(state.dialog)return state.dialog; // Chỉ một modal cho toàn trang.
    const dialog=el("dialog","hc-dialog");dialog.id="hc-user-dialog";dialog.setAttribute("aria-label","Hoạt động AI của tài khoản"); // Không dựa vào modal để xác nhận quyền.
    const body=el("div","hc-dialog-inner");body.id="hc-user-content";add(dialog,body);document.body.appendChild(dialog); // Chỉ metadata đi vào vùng này.
    dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();}); // Bấm nền chỉ đóng, không ghi dữ liệu.
    dialog.addEventListener("close",()=>{state.username=null;state.activity=null;}); // Response người cũ bị bỏ sau khi đóng.
    state.dialog=dialog;return dialog; // Dùng lại modal cùng listener.
  } // Kết thúc helper dialog.
  function tokenText(row,field) { // Tổng usage có thể chỉ bao phủ một phần lời gọi.
    const value=row?.tokens?.[field],covered=row?.token_coverage?.[field]||0; // Độ phủ theo input/output/total riêng.
    if(typeof value!=="number")return "Chưa đo"; // Null không thành 0.
    return number(value)+(covered<(row.calls||0)?" · một phần":""); // Số chưa đầy đủ luôn có nhãn.
  } // Kết thúc token.
  function renderUser() { // Chỉ metadata một tài khoản đã được server xác nhận.
    const data=state.activity;if(!data||!state.username)return; // Không vẽ response sau khi đóng/đổi người.
    const host=$("hc-user-content"),latest=(data.sessions||[])[0],focusKey=document.activeElement?.dataset?.hcFocus; // Giữ focus khi polling cập nhật modal.
    const close=button("×",()=>state.dialog.close(),"hc-close");close.setAttribute("aria-label","Đóng hoạt động AI"); // Giữ điều khiển bàn phím.
    close.dataset.hcFocus="close"; // Cho phép phục hồi focus sau khi dựng lại vùng metadata.
    host.replaceChildren(add(el("div","hc-between"),heading("USER AI SESSION","@"+data.username,"Thông số vận hành; không có câu hỏi, câu trả lời hay nội dung phân tích tâm lý."),close)); // Username qua textContent.
    const summary=add(el("div","hc-dialog-summary"),metric("INPUT TOKENS",tokenText(latest,"input"),"SDK báo · không đổi từ ký tự"),metric("OUTPUT TOKENS",tokenText(latest,"output"),"Thiếu usage sẽ để chưa đo"),metric("CALL GẦN NHẤT",number(latest?.calls),"Sinh / chấm / retry quan sát được")); // Scope Gemini wrapper được ghi riêng ở từng call.
    const trace=add(el("section","hc-surface"),heading("LIVE PIPELINE","Lượt gần nhất",latest?clock(latest.created_at)+" · "+latest.id:"Chưa có lượt trong cửa sổ quan sát"),pipeline(latest)); // Không suy đoán từ từ khóa câu hỏi.
    const calls=el("div","hc-event-list"); // Danh sách không có raw error hoặc prompt.
    (latest?.events||[]).forEach(event=>{ // Backend giữ tối đa 32 event/lượt.
      const running=event.state==="running",text=running?"Đang chờ kết quả":event.error?(event.http_status?"HTTP "+event.http_status+" · ":"")+(errors[event.error]||event.error):"Đã trả kết quả"; // Chưa kết thúc không được tô thành công hoặc gán mã HTTP giả.
      const name=add(el("div"),el("div","hc-event-name",event.model),el("span","",(steps[event.stage]||"Ngoài bước đã đo")+" · "+(event.scope!=="sdk_call"?"wrapper, chưa biết retry ẩn":"SDK call")+(event.retry?" · thử lại":""))); // Ghi rõ giới hạn quan trắc.
      const bytes="system "+number(event.system_bytes)+" B / history "+number(event.history_bytes)+" B / câu mới "+number(event.current_bytes)+" B"; // Chỉ độ dài, không nội dung.
      add(calls,add(el("div","hc-event"),name,add(el("div"),pill(text,running||event.error?"warn":"good"),el("div","hc-inline-note",ms(event.ms)+" · "+bytes)))); // Byte không thay token thực.
    }); // Kết thúc call quan sát.
    add(host,summary,trace,calls,el("p","hc-footnote","Usage chỉ cộng các call đã cung cấp số liệu; không đại diện toàn bộ chi phí nếu stream/service chưa trả usage. Không quy lỗi hệ thống cho học sinh chỉ từ độ dài hoặc số lượt.")); // Giữ cách diễn giải có căn cứ.
    const reset=button("Đặt lại ngữ cảnh lượt tới",resetContext,"danger"),reload=button("↻ Cập nhật",()=>loadUser(state.username)); // Giữ hai hành động read/write riêng.
    reset.dataset.hcFocus="reset";reload.dataset.hcFocus="reload";reset.disabled=state.resetPending; // Không cho polling mở lại nút reset khi POST chưa kết thúc.
    add(host,add(el("div","hc-actions"),reset,reload)); // Nút admin gửi tin riêng hiện hữu vẫn nằm ở chức năng cũ.
    add(host,el("p","hc-inline-note","Phiên ngữ cảnh: "+number(data.context_epoch)+". Lượt gửi tiếp mở ngữ cảnh mới; giữ lịch sử, persona, cây và SOS. Không hủy lượt đang chạy.")); // Không nói reset xóa dữ liệu hoặc sửa mọi 413.
    const output=el("div","hc-status",state.userMessage);output.id="hc-user-status";output.setAttribute("aria-live","polite");host.appendChild(output); // Polling giữ thông báo thao tác để người dùng kịp đọc.
    if(focusKey&&state.dialog?.open)host.querySelector('[data-hc-focus="'+focusKey+'"]')?.focus(); // Không đánh rơi focus của người đang dùng bàn phím khi refresh.
  } // Kết thúc render tài khoản.
  async function loadUser(username) { // Chỉ một lần đọc hoạt động đang bay.
    if(!username)return; // Không gọi URL tài khoản rỗng.
    if(state.userPending) { // Chỉ một GET modal đang bay.
      if(state.userPendingOwner===username)return state.userPending; // Các caller cùng người dùng chung promise.
      await state.userPending; // Chuyển tài khoản chờ GET cũ kết thúc thay vì dùng nhầm response.
      if(state.username!==username||!state.dialog?.open)return; // Người dùng có thể đã đóng hoặc chọn người khác trong lúc chờ.
      return loadUser(username); // Đọc đúng mục tiêu mới, không bỏ quên nó vì pending của người cũ.
    } // Kết thúc nhánh chờ metadata cũ.
    state.userPendingOwner=username; // Gắn promise với đúng tài khoản được yêu cầu.
    const pending=(async()=>{try { // Không dùng dữ liệu chat cũ để lấp khi endpoint lỗi.
      const data=await api("/api/admin/ai/users/"+encodeURIComponent(username)+"/activity"); // Backend kiểm tra role và tài khoản.
      if(state.username!==username||!state.dialog?.open)return; // Bỏ response từ người cũ.
      state.activity=data;renderUser(); // Chỉ trường allowlist được đưa vào DOM.
    } catch(error) { // Không in raw body.
      if(state.username===username&&$("hc-user-status")){state.userMessage=error.name==="AbortError"?"Chưa lấy được metadata do quá thời gian chờ.":error.message;$("hc-user-status").textContent=state.userMessage;} // Không đưa lỗi của tài khoản cũ sang người vừa mở.
    }})(); // Kết thúc hàm đọc có bắt lỗi riêng, không ném lỗi UI thành vòng retry.
    state.userPending=pending; // Chia sẻ cùng promise cho timer và nút.
    try{await pending;}finally{if(state.userPending===pending){state.userPending=null;state.userPendingOwner=null;}} // Chỉ owner của promise mới mở khóa đọc.
  } // Kết thúc đọc tài khoản.
  async function openUser(username) { // Từ nút tên tài khoản/menu hoạt động AI.
    const dialog=makeDialog();state.username=String(username);state.activity=null;state.userMessage=""; // Xóa metadata/thông báo người trước ngay khi chọn người mới.
    const close=button("Đóng",()=>dialog.close());close.dataset.hcFocus="close"; // Giữ focus của nút đóng khi response đầu tiên vẽ lại modal.
    const header=add(el("div","hc-between"),heading("USER AI SESSION","@"+username,"Đang lấy metadata…"),close); // Không hiện chớp dữ liệu người cũ.
    $("hc-user-content").replaceChildren(header); // Chỉ dựng vùng modal này.
    const output=el("div","hc-status");output.id="hc-user-status";$("hc-user-content").appendChild(output); // Báo lỗi được cả khi API chưa trả.
    if(!dialog.open)dialog.showModal(); // Không tạo nhiều lớp dialog.
    await loadUser(state.username); // Không gọi endpoint lịch sử.
  } // Kết thúc mở người dùng.
  async function resetContext() { // Thay đổi có tác dụng phụ, không gửi lại tự động.
    if(!state.activity||!state.username||state.resetPending)return; // Không gửi lặp khi POST trước chưa xác nhận.
    if(!window.confirm("Mở ngữ cảnh mới cho @"+state.username+" ở lượt gửi tiếp theo?\n\nGiữ lịch sử, cây và SOS; không hủy lượt đang chạy. Reset không sửa được key/quota hoặc mọi lỗi 413."))return; // Xác nhận rõ phạm vi tại chỗ.
    const username=state.username,epoch=state.activity.context_epoch; // Chụp mục tiêu và phiên bản.
    state.resetPending=true;renderUser(); // Polling tiếp theo vẫn giữ nút disabled cho tới khi biết kết quả.
    try { // Mất response phải đọc lại thay vì gửi POST mù.
      await api("/api/admin/ai/users/"+encodeURIComponent(username)+"/context-reset",{expected_epoch:epoch}); // Server kiểm tra quyền và chống tăng lặp.
      await loadUser(username); // Đọc số phiên đã lưu thật.
      if(state.username===username&&$("hc-user-status")){state.userMessage="Đã ghi nhận; ngữ cảnh mới áp dụng ở lượt gửi tiếp theo.";$("hc-user-status").textContent=state.userMessage;} // Không giả vờ đã can thiệp vào chat đang chạy.
    } catch(error) { // Không retry POST khi timeout/409.
      if(state.username===username&&$("hc-user-status")){state.userMessage=error.name==="AbortError"?"Chưa xác nhận kết quả; bấm Cập nhật trước khi thử tiếp.":error.message;$("hc-user-status").textContent=state.userMessage;} // Không có nội dung riêng tư trong thông báo.
    } finally {state.resetPending=false;if(state.username===username){const node=$("hc-user-content")?.querySelector('[data-hc-focus="reset"]');if(node)node.disabled=false;}} // Mở lại đúng nút, không tạo POST thứ hai.
  } // Kết thúc reset.
  function schedulePoll() { // Một timer cho toàn module, không dùng rAF.
    clearTimeout(state.timer); // Không nhân bản khi visibilitychange.
    state.timer=setTimeout(async()=>{ // Lần sau được đặt sau khi vòng này kết thúc.
      try { // Tab ẩn không tạo request.
        if(!document.hidden&&state.live&&$("panel-system")?.classList.contains("active"))await refresh(); // Chỉ live khi admin bật và đang xem tab.
        if(!document.hidden&&state.dialog?.open&&state.username)await loadUser(state.username); // Modal chỉ tải metadata.
      } finally {schedulePoll();} // Không tự retry thao tác ghi.
    },2500); // Bước ngắn có thể chỉ thấy trạng thái kết thúc giữa hai lần polling.
  } // Kết thúc bộ hẹn giờ.
  function boot() { // Chỉ chạy khi DOM admin riêng sẵn sàng.
    if(!mount())return; // Trang học sinh không bị thêm bảng điều hành.
    window.HanAdminControl={refresh,openUser}; // Chỉ xuất hai hàm UI, không xuất token.
    document.addEventListener("visibilitychange",schedulePoll); // Timer kế tiếp bỏ mạng khi tab ẩn.
    schedulePoll(); // Mặc định live tắt để giảm request.
    if(preview||$("panel-system")?.classList.contains("active"))void refresh(); // Không probe LLM hoặc tự lưu config.
  } // Kết thúc khởi động.
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true}); // Chờ HTML nếu chưa defer.
  else boot(); // DOM sẵn thì gắn đúng một lần.
})(); // Kết thúc module điều hành.
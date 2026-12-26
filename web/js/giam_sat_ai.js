/* Nhiệm vụ: tab "AI Giám sát" cho admin: công tắc bật/tắt, trạng thái 7 tài khoản Cloudflare, số liệu thật do server tính, hỏi AI.
 * Đầu vào: API /api/admin/ai-monitor/*, /api/admin/cloudflare-pool/*, /api/admin/analytics-agent, /api/admin/error-monitor/analyze.
 * Không giữ API key, không đọc chat; tên tài khoản chỉ hiện ở trình duyệt admin (AI chỉ thấy mã U1, U2...).
 */
(() => { // Gói biến để không đụng giao diện quản trị hiện hữu.
  "use strict"; // Gõ nhầm tên biến sẽ báo lỗi thay vì tạo biến toàn cục.
  const state = {switchInfo:null,pool:null,facts:null,tele:null,aliasMap:{},busy:false,loaded:false}; // Trạng thái của tab.
  const $ = id => document.getElementById(id); // Tra phần tử theo id.
  const fallbackErrors = {401:"Cần đăng nhập quản trị.",403:"Tài khoản không có quyền quản trị.",404:"Server chưa có API AI giám sát. Hãy cập nhật main.py.",500:"Server gặp lỗi nội bộ."}; // Thông báo mặc định theo mã HTTP.

  function el(tag,cls,text) { // Tạo phần tử bằng textContent để dữ liệu API không thành HTML thực thi.
    const item = document.createElement(tag); // Tạo phần tử.
    if (cls) item.className = cls; // Gán lớp CSS nếu có.
    if (text !== undefined && text !== null) item.textContent = String(text); // Gán chữ an toàn.
    return item; // Trả phần tử.
  } // Kết thúc el.
  function add(parent,...items) { // Gắn nhiều phần tử con vào cha.
    items.filter(Boolean).forEach(item => parent.appendChild(item)); // Bỏ qua phần tử rỗng.
    return parent; // Trả cha để viết nối tiếp.
  } // Kết thúc add.
  function button(text,callback,cls="") { // Tạo nút không tự submit form.
    const item = el("button","gs-btn "+cls,text); // Tạo nút với lớp CSS.
    item.type = "button"; // Không gửi form ngoài ý muốn.
    if (callback) item.addEventListener("click",callback); // Gắn hành động bấm.
    return item; // Trả nút.
  } // Kết thúc button.
  function pill(text,tone) { // Nhãn trạng thái có chữ và chấm màu.
    return add(el("span","gs-pill "+(tone||"")),el("i","gs-dot"),el("span","",text)); // Chấm màu đi kèm chữ.
  } // Kết thúc pill.
  function setStatus(message,tone="") { // Hiện thông báo thao tác.
    const host = $("gs-status"); // Vùng thông báo.
    if (host) {host.textContent = message; host.className = "gs-status "+tone;} // Cập nhật chữ và màu.
  } // Kết thúc setStatus.
  function setBusy(flag) { // Khóa các nút khi đang gọi mạng để không bấm đúp.
    state.busy = flag; // Ghi trạng thái.
    document.querySelectorAll("#han-ai-monitor .gs-btn").forEach(item => {item.disabled = flag || item.dataset.needOn==="1" && !state.switchInfo?.enabled;}); // Nút cần AI bật thì tự khóa khi AI tắt.
  } // Kết thúc setBusy.

  async function api(path,body,timeoutMs) { // Gọi API cùng origin với quyền admin hiện có.
    const headers = {"Content-Type":"application/json"}; // Chỉ gửi JSON.
    const token = localStorage.getItem("giaHanAdminToken") || ""; // Phiên admin hiện hữu.
    const key = $("key")?.value.trim() || ""; // Phương án đăng nhập bằng khóa admin cũ.
    if (token) headers.Authorization = "Bearer "+token; // Ưu tiên phiên đăng nhập.
    else if (key) headers["X-Admin-Key"] = key; // Không đặt khóa vào URL.
    const controller = new AbortController(); // Có hạn chờ để giao diện không treo.
    const timer = setTimeout(()=>controller.abort(),timeoutMs||15000); // Mặc định 15 giây.
    try { // Dọn timer cả khi lỗi.
      const response = await fetch(path,{method:body!==undefined?"POST":"GET",headers,body:body!==undefined?JSON.stringify(body):undefined,cache:"no-store",credentials:"same-origin",signal:controller.signal}); // Gửi yêu cầu.
      if (!response.ok) { // Server báo lỗi.
        let detail = ""; // Thông điệp chi tiết từ server.
        try {const data = await response.json(); if (typeof data.detail === "string") detail = data.detail;} catch (e) {} // Chỉ nhận chuỗi detail do server viết.
        const error = new Error([423,422,503,400].includes(response.status) && detail ? detail : (fallbackErrors[response.status]||"Yêu cầu thất bại (HTTP "+response.status+").")); // Chỉ hiện detail của các mã mình kiểm soát.
        error.status = response.status; // Giữ mã để xử lý.
        throw error; // Ném lỗi lên trên.
      } // Hết xử lý lỗi.
      return await response.json(); // Trả dữ liệu JSON.
    } catch (error) { // Bắt lỗi mạng.
      if (error.name === "AbortError") throw new Error("Quá thời gian chờ. Thử lại sau."); // Đổi lỗi hủy thành câu dễ hiểu.
      throw error; // Giữ nguyên lỗi khác.
    } finally {clearTimeout(timer);} // Luôn dọn timer.
  } // Kết thúc api.

  function aliasText(text) { // Thay mã ẩn danh HS-XXXXXXXX bằng tên thật (chỉ hiện ở máy admin).
    return String(text).replace(/HS-[0-9A-F]{8}/g,m => state.aliasMap[m] ? m+" (@"+state.aliasMap[m]+")" : m); // Không có trong bảng thì giữ nguyên.
  } // Kết thúc aliasText.
  function flatten(value,path,rows) { // Làm phẳng cây số liệu thành các dòng "đường dẫn = giá trị".
    if (Array.isArray(value)) { // Mảng.
      if (!value.length) rows.push([path,"(trống)"]); // Mảng rỗng vẫn hiện để admin biết là không có.
      value.forEach((item,index)=>flatten(item,path+"["+(index+1)+"]",rows)); // Đánh số từ 1 cho dễ đọc.
    } else if (value && typeof value === "object") { // Đối tượng.
      Object.keys(value).forEach(k=>flatten(value[k],path?path+" › "+k:k,rows)); // Đi sâu vào từng trường.
    } else { // Giá trị đơn.
      rows.push([path,value===null||value===undefined?"không có dữ liệu":typeof value==="boolean"?(value?"có":"không"):value]); // Null không bị đổi thành 0.
    } // Hết các nhánh.
  } // Kết thúc flatten.

  function renderSwitch() { // Thẻ công tắc bật/tắt.
    const host = $("gs-switch"); // Vùng công tắc.
    const info = state.switchInfo; // Trạng thái công tắc.
    if (!host) return; // Chưa dựng khung.
    if (!info) {host.replaceChildren(el("p","gs-note","Đang tải trạng thái…")); return;} // Chưa có dữ liệu.
    const on = info.enabled === true; // Chỉ True thật mới là bật.
    const toggle = button(on?"Tắt AI giám sát":"Bật AI giám sát",toggleSwitch,on?"danger":"primary"); // Nút đổi trạng thái.
    const head = add(el("div","gs-head"),add(el("div"),el("p","gs-eyebrow","CÔNG TẮC"),el("h3","gs-title","AI giám sát (Cloudflare · Qwen3.8 27B)"),el("p","gs-sub","Khi TẮT, mọi lệnh gọi AI bị chặn ngay ở server và không tốn hạn mức. AI chỉ đọc số liệu do server tính, không có quyền sửa, xóa, khóa tài khoản hay đổi API key.")),pill(on?"ĐANG BẬT":"ĐANG TẮT",on?"on":"off")); // Tiêu đề và nhãn trạng thái.
    const note = el("p","gs-note",(info.updated_at?"Đổi lần cuối: "+info.updated_at+" (UTC). ":"Chưa từng bật. ")+(info.persisted?"":"Chưa có nơi lưu bền nên có thể trở về TẮT khi server khởi động lại.")); // Ghi chú thời điểm đổi.
    host.replaceChildren(head,add(el("div","gs-actions"),toggle),note); // Vẽ lại cả thẻ một lần.
  } // Kết thúc renderSwitch.
  function renderPool() { // Thẻ 7 tài khoản.
    const host = $("gs-pool"); // Vùng bảng.
    const pool = state.pool; // Trạng thái cụm.
    if (!host) return; // Chưa dựng khung.
    if (!pool) {host.replaceChildren(el("p","gs-note","Đang tải trạng thái…")); return;} // Chưa có dữ liệu.
    const head = add(el("div","gs-head"),add(el("div"),el("p","gs-eyebrow","CỤM TÀI KHOẢN"),el("h3","gs-title","7 tài khoản Cloudflare Workers AI"),el("p","gs-sub","Xoay vòng lần lượt và tự chuyển sang tài khoản kế khi lỗi. Chỉ phục vụ Web Admin, tách hẳn khỏi API key của người dùng.")),pill(pool.configured_slots+"/"+pool.expected_slots+" đã nạp · "+pool.ready_slots+" sẵn sàng",pool.configured_slots===pool.expected_slots?"on":"warn")); // Tiêu đề và nhãn số tài khoản.
    const table = el("table","gs-table"); // Bảng trạng thái.
    const headRow = el("tr"); // Hàng tiêu đề.
    ["Slot","Account (4 ký tự cuối)","Trạng thái","Nghỉ còn (giây)","Thành công","Lỗi","Lỗi gần nhất"].forEach(t=>headRow.appendChild(el("th","",t))); // Các cột.
    table.appendChild(add(el("thead"),headRow)); // Gắn đầu bảng.
    const body = el("tbody"); // Thân bảng.
    (pool.slots||[]).forEach(s=>{const row = el("tr"); [s.slot,"…"+s.account_tail,s.state==="ready"?"Sẵn sàng":"Đang nghỉ",s.cooldown_seconds,s.ok,s.fail,s.last_error||"—"].forEach(v=>row.appendChild(el("td","",v))); body.appendChild(row);}); // Mỗi tài khoản một hàng.
    if (!(pool.slots||[]).length) body.appendChild(add(el("tr"),el("td","gs-note","Chưa nạp tài khoản nào. Kiểm tra lại file .env."))); // Báo khi trống.
    table.appendChild(body); // Gắn thân bảng.
    const nodes = [head,add(el("div","gs-table-wrap"),table)]; // Các khối của thẻ.
    (pool.warnings||[]).forEach(w=>nodes.push(el("div","gs-warn","⚠ "+w))); // Cảnh báo cấu hình (ví dụ trùng ID trong .env).
    const ping = button("Kiểm tra 7 tài khoản",pingPool); // Nút kiểm tra từng tài khoản.
    ping.dataset.needOn = "1"; ping.disabled = !state.switchInfo?.enabled; // Cần bật AI mới kiểm tra được.
    nodes.push(add(el("div","gs-actions"),ping)); // Hàng nút.
    host.replaceChildren(...nodes); // Vẽ lại thẻ.
  } // Kết thúc renderPool.
  function renderFacts() { // Thẻ số liệu thật.
    const host = $("gs-facts"); // Vùng số liệu.
    if (!host) return; // Chưa dựng khung.
    const head = add(el("div","gs-head"),add(el("div"),el("p","gs-eyebrow","SỐ LIỆU THẬT"),el("h3","gs-title","Thông số do server đếm"),el("p","gs-sub","Bảng này KHÔNG qua AI: số tài khoản, cảnh báo, DASS-21, trạng thái API key (chỉ số lượng), lỗi hệ thống. Nếu AI nói khác bảng này thì tin bảng này.")),button("↻ Cập nhật số liệu",()=>loadFacts(true))); // Tiêu đề và nút tải lại.
    const nodes = [head]; // Các khối của thẻ.
    if (!state.facts) nodes.push(el("p","gs-note","Chưa tải số liệu.")); // Chưa có dữ liệu.
    else { // Có dữ liệu.
      const rows = []; flatten(state.facts,"",rows); // Làm phẳng cây số liệu.
      const table = el("table","gs-table"); // Bảng số liệu.
      const body = el("tbody"); // Thân bảng.
      rows.forEach(([k,v])=>{const row = el("tr"); row.appendChild(el("td","gs-key",k.replace(/_/g," "))); row.appendChild(el("td","gs-val",typeof v==="string"?aliasText(v):v)); body.appendChild(row);}); // Mỗi số liệu một hàng, mã U1 đổi sang tên thật.
      table.appendChild(body); // Gắn thân bảng.
      nodes.push(add(el("div","gs-table-wrap"),table)); // Gắn bảng.
    } // Hết nhánh có dữ liệu.
    host.replaceChildren(...nodes); // Vẽ lại thẻ.
  } // Kết thúc renderFacts.
  function renderTele() { // Thẻ hiệu suất từng mô hình + thời gian tiếp cận hỗ trợ.
    const host = $("gs-tele"); // Vùng thẻ.
    if (!host) return; // Chưa dựng khung.
    const head = add(el("div","gs-head"),add(el("div"),el("p","gs-eyebrow","HIỆU SUẤT MÔ HÌNH"),el("h3","gs-title","Từng mô hình hôm nay làm việc thế nào?"),el("p","gs-sub","Số liệu lấy từ nhật ký từng lượt gọi (mô hình, key số mấy, thời gian, token, trạng thái), do code đo. Độ trễ vàng khi trên 3,5 giây, đỏ khi trên 7 giây.")),button("↻ Cập nhật",()=>loadTelemetry(true))); // Tiêu đề và nút tải lại.
    const nodes = [head]; // Các khối của thẻ.
    const t = state.tele; // Dữ liệu đã tải.
    if (!t) {nodes.push(el("p","gs-note","Chưa tải số liệu.")); host.replaceChildren(...nodes); return;} // Chưa có dữ liệu.
    const h = t.hieu_suat_mo_hinh, r = t.thoi_gian_tiep_can_ho_tro; // Hai nhóm số liệu.
    const resp = r.trung_binh_phut === null ? "chưa đo" : r.trung_binh_phut+" phút"; // Thời gian tiếp cận trung bình.
    nodes.push(add(el("div","gs-actions"),pill("Thời gian tiếp cận hỗ trợ trung bình: "+resp,r.trung_binh_phut===null?"warn":"on"),pill("Đã tiếp nhận "+r.da_tiep_nhan+"/"+r.so_canh_bao_khan+" cảnh báo khẩn · chưa tiếp nhận "+r.chua_tiep_nhan,r.chua_tiep_nhan>0?"warn":"on"))); // Hai nhãn chỉ số tiếp cận.
    nodes.push(el("p","gs-note","Phạm vi tính: "+r.pham_vi+". Trung vị: "+(r.trung_vi_phut===null?"chưa đo":r.trung_vi_phut+" phút")+"; lâu nhất: "+(r.lau_nhat_phut===null?"chưa đo":r.lau_nhat_phut+" phút")+".")); // Ghi chú phạm vi.
    (h.bat_thuong||[]).forEach(text=>nodes.push(el("div","gs-warn","⚠ "+aliasText(text)))); // Các bất thường do code phát hiện.
    if (h.ghi_chu) nodes.push(el("p","gs-note",h.ghi_chu)); // Báo khi chưa có dữ liệu.
    if ((h.mo_hinh||[]).length) { // Có mô hình đã được gọi hôm nay.
      const table = el("table","gs-table"), headRow = el("tr"); // Bảng và hàng tiêu đề.
      ["Mô hình","Lượt gọi","Độ trễ TB (ms)","p95 (ms)","Tỷ lệ phân tải thực tế","Lỗi","Chuyển tuyến"].forEach(x=>headRow.appendChild(el("th","",x))); // Các cột.
      table.appendChild(add(el("thead"),headRow)); // Gắn đầu bảng.
      const body = el("tbody"); // Thân bảng.
      h.mo_hinh.forEach(m=>{ // Mỗi mô hình một hàng.
        const row = el("tr"); // Hàng mới.
        const tone = {binh_thuong:"on",vang:"warn",do:"off",chua_do:""}[m.muc_do_tre]; // Màu theo mức độ trễ.
        const lat = el("td"); lat.appendChild(pill(m.do_tre_trung_binh_ms===null?"chưa đo":String(m.do_tre_trung_binh_ms),tone)); // Độ trễ có màu và chữ.
        const share = el("td"); const bar = el("div","gs-bar"); const fill = el("i"); fill.style.width = Math.min(100,m.ty_le_phan_tai_phan_tram)+"%"; bar.appendChild(fill); share.appendChild(bar); share.appendChild(el("span","gs-note",m.ty_le_phan_tai_phan_tram+"%")); // Thanh tỷ lệ phân tải.
        row.appendChild(el("td","gs-key",m.ten)); row.appendChild(el("td","",m.so_luot)); row.appendChild(lat); row.appendChild(el("td","",m.do_tre_p95_ms===null?"chưa đo":m.do_tre_p95_ms)); row.appendChild(share); row.appendChild(el("td","",m.so_loi)); row.appendChild(el("td","",m.so_chuyen_tuyen)); // Các ô.
        body.appendChild(row); // Thêm hàng.
      }); // Hết các mô hình.
      table.appendChild(body); // Gắn thân bảng.
      nodes.push(add(el("div","gs-table-wrap"),table)); // Gắn bảng mô hình.
      nodes.push(el("p","gs-note","Tỷ lệ phân tải là phần trăm lượt gọi thực tế hôm nay ("+h.ngay+", giờ Việt Nam), không phải mục tiêu đặt trước. Chuyển tuyến = số lần phải thử lại sang key hoặc lần gọi khác.")); // Giải thích cách đọc.
    } // Hết phần bảng mô hình.
    if ((h.luot_goi_gan_nhat||[]).length) { // Có nhật ký gần nhất.
      const table = el("table","gs-table"), headRow = el("tr"); // Bảng nhật ký.
      ["Lúc","Mã","Mô hình","Key số","ms","Token","Trạng thái"].forEach(x=>headRow.appendChild(el("th","",x))); // Các cột.
      table.appendChild(add(el("thead"),headRow)); // Gắn đầu bảng.
      const body = el("tbody"); // Thân bảng.
      h.luot_goi_gan_nhat.forEach(x=>{const row = el("tr"); [x.luc,x.ma,x.mo_hinh,x.key_so,x.ms,x.token,x.trang_thai].forEach(v=>row.appendChild(el("td","",typeof v==="string"?aliasText(v):v))); body.appendChild(row);}); // Mỗi lượt một hàng.
      table.appendChild(body); // Gắn thân bảng.
      nodes.push(el("p","gs-eyebrow","10 LƯỢT GỌI GẦN NHẤT")); nodes.push(add(el("div","gs-table-wrap"),table)); // Gắn bảng nhật ký.
    } // Hết nhật ký.
    host.replaceChildren(...nodes); // Vẽ lại thẻ.
  } // Kết thúc renderTele.
  async function loadTelemetry(showMessage) { // Tải hiệu suất mô hình (không gọi AI).
    try { // Bắt lỗi để báo cho admin.
      state.tele = await api("/api/admin/ai-monitor/telemetry"); // Gọi server.
      renderTele(); // Vẽ thẻ.
      if (showMessage) setStatus("Đã cập nhật hiệu suất mô hình.","success"); // Báo khi admin chủ động bấm.
    } catch (error) {setStatus(error.message,"error");} // Báo lỗi.
  } // Kết thúc loadTelemetry.
  function addMessage(kind,text,metaParts) { // Thêm một bong bóng vào khung chat Copilot.
    const log = $("gs-log"); // Khung chứa các tin nhắn.
    const bubble = el("div","gs-msg "+kind); // Bong bóng tin nhắn (user / ai / err).
    bubble.appendChild(el("div","gs-msg-text",text)); // Nội dung chữ an toàn.
    (metaParts||[]).forEach(part => bubble.appendChild(part)); // Gắn nhãn kiểm tra số và giờ truy xuất.
    log.appendChild(bubble); // Đưa vào khung chat.
    log.scrollTop = log.scrollHeight; // Cuộn xuống tin mới nhất.
  } // Kết thúc addMessage.
  function renderAnswer(data) { // Hiện câu trả lời của AI kèm kiểm tra số và giờ truy xuất.
    if (data.alias_map) state.aliasMap = data.alias_map; // Cập nhật bảng mã nếu server gửi.
    if (data.facts) {state.facts = data.facts; renderFacts();} // Đồng bộ bảng số liệu với đúng dữ liệu AI đã dùng.
    const v = data.verification; // Kết quả kiểm tra số.
    const badge = !v ? null : (v.ok ? pill("Đã đối chiếu "+v.checked+" con số: khớp dữ liệu server","on") : pill("AI nêu số không có trong dữ liệu: "+v.unmatched.join(", ")+" — hãy tin bảng số liệu","warn")); // Nhãn kiểm tra số.
    const when = el("div","gs-note","🕒 Dữ liệu truy xuất lúc "+(data.retrieved_at||"không rõ")+" (do server ghi, không phải AI)."); // Giờ truy xuất dưới mỗi câu trả lời.
    addMessage("ai",aliasText(data.analysis||""),[badge,when]); // Hiện bong bóng trả lời.
  } // Kết thúc renderAnswer.

  async function loadState() { // Tải công tắc và trạng thái cụm.
    const data = await api("/api/admin/ai-monitor/state"); // Gọi server.
    state.switchInfo = data.switch; state.pool = data.pool; // Lưu trạng thái.
    renderSwitch(); renderPool(); // Vẽ lại hai thẻ.
  } // Kết thúc loadState.
  async function loadFacts(showMessage) { // Tải số liệu thật (không gọi AI).
    try { // Bắt lỗi để báo cho admin.
      const data = await api("/api/admin/ai-monitor/facts"); // Gọi server.
      state.facts = data.facts; state.aliasMap = data.alias_map||{}; // Lưu số liệu và bảng mã.
      renderFacts(); // Vẽ bảng.
      renderTele(); // Vẽ lại hiệu suất để mã HS- hiện kèm tên thật.
      if (showMessage) setStatus("Đã cập nhật số liệu thật.","success"); // Báo thành công khi admin chủ động bấm.
    } catch (error) {setStatus(error.message,"error");} // Báo lỗi.
  } // Kết thúc loadFacts.
  async function toggleSwitch() { // Bật hoặc tắt AI.
    if (state.busy || !state.switchInfo) return; // Không gửi lặp.
    const next = !state.switchInfo.enabled; // Trạng thái muốn đổi tới.
    if (!window.confirm(next?"Bật AI giám sát? AI sẽ đọc số liệu tổng hợp (mã ẩn danh) và dùng hạn mức Cloudflare.":"Tắt AI giám sát? Mọi lệnh gọi AI sẽ bị chặn cho tới khi bật lại.")) return; // Xác nhận rõ tác động.
    setBusy(true); // Khóa nút.
    try { // Bắt lỗi.
      const data = await api("/api/admin/ai-monitor/switch",{enabled:next}); // Gửi lệnh đổi.
      state.switchInfo = data.switch; // Lưu trạng thái server xác nhận.
      renderSwitch(); renderPool(); // Vẽ lại để nút kiểm tra bật/tắt đúng.
      setStatus(next?"Đã BẬT AI giám sát.":"Đã TẮT AI giám sát.","success"); // Báo kết quả theo trạng thái server trả về.
    } catch (error) {setStatus(error.message,"error");} finally {setBusy(false);} // Báo lỗi và mở khóa.
  } // Kết thúc toggleSwitch.
  async function pingPool() { // Kiểm tra từng tài khoản.
    if (state.busy) return; // Không gửi lặp.
    setBusy(true); setStatus("Đang kiểm tra 7 tài khoản…"); // Khóa nút và báo.
    try { // Bắt lỗi.
      const data = await api("/api/admin/cloudflare-pool/ping",{},120000); // Cho tối đa 2 phút.
      state.pool = data; renderPool(); // Cập nhật bảng.
      const good = (data.results||[]).filter(r=>r.result==="ok").length; // Đếm tài khoản tốt.
      setStatus("Kết quả: "+good+"/"+(data.results||[]).length+" tài khoản hoạt động.",good===(data.results||[]).length?"success":"error"); // Báo tổng hợp.
    } catch (error) {setStatus(error.message,"error");} finally {setBusy(false);} // Báo lỗi và mở khóa.
  } // Kết thúc pingPool.
  async function askAi(intent,label) { // Hỏi Copilot bằng nút nhanh (intent) hoặc câu tự gõ.
    if (state.busy) return; // Không gửi lặp.
    const box = $("gs-question"); // Ô nhập câu hỏi.
    const typed = (box?.value||"").trim(); // Câu admin tự gõ.
    if (!intent && !typed) {setStatus("Hãy gõ câu hỏi hoặc bấm một nút lệnh nhanh.","error"); return;} // Không có gì để hỏi.
    addMessage("user",label||typed); // Hiện câu hỏi của admin trong khung chat.
    if (!intent && box) box.value = ""; // Xóa ô nhập sau khi gửi.
    setBusy(true); setStatus("AI đang đọc dữ liệu vừa truy vấn, có thể mất vài chục giây…"); // Khóa nút và báo.
    try { // Bắt lỗi.
      const data = await api("/api/admin/ai-monitor/ask",{intent:intent||"",question:typed},170000); // Gọi Copilot.
      renderAnswer(data); // Hiện câu trả lời.
      setStatus((data.cached?"Kết quả nhớ tạm (không tốn hạn mức). ":"")+(data.slot?"Tài khoản dùng: slot "+data.slot+".":""),"success"); // Báo nguồn.
      loadState().catch(()=>{}); // Cập nhật bộ đếm thành công/lỗi của từng tài khoản.
    } catch (error) {addMessage("err",error.message); setStatus(error.message,"error");} finally {setBusy(false);} // Báo lỗi trong khung chat và mở khóa.
  } // Kết thúc askAi.

  function mount() { // Dựng khung tab một lần.
    const panel = $("panel-ai-monitor"); // Vùng do main.py tạo trên /admin.
    if (!panel || $("han-ai-monitor")) return false; // Không phải trang admin hoặc đã dựng rồi.
    const root = el("section"); root.id = "han-ai-monitor"; // Gốc để CSS giới hạn phạm vi.
    const ask = add(el("section","gs-card"),el("p","gs-eyebrow","ADMIN AI COPILOT"),el("h3","gs-title","Hỏi AI điều hành"),el("p","gs-sub","Mỗi câu hỏi, server truy vấn dữ liệu thật ngay lúc đó rồi mới đưa cho AI. AI không nhớ câu trước nên không dùng số liệu cũ.")); // Thẻ Copilot.
    const quick = el("div","gs-actions"); // Hàng bốn nút lệnh nhanh.
    [["health","🔍 Kiểm tra sức khỏe hệ thống"],["stats","📊 Thống kê người dùng & tâm lý"],["urgent","🚨 Lọc học sinh cần can thiệp gấp"],["errors","🛠️ Xem 5 lỗi kỹ thuật gần nhất"]].forEach(([key,text])=>{const b = button(text,()=>askAi(key,text)); b.dataset.needOn = "1"; quick.appendChild(b);}); // Mỗi nút gửi một intent cố định.
    const log = el("div","gs-chatlog"); log.id = "gs-log"; log.setAttribute("aria-live","polite"); // Khung các tin nhắn.
    const box = el("textarea","gs-ask"); box.id = "gs-question"; box.maxLength = 500; box.placeholder = "Hoặc gõ câu hỏi, ví dụ: Hôm nay mô hình nào bị lỗi? Có học sinh nào ở mức Critical không?"; // Ô nhập câu hỏi.
    const send = button("Gửi câu hỏi",()=>askAi("","")); send.dataset.needOn = "1"; // Nút gửi câu tự gõ.
    add(ask,quick,log,box,add(el("div","gs-actions"),send)); // Ghép thẻ Copilot.
    const statusBox = el("div","gs-status"); statusBox.id = "gs-status"; statusBox.setAttribute("aria-live","polite"); // Vùng thông báo chung.
    const sw = el("section","gs-card"); sw.id = "gs-switch"; // Thẻ công tắc.
    const pool = el("section","gs-card"); pool.id = "gs-pool"; // Thẻ 7 tài khoản.
    const facts = el("section","gs-card"); facts.id = "gs-facts"; // Thẻ số liệu thật.
    const tele = el("section","gs-card"); tele.id = "gs-tele"; // Thẻ hiệu suất mô hình.
    add(root,sw,pool,tele,facts,ask,statusBox); // Ghép toàn tab.
    panel.replaceChildren(root); // Đặt vào panel.
    return true; // Dựng xong.
  } // Kết thúc mount.
  async function refresh() { // Tải dữ liệu khi admin mở tab.
    if (!$("han-ai-monitor") && !mount()) return; // Không dựng được thì dừng.
    try {await loadState(); await loadTelemetry(false); await loadFacts(false); setBusy(false);} catch (error) {setStatus(error.message,"error");} // Tải trạng thái rồi số liệu; lỗi thì báo.
  } // Kết thúc refresh.
  function boot() { // Khởi động khi DOM sẵn sàng.
    if (!mount()) return; // Trang học sinh không có panel này.
    document.querySelectorAll('[data-tab="ai-monitor"]').forEach(b=>b.addEventListener("click",()=>{ // Khi admin bấm tab AI Giám sát.
      setTimeout(()=>{ // Đợi trang chuyển tab xong rồi kiểm tra.
        const panel = $("panel-ai-monitor"); // Vùng của tab này.
        if (panel && !panel.classList.contains("active")) { // Trang chưa chuyển sang tab này (nguyên nhân hay gặp: quan_tri.js chưa được cập nhật).
          document.querySelectorAll(".tab-panel").forEach(p=>p.classList.toggle("active",p===panel)); // Ẩn các tab khác, hiện tab này.
          document.querySelectorAll(".tabs .tab").forEach(t=>t.classList.toggle("active",t.dataset.tab==="ai-monitor")); // Đánh dấu đúng nút tab.
        } // Hết phần tự sửa.
      },0); // Chạy ngay sau sự kiện bấm.
      if(!state.loaded||!state.switchInfo){state.loaded=true;refresh();} // Chỉ tải lần đầu khi admin mở tab.
    })); // Hết gắn sự kiện.
    window.HanAiMonitor = {refresh}; // Chỉ xuất hàm làm mới, không xuất token.
    if ($("panel-ai-monitor")?.classList.contains("active")) {state.loaded = true; void refresh();} // Nếu tab đang mở sẵn thì tải ngay.
  } // Kết thúc boot.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",boot,{once:true}); // Chờ HTML nếu chưa xong.
  else boot(); // DOM sẵn thì chạy ngay.
})(); // Kết thúc module AI Giám sát.

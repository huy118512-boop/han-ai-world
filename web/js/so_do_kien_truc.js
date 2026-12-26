(() => { // Bọc toàn bộ trong hàm tự chạy để biến không rò ra ngoài trang admin.
  "use strict"; // Bật chế độ nghiêm ngặt để bắt lỗi sớm.

  const root = document.getElementById("hso-root"); // Thẻ gốc của sơ đồ mới nằm trong tab Sơ đồ.
  if (!root) return; // Trang không có sơ đồ thì thoát, không báo lỗi.

  const panel = document.getElementById("panel-map"); // Panel của tab Sơ đồ, để biết khi nào tab đang hiện.
  const scroll = document.getElementById("hso-scroll"); // Khung cuộn ngang chứa sơ đồ.
  const stage = document.getElementById("hso-stage"); // Sân khấu có kích thước bằng tờ sơ đồ sau khi zoom.
  const sheet = document.getElementById("hso-sheet"); // Tờ sơ đồ rộng 1560px.
  const svg = document.getElementById("hso-svg"); // Lớp SVG để vẽ mũi tên.
  const drawer = document.getElementById("hso-drawer"); // Hộp chú thích khi bấm vào khối.
  const drawerTitle = document.getElementById("hso-drawer-title"); // Chỗ ghi tên khối trong hộp.
  const drawerMeta = document.getElementById("hso-drawer-meta"); // Chỗ ghi nhãn file và hàm trong hộp.
  const drawerBody = document.getElementById("hso-drawer-body"); // Chỗ ghi nội dung giải thích trong hộp.
  const filterBtns = Array.from(root.querySelectorAll(".hso-filter-btn")); // 7 nút lọc luồng.
  const zoomBtns = Array.from(root.querySelectorAll(".hso-zoom-btn")); // Các nút zoom.
  if (!panel || !scroll || !stage || !sheet || !svg || !drawer) return; // Thiếu phần nào thì dừng để không lỗi dây chuyền.

  document.body.appendChild(drawer); // Đưa hộp ra body để không bị thẻ cha cắt hoặc lệch vị trí.

  let activeFilter = "all"; // Chế độ lọc hiện tại, mặc định hiện tổng thể.
  let zoomMode = "fit"; // Chế độ zoom hiện tại, mặc định vừa khung.
  let currentZoom = 1; // Tỷ lệ zoom đang áp dụng.

  const isVisible = () => panel.classList.contains("active") && sheet.offsetWidth > 0; // Chỉ vẽ khi tab Sơ đồ đang mở.

  function createSvg(tag, attrs = {}) { // Tạo phần tử SVG kèm thuộc tính.
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag); // Tạo phần tử đúng vùng tên SVG.
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); // Gán từng thuộc tính.
    return el; // Trả phần tử vừa tạo.
  } // Hết createSvg.

  function getBox(id) { // Lấy tọa độ một khối theo hệ tọa độ của tờ sơ đồ (đã khử zoom).
    const el = document.getElementById(id); // Tìm khối theo id.
    if (!el) return null; // Không có khối thì trả rỗng.
    const sRect = sheet.getBoundingClientRect(); // Khung của tờ sơ đồ trên màn hình.
    const r = el.getBoundingClientRect(); // Khung của khối trên màn hình.
    const scaleX = sRect.width / sheet.offsetWidth || 1; // Tỷ lệ zoom theo chiều ngang.
    const scaleY = sRect.height / sheet.offsetHeight || 1; // Tỷ lệ zoom theo chiều dọc.
    const left = (r.left - sRect.left) / scaleX; // Cạnh trái so với tờ sơ đồ.
    const top = (r.top - sRect.top) / scaleY; // Cạnh trên so với tờ sơ đồ.
    const width = r.width / scaleX; // Chiều rộng thật của khối.
    const height = r.height / scaleY; // Chiều cao thật của khối.
    return { left, top, right: left + width, bottom: top + height, width, height, cx: left + width / 2, cy: top + height / 2 }; // Trả các cạnh và tâm khối.
  } // Hết getBox.

  function drawConnectors() { // Vẽ lại toàn bộ mũi tên nối các khối.
    if (!isVisible()) return; // Tab đang ẩn thì không có kích thước để tính, bỏ qua.
    const w = sheet.offsetWidth; // Chiều rộng tờ sơ đồ.
    const h = sheet.offsetHeight; // Chiều cao tờ sơ đồ.
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`); // Hệ tọa độ SVG trùng với tờ sơ đồ.
    svg.innerHTML = ""; // Xóa mũi tên cũ trước khi vẽ lại.

    const defs = createSvg("defs"); // Vùng khai báo đầu mũi tên.
    [ // Ba nhóm màu mũi tên.
      { id: "hso-arrow-main", color: "#4f46e5" }, // Luồng xử lý chính (tím).
      { id: "hso-arrow-dashed", color: "#b45309" }, // Dự phòng, học nền, đồng bộ, admin (vàng nâu).
      { id: "hso-arrow-garden", color: "#059669" }, // Vườn 2D (xanh lục).
    ].forEach(({ id, color }) => { // Với mỗi nhóm màu tạo hai đầu mũi tên.
      const mEnd = createSvg("marker", { id, viewBox: "0 0 10 10", refX: "8.5", refY: "5", markerWidth: "5.8", markerHeight: "5.8", orient: "auto" }); // Đầu mũi tên ở cuối đường.
      mEnd.appendChild(createSvg("path", { d: "M 0 1.3 L 9 5 L 0 8.7 z", fill: color })); // Hình tam giác chỉ về phía trước.
      defs.appendChild(mEnd); // Thêm vào vùng khai báo.
      const mStart = createSvg("marker", { id: `${id}-start`, viewBox: "0 0 10 10", refX: "1.5", refY: "5", markerWidth: "5.8", markerHeight: "5.8", orient: "auto" }); // Đầu mũi tên ở đầu đường (đường hai chiều).
      mStart.appendChild(createSvg("path", { d: "M 10 1.3 L 1 5 L 10 8.7 z", fill: color })); // Hình tam giác chỉ về phía sau.
      defs.appendChild(mStart); // Thêm vào vùng khai báo.
    }); // Hết vòng tạo đầu mũi tên.
    svg.appendChild(defs); // Gắn vùng khai báo vào SVG.

    const b = (id) => getBox(id); // Viết tắt để gọi cho ngắn.
    const LABEL_FONT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif'; // Phông chữ cho nhãn trên mũi tên.

    function addEdge(d, { style = "main", bidirectional = false, tags = ["all"], label = null, labelPos = null } = {}) { // Vẽ một mũi tên theo đường d.
      const isMatch = activeFilter === "all" || tags.includes(activeFilter); // Mũi tên có thuộc luồng đang lọc không.
      const cls = activeFilter === "all" ? "hso-edge-path" : (isMatch ? "hso-edge-path hso-edge-focused" : "hso-edge-path hso-edge-dimmed"); // Chọn lớp: bình thường, nhấn, hoặc mờ.
      let stroke = "#4f46e5"; // Màu mặc định: luồng chính.
      let dash = "none"; // Mặc định nét liền.
      let markerEnd = "url(#hso-arrow-main)"; // Đầu mũi tên mặc định.
      let markerStart = null; // Mặc định không có đầu mũi tên ở đầu đường.
      if (style === "dashed") { // Kiểu nét đứt vàng nâu.
        stroke = "#b45309"; // Màu vàng nâu.
        dash = "5 3.5"; // Nét đứt.
        markerEnd = "url(#hso-arrow-dashed)"; // Đầu mũi tên vàng nâu.
        if (bidirectional) markerStart = "url(#hso-arrow-dashed-start)"; // Hai chiều thì thêm đầu mũi tên phía đầu.
      } else if (style === "garden") { // Kiểu Vườn 2D xanh lục.
        stroke = "#059669"; // Màu xanh lục.
        dash = "4 3"; // Nét đứt ngắn.
        markerEnd = "url(#hso-arrow-garden)"; // Đầu mũi tên xanh lục.
        if (bidirectional) markerStart = "url(#hso-arrow-garden-start)"; // Hai chiều thì thêm đầu mũi tên phía đầu.
      } // Hết chọn kiểu.
      const attrs = { d, fill: "none", stroke, "stroke-width": style === "main" ? "1.85" : "1.7", "stroke-dasharray": dash, "stroke-linejoin": "round", "stroke-linecap": "round", "marker-end": markerEnd, class: cls }; // Gom thuộc tính của đường.
      if (markerStart) attrs["marker-start"] = markerStart; // Thêm đầu mũi tên phía đầu nếu có.
      svg.appendChild(createSvg("path", attrs)); // Vẽ đường vào SVG.

      if (label && labelPos) { // Có nhãn chữ trên mũi tên thì vẽ thêm.
        const g = createSvg("g", { class: activeFilter === "all" || isMatch ? "" : "hso-edge-dimmed" }); // Nhóm chứa nhãn, mờ theo mũi tên khi lọc.
        const txt = createSvg("text", { x: labelPos.x, y: labelPos.y, "text-anchor": labelPos.anchor || "middle", "font-size": "9", "font-weight": "700", fill: style === "garden" ? "#047857" : (style === "dashed" ? "#92400e" : "#3730a3"), "font-family": LABEL_FONT }); // Chữ nhãn, màu theo kiểu mũi tên.
        if (labelPos.rotate) txt.setAttribute("transform", `rotate(${labelPos.rotate} ${labelPos.x} ${labelPos.y})`); // Xoay chữ nếu nhãn nằm dọc.
        txt.textContent = label; // Nội dung nhãn.
        g.appendChild(txt); // Đưa chữ vào nhóm.
        svg.appendChild(g); // Đưa nhóm vào SVG để đo được kích thước chữ.
        const bb = txt.getBBox(); // Đo khung chữ để vẽ nền phía sau.
        const bg = createSvg("rect", { x: bb.x - 3.5, y: bb.y - 1.2, width: bb.width + 7, height: bb.height + 2.4, rx: "3.5", fill: "#ffffff", "fill-opacity": "0.94", stroke: style === "garden" ? "#6ee7b7" : (style === "dashed" ? "#fcd34d" : "#c7d2fe"), "stroke-width": "0.8" }); // Nền trắng viền nhạt cho nhãn dễ đọc.
        if (labelPos.rotate) bg.setAttribute("transform", `rotate(${labelPos.rotate} ${labelPos.x} ${labelPos.y})`); // Xoay nền cùng góc với chữ.
        g.insertBefore(bg, txt); // Đặt nền nằm dưới chữ.
      } // Hết phần nhãn.
    } // Hết addEdge.

    const student = b("n-student"); // Học sinh.
    const cfWorker = b("n-cf-worker"); // Cloudflare Worker.
    const render = b("n-render"); // Máy chủ Render.
    const endpoint = b("n-endpoint"); // Cổng /api/chat.
    const safety = b("n-safety"); // Safety Check.
    const blocked = b("n-blocked"); // Yêu cầu bị chặn.
    const highrisk = b("n-highrisk"); // Nguy cơ rất cao.
    const writeAlert = b("n-write-alert"); // Ghi cảnh báo.
    const groqErr = b("n-groq-err"); // Nhánh Groq lỗi.
    const offline = b("n-offline"); // Chạy offline.
    const route = b("n-route"); // Phân loại tuyến.
    const qwenRouter = b("n-router-qwen"); // Bộ định tuyến Qwen.
    const laneFast = b("n-lane-fast"); // Làn nhanh.
    const model20b = b("n-model-20b"); // Mô hình 20B.
    const laneRag = b("n-lane-rag"); // Làn Self-RAG.
    const model120b = b("n-model-120b"); // Mô hình 120B.
    const laneWeb = b("n-lane-web"); // Làn tìm web.
    const webSearch = b("n-web-search"); // Tìm kiếm web.
    const verify = b("n-verify"); // Tự kiểm chứng.
    const postcheck = b("n-postcheck"); // Hậu kiểm.
    const retBrowser = b("n-return"); // Trả về trình duyệt.
    const bgSave = b("n-bg-save"); // Lưu và học ở nền.
    const supaSync = b("n-supabase-sync"); // Đồng bộ Supabase.
    const garden = b("n-garden"); // Vườn 2D.
    const supaRpc = b("n-supabase-rpc"); // Supabase RPC.
    const adminAiExt = b("n-admin-ai-ext"); // AI giám sát ngoài.
    const adminPanel = b("n-admin-panel"); // Khung Admin.
    if (!student || !adminPanel) return; // Thiếu khối gốc thì không vẽ để tránh lỗi tọa độ.

    addEdge(`M ${student.right} ${student.cy} L ${cfWorker.left - 3} ${cfWorker.cy}`, { tags: ["all", "ha", "chat", "sos"] }); // Học sinh sang Cloudflare Worker.
    addEdge(`M ${cfWorker.right} ${cfWorker.cy} L ${render.left - 3} ${render.cy}`, { tags: ["all", "ha", "chat", "sos"] }); // Worker sang Render.
    addEdge(`M ${render.right} ${render.cy} L ${endpoint.left - 3} ${endpoint.cy}`, { tags: ["all", "ha", "chat", "sos"] }); // Render sang cổng /api/chat.

    const topBusY = endpoint.bottom + (safety.top - endpoint.bottom) * 0.48; // Độ cao rãnh ngang giữa cổng chat và Safety.
    addEdge(`M ${endpoint.cx} ${endpoint.bottom} L ${endpoint.cx} ${topBusY} L ${safety.cx} ${topBusY} L ${safety.cx} ${safety.top - 3}`, { tags: ["all", "chat", "sos"] }); // Cổng chat xuống Safety Check.

    const midLeftGap = (blocked.right + safety.left) / 2; // Đường dọc giữa cột trái và cột giữa.
    addEdge(`M ${safety.left} ${safety.cy} L ${midLeftGap} ${safety.cy} L ${midLeftGap} ${blocked.cy} L ${blocked.right + 3} ${blocked.cy}`, { tags: ["all", "sos"] }); // Safety sang nhánh bị chặn.
    addEdge(`M ${route.cx} ${safety.bottom} L ${route.cx} ${route.top - 3}`, { tags: ["all", "chat", "sos"] }); // Safety xuống Phân loại tuyến.
    addEdge(`M ${qwenRouter.left} ${qwenRouter.cy} L ${route.right + 3} ${route.cy}`, { tags: ["all", "chat"] }); // Bộ định tuyến Qwen sang Phân loại tuyến.
    addEdge(`M ${route.left} ${route.cy} L ${midLeftGap} ${route.cy} L ${midLeftGap} ${highrisk.cy} L ${highrisk.right + 3} ${highrisk.cy}`, { tags: ["all", "sos"] }); // Phân loại tuyến sang nhánh nguy cơ rất cao.
    addEdge(`M ${highrisk.cx} ${highrisk.bottom} L ${writeAlert.cx} ${writeAlert.top - 3}`, { tags: ["all", "sos"] }); // Nguy cơ rất cao xuống Ghi cảnh báo.

    const alertRailX = writeAlert.left - 11; // Đường dọc sát mép trái cụm cảnh báo.
    addEdge(`M ${writeAlert.left} ${writeAlert.cy + 12} L ${alertRailX} ${writeAlert.cy + 12} L ${alertRailX} ${adminPanel.top - 3}`, { style: "dashed", tags: ["all", "sos", "admin"] }); // Ghi cảnh báo đi xuống khung Admin.

    const laneBusY = route.bottom + (laneFast.top - route.bottom) * 0.5; // Độ cao rãnh ngang chia ba làn.
    addEdge(`M ${route.cx} ${route.bottom} L ${route.cx} ${laneBusY} L ${laneFast.cx} ${laneBusY} L ${laneFast.cx} ${laneFast.top - 3}`, { tags: ["all", "chat"] }); // Rẽ vào làn nhanh.
    addEdge(`M ${route.cx} ${route.bottom} L ${route.cx} ${laneBusY} L ${laneRag.cx} ${laneBusY} L ${laneRag.cx} ${laneRag.top - 3}`, { tags: ["all", "chat"] }); // Rẽ vào làn Self-RAG.
    addEdge(`M ${route.cx} ${route.bottom} L ${route.cx} ${laneBusY} L ${laneWeb.cx} ${laneBusY} L ${laneWeb.cx} ${laneWeb.top - 3}`, { tags: ["all", "chat"] }); // Rẽ vào làn tìm web.

    addEdge(`M ${laneFast.cx} ${laneFast.bottom} L ${model20b.cx} ${model20b.top - 3}`, { tags: ["all", "chat"] }); // Làn nhanh xuống mô hình 20B.
    addEdge(`M ${model20b.cx} ${model20b.bottom} L ${model20b.cx} ${verify.top - 3}`, { tags: ["all", "chat"] }); // Mô hình 20B xuống Tự kiểm chứng.
    addEdge(`M ${laneRag.cx} ${laneRag.bottom} L ${model120b.cx} ${model120b.top - 3}`, { tags: ["all", "chat"] }); // Làn Self-RAG xuống mô hình 120B.
    addEdge(`M ${model120b.cx} ${model120b.bottom} L ${model120b.cx} ${verify.top - 3}`, { tags: ["all", "chat"] }); // Mô hình 120B xuống Tự kiểm chứng.
    addEdge(`M ${laneWeb.cx} ${laneWeb.bottom} L ${webSearch.cx} ${webSearch.top - 3}`, { tags: ["all", "chat"] }); // Làn web xuống Tìm kiếm web.
    addEdge(`M ${webSearch.cx} ${webSearch.bottom} L ${webSearch.cx} ${postcheck.top - 3}`, { tags: ["all", "chat"] }); // Tìm kiếm web xuống Hậu kiểm.
    addEdge(`M ${verify.cx} ${verify.bottom} L ${verify.cx} ${postcheck.top - 3}`, { tags: ["all", "chat"] }); // Tự kiểm chứng xuống Hậu kiểm.

    const postBusY = postcheck.bottom + (retBrowser.top - postcheck.bottom) * 0.5; // Độ cao rãnh ngang sau Hậu kiểm.
    addEdge(`M ${postcheck.cx} ${postcheck.bottom} L ${postcheck.cx} ${postBusY} L ${retBrowser.cx} ${postBusY} L ${retBrowser.cx} ${retBrowser.top - 3}`, { tags: ["all", "chat"] }); // Hậu kiểm sang Trả về trình duyệt.
    addEdge(`M ${postcheck.cx} ${postcheck.bottom} L ${postcheck.cx} ${postBusY} L ${bgSave.cx} ${postBusY} L ${bgSave.cx} ${bgSave.top - 3}`, { tags: ["all", "chat", "ha", "admin"] }); // Hậu kiểm sang Lưu và học ở nền.

    addEdge(`M ${bgSave.cx} ${bgSave.bottom} L ${bgSave.cx} ${supaSync.top - 3}`, { style: "dashed", tags: ["all", "ha", "chat"] }); // Lưu nền sang đồng bộ Supabase.
    addEdge(`M ${supaSync.cx} ${supaSync.bottom} L ${supaSync.cx} ${adminPanel.top - 3}`, { style: "dashed", tags: ["all", "admin", "ha"], label: "Mã hóa ẩn danh · Cảm xúc · Học chờ duyệt", labelPos: { x: supaSync.cx, y: (supaSync.bottom + adminPanel.top) / 2 + 2 } }); // Supabase xuống Admin kèm nhãn.

    const fbMidX = (groqErr.right + verify.left) / 2; // Đường dọc giữa nhánh Groq lỗi và Tự kiểm chứng.
    addEdge(`M ${groqErr.right} ${groqErr.cy} L ${fbMidX} ${groqErr.cy} L ${fbMidX} ${verify.cy} L ${verify.left - 3} ${verify.cy}`, { style: "dashed", tags: ["all", "ha", "chat"] }); // Dự phòng từ Groq lỗi sang Tự kiểm chứng.
    addEdge(`M ${offline.right} ${postcheck.cy} L ${postcheck.left - 3} ${postcheck.cy}`, { style: "dashed", tags: ["all", "ha", "sos"] }); // Chạy offline sang Hậu kiểm.

    const rightGapX = (bgSave.right + garden.left) / 2; // Đường dọc giữa cột 2 và cột Vườn 2D.
    addEdge(`M ${bgSave.right + 3} ${bgSave.cy} L ${rightGapX} ${bgSave.cy} L ${rightGapX} ${garden.cy} L ${garden.left - 3} ${garden.cy}`, { style: "garden", bidirectional: true, tags: ["all", "garden", "chat"], label: "Vườn 2D ↔ Hân AI", labelPos: { x: rightGapX, y: (bgSave.cy + garden.cy) / 2, rotate: -90 } }); // Nối hai chiều Vườn 2D với Hân AI.
    addEdge(`M ${garden.cx} ${garden.bottom} L ${supaRpc.cx} ${supaRpc.top - 3}`, { style: "garden", tags: ["all", "garden", "ha"] }); // Vườn 2D xuống Supabase RPC.

    addEdge(`M ${adminAiExt.cx} ${adminAiExt.bottom} L ${adminAiExt.cx} ${adminPanel.top - 3}`, { style: "dashed", tags: ["all", "admin"], label: "Chỉ đọc (7 tài khoản AI)", labelPos: { x: adminAiExt.cx, y: (adminAiExt.bottom + adminPanel.top) / 2 + 2 } }); // AI giám sát xuống Admin (chỉ đọc).

    const outerLeftX = 16; // Hành lang trái cho mũi tên ngược từ Admin về học sinh.
    addEdge(`M ${adminPanel.left} ${adminPanel.top + 36} L ${outerLeftX} ${adminPanel.top + 36} L ${outerLeftX} ${student.cy} L ${student.left - 3} ${student.cy}`, { style: "dashed", tags: ["all", "admin"], label: "Admin nhắn hộp thư · Duyệt tài khoản · Đặt hạn mức", labelPos: { x: outerLeftX + 10, y: (student.cy + adminPanel.top) / 2, rotate: -90 } }); // Admin gửi ngược xuống học sinh.
  } // Hết drawConnectors.

  function applyFilter(filter) { // Tô sáng một luồng, làm mờ phần còn lại.
    activeFilter = filter; // Ghi nhớ chế độ lọc.
    filterBtns.forEach((btn) => btn.classList.toggle("hso-active", btn.dataset.filter === filter)); // Nút đang chọn có nền đậm.
    root.querySelectorAll(".hso-node-box, .hso-c-admin-shell, .hso-admin-subcard").forEach((el) => { // Duyệt mọi khối trên sơ đồ.
      const tags = (el.dataset.tags || "all").split(","); // Các luồng mà khối này thuộc về.
      el.classList.remove("hso-is-dimmed", "hso-is-focused"); // Xóa trạng thái cũ.
      if (filter === "all") return; // Chế độ tổng thể thì không nhấn, không mờ.
      el.classList.add(tags.includes(filter) ? "hso-is-focused" : "hso-is-dimmed"); // Khối thuộc luồng thì nhấn, không thì mờ.
    }); // Hết duyệt khối.
    drawConnectors(); // Vẽ lại mũi tên theo bộ lọc mới.
  } // Hết applyFilter.

  function applyZoom(mode) { // Đổi tỷ lệ hiển thị tờ sơ đồ.
    zoomMode = mode; // Ghi nhớ chế độ zoom.
    zoomBtns.forEach((btn) => btn.classList.toggle("hso-active", btn.dataset.zoom === String(mode))); // Nút đang chọn có nền đậm.
    if (!isVisible()) return; // Tab đang ẩn thì chờ lúc hiện mới tính.
    const sheetW = sheet.offsetWidth || 1560; // Chiều rộng gốc của tờ sơ đồ.
    const fit = (scroll.clientWidth - 26) / sheetW; // Tỷ lệ để vừa chiều rộng khung (trừ lề trong).
    currentZoom = mode === "fit" ? Math.min(1, Math.max(0.4, fit)) : parseFloat(mode); // Vừa khung thì tự tính, còn lại lấy số cố định.
    sheet.style.transform = `scale(${currentZoom})`; // Thu phóng tờ sơ đồ.
    stage.style.width = `${sheetW * currentZoom}px`; // Sân khấu rộng đúng bằng tờ sơ đồ sau zoom.
    stage.style.height = `${sheet.offsetHeight * currentZoom}px`; // Sân khấu cao đúng bằng tờ sơ đồ sau zoom.
    requestAnimationFrame(drawConnectors); // Vẽ mũi tên sau khi trình duyệt dàn xong bố cục.
  } // Hết applyZoom.

  function refresh() { // Tính lại zoom và mũi tên khi tab hiện hoặc khung đổi kích thước.
    if (!isVisible()) return; // Tab đang ẩn thì thôi.
    applyZoom(zoomMode); // Áp lại zoom, hàm này tự vẽ lại mũi tên.
  } // Hết refresh.

  function openDrawer(el) { // Mở hộp chú thích cho khối vừa bấm.
    const titleEl = el.querySelector(".hso-node-title") || el.querySelector("div"); // Lấy tiêu đề của khối.
    drawerTitle.textContent = titleEl ? titleEl.textContent.trim().slice(0, 90) : "Chi tiết thành phần"; // Ghi tên khối, cắt tối đa 90 ký tự.
    drawerMeta.innerHTML = ""; // Không hiện tên file/hàm kỹ thuật nữa cho dễ đọc.
    drawerMeta.style.display = "none"; // Ẩn hàng nhãn để không chừa khoảng trống.
    drawerBody.textContent = el.dataset.detail || ""; // Ghi nội dung giải thích.
    drawer.classList.add("hso-open"); // Hiện hộp.
  } // Hết openDrawer.

  function printSheet() { // In tờ sơ đồ khổ A4 ngang mà không in cả trang admin.
    const link = document.querySelector('link[href*="so_do_kien_truc.css"]'); // Tìm thẻ CSS của sơ đồ để khung in dùng lại.
    if (!link) return; // Không thấy CSS thì không in để khỏi ra trang xấu.
    const clone = sheet.cloneNode(true); // Sao chép tờ sơ đồ (kèm mũi tên đã vẽ).
    clone.removeAttribute("style"); // Bỏ zoom và vị trí đang dùng trên màn hình.
    const frame = document.createElement("iframe"); // Tạo khung ẩn để in riêng.
    frame.setAttribute("aria-hidden", "true"); // Khung ẩn không cần đọc bằng trình đọc màn hình.
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; // Giấu khung.
    document.body.appendChild(frame); // Thêm khung vào trang.
    const doc = frame.contentDocument; // Tài liệu bên trong khung.
    doc.open(); // Mở tài liệu để ghi.
    doc.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Sơ đồ kiến trúc Hân AI</title><link rel="stylesheet" href="${link.href}"><style>@page{size:A4 landscape;margin:5mm}html,body{margin:0;background:#fff}</style></head><body><div id="hso-root" class="hso-printdoc">${clone.outerHTML}</div></body></html>`); // Ghi trang in gồm CSS sơ đồ và tờ sơ đồ.
    doc.close(); // Đóng tài liệu.
    let printed = false; // Cờ để chỉ in một lần.
    const go = () => { // Hàm in thật sự.
      if (printed) return; // Đã in rồi thì thôi.
      printed = true; // Đánh dấu đã in.
      frame.contentWindow.addEventListener("afterprint", () => frame.remove()); // In xong thì gỡ khung.
      frame.contentWindow.focus(); // Đưa tiêu điểm vào khung để in đúng nội dung.
      frame.contentWindow.print(); // Mở hộp thoại in.
      setTimeout(() => frame.remove(), 60000); // Dự phòng: sau 60 giây tự gỡ khung nếu chưa gỡ.
    }; // Hết hàm in.
    const printLink = doc.querySelector("link"); // Thẻ CSS trong khung in.
    printLink.addEventListener("load", () => setTimeout(go, 150)); // CSS tải xong thì in.
    setTimeout(go, 2000); // Dự phòng: quá 2 giây vẫn in dù CSS chưa báo tải xong.
  } // Hết printSheet.

  root.querySelectorAll("[data-detail]").forEach((el) => el.addEventListener("click", (e) => { // Bấm vào khối có ghi chú thì mở hộp.
    e.stopPropagation(); // Không để cú bấm này đóng hộp ngay lập tức.
    openDrawer(el); // Mở hộp cho khối vừa bấm.
  })); // Hết gắn sự kiện bấm khối.
  document.getElementById("hso-drawer-close")?.addEventListener("click", () => drawer.classList.remove("hso-open")); // Nút ✕ đóng hộp.
  document.addEventListener("click", (e) => { if (!drawer.contains(e.target)) drawer.classList.remove("hso-open"); }); // Bấm ra ngoài thì đóng hộp.
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") drawer.classList.remove("hso-open"); }); // Nhấn Esc thì đóng hộp.
  filterBtns.forEach((btn) => btn.addEventListener("click", () => applyFilter(btn.dataset.filter))); // Bấm nút lọc thì đổi luồng tô sáng.
  zoomBtns.forEach((btn) => btn.addEventListener("click", () => applyZoom(btn.dataset.zoom))); // Bấm nút zoom thì đổi tỷ lệ.
  document.getElementById("hso-print")?.addEventListener("click", printSheet); // Bấm nút in thì in tờ sơ đồ.

  new MutationObserver(() => { if (panel.classList.contains("active")) setTimeout(refresh, 40); }).observe(panel, { attributes: true, attributeFilter: ["class"] }); // Khi tab Sơ đồ được mở thì tính lại zoom và vẽ mũi tên.
  if (window.ResizeObserver) new ResizeObserver(() => { if (zoomMode === "fit") refresh(); }).observe(scroll); // Khung đổi kích thước thì chỉnh lại nếu đang ở chế độ vừa khung.
  window.addEventListener("resize", () => requestAnimationFrame(refresh)); // Cửa sổ đổi kích thước thì tính lại.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(refresh, 60)); // Phông tải xong thì tính lại vì kích thước khối có thể đổi.
  setTimeout(refresh, 200); // Lần tính đầu tiên phòng khi tab Sơ đồ đang mở sẵn.
})(); // Hết hàm tự chạy.

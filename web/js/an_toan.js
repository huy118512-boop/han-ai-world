/*
 * ============================================================
 * SƠ ĐỒ LUỒNG HOẠT ĐỘNG CỦA FILE AN_TOAN.JS
 * ============================================================
 *
 * ĐẦU VÀO: Trang web tải xong + người dùng nhấn nút .call-111-btn
 *                         |
 *                         v
 *             [Khởi tạo và gắn sự kiện]
 *                         |
 *                         v
 *              [Kiểm tra thiết bị]
 *                  /          \
 *                 /            \
 *                v              v
 *          MOBILE/TABLET       MÁY TÍNH
 *                |              |
 *                v              v
 *       Giữ hành vi href     Chặn điều hướng
 *          "tel:111"           "tel:111"
 *                |              |
 *                v              v
 *       Trình duyệt xử lý   Mở hộp thoại (Modal)
 *       liên kết gọi số           |
 *                                  v
 *                       Sao chép số điện thoại 111
 *                                  |
 *                                  v
 *                       Thông báo thành công/thất bại
 *
 * ĐẦU RA:
 * - Điện thoại/máy tính bảng: giữ nguyên hành vi của href="tel:111".
 * - Máy tính: hiển thị hộp thoại để người dùng sao chép số 111.
 * - Có thể đóng hộp thoại bằng nút đóng, nhấn nền bên ngoài
 *   hoặc nhấn phím Escape.
 *
 * ============================================================
 */

(() => { // Tạo hàm tự chạy để gom code, tránh làm các biến bên trong bị trùng với file khác.
  "use strict"; // Bật chế độ nghiêm ngặt, giúp phát hiện một số lỗi JavaScript dễ bị bỏ qua.

  const state = { // Lưu trạng thái hoạt động chung của chức năng gọi 111.
    initialized: false, // Đánh dấu đã khởi tạo hay chưa, tránh gắn sự kiện nhiều lần.
    lastTrigger: null, // Lưu phần tử được chọn trước khi mở hộp thoại để trả lại vị trí focus.
  }; // Kết thúc phần khai báo trạng thái.

  const $ = (id) => document.getElementById(id); // Hàm rút gọn để tìm phần tử HTML theo ID, tránh viết document.getElementById nhiều lần.

  function isMobileDeviceForCall() { // Kiểm tra thiết bị hiện tại có phải điện thoại hoặc máy tính bảng hay không.
    const ua = String(navigator.userAgent || ""); // Lấy thông tin trình duyệt và chuyển thành chuỗi để kiểm tra.
    const uaDataMobile = Boolean(navigator.userAgentData?.mobile); // Kiểm tra trình duyệt có báo thiết bị là điện thoại hay không; Boolean ép kết quả về true/false.
    const uaIsMobile = /Android|iPhone|iPod|IEMobile|Windows Phone|Mobile/i.test(ua); // Dò các từ khóa phổ biến của thiết bị di động trong thông tin trình duyệt.
    const isIPadLike = /iPad/i.test(ua) || // Kiểm tra iPad theo thông tin trình duyệt.
      (/Macintosh/i.test(ua) && Number(navigator.maxTouchPoints || 0) > 1); // Một số iPad giả dạng máy Mac nên kiểm tra thêm khả năng cảm ứng để nhận diện.
    const coarsePointer = typeof window.matchMedia === "function" && // Kiểm tra trình duyệt có hỗ trợ matchMedia trước khi sử dụng.
      window.matchMedia("(pointer: coarse)").matches; // Nhận biết thiết bị dùng kiểu điều khiển cảm ứng thay vì chuột chính xác.
    const smallTouchViewport = coarsePointer && window.innerWidth <= 900 && // Kiểm tra màn hình có chiều rộng không quá 900px và dùng kiểu điều khiển cảm ứng.
      Number(navigator.maxTouchPoints || 0) > 0; // Xác nhận thiết bị thực sự hỗ trợ ít nhất một điểm chạm.

    return uaDataMobile || uaIsMobile || isIPadLike || smallTouchViewport; // Chỉ cần một cách nhận diện cho kết quả đúng thì xem là thiết bị di động; dùng nhiều dấu hiệu để hỗ trợ nhiều trình duyệt khác nhau.
  } // Kết thúc hàm kiểm tra thiết bị.

  function setModal(open) { // Hàm dùng chung để mở hoặc đóng hộp thoại; open=true là mở, false là đóng.
    const modal = $("call111Modal"); // Tìm phần tử HTML chứa hộp thoại gọi 111.
    if (!modal) return; // Nếu trang không có hộp thoại thì dừng, tránh lỗi khi truy cập phần tử không tồn tại.

    modal.classList.toggle("open", open); // Thêm class open khi mở và xóa class này khi đóng để CSS thay đổi giao diện.
    modal.setAttribute("aria-hidden", open ? "false" : "true"); // Báo cho công nghệ hỗ trợ biết hộp thoại đang hiện hay đang ẩn.
    document.body.classList.toggle("call111-modal-open", open); // Đánh dấu trạng thái hộp thoại trên body để CSS có thể xử lý giao diện trang.

    if (open) { // Nếu đang yêu cầu mở hộp thoại thì thực hiện phần chuẩn bị mở.
      state.lastTrigger = document.activeElement instanceof HTMLElement // Kiểm tra phần tử đang được focus có phải phần tử HTML hay không.
        ? document.activeElement // Nếu đúng thì lưu lại phần tử đó để sau này trả focus về đúng vị trí.
        : null; // Nếu không phải phần tử HTML thì lưu null để tránh lỗi.
      window.setTimeout(() => $("copyCall111Btn")?.focus(), 0); // Sau khi mở hộp thoại, chuyển focus đến nút sao chép để người dùng thao tác thuận tiện.
    } else { // Nếu không mở thì thực hiện các bước đóng hộp thoại.
      const status = $("call111Status"); // Tìm khu vực đang hiển thị thông báo sao chép thành công hoặc thất bại.
      if (status) status.textContent = ""; // Nếu khu vực thông báo tồn tại thì xóa nội dung cũ để lần mở sau không bị sót thông báo.
      window.setTimeout(() => state.lastTrigger?.focus?.(), 0); // Trả focus về phần tử đã được chọn trước khi mở hộp thoại; dùng ?. để tránh lỗi nếu phần tử không còn tồn tại.
      state.lastTrigger = null; // Xóa phần tử đã lưu vì việc đóng hộp thoại đã hoàn tất.
    } // Kết thúc nhánh xử lý mở hoặc đóng hộp thoại.
  } // Kết thúc hàm điều khiển hộp thoại.

  function openCall111Modal() { // Hàm mở hộp thoại gọi 111 để các phần khác của chương trình có thể gọi lại.
    setModal(true); // Gọi hàm dùng chung với true để chuyển hộp thoại sang trạng thái mở.
  } // Kết thúc hàm mở hộp thoại.

  function closeCall111Modal() { // Hàm đóng hộp thoại gọi 111.
    setModal(false); // Gọi hàm dùng chung với false để chuyển hộp thoại sang trạng thái đóng.
  } // Kết thúc hàm đóng hộp thoại.

  async function copy111() { // Hàm sao chép số 111 vào bộ nhớ tạm; async cho phép dùng await khi chờ trình duyệt xử lý.
    const status = $("call111Status"); // Tìm phần tử HTML dùng để hiển thị kết quả sao chép.
    if (!status) return; // Nếu không có nơi hiển thị kết quả thì dừng, tránh thao tác trên phần tử không tồn tại.

    const setStatus = (text, ok) => { // Tạo hàm nhỏ để cập nhật nội dung và màu thông báo, tránh lặp code ở nhiều chỗ.
      status.textContent = text; // Ghi nội dung thông báo ra giao diện.
      status.className = `admin-status call111-status ${ok ? "success" : "error"}`; // Gán class thành success nếu thành công, ngược lại là error để CSS hiển thị phù hợp.
    }; // Kết thúc hàm cập nhật thông báo.

    try { // Bắt đầu thử sao chép số điện thoại bằng các cách khác nhau để tránh lỗi làm dừng chương trình.
      if (navigator.clipboard?.writeText) { // Kiểm tra trình duyệt có hỗ trợ Clipboard API hiện đại hay không.
        await navigator.clipboard.writeText("111"); // Yêu cầu trình duyệt sao chép chuỗi 111 vào bộ nhớ tạm và chờ hoàn tất.
        setStatus("Đã sao chép số 111. Cậu có thể gửi số này sang điện thoại.", true); // Hiển thị thông báo thành công cho người dùng.
        return; // Đã sao chép thành công nên kết thúc hàm, không cần chạy cách dự phòng.
      } // Kết thúc phần kiểm tra Clipboard API.

      const helper = document.createElement("textarea"); // Tạo ô nhập văn bản tạm để hỗ trợ trình duyệt không có Clipboard API hiện đại.
      helper.value = "111"; // Đưa số 111 vào ô văn bản tạm để chuẩn bị sao chép.
      helper.setAttribute("readonly", ""); // Đặt ô ở chế độ chỉ đọc để tránh người dùng vô tình sửa nội dung.
      helper.style.position = "fixed"; // Cố định vị trí ô tạm để không làm thay đổi bố cục trang.
      helper.style.opacity = "0"; // Làm ô tạm trong suốt để người dùng không nhìn thấy.
      document.body.appendChild(helper); // Đưa ô tạm vào trang vì một số trình duyệt yêu cầu phần tử phải nằm trong DOM mới sao chép được.
      helper.select(); // Chọn toàn bộ số 111 trong ô văn bản tạm.
      const copied = document.execCommand?.("copy"); // Dùng cách sao chép cũ của trình duyệt làm phương án dự phòng; kết quả cho biết thao tác có thành công hay không.
      helper.remove(); // Xóa ô văn bản tạm sau khi đã thử sao chép để không để lại phần tử thừa trên trang.

      if (copied) { // Kiểm tra lệnh sao chép dự phòng có trả về kết quả thành công hay không.
        setStatus("Đã sao chép số 111. Cậu có thể gửi số này sang điện thoại.", true); // Nếu thành công thì hiển thị thông báo xác nhận.
      } else { // Nếu lệnh sao chép không thành công thì chuyển sang xử lý lỗi.
        throw new Error("clipboard unavailable"); // Chủ động tạo lỗi để đưa chương trình xuống khối catch và hiển thị thông báo thất bại.
      } // Kết thúc phần kiểm tra kết quả sao chép dự phòng.
    } catch (_) { // Bắt lỗi nếu cả cách sao chép hiện đại và cách dự phòng đều không thực hiện được.
      setStatus("Không thể sao chép tự động. Số cần gọi là 111.", false); // Thông báo không sao chép được nhưng vẫn cho người dùng biết số cần gọi.
    } // Kết thúc phần xử lý lỗi sao chép.
  } // Kết thúc hàm sao chép số 111.

  function handleCallClick(event) { // Hàm xử lý sự kiện khi người dùng nhấn vào nút gọi 111.
    if (isMobileDeviceForCall()) { // Kiểm tra thiết bị có phải điện thoại hoặc máy tính bảng hay không.
      // Mobile/tablet: giữ nguyên hành vi tự nhiên của href="tel:111".
      return; // Không chặn hành động mặc định để trình duyệt tự xử lý liên kết gọi điện trên thiết bị di động.
    } // Kết thúc nhánh dành cho điện thoại và máy tính bảng.

    // Desktop: không để trình duyệt thử điều hướng sang tel:111.
    event.preventDefault(); // Hủy hành vi mặc định của liên kết tel trên máy tính vì máy tính có thể không có ứng dụng gọi điện phù hợp.
    openCall111Modal(); // Thay vì chuyển sang ứng dụng gọi điện, mở hộp thoại để người dùng xem và sao chép số 111.
  } // Kết thúc hàm xử lý khi nhấn nút gọi.

  function init() { // Hàm khởi tạo chức năng: tìm các nút và đăng ký những sự kiện cần thiết.
    if (state.initialized) return; // Nếu đã khởi tạo rồi thì dừng, tránh gắn sự kiện trùng lặp khi init bị gọi nhiều lần.
    state.initialized = true; // Đánh dấu đã khởi tạo để những lần gọi sau không chạy lại phần đăng ký sự kiện.

    document.querySelectorAll(".call-111-btn").forEach((button) => { // Tìm tất cả phần tử có class call-111-btn và duyệt từng nút để gắn sự kiện.
      button.addEventListener("click", handleCallClick, { passive: false }); // Khi nhấn nút thì chạy handleCallClick; passive:false cho phép dùng preventDefault() để chặn hành vi mặc định trên máy tính.
    }); // Kết thúc việc gắn sự kiện cho các nút gọi 111.

    $("closeCall111")?.addEventListener("click", closeCall111Modal); // Gắn sự kiện đóng hộp thoại cho nút có ID closeCall111; nếu không có nút thì bỏ qua.
    $("closeCall111Btn")?.addEventListener("click", closeCall111Modal); // Gắn thêm sự kiện đóng cho nút có ID closeCall111Btn; ?. giúp tránh lỗi khi phần tử không tồn tại.
    $("copyCall111Btn")?.addEventListener("click", copy111); // Khi nhấn nút sao chép thì gọi hàm copy111 để sao chép số điện thoại.

    $("call111Modal")?.addEventListener("click", (event) => { // Gắn sự kiện click cho toàn bộ hộp thoại để hỗ trợ đóng khi nhấn vùng nền bên ngoài.
      if (event.target === $("call111Modal")) closeCall111Modal(); // Chỉ đóng khi người dùng nhấn đúng vùng nền của hộp thoại, không đóng khi nhấn nội dung bên trong.
    }); // Kết thúc sự kiện nhấn vào vùng hộp thoại.

    document.addEventListener("keydown", (event) => { // Theo dõi thao tác nhấn phím trên toàn bộ trang.
      if (event.key === "Escape" && $("call111Modal")?.classList.contains("open")) { // Chỉ xử lý khi người dùng nhấn Escape và hộp thoại đang mở.
        event.preventDefault(); // Ngăn hành vi mặc định của phím Escape trong trường hợp này.
        closeCall111Modal(); // Đóng hộp thoại khi người dùng nhấn Escape.
      } // Kết thúc điều kiện kiểm tra phím Escape.
    }); // Kết thúc việc đăng ký sự kiện bàn phím.
  } // Kết thúc hàm khởi tạo.

  window.anToan = { // Đưa một số hàm ra đối tượng anToan trên window để các file JavaScript khác có thể gọi khi cần.
    isMobileDeviceForCall, // Cho phép bên ngoài gọi hàm kiểm tra thiết bị di động.
    openCall111Modal, // Cho phép bên ngoài chủ động mở hộp thoại gọi 111.
    closeCall111Modal, // Cho phép bên ngoài chủ động đóng hộp thoại gọi 111.
  }; // Kết thúc đối tượng anToan được công khai trên window.

  if (document.readyState === "loading") { // Kiểm tra HTML đã tải xong chưa; loading nghĩa là trình duyệt vẫn đang đọc và tạo DOM.
    document.addEventListener("DOMContentLoaded", init, { once: true }); // Nếu DOM chưa sẵn sàng thì chờ sự kiện DOMContentLoaded rồi khởi tạo đúng một lần.
  } else { // Nếu DOM đã được tạo xong trước khi file JavaScript chạy thì không cần chờ thêm.
    init(); // Khởi tạo ngay để các nút hoạt động mà không phải đợi sự kiện DOMContentLoaded.
  } // Kết thúc phần kiểm tra thời điểm khởi tạo.
})(); // Gọi hàm tự chạy, hoàn tất việc đăng ký chức năng an toàn gọi 111.
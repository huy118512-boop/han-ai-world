/*
 * SƠ ĐỒ LUỒNG XỬ LÝ HÂN LIVE v5 (SINGLE-FRAME)
 *
 * ĐẦU VÀO:
 *   Camera video + sự kiện cử chỉ/khuôn mặt/tư thế (MediaPipe local)
 *   Transcript từ nhận dạng giọng nói + cấu hình xưng hô/persona
 *
 *   Camera/MediaPipe ──> Gesture/Face/Pose ──> Event + ROI + Attention
 *                                                |
 * Speech START ──> Chụp đúng 1 snapshot ──────────+
 *                                                v
 * Transcript interim ──> Cập nhật World Model (KHÔNG gọi Vision)
 * Transcript final ──> Phân loại ý định ──> Router /api/live/decide
 *                              |
 *              +---------------+-------------------+
 *              |               |                   |
 *           Ngắt lời         Nói lại             Cần Vision
 *              |               |                   |
 *          Dừng TTS        Trả lời cũ       Dùng snapshot đã chụp
 *                                                  |
 *                                      POST /api/vision đúng 1 lần
 *                                                  |
 *                                      Nhận phản hồi + cập nhật state
 *                                                  |
 * ĐẦU RA: câu trả lời / hành động / trạng thái phiên được đồng bộ server
 *
 * DỰ PHÒNG: MediaPipe lỗi -> vẫn chạy single-frame; GPU lỗi -> thử CPU.
 */

(() => {
  'use strict';

  /*
   * HÂN LIVE v5 — SINGLE-FRAME PER UTTERANCE
   *
   * Giữ nguyên kiến trúc v5:
   *   OBSERVE -> UNDERSTAND -> PLAN -> ACT -> VERIFY
   * nhưng Vision AI chỉ nhận ĐÚNG 1 ảnh cho mỗi lượt nói.
   *
   * MediaPipe vẫn chạy local để lấy event/ROI/attention; nó KHÔNG gửi
   * chuỗi frame lên AI. Khi speechstart xảy ra, runtime chụp 1 frame duy nhất,
   * giữ frame đó xuyên suốt lượt nói, rồi gửi đúng 1 lần ở speech end.
   */

  const MP_VERSION = '1.0.1'; // Phiên bản MediaPipe Tasks Vision đang sử dụng.
  const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`; // Địa chỉ thư mục WASM để MediaPipe chạy các mô hình Vision trong trình duyệt.
  const MODELS = { // Gom các đường dẫn model vào một object để dễ quản lý.
    gesture: 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task', // Model nhận diện cử chỉ bàn tay.
    face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', // Model nhận diện các điểm mốc trên khuôn mặt.
    pose: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' // Model nhận diện các điểm mốc tư thế cơ thể.
  }; // Kết thúc danh sách model.

  const EVENT_COOLDOWN = 750; // Hai lần phát cùng một loại sự kiện phải cách nhau ít nhất 750 ms.
  const MIN_CONF = 0.62; // Chỉ nhận sự kiện có độ tin cậy từ 0.62 trở lên.
  const MAX_IMAGE_W = 768; // Ảnh gửi Vision có chiều rộng tối đa 768 pixel để giảm dung lượng.
  const JPEG_QUALITY = 0.76; // Chất lượng JPEG 0.76 là mức cân bằng giữa dung lượng và độ rõ.
  const EXERCISE_RE = /(giải|giai|bài này|bai nay|câu này|cau nay|bài tập|bai tap|bài toán|bai toan|làm bài|lam bai|làm câu|lam cau|giải chi tiết|giai chi tiet|đáp án|dap an)/i; // Từ khóa giúp nhận ra người dùng đang hỏi bài tập hoặc yêu cầu giải bài.
  // Từ ngắt lời đứng riêng; bỏ 'cho' ("giải cho tớ") và 'dung' ("nội dung") vì khớp nhầm.
  const STOP_RE = /(?<![\p{L}\p{N}])(khoan|đợi|doi|chờ|dừng|stop)(?![\p{L}\p{N}])/iu; // Regex nhận diện lệnh ngắt lời; cờ u hỗ trợ Unicode và i không phân biệt hoa thường.
  const ROI_TTL_MS = 8000; // vùng chỉ tay chỉ có giá trị trong 8 giây
  const CONTINUE_RE = /(tiếp|tiep|tiếp đi|tiep di|tiếp tục|tiep tuc)/i; // Nhận diện yêu cầu tiếp tục nhiệm vụ.
  const REPEAT_RE = /(nói lại|noi lai|nhắc lại|nhac lai|lặp lại|lap lai)/i; // Nhận diện yêu cầu đọc/nói lại nội dung trước đó.

  const api = (p) => `${window.__giaHanApiBase || ''}${p}`; // Ghép đường dẫn API cơ sở với endpoint được truyền vào.
  const uid = () => crypto.randomUUID?.() || `live-${Date.now()}-${Math.random().toString(36).slice(2)}`; // Tạo ID duy nhất; ưu tiên UUID, nếu trình duyệt không hỗ trợ thì tự tạo ID dự phòng.
  const clamp = (v) => Math.max(0, Math.min(1, Number(v) || 0)); // Ép giá trị về khoảng 0..1 để chuẩn hóa tọa độ/độ tin cậy.
  const dist = (a, b) => Math.hypot((a?.x || 0) - (b?.x || 0), (a?.y || 0) - (b?.y || 0)); // Tính khoảng cách Euclid giữa hai điểm x-y.
  const avg = (a, b) => ({ x: ((a?.x || 0) + (b?.x || 0)) / 2, y: ((a?.y || 0) + (b?.y || 0)) / 2 }); // Tính điểm giữa của hai tọa độ.
  const authHeaders = () => { // Tạo hàm lấy header xác thực để gửi token khi gọi API.
    const t = localStorage.getItem('giahan_auth_token_v1') || ''; // Đọc token đăng nhập đã lưu trong localStorage; không có thì dùng chuỗi rỗng.
    return t ? { Authorization: `Bearer ${t}` } : {}; // Có token thì gửi Bearer token, không có thì không thêm header Authorization.
  };

  // Lấy cách xưng hô người dùng đã chọn trong Cài đặt (nếu có) để các câu báo lỗi ở trình duyệt không xưng sai.
  // Cùng quy tắc với set_fixed_address ở server: Hân tự xưng = user_calls_han, Hân gọi người dùng = han_calls_user.
  // Lý do: gom quy tắc xưng hô vào một hàm; không viết cứng trong từng thông báo vì người dùng có thể tùy chỉnh cách gọi.
  function liveNames() { // Lấy cách xưng hô tùy chỉnh; dùng mặc định nếu người dùng chưa cài.
    let me = 'Hân'; // Tên Hân tự xưng mặc định.
    let you = 'cậu'; // Cách Hân gọi người dùng mặc định.
    try { // Bắt lỗi cấu hình xưng hô để lỗi cài đặt không làm dừng runtime.
      const a = typeof window.getAddressingPayload21 === 'function' ? window.getAddressingPayload21() : null; // Chỉ gọi hàm lấy cấu hình nếu nó thực sự tồn tại.
      if (a && String(a.addressing_mode || '').toLowerCase() === 'custom') { // Chỉ áp dụng tên riêng khi chế độ xưng hô là custom.
        const meRaw = String(a.user_calls_han || '').trim(); // Lấy tên mà người dùng muốn Hân tự xưng.
        const youRaw = String(a.han_calls_user || '').trim(); // Lấy cách gọi mà Hân dùng với người dùng.
        if (meRaw && youRaw) { // Chỉ dùng cấu hình khi cả hai cách xưng hô đều có giá trị.
          me = meRaw.toLowerCase() === 'hân' ? 'Hân' : meRaw.toLowerCase(); // Chuẩn hóa tên Hân, còn tên khác chuyển về chữ thường.
          you = youRaw.toLowerCase(); // Chuẩn hóa cách gọi người dùng về chữ thường.
        }
      }
    } catch (_) {} // Bỏ qua lỗi đọc cấu hình; giữ nguyên tên mặc định.
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1); // Viết hoa chữ cái đầu để dùng ở đầu câu.
    return { me, you, Me: cap(me), You: cap(you) }; // Trả cả dạng thường và dạng viết hoa để ghép câu tự nhiên.
  }

  // Lý do: dùng thứ tự ưu tiên rõ ràng để lệnh ngắt/nói lại không bị hiểu thành câu hỏi Vision; không gọi AI để phân loại vì tốn thời gian và request.
  function intentOf(text, hasRoi) { // Phân loại ý định từ nội dung người dùng nói và trạng thái có ROI.
    const q = String(text || '').toLowerCase(); // Đưa đầu vào về chuỗi, chuyển chữ thường để so từ khóa.
    if (STOP_RE.test(q)) return 'interrupt'; // Ngắt lời có ưu tiên cao nhất.
    if (EXERCISE_RE.test(q)) return 'exercise_help'; // Nếu câu chứa từ khóa bài tập thì chọn luồng hỗ trợ bài tập.
    if (hasRoi && /(này|nay|đây|day)/i.test(q)) return 'point_reference'; // Có ROI và nói "này/đây" thì hiểu là đang hỏi về vùng được chỉ.
    if (CONTINUE_RE.test(q)) return 'continue_task'; // Nhận diện lệnh tiếp tục.
    if (REPEAT_RE.test(q)) return 'repeat_last'; // Nhận diện lệnh nói lại.
    return q ? 'conversation' : ''; // Không trùng luật nào thì xem là hội thoại; chuỗi rỗng thì trả rỗng.
  }

  // Lý do: lọc event ngay tại client để giảm request lặp lên server; không gửi mọi frame/event thô vì sẽ tăng tải.
  class Gate { // Lọc sự kiện để loại sự kiện yếu hoặc lặp quá nhanh.
    constructor() { this.last = new Map(); } // Map lưu thời điểm gần nhất đã phát ra theo từng loại sự kiện.
    allow(type, confidence) { // Kiểm tra một sự kiện có đủ điều kiện được phát ra hay không.
      if (confidence < MIN_CONF) return false; // Bỏ sự kiện nếu độ tin cậy thấp hơn ngưỡng.
      const now = Date.now(); // Lấy thời điểm hiện tại theo mili giây.
      const prev = this.last.get(type) || 0; // Lấy lần cuối loại sự kiện này được chấp nhận.
      if (now - prev < EVENT_COOLDOWN) return false; // Chặn sự kiện trùng loại nếu chưa qua thời gian cooldown.
      this.last.set(type, now); // Ghi nhận thời điểm mới để tính cooldown cho lần sau.
      return true; // Đạt ngưỡng và hết cooldown thì cho phép sự kiện.
    }
  }

  // Lý do: gom trạng thái vào một World Model để các phần perception, speech và API dùng chung; không rải biến ở nhiều nơi vì khó đồng bộ.
  class World { // World Model: nơi gom trạng thái hiện tại của phiên tương tác.
    constructor() { this.reset(); } // Khởi tạo object xong thì đưa tất cả trường về trạng thái sạch.
    reset() { // Đặt lại trạng thái cho một phiên mới.
      this.sessionId = uid(); // Tạo mã phiên duy nhất cho lượt tương tác.
      this.transcript = ''; // Lưu câu người dùng vừa được nhận dạng.
      this.speechState = 'idle'; // Trạng thái giọng nói lúc đầu là chưa nói.
      this.intent = ''; // Chưa phân loại ý định.
      this.task = ''; // Chưa có nhiệm vụ đang thực hiện.
      this.scene = ''; // Chưa có mô tả cảnh.
      this.attention = 'unknown'; // Chưa xác định người dùng đang nhìn camera hay nhìn nơi khác.
      this.affectState = 'unknown'; // Chưa xác định trạng thái cảm xúc.
      this.affectConfidence = 0; // Độ tin cậy cảm xúc ban đầu bằng 0.
      this.roi = null; // Chưa có vùng ROI được chỉ.
      this.roiAt = 0; // Thời điểm ghi nhận ROI.
      this.peopleCount = 0; // Số người được phát hiện ban đầu bằng 0.
      this.perceptionAvailable = false; // Mặc định chưa bật được lớp nhận diện MediaPipe.
      this.perceptionError = ''; // Lưu thông báo lỗi khởi tạo nhận diện nếu có.
      this.perceptionFps = 0; // FPS nhận diện ban đầu bằng 0.
      this.visionConfidence = 0; // Độ tin cậy Vision ban đầu bằng 0.
      this.ocrConfidence = 0; // Độ tin cậy OCR ban đầu bằng 0.
      this.taskConfidence = 0; // Độ tin cậy xác định nhiệm vụ ban đầu bằng 0.
      this.lastHanReply = ''; // Lưu câu trả lời gần nhất để có thể đọc lại.
      this.lastAction = ''; // Lưu hành động gần nhất hệ thống đã chọn.
      this.events = []; // Danh sách các sự kiện mới nhận được.
      this.lastVisualCaptureAt = 0; // Thời điểm chụp ảnh gần nhất.
    }
    // Lý do: cập nhật một nơi tập trung để event không bị bỏ sót giữa UI và server.
    event(e) { // Cập nhật World Model khi nhận được một sự kiện mới.
      this.events.push(e); // Thêm sự kiện vào lịch sử.
      if (this.events.length > 64) this.events.shift(); // Chỉ giữ tối đa 64 sự kiện; xóa phần tử cũ nhất khi vượt giới hạn.
      if (e.type === 'point' && e.roi) { this.roi = e.roi; this.roiAt = Date.now(); } // Khi người dùng chỉ tay, cập nhật ROI và thời điểm bắt đầu tính hạn dùng.
      if (e.type === 'people_count') this.peopleCount = Number(e.detail?.count) || 0; // Cập nhật số người từ phần detail của sự kiện.
      if (e.type === 'attention_camera') this.attention = 'camera'; // Ghi nhận trạng thái người dùng đang chú ý camera.
      if (e.type === 'attention_away') this.attention = 'away'; // Ghi nhận trạng thái người dùng đang nhìn ra chỗ khác.
    }
    // Lý do: ROI có thời hạn để tránh lần nói sau vô tình dùng vùng chỉ cũ.
    expireRoi() { // Xóa ROI nếu vùng chỉ tay đã quá thời hạn.
      if (this.roi && Date.now() - this.roiAt > ROI_TTL_MS) this.roi = null; // So thời gian hiện tại với lúc nhận ROI; quá 8 giây thì bỏ vùng cũ.
    }
    // Lý do: tạo snapshot dạng object rõ trường để API nhận dữ liệu ổn định, thay vì gửi nguyên object nội bộ có thể chứa dữ liệu thừa.
    context() { // Đóng gói World Model thành dữ liệu ngữ cảnh để đồng bộ với server.
      this.expireRoi(); // Kiểm tra hạn ROI trước khi trả dữ liệu, tránh gửi vùng đã hết hạn.
      return { // Bắt đầu object dữ liệu ngữ cảnh.
        session_id: this.sessionId, // Mã phiên để server biết dữ liệu thuộc phiên nào.
        transcript: this.transcript, // Câu nói hiện tại.
        speech_state: this.speechState, // Trạng thái đang nói, đang hoàn tất hay idle.
        intent: this.intent, // Ý định đã suy luận.
        task: this.task, // Nhiệm vụ đang thực hiện.
        scene: this.scene, // Mô tả khung cảnh.
        object_hint: this.roi ? 'pointed_region' : '', // Đánh dấu có vùng được chỉ hay không.
        affect_state: this.affectState, // Trạng thái cảm xúc ước lượng.
        affect_confidence: this.affectConfidence, // Độ tin cậy cảm xúc.
        roi: this.roi, // Tọa độ vùng quan tâm nếu có.
        objects: [], // Danh sách object để trống ở runtime này; không tự bịa vật thể.
        attention: this.attention, // Hướng chú ý của người dùng.
        people_count: this.peopleCount, // Số người đang được nhận diện.
        perception_fps: this.perceptionFps, // Tốc độ xử lý nhận diện hình ảnh.
        perception_available: this.perceptionAvailable, // Cho biết MediaPipe có khởi động thành công không.
        perception_error: this.perceptionError, // Thông tin lỗi của lớp nhận diện nếu có.
        vision_confidence: this.visionConfidence, // Độ tin cậy nhận diện hình ảnh.
        ocr_confidence: this.ocrConfidence, // Độ tin cậy nhận dạng chữ.
        task_confidence: this.taskConfidence, // Độ tin cậy nhận diện nhiệm vụ.
        last_action: this.lastAction, // Hành động hệ thống đã làm gần nhất.
        last_han_reply: this.lastHanReply, // Câu trả lời trước đó của Hân.
        visual_policy: 'single_frame_per_utterance', // Chính sách chỉ dùng một ảnh trong mỗi lượt nói.
        last_visual_capture_at: this.lastVisualCaptureAt // Thời điểm chụp ảnh snapshot cuối cùng.
      }; // Kết thúc object ngữ cảnh.
    }
  }

  // Lý do: chạy nhận diện cục bộ bằng MediaPipe để lấy cử chỉ nhanh; Vision AI chỉ nhận một ảnh snapshot mỗi lượt nói, không nhận chuỗi frame.
  class Perception { // Lớp Perception chạy MediaPipe local để nhận diện cử chỉ, mặt và tư thế.
    constructor(video, onEvent, onState) { // Nhận video cùng hai callback để báo sự kiện và trạng thái.
      this.video = video; // Lưu phần tử video camera.
      this.onEvent = onEvent; // Callback gửi sự kiện nhận diện ra Agent.
      this.onState = onState; // Callback báo trạng thái nhận diện như FPS/ROI/số người.
      this.running = false; // Cờ cho biết vòng nhận diện đã chạy chưa.
      this.raf = 0; // ID vòng requestAnimationFrame để có thể dừng.
      this.lastVideoTime = -1; // Thời điểm video lần trước đã xử lý; tránh xử lý trùng frame.
      this.fps = 8; // FPS mục tiêu ban đầu của vòng nhận diện.
      this.g = null; // Bộ nhận diện cử chỉ bàn tay.
      this.f = null; // Bộ nhận diện khuôn mặt.
      this.p = null; // Bộ nhận diện tư thế cơ thể.
      this.gate = new Gate(); // Bộ lọc độ tin cậy và thời gian lặp cho các event.
      this.handTrails = [[], [], [], []]; // Lưu lịch sử chuyển động riêng cho tối đa bốn bàn tay.
      this.headTrail = []; // Lưu lịch sử chuyển động đầu để nhận biết gật/lắc.
      this.faceCount = 0; // Số khuôn mặt phát hiện được ở frame gần nhất.
      this.poseCount = 0; // Số tư thế người phát hiện được ở frame gần nhất.
      this.people = 0; // Số người cuối cùng đã xác nhận ổn định.
      this.peopleCandidate = 0; // Số người đang được đề xuất ở frame hiện tại.
      this.peopleStable = 0; // Bộ đếm số frame liên tiếp giữ cùng kết quả số người.
      this.facePresent = false; // Cờ đã từng nhìn thấy khuôn mặt hay chưa.
      this.attention = 'unknown'; // Hướng chú ý, mặc định chưa xác định.
      this.roi = null; // ROI do thao tác chỉ tay xác định.
    }

    // Lý do: thử GPU trước để tăng tốc, fallback CPU để tương thích máy không có GPU phù hợp; không ép GPU vì có thể khiến khởi động thất bại.
    async loadTask(factory, fileset, opts) { // Nạp một tác vụ MediaPipe; ưu tiên GPU rồi mới fallback CPU.
      try { // Thử khởi tạo bằng cấu hình GPU trước.
        return await factory.createFromOptions(fileset, { // Tạo model từ fileset và các tùy chọn được truyền vào.
          ...opts, // Giữ lại các cấu hình ban đầu như model path, runningMode...
          baseOptions: { ...opts.baseOptions, delegate: 'GPU' } // Ghi đè delegate thành GPU để tận dụng tăng tốc phần cứng.
        });
      } catch (_) { // GPU có thể không được hỗ trợ hoặc khởi tạo thất bại.
        return factory.createFromOptions(fileset, { // Thử tạo lại model bằng cấu hình dự phòng.
          ...opts, // Giữ các tùy chọn gốc.
          baseOptions: { ...opts.baseOptions, delegate: 'CPU' } // Chuyển delegate sang CPU để tương thích nhiều thiết bị hơn.
        });
      }
    }

    // Lý do: tải thư viện động khi cần dùng để giảm gánh nặng lúc mở trang; thử URL dự phòng để tăng khả năng khởi động.
    async start() { // Tải MediaPipe và ba model, sau đó bắt đầu vòng nhận diện.
      if (this.running) return; // Không khởi động lần thứ hai nếu đang chạy.
      let mod; // Biến chứa module MediaPipe sau khi import thành công.
      let lastErr = null; // Lưu lỗi cuối cùng để báo khi không tải được module.
      const importUrls = [ // Danh sách URL thử tải; có URL dự phòng nếu URL đầu lỗi.
        `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/+esm`, // Ưu tiên bản ESM từ jsDelivr.
        `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}` // Thử URL gói chuẩn nếu URL ESM không dùng được.
      ];
      for (const url of importUrls) { // Lần lượt thử từng địa chỉ tải thư viện.
        try { // Mỗi URL được thử độc lập để lỗi một URL không dừng URL còn lại.
          mod = await import(url); // Import module động ở runtime thay vì bắt buộc tải từ đầu trang.
          if (mod?.FilesetResolver) break; // Nếu có FilesetResolver thì module đã đủ thành phần cần thiết, dừng vòng lặp.
        } catch (err) { // Ghi nhận lỗi của URL hiện tại và tiếp tục thử URL kế tiếp.
          lastErr = err; // Lưu lỗi để ném ra nếu mọi URL đều thất bại.
        }
      }
      if (!mod?.FilesetResolver) { // Kiểm tra module có tải được thành phần MediaPipe cần dùng không.
        throw lastErr || new Error('Không tải được MediaPipe Tasks Vision'); // Báo lỗi rõ ràng nếu cả hai URL đều không tải được.
      }
      const fs = await mod.FilesetResolver.forVisionTasks(WASM); // Chuẩn bị môi trường WASM cho các tác vụ Vision.
      this.g = await this.loadTask(mod.GestureRecognizer, fs, { // Tạo bộ nhận diện cử chỉ bàn tay.
        baseOptions: { modelAssetPath: MODELS.gesture }, // Chỉ đường dẫn file model gesture recognizer.
        runningMode: 'VIDEO', // Chạy ở chế độ VIDEO để nhận diện frame liên tục từ camera.
        numHands: 4 // Cho phép nhận diện tối đa bốn bàn tay.
      });
      this.f = await this.loadTask(mod.FaceLandmarker, fs, { // Tạo bộ nhận diện các điểm mốc khuôn mặt.
        baseOptions: { modelAssetPath: MODELS.face }, // Chỉ đường dẫn model face landmarker.
        runningMode: 'VIDEO', // Cấu hình chạy theo video.
        numFaces: 4 // Cho phép nhận diện tối đa bốn khuôn mặt.
      });
      this.p = await this.loadTask(mod.PoseLandmarker, fs, { // Tạo bộ nhận diện tư thế cơ thể.
        baseOptions: { modelAssetPath: MODELS.pose }, // Chỉ đường dẫn model pose landmarker.
        runningMode: 'VIDEO', // Cấu hình chạy theo video.
        numPoses: 4 // Cho phép nhận diện tối đa bốn tư thế người.
      });
      this.running = true; // Đánh dấu lớp nhận diện đã sẵn sàng.
      this.tick(); // Bắt đầu vòng đọc và phân tích frame.
    }

    // Lý do: đóng model và hủy RAF khi dừng để tránh vòng xử lý chạy ngầm và chiếm tài nguyên.
    stop() { // Dừng nhận diện và giải phóng tài nguyên model.
      this.running = false; // Đặt cờ dừng để tick không tiếp tục lên lịch frame mới.
      if (this.raf) cancelAnimationFrame(this.raf); // Hủy requestAnimationFrame đang chờ nếu có.
      this.raf = 0; // Xóa ID RAF sau khi hủy.
      [this.g, this.f, this.p].forEach(x => { try { x?.close?.(); } catch (_) {} }); // Đóng từng model; try/catch để một model lỗi không cản việc đóng model khác.
      this.g = this.f = this.p = null; // Xóa tham chiếu để giải phóng tài nguyên và tránh dùng model đã đóng.
    }

    // Lý do: chuẩn hóa event trước khi gửi cho Agent để các nguồn nhận cùng một cấu trúc dữ liệu.
    emit(type, confidence, extra = {}) { // Phát một sự kiện nhận diện đã qua bộ lọc.
      if (!this.gate.allow(type, confidence)) return; // Không phát nếu confidence thấp hoặc sự kiện bị cooldown.
      const e = { // Tạo object chuẩn hóa cho sự kiện.
        type, // Loại event như wave, point, face_present...
        confidence: +clamp(confidence).toFixed(3), // Chuẩn hóa confidence về 0..1 và làm tròn ba chữ số.
        duration_ms: extra.duration_ms || 0, // Thời lượng sự kiện; thiếu thì dùng 0.
        hand: extra.hand || '', // Bàn tay liên quan; thiếu thì để trống.
        source: 'local', // Đánh dấu nguồn phát hiện ở trình duyệt/local.
        ts: Date.now() / 1000 // Lưu timestamp theo giây để thống nhất với server.
      };
      if (Number.isFinite(extra.x)) e.x = clamp(extra.x); // Chỉ lưu tọa độ x khi đó là số hữu hạn.
      if (Number.isFinite(extra.y)) e.y = clamp(extra.y); // Chỉ lưu tọa độ y khi đó là số hữu hạn.
      if (extra.roi) e.roi = extra.roi; // Gắn vùng ROI nếu sự kiện có cung cấp.
      if (extra.detail) e.detail = extra.detail; // Gắn dữ liệu chi tiết bổ sung nếu có.
      this.onEvent(e); // Gửi sự kiện đã chuẩn hóa sang Agent.
    }

    // Lý do: dùng landmark và ngưỡng hình học để bổ sung nhận diện chỉ tay; không chỉ dựa vào nhãn gesture vì model có thể không có nhãn point chính xác.
    gesture(result) { // Phân tích kết quả nhận diện bàn tay và suy ra cử chỉ.
      const hands = result?.landmarks || []; // Lấy danh sách landmark; nếu không có thì dùng mảng rỗng.
      hands.forEach((lm, i) => { // Xử lý từng bàn tay riêng biệt, kèm chỉ số i.
        const cat = result?.gestures?.[i]?.[0]; // Lấy nhãn phân loại tốt nhất của bàn tay tương ứng.
        const label = (cat?.categoryName || '').toLowerCase(); // Chuyển tên cử chỉ về chữ thường để so sánh nhất quán.
        const score = Number(cat?.score || 0); // Lấy điểm tin cậy của nhãn cử chỉ.
        const c = { // Tạo tọa độ đại diện cho bàn tay.
          x: lm[8]?.x || lm[0]?.x || 0.5, // Ưu tiên đầu ngón trỏ landmark 8; nếu thiếu dùng cổ tay landmark 0.
          y: lm[8]?.y || lm[0]?.y || 0.5 // Lấy tọa độ y tương ứng; dùng 0.5 nếu thiếu.
        };

        if (label === 'thumb_up') this.emit('thumbs_up', score, { x: c.x, y: c.y }); // Phát event giơ ngón cái khi model nhận diện thumb_up.
        if (label === 'thumb_down') this.emit('thumbs_down', score, { x: c.x, y: c.y }); // Phát event ngón cái hướng xuống.

        const point = lm[8] && // Kiểm tra tư thế ngón trỏ duỗi và ngón giữa gập để suy ra chỉ tay.
          dist(lm[8], lm[5]) > dist(lm[6], lm[5]) * 1.15 && // Đầu ngón trỏ phải xa khớp gốc hơn 15% so với đoạn tham chiếu.
          dist(lm[12], lm[9]) < dist(lm[10], lm[9]) * 1.15; // Ngón giữa phải ở tư thế gập tương đối để giảm nhầm lẫn.

        if (point) { // Nếu tư thế thỏa điều kiện thì tạo vùng quan tâm.
          this.roi = { // Khai báo object ROI theo tọa độ chuẩn hóa.
            x: Math.max(0, c.x - 0.12), // Mép trái vùng chỉ, không cho nhỏ hơn 0.
            y: Math.max(0, c.y - 0.12), // Mép trên vùng chỉ, không cho nhỏ hơn 0.
            w: 0.24, // Chiều rộng ROI là 24% kích thước khung hình.
            h: 0.24 // Chiều cao ROI là 24% kích thước khung hình.
          };
          this.emit('point', Math.min(0.96, 0.67 + score / 3), { // Phát sự kiện point; confidence tăng theo score nhưng chặn tối đa 0.96.
            x: c.x, // Lưu tọa độ x của điểm đang chỉ.
            y: c.y, // Lưu tọa độ y của điểm đang chỉ.
            roi: this.roi // Gắn ROI vừa tạo vào sự kiện point.
          });
        }

        const open = label === 'open_palm'; // Kiểm tra nhãn bàn tay mở.
        if (open) this.emit('hand_to_camera', Math.max(score, 0.70), { x: c.x, y: c.y }); // Phát sự kiện đưa bàn tay về phía camera; confidence tối thiểu 0.70.
        (this.handTrails[i] || (this.handTrails[i] = [])).push({ t: performance.now(), x: c.x, y: c.y, open }); // Lưu vị trí bàn tay theo thời gian để phân tích chuyển động vẫy.
      });

      // Lý do: tách lịch sử theo từng bàn tay để tránh gộp chuyển động của nhiều người thành một cử chỉ giả.
      // Mỗi bàn tay một vết riêng: nhiều người cùng vẫy tay không bị trộn thành một cú vẫy giả.
      const nowT = performance.now(); // Lấy mốc thời gian hiện tại để loại dữ liệu chuyển động cũ.
      this.handTrails.forEach((trail, idx) => { // Duyệt từng lịch sử bàn tay.
        this.handTrails[idx] = trail.filter(x => nowT - x.t < 1500); // Chỉ giữ điểm chuyển động trong 1.5 giây gần nhất.
      });
      for (const trail of this.handTrails) { // Kiểm tra từng lịch sử bàn tay để nhận biết vẫy.
        if (trail.length <= 6) continue; // Cần trên 6 điểm chuyển động mới đủ dữ liệu đánh giá.
        let rev = 0, last = 0, travel = 0; // rev đếm số lần đổi chiều; last lưu hướng gần nhất; travel là tổng quãng đường ngang.
        for (let i = 1; i < trail.length; i++) { // Duyệt các điểm liên tiếp để tính chuyển động.
          const dx = trail[i].x - trail[i - 1].x; // Độ dịch chuyển theo trục ngang giữa hai điểm.
          travel += Math.abs(dx); // Cộng độ dịch chuyển tuyệt đối để đo tổng quãng đường.
          if (last && Math.sign(dx) !== last) rev++; // Nếu hướng thay đổi so với lần đáng kể trước đó thì tăng số lần đảo chiều.
          if (Math.abs(dx) > 0.008) last = Math.sign(dx); // Bỏ qua dao động quá nhỏ dưới 0.008 để giảm nhiễu.
        }
        if (rev >= 2 && travel > 0.12) { // Coi là vẫy tay nếu đổi hướng ít nhất hai lần và di chuyển đủ xa.
          this.emit('wave', Math.min(0.96, 0.68 + travel), { duration_ms: 700 }); // Phát event wave; confidence tăng theo quãng đường nhưng không quá 0.96.
          break; // Dừng xét các tay khác sau khi đã phát hiện một cú vẫy.
        }
      }
    }

    // Lý do: chọn mặt lớn nhất làm người tương tác chính theo giả định gần camera hơn; không lấy ngẫu nhiên mặt đầu tiên vì thứ tự model trả về không đảm bảo.
    face(result) { // Phân tích khuôn mặt để nhận biết có mặt, hướng nhìn và cử chỉ đầu.
      const faces = result?.faceLandmarks || []; // Lấy danh sách landmark của các khuôn mặt.
      this.faceCount = faces.length; // Ghi số khuôn mặt phát hiện được để dùng cho đếm người.
      // Người dùng chính = khuôn mặt to nhất (gần camera nhất); cử chỉ đầu/hướng nhìn chỉ tính theo người này.
      let lm = null, best = 0; // lm lưu landmark của mặt được chọn; best lưu kích thước lớn nhất.
      for (const f of faces) { // Duyệt tất cả khuôn mặt phát hiện được.
        const size = dist(f[33], f[263]); // Ước lượng độ rộng mặt bằng khoảng cách hai điểm gần hai bên mắt.
        if (size > best) { best = size; lm = f; } // Chọn khuôn mặt có độ rộng lớn nhất, thường là người gần camera nhất.
      }
      if (!lm) { // Không có khuôn mặt trong frame hiện tại.
        if (this.facePresent) this.emit('face_lost', 0.9); // Chỉ phát face_lost khi trước đó đã từng thấy mặt.
        this.facePresent = false; // Cập nhật trạng thái hiện tại là không thấy mặt.
        return; // Không có mặt thì không thể tính hướng nhìn, dừng hàm.
      }
      if (!this.facePresent) this.emit('face_present', 0.96); // Khi mặt xuất hiện lần đầu sau trạng thái mất mặt thì phát event face_present.
      this.facePresent = true; // Đánh dấu hiện tại đang nhìn thấy khuôn mặt.
      const nose = lm[1] || lm[4]; // Lấy điểm mũi làm mốc; landmark 4 là phương án thay thế.
      const a = lm[33]; // Lấy landmark phía bên trái vùng mắt.
      const b = lm[263]; // Lấy landmark phía bên phải vùng mắt.
      const mid = avg(a, b); // Tính trung điểm hai bên mặt làm trục tham chiếu.
      const span = Math.max(0.02, dist(a, b)); // Tính độ rộng mặt và đặt sàn 0.02 để tránh chia cho số quá nhỏ.
      const yaw = (nose.x - mid.x) / span; // Ước lượng yaw: mũi lệch bao nhiêu so với tâm mặt, chuẩn hóa theo độ rộng.
      this.attention = Math.abs(yaw) < 0.48 ? 'camera' : 'away'; // Lệch ít thì xem như nhìn camera; lệch nhiều thì xem như nhìn nơi khác.
      this.emit( // Phát sự kiện hướng chú ý tương ứng.
        this.attention === 'camera' ? 'attention_camera' : 'attention_away', // Chọn loại event dựa trên trạng thái attention.
        0.76, // Confidence cố định 0.76 cho phép sự kiện qua Gate.
        { detail: { head_yaw: +yaw.toFixed(3) } } // Lưu giá trị yaw đã làm tròn vào detail để tiện kiểm tra.
      );
      this.headTrail.push({ t: performance.now(), x: nose.x, y: nose.y }); // Lưu vị trí mũi theo thời gian để suy ra gật/lắc đầu.
      this.headTrail = this.headTrail.filter(x => performance.now() - x.t < 1600); // Chỉ giữ dữ liệu chuyển động đầu trong 1.6 giây gần nhất.
      if (this.headTrail.length > 7) { // Chỉ phân tích cử chỉ khi có đủ hơn 7 mẫu.
        const ys = this.headTrail.map(x => x.y); // Tạo danh sách tọa độ dọc của mũi.
        const xs = this.headTrail.map(x => x.x); // Tạo danh sách tọa độ ngang của mũi.
        const dy = Math.max(...ys) - Math.min(...ys); // Biên độ lên xuống của đầu.
        const dx = Math.max(...xs) - Math.min(...xs); // Biên độ trái phải của đầu.
        if (dy > 0.11) this.emit('nod', 0.80, { duration_ms: 500 }); // Đầu di chuyển lên xuống đủ lớn thì phát event gật đầu.
        if (dx > 0.16) this.emit('shake_head', 0.80, { duration_ms: 500 }); // Đầu di chuyển trái phải đủ lớn thì phát event lắc đầu.
      }
    }

    // Lý do: dùng cả vai và cổ tay để xác định giơ hai tay; không chỉ nhìn một điểm vì dễ nhận nhầm cử chỉ.
    pose(result) { // Phân tích landmark cơ thể để phát hiện người giơ cả hai tay.
      const poses = result?.landmarks || []; // Lấy danh sách landmark tư thế; không có thì dùng mảng rỗng.
      this.poseCount = poses.length; // Lưu số tư thế người để hỗ trợ đếm người.
      for (const lm of poses) { // Duyệt từng bộ landmark của từng người.
        const ls = lm[11], rs = lm[12], lw = lm[15], rw = lm[16]; // Lấy tọa độ hai vai và hai cổ tay.
        if (!ls || !rs || !lw || !rw) continue; // Thiếu điểm mốc quan trọng thì bỏ qua người này.
        const sy = (ls.y + rs.y) / 2; // Tính độ cao trung bình của hai vai làm mốc so sánh.
        if (lw.y < sy - 0.08 && rw.y < sy - 0.08) { this.emit('hands_up', 0.82); break; } // Nếu cả hai cổ tay cao hơn vai ít nhất 0.08 thì phát hands_up và dừng kiểm tra.
      }
    }

    // Lý do: chờ kết quả ổn định 5 frame để giảm nhấp nháy; không cập nhật ngay mỗi frame vì nhận diện có thể dao động.
    // Đếm số người, chỉ chốt khi ổn định 5 khung liên tiếp để không nhấp nháy.
    updatePeople() { // Kết hợp số mặt và số tư thế để ước lượng số người.
      const n = Math.max(this.faceCount, this.poseCount); // Chọn số lớn hơn để hạn chế bỏ sót người khi một model nhận diện ít hơn model kia.
      if (n === this.peopleCandidate) this.peopleStable++; // Nếu số lượng không đổi thì tăng bộ đếm ổn định.
      else { this.peopleCandidate = n; this.peopleStable = 1; } // Nếu số lượng thay đổi thì cập nhật ứng viên và bắt đầu đếm lại từ 1.
      if (this.peopleStable >= 5 && n !== this.people) { // Chỉ chốt kết quả sau ít nhất 5 frame liên tiếp cùng số lượng.
        this.people = n; // Lưu số người mới đã ổn định.
        this.emit('people_count', 0.9, { detail: { count: n } }); // Phát event people_count để Agent/server biết số lượng thay đổi.
      }
    }

    // Lý do: requestAnimationFrame đi theo nhịp trình duyệt và tự dừng khi tab không vẽ; không dùng setInterval cố định vì dễ chạy lệch nhịp video.
    tick = () => { // Vòng lặp xử lý từng frame camera bằng requestAnimationFrame.
      if (!this.running) return; // Nếu đã dừng thì không lên lịch hoặc xử lý frame nữa.
      this.raf = requestAnimationFrame(this.tick); // Đăng ký lần gọi tick tiếp theo để tạo vòng lặp liên tục.
      if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) return; // Chờ video có dữ liệu và bỏ qua nếu frame chưa thay đổi.
      this.lastVideoTime = this.video.currentTime; // Đánh dấu thời điểm video vừa xử lý để không chạy lặp cùng frame.
      const ts = Math.round(this.video.currentTime * 1000); // Chuyển thời gian video sang mili giây để MediaPipe nhận timestamp.
      const st = performance.now(); // Đo thời gian bắt đầu xử lý để điều chỉnh FPS.

      try { // Bắt lỗi model khi phân tích frame.
        const g = this.g?.recognizeForVideo(this.video, ts); // Nhận diện cử chỉ bàn tay trên frame video hiện tại.
        const f = this.f?.detectForVideo(this.video, ts); // Nhận diện landmark khuôn mặt trên cùng frame.
        const p = this.p?.detectForVideo(this.video, ts); // Nhận diện tư thế cơ thể trên cùng frame.
        this.gesture(g); // Xử lý kết quả cử chỉ.
        this.face(f); // Xử lý kết quả khuôn mặt.
        this.pose(p); // Xử lý kết quả tư thế.
        this.updatePeople(); // Cập nhật số người sau khi có kết quả các model.
      } catch (err) { // Bắt lỗi nhận diện để vòng camera không bị dừng hoàn toàn.
        console.warn('[HAN_LIVE][PERCEPTION]', err); // Ghi lỗi perception ra console để kỹ thuật viên kiểm tra.
      } finally { // finally luôn chạy dù nhận diện thành công hay phát sinh lỗi.
        const cost = performance.now() - st; // Tính thời gian xử lý frame hiện tại.
        this.fps = cost > 100 ? Math.max(3, this.fps - 1) : cost < 45 ? Math.min(12, this.fps + 1) : this.fps; // Tự điều chỉnh FPS: chậm thì giảm, nhanh thì tăng, giới hạn 3..12.
        this.onState({ fps: +this.fps.toFixed(1), attention: this.attention, roi: this.roi, people: this.people }); // Đẩy trạng thái perception mới nhất về Agent/UI.
      }
    };
  }

  // Lý do: tách Agent làm bộ điều phối, còn Perception chỉ nhận diện; nhờ vậy có thể thay model mà không phải viết lại luồng speech/API.
  class Agent {
    constructor(opts) {
      this.video = opts.video;
      this.stopTts = opts.stopTts || (() => {});
      this.isTtsSpeaking = opts.isTtsSpeaking || (() => false);
      this.onReply = opts.onReply || (() => {});
      this.onEvent = opts.onEvent || (() => {});
      this.onState = opts.onState || (() => {});
      this.onAction = opts.onAction || (() => {});
      this.world = new World();
      this.perception = new Perception(
        this.video,
        e => this.handleEvent(e),
        s => {
          this.world.perceptionFps = s.fps;
          if (s.attention) this.world.attention = s.attention;
          if (typeof s.people === 'number') this.world.peopleCount = s.people;
          this.onState(this.world.context());
        }
      );
      this.started = false;
      this._syncTimer = null;
      this.utteranceSerial = 0;
      this.pendingFrame = null;
      this.pendingUtteranceSerial = 0;
      this.lastVisionAt = 0;
    }

    // Lý do: gom logic POST JSON và xác thực vào một hàm để endpoint nào cũng gửi cùng chuẩn.
    async post(path, body) { // Gửi POST JSON đến API server và trả về dữ liệu JSON.
      const r = await fetch(api(path), { // Gọi endpoint đã ghép với API base.
        method: 'POST', // Phương thức gửi dữ liệu là POST.
        headers: { 'Content-Type': 'application/json', ...authHeaders() }, // Báo body là JSON và gắn token xác thực nếu có.
        credentials: 'same-origin', // Gửi cookie cùng origin khi cần xác thực bằng cookie.
        body: JSON.stringify(body) // Chuyển object JavaScript thành chuỗi JSON trong body.
      });
      if (!r.ok) throw new Error(`${path} HTTP ${r.status}`); // HTTP không thành công thì ném lỗi kèm endpoint và status code.
      return r.json(); // Đọc phần phản hồi JSON và trả cho nơi gọi.
    }

    // Lý do: lỗi MediaPipe không làm chết chức năng hỏi bằng một ảnh; perception là lớp phụ trợ chứ không phải điều kiện bắt buộc của single-frame.
    async start() { // Khởi động Agent: reset trạng thái, mở video, bật perception và đồng bộ server.
      if (this.started) return this; // Nếu đã chạy rồi thì trả chính object này, không khởi động trùng.
      this.started = true; // Đánh dấu Agent bắt đầu hoạt động.
      this.world.reset(); // Reset World Model để phiên mới không dùng dữ liệu cũ.
      this.pendingFrame = null; // Xóa ảnh chờ từ phiên trước.
      try { // Bọc khởi động trong try để dọn tài nguyên nếu có lỗi nghiêm trọng.
        if (this.video?.play) await this.video.play().catch(() => {}); // Bật phát video; bỏ qua lỗi autoplay vì trình duyệt có thể chặn tự phát.
        try { // Thử khởi động MediaPipe; đây là lớp nhận diện phụ trợ.
          await this.perception.start(); // Nạp model và bắt đầu vòng nhận diện.
          this.world.perceptionAvailable = true; // Đánh dấu perception sẵn sàng nếu khởi động thành công.
          this.world.perceptionError = ''; // Xóa thông báo lỗi cũ.
        } catch (perr) { // Bắt lỗi MediaPipe riêng để vẫn duy trì chế độ single-frame.
          // MediaPipe là lớp perception phụ trợ. Nếu CDN/model/GPU lỗi,
          // Live V5 vẫn phải khởi động được ở chế độ SINGLE-FRAME.
          this.world.perceptionAvailable = false; // Báo rằng lớp nhận diện local không khả dụng.
          this.world.perceptionError = String(perr?.message || perr || 'MediaPipe unavailable'); // Lưu nội dung lỗi để hiển thị/truy vết.
          console.warn('[HAN_LIVE][PERCEPTION_DISABLED]', this.world.perceptionError); // Ghi lỗi kỹ thuật vào console.
          this.onAction({ // Báo về UI rằng Agent vẫn hoạt động ở chế độ chỉ chụp một ảnh mỗi lượt.
            action: 'single_frame_only_mode', // Tên hành động báo trạng thái fallback.
            priority: 60, // Mức ưu tiên của thông báo chế độ fallback.
            reason: this.world.perceptionError, // Lý do perception không khởi động được.
            visual_policy: 'single_frame_per_utterance' // Khẳng định chính sách hình ảnh vẫn là một ảnh mỗi lượt nói.
          });
        }
        await this.sync(); // Đồng bộ trạng thái ban đầu lên server.
      } catch (e) { // Bắt lỗi khởi động toàn cục ngoài lỗi perception đã xử lý riêng.
        this.started = false; // Hạ cờ started để có thể thử khởi động lại.
        this.perception.stop(); // Dừng và giải phóng perception nếu khởi động dở dang.
        throw e; // Ném lỗi lên phần gọi để UI biết khởi động thất bại.
      }
      return this; // Trả Agent đã khởi động thành công.
    }

    // Lý do: dừng cả timer, camera perception và session server để tránh dữ liệu cũ tiếp tục chạy sau khi người dùng thoát.
    async stop() { // Dừng Agent và xóa session tương ứng trên server.
      if (!this.started) return; // Không làm gì nếu Agent vốn đã dừng.
      this.started = false; // Đánh dấu đã dừng trước khi dọn các tài nguyên.
      clearTimeout(this._syncTimer); // Hủy bộ hẹn giờ đồng bộ còn chờ.
      this._syncTimer = null; // Xóa tham chiếu timer.
      this.pendingFrame = null; // Xóa ảnh chụp đang chờ để không gửi nhầm sau khi dừng.
      this.perception.stop(); // Dừng vòng nhận diện và đóng model.
      try { // Thử reset session trên server; lỗi mạng không ngăn quá trình dừng local.
        await this.post('/api/live/reset', { session_id: this.world.sessionId }); // Gửi session_id để server xóa trạng thái phiên tương ứng.
      } catch (_) {} // Bỏ qua lỗi reset vì trạng thái local đã dừng.
    }

    setTtsSpeaking(v) { // Cập nhật cờ cho biết TTS đang phát hay không.
      this.world.ttsSpeaking = !!v; // !!v ép mọi giá trị về boolean true/false.
    }

    /*
     * Speech START = thời điểm duy nhất để lấy visual snapshot cho utterance.
     * Không chụp lại khi interim/final transcript đến.
     */
    // Lý do: chụp snapshot tại speech start để ảnh khớp thời điểm người dùng bắt đầu hỏi; không chụp mỗi interim/final vì sẽ tạo nhiều ảnh và tăng tải.
    onSpeechStart() { // Xử lý sự kiện Speech START; đây là thời điểm chụp snapshot duy nhất.
      if (!this.started) return null; // Chưa chạy thì không thao tác và trả null.

      if (this.isTtsSpeaking() || this.world.ttsSpeaking) { // Nếu TTS đang nói thì người dùng bắt đầu nói được xem là ngắt lời.
        this.stopTts(); // Dừng giọng đọc ngay.
        this.world.ttsSpeaking = false; // Cập nhật trạng thái TTS local là đã dừng.
        this.handleEvent({ // Ghi nhận một event ngắt lời để các phần khác biết.
          type: 'user_interrupt', // Loại sự kiện là người dùng ngắt lời.
          confidence: 0.99, // Độ tin cậy cao vì đây là tín hiệu speech start trực tiếp.
          source: 'speech', // Nguồn phát hiện là luồng nhận dạng giọng nói.
          ts: Date.now() / 1000 // Ghi timestamp hiện tại theo giây.
        });
      }

      this.utteranceSerial += 1; // Tăng số thứ tự để phân biệt lượt nói này với lượt trước.
      this.pendingUtteranceSerial = this.utteranceSerial; // Gắn ID hiện tại cho ảnh sẽ lưu.
      this.world.speechState = 'speaking'; // Đánh dấu đang nói ở tên thuộc tính camelCase.
      this.world.speech_state = 'speaking'; // Đồng bộ thêm tên snake_case để tương thích nơi dùng dữ liệu kiểu server.

      // ĐÚNG 1 LẦN / UTTERANCE.
      this.pendingFrame = this.captureSingleFrame(); // Chụp và lưu snapshot; interim/final transcript sẽ dùng lại ảnh này.
      this.world.lastVisualCaptureAt = this.pendingFrame ? Date.now() : 0; // Lưu thời điểm chụp nếu ảnh hợp lệ, nếu không thì đặt 0.
      this.onState(this.world.context()); // Cập nhật UI với trạng thái mới.
      return this.pendingFrame; // Trả ảnh snapshot để caller có thể sử dụng nếu cần.
    }

    onSpeechEnd() { // Đánh dấu lượt nói đã kết thúc và đang chờ xử lý transcript cuối.
      if (!this.started) return; // Không nhận xử lý nếu Agent chưa chạy.
      this.world.speechState = 'finalizing'; // Cập nhật trạng thái kết thúc lời nói.
      this.world.speech_state = 'finalizing'; // Đồng bộ tên trường snake_case.
      this.onState(this.world.context()); // Thông báo trạng thái mới ra UI.
    }

    // Lý do: phân biệt interim và final; interim chỉ cập nhật chữ, final mới quyết định có gọi Vision để tránh gửi request nhiều lần khi nhận dạng từng phần.
    async onTranscript(text, final = false) { // Xử lý transcript trung gian hoặc transcript cuối cùng từ Speech Recognition.
      text = String(text || '').trim(); // Ép về chuỗi và bỏ khoảng trắng thừa ở hai đầu.
      if (!text || !this.started) return; // Không xử lý câu rỗng hoặc khi Agent đã dừng.

      this.world.expireRoi(); // Xóa ROI đã quá hạn trước khi xác định ý định.
      this.world.transcript = text; // Cập nhật câu nói mới nhất vào World Model.
      this.world.intent = intentOf(text, !!this.world.roi); // Phân loại ý định; có ROI thì câu "này/đây" có thể là chỉ vật.

      // Interim chỉ cập nhật World Model; tuyệt đối không chụp ảnh/không gọi Vision.
      if (!final) { // Nhánh transcript chưa phải bản cuối.
        this.world.speechState = 'speaking'; // Trạng thái vẫn đang nói.
        this.world.speech_state = 'speaking'; // Đồng bộ thêm trường snake_case.
        this.syncLater(); // Hẹn đồng bộ trạng thái thay vì gọi server liên tục từng ký tự.
        return; // Kết thúc nhánh interim; không gọi Vision.
      }

      this.world.speechState = 'finalizing'; // Bản transcript cuối đã đến, chuyển sang giai đoạn hoàn tất.
      this.world.speech_state = 'finalizing'; // Đồng bộ thêm tên trường snake_case.
      this.syncLater(); // Gửi trạng thái mới lên server theo lịch hoãn.

      // Lý do: xử lý lệnh ngắt/nói lại trước Vision để phản hồi nhanh và không tốn lượt phân tích ảnh không cần thiết.
      // Router quyết định: ngắt lời / nói lại thì KHÔNG gọi Vision (tránh tốn lượt và trả lời thừa).
      const act = await this.decideAction(text); // Hỏi server quyết định hành động; nếu lỗi sẽ có phương án local dự phòng.
      if (act === 'interrupt_tts') { // Nếu quyết định là ngắt TTS thì xử lý ngay.
        this.stopTts(); // Dừng âm thanh đang phát.
        this.abortUtterance(); // Xóa ảnh và trạng thái của utterance hiện tại.
        return; // Không thực hiện Vision sau khi đã ngắt lời.
      }
      if (act === 'repeat_last_reply' && this.world.lastHanReply) { // Nếu người dùng yêu cầu nói lại và có câu trả lời cũ.
        this.abortUtterance(); // Xóa dữ liệu lượt nói hiện tại vì không cần gửi ảnh phân tích.
        this.onReply({ reply: this.world.lastHanReply, safety_level: 'none', repeated: true }); // Trả câu trả lời đã lưu; đánh dấu đây là câu được lặp lại.
        return; // Kết thúc, không gọi Vision.
      }

      const utteranceId = this.pendingUtteranceSerial || this.utteranceSerial; // Lấy ID lượt nói đang chờ; fallback dùng bộ đếm hiện tại.
      let image = null; // Biến chứa ảnh sẽ gửi Vision.

      if (this.pendingFrame && utteranceId === this.utteranceSerial) { // Dùng ảnh đã chụp ở speech start nếu nó thuộc đúng lượt nói hiện tại.
        image = this.pendingFrame; // Gán ảnh snapshot đã lưu cho request hiện tại.
      } else { // Nếu không có ảnh phù hợp thì mới dùng fallback.
        // Fallback duy nhất: nếu speechstart bị trình duyệt bỏ qua, chụp 1 lần ở đây.
        image = this.captureSingleFrame(); // Chụp dự phòng đúng một lần khi trình duyệt không phát speechstart.
        this.world.lastVisualCaptureAt = image ? Date.now() : 0; // Lưu thời điểm chụp dự phòng nếu có ảnh.
      }

      // Xóa ngay trước network call để ngăn double-call trong cùng utterance.
      this.pendingFrame = null; // Không giữ ảnh trong hàng đợi nữa.
      this.pendingUtteranceSerial = 0; // Xóa ID liên kết với ảnh đã chờ.

      if (!image) { // Không có ảnh hợp lệ thì không gọi Vision.
        this.world.speechState = 'idle'; // Đưa trạng thái speech về idle.
        this.world.speech_state = 'idle'; // Đồng bộ tên trường snake_case.
        await this.sync(); // Báo server rằng lượt nói đã kết thúc.
        this.onReply({ // Trả một thông báo rõ ràng cho người dùng.
          reply: (() => { const n = liveNames(); return `${n.Me} chưa lấy được khung hình lúc ${n.you} nói 🥺 ${n.You} cho ${n.me} bật camera lại nha?`; })(), // Lấy cách xưng hô đã cấu hình và tạo câu nhắc bật camera.
          safety_level: 'none' // Không gắn mức an toàn đặc biệt cho thông báo thông thường.
        });
        return; // Dừng xử lý lượt nói khi thiếu ảnh.
      }

      await this.visionOnce(text, image); // Gửi đúng ảnh snapshot và transcript đi phân tích Vision một lần.
      // Vùng chỉ tay đã dùng cho lượt nói này; lượt sau phải chỉ lại.
      this.world.roi = null; // Xóa ROI sau khi đã dùng trong lượt hiện tại.
      this.world.speechState = 'idle'; // Chuyển trạng thái nói về idle.
      this.world.speech_state = 'idle'; // Đồng bộ tên trường snake_case.
      await this.sync(); // Cập nhật trạng thái cuối cùng lên server.
    }

    localAction() { // Chọn hành động dự phòng ngay tại trình duyệt nếu server không phản hồi.
      const i = this.world.intent; // Lấy ý định hiện tại.
      if (i === 'interrupt') return 'interrupt_tts'; // Ưu tiên lệnh ngắt lời.
      if (i === 'repeat_last' && this.world.lastHanReply) return 'repeat_last_reply'; // Nếu yêu cầu nói lại và có câu trả lời thì dùng lại câu cũ.
      return 'vision'; // Các trường hợp khác cần Vision phân tích.
    }

    // Lý do: hỏi server trước để dùng logic quyết định thống nhất, nhưng vẫn có local fallback nếu mạng/server lỗi.
    async decideAction(text) { // Hỏi endpoint quyết định của server, nhưng vẫn giữ localAction làm fallback.
      const local = this.localAction(); // Tính hành động dự phòng trước khi gọi server.
      try { // Thử gọi server; lỗi mạng sẽ rơi về local.
        const d = await this.post('/api/live/decide', { // Gửi quyết định lên API /api/live/decide.
          session_id: this.world.sessionId, // Gửi mã phiên hiện tại.
          current_transcript: String(text || '').slice(0, 600) // Gửi câu hiện tại và giới hạn tối đa 600 ký tự.
        });
        const a = d?.decision?.action; // Lấy action từ cấu trúc trả về; ?. tránh lỗi khi thiếu trường.
        if (a === 'interrupt_tts' || a === 'repeat_last_reply') return a; // Chỉ nhận hai quyết định đặc biệt từ server; các trường hợp khác để local xử lý Vision.
      } catch (_) {} // Nếu server lỗi thì không làm dừng luồng, dùng quyết định local.
      return local; // Trả hành động dự phòng.
    }

    abortUtterance() { // Hủy lượt nói đang xử lý và xóa ảnh đã chụp.
      this.pendingFrame = null; // Xóa ảnh snapshot đang chờ.
      this.pendingUtteranceSerial = 0; // Xóa ID lượt nói đã gắn với ảnh.
      this.world.speechState = 'idle'; // Đặt trạng thái nói về idle.
      this.world.speech_state = 'idle'; // Đồng bộ thêm trường snake_case.
      this.syncLater(); // Hẹn cập nhật trạng thái lên server.
    }

    // Người dùng im lặng / không nhận được chữ: bỏ ảnh đã chụp, không gọi Vision.
    onSpeechCancel() { // Xử lý khi người dùng hủy nói hoặc Speech Recognition không tạo được transcript.
      if (!this.started) return; // Không cần hủy nếu Agent đã dừng.
      this.abortUtterance(); // Xóa ảnh và khôi phục trạng thái lượt nói.
    }

    // Lý do: dùng canvas để crop/resize rồi mã hóa JPEG; không gửi video stream vì thiết kế yêu cầu đúng một snapshot mỗi lượt nói.
    captureSingleFrame() { // Chụp đúng một frame camera và chuyển thành JPEG base64.
      const v = this.video; // Lấy phần tử video đã kết nối camera.
      if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return null; // Không chụp nếu thiếu video, video chưa có frame hoặc kích thước bằng 0.

      const canvas = document.createElement('canvas'); // Tạo canvas tạm để vẽ frame camera và cắt ROI nếu cần.
      const fullW = v.videoWidth; // Lấy chiều rộng ảnh camera gốc.
      const fullH = v.videoHeight; // Lấy chiều cao ảnh camera gốc.
      this.world.expireRoi(); // Loại ROI cũ nếu đã hết hạn.
      const roi = this.world.roi; // Lấy vùng quan tâm hiện tại.

      let sx = 0, sy = 0, sw = fullW, sh = fullH; // Mặc định chụp toàn bộ khung hình.

      // Vẫn chỉ là 1 ảnh; nếu có pointing ROI thì ưu tiên vùng được chỉ + padding lớn.
      if (roi && roi.w > 0.02 && roi.h > 0.02) { // Chỉ crop ROI nếu kích thước vùng đủ lớn để có ý nghĩa.
        sx = Math.max(0, Math.floor(roi.x * fullW)); // Đổi tọa độ x chuẩn hóa thành pixel và không vượt mép trái.
        sy = Math.max(0, Math.floor(roi.y * fullH)); // Đổi tọa độ y chuẩn hóa thành pixel và không vượt mép trên.
        sw = Math.max(160, Math.min(fullW - sx, Math.floor(roi.w * fullW))); // Tính chiều rộng vùng crop, tối thiểu 160 pixel và không vượt khung hình.
        sh = Math.max(120, Math.min(fullH - sy, Math.floor(roi.h * fullH))); // Tính chiều cao vùng crop, tối thiểu 120 pixel và không vượt khung hình.
        const px = Math.floor(sw * 0.70); // Padding ngang bằng 70% chiều rộng ROI để giữ thêm bối cảnh xung quanh.
        const py = Math.floor(sh * 0.70); // Padding dọc bằng 70% chiều cao ROI.
        sx = Math.max(0, sx - px); // Mở rộng crop sang trái nhưng không vượt mép ảnh.
        sy = Math.max(0, sy - py); // Mở rộng crop lên trên nhưng không vượt mép ảnh.
        sw = Math.min(fullW - sx, sw + px * 2); // Nới rộng vùng crop hai bên nhưng giới hạn theo chiều rộng ảnh.
        sh = Math.min(fullH - sy, sh + py * 2); // Nới cao vùng crop hai phía nhưng giới hạn theo chiều cao ảnh.
      }

      const scale = Math.min(1, MAX_IMAGE_W / sw); // Chỉ thu nhỏ khi ảnh rộng hơn MAX_IMAGE_W; không phóng to ảnh nhỏ.
      canvas.width = Math.max(1, Math.round(sw * scale)); // Đặt chiều rộng canvas, tối thiểu 1 pixel.
      canvas.height = Math.max(1, Math.round(sh * scale)); // Đặt chiều cao canvas, tối thiểu 1 pixel.
      const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }); // Lấy context 2D; alpha false bỏ nền trong suốt, desynchronized ưu tiên vẽ mượt.
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height); // Vẽ phần crop của video vào canvas với kích thước đã thu nhỏ.
      return canvas.toDataURL('image/jpeg', JPEG_QUALITY); // Xuất canvas thành JPEG base64 theo chất lượng đã cấu hình.
    }

    // Lý do: tách hàm Vision riêng và có giới hạn 250 ms giữa các lần gọi để tránh request dồn dập.
    async visionOnce(text, image) { // Gửi một ảnh duy nhất lên Vision và xử lý câu trả lời.
      const now = Date.now(); // Lấy thời điểm hiện tại để kiểm soát tần suất request.
      // Bảo vệ cuối cùng: không cho 2 request Vision chen nhau quá sát.
      if (now - this.lastVisionAt < 250) { // Nếu request trước mới chạy cách đây dưới 250 ms thì chờ phần thời gian còn lại.
        await new Promise(r => setTimeout(r, 250 - (now - this.lastVisionAt))); // Chờ bất đồng bộ, không khóa luồng giao diện.
      }
      this.lastVisionAt = Date.now(); // Ghi mốc thời gian mới sau khi đã chờ đủ.

      const roiNote = this.world.roi // Tạo ghi chú hướng dẫn Vision chú ý vùng người dùng chỉ.
        ? 'Người dùng đang chỉ vào một vùng trong khung hình; hãy ưu tiên đọc vùng đó nhưng vẫn dùng toàn cảnh xung quanh để kiểm chứng.' // Có ROI: ưu tiên vùng được chỉ nhưng vẫn đối chiếu toàn cảnh.
        : 'Không có ROI chỉ điểm rõ ràng; hãy dùng toàn bộ khung hình này.'; // Không có ROI: dùng toàn bộ ảnh để phân tích.

      const people = this.world.peopleCount || 0; // Lấy số người đã được lớp perception xác định.
      const peopleNote = people > 1 // Chỉ thêm hướng dẫn đặc biệt nếu trong ảnh có nhiều hơn một người.
        ? ` Trong khung hình có khoảng ${people} người. Người đang nói chuyện với Hân là người nhìn camera gần nhất; đừng nhầm người khác thành người dùng, không đoán danh tính ai, và nếu không rõ ai đang hỏi thì hỏi lại nhẹ nhàng.` // Nhắc Vision không nhầm người khác với người hỏi, không suy đoán danh tính.
        : ''; // Không cần ghi chú thêm nếu có tối đa một người.

      this.world.lastAction = 'single_frame_vision'; // Ghi nhận hành động hiện tại là phân tích bằng một ảnh.
      this.onAction({ // Thông báo hành động sắp thực hiện cho UI/logic bên ngoài.
        action: this.world.intent === 'exercise_help' ? 'capture_frame_and_vision' : 'single_frame_vision', // Câu hỏi bài tập thì gắn action chuyên biệt; còn lại dùng single-frame Vision.
        priority: this.world.intent === 'exercise_help' ? 90 : 70, // Ưu tiên bài tập cao hơn trường hợp Vision thông thường.
        roi: this.world.roi, // Gửi ROI để thành phần bên ngoài biết vùng đang được quan tâm.
        visual_policy: 'single_frame_per_utterance' // Gửi chính sách một ảnh cho mỗi lượt nói.
      });

      // Lý do: gửi ảnh và transcript trong cùng một request để Vision hiểu người dùng đang hỏi gì về ảnh; không gửi nhiều frame.
      try { // Bắt lỗi gọi Vision để có thể trả thông báo thân thiện.
        const r = await fetch(api('/api/vision'), { // Gọi API Vision với ảnh và transcript hiện tại.
          method: 'POST', // Dùng POST để gửi dữ liệu phân tích.
          headers: { 'Content-Type': 'application/json', ...authHeaders() }, // Gửi kiểu JSON và token xác thực nếu có.
          credentials: 'same-origin', // Giữ credentials cùng origin để gửi cookie nếu hệ thống cần.
          body: JSON.stringify({ // Bắt đầu tạo body JSON.
            image_base64: image, // Ảnh duy nhất được gửi, ở dạng base64.
            message: `${text}\n[LIVE SINGLE-FRAME] Chỉ có đúng 1 ảnh snapshot được chụp ngay lúc người dùng bắt đầu lượt nói này. Không suy diễn từ frame khác. ${roiNote}${peopleNote}`, // Gửi câu nói kèm chỉ dẫn rõ ràng rằng chỉ có một snapshot, không suy diễn frame khác.
            ...(typeof window.getPersonaPayload21 === 'function'
              ? window.getPersonaPayload21()
              : { persona_type: 'female', ...(typeof window.getAddressingPayload21 === 'function' ? window.getAddressingPayload21() : {}) }), // Nếu không thì dùng persona nữ và cấu hình xưng hô dự phòng nếu có.
            client_id: window.__giaHanClientId || null, // Gửi mã client để server liên kết đúng trình duyệt/người dùng.
            live_session_id: this.world.sessionId, // Gửi mã phiên Live hiện tại.
            conversation_id: window.__giaHanConversationId || null // Gửi mã cuộc hội thoại nếu giao diện đã có.
          })
        });

        if (!r.ok) throw new Error(`Vision HTTP ${r.status}`); // HTTP lỗi thì ném lỗi để chuyển sang nhánh catch.
        const d = await r.json(); // Đọc nội dung phản hồi JSON từ server.
        this.world.lastHanReply = String(d.reply || ''); // Lưu câu trả lời mới nhất để người dùng có thể yêu cầu nói lại.
        this.world.task = this.world.intent === 'exercise_help' ? 'homework' : this.world.task; // Nếu đang giúp bài tập thì đánh dấu nhiệm vụ là homework.
        this.world.taskConfidence = String(d.reply || '').length > 20 ? 0.82 : 0.45; // Ước lượng độ tin cậy theo độ dài câu trả lời; đây là heuristic đơn giản.
        this.world.visionConfidence = 0.88; // Ghi nhận độ tin cậy Vision mặc định sau phản hồi thành công.
        this.onReply(d); // Đẩy toàn bộ phản hồi về UI.
      } catch (e) { // Bắt lỗi mạng/server/JSON trong quá trình gọi Vision.
        console.warn('[HAN_LIVE][SINGLE_FRAME_VISION]', e); // Ghi lỗi kỹ thuật vào console để debug.
        this.onReply({ // Trả một phản hồi dự phòng thân thiện thay vì để giao diện im lặng.
          reply: (() => { const n = liveNames(); return `${n.Me} chưa xem được snapshot lúc nãy 🥺 ${n.You} nói lại giúp ${n.me} một lượt nha.`; })(), // Tạo câu nhắc người dùng nói lại, dùng đúng cách xưng hô đã cài.
          safety_level: 'none' // Không đặt mức an toàn đặc biệt cho thông báo lỗi thông thường.
        });
      }
    }

    // Lý do: một điểm tiếp nhận event giúp cập nhật World Model, callback và đồng bộ server theo cùng trình tự.
    handleEvent(e) { // Tiếp nhận event từ Perception, cập nhật World Model và thông báo ra ngoài.
      this.world.event(e); // Lưu sự kiện vào trạng thái phiên.
      this.onEvent(e); // Gọi callback để UI hoặc module khác biết event vừa xảy ra.

      if (e.type === 'stop' && this.isTtsSpeaking()) this.stopTts(); // Nếu có event stop trong lúc TTS đọc thì dừng âm thanh.
      if (e.type === 'wave' && this.world.attention === 'camera') { // Nếu vẫy tay và đang nhìn camera thì có thể phát lời chào.
        this.onAction({ action: 'greet', priority: 50 }); // Báo hành động chào với mức ưu tiên 50.
      }
      this.syncLater(); // Hẹn đồng bộ trạng thái mới lên server.
    }

    // Lý do: debounce 260 ms để nhiều thay đổi nhanh được gom lại; không gọi API sau từng event vì tăng tải mạng.
    syncLater() { // Gom nhiều lần cập nhật gần nhau thành một lần đồng bộ.
      clearTimeout(this._syncTimer); // Hủy timer cũ để không tạo nhiều request liên tiếp.
      this._syncTimer = setTimeout(() => this.sync(), 260); // Sau 260 ms không có cập nhật mới thì mới gọi sync.
    }

    // Lý do: server lưu trạng thái dùng chung giữa các endpoint; lỗi sync được bỏ qua để tương tác local vẫn chạy.
    async sync() { // Đồng bộ World Model với server.
      try { // Bắt lỗi mạng để đồng bộ thất bại không làm hỏng runtime local.
        const d = await this.post('/api/live/context', this.world.context()); // Gửi toàn bộ context lên endpoint lưu trạng thái live.
        if (d?.state) Object.assign(this.world, d.state); // Nếu server trả state thì cập nhật các trường vào World Model.
        this.onState(this.world.context()); // Thông báo trạng thái đã đồng bộ cho giao diện.
      } catch (_) {} // Bỏ qua lỗi đồng bộ; runtime local vẫn tiếp tục.
    }
  }

  /* =====================================================================
   * ĐỢT 3 — GẮN TOÀN BỘ GIAO DIỆN & LUỒNG LIVE VÀO THẲNG TAB LIVE (#shellPaneLive)
   * - Giữ nguyên các id của #liveOverlay để tương thích 100% với app.js & app_shell.js
   * - Đồng bộ HUD perception (mic / vision / affect / transcript) ngay trong tab Live
   * - Khi chuyển sang tab khác (Academy, Hân AI, Cá nhân), khóa gọn trong tab Live,
   *   tuyệt đối không tràn hay chồng lấn lên bản đồ 2D Hân Academy.
   * ===================================================================== */
  function syncLivePerceptionHud(ctx) {
    const listenChip = document.getElementById('liveListeningChip');
    const visionChip = document.getElementById('liveVisionChip');
    const affectChip = document.getElementById('liveAffectChip');
    const transcriptEl = document.getElementById('liveTranscript');
    if (!ctx || typeof ctx !== 'object') return;

    if (listenChip) {
      const st = ctx.speech_state || 'idle';
      listenChip.textContent = st === 'speaking'
        ? '🎙️ Đang nghe cậu nói…'
        : (st === 'finalizing' ? '🎙️ Đang xử lý câu nói…' : (window.__liveModeActive ? '🎙️ Sẵn sàng nghe' : '🎙️ Mic đang tắt'));
    }
    if (visionChip) {
      if (ctx.perception_available) {
        const roiTxt = ctx.object_hint === 'pointed_region' ? ' · Đã khoanh vùng chỉ tay' : '';
        visionChip.textContent = `👁️ Quan sát (${Math.round(Number(ctx.perception_fps) || 0)} fps)${roiTxt}`;
      } else {
        visionChip.textContent = window.__liveModeActive ? '👁️ Chế độ 1 ảnh / lượt nói' : '👁️ Sẵn sàng quan sát';
      }
    }
    if (affectChip) {
      const attn = ctx.attention === 'camera' ? '🙂 Đang nhìn Hân' : (ctx.attention === 'away' ? '👀 Đang nhìn vở/xung quanh' : '😐 Chưa có tín hiệu');
      affectChip.textContent = attn;
    }
    if (transcriptEl) {
      transcriptEl.textContent = ctx.transcript ? `“${ctx.transcript}”` : '';
    }
  }

  function mountLiveTabHost() {
    const pane = document.getElementById('shellPaneLive');
    const overlay = document.getElementById('liveOverlay');
    const canvas = document.getElementById('liveCaptureCanvas');
    if (!pane || !overlay) return;

    let stage = document.getElementById('shellLiveStageMount');
    if (!stage) {
      stage = pane.querySelector('.shell-live-stage-mount');
    }
    if (stage && overlay.parentElement !== stage) {
      stage.appendChild(overlay);
    } else if (!stage && overlay.parentElement !== pane) {
      pane.appendChild(overlay);
    }
    if (canvas && canvas.parentElement !== pane) {
      pane.appendChild(canvas);
    }
    overlay.classList.add('is-tab-mounted');

    const updateTabIsolation = (activeTab) => {
      const tab = activeTab || document.body.getAttribute('data-shell-tab') || 'academy';
      const inLiveTab = tab === 'live';
      pane.classList.toggle('is-live-running', !!window.__liveModeActive);
      overlay.setAttribute('data-in-live-tab', inLiveTab ? 'true' : 'false');
      if (!inLiveTab) {
        overlay.setAttribute('aria-hidden', 'true');
      } else {
        overlay.setAttribute('aria-hidden', window.__liveModeActive ? 'false' : 'false');
      }
    };

    window.addEventListener('han:shell:tab', (e) => {
      updateTabIsolation(e && e.detail && e.detail.tab);
    });
    new MutationObserver(() => updateTabIsolation()).observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'data-shell-tab']
    });
    updateTabIsolation();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountLiveTabHost, { once: true });
  } else {
    mountLiveTabHost();
  }

  window.HanLiveV5 = { // Công khai API của runtime để file giao diện khác có thể khởi tạo và sử dụng.
    create: opts => {
      const userOnState = opts && opts.onState;
      return new Agent({
        ...opts,
        onState: (ctx) => {
          syncLivePerceptionHud(ctx);
          if (typeof userOnState === 'function') userOnState(ctx);
        }
      });
    }, // Hàm tạo Agent mới với các callback/tùy chọn từ bên ngoài và đồng bộ HUD tab Live.
    mountTab: mountLiveTabHost,
    syncHud: syncLivePerceptionHud,
    inferIntent: intentOf, // Công khai hàm phân loại ý định để module khác có thể dùng chung luật.
    version: '5.2.0-tab-isolated' // Phiên bản runtime gắn độc lập vào tab Live.
  }; // Kết thúc IIFE và thực thi ngay để không tạo biến toàn cục ngoài ý muốn.
})();
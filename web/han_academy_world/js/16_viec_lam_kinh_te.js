'use strict';
/* ===== MODULE 16: NỀN MÓNG KINH TẾ MỤC 10 · VÍ XU & SỔ CÁI SUPABASE RPC · QUỸ NGÂN SÁCH · VIỆC LÀM HÂN CORP ===== */
(() => {
  if (window.HAN_ECON) return;

  const ECON_KEY = 'han_econ_v1';
  const QUEUE_KEY = 'han_xu_tx_queue_v1';
  const DEFAULT_STATE_BUDGET = 50000; // Quỹ dự phòng ban đầu theo Mục 10.6
  const CAFE_PRICE = 10;              // Giá chuẩn ly café / bánh ngọt tại Quán Café theo Mục 10.8

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const fmtXu = (n) => {
    const v = Math.trunc(+n || 0);
    return v.toLocaleString('vi-VN') + ' Xu';
  };

  const BLD_LABELS = {
    admin: '🏛️ Hành chính',
    police: '🚔 Đồn CSGT',
    hospital: '🏥 Bệnh viện',
    fire: '🚒 Cứu hỏa 114',
    fire_station: '🚒 Cứu hỏa 114',
    bank: '🏦 Ngân hàng',
    hr: '🏢 Hân Corp',
    hr_office: '🏢 Hân Corp',
    school: '🏫 Học viện',
    lib: '📚 Thư viện',
    lux: '✨ Luxury',
    cafe: '☕ Quán Café',
    market: '🐟 Chợ Phố',
    minimart: '🏪 Mini 24/7',
    garage: '⛽ Trạm Xăng & Gara',
    garage_tune: '⛽ Trạm Xăng & Gara',
    showroom: '🏎️ Showroom',
    hotel: '🏨 Khách sạn',
    hotel_lobby: '🏨 Khách sạn',
    apt: '🏙️ Skyview',
    apartment: '🏙️ Skyview',
    billiards: '🎱 Hân Club',
    cinema: '🎬 Rạp Phim',
    fishing: '🎣 Bến Câu',
    fishing_shop: '🎣 Bến Câu',
    marina: '⛵ Du thuyền',
    bball: '🏀 Thể thao',
    pet_shop: '🐾 Thú Cưng',
    city: '🌆 Thành phố'
  };

  /* --- 1. DANH MỤC 11 NGHỀ CHUẨN MỤC 10.2 (ĐỦ KHỐI NHÀ NƯỚC & DOANH NGHIỆP, GẮN TÒA SẴN CÓ) --- */
  const JOBS = [
    {
      id: 'cafe_waiter',
      ico: '☕',
      title: 'Phục vụ Quán Café',
      sector: 'private',
      buildingId: 'cafe',
      buildingName: 'Quán Café Ven Sông',
      baseWage: 100,
      shiftSec: 8,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Nhẹ',
      effort: { stamina: 14, hunger: 10, sleep: 6 },
      workDesc: 'Đang bưng khay phục vụ khách & dọn bàn tại Quán Café...',
      questions: [
        {
          q: 'Khách gọi Cà phê sữa đá ít ngọt nhưng quán vừa hết đá viên lớn, bạn xử lý thế nào?',
          opts: [
            'Xin phép khách dùng đá viên nhỏ, pha đúng lượng sữa ít ngọt và mời khách nước lọc chờ',
            'Tự ý đổi sang Cappuccino nóng mà không hỏi ý kiến khách',
            'Báo hết hàng và từ chối phục vụ'
          ],
          ans: 0
        },
        {
          q: 'Khi bàn ngoài trời vừa có khách rời đi và để lại ly rỗng, ưu tiên đúng của phục vụ là gì?',
          opts: [
            'Để cuối ngày dọn một thể cho đỡ mệt',
            'Thu dọn khay ly ngay, lau sạch mặt bàn để đón lượt khách tiếp theo',
            'Chỉ cất ly, không cần lau bàn'
          ],
          ans: 1
        }
      ]
    },
    {
      id: 'mart_seller',
      ico: '🏪',
      title: 'Bán hàng Siêu thị 24/7',
      sector: 'private',
      buildingId: 'minimart',
      buildingName: 'Siêu thị Mini 24/7',
      baseWage: 100,
      shiftSec: 8,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Nhẹ',
      effort: { stamina: 14, hunger: 10, sleep: 6 },
      workDesc: 'Đang kiểm hạn sử dụng, châm hàng lên kệ & quét mã thanh toán...',
      questions: [
        {
          q: 'Khi xếp lô sữa và bánh mì mới nhập lên kệ Siêu thị Mini 24/7, nguyên tắc nào đúng?',
          opts: [
            'Hàng mới xếp ra ngoài cho đẹp, hàng cũ đẩy lùi vào trong',
            'Nhập trước – Xuất trước (FIFO): đưa hàng hạn gần hơn ra phía trước và loại bỏ hàng hết hạn',
            'Đổ lẫn lộn vào giỏ cho nhanh'
          ],
          ans: 1
        },
        {
          q: 'Khách trực ca đêm ghé mua mì ly lúc 01:00 sáng và hỏi khu nước nóng, bạn làm gì?',
          opts: [
            'Hướng dẫn tận tình tới quầy nước nóng và kiểm tra đủ đũa muỗng cho khách',
            'Bảo khách mang về nhà tự nấu',
            'Tắt đèn đóng cửa không bán ban đêm'
          ],
          ans: 0
        }
      ]
    },
    {
      id: 'security_guard',
      ico: '🛡️',
      title: 'Bảo vệ Tòa nhà',
      sector: 'private',
      buildingId: 'apt',
      buildingName: 'Chung cư Cao cấp Skyview',
      baseWage: 100,
      shiftSec: 9,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Vừa',
      effort: { stamina: 16, hunger: 11, sleep: 7 },
      workDesc: 'Đang trực sảnh camera, kiểm soát cổng & hướng dẫn đỗ xe...',
      questions: [
        {
          q: 'Có người lạ muốn lên thẳng tầng Penthouse khi chưa đăng ký ở sảnh, bạn xử lý sao?',
          opts: [
            'Mở thang máy cho lên tự do để tránh mất lòng',
            'Lịch sự đề nghị xuất trình thông tin/liên hệ chủ hộ xác nhận trước khi hướng dẫn lên tầng',
            'Quát mắng đuổi khách ra khỏi cổng'
          ],
          ans: 1
        },
        {
          q: 'Khi tuần tra ca tối phát hiện xe đỗ chắn lối thoát hiểm sảnh chung cư, bạn cần làm gì?',
          opts: [
            'Làm ngơ vì không phải xe của mình',
            'Nhắc chủ xe di chuyển về đúng ô quy định để giữ thông thoáng lối cứu hỏa',
            'Tự ý tháo bánh xe của cư dân'
          ],
          ans: 1
        }
      ]
    },
    {
      id: 'hotel_reception',
      ico: '🛎️',
      title: 'Thu ngân / Lễ tân Khách sạn',
      sector: 'private',
      buildingId: 'hotel',
      buildingName: 'Khách sạn 5 Sao Hân Grand',
      baseWage: 105,
      shiftSec: 9,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Nhẹ',
      effort: { stamina: 14, hunger: 10, sleep: 7 },
      workDesc: 'Đang làm thủ tục Check-in, đối soát hóa đơn & giao chìa khóa phòng...',
      questions: [
        {
          q: 'Khách đến Check-in phòng Suite VIP nhưng phòng đang dọn nốt 5 phút cuối, bạn ứng xử thế nào?',
          opts: [
            'Mời khách ngồi sofa sảnh dùng trà chào mừng, làm thủ tục trước và báo ngay khi phòng sẵn sàng',
            'Bắt khách đứng chờ ngoài cửa khách sạn',
            'Giao đại phòng chưa dọn vệ sinh cho khách'
          ],
          ans: 0
        },
        {
          q: 'Khi thu ngân kết ca phát hiện khách trả thừa 20 Xu tiền phòng, bạn xử lý ra sao?',
          opts: [
            'Bỏ riêng vào túi coi như tiền thưởng',
            'Ghi rõ sổ đối soát, báo ngay và hoàn trả đúng 20 Xu cho khách',
            'Sửa lại giá phòng trên phiếu cho khớp'
          ],
          ans: 1
        }
      ]
    },
    {
      id: 'garage_mech',
      ico: '🔧',
      title: 'Thợ Gara Sửa & Độ xe',
      sector: 'private',
      buildingId: 'garage',
      buildingName: 'Trạm Xăng / Sạc EV & Gara',
      baseWage: 120,
      shiftSec: 10,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Khá nặng',
      effort: { stamina: 22, hunger: 15, sleep: 8 },
      workDesc: 'Đang cân chỉnh cầu nâng, kiểm tra phanh, lốp & hệ thống điện xe...',
      questions: [
        {
          q: 'Trước khi bấm nâng ô tô lên cầu nâng bảo dưỡng gầm tại Gara, bước an toàn bắt buộc là gì?',
          opts: [
            'Nâng thật nhanh trong lúc tài xế vẫn ngồi nổ máy trên xe',
            'Đưa xe về số P / kéo phanh tay, tắt máy và kê đúng 4 điểm tỳ khung gầm',
            'Chỉ cần kê 2 chân cầu nâng bên trái'
          ],
          ans: 1
        },
        {
          q: 'Xe điện VinF VF3 vào trạm báo pin yếu và lốp non hơi, quy trình phục vụ chuẩn là gì?',
          opts: [
            'Đổ xăng A95 vào cổng sạc cho nhanh',
            'Cắm trụ sạc EV đúng chuẩn, kiểm tra áp suất 4 lốp và bàn giao thông số rõ ràng',
            'Chỉ rửa bọt tuyết bên ngoài rồi thu tiền độ xe'
          ],
          ans: 1
        }
      ]
    },
    {
      id: 'academy_teacher',
      ico: '📚',
      title: 'Giáo viên Học viện',
      sector: 'state',
      buildingId: 'school',
      buildingName: 'Trường Học viện Hân Academy',
      baseWage: 130,
      shiftSec: 10,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Vừa',
      effort: { stamina: 18, hunger: 12, sleep: 9 },
      workDesc: 'Đang giảng bài trên lớp 6 bàn đôi & hướng dẫn thực hành STEM...',
      questions: [
        {
          q: 'Trong tiết học có học viên chưa hiểu công thức Δ = b² − 4ac, giáo viên nên làm gì?',
          opts: [
            'Bỏ qua để kịp chép hết bảng',
            'Lấy ví dụ minh họa từng bước trực quan và khích lệ học viên tự giải thử 1 câu ngắn',
            'Trừ điểm chuyên cần vì hỏi bài trong giờ'
          ],
          ans: 1
        },
        {
          q: 'Trước buổi thực hành tại Phòng thí nghiệm STEM của Học viện, quy tắc đầu tiên là gì?',
          opts: [
            'Phổ biến quy tắc an toàn, kiểm tra kính bảo hộ và dụng cụ trước khi thao tác',
            'Cho học viên tự pha hóa chất tùy ý không cần hướng dẫn',
            'Khóa vòi nước và bình chữa cháy lại'
          ],
          ans: 0
        }
      ]
    },
    {
      id: 'admin_officer',
      ico: '🏛️',
      title: 'Cán bộ một cửa Hành chính',
      sector: 'state',
      buildingId: 'admin',
      buildingName: 'Trung tâm Hành chính',
      baseWage: 130,
      shiftSec: 9,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Vừa',
      effort: { stamina: 16, hunger: 11, sleep: 8 },
      workDesc: 'Đang tiếp nhận hồ sơ công dân, đối chiếu dữ liệu & cấp giấy tờ...',
      questions: [
        {
          q: 'Công dân mới đến làm Thẻ Công dân lần đầu nhưng còn thiếu thông tin tờ khai, bạn hướng dẫn thế nào?',
          opts: [
            'Trả hồ sơ không giải thích, hẹn tuần sau quay lại',
            'Hướng dẫn điền bổ sung một lần rõ ràng và cấp Thẻ lần đầu miễn phí 0 Xu đúng Mục 10.3',
            'Thu thêm phí ngoài quy định để làm nhanh'
          ],
          ans: 1
        },
        {
          q: 'Nguyên tắc thu lệ phí hành chính và hạch toán tại Trung tâm Hành chính là gì?',
          opts: [
            'Mọi khoản lệ phí đều niêm yết công khai, ghi vào sổ cái và nộp đủ vào Quỹ Ngân sách Nhà nước',
            'Thu tiền mặt không cần biên lai',
            'Tùy cảm tính cán bộ trực quầy'
          ],
          ans: 0
        }
      ]
    },
    {
      id: 'bank_teller',
      ico: '🏦',
      title: 'Giao dịch viên Ngân hàng',
      sector: 'private',
      buildingId: 'bank',
      buildingName: 'Ngân hàng Trung tâm',
      baseWage: 130,
      shiftSec: 9,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Vừa',
      effort: { stamina: 16, hunger: 11, sleep: 8 },
      workDesc: 'Đang kiểm đếm Xu, xử lý gửi tiết kiệm & đối chiếu sao kê sổ cái...',
      questions: [
        {
          q: 'Theo biểu thuế TNCN lũy tiến tuần (Mục 10.3), mức thu nhập tuần nào được miễn thuế 0%?',
          opts: [
            'Đến 700 Xu / tuần (khoảng 7 ca cơ bản)',
            'Mọi mức thu nhập từ 100 Xu đều đóng 15%',
            'Trên 2.800 Xu / tuần mới miễn thuế'
          ],
          ans: 0
        },
        {
          q: 'Khi khách hàng yêu cầu tra cứu chênh lệch số dư Ví Xu, quy trình chuẩn của Giao dịch viên là gì?',
          opts: [
            'Tự cộng thêm Xu vào trình duyệt cho khách vui',
            'Kiểm tra danh tính Thẻ Công dân, đối chiếu từng bút toán trên bảng Sổ cái (ledger) minh bạch',
            'Xóa lịch sử giao dịch cũ đi'
          ],
          ans: 1
        }
      ]
    },
    {
      id: 'police_csgt',
      ico: '🚔',
      title: 'Cảnh sát khu vực / CSGT',
      sector: 'state',
      buildingId: 'police',
      buildingName: 'Đồn Cảnh sát & Trụ sở CSGT',
      baseWage: 140,
      shiftSec: 11,
      reqLicense: true,
      reqLabel: 'Thẻ Công dân + Bằng lái A2/B2',
      weightLabel: 'Nặng',
      effort: { stamina: 26, hunger: 18, sleep: 10 },
      workDesc: 'Đang tuần tra đảm bảo trật tự & điều tiết giao thông tại chốt cầu...',
      questions: [
        {
          q: 'Theo quy định Mục 10.4, tiền phạt vi phạm giao thông được nộp về đâu?',
          opts: [
            'Nộp 100% vào Quỹ Ngân sách Nhà nước và ghi nhật ký minh bạch, người phạt không hưởng riêng',
            'Chia trực tiếp cho ca trực tại chốt',
            'Thu tiền mặt không lập biên bản'
          ],
          ans: 0
        },
        {
          q: 'Phát hiện người điều khiển mô tô PKL chưa có Bằng lái A2 qua chốt kiểm soát, bạn xử lý thế nào?',
          opts: [
            'Cho đi luôn không cần nhắc nhở',
            'Dừng xe an toàn, thông báo lỗi rõ ràng, lập biên bản đúng mức quy định và hướng dẫn thi bằng tại Hành chính',
            'Truy đuổi tốc độ cao trên vỉa hè đông người đi bộ'
          ],
          ans: 1
        }
      ]
    },
    {
      id: 'firefighter_114',
      ico: '🚒',
      title: 'Lính cứu hỏa 114',
      sector: 'state',
      buildingId: 'fire',
      buildingName: 'Trạm Cứu hỏa Thành phố 114',
      baseWage: 150,
      shiftSec: 11,
      reqLicense: false,
      reqLabel: 'Thẻ Công dân',
      weightLabel: 'Rất nặng',
      effort: { stamina: 30, hunger: 20, sleep: 12 },
      workDesc: 'Đang mang đồ bảo hộ 114, kiểm tra áp lực vòi rồng & trực chiến chữa cháy...',
      questions: [
        {
          q: 'Khi tiếp cận đám cháy phát sinh từ tủ điện đang có điện, bước xử lý an toàn đầu tiên là gì?',
          opts: [
            'Phun thẳng vòi nước vào tủ điện khi chưa ngắt cầu dao',
            'Ngắt nguồn điện tổng khu vực ngay lập tức, dùng bình chữa cháy CO₂/bột chuyên dụng và khoanh vùng an toàn',
            'Đứng chờ lửa tự tắt'
          ],
          ans: 1
        },
        {
          q: 'Khi chuông báo động 114 vang lên tại trạm trực, ưu tiên của đội hình chữa cháy là gì?',
          opts: [
            'Mặc đủ đồ bảo hộ & bình thở chuẩn quy định, phối hợp theo lệnh chỉ huy đội, không tách lẻ một mình',
            'Chạy tay không ra hiện trường không cần bảo hộ',
            'Đợi hết ca trực mới xuất xe'
          ],
          ans: 0
        }
      ]
    },
    {
      id: 'hospital_doctor',
      ico: '🩺',
      title: 'Bác sĩ Bệnh viện',
      sector: 'state',
      buildingId: 'hospital',
      buildingName: 'Bệnh viện Đa khoa Hân Academy',
      baseWage: 180,
      shiftSec: 12,
      reqLicense: false,
      reqMedical: true,
      reqLabel: 'Thẻ Công dân + Chuyên môn Y tế',
      weightLabel: 'Nặng',
      effort: { stamina: 24, hunger: 16, sleep: 12 },
      workDesc: 'Đang thăm khám lâm sàng, đọc điện tâm đồ ECG & xử trí ca cấp cứu...',
      questions: [
        {
          q: '[Chuyên môn Y tế 1] Bệnh nhân nhập viện vã mồ hôi lạnh, run tay, choáng váng do nhịn đói tụt đường huyết (còn tỉnh), xử trí ban đầu nào đúng?',
          opts: [
            'Tiêm ngay liều Insulin hạ đường huyết',
            'Cho bệnh nhân nằm nghỉ an toàn, bổ sung ngay đường hấp thu nhanh (nước đường/glucose) và theo dõi sinh hiệu',
            'Yêu cầu bệnh nhân chạy bộ cho ấm người'
          ],
          ans: 1
        },
        {
          q: '[Chuyên môn Y tế 2] Khi cấp cứu người bất tỉnh ngừng thở ngừng tim ngoài cộng đồng, thao tác ưu tiên chuẩn là gì?',
          opts: [
            'Gọi hỗ trợ cấp cứu, đặt nạn nhân nằm ngửa trên nền cứng và ép tim ngoài lồng ngực chuẩn 100–120 lần/phút',
            'Đổ nước chanh vào miệng khi nạn nhân đang bất tỉnh',
            'Xốc vác nạn nhân chạy vòng quanh'
          ],
          ans: 0
        }
      ]
    }
  ];

  const JOB_BY_ID = {};
  JOBS.forEach((j) => { JOB_BY_ID[j.id] = j; });

  /* --- 2. TRẠNG THÁI KINH TẾ & HÀNG ĐỢI GIAO DỊCH LOCALSTORAGE --- */
  const st = {
    gameDay: 1,
    lastClkDay: null,
    stateBudget: DEFAULT_STATE_BUDGET,
    budgetSynced: false,
    walletSyncedFor: '',
    jobId: '',
    status: 'none',       // 'none' | 'probation' (x0.7) | 'official' (x1.0)
    jobShifts: 0,         // Số ca đã hoàn thành ở nghề hiện tại (đủ 3 -> Chính thức)
    totalShifts: 0,
    shiftsByDay: {},      // { [gameDay]: count }
    ledger: []            // Sổ cái local [{ id, amount, reason, building_id, created_at, game_day, week_idx, taxable }]
  };

  let txQueue = [];
  let serverLedger = null;
  let lastLedgerSyncAt = 0;
  let lastBudgetSyncAt = 0;
  let syncInFlight = false;
  let queueFlushing = false;
  let rpcTxMissing = false;

  function loadLocalEcon() {
    try {
      const raw = JSON.parse(localStorage.getItem(ECON_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (Number.isInteger(raw.gameDay) && raw.gameDay >= 1) st.gameDay = raw.gameDay;
        if (raw.lastClkDay != null) st.lastClkDay = raw.lastClkDay | 0;
        if (Number.isFinite(+raw.stateBudget)) st.stateBudget = Math.max(0, Math.trunc(+raw.stateBudget));
        if (typeof raw.jobId === 'string' && JOB_BY_ID[raw.jobId]) st.jobId = raw.jobId;
        if (raw.status === 'probation' || raw.status === 'official') st.status = raw.status;
        if (Number.isInteger(raw.jobShifts) && raw.jobShifts >= 0) st.jobShifts = raw.jobShifts;
        if (Number.isInteger(raw.totalShifts) && raw.totalShifts >= 0) st.totalShifts = raw.totalShifts;
        if (raw.shiftsByDay && typeof raw.shiftsByDay === 'object') st.shiftsByDay = raw.shiftsByDay;
        if (Array.isArray(raw.ledger)) st.ledger = raw.ledger.slice(0, 60);
      }
    } catch (_) {}
    try {
      const q = JSON.parse(localStorage.getItem(QUEUE_KEY) || 'null');
      if (Array.isArray(q)) txQueue = q.slice(0, 50);
    } catch (_) {}
    if (!st.ledger.length && window.HAN_WALLET && typeof window.HAN_WALLET.getTxLog === 'function') {
      st.ledger = window.HAN_WALLET.getTxLog().map((x, idx) => {
        const amt = Number.isFinite(+x.amt) ? +x.amt : (parseInt(String(x.d || '0').replace(/[^\d+-]/g, ''), 10) || 0);
        const reason = String(x.t || 'Giao dịch Xu');
        return {
          id: 'init_' + idx,
          amount: amt,
          reason,
          building_id: String(x.bld || 'bank'),
          created_at: x.ts ? new Date(x.ts).toISOString() : new Date().toISOString(),
          game_day: st.gameDay,
          week_idx: Math.floor((st.gameDay - 1) / 7) + 1,
          taxable: !/rút tiết kiệm|khởi tạo ví|hoàn tiền/i.test(reason)
        };
      });
    }
  }

  function saveLocalEcon() {
    // Dọn bớt shiftsByDay cũ hơn 14 ngày game để giữ localStorage gọn nhẹ
    const keepDays = {};
    Object.keys(st.shiftsByDay || {}).forEach((k) => {
      if ((+k || 0) >= st.gameDay - 14) keepDays[k] = st.shiftsByDay[k] | 0;
    });
    st.shiftsByDay = keepDays;
    try {
      localStorage.setItem(ECON_KEY, JSON.stringify({
        gameDay: st.gameDay,
        lastClkDay: st.lastClkDay,
        stateBudget: st.stateBudget,
        jobId: st.jobId,
        status: st.status,
        jobShifts: st.jobShifts,
        totalShifts: st.totalShifts,
        shiftsByDay: st.shiftsByDay,
        ledger: st.ledger.slice(0, 60)
      }));
    } catch (_) {}
  }

  function saveQueue() {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(txQueue.slice(0, 50))); } catch (_) {}
  }

  loadLocalEcon();

  /* --- 3. ĐỒNG BỘ NGÀY GAME (1 NGÀY GAME = 24 PHÚT THẬT THEO HAN_CLOCK) --- */
  function getGameDay() {
    const clk = window.HAN_CLOCK;
    if (clk && typeof clk.day === 'number') {
      const cur = ((clk.day | 0) % 7 + 7) % 7;
      if (st.lastClkDay == null) {
        st.lastClkDay = cur;
        if (st.gameDay < 1) st.gameDay = cur + 1;
        saveLocalEcon();
      } else if (cur !== st.lastClkDay) {
        const diff = (cur - st.lastClkDay + 7) % 7;
        if (diff > 0) {
          st.gameDay += diff;
          st.lastClkDay = cur;
          saveLocalEcon();
        }
      }
    }
    return Math.max(1, st.gameDay | 0);
  }

  function getGameWeek() {
    return Math.floor((getGameDay() - 1) / 7) + 1;
  }

  function getShiftsToday() {
    const d = getGameDay();
    return Math.max(0, st.shiftsByDay[d] | 0);
  }

  setInterval(getGameDay, 2000);

  /* --- 4. THUẾ TNCN LŨY TIẾN TUẦN (MỤC 10.3: 0% / 5% / 10% / 15%) --- */
  function calcPersonalIncomeTax(weeklyIncome) {
    const inc = Math.max(0, Math.round(+weeklyIncome || 0));
    let rate = 0;
    let tax = 0;
    let bracketLabel = '0% (Miễn thuế ≤ 700 Xu)';
    if (inc > 2800) {
      rate = 15;
      tax = Math.round(700 * 0.05 + 1400 * 0.10 + (inc - 2800) * 0.15);
      bracketLabel = '15% (Trên 2.800 Xu)';
    } else if (inc > 1400) {
      rate = 10;
      tax = Math.round(700 * 0.05 + (inc - 1400) * 0.10);
      bracketLabel = '10% (1.401 – 2.800 Xu)';
    } else if (inc > 700) {
      rate = 5;
      tax = Math.round((inc - 700) * 0.05);
      bracketLabel = '5% (701 – 1.400 Xu)';
    }
    return { income: inc, rate, tax, bracketLabel };
  }

  function isTaxableIncomeReason(reason) {
    const s = String(reason || '').toLowerCase();
    if (!s) return true;
    if (/rút tiết kiệm|khởi tạo ví|hoàn tiền/.test(s)) return false;
    return true;
  }

  function getEffectiveLedger() {
    if (Array.isArray(serverLedger) && serverLedger.length) return serverLedger;
    if (st.ledger.length) return st.ledger;
    if (window.HAN_WALLET && typeof window.HAN_WALLET.getTxLog === 'function') {
      return window.HAN_WALLET.getTxLog().map((x, idx) => ({
        id: 'loc_' + idx,
        amount: Number.isFinite(+x.amt) ? +x.amt : (parseInt(String(x.d || '0').replace(/[^\d+-]/g, ''), 10) || 0),
        reason: x.t || 'Giao dịch Xu',
        building_id: x.bld || 'city',
        created_at: x.ts ? new Date(x.ts).toISOString() : null,
        game_day: st.gameDay,
        week_idx: getGameWeek()
      }));
    }
    return [];
  }

  function computeWeeklyIncome() {
    const rows = getEffectiveLedger();
    const curWk = getGameWeek();
    const weekAgoMs = Date.now() - 7 * 24 * 3600 * 1000;
    let total = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const amt = Math.trunc(+r.amount || 0);
      if (amt <= 0) continue;
      if (r.taxable === false || !isTaxableIncomeReason(r.reason)) continue;
      if (r.week_idx != null) {
        if ((r.week_idx | 0) !== curWk) continue;
      } else if (r.created_at) {
        const ms = Date.parse(r.created_at);
        if (Number.isFinite(ms) && ms < weekAgoMs) continue;
      }
      total += amt;
    }
    return total;
  }

  /* --- 5. KẾT NỐI SUPABASE RPC & HÀNG ĐỢI CHỐNG GỌI TRÙNG (rpc_get_wallet, rpc_xu_tx, ledger, state_budget) --- */
  function isGuestMode() {
    const ext = window.HanExt;
    if (!ext || typeof ext.isGuest !== 'function') return true;
    if (ext.isVisiting && ext.isVisiting()) return true;
    return ext.isGuest();
  }

  function currentUserId() {
    const ext = window.HanExt;
    return (ext && ext.user && ext.user.userId) ? String(ext.user.userId) : '';
  }

  function pendingQueueDelta(uid) {
    let sum = 0;
    for (let i = 0; i < txQueue.length; i++) {
      if (!uid || txQueue[i].userId === uid) sum += (txQueue[i].amount | 0);
    }
    return sum;
  }

  function unwrapRpcObj(res) {
    if (Array.isArray(res)) return res[0] != null ? res[0] : null;
    return res;
  }

  function extractBalance(res) {
    const o = unwrapRpcObj(res);
    if (typeof o === 'number' && Number.isFinite(o)) return Math.trunc(o);
    if (o && typeof o === 'object') {
      const cand = o.balance != null ? o.balance : (o.new_balance != null ? o.new_balance : (o.xu != null ? o.xu : o.wallet_balance));
      if (cand != null && Number.isFinite(+cand)) return Math.trunc(+cand);
    }
    return null;
  }

  function adjustLocalBudgetPreview(amount, reason, buildingId, meta) {
    if (st.budgetSynced) return;
    const s = String(reason || '').toLowerCase();
    const sec = (meta && meta.sector) || '';
    if (amount < 0 && (/phạt|bảo lãnh|lệ phí|thuế/.test(s) || buildingId === 'admin' || buildingId === 'police')) {
      st.stateBudget = Math.max(0, st.stateBudget + Math.abs(amount));
      saveLocalEcon();
    } else if (amount > 0 && (sec === 'state' || /dập đám cháy|gương mẫu/.test(s))) {
      st.stateBudget = Math.max(0, st.stateBudget - amount);
      saveLocalEcon();
    }
  }

  let _lastEnqSig = '';
  let _lastEnqAt = 0;

  function recordAndEnqueueTx(entry, meta) {
    const amt = Math.trunc(+entry.amt || 0);
    if (!amt) return;
    const reason = String(entry.t || 'Giao dịch Xu').slice(0, 160);
    const buildingId = String((meta && meta.buildingId) || entry.bld || 'city').slice(0, 40);
    const now = Date.now();
    const gDay = getGameDay();
    const wk = getGameWeek();

    // Ghi vào Sổ cái local ngay lập tức để UI luôn mượt ở cả Chế độ Khách lẫn Online
    const txId = 'tx_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    const localRow = {
      id: txId,
      amount: amt,
      reason,
      building_id: buildingId,
      created_at: new Date(now).toISOString(),
      game_day: gDay,
      week_idx: wk,
      taxable: meta && meta.taxable === false ? false : isTaxableIncomeReason(reason)
    };
    st.ledger.unshift(localRow);
    if (st.ledger.length > 60) st.ledger.length = 60;
    if (Array.isArray(serverLedger)) {
      serverLedger.unshift(localRow);
      if (serverLedger.length > 60) serverLedger.length = 60;
    }
    adjustLocalBudgetPreview(amt, reason, buildingId, meta);
    saveLocalEcon();

    if (isGuestMode() || rpcTxMissing) return;

    // Chống gọi trùng cùng thao tác bấm đúp trong 180ms
    const sig = amt + '|' + reason + '|' + buildingId;
    if (sig === _lastEnqSig && now - _lastEnqAt < 180) return;
    _lastEnqSig = sig;
    _lastEnqAt = now;

    const uid = currentUserId();
    if (!uid) return;
    txQueue.push({
      txId,
      userId: uid,
      amount: amt,
      reason,
      buildingId,
      createdAt: now
    });
    saveQueue();
    flushTxQueue();
  }

  async function flushTxQueue() {
    if (queueFlushing || !txQueue.length || isGuestMode() || rpcTxMissing) return;
    const ext = window.HanExt;
    if (!ext || typeof ext.rpc !== 'function') return;
    queueFlushing = true;
    try {
      while (txQueue.length && !isGuestMode()) {
        const item = txQueue[0];
        const uid = currentUserId();
        if (item.userId && uid && item.userId !== uid) {
          txQueue.shift();
          saveQueue();
          continue;
        }
        try {
          const res = await ext.rpc('rpc_xu_tx', [
            { p_user_id: item.userId, p_amount: item.amount, p_reason: item.reason, p_building_id: item.buildingId, p_tx_id: item.txId },
            { p_user_id: item.userId, p_amount: item.amount, p_reason: item.reason, p_building_id: item.buildingId },
            { user_id: item.userId, amount: item.amount, reason: item.reason, building_id: item.buildingId }
          ]);
          txQueue.shift();
          saveQueue();
          const srvBal = extractBalance(res);
          if (srvBal != null && window.HAN_WALLET && typeof window.HAN_WALLET.setBalanceFromServer === 'function') {
            window.HAN_WALLET.setBalanceFromServer(srvBal + pendingQueueDelta(uid));
          }
        } catch (err) {
          if (err && err.status === 404) {
            // Hàm RPC chưa tạo trên project Supabase -> chuyển sang lưu local mượt, không treo hàng đợi
            rpcTxMissing = true;
            txQueue = [];
            saveQueue();
            console.info('[HAN_ECON] rpc_xu_tx chưa có trên Supabase, dùng Sổ cái local dự phòng.');
            break;
          }
          if (err && err.status >= 400 && err.status < 500 && err.status !== 429) {
            console.warn('[HAN_ECON] Bỏ qua giao dịch RPC bị từ chối:', err.message);
            txQueue.shift();
            saveQueue();
            await syncWalletFromRpc(true);
            break;
          }
          setTimeout(flushTxQueue, 5000);
          break;
        }
      }
    } finally {
      queueFlushing = false;
    }
  }

  async function syncWalletFromRpc(silent) {
    if (isGuestMode()) return null;
    const ext = window.HanExt;
    const uid = currentUserId();
    if (!ext || !uid || typeof ext.rpc !== 'function') return null;
    try {
      const res = await ext.rpc('rpc_get_wallet', [
        { p_user_id: uid },
        { user_id: uid }
      ]);
      const obj = unwrapRpcObj(res);
      const bal = extractBalance(res);
      if (bal != null && window.HAN_WALLET && typeof window.HAN_WALLET.setBalanceFromServer === 'function') {
        const sav = (obj && typeof obj === 'object' && Number.isFinite(+obj.savings)) ? +obj.savings : undefined;
        window.HAN_WALLET.setBalanceFromServer(bal + pendingQueueDelta(uid), sav);
      }
      if (obj && typeof obj === 'object' && obj.state_budget != null && Number.isFinite(+obj.state_budget)) {
        st.stateBudget = Math.max(0, Math.trunc(+obj.state_budget));
        st.budgetSynced = true;
        saveLocalEcon();
      }
      st.walletSyncedFor = uid;
      return bal;
    } catch (e) {
      if (!silent) console.info('[HAN_ECON] rpc_get_wallet fallback local:', e.message);
      return null;
    }
  }

  async function syncLedgerFromServer(force) {
    if (isGuestMode()) return getEffectiveLedger();
    const now = Date.now();
    if (!force && now - lastLedgerSyncAt < 8000 && Array.isArray(serverLedger)) return serverLedger;
    const ext = window.HanExt;
    const uid = currentUserId();
    if (!ext || !uid || typeof ext.restTable !== 'function') return getEffectiveLedger();
    lastLedgerSyncAt = now;
    try {
      const rows = await ext.restTable(
        'ledger',
        '?user_id=eq.' + encodeURIComponent(uid) + '&order=created_at.desc&limit=45'
      );
      if (Array.isArray(rows)) {
        serverLedger = rows.map((r) => ({
          id: r.id || ('srv_' + Math.random().toString(36).slice(2, 7)),
          amount: Math.trunc(+(r.amount != null ? r.amount : r.delta) || 0),
          reason: String(r.reason || r.note || r.description || 'Giao dịch Xu'),
          building_id: String(r.building_id || 'city'),
          created_at: r.created_at || null
        }));
        refreshOpenEconModal();
      }
    } catch (e) {
      console.info('[HAN_ECON] Đọc bảng ledger fallback local:', e.message);
    }
    return getEffectiveLedger();
  }

  async function syncStateBudget(force) {
    if (isGuestMode()) return st.stateBudget;
    const now = Date.now();
    if (!force && now - lastBudgetSyncAt < 12000 && st.budgetSynced) return st.stateBudget;
    const ext = window.HanExt;
    if (!ext || typeof ext.restTable !== 'function') return st.stateBudget;
    lastBudgetSyncAt = now;
    try {
      const rows = await ext.restTable('state_budget', '?limit=1');
      if (Array.isArray(rows) && rows[0]) {
        const r = rows[0];
        const v = r.balance != null ? r.balance : (r.amount != null ? r.amount : (r.budget != null ? r.budget : r.total_xu));
        if (v != null && Number.isFinite(+v)) {
          st.stateBudget = Math.max(0, Math.trunc(+v));
          st.budgetSynced = true;
          saveLocalEcon();
          refreshOpenEconModal();
          return st.stateBudget;
        }
      }
    } catch (_) {
      try {
        const cfg = await ext.restTable('economy_config', '?key=eq.state_budget&limit=1');
        if (Array.isArray(cfg) && cfg[0] && Number.isFinite(+cfg[0].value)) {
          st.stateBudget = Math.max(0, Math.trunc(+cfg[0].value));
          st.budgetSynced = true;
          saveLocalEcon();
          refreshOpenEconModal();
        }
      } catch (_2) {}
    }
    return st.stateBudget;
  }

  async function syncEmploymentFromServer() {
    if (isGuestMode()) return;
    const ext = window.HanExt;
    const uid = currentUserId();
    if (!ext || !uid || typeof ext.restTable !== 'function') return;
    try {
      const rows = await ext.restTable(
        'employments',
        '?user_id=eq.' + encodeURIComponent(uid) + '&order=created_at.desc&limit=1'
      );
      if (Array.isArray(rows) && rows[0]) {
        const r = rows[0];
        const jid = String(r.job_id || r.role || '');
        if (JOB_BY_ID[jid]) {
          st.jobId = jid;
          if (r.status === 'official' || r.status === 'active' || (+r.shifts_done >= 3)) st.status = 'official';
          else st.status = 'probation';
          if (Number.isFinite(+r.shifts_done)) st.jobShifts = Math.max(st.jobShifts, +r.shifts_done | 0);
          saveLocalEcon();
        }
      }
    } catch (_) {}
  }

  async function syncAllOnLogin() {
    if (syncInFlight || isGuestMode()) return;
    syncInFlight = true;
    try {
      await flushTxQueue();
      await Promise.all([
        syncWalletFromRpc(false),
        syncLedgerFromServer(true),
        syncStateBudget(true),
        syncEmploymentFromServer()
      ]);
    } finally {
      syncInFlight = false;
    }
  }

  if (window.HAN_WALLET && typeof window.HAN_WALLET.onTx === 'function') {
    window.HAN_WALLET.onTx(recordAndEnqueueTx);
  }

  if (window.HanExt && typeof window.HanExt.on === 'function') {
    window.HanExt.on('cloudReady', () => { syncAllOnLogin(); });
    window.HanExt.on('user', () => {
      if (!isGuestMode() && window.HanExt.isCloudReady && window.HanExt.isCloudReady()) {
        syncAllOnLogin();
      }
    });
  }

  /* --- 6. ÂM THANH CHẤM CÔNG WEB AUDIO API (0₫, KHÔNG CẦN FILE NGOÀI) --- */
  let _audioCtx = null;
  function getAc() {
    if (typeof ITM !== 'undefined' && ITM.ac) return ITM.ac;
    if (_audioCtx) return _audioCtx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    _audioCtx = new AC();
    if (typeof ITM !== 'undefined' && !ITM.ac) ITM.ac = _audioCtx;
    return _audioCtx;
  }

  function playPunchSound(mode) {
    try {
      const ac = getAc();
      if (!ac) return;
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const t0 = ac.currentTime;
      const notes = mode === 'in'
        ? [[660, 0, 0.08, 'square', 0.06], [880, 0.09, 0.11, 'triangle', 0.07]]
        : [[587.33, 0, 0.09, 'triangle', 0.07], [783.99, 0.09, 0.10, 'triangle', 0.08], [1046.5, 0.19, 0.16, 'sine', 0.09]];
      notes.forEach(([freq, off, dur, type, vol]) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0 + off);
        gain.gain.setValueAtTime(0.001, t0 + off);
        gain.gain.linearRampToValueAtTime(vol, t0 + off + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + off + dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t0 + off);
        osc.stop(t0 + off + dur + 0.02);
      });
    } catch (_) {}
  }

  /* --- 7. GIAO DIỆN GỌN GÀNG CHO MODAL NGÂN HÀNG · NGÂN SÁCH · HÂN CORP --- */
  const css = document.createElement('style');
  css.id = 'hanEconStyles';
  css.textContent = `
    #civic .ec-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:8px}
    #civic .ec-kpi{background:rgba(24,20,38,.78);border:1px solid rgba(217,169,58,.38);border-radius:5px;padding:7px 9px;line-height:1.35}
    #civic .ec-kpi small{display:block;font-size:11px;color:#cbd5e1;opacity:.9}
    #civic .ec-kpi b{display:block;font-size:13.5px;color:#f5d86a;margin-top:2px;font-variant-numeric:tabular-nums}
    #civic .ec-kpi.st{border-color:rgba(56,189,248,.48)}
    #civic .ec-kpi.st b{color:#7dd3fc}
    #civic .ec-kpi.tx{border-color:rgba(134,239,172,.42)}
    #civic .ec-budget{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:linear-gradient(90deg,rgba(15,38,62,.86),rgba(34,27,52,.86));border:1px solid rgba(125,211,252,.48);border-radius:5px;padding:7px 10px;margin-bottom:8px}
    #civic .ec-budget b{color:#7dd3fc}
    #civic .ec-pill{display:inline-flex;align-items:center;gap:3px;padding:1.5px 7px;border-radius:999px;font-size:11px;font-weight:700}
    #civic .ec-pill.state{background:rgba(14,165,233,.22);border:1px solid #38bdf8;color:#bae6fd}
    #civic .ec-pill.priv{background:rgba(245,158,11,.2);border:1px solid #fbbf24;color:#fef08a}
    #civic .ec-pill.prob{background:rgba(234,179,8,.22);border:1px solid #facc15;color:#fef08a}
    #civic .ec-pill.off{background:rgba(34,197,94,.24);border:1px solid #4ade80;color:#dcfce7}
    #civic .ec-pill.warn{background:rgba(239,68,68,.24);border:1px solid #f87171;color:#fecaca}
    #civic .ec-ledger{max-height:176px;overflow-y:auto;border:1px solid rgba(217,169,58,.25);border-radius:4px;background:rgba(17,14,28,.65)}
    #civic .ec-lrow{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 8px;border-bottom:1px solid rgba(255,255,255,.06);font-size:11.5px}
    #civic .ec-lrow:last-child{border-bottom:none}
    #civic .ec-lmeta{min-width:0;flex:1}
    #civic .ec-lmeta span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff4de}
    #civic .ec-lmeta small{color:#94a3b8;font-size:10.5px}
    #civic .ec-amt{font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
    #civic .ec-amt.pos{color:#86efac}
    #civic .ec-amt.neg{color:#fca5a5}
    #civic .ec-jobs{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:6px}
    #civic .ec-jcard{display:flex;flex-direction:column;justify-content:space-between;gap:6px;background:rgba(44,35,58,.82);border:1px solid rgba(217,169,58,.35);border-radius:5px;padding:8px 9px}
    #civic .ec-jcard.cur{border-color:#4ade80;background:rgba(24,52,46,.72)}
    #civic .ec-jtop{display:flex;justify-content:space-between;align-items:flex-start;gap:6px}
    #civic .ec-jfoot{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:2px}
    #civic .ec-prog{height:11px;background:#161224;border:1px solid #7dd3fc;border-radius:999px;overflow:hidden;margin:6px 0}
    #civic .ec-prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#38bdf8,#34d399,#fde047);transition:width .12s linear}
    #civic .ec-qbox{background:rgba(22,18,35,.88);border:1px solid rgba(245,216,106,.45);border-radius:5px;padding:8px 10px;margin-bottom:7px}
    #civic .ec-opt{display:block;width:100%;text-align:left;margin-top:5px;padding:6px 9px;background:#2b233d;border:1px solid rgba(217,169,58,.35);border-radius:4px;color:#fff4de}
    #civic .ec-opt.sel{background:#1e3a5f;border-color:#7dd3fc;color:#e0f2fe}
    #mn.ec-cafe{width:min(560px,94vw)}
    #mn.ec-cafe .g{grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px}
    #mn .g button .ec-pr{margin-left:auto;padding:1px 5px;border-radius:3px;background:rgba(217,169,58,.24);border:1px solid rgba(245,216,106,.5);color:#fef08a;font-weight:700;font-size:11px;white-space:nowrap}
  `;
  document.head.appendChild(css);

  function renderBudgetCard(where) {
    const modeTag = (!isGuestMode() && st.budgetSynced) ? 'Đồng bộ Supabase' : 'Quỹ dự phòng Thành phố';
    const sub = where === 'admin'
      ? 'Thu từ thuế, lệ phí, phạt CSGT · Chi lương công chức khối Nhà nước & thưởng nhiệm vụ'
      : 'Nguồn chi lương khối Nhà nước & tiếp nhận thuế, phí hành chính';
    return (
      '<div class="ec-budget">' +
        '<div><b>🏛️ QUỸ NGÂN SÁCH NHÀ NƯỚC: ' + esc(fmtXu(st.stateBudget)) + '</b><br>' +
        '<small style="color:#cbd5e1">' + esc(sub) + '</small></div>' +
        '<span class="ec-pill state">' + esc(modeTag) + '</span>' +
      '</div>'
    );
  }

  function fmtTimeShort(iso) {
    if (!iso) return 'Vừa xong';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return 'Hôm nay';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') +
      ' ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  }

  /* --- 8. MODAL NGÂN HÀNG TRUNG TÂM (SỔ CÁI THẬT + THUẾ TNCN TUẦN + NGÂN SÁCH NHÀ NƯỚC) --- */
  function renderBankModal(box, civic) {
    // Tải ngầm dữ liệu mới nhất khi mở Ngân hàng (có throttle chống gọi lặp)
    if (!isGuestMode()) {
      syncLedgerFromServer(false);
      syncStateBudget(false);
      if (st.walletSyncedFor !== currentUserId()) syncWalletFromRpc(true);
    }

    const W = window.HAN_WALLET;
    const xu = W ? W.get() : 0;
    const savings = W && W.getSavings ? W.getSavings() : 0;
    const interest = savings > 0 ? Math.max(10, Math.round(savings * 0.05)) : 0;
    const wkIncome = computeWeeklyIncome();
    const taxInfo = calcPersonalIncomeTax(wkIncome);
    const ledgerRows = getEffectiveLedger().slice(0, 30);
    const syncMode = isGuestMode()
      ? 'Chế độ Khách (LocalStorage)'
      : (txQueue.length ? ('Đang đồng bộ ' + txQueue.length + ' GD...') : 'Supabase RPC');

    const convSt = W ? W.status('bank_conv', 120, 2) : '';
    const intSt = W ? W.status('bank_int', 180, 3) : '';

    let h = '<h3><span>🏦 NGÂN HÀNG TRUNG TÂM · VÍ XU & SỔ CÁI</span><button id="cvX">✕ Đóng</button></h3>';
    h += renderBudgetCard('bank');
    h += '<div class="ec-kpis">' +
           '<div class="ec-kpi"><small>🪙 Số dư Ví Xu (' + esc(syncMode) + ')</small><b>' + esc(fmtXu(xu)) + '</b></div>' +
           '<div class="ec-kpi"><small>🔐 Két Tiết kiệm (+5%)</small><b>' + esc(fmtXu(savings)) + '</b></div>' +
           '<div class="ec-kpi tx"><small>📈 Thu nhập Tuần #' + getGameWeek() + '</small><b style="color:#86efac">' + esc(fmtXu(wkIncome)) + '</b></div>' +
           '<div class="ec-kpi st"><small>🧾 Thuế TNCN dự kiến (' + taxInfo.rate + '%)</small><b>' + esc(fmtXu(taxInfo.tax)) + '</b></div>' +
         '</div>';

    h += '<div class="card" style="padding:7px 10px">' +
           '<b>📊 Bậc thuế TNCN hiện tại:</b> <span class="ec-pill ' + (taxInfo.rate === 0 ? 'off' : 'priv') + '">' + esc(taxInfo.bracketLabel) + '</span> ' +
           '<small style="color:#cbd5e1">· Miễn thuế 700 Xu đầu/tuần (0% ≤700 · 5% ≤1.400 · 10% ≤2.800 · 15% &gt;2.800)</small>' +
         '</div>';

    h += '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
           '<div><b>🔐 Giao dịch Nhanh & Tiết kiệm</b><br><small>' + esc([convSt, intSt].filter(Boolean).join(' · ') || 'Gửi tiết kiệm sinh lãi +5% định kỳ') + '</small></div>' +
           '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
             '<button id="bkConv" class="on">📚 Đổi điểm (+150)</button>' +
             '<button id="bkDep">📥 Gửi 200</button>' +
             '<button id="bkWdr">📤 Rút hết</button>' +
             '<button id="bkInt" class="' + (savings > 0 ? 'on' : '') + '" ' + (savings > 0 ? '' : 'disabled') + '>💰 Nhận lãi (+' + interest + ')</button>' +
           '</div>' +
         '</div>';

    h += '<div class="card" style="margin-bottom:2px">' +
           '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">' +
             '<b>📒 SỔ CÁI THU CHI (' + (Array.isArray(serverLedger) && !isGuestMode() ? 'Bảng ledger Supabase' : 'Nhật ký Ví') + ')</b>' +
             (!isGuestMode() ? '<button id="bkSync" style="padding:2px 7px">🔄 Đồng bộ</button>' : '<small style="color:#94a3b8">' + ledgerRows.length + ' dòng gần nhất</small>') +
           '</div>' +
           '<div class="ec-ledger">';

    if (!ledgerRows.length) {
      h += '<div class="ec-lrow"><span style="color:#94a3b8">Chưa có phát sinh giao dịch nào.</span></div>';
    } else {
      ledgerRows.forEach((r) => {
        const amt = Math.trunc(+r.amount || 0);
        const sign = amt >= 0 ? '+' : '';
        const bLbl = BLD_LABELS[r.building_id] || ('📍 ' + (r.building_id || 'Thành phố'));
        h += '<div class="ec-lrow">' +
               '<div class="ec-lmeta">' +
                 '<span>' + esc(r.reason) + '</span>' +
                 '<small>' + esc(bLbl) + ' · ' + esc(fmtTimeShort(r.created_at)) + '</small>' +
               '</div>' +
               '<span class="ec-amt ' + (amt >= 0 ? 'pos' : 'neg') + '">' + sign + amt + ' Xu</span>' +
             '</div>';
      });
    }
    h += '</div></div>';

    box.innerHTML = h;
    const q = (sel) => box.querySelector(sel);
    if (q('#cvX')) q('#cvX').onclick = () => civic.close();
    if (q('#bkSync')) q('#bkSync').onclick = async () => {
      UI.toast('🔄 Đang đồng bộ Ví Xu & Sổ cái từ máy chủ...');
      await Promise.all([syncWalletFromRpc(true), syncLedgerFromServer(true), syncStateBudget(true)]);
      if (civic.open && civic.kind === 'bank') renderBankModal(box, civic);
    };
    if (q('#bkConv')) q('#bkConv').onclick = () => {
      if (!W || !W.useQuota('bank_conv', 120, 2, 'Quy đổi Xu Ngân hàng')) return;
      W.add(150, 'Quy đổi điểm Học tập & Gương mẫu', { buildingId: 'bank' });
      ITM.snd(780, 0.12, 'triangle', 0.08);
      UI.toast('🪙 Đã quy đổi +150 Xu Học Viện!');
      renderBankModal(box, civic);
    };
    if (q('#bkDep')) q('#bkDep').onclick = () => {
      if (!W || !W.spend(200, 'Gửi tiết kiệm Ngân hàng', { buildingId: 'bank' })) return;
      W.setSavings(savings + 200, true);
      renderBankModal(box, civic);
    };
    if (q('#bkWdr')) q('#bkWdr').onclick = () => {
      if (savings <= 0) return UI.toast('Chưa có Xu trong két tiết kiệm!');
      W.setSavings(0, true);
      W.add(savings, 'Rút tiết kiệm Ngân hàng', { buildingId: 'bank', taxable: false });
      renderBankModal(box, civic);
    };
    if (q('#bkInt')) q('#bkInt').onclick = () => {
      if (savings <= 0 || !W) return;
      if (!W.useQuota('bank_int', 180, 3, 'Nhận lãi tiết kiệm')) return;
      W.setSavings(savings, true);
      W.add(interest, 'Lãi suất tiết kiệm định kỳ', { buildingId: 'bank' });
      ITM.burst(8, '★', '#f5d86a');
      UI.toast('💰 Đã nhận +' + interest + ' Xu lãi tiết kiệm!');
      renderBankModal(box, civic);
    };
  }

  /* --- 9. HỆ THỐNG VIỆC LÀM HÂN CORP (PHỎNG VẤN 2 CÂU · THỬ VIỆC x0.7 -> CHÍNH THỨC x1.0 · LÀM CA 8-12S) --- */
  let hrFilter = 'all';         // 'all' | 'state' | 'private'
  let interviewState = null;    // { jobId, picks: [null, null], err: '' }
  let activeShift = null;       // { jobId, startMs, durMs, halfBeep, timer }

  function getDocs() {
    if (window.HAN_CIVIC && typeof window.HAN_CIVIC.getDocs === 'function') {
      return window.HAN_CIVIC.getDocs();
    }
    return { citizenId: false, licA2: false, licB2: false };
  }

  function calcShiftPreview(job, statusOverride) {
    const rankStatus = statusOverride || st.status;
    const rankMul = rankStatus === 'official' ? 1.0 : 0.7;
    const shiftsToday = getShiftsToday();
    const overLimit = shiftsToday >= 3;
    const dayMul = overLimit ? 0.5 : 1.0;
    const wage = Math.round(job.baseWage * rankMul * dayMul);
    return { wage, rankMul, dayMul, overLimit, shiftsToday };
  }

  function cancelActiveShift(toastMsg) {
    if (!activeShift) return;
    clearInterval(activeShift.timer);
    activeShift = null;
    if (toastMsg && typeof UI !== 'undefined') UI.toast(toastMsg);
  }

  async function applyForJobConfirmed(job) {
    const uid = currentUserId();
    if (!isGuestMode() && window.HanExt && typeof window.HanExt.rpc === 'function' && uid) {
      try {
        await window.HanExt.rpc('rpc_apply_job', [
          { p_user_id: uid, p_job_id: job.id },
          { p_user_id: uid, p_job_id: job.id, p_role: job.title, p_building_id: job.buildingId },
          { user_id: uid, job_id: job.id }
        ]);
      } catch (e) {
        if (!e || e.status !== 404) console.warn('[HAN_ECON] rpc_apply_job fallback local:', e && e.message);
      }
    }
    st.jobId = job.id;
    st.status = 'probation';
    st.jobShifts = 0;
    interviewState = null;
    saveLocalEcon();
    playPunchSound('in');
    if (typeof ITM !== 'undefined') ITM.burst(8, '🎉', '#4ade80');
    UI.toast('🎉 Trúng tuyển Thử việc ' + job.title + ' (lương ×0.7)! Làm đủ 3 ca sẽ tự lên Chính thức (×1.0).');
    renderHrModal();
  }

  function startWorkShift() {
    if (activeShift) return;
    const job = JOB_BY_ID[st.jobId];
    if (!job) return UI.toast('Hãy chọn nghề và phỏng vấn nhận việc trước khi làm ca!');

    const docs = getDocs();
    if (!docs.citizenId) {
      return UI.toast('🪪 Cần có Thẻ Công dân (cấp miễn phí tại Hành chính) trước khi làm ca!');
    }
    if (job.reqLicense && !docs.licA2 && !docs.licB2) {
      return UI.toast('🚔 Nghề này yêu cầu có Bằng lái A2 hoặc B2 còn hiệu lực!');
    }

    if (window.HAN_VITAL && typeof window.HAN_VITAL.canWork === 'function') {
      const chk = window.HAN_VITAL.canWork();
      if (!chk.ok) {
        if (typeof ITM !== 'undefined') ITM.snd(210, 0.14, 'sawtooth', 0.06);
        UI.toast('⚠️ ' + chk.reason);
        renderHrModal(chk.reason);
        return;
      }
    }

    const prev = calcShiftPreview(job);
    if (prev.overLimit) {
      UI.toast('⚠️ Ca thứ ' + (prev.shiftsToday + 1) + ' trong Ngày game #' + getGameDay() + ': lương chỉ còn 50% (' + prev.wage + ' Xu)!');
    }

    playPunchSound('in');
    const durMs = job.shiftSec * 1000;
    activeShift = {
      jobId: job.id,
      startMs: performance.now(),
      durMs,
      halfBeep: false,
      timer: 0
    };

    activeShift.timer = setInterval(() => {
      if (!activeShift) return;
      if (!window.HAN_CIVIC || !window.HAN_CIVIC.open || window.HAN_CIVIC.kind !== 'hr') {
        cancelActiveShift('⏹️ Đã hủy ca làm vì rời quầy chấm công trước khi hoàn tất.');
        return;
      }
      const elapsed = performance.now() - activeShift.startMs;
      const pct = Math.min(100, Math.round((elapsed / activeShift.durMs) * 100));
      if (!activeShift.halfBeep && pct >= 50) {
        activeShift.halfBeep = true;
        if (typeof ITM !== 'undefined') ITM.snd(740, 0.05, 'sine', 0.04);
      }
      const bar = document.getElementById('ecShiftBar');
      const lbl = document.getElementById('ecShiftPct');
      if (bar) bar.style.width = pct + '%';
      if (lbl) {
        const remS = Math.max(0, Math.ceil((activeShift.durMs - elapsed) / 1000));
        lbl.textContent = pct + '% · còn ' + remS + 's';
      }
      if (elapsed >= activeShift.durMs) {
        finishWorkShift(job);
      }
    }, 100);

    renderHrModal();
  }

  async function finishWorkShift(job) {
    if (!activeShift) return;
    clearInterval(activeShift.timer);
    activeShift = null;

    // 1. Trừ Thể lực, Độ no & Tỉnh táo theo độ nặng nghề qua HAN_VITAL
    if (window.HAN_VITAL && typeof window.HAN_VITAL.useWorkEffort === 'function') {
      window.HAN_VITAL.useWorkEffort(job.effort);
    }

    const gDay = getGameDay();
    const prev = calcShiftPreview(job);
    let paidWage = prev.wage;
    let paidByServerRpc = false;

    // 2. Gọi rpc_complete_shift(userId, gameDay) trên Supabase (hoặc fallback local nếu Khách / chưa tạo RPC)
    const uid = currentUserId();
    if (!isGuestMode() && window.HanExt && typeof window.HanExt.rpc === 'function' && uid) {
      try {
        const res = await window.HanExt.rpc('rpc_complete_shift', [
          { p_user_id: uid, p_game_day: gDay },
          { user_id: uid, game_day: gDay },
          { userId: uid, gameDay: gDay }
        ]);
        const obj = unwrapRpcObj(res);
        paidByServerRpc = true;
        if (typeof obj === 'number' && Number.isFinite(obj) && obj > 0) {
          paidWage = Math.trunc(obj);
        } else if (obj && typeof obj === 'object') {
          if (Number.isFinite(+obj.wage)) paidWage = Math.trunc(+obj.wage);
          else if (Number.isFinite(+obj.payout)) paidWage = Math.trunc(+obj.payout);
          else if (Number.isFinite(+obj.amount)) paidWage = Math.trunc(+obj.amount);
        }
        const srvBal = extractBalance(res);
        const rankNote = (st.status === 'official' ? 'Chính thức' : 'Thử việc') + (prev.overLimit ? ' · Ca >3 (50%)' : '');
        const note = 'Lương ca ' + job.title + ' (' + rankNote + ')';
        if (srvBal != null && window.HAN_WALLET) {
          window.HAN_WALLET.setBalanceFromServer(srvBal + pendingQueueDelta(uid));
        } else if (window.HAN_WALLET) {
          window.HAN_WALLET.add(paidWage, note, { buildingId: job.buildingId, sector: job.sector, skipRpc: true });
        }
        const shRow = {
          id: 'sh_' + Date.now().toString(36),
          amount: paidWage,
          reason: note,
          building_id: job.buildingId,
          created_at: new Date().toISOString(),
          game_day: gDay,
          week_idx: getGameWeek(),
          taxable: true
        };
        st.ledger.unshift(shRow);
        if (Array.isArray(serverLedger)) serverLedger.unshift(shRow);
        syncLedgerFromServer(true);
        if (job.sector === 'state') syncStateBudget(true);
      } catch (e) {
        if (!e || e.status !== 404) console.warn('[HAN_ECON] rpc_complete_shift fallback local:', e && e.message);
      }
    }

    if (!paidByServerRpc && window.HAN_WALLET) {
      const rankNote = (st.status === 'official' ? 'Chính thức ×1.0' : 'Thử việc ×0.7') + (prev.overLimit ? ' · Giảm 50% ca thứ ' + (prev.shiftsToday + 1) : '');
      window.HAN_WALLET.add(paidWage, 'Lương ca ' + job.title + ' (' + rankNote + ')', {
        buildingId: job.buildingId,
        sector: job.sector
      });
    }

    // 3. Cập nhật số ca trong ngày game & xét thăng bậc Thử việc (3 ca) -> Chính thức
    const newToday = (st.shiftsByDay[gDay] | 0) + 1;
    st.shiftsByDay[gDay] = newToday;
    st.jobShifts = (st.jobShifts | 0) + 1;
    st.totalShifts = (st.totalShifts | 0) + 1;

    let promoted = false;
    if (st.status === 'probation' && st.jobShifts >= 3) {
      st.status = 'official';
      promoted = true;
    }
    saveLocalEcon();

    playPunchSound('out');
    if (typeof ITM !== 'undefined') ITM.burst(promoted ? 14 : 9, promoted ? '🏅' : '🪙', '#f5d86a');

    if (promoted) {
      UI.toast('🏅 Chúc mừng! Hoàn thành đủ 3 ca Thử việc (+' + paidWage + ' Xu) — Bạn đã lên Nhân viên CHÍNH THỨC (100% lương)!');
    } else if (prev.overLimit) {
      UI.toast('💼 Hoàn thành ca thứ ' + newToday + ' trong ngày (+' + paidWage + ' Xu · áp mức 50% do quá 3 ca/ngày game).');
    } else if (newToday === 3) {
      UI.toast('💼 Hoàn thành ca 3/3 trong Ngày game #' + gDay + ' (+' + paidWage + ' Xu)! Lưu ý: ca thứ 4 trở đi chỉ còn 50% lương.');
    } else {
      UI.toast('💼 Chấm công hoàn tất! Nhận +' + paidWage + ' Xu (' + job.title + ' · Ca ' + newToday + '/3 trong ngày).');
    }

    if (window.HAN_CIVIC && window.HAN_CIVIC.open && window.HAN_CIVIC.kind === 'hr') {
      renderHrModal();
    }
  }

  function renderHrModal(warnBanner) {
    const box = document.getElementById('civic');
    if (!box || !window.HAN_CIVIC) return;
    window.HAN_CIVIC.open = 1;
    window.HAN_CIVIC.kind = 'hr';
    if (typeof ENGINE !== 'undefined') ENGINE.keys = {};

    const xu = window.HAN_WALLET ? window.HAN_WALLET.get() : 0;
    const docs = getDocs();
    const gDay = getGameDay();
    const shiftsToday = getShiftsToday();
    const curJob = JOB_BY_ID[st.jobId] || null;
    const vit = (window.HAN_VITAL && typeof window.HAN_VITAL.get === 'function')
      ? window.HAN_VITAL.get()
      : { hunger: 90, stamina: 100, sleep: 95 };

    let h = '<h3><span>🏢 HÂN CORP · TUYỂN DỤNG & CHẤM CÔNG CA LÀM</span><button id="cvX">✕ Đóng</button></h3>';

    // Thanh trạng thái công dân & sinh lý gọn gàng
    h += '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px">' +
           '<div>' +
             '<span class="badge ' + (docs.citizenId ? 'ok' : 'no') + '">' + (docs.citizenId ? '🪪 Thẻ Công dân' : '🪪 Chưa có Thẻ CD') + '</span>' +
             '<span class="badge ' + ((docs.licA2 || docs.licB2) ? 'ok' : 'no') + '">' +
               '🏍️ Bằng lái: ' + ([docs.licA2 ? 'A2' : '', docs.licB2 ? 'B2' : ''].filter(Boolean).join('/') || 'Chưa có') +
             '</span>' +
             '<span class="ec-pill state">Ngày game #' + gDay + ' · Đã làm ' + shiftsToday + '/3 ca đủ lương</span>' +
           '</div>' +
           '<div style="font-size:11.5px">🪙 <b>' + xu + ' Xu</b> · 🍖 ' + Math.round(vit.hunger) + '% · ⚡ ' + Math.round(vit.stamina) + '% · 😴 ' + Math.round(vit.sleep) + '%</div>' +
         '</div>';

    if (!docs.citizenId) {
      h += '<div class="card" style="border-color:#f87171;background:rgba(95,28,36,.58);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
             '<div><b>🪪 Chưa có Thẻ Công dân!</b><br>Theo Mục 6.1 & 10.3, hãy ghé <b>Trung tâm Hành chính</b> cấp Thẻ Công dân lần đầu <b>miễn phí (0 Xu)</b> trước khi ứng tuyển.</div>' +
             '<button id="ecGoAdmin" class="on">🏛️ Tới Hành chính</button>' +
           '</div>';
    }

    if (shiftsToday >= 3) {
      h += '<div class="card" style="border-color:#fbbf24;background:rgba(92,58,16,.58);padding:6px 10px">' +
             '⚠️ <b>Chống cày quá mức (Mục 10.1):</b> Bạn đã làm <b>' + shiftsToday + ' ca</b> trong Ngày game #' + gDay + '. Từ ca thứ 4 trở đi chỉ nhận <b>50% mức lương</b> (qua ngày game mới sẽ hồi lại 3 ca 100%).' +
           '</div>';
    }

    if (warnBanner) {
      h += '<div class="card" style="border-color:#f87171;background:rgba(110,26,35,.65);padding:6px 10px">⚠️ <b>Không đủ thể trạng vào ca:</b> ' + esc(warnBanner) + '</div>';
    }

    /* --- MÀN HÌNH PHỎNG VẤN NHANH 2 CÂU TÌNH HUỐNG / CHUYÊN MÔN --- */
    if (interviewState && JOB_BY_ID[interviewState.jobId]) {
      const ij = JOB_BY_ID[interviewState.jobId];
      const probPay = Math.round(ij.baseWage * 0.7);
      h += '<div class="card" style="border-color:#7dd3fc">' +
             '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">' +
               '<b>🎤 PHỎNG VẤN NHẬN VIỆC: ' + ij.ico + ' ' + esc(ij.title.toUpperCase()) + '</b>' +
               '<span class="ec-pill ' + (ij.sector === 'state' ? 'state' : 'priv') + '">' + (ij.sector === 'state' ? '🏛️ Khối Nhà nước' : '🏢 Khối Doanh nghiệp') + '</span>' +
             '</div>' +
             '<small style="color:#cbd5e1">Đơn vị: <b>' + esc(ij.buildingName) + '</b> · Lương thử việc (3 ca đầu ×0.7): <b>' + probPay + ' Xu/ca</b> → Chính thức: <b>' + ij.baseWage + ' Xu/ca</b></small>' +
           '</div>';

      ij.questions.forEach((qo, qi) => {
        h += '<div class="ec-qbox">' +
               '<b>Câu ' + (qi + 1) + '/2: ' + esc(qo.q) + '</b>';
        qo.opts.forEach((optTxt, oi) => {
          const sel = interviewState.picks[qi] === oi;
          h += '<button type="button" class="ec-opt' + (sel ? ' sel' : '') + '" data-qi="' + qi + '" data-oi="' + oi + '">' +
                 '<b>' + String.fromCharCode(65 + oi) + '.</b> ' + esc(optTxt) +
               '</button>';
        });
        h += '</div>';
      });

      if (interviewState.err) {
        h += '<div class="card" style="border-color:#f87171;background:rgba(110,26,35,.65);padding:6px 10px">❌ ' + esc(interviewState.err) + '</div>';
      }

      h += '<div style="display:flex;gap:8px;justify-content:flex-end">' +
             '<button type="button" id="ecIvBack">← Chọn nghề khác</button>' +
             '<button type="button" id="ecIvSubmit" class="on">✅ Nộp bài & Nhận việc Thử việc</button>' +
           '</div>';

      box.innerHTML = h;
      box.style.display = 'block';
      box.querySelector('#cvX').onclick = () => { interviewState = null; window.HAN_CIVIC.close(); };
      box.querySelector('#ecIvBack').onclick = () => { interviewState = null; renderHrModal(); };
      box.querySelectorAll('.ec-opt').forEach((btn) => {
        btn.onclick = () => {
          const qi = +btn.dataset.qi;
          const oi = +btn.dataset.oi;
          interviewState.picks[qi] = oi;
          interviewState.err = '';
          renderHrModal();
        };
      });
      box.querySelector('#ecIvSubmit').onclick = () => {
        const p0 = interviewState.picks[0];
        const p1 = interviewState.picks[1];
        if (p0 == null || p1 == null) {
          interviewState.err = 'Vui lòng chọn đủ đáp án cho cả 2 câu phỏng vấn tình huống!';
          if (typeof ITM !== 'undefined') ITM.snd(220, 0.1, 'sawtooth', 0.05);
          renderHrModal();
          return;
        }
        const ok0 = p0 === ij.questions[0].ans;
        const ok1 = p1 === ij.questions[1].ans;
        if (!ok0 || !ok1) {
          const wrong = [!ok0 ? 'Câu 1' : '', !ok1 ? 'Câu 2' : ''].filter(Boolean).join(' & ');
          interviewState.err = 'Chưa chính xác ở ' + wrong + ' — hãy xem kỹ tình huống và chọn lại nhé!';
          if (typeof ITM !== 'undefined') ITM.snd(210, 0.12, 'sawtooth', 0.06);
          renderHrModal();
          return;
        }
        applyForJobConfirmed(ij);
      };
      return;
    }

    /* --- KHU CHẤM CÔNG & LÀM CA CHO NGHỀ HIỆN TẠI --- */
    if (curJob) {
      const prev = calcShiftPreview(curJob);
      const isOff = st.status === 'official';
      const progText = isOff
        ? 'Nhân viên Chính thức (×1.0) · Tổng ' + st.jobShifts + ' ca'
        : 'Thử việc (×0.7) · Tiến độ lên Chính thức: ' + Math.min(3, st.jobShifts) + '/3 ca';

      h += '<div class="card" style="border-color:' + (isOff ? '#4ade80' : '#facc15') + '">' +
             '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
               '<div>' +
                 '<b>' + curJob.ico + ' ĐANG LÀM: ' + esc(curJob.title.toUpperCase()) + '</b> · <small>' + esc(curJob.buildingName) + '</small><br>' +
                 '<span class="ec-pill ' + (isOff ? 'off' : 'prob') + '">' + esc(progText) + '</span> ' +
                 '<span class="ec-pill ' + (curJob.sector === 'state' ? 'state' : 'priv') + '">' + (curJob.sector === 'state' ? '🏛️ Lương Ngân sách' : '🏢 Lương Doanh nghiệp') + '</span> ' +
                 '<small style="color:#cbd5e1">· Hao lực: -' + curJob.effort.stamina + '⚡ -' + curJob.effort.hunger + '🍖 (' + curJob.shiftSec + 's)</small>' +
               '</div>';

      if (!activeShift) {
        h += '<button type="button" id="ecStartShift" class="on" style="font-weight:700;padding:7px 12px">' +
               '⏱️ Làm ca (+' + prev.wage + ' Xu' + (prev.overLimit ? ' · 50%' : '') + ')' +
             '</button>';
      } else {
        h += '<button type="button" id="ecCancelShift" style="background:#7a312c;border-color:#fca5a5">⏹️ Hủy ca</button>';
      }
      h += '</div>';

      if (activeShift) {
        const elapsed = performance.now() - activeShift.startMs;
        const pct = Math.min(100, Math.round((elapsed / activeShift.durMs) * 100));
        const remS = Math.max(0, Math.ceil((activeShift.durMs - elapsed) / 1000));
        h += '<div style="margin-top:7px">' +
               '<div style="display:flex;justify-content:space-between;font-size:11.5px;color:#bae6fd">' +
                 '<span>🔊 ' + esc(curJob.workDesc) + '</span>' +
                 '<b id="ecShiftPct">' + pct + '% · còn ' + remS + 's</b>' +
               '</div>' +
               '<div class="ec-prog"><i id="ecShiftBar" style="width:' + pct + '%"></i></div>' +
             '</div>';
      }
      h += '</div>';
    }

    /* --- BỘ LỌC & DANH SÁCH 11 NGHỀ MỤC 10.2 --- */
    h += '<div class="tabs" style="margin-bottom:8px">' +
           '<button type="button" data-hf="all" class="' + (hrFilter === 'all' ? 'on' : '') + '">📋 Tất cả (' + JOBS.length + ')</button>' +
           '<button type="button" data-hf="private" class="' + (hrFilter === 'private' ? 'on' : '') + '">🏢 Doanh nghiệp (' + JOBS.filter((j) => j.sector === 'private').length + ')</button>' +
           '<button type="button" data-hf="state" class="' + (hrFilter === 'state' ? 'on' : '') + '">🏛️ Nhà nước (' + JOBS.filter((j) => j.sector === 'state').length + ')</button>' +
         '</div>';

    const shown = JOBS.filter((j) => hrFilter === 'all' || j.sector === hrFilter);
    h += '<div class="ec-jobs">';
    shown.forEach((j) => {
      const isCur = st.jobId === j.id;
      const probWage = Math.round(j.baseWage * 0.7);
      const hasLic = !j.reqLicense || docs.licA2 || docs.licB2;
      const eligible = docs.citizenId && hasLic;
      h += '<div class="ec-jcard' + (isCur ? ' cur' : '') + '">' +
             '<div>' +
               '<div class="ec-jtop">' +
                 '<b>' + j.ico + ' ' + esc(j.title) + '</b>' +
                 '<span class="ec-pill ' + (j.sector === 'state' ? 'state' : 'priv') + '">' + (j.sector === 'state' ? 'Nhà nước' : 'Tư nhân') + '</span>' +
               '</div>' +
               '<small style="color:#cbd5e1;display:block;margin-top:2px">📍 ' + esc(j.buildingName) + ' · Độ nặng: ' + esc(j.weightLabel) + ' (' + j.shiftSec + 's)</small>' +
               '<small style="color:' + (eligible ? '#86efac' : '#fca5a5') + ';display:block">Yêu cầu: ' + esc(j.reqLabel) + '</small>' +
             '</div>' +
             '<div class="ec-jfoot">' +
               '<span><b>' + j.baseWage + ' Xu</b>/ca <small style="opacity:.8">(TV: ' + probWage + ')</small></span>' +
               '<button type="button" data-apply="' + j.id + '" class="' + (isCur ? '' : 'on') + '" ' + (activeShift ? 'disabled' : '') + '>' +
                 (isCur ? '✓ Đang nhận' : 'Phỏng vấn') +
               '</button>' +
             '</div>' +
           '</div>';
    });
    h += '</div>';

    box.innerHTML = h;
    box.style.display = 'block';

    box.querySelector('#cvX').onclick = () => {
      if (activeShift) cancelActiveShift('⏹️ Đã hủy ca làm đang dở.');
      window.HAN_CIVIC.close();
    };
    const goAdm = box.querySelector('#ecGoAdmin');
    if (goAdm) goAdm.onclick = () => {
      window.HAN_CIVIC.close();
      if (typeof ENGINE !== 'undefined' && typeof MAPS !== 'undefined' && MAPS.admin) {
        ENGINE.go('admin', 13.0, 8.5);
        UI.toast('🏛️ Đã tới Trung tâm Hành chính — lại quầy bấm [E] để cấp Thẻ Công dân miễn phí!');
      }
    };
    const startBtn = box.querySelector('#ecStartShift');
    if (startBtn) startBtn.onclick = startWorkShift;
    const cancelBtn = box.querySelector('#ecCancelShift');
    if (cancelBtn) cancelBtn.onclick = () => {
      cancelActiveShift('⏹️ Đã hủy chấm công ca hiện tại.');
      renderHrModal();
    };
    box.querySelectorAll('[data-hf]').forEach((b) => {
      b.onclick = () => { hrFilter = b.dataset.hf; renderHrModal(); };
    });
    box.querySelectorAll('[data-apply]').forEach((b) => {
      b.onclick = () => {
        if (activeShift) return;
        const j = JOB_BY_ID[b.dataset.apply];
        if (!j) return;
        if (st.jobId === j.id) {
          UI.toast('💼 Bạn đang nhận vị trí ' + j.title + ' rồi — bấm "Làm ca" ở khung phía trên nhé!');
          return;
        }
        const curDocs = getDocs();
        if (!curDocs.citizenId) {
          if (typeof ITM !== 'undefined') ITM.snd(210, 0.12, 'sawtooth', 0.06);
          UI.toast('🪪 Chưa có Thẻ Công dân! Hãy làm miễn phí (0 Xu) tại Trung tâm Hành chính trước nhé.');
          return;
        }
        if (j.reqLicense && !curDocs.licA2 && !curDocs.licB2) {
          if (typeof ITM !== 'undefined') ITM.snd(210, 0.12, 'sawtooth', 0.06);
          UI.toast('🚔 Vị trí Cảnh sát / CSGT yêu cầu có Bằng lái A2 hoặc B2 (làm tại Trung tâm Hành chính)!');
          return;
        }
        interviewState = { jobId: j.id, picks: [null, null], err: '' };
        if (typeof ITM !== 'undefined') ITM.snd(620, 0.08, 'triangle', 0.07);
        renderHrModal();
      };
    });
  }

  function refreshOpenEconModal() {
    const box = document.getElementById('civic');
    if (!box || !window.HAN_CIVIC || !window.HAN_CIVIC.open) return;
    if (window.HAN_CIVIC.kind === 'bank') renderBankModal(box, window.HAN_CIVIC);
    else if (window.HAN_CIVIC.kind === 'admin') window.HAN_CIVIC.render();
  }

  if (window.HAN_CIVIC && typeof window.HAN_CIVIC.close === 'function') {
    const _origCivicClose = window.HAN_CIVIC.close.bind(window.HAN_CIVIC);
    window.HAN_CIVIC.close = function() {
      if (activeShift) cancelActiveShift('⏹️ Đã hủy ca làm đang dở.');
      interviewState = null;
      return _origCivicClose();
    };
  }

  /* --- 10. CHUẨN HÓA GIÁ QUÁN CAFÉ (10 XU / LY · MỤC 10.8) MÀ KHÔNG ĐỤNG TỦ LẠNH NHÀ RIÊNG --- */
  if (typeof UI !== 'undefined' && typeof UI.menu === 'function') {
    const _origUiMenu = UI.menu.bind(UI);
    UI.menu = function(kind, obj) {
      const mn = document.getElementById('mn');
      if (mn) mn.classList.toggle('ec-cafe', kind === 'cafe');
      if (kind === 'cafe') {
        // Nếu bấm vào quầy thu ngân bên trong Siêu thị Mini 24/7 thì mở đúng bảng giá Siêu thị (5–15 Xu)
        if (typeof ENGINE !== 'undefined' && ENGINE.m && ENGINE.m.id === 'minimart' && window.HAN_CIVIC) {
          return window.HAN_CIVIC.openUI('minimart', 0);
        }
        if (!mn || typeof ITEMS_CATALOG === 'undefined') return _origUiMenu(kind, obj);
        if (typeof ENGINE !== 'undefined') ENGINE.keys = {};
        const W = window.HAN_WALLET;
        const xu = W ? W.get() : 0;
        const excludeRaw = { fresh_fish: 1, fresh_meat: 1, veggies: 1, med_kit: 1, first_aid: 1, popcorn: 1 };
        const ids = Object.keys(ITEMS_CATALOG).filter((i) => !excludeRaw[i] && (/drink|food/.test(CI(i).g) || i === 'tray'));
        mn.innerHTML =
          '<h3>☕ Quán Café — Đồng giá ' + CAFE_PRICE + ' Xu · Ví: ' + xu + ' Xu <button id="mx">Đóng</button></h3>' +
          '<div class="g"></div>';
        const grid = mn.querySelector('.g');
        ids.forEach((id) => {
          const price = id === 'tray' ? 0 : CAFE_PRICE;
          const btn = document.createElement('button');
          const im = new Image();
          im.src = ic(id).toDataURL();
          const nameSpan = document.createElement('span');
          nameSpan.textContent = CI(id).n;
          const prSpan = document.createElement('span');
          prSpan.className = 'ec-pr';
          prSpan.textContent = price > 0 ? (price + ' Xu') : 'Miễn phí';
          btn.append(im, nameSpan, prSpan);
          btn.onclick = () => {
            if (typeof ITM !== 'undefined' && ITM.held) {
              return UI.toast('Tay đang cầm đồ — bấm [Q] bỏ trước khi gọi món!');
            }
            if (price > 0 && W && !W.spend(price, 'Mua ' + CI(id).n + ' tại Quán Café', { buildingId: 'cafe' })) {
              return;
            }
            if (typeof ITM !== 'undefined') ITM.give(id);
            UI.menuClose();
          };
          grid.appendChild(btn);
        });
        const mx = mn.querySelector('#mx');
        if (mx) mx.onclick = UI.menuClose;
        mn.style.display = 'block';
        return;
      }
      return _origUiMenu(kind, obj);
    };
  }

  /* --- 11. PUBLIC API (window.HAN_ECON) --- */
  window.HAN_ECON = {
    jobs: JOBS,
    getState() {
      return {
        gameDay: getGameDay(),
        gameWeek: getGameWeek(),
        shiftsToday: getShiftsToday(),
        stateBudget: st.stateBudget,
        budgetSynced: st.budgetSynced,
        jobId: st.jobId,
        status: st.status,
        jobShifts: st.jobShifts,
        totalShifts: st.totalShifts,
        pendingRpcTx: txQueue.length
      };
    },
    calcPersonalIncomeTax,
    computeWeeklyIncome,
    renderBudgetCard,
    renderBankModal,
    openHr() {
      interviewState = null;
      renderHrModal();
    },
    syncAll: syncAllOnLogin,
    syncWallet: syncAllOnLogin
  };
})();
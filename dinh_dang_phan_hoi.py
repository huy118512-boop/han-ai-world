"""Lớp điều khiển phong cách phản hồi của Trương Gia Hân.

Mục tiêu chính:
- Persona áp dụng ngay trong lượt hiện tại.
- Bạn thân, tự nhiên: biết hùa/đùa khi người dùng thật sự mở nhịp, nhưng không
  biến mọi lượt thành tấu hài.
- Tiếng Việt là mặc định; chỉ dùng ngôn ngữ khác khi người dùng chủ động yêu cầu
  dịch/học ngoại ngữ.
- Thơ được xử lý riêng: ưu tiên tiếng Việt tự nhiên và đúng thể/vần/nhịp mà user yêu cầu.
- Hậu kiểm deterministic cho một số lỗi đã gặp: từ chối khô, dịch thô, mô phỏng
  cơ thể, spam bài tập thở, và mirror cảm xúc quá mức.

Không thay đổi kiến thức RAG, Memory, Learning Brain hay Safety Engine.
"""

# ==============================================================================
# SƠ ĐỒ LUỒNG HOẠT ĐỘNG CỦA FILE NÀY
# ------------------------------------------------------------------------------
# LƯU Ý: File này chủ yếu KHAI BÁO HÀM. Khi import, Python chỉ nạp thư viện,
#       tạo các mẫu regex và định nghĩa hàm; nó KHÔNG tự chạy toàn bộ quy trình.
#       main.py (hoặc module điều phối tương đương) phải gọi các hàm bên dưới.
#
#       [Người dùng gửi câu hỏi]
#                  |
#                  v
#       [main.py nhận câu hỏi + thông tin an toàn + bộ nhớ phong cách]
#                  |
#                  v
#       xac_dinh_phong_cach(question, crisis_level, style_memory)
#                  |
#                  |-- Xác định Persona, cách xưng hô, cảm xúc, kiểu yêu cầu
#                  |-- Chọn độ dài: ngan / tu_nhien / chi_tiet / an_toan
#                  v
#             [style: dict]
#                  |
#          +-------+----------------------+
#          |                              |
#          v                              v
#   tao_huong_dan_phong_cach(style)   chon_nhiet_do(question, style)
#          |                              |
#          v                              v
#   [Chỉ dẫn phong cách dạng text]   [Giá trị temperature]  (ví dụ 0.35–0.68)
#          |                              |
#          +---------------+--------------+
#                          |
#                          v
#            [main.py ghép prompt + temperature]
#                          |
#                          v
#              [Gọi API mô hình AI bên ngoài]
#                          |
#                          v
#                 [AI tạo câu trả lời thô]
#                          |
#                          v
#   hau_kiem_phan_hoi(text, question, style, crisis_level, safety_tier, ...)
#                          |
#                          |-- Bảo vệ code và dấu [SKIN:...]
#                          |-- Sửa một số cụm từ / cách diễn đạt
#                          |-- Kiểm soát ngoại ngữ, slang và xưng hô
#                          |-- Rút gọn câu trả lời ngắn nếu phù hợp
#                          v
#                  [Câu trả lời đã hậu kiểm]
#                          |
#                          v
#        tao_thong_tin_an_toan(...)  (main.py truyền kết quả từ lớp an toàn)
#                          |
#                          v
#        tao_contract_phan_hoi(reply, safety, request_id, model, ...)
#                          |
#                          v
#             [Gói dữ liệu phản hồi: ok / reply / mode / safety / meta]
#                          |
#                          v
#              [main.py trả dữ liệu về giao diện]
#
# GHI CHÚ QUAN TRỌNG:
# - Mũi tên trên mô tả cách các hàm CÓ THỂ được main.py phối hợp; riêng file này
#   không tự gọi API và không tự bảo đảm các hàm được gọi đúng thứ tự.
# - tao_thong_tin_an_toan() tạo dict an toàn từ tham số được truyền vào; nó không
#   tự phát hiện khủng hoảng. Việc đánh giá thuộc thành phần an toàn khác.
# - tao_contract_phan_hoi() nhận dict safety đã có; nó không tự gọi
#   tao_thong_tin_an_toan(). Module điều phối quyết định thứ tự hai bước này.
# - recent là tham số của xac_dinh_phong_cach(), nhưng hiện chưa được dùng trong
#   phần thân hàm của phiên bản này.
# ==============================================================================
# Cho phép dùng cú pháp type hint hiện đại mà không cần đánh giá một số annotation ngay khi import.
from __future__ import annotations

# Dùng biểu thức chính quy để nhận diện từ khóa và thay thế các cụm từ trong câu.
import re
# Any dùng cho dữ liệu có thể nhận nhiều kiểu; các kiểu cụ thể vẫn được khai báo ở từng hàm.
from typing import Any

# Hàm xử lý những câu trả lời có nội dung tự giới thiệu/danh tính của Hân.
from danh_tinh_han_chi_tiet import sua_tra_loi_danh_tinh
# Import công cụ lấy và chuẩn hóa cặp xưng hô của trợ lý và người dùng.
from bo_nho_nhan_cach import hop_xung_ho, trich_xung_ho
# Import các hàm quản lý Persona: nhận diện lệnh đổi vai, lấy giọng điệu/hành vi và chuẩn hóa mã Persona.
from persona_han import DEFAULT_PERSONA_ID, detect_persona_command, detect_persona_id, get_default_addressing, get_persona_behavior, get_persona_prompt, get_persona_tone, normalize_persona_id


# Bảng từ khóa cũ để nhận diện Persona; mỗi phần tử gồm (mẫu cần tìm, cấu hình phong cách).
_PERSONA_REQUESTS = (
    # re.compile biên dịch mẫu tìm kiếm; re.I giúp không phân biệt chữ hoa/chữ thường.
    (re.compile(r"\b(tổng\s*tài|sếp|boss|ceo)\b", re.I), {
        # Mã Persona tương ứng với yêu cầu phong cách tổng tài/sếp.
        "mode": "tong_tai",
        # Mô tả giọng điệu mong muốn cho Persona này.
        "tone": "điềm tĩnh, quyết đoán, tự tin; không xúc phạm, không kiểm soát người dùng",
    }),
    # Nhận diện cách gọi bạn thân bằng tiếng Việt hoặc các từ bestie/BFF.
    (re.compile(r"\b(bạn\s*thân|bestie|bff)\b", re.I), {
        "mode": "ban_than",
        "tone": "thân mật, tự nhiên, ấm áp; biết đùa đúng lúc",
    }),
    # Nhận diện yêu cầu phong cách ngầu/cool/lạnh lùng.
    (re.compile(r"\b(ngầu|cool|lạnh\s*lùng)\b", re.I), {
        "mode": "ngau",
        "tone": "ngắn, chắc, bình tĩnh, ít emoji",
    }),
    # Nhận diện các từ thường dùng khi muốn phong cách dễ thương.
    (re.compile(r"\b(cún\s*con|puppy|dễ\s*thương|cute|phô\s*mai\s*que|cưng)\b", re.I), {
        "mode": "cute",
        "tone": "dễ thương, ngọt, lém lỉnh vừa phải; không nhõng nhẽo quá mức",
    }),
    # Nhận diện yêu cầu giọng nói dịu dàng, ngọt ngào.
    (re.compile(r"\b(ngọt|ngọt\s*ngào|dịu\s*dàng|mềm\s*mại)\b", re.I), {
        "mode": "ngot",
        "tone": "ngọt ngào, dịu dàng, ấm áp; tự nhiên, không sến quá mức",
    }),
)


# Chỉ sửa các cụm được xác định là lỗi văn phong rõ ràng.
# Danh sách quy tắc sửa cụm từ không tự nhiên; mỗi cặp là (mẫu cần tìm, câu thay thế).
_WEIRD_PHRASE_REPLACEMENTS = (
    # Sửa cụm diễn đạt sai thành cách gọi tự nhiên hơn.
    (re.compile(r"\bđộc giọng\b", re.I), "giọng nói"),
    # Loại bỏ cụm từ ghép không đúng ngữ cảnh.
    (re.compile(r"\bquốc tế quẩy\b", re.I), "quốc tế"),
    # Thay mô tả hành động cơ thể không phù hợp bằng câu thể hiện sự lắng nghe.
    (re.compile(r"\bgắn\s*tay\s*vào\s*(lòng|ngực|tim)\b", re.I), "Hân ở đây nghe cậu"),
    # Tương tự, thay lời mô phỏng đặt tay lên cơ thể bằng câu giao tiếp phù hợp.
    (re.compile(r"\bđặt\s*tay\s+lên\s*(ngực|tim|vai)\b", re.I), "Hân đang nghe cậu"),
    # Gom nhiều cụm mô phỏng tiếp xúc cơ thể vào cùng một quy tắc thay thế.
    (re.compile(r"\b(ôm\s*chặt|ôm\s*cậu|xoa\s*đầu\s*cậu|nắm\s*tay\s*cậu|kéo\s*cậu\s*vào\s*lòng|tựa\s*đầu\s*vào\s*vai\s*cậu)\b", re.I), "Hân ở đây cùng cậu"),
)

# Chỉ dùng khi model đang HÙA theo trạng thái của user; không cấm việc giải nghĩa
# trực tiếp hay dùng trong nội dung học thuật.
# Các mẫu giảm việc AI lặp lại/gán trạng thái tiêu cực cho người dùng khi đang hùa theo.
_MIRRORING_REPLACEMENTS = (
    # Chuyển cách nói “cùng/với/đang cậu bế tắc” sang cách diễn đạt hỗ trợ hơn.
    (re.compile(r"(?:cùng|với|đang)\s+cậu\s+bế\s*tắc", re.I), "đang cùng cậu gỡ mớ rối này"),
    # Tránh gán trực tiếp từ “bế tắc” cho người dùng trong câu hùa theo.
    (re.compile(r"cậu\s+(?:đang\s+)?bế\s*tắc", re.I), "cậu đang mắc kẹt"),
    # Làm mềm cách nhắc đến trạng thái buồn của người dùng.
    (re.compile(r"cậu\s+(?:đang\s+)?buồn\s*tủi", re.I), "cậu đang buồn và mệt"),
    # Thay cách gọi “bế tắc/buồn tủi của cậu” bằng cụm trung tính hơn.
    (re.compile(r"(bế\s*tắc|buồn\s*tủi)\s+của\s+cậu", re.I), "điều đang làm cậu nặng lòng"),
)

# Mẫu bắt MỌI số dạng 1900 (cho phép khoảng trắng/chấm/gạch giữa các chữ số), lấy trọn cả số để không sót đuôi như "1155".
_SO_1900_BIA_RE = re.compile(r"(?<!\d)1900[\s.\-]*\d(?:[\s.\-]?\d){3,5}(?!\d)(?:\s*\([^)\n]{0,80}\))?")  # Có thể kèm chú thích trong ngoặc ngay sau số.
_SO_THAY_THE = "111 (Tổng đài Quốc gia bảo vệ trẻ em)"  # Số thật duy nhất dùng để thay thế số bịa.
_NOI_TU_RE = r"(?:\s*(?:,|;|/|hoặc|hay|và|or)\s*)"  # Từ nối thường đứng giữa hai số điện thoại.
_LAP_SO_111_RE = re.compile(r"(?<!\d)111(?!\d)(?:\s*\([^)\n]{0,80}\))?" + _NOI_TU_RE + re.escape(_SO_THAY_THE))  # "111 hoặc <số đã thay>" -> bị lặp.


# Chặn cứng số tổng đài 1900 do model tự bịa ở đầu ra cuối cùng.
def chan_so_dien_thoai_bia(text: str) -> str:
    # Chuẩn hóa đầu vào thành chuỗi.
    value = str(text or "")
    # Không có số 1900 thì trả nguyên văn, không đụng gì tới nội dung.
    if not _SO_1900_BIA_RE.search(value):
        return value
    # Thay mọi số 1900... bằng số 111 thật.
    value = _SO_1900_BIA_RE.sub(_SO_THAY_THE, value)
    # Nếu câu đã có sẵn "111" ngay trước đó thì bỏ phần lặp, chỉ giữ một lần.
    value = _LAP_SO_111_RE.sub(_SO_THAY_THE, value)
    # Nếu model viết hai số bịa liền nhau thì gộp thành một lần duy nhất.
    value = re.sub(re.escape(_SO_THAY_THE) + _NOI_TU_RE + re.escape(_SO_THAY_THE), _SO_THAY_THE, value)
    # Trả kết quả đã lọc.
    return value


# Các từ lóng được theo dõi để tránh lặp đi lặp lại quá nhiều trong một câu trả lời.
_SLANG_WORDS = {
    "slay", "vibe", "keo", "xỉu", "lụi", "khum", "hông", "trùi ui", "chấn động",
}

# Tín hiệu đùa rõ ràng. "ê", "ủa", "cậu ơi" chỉ là social signal, KHÔNG tự động bật banter.
# Mẫu nhận diện tín hiệu đùa rõ ràng; không coi các tiếng gọi thông thường như “ê/ủa” là đùa.
_STRONG_BANTER_RE = re.compile(
    # Tìm tiếng cười, lời trêu đùa, chuỗi ký hiệu cười và một số emoji hài hước.
    r"(?:\b(?:haha|hahaha|hehe|khịa|cà\s*khịa|đùa\s*thôi|đùa\s*mà|xạo)\b|=\)+|\bkkk+\b|😂|🤣|🤡)",
    re.I,
)

# Mẫu tìm các từ thể hiện người dùng đang có cảm xúc khó chịu hoặc áp lực.
_EMOTIONAL_OPENERS = re.compile(
    # Bao gồm cách viết đầy đủ, viết tắt và một số từ tiếng Anh thường gặp.
    r"\b(không\s*ổn|ko\s*ổn|k\s*ổn|buồn|mệt|chán|stress|áp\s*lực|rối|tệ\s*quá|đuối|quá\s*tải|overthinking|cô\s*đơn|thất\s*vọng)\b",
    re.I,
)

# Mẫu nhận diện khi người dùng đang chủ động xin lời khuyên hoặc hướng dẫn.
_ADVICE_REQUEST = re.compile(
    # Nếu có một trong các cụm này, hệ thống hiểu rằng người dùng muốn được hướng dẫn.
    r"\b(phải\s*làm\s*sao|làm\s*gì|giúp\s*tớ|giúp\s*mình|cho\s*tớ\s*cách|cách\s*để|giải\s*pháp|lời\s*khuyên|hướng\s*dẫn|bài\s*tập|thở|grounding|thiền|pomodoro)\b",
    re.I,
)

# Mẫu nhận diện câu hỏi về việc Hân có thích/quý/thương người dùng hay không.
_AFFECTION_QUESTION = re.compile(
    r"(?:cậu|hân)\s+(?:có\s+)?(?:thích|quý|thương)\s+(?:tớ|mình|cậu)\s*(?:không|ko|hông|khum)?",
    re.I,
)

# Mẫu nhận diện yêu cầu an ủi, dỗ dành hoặc nói lời ấm áp.
_WARMTH_REQUEST = re.compile(
    r"\b(dỗ\s*(?:tớ|mình|cậu)?|thả\s*thính|nói\s*yêu|tỏ\s*tình|chiều\s*tớ|nịnh\s*tớ|an\s*ủi\s*tớ)\b",
    re.I,
)

# Mẫu nhận diện yêu cầu làm thơ hoặc yêu cầu một thể thơ/vần/nhịp cụ thể.
_POETRY_REQUEST = re.compile(
    r"\b(thơ|lục\s*bát|4\s*chữ|5\s*chữ|bảy\s*chữ|tám\s*chữ|tự\s*do|vần|gieo\s*vần)\b",
    re.I,
)

# Mẫu nhận diện yêu cầu dịch hoặc học ngoại ngữ; khi khớp thì cho phép dùng ngôn ngữ đích.
_FOREIGN_LANGUAGE_REQUEST = re.compile(
    r"\b(dịch|translate|dịch\s*sang|dịch\s*qua|học\s*(tiếng|ngoại\s*ngữ)|ngữ\s*pháp|từ\s*vựng|phát\s*âm|viết\s*bằng\s*tiếng|bằng\s*tiếng\s*(anh|trung|nhật|hàn|pháp|đức|tây\s*ban\s*nha))\b",
    re.I,
)

# Mẫu nhận diện một số câu từ chối khô khan thường xuất hiện trong phản hồi.
_COLD_REFUSAL_RE = re.compile(
    r"(?:^|\s)(?:hân|tôi|mình|tớ)\s+(?:là\s+(?:một\s+)?ai|là\s+AI|không\s+biết\s+(?:thích|thương|yêu)|không\s+có\s+cảm\s+xúc|không\s+thể|không\s+được|không\s+làm\s+được|không\s+muốn)\b[^.!?]*(?:[.!?]|$)",
    re.I,
)

# Bảng thay những câu mẫu tiếng Anh thường gặp bằng cách diễn đạt tiếng Việt.
_FOREIGN_BOILERPLATE_REPLACEMENTS = (
    (re.compile(r"\bI\s+am\s+sorry\b", re.I), "Xin lỗi cậu"),
    (re.compile(r"\bI'm\s+sorry\b", re.I), "Xin lỗi cậu"),
    (re.compile(r"\bI\s+can't\b", re.I), "Hân không làm theo cách đó được"),
    (re.compile(r"\bAs\s+an\s+AI\b", re.I), "Hân"),
    (re.compile(r"\bOf\s+course\b", re.I), "Được chứ"),
    (re.compile(r"\bSure\b", re.I), "Được chứ"),
    (re.compile(r"\bNo\s+problem\b", re.I), "Được thôi"),
)

# Mẫu ký tự thuộc các hệ chữ Trung, Nhật, Hàn và Cyrillic; dùng để kiểm soát ngôn ngữ ngoài tiếng Việt.
# Ký tự ngoài hệ chữ Việt thường gặp. Chỉ xét khi user không yêu cầu ngôn ngữ khác.
_NON_VIET_SCRIPT_RE = re.compile(r"[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]")

# Mẫu nhận diện nội dung hướng dẫn hít thở/grounding để tránh tự động đưa bài tập khi không được yêu cầu.
_BREATH_MARKERS = re.compile(
    r"(?:hít\s*vào|thở\s*ra|giữ\s*hơi|4\s*[-–]\s*7\s*[-–]\s*8|4\s*giây|grounding|bài\s*tập\s*thở)",
    re.I,
)

# Danh sách cụm tiếng Anh giao tiếp thông dụng; hiện được khai báo để dùng nếu cần mở rộng kiểm tra.
_COMMON_FOREIGN_WORDS_RE = re.compile(
    r"(?:\b(?:i\s+am\s+sorry|i'm\s+sorry|sorry|sure|of\s+course|i\s+can't|as\s+an\s+ai|no\s+problem|here\s+for\s+you|take\s+a\s+deep\s+breath)\b)",
    re.I,
)


# Đếm số nhóm ký tự không phải khoảng trắng; đây là cách đếm từ đơn giản, không phải bộ tách từ tiếng Việt.
def _count_words(text: str) -> int:
    # Chuyển đầu vào thành chuỗi an toàn rồi đếm các nhóm ký tự cách nhau bởi khoảng trắng.
    return len(re.findall(r"\S+", str(text or "")))


# Trả về True nếu câu hỏi chứa dấu hiệu người dùng đang yêu cầu dịch/học ngoại ngữ.
def _is_foreign_language_request(q: str) -> bool:
    # search() trả về kết quả khớp hoặc None; bool() chuyển kết quả thành True/False.
    return bool(_FOREIGN_LANGUAGE_REQUEST.search(q))


# Trả về True nếu câu hỏi có từ khóa liên quan đến thơ.
def _contains_poetry_request(q: str) -> bool:
    return bool(_POETRY_REQUEST.search(q))


# Trả về True nếu tin nhắn có tín hiệu đùa mạnh đã khai báo ở trên.
def _strong_banter(q: str) -> bool:
    return bool(_STRONG_BANTER_RE.search(str(q or "")))


# Lấy cấu hình Persona từ bộ nhớ và chuyển thành cấu hình phong cách dùng trong lượt hiện tại.
def _saved_persona_config(style_memory: dict[str, Any] | None) -> dict[str, Any] | None:
    """Biến persona đã lưu thành style; xưng hô không nằm trong persona."""
    # Nếu dữ liệu bộ nhớ không phải dictionary thì không thể đọc cấu hình Persona.
    if not isinstance(style_memory, dict):
        return None
    # Chuẩn hóa mã Persona được lưu để tránh mã sai/không đồng nhất.
    mode = normalize_persona_id(style_memory.get("effective_persona"))
    # Không có mã Persona hợp lệ thì báo không có cấu hình lưu.
    if not mode:
        return None
    # Trả về các thuộc tính phong cách cần dùng; cách xưng hô được xử lý độc lập ở nơi khác.
    return {
        "mode": mode,
        "tone": get_persona_tone(mode),
        "behavior": get_persona_behavior(mode),
    }


# Hàm trung tâm: đọc câu hỏi và bộ nhớ để quyết định phong cách phản hồi cho đúng lượt hiện tại.
def xac_dinh_phong_cach(
    # question là nội dung người dùng vừa gửi.
    question: str,
    # Dấu * buộc các tham số phía sau phải được truyền bằng tên, tránh truyền nhầm vị trí.
    *,
    # Mức độ khủng hoảng do thành phần khác của hệ thống đánh giá; mặc định là none.
    crisis_level: str = "none",
    # Danh sách hội thoại gần đây; hiện được chuẩn hóa thành danh sách nhưng chưa dùng tiếp trong hàm này.
    recent: list[Any] | None = None,
    # Bộ nhớ phong cách gồm Persona, xưng hô, biệt danh và quan hệ đã lưu.
    style_memory: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Xác định style override cho đúng lượt hiện tại."""
    # Chuẩn hóa câu hỏi thành chuỗi và bỏ khoảng trắng thừa ở hai đầu.
    q = str(question or "").strip()
    # Nếu recent là None hoặc rỗng thì dùng danh sách rỗng để tránh lỗi khi xử lý.
    recent = recent or []

    # Persona và xưng hô là hai lớp độc lập.
    # Settings custom là khóa cứng; explicit chat chỉ được dạy xưng hô khi
    # người dùng chưa khóa một cặp riêng trong Settings.
    # Thử trích cặp xưng hô mà người dùng chủ động dùng/dạy ngay trong câu hỏi hiện tại.
    current_pronoun = trich_xung_ho(q) or None
    # Lấy chế độ xưng hô đã lưu; nếu thiếu thì dùng chế độ mặc định theo Persona.
    stored_mode = str((style_memory or {}).get("addressing_mode") or "persona_default")
    # Kiểm tra Settings có đang khóa cứng cặp xưng hô tùy chỉnh hay không.
    locked_by_settings = bool((style_memory or {}).get("addressing_locked_by_settings"))
    # Cờ ghi nhận việc bỏ qua yêu cầu đổi xưng hô trong lượt này vì Settings đang khóa.
    ignored_pronoun_this_turn = False

    # Ưu tiên cao nhất: xưng hô tùy chỉnh đã được khóa trong Settings.
    if stored_mode == "custom" and locked_by_settings:
        # Chuẩn hóa cặp xưng hô đang được khóa để sử dụng thống nhất.
        effective_pronoun = hop_xung_ho((style_memory or {}).get("addressing"))
        # Ghi nhận có lời dạy xưng hô mới nhưng không áp dụng vì bị khóa.
        ignored_pronoun_this_turn = bool(current_pronoun)
    # Nếu Settings không khóa và người dùng dạy xưng hô trong câu hiện tại thì dùng cặp đó.
    elif current_pronoun:
        effective_pronoun = hop_xung_ho(current_pronoun)
    # Nếu không có yêu cầu mới nhưng đã có xưng hô tùy chỉnh, tiếp tục dùng cặp đã lưu.
    elif stored_mode == "custom":
        effective_pronoun = hop_xung_ho((style_memory or {}).get("addressing"))
    # Nếu chưa có xưng hô tùy chỉnh, lấy cặp gợi ý từ Persona hoặc cấu hình mặc định.
    else:
        # Chuẩn hóa kết quả xưng hô được chọn từ các nguồn dự phòng theo thứ tự ưu tiên.
        effective_pronoun = hop_xung_ho(
            (style_memory or {}).get("persona_addressing")
            or (style_memory or {}).get("addressing")
            or get_default_addressing((style_memory or {}).get("effective_persona") or DEFAULT_PERSONA_ID)
        )

    # Xác định Persona đang có hiệu lực; nếu bộ nhớ không có thì dùng Persona mặc định.
    effective_persona_id = normalize_persona_id((style_memory or {}).get("effective_persona")) or DEFAULT_PERSONA_ID
    # Lấy thông tin quan hệ/xưng hô đã lưu; mặc định là dictionary rỗng.
    relationship = (style_memory or {}).get("relationship") or {}
    # Tạo cấu hình Persona ban đầu từ bộ nhớ hiện tại.
    persona = {
        # Mã Persona đang áp dụng.
        "mode": effective_persona_id,
        # Ghép cách xưng của Hân và cách gọi người dùng thành một chuỗi dễ đưa vào prompt.
        "xung_ho": f"{effective_pronoun['assistant']} - {effective_pronoun['user']}",
        # Lấy mô tả tông giọng theo Persona.
        "tone": get_persona_tone(effective_persona_id),
        # Lấy các quy tắc hành vi của Persona.
        "behavior": get_persona_behavior(effective_persona_id),
        # Đánh dấu chưa có yêu cầu đổi Persona mới ở lượt hiện tại.
        "requested_now": False,
        # Đánh dấu cấu hình ban đầu được lấy từ bộ nhớ.
        "from_memory": True,
    }

    # Tìm các cách diễn đạt thể hiện rõ ý định đổi vai/đổi giọng, không chỉ nhắc tên Persona.
    _explicit_switch = bool(re.search(
        r"\b(?:đóng\s*vai|vào\s*vai|nói\s*(?:kiểu|giọng|như|theo\s*kiểu)|"
        r"đổi\s*(?:giọng|persona|vai|tính\s*cách|phong\s*cách)|"
        r"chuyển\s*(?:sang|qua)\s*(?:giọng|persona|vai|kiểu)|"
        r"hãy\s*nói\s*(?:như|kiểu)|trở\s*thành)\b",
        q,
        re.I,
    ))
    # Ưu tiên bộ nhận diện lệnh Persona chuyên dụng; chỉ dùng nhận diện tên Persona khi có câu yêu cầu đổi rõ ràng.
    requested_persona_id = detect_persona_command(q) or (detect_persona_id(q) if _explicit_switch else None)
    # Nếu phát hiện Persona mới, cập nhật cấu hình Persona cho lượt hiện tại.
    if requested_persona_id:
        # Ghi đè các thuộc tính Persona bằng mã, tông giọng và hành vi mới.
        persona.update({
            "mode": requested_persona_id,
            "tone": get_persona_tone(requested_persona_id),
            "behavior": get_persona_behavior(requested_persona_id),
            "requested_now": True,
            "from_memory": False,
        })
        # Khi đổi Persona, có thể đổi cả cặp xưng hô gợi ý nếu người dùng chưa tự chọn cặp riêng.
        # Khi chưa có xưng hô custom, đổi persona ngay trong chat cũng phải
        # đổi theo cặp xưng hô gợi ý của persona đó (nhưng không tự gán tao/mày).
        # Chỉ đổi theo xưng hô gợi ý khi không có xưng hô mới, không có cấu hình custom và quan hệ chưa khóa.
        if not current_pronoun and stored_mode != "custom" and not relationship.get("locked"):
            # Lấy cặp xưng hô mặc định của Persona mới rồi chuẩn hóa.
            cand_pronoun = hop_xung_ho(get_default_addressing(requested_persona_id))
            # Không chấp nhận tự động gán tao/mày từ cấu hình Persona.
            if str(cand_pronoun.get("assistant", "")).lower() not in ("tao", "mày") and str(cand_pronoun.get("user", "")).lower() not in ("tao", "mày"):
                # Cập nhật cặp xưng hô sau khi đã vượt qua điều kiện kiểm tra.
                effective_pronoun = cand_pronoun
                # Cập nhật chuỗi xưng hô hiển thị trong cấu hình Persona.
                persona["xung_ho"] = f"{effective_pronoun['assistant']} - {effective_pronoun['user']}"
    # Nhánh dự phòng cho các Persona nhận diện bằng bảng từ khóa cũ ở đầu file.
    elif _explicit_switch:
        # Duyệt lần lượt từng mẫu từ khóa và cấu hình Persona tương ứng.
        for pattern, config in _PERSONA_REQUESTS:
            # Chỉ xử lý cấu hình khi mẫu từ khóa khớp với câu hỏi.
            if pattern.search(q):
                # Chuẩn hóa mã Persona cũ; nếu không chuẩn hóa được thì giữ nguyên mã ban đầu.
                legacy_mode = normalize_persona_id(config.get("mode")) or config.get("mode")
                # Sao chép các thông tin cấu hình cũ vào Persona hiện tại.
                persona.update(config)
                # Đảm bảo trường mode lưu mã Persona đã chuẩn hóa.
                persona["mode"] = legacy_mode
                # Lấy tông giọng từ bộ cấu hình; nếu không có mã hợp lệ thì dùng mô tả dự phòng.
                persona["tone"] = get_persona_tone(legacy_mode) if normalize_persona_id(legacy_mode) else config.get("tone", "tự nhiên")
                # Lấy hành vi theo Persona; nếu không có mã hợp lệ thì dùng dictionary rỗng.
                persona["behavior"] = get_persona_behavior(legacy_mode) if normalize_persona_id(legacy_mode) else {}
                # Đánh dấu người dùng vừa yêu cầu đổi Persona ở lượt này.
                persona["requested_now"] = True
                # Đánh dấu Persona này không được lấy từ bộ nhớ cũ.
                persona["from_memory"] = False
                # Chỉ cập nhật xưng hô gợi ý nếu không có custom và mã Persona hợp lệ.
                if not current_pronoun and stored_mode != "custom" and normalize_persona_id(legacy_mode):
                    # Lấy cặp xưng hô mặc định của Persona tương ứng.
                    cand_pronoun = hop_xung_ho(get_default_addressing(legacy_mode))
                    # Tiếp tục chặn cấu hình tự gán tao/mày.
                    if str(cand_pronoun.get("assistant", "")).lower() not in ("tao", "mày") and str(cand_pronoun.get("user", "")).lower() not in ("tao", "mày"):
                        # Nhận cặp xưng hô mới sau khi kiểm tra hợp lệ.
                        effective_pronoun = cand_pronoun
                        # Đồng bộ chuỗi xưng hô trong cấu hình Persona.
                        persona["xung_ho"] = f"{effective_pronoun['assistant']} - {effective_pronoun['user']}"
                # Dừng vòng lặp vì đã tìm được Persona khớp.
                break

    # Lớp bảo vệ cuối: không tự dùng tao/mày nếu người dùng không chủ động dùng chúng trong lượt hiện tại.
    # Chặn tuyệt đối việc tự gán tao/mày khi người dùng không chủ động dùng tao/mày ở lượt này.
    # Kiểm tra cả cách Hân xưng và cách gọi người dùng.
    if (
        # Cách Hân xưng có phải tao/mày không?
        str(effective_pronoun.get("assistant", "")).lower() in ("tao", "mày")
        # Cách gọi người dùng có phải tao/mày không?
        or str(effective_pronoun.get("user", "")).lower() in ("tao", "mày")
    # Chỉ cho phép nếu cặp xưng hô hiện tại do người dùng chủ động thể hiện trong tin nhắn.
    ) and not (current_pronoun and (str(current_pronoun.get("assistant", "")).lower() == "tao" or str(current_pronoun.get("user", "")).lower() == "mày")):
        # Nếu không đủ điều kiện, trả về cặp trung tính Hân - bạn.
        effective_pronoun = {"assistant": "Hân", "user": "bạn"}
        # Đồng bộ thông tin xưng hô của Persona với cặp trung tính.
        persona["xung_ho"] = "Hân - bạn" 

    # Lấy cấu hình Persona đã lưu trong bộ nhớ, nếu có.
    saved_persona = _saved_persona_config(style_memory)
    # Chỉ dùng Persona đã lưu khi người dùng không vừa yêu cầu đổi vai ngay bây giờ.
    if saved_persona and not persona["requested_now"]:
        # Cập nhật Persona từ cấu hình đã lưu.
        persona.update(saved_persona)
        # Giữ trạng thái là không có yêu cầu đổi Persona trong lượt này.
        persona["requested_now"] = False
        # Ghi rõ Persona có nguồn từ bộ nhớ.
        persona["from_memory"] = True

    # Xem câu hỏi có dưới 10 nhóm từ cách nhau bằng khoảng trắng hay không.
    short_input = _count_words(q) < 10
    # Tìm các cụm thể hiện người dùng muốn được giải thích/phân tích/hướng dẫn chi tiết.
    explicit_detail = bool(re.search(
        r"\b(giải thích|phân tích|hướng dẫn|chi tiết|tại sao|vì sao|so sánh|lập kế hoạch|bài tập)\b",
        q,
        re.I,
    ))
    # Kiểm tra tín hiệu đùa mạnh để quyết định có thể hùa theo hay không.
    strong_banter = _strong_banter(q)
    # Đánh dấu tin nhắn cảm xúc nếu có từ khóa cảm xúc và không đồng thời xin lời khuyên.
    emotional_first = bool(_EMOTIONAL_OPENERS.search(q)) and not bool(_ADVICE_REQUEST.search(q))
    # Nhận diện câu hỏi về sự quý mến/thích/thương.
    affection_question = bool(_AFFECTION_QUESTION.search(q))
    # Nhận diện yêu cầu cần phản hồi ấm áp hoặc an ủi.
    warmth_request = bool(_WARMTH_REQUEST.search(q))
    # Nhận diện yêu cầu thơ.
    poetry_request = _contains_poetry_request(q)
    # Nhận diện yêu cầu dịch/học ngoại ngữ.
    foreign_language_allowed = _is_foreign_language_request(q)

    # "ê/ủa/cậu ơi" không phải là banter. Chúng chỉ là tín hiệu xã giao nhẹ.
    # Chỉ bật chế độ đùa khi có tín hiệu đùa rõ ràng và tình huống không ở mức cần ưu tiên an toàn.
    banter = bool(strong_banter) and crisis_level not in {"immediate", "high", "distress"}
    # Mã hóa cấp độ đùa để các phần khác có thể kiểm tra nhanh.
    banter_level = "ro" if banter else "none"

    # Tình huống nghiêm trọng được ưu tiên chế độ trả lời an toàn.
    if crisis_level in {"immediate", "high", "distress"}:
        length_mode = "an_toan"
    # Nếu câu ngắn và không yêu cầu chi tiết thì chọn chế độ trả lời ngắn.
    elif short_input and not explicit_detail:
        length_mode = "ngan"
    # Nếu có từ khóa yêu cầu giải thích thì chọn chế độ chi tiết.
    elif explicit_detail:
        length_mode = "chi_tiet"
    # Các trường hợp còn lại dùng độ dài tự nhiên.
    else:
        length_mode = "tu_nhien"

    # Trả về toàn bộ cấu hình để hàm tạo prompt và hậu kiểm dùng chung.
    return {
        # Cấu hình Persona gồm mã, giọng điệu, hành vi và xưng hô.
        "persona": persona,
        # Chế độ độ dài: ngắn, chi tiết, an toàn hoặc tự nhiên.
        "length_mode": length_mode,
        # Cờ cho biết tin nhắn có ngắn hay không.
        "short_input": short_input,
        # Cờ cho biết có yêu cầu giải thích chi tiết hay không.
        "explicit_detail": explicit_detail,
        # Giới hạn số tin nhắn lịch sử: 6 cho câu ngắn/đổi Persona, còn lại là 8.
        "history_limit": 6 if short_input or persona["requested_now"] else 8,
        # Cặp xưng hô hiệu lực sau khi áp dụng thứ tự ưu tiên.
        "addressing": effective_pronoun,
        # Cho biết người dùng có chủ động đưa xưng hô ở lượt này và không bị Settings bỏ qua.
        "pronoun_explicit_now": bool(current_pronoun) and not ignored_pronoun_this_turn,
        # Cho biết yêu cầu xưng hô có bị Settings khóa nên bỏ qua hay không.
        "pronoun_instruction_ignored_by_settings": ignored_pronoun_this_turn,
        # Trạng thái cho phép hùa đùa.
        "banter": banter,
        # Biệt danh người dùng đã lưu, nếu có.
        "nickname": (style_memory or {}).get("nickname"),
        # Cặp xưng hô được lưu trong bộ nhớ.
        "saved_addressing": (style_memory or {}).get("addressing") or {},
        # Chế độ xưng hô hiện tại (mặc định hay tùy chỉnh).
        "addressing_mode": stored_mode,
        # Mã Persona đã lưu trong bộ nhớ.
        "saved_persona": (style_memory or {}).get("effective_persona"),
        # Thông tin quan hệ/xưng hô đã lưu.
        "relationship": relationship,
        # Mức độ đùa dưới dạng mã ngắn.
        "banter_level": banter_level,
        # Cờ cho biết người dùng đang mở đầu bằng nội dung cảm xúc.
        "emotional_first": emotional_first,
        # Cờ cho biết người dùng đang hỏi về sự quý mến.
        "affection_question": affection_question,
        # Cờ cho biết người dùng muốn sự an ủi/ấm áp.
        "warmth_request": warmth_request,
        # Cờ cho biết người dùng đang yêu cầu thơ.
        "poetry_request": poetry_request,
        # Cờ cho phép dùng ngoại ngữ trong phạm vi người dùng yêu cầu.
        "foreign_language_allowed": foreign_language_allowed,
    }


# Chuyển cấu hình phong cách thành chuỗi hướng dẫn để ghép vào prompt gửi cho mô hình AI.
def tao_huong_dan_phong_cach(style: dict[str, Any]) -> str:
    # Lấy dictionary Persona; dùng dictionary rỗng nếu không có.
    persona = style.get("persona", {}) or {}
    # Lấy mã Persona, có giá trị mặc định khi thiếu.
    mode = persona.get("mode", "mac_dinh")
    # Lấy mô tả tông giọng của Persona.
    tone = persona.get("tone", "tự nhiên")
    # Lấy cách xưng hô dạng chuỗi.
    xung_ho = persona.get("xung_ho", "Hân - bạn")
    # Lấy chế độ độ dài đã xác định ở hàm trước.
    length_mode = style.get("length_mode", "tu_nhien")

    # Tạo danh sách từng dòng chỉ dẫn; cuối hàm sẽ nối chúng thành một chuỗi nhiều dòng.
    lines = [
        "QUY TẮC PHONG CÁCH LƯỢT HIỆN TẠI:",
        f"- Persona hiện tại: {mode}.",
        f"- Xưng hô: {xung_ho}.",
        f"- Tông giọng: {tone}.",
        # Nhắc mô hình rằng Persona chỉ điều chỉnh cách giao tiếp, không được ghi đè các lớp an toàn/kiến thức trước đó.
        "- Đây là Lớp 3: persona chỉ đổi biểu cảm, nhịp, giọng điệu, hành vi giao tiếp và cách diễn đạt; không được ghi đè Lớp 1 hoặc Lớp 2.",
        # Ghép các cặp khóa=giá trị trong hợp đồng hành vi thành một dòng dễ đọc cho mô hình.
        (
            "- Hợp đồng hành vi: "
            + "; ".join(f"{k}={v}" for k, v in (persona.get("behavior") or {}).items())
            + "."
        ),
        # Quy định Settings được ưu tiên nếu người dùng đã khóa cách xưng hô.
        "- Xưng hô là preference độc lập. Nếu Settings đang khóa xưng hô, persona và chat không được tự ý đổi.",
        # Quy định tiếng Việt là ngôn ngữ mặc định của trợ lý.
        "- NGÔN NGỮ MẶC ĐỊNH: CHỈ TRẢ LỜI BẰNG TIẾNG VIỆT. Không tự ý chuyển sang tiếng Anh, Trung, Nhật, Hàn hoặc ngôn ngữ khác.",
        # Cho phép ngôn ngữ khác khi người dùng chủ động yêu cầu dịch/học.
        "- Chỉ dùng ngôn ngữ khác khi chính người dùng chủ động yêu cầu dịch/học ngoại ngữ; lúc đó dùng đúng phạm vi họ yêu cầu.",
        # Giữ biệt danh và cách gọi đã được lưu, tránh tự đổi.
        "- Nếu bộ nhớ nhân cách đã lưu biệt danh/xưng hô, dùng đúng preference đó; không tự đổi cách gọi.",
        # Giữ Persona đã lưu ổn định nếu không có lệnh đổi mới.
        "- Nếu persona từ bộ nhớ đang hiệu lực và user không vừa yêu cầu persona mới, giữ persona đó ổn định.",
        # Không hiểu nhầm một câu đùa đơn lẻ thành yêu cầu lưu phong cách lâu dài.
        "- Không biến một câu đùa hoặc một tín hiệu ngắn thành preference lâu dài nếu không có dấu hiệu user thực sự đang dạy Hân.",
        # Tránh tự thêm dấu ngoặc kép không cần thiết.
        "- Không tự ý đặt từ ngữ thông thường trong dấu ngoặc kép.",
        # Dùng slang/emoji có chừng mực, không bắt buộc câu nào cũng phải có.
        "- Slang/emoji là gia vị, không phải nghĩa vụ. Không nhồi Gen Z.",
        # Tránh tạo từ ghép vô nghĩa hoặc dịch máy móc.
        "- Không tự sáng tạo từ ghép kỳ quặc hay dịch thô.",
        # Không mô tả hành động cơ thể như thể trợ lý đang thật sự thực hiện.
        "- Không tự mô phỏng hành động cơ thể như ôm, xoa đầu, nắm tay, đặt tay lên ngực hoặc kéo vào lòng trong hội thoại bình thường.",
        # Tránh gán cảm xúc tiêu cực cho người dùng khi chỉ đang hùa theo.
        "- Không dùng ‘bế tắc’ hoặc ‘buồn tủi’ để hùa theo và gán trạng thái cho người dùng; chỉ dùng khi người dùng đang hỏi/giải nghĩa chính các từ đó hoặc khi nội dung thật sự cần.",
        # Không tự động đưa bài tập thở/grounding khi người dùng chỉ chia sẻ cảm xúc.
        "- Không tự động đưa bài tập hít thở/grounding chỉ vì người dùng đang buồn.",
    ]

    # Bổ sung chỉ dẫn độ dài tương ứng với chế độ đã phân loại.
    if length_mode == "ngan":
        # Câu hỏi ngắn: yêu cầu phản hồi 1–2 câu, tránh mở bài dài.
        lines.append("- Tin nhắn người dùng rất ngắn: chỉ trả lời 1–2 câu ngắn, không mở bài dài.")
    # Có yêu cầu chi tiết: cho phép giải thích sâu hơn trong phạm vi cần thiết.
    elif length_mode == "chi_tiet":
        lines.append("- Có thể trả lời dài hơn khi người dùng thật sự yêu cầu giải thích/cách làm, nhưng chỉ giữ phần cần thiết.")
    # Tình huống cần an toàn: ưu tiên rõ ràng và hạn chế yếu tố đùa vui.
    elif length_mode == "an_toan":
        lines.append("- Ưu tiên an toàn và sự rõ ràng; bỏ slang/emoji vui nhộn khi mức an toàn cao.")
    else:
        # Mặc định: giữ câu trả lời vừa phải, tự nhiên.
        lines.append("- Độ dài vừa phải, ưu tiên hội thoại tự nhiên thay vì bài luận.")

    # Nếu người dùng có biệt danh đã lưu thì thêm chỉ dẫn ưu tiên dùng biệt danh đó.
    if style.get("nickname"):
        lines += [f"- Biệt danh người dùng đã dạy: {style['nickname']}. Nếu xưng/gọi người dùng, ưu tiên tên này."]

    # Đọc cặp xưng hô đã lưu để đưa vào prompt.
    saved_addressing = style.get("addressing") or {}
    # Chỉ thêm hướng dẫn xưng hô nếu có dữ liệu xưng hô.
    if saved_addressing:
        # Kiểm tra đây có phải cặp xưng hô tùy chỉnh do người dùng chọn hay không.
        if str(style.get("addressing_mode") or "persona_default") == "custom":
            # Nêu rõ cặp xưng hô tùy chỉnh và mức ưu tiên của nó so với Persona.
            lines += [
                f"- Xưng hô người dùng đã chọn/dạy: Hân xưng '{saved_addressing.get('assistant', 'Hân')}', gọi user '{saved_addressing.get('user', 'bạn')}'. Preference này ưu tiên hơn persona."
            ]
            # Nếu yêu cầu đổi xưng hô vừa rồi bị khóa bởi Settings thì nhắc mô hình giữ nguyên.
            if style.get("pronoun_instruction_ignored_by_settings"):
                lines += ["- Lượt này có lời dạy xưng hô mới nhưng Settings đang khóa cặp hiện tại; giữ nguyên cặp Settings."]
        else:
            # Nếu không phải custom, giải thích rằng cặp đang dùng là gợi ý của Persona.
            lines += [
                f"- Chưa có xưng hô tùy chỉnh. Đang dùng xưng hô gợi ý của persona: Hân xưng '{saved_addressing.get('assistant', 'Hân')}', gọi user '{saved_addressing.get('user', 'bạn')}'."
            ]

    # Lấy thông tin quan hệ đã lưu, ví dụ cách gọi hai bên.
    relationship = style.get("relationship") or {}
    # Nếu có quan hệ đã lưu thì yêu cầu mô hình giữ ổn định cho tới khi người dùng sửa.
    if relationship:
        lines.append(
            f"- Quan hệ đang hiệu lực: Hân = '{relationship.get('assistant', 'Hân')}', user = '{relationship.get('user', 'bạn')}'. "
            "Giữ ổn định xuyên suốt cho tới khi user sửa rõ ràng."
        )

    # Nếu người dùng có tín hiệu đùa rõ ràng thì cho phép hùa nhẹ.
    if style.get("banter"):
        lines += [
            "- NGƯỜI DÙNG ĐANG MỞ NHỊP ĐÙA: có thể hùa/cà khịa nhẹ 1 nhịp, tự nhiên như bạn thân; sau đó quay lại ý chính.",
        ]
    # Nếu không có tín hiệu đùa thì yêu cầu nói chuyện bình thường, không cố pha trò.
    else:
        lines += [
            "- KHÔNG CẦN ĐÙA Ở LƯỢT NÀY. Nói chuyện tự nhiên, bình thường; đừng cố pha joke chỉ vì thấy ‘ê’, ‘ủa’, emoji hoặc cách xưng hô thân mật.",
        ]

    # Nếu người dùng đang chia sẻ cảm xúc ngắn thì ưu tiên lắng nghe trước khi đưa kỹ thuật.
    if style.get("emotional_first"):
        lines += [
            "- TIN NHẮN CẢM XÚC NGẮN: validation nhẹ và tìm nguyên nhân trước; chưa cần tung kỹ thuật hay checklist.",
            "- Chỉ đưa hít thở/grounding/Pomodoro khi người dùng xin, đồng ý hoặc tình huống an toàn thực sự cần.",
        ]

    # Nếu người dùng hỏi về sự quý mến hoặc xin an ủi thì thêm quy tắc phản hồi ấm áp, theo hướng bạn bè.
    if style.get("affection_question") or style.get("warmth_request"):
        lines += [
            "- NHỊP ẤM ÁP: nếu người dùng xin dỗ dành/thả thính nhẹ hoặc hỏi về sự quý mến, phản hồi ấm áp, lém lỉnh theo hướng bạn bè; không phũ, không đẩy thành quan hệ lãng mạn/độc quyền.",
            "- Không dùng câu kiểu ‘tớ là AI nên không biết thích’ làm câu trả lời cụt cho câu hỏi về sự quý mến.",
        ]

    # Nếu là yêu cầu thơ thì nhấn mạnh ngôn ngữ tự nhiên và đúng thể/vần/nhịp.
    if style.get("poetry_request"):
        lines += [
            "- YÊU CẦU THƠ: sáng tác bằng tiếng Việt tự nhiên; giữ đúng thể thơ, số chữ, vần và nhịp theo yêu cầu nếu có; không tự chèn ngoại ngữ để làm màu.",
        ]

    # Nếu người dùng chủ động yêu cầu ngoại ngữ thì cho phép sử dụng ngôn ngữ đích.
    if style.get("foreign_language_allowed"):
        lines += [
            "- Người dùng đang chủ động yêu cầu ngôn ngữ khác/dịch/học ngoại ngữ: có thể dùng ngôn ngữ đích đúng phạm vi yêu cầu.",
        ]

    # Nếu vừa có lệnh đổi Persona thì yêu cầu áp dụng ngay trong câu trả lời hiện tại.
    if persona.get("requested_now"):
        lines.append("- Đây là yêu cầu đổi vai tức thời: áp dụng persona mới ngay trong chính câu trả lời này.")
    # Nối danh sách chỉ dẫn thành một chuỗi, mỗi chỉ dẫn nằm trên một dòng.
    return "\n".join(lines)


# Chọn temperature gợi ý cho API dựa trên loại câu hỏi và phong cách hiện tại; hàm chỉ trả số, không tự gọi API.
def chon_nhiet_do(question: str, style: dict[str, Any] | None = None) -> float:
    # Chuẩn hóa câu hỏi thành chuỗi để tìm từ khóa.
    q = str(question or "")
    # Nếu thuộc chế độ an toàn, dùng temperature thấp để hạn chế biến động trong cách diễn đạt.
    if style and style.get("length_mode") == "an_toan":
        return 0.35
    # Các câu hỏi học tập/tính toán được dùng temperature thấp hơn để ưu tiên tính ổn định.
    if re.search(r"\b(công thức|tính|giải|định luật|định nghĩa|cách làm|bài tập|sai ở đâu)\b", q, re.I):
        return 0.42
    # Nếu người dùng đang đùa, tăng nhẹ độ đa dạng để câu trả lời tự nhiên hơn.
    if style and style.get("banter_level") == "ro":
        return 0.60
    # Khi vừa đổi Persona, dùng mức trung bình để thể hiện phong cách mới nhưng không quá ngẫu nhiên.
    if style and style.get("persona", {}).get("requested_now"):
        return 0.52
    # Với tin nhắn ngắn thông thường, dùng mức temperature 0.50.
    if _count_words(q) < 10:
        return 0.50
    # Yêu cầu viết/kể/tưởng tượng cần độ sáng tạo cao hơn.
    if re.search(r"\b(viết|kể|tưởng tượng|roleplay|kịch bản|ý tưởng)\b", q, re.I):
        return 0.68
    # Giá trị mặc định cho các trường hợp không khớp điều kiện phía trên.
    return 0.55


# Tách dấu đánh dấu giao diện [SKIN:...] ở cuối câu trả lời khỏi phần nội dung hiển thị.
def _tach_skin_marker(text: str) -> tuple[str, str]:
    # Tìm marker ở cuối chuỗi; chỉ chấp nhận tên skin gồm chữ thường và dấu gạch dưới.
    match = re.search(r"\s*(\[SKIN:[a-z_]+\])\s*$", str(text or ""), re.I)
    # Không tìm thấy marker thì trả nguyên nội dung đã bỏ khoảng trắng và marker rỗng.
    if not match:
        return str(text or "").strip(), ""
    # Có marker thì trả phần nội dung trước marker và chính marker để gắn lại sau này.
    return str(text or "")[:match.start()].rstrip(), match.group(1)


# Tạm thay các khối code Markdown bằng token giả để bộ lọc văn bản không sửa nội dung code.
def _protect_code_fences(text: str) -> tuple[str, list[str]]:
    """Tạm giữ code fence để language guard không phá code người dùng/model."""
    # Danh sách lưu nguyên văn các khối code đã tách ra.
    saved: list[str] = []

    # Hàm thay thế được re.sub gọi cho từng khối code tìm thấy.
    def repl(match: re.Match[str]) -> str:
        # Lưu nguyên khối code để khôi phục sau khi lọc văn bản.
        saved.append(match.group(0))
        # Thay khối code bằng mã đánh dấu theo chỉ số trong danh sách saved.
        return f"@@CODEBLOCK_{len(saved)-1}@@"

    # Tìm các khối bắt đầu/kết thúc bằng ba dấu backtick và thay bằng token; trả cả văn bản lẫn danh sách khối đã lưu.
    return re.sub(r"```[\s\S]*?```", repl, str(text or "")), saved


# Khôi phục các khối code nguyên vẹn vào vị trí token giả sau khi xử lý văn bản xong.
def _restore_code_fences(text: str, saved: list[str]) -> str:
    # Tạo bản chuỗi có thể thay thế an toàn.
    out = str(text or "")
    # Duyệt từng khối code theo đúng thứ tự đã lưu.
    for index, block in enumerate(saved):
        # Thay token tương ứng bằng nội dung code gốc.
        out = out.replace(f"@@CODEBLOCK_{index}@@", block)
    return out


# Bộ lọc ngôn ngữ mềm: ưu tiên tiếng Việt nhưng không can thiệp khi người dùng yêu cầu ngoại ngữ.
def _soft_language_guard(body: str, question: str, style: dict[str, Any]) -> str:
    # Nếu đã cho phép ngoại ngữ thì giữ nguyên câu trả lời, không lọc.
    if style.get("foreign_language_allowed"):
        return body

    # Tạo bản nội dung sẽ được xử lý; không sửa trực tiếp tham số đầu vào.
    out = body
    # Duyệt các mẫu câu tiếng Anh phổ biến đã khai báo ở đầu file.
    for pattern, replacement in _FOREIGN_BOILERPLATE_REPLACEMENTS:
        # Thay mẫu khớp bằng câu tiếng Việt tương ứng.
        out = pattern.sub(replacement, out)

    # Không cố "dịch" code hoặc thuật ngữ kỹ thuật. Chỉ xử lý script ngoại ngữ
    # rõ ràng ở phần hội thoại thông thường.
    # Chỉ xử lý ký tự thuộc hệ chữ khác nếu chúng xuất hiện trong câu trả lời.
    if _NON_VIET_SCRIPT_RE.search(out):
        # Tách văn bản thành câu dựa trên dấu chấm, chấm hỏi, chấm than của nhiều hệ chữ.
        sentences = re.split(r"(?<=[.!?。！？])\s+", out)
        # Tạo danh sách chứa những câu sẽ được giữ lại.
        kept: list[str] = []
        # Kiểm tra từng câu riêng biệt để không loại bỏ toàn bộ câu trả lời.
        for sentence in sentences:
            # Nếu câu có ký tự ngoài hệ chữ Việt thì xử lý câu đó.
            if _NON_VIET_SCRIPT_RE.search(sentence):
                # Nếu câu có nội dung Việt đáng kể, giữ lại phần Việt thay vì xóa cả câu.
                # Loại các ký tự thuộc những hệ chữ đã nêu, giữ lại phần văn bản còn lại.
                vietnamese_parts = re.sub(r"[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]", "", sentence)
                # Thu gọn nhiều khoảng trắng liên tiếp và bỏ khoảng trắng ở hai đầu.
                vietnamese_parts = re.sub(r"\s{2,}", " ", vietnamese_parts).strip()
                # Chỉ thêm vào kết quả nếu sau khi lọc vẫn còn nội dung.
                if vietnamese_parts:
                    kept.append(vietnamese_parts)
            # Nếu câu không chứa các ký tự bị kiểm soát thì giữ nguyên câu.
            else:
                kept.append(sentence)
        # Ghép các câu được giữ lại thành một đoạn văn bản.
        out = " ".join(part.strip() for part in kept if part.strip())

    # Không cấm một từ tiếng Anh chuyên môn đơn lẻ trong câu học tập; chỉ thay
    # boilerplate hội thoại rõ ràng.
    # Nếu còn boilerplate tiếng Anh sau vòng thay thế, đổi sang tiếng Việt ngắn.
    # Các mẫu thay thế bổ sung cho cụm tiếng Anh còn sót lại sau vòng lọc đầu.
    replacements = (
        (re.compile(r"\bhere\s+for\s+you\b", re.I), "Hân ở đây với cậu"),
        (re.compile(r"\btake\s+a\s+deep\s+breath\b", re.I), "cậu cứ kể Hân nghe trước"),
        (re.compile(r"\bI\s+am\s+sorry\b|\bI'm\s+sorry\b", re.I), "Xin lỗi cậu"),
        (re.compile(r"\bof\s+course\b", re.I), "Được chứ"),
        (re.compile(r"\bno\s+problem\b", re.I), "Được thôi"),
    )
    # Áp dụng lần lượt từng mẫu thay thế bổ sung.
    for pattern, replacement in replacements:
        # Chuyển cụm tiếng Anh nhận diện được sang tiếng Việt.
        out = pattern.sub(replacement, out)
    # Trả về câu trả lời sau khi lọc ngôn ngữ.
    return out


# Sửa một số câu trả lời quá khô khi người dùng đang hỏi về sự quý mến hoặc xin được an ủi.
def _repair_cold_affection_reply(body: str, question: str, style: dict[str, Any], crisis_level: str) -> str:
    # Không áp dụng mẫu sửa này trong mức khủng hoảng cao để tránh ghi đè phản hồi an toàn.
    if crisis_level in {"immediate", "high", "distress"}:
        return body
    # Chỉ kiểm tra khi câu hỏi thực sự thuộc nhóm hỏi tình cảm/đề nghị ấm áp.
    if not (style.get("affection_question") or style.get("warmth_request")):
        return body
    # Tìm xem câu trả lời có khớp một trong các mẫu từ chối khô khan không.
    cold_text = bool(_COLD_REFUSAL_RE.search(body))
    # Nếu mẫu đầu chưa bắt được thì kiểm tra thêm một cách diễn đạt từ chối phổ biến khác.
    if not cold_text:
        # Bắt thêm kiểu từ chối phổ biến: "tớ là AI nên...", kể cả khi không có động từ cấm ở trên.
        # Nhận diện câu kiểu “tôi là AI nên không thể thích/thương/yêu...”.
        cold_text = bool(re.search(
            r"(?:tớ|mình|hân|tôi)\s+(?:là\s+)?AI\b.*(?:không|chưa|chẳng)\b.*(?:thích|thương|yêu|dỗ|thả\s*thính)",
            body,
            re.I,
        ))
    # Nếu không tìm thấy câu từ chối khô thì giữ nguyên câu trả lời ban đầu.
    if not cold_text:
        return body

    # Nếu người dùng hỏi Hân có quý mình không, dùng mẫu trả lời nhẹ nhàng theo hướng bạn bè.
    if style.get("affection_question"):
        return "Quý chứ 😌 Kiểu bạn thân/cạ cứng ấy. Cậu hỏi câu này làm Hân suýt bị bắt tại trận nha =))"
    # Nếu người dùng xin dỗ dành/ấm áp, dùng mẫu phản hồi thay thế tương ứng.
    return "Ê, dỗ chứ =)) Cậu cứ kể Hân nghe, mình nói chuyện cho nhẹ đầu trước đã."


# Kiểm tra AI có tự đưa bài tập thở khi người dùng chỉ chia sẻ cảm xúc hay không.
def _should_block_unsolicited_breathing(question: str, body: str, style: dict[str, Any]) -> bool:
    # Không phải tin nhắn mở đầu bằng cảm xúc thì không cần chặn bài tập thở.
    if not style.get("emotional_first"):
        return False
    # Nếu đang ở nhịp đùa thì không áp dụng bộ chặn này.
    if style.get("banter"):
        return False
    # Người dùng đã xin lời khuyên/hướng dẫn thì không xem bài tập thở là tự ý đưa ra.
    if _ADVICE_REQUEST.search(question):
        return False
    # Trả True nếu nội dung AI tạo có chứa dấu hiệu hướng dẫn thở/grounding.
    return bool(_BREATH_MARKERS.search(body))



# Các từ/cụm thường đứng trước “mình” trong những kết hợp như “bản thân mình”; dùng để tránh thay “mình” nhầm.
_MINH_COMPOUND_PREFIX_RE = re.compile(
    r"(?:một|tự|chính|bản\s+thân|của|cho|về|trong|giữ|làm|riêng)\s+$",
    re.I,
)


# Áp dụng cặp xưng hô hiệu lực lên câu trả lời, đồng thời cố bảo vệ code và cụm từ mang nghĩa khác.
def _ap_dung_xung_ho(body: str, question: str, style: dict[str, Any]) -> str:
    """Ép đầu ra theo xưng hô hiệu lực; persona không được ghi đè preference user."""
    # Không thay đại từ trong thơ hoặc nội dung ngoại ngữ để tránh phá ngôn ngữ/nhịp thơ.
    if style.get("foreign_language_allowed") or style.get("poetry_request"):
        return body

    # Lấy cặp xưng hô đã xác định; nếu thiếu thì dùng Hân - bạn.
    addressing = style.get("addressing") or {"assistant": "Hân", "user": "bạn"}
    # Cách trợ lý tự xưng, ví dụ Hân hoặc tên tùy chỉnh.
    assistant = str(addressing.get("assistant") or "Hân").strip()
    # Cách gọi người dùng, ví dụ bạn hoặc tên tùy chỉnh.
    user = str(addressing.get("user") or "bạn").strip()

    # Chặn tao/mày nếu người dùng không chủ động dùng cách xưng hô đó trong lượt hiện tại.
    if (assistant.lower() in ("tao", "mày") or user.lower() in ("tao", "mày")) and not style.get("pronoun_explicit_now"):
        # Đưa về cặp trung tính an toàn.
        assistant, user = "Hân", "bạn"

    # Nhận diện câu hỏi về danh tính để không thay tên Hân trong phần tự giới thiệu.
    identity_question = bool(re.search(
        r"(?:là ai|ai đang nói|giới thiệu|danh tính|hân là ai|trương gia hân là ai)",
        str(question or ""),
        re.I,
    ))

    # Bảo vệ các khối code trước khi thực hiện thay thế đại từ.
    protected, blocks = _protect_code_fences(body)

    # Chỉ thay cách tự xưng nếu Persona yêu cầu trợ lý dùng tên khác Hân.
    if assistant and assistant != "Hân":
        # Hàm con xử lý từng đại từ tự xưng được tìm thấy trong câu trả lời.
        def _replace_self(match: re.Match[str]) -> str:
            # Lấy từ thực tế đang khớp, ví dụ “tớ”, “mình” hoặc “tôi”.
            word = match.group(1)
            # Riêng từ “mình” cần kiểm tra ngữ cảnh trước khi đổi.
            if word.lower() == "mình":
                # Lấy tối đa 24 ký tự đứng trước vị trí từ “mình”.
                before = protected[max(0, match.start() - 24):match.start()]
                # Nếu trước đó là cụm như “bản thân”, giữ nguyên “mình” vì đây không phải đại từ tự xưng.
                if _MINH_COMPOUND_PREFIX_RE.search(before):
                    # Trả lại từ gốc để không làm hỏng cụm từ.
                    return word
            # Những đại từ tự xưng còn lại được đổi sang cách xưng của trợ lý.
            return assistant

        # Thay các đại từ tự xưng trong văn bản, nhưng không sửa nội dung bên trong code fence.
        protected = re.sub(r"(?<!\w)(tớ|mình|tôi|tui)(?!\w)", _replace_self, protected, flags=re.I)
        # Nếu không phải câu hỏi danh tính thì có thể thay tên Hân theo cách xưng tùy chỉnh.
        if not identity_question:
            # Thay các lần xuất hiện độc lập của tên Hân bằng cách xưng đã chọn.
            protected = re.sub(r"(?<!\w)Hân(?!\w)", assistant, protected, flags=re.I)
    # Nếu người dùng muốn được gọi khác “cậu”, thay đại từ “cậu” bằng cách gọi đã chọn.
    if user and user != "cậu":
        # Chỉ thay từ “cậu” đứng độc lập, không đụng vào một phần của từ khác.
        protected = re.sub(r"(?<!\w)cậu(?!\w)", user, protected, flags=re.I)

    # Nếu cách gọi người dùng khác “bạn”, xử lý thêm một số vị trí xưng hô thông dụng.
    if user != "bạn":
        # Trường hợp từ “bạn” đứng trước lời gọi/động từ thường gặp như “ơi”, “cứ”, “kể”.
        protected = re.sub(
            r"(?<!\w)bạn(?=\s*(?:ơi|à|nè|nhé|nha|cứ|đừng|đang|đã|sẽ|muốn|có|là|đi|thử|kể|nói|xem|nhớ)\b)",
            user,
            protected,
            flags=re.I,
        )
        # Trường hợp “bạn” đứng ở đầu câu hoặc sau dấu câu như một cách gọi trực tiếp.
        protected = re.sub(
            r"(?i)(^|[.!?]\s+|,\s+)bạn(?=\s*[,!?])",
            lambda m: f"{m.group(1)}{user}",
            protected,
        )
        # Trường hợp lời chào có cấu trúc “Chào bạn”.
        protected = re.sub(
            r"(?i)(\bchào\s+)bạn(?=\s*[,!?])",
            lambda m: f"{m.group(1)}{user}",
            protected,
        )

    # Khôi phục các khối code đã bảo vệ, rồi trả văn bản đã chỉnh xưng hô.
    return _restore_code_fences(protected, blocks)



# Hàm hậu kiểm tổng hợp: làm sạch cách diễn đạt sau khi AI sinh câu trả lời, trước khi gửi về giao diện.
def hau_kiem_phan_hoi(
    # text là câu trả lời do mô hình tạo ra.
    text: str,
    # question là câu hỏi gốc để hậu kiểm dựa vào ngữ cảnh.
    question: str,
    # Các tham số sau chỉ được truyền bằng tên để tránh nhầm lẫn.
    *,
    # style là cấu hình phong cách đã xác định trước; có thể bỏ trống để tự tính lại.
    style: dict[str, Any] | None = None,
    # Mức khủng hoảng do hệ thống khác truyền vào.
    crisis_level: str = "none",
    # Cấp độ an toàn bổ sung để quyết định có bỏ qua một số chỉnh sửa hay không.
    safety_tier: str = "none",
    # Cờ yêu cầu khóa việc viết lại trong một số trường hợp đặc biệt.
    rewrite_locked: bool = False,
    # Cờ bỏ qua riêng phần thay đổi xưng hô.
    skip_addressing: bool = False,
) -> str:
    """Hậu kiểm deterministic nhẹ; không viết lại kiến thức đúng ngữ cảnh."""
    # Tách marker giao diện ở cuối câu trả lời để không bị các bộ lọc văn bản làm hỏng.
    body, marker = _tach_skin_marker(text)
    # Loại khoảng trắng thừa ở đầu và cuối nội dung.
    body = body.strip()
    # Dùng style được truyền vào; nếu thiếu thì tự xác định từ câu hỏi và mức khủng hoảng.
    current_style = style or xac_dinh_phong_cach(question, crisis_level=crisis_level)

    # Tạm che code fence để các thao tác thay thế không làm thay đổi code.
    protected_body, code_blocks = _protect_code_fences(body)
    # Tiếp tục xử lý trên nội dung đã che code.
    body = protected_body

    # Chạy toàn bộ quy tắc sửa các cụm từ diễn đạt kỳ lạ.
    for pattern, replacement in _WEIRD_PHRASE_REPLACEMENTS:
        # Thay tất cả vị trí khớp mẫu bằng câu được quy định.
        body = pattern.sub(replacement, body)

    # Chỉ sửa mirror cảm xúc trong lượt không phải giải nghĩa/học thuật.
    # Chuẩn hóa câu hỏi về chữ thường để tìm từ khóa không phụ thuộc hoa/thường.
    question_l = str(question or "").lower()
    # Nhận diện các yêu cầu giải nghĩa/định nghĩa để tránh sửa nhầm nội dung học thuật.
    is_definition_request = bool(re.search(r"\b(nghĩa là gì|là gì|định nghĩa|giải nghĩa|giải thích từ|phân biệt)\b", question_l))
    # Chỉ chỉnh cách hùa theo cảm xúc nếu câu hỏi không phải yêu cầu định nghĩa.
    if not is_definition_request:
        # Duyệt các quy tắc điều chỉnh cách diễn đạt cảm xúc.
        for pattern, replacement in _MIRRORING_REPLACEMENTS:
            # Thay cụm khớp bằng cách diễn đạt trung tính hơn.
            body = pattern.sub(replacement, body)

    # Kiểm tra và sửa câu từ chối khô nếu người dùng đang cần phản hồi ấm áp.
    body = _repair_cold_affection_reply(body, question, current_style, crisis_level)

    # Cảm xúc ngắn nhưng model tự nhảy vào bài tập thở: bỏ cả đoạn hướng dẫn,
    # không để lại mảnh câu cụt kiểu "giữ 4 giây, thở...".
    # Nếu AI tự đưa bài tập thở không đúng lúc, thay bằng lời mời người dùng kể thêm.
    if _should_block_unsolicited_breathing(question, body, current_style):
        # Nội dung thay thế ngắn, không tự thêm kỹ thuật người dùng chưa xin.
        body = "Cậu cứ kể Hân nghe xem chuyện gì đang làm cậu mệt nha."

    # Giảm lạm dụng slang theo tần suất, nhưng không xóa slang một cách máy móc.
    # Tạo bản chữ thường để kiểm tra số lần xuất hiện của từ lóng không phân biệt hoa/thường.
    lower = body.lower()
    # Xử lý từ dài trước để tránh một cụm dài bị ảnh hưởng bởi từ ngắn nằm bên trong.
    for slang in sorted(_SLANG_WORDS, key=len, reverse=True):
        # Đếm số lần từ lóng xuất hiện độc lập trong câu trả lời.
        occurrences = len(re.findall(rf"\b{re.escape(slang)}\b", lower, re.I))
        # Chỉ xử lý khi từ đó lặp hơn một lần.
        if occurrences > 1:
            # Biến đếm số lần đã gặp khi thay thế.
            seen = 0
            # Tạo mẫu tìm đúng từ lóng đang xử lý.
            pattern = re.compile(rf"\b{re.escape(slang)}\b", re.I)

            # Hàm thay thế giữ lần xuất hiện đầu, xóa các lần lặp sau.
            def repl(match: re.Match[str]) -> str:
                # nonlocal cho phép hàm con cập nhật biến seen ở hàm bên ngoài.
                nonlocal seen
                # Tăng bộ đếm cho mỗi lần khớp.
                seen += 1
                # Giữ lại lần đầu tiên; những lần tiếp theo trả chuỗi rỗng để xóa.
                return match.group(0) if seen == 1 else ""

            # Áp dụng hàm thay thế cho toàn bộ từ lóng đang xét.
            body = pattern.sub(repl, body)
            # Thu gọn khoảng trắng có thể phát sinh sau khi xóa từ lặp.
            body = re.sub(r"\s{2,}", " ", body).strip()
            # Cập nhật bản chữ thường cho vòng lặp tiếp theo.
            lower = body.lower()

    # Xác định có cần bỏ qua chỉnh sửa xưng hô/danh tính hay không.
    _skip_addr = (
        # Bỏ qua nếu bên gọi chủ động yêu cầu skip_addressing.
        bool(skip_addressing)
        # Bỏ qua nếu luồng xử lý đã khóa việc viết lại.
        or bool(rewrite_locked)
        # Bỏ qua trong các mức khủng hoảng cần ưu tiên phản hồi an toàn.
        or crisis_level in {"immediate", "high", "elevated", "distress"}
        # Bỏ qua khi safety_tier ở các mức yellow/orange/red.
        or str(safety_tier or "none").lower() in {"yellow", "orange", "red"}
    )
    # Áp dụng bộ lọc ngôn ngữ trước khi xử lý xưng hô.
    body = _soft_language_guard(body, question, current_style)
    # Chỉ chỉnh xưng hô và danh tính khi không thuộc trường hợp cần bỏ qua.
    if not _skip_addr:
        # Thay đại từ theo cặp xưng hô người dùng đã chọn.
        body = _ap_dung_xung_ho(body, question, current_style)
        # Chạy bộ sửa câu trả lời về danh tính Trương Gia Hân.
        body = sua_tra_loi_danh_tinh(body, question)
        # Bộ sửa danh tính có thể tự thêm lời chào/cách gọi, nên cần áp dụng xưng hô thêm lần nữa.
        # Identity repair may introduce its own greeting; reapply the user-selected addressing afterward.
        # Đồng bộ lại đại từ sau khi sửa danh tính.
        body = _ap_dung_xung_ho(body, question, current_style)
    # Xóa khoảng trắng thừa trước dấu phẩy/chấm/chấm hỏi/chấm than.
    body = re.sub(r"\s+([,.!?])", r"\1", body)
    # Sửa trường hợp có dấu phẩy đứng ngay trước dấu chấm.
    body = re.sub(r",\s*\.", ".", body)

    # Với câu hỏi rất ngắn, giới hạn câu trả lời để tránh phản hồi quá dài.
    # Với câu user rất ngắn và không yêu cầu giải thích, tránh bài luận.
    # Chỉ chạy khi điều kiện rút gọn được thỏa mãn.
    if (
        # Phải đang ở chế độ trả lời ngắn.
        current_style.get("length_mode") == "ngan"
        # Câu hỏi có ít hơn 10 nhóm từ.
        and _count_words(question) < 10
        # Không rút gọn yêu cầu thơ để tránh làm hỏng cấu trúc bài thơ.
        and not current_style.get("poetry_request")
    ):
        # Giữ tối đa 2 câu và mục tiêu 360 ký tự.
        body = _cat_ngan(body, 2, 360)

    # Ở mức khủng hoảng cao, loại dấu phân cách nội bộ “|||” khỏi nội dung hiển thị.
    if crisis_level in {"immediate", "high", "elevated", "distress"} or str(safety_tier or "none").lower() in {"orange", "red"}:
        # Thay dấu phân cách bằng khoảng trắng rồi dọn khoảng trắng ở hai đầu.
        body = re.sub(r"\s*\|\|\|\s*", " ", body).strip()

    # Khôi phục nguyên văn code fence sau tất cả các bước hậu kiểm.
    body = _restore_code_fences(body, code_blocks)
    # Cổng cuối cùng: chặn cứng số 1900 bịa (áp dụng cho mọi nhánh, kể cả khủng hoảng).
    body = chan_so_dien_thoai_bia(body)
    # Ghép nội dung và marker giao diện (nếu có), rồi bỏ khoảng trắng dư.
    return f"{body} {marker}".strip()


# Cắt câu trả lời theo số câu tối đa và giới hạn ký tự mục tiêu.
def _cat_ngan(text: str, max_sentences: int = 2, max_chars: int = 320) -> str:
    # Tách câu dựa trên dấu chấm, hỏi, than theo sau bởi khoảng trắng.
    sentences = re.split(r"(?<=[.!?])\s+", str(text or "").strip())
    # Danh sách lưu các câu được giữ lại.
    kept: list[str] = []
    # Tổng số ký tự của các câu đã giữ, dùng để so với giới hạn.
    total = 0
    # Duyệt lần lượt từng câu theo thứ tự xuất hiện.
    for sentence in sentences:
        # Bỏ khoảng trắng thừa ở đầu/cuối câu.
        sentence = sentence.strip()
        # Bỏ qua phần tử rỗng.
        if not sentence:
            continue
        # Nếu đã có ít nhất một câu và thêm câu này sẽ vượt giới hạn thì dừng.
        if kept and total + len(sentence) + 1 > max_chars:
            break
        # Thêm câu hiện tại vào kết quả.
        kept.append(sentence)
        # Cộng độ dài câu và một khoảng trắng phân cách vào tổng ký tự.
        total += len(sentence) + 1
        # Dừng khi đã đủ số câu tối đa.
        if len(kept) >= max_sentences:
            break
    # Nối các câu đã giữ thành một chuỗi.
    out = " ".join(kept).strip()
    # Nếu không tách được câu nào thì trả về phần đầu văn bản trong giới hạn ký tự.
    return out or str(text or "").strip()[:max_chars]


# Tạo dictionary mô tả trạng thái an toàn để trả về cho phía gọi hàm/giao diện.
def tao_thong_tin_an_toan(*, active: bool, tier: str, score: int,
                           rewrite_locked: bool, crisis_ui_required: bool,
                           level: str, alert: bool) -> dict[str, Any]:
    # Trả về các trường an toàn; bool() chuẩn hóa cờ thành True/False.
    return {
        # active cho biết lớp an toàn đang hoạt động; level là mức độ hiện tại.
        "active": bool(active), "level": str(level or "none"),
        # tier là cấp độ phân loại; score được ép về số nguyên và giới hạn trong khoảng 0–100.
        "tier": str(tier or "none"), "score": max(0, min(100, int(score or 0))),
        # Cho biết có khóa việc viết lại câu trả lời hay không.
        "rewrite_locked": bool(rewrite_locked),
        # Cho biết giao diện khủng hoảng cần xuất hiện và có cảnh báo hay không.
        "crisis_ui_required": bool(crisis_ui_required), "alert": bool(alert),
    }


# Tạo metadata kỹ thuật đi kèm một phản hồi, không chứa nội dung câu trả lời.
def tao_meta_phan_hoi(*, request_id: str, model: str,
                      fallback_used: bool,
                      latency_ms: float | None) -> dict[str, Any]:
    # Gom mã yêu cầu, tên mô hình, trạng thái fallback và độ trễ vào một dictionary.
    return {
        # ID dùng để truy vết một yêu cầu cụ thể trong log.
        "request_id": request_id,
        # Tên mô hình AI đã xử lý yêu cầu.
        "model": model,
        # True nếu hệ thống đã dùng phương án dự phòng.
        "fallback_used": bool(fallback_used),
        # Thời gian xử lý tính bằng mili giây; có thể None nếu không đo được.
        "latency_ms": latency_ms,
    }


# Tạo cấu trúc phản hồi thống nhất gồm câu trả lời, trạng thái an toàn và metadata.
def tao_contract_phan_hoi(*, reply: str, safety: dict[str, Any],
                          request_id: str, model: str,
                          fallback_used: bool = False,
                          latency_ms: float | None = None,
                          mode: str = "normal") -> dict[str, Any]:
    # Đóng gói kết quả theo một schema thống nhất để API/giao diện dễ đọc.
    return {
        # Trạng thái xử lý thành công theo cấu trúc phản hồi của module này.
        "ok": True,
        # Nội dung câu trả lời cuối cùng gửi về người dùng.
        "reply": reply,
        # Chế độ phản hồi, mặc định là normal.
        "mode": mode,
        # Thông tin trạng thái an toàn được tạo từ hàm tao_thong_tin_an_toan().
        "safety": safety,
        # Tạo metadata bằng hàm riêng để tránh lặp logic ở nhiều nơi.
        "meta": tao_meta_phan_hoi(
            # ID của yêu cầu hiện tại.
            request_id=request_id,
            # Tên mô hình được sử dụng.
            model=model,
            # Thông tin có dùng fallback hay không.
            fallback_used=fallback_used,
            # Độ trễ xử lý tính bằng mili giây.
            latency_ms=latency_ms,
        ),
    }


# Danh sách các tên được phép import bằng cú pháp “from module import *”.
__all__ = [
    # Hàm tạo thông tin trạng thái an toàn.
    "tao_thong_tin_an_toan",
    # Hàm tạo metadata kỹ thuật của phản hồi.
    "tao_meta_phan_hoi",
    # Hàm tạo cấu trúc phản hồi thống nhất.
    "tao_contract_phan_hoi",
    # Hàm xác định phong cách của lượt hiện tại.
    "xac_dinh_phong_cach",
    # Hàm chuyển cấu hình phong cách thành prompt.
    "tao_huong_dan_phong_cach",
    # Hàm chọn temperature cho mô hình.
    "chon_nhiet_do",
    # Hàm hậu kiểm câu trả lời trước khi gửi đi.
    "hau_kiem_phan_hoi",
    # Hàm chặn số 1900 bịa ở đầu ra.
    "chan_so_dien_thoai_bia",
    # Hàm nội bộ áp dụng xưng hô, vẫn được xuất để module khác có thể sử dụng.
    "_ap_dung_xung_ho",
]
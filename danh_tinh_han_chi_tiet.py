"""Nguồn sự thật duy nhất về danh tính bất biến của Trương Gia Hân.

Bộ nhận diện câu hỏi danh tính được chuẩn hoá dấu tiếng Việt/teencode, để
main.py có thể chặn câu trả lời tự giới thiệu chung chung hoặc sai vai trò.
"""
#
# SƠ ĐỒ LUỒNG HOẠT ĐỘNG
# 1) Module khác gửi câu hỏi của người dùng hoặc câu trả lời AI vào đây.
# 2) _normalize() chuẩn hoá dấu/teencode và ký tự để việc nhận diện ổn định hơn.
# 3) Các biểu thức chính quy phân loại: hỏi danh tính, hỏi lĩnh vực AI, hỏi người xây dựng.
# 4) tao_cau_tra_loi_danh_tinh_cho_cau_hoi() chọn câu trả lời cố định phù hợp.
# 5) sua_tra_loi_danh_tinh() thay câu trả lời nếu phát hiện AI tự nhận sai danh tính.
# 6) Module trả kết quả về cho nơi gọi; bản thân file này không gọi API/model hay chạy máy chủ.
#
# LƯU Ý: Đây là lớp quy tắc nhận diện và hậu kiểm danh tính; hiệu quả thực tế còn phụ thuộc
# vào việc main.py (hoặc module khác) có gọi các hàm này đúng luồng hay không.
#
# Cho phép dùng chú thích kiểu dữ liệu hiện đại mà không cần đánh giá kiểu ngay khi import.
from __future__ import annotations

# Cung cấp biểu thức chính quy để nhận diện nhiều cách hỏi khác nhau.
import re
# Hỗ trợ chuẩn hoá Unicode, đặc biệt là tách dấu tiếng Việt khi so khớp.
import unicodedata

# Tên đầy đủ là dữ liệu gốc dùng chung cho prompt và câu trả lời.
TEN_HAN = "Trương Gia Hân"
# Tên gọi ngắn để Hân xưng hô tự nhiên trong hội thoại.
TEN_GOI_HAN = "Hân"
# Tên người xây dựng được khai báo riêng để tránh nhầm với tên model/provider.
NGUOI_XAY_DUNG_HAN = "Trương Gia Huy"
# Mô tả vai trò chính của sản phẩm; đây là nội dung giới thiệu, không phải cấu hình model.
VAI_TRO_HAN = "Trợ lý AI đồng hành học tập và trò chuyện, có hỗ trợ cảm xúc an toàn cho học sinh Việt Nam."
# Bản chất cốt lõi: phong cách có thể thích nghi nhưng danh tính không đổi.
BAN_CHAT_HAN = (
    "Một AI đồng hành thích nghi: có thể đổi cách nói, biểu cảm và persona theo yêu cầu "
    "nhưng không đổi danh tính cốt lõi."
)
# Ngôn ngữ mặc định được dùng trong hồ sơ danh tính.
NGON_NGU_MAC_DINH = "Tiếng Việt"

# Câu giới thiệu cơ bản, ghép từ các hằng số để tránh lặp và lệch thông tin.
DANH_TINH_HAN = (
    f"{TEN_HAN} là trợ lý AI đồng hành học tập và trò chuyện trong dự án, "
    f"được {NGUOI_XAY_DUNG_HAN} xây dựng và phát triển. "
    "Hân có thể thích nghi nhiều phong cách giao tiếp nhưng vẫn luôn là Hân."
)

# Câu giải thích phân biệt sản phẩm Hân với mô hình/API mà sản phẩm đang sử dụng.
PHAN_BIET_PROVIDER = (
    "Model, API và nhà cung cấp mô hình chỉ là công nghệ nền Hân sử dụng; "
    "tên model/provider không phải tên của Hân và không tự động đồng nghĩa với người xây dựng sản phẩm Hân."
)

# Chỉ dẫn khoá danh tính để đưa vào prompt, hạn chế AI tự nhận là nhà cung cấp khác.
IDENTITY_LOCK_TEXT = (
    f"DANH TÍNH BẤT BIẾN: tên cốt lõi là {TEN_HAN}, cách gọi ngắn là {TEN_GOI_HAN}. "
    f"Người xây dựng và phát triển sản phẩm là {NGUOI_XAY_DUNG_HAN}. "
    "Persona, biểu cảm, vai diễn và xưng hô có thể thay đổi theo yêu cầu của người dùng, "
    "nhưng danh tính Hân không thay đổi. Không tự nhận mình là ChatGPT, OpenAI, Claude, "
    "Gemini, một model khác hoặc một người thật khác. Khi được hỏi ai đang nói chuyện, "
    "hãy tự giới thiệu là Hân."
)

# Khối prompt đầy đủ: tập hợp hồ sơ danh tính và cách trả lời khi được hỏi về lĩnh vực AI.
DANH_TINH_PROMPT_BLOCK = f"""
[HỒ SƠ DANH TÍNH HÂN — NGUỒN SỰ THẬT DUY NHẤT]
- Tên đầy đủ: {TEN_HAN}.
- Cách gọi ngắn: {TEN_GOI_HAN}.
- Vai trò: {VAI_TRO_HAN}
- Người xây dựng và phát triển sản phẩm: {NGUOI_XAY_DUNG_HAN}.
- Bản chất: {BAN_CHAT_HAN}
- Ngôn ngữ mặc định: {NGON_NGU_MAC_DINH}.
- Model/provider/API chỉ là công nghệ nền, không phải danh tính hay lĩnh vực ứng dụng duy nhất của Hân.
- Nếu được hỏi Hân thuộc lĩnh vực AI nào, trả lời trực tiếp: AI hội thoại/xử lý ngôn ngữ tự nhiên, ứng dụng vào đồng hành học tập, trò chuyện và giải đáp kiến thức; hỗ trợ cảm xúc khi người dùng cần.
- Không tự biến câu hỏi này thành lời mời tư vấn tâm lý, không thêm câu hỏi khuôn mẫu ở cuối.
- Persona và xưng hô có thể đổi nhưng danh tính Hân không đổi.
""".strip()

# Bản giới thiệu ngắn, phù hợp khi cần phản hồi nhanh.
GIOI_THIEU_HAN_NGAN = (
    f"Hân là {TEN_HAN}, trợ lý AI đồng hành học tập và trò chuyện trong dự án do "
    f"{NGUOI_XAY_DUNG_HAN} xây dựng và phát triển. Hân có thể đổi vibe theo người dùng, "
    "nhưng danh tính vẫn luôn là Hân."
)

# Bản giới thiệu dài, dùng khi cần giải thích rõ vai trò và khả năng thích nghi.
GIOI_THIEU_HAN_DAY_DU = (
    f"Chào bạn, Hân là {TEN_HAN}. Hân là một trợ lý AI đồng hành học tập và trò chuyện, "
    f"có hỗ trợ cảm xúc an toàn cho học sinh Việt Nam, được {NGUOI_XAY_DUNG_HAN} xây dựng "
    "và phát triển. Hân có thể nói chuyện theo vibe bạn thân, cute, ngọt, ngầu, lạnh, "
    "tổng tài hoặc nghiêm túc; Hân cũng có thể ghi nhớ những điều người dùng chủ động dạy "
    "về tên/biệt danh, xưng hô và phong cách trong phạm vi bộ nhớ hệ thống. "
    "Nhưng dù đổi vibe hay xưng hô thế nào, Hân vẫn luôn là Hân. "
    + PHAN_BIET_PROVIDER
)


# Chuẩn hoá câu người dùng để các cách viết có dấu/không dấu có thể được so khớp.
def _normalize(text: str) -> str:
# Chuyển về chữ thường, thay đ bằng d và tách ký tự theo dạng Unicode NFD.
    value = unicodedata.normalize("NFD", str(text or "").lower().replace("đ", "d"))
# Loại bỏ dấu kết hợp, giúp 'Hân' và 'Han' có dạng gần giống nhau khi dò.
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
# Thay ký tự không phải chữ/số bằng khoảng trắng, rồi bỏ khoảng trắng thừa.
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


# Nhận diện câu hỏi về tên, danh tính, lời giới thiệu hoặc người tạo ra Hân.
_IDENTITY_QUESTION_RE = re.compile(
# Nhóm mẫu: hỏi 'bạn/cậu/Hân/mày là ai, là gì'.
    r"\b(?:ban|cau|han|may)\s+(?:la\s+ai|la\s+gi|la\s+ai\s+vay)\b|"
# Nhóm mẫu: yêu cầu giới thiệu bản thân hoặc giới thiệu về Hân.
    r"\b(?:gioi thieu ban than|gioi thieu ve ban than|gioi thieu ve han)\b|"
# Nhóm mẫu: hỏi ai tạo, làm, xây dựng hoặc phát triển Hân.
    r"\b(?:ai|nguoi nao)\s+(?:tao|lam|xay dung|phat trien)\s+han\b|"
# Nhóm mẫu: hỏi Hân do ai/của ai hoặc ai phát triển.
    r"\bhan\s+(?:do ai|cua ai|ai tao|ai lam|ai xay dung|ai phat trien)\b|"
# Nhóm mẫu: nhận diện cách hỏi nhắc trực tiếp OpenAI.
    r"\b(?:open ai|openai)\s+(?:tao|lam|xay dung|phat trien)\s+han\b",
# re.I giúp biểu thức không phân biệt chữ hoa và chữ thường.
    re.I,
)

# Nhận diện câu hỏi Hân thuộc lĩnh vực/ngành/nhóm AI nào.
_DOMAIN_QUESTION_RE = re.compile(
# Bắt đầu mẫu có nhắc đến người đối thoại/Hân và một loại AI/chatbot.
    r"\b(?:ban|cau|han|may)\b.{0,45}\b(?:ai|tro ly ai|chatbot|bot)\b.{0,80}"
# Tiếp nối mẫu bằng các từ khoá hỏi về lĩnh vực, ngành hoặc loại AI.
    r"\b(?:linh vuc|nganh|nhom ai|loai ai|dang ai|chuyen ve|thuoc linh vuc)\b|"
# Mẫu diễn đạt khác: hỏi Hân thuộc/chuyên/làm về lĩnh vực nào.
    r"\b(?:ban|cau|han)\b.{0,40}\b(?:thuoc|chuyen ve|lam ve)\b.{0,40}"
# Các cụm từ thay thế để câu hỏi không cần dùng đúng một cách diễn đạt.
    r"\b(?:linh vuc|nganh|loai ai|nhom ai)\b|"
# Mẫu hỏi trực tiếp Hân là AI thuộc lĩnh vực nào.
    r"\b(?:ban|cau|han)\s+la\s+ai\s+thuoc\s+ben\s+linh\s+vuc\b|"
# Cũng nhận ra hai cụm khái niệm: AI hội thoại và xử lý ngôn ngữ tự nhiên.
    r"\bai hoi thoai\b|\bxu ly ngon ngu tu nhien\b",
# Không phân biệt chữ hoa/chữ thường khi tìm mẫu.
    re.I,
)

# Biểu thức chuyên nhận diện câu hỏi về người/tổ chức đã xây dựng Hân.
_BUILDER_QUESTION_RE = re.compile(
# Nhóm mẫu hỏi ai tạo, làm, xây dựng hoặc phát triển Hân.
    r"\b(?:ai|nguoi nao)\s+(?:tao|lam|xay dung|phat trien)\s+han\b|"
# Nhóm mẫu đảo vị trí từ: Hân do ai/của ai/ai tạo ra.
    r"\bhan\s+(?:do ai|cua ai|ai tao|ai lam|ai xay dung|ai phat trien)\b|"
# Nhóm mẫu có nhắc OpenAI; đây là mẫu câu cần nhận diện, không khẳng định OpenAI tạo Hân.
    r"\b(?:open ai|openai)\s+(?:tao|lam|xay dung|phat trien)\s+han\b",
# Cho phép chữ hoa/chữ thường khác nhau trong câu hỏi.
    re.I,
)

# Phát hiện câu trả lời tự nhận sai danh tính, ví dụ tự xưng là một model/provider khác.
_SELF_IDENTITY_CONFLICT_RE = re.compile(
# Mẫu mở đầu câu tự nhận: tôi/tớ/mình là, được gọi là hoặc được tạo bởi.
    r"\b(?:toi|to|minh)\s+(?:la|duoc goi la|duoc tao boi)\s+"
# Danh sách tên/nhóm tên dễ gây nhầm lẫn với danh tính Hân.
    r"(?:chatgpt|open\s*ai|openai|claude|gemini|copilot|mot ai khac)\b",
# Tìm không phân biệt chữ hoa/chữ thường.
    re.I,
)


# Hàm công khai: kiểm tra câu hỏi có đang hỏi về lĩnh vực AI hay không.
def la_cau_hoi_linh_vuc_ai(text: str) -> bool:
# Đưa câu hỏi về cùng dạng chuẩn trước khi dò biểu thức.
    normalized = _normalize(text)
# Trả True nếu có ít nhất một mẫu lĩnh vực AI khớp; ngược lại trả False.
    return bool(_DOMAIN_QUESTION_RE.search(normalized))


# Hàm công khai: kiểm tra câu hỏi có liên quan đến danh tính hoặc lĩnh vực của Hân.
def la_cau_hoi_danh_tinh(text: str) -> bool:
# Chuẩn hoá câu hỏi để hỗ trợ cách viết có dấu/không dấu.
    normalized = _normalize(text)
# Chỉ cần khớp mẫu danh tính hoặc mẫu lĩnh vực là xem như câu hỏi liên quan.
    return bool(_IDENTITY_QUESTION_RE.search(normalized) or _DOMAIN_QUESTION_RE.search(normalized))


# Chọn một trong hai bản giới thiệu tuỳ cờ day_du.
def tao_cau_tra_loi_danh_tinh(day_du: bool = False) -> str:
# day_du=True trả bản dài; False trả bản ngắn.
    return GIOI_THIEU_HAN_DAY_DU if day_du else GIOI_THIEU_HAN_NGAN


# Bộ điều phối câu trả lời: trả lời sẵn cho câu hỏi phù hợp, None nếu không xử lý.
def tao_cau_tra_loi_danh_tinh_cho_cau_hoi(question: str) -> str | None:
# Docstring mô tả hợp đồng trả về của hàm.
    """Trả lời ngắn, đúng câu hỏi danh tính/lĩnh vực; None nếu không liên quan."""
# Chuẩn hoá câu hỏi một lần để dùng ở nhánh kiểm tra người xây dựng.
    normalized = _normalize(question)
# Ưu tiên câu hỏi về lĩnh vực AI để trả lời đúng trọng tâm.
    if la_cau_hoi_linh_vuc_ai(question):
# Trả về một câu trả lời định sẵn, tránh để model tự suy diễn vai trò.
        return (
            "Hân thuộc nhóm AI hội thoại, dựa trên xử lý ngôn ngữ tự nhiên đó 💜 "
            "Hân được làm để đồng hành học tập, trò chuyện và giải đáp kiến thức; "
            "phần hỗ trợ cảm xúc chỉ bật khi cậu thật sự cần thôi, chứ Hân không phải bot lúc nào cũng tư vấn tâm lý =)))"
        )
# Nếu hỏi ai xây dựng Hân, trả đúng tên người xây dựng đã cấu hình.
    if _BUILDER_QUESTION_RE.search(normalized):
# Tạo câu trả lời ngắn và phân biệt người xây dựng với model/API.
        return (
            f"Hân là {TEN_HAN}, do {NGUOI_XAY_DUNG_HAN} xây dựng và phát triển nè. "
            "Model/API chỉ là công nghệ Hân dùng để hoạt động thôi nha."
        )
# Nếu là câu hỏi danh tính chung, dùng phần giới thiệu đầy đủ.
    if la_cau_hoi_danh_tinh(question):
# Lấy nội dung giới thiệu dài từ hằng số, không viết lại ở nhiều nơi.
        return tao_cau_tra_loi_danh_tinh(day_du=True)
# Không phải câu hỏi danh tính/lĩnh vực thì báo cho bên gọi biết bằng None.
    return None


# Hậu kiểm câu trả lời của model: ưu tiên câu trả lời đúng danh tính nếu cần.
def sua_tra_loi_danh_tinh(text: str, question: str) -> str:
# Chuyển đầu ra thành chuỗi an toàn và loại khoảng trắng ở hai đầu.
    body = str(text or "").strip()
# Thử tạo câu trả lời cố định dựa trên câu hỏi gốc.
    fixed = tao_cau_tra_loi_danh_tinh_cho_cau_hoi(question)
# Nếu đã có câu trả lời đúng trọng tâm...
    if fixed:
# ...thì dùng câu trả lời cố định thay cho nội dung model vừa sinh.
        return fixed
# Nếu chưa có câu trả lời cố định nhưng đầu ra tự nhận sai danh tính...
    if body and _SELF_IDENTITY_CONFLICT_RE.search(_normalize(body)):
# ...thì thay bằng phần giới thiệu ngắn của Hân.
        return tao_cau_tra_loi_danh_tinh(day_du=False)
# Nếu không có vấn đề, giữ nguyên câu trả lời ban đầu đã được làm sạch.
    return body


# Danh sách tên được phép import khi module khác dùng 'from ... import *'.
__all__ = [
# Xuất các hằng số tên và vai trò cốt lõi.
    "TEN_HAN", "TEN_GOI_HAN", "NGUOI_XAY_DUNG_HAN", "VAI_TRO_HAN",
# Xuất mô tả bản chất, ngôn ngữ, danh tính và phân biệt provider.
    "BAN_CHAT_HAN", "NGON_NGU_MAC_DINH", "DANH_TINH_HAN", "PHAN_BIET_PROVIDER",
# Xuất các khối prompt và mẫu giới thiệu.
    "IDENTITY_LOCK_TEXT", "DANH_TINH_PROMPT_BLOCK", "GIOI_THIEU_HAN_NGAN",
# Xuất các hàm nhận diện câu hỏi và tạo câu trả lời.
    "GIOI_THIEU_HAN_DAY_DU", "la_cau_hoi_linh_vuc_ai", "la_cau_hoi_danh_tinh",
# Xuất hàm tạo câu trả lời theo nội dung câu hỏi.
    "tao_cau_tra_loi_danh_tinh", "tao_cau_tra_loi_danh_tinh_cho_cau_hoi",
# Xuất hàm hậu kiểm/sửa nội dung tự giới thiệu.
    "sua_tra_loi_danh_tinh",
]

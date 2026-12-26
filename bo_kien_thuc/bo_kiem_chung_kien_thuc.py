"""Kiểm tra mức hỗ trợ của câu trả lời bởi evidence kiến thức.

Đây là hậu kiểm nhẹ, không giả vờ là fact-checker internet. Nó phân biệt:
- verified_by_source: có evidence chuẩn hỗ trợ;
- partially_supported: có bằng chứng nhưng không đủ;
- model_best_effort: không có evidence chuẩn, câu trả lời được phép dựa vào model knowledge;
- suspicious: xuất hiện số/mốc cụ thể khó tìm thấy trong evidence.
"""

# ==========================================================================
# SƠ ĐỒ HOẠT ĐỘNG
#
# ĐẦU VÀO:
#   Câu trả lời của Hân + Danh sách bằng chứng (evidence)
#                   |
#                   v
#   Kiểm tra câu trả lời có rỗng không
#                   |
#          +--------+--------+
#          |                 |
#        Rỗng             Có nội dung
#          |                 |
#          v                 v
#     Trạng thái       Lọc evidence hợp lệ
#        EMPTY               |
#                            v
#                  Lọc nguồn standard_knowledge
#                            |
#                 +----------+----------+
#                 |                     |
#             Không có              Có evidence
#                 |                     |
#                 v                     v
#          MODEL_BEST_EFFORT      So sánh từ khóa
#                                       |
#                                       v
#                              Kiểm tra số liệu,
#                              ngày tháng cụ thể
#                                       |
#                                       v
#                              Tính mức độ trùng
#                              lặp giữa hai bên
#                                       |
#                                       v
#                              Phân loại kết quả
#                          /       |          \
#                         v        v           v
#                  VERIFIED   PARTIALLY   SUSPICIOUS
#
# ĐẦU RA:
#   KnowledgeVerification gồm:
#   - status: trạng thái kiểm chứng
#   - supported: có được nguồn hỗ trợ theo tiêu chí hay không
#   - reason: lý do phân loại
#   - evidence_ids: mã bằng chứng được sử dụng
#
# LƯU Ý:
#   Đây là bộ hậu kiểm dựa trên độ trùng từ khóa và số liệu,
#   KHÔNG phải hệ thống xác minh sự thật tuyệt đối trên Internet.
# ==========================================================================

from __future__ import annotations  # Cho phép trì hoãn đánh giá type annotation, hỗ trợ khai báo kiểu linh hoạt.

from dataclasses import dataclass  # Dùng dataclass để tạo lớp lưu kết quả gọn hơn.
import re  # Dùng biểu thức chính quy để tìm từ khóa và số liệu.
from typing import Any  # Any cho phép dữ liệu evidence có nhiều kiểu giá trị khác nhau.


@dataclass(frozen=True)  # Tạo lớp dữ liệu không cho sửa thuộc tính sau khi khởi tạo, tránh vô tình đổi kết quả kiểm chứng.
class KnowledgeVerification:  # Lớp chứa kết quả đánh giá mức hỗ trợ của câu trả lời.
    status: str  # Trạng thái: verified_by_source, partially_supported, model_best_effort, suspicious hoặc empty.
    supported: bool  # True nếu đạt tiêu chí có nguồn hỗ trợ; False nếu chưa đạt.
    reason: str  # Giải thích ngắn gọn vì sao hệ thống đưa ra trạng thái này.
    evidence_ids: tuple[str, ...] = ()  # Danh sách mã bằng chứng đã dùng; mặc định rỗng nếu không có.


_NUMBER_RE = re.compile(r"(?<!\w)(?:\d+(?:[.,]\d+)?|\d{1,4}\s*(?:năm|tháng|ngày))\b", re.IGNORECASE)  # Tìm số, số thập phân và mốc năm/tháng/ngày | Lý do: dùng regex để phát hiện thông tin cụ thể dễ gây sai lệch, thay vì dò thủ công từng trường hợp.


def _tokens(text: str) -> set[str]:  # Tách văn bản thành tập từ khóa để đem ra so sánh | Lý do: dùng set để tự loại từ trùng, giúp phép tính độ giao nhau không bị một từ lặp nhiều lần làm tăng điểm.
    return {  # Trả về một tập hợp các từ đã được lọc.
        t for t in re.findall(r"[0-9A-Za-zÀ-ỹĐđ]+", str(text or "").lower())  # Tách chữ, số và chuyển tất cả về chữ thường.
        if len(t) >= 3  # Chỉ giữ từ dài từ 3 ký tự để giảm ảnh hưởng của từ quá ngắn.
    }  # Kết thúc phần tạo tập hợp từ khóa.


def verify_answer(answer: str, evidence: list[dict[str, Any]]) -> KnowledgeVerification:  # Kiểm tra câu trả lời dựa trên evidence | Lý do: chia thành các bước lọc, so sánh và phân loại để dễ kiểm tra, dễ giải thích với giám khảo.
    answer = str(answer or "").strip()  # Đưa câu trả lời về dạng chuỗi và bỏ khoảng trắng thừa.
    valid = [item for item in (evidence or []) if str(item.get("text") or "").strip()]  # Chỉ giữ bằng chứng có nội dung, bỏ mục rỗng.
    standard = [item for item in valid if item.get("source") == "standard_knowledge"]  # Chỉ lấy bằng chứng có nguồn chuẩn standard_knowledge, không trộn với nguồn khác.

    if not answer:  # Kiểm tra xem Hân có thực sự tạo ra câu trả lời hay không.
        return KnowledgeVerification("empty", False, "empty_answer")  # Không có câu trả lời nên trả trạng thái empty, chưa thể kiểm chứng.
    if not standard:  # Kiểm tra xem có bằng chứng từ kho kiến thức chuẩn hay không.
        return KnowledgeVerification(  # Tạo kết quả kiểm chứng cho trường hợp không có evidence chuẩn.
            "model_best_effort",  # Đánh dấu câu trả lời đang dựa vào kiến thức sẵn có của model.
            False,  # Chưa có nguồn chuẩn hỗ trợ nên không đánh dấu là đã được xác minh.
            "no_standard_evidence_available; answer may use model knowledge",  # Ghi rõ lý do không tìm thấy evidence chuẩn.
        )  # Kết thúc việc tạo kết quả và trả về cho nơi gọi hàm.

    answer_tokens = _tokens(answer)  # Tách câu trả lời thành tập từ khóa để so sánh.
    evidence_tokens = _tokens(" ".join(str(x.get("text") or "") for x in standard))  # Ghép nội dung evidence chuẩn rồi tách thành tập từ khóa.
    overlap = len(answer_tokens & evidence_tokens) / max(1, len(answer_tokens))  # Tính tỷ lệ từ khóa trong câu trả lời xuất hiện ở evidence | Lý do: dùng phép giao hai tập hợp để đo mức trùng từ, mẫu số tối thiểu là 1 để tránh chia cho 0.

    missing_numbers = []  # Danh sách số liệu/mốc thời gian trong câu trả lời nhưng không tìm thấy trong evidence.
    evidence_text = " ".join(str(x.get("text") or "") for x in standard).lower()  # Ghép toàn bộ nội dung evidence chuẩn và chuyển chữ thường để so sánh.
    for number in _NUMBER_RE.findall(answer):  # Quét các số liệu và mốc thời gian xuất hiện trong câu trả lời.
        if number.lower() not in evidence_text:  # Kiểm tra số liệu đó có xuất hiện trong nguồn chuẩn hay không.
            missing_numbers.append(number)  # Thêm số liệu không tìm thấy vào danh sách cần chú ý.

    evidence_ids = tuple(str(x.get("evidence_id")) for x in standard if x.get("evidence_id"))  # Lấy mã định danh của những evidence chuẩn có mã.
    if missing_numbers and overlap < 0.72:  # Nếu có số liệu thiếu căn cứ và mức trùng từ khóa còn thấp thì đánh dấu đáng nghi.
        return KnowledgeVerification(  # Tạo kết quả cảnh báo câu trả lời có thông tin cụ thể chưa được nguồn hỗ trợ.
            "suspicious",  # Trạng thái đáng nghi, cần xem xét lại nội dung.
            False,  # Chưa đủ căn cứ để đánh dấu được nguồn hỗ trợ.
            f"specific numeric/date claims not found in standard evidence: {missing_numbers[:4]}",  # Nêu tối đa 4 số liệu hoặc mốc thời gian chưa tìm thấy.
            evidence_ids,  # Trả kèm mã evidence đã được kiểm tra.
        )  # Kết thúc việc tạo kết quả và trả về cho nơi gọi hàm.
    if overlap >= 0.58:  # Nếu ít nhất 58% từ khóa của câu trả lời xuất hiện trong evidence thì đạt ngưỡng hỗ trợ.
        return KnowledgeVerification("verified_by_source", True, f"evidence_overlap={overlap:.2f}", evidence_ids)  # Trả trạng thái có nguồn hỗ trợ, kèm tỷ lệ trùng từ làm lý do.
    return KnowledgeVerification("partially_supported", False, f"evidence_overlap={overlap:.2f}", evidence_ids)  # Nếu chưa đạt ngưỡng thì đánh dấu hỗ trợ một phần, không khẳng định đã xác minh.
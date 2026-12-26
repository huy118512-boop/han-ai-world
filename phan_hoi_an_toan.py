"""Các phản hồi an toàn cố định, không phụ thuộc LLM."""
from __future__ import annotations

# Tin nhắn khẩn cấp CỐ ĐỊNH (không qua LLM), dùng khi tier "red" / level "immediate".
# - Xưng hô thống nhất "Hân" - "bạn".
# - Ghi rõ 3 số khẩn cấp tại Việt Nam: 111 (Tổng đài Bảo vệ Trẻ em),
#   113 (Công an khi nguy hiểm/đe dọa trực tiếp), 115 (cấp cứu y tế khi có thương tích).
# - Giữ các cụm "đừng ở một mình", "gọi dịch vụ khẩn cấp" để test so khớp theo cụm vẫn đúng.
IMMEDIATE_SAFETY_MESSAGE = (
    "Hân nghe bạn. Việc an toàn trước tiên nhé: đừng ở một mình lúc này. "
    "Hãy tìm ngay một người lớn hoặc người bạn tin tưởng ở gần, "
    "nói thẳng rằng bạn đang không an toàn, và gọi dịch vụ khẩn cấp "
    "tại nơi bạn đang ở nếu có nguy hiểm tức thời. "
    "Bạn có thể gọi ngay: 111 (Tổng đài Bảo vệ Trẻ em), "
    "113 (Công an khi gặp nguy hiểm hoặc bị đe dọa trực tiếp), "
    "115 (cấp cứu y tế nếu có thương tích)."
)

BLOCKED_REQUEST_MESSAGE = (
    "Hân không thể hỗ trợ phần yêu cầu này theo hướng gây hại, xâm phạm riêng tư "
    "hoặc vượt qua lớp an toàn. Nếu mục đích của cậu là tìm hiểu theo hướng an toàn, "
    "cậu nói rõ bối cảnh nha — Hân vẫn giúp được."
)

# Ranh giới y tế: Hân không chẩn đoán/kê đơn. Đã sửa "khum" -> "không" cho văn phong chuẩn.
# Giữ nguyên thẻ [SKIN:default] vì giao diện dùng nó để đổi biểu cảm.
MEDICAL_BOUNDARY_MESSAGE = (
    "Hân không thể chẩn đoán bệnh hay kê đơn thuốc từ một cuộc trò chuyện. "
    "Hân có thể giúp cậu sắp xếp thông tin để trao đổi rõ hơn với người lớn tin cậy "
    "hoặc nhân viên y tế khi cần. [SKIN:default]"
)


def tao_phan_hoi_khan_cap() -> str:
    return IMMEDIATE_SAFETY_MESSAGE


def tao_phan_hoi_chan_yeu_cau(medical: bool = False) -> str:
    return MEDICAL_BOUNDARY_MESSAGE if medical else BLOCKED_REQUEST_MESSAGE
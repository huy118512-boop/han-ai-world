# =====================================================================
# SƠ ĐỒ HOẠT ĐỘNG - BỘ TRẢ LỜI KIẾN THỨC (chính sách trả lời cho AI)
# =====================================================================
#
#  PHẦN A - LẬP "BẢN TÓM TẮT CHÍNH SÁCH" TRƯỚC KHI AI TRẢ LỜI
#  ĐẦU VÀO: câu hỏi của học sinh + danh sách bằng chứng (evidence) đã tìm được
#       |
#       v
#  [A1] Phân tích câu hỏi (analyze_knowledge_query)
#       -> môn học, ý định, rủi ro "số liệu chính xác", rủi ro "thông tin mới"
#       |
#       v
#  [A2] Lọc bằng chứng: chỉ giữ cái có source == "standard_knowledge"
#       |
#       v
#  [A3] Có bằng chứng chuẩn ?
#       |-- CÓ    -> source_policy = "standard_first"
#       |            (ưu tiên kho chuẩn làm nguồn chính)
#       |-- KHÔNG -> source_policy = "model_best_effort"
#                    (AI vẫn PHẢI trả lời bằng kiến thức nền, không được từ chối)
#       |
#       v
#  [A4] Gói thành dict "brief": môn, ý định, các cờ rủi ro, source_policy,
#       số bằng chứng chuẩn, instruction (lệnh rõ ràng), policy (đoạn luật dài)
#       |
#       v
#  ĐẦU RA A: brief -> đưa cho AI làm "luật chơi" khi trả lời
#
#  PHẦN B - KIỂM CHỨNG SAU KHI AI TRẢ LỜI
#  ĐẦU VÀO: câu trả lời của AI + danh sách bằng chứng
#       |
#       v
#  [B1] Giao cho verify_answer (file bo_kiem_chung_kien_thuc) kiểm chứng
#       |
#       v
#  ĐẦU RA B: KnowledgeVerification (kết quả kiểm chứng)
#
#  NGUYÊN TẮC: có kho chuẩn thì kho chuẩn được ưu tiên; không có thì AI vẫn
#  trả lời thẳng nhưng KHÔNG giả vờ câu trả lời đã được fact-check.
# =====================================================================

# Khối chuỗi bên dưới là "docstring" mô tả module (không phải code chạy).
# Ý chính: AI vẫn trả lời được mọi môn; có kho chuẩn thì ưu tiên kho chuẩn; không có thì không giả vờ đã fact-check.
"""Chính sách trả lời kiến thức học tập.

Mục tiêu: GPT/Groq vẫn trả lời được mọi môn, nhưng khi có kho chuẩn thì kho chuẩn
được ưu tiên. Không có kho chuẩn thì không giả vờ câu trả lời đã được fact-check.
"""
from __future__ import annotations  # cho phép viết kiểu dữ liệu hiện đại (str | None, list[dict]) trên mọi bản Python

from typing import Any  # kiểu "bất kỳ" cho dữ liệu linh hoạt như dict từ JSON

from .bo_kiem_chung_kien_thuc import KnowledgeVerification, verify_answer  # nhập từ file cùng thư mục: kiểu kết quả kiểm chứng + hàm kiểm chứng câu trả lời
from .che_do_kien_thuc import KnowledgeQuery, analyze_knowledge_query  # nhập từ file cùng thư mục: kiểu kết quả phân tích câu hỏi + hàm phân tích


# Hằng số bên dưới gồm nhiều chuỗi viết liền nhau trong ngoặc. Python tự NỐI chúng thành 1 chuỗi dài,
# nên chú thích cuối mỗi dòng không làm đổi nội dung chuỗi. Đây là "đoạn luật" gửi cho AI.
MODEL_KNOWLEDGE_POLICY = (  # đoạn luật dạng chữ gửi kèm cho AI | Lý do: viết thành hằng số riêng để sửa luật ở 1 chỗ, mọi nơi dùng đều cập nhật theo
    "KIẾN THỨC HỌC TẬP — BẮT BUỘC PHẢI TRẢ LỜI: Ưu tiên nguồn chuẩn/canonical nếu có. "  # luật 1: có nguồn chuẩn thì ưu tiên, và luôn phải trả lời
    "Nếu KHÔNG có evidence chuẩn phù hợp, VẪN BẮT BUỘC phải trả lời câu hỏi bằng kiến thức nền "  # luật 2: không có nguồn chuẩn vẫn phải trả lời
    "sẵn có của model (best-effort) — đây KHÔNG phải là lý do để từ chối hay né tránh câu hỏi. "  # thiếu nguồn chuẩn không phải lý do để từ chối
    "Best-effort nghĩa là dùng kiến thức model đã có để đưa ra câu trả lời thật sự, không phải một "  # giải thích best-effort = cố gắng hết sức trả lời thật
    "câu xin lỗi/từ chối. "  # không được thay bằng câu xin lỗi hay từ chối
    "TUYỆT ĐỐI KHÔNG được dùng các mẫu câu né tránh chung chung như 'Hân chưa có đủ căn cứ để trả "  # luật 3: cấm câu né tránh (mẫu 1)
    "lời câu này', 'Hân không muốn đoán bừa', 'bạn kể thêm một chút đi' để thay thế cho một câu trả "  # cấm câu né tránh (mẫu 2, mẫu 3)
    "lời kiến thức phổ thông (nhân vật/sự kiện lịch sử nổi tiếng, địa lý, khoa học, phát minh, khái "  # nêu các loại kiến thức phổ thông phải trả lời
    "niệm SGK, v.v.) — những câu hỏi này PHẢI được trả lời thẳng, dứt khoát, không hỏi ngược lại "  # phải trả lời thẳng, không hỏi ngược lại
    "người dùng và không yêu cầu người dùng cung cấp thêm thông tin. "  # không bắt người dùng bổ sung thông tin
    "CHỈ được thêm một câu ghi chú ngắn về độ chắc chắn (ví dụ: 'theo mình nhớ thì...', 'thông tin "  # luật 4: chỉ được ghi chú độ chắc chắn ngắn gọn (ví dụ mẫu)
    "này có thể đã thay đổi gần đây') NGAY SAU khi đã trả lời, và chỉ áp dụng cho hai trường hợp: "  # ghi chú đặt SAU câu trả lời, chỉ dùng cho 2 trường hợp
    "(1) số liệu/mốc thời gian/chức vụ có khả năng đã thay đổi gần đây (vd: số đơn vị hành chính sau "  # trường hợp 1: thông tin dễ thay đổi theo thời gian
    "sáp nhập, dân số hiện tại, người đang giữ một chức vụ, giá cả), hoặc (2) chi tiết rất hẹp, rất "  # các ví dụ của trường hợp 1; mở đầu trường hợp 2
    "khó xác minh mà model thực sự không chắc. Với mọi câu hỏi kiến thức thông thường khác, không "  # trường hợp 2: chi tiết hẹp, khó xác minh; còn lại thì không hedge
    "được thêm hedge và không được từ chối."  # kết luận: câu hỏi thông thường không được rào đón và không được từ chối
)  # đóng ngoặc: hết đoạn luật


def build_knowledge_brief(question: str, evidence: list[dict[str, Any]]) -> dict[str, Any]:  # HÀM CHÍNH: lập bản tóm tắt chính sách trả lời từ câu hỏi + bằng chứng
    query: KnowledgeQuery = analyze_knowledge_query(question)  # phân tích câu hỏi: môn học, ý định, mức rủi ro
    standard = [item for item in evidence if item.get("source") == "standard_knowledge"]  # lọc bằng chứng đến từ kho chuẩn | Lý do: dùng .get() thay vì item["source"] để mục thiếu khóa không gây lỗi sập chương trình
    if standard:  # có ít nhất 1 bằng chứng chuẩn
        source_policy = "standard_first"  # ưu tiên kho chuẩn làm nguồn chính
    else:  # không có bằng chứng chuẩn
        source_policy = "model_best_effort"  # AI tự trả lời bằng kiến thức nền, cố gắng hết sức
    return {  # trả về bản tóm tắt dạng dict
        "subject": query.subject,  # môn học đoán được từ câu hỏi
        "intents": list(query.intents),  # các ý định của câu hỏi, chép thành list mới
        "exact_fact_risk": query.exact_fact_risk,  # cờ: câu hỏi cần số liệu/chi tiết chính xác (dễ sai)
        "current_fact_risk": query.current_fact_risk,  # cờ: câu hỏi về thông tin có thể đã đổi theo thời gian
        "source_policy": source_policy,  # chính sách nguồn vừa quyết định ở trên
        "standard_evidence_count": len(standard),  # số bằng chứng chuẩn tìm được
        "model_fallback_allowed": query.model_fallback_allowed,  # cờ: có cho phép AI tự trả lời khi thiếu nguồn chuẩn không
        # Ghi rõ bằng câu lệnh trực tiếp (không chỉ cờ boolean) vì model nhỏ có
        # xu hướng đọc "exact_fact_risk: true" như một tín hiệu để từ chối trả
        # lời thay vì chỉ hedge nhẹ. Câu lệnh này nói thẳng: vẫn phải trả lời.
        "instruction": (  # lệnh rõ ràng cho AI | Lý do: model nhỏ dễ hiểu nhầm cờ true/false thành "nên từ chối", nên thêm 1 câu lệnh thẳng để chắc chắn nó trả lời
            "must_answer_directly_even_without_standard_evidence"  # lệnh khi KHÔNG có nguồn chuẩn: phải trả lời thẳng
            if not standard else "use_standard_evidence_as_primary_source"  # lệnh khi CÓ nguồn chuẩn: dùng nó làm nguồn chính
        ),
        "policy": MODEL_KNOWLEDGE_POLICY,  # đính kèm toàn văn đoạn luật cho AI đọc
    }


def verify_knowledge_answer(answer: str, evidence: list[dict[str, Any]]) -> KnowledgeVerification:  # kiểm chứng câu trả lời của AI so với bằng chứng
    return verify_answer(answer, evidence)  # chuyển cho verify_answer xử lý | Lý do: hàm bọc mỏng giúp code gọi từ nơi khác chỉ cần nhớ 1 file này, còn logic kiểm chứng nằm riêng ở bo_kiem_chung_kien_thuc nên dễ sửa, dễ test
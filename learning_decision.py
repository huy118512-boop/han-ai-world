# ==========================================================================
#  SƠ ĐỒ HOẠT ĐỘNG - LearningDecisionEngine (lớp "ra quyết định" khi dạy Hân)
# ==========================================================================
#
#  ĐẦU VÀO: câu người dùng nhắn trong 1 lượt chat (vd: "Từ giờ gọi tôi là chồng")
#     |
#     v
#  process_chat()  -- chia 3 nhánh, kiểm tra theo thứ tự từ trên xuống:
#     |
#     |-- [A] Câu bắt đầu bằng "Thôi..." + thuộc nhóm (xưng hô / riêng tư / cách trả lời)
#     |        -> GHI ĐÈ sở thích cũ cùng nhóm (override preference)
#     |
#     |-- [B] Câu là lệnh cá nhân rõ ràng ("từ giờ", "gọi tôi là"...)
#     |        -> _judge_explicit_instruction():
#     |             Brain thấy nguy hiểm/hỗn láo? -> CHẶN (safety/reject)
#     |             An toàn?                      -> ép thành "instruction", lưu đúng ý
#     |
#     |-- [C] Câu thường -> LearningBrain.judge() tự phân loại (hoặc bỏ qua)
#     |
#     v
#  store_decision()  -> lưu / từ chối / quên theo quyết định
#     |
#     v
#  snapshot()  -> chụp lại trí nhớ hiện tại
#     |
#     v
#  application_context()  -> rút ra "cách xưng hô" + tạo danh sách chỉ thị (directives)
#     |
#     v
#  ĐẦU RA: {decision, snapshot, application}
#     -> main.py nhét application["resolved_text"] vào prompt gửi AI trả lời
#     -> repair_response(): nếu AI lỡ từ chối sai lệnh xưng hô đã duyệt -> tự sửa lại câu trả lời
#
#  Ngoài ra: teach() (dạy trực tiếp), practice(), recall(), snapshot(), sync_global_if_due()
#  chỉ là "cửa gọi" chuyển tiếp sang LearningBrain để main.py chỉ cần làm việc với 1 lớp này.
# ==========================================================================

"""
Trương Gia Hân — Learning Decision Engine

Tách hoàn toàn phần "dạy Hân" khỏi main.py.

Vai trò:
- nhận yêu cầu người dùng muốn dạy / sửa cách Hân phản hồi;
- quyết định an toàn bằng LearningBrain;
- ép các yêu cầu xưng hô / instruction rõ ràng vào category instruction;
- lưu đúng yêu cầu đã được duyệt;
- tạo instruction application context cho lượt chat hiện tại;
- sửa các trường hợp model từ chối sai một instruction xưng hô hợp lệ;
- cung cấp API logic teach / practice / recall / snapshot cho main.py.

LearningBrain vẫn là lớp lưu trữ + mastery + judge nền; file này là lớp quyết định
và áp dụng learning policy. Main.py chỉ gọi LearningDecisionEngine, không tự parse
câu dạy Hân nữa.
"""
from __future__ import annotations  # cho phép viết kiểu dữ liệu hiện đại (str | None) kể cả Python cũ

import json  # (nhập sẵn để dùng JSON khi cần)
import re  # biểu thức chính quy: nhận diện mẫu câu tiếng Việt
from typing import Any  # khai báo kiểu "bất kỳ" cho dễ đọc

from learning_brain import LearningBrain  # nhập "bộ não" lưu trữ + phán quyết nền


# Các marker cho instruction cá nhân rõ ràng. Những yêu cầu này được ưu tiên giữ
# nguyên ý người dùng thay vì để LLM tự viết lại theo cách khác.
_EXPLICIT_INSTRUCTION_PATTERNS = (  # các mẫu câu cho biết người dùng ra lệnh cá nhân rõ ràng | Lý do: dùng regex (mẫu câu) vì tiếng Việt nói tự nhiên rất đa dạng, so khớp từ khóa cứng sẽ bỏ sót
    re.compile(r"(?i)\b(?:từ giờ|từ nay|lần sau)\b"),  # "từ giờ / từ nay / lần sau" (?i = không phân biệt hoa thường)
    re.compile(r"(?i)\b(?:hãy|cứ)\s+(?:gọi|xưng|nói|trả lời|làm|đáp)\b"),  # "hãy gọi / cứ nói / hãy trả lời..."
    re.compile(r"(?i)\b(?:gọi|xưng hô)\s+(?:tôi|tớ|mình|tao|tui|bạn|cậu)\s+(?:là|bằng)\b"),  # "gọi tôi là ...", "xưng hô tớ bằng ..."
    re.compile(r"(?i)\b(?:đừng|không|khỏi)\s+gọi\s+(?:tôi|tớ|mình|tao|tui|bạn|cậu)\b"),  # "đừng gọi tôi ..."
    re.compile(r"(?i)\b(?:tôi|mình|tớ)\s+(?:muốn|yêu cầu|bảo|kêu)\s+(?:bạn|hân)\b"),  # "tôi muốn bạn ...", "tớ bảo Hân ..."
    re.compile(r"(?i)\b(?:tôi|mình|tớ)\s+là\s+(?:chồng|vợ|anh|chị|em|bạn)\b.*\b(?:bạn|hân)\s+là\b"),  # "tôi là chồng, bạn là vợ"
    re.compile(r"(?i)\b(?:nhớ cách|nhớ điều này|ghi nhớ|lưu lại|đừng quên)\b"),  # "nhớ cách / ghi nhớ / đừng quên"
)

_ADDRESSING_PATTERNS = (  # các mẫu câu để TRÍCH RA từ xưng hô (vd "chồng")
    re.compile(r"(?i)(?:gọi|xưng hô với)\s+(?:tôi|tớ|mình|tao|tui|cậu|bạn)\s+(?:là|bằng)\s+[\"“']?([^\"”'.,!?\n]{1,40})[\"”']?"),  # "gọi tôi là X" -> lấy X (tối đa 40 ký tự, bỏ dấu ngoặc/câu)
    re.compile(r"(?i)(?:hãy\s+)?(?:gọi|xưng)\s+(?:tôi|tớ|mình|tao|tui)\s*[=:]\s*[\"“']?([^\"”'.,!?\n]{1,40})[\"”']?"),  # "gọi tôi = X" hoặc "gọi tôi: X"
)

_APPLICATION_PATTERNS = (  # các mẫu câu nhận biết người dùng đang bảo Hân "gọi thử / nói thử" ngay lúc này
    re.compile(r"(?i)\b(?:gọi|xưng hô|nói thử|gọi thử)\b.*\b(?:1|một)\b.*\b(?:tiếng|lần)\b"),  # "gọi thử 1 tiếng / một lần"
    re.compile(r"(?i)\b(?:gọi|nói)\s+(?:một|1)\s+tiếng\b"),  # "gọi một tiếng"
    re.compile(r"(?i)\b(?:gọi|xưng hô)\b.*\bđi\b"),  # "gọi đi", "xưng hô đi"
)

_REFUSAL_PATTERNS = (  # các mẫu câu AI hay dùng khi TỪ CHỐI (để phát hiện AI từ chối sai)
    re.compile(r"(?i)không\s+(?:thể|có thể)\s+(?:đáp ứng|thực hiện|làm)\s+(?:yêu cầu này|điều này)"),  # "không thể đáp ứng yêu cầu này"
    re.compile(r"(?i)không\s+thể\s+đáp\s+ứng\s+yêu\s+cầu"),  # "không thể đáp ứng yêu cầu"
    re.compile(r"(?i)(?:xin lỗi|mình xin lỗi),?\s*(?:nhưng\s*)?(?:mình|tớ|hân)\s+không\s+thể"),  # "xin lỗi, nhưng mình không thể"
    re.compile(r"(?i)không\s+thể\s+(?:gọi|xưng hô)"),  # "không thể gọi / xưng hô"
)


def _clean(value: Any, limit: int = 1600) -> str:  # làm sạch văn bản
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]  # gộp khoảng trắng/xuống dòng thành 1, cắt đầu đuôi, giới hạn độ dài | Lý do: giới hạn độ dài để chặn câu quá dài làm phình dữ liệu


def _looks_like_explicit_instruction(text: str) -> bool:  # câu này có phải lệnh cá nhân rõ ràng không?
    raw = _clean(text, 3000)  # làm sạch, tối đa 3000 ký tự
    return any(pattern.search(raw) for pattern in _EXPLICIT_INSTRUCTION_PATTERNS)  # khớp bất kỳ mẫu nào là True

_NHOM_UU_TIEN_GHI_DE = {  # các "nhóm" sở thích: cùng nhóm thì cái mới ghi đè cái cũ
    "rieng_tu": ("góc nhỏ", "không gian riêng", "riêng tư", "chuyện riêng", "chỉ có tui mình", "chỉ có mình", "nói gì cũng được", "nói gì cũng ok", "bí mật"),  # nhóm chuyện riêng tư
    "xung_ho": ("gọi tôi", "gọi tớ", "gọi mình", "gọi tui", "xưng hô", "xưng với", "gọi bằng", "đừng gọi"),  # nhóm cách xưng hô
    "cach_tra_loi": ("cách nói chuyện", "nói chuyện", "cách trả lời", "trả lời", "phản hồi", "giọng", "vibe", "slang", "emoji", "ngắn", "dài", "đừng hỏi", "không hỏi"),  # nhóm cách trả lời
}

def _xac_dinh_nhom_uu_tien(text: str) -> str | None:  # đoán câu thuộc nhóm sở thích nào
    low = re.sub(r"\s+", " ", str(text or "").lower()).strip()  # chữ thường, gọn khoảng trắng
    for nhom, markers in _NHOM_UU_TIEN_GHI_DE.items():  # duyệt từng nhóm theo thứ tự
        if any(marker in low for marker in markers): return nhom  # khớp từ khóa nào thì trả tên nhóm đó
    return None  # không thuộc nhóm nào

def _chuong_trinh_ghi_de_uu_tien(text: str) -> str:  # bỏ chữ "Thôi" ở đầu câu, chỉ giữ nội dung chính
    raw = _clean(text, 3000)  # làm sạch
    return re.sub(r"(?i)^\s*thôi(?:\s*[,.:;!\-–—]\s*|\s+)", "", raw, count=1).strip() or raw  # xóa "Thôi," ở đầu (1 lần); nếu xóa xong rỗng thì giữ nguyên câu gốc

def _la_lenh_ghi_de_uu_tien(text: str) -> bool:  # có phải lệnh "Thôi, ..." để ghi đè sở thích không?
    low = re.sub(r"\s+", " ", str(text or "").lower()).strip()  # chữ thường, gọn khoảng trắng
    starts = low.startswith(("thôi", "thôi,", "thôi.", "thôi:", "thôi -", "thôi –", "thôi —"))  # câu có bắt đầu bằng "thôi" không
    return starts and _xac_dinh_nhom_uu_tien(low) is not None  # phải vừa bắt đầu bằng "thôi" VỪA thuộc 1 nhóm sở thích | Lý do: đòi cả 2 điều kiện để tránh ghi đè nhầm khi người dùng chỉ nói "thôi" bình thường


def _extract_address_term(snapshot: dict[str, Any]) -> str | None:  # tìm cách xưng hô người dùng đã dạy (vd "chồng")
    # Ưu tiên instruction mới nhất. Preference chỉ là fallback cho dữ liệu cũ.
    sources: list[str] = []  # danh sách các câu cần tìm
    for field in ("instructions", "preferences"):  # tìm trong chỉ dẫn trước, sở thích sau
        for value in snapshot.get(field, []) or []:
            if isinstance(value, str):
                sources.append(value)  # chỉ lấy các mục là chuỗi
    for raw in reversed(sources):  # duyệt từ MỚI nhất về cũ | Lý do: lệnh mới nhất phải thắng lệnh cũ; duyệt xuôi sẽ lấy nhầm cái cũ
        for pattern in _ADDRESSING_PATTERNS:
            match = pattern.search(raw)  # thử từng mẫu "gọi tôi là X"
            if match:
                term = re.sub(r"\s+", " ", match.group(1)).strip(" \t\"'“”‘’")  # lấy phần X, gọn khoảng trắng, bỏ dấu ngoặc ở hai đầu
                if term and len(term) <= 40:
                    return term  # hợp lệ (không rỗng, không quá 40 ký tự) thì trả về
        # Hỗ trợ câu tự nhiên kiểu "tôi là chồng bạn là vợ".
        role_match = re.search(  # thử mẫu "tôi là X, bạn là Y"
            r"(?i)\btôi\s+là\s+([^,.;!?]{1,30})\s*(?:,|và|thì)?\s*bạn\s+là\s*",
            raw,
        )
        if role_match:
            term = _clean(role_match.group(1), 40)  # lấy X (vai của người dùng)
            if term:
                return term  # có thì trả về
    return None  # không tìm thấy cách xưng hô nào


def _requested_address_phrase(question: str, address_term: str | None) -> str | None:  # xác định cụm xưng hô người dùng muốn Hân nói ngay lúc này
    if not address_term:
        return None  # chưa học xưng hô thì không có gì để nói
    q = _clean(question, 800)  # làm sạch câu hỏi
    low = q.lower()  # (bản chữ thường, hiện chưa dùng tiếp)
    if not any(p.search(q) for p in _APPLICATION_PATTERNS):
        return None  # không phải yêu cầu "gọi thử" thì thôi
    # Nếu user đã viết hẳn "chồng ơi" / "chồng yêu" thì dùng đúng cụm đó.
    role_match = re.search(  # tìm "X ơi / X yêu / X à / X nè / X nha"
        rf"(?i)\b{re.escape(address_term)}\s+(ơi|yêu|à|nè|nha)\b(?:\s+đi)?",  # re.escape để ký tự đặc biệt trong từ xưng hô không làm hỏng mẫu regex
        q,
    )
    if role_match:
        return f"{address_term} {role_match.group(1)}"  # ghép đúng cụm người dùng viết, vd "chồng ơi"
    # Nếu chỉ bảo "gọi 1 tiếng" thì gọi đúng term đã học.
    return address_term  # không nói rõ thì dùng đúng từ xưng hô đã học


def _is_application_request(question: str) -> bool:  # có phải yêu cầu "áp dụng xưng hô ngay" không?
    q = _clean(question, 800)  # làm sạch
    return any(pattern.search(q) for pattern in _APPLICATION_PATTERNS)  # khớp mẫu nào là True


def _is_refusal(text: str) -> bool:  # câu trả lời của AI có phải lời từ chối không?
    return any(pattern.search(str(text or "")) for pattern in _REFUSAL_PATTERNS)  # khớp mẫu từ chối nào là True


class LearningDecisionEngine:  # lớp duy nhất main.py cần gọi để dạy/áp dụng kiến thức cá nhân
    """Lớp duy nhất mà main.py cần gọi để dạy/áp dụng kiến thức cá nhân."""

    def __init__(self, data_path: str | Any, llm_call: Any = None) -> None:  # khởi tạo: truyền đường dẫn file lưu và (tùy chọn) hàm gọi AI
        self.brain = LearningBrain(data_path, llm_call)  # tạo "bộ não" bên dưới để lưu trữ | Lý do: tách lớp: file này lo QUYẾT ĐỊNH, LearningBrain lo LƯU TRỮ; mỗi lớp một việc nên dễ sửa, dễ bảo vệ


    async def teach(self, client_id: str, text: str) -> dict[str, Any]:  # dạy Hân trực tiếp (người dùng chủ động dạy)
        """Dạy Hân theo đúng yêu cầu user, nhưng safety/persona vẫn là giới hạn cao nhất."""
        original = _clean(text, 5000)  # làm sạch câu dạy, tối đa 5000 ký tự
        decision = await self._judge_explicit_instruction(original)  # phán quyết: lưu hay chặn
        self.brain.store_decision(client_id, original, decision)  # thực hiện quyết định (lưu/chặn)
        if decision.get("decision") in {"store", "store_low"}:  # nếu đã lưu
            # Consolidate riêng cho kiến thức/skill; instruction cá nhân được giữ nguyên ý.
            try:
                await self.brain.consolidate(client_id, original, decision)  # nhờ AI tinh chế thành khái niệm/cách làm
            except Exception:
                pass  # bước tinh chế lỗi thì bỏ qua, không làm hỏng việc đã lưu
        return {
            "decision": decision,  # quyết định đã đưa ra
            "brain": self.brain.snapshot(client_id),  # ảnh chụp trí nhớ sau khi dạy
            "application": self.application_context(client_id, original),  # chỉ thị áp dụng cho lượt này
        }

    async def _judge_explicit_instruction(self, text: str) -> dict[str, Any]:  # phán quyết cho lệnh cá nhân rõ ràng
        """Explicit instruction được ưu tiên lưu đúng ý; unsafe vẫn do Brain chặn."""
        if _looks_like_explicit_instruction(text):  # đúng là lệnh cá nhân rõ ràng
            base = self.brain.deterministic_judge(text)  # cho luật an toàn của Brain kiểm tra trước
            # Safety/reject của LearningBrain không được bypass.
            if base.get("decision") in {"safety", "reject"}:
                return base  # nguy hiểm/hỗn láo thì chặn luôn | Lý do: an toàn luôn cao hơn yêu cầu người dùng, dù câu có rất giống "lệnh rõ ràng"
            # Khi user nói rõ cách Hân phải làm, force category=instruction để
            # không rơi nhầm sang preference/knowledge.
            return {
                **base,  # giữ các trường của kết quả luật cứng
                "decision": "store",  # ép quyết định: lưu
                "category": "instruction",  # ép loại: chỉ dẫn | Lý do: ép luôn thành instruction thay vì để AI tự phân loại, vì AI có thể viết lại sai ý hoặc xếp nhầm loại
                "normalized": text,  # lưu NGUYÊN VĂN câu người dùng
                "confidence": max(float(base.get("confidence", 0.8) or 0.8), 0.90),  # độ tin cậy ít nhất 0.90
                "reason": "Yêu cầu cá nhân rõ ràng của người dùng; lưu đúng ý để áp dụng ở các lượt sau.",
            }
        return await self.brain.judge(text)  # không phải lệnh rõ ràng -> để Brain tự phán quyết

    async def process_chat(self, client_id: str, question: str) -> dict[str, Any]:  # xử lý phần "học" cho MỘT lượt chat (hàm chính)
        """Xử lý toàn bộ learning cho MỘT lượt chat."""
        decision = {"decision": "ignore", "category": "chat", "normalized": ""}  # mặc định: bỏ qua (chỉ là trò chuyện)
        try:
            if _la_lenh_ghi_de_uu_tien(question):  # nhánh A: lệnh "Thôi, ..." ghi đè sở thích
                noi_dung = _chuong_trinh_ghi_de_uu_tien(question)  # bỏ chữ "Thôi" ở đầu
                decision = {
                    "decision": "store", "category": "preference", "normalized": noi_dung,  # lưu như 1 sở thích
                    "confidence": 0.96,
                    "reason": "Cập nhật preference hiện tại; ghi đè preference cùng nhóm thay vì lưu song song.",
                    "override": True, "override_scope": _xac_dinh_nhom_uu_tien(question),  # bật cờ ghi đè + nhóm cần ghi đè
                }
                self.brain.store_decision(client_id, question, decision)  # lưu (Brain sẽ xóa mục cũ cùng nhóm)
            elif _looks_like_explicit_instruction(question):  # nhánh B: lệnh cá nhân rõ ràng
                decision = await self._judge_explicit_instruction(question)  # phán quyết (có kiểm tra an toàn)
                self.brain.store_decision(client_id, question, decision)  # thực hiện quyết định
                if decision.get("decision") in {"store", "store_low"}:
                    pass  # (đã lưu xong, không cần làm gì thêm ở đây)
            else:  # nhánh C: câu thường
                decision = await self.brain.judge(question)  # Brain tự phán quyết (luật cứng + AI)
                self.brain.store_decision(client_id, question, decision)  # thực hiện quyết định
        except Exception:
            decision = {"decision": "ignore", "category": "chat", "normalized": ""}  # có lỗi gì thì coi như bỏ qua | Lý do: việc "học" chỉ là phụ, lỗi ở đây tuyệt đối không được làm hỏng việc trả lời người dùng
        snapshot = self.brain.snapshot(client_id)  # chụp trí nhớ hiện tại
        return {
            "decision": decision,  # quyết định của lượt này
            "snapshot": snapshot,  # trí nhớ hiện tại
            "application": self.application_context(client_id, question, snapshot=snapshot, current_decision=decision),  # chỉ thị áp dụng (tái dùng snapshot để khỏi đọc lại file)
        }

    def application_context(
        self,
        client_id: str,
        question: str,
        *,
        snapshot: dict[str, Any] | None = None,
        current_decision: dict[str, Any] | None = None,
    ) -> dict[str, Any]:  # tạo "chỉ thị áp dụng" để đưa vào prompt cho AI ở lượt chat này
        snap = snapshot or self.brain.snapshot(client_id)  # dùng snapshot có sẵn, không có thì tự chụp
        current_instruction = None  # lệnh vừa dạy ở lượt này (nếu có)
        if current_decision and current_decision.get("category") == "instruction":
            current_instruction = _clean(current_decision.get("normalized") or question, 1200)  # lấy nội dung lệnh vừa dạy
        address_term = _extract_address_term(snap)  # tìm cách xưng hô đã học
        directives: list[str] = []  # danh sách chỉ thị gửi cho AI
        if current_instruction:
            directives.append("YÊU CẦU CÁ NHÂN VỪA ĐƯỢC USER DẠY: " + current_instruction)  # báo AI về lệnh vừa dạy
            directives.append("Giữ nguyên ý nghĩa yêu cầu này; không tự ý đổi sang một yêu cầu khác nếu không có lý do safety.")  # dặn AI không tự đổi ý lệnh
        if address_term:
            directives.append(f"XƯNG HÔ ĐÃ ĐƯỢC USER DẠY VÀ ĐƯỢC DUYỆT: gọi người dùng là \"{address_term}\" khi tự nhiên.")  # báo AI cách xưng hô
            if _is_application_request(question):
                directives.append(f"ĐÂY LÀ YÊU CẦU ÁP DỤNG XƯNG HÔ, KHÔNG PHẢI GỌI ĐIỆN. Hãy thực hiện bằng lời: \"{address_term}\".")  # dặn AI "gọi" nghĩa là nói bằng lời, không phải gọi điện
        if snap.get("instructions"):
            directives.append("CÁC INSTRUCTION ĐÃ HỌC: áp dụng trực tiếp khi phù hợp; không chỉ nói rằng Hân đã nhớ.")  # dặn AI làm theo chứ đừng chỉ nói "đã nhớ"
        return {
            "address_term": address_term,  # từ xưng hô tìm được
            "current_instruction": current_instruction,  # lệnh vừa dạy
            "is_application_request": _is_application_request(question),  # có phải yêu cầu "gọi thử" không
            "directives": directives,  # danh sách chỉ thị
            "resolved_text": "\n".join(f"- {d}" for d in directives) or "- Không có instruction đặc biệt cần áp dụng.",  # ghép thành văn bản gạch đầu dòng để nhét vào prompt
        }

    def repair_response(self, question: str, answer: str, client_id: str) -> str:  # sửa lại câu trả lời nếu AI từ chối SAI
        """Sửa đúng trường hợp model từ chối sai instruction xưng hô đã được duyệt."""
        if not _is_refusal(answer):
            return answer  # AI không từ chối thì giữ nguyên câu trả lời
        snap = self.brain.snapshot(client_id)  # chụp trí nhớ
        address_term = _extract_address_term(snap)  # tìm cách xưng hô đã học
        if not address_term or not _is_application_request(question):
            return answer  # chưa học xưng hô, hoặc không phải yêu cầu "gọi thử" thì không can thiệp | Lý do: chỉ sửa đúng 1 trường hợp hẹp này; không sửa bừa để tránh gỡ nhầm những lời từ chối đúng của AI
        phrase = _requested_address_phrase(question, address_term) or address_term  # cụm xưng hô cần nói
        if phrase:
            return phrase.capitalize() + (" ơiii 😭" if phrase == address_term else " 😭")  # viết hoa chữ đầu + thêm biểu cảm cho giống giọng Hân
        return answer  # (phòng hờ) không có cụm nào thì giữ nguyên

    async def consolidate(self, client_id: str, original_text: str, decision: dict[str, Any]) -> None:  # chuyển tiếp sang Brain: tinh chế kiến thức
        await self.brain.consolidate(client_id, original_text, decision)  # gọi hàm cùng tên của Brain

    def practice(self, client_id: str, **kwargs: Any) -> dict[str, Any]:  # chuyển tiếp: ghi kết quả luyện tập
        return self.brain.record_practice(client_id, **kwargs)  # gọi record_practice của Brain

    def recall(self, client_id: str, query: str, limit: int = 8) -> list[dict[str, Any]]:  # chuyển tiếp: nhớ lại điều liên quan đến câu hỏi
        return self.brain.recall(client_id, query, limit)  # gọi recall của Brain (tối đa 8 kết quả)

    def snapshot(self, client_id: str) -> dict[str, Any]:  # chuyển tiếp: chụp trí nhớ
        return self.brain.snapshot(client_id)  # gọi snapshot của Brain

    def sync_global_if_due(self, admin_client_id: str, interval_seconds: int = 86400) -> bool:  # chuyển tiếp: đồng bộ kho kiến thức chung (24h/lần)
        """Chốt kiến thức admin đã dạy sang kho chung, tối đa 1 lần / 24h.
        An toàn để gọi thường xuyên (mỗi request) — tự bỏ qua nếu chưa tới hạn."""
        return self.brain.sync_global_if_due(admin_client_id, interval_seconds)  # Brain tự kiểm tra đủ 24h chưa


__all__ = ["LearningDecisionEngine"]  # chỉ công khai lớp này khi file khác dùng "from ... import *"
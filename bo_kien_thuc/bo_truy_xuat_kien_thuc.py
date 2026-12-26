# =====================================================================
# SƠ ĐỒ HOẠT ĐỘNG - BỘ TRUY XUẤT KIẾN THỨC CHUẨN (StandardKnowledgeStore)
# =====================================================================
#
#  PHẦN A - NẠP KHO KIẾN THỨC (tự chạy trước mỗi lần tìm)
#  ĐẦU VÀO: thư mục chứa file kiến thức (.jsonl / .json / .md / .txt)
#       |
#       v
#  [A1] Quét thư mục, lấy "dấu vân tay" mỗi file (đường dẫn, dung lượng, giờ sửa)
#       |
#       v
#  [A2] Dấu vân tay GIỐNG lần trước ? --- Có ---> dùng lại bộ nhớ cũ (nhanh)
#       |
#       Không (có file thêm/sửa/xóa)
#       v
#  [A3] Đọc lại từng file --> chuyển thành KnowledgeRecord (bỏ file/dòng hỏng)
#       |
#       v
#  RA: danh sách bản ghi nằm trong RAM
#
#  PHẦN B - TÌM KIẾM (hàm search)
#  ĐẦU VÀO: câu hỏi của học sinh + top_k (số kết quả muốn lấy)
#       |
#       v
#  [B1] Phân tích câu hỏi (analyze_knowledge_query) -> chuẩn hóa + đoán môn học
#       |
#       v
#  [B2] Tách từ khóa (bỏ từ vô nghĩa như "là", "và", "của"...)
#       |
#       v
#  [B3] Chấm điểm từng bản ghi:
#       điểm = số từ trùng / số từ khóa
#              + 0.18 nếu đúng môn
#              + tối đa 0.20 nếu trùng từ ở tiêu đề
#              + 0.05 nếu nguồn uy tín (SGK, official...)
#              - 0.12 nếu trạng thái chưa "chuẩn"
#              (kẹp điểm trong khoảng 0 đến 1)
#       |
#       v
#  [B4] Sắp xếp điểm cao -> thấp, lấy top_k (tối thiểu 1, tối đa 5)
#       |
#       v
#  ĐẦU RA: danh sách kết quả {text, score, source, evidence_id, chunk_id,
#          retrieval_rank, retrieval{môn, tiêu đề, nguồn, ngày cập nhật...}}
#
#  NGUYÊN TẮC: không lấy dữ liệu từ internet, không tự coi kết quả của AI
#  là nguồn chuẩn - chỉ file do con người biên soạn mới là "bằng chứng".
# =====================================================================

# Khối chuỗi bên dưới là "docstring" mô tả module (không phải code chạy).
# Ý chính: kho kiến thức nhẹ, chạy độc lập (không cần FastAPI/Groq), ưu tiên file JSONL
# có đủ metadata nguồn; file .md/.txt cũng đọc được nhưng chỉ JSONL đủ nguồn mới được tin cậy cao.
"""Kho kiến thức chuẩn nhẹ, không phụ thuộc FastAPI/Groq.

Định dạng ưu tiên: *.jsonl với mỗi dòng:
{"id":..., "subject":..., "title":..., "content":..., "source":..., "authority":..., "updated_at":...}

Có thể dùng thêm .md/.txt; nhưng chỉ JSONL có metadata nguồn đầy đủ mới được
đánh dấu là "standard_knowledge" ở mức tin cậy cao.
"""
from __future__ import annotations  # cho phép viết kiểu dữ liệu hiện đại (str | None, list[str]) trên mọi bản Python

from dataclasses import dataclass, field  # dataclass: tự sinh hàm khởi tạo cho lớp dữ liệu; field: tùy chỉnh giá trị mặc định
import json  # đọc dữ liệu JSON
from pathlib import Path  # xử lý đường dẫn file gọn, chạy mọi hệ điều hành
import re  # biểu thức chính quy (regex) để làm sạch văn bản
import threading  # khóa luồng để nhiều người dùng cùng lúc không làm hỏng dữ liệu
import unicodedata  # chuẩn hóa ký tự Unicode (quan trọng với tiếng Việt có dấu)
from typing import Any  # kiểu "bất kỳ" cho dữ liệu JSON linh hoạt

from .che_do_kien_thuc import KnowledgeQuery, analyze_knowledge_query  # nhập từ module cùng thư mục: kiểu kết quả phân tích câu hỏi + hàm phân tích


@dataclass  # biến lớp này thành "lớp dữ liệu": tự có __init__, __repr__...
class KnowledgeRecord:  # 1 bản ghi kiến thức trong kho
    id: str  # mã định danh của bản ghi
    subject: str | None  # môn học (có thể không có)
    title: str  # tiêu đề kiến thức
    content: str  # nội dung kiến thức
    source: str  # nguồn gốc (tên sách/file)
    authority: str  # mức uy tín của nguồn (official, textbook, curated...)
    updated_at: str | None = None  # ngày cập nhật (mặc định không có)
    tags: list[str] = field(default_factory=list)  # danh sách thẻ | Lý do: dùng default_factory vì list là kiểu thay đổi được; gán thẳng [] sẽ khiến mọi bản ghi dùng chung 1 list
    status: str = "canonical"  # trạng thái bản ghi (mặc định "canonical" = chuẩn)

    @property  # cho phép gọi record.searchable như thuộc tính, không cần dấu ngoặc
    def searchable(self) -> str:  # tạo chuỗi dùng để tìm kiếm
        return " ".join([  # nối các phần bằng khoảng trắng
            self.subject or "",  # môn học (rỗng nếu None)
            self.title,  # tiêu đề
            self.content,  # nội dung
            " ".join(self.tags),  # các thẻ nối thành 1 chuỗi
        ]).strip()  # bỏ khoảng trắng đầu/cuối | Lý do: gộp mọi trường vào 1 chuỗi để tìm 1 lần, tìm được cả theo môn, tiêu đề, thẻ chứ không chỉ nội dung


class StandardKnowledgeStore:  # lớp chính: kho kiến thức chuẩn trong bộ nhớ
    # Docstring bên dưới: kho tự nạp lại khi file đổi; không lấy dữ liệu internet; không tự nâng output của AI thành nguồn chuẩn.
    """In-memory index được rebuild khi file thay đổi.

    Không tự lấy dữ liệu từ internet và không tự coi output của model là nguồn chuẩn.
    """

    def __init__(self, root: str | Path):  # khởi tạo với thư mục gốc chứa file kiến thức
        self.root = Path(root)  # đổi đường dẫn sang kiểu Path
        self._records: list[KnowledgeRecord] = []  # danh sách bản ghi đã nạp (ban đầu rỗng)
        self._fingerprint: tuple[tuple[str, int, int], ...] = ()  # dấu vân tay các file lần nạp trước (ban đầu rỗng)
        self._lock = threading.RLock()  # khóa dùng chung | Lý do: RLock cho phép cùng 1 luồng khóa lồng nhau, Lock thường sẽ tự kẹt (deadlock)

    @staticmethod  # hàm tĩnh: không cần self
    def _norm(text: str) -> str:  # chuẩn hóa văn bản để so khớp
        value = unicodedata.normalize("NFC", str(text or "")).lower()  # đưa về dạng Unicode NFC rồi viết thường | Lý do: tiếng Việt có thể gõ dấu theo 2 kiểu (ký tự dựng sẵn/ký tự tổ hợp), NFC gom về 1 kiểu để so sánh không bị lệch
        value = re.sub(r"[^0-9A-Za-zÀ-ỹĐđ\s-]", " ", value)  # thay mọi ký tự lạ (dấu câu, ký hiệu) bằng khoảng trắng, chỉ giữ số, chữ (có dấu), khoảng trắng, gạch nối
        return value  # trả văn bản đã chuẩn hóa

    @classmethod  # hàm của lớp: dùng được cls để gọi hàm khác của lớp
    def _tokens(cls, text: str) -> list[str]:  # tách văn bản thành danh sách từ khóa
        stop = {  # tập "từ dừng": từ phổ biến, không mang nghĩa tìm kiếm
            "là", "gì", "của", "và", "cho", "với", "trong", "một", "những", "các",  # từ nối, từ hỏi thông dụng
            "được", "theo", "từ", "này", "đó", "như", "vì", "sao", "tại", "ra",  # từ nối, từ chỉ định thông dụng
        }
        return [t for t in cls._norm(text).split() if len(t) > 1 and t not in stop]  # chuẩn hóa, tách từ, giữ từ dài hơn 1 ký tự và không nằm trong từ dừng | Lý do: bỏ từ dừng để điểm trùng khớp phản ánh đúng nội dung, không bị "là", "và" làm nhiễu

    def _fingerprint_files(self) -> tuple[tuple[str, int, int], ...]:  # lấy "dấu vân tay" của tất cả file kiến thức
        if not self.root.exists():  # thư mục gốc chưa tồn tại
            return ()  # không có file nào
        files = []  # danh sách thông tin file
        for path in sorted(self.root.rglob("*")):  # duyệt mọi file trong thư mục và thư mục con, theo thứ tự cố định
            if not path.is_file() or path.name.startswith("."):  # bỏ thư mục và file ẩn (bắt đầu bằng dấu chấm)
                continue  # sang file tiếp theo
            if path.suffix.lower() not in {".jsonl", ".json", ".md", ".txt"}:  # chỉ nhận 4 loại đuôi file
                continue  # bỏ file khác
            try:  # thử lấy thông tin file
                stat = path.stat()  # đọc thông tin file (dung lượng, giờ sửa)
                files.append((str(path), stat.st_size, stat.st_mtime_ns))  # lưu bộ ba: đường dẫn, dung lượng, giờ sửa (nano giây)
            except OSError:  # file bị xóa/khóa giữa chừng
                continue  # bỏ qua file đó
        return tuple(files)  # trả về tuple | Lý do: dùng tuple (so sánh == được, không đổi được) làm dấu vân tay; chỉ so dung lượng + giờ sửa nên nhanh hơn đọc cả nội dung file mỗi lần

    def _load_json_record(self, item: dict[str, Any], source_path: Path, index: int) -> KnowledgeRecord | None:  # chuyển 1 dict JSON thành KnowledgeRecord
        content = str(item.get("content") or item.get("text") or "").strip()  # lấy nội dung từ khóa "content", không có thì "text", bỏ khoảng trắng thừa
        title = str(item.get("title") or "").strip()  # lấy tiêu đề
        if not content:  # không có nội dung
            return None  # bỏ bản ghi này (bản ghi rỗng vô dụng)
        authority = str(item.get("authority") or "curated").strip()  # mức uy tín, thiếu thì mặc định "curated"
        status = str(item.get("status") or "canonical").strip()  # trạng thái, thiếu thì mặc định "canonical"
        rid = str(item.get("id") or f"{source_path.stem}-{index}").strip()  # mã bản ghi; thiếu thì tự tạo từ tên file + số thứ tự dòng
        return KnowledgeRecord(  # tạo bản ghi
            id=rid,  # mã bản ghi
            subject=(str(item.get("subject") or "").strip() or None),  # môn học; chuỗi rỗng thì đổi thành None
            title=title or source_path.stem,  # tiêu đề; thiếu thì lấy tên file
            content=content,  # nội dung
            source=str(item.get("source") or source_path.name).strip(),  # nguồn; thiếu thì lấy tên file
            authority=authority,  # mức uy tín
            updated_at=(str(item.get("updated_at") or "").strip() or None),  # ngày cập nhật; rỗng thì None
            tags=[str(x).strip() for x in (item.get("tags") or []) if str(x).strip()],  # danh sách thẻ, bỏ thẻ rỗng
            status=status,  # trạng thái
        )

    def _load(self) -> None:  # nạp (hoặc nạp lại) kho kiến thức nếu file có thay đổi
        fingerprint = self._fingerprint_files()  # lấy dấu vân tay hiện tại của các file
        with self._lock:  # khóa để so sánh an toàn
            if fingerprint == self._fingerprint:  # giống lần nạp trước
                return  # không cần nạp lại | Lý do: chỉ nạp lại khi file đổi nên tìm kiếm nhanh, và vẫn tự cập nhật khi admin sửa file mà không cần khởi động lại

        records: list[KnowledgeRecord] = []  # danh sách bản ghi mới (đang xây, chưa thay vào kho)
        if self.root.exists():  # thư mục có tồn tại
            for path in sorted(self.root.rglob("*")):  # duyệt mọi file theo thứ tự cố định
                if not path.is_file() or path.name.startswith("."):  # bỏ thư mục và file ẩn
                    continue  # sang file tiếp theo
                ext = path.suffix.lower()  # lấy đuôi file viết thường
                if ext == ".jsonl":  # file JSONL: mỗi dòng 1 bản ghi JSON
                    try:  # bọc try để 1 file hỏng không làm sập cả kho
                        for i, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines()):  # đọc file, tách thành từng dòng, đánh số dòng | Lý do: utf-8-sig tự bỏ ký tự BOM đầu file (hay có khi lưu từ Notepad/Excel)
                            if not line.strip():  # dòng trống
                                continue  # bỏ qua
                            item = json.loads(line)  # đọc dòng JSON thành dict
                            if isinstance(item, dict):  # chỉ nhận đối tượng dict
                                record = self._load_json_record(item, path, i)  # chuyển thành bản ghi
                                if record:  # bản ghi hợp lệ
                                    records.append(record)  # thêm vào danh sách
                    except Exception:  # gặp lỗi (JSON hỏng, lỗi đọc file)
                        continue  # bỏ phần còn lại của file này, sang file khác (các dòng đã đọc trước đó vẫn được giữ)
                elif ext == ".json":  # file JSON: 1 object hoặc 1 mảng
                    try:  # bọc try để file hỏng không làm sập
                        payload = json.loads(path.read_text(encoding="utf-8-sig"))  # đọc toàn bộ file thành dữ liệu Python
                        items = payload if isinstance(payload, list) else [payload]  # nếu là mảng thì dùng luôn, nếu là 1 object thì bọc vào list
                        for i, item in enumerate(items):  # duyệt từng phần tử, đánh số
                            if isinstance(item, dict):  # chỉ nhận dict
                                record = self._load_json_record(item, path, i)  # chuyển thành bản ghi
                                if record:  # hợp lệ
                                    records.append(record)  # thêm vào danh sách
                    except Exception:  # lỗi bất kỳ
                        continue  # bỏ file này
                elif ext in {".md", ".txt"}:  # file văn bản thường (không có metadata)
                    try:  # thử đọc
                        content = path.read_text(encoding="utf-8-sig").strip()  # đọc toàn bộ nội dung, bỏ khoảng trắng đầu/cuối
                    except Exception:  # đọc lỗi
                        continue  # bỏ file này
                    if not content or path.name.lower() == "readme.md":  # file rỗng hoặc là README
                        continue  # bỏ qua | Lý do: README là tài liệu hướng dẫn kho, không phải kiến thức để trả lời học sinh
                    records.append(KnowledgeRecord(  # tạo bản ghi từ file văn bản
                        id=path.stem,  # mã = tên file không đuôi
                        subject=None,  # không biết môn
                        title=path.stem.replace("_", " "),  # tiêu đề = tên file, đổi gạch dưới thành khoảng trắng
                        content=content,  # nội dung file
                        source=path.name,  # nguồn = tên file
                        authority="curated_unstructured",  # đánh dấu: có biên soạn nhưng thiếu cấu trúc (độ tin cậy thấp hơn JSONL)
                        status="canonical",  # trạng thái chuẩn
                    ))

        with self._lock:  # khóa để thay dữ liệu an toàn
            self._records = records  # thay toàn bộ danh sách bản ghi bằng bản mới
            self._fingerprint = fingerprint  # lưu dấu vân tay mới | Lý do: đọc file (chậm) làm NGOÀI khóa, chỉ khóa lúc hoán đổi, nên các luồng khác vẫn tìm được bằng dữ liệu cũ trong lúc nạp

    @property  # dùng như thuộc tính: store.size
    def size(self) -> int:  # số bản ghi đang có trong kho
        self._load()  # đảm bảo kho đã cập nhật
        with self._lock:  # khóa để đọc an toàn
            return len(self._records)  # trả số bản ghi

    def search(self, question: str, top_k: int = 3) -> list[dict[str, Any]]:  # HÀM CHÍNH: tìm kiến thức phù hợp với câu hỏi, mặc định lấy 3 kết quả
        query: KnowledgeQuery = analyze_knowledge_query(question)  # phân tích câu hỏi (chuẩn hóa, đoán môn học...)
        self._load()  # đảm bảo kho đã cập nhật nếu file có đổi
        tokens = set(self._tokens(query.normalized))  # tách câu hỏi thành tập từ khóa (set = bỏ từ lặp, so khớp nhanh)
        if not tokens:  # câu hỏi không còn từ khóa nào
            return []  # không có gì để tìm

        with self._lock:  # khóa để chép danh sách an toàn
            records = list(self._records)  # chép danh sách ra bản riêng | Lý do: chép nhanh rồi nhả khóa, phần chấm điểm (lâu) chạy bên ngoài khóa, và nếu kho đổi giữa chừng thì lần tìm này không bị ảnh hưởng

        scored: list[tuple[float, KnowledgeRecord]] = []  # danh sách (điểm, bản ghi)
        for record in records:  # duyệt từng bản ghi để chấm điểm
            record_tokens = set(self._tokens(record.searchable))  # tách bản ghi thành tập từ khóa
            if not record_tokens:  # bản ghi không có từ khóa nào
                continue  # bỏ qua
            overlap = len(tokens & record_tokens)  # số từ khóa trùng giữa câu hỏi và bản ghi (giao của 2 tập)
            if overlap == 0:  # không trùng từ nào
                # Match exact subject/title phrase even when token overlap is low.
                if query.subject and query.subject not in (record.subject or "") and query.subject not in self._norm(record.title):  # câu hỏi có môn mà bản ghi không khớp môn lẫn tiêu đề
                    continue  # loại bản ghi này
            score = overlap / max(1.0, len(tokens))  # điểm gốc = tỉ lệ từ khóa câu hỏi có trong bản ghi (max(1.0, ...) tránh chia cho 0)
            if query.subject and query.subject in (record.subject or ""):  # đúng môn học của câu hỏi
                score += 0.18  # cộng thưởng 0.18 | Lý do: cùng môn thì đáng tin hơn, tránh lấy nhầm kiến thức môn khác có từ giống nhau
            title_tokens = set(self._tokens(record.title))  # tập từ khóa của tiêu đề
            score += min(0.20, len(tokens & title_tokens) * 0.05)  # mỗi từ trùng tiêu đề +0.05, tối đa +0.20 | Lý do: tiêu đề cô đọng chủ đề nên từ trùng ở tiêu đề đáng giá hơn từ trùng trong nội dung dài
            if record.authority.lower() in {"official", "textbook", "sgk", "school", "university"}:  # nguồn uy tín (chính thức, sách giáo khoa, trường, đại học)
                score += 0.05  # cộng thưởng nhỏ 0.05 | Lý do: ưu tiên nguồn chuẩn khi điểm ngang nhau
            if record.status.lower() not in {"canonical", "approved", "active"}:  # trạng thái chưa được xác nhận
                score -= 0.12  # trừ 0.12 | Lý do: không loại hẳn nhưng đẩy xuống thấp, ưu tiên bản chuẩn
            score = max(0.0, min(1.0, score))  # kẹp điểm trong [0, 1] | Lý do: cộng/trừ thưởng phạt có thể làm điểm vượt khoảng, kẹp lại để điểm luôn dễ hiểu
            scored.append((score, record))  # lưu cặp (điểm, bản ghi)

        scored.sort(key=lambda pair: pair[0], reverse=True)  # sắp xếp theo điểm giảm dần (cao nhất lên đầu)
        output: list[dict[str, Any]] = []  # danh sách kết quả trả về
        for rank, (score, record) in enumerate(scored[: max(1, min(int(top_k), 5))], start=1):  # lấy top_k kết quả đầu, ép trong khoảng 1 đến 5, đánh số hạng từ 1 | Lý do: giới hạn tối đa 5 để không nhồi quá nhiều nội dung vào AI (tốn token, nhiễu)
            output.append({  # tạo 1 kết quả
                "text": f"[MÔN: {record.subject or 'chung'}]\n[TIÊU ĐỀ: {record.title}]\n{record.content}",  # nội dung kèm nhãn môn và tiêu đề (không có môn thì ghi "chung")
                "score": round(score, 6),  # điểm, làm tròn 6 số lẻ
                "source": "standard_knowledge",  # đánh dấu nguồn là kho kiến thức chuẩn
                "evidence_id": f"standard-{record.id}",  # mã bằng chứng, để truy vết câu trả lời dựa vào bản ghi nào
                "chunk_id": record.id,  # mã đoạn kiến thức
                "retrieval_rank": rank,  # thứ hạng kết quả (1 = tốt nhất)
                "retrieval": {  # thông tin chi tiết phục vụ kiểm chứng
                    "standard": True,  # xác nhận đây là kiến thức chuẩn
                    "subject": record.subject,  # môn học
                    "title": record.title,  # tiêu đề
                    "authority": record.authority,  # mức uy tín nguồn
                    "source": record.source,  # nguồn gốc
                    "updated_at": record.updated_at,  # ngày cập nhật
                    "status": record.status,  # trạng thái
                },
            })
        return output  # trả danh sách kết quả

    def describe(self) -> dict[str, Any]:  # mô tả tổng quan kho (cho trang admin/kiểm tra)
        self._load()  # đảm bảo kho đã cập nhật
        with self._lock:  # khóa để đọc an toàn
            subjects = sorted({r.subject for r in self._records if r.subject})  # tập các môn học không trùng, có môn thì mới lấy, sắp xếp theo thứ tự chữ cái
        return {  # trả thông tin mô tả
            "records": len(self._records),  # tổng số bản ghi
            "subjects": subjects,  # danh sách môn học
            "root": str(self.root),  # thư mục gốc của kho
            "source_policy": "Only curated/canonical files are standard evidence; model output is never promoted automatically.",  # chính sách nguồn: chỉ file đã biên soạn/chuẩn mới là bằng chứng, output của AI không bao giờ tự động được nâng lên thành kiến thức chuẩn
        }
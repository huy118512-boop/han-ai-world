# -*- coding: utf-8 -*-
"""Kiểm thử pipeline nạp PDF/DOCX + kho truy xuất.

Chạy:  python tests/test_nap_tai_lieu_rag.py      (không cần pytest)
   hoặc: python -m pytest tests/test_nap_tai_lieu_rag.py -v
Biến môi trường KHO_DU_LIEU_THAT=D:\\truong-gia-han-main\\kho_du_lieu để test thêm trên tài liệu thật.
"""
import ast  # đọc cây cú pháp của main.py
import json  # đọc/ghi JSON
import logging  # logger giả cho hàm lấy từ main.py
import os  # biến môi trường
import sys  # chỉnh đường dẫn import, tạo module giả
import tempfile  # thư mục tạm
import traceback  # in lỗi khi chạy trực tiếp
import types  # tạo module chromadb giả
import unittest  # SkipTest được cả runner trực tiếp và pytest ghi nhận là bỏ qua, không tính đạt
from pathlib import Path  # đường dẫn
from typing import Any  # kiểu dữ liệu cho hàm lấy từ main.py

GOC = Path(__file__).resolve().parent.parent  # thư mục gốc dự án
sys.path.insert(0, str(GOC))  # để import được nap_tai_lieu_rag
import nap_tai_lieu_rag as T  # module cần kiểm thử


class BoQua(unittest.SkipTest):  # thiếu tài liệu thật thì báo bỏ qua đúng nghĩa cả với pytest
    pass  # không cần thêm gì: lớp này chỉ dùng làm loại ngoại lệ


# ----------------------------------------------------------------- đồ dùng tạo file mẫu
def tao_pdf_co_chu(duong_dan: Path, cac_trang: list[list[str]]) -> None:  # tạo PDF thật chỉ có chữ ASCII (Helvetica)
    n = len(cac_trang)  # số trang
    font_id = 3 + 2 * n  # số hiệu đối tượng font
    kids = " ".join(f"{3 + 2 * i} 0 R" for i in range(n))  # danh sách trang con
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", f"<< /Type /Pages /Kids [{kids}] /Count {n} >>"]  # gốc + danh sách trang
    for i, dong in enumerate(cac_trang):  # mỗi trang: một đối tượng Page và một Content
        pid = 3 + 2 * i  # id trang
        nd = " T* ".join(f"({d}) Tj" for d in dong)  # các dòng chữ
        luong = f"BT /F1 10 Tf 40 760 Td 12 TL {nd} ET"  # luồng vẽ chữ
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {pid + 1} 0 R /Resources << /Font << /F1 {font_id} 0 R >> >> >>")  # trang
        objs.append(f"<< /Length {len(luong)} >>\nstream\n{luong}\nendstream")  # nội dung trang
    objs.append("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")  # font
    out = b"%PDF-1.4\n"  # đầu file
    vi_tri = []  # vị trí từng đối tượng
    for i, o in enumerate(objs):  # ghi từng đối tượng
        vi_tri.append(len(out))  # nhớ vị trí
        out += f"{i + 1} 0 obj\n{o}\nendobj\n".encode("latin-1")  # ghi
    xref = len(out)  # vị trí bảng xref
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()  # đầu bảng xref
    for v in vi_tri:  # từng mục
        out += f"{v:010d} 00000 n \n".encode()  # một dòng xref
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()  # đuôi
    duong_dan.write_bytes(out)  # ghi file


def tao_pdf_trang(duong_dan: Path) -> None:  # PDF hợp lệ nhưng không có chữ (giống bản scan)
    from pypdf import PdfWriter  # thư viện tạo PDF trống
    w = PdfWriter()  # bộ ghi
    w.add_blank_page(width=300, height=300)  # một trang trắng
    with open(duong_dan, "wb") as f:  # ghi file
        w.write(f)  # xuất


def tao_docx(duong_dan: Path, doan: list[str], tieu_de: str = "") -> None:  # tạo DOCX có tiếng Việt (tieu_de khác nhau -> byte file khác nhau)
    import docx  # python-docx
    d = docx.Document()  # tài liệu mới
    for t in doan:  # từng đoạn
        d.add_paragraph(t)  # thêm đoạn
    if tieu_de:  # có đặt tiêu đề thuộc tính
        d.core_properties.title = tieu_de  # đổi thuộc tính để file khác byte nhưng cùng chữ
    d.save(str(duong_dan))  # lưu


def dung_kho(goc: Path) -> Path:  # tạo cấu trúc kho_du_lieu rỗng
    for t in T.THU_MUC_NGUON:  # ba thư mục con
        (goc / "kho_du_lieu" / t).mkdir(parents=True)  # tạo
    return goc / "kho_du_lieu"  # trả về


CAU_VI_DU = [  # đoạn văn tiếng Việt dùng cho DOCX mẫu
    "1. Tái cấu trúc nhận thức là gì",  # tiêu đề mục 1
    "Tái cấu trúc nhận thức là kỹ năng nhận ra suy nghĩ tiêu cực tự động rồi xem xét bằng chứng ủng hộ và bằng chứng phản bác. Mục tiêu là có cách nghĩ cân bằng hơn chứ không phải nghĩ tích cực một cách ép buộc.",  # đoạn nội dung mục 1
    "2. Áp lực thi cử ở học sinh",  # tiêu đề mục 2
    "Học sinh thường lo lắng trước kỳ thi vì kỳ vọng của gia đình và điểm số. Việc chia nhỏ mục tiêu ôn tập và nghỉ ngơi hợp lý giúp giảm áp lực thi cử.",  # đoạn nội dung mục 2
]  # hết đoạn mẫu


def nap_mau(tmp: Path) -> tuple[Path, Path, dict]:  # dựng kho mẫu (1 DOCX + 1 PDF) và nạp
    kho = dung_kho(tmp)  # kho rỗng
    tao_docx(kho / "cbt" / "tai_cau_truc.docx", CAU_VI_DU)  # DOCX tiếng Việt
    trang1 = [f"Cognitive restructuring sentence number {i} helps people examine automatic thoughts and evidence." for i in range(12)]  # trang 1 đủ dài
    trang2 = [f"Behavioral activation sentence number {i} schedules pleasant activities to improve mood each day." for i in range(12)]  # trang 2 đủ dài
    tao_pdf_co_chu(kho / "cbt" / "mau_en.pdf", [trang1, trang2])  # PDF 2 trang
    data = tmp / "data"  # thư mục dữ liệu
    tk = T.chay_nap(kho, data, in_ra=lambda *_: None)  # nạp (không in)
    return kho, data, tk  # trả về


def mo_kho(data: Path, **kw) -> "T.KhoTaiLieuRag":  # mở kho truy xuất BM25 từ dữ liệu đã nạp
    k = T.KhoTaiLieuRag(data / "tai_lieu_rag" / "chunks.jsonl", **kw)  # tạo
    k.nap()  # nạp
    return k  # trả về


# ----------------------------------------------------------------- các bài test
def test_1_doc_duoc_pdf_va_docx_co_van_ban():  # yêu cầu 1
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, tk = nap_mau(Path(d))  # nạp mẫu
        ok = {b["file"]: b for b in tk["chi_tiet"] if b["trang_thai"] == "ok"}  # file đọc được
        assert "cbt/tai_cau_truc.docx" in ok and "cbt/mau_en.pdf" in ok, tk["chi_tiet"]  # cả hai đều OK
        docx_text = " ".join(c["noi_dung"] for c in ok["cbt/tai_cau_truc.docx"]["chunks"])  # chữ DOCX
        assert "Tái cấu trúc nhận thức" in docx_text and "Áp lực thi cử" in docx_text  # giữ nguyên dấu
        assert ok["cbt/mau_en.pdf"]["so_trang"] == 2  # đúng 2 trang


def test_2_pdf_khong_co_chu_bao_loi_ro_rang():  # yêu cầu 2
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho = dung_kho(Path(d))  # kho rỗng
        tao_pdf_trang(kho / "cbt" / "scan.pdf")  # PDF không chữ
        tk = T.chay_nap(kho, Path(d) / "data", in_ra=lambda *_: None)  # nạp
        b = tk["chi_tiet"][0]  # báo cáo file duy nhất
        assert b["trang_thai"] == "khong_co_van_ban" and "scan" in b["chi_tiet"], b  # báo đúng và rõ
        assert tk["so_file_loi"] == 1 and tk["so_chunk_sau"] == 0  # không bịa chunk


def test_3_file_gia_va_hong_bi_bao_loi():  # yêu cầu 2 (mở rộng)
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho = dung_kho(Path(d))  # kho rỗng
        (kho / "cbt" / "gia.pdf").write_bytes(b"day khong phai pdf")  # đuôi pdf nhưng nội dung rác
        (kho / "cbt" / "cu.doc").write_bytes(b"\xd0\xcf\x11\xe0 word cu")  # .doc cũ
        tk = T.chay_nap(kho, Path(d) / "data", in_ra=lambda *_: None)  # nạp
        assert tk["chi_tiet"][0]["trang_thai"] == "loi"  # file giả = lỗi
        assert any("cu.doc" in x for x in tk["bo_qua"])  # .doc cũ bị bỏ qua có lý do


def test_4_nap_lai_khong_tao_du_lieu_trung():  # yêu cầu 3 và 10
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, tk1 = nap_mau(Path(d))  # lần 1
        f = data / "tai_lieu_rag" / "chunks.jsonl"  # kho chunk
        truoc = f.read_bytes()  # nội dung sau lần 1
        tk2 = T.chay_nap(kho, data, in_ra=lambda *_: None)  # lần 2 (file không đổi)
        assert f.read_bytes() == truoc and tk2["so_chunk_moi"] == 0  # không ghi lại, không thêm
        tk3 = T.chay_nap(kho, data, nap_lai_het=True, in_ra=lambda *_: None)  # lần 3 ép đọc lại
        cs, hong = T.doc_jsonl(f)  # đọc kho
        ids = [c["id"] for c in cs]  # các id
        assert hong == 0 and len(ids) == len(set(ids)) == tk1["so_chunk_sau"], (len(ids), tk1["so_chunk_sau"])  # không trùng, không đổi số lượng
        assert tk3["so_chunk_sau"] == tk1["so_chunk_sau"]  # số chunk ổn định


def test_5_trung_noi_dung_giua_hai_file():  # yêu cầu 3
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho = dung_kho(Path(d))  # kho rỗng
        tao_docx(kho / "cbt" / "a.docx", CAU_VI_DU, "ban A")  # file A
        tao_docx(kho / "tam_ly_hoc_duong" / "b.docx", CAU_VI_DU, "ban B")  # file B: cùng chữ nhưng khác byte
        tk = T.chay_nap(kho, Path(d) / "data", in_ra=lambda *_: None)  # nạp
        so_a = len([b for b in tk["chi_tiet"] if b["file"] == "cbt/a.docx"][0]["chunks"])  # số chunk của A
        assert tk["so_chunk_sau"] == so_a and tk["so_chunk_trung_bo"] == so_a, tk  # chunk của B bị bỏ vì trùng nội dung


def test_5b_file_giong_het_nhau_duoc_bao_la_file_trung():  # yêu cầu 3 (mức file)
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho = dung_kho(Path(d))  # kho rỗng
        tao_docx(kho / "cbt" / "a.docx", CAU_VI_DU, "x")  # file A
        (kho / "cbt" / "a_copy.docx").write_bytes((kho / "cbt" / "a.docx").read_bytes())  # bản sao y hệt
        tk = T.chay_nap(kho, Path(d) / "data", in_ra=lambda *_: None)  # nạp
        trang_thai = {b["file"]: b["trang_thai"] for b in tk["chi_tiet"]}  # trạng thái từng file
        assert sorted(trang_thai.values()) == ["ok", "trung_file"], trang_thai  # một đọc, một báo trùng
        assert tk["so_file_loi"] == 0  # file trùng không bị tính là lỗi


def test_6_metadata_nguon_duoc_giu_va_tra_ve():  # yêu cầu 4
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, _ = nap_mau(Path(d))  # nạp mẫu
        k = mo_kho(data)  # mở kho
        kq = k.tim("behavioral activation pleasant activities mood", 3)  # truy vấn PDF
        assert kq and kq[0]["metadata"]["ten_file"] == "mau_en.pdf" and kq[0]["metadata"]["trang_bat_dau"] == 2, kq[:1]  # đúng file, đúng trang 2
        assert kq[0]["text"].startswith("[Nguồn: mau_en.pdf, trang 2]"), kq[0]["text"][:60]  # trích dẫn đúng
        kq2 = k.tim("áp lực thi cử học sinh", 3)  # truy vấn DOCX
        assert kq2 and kq2[0]["metadata"]["loai"] == "docx" and kq2[0]["metadata"]["trang_bat_dau"] is None  # DOCX không có trang
        assert "trang" not in kq2[0]["text"].split("\n")[0], kq2[0]["text"][:80]  # không tự bịa số trang
        assert kq2[0]["source"].startswith("kho_du_lieu:") and kq2[0]["evidence_id"].startswith("td-")  # trường chuẩn
        assert "(Lưu ý:" in kq2[0]["text"]  # ghi chú an toàn của thư mục cbt có mặt


def test_7_truy_van_co_dau_khong_dau_va_teencode():  # yêu cầu 5
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, _ = nap_mau(Path(d))  # nạp mẫu
        k = mo_kho(data)  # mở kho
        for q in ["Tái cấu trúc nhận thức là gì", "tai cau truc nhan thuc la gi", "TÁI CẤU TRÚC nhận thức???", "ap luc thi cu"]:  # có dấu/không dấu/viết hoa
            kq = k.tim(q, 3)  # tìm
            assert kq and kq[0]["metadata"]["ten_file"] == "tai_cau_truc.docx", (q, kq[:1])  # tìm đúng
        for q in ["mk bị stress qua trời ơi", "ko hiu j het a", "", "   ", "😭😭😭", "k0 ng0 d4u 4i :(("]:  # teencode, rỗng, emoji
            kq = k.tim(q, 3)  # không được ném lỗi
            assert isinstance(kq, list)  # luôn trả về list


def test_8_khong_co_tai_lieu_phu_hop_thi_khong_bia_nguon():  # yêu cầu 7
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, _ = nap_mau(Path(d))  # nạp mẫu
        k = mo_kho(data)  # mở kho
        assert k.tim("giá bitcoin hôm nay", 3) == []  # chủ đề không có trong tài liệu
        assert k.tim("công thức tính đạo hàm", 3) == []  # lạc đề
        rong = T.KhoTaiLieuRag(Path(d) / "khong_ton_tai.jsonl")  # kho chưa nạp
        assert rong.nap() == 0 and rong.tim("tái cấu trúc nhận thức") == []  # không file thì không có nguồn


def _lay_ham_tu_main(ten: str):  # lấy nguyên hàm từ main.py (đã vá) để chạy thử mà không cần cài cả ứng dụng
    main = GOC / "main.py"  # đường dẫn main.py
    if not main.exists():  # không có
        raise BoQua("không thấy main.py cạnh dự án")  # bỏ qua
    cay = ast.parse(main.read_text(encoding="utf-8"))  # đọc cây cú pháp
    for nut in cay.body:  # duyệt khai báo cấp cao nhất
        if isinstance(nut, ast.FunctionDef) and nut.name == ten:  # đúng hàm cần
            return ast.Module(body=[nut], type_ignores=[])  # trả về module chỉ chứa hàm đó
    raise BoQua(f"main.py không có hàm {ten}")  # không thấy


class _KhoChuanGia:  # thay StandardKnowledgeStore: không có kết quả
    def search(self, query, top_k=3):  # giao diện giống thật
        return []  # không có tài liệu chuẩn


def _chay_retrieve_main(kho, diem_cu: float, top_k: int = 3):  # chạy _retrieve_uncached thật của main.py với dữ liệu giả
    mod = _lay_ham_tu_main("_retrieve_uncached")  # lấy hàm
    cu = ["[CHỦ ĐỀ: Áp lực thi cử]\nTừ khóa: thi cử, áp lực\nNghỉ ngơi và chia nhỏ mục tiêu ôn tập.", "[CHỦ ĐỀ: Giấc ngủ]\nTừ khóa: ngủ\nNgủ đủ giấc giúp tập trung."]  # kiến thức cũ giả
    ns: dict[str, Any] = {  # môi trường chạy
        "Any": Any, "logger": logging.getLogger("test"), "KNOWLEDGE": cu, "_chroma_collection": None, "_bm25_index": None,  # các tên mà hàm cần dùng: Any, logger, kiến thức cũ, chỉ mục Chroma/BM25 (None)
        "normalize": T.chuan_hoa_don_gian, "score_chunk": lambda q, c: diem_cu, "KNOWLEDGE_STANDARD_STORE": _KhoChuanGia(),  # hàm tách từ, hàm chấm điểm giả, kho chuẩn giả
        "KHO_TAI_LIEU": kho, "gop_ket_qua_tai_lieu": T.gop_ket_qua_tai_lieu,  # kho tài liệu mới và hàm gộp kết quả
    }  # hết môi trường
    exec(compile(mod, "main.py(_retrieve_uncached)", "exec"), ns)  # định nghĩa hàm
    return ns["_retrieve_uncached"]("áp lực thi cử học sinh", top_k)  # gọi hàm thật


def test_9_kien_thuc_cu_van_hoat_dong_khi_co_va_khong_co_kho_moi():  # yêu cầu 6
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, _ = nap_mau(Path(d))  # nạp mẫu
        k = mo_kho(data)  # mở kho
        chi_cu = _chay_retrieve_main(None, 0.9)  # chưa có kho mới (None) như khi nạp lỗi
        assert chi_cu and all(x["source"] == "tam_ly_hoc_duong.txt" for x in chi_cu)  # chỉ kiến thức cũ, vẫn chạy
        co_ca_hai = _chay_retrieve_main(k, 0.2)  # cũ điểm thấp, tài liệu mới điểm cao
        nguon = [x["source"] for x in co_ca_hai]  # các nguồn
        assert "tam_ly_hoc_duong.txt" in nguon and any(s.startswith("kho_du_lieu:") for s in nguon), nguon  # giữ chỗ cho kiến thức cũ, vẫn có tài liệu mới
        khong_ep = _chay_retrieve_main(k, 0.05)  # cũ gần như không liên quan
        so_tai_lieu = len(k.tim("áp lực thi cử học sinh", 3))  # số tài liệu mới thật sự tìm được
        assert sum(x["source"].startswith("kho_du_lieu:") for x in khong_ep) == so_tai_lieu, [x["source"] for x in khong_ep]  # tài liệu mới không bị mục cũ vô nghĩa đẩy ra


class _KhoChromaGia:  # trạng thái dùng chung của Chroma giả (giữ qua nhiều lần tạo client)
    def __init__(self):  # khởi tạo
        self.cac_collection = {"gia_han_knowledge": {"chunk-0": "kiến thức cũ", "chunk-1": "kiến thức cũ 2"}}  # collection cũ cần được bảo vệ
        self.xoa_collection = []  # các lần gọi delete_collection
        self.upsert_ids = []  # id đã upsert
        self.xoa_id = []  # id đã xóa
        self.tao_moi = []  # tên các index ứng viên, phải khác collection cũ
        self.lo_add = []  # kích thước từng lô, dùng kiểm tra giới hạn 64
        self.loi_add = False  # bật để mô phỏng lỗi disk trong lúc dựng bản mới
        self.loi_query = False  # bật để mô phỏng count đủ nhưng smoke query thất bại


def _cai_chroma_gia(trang_thai: _KhoChromaGia):  # chèn module chromadb giả vào sys.modules
    class Col:  # collection giả
        def __init__(self, ten): self.ten = ten  # nhớ tên
        def get(self, include=None): return {"ids": list(trang_thai.cac_collection[self.ten])}  # liệt kê id
        def delete(self, ids=None):  # xóa theo id
            for i in ids: trang_thai.cac_collection[self.ten].pop(i, None)  # xóa từng id
            trang_thai.xoa_id.append((self.ten, list(ids)))  # ghi nhận
        def add(self, ids, documents, embeddings):  # đúng giao thức mới: truyền vector thay vì gắn embedding function
            assert len(ids) == len(documents) == len(embeddings)  # mỗi chunk phải có đúng một vector
            if trang_thai.loi_add:  # gây lỗi có kiểm soát trước khi manifest đổi
                raise OSError("loi_ingest_gia")  # không gọi disk hay API thật
            for i, t in zip(ids, documents):  # lưu từng record để count có ý nghĩa
                trang_thai.cac_collection[self.ten][i] = t  # giữ dữ liệu theo đúng collection
            trang_thai.upsert_ids.extend(ids)  # giữ tên bộ đếm cũ để đối chiếu số lần ghi
            trang_thai.lo_add.append(len(ids))  # chứng minh chia lô chứ không thêm cả corpus một lần
        def count(self):  # Chroma thật cung cấp count để kiểm tra ingest đủ
            return len(trang_thai.cac_collection[self.ten])  # không báo số chunk chưa add thành công
        def query(self, query_embeddings, n_results=3):  # đường query cũng phải có vector tường minh
            assert query_embeddings  # không âm thầm quay lại query_texts
            if trang_thai.loi_query:  # mô phỏng index không query được dù count đúng
                raise OSError("loi_query_gia")  # manifest cũ phải được giữ
            ids = list(trang_thai.cac_collection[self.ten])[:n_results]  # lấy id
            return {"ids": [ids], "distances": [[0.5] * len(ids)]}  # kết quả giả
    class Client:  # client giả
        def __init__(self, path): pass  # không cần path
        def get_or_create_collection(self, ten, metadata=None, embedding_function=None):  # lấy/tạo
            trang_thai.cac_collection.setdefault(ten, {})  # tạo nếu chưa có
            return Col(ten)  # trả về collection
        def create_collection(self, name, metadata=None, embedding_function=None):  # dựng ứng viên riêng trước khi chuyển
            assert name not in trang_thai.cac_collection and embedding_function is None  # không đè index cũ hay tải embedding model
            trang_thai.cac_collection[name] = {}  # collection mới bắt đầu rỗng
            trang_thai.tao_moi.append(name)  # ghi lại để phát hiện việc build lại không cần thiết
            return Col(name)  # production sẽ add theo lô
        def get_collection(self, name, embedding_function=None):  # mở manifest đã có sau restart
            assert name in trang_thai.cac_collection and embedding_function is None  # không tự tạo một collection trống thay index bị mất
            return Col(name)  # giữ record hiện hữu để kiểm tra tái sử dụng
        def delete_collection(self, ten): trang_thai.xoa_collection.append(ten)  # ghi nhận nếu bị gọi
    mod = types.ModuleType("chromadb")  # module giả
    mod.PersistentClient = Client  # gắn client
    cu = sys.modules.get("chromadb")  # module thật (nếu có)
    sys.modules["chromadb"] = mod  # thay thế
    return cu  # trả về để khôi phục


def test_10_chroma_khong_bi_xoa_ngoai_y_muon():  # yêu cầu 9 (chạy với Chroma GIẢ vì máy kiểm thử không có chromadb)
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, tk = nap_mau(Path(d))  # nạp mẫu
        tt = _KhoChromaGia()  # trạng thái Chroma giả
        cu = _cai_chroma_gia(tt)  # cài module giả
        try:  # luôn khôi phục
            k = T.KhoTaiLieuRag(data / "tai_lieu_rag" / "chunks.jsonl", Path(d) / "chroma", T.chuan_hoa_don_gian, lambda x: [[0.0]] * len(x))  # kho có Chroma giả
            k.nap()  # lần 1: tạo collection riêng
            assert k.collection is not None, k.loi_chroma  # dùng được Chroma
            assert tt.xoa_collection == [], tt.xoa_collection  # KHÔNG xóa collection nào
            assert tt.cac_collection["gia_han_knowledge"] == {"chunk-0": "kiến thức cũ", "chunk-1": "kiến thức cũ 2"}  # collection cũ nguyên vẹn
            ten_dau = k.collection.ten  # tên có hash/version, không còn một collection bị sửa tại chỗ
            assert len(tt.cac_collection[ten_dau]) == tk["so_chunk_sau"]  # ứng viên đủ dữ liệu mới được chọn
            n_truoc = len(tt.upsert_ids)  # số upsert sau lần 1
            k.nap()  # lần 2: nạp lại
            assert len(tt.upsert_ids) == n_truoc and tt.xoa_id == [], "nạp lại không được thêm/xóa gì"  # idempotent
            (kho / "cbt" / "mau_en.pdf").unlink()  # xóa một file nguồn
            T.chay_nap(kho, data, don_file_mat=True, in_ra=lambda *_: None)  # dọn chunk của file đó
            k.nap()  # đồng bộ
            assert tt.xoa_collection == [] and tt.xoa_id == []  # bản sửa không xóa cả collection lẫn record cũ
            assert k.collection.ten != ten_dau and len(tt.cac_collection[ten_dau]) == tk["so_chunk_sau"]  # giữ nguyên index trước để rollback
            assert len(tt.cac_collection[k.collection.ten]) == len(k.chunks)  # chỉ chuyển sang index mới đủ record
            assert "gia_han_knowledge" in tt.cac_collection and len(tt.cac_collection["gia_han_knowledge"]) == 2  # collection cũ vẫn còn
        finally:  # khôi phục
            if cu is None: sys.modules.pop("chromadb", None)  # không có module thật
            else: sys.modules["chromadb"] = cu  # trả lại module thật


def test_11_loi_nap_khong_pha_kho_dang_chay():  # yêu cầu 10
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho, data, tk = nap_mau(Path(d))  # nạp tốt
        f = data / "tai_lieu_rag" / "chunks.jsonl"  # kho chunk
        truoc = f.read_bytes()  # nội dung đang chạy
        (kho / "cbt" / "tai_cau_truc.docx").write_bytes(b"PK\x03\x04 hong")  # làm hỏng file đã nạp
        (kho / "cbt" / "moi_hong.pdf").write_bytes(b"%PDF-1.4 hong")  # thêm file mới cũng hỏng
        tk2 = T.chay_nap(kho, data, in_ra=lambda *_: None)  # nạp lại
        assert tk2["so_file_loi"] == 2, tk2  # cả hai được báo lỗi, không báo thành công giả
        assert f.read_bytes() == truoc  # kho đang chạy không bị đụng tới
        assert tk2["so_chunk_sau"] == tk["so_chunk_sau"]  # chunk cũ của file hỏng vẫn được giữ


def test_12_kiem_tra_khong_ghi_va_hoan_tac_duoc():  # yêu cầu 10 + rollback
    with tempfile.TemporaryDirectory() as d:  # thư mục tạm
        kho = dung_kho(Path(d))  # kho rỗng
        tao_docx(kho / "cbt" / "a.docx", CAU_VI_DU)  # file A
        data = Path(d) / "data"  # thư mục dữ liệu
        T.chay_nap(kho, data, kiem_tra=True, in_ra=lambda *_: None)  # chế độ kiểm tra
        assert not data.exists(), "chế độ --kiem-tra không được tạo/ghi gì"  # không ghi
        T.chay_nap(kho, data, in_ra=lambda *_: None)  # nạp thật lần 1
        f = data / "tai_lieu_rag" / "chunks.jsonl"  # kho chunk
        v1 = f.read_bytes()  # phiên bản 1
        tao_docx(kho / "tam_ly_hoc_duong" / "b.docx", ["Mục khác", "Nội dung hoàn toàn khác về giấc ngủ và sinh hoạt điều độ của học sinh trung học phổ thông."])  # thêm file B
        T.chay_nap(kho, data, in_ra=lambda *_: None)  # nạp lần 2
        assert f.read_bytes() != v1 and list((data / "tai_lieu_rag" / "sao_luu").glob("chunks-*.jsonl"))  # có thay đổi và có sao lưu
        assert T.hoan_tac(data, in_ra=lambda *_: None)  # hoàn tác
        assert f.read_bytes() == v1  # trở lại đúng phiên bản 1


def test_13_pdf_vo_dau_bi_tu_choi_chu_khong_nap_rac():  # bảo vệ tiếng Việt có dấu
    dong_vo = "Giờ đây, sau khi dành th ờ i gian quan sát suy ngh ĩ c ủ a mình và nghiên c ứ u chúng"  # dòng bị vỡ dấu nhưng không bị lọc là rác
    gia = [(1, "\n".join([dong_vo] * 10))]  # nhiều dòng như một trang thật
    cu = T.BO_DOC_PDF  # danh sách bộ đọc gốc
    T.BO_DOC_PDF = [("gia", lambda p: gia)]  # chỉ còn bộ đọc giả
    try:  # luôn khôi phục
        with tempfile.TemporaryDirectory() as d:  # thư mục tạm
            p = Path(d) / "x.pdf"  # file giả
            tao_pdf_trang(p)  # nội dung PDF hợp lệ
            try:  # kỳ vọng ném lỗi
                T.doc_pdf(p)  # đọc
            except T.LoiDocFile as e:  # đúng lỗi
                assert "vỡ dấu" in str(e)  # thông báo rõ
            else:  # không ném lỗi
                raise AssertionError("PDF vỡ dấu phải bị từ chối")  # test hỏng
    finally:  # khôi phục
        T.BO_DOC_PDF = cu  # trả lại


def test_14_tai_lieu_that():  # chạy trên kho_du_lieu thật nếu có
    duong = os.getenv("KHO_DU_LIEU_THAT", "").strip() or str(GOC / "kho_du_lieu")  # đường dẫn kho thật
    if not Path(duong).is_dir():  # không có
        raise BoQua("không có kho_du_lieu thật (đặt KHO_DU_LIEU_THAT)")  # bỏ qua
    with tempfile.TemporaryDirectory() as d:  # dữ liệu tạm, không đụng data thật
        tk = T.chay_nap(Path(duong), Path(d), in_ra=lambda *_: None)  # nạp thử
        assert tk["so_file_ok"] >= 1 and tk["so_chunk_sau"] > 0, tk["chi_tiet"]  # ít nhất một file đọc được
        cs, _ = T.doc_jsonl(Path(d) / "tai_lieu_rag" / "chunks.jsonl")  # đọc chunk
        rac = ("cookie", "sitemap", "@", "http", "(/", "wilshire")  # dấu hiệu rác web/dữ liệu liên hệ
        assert not [c for c in cs if any(k in c["noi_dung"].lower() for k in rac)], "còn rác menu/chân trang/liên hệ"  # đã làm sạch
        assert all(c["noi_dung"].count(" ") > 0 for c in cs)  # chunk không rỗng vô nghĩa


# ----------------------------------------------------------------- chạy trực tiếp (không cần pytest)
if __name__ == "__main__":  # chạy bằng python
    dat = hong = qua = 0  # bộ đếm
    for ten in sorted(k for k in list(globals()) if k.startswith("test_")):  # từng test theo thứ tự tên
        try:  # chạy một test
            globals()[ten]()  # gọi
            print(f"ĐẠT      {ten}")  # báo đạt
            dat += 1  # đếm
        except BoQua as e:  # bỏ qua
            print(f"BỎ QUA   {ten}: {e}")  # báo bỏ qua
            qua += 1  # đếm
        except Exception:  # lỗi
            print(f"HỎNG     {ten}")  # báo hỏng
            traceback.print_exc()  # in chi tiết
            hong += 1  # đếm
    print(f"\nTổng: {dat} đạt, {hong} hỏng, {qua} bỏ qua")  # tổng kết
    sys.exit(1 if hong else 0)  # mã thoát

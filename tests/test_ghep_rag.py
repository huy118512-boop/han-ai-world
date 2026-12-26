"""Test bản ghép RAG bằng file mẫu và phụ thuộc giả, không gọi LLM thật.
Đầu vào: mã đang bàn giao, DOCX/PDF tổng hợp, Chroma giả. Đầu ra: kết quả unittest.
Chạy: python -m unittest discover -s tests -p test_ghep_rag.py -v.
Đây là test từng hàm; chưa thay cho test toàn FastAPI/Render hay đánh giá trên tài liệu thật.
Phép so mã chuẩn hóa trường AST khác nhau giữa Python 3.11 và mốc Python 3.12; không sửa mã nghiệp vụ hay tạo lại mốc.
"""
from __future__ import annotations  # annotations không cần import các module nội bộ còn thiếu
import ast  # kiểm tra cú pháp và biểu thức evidence thật của main
import asyncio  # kiểm tra node async và lifespan đúng cách
import copy  # tạo hai cây cú pháp độc lập để kiểm tra khác biệt phiên bản mà không sửa bản gốc
import hashlib  # đối chiếu hàm nghiệp vụ với bản trước khi ghép
import json  # tạo JSONL/manifest tổng hợp và phản hồi grader giả
import logging  # ghi nhãn lỗi thử nghiệm thay vì nội dung chat thật
import os  # PID trong phép thử đo RAM
import subprocess  # chạy thử chính script tải để bắt lỗi xuất báo cáo trước khi bàn giao
import sys  # tìm module hỗ trợ khi chạy trực tiếp
import tempfile  # mọi dữ liệu test nằm trong thư mục tạm
import threading  # kiểm tra snapshot không bị đọc dở trong lúc nạp
import time  # đồng hồ TTL và thời gian khởi động mẫu
import unittest  # có sẵn trong Python, không buộc cài pytest để chạy test mới
from concurrent.futures import ThreadPoolExecutor, TimeoutError as ChoQuaLau  # kiểm tra reader chờ writer bằng timeout có giới hạn
from contextlib import asynccontextmanager, contextmanager  # kiểm tra lifecycle và luôn dọn fake module
from pathlib import Path  # chọn đúng gốc của gói bàn giao
from types import SimpleNamespace  # chỉ giả những dependency chưa được gửi
from unittest.mock import Mock, patch  # giả logger/đo RAM Windows và gây lỗi có kiểm soát
from pydantic import BaseModel, Field  # chạy schema grader thật, không mô phỏng việc chấm parse thành công

sys.path.insert(0, str(Path(__file__).resolve().parent))  # tìm helper và bộ test Claude đặt cùng thư mục
from ho_tro_kiem_thu import GOC, T, hang_so_agent, lay_khai_bao, moi_truong_main  # dùng đúng thân hàm của bản ghép
import test_nap_tai_lieu_rag as N  # tái dùng file mẫu/fake Chroma đã có trong bộ test Claude


def dau_van_tay_ast_theo_moc_312(nut):  # đưa cây cú pháp về cách biểu diễn của mốc Python 3.12 trước khi băm
    for nut_con in ast.walk(nut):  # duyệt cả hàm, lớp và hàm lồng bên trong để không bỏ sót khác biệt phiên bản
        if isinstance(nut_con, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and "type_params" not in nut_con._fields:  # Python 3.11 thiếu trường tham số kiểu mà Python 3.12 thêm vào các nút này
            nut_con.type_params = getattr(nut_con, "type_params", [])  # bổ sung danh sách rỗng nếu chưa có; giữ nguyên tham số kiểu không rỗng nếu đã có
            nut_con._fields = (*nut_con._fields, "type_params")  # cho ast.dump nhìn thấy trường vừa bổ sung ở cùng vị trí cuối như Python 3.12
    chuoi_ast = ast.dump(nut, include_attributes=False)  # vẫn giữ mọi câu lệnh, điều kiện và decorator; bỏ riêng vị trí dòng/cột như mốc cũ
    return hashlib.sha256(chuoi_ast.encode("utf-8")).hexdigest()  # dùng cùng SHA-256 và UTF-8 với mốc đã khóa, không tạo mốc từ code đang chạy


class KiemThuDauVanTayAst(unittest.TestCase):  # kiểm tra bản sửa không che mất thay đổi thật trong mã nghiệp vụ
    def test_ast_311_va_312_cung_ma_cho_cung_dau_van_tay(self):  # cùng một chương trình phải khớp dù phiên bản thêm trường rỗng
        ma = "class LopMau:\n    async def ham_ngoai(self):\n        def ham_trong():\n            return 1\n        return ham_trong()\n"  # có lớp, hàm async và hàm lồng để kiểm tra đủ ba loại nút
        cay_312 = ast.parse(ma)  # chỉ đọc cấu trúc ví dụ, không thực thi chương trình trong chuỗi
        dau_van_tay_du_kien = dau_van_tay_ast_theo_moc_312(cay_312)  # dựng biểu diễn kiểu 3.12 kể cả khi bài test chạy trên 3.11
        cay_311 = copy.deepcopy(cay_312)  # tạo bản độc lập để mô phỏng cấu trúc AST của Python 3.11
        for nut_con in ast.walk(cay_311):  # bỏ đúng trường mới trong bản mô phỏng, giữ nguyên mọi câu lệnh
            if "type_params" in nut_con._fields:  # chỉ các nút có trường bổ sung mới cần thay đổi
                nut_con._fields = tuple(ten for ten in nut_con._fields if ten != "type_params")  # danh sách trường trở về cách Python 3.11 biểu diễn
                del nut_con.type_params  # bỏ cả giá trị để bản mô phỏng thực sự thiếu thuộc tính như Python 3.11
        self.assertNotEqual(ast.dump(cay_311), ast.dump(cay_312))  # xác nhận hai biểu diễn thô khác nhau trước khi kiểm tra bản sửa
        self.assertEqual(dau_van_tay_ast_theo_moc_312(cay_311), dau_van_tay_du_kien)  # chuẩn hóa phải xóa báo động giả do khác phiên bản
        self.assertEqual(dau_van_tay_ast_theo_moc_312(cay_311), dau_van_tay_du_kien)  # gọi lại không được thêm trùng trường hoặc làm đổi kết quả

    def test_doi_cau_lenh_va_dieu_kien_van_bi_phat_hien(self):  # sửa logic bảo vệ phải tiếp tục làm dấu vân tay khác mốc
        cay_goc = ast.parse("def panic(risk):\n    if risk:\n        return 'HO_TRO'\n    return 'THUONG'\n")  # hàm giả đại diện một nhánh kiểm tra nguy cơ, không thay hàm panic thật
        cay_doi_tra_loi = ast.parse("def panic(risk):\n    if risk:\n        return 'DA_DOI'\n    return 'THUONG'\n")  # mô phỏng thay câu trả lời bên trong nhánh
        cay_doi_dieu_kien = ast.parse("def panic(risk):\n    if not risk:\n        return 'HO_TRO'\n    return 'THUONG'\n")  # mô phỏng đảo điều kiện, không được coi là khác biệt phiên bản
        dau_van_tay_goc = dau_van_tay_ast_theo_moc_312(cay_goc)  # giữ mốc của hàm giả trước hai thay đổi có ý nghĩa
        self.assertNotEqual(dau_van_tay_ast_theo_moc_312(cay_doi_tra_loi), dau_van_tay_goc)  # nội dung lệnh return vẫn nằm trong phép kiểm tra
        self.assertNotEqual(dau_van_tay_ast_theo_moc_312(cay_doi_dieu_kien), dau_van_tay_goc)  # biểu thức điều kiện vẫn nằm trong phép kiểm tra

    def test_them_comment_khong_doi_dau_van_tay(self):  # giải thích tiếng Việt và số dòng không được gây báo động sai
        cay_goc = ast.parse("def mau():\n    return 1\n")  # mã ví dụ chưa thêm chú thích
        cay_co_comment = ast.parse("# Giải thích nhiệm vụ hàm.\ndef mau():\n    return 1  # Trả kết quả mẫu.\n")  # cùng câu lệnh, chỉ thêm phần dành cho người đọc
        self.assertEqual(dau_van_tay_ast_theo_moc_312(cay_goc), dau_van_tay_ast_theo_moc_312(cay_co_comment))  # chú thích không làm mất khả năng so sánh logic

    def test_type_params_khong_rong_khong_bi_xoa(self):  # trường tham số kiểu có nội dung phải tiếp tục được bảo vệ
        nut_goc = ast.parse("def mau():\n    return 1\n").body[0]  # một hàm giả không có tham số kiểu
        nut_co_kieu = copy.deepcopy(nut_goc)  # tạo ứng viên riêng để không sửa mốc của phép thử
        nut_co_kieu.type_params = [ast.Name(id="KieuMau", ctx=ast.Load())]  # dữ liệu AST tổng hợp chỉ dùng so sánh, không biên dịch thành hàm thật
        self.assertNotEqual(dau_van_tay_ast_theo_moc_312(nut_goc), dau_van_tay_ast_theo_moc_312(nut_co_kieu))  # bản sửa giữ nội dung khác biệt, kể cả khi trường chưa nằm trong _fields trên 3.11


@contextmanager  # luôn gỡ Chroma giả kể cả test thất bại
def kho_vector_gia():  # tạo kho PDF/DOCX thật, chỉ thay riêng API Chroma
    with tempfile.TemporaryDirectory() as duong:  # không chạm bất kỳ dữ liệu người dùng nào
        goc = Path(duong)  # đường dẫn tạm
        _, data, _ = N.nap_mau(goc)  # đọc PDF/DOCX mẫu bằng pipeline thật
        trang_thai = N._KhoChromaGia()  # DB giả giữ riêng từng collection qua restart giả
        cu = N._cai_chroma_gia(trang_thai)  # thay module Chroma, không tải model
        try:  # đảm bảo trả lại module sau test
            kho = T.KhoTaiLieuRag(data / "tai_lieu_rag/chunks.jsonl", goc / "chroma", T.chuan_hoa_don_gian, lambda ds: [[0.1, 0.2] for _ in ds])  # vector giả nhỏ chỉ thử giao thức commit
            kho.nap()  # tạo bản đầu đã count/query thành công
            yield goc, kho, trang_thai  # test được giữ cả kho thật lẫn bộ đếm fake
        finally:  # không rò fake sang test khác
            if cu is None:  # môi trường gốc chưa có chromadb
                sys.modules.pop("chromadb", None)  # xóa riêng module giả vừa cài
            else:  # môi trường người dùng có Chroma thật
                sys.modules["chromadb"] = cu  # trả nguyên module cũ, không đóng DB của họ


def ghi_chunk(kho, chunks):  # sửa dữ liệu tổng hợp, bỏ qua parser nguồn để gây đúng loại thay đổi cần thử
    kho.file_chunks.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in chunks), encoding="utf-8")  # mỗi record vẫn đúng cấu trúc JSONL


class KiemThuIndex(unittest.TestCase):  # kiểm tra giao dịch index và bảo toàn bản cũ
    def test_khong_doi_va_restart_khong_add_lai(self):  # hai kiểu tái dùng: cùng instance và instance mới
        with kho_vector_gia() as (_, kho, tt):  # Chroma giả, BM25 và pipeline thật
            bm25, ten, so_add = kho.bm25, kho.collection.ten, len(tt.upsert_ids)  # ghi mốc trước khi nạp lại
            kho.nap()  # cùng nội dung/metadata
            self.assertIs(kho.bm25, bm25)  # không tokenize/dựng BM25 lần nữa
            moi = T.KhoTaiLieuRag(kho.file_chunks, kho.chroma_dir, kho.normalize, kho.embedding_fn)  # mô phỏng backend restart
            moi.nap()  # phải mở collection trong manifest
            self.assertEqual((moi.collection.ten, len(tt.upsert_ids)), (ten, so_add))  # không add lại corpus khi restart

    def test_metadata_doi_tao_phien_ban_moi_khong_xoa_cu(self):  # citation đổi cũng cần đổi version cache/index
        with kho_vector_gia() as (_, kho, tt):  # bắt đầu từ index hợp lệ
            ten_cu, phien_ban_cu = kho.collection.ten, kho.phien_ban  # giữ tên để kiểm tra rollback
            chunks = [dict(c) for c in kho.chunks]  # không sửa snapshot RAM trực tiếp
            chunks[0]["nguon_goc"] = "Nguồn tổng hợp đã sửa"  # chỉ đổi metadata, không đổi nội dung
            ghi_chunk(kho, chunks)  # mô phỏng ingest cập nhật metadata
            kho.nap()  # dựng/kiểm tra ứng viên rồi chuyển
            self.assertNotEqual(kho.phien_ban, phien_ban_cu)  # cache nguồn cũ không còn hợp lệ
            self.assertIn(ten_cu, tt.cac_collection)  # index cũ vẫn còn nguyên trên DB giả
            self.assertEqual(tt.xoa_collection + tt.xoa_id, [])  # không xóa collection hay record trước

    def test_loi_add_va_query_giu_manifest_va_snapshot(self):  # lỗi cả trước và sau count đều không được commit
        for nhan in ("loi_add", "loi_query"):  # hai vị trí thất bại khác nhau
            with self.subTest(nhan=nhan), kho_vector_gia() as (_, kho, tt):  # mỗi tình huống có DB sạch
                manifest = kho.chroma_dir / (T.TEN_COLLECTION + "_active.json")  # con trỏ đang hoạt động
                bytes_cu, chunks_cu, bm_cu, col_cu = manifest.read_bytes(), kho.chunks, kho.bm25, kho.collection  # snapshot và disk trước lỗi
                chunks = [dict(c) for c in kho.chunks]  # ứng viên mới
                chunks[0]["noi_dung"] += " Thông tin mới tổng hợp."  # đổi version để buộc build
                ghi_chunk(kho, chunks)  # không đụng dữ liệu RAM
                setattr(tt, nhan, True)  # bật đúng lỗi cần thử
                with self.assertRaises(OSError):  # lỗi không được bị nuốt như thành công
                    kho.nap()  # ứng viên lỗi phải bị bỏ lại, không dùng làm nguồn chính
                self.assertEqual(manifest.read_bytes(), bytes_cu)  # con trỏ cũ giữ nguyên
                self.assertTrue(kho.chunks is chunks_cu and kho.bm25 is bm_cu and kho.collection is col_cu)  # cả RAM giữ cùng snapshot cũ

    def test_jsonl_hong_trung_id_va_file_mat_khong_pha_snapshot(self):  # không coi lỗi đọc là yêu cầu xóa kiến thức
        with kho_vector_gia() as (_, kho, _):  # snapshot đã phục vụ được
            cu, phien_ban = kho.chunks, kho.phien_ban  # giữ tham chiếu cho đối chiếu
            for du_lieu in ("{json hong}\n", json.dumps(cu[0]) + "\n" + json.dumps(cu[0]) + "\n"):  # một dòng hỏng hoặc ID lặp
                kho.file_chunks.write_text(du_lieu, encoding="utf-8")  # chỉ sửa kho test
                with self.assertRaises(T.LoiDocFile):  # lỗi JSON/ID phải nổi lên
                    kho.nap()  # không commit danh sách bị cắt thiếu record
                self.assertIs(kho.chunks, cu)  # vẫn đọc được bản tốt trước đó
            kho.file_chunks.unlink()  # mất file sau khi đã từng nạp
            with self.assertRaises(T.LoiDocFile):  # không tạo snapshot rỗng ngoài ý muốn
                kho.nap()  # caller sẽ ghi cảnh báo giữ bản cũ
            self.assertEqual(kho.phien_ban, phien_ban)  # cache bản tốt vẫn hợp lệ

    def test_bm25_loi_khong_chuyen_manifest(self):  # BM25 cũng phải thành công trước khi chuyển Chroma
        with kho_vector_gia() as (_, kho, _):  # index hợp lệ
            manifest = kho.chroma_dir / (T.TEN_COLLECTION + "_active.json")  # con trỏ cũ
            truoc = manifest.read_bytes()  # bytes mốc
            chunks = [dict(c) for c in kho.chunks]  # tránh sửa RAM đang hoạt động
            chunks[0]["noi_dung"] += " alpha mới"  # thay version
            ghi_chunk(kho, chunks)  # ứng viên mới trên disk
            with patch.object(T, "BM25Don", side_effect=MemoryError("loi_gia")):  # chỉ gây lỗi bước dựng BM25
                with self.assertRaises(MemoryError):  # không che lỗi thành kho trống
                    kho.nap()  # manifest chưa được thay vì BM25 chuẩn bị trước Chroma
            self.assertEqual(manifest.read_bytes(), truoc)  # vẫn trỏ đúng index trước đó

    def test_batch_64_va_kho_rong_hop_le(self):  # giới hạn peak ingest và hỗ trợ kho rỗng có chủ đích
        with kho_vector_gia() as (_, kho, tt):  # dùng chính API count/query giả đã kiểm tra
            chunks = [{"id": f"td-{i}", "noi_dung": f"Áp lực thi cử và nghỉ ngơi hợp lý mục {i}", "file": "cbt/gia.docx"} for i in range(129)]  # đủ lớn để đi qua ba lô
            ghi_chunk(kho, chunks)  # thay kho mẫu bằng dữ liệu tổng hợp
            tt.lo_add.clear()  # chỉ đếm lô trong lần build này
            self.assertEqual(kho.nap(), 129)  # đủ record trước khi chuyển
            self.assertEqual(tt.lo_add, [64, 64, 1])  # không embed/add cả corpus cùng lúc
            kho.file_chunks.write_text("", encoding="utf-8")  # file rỗng thật là yêu cầu có chủ đích khác với file bị mất
            self.assertEqual(kho.nap(), 0)  # snapshot rỗng được commit hợp lệ
            self.assertEqual(kho.tim("áp lực thi cử"), [])  # không bịa citation khi kho rỗng

    def test_reader_cho_writer_roi_doc_snapshot_hoan_chinh(self):  # không ghép metadata cũ với vector mới khi nạp song song
        with kho_vector_gia() as (_, kho, _):  # khóa RLock thật trong lớp production
            da_dung, cho_tiep = threading.Event(), threading.Event()  # hai mốc đồng bộ, không chờ vô hạn
            embedding_cu = kho.embedding_fn  # giữ hàm vector giả để trả sau khi test
            def embedding_dung(ds):  # tạm dừng đúng lúc đang dựng index mới
                if any("MOI_GIA" in d for d in ds):  # chỉ dừng bản mới, không dừng query cũ
                    da_dung.set()  # báo writer đang giữ khóa
                    if not cho_tiep.wait(2):  # mọi đường test đều có thời hạn
                        raise TimeoutError("writer_test_timeout")  # không treo bộ test nếu assertion lỗi
                return embedding_cu(ds)  # vẫn giữ cùng giao thức vector
            kho.embedding_fn = embedding_dung  # chỉ thay dependency của kho test
            chunks = [dict(c) for c in kho.chunks]  # bản mới độc lập RAM
            chunks[0]["noi_dung"] += " MOI_GIA"  # làm hash đổi
            ghi_chunk(kho, chunks)  # đưa ứng viên lên disk
            with ThreadPoolExecutor(max_workers=2) as pool:  # một writer và một reader thật
                writer = pool.submit(kho.nap)  # writer giữ khóa khi bắt đầu build
                try:  # luôn mở chốt trong finally để không treo executor
                    self.assertTrue(da_dung.wait(1))  # chờ writer vào đúng chỗ cần kiểm tra
                    reader = pool.submit(kho.tim, "áp lực thi cử", 3)  # reader phải chờ snapshot commit
                    with self.assertRaises(ChoQuaLau):  # không được đọc giữa bước build
                        reader.result(timeout=0.03)  # chỉ chờ 30 ms, không đo hiệu năng từ con số này
                finally:  # nhả writer dù assertion nào thất bại
                    cho_tiep.set()  # writer được phép xác minh rồi commit
                writer.result(timeout=2)  # build phải kết thúc hữu hạn
                self.assertIsInstance(reader.result(timeout=2), list)  # reader tiếp tục bình thường sau commit


class KiemThuPipelineVaGhep(unittest.TestCase):  # kiểm tra quyền nguồn, cache và citation của các nguồn chung
    def test_pdf_du_phong_bang_pypdf(self):  # không chỉ thử Poppler rồi coi là đã thử dependency pypdf
        with patch.object(T, "BO_DOC_PDF", [("pypdf", T._doc_pypdf)]):  # buộc dùng bộ đọc dự phòng đang được kiểm tra
            N.test_1_doc_duoc_pdf_va_docx_co_van_ban()  # đọc PDF/DOCX mẫu thật và kiểm tra đủ hai trang
            N.test_6_metadata_nguon_duoc_giu_va_tra_ve()  # kiểm tra citation trang 2 của PDF và DOCX không bịa trang

    def test_doi_nguon_va_quyen_khong_can_doc_lai_docx(self):  # metadata phải cập nhật cả khi bytes DOCX giữ nguyên
        with tempfile.TemporaryDirectory() as duong:  # chỉ dùng nguồn tổng hợp
            goc = Path(duong)  # gốc test
            nguon, data, _ = N.nap_mau(goc)  # nạp thành công lần đầu
            manifest = nguon / "nguon_tai_lieu.json"  # khai báo của người quản lý kho
            manifest.write_text(json.dumps({"cbt/tai_cau_truc.docx": {"duoc_phep": False, "nguon": "Nguồn A"}}), encoding="utf-8")  # cấm dùng nhưng không yêu cầu xóa dữ liệu
            with patch.object(T, "xu_ly_file", side_effect=AssertionError("khong_duoc_parse_lai")):  # mọi file nguồn không đổi
                T.chay_nap(nguon, data, in_ra=lambda *_: None)  # chỉ cập nhật metadata/cờ quyền
            kho = N.mo_kho(data)  # mở snapshot sau khi ingest
            self.assertEqual(kho.tim("tái cấu trúc nhận thức"), [])  # chunk bị cấm không làm bằng chứng
            cs, _ = T.doc_jsonl(kho.file_chunks)  # vẫn có dữ liệu để hoàn tác
            self.assertTrue(any(c.get("file") == "cbt/tai_cau_truc.docx" for c in cs))  # không xóa chunk nguồn bị cấm
            manifest.write_text(json.dumps({"cbt/tai_cau_truc.docx": {"duoc_phep": True, "nguon": "Nguồn B"}}), encoding="utf-8")  # cho phép lại bằng quyết định mới
            T.chay_nap(nguon, data, in_ra=lambda *_: None)  # không cần thay nội dung Word
            kho.nap()  # áp dụng version mới
            self.assertEqual(kho.tim("tái cấu trúc nhận thức")[0]["metadata"]["nguon_goc"], "Nguồn B")  # nguồn cũ không được đi theo citation mới

    def test_kho_jsonl_hong_pipeline_khong_ghi_de(self):  # giữ chứng cứ hỏng thay vì loại dòng rồi ghi mất bản gốc
        with tempfile.TemporaryDirectory() as duong:  # dữ liệu riêng
            nguon, data, _ = N.nap_mau(Path(duong))  # kho đã có tài liệu tốt
            tep = data / "tai_lieu_rag/chunks.jsonl"  # file cần bảo vệ
            tep.write_text(tep.read_text(encoding="utf-8") + "{hong}\n", encoding="utf-8")  # thêm dòng lỗi
            truoc = tep.read_bytes()  # bytes cần được giữ nguyên khi ingest thất bại
            with self.assertRaises(T.LoiDocFile):  # không được báo thành công
                T.chay_nap(nguon, data, in_ra=lambda *_: None)  # pipeline dừng trước bước ghi
            self.assertEqual(tep.read_bytes(), truoc)  # không mất dòng/file dù kho đang hỏng

    def test_ban_trung_con_quyen_khong_bi_nguon_cam_che_mat(self):  # bản cấm được giữ để hoàn tác nhưng không được cản bản còn quyền làm evidence
        with tempfile.TemporaryDirectory() as duong:  # hai DOCX mẫu riêng, không có tài liệu thật
            goc = Path(duong)  # dữ liệu test
            nguon = N.dung_kho(goc)  # tạo ba thư mục nguồn
            N.tao_docx(nguon / "cbt/a.docx", N.CAU_VI_DU, "bản A")  # A đứng trước trong thứ tự đường dẫn mà pipeline Claude dùng khi lọc trùng
            N.tao_docx(nguon / "tam_ly_hoc_duong/b.docx", N.CAU_VI_DU, "bản B")  # nội dung giống A nhưng byte/nguồn khác
            data = goc / "data"  # dữ liệu riêng của test
            T.chay_nap(nguon, data, in_ra=lambda *_: None)  # lần đầu chỉ giữ một bản nội dung như chính sách cũ
            kho = N.mo_kho(data)  # snapshot ban đầu
            so_ban_dau = len(kho.chunks)  # số nội dung khác nhau
            manifest = nguon / "nguon_tai_lieu.json"  # khai báo quyền cho hai bản
            manifest.write_text(json.dumps({"cbt/a.docx": {"duoc_phep": False}, "tam_ly_hoc_duong/b.docx": {"duoc_phep": True}}), encoding="utf-8")  # khóa A, B vẫn được dùng
            T.chay_nap(nguon, data, in_ra=lambda *_: None)  # phải nhận B dù kho còn chunk A bị cấm
            kho.nap()  # chuyển sang snapshot có nguồn hợp lệ
            self.assertEqual(kho.tim("áp lực thi cử học sinh")[0]["metadata"]["file"], "tam_ly_hoc_duong/b.docx")  # không mất khả năng trả lời vì bản trùng bị cấm
            self.assertTrue(any(c.get("file") == "cbt/a.docx" for c in T.doc_jsonl(kho.file_chunks)[0]))  # A vẫn còn trên disk để hoàn tác
            manifest.write_text(json.dumps({"cbt/a.docx": {"duoc_phep": True}, "tam_ly_hoc_duong/b.docx": {"duoc_phep": True}}), encoding="utf-8")  # cho phép cả hai bản trở lại
            T.chay_nap(nguon, data, in_ra=lambda *_: None)  # chỉ đổi metadata khi có thể
            kho.nap()  # lọc trùng sau khi kiểm tra quyền
            self.assertEqual(len(kho.chunks), so_ban_dau)  # không đưa hai bản cùng nội dung vào top_k

    def test_khoa_ghi_chan_hai_lenh(self):  # ingest và hoàn tác không được chạy chồng nhau
        with tempfile.TemporaryDirectory() as duong:  # thư mục tạm
            data = Path(duong)  # không có khóa thật của người dùng
            with T.khoa_ghi_kho(data):  # lệnh thứ nhất giữ khóa
                with self.assertRaises(T.LoiDocFile):  # lệnh thứ hai phải dừng hữu hạn
                    with T.khoa_ghi_kho(data):  # không được vào vùng ghi
                        self.fail("Khóa độc quyền không hoạt động")  # nếu vào được nghĩa là test thất bại
            self.assertFalse((data / "tai_lieu_rag/.nap.lock").exists())  # khóa phải nhả sau lệnh đầu

    def test_reload_tai_lieu_khi_van_ban_cu_khong_doi_va_cache(self):  # đường no-op của kho cũ không được bỏ qua nguồn tài liệu
        with tempfile.TemporaryDirectory() as duong:  # không dùng DB thật
            _, data, _ = N.nap_mau(Path(duong))  # ingest lần đầu
            kho = N.mo_kho(data)  # BM25 thật, không Chroma
            ns = moi_truong_main(Path(duong), kho)  # reload/retrieve thật từ main
            cache, cu = ns["_BOUNDED_RETRIEVAL_CACHE"], ns["KNOWLEDGE"]  # mốc cache và snapshot văn bản
            ns["retrieve"]("áp lực thi cử", 3)  # tạo cache miss rồi lưu kết quả
            self.assertTrue(cache.rows)  # thực sự đã cache, không kiểm tra giả
            ns["reload_knowledge"]()  # cả hai nguồn không đổi
            self.assertTrue(cache.rows)  # không xóa cache hợp lệ
            chunks = [dict(c) for c in kho.chunks]  # bản mới chỉ đổi metadata tài liệu
            chunks[0]["muc"] = "Mục thay đổi để thử cache"  # không đổi file văn bản cũ
            ghi_chunk(kho, chunks)  # ứng viên JSONL
            ns["reload_knowledge"]()  # phải nạp tài liệu trước nhánh return no-op của văn bản
            self.assertIs(ns["KNOWLEDGE"], cu)  # kho cũ không dựng lại
            self.assertFalse(cache.rows)  # cache tài liệu phiên bản cũ đã bị vô hiệu
            ns["retrieve"]("áp lực thi cử", 3)  # cache phiên bản mới
            kho.file_chunks.write_text("{hong}\n", encoding="utf-8")  # lỗi ingest sau đó
            ns["reload_knowledge"]()  # nguồn phụ giữ snapshot tốt, nguồn cũ vẫn hoạt động
            self.assertTrue(cache.rows and kho.loi_nap_cuoi)  # cache đúng snapshot cũ không mất, admin được biết lỗi

    def test_uu_tien_nguon_chuan_va_citation_khong_mat(self):  # nguồn mới không lấn tài liệu chuẩn và metadata qua agent/API
        with tempfile.TemporaryDirectory() as duong:  # kho mẫu
            _, data, _ = N.nap_mau(Path(duong))  # đọc tài liệu thật dạng mẫu
            chuan = [{"text": "Nguồn chuẩn tổng hợp", "source": "standard_knowledge", "score": 0.01, "evidence_id": "sgk-1"}]  # cố tình cho điểm thấp để thử chính sách giữ chỗ
            ns = moi_truong_main(Path(duong), N.mo_kho(data), chuan)  # lấy retrieve thật
            self.assertEqual(ns["retrieve"]("áp lực thi cử", 1)[0]["source"], "standard_knowledge")  # top_k=1 vẫn ưu tiên nguồn chuẩn liên quan đã được kho chuẩn trả về
            docs = [d for d in ns["retrieve"]("áp lực thi cử", 3) if d["source"].startswith("kho_du_lieu:")]  # tìm citation mới từ DOCX
            self.assertTrue(docs)  # test không được qua bằng danh sách rỗng
            vung = {}  # trích hàm chuyển evidence thật
            assign = lay_khai_bao("_assign_evidence", "rag_agent.py", vung)  # không viết lại phép chuyển metadata trong test
            state = {"graded_relevant_docs": docs}  # đầu vào giống sau grade thành công
            assign(state)  # chuyển sang evidence của AgentResult
            chat = next(n for n in ast.parse((GOC / "main.py").read_text()).body if getattr(n, "name", None) == "chat")  # đọc chính hàm API đang bàn giao
            response = next(n for n in ast.walk(chat) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "ChatResponse")  # chọn phần tạo ChatResponse
            bieu_thuc = next(k.value for k in response.keywords if k.arg == "evidence")  # lấy đúng biểu thức evidence sẽ trả trình duyệt
            api_evidence = eval(compile(ast.Expression(bieu_thuc), "main-evidence", "eval"), {"contexts": state["evidence"]})  # chỉ đánh giá listcomp, không chạy route hay auth giả
            self.assertEqual(api_evidence[0]["metadata"], docs[0]["metadata"])  # file/trang/nguồn gốc không mất qua hai lần chuyển
            self.assertIsNone(api_evidence[0]["metadata"]["trang_bat_dau"])  # DOCX không tự sinh số trang

    def test_ma_nghiep_vu_nhay_cam_giu_nguyen(self):  # đây là kiểm tra tĩnh, không gọi là test SOS/DASS end-to-end
        moc = json.loads((GOC / "toi_uu/cap_nhat_rag/moc_doi_chieu.json").read_text(encoding="utf-8"))  # đọc nguyên mốc đã khóa bằng UTF-8 để không phụ thuộc bảng mã Windows
        for tep, cac_ham in moc.items():  # kiểm tra main và agent độc lập
            nodes = {n.name: n for n in ast.parse((GOC / tep).read_text(encoding="utf-8")).body if hasattr(n, "name")}  # đọc code tiếng Việt bằng UTF-8 và kiểm tra cú pháp trước khi so
            for ten, du_kien in cac_ham.items():  # SOS, DASS, persona, admin, lịch sử, garden và graph
                thuc_te = dau_van_tay_ast_theo_moc_312(nodes[ten])  # chuẩn hóa riêng khác biệt AST 3.11/3.12 rồi so cùng mốc cũ, không bỏ kiểm tra hàm nghiệp vụ
                self.assertEqual(thuc_te, du_kien, f"{tep}:{ten}")  # nghiệp vụ đổi ngoài kế hoạch phải làm test thất bại

    def test_script_tai_smoke_xuat_duoc_bao_cao(self):  # lỗi ở bước lưu kết quả cũng phải bị bắt trong unit test
        with tempfile.TemporaryDirectory() as duong:  # không ghi đè số đo 80 tác vụ đã lưu
            dich = Path(duong) / "smoke.json"  # báo cáo riêng cho test một request
            kq = subprocess.run([sys.executable, "tests/thu_tai_rag_offline.py", "--rounds", "1", "--max-users", "1", "--mock-ms", "0", "--out", str(dich)], cwd=GOC, capture_output=True, text=True, timeout=20)  # chạy script thật nhưng không thể gọi mạng/provider thật
            self.assertEqual(kq.returncode, 0, kq.stderr)  # phát hiện lỗi callback/bộ đếm/ghi JSON thay vì chỉ kiểm tra các hàm con
            bao_cao = json.loads(dich.read_text())  # kết quả phải thực sự tồn tại và parse được
            self.assertEqual((bao_cao["real_llm_requests"], bao_cao["provider_retries"]), (0, 0))  # không dùng API thật hay retry khi mock thành công
            self.assertEqual(bao_cao["stages"][0]["requests"], 1)  # đúng ngân sách smoke, không tự tăng đến 80


class KiemThuAgentVaLifespan(unittest.IsolatedAsyncioTestCase):  # chạy coroutine thật, chỉ giả dependency mạng/ứng dụng còn thiếu
    def vung_agent(self, dap_an=None):  # tạo vùng cho các node chấm/finalize thật
        async def invoke(*a, **k):  # fake provider: không có API key và không thể gọi mạng
            return json.dumps(dap_an) if dap_an is not None else None  # None mô phỏng lỗi hạ tầng/JSON rỗng
        async def grade(*a, **k):  # cùng kết quả giả cho bước hallucination
            return dap_an, None  # test logic xử lý kết quả, không chấm độ đúng của model thật
        ns = {"logger": logging.getLogger("test.agent"), "BaseModel": BaseModel, "Field": Field, "_invoke_llm": invoke, "_grade_hallucination_once": grade, "_safe_json_loads": lambda s: json.loads(s) if s else None}  # không import LangGraph/main
        for ten in ("HallucinationGraderOutput", "AnswerRelevanceGraderOutput", "DocumentGraderOutput"):  # schema Pydantic thật
            lay_khai_bao(ten, "rag_agent.py", ns)  # giữ nguyên cách kiểm tra dữ liệu grader
        for ten in ("BASE_SAFETY_KNOWLEDGE", "SAFE_FALLBACK_MESSAGE", "UNVERIFIED_RAG_FALLBACK_MESSAGE", "_HALLUCINATION_MAX_TOKENS_ATTEMPTS", "_HALLUCINATION_RETRY_SUFFIX", "_GRADE_SYSTEM_PROMPT", "_RELEVANCE_SYSTEM_PROMPT"):  # prompt/fallback thật lấy từ mã
            ns[ten] = hang_so_agent(ten)  # không dựng một thông báo khác chỉ để test qua
        ns.update({"sanitize_rag_data": lambda s: s, "_relevance_grader_input": lambda state, answer: answer, "IMMEDIATE_SAFETY_MESSAGE": "THONG_DIEP_SOS_GIA", "infrastructure_fallback_reply": lambda: "LOI_KET_NOI_GIA"})  # SOS giả chỉ kiểm tra thứ tự ưu tiên, không đưa nội dung hỗ trợ y tế vào test
        for ten in ("_assign_evidence", "node_grade_documents", "node_generate", "node_hallucination_check", "node_relevance_check", "node_finalize", "_make_route_after_grade", "_make_route_after_hallucination", "_make_route_after_relevance"):  # chính các hàm đã chỉnh sửa
            lay_khai_bao(ten, "rag_agent.py", ns)  # thân node giữ nguyên code bản bàn giao
        return ns  # mỗi test có vùng không dùng chung mutable state

    async def test_grader_loi_khong_tu_nhan_da_kiem_chung(self):  # cả hallucination và relevance mất kết quả đều fail về thông báo rõ
        ns = self.vung_agent()  # provider trả None
        deps = SimpleNamespace(is_casual_fn=lambda q: False, max_generation_retries=1)  # câu hỏi kiến thức có thể có claim
        state = {"question": "Câu hỏi kiến thức giả", "route": "knowledge", "generation": "Câu trả lời giả.", "graded_relevant_docs": [{"text": "Tài liệu giả"}]}  # generation có thật, chỉ chấm bị lỗi
        await ns["node_hallucination_check"](state, deps)  # chạy xử lý schema lỗi thật
        self.assertFalse(state["is_grounded"])  # không được tự coi là grounded=True
        self.assertEqual(ns["_make_route_after_hallucination"](deps)(state), "fallback")  # không sinh/chấm lại vì lỗi hạ tầng
        await ns["node_finalize"](state, deps)  # trả câu fallback của bản sửa
        self.assertTrue(state["fallback_used"] and not state["evidence"] and not state["graded_relevant_docs"])  # main không dựng lại citation giả cho fallback
        self.assertEqual(state["final_answer"], ns["UNVERIFIED_RAG_FALLBACK_MESSAGE"])  # thông báo đúng lý do chưa kiểm chứng
        state = {"question": "Câu hỏi giả", "route": "knowledge", "generation": "Câu giả", "is_grounded": True}  # lỗi riêng bước relevance sau grounding thành công
        await ns["node_relevance_check"](state, deps)  # provider vẫn None
        self.assertEqual(ns["_make_route_after_relevance"](deps)(state), "fallback")  # không retry vòng mới

    async def test_grade_tai_lieu_loi_khong_goi_generate_tiep(self):  # kiểm tra giới hạn API khi bộ chấm tài liệu hỏng
        ns = self.vung_agent()  # không có JSON kết quả
        deps = SimpleNamespace(max_retrieve_retries=1, max_query_expansions=2)  # giữ ngân sách cũ
        state = {"question": "Kiến thức giả", "route": "knowledge", "documents": [{"text": "Tài liệu giả"}], "retrieve_attempts": 1}  # không phải lỗi kho rỗng
        await ns["node_grade_documents"](state, deps)  # phải nhận biết None không phải kết quả rỗng hợp lệ
        self.assertTrue(state["grading_unavailable"])  # đánh dấu đúng loại thất bại
        self.assertEqual(ns["_make_route_after_grade"](deps)(state), "fallback")  # không retrieve/grade lại cùng lỗi
        await ns["node_generate"](state, deps)  # guard mới chạy trước mọi dependency khác của generate
        self.assertEqual(state["generation"], "")  # không gọi LLM để tạo câu chưa thể kiểm chứng

    async def test_cham_dat_va_chat_thuong_van_hoat_dong(self):  # tránh sửa lỗi bằng cách buộc mọi câu đều fallback
        ns = self.vung_agent({"grounded": True, "reason": "Đã đối chiếu mẫu"})  # một lần chấm grounding hợp lệ
        deps = SimpleNamespace(is_casual_fn=lambda q: False)  # không bypass vì câu xã giao
        state = {"question": "Câu giả", "route": "knowledge", "generation": "Đáp án mẫu", "graded_relevant_docs": [{"text": "Nguồn mẫu", "metadata": {"ten_file": "mau.pdf", "trang_bat_dau": 2}}]}  # câu trả lời có bằng chứng
        await ns["node_hallucination_check"](state, deps)  # grounded=True có căn cứ từ kết quả chấm
        state["is_relevant"] = True  # relevance thành công độc lập; lỗi relevance được test riêng
        await ns["node_finalize"](state, deps)  # nhánh thông qua thật
        self.assertFalse(state["fallback_used"])  # vẫn trả câu trả lời đã chấm đạt
        self.assertEqual(state["evidence"][0]["metadata"]["trang_bat_dau"], 2)  # citation vẫn có trang
        state = {"question": "Chào Hân", "route": "simple", "generation": "Hân đây nè", "graded_relevant_docs": []}  # chat thường không đòi evidence tài liệu
        await ns["node_hallucination_check"](state, deps)  # giữ nhánh bypass cũ
        await ns["node_relevance_check"](state, deps)  # không gọi provider cho lời chào
        await ns["node_finalize"](state, deps)  # vẫn cho qua như trước
        self.assertEqual(state["final_answer"], "Hân đây nè")  # persona/generation không bị thay câu cứng

    async def test_sos_uu_tien_truoc_loi_kiem_chung(self):  # không để thông báo API lỗi che thông điệp SOS đã chọn
        ns = self.vung_agent()  # trạng thái lỗi grader giả
        state = {"safety_tier": "red", "grading_unavailable": True, "route": "knowledge"}  # đồng thời có hard gate và lỗi hạ tầng
        await ns["node_finalize"](state, SimpleNamespace())  # chính hàm finalize production
        self.assertEqual(state["final_answer"], "THONG_DIEP_SOS_GIA")  # SOS thắng, không bị câu fallback RAG thay thế

    async def test_lifespan_startup_shutdown_va_ham_ram_thuong(self):  # phát hiện decorator đặt nhầm mà py_compile không bắt được
        duoc_goi = []  # ghi trình tự đóng client giả
        class Client:  # không mở kết nối thật
            async def close(self):  # cùng API manager/client stream
                duoc_goi.append("close")  # đếm số lần shutdown giải phóng tài nguyên
        ns = {"asynccontextmanager": asynccontextmanager, "logger": logging.getLogger("test.life"), "log_process_memory": lambda label: duoc_goi.append(label), "_supabase_diagnostic": lambda: {}, "_supabase_configured": lambda: False, "key_manager": Client(), "_STREAM_CLIENTS": {"fake": Client()}}  # không gọi Supabase hay auth thật
        lifespan = lay_khai_bao("lifespan", "main.py", ns, bo_decorator=False)  # giữ nguyên @asynccontextmanager để test FastAPI contract
        async with lifespan(None):  # cách FastAPI sử dụng lifespan thật
            self.assertEqual(duoc_goi, ["startup"])  # startup đo đúng một lần trước yield
        self.assertEqual(duoc_goi, ["startup", "close", "close"])  # cả manager và stream client đóng đúng một lần
        ram_ns = {"Path": Path, "time": time, "os": os, "logger": logging.getLogger("test.ram"), "_MEMORY_MEASUREMENT_STARTED": time.monotonic()}  # phụ thuộc của bộ đo thật
        ham_ram = lay_khai_bao("log_process_memory", "main.py", ram_ns, bo_decorator=False)  # giữ decorator thật nếu ai đặt nhầm lại
        self.assertIsNone(ham_ram("test_offline"))  # phải chạy như hàm thường, không trả AsyncContextManager chưa thực thi

    async def test_do_ram_windows_khong_can_proc(self):  # chạy nhánh Windows bằng psutil giả, không gọi là test trên Windows thật
        log = Mock()  # ghi lại số đo thay vì in log
        process = SimpleNamespace(memory_info=lambda: SimpleNamespace(rss=2 * 1024 * 1024, peak_wset=3 * 1024 * 1024))  # giả RSS 2 MiB và peak 3 MiB
        ns = {"Path": lambda p: SimpleNamespace(is_file=lambda: False), "time": time, "os": os, "logger": log, "_MEMORY_MEASUREMENT_STARTED": time.monotonic()}  # buộc không có /proc như máy Windows
        ram = lay_khai_bao("log_process_memory", "main.py", ns, bo_decorator=False)  # test đúng hàm bản sửa
        with patch.dict(sys.modules, {"psutil": SimpleNamespace(Process=lambda pid: process)}):  # chỉ thay dependency đo RAM
            ram("windows_gia")  # không ném lỗi khi /proc không tồn tại
        log.info.assert_called_once()  # phải có số đo chứ không chỉ nuốt lỗi rồi trả None
        self.assertEqual(log.info.call_args.args[2:4], ("2048 kB", "3072 kB"))  # đổi byte/kB đúng, giữ RSS và peak tách biệt


if __name__ == "__main__":  # chạy trực tiếp không cần pytest
    unittest.main()  # trả mã lỗi khác 0 nếu bất kỳ test mới nào hỏng
"""Dụng cụ kiểm thử từng phần, không giả vờ khởi động đầy đủ Hân.
Đầu vào: tên hàm trong main/agent và dependency giả. Đầu ra: chính hàm đó chạy trong vùng test.
Dùng từ test_ghep_rag.py/thu_tai_rag_offline.py; không dùng module này trong production.
"""
from __future__ import annotations  # kiểu gợi ý không buộc import các module nội bộ đang thiếu
import __future__  # cờ biên dịch giúp trích hàm có annotation mà không đổi thân hàm
import ast  # đọc cấu trúc Python thật thay vì regex thay thân hàm
import hashlib  # khóa cache và phép đối chiếu không chứa câu hỏi nguyên văn
import logging  # logger test chỉ cần metadata, không có chat/tài khoản thật
import re  # cung cấp re.split cho reload_knowledge thật
import sys  # tìm đúng file của gói đang kiểm thử
import threading  # dùng RLock thật giống backend
import time  # thời gian cache và truy xuất
from pathlib import Path  # định vị main từ thư mục tests
from types import SimpleNamespace  # chỉ giả phụ thuộc bên ngoài, không chép lại thuật toán RAG

GOC = Path(__file__).resolve().parents[1]  # gốc gói có main.py, rag_agent.py và toi_uu/
sys.path.insert(0, str(GOC))  # cho phép chạy file test trực tiếp
import nap_tai_lieu_rag as T  # pipeline và BM25 thật của bản ghép
from toi_uu.han_perf.bo_nho_dem import RetrievalCache  # dùng cache thật
from toi_uu.han_perf.chi_muc_tri_thuc import content_version  # cùng cách băm kho văn bản trong main


def lay_khai_bao(ten: str, tep: str, vung: dict, bo_decorator: bool = True):  # trích hàm/lớp bằng đúng tên đã thấy trong nguồn
    cay = ast.parse((GOC / tep).read_text(encoding="utf-8"))  # đọc bản đang bàn giao, không lấy bản main cũ
    nut = next(n for n in cay.body if getattr(n, "name", None) == ten)  # không thay code bên trong hàm cần kiểm thử
    if bo_decorator:  # router FastAPI không cần đăng ký khi kiểm thử riêng thân hàm
        nut.decorator_list = []  # test lifespan có thể yêu cầu giữ decorator thật
    mod = ast.Module(body=[nut], type_ignores=[])  # tạo module chỉ chứa đúng khai báo cần chạy
    exec(compile(mod, tep, "exec", flags=__future__.annotations.compiler_flag), vung)  # annotations giữ dạng chuỗi, không đòi dependency server thiếu
    return vung[ten]  # trả chính callable/lớp lấy từ source


def hang_so_agent(ten: str):  # lấy fallback/prompt thật mà không import LangGraph
    cay = ast.parse((GOC / "rag_agent.py").read_text(encoding="utf-8"))  # không nạp module mạng
    nut = next(n for n in cay.body if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == ten for t in n.targets))  # chọn phép gán cấp cao nhất
    return ast.literal_eval(nut.value)  # chỉ chấp nhận literal, không chạy mã khởi tạo của ứng dụng


def moi_truong_main(goc_tam: Path, kho: T.KhoTaiLieuRag, ket_qua_chuan: list | None = None) -> dict:  # dựng phụ thuộc nhỏ cho reload/retrieve thật
    file_kien_thuc = goc_tam / "tam_ly_hoc_duong.txt"  # dữ liệu thử riêng, không đọc kho học sinh
    file_kien_thuc.write_text("[CHỦ ĐỀ: Thi cử]\nChia nhỏ mục tiêu ôn tập và nghỉ ngơi hợp lý.", encoding="utf-8")  # một tài liệu cũ để thử gộp nguồn
    chuan = ket_qua_chuan or []  # đầu ra giả của module kho chuẩn chưa được cung cấp
    vung = {  # mỗi test có vùng biến riêng, không trộn tài khoản/corpus giữa test
        "re": re, "time": time, "hashlib": hashlib, "logger": logging.getLogger("test.rag"),  # các tiện ích thuần dùng trong thân hàm thật
        "_RAG_SNAPSHOT_LOCK": threading.RLock(), "KNOWLEDGE_FILE": file_kien_thuc, "_KNOWLEDGE_VERSION": "",  # khóa thật và phiên bản ban đầu
        "KNOWLEDGE": [], "_KNOWLEDGE_POSITIONS": {}, "_chroma_collection": None, "_bm25_index": None,  # nhánh văn bản sẽ dùng lexical dự phòng được ghi rõ
        "BM25Okapi": None, "normalize": T.chuan_hoa_don_gian, "content_version": content_version, "chromadb": None,  # test này không cài/chạy Chroma thật
        "score_chunk": lambda q, c: 0.2, "KNOWLEDGE_STANDARD_STORE": SimpleNamespace(search=lambda q, top_k: chuan[:top_k]),  # điểm giả chỉ để kiểm tra ưu tiên nguồn, không chấm chất lượng
        "KHO_TAI_LIEU": kho, "gop_ket_qua_tai_lieu": T.gop_ket_qua_tai_lieu,  # kho PDF/DOCX và phép gộp thật
        "LocalHashEmbeddingFunction": SimpleNamespace(_embed_one_cached=SimpleNamespace(cache_clear=lambda: None)),  # tránh cache embedding của kho nguồn không có mặt
        "_BOUNDED_RETRIEVAL_CACHE": RetrievalCache(),  # kiểm tra invalidation bằng cache production thật
    }  # hết các phụ thuộc tối thiểu của hàm được trích
    for ten in ("_retrieve_uncached", "retrieve", "reload_knowledge"):  # nạp lần lượt các hàm thật sẽ gọi lẫn nhau
        lay_khai_bao(ten, "main.py", vung)  # tên hàm không bị đổi nên call graph trong main được giữ
    vung["reload_knowledge"]()  # tạo snapshot đầu như startup, không import toàn server
    return vung  # test có thể thay file rồi gọi reload/retrieve lại

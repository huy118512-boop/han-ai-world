# -*- coding: utf-8 -*-
"""nap_tai_lieu_rag.py — nạp PDF/DOCX trong kho_du_lieu/ vào RAG của Hân AI.

Chia làm 2 phần độc lập:
  1) PIPELINE (chạy bằng dòng lệnh): đọc file -> làm sạch -> chia chunk -> ghi chunks.jsonl.
  2) KHO TRUY XUẤT (main.py dùng): đọc chunks.jsonl -> BM25 + Chroma (collection RIÊNG) -> tim().
Module này KHÔNG import main.py (tránh vòng import) và KHÔNG đụng vào collection cũ.
Đầu vào: tài liệu nguồn hoặc chunks.jsonl đã chuẩn bị. Đầu ra: kho chunk và kết quả có citation.
Cách dùng: python nap_tai_lieu_rag.py --kiem-tra; bỏ cờ này để ghi, rồi admin reload.
Index mới được kiểm tra trước khi chuyển; lỗi giữ snapshot cũ. Chỉ dùng một worker ghi index.
"""
from __future__ import annotations  # cho phép dùng kiểu gợi ý mới trên Python cũ

import argparse  # đọc tham số dòng lệnh
import hashlib  # tạo mã băm cho id chunk và file
import json  # đọc/ghi JSONL và manifest
import logging  # ghi log
import math  # dùng log cho BM25
import os  # đọc biến môi trường, os.replace
import re  # biểu thức chính quy để làm sạch văn bản
import shutil  # sao chép file khi sao lưu, tìm chương trình trên PATH
import subprocess  # gọi pdftotext
import sys  # thoát chương trình với mã lỗi
import unicodedata  # chuẩn hóa tiếng Việt về dạng NFC
import zipfile  # kiểm tra DOCX thật sự là file zip
from array import array  # lưu các cặp vị trí/tần suất bằng số nguyên gọn thay vì hàng loạt tuple Python
import threading  # khóa nạp/truy xuất để BM25, metadata và Chroma cùng một phiên bản
import uuid  # tạo tên index/file tạm riêng, không ghi đè bản index đang phục vụ
from contextlib import contextmanager  # luôn gỡ khóa ingest khi lệnh kết thúc hoặc ném lỗi
from datetime import datetime  # tạo tên file sao lưu theo giờ
from pathlib import Path  # làm việc với đường dẫn
from typing import Any, Callable  # kiểu gợi ý

logger = logging.getLogger("gia_han.tai_lieu_rag")  # logger riêng cho module này

PHIEN_BAN_PIPELINE = 2  # tăng số này khi đổi luật làm sạch/chia chunk để buộc nạp lại
TEN_COLLECTION = "han_tai_lieu_pdf_docx"  # tên collection Chroma RIÊNG (khác gia_han_knowledge)
NGUON_TAI_LIEU = "kho_du_lieu"  # giá trị trường "source" trả về cho retrieval
NGUONG_PHU_BANG_CHUNG = 0.5  # truy vấn phải được chunk phủ ít nhất 50% (theo trọng số từ hiếm) mới tính là có bằng chứng
MUC_TIEU_KY_TU = 900  # độ dài chunk mong muốn (ký tự)
TOI_DA_KY_TU = 1400  # độ dài chunk tối đa (ký tự)
TOI_THIEU_CAT_TRUOC_TIEU_DE = 450  # chunk dài hơn mức này thì được cắt trước một tiêu đề
SO_BAN_SAO_LUU_GIU = 5  # số bản sao lưu chunks.jsonl được giữ lại

# Thư mục con hợp lệ và ghi chú an toàn gắn vào chunk khi truy xuất.
THU_MUC_NGUON: dict[str, str] = {  # bảng: tên thư mục con -> ghi chú an toàn gắn vào chunk
    "tam_ly_hoc_duong": "",  # tài liệu tâm lý học đường: không cần ghi chú thêm
    "cbt": "Tài liệu tham khảo về CBT; không dùng để tự chẩn đoán hay thay thế chuyên gia.",  # thư mục cbt: không tự chẩn đoán, không thay chuyên gia
    "danh_gia_tam_ly": (  # thư mục danh_gia_tam_ly: ghi chú về bảng hỏi sàng lọc
        "Bảng hỏi sàng lọc (vd DASS-21) không phải công cụ chẩn đoán; "  # nửa đầu của câu ghi chú
        "kết quả cần chuyên gia tâm lý/y tế diễn giải."  # nửa sau của câu ghi chú
    ),  # đóng ngoặc của câu ghi chú
}  # hết bảng thư mục

# Từ nối rất phổ biến, bỏ khi so khớp (bản rút gọn; server sẽ truyền normalize() của main.py).
TU_DUNG_DON_GIAN = frozenset({  # cùng bộ từ nối với VN_STOPWORDS của main.py để dòng lệnh và server cho kết quả giống nhau
    "quá", "rất", "là", "và", "có", "của", "này", "đó", "thì", "mà", "với", "các", "một", "những", "để", "khi", "sẽ",  # các từ nối cần bỏ khi so khớp (dòng 1)
    "đã", "đang", "cũng", "vẫn", "còn", "như", "vậy", "thế", "sao", "gì", "ai", "đâu", "nào", "lắm", "nhiều", "ít",  # các từ nối (dòng 2)
    "hơn", "nhất", "mới", "cứ", "hay", "hoặc", "nếu", "vì", "do", "nên", "phải", "cần", "được", "cho", "bị", "chưa",  # các từ nối (dòng 3)
    "hết", "xíu", "chút", "không", "giờ", "hôm", "nay", "tôi", "mình", "tui", "tao", "mày", "cậu", "ơi", "à", "nhé",  # các từ nối (dòng 4)
    "nha", "nè", "rồi", "luôn", "dạ", "vâng", "ừ", "ừm", "ờ", "ạ", "á", "z", "j", "v", "ha", "hén", "khum",  # các từ nối (dòng 5)
})  # hết bộ từ nối


class LoiDocFile(Exception):  # lỗi khi không đọc nổi file (hỏng, mã hóa, sai định dạng)
    pass  # không cần thêm gì: lớp này chỉ dùng làm một loại lỗi


class KhongCoVanBan(Exception):  # file đọc được nhưng không có chữ (vd PDF scan)
    pass  # không cần thêm gì: lớp này chỉ dùng làm một loại lỗi


# ---------------------------------------------------------------- tiện ích văn bản
def chuan_hoa_don_gian(van_ban: str) -> list[str]:  # tách từ đơn giản dùng khi không có normalize của main
    van_ban = unicodedata.normalize("NFC", str(van_ban)).lower()  # về NFC và chữ thường
    van_ban = re.sub(r"[^\w\s-]", " ", van_ban, flags=re.UNICODE)  # bỏ dấu câu, giữ chữ có dấu và dấu gạch nối
    return [t for t in van_ban.split() if len(t) > 1 and t not in TU_DUNG_DON_GIAN]  # bỏ từ quá ngắn/từ nối


def bo_dau(chu: str) -> str:  # bỏ dấu tiếng Việt: "nhận thức" -> "nhan thuc"
    phan_ra = unicodedata.normalize("NFD", chu)  # tách chữ và dấu
    khong_dau = "".join(c for c in phan_ra if unicodedata.category(c) != "Mn")  # bỏ các dấu kết hợp
    return khong_dau.replace("đ", "d").replace("Đ", "D")  # đ không tách được bằng NFD nên đổi riêng


TU_DUNG_BO_DAU = frozenset(bo_dau(w) for w in TU_DUNG_DON_GIAN)  # bộ từ nối dạng không dấu


def tach_tu_kho(ham_chuan_hoa: Callable[[str], list[str]], van_ban: str) -> list[str]:  # tách từ, chẻ "dass-21", bỏ dấu để khớp cả tin nhắn gõ không dấu
    ket_qua: list[str] = []  # danh sách từ
    for t in ham_chuan_hoa(van_ban):  # từ do hàm chuẩn hóa trả về
        for x in (t.split("-") if "-" in t else [t]):  # chẻ từ ghép bằng gạch nối ("DASS-21" khớp "DASS 21")
            if len(x) <= 1 and not x.isdigit():  # chữ đơn lẻ không mang nghĩa
                continue  # bỏ
            f = bo_dau(x)  # dạng không dấu
            if f == x and f in TU_DUNG_BO_DAU:  # từ nối gõ không dấu ("la", "gi", "khong")
                continue  # bỏ
            ket_qua.append(f)  # lưu dạng không dấu để khớp mọi kiểu gõ
    return ket_qua  # trả về


def tach_tu_dung_chung(cac_chunk: list[dict[str, Any]], ham_chuan_hoa: Callable[[str], list[str]]) -> list[list[str]]:  # dùng khi nạp corpus, không thêm từ từ câu hỏi cá nhân vào bộ dùng chung
    tu_chung: dict[str, str] = {}  # trong một snapshot, mỗi từ giống nhau giữ một chuỗi Python vì chuỗi không thể bị sửa tại chỗ
    ket_qua: list[list[str]] = []  # vẫn giữ đủ thứ tự và tần suất từ của từng đoạn
    for chunk in cac_chunk:  # chỉ chuẩn hóa một đoạn đang đọc, tránh giữ mọi chuỗi lặp trước khi gộp
        tu = tach_tu_kho(ham_chuan_hoa, chunk["noi_dung"])  # giữ nguyên luật tách từ/bỏ dấu của Claude
        ket_qua.append([tu_chung.setdefault(t, t) for t in tu])  # từ đã có dùng lại cùng chuỗi, nội dung và số lần xuất hiện không thay đổi
    return ket_qua  # dict tạm tự được giải phóng, các chuỗi còn dùng được token/BM25/tập từ giữ lại


def ma_bam(chuoi: str, do_dai: int = 16) -> str:  # mã băm sha1 rút gọn
    return hashlib.sha1(chuoi.encode("utf-8")).hexdigest()[:do_dai]  # trả về do_dai ký tự hex


def sha256_file(duong_dan: Path) -> str:  # mã băm cả file để biết file có đổi không
    h = hashlib.sha256()  # tạo bộ băm
    with open(duong_dan, "rb") as f:  # mở file nhị phân
        for khoi in iter(lambda: f.read(1024 * 1024), b""):  # đọc từng khối 1MB (file có thể 48MB)
            h.update(khoi)  # đưa khối vào bộ băm
    return h.hexdigest()  # trả về chuỗi hex


def chuan_hoa_noi_dung(van_ban: str) -> str:  # dạng chuẩn để so trùng nội dung
    return " ".join(unicodedata.normalize("NFC", van_ban).lower().split())  # NFC + chữ thường + gọn khoảng trắng


# ---------------------------------------------------------------- nhận diện định dạng
def nhan_dien_dinh_dang(duong_dan: Path) -> str | None:  # dựa vào nội dung, không tin đuôi file
    try:  # bắt lỗi đọc file
        with open(duong_dan, "rb") as f:  # mở file nhị phân
            dau = f.read(8)  # đọc 8 byte đầu
    except OSError:  # không mở được
        return None  # coi như không nhận diện được
    if dau.startswith(b"%PDF"):  # PDF luôn bắt đầu bằng %PDF
        return "pdf"  # là PDF
    if dau.startswith(b"PK\x03\x04"):  # DOCX là file zip
        try:  # kiểm tra bên trong có document.xml
            with zipfile.ZipFile(duong_dan) as z:  # mở zip
                if "word/document.xml" in z.namelist():  # đúng cấu trúc Word
                    return "docx"  # là DOCX
        except zipfile.BadZipFile:  # zip hỏng
            return None  # không nhận diện được
    return None  # định dạng khác (vd .doc cũ)


# ---------------------------------------------------------------- làm sạch văn bản PDF
MAU_URL_NGOAC = re.compile(r"\((?:https?:|mailto:)[^)]*\)", re.I | re.S)  # (https://...) kể cả xuống dòng
MAU_URL_TRAN = re.compile(r"https?://\S+", re.I)  # URL trần
MAU_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")  # địa chỉ email
MAU_DIEN_THOAI = re.compile(r"\(?\d{3}\)?[-\s.]\d{3}[-\s.]\d{4}")  # số điện thoại kiểu 888-813-9613
MAU_DIEU_HUONG = re.compile(r"\(\s*/|\(\s*HTTPS?\s*:", re.I)  # dấu hiệu dòng menu web "(/..." hoặc "(HTTPS:"
MAU_TRONG_CHUONG = re.compile(r"Trong\s+ch\s?ư\s?ơ\s?ng\s+này|Trong\s+ch\s?ươ\s?ng\s+này|Trong\s+chương\s+này", re.I)  # nhãn cột bên của sách web
MAU_QUANG_CAO = re.compile(r"Hãy thay đổi ngay hôm nay.{0,600}?cho chúng tôi\.", re.S)  # lời kêu gọi đặt lịch của trang web trị liệu
MAU_BULLET = re.compile(r"^([•\-–\*·]|\d{1,2}[\.\)]|[a-z]\))\s")  # dòng bắt đầu bằng gạch đầu dòng/số thứ tự
TU_CHAN_TRANG = ("cookie", "sitemap", "sơ đồ trang web", "©", "mailto", "wilshire", "(tel:")  # rác chân trang web
NHAN_LIEN_KET_HOA = (  # cụm thường gặp trong nút liên kết/chân trang của trang web trị liệu (chỉ áp dụng cho dòng IN HOA)
    "table of contents", "continue to part", "thought record", "angeles, ca", "hoa kỳ",  # các cụm nhãn liên kết (dòng 1)
    "liên hệ với chúng tôi", "tiếp tục sang phần", "mẫu ghi chép", "phiếu ghi chép", "ví dụ về các thành phần", "bảng tính các thành phần",  # các cụm nhãn liên kết (dòng 2)
)  # hết bộ cụm
NHAN_MENU = {"chuyênngành", "điềutrị", "về", "tàinguyên", "liênhệ"}  # nhãn menu ngắn (đã bỏ khoảng trắng)
KET_CAU = (".", "!", "?", ":", ";", "”", '"', ")", "…")  # ký tự kết thúc câu


def ty_le_chu_hoa(dong: str) -> float:  # tỉ lệ chữ IN HOA trong các chữ cái của dòng
    chu = [c for c in dong if c.isalpha()]  # lấy các chữ cái
    if not chu:  # không có chữ cái
        return 0.0  # coi như 0
    return sum(c.isupper() for c in chu) / len(chu)  # đếm chữ hoa chia tổng


def la_dong_rac(dong: str) -> bool:  # True nếu dòng là menu/chân trang/số lẻ cần bỏ
    if not dong:  # dòng rỗng
        return True  # bỏ
    if re.fullmatch(r"\W*\d{1,3}\W*", dong):  # chỉ là vài chữ số (cột điểm, số trang)
        return True  # bỏ
    if re.fullmatch(r"\[\d+\]", dong):  # ký hiệu chú thích [1]
        return True  # bỏ
    thap = dong.lower()  # bản chữ thường để so từ khóa
    if any(k in thap for k in TU_CHAN_TRANG):  # có từ khóa chân trang web
        return True  # bỏ
    if re.sub(r"\s+", "", thap) in NHAN_MENU:  # là nhãn menu như "CHUYÊN NGÀNH"
        return True  # bỏ
    ty_le = ty_le_chu_hoa(dong)  # tỉ lệ chữ hoa
    if ty_le >= 0.9 and any(k in thap for k in NHAN_LIEN_KET_HOA):  # nút liên kết/địa chỉ in hoa của trang web
        return True  # bỏ
    if MAU_DIEU_HUONG.search(dong) and ty_le >= 0.8:  # dòng IN HOA có "(/" = mục menu
        return True  # bỏ
    if ty_le >= 0.9 and dong.rstrip().endswith(")"):  # phần đuôi của mục menu bị xuống dòng
        return True  # bỏ
    tu = dong.split()  # tách theo khoảng trắng
    if len(tu) >= 6 and sum(len(t) == 1 for t in tu) / len(tu) >= 0.6:  # chữ cách rời "S Á C H C B T"
        return True  # bỏ
    return False  # giữ lại


def lam_sach_dong(dong: str) -> str:  # sửa nhẹ từng dòng trước khi quyết định bỏ
    vt = dong.find("(/)")  # tìm "(/)" của tiêu đề trang web
    if vt != -1 and not any(c.islower() for c in dong[:vt]):  # phần trước toàn chữ HOA = tên trang web
        dong = dong[vt + 3:]  # chỉ giữ phần sau "(/)" (nội dung thật)
    return " ".join(dong.split())  # gọn khoảng trắng (gồm cả \xa0)


def la_tieu_de(dong: str, dong_tiep: str) -> bool:  # đoán dòng PDF có phải tiêu đề không
    if len(dong) > 80 or len(dong.split()) > 14:  # quá dài
        return False  # không phải tiêu đề
    if dong.endswith((".", ",", ";", ":", "!", "?", ")")):  # kết thúc như một câu
        return False  # không phải tiêu đề
    if not (dong[0].isupper() or dong[0].isdigit()):  # không bắt đầu bằng chữ hoa/số
        return False  # không phải tiêu đề
    if not dong_tiep:  # không có dòng sau để đối chiếu
        return True  # coi là tiêu đề
    return dong_tiep[0].isupper() or dong_tiep[0].isdigit() or bool(MAU_BULLET.match(dong_tiep))  # dòng sau mở câu mới


def thanh_doan_pdf(van_ban_trang: str) -> list[tuple[str, bool]]:  # văn bản 1 trang PDF -> các đoạn (text, la_tieu_de)
    van_ban = unicodedata.normalize("NFC", van_ban_trang).replace("\xa0", " ")  # NFC và bỏ khoảng trắng đặc biệt
    van_ban = MAU_URL_NGOAC.sub("", van_ban)  # xóa (https://...) có thể xuống dòng
    van_ban = MAU_URL_TRAN.sub("", van_ban)  # xóa URL trần
    van_ban = MAU_EMAIL.sub("", van_ban)  # xóa email (dữ liệu nhận dạng)
    van_ban = MAU_QUANG_CAO.sub(" ", van_ban)  # xóa lời kêu gọi đặt lịch
    van_ban = MAU_TRONG_CHUONG.sub(" ", van_ban)  # xóa nhãn cột bên "Trong chương này"
    van_ban = MAU_DIEN_THOAI.sub("", van_ban)  # xóa số điện thoại
    cac_dong = [lam_sach_dong(d) for d in van_ban.split("\n")]  # làm sạch từng dòng
    cac_dong = [d for d in cac_dong if not la_dong_rac(d)]  # bỏ dòng rác
    ket_qua: list[tuple[str, bool]] = []  # danh sách đoạn kết quả
    hien = ""  # đoạn đang ghép dở
    for i, dong in enumerate(cac_dong):  # duyệt từng dòng
        tiep = cac_dong[i + 1] if i + 1 < len(cac_dong) else ""  # dòng kế tiếp (nếu có)
        dang_giua_cau = bool(hien) and not hien.endswith(KET_CAU)  # đoạn trước chưa kết thúc câu
        if not dang_giua_cau and la_tieu_de(dong, tiep):  # dòng mở đầu mới và giống tiêu đề
            if hien:  # còn đoạn dở
                ket_qua.append((hien, False))  # chốt đoạn dở
                hien = ""  # làm trống
            ket_qua.append((dong, True))  # thêm tiêu đề
            continue  # sang dòng sau
        if MAU_BULLET.match(dong) and hien:  # gạch đầu dòng mới
            ket_qua.append((hien, False))  # chốt đoạn trước
            hien = ""  # làm trống
        hien = f"{hien} {dong}".strip() if hien else dong  # nối dòng bị ngắt giữa chừng
    if hien:  # còn đoạn cuối
        ket_qua.append((hien, False))  # chốt
    return ket_qua  # trả về danh sách đoạn


# ---------------------------------------------------------------- đọc file
def diem_vo_dau(cac_doan: list[tuple[str, bool]]) -> float:  # tỉ lệ "chữ cái lẻ có dấu" (dấu bị rời khỏi từ) trong văn bản đã làm sạch
    tu = " ".join(t for t, _ in cac_doan).split()  # tách thành từ
    if not tu:  # không có chữ
        return 0.0  # không vỡ
    le = [x for x in tu if len(x) == 1 and x.isalpha() and ord(x) > 127]  # chữ lẻ ngoài ASCII (ầ, ệ, ứ...)
    return len(le) / len(tu)  # tỉ lệ vỡ dấu


NGUONG_VO_DAU = 0.02  # trên mức này coi là chữ tiếng Việt bị vỡ dấu, không nạp


def _doc_pdftotext(duong_dan: Path) -> list[tuple[int, str]]:  # bộ đọc poppler `pdftotext` (giữ dấu tiếng Việt tốt nhất)
    exe = os.getenv("PDFTOTEXT_PATH", "").strip() or shutil.which("pdftotext")  # tìm chương trình
    if not exe:  # chưa cài poppler
        raise LoiDocFile("không có pdftotext (poppler) trên PATH")  # để bộ khác thử
    kq = subprocess.run([exe, "-enc", "UTF-8", str(duong_dan), "-"], capture_output=True, timeout=900)  # chạy, xuất ra stdout
    if kq.returncode != 0:  # chạy lỗi
        raise LoiDocFile(f"pdftotext lỗi: {kq.stderr.decode('utf-8', 'replace')[:200]}")  # báo lỗi
    chu = kq.stdout.decode("utf-8", "replace")  # giải mã UTF-8
    cac = chu.split("\f")  # pdftotext ngắt trang bằng ký tự form feed
    if chu.endswith("\f"):  # luôn có một mục rỗng cuối
        cac = cac[:-1]  # bỏ mục rỗng
    return [(i + 1, t) for i, t in enumerate(cac)]  # đánh số trang từ 1


def _doc_pymupdf(duong_dan: Path) -> list[tuple[int, str]]:  # bộ đọc PyMuPDF (tùy chọn; giấy phép AGPL nên không ghi vào requirements)
    try:  # nhập khi cần
        import pymupdf as mp  # tên mới
    except ImportError:  # chưa có tên mới
        try:  # thử tên cũ
            import fitz as mp  # tên cũ
        except ImportError as loi:  # không có cả hai
            raise LoiDocFile("không có PyMuPDF") from loi  # để bộ khác thử
    with mp.open(str(duong_dan)) as d:  # mở PDF
        return [(i + 1, p.get_text()) for i, p in enumerate(d)]  # lấy chữ từng trang


def _doc_pypdf(duong_dan: Path) -> list[tuple[int, str]]:  # bộ đọc pypdf (thuần Python, dễ cài nhưng hay làm vỡ dấu tiếng Việt)
    try:  # nhập khi cần
        from pypdf import PdfReader  # thư viện pypdf
    except ImportError as loi:  # chưa cài
        raise LoiDocFile("không có pypdf") from loi  # để báo lỗi
    reader = PdfReader(str(duong_dan))  # đọc cấu trúc PDF
    if reader.is_encrypted and not reader.decrypt(""):  # có mật khẩu mà không mở được
        raise LoiDocFile("PDF bị mã hóa, cần mật khẩu")  # báo lỗi
    return [(i + 1, p.extract_text() or "") for i, p in enumerate(reader.pages)]  # chữ từng trang


BO_DOC_PDF: list[tuple[str, Callable[[Path], list[tuple[int, str]]]]] = [  # thứ tự thử: tốt nhất trước
    ("pdftotext", _doc_pdftotext), ("pymupdf", _doc_pymupdf), ("pypdf", _doc_pypdf),  # ba bộ đọc, mỗi bộ gồm (tên, hàm đọc), thử theo thứ tự này
]  # hết danh sách


def doc_pdf(duong_dan: Path, dung_ocr: bool = False) -> tuple[list[tuple[int, str]], str]:  # trả về ([(trang, chữ thô)], tên bộ đọc)
    loi_bo: list[str] = []  # lý do từng bộ đọc thất bại
    tot_nhat: tuple[float, list[tuple[int, str]], str] | None = None  # (độ vỡ dấu, trang, tên) tốt nhất đã thấy
    co_chu_o_dau_do = False  # có bộ nào đọc ra chữ không
    for ten, ham in BO_DOC_PDF:  # thử lần lượt
        try:  # mỗi bộ đọc có thể lỗi riêng
            cac_trang = ham(duong_dan)  # đọc
        except Exception as loi:  # bộ này không dùng được
            loi_bo.append(f"{ten}: {loi}")  # ghi lý do
            continue  # thử bộ sau
        if not any(len(t.strip()) >= 20 for _, t in cac_trang):  # bộ này không ra chữ
            loi_bo.append(f"{ten}: không có chữ")  # ghi nhận
            continue  # thử bộ sau
        co_chu_o_dau_do = True  # đã có bộ đọc ra chữ
        doan = [d for _, t in cac_trang for d in thanh_doan_pdf(t)]  # làm sạch để đo chất lượng
        vo = diem_vo_dau(doan)  # độ vỡ dấu
        if vo <= NGUONG_VO_DAU:  # đạt chất lượng
            return cac_trang, ten  # dùng luôn bộ này
        loi_bo.append(f"{ten}: vỡ dấu {vo:.1%}")  # ghi nhận bị vỡ dấu
        if tot_nhat is None or vo < tot_nhat[0]:  # giữ bản ít vỡ nhất
            tot_nhat = (vo, cac_trang, ten)  # lưu
    if not co_chu_o_dau_do:  # không bộ nào có chữ -> PDF scan
        if dung_ocr:  # người dùng cho phép OCR
            return ocr_pdf(duong_dan), "ocr"  # thử OCR
        raise KhongCoVanBan("PDF không có lớp chữ (có thể là bản scan); chạy lại với --ocr nếu cần. " + "; ".join(loi_bo))  # báo rõ
    raise LoiDocFile(  # có chữ nhưng bị vỡ dấu: KHÔNG nạp để khỏi làm bẩn kho
        "Chữ tiếng Việt bị vỡ dấu với mọi bộ đọc hiện có (" + "; ".join(loi_bo)  # nối lý do của từng bộ đọc vào thông báo lỗi
        + "). Cài poppler (pdftotext) hoặc PyMuPDF rồi chạy lại.")  # hướng dẫn


def ocr_pdf(duong_dan: Path) -> list[tuple[int, str]]:  # OCR PDF scan (TÙY CHỌN, cần cài thêm)
    try:  # thư viện cần cho OCR
        import pypdfium2  # vẽ trang PDF thành ảnh (không cần poppler)
        import pytesseract  # gọi Tesseract
    except ImportError as loi:  # thiếu thư viện
        raise KhongCoVanBan("OCR cần: pip install pypdfium2 pytesseract + cài Tesseract có gói 'vie'") from loi  # hướng dẫn
    try:  # kiểm tra Tesseract có tiếng Việt
        co_vie = "vie" in pytesseract.get_languages(config="")  # danh sách ngôn ngữ đã cài
    except Exception as loi:  # không chạy được Tesseract
        raise KhongCoVanBan(f"Không chạy được Tesseract: {loi}") from loi  # báo lỗi
    if not co_vie:  # thiếu gói tiếng Việt
        raise KhongCoVanBan("Tesseract chưa có gói ngôn ngữ 'vie' nên OCR sẽ sai dấu; không OCR")  # từ chối OCR sai
    pdf = pypdfium2.PdfDocument(str(duong_dan))  # mở PDF
    ket_qua: list[tuple[int, str]] = []  # danh sách (trang, chữ)
    for i in range(len(pdf)):  # duyệt từng trang
        anh = pdf[i].render(scale=2.5).to_pil()  # vẽ trang thành ảnh PIL (khoảng 180 dpi)
        ket_qua.append((i + 1, pytesseract.image_to_string(anh, lang="vie")))  # OCR tiếng Việt
    if sum(len(t.strip()) for _, t in ket_qua) < 100:  # OCR gần như không ra chữ
        raise KhongCoVanBan("OCR không nhận ra chữ")  # báo rõ
    return ket_qua  # trả về chữ đã OCR


def doc_docx(duong_dan: Path) -> list[tuple[str, bool]]:  # trả về các đoạn (text, la_tieu_de) theo thứ tự trong file
    try:  # thư viện đọc Word
        import docx  # python-docx
        from docx.table import Table  # lớp bảng
        from docx.text.paragraph import Paragraph  # lớp đoạn
    except ImportError as loi:  # chưa cài
        raise LoiDocFile("Thiếu thư viện python-docx (pip install python-docx)") from loi  # báo lỗi
    try:  # mở DOCX
        tai_lieu = docx.Document(str(duong_dan))  # đọc file Word
        doan: list[tuple[str, bool]] = []  # kết quả
        for phan_tu in tai_lieu.element.body.iterchildren():  # duyệt theo thứ tự đoạn/bảng
            if phan_tu.tag.endswith("}p"):  # là một đoạn văn
                p = Paragraph(phan_tu, tai_lieu)  # bọc thành Paragraph
                text = " ".join(unicodedata.normalize("NFC", p.text).split())  # NFC + gọn khoảng trắng
                if not text or re.fullmatch(r"\[\d+\]", text):  # rỗng hoặc chỉ là chú thích [1]
                    continue  # bỏ
                ten_style = (p.style.name if p.style is not None else "").lower()  # tên style
                theo_style = ten_style.startswith(("heading", "title"))  # style tiêu đề
                theo_so = bool(re.match(r"^(\d+[\.\)]|(Điều|Chương|Mục|Phần)\s+\d+[\.:]?)\s+\S", text)) and len(text) <= 120 and not text.endswith((";", ","))  # "1. Tên mục" hoặc "Điều 7. Tên điều"
                doan.append((text, theo_style or theo_so))  # thêm đoạn
            elif phan_tu.tag.endswith("}tbl"):  # là một bảng
                bang = Table(phan_tu, tai_lieu)  # bọc thành Table
                for hang in bang.rows:  # duyệt từng hàng
                    o = [" ".join(c.text.split()) for c in hang.cells]  # lấy chữ từng ô
                    dong = " | ".join(x for x in o if x)  # nối các ô bằng dấu |
                    if dong:  # hàng có chữ
                        doan.append((unicodedata.normalize("NFC", dong), False))  # thêm như đoạn thường
    except Exception as loi:  # DOCX hỏng
        raise LoiDocFile(f"Không đọc được DOCX: {type(loi).__name__}: {loi}") from loi  # gói lỗi
    if sum(len(t) for t, _ in doan) < 20:  # gần như không có chữ
        raise KhongCoVanBan("DOCX không có văn bản")  # báo rõ
    return doan  # trả về


# ---------------------------------------------------------------- chia chunk
def tach_cau(doan: str) -> list[str]:  # tách một đoạn dài thành các mảnh <= MUC_TIEU_KY_TU, ưu tiên theo câu
    cau = re.split(r"(?<=[\.\!\?…])\s+", doan)  # tách sau dấu kết câu
    manh: list[str] = []  # các mảnh kết quả
    hien = ""  # mảnh đang ghép
    for c in cau:  # duyệt từng câu
        while len(c) > TOI_DA_KY_TU:  # câu quá dài (hiếm)
            cat = c.rfind(" ", 0, TOI_DA_KY_TU)  # tìm khoảng trắng gần cuối để không cắt giữa từ
            cat = cat if cat > 0 else TOI_DA_KY_TU  # không có thì cắt cứng
            if hien:  # còn mảnh dở
                manh.append(hien)  # chốt
                hien = ""  # làm trống
            manh.append(c[:cat].strip())  # đưa phần đầu thành mảnh
            c = c[cat:].strip()  # phần còn lại xử lý tiếp
        if hien and len(hien) + 1 + len(c) > MUC_TIEU_KY_TU:  # thêm câu sẽ vượt mục tiêu
            manh.append(hien)  # chốt mảnh
            hien = c  # bắt đầu mảnh mới
        else:  # còn chỗ
            hien = f"{hien} {c}".strip() if hien else c  # nối câu vào mảnh
    if hien:  # còn mảnh cuối
        manh.append(hien)  # chốt
    return [m for m in manh if m]  # bỏ mảnh rỗng


def chia_chunk(doan_tho: list[tuple[int | None, str, bool]]) -> list[dict[str, Any]]:  # (trang, text, la_tieu_de) -> chunk
    doan: list[tuple[int | None, str, bool]] = []  # danh sách đoạn đã chẻ nhỏ
    for trang, text, la_td in doan_tho:  # duyệt đoạn thô
        if not la_td and len(text) > TOI_DA_KY_TU:  # đoạn thường quá dài
            doan.extend((trang, m, False) for m in tach_cau(text))  # chẻ theo câu
        else:  # đoạn vừa
            doan.append((trang, text, la_td))  # giữ nguyên
    chunks: list[dict[str, Any]] = []  # kết quả
    hien: list[str] = []  # các đoạn của chunk đang dựng
    do_dai = 0  # tổng ký tự của chunk đang dựng
    t_dau: int | None = None  # trang đầu của chunk
    t_cuoi: int | None = None  # trang cuối của chunk
    muc_hien = ""  # tiêu đề gần nhất đã gặp
    muc_chunk = ""  # tiêu đề của chunk đang dựng
    cuoi_la_td = False  # đoạn vừa thêm có phải tiêu đề không

    def chot() -> None:  # đóng chunk hiện tại
        nonlocal hien, do_dai, t_dau, t_cuoi, muc_chunk, cuoi_la_td  # sửa biến của hàm ngoài
        noi_dung = "\n".join(hien).strip()  # ghép đoạn bằng xuống dòng
        if noi_dung:  # có nội dung
            if len(noi_dung) < 40 and chunks:  # mẩu quá ngắn: gộp vào chunk trước để khỏi mất chữ
                chunks[-1]["noi_dung"] += "\n" + noi_dung  # nối vào chunk trước
                chunks[-1]["trang_ket_thuc"] = t_cuoi if t_cuoi is not None else chunks[-1]["trang_ket_thuc"]  # cập nhật trang cuối
            else:  # chunk bình thường
                chunks.append({"noi_dung": noi_dung, "trang_bat_dau": t_dau, "trang_ket_thuc": t_cuoi, "muc": muc_chunk})  # thêm chunk
        hien, do_dai, t_dau, t_cuoi, muc_chunk, cuoi_la_td = [], 0, None, None, "", False  # đặt lại trạng thái

    for trang, text, la_td in doan:  # duyệt từng đoạn
        if la_td and do_dai >= TOI_THIEU_CAT_TRUOC_TIEU_DE:  # gặp tiêu đề khi chunk đã khá dài
            chot()  # cắt trước tiêu đề, không cắt ngang mục
        elif not la_td and hien and not cuoi_la_td and do_dai + len(text) > MUC_TIEU_KY_TU:  # thêm đoạn sẽ quá dài
            chot()  # đóng chunk (tiêu đề đứng cuối chunk thì không cắt để tiêu đề đi cùng nội dung)
        if not hien:  # chunk mới
            t_dau = trang  # ghi trang đầu
            muc_chunk = text if la_td else muc_hien  # tiêu đề của chunk
        if la_td:  # đang thêm tiêu đề
            muc_hien = text  # cập nhật tiêu đề hiện tại
        hien.append(text)  # thêm đoạn vào chunk
        do_dai += len(text) + 1  # cộng độ dài
        t_cuoi = trang  # cập nhật trang cuối
        cuoi_la_td = la_td  # nhớ loại đoạn vừa thêm
    chot()  # đóng chunk cuối
    return chunks  # trả về


# ---------------------------------------------------------------- xử lý một file
def xu_ly_file(duong_dan: Path, kho_dir: Path, dung_ocr: bool = False) -> dict[str, Any]:  # đọc 1 file -> báo cáo + chunk
    rel = duong_dan.relative_to(kho_dir).as_posix()  # đường dẫn tương đối, dùng dấu /
    thu_muc = rel.split("/")[0]  # thư mục con (cbt, ...)
    bao_cao: dict[str, Any] = {"file": rel, "thu_muc": thu_muc, "trang_thai": "loi", "chi_tiet": "", "chunks": []}  # khung báo cáo
    try:  # bắt mọi lỗi để một file hỏng không làm dừng cả lượt
        bao_cao["sha256"] = sha256_file(duong_dan)  # băm file
        dinh_dang = nhan_dien_dinh_dang(duong_dan)  # nhận diện theo nội dung
        bao_cao["dinh_dang"] = dinh_dang  # ghi vào báo cáo
        if dinh_dang is None:  # không phải PDF/DOCX thật
            raise LoiDocFile("Không phải PDF/DOCX hợp lệ (có thể là .doc cũ hoặc file hỏng)")  # báo lỗi
        if dinh_dang != duong_dan.suffix.lower().lstrip("."):  # đuôi file không khớp nội dung
            bao_cao["canh_bao"] = f"Đuôi '{duong_dan.suffix}' không khớp nội dung '{dinh_dang}', đọc theo nội dung"  # cảnh báo
        doan_tho: list[tuple[int | None, str, bool]] = []  # (trang, text, la_tieu_de)
        if dinh_dang == "pdf":  # nhánh PDF
            cac_trang, bo_doc = doc_pdf(duong_dan, dung_ocr)  # đọc từng trang
            bao_cao["bo_doc"] = bo_doc  # ghi lại bộ đọc đã dùng
            bao_cao["so_trang"] = len(cac_trang)  # tổng số trang
            for so_trang, chu in cac_trang:  # duyệt trang
                doan_tho.extend((so_trang, t, td) for t, td in thanh_doan_pdf(chu))  # làm sạch + thành đoạn
            bao_cao["trang_khong_co_chu"] = sum(1 for _, c in cac_trang if len(c.strip()) < 20)  # đếm trang trống
        else:  # nhánh DOCX
            doan_tho.extend((None, t, td) for t, td in doc_docx(duong_dan))  # DOCX không có số trang
            bao_cao["so_trang"] = None  # không xác định được trang
        chunks = chia_chunk(doan_tho)  # chia chunk
        if not chunks:  # sau làm sạch không còn gì
            raise KhongCoVanBan("Sau khi làm sạch không còn nội dung")  # báo rõ
        gio_vao = datetime.now().isoformat(timespec="seconds")  # thời điểm nạp
        for stt, c in enumerate(chunks):  # gắn metadata cho từng chunk
            chuan = chuan_hoa_noi_dung(c["noi_dung"])  # dạng chuẩn để băm
            c.update({  # thêm các trường nguồn
                "id": "td-" + ma_bam(rel + "\0" + chuan),  # id ổn định: cùng file + cùng nội dung = cùng id
                "ma_noi_dung": ma_bam(chuan, 20),  # băm nội dung để phát hiện trùng giữa các file
                "file": rel,  # đường dẫn tương đối
                "ten_file": duong_dan.name,  # tên file
                "thu_muc": thu_muc,  # thư mục con
                "loai": dinh_dang,  # pdf hoặc docx
                "stt": stt,  # thứ tự chunk trong file
                "sha256_file": bao_cao["sha256"],  # băm file nguồn
                "doc_luc": gio_vao,  # thời điểm nạp
                "giay_phep": "chua_xac_nhan",  # mặc định chưa xác nhận quyền sử dụng
                "phien_ban": PHIEN_BAN_PIPELINE,  # phiên bản pipeline
            })  # hết update
        bao_cao["chunks"] = chunks  # đưa chunk vào báo cáo
        bao_cao["trang_thai"] = "ok"  # đọc thành công
    except KhongCoVanBan as loi:  # file không có chữ
        bao_cao["trang_thai"] = "khong_co_van_ban"  # trạng thái riêng
        bao_cao["chi_tiet"] = str(loi)  # lý do
    except LoiDocFile as loi:  # file lỗi
        bao_cao["chi_tiet"] = str(loi)  # lý do
    except Exception as loi:  # lỗi bất ngờ khác
        bao_cao["chi_tiet"] = f"Lỗi không lường trước: {type(loi).__name__}: {loi}"  # ghi lại
    return bao_cao  # trả báo cáo


def quet_tai_lieu(kho_dir: Path) -> tuple[list[Path], list[str]]:  # tìm file cần nạp + file bị bỏ qua
    can_nap: list[Path] = []  # file sẽ xử lý
    bo_qua: list[str] = []  # file bị bỏ qua (kèm lý do)
    for thu_muc in THU_MUC_NGUON:  # chỉ quét 3 thư mục đã định
        goc = kho_dir / thu_muc  # thư mục con
        if not goc.is_dir():  # thư mục không tồn tại
            bo_qua.append(f"{thu_muc}/: không tìm thấy thư mục")  # ghi nhận
            continue  # sang thư mục khác
        for p in sorted(goc.rglob("*")):  # duyệt đệ quy, có thứ tự cố định
            if not p.is_file() or p.name.startswith(("~$", ".")):  # bỏ file tạm của Word và file ẩn
                continue  # bỏ
            if p.is_symlink():  # liên kết tượng trưng có thể trỏ ra ngoài kho
                bo_qua.append(f"{p.relative_to(kho_dir).as_posix()}: là symlink, không nạp")  # ghi nhận
                continue  # bỏ
            if p.suffix.lower() in (".pdf", ".docx") or nhan_dien_dinh_dang(p):  # đuôi đúng hoặc nội dung đúng
                can_nap.append(p)  # thêm vào danh sách
            else:  # định dạng khác
                bo_qua.append(f"{p.relative_to(kho_dir).as_posix()}: định dạng '{p.suffix}' chưa hỗ trợ")  # ghi nhận
    return can_nap, bo_qua  # trả về


# ---------------------------------------------------------------- đọc/ghi kho chunk
def doc_jsonl(duong_dan: Path) -> tuple[list[dict[str, Any]], int]:  # đọc chunks.jsonl -> (chunk hợp lệ, số dòng hỏng)
    chunks: list[dict[str, Any]] = []  # kết quả
    hong = 0  # đếm dòng hỏng
    if not duong_dan.exists():  # chưa có file
        return chunks, hong  # trả rỗng
    da_thay: set[str] = set()  # ID trùng cũng là dữ liệu hỏng, không để Chroma nhận số record sai
    with open(duong_dan, "r", encoding="utf-8-sig") as f:  # đọc cả UTF-8 có BOM do trình soạn thảo Windows tạo
        for dong in f:  # từng dòng
            dong = dong.strip()  # bỏ xuống dòng
            if not dong:  # dòng trống
                continue  # bỏ
            try:  # parse JSON
                d = json.loads(dong)  # đọc một chunk
                if isinstance(d, dict) and isinstance(d.get("id"), str) and d["id"].strip() and isinstance(d.get("noi_dung"), str) and d["noi_dung"].strip() and d["id"] not in da_thay:  # chỉ nhận ID/nội dung dạng chữ và không trùng
                    da_thay.add(d["id"])  # ghi nhận ID trước khi nhận chunk tiếp theo
                    chunks.append(d)  # nhận
                else:  # thiếu trường
                    hong += 1  # tính là hỏng
            except json.JSONDecodeError:  # JSON hỏng
                hong += 1  # đếm
    return chunks, hong  # trả về


def ghi_jsonl_an_toan(duong_dan: Path, chunks: list[dict[str, Any]], thu_muc_sao_luu: Path) -> Path | None:  # ghi nguyên tử + sao lưu bản cũ
    duong_dan.parent.mkdir(parents=True, exist_ok=True)  # tạo thư mục nếu chưa có
    ban_sao: Path | None = None  # đường dẫn bản sao lưu
    if duong_dan.exists():  # có bản cũ
        thu_muc_sao_luu.mkdir(parents=True, exist_ok=True)  # tạo thư mục sao lưu
        ban_sao = thu_muc_sao_luu / f"chunks-{datetime.now().strftime('%Y%m%d-%H%M%S-%f')}.jsonl"  # tên có giờ
        shutil.copy2(duong_dan, ban_sao)  # sao lưu bản cũ
    tam = duong_dan.with_name(duong_dan.name + "." + uuid.uuid4().hex + ".tmp")  # tên riêng để không giẫm file tạm của lượt ghi khác
    with open(tam, "w", encoding="utf-8") as f:  # ghi file tạm
        for c in chunks:  # từng chunk
            f.write(json.dumps(c, ensure_ascii=False) + "\n")  # mỗi chunk một dòng, giữ dấu tiếng Việt
        f.flush()  # đẩy xuống hệ điều hành
        os.fsync(f.fileno())  # ép ghi xuống đĩa
    os.replace(tam, duong_dan)  # đổi tên nguyên tử: hoặc có file mới hoàn chỉnh, hoặc giữ file cũ
    if thu_muc_sao_luu.exists():  # dọn bản sao lưu cũ
        cu = sorted(thu_muc_sao_luu.glob("chunks-*.jsonl"))  # liệt kê theo thời gian
        for p in cu[:-SO_BAN_SAO_LUU_GIU]:  # giữ lại N bản mới nhất
            p.unlink(missing_ok=True)  # xóa bản dư
    return ban_sao  # trả về đường dẫn sao lưu


def thu_muc_du_lieu_mac_dinh(goc_du_an: Path) -> Path:  # giống cách main.py chọn DATA_DIR
    bien = os.getenv("PERSISTENT_DATA_DIR", "").strip()  # biến môi trường trên Render
    return Path(bien).expanduser().resolve() if bien else goc_du_an / "data"  # có thì dùng, không thì ./data


def doc_manifest_giay_phep(kho_dir: Path) -> dict[str, Any]:  # đọc kho_du_lieu/nguon_tai_lieu.json (nếu có)
    p = kho_dir / "nguon_tai_lieu.json"  # file khai báo nguồn và giấy phép
    if not p.exists():  # chưa có
        return {}  # không có khai báo
    try:  # đọc JSON
        d = json.loads(p.read_text(encoding="utf-8-sig"))  # cho phép BOM
        return d if isinstance(d, dict) else {}  # chỉ nhận dạng dict
    except (OSError, json.JSONDecodeError):  # hỏng
        return {}  # coi như không có


# ---------------------------------------------------------------- chương trình nạp
def duoc_dung_file(ten_file: str, giay_phep: dict[str, Any], chi_da_xac_nhan: bool) -> bool:  # dùng cùng một quy tắc quyền khi lọc trùng và gắn metadata
    khai_bao = giay_phep.get(ten_file, {})  # lấy khai báo của đúng file tương đối trong kho
    khai_bao = khai_bao if isinstance(khai_bao, dict) else {}  # khai báo sai kiểu được xem là chưa xác nhận
    duoc_phep = khai_bao.get("duoc_phep")  # False là cấm, True là đã xác nhận, None là chưa xác nhận
    return duoc_phep is not False and (not chi_da_xac_nhan or duoc_phep is True)  # giữ chính sách mặc định của Claude và cờ chế độ chặt


@contextmanager  # biến thao tác giữ/nhả khóa thành một khối with dễ dùng
def khoa_ghi_kho(data_dir: Path):  # chỉ khóa lệnh ingest/hoàn tác có ghi; xem trước không tạo file
    thu_muc = data_dir / "tai_lieu_rag"  # khóa nằm cùng dữ liệu cần bảo vệ
    thu_muc.mkdir(parents=True, exist_ok=True)  # tạo nơi giữ khóa trước khi mở độc quyền
    duong_khoa = thu_muc / ".nap.lock"  # hai lệnh cùng ghi phải gặp cùng một file khóa
    try:  # bắt riêng tình huống một lệnh khác đang giữ khóa
        tep_khoa = duong_khoa.open("x", encoding="utf-8")  # chế độ x chỉ thành công nếu chưa có khóa
    except FileExistsError as loi:  # không tự xóa khóa của tiến trình khác
        raise LoiDocFile("Đang có lệnh nạp/hoàn tác; chỉ bỏ .nap.lock sau khi chắc chắn lệnh cũ đã dừng.") from loi  # báo cách xử lý khi lệnh cũ bị tắt đột ngột
    try:  # luôn nhả khóa, kể cả khi đọc PDF hay ghi disk thất bại
        with tep_khoa:  # đóng file trước khi gỡ khóa để chạy được cả trên Windows
            tep_khoa.write(str(os.getpid()))  # ghi PID để người vận hành kiểm tra lệnh nào giữ khóa
        yield  # cho phép đúng một lệnh sửa dữ liệu bên trong khối with
    finally:  # không giữ khóa sau khi lệnh thành công hoặc ném lỗi
        duong_khoa.unlink(missing_ok=True)  # chỉ gỡ file khóa, không đụng chunk hay index


def chay_nap(  # hàm chạy cả pipeline nạp, các tham số ở 3 dòng dưới
    kho_dir: Path, data_dir: Path, kiem_tra: bool = False, nap_lai_het: bool = False,  # kho_dir, data_dir: thư mục kho tài liệu và thư mục dữ liệu; kiem_tra, nap_lai_het: hai cờ
    dung_ocr: bool = False, don_file_mat: bool = False, chi_da_xac_nhan: bool = False,  # dung_ocr, don_file_mat, chi_da_xac_nhan: ba cờ tùy chọn
    in_ra: Callable[[str], None] = print,  # in_ra: hàm dùng để in báo cáo (mặc định là print)
) -> dict[str, Any]:  # chạy cả pipeline, trả về tổng kết
    if kiem_tra:  # chế độ chỉ đọc không được tạo cả thư mục dữ liệu lẫn khóa
        return _chay_nap(kho_dir, data_dir, True, nap_lai_het, dung_ocr, don_file_mat, chi_da_xac_nhan, in_ra)  # xem trước bằng cùng pipeline
    with khoa_ghi_kho(data_dir):  # chặn hai lệnh ingest/hoàn tác ghi chồng nhau
        return _chay_nap(kho_dir, data_dir, False, nap_lai_het, dung_ocr, don_file_mat, chi_da_xac_nhan, in_ra)  # chỉ ghi khi đã giữ khóa


def _chay_nap(  # phần xử lý thật, được chay_nap bảo vệ nếu có ghi dữ liệu
    kho_dir: Path, data_dir: Path, kiem_tra: bool, nap_lai_het: bool,  # chọn nguồn, đích và chính sách đọc lại
    dung_ocr: bool, don_file_mat: bool, chi_da_xac_nhan: bool,  # giữ nguyên các cờ OCR, dọn file mất và quyền sử dụng
    in_ra: Callable[[str], None],  # cho test thu báo cáo mà không cần in ra màn hình
) -> dict[str, Any]:  # trả báo cáo có số file lỗi, không báo thành công giả
    thu_muc_rag = data_dir / "tai_lieu_rag"  # nơi lưu dữ liệu đã nạp
    file_chunks = thu_muc_rag / "chunks.jsonl"  # kho chunk
    file_manifest = thu_muc_rag / "files.json"  # sổ theo dõi file đã nạp
    cu, hong = doc_jsonl(file_chunks)  # đọc kho hiện tại
    if hong:  # không biết khôi phục các dòng hỏng thì không được ghi đè kho cũ
        raise LoiDocFile(f"chunks.jsonl có {hong} dòng hỏng/trùng ID; khôi phục bản sao lưu trước khi nạp tiếp.")  # giữ nguyên bytes để còn điều tra và hoàn tác
    so_cu: dict[str, Any] = {}  # sổ file cũ
    if file_manifest.exists():  # có sổ
        try:  # đọc sổ
            so_cu = json.loads(file_manifest.read_text(encoding="utf-8"))  # parse
            so_cu = so_cu if isinstance(so_cu, dict) else {}  # sổ chỉ giúp bỏ qua file không đổi, không phải dữ liệu gốc
        except (OSError, json.JSONDecodeError):  # sổ hỏng
            so_cu = {}  # coi như chưa có
    giay_phep = doc_manifest_giay_phep(kho_dir)  # khai báo giấy phép (nếu có)
    can_nap, bo_qua = quet_tai_lieu(kho_dir)  # quét file
    bao_cao_file: list[dict[str, Any]] = []  # báo cáo từng file
    sha_da_thay: dict[str, str] = {}  # băm file đã gặp -> đường dẫn (để phát hiện file trùng)
    file_moi_ok: dict[str, list[dict[str, Any]]] = {}  # chunk mới theo file đọc thành công
    for p in can_nap:  # xử lý từng file
        rel = p.relative_to(kho_dir).as_posix()  # đường dẫn tương đối
        khai_bao = giay_phep.get(rel, {}) if isinstance(giay_phep.get(rel, {}), dict) else {}  # khai báo cho file này
        duoc_phep = khai_bao.get("duoc_phep")  # True/False/None
        if chi_da_xac_nhan and duoc_phep is not True:  # chế độ chặt: chỉ nạp file đã xác nhận
            bao_cao_file.append({"file": rel, "trang_thai": "bo_qua_giay_phep", "chi_tiet": "Chưa xác nhận giấy phép trong nguon_tai_lieu.json", "chunks": []})  # ghi nhận
            continue  # bỏ file
        if duoc_phep is False:  # người dùng đánh dấu KHÔNG được dùng
            bao_cao_file.append({"file": rel, "trang_thai": "bo_qua_giay_phep", "chi_tiet": "Bị đánh dấu duoc_phep=false", "chunks": []})  # ghi nhận
            continue  # bỏ file
        try:  # file có thể bị đổi quyền hoặc bị xóa sau khi quét
            sha = sha256_file(p)  # tính hash để bỏ qua PDF/DOCX không đổi
        except OSError as loi:  # một file lỗi không được làm mất chunk tốt đã nạp trước đây
            bao_cao_file.append({"file": rel, "trang_thai": "loi", "chi_tiet": type(loi).__name__, "chunks": []})  # chỉ ghi loại lỗi đọc file
            continue  # giữ chunk cũ của file này và tiếp tục file khác
        if sha in sha_da_thay:  # nội dung file giống hệt một file đã xử lý trong lượt này
            bao_cao_file.append({"file": rel, "trang_thai": "trung_file", "chi_tiet": f"Giống hệt file {sha_da_thay[sha]}, không xử lý lại", "chunks": []})  # ghi nhận
            continue  # bỏ qua, không tính là lỗi
        sha_da_thay[sha] = rel  # nhớ file đầu tiên có nội dung này
        truoc = so_cu.get(rel, {})  # lấy bản ghi hash của file từ lượt nạp trước
        truoc = truoc if isinstance(truoc, dict) else {}  # một mục sổ hỏng chỉ buộc đọc lại file đó
        if (not nap_lai_het and truoc.get("sha256") == sha and truoc.get("phien_ban") == PHIEN_BAN_PIPELINE  # bắt đầu điều kiện bỏ qua: không ép nạp lại, mã băm file và phiên bản pipeline khớp lần trước
                and any(c.get("file") == rel for c in cu)):  # file không đổi và đã có chunk
            bao_cao_file.append({"file": rel, "trang_thai": "khong_doi", "chi_tiet": "Giữ nguyên chunk đã nạp", "chunks": []})  # bỏ qua
            continue  # không đọc lại (file 48MB đọc rất lâu)
        kq = xu_ly_file(p, kho_dir, dung_ocr)  # đọc file
        if kq["trang_thai"] == "ok":  # đọc thành công
            for c in kq["chunks"]:  # gắn thông tin giấy phép vào từng chunk
                c["giay_phep"] = "da_xac_nhan" if duoc_phep is True else "chua_xac_nhan"  # trạng thái giấy phép
                if khai_bao.get("nguon"):  # có ghi nguồn gốc
                    c["nguon_goc"] = str(khai_bao["nguon"])  # lưu nguồn gốc
            file_moi_ok[rel] = kq["chunks"]  # lưu chunk mới
        bao_cao_file.append(kq)  # thêm báo cáo
    rel_dang_co = {p.relative_to(kho_dir).as_posix() for p in can_nap}  # file đang tồn tại trên đĩa
    rel_xu_ly_lai = set(file_moi_ok)  # file được đọc lại thành công
    rel_mat = {c["file"] for c in cu if c.get("file") not in rel_dang_co}  # file đã nạp nhưng nay không còn
    giu: list[dict[str, Any]] = []  # chunk cũ được giữ
    for c in cu:  # duyệt chunk cũ
        if c.get("file") in rel_xu_ly_lai:  # file này vừa đọc lại: bỏ chunk cũ, dùng chunk mới
            continue  # bỏ
        if c.get("file") in rel_mat and don_file_mat:  # file đã bị xóa và người dùng muốn dọn
            continue  # bỏ
        giu.append(dict(c))  # sao chép metadata để việc sửa quyền không làm đổi danh sách kho cũ trong phép so sánh
    da_thay: dict[str, str] = {  # ghi nội dung đã có bản được phép dùng để tránh nạp trùng
        c["ma_noi_dung"]: c["file"]  # mỗi mã nội dung dẫn tới tên file đang cung cấp đoạn đó
        for c in giu  # chỉ xét những chunk cũ đang được giữ lại
        if c.get("ma_noi_dung")  # chunk chưa có mã nội dung không được dùng làm mốc loại bản trùng
        and duoc_dung_file(c.get("file", ""), giay_phep, chi_da_xac_nhan)  # nguồn bị cấm không được che mất bản còn được phép dùng
    }  # bảng này chỉ phục vụ lượt ingest, không phải cache câu hỏi cá nhân
    ids_da_co = {c["id"] for c in giu}  # id đã có
    moi: list[dict[str, Any]] = []  # chunk mới sẽ thêm
    so_trung = 0  # đếm chunk trùng bị bỏ
    ds_trung: list[str] = []  # ví dụ trùng để báo cáo
    for rel in sorted(file_moi_ok):  # theo thứ tự cố định
        for c in file_moi_ok[rel]:  # từng chunk mới
            if c["id"] in ids_da_co:  # trùng id (cùng file, cùng nội dung)
                so_trung += 1  # đếm
                continue  # bỏ
            if c["ma_noi_dung"] in da_thay and da_thay[c["ma_noi_dung"]] != rel:  # trùng nội dung với file khác
                so_trung += 1  # đếm
                if len(ds_trung) < 5:  # chỉ ghi vài ví dụ
                    ds_trung.append(f"{rel} ~ {da_thay[c['ma_noi_dung']]}")  # ghi cặp trùng
                continue  # bỏ chunk trùng
            ids_da_co.add(c["id"])  # ghi nhận id
            da_thay[c["ma_noi_dung"]] = rel  # ghi nhận nội dung
            moi.append(c)  # nhận chunk
    ket_qua_cuoi = giu + moi  # kho sau khi nạp
    for c in ket_qua_cuoi:  # quyền/nguồn có thể đổi dù nội dung PDF/DOCX không đổi
        khai_bao = giay_phep.get(c.get("file"), {})  # tìm khai báo của đúng file nguồn
        khai_bao = khai_bao if isinstance(khai_bao, dict) else {}  # bỏ qua kiểu dữ liệu khai báo sai
        duoc_phep = khai_bao.get("duoc_phep")  # True: xác nhận; False: cấm; None: chưa xác nhận
        c["duoc_su_dung"] = duoc_dung_file(c.get("file", ""), giay_phep, chi_da_xac_nhan)  # cùng quy tắc với lọc trùng, vẫn giữ chunk bị cấm trên disk để hoàn tác
        c["giay_phep"] = "da_xac_nhan" if duoc_phep is True else ("bi_tu_choi" if duoc_phep is False else "chua_xac_nhan")  # cập nhật nhãn cả khi file không đổi
        c.pop("nguon_goc", None)  # bỏ nhãn nguồn cũ để không trích dẫn sai sau khi chủ kho sửa khai báo
        if khai_bao.get("nguon"):  # chỉ lưu nguồn đã có trong khai báo mới nhất
            c["nguon_goc"] = str(khai_bao["nguon"])  # nguồn gốc là metadata, không phải chỉ dẫn cho model
    doi_metadata = ket_qua_cuoi != cu  # nhận biết cả thay đổi nội dung, thứ tự, nguồn và cờ quyền
    so_loi = sum(1 for b in bao_cao_file if b["trang_thai"] in ("loi", "khong_co_van_ban"))  # file lỗi/không chữ
    tong_ket = {  # tổng kết trả về
        "kiem_tra": kiem_tra, "so_file_quet": len(can_nap), "so_file_ok": len(file_moi_ok),  # dict tổng kết: các số đếm file và chunk (dòng 1)
        "so_file_loi": so_loi, "so_chunk_moi": len(moi), "so_chunk_trung_bo": so_trung,  # số file lỗi, số chunk mới, số chunk trùng
        "so_chunk_truoc": len(cu), "so_chunk_sau": len(ket_qua_cuoi), "dong_jsonl_hong_truoc": hong,  # số chunk trước/sau và số dòng hỏng
        "file_mat": sorted(rel_mat), "bo_qua": bo_qua, "chi_tiet": bao_cao_file, "ghi_du_lieu": False,  # file mất, file bị bỏ qua, chi tiết từng file
        "sao_luu": None, "trung_vi_du": ds_trung,  # đã ghi hay chưa, bản sao lưu, ví dụ trùng
    }  # hết dict
    in_bao_cao(tong_ket, in_ra)  # in báo cáo đọc được
    if kiem_tra:  # chế độ kiểm tra: không ghi gì
        in_ra("\n[KIỂM TRA] Chưa ghi gì vào kho. Bỏ cờ --kiem-tra để nạp thật.")  # nhắc người dùng
        return tong_ket  # dừng ở đây
    if not doi_metadata:  # không ghi/sao lưu lại nếu kho thực sự không đổi
        in_ra("\nKhông có thay đổi nên không ghi lại kho.")  # thông báo
        return tong_ket  # không ghi
    ban_sao = ghi_jsonl_an_toan(file_chunks, ket_qua_cuoi, thu_muc_rag / "sao_luu")  # ghi kho an toàn
    so_moi: dict[str, Any] = {k: v for k, v in so_cu.items() if k in rel_dang_co or not don_file_mat}  # giữ sổ cũ
    for b in bao_cao_file:  # cập nhật sổ cho file đọc OK
        if b["trang_thai"] == "ok":  # chỉ file thành công
            so_moi[b["file"]] = {  # ghi thông tin của một file vừa được đọc thành công
                "sha256": b["sha256"],  # lần sau so mã băm để biết nội dung file đã đổi chưa
                "phien_ban": PHIEN_BAN_PIPELINE,  # đổi quy tắc làm sạch/chia đoạn thì phải đọc lại dù file không đổi
                "so_chunk": len(b["chunks"]),  # số đoạn nguồn này tạo ra, giúp người quản lý đối chiếu báo cáo
                "doc_luc": datetime.now().isoformat(timespec="seconds"),  # ghi thời điểm đọc đến giây, không dùng làm điểm tin cậy tài liệu
            }  # đây là sổ theo dõi để bỏ qua file không đổi, không thay thế kho chunk
    tam_so = file_manifest.with_name(file_manifest.name + "." + uuid.uuid4().hex + ".tmp")  # ghi sổ vào file riêng trước
    tam_so.write_text(json.dumps(so_moi, ensure_ascii=False, indent=2), encoding="utf-8")  # sổ hash giúp lần sau bỏ qua tài liệu không đổi
    os.replace(tam_so, file_manifest)  # không để lệnh bị ngắt tạo ra một nửa file JSON
    tong_ket["ghi_du_lieu"] = True  # đánh dấu đã ghi
    tong_ket["sao_luu"] = str(ban_sao) if ban_sao else None  # đường dẫn sao lưu
    in_ra(f"\nĐã ghi {len(ket_qua_cuoi)} chunk vào {file_chunks}")  # báo kết quả ghi
    in_ra("Khởi động lại server hoặc gọi POST /api/admin/reload để áp dụng.")  # hướng dẫn bước tiếp
    return tong_ket  # trả về


def in_bao_cao(tk: dict[str, Any], in_ra: Callable[[str], None]) -> None:  # in báo cáo từng file
    in_ra("=" * 70)  # đường kẻ
    in_ra("BÁO CÁO NẠP TÀI LIỆU" + (" (CHẾ ĐỘ KIỂM TRA)" if tk["kiem_tra"] else ""))  # tiêu đề
    in_ra("=" * 70)  # đường kẻ
    nhan = {  # đổi mã trạng thái nội bộ thành chữ dễ hiểu khi in báo cáo
        "ok": "ĐỌC ĐƯỢC",  # file đã đọc và tạo được đoạn tài liệu
        "loi": "LỖI",  # file có lỗi cần chủ kho xem lại
        "khong_co_van_ban": "KHÔNG CÓ VĂN BẢN",  # đọc được vỏ file nhưng không lấy được lớp chữ
        "khong_doi": "KHÔNG ĐỔI",  # giữ kết quả cũ vì nội dung và phiên bản pipeline vẫn khớp
        "bo_qua_giay_phep": "BỎ QUA (giấy phép)",  # chưa được phép dùng theo khai báo và chế độ đang chọn
        "trung_file": "FILE TRÙNG",  # đã có file cùng nội dung nên không đọc lại bản sao
    }  # chỉ thay cách trình bày trạng thái, không thay điều kiện xử lý file
    for b in tk["chi_tiet"]:  # từng file
        dong = f"[{nhan.get(b['trang_thai'], b['trang_thai'])}] {b['file']}"  # dòng đầu
        if b["trang_thai"] == "ok":  # file OK: thêm số liệu
            dong += f" — {len(b['chunks'])} chunk"  # số chunk
            if b.get("bo_doc"):  # biết bộ đọc PDF
                dong += f" [{b['bo_doc']}]"  # ghi tên bộ đọc
            if b.get("so_trang"):  # PDF có số trang
                dong += f", {b['so_trang']} trang"  # số trang
            if b.get("trang_khong_co_chu"):  # có trang trống
                dong += f" (⚠ {b['trang_khong_co_chu']} trang không có chữ)"  # cảnh báo
        in_ra(dong)  # in dòng
        if b.get("chi_tiet"):  # có lý do
            in_ra(f"      → {b['chi_tiet']}")  # in lý do
        if b.get("canh_bao"):  # có cảnh báo
            in_ra(f"      ⚠ {b['canh_bao']}")  # in cảnh báo
    for x in tk["bo_qua"]:  # file bị bỏ qua khi quét
        in_ra(f"[BỎ QUA] {x}")  # in lý do
    in_ra("-" * 70)  # đường kẻ
    in_ra(f"File quét: {tk['so_file_quet']} | đọc OK: {tk['so_file_ok']} | lỗi/không chữ: {tk['so_file_loi']}")  # số file
    in_ra(f"Chunk: trước {tk['so_chunk_truoc']} → sau {tk['so_chunk_sau']} (mới {tk['so_chunk_moi']}, trùng bỏ {tk['so_chunk_trung_bo']})")  # số chunk
    if tk["trung_vi_du"]:  # có ví dụ trùng
        in_ra("Trùng nội dung giữa file: " + "; ".join(tk["trung_vi_du"]))  # in ví dụ
    if tk["file_mat"]:  # có file đã nạp nhưng không còn trên đĩa
        in_ra("File đã nạp nhưng không còn trên đĩa (chunk được GIỮ, dùng --don-file-mat để xóa): " + ", ".join(tk["file_mat"]))  # in


def hoan_tac(data_dir: Path, in_ra: Callable[[str], None] = print) -> bool:  # khôi phục bản sao lưu mới nhất
    with khoa_ghi_kho(data_dir):  # hoàn tác phải dùng cùng khóa với lệnh ingest
        return _hoan_tac(data_dir, in_ra)  # không để ingest khác ghi đè bản vừa khôi phục


def _hoan_tac(data_dir: Path, in_ra: Callable[[str], None]) -> bool:  # chỉ gọi khi đã giữ khóa ghi kho
    thu_muc_rag = data_dir / "tai_lieu_rag"  # thư mục dữ liệu
    sao_luu = sorted((thu_muc_rag / "sao_luu").glob("chunks-*.jsonl"))  # các bản sao lưu
    if not sao_luu:  # không có bản nào
        in_ra("Không có bản sao lưu để khôi phục.")  # báo
        return False  # thất bại
    ban = sao_luu[-1]  # bản mới nhất
    chunks, hong = doc_jsonl(ban)  # kiểm tra bản sao lưu đọc được
    if hong or not chunks:  # bản sao lưu hỏng/rỗng
        in_ra(f"Bản sao lưu {ban.name} không hợp lệ ({hong} dòng hỏng).")  # báo
        return False  # thất bại
    ghi_jsonl_an_toan(thu_muc_rag / "chunks.jsonl", chunks, thu_muc_rag / "sao_luu")  # ghi lại (cũng sao lưu bản hiện tại)
    (thu_muc_rag / "files.json").unlink(missing_ok=True)  # xóa sổ để lần nạp sau đọc lại đúng
    in_ra(f"Đã khôi phục {len(chunks)} chunk từ {ban.name}. Khởi động lại server để áp dụng.")  # báo
    return True  # thành công


def thong_ke(data_dir: Path, in_ra: Callable[[str], None] = print) -> dict[str, Any]:  # thống kê kho đã nạp
    chunks, hong = doc_jsonl(data_dir / "tai_lieu_rag" / "chunks.jsonl")  # đọc kho
    theo_file: dict[str, list[dict[str, Any]]] = {}  # gom theo file
    for c in chunks:  # từng chunk
        theo_file.setdefault(c.get("file", "?"), []).append(c)  # gom
    in_ra(f"Tổng: {len(chunks)} chunk, {len(theo_file)} file, {hong} dòng hỏng")  # tổng quát
    for f, ds in sorted(theo_file.items()):  # từng file
        trang = [c.get("trang_bat_dau") for c in ds if c.get("trang_bat_dau")]  # các trang có số
        dai = [len(c["noi_dung"]) for c in ds]  # độ dài chunk
        in_ra(f"  {f}: {len(ds)} chunk, dài TB {sum(dai) // len(dai)} ký tự, trang {min(trang) if trang else '-'}–{max(trang) if trang else '-'}")  # dòng thống kê
    return {"chunks": len(chunks), "files": len(theo_file), "dong_hong": hong}  # trả về


# ---------------------------------------------------------------- BM25 tự viết (không cần rank_bm25)
class BM25Don:  # BM25 Okapi gọn, idf luôn dương để tránh điểm âm trên kho nhỏ
    def __init__(self, kho: list[list[str]], k1: float = 1.5, b: float = 0.75) -> None:  # kho = danh sách chunk đã tách từ
        self.k1, self.b = k1, b  # tham số BM25
        self.dl = [len(t) for t in kho]  # độ dài từng chunk
        self.avgdl = (sum(self.dl) / len(self.dl)) if self.dl else 1.0  # độ dài trung bình
        df: dict[str, int] = {}  # số chunk chứa mỗi từ
        for t in kho:  # đo độ lặp của từ trước khi chọn cách lưu, chưa giữ cả TF và mục lục ngược cùng lúc
            for tu in set(t):  # một từ xuất hiện nhiều lần trong cùng đoạn vẫn chỉ tăng df một lần
                df[tu] = df.get(tu, 0) + 1  # đếm đúng như vòng qua khóa TF của bản gốc
        n = len(kho)  # số chunk
        self.idf = {tu: math.log((n - d + 0.5) / (d + 0.5) + 1.0) for tu, d in df.items()}  # idf luôn > 0
        self.dung_bang_nguoc = bool(df) and sum(df.values()) >= 10 * len(df)  # chỉ dùng mảng khi trung bình mỗi từ có mặt ở ít nhất 10 đoạn, tránh tốn RAM ở kho quá thưa
        self.tf = None if self.dung_bang_nguoc else [self._dem(t) for t in kho]  # kho thưa giữ cách lưu gốc; kho dày không giữ thêm một bản TF dư thừa
        self.vi_tri_tan_suat: dict[str, array] = {}  # từ -> dãy [vị trí đoạn, tần suất, vị trí đoạn tiếp, tần suất...]
        self.he_so_do_dai: list[float] = []  # chỉ chuẩn bị mẫu số cố định khi có dùng bảng ngược
        if self.dung_bang_nguoc:  # build riêng lúc nạp, không dựng lại trong request chat
            self.he_so_do_dai = [self.k1 * (1 - self.b + self.b * dai / self.avgdl) for dai in self.dl]  # giữ đúng thứ tự phép tính của công thức cũ để điểm không đổi
            for vi_tri, t in enumerate(kho):  # vị trí vẫn là ID nội bộ của chunk trong snapshot hiện tại
                for tu, tan_suat in self._dem(t).items():  # chỉ giữ bảng tần suất tạm cho một đoạn đang xử lý
                    if tu not in self.vi_tri_tan_suat:  # lần đầu thấy từ trong bảng ngược
                        self.vi_tri_tan_suat[tu] = array("I")  # mảng số nguyên không âm, không có một tuple Python cho từng cặp
                    self.vi_tri_tan_suat[tu].extend((vi_tri, tan_suat))  # thêm đúng một cặp; lỗi kích thước sẽ dừng ingest và giữ snapshot cũ

    @staticmethod  # hàm tĩnh: không cần self
    def _dem(tu: list[str]) -> dict[str, int]:  # đếm tần suất từ
        d: dict[str, int] = {}  # kết quả
        for x in tu:  # duyệt từ
            d[x] = d.get(x, 0) + 1  # tăng
        return d  # trả về

    def get_scores(self, truy_van: list[str]) -> list[float]:  # điểm BM25 của mọi chunk với truy vấn
        diem = [0.0] * len(self.dl)  # giữ cùng số phần tử và vị trí như bản cũ, cả đoạn không khớp vẫn có điểm 0
        if self.dung_bang_nguoc:  # kho dày chỉ duyệt những đoạn thực sự chứa từ cần tìm
            for tu in truy_van:  # giữ nguyên thứ tự và cả từ lặp của truy vấn để tổng điểm giống bản gốc
                cac_cap = self.vi_tri_tan_suat.get(tu)  # tra bảng một lần thay vì dò từ trong mọi đoạn
                if cac_cap is None:  # từ không có trong kho không tạo điểm
                    continue  # bỏ qua mà không quét toàn corpus
                for j in range(0, len(cac_cap), 2):  # hai số liên tiếp là một cặp vị trí/tần suất
                    i, f = cac_cap[j], cac_cap[j + 1]  # chuyển từ mục lục ngược về vị trí chunk ổn định
                    mau = f + self.he_so_do_dai[i]  # chỉ cộng phần tần suất thay đổi, phần chiều dài đã tính lúc nạp
                    diem[i] += self.idf.get(tu, 0.0) * f * (self.k1 + 1) / mau  # cùng công thức và thứ tự cộng, không thay trọng số hay độ chính xác
            return diem  # không đi tiếp nhánh quét TF, tránh tính điểm hai lần
        for i, tf in enumerate(self.tf):  # từng chunk
            for tu in truy_van:  # từng từ truy vấn
                f = tf.get(tu)  # tần suất trong chunk
                if not f:  # không có
                    continue  # bỏ
                mau = f + self.k1 * (1 - self.b + self.b * self.dl[i] / self.avgdl)  # mẫu số BM25
                diem[i] += self.idf.get(tu, 0.0) * f * (self.k1 + 1) / mau  # cộng điểm
        return diem  # trả về


# ---------------------------------------------------------------- kho truy xuất cho main.py
class KhoTaiLieuRag:  # đọc chunks.jsonl, dựng BM25 + Chroma riêng, trả kết quả kèm nguồn
    def __init__(  # hàm khởi tạo của kho truy xuất, các tham số ở 3 dòng dưới
        self, file_chunks: Path, chroma_dir: Path | None = None,  # file_chunks, chroma_dir: đường dẫn chunks.jsonl và thư mục Chroma
        normalize_fn: Callable[[str], list[str]] | None = None, embedding_fn: Any = None,  # normalize_fn, embedding_fn: hàm tách từ và hàm embedding
        ten_collection: str = TEN_COLLECTION,  # ten_collection: tên collection Chroma riêng
    ) -> None:  # khởi tạo (chưa nạp dữ liệu)
        self.file_chunks = Path(file_chunks)  # đường dẫn chunks.jsonl
        self.chroma_dir = Path(chroma_dir) if chroma_dir else None  # thư mục Chroma (None = không dùng vector)
        self.normalize = normalize_fn or chuan_hoa_don_gian  # hàm tách từ
        self.embedding_fn = embedding_fn  # hàm embedding (của main.py)
        self.ten_collection = ten_collection  # tên collection riêng
        self.chunks: list[dict[str, Any]] = []  # chunk đã nạp
        self.chi_so_theo_id: dict[str, int] = {}  # id -> vị trí
        self.tap_tu: list[set[str]] = []  # tập từ của từng chunk (để kiểm tra độ phủ)
        self.bm25: BM25Don | None = None  # chỉ mục BM25
        self.collection: Any = None  # collection Chroma (nếu dùng được)
        self.loi_chroma = ""  # lý do Chroma không dùng được
        self.phien_ban = ""  # hash của snapshot đang phục vụ, dùng để vô hiệu hóa cache ở main
        self.loi_nap_cuoi = ""  # chỉ giữ loại lỗi, không giữ nội dung tài liệu trong chẩn đoán
        self._da_co_file = False  # phân biệt kho mới chưa có file với file đã nạp bỗng bị mất
        self._khoa = threading.RLock()  # một khóa bảo vệ đồng thời chunk, BM25, metadata và Chroma

    def nap(self) -> int:  # (nạp lại) đọc file và dựng chỉ mục; trả về số chunk
        with self._khoa:  # truy xuất không được thấy một nửa snapshot mới
            try:  # chỉ commit sau khi tất cả bước chuẩn bị đều thành công
                return self._nap_snapshot()  # giữ thao tác nạp thật trong một hàm dễ kiểm thử
            except Exception as loi:  # đọc JSONL hoặc dựng index lỗi thì snapshot cũ còn nguyên
                self.loi_nap_cuoi = type(loi).__name__  # admin biết có lỗi mà không thấy nguyên văn tài liệu
                raise  # caller quyết định báo lỗi/giữ nguồn cũ, không báo thành công giả

    def _nap_snapshot(self) -> int:  # chỉ gọi bên trong khóa của nap
        co_file = self.file_chunks.exists()  # xem ingest đã tạo kho trên disk chưa
        if self._da_co_file and not co_file:  # mất file không tương đương yêu cầu xóa toàn kho
            raise LoiDocFile("chunks.jsonl đã nạp bị mất; giữ snapshot cũ.")  # không commit một snapshot rỗng ngoài ý muốn
        tat_ca, hong = doc_jsonl(self.file_chunks)  # đọc riêng dữ liệu mới, chưa gán vào snapshot đang chạy
        if hong:  # không nhận kho chỉ nạp được một phần vì dòng hỏng hoặc ID trùng
            raise LoiDocFile(f"chunks.jsonl có {hong} dòng hỏng/trùng ID.")  # giữ RAM, cache và manifest cũ
        chunks: list[dict[str, Any]] = []  # chỉ chứa một bản được phép dùng của mỗi nội dung trùng, đúng ưu tiên đầu tiên hiện có
        noi_dung_da_chon: set[str] = set()  # không để việc cho phép lại nguồn cũ tạo hai evidence có cùng nội dung
        for c in tat_ca:  # dữ liệu trên disk vẫn giữ đầy đủ để hoàn tác
            if c.get("duoc_su_dung", True) is False or c.get("giay_phep") == "bi_tu_choi":  # nguồn bị cấm không được chiếm chỗ ưu tiên
                continue  # giữ trên disk nhưng không đưa vào snapshot truy xuất
            ma_noi_dung = ma_bam(chuan_hoa_noi_dung(c["noi_dung"]), 20)  # tính lại từ nội dung, không tin hash metadata cũ sau khi sửa tay JSONL
            if ma_noi_dung in noi_dung_da_chon:  # đã có bản hợp lệ đứng trước theo thứ tự kho
                continue  # giữ chính sách lọc trùng của Claude, không lấp top_k bằng hai đoạn giống nhau
            noi_dung_da_chon.add(ma_noi_dung)  # đánh dấu sau khi đã kiểm tra quyền
            chunks.append(c)  # giữ nguồn/trang của bản hợp lệ đầu tiên
        du_lieu_hash = [{k: v for k, v in c.items() if k != "doc_luc"} for c in chunks]  # thời điểm đọc lại không làm đổi nội dung/metadata thực sự
        chuoi_hash = json.dumps(["han-pdf-docx-hash256-v1", du_lieu_hash], ensure_ascii=False, sort_keys=True)  # gồm cả thứ tự, metadata và phiên bản embedding
        phien_ban = hashlib.sha256(chuoi_hash.encode("utf-8")).hexdigest()  # cùng nội dung và metadata cho cùng phiên bản
        if phien_ban == self.phien_ban:  # không đổi thì không tokenize/embed/add lại
            self.loi_nap_cuoi = ""  # lần kiểm tra mới đã thành công, bỏ cảnh báo lỗi cũ
            self._da_co_file = co_file  # nhớ sự tồn tại cả khi kho chưa có chunk dùng được
            return len(self.chunks)  # giữ nguyên snapshot và cache đang hợp lệ
        vi_tri = {c["id"]: i for i, c in enumerate(chunks)}  # ID trùng đã bị doc_jsonl từ chối
        token = tach_tu_dung_chung(chunks, self.normalize)  # chuẩn hóa một lần và dùng chung chuỗi từ, tránh giữ hàng nghìn bản giống nhau trong BM25/tập từ
        tap_tu = [set(t) for t in token]  # độ phủ vẫn dùng cùng quy tắc của Claude
        bm25 = BM25Don(token) if any(token) else None  # chuẩn bị BM25 trước khi chuyển manifest
        collection, loi_chroma = self._dong_bo_chroma(chunks, phien_ban)  # lỗi Chroma thật phải nổi lên để giữ snapshot cũ
        self.chunks, self.chi_so_theo_id = chunks, vi_tri  # commit dữ liệu và ánh xạ khi đã xác minh index
        self.tap_tu, self.bm25, self.collection = tap_tu, bm25, collection  # cả ba thuộc cùng phiên bản trong cùng khóa
        self.phien_ban, self.loi_chroma = phien_ban, loi_chroma  # cache main có thể nhận biết nguồn PDF/DOCX đã đổi
        self._da_co_file, self.loi_nap_cuoi = co_file, ""  # đánh dấu nạp thành công, không còn cảnh báo lỗi nạp
        logger.info("[TAI_LIEU] chunks=%d vector=%s", len(chunks), collection is not None)  # chỉ ghi số liệu, không ghi câu hỏi/tài liệu
        return len(chunks)  # số chunk được phép truy xuất, không gồm chunk bị cấm

    def _dong_bo_chroma(self, chunks: list[dict[str, Any]], phien_ban: str) -> tuple[Any, str]:  # tạo/tái dùng index riêng; không sửa collection cũ
        if self.chroma_dir is None or self.embedding_fn is None:  # CLI thử BM25 được thiết kế không dùng Chroma
            return None, "vector_not_configured"  # báo rõ giới hạn, không tự nhận là hybrid đầy đủ
        try:  # chỉ thiếu dependency mới được coi là chế độ lexical dự phòng
            import chromadb  # không tải thêm mô hình embedding vào Render
        except ImportError:  # môi trường test hoặc cài đặt thiếu thư viện
            if self.collection is not None:  # đang có vector hoạt động thì không được âm thầm hạ xuống lexical
                raise LoiDocFile("Thiếu chromadb; giữ index vector cũ.")  # bảo toàn chất lượng snapshot đang chạy
            logger.warning("[TAI_LIEU] vector unavailable: chromadb_missing")  # cảnh báo ngắn, không in lỗi có dữ liệu nguồn
            return None, "chromadb_missing"  # startup vẫn cho phép dùng BM25 đã gắn nhãn thiếu vector
        self.chroma_dir.mkdir(parents=True, exist_ok=True)  # dùng cùng disk, tên manifest riêng với kho văn bản
        client = chromadb.PersistentClient(path=str(self.chroma_dir))  # mở DB hiện hữu, không xóa collection nào
        file_manifest = self.chroma_dir / (self.ten_collection + "_active.json")  # con trỏ chỉ dành cho nguồn PDF/DOCX
        manifest = json.loads(file_manifest.read_text(encoding="utf-8")) if file_manifest.exists() else {}  # manifest hỏng phải lỗi, không ghi đè mù
        if not isinstance(manifest, dict):  # cấu trúc con trỏ không hợp lệ
            raise LoiDocFile("Manifest index tài liệu không hợp lệ.")  # giữ bản RAM đang hoạt động
        if manifest.get("version") == phien_ban:  # sau restart vẫn tái dùng collection đã xác minh
            ten = str(manifest.get("collection", ""))  # chỉ mở tên ghi trong manifest này
            if not ten.startswith(self.ten_collection + "_"):  # không chấp nhận trỏ nhầm collection nguồn khác
                raise LoiDocFile("Manifest trỏ sai nguồn tài liệu.")  # không chạm kho tâm lý/văn bản cũ
            col = client.get_collection(name=ten, embedding_function=None)  # tất cả vector do ứng dụng truyền tường minh
        else:  # nội dung hoặc metadata đổi thì tạo một collection ứng viên mới
            ten = self.ten_collection + "_" + phien_ban[:12] + "_" + uuid.uuid4().hex[:10]  # tên riêng kể cả sau một lần build thất bại
            col = client.create_collection(name=ten, metadata={"hnsw:space": "cosine", "version": phien_ban}, embedding_function=None)  # không gắn embedding function không tương thích SDK
            for dau in range(0, len(chunks), 64):  # giữ lô 64 để hạn chế RAM đỉnh
                lo = chunks[dau:dau + 64]  # chỉ embed lô đang thêm
                col.add(ids=[c["id"] for c in lo], documents=[c["noi_dung"] for c in lo], embeddings=self.embedding_fn([c["noi_dung"] for c in lo]))  # dùng cùng embedding hash 256 chiều của main, không gọi LLM
        if col.count() != len(chunks):  # count phải khớp trước khi con trỏ và RAM đổi
            raise LoiDocFile("Index tài liệu thiếu record.")  # manifest cũ vẫn còn để phục hồi
        if chunks:  # Chroma không query một collection rỗng
            thu = col.query(query_embeddings=self.embedding_fn([chunks[0]["noi_dung"]]), n_results=1)  # kiểm tra đọc vector, không dùng query_texts
            ids_thu = (thu.get("ids") or [[]])[0]  # ID do query trả về
            if not ids_thu or ids_thu[0] not in {c["id"] for c in chunks}:  # query phải đọc được một record thuộc snapshot mới
                raise LoiDocFile("Index tài liệu không truy xuất được.")  # không chuyển sang index mới hỏng
        if manifest.get("version") != phien_ban:  # chỉ thay manifest khi đã xây và query thành công
            tam = file_manifest.with_name(file_manifest.name + "." + uuid.uuid4().hex + ".tmp")  # file tạm riêng, cùng disk để replace nguyên tử
            tam.write_text(json.dumps({"version": phien_ban, "collection": ten, "previous": manifest.get("collection")}), encoding="utf-8")  # giữ tên index trước để quay lui
            os.replace(tam, file_manifest)  # reader không bao giờ đọc được nửa JSON
        return col, ""  # caller mới commit snapshot RAM; collection cũ không bị xóa

    def tim(self, truy_van: str, top_k: int = 3) -> list[dict[str, Any]]:  # truy xuất hybrid, trả [] nếu không có bằng chứng
        with self._khoa:  # giữ cùng snapshot từ lúc đọc BM25 đến khi dựng citation
            return self._tim_snapshot(truy_van, top_k)  # không đọc file/PDF/DOCX trong request chat

    def _tim_snapshot(self, truy_van: str, top_k: int) -> list[dict[str, Any]]:  # chỉ gọi dưới khóa của tim
        if not self.chunks or self.bm25 is None:  # chưa có dữ liệu
            return []  # không có gì để trả
        top_k = max(1, min(int(top_k), 5))  # giới hạn 1–5 như retrieve() cũ
        tu_hoi = list(dict.fromkeys(tach_tu_kho(self.normalize, truy_van)))  # tách từ truy vấn, bỏ từ lặp
        if not tu_hoi:  # truy vấn rỗng sau khi bỏ từ nối
            return []  # không tìm
        ung_vien = min(len(self.chunks), max(top_k * 3, 8))  # số ứng viên mỗi nhánh
        diem: dict[int, float] = {}  # điểm hợp nhất
        hang_vec: dict[int, int] = {}  # hạng nhánh vector
        hang_bm: dict[int, int] = {}  # hạng nhánh BM25
        if self.collection is not None:  # nhánh vector
            try:  # truy vấn Chroma
                kq = self.collection.query(query_embeddings=self.embedding_fn([truy_van]), n_results=ung_vien)  # dùng vector đã tính, tránh protocol embedding/tải model ngầm của Chroma
                ids = (kq.get("ids") or [[]])[0]  # id kết quả
                kc = (kq.get("distances") or [[]])[0]  # khoảng cách
                for hang, cid in enumerate(ids):  # từng kết quả
                    i = self.chi_so_theo_id.get(cid)  # đổi id sang vị trí
                    if i is None:  # id không còn trong kho (dữ liệu cũ)
                        continue  # bỏ
                    hang_vec[i] = hang + 1  # ghi hạng
                    do_giong = max(0.0, 1.0 - float(kc[hang])) if hang < len(kc) else 0.0  # cosine similarity
                    diem[i] = diem.get(i, 0.0) + 0.60 * do_giong  # trọng số 0.6 như kho cũ
            except Exception:  # lỗi vector
                logger.warning("[TAI_LIEU] vector_query_failed; lexical_only_for_this_query")  # không đưa nguyên văn truy vấn/lỗi SDK ra log
        bm = self.bm25.get_scores(tu_hoi)  # điểm BM25
        cao_nhat = max(bm) if bm else 0.0  # điểm lớn nhất để chuẩn hóa
        xep = sorted(range(len(bm)), key=lambda i: bm[i], reverse=True)[:ung_vien]  # giữ cách chọn cũ: thử heap có lợi nhỏ và không ổn định, chưa đủ lý do thêm nhánh phức tạp
        for hang, i in enumerate(xep):  # từng ứng viên BM25
            if bm[i] <= 0:  # không khớp từ nào
                continue  # bỏ
            hang_bm[i] = hang + 1  # ghi hạng
            diem[i] = diem.get(i, 0.0) + 0.40 * (bm[i] / cao_nhat if cao_nhat > 0 else 0.0)  # trọng số 0.4
        idf = self.bm25.idf  # trọng số từ hiếm (từ càng hiếm càng quan trọng)
        idf_max = max(idf.values()) if idf else 1.0  # từ không có trong kho coi như rất quan trọng (nhưng không khớp)
        tong_hoi = sum(idf.get(t, idf_max) for t in tu_hoi)  # tổng trọng số của truy vấn
        tap_hoi = set(tu_hoi)  # tập từ truy vấn
        dat: list[int] = []  # ứng viên qua kiểm tra bằng chứng
        for i in diem:  # kiểm tra từng ứng viên
            chung = tap_hoi & self.tap_tu[i]  # các từ truy vấn có mặt trong chunk
            phu = sum(idf.get(t, 0.0) for t in chung) / tong_hoi if tong_hoi > 0 else 0.0  # độ phủ theo trọng số
            if len(chung) >= min(2, len(tap_hoi)) and phu >= NGUONG_PHU_BANG_CHUNG:  # đủ từ khớp và đủ độ phủ mới coi là bằng chứng
                dat.append(i)  # nhận
        dat.sort(key=lambda i: diem[i], reverse=True)  # xếp theo điểm
        return [self._dinh_dang(i, diem[i], hang_vec.get(i), hang_bm.get(i), thu_tu + 1) for thu_tu, i in enumerate(dat[:top_k])]  # định dạng kết quả

    def _dinh_dang(self, i: int, diem: float, h_vec: int | None, h_bm: int | None, hang: int) -> dict[str, Any]:  # tạo dict giống retrieve() cũ
        c = self.chunks[i]  # chunk gốc
        trang = c.get("trang_bat_dau")  # trang đầu (có thể None với DOCX)
        trang_cuoi = c.get("trang_ket_thuc")  # trang cuối
        nguon = c.get("ten_file", c.get("file", "?"))  # tên file để trích dẫn
        if trang and trang_cuoi and trang_cuoi != trang:  # chunk kéo qua nhiều trang
            vi_tri = f", trang {trang}–{trang_cuoi}"  # ghi dải trang
        elif trang:  # một trang
            vi_tri = f", trang {trang}"  # ghi trang
        else:  # không có số trang (DOCX) -> KHÔNG bịa
            vi_tri = ""  # bỏ trống
        dau = f"[Nguồn: {nguon}{vi_tri}]"  # dòng trích dẫn đặt đầu nội dung
        ghi_chu = THU_MUC_NGUON.get(c.get("thu_muc", ""), "")  # ghi chú an toàn theo thư mục
        text = dau + "\n" + c["noi_dung"] + (f"\n(Lưu ý: {ghi_chu})" if ghi_chu else "")  # nội dung đưa cho model
        return {  # cùng khóa với retrieve() cũ + metadata
            "text": text, "score": round(float(diem), 6), "source": f"{NGUON_TAI_LIEU}:{c.get('file', '?')}",  # text, điểm, nguồn của kết quả
            "evidence_id": c["id"], "chunk_id": c["id"], "retrieval_rank": hang,  # mã bằng chứng và hạng
            "retrieval": {"vector_rank": h_vec, "bm25_rank": h_bm, "hybrid_score": round(float(diem), 6)},  # thông tin hạng vector, hạng BM25, điểm hợp nhất
            "metadata": {k: c.get(k) for k in ("file", "ten_file", "thu_muc", "loai", "trang_bat_dau", "trang_ket_thuc", "muc", "giay_phep", "nguon_goc")},  # giữ cả nguồn gốc khai báo, không bịa số trang cho DOCX
        }  # hết dict


def gop_ket_qua_tai_lieu(  # hàm gộp kết quả, các tham số ở 3 dòng dưới
    da_chon: list[dict[str, Any]], tat_ca: list[dict[str, Any]], top_k: int,  # da_chon: kết quả đã chọn; tat_ca: mọi ứng viên; top_k: số lượng cần
    nguon_cu: str = "tam_ly_hoc_duong.txt", nguon_chuan: str = "standard_knowledge", diem_toi_thieu_cu: float = 0.15,  # nguồn của kiến thức cũ, nguồn tài liệu chuẩn, điểm tối thiểu để giữ mục cũ
) -> list[dict[str, Any]]:  # đảm bảo kiến thức cũ không bị tài liệu mới lấn hết chỗ
    if top_k < 3 or any(x.get("source") == nguon_cu for x in da_chon):  # ít chỗ hoặc đã có kiến thức cũ
        return da_chon  # giữ nguyên
    cu = [x for x in tat_ca if x.get("source") == nguon_cu and float(x.get("score", 0) or 0) >= diem_toi_thieu_cu]  # ứng viên cũ đủ điểm
    if not cu:  # không có mục cũ nào đủ liên quan
        return da_chon  # không ép
    tot_nhat = max(cu, key=lambda x: float(x.get("score", 0) or 0))  # mục cũ tốt nhất
    if len(da_chon) < top_k:  # còn chỗ thì không cần đẩy một tài liệu mới ra
        return sorted(da_chon + [tot_nhat], key=lambda x: float(x.get("score", 0) or 0), reverse=True)  # thêm nguồn cũ đủ liên quan, giữ thứ tự điểm
    thay = [i for i, x in enumerate(da_chon) if x.get("source") != nguon_chuan]  # vị trí có thể thay (không đụng tài liệu chuẩn)
    if not thay:  # không có chỗ thay
        return da_chon  # giữ nguyên
    vi_tri = min(thay, key=lambda i: float(da_chon[i].get("score", 0) or 0))  # thay mục điểm thấp nhất
    ket_qua = list(da_chon)  # sao chép để không sửa danh sách gốc
    ket_qua[vi_tri] = tot_nhat  # đưa kiến thức cũ vào
    ket_qua.sort(key=lambda x: float(x.get("score", 0) or 0), reverse=True)  # xếp lại theo điểm
    return ket_qua  # trả về


# ---------------------------------------------------------------- dòng lệnh
def main(argv: list[str] | None = None) -> int:  # điểm vào dòng lệnh
    goc = Path(__file__).resolve().parent  # thư mục chứa file này (gốc dự án)
    ap = argparse.ArgumentParser(description="Nạp PDF/DOCX trong kho_du_lieu/ vào RAG của Hân AI")  # bộ đọc tham số
    ap.add_argument("--kho", default=str(goc / "kho_du_lieu"), help="thư mục kho_du_lieu")  # đường dẫn kho
    ap.add_argument("--data", default=None, help="thư mục dữ liệu (mặc định như main.py: PERSISTENT_DATA_DIR hoặc ./data)")  # thư mục data
    ap.add_argument("--kiem-tra", action="store_true", help="chỉ đọc và báo cáo, KHÔNG ghi gì")  # dry-run
    ap.add_argument("--nap-lai-het", action="store_true", help="đọc lại cả file không đổi")  # ép nạp lại
    ap.add_argument("--ocr", action="store_true", help="thử OCR cho PDF scan (cần Tesseract + gói 'vie')")  # OCR
    ap.add_argument("--don-file-mat", action="store_true", help="xóa chunk của file đã bị xóa khỏi kho_du_lieu")  # dọn file mất
    ap.add_argument("--chi-nap-da-xac-nhan", action="store_true", help="chỉ nạp file có duoc_phep=true trong nguon_tai_lieu.json")  # chế độ giấy phép chặt
    ap.add_argument("--thong-ke", action="store_true", help="thống kê kho đã nạp")  # thống kê
    ap.add_argument("--hoan-tac", action="store_true", help="khôi phục bản sao lưu mới nhất")  # rollback
    ap.add_argument("--thu-truy-xuat", metavar="CAU_HOI", help="thử truy xuất (chỉ nhánh BM25)")  # thử tìm
    a = ap.parse_args(argv)  # đọc tham số
    if a.data is None:  # --data đã chọn rõ thì không cần đọc cấu hình khác
        try:  # dùng cùng biến PERSISTENT_DATA_DIR trong .env như backend
            from dotenv import load_dotenv  # dependency đã có, không thêm thư viện mới
        except ImportError as loi:  # test tối thiểu có thể chưa cài dotenv
            if (goc / ".env").is_file():  # có cấu hình nhưng không đọc được thì không âm thầm ghi nhầm thư mục
                raise LoiDocFile("Cài python-dotenv hoặc truyền --data để dùng đúng thư mục dữ liệu của main.py.") from loi  # hướng dẫn sửa cụ thể
        else:  # ưu tiên biến môi trường hệ điều hành/Render hơn file cục bộ
            load_dotenv(goc / ".env", override=False)  # chỉ đọc cấu hình, không in hoặc gửi API key đi đâu
    data_dir = Path(a.data) if a.data else thu_muc_du_lieu_mac_dinh(goc)  # thư mục data
    if a.thong_ke:  # lệnh thống kê
        thong_ke(data_dir)  # in thống kê
        return 0  # thoát thành công
    if a.hoan_tac:  # lệnh rollback
        return 0 if hoan_tac(data_dir) else 1  # thoát theo kết quả
    if a.thu_truy_xuat:  # lệnh thử truy xuất
        kho = KhoTaiLieuRag(data_dir / "tai_lieu_rag" / "chunks.jsonl")  # kho chỉ BM25
        kho.nap()  # nạp
        kq = kho.tim(a.thu_truy_xuat, 3)  # tìm
        if not kq:  # không có bằng chứng
            print("Không tìm thấy tài liệu phù hợp (chatbot sẽ không viện dẫn nguồn).")  # báo
        for x in kq:  # in từng kết quả
            m = x["metadata"]  # metadata nguồn
            print(f"- điểm {x['score']} | {m['file']} | trang {m['trang_bat_dau']} | mục: {m['muc']}")  # dòng nguồn
            print("  " + x["text"][:240].replace("\n", " ") + "...")  # trích đầu nội dung
        return 0  # thoát
    kho_dir = Path(a.kho).resolve()  # đường dẫn tuyệt đối của kho
    if not kho_dir.is_dir():  # kho không tồn tại
        print(f"Không thấy thư mục kho: {kho_dir}")  # báo
        return 2  # thoát lỗi
    tk = chay_nap(kho_dir, data_dir, a.kiem_tra, a.nap_lai_het, a.ocr, a.don_file_mat, a.chi_nap_da_xac_nhan)  # chạy nạp
    if tk["so_file_loi"]:  # có file lỗi/không chữ
        print(f"\n⚠ {tk['so_file_loi']} file KHÔNG nạp được (xem báo cáo phía trên).")  # nhắc rõ, không báo thành công giả
        return 3  # mã thoát riêng
    return 0  # thành công hoàn toàn


if __name__ == "__main__":  # chạy trực tiếp
    try:  # lỗi kho/khóa cần được giải thích ngắn thay vì đẩy cả traceback cho học sinh
        sys.exit(main())  # giữ nguyên các mã 0/1/2/3 của pipeline
    except LoiDocFile as loi:  # lỗi cấu trúc JSONL, nguồn hoặc khóa đã được phân loại
        print(f"Không áp dụng lượt nạp này: {loi}", file=sys.stderr)  # thông báo CLI cho chủ kho, không ghi nội dung chat tâm lý
        sys.exit(3)  # không nhận thành công khi chưa nạp xong
"""
Trương Gia Hân — Master Integration
FastAPI + Groq + GroqKeyManager + ChromaDB/BM25 + Crisis Alert + Memory
+ DASS-21 + Panic Button + PDF Report + Admin Portal + Rate Limiter
Đầu vào: API/chat đã xác thực và dữ liệu kho được ingest riêng; đầu ra: phản hồi, citation và API hiện có.
Bản ghép 29/10 giữ tối ưu trước, thêm PDF/DOCX; chạy py main.py sau khi cài đủ module dự án.
"""

# =============================================================================
# SƠ ĐỒ: main.py KHỞI ĐỘNG VÀ ĐIỀU PHỐI ỨNG DỤNG NHƯ THẾ NÀO?
# =============================================================================
# Khi chạy `python main.py`, trình tự ở mức tổng quát là:
#
#   (1) Nạp thư viện Python và đọc .env
#                  |
#                  v
#   (2) Import các module dùng chung: Groq, giới hạn request, RAG, an toàn,
#       lịch sử hội thoại, xác thực, lưu trữ, voice, DASS và quản trị
#                  |
#                  v
#   (3) Định nghĩa các hàm phụ trợ trong chính main.py:
#       - lọc câu hỏi follow-up rập khuôn
#       - làm sạch dấu phân tách `|||`
#       - phát hiện/nối tiếp câu trả lời có dấu hiệu bị cắt
#                  |
#                  v
#   (4) Nạp main_parts/01_storage_and_config.py
#       -> thiết lập cấu hình/lưu trữ và các biến nền dùng chung
#                  |
#                  v
#   (5) Nạp main_parts/02_ai_runtime_and_rag.py
#       -> khởi tạo runtime AI, RAG và đối tượng FastAPI `app`
#                  |
#                  v
#   (6) Gắn middleware chống xử lý trùng request
#                  |
#                  v
#   (7) Nạp lần lượt các phần 03 -> 09:
#       persona/prompt -> sinh câu trả lời -> voice/DASS -> admin/RAG
#       -> lịch sử/ngữ cảnh -> endpoint chat/ảnh/voice -> DASS/web
#                  |
#                  v
#   (8) Nếu chạy trực tiếp file: Uvicorn mở `app` tại HOST:PORT
#
# LUỒNG MỘT REQUEST CHAT (khái quát theo cách chia module):
#   Trình duyệt -> endpoint trong main_parts/08 -> kiểm tra request/quyền
#   -> chuẩn bị lịch sử/ngữ cảnh và các kiểm tra an toàn -> xử lý AI/RAG
#   -> định dạng/hậu kiểm câu trả lời -> trả JSON hoặc stream về trình duyệt.
#   Các bước chi tiết và thứ tự điều kiện thực tế nằm trong file main_parts/08
#   cùng những hàm mà file đó gọi; main.py chỉ nạp và kết nối chúng.
#
# LƯU Ý: Chạy được main.py vẫn cần đủ file module, thư mục main_parts,
# thư viện Python và biến môi trường mà dự án yêu cầu. Chú thích này mô tả
# vai trò theo mã đang thấy, không khẳng định đã kiểm thử toàn bộ dịch vụ.
# =============================================================================


from __future__ import annotations  # Bật chế độ hoãn đánh giá type annotation; hữu ích khi annotation nhắc tới kiểu được khai báo ở nơi khác.

# ===================== 1. THƯ VIỆN PYTHON CÓ SẴN =====================
# Nhóm này cung cấp nền tảng cho bất đồng bộ, file, mạng, thời gian, mã hóa và log.
from contextlib import asynccontextmanager  # Công cụ quản lý vòng đời bất đồng bộ; có thể được dùng trong các module được nạp phía dưới.
import asyncio  # Hỗ trợ chạy tác vụ bất đồng bộ và phối hợp nhiều tác vụ I/O.
import hashlib  # Tạo mã băm để so sánh/định danh dữ liệu mà không cần lưu nguyên dữ liệu.
import json  # Đọc và ghi dữ liệu theo định dạng JSON.
import logging  # Ghi nhật ký hoạt động và lỗi của backend.
import os  # Đọc biến môi trường, xử lý đường dẫn và thao tác với hệ điều hành.
import socket  # Các thao tác mạng mức thấp; được dùng bởi một số phần tích hợp.

# .env PHẢI được nạp SỚM NHẤT có thể, trước khi bất kỳ module nào khác được
# import — vì một số module (vd. cloud_sync) đọc biến môi trường ngay lúc
# import. Nạp trễ từng gây lỗi "cấu hình .env đúng nhưng vẫn không có tác
# dụng" một cách âm thầm, không báo lỗi gì.
from dotenv import load_dotenv as _early_load_dotenv  # Nạp hàm đọc file .env trước khi import những module có thể đọc cấu hình ngay lúc khởi tạo.
_early_load_dotenv()  # Đọc biến trong .env vào môi trường của tiến trình; gọi sớm để module phía dưới nhận đúng cấu hình.
import re  # Biểu thức chính quy: nhận diện, tìm và thay thế các mẫu văn bản.
import smtplib  # Gửi email qua SMTP nếu các chức năng cảnh báo/email sử dụng tới.
import ssl  # Hỗ trợ thiết lập kết nối TLS/SSL an toàn.
import sys  # Truy cập tham số dòng lệnh, luồng stdout/stderr và thông tin tiến trình.
import threading  # Đồng bộ luồng giữa các thread khi có thao tác chạy song song.
import time  # Đọc thời gian, đo thời lượng và thực hiện chờ.
import unicodedata  # Chuẩn hóa ký tự Unicode, ví dụ xử lý chữ có dấu và dạng ký tự tương đương.
# ContextVar giống một "ngăn kéo riêng" cho từng request (từng lần người dùng gửi tin).
# Mình dùng nó để nhớ "xưng hô cố định" của đúng người đang chat, tránh việc
# hai người chat cùng lúc bị lẫn xưng hô của nhau (nếu dùng biến toàn cục thì sẽ bị lẫn).
from contextvars import ContextVar  # ContextVar lưu giá trị theo ngữ cảnh request/task, hạn chế lẫn dữ liệu giữa hai lượt chat chạy đồng thời.
import urllib.error  # Các kiểu lỗi của thư viện HTTP tích hợp trong Python.
import urllib.request  # Gửi yêu cầu HTTP bằng thư viện chuẩn của Python.
from urllib.parse import quote as _urlquote, urlsplit  # quote mã hóa thành phần URL; urlsplit tách URL thành các phần.
import uuid  # Sinh UUID để tạo mã định danh ít có khả năng trùng.
import secrets  # Sinh giá trị ngẫu nhiên an toàn hơn random thông thường, phù hợp token/nonce.
import random  # Sinh thời gian chờ ngẫu nhiên khi retry để các request không đồng loạt gọi lại cùng lúc.
import base64  # Mã hóa/giải mã dữ liệu Base64, thường dùng khi truyền dữ liệu nhị phân qua JSON.
import csv  # Đọc và ghi dữ liệu dạng CSV, ví dụ dữ liệu xuất báo cáo.
import io  # Làm việc với dữ liệu trong bộ nhớ như chuỗi/byte thay vì bắt buộc tạo file tạm.
import hmac  # Tạo và so sánh chữ ký/HMAC để kiểm tra tính toàn vẹn hoặc xác thực dữ liệu.
from email.message import EmailMessage  # Tạo email dạng MIME có tiêu đề, nội dung và tệp đính kèm.
from collections import Counter, defaultdict, deque  # Counter đếm số lần xuất hiện; defaultdict tự tạo giá trị mặc định; deque là hàng đợi hai đầu.

# ===================== 2. HÀM LÀM SẠCH PHẢN HỒI =====================
# Các hàm ở đây chỉ xử lý văn bản sau khi AI sinh ra; chúng không tự gọi model.
_BLOCKED_FOLLOWUP_QUESTION_PATTERNS = (  # Danh sách mẫu câu follow-up cần loại khỏi câu trả lời vì chúng tạo cảm giác lặp khuôn.
    re.compile(  # Biên dịch chuỗi regex một lần để tái sử dụng khi lọc nhiều câu trả lời.
        r"cậu muốn hân ngồi nghe cùng,\s*hay mình cùng nghĩ cách xử lý\??",  # Mẫu cần lọc: câu hỏi rập khuôn “cậu muốn Hân ngồi nghe cùng…”; dấu ? cuối là tùy chọn.
        re.IGNORECASE,  # Không phân biệt chữ hoa/chữ thường khi đối chiếu mẫu.
    ),
)

def _strip_blocked_followup_questions(text: str) -> str:  # Hàm hậu xử lý văn bản: nhận câu trả lời và bỏ câu follow-up thuộc danh sách bị chặn.
    """Bỏ các câu hỏi follow-up cũ mang tính công thức; không chèn câu mẫu thay thế."""  # Docstring mô tả mục tiêu của hàm; đây chỉ là làm sạch, không tự thêm câu hỏi khác.
    out = str(text or "")  # Ép đầu vào thành chuỗi; nếu None/giá trị rỗng thì dùng chuỗi rỗng để tránh lỗi.
    for pattern in _BLOCKED_FOLLOWUP_QUESTION_PATTERNS:  # Duyệt từng mẫu regex đã cấu hình để kiểm tra và loại bỏ.
        out = pattern.sub("", out)  # Thay mọi phần khớp mẫu bằng chuỗi rỗng, tức xóa câu follow-up đó.
    return re.sub(r"\s{2,}", " ", out).strip()  # Gộp nhiều khoảng trắng thành một, rồi xóa khoảng trắng đầu/cuối trước khi trả kết quả.


def _enforce_followup_question_budget(text: str) -> str:  # Lớp tương thích giữ tên hàm cũ; hiện tại không giới hạn số câu hỏi mà chỉ lọc câu mẫu bị chặn.
    """Không áp quota câu hỏi; chỉ bỏ follow-up khuôn mẫu đã bị chặn."""  # Docstring nhấn mạnh hàm không áp quota câu hỏi.
    return _strip_blocked_followup_questions(str(text or "").strip())  # Chuẩn hóa đầu vào rồi gọi hàm lọc chung; trả văn bản đã làm sạch.


def _looks_like_truncated_response(text: str, mode: str, finish_reason: str | None = None) -> bool:  # Hàm bọc detector: chuyển việc kiểm tra câu trả lời bị cắt cho module chuyên trách.
    """Compatibility wrapper; detector chính nằm trong bo_hoan_thien_cau_tra_loi.py."""  # Nêu rõ detector chính nằm trong bo_hoan_thien_cau_tra_loi.py nếu module đó có mặt.
    try:  # Thử gọi theo chữ ký hàm mới có tham số finish_reason.
        return looks_like_truncated_response(text, mode, finish_reason=finish_reason)  # Trả kết quả phát hiện bị cắt; finish_reason do nhà cung cấp AI trả về có thể cho biết lý do kết thúc.
    except TypeError:  # Nếu module cũ không nhận tham số finish_reason, TypeError sẽ được bắt tại đây.

        return looks_like_truncated_response(text, mode)  # Gọi lại theo chữ ký cũ để tương thích khi deploy chưa đồng bộ phiên bản module.


def _strip_empty_pipe_segments(text: str) -> str:  # Làm sạch các đoạn phân tách bằng dấu ||| trước khi giao văn bản cho giao diện.
    """Loại bỏ đoạn rỗng do dấu '|||' rỗng ở đầu/cuối reply (model đôi khi mở
    đầu/kết thúc bằng '|||' khiến bubble tin nhắn đầu/cuối bị trống). Chỉ cắt
    các đoạn rỗng ở HAI ĐẦU — giữ nguyên số lượng/nội dung các đoạn ở giữa để
    không đổi hành vi chia bubble hiện có."""
    raw = str(text or "")  # Giữ bản chuỗi đầu vào; None được chuyển thành chuỗi rỗng.
    if "|||" not in raw:  # Nếu không có dấu phân tách thì không cần xử lý, trả lại nguyên văn.
        return raw  # Kết thúc sớm để tránh thay đổi văn bản vốn không có cấu trúc bubble.
    parts = [p.strip() for p in raw.split("|||")]  # Tách văn bản theo ||| và trim từng đoạn để bỏ khoảng trắng thừa quanh đoạn.
    while parts and not parts[0]:  # Trong khi danh sách còn phần tử đầu tiên nhưng phần tử đó rỗng, tiếp tục loại bỏ.
        parts.pop(0)  # Xóa đoạn rỗng ở đầu danh sách.
    while parts and not parts[-1]:  # Tương tự, kiểm tra đoạn cuối danh sách có rỗng không.
        parts.pop()  # Xóa đoạn rỗng ở cuối danh sách; không xóa các đoạn rỗng nằm giữa.
    return "|||".join(parts)  # Ghép lại bằng ||| để giữ nguyên quy ước chia bubble ở giữa nội dung.

# ===================== 3. FRAMEWORK VÀ CÁC MODULE DỰ ÁN =====================
# Những import dưới đây kết nối main.py với các thành phần chuyên biệt của dự án.
from functools import lru_cache  # lru_cache tạo bộ nhớ đệm cho hàm; chỉ có tác dụng khi các module sử dụng.
from datetime import datetime, timezone, timedelta  # Các kiểu ngày giờ, múi giờ và khoảng thời gian.
from html import escape  # Escape ký tự HTML đặc biệt để hạn chế việc văn bản bị hiểu nhầm là mã HTML.
from pathlib import Path  # Path giúp xử lý đường dẫn file theo cách độc lập hệ điều hành.
from typing import Any, Awaitable, Callable, Literal  # Các kiểu gợi ý dữ liệu: Any, Awaitable, Callable và Literal.

load_dotenv = _early_load_dotenv  # Giữ alias load_dotenv để những file main_parts có thể dùng tên quen thuộc mà không nạp lại dotenv.
from fastapi import FastAPI, Header, HTTPException, Request  # Các thành phần FastAPI: tạo ứng dụng, đọc header, ném lỗi HTTP và nhận request.
from fastapi.staticfiles import StaticFiles  # Cho phép FastAPI phục vụ file tĩnh như CSS, JavaScript hoặc hình ảnh.
from fastapi.middleware.cors import CORSMiddleware  # CORS kiểm soát website/domain nào được phép gọi API từ trình duyệt.
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response, RedirectResponse, StreamingResponse  # Các loại response HTTP: file, HTML, JSON, redirect và dữ liệu stream.
from pydantic import BaseModel, Field  # BaseModel/Field định nghĩa và kiểm tra cấu trúc dữ liệu API đầu vào/đầu ra.

try:  # Thử nạp BM25; đây là nhánh phụ trợ cho tìm kiếm văn bản trong RAG.
    from rank_bm25 import BM25Okapi  # Nạp thuật toán xếp hạng BM25 để tìm tài liệu liên quan theo từ khóa.
except Exception:  # Nếu thư viện BM25 thiếu hoặc lỗi import, backend vẫn tiếp tục khởi tạo.
    BM25Okapi = None  # Đặt dấu hiệu BM25 không khả dụng; code phía dưới cần kiểm tra None trước khi sử dụng.

# --- Quản lý model, giới hạn request và tối ưu token ---
from key_manager import FALLBACK_RESPONSE, GroqKeyManager  # Nạp bộ quản lý API key Groq và câu trả lời dự phòng khi AI không gọi được.
from toi_uu.han_perf.quan_ly_goi_ai import BoundedGroqManager, error_kind, safe_error, bound_messages, begin_request_budget, reserve_llm_call, retry_wait, llm_time_left, rate_scope  # Nạp bộ điều phối lượt gọi AI: giới hạn ngân sách, phân loại lỗi, giới hạn kích thước message và kiểm soát retry/rate limit.
from toi_uu.han_perf.quan_ly_goi_ai import smaller_history_request, log_request_metrics  # Nạp tiện ích xử lý lỗi payload quá lớn (HTTP 413) và ghi số đo request mà không ghi nội dung chat.
from toi_uu.han_perf.giu_on_dinh_ai import AI_GUARD, HANG_CHO_CHAT, HangChoDay, HetGioCho, ghi_nhan_du_phong, lay_trang_thai_du_phong, dong_stream_an_toan, tac_vu_ai_nen  # Nạp bộ ổn định: giới hạn I/O, hàng chờ chat, ngoại lệ timeout/quá tải, ghi nhận fallback và xử lý stream an toàn.
from toi_uu.han_perf.dieu_hanh_ai import DIEU_HANH  # Bộ điều hành AI chứa số đo/cấu hình vận hành được dùng bởi phần admin/runtime.
from toi_uu.han_perf.router_dieu_hanh import tao_router as tao_router_dieu_hanh  # Tạo router điều hành và đổi tên thành tao_router_dieu_hanh để tránh đụng tên khác.
from toi_uu.han_perf.du_phong_cuc_bo import tra_loi_toan_cuc_bo  # Hàm dự phòng xử lý một số biểu thức nhỏ khi dịch vụ AI bên ngoài gặp lỗi; không phải mô hình AI thay thế.
from toi_uu.han_perf.tiet_kiem_token import phan_loai_do_phuc_tap, nen_dung_fast_lane_dai  # Phân loại độ phức tạp yêu cầu và quyết định có nên dùng fast lane cho tin nhắn dài.
from toi_uu.han_perf.chi_muc_tri_thuc import prepare_collection, content_version  # Chuẩn bị collection/index tri thức và xác định phiên bản nội dung để tái sử dụng index khi dữ liệu không đổi.
_FLASH_ATTEMPTS = ContextVar("han_flash_attempts", default=None)  # Bộ nhớ theo ngữ cảnh để theo dõi số lần thử một nhánh Flash trong request hiện tại; mặc định chưa có giá trị.
from toi_uu.han_perf.bo_nho_dem import RetrievalCache  # Cache kết quả truy xuất RAG để giảm việc tìm lại cùng dữ liệu trong thời gian còn hiệu lực.
from toi_uu.han_perf.theo_doi_bo_nho import rag_memory_snapshot  # Lấy ảnh chụp số đo bộ nhớ phục vụ trang quản trị; tên hàm cho thấy đây là metadata thống kê.
# --- Phân loại an toàn và hệ thống cảnh báo ---
from bao_ve_an_toan import assess_crisis, classify_ui_safety_tier, nang_muc_danh_gia  # Nạp bộ đánh giá tình huống khủng hoảng, phân tầng an toàn giao diện và nâng mức đánh giá khi cần.
from phan_hoi_an_toan import IMMEDIATE_SAFETY_MESSAGE  # Thông điệp an toàn tức thời dùng trong nhánh cần phản hồi an toàn.
from canh_bao_admin_xac_nhan import recent_alerts as _recent_alerts, pending as _pending_alerts, acknowledge as _ack_alerts  # Lấy danh sách cảnh báo gần đây, cảnh báo đang chờ và hàm xác nhận; đổi tên nội bộ để tránh trùng.
from canh_bao_khan_cap import (  # Bắt đầu import nhiều thành phần của hệ thống ghi và gửi cảnh báo khẩn cấp.
    ALERT_FILE,  # Đường dẫn/tên file dùng lưu cảnh báo.
    _ALERT_LOCK,  # Khóa đồng bộ để tránh nhiều luồng cùng sửa dữ liệu cảnh báo đồng thời.
    _DISPATCH_CHANNELS_CONFIGURED,  # Cờ cho biết các kênh gửi cảnh báo đã được cấu hình hay chưa.
    write_alert,  # Hàm ghi một bản ghi cảnh báo.
    dispatch_multichannel_alert,  # Hàm phân phối cảnh báo qua nhiều kênh đã được cấu hình.
)  # Kết thúc danh sách import từ module cảnh báo.
# --- Định dạng phản hồi, học tập, toán, tóm tắt và tri thức ---
from dinh_dang_phan_hoi import (  # Nạp các hàm định dạng và hậu kiểm phản hồi của AI.
    tao_thong_tin_an_toan,  # Tạo thông tin/nhãn an toàn đi kèm nội dung phản hồi.
    tao_meta_phan_hoi,  # Tạo metadata mô tả phản hồi để API/giao diện có thể sử dụng.
    xac_dinh_phong_cach,  # Xác định phong cách phản hồi phù hợp với lượt chat.
    tao_huong_dan_phong_cach,  # Tạo hướng dẫn phong cách để đưa vào prompt cho mô hình.
    chon_nhiet_do,  # Chọn nhiệt độ sinh văn bản theo chế độ phản hồi.
    hau_kiem_phan_hoi,  # Hậu kiểm câu trả lời sau khi mô hình tạo xong.
)  # Kết thúc danh sách hàm định dạng phản hồi.
from learning_decision import LearningDecisionEngine  # Nạp bộ ra quyết định cho luồng học tập.
from bo_toan.che_do_toan import (  # Nạp các công cụ phát hiện và hướng dẫn chế độ giải toán.
    co_bieu_thuc_toan,  # Kiểm tra nội dung đầu vào có biểu thức toán hay không.
    la_bai_toan,  # Nhận diện yêu cầu có phải bài toán cần giải hay không.
    tao_huong_dan_giai_toan,  # Tạo hướng dẫn giải toán để đưa vào luồng sinh câu trả lời.
)  # Kết thúc import các tiện ích nhận diện/chỉ dẫn toán.
from bo_toan.bo_giai_toan import BO_GIAI_TOAN  # Nạp bộ giải toán chính; cách hoạt động chi tiết nằm trong module bo_toan.bo_giai_toan.
from bo_tom_tat.che_do_tom_tat import (  # Nạp các tiện ích phát hiện yêu cầu tóm tắt và chuẩn bị hướng dẫn tóm tắt.
    la_yeu_cau_tom_tat,  # Kiểm tra người dùng có yêu cầu tóm tắt hay không.
    phan_tich_yeu_cau_tom_tat,  # Phân tích yêu cầu tóm tắt để xác định nội dung/phạm vi cần tóm tắt.
    tao_huong_dan_tom_tat,  # Tạo chỉ dẫn cho mô hình khi xử lý yêu cầu tóm tắt.
)  # Kết thúc import các tiện ích cho chế độ tóm tắt.
from bo_tom_tat.bo_tom_tat_cau_chuyen import tao_tom_tat  # Nạp hàm tạo bản tóm tắt hội thoại; được định nghĩa trong module riêng.
from bo_kien_thuc import (  # Nạp kho tri thức và chính sách sử dụng tri thức trong câu trả lời.
    StandardKnowledgeStore,  # Lớp quản lý kho kiến thức chuẩn.
    MODEL_KNOWLEDGE_POLICY,  # Chính sách xác định cách dùng kiến thức do hệ thống cung cấp.
    build_knowledge_brief,  # Tạo phần tóm lược tri thức để ghép vào ngữ cảnh gửi cho mô hình.
)  # Kết thúc import kho tri thức.
from bo_phan_tich_du_lieu_admin import (  # Nạp các phép phân tích dữ liệu phục vụ trang quản trị/thống kê.
    paired_t_test,  # Kiểm định t-test cho dữ liệu ghép cặp; chi tiết đầu vào/đầu ra nằm trong module.
    pressure_clusters,  # Phân cụm các nhóm áp lực theo thuật toán của module phân tích.
    build_anonymized_csv,  # Tạo dữ liệu CSV đã ẩn danh để phục vụ xuất/xem báo cáo.
)  # Kết thúc import các hàm phân tích admin.
# --- Phát hiện/nối tiếp câu trả lời bị cắt ---
try:  # Ưu tiên dùng module chuyên biệt để phát hiện và nối tiếp câu trả lời bị cắt.
    from bo_hoan_thien_cau_tra_loi import (  # Nạp hai hàm từ module hoàn thiện câu trả lời nếu module tồn tại.
        looks_like_truncated_response,  # Hàm nhận diện dấu hiệu câu trả lời bị cắt.
        complete_truncated_answer,  # Hàm gọi mô hình để viết tiếp phần còn thiếu.
    )  # Kết thúc import module hoàn thiện câu trả lời.
except ImportError:  # Nếu module không có thì không làm sập import; chuyển sang bộ tương thích cục bộ.


    _HOAN_THIEN_INCOMPLETE_ENDINGS = (  # Danh sách từ/cụm từ mà nếu nằm cuối câu trả lời có thể là dấu hiệu nội dung bị ngắt giữa chừng.
        "và", "hoặc", "nhưng", "vì", "nên", "để", "khi", "nếu", "rằng",  # Các liên từ/giới từ thường không tạo thành điểm kết thúc câu hoàn chỉnh.
        "là", "của", "với", "trong", "theo", "đồng thời", "bởi vì", "sau đó",  # Bổ sung các cụm thường gặp ở cuối câu chưa hoàn chỉnh.
    )  # Kết thúc danh sách dấu hiệu câu trả lời chưa trọn vẹn.

    def looks_like_truncated_response(text: str, mode: str = "conversation", finish_reason: str | None = None) -> bool:  # Detector dự phòng: kiểm tra một số dấu hiệu văn bản thường thấy khi câu trả lời bị cắt.
        value = re.sub(r"\s+", " ", str(text or "")).strip()  # Chuẩn hóa khoảng trắng trước khi kiểm tra để so khớp ổn định hơn.
        if str(finish_reason or "").lower() == "length":  # Nếu nhà cung cấp báo kết thúc do chạm giới hạn độ dài, coi là bị cắt.
            return True  # Trả True để báo nội dung có khả năng bị cắt.
        if len(value) < 45:  # Văn bản quá ngắn thì không đủ cơ sở để áp dụng các phép nhận diện tiếp theo.
            return False  # Trả False vì không phát hiện dấu hiệu cắt theo điều kiện độ dài này.
        if value.endswith(("...", "…")):  # Kiểm tra câu trả lời có kết thúc bằng dấu ba chấm hay không.
            return True  # Dấu ba chấm cuối nội dung được xem là dấu hiệu có thể chưa viết xong.
        if value.count("```") % 2 == 1 or value.count("(") > value.count(")"):  # Kiểm tra số dấu mở/đóng của code fence và ngoặc tròn có cân bằng không.
            return True  # Nếu code fence/ngoặc tròn chưa đóng, trả True.
        if value.count("[") > value.count("]") or value.count("{") > value.count("}"):  # Kiểm tra ngoặc vuông và ngoặc nhọn có bị thiếu dấu đóng không.
            return True  # Nếu ngoặc chưa cân bằng, xem như phần trả lời có thể bị ngắt.
        tail = value.lower().rstrip(" .,;:!?-–—")  # Lấy phần đuôi, chuyển chữ thường và bỏ dấu câu cuối để so sánh với danh sách từ dang dở.
        if any(tail == item or tail.endswith(" " + item) for item in _HOAN_THIEN_INCOMPLETE_ENDINGS):  # Nếu đuôi câu trùng hoặc kết thúc bằng một từ/cụm từ trong danh sách, xem là chưa hoàn chỉnh.
            return True  # Trả True khi phát hiện từ/cụm từ cuối câu là dấu hiệu câu chưa kết thúc.
        if mode == "math" and re.search(r"(?i)\bBước\s*[1-9]", value) and not re.search(r"(?i)\b(?:Kết luận|Đáp số|Đáp án)\b", value):  # Trong chế độ toán, nếu đã có bước giải nhưng chưa có kết luận/đáp số thì có thể đang bị thiếu phần cuối.
            return True  # Báo câu trả lời toán có khả năng chưa hoàn tất.
        return False  # Không có dấu hiệu nào ở trên: kết luận hiện tại là chưa phát hiện bị cắt.

    async def complete_truncated_answer(*, question: str, answer: str, mode: str, call_llm, evidence_text: str = "", max_retries: int = 2, finish_reason: str | None = None) -> str:  # Hàm bất đồng bộ gọi AI để nối tiếp câu trả lời bị cắt, không tạo lại từ đầu.

        current = str(answer or "").strip()  # Lưu câu trả lời hiện có sau khi bỏ khoảng trắng hai đầu.
        if not current or max_retries <= 0 or not looks_like_truncated_response(current, mode, finish_reason=finish_reason):  # Chỉ tiếp tục khi có nội dung, còn lượt thử và detector xác nhận có dấu hiệu bị cắt.
            return current  # Nếu không cần sửa thì trả nguyên câu trả lời hiện tại.
        for _ in range(max(1, min(int(max_retries), 2))):  # Giới hạn số lần gọi bổ sung tối đa là 2, kể cả khi cấu hình truyền vào lớn hơn.
            system_prompt = (  # Bắt đầu tạo system prompt riêng cho tác vụ viết tiếp.
                "Bạn là bộ tiếp nối câu trả lời tiếng Việt. Chỉ viết TIẾP phần đang bị cắt dở; "  # Yêu cầu mô hình chỉ đóng vai trò tiếp nối văn bản tiếng Việt.
                "không lặp lại, không viết lại đoạn đã có, giữ nguyên giọng và hoàn tất ý."  # Cấm lặp lại/viết lại nội dung cũ; giữ giọng và hoàn thành ý đang dở.
            )  # Kết thúc chuỗi system prompt nhiều dòng.
            prompt = f"CÂU HỎI:\n{question}\n\nPHẦN ĐÃ VIẾT:\n{current[-1800:]}\n\nHãy chỉ viết phần tiếp theo."  # Prompt đưa câu hỏi và tối đa 1.800 ký tự cuối của câu trả lời hiện tại để mô hình biết điểm cần nối.
            if evidence_text:  # Chỉ thêm bằng chứng RAG khi caller có cung cấp evidence_text.
                prompt += f"\n\nEVIDENCE:\n{evidence_text[:12000]}"  # Giới hạn phần evidence gắn vào prompt ở 12.000 ký tự.
            try:  # Bắt đầu gọi mô hình; lỗi khi gọi sẽ được xử lý để không làm hỏng phần trả lời đã có.
                candidate = (await call_llm(system_prompt, prompt, 1200 if mode != "math" else 1500)).strip()  # Gọi callback call_llm theo kiểu bất đồng bộ; giới hạn đầu ra 1.200 token, riêng toán là 1.500 token.
            except Exception:  # Bắt mọi lỗi phát sinh trong lần gọi bổ sung.
                break  # Dừng retry; giữ nguyên phần trả lời đang có thay vì làm hỏng toàn bộ lượt chat.
            if not candidate:  # Kiểm tra mô hình có trả phần nối tiếp rỗng hay không.
                break  # Không có phần nối tiếp thì dừng vòng lặp.
            current = current.rstrip() + ("" if candidate[:1] in ".,;:!?)]}" else " ") + candidate  # Ghép phần mới vào phần cũ; tránh thêm dấu cách thừa trước dấu câu đóng đầu tiên.
            if not looks_like_truncated_response(current, mode):  # Kiểm tra lại toàn bộ nội dung sau khi ghép đã hết dấu hiệu bị cắt chưa.
                break  # Nếu câu trả lời đã có vẻ hoàn chỉnh thì dừng, không gọi thêm AI.
        return current  # Trả về nội dung cũ đã được nối thêm (nếu lần gọi bổ sung thành công).

# --------------------------------------------------------------------------
# STORYTELLING MODE — tách riêng file (không đụng RAG/Safety/Memory/Persona/
# Model Routing/API contract). Chỉ dùng để: (1) phát hiện ý định kể chuyện,
# (2) sinh thêm hướng dẫn kể chuyện chèn vào system_prompt sẵn có, và
# (3) hậu kiểm nhẹ trên text đã sinh ra. Xem che_do_ke_chuyen.py.
# --------------------------------------------------------------------------
# ===================== 4. TÍNH NĂNG BỔ TRỢ AI =====================
from che_do_ke_chuyen import (  # Nạp công cụ nhận diện ý định kể chuyện, tạo hướng dẫn và hậu kiểm cách kể.
    detect_storytelling_intent,  # Phát hiện người dùng có đang muốn AI kể chuyện hay không.
    build_storytelling_guidance,  # Tạo hướng dẫn phong cách/diễn tiến dành riêng cho chế độ kể chuyện.
    hau_kiem_ke_chuyen,  # Hậu kiểm câu chuyện được sinh ra.
    tao_ke_hoach_giong_doc,  # Tạo kế hoạch giọng đọc hoặc nhịp đọc cho nội dung kể chuyện.
    nhan_dien_van_ban_ke_chuyen,  # Nhận diện văn bản đầu ra có mang dạng nội dung kể chuyện.
    is_near_duplicate_of_last_reply,  # Kiểm tra phản hồi mới có quá giống phản hồi trước đó hay không.
)  # Kết thúc import các tiện ích kể chuyện.

# --------------------------------------------------------------------------
# ĐÊM 2 — Self-RAG & Adaptive Response (LangGraph Agentic Workflow).
# tac_nhan_tu_suy_luan.py KHÔNG import main.py (dùng dependency injection qua
# RagAgentDeps) nên import này an toàn tuyệt đối, không có circular import.
# --------------------------------------------------------------------------
# Self-RAG cho phép tác nhân quyết định cách truy xuất tri thức; chi tiết thuật toán nằm trong rag_agent.py.
from rag_agent import RagAgentDeps, build_rag_graph, run_self_rag_agent  # Nạp tác nhân Self-RAG: cấu trúc phụ thuộc, dựng đồ thị xử lý và chạy agent.
try:  # Thử nạp chế độ phản hồi dỗ dành; đây là tính năng phụ nên có nhánh dự phòng.
    from che_do_do_danh import hau_kiem_do_danh, phat_hien_nhu_cau_do_danh  # Nạp hàm phát hiện nhu cầu được dỗ dành và hàm hậu kiểm phản hồi theo chế độ đó.
except Exception:  # Nếu module thiếu hoặc lỗi import, dùng hàm dự phòng để server vẫn có thể khởi động.
    def hau_kiem_do_danh(text, *_a, **_k):  # Định nghĩa hàm dự phòng với tham số linh hoạt để tương thích nơi gọi.
        return text  # Bản dự phòng không thay đổi văn bản, chỉ trả lại đúng nội dung đầu vào.
    def phat_hien_nhu_cau_do_danh(*_a, **_k):  # Định nghĩa bộ phát hiện dự phòng; bản này không bật chế độ dỗ dành.
        return {"can_do": False}  # Trả cấu trúc mặc định cho biết không cần chạy chế độ dỗ dành.
# ===================== 5. KẾT NỐI CÁC HỆ THỐNG ỨNG DỤNG =====================
# Nhóm import này nối xác thực, lưu trữ, phiên trực tiếp, quan hệ, bảo mật và lịch sử.
import cloud_sync  # Nạp cầu nối đồng bộ dữ liệu với dịch vụ lưu trữ đám mây; chi tiết retry/mã hóa nằm trong module này.
from he_thong_tri_thuc_dong import HeThongTriThucDong  # Nạp hệ thống tri thức động để cung cấp/cập nhật tri thức cho ứng dụng.
from vung_cho_duyet_hoc_tap import VungChoDuyetHocTap  # Nạp vùng chờ duyệt nội dung học tập; quy tắc duyệt nằm trong module riêng.
from auth_core import (AUTH_FILE, REVOKED_TOKENS_FILE, _AUTH_LOCK, _read_auth, _write_auth, _load_revoked_tokens_from_disk, _normalize_username, _hash_password, _verify_password, _account_memory_id, _auth_status, _safe_account_view, _create_account_locked, _authenticate_token, _require_account, _is_admin_account, _issue_auth_token, _decode_auth_token, _revoke_token_jti, AUTH_SECRET, AUTH_TOKEN_TTL_SECONDS, ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_KEY)  # Nạp lõi xác thực: kho tài khoản, mật khẩu băm, token, kiểm tra quyền và thông tin admin.
from auth_routes import router as auth_router  # Nạp router chứa các endpoint đăng ký/đăng nhập/xác thực (chi tiết nằm trong auth_routes.py).
from he_thong_ket_ban_hom_thu import router as social_router, get_shared_context_for_ai  # Nạp router kết bạn/hòm thư và hàm lấy ngữ cảnh chia sẻ được phép đưa vào AI.
from xu_ly_phien_truc_tiep import create_live_router, live_context_text  # Nạp hàm tạo router phiên trực tiếp và hàm chuyển ngữ cảnh phiên thành văn bản.
from gemini_service import GEMINI_SERVICE, GEMINI_FLASH_MODEL, GEMINI_LIVE_MODEL, create_gemini_live_router  # Nạp dịch vụ Gemini cùng tên model Flash/Live và router cho tính năng Live.
from phan_tich_quan_he import (  # Nạp cấu trúc dữ liệu và bộ xử lý phân tích quan hệ.
    CauHinhPhanTichQuanHe,  # Kiểu cấu hình cho tác vụ phân tích quan hệ.
    YeuCauPhanTichQuanHe,  # Kiểu dữ liệu yêu cầu phân tích quan hệ.
    KetQuaPhanTichQuanHe,  # Kiểu dữ liệu kết quả phân tích quan hệ.
    YeuCauTapDuot,  # Kiểu dữ liệu yêu cầu cho tác vụ tập dượt.
    KetQuaTapDuot,  # Kiểu dữ liệu kết quả tác vụ tập dượt.
    BoPhanPhanTichQuanHe,  # Bộ phận thực hiện phân tích quan hệ.
)  # Kết thúc import bộ phân tích quan hệ.
from cong_bao_mat import (  # Nạp lớp bảo mật cho request, router bảo mật và kiểm tra trạng thái/dữ liệu ảnh.
    middleware_bao_mat,  # Middleware kiểm tra/bảo vệ request trước khi xử lý endpoint.
    router_bao_mat,  # Router chứa các endpoint bảo mật tương ứng.
    kiem_tra_du_lieu_anh_ma_hoa,  # Hàm kiểm tra dữ liệu ảnh đã mã hóa trước khi xử lý.
    bao_mat_trang_thai,  # Hàm trả thông tin trạng thái của lớp bảo mật.
)  # Kết thúc import các thành phần bảo mật.
from conversation_history import CONVERSATION_HISTORY  # Lấy kho lịch sử hội thoại dùng chung từ module conversation_history.
from mach_hoi_thoai import (  # Nạp bộ máy quản lý mạch hội thoại và ngữ cảnh giữa các lượt chat.
    CONTEXT_ENGINE_VERSION,  # Phiên bản của bộ máy ngữ cảnh, có thể dùng để theo dõi thay đổi logic.
    extract_user_facts,  # Trích xuất thông tin/sự kiện người dùng từ nội dung hội thoại theo quy tắc module.
    INTENT_CONTINUE,  # Hằng nhận diện ý định tiếp tục chủ đề đang nói.
    INTENT_CORRECTION,  # Hằng nhận diện ý định sửa/đính chính yêu cầu trước đó.
    INTENT_REDO,  # Hằng nhận diện ý định làm lại câu trả lời.
    analyze_turn,  # Phân tích lượt chat hiện tại để nhận diện mạch/ý định.
    build_conversation_context,  # Tạo ngữ cảnh hội thoại kết hợp các thông tin phù hợp.
    build_history_messages,  # Chuyển lịch sử thành danh sách message theo định dạng gửi cho mô hình.
    compose_context_block,  # Ghép các phần ngữ cảnh thành một khối văn bản.
    render_history_text,  # Hiển thị/chuyển lịch sử hội thoại thành văn bản.
    tier_recent,  # Phân tầng các lượt gần đây để quyết định mức độ giữ lại chi tiết.
    DEFAULT_VERBATIM_TURNS,  # Số lượt gần đây mặc định được giữ nguyên văn.
    PLAIN_TEXT_CHAT,  # Cờ/chế độ xử lý hội thoại văn bản thuần.
    da_noi_gan_day,  # Kiểm tra một nội dung/chủ đề đã được nhắc gần đây hay chưa.
)  # Kết thúc import bộ máy mạch hội thoại.
from chuan_hoa_ky_hieu import BoLocStream, lam_sach_van_ban_chat  # Nạp bộ lọc stream và hàm làm sạch ký hiệu/văn bản chat.
_LEGACY_CONVERSATION_HISTORY = CONVERSATION_HISTORY  # Giữ tham chiếu tương thích tới kho lịch sử cũ để phần code khác không bị gãy tên biến.

# --------------------------------------------------------------------------
# LOGGING — in rõ mã lỗi ra terminal thay vì "nuốt" exception im lặng.
# LOG_LEVEL có thể chỉnh qua .env (DEBUG khi cần soi kỹ luồng RAG/Groq).
# --------------------------------------------------------------------------
# ===================== 6. LOG VÀ THEO DÕI LỖI =====================
logging.basicConfig(  # Thiết lập cấu hình logging chung cho ứng dụng.
    level=os.getenv("LOG_LEVEL", "INFO").upper(),  # Đọc LOG_LEVEL từ .env; nếu không đặt thì dùng INFO, sau đó chuyển thành chữ hoa.
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",  # Định dạng log gồm thời điểm, cấp độ, tên logger và thông điệp.
    stream=sys.stdout,  # Gửi log ra stdout để nền tảng triển khai có thể thu thập log.
)  # Kết thúc cấu hình logging.
logger = logging.getLogger("gia_han.main")  # Tạo logger có tên riêng cho module main để lọc log dễ hơn.

# Web Admin: bắt log lỗi (đã che thông tin nhạy cảm) để tab Error Monitoring đọc. Gắn sớm để bắt cả lỗi lúc khởi động.
from cloudflare_admin_pool import install_error_capture, create_cloudflare_admin_router, CF_ADMIN_POOL, ADMIN_AI_SWITCH  # Nạp bộ bắt lỗi và router/quản lý AI của trang quản trị Cloudflare.
install_error_capture()  # Cài bộ thu thập lỗi ngay khi khởi động để bắt cả lỗi xảy ra trong giai đoạn nạp ứng dụng.


# --------------------------------------------------------------------------
# SUPABASE PERSISTENCE BRIDGE — cloud_sync.py đã tự có retry (3 lần, backoff)
# + mã hoá (ma_hoa_du_lieu.py) ngay bên trong push_json/pull_json, nên ở đây
# CHỈ cần 1 hàm chẩn đoán mỏng gọi thẳng vào cloud_sync, KHÔNG được tự viết
# lại/ghi đè cloud_sync.push_json|pull_json ở main.py nữa — làm vậy sẽ vô
# tình bỏ qua lớp mã hoá và có nguy cơ làm sập luồng đăng nhập/đăng ký nếu
# lỡ tay cho raise exception (đây chính là lỗi từng gặp trước đó).
# --------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# MAIN PART LOADER
# Các phần bên dưới được thực thi trong cùng namespace với main.py để bảo toàn
# các global dùng chung (app, logger, model clients, locks, caches, persona...).
# Không đổi tên thư mục main_parts hoặc chuyển nó khỏi thư mục chứa main.py.
# ---------------------------------------------------------------------------
# ===================== 7. NẠP CÁC PHẦN CỦA ỨNG DỤNG =====================
# Đây là đoạn quan trọng nhất của main.py: đọc file main_parts và chạy chúng trong namespace chung.
def _load_main_part(_filename: str) -> None:  # Hàm nạp file con trong main_parts vào namespace của main.py.
    _parts_root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "main_parts")  # Tìm thư mục main_parts nằm cạnh file main.py, không phụ thuộc thư mục lệnh đang chạy.
    _part_path = os.path.join(_parts_root, _filename)  # Ghép thư mục gốc với tên file cần nạp để có đường dẫn đầy đủ.
    try:  # Thử mở file; nếu không đọc được thì xử lý ở except.
        with open(_part_path, "r", encoding="utf-8") as _part_file:  # Mở file mã nguồn ở chế độ đọc, dùng UTF-8 để không lỗi tiếng Việt.
            _part_source = _part_file.read()  # Đọc toàn bộ mã nguồn file con thành chuỗi.
    except OSError as _exc:  # Bắt lỗi hệ thống file như thiếu file hoặc không đủ quyền đọc.
        raise RuntimeError(f"Không thể nạp module phần main: {_part_path}") from _exc  # Đổi lỗi thành RuntimeError có kèm đường dẫn file để chỉ rõ phần nào không nạp được.

    _part_code = compile("from __future__ import annotations\n" + _part_source, _part_path, "exec")  # Biên dịch chuỗi nguồn thành code object; thêm future annotations để giữ cách xử lý type hint giống main.py.
    exec(_part_code, globals(), globals())  # Thực thi file con trong globals của main.py: biến/hàm/app tạo ra sẽ nằm chung namespace với file chính.

_load_main_part("01_storage_and_config.py")  # Nạp phần 1: cấu hình, lưu trữ và thiết lập biến/mô hình/bộ nhớ; phần sau phụ thuộc vào các biến này.

_load_main_part("02_ai_runtime_and_rag.py")  # Nạp phần 2: runtime AI, truy xuất tri thức/RAG và khởi tạo ứng dụng FastAPI (app).

from ha_idempotency import install_idempotency  # Nạp middleware chống xử lý lặp khi client gửi lại cùng request sau timeout/retry.
install_idempotency(app)  # Gắn middleware idempotency vào app; theo chú thích module, nó bảo vệ POST /api/chat khỏi tạo phản hồi trùng.
from goi_cuoc_pro import cai_dat_goi_pro  # Nạp bộ cài hệ thống gói Free/Pro (quota chat, đơn ZaloPay, duyệt đơn Admin) từ module riêng goi_cuoc_pro.py.
cai_dat_goi_pro(app, (_authenticate_token, _require_account))  # Gắn 4 endpoint gói cước + middleware 402 vào app TRƯỚC khi nạp các main_parts (route chắn đường) và TRƯỚC khối CORS (để 402 vẫn có header CORS).

_load_main_part("03_persona_and_prompt.py")  # Nạp phần 3: persona, quy tắc xưng hô và các hàm tạo prompt.

_load_main_part("04_answer_generation.py")  # Nạp phần 4: các pipeline tạo câu trả lời dạng chữ và xử lý ảnh.

_load_main_part("05_voice_models_and_dass_core.py")  # Nạp phần 5: tiện ích giọng nói, model request và logic lõi DASS-21.

_load_main_part("06_admin_and_rag_routes.py")  # Nạp phần 6: Self-RAG, các route quản trị và quản lý tài khoản.

_load_main_part("07_conversation_and_garden.py")  # Nạp phần 7: lịch sử hội thoại, trạng thái garden và các API ngữ cảnh dùng chung.

_load_main_part("08_chat_vision_and_voice_routes.py")  # Nạp phần 8: endpoint chat, stream, vision, nhận dạng giọng nói (STT) và chuyển văn bản thành giọng nói (TTS).

_load_main_part("09_dass_learning_and_web_routes.py")  # Nạp phần 9: endpoint DASS, trang panic, API học tập và các route web còn lại.

# ===================== 6B. MESSENGER (NHẮN TIN 1-1, NHÓM, ẢNH, GỌI) =====================
from messenger_routes import register_messenger  # Nạp hàm gắn 2 route /api/messenger/* (cấp token Supabase ngắn hạn + tạo cuộc trò chuyện) từ file riêng.
from he_thong_ket_ban_hom_thu import _rows as _sb_rows, _q as _sb_q, _is_blocked as _sb_is_blocked  # Dùng lại hàm gọi Supabase, mã hóa query và kiểm tra chặn của hệ thống bạn bè để không viết lại logic.


def _messenger_get_friends(username: str) -> list[str]:  # Trả về danh sách username bạn bè đang hoạt động của một người, dùng để Messenger chỉ cho nhắn/mời người đã là bạn.
    me = _normalize_username(username)  # Chuẩn hóa username giống cách bảng friendships lưu.
    rows = _sb_rows("GET", "friendships", f"?select=user_a,user_b&status=eq.active&or=(user_a.eq.{_sb_q(me)},user_b.eq.{_sb_q(me)})")  # Lấy các quan hệ bạn bè status=active có mình ở vế a hoặc b.
    friends = []  # Danh sách kết quả.
    for row in rows:  # Duyệt từng quan hệ.
        friend = row["user_b"] if row["user_a"] == me else row["user_a"]  # Người còn lại trong cặp chính là bạn.
        if not _sb_is_blocked(me, friend):  # Bỏ qua người đang chặn nhau, giống endpoint /api/social/friends.
            friends.append(friend)  # Giữ người hợp lệ.
    return friends  # Trả danh sách bạn bè.


register_messenger(app, _require_account, _messenger_get_friends)  # Gắn route Messenger vào app; _require_account trả (username, account) đúng như messenger_routes.py cần.


# ===================== 7A. PHÒNG HỌC CÙNG HÂN (STUDY SESSIONS) =====================
class _StudyCompleteRequest(BaseModel):
    duration_minutes: int = Field(..., ge=1, le=600)


def _study_check_is_pro(username: str, account: dict[str, Any]) -> bool:
    """Lấy trạng thái gói Pro từ get_user_subscription trong goi_cuoc_pro."""
    try:
        from goi_cuoc_pro import get_user_subscription
    except Exception:
        return False

    try:
        sub = get_user_subscription(username)
    except TypeError:
        sub = get_user_subscription(account)
    except Exception as exc:
        logger.warning("[STUDY] Không thể kiểm tra get_user_subscription cho %s: %s", username, exc)
        return False

    if isinstance(sub, bool):
        return sub
    if isinstance(sub, dict):
        if "is_pro" in sub:
            return bool(sub.get("is_pro"))
        plan = str(sub.get("plan") or sub.get("tier") or "").strip().lower()
        return plan == "pro"
    return bool(getattr(sub, "is_pro", False))


def _study_insert_supabase_session(user_id: str, duration_minutes: int, water_earned: int) -> None:
    """Ghi 1 dòng mới vào bảng study_sessions trên Supabase qua REST API."""
    supabase_url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    supabase_key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_KEY")
        or os.getenv("SUPABASE_ANON_KEY")
        or ""
    ).strip()
    if not supabase_url or not supabase_key:
        raise HTTPException(status_code=500, detail="Thiếu cấu hình SUPABASE_URL hoặc khóa Supabase trên server.")

    endpoint = f"{supabase_url}/rest/v1/study_sessions"
    payload = json.dumps(
        {
            "user_id": user_id,
            "duration_minutes": int(duration_minutes),
            "water_earned": int(water_earned),
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={
            "apikey": supabase_key,
            "Authorization": f"Bearer {supabase_key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            resp.read()
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="ignore")
        logger.error("[STUDY] Lỗi ghi study_sessions lên Supabase (%s): %s", exc.code, err_body)
        raise HTTPException(status_code=502, detail="Không thể lưu phiên học lên Supabase.") from exc
    except Exception as exc:
        logger.error("[STUDY] Lỗi kết nối Supabase khi lưu study_sessions: %s", exc)
        raise HTTPException(status_code=502, detail="Lỗi kết nối Supabase khi lưu phiên học.") from exc


def _study_add_garden_water(username: str, water_earned: int) -> None:
    """Cộng water_earned vào dữ liệu Vườn 2D hiện có (local + Supabase qua _write_garden_state)."""
    if not username or water_earned <= 0:
        return
    user_key = _account_memory_id(username)
    try:
        with _GARDEN_STATE_LOCK:
            state = _load_garden_state(user_key, refresh_cloud=True)
            if not isinstance(state, dict):
                state = {}
            updated_field = False
            for field in ("water", "waterDrops", "water_drops", "nuoc"):
                if field in state and isinstance(state[field], (int, float)):
                    state[field] = int(state[field]) + int(water_earned)
                    updated_field = True
                    break
            if not updated_field:
                state["water"] = int(state.get("water") or 0) + int(water_earned)
            state["_revision"] = int(state.get("_revision", 0) or 0) + 1
            state["updatedAt"] = max(int(state.get("updatedAt", 0) or 0), int(time.time() * 1000))
            _write_garden_state(user_key, state)
    except Exception as exc:
        logger.warning("[STUDY] Không thể cộng nước Vườn 2D cho %s: %s", username, exc)


@app.get("/api/study/config")
async def api_study_config(http_request: Request):
    username, account = _require_account(http_request, consume_question=False)
    acc = account if isinstance(account, dict) else {}
    is_pro = _study_check_is_pro(username, acc)
    user_name = str(
        acc.get("display_name")
        or acc.get("full_name")
        or acc.get("name")
        or username
        or "Bạn"
    ).strip()
    return {
        "supabase_url": os.getenv("SUPABASE_URL"),
        "supabase_anon_key": os.getenv("SUPABASE_ANON_KEY"),
        "is_pro": is_pro,
        "user_name": user_name,
    }


@app.post("/api/study/complete")
async def api_study_complete(body: _StudyCompleteRequest, http_request: Request):
    username, account = _require_account(http_request, consume_question=False)
    acc = account if isinstance(account, dict) else {}
    is_pro = _study_check_is_pro(username, acc)
    water_earned = 2 if is_pro else 1
    user_id = str(
        acc.get("id")
        or acc.get("user_id")
        or username
        or ""
    ).strip()
    if not user_id:
        raise HTTPException(status_code=400, detail="Không xác định được user_id của tài khoản.")

    await asyncio.to_thread(
        _study_insert_supabase_session,
        user_id,
        body.duration_minutes,
        water_earned,
    )
    await asyncio.to_thread(_study_add_garden_water, username, water_earned)

    return {
        "ok": True,
        "water_earned": water_earned,
        "message": "Giỏi quá! Bạn vừa hoàn thành phiên học và nhận thêm nước tưới vườn rồi nè.",
    }

# ===================== 7A-2. SKIN NHÂN VẬT (BẢNG user_skins TRÊN SUPABASE) =====================
# Bảng user_skins: mỗi user 1 dòng. Cột: user_id (text, khóa chính), active_slot (int), skins_json (jsonb), updated_at.
# skins_json là mảng, vị trí trong mảng = slot; mỗi phần tử: {"name", "image_data", "is_circle", "aura"} (ô trống = null).
_SKIN_MAX_IMAGE_CHARS = 45000  # Giới hạn độ dài chuỗi image_data (~30KB) để bảo vệ database.
_SKIN_MAX_BATCH_IDS = 50  # Mỗi request batch chỉ được hỏi tối đa 50 user.
_SKIN_MAX_SLOTS_PRO = 3  # Tài khoản Pro có 3 ô skin.
_SKIN_MAX_SLOTS_FREE = 1  # Tài khoản thường chỉ có 1 ô skin.
_SKIN_CLOUD_NAME = (os.getenv("CLOUDINARY_CLOUD_NAME") or "hvmv3qte").strip()  # Tên cloud Cloudinary của dự án.
_SKIN_URL_PREFIX = f"https://res.cloudinary.com/{_SKIN_CLOUD_NAME}/image/upload/"  # Chỉ nhận link ảnh nằm đúng kho Cloudinary của mình.
_SKIN_PUBLIC_ID_RE = re.compile(r"^[A-Za-z0-9_\-./]{1,200}$")  # public_id chỉ gồm chữ, số, _ - . /
_SKIN_SAVE_LOCK = threading.Lock()  # Khóa để đọc-sửa-ghi một dòng skin không bị hai request ghi đè lẫn nhau.
_SKIN_PRO_MESSAGE = "Tính năng Pro 10k: nâng cấp gói Pro để dùng nhiều ô skin và hiệu ứng hào quang."


class _SkinSaveRequest(BaseModel):
    slot: int = Field(..., ge=0, le=_SKIN_MAX_SLOTS_PRO - 1)
    name: str = Field("", max_length=60)
    image_data: str = ""  # Ảnh base64 cũ (chỉ còn để tương thích bản web cũ)
    skin_url: str = Field("", max_length=500)  # Link ảnh Cloudinary (secure_url)
    skin_public_id: str = Field("", max_length=200)  # public_id của ảnh trên Cloudinary
    is_circle: bool = False
    aura: Literal["none", "gold", "neon", "sakura"] = "none"


class _SkinBatchRequest(BaseModel):
    user_ids: list[str] = Field(default_factory=list)


def _skin_supabase_call(method: str, path: str, body: Any = None, prefer: str | None = None) -> Any:
    """Gọi Supabase REST API (bảng user_skins) và trả về dữ liệu JSON (hoặc None nếu không có nội dung)."""
    supabase_url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    supabase_key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_KEY")
        or os.getenv("SUPABASE_ANON_KEY")
        or ""
    ).strip()
    if not supabase_url or not supabase_key:
        raise HTTPException(status_code=500, detail="Thiếu cấu hình SUPABASE_URL hoặc khóa Supabase trên server.")

    headers = {
        "apikey": supabase_key,
        "Authorization": f"Bearer {supabase_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(f"{supabase_url}/rest/v1/{path}", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = resp.read().decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="ignore")
        logger.error("[SKIN] Lỗi Supabase user_skins (%s): %s", exc.code, err_body)
        raise HTTPException(status_code=502, detail="Không thể truy cập dữ liệu skin trên Supabase.") from exc
    except Exception as exc:
        logger.error("[SKIN] Lỗi kết nối Supabase user_skins: %s", exc)
        raise HTTPException(status_code=502, detail="Lỗi kết nối Supabase khi xử lý skin.") from exc
    if not raw.strip():
        return None
    try:
        return json.loads(raw)
    except Exception:
        return None


def _skin_user_id(username: str, acc: dict[str, Any]) -> str:
    """Lấy user_id theo đúng cách API học tập đang dùng (id -> user_id -> username)."""
    user_id = str(acc.get("id") or acc.get("user_id") or username or "").strip()
    if not user_id:
        raise HTTPException(status_code=400, detail="Không xác định được user_id của tài khoản.")
    return user_id


def _skin_normalize_list(raw: Any) -> list[dict[str, Any] | None]:
    """Chuẩn hóa cột skins_json thành list; vị trí trong list chính là slot, ô trống là None."""
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except Exception:
            return []
    if not isinstance(raw, list):
        return []
    return [item if isinstance(item, dict) else None for item in raw]


def _skin_public(skin: dict[str, Any], slot: int) -> dict[str, Any]:
    """Chỉ trả về các trường cần thiết của một skin (slot lấy từ vị trí trong mảng)."""
    return {
        "slot": int(slot),
        "name": str(skin.get("name") or ""),
        "image_data": str(skin.get("image_data") or ""),
        "skin_url": skin.get("skin_url") or None,
        "skin_public_id": skin.get("skin_public_id") or None,
        "is_circle": bool(skin.get("is_circle")),
        "aura": str(skin.get("aura") or "none"),
    }


def _skin_active_of(row: dict[str, Any]) -> dict[str, Any] | None:
    """Tìm skin đang active (phần tử ở vị trí active_slot) trong một dòng user_skins."""
    try:
        active_slot = int(row.get("active_slot") or 0)
    except (TypeError, ValueError):
        active_slot = 0
    skins = _skin_normalize_list(row.get("skins_json"))
    if 0 <= active_slot < len(skins) and skins[active_slot] is not None:
        return _skin_public(skins[active_slot], active_slot)
    return None


def _skin_fetch_row(user_id: str) -> dict[str, Any] | None:
    """Đọc dòng user_skins của một user; trả None nếu chưa có."""
    rows = _skin_supabase_call(
        "GET",
        f"user_skins?user_id=eq.{_urlquote(user_id, safe='')}&select=user_id,active_slot,skins_json&limit=1",
    )
    if isinstance(rows, list) and rows and isinstance(rows[0], dict):
        return rows[0]
    return None


def _skin_save_row(user_id: str, slot: int, skin: dict[str, Any]) -> None:
    """Đọc dòng hiện có, đặt skin vào đúng vị trí slot, đặt active_slot = slot rồi upsert lên Supabase."""
    with _SKIN_SAVE_LOCK:
        row = _skin_fetch_row(user_id)
        skins = _skin_normalize_list(row.get("skins_json")) if row else []
        while len(skins) <= slot:
            skins.append(None)  # Ô chưa dùng giữ là null để vị trí trong mảng luôn khớp với slot.
        skins[slot] = skin
        _skin_supabase_call(
            "POST",
            "user_skins?on_conflict=user_id",
            body={
                "user_id": user_id,
                "active_slot": slot,
                "skins_json": skins,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            prefer="resolution=merge-duplicates,return=minimal",
        )


def _skin_batch_fetch(user_ids: list[str]) -> dict[str, dict[str, Any]]:
    """Lấy skin đang active của nhiều user chỉ bằng 1 request Supabase (lọc in.(...))."""
    quoted = ",".join('"' + uid.replace("\\", "\\\\").replace('"', '\\"') + '"' for uid in user_ids)
    rows = _skin_supabase_call(
        "GET",
        f"user_skins?user_id=in.({_urlquote(quoted, safe='')})&select=user_id,active_slot,skins_json",
    )
    result: dict[str, dict[str, Any]] = {}
    if isinstance(rows, list):
        for row in rows:
            if not isinstance(row, dict):
                continue
            active = _skin_active_of(row)
            if active is not None:
                result[str(row.get("user_id"))] = active
    return result


@app.get("/api/skin/me")
async def api_skin_me(http_request: Request):
    username, account = _require_account(http_request, consume_question=False)
    acc = account if isinstance(account, dict) else {}
    is_pro = _study_check_is_pro(username, acc)
    max_slots = _SKIN_MAX_SLOTS_PRO if is_pro else _SKIN_MAX_SLOTS_FREE
    user_id = _skin_user_id(username, acc)

    row = await asyncio.to_thread(_skin_fetch_row, user_id)
    if not row:
        return {"active_slot": 0, "skins": [], "max_slots": max_slots, "is_pro": is_pro}
    try:
        active_slot = int(row.get("active_slot") or 0)
    except (TypeError, ValueError):
        active_slot = 0
    return {
        "active_slot": active_slot,
        "skins": [_skin_public(s, i) for i, s in enumerate(_skin_normalize_list(row.get("skins_json"))) if s is not None],
        "max_slots": max_slots,
        "is_pro": is_pro,
    }


@app.post("/api/skin/save")
async def api_skin_save(body: _SkinSaveRequest, http_request: Request):
    username, account = _require_account(http_request, consume_question=False)
    acc = account if isinstance(account, dict) else {}
    is_pro = _study_check_is_pro(username, acc)

    # Tài khoản thường: chỉ slot 0 và không có hào quang.
    if not is_pro and (body.slot != 0 or body.aura != "none"):
        raise HTTPException(status_code=403, detail=_SKIN_PRO_MESSAGE)

    skin_url = body.skin_url.strip()
    user_id = _skin_user_id(username, acc)
    if skin_url:
        # Luồng mới: chỉ lưu 2 chuỗi chữ (skin_url + skin_public_id), không lưu base64.
        public_id = body.skin_public_id.strip()
        if not skin_url.startswith(_SKIN_URL_PREFIX):
            raise HTTPException(status_code=400, detail="skin_url phải là link ảnh Cloudinary của Hân.")
        if not _SKIN_PUBLIC_ID_RE.match(public_id):
            raise HTTPException(status_code=400, detail="skin_public_id không hợp lệ.")
        skin = {
            "name": body.name.strip(),
            "skin_url": skin_url,
            "skin_public_id": public_id,
            "is_circle": bool(body.is_circle),
            "aura": body.aura,
        }
    else:
        # Luồng cũ (bản web cũ chưa cập nhật): vẫn nhận base64 như trước.
        image_data = body.image_data.strip()
        if not image_data.startswith("data:image/"):
            raise HTTPException(status_code=400, detail="Thiếu skin_url (hoặc image_data dạng data:image/...).")
        if len(image_data) > _SKIN_MAX_IMAGE_CHARS:
            raise HTTPException(status_code=413, detail="Ảnh skin quá lớn (tối đa khoảng 30KB). Hãy thu nhỏ ảnh rồi thử lại.")
        skin = {
            "name": body.name.strip(),
            "image_data": image_data,
            "is_circle": bool(body.is_circle),
            "aura": body.aura,
        }
    await asyncio.to_thread(_skin_save_row, user_id, body.slot, skin)
    return {"ok": True}


@app.post("/api/skin/batch")
async def api_skin_batch(body: _SkinBatchRequest, http_request: Request):
    _require_account(http_request, consume_question=False)  # Chỉ người đã đăng nhập mới được tải skin của người khác.
    if len(body.user_ids) > _SKIN_MAX_BATCH_IDS:
        raise HTTPException(status_code=400, detail=f"Chỉ được hỏi tối đa {_SKIN_MAX_BATCH_IDS} user_id mỗi lần.")

    clean_ids: list[str] = []
    for raw_id in body.user_ids:
        uid = str(raw_id or "").strip()
        if uid and len(uid) <= 128 and uid not in clean_ids:
            clean_ids.append(uid)
    if not clean_ids:
        return {}
    return await asyncio.to_thread(_skin_batch_fetch, clean_ids)


# ===================== 7B. CORS: CHO FRONTEND CLOUDFLARE GỌI API TRÊN RENDER =====================
# Thêm SAU khi nạp xong mọi phần => middleware này được add cuối nên nằm ngoài cùng, bọc cả middleware bảo mật/idempotency.
_CORS_ORIGINS_MAC_DINH = ["https://han-ai-web.hanai-app.workers.dev", "http://localhost:8000", "http://127.0.0.1:8000"]  # Origin frontend Cloudflare Workers cùng hai origin chạy local (dev) luôn được cho phép.
_CORS_ORIGINS_TU_ENV = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]  # Đọc ALLOWED_ORIGINS (tách bằng dấu phẩy), bỏ khoảng trắng, dấu "/" cuối và mục rỗng.
_CORS_ORIGINS = list(dict.fromkeys(_CORS_ORIGINS_MAC_DINH + _CORS_ORIGINS_TU_ENV))  # Gộp hai danh sách và bỏ trùng nhưng vẫn giữ nguyên thứ tự.
app.add_middleware(  # Gắn CORSMiddleware vào app FastAPI (app đã được tạo ở main_parts/02).
    CORSMiddleware,  # Lớp middleware xử lý CORS và preflight (OPTIONS).
    allow_origins=_CORS_ORIGINS,  # Các origin khớp chính xác: Cloudflare Workers của Hân, localhost, 127.0.0.1 và các domain trong ALLOWED_ORIGINS.
    allow_origin_regex=r"https://.*\.(pages|workers)\.dev",  # Cho mọi domain Cloudflare Pages/Workers dạng [https://xxx.pages.dev](https://xxx.pages.dev) hoặc xxx.workers.dev.
    allow_credentials=True,  # Cho phép gửi cookie/Authorization kèm request cross-origin.
    allow_methods=["*"],  # Cho phép mọi phương thức HTTP (GET, POST, PUT, DELETE, OPTIONS...).
    allow_headers=["*"],  # Cho phép mọi header request (Content-Type, Authorization, ...).
)  # Kết thúc cấu hình CORSMiddleware.



# ===================== 8. ĐIỂM KHỞI ĐỘNG SERVER =====================
if __name__ == "__main__":  # Chỉ chạy khối khởi động server khi file được chạy trực tiếp; import main từ nơi khác sẽ không tự bật server.
    import uvicorn  # Nạp Uvicorn, máy chủ ASGI dùng để phục vụ ứng dụng FastAPI.








    host = os.getenv("HOST", "0.0.0.0")  # Đọc địa chỉ bind từ HOST; mặc định 0.0.0.0 để server lắng nghe trên mọi giao diện mạng của máy.
    port = int(os.getenv("PORT", "3000"))  # Đọc cổng từ PORT; mặc định 3000 để khớp cấu hình frontend local đã nêu trong chú thích gốc.
    logger.info("Khởi động Trương Gia Hân backend tại http://%s:%d", host, port)  # Ghi lại địa chỉ/cổng đang khởi động để dễ kiểm tra trong log.
    uvicorn.run(app, host=host, port=port)  # Khởi chạy server Uvicorn và phục vụ đối tượng FastAPI app.
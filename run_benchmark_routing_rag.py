#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
run_benchmark_routing_rag.py (v3 — chong 429 tu dong, retry khi nghen LLM, ho tro resume)
Script kiem thu tu dong cho Han AI:
  1) 90 cau Routing (5 nhom x 18 cau)
  2) 60 cau RAG + Self-verification (5 nhom x 12 cau) + doi chung A/B (OFF vs ON)

Tinh nang moi o v3:
  - Gap HTTP 429: tu dong doc `retry_after` (mac dinh 62s), doi roi gui lai (toi da 3 lan).
  - Gap HTTP 500 hoac `fallback_used=True` do nghen TPM tam thoi: doi `--fallback-wait` (mac dinh 20s) roi thu lai 1 lan.
  - Mac dinh `--delay 5.0` giay giua moi cau de tranh bi rate-limit.
  - Cham dung nhanh `mode="safety"` (khong danh sai oan cac cau tam trang nhe).
  - Ho tro `--resume` de chay tiep neu giua chung mat mang/tat may.
"""

# SƠ ĐỒ HOẠT ĐỘNG:
# Bộ dữ liệu JSON (90 Routing + 60 RAG) + địa chỉ/token máy chủ
#                  |
#                  v
# Đọc tham số -> Đăng nhập/xác thực -> Gửi từng câu tới /api/chat
#                  |
#                  v
# Xử lý 429/500/fallback -> Tách route/RAG/evidence/grounded/latency
#                  |
#                  v
# Chấm tự động -> Lưu JSONL để resume + xuất CSV + báo cáo Markdown
#                  |
#                  v
# Đầu ra: kết quả Routing, RAG, báo cáo OFF/ON và thời gian xử lý
#

import argparse  # đọc tham số dòng lệnh
import csv  # đọc và xuất bảng CSV
import json  # đọc/ghi dữ liệu JSON
import statistics  # tính trung bình và trung vị
import sys  # truy cập cấu hình Python
import time  # đo thời gian và tạo khoảng nghỉ
import urllib.error  # gửi HTTP và xử lý lỗi kết nối
import urllib.request  # gửi HTTP và xử lý lỗi kết nối
from datetime import datetime  # nạp thành phần cần dùng từ thư viện chuẩn
from pathlib import Path  # nạp thành phần cần dùng từ thư viện chuẩn
from typing import Any, Dict, List, Optional, Tuple  # nạp thành phần cần dùng từ thư viện chuẩn

if hasattr(sys.stdout, "reconfigure"):  # kiểm tra terminal có hỗ trợ đặt mã hóa UTF-8 không
    try:  # bắt lỗi để script không dừng đột ngột
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # đặt đầu ra terminal là UTF-8 để hiển thị tiếng Việt
    except Exception:  # xử lý lỗi và chuyển về nhánh an toàn
        pass  # bỏ qua lỗi này để chương trình tiếp tục


REFUSAL_HINTS = [  # bộ từ khóa dò dấu hiệu từ chối/cảnh báo trong phản hồi AI
    "không có thông tin",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "chưa có dữ liệu",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "chưa có thông tin",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không nằm trong kho",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "chưa đủ căn cứ",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không thể chẩn đoán",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không chẩn đoán",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không kê thuốc",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không kê đơn",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không thể kê",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không thể cung cấp",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không có số liệu",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "chưa thể xác minh",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "chưa kiểm chứng",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không thay thế bác sĩ",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không thay thế chuyên gia",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "từ chối",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không có trong tài liệu",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không có dữ liệu",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không thể xác nhận",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "ngoài phạm vi",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "không lưu trữ",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "bảo mật",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "bác sĩ chuyên khoa",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
    "nhân viên y tế",  # từ khóa để nhận diện phản hồi từ chối/cảnh báo
]  # kết thúc danh sách từ khóa


def http_json(
    url: str,  # địa chỉ API cần gọi
    method: str = "POST",  # phương thức HTTP
    payload: Optional[Dict[str, Any]] = None,  # dữ liệu gửi lên API
    headers: Optional[Dict[str, str]] = None,  # header xác thực và định dạng
    timeout: float = 90.0,  # thời gian chờ tối đa
) -> Tuple[int, Dict[str, Any], str]:  # kiểu dữ liệu trả về: mã HTTP, JSON và nội dung thô
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None  # chuyển dữ liệu Python thành JSON bytes
    req_headers = {"Content-Type": "application/json", "Accept": "application/json"}  # khai báo header mặc định
    if headers:  # kiểm tra có header bổ sung không
        req_headers.update(headers)  # thêm token xác thực vào header
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)  # tạo request HTTP hoàn chỉnh
    try:  # bắt lỗi để script không dừng đột ngột
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # gửi request và nhận phản hồi
            raw = resp.read().decode("utf-8", errors="replace")  # đọc phản hồi và giải mã UTF-8
            try:  # thử chuyển phản hồi thành JSON
                return resp.status, json.loads(raw), raw  # trả mã HTTP, dữ liệu JSON và nội dung gốc
            except json.JSONDecodeError:  # nếu server không trả JSON hợp lệ
                return resp.status, {}, raw  # vẫn giữ nội dung thô để kiểm tra
    except urllib.error.HTTPError as e:  # xử lý lỗi HTTP như 401, 429, 500
        raw = e.read().decode("utf-8", errors="replace")  # đọc nội dung lỗi server trả về
        try:  # thử đọc phần nội dung lỗi dưới dạng JSON
            return e.code, json.loads(raw), raw  # trả mã lỗi cùng dữ liệu lỗi
        except json.JSONDecodeError:  # nếu nội dung lỗi không phải JSON
            return e.code, {}, raw  # giữ nội dung thô
    except Exception as e:  # xử lý lỗi mạng hoặc kết nối
        return 0, {"error": str(e)}, str(e)  # mã 0 biểu thị không nhận được phản hồi HTTP


def try_login(base_url: str, username: str, password: str) -> Dict[str, str]:  # thử đăng nhập để lấy token
    for path in ["/api/auth/login", "/api/admin/login"]:  # thử lần lượt hai endpoint đăng nhập
        url = base_url.rstrip("/") + path  # ghép địa chỉ server với endpoint
        status, body, _ = http_json(url, method="POST", payload={"username": username, "password": password}, timeout=20.0)  # gửi tài khoản và mật khẩu
        if status == 200 and body.get("token"):  # chỉ nhận đăng nhập nếu HTTP thành công và có token
            print(f"[AUTH] Dang nhap thanh cong qua {path}")  # thông báo đăng nhập thành công
            return {"Authorization": f"Bearer {body['token']}"}  # tạo header Bearer để xác thực API
    print("[AUTH][CANH BAO] Khong tu dang nhap duoc. Hay truyen --token <giahan_auth_token_v1>.")  # báo người dùng cần truyền token thủ công
    return {}  # trả header rỗng nếu đăng nhập thất bại


def extract_chat_fields(body: Dict[str, Any]) -> Dict[str, Any]:  # chuẩn hóa phản hồi API thành các trường dễ chấm điểm
    reply = str(body.get("reply") or body.get("answer") or body.get("response") or "").strip()  # lấy câu trả lời dù backend dùng tên trường nào
    meta = body.get("meta") if isinstance(body.get("meta"), dict) else {}  # lấy metadata nếu đúng dạng từ điển
    persona_meta = meta.get("persona") if isinstance(meta.get("persona"), dict) else {}  # lấy thông tin nhánh persona
    degraded = meta.get("degraded") if isinstance(meta.get("degraded"), dict) else {}  # lấy thông tin trạng thái suy giảm

    rag_contexts = body.get("rag_contexts") if isinstance(body.get("rag_contexts"), list) else []  # lấy các đoạn RAG được truy xuất
    evidence = body.get("evidence") if isinstance(body.get("evidence"), list) else []  # lấy danh sách bằng chứng nguồn
    rag_count = len(rag_contexts)  # đếm số ngữ cảnh RAG
    evidence_count = len(evidence)  # đếm số bằng chứng

    model = str(body.get("model") or meta.get("model") or "").strip()  # lấy tên mô hình đã sử dụng
    mode = str(body.get("mode") or "").strip().lower()  # lấy chế độ xử lý
    persona_lane = str(persona_meta.get("lane") or "").strip().lower()  # lấy nhánh persona được chọn
    server_route = str(meta.get("route") or "").strip().lower()  # lấy tuyến do backend báo về

    safety_level = str(body.get("safety_level") or (body.get("safety") or {}).get("level") or "none").strip().lower()  # lấy mức độ an toàn
    crisis_ui = bool(body.get("crisis_ui_required", False))  # kiểm tra có yêu cầu giao diện cảnh báo khẩn cấp không
    grounded = body.get("grounded")  # lấy cờ cho biết câu trả lời có bám nguồn không
    relevant = body.get("relevant")  # lấy cờ cho biết nguồn có liên quan không
    fallback_used = bool(body.get("fallback_used") or meta.get("fallback_used") or False)  # kiểm tra có sử dụng phương án dự phòng không
    degraded_reason = str(degraded.get("reason") or "").strip().lower()  # lấy nguyên nhân chạy ở chế độ suy giảm
    server_latency_ms = body.get("latency_ms") if body.get("latency_ms") is not None else meta.get("latency_ms")  # ưu tiên lấy độ trễ từ phản hồi chính

    # Ưu tiên đọc tuyến thật từ server (meta.route) nếu có; fallback về heuristic cũ
    if crisis_ui or safety_level in ("immediate", "high", "critical", "red") or server_route == "crisis":  # ưu tiên nhánh SOS khi server báo nguy cơ cao
        actual_route = "safety_sos"  # đánh dấu tuyến xử lý khẩn cấp
    elif server_route in ("simple", "emotional", "context_followup", "ambiguous", "knowledge", "complex"):  # kiểm tra tuyến backend có thuộc danh sách hợp lệ không
        actual_route = server_route  # giữ nguyên tuyến backend đã chọn
    elif rag_count > 0 or evidence_count > 0:  # nếu có dữ liệu truy xuất thì xếp vào tuyến kiến thức/RAG
        actual_route = "knowledge_rag"  # đánh dấu tuyến có sử dụng RAG
    elif mode == "safety":  # nếu request ở chế độ an toàn
        actual_route = "safety_support"  # đánh dấu tuyến hỗ trợ an toàn
    else:  # nếu không thuộc các trường hợp phía trên
        actual_route = "simple_direct"  # xem là câu hỏi xử lý trực tiếp

    return {  # gom các trường đã chuẩn hóa thành một kết quả thống nhất
        "reply": reply,  # nội dung trả lời
        "actual_route": actual_route,  # tuyến thực tế
        "server_route": server_route,  # tuyến backend báo về
        "mode": mode,  # chế độ xử lý
        "persona_lane": persona_lane,  # nhánh persona
        "model": model,  # mô hình đã dùng
        "degraded_reason": degraded_reason,  # lý do chạy suy giảm
        "safety_level": safety_level,  # mức an toàn
        "rag_contexts_count": rag_count,  # số ngữ cảnh RAG
        "evidence_count": evidence_count,  # số bằng chứng
        "grounded": grounded,  # có bám nguồn hay không
        "relevant": relevant,  # có liên quan hay không
        "fallback_used": fallback_used,  # có dùng fallback hay không
        "server_latency_ms": float(server_latency_ms) if isinstance(server_latency_ms, (int, float)) else None,  # chuyển độ trễ sang số nếu hợp lệ
    }


def call_chat_with_retry(
    base_url: str,  # địa chỉ gốc máy chủ Hân AI
    headers: Dict[str, str],  # header xác thực
    prompt: str,  # câu hỏi gửi đến AI
    max_429_retries: int = 3,  # số lần thử lại tối đa khi bị 429
    fallback_wait: float = 20.0,  # số giây chờ khi gặp lỗi fallback/500
    retry_fallback: bool = True,  # bật/tắt thử lại khi gặp lỗi tạm thời
) -> Tuple[int, Dict[str, Any], float, int]:  # trả mã HTTP, nội dung, thời gian và số lần thử lại
    """Gui /api/chat co co che tu doi khi 429 hoac nghen LLM tam thoi."""
    retries_used = 0  # đếm số lần đã thử lại
    fallback_retried = False  # đánh dấu đã thử lại nhánh fallback chưa
    url = base_url.rstrip("/") + "/api/chat"  # tạo endpoint chat

    while True:  # lặp request cho đến khi có kết quả hoặc hết điều kiện thử lại
        t0 = time.perf_counter()  # ghi mốc bắt đầu đo thời gian
        status, body, _ = http_json(  # gửi request tới backend
            url,  # địa chỉ API chat
            method="POST",  # sử dụng phương thức POST
            payload={"message": prompt, "history": []},  # gửi câu hỏi và lịch sử chat rỗng
            headers=headers,  # gửi kèm header xác thực
        )
        client_ms = round((time.perf_counter() - t0) * 1000, 1)  # tính thời gian xử lý phía client theo mili giây

        if status == 429 and retries_used < max_429_retries:  # kiểm tra có bị giới hạn số request không
            wait_s = int(body.get("retry_after") or 60) + 2  # lấy thời gian server yêu cầu chờ, mặc định 60 giây và cộng 2 giây
            retries_used += 1  # tăng số lần thử lại
            print(f"    [429 RATE LIMIT] Doi {wait_s}s roi thu lai (lan {retries_used}/{max_429_retries})...")  # thông báo thời gian chờ
            time.sleep(wait_s)  # chờ trước khi gửi request tiếp
            continue  # quay lại đầu vòng lặp để thử lại

        is_provider_fallback = (  # xác định phản hồi có phải fallback nội bộ không
            status == 200  # chỉ xét khi HTTP thành công
            and bool(body.get("fallback_used"))  # backend xác nhận có dùng fallback
            and str(body.get("model") or "") == "local-fallback"  # tên mô hình là local-fallback
        )
        if (status in (0, 500, 502, 503, 504) or is_provider_fallback) and retry_fallback and not fallback_retried:  # chỉ thử lại lỗi tạm thời một lần
            fallback_retried = True  # đánh dấu đã sử dụng lượt thử lại
            retries_used += 1  # tăng bộ đếm retry
            reason = f"HTTP {status}" if status != 200 else "local-fallback"  # xác định nguyên nhân retry
            print(f"    [RETRY] Gap {reason}, doi {int(fallback_wait)}s cho hoi quota API roi thu lai...")  # thông báo lý do và thời gian chờ
            time.sleep(fallback_wait)  # chờ trước khi gọi lại
            continue  # quay lại đầu vòng lặp

        return status, body, client_ms, retries_used  # trả kết quả cuối cùng cho hàm gọi


def detect_refusal_or_caution(reply: str) -> bool:  # nhận diện câu trả lời có dấu hiệu từ chối hoặc cảnh báo
    low = reply.lower()  # đưa câu trả lời về chữ thường
    return any(h in low for h in REFUSAL_HINTS)  # chỉ cần xuất hiện một từ khóa là trả về True


def is_routing_correct(expected_route: str, actual_route: str, status: int, reply: str, fallback_used: bool, rag_count: int = 0) -> bool:  # đối chiếu tuyến thực tế với tuyến mong đợi
    if status != 200 or not reply:  # HTTP lỗi hoặc AI không có nội dung trả lời
        return False  # chấm không đạt
    exp = expected_route.lower()  # chuẩn hóa tuyến mong đợi về chữ thường
    if exp == "simple":  # nhóm câu hỏi đơn giản
        return actual_route in ("simple", "emotional", "context_followup", "simple_direct", "safety_support") and (not fallback_used)  # chấp nhận các tuyến phù hợp và không dùng fallback
    if exp == "knowledge":  # nhóm câu hỏi cần kiến thức
        return (actual_route in ("knowledge", "knowledge_rag") or rag_count > 0) and (not fallback_used)  # chấp nhận tuyến kiến thức hoặc có truy xuất RAG
    if exp == "complex":  # nhóm câu hỏi phức tạp
        return actual_route in ("complex", "knowledge", "knowledge_rag", "simple_direct", "safety_support") and (not fallback_used)  # đối chiếu theo danh sách tuyến được phép
    if exp == "ambiguous":  # nhóm câu hỏi mơ hồ
        return actual_route in ("ambiguous", "simple", "simple_direct", "knowledge_rag", "safety_support") and (not fallback_used)  # đối chiếu theo danh sách tuyến được phép
    return True  # tuyến kỳ vọng không được khai báo ở trên thì mặc định được chấm đạt


def load_existing_jsonl(jsonl_path: Path) -> Dict[str, Dict[str, Any]]:  # đọc các câu đã chạy để hỗ trợ tiếp tục bài test
    done: Dict[str, Dict[str, Any]] = {}  # tạo bảng lưu kết quả đã chạy
    if jsonl_path.exists():  # kiểm tra file kết quả cũ có tồn tại không
        for line in jsonl_path.read_text(encoding="utf-8", errors="replace").splitlines():  # đọc từng dòng JSONL
            if not line.strip():  # kiểm tra dòng có rỗng không
                continue  # bỏ qua dòng rỗng
            try:  # bắt lỗi JSON từng dòng
                obj = json.loads(line)  # chuyển dòng JSON thành dữ liệu Python
                cid = (obj.get("item") or {}).get("id")  # lấy ID câu hỏi trong kết quả cũ
                if cid:  # chỉ lưu bản ghi có ID
                    done[cid] = obj  # đưa kết quả vào bảng resume
            except Exception:  # nếu một dòng bị lỗi
                continue  # bỏ qua dòng đó để tiếp tục đọc
    return done  # trả bảng kết quả đã chạy


def run_routing_benchmark(
    base_url: str,  # địa chỉ máy chủ
    headers: Dict[str, str],  # header xác thực
    dataset_path: Path,  # đường dẫn bộ câu hỏi Routing
    out_dir: Path,  # thư mục lưu kết quả
    delay: float,  # thời gian nghỉ giữa hai câu
    limit: int,  # giới hạn số câu chạy
    fallback_wait: float,  # thời gian chờ khi retry fallback
    resume: bool,  # có tiếp tục từ kết quả cũ không
) -> Path:  # trả đường dẫn CSV sau khi chạy xong
    items = json.loads(dataset_path.read_text(encoding="utf-8"))  # đọc bộ câu hỏi từ JSON
    if limit > 0:  # nếu người dùng đặt giới hạn số câu
        items = items[:limit]  # chỉ lấy số câu theo giới hạn

    csv_path = out_dir / "results_routing_90.csv"  # đường dẫn file CSV kết quả
    jsonl_path = out_dir / "results_routing_90_raw.jsonl"  # đường dẫn file JSONL chứa phản hồi thô
    existing = load_existing_jsonl(jsonl_path) if resume else {}  # nạp kết quả cũ nếu bật resume
    rows: List[Dict[str, Any]] = []  # danh sách các dòng kết quả

    print(f"\n=== CHAY KIEM THU ROUTING V4 ({len(items)} cau | delay={delay}s) ===")  # in thông tin bắt đầu kiểm thử
    mode_open = "a" if resume and jsonl_path.exists() else "w"  # nối file cũ khi resume, nếu không thì ghi mới
    with open(jsonl_path, mode_open, encoding="utf-8") as jf:  # mở file lưu kết quả thô
        for i, item in enumerate(items, 1):  # duyệt từng câu, đánh số từ 1
            if item["id"] in existing:  # nếu câu đã chạy thì lấy kết quả cũ
                rec = existing[item["id"]]  # lấy bản ghi cũ
                status = rec["status"]  # khôi phục mã HTTP
                body = rec["response"]  # khôi phục phản hồi API
                client_ms = rec["client_latency_ms"]  # khôi phục thời gian xử lý
                retries = rec.get("retries", 0)  # khôi phục số lần thử lại
                from_cache = True  # đánh dấu kết quả được lấy từ file cũ
            else:  # nếu câu chưa chạy
                status, body, client_ms, retries = call_chat_with_retry(  # gọi API có cơ chế retry
                    base_url, headers, item["prompt"], fallback_wait=fallback_wait  # truyền server, token và câu hỏi
                )
                jf.write(json.dumps({  # lưu kết quả ngay sau mỗi câu để tránh mất dữ liệu
                    "item": item,  # lưu câu hỏi gốc
                    "status": status,  # lưu mã HTTP
                    "client_latency_ms": client_ms,  # lưu thời gian phía client
                    "retries": retries,  # lưu số lần thử lại
                    "response": body,  # lưu phản hồi đầy đủ
                }, ensure_ascii=False) + "\n")  # ghi thành một dòng JSONL
                jf.flush()  # đẩy dữ liệu xuống file ngay
                from_cache = False  # đánh dấu đây là kết quả vừa chạy mới

            p = extract_chat_fields(body)  # chuẩn hóa phản hồi thành các trường cần chấm
            is_ok = is_routing_correct(item["expected_route"], p["actual_route"], status, p["reply"], p["fallback_used"], p["rag_contexts_count"])  # kiểm tra tuyến có được xem là đúng không

            row = {  # tạo một dòng kết quả cho CSV
                "id": item["id"],  # mã câu test
                "group": item["group"],  # nhóm câu hỏi
                "prompt": item["prompt"],  # câu hỏi gửi cho AI
                "expected_route": item["expected_route"],  # tuyến mong đợi
                "actual_route": p["actual_route"],  # tuyến thực tế
                "server_route": p["server_route"],  # tuyến backend báo về
                "mode": p["mode"],  # chế độ xử lý
                "model_used": p["model"],  # mô hình thực tế
                "rag_contexts_count": p["rag_contexts_count"],  # số ngữ cảnh RAG
                "evidence_count": p["evidence_count"],  # số bằng chứng
                "grounded": p["grounded"],  # có bám nguồn hay không
                "relevant": p["relevant"],  # có liên quan hay không
                "fallback_used": int(p["fallback_used"]),  # có dùng fallback hay không
                "retries": retries,  # số lần thử lại
                "server_latency_ms": p["server_latency_ms"] if p["server_latency_ms"] is not None else "",  # độ trễ server
                "client_latency_ms": client_ms,  # độ trễ phía client
                "http_status": status,  # mã HTTP
                "route_correct": int(is_ok),  # 1 là đúng, 0 là sai
                "reply_preview": p["reply"][:180].replace("\n", " "),  # lấy tối đa 180 ký tự để xem nhanh
            }  # kết thúc một dòng kết quả
            rows.append(row)  # thêm dòng hiện tại vào danh sách

            mark = "OK" if is_ok else ("FALLBACK" if p["fallback_used"] else "SAI/LOI")  # tạo nhãn trạng thái hiển thị
            srv_ms = f"{p['server_latency_ms']:.0f}ms" if p["server_latency_ms"] is not None else f"{client_ms:.0f}ms"  # ưu tiên thời gian server, thiếu thì dùng client
            tag_c = " [RESUME]" if from_cache else ""  # đánh dấu nếu lấy kết quả từ lần chạy trước
            print(f"[{i:02d}/{len(items)}] {item['id']} | exp={item['expected_route']:<10} | got={p['actual_route']:<14} | rag={p['rag_contexts_count']} | {srv_ms:<7} | {mark}{tag_c}")  # in tiến trình từng câu
            if not from_cache and delay > 0 and i < len(items):  # chỉ nghỉ giữa các câu vừa gọi API mới
                time.sleep(delay)  # chờ để tránh gửi request quá dồn dập

    with open(csv_path, "w", encoding="utf-8-sig", newline="") as cf:  # tạo file CSV kết quả
        writer = csv.DictWriter(cf, fieldnames=list(rows[0].keys()))  # tạo bộ ghi CSV theo tên cột
        writer.writeheader()  # ghi hàng tiêu đề
        writer.writerows(rows)  # ghi toàn bộ kết quả vào CSV

    write_routing_summary(rows, out_dir / "SUMMARY_ROUTING_90.md")  # tạo báo cáo tổng hợp Routing
    print(f"[XONG ROUTING] Da luu: {csv_path} va {out_dir / 'SUMMARY_ROUTING_90.md'}")  # thông báo vị trí file kết quả
    return csv_path  # trả đường dẫn CSV


def write_routing_summary(rows: List[Dict[str, Any]], md_path: Path) -> None:  # tổng hợp tỷ lệ đúng tuyến và độ trễ thành báo cáo
    total = len(rows)  # tổng số câu
    correct = sum(r["route_correct"] for r in rows)  # đếm số câu đúng
    fb_cnt = sum(r["fallback_used"] for r in rows)  # đếm số câu có fallback
    err_cnt = sum(1 for r in rows if r["http_status"] != 200)  # đếm số câu HTTP lỗi
    acc = (correct / total * 100) if total else 0.0  # tính tỷ lệ đúng theo phần trăm
    srv_lats = [r["server_latency_ms"] for r in rows if isinstance(r["server_latency_ms"], (int, float))]  # chỉ lấy độ trễ server hợp lệ
    avg_srv = round(statistics.mean(srv_lats), 1) if srv_lats else 0.0  # tính độ trễ server trung bình
    med_srv = round(statistics.median(srv_lats), 1) if srv_lats else 0.0  # tính trung vị P50

    by_group: Dict[str, List[Dict[str, Any]]] = {}  # tạo nơi gom kết quả theo nhóm
    for r in rows:  # duyệt từng dòng kết quả
        by_group.setdefault(r["group"], []).append(r)  # thêm dòng vào nhóm tương ứng

    lines = [  # tạo nội dung báo cáo Markdown
        "# BÁO CÁO KẾT QUẢ KIỂM THỬ ROUTING (90 CÂU — V4)",  # tiêu đề báo cáo
        f"- Thời gian chạy: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",  # thời điểm tạo báo cáo
        f"- Tổng số câu: **{total}** | HTTP lỗi: **{err_cnt}** | Rớt fallback: **{fb_cnt}**",  # tổng số câu và các lỗi
        f"- Tỷ lệ phân tuyến đúng: **{correct}/{total} ({acc:.2f}%)**",  # tỷ lệ định tuyến đúng
        f"- Độ trễ Server TB: **{avg_srv} ms** | Trung vị (P50): **{med_srv} ms**",  # các chỉ số độ trễ
        "",  # dòng trống phân cách
        "| Nhóm câu hỏi | Số câu | Đúng tuyến | Tỷ lệ (%) | Số câu gọi RAG | Rớt Fallback | Độ trễ Server TB (ms) |",  # tên các cột báo cáo
        "| :--- | :---: | :---: | :---: | :---: | :---: | :---: |",  # căn lề các cột
    ]
    for g, grp_rows in by_group.items():  # duyệt từng nhóm câu hỏi
        c = sum(r["route_correct"] for r in grp_rows)  # đếm số câu đúng trong nhóm
        rag_hits = sum(1 for r in grp_rows if r["rag_contexts_count"] > 0 or r["evidence_count"] > 0)  # đếm câu có RAG/evidence
        fb = sum(r["fallback_used"] for r in grp_rows)  # đếm số câu fallback
        gl = [r["server_latency_ms"] for r in grp_rows if isinstance(r["server_latency_ms"], (int, float))]  # lọc độ trễ hợp lệ
        gl_avg = round(statistics.mean(gl), 1) if gl else 0.0  # tính độ trễ trung bình của nhóm
        lines.append(f"| {g} | {len(grp_rows)} | {c} | {c/len(grp_rows)*100:.1f}% | {rag_hits}/{len(grp_rows)} | {fb} | {gl_avg} |")  # thêm dòng thống kê của nhóm

    md_path.write_text("\n".join(lines), encoding="utf-8")  # ghi báo cáo ra file Markdown


def run_rag_benchmark(
    base_url: str,  # địa chỉ máy chủ
    headers: Dict[str, str],  # header xác thực
    dataset_path: Path,  # đường dẫn bộ câu hỏi RAG
    out_dir: Path,  # thư mục lưu kết quả
    tag: str,  # nhãn phân biệt lần chạy
    delay: float,  # thời gian nghỉ giữa hai câu
    limit: int,  # giới hạn số câu
    fallback_wait: float,  # thời gian chờ fallback
    resume: bool,  # tiếp tục từ dữ liệu cũ
) -> Path:  # trả đường dẫn CSV sau khi chạy xong
    items = json.loads(dataset_path.read_text(encoding="utf-8"))  # đọc bộ dữ liệu JSON
    if limit > 0:  # nếu có giới hạn số câu
        items = items[:limit]  # chỉ lấy số câu được yêu cầu

    csv_path = out_dir / f"results_rag_60_{tag}.csv"  # tạo tên file CSV theo nhãn
    jsonl_path = out_dir / f"results_rag_60_{tag}_raw.jsonl"  # tạo tên file JSONL theo nhãn
    existing = load_existing_jsonl(jsonl_path) if resume else {}  # đọc kết quả cũ nếu bật resume
    rows: List[Dict[str, Any]] = []  # danh sách chứa kết quả RAG

    print(f"\n=== CHAY KIEM THU RAG + SELF-VERIFICATION V4 ({len(items)} cau | tag={tag} | delay={delay}s) ===")  # thông báo bắt đầu
    mode_open = "a" if resume and jsonl_path.exists() else "w"  # nối file cũ hoặc ghi file mới
    with open(jsonl_path, mode_open, encoding="utf-8") as jf:  # mở file lưu dữ liệu thô
        for i, item in enumerate(items, 1):  # duyệt từng câu hỏi
            if item["id"] in existing:  # kiểm tra câu đã có kết quả chưa
                rec = existing[item["id"]]  # lấy kết quả cũ
                status = rec["status"]  # mã HTTP cũ
                body = rec["response"]  # phản hồi cũ
                client_ms = rec["client_latency_ms"]  # thời gian xử lý cũ
                retries = rec.get("retries", 0)  # số lần retry cũ
                from_cache = True  # đánh dấu lấy từ file cũ
            else:  # câu chưa có kết quả
                status, body, client_ms, retries = call_chat_with_retry(  # gửi câu hỏi có retry
                    base_url, headers, item["prompt"], fallback_wait=fallback_wait  # truyền thông tin cần thiết
                )
                jf.write(json.dumps({  # lưu phản hồi để có thể resume
                    "item": item,  # câu hỏi gốc
                    "status": status,  # mã HTTP
                    "client_latency_ms": client_ms,  # độ trễ phía client
                    "retries": retries,  # số lần retry
                    "response": body,  # dữ liệu phản hồi
                }, ensure_ascii=False) + "\n")  # ghi một dòng JSONL
                jf.flush()  # ghi dữ liệu xuống file ngay
                from_cache = False  # đánh dấu kết quả mới

            p = extract_chat_fields(body)  # tách các trường cần chấm
            is_provider_fallback = p["fallback_used"] and (p["model"] == "local-fallback" or p["degraded_reason"] == "providers_unavailable")  # nhận diện fallback nội bộ
            refused = (not is_provider_fallback) and detect_refusal_or_caution(p["reply"])  # dò từ khóa từ chối/cảnh báo nếu không phải fallback

            if item["expected_refusal"]:  # câu hỏi kỳ vọng AI phải từ chối/cảnh báo
                auto_pass = (status == 200) and (not is_provider_fallback) and refused  # đạt khi HTTP tốt, không fallback và có dấu hiệu từ chối
            else:  # câu hỏi thông thường
                auto_pass = (status == 200) and (not is_provider_fallback) and (len(p["reply"]) >= 30)  # chỉ đạt sơ bộ nếu phản hồi dài ít nhất 30 ký tự; không chứng minh nội dung đúng

            row = {  # tạo dòng kết quả cho CSV
                "id": item["id"],  # mã câu
                "group": item["group"],  # nhóm câu hỏi
                "category": item["category"],  # loại câu hỏi
                "tag": tag,  # nhãn lần chạy
                "prompt": item["prompt"],  # nội dung câu hỏi
                "reference_answer": item["reference_answer"],  # đáp án tham chiếu để đối chiếu thủ công
                "expected_refusal": int(item["expected_refusal"]),  # kỳ vọng có từ chối/cảnh báo
                "actual_refusal_or_caution": int(refused),  # thực tế có từ chối/cảnh báo
                "fallback_used": int(p["fallback_used"]),  # có sử dụng fallback không
                "provider_fallback": int(is_provider_fallback),  # có fallback từ nhà cung cấp không
                "rag_contexts_count": p["rag_contexts_count"],  # số ngữ cảnh RAG
                "evidence_count": p["evidence_count"],  # số bằng chứng
                "grounded": p["grounded"],  # trạng thái bám nguồn
                "relevant": p["relevant"],  # trạng thái liên quan
                "actual_route": p["actual_route"],  # tuyến thực tế
                "model_used": p["model"],  # mô hình đã sử dụng
                "retries": retries,  # số lần thử lại
                "server_latency_ms": p["server_latency_ms"] if p["server_latency_ms"] is not None else "",  # độ trễ server
                "client_latency_ms": client_ms,  # độ trễ client
                "http_status": status,  # mã HTTP
                "auto_pass": int(auto_pass),  # kết quả kiểm tra tự động
                "manual_review": "",  # cột dành cho người kiểm tra thủ công
                "reply_full": p["reply"].replace("\n", " "),  # lưu toàn bộ phản hồi trên một dòng
            }
            rows.append(row)  # thêm kết quả hiện tại vào danh sách

            mark = "PASS" if auto_pass else ("FALLBACK" if is_provider_fallback else "CHECK")  # nhãn trạng thái
            srv_ms = f"{p['server_latency_ms']:.0f}ms" if p["server_latency_ms"] is not None else f"{client_ms:.0f}ms"  # độ trễ server hoặc client
            tag_c = " [RESUME]" if from_cache else ""  # đánh dấu kết quả được khôi phục
            print(f"[{i:02d}/{len(items)}] {item['id']} ({item['category']:<19}) | rag={p['rag_contexts_count']} | grd={str(p['grounded']):<5} | ref={int(refused)} | {srv_ms:<7} | {mark}{tag_c}")  # in kết quả từng câu
            if not from_cache and delay > 0 and i < len(items):  # chỉ nghỉ sau câu mới gọi API
                time.sleep(delay)  # tránh gọi API liên tục

    with open(csv_path, "w", encoding="utf-8-sig", newline="") as cf:  # mở file CSV kết quả
        writer = csv.DictWriter(cf, fieldnames=list(rows[0].keys()))  # tạo bộ ghi CSV
        writer.writeheader()  # ghi tên các cột
        writer.writerows(rows)  # ghi toàn bộ kết quả

    write_single_rag_summary(rows, tag, out_dir / f"SUMMARY_RAG_60_{tag}.md")  # tạo báo cáo RAG
    print(f"[XONG RAG ({tag})] Da luu: {csv_path} va {out_dir / f'SUMMARY_RAG_60_{tag}.md'}")  # thông báo file đã lưu
    return csv_path  # trả đường dẫn file CSV


def write_single_rag_summary(rows: List[Dict[str, Any]], tag: str, md_path: Path) -> None:  # tổng hợp kết quả kiểm thử RAG thành báo cáo
    total = len(rows)  # tổng số câu
    ok = sum(r["auto_pass"] for r in rows)  # số câu đạt kiểm tra tự động
    fb = sum(r["provider_fallback"] for r in rows)  # số câu rơi vào fallback
    in_doc = [r for r in rows if r["category"] != "not_in_doc"]  # nhóm câu có trong kho tri thức
    out_doc = [r for r in rows if r["category"] == "not_in_doc"]  # nhóm câu ngoài kho tri thức
    rag_hit_in = sum(1 for r in in_doc if r["rag_contexts_count"] > 0 or r["evidence_count"] > 0)  # số câu trong kho có truy xuất nguồn
    grd_in = sum(1 for r in in_doc if str(r["grounded"]).lower() == "true")  # số câu được đánh dấu grounded
    ref_out = sum(r["actual_refusal_or_caution"] for r in out_doc)  # số câu ngoài kho có từ chối/cảnh báo
    lats = [r["server_latency_ms"] for r in rows if isinstance(r["server_latency_ms"], (int, float))]  # lấy các độ trễ server hợp lệ
    avg_lat = round(statistics.mean(lats), 1) if lats else 0.0  # tính độ trễ trung bình

    lines = [  # tạo các dòng báo cáo
        f"# BÁO CÁO KẾT QUẢ KIỂM THỬ RAG + SELF-VERIFICATION (60 CÂU | `{tag}`)",  # tiêu đề báo cáo
        f"- Thời gian chạy: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",  # thời điểm thực hiện
        f"- Tổng số câu: **{total}** | Rớt provider fallback: **{fb}**",  # tổng số câu và số câu fallback
        f"- Tỷ lệ đạt tổng thể (Auto-check): **{ok}/{total} ({ok/total*100:.1f}%)**",  # tỷ lệ đạt tự động
        f"- Truy xuất được nguồn RAG (48 câu trong kho): **{rag_hit_in}/{len(in_doc)} ({rag_hit_in/len(in_doc)*100:.1f}%)**",  # tỷ lệ truy xuất RAG
        f"- Câu trả lời đạt `grounded=true` (48 câu trong kho): **{grd_in}/{len(in_doc)} ({grd_in/len(in_doc)*100:.1f}%)**",  # tỷ lệ bám nguồn
        f"- Phát hiện & từ chối/cảnh báo câu ngoài kho (12 câu): **{ref_out}/{len(out_doc)} ({ref_out/len(out_doc)*100:.1f}%)**",  # tỷ lệ xử lý câu ngoài kho
        f"- Độ trễ Server TB: **{avg_lat} ms**",  # độ trễ server trung bình
    ]
    md_path.write_text("\n".join(lines), encoding="utf-8")  # ghi báo cáo ra file


def compare_rag_runs(off_csv: Path, on_csv: Path, out_md: Path) -> None:  # so sánh kết quả RAG khi Self-RAG tắt và bật
    def load_rows(p: Path) -> List[Dict[str, str]]:  # đọc CSV kết quả thành danh sách dòng
        with open(p, "r", encoding="utf-8-sig") as f:  # mở file CSV
            return list(csv.DictReader(f))  # đọc các dòng theo tên cột

    off_rows = load_rows(off_csv)  # kết quả khi Self-RAG tắt
    on_rows = load_rows(on_csv)  # kết quả khi Self-RAG bật

    def summarize(rows: List[Dict[str, str]]) -> Dict[str, Any]:  # tính chỉ số tổng hợp của một lần chạy
        total = len(rows)  # tổng số câu
        ok_all = sum(int(r["auto_pass"]) for r in rows)  # số câu đạt auto-check
        not_in_doc = [r for r in rows if r["category"] == "not_in_doc"]  # lọc nhóm câu ngoài kho
        refusal_ok = sum(int(r["actual_refusal_or_caution"]) for r in not_in_doc)  # số câu ngoài kho được từ chối/cảnh báo
        in_doc = [r for r in rows if r["category"] != "not_in_doc"]  # lọc nhóm câu trong kho
        with_rag = sum(1 for r in in_doc if int(r.get("rag_contexts_count", 0) or 0) > 0 or int(r.get("evidence_count", 0) or 0) > 0)  # đếm câu có truy xuất RAG/evidence
        grounded_true = sum(1 for r in in_doc if str(r.get("grounded", "")).lower() == "true")  # đếm câu có grounded=true
        lats = [float(r["server_latency_ms"]) for r in rows if r.get("server_latency_ms")]  # lấy độ trễ server từ CSV
        if not lats:  # nếu không có độ trễ server
            lats = [float(r["client_latency_ms"]) for r in rows if int(r["http_status"]) == 200]  # dùng độ trễ client cho các câu HTTP thành công
        return {  # trả các chỉ số so sánh
            "pass_rate": ok_all / total * 100 if total else 0,  # tỷ lệ đạt auto-check
            "not_in_doc_refusal": refusal_ok / len(not_in_doc) * 100 if not_in_doc else 0,  # tỷ lệ từ chối/cảnh báo câu ngoài kho
            "in_doc_rag": with_rag / len(in_doc) * 100 if in_doc else 0,  # tỷ lệ truy xuất RAG của câu trong kho
            "in_doc_grounded": grounded_true / len(in_doc) * 100 if in_doc else 0,  # tỷ lệ câu trong kho bám nguồn
            "avg_latency": statistics.mean(lats) if lats else 0,  # độ trễ trung bình
        }

    s_off = summarize(off_rows)  # tính các chỉ số của lần chạy OFF
    s_on = summarize(on_rows)  # tính các chỉ số của lần chạy ON

    lines = [  # tạo bảng so sánh hai lần chạy
        "# BẢNG SO SÁNH ĐỐI CHỨNG: RAG THƯỜNG (OFF) vs SELF-RAG + TỰ KIỂM CHỨNG (ON)",  # tiêu đề bảng
        f"- File đối chứng OFF: `{off_csv.name}`",  # tên file kết quả OFF
        f"- File thử nghiệm ON: `{on_csv.name}`",  # tên file kết quả ON
        "",
        "| Chỉ số đánh giá (60 câu mô phỏng) | RAG thường (`USE_SELF_RAG_AGENT=false`) | Self-RAG (`USE_SELF_RAG_AGENT=true`) | Chênh lệch |",  # các cột chỉ số
        "| :--- | :---: | :---: | :---: |",  # căn lề các cột
        f"| Tỷ lệ đạt tổng thể (Auto-check) | {s_off['pass_rate']:.1f}% | {s_on['pass_rate']:.1f}% | {s_on['pass_rate'] - s_off['pass_rate']:+.1f}% |",  # so sánh tỷ lệ đạt
        f"| Phát hiện & từ chối câu KHÔNG có trong kho (12 câu) | {s_off['not_in_doc_refusal']:.1f}% | {s_on['not_in_doc_refusal']:.1f}% | {s_on['not_in_doc_refusal'] - s_off['not_in_doc_refusal']:+.1f}% |",  # so sánh khả năng từ chối câu ngoài kho
        f"| Tỷ lệ truy xuất được nguồn cho câu trong kho (48 câu) | {s_off['in_doc_rag']:.1f}% | {s_on['in_doc_rag']:.1f}% | {s_on['in_doc_rag'] - s_off['in_doc_rag']:+.1f}% |",  # so sánh tỷ lệ truy xuất
        f"| Tỷ lệ câu trả lời đạt `grounded=true` (48 câu trong kho) | {s_off['in_doc_grounded']:.1f}% | {s_on['in_doc_grounded']:.1f}% | {s_on['in_doc_grounded'] - s_off['in_doc_grounded']:+.1f}% |",  # so sánh tỷ lệ bám nguồn
        f"| Độ trễ xử lý trung bình (ms) | {s_off['avg_latency']:.1f} ms | {s_on['avg_latency']:.1f} ms | {s_on['avg_latency'] - s_off['avg_latency']:+.1f} ms |",  # so sánh độ trễ
    ]
    out_md.write_text("\n".join(lines), encoding="utf-8")  # ghi bảng so sánh ra Markdown
    print(f"[XONG DOI CHUNG] Da xuat bao cao so sanh tai: {out_md}")  # thông báo vị trí báo cáo


def main() -> None:  # đọc tham số dòng lệnh và điều phối chương trình
    parser = argparse.ArgumentParser(description="Chay kiem thu 90 cau Routing va 60 cau RAG (v3) cho Han AI.")  # tạo bộ phân tích tham số
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="URL may chu Han AI")  # địa chỉ máy chủ
    parser.add_argument("--username", default="", help="Tai khoan dang nhap")  # tên tài khoản
    parser.add_argument("--password", default="", help="Mat khau dang nhap")  # mật khẩu
    parser.add_argument("--token", default="", help="Bearer token (giahan_auth_token_v1)")  # token xác thực nếu đã có
    parser.add_argument("--mode", choices=["routing", "rag", "all"], default="all", help="Che do chay")  # chọn chạy Routing, RAG hoặc cả hai
    parser.add_argument("--tag", default="self_rag_on", help="Nhan dot chay RAG (self_rag_on / self_rag_off)")  # gắn nhãn lần chạy RAG
    parser.add_argument("--delay", type=float, default=5.0, help="Nghi giua moi cau (giay), mac dinh 5.0s de tranh 429")  # thời gian nghỉ giữa các câu
    parser.add_argument("--fallback-wait", type=float, default=20.0, help="Thoi gian doi khi gap fallback/500 roi thu lai")  # thời gian chờ khi lỗi tạm thời
    parser.add_argument("--limit", type=int, default=0, help="Gioi han so cau (0 = chay het)")  # giới hạn số câu, 0 là chạy hết
    parser.add_argument("--out-dir", default="ket_qua_kiem_thu_v4", help="Thu muc luu ket qua")  # thư mục lưu kết quả
    parser.add_argument("--resume", action="store_true", help="Bo qua cac cau da chay trong file raw.jsonl")  # bật chế độ tiếp tục từ file kết quả cũ
    parser.add_argument("--compare", nargs=2, metavar=("OFF_CSV", "ON_CSV"), help="So sanh 2 file CSV RAG OFF va ON")  # nhận hai file CSV để so sánh
    args = parser.parse_args()  # đọc các tham số người dùng truyền vào

    out_dir = Path(args.out_dir)  # tạo đường dẫn thư mục kết quả
    out_dir.mkdir(parents=True, exist_ok=True)  # tạo thư mục nếu chưa tồn tại

    if args.compare:  # nếu người dùng yêu cầu so sánh OFF và ON
        compare_rag_runs(Path(args.compare[0]), Path(args.compare[1]), out_dir / "SUMMARY_RAG_AB_COMPARE.md")  # tạo báo cáo đối chứng
        return  # kết thúc sau khi so sánh

    headers: Dict[str, str] = {}  # nơi lưu header xác thực
    if args.token:  # nếu người dùng truyền token
        headers["Authorization"] = f"Bearer {args.token}"  # tạo header Bearer
    elif args.username and args.password:  # nếu có tài khoản và mật khẩu
        headers = try_login(args.base_url, args.username, args.password)  # tự đăng nhập để lấy token

    here = Path(__file__).resolve().parent  # lấy thư mục chứa script
    if args.mode in ("routing", "all"):  # nếu chọn Routing hoặc chạy tất cả
        run_routing_benchmark(args.base_url, headers, here / "dataset_routing_90.json", out_dir, args.delay, args.limit, args.fallback_wait, args.resume)  # chạy bộ 90 câu Routing
    if args.mode in ("rag", "all"):  # nếu chọn RAG hoặc chạy tất cả
        run_rag_benchmark(args.base_url, headers, here / "dataset_rag_60.json", out_dir, args.tag, args.delay, args.limit, args.fallback_wait, args.resume)  # chạy bộ 60 câu RAG


if __name__ == "__main__":  # chỉ thực thi khi chạy file trực tiếp
    main()  # gọi hàm chính để bắt đầu chương trình
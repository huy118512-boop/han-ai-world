"""Thử tải TỪNG PHẦN RAG mới ở mức 1/5/10/20/40/80 tác vụ đồng thời.
Đầu vào: PDF/DOCX mẫu do test tạo; đầu ra: JSON số đo trên máy chạy lệnh.
Dùng retrieve/node_retrieve, cache và manager thật với SDK giả; KHÔNG mở FastAPI/HTTP hay gọi LLM thật.
Chạy: python tests/thu_tai_rag_offline.py --rounds 10 --max-users 80.
Kết quả không chứng minh Render/toàn Hân phục vụ được 80 người đồng thời.
"""
from __future__ import annotations  # kiểu gợi ý không kéo dependency server còn thiếu
import argparse  # giới hạn số vòng và mức tải bằng tham số dễ đọc
import asyncio  # tạo tác vụ đồng thời và chờ I/O giả, không khóa event loop
import json  # xuất báo cáo có thể so trước/sau
import logging  # tắt log metadata từng request khi đo, tránh làm sai số do in quá nhiều
import math  # chọn phân vị theo hạng mẫu, không giả p95 khi không có dữ liệu
import os  # đo CPU toàn tiến trình test bằng đồng hồ hệ điều hành
import platform  # ghi phiên bản Python/hệ điều hành cùng kết quả
import sys  # tìm helper đặt cạnh script
import tempfile  # tất cả tài liệu/tài khoản đều tổng hợp trong thư mục tạm
import time  # đo thời gian chờ và thực thi bằng đồng hồ monotonic
from pathlib import Path  # đường dẫn dữ liệu/kết quả
from types import SimpleNamespace  # response SDK giả chứa usage tổng hợp

sys.path.insert(0, str(Path(__file__).resolve().parent))  # tìm bộ test/helper trong gói hiện tại
from ho_tro_kiem_thu import GOC, lay_khai_bao, moi_truong_main  # trích node/retrieve thật của bản mới
import test_nap_tai_lieu_rag as N  # tạo PDF/DOCX mẫu bằng các hàm đã kiểm thử
from toi_uu.han_perf.quan_ly_goi_ai import BoundedGroqManager, begin_request_budget  # đi qua manager thật nhưng không cho SDK thật được tạo


def phan_vi(ds: list[float], ty_le: float):  # phân vị kiểu nearest rank
    if not ds:  # không có mẫu thành công thì không chế ra số đo
        return None  # JSON null biểu thị chưa có dữ liệu
    xep = sorted(ds)  # không làm thay đổi thứ tự dữ liệu gốc
    return round(xep[max(0, math.ceil(len(xep) * ty_le) - 1)], 3)  # trả mili giây đã làm tròn


def rss_mib():  # RSS tiến trình chứa cả bộ tạo tải và phần backend được trích
    tep = Path("/proc/self/status")  # Linux cung cấp RSS trực tiếp
    if tep.is_file():  # môi trường kiểm thử/Render Linux
        dong = next(d for d in tep.read_text().splitlines() if d.startswith("VmRSS:"))  # chỉ đọc số RAM, không đọc nội dung chat
        return int(dong.split()[1]) / 1024  # kB sang MiB
    try:  # Windows dùng dependency đo RAM trong requirements
        import psutil  # không buộc cài psutil trên Linux
        return psutil.Process().memory_info().rss / (1024 * 1024)  # byte sang MiB
    except ImportError:  # đo không được thì ghi rõ chưa có số
        return None  # không nhầm RAM không đo được với RAM bằng 0


async def chay(args):  # chạy tuần tự từng mức tải, chỉ tăng khi mức trước đạt tiêu chí cục bộ
    so_lan = 0  # tổng số lời gọi SDK giả, tuyệt đối không phải số gọi Groq thật
    so_miss = 0  # đếm những lần retrieve thực sự tính lại thay vì cache hit
    so_token_gia = 0  # token tổng hợp phục vụ kiểm tra bộ đếm
    so_retry = 0  # số lần callback được gọi lại thật, không dựa vào thuộc tính manager không có
    bao_cao = {"scope": "component_only_no_fastapi_no_http_no_real_llm", "python": platform.python_version(), "platform": platform.system(), "real_llm_requests": 0, "http_error_rate": None, "real_rag_quality": None, "vector_backend": "not_loaded_bm25_only", "cache_mode": args.cache_mode, "stages": []}  # công bố cả việc chưa đo Chroma/HTTP/chất lượng thật
    class SDKGia:  # tiêm rõ factory nên dù có .env/API key cũng không thể gọi SDK thật
        def __init__(self, **kwargs):  # manager tạo client theo giao thức Groq
            assert kwargs["max_retries"] == 0  # không có retry ẩn trong test
            self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))  # chỉ hỗ trợ API chat giả cần dùng
        async def create(self, **kwargs):  # mô phỏng I/O model bằng thời gian cấu hình, không suy ra tốc độ LLM
            nonlocal so_lan, so_token_gia  # mỗi lời gọi đều phải được tính
            so_lan += 1  # một tác vụ thử dùng đúng một lời gọi giả
            await asyncio.sleep(args.mock_ms / 1000)  # thời gian chờ giả đã công bố trong báo cáo
            so_token_gia += 120  # con số giả cố định, không dùng dự toán quota API thật
            return SimpleNamespace(usage=SimpleNamespace(total_tokens=120))  # tương thích bộ thống kê manager
        async def close(self):  # không có socket provider nào để đóng
            return None  # vẫn đáp ứng lifecycle của manager thật
    manager = BoundedGroqManager(["chi_la_du_lieu_gia"], client_factory=SDKGia)  # không đọc bí mật/tài khoản thật
    try:  # đóng manager kể cả tiêu chí tải thất bại
        with tempfile.TemporaryDirectory() as duong:  # tạo kho nhỏ tổng hợp, không nạp kho tâm lý thật
            goc = Path(duong)  # tất cả file mẫu nằm tại đây
            _, data, _ = N.nap_mau(goc)  # pipeline đọc PDF/DOCX thật để tạo JSONL
            kho = N.mo_kho(data)  # BM25 thật; Chroma không được đo trong script này
            ns = moi_truong_main(goc, kho)  # retrieve/cache thật, nguồn chuẩn/văn bản cũ là phụ thuộc giả đã ghi rõ
            bao_cao["synthetic_corpus_chunks"] = len(kho.chunks)  # không để nhầm kho mẫu nhỏ với toàn bộ tri thức trên Render
            if args.cache_mode == "off":  # đo lại đường truy xuất thật ở mọi request
                ns["_BOUNDED_RETRIEVAL_CACHE"].ttl = 0  # dùng cấu hình cache có sẵn, không sửa thuật toán để chạy benchmark
            ham_goc = ns["_retrieve_uncached"]  # giữ đúng hàm truy xuất không cache
            def dem_miss(query, top_k):  # chỉ thêm bộ đếm, không sửa kết quả truy xuất
                nonlocal so_miss  # toàn phép thử có một bộ đếm
                so_miss += 1  # hàm này chỉ chạy khi cache miss
                return ham_goc(query, top_k)  # vẫn dùng logic gộp nguồn của main thật
            ns["_retrieve_uncached"] = dem_miss  # retrieve() thật gọi qua cùng biến global này
            node = lay_khai_bao("node_retrieve", "rag_agent.py", {"asyncio": asyncio, "logger": logging.getLogger("load.rag")})  # kiểm tra cả đường to_thread của agent
            deps = SimpleNamespace(retrieve_fn=ns["retrieve"], max_retrieve_retries=1)  # chỉ node retrieve dùng các phụ thuộc này
            cau_hoi = ["tái cấu trúc nhận thức là gì", "tai cau truc nhan thuc la gi", "áp lực thi cử học sinh", "ap luc thi cu", "behavioral activation pleasant activities mood", "cognitive restructuring automatic thoughts evidence", "giá bitcoin hôm nay", ""]  # có hit, miss, tiếng Việt không dấu và ngoài chủ đề
            for muc in (1, 5, 10, 20, 40, 80):  # đúng thứ tự tăng tải, không nhảy thẳng đến 80
                if muc > args.max_users:  # người chạy có thể chủ động dừng ở mức thấp hơn
                    break  # không tạo tác vụ ở mức cao ngoài yêu cầu
                thoi_gian, truy_xuat, loi = [], [], []  # số đo riêng từng mức tải
                so_miss_truoc, so_lan_truoc = so_miss, so_lan  # tính delta để báo cáo từng giai đoạn
                ram = [rss_mib()]  # lấy mẫu RSS đầu giai đoạn
                cpu_truoc, bat_dau = sum(os.times()[:2]), time.perf_counter()  # CPU user+system và wall time của toàn harness
                dung_do = asyncio.Event()  # dừng sampler khi giai đoạn kết thúc
                async def lay_mau_ram():  # chỉ lấy số đo bộ nhớ, không đọc dữ liệu ứng dụng
                    while not dung_do.is_set():  # sampler chạy cùng loop, không có thread không được dọn
                        ram.append(rss_mib())  # RSS gồm cả bộ tạo tải và executor, chưa phải riêng backend
                        await asyncio.sleep(0.02)  # 20 ms một mẫu; không tuyên bố bắt được mọi đỉnh thoáng qua
                sampler = asyncio.create_task(lay_mau_ram())  # lấy mẫu ngay trong giai đoạn tải
                async def mot_luot(i, vong):  # mỗi lượt là một người giả gửi một yêu cầu, không có tài khoản thật
                    lan_thu = 0  # mỗi lượt có bộ đếm riêng dù dùng cùng manager
                    async def goi_model_gia(client):  # manager có thể gọi lại callback này khi gặp lỗi tạm thời
                        nonlocal lan_thu, so_retry  # đếm lần thử của lượt hiện tại và tổng retry
                        if lan_thu:  # lần thứ hai trở đi mới là retry
                            so_retry += 1  # không đếm callback của người khác thành retry của lượt này
                        lan_thu += 1  # tính cả lần thử đầu tiên
                        return await client.chat.completions.create(messages=[{"role": "user", "content": "Mẫu giả"}], max_tokens=100)  # vẫn chỉ SDKGia được tiêm vào manager
                    begin_request_budget(max_calls=2, seconds=2)  # giới hạn model cho đúng lượt, không dùng ngân sách chung giữa học sinh
                    dau = time.perf_counter()  # thời gian gồm thread queue/retrieval và I/O model giả
                    try:  # đếm lỗi/timeout thay vì để gather giấu chúng
                        async with asyncio.timeout(2):  # giới hạn chờ hữu hạn, không có retry vô tận
                            state = {"question": cau_hoi[(i + vong) % len(cau_hoi)], "top_k": 3}  # mỗi task có dict riêng
                            dau_rag = time.perf_counter()  # mốc tách retrieval khỏi model giả
                            await node(state, deps)  # chạy node thật -> to_thread -> retrieve thật -> BM25/cache
                            truy_xuat.append((time.perf_counter() - dau_rag) * 1000)  # gồm cả thời gian chờ khóa/executor
                            await manager.execute(goi_model_gia)  # callback đếm mọi lần thử và chỉ dùng SDK giả
                        thoi_gian.append((time.perf_counter() - dau) * 1000)  # chỉ mẫu thành công mới có latency
                    except Exception as e:  # lỗi kỹ thuật của tác vụ giả
                        loi.append(type(e).__name__)  # không lưu câu hỏi hay error message có dữ liệu
                try:  # dừng sampler kể cả loop con có lỗi bất ngờ
                    for vong in range(args.rounds):  # chỉ có tối đa số vòng đã giới hạn trước
                        await asyncio.gather(*(mot_luot(i, vong) for i in range(muc)))  # một cohort đồng thời, chờ xong rồi chạy cohort kế tiếp
                finally:  # không để sampler còn chạy sau giai đoạn
                    dung_do.set()  # báo dừng
                    await sampler  # thu hồi task lấy mẫu RAM
                wall = time.perf_counter() - bat_dau  # thời gian thực tế cả giai đoạn
                tong = muc * args.rounds  # tổng request thành phần, không phải HTTP request
                mau_ram = [r for r in ram if r is not None]  # bỏ các mẫu không đo được trên hệ điều hành hiện tại
                hang = {"concurrent_tasks": muc, "requests": tong, "errors": len(loi), "timeouts": loi.count("TimeoutError"), "p50_ms": phan_vi(thoi_gian, 0.5), "p95_ms": phan_vi(thoi_gian, 0.95), "retrieval_p95_ms": phan_vi(truy_xuat, 0.95), "mock_llm_requests": so_lan - so_lan_truoc, "cache_misses": so_miss - so_miss_truoc, "cache_hits": tong - (so_miss - so_miss_truoc), "rss_sample_peak_mib": round(max(mau_ram), 2) if mau_ram else None, "cpu_one_core_percent": round((sum(os.times()[:2]) - cpu_truoc) / wall * 100, 2)}  # các số CPU/RAM thuộc toàn tiến trình test
                bao_cao["stages"].append(hang)  # giữ cả giai đoạn hỏng, không chỉ chọn kết quả đẹp
                print(json.dumps(hang, ensure_ascii=False))  # in số đo, không in tài liệu/chat
                if hang["errors"] or hang["p95_ms"] is None or hang["p95_ms"] > 1500:  # ngưỡng dừng cục bộ, không phải cam kết SLA cho Render
                    bao_cao["stopped_reason"] = "component_error_or_p95_over_1500ms"  # không tăng tải khi giai đoạn trước không ổn định
                    break  # không tiếp tục lên 80 theo thói quen
    finally:  # không giữ client ngay cả khi có lỗi
        await manager.close()  # lifecycle vẫn được kiểm tra
    bao_cao.update({"mock_delay_ms": args.mock_ms, "mock_llm_requests": so_lan, "synthetic_tokens": so_token_gia, "real_token_usage": None, "provider_retries": so_retry})  # token/model giả không thay số liệu LLM thật
    args.out.parent.mkdir(parents=True, exist_ok=True)  # chuẩn bị nơi lưu kết quả
    args.out.write_text(json.dumps(bao_cao, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")  # lưu cả giới hạn phép đo cùng số liệu
    return 1 if bao_cao.get("stopped_reason") else 0  # trả mã lỗi khi phải dừng tải, không báo thành công giả


def main():  # đọc tham số trước khi tạo bất kỳ dữ liệu/task nào
    ap = argparse.ArgumentParser(description="Chỉ thử tải thành phần RAG offline; không gọi LLM/FastAPI thật")  # tên phạm vi hiện ngay trong --help
    ap.add_argument("--rounds", type=int, choices=range(1, 21), default=10)  # giới hạn tối đa 3120 tác vụ tổng hợp
    ap.add_argument("--max-users", type=int, choices=(1, 5, 10, 20, 40, 80), default=80)  # luôn chạy tăng dần tới mức được chọn
    ap.add_argument("--mock-ms", type=int, choices=range(0, 251), default=25)  # độ trễ giả, không thể dùng làm dự đoán tốc độ provider
    ap.add_argument("--cache-mode", choices=("warm", "off"), default="warm")  # warm đo cache lặp, off buộc BM25 chạy cho từng request
    ap.add_argument("--out", type=Path, default=GOC / "toi_uu/cap_nhat_rag/ket_qua_tai_mock.json")  # không ghi vào data/ hoặc file tài khoản thật
    args = ap.parse_args()  # chỉ nhận các tham số an toàn đã giới hạn
    logging.disable(logging.CRITICAL)  # bỏ chi phí in metadata từng request trong benchmark thành phần
    return asyncio.run(chay(args))  # quản lý event loop cho lệnh độc lập


if __name__ == "__main__":  # chỉ chạy khi người dùng gọi script trực tiếp
    raise SystemExit(main())  # chương trình ngoài có thể đọc mã thoát để phát hiện lỗi tải

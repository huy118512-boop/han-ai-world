"""Đo BM25 trước/sau bằng corpus giả, không chạy LLM hoặc toàn FastAPI.
Đầu vào: dữ liệu tái tạo bằng seed, tối đa 10.000 đoạn. Đầu ra: JSON và profile bản mốc.
Chạy: python tests/do_hieu_nang_bm25.py; số đo không phải RAM/độ trễ Render.
"""
import argparse  # giới hạn kích thước và số lần lặp trước khi tạo dữ liệu
import cProfile  # xác định công việc chiếm CPU trong thuật toán mốc
import gc  # dọn đối tượng thử tạm trước khi đo build allocation tiếp theo
import io  # nhận bảng profile thành văn bản
import json  # lưu điều kiện và số đo cùng nhau
import math  # phân vị theo hạng mẫu
import platform  # ghi phiên bản Python/máy chạy
import pstats  # xuất các hàm tốn CPU nhất của bản mốc
import random  # seed cố định để không chọn corpus thuận lợi cho một phiên bản
import statistics  # trung bình thời gian truy vấn
import sys  # import đúng module của gói hiện tại
import time  # đồng hồ đo độ trễ không bị đổi bởi chỉnh giờ máy
import tracemalloc  # đo allocation của bước dựng index riêng, không gọi là toàn bộ RSS
from heapq import nlargest  # so top ứng viên mới với sorted của bản mốc
from pathlib import Path  # xác định gốc và đường dẫn báo cáo

GOC = Path(__file__).resolve().parents[1]  # gốc có bản pipeline cần đo
sys.path.insert(0, str(GOC))  # ưu tiên chính module đang bàn giao
sys.path.insert(0, str(Path(__file__).resolve().parent))  # tìm thuật toán mốc giữ cạnh script
from nap_tai_lieu_rag import BM25Don, chuan_hoa_don_gian, tach_tu_kho, tach_tu_dung_chung  # dùng đúng bộ tách từ và dùng chung chuỗi của backend
from bm25_moc_so_sanh import BM25DonBanDau  # mốc đối chiếu lấy từ file Claude trước tối ưu
from toi_uu.han_perf.theo_doi_bo_nho import deep_size  # chỉ kích thước đối tượng Python và buffer mà getsizeof cung cấp


def phan_vi(ds, ty_le):  # dùng cùng cách nearest-rank với script tải
    xep = sorted(ds)  # không sửa danh sách mẫu gốc
    return round(xep[max(0, math.ceil(len(xep) * ty_le) - 1)], 4)  # đơn vị mili giây, không phải tốc độ LLM


def tao_du_lieu(so_doan, thua):  # sinh corpus có mật độ khác nhau để kiểm tra quyết định cách lưu
    rng = random.Random(12345 + so_doan)  # cùng số đoạn cho cùng dữ liệu qua các lần chạy
    vocab = [f"tu{i}" for i in range(10_000)]  # giới hạn tập từ giả trong trường hợp lặp
    chung = ["ap", "luc", "thi", "cu"] * 3  # thử cả tần suất lớn hơn 1 trong mỗi đoạn
    if thua:  # kho rất ít từ lặp có thể tốn RAM hơn nếu ép lập bảng ngược
        corpus = [chung + [f"rieng{i}_{j}" for j in range(60)] for i in range(so_doan)]  # từ riêng của từng đoạn
        hiem = [[f"rieng{rng.randrange(so_doan)}_{j}" for j in (1, 4, 9)] + ["ngoai_kho"] for _ in range(40)]  # nhiều từ chỉ khớp một đoạn
    else:  # kho đủ từ lặp để bảng ngược có lợi
        corpus = [chung + rng.sample(vocab, 60) for _ in range(so_doan)]  # mỗi đoạn có từ chung và từ hiếm
        hiem = [rng.sample(vocab, 3) + ["ngoai_kho"] for _ in range(40)]  # mô phỏng truy vấn chọn lọc
    queries = hiem + [["ap", "luc", "thi", "cu"] for _ in range(10)]  # có cả truy vấn khớp gần như toàn corpus, không chỉ chọn từ hiếm
    return corpus, queries  # không có thông tin học sinh hoặc tài liệu tâm lý thật


def do_mot_bo(so_doan, thua, so_vong):  # đo hai cách trên cùng corpus/truy vấn
    corpus, queries = tao_du_lieu(so_doan, thua)  # tạo dữ liệu trước đồng hồ dựng/truy vấn
    objects, so_do = {}, {}  # giữ mốc và bản mới để so bằng tuyệt đối
    for ten, lop in (("moc", BM25DonBanDau), ("toi_uu", BM25Don)):  # cả hai chạy cùng quy trình đo
        bat_dau = time.perf_counter()  # không bật tracemalloc khi đo thời gian build
        obj = lop(corpus)  # dựng index từ token list giống nhau
        build_ms = (time.perf_counter() - bat_dau) * 1000  # chỉ thời gian constructor, chưa bao gồm đọc file/tokenize
        kich_thuoc = deep_size(obj, limit=1_000_000)  # đo riêng đối tượng, không cộng corpus bên ngoài
        if kich_thuoc["truncated"]:  # không dùng phép đo bị cắt làm bằng chứng tiết kiệm RAM
            raise RuntimeError("memory_measurement_truncated")  # dừng rõ ràng thay vì báo số đẹp không đầy đủ
        tracemalloc.start()  # bắt đầu một phép đo allocation riêng, không trộn vào thời gian build ở trên
        tam = lop(corpus)  # dựng thêm một bản chỉ để đo allocation của constructor
        _, peak = tracemalloc.get_traced_memory()  # peak chưa gồm corpus đã tồn tại trước phép đo
        tracemalloc.stop()  # tránh overhead ảnh hưởng latency truy vấn
        del tam  # không giữ bản đo allocation trong RAM khi đo query
        gc.collect()  # dọn bản tạm, không gọi gc trong request hay code backend
        objects[ten] = obj  # giữ đúng đối tượng cần so điểm
        so_do[ten] = {"build_ms": round(build_ms, 3), "python_object_bytes": kich_thuoc["python_bytes"], "build_alloc_peak_bytes": peak, "query_ms": [], "rank_ms": []}  # đo riêng cả chọn ứng viên để không mặc định heap luôn nhanh hơn
    for vong in range(so_vong):  # số vòng nhỏ và bị giới hạn bởi CLI
        for query in queries:  # dùng cùng câu hỏi cho cả hai phiên bản
            thu_tu = ("moc", "toi_uu") if vong % 2 == 0 else ("toi_uu", "moc")  # đổi lượt đo trước để giảm thiên lệch do chạy cố định một bản trước
            ket_qua = {}  # điểm của cùng truy vấn
            for ten in thu_tu:  # đo riêng phần tính điểm, không tính thời gian assert
                dau = time.perf_counter()  # mốc query
                ket_qua[ten] = objects[ten].get_scores(query)  # chính hàm mốc/bản mới
                so_do[ten]["query_ms"].append((time.perf_counter() - dau) * 1000)  # ms cho một query
            if ket_qua["moc"] != ket_qua["toi_uu"]:  # đổi điểm có thể đổi kết quả RAG, phải phát hiện
                raise RuntimeError("bm25_scores_changed")  # không đổi ngưỡng sai số để che hồi quy
            diem_cu, diem_moi = ket_qua["moc"], ket_qua["toi_uu"]  # tránh tra thêm dict báo cáo trong mỗi lần so điểm
            dau = time.perf_counter()  # mốc riêng của sorted, không gộp vào get_scores
            cu = sorted(range(len(corpus)), key=lambda i: diem_cu[i], reverse=True)[:15]  # top 15 giống cách cũ
            so_do["moc"]["rank_ms"].append((time.perf_counter() - dau) * 1000)  # ms cho chọn top bằng sorted
            dau = time.perf_counter()  # mốc riêng của heap
            moi = nlargest(15, range(len(corpus)), key=lambda i: diem_moi[i])  # thử top 15 bằng heap, không khẳng định trước là tốt hơn
            so_do["toi_uu"]["rank_ms"].append((time.perf_counter() - dau) * 1000)  # số này giúp quyết định có giữ thay đổi heap không
            if cu != moi:  # cả trường hợp điểm bằng nhau phải giữ thứ tự
                raise RuntimeError("candidate_order_changed")  # dừng trước khi báo cải thiện hiệu năng
    for ten, ds in so_do.items():  # tóm tắt mẫu thay vì lưu hàng trăm số thô không cần thiết
        samples = ds.pop("query_ms")  # dùng xong thì bỏ list latency khỏi báo cáo gọn
        ranks = ds.pop("rank_ms")  # mẫu chọn ứng viên đo độc lập
        ds.update({"query_p50_ms": phan_vi(samples, 0.5), "query_p95_ms": phan_vi(samples, 0.95), "query_mean_ms": round(statistics.mean(samples), 4)})  # p95 phản ánh cả truy vấn từ chung chậm hơn
        ds.update({"rank_p50_ms": phan_vi(ranks, 0.5), "rank_mean_ms": round(statistics.mean(ranks), 4)})  # không lấy chi phí tính điểm che đi hồi quy bước sắp xếp
    row = {"documents": so_doan, "pattern": "thua" if thua else "lap", "queries_per_round": len(queries), "rounds": so_vong, "scores_equal": True, "top_15_equal": True, "distinct_terms": len(objects["moc"].idf), "word_document_pairs": sum(len(tf) for tf in objects["moc"].tf), "optimized_layout": "bang_nguoc" if objects["toi_uu"].dung_bang_nguoc else "quet_tung_doan", "production_ranking": "sorted", "rank_comparison": "moc_sorted_vs_heap_trial_not_applied", "measurements": so_do}  # heap chỉ là thử nghiệm so sánh, production giữ sorted vì lợi ích không ổn định
    return row, objects["moc"], queries  # giữ bản mốc cuối để profile đúng cùng phép thử


def do_snapshot_co_tap_tu():  # đo thêm các chuỗi/tập từ thật của bước chuẩn hóa, tránh chỉ đo BM25 riêng rồi suy ra RAM toàn RAG
    rng = random.Random(12)  # cùng dữ liệu qua mọi lần chạy
    vocab = [f"term{i}" for i in range(1000)]  # bộ từ đủ lặp để kiểm tra dùng chung chuỗi
    chunks = [{"noi_dung": "alpha beta gamma delta " * 3 + " ".join(rng.sample(vocab, 60)) + f" item{i:04}"} for i in range(2000)]  # văn bản giả, bộ tách từ sẽ tạo chuỗi Python mới như khi đọc JSONL
    dau = time.perf_counter()  # bắt đầu cả chuẩn hóa lẫn dựng snapshot cũ
    cu_token = [tach_tu_kho(chuan_hoa_don_gian, c["noi_dung"]) for c in chunks]  # đường tách từ trước tối ưu
    cu_bm25, cu_tap = BM25DonBanDau(cu_token), [set(t) for t in cu_token]  # hai nơi cùng giữ token, phải đo gộp không cộng trùng
    cu_ms = (time.perf_counter() - dau) * 1000  # chưa có đọc PDF, Chroma hay LLM
    dau = time.perf_counter()  # đo cùng ranh giới ở bản mới
    moi_token = tach_tu_dung_chung(chunks, chuan_hoa_don_gian)  # chính hàm production, không viết lại việc gộp chuỗi trong benchmark
    moi_bm25, moi_tap = BM25Don(moi_token), [set(t) for t in moi_token]  # giữ đúng cả BM25 và tập kiểm tra độ phủ
    moi_ms = (time.perf_counter() - dau) * 1000  # chi phí nạp một lần, không tính như latency chat
    if cu_token != moi_token or cu_tap != moi_tap:  # dùng chung đối tượng chỉ được đổi cách lưu, không đổi từ
        raise RuntimeError("normalized_tokens_changed")  # dừng thay vì báo tiết kiệm RAM do đã bỏ dữ liệu
    for q in (["alpha", "beta"], ["term1", "term3"], ["ngoai_kho"], ["alpha", "alpha"], []):  # cả từ lặp và không khớp
        if cu_bm25.get_scores(q) != moi_bm25.get_scores(q):  # điểm phải giữ bằng tuyệt đối
            raise RuntimeError("pooled_snapshot_scores_changed")  # không đánh đổi recall/điểm để giảm RAM
    cu_size = deep_size([cu_bm25, cu_tap], limit=1_000_000)  # cùng ranh giới snapshot, tính mỗi chuỗi một lần nếu đang được chia sẻ
    moi_size = deep_size([moi_bm25, moi_tap], limit=1_000_000)  # không tính chuỗi đã bỏ khỏi BM25 nhưng còn bị giữ trong tập từ như thể đã được giải phóng
    if cu_size["truncated"] or moi_size["truncated"]:  # dữ liệu bị cắt không đủ để kết luận
        raise RuntimeError("snapshot_memory_measurement_truncated")  # giữ báo cáo trung thực
    return {"documents": len(chunks), "tokens_sets_scores_equal": True, "moc_joint_python_bytes": cu_size["python_bytes"], "toi_uu_joint_python_bytes": moi_size["python_bytes"], "moc_prepare_ms": round(cu_ms, 3), "toi_uu_prepare_ms": round(moi_ms, 3), "scope": "bm25_plus_coverage_sets_excludes_texts_chroma_llm"}  # đây không phải RSS toàn tiến trình hay tổng RAM Render


def main():  # CLI chỉ đo CPU/RAM cục bộ, không có tham số URL/API key
    ap = argparse.ArgumentParser(description="Đo BM25 giả trước/sau, không gọi LLM")  # nêu rõ phạm vi ngay trong --help
    ap.add_argument("--max-docs", type=int, choices=(2000, 10000), default=10000)  # không tự tạo corpus vô hạn gây đầy RAM
    ap.add_argument("--rounds", type=int, choices=range(1, 6), default=3)  # chặn benchmark chạy quá lâu do nhập nhầm
    ap.add_argument("--out", type=Path, default=GOC / "toi_uu/cap_nhat_rag/ket_qua_bm25.json")  # file số đo đi cùng mã nguồn
    a = ap.parse_args()  # đọc trước khi cấp phát corpus
    rows = []  # giữ tất cả điều kiện, kể cả khi kho thưa không giảm đáng kể bộ nhớ
    for so_doan, thua in ((3, True), (256, True), (2000, False), (10000, False)):  # bao gồm kho rất nhỏ, thưa và dày
        if so_doan > a.max_docs:  # người chạy có thể chọn bài nhanh 2.000 đoạn
            continue  # không cấp dữ liệu ở mức ngoài yêu cầu
        row, moc, queries = do_mot_bo(so_doan, thua, a.rounds)  # so đúng hai phiên bản cùng đầu vào
        rows.append(row)  # không bỏ trường hợp ít cải thiện
        print(json.dumps(row, ensure_ascii=False))  # chỉ số tổng hợp, không có nội dung chat thật
    profile = cProfile.Profile()  # phân tích riêng lần chạy mốc, không dùng số này làm latency không profile
    profile.enable()  # bắt đầu ghi CPU call
    for query in queries:  # dùng bộ câu hỏi của mức cuối đã chạy
        moc.get_scores(query)  # xác định dict.get/quét corpus đang chiếm CPU bao nhiêu
    profile.disable()  # dừng trước khi in/ghi file
    stream = io.StringIO()  # lấy bảng dưới dạng văn bản dễ đọc
    pstats.Stats(profile, stream=stream).strip_dirs().sort_stats("tottime").print_stats(8)  # chỉ tám dòng đầu, không tạo log quá lớn
    a.out.parent.mkdir(parents=True, exist_ok=True)  # chuẩn bị nơi lưu báo cáo
    snapshot = do_snapshot_co_tap_tu()  # kiểm tra thêm phần RAM token thực sự giữ chung với tập từ
    report = {"scope": "synthetic_bm25_only_not_render_not_llm", "python": platform.python_version(), "platform": platform.system(), "rows": rows, "snapshot_with_token_pool": snapshot}  # giới hạn phép đo luôn nằm cạnh số liệu
    a.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")  # JSON không chèn comment sai định dạng
    a.out.with_name("profile_bm25_moc.txt").write_text(stream.getvalue(), encoding="utf-8")  # profile có thể đối chiếu lại nguyên nhân CPU
    return 0  # chỉ báo thành công sau khi điểm, thứ tự và phép ghi đều đã kiểm tra


if __name__ == "__main__":  # chỉ chạy benchmark khi người dùng gọi trực tiếp
    raise SystemExit(main())  # trả mã lỗi nếu benchmark phát hiện thay đổi chất lượng thuật toán

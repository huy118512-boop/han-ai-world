# SƠ ĐỒ HOẠT ĐỘNG:
# CSV khảo sát + file sự kiện cảm xúc/cảnh báo
#                 |
#                 v
# Đọc và làm sạch dữ liệu -> Ghép cột/tài khoản -> Thống kê, phân nhóm nguyên nhân
#                 |
#                 v
# Kiểm định stress trước/sau (paired t-test) hoặc tổng hợp sự kiện
#                 |
#                 v
# Xuất kết quả thống kê / CSV đã ẩn danh cho quản trị viên
#
from __future__ import annotations  # khai báo kiểu dữ liệu để code dễ kiểm tra hơn

import csv  # đọc và ghi file CSV
import hashlib  # băm mã định danh để ẩn danh
import io  # tạo vùng đệm dữ liệu trong bộ nhớ
import json  # đọc và ghi dữ liệu JSON
import math  # thực hiện phép tính toán học
import os  # đọc cấu hình từ biến môi trường
import re  # tìm và chuẩn hóa chuỗi bằng biểu thức chính quy
import unicodedata  # xử lý dấu và ký tự Unicode
from collections import Counter, defaultdict  # đếm số lượng và tạo nhóm dữ liệu
from pathlib import Path  # xử lý đường dẫn file
from typing import Any, Iterable  # khai báo kiểu dữ liệu dùng trong hàm

try:  # thử nạp thư viện thống kê SciPy
    from scipy import stats as scipy_stats  # dùng hàm thống kê của SciPy nếu cài được
except Exception:  # pragma: no cover - runtime fallback when scipy is absent
    scipy_stats = None  # đánh dấu không có SciPy để xử lý ở nhánh dự phòng


DATASET_ALIASES = {  # bảng tên cột thay thế để đọc được nhiều mẫu CSV
    "student_id": ("student_id", "user_id", "username", "student", "ma_hoc_sinh", "id"),  # nhận diện cột mã học sinh dù tên cột khác nhau
    "stress_pre": ("stress_pre", "pre_stress", "before_stress", "stress_before", "truoc", "stress_truoc"),  # nhận diện điểm stress trước can thiệp
    "stress_post": ("stress_post", "post_stress", "after_stress", "stress_after", "sau", "stress_sau"),  # nhận diện điểm stress sau can thiệp
    "pressure_cause": ("pressure_cause", "cause", "pressure", "nguyen_nhan", "ly_do_ap_luc", "ap_luc"),  # nhận diện cột nguyên nhân áp lực
}  # kết thúc bảng tên cột

PRESSURE_GROUPS = (  # khai báo các nhóm nguyên nhân áp lực sẽ phân loại
    (  # bắt đầu nhóm thi cử
        "exam",  # mã nội bộ của nhóm áp lực thi cử
        "Thi cử / kiểm tra",  # tên nhóm hiển thị bằng tiếng Việt
        ("thi", "thi cu", "kiem tra", "de thi", "thi hoc ky", "thi giua ky", "on thi", "diem thi", "thi dau"),  # các từ khóa thường gặp về thi cử
    ),  # kết thúc nhóm thi cử
    (  # bắt đầu nhóm bài tập
        "homework",  # mã nội bộ của nhóm bài tập
        "Bài tập / deadline",  # tên nhóm bài tập và deadline
        ("bai tap", "bai ve nha", "bai nop", "deadline", "assignment", "homework", "bai vở", "bai vo", "bai nhieu"),  # các cách diễn đạt về bài tập, hạn nộp
    ),  # kết thúc nhóm bài tập
    (  # bắt đầu nhóm thiếu ngủ
        "sleep",  # mã nội bộ của nhóm thiếu ngủ
        "Thiếu ngủ",  # tên nhóm thiếu ngủ
        ("thieu ngu", "mat ngu", "ngu it", "thuc khuya", "giac ngu", "ngủ", "ngu", "thieu giac"),  # các từ khóa liên quan đến giấc ngủ
    ),  # kết thúc nhóm thiếu ngủ
    (  # bắt đầu nhóm gia đình
        "family",  # mã nội bộ của nhóm gia đình
        "Áp lực gia đình",  # tên nhóm áp lực gia đình
        ("gia dinh", "bo me", "cha me", "phu huynh", "ba me", "me ba", "ky vong cua gia dinh"),  # các cách gọi về gia đình và kỳ vọng
    ),  # kết thúc nhóm gia đình
    (  # bắt đầu nhóm bạn bè
        "peer",  # mã nội bộ của nhóm quan hệ bạn bè
        "Bạn bè / quan hệ",  # tên nhóm bạn bè và quan hệ
        ("ban be", "mau thuan", "quan he", "chia tay", "ban trai", "ban gai", "crush", "bi xa lanh"),  # các từ khóa về mâu thuẫn và quan hệ
    ),  # kết thúc nhóm bạn bè
    (  # bắt đầu nhóm tài chính
        "finance",  # mã nội bộ của nhóm tài chính
        "Tài chính",  # tên nhóm áp lực tài chính
        ("tai chinh", "hoc phi", "tien", "no", "chi phi", "kinh te"),  # các từ khóa về tiền bạc và chi phí
    ),  # kết thúc nhóm tài chính
    (  # bắt đầu nhóm thời gian
        "time",  # mã nội bộ của nhóm quá tải thời gian
        "Quá tải thời gian",  # tên nhóm thiếu thời gian
        ("qua tai", "khong kip", "thieu thoi gian", "lich hoc", "lich day", "viec nhieu", "qua nhieu viec"),  # các từ khóa về lịch học và quá tải
    ),  # kết thúc nhóm thời gian
)  # kết thúc toàn bộ danh sách nhóm


def _norm(value: Any) -> str:  # chuẩn hóa chuỗi để so sánh từ khóa ổn định hơn
    text = unicodedata.normalize("NFKD", str(value or ""))  # đổi giá trị bất kỳ thành chuỗi và chuẩn hóa Unicode
    text = "".join(ch for ch in text if not unicodedata.combining(ch))  # bỏ dấu kết hợp để dễ khớp tiếng Việt có dấu/không dấu
    text = text.lower().strip()  # đưa về chữ thường và bỏ khoảng trắng hai đầu
    text = re.sub(r"\s+", " ", text)  # gộp nhiều khoảng trắng thành một dấu cách
    return text  # trả về chuỗi đã chuẩn hóa


def _clean(value: Any, max_chars: int = 240) -> str:  # làm sạch dữ liệu văn bản và giới hạn độ dài
    text = re.sub(r"\s+", " ", str(value or "").strip())  # bỏ khoảng trắng thừa ở đầu/cuối và giữa câu
    return text[:max_chars]  # cắt chuỗi theo số ký tự tối đa


def _pick(row: dict[str, Any], aliases: Iterable[str]) -> Any:  # lấy giá trị từ cột có thể mang nhiều tên khác nhau
    lower = {str(k).strip().lower(): v for k, v in row.items()}  # chuẩn hóa tên cột | Lý do: hỗ trợ nhiều kiểu viết, không phụ thuộc chữ hoa/thường
    for alias in aliases:  # thử lần lượt các tên cột dự phòng
        if alias in lower and str(lower[alias]).strip() != "":  # chỉ nhận cột tồn tại và có dữ liệu
            return lower[alias]  # trả về giá trị tìm được
    return ""  # không có cột phù hợp thì trả chuỗi rỗng


def _float_or_none(value: Any) -> float | None:  # đổi dữ liệu điểm số sang số thực, lỗi thì để trống
    try:  # bắt lỗi dữ liệu nhập không hợp lệ
        if value is None or str(value).strip() == "":  # bỏ qua ô rỗng hoặc giá trị None
            return None  # trả None nếu không có điểm
        value = float(str(value).replace(",", ".").strip())  # đổi dấu phẩy thập phân thành dấu chấm rồi ép kiểu số
        if not math.isfinite(value):  # kiểm tra số có phải giá trị hữu hạn không
            return None  # loại NaN hoặc vô cực vì không dùng được để thống kê
        return value  # trả về điểm số hợp lệ
    except Exception:  # không để một ô sai làm dừng cả quá trình đọc
        return None  # đánh dấu dữ liệu lỗi bằng None


def load_stress_dataset(path: Path) -> list[dict[str, Any]]:  # đọc dữ liệu stress từ file CSV thành danh sách bản ghi
    if not path.exists():  # kiểm tra file có tồn tại trước khi mở
        return []  # không có file thì trả danh sách rỗng
    rows: list[dict[str, Any]] = []  # tạo nơi chứa các dòng dữ liệu đã làm sạch
    with path.open("r", encoding="utf-8-sig", newline="") as fh:  # mở CSV, đọc được file UTF-8 có BOM | Lý do: tránh lỗi ký tự đầu cột, không tự tách CSV bằng split vì dễ sai dấu phẩy trong ô
        reader = csv.DictReader(fh)  # đọc từng dòng theo tên cột thay vì vị trí cột
        for raw in reader:  # duyệt từng bản ghi trong file
            if not isinstance(raw, dict):  # chỉ xử lý bản ghi dạng từ điển
                continue  # bỏ qua dòng sai định dạng
            student_id = _clean(_pick(raw, DATASET_ALIASES["student_id"]), 160)  # lấy và làm sạch mã học sinh
            pre = _float_or_none(_pick(raw, DATASET_ALIASES["stress_pre"]))  # đọc điểm stress trước và chuyển thành số
            post = _float_or_none(_pick(raw, DATASET_ALIASES["stress_post"]))  # đọc điểm stress sau và chuyển thành số
            cause = _clean(_pick(raw, DATASET_ALIASES["pressure_cause"]), 240)  # lấy nguyên nhân áp lực và giới hạn độ dài
            rows.append({  # thêm bản ghi đã chuẩn hóa vào danh sách
                "student_id": student_id,  # lưu mã học sinh
                "stress_pre": pre,  # lưu điểm stress trước
                "stress_post": post,  # lưu điểm stress sau
                "pressure_cause": cause,  # lưu nguyên nhân áp lực
            })  # kết thúc bản ghi vừa thêm
    return rows  # trả về toàn bộ dữ liệu CSV đã đọc


def paired_t_test(dataset_path: Path, expected_n: int = 80) -> dict[str, Any]:  # tính paired t-test để so sánh stress trước và sau trên cùng học sinh
    rows = load_stress_dataset(dataset_path)  # nạp dữ liệu đã chuẩn hóa từ CSV
    pairs = [r for r in rows if r["stress_pre"] is not None and r["stress_post"] is not None]  # chỉ giữ học sinh có đủ cả điểm trước và sau
    n = len(pairs)  # đếm số cặp dữ liệu hợp lệ
    result: dict[str, Any] = {  # tạo kết quả mặc định, kể cả khi chưa đủ dữ liệu
        "ok": True,  # đánh dấu hàm đã chạy được
        "status": "ok" if n >= 2 else "insufficient_data",  # báo đủ mẫu tối thiểu hai cặp hay chưa
        "dataset_path": str(dataset_path),  # ghi lại đường dẫn bộ dữ liệu đã dùng
        "n": n,  # ghi số cặp dữ liệu thực tế
        "expected_n": int(expected_n),  # ghi số mẫu mục tiêu do bên gọi truyền vào
        "complete_target": n >= expected_n,  # đánh dấu đã đạt số mẫu mục tiêu hay chưa
        "mean_pre": None,  # chừa chỗ cho điểm trung bình trước
        "mean_post": None,  # chừa chỗ cho điểm trung bình sau
        "mean_change": None,  # chừa chỗ cho mức thay đổi trung bình
        "t_stat": None,  # chừa chỗ cho thống kê t
        "df": None,  # chừa chỗ cho bậc tự do
        "p_value": None,  # chừa chỗ cho p-value
        "cohens_dz": None,  # chừa chỗ cho kích thước ảnh hưởng Cohen dz
        "ci95_low": None,  # chừa chỗ cho cận dưới khoảng tin cậy 95%
        "ci95_high": None,  # chừa chỗ cho cận trên khoảng tin cậy 95%
        "direction": None,  # chừa chỗ cho chiều hướng thay đổi
        "interpretation": "Chưa đủ dữ liệu ghép cặp để thực hiện paired t-test.",  # thông báo mặc định khi chưa đủ cặp dữ liệu
        "note": "Không tự tạo số liệu. Kết quả chỉ dùng dữ liệu có trong CSV.",  # ghi rõ không tự tạo số liệu ngoài CSV
    }  # kết thúc cấu trúc kết quả ban đầu
    if n < 2:  # kiểm tra số cặp có ít hơn hai hay không
        if n == 1:  # xử lý riêng trường hợp chỉ có đúng một cặp
            result["mean_pre"] = pairs[0]["stress_pre"]  # vẫn trả lại điểm trước nếu chỉ có một cặp
            result["mean_post"] = pairs[0]["stress_post"]  # vẫn trả lại điểm sau nếu chỉ có một cặp
        return result  # dừng vì chưa đủ dữ liệu để kiểm định
    if scipy_stats is None:  # kiểm tra thư viện SciPy có sẵn không
        result["status"] = "dependency_missing"  # báo thiếu thư viện thay vì tự tính sai
        result["interpretation"] = "Môi trường chưa có scipy nên chưa thể tính paired t-test chính xác."  # ghi lý do chưa thể chạy kiểm định
        return result  # trả kết quả trạng thái thiếu phụ thuộc

    pre = [float(r["stress_pre"]) for r in pairs]  # tạo danh sách điểm stress trước của các cặp hợp lệ
    post = [float(r["stress_post"]) for r in pairs]  # tạo danh sách điểm stress sau tương ứng
    change = [b - a for a, b in zip(pre, post)]  # tính thay đổi từng người: sau trừ trước
    mean_pre = sum(pre) / n  # tính điểm trung bình trước can thiệp
    mean_post = sum(post) / n  # tính điểm trung bình sau can thiệp
    mean_change = sum(change) / n  # tính mức thay đổi trung bình toàn mẫu
    sd_change = math.sqrt(sum((x - mean_change) ** 2 for x in change) / (n - 1)) if n > 1 else 0.0  # tính độ lệch chuẩn mẫu của mức thay đổi

    statistic = scipy_stats.ttest_rel(post, pre, nan_policy="omit")  # chạy kiểm định t ghép cặp | Lý do: so sánh cùng học sinh ở hai thời điểm, không dùng kiểm định hai nhóm độc lập vì hai lần đo có liên hệ
    t_stat = float(statistic.statistic)  # lấy giá trị thống kê t từ kết quả kiểm định
    p_value = float(statistic.pvalue)  # lấy p-value để đánh giá ý nghĩa thống kê
    df = n - 1  # bậc tự do bằng số cặp trừ một
    cohens_dz = mean_change / sd_change if sd_change > 0 else None  # tính Cohen dz để mô tả độ lớn ảnh hưởng

    sem = sd_change / math.sqrt(n) if sd_change > 0 else 0.0  # tính sai số chuẩn của mức thay đổi trung bình
    t_crit = float(scipy_stats.t.ppf(0.975, df)) if df > 0 else float("nan")  # lấy ngưỡng t cho khoảng tin cậy hai phía 95%
    ci_low = mean_change - t_crit * sem if math.isfinite(t_crit) else None  # tính cận dưới của khoảng tin cậy 95%
    ci_high = mean_change + t_crit * sem if math.isfinite(t_crit) else None  # tính cận trên của khoảng tin cậy 95%

    direction = "decrease" if mean_change < 0 else "increase" if mean_change > 0 else "no_change"  # xác định stress giảm, tăng hay không đổi
    if p_value < 0.05:  # kiểm tra p-value có nhỏ hơn ngưỡng 0,05 không
        if direction == "decrease":  # xét trường hợp điểm stress giảm
            interpretation = "Mức stress sau 2 tuần thấp hơn trước 2 tuần và khác biệt có ý nghĩa thống kê trong mẫu."  # diễn giải kết quả giảm có ý nghĩa thống kê trong mẫu
        elif direction == "increase":  # xét trường hợp điểm stress tăng
            interpretation = "Mức stress sau 2 tuần cao hơn trước 2 tuần và khác biệt có ý nghĩa thống kê trong mẫu."  # diễn giải kết quả tăng có ý nghĩa thống kê trong mẫu
        else:  # xử lý trường hợp còn lại
            interpretation = "Có khác biệt có ý nghĩa thống kê, nhưng mức trung bình trước/sau gần như bằng nhau."  # diễn giải trường hợp trung bình gần như bằng nhau
    else:  # xử lý khi p-value không đạt ngưỡng 0,05
        interpretation = "Chưa ghi nhận khác biệt có ý nghĩa thống kê ở mức α = 0,05 trong mẫu này."  # không kết luận có khác biệt rõ về mặt thống kê

    result.update({  # cập nhật các chỉ số tính được vào kết quả
        "n": n,  # ghi số cặp hợp lệ
        "mean_pre": mean_pre,  # ghi điểm trung bình trước
        "mean_post": mean_post,  # ghi điểm trung bình sau
        "mean_change": mean_change,  # ghi thay đổi trung bình
        "t_stat": t_stat,  # ghi thống kê t
        "df": df,  # ghi bậc tự do
        "p_value": p_value,  # ghi p-value
        "cohens_dz": cohens_dz,  # ghi kích thước ảnh hưởng
        "ci95_low": ci_low,  # ghi cận dưới khoảng tin cậy
        "ci95_high": ci_high,  # ghi cận trên khoảng tin cậy
        "direction": direction,  # ghi chiều hướng thay đổi
        "interpretation": interpretation,  # ghi câu diễn giải kết quả
    })  # kết thúc phần cập nhật kết quả
    return result  # trả toàn bộ kết quả kiểm định


def _keyword_present(normalized_text: str, keyword: str) -> bool:  # kiểm tra văn bản có chứa một từ khóa độc lập hay không
    key = _norm(keyword)  # chuẩn hóa từ khóa giống cách chuẩn hóa nội dung
    if not key:  # bỏ qua từ khóa rỗng
        return False  # từ khóa rỗng không thể khớp
    # Match theo ranh giới từ để "thi" không ăn nhầm vào "thiếu",
    # "ngu" không ăn nhầm vào các từ dài hơn, nhưng vẫn bắt được cụm nhiều từ.
    return re.search(rf"(?<![a-z0-9]){re.escape(key)}(?![a-z0-9])", normalized_text) is not None  # dò theo ranh giới từ | Lý do: tránh "thi" khớp nhầm "thiếu", không dùng so chuỗi con đơn giản vì dễ báo nhầm


def classify_pressure(text: Any) -> tuple[str, str]:  # phân loại nguyên nhân bằng bộ từ khóa khai báo sẵn | Lý do: dễ kiểm soát và giải thích, không dùng mô hình AI vì kết quả từ khóa rõ ràng hơn nhưng không hiểu ngữ cảnh sâu
    normalized = _norm(text)  # chuẩn hóa nội dung trước khi dò từ khóa
    if not normalized:  # kiểm tra nội dung có rỗng không
        return "other", "Khác / chưa xác định"  # nội dung rỗng thì xếp vào nhóm chưa xác định
    for key, label, keywords in PRESSURE_GROUPS:  # duyệt từng nhóm và bộ từ khóa đã khai báo
        if any(_keyword_present(normalized, keyword) for keyword in keywords):  # kiểm tra có ít nhất một từ khóa trong nhóm xuất hiện không
            return key, label  # trả về mã nhóm và tên nhóm khi tìm thấy
    return "other", "Khác / chưa xác định"  # không khớp nhóm nào thì xếp Khác


def _read_jsonl(path: Path, limit: int = 5000) -> list[dict[str, Any]]:  # đọc file JSONL, mỗi dòng là một JSON riêng
    if not path.exists():  # kiểm tra file có tồn tại không
        return []  # file không tồn tại thì trả danh sách rỗng
    items: list[dict[str, Any]] = []  # tạo danh sách chứa các bản ghi đọc được
    for line in path.read_text(encoding="utf-8").splitlines()[-limit:]:  # chỉ đọc số dòng cuối theo giới hạn | Lý do: tránh nạp toàn bộ file lịch sử lớn vào RAM
        try:  # bắt lỗi từng dòng để dòng hỏng không làm dừng cả file
            obj = json.loads(line)  # chuyển dòng JSON thành đối tượng Python
            if isinstance(obj, dict):  # chỉ nhận dữ liệu JSON ở dạng từ điển
                items.append(obj)  # thêm bản ghi hợp lệ vào danh sách
        except Exception:  # bỏ qua dòng JSON lỗi
            continue  # tiếp tục đọc dòng kế tiếp
    return items  # trả về các bản ghi đọc thành công


def _pressure_from_dataset(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:  # thống kê nguyên nhân áp lực từ dữ liệu CSV khảo sát
    labeled = [r for r in rows if r.get("pressure_cause")]  # chỉ giữ dòng có khai báo nguyên nhân áp lực
    if not labeled:  # kiểm tra có dữ liệu đã gắn nhãn không
        return []  # không có thì trả danh sách rỗng
    grouped: dict[str, set[str]] = defaultdict(set)  # tạo nhóm tập hợp mã học sinh theo nguyên nhân
    counts = Counter()  # bộ đếm số lượt thuộc từng nhóm nguyên nhân
    for idx, row in enumerate(labeled):  # duyệt các dòng đã có nguyên nhân
        key, label = classify_pressure(row.get("pressure_cause"))  # phân loại nguyên nhân của dòng hiện tại
        counts[key] += 1  # tăng số lượt của nhóm tương ứng
        identity = _clean(row.get("student_id"), 160) or f"row-{idx+1}"  # dùng mã học sinh; thiếu mã thì gắn mã dòng tạm
        grouped[key].add(identity)  # ghi nhận học sinh vào tập hợp để không đếm trùng trong nhóm
    total = len(labeled)  # đếm tổng số dòng có nguyên nhân
    label_lookup = {key: label for key, label, _ in PRESSURE_GROUPS}  # tạo bảng đổi mã nhóm thành tên tiếng Việt
    label_lookup["other"] = "Khác / chưa xác định"  # bổ sung nhãn cho nhóm chưa xác định
    items = []  # tạo danh sách kết quả thống kê
    for key, count in counts.most_common():  # xếp nhóm theo số lượt từ cao xuống thấp
        items.append({  # thêm thông tin thống kê của nhóm hiện tại
            "key": key,  # lưu mã nhóm
            "label": label_lookup.get(key, key),  # lưu tên hiển thị của nhóm
            "count": int(count),  # lưu số lượt xuất hiện
            "student_count": len(grouped[key]),  # đếm mã học sinh riêng; thiếu mã thì dùng mã dòng tạm
            "percentage": round(count * 100 / total, 1) if total else 0,  # tính tỷ lệ phần trăm trên tổng số dòng
            "source": "stress_dataset",  # ghi nguồn dữ liệu là CSV khảo sát
        })  # kết thúc thông tin nhóm
    return items  # trả danh sách các nhóm đã thống kê


def _pressure_from_alerts(alert_file: Path) -> list[dict[str, Any]]:  # thống kê nguyên nhân áp lực dựa trên nội dung cảnh báo
    alerts = _read_jsonl(alert_file, limit=5000)  # đọc tối đa 5000 cảnh báo gần nhất
    counts: Counter[str] = Counter()  # tạo bộ đếm theo nhóm nguyên nhân
    for item in alerts:  # duyệt từng cảnh báo
        text = item.get("message_excerpt") or item.get("message") or item.get("note") or ""  # lấy đoạn tin nhắn hoặc ghi chú có sẵn
        key, _label = classify_pressure(text)  # phân loại nội dung cảnh báo thành nhóm áp lực
        counts[key] += 1  # tăng số cảnh báo của nhóm đó
    total = sum(counts.values())  # tính tổng số cảnh báo đã phân loại
    if total == 0:  # kiểm tra có cảnh báo nào không
        return []  # không có dữ liệu thì trả danh sách rỗng
    label_lookup = {key: label for key, label, _ in PRESSURE_GROUPS}  # tạo bảng tên nhóm bằng tiếng Việt
    label_lookup["other"] = "Khác / chưa xác định"  # thêm nhãn cho nhóm chưa xác định
    return [  # tạo danh sách kết quả theo từng nhóm
        {  # bắt đầu một bản ghi kết quả nhóm
            "key": key,  # lưu mã nhóm
            "label": label_lookup.get(key, key),  # lưu tên nhóm
            "count": int(count),  # lưu số cảnh báo thuộc nhóm
            "student_count": None,  # không xác định số học sinh vì dữ liệu cảnh báo không đủ
            "percentage": round(count * 100 / total, 1),  # tính tỷ lệ cảnh báo trong tổng số cảnh báo
            "source": "alerts",  # ghi rõ nguồn dữ liệu là cảnh báo
        }  # kết thúc bản ghi nhóm
        for key, count in counts.most_common()  # xếp các nhóm theo số cảnh báo giảm dần
    ]  # trả danh sách nhóm rút ra từ cảnh báo


def pressure_clusters(dataset_path: Path, alert_file: Path) -> dict[str, Any]:  # tạo thống kê nhóm nguyên nhân áp lực, ưu tiên CSV rồi mới dùng cảnh báo
    rows = load_stress_dataset(dataset_path)  # đọc bộ dữ liệu khảo sát
    items = _pressure_from_dataset(rows)  # thử thống kê từ cột nguyên nhân trong CSV
    source = "stress_dataset"  # mặc định ghi nguồn là bộ dữ liệu khảo sát
    if not items:  # chỉ chuyển nguồn dự phòng khi CSV không có nhóm nào
        items = _pressure_from_alerts(alert_file)  # lấy dữ liệu thay thế từ file cảnh báo
        source = "alerts"  # cập nhật nguồn thành cảnh báo
    total = sum(int(item.get("count") or 0) for item in items)  # cộng tổng số lượt trong các nhóm
    return {  # trả về trạng thái và dữ liệu thống kê
        "ok": True,  # đánh dấu hàm xử lý thành công
        "status": "ok" if items else "no_data",  # báo có dữ liệu hay không
        "source": source,  # ghi nguồn dùng để tính thống kê
        "total": total,  # ghi tổng số lượt
        "items": items,  # đưa danh sách nhóm vào kết quả
        "note": (  # bắt đầu ghi chú giải thích nguồn dữ liệu
            "Tỷ trọng lấy từ cột pressure_cause trong CSV."  # nêu CSV là nguồn chính
            if source == "stress_dataset"  # chỉ dùng câu giải thích này khi nguồn là CSV
            else "Chưa có pressure_cause trong CSV; tạm nhóm từ message_excerpt của cảnh báo. Tỷ trọng này là tỷ trọng cảnh báo, không phải tỷ lệ học sinh."  # nêu rõ dữ liệu dự phòng từ cảnh báo không đại diện tỷ lệ học sinh
        ),  # kết thúc ghi chú
    }  # kết thúc kết quả trả về


def _anon_id(raw_id: Any, salt: str) -> str:  # tạo mã ẩn danh từ mã học sinh và chuỗi salt
    value = _clean(raw_id, 160) or "unknown"  # làm sạch mã; thiếu thì dùng giá trị mặc định
    digest = hashlib.sha256(f"{salt}|{value}".encode("utf-8")).hexdigest()[:12]  # tạo mã thay thế bằng SHA-256 | Lý do: không xuất mã gốc trực tiếp; đây là mã giả danh, không phải bảo đảm ẩn danh tuyệt đối
    return f"anon-{digest}"  # thêm tiền tố anon để dễ nhận biết mã đã ẩn danh


def _event_aggregates(emotion_events_file: Path) -> dict[str, dict[str, Any]]:  # gộp số liệu sự kiện cảm xúc theo từng tài khoản
    out: dict[str, dict[str, Any]] = defaultdict(lambda: {  # tạo bộ chứa tự khởi tạo khi gặp người dùng mới
        "emotion_events": 0,  # khởi tạo số lượt sự kiện cảm xúc
        "stress_high_events": 0,  # khởi tạo số lượt cảm xúc mức cao
        "urgent_emotion_events": 0,  # khởi tạo số lượt sự kiện khẩn cấp
        "positive_emotion_events": 0,  # khởi tạo số lượt cảm xúc tích cực
        "latest_emotion": "",  # khởi tạo nhãn cảm xúc gần nhất
    })  # kết thúc cấu trúc mặc định cho mỗi người
    for item in _read_jsonl(emotion_events_file, limit=20000):  # đọc tối đa 20000 sự kiện cảm xúc gần nhất
        user = _clean(item.get("username"), 160)  # lấy tên tài khoản từ bản ghi và làm sạch
        if not user:  # kiểm tra bản ghi có định danh người dùng không
            continue  # bỏ qua bản ghi không có định danh
        key = _norm(user)  # chuẩn hóa tên để ghép với dữ liệu khảo sát
        entry = out[key]  # lấy bộ đếm của người dùng hiện tại
        entry["emotion_events"] += 1  # tăng tổng số sự kiện cảm xúc
        level = _norm(item.get("level"))  # chuẩn hóa mức cảm xúc
        if level == "high":  # kiểm tra mức stress cao
            entry["stress_high_events"] += 1  # tăng bộ đếm mức cao
        if level in {"urgent", "red", "critical", "khan", "khan cap"}:  # kiểm tra các nhãn chỉ tình huống khẩn cấp
            entry["urgent_emotion_events"] += 1  # tăng bộ đếm sự kiện cảm xúc khẩn cấp
        if level == "positive":  # kiểm tra cảm xúc tích cực
            entry["positive_emotion_events"] += 1  # tăng bộ đếm cảm xúc tích cực
        entry["latest_emotion"] = _clean(item.get("label"), 100)  # lưu nhãn cảm xúc mới nhất
    return out  # trả bảng tổng hợp theo người dùng


def _alert_aggregates(alert_file: Path) -> dict[str, dict[str, Any]]:  # gộp số lượng cảnh báo theo từng người dùng
    out: dict[str, dict[str, Any]] = defaultdict(lambda: {  # tạo bộ đếm tự khởi tạo theo người
        "alert_events": 0,  # khởi tạo tổng số cảnh báo
        "urgent_alert_events": 0,  # khởi tạo số cảnh báo khẩn cấp
    })  # kết thúc cấu trúc bộ đếm
    for item in _read_jsonl(alert_file, limit=20000):  # đọc tối đa 20000 cảnh báo gần nhất
        raw_id = item.get("username") or item.get("client_id") or item.get("client_id_hash")  # lấy định danh có sẵn theo thứ tự ưu tiên
        if not raw_id:  # kiểm tra có định danh để ghép dữ liệu không
            continue  # bỏ qua cảnh báo không có định danh
        key = _norm(raw_id)  # chuẩn hóa định danh để tra cứu thống nhất
        entry = out[key]  # lấy bộ đếm của người dùng hiện tại
        entry["alert_events"] += 1  # tăng tổng số cảnh báo
        level = _norm(item.get("level"))  # chuẩn hóa mức độ cảnh báo
        if any(token in level for token in ("urgent", "immediate", "critical", "khan")):  # kiểm tra mức độ có chứa từ chỉ khẩn cấp không
            entry["urgent_alert_events"] += 1  # tăng số cảnh báo khẩn cấp
    return out  # trả bảng tổng hợp cảnh báo


def build_anonymized_csv(  # xuất dữ liệu nghiên cứu thành CSV đã ẩn danh
    dataset_path: Path,  # đường dẫn file dữ liệu khảo sát
    emotion_events_file: Path,  # đường dẫn file sự kiện cảm xúc
    alert_file: Path,  # đường dẫn file cảnh báo
    salt: str | None = None,  # cho phép truyền salt riêng khi gọi hàm
) -> bytes:  # hàm trả nội dung CSV dưới dạng bytes
    rows = load_stress_dataset(dataset_path)  # đọc dữ liệu khảo sát
    salt_value = salt or os.getenv("ADMIN_RESEARCH_EXPORT_SALT") or "gia-han-research-default-salt"  # ưu tiên salt cấu hình; giá trị mặc định chỉ để dự phòng | Lý do: tránh dùng mã học sinh thô, không xem salt mặc định trong code là bí mật
    emotion = _event_aggregates(emotion_events_file)  # tổng hợp sự kiện cảm xúc theo người dùng
    alerts = _alert_aggregates(alert_file)  # tổng hợp cảnh báo theo người dùng

    output = io.StringIO(newline="")  # tạo vùng đệm văn bản để ghi CSV trong bộ nhớ
    fieldnames = [  # khai báo tên các cột sẽ xuất ra
        "anon_student_id",  # cột mã học sinh đã ẩn danh
        "stress_pre",  # cột điểm stress trước
        "stress_post",  # cột điểm stress sau
        "stress_change_post_minus_pre",  # cột thay đổi điểm sau trừ trước
        "pressure_cause_raw_removed",  # đánh dấu nguyên nhân gốc đã được loại khỏi file
        "pressure_group",  # cột nhóm nguyên nhân áp lực đã phân loại
        "emotion_events",  # cột tổng sự kiện cảm xúc
        "stress_high_events",  # cột số lần stress cao
        "urgent_emotion_events",  # cột số sự kiện cảm xúc khẩn cấp
        "positive_emotion_events",  # cột số sự kiện cảm xúc tích cực
        "alert_events",  # cột tổng số cảnh báo
        "urgent_alert_events",  # cột số cảnh báo khẩn cấp
    ]  # kết thúc danh sách cột xuất
    writer = csv.DictWriter(output, fieldnames=fieldnames)  # tạo bộ ghi CSV theo đúng thứ tự cột
    writer.writeheader()  # ghi hàng tiêu đề vào CSV

    for row in rows:  # duyệt từng học sinh trong dữ liệu khảo sát
        student_id = row.get("student_id") or ""  # lấy mã học sinh gốc để xử lý nội bộ
        key = _norm(student_id)  # chuẩn hóa mã để ghép với sự kiện
        pre = row.get("stress_pre")  # lấy điểm trước
        post = row.get("stress_post")  # lấy điểm sau
        change = (post - pre) if pre is not None and post is not None else None  # tính chênh lệch nếu có đủ hai điểm
        pressure_key, pressure_label = classify_pressure(row.get("pressure_cause"))  # phân nhóm nguyên nhân áp lực
        em = emotion.get(key, {})  # thử ghép số liệu cảm xúc theo mã đã chuẩn hóa; không khớp thì để rỗng
        al = alerts.get(key, {})  # thử ghép cảnh báo theo mã đã chuẩn hóa; không khớp thì để rỗng
        writer.writerow({  # ghi một hàng dữ liệu đã ẩn danh vào CSV
            "anon_student_id": _anon_id(student_id, salt_value),  # xuất mã băm thay cho mã học sinh thật
            "stress_pre": "" if pre is None else f"{pre:.6g}",  # xuất điểm trước; để trống nếu thiếu
            "stress_post": "" if post is None else f"{post:.6g}",  # xuất điểm sau; để trống nếu thiếu
            "stress_change_post_minus_pre": "" if change is None else f"{change:.6g}",  # xuất thay đổi; định dạng số gọn và để trống nếu thiếu
            "pressure_cause_raw_removed": "yes" if row.get("pressure_cause") else "no",  # không đưa nguyên nhân gốc vào file xuất
            "pressure_group": pressure_label if pressure_key != "other" else "",  # chỉ xuất nhóm nguyên nhân đã phân loại được
            "emotion_events": int(em.get("emotion_events", 0)),  # xuất tổng sự kiện cảm xúc
            "stress_high_events": int(em.get("stress_high_events", 0)),  # xuất số sự kiện stress cao
            "urgent_emotion_events": int(em.get("urgent_emotion_events", 0)),  # xuất số sự kiện khẩn cấp
            "positive_emotion_events": int(em.get("positive_emotion_events", 0)),  # xuất số sự kiện tích cực
            "alert_events": int(al.get("alert_events", 0)),  # xuất tổng cảnh báo
            "urgent_alert_events": int(al.get("urgent_alert_events", 0)),  # xuất số cảnh báo khẩn cấp
        })  # kết thúc hàng CSV vừa ghi

    return output.getvalue().encode("utf-8-sig")  # trả nội dung CSV dạng UTF-8 có BOM để Excel đọc tiếng Việt tốt


__all__ = [  # quy định các tên được xuất khi dùng from module import *
    "paired_t_test",  # công khai hàm kiểm định t ghép cặp
    "pressure_clusters",  # công khai hàm thống kê nguyên nhân áp lực
    "build_anonymized_csv",  # công khai hàm xuất CSV ẩn danh
    "load_stress_dataset",  # công khai hàm đọc dữ liệu khảo sát
]  # kết thúc danh sách hàm công khai
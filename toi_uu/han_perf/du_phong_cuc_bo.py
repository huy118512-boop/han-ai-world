"""Nhiệm vụ: tính biểu thức số học rất nhỏ khi cả đường gọi AI đều không dùng được.
Đầu vào: câu hỏi ngắn dạng '1+1=3 đúng không'; đầu ra: đáp án có nhãn cục bộ hoặc None.
Cách dùng: chỉ gọi sau các bước xác thực/an toàn và sau khi provider đã thất bại.
Không dùng eval, không tải model, không thay thế khả năng học tập hoặc tư vấn của LLM.
"""
import ast  # Chỉ đọc cấu trúc phép tính, không thực thi mã người dùng.
import re  # Nhận diện câu hỏi số học đầy đủ, không rút phép tính từ câu tâm sự dài.
from fractions import Fraction  # Tính phân số chính xác để 0.1 + 0.2 không sai do số thực nhị phân.


def tinh_nho(node, depth=0):  # Chỉ cho cộng/trừ/nhân/chia với giới hạn nhỏ, không hàm hoặc lũy thừa.
    if depth > 8:  # Không cho biểu thức ngoặc lồng sâu gây tốn CPU/stack.
        raise ValueError("arithmetic_too_deep")  # Caller trả None để dùng fallback bình thường.
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):  # Không chấp nhận chuỗi, bool hoặc tên biến.
        result = Fraction(str(node.value))  # Chuyển số nhỏ sang phân số chính xác.
    elif isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):  # Cho phép số âm/dương trong bài tính cơ bản.
        result = tinh_nho(node.operand, depth + 1)  # Kiểm tra giới hạn cho toán hạng con.
        if isinstance(node.op, ast.USub):  # Dấu trừ trước số phải đổi dấu kết quả.
            result = -result  # Không gọi bất kỳ hàm bên ngoài từ nội dung người dùng.
    elif isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div)):  # Whitelist đúng bốn phép tính, không có ** hoặc thực thi Python.
        left = tinh_nho(node.left, depth + 1)  # Tính vế trái sau khi kiểm tra cấu trúc.
        right = tinh_nho(node.right, depth + 1)  # Tính vế phải theo cùng giới hạn.
        if isinstance(node.op, ast.Add):  # Phép cộng hai số hữu tỉ.
            result = left + right  # Giữ độ chính xác thay vì đoán bằng model khi offline.
        elif isinstance(node.op, ast.Sub):  # Phép trừ hai số hữu tỉ.
            result = left - right  # Không sửa dữ liệu tài khoản hoặc gọi mạng.
        elif isinstance(node.op, ast.Mult):  # Chỉ nhân hai toán hạng đã được giới hạn.
            result = left * right  # Không có phép lặp chuỗi/list hoặc lũy thừa lớn.
        else:  # Còn lại chỉ có phép chia trong whitelist.
            result = left / right  # Chia cho 0 sẽ được bắt ở hàm ngoài, không làm sập request.
    else:  # Tên biến, gọi hàm, truy cập thuộc tính và cú pháp khác đều bị từ chối.
        raise ValueError("unsupported_arithmetic")  # Tuyệt đối không dùng eval để cố trả lời.
    if result.numerator.bit_length() > 64 or result.denominator.bit_length() > 64:  # Giữ số trung gian nhỏ để không nặng máy Render.
        raise ValueError("arithmetic_too_large")  # Không làm bài tính tùy ý có thể dùng để gây quá tải.
    return result  # Kết quả chính xác của một nút phép tính hợp lệ.


def tra_loi_toan_cuc_bo(question):  # Trả None cho câu hỏi ngoài phạm vi, không giả vờ biết mọi bài toán.
    text = str(question or "").strip().lower()  # Không giữ câu hỏi vào cache/log dùng chung.
    if len(text) > 100:  # Chỉ xử lý câu tính ngắn, tránh parser phải đọc dữ liệu dài.
        return None  # Câu học tập dài vẫn cần provider hoặc thông báo dự phòng trung thực.
    text = re.sub(r"^(?:tính|tinh)\s+", "", text)  # Cho phép lời mở đầu rất rõ của câu tính cơ bản.
    text = re.sub(r"\s+(?:đúng không|dung khong|đúng ko|đúng k|đko)\s*[?!.]*$", "", text)  # Nhận mẫu kiểm tra đẳng thức trong ảnh người dùng.
    text = text.rstrip("?!. ")  # Loại dấu hỏi cuối câu trước khi phân tích biểu thức.
    if not text or len(text) > 64 or re.fullmatch(r"[0-9\s()+*/.=\-]+", text) is None or text.count("=") > 1:  # Không tách công thức khỏi một câu nguy cơ/tâm sự khác.
        return None  # Không dùng shortcut này để bỏ qua kiểm soát an toàn của chat.
    pieces = text.split("=")  # Có thể là phép tính hoặc kiểm tra một đẳng thức đơn giản.
    values = []  # Chỉ chứa tối đa hai kết quả số học nhỏ.
    try:  # Parser, phép chia hoặc giới hạn số có thể từ chối input.
        for expression in pieces:  # Không có vòng gọi LLM hay công cụ từ biểu thức.
            tree = ast.parse(expression.strip(), mode="eval")  # Chỉ tạo cây cú pháp, không thực thi expression.
            if sum(1 for _ in ast.walk(tree)) > 32:  # Không cho quá nhiều phép tính dù chuỗi còn ngắn.
                return None  # Chuyển về fallback chung khi vượt phạm vi cho phép.
            values.append(tinh_nho(tree.body))  # Tính bằng đúng whitelist đã kiểm tra.
    except (SyntaxError, ValueError, ZeroDivisionError, OverflowError):  # Input sai không được làm hỏng luồng chat.
        return None  # Không bịa kết quả phép chia cho 0 hoặc biểu thức không hỗ trợ.
    value = values[0]  # Vế trái là phép tính cần nêu kết quả.
    display = str(value.numerator) if value.denominator == 1 else str(value)  # Số nguyên hiển thị gọn; phân số giữ nguyên độ chính xác.
    prefix = "Đúng. " if len(values) == 2 and value == values[1] else "Không. " if len(values) == 2 else ""  # Chỉ nhận xét đẳng thức khi đã tính được cả hai vế.
    return "[Dự phòng cục bộ — không dùng LLM]\n" + prefix + pieces[0].strip() + " = " + display + "."  # Nhãn rõ ràng, không giả vờ provider hoặc RAG đã hoạt động.

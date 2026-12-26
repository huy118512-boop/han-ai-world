# Hân Live — nâng cấp Live Perception

Các file liên quan: `main.py`, `app.js`, `app.css`, `index.html`, `xu_ly_phien_truc_tiep.py` (backend Live), `live_v5_runtime.js` (runtime V5 phía trình duyệt), `gemini_service.py` (cầu nối Gemini Live WebSocket).

## Tính năng mới
- Phiên Live vẫn giữ camera + Skin + chat hiện tại.
- Backend Live (`/api/live/event|context|decide|state|reset|health`) chỉ giữ world model ngắn hạn trong RAM; ảnh snapshot đi qua `/api/vision` kèm `live_session_id`, không ghi hàng loạt ảnh vào memory dài hạn.
- Vùng chỉ tay (ROI) hết hạn sau 8 giây và bị xóa sau mỗi lượt nói.
- Nhiều người trước camera (chế độ dự phòng V5): theo dõi tối đa 4 người, đếm số người (ổn định 5 khung mới chốt), lấy khuôn mặt to nhất làm người dùng chính, vết vẫy tay tính riêng từng bàn tay, và nhắc Vision không đoán danh tính ai.
- Snapshot thụ động không trừ lượt; câu người dùng nói trong Live được tính như một câu hỏi.
- Nhận diện mềm: scene, attention, cử chỉ, affect, intent.
- Affect luôn được coi là ước lượng, có confidence; không dùng để chẩn đoán tâm lý.
- Lịch sử Live ngắn hạn được gửi kèm tối đa 6 sự kiện để hiểu diễn biến.
- Voice Live dùng SpeechRecognition riêng, không phá luồng voice của composer.
- Hân có thể bị user ngắt lời: khi nhận được lời nói mới, TTS hiện tại được dừng.
- Khi người dùng nói "giải câu này", snapshot hiện tại được gửi cùng transcript để Vision xử lý bài tập; nếu ảnh mờ/che, prompt buộc model yêu cầu đổi góc thay vì đoán.
- Skin có thể đổi theo tín hiệu Live ngay cả khi Hân chưa cần trả lời bằng lời.
- Có cooldown để không spam phản hồi khi snapshot tự động chạy.

## Kiểm tra
```bash
python -m py_compile main.py
node --check app.js
```

Frontend cần chạy trên HTTPS hoặc localhost để browser cho phép camera/microphone.


## Tách riêng phần Live ở backend

Logic Live đã được tách khỏi `main.py` thành `xu_ly_phien_truc_tiep.py`. `main.py` chỉ còn phần kết nối router Live với các thành phần dùng chung. Frontend không bị đổi trong lần tách này.


## Lưu ý
Phiên Live có 2 chế độ, không bao giờ chạy cùng lúc để tránh trả lời đôi:
- **Gemini Live WebSocket** (mặc định): âm thanh + hình đi thẳng qua `/api/gemini-live/ws`.
- **Dự phòng V5** (khi Gemini không kết nối được và người dùng bật mic): `app.js` tự nạp `live_v5_runtime.js` (cùng thư mục với `app.js`, hoặc thẻ `<script>` trong `index.html`), nhận giọng bằng SpeechRecognition, chụp 1 khung hình lúc bắt đầu nói, hỏi `/api/live/decide` (ngắt lời / nói lại không gọi Vision), rồi gửi `/api/vision` kèm `live_session_id`.
# Pure 2D Garden — Gemini + Groq patch

Bản này được dựng từ các file dự án mà bạn tải lên ngày 10/10/2026. Giữ cấu trúc dự án hiện tại; không bao gồm `.env` hay API key.

## Model IDs đã đối chiếu tài liệu chính thức

- Groq chat nhanh: `openai/gpt-oss-20b` — [Groq Supported Models](https://console.groq.com/docs/models)
- Groq suy luận: `openai/gpt-oss-120b` — [Groq Supported Models](https://console.groq.com/docs/models)
- Groq router: `qwen/qwen3.8-27b` — đang nằm trong nhóm preview trên bảng Groq; quyền sử dụng có thể phụ thuộc tài khoản.
- Gemini ngữ cảnh dài/dự phòng: `gemini-3.8-flash` — [Google model card](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash)
- Gemini Live: `gemini-3.8-live` — [Google Live API guide](https://ai.google.dev/gemini-api/docs/live-api/capabilities)

Các tên trên là model ID có trong tài liệu hiện tại, không phải cam kết rằng mọi API key đều có quyền gọi thành công. Quyền truy cập, mức dùng miễn phí, giới hạn và tình trạng project cần được xác nhận bằng key thật sau khi deploy.

## Cấu trúc file sau khi giải nén

ZIP bản đã chỉnh được đóng gói theo đường dẫn tương đối của project, không có thư mục bọc thừa. Ở project mà `main.py` nằm ở thư mục gốc, đặt `main.py`, `gemini_service.py`, `han_voice_engine_v4.py`, `requirements.txt` cùng ở thư mục gốc; giữ `web/index.html` và `web/js/app.js` đúng dưới `web/`. Nếu `main.py` hiện nằm trong thư mục `backend/`, đặt `main.py`, `gemini_service.py` và `han_voice_engine_v4.py` cùng trong `backend/`, còn `web/` vẫn ở vị trí gốc được ứng dụng phục vụ. Không chuyển/xóa các module khác.

## File cần thay / thêm

1. `main.py` — cập nhật routing model, gọi Gemini Flash có điều kiện, đăng ký WebSocket Live và trả lỗi quá tải TTS rõ ràng.
2. `gemini_service.py` — **file mới**, đặt cạnh `main.py`. Đọc `GEMINI_API_KEY_1` đến `GEMINI_API_KEY_7`, xử lý Gemini Flash và tạo phiên Live khi frontend kết nối.
3. `han_voice_engine_v4.py` — giới hạn tổng hợp TTS đồng thời, có thời gian chờ tối đa.
4. `requirements.txt` — cập nhật SDK Google GenAI lên `>=2.28.0,<3` để khớp với API/model mới.
5. `web/index.html` — cập nhật cache-busting của `app.js`.
6. `web/js/app.js` — thêm WebSocket Live; khi bật Live thì hiện transcript và phát âm thanh Gemini; chat chữ vẫn giữ streaming + Edge TTS. Hàng đợi TTS chuẩn bị câu tiếp theo trong lúc câu hiện tại đang phát để giảm khoảng lặng.

Không cần thay `key_manager.py` hoặc `xu_ly_phien_truc_tiep.py` cho bản vá này.

## Environment variables trên Render

Thêm vào Environment của **dịch vụ backend**. Không đặt key thật trong code, HTML, README, Git hoặc gửi key qua chat.

```env
GROQ_MODEL=openai/gpt-oss-120b
GROQ_SMALL_MODEL=openai/gpt-oss-20b
GROQ_ROUTER_MODEL=qwen/qwen3.8-27b

GEMINI_API_KEY_1=...
GEMINI_API_KEY_2=...
GEMINI_API_KEY_3=...
GEMINI_API_KEY_4=...
GEMINI_API_KEY_5=...
GEMINI_API_KEY_6=...
GEMINI_API_KEY_7=...
GEMINI_FLASH_MODEL=gemini-3.8-flash
GEMINI_LIVE_MODEL=gemini-3.8-live
GEMINI_LIVE_VOICE=Aoede
GEMINI_LIVE_MAX_SESSIONS=8

HAN_TTS_MAX_CONCURRENT=4
HAN_TTS_QUEUE_WAIT_SECONDS=15
```

Chỉ điền các biến Gemini cho key thật bạn có. Nếu chỉ có 1 key thì chỉ điền `GEMINI_API_KEY_1`; code vẫn chạy. Tên tương thích cũ `GEMINI_API_KEY` cũng được đọc nếu không có key đánh số.

**Bảy API key không mặc nhiên tạo thành bảy lần hạn mức.** Google tính rate limit theo project, không theo API key. Nếu các key cùng project thì chúng dùng chung RPM/TPM/RPD. Bản này không xoay key để né lỗi quota `429`; xoay chỉ áp dụng cho lỗi thông tin xác thực hoặc lỗi tạm thời phù hợp.

`GEMINI_LIVE_MAX_SESSIONS=8` giới hạn số phiên Live đồng thời **trên mỗi tiến trình backend**. Nếu quá giới hạn, người dùng nhận thông báo thử lại thay vì chờ vô hạn. Nhiều worker/instance có giới hạn riêng; tổng tải thực tế còn chịu quota Gemini và tài nguyên Render.

## Luồng chạy

- Chat văn bản: câu thông thường ưu tiên GPT-OSS-20B; Qwen chỉ phân loại các câu không rõ độ khó; câu khó dùng GPT-OSS-120B.
- Nhật ký/ký ức cũ: khi câu hỏi khớp nhóm cụm từ lịch sử, backend thử Gemini Flash với ngữ cảnh mà pipeline hiện tại cung cấp; nếu không dùng được thì tiếp tục fallback hiện có.
- Đọc tiếng ở chat thường: tiếp tục dùng Edge TTS của Hân. Chat stream chuẩn bị audio từng câu và có thể chuẩn bị trước câu tiếp theo trong lúc câu hiện tại phát.
- Live: chỉ mở kết nối `gemini-3.8-live` khi người dùng bấm `Phiên Live`; khi tắt Live thì đóng WebSocket, micro và audio buffer. Audio Live do Gemini trả về, không gọi Edge TTS cho transcript Live lần nữa.

Hàng đợi TTS cải thiện khoảng lặng giữa câu, nhưng không biến Edge TTS thành âm thanh streaming từng byte. Độ trễ câu đầu vẫn phụ thuộc vào thời gian Groq tạo xong câu đầu, dịch vụ Edge TTS và mạng.

## Cách áp dụng

1. Sao lưu/commit dự án hiện tại.
2. Thay các file theo đúng vị trí trong mục “File cần thay / thêm”. Đặc biệt, file HTML đang được phục vụ là `web/index.html`, không phải file ở root.
3. Cập nhật dependencies bằng `pip install -r requirements.txt` hoặc để Render cài từ `requirements.txt`.
4. Thêm environment variables trên Render rồi deploy.
5. Kiểm tra `GET /api/gemini-live/health`. Endpoint này chỉ xác nhận module đã nạp và có key cấu hình; nó **không** kiểm chứng mọi key hay quota.
6. Thử chat chữ, bật/tắt đọc tiếng, bấm Live, bật mic, nói một câu, tắt Live. Sau đó thử tải 1 → 5 → 20 người trước khi mở rộng.

## Kiểm tra đã chạy trong môi trường tạo bản vá

- `python -m py_compile main.py gemini_service.py han_voice_engine_v4.py`
- `node --check web/js/app.js`
- Kiểm tra đường dẫn `web/index.html` → `/web/js/app.js` và route `/api/gemini-live/ws`.
- Test giả lập TTS xác nhận Semaphore cho tối đa 4 tác vụ đang tổng hợp cùng lúc.

Chưa gọi được Gemini/Groq thật từ môi trường đóng gói này vì không có API key của bạn ở đây. Vì vậy, model IDs đã được xác minh trong tài liệu, nhưng không thể trung thực khẳng định key/project của bạn đã có quyền, đủ quota, hoặc Live đã chạy ở production cho đến khi deploy và thử bằng key thật.

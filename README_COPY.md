# Hân v2.0 — Bộ cài đặt cuối

## Copy vào project Render

Thay đúng các file sau:
- web/index.html
- web/js/app.js
- web/js/an_toan.js (mới)
- web/css/an_toan.css (mới)
- web/js/quan_tri.js (mới)
- web/css/quan_tri.css (mới)
- auth_core.py

Giữ nguyên:
- main.py
- auth_routes.py
- cong_bao_mat.py
- web/css/app.css
- web/css/intro.css
- web/js/intro.js
- requirements.txt
- .env

Lưu ý:
- /mnt/data/index_xem_truoc_han_v2.html chỉ là bản xem trước một file, đã inline CSS để preview trong ChatGPT. KHÔNG copy file này vào web/.
- Bản chạy thật dùng asset tại /web/css/... và /web/js/... vì FastAPI phục vụ static ở /web.

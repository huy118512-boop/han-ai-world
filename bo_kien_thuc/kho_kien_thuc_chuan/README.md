# KHO KIẾN THỨC CHUẨN

Thư mục này là **nguồn evidence ưu tiên** cho các câu hỏi học tập.

Hân chỉ xem một tài liệu là `standard_knowledge` khi tài liệu được đưa vào đây và có metadata nguồn rõ ràng. Model/Groq **không tự ghi output của mình vào kho chuẩn**.

## Định dạng khuyến nghị: JSONL

Mỗi dòng một bản ghi:

```json
{"id":"ly-001","subject":"vat_ly","title":"...","content":"...","source":"SGK Vật lí ...","authority":"textbook","updated_at":"2026-09-01","tags":["..."],"status":"canonical"}
```

## Chính sách

- SGK/tài liệu chính thức được ưu tiên hơn nội dung không rõ nguồn.
- Kiến thức không có trong kho chuẩn vẫn có thể do GPT/Groq trả lời.
- Câu trả lời từ model khi không có evidence **không được coi là đã xác minh**.
- Không bỏ tài liệu mới vào đây nếu chưa kiểm tra nguồn và phiên bản.

Có thể chia nhỏ theo thư mục `toan/`, `ngu_van/`, `lich_su/`, `dia_ly/`, `vat_ly/`, `hoa_hoc/`, `sinh_hoc/`, `tin_hoc/`... nhưng không bắt buộc.

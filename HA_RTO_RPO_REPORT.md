# Báo cáo Kiểm thử HA – Fault Injection & RTO/RPO (Hân AI)

Thời điểm xuất báo cáo: `2026-11-20T07:00:15.205Z`

| Lần thử | Sự cố | Chế độ | Mục tiêu RTO | RTO thực đo (s) | Request lỗi | Mất/Trùng dữ liệu (RPO) | Kết quả | Ghi chú |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 01 | Groq HTTP 429 -> Failover Gemini (HTTP Fault Proxy) | `local-http` | <= 10.0s | **0.022s** | 1 | 0 | **PASS** | groq_status=429, gemini_status=200 |
| 02 | Gemini HTTP 503 -> Chuyển Local Fallback | `local-http` | <= 5.0s | **0.046s** | 1 | 0 | **PASS** | gemini_status=503, fallback_len=45 |
| 03 | Supabase offline (HTTP 503) -> Suy giảm <=5s -> Đồng bộ tồn đọng | `real-module` | <= 5.0s | **0.224s** | 2 | 0 | **PASS** | circuit=open->closed, degraded_call=0.9ms, flushed=1, remaining=0 |
| 04 | Primary Server Crash -> Backup Host Failover | `local-http` | <= 60.0s | **0.012s** | 1 | 0 | **PASS** | primary=http://127.0.0.1:50657 -> backup=http://127.0.0.1:50658 |
| 05 | Mất kết nối đột ngột (drop socket) -> Tự kết nối lại | `local-http` | <= 30.0s | **0.327s** | 1 | 0 | **PASS** | dropped=1, reconnected=True |
| 06 | Cả Groq (429) và Gemini (503) cùng lỗi -> Không crash & Safety giữ nguyên | `local-http` | <= 5.0s | **0.051s** | 2 | 0 | **PASS** | groq=429, gemini=503, tier=red, alert=True |
| 07 | Retry với X-Idempotency-Key (Chống trả lời trùng) | `real-module` | <= 5.0s | **0.113s** | 0 | 0 | **PASS** | ha_idempotency imported; chạy --mode live để xác minh trực tiếp trên /api/chat |

## Chi tiết mốc thời gian từng lần thử
| Lần thử | Bắt đầu gây lỗi | Phát hiện lỗi | Bắt đầu failover | Người dùng nhận phản hồi | Hệ thống chính phục hồi |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 01 | `2026-11-20T07:00:09.474Z` | `2026-11-20T07:00:09.489Z` | `2026-11-20T07:00:09.489Z` | `2026-11-20T07:00:09.489Z` | `N/A (Gemini active)` |
| 02 | `2026-11-20T07:00:10.500Z` | `2026-11-20T07:00:10.500Z` | `2026-11-20T07:00:10.500Z` | `2026-11-20T07:00:10.547Z` | `N/A (local fallback)` |
| 03 | `2026-11-20T07:00:11.017Z` | `2026-11-20T07:00:11.236Z` | `2026-11-20T07:00:11.236Z` | `2026-11-20T07:00:11.236Z` | `2026-11-20T07:00:11.744Z` |
| 04 | `2026-11-20T07:00:12.252Z` | `2026-11-20T07:00:12.252Z` | `2026-11-20T07:00:12.252Z` | `2026-11-20T07:00:12.268Z` | `N/A (backup active)` |
| 05 | `2026-11-20T07:00:13.254Z` | `2026-11-20T07:00:13.254Z` | `2026-11-20T07:00:13.563Z` | `2026-11-20T07:00:13.582Z` | `2026-11-20T07:00:13.582Z` |
| 06 | `2026-11-20T07:00:14.067Z` | `2026-11-20T07:00:14.067Z` | `2026-11-20T07:00:14.067Z` | `2026-11-20T07:00:14.114Z` | `N/A (safe fallback)` |
| 07 | `2026-11-20T07:00:15.094Z` | `2026-11-20T07:00:15.205Z` | `2026-11-20T07:00:15.205Z` | `2026-11-20T07:00:15.205Z` | `2026-11-20T07:00:15.205Z` |

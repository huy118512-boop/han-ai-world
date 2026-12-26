Trương Gia Hân — Persona 21 integration

Bộ này dùng app.js đã có registry 21 persona và nối lựa chọn persona xuyên suốt:

js/app.js → /api/chat / /api/vision / /api/greeting → main.py → tac_nhan_tu_suy_luan.py (Self-RAG).

Các thay đổi

main.py

Thêm registry canonical HAN_PERSONAS_21 đúng theo frontend.

ChatRequest, VisionRequest, GreetingRequest nhận persona_id và persona_instruction.

Backend canonicalize bằng persona_id, không cho client tự ghi đè instruction hệ thống.

/api/chat, /api/vision, /api/greeting áp dụng persona đã chọn.

ChatResponse trả thêm persona_id và persona_type.

tac_nhan_tu_suy_luan.py

State của Self-RAG mang theo persona_id / persona_instruction.

Node generate đưa persona đã chọn vào system prompt.

Persona chỉ là lớp điều chỉnh sắc thái; Safety/System rules vẫn cao hơn.

js/app.js

Giữ nguyên registry 21 persona và getPersonaPayload21() hiện có.

Tên file quan trọng

main.py đang import:

from tac_nhan_tu_suy_luan import RagAgentDeps, build_rag_graph, run_self_rag_agent

Vì vậy file Self-RAG trong bộ phải đặt đúng tên tac_nhan_tu_suy_luan.py.

Kiểm tra

Đã kiểm tra cú pháp Python của main.py và tac_nhan_tu_suy_luan.py, cùng cú pháp JavaScript của js/app.js.
"""Kiểm thử chế độ lịch sử riêng tư trong main.py.

Chạy:  python tests/test_private_history.py   (từ thư mục gốc dự án, chỉ cần Python chuẩn)
Cách làm: đọc main.py bằng ast, chỉ nạp các hàm/lớp liên quan rồi chạy trên thư mục tạm.
Nhờ vậy không cần cài FastAPI hay kết nối Supabase.
"""
import ast, hashlib, json, logging, sys, tempfile, threading, time, uuid
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from typing import Any

MAIN_PATH = Path(__file__).resolve().parent.parent / "main.py"
TREE = ast.parse(MAIN_PATH.read_text(encoding="utf-8"))
WANTED = {"_ZK_PREFIX", "_require_zk_envelope", "_client_turns_to_recent", "_private_turns", "_AccountConversationHistory"}


class HTTPException(Exception):
    def __init__(self, status_code, detail=""):
        self.status_code, self.detail = status_code, detail


def load_namespace():
    """Nạp đúng các định nghĩa cần test, kèm các phụ thuộc giả (stub)."""
    tmp = Path(tempfile.mkdtemp())
    ns = dict(
        ast=ast, hashlib=hashlib, json=json, threading=threading, time=time, uuid=uuid,
        datetime=datetime, timezone=timezone, Path=Path, Any=Any, HTTPException=HTTPException,
        logger=logging.getLogger("test"), DATA_DIR=tmp,
        cloud_sync=SimpleNamespace(is_enabled=lambda: False, pull_user_json=lambda *a: None, push_user_json=lambda *a: True),
        _normalize_username=lambda u: str(u).strip().lower(),
        _account_memory_id=lambda u: "acct:" + str(u),
        _LEGACY_CONVERSATION_HISTORY=SimpleNamespace(list=lambda u: [], get=lambda u, i: None),
    )
    for node in TREE.body:
        names = {t.id for t in getattr(node, "targets", []) if isinstance(t, ast.Name)}
        name = getattr(node, "name", None)
        if (name in WANTED) or (names & WANTED):
            exec(compile(ast.Module([node], []), str(MAIN_PATH), "exec"), ns)
    return ns


passed = failed = 0
def check(condition, label):
    global passed, failed
    if condition: passed += 1; print("OK    " + label)
    else: failed += 1; print("LỖI   " + label)

def raises(fn, exc, label):
    try: fn()
    except exc: check(True, label)
    except Exception as e: check(False, f"{label} (sai loại lỗi: {type(e).__name__})")
    else: check(False, label)


ns = load_namespace()
store = ns["_AccountConversationHistory"]()
SEALED = "zk1.keyid123.aXY.Y2lwaGVydGV4dA"
SECRET = "Hôm nay mình rất buồn vì kỳ thi"

# --- Kho lịch sử ở chế độ riêng tư ---
conv = store.create("An", "Cuộc trò chuyện mới", title_ciphertext="zk1.k.aXY.dGl0bGU")
check(conv["title_ct"] == "zk1.k.aXY.dGl0bGU", "Tiêu đề riêng tư được lưu dưới dạng bản mã")
store.append_message("An", conv["id"], "user", ciphertext=SEALED)
store.append_message("An", conv["id"], "assistant", ciphertext=SEALED)
saved = store.get("An", conv["id"])
check(all("ct" in m and "text" not in m for m in saved["messages"]), "Tin nhắn riêng tư chỉ có 'ct', không có trường 'text'")
check(saved["title"] == "Cuộc trò chuyện mới", "Tiêu đề plaintext không bị suy ra từ nội dung")
listed = store.list("An")[0]
check(listed["title_ct"] and listed["summary"] == "", "Danh sách trả bản mã tiêu đề, không có đoạn tóm tắt plaintext")
raises(lambda: store.append_message("An", conv["id"], "user", ciphertext="khong-phai-ban-ma"), ValueError, "Bản mã sai định dạng bị từ chối")
raises(lambda: store.append_message("An", conv["id"], "user"), ValueError, "Tin nhắn rỗng bị từ chối")

# Plaintext gửi kèm bản mã vẫn không được lưu
store.append_message("An", conv["id"], "user", text=SECRET, ciphertext=SEALED)
dumped = json.dumps(store._read("An"), ensure_ascii=False)
check(SECRET not in dumped, "Plaintext gửi kèm bản mã không bao giờ được lưu")
files = [p.read_text(encoding="utf-8") for p in (ns["DATA_DIR"] / "conversation_accounts").glob("*.json")]
check(files and all(SECRET not in f for f in files), "File lưu trên đĩa không chứa plaintext")

# --- Chế độ thường vẫn hoạt động như cũ ---
old = store.create("Binh", "Cuộc trò chuyện mới")
store.append_message("Binh", old["id"], "user", "Xin chào Hân")
check(store.get("Binh", old["id"])["messages"][0]["text"] == "Xin chào Hân", "Chế độ thường vẫn lưu text như cũ")
check(store.get("Binh", old["id"])["title"] == "Xin chào Hân", "Chế độ thường vẫn tự đặt tiêu đề")
check(store.get("An", old["id"]) is None, "Tài khoản A không đọc được cuộc trò chuyện của B")

# --- Kiểm tra định dạng bản mã ở tầng API ---
require = ns["_require_zk_envelope"]
check(require(SEALED, "ct") == SEALED, "Bản mã zk1 hợp lệ được chấp nhận")
check(require("", "ct") is None, "Chuỗi rỗng được coi là không gửi")
raises(lambda: require("plaintext thường", "ct"), HTTPException, "Plaintext bị chặn ở cột bản mã")
raises(lambda: require("zk1.chi-co-hai.phan", "ct"), HTTPException, "Bản mã thiếu phần bị chặn")

# --- Ngữ cảnh do trình duyệt gửi ---
to_recent, private_turns = ns["_client_turns_to_recent"], ns["_private_turns"]
pairs = to_recent([{"role": "user", "text": "a"}, {"role": "assistant", "text": "b"}, {"role": "user", "text": "c"}])
check([(p["user"], p["assistant"]) for p in pairs] == [("a", "b"), ("c", "")], "Ghép lượt user/assistant thành cặp đúng")
check(private_turns(SimpleNamespace(private_history=False, client_context=None)) is None, "Chế độ thường: server tự dựng ngữ cảnh")
check(private_turns(SimpleNamespace(private_history=True, client_context=None)) == [], "Chế độ riêng tư không có ngữ cảnh: rỗng, không đọc lịch sử server")
check(len(to_recent([{"role": "user", "text": "x"}] * 40)) <= 12, "Ngữ cảnh gửi lên bị giới hạn số lượt")

# --- Kiểm tra cấu trúc mã: mọi chỗ ghi nội dung trong chat() phải bị chặn khi riêng tư ---
chat_fn = next(n for n in ast.walk(TREE) if isinstance(n, ast.AsyncFunctionDef) and n.name == "chat")
parents = {child: parent for parent in ast.walk(chat_fn) for child in ast.iter_child_nodes(parent)}

def guarded_by_private(node):
    while node in parents:
        node = parents[node]
        if isinstance(node, (ast.If, ast.IfExp)) and "private_history" in ast.unparse(node.test): return True
    return False

def call_name(node):
    f = node.func
    return f.attr if isinstance(f, ast.Attribute) else getattr(f, "id", "")

SENSITIVE = {"append_message", "remember_user", "schedule_learning", "propose_from_exchange_async"}
for call in [n for n in ast.walk(chat_fn) if isinstance(n, ast.Call)]:
    name = call_name(call)
    inside = ast.unparse(call) if name == "to_thread" else ""
    if name in SENSITIVE or (name == "to_thread" and "remember_user" in inside):
        check(guarded_by_private(call), f"chat(): '{name}' (dòng {call.lineno}) bị chặn khi private_history=True")

print(f"\nTỔNG: {passed} đạt, {failed} lỗi")
sys.exit(1 if failed else 0)

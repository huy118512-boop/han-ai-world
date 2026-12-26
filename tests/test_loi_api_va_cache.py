"""Test offline bằng unittest: lỗi provider, cache, ingest và hàm thật trích từ patch.
Đầu vào: SDK/cache/corpus giả; đầu ra: kiểm tra unit không dùng dữ liệu thật.
Chạy từ gốc: python -m unittest discover -s tests -p test_loi_api_va_cache.py -v.
Không import toàn main thiếu module; trích đúng hàm từ main mới nhất để test từng phần.
"""
import sys  # tìm module tối ưu của đúng bản đang kiểm thử
from pathlib import Path  # xác định gốc dự án khi chạy trực tiếp file test
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # không lấy nhầm module từ dự án khác
import ast  # Trích đúng hàm Python, tránh dựng một bản mô phỏng hàm cần test.
import asyncio  # Chạy callback provider giả mà không có mạng.
import json  # Kiểm tra manifest trên thư mục tạm.
import logging  # Đáp ứng logger của hàm trích từ main.
import tempfile  # Không chạm DB hay dữ liệu học sinh thật.
import unittest  # Có sẵn trong Python, không cần cài pytest.
from contextvars import ContextVar  # Cờ thử Gemini riêng từng task.
from types import SimpleNamespace  # Response SDK giả chỉ chứa những trường đang dùng.
from toi_uu.han_perf.quan_ly_goi_ai import BoundedGroqManager, bound_messages, error_kind, reserve_llm_call  # Test đúng module sẽ tích hợp.
from toi_uu.han_perf.bo_nho_dem import RetrievalCache  # Cache public retrieval, không phải answer.
from toi_uu.han_perf.chi_muc_tri_thuc import prepare_collection  # Ingest không xóa index cũ.

ROOT = Path(__file__).resolve().parents[1]  # gốc chứa chính main.py, rag_agent.py và toi_uu của bản ghép


def extracted(name, filename, namespace):  # Test từng hàm đã áp dụng patch mà không import dependency thiếu.
    source = (ROOT / filename).read_text()  # bản main/agent mới nhất đặt cạnh nap_tai_lieu_rag.
    node = next(item for item in ast.parse(source).body if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and item.name == name)  # Không tìm hàm bằng regex dễ sai.
    node.decorator_list = []  # Không cần FastAPI đăng ký router để test thân hàm.
    exec(compile(ast.Module(body=[node], type_ignores=[]), filename, "exec"), namespace)  # Dùng nguyên thân hàm trong patch.
    return namespace[name]  # Trả callable để test với dependency giả.


class ProviderError(Exception):  # Lỗi SDK giả không chứa key hay thông tin học sinh.
    def __init__(self, status, code):  # Cho test phân biệt status và mã nghiệp vụ.
        super().__init__(code)  # Không cần nội dung thật để thử classifier.
        self.status_code = status  # Thuộc tính Groq SDK thường cung cấp.
        self.body = {"error": {"code": code}}  # Đảm bảo parser đọc mã thay vì chỉ tên lớp lỗi.


class FakeClient:  # SDK giả có cùng giao diện cần cho manager.
    def __init__(self, outcomes):  # Danh sách kết quả/lỗi theo từng lần gọi.
        self.outcomes = list(outcomes)  # Copy để các test không chia sẻ mutable list.
        self.calls = 0  # Xác minh số retry bằng số lời gọi thực tế.
        self.closed = False  # Kiểm tra shutdown giải phóng client.
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))  # Callback hiện có dùng đường này.
        self.audio = SimpleNamespace(marker="audio-preserved")  # Phát hiện proxy làm hỏng STT.

    async def create(self, **kwargs):  # Giả lập I/O async không gọi provider.
        self.calls += 1  # Mọi lần thử đều được đếm.
        result = self.outcomes.pop(0)  # Hết kết quả sẽ làm test thất bại nếu retry quá mức.
        if isinstance(result, Exception):  # Một outcome có thể là lỗi SDK.
            raise result  # Manager phải phân loại và xử lý đúng.
        return result  # Response giả được giữ nguyên, không bị manager thay nội dung.

    async def close(self):  # Khớp lifecycle AsyncGroq.
        self.closed = True  # Không có socket thật cần đóng.


def manager(client, timeout=2):  # Factory giả cũng kiểm tra retry SDK đã tắt.
    def factory(**kwargs):  # Nhận đúng các tham số khởi tạo SDK production.
        assert kwargs["max_retries"] == 0  # Không được nhân retry ẩn với retry của manager.
        return client  # Test sử dụng client đã chuẩn bị.
    return BoundedGroqManager(["fake-not-a-secret"], timeout_seconds=timeout, client_factory=factory)  # Không đọc key môi trường.


def completion(client):  # Callback đúng chữ ký main đang dùng.
    return client.chat.completions.create(messages=[{"role": "user", "content": "Bài học giả"}], max_tokens=100)  # Input/output nhỏ và có thể kiểm soát.


class ProviderTests(unittest.IsolatedAsyncioTestCase):  # Mỗi test có event loop và context riêng.
    async def test_permanent_errors_do_not_retry(self):  # Tổ chức/quyền/context/quota/cấu hình phải dừng ngay.
        for status, code in [(403, "organization_restricted"), (401, "invalid_api_key"), (400, "context_length_exceeded"), (429, "rate_limit_exceeded"), (400, "invalid_model")]:  # Bao phủ các loại lỗi quan trọng.
            client = FakeClient([ProviderError(status, code)])  # Chỉ cho phép đúng một lần gọi.
            with self.assertRaises(ProviderError):  # Không nuốt lỗi hay tự giả vờ thành công.
                await manager(client).execute(completion)  # Gọi qua manager thực tế.
            self.assertEqual(client.calls, 1)  # Nếu retry vô ích test thất bại.

    async def test_server_retries_once_and_succeeds(self):  # Một lỗi tạm thời được backoff rồi thử lại.
        client = FakeClient([ProviderError(503, "unavailable"), "ok"])  # Lượt hai thành công.
        self.assertEqual(await manager(client).execute(completion), "ok")  # Giữ nguyên response.
        self.assertEqual(client.calls, 2)  # Tối đa một retry.

    async def test_two_server_failures_stop(self):  # Provider hỏng liên tục không được tạo vòng vô hạn.
        client = FakeClient([ProviderError(500, "server"), ProviderError(503, "server")])  # Hai lỗi liên tiếp.
        with self.assertRaises(ProviderError):  # Lỗi phải ra ngoài để fallback xử lý.
            await manager(client).execute(completion)  # Không có lượt thứ ba trong danh sách giả.
        self.assertEqual(client.calls, 2)  # Xác nhận cận trên lần gọi.

    async def test_circuit_and_stt_and_close(self):  # Kiểm tra circuit tổ chức và API audio không bị hỏng.
        client = FakeClient([ProviderError(403, "organization_restricted")])  # Lượt đầu bị khóa tổ chức.
        wrapper = manager(client)  # Dùng cùng manager cho hai request.
        with self.assertRaises(ProviderError):  # Lượt đầu nhận lỗi thật.
            await wrapper.execute(completion)  # Không retry lỗi tổ chức.
        with self.assertRaises(RuntimeError):  # Lượt sau dừng trước khi gọi mạng.
            await wrapper.execute(completion)  # Cooldown vẫn hiệu lực.
        self.assertEqual(client.calls, 1)  # Không thử lại khi đang nghỉ.
        self.assertEqual(wrapper._proxy(client).audio.marker, "audio-preserved")  # STT vẫn truy cập được audio.
        await wrapper.close()  # Gọi đúng lifecycle.
        self.assertTrue(client.closed)  # Client đã đóng.

    async def test_total_timeout(self):  # Cận trên tổng thời gian phải hoạt động.
        async def slow(_client):  # Callback giả chờ lâu hơn ngân sách.
            await asyncio.sleep(1)  # Không thực hiện I/O hay tác dụng phụ.
        with self.assertRaises(TimeoutError):  # Không chờ hết một giây.
            await manager(FakeClient([]), timeout=0.01).execute(slow)  # Timeout bao cả callback.

    async def test_groq_fail_gemini_available_and_both_fail(self):  # Kiểm tra hàm Gemini thật trong patch cùng manager Groq thật và SDK giả.
        async def good(**kwargs):  # Gemini còn hoạt động.
            return "Đáp án thử nghiệm"  # Không tuyên bố đã kiểm chứng RAG.
        service = SimpleNamespace(configured=True, generate_text=good)  # Thay service thiếu bằng dependency tiêm rõ ràng.
        namespace = {"GEMINI_SERVICE": service, "GEMINI_FLASH_MODEL": "mock", "asyncio": asyncio, "logger": logging.getLogger("test"), "_FLASH_ATTEMPTS": ContextVar("test", default=None), "reserve_llm_call": reserve_llm_call}  # Không import auth/safety giả vào main thật.
        fallback = extracted("_gemini_flash_answer", "main.py", namespace)  # Test đúng hàm sau patch.
        try:  # Mô phỏng quyết định fallback của legacy sau lỗi Groq.
            await manager(FakeClient([ProviderError(403, "organization_restricted")])).execute(completion)  # Groq dừng ngay.
        except ProviderError:  # Legacy chỉ gọi Gemini sau khi provider chính thất bại.
            answer = await fallback("persona + safety", "câu hỏi giả", 100)  # Hàm thật phải trả kết quả có nhãn.
        self.assertIn("chưa được RAG kiểm chứng", answer)  # Không báo Gemini fallback như RAG verified.
        self.assertEqual(await fallback("s", "q", 100), "")  # Cùng lượt không quay lại Gemini.
        async def bad(**kwargs):  # Gemini cũng lỗi server.
            raise ProviderError(503, "server")  # Không có retry vòng trong hàm.
        service.generate_text = bad  # Giữ cùng hàm production, chỉ đổi dependency.
        namespace["_FLASH_ATTEMPTS"].set(set())  # Bắt đầu lượt chat mới.
        self.assertEqual(await fallback("s", "q", 100), "")  # Trả rỗng cho fallback cục bộ hiện hữu; chưa test toàn endpoint.

    def test_limits_and_error_classification(self):  # Giữ system/câu hiện tại, bỏ lịch sử cũ theo cặp.
        rows = [{"role": "system", "content": "an toàn"}] + [{"role": role, "content": "x" * 80} for role in ["user", "assistant"] * 8] + [{"role": "user", "content": "hiện tại"}]  # Tạo lịch sử vượt mức.
        selected = bound_messages(rows, max_input_bytes=400)  # Chỉ thay bản gửi model.
        self.assertEqual(selected[0], rows[0])  # Persona/safety không bị cắt.
        self.assertEqual(selected[-1], rows[-1])  # Câu hỏi hiện tại không bị cắt.
        self.assertLess(len(selected), len(rows))  # Lịch sử thực sự được thu gọn.
        with self.assertRaises(ValueError):  # Không cắt system khi bắt buộc quá dài.
            bound_messages(rows[:1], max_input_bytes=1)  # Cấu hình không thể chứa safety.
        self.assertEqual(error_kind(ProviderError(429, "Limit 8000 Requested 9445 rate_limit_exceeded")), "rate_limit")  # Không lẫn rate limit với context.


class CacheTests(unittest.TestCase):  # Kiểm tra hit/miss/TTL/eviction/invalidation.
    def test_lifecycle(self):  # Một clock giả đủ kiểm tra toàn tuổi entry.
        now = [0]  # List cho lambda đọc thời gian được thay đổi trong test.
        cache = RetrievalCache(max_bytes=120, ttl=5, clock=lambda: now[0])  # Cache nhỏ để buộc eviction.
        self.assertIsNone(cache.get("v1:a"))  # Chưa lưu là miss.
        cache.put("v1:a", [{"text": "a"}])  # Payload public giả.
        hit = cache.get("v1:a")  # Lần đọc là hit.
        hit[0]["text"] = "changed"  # Caller sửa bản trả về.
        self.assertEqual(cache.get("v1:a")[0]["text"], "a")  # Cache không bị sửa lây.
        now[0] = 5  # Chạm chính xác TTL.
        self.assertIsNone(cache.get("v1:a"))  # Hết TTL là miss và được xóa.
        cache.put("v1:b", [{"text": "b" * 50}])  # Entry chiếm phần lớn ngân sách.
        cache.put("v1:c", [{"text": "c" * 50}])  # Entry mới đẩy entry cũ theo LRU.
        self.assertIsNone(cache.get("v1:b"))  # Xác nhận eviction.
        cache.clear()  # Mô phỏng đổi corpus.
        self.assertEqual(cache.bytes, 0)  # Ngân sách reset đúng.
        self.assertIsNone(cache.get("v1:c"))  # Không còn kết quả phiên bản cũ.


class Collection:  # Chroma adapter giả để thử giao thức ingest, không đo chất lượng vector.
    def __init__(self, fail=False):  # Có thể kích lỗi sau khi tạo collection.
        self.ids = []  # Record đã ghi thành công.
        self.fail = fail  # Cho phép test rollback khi ingest dở dang.
    def add(self, ids, documents, embeddings):  # Đúng chữ ký helper đang gọi.
        if self.fail:  # Mô phỏng disk/DB lỗi khi ingest.
            raise OSError("synthetic ingest failure")  # Không sửa manifest cũ.
        self.ids.extend(ids)  # Tạo trạng thái để count/query kiểm tra.
    def count(self):  # Kiểm chứng đủ record.
        return len(self.ids)  # Không giả success nếu chưa add.
    def query(self, **kwargs):  # Smoke test đường query.
        return {"ids": [self.ids[:1]]}  # Corpus trống trả list rỗng.


class Chroma:  # Chỉ mô phỏng API, không cài/chạy Chroma thật.
    def __init__(self):  # Trạng thái độc lập mỗi test.
        self.collections = {}  # Giữ collection cũ để chứng minh không bị xóa.
        self.fail = False  # Điều khiển lỗi ingest ở lần kế tiếp.
    def create_collection(self, name, **kwargs):  # Luôn tạo tên mới, không delete collection.
        self.collections[name] = Collection(self.fail)  # Giữ mọi phiên bản.
        return self.collections[name]  # Caller sẽ thêm theo lô.
    def get_collection(self, name, **kwargs):  # Mở index cùng hash.
        return self.collections[name]  # Không build/add lần nữa.


class IndexTests(unittest.TestCase):  # Kiểm tra empty/unchanged/changed/failure.
    def test_versions_and_failure(self):  # Không dùng thư mục Chroma thật.
        with tempfile.TemporaryDirectory() as folder:  # Test dọn sạch dữ liệu giả khi kết thúc.
            directory = Path(folder)  # Chuyển thành Path đúng giao diện helper.
            client = Chroma()  # Adapter chứa bộ đếm và collection cũ.
            embedding = lambda rows: [[0.1] for _ in rows]  # Không tải mô hình embedding.
            empty, _, _ = prepare_collection(client, [], embedding, directory)  # Corpus rỗng được ingest hợp lệ.
            self.assertEqual(empty.count(), 0)  # Không gọi query n_results=1 trên collection trống.
            first, version, built = prepare_collection(client, ["a", "b"], embedding, directory, batch_size=1)  # Buộc ingest hai lô.
            same, same_version, rebuilt = prepare_collection(client, ["a", "b"], embedding, directory)  # Nội dung không đổi.
            self.assertIs(same, first)  # Tái sử dụng đúng object/index.
            self.assertEqual(version, same_version)  # Hash ổn định qua nhiều lần gọi.
            self.assertFalse(rebuilt)  # Không add lại corpus.
            before = (directory / "han_active_index.json").read_bytes()  # Chụp manifest trước lỗi.
            client.fail = True  # Gây lỗi ingest bản tiếp theo.
            with self.assertRaises(OSError):  # Không che lỗi để âm thầm mất hybrid.
                prepare_collection(client, ["new"], embedding, directory)  # Cần giữ pointer cũ.
            self.assertEqual((directory / "han_active_index.json").read_bytes(), before)  # Manifest cũ nguyên vẹn.
            self.assertEqual(first.count(), 2)  # Collection cũ còn đủ dữ liệu.
            client.fail = False  # Cho phép ingest hợp lệ.
            changed, new_version, _ = prepare_collection(client, ["a", "b", "c"], embedding, directory)  # Nội dung đổi tạo version mới.
            self.assertNotEqual(version, new_version)  # Không tái dùng cache/index phiên bản cũ.
            self.assertEqual(changed.count(), 3)  # Chỉ chuyển sau đủ record.
            self.assertEqual(len(client.collections), 4)  # Empty, first, failed và changed đều không bị xóa.



# Các lớp dưới đây chạy khi dùng unittest discover như README hướng dẫn.
class SnapshotTests(unittest.TestCase):  # Test hàm reload thật trích từ main sau patch, không chỉ helper index.
    def test_snapshot_unchanged_changed_failed_and_cache(self):  # Xác minh snapshot RAM và cache đổi cùng phiên bản.
        import re  # normalize/re.split là dependency có sẵn của main.
        import threading  # RLock thật để thử re-entry giữa reload/retrieve.
        with tempfile.TemporaryDirectory() as folder:  # Không đụng corpus thật.
            directory = Path(folder)  # Gốc DB/corpus giả.
            knowledge = directory / "knowledge.txt"  # Chỉ chứa tài liệu học tập giả.
            knowledge.write_text("[CHỦ ĐỀ: A]\nalpha", encoding="utf-8")  # Chunk đầu tiên.
            client = Chroma()  # Adapter giúp gây lỗi ingest có kiểm soát.
            cache = RetrievalCache()  # Dùng cache thật của patch.
            fake_embedding_type = SimpleNamespace(_embed_one_cached=SimpleNamespace(cache_clear=lambda: None))  # Chỉ giả phần embedding phụ thuộc corpus.
            namespace = {  # đưa từng phụ thuộc giả vào hàm thật, tách dòng để dễ đọc và tránh nhầm với production
                "Any": object,  # chấp nhận dữ liệu bất kỳ trong annotation của hàm được trích, tránh cần import toàn ứng dụng
                "re": re,  # cung cấp phép tách chuỗi bằng biểu thức chính quy mà reload thật sử dụng
                "_RAG_SNAPSHOT_LOCK": threading.RLock(),  # dùng khóa thật để kiểm tra việc đổi đồng thời corpus, index và cache
                "KNOWLEDGE_FILE": knowledge,  # trỏ đến file kiến thức giả trong thư mục tạm, không đọc kho của học sinh
                "_KNOWLEDGE_VERSION": "",  # phiên bản ban đầu rỗng để lần reload đầu phải tạo snapshot
                "BM25Okapi": lambda tokens: {"tokens": tokens},  # giả riêng đối tượng BM25 cho test reload; không dùng kết quả này để chấm độ chính xác
                "normalize": lambda text: text.split(),  # tách từ đơn giản cho corpus thử, không sửa hàm normalize trong ứng dụng thật
                "content_version": __import__("toi_uu.han_perf.chi_muc_tri_thuc", fromlist=["content_version"]).content_version,  # dùng hàm băm thật của module tối ưu để kiểm tra đổi phiên bản
                "chromadb": SimpleNamespace(PersistentClient=lambda **kwargs: client),  # client giả cho phép chủ động gây lỗi add, không kết nối Chroma thật
                "CHROMA_DIR": directory,  # thư mục tạm giữ manifest của bài test
                "LOCAL_EMBEDDING_FUNCTION": lambda rows: [[.1] for _ in rows],  # vector một số giả chỉ phục vụ thử giao thức ingest, không thay embedding production
                "prepare_collection": prepare_collection,  # giữ chính hàm dựng index đã được bàn giao để lỗi giả kiểm tra đúng đoạn code
                "LocalHashEmbeddingFunction": fake_embedding_type,  # thay riêng thao tác dọn cache embedding bằng đối tượng giả
                "_BOUNDED_RETRIEVAL_CACHE": cache,  # dùng cache thật để kiểm tra giữ hoặc xóa cache sau reload
                "logger": logging.getLogger("test"),  # logger test chỉ ghi nhãn kỹ thuật, không có nội dung chat thật
            }  # vùng biến này chỉ dành cho bài test, không thay các biến của main đang chạy
            reload = extracted("reload_knowledge", "main.py", namespace)  # Thân hàm thật sau patch.
            reload()  # Commit phiên bản đầu.
            first = namespace["KNOWLEDGE"]  # Giữ tham chiếu để kiểm tra no-op.
            cache.put("old", [{"text": "cached"}])  # Giả cache thuộc phiên bản đầu.
            reload()  # File không đổi không build hay xóa cache.
            self.assertIs(namespace["KNOWLEDGE"], first)  # Không cấp lại corpus/BM25 không cần thiết.
            self.assertIsNotNone(cache.get("old"))  # Cache vẫn hợp lệ khi nội dung không đổi.
            knowledge.write_text("[CHỦ ĐỀ: B]\nbeta", encoding="utf-8")  # Chuẩn bị ingest phiên bản mới.
            client.fail = True  # Lỗi DB khi add lô mới.
            with self.assertRaises(OSError):  # Reload phải báo lỗi thay vì đổi snapshot hỏng.
                reload()  # Không được commit trước prepare thành công.
            self.assertIs(namespace["KNOWLEDGE"], first)  # RAM vẫn chỉ tới dữ liệu cũ.
            self.assertIsNotNone(cache.get("old"))  # Cache cũ còn hợp lệ với snapshot cũ.
            client.fail = False  # Cho phép ingest sau khi khắc phục lỗi giả.
            reload()  # Commit phiên bản mới.
            self.assertIn("beta", namespace["KNOWLEDGE"][0])  # Corpus mới thật sự được dùng.
            self.assertIsNone(cache.get("old"))  # Cache cũ được vô hiệu sau cập nhật.
            knowledge.unlink()  # Mô phỏng file corpus biến mất ngoài ý muốn.
            with self.assertRaises(RuntimeError):  # Không coi lỗi mất file là yêu cầu xóa corpus.
                reload()  # Giữ snapshot hiện tại.
            self.assertIn("beta", namespace["KNOWLEDGE"][0])  # Không mất dữ liệu đang phục vụ.


class GardenServerTests(unittest.TestCase):  # Kiểm tra CAS trong hàm server thật, không dùng đồng hồ client để tin cậy.
    def test_revision_conflict_and_missing_revision(self):  # Client cũ, bản stale và bản hợp lệ được phân biệt.
        import hashlib  # Hàm gốc có hash user khi log lỗi, không dùng trong đường thành công.
        import threading  # Dùng đúng loại RLock của main.
        import time  # Server tự cập nhật updatedAt, không tin giờ client.
        class HTTPError(Exception):  # Thay riêng lớp HTTPException để đọc status trong test không có FastAPI.
            def __init__(self, status_code, detail):  # Đúng tham số hàm gốc sử dụng.
                self.status_code = status_code  # Assertion phân biệt 409/428.
        stored = {"alice": {"_revision": 2, "maps": [{"id": "keep"}]}}  # Snapshot chính thức giả.
        written = []  # Theo dõi số lần thực sự ghi.
        namespace = {  # đưa từng phụ thuộc giả vào hàm thật, tách dòng để dễ đọc và tránh nhầm với production
            "Any": object,  # chấp nhận dữ liệu bất kỳ trong annotation của hàm được trích, tránh cần import toàn ứng dụng
            "Request": object,  # kiểu thay thế cho request trong test riêng thân hàm, không đăng ký route FastAPI
            "json": json,  # cung cấp đọc và ghi JSON mà hàm lưu vườn thật sử dụng
            "time": time,  # cung cấp đồng hồ để server trong test tự gắn thời gian cập nhật
            "hashlib": hashlib,  # cung cấp phép băm giống phụ thuộc của hàm server thật
            "HTTPException": HTTPError,  # lớp lỗi giả cho test đọc được mã HTTP mà hàm ném ra
            "_require_account": lambda request, **kwargs: ("alice", {}),  # chỉ trả tài khoản giả trong test; phép này không kiểm tra đăng nhập thật
            "_account_memory_id": lambda username: username,  # dùng tên tài khoản giả làm khóa để theo dõi đúng dữ liệu của bài test
            "_GARDEN_STATE_LOCK": threading.RLock(),  # khóa RLock thật bảo vệ bản trạng thái vườn đang được thử
            "_GARDEN_STATE_CACHE": stored,  # trạng thái vườn giả đã có revision để kiểm tra request cũ không được ghi đè
            "_read_garden_local": lambda user: stored[user],  # đọc đúng bản trạng thái đang lưu trong bộ dữ liệu giả
            "_write_garden_state": lambda user, state: written.append(state),  # ghi vào danh sách kiểm tra để đếm tác dụng phụ, không ghi disk hay cloud thật
            "cloud_sync": SimpleNamespace(is_enabled=lambda: False),  # tắt đồng bộ cloud trong test để không gửi dữ liệu ra ngoài
            "logger": logging.getLogger("test"),  # logger test chỉ ghi nhãn kỹ thuật, không có nội dung chat thật
        }  # vùng biến này chỉ dành cho bài test, không thay các biến của main đang chạy
        save = extracted("_save_garden_request", "main.py", namespace)  # Gọi đúng thân hàm trong patch.
        for expected, status in [(None, 428), (1, 409)]:  # Không baseline hoặc baseline cũ đều không được ghi.
            with self.assertRaises(HTTPError) as error:  # Đọc status thực tế mà hàm ném ra.
                save(object(), {"maps": []}, expected)  # Snapshot trống cố ghi đè cây hiện có.
            self.assertEqual(error.exception.status_code, status)  # Có hành vi phân biệt rõ ràng.
        self.assertEqual(written, [])  # Không có tác dụng phụ từ request bị từ chối.
        result = save(object(), {"maps": [{"id": "new"}], "_revision": 9999}, 2)  # Client không được tự chọn revision trong state.
        self.assertEqual(result["revision"], 3)  # Server tăng từ revision chính thức.
        self.assertEqual(written[0]["_revision"], 3)  # Revision giả 9999 bị thay bằng giá trị server.



class BudgetTests(unittest.TestCase):  # Ngân sách chỉ giới hạn model, không dùng để hủy ghi dữ liệu/SOS.
    def test_rate_units_and_total_call_budget(self):  # Kiểm tra đơn vị quota và cận số lần gọi của một lượt.
        from toi_uu.han_perf.quan_ly_goi_ai import REQUEST_BUDGET, begin_request_budget, reserve_llm_call, rate_scope, retry_wait  # Dùng đúng helper production.
        self.assertEqual(rate_scope(ProviderError(429, "tokens per minute (TPM)")), "TPM")  # Phân biệt quota token/phút.
        self.assertEqual(rate_scope(ProviderError(429, "requests per minute (RPM)")), "RPM")  # Phân biệt quota request/phút.
        error = ProviderError(429, "rate_limit_exceeded")  # Lỗi không nêu đơn vị không được tự đoán.
        error.response = SimpleNamespace(headers={"retry-after": "120"})  # Header yêu cầu nghỉ hai phút.
        self.assertEqual(retry_wait(error), 120)  # Không thử lại sớm hơn thời gian provider yêu cầu.
        previous = REQUEST_BUDGET.set(None)  # Không để test ảnh hưởng context của test sau.
        try:  # Dọn context cả khi assertion thất bại.
            begin_request_budget(max_calls=1, seconds=10)  # Chỉ cho một lời gọi trong fixture này.
            self.assertGreater(reserve_llm_call(), 0)  # Lần đầu còn thời gian.
            with self.assertRaises(RuntimeError):  # Lần hai phải dừng trước mạng.
                reserve_llm_call()  # Không được reset ngân sách ở mỗi node.
        finally:  # ContextVar cần trả lại đúng giá trị trước test.
            REQUEST_BUDGET.reset(previous)  # Không rò bộ đếm giữa các lượt.


if __name__ == "__main__":  # Có thể chạy trực tiếp ngoài unittest discover.
    unittest.main()  # Báo lỗi rõ và mã thoát khác 0 nếu test thất bại.

"""Đầu vào: chunks, Chroma client, embedding; đầu ra: collection đã xác minh.
Hash chứa nội dung và phiên bản thuật toán. Không xóa collection cũ hoặc collection lỗi.
Manifest được đổi tên nguyên tử sau khi kiểm tra; dùng trong một worker/tiến trình ingest.
"""
# Cách dùng: main gọi prepare_collection(client, chunks, hàm_embedding, thư_mục) khi nạp lại kho, không gọi trong mỗi lượt chat.
# Embedding là dãy số đại diện đoạn tài liệu; manifest là file ghi tên index đang dùng để có thể quay lui.
import hashlib  # Nhận biết nội dung thay đổi bằng dấu vân tay SHA-256.
import json  # Lưu manifest nhỏ, không chứa nội dung tài liệu.
import uuid  # Mỗi lần xây mới có tên riêng, không đụng index đang dùng.


def content_version(chunks):  # Thứ tự chunk cũng thuộc phiên bản vì citation dùng số thứ tự.
    payload = json.dumps(["han-hash256-normalize-v1", chunks], ensure_ascii=False).encode("utf-8")  # Đổi chuỗi phiên bản khi đổi normalize/embedding.
    return hashlib.sha256(payload).hexdigest()  # Không dùng hash() Python vì thay đổi giữa các lần chạy.


def prepare_collection(client, chunks, embedding, directory, batch_size=128):  # Chỉ gọi lúc startup hoặc admin ingest.
    version = content_version(chunks)  # Cùng nội dung và thuật toán sẽ tái dùng index.
    manifest_path = directory / "han_active_index.json"  # Con trỏ bền vững tới index đang hoạt động.
    manifest = {}  # Khi chưa có manifest thì dựng mới, không xóa legacy.
    if manifest_path.exists():  # Chỉ đọc file có thật.
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))  # File hỏng phải báo lỗi, không ghi đè mù.
    if manifest.get("version") == version:  # Không tokenize/embed/add lại corpus không đổi.
        collection = client.get_collection(name=manifest["collection"], embedding_function=None)  # Mở đúng collection đã xác minh.
        if collection.count() != len(chunks):  # Manifest khớp nhưng DB mất record thì không dùng âm thầm.
            raise RuntimeError("index_count_mismatch")  # Giữ snapshot RAM cũ và báo admin.
        return collection, version, False  # False nghĩa không xây lại.
    name = "han_" + version[:16] + "_" + uuid.uuid4().hex[:12]  # Không trùng với index cũ hay lần ingest thất bại.
    collection = client.create_collection(name=name, metadata={"hnsw:space": "cosine", "version": version}, embedding_function=None)  # Không dùng delete_collection.
    for start in range(0, len(chunks), batch_size):  # Chia lô để hạn chế peak RAM lúc ingest.
        batch = chunks[start:start + batch_size]  # Giữ nguyên văn và thứ tự chunk.
        collection.add(ids=[f"chunk-{i}" for i in range(start, start + len(batch))], documents=batch, embeddings=embedding(batch))  # Tính cùng vector cũ theo từng lô, không phụ thuộc protocol embedding tự tải model của Chroma.
    if collection.count() != len(chunks):  # Chỉ được chuyển khi tất cả record đã thêm đủ.
        raise RuntimeError("index_build_incomplete")  # Manifest cũ vẫn nguyên vẹn để rollback.
    if chunks:  # Corpus trống không được query n_results=1.
        check = collection.query(query_embeddings=embedding([chunks[0]]), n_results=1)  # Smoke test đường vector trước khi chuyển.
        if not (check.get("ids") or [[]])[0]:  # Count đủ chưa chắc query thành công.
            raise RuntimeError("index_query_failed")  # Không chuyển sang index chưa dùng được.
    temporary = manifest_path.with_suffix(".tmp")  # Một writer ingest được giữ bằng khóa ở main.
    temporary.write_text(json.dumps({"version": version, "collection": name, "previous": manifest.get("collection")}), encoding="utf-8")  # Giữ tên cũ cho rollback thủ công.
    temporary.replace(manifest_path)  # Đổi con trỏ nguyên tử trên cùng filesystem.
    return collection, version, True  # Caller mới được gán snapshot đang phục vụ.
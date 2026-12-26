import json
import tempfile
from pathlib import Path

from bo_kien_thuc import (
    StandardKnowledgeStore,
    analyze_knowledge_query,
    build_knowledge_brief,
    verify_knowledge_answer,
)


def main() -> None:
    query = analyze_knowledge_query("Tại sao kim loại dẫn điện?")
    assert query.subject == "vat_ly"
    assert "explanation" in query.intents

    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        record = {
            "id": "vl-001",
            "subject": "vat_ly",
            "title": "Dẫn điện trong kim loại",
            "content": "Kim loại có các electron tự do có thể chuyển động trong mạng tinh thể.",
            "source": "SGK Vật lí",
            "authority": "textbook",
            "updated_at": "2026-01-01",
            "status": "canonical",
        }
        (root / "vat_ly.jsonl").write_text(
            json.dumps(record, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        store = StandardKnowledgeStore(root)
        hits = store.search("electron tự do trong kim loại dẫn điện", 3)
        assert hits and hits[0]["source"] == "standard_knowledge"

        brief = build_knowledge_brief("Tại sao kim loại dẫn điện?", hits)
        assert brief["source_policy"] == "standard_first"

        verification = verify_knowledge_answer("Kim loại dẫn điện nhờ electron tự do.", hits)
        assert verification.status in {"verified_by_source", "partially_supported"}

    print("OK: bo_kien_thuc smoke test")


if __name__ == "__main__":
    main()

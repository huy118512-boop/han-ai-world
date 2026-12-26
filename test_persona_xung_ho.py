from __future__ import annotations

from pathlib import Path
import tempfile

from bo_nho_nhan_cach import BoNhoNhanCach, trich_xung_ho


def test_addressing_parser() -> None:
    cases = {
        "bây giờ bạn gọi tôi là chồng và tôi gọi bạn là vợ": {"user": "chồng", "assistant": "vợ"},
        "từ giờ bạn gọi tôi là mẹ, tôi gọi Hân là con": {"user": "mẹ", "assistant": "con"},
        "gọi tôi là con": {"user": "con"},
        "tôi gọi Hân là vợ": {"assistant": "vợ"},
        "xưng anh-em": {"assistant": "anh", "user": "em"},
        "xưng hô tớ-cậu": {"assistant": "tớ", "user": "cậu"},
    }
    for text, expected in cases.items():
        got = trich_xung_ho(text)
        assert got == expected, (text, got, expected)


def test_settings_lock_beats_chat_addressing() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        brain = BoNhoNhanCach(Path(tmp) / "prefs.json")
        client_id = "locked-user"

        brain.set_preferences(
            client_id,
            persona_id="tong_tai",
            addressing_mode="custom",
            addressing={"assistant": "vợ", "user": "chồng"},
        )
        observed = brain.observe(client_id, "bây giờ bạn gọi tôi là mẹ và tôi gọi bạn là con")
        assert observed["addressing_updated"] is False
        assert observed["addressing_update_ignored"] is True
        context = brain.get_context(client_id)
        assert context["addressing"] == {"assistant": "vợ", "user": "chồng"}
        assert context["addressing_locked_by_settings"] is True




def test_three_layer_persona_contract() -> None:
    from ban_sac_cot_loi_han import CORE_HAN_PROMPT_BLOCK
    from persona_han import get_persona_prompt

    assert "LỚP 2" in CORE_HAN_PROMPT_BLOCK
    prompt = get_persona_prompt("tong_tai")
    assert "LỚP 3" in prompt
    assert "Safety/Core Engine" in prompt
    assert "Bản chất cốt lõi của Hân" in prompt
    assert "Settings" in prompt

def test_preference_precedence() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        brain = BoNhoNhanCach(Path(tmp) / "prefs.json")
        client_id = "test-user"

        fresh = brain.get_settings(client_id)
        assert fresh["persona_id"] == "tri_ky"
        assert fresh["addressing_mode"] == "persona_default"
        assert fresh["addressing"] == {"assistant": "Hân", "user": "bạn"}

        boss = brain.set_preferences(client_id, persona_id="tong_tai")
        assert boss["effective_persona"] == "tong_tai"
        assert boss["addressing_mode"] == "persona_default"
        assert boss["addressing"] == {"assistant": "tôi", "user": "em"}

        custom = brain.set_preferences(
            client_id,
            addressing_mode="custom",
            addressing={"assistant": "vợ", "user": "chồng"},
        )
        assert custom["addressing_mode"] == "custom"
        assert custom["addressing"] == {"assistant": "vợ", "user": "chồng"}

        maid = brain.set_preferences(client_id, persona_id="maid")
        assert maid["effective_persona"] == "maid"
        assert maid["addressing_mode"] == "custom"
        assert maid["addressing"] == {"assistant": "vợ", "user": "chồng"}

        reset = brain.set_preferences(client_id, addressing_mode="persona_default")
        assert reset["addressing_mode"] == "persona_default"
        assert reset["addressing"] == {"assistant": "Hân", "user": "Master"}

def test_relationship_correction_short_message_updates_both_layers() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        brain = BoNhoNhanCach(Path(tmp) / "prefs.json")
        result = brain.observe("user-1", "là mẹ màaaaa")
        context = brain.get_context("user-1")
        assert result["relationship_updated"] is True
        assert result["addressing_updated"] is True
        assert context["relationship"]["assistant"] == "con"
        assert context["relationship"]["user"] == "mẹ"
        assert context["addressing"] == {"assistant": "con", "user": "mẹ"}


def test_relationship_full_sentence_is_stable() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        brain = BoNhoNhanCach(Path(tmp) / "prefs.json")
        result = brain.observe("user-1", "Hân là con còn tôi là mẹ")
        context = brain.get_context("user-1")
        assert result["relationship_updated"] is True
        assert context["relationship"]["assistant"] == "con"
        assert context["relationship"]["user"] == "mẹ"
        assert context["addressing"] == {"assistant": "con", "user": "mẹ"}


def test_relationship_does_not_override_settings_lock() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        brain = BoNhoNhanCach(Path(tmp) / "prefs.json")
        brain.set_preferences(
            "locked",
            addressing_mode="custom",
            addressing={"assistant": "vợ", "user": "chồng"},
        )
        result = brain.observe("locked", "là mẹ màaaaa")
        context = brain.get_context("locked")
        assert result["relationship_update_ignored"] is True
        assert context["addressing"] == {"assistant": "vợ", "user": "chồng"}


def test_behavior_contract_exists_for_personas() -> None:
    from persona_han import get_persona_behavior, get_persona_prompt
    for persona_id in ("nung_nhiu", "mo_hon", "tri_ky", "con_gai_ngoan", "tong_tai"):
        behavior = get_persona_behavior(persona_id)
        assert behavior["presence"]
        assert behavior["emotion"]
        assert behavior["initiative"]
        prompt = get_persona_prompt(persona_id)
        assert "HỢP ĐỒNG HÀNH VI" in prompt
        assert "LỚP 3" in prompt


if __name__ == "__main__":
    test_addressing_parser()
    test_settings_lock_beats_chat_addressing()
    test_three_layer_persona_contract()
    test_preference_precedence()
    test_relationship_correction_short_message_updates_both_layers()
    test_relationship_full_sentence_is_stable()
    test_relationship_does_not_override_settings_lock()
    test_behavior_contract_exists_for_personas()
    print("OK — persona/xưng hô + quan hệ + behavior contract tests passed")

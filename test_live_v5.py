from __future__ import annotations

import time

import pytest

from xu_ly_phien_truc_tiep import (
    LiveContextRequest,
    LiveEventRequest,
    LiveStore,
    add_event,
    decide,
    infer_intent,
    json_context,
    sanitize_roi,
    update_context,
)


def test_sanitize_roi_clamps_and_stays_inside_frame():
    roi = sanitize_roi({"x": 0.9, "y": 0.8, "w": 0.5, "h": 0.7})
    assert 0 <= roi["x"] <= 1
    assert 0 <= roi["y"] <= 1
    assert 0 <= roi["w"] <= 1 - roi["x"]
    assert 0 <= roi["h"] <= 1 - roi["y"]


def test_intent_inference():
    assert infer_intent("giải bài này") == "exercise_help"
    assert infer_intent("đợi Hân") == "interrupt"
    assert infer_intent("nói lại đi") == "repeat_last"
    assert infer_intent("tiếp đi") == "continue_task"
    assert infer_intent("cậu thấy này không", has_roi=True) == "point_reference"
    assert infer_intent("hôm nay vui quá") == "conversation"
    # Không được nhầm thành ngắt lời
    assert infer_intent("giải bài này cho tớ") == "exercise_help"
    assert infer_intent("cho tớ hỏi nội dung bài") == "conversation"


def test_context_without_roi_clears_old_roi():
    from xu_ly_phien_truc_tiep import STORE
    sid = f"roi-{int(time.time() * 1000)}"
    update_context(LiveContextRequest(session_id=sid, roi={"x": 0.1, "y": 0.1, "w": 0.2, "h": 0.2}), "o")
    assert update_context(LiveContextRequest(session_id=sid), "o")["roi"] is None
    STORE.clear(sid, "o")


def test_add_event_normalizes_unknown_and_tracks_attention_and_roi():
    store_id = f"test-{int(time.time() * 1000)}"
    owner = "owner-a"
    payload = LiveEventRequest(
        session_id=store_id,
        event_type="POINT",
        confidence=0.91,
        x=0.9,
        y=0.8,
        roi={"x": 0.2, "y": 0.3, "w": 0.9, "h": 0.9},
        detail={"label": "worksheet", "bad": object()},
    )
    from xu_ly_phien_truc_tiep import STORE
    state = add_event(payload, owner)
    assert state["recent_events"][-1]["type"] == "point"
    assert state["roi"] == {"x": 0.2, "y": 0.3, "w": 0.8, "h": 0.7}

    attention = LiveEventRequest(session_id=store_id, event_type="attention_camera", confidence=0.8)
    state2 = add_event(attention, owner)
    assert state2["attention"] == "camera"

    with pytest.raises(PermissionError):
        add_event(LiveEventRequest(session_id=store_id, event_type="wave"), "owner-b")

    STORE.clear(store_id, owner)


def test_context_then_router_actions():
    from xu_ly_phien_truc_tiep import STORE

    session_id = f"ctx-{int(time.time() * 1000)}"
    owner = "owner-b"
    payload = LiveContextRequest(
        session_id=session_id,
        transcript="giải bài này giúp tớ",
        speech_state="final",
        task="giải bài toán",
        scene="user đang cầm vở",
        object_hint="bài tập toán",
        attention="camera",
        roi={"x": 0.1, "y": 0.1, "w": 0.4, "h": 0.4},
        task_confidence=0.9,
    )
    state = update_context(payload, owner)
    assert state["intent"] == "exercise_help"

    action = decide(STORE.get(session_id, owner), "")
    assert action["action"] == "capture_roi_and_vision"
    assert action["priority"] >= 90

    context = json_context(state)
    assert "exercise_help" in context
    assert "roi=" in context

    STORE.clear(session_id, owner)


def test_router_interrupt_and_repeat():
    from xu_ly_phien_truc_tiep import STORE, LiveState

    interrupt_state = LiveState("interrupt", "owner")
    interrupt_state.transcript = "dừng lại"
    assert decide(interrupt_state)["action"] == "interrupt_tts"

    repeat_state = LiveState("repeat", "owner")
    repeat_state.transcript = "nói lại đi"
    repeat_state.last_han_reply = "Đây là câu trả lời trước đó."
    assert decide(repeat_state)["action"] == "repeat_last_reply"


def test_empty_context_waits():
    from xu_ly_phien_truc_tiep import LiveState

    state = LiveState("empty", "owner")
    result = decide(state, "")
    assert result["action"] == "wait"
    assert result["priority"] == 0


def test_decide_prefers_explicit_text_over_stale_transcript():
    from xu_ly_phien_truc_tiep import LiveState

    state = LiveState("explicit", "owner")
    state.transcript = "hôm nay vui quá"
    assert decide(state, "dừng lại")["action"] == "interrupt_tts"


def test_people_count_event_and_context():
    from xu_ly_phien_truc_tiep import STORE

    sid = f"ppl-{int(time.time() * 1000)}"
    owner = "owner-p"
    state = add_event(LiveEventRequest(session_id=sid, event_type="people_count", confidence=0.9, detail={"count": 3}), owner)
    assert state["people_count"] == 3
    assert state["recent_events"][-1]["type"] == "people_count"
    assert "people=3" in json_context(state)
    state = update_context(LiveContextRequest(session_id=sid, people_count=2), owner)
    assert state["people_count"] == 2
    STORE.clear(sid, owner)
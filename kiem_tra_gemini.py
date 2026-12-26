"""Kiểm tra Gemini API key/model trước khi chạy web Pure 2D Garden.

- Tải .env nằm cạnh file script.
- Không in toàn bộ API key.
- Thử Gemini Flash với từng key duy nhất tìm được.
- Nếu ít nhất một key gọi Flash thành công, thử bắt tay Gemini Live một lần.
"""
from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env", override=False)

FLASH_MODEL = os.getenv("GEMINI_FLASH_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
LIVE_MODEL = os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live").strip() or "gemini-3.8-live"


def collect_keys() -> list[tuple[str, str]]:
    found: list[tuple[str, str]] = []
    seen: set[str] = set()
    for i in range(1, 8):
        value = os.getenv(f"GEMINI_API_KEY_{i}", "").strip()
        if value and value not in seen:
            found.append((f"GEMINI_API_KEY_{i}", value))
            seen.add(value)
    # Match gemini_service.py: use legacy GEMINI_API_KEY only when no numbered keys exist.
    legacy = os.getenv("GEMINI_API_KEY", "").strip()
    if not found and legacy:
        found.append(("GEMINI_API_KEY", legacy))
    return found


def safe_error(exc: BaseException, keys: list[tuple[str, str]]) -> str:
    msg = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
    for _, key in keys:
        if key:
            msg = msg.replace(key, "[ĐÃ ẨN API KEY]")
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    prefix = f"mã={status}; " if status else ""
    return (prefix + msg[:220]).replace("\n", " ")


def close_sync(client) -> None:
    try:
        close = getattr(client, "close", None)
        if callable(close):
            close()
    except Exception:
        pass


async def test_live(key: str) -> tuple[bool, str]:
    from google import genai

    client = genai.Client(api_key=key)
    try:
        async with client.aio.live.connect(
            model=LIVE_MODEL,
            config={"response_modalities": ["AUDIO"]},
        ):
            return True, "Bắt tay Live API thành công; chưa gửi âm thanh hay tạo câu trả lời."
    except Exception as exc:
        return False, safe_error(exc, [("selected", key)])
    finally:
        try:
            closer = getattr(client.aio, "aclose", None)
            if callable(closer):
                result = closer()
                if asyncio.iscoroutine(result):
                    await result
        except Exception:
            pass
        close_sync(client)


def main() -> int:
    print("=== KIỂM TRA GEMINI TRƯỚC KHI CHẠY WEB ===")
    print(f"Thư mục kiểm tra: {ROOT}")
    print(f"Model Flash: {FLASH_MODEL}")
    print(f"Model Live:  {LIVE_MODEL}")

    keys = collect_keys()
    if not keys:
        print("[THẤT BẠI] Không tìm thấy GEMINI_API_KEY_1..7 hoặc GEMINI_API_KEY trong .env.")
        print("Kiểm tra .env nằm cùng thư mục với main.py và file script này.")
        return 2

    print(f"Đã đọc {len(keys)} key không trùng nhau (không in giá trị key):")
    for name, value in keys:
        suffix = value[-4:] if len(value) >= 4 else "****"
        print(f"  - {name}: ...{suffix}")

    try:
        from google import genai
    except Exception as exc:
        print(f"[THẤT BẠI] Chưa import được google-genai: {type(exc).__name__}: {exc}")
        print('Cài bằng: py -m pip install "google-genai>=2.28.0,<3"')
        return 3

    passed: list[tuple[str, str]] = []
    print("\n--- Thử gọi Gemini Flash (mỗi key 1 yêu cầu nhỏ) ---")
    for name, key in keys:
        client = None
        try:
            client = genai.Client(api_key=key)
            response = client.models.generate_content(
                model=FLASH_MODEL,
                contents="Trả lời đúng một từ: OK",
            )
            answer = (getattr(response, "text", None) or "").strip().replace("\n", " ")
            if not answer:
                print(f"[CẦN KIỂM TRA] {name}: API trả phản hồi nhưng không có văn bản.")
                continue
            print(f"[ĐẠT] {name}: model trả lời được: {answer[:70]}")
            passed.append((name, key))
        except Exception as exc:
            print(f"[LỖI] {name}: {safe_error(exc, keys)}")
        finally:
            if client is not None:
                close_sync(client)

    if not passed:
        print("\n[CHƯA ĐẠT] Không key nào gọi được Gemini Flash. Chưa nên kiểm thử web.")
        return 4

    print("\n--- Thử bắt tay Gemini Live (không gửi audio) ---")
    live_ok, detail = asyncio.run(test_live(passed[0][1]))
    if live_ok:
        print(f"[ĐẠT] {LIVE_MODEL}: {detail}")
    else:
        print(f"[LỖI] {LIVE_MODEL}: {detail}")
        print("Flash chạy được nhưng Live chưa kết nối được; kiểm tra lỗi ở trên trước khi mở web.")
        return 5

    print("\n[THÀNH CÔNG] Flash gọi được và Live bắt tay được. Bây giờ mới nên chạy: py main.py")
    print("Lưu ý: kết quả kiểm tra không đảm bảo quota còn đủ cho sử dụng lâu dài.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

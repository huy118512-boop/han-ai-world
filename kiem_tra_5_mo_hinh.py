"""Kiem tra nhanh 5 model dang cau hinh cho Pure 2D Garden.

Dat file nay cung thu muc voi main.py va .env, sau do chay:
    py kiem_tra_5_mo_hinh.py

Script chi gui prompt ngan de kiem tra kha nang goi model; Gemini Live chi bat
handshake, khong mo mic/khong gui audio. Khong in API key day du.
"""
from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path
from typing import Any

try:
    from dotenv import load_dotenv
except Exception:
    print("[THIEU GOI] Chua co python-dotenv. Chay: py -m pip install python-dotenv")
    raise SystemExit(2)

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env", override=False)

GROQ_MAIN_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip() or "openai/gpt-oss-120b"
GROQ_SMALL_MODEL = os.getenv("GROQ_SMALL_MODEL", "openai/gpt-oss-20b").strip()
GROQ_ROUTER_MODEL = os.getenv("GROQ_ROUTER_MODEL", "qwen/qwen3.8-27b").strip() or "qwen/qwen3.8-27b"
GEMINI_FLASH_MODEL = os.getenv("GEMINI_FLASH_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
GEMINI_LIVE_MODEL = os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live").strip() or "gemini-3.8-live"


def unique(values: list[str]) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()
    for value in values:
        value = value.strip()
        if value and value not in seen:
            result.append(value)
            seen.add(value)
    return result


def collect_groq_keys() -> list[str]:
    keys = unique([os.getenv(f"GROQ_API_KEY_{i}", "") for i in range(1, 8)])
    legacy = os.getenv("GROQ_API_KEY", "").strip()
    if not keys and legacy:
        keys = [legacy]
    return keys


def collect_gemini_keys() -> list[str]:
    keys = unique([os.getenv(f"GEMINI_API_KEY_{i}", "") for i in range(1, 8)])
    legacy = os.getenv("GEMINI_API_KEY", "").strip()
    if not keys and legacy:
        keys = [legacy]
    return keys


def clean_error(exc: BaseException, secrets: list[str]) -> str:
    msg = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
    for secret in secrets:
        if secret:
            msg = msg.replace(secret, "[DA AN API KEY]")
    status = getattr(exc, "status_code", None)
    if status is None:
        status = getattr(exc, "code", None)
    prefix = f"HTTP {status}: " if status else ""
    return (prefix + msg[:240]).replace("\r", " ").replace("\n", " ")


def get_status(exc: BaseException) -> int | None:
    value = getattr(exc, "status_code", None)
    return value if isinstance(value, int) else None


def test_groq_model(model: str, keys: list[str]) -> tuple[bool, str]:
    if not model:
        return False, "Dang tat boi GROQ_SMALL_MODEL trong .env; model nay khong nam trong routing hien tai."
    if not keys:
        return False, "Khong tim thay GROQ_API_KEY_1..7 hoac GROQ_API_KEY trong .env."
    try:
        from groq import Groq
    except Exception as exc:
        return False, f"Khong import duoc goi groq: {type(exc).__name__}. Cai bang: py -m pip install groq"

    last_error = "Khong co phan hoi tu API."
    # Thu key dau tien; chi thu key khac neu key bi tu choi/xac thuc that bai.
    for index, key in enumerate(keys):
        client = None
        try:
            client = Groq(api_key=key, max_retries=0, timeout=25.0)
            response = client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": "Reply with exactly: OK"}],
                max_completion_tokens=64,
            )
            choices = getattr(response, "choices", None) or []
            content = ""
            if choices:
                message = getattr(choices[0], "message", None)
                content = str(getattr(message, "content", None) or "").strip()
            if content:
                content = " ".join(content.split())[:90]
                return True, f"API tra loi thanh cong: {content} (key cau hinh #{index + 1})."
            return True, f"API chap nhan yeu cau nhung khong co text trong phan hoi (key cau hinh #{index + 1}); model co the da dung token cho reasoning."
        except Exception as exc:
            last_error = clean_error(exc, keys)
            status = get_status(exc)
            # Thu key tiep theo chi cho loi key/permission; tranh goi them khi bi quota.
            if status in (401, 403) and index + 1 < len(keys):
                continue
            return False, last_error
        finally:
            try:
                if client is not None:
                    client.close()
            except Exception:
                pass
    return False, last_error


def close_sync(client: Any) -> None:
    try:
        close = getattr(client, "close", None)
        if callable(close):
            close()
    except Exception:
        pass


def test_gemini_flash(keys: list[str]) -> tuple[bool, str, str | None]:
    if not keys:
        return False, "Khong tim thay GEMINI_API_KEY_1..7 hoac GEMINI_API_KEY trong .env.", None
    try:
        from google import genai
    except Exception as exc:
        return False, f"Khong import duoc google-genai: {type(exc).__name__}. Cai bang: py -m pip install \"google-genai>=2.28.0,<3\"", None

    last_error = "Khong co phan hoi tu API."
    for index, key in enumerate(keys):
        client = None
        try:
            client = genai.Client(api_key=key)
            response = client.models.generate_content(
                model=GEMINI_FLASH_MODEL,
                contents="Tra loi dung mot tu: OK",
            )
            answer = " ".join(str(getattr(response, "text", None) or "").split())[:90]
            if answer:
                return True, f"Model tra loi thanh cong: {answer} (key cau hinh #{index + 1}).", key
            return True, f"API chap nhan yeu cau nhung phan hoi khong co text (key cau hinh #{index + 1}).", key
        except Exception as exc:
            last_error = clean_error(exc, keys)
            status = get_status(exc)
            if status in (401, 403) and index + 1 < len(keys):
                continue
            return False, last_error, None
        finally:
            if client is not None:
                close_sync(client)
    return False, last_error, None


async def test_gemini_live(key: str | None, all_keys: list[str]) -> tuple[bool, str]:
    if not key:
        return False, "Bo qua vi Gemini Flash chua goi duoc model/key."
    try:
        from google import genai
    except Exception as exc:
        return False, f"Khong import duoc google-genai: {type(exc).__name__}."

    client = None
    try:
        client = genai.Client(api_key=key)
        async with client.aio.live.connect(
            model=GEMINI_LIVE_MODEL,
            config={"response_modalities": ["AUDIO"]},
        ):
            return True, "Bat tay Live API thanh cong; bai test nay chua gui audio hoac hoi-thoai."
    except Exception as exc:
        return False, clean_error(exc, all_keys)
    finally:
        try:
            if client is not None:
                closer = getattr(client.aio, "aclose", None)
                if callable(closer):
                    result = closer()
                    if asyncio.iscoroutine(result):
                        await result
        except Exception:
            pass
        close_sync(client)


def main() -> int:
    print("=" * 62)
    print(" KIEM TRA 5 MODEL PURE 2D GARDEN - DOC .env, KHONG IN API KEY")
    print("=" * 62)
    print(f"Thu muc: {ROOT}")
    print("Luu y: moi model van ban chi nhan 1 prompt ngan; Live chi bat tay, khong gui audio.\n")

    groq_keys = collect_groq_keys()
    gemini_keys = collect_gemini_keys()
    print(f"Groq key: {len(groq_keys)} key khong trung nhau")
    print(f"Gemini key: {len(gemini_keys)} key khong trung nhau\n")

    tests: list[tuple[str, bool, str]] = []
    # Van thu API GPT-OSS-20B neu GROQ_SMALL_MODEL dang rong, nhung se ghi ro
    # rang app khong su dung no trong routing cho den khi bat lai bien nay.
    small_model_to_test = GROQ_SMALL_MODEL or "openai/gpt-oss-20b"
    groq_models = [
        ("1/5 Groq model nhanh", small_model_to_test),
        ("2/5 Groq model router", GROQ_ROUTER_MODEL),
        ("3/5 Groq model chinh", GROQ_MAIN_MODEL),
    ]
    for label, actual_model in groq_models:
        print(f"--- {label}: {actual_model} ---")
        ok, detail = test_groq_model(actual_model, groq_keys)
        if label.startswith("1/5") and not GROQ_SMALL_MODEL:
            detail += " LUU Y: API duoc thu, nhung GROQ_SMALL_MODEL dang rong nen app dang tat lane model nhanh."
        print(f"{'[DAT]' if ok else '[LOI]'} {detail}\n")
        tests.append((label, ok, detail))

    print(f"--- 4/5 Gemini Flash: {GEMINI_FLASH_MODEL} ---")
    flash_ok, flash_detail, live_key = test_gemini_flash(gemini_keys)
    print(f"{'[DAT]' if flash_ok else '[LOI]'} {flash_detail}\n")
    tests.append(("4/5 Gemini Flash", flash_ok, flash_detail))

    print(f"--- 5/5 Gemini Live: {GEMINI_LIVE_MODEL} ---")
    live_ok, live_detail = asyncio.run(test_gemini_live(live_key, gemini_keys))
    print(f"{'[DAT]' if live_ok else '[LOI]'} {live_detail}\n")
    tests.append(("5/5 Gemini Live", live_ok, live_detail))

    passed = sum(1 for _, ok, _ in tests if ok)
    tested = len(tests)
    print("=" * 62)
    print(f"KET QUA: {passed}/{tested} model muc tieu da kiem tra dat.")
    print("[DAT] = goi API model thanh cong hoac bat tay Live thanh cong ngay luc kiem tra.")
    print("Luu y: model co API DAT nhung lane routing bi tat thi chua duoc app tu dong su dung.")
    print("Ket qua khong dam bao quota con du cho su dung lau dai hay luong web mic/loa da hoat dong.")
    print("=" * 62)

    # Tinh ket qua chi thanh cong neu ca 5 model muc tieu deu duoc bat va thu dat.
    return 0 if passed == tested else 1


if __name__ == "__main__":
    raise SystemExit(main())

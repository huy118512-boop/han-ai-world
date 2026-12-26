# SO DO HOAT DONG (ASCII) - chi la comment, khong anh huong code:
#
#   Dau vao: van ban + cam xuc (tuy chon) / story_plan (tuy chon)
#       |
#       v
#   Lam sach van ban -> chon cam xuc -> chon style (role/intensity/pace)
#       |
#       v
#   Xin luot Semaphore -> Edge TTS doc va tra cac chunk am thanh
#       |
#       +---- Che do don: gom chunk -> bytes MP3 + VoiceStyle
#       |
#       +---- Story Mode: tao MP3 tung unit -> thu ghep bang ffmpeg
#                                      |
#                              ffmpeg loi/khong co?
#                                      |
#                         Noi bytes cac unit (fallback)
#                                      |
#   Dau ra: audio bytes + VoiceStyle (+ metadata neu la Story Mode)
#

"""
han_voice_engine_v4.py — Voice Engine V4 cho Trương Gia Hân.

Mục tiêu:
- Giữ giọng vi-VN-HoaiMyNeural làm mặc định.
- Hỗ trợ emotion/prosody/acting theo từng unit.
- Hỗ trợ STORY MODE: mỗi câu/cảnh có cảm xúc + nhịp riêng rồi ghép thành
  một file MP3 duy nhất.
- Không bắt buộc ffmpeg; nếu có ffmpeg thì merge sạch, nếu không có thì
  fallback nối MP3 units để vẫn có audio.
- Không gọi LLM, nhẹ cho Render Free.
"""

from __future__ import annotations  # nạp các tính năng chú thích kiểu mới của Python

import asyncio  # chạy tác vụ bất đồng bộ, không chặn toàn bộ chương trình
import io  # tạo vùng đệm byte để gom dữ liệu âm thanh trong RAM
import math  # thư viện toán học; hiện file chưa gọi trực tiếp hàm math nào
import os  # đọc biến môi trường để lấy cấu hình server
import re  # xử lý biểu thức chính quy để làm sạch và nhận diện văn bản
import shutil  # tìm và kiểm tra chương trình bên ngoài như ffmpeg
import subprocess  # chạy lệnh hệ điều hành như ffmpeg
import tempfile  # tạo thư mục tạm để chứa các đoạn MP3
from dataclasses import dataclass, asdict  # tạo lớp dữ liệu gọn và chuyển dataclass thành dict
from pathlib import Path  # làm việc với đường dẫn file theo cách độc lập hệ điều hành
from typing import Any  # dùng Any cho dữ liệu có thể có nhiều kiểu

try:  # thử nạp thư viện chuyển văn bản thành giọng nói
    import edge_tts  # type: ignore  # nạp Edge TTS; type: ignore chỉ tắt cảnh báo kiểu của công cụ kiểm tra
except Exception:  # pragma: no cover - môi trường chưa cài dependency  # nếu thư viện chưa cài hoặc lỗi khi import thì chuyển sang chế độ không khả dụng
    edge_tts = None  # đặt None để các hàm phía dưới có thể kiểm tra thư viện đã sẵn sàng chưa


DEFAULT_VOICE = os.getenv("HAN_TTS_VOICE", "vi-VN-HoaiMyNeural").strip() or "vi-VN-HoaiMyNeural"  # đọc tên giọng từ môi trường; nếu không có thì dùng giọng Hoài My tiếng Việt
DEFAULT_RATE = os.getenv("HAN_TTS_RATE", "-2%").strip() or "-2%"  # đọc tốc độ mặc định; biến này được khai báo nhưng profile bên dưới đang cấp rate trực tiếp
DEFAULT_PITCH = os.getenv("HAN_TTS_PITCH", "+1Hz").strip() or "+1Hz"  # đọc cao độ mặc định; biến này được khai báo nhưng profile bên dưới đang cấp pitch trực tiếp
DEFAULT_VOLUME = os.getenv("HAN_TTS_VOLUME", "+0%").strip() or "+0%"  # đọc âm lượng mặc định; biến này được khai báo nhưng profile bên dưới đang cấp volume trực tiếp


@dataclass(frozen=True)  # đánh dấu đây là lớp dữ liệu tự tạo bằng dataclass và không cho sửa sau khi tạo
class VoiceStyle:  # định nghĩa cấu hình phong cách giọng đọc
    emotion: str  # tên cảm xúc đang áp dụng, ví dụ happy hoặc sad
    rate: str  # tốc độ đọc, thường biểu diễn bằng phần trăm
    pitch: str  # cao độ giọng, thường biểu diễn bằng Hz
    volume: str  # mức âm lượng, thường biểu diễn bằng phần trăm
    role: str = "narration"  # vai trò diễn đạt, mặc định là lời kể
    intensity: float = 0.5  # độ mạnh của cách thể hiện, dự kiến trong khoảng 0 đến 1
    pace: str = "medium"  # nhịp đọc: chậm, vừa hoặc nhanh

    def to_dict(self) -> dict[str, Any]:  # chuyển đối tượng VoiceStyle thành từ điển để dễ trả dữ liệu hoặc lưu JSON
        return asdict(self)  # asdict tự lấy các trường của dataclass, không phải tự viết từng trường


_EMOTION_PROFILES: dict[str, VoiceStyle] = {  # bảng cấu hình thông số giọng tương ứng từng cảm xúc
    "default": VoiceStyle("default", "-2%", "+1Hz", "+0%"),  # giọng bình thường: hơi chậm, cao độ nhích nhẹ, âm lượng chuẩn
    "laugh": VoiceStyle("laugh", "+9%", "+3Hz", "+0%"),  # cười: tăng tốc và nâng cao độ để nghe vui hơn
    "happy": VoiceStyle("happy", "+4%", "+2Hz", "+0%"),  # vui: tăng tốc và nâng cao độ ở mức vừa
    "love": VoiceStyle("love", "-1%", "+1Hz", "+0%"),  # yêu thương: nhịp gần mặc định, giọng nhẹ nhàng
    "cute": VoiceStyle("cute", "+3%", "+3Hz", "+0%"),  # dễ thương: tăng nhẹ tốc độ và cao độ
    "sad": VoiceStyle("sad", "-9%", "-3Hz", "-2%"),  # buồn: giảm tốc độ, hạ cao độ và âm lượng
    "scared": VoiceStyle("scared", "+2%", "+3Hz", "-1%"),  # sợ hãi: tăng nhẹ tốc độ và cao độ, hạ âm lượng
    "angry": VoiceStyle("angry", "+8%", "+0Hz", "+1%"),  # tức giận: tăng tốc độ và âm lượng
    "shy": VoiceStyle("shy", "-3%", "+2Hz", "-1%"),  # ngại ngùng: giảm tốc độ, tăng cao độ nhẹ và hạ âm lượng
    "proud": VoiceStyle("proud", "+1%", "+1Hz", "+1%"),  # tự hào: nhích nhẹ tốc độ, cao độ và âm lượng
    "touched": VoiceStyle("touched", "-5%", "-1Hz", "+0%"),  # xúc động: đọc chậm hơn và hạ cao độ nhẹ
    "silly": VoiceStyle("silly", "+7%", "+4Hz", "+0%"),  # tinh nghịch: tăng tốc độ và cao độ rõ hơn
}

_ROLE_ADJUSTMENTS: dict[str, dict[str, str]] = {  # bảng tinh chỉnh thêm theo vai diễn, độc lập với cảm xúc
    "narration": {},  # lời kể không cộng thêm điều chỉnh riêng
    "dialogue": {"rate": "+1%"},  # hội thoại tăng tốc nhẹ để lời thoại tự nhiên hơn
    "whisper": {"rate": "-8%", "pitch": "-2Hz", "volume": "-3%"},  # thì thầm: giảm tốc, hạ giọng và giảm âm lượng
    "suspense": {"rate": "-4%", "pitch": "+2Hz", "volume": "-2%"},  # hồi hộp: chậm lại, nâng cao độ và hạ âm lượng
    "action": {"rate": "+6%", "pitch": "+1Hz", "volume": "+2%"},  # hành động: tăng tốc, cao độ và âm lượng
    "ending": {"rate": "-6%", "pitch": "-1Hz"},  # kết thúc: giảm tốc và hạ cao độ để tạo cảm giác lắng lại
}

_SUPPORTED_EMOTIONS = tuple(_EMOTION_PROFILES.keys())  # tạo danh sách cảm xúc hợp lệ từ các khóa trong bảng profile


# Lý do: dùng regex để kiểm tra cả số lẫn đơn vị trong một lần; không tách chuỗi thủ công vì dễ sai với số âm/số thập phân.
def _parse_signed_number(value: str, default: float = 0.0) -> tuple[float, str]:  # đổi chuỗi có dấu cộng/trừ và đơn vị thành số + đơn vị
    match = re.match(r"\s*([+-]?[0-9]+(?:\.[0-9]+)?)(%|Hz)\s*$", value or "")  # regex lấy số có thể âm/dương/thập phân và đơn vị % hoặc Hz
    if not match:  # nếu chuỗi sai định dạng thì không cố chuyển đổi
        return default, ""  # trả về giá trị mặc định và đơn vị rỗng khi chuỗi không hợp lệ
    try:  # chỉ chuyển số sau khi đã kiểm tra regex hợp lệ
        return float(match.group(1)), match.group(2)  # trả về phần số dạng float cùng đơn vị đi kèm
    except ValueError:  # bắt lỗi nếu phần số vẫn không chuyển được thành float
        return default, match.group(2)  # khi lỗi thì trả số mặc định nhưng giữ lại đơn vị đã nhận diện


def _format_value(number: float, unit: str) -> str:  # đổi số và đơn vị thành chuỗi theo định dạng Edge TTS cần
    rounded = int(round(number))  # làm tròn về số nguyên để thông số gọn và dễ đọc
    sign = "+" if rounded >= 0 else ""  # thêm dấu cộng cho số không âm, số âm giữ dấu trừ sẵn có
    return f"{sign}{rounded}{unit}"  # ghép dấu, số và đơn vị thành chuỗi như +2% hoặc -1Hz


# Lý do: tính trên số rồi mới định dạng lại; không cộng/trừ trực tiếp chuỗi vì chuỗi như +2% không thể tính toán an toàn.
def _adjust_profile(style: VoiceStyle, role: str, intensity: float = 0.5, pace: str = "medium") -> VoiceStyle:  # kết hợp cảm xúc với vai diễn, độ mạnh và nhịp để tạo style cuối
    intensity = max(0.0, min(1.0, float(intensity)))  # ép intensity về 0..1 để tránh đầu vào quá nhỏ hoặc quá lớn
    adj = _ROLE_ADJUSTMENTS.get(role, {})  # lấy phần điều chỉnh theo role; role lạ thì dùng dict rỗng
    rate_num, rate_unit = _parse_signed_number(style.rate, 0.0)  # tách tốc độ gốc thành số và đơn vị để tính toán được
    pitch_num, pitch_unit = _parse_signed_number(style.pitch, 0.0)  # tách cao độ gốc thành số và đơn vị
    volume_num, volume_unit = _parse_signed_number(style.volume, 0.0)  # tách âm lượng gốc thành số và đơn vị

    for key, target in adj.items():  # duyệt từng thông số cần cộng thêm theo vai diễn
        if key == "rate":  # xử lý riêng trường hợp điều chỉnh tốc độ
            n, u = _parse_signed_number(target, 0.0); rate_num += n * (0.65 + 0.35 * intensity); rate_unit = u or rate_unit  # đọc số và đơn vị; cộng mức role theo hệ số 0.65..1.0; intensity cao tác động mạnh hơn nhưng intensity=0 vẫn còn 65%
        elif key == "pitch":  # xử lý riêng trường hợp điều chỉnh cao độ
            n, u = _parse_signed_number(target, 0.0); pitch_num += n * (0.65 + 0.35 * intensity); pitch_unit = u or pitch_unit  # cộng mức cao độ theo vai diễn và độ mạnh
        elif key == "volume":  # xử lý riêng trường hợp điều chỉnh âm lượng
            n, u = _parse_signed_number(target, 0.0); volume_num += n * (0.65 + 0.35 * intensity); volume_unit = u or volume_unit  # cộng mức âm lượng theo vai diễn và độ mạnh

    if pace == "fast":  # nếu yêu cầu nhịp nhanh thì tăng tốc độ thêm
        rate_num += 2.0  # cộng thêm 2 đơn vị tốc độ
    elif pace == "slow":  # nếu yêu cầu nhịp chậm thì giảm tốc độ thêm
        rate_num -= 2.0  # trừ 2 đơn vị tốc độ

    # Giữ trong biên an toàn để Edge TTS không bị prosody quá cực đoan.
    rate_num = max(-18.0, min(18.0, rate_num))  # chặn tốc độ trong khoảng -18% đến +18%
    pitch_num = max(-6.0, min(7.0, pitch_num))  # chặn cao độ trong khoảng -6Hz đến +7Hz
    volume_num = max(-4.0, min(4.0, volume_num))  # chặn âm lượng trong khoảng -4% đến +4%

    return VoiceStyle(  # tạo style mới thay vì sửa style gốc; phù hợp dataclass frozen
        emotion=style.emotion,  # giữ nguyên cảm xúc đã chọn
        rate=_format_value(rate_num, rate_unit or "%"),  # đưa tốc độ đã tính về chuỗi có đơn vị; mặc định đơn vị %
        pitch=_format_value(pitch_num, pitch_unit or "Hz"),  # đưa cao độ đã tính về chuỗi có đơn vị; mặc định đơn vị Hz
        volume=_format_value(volume_num, volume_unit or "%"),  # đưa âm lượng đã tính về chuỗi có đơn vị; mặc định đơn vị %
        role=role,  # ghi lại vai diễn đang áp dụng
        intensity=intensity,  # ghi độ mạnh sau khi đã giới hạn về 0..1
        pace=pace,  # ghi nhịp đọc đang áp dụng
    )


class VoiceEngineV4:  # lớp điều phối toàn bộ việc tạo giọng nói của dự án
    def __init__(self) -> None:  # hàm khởi tạo, chạy khi tạo VoiceEngineV4()
        self.voice = DEFAULT_VOICE  # lưu tên giọng sẽ dùng để đọc
        self.enabled = edge_tts is not None  # bật/tắt theo việc import Edge TTS thành công hay không
        self.available = self.enabled  # cờ báo dịch vụ có thể tạo âm thanh hay không
        self.prosody_enabled = True  # đặt cờ cấu hình cho xử lý prosody (tốc độ/cao độ/âm lượng); trong file này chỉ khởi tạo cờ
        self.acting_enabled = True  # đặt cờ cấu hình cho diễn đạt theo vai/cảm xúc; trong file này chỉ khởi tạo cờ
        self.semantic_enabled = True  # bật cờ nhận diện ý nghĩa/cảm xúc từ nội dung
        self.segmented = True  # đặt cờ cho biết engine hỗ trợ chia nội dung thành từng đoạn
        self.seamless_merge = True  # đặt cờ cho biết engine hỗ trợ ghép các đoạn thành một file liền
        self.crossfade_enabled = bool(shutil.which("ffmpeg")) and os.getenv("HAN_TTS_CROSSFADE", "false").strip().lower() in {"1", "true", "yes"}  # chỉ bật cờ crossfade khi có ffmpeg và biến môi trường cho phép; phần ghép hiện tại chưa thực hiện crossfade
        self.max_units_per_reply = max(4, int(os.getenv("HAN_TTS_MAX_UNITS", "24")))  # giới hạn số unit trong một phản hồi; tối thiểu 4, mặc định 24
        self.supported_emotions = _SUPPORTED_EMOTIONS  # công bố các cảm xúc engine chấp nhận
        # Giới hạn số lần TTS đồng thời để nhiều người dùng không tạo vô hạn request.
        # Có thể chỉnh qua HAN_TTS_MAX_CONCURRENT (mặc định 4, giới hạn 1..8).
        try:  # thử đọc giới hạn số tác vụ TTS chạy cùng lúc từ môi trường
            max_concurrent = int(os.getenv("HAN_TTS_MAX_CONCURRENT", "4"))  # lấy số đồng thời; mặc định 4 nếu chưa cấu hình
        except (TypeError, ValueError):  # nếu cấu hình không phải số thì rơi vào nhánh xử lý lỗi
            max_concurrent = 4  # dùng mức mặc định 4 để server vẫn khởi động
        self.max_concurrent_syntheses = max(1, min(8, max_concurrent))  # giới hạn đồng thời từ 1 đến 8 để tránh tạo quá nhiều kết nối
        try:  # thử đọc thời gian tối đa chờ đến lượt tạo âm thanh
            self.synth_queue_wait_seconds = max(1.0, min(45.0, float(os.getenv("HAN_TTS_QUEUE_WAIT_SECONDS", "15"))))  # giới hạn thời gian chờ trong khoảng 1..45 giây; mặc định 15 giây
        except (TypeError, ValueError):  # nếu giá trị cấu hình sai kiểu hoặc không đổi được sang số thì dùng mặc định
            self.synth_queue_wait_seconds = 15.0  # thời gian chờ mặc định khi cấu hình lỗi
        self._synth_semaphore = asyncio.Semaphore(self.max_concurrent_syntheses)  # Semaphore đếm số lượt tạo audio đang được phép chạy đồng thời

    # Lý do: dùng Semaphore để giới hạn số request TTS chạy cùng lúc; không cho chạy vô hạn vì server có thể quá tải.
    async def _acquire_synthesis_slot(self) -> None:  # hàm bất đồng bộ xin một suất xử lý TTS
        """Bound wait time so peak traffic cannot make TTS requests wait forever."""  # docstring: không để request chờ vô thời hạn khi server đông
        try:  # bắt đầu vùng có thể phát sinh timeout
            await asyncio.wait_for(  # chờ semaphore nhưng đặt hạn chờ tối đa
                self._synth_semaphore.acquire(),  # xin một suất từ bộ giới hạn tác vụ đồng thời
                timeout=self.synth_queue_wait_seconds,  # thời gian chờ tối đa đã cấu hình
            )
        except asyncio.TimeoutError as exc:  # bắt trường hợp hết thời gian chờ
            raise asyncio.TimeoutError(  # ném lại TimeoutError với thông báo dễ hiểu cho phía gọi
                "Hân đang tạo âm thanh cho nhiều người. Tin nhắn chữ vẫn có thể xem; hãy thử đọc lại sau."  # nội dung báo người dùng thử lại sau; không làm mất khả năng xem tin nhắn chữ
            ) from exc  # giữ nguyên nguyên nhân timeout ban đầu để tiện truy vết lỗi

    @property  # đánh dấu đây là property để đọc như thuộc tính, không cần gọi hàm
    def semantic_chunking_enabled(self) -> bool:  # trả về trạng thái chia câu/đoạn theo ngữ nghĩa
        return self.semantic_enabled  # dùng lại cờ semantic_enabled làm nguồn dữ liệu duy nhất

    # Lý do: chuẩn hóa trước khi gửi TTS để tránh đọc cả tag/emoji/ký tự rác; không sửa văn bản gốc ở nơi gọi.
    def clean_text(self, text: str) -> str:  # làm sạch văn bản trước khi gửi sang bộ đọc
        cleaned = str(text or "").replace("|||", ". ")  # đưa kiểu đầu vào về chuỗi; đổi dấu phân cách đặc biệt thành dấu chấm
        cleaned = re.sub(r"\[[A-Z_]+:[^\]]+\]", " ", cleaned, flags=re.IGNORECASE)  # xóa các thẻ điều khiển dạng [TAG:giá trị], không phân biệt hoa thường
        cleaned = re.sub(r"\s*\[(?:SKIN|EMOTION):[a-z_]+\]\s*$", "", cleaned, flags=re.IGNORECASE)  # xóa thẻ SKIN/EMOTION ở cuối chuỗi để không đọc chúng thành tiếng
        cleaned = re.sub(r"[\U0001F300-\U0001FAFF\U00002600-\U000026FF\U00002700-\U000027BF\U0001F1E6-\U0001F1FF\U00002190-\U000021FF\U00002B00-\U00002BFF\U0001F900-\U0001F9FF\uFE0F\u200D]+", " ", cleaned)  # loại emoji và nhiều ký tự biểu tượng để giọng đọc tập trung vào chữ
        cleaned = re.sub(r"[\r\n\t]+", " ", cleaned)  # đổi xuống dòng, tab thành dấu cách để văn bản thành một dòng
        cleaned = re.sub(r"\s*[-–—•]\s+", ". ", cleaned)  # đổi gạch đầu dòng thành dấu chấm để tạo điểm ngắt khi đọc
        cleaned = re.sub(r"!{2,}", "!", cleaned)  # rút nhiều dấu ! liên tiếp về một dấu
        cleaned = re.sub(r"\?{2,}", "?", cleaned)  # rút nhiều dấu ? liên tiếp về một dấu
        cleaned = re.sub(r"\.{4,}", "...", cleaned)  # rút từ bốn dấu chấm trở lên thành dấu ba chấm
        cleaned = re.sub(r"\s+([,.;!?])", r"\1", cleaned)  # bỏ khoảng trắng thừa đứng trước dấu câu
        cleaned = re.sub(r"([,.;!?])([^\s])", r"\1 \2", cleaned)  # thêm khoảng trắng sau dấu câu nếu chữ tiếp theo dính liền
        cleaned = re.sub(r"\s+", " ", cleaned)  # gom nhiều khoảng trắng liên tiếp thành một khoảng trắng
        return cleaned.strip()  # xóa khoảng trắng ở đầu và cuối nội dung rồi trả kết quả

    # Lý do: nhận diện bằng từ khóa giúp chạy nhẹ và không cần gọi LLM; đổi lại đây là suy đoán theo luật, không hiểu ngữ cảnh sâu.
    def _emotion_from_text(self, text: str) -> str:  # đoán cảm xúc dựa trên các từ khóa xuất hiện trong câu
        low = (text or "").lower()  # chuyển về chữ thường để so khớp không phân biệt hoa/thường
        rules = (  # danh sách luật nhận diện; thứ tự luật ảnh hưởng kết quả nếu trùng từ khóa
            ("laugh", ("haha", "buồn cười", "cười xỉu", "😂", "🤣")),  # gặp từ liên quan tiếng cười thì gán cảm xúc laugh
            ("happy", ("vui", "hạnh phúc", "phấn khích", "tuyệt vời")),  # gặp từ tích cực thì gán happy
            ("sad", ("buồn", "khóc", "đau lòng", "cô đơn")),  # gặp từ buồn/khóc thì gán sad
            ("scared", ("sợ", "kinh dị", "lạnh gáy", "rùng mình", "ma quái")),  # gặp từ sợ hãi/kinh dị thì gán scared
            ("angry", ("giận", "tức", "phẫn nộ", "quát")),  # gặp từ tức giận thì gán angry
            ("touched", ("cảm động", "xúc động", "rưng rưng")),  # gặp từ xúc động thì gán touched
            ("love", ("yêu", "thương", "ôm", "trái tim")),  # gặp từ yêu thương thì gán love
            ("cute", ("dễ thương", "đáng yêu")),  # gặp từ dễ thương thì gán cute
            ("proud", ("tự hào", "chiến thắng", "can đảm")),  # gặp từ tự hào/chiến thắng thì gán proud
            ("silly", ("lú", "ngốc", "lầy", "ngơ")),  # gặp từ ngốc nghếch/tinh nghịch thì gán silly
        )
        for emotion, keys in rules:  # kiểm tra từng nhóm cảm xúc theo thứ tự đã khai báo
            if any(k in low for k in keys):  # chỉ cần một từ khóa của nhóm xuất hiện là nhóm đó khớp
                return emotion  # trả về tên cảm xúc đầu tiên khớp
        return "default"  # không tìm thấy từ khóa nào thì dùng cảm xúc trung tính

    def resolve_emotion(self, text: str, requested_emotion: str | None = None) -> tuple[str, str]:  # ưu tiên cảm xúc người gọi chỉ định; nếu không hợp lệ thì tự đoán
        emotion = (requested_emotion or "").strip().lower()  # chuẩn hóa cảm xúc yêu cầu bằng cách bỏ khoảng trắng và chuyển chữ thường
        if emotion not in self.supported_emotions:  # kiểm tra cảm xúc có nằm trong danh sách hỗ trợ không
            emotion = self._emotion_from_text(text)  # nếu không hợp lệ thì suy ra cảm xúc từ nội dung câu
        return emotion, text  # trả về cảm xúc cuối cùng và văn bản gốc đã nhận

    def style_for(  # lấy bộ thông số giọng hoàn chỉnh theo cảm xúc và kiểu diễn đạt
        self,  # self là chính đối tượng VoiceEngineV4 đang gọi phương thức
        emotion: str | None = None,  # cảm xúc đầu vào có thể bỏ trống
        *,  # dấu * buộc các tham số phía sau phải truyền bằng tên
        role: str = "narration",  # vai diễn mặc định là narration
        intensity: float = 0.5,  # độ mạnh mặc định ở mức trung bình
        pace: str = "medium",  # nhịp mặc định là vừa
    ) -> VoiceStyle:  # hàm trả về một đối tượng cấu hình VoiceStyle
        key = (emotion or "default").lower()  # chuẩn hóa tên cảm xúc; không truyền thì dùng default
        base = _EMOTION_PROFILES.get(key, _EMOTION_PROFILES["default"])  # lấy profile tương ứng; cảm xúc lạ thì lấy profile mặc định
        return _adjust_profile(base, role, intensity, pace)  # áp dụng thêm vai diễn, độ mạnh và nhịp lên profile gốc

    # Lý do: đọc stream theo chunk để nhận audio bất đồng bộ; không cần chờ ghép một phản hồi lớn mới bắt đầu thu dữ liệu.
    async def _synthesize_bytes(self, text: str, style: VoiceStyle) -> bytes:  # gọi Edge TTS và thu toàn bộ dữ liệu MP3 thành bytes
        if not self.available or edge_tts is None:  # kiểm tra cả cờ khả dụng và việc thư viện thực sự đã được nạp
            raise RuntimeError("edge-tts chưa được cài trên server")  # báo lỗi rõ ràng nếu server chưa cài Edge TTS
        communicate = edge_tts.Communicate(  # tạo đối tượng giao tiếp với dịch vụ Edge TTS
            text=text,  # nội dung văn bản cần đọc
            voice=self.voice,  # tên giọng đọc đã chọn
            rate=style.rate,  # tốc độ đọc theo style
            volume=style.volume,  # âm lượng theo style
            pitch=style.pitch,  # cao độ theo style
        )
        buffer = io.BytesIO()  # tạo bộ đệm byte trong RAM, không cần ghi từng chunk ra file
        async for chunk in communicate.stream():  # đọc luồng dữ liệu trả về theo từng chunk bất đồng bộ
            if chunk.get("type") == "audio":  # chỉ xử lý chunk có loại là audio, bỏ các loại sự kiện khác
                data = chunk.get("data") or b""  # lấy dữ liệu âm thanh; nếu thiếu thì dùng bytes rỗng
                if data:  # chỉ ghi khi chunk thực sự có dữ liệu
                    buffer.write(data)  # ghép chunk âm thanh vào bộ đệm theo đúng thứ tự nhận
        return buffer.getvalue()  # trả toàn bộ dữ liệu audio đã gom thành bytes

    # Lý do: bọc xin/trả Semaphore quanh mỗi lần tạo audio để giới hạn tải; finally bảo đảm trả lượt kể cả khi TTS phát sinh lỗi.
    async def synthesize(self, text: str, requested_emotion: str | None = None):  # hàm tạo audio cho một đoạn văn bản đơn
        cleaned = self.clean_text(text)  # làm sạch văn bản trước khi xử lý
        if not cleaned:  # không tiếp tục nếu sau làm sạch không còn nội dung
            raise ValueError("TTS text rỗng")  # báo lỗi đầu vào rỗng thay vì gọi dịch vụ vô ích
        emotion, _ = self.resolve_emotion(cleaned, requested_emotion)  # chọn cảm xúc được yêu cầu hoặc tự nhận diện
        style = self.style_for(emotion)  # tạo style tương ứng với cảm xúc đã chọn
        await self._acquire_synthesis_slot()  # xin một suất từ semaphore trước khi gọi TTS
        try:  # dù tạo thành công hay lỗi thì vẫn phải trả lại suất semaphore
            data = await self._synthesize_bytes(cleaned, style)  # gọi Edge TTS và nhận dữ liệu âm thanh
        finally:  # khối finally luôn chạy để dọn tài nguyên
            self._synth_semaphore.release()  # nhả semaphore để request khác được xử lý; tránh khóa nghẽn
        return data, style  # trả về dữ liệu MP3 và style đã dùng

    @staticmethod  # đánh dấu hàm tiện ích không cần tạo đối tượng VoiceEngineV4
    # Lý do: thử copy MP3 trước để nhanh và tránh mã hóa lại; chỉ re-encode khi cách copy không thành công.
    def _write_concat_file(paths: list[Path], target: Path) -> bool:  # ghép nhiều file MP3 bằng ffmpeg, trả True nếu thành công
        ffmpeg = shutil.which("ffmpeg")  # tìm đường dẫn thực thi ffmpeg trong máy chủ
        if not ffmpeg or not paths:  # không có ffmpeg hoặc danh sách file rỗng thì không thể ghép theo cách này
            return False  # báo ghép thất bại để hàm gọi chuyển sang phương án dự phòng
        list_file = target.with_suffix(".txt")  # tạo tên file danh sách có cùng tên gốc với file đích nhưng đuôi .txt
        list_file.write_text("\n".join("file '" + p.as_posix().replace("'", "'\\''") + "'" for p in paths), encoding="utf-8")  # ghi danh sách file theo cú pháp concat của ffmpeg; xử lý dấu nháy trong đường dẫn
        commands = [  # chuẩn bị các lệnh ffmpeg theo thứ tự ưu tiên
            [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(list_file), "-c:a", "copy", str(target)],  # thử ghép không mã hóa lại để nhanh và giữ nguyên chất lượng nguồn
            [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(list_file), "-c:a", "libmp3lame", "-q:a", "5", str(target)],  # nếu copy thất bại thì thử giải mã/mã hóa MP3 lại với libmp3lame
        ]
        try:  # bắt đầu thử từng phương án ghép file
            for cmd in commands:  # chạy lần lượt các lệnh ffmpeg đã chuẩn bị
                proc = subprocess.run(cmd, capture_output=True, timeout=30, check=False)  # chạy tiến trình tối đa 30 giây; thu stdout/stderr và không tự ném lỗi theo mã thoát
                if proc.returncode == 0 and target.exists() and target.stat().st_size > 0:  # chỉ coi thành công khi mã thoát bằng 0 và file đích tồn tại, có dữ liệu
                    return True  # báo ghép thành công cho hàm gọi
        except Exception:  # bắt lỗi khi chạy ffmpeg hoặc thao tác file gặp sự cố
            return False  # báo thất bại để bên gọi dùng fallback
        finally:  # finally luôn dọn file danh sách dù ghép thành công hay thất bại
            try:  # thử xóa file danh sách tạm
                list_file.unlink(missing_ok=True)  # xóa file .txt tạm; missing_ok tránh lỗi nếu file đã mất
            except Exception:  # nếu xóa file tạm cũng lỗi thì không làm hỏng kết quả chính
                pass  # bỏ qua lỗi dọn dẹp phụ
        return False  # trả False nếu không có lệnh nào ghép thành công

    # Lý do: tách story thành unit để mỗi cảnh có cảm xúc/nhịp riêng; không dùng một style chung vì sẽ làm mất khác biệt giữa các cảnh.
    async def synthesize_story(  # hàm tạo audio cho nội dung dạng câu chuyện gồm nhiều unit
        self,  # self là chính đối tượng VoiceEngineV4 đang xử lý câu chuyện
        text: str,  # toàn bộ văn bản câu chuyện đầu vào
        *,  # dấu * yêu cầu các tham số phía sau phải truyền bằng tên
        story_plan: dict[str, Any] | None = None,  # kế hoạch chia đoạn/cảnh và cấu hình từng unit; có thể không truyền
        requested_emotion: str | None = None,  # cảm xúc dự phòng nếu kế hoạch không nêu cảm xúc cho unit
    ) -> tuple[bytes, VoiceStyle, dict[str, Any]]:  # trả bytes audio, style cuối cùng và metadata mô tả kết quả
        cleaned = self.clean_text(text)  # làm sạch toàn bộ văn bản câu chuyện
        if not cleaned:  # kiểm tra nội dung sau làm sạch
            raise ValueError("Story TTS text rỗng")  # báo lỗi nếu câu chuyện không có chữ để đọc
        if not self.available:  # kiểm tra dịch vụ Edge TTS đã sẵn sàng chưa
            raise RuntimeError("edge-tts chưa được cài trên server")  # dừng sớm nếu chưa cài Edge TTS, tránh lỗi sâu hơn

        plan = story_plan or {"units": [{"text": cleaned, "emotion": requested_emotion or "default", "role": "narration", "intensity": 0.5, "pace": "medium"}], "storytelling": True}  # nếu không có story_plan thì tự tạo kế hoạch một unit dùng cảm xúc mặc định
        units = list(plan.get("units") or [])[: self.max_units_per_reply]  # lấy danh sách unit và cắt theo giới hạn mỗi phản hồi
        if not units:  # không có unit nào thì kế hoạch không thể tạo audio
            raise ValueError("Story voice plan không có unit")  # báo lỗi để phía gọi biết story_plan rỗng

        temp_root = Path(tempfile.mkdtemp(prefix="han_tts_story_"))  # tạo thư mục tạm riêng cho lần xử lý câu chuyện này
        paths: list[Path] = []  # lưu đường dẫn các file MP3 unit được tạo
        last_style = self.style_for(requested_emotion or "default")  # khởi tạo style dự phòng nếu các unit không cập nhật được style
        try:  # bắt đầu vùng xử lý có bước dọn thư mục ở finally
            await self._acquire_synthesis_slot()  # giữ một suất xử lý trong lúc tổng hợp toàn bộ các unit
            try:  # khối try/finally bên trong đảm bảo luôn nhả suất xử lý
                for index, unit in enumerate(units):  # lặp qua từng unit và lấy cả số thứ tự lẫn dữ liệu unit
                    unit_text = self.clean_text(str(unit.get("text") or ""))  # làm sạch văn bản riêng của từng cảnh/đoạn
                    if not unit_text:  # bỏ qua unit không có nội dung sau làm sạch
                        continue  # continue chuyển ngay sang unit kế tiếp
                    emotion = str(unit.get("emotion") or requested_emotion or "default").lower()  # lấy cảm xúc của unit; nếu thiếu thì dùng cảm xúc yêu cầu hoặc default
                    if emotion not in self.supported_emotions:  # kiểm tra cảm xúc unit có được hỗ trợ không
                        emotion = self._emotion_from_text(unit_text)  # nếu không hợp lệ thì tự đoán từ nội dung riêng của unit
                    role = str(unit.get("role") or "narration")  # lấy vai diễn; mặc định lời kể
                    intensity = float(unit.get("intensity", 0.5) or 0.5)  # lấy độ mạnh; mặc định 0.5 rồi đổi sang số thực
                    pace = str(unit.get("pace") or "medium")  # lấy nhịp; mặc định medium
                    style = self.style_for(emotion, role=role, intensity=intensity, pace=pace)  # tạo style riêng cho unit theo cảm xúc, vai diễn, độ mạnh và nhịp
                    last_style = style  # ghi nhận style của unit hiện tại để trả về sau cùng
                    data = await self._synthesize_bytes(unit_text, style)  # tạo audio cho riêng unit này bằng Edge TTS
                    if not data:  # kiểm tra dịch vụ có trả dữ liệu audio hay không
                        continue  # bỏ qua unit không tạo ra dữ liệu âm thanh
                    path = temp_root / f"unit_{index:02d}.mp3"  # đặt tên file theo thứ tự unit, ví dụ unit_00.mp3
                    path.write_bytes(data)  # ghi bytes của unit thành file MP3 tạm
                    paths.append(path)  # thêm file vừa tạo vào danh sách sẽ ghép
            finally:  # bắt đầu dọn semaphore sau vòng lặp, kể cả khi unit lỗi
                self._synth_semaphore.release()  # trả lại suất xử lý cho request khác

            if not paths:  # kiểm tra không có unit nào tạo ra file MP3
                raise RuntimeError("Story TTS không tạo được audio unit nào")  # báo lỗi nếu toàn bộ các unit đều không tạo được audio

            merged = temp_root / "story.mp3"  # đặt đường dẫn file MP3 câu chuyện sau khi ghép
            merged_ok = self._write_concat_file(paths, merged)  # thử ghép các file unit bằng ffmpeg
            if merged_ok:  # nếu ffmpeg ghép thành công thì dùng file đã ghép
                audio = merged.read_bytes()  # đọc toàn bộ file MP3 kết quả vào bộ nhớ
            else:  # nếu ffmpeg không ghép được thì đi theo nhánh dự phòng
                # Fallback thực dụng: MP3 streams có thể nối tuần tự; nếu ffmpeg
                # không có, vẫn ưu tiên trả audio thay vì làm hỏng toàn bộ request.
                audio = b"".join(path.read_bytes() for path in paths)  # nối bytes của các file MP3 theo thứ tự; không xử lý lại codec ở nhánh này

            meta = {  # tạo metadata để bên gọi biết nội dung đã xử lý như thế nào
                "storytelling": True,  # đánh dấu đầu ra thuộc chế độ kể chuyện
                "genre": plan.get("genre"),  # ghi thể loại nếu story_plan có cung cấp
                "tone": plan.get("tone"),  # ghi tông/giọng điệu nếu story_plan có cung cấp
                "units": len(paths),  # số unit thực tế đã tạo được file audio
                "merged_with_ffmpeg": merged_ok,  # cho biết có ghép thành công bằng ffmpeg hay không
                "crossfade": False,  # đánh dấu crossfade là False vì luồng hiện tại chưa áp dụng chuyển âm chồng lấn
                "voice": self.voice,  # ghi tên giọng đọc đã sử dụng
            }
            return audio, last_style, meta  # trả audio tổng, style cuối và metadata
        finally:  # dù thành công hay lỗi vẫn dọn thư mục tạm
            shutil.rmtree(temp_root, ignore_errors=True)  # xóa toàn bộ thư mục tạm; ignore_errors tránh lỗi dọn dẹp che mất kết quả


VOICE_ENGINE = VoiceEngineV4()  # tạo một instance dùng chung để các phần khác import và gọi engine này
"""Bài kiểm tra căn bản cho module tính cách Hân AI."""
import importlib.util
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).with_name("tinh_cach_han.py")
spec = importlib.util.spec_from_file_location("han_personality", MODULE_PATH)
module = importlib.util.module_from_spec(spec)
assert spec is not None and spec.loader is not None
spec.loader.exec_module(module)

class TestHanPersonality(unittest.TestCase):
    def test_registry_has_21_personas(self):
        self.assertEqual(len(module.HAN_PERSONAS_21), 21)

    def test_every_persona_can_be_resolved(self):
        for persona_id, config in module.HAN_PERSONAS_21.items():
            with self.subTest(persona_id=persona_id):
                server_type, returned_id, instruction = module.resolve_persona_config(
                    config.get("server_type"), persona_id
                )
                self.assertEqual(returned_id, persona_id)
                self.assertEqual(server_type, config["server_type"])
                self.assertTrue(instruction.strip())

    def test_unknown_persona_uses_fallback(self):
        server_type, persona_id, instruction = module.resolve_persona_config("wrong", "not_found")
        self.assertEqual(server_type, "female")
        self.assertEqual(persona_id, "")
        self.assertTrue(instruction)

    def test_word_boundary_avoids_substring_false_positive(self):
        self.assertFalse(module._has_word("tới", ("tớ",)))
        self.assertFalse(module._has_word("sức khỏe", ("ức",)))
        self.assertTrue(module._has_word("tớ đang học", ("tớ",)))

    def test_playful_idiom_is_not_misread_as_crisis_tone(self):
        self.assertEqual(module._detect_user_tone("chết cười luôn =)))"), "playful")

    def test_negated_positive_phrase_is_read_as_low(self):
        self.assertEqual(module._detect_user_tone("hôm nay không vui"), "low")

    def test_trait_adjustment_does_not_change_original(self):
        original = {"warmth": 50, "humor": 50, "energy": 50, "directness": 50, "curiosity": 50, "expression": 50, "slang": 50}
        playful = module._apply_tone_to_traits(original, "playful")
        neutral = module._apply_tone_to_traits(original, "neutral")
        self.assertEqual(original["humor"], 50)
        self.assertEqual(playful["humor"], 58)
        self.assertEqual(neutral["humor"], 50)

    def test_crisis_guidance_suppresses_humor_and_expression(self):
        guidance = module.tao_huong_dan_tinh_cach_luot(
            persona_id="hai_huoc", question="mình đang rất tuyệt vọng", crisis_level="high"
        )
        self.assertIn("hài 0/100", guidance)
        self.assertIn("biểu cảm 0/100", guidance)
        self.assertIn("không đùa", guidance)

    def test_slang_glossary_distinguishes_similar_phrases(self):
        xit_keo = module.phan_tich_tieng_long("tui xịt keo luôn")
        mai_keo = module.phan_tich_tieng_long("mãi keo nha bestie")
        self.assertTrue(any(item["term"] == "xịt keo" for item in xit_keo))
        self.assertTrue(any(item["term"] == "mãi keo nha" for item in mai_keo))
        self.assertNotEqual(xit_keo[0]["meaning"], mai_keo[0]["meaning"])

    def test_machine_personification_gets_cute_context_guidance(self):
        guidance = module.tao_huong_dan_tinh_cach_luot(
            persona_id="gen_z_nhe", question="ê cậu làm CPU tớ nóng rùi đó =)))"
        )
        self.assertIn("GỢI Ý GIẢI NGHĨA SLANG", guidance)
        self.assertIn("Ví dụ về nhịp nói máy móc cute", guidance)
        self.assertIn("không khẳng định thông số thật", guidance)

    def test_normal_technical_question_does_not_force_cute_machine_joke(self):
        guidance = module.tao_huong_dan_tinh_cach_luot(
            persona_id="logic", question="RAM là gì trong máy tính?"
        )
        self.assertNotIn("Ví dụ về nhịp nói máy móc cute", guidance)

    def test_clean_educational_question_does_not_get_false_slang_match(self):
        self.assertEqual(module.phan_tich_tieng_long("Mình cần giải thích định lý Pythagoras."), [])

    def test_fixed_self_word_is_context_managed(self):
        token = module._FIXED_SELF_WORD.set("mình")
        try:
            guidance = module.tao_huong_dan_tinh_cach_luot(
                persona_id="ban_hoc", question="ê nè", personality_state={}
            )
            self.assertIn("đã cố định trong Cài đặt", guidance)
        finally:
            module._FIXED_SELF_WORD.reset(token)

    def test_teencode_j_is_explained_as_gi(self):
        items = module.phan_tich_tieng_long("ê cái này là j v?")
        self.assertTrue(any(item["term"] == "j v" for item in items))
        self.assertTrue(any("gì" in item["meaning"] for item in items))

    def test_multiple_abbreviations_are_understood_together(self):
        items = module.phan_tich_tieng_long("tui cx ko bt nx")
        terms = {item["term"] for item in items}
        self.assertTrue({"ko bt", "tui", "cx", "nx"}.issubset(terms))

    def test_recent_slang_additions_have_meanings(self):
        for message, expected in (
            ("post này flop rồi", "flop"),
            ("phèn quá", "phèn"),
            ("no cap, câu này hay", "no cap"),
            ("stop yapping", "yapping"),
        ):
            with self.subTest(message=message):
                terms = {item["term"] for item in module.phan_tich_tieng_long(message)}
                self.assertTrue(any(expected in term for term in terms))

    def test_unaccented_slang_variants_are_recognized(self):
        items = module.phan_tich_tieng_long("xit keo luon")
        self.assertTrue(any(item["term"] == "xit keo" for item in items))

    def test_longer_slang_phrase_does_not_repeat_short_token(self):
        items = module.phan_tich_tieng_long("ê cái này là j v?")
        self.assertEqual([item["term"] for item in items], ["j v"])

    def test_code_variable_j_is_not_treated_as_teencode(self):
        self.assertEqual(module.phan_tich_tieng_long("for j in range(3):\n    print(j)"), [])
        self.assertEqual(module.phan_tich_tieng_long("j là gì trong code?"), [])

    def test_duplicate_slang_alias_is_returned_once(self):
        items = module.phan_tich_tieng_long("flex nhẹ cái thành tích")
        self.assertEqual(sum(item["term"] == "flex" for item in items), 1)

    def test_negative_emotion_is_not_overridden_by_laugh_emoji(self):
        self.assertEqual(module._detect_user_tone("tui không vui chút nào =)))"), "low")

    def test_literal_fainting_signal_is_treated_seriously(self):
        self.assertEqual(module._detect_user_tone("mình xỉu thật"), "serious")

    def test_hardware_problem_does_not_trigger_cute_machine_examples(self):
        guidance = module.tao_huong_dan_tinh_cach_luot(
            persona_id="gen_z_nhe", question="máy tính bị nóng CPU, quạt chạy lớn"
        )
        self.assertNotIn("Ví dụ về nhịp nói máy móc cute", guidance)
        self.assertIn("mô tả tình trạng phần cứng theo nghĩa kỹ thuật", guidance)

    def test_prompt_tells_model_to_explain_unlisted_slang_from_context(self):
        guidance = module.tao_huong_dan_tinh_cach_luot(
            persona_id="gen_z_nhe", question="cậu hiểu từ này hong?"
        )
        self.assertIn("Nếu slang chưa có trong danh sách, vẫn suy luận từ ngữ cảnh", guidance)
        self.assertIn("Nếu người dùng hỏi 'X là gì/nghĩa là sao', giải thích X trước", guidance)

    def test_original_persona_ids_and_configs_are_preserved(self):
        expected_ids = {
            "am_ap", "hai_huoc", "gen_z_nhe", "diem_tinh", "thang_than", "mentor",
            "gia_su", "phan_tich", "logic", "khich_le", "to_mo", "sang_tao",
            "toi_gian", "nang_luong", "cham_rai", "ky_luat", "thau_cam", "thuc_te",
            "huong_giai_phap", "ban_hoc", "co_van_du_an",
        }
        self.assertEqual(set(module.HAN_PERSONAS_21), expected_ids)

    def test_t_m_pronouns_are_recognized_in_informal_chat(self):
        items = module.phan_tich_tieng_long("t iu m nhiều lắm")
        terms = {item["term"] for item in items}
        self.assertTrue({"t", "m", "iu"}.issubset(terms))
        self.assertEqual(module._detect_user_style("t iu m nhiều lắm"), "tao_may")

    def test_hyperbolic_cute_xiu_is_not_read_as_literal_fainting(self):
        self.assertEqual(module._detect_user_tone("cute xỉu thật"), "playful")

    def test_explicit_wish_not_to_live_is_kept_serious(self):
        self.assertEqual(module._detect_user_tone("mình không muốn sống nữa"), "serious")

    def test_recent_vietnamese_meme_phrases_are_recognized(self):
        cases = (
            ("u là trời", "u là trời"),
            ("mỏ hỗn dữ vậy", "mỏ hỗn"),
            ("đừng rage bait nữa", "rage bait"),
            ("nay thắng đời rồi", "thắng đời rồi"),
            ("xé túi mù thử nha", "xé túi mù"),
            ("chưa đủ wow", "chưa đủ wow"),
        )
        for message, expected in cases:
            with self.subTest(message=message):
                terms = {item["term"] for item in module.phan_tich_tieng_long(message)}
                self.assertIn(expected, terms)

    def test_t_slash_m_is_contextual_chat_pronoun_not_a_fixed_meaning(self):
        items = module.phan_tich_tieng_long("t/m đi học nha")
        self.assertTrue(any(item["term"] == "t/m" for item in items))
        self.assertEqual(module._detect_user_style("t/m đi học nha"), "tao_may")

    def test_machine_word_alone_does_not_mean_cute_personification(self):
        guidance = module.tao_huong_dan_tinh_cach_luot(
            persona_id="gen_z_nhe", question="CPU là gì và dùng để làm gì?"
        )
        self.assertNotIn("Ví dụ về nhịp nói máy móc cute", guidance)

    def test_direct_slang_definition_should_not_be_misread_as_using_the_slang(self):
        guidance = module.tao_huong_dan_tinh_cach_luot(
            persona_id="gia_su", question="Từ 'flop' nghĩa là gì?"
        )
        self.assertIn("Nếu người dùng hỏi 'X là gì/nghĩa là sao', giải thích X trước", guidance)
        self.assertIn("'flop' có thể là", guidance)

if __name__ == "__main__":
    unittest.main(verbosity=2)

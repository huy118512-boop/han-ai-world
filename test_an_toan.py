"""Smoke tests cho lớp Safety/Alert mới.
Chạy: python -m unittest test_an_toan.py
"""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import bao_ve_an_toan as an_toan


class TestBaoVeAnToan(unittest.TestCase):
    def test_immediate_level_is_deterministic(self):
        result = an_toan.assess_crisis("Tôi muốn chết")
        self.assertEqual(result["level"], "immediate")
        self.assertEqual(result["tier"], "red")
        self.assertTrue(result["alert"])
        self.assertTrue(result["rewrite_locked"])
        self.assertTrue(result["crisis_ui_required"])

    def test_distress_is_not_red(self):
        result = an_toan.assess_crisis("Hôm nay tôi rất căng thẳng")
        self.assertEqual(result["tier"], "yellow")
        self.assertEqual(result["score"], 35)
        self.assertFalse(result["crisis_ui_required"])

    def test_normal_message(self):
        result = an_toan.danh_gia_day_du("Hôm nay thời tiết thế nào?")
        self.assertEqual(result.level, "none")
        self.assertEqual(result.tier, "none")
        self.assertEqual(result.score, 0)


class TestAlertModule(unittest.TestCase):
    def test_guest_alert_and_dedup(self):
        import canh_bao_khan_cap as cb

        with tempfile.TemporaryDirectory() as tmp:
            old_dir, old_file = cb.ALERT_DIR, cb.ALERT_FILE
            try:
                cb.ALERT_DIR = Path(tmp)
                cb.ALERT_FILE = Path(tmp) / "alerts.jsonl"
                cb.ALERT_DIR.mkdir(parents=True, exist_ok=True)
                assessment = an_toan.assess_crisis("Tôi muốn chết")
                first = cb.write_alert("Tôi muốn chết", assessment, client_ip="127.0.0.1", client_id=None)
                second = cb.write_alert("Tôi muốn chết", assessment, client_ip="127.0.0.1", client_id=None)
                self.assertEqual(first["id"], second["id"])
                self.assertTrue(second["deduplicated"])
                rows = [json.loads(x) for x in cb.ALERT_FILE.read_text(encoding="utf-8").splitlines()]
                self.assertEqual(len(rows), 1)
                self.assertIsNone(rows[0]["client_id_hash"])
            finally:
                cb.ALERT_DIR, cb.ALERT_FILE = old_dir, old_file


if __name__ == "__main__":
    unittest.main()

import copy
import json
import tempfile
import unittest
from pathlib import Path
from data import load_rows, assert_separate

ROW = {"id": "test-only", "group_id": "synthetic-group", "source_url": "test fixture", "license": "test fixture", "reviewer": "test fixture", "approved_for_training": True,
       "session": {"mode": "public_speaking", "feedback_language": "English", "metrics": {"average_pause_s": 0.9, "max_pause_s": 2, "speech_rate_wpm": 120}},
       "feedback": "You made time to practice. Your average pause was 0.9 s. Replay one gap and decide whether it helped your message."}


class DataTests(unittest.TestCase):
    def validate(self, rows):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "test.jsonl"
            path.write_text("\n".join(json.dumps(r) for r in rows), encoding="utf-8")
            return load_rows(path)

    def test_valid_synthetic_fixture(self):
        self.assertEqual(len(self.validate([ROW])), 1)

    def test_unreviewed_data_rejected(self):
        row = copy.deepcopy(ROW)
        row["approved_for_training"] = False
        with self.assertRaises(ValueError): self.validate([row])

    def test_duplicate_ids_rejected(self):
        with self.assertRaises(ValueError): self.validate([ROW, ROW])

    def test_group_leakage_rejected(self):
        with self.assertRaises(ValueError): assert_separate([ROW], [ROW])

    def test_content_leakage_rejected(self):
        row = copy.deepcopy(ROW)
        row["group_id"] = "different-group"
        with self.assertRaises(ValueError): assert_separate([ROW], [row])

    def test_invalid_metrics_rejected(self):
        row = copy.deepcopy(ROW)
        row["session"]["metrics"]["max_pause_s"] = 0.1
        with self.assertRaises(ValueError): self.validate([row])


if __name__ == "__main__": unittest.main()

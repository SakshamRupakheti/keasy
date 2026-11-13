"""Validate reviewed coaching JSONL without importing ML libraries or downloading data."""
import hashlib
import json
import math
import re
from pathlib import Path


def load_rows(path):
    rows = []
    for line_number, line in enumerate(Path(path).read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        row = json.loads(line)
        for key in ("id", "group_id", "source_url", "license", "reviewer", "feedback"):
            if not isinstance(row.get(key), str) or not row[key].strip():
                raise ValueError(f"Line {line_number}: missing {key}")
        if row.get("approved_for_training") is not True:
            raise ValueError(f"Line {line_number}: review/rights approval required")
        session = row.get("session", {})
        if session.get("mode") not in ("public_speaking", "stuttering_support"):
            raise ValueError(f"Line {line_number}: unsupported mode")
        if session.get("feedback_language") not in ("English", "Hindi", "Hinglish"):
            raise ValueError(f"Line {line_number}: unsupported language")
        metrics = session.get("metrics", {})
        for key in ("average_pause_s", "max_pause_s", "speech_rate_wpm"):
            if key not in metrics:
                raise ValueError(f"Line {line_number}: missing metric {key}")
            value = metrics[key]
            if value is not None and (type(value) not in (int, float) or not math.isfinite(value) or value < 0):
                raise ValueError(f"Line {line_number}: invalid {key}")
        mean, maximum = metrics["average_pause_s"], metrics["max_pause_s"]
        if (mean is None) != (maximum is None) or (mean is not None and mean > maximum):
            raise ValueError(f"Line {line_number}: inconsistent pauses")
        text = row["feedback"].strip()
        sentences = [s for s in re.split(r"[.!?।]+", re.sub(r"(\d)\.(\d)", r"\1,\2", text)) if s.strip()]
        if not 3 <= len(sentences) <= 4 or len(text.split()) >= 150:
            raise ValueError(f"Line {line_number}: feedback must have 3-4 sentences and fewer than 150 words")
        rows.append(row)
    if not rows:
        raise ValueError("Dataset is empty")
    if len({r["id"] for r in rows}) != len(rows):
        raise ValueError("Duplicate example IDs")
    return rows


def assert_separate(train, evaluation):
    """A group is a speaker/recording family; derivatives must retain the same group."""
    if {r["group_id"] for r in train} & {r["group_id"] for r in evaluation}:
        raise ValueError("Speaker/recording groups overlap across train and evaluation")
    def fingerprint(row):
        return hashlib.sha256(json.dumps(row["session"], sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    if {fingerprint(r) for r in train} & {fingerprint(r) for r in evaluation}:
        raise ValueError("Identical session inputs overlap across train and evaluation")


def conversations(rows, prompt):
    return [{"prompt": [{"role": "system", "content": prompt},
                        {"role": "user", "content": json.dumps(r["session"], ensure_ascii=False)}],
             "completion": [{"role": "assistant", "content": r["feedback"]}]} for r in rows]

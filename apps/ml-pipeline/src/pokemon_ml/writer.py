"""Persist extraction results back into scraper.db (extractions table)."""

import json
import sqlite3
from datetime import UTC, datetime

from .config import scraper_db_path

_CREATE = """
CREATE TABLE IF NOT EXISTS extractions (
  item_id TEXT PRIMARY KEY,
  label_bbox_json TEXT,
  grader_predicted TEXT,
  grader_confidence REAL,
  ocr_cert_number TEXT,
  ocr_grade TEXT,
  ocr_confidence REAL,
  extracted_at TEXT NOT NULL
);
"""


def ensure_table() -> None:
    db = sqlite3.connect(str(scraper_db_path()))
    try:
        db.execute(_CREATE)
        db.commit()
    finally:
        db.close()


def write_extraction(
    *,
    item_id: str,
    label_bbox: tuple[int, int, int, int] | None,
    grader_predicted: str | None,
    grader_confidence: float | None,
    ocr_cert_number: str | None,
    ocr_grade: str | None,
    ocr_confidence: float | None,
) -> None:
    """TODO: real upsert. This sketch shows the schema contract."""
    db = sqlite3.connect(str(scraper_db_path()))
    try:
        db.execute(_CREATE)
        db.execute(
            """
            INSERT INTO extractions (
                item_id, label_bbox_json, grader_predicted, grader_confidence,
                ocr_cert_number, ocr_grade, ocr_confidence, extracted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(item_id) DO UPDATE SET
                label_bbox_json = excluded.label_bbox_json,
                grader_predicted = excluded.grader_predicted,
                grader_confidence = excluded.grader_confidence,
                ocr_cert_number = excluded.ocr_cert_number,
                ocr_grade = excluded.ocr_grade,
                ocr_confidence = excluded.ocr_confidence,
                extracted_at = excluded.extracted_at
            """,
            (
                item_id,
                json.dumps(list(label_bbox)) if label_bbox else None,
                grader_predicted,
                grader_confidence,
                ocr_cert_number,
                ocr_grade,
                ocr_confidence,
                datetime.now(UTC).isoformat(),
            ),
        )
        db.commit()
    finally:
        db.close()

"""Validate and normalize TrOCR output (cert number digits, grade)."""

import re

CERT_RE = re.compile(r"\b(\d{8,10})\b")
GRADE_RE = re.compile(r"\b(?:PSA\s*)?(10|9(?:\.5)?|8(?:\.5)?|[1-7](?:\.5)?)\b")


def extract_cert_number(raw_text: str) -> str | None:
    """TODO: tune patterns. PSA cert numbers are 8-10 digits.

    Old repo rejected >10 digits and the 1401-prefix (CGC barcode noise).
    This V1 version skips pyzbar so we can be a bit looser here.
    """
    m = CERT_RE.search(raw_text)
    if not m:
        return None
    digits = m.group(1)
    if len(digits) > 10:
        return None
    if digits.startswith("1401"):
        return None
    return digits


def extract_grade(raw_text: str) -> str | None:
    """TODO: tune. Should produce '10', '9.5', '9', etc."""
    m = GRADE_RE.search(raw_text)
    return m.group(1) if m else None

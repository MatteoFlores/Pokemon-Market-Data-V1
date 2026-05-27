"""Evaluation harness for the three models.

TODO:
- label detector: mAP@IoU=0.5 on a held-out test split
- grader classifier: per-class precision/recall + confusion matrix
- TrOCR: exact-match cert-number accuracy + edit-distance for partial credit
- joint pipeline: end-to-end cert extraction accuracy (PSA-only)

Report should land at evaluation/reports/{model}-{date}.json so trend lines can
be plotted across training runs.
"""

raise NotImplementedError("TODO: see docstring")

"""YOLO model 2: classify which grader (PSA / BGS / CGC / Other) a label belongs to."""

from dataclasses import dataclass
from pathlib import Path


@dataclass
class GraderPrediction:
    grader: str
    confidence: float


def load_model(model_path: Path):
    """TODO: load with `from ultralytics import YOLO; return YOLO(model_path)`."""
    raise NotImplementedError("TODO: load YOLO grader classifier")


def classify_grader(model, label_crop_path: Path) -> GraderPrediction:
    """TODO: classify the cropped label region into a grader class.

    Runs on the label crop produced by label_detector. Outputs one of:
        PSA, BGS, CGC, Other
    The OCR step only runs when grader == 'PSA'.
    """
    raise NotImplementedError("TODO: YOLO grader classification inference")

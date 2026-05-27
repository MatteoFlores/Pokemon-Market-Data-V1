"""YOLO model 1: detect and crop the grading label region from a listing image."""

from dataclasses import dataclass
from pathlib import Path


@dataclass
class LabelDetection:
    bbox: tuple[int, int, int, int]
    confidence: float


def load_model(model_path: Path):
    """TODO: load with `from ultralytics import YOLO; return YOLO(model_path)`."""
    raise NotImplementedError("TODO: load YOLO label detector")


def detect_labels(model, image_path: Path) -> list[LabelDetection]:
    """TODO: run inference on the image, return one bbox per detected label.

    The old repo used a multi-class YOLO that mixed label/slab/card classes.
    V1 splits this into TWO models — this one only detects the label *region*
    (the colored bar at the top of a PSA/BGS/CGC slab), regardless of grader.
    """
    raise NotImplementedError("TODO: YOLO label detection inference")


def crop_label(image_path: Path, detection: LabelDetection, out_path: Path) -> None:
    """TODO: crop bbox out of image_path with cv2 / PIL, write to out_path."""
    raise NotImplementedError("TODO: crop label region")

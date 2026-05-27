"""Orchestrates: reader → label detect → grader classify → (PSA only) TrOCR → writer."""

from ..config import models_dir
from ..data.reader import iter_graded_listings
from ..detect import grader_classifier, label_detector
from ..ocr import postprocess, trocr
from ..writer import write_extraction


def run_extract(limit: int | None = None) -> None:
    """TODO: full pipeline. Sketch:

    1. label_model  = label_detector.load_model(models_dir() / "label_detector.pt")
    2. grader_model = grader_classifier.load_model(models_dir() / "grader_classifier.pt")
    3. trocr_proc, trocr_model = trocr.load_model(models_dir() / "trocr_psa")

    for listing in iter_graded_listings(limit=limit):
        for img_path in listing.image_paths:
            labels = label_detector.detect_labels(label_model, img_path)
            if not labels:
                continue
            best = max(labels, key=lambda d: d.confidence)
            crop_path = ...
            label_detector.crop_label(img_path, best, crop_path)

            pred = grader_classifier.classify_grader(grader_model, crop_path)
            cert_no = grade = None
            ocr_conf = None
            if pred.grader == "PSA":
                ocr = trocr.predict(trocr_proc, trocr_model, crop_path)
                cert_no = postprocess.extract_cert_number(ocr.raw_text)
                grade   = postprocess.extract_grade(ocr.raw_text)
                ocr_conf = ocr.confidence

            write_extraction(
                item_id=listing.item_id,
                label_bbox=best.bbox,
                grader_predicted=pred.grader,
                grader_confidence=pred.confidence,
                ocr_cert_number=cert_no,
                ocr_grade=grade,
                ocr_confidence=ocr_conf,
            )
            break  # one image per listing is usually enough
    """
    raise NotImplementedError("TODO: implement the orchestration above")

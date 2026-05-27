"""TrOCR inference for PSA cert number + grade extraction."""

from dataclasses import dataclass
from pathlib import Path


@dataclass
class TrOcrResult:
    raw_text: str
    cert_number: str | None
    grade: str | None
    confidence: float


def load_model(model_dir: Path):
    """TODO: load with transformers TrOCRProcessor + VisionEncoderDecoderModel.

    from transformers import TrOCRProcessor, VisionEncoderDecoderModel
    processor = TrOCRProcessor.from_pretrained(model_dir)
    model = VisionEncoderDecoderModel.from_pretrained(model_dir)
    return processor, model
    """
    raise NotImplementedError("TODO: load fine-tuned TrOCR for PSA labels")


def predict(processor, model, psa_label_crop_path: Path) -> TrOcrResult:
    """TODO: run TrOCR on the PSA label crop, parse cert number + grade out of raw text.

    Input is the *full PSA label crop* (PSA logo + grade text + cert number),
    not just the cert region — context helps the model.
    Post-processing (cert digit validation, grade normalization) lives in postprocess.py.
    """
    raise NotImplementedError("TODO: TrOCR inference")

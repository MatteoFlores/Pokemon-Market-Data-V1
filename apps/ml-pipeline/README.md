# ml-pipeline

Python pipeline that consumes the scraper's SQLite output and extracts PSA
cert numbers + grades from listing images. Two custom YOLO models plus
fine-tuned TrOCR. **Currently scaffolded — all inference/training is stubbed
with `TODO`s.**

## Pipeline (target shape)

```
data/scraper.db (graded listings)            ┐
data/images/{shard}/{itemId}/{n}.jpg         ├─►  pokemon_ml.pipeline.extract
                                             │     ├─ detect.label_detector  (YOLO #1 — crop the label region)
                                             │     ├─ detect.grader_classifier (YOLO #2 — PSA / BGS / CGC / Other)
                                             │     └─ ocr.trocr (PSA only — cert # + grade)
                                             ▼
                                  data/scraper.db (extractions table)
```

## Setup

```powershell
cd apps/ml-pipeline
uv sync                    # creates .venv + uv.lock, installs deps
uv run python -m pokemon_ml.cli --help
uv run python -m pokemon_ml.cli extract --dry-run
```

## Subcommands

| Command | Purpose |
|---|---|
| `extract` | Run inference pipeline over scraper.db listings |
| `train-label` | Train YOLO model 1 (label-region detector) |
| `train-grader` | Train YOLO model 2 (grader classifier) |
| `train-trocr` | Fine-tune TrOCR on PSA labels |
| `eval` | Evaluate a trained model on a held-out split |

## Layout

```
src/pokemon_ml/
  cli.py            argparse entry, subcommands
  config.py         paths to scraper.db / images / models, .env override
  data/reader.py    iterate graded listings + image paths from scraper.db
  detect/
    label_detector.py    YOLO #1 — TODO
    grader_classifier.py YOLO #2 — TODO
  ocr/
    trocr.py        TrOCR inference — TODO
    postprocess.py  cert digit validation + grade normalization
  pipeline/extract.py    orchestration: reader → detect → ocr → writer — TODO
  writer.py         writes extractions table back into scraper.db
training/                YOLO + TrOCR training scripts — all TODO
evaluation/eval.py       metrics / confusion matrices — TODO
models/                  trained .pt files (gitignored)
```

## Why YOLO + TrOCR only (no ensemble)

The old repo evolved to a four-stage ensemble (pyzbar barcode → YOLO →
EasyOCR + PaddleOCR → TrOCR). V1 deliberately simplifies to YOLO + TrOCR.
Rationale lives in the plan file.

import argparse
import sys

from .config import scraper_db_path, images_root, models_dir


def cmd_extract(args: argparse.Namespace) -> int:
    print(f"extract: db={scraper_db_path()} images={images_root()} models={models_dir()}")
    print(f"limit={args.limit} dry_run={args.dry_run}")
    if args.dry_run:
        print("TODO: dry-run — would iterate listings_sold rows with graded != null and pass through:")
        print("      1) detect.label_detector — YOLO model 1, crops the grading label region")
        print("      2) detect.grader_classifier — YOLO model 2, classifies PSA / BGS / CGC / etc.")
        print("      3) ocr.trocr — TrOCR inference for PSA cert number + grade")
        print("      4) writer — persists results to scraper.db `extractions` table")
        return 0
    print("TODO: implement real pipeline (see pokemon_ml/pipeline/extract.py)")
    return 0


def cmd_train_label(args: argparse.Namespace) -> int:
    print(f"train-label: epochs={args.epochs} batch={args.batch}")
    print("TODO: see training/train_label_detector.py")
    return 0


def cmd_train_grader(args: argparse.Namespace) -> int:
    print(f"train-grader: epochs={args.epochs} batch={args.batch}")
    print("TODO: see training/train_grader_classifier.py")
    return 0


def cmd_train_trocr(args: argparse.Namespace) -> int:
    print(f"train-trocr: epochs={args.epochs} batch={args.batch}")
    print("TODO: see training/train_trocr.py")
    return 0


def cmd_eval(args: argparse.Namespace) -> int:
    print(f"eval: model={args.model} split={args.split}")
    print("TODO: see evaluation/eval.py")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="pokemon-ml", description="Pokemon ML pipeline")
    sub = p.add_subparsers(dest="command", required=True)

    e = sub.add_parser("extract", help="Run inference: label detect → grader classify → OCR")
    e.add_argument("--limit", type=int, default=None, help="Process only N listings")
    e.add_argument("--dry-run", action="store_true", help="Print plan without running models")
    e.set_defaults(func=cmd_extract)

    tl = sub.add_parser("train-label", help="Train YOLO label-region detector")
    tl.add_argument("--epochs", type=int, default=100)
    tl.add_argument("--batch", type=int, default=16)
    tl.set_defaults(func=cmd_train_label)

    tg = sub.add_parser("train-grader", help="Train YOLO grader classifier (PSA/BGS/CGC/...)")
    tg.add_argument("--epochs", type=int, default=50)
    tg.add_argument("--batch", type=int, default=32)
    tg.set_defaults(func=cmd_train_grader)

    tt = sub.add_parser("train-trocr", help="Fine-tune TrOCR on PSA labels")
    tt.add_argument("--epochs", type=int, default=15)
    tt.add_argument("--batch", type=int, default=4)
    tt.set_defaults(func=cmd_train_trocr)

    ev = sub.add_parser("eval", help="Evaluate a trained model on a held-out split")
    ev.add_argument("--model", choices=["label", "grader", "trocr"], required=True)
    ev.add_argument("--split", default="test")
    ev.set_defaults(func=cmd_eval)

    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())

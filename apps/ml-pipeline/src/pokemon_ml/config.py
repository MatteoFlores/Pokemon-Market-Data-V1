import json
import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]


def repo_root() -> Path:
    return REPO_ROOT


def data_dir() -> Path:
    override = os.environ.get("DATA_DIR")
    return Path(override) if override else REPO_ROOT / "data"


def scraper_db_path() -> Path:
    return data_dir() / "scraper.db"


def images_root() -> Path:
    return data_dir() / "images"


def models_dir() -> Path:
    return Path(__file__).resolve().parents[3] / "models"


def load_shared_config() -> dict:
    return json.loads((REPO_ROOT / "shared" / "config" / "default.json").read_text())

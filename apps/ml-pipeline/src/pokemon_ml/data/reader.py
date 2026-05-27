"""Read graded listings + their image paths out of scraper.db."""

import sqlite3
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

from ..config import scraper_db_path


@dataclass
class ListingWithImages:
    item_id: str
    set_id: str | None
    card_id: str | None
    title: str
    grader: str | None
    grade: float | None
    image_paths: list[Path]


def iter_graded_listings(limit: int | None = None) -> Iterator[ListingWithImages]:
    """Yield (listing, image_paths) for every graded listing with at least one image.

    TODO: tighten the filter once we wire this into the real pipeline:
        - filter by grader IN ('PSA','BGS','CGC') vs Other
        - skip listings already in `extractions` table
        - de-prioritize potential_outlier == 1 with outlier_direction = 'low'
    """
    db = sqlite3.connect(str(scraper_db_path()))
    db.row_factory = sqlite3.Row
    try:
        query = """
            SELECT l.item_id, l.set_id, l.card_id, l.title, l.grader, l.grade
            FROM listings_sold l
            WHERE l.grader IS NOT NULL
              AND EXISTS (SELECT 1 FROM images i WHERE i.item_id = l.item_id)
            ORDER BY l.scraped_at DESC
        """
        if limit:
            query += f" LIMIT {int(limit)}"
        for row in db.execute(query):
            image_rows = db.execute(
                "SELECT file_path FROM images WHERE item_id = ? ORDER BY position",
                (row["item_id"],),
            ).fetchall()
            yield ListingWithImages(
                item_id=row["item_id"],
                set_id=row["set_id"],
                card_id=row["card_id"],
                title=row["title"],
                grader=row["grader"],
                grade=row["grade"],
                image_paths=[Path(r["file_path"]) for r in image_rows],
            )
    finally:
        db.close()

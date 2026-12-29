"""Offline check of locked graph readings against independently annotated phone photos."""
import argparse
import hashlib
import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.evaluation import score
from app.extraction_pipeline import ExtractionOutcome, check_table
from app.images import prepare_image
from app.schemas import GraphTable
from scripts.phone_holdout import digest, load_holdout


def audit(folder, data_dir):
    rows, refs = load_holdout(folder)
    by_photo = {}
    for row in rows:
        png = prepare_image((folder / row["file"]).read_bytes()).png
        key = hashlib.sha256(png).hexdigest()
        if key in by_photo:
            raise ValueError("Two entries have the same prepared image.")
        by_photo[key] = row

    results, matched = [], set()
    database = (data_dir / "drishti.db").resolve()
    uploads = (data_dir / "uploads").resolve()
    with sqlite3.connect(database.as_uri() + "?mode=ro", uri=True) as conn:
        conn.row_factory = sqlite3.Row
        for locked in conn.execute(
            """SELECT image_file, table_json, revision, locked_at FROM graphs
               WHERE status='LOCKED' AND locked_at IS NOT NULL AND trim(question) != ''
               AND problems_json='[]' AND table_json IS NOT NULL"""
        ):
            path = (uploads / locked["image_file"]).resolve()
            if not path.is_relative_to(uploads) or not path.is_file():
                raise ValueError("Cannot verify a locked image in this database.")
            photo = by_photo.get(digest(path))
            if not photo:
                continue
            matched.add(photo["file"])
            ref = refs[photo["graph"]]
            result = dict(file=photo["file"], revision=locked["revision"], locked_at=locked["locked_at"])
            if ref["expected_action"] == "review":
                # No numeric truth exists here. Never treat these lessons as correct.
                result["correct"] = None
            else:
                table, problems, warnings = check_table(GraphTable.model_validate_json(locked["table_json"]), 0)
                comparison = score(ref, ExtractionOutcome("NEEDS_REVIEW", table, problems, warnings, "locked"))
                result["correct"] = comparison["pass"]
            results.append(result)

    assessed = sum(r["correct"] is not None for r in results)
    return {"photos": len(rows), "photos_with_locked_matches": len(matched),
            "locked_matches": len(results), "assessed": assessed,
            "incorrect": sum(r["correct"] is False for r in results) if assessed else None,
            "lessons": results}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("data_dir", type=Path, help="Drishti runtime directory containing drishti.db and uploads/")
    args = parser.parse_args()
    print(json.dumps(audit(args.folder, args.data_dir), indent=2))

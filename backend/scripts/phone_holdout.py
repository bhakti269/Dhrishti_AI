"""Prepare and validate a private, independently annotated phone-photo collection."""
import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, StrictBool, model_validator

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.evaluation import stops
from app.images import prepare_image
from app.schemas import Axis, GraphTable, Point
from app.validation import validate_table

EXTENSIONS = {".jpeg", ".jpg", ".webp", ".png"}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def photos(folder):
    return sorted(p for p in folder.iterdir() if p.suffix.lower() in EXTENSIONS)


def scaffold(folder):
    folder.mkdir(parents=True, exist_ok=True)
    rows = []
    for path in photos(folder):
        rows.append(dict(file=path.name, sha256=digest(path), graph=None, lighting=None,
                         real_unseen_photo=False, manually_verified=False, expected_action=None,
                         x_axis=None, y_axis=None, points=None))
    if not rows:
        raise ValueError("Add new JPG, PNG or WebP phone photographs first.")
    with (folder / "annotations.json").open("x") as f:
        json.dump(rows, f, indent=2)


class Scale(Axis):
    model_config = ConfigDict(extra="forbid")
    minor_tick: FiniteFloat = Field(gt=0)


class Photo(BaseModel):
    model_config = ConfigDict(extra="forbid")
    file: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]*$")
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    graph: str = Field(pattern=r"^[A-Za-z0-9_-]+$")
    lighting: str = Field(pattern=r"^[A-Za-z0-9_-]+$")
    real_unseen_photo: StrictBool
    manually_verified: StrictBool
    expected_action: Literal["extract", "review", "reject"]
    x_axis: Scale | None = None
    y_axis: Scale | None = None
    points: list[tuple[FiniteFloat, FiniteFloat]] | None = None

    @model_validator(mode="after")
    def check_reference(self):
        if not self.real_unseen_photo or not self.manually_verified:
            raise ValueError("Confirm provenance and manual review before benchmarking.")
        if self.expected_action != "extract":
            if any(v is not None for v in (self.points, self.x_axis, self.y_axis)):
                raise ValueError("Review/reject cases must not assert a numeric reference.")
            return self
        if not self.x_axis or not self.y_axis or not self.points:
            raise ValueError("Both axes and all reference readings are required.")
        for axis in (self.x_axis, self.y_axis):
            if axis.minor_tick > axis.tick_step or axis.tick_step > axis.max - axis.min:
                raise ValueError("Check minor and major tick spacing against the printed range.")
        table = GraphTable(title=self.graph, x_axis=self.x_axis, y_axis=self.y_axis,
                           confidence_notes="", points=[Point(x=x, y=y) for x, y in self.points])
        problems, _ = validate_table(table)
        if problems:
            raise ValueError(" ".join(problems))
        return self

    def reference(self):
        ref = dict(id=self.graph, expected_action=self.expected_action)
        if self.expected_action == "extract":
            axes = {}
            for name, axis in (("x", self.x_axis), ("y", self.y_axis)):
                ref[name + "_unit"] = axis.unit
                axes.update({name + "_min": axis.min, name + "_max": axis.max,
                             name + "_major_tick": axis.tick_step, name + "_minor_tick": axis.minor_tick})
            ref.update(axes=axes, series={"manual": [list(p) for p in self.points]}, stops=stops(self.points))
        return ref


def load_holdout(folder):
    annotations = folder / "annotations.json"
    raw = json.loads(annotations.read_text())
    if not isinstance(raw, list) or not raw:
        raise ValueError("No verified phone photographs in annotations.json.")
    entries = [Photo.model_validate(r) for r in raw]
    if {r.file for r in entries} != {p.name for p in photos(folder)}:
        raise ValueError("Photographs and annotation filenames must match exactly.")
    known = {digest(p) for name in ("test-data", "samples", "my-photos", "data/uploads")
             for p in (BACKEND / name).rglob("*") if p.suffix.lower() in EXTENSIONS}
    rows, refs, prepared = [], {}, set()
    for r in entries:
        path = folder / r.file
        if path.is_symlink() or digest(path) != r.sha256:
            raise ValueError(f"Changed image or link: {r.file}")
        if r.sha256 in known:
            raise ValueError(f"Duplicate or existing development fixture: {r.file}")
        known.add(r.sha256)
        png = prepare_image(path.read_bytes()).png
        key = hashlib.sha256(png).digest()
        if key in prepared:
            raise ValueError(f"Duplicate prepared photo: {r.file}")
        prepared.add(key)
        if refs.setdefault(r.graph, r.reference()) != r.reference():
            raise ValueError(f"Inconsistent references for {r.graph}")
        rows.append(dict(file=r.file, graph=r.graph, lighting=r.lighting, sha256=r.sha256,
                         expected_action=r.expected_action))
    return rows, refs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["init", "check"])
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    try:
        if args.action == "init":
            scaffold(args.folder)
            print("Complete annotations.json by hand, then run check.")
        else:
            rows, refs = load_holdout(args.folder)
            print(f"Validated {len(rows)} photos of {len(refs)} graphs locally. No model calls.")
    except (ValueError, OSError) as exc:
        parser.error(str(exc))

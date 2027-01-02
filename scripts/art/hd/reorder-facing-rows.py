"""Losslessly reorder facing rows in HD sprite sheets and masks (GV128).

Maps anticlockwise pre-rendered sheets to clockwise `art/README.md` row order:
  - `north_ccw` (-Z bow/front at row 0): new[r] = old[(rows - r) % rows]
  - `south_ccw` (+Z bow/front at row 0): new[r] = old[(rows // 2 - r + rows) % rows]

Both permutations are involutions (applying twice restores the original file).
Always run `--dry-run` first, then run `--apply` exactly once.

Usage:
  python3 scripts/art/hd/reorder-facing-rows.py --dry-run
  python3 scripts/art/hd/reorder-facing-rows.py --apply
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
ART_DIR = ROOT / "art"
CLOTH_MASK_DIR = ROOT / "public" / "assets" / "cloth-masks"

NORTH_CCW_UNITS = {
    "a-frigate",
    "b-frigate",
    "c-frigate",
    "a-cruiser",
    "a-cruiser-turret",
    "b-cruiser",
    "b-cruiser-turret",
    "c-cruiser",
    "c-cruiser-turret",
    "a-aircraft-carrier",
    "b-aircraft-carrier",
    "c-aircraft-carrier",
    "a-container-ship",
    "b-container-ship",
    "c-container-ship",
    "a-tanker-barge",
    "b-tanker-barge",
    "c-tanker-barge",
    "b-offshore-oil-rig",
    "c-offshore-oil-rig",
}

NORTH_CCW_BUILDINGS = {
    "a-container-quay",
    "b-container-quay",
    "c-container-quay",
}

SOUTH_CCW_SHARED = {
    # Salvage ships & diver (+Z front/bow)
    "a-salvage-barge",
    "b-salvage-tug",
    "c-salvage-pontoon",
    "n-salvage-diver",
    # Civilian watercraft (+Z bow)
    "n-1950-rowing-boat",
    "n-1950-sailboat",
    "n-1950-motor-yacht",
    "n-1950-pleasure-launch",
    "n-1950-police-boat",
    "n-1950-fireboat",
    "n-1950-coastal-liner",
    "n-1950-cruise-ship",
    # Salvage ship wrecks (+Z bow inherited from salvage-ships-models.mjs)
    "n-sea-sink-a-salvage-barge",
    "n-sea-sink-b-salvage-tug",
    "n-sea-sink-c-salvage-pontoon",
}

NORTH_CCW_SHARED_EXACT = {
    *(
        f"n-sea-sink-{side}-{role}"
        for side in ("a", "b", "c")
        for role in (
            "gunboat",
            "landing-craft",
            "frigate",
            "cruiser",
            "aircraft-carrier",
            "container-ship",
        )
    ),
    "n-1950-ferry",
    "n-towed-harbour-piece",
    "a-sailor",
    "b-sailor",
    "c-sailor",
    "a-soldier-swim",
    "b-soldier-swim",
    "c-soldier-swim",
    "n-rubber-boat",
    "n-roof-soldier-uncc",
    "n-roof-soldier-nalf",
    "n-roof-soldier-gec",
    "n-story-smokeless-furnace-lowloader",
    "n-story-gec-tank-un-band",
    "n-story-gec-light-tank-un-band",
    "n-story-marsa-zarqa-evacuees",
    "n-story-marsa-zarqa-cart",
    "n-camp-guard-uncc",
    "n-camp-guard-nalf",
    "n-camp-guard-gec",
}

NORTH_CCW_SHARED_PREFIXES_8PLUS = (
    "n-container-",
    "n-town-person-",
    "n-town-fire-",
    "n-town-veh-",
    "n-svc-",
    "n-emg-",
    "n-air-",
    "n-civ-",
    "n-work-",
    "n-med-",
    "n-gather-",
    "n-build-",
    "n-event-",
)


def permutation_for(rows: int, mode: str) -> list[int]:
    if mode == "north_ccw":
        return [(rows - r) % rows for r in range(rows)]
    if mode == "south_ccw":
        half = rows // 2
        return [(half - r + rows) % rows for r in range(rows)]
    raise ValueError(f"Unknown mode: {mode}")


def collect_targets() -> list[tuple[str, str, str, int]]:
    """Return sorted list of (group, sprite_id, mode, rows)."""
    targets: dict[tuple[str, str], tuple[str, int]] = {}

    def add(group: str, sprite_id: str, mode: str, min_facings: int = 2) -> None:
        sj_path = ART_DIR / group / sprite_id / "sprite.json"
        if not sj_path.exists():
            raise FileNotFoundError(f"Missing sprite.json for {group}/{sprite_id}")
        sj = json.loads(sj_path.read_text(encoding="utf-8"))
        rows = int(sj.get("facings", 1))
        if rows < min_facings:
            return
        if (group, sprite_id) in targets and targets[(group, sprite_id)][0] != mode:
            raise ValueError(f"Conflicting modes for {group}/{sprite_id}")
        targets[(group, sprite_id)] = (mode, rows)

    for sid in sorted(NORTH_CCW_UNITS):
        add("units", sid, "north_ccw")

    for sid in sorted(NORTH_CCW_BUILDINGS):
        add("buildings", sid, "north_ccw")

    for sid in sorted(SOUTH_CCW_SHARED):
        add("shared", sid, "south_ccw")

    for sid in sorted(NORTH_CCW_SHARED_EXACT):
        add("shared", sid, "north_ccw")

    shared_dir = ART_DIR / "shared"
    for entry in sorted(shared_dir.iterdir()):
        if not entry.is_dir():
            continue
        sid = entry.name
        if sid in SOUTH_CCW_SHARED or sid in NORTH_CCW_SHARED_EXACT:
            continue
        if any(sid.startswith(prefix) for prefix in NORTH_CCW_SHARED_PREFIXES_8PLUS):
            sj_path = entry / "sprite.json"
            if not sj_path.exists():
                continue
            sj = json.loads(sj_path.read_text(encoding="utf-8"))
            if int(sj.get("facings", 1)) >= 8:
                add("shared", sid, "north_ccw", min_facings=8)

    return [(g, sid, mode, rows) for (g, sid), (mode, rows) in sorted(targets.items())]


def reorder_png(png_path: Path, rows: int, perm: list[int], apply: bool) -> None:
    with Image.open(png_path) as src:
        img = src.copy()
        mode = img.mode
        palette = img.getpalette() if mode == "P" else None
        info = dict(src.info)
    width, height = img.size
    if height % rows != 0:
        raise ValueError(f"{png_path}: height {height} is not divisible by rows={rows}")
    if perm == list(range(rows)):
        return
    if not apply:
        return
    fh = height // rows
    out = Image.new(mode, (width, height))
    if palette is not None:
        out.putpalette(palette)
    for new_r, old_r in enumerate(perm):
        strip = img.crop((0, old_r * fh, width, (old_r + 1) * fh))
        out.paste(strip, (0, new_r * fh))
    save_kwargs = {}
    if "transparency" in info:
        save_kwargs["transparency"] = info["transparency"]
    out.save(png_path, format="PNG", **save_kwargs)


def main() -> int:
    parser = argparse.ArgumentParser(description="Losslessly reorder facing rows in HD sprite sheets.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--dry-run", action="store_true", help="List and validate targets without writing files.")
    group.add_argument("--apply", action="store_true", help="Reorder target PNG files in place.")
    args = parser.parse_args()

    targets = collect_targets()
    counts = {"north_ccw": 0, "south_ccw": 0}
    files_count = 0
    cloth_copies = 0

    for grp, sid, mode, rows in targets:
        counts[mode] += 1
        perm = permutation_for(rows, mode)
        sprite_dir = ART_DIR / grp / sid
        pngs = sorted(p for p in sprite_dir.iterdir() if p.is_file() and p.suffix.lower() == ".png")
        for png_path in pngs:
            reorder_png(png_path, rows, perm, apply=args.apply)
            files_count += 1
        cloth_copy = CLOTH_MASK_DIR / f"{sid}.png"
        if cloth_copy.exists():
            reorder_png(cloth_copy, rows, perm, apply=args.apply)
            cloth_copies += 1

    verb = "Reordered" if args.apply else "Validated (dry-run)"
    print(
        f"{verb} {len(targets)} sprites "
        f"(north_ccw={counts['north_ccw']}, south_ccw={counts['south_ccw']}), "
        f"{files_count} art PNGs, {cloth_copies} cloth-mask copies."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Downsamples and packs GV81 3D HD PBR sprite sheets from render-gv81.mjs.

Follows RA02 conventions strictly:
- NO cartoon black outlines (preserves clean 3D bevels, PBR textures, lighting)
- Premultiplied-alpha BOX downsample from 4x oversample
- Soft PCF contact shadows composited beneath solid props
- STRICT 2 px outer-ring alpha = 0 on EVERY frame
- Handles both 1-facing row sheets (`createRowDrawer`) and multi-facing sheets
  (`createSheetDrawer`, matching `getSheetLayout` row/col order).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter


def shrink(path, size):
    raw = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32) / 255.0
    raw[..., :3] *= raw[..., 3:]
    small = np.dstack([
        np.asarray(Image.fromarray(raw[..., i]).resize(size, Image.Resampling.BOX))
        for i in range(4)
    ])
    alpha = small[..., 3:]
    small[..., :3] = np.divide(
        small[..., :3], alpha, out=np.zeros_like(small[..., :3]), where=alpha > 0.004
    )
    return small


def over(top, under):
    a, b = top[..., 3:], under[..., 3:]
    alpha = a + b * (1.0 - a)
    rgb = np.divide(
        top[..., :3] * a + under[..., :3] * b * (1.0 - a),
        alpha,
        out=np.zeros_like(top[..., :3]),
        where=alpha > 0.004,
    )
    return np.dstack([rgb, alpha])


def clear_outer_ring(arr, ring=2):
    arr[:ring, :, :] = 0.0
    arr[-ring:, :, :] = 0.0
    arr[:, :ring, :] = 0.0
    arr[:, -ring:, :] = 0.0
    return arr


def finish(color, shadow, sprite_id):
    is_plant = "tree-" in sprite_id
    is_pond = "pond" in sprite_id or "white-water" in sprite_id

    sat = 0.84 if is_plant else 0.90
    grey = color[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    color[..., :3] = grey[..., None] + (color[..., :3] - grey[..., None]) * sat
    rgb = Image.fromarray((color[..., :3] * 255.0).clip(0, 255).astype(np.uint8)).filter(
        ImageFilter.UnsharpMask(0.65, 52 if is_plant else 46, 2)
    )
    color[..., :3] = np.asarray(rgb, dtype=np.float32) / 255.0

    # Zero cartoon black outlines — only soft natural shadow beneath ground props
    if shadow is not None and not is_pond:
        comp = over(color, shadow)
    else:
        comp = color

    # Strict 2 px outer-ring alpha = 0 so every sprite passes cleanly with zero clipped edges
    return clear_outer_ring(comp, 2)


def pack_row_sheet(raw, folder, sprite, spec):
    w, h = spec["size"]
    rows = spec["animations"]
    cols = max(a["frames"] for a in rows.values())
    sheet = Image.new("RGBA", (w * cols, h * len(rows)), (0, 0, 0, 0))
    warnings = []
    for y, (name, anim) in enumerate(rows.items()):
        for x in range(anim["frames"]):
            color = shrink(os.path.join(raw, f"{sprite}~{name}~0~{x}~color.png"), (w, h))
            shadow_path = os.path.join(raw, f"{sprite}~{name}~0~{x}~shadow.png")
            shadow = shrink(shadow_path, (w, h)) if os.path.exists(shadow_path) else None
            # Check raw edge touch before clearing 2 px border
            raw_border = np.concatenate([
                color[:2, :, 3].ravel(),
                color[-2:, :, 3].ravel(),
                color[:, :2, 3].ravel(),
                color[:, -2:, 3].ravel(),
            ])
            if raw_border.max() > 0.14:
                warnings.append(f"{name}/{x} ({raw_border.max():.2f})")
            pic = finish(color, shadow, sprite)
            sheet.paste(
                Image.fromarray((pic * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"),
                (x * w, y * h),
            )
    return sheet, warnings


def pack_facing_sheet(raw, folder, sprite, spec):
    """Matches `getSheetLayout` in scripts/art/unitCatalog.js:
    rows = facings (0..facings-1),
    cols = sorted `(animation, frame)` slots concatenated horizontally.
    """
    w, h = spec["size"]
    facings = spec["facings"]
    anims = spec["animations"]
    sorted_anims = sorted(anims.keys())
    columns = [(name, f) for name in sorted_anims for f in range(anims[name]["frames"])]
    sheet = Image.new("RGBA", (w * len(columns), h * facings), (0, 0, 0, 0))
    warnings = []
    for facing in range(facings):
        for col_x, (name, x) in enumerate(columns):
            color = shrink(os.path.join(raw, f"{sprite}~{name}~{facing}~{x}~color.png"), (w, h))
            shadow_path = os.path.join(raw, f"{sprite}~{name}~{facing}~{x}~shadow.png")
            shadow = shrink(shadow_path, (w, h)) if os.path.exists(shadow_path) else None
            raw_border = np.concatenate([
                color[:2, :, 3].ravel(),
                color[-2:, :, 3].ravel(),
                color[:, :2, 3].ravel(),
                color[:, -2:, 3].ravel(),
            ])
            if raw_border.max() > 0.14:
                warnings.append(f"{name}/f{facing}/{x} ({raw_border.max():.2f})")
            pic = finish(color, shadow, sprite)
            sheet.paste(
                Image.fromarray((pic * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"),
                (col_x * w, facing * h),
            )
    return sheet, warnings


def main(raw, art):
    sprites = sorted({name.split("~")[0] for name in os.listdir(raw) if name.endswith(".png")})
    for sprite in sprites:
        folder = os.path.join(art, sprite)
        with open(os.path.join(folder, "sprite.json"), encoding="utf-8") as fh:
            spec = json.load(fh)
        if spec.get("facings", 1) > 1:
            sheet, warnings = pack_facing_sheet(raw, folder, sprite, spec)
        else:
            sheet, warnings = pack_row_sheet(raw, folder, sprite, spec)
        out_path = os.path.join(folder, "sheet.png")
        sheet.save(out_path, optimize=True)
        total = sum(a["frames"] for a in spec["animations"].values()) * spec.get("facings", 1)
        kb = os.path.getsize(out_path) // 1024
        msg = f"{sprite}: {total} frames ({spec['size'][0]}x{spec['size'][1]}, facings={spec.get('facings', 1)}), {kb} KB"
        if warnings:
            msg += f" | WARN border touch: {', '.join(warnings[:6])}"
            if len(warnings) > 6:
                msg += f" (+{len(warnings) - 6} more)"
        print(msg)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

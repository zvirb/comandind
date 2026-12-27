"""Shrinks the raw renders of render-nature.mjs and lays each set out as one sheet.

A row per animation, a column per version. The picture is softly sharpened and
gets a thin dark edge, lighter than that of the vehicles so that they stand out.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

EDGE = (24, 26, 22)
EDGE_ALPHA = 0.42
# Scenery is a little paler than units, so that units stand out
SATURATION = 0.76
# Lies flat and fades into the ground: no edge, and a soft rim instead
SOFT = {"drift"}


def shrink(path, size):
    """Scale down with the colours weighed by alpha, so no dark fringe appears."""
    raw = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32) / 255
    raw[..., :3] *= raw[..., 3:]
    small = np.dstack([np.asarray(Image.fromarray(raw[..., i]).resize(size, Image.Resampling.BOX)) for i in range(4)])
    alpha = small[..., 3:]
    small[..., :3] = np.divide(small[..., :3], alpha, out=np.zeros_like(small[..., :3]), where=alpha > 0.004)
    return small


def over(top, under):
    a, b = top[..., 3:], under[..., 3:]
    alpha = a + b * (1 - a)
    rgb = np.divide(top[..., :3] * a + under[..., :3] * b * (1 - a), alpha, out=np.zeros_like(top[..., :3]), where=alpha > 0.004)
    return np.dstack([rgb, alpha])


def finish(color, shadow, soft):
    if soft:
        blurred = Image.fromarray((color[..., 3] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))
        color[..., 3] = (np.asarray(blurred, dtype=np.float32) / 255 * 2 - 1).clip(0, 1) * 0.6
        return color
    grey = color[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    color[..., :3] = grey[..., None] + (color[..., :3] - grey[..., None]) * SATURATION
    rgb = Image.fromarray((color[..., :3] * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(0.8, 70, 2))
    color[..., :3] = np.asarray(rgb, dtype=np.float32) / 255
    alpha = color[..., 3]
    grown = alpha.copy()
    for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
        grown = np.maximum(grown, np.roll(alpha, step, axis))
    edge = np.dstack([np.broadcast_to(np.array(EDGE, dtype=np.float32) / 255, (*alpha.shape, 3)), grown * EDGE_ALPHA])
    return over(color, over(edge, shadow))


def main(raw, art):
    for sprite in sorted({name.split("~")[0] for name in os.listdir(raw)}):
        folder = os.path.join(art, sprite)
        with open(os.path.join(folder, "sprite.json"), encoding="utf-8") as file:
            spec = json.load(file)
        w, h = spec["size"]
        rows = spec["animations"]
        sheet = Image.new("RGBA", (w * max(a["frames"] for a in rows.values()), h * len(rows)))
        for y, (name, animation) in enumerate(rows.items()):
            for x in range(animation["frames"]):
                layers = [shrink(os.path.join(raw, f"{sprite}~{name}~{x}~{layer}.png"), (w, h)) for layer in ("color", "shadow")]
                picture = finish(*layers, name in SOFT)
                border = np.concatenate([picture[0, :, 3], picture[-1, :, 3], picture[:, 0, 3], picture[:, -1, 3]])
                if border.max() > 0.2:
                    print(f"cut off at the edge: {sprite} {name} {x}")
                sheet.paste(Image.fromarray((picture * 255).round().clip(0, 255).astype(np.uint8), "RGBA"), (x * w, y * h))
        sheet.save(os.path.join(folder, "sheet.png"), optimize=True)
        print(f"{sprite}: {sum(a['frames'] for a in rows.values())} pictures, {os.path.getsize(os.path.join(folder, 'sheet.png')) // 1024} KB")


main(sys.argv[1], sys.argv[2])

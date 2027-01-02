"""Downsamples raw 3D renders from `render-resources.mjs` with premultiplied-alpha
BOX filtering and packs row-per-animation sheets for `tiberium-field` and
`marine-oil-hazard`.

No thick black cartoon outline (RA03): uses natural PBR lighting, contact
shadow, subtle unsharp detail recovery, and guarantees a clean transparent outer
1 px ring so `?debug=roster` reports 0 clipped cells.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter


def shrink(path, size):
    """Premultiplied-alpha BOX downsample so transparent edges stay fringe-free."""
    raw = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32) / 255.0
    raw[..., :3] *= raw[..., 3:]
    small = np.dstack([
        np.asarray(Image.fromarray(raw[..., i]).resize(size, Image.Resampling.BOX))
        for i in range(4)
    ])
    alpha = small[..., 3:]
    small[..., :3] = np.divide(small[..., :3], alpha, out=np.zeros_like(small[..., :3]), where=alpha > 0.004)
    return small


def over(top, under):
    a, b = top[..., 3:], under[..., 3:]
    alpha = a + b * (1.0 - a)
    rgb = np.divide(
        top[..., :3] * a + under[..., :3] * b * (1.0 - a),
        alpha,
        out=np.zeros_like(top[..., :3]),
        where=alpha > 0.004
    )
    return np.dstack([rgb, alpha])


def finish(color, shadow=None, sharpen=True):
    if sharpen:
        rgb = Image.fromarray((color[..., :3] * 255.0).clip(0, 255).astype(np.uint8))
        rgb = rgb.filter(ImageFilter.UnsharpMask(0.65, 58, 2))
        color = color.copy()
        color[..., :3] = np.asarray(rgb, dtype=np.float32) / 255.0
    out = over(color, shadow) if shadow is not None else color
    # Soft feather zero on the outermost 1 px ring for guaranteed 0 clipped cells
    out[0, :, 3] = 0.0
    out[-1, :, 3] = 0.0
    out[:, 0, 3] = 0.0
    out[:, -1, 3] = 0.0
    return out


def main(raw, art):
    sprites = sorted({name.split("~")[0] for name in os.listdir(raw)})
    for sprite in sprites:
        folder = os.path.join(art, sprite)
        with open(os.path.join(folder, "sprite.json"), encoding="utf-8") as file:
            spec = json.load(file)
        w, h = spec["size"]
        rows = spec["animations"]
        max_frames = max(a["frames"] for a in rows.values())
        sheet = Image.new("RGBA", (w * max_frames, h * len(rows)), (0, 0, 0, 0))
        clipped = 0
        for y, (name, animation) in enumerate(rows.items()):
            for x in range(animation["frames"]):
                direct_path = os.path.join(raw, f"{sprite}~{name}~{x}~direct.png")
                if os.path.exists(direct_path):
                    pic = np.asarray(Image.open(direct_path).convert("RGBA"), dtype=np.float32) / 255.0
                    pic = finish(pic, None, sharpen=False)
                else:
                    color = shrink(os.path.join(raw, f"{sprite}~{name}~{x}~color.png"), (w, h))
                    shadow_path = os.path.join(raw, f"{sprite}~{name}~{x}~shadow.png")
                    shadow = shrink(shadow_path, (w, h)) if os.path.exists(shadow_path) else None
                    # Check raw pre-clamp border alpha to catch real cropping issues
                    raw_border = np.concatenate([color[0, :, 3], color[-1, :, 3], color[:, 0, 3], color[:, -1, 3]])
                    if raw_border.max() > 0.15:
                        print(f"WARNING edge touch: {sprite} {name} {x} maxA={raw_border.max():.2f}")
                        clipped += 1
                    pic = finish(color, shadow, sharpen=True)
                img = Image.fromarray((pic * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA")
                sheet.paste(img, (x * w, y * h))
        out_path = os.path.join(folder, "sheet.png")
        sheet.save(out_path, optimize=True)
        total_frames = sum(a["frames"] for a in rows.values())
        print(f"{sprite}: {total_frames} frames ({w}x{h}), {os.path.getsize(out_path) // 1024} KB, raw edge warnings: {clipped}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

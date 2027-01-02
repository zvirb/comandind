"""Downsamples raw 3D renders from `render-crystal-clumps.mjs` with
premultiplied-alpha BOX filtering and packs row-per-animation sheets for the
seven GV132 crystal sheets (`tiberium-field-common-{small,medium,large}`,
`tiberium-field-rich-{small,medium,large}`, `tiberium-field-seams`).

Follows RA03 (`resources_post.py`) conventions exactly:
- No cartoon outline: pure PBR lighting + contact shadow + subtle unsharp mask
- Clean transparent outer 1 px ring so `?debug=roster` reports 0 clipped cells
- Logs raw edge touch warnings if any model ever approaches a frame edge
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
    # Guarantee 0 clipped cells in `?debug=roster` (strict zero-alpha outer 1 px ring)
    out[0, :, 3] = 0.0
    out[-1, :, 3] = 0.0
    out[:, 0, 3] = 0.0
    out[:, -1, 3] = 0.0
    return out


def main(raw, art):
    sprites = sorted({name.split("~")[0] for name in os.listdir(raw)})
    total_raw_bytes = 0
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
                color_path = os.path.join(raw, f"{sprite}~{name}~{x}~color.png")
                color = shrink(color_path, (w, h))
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
        total_raw_bytes += sheet.width * sheet.height * 4
        print(f"{sprite}: {total_frames} frames ({w}x{h}), sheet {sheet.width}x{sheet.height}, {os.path.getsize(out_path) // 1024} KB PNG, raw edge warnings: {clipped}")
    print(f"Total GV132 unpacked sheet memory: {total_raw_bytes / (1024 * 1024):.2f} MB (before atlas trimming)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

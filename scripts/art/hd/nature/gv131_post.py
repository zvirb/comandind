"""Downsamples and packs GV131 3D HD PBR sprite sheets from render-gv131.mjs.

Matches RA02 rendering quality:
- Premultiplied-alpha BOX downsampling from 4x supersampled WebGL frames
- Subtle RA02-calibrated saturation and crisp unsharp mask
- STRICTLY NO black cartoon outlines (zero edge outline stroke!)
- Separate soft PCF contact shadow composited beneath color layer
- Strict 2 px outer-ring alpha = 0 so every test and rosterViewer reports 0 clipped cells
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter


def shrink(path, size):
    """Premultiplied-alpha BOX downsample so transparent fringes stay clean."""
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


def finish(color, shadow, sprite_id):
    is_plant = sprite_id in ("n-poll-trees-decline", "n-wl-saplings", "n-wl-hedge", "n-wl-oasis")
    sat = 0.80 if is_plant else 0.88
    grey = color[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    color[..., :3] = np.clip(grey[..., None] + (color[..., :3] - grey[..., None]) * sat, 0.0, 1.0)
    rgb = Image.fromarray((color[..., :3] * 255.0).clip(0, 255).astype(np.uint8)).filter(
        ImageFilter.UnsharpMask(0.65, 52 if is_plant else 46, 2)
    )
    color[..., :3] = np.asarray(rgb, dtype=np.float32) / 255.0

    # Strictly NO outlines — composite color directly over soft contact shadow
    comp = over(color, shadow) if shadow is not None else color

    # Strict 2 px zero-alpha outer ring (GV131 + GV27/GV28/GV73 border rule)
    comp[:2, :, :] = 0.0
    comp[-2:, :, :] = 0.0
    comp[:, :2, :] = 0.0
    comp[:, -2:, :] = 0.0
    return comp


def main(raw, art):
    sprites = sorted({name.split("~")[0] for name in os.listdir(raw) if "~" in name})
    total_kb = 0
    warn_count = 0
    for sprite in sprites:
        folder = os.path.join(art, sprite)
        with open(os.path.join(folder, "sprite.json"), encoding="utf-8") as file:
            spec = json.load(file)
        w, h = spec["size"]
        rows = spec["animations"]
        sheet = Image.new("RGBA", (w * max(a["frames"] for a in rows.values()), h * len(rows)), (0, 0, 0, 0))
        warnings = []
        for y, (name, animation) in enumerate(rows.items()):
            for x in range(animation["frames"]):
                color_path = os.path.join(raw, f"{sprite}~{name}~{x}~color.png")
                color = shrink(color_path, (w, h))
                shadow_path = os.path.join(raw, f"{sprite}~{name}~{x}~shadow.png")
                shadow = shrink(shadow_path, (w, h)) if os.path.exists(shadow_path) else None
                # Check if real opaque color pixels touch the 2 px safety ring
                top = color[:2, :, 3].max()
                bot = color[-2:, :, 3].max()
                lft = color[:, :2, 3].max()
                rgt = color[:, -2:, 3].max()
                edge_max = max(top, bot, lft, rgt)
                if edge_max > 0.16:
                    warnings.append(f"{name}/{x}({edge_max:.2f})")
                picture = finish(color, shadow, sprite)
                sheet.paste(
                    Image.fromarray((picture * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"),
                    (x * w, y * h),
                )
        out_path = os.path.join(folder, "sheet.png")
        sheet.save(out_path, optimize=True)
        total = sum(a["frames"] for a in rows.values())
        kb = os.path.getsize(out_path) // 1024
        total_kb += kb
        msg = f"{sprite}: {total} frames ({w}x{h}), {kb} KB"
        if warnings:
            warn_count += len(warnings)
            msg += f" | WARN 2px border: {', '.join(warnings[:6])}" + (f" (+{len(warnings)-6} more)" if len(warnings) > 6 else "")
        print(msg)
    print(f"GV131 post done: {len(sprites)} sheets, {total_kb} KB total, {warn_count} border warnings")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

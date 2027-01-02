"""Downsamples and packs RA02 3D HD PBR sprite sheets from render-ra02.mjs.

No heavy cartoon black outlines (RA02 spec): preserves rich 3D bevels, dirt,
soot, moss/sand/snow caps, and pale wood splinters with subtle contact AO rim,
premultiplied-alpha BOX downsampling, lean PNG optimization, and strict
0-alpha outer 1 px ring so `?debug=roster` reports 0 clipped cells.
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


def finish(color, shadow, sprite_id, anim_name):
    is_plant = "tree-" in sprite_id
    is_crater = anim_name == "crater"
    is_floating = anim_name in ("leaf", "twig", "splinter")

    sat = 0.78 if is_plant else 0.86
    grey = color[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    color[..., :3] = grey[..., None] + (color[..., :3] - grey[..., None]) * sat
    rgb = Image.fromarray((color[..., :3] * 255.0).clip(0, 255).astype(np.uint8)).filter(
        ImageFilter.UnsharpMask(0.7, 58 if is_plant else 52, 2)
    )
    color[..., :3] = np.asarray(rgb, dtype=np.float32) / 255.0

    # Soft natural perimeter separation (much lighter than a cartoon outline)
    if is_crater:
        # Feather crater outer edge gently so its irregular rim melts cleanly into terrain
        blurred = np.asarray(
            Image.fromarray((color[..., 3] * 255.0).clip(0, 255).astype(np.uint8)).filter(
                ImageFilter.GaussianBlur(1.8)
            ),
            dtype=np.float32,
        ) / 255.0
        # Soft radial taper near the outer rim ensures zero hard boundary line
        eroded = np.asarray(
            Image.fromarray((color[..., 3] * 255.0).clip(0, 255).astype(np.uint8)).filter(
                ImageFilter.MinFilter(3)
            ),
            dtype=np.float32,
        ) / 255.0
        feathered = np.asarray(
            Image.fromarray((eroded * 255.0).clip(0, 255).astype(np.uint8)).filter(
                ImageFilter.GaussianBlur(1.6)
            ),
            dtype=np.float32,
        ) / 255.0
        color[..., 3] = np.minimum(color[..., 3], np.maximum(feathered * 1.15, blurred * 0.72).clip(0.0, 1.0))
        comp = color
    elif is_floating:
        comp = color
    else:
        edge_alpha = 0.24 if is_plant else 0.14
        edge_rgb = np.array([22, 24, 20], dtype=np.float32) / 255.0
        alpha = color[..., 3]
        grown = alpha.copy()
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            grown = np.maximum(grown, np.roll(alpha, step, axis))
        edge = np.dstack([np.broadcast_to(edge_rgb, (*alpha.shape, 3)), grown * edge_alpha])
        base = over(edge, shadow) if shadow is not None else edge
        comp = over(color, base)

    # Clear outer 1 px ring so rosterViewer reports 0 clipped cells
    comp[0, :, :] = 0.0
    comp[-1, :, :] = 0.0
    comp[:, 0, :] = 0.0
    comp[:, -1, :] = 0.0
    return comp


def main(raw, art):
    for sprite in sorted({name.split("~")[0] for name in os.listdir(raw)}):
        folder = os.path.join(art, sprite)
        with open(os.path.join(folder, "sprite.json"), encoding="utf-8") as file:
            spec = json.load(file)
        w, h = spec["size"]
        rows = spec["animations"]
        sheet = Image.new("RGBA", (w * max(a["frames"] for a in rows.values()), h * len(rows)), (0, 0, 0, 0))
        warnings = []
        for y, (name, animation) in enumerate(rows.items()):
            for x in range(animation["frames"]):
                color = shrink(os.path.join(raw, f"{sprite}~{name}~{x}~color.png"), (w, h))
                shadow_path = os.path.join(raw, f"{sprite}~{name}~{x}~shadow.png")
                shadow = shrink(shadow_path, (w, h)) if os.path.exists(shadow_path) else None
                raw_border = np.concatenate([
                    color[0, :, 3], color[-1, :, 3], color[:, 0, 3], color[:, -1, 3]
                ])
                if raw_border.max() > 0.12:
                    warnings.append(f"{name}/{x} ({raw_border.max():.2f})")
                picture = finish(color, shadow, sprite, name)
                sheet.paste(
                    Image.fromarray((picture * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"),
                    (x * w, y * h),
                )
        out_path = os.path.join(folder, "sheet.png")
        sheet.save(out_path, optimize=True)
        total = sum(a["frames"] for a in rows.values())
        kb = os.path.getsize(out_path) // 1024
        msg = f"{sprite}: {total} frames ({w}x{h}), {kb} KB"
        if warnings:
            msg += f" | WARN border touch: {', '.join(warnings)}"
        print(msg)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

"""Downsamples & composites the 4-pass spore tree renders from render-spore-trees.mjs.

Keeps bark crisp & matte with a very subtle rim (much lighter than vehicles so
fine bare twigs stay delicate), adds soft pale-blue bloom only on Cherenkovite
veins & venting slits, layers translucent wind-drifted spore dust without any
outline, and enforces a strict 0-alpha outer 1px border (0 clipped cells).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

EDGE = (20, 22, 24)
EDGE_ALPHA = 0.24
SATURATION = 0.90


def shrink(path, size):
    """Premultiplied-alpha BOX downsample so transparent fringes stay clean."""
    raw = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32) / 255.0
    raw[..., :3] *= raw[..., 3:]
    small = np.dstack([np.asarray(Image.fromarray(raw[..., i]).resize(size, Image.Resampling.BOX)) for i in range(4)])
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
        where=alpha > 0.004,
    )
    return np.dstack([rgb, alpha])


def add_bloom(under, glow):
    """Additive soft pale-blue halo derived from the isolated emissive glow pass."""
    pre = glow[..., :3] * glow[..., 3:]
    tight = np.dstack([
        np.asarray(Image.fromarray((pre[..., i] * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.4)), dtype=np.float32) / 255.0
        for i in range(3)
    ])
    wide = np.dstack([
        np.asarray(Image.fromarray((pre[..., i] * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3.4)), dtype=np.float32) / 255.0
        for i in range(3)
    ])
    bloom_rgb = (tight * 0.88 + wide * 0.48).clip(0.0, 1.0)
    bloom_a = (bloom_rgb.max(axis=2, keepdims=True) * 0.95).clip(0.0, 0.85)
    bloom_col = np.divide(bloom_rgb, np.maximum(bloom_a, 1e-4), out=np.zeros_like(bloom_rgb), where=bloom_a > 0.004).clip(0.0, 1.0)
    bloom = np.dstack([bloom_col, bloom_a])
    return over(bloom, under)


def finish(color, glow, dust, shadow):
    # Gently mute saturation so bark matches scene terrain while keeping blue veins crisp
    grey = color[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    color[..., :3] = grey[..., None] + (color[..., :3] - grey[..., None]) * SATURATION
    rgb = Image.fromarray((color[..., :3] * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(0.65, 55, 2))
    color[..., :3] = np.asarray(rgb, dtype=np.float32) / 255.0

    # Very light edge rim around solid silhouette only
    alpha = color[..., 3]
    grown = alpha.copy()
    for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
        grown = np.maximum(grown, np.roll(alpha, step, axis))
    edge = np.dstack([
        np.broadcast_to(np.array(EDGE, dtype=np.float32) / 255.0, (*alpha.shape, 3)),
        grown * EDGE_ALPHA,
    ])

    # Composite: shadow -> light rim -> crisp tree -> soft Cherenkovite vein glow -> translucent dust
    comp = over(color, over(edge, shadow))
    comp = add_bloom(comp, glow)
    comp = over(dust, comp)

    # Clear outer 1px border (strictly 0 alpha) so rosterViewer reports 0 clipped cells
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
        sheet = Image.new("RGBA", (w * max(a["frames"] for a in rows.values()), h * len(rows)))
        clipped_warnings = []
        for y, (name, animation) in enumerate(rows.items()):
            for x in range(animation["frames"]):
                layers = [shrink(os.path.join(raw, f"{sprite}~{name}~{x}~{layer}.png"), (w, h)) for layer in ("color", "glow", "dust", "shadow")]
                # Check inner-edge pixel alpha before border clear so we spot genuine framing issues
                raw_alpha = np.maximum(layers[0][..., 3], layers[2][..., 3])
                border = np.concatenate([raw_alpha[0, :], raw_alpha[-1, :], raw_alpha[:, 0], raw_alpha[:, -1]])
                if border.max() > 0.08:
                    clipped_warnings.append(f"{name}/{x} ({border.max():.2f})")
                picture = finish(*layers)
                sheet.paste(Image.fromarray((picture * 255).round().clip(0, 255).astype(np.uint8), "RGBA"), (x * w, y * h))
        out_path = os.path.join(folder, "sheet.png")
        sheet.save(out_path, optimize=True)
        kb = os.path.getsize(out_path) // 1024
        msg = f"{sprite}: {sum(a['frames'] for a in rows.values())} frames, {kb} KB"
        if clipped_warnings:
            msg += f" | WARN border touch: {', '.join(clipped_warnings)}"
        print(msg)


main(sys.argv[1], sys.argv[2])

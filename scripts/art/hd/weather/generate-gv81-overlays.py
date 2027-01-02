"""Generates soft volumetric atmospheric overlay sheets for GV81:
  - art/shared/n-acid-rain-overlay  (160x120: rain-light, rain-heavy, hiss-steam)
  - art/shared/n-smog-roll-overlay  (192x128: roll-in, thicken, swirl, wind-tear)

Zero hard cartoon outlines or flat strokes. Truly tileable periodic FBM noise
(zero vertical/horizontal roll seams, zero vortex center pinch dot, organic
jagged wind-tear clouds). All peak opacities strictly <= 0.58 (DS16 §5 <= 0.60).
Outer 2 px border ring strictly alpha = 0.
"""
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def clear_outer_ring(arr, ring=2):
    arr[:ring, :, :] = 0.0
    arr[-ring:, :, :] = 0.0
    arr[:, :ring, :] = 0.0
    arr[:, -ring:, :] = 0.0
    return arr


def periodic_smooth_noise(h, w, gh, gw, seed):
    """Generates seamless tileable value noise using wrapped padding before resize."""
    rng = np.random.default_rng(seed)
    base = rng.random((gh, gw), dtype=np.float32)
    # Pad by 2 cells wrapped on all edges so BICUBIC resize stays strictly periodic
    pad = np.pad(base, ((2, 2), (2, 2)), mode="wrap")
    ph, pw = gh + 4, gw + 4
    cell_y = max(1, int(round(h / gh)))
    cell_x = max(1, int(round(w / gw)))
    big_h = ph * cell_y
    big_w = pw * cell_x
    img = Image.fromarray((pad * 255.0).astype(np.uint8), mode="L").resize(
        (big_w, big_h), Image.Resampling.BICUBIC
    )
    arr = np.asarray(img, dtype=np.float32) / 255.0
    y0 = 2 * cell_y
    x0 = 2 * cell_x
    crop = arr[y0:y0 + gh * cell_y, x0:x0 + gw * cell_x]
    if crop.shape != (h, w):
        crop = np.asarray(
            Image.fromarray((crop * 255.0).astype(np.uint8), mode="L").resize((w, h), Image.Resampling.BILINEAR),
            dtype=np.float32,
        ) / 255.0
    return crop


def fbm(h, w, seed, shift_x=0.0, shift_y=0.0, octaves=4):
    """Seamless multi-octave periodic value noise with smooth wrapped advection."""
    out = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i in range(octaves):
        freq = 2 ** (i + 1)
        gh = max(2, freq)
        gw = max(2, int(round(freq * (w / max(1, h)))))
        layer = periodic_smooth_noise(h, w, gh, gw, seed + i * 97)
        sx = int(round(shift_x * (1.0 + i * 0.42))) % w
        sy = int(round(shift_y * (1.0 + i * 0.35))) % h
        if sx:
            layer = np.roll(layer, sx, axis=1)
        if sy:
            layer = np.roll(layer, sy, axis=0)
        out += layer * amp
        norm += amp
        amp *= 0.52
    return out / max(norm, 1e-6)


def make_acid_rain_sheet(out_dir):
    w, h = 160, 120
    rows = {
        "rain-light": {"frames": 6, "fps": 8, "loop": True},
        "rain-heavy": {"frames": 6, "fps": 10, "loop": True},
        "hiss-steam": {"frames": 8, "fps": 7, "loop": True},
    }
    sheet = Image.new("RGBA", (w * 8, h * len(rows)), (0, 0, 0, 0))

    for r_idx, (name, density, alpha_mul, streak_len) in enumerate([
        ("rain-light", 46, 0.44, 18),
        ("rain-heavy", 96, 0.56, 25),
    ]):
        for f in range(rows[name]["frames"]):
            rng = np.random.default_rng(8100 + r_idx * 313)
            xs = rng.uniform(5, w - 5, density)
            ys = rng.uniform(0, h, density)
            depths = rng.uniform(0.45, 1.0, density)

            scale = 2
            layer = Image.new("RGBA", (w * scale, h * scale), (0, 0, 0, 0))
            draw = ImageDraw.Draw(layer)
            phase = f / rows[name]["frames"]
            for i in range(density):
                d = depths[i]
                fall_y = ((ys[i] + phase * h * (1.2 + 0.8 * d)) % (h - 8)) + 4
                fall_x = ((xs[i] - phase * 26.0 * d) % (w - 10)) + 5
                ln = streak_len * (0.65 + 0.65 * d)
                dx = -ln * 0.24
                dy = ln
                # Multi-segment tapered teardrop rain streak (brighter yellow-amber lower head)
                x0, y0 = (fall_x - dx * 0.5) * scale, (fall_y - dy * 0.5) * scale
                xm, ym = (fall_x + dx * 0.15) * scale, (fall_y + dy * 0.15) * scale
                x1, y1 = (fall_x + dx * 0.5) * scale, (fall_y + dy * 0.5) * scale
                tail_col = (int(204 + 22 * d), int(206 + 16 * d), int(122 + 20 * d), int(255 * alpha_mul * (0.20 + 0.28 * d)))
                head_col = (int(222 + 22 * d), int(220 + 18 * d), int(130 + 20 * d), int(255 * alpha_mul * (0.58 + 0.42 * d)))
                draw.line([(x0, y0), (xm, ym)], fill=tail_col, width=1)
                draw.line([(xm, ym), (x1, y1)], fill=head_col, width=1 if d < 0.72 else 2)

                if fall_y > h * 0.68 and (i + f) % 3 == 0:
                    rx = (3.5 + 3.2 * ((f * 0.37 + i * 0.19) % 1.0)) * scale
                    ry = rx * 0.42
                    cx, cy = fall_x * scale, min(h - 5, fall_y + 4) * scale
                    draw.ellipse(
                        [(cx - rx, cy - ry), (cx + rx, cy + ry)],
                        outline=(230, 224, 152, int(255 * alpha_mul * 0.48)),
                        width=1,
                    )

            soft = layer.filter(ImageFilter.GaussianBlur(0.85)).resize(
                (w, h), Image.Resampling.LANCZOS
            )
            arr = np.asarray(soft, dtype=np.float32) / 255.0
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
            nx = (xx / (w - 1) - 0.5) * 2.0
            ny = (yy / (h - 1) - 0.5) * 2.0
            edge_fade = np.clip(1.0 - np.maximum(np.abs(nx), np.abs(ny)) ** 3.2, 0.0, 1.0)
            arr[..., 3] = np.clip(arr[..., 3] * edge_fade, 0.0, 0.56)
            clear_outer_ring(arr, 2)
            sheet.paste(
                Image.fromarray((arr * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"),
                (f * w, r_idx * h),
            )

    # Row 2: crisp curling hiss-steam wisps rising from hot metal
    r_idx = 2
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / (w - 1)
    v = yy / (h - 1)
    for f in range(rows["hiss-steam"]["frames"]):
        t = f / rows["hiss-steam"]["frames"]
        noise_a = fbm(h, w, 9101, shift_x=t * 16.0, shift_y=t * 54.0, octaves=4)
        noise_b = fbm(h, w, 9209, shift_x=-t * 22.0, shift_y=t * 74.0, octaves=4)
        wisp = np.zeros((h, w), dtype=np.float32)
        for idx, (cx, base_y, rad) in enumerate([
            (0.28, 0.78, 0.14),
            (0.50, 0.80, 0.18),
            (0.72, 0.76, 0.13),
        ]):
            sway = 0.048 * np.sin(v * 6.5 + t * 2.0 * math.pi + idx * 2.1)
            dist_x = np.abs(u - (cx + sway)) / (rad * (1.22 - 0.52 * v))
            rise_env = np.clip((base_y + 0.04 - v) / 0.68, 0.0, 1.0)
            rise_fade = np.clip(np.sin(rise_env * math.pi), 0.0, 1.0) ** 0.72
            col_mask = np.exp(-2.1 * dist_x * dist_x) * rise_fade
            wisp = np.maximum(wisp, col_mask)

        sizzle = np.exp(-((v - 0.78) / 0.045) ** 2) * np.clip((u - 0.16) * (0.88 - u) * 12.0, 0.0, 1.0)
        sizzle_n = np.clip((noise_b - 0.45) * 3.5, 0.0, 1.0) * sizzle

        curls = np.clip((0.55 * noise_a + 0.45 * noise_b - 0.28) * 2.35, 0.0, 1.0)
        density = np.clip(curls * wisp + sizzle_n * 0.55, 0.0, 1.0)
        edge_x = np.clip(np.sin(np.clip(u, 0.0, 1.0) * math.pi), 0.0, 1.0) ** 0.45
        edge_y = np.clip(np.sin(np.clip(v, 0.0, 1.0) * math.pi), 0.0, 1.0) ** 0.45
        alpha = np.clip(density * edge_x * edge_y * 0.58, 0.0, 0.58)

        arr = np.zeros((h, w, 4), dtype=np.float32)
        arr[..., 0] = np.clip(0.82 + 0.14 * (1.0 - v), 0.0, 1.0)
        arr[..., 1] = np.clip(0.84 + 0.12 * (1.0 - v), 0.0, 1.0)
        arr[..., 2] = np.clip(0.68 + 0.24 * (1.0 - v), 0.0, 1.0)
        arr[..., 3] = alpha
        clear_outer_ring(arr, 2)
        sheet.paste(
            Image.fromarray((arr * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"),
            (f * w, r_idx * h),
        )

    os.makedirs(out_dir, exist_ok=True)
    sheet.save(os.path.join(out_dir, "sheet.png"), optimize=True)
    spec = {
        "size": [w, h],
        "anchor": [0.5, 0.5],
        "facings": 1,
        "team": False,
        "animations": rows,
    }
    with open(os.path.join(out_dir, "sprite.json"), "w", encoding="utf-8") as fh:
        json.dump(spec, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(out_dir, "draw.js"), "w", encoding="utf-8") as fh:
        fh.write('import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("n-acid-rain-overlay");\n')
    print(f"n-acid-rain-overlay: 20 frames ({w}x{h}), {os.path.getsize(os.path.join(out_dir, 'sheet.png')) // 1024} KB")


def make_smog_roll_sheet(out_dir):
    w, h = 192, 128
    rows = {
        "roll-in": {"frames": 8, "fps": 5, "loop": True},
        "thicken": {"frames": 8, "fps": 4, "loop": True},
        "swirl": {"frames": 8, "fps": 5, "loop": True},
        "wind-tear": {"frames": 8, "fps": 6, "loop": True},
    }
    sheet = Image.new("RGBA", (w * 8, h * len(rows)), (0, 0, 0, 0))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / (w - 1)
    v = yy / (h - 1)

    env = (np.clip(np.sin(np.clip(u, 0.0, 1.0) * math.pi), 0.0, 1.0) ** 0.36) * (
        np.clip(np.sin(np.clip(v, 0.0, 1.0) * math.pi), 0.0, 1.0) ** 0.34
    )

    # Richer 1952 London yellow-black pea-souper palette
    hi = np.array([162, 134, 48], dtype=np.float32) / 255.0
    mid = np.array([94, 76, 30], dtype=np.float32) / 255.0
    dark = np.array([28, 23, 14], dtype=np.float32) / 255.0
    MAX_ALPHA = 0.57  # Strictly <= 0.60 per DS16 §5

    def paint_fog(density, height_bias=1.0):
        shade_t = np.clip(v * 0.88 * height_bias + (1.0 - density) * 0.14, 0.0, 1.0)
        rgb = np.where(
            shade_t[..., None] < 0.5,
            hi * (1.0 - shade_t[..., None] * 2.0) + mid * (shade_t[..., None] * 2.0),
            mid * (1.0 - (shade_t[..., None] - 0.5) * 2.0) + dark * ((shade_t[..., None] - 0.5) * 2.0),
        )
        alpha = np.clip(density * env * MAX_ALPHA, 0.0, MAX_ALPHA)
        return np.dstack([rgb, alpha])

    # Row 0: roll-in (seamless creeping bank moving smoothly left -> right)
    for f in range(8):
        t = f / 7.0
        n1 = fbm(h, w, 7301, shift_x=t * 48.0, shift_y=-t * 6.0, octaves=4)
        n2 = fbm(h, w, 7399, shift_x=t * 74.0, shift_y=t * 8.0, octaves=4)
        cloud = 0.58 * n1 + 0.42 * n2
        front = 0.10 + 0.98 * t + (cloud - 0.5) * 0.42
        mask = np.clip((front - u) / 0.28, 0.0, 1.0)
        ground_w = 0.54 + 0.46 * np.clip(v * 1.15, 0.0, 1.0)
        d = np.clip(mask * ground_w * (0.48 + 0.82 * cloud), 0.0, 1.0)
        arr = clear_outer_ring(paint_fog(d, 0.98), 2)
        sheet.paste(Image.fromarray((arr * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"), (f * w, 0))

    # Row 1: thicken (light haze deepening into dense yellow-black pea-souper)
    for f in range(8):
        t = f / 7.0
        n1 = fbm(h, w, 7501, shift_x=t * 18.0, shift_y=-t * 5.0, octaves=4)
        n2 = fbm(h, w, 7589, shift_x=-t * 14.0, shift_y=t * 6.0, octaves=4)
        cloud = 0.52 * n1 + 0.48 * n2
        floor_d = 0.22 + 0.72 * t
        d = np.clip((floor_d + (cloud - 0.45) * (0.68 - 0.18 * t)) * (0.62 + 0.50 * v), 0.0, 1.0)
        arr = clear_outer_ring(paint_fog(d, 0.88 + 0.34 * t), 2)
        sheet.paste(Image.fromarray((arr * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"), (f * w, h))

    # Row 2: swirl (smooth vortex swirling around people / lamps, ZERO center pinch dot!)
    for f in range(8):
        phase = (f / 8.0) * math.pi * 2.0
        cx, cy = 0.50, 0.56
        dx = (u - cx) * (w / h)
        dy = v - cy
        r = np.sqrt(dx * dx + dy * dy) + 1e-4
        ang = np.arctan2(dy, dx) + phase + 2.2 * np.exp(-r * 2.4)
        n_base = fbm(h, w, 7711, shift_x=math.cos(phase) * 18.0, shift_y=math.sin(phase) * 10.0, octaves=4)
        # Smooth radial fade on angular arms eliminates any center pinch singularity completely
        arm_weight = np.clip((r - 0.08) / 0.30, 0.0, 1.0) ** 1.4
        swirl_arm = 0.5 + 0.5 * np.sin(ang * 2.0 + r * 6.5) * arm_weight
        # Gentle hollow pocket right around the streetlamp/walker center so silhouettes stay clear
        pocket = 1.0 - 0.62 * np.exp(-((r / 0.26) ** 2))
        d = np.clip((0.36 + 0.56 * swirl_arm) * (0.50 + 0.62 * n_base) * pocket, 0.0, 1.0)
        arr = paint_fog(d, 1.02)
        lamp_glow = np.exp(-((r / 0.30) ** 2)) * 0.30
        arr[..., 0] = np.clip(arr[..., 0] + lamp_glow * 0.45, 0.0, 1.0)
        arr[..., 1] = np.clip(arr[..., 1] + lamp_glow * 0.32, 0.0, 1.0)
        arr[..., 2] = np.clip(arr[..., 2] + lamp_glow * 0.04, 0.0, 1.0)
        arr = clear_outer_ring(arr, 2)
        sheet.paste(Image.fromarray((arr * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"), (f * w, h * 2))

    # Row 3: wind-tear (organic turbulent wind gusts shredding fog into billowing ribbons)
    for f in range(8):
        t = f / 7.0
        n1 = fbm(h, w, 7907, shift_x=t * 92.0, shift_y=-t * 20.0, octaves=4)
        n2 = fbm(h, w, 7993, shift_x=t * 140.0, shift_y=-t * 10.0, octaves=4)
        # Organic warped opening driven by FBM cloud density + sweeping gust front
        gust_mask = np.clip((n1 * 1.15 + n2 * 0.65 - 0.55 - (1.0 - t) * 0.72) * 2.4, 0.0, 1.0)
        front_clear = np.clip((0.15 + t * 1.12 - (u * 0.72 + v * 0.18 + (n1 - 0.5) * 0.55)) * 2.6, 0.0, 1.0) * t * 0.85
        tear = np.clip(np.maximum(gust_mask, front_clear), 0.0, 1.0)
        wisps = np.clip((n2 - 0.25) * 1.85, 0.0, 1.0)
        d = np.clip((0.92 - tear * 1.05) * (0.48 + 0.65 * wisps) * (0.64 + 0.44 * v), 0.0, 1.0)
        arr = clear_outer_ring(paint_fog(d, 0.92), 2)
        sheet.paste(Image.fromarray((arr * 255.0).round().clip(0, 255).astype(np.uint8), "RGBA"), (f * w, h * 3))

    os.makedirs(out_dir, exist_ok=True)
    sheet.save(os.path.join(out_dir, "sheet.png"), optimize=True)
    spec = {
        "size": [w, h],
        "anchor": [0.5, 0.5],
        "facings": 1,
        "team": False,
        "animations": rows,
    }
    with open(os.path.join(out_dir, "sprite.json"), "w", encoding="utf-8") as fh:
        json.dump(spec, fh, indent=2)
        fh.write("\n")
    with open(os.path.join(out_dir, "draw.js"), "w", encoding="utf-8") as fh:
        fh.write('import { createRowDrawer } from "../../../scripts/art/sliceSheet.js";\n\nexport const drawFrame = createRowDrawer("n-smog-roll-overlay");\n')
    print(f"n-smog-roll-overlay: 32 frames ({w}x{h}), {os.path.getsize(os.path.join(out_dir, 'sheet.png')) // 1024} KB")


def main():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.."))
    make_acid_rain_sheet(os.path.join(root, "art/shared/n-acid-rain-overlay"))
    make_smog_roll_sheet(os.path.join(root, "art/shared/n-smog-roll-overlay"))


if __name__ == "__main__":
    main()

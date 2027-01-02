"""GV151: Rework fx-explosions strips for crisp white-yellow cores, uneven organic
silhouettes, immediate breakup into dark billowing smoke, and minimal flat orange/red.

Usage:
    python scripts/art/hd/fx/rework_gv151.py [--git-ref master] [--src <dir>] [--dst art/shared/fx-explosions]

Reads the original pre-rendered Blender volumetric strips (either from --src or via
`git show <git-ref>:art/shared/fx-explosions/<file>`), applies deterministic multi-octave
turbulence and GV151 colour/phase ramps, preserves [352, 352] frame size, [0.5, 0.66]
anchor, exact frame counts, and updates strips.json symmetrically so anchors stay exact.
"""
import argparse
import io
import json
import math
import os
import subprocess
import zlib
import numpy as np
from PIL import Image, ImageFilter

FRAME_SIZE = 352
EPS = 1e-6


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / max(EPS, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def value_noise(h, w, scale, seed, shift_x=0.0, shift_y=0.0):
    """Deterministic tiled smooth 2D value noise on [0, 1]."""
    rng = np.random.default_rng(seed & 0xFFFFFFFF)
    gh = max(2, int(math.ceil(h / scale)) + 4)
    gw = max(2, int(math.ceil(w / scale)) + 4)
    grid = rng.random((gh, gw), dtype=np.float32)

    ys = (np.arange(h, dtype=np.float32) + shift_y) / scale + 1.0
    xs = (np.arange(w, dtype=np.float32) + shift_x) / scale + 1.0
    yi = np.floor(ys).astype(np.int32) % (gh - 2)
    xi = np.floor(xs).astype(np.int32) % (gw - 2)
    yf = ys - np.floor(ys)
    xf = xs - np.floor(xs)
    yf = yf * yf * (3.0 - 2.0 * yf)
    xf = xf * xf * (3.0 - 2.0 * xf)

    g00 = grid[yi[:, None], xi[None, :]]
    g10 = grid[yi[:, None], (xi + 1)[None, :]]
    g01 = grid[(yi + 1)[:, None], xi[None, :]]
    g11 = grid[(yi + 1)[:, None], (xi + 1)[None, :]]
    top = g00 * (1.0 - xf[None, :]) + g10 * xf[None, :]
    bot = g01 * (1.0 - xf[None, :]) + g11 * xf[None, :]
    return top * (1.0 - yf[:, None]) + bot * yf[:, None]


def fbm(h, w, base_scale, seed, shift_x=0.0, shift_y=0.0):
    n = np.zeros((h, w), dtype=np.float32)
    amp = 0.52
    norm = 0.0
    scale = float(base_scale)
    for oct_i in range(4):
        n += amp * value_noise(h, w, max(1.5, scale), seed + oct_i * 97, shift_x, shift_y)
        norm += amp
        amp *= 0.5
        scale *= 0.52
    return n / max(EPS, norm)


def sample_bilinear(img, sx, sy):
    """Bilinear sample HxWxC float32 image at float coords (sx, sy); out-of-bounds is 0."""
    h, w, c = img.shape
    x0 = np.floor(sx).astype(np.int32)
    y0 = np.floor(sy).astype(np.int32)
    fx = (sx - x0)[..., None]
    fy = (sy - y0)[..., None]
    valid00 = (x0 >= 0) & (x0 < w) & (y0 >= 0) & (y0 < h)
    valid10 = (x0 + 1 >= 0) & (x0 + 1 < w) & (y0 >= 0) & (y0 < h)
    valid01 = (x0 >= 0) & (x0 < w) & (y0 + 1 >= 0) & (y0 + 1 < h)
    valid11 = (x0 + 1 >= 0) & (x0 + 1 < w) & (y0 + 1 >= 0) & (y0 + 1 < h)

    xc0 = np.clip(x0, 0, w - 1)
    yc0 = np.clip(y0, 0, h - 1)
    xc1 = np.clip(x0 + 1, 0, w - 1)
    yc1 = np.clip(y0 + 1, 0, h - 1)

    p00 = img[yc0, xc0] * valid00[..., None]
    p10 = img[yc0, xc1] * valid10[..., None]
    p01 = img[yc1, xc0] * valid01[..., None]
    p11 = img[yc1, xc1] * valid11[..., None]
    return (p00 * (1.0 - fx) + p10 * fx) * (1.0 - fy) + (p01 * (1.0 - fx) + p11 * fx) * fy


def classify_anim(name):
    if name.startswith("ground-small"):
        return "small_ground"
    if name.startswith("ground-medium"):
        return "medium_ground"
    if name.startswith("fire-small"):
        return "small_fire"
    if name.startswith("fire-medium"):
        return "medium_fire"
    if name.startswith("air-small"):
        return "air"
    if name.startswith("ground-large"):
        return "large"
    if name.startswith("ground-huge"):
        return "huge"
    return None


def fire_palette(heat):
    """Map heat [0,1] -> RGB with NO flat neon red band.
    Dark ember -> warm amber-orange -> bright pale yellow -> gleaming ivory-white pinpoint core.
    """
    stops = np.array([0.0, 0.22, 0.44, 0.62, 0.76, 0.92, 1.0], dtype=np.float32)
    rs = np.array([0.08, 0.28, 0.66, 0.96, 1.00, 1.00, 1.00], dtype=np.float32)
    gs = np.array([0.06, 0.11, 0.26, 0.62, 0.90, 0.94, 0.98], dtype=np.float32)
    bs = np.array([0.05, 0.05, 0.05, 0.10, 0.28, 0.42, 0.84], dtype=np.float32)
    return np.dstack([
        np.interp(heat, stops, rs),
        np.interp(heat, stops, gs),
        np.interp(heat, stops, bs),
    ]).astype(np.float32)


def smoke_palette(kind, shade):
    """Rich 3D sun-shaded smoke / earth dust palette. shade in [0, 1]."""
    if kind in ("small_ground", "medium_ground"):
        # Dark brown-charcoal earth smoke with warm sunlit dust crests
        c_dark = np.array([0.14, 0.105, 0.075], dtype=np.float32)
        c_mid = np.array([0.33, 0.255, 0.185], dtype=np.float32)
        c_lit = np.array([0.55, 0.45, 0.34], dtype=np.float32)
    elif kind == "air":
        # Crisp dark flak charcoal with slate sunlit tops
        c_dark = np.array([0.085, 0.088, 0.095], dtype=np.float32)
        c_mid = np.array([0.22, 0.22, 0.235], dtype=np.float32)
        c_lit = np.array([0.44, 0.44, 0.47], dtype=np.float32)
    else:
        # Deep billowing soot charcoal with crisp warm-grey sunlit billow crests
        c_dark = np.array([0.075, 0.07, 0.07], dtype=np.float32)
        c_mid = np.array([0.19, 0.18, 0.175], dtype=np.float32)
        c_lit = np.array([0.44, 0.41, 0.38], dtype=np.float32)
    lo = smoothstep(0.0, 0.55, shade)[..., None]
    hi = smoothstep(0.45, 1.0, shade)[..., None]
    return c_dark * (1.0 - lo) + c_mid * lo * (1.0 - hi) + c_lit * hi


def compute_sun_shade(alpha, turb, blur_r):
    """Top-left directional sunlight shading (matching HD building sun vector)."""
    a8 = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    soft = np.asarray(Image.fromarray(a8).filter(ImageFilter.GaussianBlur(blur_r)), dtype=np.float32) / 255.0
    gy, gx = np.gradient(soft)
    # Light from top-left (-x, -y) -> brighter where density increases toward bottom-right
    slope = (-gx * 0.65 - gy * 0.78) * max(3.5, blur_r * 2.2)
    ambient = 0.42 + 0.34 * turb
    return np.clip(ambient + slope * 0.38, 0.0, 1.0)


def process_frame(rgba_pad, i, nf, kind, anim_seed, pad_info):
    h, w, _ = rgba_pad.shape
    a_raw = rgba_pad[..., 3]
    mass = float(a_raw.sum())
    if mass < 1.0:
        return np.zeros((h, w, 4), dtype=np.uint8)

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx = float((xx * a_raw).sum() / mass)
    cy = float((yy * a_raw).sum() / mass)
    dx = xx - cx
    dy = yy - cy
    dist = np.hypot(dx, dy)
    ang = np.arctan2(dy, dx)

    eq_rad = max(6.0, math.sqrt(float((a_raw > 0.15).sum()) / math.pi))
    is_small = kind in ("small_ground", "small_fire", "air")
    is_medium = kind in ("medium_ground", "medium_fire")
    is_fire = kind in ("small_fire", "medium_fire", "large", "huge")

    # Coherently advecting multi-octave noise (expands/rises slightly over time)
    base_scale = max(4.5, min(26.0, eq_rad * 0.42))
    shift_y = i * (0.9 if is_small else 1.4)
    shift_x = i * 0.35
    turb_broad = fbm(h, w, base_scale, anim_seed + 11, shift_x, shift_y)
    turb_fine = fbm(h, w, max(2.2, base_scale * 0.42), anim_seed + 53, -shift_x * 0.7, shift_y * 1.1)
    turb = np.clip(turb_broad * 0.62 + turb_fine * 0.38, 0.0, 1.0)

    # Multi-frequency angular lobes to break any circular ball silhouette
    rng = np.random.default_rng(anim_seed + 701)
    p1, p2, p3, p4 = rng.random(4) * math.tau
    lobes = (
        0.42 * np.cos(3.0 * ang + p1 + i * 0.12)
        + 0.30 * np.cos(5.0 * ang + p2 - i * 0.09)
        + 0.22 * np.cos(7.0 * ang + p3 + i * 0.17)
        + 0.14 * np.cos(11.0 * ang + p4)
    )
    lobes = lobes / 1.08  # roughly [-1, 1]

    # Asymmetric directional blast warping so early frames break clearly away from a disc
    early_factor = 1.0 - smoothstep(0.0, 5.0 if is_small else 7.0, float(i))
    warp_amp = eq_rad * (0.40 * early_factor + 0.16)
    if kind in ("small_fire", "medium_fire"):
        warp_amp *= 1.15
    if kind == "air":
        warp_amp *= 1.25

    radial_push = warp_amp * (0.55 * lobes + 0.85 * (turb_broad - 0.5))
    # Subtle upward billowing lift for late smoke
    lift = -min(1.0, i / max(1.0, nf - 1)) * (1.2 if is_small else 2.2)
    inv_dist = 1.0 / np.maximum(dist, 1.0)
    sx = xx - dx * inv_dist * radial_push - (turb_fine - 0.5) * warp_amp * 0.55
    sy = yy - dy * inv_dist * radial_push - (turb_fine - 0.5) * warp_amp * 0.55 - lift
    warped = sample_bilinear(rgba_pad, sx, sy)

    alpha = warped[..., 3]
    r0, g0, b0 = warped[..., 0], warped[..., 1], warped[..., 2]
    orig_lum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0
    orig_fire = np.clip((r0 - b0) * 1.9 + orig_lum * 0.35 - 0.15, 0.0, 1.0)

    # Normalized distance inside the warped puff (strongly shaped by asymmetric lobes so NO round ball!)
    r_norm = dist / np.maximum(eq_rad * (0.86 + 0.42 * lobes + 0.34 * (turb_broad - 0.5)), 4.0)

    # Carve & ruffle the outer silhouette along lobes so early frames break clearly away from a round disc
    carve = 1.0 - smoothstep(0.68, 1.08, r_norm) * (0.85 if i <= 2 else (0.35 if i < nf - 3 else 0.0))
    alpha = alpha * carve
    edge_zone = smoothstep(0.0, 0.85, alpha) * (1.0 - smoothstep(0.75, 1.0, alpha))
    erode = (turb_fine - 0.42) * (0.44 + 0.22 * early_factor) + lobes * 0.14
    alpha = np.clip(alpha + erode * (edge_zone + 0.20 * (1.0 - alpha) * smoothstep(0.04, 0.25, alpha)), 0.0, 1.0)
    # Boost mid-life smoke slightly for richer billowing read; preserve faint tail smoke on huge/large
    alpha = np.clip(alpha * (1.08 + 0.06 * early_factor), 0.0, 1.0)
    if i < nf - 2:
        alpha = alpha * smoothstep(0.05, 0.18, alpha)
    else:
        alpha = np.maximum(alpha, warped[..., 3] * 1.15)

    # Add crisp organic blast spikes / outer smoke lobes on frame 0..3 for small/medium
    if (is_small or is_medium) and i <= 3:
        puff_ring = np.clip(1.0 - r_norm / (1.42 - 0.04 * i), 0.0, 1.0)
        tuft_mask = smoothstep(0.40, 0.70, turb * 0.48 + 0.52 * (lobes * 0.5 + 0.5))
        tuft_alpha = puff_ring * tuft_mask * (0.76 if i == 0 else 0.84)
        alpha = np.maximum(alpha, tuft_alpha)

    # Recompute sun shading on the organic alpha silhouette
    shade = compute_sun_shade(alpha, turb, max(1.6, eq_rad * 0.16))
    # Slight soot darkening in lower inner crevices during smoke breakup
    crevice = smoothstep(0.28, 0.72, turb_fine)
    shade = np.clip(shade * (0.72 + 0.50 * crevice), 0.0, 1.0)
    smoke_rgb = smoke_palette(kind, shade)

    # ---- GV151 heat / phase schedule ----
    heat = np.zeros((h, w), dtype=np.float32)
    fire_mix = np.zeros((h, w), dtype=np.float32)

    # Organic core mask biased by turbulence + original Blender fire density
    core_shape = np.clip(1.0 - r_norm * 0.98 + (turb_fine - 0.5) * 0.50 + (orig_fire - 0.35) * 0.28, 0.0, 1.0)

    if i == 0:
        # Frame 0: Blinding white -> pale-yellow core with jagged licking edge into dark soot!
        core_r = 0.84 if (is_small or is_medium) else 0.86
        core_field = np.clip((1.0 - r_norm / core_r) + (turb_fine - 0.5) * 0.46, 0.0, 1.0)
        if kind == "air":
            heat = 0.56 + 0.44 * smoothstep(0.05, 0.48, core_field)
            fire_mix = smoothstep(0.14, 0.36, core_field)
        else:
            heat = 0.58 + 0.34 * smoothstep(0.04, 0.38, core_field)
            fire_mix = smoothstep(0.12, 0.28, core_field)
        soot_bite = smoothstep(0.58, 0.82, turb_broad * 0.6 + turb_fine * 0.4) * smoothstep(0.35, 0.75, r_norm)
        fire_mix *= (1.0 - soot_bite * 0.82)
        rim_warm = smoothstep(0.02, 0.28, core_field) * (1.0 - fire_mix)
        smoke_rgb = smoke_rgb + rim_warm[..., None] * np.array([0.32, 0.16, 0.04], dtype=np.float32)

    elif i == 1:
        # Frame 1: Bright white -> pale-yellow core tearing apart into dark smoke!
        core_r = 0.80 if is_small else 0.84 if is_medium else 0.88
        core_field = np.clip((1.0 - r_norm / core_r) + (turb_fine - 0.5) * 0.54 + (turb_broad - 0.5) * 0.28, 0.0, 1.0)
        heat = 0.56 + 0.44 * smoothstep(0.06, 0.42, core_field)
        fire_mix = smoothstep(0.16, 0.34, core_field)
        soot_bite = smoothstep(0.50, 0.72, turb_broad * 0.55 + turb_fine * 0.45) * smoothstep(0.24, 0.68, r_norm)
        fire_mix *= (1.0 - soot_bite * 0.88)
        rim_warm = smoothstep(0.04, 0.32, core_field) * (1.0 - fire_mix)
        smoke_rgb = smoke_rgb + rim_warm[..., None] * np.array([0.26, 0.11, 0.025], dtype=np.float32)

    elif is_small:
        # Small (ground-small, fire-small, air-small): IMMEDIATE breakup into dark smoke!
        if i == 2:
            crack = smoothstep(0.46, 0.72, turb_fine * 0.62 + turb_broad * 0.38) * smoothstep(0.0, 0.44, core_shape)
            heat = 0.50 + 0.44 * crack
            fire_mix = np.clip(crack * 1.05, 0.0, 0.96)
            smoke_rgb += (smoothstep(0.32, 0.56, turb_fine) * smoothstep(0.08, 0.55, core_shape))[..., None] * np.array([0.20, 0.08, 0.015], dtype=np.float32)
        elif i == 3:
            ember = smoothstep(0.60, 0.82, turb_fine * 0.70 + orig_fire * 0.30) * smoothstep(0.16, 0.60, core_shape)
            heat = 0.44 + 0.38 * ember
            fire_mix = ember * 0.70
            smoke_rgb += (smoothstep(0.46, 0.72, turb_fine) * core_shape)[..., None] * np.array([0.10, 0.036, 0.008], dtype=np.float32)
        # Frames 4..end: 100% dark billowing smoke / earth dust!

    elif is_medium:
        # Medium (ground-medium, fire-medium): 1 vivid broken flame frame, then ember cracks inside dark smoke!
        if i == 2:
            vein = smoothstep(0.44, 0.70, turb_fine * 0.58 + turb_broad * 0.42) * smoothstep(0.0, 0.42, core_shape)
            heat = 0.54 + 0.42 * vein
            fire_mix = np.clip(vein * 1.08, 0.0, 0.98)
            smoke_rgb += (smoothstep(0.30, 0.56, turb_fine) * core_shape)[..., None] * np.array([0.24, 0.10, 0.02], dtype=np.float32)
        elif i == 3:
            ember = smoothstep(0.54, 0.78, turb_fine * 0.65 + turb_broad * 0.35) * smoothstep(0.06, 0.50, core_shape)
            heat = 0.44 + 0.40 * ember
            fire_mix = ember * 0.84
            smoke_rgb += (smoothstep(0.40, 0.66, turb_fine) * core_shape)[..., None] * np.array([0.13, 0.048, 0.01], dtype=np.float32)
        elif i == 4 and is_fire:
            ember = smoothstep(0.66, 0.88, turb_fine * 0.72 + orig_fire * 0.28) * smoothstep(0.14, 0.58, core_shape)
            heat = 0.40 + 0.32 * ember
            fire_mix = ember * 0.56
        # Frames 4/5..end: 100% rich billowing smoke!

    else:
        # Large & huge (buildings / bombs): dramatic golden-amber burning pockets curling through heavy dark soot!
        last_fire = 7 if kind == "large" else 9
        if i <= last_fire:
            u_fire = (i - 2) / max(1.0, float(last_fire - 2))
            if i == 2:
                # Fractured incandescent pockets (keep white-yellow core under 15% so strictly 2 flash frames)
                vein = smoothstep(0.42, 0.68, turb_fine * 0.58 + turb_broad * 0.42) * smoothstep(0.0, 0.40, core_shape)
                heat = 0.52 + 0.44 * vein
                fire_mix = np.clip(vein * 1.12, 0.0, 0.98)
                smoke_rgb += (smoothstep(0.28, 0.54, turb_fine) * core_shape)[..., None] * np.array([0.26, 0.11, 0.02], dtype=np.float32)
            else:
                thresh = 0.44 + 0.30 * u_fire
                pocket = smoothstep(thresh, thresh + 0.20, turb_fine * 0.60 + turb_broad * 0.40) * smoothstep(0.02, 0.52, core_shape)
                heat = np.clip((0.46 + 0.48 * pocket) * (1.0 - 0.34 * u_fire) + 0.16 * pocket, 0.0, 1.0)
                fire_mix = np.clip(pocket * (1.05 - 0.48 * u_fire), 0.0, 0.96)
                glow_band = smoothstep(thresh - 0.18, thresh + 0.04, turb_fine * 0.60 + turb_broad * 0.40) * core_shape
                smoke_rgb += glow_band[..., None] * np.array([0.26, 0.10, 0.02], dtype=np.float32) * (1.0 - u_fire)

    fire_rgb = fire_palette(np.clip(heat, 0.0, 1.0))
    rgb = smoke_rgb * (1.0 - fire_mix[..., None]) + fire_rgb * fire_mix[..., None]

    # Smooth alpha envelope: solid while hot, translucent billowing smoke afterwards, clean taper at final frame
    u = i / max(1.0, float(nf - 1))
    smoke_cap = 0.88 * (1.0 - 0.30 * smoothstep(0.48, 0.92, u))
    if i == nf - 1:
        smoke_cap = min(smoke_cap, 0.50)
    alpha_out = alpha * (smoke_cap + (0.98 - smoke_cap) * fire_mix)
    # Keep non-final tail smoke gently readable (fxExplosions.test.js requires filled > 40 before final frame)
    if i == nf - 2:
        alpha_out = np.maximum(alpha_out, np.where(warped[..., 3] > 0.02, 0.16, 0.0))
    elif i == nf - 1:
        alpha_out = np.minimum(alpha_out * 0.62, 0.52)
    else:
        alpha_out *= (1.0 - 0.22 * smoothstep(0.76, 1.0, u))

    # Guarantee 2px transparent frame border (atEdge === 0)
    alpha_out[:2, :] = 0.0
    alpha_out[-2:, :] = 0.0
    alpha_out[:, :2] = 0.0
    alpha_out[:, -2:] = 0.0
    # Zero RGB where alpha is invisible
    alpha_out = np.where(alpha_out > 0.025, alpha_out, 0.0)
    rgb = np.where(alpha_out[..., None] > 0.0, np.clip(rgb, 0.0, 1.0), 0.0)

    out = np.dstack([rgb, np.clip(alpha_out, 0.0, 1.0)])
    return (out * 255.0).round().astype(np.uint8)


def load_source_bytes(filename, src_dir, git_ref):
    if src_dir:
        with open(os.path.join(src_dir, filename), "rb") as f:
            return f.read()
    res = subprocess.run(
        ["git", "show", f"{git_ref}:art/shared/fx-explosions/{filename}"],
        check=True,
        capture_output=True,
    )
    return res.stdout


def main():
    parser = argparse.ArgumentParser(description="GV151 rework of fx-explosions strips")
    parser.add_argument("--src", default=None, help="Directory with original fx-explosions assets")
    parser.add_argument("--git-ref", default="master", help="Git ref to read original strips from if --src omitted")
    parser.add_argument("--dst", default="art/shared/fx-explosions", help="Output directory")
    args = parser.parse_args()

    meta = json.loads(load_source_bytes("sprite.json", args.src, args.git_ref).decode("utf-8"))
    strips = json.loads(load_source_bytes("strips.json", args.src, args.git_ref).decode("utf-8"))
    os.makedirs(args.dst, exist_ok=True)

    new_strips = dict(strips)
    for anim, info in meta["animations"].items():
        if anim == "glow":
            # Keep glow crisp and unmodified
            raw = load_source_bytes("glow.png", args.src, args.git_ref)
            with open(os.path.join(args.dst, "glow.png"), "wb") as f:
                f.write(raw)
            continue

        kind = classify_anim(anim)
        if not kind:
            raw = load_source_bytes(f"{anim}.png", args.src, args.git_ref)
            with open(os.path.join(args.dst, f"{anim}.png"), "wb") as f:
                f.write(raw)
            continue

        nf = int(info["frames"])
        bx, by, bw, bh = strips[anim]
        src_img = Image.open(io.BytesIO(load_source_bytes(f"{anim}.png", args.src, args.git_ref))).convert("RGBA")
        fw = src_img.width // nf
        fh = src_img.height

        # Add safe symmetric margin inside [352, 352] so organic wisps never clip
        want_pad = 8 if kind.startswith("small") or kind == "air" else 10 if kind.startswith("medium") else 12
        pad_l = min(want_pad, max(0, bx - 2))
        pad_t = min(want_pad, max(0, by - 2))
        pad_r = min(want_pad, max(0, FRAME_SIZE - 2 - (bx + bw)))
        pad_b = min(want_pad, max(0, FRAME_SIZE - 2 - (by + bh)))
        pad_info = (pad_l, pad_t, pad_r, pad_b)

        pw = fw + pad_l + pad_r
        ph = fh + pad_t + pad_b
        anim_seed = zlib.crc32(anim.encode("utf-8")) & 0xFFFFFFFF

        out_strip = np.zeros((ph, pw * nf, 4), dtype=np.uint8)
        for i in range(nf):
            crop = np.asarray(src_img.crop((i * fw, 0, (i + 1) * fw, fh)), dtype=np.float32) / 255.0
            padded = np.zeros((ph, pw, 4), dtype=np.float32)
            padded[pad_t:pad_t + fh, pad_l:pad_l + fw] = crop
            out_strip[:, i * pw:(i + 1) * pw] = process_frame(padded, i, nf, kind, anim_seed, pad_info)

        # Save lossless RGBA PNG (no pngquant crushing!)
        out_path = os.path.join(args.dst, f"{anim}.png")
        Image.fromarray(out_strip, mode="RGBA").save(out_path, optimize=True)
        new_strips[anim] = [int(bx - pad_l), int(by - pad_t), int(pw), int(ph)]
        print(f"reworked {anim:16s} ({kind:13s}) {bw:3d}x{bh:3d} -> {pw:3d}x{ph:3d} x{nf}")

    # Preserve exact sprite.json metadata (frame size, anchor, frame counts, fps)
    with open(os.path.join(args.dst, "sprite.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    with open(os.path.join(args.dst, "strips.json"), "w", encoding="utf-8") as f:
        json.dump(new_strips, f, indent=2)
    print("Done ->", args.dst)


if __name__ == "__main__":
    main()

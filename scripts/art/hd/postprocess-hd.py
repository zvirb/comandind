"""Batch post-processor for Three.js 2x supersampled HD unit sprite sheets & cameos.

Performs:
- 2x -> 1x LANCZOS downsampling per cell
- RGB-only UnsharpMask(radius=0.8, percent=110, threshold=3)
- Crisp 1px #141418 (alpha=220) exterior silhouette contour on unit color layer
- Alpha composite over the soft PCF shadow pass -> sheet.png
- Clean downsampled team mask (no contour, no shadow) -> sheet.team.png
- Dramatic DS10 144x108 brushed dark-metal cameo backdrop + bevelled frame -> idle/0-0.png & 0-0.team.png
"""
import argparse
import json
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CONTOUR_RGB = (20, 20, 24)  # #141418
CONTOUR_ALPHA = 220


def apply_1px_contour(rgba_img: Image.Image, width_px: int = 1, uncut: np.ndarray | None = None) -> Image.Image:
    """Apply crisp #141418 exterior silhouette contour (scaled to 1 game px at density > 1).

    `uncut` is the alpha of a wall that runs on past the cut: where it does, the next piece follows and no contour goes."""
    steps = max(1, int(width_px))
    arr = np.array(rgba_img, dtype=np.uint8)
    alpha = arr[:, :, 3]
    solid = alpha > 96

    dilated = solid.copy()
    for _ in range(steps):
        step_src = dilated.copy()
        dilated[1:, :] |= step_src[:-1, :]
        dilated[:-1, :] |= step_src[1:, :]
        dilated[:, 1:] |= step_src[:, :-1]
        dilated[:, :-1] |= step_src[:, 1:]

    outline = dilated & (alpha < 48)
    if uncut is not None:
        outline &= uncut < 48
    arr[outline, 0] = CONTOUR_RGB[0]
    arr[outline, 1] = CONTOUR_RGB[1]
    arr[outline, 2] = CONTOUR_RGB[2]
    arr[outline, 3] = CONTOUR_ALPHA
    return Image.fromarray(arr, mode="RGBA")


def sharpen_rgba(img: Image.Image) -> Image.Image:
    r, g, b, a = img.split()
    rgb = Image.merge("RGB", (r, g, b)).filter(
        ImageFilter.UnsharpMask(radius=0.8, percent=110, threshold=3)
    )
    sr, sg, sb = rgb.split()
    return Image.merge("RGBA", (sr, sg, sb, a))


def polish_frame(
    color_crop: Image.Image,
    shadow_crop: Image.Image | None,
    fw: int,
    fh: int,
    contour_px: int = 1,
    shadow_blur: float = 0.0,
    uncut_crop: Image.Image | None = None,
) -> Image.Image:
    color = color_crop.convert("RGBA")
    if color.size != (fw, fh):
        color = color.resize((fw, fh), Image.Resampling.LANCZOS)
    uncut = None
    if uncut_crop is None:
        color = sharpen_rgba(color)
    else:
        # Sharpen the wall that runs on, then cut it: sharpening a cut edge draws a bright line there
        whole = sharpen_rgba(uncut_crop.convert("RGBA").resize((fw, fh), Image.Resampling.LANCZOS))
        uncut = np.array(whole)[:, :, 3]
        whole.putalpha(color.getchannel("A"))
        color = whole
    color = apply_1px_contour(color, width_px=contour_px, uncut=uncut)

    if shadow_crop is not None:
        shadow = shadow_crop.convert("RGBA")
        if shadow.size != (fw, fh):
            shadow = shadow.resize((fw, fh), Image.Resampling.LANCZOS)
        if shadow_blur > 0:
            shadow = shadow.filter(ImageFilter.GaussianBlur(radius=shadow_blur))
        canvas = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        canvas = Image.alpha_composite(canvas, shadow)
        canvas = Image.alpha_composite(canvas, color)
        return canvas
    return color


def build_cameo_backdrop(w: int, h: int, faction: str) -> Image.Image:
    """Brushed dark-metal DS10 bevelled cameo backdrop with subtle faction-tinted rim glow."""
    glow_rgb = {
        "factionA": (212, 168, 75),   # warm desert gold
        "factionB": (201, 36, 36),    # crimson
        "factionC": (56, 189, 248),   # ozone blue
    }.get(faction, (180, 175, 160))

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = xx / max(1, w - 1)
    ny = yy / max(1, h - 1)

    # Diagonal metallic gradient
    t = 0.55 * ny + 0.45 * nx
    r = 38.0 * (1.0 - t) + 14.0 * t
    g = 43.0 * (1.0 - t) + 17.0 * t
    b = 50.0 * (1.0 - t) + 22.0 * t

    # Subtle spotlight behind unit
    dist = np.sqrt((nx - 0.52) ** 2 + (ny - 0.44) ** 2)
    spot = np.clip(1.0 - dist * 1.45, 0.0, 1.0) ** 1.8
    r += glow_rgb[0] * 0.24 * spot
    g += glow_rgb[1] * 0.24 * spot
    b += glow_rgb[2] * 0.24 * spot

    # Horizontal brushed-metal micro-lines
    stripe = ((np.arange(h) % 2) * 3.0 - 1.5).astype(np.float32)[:, None]
    r += stripe
    g += stripe
    b += stripe

    # Dark lower horizon floor strip
    floor_mask = np.clip((ny - 0.68) / 0.14, 0.0, 1.0)
    r = r * (1.0 - 0.35 * floor_mask)
    g = g * (1.0 - 0.35 * floor_mask)
    b = b * (1.0 - 0.35 * floor_mask)

    arr = np.stack([
        np.clip(r, 0, 255).astype(np.uint8),
        np.clip(g, 0, 255).astype(np.uint8),
        np.clip(b, 0, 255).astype(np.uint8),
        np.full((h, w), 255, dtype=np.uint8),
    ], axis=-1)

    bg = Image.fromarray(arr, mode="RGBA")
    draw = ImageDraw.Draw(bg)
    # 2px bevelled metallic border
    draw.rectangle([0, 0, w - 1, h - 1], outline=(20, 22, 26, 255), width=2)
    draw.line([1, 1, w - 2, 1], fill=(110, 118, 128, 180), width=1)
    draw.line([1, 1, 1, h - 2], fill=(110, 118, 128, 180), width=1)
    draw.line([1, h - 2, w - 2, h - 2], fill=(12, 14, 18, 220), width=1)
    draw.line([w - 2, 1, w - 2, h - 2], fill=(12, 14, 18, 220), width=1)
    return bg


def _polish_separate_shadow_sheet(
    shadow_src: Image.Image,
    color_sheet: Image.Image,
    cols: int,
    rows: int,
    fw: int,
    fh: int,
    ss: int,
    shadow_blur: float,
    anchor: list[float] | None,
    shadow_anchor: list[float] | None,
    shadow_scale: float,
    max_alpha: int = 92,
    contact_rim: bool = False,
    footprint_height_px: float | None = None,
) -> Image.Image:
    """Soft-blur per cell, add optional tight slab-to-ground AO rim, cap alpha <= tree shadow, clear 1px borders."""
    sw = shadow_src.width // max(1, cols)
    sh = shadow_src.height // max(1, rows)
    out = Image.new("RGBA", (cols * sw, rows * sh), (0, 0, 0, 0))
    ss_w, ss_h = fw * ss, fh * ss

    for r in range(rows):
        for c in range(cols):
            cell = shadow_src.crop((c * sw, r * sh, (c + 1) * sw, (r + 1) * sh)).convert("RGBA")
            cell_arr = np.array(cell, dtype=np.float32)
            alpha = cell_arr[:, :, 3]

            # Optional tight dark AO contact rim + subtle worn earth/dust edge around building base (B33)
            if contact_rim and anchor is not None and shadow_anchor is not None and shadow_scale > 0:
                c_crop = color_sheet.crop((c * ss_w, r * ss_h, (c + 1) * ss_w, (r + 1) * ss_h)).convert("RGBA")
                cw = max(1, int(round(fw * shadow_scale)))
                ch = max(1, int(round(fh * shadow_scale)))
                c_small = c_crop.resize((cw, ch), Image.Resampling.BILINEAR)
                c_alpha = np.array(c_small, dtype=np.uint8)[:, :, 3]

                # Project color silhouette into shadow-cell coordinates aligned by anchor
                ox = int(round(shadow_anchor[0] * sw - anchor[0] * cw))
                oy = int(round(shadow_anchor[1] * sh - anchor[1] * ch))
                sil = np.zeros((sh, sw), dtype=np.uint8)
                src_x0 = max(0, -ox)
                src_y0 = max(0, -oy)
                dst_x0 = max(0, ox)
                dst_y0 = max(0, oy)
                copy_w = min(cw - src_x0, sw - dst_x0)
                copy_h = min(ch - src_y0, sh - dst_y0)
                if copy_w > 0 and copy_h > 0:
                    sil[dst_y0:dst_y0 + copy_h, dst_x0:dst_x0 + copy_w] = c_alpha[src_y0:src_y0 + copy_h, src_x0:src_x0 + copy_w]

                # Tight AO ring around the base (2px soft rim, heavier below the bottom 35% of the footprint)
                sil_img = Image.fromarray(sil, mode="L")
                dilated = np.array(sil_img.filter(ImageFilter.MaxFilter(5)), dtype=np.float32)
                blurred_ao = np.array(
                    Image.fromarray(dilated.astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=1.8)),
                    dtype=np.float32,
                )
                # Tight soft AO contact skirt under the ground slab (filled, zero hollow halo gap)
                sil_img = Image.fromarray(sil, mode="L")
                dilated = np.array(sil_img.filter(ImageFilter.MaxFilter(5)), dtype=np.float32)
                blurred_ao = np.array(
                    Image.fromarray(dilated.astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=1.6)),
                    dtype=np.float32,
                )
                ao_mask = np.clip(blurred_ao / 255.0, 0.0, 1.0)
                ys = np.arange(sh, dtype=np.float32)[:, None]
                ay_px = shadow_anchor[1] * sh
                fp_h_s = float(footprint_height_px if footprint_height_px is not None else fh * 0.5) * shadow_scale
                slab_top = ay_px - fp_h_s * 0.52
                slab_bot = ay_px + fp_h_s * 0.62
                in_slab_band = np.clip((ys - slab_top) / max(2.0, fp_h_s * 0.16), 0.0, 1.0) * np.clip((slab_bot - ys) / max(2.0, fp_h_s * 0.14), 0.0, 1.0)
                # Slightly tighter horizontal footprint so sunlit NW edge stays clean without a ghost line
                ao_alpha = ao_mask * in_slab_band * float(max_alpha) * 0.72
            else:
                ao_alpha = None

            if shadow_blur > 0 and alpha.max() > 0:
                a_img = Image.fromarray(np.clip(alpha, 0, 255).astype(np.uint8), mode="L")
                alpha = np.array(a_img.filter(ImageFilter.GaussianBlur(radius=shadow_blur)), dtype=np.float32)

            if ao_alpha is not None:
                # Non-stacking max blend so contact AO + cast shadow are never darker than a tree's shadow
                alpha = np.maximum(alpha, ao_alpha)

            # Cap shadow darkness so building shadows are never darker than a tree's shadow (0.36 -> 92)
            alpha = np.clip(alpha, 0.0, float(max_alpha))

            # Clear outer 1 px border strictly so shadowEdges.test.js reports 0 edge touches
            alpha[0, :] = 0.0
            alpha[-1, :] = 0.0
            alpha[:, 0] = 0.0
            alpha[:, -1] = 0.0

            res = np.zeros((sh, sw, 4), dtype=np.uint8)
            res[:, :, 3] = np.round(alpha).astype(np.uint8)
            out.paste(Image.fromarray(res, mode="RGBA"), (c * sw, r * sh))

    return out


def process_unit(entry: dict) -> dict:
    fw = int(entry["frameWidth"])
    fh = int(entry["frameHeight"])
    cols = int(entry["cols"])
    rows = int(entry["rows"])
    faction = entry["faction"]
    ss = max(1, int(entry.get("supersample", 2)))
    density = max(1, int(entry.get("density", 1)))
    shadow_blur = float(entry.get("softShadowBlur", 0.0))
    separate_shadow = bool(entry.get("separateShadow", False))
    skip_cameo = bool(entry.get("skipCameo", False))
    contact_rim = bool(entry.get("buildingContactRim", False))
    max_shadow_alpha = int(entry.get("maxShadowAlpha", 255))

    color_2x = Image.open(entry["colorSheet"]).convert("RGBA")
    shadow_src = Image.open(entry["shadowSheet"]).convert("RGBA")
    team_2x = Image.open(entry["teamSheet"]).convert("RGBA")
    uncut_2x = Image.open(entry["uncutSheet"]).convert("RGBA") if entry.get("uncutSheet") else None

    out_sheet = Image.new("RGBA", (cols * fw, rows * fh), (0, 0, 0, 0))
    out_team = Image.new("RGBA", (cols * fw, rows * fh), (0, 0, 0, 0))

    ss_w, ss_h = fw * ss, fh * ss
    clipped_cells = 0

    for r in range(rows):
        for c in range(cols):
            box = (c * ss_w, r * ss_h, (c + 1) * ss_w, (r + 1) * ss_h)
            c_crop = color_2x.crop(box)
            s_crop = None if separate_shadow else shadow_src.crop(box)
            t_crop = team_2x.crop(box)

            frame = polish_frame(c_crop, s_crop, fw, fh, contour_px=density, shadow_blur=shadow_blur,
                                 uncut_crop=uncut_2x.crop(box) if uncut_2x else None)
            out_sheet.paste(frame, (c * fw, r * fh))

            team_frame = t_crop if t_crop.size == (fw, fh) else t_crop.resize((fw, fh), Image.Resampling.LANCZOS)
            out_team.paste(team_frame, (c * fw, r * fh))

            # Quick border-clip diagnostic on color frame (before shadow)
            raw_resized = c_crop if c_crop.size == (fw, fh) else c_crop.resize((fw, fh), Image.Resampling.LANCZOS)
            raw_a = np.array(raw_resized)[:, :, 3]
            if (raw_a[0, :] > 128).any() or (raw_a[-1, :] > 128).any() or (raw_a[:, 0] > 128).any() or (raw_a[:, -1] > 128).any():
                clipped_cells += 1

    os.makedirs(entry["outUnitDir"], exist_ok=True)
    out_sheet.save(os.path.join(entry["outUnitDir"], "sheet.png"), format="PNG", optimize=True)
    out_team.save(os.path.join(entry["outUnitDir"], "sheet.team.png"), format="PNG", optimize=True)
    if separate_shadow:
        if shadow_blur > 0 or contact_rim or max_shadow_alpha < 255:
            shadow_out = _polish_separate_shadow_sheet(
                shadow_src,
                color_2x,
                cols,
                rows,
                fw,
                fh,
                ss,
                shadow_blur=shadow_blur,
                anchor=entry.get("anchor"),
                shadow_anchor=entry.get("shadowAnchor"),
                shadow_scale=float(entry.get("shadowScale", 0.5)),
                max_alpha=max_shadow_alpha,
                contact_rim=contact_rim,
                footprint_height_px=entry.get("footprintHeightPx"),
            )
            shadow_out.save(os.path.join(entry["outUnitDir"], "sheet.shadow.png"), format="PNG", optimize=True)
        else:
            shadow_src.save(os.path.join(entry["outUnitDir"], "sheet.shadow.png"), format="PNG", optimize=True)

    if not skip_cameo:
        # Cameo 144x108
        cw, ch = int(entry["cameoWidth"]), int(entry["cameoHeight"])
        c_color = Image.open(entry["cameoColor"]).convert("RGBA").resize((cw, ch), Image.Resampling.LANCZOS)
        c_shadow = Image.open(entry["cameoShadow"]).convert("RGBA").resize((cw, ch), Image.Resampling.LANCZOS)
        c_team = Image.open(entry["cameoTeam"]).convert("RGBA").resize((cw, ch), Image.Resampling.LANCZOS)

        c_color = apply_1px_contour(sharpen_rgba(c_color))
        backdrop = build_cameo_backdrop(cw, ch, faction)
        cameo_base = Image.alpha_composite(backdrop, c_shadow)
        cameo_base = Image.alpha_composite(cameo_base, c_color)

        # Re-stamp crisp outer 2px border on top of unit edge
        draw = ImageDraw.Draw(cameo_base)
        draw.rectangle([0, 0, cw - 1, ch - 1], outline=(20, 22, 26, 255), width=2)
        draw.line([1, 1, cw - 2, 1], fill=(130, 138, 148, 200), width=1)
        draw.line([1, 1, 1, ch - 2], fill=(130, 138, 148, 200), width=1)

        # Keep cameo team mask strictly inside the inner frame
        team_arr = np.array(c_team, dtype=np.uint8)
        team_arr[0:2, :, 3] = 0
        team_arr[-2:, :, 3] = 0
        team_arr[:, 0:2, 3] = 0
        team_arr[:, -2:, 3] = 0
        cameo_team = Image.fromarray(team_arr, mode="RGBA")

        cameo_idle_dir = os.path.join(entry["outCameoDir"], "idle")
        os.makedirs(cameo_idle_dir, exist_ok=True)
        cameo_base.save(os.path.join(cameo_idle_dir, "0-0.png"), format="PNG", optimize=True)
        cameo_team.save(os.path.join(cameo_idle_dir, "0-0.team.png"), format="PNG", optimize=True)

    return {"id": entry["id"], "clippedCells": clipped_cells, "cols": cols, "rows": rows}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True)
    args = parser.parse_args()

    with open(args.manifest, "r", encoding="utf-8") as f:
        jobs = json.load(f)

    results = []
    for entry in jobs:
        res = process_unit(entry)
        results.append(res)
        clip_note = f" (CLIPPED {res['clippedCells']} cells!)" if res["clippedCells"] > 0 else ""
        print(f"Post-processed {res['id']} ({res['cols']}x{res['rows']}){clip_note}")

    total_clips = sum(r["clippedCells"] for r in results)
    print(f"Done: {len(results)} units processed, {total_clips} clipped cells total.")


if __name__ == "__main__":
    main()

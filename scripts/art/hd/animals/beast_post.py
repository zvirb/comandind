"""Fast pure-Pillow post-processor for GV25 (and companion animal/bird) 3D renders.

Per cell:
  1. C-speed premultiplied RGBa BOX downsample (no dark edge fringes).
  2. Mild RGB UnsharpMask(radius=0.8, percent=95, threshold=2).
  3. Exterior 2px #141418 (alpha=195) contour matching RA12 animals.
  4. Strict border-clipping check on the contoured body BEFORE shadow compositing.
  5. 3px rim alpha taper on the downsampled shadow pass so shadows never cut into
     square borders (and ?debug=roster&view=shared reports 0 clipped cells).
"""
import json
import os
import sys

from PIL import Image, ImageChops, ImageFilter

CONTOUR_RGB = (20, 20, 24)
CONTOUR_ALPHA = 195


def premul_downsample(img: Image.Image, target_size: tuple[int, int]) -> Image.Image:
    rgba = img.convert("RGBA")
    if rgba.size == target_size:
        return rgba
    return rgba.convert("RGBa").resize(target_size, Image.Resampling.BOX).convert("RGBA")


def sharpen_rgb(img: Image.Image) -> Image.Image:
    r, g, b, a = img.split()
    rgb = Image.merge("RGB", (r, g, b)).filter(
        ImageFilter.UnsharpMask(radius=0.8, percent=95, threshold=2)
    )
    sr, sg, sb = rgb.split()
    return Image.merge("RGBA", (sr, sg, sb, a))


def add_contour(img: Image.Image, width_px: int = 2) -> Image.Image:
    _, _, _, alpha = img.split()
    solid = alpha.point(lambda v: 255 if v > 96 else 0)
    dilated = solid
    for _ in range(max(1, int(width_px))):
        dilated = dilated.filter(ImageFilter.MaxFilter(3))
    hollow = alpha.point(lambda v: 255 if v < 48 else 0)
    outline_mask = ImageChops.multiply(dilated, hollow).point(
        lambda v: CONTOUR_ALPHA if v > 0 else 0
    )
    outline = Image.new("RGBA", img.size, (*CONTOUR_RGB, 0))
    outline.putalpha(outline_mask)
    return Image.alpha_composite(outline, img)


def is_border_clipped(img: Image.Image, threshold: int = 32) -> bool:
    w, h = img.size
    alpha = img.getchannel("A")
    px = alpha.load()
    for x in range(w):
        if px[x, 0] > threshold or px[x, h - 1] > threshold:
            return True
    for y in range(h):
        if px[0, y] > threshold or px[w - 1, y] > threshold:
            return True
    return False


def make_rim_mask(w: int, h: int, rim_px: int = 3) -> Image.Image:
    mask = Image.new("L", (w, h), 255)
    px = mask.load()
    for y in range(h):
        dy = min(y, h - 1 - y)
        if dy >= rim_px:
            for x in range(rim_px):
                v = int(round(255 * (x / rim_px)))
                px[x, y] = v
                px[w - 1 - x, y] = v
        else:
            for x in range(w):
                d = min(x, w - 1 - x, dy)
                if d < rim_px:
                    px[x, y] = int(round(255 * (d / rim_px)))
    return mask


def process_manifest(manifest_path: str) -> int:
    with open(manifest_path, encoding="utf-8") as fh:
        entries = json.load(fh)

    rim_cache: dict[tuple[int, int, int], Image.Image] = {}
    total_clipped = 0

    for entry in entries:
        sprite_id = entry["id"]
        fw = int(entry["frameWidth"])
        fh = int(entry["frameHeight"])
        cols = int(entry["cols"])
        rows = int(entry["rows"])
        ss = max(1, int(entry.get("supersample", 2)))
        contour_px = max(0, int(entry.get("contourWidth", entry.get("density", 2))))
        cast_shadow = bool(entry.get("castShadow", True))
        rim_px = int(entry.get("shadowRimPx", 3))
        columns = entry["columns"]

        color_hi = Image.open(entry["colorSheet"]).convert("RGBA")
        shadow_hi = Image.open(entry["shadowSheet"]).convert("RGBA") if cast_shadow else None
        sheet = Image.new("RGBA", (cols * fw, rows * fh), (0, 0, 0, 0))

        rim_key = (fw, fh, rim_px)
        if rim_key not in rim_cache:
            rim_cache[rim_key] = make_rim_mask(fw, fh, rim_px)
        rim_mask = rim_cache[rim_key]

        ss_w, ss_h = fw * ss, fh * ss
        clipped = []
        for r in range(rows):
            for c in range(cols):
                box = (c * ss_w, r * ss_h, (c + 1) * ss_w, (r + 1) * ss_h)
                c_small = premul_downsample(color_hi.crop(box), (fw, fh))
                sharpened = sharpen_rgb(c_small)
                polished = add_contour(sharpened, width_px=contour_px) if contour_px > 0 else sharpened
                if is_border_clipped(polished, threshold=32):
                    col_info = columns[c]
                    clipped.append(f"{col_info['animation']}/{r}-{col_info['frame']}")
                if shadow_hi is not None:
                    s_small = premul_downsample(shadow_hi.crop(box), (fw, fh))
                    s_small.putalpha(ImageChops.multiply(s_small.getchannel("A"), rim_mask))
                    comp = Image.alpha_composite(s_small, polished)
                else:
                    comp = polished
                sheet.paste(comp, (c * fw, r * fh))

        os.makedirs(entry["outDir"], exist_ok=True)
        out_path = os.path.join(entry["outDir"], "sheet.png")
        sheet.save(out_path, format="PNG", optimize=True)
        size_kb = os.path.getsize(out_path) // 1024
        print(f"{sprite_id}: {cols}x{rows} ({cols * rows} frames), {size_kb} KB, clipped={len(clipped)}")
        if clipped:
            sample = ", ".join(clipped[:10])
            print(f"  CLIPPED {sprite_id}: {sample}{' ...' if len(clipped) > 10 else ''}", file=sys.stderr)
            total_clipped += len(clipped)

    return 1 if total_clipped > 0 else 0


if __name__ == "__main__":
    sys.exit(process_manifest(sys.argv[1]))

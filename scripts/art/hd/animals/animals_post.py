"""Downsamples 2x supersampled Three.js animal renders into crisp packed sprite
sheets `art/shared/n-animal-<species>/sheet.png` using pure Pillow (no numpy
required, matching the repo's VM Python environment).

Per cell:
  1. Alpha-premultiplied BOX downsample (eliminates dark fringes).
  2. Mild RGB UnsharpMask(radius=0.8, percent=95, threshold=2).
  3. Exterior 1-game-pixel (2 atlas px at density=2) #141418 contour.
  4. Alpha-composite over downsampled ground shadow pass.
  5. Border clipping check (exits non-zero if any color pixel alpha > 64 sits
     on the outer 1px perimeter).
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
    raw = bytearray(rgba.tobytes())
    for i in range(0, len(raw), 4):
        a = raw[i + 3]
        if a == 0:
            raw[i] = raw[i + 1] = raw[i + 2] = 0
        elif a < 255:
            raw[i] = (raw[i] * a + 127) // 255
            raw[i + 1] = (raw[i + 1] * a + 127) // 255
            raw[i + 2] = (raw[i + 2] * a + 127) // 255
    premul = Image.frombytes("RGBA", rgba.size, bytes(raw))
    small = premul.resize(target_size, Image.Resampling.BOX)
    out = bytearray(small.tobytes())
    for i in range(0, len(out), 4):
        a = out[i + 3]
        if a <= 1:
            out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0
        elif a < 255:
            out[i] = min(255, (out[i] * 255 + (a // 2)) // a)
            out[i + 1] = min(255, (out[i + 1] * 255 + (a // 2)) // a)
            out[i + 2] = min(255, (out[i + 2] * 255 + (a // 2)) // a)
    return Image.frombytes("RGBA", target_size, bytes(out))


def sharpen_rgb(img: Image.Image) -> Image.Image:
    r, g, b, a = img.split()
    rgb = Image.merge("RGB", (r, g, b)).filter(
        ImageFilter.UnsharpMask(radius=0.8, percent=95, threshold=2)
    )
    sr, sg, sb = rgb.split()
    return Image.merge("RGBA", (sr, sg, sb, a))


def add_contour(img: Image.Image, width_px: int = 2) -> Image.Image:
    _, _, _, alpha = img.split()
    # Solid interior mask -> dilate via MaxFilter (size 3 = 1px step per pass)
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


def is_border_clipped(img: Image.Image, threshold: int = 64) -> bool:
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


def process_manifest(manifest_path: str) -> int:
    with open(manifest_path, encoding="utf-8") as fh:
        entries = json.load(fh)

    total_clipped = 0
    for entry in entries:
        species = entry["species"]
        fw = int(entry["frameWidth"])
        fh = int(entry["frameHeight"])
        cols = int(entry["cols"])
        rows = int(entry["rows"])
        ss = max(1, int(entry.get("supersample", 2)))
        contour_px = max(1, int(entry.get("density", 2)))
        columns = entry["columns"]

        color_hi = Image.open(entry["colorSheet"]).convert("RGBA")
        shadow_hi = Image.open(entry["shadowSheet"]).convert("RGBA")
        sheet = Image.new("RGBA", (cols * fw, rows * fh), (0, 0, 0, 0))

        ss_w, ss_h = fw * ss, fh * ss
        clipped = []
        for r in range(rows):
            for c in range(cols):
                box = (c * ss_w, r * ss_h, (c + 1) * ss_w, (r + 1) * ss_h)
                c_small = premul_downsample(color_hi.crop(box), (fw, fh))
                if is_border_clipped(c_small):
                    col_info = columns[c]
                    clipped.append(f"{col_info['animation']}/{r}-{col_info['frame']}")
                s_small = premul_downsample(shadow_hi.crop(box), (fw, fh))
                polished = add_contour(sharpen_rgb(c_small), width_px=contour_px)
                comp = Image.alpha_composite(s_small, polished)
                sheet.paste(comp, (c * fw, r * fh))

        os.makedirs(entry["outDir"], exist_ok=True)
        out_path = os.path.join(entry["outDir"], "sheet.png")
        sheet.save(out_path, format="PNG", optimize=True)
        size_kb = os.path.getsize(out_path) // 1024
        print(f"n-animal-{species}: {cols}x{rows} ({cols * rows} frames), {size_kb} KB, clipped={len(clipped)}")
        if clipped:
            sample = ", ".join(clipped[:8])
            print(f"  CLIPPED {species}: {sample}{' ...' if len(clipped) > 8 else ''}", file=sys.stderr)
            total_clipped += len(clipped)

    return 1 if total_clipped > 0 else 0


if __name__ == "__main__":
    sys.exit(process_manifest(sys.argv[1]))

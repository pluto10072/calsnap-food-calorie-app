#!/usr/bin/env python3
"""
Generate crisp, anti-aliased native mobile App Icons and Splash Screens for
食刻 · CalSnap (Capacitor Android + iOS) with zero external dependencies.

Outputs:
  - public/icons/icon-1024.png (1024x1024 opaque RGB master icon)
  - ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png (1024x1024 opaque RGB, NO alpha)
  - ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png (2732x2732 opaque RGB)
  - android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/
      ic_launcher.png, ic_launcher_round.png, ic_launcher_foreground.png
  - android/app/src/main/res/drawable*/splash.png
"""

from __future__ import annotations

import math
import os
import struct
import zlib
from pathlib import Path
from typing import List, Tuple

ROOT = Path(__file__).resolve().parent.parent


# ==================== Pure-Python PNG Encoder ====================


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    chunk = chunk_type + data
    crc = zlib.crc32(chunk) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", crc)


def write_png(path: Path, width: int, height: int, pixels: bytearray, has_alpha: bool) -> None:
    """Write an 8-bit RGB (color_type=2) or RGBA (color_type=6) PNG file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    channels = 4 if has_alpha else 3
    color_type = 6 if has_alpha else 2
    stride = width * channels

    raw = bytearray((stride + 1) * height)
    dst = 0
    for y in range(height):
        raw[dst] = 0  # Filter type 0 (None)
        src = y * stride
        raw[dst + 1 : dst + 1 + stride] = pixels[src : src + stride]
        dst += stride + 1

    compressed = zlib.compress(bytes(raw), level=6)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, color_type, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", compressed)
        + _png_chunk(b"IEND", b"")
    )
    path.write_bytes(png_bytes)


# ==================== Geometry & SDF Primitives ====================


def clamp01(v: float) -> float:
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


def smooth_cov(sdf: float, aa: float = 0.75) -> float:
    """Convert signed distance (< 0 inside) to smooth alpha coverage in [0, 1]."""
    if sdf <= -aa:
        return 1.0
    if sdf >= aa:
        return 0.0
    t = (aa - sdf) / (2.0 * aa)
    return t * t * (3.0 - 2.0 * t)


def lerp_rgb(c0: Tuple[float, float, float], c1: Tuple[float, float, float], t: float) -> Tuple[float, float, float]:
    t = clamp01(t)
    return (
        c0[0] + (c1[0] - c0[0]) * t,
        c0[1] + (c1[1] - c0[1]) * t,
        c0[2] + (c1[2] - c0[2]) * t,
    )


def dist_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx = bx - ax
    dy = by - ay
    denom = dx * dx + dy * dy
    if denom == 0.0:
        return math.hypot(px - ax, py - ay)
    t = clamp01(((px - ax) * dx + (py - ay) * dy) / denom)
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def sdf_rounded_rect(px: float, py: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    qx = abs(px - cx) - (hw - r)
    qy = abs(py - cy) - (hh - r)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def _sample_leaf_polygon() -> List[Tuple[float, float]]:
    """Sample the exact SVG cubic Bezier leaf path in 512x512 coordinates:
    M256 244 C256 212 276 196 302 198 C298 224 282 244 256 244 Z
    """
    pts: List[Tuple[float, float]] = []
    # Curve 1: (256,244) -> (256,212) -> (276,196) -> (302,198)
    steps = 24
    for i in range(steps):
        t = i / steps
        mt = 1.0 - t
        x = mt**3 * 256 + 3 * mt**2 * t * 256 + 3 * mt * t**2 * 276 + t**3 * 302
        y = mt**3 * 244 + 3 * mt**2 * t * 212 + 3 * mt * t**2 * 196 + t**3 * 198
        pts.append((x, y))
    # Curve 2: (302,198) -> (298,224) -> (282,244) -> (256,244)
    for i in range(steps):
        t = i / steps
        mt = 1.0 - t
        x = mt**3 * 302 + 3 * mt**2 * t * 298 + 3 * mt * t**2 * 282 + t**3 * 256
        y = mt**3 * 198 + 3 * mt**2 * t * 224 + 3 * mt * t**2 * 244 + t**3 * 244
        pts.append((x, y))
    return pts


LEAF_POLY = _sample_leaf_polygon()
LEAF_EDGES = [(LEAF_POLY[i], LEAF_POLY[(i + 1) % len(LEAF_POLY)]) for i in range(len(LEAF_POLY))]


def sdf_leaf(x: float, y: float) -> float:
    """Signed distance to the leaf polygon (negative inside)."""
    min_d = 1e9
    inside = False
    for (ax, ay), (bx, by) in LEAF_EDGES:
        d = dist_segment(x, y, ax, ay, bx, by)
        if d < min_d:
            min_d = d
        if (ay > y) != (by > y):
            x_int = ax + (y - ay) * (bx - ax) / (by - ay)
            if x < x_int:
                inside = not inside
    return -min_d if inside else min_d


def sdf_bracket(x: float, y: float) -> float:
    """Signed distance to the 4 symmetric corner viewfinder brackets (stroke-width=18, r=20)."""
    ax = abs(x - 256.0)
    ay = abs(y - 256.0)
    # Closest distance to centerline: horizontal (78..120, 140), vertical (140, 78..120),
    # and quarter-circle arc around (120, 120) radius 20.
    if ax >= 120.0 and ay >= 120.0:
        d_center = abs(math.hypot(ax - 120.0, ay - 120.0) - 20.0)
    else:
        d_h = dist_segment(ax, ay, 78.0, 140.0, 120.0, 140.0)
        d_v = dist_segment(ax, ay, 140.0, 78.0, 140.0, 120.0)
        d_center = d_h if d_h < d_v else d_v
    return d_center - 9.0


# Arc geometry for emerald calorie-lens progress arc (radius=100, width=20)
ARC_START_X, ARC_START_Y = 256.0, 156.0
ARC_END_X, ARC_END_Y = 161.2, 287.8
# Clockwise sweep from -90 deg (top) to +161.46 deg (lower-left) -> gap is (161.46 deg, 270 deg)
ARC_END_ANGLE = math.atan2(ARC_END_Y - 256.0, ARC_END_X - 256.0)  # ~2.818 rad (161.46 deg)
ARC_GAP_END = 1.5 * math.pi  # 270 deg == -90 deg


def sdf_emerald_arc(x: float, y: float) -> float:
    dx = x - 256.0
    dy = y - 256.0
    ang = math.atan2(dy, dx)
    if ang < 0.0:
        ang += 2.0 * math.pi
    if ARC_END_ANGLE < ang < ARC_GAP_END:
        d1 = math.hypot(x - ARC_START_X, y - ARC_START_Y)
        d2 = math.hypot(x - ARC_END_X, y - ARC_END_Y)
        return (d1 if d1 < d2 else d2) - 10.0
    return abs(math.hypot(dx, dy) - 100.0) - 10.0


def sdf_bowl(x: float, y: float) -> float:
    """Bowl half-ellipse: y >= 258 and ((x-256)/58)^2 + ((y-258)/54)^2 <= 1, subtle corner polish."""
    dx = x - 256.0
    dy = y - 258.0
    if y < 258.0:
        if abs(dx) <= 58.0:
            return 258.0 - y
        return math.hypot(abs(dx) - 58.0, 258.0 - y)
    # Approximate Euclidean SDF to ellipse (rx=58, ry=54)
    rx, ry = 58.0, 54.0
    k0 = math.hypot(dx / rx, dy / ry)
    if k0 == 0.0:
        return -54.0
    k1 = math.hypot(dx / (rx * rx), dy / (ry * ry))
    d_ellipse = k0 * (k0 - 1.0) / k1
    return max(d_ellipse, 258.0 - y)


def blend_over(
    dst_r: float, dst_g: float, dst_b: float, dst_a: float,
    src_r: float, src_g: float, src_b: float, src_a: float,
) -> Tuple[float, float, float, float]:
    """Standard Porter-Duff source-over compositing with straight alpha."""
    if src_a <= 0.0:
        return dst_r, dst_g, dst_b, dst_a
    out_a = src_a + dst_a * (1.0 - src_a)
    if out_a <= 1e-6:
        return 0.0, 0.0, 0.0, 0.0
    inv = 1.0 / out_a
    out_r = (src_r * src_a + dst_r * dst_a * (1.0 - src_a)) * inv
    out_g = (src_g * src_a + dst_g * dst_a * (1.0 - src_a)) * inv
    out_b = (src_b * src_a + dst_b * dst_a * (1.0 - src_a)) * inv
    return out_r, out_g, out_b, out_a


def eval_background(x: float, y: float) -> Tuple[float, float, float]:
    """Radial glow backdrop matching public/icons/icon.svg."""
    d = math.hypot(x - 256.0, y - 163.84) / 368.64
    if d <= 0.6:
        return lerp_rgb((38.0, 40.0, 48.0), (23.0, 23.0, 28.0), d / 0.6)
    return lerp_rgb((23.0, 23.0, 28.0), (17.0, 17.0, 20.0), (d - 0.6) / 0.4)


def eval_emblem_rgba(x: float, y: float, aa: float) -> Tuple[float, float, float, float]:
    """Evaluate the foreground emblem (brackets, ring, arc, bowl, leaf, dot) in 512x512 space."""
    # Quick outer bounding box reject (brackets span [105..407])
    if x < 103.0 or x > 409.0 or y < 103.0 or y > 409.0:
        return 0.0, 0.0, 0.0, 0.0

    r = g = b = a = 0.0

    # 1. Corner viewfinder brackets
    ax = abs(x - 256.0)
    ay = abs(y - 256.0)
    if (ax >= 66.0 and ay >= 128.0) or (ay >= 66.0 and ax >= 128.0):
        cov = smooth_cov(sdf_bracket(x, y), aa)
        if cov > 0.0:
            r, g, b, a = blend_over(r, g, b, a, 245.0, 245.0, 247.0, 0.92 * cov)

    # 2. Inner ring & bowl/leaf region (r <= 114)
    dist_c = math.hypot(x - 256.0, y - 256.0)
    if dist_c <= 114.0:
        # Faint track ring
        if 87.0 <= dist_c <= 113.0:
            cov_track = smooth_cov(abs(dist_c - 100.0) - 10.0, aa)
            if cov_track > 0.0:
                r, g, b, a = blend_over(r, g, b, a, 255.0, 255.0, 255.0, 0.12 * cov_track)

            # Emerald progress arc
            cov_arc = smooth_cov(sdf_emerald_arc(x, y), aa)
            if cov_arc > 0.0:
                t = ((x - 76.8) + (y - 76.8)) / (2.0 * 358.4)
                ar, ag, ab = lerp_rgb((52.0, 211.0, 153.0), (5.0, 150.0, 105.0), t)
                r, g, b, a = blend_over(r, g, b, a, ar, ag, ab, cov_arc)

        # Bowl silhouette
        if 195.0 <= x <= 317.0 and 255.0 <= y <= 316.0:
            cov_bowl = smooth_cov(sdf_bowl(x, y), aa)
            if cov_bowl > 0.0:
                r, g, b, a = blend_over(r, g, b, a, 248.0, 250.0, 252.0, cov_bowl)

        # Bowl base pill
        if 231.0 <= x <= 281.0 and 311.0 <= y <= 327.0:
            cov_base = smooth_cov(sdf_rounded_rect(x, y, 256.0, 319.0, 22.0, 5.0, 5.0), aa)
            if cov_base > 0.0:
                r, g, b, a = blend_over(r, g, b, a, 248.0, 250.0, 252.0, 0.90 * cov_base)

        # Fresh leaf above the bowl
        if 253.0 <= x <= 305.0 and 195.0 <= y <= 247.0:
            cov_leaf = smooth_cov(sdf_leaf(x, y), aa)
            if cov_leaf > 0.0:
                t = ((x - 256.0) + (y - 198.0)) / 92.0
                lr, lg, lb = lerp_rgb((110.0, 231.0, 183.0), (16.0, 185.0, 129.0), t)
                r, g, b, a = blend_over(r, g, b, a, lr, lg, lb, cov_leaf)

        # Nutrition spark dot
        if 218.0 <= x <= 246.0 and 208.0 <= y <= 236.0:
            cov_dot = smooth_cov(math.hypot(x - 232.0, y - 222.0) - 11.0, aa)
            if cov_dot > 0.0:
                r, g, b, a = blend_over(r, g, b, a, 248.0, 250.0, 252.0, 0.95 * cov_dot)

    return r, g, b, a


def render_icon(
    size: int,
    *,
    with_background: bool = True,
    emblem_scale: float = 1.0,
    mask: str = "none",
    has_alpha: bool = True,
) -> bytearray:
    """Render square icon of given pixel size.
    mask: 'none' | 'rounded' | 'circle'
    """
    channels = 4 if has_alpha else 3
    buf = bytearray(size * size * channels)
    inv_scale = 512.0 / (size * emblem_scale)
    aa_emblem = max(0.55, 0.75 * inv_scale)
    half = size * 0.5
    corner_r = size * 0.22
    circle_r = size * 0.485
    mask_aa = 0.85

    idx = 0
    for py in range(size):
        sy = (py + 0.5 - half) * inv_scale + 256.0
        by = (py + 0.5) * (512.0 / size)
        for px in range(size):
            sx = (px + 0.5 - half) * inv_scale + 256.0
            bx = (px + 0.5) * (512.0 / size)

            if mask == "circle":
                mask_a = smooth_cov(math.hypot(px + 0.5 - half, py + 0.5 - half) - circle_r, mask_aa)
            elif mask == "rounded":
                mask_a = smooth_cov(
                    sdf_rounded_rect(px + 0.5, py + 0.5, half, half, half - 0.5, half - 0.5, corner_r),
                    mask_aa,
                )
            else:
                mask_a = 1.0

            if mask_a <= 0.0 and has_alpha:
                idx += channels
                continue

            er, eg, eb, ea = eval_emblem_rgba(sx, sy, aa_emblem)

            if with_background:
                br, bg, bb = eval_background(bx, by)
                # Subtle emerald radial halo behind center emblem
                cr = math.hypot(bx - 256.0, by - 256.0)
                if cr < 140.0:
                    glow = (1.0 - cr / 140.0) ** 2 * 0.11
                    br = br * (1.0 - glow) + 16.0 * glow
                    bg = bg * (1.0 - glow) + 185.0 * glow
                    bb = bb * (1.0 - glow) + 129.0 * glow

                if ea > 0.0:
                    fr = er * ea + br * (1.0 - ea)
                    fg = eg * ea + bg * (1.0 - ea)
                    fb = eb * ea + bb * (1.0 - ea)
                else:
                    fr, fg, fb = br, bg, bb
                fa = mask_a
            else:
                fr, fg, fb, fa = er, eg, eb, ea * mask_a

            buf[idx] = int(round(min(255.0, max(0.0, fr))))
            buf[idx + 1] = int(round(min(255.0, max(0.0, fg))))
            buf[idx + 2] = int(round(min(255.0, max(0.0, fb))))
            if has_alpha:
                buf[idx + 3] = int(round(min(255.0, max(0.0, fa * 255.0))))
            idx += channels

    return buf


def render_splash_rgb(width: int, height: int, emblem_size: int, emblem_rgba: bytearray) -> bytearray:
    """Fast splash screen renderer: solid #18181B charcoal canvas with centered anti-aliased emblem."""
    bg_r, bg_g, bg_b = 24, 24, 27
    row_bg = bytes([bg_r, bg_g, bg_b]) * width
    buf = bytearray(row_bg * height)

    x0 = (width - emblem_size) // 2
    y0 = (height - emblem_size) // 2
    stride = width * 3

    for ey in range(emblem_size):
        dy = y0 + ey
        if dy < 0 or dy >= height:
            continue
        dst_row = dy * stride
        src_row = ey * emblem_size * 4
        for ex in range(emblem_size):
            dx = x0 + ex
            if dx < 0 or dx >= width:
                continue
            si = src_row + ex * 4
            sa = emblem_rgba[si + 3]
            if sa == 0:
                continue
            di = dst_row + dx * 3
            if sa == 255:
                buf[di] = emblem_rgba[si]
                buf[di + 1] = emblem_rgba[si + 1]
                buf[di + 2] = emblem_rgba[si + 2]
            else:
                a = sa / 255.0
                ia = 1.0 - a
                buf[di] = int(round(emblem_rgba[si] * a + bg_r * ia))
                buf[di + 1] = int(round(emblem_rgba[si + 1] * a + bg_g * ia))
                buf[di + 2] = int(round(emblem_rgba[si + 2] * a + bg_b * ia))

    return buf


def main() -> None:
    print("Rendering 1024x1024 opaque RGB master & iOS AppIcon...")
    master_1024 = render_icon(1024, with_background=True, emblem_scale=1.0, mask="none", has_alpha=False)
    write_png(ROOT / "public/icons/icon-1024.png", 1024, 1024, master_1024, has_alpha=False)
    write_png(
        ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png",
        1024,
        1024,
        master_1024,
        has_alpha=False,
    )

    print("Rendering Android mipmap icons (mdpi -> xxxhdpi)...")
    android_res = ROOT / "android/app/src/main/res"
    android_densities = {
        "mdpi": (48, 108),
        "hdpi": (72, 162),
        "xhdpi": (96, 216),
        "xxhdpi": (144, 324),
        "xxxhdpi": (192, 432),
    }
    for density, (launcher_px, fg_px) in android_densities.items():
        mip_dir = android_res / f"mipmap-{density}"
        # Legacy square/rounded launcher icon
        sq = render_icon(launcher_px, with_background=True, emblem_scale=1.0, mask="rounded", has_alpha=True)
        write_png(mip_dir / "ic_launcher.png", launcher_px, launcher_px, sq, has_alpha=True)
        # Round launcher icon
        rd = render_icon(launcher_px, with_background=True, emblem_scale=0.92, mask="circle", has_alpha=True)
        write_png(mip_dir / "ic_launcher_round.png", launcher_px, launcher_px, rd, has_alpha=True)
        # Adaptive icon foreground (safe-zone scaled to ~68% so viewfinder corners never clip)
        fg = render_icon(fg_px, with_background=False, emblem_scale=0.68, mask="none", has_alpha=True)
        write_png(mip_dir / "ic_launcher_foreground.png", fg_px, fg_px, fg, has_alpha=True)

    print("Rendering branded iOS & Android splash screens...")
    # Pre-render transparent foreground emblem at needed sizes for splash screens
    emblem_cache = {}

    def get_emblem(px: int) -> bytearray:
        if px not in emblem_cache:
            emblem_cache[px] = render_icon(px, with_background=False, emblem_scale=1.0, mask="none", has_alpha=True)
        return emblem_cache[px]

    # iOS 2732x2732 universal splash (3 files referenced by Contents.json)
    ios_emblem_sz = 560
    ios_splash = render_splash_rgb(2732, 2732, ios_emblem_sz, get_emblem(ios_emblem_sz))
    splash_dir = ROOT / "ios/App/App/Assets.xcassets/Splash.imageset"
    for fname in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        write_png(splash_dir / fname, 2732, 2732, ios_splash, has_alpha=False)

    # Android splash drawables (preserving exact existing resolutions)
    android_splashes = [
        ("drawable/splash.png", 480, 320),
        ("drawable-land-mdpi/splash.png", 480, 320),
        ("drawable-land-hdpi/splash.png", 800, 480),
        ("drawable-land-xhdpi/splash.png", 1280, 720),
        ("drawable-land-xxhdpi/splash.png", 1600, 960),
        ("drawable-land-xxxhdpi/splash.png", 1920, 1280),
        ("drawable-port-mdpi/splash.png", 320, 480),
        ("drawable-port-hdpi/splash.png", 480, 800),
        ("drawable-port-xhdpi/splash.png", 720, 1280),
        ("drawable-port-xxhdpi/splash.png", 960, 1600),
        ("drawable-port-xxxhdpi/splash.png", 1280, 1920),
    ]
    for rel_path, w, h in android_splashes:
        esz = max(120, int(round(min(w, h) * 0.34)))
        splash_buf = render_splash_rgb(w, h, esz, get_emblem(esz))
        write_png(android_res / rel_path, w, h, splash_buf, has_alpha=False)

    print("All native mobile icons and splash screens generated successfully!")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Generate a soft gradient-mesh background + a browser-window frame overlay
(with traffic-light dots, a URL pill, rounded corners, drop shadow, and a
transparent content hole) for compositing the screen recording into."""
import math
import os
import json
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageFont

OUTDIR = os.path.join(os.path.dirname(__file__), "..", "demo-artifacts", "frame-assets")
os.makedirs(OUTDIR, exist_ok=True)

# ── Layout ──
APP_W, APP_H = 1600, 1000
BAR_H = 46
MARGIN_X, MARGIN_TOP, MARGIN_BOT = 240, 210, 270
R = 16
WIN_W, WIN_H = APP_W, APP_H + BAR_H
CANVAS_W = APP_W + 2 * MARGIN_X
CANVAS_H = WIN_H + MARGIN_TOP + MARGIN_BOT
WIN_X, WIN_Y = MARGIN_X, MARGIN_TOP
CONTENT_X, CONTENT_Y = WIN_X, WIN_Y + BAR_H

FONT = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"


def gradient_background():
    sw, sh = 320, int(320 * CANVAS_H / CANVAS_W)
    blobs = [
        ((125, 196, 184), (0.18, 0.32), 0.40),
        ((158, 205, 150), (0.74, 0.70), 0.42),
        ((243, 205, 172), (0.12, 0.82), 0.38),
        ((150, 192, 214), (0.84, 0.20), 0.40),
        ((226, 214, 196), (0.50, 0.50), 0.55),
    ]
    base = (212, 224, 218)
    px = []
    for j in range(sh):
        for i in range(sw):
            u, v = i / sw, j / sh
            r = g = b = 0.0
            wsum = 0.0
            for (col, (cx, cy), sig) in blobs:
                d2 = (u - cx) ** 2 + (v - cy) ** 2
                w = math.exp(-d2 / (2 * sig * sig))
                r += col[0] * w; g += col[1] * w; b += col[2] * w; wsum += w
            br = 0.25
            r = (r + base[0] * br) / (wsum + br)
            g = (g + base[1] * br) / (wsum + br)
            b = (b + base[2] * br) / (wsum + br)
            px.append((int(r), int(g), int(b)))
    small = Image.new("RGB", (sw, sh)); small.putdata(px)
    bg = small.resize((CANVAS_W, CANVAS_H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
    # subtle vignette
    vig = Image.new("L", (CANVAS_W, CANVAS_H), 0)
    vd = ImageDraw.Draw(vig)
    vd.ellipse([-CANVAS_W*0.2, -CANVAS_H*0.2, CANVAS_W*1.2, CANVAS_H*1.2], fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(180))
    dark = Image.new("RGB", (CANVAS_W, CANVAS_H), (0, 0, 0))
    bg = Image.composite(bg, Image.blend(bg, dark, 0.18), vig)
    bg.save(os.path.join(OUTDIR, "bg.png"))


def rounded_mask(w, h, radius, corners=(True, True, True, True)):
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255,
                        corners=corners)
    return m


def frame_overlay():
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))

    # Drop shadow
    shadow = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([WIN_X, WIN_Y + 26, WIN_X + WIN_W, WIN_Y + WIN_H + 26],
                         radius=R + 6, fill=(20, 28, 40, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(46))
    canvas = Image.alpha_composite(canvas, shadow)

    # Window
    win = Image.new("RGBA", (WIN_W, WIN_H), (255, 255, 255, 255))
    wd = ImageDraw.Draw(win)
    wd.rectangle([0, 0, WIN_W, BAR_H], fill=(247, 248, 250, 255))
    wd.line([0, BAR_H - 1, WIN_W, BAR_H - 1], fill=(228, 229, 233, 255), width=2)
    for i, col in enumerate([(255, 95, 87), (254, 188, 46), (40, 200, 64)]):
        cx = 26 + i * 24
        wd.ellipse([cx - 7, BAR_H // 2 - 7, cx + 7, BAR_H // 2 + 7], fill=col + (255,))
    # URL pill
    pill_w, pill_h = 560, 28
    px0 = (WIN_W - pill_w) // 2
    py0 = (BAR_H - pill_h) // 2
    wd.rounded_rectangle([px0, py0, px0 + pill_w, py0 + pill_h], radius=8,
                         fill=(237, 238, 241, 255))
    try:
        font = ImageFont.truetype(FONT, 17)
    except Exception:
        font = ImageFont.load_default()
    url = "trywarg.vercel.app/console/monitor/runs"
    tw = wd.textlength(url, font=font)
    wd.text((px0 + (pill_w - tw) / 2, py0 + (pill_h - 17) / 2 - 1), url,
            fill=(96, 99, 106, 255), font=font)

    # Punch transparent content hole (square top, rounded bottom)
    hole = Image.new("L", (WIN_W, WIN_H), 0)
    hd = ImageDraw.Draw(hole)
    hd.rounded_rectangle([0, BAR_H, WIN_W, WIN_H - 1], radius=R, fill=255,
                         corners=(False, False, True, True))
    win_alpha = win.split()[3]
    win_alpha = ImageChops.subtract(win_alpha, hole)
    # Round the outer window corners
    win_alpha = ImageChops.multiply(win_alpha, rounded_mask(WIN_W, WIN_H, R))
    win.putalpha(win_alpha)

    canvas.alpha_composite(win, (WIN_X, WIN_Y))

    # Re-punch the content hole on the FINAL canvas so the app shows at full
    # brightness (the blurred shadow had bled into the hole region).
    hole_c = Image.new("L", (CANVAS_W, CANVAS_H), 0)
    hcd = ImageDraw.Draw(hole_c)
    hcd.rounded_rectangle([CONTENT_X, CONTENT_Y, CONTENT_X + APP_W, CONTENT_Y + APP_H - 1],
                          radius=R, fill=255, corners=(False, False, True, True))
    ca = ImageChops.subtract(canvas.split()[3], hole_c)
    canvas.putalpha(ca)
    canvas.save(os.path.join(OUTDIR, "frame.png"))


def main():
    gradient_background()
    frame_overlay()
    meta = {"canvas": [CANVAS_W, CANVAS_H], "content": [CONTENT_X, CONTENT_Y],
            "app": [APP_W, APP_H]}
    with open(os.path.join(OUTDIR, "meta.json"), "w") as f:
        json.dump(meta, f)
    print(json.dumps(meta))


if __name__ == "__main__":
    main()

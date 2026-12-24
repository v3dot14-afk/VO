#!/usr/bin/env python3
"""Procedural facade section of the Twelve Collegia (red-brown + white
pilasters, 3 floors, central risalit with balcony and curved gable).
One texture tile = one of the 12 sections (33m x 15m)."""
import os, random
from PIL import Image, ImageDraw, ImageFilter

random.seed(11)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1782, 810
RED = (168, 68, 50)
RED_D = (148, 56, 40)
WHITE = (240, 236, 226)
WHITE_S = (214, 208, 196)
GLASS = (58, 66, 74)
ROOF = (128, 132, 130)

img = Image.new("RGB", (W, H), RED)
d = ImageDraw.Draw(img)

# --- roof strip at very top (grey metal behind the gable)
d.rectangle([0, 0, W, 34], fill=ROOF)
# white entablature under the roof
d.rectangle([0, 34, W, 74], fill=WHITE)
d.rectangle([0, 74, W, 82], fill=WHITE_S)

BAYS = 7
bw = W / BAYS
# pilasters at bay boundaries (full height, white)
for i in range(BAYS + 1):
    x = i * bw
    pw = 26
    d.rectangle([x - pw / 2, 74, x + pw / 2, H - 40], fill=WHITE)
    # simple capital
    d.rectangle([x - pw / 2 - 6, 74, x + pw / 2 + 6, 96], fill=WHITE_S)

# floor separator bands
d.rectangle([0, 300, W, 316], fill=WHITE)        # between ground and 2nd
d.rectangle([0, 520, W, 534], fill=WHITE)        # between 2nd and 3rd
d.rectangle([0, H - 44, W, H], fill=WHITE_S)     # plinth

CENTER = BAYS // 2  # risalit bay index


def window(x0, y0, x1, y1, arch=False, pediment=False):
    # white surround
    if arch:
        d.rounded_rectangle([x0 - 14, y0 - 14, x1 + 14, y1], radius=(x1 - x0) // 2 + 14, fill=WHITE)
        d.rounded_rectangle([x0, y0, x1, y1], radius=(x1 - x0) // 2, fill=GLASS)
    else:
        d.rectangle([x0 - 12, y0 - 12, x1 + 12, y1 + 12], fill=WHITE)
        d.rectangle([x0, y0, x1, y1], fill=GLASS)
    # mullions
    cx = (x0 + x1) // 2
    d.line([cx, y0, cx, y1], fill=WHITE, width=4)
    n = 3 if (y1 - y0) > 90 else 2
    for k in range(1, n + 1):
        yy = y0 + k * (y1 - y0) // (n + 1)
        d.line([x0, yy, x1, yy], fill=WHITE, width=4)
    if pediment:
        d.polygon([(x0 - 22, y0 - 14), ((x0 + x1) // 2, y0 - 46), (x1 + 22, y0 - 14)], fill=WHITE)


for i in range(BAYS):
    cx = i * bw + bw / 2
    if i == CENTER:
        continue  # risalit handled separately
    # ground floor: arched window
    window(int(cx - 52), 640, int(cx + 52), H - 60, arch=True)
    # 2nd floor: rectangular with pediment
    window(int(cx - 55), 350, int(cx + 55), 495, pediment=True)
    # 3rd floor: smaller
    window(int(cx - 48), 560, int(cx + 48), 660) if False else None
    window(int(cx - 48), 560, int(cx + 48), 512 + 0) if False else None

# 3rd floor windows (between bands 534 and ... wait floors: ground 316..H, 2nd 82..300, 3rd 316..520?
# Layout top-down: entablature 34-82, 3rd floor 82-300? -> redefine:
# Actually bands drawn: 300-316 and 520-534. Floors: [82..300]=3rd floor, [316..520]=2nd floor, [534..H]=ground.
# Redo windows per bay with correct bands:

img.paste(img.copy(), (0, 0))  # no-op safeguard
# (windows above used wrong bands) -> clear and redraw cleanly:
img = Image.new("RGB", (W, H), RED)
d = ImageDraw.Draw(img)
d.rectangle([0, 0, W, 34], fill=ROOF)
d.rectangle([0, 34, W, 74], fill=WHITE)
d.rectangle([0, 74, W, 82], fill=WHITE_S)
d.rectangle([0, 300, W, 316], fill=WHITE)
d.rectangle([0, 520, W, 534], fill=WHITE)
d.rectangle([0, H - 44, W, H], fill=WHITE_S)

for i in range(BAYS + 1):
    x = i * bw
    pw = 26
    d.rectangle([x - pw / 2, 82, x + pw / 2, H - 40], fill=WHITE)
    d.rectangle([x - pw / 2 - 6, 82, x + pw / 2 + 6, 104], fill=WHITE_S)


def win(x0, y0, x1, y1, arch=False, pediment=False):
    if arch:
        r = (x1 - x0) // 2
        d.rounded_rectangle([x0 - 14, y0 - 14, x1 + 14, y1], radius=r + 14, fill=WHITE)
        d.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=GLASS)
    else:
        d.rectangle([x0 - 12, y0 - 12, x1 + 12, y1 + 12], fill=WHITE)
        d.rectangle([x0, y0, x1, y1], fill=GLASS)
    cx = (x0 + x1) // 2
    d.line([cx, y0, cx, y1], fill=WHITE, width=4)
    for k in (1, 2, 3):
        yy = y0 + k * (y1 - y0) // 4
        d.line([x0, yy, x1, yy], fill=WHITE, width=4)
    if pediment:
        d.polygon([(x0 - 24, y0 - 16), ((x0 + x1) // 2, y0 - 50), (x1 + 24, y0 - 16)], fill=WHITE)


for i in range(BAYS):
    if i == CENTER:
        continue
    cx = i * bw + bw / 2
    win(int(cx - 50), 620, int(cx + 50), H - 62, arch=True)      # ground arch
    win(int(cx - 52), 356, int(cx + 52), 494, pediment=True)     # 2nd floor
    win(int(cx - 46), 132, int(cx + 46), 262)                    # 3rd floor

# ---- central risalit bay: paired pilasters, balcony, ogee gable
cx = CENTER * bw + bw / 2
# risalit red field slightly proud look: darker red edges
d.rectangle([cx - bw / 2 + 30, 82, cx + bw / 2 - 30, H - 40], fill=RED)
# paired pilasters
for px in (cx - bw / 2 + 46, cx + bw / 2 - 46, cx - 40, cx + 40):
    d.rectangle([px - 13, 82, px + 13, H - 40], fill=WHITE)
# windows
win(int(cx - 58), 620, int(cx + 58), H - 62, arch=True)
win(int(cx - 60), 356, int(cx + 60), 494)
win(int(cx - 52), 132, int(cx + 52), 262)
# balcony at 2nd floor (slab + iron railing)
by0, by1 = 494, 540
d.rectangle([cx - 96, by0, cx + 96, by0 + 12], fill=WHITE_S)
for rx in range(int(cx - 92), int(cx + 93), 14):
    d.line([rx, by0 - 40, rx, by0 + 10], fill=(40, 42, 44), width=4)
d.line([cx - 94, by0 - 40, cx + 94, by0 - 40], fill=(40, 42, 44), width=6)
# ogee gable rising into the roof strip
gw = bw * 0.44
gy = 34  # roof strip
gable = [
    (cx - gw, 74), (cx - gw, 40), (cx - gw * 0.55, 40),
    (cx - gw * 0.30, 8), (cx, -18 + 40), (cx + gw * 0.30, 8),
    (cx + gw * 0.55, 40), (cx + gw, 40), (cx + gw, 74),
]
# draw gable filled red with white outline (top clipped at y=0)
gable = [(x, max(2, y)) for (x, y) in gable]
d.polygon(gable, fill=RED)
d.line(gable + [gable[0]], fill=WHITE, width=10, joint="curve")
# cartouche in gable
d.ellipse([cx - 34, 16, cx + 34, 70], outline=WHITE, width=8)
d.ellipse([cx - 16, 30, cx + 16, 56], fill=WHITE_S)

# subtle noise
n = Image.effect_noise((W, H), 22).convert("L").filter(ImageFilter.GaussianBlur(0.5))
px, pn = img.load(), n.load()
for y in range(0, H, 2):
    for x in range(0, W, 2):
        f = (pn[x, y] - 128) * 0.28
        r, g, b = px[x, y]
        px[x, y] = (max(0, min(255, int(r + f))), max(0, min(255, int(g + f))), max(0, min(255, int(b + f))))

out = os.path.join(ROOT, "textures", "collegia_wall.jpg")
img.save(out, quality=90)
print("saved", out, img.size)

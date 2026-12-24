#!/usr/bin/env python3
"""Generate textures for the Strelka Vasilyevsky Island 3D scene.

Photo crops (based on freely available street/aerial imagery of the Spit):
  - facade of the Stock Exchange           ref/birzha/results-3.jpg (4096x2731)
  - pavement of Exchange Square            ref/birzha/results-2.jpg (aerial)
  - granite embankment strip               ref/collegia/results-2.webp (golden-hour view)
  - rostral column shaft (red + anchor)    ref/rostral2/results-4.jpg (love-gorod)
  - Twelve Collegia facade bay             ref/collegia3/...-3.jpg (red baroque facade)
Procedural: asphalt, grass, roof metal, exchange back-wall, Kunstkamera,
Hermitage facade, roof, noise helpers.
"""
import os, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageOps

random.seed(42)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "textures")
os.makedirs(OUT, exist_ok=True)


def load(rel):
    return Image.open(os.path.join(ROOT, rel)).convert("RGB")


def save(img, name, size=None):
    if size:
        img = img.resize(size, Image.LANCZOS)
    p = os.path.join(OUT, name)
    img.save(p, quality=88)
    print(f"  {name:24s} {img.size}")


def noise_overlay(img, amount=10):
    n = Image.effect_noise(img.size, 28).convert("L")
    n = n.point(lambda v: int(128 + (v - 128) * amount / 128))
    return Image.blend(img, Image.merge("RGB", (n, n, n)), amount / 255.0 * 2)


def make_noise(size, base, spread, name, stripes=0):
    w, h = size
    img = Image.new("RGB", size, base)
    d = ImageDraw.Draw(img, "RGBA")
    if stripes:
        sw = max(8, w // stripes)
        for i in range(stripes):
            f = 10 if i % 2 == 0 else -8
            d.rectangle([i * sw, 0, (i + 1) * sw, h],
                        fill=(max(0, base[0] + f), max(0, base[1] + f), max(0, base[2] + f), 60))
    n = Image.effect_noise(size, 36).convert("L").filter(ImageFilter.GaussianBlur(0.6))
    px_n = n.load()
    px = img.load()
    for y in range(h):
        for x in range(w):
            d = (px_n[x, y] - 128) * spread / 128
            r, g, b = px[x, y]
            px[x, y] = (max(0, min(255, int(r + d))),
                        max(0, min(255, int(g + d))),
                        max(0, min(255, int(b + d))))
    save(img, name)


# ---------------------------------------------------------------- photo crops
print("photo crops:")

# 1) Stock Exchange main facade (body only, without sky/steps)
src = load("ref/birzha/results-3.jpg")            # 4096x2731
facade = src.crop((0, 430, 4096, 2210))
save(facade, "exchange_facade.jpg", (2048, 890))

# 2) pavement of the square from the aerial photo
src = load("ref/birzha/results-2.jpg")            # 2625x3500 portrait aerial
pav = src.crop((150, 2520, 2470, 3460))
pav = pav.resize((1024, 412), Image.LANCZOS)
save(noise_overlay(pav, 14), "paving.jpg")

# 3) granite embankment strip (golden-hour photo, wall band)
src = load("ref/collegia/results-2.webp")         # 1300x867
gran = src.crop((0, 628, 1300, 706))
gran = gran.resize((1024, 61), Image.LANCZOS)
save(noise_overlay(gran, 12), "granite.jpg")

# 4) rostral column shaft: red stone + anchor relief
src = load("ref/rostral2/results-4.jpg")          # 540x809
shaft = src.crop((392, 132, 486, 496))            # central red strip incl. anchor
shaft = shaft.resize((160, 616), Image.LANCZOS)
save(shaft, "rostral_shaft.jpg")

# 5) Twelve Collegia: one facade bay (red wall, white pilasters, 3 floors)
src = load("ref/collegia3/twelve-collegia-building-saint-petersbur-3.jpg")  # 1200x1164
bay = src.crop((233, 45, 433, 1080))
save(bay, "collegia_bay.jpg", (256, 1325))
# south end facade with curved gable (center of the same photo)
end = src.crop((330, 25, 900, 1120))
save(end, "collegia_end.jpg", (512, 978))

# ---------------------------------------------------------------- procedural
print("procedural:")

# asphalt for the road
make_noise((512, 512), (58, 58, 62), 26, "asphalt.jpg")

# lawn with mowing stripes
make_noise((512, 512), (86, 128, 62), 30, "grass.jpg", stripes=8)

# exchange back wall: cream + tall arched windows (seen behind 3D columns)
w, h = 1024, 384
img = Image.new("RGB", (w, h), (238, 232, 214))
d = ImageDraw.Draw(img)
d.rectangle([0, 0, w, 26], fill=(226, 219, 198))          # cornice
d.rectangle([0, h - 34, w, h], fill=(206, 199, 178))      # plinth
nwin = 8
for i in range(nwin):
    x0 = 34 + i * (w - 60) // nwin
    ww = (w - 60) // nwin - 34
    y0, y1 = 74, h - 52
    # arched window
    d.rounded_rectangle([x0, y0, x0 + ww, y1], radius=ww // 2, fill=(250, 246, 234))
    d.rounded_rectangle([x0 + 7, y0 + 7, x0 + ww - 7, y1 - 7], radius=(ww - 14) // 2,
                        fill=(52, 60, 68))
    d.line([x0 + ww // 2, y0 + 12, x0 + ww // 2, y1 - 10], fill=(240, 236, 224), width=3)
    for k in (1, 2, 3):
        yy = y0 + 16 + k * (y1 - y0 - 30) // 4
        d.line([x0 + 10, yy, x0 + ww - 10, yy], fill=(240, 236, 224), width=2)
save(noise_overlay(img, 8), "exchange_wall.jpg")

# Kunstkamera-like pale yellow baroque wall with white pilasters
w, h = 1024, 384
img = Image.new("RGB", (w, h), (233, 205, 132))
d = ImageDraw.Draw(img)
d.rectangle([0, 0, w, 22], fill=(244, 238, 220))
d.rectangle([0, h - 30, w, h], fill=(214, 186, 116))
nwin = 9
for i in range(nwin):
    x0 = 20 + i * w // nwin
    pw = 16
    d.rectangle([x0, 18, x0 + pw, h - 26], fill=(247, 243, 230))       # pilaster
    wx0 = x0 + pw + 12
    wx1 = x0 + w // nwin - 14
    d.rectangle([wx0, 66, wx1, h - 60], fill=(250, 247, 236))
    d.rectangle([wx0 + 6, 72, wx1 - 6, h - 66], fill=(66, 74, 82))
    d.line([(wx0 + wx1) // 2, 72, (wx0 + wx1) // 2, h - 66], fill=(250, 247, 236), width=3)
save(noise_overlay(img, 7), "kunstkamera_wall.jpg")

# Hermitage / Winter Palace: pale green + white window rhythm (distant backdrop)
w, h = 2048, 256
img = Image.new("RGB", (w, h), (154, 190, 168))
d = ImageDraw.Draw(img)
d.rectangle([0, 0, w, 16], fill=(235, 235, 228))
d.rectangle([0, h - 18, w, h], fill=(132, 168, 148))
nwin = 34
for i in range(nwin):
    x0 = 14 + i * w // nwin
    ww = w // nwin - 30
    d.rectangle([x0, 14, x0 + 12, h - 16], fill=(240, 240, 234))       # pilaster
    d.rectangle([x0 + 22, 48, x0 + 22 + ww, h - 44], fill=(244, 244, 238))
    d.rectangle([x0 + 27, 54, x0 + 17 + ww, h - 50], fill=(70, 80, 92))
save(img, "hermitage_wall.jpg")

# plain grey metal roof with seams
w, h = 512, 512
img = Image.new("RGB", (w, h), (154, 158, 160))
d = ImageDraw.Draw(img)
for i in range(0, w, 32):
    d.line([i, 0, i, h], fill=(138, 142, 145), width=2)
    d.line([i + 2, 0, i + 2, h], fill=(170, 174, 176), width=1)
for i in range(0, h, 96):
    d.line([0, i, w, i], fill=(142, 146, 149), width=3)
save(noise_overlay(img, 16), "roof_metal.jpg")

# granite stylobate / steps (for the Exchange base)
w, h = 512, 256
img = Image.new("RGB", (w, h), (150, 143, 138))
d = ImageDraw.Draw(img)
for row in range(4):
    y = row * h // 4
    d.line([0, y, w, y], fill=(128, 122, 117), width=3)
    off = (row % 2) * 64
    for x in range(off, w, 128):
        d.line([x, y, x, y + h // 4], fill=(128, 122, 117), width=3)
save(noise_overlay(img, 26), "granite_blocks.jpg")

# dark bronze-green for the ship prows / platform details
w, h = 128, 128
img = Image.new("RGB", (w, h), (58, 84, 64))
d = ImageDraw.Draw(img)
for i in range(40):
    x, y = random.randrange(w), random.randrange(h)
    d.ellipse([x, y, x + 6, y + 4], fill=(70, 100, 76))
save(img, "bronze.jpg")

print("done ->", OUT)

# Draws the app icon (red rounded tile with white scissors, matching the site logo) to build/icon.png.
import math
import os
from PIL import Image, ImageDraw

S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
grad = Image.new('RGBA', (S, S))
gd = ImageDraw.Draw(grad)
for y in range(S):
    t = y / S
    gd.line([(0, y), (S, y)], fill=(int(238 - 49 * t), int(122 - 50 * t), int(92 - 36 * t), 255))
mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([40, 40, S - 40, S - 40], radius=220, fill=255)
img.paste(grad, (0, 0), mask)

d = ImageDraw.Draw(img)
white = (255, 252, 243, 255)
w = 46
# Blades: two crossing strokes from the handles to the upper corners (24-unit SVG scaled to the tile).
k = S * 0.66 / 24
o = S * 0.17
def pt(x, y):
    return (o + x * k, o + y * k)
d.line([pt(8.4, 15.5), pt(19.6, 4.3)], fill=white, width=w)
d.line([pt(15.6, 15.5), pt(4.4, 4.3)], fill=white, width=w)
for cx in (6.3, 17.7):
    x, y = pt(cx, 17.4)
    r = 3.0 * k
    d.ellipse([x - r, y - r, x + r, y + r], outline=white, width=w)
for (x, y) in (pt(19.6, 4.3), pt(4.4, 4.3)):
    d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=white)

out = os.path.join(os.path.dirname(__file__), '..', 'build', 'icon.png')
os.makedirs(os.path.dirname(out), exist_ok=True)
img.resize((512, 512), Image.LANCZOS).save(out)
print('wrote', os.path.abspath(out))

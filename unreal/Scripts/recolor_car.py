# Recolour the body paint of a glb's diffuse texture to black; writes a new glb next to it.
import json, struct, sys, io
import numpy as np
from PIL import Image
from scipy import ndimage
src, dst, preview = sys.argv[1], sys.argv[2], sys.argv[3]
PLATE_ROT = int(sys.argv[4]) if len(sys.argv) > 4 else 90
PLATE_TEXT = "梧A·86321"
b = open(src, "rb").read()
n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20+n])
bin_len = struct.unpack("<I", b[20+n:24+n])[0]; binc = bytearray(b[28+n:28+n+bin_len])
im_idx = next(i for i, im in enumerate(j["images"]) if im.get("name") == "diffuse")
bv = j["bufferViews"][j["images"][im_idx]["bufferView"]]
img = Image.open(io.BytesIO(bytes(binc[bv.get("byteOffset",0):bv.get("byteOffset",0)+bv["byteLength"]]))).convert("RGB")
a = np.asarray(img).astype(np.float32) / 255.0
v = a.max(2); s = (v - a.min(2)) / np.maximum(v, 1e-4)
light = (v > 0.5) & (s < 0.18)
# Everything light is body paint except the round hubcaps: keep components that fill a square box like a disc.
lab, num = ndimage.label(light)
keep = np.zeros(num + 1, bool)
for i, sl in enumerate(ndimage.find_objects(lab), start=1):
    h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
    area = (lab[sl] == i).sum()
    if area > 6000 and 0.8 < h / w < 1.25 and 0.55 < area / (h * w) < 0.9:
        keep[i] = True
big = light & ~keep[lab]
big = ndimage.binary_dilation(big, iterations=2) & (v > 0.38) & (s < 0.25) & ~keep[lab]
print("hubcap-like components kept", int(keep.sum()))
shade = np.clip((v - 0.45) / 0.55, 0, 1)
black = 0.018 + 0.05 * shade
out = a.copy()
for c in range(3): out[..., c] = np.where(big, black * (1.0, 1.0, 1.08)[c], a[..., c])

# Detail fixes in texture space (2048 atlas):
# 1) the right-rear hubcap lies inside a body panel in the atlas, so the paint pass blackened it.
#    Its UV box (from the mesh's hub vertices) gets a copy of a clean hubcap, box to box.
GOOD_BOX = (1470, 73, 1580, 177)          # x0, y0, x1, y1 in pixels
BAD_BOX = (933, 708, 1049, 809)
def grow(bx, f=0.12):
    x0, y0, x1, y1 = bx; dx, dy = (x1 - x0) * f, (y1 - y0) * f
    return int(x0 - dx), int(y0 - dy), int(x1 + dx), int(y1 + dy)
g, t = grow(GOOD_BOX), grow(BAD_BOX)
src_img = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).crop(g)
patch = np.asarray(src_img.resize((t[2] - t[0], t[3] - t[1]), Image.LANCZOS)).astype(np.float32) / 255
hh, ww = patch.shape[:2]
yy, xx = np.mgrid[0:hh, 0:ww]
r = np.hypot((xx - ww / 2) / (ww / 2), (yy - hh / 2) / (hh / 2))
w = np.clip((1.0 - r) / 0.08, 0, 1)[..., None]
region = out[t[1]:t[3], t[0]:t[2]]
out[t[1]:t[3], t[0]:t[2]] = region * (1 - w) + patch * w
# 2) the rear plate recess is a blank grey block; paint a blue plate with a white rim and a made-up number.
from PIL import ImageDraw, ImageFont
PX0, PY0, PX1, PY1 = 1814, 420, 1866, 692
plate = Image.new("RGB", (PY1 - PY0, PX1 - PX0), (28, 70, 160))
d = ImageDraw.Draw(plate)
d.rectangle((2, 2, plate.width - 3, plate.height - 3), outline=(235, 238, 242), width=3)
try:
    font = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", int(plate.height * 0.62))
except OSError:
    font = ImageFont.load_default()
text = PLATE_TEXT
tw = d.textlength(text, font=font)
d.text(((plate.width - tw) / 2, plate.height * 0.12), text, font=font, fill=(240, 242, 245))
plate = plate.transpose(Image.FLIP_LEFT_RIGHT).rotate(PLATE_ROT, expand=True)  # the plate UVs are mirrored
out[PY0:PY1, PX0:PX1] = np.asarray(plate.resize((PX1 - PX0, PY1 - PY0))).astype(np.float32) / 255
res = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
print("components", num, "recoloured px", int(big.sum()))
res.resize((768, 768)).save(preview)
buf = io.BytesIO(); res.save(buf, "JPEG", quality=92); data = buf.getvalue()
while len(binc) % 4: binc.append(0)
off = len(binc); binc += data
while len(binc) % 4: binc.append(0)
j["bufferViews"].append({"buffer": 0, "byteOffset": off, "byteLength": len(data)})
j["images"][im_idx]["bufferView"] = len(j["bufferViews"]) - 1
j["buffers"][0]["byteLength"] = len(binc)
js = json.dumps(j, separators=(",", ":")).encode()
while len(js) % 4: js += b" "
total = 12 + 8 + len(js) + 8 + len(binc)
with open(dst, "wb") as f:
    f.write(b"glTF" + struct.pack("<II", 2, total))
    f.write(struct.pack("<I", len(js)) + b"JSON" + js)
    f.write(struct.pack("<I", len(binc)) + b"BIN\x00" + bytes(binc))
print("wrote", dst, total)

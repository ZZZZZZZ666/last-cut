"""Prepares the repo's glb models for Unreal's glTF importer (run with a normal Python 3 + Pillow).

1. Furniture (Poly Haven) uses EXT_texture_webp, which Unreal cannot read: images are re-encoded as PNG.
2. The Rocketbox idle clips are bone-only files; Unreal only imports a skeletal clip alongside a skinned mesh,
   so each clip is merged into a copy of the mesh it plays on (bones matched by name).

Output: unreal/SourceArt/Furniture/*.glb and unreal/SourceArt/People/{f14,m07}_idle.glb.
"""
import io
import json
import pathlib
import struct
import sys

from PIL import Image

UNREAL = pathlib.Path(__file__).resolve().parents[1]
ASSETS = UNREAL.parent / "dist" / "assets"


def read_glb(path):
    data = path.read_bytes()
    magic, _version, _length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, f"{path} is not a glb"
    off, doc, binary = 12, None, b""
    while off < len(data):
        length, kind = struct.unpack_from("<II", data, off)
        chunk = data[off + 8: off + 8 + length]
        if kind == 0x4E4F534A:
            doc = json.loads(chunk)
        elif kind == 0x004E4942:
            binary = chunk
        off += 8 + length
    return doc, binary


def view_bytes(doc, binary, index):
    v = doc["bufferViews"][index]
    start = v.get("byteOffset", 0)
    return binary[start: start + v["byteLength"]]


def write_glb(path, doc, views):
    """views: list of bytes, one per bufferView in doc order (all in buffer 0)."""
    out = bytearray()
    for i, b in enumerate(views):
        while len(out) % 4:
            out.append(0)
        v = doc["bufferViews"][i]
        v["buffer"] = 0
        v["byteOffset"] = len(out)
        v["byteLength"] = len(b)
        out += b
    while len(out) % 4:
        out.append(0)
    doc["buffers"] = [{"byteLength": len(out)}]
    js = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    js += b" " * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack("<II", len(out), 0x004E4942))
        f.write(out)


def strip_webp(src, dst):
    doc, binary = read_glb(src)
    views = [view_bytes(doc, binary, i) for i in range(len(doc.get("bufferViews", [])))]
    converted = set()
    for tex in doc.get("textures", []):
        ext = tex.get("extensions", {}).pop("EXT_texture_webp", None)
        if ext is None:
            continue
        if not tex["extensions"]:
            del tex["extensions"]
        tex["source"] = ext["source"]
        converted.add(ext["source"])
    for idx in converted:
        img = doc["images"][idx]
        if img.get("mimeType") != "image/webp":
            continue
        pic = Image.open(io.BytesIO(views[img["bufferView"]]))
        buf = io.BytesIO()
        pic.save(buf, "PNG", optimize=True)
        views[img["bufferView"]] = buf.getvalue()
        img["mimeType"] = "image/png"
    for key in ("extensionsUsed", "extensionsRequired"):
        if key in doc:
            doc[key] = [e for e in doc[key] if e != "EXT_texture_webp"]
            if not doc[key]:
                del doc[key]
    write_glb(dst, doc, views)
    return len(converted)


def merge_clip(mesh_path, clip_path, dst):
    doc, binary = read_glb(mesh_path)
    clip, clip_bin = read_glb(clip_path)
    views = [view_bytes(doc, binary, i) for i in range(len(doc.get("bufferViews", [])))]
    by_name = {n.get("name"): i for i, n in enumerate(doc["nodes"])}
    view_map, acc_map = {}, {}

    def copy_accessor(a):
        if a in acc_map:
            return acc_map[a]
        acc = dict(clip["accessors"][a])
        bv = acc["bufferView"]
        if bv not in view_map:
            src_view = dict(clip["bufferViews"][bv])
            doc["bufferViews"].append(src_view)
            views.append(view_bytes(clip, clip_bin, bv))
            view_map[bv] = len(doc["bufferViews"]) - 1
        acc["bufferView"] = view_map[bv]
        doc["accessors"].append(acc)
        acc_map[a] = len(doc["accessors"]) - 1
        return acc_map[a]

    kept = dropped = 0
    doc["animations"] = []
    for anim in clip.get("animations", []):
        samplers, sampler_map, channels = [], {}, []
        for ch in anim["channels"]:
            name = clip["nodes"][ch["target"]["node"]].get("name")
            if name not in by_name:
                dropped += 1
                continue
            s = ch["sampler"]
            if s not in sampler_map:
                src = anim["samplers"][s]
                samplers.append({"input": copy_accessor(src["input"]), "output": copy_accessor(src["output"]),
                                 "interpolation": src.get("interpolation", "LINEAR")})
                sampler_map[s] = len(samplers) - 1
            channels.append({"sampler": sampler_map[s], "target": {"node": by_name[name], "path": ch["target"]["path"]}})
            kept += 1
        doc["animations"].append({"name": "Idle", "samplers": samplers, "channels": channels})
    write_glb(dst, doc, views)
    return kept, dropped


def main():
    out = UNREAL / "SourceArt"
    for f in sorted((ASSETS / "furniture").glob("*.glb")):
        n = strip_webp(f, out / "Furniture" / f.name)
        print(f"furniture {f.name}: {n} images re-encoded")
    for mesh, clip in (("f14", "f_idle_breathe_01"), ("m07", "m_idle_breathe_01")):
        kept, dropped = merge_clip(ASSETS / "people" / f"{mesh}.glb", ASSETS / "people" / f"{clip}.glb", out / "People" / f"{mesh}_idle.glb")
        print(f"people {mesh}+{clip}: {kept} channels kept, {dropped} without a matching bone")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""手機用的小圖（B-64 載入高峰）：把 3D 學院的大圖先縮好，手機、平板、低畫質直接下載小圖，不用先解開大圖再縮。
尺寸和原本在手機上縮的一樣：材質圖 512×512、角色 1024、世界樹島模型內的貼圖 1024／512。
新增或更換材質圖、角色貼圖、世界樹島模型後重跑：python3 tools/small/make.py
沒有在清單裡的檔案會照舊載原圖。輸出：各資料夾的 s/ 與 world/js/world-small.js
"""
import glob, io, json, os, struct
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(R)
names = []
def fit(im, w, h):
    return im.resize((w, h), Image.LANCZOS)
def put(src, dst, w, h):
    im = Image.open(src); os.makedirs(os.path.dirname(dst), exist_ok=True); png = src.endswith(".png")
    im = im.convert("RGBA" if png and "A" in im.getbands() else "RGB") if im.mode != "L" else im
    im = fit(im, w, h); im.save(dst, **({"optimize": True} if png else {"quality": 90, "subsampling": 0}))
for f in sorted(glob.glob("world/tex/cc0/*.jpg") + glob.glob("world/tex/hall/*.jpg")):
    if max(Image.open(f).size) <= 512 or "_2k" in f: continue
    k = f[len("world/"):]; put(f, "world/tex/s/" + k[4:], 512, 512); names.append(k)
for f in sorted(glob.glob("character/models/*.jpg") + glob.glob("character/models/*.png")):
    w, h = Image.open(f).size
    if max(w, h) <= 1024: continue
    s = 1024 / max(w, h); k = f[len("character/"):]; put(f, "character/models/s/" + k[7:], round(w * s), round(h * s)); names.append(k)
for f in sorted(glob.glob("world/models/plants/conifer-*.webp")):        # 松柏圖集：逐通道縮，透明處的顏色才不會變黑
    k = f[len("world/"):]; im = Image.open(f); d = "world/models/s/" + k[7:]; os.makedirs(os.path.dirname(d), exist_ok=True)
    Image.merge(im.mode, [c.resize((512, 512), Image.LANCZOS) for c in im.split()]).save(d, quality=88, method=6, **({"exact": True} if im.mode == "RGBA" else {})); names.append(k)
def glb(src, dst):
    b = open(src, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
    role = {}
    for m in j["materials"]:
        p = m.get("pbrMetallicRoughness", {}); q = lambda t: j["textures"][t["index"]]["source"]
        for t, z in ((p.get("baseColorTexture"), 1024), (m.get("emissiveTexture"), 1024), (p.get("metallicRoughnessTexture"), 512), (m.get("normalTexture"), 512), (m.get("occlusionTexture"), 512)):
            if t: role[q(t)] = max(role.get(q(t), 0), z)
    new = {}
    for i, im in enumerate(j["images"]):
        v = j["bufferViews"][im["bufferView"]]; a = Image.open(io.BytesIO(B[v.get("byteOffset", 0):][:v["byteLength"]])); z = role.get(i, 1024)
        if max(a.size) <= z: continue
        o = io.BytesIO(); a = a.convert("RGB").resize((z, z), Image.LANCZOS); a.save(o, "JPEG", quality=92, subsampling=0); new[im["bufferView"]] = o.getvalue(); im["mimeType"] = "image/jpeg"
    out = bytearray()
    for i, v in enumerate(j["bufferViews"]):
        d = new.get(i) or B[v.get("byteOffset", 0):][:v["byteLength"]]
        while len(out) % 4: out.append(0)
        v["byteOffset"] = len(out); v["byteLength"] = len(d); out += d
    while len(out) % 4: out.append(0)
    j["buffers"][0]["byteLength"] = len(out); J = json.dumps(j, separators=(",", ":")).encode(); J += b" " * (-len(J) % 4)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, "wb").write(struct.pack("<III", 0x46546C67, 2, 28 + len(J) + len(out)) + struct.pack("<II", len(J), 0x4E4F534A) + J + struct.pack("<II", len(out), 0x004E4942) + out)
    print(src, len(b), "->", os.path.getsize(dst), {i: role.get(i) for i in range(len(j["images"]))})
glb("world/models/world_tree_isle.glb", "world/models/s/world_tree_isle.glb"); names.append("models/world_tree_isle.glb")
open("world/js/world-small.js", "w", encoding="utf-8").write("""/* 由 tools/small/make.py 產生，不要手改。手機、平板、低畫質：改載已縮好的小圖（尺寸同原本在手機上縮的結果），避免載入時解開一堆大圖。?sm=0 關閉 */
(function (w) {
  "use strict";
  var L = {}; "%s".split(" ").forEach(function (k) { L[k] = 1; });
  /** 有小圖就換成小圖的網址（…/tex/cc0/a.jpg → …/tex/s/cc0/a.jpg），沒有就原樣傳回 */
  (w.MFWorld = w.MFWorld || {}).smallUrl = function (u) {
    if (typeof u !== "string" || u.length > 400 || /^(data|blob):/.test(u.slice(0, 5))) return u;                  // 模型內嵌資料是幾百萬字的字串：Safari 逐字比對要幾十秒（B-64）
    var q = String(u), p; do { p = q; q = q.replace(/[^\\/.]+\\/\\.\\.\\//, ""); } while (q !== p);
    var m = /^(.*?)((tex|models)\\/([^?#]+))(.*)$/.exec(q); return m && L[m[2]] ? m[1] + m[3] + "/s/" + m[4] + m[5] : u;
  };
})(window);
""" % " ".join(names))
print(len(names), "files")

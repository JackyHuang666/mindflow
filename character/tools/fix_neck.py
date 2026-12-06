"""
修補 Tripo 角色模型的下巴與脖子（新角色模型加入時執行一次）
  python3 fix_neck.py ../models/新角色.gltf.json
做兩件事：
  1. 權重：Spine2 → Neck → Head 沿脖子平滑過渡（頭往後仰、轉頭時下巴不會被扯開）
  2. 貼圖：下巴底面、脖子前面原本被 AI 塗成衣服或陰影的顏色 → 補成臉部皮膚色
需要：numpy、Pillow
"""
import sys, json, base64, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from neckfix import Model, band_weights, top4, skin_mask, paint
from gltfmesh import load

def main(path, below=0.04, above=0.07, rad=0.10):
    m = Model(path); d, buf, acc = load(path); UV = acc(m.A['TEXCOORD_0']); N = acc(m.A['NORMAL'])
    W, f = band_weights(m, below=below, above=above, rad=rad); idx, w = top4(W)
    o = np.argsort(-w, 1); idx = np.take_along_axis(idx, o, 1); w = np.take_along_axis(w, o, 1); w[w < 1e-4] = 0; w /= w.sum(1, keepdims=True)
    b = bytearray(buf)
    for key, arr, dt in [('JOINTS_0', idx, np.uint16), ('WEIGHTS_0', w, np.float32)]:
        a = d['accessors'][m.A[key]]; bv = d['bufferViews'][a['bufferView']]; off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.ascontiguousarray(arr, dtype=dt).tobytes(); b[off:off + len(raw)] = raw
    d['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(bytes(b)).decode()
    tex = [i['uri'].split('?')[0] for i in d['images'] if 'basecolor' in i['uri']][0]
    tp = os.path.join(os.path.dirname(path), tex); img = np.asarray(Image.open(tp).convert('RGB')); H, Wd = img.shape[:2]
    rel = m.P - m.jp['Neck']
    face = (rel @ m.fwd > 0.1) & (np.abs(rel @ m.side) < 0.04) & (m.P[:, 1] > m.jp['Head'][1] + 0.06) & (m.P[:, 1] < m.jp['Head'][1] + 0.12)
    skin = np.median(img[np.clip((UV[face, 1] * H).astype(int), 0, H - 1), np.clip((UV[face, 0] * Wd).astype(int), 0, Wd - 1)], 0) * 0.95
    out, nt = paint(img, UV, m.I, skin_mask(m, N), skin)
    Image.fromarray(out).save(tp, quality=92)
    json.dump(d, open(path, 'w'), separators=(',', ':'))
    print(path, '權重調整', int((f > 0.01).sum()), '個頂點；補色', nt, '個三角形；皮膚色', skin.round())

if __name__ == '__main__':
    main(sys.argv[1])

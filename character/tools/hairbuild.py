# -*- coding: utf-8 -*-
"""換髮型資料產生器（離線，不在網站執行）。
輸入：髮型設計.glb（男 4 款、女 4 款，各 6 色）
輸出：character/models/hair/hair_m.json、hair_f.json（髮型網格，已轉成角色座標：面向 +X）
      character/models/hair/<model>_hair.json（每個角色模型要藏起來的原本頭髮頂點 + 髮型位移）
用法：python3 hairbuild.py 髮型設計.glb
"""
import sys, json, struct, base64, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from neckfix import Model
from gltfmesh import load

MD = os.path.join(os.path.dirname(__file__), '..', 'models') + '/'
OUT = MD + 'hair/'
STYLES = {'f': [('女髮型', 372, '馬尾'), ('女髮型', 270, '瀏海鮑伯'), ('女髮型', 367, '雙丸子'), ('女髮型', 356, '側邊低丸子')],
          'm': [('男髮型', 196, '側分油頭'), ('男髮型', 306, '尖刺短髮'), ('男髮型', 104, '俐落短髮'), ('髮型', 427, '波浪中長髮')]}
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

def read_glb(path):
    f = open(path, 'rb').read()
    l = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + l]); bo = 20 + l
    bl = struct.unpack('<I', f[bo:bo + 4])[0]; B = f[bo + 8:bo + 8 + bl]
    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = a['count']
        c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dt = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
        return np.frombuffer(B, dt, n * c, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(n, c)
    out = []
    for n in j['nodes']:
        p = j['meshes'][n['mesh']]['primitives'][0]
        out.append(dict(name=n['name'], mat=p['material'], P=acc(p['attributes']['POSITION']).astype(float),
                        N=acc(p['attributes']['NORMAL']).astype(float), I=acc(p['indices']).reshape(-1, 3).astype(int),
                        r=n.get('rotation'), tx=n['translation'][0]))
    return j, out

def quat(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])

def export_styles(glb):
    j, H = read_glb(glb)
    # 顏色：依欄位（x 座標）排序；注意檔案裡「男髮型.018」材質誤用藍色，依位置視為第 6 欄（青色）
    cols = {0: 0, 1: 1, -1: 2, 2: 3, -2: 4, -3: 5}
    mats = j['materials']
    lin = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    colors = []
    for ci in range(6):
        m = [h for h in H if cols[int(round(h['tx']))] == ci][0]
        f = np.array(mats[m['mat']]['pbrMetallicRoughness']['baseColorFactor'][:3])
        if ci == 5 and m['mat'] == 4: f = np.array(mats[5]['pbrMetallicRoughness']['baseColorFactor'][:3])
        colors.append('%02x%02x%02x' % tuple((np.clip(lin(f), 0, 1) * 255 + .5).astype(int)))
    # 青色材質（5）取自 .004
    colors[5] = '%02x%02x%02x' % tuple((np.clip(lin(np.array(mats[5]['pbrMetallicRoughness']['baseColorFactor'][:3])), 0, 1) * 255 + .5).astype(int))
    a = np.radians(90); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])   # 髮型的前方 +Z → 角色前方 +X
    for g, lst in STYLES.items():
        styles = []
        for pre, nv, zh in lst:
            h = [x for x in H if x['name'].startswith(pre) and len(x['P']) == nv][0]
            P, N = h['P'], h['N']
            if h['r']: Q = quat(h['r']); P = P @ Q.T; N = N @ Q.T
            P = P @ R.T; N = N @ R.T
            styles.append({'zh': zh, 'p': b64(P.astype('<f4')), 'n': b64(N.astype('<f4')), 'i': b64(h['I'].reshape(-1).astype('<u2')), 'nv': nv, 'ni': int(h['I'].size)})
        json.dump({'colors': colors, 'styles': styles}, open(OUT + 'hair_%s.json' % g, 'w'), ensure_ascii=False)
    print('colors', colors)

def hair_mask(model_file, tex_file):
    m = Model(MD + model_file); d, buf, acc = load(MD + model_file); UV = acc(m.A['TEXCOORD_0'])
    A = np.asarray(Image.open(MD + tex_file).convert('RGB')).astype(int); H, W = A.shape[:2]
    c = A[np.clip((UV[:, 1] * H).astype(int), 0, H - 1), np.clip((UV[:, 0] * W).astype(int), 0, W - 1)]
    R, G, B = c[:, 0], c[:, 1], c[:, 2]
    hair = (R < 175) & (R > G + 8) & (G > B + 3) & ~((R > 150) & (G > 100))
    wH = m.Wf[:, m.jn.index('Head')]; nk = m.Wf[:, m.jn.index('Neck')]
    hj = m.jp['Head']; top = m.P[:, 1].max()
    # 臉部五官區（眼、眉、嘴）不算頭髮：臉前方、眉毛以下
    face = (m.P[:, 0] > hj[0] + 0.03) & (m.P[:, 1] < top - 0.113) & (np.abs(m.P[:, 2]) < 0.145)
    cand = hair & ((wH + nk) > 0.3) & (m.P[:, 1] > m.jp['Neck'][1] - 0.02) & ~face
    return m, np.nonzero(cand)[0].astype('<u4'), hj, top

def export_masks():
    for name, mf, tex, off_dx in [('boy', 'boy.gltf.json', 'boy_basecolor.jpg', 0), ('girl', 'girl.gltf.json', 'girl_basecolor.jpg', 0),
                                  ('earth_boy', 'earth_boy.gltf.json', 'earth_boy_basecolor.jpg', 0), ('earth_girl', 'earth_girl.gltf.json', 'earth_girl_basecolor.jpg', 0)]:
        m, idx, hj, top = hair_mask(mf, tex)
        fem = name.endswith('girl')
        off = [round(float(hj[0] - 0.02 - (0.012 if fem else 0)), 4), round(float(top - 0.163 + (0.022 if fem else 0)), 4), 0.0]     # 髮型原點在頭中心；高度對齊頭頂
        json.dump({'n': int(len(m.P)), 'idx': b64(idx), 'cnt': int(len(idx)), 'off': off}, open(OUT + name + '_hair.json', 'w'))
        print(name, 'verts', len(m.P), 'hair', len(idx), 'off', off)

if __name__ == '__main__':
    export_styles(sys.argv[1]); export_masks()

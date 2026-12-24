# -*- coding: utf-8 -*-
"""換髮型資料產生器（離線，不在網站執行）。
輸入：髮型設計.glb（男 4 款、女 4 款，各 6 色）
輸出：character/models/hair/hair_m.json、hair_f.json（髮型網格，已轉成角色座標：面向 +X）
      character/models/hair/<model>_hair.json（每個角色模型：原本頭髮收成頭皮的新頂點、染色範圍）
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
# 擺放（相對頭顱中心，單位＝身高）：縮放 x、y、z，位移 x、y，往後仰幾度
FIT = {'馬尾': (.97, 1, .98, -.055, .048, 12), '瀏海鮑伯': (.97, 1, .97, -.05, .03, 5), '雙丸子': (1.08, 1.05, 1.05, -.012, .055, 5), '側邊低丸子': (.98, 1, 1, -.043, .026, 4),
       '側分油頭': (1, 1, 1, -.03, .06, 4), '尖刺短髮': (1, 1, 1, -.03, .065, 5), '俐落短髮': (1.02, 1, 1, -.005, .055, 0), '波浪中長髮': (1, 1, .97, -.033, .028, 2)}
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
            fx, fy, fz, dx, dy, pt = FIT[zh]; t = np.radians(pt); Z = np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]])
            P = (P * [fx, fy, fz]) @ Z.T + [dx, dy, 0]; N = N @ Z.T
            styles.append({'zh': zh, 'p': b64(P.astype('<f4')), 'n': b64(N.astype('<f4')), 'i': b64(h['I'].reshape(-1).astype('<u2')), 'nv': nv, 'ni': int(h['I'].size)})
        json.dump({'colors': colors, 'styles': styles}, open(OUT + 'hair_%s.json' % g, 'w'), ensure_ascii=False)
    print('colors', colors)

# 頭顱橢球（臉部皮膚擬合後微調）：中心 x、y，半徑 x、y、z；neck：脖子中心 x、半徑、最低高度
SKULL = {'boy': (.055, .803, .140, .149, .128), 'girl': (.060, .806, .143, .149, .130),
         'earth_boy': (.019, .797, .129, .147, .123), 'earth_girl': (.030, .806, .127, .150, .126)}
FACE_TOP = {'boy': .885, 'girl': .885, 'earth_boy': .885, 'earth_girl': .895}

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def scalp(name):
    """原本的頭髮不挖掉，改成「收」到頭顱表面（染成新髮色）；垂在脖子旁的髮尾收到脖子上（染成膚色）"""
    m = Model(MD + name + '.gltf.json'); d, buf, acc = load(MD + name + '.gltf.json'); UV = acc(m.A['TEXCOORD_0'])
    A = np.asarray(Image.open(MD + name + '_basecolor.jpg').convert('RGB')).astype(int); H, W = A.shape[:2]
    c = A[np.clip((UV[:, 1] * H).astype(int), 0, H - 1), np.clip((UV[:, 0] * W).astype(int), 0, W - 1)]
    R, G, B = c.T; P = m.P.astype(float); I = m.I.reshape(-1, 3); x, y, z = P.T
    hn = m.Wf[:, m.jn.index('Head')] + m.Wf[:, m.jn.index('Neck')]
    cx, cy, rx, ry, rz = SKULL[name]
    q = np.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + (z / rz) ** 2)
    brown = (R < 172) & (R > G + 6) & (G > B)
    face = (x > cx + .035) & (y < FACE_TOP[name]) & (np.abs(z) < .112)
    ear = (np.abs(z) > .118) & (y < cy + .05) & (R > 165)
    _, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); w = w.ravel(); n = w.max() + 1; T = w[I]
    anyw = lambda f: np.bincount(w, f.astype(float), n)[w] > 0
    region = hn > .3
    if name == 'girl': region = (y > .62) & ~((np.hypot(x + .125, y - .705) < .097) | ((x < -.03) & (y < .70)))
    if name == 'earth_girl': region = y > .60
    cand = anyw(brown & region & ~face & ~ear)
    cand |= anyw((y > cy + .06) & (q > 1.03) & ~face & (hn > .3)) | anyw(y > FACE_TOP[name] + .035)
    # 只留和頭頂相連的一整片
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
    k = cand[I].all(1); e = T[k]
    g = sp.coo_matrix((np.ones(len(e) * 3), (e.ravel(), np.roll(e, 1, 1).ravel())), (n, n))
    lab = connected_components(g, False)[1][w]; cand &= lab == lab[np.argmax(y)]
    # 收到頭顱／脖子
    Q = P.copy(); D = np.stack([(x - cx), (y - cy), z], 1); r = np.maximum(q, 1e-6)
    sk = np.array([cx, cy, 0]) + D / r[:, None] * .985
    low = cy - ry * .62                                                   # 這個高度以下：髮尾 → 脖子
    nk = m.jp['Neck']; ax = nk[0] + .004; a = np.arctan2(z, x - ax)
    ny = np.clip(y, nk[1] + .02, low); nr = .052
    ne = np.stack([ax + np.cos(a) * nr, ny, np.sin(a) * nr], 1)
    t = ss(low + .01, low - .03, y)[:, None]
    tg = np.where(q[:, None] < 1.0, P, sk) * (1 - t) + ne * t
    Q[cand] = tg[cand]
    skin = np.where(cand, ss(cy - ry * .42, cy - ry * .55, Q[:, 1]), 0)
    # 髮際線外兩圈：只把貼圖上的棕色染成新髮色（眉眼除外）
    tint = np.where(cand, 1., 0.); rg = cand.copy()
    for _ in range(3): 
        f = np.zeros(n, bool); f[T[rg[I].any(1)].ravel()] = True; rg = f[w]
    brow = (x > cx + .05) & (y < FACE_TOP[name] - .02) & (np.abs(z) < .1)
    tint[rg & ~cand & ~brow & region & (hn > .5) & (y > cy - .10)] = .4
    # 拉太長的三角形（頭髮和背包、衣服相連處）不畫
    L = lambda V: np.stack([np.linalg.norm(V[I[:, i]] - V[I[:, (i + 1) % 3]], axis=1) for i in range(3)], 1).max(1)
    mix = cand[I].any(1) & ~cand[I].all(1); l0, l1 = L(P), L(Q)
    other = ~cand & (~region | (y < cy - .10)) & ~((R > 165) & (R > G + 25))          # 背包、衣服
    drop = np.nonzero((mix & (l1 > .045) & (l1 > 2.2 * l0)) | (mix & other[I].any(1) & name.endswith('girl')))[0]
    # 新法線
    N = np.zeros((n, 3)); fn = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]])
    for i in range(3): np.add.at(N, T[:, i], fn)
    N = (N / np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None])[w]
    idx = np.nonzero(cand)[0]; ti = np.nonzero(tint > 0)[0]
    sc = np.median(c[(R > 165) & (R > G + 25) & (hn > .8)], 0) / 255
    out = {'n': len(P), 'idx': b64(idx.astype('<u4')), 'pos': b64(np.round(Q[idx] * 30000).astype('<i2')), 'nor': b64(np.round(N[idx] * 32000).astype('<i2')),
           'ti': b64(ti.astype('<u4')), 'tv': b64(np.round(tint[ti] * 255).astype('u1')), 'sv': b64(np.round(skin[ti] * 255).astype('u1')),
           'drop': b64(drop.astype('<u4')), 'skin': [round(float(v), 3) for v in sc], 'c': [cx, cy], 'r': [rx, ry, rz]}
    json.dump(out, open(OUT + name + '_hair.json', 'w')); print(name, 'hair', len(idx), 'tint', len(ti), 'drop', len(drop), 'skin', out['skin'])

if __name__ == '__main__':
    export_styles(sys.argv[1])
    for n in SKULL: scalp(n)

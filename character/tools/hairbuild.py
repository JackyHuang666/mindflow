# -*- coding: utf-8 -*-
"""換髮型資料產生器（離線，不在網站執行）。
  hairsculpt.py  照參考圖雕塑八款髮型（以頭顱為單位球）
  輸出 character/models/hair/hair_m1～4.json、hair_f1～4.json（每款髮型網格、髮色，選到才下載）
       character/models/hair/<model>_hair.json（每個角色模型：原本頭髮收成頭皮的新頂點、染色範圍、頭顱中心與半徑）
用法：python3 hairbuild.py（只重算角色頭皮：--mask）
"""
import sys, json, struct, base64, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from neckfix import Model
from gltfmesh import load

MD = os.path.join(os.path.dirname(__file__), '..', 'models') + '/'
OUT = MD + 'hair/'
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
ORDER = {'f': ['馬尾', '瀏海鮑伯', '雙丸子', '側邊低丸子'], 'm': ['側分油頭', '尖刺短髮', '俐落短髮', '波浪中長髮']}
# 髮色：青綠、橘紅、紫、黑、藍、淺青（使用者檔案的六色，降飽和）＋原棕（參考圖的顏色）
COLORS = ['2f7d66', 'c65d33', 'a566b8', '2e2826', '4a86c2', '8fc7cc', '8d6c56']

def export_styles():
    import hairsculpt as hs; os.makedirs(OUT, exist_ok=True)
    for g, lst in ORDER.items():
        styles = []
        for zh in lst:
            P, N, F, A, f = hs.build(zh)
            styles.append({'zh': zh, 'p': b64(np.round(P * 12000).astype('<i2')), 'n': b64(np.round(N * 127).astype('i1')), 'i': b64(F.reshape(-1).astype('<u2')),
                           'a': b64(np.round(np.stack([A, f], 1) * 255).astype('u1'))})
            styles[-1]['fade'] = float(np.round(f.max(), 2)); styles[-1]['colors'] = COLORS
            json.dump(styles[-1], open(OUT + 'hair_%s%d.json' % (g, len(styles)), 'w'), ensure_ascii=False); print(zh, 'verts', len(P), 'tris', len(F))

# 頭顱橢球（臉部皮膚擬合後微調）：中心 x、y，半徑 x、y、z；neck：脖子中心 x、半徑、最低高度
SKULL = {'boy': (.055, .803, .140, .149, .128), 'girl': (.060, .806, .143, .149, .130),
         'earth_boy': (.019, .797, .129, .147, .123), 'earth_girl': (.030, .806, .127, .150, .126)}
FACE_TOP = {'boy': .885, 'girl': .885, 'earth_boy': .885, 'earth_girl': .895}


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
    bump = anyw((x > cx + .02) & (hn > .5) & (y > FACE_TOP[name] - .004) & (q > 1.0)) & ~cand
    lump = anyw((x > cx + .02) & (y > .852) & (hn > .5) & (q > np.where(np.abs(z) > .088, 1.05, 1.085))) & ~cand & ~bump; Q[lump] = sk[lump]      # 額頭上被舊瀏海撐起的突起 → 壓平
    Q[bump] = sk[bump]
    skin = np.where(cand & name.endswith('girl'), ss(cy - ry * .42, cy - ry * .55, Q[:, 1]), 0)
    skin[cand & (x > cx + .05) & (np.abs(z) < .095) & (Q[:, 1] < .932)] = 1             # 額頭保持膚色，髮際線交給新髮型
    # 髮際線外兩圈：只把貼圖上的棕色染成新髮色（眉眼除外）
    tint = np.where(cand, 1., 0.); rg = cand.copy()
    for _ in range(3): 
        f = np.zeros(n, bool); f[T[rg[I].any(1)].ravel()] = True; rg = f[w]
    brow = (x > cx + .05) & (y < .874) & (np.abs(z) < .1)
    tint[rg & ~cand & ~brow & (region & (hn > .5) & (y > cy - .10) if name.endswith('girl') else (hn > .15) & (y > cy - .19) & (x < cx))] = .45
    tint[rg & ~cand & ~brow & region & (hn > .5) & (y > cy - .10)] = .45
    fore = (anyw((x > cx + .05) & (y >= .874) & (np.abs(z) < .1)) & rg & ~cand) | bump           # 額頭上殘留的瀏海深色線 → 膚色
    if name == 'earth_girl':
        oc = ~cand & (y < cy - .10) & ~((R > 165) & (R > G + 25)); f = np.zeros(n, bool); f[T[oc[I].any(1)].ravel()] = True
        f2 = np.zeros(n, bool); f2[T[f[w][I].any(1)].ravel()] = True; skin[cand & (f2[w] & (y < cy - .09) | f[w])] = -1
    tint[fore] = 1; skin[fore] = 1
    if name == 'girl':                                                    # 原本被長髮蓋住、皺皺的臉頰和下顎：撫平並染膚色
        rg = cand.copy()
        for _ in range(4):
            f = np.zeros(n, bool); f[T[rg[I].any(1)].ravel()] = True; rg = f[w]
        fix = anyw(rg & ~cand & (y < cy - .015) & (y > cy - ry * 1.05) & (hn > .5) & (np.abs(z) > .045) & (np.abs(z) < .125) & (x > cx - .06)) & ~cand
        U = np.zeros((n, 3)); U[w] = Q; fw = np.zeros(n, bool); fw[w[fix]] = True
        ij = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); ij = np.vstack([ij, ij[:, ::-1]])
        for _ in range(25):
            S = np.zeros((n, 3)); np.add.at(S, ij[:, 0], U[ij[:, 1]]); c0 = np.bincount(ij[:, 0], minlength=n)[:, None]; U[fw] = (S / np.maximum(c0, 1))[fw]
        Q[fix] = U[w][fix]; tint[fix] = 1; skin[fix] = 1; moved = cand | fix
    else: moved = cand
    # 拉太長的三角形（頭髮和背包、衣服相連處）不畫
    L = lambda V: np.stack([np.linalg.norm(V[I[:, i]] - V[I[:, (i + 1) % 3]], axis=1) for i in range(3)], 1).max(1)
    mix = cand[I].any(1) & ~cand[I].all(1); l0, l1 = L(P), L(Q)
    other = ~cand & (~region | (y < cy - .10)) & ~((R > 165) & (R > G + 25))          # 背包、衣服
    drop = np.nonzero(mix & name.endswith('girl') & (((l1 > .045) & (l1 > 2.2 * l0)) | other[I].any(1) if name == 'girl' else (l1 > .085) & (l1 > 2.2 * l0)))[0]
    # 新法線
    N = np.zeros((n, 3)); fn = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]])
    for i in range(3): np.add.at(N, T[:, i], fn)
    N = (N / np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None])[w]
    moved = moved | fore | lump; E = (Q - [cx, cy, 0]) / np.array([rx, ry, rz]) ** 2; E /= np.linalg.norm(E, axis=1)[:, None]
    e = (cand & (Q[:, 1] > cy - ry * .4)) | fore; N[e] = E[e]                # 頭皮、額頭用橢球法線：舊頭髮摺進來的皺褶不會有陰影線
    idx = np.nonzero(moved)[0]; ti = np.nonzero(tint > 0)[0]
    sc = np.median(c[(R > 165) & (R > G + 25) & (hn > .8)], 0) / 255
    cl = np.nonzero((x < -.05) & (np.abs(z) < .05) & (y > .35) & (y < .5) & (G > R + 12))[0]    # 斗篷素色處的貼圖座標（衣領補色用）
    cuv = [round(float(v), 4) for v in UV[cl[len(cl) // 2]]] if len(cl) else [0, 0]
    out = {'cuv': cuv, 'n': len(P), 'idx': b64(idx.astype('<u4')), 'pos': b64(np.round(Q[idx] * 30000).astype('<i2')), 'nor': b64(np.round(N[idx] * 32000).astype('<i2')),
           'ti': b64(ti.astype('<u4')), 'tv': b64(np.round(tint[ti] * 255).astype('u1')), 'sv': b64(np.round(skin[ti] * 127).astype('i1')),
           'drop': b64(drop.astype('<u4')), 'skin': [round(float(v), 3) for v in sc], 'c': [cx, cy], 'r': [rx, ry, rz]}
    json.dump(out, open(OUT + name + '_hair.json', 'w')); print(name, 'hair', len(idx), 'tint', len(ti), 'drop', len(drop), 'skin', out['skin'])

if __name__ == '__main__':
    if '--mask' not in sys.argv: export_styles()
    for n in SKULL: scalp(n)

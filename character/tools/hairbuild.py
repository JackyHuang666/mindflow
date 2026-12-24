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

# ---------- 質感：細分圓滑、髮尾厚度、髮流、陰影 ----------
def weld(P, I):
    u, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); T = w.ravel()[I]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    return u.astype(float), T

def vnormals(P, T):
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, T[:, i], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]

def edges(T):
    d = {}
    for f, t in enumerate(T):
        for i in range(3):
            x, y, o = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; d.setdefault((min(x, y), max(x, y)), []).append((o, x, y))
    return d

def lip(P, T, depth):
    """開口邊緣往內多長一圈，髮尾看起來有厚度（不像紙片）"""
    N = vnormals(P, T); E = edges(T); bd = [v[0] for v in E.values() if len(v) == 1]
    vs = sorted({x for _, x, y in bd} | {y for _, x, y in bd}); k = {v: len(P) + i for i, v in enumerate(vs)}
    P2 = np.vstack([P, P[vs] - N[vs] * depth]); add = []
    for _, x, y in bd: add += [[y, x, k[x]], [y, k[x], k[y]]]
    return P2, np.vstack([T, np.array(add)])

def loop_matrix(T, n):
    """Loop 細分一次：回傳（新頂點＝矩陣 × 舊頂點, 新三角形）"""
    import scipy.sparse as sp
    E = edges(T); r, c, v = [], [], []; mid = {}; nb = {}; bnb = {}
    for j, (e, fs) in enumerate(E.items()):
        k = n + j; mid[e] = k; x, y = e
        nb.setdefault(x, []).append(y); nb.setdefault(y, []).append(x)
        if len(fs) == 2: w = [(x, .375), (y, .375), (fs[0][0], .125), (fs[1][0], .125)]
        else: w = [(x, .5), (y, .5)]; bnb.setdefault(x, []).append(y); bnb.setdefault(y, []).append(x)
        for a, q in w: r.append(k); c.append(a); v.append(q)
    for i in range(n):
        if i in bnb:
            m = bnb[i]; w = [(i, .75)] + [(q, .25 / len(m)) for q in m]
        elif i in nb:
            m = nb[i]; k = len(m); be = 3 / 16 if k == 3 else 3 / (8 * k); w = [(i, 1 - k * be)] + [(q, be) for q in m]
        else: w = [(i, 1)]
        for a, q in w: r.append(i); c.append(a); v.append(q)
    g = lambda x, y: mid[(min(x, y), max(x, y))]; F = []
    for x, y, z in T: p, q, s = g(x, y), g(y, z), g(z, x); F += [[x, p, s], [p, y, q], [s, q, z], [p, q, s]]
    return sp.csr_matrix((v, (r, c)), (n + len(E), n)), np.array(F)

def smooth(P, T, keep=.75, it=4):
    n = len(P); M1, T1 = loop_matrix(T, n); M2, T2 = loop_matrix(T1, M1.shape[0]); M = M2 @ M1
    C = P.copy()
    for _ in range(it): C += keep * (P - (M @ C)[:n])      # 補償細分造成的內縮，保留原本的輪廓
    return M @ C, T2

def ao(P, N, T0, P0, rad):
    """每個頂點往外打 40 條光線，被頭髮或頭擋住越多越暗"""
    rng = np.random.RandomState(3); D = rng.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
    A, e1, e2 = P0[T0[:, 0]], P0[T0[:, 1]] - P0[T0[:, 0]], P0[T0[:, 2]] - P0[T0[:, 0]]; occ = np.zeros(len(P)); tot = np.zeros(len(P))
    R = np.array(rad)
    for d in D:
        s = np.where(N @ d >= 0, 1, -1); O = P + N * .006
        hit = np.zeros(len(P), bool)
        for sg in (1, -1):
            m = s == sg; o = O[m]; dd = d * sg; h = np.cross(dd, e2); det = (e1 * h).sum(1); ok = np.abs(det) > 1e-10; f = 1 / np.where(ok, det, 1)
            q = o[:, None] - A[None]; u = (q * h).sum(2) * f; c = np.cross(q, e1[None]); v = (c @ dd) * f; t = (c * e2[None]).sum(2) * f
            x = (ok & (u > 0) & (v > 0) & (u + v < 1) & (t > .002) & (t < .16)).any(1)
            a = (dd / R) @ (dd / R); b = (o / R) @ (dd / R); cc = ((o / R) ** 2).sum(1) - 1; x |= (b * b - a * cc > 0) & (b < 0)
            hit[m] = x
        w = np.abs(N @ d); occ += w * hit; tot += w
    return 1 - occ / tot

def parts(zh, C):
    """每個三角形屬於哪一塊（0 主體、1／2 丸子或馬尾），交界處頂點拆開，紋路才不會糊在一起"""
    k = np.zeros(len(C), int)
    if zh in BUN:
        c, r = BUN[zh]
        for i, sg in enumerate((1, -1)): k[((C - [c[0], c[1], c[2] * sg]) ** 2).sum(1) < r * r] = i + 1
    elif zh == '馬尾': k[(C[:, 0] < -.135 - .25 * (C[:, 1] - .10).clip(-.2, 0))] = 1
    return k

def strands(zh, P, k):
    """髮流：每個頂點給一個二維方向 d，角度相同＝同一根髮絲；g＝髮束深淺；sh＝額外陰影"""
    x, y, z = P.T; n = len(P); g = np.ones(n); sh = np.ones(n)
    d = np.stack([x + .035, z], 1)                                       # 預設：從頭頂髮旋往四周垂下
    if zh == '馬尾':
        d = np.stack([z, (y - .10) + .35 * (x + .115)], 1); m = k == 1    # 往後上方的髮圈集中
        d[m] = np.stack([x[m] + .20, z[m] * 1.3], 1) * 1.6
        sh[~m] = .35 + .65 * ss(.03, .085, np.sqrt((x + .13) ** 2 + (y - .10) ** 2 + z ** 2))[~m]
    elif zh in BUN:
        c0, r = BUN[zh]
        for i, sg in enumerate((1, -1)):
            c = np.array([c0[0], c0[1], c0[2] * sg]); q = P - c; m = k == i + 1; L = np.sqrt((q ** 2).sum(1))
            ax = c / np.linalg.norm(c); u = np.cross(ax, [0, 1, 0]); u /= np.linalg.norm(u); v = np.cross(ax, u)
            h = q @ ax; a = np.arctan2(q @ v, q @ u) + sg * 11 * h; rr = np.hypot(q @ u, q @ v); d[m] = 2.4 * np.stack([rr * np.cos(a), rr * np.sin(a)], 1)[m]
            sh[~m] *= (.3 + .7 * ss(r - .004, r + .035, L))[~m]; sh[m] *= (.12 + .88 * ss(-.045, .0, h))[m]
    elif zh in ('側分油頭', '俐落短髮'):                                 # 上層頭髮由前往後梳，兩側與後腦推短（不刻紋路）
        s0 = .025 if zh == '側分油頭' else .03
        d = np.stack([y + .02 + .25 * x, z - s0 + .22 * x], 1); g = ss(.045, .085, y + .30 * x)
    elif zh == '波浪中長髮':
        a = np.arctan2(z, x + .035) + .10 * np.sin(y * 42 + 2 * z / .1); q = np.hypot(x + .035, z); d = np.stack([q * np.cos(a), q * np.sin(a)], 1)
    elif zh == '尖刺短髮': g = .1 + .7 * ss(.0, .06, y)
    return d, g, sh

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
BUN = {'雙丸子': ((-.036, .113, .136), .0765), '側邊低丸子': ((-.106, -.086, .127), .074)}   # 丸子中心、半徑（右側鏡射）
# 髮色：照原檔的六色，降一點飽和與亮度，貼近黏土公仔（純黑改成帶暖的深炭色，才看得出髮絲）
COLORS = ['2f7d66', 'c65d33', 'a566b8', '2e2826', '4a86c2', '8fc7cc']

def export_styles(glb):
    j, H = read_glb(glb); os.makedirs(OUT, exist_ok=True)
    a = np.radians(90); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])   # 髮型的前方 +Z → 角色前方 +X
    for g, lst in STYLES.items():
        styles = []
        for pre, nv, zh in lst:
            h = [x for x in H if x['name'].startswith(pre) and len(x['P']) == nv][0]; P = h['P']
            if h['r']: P = P @ quat(h['r']).T
            P = P @ R.T
            fx, fy, fz, dx, dy, pt = FIT[zh]; t = np.radians(pt); Z = np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]])
            P = (P * [fx, fy, fz]) @ Z.T + [dx, dy, 0]
            P0, T0 = weld(P, h['I']); P1, T1 = lip(P0, T0, .013); Q, F = smooth(P1, T1); N = vnormals(Q, F)
            A = ao(Q, N, T0, P0, (.137, .145, .125))
            k = parts(zh, Q[F].mean(1)); key = F.reshape(-1) * 4 + np.repeat(k, 3); uk, inv = np.unique(key, return_inverse=True)
            vi, vk = uk // 4, uk % 4; Q, N, A, F = Q[vi], N[vi], A[vi], inv.reshape(-1, 3); d, gs, sh = strands(zh, Q, vk); A = A * sh
            styles.append({'zh': zh, 'p': b64(np.round(Q * 30000).astype('<i2')), 'n': b64(np.round(N * 127).astype('i1')), 'i': b64(F.reshape(-1).astype('<u2')),
                           'd': b64(np.round(np.clip(d, -.5, .5) * 60000).astype('<i2')), 'a': b64(np.round(np.stack([A, gs], 1) * 255).astype('u1'))})
            print(zh, 'verts', len(Q), 'tris', len(F), Q.min(0).round(3), Q.max(0).round(3), 'ao', A.min().round(2), A.mean().round(2))
        json.dump({'colors': COLORS, 'styles': styles}, open(OUT + 'hair_%s.json' % g, 'w'), ensure_ascii=False)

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
    skin = np.where(cand & name.endswith('girl'), ss(cy - ry * .42, cy - ry * .55, Q[:, 1]), 0)
    skin[cand & (x > cx + .05) & (np.abs(z) < .095) & (Q[:, 1] < .932)] = 1             # 額頭保持膚色，髮際線交給新髮型
    # 髮際線外兩圈：只把貼圖上的棕色染成新髮色（眉眼除外）
    tint = np.where(cand, 1., 0.); rg = cand.copy()
    for _ in range(3): 
        f = np.zeros(n, bool); f[T[rg[I].any(1)].ravel()] = True; rg = f[w]
    brow = (x > cx + .05) & (y < .874) & (np.abs(z) < .1)
    tint[rg & ~cand & ~brow & (region & (hn > .5) & (y > cy - .10) if name.endswith('girl') else (hn > .15) & (y > cy - .19) & (x < cx))] = .45
    tint[rg & ~cand & ~brow & region & (hn > .5) & (y > cy - .10)] = .45
    fore = anyw((x > cx + .05) & (y >= .874) & (np.abs(z) < .1)) & rg & ~cand           # 額頭上殘留的瀏海深色線 → 膚色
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
    moved = moved | fore; E = (Q - [cx, cy, 0]) / np.array([rx, ry, rz]) ** 2; E /= np.linalg.norm(E, axis=1)[:, None]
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
    export_styles(sys.argv[1])
    for n in SKULL: scalp(n)

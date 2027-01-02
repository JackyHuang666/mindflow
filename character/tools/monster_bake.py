"""怪獸低面數重製：減面（關節保留）→ 重新展開貼圖 → 把高面數原模型的顏色、法線烘焙上去
  python3 monster_bake.py 設定名稱 目標面數 輸出資料夾     （設定在 CFG；需要 node＋meshoptimizer、pip：xatlas embreex trimesh opencv）
  環境變數 MO＝meshoptimizer 所在資料夾、SRC＝原始貼圖資料夾（FBX 內嵌貼圖解出來的 png）、HI＝高面數 *_100.fbx 所在資料夾
輸出：名稱_model.fbx（單一材質、單一貼圖座標）、名稱_color_2k.png、名稱_normal_2k.png（轉成網頁用的格式另外處理）、名稱_pairs.npz（動作偏差檢查用）"""
import os, sys, re, numpy as np, cv2, xatlas, trimesh
import fbxbin as F
from monster_simplify import ch, has, arr, put, simplify, clusters, importance
MO, SRC, HI = os.environ.get('MO', '.'), os.environ.get('SRC', '/tmp/src'), os.environ.get('HI', '/tmp/ms')
T = 'tree_golem_3d_model_Clone1_tripo_part_%d_%s.png'
HAND = 'Hand(Thumb|Index|Middle|Ring|Pinky)'
CFG = {
 'tree': dict(tex={None: ('tree_stump_monster_3d_model_Clone1_basecolor.png', None)}, imp=HAND + '=1.5'),
 'giant': dict(tex={None: ('Color.png', 'Normal.png')}, imp=HAND + '=1.5'),
 'guard': dict(tex={None: ('Color.png', 'Normal.png')}, imp=HAND + '=1.5'),
 'crystal': dict(tex={k: (T % (k, 'basecolor'), T % (k, 'normal')) for k in (1, 2, 4, 5, 6, 11)}, rx=r'part_(\d+)_', imp=HAND + '=1.5', lock=True),
 'vampire': dict(tex={None: ('Vampire_diffuse.png', 'Vampire_normal.png')}, imp=HAND + '=3;Head|horn=1.5;Arm|Shoulder=1', alpha='Vampire_diffuse_transparent.png', alphaMat=1, emit='Vampire_emission.png'),
}
def unit(a): return a / np.maximum(1e-12, np.linalg.norm(a, axis=-1, keepdims=True))
def load(name):
    """高面數模型：V 控制點、C 三角面（控制點）、每個角的 N／UV、材質、骨架權重矩陣"""
    ver, top, _ = F.read(f'{HI}/{name}_100.fbx'); O = [o for o in top if o.name == 'Objects'][0]; geo = [n for n in O.children if n.name == 'Geometry' and F.s(n.props[-1]) == 'Mesh'][0]
    V = arr(ch(geo, 'Vertices'), '<f8').reshape(-1, 3); raw = arr(ch(geo, 'PolygonVertexIndex'), '<i4'); pv = np.where(raw < 0, ~raw, raw); C, face, a = [], [], 0
    for f, e in enumerate(np.where(raw < 0)[0]):
        for k in range(a + 1, e): C.append((a, k, k + 1)); face.append(f)
        a = e + 1
    C, face = np.array(C), np.array(face); L = lambda nm: [c for c in geo.children if c.name == nm]
    ln = L('LayerElementNormal')[0]; nd = arr(ch(ln, 'Normals'), '<f8').reshape(-1, 3); N = nd[arr(ch(ln, 'NormalsIndex'), '<i4')] if has(ln, 'NormalsIndex') else nd
    uvs = [arr(ch(l, 'UV'), '<f8').reshape(-1, 2)[arr(ch(l, 'UVIndex'), '<i4')][C] for l in L('LayerElementUV')]; mm = arr(ch(L('LayerElementMaterial')[0], 'Materials'), '<i4'); mat = (mm if len(mm) > 1 else np.zeros(len(raw), int))[face]
    bones, W = [], []
    for x, b in clusters(top): w = np.zeros(len(V)); w[arr(ch(x, 'Indexes'), '<i4')] = arr(ch(x, 'Weights'), '<f8'); bones.append(b); W.append(w)
    return ver, top, O, geo, V, pv[C], unit(N[C]), uvs, mat, bones, np.array(W).T
def mats(top, O):
    """模型使用的材質，依連接順序（＝多邊形材質編號）"""
    con = [o for o in top if o.name == 'Connections'][0]; m = {x.props[0][1]: F.s(x.props[1]).split('\0')[0] for x in O.children if x.name == 'Material'}; return [(c.props[1][1], m[c.props[1][1]]) for c in con.children if c.props[1][1] in m], con
def main(name, target, out):
    cfg = CFG[name]; ver, top, O, geo, V, tri, N, uvs, mat, bones, W = load(name); size = np.ptp(V, axis=0).max(); M, con = mats(top, O)
    # 每個面用哪一層貼圖座標：多層時（多部位模型）取該材質的面裡面積不為零的那一層
    uv = uvs[0].copy()
    if len(uvs) > 1:
        ar = [abs((u[:, 1, 0] - u[:, 0, 0]) * (u[:, 2, 1] - u[:, 0, 1]) - (u[:, 1, 1] - u[:, 0, 1]) * (u[:, 2, 0] - u[:, 0, 0])) for u in uvs]
        for k in np.unique(mat): q = mat == k; b = int(np.argmax([(a[q] > 1e-12).mean() for a in ar])); uv[q] = uvs[b][q]; print('材質', k, M[k][1], '用貼圖座標層', b, [round(float((a[q] > 1e-12).mean()), 2) for a in ar])
    # 合併同位置的頂點（同一個相連區塊、同一種用途才合併；雙層布料不會黏在一起）
    g = trimesh.graph.connected_component_labels(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]]]), len(V)); card = np.isin(mat, [cfg.get('alphaMat', -1)]); vn = np.zeros((len(V), 3)); np.add.at(vn, tri.reshape(-1), N.reshape(-1, 3)); vn = unit(vn)
    P = V / size; U, S, _ = np.linalg.svd(W - W.mean(0), full_matrices=False); k = min(16, len(S)); skin = U[:, :k] * S[:k]   # 骨架權重壓成 16 維：權重變化大的關節處會保留較多面
    A = [vn, skin, P * importance(top, len(V), cfg['imp'])[:, None]]; w = [float(os.environ.get('WN', .25))] * 3 + [float(os.environ.get('WS', .25))] * k + [1.] * 3
    lo, err = simplify(P, np.concatenate(A, 1), w, tri[~card], target - int(card.sum()), MO, lock=cfg.get('lock', False)); lo = np.concatenate([lo, tri[card]]); lc = np.r_[np.zeros(len(lo) - card.sum(), bool), np.ones(card.sum(), bool)]
    used, idx = np.unique(lo, return_inverse=True); idx = idx.reshape(-1, 3); Vl, Nl = V[used], vn[used]
    at = xatlas.Atlas(); at.add_mesh((Vl / size).astype('f4'), idx.astype('u4'), Nl.astype('f4')); co = xatlas.ChartOptions(); co.max_iterations = 4; co.normal_deviation_weight = 1.2; co.max_cost = 3.0; po = xatlas.PackOptions(); po.resolution = 2048; po.padding = 6; po.bilinear = True; po.bruteForce = True; at.generate(co, po)
    vm, fi, nu = at[0]; fi = fi.astype(int); print(name, len(tri), '→', len(lo), '面  形狀誤差 %.4f  貼圖利用率 %.0f%%  圖塊 %d' % (err, at.utilization * 100, at.chart_count))
    order = vm[fi]; lo2 = used[order]                              # xatlas 可能調整面的順序 → 用位置對回是不是透明片
    ck = {tuple(sorted(x)) for x in tri[card]}; lcard = np.array([tuple(sorted(x)) in ck for x in lo2])
    R = 2048; face = np.full((R, R), -1, 'i4'); ss = (nu[fi] * R)
    bary = np.zeros((R, R, 2), 'f4')
    for f in range(len(fi)):                                       # 光柵化：每個像素屬於哪個低面數三角面、重心座標（往外擴 0.7 像素，避免邊緣漏洞）
        a, b, c = ss[f]; x0, y0 = np.maximum(0, np.floor(ss[f].min(0) - 1)).astype(int); x1, y1 = np.minimum(R, np.ceil(ss[f].max(0) + 1)).astype(int); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5 - a[0], np.arange(y0, y1) + .5 - a[1]); u = (X * (c[1] - a[1]) - (c[0] - a[0]) * Y) / d; v = ((b[0] - a[0]) * Y - X * (b[1] - a[1])) / d; h = .7 * np.array([np.linalg.norm(c - a), np.linalg.norm(b - a), np.linalg.norm(c - b)]) / abs(d)
        inside = (u >= 0) & (v >= 0) & (u + v <= 1); near = (u >= -h[0]) & (v >= -h[1]) & (u + v <= 1 + h[2]); sl = (slice(y0, y1), slice(x0, x1)); q = inside | (near & (face[sl] < 0)); face[sl][q] = f; bary[sl][q] = np.stack([u, v], -1)[q]
    ys, xs = np.where(face >= 0); f = face[ys, xs]; u, v = bary[ys, xs].T; b3 = np.stack([1 - u - v, u, v], 1); p = (Vl[order[f]] * b3[:, :, None]).sum(1); n = unit((Nl[order[f]] * b3[:, :, None]).sum(1))
    # 對到高面數表面：沿法線前後找最近、同一區塊、朝向相近的交點；找不到就用最近點
    fc = g[tri[:, 0]].astype(int); lcmp = g[lo2[:, 0]]; hi = trimesh.Trimesh(V, tri, process=False); from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    hn = unit(np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]])); best = np.full(len(p), np.inf); bt = np.full(len(p), -1); sc = rs.EmbreeScene(); TriangleMesh(sc, (V / size)[tri].astype('f4')); reach = .035
    for sgn in (1, -1):
        org = p / size; off = np.full(len(p), -2e-5); act = np.arange(len(p))
        for it in range(6):
            r = sc.run((org[act] + sgn * n[act] * off[act, None]).astype('f4'), (sgn * n[act]).astype('f4'), output=True); h, d = r['primID'], r['tfar'] + off[act]; ok = (h >= 0) & (d < np.minimum(reach, best[act])); act, h, d = act[ok], h[ok], d[ok]
            good = (fc[h] == lcmp[f[act]]) & ((hn[h] * n[act]).sum(1) > .15) & (card[h] == lcard[f[act]]); best[act[good]] = abs(d[good]); bt[act[good]] = h[good]; off[act] = d + 3e-5; act = act[~good]
            if not len(act): break
    hp = p.copy(); miss = bt < 0; q = ~miss
    if miss.any():
        from scipy.spatial import cKDTree
        rg = np.random.default_rng(0); area = hi.area_faces; sf = np.concatenate([np.repeat(np.arange(len(tri)), 12), rg.choice(len(tri), 400000, p=area / area.sum())]); r1, r2 = rg.random((2, len(sf))); z = r1 + r2 > 1; r1[z] = 1 - r1[z]; r2[z] = 1 - r2[z]; sp = V[tri[sf, 0]] * (1 - r1 - r2)[:, None] + V[tri[sf, 1]] * r1[:, None] + V[tri[sf, 2]] * r2[:, None]
        key = lambda P_, n_, c_: np.concatenate([P_ / size, n_ * .02, c_[:, None] * 10.], 1); kd = cKDTree(key(sp, hn[sf], fc[sf].astype(float))); _, j = kd.query(key(p[miss], n[miss], lcmp[f[miss]].astype(float)), workers=-1); bt[miss] = sf[j]; hp[miss] = sp[j]
    a, b, c = (V[tri[bt, i]] for i in range(3)); nn = hn[bt]; hp = np.where(miss[:, None], hp, p + n * (((a - p) * nn).sum(1) / np.where(abs((n * nn).sum(1)) < .05, 1, (n * nn).sum(1)))[:, None])
    v0, v1, v2 = b - a, c - a, hp - a; d00, d01, d11, d20, d21 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1), (v2 * v0).sum(1), (v2 * v1).sum(1); dn = np.maximum(1e-20, d00 * d11 - d01 * d01); bv, bw = (d11 * d20 - d01 * d21) / dn, (d00 * d21 - d01 * d20) / dn; hb = np.clip(np.stack([1 - bv - bw, bv, bw], 1), 0, 1); hb /= hb.sum(1, keepdims=True)
    print('沿法線對到 %.1f%%，最近點補 %.1f%%' % (q.mean() * 100, miss.mean() * 100)); suv = (uv[bt] * hb[:, :, None]).sum(1); sn = unit((N[bt] * hb[:, :, None]).sum(1)); col = np.zeros((len(p), 3), 'f4'); on = sn.copy()
    def rd(fn, flag=cv2.IMREAD_COLOR): im = cv2.imread(f'{SRC}/{name}/{fn}', flag); assert im is not None, fn; return im
    def samp(im, uvq): s_ = im.shape[0]; X = (uvq[:, 0] % 1) * s_ - .5; Y = (1 - uvq[:, 1] % 1) * s_ - .5; n_ = len(X); w_ = 4096; pad = -n_ % w_; m = lambda a_: np.pad(a_, (0, pad)).reshape(-1, w_).astype('f4'); r_ = cv2.remap(im, m(X), m(Y), cv2.INTER_CUBIC if im.dtype == np.uint8 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); return r_.reshape(-1, *im.shape[2:])[:n_].astype('f4')
    du1, du2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; e1, e2 = V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]]; det = du1[:, 0] * du2[:, 1] - du2[:, 0] * du1[:, 1]; det = np.where(abs(det) < 1e-14, 1e-14, det); TT = unit((e1 * du2[:, 1:] - e2 * du1[:, 1:]) / det[:, None]); BB = unit((e2 * du1[:, :1] - e1 * du2[:, :1]) / det[:, None])
    for k, (cf, nf) in cfg['tex'].items():
        ms = np.arange(len(M)) if k is None else [i for i, x in enumerate(M) if int(re.search(cfg['rx'], x[1])[1]) == k]; q = np.isin(mat[bt], ms); col[q] = samp(rd(cf), suv[q])
        if nf: t = samp(rd(nf), suv[q])[:, ::-1] / 127.5 - 1; t[:, 2] = np.maximum(.05, t[:, 2]); on[q] = unit(TT[bt[q]] * t[:, :1] + BB[bt[q]] * t[:, 1:2] + sn[q] * t[:, 2:])
    # 轉成新貼圖的切線空間（three.js 沒有切線屬性時用的基底：S＝dP/du、T＝dP/dv、內插法線）
    l1, l2 = nu[fi[:, 1]] - nu[fi[:, 0]], nu[fi[:, 2]] - nu[fi[:, 0]]; E1, E2 = Vl[order[:, 1]] - Vl[order[:, 0]], Vl[order[:, 2]] - Vl[order[:, 0]]; l1 = l1 * [1, -1]; l2 = l2 * [1, -1]; D = l1[:, 0] * l2[:, 1] - l2[:, 0] * l1[:, 1]; D = np.where(abs(D) < 1e-16, 1e-16, D); St = unit((E1 * l2[:, 1:] - E2 * l1[:, 1:]) / D[:, None]); Tt = unit((E2 * l1[:, :1] - E1 * l2[:, :1]) / D[:, None])
    Mx = np.stack([St[f], Tt[f], n], 2) + np.eye(3) * 1e-6; tn = np.linalg.solve(Mx, on[:, :, None])[:, :, 0]; tn = unit(tn); tn[:, 2] = np.maximum(.08, tn[:, 2]); tn = unit(tn)
    def img(vals, bg):
        im = np.zeros((R, R, vals.shape[1]), 'f4'); im[ys, xs] = vals; m = (face >= 0).astype('u1')
        for _ in range(8): mm_ = cv2.dilate(m, np.ones((3, 3), 'u1')); bl = cv2.blur(im * m[..., None], (3, 3)).reshape(R, R, -1); ct = cv2.blur(m.astype('f4'), (3, 3)); nw = (mm_ > 0) & (m == 0); im[nw] = bl[nw] / ct[nw][:, None]; m = mm_
        im[m == 0] = bg; return im
    os.makedirs(out, exist_ok=True); c8 = img(col, col.mean(0)); n8 = img(tn[:, ::-1] * 127.5 + 127.5, [255, 127.5, 127.5])
    if 'alpha' in cfg:
        ai = rd(cfg['alpha'], cv2.IMREAD_UNCHANGED); print('透明貼圖通道', ai.shape); al = np.full((len(p), 1), 255, 'f4'); q = card[bt]; al[q] = samp(ai[:, :, 3] if ai.shape[2] == 4 else ai[:, :, 0], suv[q]).reshape(-1, 1); c2 = samp(ai[:, :, :3].copy(), suv[q]); col[q] = c2; c8 = np.concatenate([img(col, col.mean(0)), img(al, 255).reshape(R, R, 1)], 2)
    cv2.imwrite(f'{out}/{name}_color_2k.png', np.clip(c8, 0, 255).round().astype('u1')); cv2.imwrite(f'{out}/{name}_normal_2k.png', np.clip(n8, 0, 255).round().astype('u1'))
    if 'emit' in cfg: cv2.imwrite(f'{out}/{name}_emit_2k.png', np.clip(img(samp(rd(cfg['emit']), suv), 0), 0, 255).round().astype('u1'))
    rg = np.random.default_rng(2); s_ = rg.choice(len(p), 6000, replace=False); np.savez(f'{out}/{name}_pairs.npz', lo=lo2[f[s_]], lb=b3[s_], hi=tri[bt[s_]], hb=hb[s_], size=size, T=lo2, H=tri)
    # 寫回 FBX：頂點、面、法線、單一貼圖座標、單一材質；骨架權重沿用原始頂點
    re_ = np.full(len(V), -1); re_[used] = np.arange(len(used)); PI = order.astype('<i4').copy(); PI[:, 2] = ~PI[:, 2]; put(ch(geo, 'Vertices'), Vl.astype('<f8')); put(ch(geo, 'PolygonVertexIndex'), PI); ne = Nl[order].reshape(-1, 3)
    LN = ch(geo, 'LayerElementNormal'); [c for c in LN.children if c.name == 'ReferenceInformationType'][0].props[0] = ('S', b'Direct'); put(ch(LN, 'Normals'), ne.astype('<f8')); LN.children = [c for c in LN.children if c.name not in ('NormalsW', 'NormalsIndex')]
    LU = ch(geo, 'LayerElementUV'); put(ch(LU, 'UV'), (nu * [1, -1] + [0, 1]).astype('<f8')); put(ch(LU, 'UVIndex'), fi.astype('<i4')); LM = ch(geo, 'LayerElementMaterial'); ch(LM, 'MappingInformationType').props[0] = ('S', b'AllSame'); put(ch(LM, 'Materials'), np.zeros(1, '<i4'))
    geo.children = [c for c in geo.children if c.name not in ('Edges', 'LayerElementSmoothing') and not (c.name == 'LayerElementUV' and c is not LU) and not (c.name == 'Layer' and c.props[0][1] > 0)]
    for L in geo.children:
        if L.name == 'Layer': L.children = [c for c in L.children if not (c.name == 'LayerElement' and (F.s(ch(c, 'Type').props[0]) == 'LayerElementSmoothing' or ch(c, 'TypedIndex').props[0][1] > 0))]
    drop = {i for i, _ in M[1:]}; con.children = [c for c in con.children if c.props[1][1] not in drop and c.props[2][1] not in drop]; O.children = [x for x in O.children if not (x.name == 'Material' and x.props[0][1] in drop)]
    for x, b in clusters(top):
        i = arr(ch(x, 'Indexes'), '<i4'); wt = arr(ch(x, 'Weights'), '<f8'); q = re_[i] >= 0
        if q.any(): put(ch(x, 'Indexes'), re_[i[q]].astype('<i4')); put(ch(x, 'Weights'), wt[q])
        else: x.children = [c for c in x.children if c.name not in ('Indexes', 'Weights')]
    F.write(f'{out}/{name}_model.fbx', ver, top); print('檔案', os.path.getsize(f'{out}/{name}_model.fbx') // 1024, 'KB')
if __name__ == '__main__': main(sys.argv[1], int(sys.argv[2]), sys.argv[3])

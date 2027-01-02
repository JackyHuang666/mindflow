"""怪獸模型減面（FBX，需要 node 與 npm 套件 meshoptimizer）
  python3 monster_simplify.py 來源.fbx 輸出.fbx 目標面數 meshoptimizer所在資料夾 [整面保留的材質編號，逗號分隔] [重要部位]
  重要部位例："Hand(Thumb|Index)=4;Arm|Shoulder=2"（骨頭名稱的正規式＝倍數，數字越大保留越多面）
做法：meshoptimizer 的 simplifyWithAttributes 只刪面、不移動也不新增頂點，所以貼圖座標與骨架權重沿用原始頂點。
同一種材質的面會排在一起（一種材質只畫一次）；沒用到的頂點一併刪掉。環境變數 WN、WU＝法線、貼圖座標的權重。"""
import sys, os, re, json, subprocess, tempfile, numpy as np
import fbxbin as F
WN, WU = float(os.environ.get('WN', 0.3)), float(os.environ.get('WU', 0.6))
JS = r'''
const fs=require('fs'),d=process.argv[2],{MeshoptSimplifier:S}=require(process.argv[3]+'/node_modules/meshoptimizer');
const m=JSON.parse(fs.readFileSync(d+'/m.json')),f=(n,T)=>{const b=fs.readFileSync(d+'/'+n);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
S.ready.then(()=>{const r=S.simplifyWithAttributes(f('i.bin',Uint32Array),f('p.bin',Float32Array),3,f('a.bin',Float32Array),m.na,m.w,null,m.target*3,1.0,m.lock?['LockBorder']:[]);
 fs.writeFileSync(d+'/o.bin',Buffer.from(r[0].buffer,r[0].byteOffset,r[0].byteLength));console.log('err',r[1].toFixed(5))});
'''
ch = lambda n, k: [c for c in n.children if c.name == k][0]
has = lambda n, k: any(c.name == k for c in n.children)
arr = lambda n, t: np.frombuffer(n.props[0][1], t)
def put(n, a): n.props[0] = (n.props[0][0], a.tobytes(), a.size)
def simplify(P, A, w, tri, target, mo, lock=False):
    """P 頂點位置（已除以模型大小）、A 頂點屬性、tri 三角面 → 減面後的三角面（頂點編號不變）"""
    with tempfile.TemporaryDirectory() as d:
        tri.astype('<u4').tofile(d + '/i.bin'); P.astype('<f4').tofile(d + '/p.bin'); A.astype('<f4').tofile(d + '/a.bin')
        json.dump({'na': A.shape[1], 'w': w, 'target': int(target), 'lock': lock}, open(d + '/m.json', 'w')); open(d + '/s.js', 'w').write(JS)
        e = subprocess.run(['node', d + '/s.js', d, os.path.abspath(mo)], check=True, capture_output=True, text=True).stdout.split()[1]; return np.fromfile(d + '/o.bin', '<u4').reshape(-1, 3).astype(int), float(e)
def clusters(top):
    O = [o for o in top if o.name == 'Objects'][0]; C = [o for o in top if o.name == 'Connections'][0]; nm = {x.props[0][1]: F.s(x.props[1]).split('\0')[0] for x in O.children if x.name == 'Model'}; lk = {}
    for c in C.children: lk.setdefault(c.props[2][1], []).append(c.props[1][1])
    for x in O.children:
        if x.name == 'Deformer' and F.s(x.props[-1]) == 'Cluster' and has(x, 'Indexes'): yield x, next((nm[i] for i in lk.get(x.props[0][1], []) if i in nm), '')
def importance(top, n, rx):
    rule = [x.rsplit('=', 1) for x in rx.split(';') if x]; best = np.zeros(n); who = np.zeros(n)
    for x, b in clusters(top):
        i = arr(ch(x, 'Indexes'), '<i4'); w = arr(ch(x, 'Weights'), '<f8'); q = w > best[i]; best[i[q]] = w[q]; who[i[q]] = next((float(k) for p, k in rule if re.search(p, b)), 0)
    return who
def main(src, dst, target, mo, keep=(), imp=''):
    ver, top, _ = F.read(src); geo = [n for o in top if o.name == 'Objects' for n in o.children if n.name == 'Geometry' and F.s(n.props[-1]) == 'Mesh'][0]
    V = arr(ch(geo, 'Vertices'), '<f8').reshape(-1, 3); raw = arr(ch(geo, 'PolygonVertexIndex'), '<i4'); pv = np.where(raw < 0, ~raw, raw); ends = np.where(raw < 0)[0]
    C, face = [], []; a = 0                                    # 三角化（和 FBXLoader 相同的扇形切法）；C＝每個角對應的原始角編號
    for f, e in enumerate(ends):
        for k in range(a + 1, e): C.append((a, k, k + 1)); face.append(f)
        a = e + 1
    C = np.array(C); face = np.array(face); Ls = [c for c in geo.children if c.name.startswith('LayerElement')]; LN = [l for l in Ls if l.name == 'LayerElementNormal'][0]; LU = [l for l in Ls if l.name == 'LayerElementUV']; LM = [l for l in Ls if l.name == 'LayerElementMaterial'][0]
    nd = arr(ch(LN, 'Normals'), '<f8').reshape(-1, 3); ni = arr(ch(LN, 'NormalsIndex'), '<i4') if has(LN, 'NormalsIndex') else np.arange(len(pv)); N = nd[ni]; ui = arr(ch(LU[0], 'UVIndex'), '<i4'); UV = arr(ch(LU[0], 'UV'), '<f8').reshape(-1, 2)
    mm = arr(ch(LM, 'Materials'), '<i4'); each = len(mm) > 1; mat = (mm if each else np.zeros(len(ends), '<i4'))[face]
    key, inv = np.unique(np.stack([pv, ui], 1), axis=0, return_inverse=True); inv = inv.reshape(-1); nn = np.zeros((len(key), 3)); np.add.at(nn, inv, N); nn /= np.maximum(1e-9, np.linalg.norm(nn, axis=1)[:, None])
    size = np.ptp(V, axis=0).max(); P = V[key[:, 0]] / size; A = [nn, UV[key[:, 1]]]; w = [WN] * 3 + [WU] * 2
    if imp: A.append(P * importance(top, len(V), imp)[key[:, 0], None]); w += [1.0] * 3
    fixed = np.isin(mat, list(keep)); tri = inv[C]; o, err = simplify(P, np.concatenate(A, 1), w, tri[~fixed], target - int(fixed.sum()), mo)
    vm = np.zeros(len(key), int); vm[tri[~fixed].reshape(-1)] = np.repeat(mat[~fixed], 3); T = np.concatenate([o, tri[fixed]]); M = np.concatenate([vm[o[:, 0]], mat[fixed]]).astype('<i4'); s = np.argsort(M, kind='stable'); T, M = T[s], M[s]
    p = V[key[T, 0]]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); order = np.argsort(inv, kind='stable'); st = np.searchsorted(inv[order], np.arange(len(key) + 1)); K = np.zeros((len(T), 3), int)
    for i in range(len(T)):                                    # 每個角沿用一個原始角：同一頂點中法線最接近新面方向的（保留硬邊）
        for c in range(3): g = order[st[T[i, c]]:st[T[i, c] + 1]]; K[i, c] = g[np.argmax(N[g] @ fn[i])]
    K = K.reshape(-1); used = np.unique(pv[K]); re_ = np.full(len(V), -1); re_[used] = np.arange(len(used)); P2 = re_[pv[K]].reshape(-1, 3).astype('<i4'); P2[:, 2] = ~P2[:, 2]
    put(ch(geo, 'PolygonVertexIndex'), P2); put(ch(geo, 'Vertices'), V[used].astype('<f8'))
    def pack(L, dn, iname, data, idx, dim):                    # 只留用到的資料
        u, k = np.unique(idx[K], return_inverse=True); put(ch(L, dn), data[u].astype('<f8'))
        if has(L, iname): put(ch(L, iname), k.reshape(-1).astype('<i4'))
        else: put(ch(L, dn), data[idx[K]].astype('<f8'))
    pack(LN, 'Normals', 'NormalsIndex', nd, ni, 3); LN.children = [c for c in LN.children if c.name != 'NormalsW']
    for L in LU: pack(L, 'UV', 'UVIndex', arr(ch(L, 'UV'), '<f8').reshape(-1, 2), arr(ch(L, 'UVIndex'), '<i4'), 2)
    if each: put(ch(LM, 'Materials'), M)
    geo.children = [c for c in geo.children if c.name not in ('Edges', 'LayerElementSmoothing')]
    for L in geo.children:
        if L.name == 'Layer': L.children = [c for c in L.children if not (c.name == 'LayerElement' and F.s(ch(c, 'Type').props[0]) == 'LayerElementSmoothing')]
    for x, b in clusters(top):
        i = arr(ch(x, 'Indexes'), '<i4'); wt = arr(ch(x, 'Weights'), '<f8'); q = re_[i] >= 0
        if q.any(): put(ch(x, 'Indexes'), re_[i[q]].astype('<i4')); put(ch(x, 'Weights'), wt[q])
        else: x.children = [c for c in x.children if c.name not in ('Indexes', 'Weights')]
    F.write(dst, ver, top); print(os.path.basename(dst), len(C), '→', len(T), '面  誤差 %.4f' % err, os.path.getsize(src) // 1024, '→', os.path.getsize(dst) // 1024, 'KB')
if __name__ == '__main__':
    a = sys.argv; main(a[1], a[2], int(a[3]), a[4], [int(x) for x in a[5].split(',') if x] if len(a) > 5 else [], a[6] if len(a) > 6 else '')

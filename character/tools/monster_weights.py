"""怪獸骨架權重修正（減少動作時的拉扯）：python3 monster_weights.py 來源.fbx 骨頭矩陣.json 輸出.fbx
  骨頭矩陣：每個動作取樣格的「世界座標 = M × 綁定頂點」（three.js 匯出）。
做法：算出每條邊在所有動作裡的最大伸長倍數，伸長太多的區域把權重和周圍頂點平均，反覆進行到改善為止；沒有被拉扯的地方不動。每個頂點最多 4 根骨頭。"""
import sys, json, numpy as np, scipy.sparse as sp
import fbxbin as F
from monster_simplify import ch, has, arr, put, clusters
def core(W, V, R):
    """軀幹中央的頂點改跟脊椎：自動綁骨常把胸背中央綁到大腿、鎖骨、上臂，動作時背部會被扯開"""
    N = [n.lower() for n in R['names']]; S = np.ptp(V, axis=0).max(); P = V / S; hd = np.array(R['hd']) / S; g = lambda *k: next(i for i, n in enumerate(N) if any(n.endswith(x) for x in k))
    ch_ = [g('hips', 'pelvis')] + [i for i, n in enumerate(N) if 'spine' in n] + [g('neck', 'neck_01')]; ch_.sort(key=lambda i: hd[i, 1]); y = hd[ch_, 1]; ax = abs(hd[g('leftarm', 'upperarm_l'), 0]); sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    bump = sm((hd[ch_[1], 2] - P[:, 2] - .08) / .06); y0 = y[0] + .03 - .10 * bump; f = sm((ax * 1.05 - abs(P[:, 0])) / (ax * .35)) * sm((P[:, 1] - y0 + .05) / .07) * sm((y[-1] + .03 - P[:, 1]) / .06)
    k = np.clip(np.searchsorted(y, P[:, 1]) - 1, 0, len(y) - 2); t = np.clip((P[:, 1] - y[k]) / np.maximum(1e-6, y[k + 1] - y[k]), 0, 1); T = np.zeros_like(W); i = np.arange(len(V)); c = np.array(ch_); T[i, c[k]] += 1 - t; T[i, c[k + 1]] += t
    limb = np.array([not ('spine' in n or 'hips' in n or 'pelvis' in n or 'neck' in n or 'head' in n) for n in N]); m = W[:, limb].sum(1) * f; W = W.copy(); W[:, limb] *= (1 - f)[:, None]
    leg = np.array([any(z in n for z in ('thigh', 'upleg', 'calf', 'foot', 'ball', 'toe')) or n.endswith('leg') for n in N]); fl = sm((P[:, 1] - hd[g('leftupleg', 'thigh_l'), 1] - .03) / .07); ml = W[:, leg].sum(1) * fl; W[:, leg] *= (1 - fl)[:, None]; m = m + ml   # 髖部以上不受腿影響
    print('改跟脊椎的頂點', int((m > .2).sum())); return W + T * m[:, None]
def run(src, rig, dst, torso=True, iters=400, lim=1.3):
    ver, top, _ = F.read(src); geo = [n for o in top if o.name == 'Objects' for n in o.children if n.name == 'Geometry' and F.s(n.props[-1]) == 'Mesh'][0]; V = arr(ch(geo, 'Vertices'), '<f8').reshape(-1, 3); raw = arr(ch(geo, 'PolygonVertexIndex'), '<i4'); pv = np.where(raw < 0, ~raw, raw); E = []; a = 0
    for e in np.where(raw < 0)[0]: q = pv[a:e + 1]; E += [(q[i], q[(i + 1) % len(q)]) for i in range(len(q))] + ([(q[0], q[2])] if len(q) == 4 else []); a = e + 1
    E = np.unique(np.sort(np.array(E), 1), axis=0); R = json.load(open(rig)); san = lambda s: s.replace(':', '').replace('.', '').replace(' ', '_'); ix = {n: i for i, n in enumerate(R['names'])}; M = np.array(R['M']).reshape(len(R['M']), -1, 4, 4).transpose(0, 1, 3, 2)
    cl = [(x, ix[san(b)]) for x, b in clusters(top)]; W = np.zeros((len(V), len(R['names'])))
    for x, b in cl: W[arr(ch(x, 'Indexes'), '<i4'), b] = arr(ch(x, 'Weights'), '<f8')
    def top4(W): k = np.argsort(-W, 1)[:, 4:]; W = W.copy(); np.put_along_axis(W, k, 0, 1); return W / np.maximum(1e-12, W.sum(1, keepdims=True))
    W = top4(W); W00 = W.copy()
    if torso: W = core(W, V, R)
    W0 = W00; H = np.c_[V, np.ones(len(V))]; L0 = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1); MV = np.einsum('fbij,vj->fvbi', M[:, :, :3], H).astype('f4')     # 每格、每頂點、每根骨頭變換後的位置
    c = R['chk'][0]; d = np.abs(V - c[0]).sum(1).argmin(); print('座標核對', np.abs(V[d] - c[0]).max().round(4))
    X = lambda W: np.einsum('fvbi,vb->fvi', MV, W.astype('f4')); len_ = lambda X: np.linalg.norm(X[:, E[:, 0]] - X[:, E[:, 1]], axis=2); X0 = X(W); sc = np.median(len_(X0)[:, L0 > 1e-6] / L0[L0 > 1e-6]); size = np.ptp(X0[0], axis=0).max(); Lr = np.maximum(L0 * sc, size * .004)
    def stat(W, t=''):
        l = len_(X(W)); ex = (l - L0 * sc) / size; r = l / Lr; bad = (ex > .03) & (r > 1.6); print(t, '拉扯的邊 %.1f%%（單格最多 %.1f%%）  最長伸長 %.1f%% 身高' % (bad.any(0).mean() * 100, bad.mean(1).max() * 100, ex.max() * 100)); return r
    r = stat(W, '修正前'); wt = 1 / np.maximum(L0, np.percentile(L0, 5)); n = len(V); G = sp.coo_matrix((np.r_[wt, wt], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); G = sp.diags(1 / np.maximum(1e-12, np.asarray(G.sum(1)).ravel())) @ G
    best = (1e9, W)
    for it in range(iters):
        r = len_(X(W)) / Lr; m = np.sort(r, 0)[-3:].mean(0); s = np.zeros(n); np.maximum.at(s, E[:, 0], m); np.maximum.at(s, E[:, 1], m); lam = np.clip((s - lim) * .9, 0, .6)
        for _ in range(3): lam = np.maximum(lam, .75 * np.asarray((G @ lam[:, None])).ravel())    # 範圍往外擴，過渡平順
        W = W + lam[:, None] * (G @ W - W); W /= W.sum(1, keepdims=True); cost = np.maximum(0, r - lim).__pow__(2).mean()
        if it > 40 and it % 12 == 0: W = top4(W)                # 邊修邊限制成 4 根骨頭，避免最後一次截斷又產生拉扯
        if cost < best[0] and it % 12 == 1: best = (cost, W.copy())
        if it % 100 == 99: print('  第', it + 1, '次  拉扯指標 %.4f' % cost)
    W = top4(best[1]); rr = stat(W, '修正後'); w_ = (len_(X(W)) - L0 * sc).max(0) / size; k_ = np.argsort(-w_)[:5]; nm = R['names']; print('最嚴重的邊：', [(round(float(w_[i] * 100), 1), nm[W[E[i, 0]].argmax()], nm[W[E[i, 1]].argmax()], np.round(V[E[i]].mean(0) / np.ptp(V, axis=0).max(), 2).tolist()) for i in k_]); mv = np.linalg.norm(X(W) - X0, axis=2) / size * 100; print('形狀改變：平均 %.2f%% 身高，動到的頂點 %.0f%%' % (mv.mean(), (np.abs(W - W0).sum(1) > .02).mean() * 100))
    for x, b in cl: q = np.where(W[:, b] > 1e-4)[0]; q = q if len(q) else np.array([0]); put(ch(x, 'Indexes'), q.astype('<i4')); put(ch(x, 'Weights'), np.maximum(W[q, b], 0).astype('<f8'))
    F.write(dst, ver, top)
if __name__ == '__main__': run(*sys.argv[1:4], torso=len(sys.argv) < 5 or sys.argv[4] != '0')

"""
匯出角色的「表情貼片」資料（每個角色執行一次）
  python3 face_export.py ../models/boy.gltf.json
產生：
  models/<角色>_face.json：臉部貼片用的頂點編號、三角形、UV、五官位置（程式畫表情用）
  models/<角色>_face.png ：去掉原本眉毛、眼睛、嘴巴的「空白臉」（只在五官附近，其餘透明）
原理：把臉正面投影成一張 400×400 的圖（左右 × 上下，以頭骨為中心），
      五官用顏色找出來，用 OpenCV inpaint 補成皮膚，貼片的 UV 就是這張圖的座標。
"""
import sys, os, json
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from neckfix import Model
from gltfmesh import load

RES = 400
BOX = (-0.15, 0.15, -0.03, 0.27)   # 左右、上下（相對頭骨，模型單位）

def project(m, UV, N, img):
    ph = m.jp['Head']; rel = m.P - ph; f = rel @ m.fwd; sd = rel @ m.side; up = rel[:, 1]
    x0, x1, y0, y1 = BOX
    X = (sd - x0) / (x1 - x0) * RES; Y = (y1 - up) / (y1 - y0) * RES
    H, W = img.shape[:2]; out = np.zeros((RES, RES, 3)); depth = np.full((RES, RES), -9.0)
    tri = np.where(((N[m.I] @ m.fwd).mean(1) > 0) & (f[m.I].mean(1) > 0))[0]
    for t in tri:
        v = m.I[t]; p = np.stack([X[v], Y[v]], 1)
        xa, ya = np.floor(p.min(0)).astype(int); xb, yb = np.ceil(p.max(0)).astype(int)
        xa = max(xa, 0); ya = max(ya, 0); xb = min(xb, RES - 1); yb = min(yb, RES - 1)
        if xb < xa or yb < ya: continue
        ys, xs = np.mgrid[ya:yb + 1, xa:xb + 1]; P = np.stack([xs + .5, ys + .5], -1).reshape(-1, 2)
        a, b, c = p; v0 = b - a; v1 = c - a; v2 = P - a; den = v0[0] * v1[1] - v1[0] * v0[1]
        if abs(den) < 1e-12: continue
        l1 = (v2[:, 0] * v1[1] - v1[0] * v2[:, 1]) / den; l2 = (v0[0] * v2[:, 1] - v2[:, 0] * v0[1]) / den; l0 = 1 - l1 - l2
        ins = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
        if not ins.any(): continue
        dz = (l0 * f[v[0]] + l1 * f[v[1]] + l2 * f[v[2]])[ins]; yy = ys.ravel()[ins]; xx = xs.ravel()[ins]
        uv = l0[ins, None] * UV[v[0]] + l1[ins, None] * UV[v[1]] + l2[ins, None] * UV[v[2]]
        col = img[np.clip((uv[:, 1] * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * W).astype(int), 0, W - 1)]
        u = dz > depth[yy, xx]; depth[yy[u], xx[u]] = dz[u]; out[yy[u], xx[u]] = col[u]
    return out.astype(np.uint8), X, Y, f, sd, up

def features(face):
    a = face.astype(float); lum = a.mean(2)
    yy, xx = np.mgrid[:RES, :RES]
    region = ((xx - 200) / 150) ** 2 + ((yy - 225) / 120) ** 2 < 1
    lab, k = ndimage.label((lum < 120) & (lum > 5) & region)
    comps = []
    for i in range(1, k + 1):
        s = lab == i
        if s.sum() < 300: continue
        ys, xs = np.nonzero(s); comps.append(dict(x0=int(xs.min()), x1=int(xs.max()), y0=int(ys.min()), y1=int(ys.max()), n=int(s.sum()), mask=s))
    eyes = [c for c in comps if 0.8 < (c['y1'] - c['y0']) / max(1, c['x1'] - c['x0']) < 2.5 and 160 < (c['y0'] + c['y1']) / 2 < 230 and c['x1'] - c['x0'] < 40]
    eyes = sorted(eyes, key=lambda c: c['x0'])[:2]
    ey = np.mean([(e['y0'] + e['y1']) / 2 for e in eyes])
    brows = [c for c in comps if (c['x1'] - c['x0']) > 35 and ey - 70 < (c['y0'] + c['y1']) / 2 < ey - 15]
    brows = sorted(brows, key=lambda c: c['n'], reverse=True)[:2]; brows = sorted(brows, key=lambda c: c['x0'])
    mouths = [c for c in comps if (c['x1'] - c['x0']) > 45 and (c['y1'] - c['y0']) < 30 and (c['y0'] + c['y1']) / 2 > ey + 60]
    mouth = sorted(mouths, key=lambda c: c['n'], reverse=True)[0]
    return eyes, brows, mouth

def main(path):
    n = os.path.basename(path).split('.')[0]; base = os.path.dirname(path)
    m = Model(path); d, buf, acc = load(path); UV = acc(m.A['TEXCOORD_0']); N = acc(m.A['NORMAL'])
    tex = [i['uri'].split('?')[0] for i in d['images'] if 'basecolor' in i['uri']][0]
    img = np.asarray(Image.open(os.path.join(base, tex)).convert('RGB'))
    face, X, Y, f, sd, up = project(m, UV, N, img)
    eyes, brows, mouth = features(face)
    feat = np.zeros((RES, RES), np.uint8)
    for c in eyes + brows + [mouth]: feat[c['mask']] = 255
    feat = cv2.dilate(feat, np.ones((9, 9), np.uint8))
    clean = cv2.inpaint(cv2.cvtColor(face, cv2.COLOR_RGB2BGR), feat, 9, cv2.INPAINT_TELEA)
    clean = cv2.GaussianBlur(clean, (0, 0), 1.2); clean = cv2.cvtColor(clean, cv2.COLOR_BGR2RGB)
    alpha = cv2.GaussianBlur(cv2.dilate(feat, np.ones((13, 13), np.uint8)).astype(np.float32), (0, 0), 4)
    alpha = np.clip(alpha / 255 * 1.4, 0, 1)
    rgba = np.dstack([clean, (alpha * 255).astype(np.uint8)])
    Image.fromarray(rgba, 'RGBA').save(os.path.join(base, n + '_face.png'))
    # 貼片網格：臉正面、主要跟著頭動、在投影框內的三角形
    hi = m.jn.index('Head'); wh = m.Wf[:, hi]
    inbox = (X > 2) & (X < RES - 2) & (Y > 2) & (Y < RES - 2)
    near = np.zeros(RES * RES, bool)
    # 只取五官附近（含表情會畫到的範圍）：眼睛上方到嘴巴下方、兩眼外側
    ex0 = min(c['x0'] for c in eyes + brows) - 45; ex1 = max(c['x1'] for c in eyes + brows) + 45
    ey0 = min(c['y0'] for c in brows) - 40; ey1 = mouth['y1'] + 50
    sel = (wh > 0.9) & inbox & (X > ex0) & (X < ex1) & (Y > ey0) & (Y < ey1) & (f > 0.03) & ((N @ m.fwd) > 0.2)
    tri = np.where(sel[m.I].all(1))[0]
    used = np.unique(m.I[tri]); remap = -np.ones(len(m.P), int); remap[used] = np.arange(len(used))
    meta = dict(
        version=1, res=RES, headJoint='Head',
        verts=used.tolist(), tris=remap[m.I[tri]].ravel().tolist(),
        uv=np.round(np.stack([X[used] / RES, 1 - Y[used] / RES], 1), 5).ravel().tolist(),
        eyes=[dict(cx=(c['x0'] + c['x1']) / 2, cy=(c['y0'] + c['y1']) / 2, w=c['x1'] - c['x0'], h=c['y1'] - c['y0']) for c in eyes],
        brows=[dict(x0=c['x0'], x1=c['x1'], y0=c['y0'], y1=c['y1']) for c in brows],
        mouth=dict(cx=(mouth['x0'] + mouth['x1']) / 2, cy=(mouth['y0'] + mouth['y1']) / 2, w=mouth['x1'] - mouth['x0'], h=mouth['y1'] - mouth['y0']),
        color=dict(feature=np.round(np.mean([face[c['mask']].mean(0) for c in eyes], 0)).tolist(), skin=np.round(np.median(clean[feat > 0], 0)).tolist())
    )
    json.dump(meta, open(os.path.join(base, n + '_face.json'), 'w'), separators=(',', ':'))
    print(n, '貼片頂點', len(used), '三角形', len(tri), '眼', [(e['cx'], e['cy']) for e in meta['eyes']], '嘴', meta['mouth'])
    Image.fromarray(face).save('/tmp/%s_faceproj.png' % n); Image.fromarray(clean).save('/tmp/%s_faceclean.png' % n)

if __name__ == '__main__':
    for p in sys.argv[1:]: main(p)

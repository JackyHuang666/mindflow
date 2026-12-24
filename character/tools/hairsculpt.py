# -*- coding: utf-8 -*-
"""照參考圖雕塑八款黏土風髮型（離線）。
座標：以頭顱為單位球（x 前、y 上、z 左右），輸出後再乘上各角色頭顱半徑，所以每個角色都剛好貼合。
做法：髮束＝沿曲線的扁橢圓管（距離場），平滑相接成一整塊黏土 → 取等值面 → 簡化。
"""
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
H = .035
LO = np.array([-2.35, -1.62, -1.85]); HI = np.array([1.75, 1.85, 1.85])
AX = [np.arange(LO[i], HI[i], H) for i in range(3)]
G = np.stack(np.meshgrid(*AX, indexing='ij'), -1).astype(np.float32)
SH = G.shape[:3]

def D(az, el):
    a, e = np.radians(az), np.radians(el); return np.array([np.cos(e) * np.cos(a), np.sin(e), np.cos(e) * np.sin(a)])
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def curve(pts, n=16):
    """Catmull-Rom"""
    P = np.array(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []; m = len(P) - 3
    for u in np.linspace(0, m - 1e-6, n):
        i = int(u); t = u - i; a, b, c, d = P[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)

class Clay:
    def __init__(s): s.d = np.full(SH, 9., np.float32)
    def add(s, f, k=.05): s.d = smin(s.d, f.astype(np.float32), k); return s
    def lock(s, pts, w, h, k=.035, n=16, center=(0, 0, 0), blunt=False):
        """髮束：pts 曲線、w 寬（沿線陣列）、h 厚。blunt＝尾端平切"""
        C = curve(pts, n); t = np.linspace(0, 1, n)
        w = np.interp(t, np.linspace(0, 1, len(w)), w); h = np.interp(t, np.linspace(0, 1, len(h)), h); m = max(w.max(), h.max()) + .16
        a = np.maximum(((C.min(0) - m - LO) / H).astype(int), 0); b = np.minimum(((C.max(0) + m - LO) / H).astype(int) + 1, SH)
        sl = tuple(slice(a[i], b[i]) for i in range(3)); P = G[sl]; best = np.full(P.shape[:3], 9., np.float32); c = np.array(center)
        for i in range(n - 1):
            A, B = C[i], C[i + 1]; T = B - A; L = T @ T + 1e-9; q = P - A.astype(np.float32); u = np.clip((q @ T.astype(np.float32)) / L, 0, 1)
            e = q - u[..., None] * T.astype(np.float32); N = (A + B) / 2 - c; Tn = T / np.sqrt(L); N = N - (N @ Tn) * Tn; N /= np.linalg.norm(N) + 1e-9; S = np.cross(Tn, N)
            ww = w[i] + (w[i + 1] - w[i]) * u; hh = h[i] + (h[i + 1] - h[i]) * u
            es, en, et = e @ S.astype(np.float32), e @ N.astype(np.float32), e @ Tn.astype(np.float32)
            r = np.sqrt((es / ww) ** 2 + (en / hh) ** 2 + (et / np.minimum(ww, hh) / (.45 if blunt else 1)) ** 2)
            best = np.minimum(best, (r - 1) * np.minimum(ww, hh))
        s.d[sl] = smin(s.d[sl], best, k); return s
    def cut(s, f, k=.03): s.d = -smin(-s.d, f.astype(np.float32), k); return s        # f 為負的地方挖掉

R_ = np.linalg.norm(G, axis=-1); AZ = np.degrees(np.arctan2(np.abs(G[..., 2]), G[..., 0])); Y = G[..., 1]

def cap(hl, t=.07, k=.05):
    """貼頭皮的底：hl＝[(方位角, 髮際線高度)…]（左右對稱）"""
    a, y = zip(*hl); line = np.interp(AZ, a, y); return -smin(-(R_ - 1 - t), -(line - Y) * .8, k)
UPDO = [(0, .56), (45, .50), (60, .30), (70, .05), (78, -.05), (84, .08), (99, .04), (107, -.36), (122, -.56), (145, -.70), (180, -.75)]
MEN = [(0, .62), (45, .56), (58, .40), (64, .12), (74, -.12), (82, .03), (104, .02), (116, -.34), (140, -.58), (180, -.64)]

def bangs(c, y=.40, r=1.18, n=5, span=50):
    """齊瀏海：圓滑的一片，再切出 V 形開口，分成幾束厚髮片，尾端平"""
    azs = np.degrees(np.arctan2(G[..., 2], G[..., 0])); rr = r + .015 * ss(.95, .5, Y) - .05 * ss(.80, 1.12, Y)
    ln = y - .06 * (np.abs(azs) / span) ** 2 + np.interp(azs, [-52, -31, -30, -12, -11, 11, 12, 30, 31, 52], [.0, .0, -.03, -.03, .0, .0, -.025, -.025, .01, .01]); d = -smin(-(R_ - rr), -(ln - Y), .10); d = -smin(-d, -(np.abs(azs) - span - 7) * .02, .05); d = np.maximum(d, -G[..., 0] - .1)
    c.add(d, .05); rng = np.random.RandomState(4); bs = [-52, -30, -11, 12, 31, 52]
    for i, b in enumerate(bs):                                            # 開口：下寬上尖，微微往外斜
        top = y + (.40 if 0 < i < 5 else .55) + rng.uniform(-.06, .05); w = .034 * np.clip((top - Y) / (top - y), 0, 1.3) ** 1.5 + .002 + .05 * ss(y + .09, y - .02, Y)
        c.cut(np.maximum(np.maximum(np.abs(np.radians(azs - b * (1 - .12 * np.clip((Y - y) / .5, 0, 1)))) * 1.1 - w, Y - top), 1.075 - R_), .035)
    for sg in (1, -1):                                                    # 兩側長一點的鬢髮片
        c.lock([D(sg * 44, 74) * 1.07, D(sg * 60, 48) * 1.13, D(sg * 67, 25) * 1.13, D(sg * 70, 5) * 1.09], [.15, .20, .17, .08], [.07, .08, .07, .045], k=.03)

def tendril(c, az=72, y0=.12, y1=-.80, w=.05):
    for sg in (1, -1):
        def z(y, o, r=1.12): return np.array([np.cos(np.radians(az)) * r + o, y, sg * np.sin(np.radians(az)) * r])
        c.lock([z(y0 + .15, 0, 1.07), z(y0 - .1, .01), z(-.22, .05), z(-.45, .03), z(-.62, -.04, 1.14), z(-.74, -.03, 1.20), z(y1, .05, 1.25)], [w * 1.5, w * 1.35, w * 1.15, w, w * .8, w * .55, w * .18], [w, w * .9, w * .85, w * .75, w * .6, w * .45, w * .15], k=.03, n=28)

def bun(c, p, r, twist=1, seed=0):
    """丸子：圓球＋盤繞的刻痕，底部一圈髮圈"""
    p = np.array(p, float); ax = p / np.linalg.norm(p); q = G - p.astype(np.float32); u = np.cross(ax, [0, 1, .2]); u /= np.linalg.norm(u); v = np.cross(ax, u)
    a, b, h = q @ u.astype(np.float32), q @ v.astype(np.float32), q @ ax.astype(np.float32); L = np.linalg.norm(q, axis=-1)
    ang = np.arctan2(b, a) + twist * h * 2.6; g = np.zeros(SH)
    for a0, dep, wd in ((0, .075, .17), (2.0, .055, .14), (3.1, .045, .11), (4.5, .065, .16), (5.5, .035, .10)):
        t = np.abs((ang - a0 - seed + np.pi) % (2 * np.pi) - np.pi); g -= dep * np.exp(-(t / wd) ** 2) * ss(.98 * r, .75 * r, h)
    c.add(L - r - g, .008)
    e = q + (ax * r * .72).astype(np.float32); hh = e @ ax.astype(np.float32); rho = np.linalg.norm(e - hh[..., None] * ax.astype(np.float32), axis=-1)
    c.cut(np.hypot(rho - r * .84, hh - .03) - .035, .02); c.add(np.hypot(rho - r * .80, hh + .055) - .062, .012)

def radial(c, azs, start, y1, r0=1.075, w=1., h=.05, k=.03):
    for a in azs: pass

def back_locks(c, tgt, starts, w=.13, h=.045, k=.03, lift=1.09):
    """從髮際線往髮圈集中的淺髮束"""
    for i, s0 in enumerate(starts):
        s0 = np.array(s0, float); m = s0 + (np.array(tgt) - s0) * .5; m = m / np.linalg.norm(m) * lift
        q1 = s0 * .75 + m * .25; q1 = q1 / np.linalg.norm(q1) * (lift - .01)
        c.lock([s0 / np.linalg.norm(s0) * 1.045, q1, m, np.array(tgt)], [w * .8, w, w * .9, w * .35], [h * .8, h, h, h * .8], k=k)

# ---------------- 八款 ----------------
def ponytail():
    c = Clay().add(cap(UPDO, .06)); tie = D(180, 42) * 1.10
    c.add(cap([(0, .50), (30, .46), (45, .40), (60, .28), (70, .10), (76, .28), (92, .30), (115, .36), (180, .60)], .135), .10)
    st = [D(sg * a, e) for sg in (1, -1) for a, e in ((62, 38), (74, 14), (104, 8), (120, -14), (138, -30), (160, -36))] + [D(180, -38)]
    back_locks(c, tie, st + [D(sg * a, 66) for sg in (1, -1) for a in (25, 80)], w=.16, h=.055)
    o = 16                                                                # 斜瀏海：從分線往兩側掃
    for a, y, w, r in ((2, .52, .10, 1.19), (-11, .46, .12, 1.21), (-25, .40, .135, 1.21), (-39, .33, .14, 1.20), (-52, .24, .14, 1.18), (-63, .10, .13, 1.15), (-70, -.05, .085, 1.11), (31, .47, .12, 1.19), (45, .36, .14, 1.19), (58, .20, .13, 1.16), (69, -.05, .085, 1.11)):
        el = np.degrees(np.arcsin(y / r)); sg = np.sign(a - o); c.lock([D(o, 66) * 1.12, D(o + (a - o) * .35, 60) * 1.19, D(o + (a - o) * .75, 45 - abs(a) * .12) * r, D(a + 3 * sg, el) * (r - .03)], [.09, w, w * 1.08, w * .50], [.07, .10, .10, .06], k=.02)
    ax = np.array([[-.84, .74], [-1.06, 1.02], [-1.38, 1.02], [-1.56, .62], [-1.50, .12], [-1.60, -.38], [-1.54, -.84], [-1.38, -1.18]])   # 馬尾：高高紮起、長波浪
    cen = lambda t: np.array([np.interp(t, np.linspace(0, 1, 8), ax[:, 0]), np.interp(t, np.linspace(0, 1, 8), ax[:, 1])])
    for j, ph in enumerate(np.linspace(0, 2 * np.pi, 9, endpoint=False)):
        P = []
        for t in np.linspace(0, 1, 11):
            x, y = cen(t); rad = np.interp(t, [0, .12, .3, .6, .85, 1], [.10, .27, .36, .33, .25, .06]); f = ph + .35 * np.sin(t * 7)
            d = cen(min(1, t + .04)) - cen(max(0, t - .04)); d /= np.linalg.norm(d); n2 = np.array([-d[1], d[0]])
            q = np.array([x, y]) + n2 * np.cos(f) * rad * .72; P.append([q[0] + .10 * np.sin(t * 14 + .4) * min(1, t * 3), q[1], np.sin(f) * rad * 1.05])
        c.lock(P, [.07, .105, .125, .13, .13, .125, .12, .11, .10, .08, .03], [.08, .12, .14, .15, .15, .14, .13, .12, .11, .09, .03], k=.008, n=34, center=(-1.25, .05, 0))
    e = G - (D(180, 45) * 1.13).astype(np.float32); d = np.array([-.70, .71, 0], np.float32); hh = e @ d; rho = np.linalg.norm(e - hh[..., None] * d, axis=-1)
    c.add(np.hypot(rho - .20, hh) - .07, .015); return c

def curtain(c, azs, y1, r=1.2, w=.16, h=.09, seed=1, k=.028, tip=.8, inn=.10):
    rng = np.random.RandomState(seed)
    for a in azs:
        q = rng.uniform(-1, 1, 3); rr = r + .012 * q[0]; f = lambda y, r0: np.array([np.cos(np.radians(a)) * r0, y, np.sin(np.radians(a)) * r0]); ww = w * (1 + .3 * q[1])
        c.lock([D(a, 84) * 1.05, D(a, 58) * 1.10, D(a, 32) * 1.13, f(.12, rr - .03), f(-.35, rr), f(y1 + .22, rr), f(y1 + .02 * q[2], rr - inn)], [ww * .4, ww * .85, ww, ww * 1.02, ww * 1.05, ww * 1.02, ww * tip], [.05, .065, .07, h, h, h, h * .8], k=k, n=20, blunt=True)

def bob():
    c = Clay().add(cap(UPDO, .07)); curtain(c, np.linspace(103, 257, 17), -1.02, r=1.19, w=.108, h=.11, k=.012)
    for sg in (1, -1):
        for a in (74, 88, 100): c.lock([D(sg * a, 80) * 1.06, D(sg * a, 52) * 1.12, D(sg * a, 30) * 1.14, D(sg * (a + 4), 13) * 1.10], [.08, .15, .16, .15], [.06, .07, .07, .06], k=.05)
    bangs(c); return c

def buns2():
    c = Clay().add(cap(UPDO, .065)); p = lambda sg: np.array([-.24, .90, sg * .90])
    for sg in (1, -1):
        st = [D(sg * a, e) for a, e in ((70, 30), (108, 10), (122, -10), (140, -24), (160, -31), (174, -33), (174, 0), (174, 34), (172, 66))]
        t = p(sg) / np.linalg.norm(p(sg)) * 1.08; back_locks(c, t, st, w=.17, h=.04)
        bun(c, p(sg), .40, twist=sg, seed=.5)
    c.cut(np.maximum(np.hypot(G[..., 2], np.maximum(0, G[..., 0] + .15)) - .016, 1.03 - R_), .03)      # 後面中分線
    bangs(c); tendril(c); return c

def buns_low():
    c = Clay().add(cap([(0, .56), (45, .50), (60, .30), (70, .05), (78, -.05), (84, .08), (99, .03), (107, -.45), (140, -.74), (180, -.78)], .125, .08)); p = lambda sg: np.array([-.52, -.62, sg * 1.00])
    for sg in (1, -1):
        st = [D(sg * a, e) for a, e in ((30, 74), (60, 58), (80, 40), (96, 26), (120, 70), (150, 60), (172, 45), (174, 15), (174, -12), (172, -36))]
        t = p(sg) / np.linalg.norm(p(sg)) * 1.10; back_locks(c, t, st, w=.17, h=.045, k=.02, lift=1.145)
        bun(c, p(sg), .37, twist=sg, seed=1.4)
        c.lock([np.array([-.45, -.80, sg * .92]), np.array([-.36, -1.02, sg * .98]), np.array([-.40, -1.17, sg * 1.04]), np.array([-.52, -1.24, sg * 1.13])], [.07, .06, .045, .012], [.05, .045, .035, .01], k=.03)
    c.cut(np.maximum(np.hypot(G[..., 2], np.maximum(0, G[..., 0] + .15)) - .014, 1.06 - R_), .03)
    bangs(c, r=1.18); tendril(c, w=.045); return c

def pomp():
    c = Clay(); rng = np.random.RandomState(2)
    for i, z in enumerate((-.80, -.60, -.38, -.13, .13, .38, .60, .80)):   # 由前往後梳的厚髮束
        q = rng.uniform(-1, 1); a = abs(z); xf = np.sqrt(1.10 - z * z); e = 1 - .30 * (a / .8) ** 3; zz = np.sign(z) * (a * .96 if a > .7 else a)
        P = [[xf * .90, .60 - .12 * a, z * .97], [xf * 1.10, .84 * e, z * 1.02], [xf * 1.02, 1.12 * e, z * 1.02], [xf * .55, 1.27 * e + .02 * q, z * .98 - .02], [-.10, 1.23 * e, z * .92 - .05], [-.62, .98 * e, z * .76 - .09], [-.98, .46, z * .48 - .12]]
        c.lock(P, [.13, .155, .160, .155, .145, .13, .06], [.09, .12, .14, .135, .11, .08, .035], k=.03, n=24, center=(0, .1, 0))
    c.add(cap([(0, .62), (45, .56), (70, .52), (110, .42), (180, .34)], .13), .10)
    x, z = G[..., 0], np.abs(G[..., 2]); c.d = np.where(x > 0, -smin(-c.d, -((.60 - .16 * z ** 2) - Y), .12), c.d); c.d = c.d.astype(np.float32); c.add(cap(MEN, .035), .02)
    return c

def spiky():
    c = Clay().add(cap(MEN, .04)); c.add(cap([(0, .66), (45, .60), (60, .45), (90, .30), (180, .20)], .11), .08); rng = np.random.RandomState(11); N = 62; ga = 137.508
    for i in range(N):                                                    # 一層層的短尖髮束，尾端翹起
        s = i / (N - 1); el = 78 - 64 * s ** .85; az = i * ga + rng.uniform(-8, 8); a = (az + 180) % 360 - 180
        if abs(a) < 62 and el < 40: continue
        if el > 50:                                                       # 頭頂：往上翹的短刺
            c.lock([D(az, el + 6) * 1.04, D(az, el) * 1.20, D(az + rng.uniform(-9, 9), el - 9) * rng.uniform(1.36, 1.44)], [.17, .125, .016], [.13, .10, .016], k=.03, n=10); continue
        L = rng.uniform(26, 34); tw = rng.uniform(-14, 14) / max(.35, np.cos(np.radians(el))); up = 1.24
        c.lock([D(az, el) * 1.09, D(az + tw * .4, el - L * .4) * 1.19, D(az + tw * .8, el - L * .8) * (up - .04), D(az + tw, el - L) * (up + .03)], [.12, .15, .105, .012], [.07, .085, .06, .012], k=.018, n=12)
    for a, y, t in ((-60, .12, -7), (-46, .28, -8), (-32, .34, 5), (-17, .24, -7), (-3, .34, 6), (11, .25, 7), (26, .34, -5), (41, .26, 8), (56, .12, 6)):
        el = np.degrees(np.arcsin(y / 1.17)); c.lock([D(a * .6, 74) * 1.10, D(a * .9, 56) * 1.18, D(a, 40) * 1.19, D(a + t, el) * 1.15], [.11, .15, .14, .016], [.08, .10, .09, .016], k=.016, n=14)
    return c

def neat():
    """側分：分線一側推短，另一側整片圓滑往旁邊梳"""
    c = Clay().add(cap(MEN, .04)); x, y, z = G[..., 0], Y, G[..., 2]; zp = .50 + .10 * ss(.6, -.6, x)
    sa = np.degrees(np.arctan2(-z, x)); line = np.interp(sa, [-180, -60, -30, 0, 30, 55, 75, 100, 140, 180], [.62, .62, .60, .58, .54, .44, .34, .32, .42, .62])
    th = 1.15 + .07 * ss(.1, .9, x) + .035 * ss(.7, 1.0, y); s_ = (x + .28 * z) * 9.5 + .5 * np.sin(z * 2)
    th = th - .020 * np.exp(-(((s_ / np.pi) % 1 - .5) / .13) ** 2) * ss(.55, .8, y) - .012 * np.exp(-(((s_ / np.pi * 2.3 + .4) % 1 - .5) / .15) ** 2) * ss(.5, .8, y)
    d = -smin(-(R_ - th), -(line - y), .13); d = -smin(-d, -(z - zp), .07); c.add(d, .03); return c

def wavy():
    c = Clay().add(cap([(0, .72), (30, .66), (60, .42), (74, .10), (84, .08), (104, .04), (114, -.5), (140, -.70), (180, -.72)], .10)); rng = np.random.RandomState(8)
    def wave(a0, a1, y1, r, w, flip, ph, am=.085, h=.105, k=.010):
        P = []
        for t in np.linspace(0, 1, 11):
            y = np.interp(t, [0, .22, .45, 1], [1.04, .92, .45, y1]); rr = np.interp(t, [0, .22, .45, .82, 1], [1.10, 1.15, r, r - .03, r + flip])
            a = np.radians(a0 + (a1 - a0) * min(1, t * 2.2)) + am * np.sin(t * 11 + ph) * min(1, t * 2.5); hr = np.sqrt(max(.0, rr ** 2 - max(0, y) ** 2)) if y > 0 else rr
            P.append([np.cos(a) * hr, y, np.sin(a) * hr])
        c.lock(P, [w * .6, w * .9, w, w, w, w, w, w * .95, w * .8, w * .5, w * .1], [.06, .08, h, h, h, h, h, h * .9, h * .8, h * .5, .015], k=k, n=30)
    hz = np.hypot(G[..., 0], G[..., 2]); c.add(np.maximum(np.maximum(np.maximum(np.abs(hz - 1.05) - .055, Y - .15), -.80 - Y), (103 - AZ) * .02), .06)      # 後面底層
    for a in np.linspace(97, 263, 14): wave(180 + (a - 180) * .55, a, -1.0 + rng.uniform(-.07, .07), 1.16, .125, .18, a * .06)
    for a in np.linspace(112, 248, 9): wave(180 + (a - 180) * .55, a, -.60 + rng.uniform(-.12, .12), 1.24, .115, .05, a * .06 + 1)
    for sg in (1, -1):                                                    # 中分瀏海往兩側掃、尾端外翹
        for a1, y1, r, fl, w in ((104, .10, 1.24, .24, .15), (92, .02, 1.25, .28, .16), (80, .03, 1.25, .28, .165), (66, .12, 1.23, .22, .16), (55, .12, 1.21, .18, .14), (46, .30, 1.19, .08, .09)):
            m = lambda u, v, rr: D(sg * u, v) * rr
            s0 = np.interp(a1, [55, 104], [0, 1]); x0 = .56 - .85 * s0; y0 = np.sqrt(1 - x0 * x0)
            p0 = np.array([x0, y0 * 1.05, sg * .03]); hi = np.array([x0 * 1.08 + .06 * (1 - s0), y0 * 1.14, sg * .22])
            c.lock([p0, hi, m(a1 * .60, 52, 1.19), m(a1 * .84, 34, 1.22), m(a1 * .97, 18, r), m(a1 + 3, 6, r + .03), m(a1 + 8, np.degrees(np.arcsin(y1 / 1.5)), r + fl)], [w * .6, w * .95, w * 1.08, w * 1.08, w * .95, w * .6, .014], [.08, .11, .12, .115, .10, .065, .012], k=.016, n=28)
    return c

STY = {'馬尾': ponytail, '瀏海鮑伯': bob, '雙丸子': buns2, '側邊低丸子': buns_low, '側分油頭': pomp, '尖刺短髮': spiky, '俐落短髮': neat, '波浪中長髮': wavy}

def fade_of(zh, P):
    """男生兩側推短：越低越透出膚色（0＝全髮色、1＝膚色）"""
    if zh not in ('側分油頭', '尖刺短髮', '俐落短髮'): return np.zeros(len(P))
    r = np.linalg.norm(P, axis=1); thin = 1 - ss(1.045, 1.085, r); y = P[:, 1]
    return thin * (.12 + .26 * (1 - ss(-.60, .10, y)))

def build(zh, tris=11000):
    from skimage.measure import marching_cubes
    import fast_simplification as fs
    c = STY[zh](); d = np.maximum(c.d, .955 - R_); d = gaussian_filter(d, .55)
    V, F, _, _ = marching_cubes(d, 0); F = F[:, ::-1] if False else F
    cen = LO + V[F].mean(1) * H; F = F[np.linalg.norm(cen, axis=1) > .985]        # 內側看不到的面不要
    u, inv = np.unique(F, return_inverse=True); V = V[u]; F = inv.reshape(-1, 3)
    if len(F) > tris: V, F = fs.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=1 - tris / len(F), agg=7)
    V = np.array(V, float); F = np.array(F); g = np.stack([map_coordinates(q, V.T, order=1, mode='nearest') for q in np.gradient(gaussian_filter(d, .4))], 1)
    N = g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]; fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if (fn * N[F].mean(1)).sum() < 0: F = F[:, ::-1]
    # 陰影：沿法線往外幾個距離看距離場被擋多少（距離場環境遮蔽，含頭與臉）
    scene = np.minimum(d, R_ - .97); occ = np.zeros(len(V))
    for s, w in ((.05, 1.), (.10, .8), (.18, .6), (.30, .45)): occ += w * np.clip(s - map_coordinates(scene, (V + N * s / H).T, order=1, mode='nearest'), 0, s) / s
    A = np.clip(1 - occ / 2.85 * 1.55, 0, 1); P = LO + V * H
    return P, N, F, A, fade_of(zh, P)

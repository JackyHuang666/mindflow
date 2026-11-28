"""產生 3D 全景的寫實細節貼圖（全部程式計算，無外部素材）。
執行：python3 world/tools/gen_textures.py   → 輸出到 world/tex/
細節貼圖打包成一張 RGB：R＝明暗變化、G＝高度（凹凸）、B＝粗糙度。全部可無縫重複。"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import os, math
OUT = os.path.join(os.path.dirname(__file__), '..', 'tex')
N = 512
rng = np.random.default_rng(7)

def pnoise(n, cells, seed):
    """週期性平滑雜訊：小格亂數經 FFT 補零放大，天生可無縫重複"""
    r = np.random.default_rng(seed).standard_normal((cells, cells))
    F = np.fft.fftshift(np.fft.fft2(r)); P = np.zeros((n, n), complex); o = (n - cells) // 2
    P[o:o + cells, o:o + cells] = F
    out = np.real(np.fft.ifft2(np.fft.ifftshift(P)))
    return (out - out.min()) / (out.max() - out.min() + 1e-9)

def fbm(n, base, octaves, seed, gain=0.5):
    acc = np.zeros((n, n)); amp = 1; tot = 0
    for i in range(octaves):
        acc += pnoise(n, min(n, base * 2 ** i), seed + i) * amp; tot += amp; amp *= gain
    return acc / tot

def pack(alb, h, rough, name):
    a = np.dstack([alb, h, rough]); Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, name), quality=90)

def blocks(rows, cols, stagger, gap, seed):
    """磚塊：回傳每像素的磚塊 id 與到縫的距離（0..1）"""
    yy, xx = np.mgrid[0:N, 0:N] / N
    r = np.floor(yy * rows); off = (r % 2) * 0.5 / cols if stagger else 0
    xs = (xx + off) % 1.0; c = np.floor(xs * cols)
    fy = (yy * rows) % 1; fx = (xs * cols) % 1
    d = np.minimum(np.minimum(fx, 1 - fx) * (N / cols), np.minimum(fy, 1 - fy) * (N / rows))   # 到縫的像素距離
    edge = np.clip(d / gap, 0, 1)
    ids = (r * 97 + c * 31) % 1000
    return ids, edge

# 1) 石牆（建築外牆）：交錯石塊、灰縫、表面細紋
ids, edge = blocks(4, 2, True, 6, 1)
var = (np.sin(ids * 12.9898) * 43758.5453) % 1
n1 = fbm(N, 8, 5, 10); n2 = fbm(N, 32, 3, 20)
h = edge ** 0.5 * (0.85 + 0.15 * n1) - (1 - edge) * 0.2 + n2 * 0.03
alb = 0.9 + var * 0.07 + (n1 - 0.5) * 0.06 - (1 - edge) * 0.2
pack(alb, h, 0.55 + n2 * 0.3 + (1 - edge) * 0.2, 'd_wall.jpg')

# 2) 地磚（廣場、步道）：1 公尺方磚 2×2、細縫、大理石紋
ids, edge = blocks(2, 2, False, 3, 2)
var = (np.sin(ids * 78.233) * 43758.5453) % 1
yy, xx = np.mgrid[0:N, 0:N] / N
warp = fbm(N, 4, 5, 30)
vein = np.abs(np.sin((xx + yy * 0.6 + warp * 1.6 + var) * math.pi * 3)) ** 0.15
alb = 0.9 + var * 0.06 - (1 - vein) * 0.22 - (1 - edge) * 0.3
h = edge ** 0.35 * 0.9 + fbm(N, 64, 2, 40) * 0.05
pack(alb, h, 0.25 + (1 - vein) * 0.2 + (1 - edge) * 0.5, 'd_floor.jpg')

# 3) 屋瓦：魚鱗瓦一排排
yy, xx = np.mgrid[0:N, 0:N] / N
rows = 10; cols = 8
ry = yy * rows; r = np.floor(ry); fy = ry % 1
xs = (xx * cols + (r % 2) * 0.5) % 1
scal = np.sqrt((xs - 0.5) ** 2 * 1.6 + (fy) ** 2)
h = np.clip(1 - scal, 0, 1) ** 0.6
alb = 0.8 + h * 0.2 + (fbm(N, 16, 3, 50) - 0.5) * 0.15
pack(alb, h, 0.4 + (1 - h) * 0.3, 'd_roof.jpg')

# 4) 岩層（浮島底部）：層理、裂縫
yy, xx = np.mgrid[0:N, 0:N] / N
w = fbm(N, 4, 5, 60)
strata = 0.5 + 0.5 * np.sin((yy * 9 + w * 2.2) * math.pi * 2)
cr = fbm(N, 16, 4, 70); cracks = np.clip(1 - np.abs(cr - 0.5) * 18, 0, 1)
h = strata * 0.5 + fbm(N, 16, 5, 80) * 0.5 - cracks * 0.4
pack(0.75 + h * 0.3 - cracks * 0.3, h, 0.8 + cracks * 0.2, 'd_rock.jpg')

# 5) 水波法線（給水池、噴泉）
h = fbm(N, 8, 5, 90, 0.55)
gy, gx = np.gradient(h); k = 6
nx, ny = -gx * N / k, -gy * N / k; nz = np.ones_like(h)
L = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
Image.fromarray(((np.dstack([nx / L, ny / L, nz / L]) * 0.5 + 0.5) * 255).astype(np.uint8)).save(os.path.join(OUT, 'n_water.jpg'), quality=92)

# 6) 葉片貼圖（透空）：一簇簇葉子，綠葉與櫻花各一張
def leafcard(name, cols, n, seed, petal=False):
    S = 512; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); r = np.random.default_rng(seed)
    for i in range(n):
        cx, cy = r.normal(S / 2, S * 0.2, 2); cx = np.clip(cx, 40, S - 40); cy = np.clip(cy, 40, S - 40)
        dist = math.hypot(cx - S / 2, cy - S / 2) / (S * 0.5)
        col = cols[r.integers(len(cols))]; shade = 0.7 + 0.3 * (1 - dist) * r.uniform(0.6, 1.1)
        c = tuple(int(min(255, v * shade)) for v in col)
        ang = r.uniform(0, math.pi * 2); L = r.uniform(18, 34) * (0.7 if petal else 1); W = L * (0.75 if petal else 0.42)
        pts = []
        for t in np.linspace(0, math.pi * 2, 18):
            px = math.cos(t) * L; py = math.sin(t) * W * (1 - 0.35 * math.cos(t)) if not petal else math.sin(t) * W
            pts.append((cx + px * math.cos(ang) - py * math.sin(ang), cy + px * math.sin(ang) + py * math.cos(ang)))
        d.polygon(pts, fill=c + (255,))
        if not petal: d.line([(cx - L * 0.8 * math.cos(ang), cy - L * 0.8 * math.sin(ang)), (cx + L * 0.8 * math.cos(ang), cy + L * 0.8 * math.sin(ang))], fill=tuple(int(v * 0.8) for v in c) + (255,), width=2)
    # 外圈淡出，卡片邊緣不會看到直線
    a = np.asarray(im).astype(np.float32); yy, xx = np.mgrid[0:S, 0:S]; rr = np.hypot(xx - S / 2, yy - S / 2) / (S / 2)
    a[..., 3] *= np.clip((1.02 - rr) / 0.12, 0, 1)
    Image.fromarray(a.astype(np.uint8)).save(os.path.join(OUT, name), optimize=True)
leafcard('leaves.png', [(86, 150, 52), (118, 178, 66), (64, 122, 46), (150, 196, 84), (100, 160, 60)], 520, 5)
leafcard('petals.png', [(255, 196, 220), (250, 170, 200), (255, 220, 235), (240, 150, 190), (255, 255, 255)], 700, 6, True)
print('ok', sorted(os.listdir(OUT)))

"""把 monster_bake.py 烘焙出來的 2K png 轉成遊戲用的 webp：電腦版（名稱.webp）與手機版（名稱_s.webp）
  python3 monster_textures.py 烘焙資料夾 輸出資料夾 [原始紫色貼圖.png 舊五色貼圖資料夾]
水晶守護獸五色：從「原始紫色貼圖 ↔ 已核可的五色貼圖」逐像素學出換色對照表（33×33×33），套到新的紫色貼圖，顏色和原本一致"""
import sys, os, numpy as np, cv2
from scipy.ndimage import gaussian_filter, map_coordinates
HD = dict(color=2048, normal=1024, emit=512); LOW = dict(color=1024, normal=512, emit=256); N = 33
def lut(src, dst):
    s = src.reshape(-1, 3).astype('f8') / 255 * (N - 1); d = dst.reshape(-1, 3).astype('f8') - src.reshape(-1, 3); i = np.floor(s).astype(int); fr = s - i; w = np.zeros((N,) * 3); a = np.zeros((N,) * 3 + (3,))
    for c in range(8):                                         # 三線性權重累加「顏色差」，空格由鄰近的格子補
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); k = np.minimum(i + o, N - 1); q = np.where(o, fr, 1 - fr).prod(1); np.add.at(w, tuple(k.T), q)
        for ch in range(3): np.add.at(a[..., ch], tuple(k.T), q * d[:, ch])
    num, den = a + 0, w + 0
    for sg in (.5, 1, 2, 4, 8): g = gaussian_filter(w, sg); f = 1e-2 ** sg; num += f * np.stack([gaussian_filter(a[..., c], sg) for c in range(3)], -1); den += f * g
    return num / np.maximum(den, 1e-300)[..., None]
def apply(L, im): p = im.reshape(-1, 3).astype('f8').T / 255 * (N - 1); return np.clip(im + np.stack([map_coordinates(L[..., c], p, order=1) for c in range(3)], -1).reshape(im.shape), 0, 255).round().astype('u1')
def save(im, path, size, q): im = cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA) if im.shape[0] != size else im; cv2.imwrite(path, im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(os.path.basename(path), size, os.path.getsize(path) // 1024, 'KB')
def main(src, out, purple=None, old=None):
    for f in sorted(os.listdir(src)):
        if not f.endswith('_2k.png'): continue
        nm, kind, _ = f[:-4].rsplit('_', 2); im = cv2.imread(f'{src}/{f}', cv2.IMREAD_UNCHANGED); ims = {f'{nm}_{kind}': im}; hd = HD[kind]; q = 92 if kind == 'normal' else 86
        if nm == 'guard' and kind == 'color':
            p = cv2.resize(cv2.imread(purple), (1024, 1024), interpolation=cv2.INTER_AREA); ims = {}; hd = 1536   # 五隻同時出現在水晶洞窟，貼圖記憶體要省
            for k in ('earth', 'water', 'fire', 'wind', 'light'): t = cv2.imread(f'{old}/guard_color_{k}.jpg'); L = lut(p, t); print(k, '換色誤差（0–255）', abs(apply(L, p).astype(int) - t).mean().round(2)); ims[f'guard_color_{k}'] = apply(L, im)
        for k, v in ims.items(): save(v, f'{out}/{k}.webp', hd, q); save(v, f'{out}/{k}_s.webp', LOW[kind], q)
if __name__ == '__main__': main(*sys.argv[1:])

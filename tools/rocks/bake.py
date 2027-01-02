"""素材庫石頭的質感圖：兩張 512 可無縫拼接的灰階圖，各裝 3 種表面（R、G、B）。執行：python3 tools/rocks/bake.py
 rock-a：R 裂紋岩（ambientCG Rock030，CC0）、G 苔石起伏（Rock064，CC0）、B 火山氣孔（程式）
 rock-b：R 沉積層理（程式）、G 礦物顆粒（程式）、B 石脈（程式）"""
import numpy as np, os
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
N=512; R=np.random.RandomState(7); D=os.path.join(os.path.dirname(__file__),'../../world/')
def lum(f):
    a=np.asarray(Image.open(D+'tex/cc0/'+f).convert('L').resize((N,N),Image.LANCZOS)).astype(float)
    a-=nd.gaussian_filter(a,60,mode='wrap'); return a
def nz(a,c=2.2): a=(a-a.mean())/a.std(); return np.clip(.5+a/(2*c),0,1)
def noise(s,ax=None): return nz(nd.gaussian_filter(R.rand(N,N),s if ax is None else ax,mode='wrap'),3)
def vor(n,k=2):
    p=R.rand(n,2)*N; q=np.concatenate([p+[i*N,j*N] for i in(-1,0,1) for j in(-1,0,1)]); y,x=np.mgrid[0:N,0:N]
    d,i=cKDTree(q).query(np.c_[y.ravel(),x.ravel()],k); return d.reshape(N,N,k),(i[:,0]%n).reshape(N,N)
yy,xx=np.mgrid[0:N,0:N]
# 氣孔：大小不一的圓洞，洞緣略亮
pore=np.ones((N,N))*.66+(noise(1.2)-.5)*.22+(noise(9)-.5)*.3
for n,r in((70,15),(260,8),(900,4)):
    d,i=vor(n,1) if 0 else (lambda a:(a[0][...,0],a[1]))(vor(n,2)); rr=r*(.45+.75*R.rand(n))[i]; t=d/rr
    pore=np.where(t<1,np.minimum(pore,.10+.42*t**3),pore+.16*np.exp(-((t-1.12)/.14)**2))
# 層理：沿 y 分層，邊界起伏、厚薄不一
w=(nd.gaussian_filter(R.rand(N,N),(14,46),mode='wrap')); w=(w-w.mean())/w.std()*5; yv=(yy+w)%N
e=np.sort(R.rand(26)*N); tone=R.rand(27); tone[-1]=tone[0]; k=np.searchsorted(e,yv); st=.34+.4*tone[k]
gap=np.min(np.abs(((yv[...,None]-e+N/2)%N)-N/2),-1); st*=1-.55*np.exp(-(gap/1.7)**2); st+=(noise(0,(.8,7))-.5)*.3+(noise(1)-.5)*.12
# 顆粒：大小礦物
d,i=vor(5200,2); g=.25+.6*R.rand(5200)[i]; d2,i2=vor(900,2); big=R.rand(900)[i2]; g=np.where(big>.72,.3*g+.7*(.15+.85*R.rand(900)[i2]),g); g*=.72+.28*np.clip((d[...,1]-d[...,0])/2.2,0,1)
# 石脈：扭曲的細線
v=np.zeros((N,N))
for s,a in((34,1.),(18,.6),(9,.32)):
    q=nd.gaussian_filter(R.randn(N,N),s,mode='wrap'); q/=q.std(); v=np.maximum(v,a*np.exp(-(np.abs(q)/.055)**1.1))
v=np.clip(v*(.35+1.1*noise(22)),0,1)
def save(n,c): Image.fromarray((np.clip(np.dstack(c),0,1)*255).astype('uint8')).save(D+'models/rocks/'+n,quality=86,method=6); print(n,os.path.getsize(D+'models/rocks/'+n))
save('rock-a.webp',[nz(lum('rock030_diff_1k.jpg')),nz(lum('rock064_diff_1k.jpg')),pore]); save('rock-b.webp',[np.clip(st,0,1),g,v])

"""松柏圖集：樹皮＋針葉，兩張 1024 圖給全部松柏共用。執行：python3 tools/conifer/bake.py
 conifer-a：RGB 顏色；A＝針葉裁切形狀，樹皮區則是凹縫遮蔽（0.5～1，不會被裁掉）
 conifer-b：RG 法線、B 粗糙度
 版面（左上為原點）：x 0～255 松樹皮、256～511 柏樹皮（上下可無縫拼接）；
 512～767 松枝側面(0～511)、松針俯視(512～767)、松針直立(768～)；768～ 柏枝長片(0～511)、真柏側面(512～767)、真柏俯視(768～)
 全部程式繪製，沒有外部素材。"""
import numpy as np, os, math
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../world/models/plants/')
N=1024; S=4; R=np.random.RandomState(11); U=R.uniform
A=np.zeros((N,N,4)); B=np.zeros((N,N,3)); B[...]=(.5,.5,.8)
# ───── 樹皮 ─────
W=256
def fbm(sy,sx,n=4):
    a=np.zeros((N,W)); k=1.
    for i in range(n): q=nd.gaussian_filter(R.randn(N,W),(sy/2**i,sx/2**i),mode=('wrap','reflect')); a+=k*q/q.std(); k*=.55
    return a/a.std()
yy,xx=np.mgrid[0:N,0:W].astype(float)
def plates(n,asp,warp):
    """沿縱向拉長的裂片；回傳到裂縫的距離與每片亂數"""
    p=np.c_[U(-20,W+20,n),U(0,N,n)]; q=np.concatenate([p+[0,d] for d in(-N,0,N)]); X=xx+fbm(38,20)*warp; Y=yy+fbm(30,30)*warp*1.5
    d,i=cKDTree(q*[1,1/asp]).query(np.c_[X.ravel(),Y.ravel()/asp],2); return (d[:,1]-d[:,0]).reshape(N,W),(i[:,0]%n).reshape(N,W)
def finish(x0,h,col,amp,rough):
    gx=np.gradient(h,axis=1); gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2; n=np.dstack([-gx*amp,gy*amp,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2)[...,None]
    bl=lambda s:nd.gaussian_filter(h,s,mode=('wrap','reflect')); ao=np.clip(1-.55*np.maximum(bl(5)-h,0)*3-.55*np.maximum(bl(14)-h,0)*2.4,0,1)
    A[:,x0:x0+W,:3]=np.clip(col*(.45+.55*ao[...,None]),0,1); A[:,x0:x0+W,3]=.5+.5*ao; B[:,x0:x0+W,0]=.5+.5*n[...,0]; B[:,x0:x0+W,1]=.5+.5*n[...,1]; B[:,x0:x0+W,2]=np.clip(rough,0,1)
mixc=lambda a,b,t:a+(b-a)*np.clip(t,0,1)[...,None]
C=lambda s:np.array([int(s[i:i+2],16) for i in(1,3,5)])/255.
grit=fbm(2.2,.9,2); crack=lambda n,a,w,wd:np.exp(-(plates(n,a,w)[0]/wd)**1.3)      # 細砂粒、細裂紋
# 松：龜甲狀厚裂片，縱向深溝，片上一層層剝落
e,i=plates(74,3.1,7); e2,i2=plates(520,2.2,5); cr=np.clip(e/9,0,1)**.6; fl=np.clip(e2/4,0,1); lay=nd.gaussian_filter(R.rand(520)[i2],(1.6,1.2),mode=('wrap','reflect')); fib=fbm(16,1.5)
k1=crack(330,4.2,5,1.5)*(.4+.6*nd.gaussian_filter(R.rand(N,W),9,mode=('wrap','reflect'))*2); h=cr*.5+.26*lay*cr+.09*fl*cr+.035*fib+.03*grit-.16*k1+.05*fbm(50,22)*cr
t=R.rand(74)[i]; c=mixc(C('#4a3022'),C('#7d6a5b'),.35+.5*lay+.12*fib); c=mixc(c,C('#8a4a30'),(t>.66)*(.18+.42*lay)); c=mixc(c,C('#a39a8c'),np.clip((lay-.62)*5,0,1)*.45*cr+.1*fbm(40,20)); c=c*(1+.10*grit+.10*fib)[...,None]; c=mixc(c,C('#2b1c15'),k1*.6); c=mixc(C('#2a1c15'),c,cr*1.15-.02)
finish(0,h,c,7.5,.97-.16*lay*cr)
# 柏：長條纖維、縱向捲起剝落
e,i=plates(46,11,6); e2,i2=plates(300,14,3); cr=np.clip(e/5,0,1)**.7; st=R.rand(300)[i2]; fib=fbm(46,1.5); fi2=fbm(90,4)
k1=crack(420,16,3,1.1); h=cr*.36+.28*st+.075*fib+.07*fi2+.08*np.clip(e2/2.5,0,1)+.03*grit-.14*k1
c=mixc(C('#4b2c20'),C('#85695a'),.2+.65*st+.14*fib); c=mixc(c,C('#7c3c28'),(R.rand(46)[i]>.6)*(.4-.25*st)); c=mixc(c,C('#aea294'),(st>.78)*.55+.08*fi2); c=c*(1+.10*grit+.13*fib)[...,None]; c=mixc(c,C('#2b1a14'),k1*.55); c=mixc(C('#2a1a14'),c,cr*1.1+.05+.1*st)
finish(256,h,c,7,.96-.14*st)
# ───── 針葉：每根是左右兩半（兩個法線方向）的尖長片，由暗到亮往上疊 ─────
class Cell:
    def __init__(s,w,h): s.w,s.h=w,h; s.a=Image.new('RGBA',(w*S,h*S),(0,0,0,0)); s.b=Image.new('RGB',(w*S,h*S),(128,128,200)); s.da=ImageDraw.Draw(s.a); s.db=ImageDraw.Draw(s.b); s.q=[]
    def add(s,z,x,y,an,L,w,c,bend=0.,rough=.62,blunt=0): s.q.append((z,x,y,an,L,w,c,bend,rough,blunt))
    def put(s,x0,y0):
        for z,x,y,an,L,w,c,bend,ro,bl in sorted(s.q,key=lambda q:q[0]):
            P=[(x,y)]; a=an
            for k in range(3): a+=bend/3; P.append((P[-1][0]+math.cos(a)*L/3,P[-1][1]+math.sin(a)*L/3))
            ws=[w*.8,w,w*.8,w*bl]; nx,ny=-math.sin(an),math.cos(an); T=lambda p:(p[0]*S,(s.h-p[1])*S)
            l=[T((p[0]+nx*q/2,p[1]+ny*q/2)) for p,q in zip(P,ws)]; r=[T((p[0]-nx*q/2,p[1]-ny*q/2)) for p,q in zip(P,ws)]; m=[T(p) for p in P]; c=np.clip(c,0,1)
            for side,sg,lit in((l,1,1.1),(r,-1,.86)):
                po=side+m[::-1]; s.da.polygon(po,fill=tuple(int(v) for v in np.clip(c*lit*255,0,255))+(255,)); s.db.polygon(po,fill=(int(128+sg*nx*78),int(128+sg*ny*78),int(ro*255)))
        a=np.asarray(s.a).astype(float)/255; al=a[...,3:]; f=lambda v:v.reshape(s.h,S,s.w,S,-1).mean((1,3)); k=f(al); rgb=f(a[...,:3]*al)/np.maximum(k,1e-4)
        ii=nd.distance_transform_edt(k[...,0]<.04,return_distances=False,return_indices=True); rgb=rgb[ii[0],ii[1]]; b=f(np.asarray(s.b).astype(float)/255*al+(1-al)*np.array([.5,.5,.7]))      # 透明處填鄰近顏色，縮小不出黑邊
        A[y0:y0+s.h,x0:x0+s.w]=np.dstack([rgb,k]); B[y0:y0+s.h,x0:x0+s.w]=b
G=[C('#16301f'),C('#28492c'),C('#426636'),C('#7f9a4e'),C('#5d7462')]      # 墨綠、深綠、中綠、嫩綠、灰綠
TW=C('#5b4331')
def green(t): t=min(max(t,0),.999)*3; i=int(t); c=G[i]+(G[i+1]-G[i])*(t-i); return c+(G[4]-c)*U(0,.45) if R.rand()<.3 else c
def twig(c,pts,w0,w1,z):
    for k in range(len(pts)-1):
        (x,y),(u,v)=pts[k],pts[k+1]; w=w0+(w1-w0)*k/max(1,len(pts)-1); c.add(z,x,y,math.atan2(v-y,u-x),math.hypot(u-x,v-y)*1.05,w,TW*U(.8,1.15),0,.9,.8)
def path(x,y,an,L,n=6,cur=0.): 
    P=[(x,y)]
    for k in range(n): an+=cur/n+U(-.08,.08); P.append((P[-1][0]+math.cos(an)*L/n,P[-1][1]+math.sin(an)*L/n))
    return P,an
def tuft(c,P,an,n,L,w,sp,z,lum):
    """一段嫩枝上的針束：越靠尾端越貼近枝的方向，向外放射"""
    for k in range(n):
        t=(k+R.rand())/n; f=t*(len(P)-1); i=min(len(P)-2,int(f)); x=P[i][0]+(P[i+1][0]-P[i][0])*(f-i); y=P[i][1]+(P[i+1][1]-P[i][1])*(f-i); s=1 if R.rand()<.5 else -1
        a=an+s*sp*(1.1-.8*t)*abs(R.normal(.62,.3)); front=R.rand(); c.add(z+front,x,y,a,L*U(.72,1.1)*(1-.12*t),w*U(.85,1.15),green(lum+.42*front-.12+.12*t),-s*U(0,.22))
m=7
c=Cell(256,512)                                                         # 松枝側面
P=[(128+9*math.sin(k*.55),4+34.*k) for k in range(13)]; twig(c,P,7,2.5,.5)
for k in range(11):
    f=1.6+k*.95; i=min(11,int(f)); s=1 if k%2 else -1; x,y=P[i]; L=(112-3.2*k)*U(.9,1.1); Q,an=path(x,y,1.57-s*U(.72,1.0),L*.72,4,s*.45); twig(c,Q,3.4,1.8,.6); tuft(c,Q[1:],an,70,50,2.0,1.3,1+.1*k,.28)
tuft(c,P[7:],1.57,100,60,2.0,1.1,2.2,.36); tuft(c,P[3:9],1.57,60,52,2.0,1.35,.2,.12); c.put(512,0)
c=Cell(256,256)                                                         # 松針俯視：數個放射針束
cs=[(128,128)]+[(128+62*math.cos(a)*U(.85,1.1),128+62*math.sin(a)*U(.85,1.1)) for a in np.arange(6)*1.047+.3]
for j,(x,y) in enumerate(cs):
    c.add(.1,128,128,math.atan2(y-128,x-128),math.hypot(x-128,y-128),3.4,TW,0,.9,.7)
    for k in range(74): a=U(0,6.283); q=R.rand(); c.add(1+q+(j==0),x+math.cos(a)*3,y+math.sin(a)*3,a,U(36,54)*(1-.3*q),2.0,green(.2+.5*q),U(-.2,.2))
    for k in range(9): c.add(3.2,x,y,U(0,6.283),U(7,12),3,G[3]*U(.9,1.1))
c.put(512,512)
c=Cell(256,256)                                                         # 松針直立：幾支新梢
for k,(dx,a) in enumerate([(-34,2.15),(34,1.0),(-16,1.82),(18,1.33),(0,1.57)]): P,an=path(128+dx*.4,5,a,128+12*(k>1)+U(-8,14),5,(1.57-a)*.55); twig(c,P,4,2,.5); tuft(c,P[1:],an,84,68,2.1,1.15,1+.35*k,.22+.05*k)
c.put(512,768)
def scale(c,P,an,w,z,lum,L=11):
    """鱗葉＋短刺葉：貼著小枝左右交錯的尖葉"""
    d=sum(math.dist(P[k],P[k+1]) for k in range(len(P)-1)); n=int(d/2.5)
    for k in range(n+1):
        t=k/max(1,n); f=t*(len(P)-1); i=min(len(P)-2,int(f)); x=P[i][0]+(P[i+1][0]-P[i][0])*(f-i); y=P[i][1]+(P[i+1][1]-P[i][1])*(f-i); b=math.atan2(P[i+1][1]-P[i][1],P[i+1][0]-P[i][0])
        for s in(-1,1): c.add(z+t*.3,x,y,b+s*U(.25,.72),L*U(.8,1.2)*(1-.25*t),w*U(.85,1.1),green(lum+.3*t+U(-.14,.14)),-s*.25,.66)
def spray(c,x,y,an,L,dep,z,lum,sp=.62,w=3.6,kids=5):
    P,a=path(x,y,an,L,6,U(-.25,.25)); scale(c,P,a,w,z,lum)
    if dep:
        for k in range(kids): f=(k+.9)/(kids+.6)*6; i=min(5,int(f)); s=1 if k%2 else -1; spray(c,*P[i],an+s*sp*U(.75,1.2),L*(.62-.05*k)*U(.85,1.15),dep-1,z+.25+U(0,.5),lum+.05,sp,w,kids-1)
c=Cell(256,512)                                                         # 柏枝長片：直立、火焰狀
for k,(x,a,L) in enumerate([(112,1.70,320),(144,1.44,335),(128,1.57,420)]): P=[(x,4)]; twig(c,[(x,4),(x+math.cos(a)*L*.7,4+math.sin(a)*L*.7)],5,2,.4); [spray(c,x+math.cos(a)*L*f,4+math.sin(a)*L*f,a+(1 if j%2 else -1)*.5,84*(1-.4*f),1,1+k*.6+f,.14+.25*f,.5,3.7,5) for j,f in enumerate(np.linspace(.03,.86,13))]; spray(c,x+math.cos(a)*L*.7,4+math.sin(a)*L*.7,a,L*.3,1,2+k*.6,.42,.45,3.7,6)
c.put(768,0)
c=Cell(256,256)                                                         # 真柏側面
for k,(a,L) in enumerate([(2.3,98),(.84,98),(1.95,128),(1.19,128),(1.57,150)]): spray(c,128,14,a,L,2,1+.4*k,.16+.05*k,.68,3.9,6)
c.put(768,512)
c=Cell(256,256)                                                         # 真柏俯視
for k,a in enumerate(np.arange(8)*.785+.2): spray(c,128+6*math.cos(a),128+6*math.sin(a),a,84*U(.9,1.06),2,1+(k%3)*.4,.2+.05*(k%3),.66,3.9,5)
c.put(768,768)
for x in(512,768):                                                       # 格子邊緣淨空，避免縮圖時互相滲色
    for y0,y1 in((0,512),(512,768),(768,1024)): q=A[y0:y1,x:x+256,3]; q[:3]=0; q[-3:]=q[-3:]*0; q[:,:3]=0; q[:,-3:]=0
A[:,512:,3]=.12+.88*A[:,512:,3]                                           # 全透明的顏色在 Safari 會變黑、針葉出現黑邊；留 12% 底，著色器再扣掉
to=lambda a:(np.clip(a,0,1)*255+.5).astype('uint8')
def save(n,im,**k): im.save(OUT+n,method=6,**k); print(n,os.path.getsize(OUT+n)//1024,'KB')
save('conifer-a.webp',Image.fromarray(to(A),'RGBA'),quality=86,exact=True); save('conifer-b.webp',Image.fromarray(to(B)),quality=88)
p=Image.new('RGB',(N*2,N),(190,205,215)); im=Image.fromarray(to(A),'RGBA'); q=im.copy(); al=np.asarray(im).copy(); al[:,:512,3]=255; q=Image.fromarray(al,'RGBA'); p.paste(q,(0,0),q); p.paste(Image.fromarray(to(B)),(N,0)); p.save('/tmp/atlas.png')

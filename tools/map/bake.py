"""capture.py 的結果 → world/map/ 的彩色圖、藍灰圖與 academy-map.js（需要 opencv-python、Pillow、numpy）"""
import json,cv2,numpy as np,base64
from PIL import Image
d=json.load(open('/tmp/top.json')); v=d['view']; H=v['half']
k=cv2.imread('/tmp/top_k.png')[:,:,:3].astype(int); w=cv2.imread('/tmp/top_w.png')[:,:,:3].astype(int)
al=255-np.clip((w-k).max(2),0,255); a=al/255.
print('alpha',(al>250).mean(),(al<5).mean())
solid=(al>120).astype(np.uint8); n,l,st,_=cv2.connectedComponentsWithStats(solid); keep=np.isin(l,[i for i in range(1,n) if st[i,4]>3000])
al=np.where(keep,al,0).astype(np.uint8)
r=(slice(1452,1512),slice(1040,1102)); al[r]=np.where(k[r].min(2)>170,0,al[r])   # 廣場南側瀑布頂的白色碎片
col=np.clip(k/np.maximum(a,.05)[...,None],0,255).astype(np.uint8)
hsv=cv2.cvtColor(col,cv2.COLOR_BGR2HSV).astype(float); hsv[...,1]*=1.1; hsv[...,2]=hsv[...,2]*1.06+4; col=cv2.cvtColor(np.clip(hsv,0,255).astype(np.uint8),cv2.COLOR_HSV2BGR)
rgb=col[:,:,::-1]
g=cv2.cvtColor(col,cv2.COLOR_BGR2GRAY).astype(float); g=np.clip((g*1.4-128)*.8+128,0,255)
t=np.array([96,124,170.]); dim=g[...,None]*.38+t*.62
glow=cv2.GaussianBlur(al,(0,0),4).astype(float)/255; A=al/255.
out=np.clip(glow*1.5,0,1)*.75; Ao=A+(1-A)*out; edge=np.array([190,212,245.])
dimc=(dim*A[...,None]+edge*((1-A)*out)[...,None])/np.maximum(Ao,.001)[...,None]
import os; O='world/map/'; os.makedirs(O,exist_ok=True)
for nm,S in(('',2048),('-s',1280)):
    for tag,c,al2 in(('color',rgb,al),('dim',dimc,Ao*255)):
        im=Image.fromarray(np.dstack([c.astype(np.uint8),al2.astype(np.uint8)])).resize((S,S),Image.LANCZOS); p=O+f'academy-{tag}{nm}.webp'; im.save(p,'WEBP',quality=80,method=6); print(p,os.path.getsize(p)//1024)
C=12; G=80; x0=v['cx']-H; z0=v['cz']-H
m=np.zeros((G,G),int)
for x,z in d['reach']:
    i=int((x-x0)//C); j=int((z-z0)//C)
    if 0<=i<G and 0<=j<G: m[j,i]+=1
AR=dict(入口觀景台=(0,170,40),中央廣場=(0,0,66),智慧殿堂=(0,-128,92),智慧村=(-180,2,84),養生村=(-178,-130,70),共創村=(150,20,64),導師村=(175,-100,72),圓滿村=(120,130,64),後山梯田=(-370,-268,125),世界樹=(202,-300,135))
cnt={k:0 for k in AR}
for j in range(G):
    for i in range(G):
        if m[j,i]<4: continue
        X=x0+(i+.5)*C; Z=z0+(j+.5)*C; b=min(AR,key=lambda k:np.hypot(X-AR[k][0],Z-AR[k][1])/AR[k][2])
        if np.hypot(X-AR[b][0],Z-AR[b][1])<=AR[b][2]: cnt[b]+=1
print(cnt,(m>=4).sum())
bits=np.packbits((m>=4).astype(np.uint8).ravel()); b=base64.b64encode(bits.tobytes()).decode()
open(O+'academy-map.js','w').write('/* 由 tools/map/bake.py 產生，不要手改：3D 學院空照圖的範圍（公尺）與走得到的 12 公尺方格（80×80，每格 1 位元） */\nwindow.MFMapData = { x0: %.3f, z0: %.3f, size: %.3f, cell: %d, grid: %d, base: "map/academy-", ver: 1,\n  walk: "%s" };\n'%(x0,z0,2*H,C,G,b)); print(len(b))

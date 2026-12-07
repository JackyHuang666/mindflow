import sys, json, base64, numpy as np
sys.path.insert(0,'/home/claude/tools')
from gltfmesh import load

def rotm(axis, deg):
    a=np.asarray(axis,float); a/=np.linalg.norm(a); t=np.radians(deg); c,s=np.cos(t),np.sin(t); x,y,z=a
    return np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
def about(R,p):
    M=np.eye(4); M[:3,:3]=R; M[:3,3]=p-R@p; return M

class Model:
    def __init__(s,path):
        s.path=path; s.d,s.buf,acc=load(path)
        prim=s.d['meshes'][0]['primitives'][0]; s.A=prim['attributes']
        s.P=acc(s.A['POSITION']).astype(float); s.J=acc(s.A['JOINTS_0']).astype(int); s.W=acc(s.A['WEIGHTS_0']).astype(float); s.I=acc(prim['indices']).reshape(-1,3)
        sk=s.d['skins'][0]; s.jn=[s.d['nodes'][j]['name'].replace('mixamorig:','') for j in sk['joints']]
        ab=s.d['accessors'][sk['inverseBindMatrices']]; bv=s.d['bufferViews'][ab['bufferView']]
        ibm=np.frombuffer(s.buf,np.float32,len(s.jn)*16,bv.get('byteOffset',0)+ab.get('byteOffset',0)).reshape(-1,4,4)
        s.jp={n:np.linalg.inv(ibm[k].T)[:3,3] for k,n in enumerate(s.jn)}
        nv=len(s.P); s.Wf=np.zeros((nv,len(s.jn))); np.add.at(s.Wf,(np.repeat(np.arange(nv),4),s.J.ravel()),s.W.ravel())
        key=np.round(s.P/1e-5).astype(np.int64); _,s.wid,s.inv=np.unique(key,axis=0,return_index=True,return_inverse=True); s.inv=s.inv.ravel()
        side=s.jp['LeftArm']-s.jp['RightArm']; s.side=side/np.linalg.norm(side); s.up=np.array([0,1.,0]); s.fwd=np.cross(s.up,s.side)  # forward
        if (s.P-s.jp['Head'])[s.Wf[:,s.jn.index('Head')]>0.9].dot(s.fwd).mean()<0: s.fwd=-s.fwd
    def skin(s,Wf,mats):
        Ph=np.c_[s.P,np.ones(len(s.P))]; out=np.zeros_like(s.P); 
        used=set(mats)
        rest=1-sum(Wf[:,s.jn.index(n)] for n in used)
        out+=s.P*rest[:,None]
        for n,M in mats.items(): out+=(Ph@M.T)[:,:3]*Wf[:,s.jn.index(n)][:,None]
        return out
    def poses(s):
        pn,ph=s.jp['Neck'],s.jp['Head']; out={}
        for nm,ax,a1,a2 in [('back',s.side,-30,-45),('fwd',s.side,25,35),('roll',s.fwd,25,35),('yaw',s.up,30,45),('backroll',s.side+0.6*s.fwd,-30,-45)]:
            R1=rotm(ax,a1); R2=rotm(ax,a2); M1=about(R1,pn); M2=M1@about(R2,ph)
            out[nm]={'Neck':M1,'Head':M2}
        return out
    def stretch(s,Wf,region_tris):
        res={}
        T=s.I[region_tris]; e0=lambda P:np.stack([np.linalg.norm(P[T[:,a]]-P[T[:,b]],axis=1) for a,b in [(0,1),(1,2),(2,0)]],1)
        L0=e0(s.P)+1e-9
        for nm,m in s.poses().items():
            Q=s.skin(Wf,m); E1=e0(Q); ok=L0>0.003; rr=np.where(ok,E1/L0,1); r=rr.max(1)
            # area ratio & flips
            def nrm(P): return np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
            n0=nrm(s.P); n1=nrm(Q); ar=np.linalg.norm(n1,axis=1)/(np.linalg.norm(n0,axis=1)+1e-12)
            ar=np.where(np.linalg.norm(n0,axis=1)>1e-5,ar,1)
            w=np.argmax(r); c=s.P[T[w]].mean(0)-s.jp['Neck']
            res[nm]=(r.max(),np.percentile(r,99.5),ar.max(),(c@s.fwd,c[1],c@s.side))
        return res

def smooth_weights(m, R=0.12, iters=40, lam=0.5, joints=('Spine2','Neck','Head')):
    nW=len(m.wid); inv=m.inv
    Wu=m.Wf[m.wid].copy()
    js=[m.jn.index(j) for j in joints]
    IW=inv[m.I]; E=np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]); E=np.unique(np.sort(E,1),axis=0)
    Pu=m.P[m.wid]; pn=m.jp['Neck']
    dist=np.linalg.norm(Pu-pn,axis=1)
    t=Wu[:,js].sum(1)
    free=(dist<R)&(t>0.5)
    # soft falloff: blend factor from 1 (center) to 0 at R
    p=np.where(t[:,None]>1e-6, Wu[:,js]/np.maximum(t,1e-9)[:,None], 0)
    deg=np.zeros(nW); np.add.at(deg,E[:,0],1); np.add.at(deg,E[:,1],1)
    for _ in range(iters):
        acc=np.zeros_like(p); np.add.at(acc,E[:,0],p[E[:,1]]); np.add.at(acc,E[:,1],p[E[:,0]])
        avg=acc/np.maximum(deg,1)[:,None]
        p=np.where(free[:,None], (1-lam)*p+lam*avg, p)
    fall=np.clip((R-dist)/(R*0.35),0,1)[:,None]   # 外圍漸進，避免邊界突然改變
    p_orig=np.where(t[:,None]>1e-6, Wu[:,js]/np.maximum(t,1e-9)[:,None], 0)
    p=np.where(free[:,None], fall*p+(1-fall)*p_orig, p_orig)
    Wn=Wu.copy(); Wn[:,js]=p*t[:,None]
    return Wn[inv]   # back to all vertices

def top4(Wf):
    idx=np.argsort(-Wf,1)[:,:4]; w=np.take_along_axis(Wf,idx,1); w=w/np.maximum(w.sum(1,keepdims=True),1e-9)
    return idx,w

def sstep(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def band_weights(m, below=0.03, above=0.05, rad=0.09, feather=0.025, joints=('Spine2','Neck','Head')):
    js=[m.jn.index(j) for j in joints]
    pn,ph=m.jp['Neck'],m.jp['Head']; a=(ph-pn)/np.linalg.norm(ph-pn); L=np.linalg.norm(ph-pn)
    rel=m.P-pn; s=rel@a; lat=np.linalg.norm(rel-np.outer(s,a),axis=1)
    s0,s1=-below,L+above
    u=sstep((s-s0)/(s1-s0))
    wS=np.clip(1-2*u,0,1); wH=np.clip(2*u-1,0,1); wN=1-wS-wH
    t=m.Wf[:,js].sum(1)
    # 影響範圍：靠近脖子軸、且主要由這三根骨頭控制；邊緣淡出
    f=sstep((rad-lat)/feather)*sstep((s-(s0-feather))/feather)*sstep(((s1+feather)-s)/feather)*sstep((t-0.6)/0.2)
    newp=np.stack([wS,wN,wH],1)
    oldp=m.Wf[:,js]/np.maximum(t,1e-9)[:,None]
    p=f[:,None]*newp+(1-f[:,None])*oldp
    W=m.Wf.copy(); W[:,js]=p*t[:,None]
    return W,f

def skin_mask(m, N, lat_r=0.085, feather=0.02, chin_w=0.14):
    pn,ph=m.jp['Neck'],m.jp['Head']; a=(ph-pn)/np.linalg.norm(ph-pn)
    rel=m.P-pn; s=rel@a; lat=np.linalg.norm(rel-np.outer(s,a),axis=1); fw=rel@m.fwd
    wS=m.Wf[:,m.jn.index('Spine2')]+m.Wf[:,m.jn.index('Spine1')]
    wH=m.Wf[:,m.jn.index('Head')]
    # 頭部：只要下巴底面（法線朝下）；脖子：頭與衣領之間
    under=sstep((-(N@m.up)-0.15)/0.3)
    is_head=sstep((wH-0.5)/0.3)
    head_part=is_head*under
    neck_part=(1-is_head)*sstep((0.6-wS)/0.3)
    mk=np.maximum(head_part,neck_part)*sstep((lat_r-lat)/feather)*sstep((fw+0.01)/feather)*sstep((s+0.02)/0.02)
    # 整個下巴底面（往前延伸到下巴尖、左右到下顎）：頭部頂點、法線朝下、在頭的前半部
    relh=m.P-ph; fwh=relh@m.fwd; sdh=np.abs(relh@m.side)
    chin=is_head*sstep((-(N@m.up)-0.05)/0.3)*sstep((fwh+0.02)/0.03)*sstep((chin_w-sdh)/0.03)*sstep((ph[1]+0.10-m.P[:,1])/0.03)
    return np.maximum(mk,chin)

def paint(img, UV, I, mk, color, grow=1.5):
    H,W=img.shape[:2]; out=img.astype(np.float32)
    tri=np.where(mk[I].max(1)>0.01)[0]
    col=np.array(color,np.float32)
    for t in tri:
        v=I[t]; p=UV[v]*[W,H]; mv=mk[v]
        c=p.mean(0); d=p-c; L=np.linalg.norm(d,axis=1,keepdims=True)+1e-9; pg=c+d*(L+grow)/L   # 外擴幾個像素，避免縫隙
        x0,y0=np.floor(pg.min(0)).astype(int); x1,y1=np.ceil(pg.max(0)).astype(int)
        x0=max(x0,0); y0=max(y0,0); x1=min(x1,W-1); y1=min(y1,H-1)
        if x1<x0 or y1<y0: continue
        ys,xs=np.mgrid[y0:y1+1,x0:x1+1]; P=np.stack([xs+0.5,ys+0.5],-1).reshape(-1,2)
        a,b,cc=pg; v0=b-a; v1=cc-a; v2=P-a
        den=v0[0]*v1[1]-v1[0]*v0[1]
        if abs(den)<1e-9: continue
        l1=(v2[:,0]*v1[1]-v1[0]*v2[:,1])/den; l2=(v0[0]*v2[:,1]-v2[:,0]*v0[1])/den; l0=1-l1-l2
        inside=(l0>=-1e-6)&(l1>=-1e-6)&(l2>=-1e-6)
        if not inside.any(): continue
        mval=(l0*mv[0]+l1*mv[1]+l2*mv[2])[inside]
        yy=ys.reshape(-1)[inside]; xx=xs.reshape(-1)[inside]
        cur=out[yy,xx]; out[yy,xx]=np.maximum(cur*(1-mval[:,None])+col*mval[:,None], 0)
    return np.clip(out,0,255).astype(np.uint8), len(tri)

def fringe_mask(m, N, low=0.185):
    """瀏海底面：頭的前方、眉毛以上、法線朝下的面（應該是頭髮，不該有皮膚色）"""
    ph=m.jp['Head']; rel=m.P-ph; up=rel[:,1]; fw=rel@m.fwd
    wH=m.Wf[:,m.jn.index('Head')]
    return sstep((wH-0.5)/0.3)*sstep((up-low)/0.02)*sstep((-(N@m.up)-0.08)/0.2)*sstep((fw+0.01)/0.03)

def hair_color(m, N, img, UV):
    H,W=img.shape[:2]; ph=m.jp['Head']; rel=m.P-ph
    col=img[np.clip((UV[:,1]*H).astype(int),0,H-1),np.clip((UV[:,0]*W).astype(int),0,W-1)].astype(float)
    top=(rel[:,1]>0.24)&(col.mean(1)<130)
    return np.median(col[top],0)

def sleeve_mask(m, t0=0.7):
    """袖口：前臂骨主導、靠近手腕的一段（整段統一成衣服顏色）"""
    out=np.zeros(len(m.P))
    for sd in ['Left','Right']:
        E=m.jp[sd+'ForeArm']; Hd=m.jp[sd+'Hand']; ax=Hd-E; L=np.linalg.norm(ax); ax=ax/L
        rel=m.P-E; t=(rel@ax)/L; r=np.linalg.norm(rel-np.outer(rel@ax,ax),axis=1)
        wF=m.Wf[:,m.jn.index(sd+'ForeArm')]; wH=m.Wf[:,m.jn.index(sd+'Hand')]
        mk=sstep((t-t0)/0.08)*sstep((wF-wH-0.15)/0.2)*sstep((0.075-r)/0.01)
        out=np.maximum(out,mk)
    return out

def cloth_color(m, img, UV):
    H,W=img.shape[:2]; col=img[np.clip((UV[:,1]*H).astype(int),0,H-1),np.clip((UV[:,0]*W).astype(int),0,W-1)].astype(float)
    sel=np.zeros(len(m.P),bool)
    for sd in ['Left','Right']:
        E=m.jp[sd+'ForeArm']; Hd=m.jp[sd+'Hand']; ax=Hd-E; L=np.linalg.norm(ax); ax=ax/L; t=((m.P-E)@ax)/L
        sel|=(t>0.2)&(t<0.6)&(m.Wf[:,m.jn.index(sd+'ForeArm')]>0.9)
    c=col[sel]; green=c[(c[:,1]/np.maximum(c[:,0],1)>0.88)]
    return np.median(green,0)

def underhead_relabel(m, N, img, UV, skin, hair, cloth, iters=6):
    """頭部下緣（下巴底、下顎、耳下、垂下的頭髮）：每個點依顏色分成皮膚／頭髮／衣服，
    在網格上做多數決平滑，去掉混雜的斑點，回傳三種顏色各自的遮罩（0～1）"""
    H,W=img.shape[:2]; inv=m.inv; Pu=m.P[m.wid]; Nu=N[m.wid]; wid=m.wid
    ph=m.jp['Head']; rel=Pu-ph; fw=rel@m.fwd
    wH=m.Wf[wid,m.jn.index('Head')]+m.Wf[wid,m.jn.index('Neck')]   # 頭＋脖子（脖子權重平滑後，下巴底也會分到脖子）
    col=img[np.clip((UV[wid,1]*H).astype(int),0,H-1),np.clip((UV[wid,0]*W).astype(int),0,W-1)].astype(float)
    region=(wH>0.5)&(Pu[:,1]<ph[1]+0.12)&((Nu@m.up)<0.25)&~((fw>0.06)&((Nu@m.fwd)>0.45))
    # 垂到肩膀的髮尾：同時跟著頭與肩膀動的頂點，一律是頭髮（女生的鮑伯頭）
    wHead=m.Wf[wid,m.jn.index('Head')]; wSh=m.Wf[wid,m.jn.index('LeftShoulder')]+m.Wf[wid,m.jn.index('RightShoulder')]
    lock=(wHead>0.1)&(wSh>0.15)&(np.abs(rel@m.side)>0.05)
    region|=lock
    C=np.stack([skin,hair,cloth]).astype(float)
    d=((col[:,None,:]-C[None])**2).sum(2); lab=np.zeros((len(Pu),3)); lab[np.arange(len(Pu)),d.argmin(1)]=1
    lab[lock]=[0,1,0]
    IW=inv[m.I]; E=np.unique(np.sort(np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]),1),axis=0)
    deg=np.zeros(len(Pu)); np.add.at(deg,E[:,0],1); np.add.at(deg,E[:,1],1)
    for _ in range(iters):
        acc=lab.copy(); np.add.at(acc,E[:,0],lab[E[:,1]]); np.add.at(acc,E[:,1],lab[E[:,0]])
        acc/= (deg+1)[:,None]
        hard=np.zeros_like(acc); hard[np.arange(len(acc)),acc.argmax(1)]=1
        lab=np.where(region[:,None],hard,lab); lab[lock]=[0,1,0]
    # 邊緣柔化：再平均兩次當作遮罩
    soft=lab.copy()
    for _ in range(2):
        acc=soft.copy(); np.add.at(acc,E[:,0],soft[E[:,1]]); np.add.at(acc,E[:,1],soft[E[:,0]]); soft=acc/(deg+1)[:,None]
    rf=region.astype(float)
    # 區域邊界淡出
    for _ in range(2):
        acc=rf.copy(); np.add.at(acc,E[:,0],rf[E[:,1]]); np.add.at(acc,E[:,1],rf[E[:,0]]); rf=acc/(deg+1)
    masks=soft*rf[:,None]
    return masks[inv], region[inv]

def hair_lock_weights(m, img, UV, hair, top_drop=0.0, bottom_drop=0.12):
    """頭髮（含垂到肩膀的髮尾）改成只跟頭、脖子動：上段 100% 頭，越往下脖子越多（最多 40%），拿掉肩膀、脊椎的權重。
    這樣頭往後仰或轉頭時，頭髮跟著頭一起動，不會被肩膀拉成一片。"""
    H,W=img.shape[:2]; inv=m.inv; wid=m.wid
    col=img[np.clip((UV[:,1]*H).astype(int),0,H-1),np.clip((UV[:,0]*W).astype(int),0,W-1)].astype(float)
    hairlike=((col-hair)**2).sum(1)<55**2
    hi=m.jn.index('Head'); ni=m.jn.index('Neck'); ph=m.jp['Head']
    wHead=m.Wf[:,hi]
    sel=hairlike&(wHead>0.05)&(wHead<0.98)&(m.P[:,1]>ph[1]-bottom_drop-0.03)
    # 同一個位置的重複頂點一起處理
    selu=np.zeros(len(wid),bool); np.logical_or.at(selu,inv,sel); sel=selu[inv]
    k=0.4*sstep((ph[1]-top_drop-m.P[:,1])/(bottom_drop-top_drop))
    W2=m.Wf.copy()
    W2[sel]=0; W2[sel,hi]=1-k[sel]; W2[sel,ni]=k[sel]
    return W2, sel

def jaw_hair_mask(m, N, inner=0.058):
    """下顎兩側（鮑伯頭內側貼著臉頰下緣、朝外或朝下的面）→ 頭髮色（女生）"""
    ph=m.jp['Head']; rel=m.P-ph; up=rel[:,1]; sd=rel@m.side
    wH=m.Wf[:,m.jn.index('Head')]; nS=N@m.side; nU=N@m.up; nF=N@m.fwd
    return sstep((wH-0.5)/0.2)*sstep((np.abs(sd)-inner)/0.015)*sstep((0.085-up)/0.02)*sstep((up+0.03)/0.02)*sstep((0.1-nU)/0.15)*sstep((0.7-nF)/0.15)*sstep((np.sign(sd)*nS-0.2)/0.2)

def paint_vc(img, UV, I, mk, vcol, grow=1.5):
    """和 paint 一樣，但每個頂點有自己的顏色（三角形內用重心座標漸變）"""
    H,W=img.shape[:2]; out=img.astype(np.float32)
    tri=np.where(mk[I].max(1)>0.01)[0]
    for t in tri:
        v=I[t]; p=UV[v]*[W,H]; mv=mk[v]; cv=vcol[v].astype(np.float32)
        c=p.mean(0); d=p-c; L=np.linalg.norm(d,axis=1,keepdims=True)+1e-9; pg=c+d*(L+grow)/L
        x0,y0=np.floor(pg.min(0)).astype(int); x1,y1=np.ceil(pg.max(0)).astype(int)
        x0=max(x0,0); y0=max(y0,0); x1=min(x1,W-1); y1=min(y1,H-1)
        if x1<x0 or y1<y0: continue
        ys,xs=np.mgrid[y0:y1+1,x0:x1+1]; P=np.stack([xs+0.5,ys+0.5],-1).reshape(-1,2)
        a,b,cc=pg; v0=b-a; v1=cc-a; v2=P-a; den=v0[0]*v1[1]-v1[0]*v0[1]
        if abs(den)<1e-9: continue
        l1=(v2[:,0]*v1[1]-v1[0]*v2[:,1])/den; l2=(v0[0]*v2[:,1]-v2[:,0]*v0[1])/den; l0=1-l1-l2
        ins=(l0>=-1e-6)&(l1>=-1e-6)&(l2>=-1e-6)
        if not ins.any(): continue
        L0=np.clip(l0[ins],0,1); L1=np.clip(l1[ins],0,1); L2=np.clip(l2[ins],0,1)
        mval=L0*mv[0]+L1*mv[1]+L2*mv[2]; col=L0[:,None]*cv[0]+L1[:,None]*cv[1]+L2[:,None]*cv[2]
        yy=ys.reshape(-1)[ins]; xx=xs.reshape(-1)[ins]
        out[yy,xx]=out[yy,xx]*(1-mval[:,None])+col*mval[:,None]
    return np.clip(out,0,255).astype(np.uint8), len(tri)

def harmonic_skin(m, img, UV, mk, skin, tol=48, iters=400):
    """遮罩內的頂點顏色＝周圍「真的是皮膚」的頂點顏色平滑內插（拉普拉斯），讓補色和周圍膚色沒有色差"""
    H,W=img.shape[:2]; inv=m.inv; wid=m.wid
    col=img[np.clip((UV[wid,1]*H).astype(int),0,H-1),np.clip((UV[wid,0]*W).astype(int),0,W-1)].astype(float)
    mu=np.zeros(len(wid)); np.maximum.at(mu,inv,mk)
    free=mu>0.02
    skinlike=(((col-skin)**2).sum(1)<tol**2)&~free
    IW=inv[m.I]; E=np.unique(np.sort(np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]),1),axis=0)
    node=free|skinlike
    E=E[node[E[:,0]]&node[E[:,1]]]
    c=col.copy(); c[free]=skin
    deg=np.zeros(len(wid)); np.add.at(deg,E[:,0],1); np.add.at(deg,E[:,1],1)
    for _ in range(iters):
        acc=np.zeros_like(c); np.add.at(acc,E[:,0],c[E[:,1]]); np.add.at(acc,E[:,1],c[E[:,0]])
        avg=np.where(deg[:,None]>0,acc/np.maximum(deg,1)[:,None],c)
        c=np.where(free[:,None],avg,c)
    return c[inv], skinlike[inv]

def arm_cloth_fix(m, img, UV, ratio=0.9, wrist=0.88):
    """外套袖子（上臂＋前臂，到袖口為止）：混到背包咖啡色或皮膚色的地方，
    用周圍真的綠色布料顏色平滑內插補上（保留原本綠色的明暗），回傳 (每頂點顏色, 遮罩)"""
    H,W=img.shape[:2]; inv=m.inv; wid=m.wid; n=len(wid)
    def samp(uv): return img[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)].astype(float)
    arm=np.zeros(len(m.P))
    for sd in ['Left','Right']:
        E=m.jp[sd+'ForeArm']; Hd=m.jp[sd+'Hand']; ax=Hd-E; L=np.linalg.norm(ax); ax=ax/L; t2=((m.P-E)@ax)/L
        w=m.Wf[:,m.jn.index(sd+'Arm')]+m.Wf[:,m.jn.index(sd+'ForeArm')]
        arm=np.maximum(arm, sstep((w-0.4)/0.2)*sstep((wrist-t2)/0.06))
    au=np.zeros(n); np.maximum.at(au,inv,arm)
    col=samp(UV[wid])
    def brownish(c): return c[:,1]/np.maximum(c[:,0],1)<ratio
    bad=(au>0.5)&brownish(col)
    # 三角形中間也取樣（頂點是綠的、中間是咖啡色的情況）
    IW=inv[m.I]; cc=samp(UV[m.I].mean(1)); tb=brownish(cc)&(au[IW].min(1)>0.5)
    bad[IW[tb].ravel()]=True
    E_=np.unique(np.sort(np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]),1),axis=0)
    # 往外擴一圈，避免邊緣殘留
    b2=bad.copy(); b2[E_[bad[E_[:,1]],0]]=True; b2[E_[bad[E_[:,0]],1]]=True; bad=b2&(au>0.3)
    known=(au>0.3)&~bad&~brownish(col)
    node=bad|known; E2=E_[node[E_[:,0]]&node[E_[:,1]]]
    c=col.copy(); c[bad]=np.median(col[known],0)
    deg=np.zeros(n); np.add.at(deg,E2[:,0],1); np.add.at(deg,E2[:,1],1)
    for _ in range(400):
        acc=np.zeros_like(c); np.add.at(acc,E2[:,0],c[E2[:,1]]); np.add.at(acc,E2[:,1],c[E2[:,0]])
        avg=np.where(deg[:,None]>0,acc/np.maximum(deg,1)[:,None],c); c=np.where(bad[:,None],avg,c)
    return c[inv], bad[inv].astype(float), bad.sum()

def collar_fix(m, img, UV, rlim=0.068, keep_front_v=None, N=None, up_thr=0.45, back_thr=-0.3, far=0.09):
    """外套領口／肩膀上方：脖子以外（離脖子中心 > rlim）卻是皮膚色的地方，
    依網格上最近的非皮膚顏色（外套綠、背包咖啡、內衣）補回，並用同色周圍平滑內插保留明暗。
    keep_front_v=(下緣, 半徑, 角度) 保留胸前 V 領露出的皮膚（女生）"""
    from collections import deque
    H,W=img.shape[:2]; inv=m.inv; wid=m.wid; n=len(wid); Pu=m.P[wid]
    col=img[np.clip((UV[wid,1]*H).astype(int),0,H-1),np.clip((UV[wid,0]*W).astype(int),0,W-1)].astype(float)
    pn=m.jp['Neck']; rel=Pu-pn; y=rel@m.up
    wH=m.Wf[wid,m.jn.index('Head')]
    SK=np.array([199,144,113.]); skin=((col-SK)**2).sum(1)<50**2
    s=(np.abs(y-0.01)<0.03)&skin&(wH<0.6); c=rel[s].mean(0); c-=m.up*(c@m.up)
    r2=rel-c; hz=r2-np.outer(r2@m.up,m.up); rad=np.linalg.norm(hz,axis=1); dirf=(hz@m.fwd)/np.maximum(rad,1e-9)
    region=(wH<0.3)&(y>-0.09)&(y<0.05)&(rad<0.2)
    Nu=N[wid]; nup=Nu@m.up; nfw=Nu@m.fwd
    # 領口：朝上的面（脖子底部往外攤開到肩膀上方）、脖子後方的面、離脖子較遠的肩膀，都應該是外套
    bad=region&skin&((nup>up_thr)|((nfw<back_thr)&(rad>0.045))|(rad>far)|((rad>rlim)&(dirf<np.cos(np.radians(30)))))
    if keep_front_v is not None:
        yb,rv,ang=keep_front_v; bad&=~((dirf>np.cos(np.radians(ang)))&(y>yb)&(rad<rv))
    IW=inv[m.I]; E=np.unique(np.sort(np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]),1),axis=0)
    nb=[[] for _ in range(n)]
    for a,b in E: nb[a].append(b); nb[b].append(a)
    # 已知顏色：區域附近、不是皮膚的頂點；分成幾種布料顏色
    near=(wH<0.3)&(y>-0.16)&(y<0.07)&(rad<0.26)
    known=near&~skin&~bad
    lab=-np.ones(n,int); dist=np.full(n,1e9)
    pal=[]; 
    PAL=np.array([[150,150,92],[105,70,45],[205,170,120],[80,55,40]],float)  # 綠外套、背包咖啡、米色內衣、深咖啡
    kl=((col[:,None]-PAL[None])**2).sum(2).argmin(1)
    q=deque()
    for i in np.where(known)[0]: lab[i]=kl[i]; dist[i]=0; q.append(i)
    while q:
        a=q.popleft()
        for b in nb[a]:
            if bad[b] and lab[b]<0: lab[b]=lab[a]; dist[b]=dist[a]+1; q.append(b)
    # 只有緊貼背帶的一兩圈才補咖啡色，其餘都是外套綠，避免外套上出現咖啡色斑
    lab[bad&((lab==1)|(lab==3))&(dist>2)]=0
    cc=col.copy()
    for k in range(len(PAL)):
        fr=bad&(lab==k)
        if not fr.any(): continue
        kn=known&(kl==k); node=fr|kn
        E2=E[node[E[:,0]]&node[E[:,1]]&(lab[E[:,0]]==lab[E[:,1]]) | (node[E[:,0]]&node[E[:,1]]&(kn[E[:,0]]|kn[E[:,1]])&((kl[E[:,0]]==k)|(kl[E[:,1]]==k)))]
        cc[fr]=np.median(col[kn],0) if kn.any() else PAL[k]
        deg=np.zeros(n); np.add.at(deg,E2[:,0],1); np.add.at(deg,E2[:,1],1)
        for _ in range(300):
            acc=np.zeros_like(cc); np.add.at(acc,E2[:,0],cc[E2[:,1]]); np.add.at(acc,E2[:,1],cc[E2[:,0]])
            avg=np.where(deg[:,None]>0,acc/np.maximum(deg,1)[:,None],cc); cc=np.where(fr[:,None],avg,cc)
    left=bad&(lab<0); bad&=~left
    return cc[inv], bad[inv].astype(float), bad.sum(), np.bincount(lab[bad],minlength=4)

def armpit_fix(m, img, UV, R=0.11, iters=5):
    """腋下／手臂根部的外套（平常被手臂擋住，舉手時會露出）：
    依顏色分綠／咖啡／皮膚，網格多數決平滑，去掉外套上零星的咖啡色、皮膚色斑點（整條背帶不受影響），
    該是綠色的地方用周圍綠色平滑內插補上"""
    H,W=img.shape[:2]; inv=m.inv; wid=m.wid; n=len(wid); Pu=m.P[wid]
    col=img[np.clip((UV[wid,1]*H).astype(int),0,H-1),np.clip((UV[wid,0]*W).astype(int),0,W-1)].astype(float)
    region=np.zeros(n,bool)
    for sd in ['Left','Right']:
        A=m.jp[sd+'Arm']; wa=m.Wf[wid,m.jn.index(sd+'Arm')]+m.Wf[wid,m.jn.index(sd+'ForeArm')]
        region|=(np.linalg.norm(Pu-A,axis=1)<R)&(wa<0.5)&(m.Wf[wid,m.jn.index('Head')]<0.2)
    PAL=np.array([[150,150,92],[100,66,40],[199,144,113]],float)
    lab0=((col[:,None]-PAL[None])**2).sum(2).argmin(1)
    L=np.eye(3)[lab0]
    IW=inv[m.I]; E=np.unique(np.sort(np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]),1),axis=0)
    deg=np.zeros(n); np.add.at(deg,E[:,0],1); np.add.at(deg,E[:,1],1)
    for _ in range(iters):
        acc=L.copy(); np.add.at(acc,E[:,0],L[E[:,1]]); np.add.at(acc,E[:,1],L[E[:,0]])
        hard=np.eye(3)[acc.argmax(1)]; L=np.where(region[:,None],hard,L)
    lab=L.argmax(1)
    bad=region&(lab==0)&(lab0!=0)          # 該是外套綠，卻是咖啡或皮膚色
    known=(lab==0)&(lab0==0)
    node=bad|known; E2=E[node[E[:,0]]&node[E[:,1]]]
    c=col.copy(); c[bad]=PAL[0]
    d2=np.zeros(n); np.add.at(d2,E2[:,0],1); np.add.at(d2,E2[:,1],1)
    for _ in range(300):
        acc=np.zeros_like(c); np.add.at(acc,E2[:,0],c[E2[:,1]]); np.add.at(acc,E2[:,1],c[E2[:,0]])
        avg=np.where(d2[:,None]>0,acc/np.maximum(d2,1)[:,None],c); c=np.where(bad[:,None],avg,c)
    return c[inv], bad[inv].astype(float), bad.sum()

def pack_pixel_fix(m, img, UV, fmax=-0.05, ratio=0.85, grow=1.5):
    """背包：三個頂點都是咖啡色、位在背後的三角形，三角形中間混到的外套綠（像素層級），
    改成用三個頂點顏色漸變補上。回傳新貼圖與修改的像素數"""
    H,W=img.shape[:2]; out=img.astype(np.float32).copy()
    col=img[np.clip((UV[:,1]*H).astype(int),0,H-1),np.clip((UV[:,0]*W).astype(int),0,W-1)].astype(float)
    brown=col[:,1]/np.maximum(col[:,0],1)<ratio
    f=(m.P-m.jp['Spine2'])@m.fwd
    warm=sum(m.Wf[:,m.jn.index(s)] for s in ['LeftArm','LeftForeArm','RightArm','RightForeArm','LeftHand','RightHand'])
    ok=brown&(f<fmax)&(warm<0.3)&(m.Wf[:,m.jn.index('Head')]<0.3)
    tri=np.where(ok[m.I].all(1))[0]; cnt=0
    for t in tri:
        v=m.I[t]; p=UV[v]*[W,H]; cv=col[v].astype(np.float32)
        c=p.mean(0); d=p-c; L=np.linalg.norm(d,axis=1,keepdims=True)+1e-9; pg=c+d*(L+grow)/L
        x0,y0=np.floor(pg.min(0)).astype(int); x1,y1=np.ceil(pg.max(0)).astype(int)
        x0=max(x0,0); y0=max(y0,0); x1=min(x1,W-1); y1=min(y1,H-1)
        if x1<x0 or y1<y0: continue
        ys,xs=np.mgrid[y0:y1+1,x0:x1+1]; P=np.stack([xs+0.5,ys+0.5],-1).reshape(-1,2)
        a,b,cc=pg; v0=b-a; v1=cc-a; v2=P-a; den=v0[0]*v1[1]-v1[0]*v0[1]
        if abs(den)<1e-9: continue
        l1=(v2[:,0]*v1[1]-v1[0]*v2[:,1])/den; l2=(v0[0]*v2[:,1]-v2[:,0]*v0[1])/den; l0=1-l1-l2
        ins=(l0>=-1e-6)&(l1>=-1e-6)&(l2>=-1e-6)
        yy=ys.reshape(-1)[ins]; xx=xs.reshape(-1)[ins]
        px=out[yy,xx]; g=px[:,1]/np.maximum(px[:,0],1)>ratio+0.02
        if not g.any(): continue
        L0=np.clip(l0[ins],0,1); L1=np.clip(l1[ins],0,1); L2=np.clip(l2[ins],0,1); s=L0+L1+L2
        cc2=(L0[:,None]*cv[0]+L1[:,None]*cv[1]+L2[:,None]*cv[2])/s[:,None]
        out[yy[g],xx[g]]=cc2[g]; cnt+=g.sum()
    return np.clip(out,0,255).astype(np.uint8), cnt, len(tri)

def pack_fix(m, img, UV, iters=12, ratio=0.86, fmax=0.0):
    """背包：在背後半身用網格多數決（咖啡 vs 綠）找出整塊背包，
    背包範圍內混到的外套綠（頂點與三角形中間的像素）改成周圍背包咖啡色漸變。
    只會把綠改成咖啡，不會動到外套上的背帶。回傳 (新貼圖, 修改頂點數, 修改像素數)"""
    H,W=img.shape[:2]; inv=m.inv; wid=m.wid; n=len(wid); Pu=m.P[wid]
    def samp(uv): return img[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)].astype(float)
    col=samp(UV[wid]); isg=col[:,1]/np.maximum(col[:,0],1)>ratio
    f=(Pu-m.jp['Spine2'])@m.fwd
    warm=sum(m.Wf[wid,m.jn.index(s)] for s in ['LeftArm','LeftForeArm','RightArm','RightForeArm','LeftHand','RightHand'])
    reg=(f<fmax)&(warm<0.3)&(m.Wf[wid,m.jn.index('Head')]<0.3)
    IW=inv[m.I]; E=np.unique(np.sort(np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]),1),axis=0)
    # 三角形中間是綠色的也算進頂點投票
    tg=samp(UV[m.I].mean(1)); tgr=tg[:,1]/np.maximum(tg[:,0],1)>ratio
    L=np.stack([~isg,isg],1).astype(float)
    for _ in range(iters):
        acc=L.copy(); np.add.at(acc,E[:,0],L[E[:,1]]); np.add.at(acc,E[:,1],L[E[:,0]])
        hard=np.eye(2)[acc.argmax(1)]; L=np.where(reg[:,None],hard,L)
    pack=reg&(L[:,0]>0.5)
    bad=pack&isg
    known=pack&~isg
    node=bad|known; E2=E[node[E[:,0]]&node[E[:,1]]]
    c=col.copy(); c[bad]=np.median(col[known],0)
    deg=np.zeros(n); np.add.at(deg,E2[:,0],1); np.add.at(deg,E2[:,1],1)
    for _ in range(300):
        acc=np.zeros_like(c); np.add.at(acc,E2[:,0],c[E2[:,1]]); np.add.at(acc,E2[:,1],c[E2[:,0]])
        avg=np.where(deg[:,None]>0,acc/np.maximum(deg,1)[:,None],c); c=np.where(bad[:,None],avg,c)
    vc=c[inv]
    out,_=paint_vc(img,UV,m.I,bad[inv].astype(float),vc,grow=1.0)
    out=out.astype(np.float32)
    # 像素層級：背包三角形裡面偏綠的像素，用三個頂點顏色補
    tri=np.where(pack[IW].all(1))[0]; cnt=0
    for t in tri:
        v=m.I[t]; p=UV[v]*[W,H]; cv=vc[v].astype(np.float32)
        x0,y0=np.floor(p.min(0)).astype(int); x1,y1=np.ceil(p.max(0)).astype(int)
        x0=max(x0,0); y0=max(y0,0); x1=min(x1,W-1); y1=min(y1,H-1)
        if x1<x0 or y1<y0: continue
        ys,xs=np.mgrid[y0:y1+1,x0:x1+1]; P=np.stack([xs+0.5,ys+0.5],-1).reshape(-1,2)
        a,b,cc=p; v0=b-a; v1=cc-a; v2=P-a; den=v0[0]*v1[1]-v1[0]*v0[1]
        if abs(den)<1e-9: continue
        l1=(v2[:,0]*v1[1]-v1[0]*v2[:,1])/den; l2=(v0[0]*v2[:,1]-v2[:,0]*v0[1])/den; l0=1-l1-l2
        ins=(l0>=-0.02)&(l1>=-0.02)&(l2>=-0.02)
        yy=ys.reshape(-1)[ins]; xx=xs.reshape(-1)[ins]; px=out[yy,xx]
        g=px[:,1]/np.maximum(px[:,0],1)>ratio
        if not g.any(): continue
        L0=np.clip(l0[ins],0,1); L1=np.clip(l1[ins],0,1); L2=np.clip(l2[ins],0,1); s=np.maximum(L0+L1+L2,1e-6)
        cc2=(L0[:,None]*cv[0]+L1[:,None]*cv[1]+L2[:,None]*cv[2])/s[:,None]
        out[yy[g],xx[g]]=cc2[g]; cnt+=int(g.sum())
    return np.clip(out,0,255).astype(np.uint8), int(bad.sum()), cnt

def limb_names(m):
    return [j for j in m.jn if any(k in j for k in ['Arm','Shoulder','UpLeg','Leg','Hand','Foot','Toe'])]

def pack_weights(m, f0=-0.04, f1=-0.08, arm_r=0.08):
    """背包權重（從模型根本修）：Tripo 自動綁骨把整個背包分給肩膀、手臂、大腿（男生背包約 2/3 權重在四肢），
    舉手、抬腿時背包被拉長、露出內側顏色。
    背後（身體背面再往後）的頂點一律改成只跟脊椎動（上半 Spine2、往下漸變到 Spine1），
    手臂袖子圓管、頭髮（跟頭動的頂點）不動。回傳 (新權重, 混合比例)"""
    W=m.Wf.copy(); P=m.P; sp=m.jp['Spine2']; frel=(P-sp)@m.fwd
    b=sstep((f0-frel)/(f0-f1))
    for sd in ['Left','Right']:
        S=m.jp[sd+'Arm']; E=m.jp[sd+'ForeArm']; ax=(E-S)/np.linalg.norm(E-S)
        rel=P-S; t=rel@ax; perp=rel-np.outer(t,ax); r=np.linalg.norm(perp,axis=1); pf=perp@m.fwd
        tube=sstep((arm_r-r)/0.015)*sstep((pf+0.07)/0.02)*sstep((t+0.03)/0.03)
        b*=1-tube
    hn=W[:,m.jn.index('Head')]+W[:,m.jn.index('Neck')]
    # 頭髮只在肩膀以上；肩膀以下還跟著頭動的是背包（綁骨錯誤），一樣改成跟脊椎
    yr=(P-sp)@m.up; hair_zone=sstep((yr-0.04)/0.04)
    b*=1-hair_zone*sstep((hn-0.15)/0.1)
    y=P[:,1]; ys=m.jp['Spine'][1]; y2=m.jp['Spine2'][1]
    a=sstep((y-ys)/(y2-ys))
    T=np.zeros_like(W); T[:,m.jn.index('Spine2')]=a; T[:,m.jn.index('Spine1')]=1-a
    W=W*(1-b[:,None])+T*b[:,None]
    return W, b

def save_weights(m, W, path):
    d=m.d; buf=m.buf; idx,w=top4(W)
    o=np.argsort(-w,1); idx=np.take_along_axis(idx,o,1); w=np.take_along_axis(w,o,1); w[w<1e-4]=0; w/=w.sum(1,keepdims=True)
    b=bytearray(buf)
    for key,arr,dt in [('JOINTS_0',idx,np.uint16),('WEIGHTS_0',w,np.float32)]:
        a=d['accessors'][m.A[key]]; bv=d['bufferViews'][a['bufferView']]; off=bv.get('byteOffset',0)+a.get('byteOffset',0)
        ct=a['componentType']; dt2={5121:np.uint8,5123:np.uint16,5126:np.float32}[ct]
        raw=np.ascontiguousarray(arr,dtype=dt2).tobytes(); b[off:off+len(raw)]=raw
    d['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(b)).decode()
    json.dump(d,open(path,'w'),separators=(',',':'))

def forehead_fix(m, img, UV, N, skin=(199,144,113.5), up0=0.13, fw0=0.03, tol=45, iters=1, pix_tol=16, brow_top=0.185):
    """額頭（瀏海之間露出的皮膚）：Tripo 貼圖在額頭畫了網狀的咖啡色細線、髮色斑點。
    1. 額頭範圍內依顏色分皮膚／頭髮，網格多數決平滑（整綹頭髮保留，零星斑點、細線歸皮膚）
    2. 皮膚頂點顏色＝周圍乾淨皮膚平滑內插
    3. 皮膚三角形裡面偏離的像素（細線）改成三個頂點顏色漸變。回傳 (新貼圖, 頂點數, 像素數)"""
    H,W=img.shape[:2]; inv=m.inv; wid=m.wid; n=len(wid); Pu=m.P[wid]
    def samp(uv): return img[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)].astype(float)
    SK=np.array(skin,float); col=samp(UV[wid])
    ph=m.jp['Head']; rel=Pu-ph
    wH=m.Wf[wid,m.jn.index('Head')]
    region=(wH>0.7)&((rel@m.up)>up0)&((rel@m.fwd)>fw0)
    isk=((col-SK)**2).sum(1)<tol**2
    IW=inv[m.I]; E=np.unique(np.sort(np.concatenate([IW[:,[0,1]],IW[:,[1,2]],IW[:,[2,0]]]),1),axis=0)
    # 眉毛（眉毛高度以下、不是皮膚色的頂點）固定不動，不會被當成細線抹掉
    brow=region&~isk&((rel@m.up)<brow_top)
    bw=np.zeros(n); bw[brow]=1
    for _ in range(2):
        acc=bw.copy(); np.add.at(acc,E[:,0],bw[E[:,1]]); np.add.at(acc,E[:,1],bw[E[:,0]]); bw=np.minimum(acc,1)
    region&=~(bw>0)
    L=np.stack([isk,~isk],1).astype(float)
    for _ in range(iters):
        acc=L.copy(); np.add.at(acc,E[:,0],L[E[:,1]]); np.add.at(acc,E[:,1],L[E[:,0]])
        hard=np.eye(2)[acc.argmax(1)]; L=np.where(region[:,None],hard,L)
    skv=region&(L[:,0]>0.5)
    # 皮膚頂點：已知＝本來就是乾淨皮膚、而且不在細線上；其餘內插
    known=skv&isk
    # 和鄰居差很多的頂點（細線經過）也重算
    nb_mean=np.zeros_like(col); deg=np.zeros(n); np.add.at(nb_mean,E[:,0],col[E[:,1]]); np.add.at(nb_mean,E[:,1],col[E[:,0]]); np.add.at(deg,E[:,0],1); np.add.at(deg,E[:,1],1)
    nb_mean/=np.maximum(deg,1)[:,None]
    known&=np.abs(col-nb_mean).sum(1)<40
    bad=skv&~known
    node=skv|(isk&~region); E2=E[node[E[:,0]]&node[E[:,1]]]
    c=col.copy(); c[bad]=SK
    d2=np.zeros(n); np.add.at(d2,E2[:,0],1); np.add.at(d2,E2[:,1],1)
    for _ in range(300):
        acc=np.zeros_like(c); np.add.at(acc,E2[:,0],c[E2[:,1]]); np.add.at(acc,E2[:,1],c[E2[:,0]])
        avg=np.where(d2[:,None]>0,acc/np.maximum(d2,1)[:,None],c); c=np.where(bad[:,None],avg,c)
    vc=c[inv]
    out,_=paint_vc(img,UV,m.I,bad[inv].astype(float),vc,grow=1.0); out=out.astype(np.float32)
    tri=np.where(skv[IW].all(1))[0]; cnt=0
    for t in tri:
        v=m.I[t]; p=UV[v]*[W,H]; cv=vc[v].astype(np.float32)
        x0,y0=np.floor(p.min(0)).astype(int)-1; x1,y1=np.ceil(p.max(0)).astype(int)+1
        x0=max(x0,0); y0=max(y0,0); x1=min(x1,W-1); y1=min(y1,H-1)
        if x1<x0 or y1<y0: continue
        ys,xs=np.mgrid[y0:y1+1,x0:x1+1]; P=np.stack([xs+0.5,ys+0.5],-1).reshape(-1,2)
        a,b,cc=p; v0=b-a; v1=cc-a; v2=P-a; den=v0[0]*v1[1]-v1[0]*v0[1]
        if abs(den)<1e-9: continue
        l1=(v2[:,0]*v1[1]-v1[0]*v2[:,1])/den; l2=(v0[0]*v2[:,1]-v2[:,0]*v0[1])/den; l0=1-l1-l2
        ins=(l0>=-0.05)&(l1>=-0.05)&(l2>=-0.05)
        yy=ys.reshape(-1)[ins]; xx=xs.reshape(-1)[ins]
        L0=np.clip(l0[ins],0,1); L1=np.clip(l1[ins],0,1); L2=np.clip(l2[ins],0,1); s=np.maximum(L0+L1+L2,1e-6)
        ci=(L0[:,None]*cv[0]+L1[:,None]*cv[1]+L2[:,None]*cv[2])/s[:,None]
        dv=np.abs(out[yy,xx]-ci).sum(1)>pix_tol
        out[yy[dv],xx[dv]]=ci[dv]; cnt+=int(dv.sum())
    return np.clip(out,0,255).astype(np.uint8), int(bad.sum()), cnt

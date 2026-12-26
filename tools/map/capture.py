"""從正上方拍 3D 學院的空照圖，並算出走得到的範圍（輸出 /tmp/top.json、top_k.png、top_w.png），接著執行 bake.py
需要：pip install playwright、Google Chrome；在 repo 根目錄執行：python3 tools/map/capture.py && python3 tools/map/bake.py
地圖擴充或外觀大改後重拍一次；範圍（x0、z0、size）改變時，玩家舊的探索紀錄會對不上，要一起轉換。"""
import asyncio, base64, os
from playwright.async_api import async_playwright
JS = """()=>{const W=__world,T=W.THREE,R=W.renderer,sc=W.scene,ph=W.phys;
          let b=[1e9,1e9,-1e9,-1e9];ph.regions.forEach(g=>{const p=g.type=='path'?g.pts:[[g.x-(g.r||g.hw||0),g.z-(g.r||g.hd||0)],[g.x+(g.r||g.hw||0),g.z+(g.r||g.hd||0)]];p.forEach(q=>{b=[Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[0]),Math.max(b[3],q[1])]})});
          const info={b,regions:ph.regions.map(g=>({t:g.type,x:g.x,z:g.z,r:g.r,hw:g.hw,hd:g.hd,rot:g.rot,pts:g.pts,h:g.h,tag:g.tag})),portals:W.ctx.portals.map(p=>[p.id,p.name,p.x,p.z]),lifts:(W.ctx.lifts||[]).map(l=>[l.title,l.x,l.z,l.y0,l.y1,l.names]),inter:(W.ctx.interacts||[]).map(p=>[p.name||p.sub,p.x,p.y,p.z]),labels:(W.ctx.labels||[]).map(l=>[l.name||l.title||l.text||(l.userData&&l.userData.t),l.x||(l.position&&l.position.x)])};
          const box=new T.Box3(),hid=[];
          sc.traverse(o=>{if((o.isMesh||o.isSprite||o.isPoints)&&o.visible){let big=false;if(o.isSprite||o.isPoints)big=true;else{o.geometry.boundingSphere||o.geometry.computeBoundingSphere();const s=o.geometry.boundingSphere.radius*o.matrixWorld.getMaxScaleOnAxis();const m=Array.isArray(o.material)?o.material[0]:o.material;if(m&&(m.side===T.BackSide||(m.transparent&&m.depthWrite===false&&(s>260||(q=>q.max.y>70||q.max.y<-12)(new T.Box3().setFromObject(o))))))big=true;if(!o.isInstancedMesh&&s>900)big=true;}if(big){hid.push(o);o.visible=false}}});
          sc.traverse(o=>{if(o.frustumCulled)o.frustumCulled=false});
          if(W.player.object)W.player.object.visible=false;
          const pad=30,cx=(b[0]+b[2])/2,cz=(b[1]+b[3])/2,half=Math.max(b[2]-b[0],b[3]-b[1])/2+pad;info.view={cx,cz,half};
          const c=new T.OrthographicCamera(-half,half,half,-half,1,1200);c.position.set(cx,500,cz);c.up.set(0,0,-1);c.lookAt(cx,0,cz);c.updateMatrixWorld();
          const f=sc.fog,bg=sc.background;sc.fog=null;const N=2048,rt=new T.WebGLRenderTarget(N,N,{encoding:R.outputEncoding});
          const tm=R.toneMapping;R.shadowMap.autoUpdate=false;const go=(col)=>{sc.background=new T.Color(col);R.setRenderTarget(rt);R.clear();R.render(sc,c);const px=new Uint8Array(N*N*4);R.readRenderTargetPixels(rt,0,0,N,N,px);R.setRenderTarget(null);
 const k=document.createElement('canvas');k.width=k.height=N;const g=k.getContext('2d'),im=g.createImageData(N,N);for(let y=0;y<N;y++)im.data.set(px.subarray((N-1-y)*N*4,(N-y)*N*4),y*N*4);for(let i=3;i<im.data.length;i+=4)im.data[i]=255;g.putImageData(im,0,0);return k.toDataURL('image/png')};
 const A=go('#000000'),B2=go('#ffffff');
 const E=v=>Math.round(v/2)*2,q=[[0,168,0]],st=2,seen=new Set();[...W.ctx.portals.map(p=>[p.x,p.z]),...(W.ctx.lifts||[]).map(l=>[l.x,l.z,l.y1]),[202,-240],[-182,20],[150,55]].forEach(p=>{for(let dx=-6;dx<=6;dx+=2)for(let dz=-6;dz<=6;dz+=2){const x=E(p[0])+dx,z=E(p[1])+dz,y=ph.groundAt(x,z,p[2]!=null?p[2]+1:undefined);if(y!=null&&ph.walkable(x,z,y,.4)&&!ph.blocked(x,z,y,.35))q.push([x,z,y])}});const K=(x,z,y)=>x+','+z+','+Math.round(y/4);seen.add(K(0,168,0));const pts=[];let lim=400000;
 while(q.length&&lim--){const [x,z,y]=q.pop();pts.push([x,z]);for(const [dx,dz] of [[st,0],[-st,0],[0,st],[0,-st]]){const nx=x+dx,nz=z+dz,gy=ph.groundAt(nx,nz,y+1.2);if(gy==null||gy-y>1.2||y-gy>6)continue;if(!ph.walkable(nx,nz,gy,.4)||ph.blocked(nx,nz,gy,.35))continue;const k=K(nx,nz,gy);if(seen.has(k))continue;seen.add(k);q.push([nx,nz,gy]);}}
 info.reach=pts;info.wt=W.totems?Object.keys(W.totems):0;
 return [JSON.stringify(info),A,B2]}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel="chrome", args=["--no-sandbox", "--use-gl=angle", "--enable-unsafe-swiftshader", "--allow-file-access-from-files"])
        pg = await b.new_page(viewport={"width": 1600, "height": 900})
        await pg.goto("file://" + os.path.abspath("world/index.html") + "?char=earth-boy&q=mid&time=day")
        await pg.wait_for_function("window.__world&&__world.ready", timeout=240000)
        await pg.evaluate("var s=document.getElementById('wSkip'); if(s&&!s.hidden) s.click()"); await pg.wait_for_timeout(12000)
        r = await pg.evaluate(JS); open("/tmp/top.json", "w").write(r[0])
        for n, k in (("k", 1), ("w", 2)): open(f"/tmp/top_{n}.png", "wb").write(base64.b64decode(r[k].split(",")[1]))
        await b.close()
asyncio.run(main())

// 重算松柏的面數與原模型包圍盒，寫回 world-eco-conifer.js。執行：node tools/conifer/data.js <three.js r128 路徑> [id 清單，逗號分隔；不給＝全部 31 種]
const fs=require("fs"),path=require("path"),D=path.join(__dirname,"../../world/js/"),T=require(path.resolve(process.argv[2]));
global.window=global; global.location={search:"?conifer=0"}; const run=f=>(0,eval)(fs.readFileSync(D+f,"utf8"));
["world-eco.js","world-eco-plants.js","world-eco-trees.js","world-eco-conifer.js"].forEach(run);
const E=MFWorld.eco,ids=process.argv[3]?process.argv[3].split(","):Object.keys(E.defs).filter(i=>/^eco_tree_(pine|juniper|cypress)_|_spruce$/.test(i)),out={};let bad=0;
for(const id of ids){const d=E.defs[id],b=E.generators[d.lodLevels[0].source.generator](T,0,d.seed).boundingBox,box=[b.min.x,b.min.y,b.min.z,b.max.x,b.max.y,b.max.z].map(v=>+v.toFixed(3)),g=[0,1,2].map(l=>E.coniferGeo(T,id,l,box)),n=g.map(q=>q.index.count/3),c=g[0].boundingBox;
  const err=Math.max(...[c.min.x-box[0],c.min.y-box[1],c.min.z-box[2],c.max.x-box[3],c.max.y-box[4],c.max.z-box[5]].map(Math.abs)); if(n[0]>Math.min(800,d.triangleCount)||n.some((v,l)=>g[l].userData.bark>v*.75)||err>.002||g.some(q=>q.attributes.position.array.some(isNaN)))bad++;
  out[id]=[...n,box]; console.log(id,d.name,"原",d.triangleCount,"→",n.join("/"),"樹皮",g.map(q=>q.userData.bark).join("/"),"尺寸誤差",err.toFixed(4),"微調",JSON.stringify(g[0].userData.fit));}
const f=D+"world-eco-conifer.js";fs.writeFileSync(f,fs.readFileSync(f,"utf8").replace(/\/\*DATA\*\/[\s\S]*?\/\*END\*\//,()=>"/*DATA*/"+JSON.stringify(out)+"/*END*/"));console.log(bad?"有 "+bad+" 種不合格":"全部合格");

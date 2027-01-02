// 改了花盆造型後重算面數：node tools/pots/tris.js <three.js r128 路徑>
global.window=global;const fs=require("fs"),path=require("path"),T=global.THREE=require(path.resolve(process.argv[2])),D=path.join(__dirname,"../../world/js/"),f=D+"world-eco-pots.js",R=/\/\*TRIS\*\/[\s\S]*?\/\*END\*\//,s=fs.readFileSync(f,"utf8").replace(R,"{}");
(0,eval)(fs.readFileSync(D+"world-eco.js","utf8"));(0,eval)(s);const E=MFWorld.eco,o={};for(const k in E.pots)o[k]=[0,1,2].map(l=>E.generators["pot_"+k](T,l).index.count/3);
fs.writeFileSync(f,fs.readFileSync(f,"utf8").replace(R,()=>"/*TRIS*/"+JSON.stringify(o)+"/*END*/"));console.log(JSON.stringify(o));

/* AI 生成的角色模型清單（由 .glb 轉成 .gltf.json＋貼圖，需含 Mixamo 命名骨架）。新增造型時在這裡加一行即可。 */
window.MFCHAR_MODELS = [
  { id: "boy-ai", label: "🧑 男生背包客", url: "models/boy.gltf.json?v=9", face: "models/boy?v=1", height: 1, armAngle: 0.34, headScale: 1.1, legScale: 0.9 },
  { id: "girl-ai", label: "👩 女生背包客", url: "models/girl.gltf.json?v=14", face: "models/girl?v=1", height: 1, armAngle: 0.34, headScale: 1.1, legScale: 0.9 }
];
/* 測試場專用的造型（確認後才放進上面的正式清單）。props：手持道具（js/Props.js） */
window.MFCHAR_LAB_MODELS = [
  { id: "earth-boy", label: "🧙 地元素導師（男）", url: "models/earth_boy.gltf.json?v=12", face: "models/earth_boy?v=2", cloak: "models/earth_boy_cloak.json?v=7", props: ["staff", "book"], locoLimit: { leftleg: 55, rightleg: 55, leftfoot: 12, rightfoot: 12, lefttoebase: 0, righttoebase: 0 }, gloss: { roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.32 }, height: 1, armAngle: 0.34, headScale: 1.1, legScale: 0.9 },
  { id: "earth-girl", label: "🧙‍♀️ 地元素導師（女）", url: "models/earth_girl.gltf.json?v=12", face: "models/earth_girl?v=2", cloak: "models/earth_girl_cloak.json?v=7", props: ["staff", "book"], locoLimit: { leftleg: 55, rightleg: 55, leftfoot: 12, rightfoot: 12, lefttoebase: 0, righttoebase: 0 }, gloss: { roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.32 }, height: 1, armAngle: 0.34, headScale: 1.1, legScale: 0.9 }
];

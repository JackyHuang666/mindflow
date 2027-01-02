// 用法：FONT=<@fontsource/lxgw-wenkai-tc 資料夾> node tools/mind/signs.js  → world/tex/mind/signs.webp（白字透明底）；後面加 2＝signs2（2F）
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), cp = require("child_process");
(async () => { const N = "signs" + (process.argv[2] || ""), h = path.join(__dirname, N + ".html"), t = path.join(__dirname, "_t.html"); fs.writeFileSync(t, fs.readFileSync(h, "utf8").replace(/FONT/g, "file://" + process.env.FONT));
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" }), p = await b.newPage({ viewport: { width: N === "signs" ? 1536 : 1024, height: 1024 } }); await p.goto("file://" + t); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  await p.screenshot({ path: "/tmp/signs.png", omitBackground: true }); await b.close(); fs.unlinkSync(t);
  cp.execSync(`python3 -c "from PIL import Image;Image.open('/tmp/signs.png').save('${path.join(__dirname, "../../world/tex/mind/") + N}.webp',quality=88,method=6)"`); })();

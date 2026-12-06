// Draws splash/source.html into the iPhone and iPad launch images (splash/splash-WxH.png)
// listed in index.html. Run: node tools/splash.js
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sizes = [...html.matchAll(/device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\)[^"]*" href="splash\/splash-(\d+)x(\d+)\.png"/g)];

(async () => {
  const b = await chromium.launch();
  for (const [, w, h, dpr, pw, ph] of sizes) {
    const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
    await p.goto("file://" + path.join(root, "splash/source.html"));
    await p.waitForLoadState("networkidle");
    const out = path.join(root, `splash/splash-${pw}x${ph}.png`);
    await p.screenshot({ path: out });
    console.log(out.replace(root + "/", ""), `${w}x${h} @${dpr}x`);
    await p.close();
  }
  await b.close();
  // 256 colors: about a sixth of the size, and the gradient still looks smooth
  require("child_process").execFileSync("python3", ["-c", `
from PIL import Image; import glob
for f in glob.glob("splash/splash-*.png"):
    Image.open(f).convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(f, optimize=True)
`], { cwd: root, stdio: "inherit" });
})();

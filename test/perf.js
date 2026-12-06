// How long the app takes to open: first visit, and later visits (service worker in place),
// on a slow phone (4× slower CPU) over a mobile connection (150 ms, 1.6 Mbps), signed out
// and signed in (Firebase replaced by test/fake-firebase.js). Run: node test/perf.js
const { chromium, devices } = require("playwright");
const http = require("http");
const fs = require("fs");
const zlib = require("zlib");
const path = require("path");
const { fakeCloud } = require("./fake-firebase");

const PORT = 8782;
const root = path.join(__dirname, "..");

(async () => {
  // Like GitHub Pages on a phone: gzip, and every request (the service worker's too) 150 ms + 1.6 Mbps away
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
  const srv = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    fs.readFile(file, (err, buf) => {
      setTimeout(() => {
        if (err) { res.writeHead(404); return res.end(); }
        const type = TYPES[path.extname(file)] || "application/octet-stream";
        const gz = !type.startsWith("image/") && /gzip/.test(req.headers["accept-encoding"] || "");
        const body = gz ? zlib.gzipSync(buf) : buf;
        res.writeHead(200, { "Content-Type": type, ...(gz ? { "Content-Encoding": "gzip" } : {}), "Cache-Control": "max-age=600" });
        setTimeout(() => res.end(body), (body.length / 200000) * 1000);
      }, 150);
    });
  }).listen(PORT);
  const b = await chromium.launch();
  const runs = {};
  try {
    for (const signedIn of [false, true]) {
      const ctx = await b.newContext({ ...devices["iPhone 13"] });
      if (signedIn) await fakeCloud().attach(ctx, { uid: "u1", name: "A", email: "a@b.c", photo: "" });
      await ctx.addInitScript(([signedIn]) => {
        if (localStorage.getItem("bible.settings")) return;
        localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false }));
        localStorage.setItem("bible.seenVersion", "9.9.9");
        localStorage.setItem("bible.tabs", JSON.stringify([{ b: 42, c: 3, v: 1 }]));
        localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 1, t: Date.now() }]));
        if (signedIn) {
          localStorage.setItem("fake.user", JSON.stringify({ uid: "u1", displayName: "A", email: "a@b.c", photoURL: "" }));
          localStorage.setItem("bible.account", JSON.stringify({ uid: "u1", name: "A", email: "a@b.c", photo: "" }));
        }
      }, [signedIn]);
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      const open = async () => {
        const t0 = Date.now();
        await p.goto(`http://localhost:${PORT}/index.html`, { waitUntil: "commit" });
        await p.waitForSelector('.v[data-v="1"] .t', { timeout: 60000 });
        const text = Date.now() - t0;
        await p.waitForSelector("#splash", { state: "detached", timeout: 60000 });
        return [text, Date.now() - t0];
      };
      const name = signedIn ? "signed in" : "signed out";
      runs[name + ", first visit"] = await open();
      await p.waitForTimeout(4000); // the service worker installs
      const later = [];
      for (let i = 0; i < 3; i++) later.push(await open());
      runs[name + ", later visits"] = later.reduce((a, x) => [a[0] + x[0] / 3, a[1] + x[1] / 3], [0, 0]).map(Math.round);
      await ctx.close();
    }
  } finally {
    await b.close();
    srv.close();
  }
  for (const [k, [text, ready]] of Object.entries(runs)) console.log(`${k.padEnd(26)} text ${String(text).padStart(5)} ms   launch screen gone ${String(ready).padStart(5)} ms`);
})();

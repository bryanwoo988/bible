// A note's keyboard can push the page behind the sheet on phones. After saving,
// the reader must be back where it was, and the spot it remembers must not move.
// Run: node test/sheet-scroll.js   (serves the app itself on port 8772)
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8772;
const root = path.join(__dirname, "..");
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.clear();
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv" }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 39, c: 10, v: 1 }]));
      localStorage.setItem("bible.activeTab", "0");
      localStorage.setItem("bible.history", JSON.stringify([{ b: 39, c: 10, v: 1, t: Date.now() }]));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => check(false, "page error: " + e.message));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="1"] .zh .t');
    while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await p.waitForTimeout(200); }
    await p.waitForTimeout(500);
    const y0 = await p.evaluate(() => window.scrollY);

    // Select a word in verse 1, as a long press would.
    await p.evaluate(() => {
      const t = document.querySelector('.v[data-v="1"] .zh .t').firstChild;
      const s = t.data.indexOf("病症");
      const r = document.createRange();
      r.setStart(t, s); r.setEnd(t, s + 2);
      getSelection().removeAllRanges(); getSelection().addRange(r);
    });
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('#actionbar [data-act="note"]');
    await p.waitForSelector("#sheet:not([hidden]) textarea");
    await p.fill("#sheet textarea", "sheng bing");
    // What the iPhone keyboard does: push the page behind the sheet down.
    await p.evaluate(() => { document.body.style.overflow = "visible"; window.scrollTo(0, 900); });
    await p.waitForTimeout(400);
    await p.evaluate(() => (document.body.style.overflow = ""));
    await p.click("#note-save");
    await p.waitForTimeout(700);

    const y1 = await p.evaluate(() => window.scrollY);
    check(Math.abs(y1 - y0) < 3, `page back where it was after saving (was ${y0}, now ${y1})`);
    const v = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.tabs"))[0].v);
    check(v === 1, `remembered verse is still 1 (got ${v})`);
    const saved = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("bible.rnotes") || "{}")).length);
    check(saved === 1, "the note was saved");

  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

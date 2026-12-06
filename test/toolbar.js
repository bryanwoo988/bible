// Settings → the toolbar for selected verses: reorder by dragging, hide buttons, reset.
// Run: node test/toolbar.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8784;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(800);
  const b = await chromium.launch();
  const errors = [];
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "en", zh: "cuv", en: "niv", listen: false }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 39, c: 6, v: 2 }]));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    const shot = async (name) => shots && (await wait(250), await p.screenshot({ path: path.join(shots, name) }));
    const bar = () => p.$$eval(".ab-actions > button:not([hidden])", (bs) => bs.map((x) => x.dataset.act || "done"));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="2"] .t');

    // The colour dots fit next to "Highlight / Underline" in English
    await p.click('.v[data-v="2"] .t');
    await p.waitForSelector("#actionbar:not([hidden])");
    const fits = () => p.evaluate(() => {
      const r = document.querySelector("#actionbar").getBoundingClientRect().right;
      return [...document.querySelectorAll(".colors button, .ab-actions button")].every((x) => x.getBoundingClientRect().right <= r - 2);
    });
    check(await fits(), "English: all five colours and the buttons fit");
    check(JSON.stringify(await bar()) === JSON.stringify(["note", "pray", "bookmark", "read", "copy", "image", "clear", "done"]), "the usual order to start with");
    await shot("t1-before.png");
    await p.click('[data-act="done"]');

    // Settings: turn 听 off, move Note to the end
    await p.click('[data-nav="settings"]');
    await p.waitForSelector("#tb-list");
    await p.click('[data-tb="read"]');
    check((await p.getAttribute('[data-tb="read"]', "aria-checked")) === "false", "Listen switched off");
    const handle = await p.$('#tb-list li[data-id="note"] .drag');
    const target = await p.$('#tb-list li[data-id="clear"]');
    const hb = await handle.boundingBox(), tb = await target.boundingBox();
    await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await p.mouse.down();
    for (let i = 1; i <= 12; i++) await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + ((tb.y + tb.height * 0.8 - hb.y) * i) / 12);
    await p.mouse.up();
    await wait(200);
    const order = await p.$$eval("#tb-list li", (ls) => ls.map((l) => l.dataset.id));
    check(order[order.length - 1] === "note", "Note dragged to the end " + JSON.stringify(order));
    const prev = await p.$$eval("#tb-prev button", (bs) => bs.map((x) => x.textContent.trim()));
    check(JSON.stringify(prev) === JSON.stringify(["Pray", "Save", "Copy", "Image", "Clear", "Note", "Done"]), "the preview shows it " + JSON.stringify(prev));
    await p.$eval("#tb-list", (el) => el.closest(".set-group").scrollIntoView({ block: "center" }));
    await shot("t2-settings.png");

    // The reader's bar follows, also after reopening the app
    await p.reload();
    await p.waitForSelector('.v[data-v="2"] .t');
    await p.click('.v[data-v="2"] .t');
    await p.waitForSelector("#actionbar:not([hidden])");
    check(JSON.stringify(await bar()) === JSON.stringify(["pray", "bookmark", "copy", "image", "clear", "note", "done"]), "the bar after reopening: Listen gone, Note last");
    await shot("t3-after.png");
    await p.click('[data-act="note"]');
    check(await p.isVisible("#sheet"), "a moved button still works");
    await p.click("#sheet-close");

    // Reset
    await p.click('[data-act="done"]').catch(() => {});
    await p.click('[data-nav="settings"]');
    await p.click("#tb-reset");
    check(JSON.stringify(await p.$$eval("#tb-list li", (ls) => ls.map((l) => l.dataset.id))) === JSON.stringify(["note", "pray", "bookmark", "read", "copy", "image", "clear"]), "Reset puts the usual order back");
    check(await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("bible.settings")); return !s.actOrder && !s.actHide; }), "and forgets the choice");

    // iPhone SE in English
    await p.setViewportSize({ width: 320, height: 568 });
    await p.click('[data-nav="bible"]');
    await p.click('.v[data-v="2"] .t');
    await p.waitForSelector("#actionbar:not([hidden])");
    check(await fits(), "iPhone SE, English: everything fits");
    await shot("t4-se.png");
    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

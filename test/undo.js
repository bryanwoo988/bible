// Deleting a note, a highlight or a saved passage shows 撤销 for 3 seconds, which
// puts it back. Run: node test/undo.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8778;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch();
  const errors = [];
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.clear();
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 42, c: 3, v: 16 }]));
      localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 16, t: Date.now() }]));
      localStorage.setItem("bible.notes", JSON.stringify({ "42.3.16": { text: "神爱世人", t: Date.now() } }));
      localStorage.setItem("bible.marks", JSON.stringify({ "42.3.17": { hl: "green", t: Date.now() } }));
    });
    const p = await ctx.newPage();
    let dialogs = 0;
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => { dialogs++; d.accept(); });
    const shot = (name) => shots && p.screenshot({ path: path.join(shots, name) });
    const ls = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem("bible." + k) || "null"), k);
    const undo = async () => { await p.waitForSelector("#toast button"); await p.click("#toast button"); await p.waitForTimeout(150); };
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="16"] .zh .t');
    while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await p.waitForTimeout(200); }

    // A verse note: 删除 in its sheet, then 撤销
    await p.click('.v[data-v="16"] .note-preview');
    await p.click("#note-del");
    check(!(await ls("notes"))["42.3.16"] && !(await p.$('.v[data-v="16"] .note-preview')), "note deleted");
    check((await p.textContent("#toast")).includes("笔记已删除") && (await p.textContent("#toast button")) === "撤销", "toast: 笔记已删除 · 撤销");
    await p.waitForTimeout(300);
    await shot("u1-note.png");
    await undo();
    check((await ls("notes"))["42.3.16"]?.text === "神爱世人" && await p.$('.v[data-v="16"] .note-preview'), "撤销 brings the note back");

    // Highlighted words: their menu's 清除, then 撤销
    await p.evaluate(() => {
      const n = document.querySelector('.v[data-v="16"] .zh .t').firstChild;
      const r = document.createRange();
      r.setStart(n, 0); r.setEnd(n, 4);
      getSelection().removeAllRanges(); getSelection().addRange(r);
    });
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('#colors [data-c="yellow"]');
    await p.waitForSelector('.v[data-v="16"] .r[data-rh="yellow"]');
    await p.click('.v[data-v="16"] .r[data-rh="yellow"]');
    await p.click('[data-do="remove"]');
    check(!(await p.$('.v[data-v="16"] .r[data-rh="yellow"]')) && !Object.keys(await ls("ranges")).length, "highlight cleared");
    await undo();
    check(await p.$('.v[data-v="16"] .r[data-rh="yellow"]') && Object.keys(await ls("ranges")).length === 1, "撤销 brings the highlight back");

    // 我的 → 笔记 and 画线: deleting asks nothing, 撤销 puts it back in the list and the reader
    await p.click('[data-nav="me"]');
    await p.click('#lib-seg [data-tab="notes"]');
    await p.waitForSelector('[data-del="note|42.3.16"]');
    await p.click('[data-del="note|42.3.16"]');
    check(!(await p.$('[data-del="note|42.3.16"]')) && !(await ls("notes"))["42.3.16"], "note deleted from the list");
    await undo();
    check(await p.$('[data-del="note|42.3.16"]') && (await ls("notes"))["42.3.16"], "撤销 puts it back in the list");
    await p.click('#lib-seg [data-tab="marks"]');
    await p.waitForSelector('[data-del="mark|42.3.17"]');
    await p.click('[data-del="mark|42.3.17"]');
    check(!(await ls("marks"))["42.3.17"], "verse highlight deleted from the list");
    await p.waitForTimeout(300);
    await shot("u2-list.png");
    await undo();
    check((await ls("marks"))["42.3.17"]?.hl === "green" && await p.$('[data-del="mark|42.3.17"]'), "撤销 puts it back");
    await p.click('[data-nav="bible"]');
    await p.waitForTimeout(300);
    check(await p.$('.v[data-v="17"][data-hl="green"]') && await p.$('.v[data-v="16"] .note-preview'), "the reader shows them again");

    // After 3 seconds the toast goes and the delete stays
    await p.click('.v[data-v="16"] .note-preview');
    await p.click("#note-del");
    await p.waitForTimeout(3200);
    check(!(await p.isVisible("#toast")) && !(await ls("notes"))["42.3.16"], "after 3 seconds it is gone for good");
    check(!dialogs, "no 确认 dialogs");
    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

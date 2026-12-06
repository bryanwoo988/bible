// 收藏: saving passages into folders, creating, renaming, reordering and deleting
// folders, and old bookmarks becoming 未分类. Run: node test/folders.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8773;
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
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 42, c: 3, v: 1 }]));
      localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 1, t: Date.now() }]));
      // Bookmarks from an older version
      localStorage.setItem("bible.bookmarks", JSON.stringify({ "42.3.16": 2, "18.23.1": 1 }));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    const shot = (name) => shots && p.screenshot({ path: path.join(shots, name) });
    const folders = () => p.evaluate(() => JSON.parse(localStorage.getItem("bible.folders") || "null"));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="16"]');
    while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await p.waitForTimeout(200); }

    check(await p.$('.v[data-v="16"] .bm-ribbon'), "old bookmark still shows its ribbon in the reader");

    // Pray → Anxiety: the save button on a card
    await p.click('[data-nav="pray"]');
    await p.click('[data-topic="anxiety"]');
    await p.waitForSelector('.pr-save[data-save="0"]');
    await p.waitForTimeout(300);
    await shot("f1-topic.png");
    await p.click('.pr-save[data-save="0"]');
    await p.waitForSelector("#fav-pick [data-f]");
    check((await p.$$("#fav-pick [data-f]")).length === 1, "picker lists 未分类 only at first");
    await p.click("[data-new]");
    await p.fill("#fav-new input", "为面试祷告");
    await p.press("#fav-new input", "Enter");
    await p.waitForTimeout(200);
    await shot("f2-picker.png");
    let f = await folders();
    check(f.length === 2 && f[1].name === "为面试祷告" && f[1].items[0] === "49.4.6-7", "new folder holds 腓4:6-7");
    check(f[0].items.length === 2, "old bookmarks are in 未分类");
    await p.click("#fav-done");
    await p.waitForTimeout(200);
    check(await p.$('.pr-save[data-save="0"].on'), "card shows it is saved");

    // Second passage into the same folder, plus a second folder
    await p.click('.pr-save[data-save="1"]');
    await p.click('#fav-pick [data-f]:not([data-f="inbox"])');
    await p.click("[data-new]");
    await p.fill("#fav-new input", "每天早上");
    await p.press("#fav-new input", "Enter");
    await p.click("#fav-done");
    f = await folders();
    check(f[1].items.join() === "59.5.7,49.4.6-7" && f[2].items.join() === "59.5.7", "passage saved in two folders");

    // Focus mode bookmark button uses the same picker
    await p.click('.pr-v[data-k="2"]');
    await p.waitForSelector('[data-act="bm"]');
    await p.click('[data-act="bm"]');
    await p.click('#fav-pick [data-f="inbox"]');
    await p.click("#fav-done");
    f = await folders();
    check(f[0].items[0] === "39.6.34", "focus mode saves to 未分类");

    // 我的 → 收藏
    await p.click('[data-nav="me"]');
    await p.click('#lib-seg [data-tab="bookmarks"]');
    await p.waitForSelector("[data-folder]");
    await shot("f3-folders.png");
    // Drag 每天早上 above 为面试祷告
    const handles = await p.$$("#fav-sort .drag");
    const b1 = await handles[1].boundingBox(), b0 = await handles[0].boundingBox();
    await p.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2);
    await p.mouse.down();
    await p.mouse.move(b0.x + b0.width / 2, b0.y + 4, { steps: 8 });
    await p.mouse.up();
    f = await folders();
    check(f.map((x) => x.name).join() === ",每天早上,为面试祷告", "dragging reorders folders");

    // Open a folder, add by reference, reorder, remove
    await p.click('[data-folder="' + f[2].id + '"]');
    await p.waitForSelector("#fav-items [data-text]");
    await p.fill("#fav-ref", "约14:27");
    await p.press("#fav-ref", "Enter");
    await p.waitForTimeout(300);
    await p.fill("#fav-ref", "赛 41:10-11");
    await p.press("#fav-ref", "Enter");
    await p.waitForTimeout(300);
    await p.waitForTimeout(500);
    await shot("f4-folder.png");
    await p.fill("#fav-ref", "nonsense");
    await p.press("#fav-ref", "Enter");
    await p.waitForTimeout(300);
    f = await folders();
    check(f[2].items.join() === "22.41.10-11,42.14.27,59.5.7,49.4.6-7", "verses added by typing a reference: " + f[2].items.join());
    const hs = await p.$$("#fav-items .drag");
    const s3 = await hs[3].boundingBox(), s0 = await hs[0].boundingBox();
    await p.mouse.move(s3.x + s3.width / 2, s3.y + s3.height / 2);
    await p.mouse.down();
    await p.mouse.move(s0.x + s0.width / 2, s0.y + 4, { steps: 10 });
    await p.mouse.up();
    f = await folders();
    check(f[2].items[0] === "49.4.6-7", "dragging reorders verses: " + f[2].items.join());
    await p.click('[data-rm="42.14.27"]');
    f = await folders();
    check(!f[2].items.includes("42.14.27"), "remove takes a verse out");

    // Rename, then delete moving verses to 未分类
    await p.click("#fav-more");
    await p.fill(".sheet .fav-form input", "面试");
    await p.press(".sheet .fav-form input", "Enter");
    await p.waitForTimeout(200);
    check((await p.textContent("#page-title")) === "面试", "rename shows in the title");
    await p.waitForTimeout(1800);
    await p.click("#fav-more");
    await p.waitForTimeout(200);
    await shot("f5-edit.png");
    await p.click('[data-del-folder="move"]');
    await p.waitForTimeout(200);
    f = await folders();
    check(f.length === 2 && f[0].items.includes("22.41.10-11") && f[0].items.includes("49.4.6-7"), "delete moves verses to 未分类");

    // Reader: select text in verses 7-8 and save it as one passage
    await p.click('[data-nav="bible"]');
    await p.waitForTimeout(300);
    if (!(await p.$('.v[data-v="8"]'))) await p.click('[data-nav="bible"]');
    await p.waitForSelector('.v[data-v="8"] .zh .t');
    await p.evaluate(() => {
      const a = document.querySelector('.v[data-v="7"] .zh .t').firstChild, z = document.querySelector('.v[data-v="8"] .zh .t').firstChild;
      const r = document.createRange();
      r.setStart(a, 1); r.setEnd(z, 3);
      getSelection().removeAllRanges(); getSelection().addRange(r);
    });
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('#actionbar [data-act="bookmark"]');
    await p.waitForSelector("#fav-pick");
    await p.waitForTimeout(200);
    await shot("f6-reader.png");
    await p.click('#fav-pick [data-f]:not([data-f="inbox"])');
    await p.click("#fav-done");
    await p.waitForTimeout(200);
    f = await folders();
    check(f[1].items[0] === "42.3.7-8", "reader saves selected verses as one passage: " + f[1].items[0]);
    check(await p.$('.v[data-v="7"] .bm-ribbon') && await p.$('.v[data-v="8"] .bm-ribbon'), "both verses show the ribbon");
    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

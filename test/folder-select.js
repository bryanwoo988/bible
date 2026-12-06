// 收藏 folder, 选择 mode: select several or all, move, copy, merge into one
// passage, delete. Run: node test/folder-select.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8777;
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
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false, libTab: "bookmarks" }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 39, c: 6, v: 9 }]));
      localStorage.setItem("bible.history", JSON.stringify([{ b: 39, c: 6, v: 9, t: Date.now() }]));
      localStorage.setItem("bible.folders", JSON.stringify([
        { id: "inbox", name: "", items: ["39.6.10", "39.6.11", "39.6.12", "39.6.13", "42.3.16"] },
        { id: "f1", name: "主祷文", items: ["39.6.9"] },
      ]));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    const shot = (name) => shots && p.screenshot({ path: path.join(shots, name) });
    const folders = () => p.evaluate(() => JSON.parse(localStorage.getItem("bible.folders")));
    const tick = (k) => p.click(`#fav-items li[data-id="${k}"] .main`);
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForTimeout(800);
    while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await p.waitForTimeout(200); }
    await p.waitForSelector('.v[data-v="10"] .bm-ribbon');
    await p.click('[data-nav="me"]');
    await p.click('[data-folder="inbox"]');
    await p.waitForSelector("#fav-items [data-text]");

    // 选择 → tick 6:10-6:13 → 合并成一段
    await p.click("#fav-sel");
    check(await p.isVisible("#sel-dock"), "选择 shows the action bar");
    for (const v of [10, 11, 12, 13]) await tick(`39.6.${v}`);
    check((await p.textContent(".sel-bar span")) === "已选 4 段", "4 selected");
    check(await p.isVisible('[data-sel-act="merge"]'), "合并 offered for 太6:10-13");
    await p.waitForTimeout(400);
    await shot("s1-select.png");
    await p.click('[data-sel-act="merge"]');
    let f = await folders();
    check(f[0].items.join() === "39.6.10-13,42.3.16", "merged into 太6:10-13: " + f[0].items.join());
    check(!(await p.isVisible("#sel-dock")), "back to normal after");

    // Not consecutive: no merge
    await p.click("#fav-sel");
    await tick("39.6.10-13");
    await tick("42.3.16");
    check(!(await p.isVisible('[data-sel-act="merge"]')), "no 合并 for passages apart");
    await p.click("#fav-sel");

    // Long press starts 选择 with that one ticked; 全选; 复制到 主祷文
    const box = await (await p.$('#fav-items li[data-id="42.3.16"] .main')).boundingBox();
    await p.mouse.move(box.x + 40, box.y + 10);
    await p.mouse.down();
    await p.waitForTimeout(650);
    await p.mouse.up();
    await p.waitForTimeout(100);
    check(await p.$('#fav-items li[data-id="42.3.16"].on'), "long press selects that passage");
    check((await p.textContent("#page-title")) === "未分类", "and stays on the folder");
    await p.click("[data-sel-all]");
    check((await p.textContent(".sel-bar span")) === "已选 2 段" && (await p.textContent("[data-sel-all]")) === "取消全选", "全选 picks all, then offers 取消全选");
    await p.click('[data-sel-act="copy"]');
    await p.waitForSelector('#sheet:not([hidden]) [data-f="f1"]');
    await p.waitForTimeout(500);
    await shot("s2-copy.png");
    await p.click('[data-f="f1"]');
    f = await folders();
    check(f[1].items.join() === "39.6.10-13,42.3.16,39.6.9" && f[0].items.length === 2, "copied to 主祷文, still here");

    // 移到 a new folder
    await p.click("#fav-sel");
    await tick("42.3.16");
    await p.click('[data-sel-act="move"]');
    await p.click("#sheet [data-new]");
    await p.fill("#fav-new input", "福音");
    await p.press("#fav-new input", "Enter");
    await p.waitForTimeout(200);
    f = await folders();
    check(f[2]?.name === "福音" && f[2].items.join() === "42.3.16" && f[0].items.join() === "39.6.10-13", "moved to a new folder 福音");
    await p.waitForTimeout(300);
    await shot("s3-moved.png");

    // 全选 → 删除
    await p.click("#fav-sel");
    await p.click("[data-sel-all]");
    await p.click('[data-sel-act="delete"]');
    f = await folders();
    check(!f[0].items.length && f[1].items.length === 3, "deleted from this folder only");
    check((await p.textContent("#toast")).startsWith("已删除 1 段"), "the toast says so, with 撤销");
    await shot("s4-undo.png");
    await p.click("#toast button");
    f = await folders();
    check(f[0].items.join() === "39.6.10-13" && (await p.$('#fav-items li[data-id="39.6.10-13"]')), "撤销 puts it back");

    // ✕ on one passage: 撤销 for 3 seconds, then it's gone; the reader's ribbon goes too
    await p.click("#page-back");
    await p.click('[data-folder="f1"]');
    await p.click('[data-rm="39.6.9"]');
    check(!(await folders())[1].items.includes("39.6.9") && await p.isVisible("#toast button"), "✕ removes it at once, with 撤销");
    await p.click("#toast button");
    check((await folders())[1].items.includes("39.6.9") && (await p.$('[data-rm="39.6.9"]')), "撤销 brings it back");
    await p.click('[data-rm="39.6.9"]');
    await p.waitForTimeout(3200);
    check(!(await p.isVisible("#toast")), "the 撤销 toast goes after 3 seconds");
    for (const k of ["39.6.10-13", "42.3.16"]) await p.click(`[data-rm="${k}"]`);
    await p.click("#page-back");
    await p.click('[data-folder="inbox"]');
    await p.click('[data-rm="39.6.10-13"]');
    check(!(await folders())[1].items.length && !(await folders())[0].items.length, "removed");
    await p.click('[data-nav="bible"]');
    await p.waitForTimeout(300);
    check(await p.$('.v[data-v="10"]') && !(await p.$('.v[data-v="10"] .bm-ribbon')) && !(await p.$('.v[data-v="9"] .bm-ribbon')), "the reader no longer shows the ribbon");
    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

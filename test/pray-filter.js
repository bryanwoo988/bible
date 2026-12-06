// 祷告 topic: show all / with 小记 / without / 已蒙应允, and sort by the 小记's date.
// Run: node test/pray-filter.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8779;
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
      localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 1, t: Date.now() }]));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    const shot = (name) => shots && p.screenshot({ path: path.join(shots, name) });
    const shown = () => p.$$eval("#pr-list .pr-v, #pr-mine .pr-v", (els) => els.map((e) => Number(e.dataset.k)));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForTimeout(800);
    while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await p.waitForTimeout(200); }
    await p.click('[data-nav="pray"]');
    await p.click('[data-topic="anxiety"]');
    await p.waitForSelector('.pr-v[data-k="5"] .t');
    const all = await shown();
    check(all.length === 6 && (await p.isVisible("#pr-filter")), "6 passages, filter row shown");

    // 小记 on passages 3 (oldest), 0, then 4 (answered)
    const note = async (k, text, done) => {
      await p.click(`.pr-v[data-k="${k}"] [data-sn-edit]`);
      await p.fill(`.pr-v[data-k="${k}"] .pr-sn textarea`, text);
      if (done) await p.check(`.pr-v[data-k="${k}"] .pr-sn input[type=checkbox]`);
      await p.click(`.pr-v[data-k="${k}"] [data-sn-save]`);
      await p.waitForTimeout(30);
    };
    await note(3, "第一条");
    await note(0, "第二条");
    await note(4, "第三条", true);
    await p.click('[data-show="all"]'); // redraw the counts
    const count = (f) => p.textContent(`[data-show="${f}"] .n`);
    check((await count("all")) === "6" && (await count("notes")) === "3" && (await count("nonotes")) === "3" && (await count("answered")) === "1", "chips count 6 / 3 / 3 / 1");
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(300);
    await shot("q1-all.png");

    await p.click('[data-show="notes"]');
    check((await shown()).join() === "0,3,4", "有小记: " + (await shown()).join());
    await p.selectOption("#pr-sort", "noteNew");
    check((await shown()).join() === "4,0,3", "小记 新到旧: " + (await shown()).join());
    await p.selectOption("#pr-sort", "noteOld");
    check((await shown()).join() === "3,0,4", "小记 旧到新: " + (await shown()).join());
    await p.waitForTimeout(300);
    await shot("q2-notes-old.png");
    await p.click('[data-show="nonotes"]');
    check((await shown()).join() === "1,2,5", "没小记: " + (await shown()).join());
    await p.click('[data-show="answered"]');
    check((await shown()).join() === "4", "已蒙应允: " + (await shown()).join());
    await p.waitForTimeout(300);
    await shot("q3-answered.png");

    // A card opens its own passage, counted among those shown
    await p.click('.pr-v[data-k="4"] .pr-z');
    await p.waitForSelector("#pr-text .t");
    check((await p.textContent("#page-title")) === "1 / 1" && (await p.textContent('[data-act="next"]')) === "完成", "a filtered card opens as 1 / 1");
    // The choice stays while the app is open; 全部 + 原本顺序 is the normal page
    await p.click("#page-back");
    await p.waitForSelector("#pr-filter");
    check((await shown()).join() === "4", "the filter stays when coming back");
    // 逐段默念 walks the passages shown, in their order: 有小记, 旧到新 = 3, 0, 4
    await p.click('[data-show="notes"]');
    await p.click(".pr-start");
    await p.waitForSelector("#pr-text .t");
    const ref = () => p.textContent(".pr-focus > .pr-ref");
    check((await p.textContent("#page-title")) === "1 / 3" && (await ref()).includes("诗篇 55:22"), "逐段默念 starts at the oldest 小记: " + (await ref()));
    await p.click('[data-act="next"]');
    await p.waitForSelector("#pr-text .t");
    check((await p.textContent("#page-title")) === "2 / 3" && (await ref()).includes("腓立比书 4:6"), "next is the second one");
    await p.click('[data-act="next"]');
    await p.waitForSelector("#pr-text .t");
    check((await p.textContent("#page-title")) === "3 / 3" && (await ref()).includes("以赛亚书 41:10") && (await p.textContent('[data-act="next"]')) === "完成", "and the last is the newest");
    await p.click('[data-act="next"]');
    await p.waitForSelector("#pr-filter");

    // Passages I add keep the day they were added; sort 加入：新到旧
    await p.click('[data-show="all"]');
    for (const ref of ["诗46:1", "罗8:28"]) {
      await p.fill("#pr-ref", ref);
      await p.press("#pr-ref", "Enter");
      await p.waitForTimeout(250);
    }
    const added = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.pray")).added);
    check(added["anxiety|18.46.1"] > 0 && added["anxiety|44.8.28"] >= added["anxiety|18.46.1"], "the times are kept");
    await p.waitForSelector('.pr-v[data-k="7"]');
    check((await p.textContent('.pr-v[data-k="7"] .pr-tag')) === "我加的 · 今天", "我加的 · 今天");
    await p.selectOption("#pr-sort", "addNew");
    check((await shown()).join() === "7,6,0,1,2,3,4,5", "加入 新到旧: " + (await shown()).join());
    await p.selectOption("#pr-sort", "addOld");
    check((await shown()).join() === "0,1,2,3,4,5,6,7", "加入 旧到新: " + (await shown()).join());
    await p.selectOption("#pr-sort", "addNew");
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(300);
    await shot("q4-added.png");

    // Removing an added passage and tapping 撤销 brings back its date too
    await p.click('.pr-v[data-k="7"] [data-rm]');
    await p.waitForSelector("#toast button");
    let st = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.pray")));
    check(!st.extra.anxiety.includes("44.8.28") && !st.added["anxiety|44.8.28"], "removed, with its date");
    await p.click("#toast button");
    st = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.pray")));
    check(st.extra.anxiety.includes("44.8.28") && st.added["anxiety|44.8.28"] === added["anxiety|44.8.28"], "撤销 brings it back with the same date");

    await p.selectOption("#pr-sort", "order");
    check((await shown()).join() === "0,1,2,3,4,5,6,7", "全部 + 原本顺序 shows the topic as before");
    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

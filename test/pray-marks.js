// Prayer page: select words to highlight or write a note (the same marks as the
// reader), notes under the passage, prayer visits in 历史, and the verses around a
// passage shown in place. Run: node test/pray-marks.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8775;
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
      localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 1, t: Date.now() - 60000 }]));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    const shot = (name) => shots && p.screenshot({ path: path.join(shots, name) });
    const ls = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem("bible." + k) || "null"), k);
    // Select `word` inside the n-th .t of `sel` (as a long press would).
    const select = (sel, word) => p.evaluate(([sel, word]) => {
      for (const t of document.querySelectorAll(sel)) {
        const walker = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = walker.nextNode())) {
          const i = n.data.indexOf(word);
          if (i < 0 || n.parentElement.closest("[hidden]")) continue;
          const r = document.createRange();
          r.setStart(n, i); r.setEnd(n, i + word.length);
          getSelection().removeAllRanges(); getSelection().addRange(r);
          return true;
        }
      }
      return false;
    }, [sel, word]);

    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector(".v .t");
    while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await p.waitForTimeout(200); }

    await p.click('[data-nav="pray"]');
    await p.click('[data-topic="anxiety"]');
    await p.waitForSelector('.pr-v[data-k="1"] .t');
    await p.click('.pr-v[data-k="1"]');
    await p.waitForSelector("#pr-text .t");
    check((await p.textContent("#page-title")) === "2 / 6", "focus page open on 彼前5:7");

    // Highlight some Chinese words
    check(await select("#pr-text .pr-z .t", "一切的忧虑卸给神"), "selected Chinese words");
    await p.waitForSelector("#actionbar:not([hidden])");
    check(await p.isVisible("#actionbar"), "the action bar shows on the prayer page");
    check(!(await p.isVisible('#actionbar [data-act="read"]')), "no read-aloud button in it (the page has its own)");
    await shot("p1-select.png");
    await p.click('#colors [data-c="yellow"]');
    await p.waitForSelector('#pr-text .r[data-rh="yellow"]');
    let ranges = Object.values(await ls("ranges"));
    check(ranges.length === 1 && ranges[0].b === 59 && ranges[0].c === 5 && ranges[0].v === 7 && ranges[0].lang === "zh" && ranges[0].q === "一切的忧虑卸给神", "the highlight is saved on 彼前5:7");
    check((await p.textContent('#pr-text .r[data-rh="yellow"]')) === "一切的忧虑卸给神", "only those words are highlighted");

    // A note on English words
    await select("#pr-text .pr-e .t", "cares for you");
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('#actionbar [data-act="note"]');
    await p.waitForSelector("#note-text");
    await p.fill("#note-text", "面试前一晚很紧张，读到这句就安心了。");
    await p.click("#note-save");
    await p.waitForSelector("#pr-text .pr-note");
    check((await p.textContent("#pr-text .pr-note-h")).includes("cares for you"), "the note shows under the passage with its words");
    await p.waitForTimeout(1900);
    await shot("p2-marked.png");

    // Tap the highlighted words: their menu
    await p.click('#pr-text .r[data-rh="yellow"]');
    await p.waitForSelector("#sheet:not([hidden])");
    check(true, "tapping marked words opens their menu");
    await p.click("#sheet-close");

    // The verses around it, in place
    await p.click('[data-act="ctx"]');
    await p.waitForSelector("#pr-before .pr-cv");
    check((await p.$$("#pr-before .pr-cv")).length === 3 && (await p.$$("#pr-after .pr-cv")).length === 3, "3 verses before and after");
    check((await p.textContent('[data-act="ctx"] span')) === "收起", "the button now folds them away");
    await p.waitForTimeout(600);
    await shot("p3-context.png");
    await p.click('[data-act="ctx"]');
    check(!(await p.$("#pr-before .pr-cv")), "folded away again");

    // A verse with the 和合本's own note: offsets must match the reader's text
    await p.click("#page-back");
    await p.click("#page-back");
    await p.click('[data-topic="confess"]');
    await p.waitForSelector('.pr-v[data-k="1"] .t');
    await p.click('.pr-v[data-k="1"]');
    await p.waitForSelector("#pr-text .t");
    check(!(await p.textContent("#pr-text .pr-z")).includes("注") || !(await p.isVisible("#pr-text [hidden]")), "the note in 诗51:10 stays hidden");
    await select("#pr-text .pr-z .t", "的灵");
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('#colors [data-c="green"]');
    await p.waitForTimeout(300);
    ranges = Object.values(await ls("ranges"));
    const ps = ranges.find((r) => r.b === 18);
    const raw = await p.evaluate(async () => (await (await fetch("data/cuv/19.json")).json())[50][9]);
    check(ps && raw.slice(ps.s, ps.e) === "的灵", `offsets are on the full verse text (${ps && raw.slice(ps.s, ps.e)})`);

    // 历史 lists the passages prayed
    await p.click('[data-nav="me"]');
    await p.click('#lib-seg [data-tab="history"]');
    await p.waitForSelector("[data-pray]");
    const rows = await p.$$eval("#lib-list .row", (els) => els.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
    check(rows[0].includes("认罪悔改") && rows[0].includes("诗篇 51:10") && rows[1].includes("忧虑不安") && rows[1].includes("彼得前书 5:7"), "history lists the passages prayed: " + rows.slice(0, 3).join(" | "));
    check(rows.some((r) => r.includes("约翰福音 3:1")), "and the chapter read before");
    await shot("p4-history.png");
    await p.click('[data-pray^="anxiety|1|"]');
    await p.waitForSelector("#pr-text .t");
    check((await p.textContent("#page-title")) === "2 / 6", "tapping it goes back to that passage");

    // The reader shows the same marks
    await p.click('[data-act="ctx"]');
    await p.waitForSelector('[data-act="chapter"]');
    await p.click('[data-act="chapter"]');
    await p.waitForSelector('.v[data-v="7"] .r[data-rh="yellow"]');
    check(true, "the reader shows the highlight made on the prayer page");
    check(await p.$('.v[data-v="7"] .rnote'), "and the note");
    check((await ls("history"))[0].p === undefined, "reading the chapter adds a reading entry");

    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

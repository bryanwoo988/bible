// Visits every page in each interface language and both themes, with saved data,
// and checks for JS errors, text wider than the screen, untranslated keys and
// broken values (undefined, NaN, {n}). Run: node test/sweep.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8780;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg) => { if (!ok) { console.log("FAIL " + msg); failed++; } };

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch();
  let pages = 0;
  try {
    for (const ui of ["zhs", "zht", "en"]) {
      for (const theme of ["light", "dark"]) {
        const ctx = await b.newContext({ ...devices["iPhone SE"], serviceWorkers: "block", colorScheme: theme });
        await ctx.addInitScript(([ui]) => {
          if (sessionStorage.s) return;
          sessionStorage.s = 1;
          localStorage.clear();
          const now = Date.now();
          localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui, zh: ui === "zht" ? "cuvt" : "cuv", en: "niv", listen: false }));
          localStorage.setItem("bible.seenVersion", "9.9.9");
          localStorage.setItem("bible.tabs", JSON.stringify([{ b: 42, c: 3, v: 16 }, { b: 18, c: 23, v: 1 }]));
          localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 16, t: now - 5e3 }, { p: "anxiety", k: 1, b: 59, c: 5, v: 7, t: now - 864e5 }, { b: 0, c: 1, v: 1, t: now - 9e8 }]));
          localStorage.setItem("bible.notes", JSON.stringify({ "42.3.16": { text: "A long note that should wrap nicely across several lines without spilling out of its box at all, even on a small phone screen.", t: now } }));
          localStorage.setItem("bible.marks", JSON.stringify({ "42.3.17": { hl: "green", t: now }, "18.23.1": { ul: "blue", t: now - 4e5 } }));
          localStorage.setItem("bible.folders", JSON.stringify([
            { id: "inbox", name: "", items: ["42.3.16", "18.23.1-6"] },
            { id: "f1", name: "A folder with quite a long name for testing wrapping", items: ["39.6.9-13"] },
          ]));
          localStorage.setItem("bible.testi", JSON.stringify({
            a: { title: "A testimony with quite a long title that needs to wrap", text: "Some words.\nMore words.", day: "2026-12-10", refs: ["42.3.16", "49.4.6-7", "18.23.4"], t: now },
            b: { title: "", text: "没有标题的见证。后面还有。", day: "2025-01-02", refs: [], t: now },
          }));
          localStorage.setItem("bible.pray", JSON.stringify({
            topics: [{ id: "u1", name: "为妈妈的健康祷告，求主医治保守", items: ["18.121.1-2", "58.5.15"] }],
            extra: { anxiety: ["44.8.28"] },
            notes: { "u1|18.121.1-2": { text: "妈妈下星期三动手术", t: now - 2e8, done: now }, "anxiety|44.8.28": { text: "x", t: now } },
            added: { "u1|18.121.1-2": now - 3e8, "anxiety|44.8.28": now },
          }));
        }, [ui]);
        const p = await ctx.newPage();
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text()));
        const tag = `${ui}/${theme}`;
        const audit = async (name) => {
          await p.waitForTimeout(450);
          pages++;
          const r = await p.evaluate(() => {
            const vw = document.documentElement.clientWidth;
            const wide = [];
            for (const el of document.querySelectorAll("body *")) {
              if (el.closest("[hidden], .pr-chips, .tabstrip, .lib-seg, .sheet[hidden], #splash")) continue;
              const cs = getComputedStyle(el);
              if (cs.display === "none" || cs.visibility === "hidden" || cs.position === "fixed" && el.id === "toast") continue;
              const rc = el.getBoundingClientRect();
              if (rc.width && (rc.right > vw + 1 || rc.left < -1) && !el.closest("[style*=transform]")) wide.push((el.id || el.className || el.tagName) + "");
            }
            // Also: anything sticking out of its box (a card, a group, a button row)
            const boxOf = (el) => {
              for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
                const cs = getComputedStyle(a);
                if (/auto|scroll/.test(cs.overflowX)) return null; // scrolls sideways on purpose
                const filled = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || parseFloat(cs.borderRightWidth) > 0;
                if (filled && a.getBoundingClientRect().width < vw - 1) return a;
              }
              return null;
            };
            for (const el of document.querySelectorAll("#page-body *, #sheet-body *, #chapter *")) {
              if (el.closest("[hidden]") || !el.getBoundingClientRect().width) continue;
              const box = boxOf(el);
              if (!box) continue;
              const r = el.getBoundingClientRect(), bx = box.getBoundingClientRect();
              if (r.right > bx.right + 1.5 || r.left < bx.left - 1.5) wide.push("out of its box: " + (el.textContent.trim().slice(0, 20) || el.className));
            }
            const text = document.body.innerText;
            const bad = text.match(/\bundefined\b|\bNaN\b|\{[a-z]+\}|\b(?:pray|fav|act|lib|toast|note|nav|tab)\.[a-zA-Z.]+\b/g);
            return { wide: [...new Set(wide)].slice(0, 5), bad, sw: document.documentElement.scrollWidth, vw };
          });
          check(r.sw <= r.vw, `${tag} ${name}: page scrolls sideways (${r.sw} > ${r.vw})`);
          check(!r.wide.length, `${tag} ${name}: wider than the screen: ${r.wide.join(", ")}`);
          check(!r.bad, `${tag} ${name}: odd text ${JSON.stringify(r.bad)}`);
          if (shots && theme === "light") await p.screenshot({ path: path.join(shots, `${ui}-${name}.png`) });
        };
        await p.goto(`http://localhost:${PORT}/index.html`);
        await p.waitForSelector('.v[data-v="16"] .t');
        await audit("reader");
        await p.click("#btn-ref");
        await audit("books");
        await p.click('[data-nav="bible"]');
        await p.click('[data-nav="pray"]');
        await audit("pray");
        await p.click('[data-topic="u1"]');
        await audit("topic-mine");
        await p.click('[data-nav="pray"]');
        await p.click('[data-topic="anxiety"]');
        await p.waitForSelector('.pr-v .t');
        await audit("topic");
        await p.selectOption("#pr-sort", "noteNew");
        await p.click('[data-show="notes"]');
        await audit("topic-filtered");
        await p.click(".pr-start");
        await p.waitForSelector("#pr-text .t");
        await audit("focus");
        await p.click('[data-act="ctx"]');
        await p.waitForSelector("#pr-before .pr-cv, #pr-after .pr-cv");
        await audit("focus-context");
        await p.click('[data-nav="pray"]');
        const creed = await p.$('[data-topic="creed"]');
        if (creed) { await creed.click(); await audit("creed"); await p.click('[data-nav="pray"]'); }
        await p.click('[data-nav="me"]');
        for (const tab of ["notes", "testi", "marks", "bookmarks", "history"]) {
          await p.click(`#lib-seg [data-tab="${tab}"]`);
          await audit("me-" + tab);
        }
        await p.click('#lib-seg [data-tab="testi"]');
        await p.click('[data-testi="a"]');
        await p.waitForSelector("#tt-links .pr-v .t");
        await audit("testi");
        await p.click("#tt-edit");
        await p.waitForSelector("#tt-links .pr-v .t");
        await audit("testi-edit");
        await p.click("#tt-text");
        await audit("testi-write");
        await p.click("[data-link]");
        await audit("testi-link");
        await p.click('[data-way="mine"]');
        await p.waitForTimeout(300);
        await audit("testi-link-mine");
        await p.click("[data-back]");
        await p.click('[data-way="books"]');
        await audit("testi-link-books");
        await p.click('#tl-main [data-b="49"]');
        await p.click('#tl-main [data-c="49.4"]');
        await p.click('#tl-main [data-v="6"]');
        await audit("testi-link-verses");
        await p.click("#sheet-close");
        await p.click('[data-nav="me"]');
        await p.click('#lib-seg [data-tab="bookmarks"]');
        await p.click('[data-folder="f1"]');
        await audit("folder");
        await p.click("#fav-sel");
        await p.click("[data-sel-all]");
        await audit("folder-select");
        await p.click("#fav-sel");
        await p.click('[data-nav="settings"]');
        await audit("settings");
        await p.click('[data-nav="bible"]');
        await p.waitForTimeout(300);
        await p.reload(); // back to the reader (the Bible tab remembers the book list)
        await p.waitForSelector('.v[data-v="16"] .t');
        await p.click('.v[data-v="16"] .note-preview');
        await p.waitForSelector("#note-text");
        await audit("note-sheet");
        await p.click("#sheet-close");
        check(!errors.length, `${tag}: JS errors ${JSON.stringify(errors)}`);
        await ctx.close();
      }
    }
    // First run (welcome) and the "what's new" sheet after an update, in each language
    for (const ui of ["zhs", "zht", "en"]) {
      const ctx = await b.newContext({ ...devices["iPhone SE"], serviceWorkers: "block" });
      const p = await ctx.newPage();
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(`http://localhost:${PORT}/index.html`);
      await p.waitForTimeout(900);
      const welcome = await p.evaluate(() => !document.querySelector("#welcome")?.hidden);
      check(welcome, `${ui} first run shows the welcome`);
      if (shots && ui === "zhs") await p.screenshot({ path: path.join(shots, "welcome.png") });
      await p.evaluate((ui) => {
        localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui, zh: "cuv", en: "niv", listen: false }));
        localStorage.setItem("bible.seenVersion", "1.12.0");
      }, ui);
      await p.reload();
      await p.waitForSelector(".wn-ok", { timeout: 5000 }).catch(() => {});
      const wn = await p.evaluate(() => document.body.innerText);
      // (the shared whatsnew.js shows the newest 5)
      const vers = [...require("fs").readFileSync(path.join(root, "js/releases.js"), "utf8").matchAll(/v: "([\d.]+)"/g)].map((m) => m[1]);
      check(vers.slice(0, 5).every((v) => wn.includes("v" + v)), `${ui} what's new lists the newest versions`);
      const bad = wn.match(/\bundefined\b|\bNaN\b|\{[a-z]+\}/g);
      check(!bad, `${ui} what's new: odd text ${JSON.stringify(bad)}`);
      if (shots) await p.screenshot({ path: path.join(shots, `whatsnew-${ui}.png`) });
      pages += 2;
      check(!errors.length, `${ui} welcome/what's new: JS errors ${JSON.stringify(errors)}`);
      await ctx.close();
    }
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(`${pages} pages checked`);
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

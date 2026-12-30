// A walk through the features the other tests don't cover: chapters and tabs, Bible search,
// verse and word notes, highlights, copy, the book introduction, versions, languages,
// backup and restore, history. Run: node test/features.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const PORT = 8785;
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
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
    await ctx.addInitScript(() => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 42, c: 3, v: 1 }]));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    const dialogs = [];
    p.on("dialog", (d) => { dialogs.push(d.message()); d.type() === "alert" ? (errors.push("alert: " + d.message()), d.dismiss()) : d.accept(); });
    const shot = async (name) => shots && (await wait(250), await p.screenshot({ path: path.join(shots, name) }));
    const local = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem("bible." + k)), k);
    const toastText = async () => (await p.waitForSelector("#toast:not([hidden])", { timeout: 3000 }).catch(() => null)) && p.textContent("#toast");
    const label = async () => (await p.textContent("#ref-label")) + " " + (await p.textContent("#chap-label"));
    const openSearch = async () => {
      await p.click("#btn-ref");
      await p.waitForSelector("#nav-q");
    };
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="16"] .t');

    // ---- Chapters ----
    await p.click("#btn-next");
    await p.waitForSelector('#chapter[data-c="4"], .v[data-v="54"]').catch(() => {});
    check((await label()).includes("4"), "next chapter: 约翰福音 4 " + (await label()));
    await p.click("#btn-prev");
    await wait(300);
    check((await label()).includes("3"), "previous chapter");
    await p.keyboard.press("ArrowRight");
    await wait(300);
    check((await label()).includes("4"), "→ key: next chapter");
    await p.keyboard.press("ArrowLeft");
    await wait(300);

    // ---- Tabs ----
    await p.click("#tab-add");
    await p.waitForSelector("#nav-q");
    await p.fill("#nav-q", "诗 23");
    await p.press("#nav-q", "Enter");
    await p.waitForSelector('.v[data-v="1"] .t');
    await wait(300);
    check((await p.$$(".tab")).length === 2 && (await label()).includes("诗篇"), "new tab with 诗 23");
    await p.click('.tab[data-tab="0"]');
    await wait(400);
    check((await label()).includes("约翰福音"), "back to the first tab");
    await p.click('.tab[data-tab="1"]');
    await wait(300);
    await p.click('.tab[data-tab="1"] [data-close]');
    await wait(300);
    check((await p.$$(".tab")).length === 1, "tab closed");

    // ---- Bible search ----
    await openSearch();
    await p.fill("#nav-q", "约3:16");
    await p.press("#nav-q", "Enter");
    await wait(600);
    check((await label()).includes("约翰福音 3"), "约3:16 opens John 3");
    await openSearch();
    await p.fill("#nav-q", "神爱世人");
    await p.waitForSelector(".hit", { timeout: 15000 });
    const n = (await p.$$(".hit")).length;
    check(n >= 1, `search 神爱世人: ${n} result(s)`);
    await p.click(".hit");
    await p.waitForSelector("mark.kw", { timeout: 5000 }).catch(() => {});
    check(!!(await p.$("mark.kw")), "the words are marked in the chapter");
    await openSearch();
    await p.fill("#nav-q", "shepherd");
    await p.waitForFunction(() => document.querySelector(".hit .txt.en"), null, { timeout: 15000 }).catch(() => {});
    check((await p.$$(".hit")).length > 3, "English search: shepherd");

    // Back to John 3 from the same box
    await p.fill("#nav-q", "约 3:16");
    await p.press("#nav-q", "Enter");
    await p.waitForSelector('.v[data-v="16"] .t');
    await wait(500);

    // ---- Verse note ----
    await p.click('.v[data-v="16"] .t');
    await p.click('[data-act="note"]');
    await p.fill("#note-text", "测试笔记");
    await p.click("#note-save");
    await wait(300);
    check((await local("notes"))?.["42.3.16"]?.text === "测试笔记", "verse note saved");
    check(!!(await p.$('.v[data-v="16"] .note-ic, .v[data-v="16"] [data-note], .v[data-v="16"] .vnote')), "a note mark on the verse");
    // ---- Highlight a verse and clear it with undo ----
    await p.click('.v[data-v="17"] .t');
    await p.click('#colors [data-c="green"]');
    check((await local("marks"))?.["42.3.17"]?.hl === "green", "verse highlighted green");
    await p.click('.v[data-v="17"] .t');
    await p.click('[data-act="clear"]');
    check(!(await local("marks"))?.["42.3.17"], "cleared");
    const undo = await p.waitForSelector("#toast button", { timeout: 2000 }).catch(() => null);
    if (undo) await undo.click();
    await wait(200);
    check((await local("marks"))?.["42.3.17"]?.hl === "green", "undo puts it back");

    // ---- Words: select text, highlight, note ----
    const selectWords = (v, s, e) => p.evaluate(([v, s, e]) => {
      const el = document.querySelector(`.v[data-v="${v}"] .zh .t`);
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node, at = 0, rs, re;
      while ((node = walker.nextNode())) {
        const len = node.nodeValue.length;
        if (!rs && s < at + len) rs = [node, s - at];
        if (!re && e <= at + len) re = [node, e - at];
        at += len;
      }
      const r = document.createRange();
      r.setStart(...rs);
      r.setEnd(...re);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    }, [v, s, e]);
    await selectWords(18, 0, 6);
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('#colors [data-c="pink"]');
    await wait(300);
    const ranges = Object.values((await local("ranges")) || {});
    check(ranges.some((r) => r.v === 18 && r.hl === "pink"), "words highlighted pink");
    await selectWords(19, 2, 8);
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('[data-act="note"]');
    await p.waitForSelector("#note-text");
    // Saving a new word note with nothing written: no "deleted" message
    await p.click("#note-save");
    const t1 = await toastText();
    check(!t1 || !/删除/.test(t1), "an empty new note is not reported as deleted: " + t1);
    await selectWords(19, 2, 8);
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.click('[data-act="note"]');
    await p.fill("#note-text", "词语笔记");
    await p.click("#note-save");
    await wait(300);
    check(Object.values((await local("rnotes")) || {}).some((n) => n.text === "词语笔记"), "word note saved");

    // ---- Copy ----
    await p.click('.v[data-v="16"] .t');
    await p.click('[data-act="copy"]');
    await wait(300);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => "");
    check(clip.includes("神爱世人") && clip.includes("John 3:16"), "copy: text and reference");

    // ---- 我的 shows them ----
    await p.click('[data-nav="me"]');
    await p.click('#lib-seg [data-tab="notes"]');
    const notesText = await p.textContent("#lib-list");
    check(notesText.includes("测试笔记") && notesText.includes("词语笔记"), "我的 → 笔记 lists both notes");
    await p.click('#lib-seg [data-tab="marks"]');
    check((await p.$$("#lib-list li")).length >= 2, "我的 → 画线 lists the marks");
    await p.click('#lib-seg [data-tab="history"]');
    check((await p.$$("#lib-list li")).length >= 1, "我的 → 历史 has entries");
    await shot("f1-history.png");

    // ---- Intro ----
    await p.click('[data-nav="bible"]');
    await p.click("#btn-intro");
    await p.waitForSelector("#sheet:not([hidden]) .intro");
    await p.waitForFunction(() => document.querySelector("#kv-zh")?.textContent.length > 3);
    check((await p.textContent("#sheet-title")) === "导读" || (await p.$(".intro h3")), "导读 opens with the key verse");
    await p.click("#sheet-close");

    // ---- Versions: NLT, 繁体 ----
    await p.click("#btn-version");
    await p.waitForSelector("#sheet:not([hidden])");
    const opts = await p.$$eval("#sheet-body button, #sheet-body [data-id], #sheet-body [data-v]", (els) => els.map((e) => e.dataset.id || e.dataset.v || e.textContent.trim()).slice(0, 20));
    const nlt = await p.$('#sheet-body [data-id="nlt"], #sheet-body [data-v="nlt"]');
    if (nlt) {
      await nlt.click();
      await wait(1500);
      check((await p.textContent("#ver-label")).includes("NLT"), "switched to NLT");
    } else check(false, "NLT option not found " + JSON.stringify(opts));
    await p.click("#sheet-close").catch(() => {});

    // ---- Languages ----
    for (const [ui, word] of [["en", "Settings"], ["zht", "設定"], ["zhs", "设定"]]) {
      await p.click('[data-nav="settings"]');
      await p.click(`#ui-lang [data-v="${ui}"]`);
      await wait(400);
      check((await p.textContent("#bottomnav")).includes(word), `language ${ui}`);
    }
    // Action bar labels follow the language
    await p.click('#ui-lang [data-v="en"]');
    await wait(300);
    await p.click('[data-nav="bible"]');
    await p.click('.v[data-v="16"] .t');
    const abText = await p.textContent(".ab-actions");
    check(/Image/.test(abText) && /Note/.test(abText) && !/笔记/.test(abText), "action bar in English: " + abText.replace(/\s+/g, " "));
    await p.click('[data-act="done"]');
    await p.click('[data-nav="settings"]');
    await p.click('#ui-lang [data-v="zhs"]');
    await wait(300);

    // ---- Font size, text mode ----
    await p.$eval("#fs", (el) => { el.value = 24; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); });
    await wait(200);
    check((await local("settings")).fontSize === 24, "font size 24");
    await p.click('#text-mode [data-v="zh"]');
    await p.click('[data-nav="bible"]');
    await wait(300);
    check(!(await p.isVisible('.v[data-v="16"] .en')), "中文 only: no English lines");
    await p.click('[data-nav="settings"]');
    await p.click('#text-mode [data-v="both"]');

    // ---- Backup: export, then restore into a fresh app ----
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#backup-export")]);
    const file = path.join(require("os").tmpdir(), "bible-backup-test.json");
    await dl.saveAs(file);
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    check(data.app === "bible-pwa" && data.notes["42.3.16"]?.text === "测试笔记", "backup has the notes");
    const p2 = await (await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" })).newPage();
    p2.on("pageerror", (e) => errors.push("p2: " + e.message));
    await p2.addInitScript(() => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
    });
    await p2.goto(`http://localhost:${PORT}/index.html`);
    await p2.waitForSelector(".v .t");
    await p2.click('[data-nav="settings"]');
    const [chooser] = await Promise.all([p2.waitForEvent("filechooser"), p2.click("#backup-import")]);
    await chooser.setFiles(file);
    await wait(600);
    const restored = await p2.evaluate(() => JSON.parse(localStorage.getItem("bible.notes")));
    check(restored?.["42.3.16"]?.text === "测试笔记", "restored on another phone");
    const rr = await p2.evaluate(() => Object.values(JSON.parse(localStorage.getItem("bible.rnotes")) || {}).map((n) => n.text));
    check(rr.includes("词语笔记"), "with the word notes");

    // ---- History: clear ----
    await p.click('[data-nav="me"]');
    await p.click('#lib-seg [data-tab="history"]');
    await p.click("#clear-history");
    await wait(300);
    check(((await local("history")) || []).length === 0, "history cleared");

    // ---- Opening pages again and again does not pile up handlers ----
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Performance.enable");
    const listeners = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      await wait(200);
      return (await cdp.send("Performance.getMetrics")).metrics.find((x) => x.name === "JSEventListeners").value;
    };
    const round = async () => {
      for (const nav of ["settings", "me", "pray", "settings", "bible"]) { await p.click(`[data-nav="${nav}"]`); await wait(80); }
    };
    await round();
    const l0 = await listeners();
    for (let i = 0; i < 6; i++) await round();
    const l1 = await listeners();
    check(l1 - l0 <= 2, `pages opened 30 times: listeners ${l0} → ${l1}`);

    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

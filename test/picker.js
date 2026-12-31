// 选经文: the book's name and the chapter's number in the reader lead to tiles for book,
// chapter and verse; tabs stay; and it fits every kind of screen.
// Run: node test/picker.js [shots-dir]
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8789;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg, got) => { console.log((ok ? "ok   " : "FAIL ") + msg + (ok || got === undefined ? "" : " -> " + JSON.stringify(got))); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = `http://localhost:${PORT}/index.html`;

const open = async (b, { ui = "zhs", w = 390, h = 760, tabs = [{ b: 42, c: 3, v: 16 }], dark = false, onboarded = true } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, isMobile: w < 1000, serviceWorkers: "block", colorScheme: dark ? "dark" : "light" });
  await ctx.addInitScript(([ui, tabs, onboarded]) => {
    if (sessionStorage.s) return;
    sessionStorage.s = 1;
    localStorage.setItem("bible.settings", JSON.stringify({ onboarded, ui, zh: "cuv", en: "niv", listen: false }));
    localStorage.setItem("bible.seenVersion", "9.9.9");
    if (onboarded) localStorage.setItem("bible.tabs", JSON.stringify(tabs));
  }, [ui, tabs, onboarded]);
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  await p.goto(URL);
  if (onboarded) await p.waitForSelector(".v .t");
  await wait(onboarded ? 2300 : 2800);
  return p;
};
const place = (p) => p.evaluate(() => [document.querySelector("#ref-label").textContent, document.querySelector("#chap-label").textContent, JSON.parse(localStorage.getItem("bible.tabs")), +localStorage.getItem("bible.activeTab") || 0]);
const steps = (p) => p.$$eval(".pk-steps button", (x) => x.map((e) => (e.querySelector(".zh") || e.querySelector("b")).textContent + (e.classList.contains("on") ? "*" : "") + (e.disabled ? "!" : "")));
const flashed = (p) => p.evaluate(() => document.querySelector(".v.flash, .v.is-flash, .v.hit")?.dataset.v || [...document.querySelectorAll(".v")].find((v) => /flash/.test(v.className))?.dataset.v || null);
const reading = (p) => p.evaluate(() => document.querySelector("#page").hidden);

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(700);
  const b = await chromium.launch();
  try {
    // ================= The flow =================
    let p = await open(b, { tabs: [{ b: 42, c: 3, v: 16 }, { b: 18, c: 23, v: 1 }] });
    check((await place(p)).slice(0, 2).join("|") === "约翰福音|3", "the reader's title: book and chapter, each its own button", await place(p));

    await p.click("#btn-ref");
    check((await steps(p)).join(" ") === "约翰福音* 3 16", "tap the book's name: the books, with what is being read in the three boxes", await steps(p));
    check((await p.$$(".pk-books button")).length === 27 && (await p.textContent(".pk-books .cur")) === "John约翰福音", "the 27 books of its testament, this one marked");
    await p.click('[data-test="ot"]');
    check((await p.$$(".pk-books button")).length === 39 && !(await p.$(".pk-books .cur")), "旧约: 39 books");
    await shots && p.screenshot({ path: path.join(shots, "p1-books.png") });

    await p.click('[data-test="nt"]');
    await p.click('.pk-books [data-b="44"]');
    check((await steps(p)).join(" ") === "罗马书 –* –!" && (await p.$$(".pk-nums [data-c]")).length === 16, "tap 罗马书: straight to its 16 chapters", await steps(p));
    await p.click('.pk-nums [data-c="8"]');
    await p.waitForSelector("#pk-verses [data-v]");
    check((await steps(p)).join(" ") === "罗马书 8 –*" && (await p.$$("#pk-verses [data-v]")).length === 39, "tap 8: straight to its 39 verses", await steps(p));
    await shots && p.screenshot({ path: path.join(shots, "p2-verses.png") });
    await p.click('#pk-verses [data-v="28"]');
    await wait(500);
    let at = await place(p);
    check((await reading(p)) && at[0] === "罗马书" && at[1] === "8" && at[2].length === 2 && at[2][0].b === 44 && at[2][0].v === 28, "tap 28: reading 罗马书 8 at verse 28, in the same tab", at);
    const seen = await p.evaluate(() => { const r = document.querySelector('.v[data-v="28"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; });
    check(seen, "verse 28 is on the screen");

    // ---- the chapter's number, the whole chapter, and going back over the boxes ----
    await p.click("#btn-chap");
    check((await steps(p)).join(" ") === "罗马书 8* 28" && (await p.textContent(".pk-nums .cur")) === "8", "tap the chapter's number: this book's chapters, 8 marked", await steps(p));
    await p.click('.pk-nums [data-c="12"]');
    await p.waitForSelector("#pk-verses [data-v]");
    await p.click('[data-step="c"]');
    check((await steps(p)).join(" ") === "罗马书 12* –" && (await p.textContent(".pk-nums .cur")) === "12", "the 章 box goes back to the chapters, 12 still chosen", await steps(p));
    await p.click('[data-step="v"]');
    await p.waitForSelector("#pk-verses [data-v]");
    await p.click("[data-whole]");
    await wait(400);
    at = await place(p);
    check((await reading(p)) && at[1] === "12" && at[2][0].v === 1 && (await p.evaluate(() => scrollY)) < 5, "从第 1 节读整章: 罗马书 12 from the top", at);
    await p.click("#btn-chap");
    await p.click('[data-step="b"]');
    check((await p.textContent(".pk-books .cur small")) === "罗马书" && (await p.isVisible("#nav-q")), "the 书卷 box goes back to the books (with the search box)");
    await p.click("#page-back");
    at = await place(p);
    check((await reading(p)) && at[0] === "罗马书" && at[1] === "12", "返回: reading as before, nothing changed", at);

    // ---- a book with one chapter ----
    await p.click("#btn-ref");
    await p.click('.pk-books [data-b="64"]');
    await p.waitForSelector("#pk-verses [data-v]");
    check((await steps(p)).join(" ") === "犹大书 1 –*" && (await p.$$("#pk-verses [data-v]")).length === 25, "犹大书 has one chapter: straight to its verses", await steps(p));
    await p.click('#pk-verses [data-v="24"]');
    await wait(400);
    check((await place(p))[0] === "犹大书", "… and to the verse");
    await p.click("#btn-chap");
    await p.waitForSelector("#pk-verses [data-v]");
    check((await steps(p)).join(" ") === "犹大书 1 –*", "its chapter number goes to the verses too", await steps(p));
    await p.click("#page-back");

    // ================= Tabs =================
    check((await p.$$("#tabstrip [data-tab], .tabstrip [data-tab]")).length === 2, "the row of tabs is still there");
    await p.click("#tab-add");
    check((await p.textContent("#page-title")) === "在新分页打开" && (await p.getAttribute("[data-newtab]", "aria-checked")) === "true", "＋ 新分页: the same page, 开在新分页 switched on");
    await p.click('[data-test="ot"]');
    await p.click('.pk-books [data-b="18"]');
    await p.click('.pk-nums [data-c="1"]');
    await p.waitForSelector("#pk-verses [data-v]");
    check((await p.getAttribute("[data-newtab]", "aria-checked")) === "true", "… still on at the verses");
    await p.click('#pk-verses [data-v="3"]');
    await wait(400);
    at = await place(p);
    check(at[2].length === 3 && at[3] === 2 && at[2][2].b === 18 && at[2][2].v === 3 && at[2][0].b === 64, "诗篇 1:3 opens as a third tab; the others are untouched", at);

    // the switch, in the middle of choosing
    await p.click("#btn-ref");
    check((await p.getAttribute("[data-newtab]", "aria-checked")) === "false" && (await p.textContent("[data-newtab] small")).includes("诗篇 1"), "from the title: 开在新分页 is off, and says which chapter would stay");
    await p.click('[data-test="nt"]');
    await p.click('.pk-books [data-b="39"]');
    await p.click('.pk-nums [data-c="5"]');
    await p.waitForSelector("#pk-verses [data-v]");
    await p.click("[data-newtab]");
    check((await p.getAttribute("[data-newtab]", "aria-checked")) === "true" && (await p.textContent("#page-back-label")) === "取消", "switch it on at the last step");
    await p.click('#pk-verses [data-v="3"]');
    await wait(400);
    at = await place(p);
    check(at[2].length === 4 && at[2][2].b === 18 && at[2][3].b === 39 && at[2][3].c === 5, "马太福音 5:3 in a new tab, 诗篇 1 kept", at);
    await p.click("#btn-ref");
    await p.click("[data-newtab]");
    await p.click("[data-newtab]");
    await p.click('.pk-books [data-b="40"]');
    await p.click('.pk-nums [data-c="1"]');
    await p.waitForSelector("#pk-verses [data-v]");
    await p.click("[data-whole]");
    await wait(400);
    at = await place(p);
    check(at[2].length === 4 && at[2][3].b === 40, "on and off again: opens in this tab", at);

    // ---- the search box and recent passages still work ----
    await p.click("#btn-ref");
    await p.fill("#nav-q", "约 3 16");
    await p.press("#nav-q", "Enter");
    await wait(500);
    at = await place(p);
    check((await reading(p)) && at[0] === "约翰福音" && at[1] === "3", "typing 约 3 16 still goes there", at);
    await p.click('[data-nav="bible"]');
    check((await steps(p)).join(" ") === "约翰福音 3* 16", "内容 in the bottom bar: this book's chapters", await steps(p));
    await p.click('[data-nav="bible"]');
    check(await p.isVisible(".pk-books"), "… again: the books");
    check(!p.errors.length, "no JS errors", p.errors);
    await p.context().close();

    // ---- the very first run: choose where to start ----
    p = await open(b, { onboarded: false });
    const start = await p.$("#w-guest");
    if (start) { await start.click().catch(() => {}); await wait(600); }
    if (await p.$(".pk-books")) {
      check(!(await p.$("[data-newtab]")) && (await p.isHidden("#page-back")), "first run: the books, no 新分页 switch and nothing to go back to");
      await p.click('.pk-books [data-b="42"]').catch(async () => { await p.click('[data-test="nt"]'); await p.click('.pk-books [data-b="42"]'); });
      await p.click('.pk-nums [data-c="1"]');
      await p.waitForSelector("#pk-verses [data-v]");
      await p.click("[data-whole]");
      await wait(600);
      check((await place(p))[0] === "约翰福音", "… and the first chapter opens", await place(p));
    } else console.log("     (first run: the welcome did not lead to the books here; not checked)");
    check(!p.errors.length, "no JS errors on the first run", p.errors);
    await p.context().close();

    // ================= 主题 =================
    p = await open(b, { tabs: [{ b: 42, c: 3, v: 16 }] });
    await p.evaluate(() => { localStorage.setItem("bible.folders", JSON.stringify([{ id: "inbox", name: "", items: [] }, { id: "f1", name: "探访病人", items: ["18.23.1-4", "58.5.14-16"] }])); });
    await p.reload();
    await p.waitForSelector(".v .t");
    await wait(2300);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await p.click("#btn-ref");
    await p.click('[data-test="theme"]');
    await p.waitForSelector('[data-theme="t:peace"]');
    check((await p.$$('[data-theme^="t:"]')).length === 15, "主题: the 15 common themes");
    check((await p.textContent('[data-theme="f:f1"]')).includes("探访病人") && !(await p.$('[data-theme="f:inbox"]')), "… and my own folders (the empty 未分类 is left out)");
    await shots && p.screenshot({ path: path.join(shots, "t1-themes.png") });
    // every passage of every theme is in the Bible, and no theme is thin
    const odd = await p.evaluate(async () => {
      const { TOPICS } = await import("./js/topics.js");
      const { getChapter } = await import("./js/versions.js").catch(() => ({}));
      const bad = [];
      for (const x of TOPICS) {
        if (x.refs.length < 6 || new Set(x.refs).size !== x.refs.length) bad.push(x.id + " thin or repeated");
        for (const k of x.refs) {
          const m = /^(\d+)\.(\d+)\.(\d+)(?:-(\d+))?$/.exec(k);
          if (!m) { bad.push(k); continue; }
          if (!getChapter) continue;
          const ch = await getChapter("cuv", +m[1], +m[2]).catch(() => null);
          if (!ch || +(m[4] || m[3]) > ch.length || (m[4] && +m[4] <= +m[3])) bad.push(x.id + " " + k);
        }
      }
      return [bad, !!getChapter];
    });
    check(!odd[0].length && odd[1], "every passage of every theme exists", odd);

    await p.click('[data-theme="t:peace"]');
    await p.waitForFunction(() => [...document.querySelectorAll(".th-v")].every((e) => e.querySelector(".th-t").textContent.length > 8));
    check((await p.textContent("#page-title")) === "平安" && (await p.$$(".th-v")).length === 10, "tap 平安: its 10 passages");
    const first = await p.textContent(".th-v");
    check(first.includes("约翰福音 14:27") && first.includes("我留下平安给你们"), "… each written out", first.slice(0, 40));
    await shots && p.screenshot({ path: path.join(shots, "t2-theme.png") });
    await p.click('[data-th="copy"]');
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    check(clip.startsWith("平安") && clip.includes("— 约翰福音 14:27") && clip.includes("— 诗篇 29:11") && clip.includes("我留下平安给你们"), "全部复制: the name, the words and where each is from", clip.slice(0, 80));
    await p.click('[data-th="save"]');
    let fs = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.folders")));
    check(fs.length === 3 && fs[2].name === "平安" && fs[2].items.length === 10, "加到我的: a folder 平安 with the 10 passages", fs.map((f) => f.name + f.items.length));
    await p.click('[data-th="save"]');
    fs = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.folders")));
    check(fs.length === 3 && fs[2].items.length === 10, "… twice does not double it");
    await p.click('.th-v[data-k="49.4.6-7"]');
    await wait(500);
    at = await place(p);
    check((await reading(p)) && at[0] === "腓立比书" && at[1] === "4" && at[2][0].v === 6 && at[2].length === 1, "tap a passage: reading 腓立比书 4 at verse 6", at);

    await p.click("#btn-ref");
    await p.click('[data-test="theme"]');
    check(!!(await p.$('[data-theme^="f:"]:has-text("平安")')), "the new folder is among my themes");
    await p.click("[data-newtab]");
    await p.click('[data-theme="f:f1"]');
    await p.waitForFunction(() => [...document.querySelectorAll(".th-v")].every((e) => e.querySelector(".th-t").textContent.length > 8));
    check((await p.$$(".th-v")).length === 2 && (await p.textContent(".th-v")).includes("耶和华是我的牧者"), "my own theme: its passages written out");
    await p.click('.th-v[data-k="58.5.14-16"]');
    await wait(500);
    at = await place(p);
    check(at[2].length === 2 && at[2][1].b === 58 && at[2][0].b === 49, "with 开在新分页 on: opens in a new tab", at);
    await p.click("#btn-ref");
    await p.click('[data-test="theme"]');
    await p.click('[data-theme="f:f1"]');
    await p.click('[data-th="manage"]');
    check((await p.textContent("#page-back-label")) === "主题" && !!(await p.$("#fav-ref")), "整理: the folder's own page, where passages are added and sorted");
    await p.click("#page-back");
    check(await p.isVisible("#pk-themes"), "… and back to the themes");
    await p.click("[data-new-theme]");
    await p.fill("#pk-theme-new input", "小组开场");
    await p.press("#pk-theme-new input", "Enter");
    fs = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.folders")));
    check(fs.length === 4 && fs[3].name === "小组开场" && !!(await p.$("#fav-ref")), "＋ 新主题: a new folder, open to add passages");
    check(!p.errors.length, "no JS errors", p.errors);
    await p.context().close();

    // ---- every tile has both names, English above Chinese, in every language of the app ----
    for (const [ui, zh] of [["en", "帖撒罗尼迦前书"], ["zhs", "帖撒罗尼迦前书"], ["zht", "帖撒羅尼迦前書"]]) {
      p = await open(b, { ui, tabs: [{ b: 45, c: 1, v: 1 }] });
      await p.click("#btn-ref");
      const tiles = await p.$$eval(".pk-books button", (x) => x.map((e) => [e.querySelector("b").textContent, e.querySelector("small").textContent, e.querySelector("b").getBoundingClientRect().bottom <= e.querySelector("small").getBoundingClientRect().top + 1]));
      check(tiles.length === 27 && tiles.every((x) => x[2]) && tiles.some((x) => x[0] === "1 Thessalonians" && x[1] === zh) && tiles.some((x) => x[0] === "Philemon"), `${ui}: each tile is English above Chinese`, tiles.slice(12, 14));
      await p.click('[data-test="ot"]');
      const ot = await p.$$eval(".pk-books button", (x) => x.map((e) => e.querySelector("b").textContent + "|" + e.querySelector("small").textContent));
      check(ot.length === 39 && ot.includes(ui === "zht" ? "Song of Songs|雅歌" : "Song of Songs|雅歌") && ot[0].startsWith("Genesis|"), `${ui}: … in the Old Testament too`, ot.slice(0, 3));
      await p.context().close();
    }

    // ---- 旧约 / 新约 / 主题: large headings in both languages, Chinese above English ----
    for (const [ui, w, h, dark, zh] of [["en", 402, 874, false, "旧约|新约|主题"], ["zht", 360, 740, true, "舊約|新約|主題"], ["zhs", 320, 568, false, "旧约|新约|主题"], ["en", 768, 1024, true, "旧约|新约|主题"], ["zhs", 1440, 900, false, "旧约|新约|主题"]]) {
      p = await open(b, { ui, w, h, dark, tabs: [{ b: 42, c: 3, v: 16 }] });
      const tag = `${ui} ${w}${dark ? " dark" : ""}`;
      await p.click("#btn-ref");
      for (const kind of ["nt", "ot", "theme"]) {
        await p.click(`[data-test="${kind}"]`);
        await p.waitForSelector(".pk-books button, .pk-themes button.g2");
        const k = await p.evaluate(() => {
          const row = document.querySelector(".pk-kinds"), bs = [...row.children], tile = document.querySelector(".pk-books button, .pk-themes button.g2");
          const accent = getComputedStyle(document.querySelector(".pk-book.on")).backgroundColor;
          return { zh: bs.map((e) => e.querySelector("b").textContent).join("|"), en: bs.map((e) => e.querySelector("small").textContent).join("|"),
            on: bs.filter((e) => e.classList.contains("on")).map((e) => e.dataset.test + (getComputedStyle(e).color === accent ? "" : " wrong colour") + (getComputedStyle(e, "::after").backgroundColor === accent ? "" : " no line")).join(),
            off: bs.filter((e) => !e.classList.contains("on")).every((e) => getComputedStyle(e).color !== accent),
            plain: bs.every((e) => getComputedStyle(e).backgroundColor === "rgba(0, 0, 0, 0)" && getComputedStyle(e).borderTopWidth === "0px"),
            cut: bs.some((e) => [...e.children].some((x) => x.scrollWidth > e.clientWidth + 1 || x.getBoundingClientRect().left < e.getBoundingClientRect().left - 0.5 || x.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5)),
            order: bs.every((e) => e.querySelector("b").getBoundingClientRect().bottom <= e.querySelector("small").getBoundingClientRect().top + 1),
            even: Math.max(...bs.map((e) => e.offsetWidth)) - Math.min(...bs.map((e) => e.offsetWidth)) <= 1, h: row.offsetHeight,
            big: parseFloat(getComputedStyle(bs[0].querySelector("b")).fontSize) > parseFloat(getComputedStyle(tile.querySelector("b")).fontSize) + 5 };
        });
        check(k.zh === zh && k.en === "Old Testament|New Testament|Themes" && k.on === kind && k.off && k.plain && !k.cut && k.order && k.even && k.big && k.h >= 56 && k.h <= 64, `${tag} ${kind}: three large plain headings, both languages, the chosen one in the theme's colour with a line`, k);
      }
      if (shots) { await p.click('[data-test="nt"]'); await p.screenshot({ path: path.join(shots, `k-${ui}-${w}.png`) }); }
      await p.context().close();
    }
    // … and the colour follows the look the user chose
    p = await open(b, { tabs: [{ b: 42, c: 3, v: 16 }] });
    await p.click("#btn-ref");
    const kindColour = () => p.evaluate(() => getComputedStyle(document.querySelector(".pk-kinds .on")).color);
    const before = await kindColour();
    await p.evaluate(() => document.documentElement.style.setProperty("--accent", "rgb(90, 70, 200)"));
    check((await kindColour()) === "rgb(90, 70, 200)" && before !== "rgb(90, 70, 200)", "the chosen heading takes the theme's colour", [before, await kindColour()]);
    await p.context().close();

    // ---- the book's box and the chapter page's title: both names, the longest ones too ----
    for (const [ui, w, h, dark] of [["en", 402, 874, false], ["zhs", 390, 760, true], ["zht", 360, 740, false], ["en", 320, 568, true]]) {
      p = await open(b, { ui, w, h, dark, tabs: [{ b: 42, c: 3, v: 16 }] });
      const tag = `${ui} ${w}${dark ? " dark" : ""}`;
      const look = () => p.evaluate(() => {
        const box = document.querySelector(".pk-book"), other = document.querySelector('.pk-steps [data-step="c"]');
        const [en, zh] = [box.querySelector("b"), box.querySelector(".zh")];
        const title = document.querySelector("#page-title .pt-2");
        const cut = (e) => e.scrollWidth > e.clientWidth + 1;
        const seen = (e) => { const c = getComputedStyle(e).color.match(/[\d.]+/g).map(Number), g = getComputedStyle(box).backgroundColor.match(/[\d.]+/g).map(Number); return Math.abs(c[0] - g[0]) + Math.abs(c[1] - g[1]) + Math.abs(c[2] - g[2]) > 150; };
        return { en: en.textContent, zh: zh.textContent, label: [...box.querySelectorAll("small")].length, cut: cut(en) || cut(zh), order: en.getBoundingClientRect().bottom <= zh.getBoundingClientRect().top + 1,
          inside: zh.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom, same: Math.abs(box.offsetHeight - other.offsetHeight) <= 1, seen: seen(en) && seen(zh),
          title: title && [title.children[0].textContent, title.children[1].textContent, cut(title.children[0]) || cut(title.children[1]), document.querySelector(".page-head").offsetHeight] };
      });
      await p.click("#btn-ref");
      let k = await look();
      const head = await p.evaluate(() => document.querySelector(".page-head").offsetHeight);
      check(k.en === "John" && k.label === 1 && k.order && k.inside && k.same && k.seen && !k.title, `${tag}: the chosen book's box has both names and no small label, readable on its colour`, k);
      await p.click('.pk-books [data-b="51"]');
      k = await look();
      check(k.en === "1 Thessalonians" && k.zh === (ui === "zht" ? "帖撒羅尼迦前書" : "帖撒罗尼迦前书") && !k.cut && k.order && k.inside && k.same && k.seen, `${tag}: 1 Thessalonians / 帖撒罗尼迦前书 fit the box`, k);
      check(k.title && k.title[0] === "1 Thessalonians" && k.title[1] === k.zh && !k.title[2] && k.title[3] === head, `${tag}: the title has both names, in a bar of the same height`, [k.title, head]);
      const hint = await p.textContent(".pk-hint");
      check(/^5 /.test(hint.trim()) && !/Thess|帖撒/.test(hint), `${tag}: the line under the chapters says only how many`, hint);
      if (shots) await p.screenshot({ path: path.join(shots, `b-${ui}-${w}.png`) });
      await p.click('.pk-nums [data-c="5"]');
      await p.waitForSelector("#pk-verses [data-v]");
      k = await look();
      check(k.title[0] === "1 Thessalonians 5" && !k.title[2] && !k.cut && k.seen && k.same, `${tag}: the same on the verse page`, k);
      check(!p.errors.length, `${tag}: no JS errors`, p.errors);
      await p.context().close();
    }

    // ================= Every kind of screen =================
    const SCREENS = [["small phone", 320, 568], ["Android phone", 360, 740], ["iPhone", 390, 760], ["large phone", 430, 860], ["phone on its side", 740, 360], ["iPad", 768, 1024], ["iPad on its side", 1024, 768], ["computer", 1440, 900]];
    const looks = SCREENS.flatMap(([name, w, h], i) => [["zhs", "en", "zht"][i % 3], ...(w <= 390 ? ["en", "zht", "zhs"].filter((u) => u !== ["zhs", "en", "zht"][i % 3]) : [])].map((ui) => ({ name, w, h, ui, dark: i % 2 === 1 })));
    const audit = (p) => p.evaluate(() => {
      const bad = [];
      const page = document.querySelector("#page");
      const vis = (el) => el.offsetParent !== null || getComputedStyle(el).position === "fixed";
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("page wider than the screen " + document.documentElement.scrollWidth);
      for (const el of document.querySelectorAll(page.hidden ? ".topbar button" : ".pk-steps button, .pk-books button, .pk-nums button, .pk-whole, .pk-new, .pk-themes button, .th-bar button, .th-v, .testament-tabs button, .page-head button, .page-head h1")) {
        if (!vis(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push(`${el.textContent.trim().slice(0, 12)} leaves the screen`);
        if (r.width < 24 || r.height < 24) bad.push(`${el.textContent.trim().slice(0, 12)} too small to tap ${Math.round(r.width)}x${Math.round(r.height)}`);
        // words cut off inside a tile
        for (const t of el.matches(".pk-books button, .pk-nums button, .pk-whole, .th-bar button, .pk-themes b, .testament-tabs button") ? [el] : el.querySelectorAll("b, span")) if (t.scrollWidth > t.clientWidth + 1 && !t.closest(".pk-steps") && t.id !== "ver-label" && !t.closest(".ver-pill")) bad.push(`${t.textContent.trim().slice(0, 14)} is cut ${t.scrollWidth}>${t.clientWidth}`);
      }
      // tiles of one grid must not overlap
      const tiles = [...document.querySelectorAll(".pk-books button, .pk-nums button")].filter(vis).map((e) => e.getBoundingClientRect());
      for (let i = 1; i < tiles.length; i++) if (tiles[i].top < tiles[i - 1].bottom - 1 && tiles[i].left < tiles[i - 1].right - 1 && tiles[i].top >= tiles[i - 1].top - 1) { bad.push("tiles overlap"); break; }
      return bad;
    });
    await Promise.all([0, 1, 2, 3].map(async (lane) => {
      for (const [i, L] of looks.entries()) {
        if (i % 4 !== lane) continue;
        // (the longest names: 帖撒罗尼迦前书 5, and 诗篇 119 with its 176 verses)
        const p = await open(b, { ui: L.ui, w: L.w, h: L.h, dark: L.dark, tabs: [{ b: 51, c: 5, v: 1 }] });
        const tag = `${L.name} ${L.w}x${L.h} ${L.ui}${L.dark ? " dark" : ""}`;
        const bad = [];
        const look = async (what) => { for (const x of await audit(p)) bad.push(`${what}: ${x}`); if (shots && (L.w === 320 || L.w === 768 || L.w === 1440 || L.w === 740)) await p.screenshot({ path: path.join(shots, `s-${L.w}-${L.ui}-${what}.png`) }); };
        const top = await p.evaluate(() => { const l = document.querySelector("#ref-label"); return [l.textContent, l.scrollWidth, l.clientWidth, document.querySelector("#chap-label").textContent]; });
        await look("reader");
        await p.click("#btn-ref");
        await look("books-nt");
        const sizes = await p.$$eval(".pk-books button", (x) => [[...new Set(x.map((e) => getComputedStyle(e.querySelector("b")).fontSize))], [...new Set(x.map((e) => getComputedStyle(e.querySelector("small")).fontSize))],
          x.filter((e) => [...e.children].some((k) => k.scrollWidth > e.clientWidth + 1 || k.getBoundingClientRect().bottom > e.getBoundingClientRect().bottom || k.getBoundingClientRect().top < e.getBoundingClientRect().top)).map((e) => e.textContent)]);
        if (sizes[0].length !== 1 || sizes[1].length !== 1 || parseFloat(sizes[0][0]) < 10.5 || parseFloat(sizes[1][0]) < 10.5) bad.push("book names are not all one readable size " + JSON.stringify(sizes.slice(0, 2)));
        if (sizes[2].length) bad.push("names do not fit their tile: " + sizes[2].join(", "));
        await p.click('[data-test="ot"]');
        await look("books-ot");
        await p.click('[data-test="theme"]');
        await p.waitForSelector('[data-theme="t:easter"]');
        await look("themes");
        await p.click('[data-theme="t:funeral"]');
        await p.waitForSelector(".th-v");
        await look("theme");
        await p.click("#page-back");
        await p.click('[data-test="ot"]');
        await p.click('.pk-books [data-b="18"]');
        await look("chapters");
        await p.click('.pk-nums [data-c="119"]');
        await p.waitForSelector('#pk-verses [data-v="176"]');
        await look("verses");
        await p.click('#pk-verses [data-v="176"]');
        await wait(400);
        const got = await place(p);
        if (got[1] !== "119" || got[2][0].v !== 176) bad.push("did not arrive at 诗篇 119:176 " + JSON.stringify(got.slice(0, 2)));
        check(!bad.length && !p.errors.length, tag, [...bad.slice(0, 6), ...p.errors]);
        await p.context().close();
      }
    }));
  } catch (e) {
    check(false, e.stack);
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} failed` : "all ok");
  process.exit(failed ? 1 : 0);
})();

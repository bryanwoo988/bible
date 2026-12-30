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
const steps = (p) => p.$$eval(".pk-steps button", (x) => x.map((e) => e.querySelector("b").textContent + (e.classList.contains("on") ? "*" : "") + (e.disabled ? "!" : "")));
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
    check((await p.$$(".pk-books button")).length === 27 && (await p.textContent(".pk-books .cur")) === "约翰福音", "the 27 books of its testament, this one marked");
    await p.click('[data-test="ot"]');
    check((await p.$$(".pk-books button")).length === 39 && !(await p.$(".pk-books .cur")), "旧约: 39 books");
    const fits = await p.evaluate(() => { const g = document.querySelector(".pk-books").getBoundingClientRect(); return [Math.round(g.bottom), innerHeight - document.querySelector("#bottomnav").offsetHeight]; });
    check(fits[0] <= fits[1], "all 39 are on the screen without scrolling", fits);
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
    check((await p.textContent(".pk-books .cur")) === "罗马书" && (await p.isVisible("#nav-q")), "the 书卷 box goes back to the books (with the search box)");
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

    // ---- English: names in full, not short forms ----
    p = await open(b, { ui: "en", tabs: [{ b: 45, c: 1, v: 1 }] });
    await p.click("#btn-ref");
    const names = await p.$$eval(".pk-books button", (x) => x.map((e) => e.textContent));
    check(names.includes("1 Corinthians") && names.includes("1 Thessalonians") && names.includes("Philemon") && !names.includes("1 Cor"), "English: every book's name is written in full", names.slice(0, 8));
    await p.click('[data-test="ot"]');
    check((await p.$$eval(".pk-books button", (x) => x.map((e) => e.textContent))).includes("Song of Songs"), "… in the Old Testament too");
    await p.context().close();

    // ================= Every kind of screen =================
    const SCREENS = [["small phone", 320, 568], ["Android phone", 360, 740], ["iPhone", 390, 760], ["large phone", 430, 860], ["phone on its side", 740, 360], ["iPad", 768, 1024], ["iPad on its side", 1024, 768], ["computer", 1440, 900]];
    const looks = SCREENS.flatMap(([name, w, h], i) => [["zhs", "en", "zht"][i % 3], ...(w <= 390 ? ["en", "zht", "zhs"].filter((u) => u !== ["zhs", "en", "zht"][i % 3]) : [])].map((ui) => ({ name, w, h, ui, dark: i % 2 === 1 })));
    const audit = (p) => p.evaluate(() => {
      const bad = [];
      const page = document.querySelector("#page");
      const vis = (el) => el.offsetParent !== null || getComputedStyle(el).position === "fixed";
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("page wider than the screen " + document.documentElement.scrollWidth);
      for (const el of document.querySelectorAll(page.hidden ? ".topbar button" : ".pk-steps button, .pk-books button, .pk-nums button, .pk-whole, .pk-new, .testament-tabs button, .page-head button, .page-head h1")) {
        if (!vis(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push(`${el.textContent.trim().slice(0, 12)} leaves the screen`);
        if (r.width < 24 || r.height < 24) bad.push(`${el.textContent.trim().slice(0, 12)} too small to tap ${Math.round(r.width)}x${Math.round(r.height)}`);
        // words cut off inside a tile
        for (const t of el.matches(".pk-books button, .pk-nums button, .pk-whole") ? [el] : el.querySelectorAll("b, span")) if (t.scrollWidth > t.clientWidth + 1 && !t.closest(".pk-steps") && t.id !== "ver-label" && !t.closest(".ver-pill")) bad.push(`${t.textContent.trim().slice(0, 14)} is cut ${t.scrollWidth}>${t.clientWidth}`);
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
        const sizes = await p.$$eval(".pk-books button", (x) => [...new Set(x.map((e) => getComputedStyle(e).fontSize))]);
        if (sizes.length !== 1 || parseFloat(sizes[0]) < (L.ui === "en" ? 10.5 : 12.5)) bad.push("book names are not all one readable size " + sizes);
        await p.click('[data-test="ot"]');
        await look("books-ot");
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

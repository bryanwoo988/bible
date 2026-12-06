// Verse pictures (分享图片) and the search on 我的. Run: node test/share.js [shots-dir]
// For screenshots with web fonts, set FONTS_DIR to a folder with fonts.css (served as http://fonts.local/).
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const PORT = 8783;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
const FONTS = process.env.FONTS_DIR;
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(800);
  const b = await chromium.launch();
  const errors = [];
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", locale: "zh-CN" });
    if (FONTS) {
      await ctx.route("http://fonts.local/**", (route) => {
        const f = path.join(FONTS, route.request().url().split("/").pop());
        route.fulfill({ path: f, headers: { "Access-Control-Allow-Origin": "*", "Content-Type": f.endsWith(".css") ? "text/css" : "font/woff2" } });
      });
    }
    await ctx.addInitScript(() => {
      // Sharing: remember what would be handed to the phone's share sheet
      window.__shared = [];
      navigator.canShare = (d) => !!d?.files?.length;
      navigator.share = async (d) => { window.__shared.push(...d.files.map((f) => ({ name: f.name, type: f.type, size: f.size }))); };
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      const now = Date.now();
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false, libTab: "notes" }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 42, c: 3, v: 16 }]));
      localStorage.setItem("bible.notes", JSON.stringify({
        "44.5.5": { text: "苦难生忍耐……盼望不至于羞耻，因为神的爱浇灌在我们心里。", t: now - 864e5 * 16 },
        "57.6.19": { text: "这盼望是灵魂的锚，又坚固又牢靠——小组分享用", t: now - 864e5 * 60 },
        "42.3.16": { text: "神的爱", t: now - 864e5 },
      }));
      localStorage.setItem("bible.marks", JSON.stringify({ "44.15.13": { hl: "yellow", t: now - 864e5 * 3 }, "59.1.3": { ul: "blue", t: now - 864e5 * 4 }, "0.1.1": { hl: "green", t: now } }));
      localStorage.setItem("bible.folders", JSON.stringify([{ id: "inbox", name: "", items: ["18.23.1-4"] }, { id: "f1", name: "盼望的经文", items: ["44.15.13", "57.6.19"] }]));
      localStorage.setItem("bible.pray", JSON.stringify({ topics: [], extra: {}, notes: { "comfort|18.42.5": { text: "为妈妈祷告，求主赐她盼望和力量", t: now - 864e5 * 2, done: now } }, added: {} }));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    const shot = async (name) => shots && (await p.waitForTimeout(250), await p.screenshot({ path: path.join(shots, name) }));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="16"] .t');
    if (FONTS) {
      await p.addStyleTag({ url: "http://fonts.local/fonts.css" });
      await p.evaluate(async () => {
        const text = document.body.innerText + "约翰福音诗篇耶和华是我的牧者必不致缺乏使躺卧在青草地上领可安歇水边灵魂苏醒为自己名引导走义路和合本圣经·";
        await Promise.all(["600 20px 'Noto Serif SC'", "600 20px 'Noto Sans SC'", "700 20px 'Noto Sans SC'", "500 20px 'Noto Sans SC'"].map((f) => document.fonts.load(f, text)));
      });
    }

    // ---- Verse picture from the reader ----
    await p.click('.v[data-v="16"] .t');
    await p.waitForSelector('#actionbar:not([hidden]) [data-act="image"]');
    await shot("p1-actionbar.png");
    await p.click('[data-act="image"]');
    await p.waitForSelector("#sh-canvas");
    const size = () => p.evaluate(() => [document.querySelector("#sh-canvas").width, document.querySelector("#sh-canvas").height]);
    check(JSON.stringify(await size()) === "[1080,1080]", "a square picture, 1080 × 1080");
    check(await p.isHidden("#actionbar"), "the selection is done");
    await shot("p2-sheet.png");
    const pixel = () => p.evaluate(() => [...document.querySelector("#sh-canvas").getContext("2d").getImageData(540, 1060, 1, 1).data].join());
    const before = await pixel();
    await p.click('[data-look="night"]');
    check((await pixel()) !== before, "another background redraws the picture");
    await p.click('[data-k="lang"] [data-v="zh"]');
    await p.click('[data-k="font"] [data-v="sans"]');
    await shot("p3-night.png");
    await p.click('[data-k="size"] [data-v="story"]');
    check(JSON.stringify(await size()) === "[1080,1920]", "tall: 1080 × 1920");
    await p.click('[data-k="size"] [data-v="wide"]');
    check(JSON.stringify(await size()) === "[1920,1080]", "wide: 1920 × 1080");
    await p.click('[data-sw="quote"]');
    check((await p.getAttribute('[data-sw="quote"]', "aria-checked")) === "false", "the quote mark can be turned off");
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("bible.settings")).share);
    check(saved?.look === "night" && saved.size === "wide" && saved.lang === "zh" && saved.font === "sans" && saved.quote === false && saved.foot === true, "the choices are remembered " + JSON.stringify(saved));
    await p.waitForTimeout(400);
    await p.click("#sh-go");
    await p.waitForTimeout(300);
    const sent = await p.evaluate(() => window.__shared);
    check(sent.length === 1 && sent[0].type === "image/png" && sent[0].name === "John-3-16.png" && sent[0].size > 20000, "分享 hands a PNG to the phone " + JSON.stringify(sent));
    await p.click("#sheet-close");
    // Opened again: the same choices
    await p.click('.v[data-v="17"] .t');
    await p.click('.v[data-v="18"] .t');
    await p.click('[data-act="image"]');
    await p.waitForSelector("#sh-canvas");
    check(JSON.stringify(await size()) === "[1920,1080]" && (await p.isVisible('[data-look="night"].on')), "next time it opens as left");
    // Put the defaults back for the pictures below
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("bible.settings"));
      delete s.share;
      localStorage.setItem("bible.settings", JSON.stringify(s));
    });
    await p.click("#sheet-close");

    // The six looks and the three sizes, as files
    if (shots) {
      const dump = async (name) => {
        const data = await p.evaluate(() => document.querySelector("#sh-canvas").toDataURL("image/png"));
        fs.writeFileSync(path.join(shots, name), Buffer.from(data.split(",")[1], "base64"));
      };
      await p.reload();
      await p.waitForSelector('.v[data-v="16"] .t');
      if (FONTS) {
        await p.addStyleTag({ url: "http://fonts.local/fonts.css" });
        await p.evaluate(async () => {
          const text = document.body.innerText + "约翰福音诗篇耶和华是我的牧者必不致缺乏使躺卧在青草地上领可安歇水边灵魂苏醒为自己名引导走义路和合本圣经·";
          await Promise.all(["600 20px 'Noto Serif SC'", "600 20px 'Noto Sans SC'", "700 20px 'Noto Sans SC'", "500 20px 'Noto Sans SC'"].map((f) => document.fonts.load(f, text)));
        });
      }
      await p.click('.v[data-v="16"] .t');
      await p.click('[data-act="image"]');
      await p.waitForSelector("#sh-canvas");
      for (const look of ["parchment", "dawn", "night", "forest", "white", "brown"]) {
        await p.click(`[data-look="${look}"]`);
        await dump(`img-${look}.png`);
      }
      await p.click("#sheet-close");
      await p.evaluate(() => (location.hash = ""));
    }

    // ---- From the prayer page: 平安安慰 → Psalm 23:1-4 ----
    await p.click('[data-nav="pray"]');
    await p.click('[data-topic="comfort"]');
    await p.click('.pr-v[data-k="1"]');
    await p.waitForSelector('#pr-text .pr-z');
    await shot("p4-pray-page.png");
    await p.click('[data-act="img"]');
    await p.waitForSelector("#sh-canvas");
    check((await p.textContent("#sheet-title")) === "经文图片", "the prayer page's 图片 button opens the picture");
    if (shots) {
      const data = await p.evaluate(() => { document.querySelector('[data-k="size"] [data-v="story"]').click(); return document.querySelector("#sh-canvas").toDataURL("image/png"); });
      fs.writeFileSync(path.join(shots, "img-story-psalm23.png"), Buffer.from(data.split(",")[1], "base64"));
      const wide = await p.evaluate(() => { document.querySelector('[data-look="forest"]').click(); document.querySelector('[data-k="size"] [data-v="wide"]').click(); return document.querySelector("#sh-canvas").toDataURL("image/png"); });
      fs.writeFileSync(path.join(shots, "img-wide-psalm23.png"), Buffer.from(wide.split(",")[1], "base64"));
      await p.evaluate(() => { document.querySelector('[data-look="parchment"]').click(); document.querySelector('[data-k="size"] [data-v="square"]').click(); });
    }
    await p.click("#sheet-close");

    // ---- Search on 我的 ----
    await p.click('[data-nav="me"]');
    await p.waitForSelector("#me-q");
    await p.fill("#me-q", "盼望");
    await p.waitForSelector("#lib-list .day");
    const heads = await p.$$eval("#lib-list .day", (els) => els.map((e) => e.textContent.trim()));
    check(JSON.stringify(heads) === JSON.stringify(["笔记 · 2", "画线 · 2", "祷告小记 · 1", "收藏 · 1"]), "notes, marks, prayer notes and folders found " + JSON.stringify(heads));
    check((await p.$$("#lib-list mark")).length >= 6, "the words are marked");
    check(!(await p.$("#lib-seg .on")), "no tab is picked while searching");
    await p.evaluate(() => document.activeElement.blur());
    await shot("p5-search.png");
    await p.fill("#me-q", "hope");
    await p.waitForTimeout(500);
    const en = await p.$$eval("#lib-list .day", (els) => els.map((e) => e.textContent.trim()));
    check(en.includes("画线 · 2"), "English words find the marked verses too " + JSON.stringify(en));
    await p.fill("#me-q", "罗马书");
    await p.waitForTimeout(500);
    check((await p.textContent("#lib-list")).includes("罗马书 5:5"), "a book name finds the notes on it");
    await p.fill("#me-q", "没有这个词");
    await p.waitForTimeout(500);
    check((await p.textContent("#lib-list")).includes("没有找到「没有这个词」"), "nothing found");
    await p.fill("#me-q", "灵魂的锚");
    await p.waitForTimeout(500);
    await p.click('#lib-list [data-open="57.6.19"]');
    await p.waitForSelector('#page[hidden]', { state: "attached" });
    check(await p.evaluate(() => location.hash.includes("58") || document.querySelector("#ref-btn, .refbtn, header")?.textContent.includes("希伯来书")), "tapping a result opens the verse");
    await p.click('[data-nav="me"]');
    check((await p.inputValue("#me-q")) === "灵魂的锚", "back on 我的, the search is still there");
    await p.fill("#me-q", "盼望的");
    await p.waitForTimeout(500);
    await p.click('#lib-list [data-folder="f1"]');
    await p.waitForTimeout(300);
    check((await p.textContent("#page")).includes("盼望的经文") && !!(await p.$("#fav-top")), "a folder found opens");
    await p.click('[data-nav="me"]');
    await p.click('#me-qx');
    check(!!(await p.$("#lib-seg .on")) && (await p.inputValue("#me-q")) === "", "✕ clears it and the tabs come back");
    await p.fill("#me-q", "盼望");
    await p.waitForTimeout(400);
    await p.evaluate(() => document.activeElement.blur());
    await p.click('#lib-seg [data-tab="marks"]');
    check((await p.inputValue("#me-q")) === "" && (await p.isVisible('#lib-seg [data-tab="marks"].on')), "tapping a tab ends the search");

    // ---- iPhone SE: the action bar still fits ----
    await p.setViewportSize({ width: 320, height: 568 });
    await p.click('[data-nav="bible"]').catch(() => {});
    await p.waitForTimeout(300);
    await p.click('.v[data-v="16"] .t');
    await p.waitForSelector('#actionbar:not([hidden])');
    const over = await p.evaluate(() => {
      const bar = document.querySelector("#actionbar").getBoundingClientRect();
      const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
      return [...document.querySelectorAll(".ab-actions button, .colors button, #mark-mode button")].some((b) => b.getBoundingClientRect().right > bar.right - 2)
        || lines(document.querySelector(".ab-actions .done")) > 1;
    });
    check(!over, "on a small phone the 8 buttons fit");
    await shot("p6-se-actionbar.png");

    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

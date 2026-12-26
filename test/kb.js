// Writing a long testimony with the phone's keyboard up: title bar on top, the words scroll
// in between, format buttons right on the keyboard, and nothing jumps.
// (The keyboard is imitated the iPhone way: only the visual viewport changes.)
// Run: node test/kb.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8788;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg, got) => { console.log((ok ? "ok   " : "FAIL ") + msg + (ok || got === undefined ? "" : " -> " + JSON.stringify(got))); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LONG = Array.from({ length: 14 }, (_, i) => `Paragraph ${i + 1} mark${i + 1}. For many years I thought I had to carry everything on my own. I worked hard, and I believed that if I planned well enough, nothing could go wrong.`).join("\n\n");
const KB = 336;

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(700);
  const b = await chromium.launch();
  const errors = [];
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await ctx.addInitScript((LONG) => {
      // the imitated keyboard: __kb(height, how far the phone moved the window)
      let h = null, top = 0;
      const vv = window.visualViewport, real = Object.getOwnPropertyDescriptor(VisualViewport.prototype, "height").get;
      Object.defineProperty(vv, "height", { get: () => (h == null ? real.call(vv) : h), configurable: true });
      Object.defineProperty(vv, "offsetTop", { get: () => top, configurable: true });
      window.__kb = (k, t = 0) => { h = k ? real.call(vv) - k : null; top = t; vv.dispatchEvent(new Event("resize")); vv.dispatchEvent(new Event("scroll")); };
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "en", zh: "cuv", en: "niv", listen: false, libTab: "testi" }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.testi", JSON.stringify({ a: { title: "Long", text: LONG, day: "2026-12-25", refs: ["45.14.49"], t: 1 },
        // damaged ones (an old backup, another app's mistake) must not break the list
        bad: { text: "Damaged but readable", refs: "no" }, junk: 5, none: {} }));
    }, LONG);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    const shot = async (n) => shots && (await p.screenshot({ path: path.join(shots, n) }));
    const at = () => p.evaluate(() => {
      const r = (q) => { const x = document.querySelector(q)?.getBoundingClientRect(); return x ? { top: Math.round(x.top), bottom: Math.round(x.bottom), h: Math.round(x.height) } : null; };
      const s = getSelection(), c = s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null;
      return { head: r(".page-head"), bar: r("#tt-bar"), body: r("#page-body"), caret: c && { top: Math.round(c.top), bottom: Math.round(c.bottom) }, vh: Math.round(visualViewport.height), vtop: visualViewport.offsetTop,
        y: Math.round(scrollY), inner: Math.round(document.querySelector("#page-body").scrollTop), writing: document.body.classList.contains("writing"),
        fmt: !!document.querySelector("#tt-bar .tt-fmt")?.offsetHeight, nav: !!document.querySelector("#bottomnav").offsetHeight, word: s.anchorNode?.textContent.slice(0, 14) };
    });
    // Tap a word the way a finger does, and say where on the screen it was
    const tapWord = async (word) => {
      const pt = await p.evaluate((word) => {
        const w = document.createTreeWalker(document.querySelector("#tt-text"), NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode()); ) {
          const i = n.data.indexOf(word);
          if (i < 0) continue;
          const r = document.createRange();
          r.setStart(n, i); r.setEnd(n, i + word.length);
          const b = r.getBoundingClientRect();
          return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        }
      }, word);
      await p.touchscreen.tap(pt.x, pt.y);
      return pt;
    };
    const wordY = (word) => p.evaluate((word) => {
      const w = document.createTreeWalker(document.querySelector("#tt-text"), NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode()); ) {
        const i = n.data.indexOf(word);
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(n, i); r.setEnd(n, i + word.length);
        const b = r.getBoundingClientRect();
        return Math.round(b.top + b.height / 2);
      }
    }, word);

    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector(".v");
    await wait(2300);
    await p.click('[data-nav="me"]');
    check((await p.$$("[data-testi]")).length === 2 && (await p.textContent('[data-testi="bad"]')).includes("Damaged but readable"), "a damaged testimony still shows, and the list with it", await p.$$eval("[data-testi]", (x) => x.map((e) => e.dataset.testi)));
    await p.click('[data-testi="a"]');
    await p.click("#tt-edit");
    await p.waitForSelector("#tt-text p");

    // ---- First time on this phone: scrolled into the middle, tap a word low on the screen ----
    await p.evaluate(() => window.scrollTo(0, 900));
    await wait(100);
    let low = await p.evaluate(() => { // a paragraph in the lower third, where the keyboard will be
      for (let i = 1; i <= 14; i++) { const el = [...document.querySelectorAll("#tt-text p")].find((x) => x.textContent.includes(`mark${i}.`)); const r = el.getBoundingClientRect(); if (r.top > innerHeight * 0.5 && r.top < innerHeight - 110) return i; }
    });
    await tapWord(`mark${low}.`);
    let a = await at();
    check(!a.writing && a.fmt, "tapped, no keyboard yet (first time): the format buttons are there", a);
    await p.evaluate((KB) => __kb(KB, 180), KB); // the phone also pushes the window up, as iPhones do
    await wait(100);
    a = await at();
    check(a.writing && a.y === 0, "keyboard up: the page is a box of its own", a);
    check(a.head.top === 180 && a.bar.bottom === 180 + a.vh, "title bar at the very top of what is left, buttons right on the keyboard", a);
    check(a.fmt && !a.nav, "format buttons showing, bottom tabs out of the way", a);
    check(a.caret && a.caret.top >= a.body.top && a.caret.bottom <= a.bar.top && a.word.startsWith(`Paragraph ${low} `), "the cursor is in the tapped paragraph, in sight between the two", a);
    await p.evaluate((KB) => __kb(KB, 0), KB);
    await wait(50);
    a = await at();
    check(a.head.top === 0 && a.bar.bottom === a.vh, "… and it follows when the phone moves the window back", a);
    await shot("k1-kb.png");

    // ---- Typing and the buttons work in there ----
    await p.keyboard.type("XY");
    await p.click('[data-fmt="h"]');
    check(await p.evaluate(() => getSelection().anchorNode.parentElement.closest("h3") !== null), "小标题 from the bar", await at());
    await p.click('[data-fmt="undo"]');
    await p.keyboard.press("Control+End");
    await p.keyboard.type(" END");
    await wait(100);
    a = await at();
    check(a.caret.bottom <= a.bar.top && a.caret.top >= a.body.top, "jumping to the end: the cursor is still in sight", a);
    await p.keyboard.press("Control+Home");
    await wait(100);
    a = await at();
    check(a.caret.top >= a.body.top && a.caret.bottom <= a.bar.top, "… and to the start", a);

    // ---- Keyboard put away: back to the normal page, at the same words ----
    await tapWord("mark2.");
    await wait(50);
    const before = await wordY("mark2.");
    await p.evaluate(() => { document.activeElement.blur(); __kb(0); });
    await wait(150);
    a = await at();
    check(!a.writing && a.nav && !a.fmt && a.head.top === 0, "keyboard away: the normal page again", a);
    check(Math.abs((await wordY("mark2.")) - before) < 3, "… the words did not move", [before, await wordY("mark2.")]);
    check((await p.evaluate(() => document.querySelector("#tt-bar").parentElement.id)) === "page-body" && (await p.isVisible("#tt-bar [data-link]")), "… with 连接经文 back at the bottom");

    // ---- Second time: room is made the moment you tap, so nothing has to jump ----
    await p.evaluate(() => window.scrollTo(0, 1500));
    await wait(100);
    low = await p.evaluate(() => {
      for (let i = 1; i <= 14; i++) { const el = [...document.querySelectorAll("#tt-text p")].find((x) => x.textContent.includes(`mark${i}.`)); const r = el?.getBoundingClientRect(); if (r && r.top > 120 && r.top < innerHeight * 0.55) return i; }
    });
    const innerH = await p.evaluate(() => document.documentElement.clientHeight);
    const y0 = await wordY(`mark${low}.`);
    await tapWord(`mark${low}.`);
    a = await at();
    check(a.writing && a.head.top === 0 && a.bar.bottom === innerH - KB, "tapped: already the size the keyboard left last time", a);
    check(Math.abs((await wordY(`mark${low}.`)) - y0) < 3 && a.word.startsWith(`Paragraph ${low} `), "… the tapped words stay under the finger", [y0, await wordY(`mark${low}.`), a.word]);
    await p.evaluate((KB) => __kb(KB + 40), KB); // a taller keyboard this time (another language)
    await wait(50);
    a = await at();
    check(a.bar.bottom === a.vh && a.caret.bottom <= a.bar.top, "the real keyboard is taller: the buttons move onto it", a);
    await shot("k2-kb.png");

    // ---- A real keyboard attached: nothing comes up, so the page goes back ----
    await p.evaluate(() => { document.activeElement.blur(); __kb(0); });
    await wait(150);
    await p.evaluate(() => window.scrollTo(0, 0));
    await wait(100);
    await tapWord("mark2.");
    check((await at()).writing, "tapped (room made)");
    await wait(1400);
    a = await at();
    check(!a.writing && a.fmt && a.nav, "no keyboard came: the normal page, buttons above the tabs", a);

    // ---- Done, and leaving while the keyboard is up ----
    await p.evaluate((KB) => __kb(KB), KB);
    await wait(50);
    check((await at()).writing, "keyboard up again");
    await p.click("#tt-done");
    await p.evaluate(() => __kb(0));
    await wait(200);
    a = await at();
    check(!a.writing && !(await p.$("#tt-bar")) && (await p.isVisible("#tt-edit")) && (await p.evaluate(() => !document.querySelector("#page").style.height)), "完成 with the keyboard up: reading page, nothing left behind", a);
    check((await p.textContent("#tt-view")).includes("XY") && (await p.textContent("#tt-view")).includes("END"), "what was typed is kept");
    await p.click("#tt-edit");
    await tapWord("mark1.");
    await p.evaluate((KB) => __kb(KB), KB);
    await wait(50);
    await p.evaluate(() => document.querySelector(".page-back").click());
    await p.evaluate(() => __kb(0));
    await wait(200);
    check(!(await at()).writing && !(await p.$("#tt-bar")) && (await p.isVisible("#me-q")) && (await p.evaluate(() => !!document.querySelector("#bottomnav").offsetHeight)), "back with the keyboard up: 我的, tabs showing");
    check(!errors.length, "no JS errors", errors);
  } catch (e) {
    check(false, e.stack);
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} failed` : "all ok");
  process.exit(failed ? 1 : 0);
})();

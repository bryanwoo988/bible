// The welcome (sign-in) screen of the first run: the logo, the name, three lines on what the
// app is for, and the card with both buttons, on every kind of screen.
// Run: node test/welcome.js [shots-dir]
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8790;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg, got) => { console.log((ok ? "ok   " : "FAIL ") + msg + (ok || got === undefined ? "" : " -> " + JSON.stringify(got))); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const LINES = {
  zhs: ["几下就找到要读的经文", "边读经，边写笔记、画线", "笔记全部保存，随时再看"],
  zht: ["幾下就找到要讀的經文", "邊讀經，邊寫筆記、畫線", "筆記全部儲存，隨時再看"],
  en: ["Find any verse in a few taps", "Write notes and highlight as you read", "All your notes are saved for you"],
};

const open = async (b, { ui, w, h, dark = false, safe = null }) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, isMobile: w < 1000, serviceWorkers: "block", colorScheme: dark ? "dark" : "light" });
  await ctx.addInitScript((ui) => localStorage.setItem("bible.settings", JSON.stringify({ ui })), ui);
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  // Google's sign-in never answers here, so the "signing in" state stays to be looked at
  await p.route(/firebasejs/, () => {});
  await p.goto(`http://localhost:${PORT}/index.html`, { waitUntil: "domcontentloaded" });
  if (safe) await p.evaluate(([t, b]) => { document.documentElement.style.setProperty("--safe-t", t + "px"); document.documentElement.style.setProperty("--safe-b", b + "px"); }, safe);
  await p.waitForSelector("#w-guest");
  await p.waitForSelector("#splash", { state: "detached", timeout: 8000 });
  await wait(700); // the card has slid up
  return p;
};

const measure = (p) => p.evaluate(() => {
  const w = document.querySelector("#welcome");
  const r = (sel) => { const e = w.querySelector(sel); if (!e) return null; const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom, w: x.width, h: x.height }; };
  const rows = [...w.querySelectorAll(".wfeats li")].map((e) => { const x = e.getBoundingClientRect(), i = e.querySelector("svg").getBoundingClientRect(), s = e.querySelector("span"); return { l: x.left, t: x.top, b: x.bottom, r: s.getBoundingClientRect().right, icon: [Math.round(i.width), Math.round(i.height)], text: s.textContent, cut: s.scrollWidth > s.clientWidth + 1 }; });
  const hit = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const lang = r("#w-lang");
  const parts = { logo: r(".wlogo"), name: r(".tt"), feats: r(".wfeats") };
  const safeT = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--safe-t")) || 0;
  return {
    rings: document.querySelectorAll(".rings").length, vw: innerWidth, vh: innerHeight, scroll: w.scrollHeight - w.clientHeight, safeT,
    ...parts, rows, card: r(".wcard"), google: r("#w-google"), guest: r("#w-guest"), foot: r(".wfoot"), lang,
    langHit: Object.entries(parts).filter(([, x]) => hit(x, lang)).map(([k]) => k),
    wide: document.documentElement.scrollWidth > innerWidth + 1 || w.scrollWidth > w.clientWidth + 1,
    cardText: w.querySelector(".wcard").innerText,
  };
});

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(700);
  const b = await chromium.launch();
  try {
    // ---- the picture that was agreed: an iPhone in Safari, 402 x 714 ----
    let p = await open(b, { ui: "zhs", w: 402, h: 714 });
    let m = await measure(p);
    check(m.rings === 0 && !(await p.$("#splash")), "no circles behind the logo (and none on the launch screen)", m.rings);
    check(JSON.stringify(m.rows.map((x) => x.text)) === JSON.stringify(LINES.zhs), "three lines on what the app is for", m.rows.map((x) => x.text));
    check(m.rows.every((x) => x.icon[0] === 34 && x.icon[1] === 34) && Math.abs(m.rows[1].t - m.rows[0].t - 45) <= 1 && Math.abs(m.rows[2].t - m.rows[1].t - 45) <= 1, "each with a 34px icon, 45px apart", m.rows.map((x) => [x.icon, Math.round(x.t)]));
    check(Math.round(m.logo.w) === 72 && Math.abs(m.logo.t - 48) <= 8 && Math.abs((m.name.t + m.name.b) / 2 - m.logo.t - 100) <= 3 && Math.abs(m.rows[0].t - m.logo.t - 133) <= 3,
      "logo 72px near 48px from the top; the name about 100px and the first line 133px below the logo's top", [m.logo.t, m.name.t, m.rows[0].t].map(Math.round));
    check(Math.abs(m.card.t - 348) <= 16 && m.scroll <= 0, "the card starts near 348px, nothing to scroll", [Math.round(m.card.t), m.scroll]);
    check(/^欢迎\n+中英对照圣经，可以读，也可以听。/.test(m.cardText) && /使用 Google 登录/.test(m.cardText) && /先不登录，直接开始/.test(m.cardText) && /或/.test(m.cardText) && !!m.foot, "the card: the shorter line, both buttons, 或 and the foot line", m.cardText.slice(0, 60));
    if (shots) await p.screenshot({ path: path.join(shots, "w-402x714.png") });
    // the language menu still works, and the lines follow it
    await p.click("#w-lang");
    await p.click('[data-lang="en"]');
    m = await measure(p);
    check(JSON.stringify(m.rows.map((x) => x.text)) === JSON.stringify(LINES.en) && /Read and listen in Chinese and English\./.test(m.cardText), "the language button switches the three lines and the card", m.rows.map((x) => x.text));
    // signing in: the card keeps a steady size, the top part stays
    await p.click("#w-google");
    await p.waitForSelector(".wload");
    const busy = await measure(p);
    check(busy.card.h >= 300 && busy.rows.length === 3 && busy.scroll <= 0 && Math.abs(busy.card.b - busy.vh) <= 1 && /Signing in/.test(busy.cardText), "signing in: a spinner in a card of steady size, the lines still above", [Math.round(busy.card.h), busy.cardText.slice(0, 30)]);
    if (shots) await p.screenshot({ path: path.join(shots, "w-signing.png") });
    check(!p.errors.length, "no JS errors", p.errors);
    await p.context().close();

    // ---- 先不登录 still leads into the app ----
    p = await open(b, { ui: "zhs", w: 390, h: 760 });
    await p.click("#w-guest");
    await p.waitForSelector(".pk-books button");
    await wait(700);
    check(await p.evaluate(() => document.querySelector("#welcome").hidden && JSON.parse(localStorage.getItem("bible.settings")).onboarded === true), "先不登录，直接开始: into the app, to choose where to start");
    await p.context().close();

    // ---- every kind of screen, language and look ----
    const SCREENS = [
      ["iPhone Safari", 402, 714], ["iPhone app, with safe areas", 402, 874, [62, 34]], ["iPhone SE", 375, 667], ["short Safari", 375, 550], ["small phone", 320, 568],
      ["Android", 360, 740], ["large phone, app", 440, 956, [62, 34]], ["phone on its side", 740, 360], ["iPad", 768, 1024], ["iPad on its side", 1024, 768], ["computer", 1440, 900],
    ];
    const jobs = SCREENS.flatMap(([name, w, h, safe], i) => ["zhs", "zht", "en"].map((ui, j) => ({ name, w, h, safe, ui, dark: (i + j) % 2 === 1 })));
    await Promise.all([0, 1, 2, 3].map(async (lane) => {
      for (const [i, J] of jobs.entries()) {
        if (i % 4 !== lane) continue;
        const p = await open(b, J);
        const m = await measure(p);
        const bad = [];
        if (m.rings) bad.push("circles");
        if (JSON.stringify(m.rows.map((x) => x.text)) !== JSON.stringify(LINES[J.ui])) bad.push("lines " + m.rows.map((x) => x.text));
        if (m.rows.some((x) => x.cut || x.l < 8 || x.r > m.vw - 8)) bad.push("a line is cut or leaves the screen");
        if (Math.max(...m.rows.map((x) => x.l)) - Math.min(...m.rows.map((x) => x.l)) > 0.5) bad.push("lines not aligned on the left");
        const mid = (Math.min(...m.rows.map((x) => x.l)) + Math.max(...m.rows.map((x) => x.r))) / 2;
        if (Math.abs(mid - m.vw / 2) > 2) bad.push("the lines are not centred " + Math.round(mid - m.vw / 2));
        if (Math.abs((m.logo.l + m.logo.r) / 2 - m.vw / 2) > 1) bad.push("logo off centre");
        if (!(m.logo.b <= m.name.t && m.name.b <= m.rows[0].t && m.rows[2].b <= m.card.t + 0.5)) bad.push("parts overlap " + [m.logo.b, m.name.t, m.name.b, m.rows[0].t, m.rows[2].b, m.card.t].map(Math.round));
        if (m.langHit.length) bad.push("the language button covers " + m.langHit);
        if (m.logo.t < m.safeT + 8) bad.push("logo under the status bar " + Math.round(m.logo.t));
        if (m.wide) bad.push("wider than the screen");
        if (m.scroll <= 0) {
          // everything fits: the top part is centred between the status bar and the card, the card sits at the bottom
          const above = m.logo.t - m.safeT, below = m.card.t - m.rows[2].b;
          if (Math.abs(above - below) > 6) bad.push(`not centred above the card: ${Math.round(above)} above, ${Math.round(below)} below`);
          if (Math.abs(m.card.b - m.vh) > 1) bad.push("the card is not at the bottom");
          if (m.guest.b > m.vh || m.google.t < m.card.t) bad.push("a button is outside");
        } else {
          // a very short screen: both buttons are reached by scrolling
          await p.evaluate(() => { const w = document.querySelector("#welcome"); w.scrollTop = w.scrollHeight; });
          const s = await measure(p);
          if (s.guest.b > s.vh + 0.5 || s.google.b > s.vh || s.foot.b > s.vh + 0.5) bad.push("the buttons cannot be reached by scrolling");
        }
        if (J.w <= 440 && J.h >= 560 && m.scroll > 0) bad.push(`has to scroll ${m.scroll}px on a phone of ordinary height`);
        if (shots && J.ui === ["zhs", "zht", "en"][SCREENS.findIndex((x) => x[0] === J.name) % 3]) await p.screenshot({ path: path.join(shots, `w-${J.w}x${J.h}-${J.ui}${J.dark ? "-dark" : ""}.png`) });
        check(!bad.length && !p.errors.length, `${J.name} ${J.w}x${J.h} ${J.ui}${J.dark ? " dark" : ""}${m.scroll > 0 ? ` (scrolls ${m.scroll}px)` : ""}`, [...bad, ...p.errors]);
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

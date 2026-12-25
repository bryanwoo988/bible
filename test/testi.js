// 见证: write freely, link verses later. Run: node test/testi.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const { fakeCloud } = require("./fake-firebase");

const PORT = 8786;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(120); }
  return false;
};

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(800);
  const b = await chromium.launch();
  const errors = [];
  const open = async (dev = "iPhone 13", { cloud = null, more = {} } = {}) => {
    const ctx = await b.newContext({ ...devices[dev], serviceWorkers: "block", acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
    if (cloud) await cloud.attach(ctx, { uid: "u1", name: "Bryan Woo", email: "you@gmail.com", photo: "" });
    await ctx.addInitScript((more) => {
      navigator.share = async (d) => { window.__shared = d; };
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false, libTab: "testi" }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 18, c: 23, v: 1 }]));
      for (const [k, v] of Object.entries(more)) localStorage.setItem("bible." + k, JSON.stringify(v));
    }, more);
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="4"] .t');
    return p;
  };
  const testi = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("bible.testi") || "{}"));
  const only = async (p) => Object.values(await testi(p))[0];
  const toast = (p) => p.textContent("#toast");
  try {
    const p = await open("iPhone 13", { more: {
      folders: [{ id: "inbox", name: "", items: ["42.3.16"] }],
      marks: { "39.6.33": { hl: "yellow", t: 5 } },
    } });
    const shot = async (name) => shots && (await wait(700), await p.screenshot({ path: path.join(shots, name) }));
    await wait(2200); // the launch screen
    await p.click('[data-nav="me"]');
    check((await p.textContent("#lib-list")).includes("还没有见证"), "empty list explains itself");

    // ---- Writing ----
    await p.click("[data-new]");
    check(await p.evaluate(() => document.activeElement.id === "tt-text"), "写见证: the cursor is already in the text");
    check(!Object.keys(await testi(p)).length && !(await p.isVisible("#tt-del")), "nothing is stored before something is written");
    await p.click("#tt-done");
    check(await p.isVisible("[data-new]") && !Object.keys(await testi(p)).length, "完成 with nothing written goes back and keeps nothing");
    await p.click("[data-new]");
    await p.keyboard.type("那天晚上我睡不着。后来心里忽然很平安。\n<b>第二行</b>");
    check(await until(async () => (await only(p))?.text.includes("<b>第二行")), "saved while typing");
    check((await p.textContent("#tt-saved")).includes("已自动保存"), "and says so");
    // Typed, and the app is left at once
    await p.keyboard.type("！");
    await p.reload();
    await p.waitForSelector(".v");
    check((await only(p)).text.endsWith("！"), "the last letter is kept when the app closes at once");
    await p.click('[data-nav="me"]');
    check((await p.textContent(".tt-ct")) === "那天晚上我睡不着。", "no title: the first sentence");
    check((await p.textContent(".tt-cx")).startsWith("后来") && (await p.textContent(".tt-card")).includes("<b>第二行</b>"), "the rest below it, not repeated, as plain text");
    check((await p.textContent(".tt-refs")).includes("还没连接经文"), "marked as having no verse yet");
    await p.click(".tt-card");
    check(!(await p.$("#tt-text")) && (await p.textContent(".tt-t")).includes("睡不着"), "tapping it opens it to read");
    await p.click("#tt-edit");
    await p.fill("#tt-title", "医院里的那一夜");
    await p.fill("#tt-dayin", "2025-03-08");
    check((await p.textContent("#tt-day")).includes("2025年3月8日"), "the date can be changed");
    await p.fill("#tt-text", Array.from({ length: 30 }, (_, i) => `第${i + 1}行`).join("\n"));
    const h = await p.evaluate(() => { const x = document.querySelector("#tt-text"); return [x.scrollHeight, x.clientHeight]; });
    check(h[0] <= h[1] + 1 && h[1] > 800, "the box grows with the words " + h);
    await p.fill("#tt-text", "爸爸进手术室的那天晚上，我一个人坐在走廊，什么祷告都说不出来。\n\n后来护士走过来，轻轻说了一句：“你不是一个人。”那一刻我忽然很平安。");
    await shot("t2-edit.png");

    // ---- Linking ----
    await p.click(".tt-bar [data-link]");
    await p.fill("#tl-q", "诗 23:4");
    await p.waitForSelector('[data-k="18.23.4"]');
    await until(async () => (await p.textContent('[data-k="18.23.4"]')).includes("死荫的幽谷"));
    await shot("t3-link.png");
    await p.click('[data-k="18.23.4"]');
    check((await only(p)).refs.join() === "18.23.4" && (await p.textContent(".tl-pill")).includes("已连接"), "typing 诗 23:4 links it");
    await p.fill("#tl-q", "一无挂虑");
    await p.waitForSelector('[data-k="49.4.6"]');
    check(!!(await p.$('[data-k="49.4.6"] mark')), "typing words finds verses");
    await p.fill("#tl-q", "诗 23:99");
    await until(async () => (await p.textContent("#tl-main")).includes("找不到"));
    check((await p.textContent("#tl-main")).includes("找不到"), "a verse that does not exist says so");
    await p.click("#tl-q");
    await p.keyboard.press("Control+A");
    await p.keyboard.press("Backspace");
    await p.waitForSelector('[data-way="mine"]');
    await p.click('[data-way="mine"]');
    check(!!(await p.$('[data-k="42.3.16"]')) && !!(await p.$('[data-k="39.6.33"]')), "from saved passages and highlights");
    await p.click('[data-k="39.6.33"]');
    await p.click("[data-back]");
    await p.click('[data-way="books"]');
    await p.click('#tl-main [data-b="49"]');
    await p.click('#tl-main [data-c="49.4"]');
    await p.waitForSelector('#tl-main [data-v="7"]');
    check(await p.isDisabled("[data-add]"), "nothing to link until a verse is tapped");
    await p.click('#tl-main [data-v="7"]');
    await p.click('#tl-main [data-v="6"]');
    await shot("t4-verses.png");
    await p.click("[data-add]");
    check((await only(p)).refs.join() === "18.23.4,39.6.33,49.4.6-7", "verses 6 and 7 from the book list become one passage " + (await only(p)).refs);
    check(await until(async () => (await p.$$("#tt-links .pr-v")).length === 3), "all three under the testimony");
    await p.click('[data-unlink="39.6.33"]');
    check((await only(p)).refs.length === 2 && (await toast(p)).includes("已取消连接"), "✕ unlinks");
    await p.click("#toast button");
    check((await only(p)).refs.join() === "18.23.4,39.6.33,49.4.6-7", "撤销 puts it back in its place");
    await until(async () => (await p.$$("#tt-links .pr-v")).length === 3);
    await p.click('[data-unlink="39.6.33"]');
    await p.click("#tt-done");
    await p.waitForSelector("#tt-links .pr-v .t");
    await shot("t5-read.png");

    // ---- Share ----
    await p.click("#tt-share");
    const shared = await p.evaluate(() => window.__shared?.text);
    check(shared?.startsWith("医院里的那一夜\n\n爸爸") && shared.includes("死荫的幽谷") && shared.includes("— 腓立比书 4:6–7") && !shared.includes("注："), "shared as text with its verses");
    if (shots) fs.writeFileSync(path.join(shots, "shared.txt"), shared || "");

    // ---- The reader ----
    await p.click('[data-go="18.23.4"]');
    await p.waitForSelector('.v[data-v="4"] .b-testi');
    check((await p.$$eval(".v:has(.b-testi)", (v) => v.map((x) => x.dataset.v))).join() === "4", "a heart beside verse 4 only");
    await wait(1500);
    await shot("t6-reader.png");
    await p.click('.v[data-v="4"] .zh .b-testi');
    check((await p.textContent(".tt-t")) === "医院里的那一夜", "tapping the heart opens the testimony");
    await p.click("#page-back");
    check(await p.isVisible('.v[data-v="4"]') && !(await p.isVisible("#page")), "back returns to the Bible");

    // A second one on the same verse
    await p.click('[data-nav="me"]');
    await p.click("[data-new]");
    await p.keyboard.type("第二篇");
    await p.click(".tt-bar [data-link]");
    await p.fill("#tl-q", "诗23:4");
    await p.click('[data-k="18.23.4"]');
    await p.click("#sheet-close");
    await p.click("#page-back");
    await wait(300);
    check((await p.$$eval(".tt-ct", (x) => x.map((y) => y.textContent))).join() === "第二篇,医院里的那一夜", "newest day first");
    await shot("t1-list.png");
    await p.click('[data-nav="bible"]');
    await p.click('.v[data-v="4"] .zh .b-testi');
    check((await p.$$("#sheet .tt-card")).length === 2, "two testimonies on one verse: a choice");
    await p.click("#sheet .tt-card:nth-of-type(1)");
    check(await p.isVisible("#tt-edit"), "and it opens");

    // ---- Search ----
    await p.click('[data-nav="me"]');
    await p.click("#me-q");
    await p.keyboard.type("abc");
    await p.keyboard.press("Backspace");
    check((await p.inputValue("#me-q")) === "ab", "keys and backspace work in the search box");
    await p.fill("#me-q", "护士");
    await p.waitForSelector("#lib-list [data-testi] mark");
    check((await p.$$("#lib-list [data-testi]")).length === 1, "search finds words in it");
    await shot("t7-search.png");
    await p.fill("#me-q", "Philippians");
    await until(async () => (await p.$$("#lib-list [data-testi]")).length === 1);
    check((await p.$$("#lib-list [data-testi]")).length === 1, "and its verses' names");
    await p.click("#lib-list [data-testi]");

    // ---- Backup, delete, undo ----
    const before = await testi(p);
    await p.click("#tt-edit");
    await p.click("#tt-del");
    check(Object.keys(await testi(p)).length === 1 && (await toast(p)).includes("见证已删除"), "deleted");
    await p.click("#toast button");
    check(JSON.stringify(await testi(p)) === JSON.stringify(before), "撤销 brings back everything");
    check(await until(async () => (await p.isVisible("#me-q"))), "on the Mine page");
    // Swiping on an open testimony must not change the tab behind it
    await p.click("#me-qx");
    await p.click('[data-nav="settings"]');
    await p.waitForSelector("#backup-export, [id*=backup]");
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#backup-export")]);
    const file = path.join(require("os").tmpdir(), "bible-testi-backup.json");
    await dl.saveAs(file);
    const q = await open();
    await q.click('[data-nav="settings"]');
    await q.setInputFiles("#file-backup", file);
    check(await until(async () => Object.keys(await testi(q)).length === 2), "a backup restores them on another phone");
    const bad = JSON.parse(fs.readFileSync(file));
    bad.testi = { x1: { title: "<img src=x>", text: "a", day: "x\"><b>", refs: [], t: 1 }, x2: { title: "", text: "a", day: "2025-01-01", refs: ["99.1.1"], t: 1 } };
    fs.writeFileSync(file, JSON.stringify(bad));
    await q.setInputFiles("#file-backup", file);
    await wait(500);
    check(Object.keys(await testi(q)).length === 2, "broken ones in a backup are left out");
    fs.unlinkSync(file);
    await q.context().close();
    await p.context().close();

    // ---- Two devices ----
    const cloud = fakeCloud();
    const one = await open("iPhone 13", { cloud }), two = await open("iPad Mini", { cloud });
    for (const d of [one, two]) {
      await d.click('[data-nav="settings"]');
      await d.click("#g-signin");
      await d.waitForSelector(".acct .who");
      await d.click('[data-nav="me"]');
      await d.click('#lib-seg [data-tab="testi"]');
    }
    await one.click("[data-new]");
    await one.keyboard.type("同步的见证");
    check(await until(async () => (await two.$$(".tt-card")).length === 1, 9000), "written on the phone, it appears on the iPad");
    // The iPad links a verse while the phone goes on writing
    await two.click(".tt-card");
    await two.click("[data-link]");
    await two.fill("#tl-q", "诗 23:1");
    await Promise.all([two.click('[data-k="18.23.1"]'), one.keyboard.type("，还在写")]);
    const both = (x) => x && x.text === "同步的见证，还在写" && x.refs.join() === "18.23.1";
    check(await until(async () => both(await only(one)) && both(await only(two)) && both(Object.values(cloud.docs("u1").testi)[0]), 12000), "both changes are kept on both " + JSON.stringify([await only(one), await only(two)]));
    await one.keyboard.type("。");
    check(await until(async () => (await only(two)).text.endsWith("在写。") && (await only(two)).refs.length === 1, 9000), "writing on does not undo the link");
    // Deleted on one while open on the other
    await two.click("#sheet-close");
    await one.click("#tt-del");
    check(await until(async () => (await two.$$(".tt-new")).length === 1, 12000), "deleted on the phone: the iPad's open page goes back to the list");
    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } catch (e) {
    check(false, e.stack);
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} failed` : "all ok");
  process.exit(failed ? 1 : 0);
})();

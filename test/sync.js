// Google sign-in and sync between a phone and an iPad (Firebase replaced by
// test/fake-firebase.js). Run: node test/sync.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const { fakeCloud } = require("./fake-firebase");

const PORT = 8781;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };
const PHOTO = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
  <rect width="80" height="80" fill="#4a7bd8"/><circle cx="40" cy="31" r="14" fill="#fff"/><path d="M14 76c3-17 14-25 26-25s23 8 26 25" fill="#fff"/></svg>`);
const ME = { uid: "u123", name: "Bryan Woo", email: "you@gmail.com", photo: PHOTO };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(800);
  const b = await chromium.launch();
  const cloud = fakeCloud();
  const errors = [];
  const device = async (name, dev, setup) => {
    const ctx = await b.newContext({ ...devices[dev], serviceWorkers: "block", locale: "zh-CN" });
    await cloud.attach(ctx, ME);
    if (setup) await ctx.addInitScript(setup);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(`${name}: ${m.text()}`));
    return p;
  };
  const shot = (p, name) => shots && p.screenshot({ path: path.join(shots, name) });
  const local = (p, key) => p.evaluate((k) => JSON.parse(localStorage.getItem("bible." + k)), key);
  const until = async (fn, ms = 5000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(150); }
    return false;
  };
  try {
    // The phone: has used the app for a while, not signed in
    const phone = await device("phone", "iPhone 13", () => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 42, c: 3, v: 16 }]));
      localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 16, t: Date.now() - 6e4 }]));
      localStorage.setItem("bible.notes", JSON.stringify({ "42.3.16": { text: "手机上写的笔记", t: Date.now() - 5e4 } }));
      localStorage.setItem("bible.marks", JSON.stringify({ "42.3.17": { hl: "yellow", t: Date.now() - 5e4 } }));
    });
    await phone.goto(`http://localhost:${PORT}/index.html`);
    await phone.waitForSelector('.v[data-v="16"] .t');
    check(!(await phone.$(".navav")), "signed out: the gear in the bottom bar");
    await phone.click('[data-nav="settings"]');
    await phone.waitForSelector("#g-signin");
    await shot(phone, "s1-signed-out.png");
    await phone.click("#g-signin");
    await phone.waitForSelector(".acct .who");
    check((await phone.textContent(".acct .who b")) === "Bryan Woo" && (await phone.textContent(".acct .who small")) === "you@gmail.com", "signed in: name and email in Settings");
    check(await phone.isVisible(".navav img"), "the photo in the bottom bar");
    check(await until(() => cloud.docs(ME.uid).notes?.["42.3.16"]?.text === "手机上写的笔记"), "the phone's note is in the cloud");
    check(await until(() => cloud.docs(ME.uid).marks?.["42.3.17"]?.hl === "yellow" && cloud.docs(ME.uid).history?.length === 1), "and its highlight and history");
    await until(async () => (await phone.textContent("#acct-st")).includes("已同步"));
    check((await phone.textContent("#acct-st")).includes("已同步") && (await phone.textContent("#acct-sub")).includes("刚刚同步"), "✓ 已同步 · 刚刚同步");
    await phone.evaluate(() => window.scrollTo(0, 0));
    await shot(phone, "s2-signed-in.png");

    // The iPad: brand new, with a passage saved before signing in, signs in on the welcome screen
    const ipad = await device("ipad", "iPad Mini", () => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.folders", JSON.stringify([{ id: "inbox", name: "", items: ["19.3.5-6"] }]));
    });
    await ipad.goto(`http://localhost:${PORT}/index.html`);
    await ipad.waitForSelector("#w-google");
    await wait(900);
    await shot(ipad, "s3-welcome-ipad.png");
    await ipad.click("#w-google");
    await ipad.waitForSelector(".wload");
    await shot(ipad, "s4-signing-in.png");
    await ipad.waitForSelector("#welcome", { state: "hidden", timeout: 8000 });
    check((await local(ipad, "notes"))?.["42.3.16"]?.text === "手机上写的笔记", "the iPad has the phone's note");
    check((await local(ipad, "marks"))?.["42.3.17"]?.hl === "yellow", "and its highlight");
    check(await until(() => cloud.docs(ME.uid).folders?.[0]?.items.includes("19.3.5-6")), "the iPad's saved passage went up");
    check(await until(async () => (await local(phone, "folders"))?.[0]?.items.includes("19.3.5-6")), "and reached the phone while it was open");
    // A note written on the iPad shows up on the phone's open 我的 page
    await phone.click('[data-nav="me"]');
    await phone.click('#lib-seg [data-tab="notes"]');
    await phone.waitForSelector(".list .note");
    await ipad.evaluate(() => {
      const n = JSON.parse(localStorage.getItem("bible.notes"));
      n["42.3.16"] = { text: "在 iPad 上改了", t: Date.now() };
      localStorage.setItem("bible.notes", JSON.stringify(n));
    });
    await ipad.reload();
    check(await until(async () => (await phone.textContent("#lib-list")).includes("在 iPad 上改了"), 6000), "an edit on the iPad redraws the phone's open page");
    await shot(phone, "s5-phone-updated.png");

    // Deleting on the phone deletes it on the iPad too
    await phone.click('[data-del="note|42.3.16"]');
    check(await until(() => !cloud.docs(ME.uid).notes?.["42.3.16"]), "deleted on the phone: gone from the cloud");
    check(await until(async () => !(await local(ipad, "notes"))?.["42.3.16"]), "and from the iPad");

    // Both change different things at once: both are kept
    await Promise.all([
      phone.evaluate(() => {
        const m = JSON.parse(localStorage.getItem("bible.marks"));
        m["1.1.1"] = { hl: "green", t: Date.now() };
        localStorage.setItem("bible.marks", JSON.stringify(m));
      }),
      ipad.evaluate(() => {
        const m = JSON.parse(localStorage.getItem("bible.marks"));
        m["1.1.2"] = { ul: "blue", t: Date.now() };
        delete m["42.3.17"];
        localStorage.setItem("bible.marks", JSON.stringify(m));
      }),
    ]);
    await Promise.all([phone.reload(), ipad.reload()]);
    check(await until(async () => {
      const [a, c] = [await local(phone, "marks"), await local(ipad, "marks")];
      const want = (m) => m && m["1.1.1"] && m["1.1.2"] && !m["42.3.17"];
      return want(a) && want(c) && want(cloud.docs(ME.uid).marks);
    }, 8000), "changes made on both at the same time are all kept (and the removed one stays removed)");

    // Airplane mode: the connection dies; changes wait, and go up once back online
    await phone.click('[data-nav="me"]');
    await phone.click('#lib-seg [data-tab="marks"]');
    await phone.waitForSelector('[data-del]');
    await phone.evaluate(() => (window.__fbDead = true));
    await phone.context().setOffline(true);
    const marksBefore = Object.keys(cloud.docs(ME.uid).marks).length;
    await phone.click("[data-del]");
    await wait(1500);
    check(Object.keys(cloud.docs(ME.uid).marks).length === marksBefore, "offline: the delete waits on the phone");
    await phone.click('[data-nav="settings"]');
    await phone.waitForSelector("#acct-st");
    await until(async () => (await phone.textContent("#acct-st")).includes("离线"));
    check((await phone.textContent("#acct-st")).includes("离线") && (await phone.isVisible(".navav.warn .dot")), "离线, and an orange dot on the photo");
    await phone.context().setOffline(false);
    check(await until(() => Object.keys(cloud.docs(ME.uid).marks).length === marksBefore - 1, 8000), "back online: the delete goes up");
    check(await until(async () => (await phone.textContent("#acct-st")).includes("已同步")), "✓ 已同步 again, not stuck on 同步中");
    // A dead connection while still online (an iPhone coming back to the app): fixed by itself
    await phone.evaluate(() => (window.__fbDead = true));
    await phone.click("#sync-now");
    check(await until(async () => (await phone.textContent("#acct-st")).includes("已同步"), 45000), "a stuck sync starts again by itself");

    // Sign out: asks in place, keeps what is on the phone
    await phone.click('[data-nav="settings"]');
    await phone.waitForSelector("#sign-out");
    await phone.click("#sign-out");
    await phone.waitForSelector(".acct .ask");
    await wait(600);
    await shot(phone, "s6-sign-out.png");
    await phone.click("#out-no");
    check(await phone.isVisible("#sign-out"), "取消 puts the row back");
    await phone.click("#sign-out");
    await phone.click("#out-yes");
    await phone.waitForSelector("#g-signin");
    check(!(await phone.$(".navav")), "signed out: the gear again");
    check(Object.keys((await local(phone, "marks")) || {}).length === marksBefore - 1 && marksBefore > 1, "the data stays on the phone");
    check(!(await phone.evaluate(() => localStorage.getItem("bible.account"))), "the account is forgotten");
    // Changes after signing out stay on the phone
    const before = JSON.stringify(cloud.docs(ME.uid).marks);
    await phone.evaluate(() => {
      const m = JSON.parse(localStorage.getItem("bible.marks"));
      m["2.2.2"] = { hl: "pink", t: Date.now() };
      localStorage.setItem("bible.marks", JSON.stringify(m));
    });
    await phone.reload();
    await wait(1200);
    check(JSON.stringify(cloud.docs(ME.uid).marks) === before, "nothing is sent once signed out");

    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

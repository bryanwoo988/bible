// New versions arrive without closing the app (real service worker). Serves a copy of the
// app on :8771, then "publishes" newer versions into it. Run: node test/update.js
const { chromium } = require("playwright");
const fs = require("fs"), os = require("os"), path = require("path"), { spawn, execSync } = require("child_process");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond, extra = "") => { console.log((cond ? "PASS " : "FAIL ") + name + (extra !== "" ? "  " + JSON.stringify(extra) : "")); if (!cond) fails++; };

const SRC = path.join(__dirname, "..");
const D = fs.mkdtempSync(path.join(os.tmpdir(), "bible-upd-"));
for (const f of ["index.html", "sw.js", "whatsnew.js", "manifest.webmanifest", "qr.svg"]) fs.copyFileSync(path.join(SRC, f), path.join(D, f));
for (const d of ["js", "css", "icons"]) execSync(`cp -r "${SRC}/${d}" "${D}/${d}"`);
fs.mkdirSync(path.join(D, "data"));
for (const v of ["cuv", "niv"]) execSync(`cp -r "${SRC}/data/${v}" "${D}/data/${v}"`);

let cur = fs.readFileSync(path.join(D, "js/releases.js"), "utf8").match(/v: "([\d.]+)"/)[1];
const stamp = () => execSync(`node "${path.join(SRC, "tools/stamp.js")}" "${D}"`);
// Publish a new patch version: a release entry on top, and the matching worker version.
const publish = () => {
  const [a, b, c] = cur.split(".").map(Number);
  cur = `${a}.${b}.${c + 1}`;
  const rel = path.join(D, "js/releases.js");
  fs.writeFileSync(rel, fs.readFileSync(rel, "utf8").replace("export const RELEASES = [\n",
    `export const RELEASES = [\n  { v: "${cur}", date: "2026-12-05", notes: { zh: ["测试"], zht: ["測試"], en: ["test"] } },\n`));
  const sw = path.join(D, "sw.js");
  fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/const VERSION = "v[\d.]+"/, `const VERSION = "v${cur}"`));
  stamp();
};

const srv = spawn("python3", ["-m", "http.server", "8771"], { cwd: D, stdio: "ignore" });
(async () => {
  await sleep(800);
  ok("sw.js has the fingerprint of every app file (else: node tools/stamp.js)", (() => { try { execSync(`node "${path.join(SRC, "tools/stamp.js")}" --check`, { stdio: "ignore" }); return true; } catch { return false; } })());
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(() => {
    if (!localStorage.getItem("bible.settings")) localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false }));
    localStorage.setItem("bible.history", JSON.stringify([{ b: 42, c: 3, v: 1, t: Date.now() }]));
    let H = false;
    Object.defineProperty(document, "hidden", { get: () => H, configurable: true });
    Object.defineProperty(document, "visibilityState", { get: () => (H ? "hidden" : "visible"), configurable: true });
    window.__vis = (h) => { H = h; document.dispatchEvent(new Event("visibilitychange")); };
  });
  const ver = () => p.evaluate(() => import("./js/releases.js").then((m) => m.APP_VERSION)).catch(() => "");
  const dismiss = async () => { await sleep(300); while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await sleep(200); } };
  const swUpdate = () => p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  const navigated = (fn) => Promise.all([p.waitForNavigation({ timeout: 15000 }).catch(() => {}), fn()]).then(() => sleep(1500));
  const settled = () => p.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !r.installing && !r.waiting), null, { timeout: 15000 }).catch(() => {});

  await p.goto("http://localhost:8771/");
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  await settled(); await dismiss();
  ok("first open: running " + cur, (await ver()) === cur);

  // 1) a new version is out: one launch is enough
  publish();
  await p.goto("http://localhost:8771/"); await sleep(2500); await settled(); await dismiss();
  ok("reopening after an update: new version on the first launch", (await ver()) === cur, await ver());
  const navs = await p.evaluate(() => performance.getEntriesByType("navigation").length);
  await sleep(1500);
  ok("… and it does not reload again by itself", navs === 1 && (await ver()) === cur);

  // 2) Settings card
  await p.click('[data-nav="settings"]'); await sleep(300);
  const card = await p.$eval("#verc", (x) => x.textContent);
  ok("Settings starts with the version card: version, date, 已是最新", card.includes("v" + cur) && card.includes("更新") && card.includes("已是最新"), card);
  await p.click("#verc");
  const toastOk = await p.waitForFunction(() => document.querySelector("#toast")?.textContent.includes("已是最新版本"), null, { timeout: 12000 }).then(() => true, () => false);
  ok("tap with nothing new: 已是最新版本", toastOk);
  await sleep(5500); // no longer "just opened"
  publish();
  await p.click("#verc");
  await p.waitForFunction(() => document.querySelector("#verc")?.textContent.includes("有新版本"), null, { timeout: 15000 }).catch(() => {});
  ok("tap after a new version is out: card offers 有新版本 · 更新", (await p.$eval("#verc", (x) => x.textContent)).includes("有新版本 · 更新"));
  await navigated(() => p.click("#verc")); await dismiss();
  ok("… tap it: updated", (await ver()) === cur, await ver());
  ok("… and still on Settings afterwards", !!(await p.$("#verc")));

  // 3) in use: a bar, no reload in your face
  await sleep(5500);
  await p.evaluate(() => sessionStorage.setItem("x", "still here"));
  publish(); await swUpdate();
  await p.waitForSelector(".wn-bar", { timeout: 15000 }).catch(() => {});
  ok("in use: shows the 有新版本可以更新 bar", !!(await p.$(".wn-bar")));
  ok("… still the old page until you choose", (await ver()) !== cur && (await p.evaluate(() => sessionStorage.getItem("x"))) === "still here");
  await navigated(() => p.click(".wn-bar .wn-now")); await dismiss();
  ok("tap 立即更新: new version", (await ver()) === cur, await ver());

  // 4) writing a note when an update arrives: never reloads over it, not even in the background
  await p.click('[data-nav="bible"]'); await sleep(300);
  if (await p.evaluate(() => !document.querySelector("#page").hidden)) { await p.click('[data-nav="bible"]'); await sleep(300); }
  await sleep(5500);
  await p.evaluate(() => { const v = document.querySelector('.v[data-v="16"]'); v.click(); });
  await sleep(300);
  const noteBtn = await p.$('[data-act="note"], #qb-note, .qb-note');
  if (noteBtn) await noteBtn.click();
  await sleep(400);
  const sheetOpen = await p.evaluate(() => !document.querySelector("#sheet").hidden);
  publish(); await swUpdate(); await sleep(3000);
  await p.evaluate(() => __vis(true)); await sleep(1500);
  ok("writing a note: going to the background does not reload over it", sheetOpen && (await ver()) !== cur, { sheetOpen });
  await p.evaluate(() => { __vis(false); document.querySelector("#sheet-close").click(); });
  await sleep(300);
  await p.evaluate(() => { if (!document.querySelector("#sheet").hidden) document.querySelector("#sheet-close").click(); });
  await sleep(300);
  // put the verse selection away too (the app never reloads over a selection)
  if (await p.evaluate(() => document.body.classList.contains("selecting"))) await p.evaluate(() => document.querySelector('.v[data-v="16"]').click());
  await sleep(300);
  ok("… note closed and nothing selected", await p.evaluate(() => document.querySelector("#sheet").hidden && !document.body.classList.contains("selecting")));

  // 5) going to the background with an update waiting: updated unseen
  await navigated(() => p.evaluate(() => __vis(true)));
  ok("background with an update waiting: updates unseen", (await ver()) === cur, await ver());
  await p.evaluate(() => __vis(false)); await sleep(800);
  ok("… and the 已更新 sheet says so when you come back", !!(await p.$(".wn-scrim")));
  await dismiss();

  // 6) coming back from the background: checks, puts it in right away, and keeps your place
  await p.click('[data-nav="pray"]'); await p.click('[data-topic="work"]'); await sleep(500);
  await p.click('.pr-v[data-k="1"]'); await sleep(500);
  await sleep(5500);
  await p.evaluate(() => __vis(true));
  publish();
  await navigated(() => p.evaluate(() => __vis(false))); await dismiss();
  ok("coming back to the app: new version right away", (await ver()) === cur, await ver());
  ok("… still on the same prayer passage (2 / 4)", (await p.textContent("#page-title")) === "2 / 4", await p.textContent("#page-title"));

  // The server still hands out the old copy of one file for a while: wait, never mix
  const css = path.join(D, "css/app.css"), oldCss = fs.readFileSync(css, "utf8");
  const had = cur;
  fs.writeFileSync(css, oldCss + "\n:root { --mixed: 1; }\n");
  publish();
  fs.writeFileSync(css, oldCss);
  await swUpdate().catch(() => {}); await sleep(8000);
  await p.goto("http://localhost:8771/"); await p.waitForSelector("#bottomnav"); await sleep(1000);
  const caches1 = await p.evaluate(() => caches.keys());
  ok("one file is still the old one: the phone stays on the version it has", (await ver()) === had && caches1.filter((k) => k.includes("shell")).length === 1, [await ver(), caches1]);
  fs.writeFileSync(css, oldCss + "\n:root { --mixed: 1; }\n");
  await sleep(6500); // (the check made when opening gives up)
  await swUpdate().catch(() => {}); await settled(); await sleep(1500);
  await p.goto("http://localhost:8771/"); await sleep(1500); await dismiss();
  ok("… once the server has them all: the new version, style and program together", (await ver()) === cur && (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--mixed").trim())) === "1", await ver());
  ok("the browser keeps no copies of its own", await p.evaluate(async () => (await fetch("js/app.js")).headers.get("cache-control")) === "no-cache");

  // 7) offline: still opens from the saved copy
  srv.kill(); await sleep(300);
  const t0 = Date.now();
  await p.goto("http://localhost:8771/").catch(() => {});
  await p.waitForSelector("#bottomnav", { timeout: 8000 }).catch(() => {});
  ok("offline: the app still opens from the saved copy", (await ver()) === cur, Date.now() - t0);
  ok("no JS errors", !errs.length, errs);
  await b.close(); fs.rmSync(D, { recursive: true, force: true });
  console.log(fails ? fails + " FAILED" : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });

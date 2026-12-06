// 祷告: topics of your own, adding passages from the Bible to any topic, and 小记
// (side notes, with 已蒙应允). Run: node test/pray-topics.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8776;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch();
  const errors = [];
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.clear();
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.tabs", JSON.stringify([{ b: 18, c: 121, v: 1 }]));
      localStorage.setItem("bible.history", JSON.stringify([{ b: 18, c: 121, v: 1, t: Date.now() - 60000 }]));
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    const shot = (name) => shots && p.screenshot({ path: path.join(shots, name) });
    const pray = () => p.evaluate(() => JSON.parse(localStorage.getItem("bible.pray") || "null"));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector('.v[data-v="2"] .zh .t');
    while (await p.$(".wn-ok")) { await p.click(".wn-ok"); await p.waitForTimeout(200); }

    // A topic of my own, from the 祷告 page
    await p.click('[data-nav="pray"]');
    await p.click("[data-newtopic]");
    await p.fill("#pr-new input", "为妈妈的健康");
    await p.press("#pr-new input", "Enter");
    await p.waitForSelector(".empty-state");
    check((await p.textContent("#page-title")) === "为妈妈的健康", "new topic opens, empty");
    let st = await pray();
    const myId = st.topics[0].id;

    // From the Bible: select 诗121:1-2 and add it to my topic and to 医治
    await p.click('[data-nav="bible"]');
    await p.waitForTimeout(300);
    if (!(await p.$('.v[data-v="2"]:visible'))) await p.click('[data-nav="bible"]');
    await p.evaluate(() => {
      const a = document.querySelector('.v[data-v="1"] .zh .t').firstChild, z = document.querySelector('.v[data-v="2"] .zh .t').firstChild;
      const r = document.createRange();
      r.setStart(a, 0); r.setEnd(z, 2);
      getSelection().removeAllRanges(); getSelection().addRange(r);
    });
    await p.waitForSelector("#actionbar:not([hidden])");
    await p.waitForTimeout(400);
    await shot("t1-actionbar.png");
    await p.click('#actionbar [data-act="pray"]');
    await p.waitForSelector(`#pp-list [data-pt="${myId}"]`);
    await p.click(`#pp-list [data-pt="${myId}"]`);
    await p.click('#pp-list [data-pt="healing"]');
    await p.waitForTimeout(200);
    await shot("t2-picker.png");
    await p.click("#pp-done");
    st = await pray();
    check(st.topics[0].items.join() === "18.121.1-2" && st.extra.healing.join() === "18.121.1-2", "诗121:1-2 added to my topic and to 医治");

    // My topic: add another by typing, write a side note, mark it answered
    await p.click('[data-nav="pray"]');
    await p.click(`[data-topic="${myId}"]`);
    await p.waitForSelector(".pr-v .t");
    await p.fill("#pr-ref", "雅5:15");
    await p.press("#pr-ref", "Enter");
    await p.waitForSelector('.pr-v[data-k="1"] .t');
    await p.click('.pr-v[data-k="0"] [data-sn-edit]');
    await p.fill('.pr-v[data-k="0"] .pr-sn textarea', "妈妈下星期三动手术，求主保守医生的手。");
    await shot("t3-sidenote-edit.png");
    await p.click('.pr-v[data-k="0"] [data-sn-save]');
    st = await pray();
    const key = `${myId}|18.121.1-2`;
    check(st.notes[key]?.text.startsWith("妈妈下星期三"), "side note saved");
    check(!st.notes[key].done, "not answered yet");
    // Leaving the box also saves
    await p.click('.pr-v[data-k="1"] [data-sn-edit]');
    await p.fill('.pr-v[data-k="1"] .pr-sn textarea', "每天早上为她读这节");
    await p.click("#page-title");
    await p.waitForTimeout(100);
    st = await pray();
    check(st.notes[`${myId}|58.5.15`]?.text === "每天早上为她读这节", "leaving the box keeps the note");
    // Answered
    await p.click('.pr-v[data-k="0"] [data-sn-edit]');
    await p.check('.pr-v[data-k="0"] .pr-sn input[type=checkbox]');
    await p.click('.pr-v[data-k="0"] [data-sn-save]');
    st = await pray();
    check(st.notes[key].done > 0, "marked 已蒙应允");
    check(await p.$('.pr-v[data-k="0"] .pr-sn-box.done'), "the card shows it");
    await p.evaluate(() => window.scrollTo(0, 0));
    await shot("t4-topic.png");

    // Drag the second passage above the first, with a finger held on the handle as on a phone
    const h = await p.$$("#pr-mine .drag");
    const b1 = await h[1].boundingBox(), b0 = await h[0].boundingBox();
    // (Chromium has no iOS long-press selection, so check what stops it there.)
    const guard = await p.evaluate(() => {
      const d = document.querySelector("#pr-mine .drag");
      const ev = new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [] });
      d.dispatchEvent(ev);
      const cs = getComputedStyle(d);
      return ev.defaultPrevented && cs.webkitUserSelect === "none" && cs.touchAction === "none";
    });
    check(guard, "the handle cancels iOS touch selection (touchstart, user-select, touch-action)");
    const cdp = await ctx.newCDPSession(p);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const x = b1.x + b1.width / 2;
    const y = b1.y + b1.height / 2;
    await touch("touchStart", x, y);
    await p.waitForTimeout(700); // held, as a long press
    check(!(await p.evaluate(() => String(getSelection()))), "holding the handle selects no text");
    const to = b0.y - 10;
    for (let i = 1; i <= 12; i++) await touch("touchMove", x, y + ((to - y) * i) / 12);
    await touch("touchEnd");
    await p.waitForTimeout(300);
    check(!(await p.evaluate(() => String(getSelection()))) && !(await p.isVisible("#actionbar")), "no text selected after the drag");
    st = await pray();
    check(st.topics[0].items.join() === "58.5.15,18.121.1-2", "dragging reorders: " + st.topics[0].items.join());

    // Focus mode shows the side note under the passage and can edit it
    await p.click('.pr-v[data-k="1"] .pr-z');
    await p.waitForSelector("#pr-text .t");
    check((await p.textContent(".pr-sn-focus")).includes("妈妈下星期三"), "focus mode shows the side note");
    await p.waitForTimeout(300);
    await shot("t5-focus.png");

    // A built-in topic: the added passage comes last, marked, and can be removed
    await p.click('[data-nav="pray"]');
    await p.click('[data-topic="healing"]');
    await p.waitForSelector("#pr-mine .pr-v");
    check((await p.textContent("#pr-mine .pr-tag")) === "我加的 · 今天", "医治 shows the added passage with 我加的");
    check((await p.$$("#pr-list .pr-rm")).length === 0, "built-in passages can't be removed");
    await p.click("#pr-mine [data-rm]");
    await p.waitForTimeout(200);
    st = await pray();
    check(!st.extra.healing.length && !(await p.$("#pr-mine .pr-v")), "removed from 医治");

    // 我的 → 笔记 lists side notes; tap opens the passage
    await p.click('[data-nav="me"]');
    await p.click('#lib-seg [data-tab="notes"]');
    await p.waitForSelector("[data-pray]");
    await shot("t6-notes.png");
    check((await p.textContent("#lib-list")).includes("已蒙应允"), "notes list shows side notes with 已蒙应允");
    await p.click(`[data-pray^="${myId}|-1|18.121.1-2"]`);
    await p.waitForSelector("#pr-text .t");
    check((await p.textContent("#page-title")) === "2 / 2", "tapping a side note opens its passage");

    // The 祷告 page lists my topic; rename and delete it
    await p.click('[data-nav="pray"]');
    await p.waitForTimeout(200);
    await shot("t7-pray.png");
    await p.click(`[data-topic="${myId}"]`);
    await p.click("#topic-more");
    await p.fill(".sheet .fav-form input", "为妈妈");
    await p.press(".sheet .fav-form input", "Enter");
    await p.waitForTimeout(200);
    check((await p.textContent("#page-title")) === "为妈妈", "renamed");
    await p.click("#topic-more");
    await p.click("[data-del-topic]");
    await p.waitForTimeout(200);
    st = await pray();
    check(!st.topics.length && !Object.keys(st.notes).length, "deleted with its side notes");
    check(!errors.length, "no JS errors " + JSON.stringify(errors));
  } finally {
    await b.close();
    srv.kill();
  }
  console.log(failed ? `${failed} FAILED` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
})();

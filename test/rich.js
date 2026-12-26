// The testimony editor: format buttons, Enter and Backspace, undo, paste and tidy.
// Run: node test/rich.js [shots-dir]
const { chromium, devices } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 8787;
const root = path.join(__dirname, "..");
const shots = process.argv[2];
let failed = 0;
const check = (ok, msg, got) => { console.log((ok ? "ok   " : "FAIL ") + msg + (ok || got === undefined ? "" : " -> " + JSON.stringify(got))); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// As copied from a PDF: a line break at the end of every line
const PDF = `For many years I thought I had to carry everything on my own. I
worked hard, and I believed that if I planned well enough, nothing
could go wrong. But over time,
I found out that many things were beyond my control, and that they
were not in my hands at all.


Then one winter my father was taken to hospital and I met many of the people we love.
Death does not wait until we are old. I sat in the corridor all night
and could not find any words to pray.

Thank you`;

(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await wait(700);
  const b = await chromium.launch();
  const errors = [];
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", permissions: ["clipboard-read", "clipboard-write"] });
    await ctx.addInitScript((PDF) => {
      navigator.share = async (d) => { window.__shared = d; };
      if (sessionStorage.s) return;
      sessionStorage.s = 1;
      localStorage.setItem("bible.settings", JSON.stringify({ onboarded: true, ui: "zhs", zh: "cuv", en: "niv", listen: false, libTab: "testi" }));
      localStorage.setItem("bible.seenVersion", "9.9.9");
      localStorage.setItem("bible.testi", JSON.stringify({ old: { title: "Old", text: PDF, day: "2020-01-01", refs: [], t: 1 } }));
    }, PDF);
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForSelector(".v");
    await wait(2300);
    const shot = async (n) => shots && (await wait(300), await p.screenshot({ path: path.join(shots, n) }));
    const html = () => p.evaluate(() => document.querySelector("#tt-text").innerHTML);
    const words = async () => { await wait(560); return p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem("bible.testi"))).find(([k]) => k !== "old")?.[1].text ?? ""); };
    const fmt = (f) => p.click(`[data-fmt="${f}"]`);
    const type = (s) => p.keyboard.type(s);
    const key = (k) => p.keyboard.press(k);
    const has = async (want, msg) => { const got = await words(); check(got === want, msg, got); };
    const paste = (s) => p.evaluate((s) => {
      const d = new DataTransfer();
      d.setData("text/plain", s);
      document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
    }, s);
    const fresh = async () => { await p.click('[data-nav="me"]'); await p.evaluate(() => 0); await p.click("[data-new]"); };
    const wipe = async () => { await key("Control+A"); await key("Backspace"); await key("Backspace"); };
    await p.click('[data-nav="me"]');
    await fresh();

    // ---- Buttons ----
    check(await p.isVisible('[data-fmt="bold"]') && (await p.$$("[data-fmt]")).length === 8, "8 buttons while writing");
    await fmt("h");
    await type("信主前");
    check((await p.getAttribute('[data-fmt="h"]', "aria-pressed")) === "true", "小标题 is lit");
    await key("Enter");
    await type("我");
    await fmt("bold");
    await type("一直");
    await fmt("bold");
    await type("靠自己");
    await has("## 信主前\n\n我**一直**靠自己", "heading, then a paragraph with bold");
    await key("Enter");
    await fmt("list");
    await type("一");
    await key("Enter");
    await type("二");
    await key("Enter");
    await key("Enter");
    await fmt("underline");
    await type("后来");
    await fmt("underline");
    await key("Enter");
    await fmt("quote");
    await type("你与我同在");
    await key("Enter");
    await key("Enter");
    await type("完");
    const all = "## 信主前\n\n我**一直**靠自己\n\n- 一\n- 二\n\n__后来__\n\n> 你与我同在\n\n完";
    await has(all, "list, underline and quote; Enter on an empty line ends a list or quote");
    check((await p.evaluate(() => document.activeElement.id)) === "tt-text", "the buttons leave the cursor in the words");

    // ---- Undo / redo ----
    const steps = [];
    for (let i = 0; i < 40 && !(await p.isDisabled('[data-fmt="undo"]')); i++) { await fmt("undo"); steps.push(1); }
    check((await p.evaluate(() => document.querySelector("#tt-text").textContent)) === "" && steps.length > 5, "撤销 step by step to the start", steps.length);
    for (let i = 0; i < 40 && !(await p.isDisabled('[data-fmt="redo"]')); i++) await fmt("redo");
    await has(all, "重做 brings all of it back");
    await key("Control+z");
    check((await words()) !== all, "Ctrl+Z too");
    await key("Control+Shift+z");
    await has(all, "and Ctrl+Shift+Z");

    // ---- Read, edit again, share ----
    await p.click("#tt-done");
    check((await p.innerHTML(".tt-b")) === "<h3>信主前</h3><p>我<b>一直</b>靠自己</p><ul><li>一</li><li>二</li></ul><p><u>后来</u></p><blockquote>你与我同在</blockquote><p>完</p>", "it reads as it was written", await p.innerHTML(".tt-b"));
    await p.click("#tt-share");
    const sh = await p.evaluate(() => window.__shared.text);
    check(sh === "*信主前*\n\n我*一直*靠自己\n\n- 一\n- 二\n\n后来\n\n> 你与我同在\n\n完", "shared with WhatsApp's marks", sh);
    await p.click("#page-back");
    check((await p.textContent(".tt-card .tt-ct")) === "信主前" && !/[*_#]/.test(await p.textContent(".tt-card")), "no marks in the list", await p.textContent(".tt-card"));
    await p.click(".tt-card");
    await p.click("#tt-edit");
    await wait(600);
    await has(all, "opening it changes nothing");

    // ---- Blocks ----
    await p.click("#tt-text ul li:nth-child(2)");
    await key("Home");
    await key("Backspace");
    await has(all.replace("- 一\n- 二", "- 一\n\n二"), "Backspace at the start of a list line makes it plain");
    await fmt("undo");
    await key("Control+A");
    await fmt("list");
    check((await p.$$("#tt-text > ul > li")).length === 7 && (await p.$$("#tt-text > *")).length === 1, "several paragraphs become one list", await html());
    await fmt("list");
    check((await p.$$("#tt-text > p")).length === 7, "and back", await html());
    await wipe();
    await has("", "everything deleted (not kept)");
    check(await p.evaluate(() => document.querySelector("#tt-text").matches(".blank")), "the hint is shown again");
    await type("只有*星号*和_底线_ <b>");
    await has("只有*星号*和_底线_ <b>", "ordinary signs stay as they are");
    await p.click("#tt-done");
    check((await p.textContent(".tt-b")) === "只有*星号*和_底线_ <b>", "and are shown as typed");
    await p.click("#tt-edit");

    // ---- Paste ----
    await p.click("#tt-text");
    await wipe();
    await paste(PDF);
    const TIDY = "For many years I thought I had to carry everything on my own. I worked hard, and I believed that if I planned well enough, nothing could go wrong. But over time, I found out that many things were beyond my control, and that they were not in my hands at all.\n\nThen one winter my father was taken to hospital and I met many of the people we love. Death does not wait until we are old. I sat in the corridor all night and could not find any words to pray.\n\nThank you";
    await has(TIDY, "pasted text with broken lines becomes whole paragraphs");
    check((await p.textContent("#toast")).includes("已整理段落"), "and it says so");
    await p.click("#toast button");
    const raw = await words();
    check(raw.includes("everything on my own. I\nworked") && !raw.includes("on my own. I worked"), "撤销: exactly as copied", raw);
    await fmt("tidy");
    await has(TIDY, "整理段落 does the same");
    await fmt("tidy");
    check((await p.textContent("#toast")).includes("已经很整齐"), "a second time: nothing to do");
    await wipe();
    await type("前后");
    await key("ArrowLeft");
    await paste("中间");
    await has("前中间后", "a few words go in at the cursor");
    await type("！");
    await has("前中间！后", "with the cursor after them");
    await paste("\n一段\n\n二段");
    await has("前中间！\n一段\n\n二段后", "paragraphs go in at the cursor", await words());
    await wipe();
    await paste("Amazing grace how sweet the sound\nThat saved a wretch like me\nI once was lost but now am found\nWas blind but now I see");
    check((await words()).split("\n").length === 4, "lines of a song stay lines", await words());

    // ---- The old one ----
    await p.click('[data-nav="me"]');
    await p.click('[data-testi="old"]');
    await shot("r1-old.png");
    await p.click("#tt-edit");
    await p.click("#tt-text");
    await fmt("tidy");
    await wait(600);
    check(await p.isVisible("#toast button"), "with 撤销");
    await p.click('[data-nav="me"]');
    check(!(await p.isVisible("#toast")), "leaving takes the message away");
    await p.click('[data-testi="old"]');
    await p.click("#tt-edit");
    await p.click("#tt-text");
    check((await p.evaluate(() => JSON.parse(localStorage.getItem("bible.testi")).old.text)) === TIDY, "整理段落 puts right one written before");
    // ---- The keyboard is up (iPhone: only the visual viewport gets smaller) ----
    await p.evaluate(() => {
      const h = visualViewport.height - 320;
      Object.defineProperty(visualViewport, "height", { get: () => h, configurable: true });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    const gap = await p.evaluate(() => [document.querySelector("#tt-bar").getBoundingClientRect().bottom, visualViewport.offsetTop + visualViewport.height, getSelection().getRangeAt(0).getBoundingClientRect().bottom, document.querySelector("#tt-bar").getBoundingClientRect().top]);
    check(Math.abs(gap[0] - gap[1]) < 2, "the buttons sit right on top of the keyboard", gap);
    check(gap[2] <= gap[3], "the line being written is above them", gap);
    await fmt("tidy");
    const tb = await p.evaluate(() => [document.querySelector("#toast").getBoundingClientRect().bottom, document.querySelector("#tt-bar").getBoundingClientRect().top]);
    check(tb[0] < tb[1], "messages show above the buttons, not behind the keyboard", tb);
    await key("Control+Home");
    await fmt("h");
    await key("Enter");
    await key("ArrowUp");
    await shot("r2-write.png");
    await p.click("#tt-done");
    check((await p.evaluate(() => document.querySelector("#toast").style.bottom)) === "", "later messages are back in their usual place");
    await shot("r3-read.png");
    // Underline inside bold: one bold stretch in the stored text, and it reads back the same
    const nested = await p.evaluate(async () => {
      const { richEditor, toHTML } = await import("./js/rich.js");
      const el = document.createElement("div");
      el.contentEditable = "true";
      document.body.append(el);
      let got = null;
      const ed = richEditor(el, { onChange: (s) => (got = s), onState() {}, onTidied() {} });
      const read = (html) => { el.innerHTML = html; el.dispatchEvent(new InputEvent("input", { inputType: "insertText", bubbles: true })); return got; };
      const out = [read("<p>I had to <b>carry <u>everything</u> on</b> my own</p>"), read("<p><u>all <b>of</b> it</u></p>"), read("<h3>Head <b>bold</b></h3>")];
      ed.load(out[0]);
      const back = read(el.innerHTML);
      el.remove();
      return [...out, back, toHTML(out[0])];
    });
    check(nested[0] === "I had to **carry __everything__ on** my own" && nested[3] === nested[0] && nested[4] === "<p>I had to <b>carry <u>everything</u> on</b> my own</p>", "underline inside bold is kept as one bold stretch", nested);
    check(nested[1] === "__all __**__of__**__ it__" && nested[2] === "## Head bold", "bold inside underline, and a heading stays plain", nested);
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

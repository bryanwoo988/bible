// The words of a testimony: headings, bold, underline, lists and quotes.
// They are kept as plain text with a few marks, so they sync, back up and search like
// any text:  "## heading"  "- list"  "> quote"  "**bold**"  "__underline__".
// Paragraphs are separated by an empty line; a single line break stays a line break.

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/__(.+?)__/g, "<u>$1</u>");
const MARK = /^(## |- |> )/;
const TAG = { "## ": "h3", "- ": "li", "> ": "blockquote" };
const SIGN = { H3: "## ", LI: "- ", BLOCKQUOTE: "> ", P: "" };

/** Text with marks -> [{ tag, lines }] */
function blocks(text) {
  const out = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split("\n\n")) {
    let last = null;
    for (const line of chunk.split("\n")) {
      const m = line.match(MARK)?.[0];
      const tag = m ? TAG[m] : "p";
      const s = m ? line.slice(m.length) : line;
      // Lines of one paragraph or quote stay together; each heading and list line is its own.
      if (last?.tag === tag && (tag === "p" || tag === "blockquote")) last.lines.push(s);
      else out.push((last = { tag, lines: [s] }));
    }
  }
  return out;
}

export function toHTML(text) {
  let html = "", inList = false;
  for (const { tag, lines } of blocks(text)) {
    if ((tag === "li") !== inList) html += (inList = !inList) ? "<ul>" : "</ul>";
    html += `<${tag}>${lines.map(inline).join("<br>") || "<br>"}</${tag}>`;
  }
  return html + (inList ? "</ul>" : "");
}

/** Without the marks: for the list, search and titles. */
export const plain = (text) => text.split("\n").map((l) => l.replace(/^(## |> )/, "").replace(/^- /, "• ")).join("\n")
  .replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");

/** As WhatsApp writes it: *bold*, headings bold, "- " lists and "> " quotes; no underline. */
export const forChat = (text) => text.split("\n").map((l) => {
  const h = l.startsWith("## ");
  const s = (h ? l.slice(3) : l).replace(/__(.+?)__/g, "$1");
  if (h) return s.trim() ? `*${s.replace(/\*\*/g, "").trim()}*` : "";
  return s.replace(/\*\*(\s*)(.+?)(\s*)\*\*/g, "$1*$2*$3");
}).join("\n");

/* ---------- 整理段落 ---------- */
const CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const width = (s) => [...s].reduce((n, c) => n + (CJK.test(c) ? 2 : 1), 0);
const bare = (s) => s.replace(/\*\*|__/g, "");

/**
 * Text copied from an e-mail, a PDF or Word often has a line break at the end of every
 * line; on a phone each line then breaks twice. Join the lines that were only broken
 * because the next word did not fit, and keep the breaks that someone meant.
 */
export function tidy(text) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n").map((l) => l.trimEnd());
  const w = lines.map((l) => width(bare(l)));
  const max = Math.max(0, ...w);
  const maybe = []; // short, but the sentence is not over
  const breaks = []; // line i was broken only for want of room
  let midway = 0;
  if (max >= 30 && max <= 110) {
    for (let i = 0; i < lines.length - 1; i++) {
      const a = bare(lines[i]), b = bare(lines[i + 1]).trimStart();
      if (!a.trim() || !b || MARK.test(lines[i + 1]) || /^## /.test(lines[i]) || /^\s*(?:[•·*–-]|\d+[.)、])\s*/.test(b)) continue;
      const next = CJK.test(b[0]) ? b.slice(0, 1) : b.split(/\s/)[0];
      // (Printed letters differ in width, so "did not fit" is a guess with some slack.)
      const runsOn = /^\p{Ll}/u.test(b) ? !/[.!?:;]$/.test(a) : CJK.test(b[0]) && !/[。！？；：，、…”」』）.!?]$/.test(a);
      if (w[i] + width(next) + 1 <= max * (runsOn ? 0.7 : 0.82)) {
        if (w[i] > max * 0.35 && !/[.!?:;。！？：；]["”」』）)]?$/.test(a)) maybe.push(i);
        continue;
      }
      breaks.push(i);
      if (runsOn) midway++;
    }
  }
  // Only when sentences really run on from line to line: verses of a song do not.
  const join = midway && midway * 4 >= breaks.length ? new Set(midway > 1 ? [...breaks, ...maybe] : breaks) : new Set();
  let out = "";
  lines.forEach((l, i) => {
    if (!join.has(i - 1)) return void (out += (i ? "\n" : "") + l);
    const s = l.trimStart();
    out += (CJK.test(out.at(-1)) && CJK.test(s[0])) || /[a-z]-$/.test(out) ? s : " " + s;
  });
  // Very long lines: each is a whole paragraph (Word)
  if (max > 110) out = out.replace(/([.!?。！？”"])\n(?=[^\n])(?!- |> |## )/g, "$1\n\n");
  return out.replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
}

/* ---------- The editor ---------- */

/** Make el (a contenteditable box) an editor. onChange gets the text; onState what is on at the cursor. */
export function richEditor(el, { onChange, onState, onTidied }) {
  let undo = [], redo = [], now = null, composing = false, typing = 0;
  const TOP = /^(P|H3|BLOCKQUOTE|UL)$/;
  const make = (tag, ...kids) => {
    const x = document.createElement(tag);
    x.append(...kids);
    if (!x.childNodes.length) x.append(document.createElement("br"));
    return x;
  };

  /* Where the cursor is, as child numbers, so it can be put back after a redraw */
  const pathOf = (node, off) => {
    const p = [off];
    for (; node && node !== el; node = node.parentNode) p.unshift([...node.parentNode.childNodes].indexOf(node));
    return node ? p : null;
  };
  const at = (path) => {
    let n = el;
    for (const i of path.slice(0, -1)) n = n.childNodes[i] || n;
    return [n, Math.min(path.at(-1), n.nodeType === 3 ? n.length : n.childNodes.length)];
  };
  const sel = () => {
    const s = getSelection();
    return s.rangeCount && el.contains(s.anchorNode) && el.contains(s.focusNode) ? s : null;
  };
  const shot = () => {
    const s = sel();
    return { html: el.innerHTML, a: s && pathOf(s.anchorNode, s.anchorOffset), f: s && pathOf(s.focusNode, s.focusOffset) };
  };
  const show = (x) => {
    el.innerHTML = x.html;
    if (x.a && x.f) getSelection().setBaseAndExtent(...at(x.a), ...at(x.f));
  };
  const caret = (node, off = 0) => getSelection().collapse(node, off);
  const caretAtEnd = (node) => {
    const r = document.createRange();
    r.selectNodeContents(node);
    if (node.lastChild?.nodeName === "BR") r.setEndBefore(node.lastChild);
    r.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  };

  /* Text out of the box */
  const runs = (node, b, u, out) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) {
        // Words are never on two lines inside one text; a line break is a <br>
        const s = n.data.replace(/\n/g, " ").replace(/\u00a0/g, " ").replace(/\u200b/g, "");
        const last = out.at(-1);
        if (last && last.b === b && last.u === u && !last.br) last.s += s;
        else if (s) out.push({ s, b, u });
      } else if (n.nodeName === "BR") out.push({ br: true, s: "\n" });
      else runs(n, b || /^(B|STRONG)$/.test(n.nodeName), u || n.nodeName === "U", out);
    }
    return out;
  };
  const lineText = (x) => {
    const out = runs(x, false, false, []);
    if (out.at(-1)?.br) out.pop(); // the <br> that keeps an empty line open
    const bold = (r) => r.b && x.nodeName !== "H3"; // (a heading is bold already)
    const under = (r) => (r.u && r.s.trim() ? `__${r.s}__` : r.s);
    let s = "";
    for (let i = 0; i < out.length; ) {
      if (out[i].br || !bold(out[i])) { s += out[i].br ? out[i].s : under(out[i]); i++; continue; }
      // Bold words next to each other are one bold stretch, whatever is underlined inside
      let inner = "";
      for (; i < out.length && !out[i].br && bold(out[i]); i++) inner += under(out[i]);
      s += inner.trim() ? `**${inner}**` : inner;
    }
    return s;
  };
  const flat = () => [...el.children].flatMap((x) => (x.nodeName === "UL" ? [...x.children] : [x]));
  const text = () => {
    let out = "", last = null;
    for (const x of flat()) {
      const sign = SIGN[x.nodeName] ?? "";
      const s = lineText(x).split("\n").map((l) => sign + l).join("\n");
      out += (last === null ? "" : last === "LI" && x.nodeName === "LI" ? "\n" : "\n\n") + s;
      last = x.nodeName;
    }
    return /^(\s|## |- |> )*$/.test(out) ? "" : out;
  };

  /** Browsers leave other boxes and styles behind now and then: back to p, h3, quote and list. */
  const clean = () => {
    const ok = [...el.childNodes].every((n) => TOP.test(n.nodeName) && (n.nodeName !== "UL" ? !n.querySelector("p,div,ul,ol,li,h3,blockquote") : n.children.length && [...n.childNodes].every((l) => l.nodeName === "LI" && !l.querySelector("p,div,ul,ol,li,h3,blockquote"))));
    for (const x of el.querySelectorAll("[style]")) x.removeAttribute("style");
    if (ok && el.firstChild) return;
    const s = sel();
    const keep = s && [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset];
    const out = [];
    let open = null; // a paragraph for loose words
    const BLOCK = /^(P|DIV|H[1-6]|BLOCKQUOTE|LI|UL|OL)$/;
    const walk = (node, tag) => {
      for (const n of [...node.childNodes]) {
        if (BLOCK.test(n.nodeName)) {
          open = null;
          const t = n.nodeName === "LI" ? "li" : /^H/.test(n.nodeName) ? "h3" : n.nodeName === "BLOCKQUOTE" ? "blockquote" : tag;
          if (n.querySelector("p,div,ul,ol,li,h1,h2,h3,h4,h5,h6,blockquote") || /^(UL|OL)$/.test(n.nodeName)) walk(n, t);
          else out.push([t, n]);
          open = null;
        } else {
          if (!open) out.push([tag, (open = document.createElement("p"))]);
          open.append(n);
        }
      }
    };
    walk(el, "p");
    build(out.length ? out : [["p", make("p")]], keep);
  };
  /** Lay the blocks out again as the given tags, with the cursor on the same words. */
  const build = (list, keep) => {
    const moved = new Map();
    const kids = [];
    for (const [tag, x] of list) {
      let y = x;
      if (x.nodeName.toLowerCase() !== tag) {
        y = make(tag, ...x.childNodes);
        moved.set(x, y);
      }
      if (tag !== "li") kids.push(y);
      else {
        if (kids.at(-1)?.nodeName !== "UL") kids.push(document.createElement("ul"));
        kids.at(-1).append(y);
      }
    }
    el.replaceChildren(...kids);
    if (!keep) return;
    const [an, ao, fn, fo] = keep;
    const to = (n) => { n = moved.get(n) || n; return el.contains(n) && n !== el ? n : null; };
    const a = to(an), f = to(fn);
    if (a && f) getSelection().setBaseAndExtent(a, Math.min(ao, a.length ?? a.childNodes.length), f, Math.min(fo, f.length ?? f.childNodes.length));
    else caretAtEnd(flat().at(-1));
  };

  const blockAt = (n) => {
    if (n === el) n = el.childNodes[Math.min(getSelection().anchorOffset, el.childNodes.length - 1)] || el;
    if (n.nodeName === "UL") n = n.firstElementChild;
    return n && flat().find((x) => x.contains(n));
  };
  const picked = () => {
    const s = sel();
    if (!s) return [];
    const r = s.getRangeAt(0);
    const all = flat();
    const a = all.indexOf(blockAt(r.startContainer));
    const z = r.collapsed ? a : all.findLastIndex((x) => r.intersectsNode(x));
    return all.slice(Math.max(0, a), z + 1);
  };
  const setBlocks = (tag, some = picked()) => {
    if (!some.length) return;
    const s = sel();
    const to = some.every((x) => x.nodeName.toLowerCase() === tag) ? "p" : tag;
    build(flat().map((x) => [some.includes(x) ? to : x.nodeName.toLowerCase(), x]), s && [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset]);
  };

  /* Undo: whole states; typing without a pause is one step */
  const record = (kind = "") => {
    const t = Date.now();
    if (now && now.html !== el.innerHTML) {
      if (kind !== "typing" || !typing || t - typing > 1200) undo.push(now);
      if (undo.length > 100) undo.shift();
      redo = [];
    }
    typing = kind === "typing" ? t : 0;
    now = shot();
  };
  const changed = (kind) => {
    record(kind);
    const s = text();
    el.classList.toggle("blank", !s && el.children.length === 1 && el.firstChild.nodeName === "P");
    onChange?.(s);
    state();
  };
  const step = (from, to) => {
    if (!from.length) return;
    to.push(shot());
    now = from.pop();
    show(now);
    typing = 0;
    const s = text();
    el.classList.toggle("blank", !s && el.children.length === 1);
    onChange?.(s);
    state();
  };
  const state = () => {
    const s = sel();
    const x = s && blockAt(s.anchorNode);
    const on = (c) => { try { return !!s && document.queryCommandState(c); } catch { return false; } };
    onState?.({ h: x?.nodeName === "H3", list: x?.nodeName === "LI", quote: x?.nodeName === "BLOCKQUOTE",
      bold: x?.nodeName !== "H3" && on("bold"), underline: on("underline"), undo: !!undo.length, redo: !!redo.length });
  };

  /** Split the cursor's block in two; the cursor goes to the start of the second. */
  const split = (tag) => {
    const s = sel();
    const r = s.getRangeAt(0);
    if (!r.collapsed) {
      document.execCommand("delete");
      clean();
    }
    const x = blockAt(sel().anchorNode);
    const r2 = getSelection().getRangeAt(0).cloneRange();
    if (x.contains(r2.startContainer)) r2.setEnd(x, x.childNodes.length);
    else r2.selectNodeContents(x);
    const y = document.createElement(tag || x.nodeName);
    y.append(r2.extractContents());
    for (const z of [x, y]) if (!z.textContent && !z.querySelector("br")) z.replaceChildren(document.createElement("br"));
    const list = flat().flatMap((z) => (z === x ? [[x.nodeName.toLowerCase(), x], [y.nodeName.toLowerCase(), y]] : [[z.nodeName.toLowerCase(), z]]));
    build(list);
    caret(y, 0);
    return [x, y];
  };
  const insert = (s) => {
    const box = document.createElement("div");
    box.innerHTML = toHTML(s);
    const fresh = [...box.children].flatMap((x) => (x.nodeName === "UL" ? [...x.children] : [x]));
    const empty = (x) => !x.textContent.trim() && !x.querySelector("br + br");
    const [x, y] = split();
    // One paragraph joins the words around it; more become their own
    const first = fresh[0];
    let list = flat();
    if (first.nodeName === "P" && !empty(x)) {
      if (x.lastChild?.nodeName === "BR") x.lastChild.remove();
      x.append(...first.childNodes);
      fresh.shift();
    }
    const end = fresh.at(-1) || x;
    let mark = null;
    if (!empty(y) && /^(P|LI)$/.test(end.nodeName)) {
      mark = end.lastChild;
      end.append(...y.childNodes);
    }
    list = list.flatMap((z) => (z === x ? [...(empty(x) && fresh.length ? [] : [x]), ...fresh] : z === y && (empty(y) || !y.childNodes.length) ? [] : [z]));
    build(list.map((z) => [z.nodeName.toLowerCase(), z]));
    if (mark?.parentNode) caret(mark, mark.nodeType === 3 ? mark.length : mark.childNodes.length);
    else caretAtEnd(end);
  };

  const run = (what) => {
    if (!sel()) { el.focus(); if (!sel()) caretAtEnd(flat().at(-1)); }
    if (what === "undo") return step(undo, redo);
    if (what === "redo") return step(redo, undo);
    record();
    if (what === "bold" || what === "underline") {
      if (what === "bold" && blockAt(sel().anchorNode)?.nodeName === "H3") return; // already bold
      document.execCommand("styleWithCSS", false, false);
      document.execCommand(what);
      return changed();
    }
    if (what === "tidy") {
      const before = text(), after = tidy(before);
      if (before === after) return onTidied?.(false);
      const s = sel(), r = document.createRange();
      r.setStart(el, 0);
      r.setEnd(s.focusNode, s.focusOffset);
      let left = r.toString().replace(/\s/g, "").length; // letters before the cursor: it stays after the same one
      el.innerHTML = toHTML(after);
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n, off = -1;
      while (off < 0 && (n = walk.nextNode())) {
        for (let i = 0; i <= n.length; i++) {
          if (!left) { off = i; break; }
          if (i < n.length && /\S/.test(n.data[i])) left--;
        }
      }
      off < 0 ? caretAtEnd(flat().at(-1)) : caret(n, off);
      changed();
      return onTidied?.(true);
    }
    setBlocks({ h: "h3", list: "li", quote: "blockquote" }[what]);
    changed();
  };

  el.addEventListener("beforeinput", (e) => {
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      e.preventDefault();
      return run(e.inputType === "historyUndo" ? "undo" : "redo");
    }
    if (/^format(?!Bold|Underline)/.test(e.inputType) || e.inputType === "insertFromDrop") return e.preventDefault();
    const s = sel();
    if (!s || composing) return;
    const x = blockAt(s.anchorNode);
    if (!x) return;
    const atStart = () => {
      const r = s.getRangeAt(0).cloneRange();
      if (!r.collapsed) return false;
      r.setStart(x, 0);
      return !r.toString() && !r.cloneContents().querySelector("br");
    };
    if (e.inputType === "insertParagraph") {
      // (After bold or underlined words the browser would carry them on into the new paragraph.)
      if (x.nodeName === "P" && !x.querySelector("b,strong,u")) return;
      e.preventDefault();
      if (!x.textContent) setBlocks("p", [x]); // Enter on an empty list or quote line ends it
      else split(x.nodeName === "H3" ? "p" : undefined);
      changed();
    } else if (e.inputType === "deleteContentBackward" && x.nodeName !== "P" && atStart()) {
      e.preventDefault();
      setBlocks("p", [x]);
      changed();
    }
  });
  el.addEventListener("compositionstart", () => (composing = true));
  el.addEventListener("compositionend", () => { composing = false; clean(); changed("typing"); });
  el.addEventListener("input", (e) => {
    if (composing || e.isComposing) return onChange?.(text());
    clean();
    changed(/^(insertText|delete|insertComp)/.test(e.inputType) ? "typing" : "");
  });
  el.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "z" || k === "y") {
      e.preventDefault();
      run(k === "y" || e.shiftKey ? "redo" : "undo");
    }
  });
  el.addEventListener("paste", (e) => {
    e.preventDefault();
    const raw = (e.clipboardData?.getData("text/plain") || "").replace(/\r\n?/g, "\n");
    if (!raw || !sel()) return;
    record();
    const start = shot();
    insert(raw);
    const neat = tidy(raw);
    if (neat && neat !== raw.replace(/^\n+|\n+$/g, "")) {
      record(); // 撤销 goes back to the words exactly as they were copied
      show(start);
      insert(neat);
      changed();
      return onTidied?.(true);
    }
    changed();
  });

  document.execCommand("defaultParagraphSeparator", false, "p");
  const load = (s) => {
    el.innerHTML = toHTML(s);
    el.classList.toggle("blank", !s);
    undo = [];
    redo = [];
    now = shot();
    state();
  };
  return { load, run, state, focus: () => { el.focus(); caretAtEnd(flat().at(-1)); } };
}

import { BOOKS, parseRef, toTrad } from "./books.js";
import { t, applyI18n, setUiLang, uiLang, isEn, intros, UI_LANGS, LOCALE } from "./i18n.js";
import { state, persist, vkey, parseKey, recordHistory, recordPrayer, exportBackup, importBackup, COLORS, itemKey, parseItem, isSaved, newFolderId, newTopicId } from "./store.js";
import {
  BUILTIN, allVersions, hasVersion, versionMeta, getChapter, getBook, loadImported,
  prefetchVersion, importVersion, removeVersion, guessMeta,
} from "./versions.js";
import { RELEASES, APP_VERSION } from "./releases.js";
import { PRAY_SECTIONS, PRAY_TOPICS, CREED } from "./prayers.js";
import { searchTerms, termsRegex, highlightHTML, highlightDOM, searchVersion, hasCjk } from "./search.js";
import { toHTML, plain, forChat, richEditor } from "./rich.js";
import { initSync, connect, loadFirebase, signIn, signOut, syncNow, account, syncState, lastSync, syncError } from "./sync.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const APP_URL = "https://bryanwoo988.github.io/bible/";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const ICON = {
  note: '<svg viewBox="0 0 24 24"><path d="M4 20h4l10-10-4-4L4 16z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>',
  inbox: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  drag: '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 12h14M5 16h14"/></svg>',
  sort: '<svg viewBox="0 0 24 24"><path d="M7 4v16m-3-3 3 3 3-3M17 20V4m-3 3 3-3 3 3"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5C7 16.5 3.5 13.3 3.5 9.4A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.5c0 3.9-3.5 7.1-8.5 11.1z"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.6l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3A4.5 4.5 0 0 0 11 19.4l1-1"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 7.5L12 4l4 3.5M6 11v8h12v-8"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
};

const trad = () => uiLang() === "zht" || (uiLang() === "zhs" && state.settings.zh === "cuvt");
const zhBookName = (b) => (trad() || state.settings.zh === "cuvt" ? BOOKS[b].zht : BOOKS[b].zh);
// Book name in the interface language; the "other" name is shown as a subtitle.
const bookName = (b) => (isEn() ? BOOKS[b].en : zhBookName(b));
const otherBookName = (b) => (isEn() ? zhBookName(b) : BOOKS[b].en);
// One psalm is "Psalm 23", the book is "Psalms".
const enRefName = (b) => (b === 18 ? "Psalm" : BOOKS[b].en);
const refText = (b, c, v) => `${isEn() ? enRefName(b) : bookName(b)} ${c}${v ? ":" + v : ""}`;
const otherRef = (b, c, v) => `${isEn() ? otherBookName(b) : enRefName(b)} ${c}${v ? ":" + v : ""}`;
const shortRef = (b, c, v) => {
  const abbr = isEn() ? BOOKS[b].enAbbr + " " : trad() ? toTrad(BOOKS[b].abbr) : BOOKS[b].abbr;
  return `${abbr}${c}${v ? ":" + v : ""}`;
};
const sampleZh = () => (trad() ? "神愛世人，甚至將他的獨生子賜給他們。" : "神爱世人，甚至将他的独生子赐给他们。");
const SAMPLE_EN = "For God so loved the world that he gave his one and only Son.";
const chapterTitle = (b, c) => t(b === 18 ? "psalmTitle" : "chapterTitle", { book: zhBookName(b), c });

/* ============================================================
   Reader
   ============================================================ */

const reader = $("#reader");
const chapterEl = $("#chapter");
let rendered = null; // { b, c }
let selection = new Set(); // verse numbers
let markMode = "hl";
let markColor = "yellow";
let suppressScrollSave = false;

const activeTab = () => state.tabs[state.activeTab];

function englishVersion() {
  const id = state.settings.en;
  if (id && hasVersion(id)) return id;
  const first = allVersions().find((v) => v.lang === "en");
  return first ? first.id : null;
}

/** The book's name in the reader's title; on a narrow phone a long one is shortened rather than cut. */
function fitRef() {
  const el = $("#ref-label"), { b } = activeTab();
  el.style.fontSize = "";
  el.textContent = bookName(b);
  if (el.scrollWidth <= el.clientWidth) return;
  if (isEn()) el.textContent = BOOKS[b].enAbbr;
  else el.style.fontSize = "14px";
}
addEventListener("resize", () => view === "reader" && fitRef());

let renderGen = 0; // bumped on every chapter render and deliberate scroll
async function render({ scrollTo, flash } = {}) {
  renderGen++;
  const tab = activeTab();
  const { b, c } = tab;
  const book = BOOKS[b];
  fitRef();
  $("#chap-label").textContent = c;
  updateVersionLabels();
  document.title = `${bookName(b)} ${c} · ${t("app.title")}`;
  $("#btn-prev").disabled = b === 0 && c === 1;
  $("#btn-next").disabled = b === 65 && c === book.chapters;
  renderTabs();
  clearSelection();
  hideQuick();

  const enId = englishVersion();
  renderBanner(enId);
  if (!rendered || rendered.b !== b || rendered.c !== c) chapterEl.innerHTML = `<div class="loading">${t("loading")}</div>`;

  let zh, en;
  try {
    [zh, en] = await Promise.all([
      getChapter(state.settings.zh, b, c),
      enId ? getChapter(enId, b, c).catch(() => null) : null,
    ]);
  } catch (e) {
    // A late failure must not replace a chapter the user has since moved to.
    if (activeTab() !== tab || tab.b !== b || tab.c !== c) return;
    chapterEl.innerHTML = `<div class="empty-state">${t("loadError")}<br><button class="btn" id="retry">${t("retry")}</button></div>`;
    $("#retry").onclick = () => render({ scrollTo, flash });
    return;
  }
  // Another navigation may have happened while loading.
  if (activeTab() !== tab || tab.b !== b || tab.c !== c) return;

  const count = Math.max(zh?.length || 0, en?.length || 0);
  const zhTitle = `<div class="zh">${esc(chapterTitle(b, c))}</div>`;
  const enTitle = `<div class="en">${esc(book.en)} ${c}</div>`;
  const html = [`<header class="chapter-title${isEn() ? " en-first" : ""}">${isEn() ? enTitle + zhTitle : zhTitle + enTitle}</header>`];
  chapterRanges = { b, c, list: Object.values(state.ranges).filter((r) => r.b === b && r.c === c) };
  try {
    for (let v = 1; v <= count; v++) html.push(verseHTML(b, c, v, zh?.[v - 1], en ? en[v - 1] : undefined));
  } finally {
    chapterRanges = null;
  }
  html.push(`<div class="chapter-end">
    ${b || c > 1 ? `<button data-go="prev">${t("prevChapter")}</button>` : ""}
    ${b < 65 || c < book.chapters ? `<button data-go="next">${t("nextChapter")}</button>` : ""}
  </div>`);
  chapterEl.innerHTML = html.join("");
  rendered = { b, c };
  if (searchHit && searchHit.b === b && searchHit.c === c) chapterEl.querySelectorAll(".v .t").forEach((el) => highlightDOM(el, searchHit.re));
  else searchHit = null;

  const target = scrollTo ?? tab.v ?? 1;
  if (document.body.classList.contains("page-open")) {
    // The window is scrolling a page right now; position the reader when it returns.
    pendingReaderScroll = target;
  } else scrollReaderTo(target, flash);
  if (recordingHistory) recordHistory(b, c, target || 1);
}

let pendingReaderScroll = null;
let searchHit = null; // { b, c, re }: search words to mark in the chapter opened from search results
let recordingHistory = true; // off until a brand-new user finishes the welcome screen

function scrollReaderTo(v, flash = false) {
  renderGen++; // a deliberate move: a closing sheet must not undo it
  suppressScrollSave = true;
  const el = v > 1 ? chapterEl.querySelector(`.v[data-v="${v}"]`) : null;
  if (el) el.scrollIntoView({ block: "start" });
  else window.scrollTo(0, 0);
  if (flash && el) el.classList.add("flash");
  requestAnimationFrame(() => (suppressScrollSave = false));
}

function verseHTML(b, c, v, zh, en) {
  const k = vkey(b, c, v);
  const mark = state.marks[k] || {};
  const note = state.notes[k];
  const attrs = [mark.hl ? `data-hl="${mark.hl}"` : "", mark.ul ? `data-ul="${mark.ul}"` : ""].join(" ");
  const zhHtml = zh
    ? `<span class="t">${markedHTML(b, c, v, "zh", zh)}</span>`
    : zh === "" ? `<span class="empty">${t("merged")}</span>` : "";
  const enHtml = en === undefined ? "" : en
    ? `<span class="t">${markedHTML(b, c, v, "en", en)}</span>`
    // A blank New Testament verse is one moved to a footnote; in the Old Testament
    // it is a table row the NLT text does not have (Numbers 1-2).
    : `<span class="empty">${en === "" ? (b >= 39 ? "(Not in the earliest manuscripts)" : "(Not included in this translation's text)") : ""}</span>`;
  // The note badge sits on both lines; CSS shows it on the visible one.
  const badge = note || testiAt().has(k) ? `<span class="badges">${note ? `<button class="badge" data-note="${v}" aria-label="${t("act.note")}">${ICON.note}</button>` : ""}${
    testiAt().has(k) ? `<button class="badge b-testi" data-tverse="${k}" aria-label="${t("lib.testi")}">${ICON.heart}</button>` : ""}</span>` : "";
  return `<div class="v" data-v="${v}" ${attrs}>
    ${savedVerses().has(k) ? `<span class="bm-ribbon" aria-label="${t("act.bookmark")}"></span>` : ""}
    <span class="vn">${v}</span>
    <p class="zh">${zhHtml}${badge}</p>
    ${enHtml ? `<p class="en">${enHtml}${badge}</p>` : ""}
    ${note ? `<div class="note-preview" data-note="${v}">${esc(note.text)}</div>` : ""}
  </div>`;
}

/* ---------- Marks on part of a verse ---------- */

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// Offsets are only valid for the text they were made on; 简体/繁體 和合本 line up.
const verFamily = (lang) => {
  const id = lang === "zh" ? state.settings.zh : englishVersion();
  return id === "cuvt" ? "cuv" : id;
};

/** Verse text as HTML with highlight/underline/note spans for any partial marks. */
// While a chapter is being drawn: its word marks, picked once instead of once per verse.
let chapterRanges = null;
function markedHTML(b, c, v, lang, text, hideNotes = false) {
  const fam = verFamily(lang);
  const pool = chapterRanges?.b === b && chapterRanges.c === c ? chapterRanges.list : Object.values(state.ranges);
  const list = pool
    .filter((r) => r.b === b && r.c === c && r.v === v && r.lang === lang && r.ver === fam && r.s < r.e && r.e <= text.length)
    .sort((a, z) => a.t - z.t);
  // The 和合本's own notes "（注：…）" stay in the text (so offsets match the reader) but hidden.
  const notes = hideNotes && lang === "zh" ? [...text.matchAll(/（[注註]：[^）]*）/g)].map((m) => [m.index, m.index + m[0].length]) : [];
  if (!list.length && !notes.length) return esc(text);
  const cuts = [...new Set([0, text.length, ...list.flatMap((r) => [r.s, r.e]), ...notes.flat()])].sort((a, z) => a - z);
  let out = "";
  for (let i = 0; i < cuts.length - 1; i++) {
    const from = cuts[i], to = cuts[i + 1];
    const raw = esc(text.slice(from, to));
    const piece = notes.some(([a, z]) => from >= a && to <= z) ? `<span hidden>${raw}</span>` : raw;
    const on = list.filter((r) => r.s <= from && r.e >= to);
    if (!on.length) out += piece;
    else {
      const last = (key) => on.reduce((found, r) => r[key] || found, undefined);
      const hl = last("hl");
      const ul = last("ul");
      const noted = on.some((r) => state.rnotes[r.g]);
      const top = on[on.length - 1];
      out += `<span class="r" data-g="${top.g}"${hl ? ` data-rh="${hl}"` : ""}${ul ? ` data-ru="${ul}"` : ""}${noted ? " data-rn" : ""}>${piece}</span>`;
    }
    for (const r of list) {
      if (r.e === to && r.last && state.rnotes[r.g]) out += `<button class="rnote" data-rnote="${r.g}" aria-label="${t("act.note")}">${ICON.note}</button>`;
    }
  }
  return out;
}

let prayCtx = null; // the passage on the prayer page, where words can be selected and marked
/** Where text can be selected now: the prayer passage on screen, or the reader. */
function selRoot() {
  const el = prayCtx && !page.hidden && $("#pr-text");
  return el ? { el, b: prayCtx.b, c: prayCtx.c } : { el: chapterEl, ...activeTab() };
}

/** Pieces of the current text selection, one per verse line. */
function selectionPieces() {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return [];
  const range = sel.getRangeAt(0);
  const root = selRoot();
  if (!root.el.contains(range.commonAncestorContainer)) return [];
  const offsetIn = (root, node, off) => {
    const r = document.createRange();
    r.setStart(root, 0);
    r.setEnd(node, off);
    return r.toString().length;
  };
  const { b, c } = root;
  const pieces = [];
  for (const tEl of root.el.querySelectorAll(".v .t, .t[data-v]")) {
    if (!range.intersectsNode(tEl) || !tEl.offsetParent) continue;
    const len = tEl.textContent.length;
    const s = tEl.contains(range.startContainer) ? offsetIn(tEl, range.startContainer, range.startOffset) : 0;
    const e = tEl.contains(range.endContainer) ? offsetIn(tEl, range.endContainer, range.endOffset) : len;
    const q = tEl.textContent.slice(s, e);
    if (e > s && q.trim()) pieces.push({ b, c, v: Number(tEl.dataset.v || tEl.closest(".v").dataset.v), lang: tEl.closest(".zh, .pr-z") ? "zh" : "en", s, e, q });
  }
  return pieces;
}

const pieceOrder = (a, z) => a.b - z.b || a.c - z.c || a.v - z.v || (a.lang === z.lang ? 0 : a.lang === "zh" ? -1 : 1) || a.s - z.s;
const groupPieces = (g) =>
  Object.entries(state.ranges)
    .filter(([, r]) => r.g === g)
    .map(([id, r]) => ({ id, ...r }))
    .sort(pieceOrder);
const groupQuote = (g) => groupPieces(g).map((p) => p.q).join(" … ");
/** Every group's pieces and quote from one pass over the marks: lists ask about hundreds of
 *  groups, and asking groupPieces for each would go through every mark each time. */
function groupIndex() {
  const m = new Map();
  for (const [id, r] of Object.entries(state.ranges)) {
    if (!m.has(r.g)) m.set(r.g, []);
    m.get(r.g).push({ id, ...r });
  }
  for (const list of m.values()) list.sort(pieceOrder);
  const pieces = (g) => m.get(g) || [];
  return { pieces, quote: (g) => pieces(g).map((p) => p.q).join(" … ") };
}

function addPieces(pieces, props) {
  const g = newId();
  const now = Date.now();
  pieces.forEach((p, i) => {
    state.ranges[newId()] = { ...p, ver: verFamily(p.lang), ...props, g, last: i === pieces.length - 1, t: now + i };
  });
  return g;
}

/** Re-render the verses of the current chapter that these pieces touch. */
function refreshPieces(pieces) {
  if (!page.hidden) pageRedraw?.(); // the prayer page shows the same marks
  const { b, c } = activeTab();
  [...new Set(pieces.filter((p) => p.b === b && p.c === c).map((p) => p.v))].forEach(rerenderVerse);
}

function renderBanner(enId) {
  const el = $("#banner");
  if (enId || localStorage.getItem("bible.hideEnBanner")) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = `<div class="banner"><span>${t("banner.noEnglish")}</span><button id="banner-import">${t("import")}</button></div>`;
  $("#banner-import").onclick = () => openSettings(true);
}

function rerenderVerse(v) {
  const { b, c } = activeTab();
  const old = chapterEl.querySelector(`.v[data-v="${v}"]`);
  if (!old) return;
  const zh = old.querySelector(".zh .t, .zh .empty");
  const en = old.querySelector(".en .t, .en .empty");
  const zhText = zh?.classList.contains("t") ? zh.textContent : zh ? "" : undefined;
  const enText = en ? (en.classList.contains("t") ? en.textContent : "") : undefined;
  const tmp = document.createElement("div");
  tmp.innerHTML = verseHTML(b, c, v, zhText, enText);
  const fresh = tmp.firstElementChild;
  if (selection.has(v)) fresh.classList.add("sel");
  for (const cls of ["reading", "focus"]) if (old.classList.contains(cls)) fresh.classList.add(cls);
  if (searchHit && searchHit.b === b && searchHit.c === c) fresh.querySelectorAll(".t").forEach((el) => highlightDOM(el, searchHit.re));
  old.replaceWith(fresh);
}

/* ---------- Navigation ---------- */

function go(b, c, v = null, { flash = false, newTab = false, fromTts = false } = {}) {
  if (!fromTts) ttsStop();
  if (newTab) {
    state.tabs.push({ b, c, v: v || 1 });
    state.activeTab = state.tabs.length - 1;
  } else {
    Object.assign(activeTab(), { b, c, v: v || 1 });
  }
  persist("tabs", "activeTab");
  return render({ scrollTo: v || 1, flash: flash && !!v });
}

function step(dir) {
  let { b, c } = activeTab();
  c += dir;
  if (c < 1) {
    if (b === 0) return;
    b -= 1;
    c = BOOKS[b].chapters;
  } else if (c > BOOKS[b].chapters) {
    if (b === 65) return;
    b += 1;
    c = 1;
  }
  go(b, c);
}

$("#btn-prev").onclick = () => step(-1);
$("#btn-next").onclick = () => step(1);
chapterEl.addEventListener("click", (e) => {
  const goBtn = e.target.closest("[data-go]");
  if (goBtn) return step(goBtn.dataset.go === "next" ? 1 : -1);
  const rnote = e.target.closest("[data-rnote]");
  if (rnote) return openRangeNote({ g: rnote.dataset.rnote });
  const testi = e.target.closest("[data-tverse]");
  if (testi) return openTestiAt(testi.dataset.tverse);
  const noteBtn = e.target.closest("[data-note]");
  if (noteBtn) return openNote(Number(noteBtn.dataset.note));
  const verse = e.target.closest(".v");
  if (!verse) return;
  // The click that ends a drag-selection (mouse) keeps the selection; a tap
  // elsewhere while words are selected just dismisses them.
  if (!getSelection().isCollapsed) return;
  if (textPieces.length) {
    clearSelection();
    return;
  }
  // Tapping marked words opens their menu (add a note, change colour, remove).
  const marked = e.target.closest(".r[data-g]");
  if (marked && !selection.size) return openMarkMenu(marked.dataset.g);
  const v = Number(verse.dataset.v);
  if (selection.size || !state.settings.listen) toggleSelect(v); // marking: tap adds/removes verses
  else if (tts.on) {
    // While listening, tapping a verse continues reading from there.
    ttsJump(0, v);
    if (!tts.playing) ttsResume();
  } else if (focusV === v) hideQuick();
  else showQuick(v);
});

/* ---------- Tap = listen (when read-aloud mode is on); long-press = select text ---------- */

const quickbar = $("#quickbar");
let focusV = null;

function showQuick(v) {
  hideQuick();
  focusV = v;
  chapterEl.querySelector(`.v[data-v="${v}"]`)?.classList.add("focus");
  $("#qb-label").textContent = t("qb.listen", { v });
  quickbar.hidden = false;
  document.body.classList.add("quick");
}

function hideQuick() {
  focusV = null;
  $$(".v.focus", chapterEl).forEach((el) => el.classList.remove("focus"));
  quickbar.hidden = true;
  document.body.classList.remove("quick");
}

$("#qb-play").onclick = () => {
  const v = focusV;
  hideQuick();
  ttsStart(v);
};
$("#qb-mark").onclick = () => {
  const v = focusV;
  hideQuick();
  toggleSelect(v);
};
$("#qb-close").onclick = hideQuick;

// Long-pressing text uses the phone's own text selection; we follow it here.
let textPieces = [];
let toolbarTouch = 0;
let selTimer;
document.addEventListener("selectionchange", () => {
  clearTimeout(selTimer);
  selTimer = setTimeout(() => {
    const pieces = selectionPieces();
    if (pieces.length) {
      textPieces = pieces;
      if (selection.size) {
        selection.clear();
        $$(".v.sel", chapterEl).forEach((el) => el.classList.remove("sel"));
      }
      hideQuick();
      updateActionbar();
    } else if (textPieces.length && Date.now() - toolbarTouch > 800) {
      // Tapping the toolbar can collapse the selection on phones; keep the pieces then.
      textPieces = [];
      updateActionbar();
    }
  }, 120);
});

// Swipe left/right to change chapter.
let touch = null;
reader.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1) return (touch = null);
  touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
}, { passive: true });
reader.addEventListener("touchend", (e) => {
  if (!touch || selection.size || !getSelection().isCollapsed) return;
  const dx = e.changedTouches[0].clientX - touch.x;
  const dy = e.changedTouches[0].clientY - touch.y;
  const fast = Date.now() - touch.t < 600;
  touch = null;
  if (fast && Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 2) step(dx < 0 ? 1 : -1);
}, { passive: true });

document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, select") || !$("#sheet").hidden || !page.hidden) return;
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "ArrowRight") step(1);
});

// Remember the top visible verse for the current tab and the reading history.
let scrollTimer;
window.addEventListener("scroll", () => {
  // An open sheet's keyboard can push the page; that is not the reader moving on.
  if (suppressScrollSave || document.body.classList.contains("page-open") || !sheet.hidden) return;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    const v = topVisibleVerse();
    const tab = activeTab();
    if (!v || !rendered || rendered.b !== tab.b || rendered.c !== tab.c) return;
    tab.v = v;
    persist("tabs");
    if (recordingHistory) recordHistory(tab.b, tab.c, v);
  }, 400);
}, { passive: true });

function firstFullyVisibleVerse() {
  const top = $(".tabstrip").getBoundingClientRect().bottom - 8;
  for (const el of chapterEl.querySelectorAll(".v")) {
    if (el.getBoundingClientRect().top >= top) return Number(el.dataset.v);
  }
  return topVisibleVerse();
}

function topVisibleVerse() {
  const top = $(".tabstrip").getBoundingClientRect().bottom + 4;
  for (const el of chapterEl.querySelectorAll(".v")) {
    if (el.getBoundingClientRect().bottom > top) return Number(el.dataset.v);
  }
  return null;
}

/* ============================================================
   Tabs (multiple passages open at once)
   ============================================================ */

function renderTabs() {
  const strip = $("#tabstrip");
  strip.innerHTML = state.tabs
    .map((tab, i) => `<button class="tab${i === state.activeTab ? " active" : ""}" data-tab="${i}">
        <span class="tab-label">${esc(refText(tab.b, tab.c, i === state.activeTab ? null : tab.v > 1 ? tab.v : null))}</span>
        ${state.tabs.length > 1 ? `<span class="x" data-close="${i}" role="button" aria-label="${t("tab.close")}">${ICON.x}</span>` : ""}
      </button>`)
    .join("") + `<button class="tab-add" id="tab-add">${ICON.plus}${t("tab.new")}</button>`;
  const active = strip.querySelector(".tab.active");
  active?.scrollIntoView({ inline: "nearest", block: "nearest" });
}

/* ---------- Reorder tabs by dragging (long-press on touch screens) ---------- */

const strip = $("#tabstrip");
const GAP = 6;
let drag = null;
let justDragged = false;

strip.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".tab");
  if (!el || e.target.closest("[data-close]") || e.button > 0 || state.tabs.length < 2) return;
  drag = { el, from: Number(el.dataset.tab), to: Number(el.dataset.tab), x0: e.clientX, y0: e.clientY, id: e.pointerId, active: false, mouse: e.pointerType === "mouse" };
  if (!drag.mouse) drag.timer = setTimeout(startDrag, 350);
});

function startDrag() {
  if (!drag) return;
  drag.active = true;
  drag.tabs = $$(".tab", strip);
  drag.rects = drag.tabs.map((t) => t.getBoundingClientRect());
  drag.el.classList.add("dragging");
  strip.classList.add("sorting");
  try { drag.el.setPointerCapture(drag.id); } catch {}
  navigator.vibrate?.(15);
}

strip.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0;
  if (!drag.active) {
    const moved = Math.hypot(dx, e.clientY - drag.y0) > 8;
    if (moved && drag.mouse) startDrag();
    else if (moved) cancelDrag(); // a swipe: let the strip scroll
    if (!drag?.active) return;
  }
  drag.el.style.transform = `translateX(${dx}px) scale(1.06)`;
  // Where would the dragged tab land?
  const r = drag.rects[drag.from];
  const center = r.left + r.width / 2 + dx;
  let to = drag.from;
  drag.rects.forEach((rr, k) => {
    const mid = rr.left + rr.width / 2;
    if (k < drag.from && center < mid) to = Math.min(to, k);
    if (k > drag.from && center > mid) to = Math.max(to, k);
  });
  drag.to = to;
  const shift = r.width + GAP;
  drag.tabs.forEach((t, k) => {
    if (k === drag.from) return;
    const off = drag.from < k && k <= to ? -shift : to <= k && k < drag.from ? shift : 0;
    t.style.transform = off ? `translateX(${off}px)` : "";
  });
  // Scroll the strip when dragging near its edges.
  const sr = strip.getBoundingClientRect();
  if (e.clientX < sr.left + 30) strip.scrollLeft -= 8;
  else if (e.clientX > sr.right - 30) strip.scrollLeft += 8;
});

// Stop the page/strip from scrolling while a tab is being dragged.
strip.addEventListener("touchmove", (e) => { if (drag?.active) e.preventDefault(); }, { passive: false });
strip.addEventListener("contextmenu", (e) => { if (e.target.closest(".tab")) e.preventDefault(); });

function cancelDrag() {
  if (!drag) return;
  clearTimeout(drag.timer);
  drag.tabs?.forEach((t) => (t.style.transform = ""));
  drag.el.classList.remove("dragging");
  strip.classList.remove("sorting");
  drag = null;
}

function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const { active, from, to } = drag;
  cancelDrag();
  if (!active) return;
  justDragged = true;
  setTimeout(() => (justDragged = false), 50);
  if (from === to) return;
  const current = activeTab();
  const [moved] = state.tabs.splice(from, 1);
  state.tabs.splice(to, 0, moved);
  state.activeTab = state.tabs.indexOf(current);
  persist("tabs", "activeTab");
  renderTabs();
}
strip.addEventListener("pointerup", endDrag);
strip.addEventListener("pointercancel", () => cancelDrag());

$("#tabstrip").addEventListener("click", (e) => {
  if (justDragged) return;
  const close = e.target.closest("[data-close]");
  if (close) {
    const i = Number(close.dataset.close);
    const tab = state.tabs[i];
    if (!confirm(t("confirm.closeTab", { ref: refText(tab.b, tab.c, tab.v > 1 ? tab.v : null) }))) return;
    ttsStop();
    state.tabs.splice(i, 1);
    if (state.activeTab >= i && state.activeTab > 0) state.activeTab--;
    persist("tabs", "activeTab");
    return render();
  }
  if (e.target.closest("#tab-add")) {
    pick = null;
    return openBooks({ newTab: true });
  }
  const tab = e.target.closest("[data-tab]");
  if (!tab) return;
  const i = Number(tab.dataset.tab);
  // Tapping the open tab does nothing: it is easy to hit while reordering tabs.
  if (i === state.activeTab) return;
  ttsStop();
  state.activeTab = i;
  persist("activeTab");
  render();
});

/* ============================================================
   Verse selection, highlight, underline, bookmark, copy
   ============================================================ */

const actionbar = $("#actionbar");
const renderColors = () =>
  ($("#colors").innerHTML = COLORS.map((c) => `<button data-c="${c}" aria-label="${t("color." + c)}"></button>`).join(""));
renderColors();

function toggleSelect(v) {
  if (selection.has(v)) selection.delete(v);
  else selection.add(v);
  chapterEl.querySelector(`.v[data-v="${v}"]`)?.classList.toggle("sel", selection.has(v));
  updateActionbar();
}

function clearSelection() {
  selection.clear();
  $$(".v.sel", chapterEl).forEach((el) => el.classList.remove("sel"));
  if (textPieces.length) {
    textPieces = [];
    const sel = getSelection();
    if (sel && !sel.isCollapsed && selRoot().el.contains(sel.anchorNode)) sel.removeAllRanges();
  }
  updateActionbar();
}

/** Verses the action bar acts on: selected verses, or those touched by selected text. */
function selectedVerses() {
  const vs = textPieces.length ? textPieces.map((p) => p.v) : [...selection];
  return [...new Set(vs)].sort((a, z) => a - z);
}

function selectedKeys() {
  const { b, c } = textPieces[0] || activeTab();
  return selectedVerses().map((v) => vkey(b, c, v));
}

function updateActionbar() {
  const on = selection.size > 0 || textPieces.length > 0;
  actionbar.hidden = !on;
  document.body.classList.toggle("selecting", on);
  if (!on) return;
  const keys = selectedKeys();
  const allBookmarked = keys.every((k) => savedVerses().has(k));
  const bm = $('[data-act="bookmark"]', actionbar);
  bm.classList.toggle("on", allBookmarked);
  bm.querySelector("[data-bm-label]").textContent = t(allBookmarked ? "act.unbookmark" : "act.bookmark");
  const current = !textPieces.length && keys.length === 1 ? state.marks[keys[0]]?.[markMode] : null;
  $$("#colors button").forEach((btn) => btn.classList.toggle("on", btn.dataset.c === current));
}

/* The buttons on the action bar: their order, and which are shown (Settings → toolbar). 完成 stays last. */
const ACTS = ["note", "pray", "bookmark", "read", "copy", "image", "clear"];
function actLayout() {
  const saved = (state.settings.actOrder || []).filter((a) => ACTS.includes(a));
  return { order: [...new Set([...saved, ...ACTS])], hide: new Set(state.settings.actHide || []) };
}
function applyActions() {
  const row = $(".ab-actions", actionbar);
  const { order, hide } = actLayout();
  for (const a of order) {
    const btn = $(`[data-act="${a}"]`, row);
    row.insertBefore(btn, $(".done", row));
    btn.hidden = hide.has(a);
  }
}
applyActions();

$("#mark-mode").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-mode]");
  if (!btn) return;
  markMode = btn.dataset.mode;
  $$("#mark-mode button").forEach((b) => b.classList.toggle("on", b === btn));
  updateActionbar();
});

$("#colors").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-c]");
  if (!btn) return;
  markColor = btn.dataset.c;
  if (textPieces.length) return markText(markMode, markColor);
  const keys = selectedKeys();
  // Tapping the color a single verse already has removes it.
  const remove = keys.every((k) => state.marks[k]?.[markMode] === markColor);
  const snap = remove && snapshot();
  for (const k of keys) {
    const m = { ...(state.marks[k] || {}) };
    if (remove) delete m[markMode];
    else m[markMode] = markColor;
    if (m.hl || m.ul) state.marks[k] = { ...m, t: Date.now() };
    else delete state.marks[k];
  }
  persist("marks");
  [...selection].forEach(rerenderVerse);
  clearSelection();
  if (remove) undoToast(t("toast.cleared"), snap);
});

// Keep the text selection alive while the toolbar is being used.
actionbar.addEventListener("pointerdown", () => (toolbarTouch = Date.now()));
actionbar.addEventListener("mousedown", (e) => e.preventDefault());

function markText(mode, color) {
  const pieces = textPieces;
  // Only marks on the version on screen: offsets in another translation are different words.
  const same = (r, p) => r.b === p.b && r.c === p.c && r.v === p.v && r.lang === p.lang && r.ver === verFamily(p.lang) && r.s === p.s && r.e === p.e;
  const matches = pieces.map((p) => Object.entries(state.ranges).find(([, r]) => same(r, p) && r[mode] === color));
  const snap = snapshot();
  const remove = matches.every(Boolean);
  if (remove) {
    // The exact same text already has this colour: tapping again removes it.
    for (const [id, r] of matches) {
      delete r[mode];
      if (!r.hl && !r.ul && !state.rnotes[r.g]) delete state.ranges[id];
    }
  } else addPieces(pieces, { [mode]: color });
  persist("ranges");
  clearSelection();
  refreshPieces(pieces);
  if (remove) undoToast(t("toast.cleared"), snap);
}

function clearText() {
  const pieces = textPieces;
  const snap = snapshot();
  for (const [id, r] of Object.entries(state.ranges)) {
    const hit = pieces.some((p) => r.b === p.b && r.c === p.c && r.v === p.v && r.lang === p.lang && r.ver === verFamily(p.lang) && r.s < p.e && r.e > p.s);
    if (!hit) continue;
    delete r.hl;
    delete r.ul;
    if (!state.rnotes[r.g]) delete state.ranges[id];
  }
  persist("ranges");
  clearSelection();
  refreshPieces(pieces);
  undoToast(t("toast.cleared"), snap);
}

actionbar.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const keys = selectedKeys();
  const verses = selectedVerses();
  const pieces = textPieces;
  switch (btn.dataset.act) {
    case "note":
      if (pieces.length) openRangeNote({ pieces });
      else openNote(verses[0]);
      break;
    case "pray": {
      const { b, c } = pieces[0] || activeTab();
      clearSelection();
      openPrayPicker(runsOf(b, c, verses));
      break;
    }
    case "bookmark": {
      const { b, c } = pieces[0] || activeTab();
      clearSelection();
      openSavePicker(runsOf(b, c, verses), () => verses.forEach(rerenderVerse));
      break;
    }
    case "read":
      clearSelection();
      ttsStart(verses[0]);
      break;
    case "image": {
      const { b, c } = pieces[0] || activeTab();
      clearSelection();
      openShareImage(b, c, verses);
      break;
    }
    case "copy": {
      const text = pieces.length ? copySelection(pieces) : copyText(verses);
      try {
        await navigator.clipboard.writeText(text);
        toast(t("toast.copied"));
      } catch {
        toast(t("toast.copyFailed"));
      }
      clearSelection();
      break;
    }
    case "clear":
      if (pieces.length) {
        clearText();
        break;
      }
      {
        const snap = snapshot();
        for (const k of keys) delete state.marks[k];
        persist("marks");
        verses.forEach(rerenderVerse);
        clearSelection();
        undoToast(t("toast.cleared"), snap);
      }
      break;
    case "done":
      clearSelection();
  }
});

function copySelection(pieces) {
  const { b, c } = pieces[0];
  const vs = [...new Set(pieces.map((p) => p.v))];
  const range = vs.length === 1 ? `${vs[0]}` : `${vs[0]}-${vs[vs.length - 1]}`;
  return `${getSelection().toString().trim() || pieces.map((p) => p.q).join(" ")}\n— ${zhBookName(b)} ${c}:${range} / ${enRefName(b)} ${c}:${range}`;
}

function copyText(verses) {
  const { b, c } = activeTab();
  const lines = [];
  for (const v of verses) {
    const el = chapterEl.querySelector(`.v[data-v="${v}"]`);
    const mode = state.settings.textMode;
    const zh = mode === "en" ? "" : el?.querySelector(".zh .t")?.textContent || "";
    const en = mode === "zh" ? "" : el?.querySelector(".en .t")?.textContent || "";
    lines.push(`${v} ${[zh, en].filter(Boolean).join("\n")}`);
  }
  const first = verses[0], last = verses[verses.length - 1];
  const range = first === last ? `${first}` : `${first}-${last}`;
  const enName = versionMeta(englishVersion())?.short;
  return `${lines.join("\n")}\n— ${zhBookName(b)} ${c}:${range} / ${enRefName(b)} ${c}:${range}${enName ? ` (${enName})` : ""}`;
}

/* ============================================================
   Verse pictures: a passage on one of six backgrounds, to share or save
   ============================================================ */

const SHARE_ICON = '<svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
const IMAGE_ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-8 8"/></svg>';
const SHARE_DEFAULTS = { look: "parchment", size: "square", lang: "both", font: "serif", quote: true, foot: true };
let shareMod = null;
const loadShare = () => (shareMod ||= import("./share.js"));

/** The texts of a passage (verses v..to of one chapter, in one or more runs). */
async function shareTexts(b, c, runs) {
  const zhId = state.settings.zh, enId = englishVersion();
  const [zc, ec] = await Promise.all([zhId ? getChapter(zhId, b, c).catch(() => null) : null, enId ? getChapter(enId, b, c).catch(() => null) : null]);
  const part = (ch, sep) => (ch ? runs.map(([v, to]) => ch.slice(v - 1, to).map(stripNotes).filter(Boolean).join(sep)).filter(Boolean) : []);
  return { zh: part(zc, "").join("……"), en: part(ec, " ").join(" … "), zhId: zc ? zhId : null, enId: ec ? enId : null };
}

/** Make a picture of a passage: pick a look, size, language and font, then share or save it. */
async function openShareImage(b, c, verses) {
  const runs = runsOf(b, c, verses).map((k) => { const r = parseItem(k); return [r.v, r.to]; });
  const [mod, tx] = await Promise.all([loadShare(), shareTexts(b, c, runs)]);
  if (!tx.zh && !tx.en) return toast(t("loadError"));
  const o = { ...SHARE_DEFAULTS, lang: state.settings.textMode || "both", ...(state.settings.share || {}) };
  const both = tx.zh && tx.en;
  if (!both) o.lang = tx.zh ? "zh" : "en";
  const tail = `${c}:${runs.map(([v, to]) => (to > v ? `${v}–${to}` : v)).join(", ")}`;
  const verName = (id) => (versionMeta(id)?.short || "").replace(/繁$/, "");
  const seg = (key, opts) => `<div class="seg full" data-k="${key}">${opts.map((x) => `<button data-v="${x}" class="${o[key] === x ? "on" : ""}">${t(`share.${key}.${x}`)}</button>`).join("")}</div>`;
  const sw = (key) => `<button class="sh-sw" role="switch" data-sw="${key}" aria-checked="${o[key]}"><span>${t("share." + key)}</span><b></b></button>`;
  const body = openSheet(t("share.title"), `<div class="sh-prev"><canvas id="sh-canvas"></canvas></div>
    <div class="sh-looks">${Object.entries(mod.LOOKS).map(([k, l]) => `<button data-look="${k}" class="${o.look === k ? "on" : ""}"><i style="background:${l.css}"></i>${t("share.look." + k)}</button>`).join("")}</div>
    <div class="sh-row"><span>${t("share.size")}</span>${seg("size", ["square", "story", "wide"])}</div>
    ${both ? `<div class="sh-row"><span>${t("share.lang")}</span>${seg("lang", ["both", "zh", "en"])}</div>` : ""}
    <div class="sh-row"><span>${t("share.font")}</span>${seg("font", ["serif", "sans"])}</div>
    ${sw("quote")}${sw("foot")}
    <button class="btn primary sh-go" id="sh-go">${SHARE_ICON}<span>${t(navigator.canShare ? "share.share" : "share.save")}</span></button>`, { tall: true });
  const canvas = $("#sh-canvas", body);
  const name = `${BOOKS[b].en.replace(/\s+/g, "")}-${tail.replace(/[:–, ]+/g, "-")}.png`;
  let file = null, gen = 0;
  const draw = () => {
    const lang = o.lang;
    const zhRef = `${zhBookName(b)} ${tail}`, enRef = `${enRefName(b)} ${tail}`;
    mod.drawCard(canvas, {
      ...o, zh: tx.zh, en: tx.en,
      ref: lang === "zh" ? zhRef : lang === "en" ? enRef : `${zhRef} · ${enRef}`,
      ver: [lang !== "en" && tx.zhId && verName(tx.zhId), lang !== "zh" && tx.enId && verName(tx.enId)].filter(Boolean).join(" · "),
      app: t("share.app"),
    });
    canvas.className = o.size;
    // Made ahead, so the share button can hand it over at once (iPhones only share straight from a tap).
    file = null;
    const g = ++gen;
    mod.toFile(canvas, name).then((f) => g === gen && (file = f)).catch(() => {});
  };
  const save = () => {
    state.settings.share = { ...o, lang: both ? o.lang : state.settings.share?.lang || "both" };
    persist("settings");
  };
  const download = (f) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(t("share.saved"));
  };
  body.onclick = async (e) => {
    const look = e.target.closest("[data-look]");
    const opt = e.target.closest(".seg [data-v]");
    const tog = e.target.closest("[data-sw]");
    if (look) {
      o.look = look.dataset.look;
      $$("[data-look]", body).forEach((x) => x.classList.toggle("on", x === look));
    } else if (opt) {
      o[opt.parentElement.dataset.k] = opt.dataset.v;
      $$("button", opt.parentElement).forEach((x) => x.classList.toggle("on", x === opt));
    } else if (tog) {
      o[tog.dataset.sw] = !o[tog.dataset.sw];
      tog.setAttribute("aria-checked", o[tog.dataset.sw]);
    } else if (e.target.closest("#sh-go")) {
      const f = file || (await mod.toFile(canvas, name));
      if (navigator.canShare?.({ files: [f] })) {
        try {
          await navigator.share({ files: [f] });
        } catch (err) {
          if (err?.name !== "AbortError") download(f);
        }
      } else download(f);
      return;
    } else return;
    save();
    draw();
  };
  draw();
}

/* ============================================================
   Read aloud (speech synthesis)
   ============================================================ */

const synth = window.speechSynthesis;
// noVoice[lang]: the chosen voice failed, let the phone pick one by language.
// dead[lang]: that also failed, so this language is skipped until read-aloud is turned on again.
const tts = { on: false, playing: false, v: 1, part: 0, token: 0, wake: null, noVoice: {}, dead: {} };
let lastCancel = 0;

/** Stop speaking. Chrome on Android can swallow an utterance spoken right after cancel(), so remember when. */
function cancelSpeech() {
  if (!synth) return;
  if (synth.speaking || synth.pending) lastCancel = Date.now();
  synth.cancel();
}

/** Android Chrome often has no voice list yet on the first tap; wait for it briefly. */
function voicesReady() {
  if (!synth || synth.getVoices().length) return Promise.resolve();
  return new Promise((done) => {
    const finish = () => { synth.removeEventListener?.("voiceschanged", finish); done(); };
    synth.addEventListener?.("voiceschanged", finish);
    setTimeout(finish, 1200);
  });
}
const RATES = [0.6, 0.75, 0.9, 1, 1.15, 1.3];
const PLAY_ICON = '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';

const NICE_VOICE = /Siri|Premium|Enhanced|Samantha|Tingting|Ting-Ting|Meijia|Mei-Jia|Sinji|Google|Microsoft/i;
// Sound-effect voices bundled with macOS/iOS that make no sense for Scripture.
const NOVELTY_VOICE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy)\b/i;
const MALE = /Li-?mu|Aasing|Yunxia|Yunhao|Yunze|Yunfeng|Zhiwei|WanLung|YunJhe|Eddy|Grandpa|Reed|Rocko|Daniel|Alex|Aaron|Arthur|Gordon|Rishi|Tom|Oliver|Evan|Nathan|Kangkang|Yunxi|Yunyang|Yunjian|Danny|David|Mark|Guy|Eric|Ryan|Liam|Fred|Male/i;
const FEMALE = /Yu-?shu|Lilian|HiuGaai|HiuMaan|HsiaoChen|HsiaoYu|Xiaoyi|Xiaohan|Xiaomo|Tingting|Ting-Ting|Meijia|Mei-Jia|Sinji|Lili|Shanshan|Flo|Grandma|Sandy|Shelley|Samantha|Karen|Moira|Tessa|Veena|Fiona|Victoria|Allison|Ava|Susan|Zoe|Nicky|Kate|Serena|Xiaoxiao|Huihui|Yaoyao|Hanhan|Tracy|Zira|Aria|Jenny|Female|Google 普通话|Google 國語|Google 粵語|Google US English/i;

function voiceGender(v) {
  if (MALE.test(v.name) && !/Female/i.test(v.name)) return t("voice.male");
  if (FEMALE.test(v.name)) return t("voice.female");
  return "";
}

function voiceRegion(v) {
  if (/^(zh[-_]HK|yue)/i.test(v.lang)) return t("voice.cantonese");
  if (/^zh[-_]TW/i.test(v.lang)) return t("voice.taiwan");
  if (/^(zh|cmn)/i.test(v.lang)) return t("voice.mandarin");
  if (/^en[-_]GB/i.test(v.lang)) return "UK";
  if (/^en[-_]AU/i.test(v.lang)) return "AU";
  if (/^en[-_]US/i.test(v.lang)) return "US";
  return v.lang;
}

/** Voices usable for a language, best first. */
function listVoices(lang) {
  const re = lang === "en" ? /^en/i : /^(zh|cmn|yue)/i;
  const raw = synth ? synth.getVoices().filter((v) => re.test(v.lang) && !NOVELTY_VOICE.test(v.name)) : [];
  // Some devices list the same voice several times (e.g. compact and enhanced
  // copies); keep one per name + language, preferring the higher quality one.
  const quality = (v) => (/premium/i.test(v.voiceURI + v.name) ? 2 : /enhanced/i.test(v.voiceURI + v.name) ? 1 : 0);
  const byKey = new Map();
  for (const v of raw) {
    const key = `${v.name.replace(/\s*\(.*\)$/, "").toLowerCase()}|${v.lang.replace("_", "-").toLowerCase()}`;
    const prev = byKey.get(key);
    if (!prev || quality(v) > quality(prev)) byKey.set(key, v);
  }
  const all = [...byKey.values()];
  // Network voices make no sound offline, so voices on the phone come first.
  const rank = (v) => (v.localService === false ? 6 : 0) + (NICE_VOICE.test(v.name) ? 0 : 1) + (lang === "en" ? (/^en[-_]US/i.test(v.lang) ? 0 : 2) : /^(zh[-_]HK|yue)/i.test(v.lang) ? 4 : /^zh[-_]TW/i.test(v.lang) ? 2 : 0);
  return all.sort((a, z) => rank(a) - rank(z) || a.name.localeCompare(z.name));
}

function pickVoice(lang) {
  const uri = lang === "en" ? state.settings.ttsEnVoice : state.settings.ttsZhVoice;
  const voices = listVoices(lang);
  return (uri && voices.find((v) => v.voiceURI === uri)) || voices[0] || null;
}

function utter(text, lang, { noVoice = false } = {}) {
  const u = new SpeechSynthesisUtterance(text);
  // After a failed attempt, let the phone pick its own Chinese voice by language.
  const voice = noVoice || tts.noVoice[lang] ? null : pickVoice(lang);
  if (voice) u.voice = voice;
  u.lang = voice?.lang || (lang === "en" ? "en-US" : "zh-CN");
  u.rate = state.settings.ttsRate;
  return u;
}

function ttsParts(v) {
  const el = chapterEl.querySelector(`.v[data-v="${v}"]`);
  if (!el) return null;
  // When only one language is shown, read only that language.
  const mode = state.settings.textMode !== "both" ? state.settings.textMode : state.settings.ttsContent;
  const parts = [];
  const zh = el.querySelector(".zh .t")?.textContent.replace(/（[注註]：[^）]*）/g, "");
  const en = el.querySelector(".en .t")?.textContent;
  if (zh && mode !== "en" && !tts.dead.zh) parts.push(["zh", zh]);
  if (en && mode !== "zh" && !tts.dead.en) parts.push(["en", en]);
  return parts;
}

async function ttsSpeak() {
  if (!tts.on || !tts.playing) return;
  const parts = ttsParts(tts.v);
  if (parts === null) {
    // End of chapter: continue with the next one.
    const { b, c } = activeTab();
    if (b === 65 && c === BOOKS[b].chapters) return ttsStop();
    const next = c < BOOKS[b].chapters ? [b, c + 1] : [b + 1, 1];
    tts.v = 1;
    tts.part = 0;
    await go(next[0], next[1], 1, { fromTts: true });
    if (!chapterEl.querySelector(".v")) {
      ttsStop();
      return toast(t("loadError"));
    }
    return ttsSpeak();
  }
  if (tts.part >= parts.length) {
    tts.v++;
    tts.part = 0;
    return ttsSpeak();
  }
  if (tts.part === 0) markReading();
  const [lang, text] = parts[tts.part];
  speakPart(text, lang);
}

/** Languages read aloud with the current settings. */
function ttsLangs() {
  const mode = state.settings.textMode !== "both" ? state.settings.textMode : state.settings.ttsContent;
  return mode === "both" ? ["zh", "en"] : [mode];
}

/**
 * Speak one line. Some Android phones have a broken or missing voice: the engine
 * then fails, or "finishes" at once without a sound, and reading would race through
 * the chapter in silence. Retry once letting the phone choose a voice by language;
 * if that also fails, skip that language, and stop with an explanation when no
 * language is left, instead of moving on as if the line was read.
 */
function speakPart(text, lang) {
  const u = utter(text, lang);
  const token = ++tts.token;
  let begun = 0;
  const next = () => {
    if (token !== tts.token || !tts.playing) return;
    tts.part++;
    ttsSpeak();
  };
  const failed = (why) => {
    if (token !== tts.token || !tts.playing) return;
    if (!tts.noVoice[lang]) {
      tts.noVoice[lang] = true;
      return speakPart(text, lang);
    }
    tts.dead[lang] = true;
    if (!ttsLangs().some((l) => !tts.dead[l])) {
      ttsStop();
      return warnNoSound(why);
    }
    if (lang === "zh") warnNoChinese();
    next();
  };
  u.onend = () => {
    // Real speech takes at least ~50 ms per Chinese character, ~12 ms per English letter.
    const tooQuick = text.length > 3 && Date.now() - begun < Math.min(600, text.length * (lang === "zh" ? 50 : 12));
    if (tooQuick) failed("too-quick");
    else next();
  };
  u.onerror = (e) => {
    if (e.error === "interrupted" || e.error === "canceled") return;
    failed(e.error || "error");
  };
  const wait = Math.max(0, lastCancel + 200 - Date.now());
  setTimeout(() => {
    if (token !== tts.token || !tts.playing) return;
    begun = Date.now();
    synth.speak(u);
  }, wait);
}

function warnNoSound(why) {
  const body = openSheet(t("tts.failTitle"), `<p style="line-height:1.7;font-size:16px;margin:4px 0 8px">${t("tts.failBody")}</p>
    <p class="hint" style="margin:0 0 16px">${esc(why)}</p>
    <div class="note-actions"><button class="btn primary" id="nosound-ok">OK</button></div>`);
  $("#nosound-ok", body).onclick = closeSheet;
}

function warnNoChinese() {
  if (tts.warnedZh) return;
  tts.warnedZh = true;
  const body = openSheet(t("tts.noZhTitle"), `<p style="line-height:1.7;font-size:16px;margin:4px 0 16px">${t("tts.noZhBody")}</p>
    <div class="note-actions"><button class="btn primary" id="nozh-ok">OK</button></div>`);
  $("#nozh-ok", body).onclick = closeSheet;
}

function markReading() {
  $$(".v.reading", chapterEl).forEach((el) => el.classList.remove("reading"));
  const el = chapterEl.querySelector(`.v[data-v="${tts.v}"]`);
  if (!el) return;
  el.classList.add("reading");
  suppressScrollSave = true;
  const busy = textPieces.length || selection.size || !sheet.hidden || !page.hidden;
  if (!busy) el.scrollIntoView({ block: "center", behavior: "smooth" });
  setTimeout(() => (suppressScrollSave = false), 800);
  const tab = activeTab();
  tab.v = tts.v;
  persist("tabs");
  updatePlayer();
}

function updatePlayer() {
  const { b, c } = activeTab();
  $("#player").hidden = !tts.on;
  document.body.classList.toggle("playing", tts.on);
  $("#pl-ref").textContent = `${bookName(b)} ${c}:${tts.v}`;
  const total = chapterEl.querySelectorAll(".v").length || 1;
  const bar = $("#pl-bar");
  bar.max = total;
  if (!bar.dragging) bar.value = tts.v;
  bar.style.setProperty("--p", `${total > 1 ? ((bar.value - 1) / (total - 1)) * 100 : 100}%`);
  $("#pl-pos").textContent = t("pl.verse", { v: bar.value });
  $("#pl-total").textContent = t("pl.total", { n: total });
  $("#pl-speed").textContent = t("pl.speed", { r: state.settings.ttsRate });
  // With only one language on screen, only that one is read, so the choice is fixed.
  const lang = $("#pl-lang");
  const shown = state.settings.textMode;
  lang.textContent = t("tts." + (shown !== "both" ? shown : state.settings.ttsContent));
  lang.disabled = shown !== "both";
  const play = $("#pl-play");
  play.innerHTML = tts.playing ? PAUSE_ICON : PLAY_ICON;
  play.setAttribute("aria-label", t(tts.playing ? "pl.pause" : "pl.resume"));
}

async function keepAwake(on) {
  try {
    if (on && !tts.wake && navigator.wakeLock) tts.wake = await navigator.wakeLock.request("screen");
    if (!on && tts.wake) { await tts.wake.release(); tts.wake = null; }
  } catch {}
}

async function ttsStart(v) {
  if (!synth) return toast(t("tts.unsupported"));
  cancelSpeech();
  // A fresh start gives every voice another chance (the user may have fixed the phone's settings).
  Object.assign(tts, { on: true, playing: true, v: v || firstFullyVisibleVerse() || 1, part: 0, noVoice: {}, dead: {} });
  tts.token++;
  keepAwake(true);
  updatePlayer();
  const token = tts.token;
  await voicesReady();
  if (token === tts.token) ttsSpeak();
}

function ttsPause() {
  tts.playing = false;
  tts.token++;
  cancelSpeech();
  keepAwake(false);
  updatePlayer();
}

function ttsResume() {
  tts.playing = true;
  tts.part = 0;
  keepAwake(true);
  updatePlayer();
  ttsSpeak();
}

function ttsStop() {
  if (!tts.on) return;
  tts.on = tts.playing = false;
  tts.token++;
  cancelSpeech();
  keepAwake(false);
  $$(".v.reading", chapterEl).forEach((el) => el.classList.remove("reading"));
  updatePlayer();
}

function ttsJump(delta, absolute = null) {
  const count = chapterEl.querySelectorAll(".v").length;
  tts.v = Math.min(Math.max(1, absolute ?? tts.v + delta), count);
  tts.part = 0;
  tts.token++;
  cancelSpeech();
  if (tts.playing) ttsSpeak();
  else markReading();
}

// The header button switches read-aloud mode on/off. When off, tapping a verse
// selects it for highlighting, notes and copying instead of offering to read it.
function updateListenButton() {
  const on = state.settings.listen;
  const btn = $("#btn-tts");
  btn.classList.toggle("off", !on);
  btn.setAttribute("aria-pressed", String(on));
  $(".lbl", btn).textContent = t(on ? "listen.on" : "listen.off");
}
$("#btn-tts").onclick = () => {
  state.settings.listen = !state.settings.listen;
  persist("settings");
  if (!state.settings.listen) ttsStop();
  hideQuick();
  clearSelection();
  updateListenButton();
  toast(t(state.settings.listen ? "listen.onToast" : "listen.offToast"));
};
$("#pl-play").onclick = () => (tts.playing ? ttsPause() : ttsResume());
$("#pl-stop").onclick = ttsStop;
$("#pl-prev").onclick = () => ttsJump(-1);
$("#pl-next").onclick = () => ttsJump(1);
// Progress bar: drag to preview the verse number, release to jump there.
const plBar = $("#pl-bar");
plBar.addEventListener("input", () => {
  plBar.dragging = true;
  updatePlayer();
});
plBar.addEventListener("change", () => {
  plBar.dragging = false;
  ttsJump(0, Number(plBar.value));
});
// Read both languages, Chinese only or English only, while the text shows both.
$("#pl-lang").onclick = () => {
  const order = ["both", "zh", "en"];
  const s = state.settings;
  s.ttsContent = order[(order.indexOf(s.ttsContent) + 1) % order.length];
  persist("settings");
  // A language given up on earlier gets another try now that it was picked again.
  tts.noVoice = {};
  tts.dead = {};
  updatePlayer();
  if (tts.playing) {
    tts.part = 0;
    tts.token++;
    cancelSpeech();
    ttsSpeak();
  }
};
$("#pl-speed").onclick = () => {
  const i = RATES.indexOf(state.settings.ttsRate);
  state.settings.ttsRate = RATES[(i + 1) % RATES.length];
  persist("settings");
  updatePlayer();
  if (tts.playing) {
    tts.token++;
    cancelSpeech();
    ttsSpeak();
  }
};
synth?.getVoices();
synth?.addEventListener?.("voiceschanged", () => {
  const body = $("#page-body");
  if (view === "settings" && $("#voice-zh", body)) fillVoiceSelects(body);
});

function fillVoiceSelects(body) {
  for (const [id, lang, key] of [["#voice-zh", "zh", "ttsZhVoice"], ["#voice-en", "en", "ttsEnVoice"]]) {
    const sel = $(id, body);
    const voices = listVoices(lang);
    const cur = state.settings[key];
    // Skip entries whose label would look identical to one already listed.
    const seen = new Set();
    const options = [];
    for (const v of voices) {
      const tags = [voiceRegion(v), voiceGender(v)].filter(Boolean).join(" · ");
      const label = `${v.name.replace(/\s*\(.*\)$/, "")}${tags ? " · " + tags : ""}`;
      if (seen.has(label) && v.voiceURI !== cur) continue;
      seen.add(label);
      options.push(`<option value="${esc(v.voiceURI)}" ${v.voiceURI === cur ? "selected" : ""}>${esc(label)}</option>`);
    }
    sel.innerHTML = options.length
      ? `<option value="">${t("voice.auto")}</option>` + options.join("")
      : `<option value="">${t(lang === "en" ? "voice.noneEn" : "voice.noneZh")}</option>`;
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && tts.playing) keepAwake(true);
});

/* ============================================================
   Sheets
   ============================================================ */

const sheet = $("#sheet");
const scrim = $("#scrim");
let onSheetClose = null;
let sheetAt = null; // where the page under the sheet was when it opened

function openSheet(title, html, { tall = false, onClose = null } = {}) {
  if (sheet.hidden) sheetAt = { y: window.scrollY, r: renderGen, p: pageGen };
  $("#sheet-title").textContent = title;
  $("#sheet-body").onclick = null; // drop the previous sheet's handler
  $("#sheet-body").innerHTML = html;
  $("#sheet-body").scrollTop = 0;
  sheet.classList.toggle("tall", tall);
  sheet.hidden = false;
  document.body.classList.add("sheet-open");
  scrim.hidden = false;
  onSheetClose = onClose;
  return $("#sheet-body");
}

function closeSheet() {
  if (sheet.contains(document.activeElement)) document.activeElement.blur();
  sheet.hidden = true;
  document.body.classList.remove("sheet-open");
  scrim.hidden = true;
  const cb = onSheetClose;
  onSheetClose = null;
  cb?.();
  restoreUnderSheet();
}

/** On phones the keyboard of a note scrolls the page behind the sheet; put it back
 *  where it was, unless the sheet took the reader somewhere else. */
let restoreTok = 0;
function restoreUnderSheet() {
  const at = sheetAt;
  sheetAt = null;
  if (!at) return;
  // Once the user touches the page again, what they do next wins.
  const tok = ++restoreTok;
  document.addEventListener("pointerdown", () => tok === restoreTok && restoreTok++, { once: true, capture: true });
  const back = () => {
    if (tok !== restoreTok || !sheet.hidden || at.r !== renderGen || at.p !== pageGen || Math.abs(window.scrollY - at.y) < 2) return;
    suppressScrollSave = true;
    window.scrollTo(0, at.y);
    requestAnimationFrame(() => (suppressScrollSave = false));
  };
  back();
  // The keyboard closes with an animation and can move the page once more.
  setTimeout(back, 120);
  setTimeout(back, 450);
}

scrim.onclick = closeSheet;
$("#sheet-close").onclick = closeSheet;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !sheet.hidden) closeSheet();
});

let toastTimer;
function toast(msg, { action, onAction, ms = 1800 } = {}) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.toggle("has-act", !!action);
  if (action) {
    const b = document.createElement("button");
    b.textContent = action;
    b.onclick = () => {
      el.hidden = true;
      onAction();
    };
    el.append(b);
  }
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), ms);
}

/* Undo for deletes: take a snapshot() before deleting, then undoToast() shows
   "已删除… 撤销" for 3 seconds. 撤销 puts everything back as it was, keeping the
   same objects so pages that are open keep working. */
const UNDO_KEYS = ["marks", "ranges", "rnotes", "notes", "folders", "pray", "testi"];
const snapshot = () => JSON.stringify(UNDO_KEYS.map((k) => state[k]));
const putBackDict = (obj, saved) => {
  for (const k of Object.keys(obj)) delete obj[k];
  Object.assign(obj, saved);
};
const putBackList = (list, saved) => saved.map((x) => {
  const cur = list.find((y) => y.id === x.id);
  return cur ? Object.assign(cur, x) : x;
});
function undoToast(msg, snap, redraw) {
  const gen = pageGen;
  toast(msg, {
    ms: 3000,
    action: t("undo"),
    onAction: () => {
      const [marks, ranges, rnotes, notes, folders, pray, testi] = JSON.parse(snap);
      putBackDict(state.marks, marks);
      putBackDict(state.ranges, ranges);
      putBackDict(state.rnotes, rnotes);
      putBackDict(state.notes, notes);
      state.folders = putBackList(state.folders, folders);
      state.pray.topics = putBackList(state.pray.topics, pray.topics);
      for (const [id, items] of Object.entries(pray.extra)) {
        if (state.pray.extra[id]) state.pray.extra[id].splice(0, Infinity, ...items);
        else state.pray.extra[id] = items;
      }
      putBackDict(state.pray.notes, pray.notes);
      putBackDict(state.pray.added, pray.added || {});
      putBackDict(state.testi, testi);
      persist(...UNDO_KEYS);
      savedSet = testiMap = null;
      if (rendered) $$(".v[data-v]", chapterEl).forEach((el) => rerenderVerse(Number(el.dataset.v)));
      if (gen === pageGen && !page.hidden) (redraw || pageRedraw)?.();
      toast(t("undone"));
    },
  });
}

/* ============================================================
   Full-screen pages (bottom navigation)
   ============================================================ */

const page = $("#page");
let view = "reader"; // reader | books | chapters | pray | me | settings
let bibleView = "reader"; // last place inside the Bible tab
const NAV_OF = { reader: "bible", books: "bible", chapters: "bible", pray: "pray", me: "me", settings: "settings" };
const CHEVRON = '<svg viewBox="0 0 24 24" class="chev-r"><path d="M9 6l6 6-6 6"/></svg>';

function openPage(name, title, html, { back = null, actions = "" } = {}) {
  leaveWriter();
  prayStop();
  prayCtx = null;
  pageRedraw = null;
  here = null; // the page's opener sets it again if it can be reopened after an update
  pageGen++;
  view = name;
  if (NAV_OF[name] === "bible") bibleView = name;
  else pendingNewTab = false, (pick = null);
  if (!sheet.hidden) closeSheet();
  clearSelection();
  hideQuick();
  $("#page-title").textContent = title;
  const backBtn = $("#page-back");
  backBtn.hidden = !back;
  backBtn.onclick = back?.onClick || null;
  $("#page-back-label").textContent = back?.label || "";
  $("#page-actions").innerHTML = actions;
  if (page.hidden) {
    // Pages scroll with the window (the most reliable scrolling on iOS), so the
    // reader is hidden meanwhile; remember where the reader was.
    readerScrollY = window.scrollY;
    suppressScrollSave = true;
    document.body.classList.add("page-open");
  }
  const body = $("#page-body");
  body.onclick = null;
  body.classList.remove("ctx-open");
  body.innerHTML = html;
  page.hidden = false;
  window.scrollTo(0, 0);
  updateNav();
  return body;
}

let readerScrollY = 0;
let pageRedraw = null; // redraws the open page after a version change
let here = null; // [page, ...args] of the open page, to reopen it after an update reloads the app
let pageGen = 0; // bumped whenever a page opens, so late async work can tell it is stale

function showReader() {
  leaveWriter();
  prayStop();
  prayCtx = null;
  pageRedraw = null;
  here = null;
  pageGen++;
  view = bibleView = "reader";
  pendingNewTab = false;
  pick = null;
  pickStart = false;
  if (!page.hidden) {
    page.hidden = true;
    document.body.classList.remove("page-open");
    if (pendingReaderScroll !== null) {
      scrollReaderTo(pendingReaderScroll);
      pendingReaderScroll = null;
    } else {
      window.scrollTo(0, readerScrollY);
      requestAnimationFrame(() => (suppressScrollSave = false));
    }
  }
  updateNav();
}

function updateNav() {
  $$("#bottomnav button").forEach((b) => b.classList.toggle("on", b.dataset.nav === NAV_OF[view]));
}

$("#bottomnav").onclick = (e) => {
  const btn = e.target.closest("[data-nav]");
  if (!btn) return;
  if (!sheet.hidden) closeSheet();
  switch (btn.dataset.nav) {
    case "bible":
      // Like iOS tab bars: tapping the active tab goes back to its first screen.
      // From the reader go to this book's chapters first; tap again for the book list.
      if (view === "reader") openCurrentBook();
      else if (view === "chapters") booksFrom(chaptersBook);
      else if (view === "books") window.scrollTo({ top: 0, behavior: "smooth" });
      else if (bibleView === "reader") showReader();
      else openBooks();
      break;
    case "pray": openPrayPage(); break;
    case "me": openMePage(); break;
    case "settings": openSettings(); break;
  }
};
$("#page-actions").addEventListener("click", (e) => {
  if (e.target.closest("[data-version]")) openVersionSheet();
  const intro = e.target.closest("[data-intro]");
  if (intro) openIntro(Number(intro.dataset.intro));
});

/* ---------- Book list and chapter numbers ---------- */

let booksTestament = null;
let pendingNewTab = false;

/* 选经文: book, chapter and verse, each a tap on a tile. The three boxes on top show what is
   chosen so far and lead back to any step. */
const BOOK_GROUPS = [["law", 0, 5], ["history", 5, 17], ["wisdom", 17, 22], ["major", 22, 27], ["minor", 27, 39],
  ["gospels", 39, 43], ["acts", 43, 44], ["paul", 44, 57], ["letters", 57, 65], ["prophecy", 65, 66]];
let pick = null; // { b, c } chosen so far (c is null until a chapter is)
let pickStart = false; // the very first choice: there is no reading yet to go back to or to keep

function pickSteps(on) {
  const tab = activeTab();
  pick ||= { b: tab.b, c: tab.c };
  const here = pick.b === tab.b && pick.c === tab.c;
  const box = (step, label, value, off = false) => `<button data-step="${step}" class="${on === step ? "on" : ""}"${off ? " disabled" : ""}><small>${t(label)}</small><b>${value ?? "–"}</b></button>`;
  // the book's box: both names, English above Chinese, in place of the small label
  const book = `<button data-step="b" class="pk-book${on === "b" ? " on" : ""}"><b>${esc(BOOKS[pick.b].en)}</b><small class="zh">${esc(zhBookName(pick.b))}</small></button>`;
  return `<div class="pk-steps">${book}${box("c", "pick.chapter", pick.c)}${box("v", "pick.verse", here && on !== "v" ? tab.v : null, !pick.c)}</div>`;
}
/** The title of the chapter and verse pages: the book's English name above its Chinese one. */
function bookTitle(b, c) {
  const tail = c ? " " + c : "";
  $("#page-title").innerHTML = `<span class="pt-2"><span>${esc(BOOKS[b].en + tail)}</span><small>${esc(zhBookName(b) + tail)}</small></span>`;
}
/** A tap on one of the three boxes. */
function pickStepTap(e) {
  const step = e.target.closest("[data-step]")?.dataset.step;
  if (!step) return false;
  if (step === "b") booksFrom(pick.b);
  else if (step === "v" ? pick.c : BOOKS[pick.b].chapters === 1) openVerses(pick.b, pick.c || 1);
  else openChapters(pick.b);
  return true;
}
/** The switch at the foot of each step: open what is chosen in a new tab, and keep this one. */
function pickNewTab() {
  if (pickStart) return "";
  const tab = activeTab();
  return `<button class="pk-new" role="switch" data-newtab aria-checked="${pendingNewTab}"><span><span>${t("pick.newTab")}</span><small>${t("pick.keep", { ref: esc(refText(tab.b, tab.c)) })}</small></span><b></b></button>`;
}
function pickNewTabTap(e) {
  const el = e.target.closest("[data-newtab]");
  if (!el) return false;
  pendingNewTab = !pendingNewTab;
  el.setAttribute("aria-checked", pendingNewTab);
  if (!$("#page-back").hidden) $("#page-back-label").textContent = t(pendingNewTab ? "cancel" : "pick.back");
  if (view === "books") $("#page-title").textContent = t(pendingNewTab ? "nav.titleNewTab" : "books.title");
  return true;
}
/** Back from any step: to the reading, nothing changed. (On the very first run there is no reading yet.) */
const pickBack = (b) => !pickStart
  ? { label: t(pendingNewTab ? "cancel" : "pick.back"), onClick: () => showReader() }
  : b === undefined ? null : { label: t("books.back"), onClick: () => booksFrom(b) };

/** A book's tile: its English name above its Chinese one, whatever language the app is in. */
const tileName = (b) => `<b>${esc(BOOKS[b].en)}</b><small>${esc(zhBookName(b))}</small>`;

/** One size of letters for every book tile: the largest at which the longest name still fits. */
function fitBooks() {
  const grid = $(".pk-books");
  if (!grid) return;
  grid.style.fontSize = "";
  const range = document.createRange();
  let widest = 0;
  for (const el of grid.querySelectorAll("b")) {
    range.selectNodeContents(el);
    widest = Math.max(widest, range.getBoundingClientRect().width);
  }
  const room = grid.firstElementChild.clientWidth - 5;
  if (widest > room) grid.style.fontSize = Math.floor(parseFloat(getComputedStyle(grid).fontSize) * room / widest * 10) / 10 + "px";
}
addEventListener("resize", () => view === "books" && fitBooks());

const versionPill = () =>
  `<button class="ver-pill" data-version><svg viewBox="0 0 24 24"><path d="M3 5h8M7 3v2M5 5c0 4 3 7 6 8M9 5c0 3-2 7-6 9"/><path d="M13 21l4-10 4 10M14.5 17.5h5"/></svg><span>${esc(versionLabel())}</span></button>`;

/** Open a passage chosen from a page, in the current tab or a new one. */
function goFromPage(b, c, v = null) {
  const newTab = pendingNewTab;
  pendingNewTab = false;
  showReader();
  go(b, c, v, { flash: !!v && v > 1, newTab });
}

let search = { q: "", book: null, shown: 0 }; // kept while moving between the book list and the reader
let searchRun = 0;
const SEARCH_PAGE = 100;

function openBooks({ newTab = pendingNewTab } = {}) {
  const title = pickStart ? t("nav.start") : null;
  pendingNewTab = newTab;
  const tab = activeTab();
  booksTestament ||= BOOKS[tab.b].nt ? "nt" : "ot";
  const body = openPage("books", title || t(newTab ? "nav.titleNewTab" : "books.title"), `
    <form class="search" id="nav-search">
      ${ICON.search}
      <input id="nav-q" type="text" placeholder="${t("nav.placeholder")}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" value="${esc(search.q)}">
      <button class="clear" type="button" data-clear-search aria-label="${t("search.clear")}"${search.q ? "" : " hidden"}>${ICON.x}</button>
      <button class="go" type="submit">${t("nav.go")}</button>
    </form>
    <div id="search-results"></div>
    <div id="books-main"></div>`, {
    actions: versionPill(),
    back: title ? null : pickBack(),
  });
  const main = $("#books-main", body);
  const results = $("#search-results", body);
  const input = $("#nav-q", body);
  let hits = [];
  let re = null;

  const draw = () => {
    const recent = recentPassages(6);
    const books = booksTestament === "ot" ? BOOKS.slice(0, 39) : BOOKS.slice(39);
    const groups = BOOK_GROUPS.filter(([, a]) => (a >= 39) === (booksTestament === "nt"));
    main.innerHTML = `${pickSteps("b")}
      <div class="testament-tabs pk-kinds">${[["ot", "旧约", "舊約", "Old Testament"], ["nt", "新约", "新約", "New Testament"], ["theme", "主题", "主題", "Themes"]].map(([k, zh, zht, en]) =>
        `<button data-test="${k}" class="${booksTestament === k ? "on" : ""}"><b>${trad() || state.settings.zh === "cuvt" ? zht : zh}</b><small>${en}</small></button>`).join("")}</div>
      ${booksTestament === "theme" ? `<div id="pk-themes"></div>` : `<div class="pk-books">${groups.map(([, a, z], g) => BOOKS.slice(a, z).map((bk) =>
        `<button class="g${g}${bk.i === pick.b ? " cur" : ""}" data-b="${bk.i}">${tileName(bk.i)}</button>`).join("")).join("")}</div>
      <div class="pk-legend">${groups.map(([name], g) => `<span><i class="g${g}"></i>${t("group." + name)}</span>`).join("")}</div>
      ${recent.length ? `<div class="nav-section section-row"><span>${t("nav.recent")}</span><button class="link-btn" data-clear-recent>${t("nav.clearRecent")}</button></div>
        <div class="recent">${recent.map((h) => `<button data-recent="${vkey(h.b, h.c, h.v)}">${esc(refText(h.b, h.c, h.v > 1 ? h.v : null))}</button>`).join("")}</div>` : ""}`}
      ${pickNewTab()}`;
    booksTestament === "theme" ? drawThemes($("#pk-themes", main)) : fitBooks();
  };

  /** The matching verses: a book filter row, then the verses with the words marked. */
  const drawHits = (ref) => {
    const refCard = ref ? `<button class="search-ref" data-ref="${vkey(ref.book, ref.chapter, ref.verse || 1)}">
        <span><span class="k">${t("search.goto")}</span><span class="r">${esc(refText(ref.book, ref.chapter, ref.verse))}</span></span>${CHEVRON}</button>` : "";
    if (!re) return (results.innerHTML = refCard);
    if (!hits.length) return (results.innerHTML = refCard + `<p class="search-none">${t("search.none", { q: esc(search.q.trim()) })}</p>`);
    const perBook = new Map();
    for (const h of hits) perBook.set(h.b, (perBook.get(h.b) || 0) + 1);
    if (search.book !== null && !perBook.has(search.book)) search.book = null;
    const list = search.book === null ? hits : hits.filter((h) => h.b === search.book);
    const shown = list.slice(0, search.shown);
    const chip = (b, label, n) => `<button data-hit-book="${b}" class="${search.book === b ? "on" : ""}">${esc(label)} <small>${n}</small></button>`;
    results.innerHTML = `${refCard}
      <div class="search-count">${t("search.count", { n: hits.length })}${perBook.size > 1 ? ` · ${t("search.books", { n: perBook.size })}` : ""}</div>
      ${perBook.size > 1 ? `<div class="hit-books">${chip(null, t("search.all"), hits.length)}${[...perBook].map(([b, n]) => chip(b, bookName(b), n)).join("")}</div>` : ""}
      <div class="hit-list">${shown.map((h) => `<button class="hit" data-hit="${vkey(h.b, h.c, h.v)}">
          <span class="ref">${esc(refText(h.b, h.c, h.v))}</span>
          <span class="txt${h.lang === "en" ? " en" : ""}">${highlightHTML(h.text, re)}</span></button>`).join("")}</div>
      ${list.length > shown.length ? `<button class="btn search-more" data-more>${t("search.more", { n: list.length - shown.length })}</button>` : ""}`;
    const chips = $(".hit-books", results);
    const on = $(".hit-books .on", results);
    if (chips && on) chips.scrollLeft = on.offsetLeft - (chips.clientWidth - on.offsetWidth) / 2;
  };

  const runSearch = async () => {
    const q = input.value;
    const run = ++searchRun;
    if (q !== search.q) search = { q, book: null, shown: SEARCH_PAGE };
    search.shown ||= SEARCH_PAGE;
    $("[data-clear-search]", body).hidden = !q;
    main.hidden = !!q.trim();
    if (!q.trim()) {
      results.innerHTML = "";
      re = null;
      return;
    }
    const ref = parseRef(q);
    // "约3:16" is a reference; "约翰" or "爱" is also worth searching the text for.
    const terms = ref && /\d/.test(q) ? [] : searchTerms(q);
    re = termsRegex(terms);
    hits = [];
    if (!re) return drawHits(ref);
    const lang = hasCjk(q) || !englishVersion() ? "zh" : "en";
    const id = lang === "zh" ? state.settings.zh : englishVersion();
    const slow = setTimeout(() => run === searchRun && (results.innerHTML = `<p class="search-none">${t("search.loading")}</p>`), 150);
    try {
      const found = await searchVersion(id, terms);
      if (run !== searchRun) return;
      hits = found.map((h) => ({ ...h, lang }));
    } catch {
      if (run === searchRun) results.innerHTML = `<p class="search-none">${t("loadError")}</p>`;
      return;
    } finally {
      clearTimeout(slow);
    }
    drawHits(ref);
  };

  // A reference has done its job once opened; only word searches stay for next time.
  const goToRef = (b, c, v) => {
    clearTimeout(typing);
    search = { q: "", book: null, shown: 0 };
    goFromPage(b, c, v);
  };

  let typing;
  input.oninput = () => {
    clearTimeout(typing);
    typing = setTimeout(runSearch, 200);
  };
  $("#nav-search", body).onsubmit = (e) => {
    e.preventDefault();
    const q = input.value;
    const r = parseRef(q);
    if (r && (/\d/.test(q) || !searchTerms(q).length)) return goToRef(r.book, r.chapter, r.verse);
    clearTimeout(typing);
    runSearch().then(() => {
      if (hits.length) input.blur(); // hide the keyboard so the results can be read
      else if (r) goToRef(r.book, r.chapter, r.verse);
      else toast(t("nav.notFound"));
    });
  };
  body.onclick = (e) => {
    const el = e.target.closest("button");
    if (!el || pickStepTap(e) || pickNewTabTap(e)) return;
    if (el.dataset.clearSearch !== undefined) {
      input.value = "";
      runSearch();
      return input.focus();
    }
    if (el.closest("form")) return;
    if (el.dataset.ref) {
      const { b, c, v } = parseKey(el.dataset.ref);
      return goToRef(b, c, v > 1 ? v : null);
    }
    if (el.dataset.hit) {
      const { b, c, v } = parseKey(el.dataset.hit);
      searchHit = { b, c, re };
      return goFromPage(b, c, v);
    }
    if (el.dataset.hitBook !== undefined) {
      search.book = el.dataset.hitBook === "null" ? null : Number(el.dataset.hitBook);
      search.shown = SEARCH_PAGE;
      drawHits(parseRef(search.q));
      return;
    }
    if (el.dataset.more !== undefined) {
      search.shown += SEARCH_PAGE;
      return drawHits(parseRef(search.q));
    }
    if (el.dataset.clearRecent !== undefined) {
      state.settings.recentClearedAt = Date.now();
      persist("settings");
      return draw();
    }
    if (el.dataset.recent) {
      const { b, c, v } = parseKey(el.dataset.recent);
      return goFromPage(b, c, v);
    }
    if (el.dataset.test) {
      booksTestament = el.dataset.test;
      return draw();
    }
    if (el.dataset.theme) return openTheme(el.dataset.theme);
    if (el.dataset.newTheme !== undefined) {
      $("#pk-theme-new", main).innerHTML = folderForm();
      return $("#pk-theme-new input", main).focus();
    }
    if (el.dataset.b) {
      const b = Number(el.dataset.b);
      BOOKS[b].chapters === 1 ? openVerses(b, 1) : openChapters(b);
    }
  };
  main.onsubmit = (e) => { // ＋ 新主题: a new folder, opened to add passages to
    e.preventDefault();
    const name = $("#pk-theme-new input", main)?.value.trim();
    if (!name) return;
    const f = { id: newFolderId(), name, items: [] };
    state.folders.push(f);
    saveFolders();
    openFolder(f.id, "themes");
  };
  draw();
  if (search.q) runSearch();
}

/* 主题: passages kept ready for everyday occasions. 我的主题 are the folders of 收藏; 常用主题 come with the app. */
let topicsMod = null;
const loadTopics = () => (topicsMod ||= import("./topics.js").then((m) => m.TOPICS));
const themesPage = () => { booksTestament = "theme"; openBooks(); };

async function drawThemes(box) {
  const mine = state.folders.filter((f) => f.id !== "inbox" || f.items.length);
  const tile = (key, name, n, cls) => `<button class="${cls}" data-theme="${key}"><b>${esc(name)}</b><small>${t("theme.count", { n })}</small></button>`;
  const head = `<div class="nav-section">${t("theme.mine")}</div>
    <div class="pk-themes">${mine.map((f) => tile("f:" + f.id, folderName(f), f.items.length, "mine")).join("")}<button class="new" data-new-theme>${ICON.plus}<span>${t("theme.new")}</span></button></div>
    <div id="pk-theme-new"></div>
    <div class="nav-section">${t("theme.common")}</div>`;
  box.innerHTML = head;
  const topics = await loadTopics().catch(() => null);
  if (!box.isConnected) return;
  box.innerHTML = head + (topics
    ? `<div class="pk-themes">${topics.map((x) => tile("t:" + x.id, t("theme." + x.id), x.refs.length, "g" + (x.g + 2))).join("")}</div>`
    : `<p class="hint">${t("loadError")}</p>`);
}

/** One theme: its passages written out, to read at once, open, copy or share. */
async function openTheme(key) {
  const mineId = key.startsWith("f:") ? key.slice(2) : null;
  const folder = mineId && folderById(mineId);
  const topic = mineId ? null : (await loadTopics().catch(() => []))?.find((x) => x.id === key.slice(2));
  if (!folder && !topic) return themesPage();
  const name = folder ? folderName(folder) : t("theme." + topic.id);
  const refs = folder ? folder.items : topic.refs;
  const keep = pendingNewTab;
  const body = openPage("books", name, `<div class="th-bar">
      <button data-th="copy"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg><span>${t("theme.copyAll")}</span></button>
      <button data-th="share">${SHARE_ICON}<span>${t("theme.share")}</span></button>
      ${folder ? `<button data-th="manage">${ICON.folder}<span>${t("theme.manage")}</span></button>` : `<button data-th="save">${ICON.plus}<span>${t("theme.save")}</span></button>`}
    </div>
    <div id="th-list">${refs.length ? refs.map((k) => `<button class="th-v" data-k="${k}"><b>${esc(itemRef(k))}</b><span class="th-t"></span></button>`).join("") : emptyState(t("theme.empty"))}</div>`,
    { back: { label: t("theme.tab"), onClick: themesPage } });
  pendingNewTab = keep;
  window.scrollTo(0, 0);
  const mode = state.settings.textMode;
  const texts = new Map();
  const gen = pageGen;
  const words = (k) => { const x = texts.get(k) || {}; return [mode !== "en" && x.zh, mode !== "zh" && x.en].filter(Boolean); };
  const whole = () => [name, ...refs.map((k) => [...words(k), "— " + itemRef(k)].join("\n"))].join("\n\n");
  body.onclick = async (e) => {
    const v = e.target.closest("[data-k]");
    if (v) {
      const r = parseItem(v.dataset.k);
      return goFromPage(r.b, r.c, r.v);
    }
    switch (e.target.closest("[data-th]")?.dataset.th) {
      case "manage": return openFolder(folder.id, "themes");
      case "save": {
        let f = state.folders.find((x) => x.id !== "inbox" && x.name === name);
        if (!f) state.folders.push((f = { id: newFolderId(), name, items: [] }));
        const add = refs.filter((k) => !f.items.includes(k));
        f.items.push(...add);
        saveFolders();
        return toast(t("theme.saved", { name }));
      }
      case "share":
        if (navigator.share) {
          try { return void (await navigator.share({ text: whole() })); } catch (err) { if (err.name === "AbortError") return; }
        }
      // (no share sheet here: copy instead)
      case "copy":
        try {
          await navigator.clipboard.writeText(whole());
          toast(t("toast.copied"));
        } catch { toast(t("testi.shareFail")); }
    }
  };
  await Promise.all(refs.map(async (k) => {
    const r = parseItem(k);
    const tx = await shareTexts(r.b, r.c, [[r.v, r.to]]).catch(() => null);
    if (!tx || gen !== pageGen) return;
    texts.set(k, tx);
    const el = $(`[data-k="${k}"] .th-t`, body);
    if (el) el.innerHTML = words(k).map((w, i) => `<span class="${i || mode === "en" ? "en" : "zh"}">${esc(w)}</span>`).join("") || esc(t("loadError"));
  }));
}

let chaptersBook = 0;

/** The book list, on the testament of book b. */
function booksFrom(b) {
  booksTestament = BOOKS[b].nt ? "nt" : "ot";
  openBooks();
}

const introBtn = (b) => `<button class="page-intro-btn" data-intro="${b}"><svg viewBox="0 0 24 24"><path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H11v17H5.5A1.5 1.5 0 0 1 4 18.5zM20 4.5A1.5 1.5 0 0 0 18.5 3H13v17h5.5a1.5 1.5 0 0 0 1.5-1.5z"/></svg><span>${t("nav.intro")}</span></button>`;

function openChapters(b) {
  chaptersBook = b;
  const tab = activeTab();
  const book = BOOKS[b];
  pick ||= { b: tab.b, c: tab.c };
  if (pick.b !== b) pick = { b, c: null };
  const body = openPage("chapters", bookName(b), `${pickSteps("c")}
    <div class="chapter-grid pk-nums">${range(book.chapters).map((c) =>
      `<button data-c="${c}" class="${c === pick.c ? "cur" : ""}">${c}</button>`).join("")}</div>
    <p class="hint pk-hint">${t(b === 18 ? "intro.psalms" : "intro.chapters", { n: book.chapters })}</p>
    ${pickNewTab()}`, { back: pickBack(b), actions: introBtn(b) });
  bookTitle(b);
  body.onclick = (e) => {
    if (pickStepTap(e) || pickNewTabTap(e)) return;
    const el = e.target.closest("[data-c]");
    if (el) openVerses(b, Number(el.dataset.c));
  };
  getBook(state.settings.zh, b).catch(() => {}); // its verses are counted on the next step
  // Scroll only when the current chapter is below the first screen (Psalm 119), so 1 stays in view otherwise.
  const cur = $(".chapter-grid .cur", body);
  if (cur && cur.getBoundingClientRect().bottom > innerHeight - 90) cur.scrollIntoView({ block: "center" });
}

/** The verse numbers of a chapter: a tap opens the chapter at that verse. */
async function openVerses(b, c) {
  chaptersBook = b;
  pick = { b, c };
  const tab = activeTab();
  const body = openPage("chapters", `${bookName(b)} ${c}`, `${pickSteps("v")}
    <button class="pk-whole" data-whole>${t("pick.whole")}<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
    <div class="chapter-grid pk-nums" id="pk-verses"></div>
    ${pickNewTab()}`, { back: pickBack(b), actions: introBtn(b) });
  bookTitle(b, c);
  body.onclick = (e) => {
    if (pickStepTap(e) || pickNewTabTap(e)) return;
    if (e.target.closest("[data-whole]")) return goFromPage(b, c);
    const el = e.target.closest("[data-v]");
    if (el) goFromPage(b, c, Number(el.dataset.v));
  };
  const gen = pageGen;
  const verses = await getChapter(state.settings.zh, b, c).catch(() => null);
  if (gen !== pageGen) return;
  const here = !pendingNewTab && b === tab.b && c === tab.c;
  $("#pk-verses", body).innerHTML = verses?.length
    ? range(verses.length).map((v) => `<button data-v="${v}" class="${here && v === tab.v ? "cur" : ""}">${v}</button>`).join("")
    : `<p class="hint" style="grid-column:1/-1">${t("loadError")}</p>`;
}

/** The chapter numbers of the book being read, e.g. from 诗篇 23 straight to 诗篇 1. */
function openCurrentBook() {
  pendingNewTab = false;
  pick = null;
  const { b } = activeTab();
  BOOKS[b].chapters === 1 ? openVerses(b, 1) : openChapters(b);
}

/* ---------- Version & display sheet ---------- */

function versionLabel() {
  const s = state.settings;
  const zh = versionMeta(s.zh)?.short;
  const en = versionMeta(englishVersion())?.short;
  if (s.textMode === "zh") return zh;
  if (s.textMode === "en") return en || zh;
  return [zh, en].filter(Boolean).join(" · ");
}

function updateVersionLabels() {
  const label = versionLabel() || "";
  $("#ver-label").textContent = label;
  $$("[data-version] span").forEach((el) => (el.textContent = label));
}

function openVersionSheet() {
  const s = state.settings;
  const versions = allVersions();
  const enId = englishVersion();
  const radios = (group, items, cur) =>
    `<div class="radio-list" data-group="${group}">${items.map(([v, label]) => `<button data-v="${esc(v)}" class="${v === cur ? "on" : ""}">${esc(label)}</button>`).join("")}</div>`;
  const body = openSheet(t("ver.sheet"), `
    <div class="set-title">${t("set.display")}</div>
    ${radios("textMode", ["both", "zh", "en"].map((v) => [v, t("display." + v)]), s.textMode)}
    <div class="set-title">${t("ver.zh")}</div>
    ${radios("zh", versions.filter((v) => v.lang === "zh").map((v) => [v.id, v.name]), s.zh)}
    <div class="set-title">${t("ver.en")}</div>
    ${radios("en", versions.filter((v) => v.lang === "en").map((v) => [v.id, v.name]), enId)}`);
  body.onclick = (e) => {
    const btn = e.target.closest("[data-v]");
    if (!btn) return;
    const group = btn.closest("[data-group]").dataset.group;
    s[group] = btn.dataset.v;
    persist("settings");
    $$(`[data-group="${group}"] button`, body).forEach((x) => x.classList.toggle("on", x === btn));
    applySettings();
    if (group !== "textMode") render({ scrollTo: topVisibleVerse() || activeTab().v });
    if (group !== "textMode") pageRedraw?.();
    if (group === "zh") prefetchVersion(s.zh);
  };
}

/** Most recently read chapters, newest first, one entry per chapter. */
function recentPassages(n) {
  const seen = new Set();
  const out = [];
  const since = state.settings.recentClearedAt || 0;
  for (const h of state.history) {
    if (h.t <= since) break; // history is newest first
    if (h.p) continue; // a passage prayed, not a chapter read
    const k = `${h.b}.${h.c}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(h);
    if (out.length === n) break;
  }
  return out;
}

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

$("#btn-ref").onclick = () => { // the book's name: choose a book
  pendingNewTab = false;
  pick = null;
  booksFrom(activeTab().b);
};
$("#btn-chap").onclick = () => openCurrentBook(); // the chapter's number: choose a chapter
$("#btn-version").onclick = () => openVersionSheet();

/* ---------- Note editor ---------- */

function openNote(v) {
  const { b, c } = activeTab();
  const k = vkey(b, c, v);
  const existing = state.notes[k];
  const verseEl = chapterEl.querySelector(`.v[data-v="${v}"]`);
  const zh = verseEl?.querySelector(".zh .t")?.textContent || "";
  const en = verseEl?.querySelector(".en .t")?.textContent || "";
  const body = openSheet(t("note.title"), `
    <div class="note-ref">${esc(refText(b, c, v))} · ${esc(otherRef(b, c, v))}</div>
    <div class="note-verse">${esc(zh)}${en ? `<div class="hint" style="margin-top:4px">${esc(en)}</div>` : ""}</div>
    <textarea class="note-input" id="note-text" placeholder="${t("note.placeholder")}">${esc(existing?.text || "")}</textarea>
    <div class="note-actions">
      ${existing ? `<button class="btn danger" id="note-del">${t("delete")}</button>` : ""}
      <button class="btn" id="note-cancel">${t("cancel")}</button>
      <button class="btn primary" id="note-save">${t("save")}</button>
    </div>`);
  const ta = $("#note-text", body);
  setTimeout(() => ta.focus(), 250);
  $("#note-cancel", body).onclick = closeSheet;
  $("#note-save", body).onclick = () => {
    const text = ta.value.trim();
    const snap = snapshot();
    if (text) state.notes[k] = { text, t: Date.now() };
    else delete state.notes[k];
    persist("notes");
    closeSheet();
    rerenderVerse(v);
    clearSelection();
    if (text) toast(t("toast.noteSaved"));
    else if (existing) undoToast(t("toast.noteDeleted"), snap);
  };
  const del = $("#note-del", body);
  if (del) del.onclick = () => {
    const snap = snapshot();
    delete state.notes[k];
    persist("notes");
    closeSheet();
    rerenderVerse(v);
    clearSelection();
    undoToast(t("toast.noteDeleted"), snap);
  };
}

/** Note attached to selected words (pieces) or to an existing group g. */
function openRangeNote({ g = null, pieces = null }) {
  const existing = g ? state.rnotes[g] : null;
  const parts = g ? groupPieces(g) : pieces;
  if (!parts?.length) return;
  const first = parts[0];
  const quote = parts.map((p) => p.q).join(" … ");
  const body = openSheet(t("note.title"), `
    <div class="note-ref">${esc(refText(first.b, first.c, first.v))} · ${esc(otherRef(first.b, first.c, first.v))}</div>
    <div class="note-quote">${esc(quote)}</div>
    <textarea class="note-input" id="note-text" placeholder="${t("note.placeholder")}">${esc(existing?.text || "")}</textarea>
    <div class="note-actions">
      ${existing ? `<button class="btn danger" id="note-del">${t("delete")}</button>` : ""}
      <button class="btn" id="note-cancel">${t("cancel")}</button>
      <button class="btn primary" id="note-save">${t("save")}</button>
    </div>`);
  const ta = $("#note-text", body);
  setTimeout(() => ta.focus(), 250);
  const snap = snapshot();
  const done = (msg) => {
    persist("ranges", "rnotes");
    closeSheet();
    clearSelection();
    refreshPieces(parts);
    if (msg === "toast.noteDeleted") undoToast(t(msg), snap);
    else toast(t(msg));
  };
  $("#note-cancel", body).onclick = closeSheet;
  $("#note-save", body).onclick = () => {
    const text = ta.value.trim();
    if (!text) {
      // Nothing written on new words: nothing to save or delete
      if (!g) {
        closeSheet();
        return clearSelection();
      }
      deleteRangeNote(g);
      return done("toast.noteDeleted");
    }
    const id = g || addPieces(parts, {});
    state.rnotes[id] = { text, t: Date.now() };
    done("toast.noteSaved");
  };
  const del = $("#note-del", body);
  if (del) del.onclick = () => {
    deleteRangeNote(g);
    done("toast.noteDeleted");
  };
}

/** Menu for words that are already marked: note, colour, copy, remove. */
function openMarkMenu(g) {
  const parts = groupPieces(g);
  if (!parts.length) return;
  hideQuick();
  const first = parts[0];
  const note = state.rnotes[g];
  const cur = parts[0].hl || parts[0].ul;
  const mode = parts[0].hl ? "hl" : parts[0].ul ? "ul" : "hl";
  const body = openSheet(t("mark.title"), `
    <div class="note-ref">${esc(refText(first.b, first.c, first.v))} · ${esc(otherRef(first.b, first.c, first.v))}</div>
    <div class="note-quote">${esc(groupQuote(g))}</div>
    ${note ? `<div class="note-preview" style="margin:0 0 14px">${esc(note.text)}</div>` : ""}
    <div class="mark-colors colors">${COLORS.map((c) => `<button data-color="${c}" class="${c === cur ? "on" : ""}" aria-label="${t("color." + c)}"></button>`).join("")}</div>
    <div class="mark-actions">
      <button class="btn primary" data-do="note">${t(note ? "mark.editNote" : "mark.addNote")}</button>
      <button class="btn" data-do="copy">${t("act.copy")}</button>
      <button class="btn danger" data-do="remove">${t("mark.remove")}</button>
    </div>`);
  const touched = () => refreshPieces(parts);
  body.onclick = async (e) => {
    const color = e.target.closest("[data-color]")?.dataset.color;
    if (color) {
      for (const p of parts) state.ranges[p.id][mode] = color;
      persist("ranges");
      closeSheet();
      return touched();
    }
    switch (e.target.closest("[data-do]")?.dataset.do) {
      case "note":
        return openRangeNote({ g });
      case "copy":
        try {
          await navigator.clipboard.writeText(`${groupQuote(g)}\n— ${refText(first.b, first.c, first.v)}`);
          toast(t("toast.copied"));
        } catch {
          toast(t("toast.copyFailed"));
        }
        return closeSheet();
      case "remove": {
        const snap = snapshot();
        for (const p of parts) {
          delete state.ranges[p.id].hl;
          delete state.ranges[p.id].ul;
          if (!state.rnotes[g]) delete state.ranges[p.id];
        }
        persist("ranges");
        closeSheet();
        touched();
        undoToast(t("toast.cleared"), snap);
      }
    }
  };
}

function deleteRangeNote(g) {
  delete state.rnotes[g];
  for (const [id, r] of Object.entries(state.ranges)) {
    if (r.g === g && !r.hl && !r.ul) delete state.ranges[id];
  }
}

/* ============================================================
   New versions without closing the app
   ------------------------------------------------------------
   Checked when the app opens, every time you come back to it and every
   30 minutes. A new version is put in right away when you have just
   opened or come back to the app (and are not in the middle of something),
   quietly when the app goes to the background, and otherwise offered with
   a small "update" bar. Settings shows the version, when it was published
   and whether a newer one is waiting; tap it to check now.
   ============================================================ */

const UPD = { reg: null, ready: false, checking: false, seen: Date.now(), applying: false };

/** Never reload over a note being written, a text selection, read-aloud or an import. */
function safeToReload() {
  const a = document.activeElement;
  return !(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))
    && sheet.hidden && !document.body.classList.contains("selecting")
    && !tts.playing && !prayTts.playing && !$("#imp-ok")?.disabled;
}

function applyUpdate() {
  if (UPD.applying) return;
  UPD.applying = true;
  try {
    if (here) sessionStorage.setItem("bible.reopen", JSON.stringify(here));
  } catch {}
  location.reload();
}

/** After an update reloaded the app: back to the page that was open. */
function reopenAfterUpdate() {
  let at = null;
  try {
    at = JSON.parse(sessionStorage.getItem("bible.reopen"));
    sessionStorage.removeItem("bible.reopen");
  } catch {}
  reopen(at);
}

function reopen(at) {
  if (!Array.isArray(at)) return;
  const [name, id, k] = at;
  const topic = typeof id === "string" && prayTopic(id);
  if (name === "pray") openPrayPage();
  else if (name === "me") openMePage();
  else if (name === "folder" && typeof id === "string" && folderById(id)) openFolder(id, "me");
  else if (name === "testi" && state.testi[id]) openTesti(id, { edit: k === "edit", from: at[3] });
  else if (name === "settings") openSettings();
  else if (name === "topic" && topic) openPrayTopic(id);
  else if (name === "focus" && topic && Number.isInteger(k) && topic.vs[k]) openPrayFocus(id, k);
}

function updateFound() {
  if (UPD.ready) return;
  UPD.ready = true;
  // Just opened or came back, or not on screen: put it in now.
  if (document.hidden ? safeToReload() : Date.now() - UPD.seen < 5000 && safeToReload()) return applyUpdate();
  paintVer();
  window.WhatsNew?.offerUpdate(applyUpdate);
}

const checkUpdate = () => UPD.reg?.update().catch(() => {});

function watchForUpdates() {
  if (!("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  const hadSW = !!sw.controller;
  sw.register("sw.js", { updateViaCache: "none" }).then((r) => (UPD.reg = r)).catch((e) => console.warn("SW", e));
  // A new worker took over: it is a new version only if it is not the one this page already is
  // (the page itself may have come fresh from the server).
  sw.addEventListener("message", (e) => {
    if (e.data?.version && e.data.version !== "v" + APP_VERSION) updateFound();
  });
  sw.addEventListener("controllerchange", () => {
    if (hadSW) sw.controller?.postMessage("version");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (UPD.ready && safeToReload()) applyUpdate(); // going to the background: update unseen
    } else {
      UPD.seen = Date.now();
      if (UPD.ready && safeToReload()) return applyUpdate(); // back with an update waiting: put it in now
      checkUpdate();
    }
  });
  setInterval(() => !document.hidden && checkUpdate(), 30 * 60e3);
}

/** Settings card: app version, when it was published, and whether it is the newest. */
function verCard() {
  const when = window.WhatsNew?.updatedAt?.() || RELEASES[0].date;
  const st = UPD.ready ? `<span class="v-up">${t("upd.update")}</span>`
    : UPD.checking ? `<span class="v-chk">${t("upd.checking")}</span>`
    : `<span class="v-ok">✓ ${t("upd.latest")}</span>`;
  return `<button class="verc" id="verc"><img src="icons/icon-192.png" alt="">
    <span class="v-t"><b>${t("app.title")} v${esc(APP_VERSION)}</b><small>${esc(t("upd.published", { d: when }))}</small></span>${st}</button>`;
}

function paintVer() {
  const el = $("#verc");
  if (el) el.outerHTML = verCard();
}

document.addEventListener("click", (e) => {
  if (e.target.closest("#verc")) checkNow();
});

async function checkNow() {
  if (UPD.ready) return applyUpdate();
  if (UPD.checking) return;
  UPD.checking = true;
  paintVer();
  let coming = false;
  try {
    await Promise.race([UPD.reg?.update(), new Promise((r) => setTimeout(r, 8000))]);
    coming = !!(UPD.reg?.installing || UPD.reg?.waiting);
  } catch {}
  if (coming) {
    await new Promise((done) => {
      const end = Date.now() + 10000;
      const iv = setInterval(() => (UPD.ready || Date.now() > end) && (clearInterval(iv), done()), 200);
    });
  }
  UPD.checking = false;
  paintVer();
  if (!UPD.ready) toast(navigator.onLine ? "✓ " + t("upd.none") : t("upd.offline"));
}

/* ---------- Prayer: Scripture by topic ---------- */

const PRAY_NAV_ICON = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M12 7.5v6M9.5 10h5"/></svg>';
const PRAY_ICON = {
  bookmark: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2z"/><path d="M12 6.5v14"/></svg>',
};
/** A topic with all its passages: built-in ones first, then those the user added (mine). */
function prayTopic(id) {
  const base = PRAY_TOPICS.find((p) => p.id === id);
  const mine = (items) => (items || []).map((k) => ({ ...parseItem(k), mine: true }));
  if (base) return state.pray.extra[id]?.length ? { ...base, vs: [...base.vs, ...mine(state.pray.extra[id])] } : base;
  const u = state.pray.topics.find((x) => x.id === id);
  return u && { id: u.id, custom: true, zhs: u.name, zht: u.name, en: u.name, vs: mine(u.items) };
}
/** The list of passages the user added to a topic (made if needed). */
function topicItems(id) {
  const u = state.pray.topics.find((x) => x.id === id);
  return u ? u.items : (state.pray.extra[id] ||= []);
}
const rKey = (r) => itemKey(r.b, r.c, r.v, r.to);
const persistPray = () => persist("pray");
// Name in the interface language, and the other language as a subtitle.
const prName = (o) => (isEn() ? o.en : trad() ? o.zht : o.zhs);
const prOther = (o) => (o.custom ? "" : isEn() ? (trad() ? o.zht : o.zhs) : o.en);
const stripNotes = (s) => (s || "").replace(/（[注註]：[^）]*）/g, "");
const rangeTail = (r) => `${r.c}:${r.v}${r.to > r.v ? "–" + r.to : ""}`;

/** Both references of a passage; CSS hides one when only one language is shown. */
function prRefs(r) {
  const zh = `<span class="pr-rz">${esc(zhBookName(r.b) + " " + rangeTail(r))}</span>`;
  const en = `<span class="pr-re">${esc(enRefName(r.b) + " " + rangeTail(r))}</span>`;
  return isEn() ? en + zh : zh + en;
}

async function passageText(id, r, zh) {
  if (!id) return "";
  const ch = await getChapter(id, r.b, r.c);
  return (ch || []).slice(r.v - 1, r.to).map(stripNotes).filter(Boolean).join(zh ? "" : " ");
}

/**
 * Chinese and English text of a passage; the HTML puts each version's short name
 * after its text. Each verse is its own span, so words can be selected and marked
 * there just as in the reader (the marks are the same ones). With notes, the notes
 * on the passage follow it.
 */
async function passageData(r, { notes = false } = {}) {
  const zhId = state.settings.zh, enId = englishVersion();
  const [zc, ec] = await Promise.all([zhId ? getChapter(zhId, r.b, r.c) : null, enId ? getChapter(enId, r.b, r.c) : null]);
  const vs = (ch) => (ch ? Array.from({ length: r.to - r.v + 1 }, (_, i) => r.v + i).filter((v) => ch[v - 1]) : []);
  const z = vs(zc).map((v) => stripNotes(zc[v - 1])).join("");
  const e = vs(ec).map((v) => ec[v - 1]).join(" ");
  const tag = (id) => `<span class="pr-ver">${esc(versionMeta(id)?.short || "")}</span>`;
  const line = (ch, lang, sep) => vs(ch).map((v) => {
    const m = state.marks[vkey(r.b, r.c, v)] || {};
    return `<span class="t" data-v="${v}"${m.hl ? ` data-vh="${m.hl}"` : ""}${m.ul ? ` data-vu="${m.ul}"` : ""}>${markedHTML(r.b, r.c, v, lang, ch[v - 1], true)}</span>`;
  }).join(sep);
  const html = `${z ? `<div class="pr-z">${line(zc, "zh", "")}${tag(zhId)}</div>` : ""}${e ? `<div class="pr-e">${line(ec, "en", " ")}${tag(enId)}</div>` : ""}${notes ? passNotesHTML(r) : ""}`;
  return { z, e, html };
}

/** Notes written on words or verses of the passage, oldest first. */
function passNotesHTML(r) {
  const inside = (p) => p.b === r.b && p.c === r.c && p.v >= r.v && p.v <= r.to;
  const box = (attr, head, text) => `<button class="pr-note" ${attr}>${ICON.note}<span><span class="pr-note-h">${head}</span><span class="pr-note-t">${esc(text)}</span></span></button>`;
  const gi = groupIndex();
  const words = Object.entries(state.rnotes).filter(([g]) => gi.pieces(g).some(inside))
    .map(([g, n]) => ({ t: n.t, html: box(`data-rnote="${g}"`, `「${esc(gi.quote(g))}」 · ${shortDay(n.t)}`, n.text) }));
  const verses = [];
  for (let v = r.v; v <= r.to; v++) {
    const n = state.notes[vkey(r.b, r.c, v)];
    if (n) verses.push({ t: n.t, html: box(`data-vnote="${v}"`, `${esc(shortRef(r.b, r.c, v))} · ${shortDay(n.t)}`, n.text) });
  }
  return [...words, ...verses].sort((a, z) => a.t - z.t).map((x) => x.html).join("");
}
const loadErrorHTML = () => `<div class="pr-e">${t("loadError")}</div>`;

/* Read aloud on the prayer pages: a short list of lines, independent of the reader's player. */
const prayTts = { token: 0, playing: false, onStop: null };

function prayStop() {
  if (!prayTts.playing) return;
  prayTts.playing = false;
  prayTts.token++;
  cancelSpeech();
  const cb = prayTts.onStop;
  prayTts.onStop = null;
  cb?.();
}

/** Lines to read for zh / en text, following the display and read-aloud settings. */
function prayParts(pairs) {
  const s = state.settings;
  const mode = s.textMode !== "both" ? s.textMode : s.ttsContent;
  const parts = [];
  for (const [z, e] of pairs) {
    if (z && mode !== "en") parts.push(["zh", z]);
    if (e && mode !== "zh") parts.push(["en", e]);
  }
  return parts;
}

async function praySpeak(parts, { onDone, onStop }) {
  if (!synth) return toast(t("tts.failTitle"));
  ttsStop();
  prayStop();
  const token = ++prayTts.token;
  prayTts.playing = true;
  prayTts.onStop = onStop;
  await voicesReady();
  let i = 0;
  const next = () => {
    if (token !== prayTts.token) return;
    if (i >= parts.length) {
      prayTts.playing = false;
      prayTts.onStop = null;
      return onDone?.();
    }
    const [lang, text] = parts[i++];
    const u = utter(text, lang);
    u.onend = next;
    u.onerror = (e) => {
      if (e.error !== "interrupted" && e.error !== "canceled") next();
    };
    setTimeout(() => token === prayTts.token && synth.speak(u), Math.max(0, lastCancel + 200 - Date.now()));
  };
  next();
}

function openPrayPage() {
  const sections = PRAY_SECTIONS.map((sec, si) => {
    const items = PRAY_TOPICS.filter((p) => p.sec === si);
    return `<div class="pr-sec">${esc(prName(sec))}</div><div class="pr-grid">${items.map((p, k) => `<button class="pr-card${si === 0 ? " hl" : ""}${items.length % 2 && k === items.length - 1 ? " wide" : ""}" data-topic="${p.id}">
        <span class="pr-t">${esc(prName(p))}</span><span class="pr-s">${esc(prOther(p))}</span>
        <span class="pr-n">${p.creed ? t("pray.creedFull") : t("pray.count", { n: p.vs.length })}</span></button>`).join("")}</div>`;
  }).join("");
  const mine = state.pray.topics.map((u) => `<button class="pr-card mine" data-topic="${u.id}">
      <span class="pr-t">${esc(u.name)}</span><span class="pr-n">${t("pray.count", { n: u.items.length })}</span></button>`).join("");
  const body = openPage("pray", t("tab.pray"), `<p class="pr-intro">${t("pray.intro")}</p>
    <div class="pr-sec">${t("pray.mine")}</div><div class="pr-grid">${mine}
      <div class="pr-card pr-new" id="pr-new"><button data-newtopic>${ICON.plus}<span>${t("pray.newTopic")}</span></button></div></div>
    ${sections}`);
  here = ["pray"];
  body.onclick = (e) => {
    if (e.target.closest("[data-newtopic]")) {
      $("#pr-new", body).innerHTML = topicForm();
      return $("#pr-new input", body).focus();
    }
    const el = e.target.closest("[data-topic]");
    if (el) openPrayTopic(el.dataset.topic);
  };
  body.onsubmit = (e) => {
    e.preventDefault();
    const name = $("#pr-new input", body).value.trim();
    if (!name) return;
    const id = newTopicId();
    state.pray.topics.push({ id, name, items: [] });
    persistPray();
    openPrayTopic(id);
  };
}

const topicForm = (value = "") => `<form class="fav-form"><input maxlength="60" placeholder="${t("pray.topicName")}" value="${esc(value)}" enterkeyhint="done">
  <button class="btn primary">${t(value ? "save" : "fav.create")}</button></form>`;

/** Rename or delete a topic of the user's own. */
function openTopicEdit(id) {
  const u = state.pray.topics.find((x) => x.id === id);
  const body = openSheet(t("pray.editTopic"), `${topicForm(u.name)}
    <div class="fav-del"><button class="btn danger" data-del-topic>${t("pray.deleteTopic")}</button></div>`);
  body.onsubmit = (e) => {
    e.preventDefault();
    const name = $("input", body).value.trim();
    if (!name) return;
    u.name = name;
    persistPray();
    closeSheet();
    openPrayTopic(id);
  };
  body.onclick = (e) => {
    if (!e.target.closest("[data-del-topic]") || !confirm(t("pray.deleteConfirm", { name: u.name }))) return;
    state.pray.topics = state.pray.topics.filter((x) => x !== u);
    for (const k of Object.keys(state.pray.notes)) if (k.startsWith(id + "|")) delete state.pray.notes[k];
    for (const k of Object.keys(state.pray.added)) if (k.startsWith(id + "|")) delete state.pray.added[k];
    persistPray();
    closeSheet();
    openPrayPage();
  };
}

/* ---------- 小记: a side note on a passage in a topic, written in place ---------- */

const snKey = (id, r) => `${id}|${rKey(r)}`;
function snHTML(key) {
  const n = state.pray.notes[key];
  if (!n) return `<button class="pr-sn-add" data-sn-edit>${ICON.plus}<span>${t("pray.sideNote")}</span></button>`;
  return `<button class="pr-sn-box${n.done ? " done" : ""}" data-sn-edit>
    <span class="pr-sn-h">${t("pray.sideNote")} · ${shortDay(n.t)}${n.done ? `<span class="pr-sn-ok">✓ ${t("pray.answered")}</span>` : ""}</span>
    <span class="pr-sn-t">${esc(n.text)}</span></button>`;
}
/** Open the side note in el for writing; it is kept when you tap 完成 or leave it. */
function editSideNote(el) {
  if (el.querySelector("textarea")) return;
  const key = el.dataset.sn;
  const n = state.pray.notes[key];
  el.innerHTML = `<textarea class="pr-sn-in" rows="3" placeholder="${t("pray.snPh")}">${esc(n?.text || "")}</textarea>
    <div class="pr-sn-row"><label class="pr-sn-done"><input type="checkbox"${n?.done ? " checked" : ""}><span>${t("pray.answered")}</span></label>
    <button class="btn primary" data-sn-save>${t("act.done")}</button></div>`;
  const ta = el.querySelector("textarea");
  const box = el.querySelector("input");
  const save = () => {
    if (!el.querySelector("textarea")) return;
    const text = ta.value.trim();
    if (!text && n && state.pray.notes[key]) undoToast(t("toast.noteDeleted"), snapshot());
    if (!text) delete state.pray.notes[key];
    else {
      const same = n && n.text === text;
      const done = box.checked ? n?.done || Date.now() : undefined;
      state.pray.notes[key] = { text, t: same ? n.t : Date.now(), ...(done ? { done } : {}) };
    }
    persistPray();
    el.innerHTML = snHTML(key);
  };
  el.querySelector("[data-sn-save]").onclick = (e) => { e.stopPropagation(); save(); };
  // Leaving the box keeps what was written; its own checkbox and button don't count
  // (iOS doesn't focus a tapped checkbox, so remember touches inside the box).
  const opened = Date.now();
  let touched = 0;
  el.onpointerdown = () => (touched = Date.now());
  // (No onfocusout property in every browser: swap the listener by hand.)
  if (el._snOut) el.removeEventListener("focusout", el._snOut);
  el._snOut = (e) => {
    if (el.contains(e.relatedTarget)) return;
    const inside = touched > opened && Date.now() - touched < 400;
    setTimeout(() => !el.contains(document.activeElement) && !inside && save(), 0);
  };
  el.addEventListener("focusout", el._snOut);
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}

/* Which passages a topic shows, and in what order (kept while the app is open). */
const prayView = { show: "all", sort: "order" };
const PRAY_SHOWS = ["all", "notes", "nonotes", "answered"];
const PRAY_SORTS = ["order", "addNew", "addOld", "noteNew", "noteOld"];
const prayTests = (id) => {
  const note = (r) => state.pray.notes[snKey(id, r)];
  return { all: () => true, notes: (r) => note(r), nonotes: (r) => !note(r), answered: (r) => note(r)?.done };
};
/** When a passage was put in a topic (0: it came with the topic, or before times were kept). */
const addedAt = (id, r) => state.pray.added[snKey(id, r)] || 0;
function markAdded(id, items) {
  for (const k of items) state.pray.added[`${id}|${k}`] = Date.now();
}
/** The passages of a topic (their numbers) as the filter and sort show them; 逐段默念 follows it.
 *  Topics under 3 passages have no filter. */
function prayOrder(id) {
  const vs = prayTopic(id)?.vs || [];
  const all = vs.map((r, k) => k);
  if (vs.length < 3) return all;
  let ks = all.filter((k) => prayTests(id)[prayView.show](vs[k]));
  const sort = prayView.sort;
  if (sort === "noteNew" || sort === "noteOld") {
    // Passages without a 小记 go last, in their own order.
    const when = (k) => state.pray.notes[snKey(id, vs[k])]?.t;
    const dir = sort === "noteNew" ? -1 : 1;
    ks = ks.sort((a, z) => (when(a) && when(z) ? dir * (when(a) - when(z)) : when(a) ? -1 : when(z) ? 1 : a - z));
  } else if (sort === "addNew" || sort === "addOld") {
    // The topic's own passages count as the oldest.
    const dir = sort === "addNew" ? -1 : 1;
    ks = ks.sort((a, z) => dir * (addedAt(id, vs[a]) - addedAt(id, vs[z])) || a - z);
  }
  return ks;
}

function openPrayTopic(id) {
  const p = prayTopic(id);
  if (!p) return openPrayPage();
  if (p.creed) return openCreed();
  const more = p.custom ? `<button class="page-more" id="topic-more" aria-label="${t("pray.editTopic")}">${ICON.more}</button>` : "";
  const body = openPage("pray", prName(p), `<button class="pr-start" data-k="0"${p.vs.length ? "" : " hidden"}>${PLAY_ICON}<span>${t("pray.start")}</span></button>
    <div class="pr-filter" id="pr-filter" hidden></div>
    <div id="pr-list"></div><div id="pr-mine" class="pr-mine"></div>
    <form class="fav-form pr-addf"><input id="pr-ref" placeholder="${t("fav.addPh")}" enterkeyhint="done" autocomplete="off">
      <button class="btn primary">${t("fav.add")}</button></form>`,
    { back: { label: t("tab.pray"), onClick: openPrayPage }, actions: versionPill() + more });
  here = ["topic", id];
  $("#topic-more")?.addEventListener("click", () => openTopicEdit(id));
  const card = (r, k, html, fixed) => `<div class="pr-v" role="button" tabindex="0" data-k="${k}"${r.mine ? ` data-id="${rKey(r)}"` : ""}>
      <div class="pr-ref">${r.mine && !fixed ? `<span class="drag" aria-label="${t("fav.drag")}">${ICON.drag}</span>` : ""}${prRefs(r)}</div>${html}
      <div class="pr-foot">${r.mine ? `<span class="pr-tag">${t("pray.mineTag")}${addedAt(id, r) ? " · " + shortDay(addedAt(id, r)) : ""}</span><button class="pr-rm" data-rm="${k}" aria-label="${t("pray.remove")}">${ICON.trash}</button>` : ""}
        <button class="pr-save${isSaved(rKey(r)) ? " on" : ""}" data-save="${k}" aria-label="${t("act.bookmark")}">${PRAY_ICON.bookmark}</button></div>
      <div class="pr-sn" data-sn="${snKey(id, r)}">${snHTML(snKey(id, r))}</div></div>`;
  let cur = p;
  const fill = async () => {
    const gen = pageGen;
    cur = prayTopic(id);
    const rows = await Promise.all(cur.vs.map((r) => passageData(r).then((d) => d.html, loadErrorHTML)));
    if (gen !== pageGen) return;
    $(".pr-start", body).hidden = !cur.vs.length;
    // Filter and sort; the cards keep their own number (data-k) for taps.
    const test = prayTests(id);
    const fb = $("#pr-filter", body);
    fb.hidden = cur.vs.length < 3;
    fb.innerHTML = `<div class="pr-chips">${PRAY_SHOWS.map((f) => `<button class="chip${prayView.show === f ? " on" : ""}" data-show="${f}">${t("pray.f." + f)}<span class="n">${cur.vs.filter(test[f]).length}</span></button>`).join("")}</div>
      <div class="pr-sortrow"><span class="pr-count">${t("pray.f.count", { n: prayOrder(id).length })}</span>
      <label class="pr-sort${prayView.sort !== "order" ? " on" : ""}">${ICON.sort}<span>${t("pray.s." + prayView.sort)}</span>${ICON.chevronDown}
        <select id="pr-sort" aria-label="${t("pray.sortBy")}">
        ${PRAY_SORTS.map((o) => `<option value="${o}"${prayView.sort === o ? " selected" : ""}>${t("pray.s." + o)}</option>`).join("")}</select></label></div>`;
    $("#pr-sort", fb).onchange = (e) => {
      prayView.sort = e.target.value;
      fill();
    };
    const plain = prayView.show === "all" && prayView.sort === "order";
    const ks = prayOrder(id);
    $(".pr-start", body).hidden = !ks.length;
    if (!plain && !fb.hidden) {
      $("#pr-list", body).innerHTML = ks.map((k) => card(cur.vs[k], k, rows[k], true)).join("")
        || `<div class="empty-state">${t("pray.f.none")}</div>`;
      $("#pr-mine", body).innerHTML = "";
      return;
    }
    const own = cur.vs.filter((r) => !r.mine).length;
    $("#pr-list", body).innerHTML = cur.vs.slice(0, own).map((r, k) => card(r, k, rows[k])).join("")
      || (cur.custom && !cur.vs.length ? `<div class="empty-state">${t("pray.emptyTopic")}</div>` : "");
    $("#pr-mine", body).innerHTML = cur.vs.slice(own).map((r, i) => card(r, own + i, rows[own + i])).join("");
  };
  sortable($("#pr-mine", body), (keys) => {
    const items = topicItems(id);
    if (keys.length === items.length && keys.every((k) => items.includes(k))) items.splice(0, items.length, ...keys);
    persistPray();
    fill();
  });
  pageRedraw = fill;
  body.onclick = (e) => {
    const show = e.target.closest("[data-show]")?.dataset.show;
    if (show) {
      prayView.show = show;
      return fill();
    }
    if (e.target.closest(".pr-filter")) return;
    const sn = e.target.closest(".pr-sn");
    if (sn) {
      if (e.target.closest("[data-sn-edit]")) editSideNote(sn);
      return;
    }
    if (e.target.closest(".drag")) return;
    const rm = e.target.closest("[data-rm]");
    if (rm) {
      const r = cur.vs[Number(rm.dataset.rm)];
      const key = snKey(id, r);
      const snap = snapshot();
      const items = topicItems(id);
      items.splice(items.indexOf(rKey(r)), 1);
      delete state.pray.notes[key];
      delete state.pray.added[key];
      persistPray();
      fill();
      return undoToast(t("fav.removed", { ref: itemRef(rKey(r)) }), snap, fill);
    }
    const sv = e.target.closest("[data-save]");
    if (sv) {
      const k = rKey(cur.vs[Number(sv.dataset.save)]);
      return openSavePicker([k], () => {
        sv.classList.toggle("on", isSaved(k));
        if (rendered) render({ scrollTo: topVisibleVerse() || activeTab().v });
      });
    }
    if (e.target.closest(".pr-start")) {
      const ks = prayOrder(id);
      return ks.length && openPrayFocus(id, ks[0]);
    }
    const el = e.target.closest("[data-k]");
    if (el && !e.target.closest("form")) openPrayFocus(id, Number(el.dataset.k));
  };
  body.onsubmit = async (e) => {
    e.preventDefault();
    const input = $("#pr-ref", body);
    const k = await parseItemRef(input.value);
    if (!k) return toast(t("fav.badRef"));
    if (cur.vs.some((r) => rKey(r) === k)) return toast(t("pray.already"));
    topicItems(id).push(k);
    markAdded(id, [k]);
    persistPray();
    input.value = "";
    toast(t("fav.added", { ref: itemRef(k) }));
    fill();
  };
  fill();
}

/** One passage at a time, large, with read-aloud, bookmark and a link to its chapter. */
function openPrayFocus(id, k, { autoplay = false, order } = {}) {
  const p = prayTopic(id);
  const r = p.vs[k];
  // The passages in the order the topic page shows them (filtered and sorted); a
  // passage outside it (opened from 历史 or 笔记) walks the whole topic instead.
  if (!order) order = prayOrder(id);
  if (!order.includes(k)) order = p.vs.map((_, j) => j);
  const pos = order.indexOf(k);
  const n = order.length;
  const item = itemKey(r.b, r.c, r.v, r.to);
  const body = openPage("pray", `${pos + 1} / ${n}`, `<div class="pr-focus">
      ${n > 1 ? `<div class="pr-prog">${order.map((j) => `<i class="${j === k ? "on" : ""}"></i>`).join("")}</div>` : ""}
      <div class="pr-ref">${prRefs(r)}</div>
      <div id="pr-before" class="pr-ctx"></div><div id="pr-text"></div>
      <div class="pr-sn pr-sn-focus" data-sn="${snKey(id, r)}">${snHTML(snKey(id, r))}</div>
      <div id="pr-after" class="pr-ctx"></div>
      <p class="pr-hint">${t("pray.selectHint")}</p></div>
    <div class="pr-ctl"><div class="pr-tools">
      <button data-act="bm"></button>
      <button class="pr-play" data-act="play"></button>
      <button data-act="ctx">${PRAY_ICON.book}<span>${t("pray.context")}</span></button>
      <button data-act="img">${IMAGE_ICON}<span>${t("act.image")}</span></button></div>
      <div class="pr-nav"><button data-act="prev"${pos ? "" : " disabled"}>${t("pray.prev")}</button>
      <button class="next" data-act="next">${t(pos === n - 1 ? "pray.done" : "pray.next")}</button></div></div>`,
    { back: { label: prName(p), onClick: () => openPrayTopic(id) } });
  here = ["focus", id, k];
  prayCtx = r;
  recordPrayer(id, k, r);
  const bm = $('[data-act="bm"]', body);
  const play = $('[data-act="play"]', body);
  const drawBm = () => {
    const on = isSaved(item);
    bm.classList.toggle("on", on);
    bm.innerHTML = `${PRAY_ICON.bookmark}<span>${t(on ? "act.unbookmark" : "act.bookmark")}</span>`;
  };
  const drawPlay = () => {
    play.innerHTML = `${prayTts.playing ? PAUSE_ICON : PLAY_ICON}<span>${t(prayTts.playing ? "pl.pause" : "nav.read")}</span>`;
  };
  let pairs = [];
  const fill = async () => {
    const gen = pageGen;
    const d = await passageData(r, { notes: true }).catch(() => null);
    if (gen !== pageGen) return;
    // Redrawing would drop a selection being made; the marks are redrawn after it.
    if (textPieces.length && !getSelection().isCollapsed) return;
    $("#pr-text", body).innerHTML = d ? d.html : loadErrorHTML();
    pairs = d ? [[d.z, d.e]] : [];
  };
  const step = (to) => {
    if (to >= 0 && to < n) openPrayFocus(id, order[to], { autoplay: prayTts.playing, order });
    else if (to >= n) openPrayTopic(id);
  };
  const start = () => praySpeak(prayParts(pairs), {
    onDone: () => (pos < n - 1 ? openPrayFocus(id, order[pos + 1], { autoplay: true, order }) : drawPlay()),
    onStop: drawPlay,
  }).then(drawPlay);
  pageRedraw = fill;
  body.onclick = (e) => {
    const sn = e.target.closest(".pr-sn");
    if (sn) {
      if (e.target.closest("[data-sn-edit]")) editSideNote(sn);
      return;
    }
    const rnote = e.target.closest("[data-rnote]");
    if (rnote) return openRangeNote({ g: rnote.dataset.rnote });
    const vnote = e.target.closest("[data-vnote]");
    if (vnote) {
      showReader();
      return go(r.b, r.c, Number(vnote.dataset.vnote), { flash: true });
    }
    if (e.target.closest("#pr-text")) {
      if (!getSelection().isCollapsed) return;
      if (textPieces.length) return clearSelection();
      const marked = e.target.closest(".r[data-g]");
      if (marked) return openMarkMenu(marked.dataset.g);
    }
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "bm") {
      openSavePicker([item], () => {
        drawBm();
        if (rendered) render({ scrollTo: topVisibleVerse() || activeTab().v });
      });
    } else if (act === "play") {
      prayTts.playing ? prayStop() : start();
      drawPlay();
    } else if (act === "ctx") {
      toggleContext(r, body);
    } else if (act === "img") {
      openShareImage(r.b, r.c, range(r.to - r.v + 1).map((i) => r.v + i - 1));
    } else if (act === "chapter") {
      showReader();
      go(r.b, r.c, r.v, { flash: true });
    } else if (act === "prev") step(pos - 1);
    else if (act === "next") step(pos + 1);
  };
  onSwipe(body, (dir) => view === "pray" && $(".pr-focus", body) && pos + dir >= 0 && pos + dir < n && step(pos + dir));
  drawBm();
  drawPlay();
  fill().then(() => autoplay && start());
}

/** The verses around a passage, shown in place above and below it; tap again to fold them away. */
async function toggleContext(r, body) {
  const before = $("#pr-before", body), after = $("#pr-after", body);
  const label = $('[data-act="ctx"] span', body);
  if (before.innerHTML || after.innerHTML) {
    before.innerHTML = after.innerHTML = "";
    body.classList.remove("ctx-open");
    label.textContent = t("pray.context");
    return;
  }
  const gen = pageGen;
  const zhId = state.settings.zh, enId = englishVersion();
  const [zh, en] = await Promise.all([getChapter(zhId, r.b, r.c), enId ? getChapter(enId, r.b, r.c) : null]).catch(() => [null, null]);
  if (gen !== pageGen || !zh) return;
  const N = 3, a = Math.max(1, r.v - N), z = Math.min(zh.length, r.to + N);
  const verse = (v) => `<div class="pr-cv"><sup>${v}</sup><span class="pr-cz">${esc(stripNotes(zh[v - 1]))}</span>${en?.[v - 1] ? `<span class="pr-ce">${esc(en[v - 1])}</span>` : ""}</div>`;
  const verses = (from, to) => { let h = ""; for (let v = from; v <= to; v++) if (zh[v - 1]) h += verse(v); return h; };
  before.innerHTML = `<div class="pr-ctx-h">${esc(bookName(r.b))} ${r.c}:${a}–${z}</div>${verses(a, r.v - 1)}`;
  after.innerHTML = `${verses(r.to + 1, z)}<button class="pr-ctx-all" data-act="chapter">${t("pray.wholeChapter")} ›</button>`;
  body.classList.add("ctx-open");
  label.textContent = t("pray.hideContext");
  // Keep the prayer passage in view, with the verses before it above.
  const top = $("#pr-text", body).getBoundingClientRect().top + window.scrollY - 140;
  window.scrollTo({ top: Math.max(0, top) });
}

function openCreed() {
  const p = prayTopic("creed");
  const zh = CREED[trad() ? "zht" : "zhs"];
  const lines = zh.map((z, i) => `<div class="pr-cl"><div class="pr-z">${esc(z)}</div><div class="pr-e">${esc(CREED.en[i])}</div></div>`).join("");
  const title = isEn() ? [p.en, prOther(p)] : [prName(p), p.en];
  const body = openPage("pray", prName(p), `<button class="pr-start" data-act="play"></button>
    <div class="pr-v pr-creed"><div class="pr-ref"><span class="${isEn() ? "pr-re" : "pr-rz"}">${esc(title[0])}</span><span class="${isEn() ? "pr-rz" : "pr-re"}">${esc(title[1])}</span></div>
    ${lines}<div class="pr-src">${t("pray.creedSource")}</div></div>`,
    { back: { label: t("tab.pray"), onClick: openPrayPage } });
  here = ["topic", "creed"];
  const btn = $('[data-act="play"]', body);
  const draw = () => (btn.innerHTML = prayTts.playing ? `${PAUSE_ICON}<span>${t("pray.stop")}</span>` : `${PLAY_ICON}<span>${t("nav.read")}</span>`);
  body.onclick = (e) => {
    if (!e.target.closest('[data-act="play"]')) return;
    if (prayTts.playing) prayStop();
    else praySpeak(prayParts(zh.map((z, i) => [z, CREED.en[i]])), { onDone: draw, onStop: draw }).then(draw);
    draw();
  };
  draw();
}

/* ---------- Notes, bookmarks and history pages ---------- */

/** Shared taps on list pages: open a passage, or delete a row. */
function listClicks(body, redraw) {
  body.onclick = (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      e.stopPropagation();
      const [kind, k] = del.dataset.del.split("|");
      const snap = snapshot();
      if (kind === "note") delete state.notes[k];
      if (kind === "rnote") deleteRangeNote(k);
      if (kind === "mark") delete state.marks[k];
      if (kind === "sn") delete state.pray.notes[k.replace("~", "|")];
      if (kind === "rmark") {
        for (const p of groupPieces(k)) {
          delete state.ranges[p.id].hl;
          delete state.ranges[p.id].ul;
          if (!state.rnotes[k]) delete state.ranges[p.id];
        }
      }
      persist("notes", "marks", "ranges", "rnotes", "pray");
      redraw();
      if (rendered) render({ scrollTo: topVisibleVerse() || activeTab().v });
      undoToast(t(kind.endsWith("mark") ? "toast.cleared" : "toast.noteDeleted"), snap, redraw);
      return;
    }
    const pray = e.target.closest("[data-pray]");
    if (pray) {
      const [id, k, item] = pray.dataset.pray.split("|");
      // Passages can be added or removed since; find this one again, or open its chapter.
      const vs = prayTopic(id)?.vs || [];
      const at = rKey(vs[Number(k)] || {}) === item ? Number(k) : vs.findIndex((r) => rKey(r) === item);
      if (at >= 0) return openPrayFocus(id, at);
      const { b, c, v } = parseItem(item);
      showReader();
      return go(b, c, v, { flash: true });
    }
    const open = e.target.closest("[data-open]");
    if (open) {
      const { b, c, v } = parseKey(open.dataset.open);
      showReader();
      go(b, c, v, { flash: true });
    }
  };
}

const LIB_TABS = ["notes", "testi", "marks", "bookmarks", "history"];

let meQuery = ""; // the search on 我的, kept while moving between pages

/** 我的: notes, testimonies, highlights, bookmarks and history on one page, one segment each, and a search over them. */
function openMePage() {
  const body = openPage("me", t("tab.me"), `<div class="msearch">${ICON.search}<input id="me-q" type="search" enterkeyhint="search" autocomplete="off"
      placeholder="${t("me.searchPh")}" aria-label="${t("me.searchPh")}"><button class="x" id="me-qx" aria-label="${t("me.clear")}" hidden>✕</button></div>
    <div id="lib-list"></div>
    <div class="lib-dock"><div class="seg full" id="lib-seg">
      ${LIB_TABS.map((id) => `<button data-tab="${id}">${t("lib." + id)}</button>`).join("")}
    </div></div>`);
  here = ["me"];
  const list = $("#lib-list", body), input = $("#me-q", body), x = $("#me-qx", body);
  input.value = meQuery;
  const draw = () => {
    const cur = LIB_TABS.includes(state.settings.libTab) ? state.settings.libTab : "notes";
    const q = meQuery.trim();
    x.hidden = !meQuery;
    body.classList.toggle("me-searching", !!q);
    // The tabs sit at the bottom, above the navigation, where the thumb reaches them.
    $$("#lib-seg [data-tab]", body).forEach((el) => el.classList.toggle("on", !q && el.dataset.tab === cur));
    list.onclick = list.onsubmit = null;
    if (q) return drawFound(list, q);
    ({ notes: drawNotes, testi: drawTesti, marks: drawMarks, bookmarks: drawFolders, history: drawHistory })[cur](list);
  };
  const pick = (id) => {
    state.settings.libTab = id;
    persist("settings");
    meQuery = input.value = "";
    draw();
  };
  $("#lib-seg", body).onclick = (e) => {
    const el = e.target.closest("[data-tab]");
    if (el) pick(el.dataset.tab);
  };
  let timer;
  input.oninput = () => {
    meQuery = input.value;
    clearTimeout(timer);
    timer = setTimeout(draw, 160);
  };
  input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); }; // (returning false would cancel the key)
  x.onclick = (e) => {
    e.stopPropagation();
    meQuery = input.value = "";
    draw();
  };
  listClicks(body, draw);
  onSwipe(body, (dir) => {
    if (view !== "me" || !list.isConnected || meQuery.trim()) return; // (a folder or testimony is "me" too)
    const i = LIB_TABS.indexOf(state.settings.libTab || "notes") + dir;
    if (i >= 0 && i < LIB_TABS.length) pick(LIB_TABS[i]);
  });
  draw();
}

/** Search results on 我的: notes, testimonies, marks, prayer notes and folders that have every word. */
async function drawFound(list, q) {
  const terms = searchTerms(q);
  const re = termsRegex(terms);
  if (!re) return (list.innerHTML = "");
  const gen = pageGen, query = meQuery;
  const has = (...texts) => {
    const all = texts.filter(Boolean).join("\n").toLowerCase();
    return terms.every((w) => all.includes(w.toLowerCase()));
  };
  const hl = (s) => highlightHTML(s, re);
  const refs = (b, c, v) => `${refText(b, c, v)} ${otherRef(b, c, v)}`;
  const notes = [], testis = [], marks = [], prays = [], folders = [];
  const gi = groupIndex();
  for (const [k, n] of Object.entries(state.notes)) {
    const { b, c, v } = parseKey(k);
    if (has(n.text, refs(b, c, v))) notes.push({ t: n.t, html: `<button class="main" data-open="${k}" style="text-align:left">
      <div class="ref">${hl(refText(b, c, v))} <span class="hint">· ${fmtDate(n.t)}</span></div><div class="sub note">${hl(n.text)}</div></button>` });
  }
  for (const [g, n] of Object.entries(state.rnotes)) {
    const first = gi.pieces(g)[0];
    if (!first) continue;
    const quote = gi.quote(g);
    if (has(n.text, quote, refs(first.b, first.c, first.v))) notes.push({ t: n.t, html: `<button class="main" data-open="${vkey(first.b, first.c, first.v)}" style="text-align:left">
      <div class="ref">${hl(refText(first.b, first.c, first.v))} <span class="hint">· ${fmtDate(n.t)}</span></div>
      <div class="sub quote">${hl(quote)}</div><div class="sub note">${hl(n.text)}</div></button>` });
  }
  for (const [key, n] of Object.entries(state.pray.notes)) {
    const [id, item] = key.split("|");
    const p = prayTopic(id);
    if (!p || !has(n.text, prName(p), prOther(p), itemRef(item), itemOtherRef(item))) continue;
    prays.push({ t: n.t, html: `<button class="main" data-pray="${esc(id)}|-1|${item}" style="text-align:left">
      <div class="ref"><span class="h-pray">${PRAY_NAV_ICON}</span>${hl(prName(p))} · ${hl(itemRef(item))}${n.done ? ` <span class="m-tag">✓ ${t("pray.answered")}</span>` : ""}</div>
      <div class="sub note">${hl(n.text)}</div></button>` });
  }
  for (const [id, x] of Object.entries(state.testi)) {
    const words = plain(x.text);
    if (!has(x.title, words, ...x.refs.flatMap((k) => [itemRef(k), itemOtherRef(k)]))) continue;
    // A long testimony starts a little before the first word found
    re.lastIndex = 0;
    const at = re.exec(words)?.index ?? 0;
    testis.push({ t: x.t, html: `<button class="main" data-testi="${id}" style="text-align:left">
      <div class="ref"><span class="h-pray">${ICON.heart}</span>${hl(testiTitle(x))} <span class="hint">· ${testiDay(x.day)}</span></div>
      <div class="sub quote">${hl((at > 30 ? "…" : "") + words.slice(at > 30 ? at - 16 : 0).slice(0, 200))}</div>
      ${x.refs.length ? `<div class="sub">${hl(x.refs.map(itemRef).join("、"))}</div>` : ""}</button>` });
  }
  for (const f of state.folders) {
    if (has(folderName(f))) folders.push({ t: 0, html: `<button class="main" data-folder="${f.id}" style="text-align:left"><div class="ref">${hl(folderName(f))}</div>
      <div class="sub">${t("fav.count", { n: f.items.length })}</div></button><span class="fav-go">${ICON.chevron}</span>` });
  }
  const dot = (m) => `<span class="dot" style="${m.hl ? `background:var(--hl-${m.hl})` : `border:2px solid var(--ul-${m.ul})`}"></span>`;
  const groups = new Map();
  for (const r of Object.values(state.ranges)) if ((r.hl || r.ul) && !groups.has(r.g)) groups.set(r.g, r);
  for (const [g, r] of groups) {
    const quote = gi.quote(g);
    if (has(quote, refs(r.b, r.c, r.v))) marks.push({ t: r.t, html: `${dot(r)}<button class="main" data-open="${vkey(r.b, r.c, r.v)}" style="text-align:left">
      <div class="ref">${hl(refText(r.b, r.c, r.v))}</div><div class="sub quote">${hl(quote)}</div></button>` });
  }
  // Whole verses marked: their words come from the Bible text.
  const zhId = state.settings.zh, enId = englishVersion();
  for (const [k, m] of Object.entries(state.marks)) {
    if (!m.hl && !m.ul) continue;
    const { b, c, v } = parseKey(k);
    const [zc, ec] = await Promise.all([zhId ? getChapter(zhId, b, c).catch(() => null) : null, enId ? getChapter(enId, b, c).catch(() => null) : null]);
    if (gen !== pageGen || query !== meQuery) return;
    const zh = stripNotes(zc?.[v - 1] || ""), en = ec?.[v - 1] || "";
    if (!has(zh, en, refs(b, c, v))) continue;
    // Show the language the words were found in
    let text = !zh || (!has(zh, refs(b, c, v)) && has(en, refs(b, c, v))) ? en : zh;
    // A long verse starts a little before the first word found, so it shows in the two lines
    re.lastIndex = 0;
    const at = re.exec(text)?.index ?? 0;
    const lead = hasCjk(text) ? 16 : 40;
    if (at > lead + 8) text = "…" + text.slice(at - lead).replace(/^\S*\s/, (w) => (hasCjk(text) ? w : ""));
    marks.push({ t: m.t || 0, html: `${dot(m)}<button class="main" data-open="${k}" style="text-align:left">
      <div class="ref">${hl(refText(b, c, v))}</div><div class="sub">${hl(text)}</div></button>` });
  }
  if (gen !== pageGen || query !== meQuery) return;
  const section = (key, items) => (items.length ? `<div class="day">${t(key)} · ${items.length}</div>
    <ul class="list">${items.sort((a, z) => z.t - a.t).map((i) => `<li><div class="row">${i.html}</div></li>`).join("")}</ul>` : "");
  const html = section("lib.notes", notes) + section("lib.testi", testis) + section("lib.marks", marks) + section("me.prayNotes", prays) + section("lib.bookmarks", folders);
  list.innerHTML = html || emptyState(t("me.none", { q: esc(q) }));
  list.onclick = (e) => {
    const fo = e.target.closest("[data-folder]");
    if (fo) return openFolder(fo.dataset.folder, "me");
    const te = e.target.closest("[data-testi]");
    if (te) openTesti(te.dataset.testi);
  };
}

/**
 * Call back with +1 (swipe left: next) or -1 (swipe right: previous) for a clear
 * sideways swipe on el. Set once per element; the latest callback wins.
 */
function onSwipe(el, cb) {
  el._swipe = cb;
  if (el._swipeBound) return;
  el._swipeBound = true;
  let x0 = null, y0 = 0, t0 = 0;
  el.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1 || e.target.closest("input, textarea, select")) return (x0 = null);
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && Date.now() - t0 < 700) el._swipe?.(dx < 0 ? 1 : -1);
  }, { passive: true });
}

function sortedKeys(obj, time) {
  return Object.keys(obj).sort((a, z) => time(obj[z]) - time(obj[a]));
}

async function fillSnippets(list) {
  const rows = $$("[data-snippet]", list);
  for (const el of rows) {
    const { b, c, v } = parseKey(el.dataset.snippet);
    try {
      const ch = await getChapter(state.settings.zh, b, c);
      const text = ch?.[v - 1];
      // 和合本 joins some verses into the one before: say so instead of showing nothing
      el.textContent = text ? stripNotes(text) : text === "" ? t("merged") : "";
    } catch {}
  }
}

function emptyState(text) {
  return `<div class="empty-state">${text}</div>`;
}

/* ---------- 收藏: folders of saved passages ---------- */

const folderById = (id) => state.folders.find((f) => f.id === id);
const folderName = (f) => (f.id === "inbox" ? t("fav.inbox") : f.name);
const itemRef = (k) => {
  const { b, c, v, to } = parseItem(k);
  return `${refText(b, c, v)}${to > v ? "–" + to : ""}`;
};
const itemOtherRef = (k) => {
  const { b, c, v, to } = parseItem(k);
  return `${otherRef(b, c, v)}${to > v ? "–" + to : ""}`;
};

let savedSet = null; // every verse inside a saved passage, for the reader's ribbons
function savedVerses() {
  if (!savedSet) {
    savedSet = new Set();
    for (const f of state.folders) {
      for (const k of f.items) {
        const { b, c, v, to } = parseItem(k);
        for (let i = v; i <= to; i++) savedSet.add(vkey(b, c, i));
      }
    }
  }
  return savedSet;
}
function saveFolders() {
  savedSet = null;
  persist("folders");
  syncRibbons();
}
/** The reader is kept while other pages are open: put its ribbons right again. */
function syncRibbons() {
  const tab = activeTab();
  if (!tab) return;
  for (const el of chapterEl.querySelectorAll(".v[data-v]")) {
    const on = savedVerses().has(vkey(tab.b, tab.c, Number(el.dataset.v)));
    const rib = el.querySelector(":scope > .bm-ribbon");
    if (on && !rib) el.insertAdjacentHTML("afterbegin", `<span class="bm-ribbon" aria-label="${t("act.bookmark")}"></span>`);
    if (!on && rib) rib.remove();
  }
}

/** Selected verses as passages: 3, 4, 5 and 8 → "b.c.3-5" and "b.c.8". */
function runsOf(b, c, verses) {
  const runs = [];
  for (const v of [...verses].sort((a, z) => a - z)) {
    const last = runs[runs.length - 1];
    if (last && v === last.to + 1) last.to = v;
    else runs.push({ v, to: v });
  }
  return runs.map((r) => itemKey(b, c, r.v, r.to));
}

/** "约3:16", "腓4:6-7", "John 3:16–18" → an item key, or null. */
async function parseItemRef(q) {
  const m = q.trim().match(/^(.*\d+\s*[:：.]\s*\d+)\s*[-–—~～至到]\s*(\d+)\s*[节節]?$/);
  const r = parseRef(m ? m[1] : q.trim());
  if (!r || !r.verse) return null;
  const ch = await getChapter(state.settings.zh, r.book, r.chapter).catch(() => null);
  const n = ch?.length || 200;
  if (r.verse > n) return null;
  const to = Math.min(n, m ? Number(m[2]) : r.verse);
  return to < r.verse ? null : itemKey(r.book, r.chapter, r.verse, to);
}

/** Add passages to prayer topics: tick the topics, or make a new one. */
function openPrayPicker(items) {
  const body = openSheet(t("pray.pickTitle"), `<div class="note-ref">${esc(items.map(itemRef).join("、"))}</div>
    <div id="pp-list"></div><div class="note-actions"><button class="btn primary" id="pp-done">${t("act.done")}</button></div>`);
  const row = (p) => {
    const all = p.vs.map(rKey);
    const fixed = items.every((k) => !p.custom && PRAY_TOPICS.find((x) => x.id === p.id).vs.some((r) => rKey(r) === k));
    const n = items.filter((k) => all.includes(k)).length;
    return `<li><button data-pt="${p.id}" class="${n === items.length ? "on" : n ? "some" : ""}"${fixed ? " disabled" : ""}>
      ${p.custom ? ICON.folder : PRAY_NAV_ICON}<span class="nm">${esc(prName(p))}</span>
      <span class="ct">${fixed ? t("pray.inTopic") : p.vs.length}</span><span class="ck"></span></button></li>`;
  };
  const draw = () => {
    $("#pp-list", body).innerHTML = `<div class="pp-sec">${t("pray.mine")}</div><ul class="fav-pick">${state.pray.topics.map((u) => row(prayTopic(u.id))).join("")}</ul>
      <div id="pp-new"><button class="fav-new-btn" data-new>${ICON.plus}<span>${t("pray.newTopic")}</span></button></div>
      ${PRAY_SECTIONS.map((sec, si) => `<div class="pp-sec">${esc(prName(sec))}</div><ul class="fav-pick">${PRAY_TOPICS.filter((p) => p.sec === si && !p.creed).map((p) => row(prayTopic(p.id))).join("")}</ul>`).join("")}`;
  };
  body.onclick = (e) => {
    const b = e.target.closest("[data-pt]");
    if (b) {
      const id = b.dataset.pt;
      const list = topicItems(id);
      const has = prayTopic(id).vs.map(rKey);
      if (items.every((k) => has.includes(k))) {
        for (const k of items) {
          const i = list.indexOf(k);
          if (i >= 0) list.splice(i, 1);
          delete state.pray.added[`${id}|${k}`];
        }
      } else {
        const fresh = items.filter((k) => !has.includes(k));
        list.push(...fresh);
        markAdded(id, fresh);
      }
      persistPray();
      return draw();
    }
    if (e.target.closest("[data-new]")) {
      $("#pp-new", body).innerHTML = topicForm();
      return $("#pp-new input", body).focus();
    }
    if (e.target.closest("#pp-done")) closeSheet();
  };
  body.onsubmit = (e) => {
    e.preventDefault();
    const name = $("#pp-new input", body).value.trim();
    if (!name) return;
    const nid = newTopicId();
    state.pray.topics.push({ id: nid, name, items: [...items] });
    markAdded(nid, items);
    persistPray();
    draw();
  };
  draw();
}

/** The bottom sheet for saving passages: tick the folders they go in, or make a new one. */
function openSavePicker(items, onDone) {
  const body = openSheet(t("fav.title"), `<div class="note-ref">${esc(items.map(itemRef).join("、"))}</div>
    <ul class="fav-pick" id="fav-pick"></ul>
    <div id="fav-new"></div>
    <div class="note-actions"><button class="btn primary" id="fav-done">${t("act.done")}</button></div>`, { onClose: onDone });
  const draw = () => {
    $("#fav-pick", body).innerHTML = state.folders.map((f) => {
      const n = items.filter((k) => f.items.includes(k)).length;
      return `<li><button data-f="${f.id}" class="${n === items.length ? "on" : n ? "some" : ""}">
        ${f.id === "inbox" ? ICON.inbox : ICON.folder}<span class="nm">${esc(folderName(f))}</span>
        <span class="ct">${f.items.length}</span><span class="ck"></span></button></li>`;
    }).join("");
  };
  const newBtn = () => ($("#fav-new", body).innerHTML = `<button class="fav-new-btn" data-new>${ICON.plus}<span>${t("fav.newFolder")}</span></button>`);
  body.onclick = (e) => {
    const fb = e.target.closest("[data-f]");
    if (fb) {
      const f = folderById(fb.dataset.f);
      if (items.every((k) => f.items.includes(k))) f.items = f.items.filter((k) => !items.includes(k));
      else f.items.unshift(...items.filter((k) => !f.items.includes(k)));
      saveFolders();
      return draw();
    }
    if (e.target.closest("[data-new]")) {
      $("#fav-new", body).innerHTML = folderForm();
      return $("#fav-new input", body).focus();
    }
    if (e.target.closest("#fav-done")) closeSheet();
  };
  body.onsubmit = (e) => {
    e.preventDefault();
    const name = $("#fav-new input", body).value.trim();
    if (!name) return;
    state.folders.push({ id: newFolderId(), name, items: [...items] });
    saveFolders();
    newBtn();
    draw();
  };
  newBtn();
  draw();
}

const folderForm = (value = "") => `<form class="fav-form"><input maxlength="60" placeholder="${t("fav.namePh")}" value="${esc(value)}" enterkeyhint="done">
  <button class="btn primary">${t(value ? "save" : "fav.create")}</button></form>`;

/** Rename or delete a folder. */
function openFolderEdit(f, after) {
  const body = openSheet(t("fav.edit"), `${folderForm(f.name)}
    <div class="fav-del">
      <button class="btn" data-del-folder="move">${t("fav.delMove")}</button>
      <button class="btn danger" data-del-folder="all">${t("fav.delAll")}</button>
    </div>`);
  body.onsubmit = (e) => {
    e.preventDefault();
    const name = $("input", body).value.trim();
    if (!name) return;
    f.name = name;
    saveFolders();
    closeSheet();
    after("renamed");
  };
  body.onclick = (e) => {
    const d = e.target.closest("[data-del-folder]")?.dataset.delFolder;
    if (!d) return;
    const snap = snapshot();
    if (d === "move") {
      const inbox = state.folders[0];
      inbox.items.unshift(...f.items.filter((k) => !inbox.items.includes(k)));
    }
    state.folders = state.folders.filter((x) => x !== f);
    saveFolders();
    closeSheet();
    after("deleted");
    // Back on 我的 → 收藏 by now: 撤销 redraws the folder list there.
    undoToast(t("fav.folderDeleted", { name: f.name }), snap, () => {
      const list = $("#lib-list");
      if (list && $("#fav-sort", list)) drawFolders(list);
    });
  };
}

/** Drag rows by their handle to reorder them; onEnd gets the new order of data-id. */
function sortable(list, onEnd) {
  // iOS starts its own text selection on a held finger, whatever pointerdown does:
  // only a non-passive touchstart on the handle stops that.
  list.addEventListener("touchstart", (e) => {
    if (e.target.closest(".drag")) e.preventDefault();
  }, { passive: false });
  list.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(".drag");
    if (!handle || !list.contains(handle)) return;
    e.preventDefault();
    getSelection().removeAllRanges();
    document.body.classList.add("sorting");
    const li = handle.closest("[data-id]");
    const start = e.clientY;
    const top0 = li.offsetTop;
    li.classList.add("dragging");
    handle.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const y = ev.clientY;
      // Move the neighbours, not the row being dragged: moving it would drop the pointer.
      let prev;
      while ((prev = li.previousElementSibling) && y < prev.getBoundingClientRect().top + prev.offsetHeight / 2) list.insertBefore(prev, li.nextSibling);
      let next;
      while ((next = li.nextElementSibling) && y > next.getBoundingClientRect().top + next.offsetHeight / 2) list.insertBefore(next, li);
      li.style.transform = `translateY(${y - start - (li.offsetTop - top0)}px)`;
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      li.classList.remove("dragging");
      document.body.classList.remove("sorting");
      li.style.transform = "";
      onEnd([...list.children].map((x) => x.dataset.id));
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  });
}

/** 我的 → 收藏: the folders. */
function drawFolders(list) {
  const row = (f) => `<li data-id="${f.id}"><div class="row fav-row">
      ${f.id === "inbox" ? `<span class="fav-ic">${ICON.inbox}</span>` : `<span class="drag" aria-label="${t("fav.drag")}">${ICON.drag}</span>`}
      <button class="main" data-folder="${f.id}" style="text-align:left"><div class="ref">${esc(folderName(f))}</div>
        <div class="sub">${t("fav.count", { n: f.items.length })}</div></button>
      ${f.id === "inbox" ? "" : `<button class="del" data-fedit="${f.id}" aria-label="${t("fav.edit")}">${ICON.more}</button>`}
      <span class="fav-go">${ICON.chevron}</span></div></li>`;
  list.innerHTML = `<ul class="list">${row(state.folders[0])}</ul>
    <ul class="list fav-sort" id="fav-sort">${state.folders.slice(1).map(row).join("")}</ul>
    <div id="fav-new"><button class="fav-new-btn" data-new>${ICON.plus}<span>${t("fav.newFolder")}</span></button></div>
    ${state.folders.every((f) => !f.items.length) ? `<div class="empty-state">${t("empty.bookmarks")}</div>` : ""}`;
  sortable($("#fav-sort", list), (ids) => {
    state.folders = [state.folders[0], ...ids.map(folderById)];
    saveFolders();
  });
  list.onclick = (e) => {
    const ed = e.target.closest("[data-fedit]");
    if (ed) return openFolderEdit(folderById(ed.dataset.fedit), () => drawFolders(list));
    const fo = e.target.closest("[data-folder]");
    if (fo) return openFolder(fo.dataset.folder, "me");
    if (e.target.closest("[data-new]")) {
      $("#fav-new", list).innerHTML = folderForm();
      $("#fav-new input", list).focus();
    }
  };
  list.onsubmit = (e) => {
    e.preventDefault();
    const name = $("#fav-new input", list).value.trim();
    if (!name) return;
    state.folders.push({ id: newFolderId(), name, items: [] });
    saveFolders();
    drawFolders(list);
  };
}

/** One folder: its passages in the user's order, to open, reorder, remove or add to;
 *  in 选择 mode several at once can be moved, copied, merged into one passage or deleted. */
let folderFrom = "me"; // where a folder's page goes back to: 我的, or 选经文 → 主题
function openFolder(id, from = folderFrom) {
  folderFrom = from;
  const f = folderById(id);
  if (!f) return openMePage();
  const body = openPage("me", folderName(f), `<div id="fav-top"></div>
    <ul class="list fav-sort" id="fav-items"></ul>
    <div class="sel-dock" id="sel-dock" hidden>
      <button data-sel-act="move">${ICON.folder}<span>${t("fav.moveTo")}</span></button>
      <button data-sel-act="copy"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg><span>${t("fav.copyTo")}</span></button>
      <button data-sel-act="merge"><svg viewBox="0 0 24 24"><path d="M12 3v6m-3-3 3 3 3-3M12 21v-6m-3 3 3-3 3 3M4 12h16"/></svg><span>${t("fav.merge")}</span></button>
      <button data-sel-act="delete" class="danger">${ICON.trash}<span>${t("delete")}</span></button>
    </div>`,
    { back: from === "themes" ? { label: t("theme.tab"), onClick: themesPage } : { label: t("tab.me"), onClick: openMePage }, actions: `<button class="page-text" id="fav-sel"></button>${f.id === "inbox" ? "" : `<button class="page-more" id="fav-more" aria-label="${t("fav.edit")}">${ICON.more}</button>`}` });
  here = ["folder", id];
  $("#fav-more")?.addEventListener("click", () => openFolderEdit(f, (what) => (what === "deleted" ? openMePage() : openFolder(id))));
  const ul = $("#fav-items", body);
  const dock = $("#sel-dock", body);
  let selecting = false;
  const picked = new Set();

  const mergeable = () => {
    const rs = [...picked].map(parseItem).sort((a, z) => a.v - z.v);
    if (rs.length < 2 || rs.some((r) => r.b !== rs[0].b || r.c !== rs[0].c)) return null;
    let to = rs[0].to;
    for (const r of rs.slice(1)) {
      if (r.v > to + 1) return null; // a gap: not one passage
      to = Math.max(to, r.to);
    }
    return itemKey(rs[0].b, rs[0].c, rs[0].v, to);
  };
  const drawTop = () => {
    $("#fav-sel").textContent = t(selecting ? "act.done" : "fav.select");
    $("#fav-sel").hidden = !f.items.length && !selecting;
    $("#fav-top", body).innerHTML = selecting
      ? `<div class="sel-bar"><span>${t("fav.selected", { n: picked.size })}</span>
          <button data-sel-all>${t(picked.size === f.items.length && f.items.length ? "fav.none" : "fav.all")}</button></div>`
      : `<form class="fav-form fav-add"><input id="fav-ref" placeholder="${t("fav.addPh")}" enterkeyhint="done" autocomplete="off">
          <button class="btn primary">${t("fav.add")}</button></form>`;
    dock.hidden = !selecting;
    ul.classList.toggle("selecting", selecting);
    body.classList.toggle("sel-open", selecting);
    for (const b of $$("[data-sel-act]", dock)) b.disabled = !picked.size;
    $('[data-sel-act="merge"]', dock).hidden = !mergeable();
  };
  const draw = () => {
    for (const k of [...picked]) if (!f.items.includes(k)) picked.delete(k);
    drawTop();
    if (!f.items.length) return (ul.innerHTML = `<li class="empty-state">${t("fav.empty")}</li>`);
    ul.innerHTML = f.items.map((k) => `<li data-id="${k}" class="${picked.has(k) ? "on" : ""}"><div class="row fav-row">
        <span class="sel-ck"></span>
        <span class="drag" aria-label="${t("fav.drag")}">${ICON.drag}</span>
        <button class="main" data-go="${k}"><div class="ref">${esc(itemRef(k))} <span class="hint">${esc(itemOtherRef(k))}</span></div>
          <div class="sub" data-text="${k}"></div></button>
        <button class="del" data-rm="${k}" aria-label="${t("fav.remove")}">${ICON.x}</button></div></li>`).join("");
    fillItemTexts(ul);
  };
  const setSelecting = (on, first = null) => {
    selecting = on;
    picked.clear();
    if (first) picked.add(first);
    draw();
  };
  const toggle = (k) => {
    picked.has(k) ? picked.delete(k) : picked.add(k);
    ul.querySelector(`li[data-id="${CSS.escape(k)}"]`)?.classList.toggle("on", picked.has(k));
    drawTop();
  };
  $("#fav-sel").onclick = () => setSelecting(!selecting);

  sortable(ul, (ids) => {
    if (ids.every((k) => f.items.includes(k))) f.items = ids;
    saveFolders();
  });
  // A long press on a passage starts 选择 with it ticked.
  let press = null, pressed = false;
  // The click that ends a long press may never come (its row was redrawn), so a
  // new touch anywhere forgets it.
  // (Swapped, not added: the page body stays the same from page to page.)
  if (body._forgetPress) body.removeEventListener("pointerdown", body._forgetPress, true);
  body._forgetPress = () => (pressed = false);
  body.addEventListener("pointerdown", body._forgetPress, true);
  ul.addEventListener("pointerdown", (e) => {
    const li = e.target.closest("li[data-id]");
    if (!li || selecting || e.target.closest(".drag, .del")) return;
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { pressed = true; press = null; setSelecting(true, li.dataset.id); }, 500) };
  });
  const cancelPress = () => { if (press) clearTimeout(press.timer); press = null; };
  ul.addEventListener("pointermove", (e) => press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8 && cancelPress());
  ul.addEventListener("pointerup", cancelPress);
  ul.addEventListener("pointercancel", cancelPress);
  ul.addEventListener("contextmenu", (e) => e.preventDefault());

  const done = (msg, snap) => {
    saveFolders();
    setSelecting(false);
    if (snap) undoToast(msg, snap, draw);
    else toast(msg);
  };
  body.onclick = (e) => {
    if (pressed) { pressed = false; return; } // the click that ends a long press
    if (e.target.closest("[data-sel-all]")) {
      if (picked.size === f.items.length) picked.clear();
      else f.items.forEach((k) => picked.add(k));
      return draw();
    }
    const act = e.target.closest("[data-sel-act]")?.dataset.selAct;
    if (act && picked.size) {
      const keys = f.items.filter((k) => picked.has(k)); // in the folder's order
      const snap = snapshot();
      if (act === "move" || act === "copy") {
        return openFolderTarget(f, act, (to) => {
          to.items.unshift(...keys.filter((k) => !to.items.includes(k)));
          if (act === "move") f.items = f.items.filter((k) => !picked.has(k));
          done(t(act === "move" ? "fav.moved" : "fav.copied", { n: keys.length, name: folderName(to) }), snap);
        });
      }
      if (act === "merge") {
        const m = mergeable();
        if (!m) return;
        const at = f.items.indexOf(keys[0]);
        const rest = f.items.filter((k) => !picked.has(k) && k !== m);
        rest.splice(Math.min(at, rest.length), 0, m);
        f.items = rest;
        return done(t("fav.merged", { ref: itemRef(m) }), snap);
      }
      if (act === "delete") {
        f.items = f.items.filter((k) => !picked.has(k));
        return done(t("fav.deleted", { n: keys.length }), snap);
      }
      return;
    }
    if (selecting) {
      const li = e.target.closest("li[data-id]");
      if (li) toggle(li.dataset.id);
      return;
    }
    const rm = e.target.closest("[data-rm]");
    if (rm) {
      const k = rm.dataset.rm;
      const snap = snapshot();
      f.items = f.items.filter((x) => x !== k);
      saveFolders();
      draw();
      return undoToast(t("fav.removed", { ref: itemRef(k) }), snap, draw);
    }
    const g = e.target.closest("[data-go]");
    if (g) {
      const { b, c, v } = parseItem(g.dataset.go);
      showReader();
      go(b, c, v, { flash: true });
    }
  };
  body.onsubmit = async (e) => {
    e.preventDefault();
    const input = $("#fav-ref", body);
    const k = await parseItemRef(input.value);
    if (!k) return toast(t("fav.badRef"));
    if (f.items.includes(k)) return toast(t("fav.dup"));
    f.items.unshift(k);
    saveFolders();
    input.value = "";
    toast(t("fav.added", { ref: itemRef(k) }));
    draw();
  };
  pageRedraw = draw;
  draw();
}

/** Choose the folder to move or copy passages to (or make a new one there). */
function openFolderTarget(from, mode, onPick) {
  const body = openSheet(t(mode === "move" ? "fav.moveTitle" : "fav.copyTitle"), `<ul class="fav-pick">${state.folders.filter((f) => f !== from).map((f) => `<li><button data-f="${f.id}">
      ${f.id === "inbox" ? ICON.inbox : ICON.folder}<span class="nm">${esc(folderName(f))}</span><span class="ct">${f.items.length}</span>${ICON.chevron}</button></li>`).join("")}</ul>
    <div id="fav-new"><button class="fav-new-btn" data-new>${ICON.plus}<span>${t("fav.newFolder")}</span></button></div>`);
  body.onclick = (e) => {
    const fb = e.target.closest("[data-f]");
    if (fb) {
      closeSheet();
      return onPick(folderById(fb.dataset.f));
    }
    if (e.target.closest("[data-new]")) {
      $("#fav-new", body).innerHTML = folderForm();
      $("#fav-new input", body).focus();
    }
  };
  body.onsubmit = (e) => {
    e.preventDefault();
    const name = $("#fav-new input", body).value.trim();
    if (!name) return;
    const f = { id: newFolderId(), name, items: [] };
    state.folders.push(f);
    closeSheet();
    onPick(f);
  };
}

async function fillItemTexts(list) {
  const gen = pageGen;
  const id = isEn() && englishVersion() ? englishVersion() : state.settings.zh;
  for (const el of $$("[data-text]", list)) {
    const text = await passageText(id, parseItem(el.dataset.text), id === state.settings.zh).catch(() => "");
    if (gen !== pageGen) return;
    el.textContent = text;
  }
}

function drawNotes(list) {
  const gi = groupIndex();
  const items = [
    ...Object.entries(state.notes).map(([k, n]) => ({ k, del: `note|${k}`, ...n, ...parseKey(k) })),
    ...Object.entries(state.rnotes).map(([g, n]) => {
      const first = gi.pieces(g)[0];
      return first && { k: vkey(first.b, first.c, first.v), del: `rnote|${g}`, quote: gi.quote(g), ...n, b: first.b, c: first.c, v: first.v };
    }).filter(Boolean),
    ...Object.entries(state.pray.notes).map(([key, n]) => {
      const [id, item] = key.split("|");
      const p = prayTopic(id);
      return p && { sn: key, del: `sn|${id}~${item}`, topic: p, item, ...n };
    }).filter(Boolean),
  ].sort((a, z) => z.t - a.t);
  if (!items.length) return (list.innerHTML = emptyState(t("empty.notes")));
  list.innerHTML = `<ul class="list">${items.map((n) => n.sn ? `<li><div class="row"><button class="main" data-pray="${esc(n.topic.id)}|-1|${n.item}" style="text-align:left">
        <div class="ref"><span class="h-pray">${PRAY_NAV_ICON}</span>${esc(prName(n.topic))} · ${esc(itemRef(n.item))} <span class="hint">· ${fmtDate(n.t)}</span></div>
        ${n.done ? `<div class="sub pr-sn-ok">✓ ${t("pray.answered")}</div>` : ""}
        <div class="sub note">${esc(n.text)}</div></button>
        <button class="del" data-del="${n.del}" aria-label="${t("delete")}">${ICON.trash}</button></div></li>` : `<li><div class="row"><button class="main" data-open="${n.k}" style="text-align:left">
        <div class="ref">${esc(refText(n.b, n.c, n.v))} <span class="hint">· ${fmtDate(n.t)}</span></div>
        ${n.quote ? `<div class="sub quote">${esc(n.quote)}</div>` : ""}
        <div class="sub note">${esc(n.text)}</div></button>
        <button class="del" data-del="${n.del}" aria-label="${t("delete")}">${ICON.trash}</button></div></li>`).join("")}</ul>`;
}

/* ---------- 见证: written freely, verses linked whenever ---------- */

const newTestiId = () => "t" + newId();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dayTime = (day) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d, 12).getTime(); };
const testiDay = (day) => shortDay(dayTime(day));
const testiLongDay = (day) => dateFmt({ year: "numeric", month: "long", day: "numeric" }).format(new Date(dayTime(day)));
/** The first sentence, for a testimony without a title. */
const firstSentence = (s) => {
  const line = s.trim().split("\n")[0];
  return line.match(/^.*?(?:[。！？!?]|\.(?=\s|$))/)?.[0] || line;
};
const cut = (s, n) => ([...s].length > n ? [...s].slice(0, n).join("") + "…" : s);
const testiTitle = (x) => x.title.trim() || cut(firstSentence(plain(x.text)), isEn() ? 48 : 24) || t("testi.untitled");
const testiList = () => Object.entries(state.testi).sort(([, a], [, z]) => (a.day < z.day ? 1 : a.day > z.day ? -1 : z.t - a.t));

// The first verse of every linked passage -> its testimonies, for the reader's hearts
let testiMap = null;
function testiAt() {
  if (!testiMap) {
    testiMap = new Map();
    for (const [id, x] of testiList()) {
      for (const k of x.refs) {
        const at = k.split("-")[0];
        if (!testiMap.has(at)) testiMap.set(at, []);
        if (!testiMap.get(at).includes(id)) testiMap.get(at).push(id);
      }
    }
  }
  return testiMap;
}
/** Links changed: put the hearts in the reader (kept behind this page) right again. */
function syncHearts() {
  testiMap = null;
  if (!rendered) return;
  const { b, c } = activeTab();
  if (rendered.b !== b || rendered.c !== c) return;
  for (const el of $$(".v[data-v]", chapterEl)) {
    const on = testiAt().has(vkey(b, c, Number(el.dataset.v)));
    if (on !== !!$(".b-testi", el)) rerenderVerse(Number(el.dataset.v));
  }
}

/** The heart beside a verse: its testimony, or a choice when there are several. */
function openTestiAt(k) {
  const ids = testiAt().get(k) || [];
  if (ids.length < 2) return ids[0] && openTesti(ids[0], { from: "reader" });
  const { b, c, v } = parseKey(k);
  const body = openSheet(t("lib.testi"), `<div class="note-ref">${esc(refText(b, c, v))}</div>${ids.map(testiCard).join("")}`);
  body.onclick = (e) => {
    const el = e.target.closest("[data-testi]");
    if (el) openTesti(el.dataset.testi, { from: "reader" });
  };
}

function testiCard(id) {
  const x = state.testi[id];
  const words = plain(x.text).trim();
  const rest = (x.title.trim() ? words : words.slice(firstSentence(words).length)).trim();
  return `<button class="tt-card" data-testi="${id}"><span class="tt-ct">${esc(testiTitle(x))}</span><span class="tt-d">${testiDay(x.day)}</span>
    ${rest ? `<span class="tt-cx">${esc(cut(rest, 240))}</span>` : ""}
    <span class="tt-refs">${x.refs.length ? x.refs.map((k) => `<span>${esc(itemRef(k))}</span>`).join("") : `<span class="no">${ICON.link}${t("testi.noRefs")}</span>`}</span></button>`;
}

function drawTesti(list) {
  const all = testiList();
  list.innerHTML = `<button class="tt-new" data-new>${ICON.plus}<span>${t("testi.new")}</span></button>
    ${all.map(([id]) => testiCard(id)).join("")}${all.length ? "" : emptyState(t("empty.testi"))}`;
  list.onclick = (e) => {
    if (e.target.closest("[data-new]")) return openTesti(newTestiId(), { edit: true });
    const el = e.target.closest("[data-testi]");
    if (el) openTesti(el.dataset.testi);
  };
}

/** What was typed last, not yet put on the disk; saved when typing pauses or the app is left. */
let testiSave = null;
function flushTesti() {
  if (!testiSave) return;
  clearTimeout(testiSave);
  testiSave = null;
  persist("testi");
}
addEventListener("pagehide", flushTesti);
document.addEventListener("visibilitychange", () => document.hidden && flushTesti());

const FORMATS = ["undo", "redo", "h", "bold", "underline", "list", "quote", "tidy"];
const FMT_ICON = {
  undo: '<svg viewBox="0 0 24 24"><path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3"/></svg>',
  h: "<b>H</b>", bold: "<b>B</b>", underline: "<u>U</u>",
  list: '<svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
  quote: '<svg viewBox="0 0 24 24"><path d="M5 5v14M10 7h10M10 12h10M10 17h7"/></svg>',
  tidy: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 10h16M4 14h16M4 18h9"/></svg>',
};
let writer = null; // the open testimony editor { ed, text, bar, since: when it was tapped, told: its 撤销 message is showing }

/** Another page: the editor's 撤销 message and its writing layout go with it. */
function leaveWriter() {
  if (!writer) return;
  if (writer.told) $("#toast").hidden = true;
  $("#toast").style.bottom = "";
  writeBox(false);
  if (writer.bar.parentElement === $("#page")) writer.bar.remove();
  writer = null;
}

/**
 * With the phone's keyboard up, the page becomes a box exactly as large as what the keyboard
 * leaves: title bar, the words (scrolling inside), the format buttons. Nothing depends on
 * where the phone moves the window to, which iPhones do in their own ways.
 */
function writeBox(on, vv) {
  const page = $("#page"), body = $("#page-body"), cl = document.body.classList;
  const was = cl.contains("writing");
  const size = () => {
    page.style.top = on ? `${Math.round(vv.top)}px` : "";
    page.style.height = on ? `${Math.round(vv.height)}px` : "";
  };
  if (on && !was) {
    const y = window.scrollY; // the words stay where they are on the screen
    cl.add("writing");
    page.append(writer.bar);
    size();
    body.scrollTop = y;
  } else if (!on && was) {
    const y = body.scrollTop;
    cl.remove("writing");
    if (writer.text.isConnected) body.append(writer.bar);
    size();
    window.scrollTo(0, y);
  } else size();
}

const KB_KEY = "bible.kbh"; // how tall this phone's keyboard was last time
/** While writing, the format buttons sit right on top of the keyboard. */
function placeBar(reveal = true) {
  if (!writer) return;
  if (!writer.text.isConnected) return leaveWriter();
  const { text, bar } = writer;
  const vv = window.visualViewport;
  const on = document.activeElement === text;
  bar.classList.toggle("on", on);
  // iPhone: the keyboard covers the page without making it smaller, so measure what is left.
  const full = document.documentElement.clientHeight;
  const real = on && !!vv && vv.scale < 1.1 && full - vv.height > 120;
  let was = 0;
  try {
    if (real) localStorage.setItem(KB_KEY, Math.round(full - vv.height));
    was = +localStorage.getItem(KB_KEY) || 0;
  } catch {}
  // Just tapped, keyboard on its way up: make room at once, so the phone has no reason to move the page
  const soon = on && !real && was > 120 && was < full - 200 && Date.now() - writer.since < 1200;
  const kb = real || soon;
  writeBox(kb, kb && (real ? { top: vv.offsetTop, height: vv.height } : { top: 0, height: full - was }));
  $("#toast").style.bottom = on ? `${Math.round(full - bar.getBoundingClientRect().top + 12)}px` : ""; // not behind the keyboard or the buttons
  if (!on || !reveal) return;
  // Keep the line being written in sight, above the buttons
  const s = getSelection();
  if (!s.isCollapsed || !text.contains(s.anchorNode)) return;
  const r = s.getRangeAt(0);
  const box = r.getClientRects()[0] || (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement).getBoundingClientRect();
  if (box.height >= 200) return;
  const over = box.bottom + 10 - bar.getBoundingClientRect().top;
  if (!kb) return void (over > 0 && window.scrollBy(0, over));
  const body = $("#page-body"), under = body.getBoundingClientRect().top + 6 - box.top;
  if (over > 0) body.scrollTop += over;
  else if (under > 0) body.scrollTop -= under;
}
window.visualViewport?.addEventListener("resize", () => writer && placeBar());
window.visualViewport?.addEventListener("scroll", () => writer && placeBar());
document.addEventListener("selectionchange", () => {
  if (writer && document.activeElement === writer.text) writer.ed.state();
});

/** One testimony, to read or (edit) to write. A new one exists only once something is in it. */
function openTesti(id, { edit = false, from = "me" } = {}) {
  flushTesti();
  if (from !== "reader") from = "me";
  const isNew = !state.testi[id];
  const blank = { title: "", text: "", day: today(), refs: [], t: 0 };
  let draft = blank; // what the page shows while nothing is stored
  const cur = () => state.testi[id] || draft;
  const leave = () => { flushTesti(); from === "reader" ? showReader() : openMePage(); };
  const body = openPage("me", t("lib.testi"), edit ? `<div class="tt-edit">
      <input class="tt-title" id="tt-title" placeholder="${t("testi.titlePh")}" maxlength="120" autocomplete="off" enterkeyhint="next">
      <label class="tt-date"><span id="tt-day"></span>${ICON.chevronDown}<input type="date" id="tt-dayin" aria-label="${t("testi.date")}"></label>
      <div class="tt-b tt-write" id="tt-text" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${t("testi.textPh")}" data-ph="${t("testi.textPh")}"></div>
    </div><div id="tt-links"></div>
    <button class="tt-del" id="tt-del">${ICON.trash}<span>${t("testi.delete")}</span></button>
    <div class="tt-bar" id="tt-bar"><div class="tt-fmt" role="toolbar">${FORMATS.map((f) => `<button data-fmt="${f}" aria-label="${t("fmt." + f)}"><i>${FMT_ICON[f]}</i><span>${t("fmt." + f)}</span></button>`).join("")}</div>
      <div class="tt-foot"><button class="tt-link" data-link>${ICON.link}<span>${t("testi.link")}</span></button><span class="tt-saved" id="tt-saved"></span></div></div>`
    : `<div id="tt-view"></div><div id="tt-links"></div>`, {
    back: { label: t(from === "reader" ? "tab.bible" : "tab.me"), onClick: leave },
    actions: edit ? `<button class="page-text" id="tt-done">${t("act.done")}</button>`
      : `<button class="page-more" id="tt-share" aria-label="${t("testi.share")}">${ICON.share}</button><button class="page-text" id="tt-edit">${t("testi.edit")}</button>`,
  });
  here = ["testi", id, edit ? "edit" : "", from];
  const passages = new Map(); // item -> { z, e } for sharing

  /** Put a change in: a testimony left without title, words and verses is not kept. */
  const put = (change, wait = 0) => {
    const x = { ...cur(), ...change, t: Date.now() };
    draft = x;
    if (x.title.trim() || x.text.trim() || x.refs.length) state.testi[id] = x;
    else delete state.testi[id];
    $("#tt-del", body)?.toggleAttribute("hidden", !state.testi[id]);
    clearTimeout(testiSave);
    testiSave = setTimeout(() => {
      flushTesti();
      saved(true);
    }, wait);
    if (!wait) flushTesti();
    saved(!wait);
  };
  const saved = (on) => {
    const el = $("#tt-saved", body);
    if (el) el.textContent = on && state.testi[id] ? "✓ " + t("testi.saved") : "";
  };
  const setRefs = (refs) => {
    put({ refs });
    syncHearts();
    drawLinks();
  };

  const drawLinks = async () => {
    const box = $("#tt-links", body);
    const { refs } = cur();
    $("#tt-del", body)?.toggleAttribute("hidden", !state.testi[id]);
    const gen = pageGen;
    const tok = (box._tok = {});
    const data = await Promise.all(refs.map((k) => passageData(parseItem(k)).catch(() => ({ z: "", e: "", html: loadErrorHTML() }))));
    if (gen !== pageGen || box._tok !== tok) return;
    refs.forEach((k, i) => passages.set(k, data[i]));
    box.innerHTML = `${refs.length ? `<div class="tt-h">${t("testi.refs")}</div>` : ""}
      ${refs.map((k, i) => `<div class="pr-v" data-go="${k}"><div class="pr-ref">${prRefs(parseItem(k))}${
        edit ? `<button class="tt-un" data-unlink="${k}" aria-label="${t("testi.unlink", { ref: esc(itemRef(k)) })}">${ICON.x}</button>` : ""}</div>${data[i].html}</div>`).join("")}
      ${edit ? "" : `<button class="tt-link" data-link>${refs.length ? ICON.plus : ICON.link}<span>${t(refs.length ? "testi.linkMore" : "testi.link")}</span></button>`}`;
  };

  if (edit) {
    const title = $("#tt-title", body), text = $("#tt-text", body), bar = $("#tt-bar", body), dayIn = $("#tt-dayin", body);
    let shown = null; // the text in the box, to tell a change from another device
    const ed = richEditor(text, {
      onChange: (s) => { if (s !== shown) put({ text: (shown = s) }, 500); },
      onState: (on) => {
        for (const el of $$("[data-fmt]", bar)) {
          const f = el.dataset.fmt;
          if (f === "undo" || f === "redo") el.disabled = !on[f];
          else if (f !== "tidy") el.setAttribute("aria-pressed", !!on[f]);
        }
        placeBar();
      },
      onTidied: (did) => {
        writer.told = did;
        did ? toast(t("fmt.tidied"), { ms: 4000, action: t("undo"), onAction: () => ed.run("undo") }) : toast(t("fmt.neat"));
      },
    });
    writer = { ed, text, bar };
    bar.onmousedown = (e) => e.target.closest("[data-fmt]") && e.preventDefault(); // the cursor stays in the words
    bar.onclick = (e) => {
      const f = e.target.closest("[data-fmt]")?.dataset.fmt;
      if (f) ed.run(f);
    };
    text.onfocus = () => {
      writer.since = Date.now();
      placeBar(false); // (the cursor is still where it was before this tap)
      setTimeout(placeBar, 1250); // no keyboard came up after all (a real keyboard is attached)
    };
    text.onblur = () => setTimeout(placeBar, 50);
    const fill = () => {
      const x = cur();
      if (title.value !== x.title) title.value = x.title;
      if (shown !== x.text) ed.load((shown = x.text));
      dayIn.value = x.day;
      $("#tt-day", body).textContent = testiLongDay(x.day);
    };
    title.oninput = () => put({ title: title.value }, 500);
    title.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      ed.focus();
    };
    dayIn.onchange = () => {
      if (dayIn.value) put({ day: dayIn.value });
      fill();
    };
    dayIn.onclick = () => { try { dayIn.showPicker?.(); } catch {} };
    $("#tt-done").onclick = () => {
      flushTesti();
      state.testi[id] ? openTesti(id, { from }) : leave();
    };
    pageRedraw = () => { fill(); drawLinks(); };
    fill();
    if (isNew) ed.focus();
  } else {
    const draw = () => {
      const x = state.testi[id];
      if (!x) return leave(); // deleted on another device
      $("#tt-view", body).innerHTML = `<h2 class="tt-t">${esc(testiTitle(x))}</h2><div class="tt-d">${testiLongDay(x.day)}</div><div class="tt-b">${x.text.trim() ? toHTML(x.text.trim()) : ""}</div>`;
      drawLinks();
    };
    $("#tt-edit").onclick = () => openTesti(id, { edit: true, from });
    $("#tt-share").onclick = () => shareTesti(cur(), passages);
    pageRedraw = draw;
    draw();
    if (view !== "me") return;
  }
  if (edit) drawLinks();

  body.onclick = (e) => {
    if (e.target.closest("[data-link]")) return openLinkSheet(() => cur().refs, setRefs);
    const un = e.target.closest("[data-unlink]");
    if (un) {
      const k = un.dataset.unlink, before = cur().refs;
      setRefs(before.filter((x) => x !== k));
      return toast(t("testi.unlinked", { ref: itemRef(k) }), { ms: 3000, action: t("undo"), onAction: () => {
        const x = state.testi[id] || (state.testi[id] = { ...draft });
        if (!x.refs.includes(k)) x.refs = [...before.filter((y) => y === k || x.refs.includes(y)), ...x.refs.filter((y) => !before.includes(y))];
        x.t = Date.now();
        persist("testi");
        syncHearts();
        if (body.contains(un) || here?.[1] === id) pageRedraw?.();
      } });
    }
    if (e.target.closest("#tt-del")) {
      flushTesti();
      const snap = snapshot();
      delete state.testi[id];
      persist("testi");
      syncHearts();
      leave();
      return undoToast(t("testi.deleted"), snap, from === "reader" ? null : openMePage);
    }
    const g = e.target.closest("[data-go]");
    if (g) {
      flushTesti();
      const { b, c, v } = parseItem(g.dataset.go);
      showReader();
      go(b, c, v, { flash: true });
    }
  };
}

/** The testimony and its verses as text, through the phone's share sheet (or copied). */
async function shareTesti(x, passages) {
  const mode = state.settings.textMode;
  const verses = x.refs.map((k) => {
    const { z = "", e = "" } = passages.get(k) || {};
    const words = [mode !== "en" && z, mode !== "zh" && e].filter(Boolean).join("\n");
    return `${words ? words + "\n" : ""}— ${mode === "en" ? `${enRefName(parseItem(k).b)} ${rangeTail(parseItem(k))}` : itemRef(k)}`;
  });
  const text = [x.title.trim(), forChat(x.text.trim()), ...verses].filter(Boolean).join("\n\n");
  if (navigator.share) {
    try { return void (await navigator.share({ text })); } catch (e) { if (e.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(t("toast.copied"));
  } catch { toast(t("testi.shareFail")); }
}

/** 连接经文: type a reference or words, or pick from the Bible, saved passages and highlights. */
function openLinkSheet(refs, setRefs) {
  const body = openSheet(t("testi.link"), `<div class="msearch">${ICON.search}<input id="tl-q" type="search" enterkeyhint="search" autocomplete="off"
      autocapitalize="off" placeholder="${t("testi.linkPh")}" aria-label="${t("testi.linkPh")}"></div><div id="tl-main"></div>`, { tall: true });
  const main = $("#tl-main", body), input = $("#tl-q", body);
  let run = 0, back = null, picked = null; // picked: { b, c, set } while choosing verses of a chapter
  const row = (k, html = "") => `<button class="tl-row" data-k="${k}" aria-pressed="${refs().includes(k)}"><span class="tl-x"><b>${esc(itemRef(k))}</b>
      <span ${html ? "" : `data-text="${k}"`}>${html}</span></span><span class="tl-pill"></span></button>`;
  const paint = () => {
    for (const el of $$("[data-k]", main)) {
      const on = refs().includes(el.dataset.k);
      el.setAttribute("aria-pressed", on);
      $(".tl-pill", el).textContent = on ? "✓ " + t("testi.linked") : t("testi.linkIt");
    }
  };
  const show = (html, goBack = null) => {
    picked = null;
    back = goBack;
    main.innerHTML = (goBack ? `<button class="tl-back" data-back>${ICON.chevron}<span>${t("testi.back")}</span></button>` : "") + html;
    body.scrollTop = 0;
    paint();
    if ($("[data-text]", main)) fillItemTexts(main);
  };
  const home = () => show(`<button class="tl-way" data-way="books">${PRAY_ICON.book}<span><b>${t("testi.fromBooks")}</b><small>${t("testi.fromBooksSub")}</small></span>${ICON.chevron}</button>
    <button class="tl-way" data-way="mine">${ICON.inbox}<span><b>${t("testi.fromMine")}</b><small>${t("testi.fromMineSub")}</small></span>${ICON.chevron}</button>`);
  const books = () => {
    const part = (list, key) => `<div class="pp-sec">${t(key)}</div><div class="tl-books">${list.map((x) => `<button data-b="${x.i}">${esc(bookName(x.i))}</button>`).join("")}</div>`;
    show(part(BOOKS.slice(0, 39), "nav.ot") + part(BOOKS.slice(39), "nav.nt"), home);
  };
  const chapters = (b) => show(`<div class="pp-sec">${esc(bookName(b))}</div><div class="chapter-grid">${range(BOOKS[b].chapters).map((c) => `<button data-c="${b}.${c}">${c}</button>`).join("")}</div>`, books);
  const verses = async (b, c) => {
    const my = ++run;
    const zh = !(isEn() && englishVersion());
    const ch = await getChapter(zh ? state.settings.zh : englishVersion(), b, c).catch(() => null);
    if (my !== run) return;
    if (!ch) return toast(t("loadError"));
    show(`<div class="pp-sec">${esc(refText(b, c))} · ${t("testi.tapVerses")}</div>
      ${ch.map((s, i) => `<button class="tl-v" data-v="${i + 1}" aria-pressed="false"><sup>${i + 1}</sup><span>${esc(stripNotes(s) || t("merged"))}</span></button>`).join("")}
      <div class="tl-add"><button class="btn primary" data-add disabled></button></div>`, () => (BOOKS[b].chapters === 1 ? books() : chapters(b)));
    picked = { b, c, set: new Set() };
    paintAdd();
  };
  const paintAdd = () => {
    const keys = runsOf(picked.b, picked.c, picked.set);
    const add = $("[data-add]", main);
    add.disabled = !keys.length;
    add.textContent = keys.length ? t("testi.linkThis", { ref: keys.map(itemRef).join("、") }) : t("testi.pickVerses");
  };
  const mine = () => {
    const seen = new Set();
    const fresh = (k) => !seen.has(k) && seen.add(k);
    const saved = state.folders.flatMap((f) => f.items).filter(fresh);
    const hl = [
      ...Object.entries(state.marks).filter(([, m]) => m.hl || m.ul).map(([k, m]) => ({ k, t: m.t || 0 })),
      ...Object.values(state.ranges).filter((r) => r.hl || r.ul).map((r) => ({ k: vkey(r.b, r.c, r.v), t: r.t })),
    ].sort((a, z) => z.t - a.t).map((x) => x.k).filter(fresh);
    const part = (key, list) => (list.length ? `<div class="pp-sec">${t(key)}</div>${list.slice(0, 100).map((k) => row(k)).join("")}` : "");
    show(part("lib.bookmarks", saved) + part("lib.marks", hl) || emptyState(t("testi.noneSaved")), home);
  };
  const find = async () => {
    const q = input.value.trim(), my = ++run;
    if (!q) return home();
    const k = await parseItemRef(q);
    if (my !== run) return;
    if (k) return show(row(k));
    const terms = searchTerms(q), re = termsRegex(terms);
    const at = parseRef(q);
    if (at && /\d/.test(q)) return at.verse ? show(emptyState(t("fav.badRef"))) : verses(at.book, at.chapter); // "诗 23": its verses
    if (!re) return show("");
    const id = hasCjk(q) || !englishVersion() ? state.settings.zh : englishVersion();
    const hits = await searchVersion(id, terms).catch(() => null);
    if (my !== run) return;
    if (!hits) return show(emptyState(t("loadError")));
    show(hits.length ? `<div class="pp-sec">${t("search.count", { n: hits.length })}</div>${hits.slice(0, 40).map((h) => row(itemKey(h.b, h.c, h.v), highlightHTML(stripNotes(h.text), re))).join("")}
      ${hits.length > 40 ? `<p class="hint">${t("testi.moreHits")}</p>` : ""}` : emptyState(t("search.none", { q: esc(q) })));
  };
  let timer;
  input.oninput = () => {
    clearTimeout(timer);
    run++;
    timer = setTimeout(find, 250);
  };
  input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); }; // (returning false would cancel the key)
  body.onclick = (e) => {
    const el = e.target.closest("button");
    if (!el) return;
    const d = el.dataset;
    if (d.back !== undefined) { run++; return back?.(); }
    if (d.way) return d.way === "books" ? books() : mine();
    if (d.b) return BOOKS[d.b].chapters === 1 ? verses(Number(d.b), 1) : chapters(Number(d.b));
    if (d.c) return verses(...d.c.split(".").map(Number));
    if (d.v) {
      const v = Number(d.v);
      picked.set.has(v) ? picked.set.delete(v) : picked.set.add(v);
      el.setAttribute("aria-pressed", picked.set.has(v));
      return paintAdd();
    }
    if (d.add !== undefined) {
      const keys = runsOf(picked.b, picked.c, picked.set);
      setRefs([...refs(), ...keys.filter((k) => !refs().includes(k))]);
      return closeSheet();
    }
    if (d.k) {
      const on = refs().includes(d.k);
      setRefs(on ? refs().filter((k) => k !== d.k) : [...refs(), d.k]);
      return paint();
    }
  };
  home();
}

function drawMarks(list) {
  const gi = groupIndex();
  const groups = new Map();
  for (const r of Object.values(state.ranges)) {
    if (!r.hl && !r.ul) continue;
    if (!groups.has(r.g)) groups.set(r.g, r);
  }
  const items = [
    ...Object.entries(state.marks).map(([k, m]) => ({ k, del: `mark|${k}`, hl: m.hl, ul: m.ul, t: m.t || 0, snippet: true, ...parseKey(k) })),
    ...[...groups].map(([g, r]) => ({ k: vkey(r.b, r.c, r.v), del: `rmark|${g}`, hl: r.hl, ul: r.ul, t: r.t, quote: gi.quote(g), b: r.b, c: r.c, v: r.v })),
  ].sort((a, z) => z.t - a.t);
  if (!items.length) return (list.innerHTML = emptyState(t("empty.marks")));
  list.innerHTML = `<ul class="list">${items.map((m) => {
    const color = m.hl || m.ul;
    const style = m.hl ? `background:var(--hl-${m.hl})` : `border:2px solid var(--ul-${m.ul})`;
    return `<li><div class="row"><span class="dot" style="${style}" title="${color ? t("color." + color) : ""}"></span>
        <button class="main" data-open="${m.k}" style="text-align:left">
        <div class="ref">${esc(refText(m.b, m.c, m.v))}${m.ul && !m.hl ? ` <span class="hint">· ${t("lib.underline")}</span>` : ""}</div>
        ${m.quote ? `<div class="sub quote">${esc(m.quote)}</div>` : `<div class="sub" data-snippet="${m.k}"></div>`}</button>
        <button class="del" data-del="${m.del}" aria-label="${t("delete")}">${ICON.trash}</button></div></li>`;
  }).join("")}</ul>`;
  fillSnippets(list);
}

function drawHistory(list) {
  if (!state.history.length) return (list.innerHTML = emptyState(t("empty.history")));
  let html = "", day = "";
  for (const h of state.history.slice(0, 400)) {
    const d = fmtDay(h.t);
    if (d !== day) {
      if (day) html += "</ul>";
      html += `<div class="day">${d}</div><ul class="list">`;
      day = d;
    }
    const topic = h.p && prayTopic(h.p);
    if (topic && Number.isInteger(h.k)) {
      // A passage prayed: the topic with it, and a tap goes back to that passage.
      const k = itemKey(h.b, h.c, h.v, h.to || h.v);
      html += `<li><button class="row" data-pray="${esc(h.p)}|${h.k}|${k}">
        <span class="time">${fmtTime(h.t)}</span>
        <span class="main"><span class="ref"><span class="h-pray">${PRAY_NAV_ICON}</span>${esc(prName(topic))} · ${esc(itemRef(k))}</span>
        <span class="sub" style="display:block">${esc(prOther(topic))} · ${esc(itemOtherRef(k))}</span></span></button></li>`;
      continue;
    }
    html += `<li><button class="row" data-open="${vkey(h.b, h.c, h.v)}">
      <span class="time">${fmtTime(h.t)}</span>
      <span class="main"><span class="ref">${esc(refText(h.b, h.c, h.v))}</span>
      <span class="sub" style="display:block">${esc(otherRef(h.b, h.c, h.v))}</span></span></button></li>`;
  }
  html += `</ul><div style="text-align:center;margin-top:18px"><button class="btn danger" id="clear-history">${t("history.clear")}</button></div>`;
  list.innerHTML = html;
  $("#clear-history", list).onclick = (e) => {
    e.stopPropagation();
    if (!confirm(t("confirm.clearHistory"))) return;
    state.history = [];
    persist("history");
    drawHistory(list);
  };
}

// Making a date formatter is slow (the history list needs hundreds): one per language and style.
const fmtCache = new Map();
const dateFmt = (opts) => {
  const key = uiLang() + JSON.stringify(opts);
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.DateTimeFormat(LOCALE[uiLang()], opts));
  return fmtCache.get(key);
};
function fmtDay(ts) {
  const d = new Date(ts);
  const today = new Date();
  const yest = new Date(Date.now() - 864e5);
  const same = (a, z) => a.toDateString() === z.toDateString();
  const label = dateFmt({ year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(d);
  if (same(d, today)) return `${t("today")} · ${label}`;
  if (same(d, yest)) return `${t("yesterday")} · ${label}`;
  return label;
}
/** 今天, 昨天, or the date: short, for notes. */
function shortDay(ts) {
  const d = new Date(ts);
  const same = (z) => d.toDateString() === z.toDateString();
  if (same(new Date())) return t("today");
  if (same(new Date(Date.now() - 864e5))) return t("yesterday");
  const opts = { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) };
  return dateFmt(opts).format(d);
}
const pad = (n) => String(n).padStart(2, "0");
const fmtTime = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDate = (ts) => { const d = new Date(ts); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${fmtTime(ts)}`; };


/* ---------- Book introduction (导读) ---------- */

async function openIntro(b = activeTab().b) {
  const book = BOOKS[b];
  const intro = (await intros())[b];
  const [kc, kv] = intro.key.split(":").map(Number);
  // Interface language first, the other language underneath.
  const pair = (zh, en) => (isEn() ? [en, zh] : [zh, en]);
  const fact = (label, zh, en) => {
    const [main, sub] = pair(zh, en);
    return `<dt>${t(label)}</dt><dd>${esc(main)}<span class="e">${esc(sub)}</span></dd>`;
  };
  const [sumMain, sumSub] = pair(intro.zh.summary, intro.en.summary);
  const body = openSheet(t("intro.title"), `<div class="intro">
    <h3>${esc(bookName(b))}</h3>
    <div class="en-title">${esc(otherBookName(b))} · ${t(book.nt ? "intro.nt" : "intro.ot")} · ${t(b === 18 ? "intro.psalms" : "intro.chapters", { n: book.chapters })}</div>
    <dl class="facts">
      ${fact("intro.author", intro.zh.author, intro.en.author)}
      ${fact("intro.date", intro.zh.date, intro.en.date)}
      ${fact("intro.theme", intro.zh.theme, intro.en.theme)}
    </dl>
    <h4>${t("intro.summary")}</h4>
    <p class="${isEn() ? "e-main" : ""}">${esc(sumMain)}</p>
    <p class="e">${esc(sumSub)}</p>
    <h4>${t("intro.key")}</h4>
    <button class="keyverse" data-go="${kc}:${kv}" style="text-align:left;width:100%">
      <div class="r">${esc(refText(b, kc, kv))} · ${esc(otherRef(b, kc, kv))}</div>
      <div id="kv-zh">…</div><div id="kv-en" class="hint" style="font-family:Georgia,serif;margin-top:4px"></div>
    </button>
    <h4>${t("intro.outline")}</h4>
    <div class="outline">${intro.outline.map(([c, zh, en]) => {
      const [main, sub] = pair(zh, en);
      return `<button data-go="${c}:1"><span class="c">${t(b === 18 ? "intro.psalm" : "intro.chapter", { c })}</span><span>${esc(main)}<span class="e">${esc(sub)}</span></span></button>`;
    }).join("")}</div>
  </div>`, { tall: true });
  body.onclick = (e) => {
    const el = e.target.closest("[data-go]");
    if (!el) return;
    const [c, v] = el.dataset.go.split(":").map(Number);
    closeSheet();
    goFromPage(b, c, v > 1 ? v : null);
  };
  const enId = englishVersion();
  const [zh, en] = await Promise.all([
    getChapter(state.settings.zh, b, kc).catch(() => null),
    enId ? getChapter(enId, b, kc).catch(() => null) : null,
  ]);
  if ($("#kv-zh", body)) $("#kv-zh", body).textContent = zh?.[kv - 1] || "";
  if ($("#kv-en", body)) $("#kv-en", body).textContent = en?.[kv - 1] || "";
}

$("#btn-intro").onclick = () => openIntro();

/* ---------- Settings ---------- */

// Each side has its own look; "system" switches between the two with the phone.
// Preview colours (page, card, accent) follow the [data-palette] blocks in css/app.css.
const LOOKS = { light: ["classic", "paper", "mint", "lavender"], dark: ["midnight", "oled", "slate", "grape"] };
const LOOK_COLOURS = {
  classic: ["#faf8f3", "#ffffff", "#8a5a2b"], paper: ["#f6f1e7", "#fffdf8", "#a8571a"],
  mint: ["#eef7f3", "#ffffff", "#0b7f62"], lavender: ["#f5f3fc", "#ffffff", "#5b45c4"],
  midnight: ["#16171a", "#1f2024", "#d9a86c"], oled: ["#000000", "#0d0d0d", "#d9a86c"],
  slate: ["#23272f", "#2c313b", "#8cbcea"], grape: ["#17121f", "#221a2e", "#b89dff"],
};
const lookButtons = (side, cur) => LOOKS[side].map((n) => {
  const [bg, surface, accent] = LOOK_COLOURS[n];
  return `<button class="look${n === cur ? " on" : ""}" data-side="${side}" data-look="${n}" aria-pressed="${n === cur}">` +
    `<span class="look-prev" style="background:${bg}"><span class="look-card" style="background:${surface}"><i style="background:${accent}"></i><b></b></span></span>` +
    `<span class="look-name">${t("look." + n)}</span></button>`;
}).join("");

function applySettings() {
  const s = state.settings;
  document.body.classList.toggle("text-zh", s.textMode === "zh");
  document.body.classList.toggle("text-en", s.textMode === "en");
  if (typeof updateVersionLabels === "function") updateVersionLabels();
  document.documentElement.style.setProperty("--fs", s.fontSize + "px");
  if (tts.on) updatePlayer(); // the read-aloud language follows a one-language display
  if (s.theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = s.theme;
  const dark = s.theme === "dark" || (s.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  if (!LOOKS.light.includes(s.lightTheme)) s.lightTheme = "classic";
  if (!LOOKS.dark.includes(s.darkTheme)) s.darkTheme = "midnight";
  document.documentElement.dataset.palette = dark ? s.darkTheme : s.lightTheme;
  // The browser bar takes the page colour of the look in use.
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || (dark ? "#16171a" : "#faf8f3");
  $$('meta[name="theme-color"]').forEach((m) => {
    m.content = bg;
    m.removeAttribute("media");
  });
}


function openSettings(focusImport = false) {
  const s = state.settings;
  const versions = allVersions();
  const zhOpts = versions.filter((v) => v.lang === "zh");
  const enOpts = versions.filter((v) => v.lang === "en");
  const enId = englishVersion();
  const imported = versions.filter((v) => !BUILTIN.some((b) => b.id === v.id));
  const seg = (id, key, options) =>
    `<div class="seg" id="${id}">${options.map(([v, label]) => `<button data-v="${v}" class="${String(s[key]) === String(v) ? "on" : ""}">${label}</button>`).join("")}</div>`;
  const body = openPage("settings", t("set.title"), `
    <div id="acct-box">${accountHTML()}</div>
    ${verCard()}
    <div class="ver-links"><a href="#" id="whats-new">${t("whatsNew")}</a></div>

    <div class="set-title">界面语言 · LANGUAGE</div>
    <div class="set-group"><div class="set-row">
      <div class="seg full" id="ui-lang" style="flex:1">
        ${UI_LANGS.map(([v, label]) => `<button data-v="${v}" class="${uiLang() === v ? "on" : ""}">${label}</button>`).join("")}
      </div></div></div>

    <div class="set-title">${t("set.display")}</div>
    <div class="set-group"><div class="set-row">
      <div class="seg full" id="text-mode" style="flex:1">
        ${["both", "zh", "en"].map((v) => `<button data-v="${v}" class="${s.textMode === v ? "on" : ""}">${t("display." + v)}</button>`).join("")}
      </div></div></div>

    <div class="set-title">${t("set.font")}</div>
    <div class="set-group">
      <div class="set-row"><div class="font-row"><span class="a1">A</span>
        <input type="range" id="fs" min="14" max="32" step="1" value="${s.fontSize}" aria-label="${t("set.font")}">
        <span class="a2">A</span></div><strong id="fs-val" style="min-width:34px;text-align:right">${s.fontSize}</strong></div>
      <div class="font-preview"><div class="zh">${sampleZh()}</div>
        <div class="en">${SAMPLE_EN}</div></div>
    </div>

    <div class="set-title">${t("set.appearance")}</div>
    <div class="set-group"><div class="set-col">
      <div class="seg full" id="theme">
        ${["system", "light", "dark"].map((v) => `<button data-theme="${v}" class="${s.theme === v ? "on" : ""}">${t("theme." + v)}</button>`).join("")}
      </div>
      <p class="theme-note">${t("theme.note")}</p></div>
      <div class="set-col"><span class="lbl">${t("theme.lightLooks")}</span><div class="looks" id="looks-light">${lookButtons("light", s.lightTheme)}</div></div>
      <div class="set-col"><span class="lbl">${t("theme.darkLooks")}</span><div class="looks" id="looks-dark">${lookButtons("dark", s.darkTheme)}</div></div></div>

    <div class="set-title">${t("set.toolbar")}</div>
    <div class="set-group tb-group"><div class="ab-actions tb-prev" id="tb-prev" aria-hidden="true"></div>
      <p class="theme-note tb-hint">${t("toolbar.hint")}</p>
      <ul class="tb-list" id="tb-list"></ul>
      <div class="tb-foot"><button class="btn" id="tb-reset">${t("toolbar.reset")}</button></div></div>

    <div class="set-title">${t("set.tts")}</div>
    <div class="set-group">
      <div class="set-row"><span class="lbl" style="white-space:nowrap">${t("tts.content")}</span>
        ${seg("tts-content", "ttsContent", [["both", t("tts.both")], ["zh", t("tts.zh")], ["en", t("tts.en")]])}</div>
      <div class="set-row"><label for="voice-zh" style="white-space:nowrap">${t("tts.zhVoice")}</label>
        <div class="voice-pick"><select id="voice-zh"></select><button class="btn" data-preview="zh" aria-label="${t("tts.previewZh")}">▶</button></div></div>
      <div class="set-row"><label for="voice-en" style="white-space:nowrap">${t("tts.enVoice")}</label>
        <div class="voice-pick"><select id="voice-en"></select><button class="btn" data-preview="en" aria-label="${t("tts.previewEn")}">▶</button></div></div>
      <div class="set-row"><span class="lbl" style="white-space:nowrap">${t("tts.rate")}</span>
        ${seg("tts-rate", "ttsRate", RATES.map((r) => [r, r]))}</div>
      <div class="set-row"><span class="lbl hint" style="font-size:13px;line-height:1.6">${t("tts.moreVoices")}</span></div>
    </div>

    <div class="set-title">${t("set.versions")}</div>
    <div class="set-group">
      <div class="set-row"><label for="ver-zh">${t("ver.zh")}</label>
        <select id="ver-zh">${zhOpts.map((v) => `<option value="${v.id}" ${v.id === s.zh ? "selected" : ""}>${esc(v.name)}</option>`).join("")}</select></div>
      <div class="set-row"><label for="ver-en">${t("ver.en")}</label>
        <select id="ver-en">${enOpts.length ? enOpts.map((v) => `<option value="${v.id}" ${v.id === enId ? "selected" : ""}>${esc(v.name)}</option>`).join("") : `<option value="">${t("ver.none")}</option>`}</select></div>
      ${imported.map((v) => `<div class="set-row"><div class="lbl">${esc(v.name)}<small>${t("ver.imported")}</small></div>
        <button class="btn danger" data-remove="${v.id}">${t("remove")}</button></div>`).join("")}
      <div class="set-row"><div class="lbl">${t("ver.import")}<small>${t("ver.importHint")}</small></div>
        <button class="btn primary" id="import-btn">${t("importMore")}</button></div>
    </div>
    <div id="import-form"></div>

    <div class="set-title">${t("set.share")}</div>
    <div class="set-group share-group">
      <img class="qr" src="qr.svg" alt="${t("share.qrAlt")}" width="180" height="180">
      <div class="hint">${t("share.scan")}</div>
      <div class="share-url">${esc(APP_URL.replace(/^https:\/\//, ""))}</div>
      <button class="btn primary" id="share-app">${t("share.btn")}</button>
    </div>

    <div class="set-title">${t("set.data")}</div>
    <div class="set-group">
      <div class="set-row"><div class="lbl">${t("backup")}<small>${t("backup.hint")}</small></div><button class="btn" id="backup-export">${t("export")}</button></div>
      <div class="set-row"><div class="lbl">${t("restore")}<small>${t("restore.hint")}</small></div><button class="btn" id="backup-import">${t("importMore")}</button></div>
    </div>
    <p class="about">${t("about")}<br>
      ${BUILTIN.filter((v) => v.notice).map((v) => esc(v.notice) + "<br>").join("")}
      ${t("tip")}</p>
    <input type="file" id="file-version" accept=".json,application/json" hidden>
    <input type="file" id="file-backup" accept=".json,application/json" hidden>`);
  here = ["settings"];
  accountClicks(body);
  toolbarSettings(body);

  $("#ui-lang", body).onclick = (e) => {
    const el = e.target.closest("[data-v]");
    if (!el || el.dataset.v === uiLang()) return;
    s.ui = el.dataset.v;
    persist("settings");
    setUiLang(s.ui);
    applyI18n();
    renderColors();
    updateActionbar();
    updatePlayer();
    updateListenButton();
    render({ scrollTo: topVisibleVerse() || activeTab().v });
    const scroll = window.scrollY;
    openSettings();
    window.scrollTo(0, scroll);
  };

  const fs = $("#fs", body);
  fs.oninput = () => {
    s.fontSize = Number(fs.value);
    $("#fs-val", body).textContent = s.fontSize;
    applySettings();
    persist("settings");
  };
  $("#theme", body).onclick = (e) => {
    const el = e.target.closest("[data-theme]");
    if (!el) return;
    s.theme = el.dataset.theme;
    $$("#theme button", body).forEach((x) => x.classList.toggle("on", x === el));
    applySettings();
    persist("settings");
  };
  // Picking a look also shows it: a light look switches a fixed dark mode to light, and back.
  $$(".looks", body).forEach((box) => (box.onclick = (e) => {
    const el = e.target.closest("[data-look]");
    if (!el) return;
    const side = el.dataset.side;
    s[side === "dark" ? "darkTheme" : "lightTheme"] = el.dataset.look;
    if (s.theme !== "system" && s.theme !== side) s.theme = side;
    $$(".look", box).forEach((x) => { x.classList.toggle("on", x === el); x.setAttribute("aria-pressed", String(x === el)); });
    $$("#theme button", body).forEach((x) => x.classList.toggle("on", x.dataset.theme === s.theme));
    applySettings();
    persist("settings");
  }));
  const segPick = (id, key, cast = String) => ($(id, body).onclick = (e) => {
    const el = e.target.closest("[data-v]");
    if (!el) return;
    s[key] = cast(el.dataset.v);
    $$(`${id} button`, body).forEach((x) => x.classList.toggle("on", x === el));
    persist("settings");
    updatePlayer();
  });
  segPick("#tts-content", "ttsContent");
  segPick("#text-mode", "textMode");
  $("#text-mode", body).addEventListener("click", () => applySettings());
  fillVoiceSelects(body);
  $("#voice-zh", body).onchange = (e) => { s.ttsZhVoice = e.target.value; persist("settings"); preview("zh"); };
  $("#voice-en", body).onchange = (e) => { s.ttsEnVoice = e.target.value; persist("settings"); preview("en"); };
  const preview = (lang) => {
    if (!synth) return toast(t("tts.unsupported"));
    if (tts.on) ttsStop();
    cancelSpeech();
    const u = utter(lang === "en" ? SAMPLE_EN : sampleZh(), lang);
    setTimeout(() => synth.speak(u), Math.max(0, lastCancel + 200 - Date.now()));
  };
  $$("[data-preview]", body).forEach((b) => (b.onclick = () => preview(b.dataset.preview)));
  segPick("#tts-rate", "ttsRate", Number);
  $("#ver-zh", body).onchange = (e) => { s.zh = e.target.value; persist("settings"); render(); prefetchVersion(s.zh); };
  $("#ver-en", body).onchange = (e) => { s.en = e.target.value || null; persist("settings"); render(); };
  $$("[data-remove]", body).forEach((btn) => (btn.onclick = async () => {
    if (!confirm(t("confirm.removeVersion"))) return;
    await removeVersion(btn.dataset.remove);
    if (s.en === btn.dataset.remove) s.en = null;
    if (s.zh === btn.dataset.remove) s.zh = "cuv";
    persist("settings");
    render();
    openSettings();
  }));

  const fileVersion = $("#file-version", body);
  $("#import-btn", body).onclick = () => fileVersion.click();
  fileVersion.onchange = () => {
    const file = fileVersion.files[0];
    if (!file) return;
    const meta = guessMeta(file.name);
    const form = $("#import-form", body);
    form.innerHTML = `<div class="set-group" style="padding:14px">
      <div class="field">${t("imp.name")}<input id="imp-name" value="${esc(meta.short)}"></div>
      <div class="field">${t("imp.lang")}<select id="imp-lang"><option value="en" ${meta.lang === "en" ? "selected" : ""}>English</option><option value="zh" ${meta.lang === "zh" ? "selected" : ""}>中文</option></select></div>
      <div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn" id="imp-cancel">${t("cancel")}</button><button class="btn primary" id="imp-ok">${t("import")}</button></div>
    </div>`;
    form.scrollIntoView({ behavior: "smooth", block: "center" });
    $("#imp-cancel", form).onclick = () => { form.innerHTML = ""; fileVersion.value = ""; };
    $("#imp-ok", form).onclick = async () => {
      const name = $("#imp-name", form).value.trim() || meta.short;
      const lang = $("#imp-lang", form).value;
      $("#imp-ok", form).disabled = true;
      $("#imp-ok", form).textContent = t("imp.importing");
      try {
        const v = await importVersion(file, { name, short: name.slice(0, 12), lang });
        if (lang === "en") s.en = v.id;
        else s.zh = v.id;
        persist("settings");
        toast(t("toast.imported", { name }));
        render();
        openSettings();
      } catch (err) {
        alert(t("err.import") + err.message);
        $("#imp-ok", form).disabled = false;
        $("#imp-ok", form).textContent = t("import");
      }
    };
  };

  $("#backup-export", body).onclick = () => {
    const blob = new Blob([JSON.stringify(exportBackup(), null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `bible-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const fileBackup = $("#file-backup", body);
  $("#backup-import", body).onclick = () => fileBackup.click();
  fileBackup.onchange = async () => {
    const file = fileBackup.files[0];
    // Cleared so that picking the same file again still fires a change.
    fileBackup.value = "";
    if (!file) return;
    try {
      importBackup(JSON.parse(await file.text()));
      savedSet = testiMap = null;
      toast(t("toast.restored"));
      render();
    } catch (err) {
      alert(t("err.restore") + err.message);
    }
  };
  $("#whats-new", body).onclick = (e) => { e.preventDefault(); window.WhatsNew?.history(); };
  $("#share-app", body).onclick = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: t("app.title"), url: APP_URL }); } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(APP_URL);
      toast(t("toast.copied"));
    } catch {
      toast(APP_URL);
    }
  };
  if (focusImport) setTimeout(() => $("#import-btn", body).scrollIntoView({ block: "center" }), 50);
}

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applySettings);

/* ============================================================
   Google account and sync (js/sync.js does the work)
   ============================================================ */

const GLOGO = '<svg class="glogo" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
const AICON = {
  sync: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5z"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>',
};

/** The photo, or the first letter of the name on a colored circle. */
function avatarHTML(u) {
  const letter = esc((u.name || u.email || "?").trim().charAt(0).toUpperCase() || "?");
  return u.photo
    ? `<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'${letter}'}))">`
    : `<b>${letter}</b>`;
}

function syncLine() {
  const st = syncState();
  if (st === "offline") return t("acct.offlineSub");
  if (st === "error") return t("acct.errorSub");
  if (st === "syncing" || st === "connecting") return t("acct.syncing");
  const ago = Math.floor((Date.now() - lastSync()) / 60000);
  const when = !lastSync() || ago < 1 ? t("acct.lastJust") : ago < 60 ? t("acct.lastMin", { n: ago }) : t("acct.lastAt", { time: fmtTime(lastSync()) });
  return `${when} · ${t("acct.what")}`;
}

function statusChip() {
  const st = syncState();
  if (st === "ok") return `<span class="st ok">${AICON.check}${t("acct.synced")}</span>`;
  if (st === "offline") return `<span class="st warn">${t("acct.offline")}</span>`;
  if (st === "error") return `<span class="st warn">${t("acct.error")}</span>`;
  return `<span class="st busy">${AICON.sync}${t("acct.syncingShort")}</span>`;
}

let askSignOut = false;
function accountHTML() {
  const u = account();
  if (!u) {
    return `<div class="set-title">${t("acct.title")}</div>
      <button class="gbtn" id="g-signin">${GLOGO}<span>${t("acct.google")}</span></button>
      <div class="gnote">${AICON.cloud}<span>${t("acct.note")}</span></div>`;
  }
  return `<div class="set-title">${t("acct.title")}</div>
    <div class="acct">
      <div class="acct-me"><span class="av">${avatarHTML(u)}</span>
        <span class="who"><b>${esc(u.name || u.email)}</b>${u.name && u.email ? `<small>${esc(u.email)}</small>` : ""}</span>
        <span id="acct-st">${statusChip()}</span></div>
      <button id="sync-now"><span class="mi">${AICON.sync}</span><span class="lbl">${t("acct.syncNow")}<small id="acct-sub">${syncLine()}</small></span></button>
      ${askSignOut
        ? `<div class="ask"><p><b>${t("acct.askT")}</b>${t("acct.ask")}</p>
            <div class="row"><button id="out-no">${t("cancel")}</button><button class="danger" id="out-yes">${t("acct.signOut")}</button></div></div>`
        : `<button class="out" id="sign-out"><span class="mi">${AICON.out}</span><span class="lbl">${t("acct.signOut")}</span></button>`}
    </div>`;
}

function redrawAccount() {
  const box = $("#acct-box");
  if (!box || view !== "settings") return;
  box.innerHTML = accountHTML();
}

/** The status in Settings and the dot on the photo in the bottom bar. */
function paintSync() {
  paintNavAccount();
  const chip = $("#acct-st"), sub = $("#acct-sub");
  if (chip) chip.innerHTML = statusChip();
  if (sub) sub.textContent = syncLine();
}

/** Settings → the toolbar for selected verses: a preview, then drag to reorder and switches to hide. */
function toolbarSettings(body) {
  const list = $("#tb-list", body), prev = $("#tb-prev", body);
  const icon = (a) => $(`[data-act="${a}"] svg`, actionbar).outerHTML;
  const label = (a) => t(a === "bookmark" ? "act.bookmark" : "act." + a);
  const draw = () => {
    const { order, hide } = actLayout();
    prev.innerHTML = order.filter((a) => !hide.has(a)).map((a) => `<button tabindex="-1">${icon(a)}<span>${label(a)}</span></button>`).join("")
      + `<button class="done" tabindex="-1">${t("act.done")}</button>`;
    list.innerHTML = order.map((a) => `<li data-id="${a}" class="${hide.has(a) ? "off" : ""}"><span class="drag" aria-label="${t("fav.drag")}">${ICON.drag}</span>
      <span class="tb-ic">${icon(a)}</span><span class="tb-name">${label(a)}</span>
      <button class="tb-sw" role="switch" data-tb="${a}" aria-checked="${!hide.has(a)}" aria-label="${label(a)}"><b></b></button></li>`).join("");
  };
  const save = () => {
    persist("settings");
    applyActions();
    draw();
  };
  sortable(list, (ids) => {
    state.settings.actOrder = ids;
    save();
  });
  list.addEventListener("click", (e) => {
    const sw = e.target.closest("[data-tb]");
    if (!sw) return;
    const hide = new Set(state.settings.actHide || []);
    hide.has(sw.dataset.tb) ? hide.delete(sw.dataset.tb) : hide.add(sw.dataset.tb);
    state.settings.actHide = [...hide];
    save();
  });
  $("#tb-reset", body).onclick = () => {
    delete state.settings.actOrder;
    delete state.settings.actHide;
    save();
  };
  draw();
}

function accountClicks(body) {
  askSignOut = false;
  // Ready before the tap, so Google's window may open; after the page is on screen,
  // so the 700 KB of Firebase does not hold up showing Settings.
  if (!account()) setTimeout(() => view === "settings" && !account() && loadFirebase().catch(() => {}), 500);
  // On the account box, which is new each time Settings opens (the page body is not:
  // a listener there would be added again on every visit and run once per visit).
  $("#acct-box", body).addEventListener("click", async (e) => {
    const btn = e.target.closest("#g-signin, #sync-now, #sign-out, #out-no, #out-yes");
    if (!btn) return;
    if (btn.id === "g-signin") {
      if (btn.getAttribute("aria-busy")) return;
      btn.setAttribute("aria-busy", "true");
      $("span", btn).textContent = t("welcome.signing");
      try {
        if (await signIn()) toast(t("acct.signedIn"));
      } catch (err) {
        toast(signInError(err), { ms: 4000 });
      }
      redrawAccount();
    } else if (btn.id === "sync-now") {
      btn.classList.add("spin");
      await syncNow();
      setTimeout(() => btn.classList.remove("spin"), 400);
      paintSync();
      if (syncState() === "ok") toast(t("acct.synced"));
    } else if (btn.id === "sign-out" || btn.id === "out-no") {
      askSignOut = btn.id === "sign-out";
      redrawAccount();
    } else if (btn.id === "out-yes") {
      askSignOut = false;
      await signOut();
      toast(t("acct.signedOut"));
    }
  });
}

function signInError(err) {
  const code = err?.code || "";
  if (code === "auth/network-request-failed" || !navigator.onLine) return t("acct.net");
  if (code === "auth/unauthorized-domain") return t("acct.domain");
  return t("acct.failed");
}

/** Signed in: the bottom bar shows the photo instead of the gear. */
function paintNavAccount() {
  const btn = $('#bottomnav [data-nav="settings"]');
  const u = account();
  btn.classList.toggle("signed", !!u);
  let av = $(".navav", btn);
  if (!u) return av?.remove();
  const key = u.uid + "|" + u.photo + "|" + u.name;
  if (!av || av.dataset.key !== key) {
    av?.remove();
    av = document.createElement("span");
    av.className = "navav";
    av.dataset.key = key;
    av.innerHTML = `<span class="pic">${avatarHTML(u)}</span><i class="dot"></i>`;
    btn.prepend(av);
  }
  av.classList.toggle("warn", ["error", "offline"].includes(syncState()));
}

/* Changes from another device: put them in and redraw what is on screen. */
function putSynced(key, v) {
  if (key === "folders") state.folders = putBackList(state.folders, v);
  else if (key === "history") state.history.splice(0, Infinity, ...v);
  else if (key === "pray") {
    state.pray.topics = putBackList(state.pray.topics, v.topics);
    for (const id of Object.keys(state.pray.extra)) if (!v.extra[id]) delete state.pray.extra[id];
    for (const [id, items] of Object.entries(v.extra)) {
      if (state.pray.extra[id]) state.pray.extra[id].splice(0, Infinity, ...items);
      else state.pray.extra[id] = items;
    }
    putBackDict(state.pray.notes, v.notes);
    putBackDict(state.pray.added, v.added);
  } else putBackDict(state[key], v);
}

let syncRedraw = false;
function afterSync(keys) {
  savedSet = testiMap = null;
  if (rendered && keys.some((k) => ["marks", "ranges", "rnotes", "notes", "folders", "testi"].includes(k))) {
    $$(".v[data-v]", chapterEl).forEach((el) => rerenderVerse(Number(el.dataset.v)));
  }
  if (!page.hidden && view !== "settings") {
    syncRedraw = true;
    redrawWhenFree();
  }
}

/** Never redraw under someone's fingers: typing, a sheet, dragging, selecting or read-aloud. */
function redrawWhenFree() {
  clearTimeout(redrawWhenFree.t);
  if (!syncRedraw) return;
  const a = document.activeElement;
  const busy = (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) || !sheet.hidden
    || document.body.classList.contains("selecting") || document.body.classList.contains("sorting")
    || tts.playing || prayTts.playing || $("#page-body .sel-bar, #page-body .selecting");
  if (busy) return void (redrawWhenFree.t = setTimeout(redrawWhenFree, 1500));
  syncRedraw = false;
  if (page.hidden || view === "settings") return;
  const y = window.scrollY;
  if (pageRedraw) pageRedraw();
  else if (here) reopen(here);
  else return;
  window.scrollTo(0, y);
}

function startSync() {
  paintNavAccount();
  initSync({
    put: putSynced,
    apply: afterSync,
    status: paintSync,
    // The photo could not load while offline: try again
    online: () => {
      $(".navav")?.remove();
      paintNavAccount();
      redrawAccount();
    },
    signedIn: () => {
      paintNavAccount();
      redrawAccount();
      if (W.shown && account() && W.busy) leaveWelcome();
    },
  });
  setInterval(() => $("#acct-sub") && paintSync(), 30000);
}

/* ============================================================
   Launch screen and first-run welcome: sign in with Google, or start without
   ============================================================ */

const deviceLang = () => {
  const n = (navigator.language || "").toLowerCase();
  return n.startsWith("zh") ? (/tw|hk|mo|hant/.test(n) ? "zht" : "zhs") : "en";
};
const W = { shown: false, busy: null, menu: false };
// What the app is for, in three lines on the welcome screen
const WFEATS = [[ICON.search, "welcome.f1"], [ICON.note, "welcome.f2"], ['<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>', "welcome.f3"]];

function showWelcome() {
  W.shown = true;
  W.busy = null;
  W.menu = false;
  loadFirebase().catch(() => {}); // ready before the tap, so Google's window may open
  drawWelcome();
  $("#welcome").hidden = false;
  // Nothing behind the welcome screen should be scrollable (iOS scroll capture).
  document.body.classList.add("page-open");
}

function drawWelcome() {
  const el = $("#welcome");
  const sp = $("#splash");
  const waiting = sp && !sp.classList.contains("out") && !sp.classList.contains("glide"); // the launch screen hands over to this
  const card = W.busy
    ? `<div class="wload"><div class="wspin"></div><b>${t(W.busy === "loading" ? "welcome.loading" : "welcome.signing")}</b>
        ${W.busy === "google" ? `<span>${t("welcome.signHint")}</span>` : ""}</div>`
    : `<h2>${t("welcome.title")}</h2><p class="wlead">${t("welcome.lead")}</p>
       <button class="wbtn g" id="w-google">${GLOGO}${t("welcome.google")}</button>
       <p class="wsub">${t("welcome.googleSub")}</p>
       <div class="wor">${t("welcome.or")}</div>
       <button class="wbtn gst" id="w-guest">${t("welcome.guest")}</button>
       <p class="wfoot">${t("welcome.foot")}</p>`;
  const cur = UI_LANGS.find(([v]) => v === uiLang()) || UI_LANGS[0];
  el.innerHTML = `
    <button class="wlang" id="w-lang" aria-haspopup="true" aria-label="${cur[1]}">${AICON.globe}<span class="long">${cur[1]}</span><span class="short">${{ zhs: "简", zht: "繁", en: "EN" }[cur[0]]}</span> ▾</button>
    <div class="hero"${waiting ? ' style="opacity:0"' : ""}><div class="wlogo"><img src="icons/logo.png" alt=""></div>
      <div class="tt">${t("splash.name")}</div>
      <ul class="wfeats">${WFEATS.map(([icon, key]) => `<li>${icon}<span>${t(key)}</span></li>`).join("")}</ul></div>
    <div class="wcard${waiting ? " pre" : W.drawn ? " still" : ""}">${card}</div>
    ${W.menu ? `<div class="wdim" id="w-dim"></div><div class="wmenu">${UI_LANGS.map(([v, label]) =>
      `<button data-lang="${v}" class="${v === uiLang() ? "on" : ""}">${label}${v === uiLang() ? " ✓" : ""}</button>`).join("")}</div>` : ""}`;
  W.drawn = true;
  el.onclick = async (e) => {
    const btn = e.target.closest("button, #w-dim");
    if (!btn) return;
    if (btn.id === "w-lang" || btn.id === "w-dim") {
      W.menu = !W.menu && btn.id === "w-lang";
      drawWelcome();
    } else if (btn.dataset.lang) {
      const s = state.settings;
      s.ui = btn.dataset.lang;
      persist("settings");
      setUiLang(s.ui);
      applyI18n();
      renderColors();
      updateListenButton();
      render();
      W.menu = false;
      drawWelcome();
    } else if (btn.id === "w-guest") {
      finishWelcome();
    } else if (btn.id === "w-google") {
      welcomeGoogle();
    }
  };
}

async function welcomeGoogle() {
  if (W.busy) return;
  W.busy = "google";
  drawWelcome();
  try {
    const ok = await signIn();
    if (ok || account()) return leaveWelcome();
  } catch (err) {
    toast(signInError(err), { ms: 4000 });
  }
  W.busy = null;
  if (W.shown) drawWelcome();
}

/** Signed in: "loading your notes" until they are in (or a few seconds), then into the app. */
async function leaveWelcome() {
  if (!W.shown || W.busy === "loading") return;
  W.busy = "loading";
  drawWelcome();
  const t0 = Date.now();
  while (W.shown && syncState() === "connecting" && Date.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 100));
  finishWelcome();
}

function finishWelcome() {
  if (!W.shown) return;
  W.shown = false;
  W.busy = null;
  const el = $("#welcome");
  state.settings.onboarded = true;
  recordingHistory = true;
  persist("settings");
  el.classList.add("leave");
  setTimeout(() => {
    el.hidden = true;
    el.classList.remove("leave");
    el.innerHTML = "";
  }, 350);
  document.body.classList.remove("page-open");
  pickStart = true;
  openBooks({ newTab: false });
}

/** The launch screen fades once the app is drawn; on the first run the logo glides up into the welcome. */
function hideSplash() {
  const sp = $("#splash");
  if (!sp || sp.classList.contains("out") || sp.classList.contains("glide")) return;
  // Brand-new users see it a moment before the welcome; everyone else only until the app is drawn.
  const wait = W.shown ? Math.max(0, 350 - performance.now()) : 0;
  setTimeout(() => {
    if (!W.shown) {
      sp.classList.add("out");
      setTimeout(() => sp.remove(), 300);
      return;
    }
    const logo = $(".logo", sp), wl = $("#welcome .wlogo"), hero = $("#welcome .hero"), c = $(".c", sp);
    if (!logo || !wl) return sp.remove();
    // The background is the same: only the logo and name move, from the middle to the top.
    sp.classList.add("glide");
    const a = logo.getBoundingClientRect(), b = wl.getBoundingClientRect();
    $$(".bb", sp).forEach((x) => { x.style.transition = "opacity .3s"; x.style.opacity = 0; });
    c.style.transformOrigin = "50% 0";
    c.style.transition = "transform .5s cubic-bezier(.2,.9,.25,1)";
    c.style.transform = `translateY(calc(-50% + ${b.top - a.top}px)) scale(${b.width / a.width})`;
    const card = $("#welcome .wcard");
    if (card) {
      card.classList.add("go");
      requestAnimationFrame(() => card.classList.remove("pre"));
    }
    setTimeout(() => {
      if (hero) hero.style.opacity = "";
      sp.remove();
    }, 520);
  }, wait);
}
setTimeout(hideSplash, 2500); // never longer than this

/* ============================================================
   Start
   ============================================================ */

function refFromHash() {
  try {
    const hash = decodeURIComponent(location.hash.slice(1));
    return hash ? parseRef(hash) : null;
  } catch {
    return null;
  }
}

(async function start() {
  // Show the welcome screen to brand-new users only (no reading history yet).
  const firstRun = !state.settings.onboarded && !state.history.length;
  if (!firstRun) state.settings.onboarded = true;
  else recordingHistory = false;
  if (!state.settings.ui) state.settings.ui = firstRun ? deviceLang() : "en";
  persist("settings");
  setUiLang(state.settings.ui);
  applyI18n();
  renderColors();
  applySettings();
  updateListenButton();
  updateNav();
  startSync();
  await loadImported();
  if (!hasVersion(state.settings.zh)) state.settings.zh = "cuv";
  // Allow deep links like #约3:16 or #John3:16
  const r = refFromHash();
  if (r) Object.assign(activeTab(), { b: r.book, c: r.chapter, v: r.verse || 1 });
  await render({ flash: !!r?.verse });
  if (firstRun && !r) showWelcome();
  else recordingHistory = true;
  hideSplash();
  setTimeout(connect, 400);
  // After an update: what changed, once (whatsnew.js).
  window.WhatsNew?.init({
    version: APP_VERSION, releases: RELEASES, key: "bible.seenVersion",
    lang: () => ({ zhs: "zh", zht: "zht", en: "en" })[uiLang()] || "zh",
    isNewUser: () => firstRun,
  });
  window.addEventListener("hashchange", () => {
    const r = refFromHash();
    if (!r) return;
    showReader();
    go(r.book, r.chapter, r.verse, { flash: !!r.verse });
  });
  reopenAfterUpdate();
  watchForUpdates();
  // Make the default Chinese text available offline in the background.
  setTimeout(() => prefetchVersion(state.settings.zh), 3000);
})();

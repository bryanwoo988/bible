// Persistent state: small things in localStorage, imported Bible versions in IndexedDB.
import { t } from "./i18n.js";

const PREFIX = "bible.";

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {
    console.warn("save failed", key, e);
  }
}

export const COLORS = ["yellow", "green", "blue", "pink", "orange"];

export const DEFAULT_SETTINGS = {
  fontSize: 19, theme: "system", lightTheme: "classic", darkTheme: "midnight", zh: "cuv", en: null,
  ttsContent: "both", ttsZhVoice: "", ttsEnVoice: "", ttsRate: 0.9, textMode: "both", listen: true,
};

export const state = {
  settings: { ...DEFAULT_SETTINGS, ...load("settings", {}) },
  tabs: load("tabs", null),
  activeTab: load("activeTab", 0),
  marks: load("marks", {}), // "b.c.v" -> { hl?: color, ul?: color } (whole verse)
  // Marks on part of a verse: id -> { b, c, v, lang: "zh"|"en", s, e (char offsets),
  // hl?, ul?, g (group: one selection may span verses), q (the marked text), last?, t }
  ranges: load("ranges", {}),
  rnotes: load("rnotes", {}), // group id -> { text, t } (note on a text selection)
  notes: load("notes", {}), // "b.c.v" -> { text, t }
  // 收藏: folders of saved passages, in the user's order. The first is always
  // 未分类 (id "inbox", no name). Items are "b.c.v" or "b.c.v-to" for a passage.
  folders: loadFolders(),
  // 祷告: topics the user made { id, name, items }, passages added to built-in
  // topics (extra: topic id -> items), and side notes ("topic|item" -> { text, t, done? }).
  pray: loadPray(),
  // 见证: id -> { title, text, day ("2026-12-25"), refs (passages as in folders), t (last changed) }
  testi: loadTesti(),
  history: load("history", []), // [{ b, c, v, t }] newest first
};

/** Folders, or the bookmarks of versions before 1.10.0 as the 未分类 folder. */
function loadFolders() {
  const f = load("folders", null);
  if (Array.isArray(f) && f[0]?.id === "inbox") return f;
  const bm = load("bookmarks", {});
  return [{ id: "inbox", name: "", items: Object.keys(bm).sort((a, z) => bm[z] - bm[a]) }];
}

function loadTesti() {
  return soundTesti(load("testi", {}));
}

/**
 * Testimonies as the app expects them, whatever the disk or the cloud held: one damaged
 * entry (no title, no date) must not break the whole list.
 */
export function soundTesti(all) {
  const out = {};
  if (!all || typeof all !== "object" || Array.isArray(all)) return out;
  const two = (n) => String(n).padStart(2, "0");
  for (const [id, x] of Object.entries(all)) {
    if (!x || typeof x !== "object" || Array.isArray(x) || (typeof x.text !== "string" && typeof x.title !== "string")) continue;
    const t = Number.isFinite(x.t) && x.t >= 0 ? x.t : 0;
    const d = new Date(t || Date.now());
    out[id] = {
      ...x, t,
      title: typeof x.title === "string" ? x.title : "",
      text: typeof x.text === "string" ? x.text : "",
      day: typeof x.day === "string" && /^\d{4}-\d\d-\d\d$/.test(x.day) ? x.day : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
      refs: Array.isArray(x.refs) ? x.refs.filter((k) => {
        const m = typeof k === "string" && k.match(/^(\d+)\.(\d+)\.(\d+)(?:-(\d+))?$/);
        return m && +m[1] < 66 && +m[2] >= 1 && +m[2] <= 150 && +m[3] >= 1 && +m[3] <= 200 && (!m[4] || (+m[4] >= +m[3] && +m[4] <= 200));
      }) : [],
    };
  }
  return out;
}

function loadPray() {
  const p = load("pray", null) || {};
  const obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  return { topics: Array.isArray(p.topics) ? p.topics : [], extra: obj(p.extra), notes: obj(p.notes), added: obj(p.added) };
}

const validTab = (t) => t && Number.isInteger(t.b) && t.b >= 0 && t.b < 66 && Number.isInteger(t.c) && t.c >= 1;
if (Array.isArray(state.tabs)) state.tabs = state.tabs.filter(validTab);
if (!Array.isArray(state.tabs) || !state.tabs.length) {
  state.tabs = [{ b: 42, c: 3, v: 1 }];
  state.activeTab = 0;
}
state.activeTab = Math.min(Math.max(0, state.activeTab), state.tabs.length - 1);

const persistListeners = [];
/** Called with the keys after every save (cloud sync listens). */
export const onPersist = (fn) => persistListeners.push(fn);

export function persist(...keys) {
  for (const k of keys) save(k, state[k]);
  for (const fn of persistListeners) fn(keys);
}

export const vkey = (b, c, v) => `${b}.${c}.${v}`;
export const parseKey = (k) => {
  const [b, c, v] = k.split(".").map(Number);
  return { b, c, v };
};

/* ---------- 收藏 ---------- */
export const itemKey = (b, c, v, to = v) => (to > v ? `${b}.${c}.${v}-${to}` : `${b}.${c}.${v}`);
export const parseItem = (k) => {
  const [a, to] = k.split("-");
  const p = parseKey(a);
  return { ...p, to: to ? Number(to) : p.v };
};
export const isSaved = (k) => state.folders.some((f) => f.items.includes(k));

/* ---------- History ---------- */
const MERGE_MS = 30 * 60 * 1000;
const MAX_HISTORY = 1000;

export function recordHistory(b, c, v) {
  const now = Date.now();
  const last = state.history[0];
  if (last && !last.p && last.b === b && last.c === c && now - last.t < MERGE_MS) {
    last.v = v;
    last.t = now;
  } else {
    state.history.unshift({ b, c, v, t: now });
    if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
  }
  persist("history");
}

/** A passage prayed on the prayer page: topic id p, passage number k. */
export function recordPrayer(p, k, r) {
  const now = Date.now();
  const last = state.history[0];
  if (last && last.p === p && last.k === k && now - last.t < MERGE_MS) last.t = now;
  else {
    state.history.unshift({ b: r.b, c: r.c, v: r.v, to: r.to, p, k, t: now });
    if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
  }
  persist("history");
}

/* ---------- IndexedDB for imported versions ---------- */
let dbPromise;
function db() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open("bible", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("versions", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(mode, fn) {
  return db().then(
    (d) =>
      new Promise((resolve, reject) => {
        const txn = d.transaction("versions", mode);
        const req = fn(txn.objectStore("versions"));
        txn.oncomplete = () => resolve(req && req.result);
        txn.onerror = () => reject(txn.error);
      }),
  );
}

export const idb = {
  put: (v) => tx("readwrite", (s) => s.put(v)),
  get: (id) => tx("readonly", (s) => s.get(id)),
  del: (id) => tx("readwrite", (s) => s.delete(id)),
  list: () => tx("readonly", (s) => s.getAll()),
};

/* ---------- Backup ---------- */
export function exportBackup() {
  return {
    app: "bible-pwa",
    version: 1,
    exported: new Date().toISOString(),
    marks: state.marks,
    ranges: state.ranges,
    rnotes: state.rnotes,
    notes: state.notes,
    folders: state.folders,
    pray: state.pray,
    testi: state.testi,
    // For older versions of the app, which only know bookmarks.
    bookmarks: Object.fromEntries(state.folders.flatMap((f) => f.items).map((k) => [k.split("-")[0], 1])),
    history: state.history,
    tabs: state.tabs,
    settings: state.settings,
  };
}

/* A backup file is only trusted as far as these checks go: its values end up in
   the page's HTML, and a bad book number would break the lists. */
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const nat = (n, max = Infinity) => Number.isInteger(n) && n >= 1 && n <= max;
const okPlace = (b, c, v) => Number.isInteger(b) && b >= 0 && b < 66 && nat(c, 150) && nat(v, 200);
const okKey = (k) => /^\d+\.\d+\.\d+$/.test(k) && okPlace(...k.split(".").map(Number));
const okId = (id) => typeof id === "string" && /^[\w-]{1,40}$/.test(id);
const okColor = (c) => c === undefined || COLORS.includes(c);
const okTime = (n) => Number.isFinite(n) && n >= 0;
const okNote = (n) => isObj(n) && typeof n.text === "string" && okTime(n.t);
const okMark = (m) => isObj(m) && okColor(m.hl) && okColor(m.ul) && (m.hl || m.ul) && (m.t === undefined || okTime(m.t));
const okItem = (k) => {
  if (typeof k !== "string" || !/^\d+\.\d+\.\d+(-\d+)?$/.test(k)) return false;
  const { b, c, v, to } = parseItem(k);
  return okPlace(b, c, v) && nat(to, 200) && to >= v;
};
const okRange = (r) => isObj(r) && okPlace(r.b, r.c, r.v) && (r.lang === "zh" || r.lang === "en") &&
  Number.isInteger(r.s) && Number.isInteger(r.e) && r.s >= 0 && r.s < r.e && typeof r.q === "string" &&
  okId(r.ver) && okId(r.g) && okColor(r.hl) && okColor(r.ul) && okTime(r.t);

const okTesti = (x) => isObj(x) && typeof x.title === "string" && typeof x.text === "string" && okTime(x.t) &&
  /^\d{4}-\d\d-\d\d$/.test(x.day) && Array.isArray(x.refs) && x.refs.every(okItem);

/** The entries of obj whose key and value pass the checks. */
function valid(obj, okK, okV) {
  if (!isObj(obj)) return {};
  return Object.fromEntries(Object.entries(obj).filter(([k, v]) => okK(k) && okV(v)));
}

export function importBackup(data) {
  if (!data || data.app !== "bible-pwa") throw new Error(t("err.notBackup"));
  Object.assign(state.marks, valid(data.marks, okKey, okMark));
  Object.assign(state.notes, valid(data.notes, okKey, okNote));
  Object.assign(state.ranges, valid(data.ranges, okId, okRange));
  Object.assign(state.rnotes, valid(data.rnotes, okId, okNote));
  mergeFolders(data);
  mergePray(data.pray);
  // A testimony on both sides: the one written last
  for (const [id, x] of Object.entries(valid(data.testi, okId, okTesti))) {
    if (!state.testi[id] || state.testi[id].t < x.t) state.testi[id] = { title: x.title, text: x.text, day: x.day, refs: [...x.refs], t: x.t };
  }
  const seen = new Set(state.history.map((h) => h.t));
  const history = Array.isArray(data.history) ? data.history.filter((h) => isObj(h) && okPlace(h.b, h.c, h.v) && okTime(h.t) &&
    (h.p === undefined || (typeof h.p === "string" && /^\w{1,20}$/.test(h.p) && nat(h.k + 1, 500) && nat(h.to, 200)))) : [];
  state.history = [...state.history, ...history.filter((h) => !seen.has(h.t))]
    .sort((a, b) => b.t - a.t)
    .slice(0, MAX_HISTORY);
  persist("marks", "ranges", "rnotes", "notes", "folders", "pray", "testi", "history");
}

/** Add a backup's prayer topics (same name: merged), added passages and side notes. */
function mergePray(p) {
  if (!isObj(p)) return;
  const okTopicId = (id) => typeof id === "string" && /^\w{1,20}$/.test(id);
  const add = (list, items) => {
    if (Array.isArray(items)) for (const k of items) if (okItem(k) && !list.includes(k)) list.push(k);
  };
  const ids = {}; // backup topic id -> ours
  if (Array.isArray(p.topics)) {
    for (const x of p.topics) {
      if (!isObj(x) || !okTopicId(x.id) || typeof x.name !== "string" || !x.name.trim()) continue;
      const name = x.name.trim().slice(0, 60);
      let mine = state.pray.topics.find((y) => y.name === name);
      if (!mine) state.pray.topics.push((mine = { id: state.pray.topics.some((y) => y.id === x.id) ? newTopicId() : x.id, name, items: [] }));
      add(mine.items, x.items);
      ids[x.id] = mine.id;
    }
  }
  if (isObj(p.extra)) {
    for (const [id, items] of Object.entries(p.extra)) if (okTopicId(id)) add((state.pray.extra[id] ||= []), items);
  }
  if (isObj(p.notes)) {
    for (const [key, n] of Object.entries(p.notes)) {
      const [id, item] = key.split("|");
      if (!okTopicId(id) || !okItem(item) || !okNote(n) || (n.done !== undefined && !okTime(n.done))) continue;
      const k = `${ids[id] || id}|${item}`;
      if (!state.pray.notes[k]) state.pray.notes[k] = { text: n.text, t: n.t, ...(n.done ? { done: n.done } : {}) };
    }
  }
  // When passages were added to topics
  if (isObj(p.added)) {
    for (const [key, at] of Object.entries(p.added)) {
      const [id, item] = key.split("|");
      if (!okTopicId(id) || !okItem(item) || !okTime(at)) continue;
      const k = `${ids[id] || id}|${item}`;
      if (!state.pray.added[k]) state.pray.added[k] = at;
    }
  }
}

export const newTopicId = () => "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Add a backup's folders to ours (same name: merged), or its old bookmarks to 未分类. */
function mergeFolders(data) {
  const add = (f, items) => {
    for (const k of items) if (okItem(k) && !f.items.includes(k)) f.items.push(k);
  };
  const inbox = state.folders[0];
  if (Array.isArray(data.folders)) {
    for (const f of data.folders) {
      if (!isObj(f) || !Array.isArray(f.items)) continue;
      if (f.id === "inbox") { add(inbox, f.items); continue; }
      if (typeof f.name !== "string" || !f.name.trim()) continue;
      const name = f.name.trim().slice(0, 60);
      let mine = state.folders.find((x) => x.id !== "inbox" && x.name === name);
      if (!mine) state.folders.push((mine = { id: okId(f.id) && !state.folders.some((x) => x.id === f.id) ? f.id : newFolderId(), name, items: [] }));
      add(mine, f.items);
    }
  } else if (isObj(data.bookmarks)) {
    add(inbox, Object.keys(valid(data.bookmarks, okKey, okTime)).filter((k) => !isSaved(k)));
  }
}

export const newFolderId = () => "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

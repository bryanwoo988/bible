// Sign in with Google and keep notes, marks, saved passages, prayer topics and
// reading history the same on every device (Firebase project "bible-988").
//
// Each kind of data is one Firestore document, users/{uid}/data/{key}, holding
// the whole value as JSON. Changes are merged three ways: what this device has,
// what the cloud has, and what both had at the last sync ("base"). So an edit or
// a delete on one device is kept even when another device changed other things
// meanwhile, and nothing needs to remember deletions separately.
import { state, persist, onPersist } from "./store.js";

const CONFIG = {
  apiKey: "AIzaSyAK_kLiJZXl7ZZ2WM85WAGDZnQ10s98i9k",
  authDomain: "bible-988.firebaseapp.com",
  projectId: "bible-988",
  storageBucket: "bible-988.firebasestorage.app",
  messagingSenderId: "595445072934",
  appId: "1:595445072934:web:10fac6a7ad83f6b122d2e7",
};

export const SYNC_KEYS = ["marks", "ranges", "rnotes", "notes", "folders", "pray", "testi", "history"];
const ACCOUNT = "bible.account"; // { uid, name, email, photo } of who is signed in, for a quick start
const BASE = "bible.syncBase"; // { uid, data: { key: value at the last sync } }

const S = {
  fb: null, // firebase, once loaded
  auth: null,
  db: null,
  user: null, // { uid, name, email, photo }
  base: {},
  unsub: null,
  first: true, // the next snapshot is the first after signing in
  dirty: new Set(),
  timer: 0,
  busy: false,
  failed: false,
  error: "",
  last: 0, // when the cloud last had everything
  applying: false,
  ready: null, // promise: firebase loaded
  stuck: 0, // checks in a row that found it still syncing
  loaded: false, // first answer from the cloud since signing in
};
let hooks = { apply: () => {}, status: () => {}, signedIn: () => {} };

/* ---------- Account kept on this device ---------- */
const readJSON = (k) => {
  try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
};
const writeJSON = (k, v) => {
  try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {}
};
S.user = readJSON(ACCOUNT);

export const account = () => S.user;
export const syncState = () => {
  if (!S.user) return "off";
  if (S.busy || (S.dirty.size && !S.failed && navigator.onLine)) return "syncing";
  if (!navigator.onLine) return S.dirty.size ? "offline" : "ok";
  if (S.failed) return "error";
  if (!S.loaded) return "connecting";
  return "ok";
};
export const lastSync = () => S.last;
export const syncError = () => S.error;

const tellStatus = () => hooks.status(syncState());

/* ---------- Loading Firebase (only when someone signs in) ---------- */
const loadScript = (src) => new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = src;
  s.async = false; // fetched together, run in order
  s.onload = ok;
  s.onerror = no;
  document.head.appendChild(s);
});

export function loadFirebase() {
  S.ready ||= (async () => {
    if (!window.firebase) await Promise.all(["app", "auth", "firestore"].map((f) => loadScript(`vendor/firebase-${f}-compat.js`)));
    const fb = window.firebase;
    if (!fb.apps.length) fb.initializeApp(CONFIG);
    S.fb = fb;
    S.auth = fb.auth();
    S.db = fb.firestore();
    S.auth.getRedirectResult?.().catch(() => {});
    S.auth.onAuthStateChanged((u) => {
      const was = S.user?.uid;
      if (u) {
        S.user = { uid: u.uid, name: u.displayName || "", email: u.email || "", photo: u.photoURL || "" };
        writeJSON(ACCOUNT, S.user);
        if (was !== u.uid) S.loaded = false;
        start();
      } else {
        stop();
        S.user = null;
        writeJSON(ACCOUNT, null);
      }
      if (was !== S.user?.uid) hooks.signedIn(S.user);
      tellStatus();
    });
    return fb;
  })().catch((e) => {
    S.ready = null;
    throw e;
  });
  return S.ready;
}

/** Start (signed in before, or someone is about to sign in). */
export function initSync(h) {
  hooks = { ...hooks, ...h };
  onPersist((keys) => {
    if (S.applying || !S.user) return;
    for (const k of keys) if (SYNC_KEYS.includes(k)) S.dirty.add(k);
    schedule(1500);
  });
  // Back online (e.g. airplane mode off) or back in the app: the old connection may be dead
  // (iPhone), so make a fresh one, then send what is waiting.
  addEventListener("online", () => { tellStatus(); hooks.online?.(); setTimeout(reconnect, 500); });
  addEventListener("offline", tellStatus);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && S.user) setTimeout(reconnect, 800);
  });
  // Still "syncing" a while later although online: the connection is stuck, start it again.
  setInterval(() => {
    const st = syncState();
    if (st === "syncing" || st === "connecting") {
      if (++S.stuck >= 2) reconnect();
    } else S.stuck = 0;
  }, 10000);
}

/** Signed in before: connect, once the app is on screen (Firebase is big; reading comes first). */
export function connect() {
  if (S.user) loadFirebase().catch(() => { S.failed = true; S.error = "load"; tellStatus(); });
}

let signingIn = false;
/** Google's window. Returns true once signed in. */
export async function signIn() {
  if (signingIn) return false;
  signingIn = true;
  try {
    // Already loaded: straight on, still inside the tap (Safari opens windows only then).
    const fb = S.fb || (await loadFirebase());
    const prov = new fb.auth.GoogleAuthProvider();
    prov.setCustomParameters?.({ prompt: "select_account" });
    try {
      await S.auth.signInWithPopup(prov);
      return true;
    } catch (e) {
      // No pop-ups here (some in-app browsers): the whole page goes to Google and back.
      if (/popup-blocked|operation-not-supported/.test(e.code || "")) {
        await S.auth.signInWithRedirect(prov);
        return false;
      }
      if (/popup-closed-by-user|cancelled-popup-request/.test(e.code || "")) return false;
      throw e;
    }
  } finally {
    signingIn = false;
  }
}

export async function signOut() {
  await flush().catch(() => {});
  stop();
  S.user = null;
  writeJSON(ACCOUNT, null);
  writeJSON(BASE, null);
  hooks.signedIn(null);
  tellStatus();
  await S.auth?.signOut();
}

/** 立即同步 */
export function syncNow() {
  if (!S.user) return;
  S.failed = false;
  for (const k of SYNC_KEYS) S.dirty.add(k); // checks every kind against the cloud
  tellStatus();
  if (!S.unsub && S.auth?.currentUser) start();
  return flush();
}

/* ---------- Listening and sending ---------- */
const col = () => S.db.collection("users").doc(S.user.uid).collection("data");

function start() {
  stop();
  const saved = readJSON(BASE);
  S.base = saved?.uid === S.user.uid && saved.data && typeof saved.data === "object" ? saved.data : {};
  listen();
}

/** A fresh connection: Firestore's own, the listener, then send what is waiting. */
async function reconnect() {
  if (!S.user || !S.db || !navigator.onLine || reconnect.busy) return;
  reconnect.busy = true;
  S.stuck = 0;
  try {
    await S.db.disableNetwork?.();
    await S.db.enableNetwork?.();
  } catch {}
  reconnect.busy = false;
  if (!S.user) return;
  if (!S.loaded || !S.unsub) listen();
  S.failed = false;
  if (!S.busy) schedule(0);
  tellStatus();
}

function listen() {
  S.unsub?.();
  S.first = true;
  S.unsub = col().onSnapshot((snap) => {
    // Offline at the start: an empty answer from memory, not the cloud's.
    if (snap.metadata?.fromCache && snap.empty) return;
    // While sending, the transaction itself reads the newest; look again once it is done.
    if (S.busy) return void (S.missed = true);
    received(parse(snap), S.first);
    S.first = false;
  }, (e) => {
    S.failed = true;
    S.error = e.code || e.message || "";
    tellStatus();
    console.warn("sync", e);
    S.unsub = null;
    setTimeout(() => { if (S.user && !S.unsub) listen(); }, 15000);
  });
}

function stop() {
  S.unsub?.();
  S.unsub = null;
  clearTimeout(S.timer);
  S.dirty.clear();
  S.failed = false;
  S.error = "";
  S.loaded = false;
}

function parse(snap) {
  const remote = {};
  snap.forEach((d) => {
    try { remote[d.id] = JSON.parse(d.data().j); } catch {}
  });
  return remote;
}

const saveBase = () => writeJSON(BASE, { uid: S.user.uid, data: S.base });

/** What the cloud has now: take in what changed there, send what changed here. */
function received(remote, first) {
  const changed = [];
  for (const key of SYNC_KEYS) {
    if (!(key in remote)) {
      // Nothing in the cloud yet: send what this device has.
      if (first && !same(state[key], empty(key))) S.dirty.add(key);
      continue;
    }
    const R = shape(key, remote[key]);
    const L = state[key];
    const M = merge(key, L, S.base[key] ?? empty(key), R);
    if (!same(M, L)) {
      apply(key, M);
      changed.push(key);
    }
    if (same(M, R)) S.base[key] = R;
    else S.dirty.add(key);
  }
  saveBase();
  if (!S.loaded) {
    S.loaded = true;
    S.last = Date.now();
  }
  if (!S.dirty.size && !S.busy) S.last = Date.now();
  if (changed.length) hooks.apply(changed);
  if (S.dirty.size) schedule(first ? 0 : 400);
  tellStatus();
}

function apply(key, value) {
  S.applying = true;
  try {
    hooks.put(key, value);
    persist(key);
  } finally {
    S.applying = false;
  }
}

function schedule(ms) {
  clearTimeout(S.timer);
  if (!S.user || !S.dirty.size) return tellStatus();
  S.timer = setTimeout(() => flush().catch(() => {}), ms);
  tellStatus();
}

/** No answer in time (a connection that died, e.g. after airplane mode): give up this try. */
const withTimeout = (p, ms) => new Promise((ok, no) => {
  const t = setTimeout(() => no(Object.assign(new Error("timeout"), { code: "timeout" })), ms);
  p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
});

/** Send every changed kind, each in a transaction (another device may write at the same time). */
async function flush() {
  if (!S.user || !S.db || S.busy) return;
  if (!navigator.onLine) return tellStatus();
  S.busy = true;
  tellStatus();
  const changed = [];
  try {
    while (S.dirty.size) {
      const key = S.dirty.values().next().value;
      S.dirty.delete(key);
      const ref = col().doc(key);
      let sent, M;
      try {
        await withTimeout(S.db.runTransaction(async (tx) => {
          const d = await tx.get(ref);
          let R;
          try { R = d.exists ? shape(key, JSON.parse(d.data().j)) : undefined; } catch {}
          sent = clone(state[key]);
          const B = S.base[key] ?? empty(key);
          M = merge(key, sent, B, R ?? B);
          if (!R || !same(M, R)) tx.set(ref, { j: JSON.stringify(M), at: S.fb.firestore.FieldValue.serverTimestamp() });
        }), 20000);
      } catch (e) {
        S.dirty.add(key);
        throw e;
      }
      S.base[key] = M;
      saveBase();
      // Whatever changed here while it was being sent stays; what came from the cloud is added.
      const now = merge(key, state[key], sent, M);
      if (!same(now, state[key])) {
        apply(key, now);
        changed.push(key);
      }
    }
    S.failed = false;
    S.error = "";
    S.last = Date.now();
  } catch (e) {
    S.failed = true;
    S.error = e.code || e.message || "";
    console.warn("sync", e);
    clearTimeout(S.timer);
    S.timer = setTimeout(() => (navigator.onLine ? reconnect() : flush()).catch(() => {}), 15000);
  } finally {
    S.busy = false;
    if (changed.length) hooks.apply(changed);
    tellStatus();
    if (S.missed && S.unsub) {
      S.missed = false;
      col().get().then((snap) => {
        if (!S.user || S.busy) return;
        received(parse(snap), S.first);
        S.first = false;
      }).catch(() => {});
    }
  }
}

/* ---------- Three-way merge ---------- */
// Same value? (Object keys in any order.)
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k2) => [k2, v[k2]])) : v));
const same = (a, b) => canon(a) === canon(b);
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

const empty = (key) => (key === "folders" || key === "history" ? [] : key === "pray" ? { topics: [], extra: {}, notes: {}, added: {} } : {});

/** Remote data in the shape this app expects (or empty). */
function shape(key, v) {
  if (key === "folders") return Array.isArray(v) && v[0]?.id === "inbox" ? v.filter((f) => isObj(f) && Array.isArray(f.items)) : empty(key);
  if (key === "history") return Array.isArray(v) ? v.filter((h) => isObj(h) && Number.isFinite(h.t)) : [];
  if (key === "pray") {
    if (!isObj(v)) return empty(key);
    return {
      topics: Array.isArray(v.topics) ? v.topics.filter((x) => isObj(x) && Array.isArray(x.items)) : [],
      extra: isObj(v.extra) ? v.extra : {},
      notes: isObj(v.notes) ? v.notes : {},
      added: isObj(v.added) ? v.added : {},
    };
  }
  if (key === "testi") {
    return Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([, x]) => isObj(x) && typeof x.text === "string" && Array.isArray(x.refs)));
  }
  return isObj(v) ? v : {};
}

/** Both sides changed the same thing: keep the newer (and never lose an edit to a delete). */
function pick(l, r) {
  if (l === undefined) return r;
  if (r === undefined) return l;
  const lt = isObj(l) ? l.t || 0 : typeof l === "number" ? l : 0;
  const rt = isObj(r) ? r.t || 0 : typeof r === "number" ? r : 0;
  if (lt !== rt) return lt > rt ? l : r;
  return canon(l) >= canon(r) ? l : r; // the same choice on every device
}

function three(l, b, r, both = pick) {
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (same(l, r)) return l;
  return both(l, r, b);
}

function mergeDict(L, B, R, both = pick) {
  const out = {};
  for (const k of new Set([...Object.keys(L), ...Object.keys(R), ...Object.keys(B)])) {
    const v = three(L[k], B[k], R[k], both);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Lists of ids or passages: additions from both sides, removals from both sides, the changed side's order. */
function mergeList(L = [], B = [], R = []) {
  const b = new Set(B), l = new Set(L), r = new Set(R);
  const gone = (x) => b.has(x) && (!l.has(x) || !r.has(x));
  const [first, other] = same(L, B) ? [R, L] : [L, R];
  const out = [];
  for (const x of first) if (!gone(x) && !out.includes(x)) out.push(x);
  for (const x of other) if (!b.has(x) && !out.includes(x)) out.push(x);
  return out;
}

/** Folders and prayer topics: { id, name, items }, each merged on its own. */
function mergeById(L, B, R) {
  const byId = (list) => new Map(list.map((x) => [x.id, x]));
  const l = byId(L), b = byId(B), r = byId(R);
  return mergeList(L.map((x) => x.id), B.map((x) => x.id), R.map((x) => x.id)).map((id) => {
    const lx = l.get(id), rx = r.get(id), bx = b.get(id) || {};
    if (!lx || !rx) return lx || rx;
    const out = {};
    for (const f of new Set([...Object.keys(lx), ...Object.keys(rx)])) {
      out[f] = Array.isArray(lx[f]) || Array.isArray(rx[f]) ? mergeList(lx[f], bx[f], rx[f]) : three(lx[f], bx[f], rx[f], (x) => x);
      if (out[f] === undefined) delete out[f];
    }
    return out;
  });
}

/** One testimony changed on both sides: each part on its own (the words here, a verse
 *  linked there); the same part changed twice keeps the newer. */
function mergeTesti(l, r, b) {
  if (!l || !r) return l || r;
  const out = {};
  const [newer, older] = pick(l, r) === l ? [l, r] : [r, l];
  for (const f of new Set([...Object.keys(newer), ...Object.keys(older)])) {
    out[f] = f === "refs" ? mergeList(l.refs, b?.refs, r.refs) : f === "t" ? newer.t : three(l[f], b?.[f], r[f], () => newer[f]);
  }
  return out;
}

/** Reading history: entries are told apart by their time. */
function mergeHistory(L, B, R) {
  const id = (h) => `${h.t}|${h.p || ""}`;
  const b = new Set(B.map(id)), l = new Set(L.map(id)), r = new Set(R.map(id));
  const seen = new Set();
  const out = [];
  for (const h of [...L, ...R]) {
    const k = id(h);
    if (seen.has(k) || (b.has(k) && (!l.has(k) || !r.has(k)))) continue;
    seen.add(k);
    out.push(h);
  }
  return out.sort((x, y) => y.t - x.t).slice(0, 1000);
}

export function merge(key, L, B, R) {
  L = shape(key, clone(L));
  B = shape(key, clone(B));
  R = shape(key, clone(R));
  if (key === "history") return mergeHistory(L, B, R);
  if (key === "testi") return mergeDict(L, B, R, mergeTesti);
  if (key === "folders") {
    const out = mergeById(L, B, R);
    const i = out.findIndex((f) => f.id === "inbox");
    if (i > 0) out.unshift(...out.splice(i, 1));
    return out;
  }
  if (key === "pray") {
    const extra = {};
    for (const id of new Set([...Object.keys(L.extra), ...Object.keys(R.extra), ...Object.keys(B.extra)])) {
      if (!L.extra[id] && !R.extra[id]) continue;
      extra[id] = mergeList(L.extra[id], B.extra[id], R.extra[id]);
    }
    return {
      topics: mergeById(L.topics, B.topics, R.topics),
      extra,
      notes: mergeDict(L.notes, B.notes, R.notes),
      added: mergeDict(L.added, B.added, R.added),
    };
  }
  return mergeDict(L, B, R);
}

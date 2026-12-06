// A stand-in for the parts of Firebase the app uses (Google sign-in, Firestore
// documents, snapshots, transactions), so sync can be tested on several
// "devices" (browser contexts) at once without the real cloud.
//
//   const cloud = fakeCloud();
//   await cloud.attach(context, { uid, name, email, photo });
//   cloud.docs(uid) -> { key: value }
function fakeCloud() {
  const store = {}; // uid -> { key: { j, ver } }
  let version = 0;
  const user = (uid) => (store[uid] ||= {});
  return {
    store,
    docs: (uid) => Object.fromEntries(Object.entries(user(uid)).map(([k, d]) => [k, JSON.parse(d.j)])),
    put(uid, key, value) {
      user(uid)[key] = { j: JSON.stringify(value), ver: ++version };
    },
    async attach(ctx, account) {
      await ctx.exposeBinding("__fbAccount", () => account);
      await ctx.exposeBinding("__fbAll", (_, uid) => ({ version, docs: Object.fromEntries(Object.entries(user(uid)).map(([k, d]) => [k, d.j])) }));
      await ctx.exposeBinding("__fbGet", (_, uid, key) => user(uid)[key] || { j: null, ver: 0 });
      await ctx.exposeBinding("__fbCommit", (_, uid, seen, writes) => {
        const u = user(uid);
        for (const [k, ver] of Object.entries(seen)) if ((u[k]?.ver || 0) !== ver) return false; // changed meanwhile: try again
        for (const [k, j] of writes) u[k] = { j, ver: ++version };
        return true;
      });
      await ctx.addInitScript(FAKE);
    },
  };
}

// Runs in the page.
const FAKE = () => {
  const listeners = [];
  const saved = () => { try { return JSON.parse(localStorage.getItem("fake.user")); } catch { return null; } };
  const AUTH = {
    currentUser: saved(),
    onAuthStateChanged(fn) {
      listeners.push(fn);
      setTimeout(() => fn(AUTH.currentUser), 30);
    },
    getRedirectResult: async () => null,
    async signInWithPopup() {
      await new Promise((r) => setTimeout(r, 300)); // Google's window
      const a = await window.__fbAccount();
      AUTH.currentUser = { uid: a.uid, displayName: a.name, email: a.email, photoURL: a.photo };
      localStorage.setItem("fake.user", JSON.stringify(AUTH.currentUser));
      listeners.forEach((fn) => fn(AUTH.currentUser));
      return { user: AUTH.currentUser };
    },
    async signOut() {
      AUTH.currentUser = null;
      localStorage.removeItem("fake.user");
      listeners.forEach((fn) => fn(null));
    },
  };
  const snapOf = (docs) => ({
    empty: !Object.keys(docs).length,
    metadata: { fromCache: false },
    forEach: (fn) => Object.entries(docs).forEach(([id, j]) => fn({ id, data: () => ({ j }) })),
  });
  const col = (uid) => ({
    doc: (key) => ({ uid, key }),
    get: async () => snapOf((await window.__fbAll(uid)).docs),
    onSnapshot(cb) {
      let last = -1, stop = false;
      (async function poll() {
        while (!stop) {
          const r = await window.__fbAll(uid);
          if (r.version !== last && !stop && !window.__fbDead) { last = r.version; cb(snapOf(r.docs)); }
          await new Promise((res) => setTimeout(res, 250));
        }
      })();
      return () => (stop = true);
    },
  });
  const DB = {
    disableNetwork: async () => {},
    enableNetwork: async () => { window.__fbDead = false; },
    collection: () => ({ doc: (uid) => ({ collection: () => col(uid) }) }),
    async runTransaction(fn) {
      for (let i = 0; i < 10; i++) {
        const seen = {}, writes = [];
        let uid;
        const tx = {
          async get(ref) {
            uid = ref.uid;
            // A connection that died (airplane mode on an iPhone): no answer until it is made again
            if (window.__fbDead) await new Promise(() => {});
            const d = await window.__fbGet(ref.uid, ref.key);
            seen[ref.key] = d.ver;
            return { exists: d.j != null, data: () => ({ j: d.j }) };
          },
          set(ref, data) { uid = ref.uid; writes.push([ref.key, data.j]); },
        };
        const out = await fn(tx);
        if (await window.__fbCommit(uid, seen, writes)) return out;
      }
      throw Object.assign(new Error("aborted"), { code: "aborted" });
    },
  };
  window.firebase = {
    apps: [],
    initializeApp() { this.apps.push({}); },
    auth: Object.assign(() => AUTH, { GoogleAuthProvider: class { setCustomParameters() {} } }),
    firestore: Object.assign(() => DB, { FieldValue: { serverTimestamp: () => 0 } }),
  };
};

module.exports = { fakeCloud };

// Offline support: app shell is precached; Bible text is cached as it is read
// (and prefetched in the background by the app).
// Other apps live on the same bryanwoo988.github.io origin and share the
// Cache Storage, so every cache name carries this app's prefix and only
// caches with that prefix are ever deleted here.
const PREFIX = "bible-";
// Must be "v" + the app version at the top of js/releases.js: the open app compares
// the two to tell whether a newly installed worker is a newer version than itself.
const VERSION = "v1.23.1";
const SHELL = `${PREFIX}shell-${VERSION}`;
const DATA = `${PREFIX}data-v1`; // bump only when the text files change
// Firebase (only loaded for people who sign in) is kept across app updates instead of
// being downloaded again with every version. Bump when the files in vendor/ change.
const VENDOR = `${PREFIX}vendor-firebase-13.4`;
// Names used before the prefix (up to shell-v11 / data-v1). Nobody else on
// the origin uses them; the downloaded text is moved over, not fetched again.
const LEGACY_SHELL = /^shell-v\d+$/;
const LEGACY_DATA = "data-v1";

// Every file of the app and its fingerprint, written by tools/stamp.js (run it before each release).
const SHELL_FILES = {
  "./": "c2ae07cf70159fd9",
  "index.html": "c2ae07cf70159fd9",
  "css/app.css": "1de30f54f33acf63",
  "js/app.js": "da8035c8e2599285",
  "js/books.js": "f58e46021aa857ee",
  "js/intro.js": "8ef2f2d14f5fc6bc",
  "js/intro-zht.js": "fdf3c487597ede05",
  "js/i18n.js": "6ef88c9b039fd9b3",
  "js/strings/zhs.js": "292607e38b90e942",
  "js/strings/zht.js": "8dcfe5f47b87014e",
  "js/strings/en.js": "138ca496e5b6302b",
  "js/store.js": "06f37e1a19d3e33b",
  "js/sync.js": "5b2eb5443222be88",
  "js/topics.js": "495aa0bf9b9a9a97",
  "js/share.js": "624a7bd45cd755e4",
  "js/rich.js": "2ab4db61ed718329",
  "js/versions.js": "38918a3d0e8f3a03",
  "js/search.js": "10b4210ab6091e41",
  "js/prayers.js": "da7e48d753948d27",
  "js/releases.js": "46daa22e3ee6006b",
  "whatsnew.js": "82d79f8537433465",
  "qr.svg": "0a3548684dcba013",
  "manifest.webmanifest": "24481e0406f66a23",
  "icons/icon-192.png": "0d6aec0c51775a9f",
  "icons/icon-512.png": "45e720c8b0dd9412",
  "icons/apple-touch-icon.png": "1fc446dcf7115a03",
  "icons/logo.png": "d184b7307b9aceed",
  "icons/favicon-64.png": "7d0f5289364b8e5d",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hashOf = async (buf) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");

/**
 * One file of this version, straight from the server. For some minutes after an update the
 * server can still hand out the old copy of a file: then ask again, and in the end give up,
 * so that this version is not put in now (the app tries again later) rather than mixed.
 */
async function getFile(name, want) {
  for (let i = 0; ; i++) {
    const res = await fetch(`${name}${i ? `?v=${VERSION}-${Date.now()}` : ""}`, { cache: "reload" });
    const buf = res.ok && (await res.arrayBuffer());
    if (buf && (await hashOf(buf)) === want) {
      // "no-cache": the browser must ask this worker each time, and not keep a copy of its
      // own that would still be there after the next update.
      return new Response(buf, { headers: { "Content-Type": res.headers.get("Content-Type") || "", "Cache-Control": "no-cache" } });
    }
    if (i === 3) throw new Error(`${name} is not the ${VERSION} one yet`);
    await sleep(1000 * (i + 1));
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    // All of them first, then into the cache
    const files = await Promise.all(Object.entries(SHELL_FILES).map(async ([name, want]) => [name, await getFile(name, want)]));
    const shell = await caches.open(SHELL);
    await Promise.all(files.map(([name, res]) => shell.put(name, res)));
    await self.skipWaiting();
  })());
});

// The page asks which version this worker is, to know whether it is newer than itself.
self.addEventListener("message", (e) => {
  if (e.data === "version") e.source?.postMessage({ version: VERSION });
});

async function moveLegacyData(keys) {
  if (!keys.includes(LEGACY_DATA)) return;
  const [from, to] = await Promise.all([caches.open(LEGACY_DATA), caches.open(DATA)]);
  const scope = new URL("./", self.location).href;
  for (const req of await from.keys()) {
    if (!req.url.startsWith(scope)) continue;
    const res = await from.match(req);
    if (res && !(await to.match(req))) await to.put(req, res);
  }
  await caches.delete(LEGACY_DATA);
}

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await moveLegacyData(keys);
    const old = keys.filter((k) => (k.startsWith(PREFIX) && ![SHELL, DATA, VENDOR].includes(k)) || LEGACY_SHELL.test(k));
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  // Bible text and Firebase never change under the same name: cache first, kept across updates.
  const keep = url.pathname.includes("/data/") ? DATA : url.pathname.includes("/vendor/") ? VENDOR : null;
  if (keep) {
    e.respondWith(
      caches.open(keep).then(async (cache) => {
        const hit = await cache.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      }),
    );
    return;
  }

  // App shell: straight from this version's cache, so the app opens at once with no
  // waiting on the network. The cache holds exactly the files of this version (put in
  // at install), so files are never mixed; a new version comes as a new worker with
  // its own cache, and the open app reloads into it. Files not in the list (Firebase,
  // pictures) are fetched once and kept.
  e.respondWith((async () => {
    const shell = await caches.open(SHELL);
    const hit = await shell.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(url.href, { cache: "no-cache", credentials: "same-origin" });
      if (res.ok) shell.put(e.request, res.clone());
      return res;
    } catch {
      return (e.request.mode === "navigate" && (await shell.match("index.html"))) || Response.error();
    }
  })());
});

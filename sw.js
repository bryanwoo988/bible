// Offline support: app shell is precached; Bible text is cached as it is read
// (and prefetched in the background by the app).
// Other apps live on the same bryanwoo988.github.io origin and share the
// Cache Storage, so every cache name carries this app's prefix and only
// caches with that prefix are ever deleted here.
const PREFIX = "bible-";
// Must be "v" + the app version at the top of js/releases.js: the open app compares
// the two to tell whether a newly installed worker is a newer version than itself.
const VERSION = "v1.20.0";
const SHELL = `${PREFIX}shell-${VERSION}`;
const DATA = `${PREFIX}data-v1`; // bump only when the text files change
// Firebase (only loaded for people who sign in) is kept across app updates instead of
// being downloaded again with every version. Bump when the files in vendor/ change.
const VENDOR = `${PREFIX}vendor-firebase-13.4`;
// Names used before the prefix (up to shell-v11 / data-v1). Nobody else on
// the origin uses them; the downloaded text is moved over, not fetched again.
const LEGACY_SHELL = /^shell-v\d+$/;
const LEGACY_DATA = "data-v1";

const SHELL_FILES = [
  "./",
  "index.html",
  "css/app.css",
  "js/app.js",
  "js/books.js",
  "js/intro.js",
  "js/intro-zht.js",
  "js/i18n.js",
  "js/strings/zhs.js",
  "js/strings/zht.js",
  "js/strings/en.js",
  "js/store.js",
  "js/sync.js",
  "js/share.js",
  "js/rich.js",
  "js/versions.js",
  "js/search.js",
  "js/prayers.js",
  "js/releases.js",
  "whatsnew.js",
  "qr.svg",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "icons/logo.png",
  "icons/favicon-64.png",
];

self.addEventListener("install", (e) => {
  // Straight from the server (not the browser's HTTP cache), so a new version is really new.
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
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

// Writes the fingerprint of every app file into sw.js. Run it last, before each release:
//   node tools/stamp.js [folder]      (add --check to only compare)
// A phone puts a new version in only when every file it downloaded has the fingerprint
// listed here, so files of two versions are never mixed.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const args = process.argv.slice(2);
const root = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(__dirname, ".."));
const file = path.join(root, "sw.js");
const sw = fs.readFileSync(file, "utf8");
const block = /const SHELL_FILES = \{[\s\S]*?\n\};/;
const names = [...sw.match(block)[0].matchAll(/^ {2}"([^"]+)":/gm)].map((m) => m[1]);
const hash = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f === "./" ? "index.html" : f))).digest("hex").slice(0, 16);
// Every module the app needs to start is fetched at once (index.html), not one after another
const preloaded = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
const needs = new Set();
(function walk(f) {
  if (needs.has(f)) return;
  needs.add(f);
  for (const m of fs.readFileSync(path.join(root, f), "utf8").matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+"(\.[^"]+)"/gm)) walk(path.posix.join(path.posix.dirname(f), m[1]));
})("js/app.js");
const late = [...needs].filter((f) => !preloaded.includes(f));
if (late.length) { console.error(`index.html: add <link rel="modulepreload" href="..."> for ${late.join(", ")}`); process.exit(1); }
const next = sw.replace(block, `const SHELL_FILES = {\n${names.map((f) => `  "${f}": "${hash(f)}",`).join("\n")}\n};`);
if (args.includes("--check")) {
  if (next !== sw) { console.error("sw.js is out of date: run node tools/stamp.js"); process.exit(1); }
  console.log("sw.js matches every file");
} else {
  fs.writeFileSync(file, next);
  console.log(`stamped ${names.length} files`);
}

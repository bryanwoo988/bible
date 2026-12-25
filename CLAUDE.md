# Release rule

Every change that ships to users adds an entry at the top of `js/releases.js` (and set `VERSION` in `sw.js` to "v" + the new version, e.g. `v1.9.0`):
the new version number, today's date (YYYY-MM-DD), and what changed in plain
words for users, in every language the app supports. After the update the app
shows these notes once ("what's new" sheet: version, date, changes), and the
About/Settings screen shows the current version and the full history.

Then, as the very last step before committing, run `node tools/stamp.js`: it writes
each app file's fingerprint into `sw.js`. Phones refuse a version whose files do not
match, so a release without it (or with a file edited afterwards) never reaches users.
New app files must be listed in `SHELL_FILES` in `sw.js` first.

Version numbers: bug fixes bump the last digit, new features the middle one.

Shared standard for all of Bryan Woo's apps (including new ones):
https://github.com/bryanwoo988/woobrothers.my/blob/main/APP-STANDARDS.md

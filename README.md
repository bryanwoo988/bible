# 圣经 · 中英对照 Bible PWA

A simple bilingual (Chinese / English) Bible app that installs on a phone's home screen and works offline.

## Features

- **中英对照**: each verse shows one line of Chinese, then one line of English, or one language only (经文显示)
- **底部导航**: 内容 (book list → chapters → reading), 祷告, 我的 (笔记 · 见证 · 画线 · 收藏 · 历史, tabs at the bottom), 设定
- **祷告**: Scripture to pray with, in 17 topics (`js/prayers.js` keeps only the references; the text comes from the chosen versions, labelled with each version's name), a one-passage-at-a-time "pray through" mode with read-aloud, word highlights and notes (shared with the reader), your own topics and passages added from the Bible (祷告 button), side notes per passage with 已蒙应允, the verses around a passage shown in place, prayer visits in 历史, and the Lord's Prayer and Apostles' Creed (English: © 1988 English Language Liturgical Consultation)
- **内容**: 主题 (passages for everyday occasions: 15 built-in themes in `js/topics.js` plus the user's 收藏 folders, written out to read, copy or share), 选经文 on tiles (all books of a testament on one page → chapter numbers → verse numbers, three taps; the reader's title is two buttons, book and chapter; a switch opens the choice in a new tab), recent passages, reference search (`约3:16`, `John 3:16`, `1co13`) and keyword search (`神爱世人`, `faith hope`) with the words highlighted, results grouped by book, and the words marked in the opened chapter
- **多分页**: keep several passages open (sermon text plus cross-references), switch with one tap, press and hold to reorder
- **朗读**: read-aloud mode switch in the header. When on, tap a verse to listen from there; the player has a progress bar, speed control and voice choice, and continues into the next chapter. When off, tapping verses selects them for marking
- **标记**: press and hold to select any words, even across verses, then highlight or underline in 5 colours, add a note, copy or save; whole verses can be marked too
- **导读**: an introduction to every book in Chinese and English (author, date, theme, summary, key verse, outline)
- **收藏** (under 我的): save verses and prayer passages into your own folders (create, rename, delete, drag to reorder, add a verse by typing its reference; 选择 or a long press picks several to move, copy, delete or merge into one passage); old bookmarks are in 未分类
- **见证** (under 我的): write testimonies freely (headings, bold, underline, lists and quotes from a toolbar above the keyboard, kept as lightly marked plain text by `js/rich.js`; pasted text with broken lines is joined into paragraphs; saved while typing, optional title, a date that can be changed) and link verses later by reference, by words, from the book list or from saved passages and highlights; a heart in the reader marks linked verses; share as text
- **历史** (under 我的): a reading log by date and time, showing book, chapter and verse
- **界面语言**: English, 简体中文 or 繁體中文, chosen on first launch
- **设定**: font size, light/dark mode, versions, read-aloud voices, backup and restore
- **登录与同步**: sign in with Google (first-run welcome or 设定 → 账号) to keep notes, marks, saved passages, prayer topics and reading history the same on phone, computer and iPad; without signing in everything stays on the device (localStorage / IndexedDB)
- **启动画面**: the same picture on the iPhone/iPad launch screen (`splash/`, drawn by `node tools/splash.js` from `splash/source.html`) and in the app while it starts; on the first run the logo glides up into the welcome page

## 登录与同步 Sign-in and sync

Firebase project `bible-988` (its own project, separate from other apps; config in `js/sync.js`). Firebase is loaded from `vendor/` only for people who sign in. Each kind of data is one Firestore document, `users/{uid}/data/{key}`, holding the value as JSON; changes are merged three ways (this device, the cloud, and what both had at the last sync), so edits and deletes made on different devices are all kept. In the Firebase console: Authentication → Google enabled, `bryanwoo988.github.io` an authorized domain, and the Firestore rules in `firestore.rules`.

## 译本 Versions

- **Built in:** 和合本 (1919, public domain), simplified (`data/cuv`) and traditional (`data/cuvt`, converted with OpenCC).
- **NIV** (`data/niv`, built with `tools/build_niv.py`): Scripture quotations taken from The Holy Bible, New International Version® NIV®. Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.™ Used by permission. All rights reserved worldwide.
- **NLT** (`data/nlt`, built with `tools/build_nlt.py`, used with the owner's permission from Tyndale House): Scripture quotations are taken from the Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House Publishers, Carol Stream, Illinois 60188. All rights reserved. The source keeps only the first row of each table in Numbers 1–2, so the other rows (Num 1:21–43 and parts of 2:4–30) are blank.
- **Other versions:** import a JSON file under 设置 → 导入译本. Imported versions are stored only on that device.

## Releasing an update

Add an entry at the top of `js/releases.js` (version, date, and what changed in 简体 / 繁體 / English) and set `VERSION` in `sw.js` to `"v"` + that version (e.g. `v1.9.0`): the open app compares the two to know a newer version has arrived. Last of all run `node tools/stamp.js`, which writes every file's fingerprint into `sw.js`: a phone puts a new version in only when all its files match, so versions are never mixed. New versions go in by themselves: at once when the app is opened or brought back, quietly in the background, or from an "update" bar while it is in use (never over a note being written, a selection or read-aloud). Settings → the version card shows the version and checks for a new one when tapped. After the update, the app shows the new entries once, and Settings → 更新记录 lists them all (`whatsnew.js`, shared by all of Bryan Woo's apps).

## Development

It's a static site with no build step:

```bash
python3 -m http.server 8765
```

`node test/update.js` checks, with the real service worker, that new versions arrive without closing the app (needs Playwright).

`node test/sheet-scroll.js` checks that saving a note leaves the chapter where you were reading.

`node test/pray-marks.js` checks marking words and notes on the prayer page, prayer history and context in place.

`node test/pray-topics.js` checks your own prayer topics, adding passages from the Bible, and side notes.

`node test/folders.js` checks 收藏: saving into folders, creating, renaming, reordering and deleting them, and old bookmarks moving to 未分类.
`node test/pray-filter.js` checks a prayer topic's filters (有小记, 没小记, 已蒙应允) sorting by 小记 date or by when a passage was added, and 逐段默念 following them.
`node test/welcome.js` checks the first run's welcome screen (logo, three lines on what the app is for, the sign-in card) on every screen size, language and look.
`node test/picker.js` checks choosing a passage on tiles, tabs, and that it fits every screen from a 320px phone to a computer.
`node test/kb.js` checks writing a long testimony with the phone's keyboard up (imitated): title bar on top, format buttons on the keyboard, nothing jumps.

`node test/sweep.js` opens every page in 简体, 繁體 and English, light and dark, on a small phone, and checks for JS errors, anything spilling out of its box and untranslated text.
`node test/undo.js` checks that deleting a note, a highlight or a saved passage offers 撤销 for 3 seconds.
`node test/sync.js` checks Google sign-in and sync between a phone and an iPad (Firebase replaced by `test/fake-firebase.js`): data going up on first sign-in, another device's edits reaching an open page, deletes, changes made on both at once, and signing out.
`node test/perf.js` measures how long the app takes to open on a slow phone over a mobile connection (first visit and later visits, signed out and signed in).
`node test/share.js [shots-dir]` checks verse pictures (look, size, language, font, the quote mark and footer switches, remembered choices, sharing a PNG; from the reader and the prayer page) and the search on 我的 (notes, marks, prayer notes, folders; tapping a result).
`node test/toolbar.js [shots-dir]` checks Settings → the toolbar for selected verses: dragging a button to a new place, turning one off, the preview, the reader's bar after reopening, and reset; and that the colour dots fit on small phones in English.
`node test/features.js` walks through the rest: chapters and tabs, Bible search (Chinese, English, references), verse and word notes, highlights and undo, copy, the book introduction, versions, languages, font size and display, backup and restore on another phone, and clearing history.
`node test/testi.js [shots-dir]` checks 见证: writing, saving while typing, dates, linking and unlinking verses in every way, hearts in the reader, search, sharing, delete and undo, backup, and merging edits from two devices.
`node test/rich.js [shots-dir]` checks the testimony editor: every format button, Enter and Backspace, undo and redo, pasting and tidying broken lines, the toolbar above the keyboard, reading and sharing.
`node test/folder-select.js` checks 选择 in a folder: select all, move, copy, merge into one passage and delete.

After editing `js/strings/zhs.js` or `js/intro.js`, regenerate the 繁體 files (needs `pip install opencc-python-reimplemented`):

```bash
python tools/build_zht.py
```

To rebuild the 和合本 data from the PDF (needs `pip install pymupdf opencc-python-reimplemented`):

```bash
python tools/pdf2json.py cuv "Chinese/简体中文和合本圣经(CUV).pdf" /tmp/cuv.json
python tools/build_cuv.py /tmp/cuv.json
```

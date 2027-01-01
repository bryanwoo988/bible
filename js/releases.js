// What changed in each version, newest first. Every update adds an entry here
// (and bumps VERSION in sw.js); after an update the app shows the new entries
// once, and Settings → "What's new" lists them all (whatsnew.js).
export const RELEASES = [
  {
    v: "1.24.0", date: "2027-01-01",
    notes: {
      zh: ["第一次打开的欢迎页重新设计：标志下面用三行介绍 app 可以做什么（几下找到经文、边读边写笔记和画线、笔记全部保存）", "拿掉标志后面一圈一圈的圆，启动画面也一样"],
      zht: ["第一次開啟的歡迎頁重新設計：標誌下面用三行介紹 app 可以做什麼（幾下找到經文、邊讀邊寫筆記和畫線、筆記全部儲存）", "拿掉標誌後面一圈一圈的圓，啟動畫面也一樣"],
      en: ["The welcome screen of the first run is redesigned: three lines under the logo say what the app is for (find any verse in a few taps, write notes and highlight as you read, all your notes are saved)", "The circles behind the logo are gone, on the launch screen too"],
    },
  },
  {
    v: "1.23.2", date: "2026-12-31",
    notes: {
      zh: ["选书卷页的「旧约 / 新约 / 主题」变大、变明显，也写两种语言：中文在上，英文在下。选中的用你的主题颜色"],
      zht: ["選書卷頁的「舊約 / 新約 / 主題」變大、變明顯，也寫兩種語言：中文在上，英文在下。選中的用你的主題顏色"],
      en: ["Old Testament / New Testament / Themes are now large headings in both languages, Chinese above English; the chosen one is in your theme’s colour"],
    },
  },
  {
    v: "1.23.1", date: "2026-12-31",
    notes: {
      zh: ["选章、选节的页面：上面的标题和「书卷」框也写两种语言，英文在上，中文在下", "章数下面那行小字不再重复书名，只写有几章"],
      zht: ["選章、選節的頁面：上面的標題和「書卷」框也寫兩種語言，英文在上，中文在下", "章數下面那行小字不再重複書名，只寫有幾章"],
      en: ["Choosing a chapter or verse: the title and the Book box now show both names too, English above Chinese", "The small line under the chapters no longer repeats the book’s name"],
    },
  },
  {
    v: "1.23.0", date: "2026-12-31",
    notes: {
      zh: ["选书卷的格子现在两种语言都写：英文在上，中文在下。不管 app 设成中文还是英文都一样"],
      zht: ["選書卷的格子現在兩種語言都寫：英文在上，中文在下。不管 app 設成中文還是英文都一樣"],
      en: ["The book tiles now show both names: English above, Chinese below, whichever language the app is set to"],
    },
  },
  {
    v: "1.22.0", date: "2026-12-30",
    notes: {
      zh: ["新功能「主题」：选经文页的「旧约 / 新约」旁边多了「主题」，平常会用到的经文一组一组放好，要用时马上找到", "常用主题有 15 个：平安、安慰、惧怕忧虑、感恩、盼望、信心、生病医治、饶恕、引导、婚礼、安息礼拜、生日祝福、新年、圣诞、复活节", "点一个主题，经文直接写出来；点一段就跳去读，也可以全部复制或分享", "「我的主题」就是你在「收藏」里的文件夹；常用主题也可以一键加到自己的"],
      zht: ["新功能「主題」：選經文頁的「舊約 / 新約」旁邊多了「主題」，平常會用到的經文一組一組放好，要用時馬上找到", "常用主題有 15 個：平安、安慰、懼怕憂慮、感恩、盼望、信心、生病醫治、饒恕、引導、婚禮、安息禮拜、生日祝福、新年、聖誕、復活節", "點一個主題，經文直接寫出來；點一段就跳去讀，也可以全部複製或分享", "「我的主題」就是你在「收藏」裡的資料夾；常用主題也可以一鍵加到自己的"],
      en: ["New: Themes. Next to Old / New Testament there is now Themes: passages for everyday occasions kept in groups, ready when you need them", "15 common themes: Peace, Comfort, Fear & worry, Gratitude, Hope, Faith, Sickness & healing, Forgiveness, Guidance, Wedding, Funeral, Birthday, New Year, Christmas, Easter", "Tap a theme and its passages are written out; tap one to read it there, or copy or share them all", "“My themes” are your saved folders; a common theme can be added to yours with one tap"],
    },
  },
  {
    v: "1.21.2", date: "2026-12-30",
    notes: {
      zh: ["选书卷时，所有书名的字一样大（之前长的书名字比较小）"],
      zht: ["選書卷時，所有書名的字一樣大（之前長的書名字比較小）"],
      en: ["Choosing a book: every name is now the same size (long names used to be smaller)"],
    },
  },
  {
    v: "1.21.1", date: "2026-12-30",
    notes: {
      zh: ["英文界面选书卷时，书名写全名（如 1 Corinthians），不再用缩写"],
      zht: ["英文介面選書卷時，書名寫全名（如 1 Corinthians），不再用縮寫"],
      en: ["Choosing a book now shows full names (e.g. 1 Corinthians) instead of short forms"],
    },
  },
  {
    v: "1.21.0", date: "2026-12-30",
    notes: {
      zh: ["选经文更快：书卷、章、节都是一格一格的，点三下就到。全部书卷在一页，按一下就跳到章，再按一下跳到节", "上面的书名和章数分成两个按钮：点书名换书卷，点数字换章", "分页都留着：选经文时可以打开「开在新分页」，原来读的那章留着不动", "搜索（如 约 3 16）和最近查阅照旧"],
      zht: ["選經文更快：書卷、章、節都是一格一格的，點三下就到。全部書卷在一頁，按一下就跳到章，再按一下跳到節", "上面的書名和章數分成兩個按鈕：點書名換書卷，點數字換章", "分頁都留著：選經文時可以開啟「開在新分頁」，原來讀的那章留著不動", "搜尋（如 約 3 16）和最近查閱照舊"],
      en: ["Faster passage picking: books, chapters and verses are tiles, three taps and you are there. All books fit one page; a tap goes to the chapters, another to the verses", "The title is now two buttons: tap the book’s name to change book, the number to change chapter", "Tabs stay: while picking, switch on “Open in a new tab” and the chapter you were reading stays open", "Search (e.g. John 3:16) and recent passages work as before"],
    },
  },
  {
    v: "1.20.3", date: "2026-12-26",
    notes: {
      zh: ["第一次打开 app 更快了", "修正：见证里在粗体字中间再加下划线，重新打开后记号可能乱掉", "一篇损坏的见证不会再让整个见证列表打不开"],
      zht: ["第一次開啟 app 更快了", "修正：見證裡在粗體字中間再加底線，重新開啟後記號可能亂掉", "一篇損壞的見證不會再讓整個見證列表打不開"],
      en: ["The app opens faster the first time", "Fixed: underlining words inside bold text in a testimony could leave stray marks after reopening", "One damaged testimony can no longer stop the whole list from opening"],
    },
  },
  {
    v: "1.20.2", date: "2026-12-26",
    notes: {
      zh: ["修正：在 iPhone 上编辑见证时，键盘一出来画面就跳到最后、上面的标题栏不见、看不到工具列。现在标题栏留在上面，工具列贴在键盘上面，文字留在你点的地方"],
      zht: ["修正：在 iPhone 上編輯見證時，鍵盤一出來畫面就跳到最後、上面的標題列不見、看不到工具列。現在標題列留在上面，工具列貼在鍵盤上面，文字留在你點的地方"],
      en: ["Fixed: editing a testimony on iPhone, the page jumped to the end when the keyboard came up, the title bar disappeared and the toolbar could not be seen. The title bar now stays on top, the toolbar sits on the keyboard, and the words stay where you tapped"],
    },
  },
  {
    v: "1.20.1", date: "2026-12-26",
    notes: {
      zh: ["修正：更新后有时新旧版本混在一起，见证的输入框变得很小、段落挤在一起、看不到工具列。现在每个文件都核对过，才会换成新版本"],
      zht: ["修正：更新後有時新舊版本混在一起，見證的輸入框變得很小、段落擠在一起、看不到工具列。現在每個檔案都核對過，才會換成新版本"],
      en: ["Fixed: after an update, old and new parts of the app could be mixed, so a testimony’s text box was tiny, its paragraphs ran together and the toolbar was missing. Every file is now checked before a new version goes in"],
    },
  },
  {
    v: "1.20.0", date: "2026-12-26",
    notes: {
      zh: [
        "写见证时，键盘上面多了工具列：撤销、重做、小标题、粗体、下划线、列表、引用",
        "从 Email、PDF 或 Word 贴上的文字，断掉的行会自动接成完整的段落；整理得不对可以按「撤销」",
        "已经写好的见证：按「编辑」，点一下内容，再按「整理段落」，断行和多余的空行就会整理好",
        "修正：见证里每一行右边空掉一截、段落参差不齐",
      ],
      zht: [
        "寫見證時，鍵盤上面多了工具列：撤銷、重做、小標題、粗體、下劃線、列表、引用",
        "從 Email、PDF 或 Word 貼上的文字，斷掉的行會自動接成完整的段落；整理得不對可以按「撤銷」",
        "已經寫好的見證：按「編輯」，點一下內容，再按「整理段落」，斷行和多餘的空行就會整理好",
        "修正：見證裡每一行右邊空掉一截、段落參差不齊",
      ],
      en: [
        "Writing a testimony: a toolbar above the keyboard with undo, redo, headings, bold, underline, lists and quotes",
        "Text pasted from an e-mail, a PDF or Word is joined back into whole paragraphs; tap Undo if you want it as it was",
        "For a testimony you already have: tap Edit, tap the text, then Tidy, and broken lines and extra blank lines are put right",
        "Fixed: lines in a testimony that broke early and left ragged paragraphs",
      ],
    },
  },
  {
    v: "1.19.0", date: "2026-12-25",
    notes: {
      zh: [
        "新功能：「我的」多了「见证」，想到什么就直接写，不用先选经文，边写边自动保存；标题可以不填，日期可以改成当时的日子",
        "过后随时按「连接经文」：输入「诗 23:4」或几个字，或从圣经目录、收藏、画线里选，一篇可以连接多节",
        "读圣经时，连接过见证的经文旁边会有一个心形图标，点一下就打开那篇见证",
        "见证可以连同经文一起分享成文字，也会同步、备份，并能在「我的」搜索到",
        "修正：「我的」的搜索框按退格删不掉字、用键盘打英文打不进去",
      ],
      zht: [
        "新功能：「我的」多了「見證」，想到什麼就直接寫，不用先選經文，邊寫邊自動儲存；標題可以不填，日期可以改成當時的日子",
        "過後隨時按「連結經文」：輸入「詩 23:4」或幾個字，或從聖經目錄、收藏、畫線裡選，一篇可以連結多節",
        "讀聖經時，連結過見證的經文旁邊會有一個心形圖示，點一下就打開那篇見證",
        "見證可以連同經文一起分享成文字，也會同步、備份，並能在「我的」搜尋到",
        "修正：「我的」的搜尋框按退格刪不掉字、用鍵盤打英文打不進去",
      ],
      en: [
        "New: Testimony on the Mine page. Just write, no verse needed first; it saves as you type. The title is optional and the date can be set to when it happened",
        "Link verses whenever you like: type “Psalm 23:4” or a few words, or pick from the Bible, your saved passages or highlights. One testimony can have several",
        "While reading, a heart beside a verse shows it is linked to a testimony; tap it to open the testimony",
        "Share a testimony as text together with its verses. Testimonies are also synced, backed up and found by the search on Mine",
        "Fixed: in the search box on Mine, backspace and typed letters did not work",
      ],
    },
  },
  {
    v: "1.18.2", date: "2026-12-09",
    notes: {
      zh: [
        "修正：多次打开「设定」后，按一次「立即同步」或「登出」会重复执行好几次，现在只执行一次",
        "画线很多的人：打开每一章快了很多（例如有 3000 个画线时，快了约 5 倍）",
        "「我的」页的笔记、画线、历史列表很长时，打开和切换都更顺，不再卡一下",
        "「设定」打开得更快",
        "打开 App 后不再每次重新读取已存好的全部经文，只下载还没存的部分，更省电、更省内存",
        "已登录的人：更新 App 后不用再重新下载同步用的程序",
        "画线列表里，和合本并入上一节的经文会写「（并入上节）」，不再是空白",
      ],
      zht: [
        "修正：多次打開「設定」後，按一次「立即同步」或「登出」會重複執行好幾次，現在只執行一次",
        "畫線很多的人：打開每一章快了很多（例如有 3000 個畫線時，快了約 5 倍）",
        "「我的」頁的筆記、畫線、歷史列表很長時，打開和切換都更順，不再卡一下",
        "「設定」打開得更快",
        "打開 App 後不再每次重新讀取已存好的全部經文，只下載還沒存的部分，更省電、更省記憶體",
        "已登入的人：更新 App 後不用再重新下載同步用的程式",
        "畫線列表裡，和合本併入上一節的經文會寫「（併入上節）」，不再是空白",
      ],
      en: [
        "Fixed: after opening Settings several times, one tap on “Sync now” or “Sign out” ran several times; now it runs once",
        "If you have many highlights, chapters open much faster (about 5 times faster with 3,000)",
        "Long lists of notes, highlights and history on the Mine page open and switch smoothly, without a pause",
        "Settings opens faster",
        "On opening, the app no longer reads through all the saved Bible text again; it only downloads what isn't saved yet, which saves battery and memory",
        "Signed-in users: after an update, the sync code no longer has to download again",
        "In the highlights list, a verse the 和合本 joins to the one before now says so instead of showing nothing",
      ],
    },
  },
  {
    v: "1.18.1", date: "2026-12-06",
    notes: {
      zh: [
        "修正：选了几个字按「笔记」后什么都没写就按「保存」，不会再出现「笔记已删除」",
        "修正：英文的经文出处写成 “Psalm 23”（一篇诗篇），不再是 “Psalms 23”；书卷列表仍是 “Psalms”",
        "经文图片第一次打开时，语言跟着你读经的显示方式（例如只显示中文，图片就先用中文）",
      ],
      zht: [
        "修正：選了幾個字按「筆記」後什麼都沒寫就按「儲存」，不會再出現「筆記已刪除」",
        "修正：英文的經文出處寫成 “Psalm 23”（一篇詩篇），不再是 “Psalms 23”；書卷列表仍是 “Psalms”",
        "經文圖片第一次打開時，語言跟著你讀經的顯示方式（例如只顯示中文，圖片就先用中文）",
      ],
      en: [
        "Fixed: tapping Save on a new note for selected words without writing anything no longer says “Note deleted”",
        "Fixed: English references now say “Psalm 23” for one psalm instead of “Psalms 23”; the book list still says “Psalms”",
        "The first time you make a verse picture, its language follows how you read (Chinese only, for example)",
      ],
    },
  },
  {
    v: "1.18.0", date: "2026-12-06",
    notes: {
      zh: [
        "新功能：选取经文时下面那排按钮可以自己安排。到「设定 → 选取经文时的工具栏」，按住 ≡ 拖动换顺序，不用的按钮（例如朗读）可以关掉，上面会即时显示样子；「恢复默认」可以改回来",
        "修正：英文界面或小手机上，颜色圆点不会再超出画面",
      ],
      zht: [
        "新功能：選取經文時下面那排按鈕可以自己安排。到「設定 → 選取經文時的工具列」，按住 ≡ 拖動換順序，不用的按鈕（例如朗讀）可以關掉，上面會即時顯示樣子；「恢復預設」可以改回來",
        "修正：英文介面或小手機上，顏色圓點不會再超出畫面",
      ],
      en: [
        "New: arrange the buttons shown when you select verses. In Settings → Toolbar for selected verses, hold ≡ and drag to change the order, and turn off buttons you don't use (Listen, for example); a preview shows how it will look, and “Reset to default” puts it back",
        "Fixed: in English or on small phones, the colour dots no longer run off the screen",
      ],
    },
  },
  {
    v: "1.17.0", date: "2026-12-06",
    notes: {
      zh: [
        "新功能：把经文做成图片分享。选取经文后按「图片」（在祷告页的经文下方也有），有 6 种背景、3 种尺寸（正方形、直式、横式），可选中英或只有一种语言、宋体或黑体，也可以关掉大引号和底部的「圣经 App」字样，然后直接分享或保存",
        "新功能：「我的」页最上面可以搜索，一次找出符合的笔记、画线、祷告小记和收藏夹，找到的字会标出来，点一下就打开",
      ],
      zht: [
        "新功能：把經文做成圖片分享。選取經文後按「圖片」（在禱告頁的經文下方也有），有 6 種背景、3 種尺寸（正方形、直式、橫式），可選中英或只有一種語言、宋體或黑體，也可以關掉大引號和底部的「聖經 App」字樣，然後直接分享或儲存",
        "新功能：「我的」頁最上面可以搜尋，一次找出符合的筆記、畫線、禱告小記和收藏夾，找到的字會標出來，點一下就打開",
      ],
      en: [
        "New: share a verse as a picture. Select verses and tap “Image” (it's also under the passage on the prayer pages). Pick one of 6 backgrounds, 3 sizes (square, tall, wide), both languages or one, a serif or sans font, and turn the big quote mark or the “Bible App” line off, then share or save it",
        "New: search at the top of the Mine page finds your notes, highlights, prayer notes and folders at once, with the words marked; tap one to open it",
      ],
    },
  },
  {
    v: "1.16.2", date: "2026-12-06",
    notes: {
      zh: [
        "App 打开得更快：第二次以后打开，经文几乎立刻出现，不用再等网络；启动画面也更快消失",
        "第一次打开时，程序会一起下载，不再一个接一个等",
        "导读的内容在打开导读时才载入；已登录的人，同步会在经文显示出来之后才开始，不会拖慢打开速度",
      ],
      zht: [
        "App 打開得更快：第二次以後打開，經文幾乎立刻出現，不用再等網路；啟動畫面也更快消失",
        "第一次打開時，程式會一起下載，不再一個接一個等",
        "導讀的內容在打開導讀時才載入；已登入的人，同步會在經文顯示出來之後才開始，不會拖慢打開速度",
      ],
      en: [
        "The app opens faster: from the second time on, the Bible text appears almost at once without waiting for the network, and the launch screen goes away sooner",
        "The first time, the app's files download all together instead of one after another",
        "Book introductions load when you open one, and when you're signed in, syncing starts after the text is on screen, so neither slows down opening the app",
      ],
    },
  },
  {
    v: "1.16.1", date: "2026-12-06",
    notes: {
      zh: [
        "修正：关掉飞行模式或重新连上网络后，同步不会再一直停在「同步中」，会自动重新连线，把离线时的修改送上去",
        "修正：离线时打开 App，连上网络后会重新显示你的 Google 头像",
      ],
      zht: [
        "修正：關掉飛航模式或重新連上網路後，同步不會再一直停在「同步中」，會自動重新連線，把離線時的修改送上去",
        "修正：離線時打開 App，連上網路後會重新顯示你的 Google 頭像",
      ],
      en: [
        "Fixed: after airplane mode or losing the connection, sync no longer stays on “Syncing”. It reconnects by itself and sends the changes you made offline",
        "Fixed: if the app was opened offline, your Google photo shows again once you're back online",
      ],
    },
  },
  {
    v: "1.16.0", date: "2026-12-06",
    notes: {
      zh: [
        "可以用 Google 登录了：笔记、画线、收藏、祷告主题和阅读记录会在手机、电脑和 iPad 之间自动同步。在任何一台设备上修改或删除，其他设备也会跟着更新",
        "登录后，底部的「设定」会换成你的 Google 头像；设定最上面显示账号、同步状态、「立即同步」和「退出登录」",
        "不登录也可以照常使用，资料只存在这台设备上；退出登录后，这台设备上的资料也会保留",
        "新的启动画面和第一次打开时的欢迎页",
      ],
      zht: [
        "可以用 Google 登入了：筆記、畫線、收藏、禱告主題和閱讀記錄會在手機、電腦和 iPad 之間自動同步。在任何一台裝置上修改或刪除，其他裝置也會跟著更新",
        "登入後，底部的「設定」會換成你的 Google 頭像；設定最上面顯示帳號、同步狀態、「立即同步」和「登出」",
        "不登入也可以照常使用，資料只存在這台裝置上；登出後，這台裝置上的資料也會保留",
        "新的啟動畫面和第一次打開時的歡迎頁",
      ],
      en: [
        "Sign in with Google: your notes, highlights, saved passages, prayer topics and reading history stay in sync on your phone, computer and iPad. Change or delete something on one device and the others follow",
        "Once signed in, Settings in the bottom bar shows your Google photo, and the top of Settings shows your account, sync status, Sync now and Sign out",
        "Everything still works without signing in, with your data kept on this device; signing out keeps what's on this device too",
        "A new launch screen and a new welcome page the first time you open the app",
      ],
    },
  },
  {
    v: "1.15.2", date: "2026-12-06",
    notes: {
      zh: [
        "修正：在较小的手机上，设定里的「经文显示」和「朗读速度」按钮不再超出框外；英文的「我的」分页「History」也不会被切掉",
        "修正：在较小的手机上，自己建的祷告主题名称不再缩成一个字，至少会显示几个字",
        "修正：英文版的「1 passages」改成「1 passage」，只有一章的书显示「1 chapter」",
        "修正：还原备份时，较长祷告主题的祷告历史不会再被漏掉",
      ],
      zht: [
        "修正：在較小的手機上，設定裡的「經文顯示」和「朗讀速度」按鈕不再超出框外；英文的「我的」分頁「History」也不會被切掉",
        "修正：在較小的手機上，自己建的禱告主題名稱不再縮成一個字，至少會顯示幾個字",
        "修正：英文版的「1 passages」改成「1 passage」，只有一章的書顯示「1 chapter」",
        "修正：還原備份時，較長禱告主題的禱告歷史不會再被漏掉",
      ],
      en: [
        "Fixed: on smaller phones, the Bible text and reading speed buttons in Settings stay inside their box, and the History tab in Mine is no longer cut off",
        "Fixed: on smaller phones, your own prayer topic's name no longer shrinks to a single character",
        "Fixed: “1 passages” now reads “1 passage”, and one-chapter books say “1 chapter”",
        "Fixed: restoring a backup no longer drops prayer history from longer prayer topics",
      ],
    },
  },
  {
    v: "1.15.1", date: "2026-12-06",
    notes: {
      zh: ["祷告主题的排序按钮变美了：小圆角按钮，图标和文字靠在一起；左边显示目前有几段经文；筛选按钮在小屏幕上也排得下"],
      zht: ["禱告主題的排序按鈕變美了：小圓角按鈕，圖示和文字靠在一起；左邊顯示目前有幾段經文；篩選按鈕在小螢幕上也排得下"],
      en: ["A neater sort button on prayer topics: a small rounded button with its icon next to the text, the number of passages shown on the left, and the filter buttons fit on smaller screens"],
    },
  },
  {
    v: "1.15.0", date: "2026-12-06",
    notes: {
      zh: [
        "「逐段默念」会跟着筛选和排序走：例如选了「有小记」，就只念有小记的那几段，顺序和页面上一样",
        "加进祷告主题的经文会记下加入的日期，卡片上显示「我加的 · 今天」；排序多了「加入：新到旧」和「加入：旧到新」（主题原本的经文算最早）",
      ],
      zht: [
        "「逐段默念」會跟著篩選和排序走：例如選了「有小記」，就只念有小記的那幾段，順序和頁面上一樣",
        "加進禱告主題的經文會記下加入的日期，卡片上顯示「我加的 · 今天」；排序多了「加入：新到舊」和「加入：舊到新」（主題原本的經文算最早）",
      ],
      en: [
        "Pray through now follows the filter and sort: pick “With notes” and it goes through just those passages, in the order on the page",
        "Passages you add to a prayer topic now keep the day they were added (“Added by you · Today”), and you can sort by it: “Added: newest first” or “oldest first” (the topic's own passages count as the oldest)",
      ],
    },
  },
  {
    v: "1.14.0", date: "2026-12-06",
    notes: {
      zh: [
        "祷告主题多了筛选：全部、有小记、没小记、已蒙应允，每个都显示有几段",
        "也可以按小记的日期排序（新到旧、旧到新），没写小记的经文排在后面；选「原本顺序」就恢复原样",
      ],
      zht: [
        "禱告主題多了篩選：全部、有小記、沒小記、已蒙應允，每個都顯示有幾段",
        "也可以按小記的日期排序（新到舊、舊到新），沒寫小記的經文排在後面；選「原本順序」就恢復原樣",
      ],
      en: [
        "Filter a prayer topic: All, With notes, No notes or Answered, each with how many passages it has",
        "Sort by side-note date (newest or oldest first); passages without a note come last. Pick “Original order” to go back",
      ],
    },
  },
  {
    v: "1.13.2", date: "2026-12-06",
    notes: {
      zh: ["修正：在 iPhone 上按住 ≡ 拖动经文或文件夹时，不会再变成选取文字（整页变蓝）；≡ 也更容易按到"],
      zht: ["修正：在 iPhone 上按住 ≡ 拖動經文或資料夾時，不會再變成選取文字（整頁變藍）；≡ 也更容易按到"],
      en: ["Fixed: on iPhone, holding ≡ to drag a passage or folder no longer starts selecting text (the page turning blue); ≡ is also easier to grab"],
    },
  },
  {
    v: "1.13.1", date: "2026-12-06",
    notes: {
      zh: ["删除收藏文件夹后也能在 3 秒内按「撤销」，文件夹和里面的经文都会回到原来的位置"],
      zht: ["刪除收藏資料夾後也能在 3 秒內按「撤銷」，資料夾和裡面的經文都會回到原來的位置"],
      en: ["Deleting a saved folder can be undone too: tap “Undo” within 3 seconds and the folder comes back where it was, with its passages"],
    },
  },
  {
    v: "1.13.0", date: "2026-12-06",
    notes: {
      zh: [
        "删除笔记、画线或收藏的经文后，下面会出现「撤销」3 秒，按一下就全部恢复，不用再先确认",
        "适用于读经页、祷告页、「我的」里的笔记和画线、收藏文件夹（✕、批量删除、移到、合并），以及祷告主题里你加的经文和小记",
      ],
      zht: [
        "刪除筆記、畫線或收藏的經文後，下面會出現「撤銷」3 秒，按一下就全部恢復，不用再先確認",
        "適用於讀經頁、禱告頁、「我的」裡的筆記和畫線、收藏資料夾（✕、批次刪除、移到、合併），以及禱告主題裡你加的經文和小記",
      ],
      en: [
        "After you delete a note, a highlight or a saved passage, “Undo” shows for 3 seconds; tap it to put everything back. No more “Are you sure?” first",
        "Works in the Bible, on prayer pages, in Mine → Notes and Highlights, in saved folders (✕, delete, move, merge), and for passages and side notes you added to prayer topics",
      ],
    },
  },
  {
    v: "1.12.1", date: "2026-12-06",
    notes: {
      zh: [
        "在收藏文件夹按 ✕ 删除经文前会先问一次，删除后也会提示",
        "从收藏删掉经文后，回到读经页，那节经文的书签符号会跟着消失",
      ],
      zht: [
        "在收藏資料夾按 ✕ 刪除經文前會先問一次，刪除後也會提示",
        "從收藏刪掉經文後，回到讀經頁，那節經文的書籤符號會跟著消失",
      ],
      en: [
        "Tapping ✕ on a saved passage now asks first, and tells you when it's removed",
        "After removing a passage from your saved folders, its bookmark ribbon disappears from the Bible page too",
      ],
    },
  },
  {
    v: "1.12.0", date: "2026-12-06",
    notes: {
      zh: [
        "收藏文件夹可以一次选好几段：点右上角「选择」，或长按一段经文；还有「全选」",
        "选好后可以「移到…」或「复制到…」别的文件夹（也能马上建新文件夹），或一次删除",
        "同一章里连在一起的经文（例如太6:10、6:11、6:12、6:13）可以「合并成一段」，变成太6:10–13",
      ],
      zht: [
        "收藏資料夾可以一次選好幾段：點右上角「選擇」，或長按一段經文；還有「全選」",
        "選好後可以「移到…」或「複製到…」別的資料夾（也能馬上建新資料夾），或一次刪除",
        "同一章裡連在一起的經文（例如太6:10、6:11、6:12、6:13）可以「合併成一段」，變成太6:10–13",
      ],
      en: [
        "Select several passages in a saved folder at once: tap “Select” at the top right, or hold a passage; “Select all” is there too",
        "Then move or copy them to another folder (or a new one), or delete them together",
        "Verses next to each other in one chapter (say Matthew 6:10, 6:11, 6:12 and 6:13) can be merged into one passage, Matthew 6:10–13",
      ],
    },
  },
  {
    v: "1.11.0", date: "2026-12-06",
    notes: {
      zh: [
        "可以自己建祷告主题：「祷告」最上面的「我的主题」→「＋ 新主题」，例如「为妈妈的健康」；可以改名、删除",
        "读经页选好经文后按「祷告」，就能把经文加进任何祷告主题（自己建的或原本的都可以）；在主题里也可以直接输入经文加入",
        "你加的经文会标上「我加的」，可以拿掉，也能按住 ≡ 拖动排列",
        "每段祷告经文都可以写「小记」：直接在卡片里写，不会跳出新视窗；祷告蒙应允时勾选「已蒙应允 ✓」。小记也会出现在逐段默念和「我的 → 笔记」里",
      ],
      zht: [
        "可以自己建禱告主題：「禱告」最上面的「我的主題」→「＋ 新主題」，例如「為媽媽的健康」；可以改名、刪除",
        "讀經頁選好經文後按「禱告」，就能把經文加進任何禱告主題（自己建的或原本的都可以）；在主題裡也可以直接輸入經文加入",
        "你加的經文會標上「我加的」，可以拿掉，也能按住 ≡ 拖動排列",
        "每段禱告經文都可以寫「小記」：直接在卡片裡寫，不會跳出新視窗；禱告蒙應允時勾選「已蒙應允 ✓」。小記也會出現在逐段默念和「我的 → 筆記」裡",
      ],
      en: [
        "Make your own prayer topics: in Pray, under My topics, tap “+ New topic” (such as “Mum's health”); rename or delete them any time",
        "Select verses in the Bible and tap “Pray” to add them to any prayer topic, your own or a built-in one; or type a reference inside a topic",
        "Passages you add are marked “Added by you”; remove them, or hold ≡ to drag them into order",
        "Write a side note on any passage in a topic, right on its card with no extra window, and tick “Answered ✓” when the prayer is answered. Side notes also show in Pray through and in Mine → Notes",
      ],
    },
  },
  {
    v: "1.10.0", date: "2026-12-06",
    notes: {
      zh: [
        "「书签」升级成「收藏」，可以分文件夹：自己建立文件夹、改名、删除，文件夹和里面的经文都能按住 ≡ 拖动排列",
        "「祷告」的每张经文卡片右下角多了书签图标，点一下就能选要收藏到哪个文件夹（可以放好几个）；读经页选好经文后按「收藏」也一样",
        "在文件夹里可以直接输入经文加进去，例如「约3:16」或「腓4:6-7」，也可以把经文移出",
        "以前的书签都在「未分类」里，一个都不会少",
        "「我的」的笔记、画线、收藏、历史分页移到下方，就在底部导航上面，手指更容易按到",
        "「祷告」的经文也可以长按选几个字来画线或写笔记（不用整段），和读经页是同一份：在祷告页画的，打开那一章也看得到；笔记会显示在经文下面",
        "祷告读过的经文会记在「我的 → 历史」，前面有祷告图标，例如「忧虑不安 · 彼得前书 5:7」，点一下就回到那一段",
        "「看上下文」直接在同一页展开前后几节，祷告的经文留在中间；按「收起」收回，想看整章就点「读整章」",
        "「朗读」改成和其他按钮一样的普通按钮",
      ],
      zht: [
        "「書籤」升級成「收藏」，可以分資料夾：自己建立資料夾、改名、刪除，資料夾和裡面的經文都能按住 ≡ 拖動排列",
        "「禱告」的每張經文卡片右下角多了書籤圖示，點一下就能選要收藏到哪個資料夾（可以放好幾個）；讀經頁選好經文後按「收藏」也一樣",
        "在資料夾裡可以直接輸入經文加進去，例如「約3:16」或「腓4:6-7」，也可以把經文移出",
        "以前的書籤都在「未分類」裡，一個都不會少",
        "「我的」的筆記、畫線、收藏、歷史分頁移到下方，就在底部導覽上面，手指更容易按到",
        "「禱告」的經文也可以長按選幾個字來畫線或寫筆記（不用整段），和讀經頁是同一份：在禱告頁畫的，打開那一章也看得到；筆記會顯示在經文下面",
        "禱告讀過的經文會記在「我的 → 歷史」，前面有禱告圖示，例如「憂慮不安 · 彼得前書 5:7」，點一下就回到那一段",
        "「看上下文」直接在同一頁展開前後幾節，禱告的經文留在中間；按「收起」收回，想看整章就點「讀整章」",
        "「朗讀」改成和其他按鈕一樣的普通按鈕",
      ],
      en: [
        "Bookmarks are now Saved, with folders: create, rename and delete your own folders, and hold ≡ to drag folders and verses into the order you want",
        "Every passage card in Pray has a bookmark icon at the bottom right: tap it to choose which folders to save it in (as many as you like). Selecting verses in the Bible and tapping “Save” works the same way",
        "Inside a folder, type a reference such as “John 3:16” or “Phil 4:6-7” to add it, or remove verses you no longer need",
        "Your earlier bookmarks are all in Unsorted",
        "The Notes, Highlights, Saved and History tabs in Mine are now at the bottom, just above the navigation, where your thumb reaches them",
        "In Pray you can now press and hold to select a few words and highlight them or add a note, just like in the Bible; they are the same marks, so they show in the chapter too, and notes appear under the passage",
        "Passages you pray are listed in Mine → History with a prayer icon, such as “Anxiety · 1 Peter 5:7”; tap one to go back to it",
        "“Context” now opens the verses around a passage right on the same page, with the passage in the middle; “Hide” folds them away, and “Read the whole chapter” opens it",
        "“Listen” is now an ordinary button like the others",
      ],
    },
  },
  {
    v: "1.9.1", date: "2026-12-06",
    notes: {
      zh: [
        "修正：在 iPhone 上为几个字写笔记并存好后，经文不会再跳到下面的经节，会停在你原来读的地方",
      ],
      zht: [
        "修正：在 iPhone 上為幾個字寫筆記並存好後，經文不會再跳到下面的經節，會停在你原來讀的地方",
      ],
      en: [
        "Fixed: on iPhone, saving a note no longer leaves the chapter scrolled to a later verse; you stay where you were reading",
      ],
    },
  },
  {
    v: "1.9.0", date: "2026-12-05",
    notes: {
      zh: [
        "新版本会自动装好，不用再关掉 app 重开：刚打开或回到 app 时直接换成新版；app 在背景时也会悄悄更新。更新后会回到你原来所在的页面（例如「祷告」里的同一段经文）",
        "正在用的时候有新版本，下方会出现「有新版本可以更新」，按「立即更新」就好；正在写笔记、选取文字或朗读时不会突然重新载入",
        "「设定」最上面多了版本卡片：显示版本、更新时间和是否已是最新，点一下可以马上检查有没有新版本",
      ],
      zht: [
        "新版本會自動裝好，不用再關掉 app 重開：剛打開或回到 app 時直接換成新版；app 在背景時也會悄悄更新。更新後會回到你原來所在的頁面（例如「禱告」裡的同一段經文）",
        "正在用的時候有新版本，下方會出現「有新版本可以更新」，按「立即更新」就好；正在寫筆記、選取文字或朗讀時不會突然重新載入",
        "「設定」最上面多了版本卡片：顯示版本、更新時間和是否已是最新，點一下可以馬上檢查有沒有新版本",
      ],
      en: [
        "New versions now install by themselves, with no need to close and reopen the app: right away when you open or come back to it, or quietly while it is in the background, and you stay on the page you were on (such as the same passage in Pray)",
        "If a new version arrives while you are using the app, a bar offers \u201cUpdate now\u201d; it never reloads while you are writing a note, selecting text or listening",
        "Settings now starts with a version card: the version, when it was published and whether it is the newest. Tap it to check for a new version now",
      ],
    },
  },
  {
    v: "1.8.0", date: "2026-12-05",
    notes: {
      zh: [
        "新增「祷告」：按需要分成 17 个主题（如忧虑不安、医治、寻求引导、为家人、为教会、为国家），每个主题有几段祷告经文，中英对照，并标出是哪个译本",
        "点「逐段默念」可以一次看一段、大字显示，能朗读、加书签，或点「看上下文」打开那一章",
        "「祷告」里也有主祷文和使徒信经全文，可以朗读",
        "笔记、画线、书签和历史合并到新的「我的」页面，在上方分页切换，也可以左右滑动；下次打开会停在你上次看的那一页",
        "底部导航改成：内容、祷告、我的、设定",
      ],
      zht: [
        "新增「禱告」：按需要分成 17 個主題（如憂慮不安、醫治、尋求引導、為家人、為教會、為國家），每個主題有幾段禱告經文，中英對照，並標出是哪個譯本",
        "點「逐段默唸」可以一次看一段、大字顯示，能朗讀、加書籤，或點「看上下文」打開那一章",
        "「禱告」裡也有主禱文和使徒信經全文，可以朗讀",
        "筆記、畫線、書籤和歷史合併到新的「我的」頁面，在上方分頁切換，也可以左右滑動；下次打開會停在你上次看的那一頁",
        "底部導覽改成：內容、禱告、我的、設定",
      ],
      en: [
        "New Pray tab: 17 topics for what you need (such as anxiety, healing, guidance, family, the church, our nation), each with passages to pray, side by side in Chinese and English and labelled with their version",
        "\u201cPray through\u201d shows one passage at a time in large text; you can listen to it, bookmark it, or open the chapter with \u201cIn context\u201d",
        "Pray also has the Lord's Prayer and the full Apostles' Creed, which can be read aloud",
        "Notes, highlights, bookmarks and history are now together under Mine: switch with the buttons at the top or by swiping, and it opens where you left off",
        "The bottom bar is now: Bible, Pray, Mine, Settings",
      ],
    },
  },
  {
    v: "1.7.1", date: "2026-12-05",
    notes: {
      zh: [
        "修好：在底部导航栏连点两下同一个按钮，画面不会再放大；其他按钮连点也不会放大，经文仍然可以用两指放大",
      ],
      zht: [
        "修好：在底部導覽列連點兩下同一個按鈕，畫面不會再放大；其他按鈕連點也不會放大，經文仍然可以用兩指放大",
      ],
      en: [
        "Fixed: tapping the same button in the bottom bar twice no longer zooms the page, and neither does tapping other buttons twice; you can still pinch to zoom the text",
      ],
    },
  },
  {
    v: "1.7.0", date: "2026-11-18",
    notes: {
      zh: [
        "新增英文译本 NLT（New Living Translation）：点上方的「和合本 · NIV」，在「英文」那一栏选 NLT，可以和和合本中英对照，也能离线、朗读、搜索",
        "NLT 的民数记 1–2 章是表格，目前只有每个表格的第一行，其他几行会显示为空白",
      ],
      zht: [
        "新增英文譯本 NLT（New Living Translation）：點上方的「和合本 · NIV」，在「英文」那一欄選 NLT，可以和和合本中英對照，也能離線、朗讀、搜尋",
        "NLT 的民數記 1–2 章是表格，目前只有每個表格的第一行，其他幾行會顯示為空白",
      ],
      en: [
        "New English version: NLT (New Living Translation). Tap \u201c和合本 · NIV\u201d at the top and pick NLT under English; it works side by side with 和合本, offline, read aloud and in search",
        "Numbers 1\u20132 are tables in the NLT and only the first row of each is included for now, so the other rows show as blank",
      ],
    },
  },
  {
    v: "1.6.0", date: "2026-11-06",
    notes: {
      zh: [
        "朗读播放器多了「中英 / 中文 / 英文」按钮（在语速旁边），点一下就换：经文照样中英对照显示，朗读可以只读中文或只读英文，从下一句开始生效",
        "画面设成只显示一种语言时，朗读自动只读那种语言，按钮会显示出来但不能按",
      ],
      zht: [
        "朗讀播放器多了「中英 / 中文 / 英文」按鈕（在語速旁邊），點一下就換：經文照樣中英對照顯示，朗讀可以只讀中文或只讀英文，從下一句開始生效",
        "畫面設成只顯示一種語言時，朗讀自動只讀那種語言，按鈕會顯示出來但不能按",
      ],
      en: [
        "The read-aloud player has a \u201cBoth / Chinese / English\u201d button next to the speed: the text still shows both languages, but you can listen to just one, starting from the next line",
        "When only one language is on screen, only that language is read and the button shows it without changing",
      ],
    },
  },
  {
    v: "1.5.3", date: "2026-11-01",
    notes: {
      zh: [
        "修好：网络不稳时快速换章，前一章迟来的「加载失败」不会再盖掉已经打开的这一章",
        "修好：同时有两个英文译本时，在其中一个画线或清除，不会再动到另一个译本的画线",
        "还原备份时会检查文件内容，坏掉或被改过的备份不会再弄坏「历史」等页面",
      ],
      zht: [
        "修好：網路不穩時快速換章，前一章遲來的「載入失敗」不會再蓋掉已經開啟的這一章",
        "修好：同時有兩個英文譯本時，在其中一個畫線或清除，不會再動到另一個譯本的畫線",
        "還原備份時會檢查檔案內容，壞掉或被改過的備份不會再弄壞「歷史」等頁面",
      ],
      en: [
        "Fixed: on a patchy connection, a late \u201ccouldn't load\u201d from the previous chapter no longer replaces the chapter you moved to",
        "Fixed: with two English versions, marking or clearing words in one no longer changes the marks in the other",
        "Restoring a backup now checks the file, so a damaged or edited backup can no longer break History or other pages",
      ],
    },
  },
  {
    v: "1.5.2", date: "2026-10-23",
    notes: {
      zh: [
        "修好：部分 Android 手机朗读时没有声音、经文一节节飞快跳过。现在会先换用手机自己的声音再试；还是没声音就停下来，并说明怎样设定手机",
        "朗读开始前会等手机的声音列表准备好，第一次按朗读更可靠",
      ],
      zht: [
        "修好：部分 Android 手機朗讀時沒有聲音、經文一節節飛快跳過。現在會先換用手機自己的聲音再試；還是沒聲音就停下來，並說明怎樣設定手機",
        "朗讀開始前會等手機的聲音列表準備好，第一次按朗讀更可靠",
      ],
      en: [
        "Fixed: on some Android phones read-aloud made no sound and raced through the verses. It now retries with the phone's own voice, and if there is still no sound it stops and explains how to set up the phone",
        "Read-aloud now waits for the phone's voice list before starting, so the first tap on Listen works more reliably",
      ],
    },
  },
  {
    v: "1.5.1", date: "2026-10-23",
    notes: {
      zh: ["点正在看的分页不会再跳到章数页，按住拖动排列分页时不怕误触；要换章请点上面的书名或底部的「内容」"],
      zht: ["點正在看的分頁不會再跳到章數頁，按住拖動排列分頁時不怕誤觸；要換章請點上面的書名或底部的「內容」"],
      en: ["Tapping the tab you are reading no longer opens the chapter numbers, so reordering tabs is safe from mis-taps; to change chapter, tap the book name at the top or \u201cBible\u201d at the bottom"],
    },
  },
  {
    v: "1.5.0", date: "2026-10-23",
    notes: {
      zh: [
        "读经时点上面的书名（如「诗篇 23」）、当前分页或底部的「内容」，会直接打开这卷书的章数，一按就能换到别的章（例如从诗篇 23 篇到第 1 篇），不必再去旧约里找诗篇",
        "要换别的书卷，在章数页按左上角「内容」或再按一次底部的「内容」",
        "修好：用经文出处（如「诗23」）跳过去后，下次回到「内容」页，书卷列表不会再被旧的搜索字挡住",
      ],
      zht: [
        "讀經時點上面的書名（如「詩篇 23」）、目前分頁或底部的「內容」，會直接開啟這卷書的章數，一按就能換到別的章（例如從詩篇 23 篇到第 1 篇），不必再去舊約裡找詩篇",
        "要換別的書卷，在章數頁按左上角「內容」或再按一次底部的「內容」",
        "修好：用經文出處（如「詩23」）跳過去後，下次回到「內容」頁，書卷列表不會再被舊的搜尋字擋住",
      ],
      en: [
        "While reading, tapping the book name at the top (such as \u201cPsalms 23\u201d), the current tab or \u201cBible\u201d at the bottom now opens that book's chapter numbers, so you can jump from Psalm 23 to Psalm 1 in one tap",
        "To pick another book, tap \u201cBooks\u201d at the top left of the chapter page, or tap \u201cBible\u201d at the bottom again",
        "Fixed: after jumping to a reference (such as \u201cPs 23\u201d), the book list is no longer hidden by the old search the next time",
      ],
    },
  },
  {
    v: "1.4.0", date: "2026-10-18",
    notes: {
      zh: [
        "设置 → 外观里新增 4 种浅色主题（经典、纸张、薄荷、薰衣草）和 4 种深色主题（午夜、纯黑 OLED、石板、葡萄）",
        "「跟随系统」时，手机为浅色就用你选的浅色主题，为深色就用你选的深色主题",
      ],
      zht: [
        "設定 → 外觀裡新增 4 種淺色主題（經典、紙張、薄荷、薰衣草）和 4 種深色主題（午夜、純黑 OLED、石板、葡萄）",
        "「跟隨系統」時，手機為淺色就用你選的淺色主題，為深色就用你選的深色主題",
      ],
      en: [
        "Settings → Appearance now offers four light themes (Classic, Paper, Mint, Lavender) and four dark themes (Midnight, OLED Black, Slate, Grape)",
        "In Follow system mode the app uses your chosen light theme when your phone is light and your dark theme when it is dark",
      ],
    },
  },
  {
    v: "1.3.0", date: "2026-10-18",
    notes: {
      zh: [
        "「内容」页的搜索框可以搜关键字了：输入「神爱世人」或「love」，马上列出所有含这些字的经文，关键字会标亮",
        "搜索结果上方按书卷分类，点一卷书（如「诗篇 52」）就只看那卷，更快找到要的章节",
        "点结果打开经文，那一章里的关键字也会标出来；多个字用空格隔开，会找同时含有这些字的经文",
      ],
      zht: [
        "「內容」頁的搜尋框可以搜關鍵字了：輸入「神愛世人」或「love」，馬上列出所有含這些字的經文，關鍵字會標亮",
        "搜尋結果上方按書卷分類，點一卷書（如「詩篇 52」）就只看那卷，更快找到要的章節",
        "點結果開啟經文，那一章裡的關鍵字也會標出來；多個字用空格隔開，會找同時含有這些字的經文",
      ],
      en: [
        "The search box on the book list now finds words: type \u201cfaith\u201d or \u201c神爱世人\u201d to list every verse that contains them, with the words highlighted",
        "Above the results, tap a book (such as \u201cPsalms 52\u201d) to see only that book and get to the right chapter faster",
        "Opening a result marks the words in that chapter too; separate several words with spaces to find verses that contain all of them",
      ],
    },
  },
  {
    v: "1.2.0", date: "2026-10-13",
    notes: {
      zh: [
        "「设定」里新增二维码和「分享 App 链接」按钮，别人扫一下就能打开",
        "「设定」显示版本号和这一版的更新日期、时间",
        "App 开着的时候如果有新版本，会出现提示，可以选择「立即更新」或「稍后」",
      ],
      zht: [
        "「設定」裡新增二維碼和「分享 App 連結」按鈕，別人掃一下就能開啟",
        "「設定」顯示版本號和這一版的更新日期、時間",
        "App 開著的時候如果有新版本，會出現提示，可以選擇「立即更新」或「稍後」",
      ],
      en: [
        "Settings now has a QR code and a \u201cShare the app link\u201d button, so others can open the app with one scan",
        "Settings shows the version and the date and time of this update",
        "If a new version comes out while the app is open, a bar offers \u201cUpdate now\u201d or \u201cLater\u201d",
      ],
    },
  },
  {
    v: "1.1.0", date: "2026-10-13",
    notes: {
      zh: ["App 更新后会自动弹出「更新了什么」：版本号、日期和改动内容；在「设定」最下面可以随时查看全部更新记录"],
      zht: ["App 更新後會自動彈出「更新了什麼」：版本號、日期和改動內容；在「設定」最下面可以隨時查看全部更新記錄"],
      en: ["After an update the app now shows what changed: the version, the date and what is new; the full list is at the bottom of Settings"],
    },
  },
  {
    v: "1.0.1", date: "2026-10-12",
    notes: {
      zh: [
        "修好：打开圣经会把同一个网站上其他 App（植物生理学等）的离线资料删掉；已下载的经文会保留，不必重新下载",
        "搜索支持「约翰福音第3章16节」「诗篇第23篇」这种写法",
        "恢复备份时可以再次选择同一个备份文件",
      ],
      zht: [
        "修好：打開聖經會把同一個網站上其他 App（植物生理學等）的離線資料刪掉；已下載的經文會保留，不必重新下載",
        "搜尋支援「約翰福音第3章16節」「詩篇第23篇」這種寫法",
        "還原備份時可以再次選擇同一個備份檔案",
      ],
      en: [
        "Fixed: opening the Bible deleted the offline copies of the other apps on the same site (Plant Physiology…); downloaded text is kept, not downloaded again",
        "Search understands references written like 约翰福音第3章16节 and 诗篇第23篇",
        "Restoring a backup works when the same backup file is picked again",
      ],
    },
  },
  {
    v: "1.0.0", date: "2026-10-12",
    notes: {
      zh: ["第一版：和合本（简体 / 繁體）与 NIV 中英对照，朗读、画线、笔记、书签、阅读历史、多分页，可离线使用"],
      zht: ["第一版：和合本（簡體 / 繁體）與 NIV 中英對照，朗讀、畫線、筆記、書籤、閱讀歷史、多分頁，可離線使用"],
      en: ["First release: Chinese Union Version (simplified / traditional) side by side with the NIV, read-aloud, highlights, notes, bookmarks, reading history and tabs, usable offline"],
    },
  },
];
export const APP_VERSION = RELEASES[0].v;

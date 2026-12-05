// Prayer topics: Scripture to pray with, grouped by need. Only references are
// stored; the text comes from the versions the reader has chosen, so it is always
// side by side and in their own translation. Book numbers are 0-based (Genesis = 0).

const R = (b, c, v, to = v) => ({ b, c, v, to });

export const PRAY_SECTIONS = [
  { zhs: "敬拜与认信", zht: "敬拜與認信", en: "Worship and faith" },
  { zhs: "我的需要", zht: "我的需要", en: "My needs" },
  { zhs: "为身边的人和事", zht: "為身邊的人和事", en: "People and things around me" },
];

export const PRAY_TOPICS = [
  { id: "lords", sec: 0, zhs: "主祷文", zht: "主禱文", en: "The Lord's Prayer", vs: [R(39, 6, 9, 13)] },
  { id: "creed", sec: 0, zhs: "使徒信经", zht: "使徒信經", en: "The Apostles' Creed", creed: true, vs: [] },
  { id: "thanks", sec: 0, zhs: "感恩赞美", zht: "感恩讚美", en: "Thanksgiving", vs: [R(18, 100, 4, 5), R(51, 5, 16, 18), R(18, 103, 1, 2), R(18, 136, 1), R(50, 3, 17)] },
  { id: "confess", sec: 0, zhs: "认罪悔改", zht: "認罪悔改", en: "Confession", vs: [R(61, 1, 9), R(18, 51, 10), R(18, 139, 23, 24), R(18, 32, 5), R(43, 3, 19)] },

  { id: "anxiety", sec: 1, zhs: "忧虑不安", zht: "憂慮不安", en: "Anxiety", vs: [R(49, 4, 6, 7), R(59, 5, 7), R(39, 6, 34), R(18, 55, 22), R(22, 41, 10), R(42, 14, 27)] },
  { id: "comfort", sec: 1, zhs: "平安安慰", zht: "平安安慰", en: "Comfort", vs: [R(39, 11, 28), R(18, 23, 1, 4), R(46, 1, 3, 4), R(42, 14, 1), R(18, 34, 18)] },
  { id: "strength", sec: 1, zhs: "软弱得力", zht: "軟弱得力", en: "Strength", vs: [R(22, 40, 31), R(49, 4, 13), R(46, 12, 9), R(18, 46, 1), R(15, 8, 10)] },
  { id: "healing", sec: 1, zhs: "医治", zht: "醫治", en: "Healing", vs: [R(58, 5, 15, 16), R(23, 17, 14), R(18, 103, 2, 3), R(22, 53, 5), R(18, 147, 3)] },
  { id: "guidance", sec: 1, zhs: "寻求引导", zht: "尋求引導", en: "Guidance", vs: [R(19, 3, 5, 6), R(18, 32, 8), R(58, 1, 5), R(18, 119, 105), R(22, 30, 21)] },
  { id: "faith", sec: 1, zhs: "信心", zht: "信心", en: "Faith", vs: [R(57, 11, 6), R(40, 11, 24), R(18, 56, 3), R(44, 15, 13)] },
  { id: "forgive", sec: 1, zhs: "饶恕", zht: "饒恕", en: "Forgiveness", vs: [R(48, 4, 32), R(50, 3, 13), R(39, 6, 14, 15), R(40, 11, 25)] },
  { id: "work", sec: 1, zhs: "为工作", zht: "為工作", en: "Work", vs: [R(50, 3, 23, 24), R(19, 16, 3), R(18, 90, 17), R(45, 15, 58)] },

  { id: "family", sec: 2, zhs: "为家人", zht: "為家人", en: "Family", vs: [R(5, 24, 15), R(3, 6, 24, 26), R(18, 127, 1), R(4, 6, 6, 7)] },
  { id: "marriage", sec: 2, zhs: "为婚姻", zht: "為婚姻", en: "Marriage", vs: [R(45, 13, 4, 7), R(48, 5, 25), R(20, 4, 12), R(50, 3, 14), R(0, 2, 24)] },
  { id: "church", sec: 2, zhs: "为教会", zht: "為教會", en: "The church", vs: [R(42, 17, 21), R(48, 4, 3), R(43, 2, 42), R(50, 3, 16), R(48, 3, 20, 21)] },
  { id: "nation", sec: 2, zhs: "为国家", zht: "為國家", en: "Our nation", vs: [R(13, 7, 14), R(53, 2, 1, 2), R(18, 33, 12), R(19, 14, 34), R(23, 29, 7)] },
  { id: "others", sec: 2, zhs: "为别人代求", zht: "為別人代求", en: "Praying for others", vs: [R(48, 1, 16, 18), R(50, 1, 9, 10), R(53, 2, 1, 2), R(49, 1, 9, 11)] },
];

// The Apostles' Creed, one line of Chinese with its English line.
// Chinese: the wording the app's owner asked for (上帝, with 降在阴间).
// English: the 1988 text of the English Language Liturgical Consultation (ELLC).
export const CREED = {
  zhs: [
    "我信上帝，全能的父，创造天地的主；",
    "我信我主耶稣基督，上帝的独生子；",
    "因圣灵感孕，由童贞女马利亚所生；",
    "在本丢彼拉多手下受难，被钉在十字架；",
    "受死、埋葬、降在阴间，",
    "第三天从死里复活，升天，",
    "坐在全能父上帝的右边；",
    "将来必从那里降临，审判活人死人；",
    "我信圣灵；我信圣而公之教会；",
    "我信圣徒相通；我信罪得赦免；",
    "我信身体复活；我信永生。",
    "阿们！",
  ],
  zht: [
    "我信上帝，全能的父，創造天地的主；",
    "我信我主耶穌基督，上帝的獨生子；",
    "因聖靈感孕，由童貞女馬利亞所生；",
    "在本丟彼拉多手下受難，被釘在十字架；",
    "受死、埋葬、降在陰間，",
    "第三天從死裡復活，升天，",
    "坐在全能父上帝的右邊；",
    "將來必從那裡降臨，審判活人死人；",
    "我信聖靈；我信聖而公之教會；",
    "我信聖徒相通；我信罪得赦免；",
    "我信身體復活；我信永生。",
    "阿們！",
  ],
  en: [
    "I believe in God, the Father almighty, creator of heaven and earth.",
    "I believe in Jesus Christ, God's only Son, our Lord,",
    "who was conceived by the Holy Spirit, born of the Virgin Mary,",
    "suffered under Pontius Pilate, was crucified,",
    "died, and was buried; he descended to the dead.",
    "On the third day he rose again; he ascended into heaven,",
    "he is seated at the right hand of the Father,",
    "and he will come to judge the living and the dead.",
    "I believe in the Holy Spirit, the holy catholic Church,",
    "the communion of saints, the forgiveness of sins,",
    "the resurrection of the body, and the life everlasting.",
    "Amen.",
  ],
};

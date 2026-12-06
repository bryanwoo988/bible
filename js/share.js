// Verse pictures: a passage drawn on a canvas in one of six looks, to share or save.
// Everything is drawn here (no network, no libraries), so it works offline too.

export const LOOKS = {
  parchment: {
    fg: "#4a3320", acc: "#9a6a35", sub: "#7a5b3c",
    bg: { radial: [0.3, 0.2, 1.05], stops: [[0, "#fbf4e2"], [0.6, "#f1e4c6"], [1, "#e6d3ab"]] },
    css: "radial-gradient(130% 90% at 30% 20%, #fbf4e2 0%, #f1e4c6 60%, #e6d3ab 100%)",
  },
  dawn: {
    fg: "#5b2f30", acc: "#c0603f", sub: "#7d4a48",
    bg: { linear: 160, stops: [[0, "#ffe2c2"], [0.55, "#ffc1ae"], [1, "#f6a9c6"]] },
    css: "linear-gradient(160deg, #ffe2c2 0%, #ffc1ae 55%, #f6a9c6 100%)",
  },
  night: {
    fg: "#f3e6c4", acc: "#d9b26a", sub: "#c9bfa6", stars: true,
    bg: { radial: [0.5, 0, 1.05], stops: [[0, "#26315a"], [0.55, "#121a33"], [1, "#0a0f1f"]] },
    css: "radial-gradient(120% 90% at 50% 0%, #26315a 0%, #121a33 55%, #0a0f1f 100%)",
  },
  forest: {
    fg: "#f3efe2", acc: "#cfe0b0", sub: "#c7d2bf",
    bg: { linear: 170, stops: [[0, "#3d5c48"], [0.55, "#2a4434"], [1, "#1d3226"]] },
    css: "linear-gradient(170deg, #3d5c48 0%, #2a4434 55%, #1d3226 100%)",
  },
  white: {
    fg: "#1d1d1d", acc: "#1d1d1d", sub: "#6b6b6b", line: true,
    bg: { solid: "#ffffff" },
    css: "#ffffff",
  },
  brown: {
    fg: "#ffffff", acc: "#ffe2b8", sub: "rgba(255,255,255,.82)", rings: true,
    bg: { radial: [0.5, 0.38, 0.8], stops: [[0, "#b07d47"], [0.55, "#8a5a2b"], [1, "#6e4520"]] },
    css: "radial-gradient(120% 80% at 50% 38%, #b07d47 0%, #8a5a2b 55%, #6e4520 100%)",
  },
};

export const SIZES = { square: [1080, 1080], story: [1080, 1920], wide: [1920, 1080] };

const ZH_FONT = {
  serif: `"Songti SC", "Songti TC", STSong, "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", serif`,
  sans: `"PingFang SC", "PingFang TC", "Hiragino Sans GB", "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`,
};
const EN_FONT = { serif: `Georgia, "Times New Roman", serif`, sans: `-apple-system, "Helvetica Neue", Roboto, Arial, sans-serif` };
const UI_FONT = `-apple-system, "PingFang SC", "Helvetica Neue", "Noto Sans SC", "Microsoft YaHei", sans-serif`;

// A line may not start with closing punctuation, nor end with opening punctuation.
const NO_START = /^[，。、；：？！）」』”’》〉…—,.;:!?)\]}%]/;
const NO_END = /[（「『“‘《〈([{]$/;

/** Split text into lines no wider than max: Chinese breaks between characters, English between words. */
function wrap(ctx, text, max) {
  const tokens = text.match(/\s+|[^\s⺀-鿿　-〿＀-￯]+|./gu) || [];
  const lines = [];
  let line = [];
  const width = (toks) => ctx.measureText(toks.join("")).width;
  for (const tok of tokens) {
    if (/^\s+$/.test(tok)) {
      if (line.length) line.push(" ");
      continue;
    }
    if (line.length && width([...line, tok]) > max && !NO_START.test(tok)) {
      while (line.length && line[line.length - 1] === " ") line.pop();
      const carry = [];
      while (line.length > 1 && NO_END.test(line[line.length - 1])) carry.unshift(line.pop());
      lines.push(line.join(""));
      line = [...carry];
    }
    // A single word wider than the line: cut it by characters.
    if (!line.length && ctx.measureText(tok).width > max) {
      let part = "";
      for (const ch of tok) {
        if (part && ctx.measureText(part + ch).width > max) { lines.push(part); part = ""; }
        part += ch;
      }
      line = [part];
      continue;
    }
    line.push(tok);
  }
  while (line.length && line[line.length - 1] === " ") line.pop();
  if (line.length) lines.push(line.join(""));
  return lines;
}

function paintBackground(ctx, look, W, H) {
  const { bg } = look;
  if (bg.solid) {
    ctx.fillStyle = bg.solid;
  } else {
    let g;
    if (bg.radial) {
      const [x, y, r] = bg.radial;
      g = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, Math.max(W, H) * r);
    } else {
      const a = (bg.linear * Math.PI) / 180;
      const dx = Math.sin(a), dy = -Math.cos(a);
      const len = Math.abs(W * dx) + Math.abs(H * dy);
      g = ctx.createLinearGradient(W / 2 - (dx * len) / 2, H / 2 - (dy * len) / 2, W / 2 + (dx * len) / 2, H / 2 + (dy * len) / 2);
    }
    for (const [at, c] of bg.stops) g.addColorStop(at, c);
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, W, H);
  const k = Math.min(W, H) / 300;
  if (look.stars) {
    ctx.fillStyle = "#fff";
    const n = Math.round(26 * (W * H) / (1080 * 1080));
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = 0.25 + ((i * 7) % 10) / 20;
      const r = ((1.5 + (i % 3)) * k) / 2;
      ctx.beginPath();
      ctx.arc((((i * 37) % 100) / 100) * W + ((i * 13) % 7) * k, (((i * 53 + Math.floor(i / 100) * 17) % 100) / 100) * H, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (look.rings) {
    ctx.strokeStyle = "rgba(255,255,255,.13)";
    ctx.lineWidth = 1.5 * k;
    for (const f of [0.7, 1.1, 1.55, 2.05]) {
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.36, (Math.min(W, H) * f) / 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/**
 * Draw a passage picture.
 *   o: { look, size, lang: "both"|"zh"|"en", font: "serif"|"sans", quote, foot,
 *        zh, en (texts), ref (one line), ver (version names), app (footer name) }
 * Returns the canvas.
 */
export function drawCard(canvas, o) {
  const [W, H] = SIZES[o.size] || SIZES.square;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const look = LOOKS[o.look] || LOOKS.parchment;
  const k = Math.min(W, H) / 300;
  paintBackground(ctx, look, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const spacing = (em) => { if ("letterSpacing" in ctx) ctx.letterSpacing = em; };

  const padX = 26 * k, padTop = 26 * k, padBottom = 20 * k;
  const maxW = W - padX * 2;

  // From the bottom up: the small line (versions, app), the reference, and the space above them.
  const footSize = 7.5 * k, refSize = 11 * k;
  const footLine = [o.ver, o.foot ? o.app : ""].filter(Boolean).join(" · ");
  const footY = H - padBottom;
  const refY = footLine ? footY - footSize - 5 * k : footY;
  const gapAboveRef = look.line ? 22 * k : 14 * k;
  const textBottom = refY - refSize - gapAboveRef;
  const textTop = padTop + (o.quote ? 32 * k : 0);
  const avail = textBottom - textTop;

  // The text: the largest size at which it all fits.
  const zh = o.lang !== "en" ? (o.zh || "").trim() : "";
  const en = o.lang !== "zh" ? (o.en || "").trim() : "";
  const enOnly = !zh;
  const zhFont = (s) => `600 ${s}px ${ZH_FONT[o.font] || ZH_FONT.serif}`;
  const enFont = (s) => `${o.font === "sans" ? "" : "italic "}${enOnly ? 500 : 400} ${s}px ${EN_FONT[o.font] || EN_FONT.serif}`;
  const layout = (zs) => {
    const es = enOnly ? zs * 0.88 : zs * 0.64;
    ctx.font = zhFont(zs);
    const zl = zh ? wrap(ctx, zh, maxW) : [];
    ctx.font = enFont(es);
    const el = en ? wrap(ctx, en, maxW) : [];
    const zlh = zs * 1.72, elh = es * 1.5;
    const gap = zl.length && el.length ? zs * 0.75 : 0;
    return { zs, es, zl, el, zlh, elh, gap, h: zl.length * zlh + gap + el.length * elh };
  };
  const top = (o.size === "story" ? 21 : 18) * k;
  let L;
  for (let zs = top; zs >= 8 * k; zs -= 0.5 * k) {
    L = layout(zs);
    if (L.h <= avail) break;
  }
  // Still too long at the smallest size: cut lines off the longer part, ending in "…".
  const cut = (lines) => {
    lines.pop();
    if (lines.length) lines[lines.length - 1] = lines[lines.length - 1].replace(/[，。、；：,.;:\s]*.?$/u, "") + "…";
  };
  const height = () => L.zl.length * L.zlh + (L.zl.length && L.el.length ? L.gap : 0) + L.el.length * L.elh;
  while (height() > avail && L.zl.length + L.el.length > 1) cut(L.el.length * L.elh > L.zl.length * L.zlh ? L.el : L.zl);

  // Quote mark
  if (o.quote) {
    ctx.fillStyle = look.acc;
    ctx.font = `${44 * k}px Georgia, "Times New Roman", serif`;
    ctx.fillText("“", padX - 2 * k, padTop + 33 * k);
  }

  // The text, centred in its space
  let y = textTop + Math.max(0, (avail - height()) / 2);
  spacing(enOnly ? "0px" : `${(L.zs * 0.03).toFixed(1)}px`);
  ctx.fillStyle = look.fg;
  ctx.font = zhFont(L.zs);
  for (const line of L.zl) {
    // Alphabetic baseline at about 0.8 of the em, centred in the taller line box
    ctx.fillText(line, padX, y + (L.zlh - L.zs) / 2 + L.zs * 0.86);
    y += L.zlh;
  }
  spacing("0px");
  if (L.zl.length && L.el.length) y += L.gap;
  ctx.fillStyle = enOnly ? look.fg : look.sub;
  ctx.font = enFont(L.es);
  for (const line of L.el) {
    ctx.fillText(line, padX, y + (L.elh - L.es) / 2 + L.es * 0.8);
    y += L.elh;
  }

  // The plain look: a short rule above the reference
  if (look.line) {
    ctx.fillStyle = look.acc;
    ctx.fillRect(padX, refY - refSize - 12 * k, 28 * k, 1.5 * k);
  }
  // Reference and the small line
  const fit = (text, font, size) => {
    let s = size;
    ctx.font = font(s);
    while (s > size * 0.6 && ctx.measureText(text).width > maxW) ctx.font = font((s -= size * 0.05));
  };
  spacing(`${(refSize * 0.06).toFixed(1)}px`);
  ctx.fillStyle = look.acc;
  fit(o.ref || "", (s) => `700 ${s}px ${UI_FONT}`, refSize);
  ctx.fillText(o.ref || "", padX, refY);
  if (footLine) {
    spacing(`${(footSize * 0.05).toFixed(1)}px`);
    ctx.fillStyle = look.sub;
    fit(footLine, (s) => `500 ${s}px ${UI_FONT}`, footSize);
    ctx.fillText(footLine, padX, footY);
  }
  spacing("0px");
  return canvas;
}

/** The canvas as a PNG file. */
export const toFile = (canvas, name) =>
  new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(new File([b], name, { type: "image/png" })) : fail(new Error("toBlob"))), "image/png"));

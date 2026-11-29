// Portfolio import from screenshots (or photos) of a broker app.
// 1. The image is prepared on a canvas (enlarged, grey, dark text on a light ground).
// 2. Text recognition with Tesseract.js runs in the browser: the image never leaves the device. The library
//    and its English model (about 7 MB, cached by the browser) are loaded from jsDelivr, at pinned versions,
//    only when the feature is used.
// 3. The words are read as an app shows a portfolio: lines, cards (one per holding), the company of each card
//    (ticker or the short name the app uses), and its numbers. The number of shares is checked against the
//    value of the position (shares × price ≈ value); a count the recognition missed is worked out from the
//    value and the app's price; what cannot be checked is marked for the person to check, not ticked.
// 4. A second look at the cards left unsure: their strip of the image, enlarged, read again.
// 5. Several screenshots of a long list are merged (a holding on two of them is listed once); cards with
//    numbers but no known company are listed too, with suggestions, so nothing is left out unseen. Each
//    holding comes with a small picture of its row to compare with before anything is added.
// tests/run.mjs covers the reading; a benchmark of 44-holding screenshots in ten app styles and photos was
// used to tune it (every holding found, no wrong count ticked).

const DEFAULT_CDN = "https://cdn.jsdelivr.net/npm/";
const cdn = () => { try { return localStorage.getItem("tsx-ocr-base") || DEFAULT_CDN; } catch { return DEFAULT_CDN; } };
const LIB = "tesseract.js@6.0.1/dist/";
const CORE = "tesseract.js-core@6.0.0";
const LANG = "@tesseract.js-data/eng@1.0.0/4.0.0_best_int";

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("text recognition could not be loaded"));
    document.head.appendChild(s);
  });
}

// Image file -> canvas ready for recognition.
export async function prepareImage(file) {
  const bmp = await createImageBitmap(file);
  let scale = Math.min(3, Math.max(1, 1800 / bmp.width));
  if (bmp.width * bmp.height * scale * scale > 16e6) scale = Math.sqrt(16e6 / (bmp.width * bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = g;
    sum += g;
  }
  // Dark mode: invert, so the text is dark on a light ground. Then stretch the contrast.
  const invert = sum / (d.length / 4) < 128;
  let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = invert ? 255 - d[i] : d[i];
    d[i] = g;
    if (g < lo) lo = g;
    if (g > hi) hi = g;
  }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.round(((d[i] - lo) / span) * 255);
  ctx.putImageData(img, 0, 0);
  canvas.srcScale = scale; // canvas pixels per pixel of the original image
  return canvas;
}

// One recognition worker for one or more images. onProgress(0..1, phase: "load" | "read")
export async function createReader(onProgress = () => {}) {
  const base = cdn();
  onProgress(0, "load");
  await loadScript(base + LIB + "tesseract.min.js");
  const worker = await window.Tesseract.createWorker("eng", 1, {
    workerPath: base + LIB + "worker.min.js",
    corePath: base + CORE,
    langPath: base + LANG,
    logger: (m) => {
      if (m.status === "recognizing text") onProgress(m.progress || 0, "read");
      else if (/load|initializ/.test(m.status || "")) onProgress(m.progress || 0, "load");
    },
  });
  await worker.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1" });
  let psmNow = "11";
  return {
    // Canvas -> recognised words [{ text, confidence, bbox }]. psm "11": text anywhere (a whole screenshot);
    // "6": a block of text (a strip of it, enlarged, for a second look).
    async read(canvas, { psm = "11" } = {}) {
      if (psm !== psmNow) { await worker.setParameters({ tessedit_pageseg_mode: psm }); psmNow = psm; }
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      const words = [];
      for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) words.push({ text: w.text, confidence: w.confidence, bbox: w.bbox });
      return words;
    },
    close: () => worker.terminate(),
  };
}

export async function recognize(canvas, onProgress = () => {}) {
  const reader = await createReader(onProgress);
  try { return await reader.read(canvas); } finally { await reader.close(); }
}

// A horizontal strip of an image (a card, with some room above and below): { canvas, y0, sc }.
function strip(src, box, { pad = 0.35, scale = 1, maxW = 0, from = 1 } = {}) {
  // from: pixels of src per canvas pixel (the original image is smaller than the prepared canvas).
  const h = box.y1 - box.y0, p = h * pad;
  const y0 = Math.max(0, (box.y0 - p) * from), y1 = Math.min(src.height, (box.y1 + p) * from);
  const sc = maxW ? Math.min(scale, maxW / src.width) : scale;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * sc));
  c.height = Math.max(1, Math.round((y1 - y0) * sc));
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, y0, src.width, y1 - y0, 0, 0, c.width, c.height);
  return { canvas: c, y0, sc };
}

// One screenshot: recognition, the holdings, a second look at what stayed unsure, and a small picture of
// each card for the person to compare with. file: the image (for the pictures, in its own colours).
export async function readScreenshot(reader, canvas, lookup, ctx = {}, file = null) {
  const words = await reader.read(canvas);
  if (ctx.keepWords) (ctx.words ||= []).push(words);
  const res = readHoldings(groupRows(words, { detailed: true }), lookup, ctx);
  // The second look: the card's strip enlarged and read as a block of text. A lone "C", "V" or "2" that the
  // reading of the whole screenshot misses is mostly found so.
  const unsure = [...res.unknown, ...res.holdings.filter((h) => !h.sure && h.note !== "class")].slice(0, 16);
  for (const item of unsure) {
    const s = strip(canvas, item.box, { scale: 2 });
    const words = (await reader.read(s.canvas, { psm: "6" })).map((w) => ({ ...w, bbox: { x0: w.bbox.x0 / s.sc, x1: w.bbox.x1 / s.sc, y0: w.bbox.y0 / s.sc + s.y0, y1: w.bbox.y1 / s.sc + s.y0 } }));
    const again = readHoldings(groupRows(words, { detailed: true }), lookup, { ...ctx, strip: true, debug: null });
    const h2 = again.holdings.sort((a, b) => b.fit - a.fit)[0];
    if (!h2) continue;
    if (res.unknown.includes(item)) {
      if (h2.fit >= 1.5 && !res.holdings.some((h) => h.t === h2.t)) { res.unknown.splice(res.unknown.indexOf(item), 1); res.holdings.push({ ...h2, box: item.box }); }
    } else if (h2.t === item.t && h2.fit > item.fit) Object.assign(item, { shares: h2.shares, sure: h2.sure, src: h2.src, note: h2.note, fit: h2.fit });
  }
  // Pictures of the cards, from the original image when there is one (its own colours).
  let src = canvas, from = 1;
  if (file) try { src = await createImageBitmap(file); from = 1 / (canvas.srcScale || 1); } catch { src = canvas; from = 1; }
  for (const x of [...res.holdings, ...res.unknown]) {
    try { x.thumb = strip(src, x.box, { pad: 0.3, maxW: 480, from }).canvas.toDataURL("image/jpeg", 0.82); } catch {}
  }
  if (src !== canvas) src.close?.();
  return res;
}

// ---------- Reading the recognised text (pure functions, tested in tests/run.mjs) ----------
//
// 1. Words → lines: words whose heights overlap are on one line.
// 2. Lines → cards: a larger vertical gap starts the next holding (an app's card or a table row). A table
//    row whose name wraps onto two lines is one card.
// 3. The company of a card: a ticker ("NVDA", "BRK B") or the name the app shows ("Coinbase", "Super Micro
//    Computer, Inc.", "Disney"), matched to the known securities by their words (fuzzily, OCR misreads a
//    letter now and then). Several candidates are kept; the numbers decide between them.
// 4. The number of shares, checked against the value of the position: shares × price ≈ value. With the app's
//    own price on the card ("Last", "Árfolyam") the check is exact, and a count the recognition missed is
//    worked out from value ÷ price; with ours (the app's price can differ a little) it allows 8%. A count
//    read next to "shares", "db", "Units" or under a quantity column is trusted even without a value; an
//    estimate from the value alone is never ticked.
// 5. Cards with numbers but no known company are kept as unknown, so nothing is left out unseen.

const median = (xs) => { const a = [...xs].sort((p, q) => p - q); return a.length ? a[(a.length - 1) >> 1] : 0; };
const plain = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "");

// Words -> lines, top to bottom. Words far apart (another column) are joined with two spaces in the text.
// { detailed: true } returns { text, words: [{ t, c, x0, x1, y0, y1 }], y0, y1, h } per line.
export function groupRows(words, { detailed = false } = {}) {
  const ws = words
    .filter((w) => String(w.text || "").trim() && (w.confidence ?? 100) >= 25 && w.bbox)
    .map((w) => ({ t: String(w.text).trim(), c: w.confidence ?? 100, x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 }))
    .sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1) || a.x0 - b.x0);
  const lines = [];
  for (const w of ws) {
    const h = Math.max(1, w.y1 - w.y0);
    let best = null;
    for (const L of lines) {
      // A word that overlaps a word of the line by half its height (words of one text line; a line does not
      // drift), and does not overlap any of its words sideways (text stacked in a cell is two lines).
      if (L.words.some((x) => Math.min(x.x1, w.x1) - Math.max(x.x0, w.x0) > 2)) continue;
      let ov = 0;
      for (const x of L.words) ov = Math.max(ov, (Math.min(w.y1, x.y1) - Math.max(w.y0, x.y0)) / Math.min(h, Math.max(1, x.y1 - x.y0)));
      if (ov < 0.5) continue;
      if (!best || ov > best.ov) best = { L, ov };
    }
    if (best) {
      const L = best.L;
      L.words.push(w);
      L.cy = L.words.reduce((s, x) => s + (x.y0 + x.y1) / 2, 0) / L.words.length;
      L.hs.push(h);
      L.h = median(L.hs);
    } else lines.push({ words: [w], cy: (w.y0 + w.y1) / 2, h, hs: [h] });
  }
  lines.sort((a, b) => a.cy - b.cy);
  return lines.map((L) => {
    const ws2 = L.words.sort((a, b) => a.x0 - b.x0);
    const text = ws2.map((w, i) => (i === 0 ? "" : w.x0 - ws2[i - 1].x1 > 0.9 * L.h ? "  " : " ") + w.t).join("");
    // The line's extent from its words of text height (not a logo's circle read as a letter).
    const core = ws2.filter((w) => w.y1 - w.y0 <= 1.6 * L.h);
    return detailed ? { text, words: ws2, y0: Math.min(...core.map((w) => w.y0)), y1: Math.max(...core.map((w) => w.y1)), h: L.h } : text;
  });
}

// Lines given as text only (tests, older callers): one word box per word, one line every 40 pixels.
function linesOf(rowsIn) {
  return rowsIn.map((r, i) => {
    if (typeof r !== "string") return r;
    const words = [];
    let x = 0;
    for (const part of r.split(/(\s+)/)) {
      if (!part.trim()) { x += part.length >= 2 ? 40 : 10; continue; }
      words.push({ t: part, c: 95, x0: x, x1: x + part.length * 10, y0: i * 40, y1: i * 40 + 20 });
      x += part.length * 10;
    }
    return { text: r, words, y0: i * 40, y1: i * 40 + 20, h: 20 };
  });
}

// ---------- Numbers ----------

// "1,234.5" / "1 234,5" / "12,5" / "10" -> number
export function parseNumber(s) {
  let x = String(s).replace(/[\s  '’]/g, "");
  // "22.334.49", "22,334.49", "1.234.567": with several separators the last one is the decimal point when one
  // or two digits follow it (the recognition reads a comma as a point now and then).
  const seps = [...x.matchAll(/[.,]/g)];
  if (seps.length >= 2) {
    const last = seps.at(-1).index;
    if (x.length - last - 1 <= 2) return Number(x.slice(0, last).replace(/[.,]/g, "") + "." + x.slice(last + 1));
    return Number(x.replace(/[.,]/g, ""));
  }
  const c = x.lastIndexOf(","), d = x.lastIndexOf(".");
  if (c >= 0 && d >= 0) {
    const dec = c > d ? "," : ".";
    x = x.split(dec === "," ? "." : ",").join("");
    return Number(x.replace(",", "."));
  }
  if (c >= 0) {
    const parts = x.split(",");
    return parts.length === 2 && parts[1].length !== 3 ? Number(parts.join(".")) : Number(parts.join(""));
  }
  if (d >= 0) {
    const parts = x.split(".");
    return parts.length > 2 ? Number(parts.join("")) : Number(x);
  }
  return Number(x);
}

const CUR = { $: "USD", US$: "USD", USD: "USD", "€": "EUR", EUR: "EUR", "£": "GBP", GBP: "GBP", FT: "HUF", "FT.": "HUF", HUF: "HUF", CHF: "CHF", CAD: "CAD", PLN: "PLN", CZK: "CZK", RON: "RON", SEK: "SEK", NOK: "NOK", DKK: "DKK", JPY: "JPY" };
// "+€604.71", "(33.40%)", "$4,115.92", "-$2,264.94", "1412,54", "S140.97" (a dollar sign read as S)
const NUM_WORD = /^([+\-−–]?)\(?([+\-−–]?)(US\$|\$|€|£|S(?=\d[\d,]*\.\d{2}\)?$))?([+\-−–]?)(\d(?:[\d.,'’]*\d)?)(%|€|\$|£)?\)?[,;:·]?$/;
// A word as a number: minus signs unified; a colon read for a decimal point ("653:37", not a time "9:41").
// A letter read for a digit at the start of a number ("S71" for 571, "O" for 0, "l" for 1).
const numText = (t) => t.replace(/[−–]/g, "-").replace(/(\d{3,}):(\d{2})$/, "$1.$2").replace(/^([SOIlB])(\d{2,})$/, (m, c, d) => ({ S: "5", O: "0", I: "1", l: "1", B: "8" })[c] + d);
const UNIT_WORD = /^(shares?|sh|db\.?|darab|reszveny|rv|egyseg|units?|pcs|stk|stuck|aktien|actions?|titres?|acciones|x|×)[.,:]?$/i;
const LABEL_WORD = /^(units?|qty|quantity|shares?|mennyiseg|darab(szam)?|db|anzahl|stuck(zahl)?|position|pos|volume|volumen|quantite|cantidad)[:.]?$/i;

// Number tokens of a line, with what is around them: currency, sign, per cent, a unit ("shares", "db"), a
// label before ("Units", "Qty"). Groups of thousands that the recognition split into words ("4 400 151",
// "2 981876") are joined. qtyCol: the horizontal span of a quantity column, if the screenshot has one.
export function numbersIn(line, qtyCol = null) {
  const ws = line.words;
  const out = [];
  const gapOk = (a, b) => b.x0 - a.x1 < 0.6 * (line.h || 20);
  for (let i = 0; i < ws.length; i++) {
    const m = NUM_WORD.exec(numText(ws[i].t));
    if (!m) continue;
    let raw = m[5], j = i, sufCur = m[6] && m[6] !== "%" ? m[6] : null, pct = m[6] === "%";
    // Thousands groups in the next words ("4 400 151 Ft").
    while (!pct && !sufCur && j + 1 < ws.length && /^\d{1,9}(?: \d{3,6})*$/.test(raw) && /^\d{3}(?:\d{3})?(?:[.,]\d{1,2})?(?:€|\$)?$/.test(ws[j + 1].t) && gapOk(ws[j], ws[j + 1])) {
      const nx = ws[j + 1].t.replace(/(€|\$)$/, (c) => { sufCur = c; return ""; });
      raw += " " + nx;
      j++;
    }
    const sign = m[1] || m[2] || m[4] || "";
    const next = ws[j + 1], prev = ws[i - 1];
    const nextT = next && next.x0 - ws[j].x1 < 1.2 * (line.h || 20) ? plain(next.t) : "", nextFar = next ? plain(next.t) : "";
    const prevT = prev ? plain(prev.t) : "";
    let cur = CUR[(m[3] === "S" ? "$" : m[3]) || ""] || (sufCur ? CUR[sufCur] : null);
    if (!cur && next && next.x0 - ws[j].x1 < 1.2 * (line.h || 20)) cur = CUR[nextFar.toUpperCase().replace(/[.,]$/, "")] || null;
    // "USD 1,234" (a currency before the amount), unless that word belongs to the number before it ("58,45 USD").
    if (!cur && prev && /^(usd|eur|huf|gbp|chf)$/i.test(prevT) && !(ws[i - 2] && NUM_WORD.test(numText(ws[i - 2].t)))) cur = CUR[prevT.toUpperCase()];
    if (!pct && /^%/.test(nextT)) pct = true;
    const v = parseNumber(raw);
    if (!Number.isFinite(v)) continue;
    let unit = null;
    if (UNIT_WORD.test(nextT) || /^[x×@]$/.test(nextT)) unit = "word";
    else if (prev && LABEL_WORD.test(prevT) && ws[i].x0 - prev.x1 < 1.5 * (line.h || 20)) unit = "label";
    const x = (ws[i].x0 + ws[j].x1) / 2;
    if (!unit && qtyCol && x >= qtyCol.x0 - 0.6 * (qtyCol.x1 - qtyCol.x0) && x <= qtyCol.x1 + 0.6 * (qtyCol.x1 - qtyCol.x0)) unit = "col";
    // "1,234" can be one thousand two hundred and thirty-four or (Hungarian, German) one point two three four.
    const alts = [];
    const r0 = raw.replace(/\s/g, "");
    if (/^\d{1,3}[.,]\d{3}$/.test(r0)) { const a = Number(r0.replace(",", ".")), b = Number(r0.replace(/[.,]/, "")); alts.push(v === a ? b : a); }
    out.push({ v, alts, raw, cur, signed: !!sign, neg: /[-−–]/.test(sign), pct, unit, x, x0: ws[i].x0, x1: ws[j].x1, dec: (/[.,](\d+)$/.exec(raw) || [, ""])[1].length, words: ws.slice(i, j + 1) });
    i = j;
  }
  return out;
}

// ---------- Names ----------

// Words that say nothing about which company it is ("Inc", "Class A", "ETF", "Trust").
const NAME_STOP = new Set(("inc incorporated corp corporation co company companies ltd limited plc holding holdings group sa nv ag se spa lp llc " +
  "the of and class cl common stock ordinary share shares ads adr adrs american depositary sponsored new de mn md nj ny nv uk " +
  "etf etfs etp trust fund funds index series 1 ucits acc dist").split(" "));
// Labels and menu items of the apps: a card named only by them is no holding.
const UI_WORDS = new Set(("home invest investing investments payments crypto lifestyle portfolio portfolios stocks stock shares positions holdings " +
  "overview summary total totals balance account accounts cash market markets watchlist discover search trade trading orders history news " +
  "settings menu more profile wallet value equity equities funds etfs assets asset performance return returns today invested units " +
  "kezdolap portfolio piac profil osszesen egyenleg szamla szamlak reszvenyek reszveny befektetesek befektetes ertekpapir ertekpapirok " +
  "ertekpapir-szamla megnevezes darab arfolyam ertek osszeg hozam napi").split(" "));
const HEADER_WORDS = /^(instrument|symbol|ticker|name|nev|megnevezes|position|pos|qty|quantity|units|darab|db|mennyiseg|last|price|arfolyam|ar|value|ertek|mkt|market|p&l|pnl|unrlzd|invested|asset|change|valtozas|hozam|eszkoz|kurs|wert|anzahl)[:.]?$/i;
const QTY_HEADER = /^(position|pos|qty|quantity|units|darab|db|mennyiseg|darabszam|anzahl|stuck|stk|volumen|shares)[:.]?$/i;

const lower = (s) => plain(String(s || "")).toLowerCase().replace(/[’']/g, "");
export function nameTokens(s) {
  return lower(s).replace(/[^a-z0-9&+]+/g, " ").split(" ").filter((t) => t && t !== "&" && !NAME_STOP.has(t) && !(t.length === 1 && /[a-z]/.test(t)));
}
// The class an app names: "Alphabet Class C", "Berkshire Hathaway B", "BRK.B".
function classHint(text) {
  const m = /\bclass\s+([abc])\b|\b(?:series|ser\.?)\s+([abc])\b|\(([abc])\)\s*$|\s([abc])\s*$/i.exec(String(text || "").trim());
  return m ? (m[1] || m[2] || m[3] || m[4]).toUpperCase() : null;
}
const lev1 = (a, b) => {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++e > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
};
const tokEq = (a, b) => a === b || lev1(a, b);

// Known securities -> lookup tables. rows: [{ t, n, mc, px, cur, cl }] (stocks and ETFs; px in the currency
// cur, US dollars by default; cl: the share class of companies with several); fx: { currency: USD per unit }.
export function buildLookup(rows, fx = {}) {
  const tickers = new Map();
  const byToken = new Map();
  const secs = [];
  for (const r of [...rows].sort((a, b) => (b.mc ?? 0) - (a.mc ?? 0))) {
    if (!r?.t || tickers.has(r.t)) continue;
    const s = { t: r.t, n: r.n || "", mc: r.mc ?? 0, px: Number.isFinite(r.px) && r.px > 0 ? r.px : null, cur: r.cur || "USD", cl: r.cl || classHint(r.n) || (/[.\-]([A-C])$/.exec(r.t) || [])[1] || null, toks: [...new Set(nameTokens(r.n))] };
    secs.push(s);
    tickers.set(r.t, s);
    for (const tok of s.toks) {
      const list = byToken.get(tok) || byToken.set(tok, []).get(tok);
      if (list.length < 400) list.push(s);
    }
  }
  // Short names people and apps use for some of the largest companies.
  const alias = new Map();
  for (const [a, t] of Object.entries({ google: "GOOGL", facebook: "META", "jp morgan": "JPM", tsmc: "TSM", "taiwan semi": "TSM", "berkshire": "BRK.B", "coca cola": "KO", "mcdonalds": "MCD", "walmart": "WMT" })) if (tickers.has(t)) alias.set(a, t);
  const byFirst = new Map();
  for (const tok of byToken.keys()) { const k = tok.slice(0, 2); (byFirst.get(k) || byFirst.set(k, []).get(k)).push(tok); }
  return { tickers, byToken, byFirst, alias, secs, fx: { USD: 1, ...fx } };
}

// Securities whose name matches the words an app shows: [{ s, score }] (1 = the whole name).
export function nameCandidates(text, lookup) {
  const S = nameTokens(text);
  if (!S.length || S.join("").length < 3) return [];
  if (S.filter((t) => !/^\d+$/.test(t)).every((t) => UI_WORDS.has(t))) return [];
  const out = new Map();
  const add = (s, score) => { const cur = out.get(s.t); if (!cur || score > cur.score) out.set(s.t, { s, score }); };
  const al = lookup.alias.get(S.join(" ")) || lookup.alias.get(S.slice(0, 2).join(" ")) || lookup.alias.get(S[0]);
  if (al) add(lookup.tickers.get(al), 0.9);
  const match = (S, penalty) => {
    // Securities that have one of the first two words (exactly, or with one letter misread).
    const pool = new Set();
    for (const w of S.slice(0, 2)) {
      for (const s of lookup.byToken.get(w) || []) pool.add(s);
      if (w.length >= 5) for (const tok of lookup.byFirst.get(w.slice(0, 2)) || []) if (tok !== w && lev1(tok, w)) for (const s of lookup.byToken.get(tok) || []) pool.add(s);
    }
    for (const s of pool) {
      const N = s.toks;
      if (!N.length) continue;
      const matched = S.filter((w) => N.some((n) => tokEq(w, n))).length;
      if (matched < S.length && !(S.length >= 3 && matched >= S.length - 1)) continue;
      const first = tokEq(S[0], N[0]);
      if (!first && matched < 2 && S[0].length < 4) continue;
      const coverage = Math.min(1, matched / N.length);
      add(s, 0.45 + 0.3 * coverage + (first ? 0.15 : 0) + (matched === S.length && S.length === N.length ? 0.1 : 0) - (matched < S.length ? 0.15 : 0) - penalty);
    }
  };
  match(S, 0);
  // A word too many (a stray mark the recognition read as a word: "Sle Intel"): without it.
  if (!out.size && S.length >= 2) { match(S.slice(1), 0.15); match(S.slice(0, -1), 0.15); }
  return [...out.values()].sort((a, b) => b.score - a.score || b.s.mc - a.s.mc).slice(0, 12);
}

// A ticker written by an app: "NVDA", "BRK B", "BRK.B", "BRK/B", "AAPL.US", "NVDA:NASDAQ".
function tickerAt(toks, k, lookup) {
  const w = toks[k].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}./:-]+$/gu, "").replace(/[.:](US|O|N|OQ|NYSE|NASDAQ|NYQ|NMS|ARCA)$/i, "").replace(/\.$/, "");
  if (!/^[A-Z][A-Z0-9]{0,5}(?:[./-][A-Z])?$/.test(w)) return null;
  const next = toks[k + 1] || "";
  if (/^[A-C]$/.test(next)) { const cls = `${w}.${next}`; if (lookup.tickers.has(cls)) return { t: cls, eat: 1 }; }
  const t = w.replace(/[/-]/, ".");
  return lookup.tickers.has(t) ? { t, eat: 0 } : null;
}

// ---------- Cards ----------

// The parts of a line split at wide gaps (columns): [{ text, words }].
function segments(line) {
  const out = [];
  for (const w of line.words) {
    const last = out.at(-1);
    if (last && w.x0 - last.words.at(-1).x1 <= 0.9 * (line.h || 20)) { last.words.push(w); last.text += " " + w.t; }
    else out.push({ text: w.t, words: [w] });
  }
  return out;
}
const hasLetters = (s) => (plain(s).match(/[A-Za-z]/g) || []).length >= 2;
const isNumericWord = (t) => NUM_WORD.test(numText(t));
const CUR_WORD = /^(usd|eur|huf|ft\.?|gbp|chf|[$€£])$/i;

// A ticker glued to a number by the recognition ("T-22.0748"): two words.
function splitWords(line) {
  const words = line.words.flatMap((w) => {
    const m = /^([A-Z][A-Z0-9]{0,5})[-–·]([\d][\d.,]*)$/.exec(w.t);
    if (!m) return [w];
    const per = (w.x1 - w.x0) / w.t.length;
    return [{ ...w, t: m[1], x1: w.x0 + per * m[1].length }, { ...w, t: m[2], x0: w.x1 - per * m[2].length }];
  });
  return words.length === line.words.length ? line : { ...line, words };
}

// What a card says about its company: the name text (from the first column of its lines) and tickers.
// used: the words of money amounts, counts and percentages (no part of a name).
function cardNames(lines, lookup, used) {
  const names = [], tickers = [], nameWords = new Set();
  for (const line of lines) {
    let segs = segments(line);
    // A logo's letter before the name ("C  Costco").
    if (segs.length > 1 && segs[0].text.replace(/[^\p{L}\p{N}]/gu, "").length <= 2 && hasLetters(segs[1].text) && !tickerAt([segs[0].text], 0, lookup)) segs = segs.slice(1);
    segs.forEach((seg, si) => {
      const toks = seg.words.map((w) => w.t);
      // A ticker that stands alone, starts a part ("NVDA - 18 SHARES", "AAPL Apple Inc."), or is in brackets.
      for (let k = 0; k < toks.length; k++) {
        const bracket = /^\(([A-Z][A-Z0-9.]{0,6})\)$/.exec(toks[k]);
        const hit = bracket ? (lookup.tickers.has(bracket[1]) ? { t: bracket[1], eat: 0 } : null) : k === 0 ? tickerAt(toks, k, lookup) : null;
        if (hit) tickers.push({ t: hit.t, alone: toks.length === 1 + hit.eat || isNumericWord(toks[1 + hit.eat] || "") || /^[-·•|:]$/.test(toks[1 + hit.eat] || ""), first: si === 0 });
      }
      if (si > 0 && !(si === 1 && !hasLetters(segs[0].text))) return; // the name is in the first column
      // The name: the words before the shares ("18 SHARES") or money, without amounts and units.
      const words = [];
      for (let k = 0; k < seg.words.length; k++) {
        const w = seg.words[k], t = w.t;
        if (used.has(w) && words.length) break;
        if (used.has(w) || CUR_WORD.test(t)) continue;
        if (isNumericWord(t) && (UNIT_WORD.test(plain(toks[k + 1] || "")) || /[$€£%]|[.,]\d{2}$/.test(t))) break;
        if (LABEL_WORD.test(plain(t)) && isNumericWord(toks[k + 1] || "")) break;
        if (/^[-·•|]$/.test(t)) break;
        words.push(w);
      }
      const text = words.map((w) => w.t).join(" ");
      if (hasLetters(text) && !LABEL_WORD.test(plain(text))) { names.push(text); for (const w of words) nameWords.add(w); }
    });
  }
  return { names, tickers, nameWords };
}

// Lines -> cards (holdings): a gap larger than the text's height starts a new card.
function cardsOf(lines) {
  const cards = [];
  for (const line of lines) {
    const last = cards.at(-1);
    const prev = last?.lines.at(-1);
    const h = Math.max(line.h || 20, prev?.h || 20);
    if (last && line.y0 - prev.y1 <= 1.15 * h) last.lines.push(line);
    else cards.push({ lines: [line] });
  }
  // A table without room between its rows: each line that starts with a name or ticker and has two numbers of
  // its own is a row.
  const rowLike = (l) => /^[^\d\s]/.test(l.text) && hasLetters(l.text.split(/\s{2,}/)[0]) && (l.text.match(/\d[\d.,]*/g) || []).length >= 2;
  return cards.flatMap((card) => {
    if (card.lines.filter(rowLike).length < 2) return [card];
    const out = [];
    for (const l of card.lines) { if (rowLike(l) || !out.length) out.push({ lines: [l] }); else out.at(-1).lines.push(l); }
    return out;
  });
}

// The columns of a table, from its header row: quantity ("Position", "Darab", "Qty"), price ("Last",
// "Árfolyam"), value ("Mkt Value", "Érték") and others (cost, gain: "Invested", "P&L") whose numbers are
// neither the count nor the value.
const COL_ROLE = [
  ["qty", /^(position|pos|qty|quantity|units|darab|db|mennyiseg|darabszam|anzahl|stuck|stk|volumen|shares)[:.]?$/],
  ["price", /^(last|price|arfolyam|ar|kurs|current|close|aktualis)[:.]?$/],
  ["value", /^(value|ertek|mkt|market|piaci|wert|osszeg|marketvalue)[:.]?$/],
  ["other", /^(invested|cost|avg|average|bekerulesi|atlagar|p&l|pnl|p\/l|p\/l\(\$\)|unrlzd|unrealized|profit|gain|loss|hozam|eredmeny|change|valtozas|daily|napi)[:.]?$/],
];
function headerOf(lines) {
  for (const line of lines) {
    if (line.words.length < 2 || /\d{2}/.test(line.text)) continue;
    const hw = line.words.filter((w) => HEADER_WORDS.test(plain(w.t)) || COL_ROLE.some(([, re]) => re.test(plain(w.t).toLowerCase())));
    if (hw.length < 2) continue;
    const cols = [];
    for (const w of line.words) {
      const role = COL_ROLE.find(([, re]) => re.test(plain(w.t).toLowerCase()))?.[0] || "name";
      const last = cols.at(-1);
      // "Mkt Value", "Unrlzd P&L": neighbouring words of one header.
      if (last && w.x0 - last.x1 < 1.2 * (line.h || 20)) { last.x1 = w.x1; if (last.role === "name" || role === "value") last.role = role === "name" ? last.role : role; }
      else cols.push({ role, x0: w.x0, x1: w.x1 });
    }
    return { line, cols };
  }
  return null;
}
// The column of a number: the header nearest to it, if clearly the nearest.
function roleOf(n, cols) {
  if (!cols?.length) return null;
  const d = cols.map((c) => ({ c, d: n.x1 < c.x0 ? c.x0 - n.x1 : n.x0 > c.x1 ? n.x0 - c.x1 : 0 })).sort((a, b) => a.d - b.d);
  const [a, b] = d;
  if (b && a.d > 0.6 * b.d) return null;
  return a.c.role === "name" ? null : a.c.role;
}

// ---------- Shares from the numbers of a card ----------

const toUsd = (v, cur, fx) => (cur === "USD" ? v : fx[cur] ? v * fx[cur] : null);
const round4 = (x) => Math.round(x * 10000) / 10000;

// The number of shares of a card for one security: { shares, sure, src, fit, note }.
// fit: how well the numbers agree — about 3: count, price and value of the app agree; 2: count × our price
// is the value; 2.4: count missed, value ÷ the app's price is whole; 1.5: a labelled count with no value
// to check; under 1: estimates, never ticked. note: null | "check" | "conflict" | "estimated" | "noShares".
// fxApp: the exchange rates the app uses (worked out from its other rows), for values in another currency.
export function solveShares(nums, sec, lookup, curs = ["USD"], fxApp = {}) {
  const fx = { ...lookup.fx, ...fxApp };
  const P = sec?.px ? toUsd(sec.px, sec.cur || "USD", lookup.fx) : null;
  const free = nums.filter((n) => !n.signed && !n.pct && n.v > 0 && n.role !== "other");
  const counts = [];
  for (const n of free) if (!n.cur && n.role !== "price" && n.role !== "value") for (const v of [n.v, ...n.alts]) counts.push({ n, v });
  const amounts = [];
  for (const n of free) {
    if (n.role === "qty") continue;
    if (n.cur) { const u = toUsd(n.v, n.cur, fx); if (u) amounts.push({ n, v: n.v, cur: n.cur, usd: u }); }
    else if (n.v >= 1) for (const c of curs) { const u = toUsd(n.v, c, fx); if (u) amounts.push({ n, v: n.v, cur: c, usd: u, guessed: true }); }
  }
  const prices = P ? amounts.filter((a) => a.n.role !== "value" && Math.abs(a.usd / P - 1) <= 0.35) : [];
  // A price whose decimal comma the recognition lost ("35718 USD" for 357,18).
  if (P) for (const a of amounts) if (!a.guessed && !a.n.dec && a.v >= 1000 && a.n.role !== "value" && a.cur === (sec.cur || "USD") && amounts.some((b) => b.n !== a.n && b.usd > a.usd / 100)) {
    const v = a.v / 100, usd = a.usd / 100;
    if (Math.abs(usd / P - 1) <= 0.1) prices.push({ ...a, v, usd, fixed: true });
  }
  const values = amounts.filter((a) => a.n.role !== "price" && !prices.some((p) => p.fixed && p.n === a.n));
  const tagged = counts.filter((c) => c.n.unit && c.v === c.n.v);
  let best = { shares: null, sure: false, src: null, fit: 0, note: "noShares" };
  const take = (r) => { if (r.fit > best.fit) best = r; };
  // 1. count × price = value.
  if (P) for (const c of counts) for (const a of values) {
    if (a.n === c.n) continue;
    const d = Math.abs((c.v * P) / a.usd - 1);
    if (d > 0.08) continue;
    const exact = prices.some((p) => p.n !== a.n && p.n !== c.n && Math.abs((c.v * p.usd) / a.usd - 1) <= (p.cur === a.cur ? 0.006 : 0.03));
    const sure = exact || d <= 0.05;
    take({ shares: c.v, sure, src: "count", fit: (exact ? 3 : 2) + (c.n.unit ? 0.3 : 0) + (a.guessed ? 0 : 0.1) - d - (c.v !== c.n.v ? 0.05 : 0), note: sure ? null : "check" });
  }
  // 2. A count the recognition missed (a lone "1" or "2" in a table): value ÷ the app's price.
  if (best.fit < 2.5) for (const p of prices) for (const a of values) {
    if (a.n === p.n || a.usd < p.usd * 0.98) continue;
    const s = a.cur === p.cur ? a.v / p.v : a.usd / p.usd;
    const near = Math.round(s);
    // How exact value ÷ price can be: both are rounded (cents, whole forints); another currency adds the rate.
    const tol = Math.min(0.45, s * (0.006 / p.v + 0.6 / a.v + (a.cur === p.cur ? 0 : fxApp[a.cur] ? 0.0008 : 0.003)) + 0.002);
    if (near >= 1 && Math.abs(s - near) <= tol) {
      const clash = tagged.length && !tagged.some((c) => Math.abs(c.v - near) < 1e-9);
      take({ shares: near, sure: !clash, src: "derived", fit: clash ? 1.4 : 2.4 - (a.guessed ? 0.2 : 0), note: clash ? "conflict" : null });
    } else if (s > 0 && s < 1e7) take({ shares: round4(s), sure: false, src: "derived", fit: 0.9, note: "estimated" });
  }
  // 3. A labelled count ("18 shares", "Units 190", the quantity column), unless a value says otherwise.
  for (const c of tagged) {
    const contra = P && values.some((a) => a.usd > 0) && !values.some((a) => Math.abs((c.v * P) / a.usd - 1) <= 0.15);
    take({ shares: c.v, sure: !contra, src: "count", fit: contra ? 0.8 : 1.5 + (P ? 0 : 0.6), note: contra ? "conflict" : null });
  }
  // 4. A decimal point the recognition lost ("71412 SHARES" for 7.1412).
  if (best.fit < 2 && P) for (const c of tagged) if ((c.n.unit === "word" || c.n.unit === "label") && Number.isInteger(c.v) && c.v >= 1000) for (const a of values) {
    if (a.guessed) continue;
    for (let k = 1; k <= 4; k++) { const s = c.v / 10 ** k; if (Math.abs((s * P) / a.usd - 1) <= 0.03) take({ shares: s, sure: false, src: "count", fit: 1.9, note: "check" }); }
  }
  // 5. Only the value: an estimate (the app's price can differ from ours), never ticked.
  if (best.fit < 1 && P) {
    const vals = values.filter((a) => (!a.guessed || a.v >= 100) && (!prices.includes(a) || values.length === 1));
    const a = vals.sort((x, y) => (x.guessed === y.guessed ? y.usd - x.usd : x.guessed ? 1 : -1))[0];
    if (a) take({ shares: round4(a.usd / P), sure: false, src: "value", fit: 0.6, note: "estimated" });
  }
  // 6. A single plain number and nothing to check it against.
  if (best.fit < 0.6) {
    const plainCounts = counts.filter((c) => c.v === c.n.v && !c.n.dec);
    if (plainCounts.length === 1) take({ shares: plainCounts[0].v, sure: false, src: "count", fit: 0.5, note: "check" });
  }
  return best;
}

// Count × price = value among a card's numbers (a holding whose name the recognition missed).
function tripleOf(nums, lookup) {
  const free = nums.filter((n) => !n.signed && !n.pct && n.v > 0 && n.role !== "other");
  let best = null;
  for (const c of free) if (!c.cur) for (const p of free) if (p !== c) for (const a of free) {
    if (a === c || a === p || a.v < p.v) continue;
    const cp = c.v * p.v;
    if (Math.abs(cp / a.v - 1) > 0.006) continue;
    if (!best || a.v > best.value.v) best = { shares: c.v, price: { v: p.v, cur: p.cur || a.cur || null }, value: { v: a.v, cur: a.cur || p.cur || null } };
  }
  return best;
}
// A price and a value that is a whole multiple of it (a row whose count and name the recognition missed).
function pairOf(nums) {
  const free = nums.filter((n) => !n.signed && !n.pct && n.v > 0 && n.role !== "other" && n.dec === 2);
  let best = null;
  for (const p of free) for (const a of free) {
    if (a === p || a.v < p.v * 0.999) continue;
    const k = a.v / p.v, near = Math.round(k);
    if (near < 1 || near > 1000 || Math.abs(k - near) > Math.max(0.0015 * k, 0.001)) continue;
    if (!best || a.v > best.value.v) best = { shares: near, price: { v: p.v, cur: p.cur || a.cur || null }, value: { v: a.v, cur: a.cur || p.cur || null } };
  }
  return best;
}
// Securities priced like an unknown holding (value ÷ shares), the ones whose ticker or name looks like what
// was read first: suggestions for the person to choose from.
function priceHints(text, priceUsd, lookup) {
  if (!(priceUsd > 0)) return [];
  const T = String(text || "").toUpperCase().replace(/[^A-Z]/g, "");
  const out = [];
  for (const s of lookup.secs) {
    const P = s.px ? toUsd(s.px, s.cur || "USD", lookup.fx) : null;
    if (!P || Math.abs(P / priceUsd - 1) > 0.03) continue;
    const like = T && (s.t.replace(/\W/g, "") === T || (T.length >= 1 && (s.t.startsWith(T) || T.startsWith(s.t)) && Math.abs(s.t.length - T.length) <= 1));
    out.push({ t: s.t, like, mc: s.mc });
  }
  return out.sort((a, b) => Number(b.like) - Number(a.like) || b.mc - a.mc).slice(0, 6);
}

// ---------- Holdings of one screenshot ----------

const lineText = (words, h) => words.map((w, i) => (i === 0 ? "" : w.x0 - words[i - 1].x1 > 0.9 * h ? "  " : " ") + w.t).join("");

// Lines (from groupRows(…, { detailed: true }), or strings) -> { holdings, unknown }.
// holdings: [{ t, shares, sure, src, note, alts, name, box: { y0, y1 } }]
// unknown: [{ name, shares, value: { v, cur }, hints: [ticker], box }] (cards with numbers and no known company).
// ctx carries what one screenshot says about the next ones of the same import (columns, currencies, rates).
export function readHoldings(rowsIn, lookup, ctx = {}) {
  let lines = linesOf(rowsIn).map(splitWords).map((l) => ({ ...l, text: lineText(l.words, l.h || 20) }));
  // The phone's status bar ("9:41").
  if (!ctx.strip) lines = lines.filter((l, i) => !(i < 3 && /^\s*\d{1,2}[:.]\d{2}\b/.test(l.text) && !/[$€£]|ft\b|usd/i.test(l.text)));
  const head = headerOf(lines);
  if (head) ctx.cols = head.cols;
  const numsOf = new Map();
  const valueCurs = {};
  for (const l of lines) {
    const ns = numbersIn(l, null);
    for (const n of ns) {
      n.role = n.unit ? null : roleOf(n, ctx.cols);
      if (n.role === "qty" && !n.cur) n.unit = "col";
      // A whole number in a cost or gain column of a table without a header in this screenshot is still a count candidate.
      if (n.role === "other" && !n.cur && !n.dec) n.role = null;
      if (n.cur && !n.signed && !n.pct && n.role !== "price" && n.role !== "other") valueCurs[n.cur] = (valueCurs[n.cur] || 0) + (n.role === "value" ? 3 : 1);
    }
    numsOf.set(l, ns);
  }
  // Plain numbers (their "Ft" wrapped onto the next line, or lost) are read in the currency of the values: the
  // value column's, or the most frequent one on the screenshot.
  const top = Object.entries(valueCurs).sort((a, b) => b[1] - a[1]);
  if (top.length && (!ctx.curs || top[0][1] >= 3)) ctx.curs = [top[0][0]];
  if (!ctx.curs) ctx.curs = ["USD"];
  for (let i = 1; i < lines.length; i++) {
    const n = numsOf.get(lines[i])[0];
    if (!n || n.unit || n.cur || n.words[0] !== lines[i].words[0] || lines[i].y0 - lines[i - 1].y1 > lines[i].h) continue;
    const lab = lines[i - 1].words.find((w) => LABEL_WORD.test(plain(w.t)) && Math.abs(w.x0 - n.x0) < lines[i].h);
    if (lab) { n.unit = "label"; n.role = null; }
  }
  const cards = cardsOf(lines.filter((l) => l !== head?.line)).map((card) => {
    const all = card.lines.flatMap((l) => numsOf.get(l));
    const used = new Set(all.filter((n) => n.cur || n.unit || n.pct || n.signed).flatMap((n) => n.words));
    const { names, tickers, nameWords } = cardNames(card.lines, lookup, used);
    // Numbers that are part of the name ("S&P 500", "Russell 2000") are no count.
    const nums = all.filter((n) => !n.words.some((w) => nameWords.has(w)));
    return { card, nums, names, tickers, nameText: names.join(" "), box: { y0: Math.min(...card.lines.map((l) => l.y0)), y1: Math.max(...card.lines.map((l) => l.y1)) } };
  });
  const solveAll = (fxApp) => {
    const holdings = [], unknown = [], rates = {};
    for (const { card, nums, tickers, nameText, box } of cards) {
      if (!nums.some((n) => !n.pct && !n.signed)) continue; // headers, menus, a title
      const cands = new Map();
      for (const tk of tickers) { const s = lookup.tickers.get(tk.t); cands.set(s.t, { s, score: tk.alone ? 1 : 0.8 }); }
      for (const c of nameCandidates(nameText, lookup)) {
        const cur = cands.get(c.s.t);
        if (cur) cur.score = Math.min(1.2, cur.score + 0.2); else cands.set(c.s.t, c);
      }
      const named = !!nameText && !nameTokens(nameText).filter((t) => !/^\d+$/.test(t)).every((t) => UI_WORDS.has(t));
      const ranked = [];
      const hint = classHint(nameText) || tickers.map((t) => (/[.]([A-C])$/.exec(t.t) || [])[1]).find(Boolean) || null;
      for (const { s, score } of cands.values()) {
        const sol = solveShares(nums, s, lookup, ctx.curs, fxApp);
        const classFit = hint && s.cl ? (s.cl === hint ? 0.3 : -0.5) : 0;
        ranked.push({ s, sol, total: score + sol.fit + classFit, score });
      }
      ranked.sort((a, b) => b.total - a.total || b.s.mc - a.s.mc);
      const best = ranked[0];
      if (!best || (best.sol.fit < 0.5 && best.score < 0.75)) {
        // No known company: kept, with suggestions by price, if it looks like a holding.
        const tri = tripleOf(nums, lookup) || pairOf(nums);
        const counted = nums.find((n) => n.unit && !n.cur);
        const money = nums.filter((n) => n.cur && !n.signed && !n.pct).sort((a, b) => b.v - a.v)[0];
        const labelled = card.lines.some((l) => l.words.some((w) => LABEL_WORD.test(plain(w.t))));
        if (!tri && !counted && !((named || labelled) && money)) continue;
        const shares = tri?.shares ?? counted?.v ?? null;
        const value = tri ? tri.value : money ? { v: money.v, cur: money.cur } : null;
        const vUsd = value ? toUsd(value.v, value.cur || "USD", lookup.fx) : null;
        const pUsd = tri?.price ? toUsd(tri.price.v, tri.price.cur || value?.cur || "USD", lookup.fx) : shares && vUsd ? vUsd / shares : null;
        const hints = priceHints(nameText || card.lines[0].text.split(/\s{2,}/)[0], pUsd, lookup);
        // One security that is priced so and looks like what was read ("Vv" → V): taken, but to be checked.
        const like = hints.filter((h) => h.like);
        if (like.length === 1 && shares) { holdings.push({ t: like[0].t, shares, sure: false, src: "count", note: "check", alts: [], name: nameText || like[0].t, box, fit: 0.7 }); continue; }
        unknown.push({ name: nameText, shares, value, valueUsd: vUsd, hints: hints.map((h) => h.t), box });
        continue;
      }
      // Two classes of one company that the card cannot tell apart (an Alphabet without "Class A" or "C").
      const alts = ranked.filter((r) => r !== best && r.s.n && r.s.n === best.s.n && best.total - r.total < 0.25).map((r) => r.s.t);
      holdings.push({ t: best.s.t, shares: best.sol.shares, sure: best.sol.sure && !alts.length, src: best.sol.src, note: alts.length ? "class" : best.sol.note, alts, name: nameText || best.s.t, box, fit: best.sol.fit, px: best.s.px ? toUsd(best.s.px, best.s.cur || "USD", lookup.fx) : null });
      // The app's exchange rate, from rows whose count, price (US dollars) and value (another currency) agree.
      if (best.sol.fit >= 3 && best.s.px) {
        const P = toUsd(best.s.px, best.s.cur || "USD", lookup.fx);
        for (const a of nums.filter((n) => n.cur && n.cur !== "USD" && !n.signed && !n.pct)) {
          const p = nums.find((n) => n.cur === "USD" && !n.signed && Math.abs(n.v / P - 1) <= 0.35);
          if (p) (rates[a.cur] ||= []).push((best.sol.shares * p.v) / a.v);
        }
      }
      if (ctx.debug) ctx.debug.push({ lines: card.lines.map((l) => l.text), nameText, tickers: tickers.map((t) => t.t), nums: nums.map((n) => `${n.v}${n.cur ? " " + n.cur : ""}${n.unit ? " [" + n.unit + "]" : ""}${n.role ? " {" + n.role + "}" : ""}${n.signed ? " ±" : ""}${n.pct ? " %" : ""}`), ranked: ranked.slice(0, 4).map((r) => `${r.s.t} ${r.total.toFixed(2)} (name ${r.score.toFixed(2)}, ${r.sol.src}:${r.sol.shares} fit ${r.sol.fit.toFixed(2)} ${r.sol.note || ""})`) });
    }
    return { holdings, unknown, rates };
  };
  let res = solveAll(ctx.fxApp || {});
  // With the app's own exchange rate, counts worked out from values in forints come out whole.
  const fxApp = { ...(ctx.fxApp || {}) };
  for (const [cur, xs] of Object.entries(res.rates)) if (xs.length >= 3) fxApp[cur] = median(xs);
  if (Object.keys(fxApp).length && JSON.stringify(fxApp) !== JSON.stringify(ctx.fxApp || {})) {
    ctx.fxApp = fxApp;
    if (ctx.debug) ctx.debug.length = 0;
    res = solveAll(fxApp);
  }
  // A company on two cards of one screenshot (its name and a ticker line parted by a gap): the better one.
  const byT = new Map();
  for (const h of res.holdings) { const cur = byT.get(h.t); if (!cur || h.fit > cur.fit) byT.set(h.t, h); }
  return { holdings: res.holdings.filter((h) => byT.get(h.t) === h), unknown: res.unknown };
}

// The holdings of one screenshot, as a list (older callers, tests).
export function parseHoldings(rowsIn, lookup) {
  return readHoldings(rowsIn, lookup).holdings;
}

// Results of several screenshots -> one. A company on more than one screenshot (they overlap when a long
// list is captured in parts) is listed once: the best reading wins; two sure readings that disagree are
// marked for checking. lists: [{ holdings, unknown }] or [holdings].
export function mergeHoldings(lists) {
  const byT = new Map();
  const unknown = [];
  for (const list of lists) {
    const hs = Array.isArray(list) ? list : list.holdings;
    for (const h of hs) {
      const cur = byT.get(h.t);
      if (!cur) { byT.set(h.t, { ...h }); continue; }
      const better = (h.fit ?? (h.sure ? 2 : 0)) > (cur.fit ?? (cur.sure ? 2 : 0));
      if (cur.sure && h.sure && Number.isFinite(cur.shares) && Number.isFinite(h.shares) && Math.abs(cur.shares - h.shares) > 1e-6) {
        byT.set(h.t, { ...(better ? h : cur), sure: false, note: "conflict" });
      } else if (better) byT.set(h.t, { ...h, thumb: h.thumb || cur.thumb });
    }
    if (!Array.isArray(list)) for (const u of list.unknown || []) {
      if (!unknown.some((x) => x.name === u.name && x.shares === u.shares && x.value?.v === u.value?.v)) unknown.push(u);
    }
  }
  const holdings = [...byT.values()];
  // A card cut at the edge of one screenshot (its name scrolled away) whose holding another one shows whole.
  const known = (u) => holdings.some((h) => {
    if (!Number.isFinite(h.shares)) return false;
    const usd = u.valueUsd ?? null, worth = h.px ? h.shares * h.px : null;
    if (Number.isFinite(u.shares) && Math.abs(u.shares - h.shares) < 1e-9) return !usd || !worth || Math.abs(usd / worth - 1) < 0.1;
    return !Number.isFinite(u.shares) && usd && worth && Math.abs(usd / worth - 1) < 0.03;
  });
  return Object.assign(holdings, { unknown: unknown.filter((u) => !known(u)) });
}

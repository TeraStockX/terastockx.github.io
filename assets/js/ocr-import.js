// Portfolio import from screenshots (or photos) of a broker app.
// 1. Text recognition runs in the browser (the image never leaves the device): the PP-OCR models of PaddleOCR
//    (assets/ocr/, about 6 MB) run by ONNX Runtime Web (WebAssembly, about 3 MB from jsDelivr, at a pinned
//    version), loaded only when the feature is used and then kept by the browser. Up to three workers read
//    the parts of a screenshot at once (assets/js/ocr-worker.js); see assets/js/ppocr.js.
// 2. The words are read as an app shows a portfolio: lines, cards (one per holding), the company of each card
//    (ticker or the short name the app uses), and its numbers. The number of shares is checked against the
//    value of the position (shares × price ≈ value); a count the recognition missed is worked out from the
//    value and the app's price; what cannot be checked is marked for the person to check, not ticked.
// 3. A second look at the cards whose company or count was not read: their strip searched again at twice
//    the size (a lone "V", "C" or "1" is found so).
// 4. Several screenshots of a long list are merged (a holding on two of them is listed once); cards with
//    numbers but no known company are listed too, with suggestions, so nothing is left out unseen. Each
//    holding comes with a small picture of its row to compare with before anything is added.
// tests/run.mjs covers the reading. A benchmark of 44-holding screenshots in fifteen app styles (screens and
// photos, several languages and currencies) was used to tune it: every holding found and no wrong count
// ticked, also with the recognition's small differences between settings (its noise) varied.

import { createEngine, crop, readWith } from "./ppocr.js";

const DEFAULT_CDN = "https://cdn.jsdelivr.net/npm/";
const cdn = () => { try { return localStorage.getItem("tsx-ocr-base") || DEFAULT_CDN; } catch { return DEFAULT_CDN; } };
const ORT = "onnxruntime-web@1.31.1/dist/";
const MODELS = new URL("../ocr/", import.meta.url);

// Image file -> { w, h, data } (RGBA pixels, at most 16 million of them).
export async function prepareImage(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, Math.sqrt(16e6 / (bmp.width * bmp.height)));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return { w, h, data: g.getImageData(0, 0, w, h).data };
}

// How many workers read at once: one per core but one (the page's), at most 3 (each holds its own copy of the
// models). "tsx-ocr-workers" in localStorage overrides it (0: no workers, the page reads itself).
function workerCount() {
  try { const v = localStorage.getItem("tsx-ocr-workers"); if (v !== null && v !== "") return Math.max(0, Math.min(8, Number(v) || 0)); } catch {}
  if (typeof Worker === "undefined") return 0;
  const cores = navigator.hardwareConcurrency || 2, mem = navigator.deviceMemory || 4;
  return Math.max(1, Math.min(3, cores - 1, mem <= 2 ? 2 : 3));
}

// Workers (assets/js/ocr-worker.js), each with its own ONNX Runtime. A screenshot is read by all of them at
// once: its tiles searched and its groups of boxes read by whichever is free (ppocr.js readWith, so the result
// is the same as with one engine, only sooner); a small strip of a second look by one of them, while the
// others read the other strips.
async function workerPool(n, init) {
  let seq = 0;
  const start = () => {
    const w = { worker: new Worker(new URL("./ocr-worker.js", import.meta.url), { type: "module" }), pending: new Map() };
    w.worker.onmessage = ({ data }) => {
      const p = w.pending.get(data.id);
      if (!p) return;
      w.pending.delete(data.id);
      if (data.error) p.reject(new Error(data.error)); else p.resolve(data.out);
    };
    w.worker.onerror = (e) => {
      e.preventDefault?.();
      for (const p of w.pending.values()) p.reject(new Error(e.message || "OCR worker failed"));
      w.pending.clear();
    };
    return w;
  };
  const call = (w, msg) => new Promise((resolve, reject) => {
    const id = ++seq;
    w.pending.set(id, { resolve, reject });
    w.worker.postMessage({ ...msg, id });
  });
  const workers = Array.from({ length: n }, start);
  const stop = () => workers.forEach((w) => w.worker.terminate());
  try {
    await Promise.race([
      Promise.all(workers.map((w) => call(w, { type: "init", ...init }))),
      new Promise((_, reject) => setTimeout(() => reject(new Error("OCR workers: timeout")), 60000)),
    ]);
  } catch (e) { stop(); throw e; }

  // Free workers; a whole screenshot takes all of them (one screenshot at a time).
  const free = [...workers], waiting = [];
  const acquire = () => (free.length ? Promise.resolve(free.pop()) : new Promise((r) => waiting.push(r)));
  const release = (w) => { const next = waiting.shift(); if (next) next(w); else free.push(w); };
  let whole = Promise.resolve();
  const map = (ws) => async (tasks, fn) => {
    const out = new Array(tasks.length);
    let k = 0;
    await Promise.all(ws.map(async (_, i) => { while (k < tasks.length) { const j = k++; out[j] = await fn(tasks[j], i); } }));
    return out;
  };
  async function readAll(img, opts) {
    const ws = await Promise.all(workers.map(() => acquire()));
    try {
      return await readWith({
        load: (im) => Promise.all(ws.map((w) => call(w, { type: "load", img: im }))),
        detectTile: (im, tile, scale, i) => call(ws[i], { type: "detect", tile, scale }),
        recognizeBatch: (im, boxes, i) => call(ws[i], { type: "recognize", boxes }),
        map: map(ws),
      }, img, opts);
    } finally { ws.forEach(release); }
  }
  return {
    read(img, opts = {}) {
      const { onProgress, split = true, ...o } = opts;
      if (!split) {
        return acquire().then(async (w) => {
          try { const r = await call(w, { type: "read", img, opts: o }); return { ...r, img: r.img || img }; } finally { release(w); }
        });
      }
      const p = whole.then(() => readAll(img, { ...o, onProgress }));
      whole = p.catch(() => {});
      return p;
    },
    close: async () => stop(),
  };
}

// The recognition engine, for one or more images. onProgress(0..1, phase: "load" | "read")
export async function createReader(onProgress = () => {}) {
  onProgress(0, "load");
  const base = cdn() + ORT;
  const get = async (f) => {
    const r = await fetch(new URL(f, MODELS));
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    return f.endsWith(".txt") ? r.text() : new Uint8Array(await r.arrayBuffer());
  };
  const n = workerCount();
  const [det, rec, dict] = await Promise.all([get("ppocr-det.onnx"), get("ppocr-rec.onnx"), get("ppocr-rec.txt"),
    // The runtime's WebAssembly fetched once here, so the workers find it in the browser's cache.
    n > 1 ? fetch(base + "ort-wasm-simd-threaded.wasm").then((r) => r.arrayBuffer()).catch(() => null) : null]);
  const models = { det, rec, dict: dict.split("\n") };
  const progress = (p) => onProgress(p, "read");
  if (n > 0) {
    try {
      const pool = await workerPool(n, { ort: base, models });
      return { read: (img, opts = {}) => pool.read(img, { onProgress: progress, ...opts }), close: pool.close };
    } catch (e) { console.warn(e); }
  }
  // Without workers: one engine, on the page.
  const ort = await import(base + "ort.wasm.min.mjs");
  ort.env.wasm.wasmPaths = base;
  ort.env.wasm.numThreads = 1;
  const engine = await createEngine(ort, models);
  return {
    read: (img, opts = {}) => engine.read(img, { onProgress: progress, ...opts }),
    close: async () => engine.release(),
  };
}

// A small picture of a card (its row of the image), for the person to compare with.
function thumbOf(full, box, { pad = 0.3, maxW = 480 } = {}) {
  const p = (box.y1 - box.y0) * pad;
  const y0 = Math.max(0, box.y0 - p), y1 = Math.min(full.height, box.y1 + p);
  const sc = Math.min(1, maxW / full.width);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(full.width * sc));
  c.height = Math.max(1, Math.round((y1 - y0) * sc));
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(full, 0, y0, full.width, y1 - y0, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

// One screenshot: recognition, the holdings, a second look at what was not read, and a small picture of each
// card. reader: createReader() in the browser (or an engine of ppocr.js in the tests); img: prepareImage().
export async function readScreenshot(reader, img, lookup, ctx = {}) {
  const first = await reader.read(img);
  img = first.img; // straightened, if the photo was held at a slant
  if (ctx.keepWords) (ctx.words ||= []).push(first.words);
  const res = readHoldings(groupRows(first.words, { detailed: true }), lookup, ctx);
  // The second look: the card's strip (for a card without a name, with the line above it, where a lone
  // ticker stands) searched at twice the size, then read alone.
  const todo = [...res.unknown, ...res.holdings.filter((h) => !Number.isFinite(h.shares) || (!h.sure && (h.src === "value" || h.src === "derived")))].slice(0, 8);
  // The strips are read at once (by several workers), then taken in order.
  const looks = await Promise.all(todo.map(async (item) => {
    const lh = item.box.h || 40, unknown = res.unknown.includes(item);
    const y0 = Math.max(0, item.box.y0 - (unknown ? 1.6 : 0.5) * lh), y1 = Math.min(img.h, item.box.y1 + 0.5 * lh);
    const again = await reader.read(crop(img, 0, y0, img.w, y1), { width: 2 * img.w, maxScale: 2, deskew: false, split: false, onProgress: () => {} });
    return { item, unknown, words: again.words.map((w) => ({ ...w, bbox: { ...w.bbox, y0: w.bbox.y0 + y0, y1: w.bbox.y1 + y0 } })) };
  }));
  for (const { item, unknown, words } of looks) {
    const res2 = readHoldings(groupRows(words, { detailed: true }), lookup, { ...ctx, strip: true, debug: null });
    // The card of the strip that is this card (not a neighbour's that the strip reaches into).
    const ov = (b) => (Math.min(b.y1, item.box.y1) - Math.max(b.y0, item.box.y0)) / Math.max(1, Math.min(b.y1 - b.y0, item.box.y1 - item.box.y0));
    const h2 = res2.holdings.filter((h) => ov(h.box) > 0.5).sort((a, b) => b.fit - a.fit)[0];
    if (!h2) continue;
    if (unknown) {
      if (h2.fit >= 1.5 && !res.holdings.some((h) => h.t === h2.t)) { res.unknown.splice(res.unknown.indexOf(item), 1); res.holdings.push({ ...h2, box: item.box }); }
    } else if (h2.t === item.t && h2.fit > item.fit) Object.assign(item, { shares: h2.shares, sure: h2.sure, src: h2.src, note: h2.note, fit: h2.fit });
  }
  // Pictures of the cards.
  if (typeof document !== "undefined") {
    try {
      const full = document.createElement("canvas");
      full.width = img.w;
      full.height = img.h;
      full.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.data.length), img.w, img.h), 0, 0);
      for (const x of [...res.holdings, ...res.unknown]) { try { x.thumb = thumbOf(full, x.box); } catch {} }
    } catch {}
  }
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
      // drift), and does not overlap any of its words sideways (text stacked in a cell is two lines; the edges
      // of two neighbouring words may touch a little).
      if (L.words.some((x) => Math.min(x.x1, w.x1) - Math.max(x.x0, w.x0) > Math.max(2, 0.25 * Math.min(h, x.y1 - x.y0)))) continue;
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
    return parts.length === 2 && (parts[1].length !== 3 || parts[0] === "0") ? Number(parts.join(".")) : Number(parts.join(""));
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
    while (!pct && !sufCur && j + 1 < ws.length && /^\d{1,9}(?: \d{3,6})*$/.test(raw) && /^\d{3}(?:\d{3})?(?:[.,]\d{1,2})?(?:€|\$|Ft\.?)?$/.test(numText(ws[j + 1].t)) && gapOk(ws[j], ws[j + 1])) {
      const nx = numText(ws[j + 1].t).replace(/(€|\$|Ft\.?)$/, (c) => { sufCur = c.replace(".", "").toUpperCase(); return ""; });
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
    if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(r0)) { const a = Number(r0.replace(",", ".")), b = Number(r0.replace(/[.,]/, "")); alts.push(v === a ? b : a); }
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
  "ertekpapir-szamla megnevezes darab arfolyam ertek osszeg hozam napi erteke piaci aktualis nyitott pozicio poziciok termek termekek eredmeny " +
  "valtozas tarca depot depotwert gesamtwert wert bestand portfolio-ertek").split(" "));
const HEADER_WORDS = /^(instrument|instrumentum|symbol|ticker|name|nev|megnevezes|termek|product|produkt|position|pos|qty|quantity|units|darab|db|mennyiseg|last|price|arfolyam|ar|value|ertek|mkt|market|p&l|pnl|unrlzd|invested|asset|change|valtozas|hozam|eszkoz|kurs|wert|anzahl)[:.]?$/i;
const QTY_HEADER = /^(position|pos|qty|quantity|units|darab|db|mennyiseg|darabszam|anzahl|stuck|stk|volumen|shares)[:.]?$/i;

// A label of the apps, also two or three glued together ("portfoliovalue").
const uiWord = (t, depth = 0) => UI_WORDS.has(t) || (depth < 2 && [...t].some((_, i) => i >= 3 && t.length - i >= 3 && UI_WORDS.has(t.slice(0, i)) && uiWord(t.slice(i), depth + 1)));
const lower = (s) => plain(String(s || "")).toLowerCase().replace(/[’']/g, "");
// "&" between words is no part of them ("EliLilly&Co", "WellsFargo&"), within a short name it is ("AT&T", "S&P").
export function nameTokens(s) {
  return lower(s).replace(/([a-z]{2,})&(?=[a-z]{2,})/g, "$1 ").replace(/[^a-z0-9&+]+/g, " ").split(" ").map((t) => t.replace(/^&+|&+$/g, ""))
    .filter((t) => t && !NAME_STOP.has(t) && !(t.length === 1 && /[a-z]/.test(t)));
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
    // Two words of the name written as one ("Exxon Mobil" and "ExxonMobil").
    s.joined = new Set(s.toks.slice(0, -1).map((t, i) => t + s.toks[i + 1]));
    secs.push(s);
    tickers.set(r.t, s);
    for (const tok of [...s.toks, ...s.joined]) {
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

// A word the recognition glued from several ("BankOfAmerica", "2000IndexFund"): the fewest known words it is
// made of, or null.
function segment(w, lookup) {
  const known = (p) => lookup.byToken.has(p) || NAME_STOP.has(p) || /^\d+$/.test(p);
  const best = [[]];
  for (let i = 2; i <= w.length; i++) {
    for (let j = Math.max(0, i - 20); j <= i - 2; j++) {
      if (best[j] && known(w.slice(j, i)) && (!best[i] || best[j].length + 1 < best[i].length)) best[i] = [...best[j], w.slice(j, i)];
    }
  }
  return best[w.length]?.length > 1 ? best[w.length] : null;
}

// Securities whose name matches the words an app shows: [{ s, score }] (1 = the whole name).
export function nameCandidates(text, lookup) {
  const S = nameTokens(text).flatMap((w) => (w.length >= 6 && !lookup.byToken.has(w) && segment(w, lookup)) || [w]).filter((t) => !NAME_STOP.has(t));
  if (!S.length || S.join("").length < 3) return [];
  const out = new Map();
  // weak: found only without a word of the text (it may be another company that shares a word).
  const add = (s, score, weak = false) => { const cur = out.get(s.t); if (!cur || score > cur.score) out.set(s.t, { s, score, weak }); };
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
      const direct = S.filter((w) => N.some((n) => tokEq(w, n))).length, twice = S.filter((w) => !N.some((n) => tokEq(w, n)) && s.joined?.has(w)).length;
      const matched = direct + twice;
      if (matched < S.length && !(S.length >= 3 && matched >= S.length - 1)) continue;
      const first = tokEq(S[0], N[0]) || S[0] === N[0] + (N[1] || "");
      if (!first && matched < 2 && S[0].length < 4) continue;
      const covered = direct + 2 * twice;
      const coverage = Math.min(1, covered / N.length);
      add(s, 0.45 + 0.3 * coverage + (first ? 0.15 : 0) + (matched === S.length && covered === N.length ? 0.1 : 0) - (matched < S.length ? 0.15 : 0) - penalty, penalty >= 0.15);
    }
  };
  match(S, 0);
  // A name the app writes in two words that is one in ours ("Exxon Mobil" for "ExxonMobil").
  for (let i = 0; i + 1 < S.length; i++) match([...S.slice(0, i), S[i] + S[i + 1], ...S.slice(i + 2)], 0.02);
  // A word too many (a stray mark the recognition read as a word: "Sle Intel"): without it.
  if (!out.size && S.length >= 2) { match(S.slice(1), 0.15); match(S.slice(0, -1), 0.15); }
  return [...out.values()].sort((a, b) => b.score - a.score || b.s.mc - a.s.mc).slice(0, 12);
}

// A ticker written by an app: "NVDA", "BRK B", "BRK.B", "BRK/B", "AAPL.US", "NVDA:NASDAQ".
function tickerAt(toks, k, lookup) {
  let w = toks[k].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}./:-]+$/gu, "").replace(/[.:](US|O|N|OQ|NYSE|NASDAQ|NYQ|NMS|ARCA)$/i, "").replace(/[.:·•]+$/, "");
  // A lone "0" where a ticker stands is the letter O (Realty Income).
  if (w === "0" && toks.length === 1) w = "O";
  // Letters that look the same in both cases ("voo", "LLy", a lone "v"): as capitals.
  if (/^[A-Za-z]{1,5}$/.test(w) && w !== w.toUpperCase() && /^[cosuvwxyz]+$/.test(w.replace(/[A-Z]/g, ""))) w = w.toUpperCase();
  if (!/^(?=[A-Z0-9]*[A-Z])[A-Z0-9]{1,6}(?:[./-][A-Z])?$/.test(w) || /^(USD|EUR|HUF|GBP|CHF|FT)$/.test(w)) return null; // "USD" is a currency here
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

// Words the recognition glued together, cut apart: a ticker and its count ("T-22.0748", "NKE.34",
// "SHOP.15.0946", "IWM42SHARES" when IWM is a known ticker), a count and its unit ("34SHARES"), an amount and
// its currency ("85,71USD", "1955159Ft") or its change in brackets ("+€624.14(52.69%)"); the dot between a
// ticker and its count is dropped ("·37.2327").
// Full-width brackets and signs ("（10.09%)") are read as the usual ones.
function cutWord(t, lookup) {
  const out = [];
  const rec = (s, off) => {
    let m;
    if ((m = /^[·•.]+(?=\d)/.exec(s))) { rec(s.slice(m[0].length), off + m[0].length); return; }
    if ((m = /^(.*\d)([(\[].*)$/.exec(s))) { rec(m[1], off); rec(m[2], off + m[1].length); return; }
    if ((m = /^([A-Z]{1,5})(\d{1,7}(?:[.,]\d{1,6})?)(\p{L}{1,9}[.,:]?)?$/u.exec(s)) && lookup?.tickers.has(m[1]) && !lookup.tickers.has(s) && (!m[3] || UNIT_WORD.test(plain(m[3])))) {
      out.push([off, off + m[1].length]); rec(s.slice(m[1].length), off + m[1].length); return;
    }
    if ((m = /^([+\-−–]?\d[\d.,]*)(\p{L}{1,9}[.,:]?)$/u.exec(s)) && UNIT_WORD.test(plain(m[2]))) { out.push([off, off + m[1].length], [off + m[1].length, off + s.length]); return; }
    if ((m = /^([+\-−–]?\d(?:[\d.,]*\d)?)(USD|EUR|HUF|GBP|CHF|Ft\.?)$/i.exec(s))) { out.push([off, off + m[1].length], [off + m[1].length, off + s.length]); return; }
    if ((m = /^((?=[A-Z0-9]*[A-Z])[A-Z0-9]{1,6}(?:\.[A-C])?)[.·•:\-–](\d.*)$/.exec(s))) { out.push([off, off + m[1].length]); rec(m[2], off + s.length - m[2].length); return; }
    out.push([off, off + s.length]);
  };
  rec(t, 0);
  return out;
}
function splitWords(line, lookup) {
  let changed = false;
  const words = line.words.flatMap((w) => {
    const t = w.t.normalize("NFKC");
    const parts = cutWord(t, lookup);
    if (parts.length === 1) { if (t !== w.t) changed = true; return [t === w.t ? w : { ...w, t }]; }
    changed = true;
    const per = (w.x1 - w.x0) / t.length;
    return parts.map(([a, b]) => ({ ...w, t: t.slice(a, b), x0: w.x0 + per * a, x1: w.x0 + per * b }));
  });
  return changed ? { ...line, words } : line;
}

// What a card says about its company: the name text (from the first column of its lines) and tickers.
// used: the words of money amounts, counts and percentages (no part of a name).
function cardNames(lines, lookup, used) {
  const names = [], tickers = [], nameWords = new Set();
  // An app's round logo with the company's initial ("C" by "Coinbase", "M" by "MA" or "Mastercard"): a lone
  // letter that starts another word of the card is no ticker.
  const initials = new Set();
  for (const line of lines) for (const w of line.words) { const t = plain(w.t).replace(/[^A-Za-z]/g, ""); if (t.length >= 2) initials.add(t[0].toUpperCase()); }
  const logo = (seg) => seg.words.length === 1 && /^[A-Za-z]$/.test(seg.words[0].t) && initials.has(seg.words[0].t.toUpperCase());
  for (const line of lines) {
    let segs = segments(line).filter((seg) => !logo(seg));
    if (!segs.length) continue;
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
        if (used.has(w) || CUR_WORD.test(t) || (k > 0 && used.has(seg.words[k - 1]) && UNIT_WORD.test(plain(t)))) continue; // "16,0335 részvény"
        if (/[A-Z]{2}[A-Z0-9]{9}\d/.test(t) || (/^[A-Z]{2,5}$/.test(t) && /^[|I]$|[A-Z]{2}[A-Z0-9]{9}\d/.test(seg.words[k + 1]?.t || ""))) continue; // an ISIN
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
function cardsOf(lines, numsOf) {
  // The gap that parts two cards, in line heights: at most 1.15; less where this screenshot's gaps fall into
  // two clear groups (within a card, between cards) with room between them (photos have tall lines).
  const gap = (a, b) => (b.y0 - a.y1) / Math.max(a.h || 20, b.h || 20);
  const gs = lines.slice(1).map((l, i) => gap(lines[i], l)).sort((a, b) => a - b);
  let limit = 1.15, jump = 0.4;
  for (let i = 1; i < gs.length; i++) if (gs[i - 1] < 1.15 && gs[i] > 0.6 && gs[i] - gs[i - 1] > jump) { jump = gs[i] - gs[i - 1]; limit = Math.min(1.15, Math.max(0.6, (gs[i - 1] + gs[i]) / 2)); }
  const cards = [];
  for (const line of lines) {
    const last = cards.at(-1);
    const prev = last?.lines.at(-1);
    if (last && gap(prev, line) <= limit) last.lines.push(line);
    else cards.push({ lines: [line] });
  }
  // A table without room between its rows: each line that starts with a name or ticker and has two numbers of
  // its own is a row.
  const rowLike = (l) => /^[^\d\s]/.test(l.text) && hasLetters(l.text.split(/\s{2,}/)[0]) && (numsOf ? numsOf.get(l).length : (l.text.match(/\d[\d.,]*/g) || []).length) >= 2;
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
// A header word, also with a stray mark read before it ("yÁrfolyam").
const headWord = (t) => { const p = plain(t).toLowerCase(); return [p, p.length >= 6 ? p.slice(1) : null].filter(Boolean); };
const roleWord = (t) => COL_ROLE.find(([, re]) => headWord(t).some((p) => re.test(p)))?.[0];
function headerOf(lines) {
  const isHead = (w) => headWord(w.t).some((p) => HEADER_WORDS.test(p)) || !!roleWord(w.t);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/\d{2}/.test(line.text)) continue;
    // A header in two lines ("Érték" over "EUR", a long label wrapped): both lines.
    const next = lines[i + 1];
    const both = next && !/\d/.test(next.text) && next.y0 - line.y1 < 0.8 * (line.h || 20) && next.words.every((w) => isHead(w) || CUR_WORD.test(plain(w.t)));
    const words = both ? [...line.words, ...next.words].sort((a, b) => a.x0 - b.x0) : line.words;
    if (words.length < 2 || words.filter(isHead).length < 2) continue;
    const cols = [];
    for (const w of words) {
      const role = roleWord(w.t) || "name";
      const last = cols.at(-1);
      // "Mkt Value", "Unrlzd P&L": neighbouring words of one header; "Érték" over "EUR": stacked ones.
      const stacked = last && Math.min(w.x1, last.x1) - Math.max(w.x0, last.x0) > 0.3 * Math.min(w.x1 - w.x0, last.x1 - last.x0) && Math.min(w.y1, last.w.y1) - Math.max(w.y0, last.w.y0) < 0.3 * (line.h || 20);
      if (last && (stacked || (w.x0 - last.x1 < 1.2 * (line.h || 20) && !(role !== "name" && last.role !== "name" && role !== last.role)))) {
        last.x1 = w.x1;
        if (last.role === "name" || role === "value") last.role = role === "name" ? last.role : role;
        const cur = CUR[plain(w.t).replace(/[()]/g, "").toUpperCase()];
        if (cur) last.cur = cur; // "Érték EUR", "Value (USD)"
        last.w = w;
      }
      else cols.push({ role, x0: w.x0, x1: w.x1, w });
    }
    return { line, lines: both ? [line, next] : [line], cols };
  }
  return null;
}
// The column of a number: the header nearest to it, if clearly the nearest.
function colOf(n, cols) {
  if (!cols?.length) return null;
  const d = cols.map((c) => ({ c, d: n.x1 < c.x0 ? c.x0 - n.x1 : n.x0 > c.x1 ? n.x0 - c.x1 : 0 })).sort((a, b) => a.d - b.d);
  const [a, b] = d;
  if (b && a.d > 0.6 * b.d) return null;
  return a.c.role === "name" ? null : a.c;
}

// ---------- Shares from the numbers of a card ----------

const toUsd = (v, cur, fx) => (cur === "USD" ? v : fx[cur] ? v * fx[cur] : null);
const round4 = (x) => Math.round(x * 10000) / 10000;
// Two whole numbers one digit apart, that digit one the recognition takes for the other ("7" and "1").
const LOOKALIKE = new Set(["17", "71", "38", "83", "56", "65", "68", "86", "08", "80", "06", "60", "09", "90", "14", "41"]);
function lookalike(a, b) {
  const x = String(a), y = String(b);
  if (!Number.isInteger(a) || !Number.isInteger(b) || x.length !== y.length) return false;
  const diff = [...x].map((c, i) => c + y[i]).filter((p) => p[0] !== p[1]);
  return diff.length === 1 && LOOKALIKE.has(diff[0]);
}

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
    else if (n.v >= 1 && !n.unit) for (const c of curs) { const u = toUsd(n.v, c, fx); if (u) amounts.push({ n, v: n.v, cur: c, usd: u, guessed: true }); }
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
      // A count read with a digit taken for one like it ("7" for "1"): the value and the app's price decide.
      const clash = tagged.length && !tagged.some((c) => Math.abs(c.v - near) < 1e-9) && !tagged.every((c) => lookalike(c.v, near));
      take({ shares: near, sure: !clash, src: "derived", fit: clash ? 1.4 : 2.4 - (a.guessed ? 0.2 : 0), note: clash ? "conflict" : null });
    } else if (s > 0 && s < 1e7) take({ shares: round4(s), sure: false, src: "derived", fit: 0.9, note: "estimated" });
  }
  // 3. A labelled count ("18 shares", "Units 190", the quantity column), unless a value says otherwise. An
  //    amount at about our price is the app's price of one share (a list that shows prices, not values): it
  //    says nothing against the count, and that the security is the right one.
  //    Two amounts at about our price (the app's price, and the value in another currency) are one share.
  for (const c of tagged) {
    const others = values.filter((a) => !(P && Math.abs(a.usd / P - 1) <= 0.1));
    const fits = others.some((a) => Math.abs((c.v * P) / a.usd - 1) <= 0.15);
    const one = P && c.v !== 1 && new Set(amounts.filter((a) => Math.abs(a.usd / P - 1) <= 0.1).map((a) => a.n)).size >= 2;
    const contra = P && !fits && (others.some((a) => a.usd > 0) || one);
    const priced = P && values.some((a) => Math.abs(a.usd / P - 1) <= 0.05);
    take({ shares: c.v, sure: !contra, src: "count", fit: contra ? 0.8 : priced ? 2.2 : 1.5 + (P ? 0 : 0.6), note: contra ? "conflict" : null });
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
    const like = T && (s.t.replace(/\W/g, "") === T || (T.length >= 2 && (s.t.startsWith(T) || T.startsWith(s.t)) && Math.abs(s.t.length - T.length) <= 1));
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
  let lines = linesOf(rowsIn).map((l) => splitWords(l, lookup)).map((l) => ({ ...l, text: lineText(l.words, l.h || 20) }));
  // The phone's status bar ("9:41").
  if (!ctx.strip) lines = lines.filter((l, i) => !(i < 3 && /^\s*\d{1,2}[:.]\d{2}\b/.test(l.text) && !/[$€£]|ft\b|usd/i.test(l.text)));
  const head = headerOf(lines);
  if (head) ctx.cols = head.cols;
  const numsOf = new Map();
  const valueCurs = {};
  for (const l of lines) {
    const ns = numbersIn(l, null);
    for (const n of ns) {
      const col = n.unit ? null : colOf(n, ctx.cols);
      n.role = col?.role || null;
      if (col?.cur && !n.cur && !n.pct && !n.signed) n.cur = col.cur;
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
  // A number wrapped in a narrow column ("16" over "031,52" for 16 031,52): one number.
  for (let i = 1; i < lines.length; i++) {
    const lo = numsOf.get(lines[i]), up = numsOf.get(lines[i - 1]);
    const b = lo[0], a = up.at(-1);
    if (!a || !b || lines[i].y0 - lines[i - 1].y1 > 0.8 * (lines[i].h || 20) || a.dec || a.pct || a.signed || b.signed || b.pct || !/^\d{1,3}$/.test(a.raw) || !/^\d{3}(?:[.,]\d{1,2})?$/.test(b.raw)) continue;
    if (Math.abs(a.x1 - b.x1) > 0.5 * (lines[i].h || 20) || (!/^0/.test(b.raw) && lo.length > 1)) continue;
    const v = parseNumber(a.raw + " " + b.raw);
    up[up.length - 1] = { ...a, v, alts: [], raw: a.raw + " " + b.raw, cur: a.cur || b.cur, dec: b.dec, words: [...a.words, ...b.words] };
    lo.shift();
  }
  const cards = cardsOf(lines.filter((l) => !head?.lines.includes(l)), numsOf).map((card) => {
    const all = card.lines.flatMap((l) => numsOf.get(l));
    const used = new Set(all.filter((n) => n.cur || n.unit || n.pct || n.signed).flatMap((n) => n.words));
    const { names, tickers, nameWords } = cardNames(card.lines, lookup, used);
    // Numbers that are part of the name ("S&P 500", "Russell 2000") are no count.
    const nums = all.filter((n) => !n.words.some((w) => nameWords.has(w)));
    return { card, nums, names, tickers, nameText: names.join(" "), box: { y0: Math.min(...card.lines.map((l) => l.y0)), y1: Math.max(...card.lines.map((l) => l.y1)), h: median(card.lines.map((l) => l.h || 20)) } };
  });
  const confMid = median(lines.flatMap((l) => l.words.map((w) => w.c ?? 100)));
  const solveAll = (fxApp) => {
    const holdings = [], unknown = [], rates = {};
    for (const { card, nums, tickers, nameText, box } of cards) {
      if (!nums.some((n) => !n.pct && !n.signed)) continue; // headers, menus, a title
      // A row cut by the screen's edge: read much worse than the rest.
      const confs = card.lines.flatMap((l) => l.words.map((w) => w.c ?? 100));
      const faint = confs.reduce((a, b) => a + b, 0) / confs.length < confMid - 20;
      const cands = new Map();
      for (const tk of tickers) { const s = lookup.tickers.get(tk.t); cands.set(s.t, { s, score: tk.alone ? 1 : 0.8, one: tk.t.length === 1 }); }
      const nameOnly = nameText.split(/\s+/).filter((w) => !tickers.some((tk) => tk.t === w.replace(/[^A-Z0-9.]/g, ""))).join(" ");
      for (const c of nameCandidates(nameOnly, lookup)) {
        const cur = cands.get(c.s.t);
        if (cur) cur.weak = false;
        if (cur) { cur.score = Math.min(1.2, cur.score + 0.2); cur.one = false; } else cands.set(c.s.t, c);
      }
      const named = !!nameText && !nameTokens(nameText).filter((t) => !/^\d+$/.test(t)).every((t) => uiWord(t));
      const uiOnly = nameText && !named && !tickers.length;
      // A total or a header ("Invest. Portfolio value  €191,444.30", "Depot"), unless the labels make up a
      // company's whole name ("Home Depot").
      if (uiOnly && ![...cands.values()].some((c) => c.score >= 0.95)) continue;
      const ranked = [];
      const hint = classHint(nameText) || tickers.map((t) => (/[.]([A-C])$/.exec(t.t) || [])[1]).find(Boolean) || null;
      for (const { s, score, one, weak } of cands.values()) {
        const sol = solveShares(nums, s, lookup, ctx.curs, fxApp);
        const classFit = hint && s.cl ? (s.cl === hint ? 0.3 : -0.5) : 0;
        ranked.push({ s, sol, total: score + sol.fit + classFit, score, one, weak });
      }
      ranked.sort((a, b) => b.total - a.total || b.s.mc - a.s.mc);
      // A lone letter could be an app's round logo ("G" by GLD's units): a ticker only if the numbers agree.
      const best = ranked.find((r) => !(r.one && r.sol.fit < 2));
      if (!best || (best.sol.fit < 0.5 && best.score < 0.75)) {
        // No known company: kept, with suggestions by price, if it looks like a holding.
        const tri = tripleOf(nums, lookup) || pairOf(nums);
        const counted = nums.find((n) => n.unit && !n.cur);
        const money = nums.filter((n) => n.cur && !n.signed && !n.pct).sort((a, b) => b.v - a.v)[0];
        const labelled = card.lines.some((l) => l.words.some((w) => LABEL_WORD.test(plain(w.t))));
        if (!tri && !counted && !((named || labelled) && money) || faint) continue;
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
      const alts = tickers.some((tk) => tk.t === best.s.t) ? [] : ranked.filter((r) => r !== best && r.s.n && r.s.n === best.s.n && best.total - r.total < 0.25).map((r) => r.s.t);
      const top = nums.filter((n) => n.cur && !n.signed && !n.pct).sort((a, b) => b.v - a.v)[0];
      const valueUsd = top ? toUsd(top.v, top.cur, { ...lookup.fx, ...fxApp }) : null;
      // A company found by part of the text, or with a name that fits much worse than another's: ticked only
      // if the app's own price confirms the count.
      const doubt = (best.weak || best.score < Math.max(...ranked.map((r) => r.score)) - 0.25) && best.sol.fit < 3;
      if (faint && best.sol.fit < 1.5) continue;
      holdings.push({ t: best.s.t, shares: best.sol.shares, sure: best.sol.sure && !alts.length && !doubt, src: best.sol.src, note: alts.length ? "class" : doubt && best.sol.sure ? "check" : best.sol.note, alts, name: nameText || best.s.t, box, fit: best.sol.fit, px: best.s.px ? toUsd(best.s.px, best.s.cur || "USD", lookup.fx) : null, valueUsd });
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
  // A card cut at the edge of one screenshot (its ticker or count scrolled away), guessed from its value alone,
  // while another screenshot shows it whole: the same value read as a sure holding.
  const holdings = [...byT.values()].filter((h, _, all) => !(h.src === "value" && !h.sure && h.valueUsd > 0 && all.some((g) => g !== h && g.sure && g.valueUsd > 0 && Math.abs(g.valueUsd / h.valueUsd - 1) < 0.002)));
  // A card cut at the edge of one screenshot (its name scrolled away) whose holding another one shows whole.
  const known = (u) => holdings.some((h) => {
    if (!Number.isFinite(h.shares)) return false;
    const usd = u.valueUsd ?? null, worth = h.px ? h.shares * h.px : null;
    if (Number.isFinite(u.shares) && Math.abs(u.shares - h.shares) < 1e-9) return !usd || !worth || Math.abs(usd / worth - 1) < 0.1;
    return !Number.isFinite(u.shares) && usd && worth && Math.abs(usd / worth - 1) < 0.03;
  });
  return Object.assign(holdings, { unknown: unknown.filter((u) => !known(u)) });
}

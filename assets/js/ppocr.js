// Text recognition with the PP-OCR models of PaddleOCR (Apache-2.0), run by ONNX Runtime: in the browser
// (onnxruntime-web, WebAssembly) and in the tests (onnxruntime-node). The image never leaves the device.
// 1. Detection (DB): a map of where text is, at about 960 pixels across; its connected parts are the boxes.
//    A photo held at a slant is straightened first (the slant of the boxes), then searched again.
// 2. Recognition (CTC): each box, 48 pixels high, read character by character. Every character comes with its
//    position, so each word gets its own box (the reading of a portfolio needs the columns).
// The models (assets/ocr/): PP-OCRv4 detection and PP-OCRv5 recognition, its classes cut to the characters of
// European languages, digits and money signs, the weights stored as 16-bit floats (scripts/ocr-models.md).
// Images are { w, h, data } with RGBA pixels: a canvas's ImageData, or a decoded file in the tests.

// ---------- Images ----------

// A part of an image, scaled (bilinear): { w, h, data }.
export function crop(img, x0, y0, x1, y1, scale = 1) {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(img.w, Math.ceil(x1)); y1 = Math.min(img.h, Math.ceil(y1));
  const w = Math.max(1, Math.round((x1 - x0) * scale)), h = Math.max(1, Math.round((y1 - y0) * scale));
  const out = new Uint8ClampedArray(w * h * 4);
  const s = img.data, W = img.w;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(img.h - 1, Math.max(0, y0 + (y + 0.5) / scale - 0.5)), ya = Math.floor(fy), yb = Math.min(img.h - 1, ya + 1), wy = fy - ya;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(img.w - 1, Math.max(0, x0 + (x + 0.5) / scale - 0.5)), xa = Math.floor(fx), xb = Math.min(img.w - 1, xa + 1), wx = fx - xa;
      const a = (ya * W + xa) * 4, b = (ya * W + xb) * 4, c = (yb * W + xa) * 4, d = (yb * W + xb) * 4, o = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) out[o + k] = (s[a + k] * (1 - wx) + s[b + k] * wx) * (1 - wy) + (s[c + k] * (1 - wx) + s[d + k] * wx) * wy;
    }
  }
  return { w, h, data: out };
}

// The image turned around its centre by `angle` (radians, clockwise on screen), same size, grey where the
// turned image does not reach.
export function rotate(img, angle) {
  const { w, h, data: s } = img;
  const out = new Uint8ClampedArray(w * h * 4);
  const cos = Math.cos(angle), sin = Math.sin(angle), cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy;
      const fx = cx + dx * cos + dy * sin, fy = cy - dx * sin + dy * cos;
      const o = (y * w + x) * 4;
      if (fx < 0 || fy < 0 || fx > w - 1 || fy > h - 1) { out[o] = out[o + 1] = out[o + 2] = 128; out[o + 3] = 255; continue; }
      const xa = Math.floor(fx), ya = Math.floor(fy), xb = Math.min(w - 1, xa + 1), yb = Math.min(h - 1, ya + 1), wx = fx - xa, wy = fy - ya;
      const a = (ya * w + xa) * 4, b = (ya * w + xb) * 4, c = (yb * w + xa) * 4, d = (yb * w + xb) * 4;
      for (let k = 0; k < 4; k++) out[o + k] = (s[a + k] * (1 - wx) + s[b + k] * wx) * (1 - wy) + (s[c + k] * (1 - wx) + s[d + k] * wx) * wy;
    }
  }
  return { w, h, data: out };
}

// ---------- Detection ----------

// RGBA pixels (w × h) -> the detector's input: BGR, normalised, sides multiples of 32, scaled by `scale`.
export function detInput(rgba, w, h, scale) {
  const W = Math.max(32, Math.round((w * scale) / 32) * 32), H = Math.max(32, Math.round((h * scale) / 32) * 32);
  const sx = w / W, sy = h / H;
  const out = new Float32Array(3 * W * H);
  const mean = [0.406, 0.456, 0.485], std = [0.225, 0.224, 0.229]; // B, G, R
  const plane = W * H;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, (y + 0.5) * sy - 0.5), y0 = Math.max(0, Math.floor(fy)), y1 = Math.min(h - 1, y0 + 1), wy = Math.max(0, fy - y0);
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, (x + 0.5) * sx - 0.5), x0 = Math.max(0, Math.floor(fx)), x1 = Math.min(w - 1, x0 + 1), wx = Math.max(0, fx - x0);
      const i00 = (y0 * w + x0) * 4, i01 = (y0 * w + x1) * 4, i10 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
      for (let c = 0; c < 3; c++) {
        const src = 2 - c; // B, G, R from R, G, B
        const v = (rgba[i00 + src] * (1 - wx) + rgba[i01 + src] * wx) * (1 - wy) + (rgba[i10 + src] * (1 - wx) + rgba[i11 + src] * wx) * wy;
        out[c * plane + y * W + x] = (v / 255 - mean[c]) / std[c];
      }
    }
  }
  return { data: out, W, H, sx, sy };
}

// Probability map (W × H) -> text boxes in image pixels: [{ x0, y0, x1, y1, score, angle, len }].
export function detBoxes(prob, W, H, sx, sy, { thresh = 0.3, boxThresh = 0.6, unclip = 1.5, minSize = 3 } = {}) {
  const lab = new Int32Array(W * H);
  const boxes = [];
  const stack = new Int32Array(W * H);
  let next = 0;
  for (let i = 0; i < W * H; i++) {
    if (lab[i] || prob[i] <= thresh) continue;
    next++;
    let sp = 0, n = 0, sum = 0, x0 = W, y0 = H, x1 = -1, y1 = -1, sx1 = 0, sy1 = 0, sxx = 0, syy = 0, sxy = 0;
    stack[sp++] = i; lab[i] = next;
    while (sp) {
      const j = stack[--sp];
      const x = j % W, y = (j - x) / W;
      n++; sum += prob[j]; sx1 += x; sy1 += y; sxx += x * x; syy += y * y; sxy += x * y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const k = yy * W + xx;
        if (!lab[k] && prob[k] > thresh) { lab[k] = next; stack[sp++] = k; }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (Math.min(bw, bh) < minSize) continue;
    const score = sum / n;
    if (score < boxThresh) continue;
    // Unclip: the detector finds a shrunk core of the text; grown back by area × ratio / perimeter.
    const d = (bw * bh * unclip) / (2 * (bw + bh));
    // The slant of the text (a photo of a screen): the main axis of the core, in image pixels.
    const mx = sx1 / n, my = sy1 / n;
    const cxx = (sxx / n - mx * mx) * sx * sx, cyy = (syy / n - my * my) * sy * sy, cxy = (sxy / n - mx * my) * sx * sy;
    const angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    boxes.push({
      x0: Math.max(0, (x0 - d) * sx), y0: Math.max(0, (y0 - d) * sy),
      x1: Math.min(W * sx, (x1 + 1 + d) * sx), y1: Math.min(H * sy, (y1 + 1 + d) * sy), score,
      angle, len: bw * sx,
    });
  }
  return boxes;
}

// The slant of a screenshot or photo from its text boxes, in radians (0 when there is too little to tell).
export function skewOf(boxes) {
  const xs = boxes.filter((b) => b.len > 2.5 * (b.y1 - b.y0) && Math.abs(b.angle) < 0.2).map((b) => ({ a: b.angle, w: b.len }));
  if (xs.length < 4) return 0;
  xs.sort((p, q) => p.a - q.a);
  const total = xs.reduce((s, x) => s + x.w, 0);
  let acc = 0;
  for (const x of xs) { acc += x.w; if (acc >= total / 2) return x.a; }
  return 0;
}

// ---------- Recognition ----------

// A box of the RGBA image -> recognition input (BGR, [-1, 1]), 48 high, the width keeping the aspect.
// W: the width of the batch it goes into (zero padding on the right).
export function recInput(rgba, w, h, box, { height = 48, maxW = 3200, W = 0, out = null, offset = 0 } = {}) {
  const bx0 = Math.max(0, box.x0), by0 = Math.max(0, box.y0), bx1 = Math.min(w, box.x1), by1 = Math.min(h, box.y1);
  const bw = Math.max(1, bx1 - bx0), bh = Math.max(1, by1 - by0);
  const rw = Math.min(maxW, Math.max(8, Math.ceil((height * bw) / bh)));
  W ||= Math.ceil(rw / 8) * 8;
  const plane = height * W;
  out ||= new Float32Array(3 * plane);
  const sx = bw / rw, sy = bh / height;
  for (let y = 0; y < height; y++) {
    const fy = by0 + (y + 0.5) * sy - 0.5, y0 = Math.max(0, Math.floor(fy)), y1 = Math.min(h - 1, y0 + 1), wy = Math.min(1, Math.max(0, fy - y0));
    for (let x = 0; x < Math.min(rw, W); x++) {
      const fx = bx0 + (x + 0.5) * sx - 0.5, x0 = Math.max(0, Math.floor(fx)), x1 = Math.min(w - 1, x0 + 1), wx = Math.min(1, Math.max(0, fx - x0));
      const i00 = (y0 * w + x0) * 4, i01 = (y0 * w + x1) * 4, i10 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
      for (let c = 0; c < 3; c++) {
        const src = 2 - c;
        const v = (rgba[i00 + src] * (1 - wx) + rgba[i01 + src] * wx) * (1 - wy) + (rgba[i10 + src] * (1 - wx) + rgba[i11 + src] * wx) * wy;
        out[offset + c * plane + y * W + x] = (v / 255 - 0.5) / 0.5;
      }
    }
  }
  return { data: out, W, H: height, rw, bx0, bw };
}

// CTC output [T × C] (from `at`) -> { text, conf, chars: [{ c, x, p }] }, each character's x in image pixels.
export function ctcDecode(out, T, C, dict, { W, rw, bx0, bw }, at = 0) {
  const chars = [];
  let prev = 0;
  const step = W / T; // input pixels per time step
  for (let t = 0; t < T; t++) {
    const row = at + t * C;
    let k = 0, p = out[row];
    for (let c = 1; c < C; c++) if (out[row + c] > p) { p = out[row + c]; k = c; }
    if (k && k !== prev) {
      const xin = (t + 0.5) * step;
      if (xin <= rw + step) chars.push({ c: k - 1 < dict.length ? dict[k - 1] : " ", x: bx0 + (Math.min(xin, rw) / rw) * bw, p });
    }
    prev = k;
  }
  const text = chars.map((c) => c.c).join("");
  const conf = chars.length ? chars.reduce((s, c) => s + c.p, 0) / chars.length : 0;
  return { text, conf, chars };
}

// A read box -> words [{ text, confidence, bbox }] (split at spaces, each word its own extent).
export function boxWords(box, rec) {
  const words = [];
  const cs = rec.chars;
  if (!cs.length) return words;
  const avg = cs.length > 1 ? (cs[cs.length - 1].x - cs[0].x) / (cs.length - 1) : (box.x1 - box.x0) / 2;
  let cur = [];
  // A word's extent: its characters and a little on each side, but not past half way to the next word.
  const flush = (next) => {
    if (!cur.length) return;
    const prev = words.length ? words[words.length - 1].lastX : null;
    let x0 = Math.max(box.x0, cur[0].x - avg * 0.6), x1 = Math.min(box.x1, cur[cur.length - 1].x + avg * 0.6);
    if (prev !== null) x0 = Math.max(x0, (prev + cur[0].x) / 2);
    if (next) x1 = Math.min(x1, (cur[cur.length - 1].x + next.x) / 2);
    words.push({ text: cur.map((c) => c.c).join(""), confidence: Math.round((cur.reduce((s, c) => s + c.p, 0) / cur.length) * 100), bbox: { x0, y0: box.y0, x1, y1: box.y1 }, lastX: cur[cur.length - 1].x });
    cur = [];
  };
  cs.forEach((c, i) => { if (c.c === " ") flush(cs.slice(i + 1).find((d) => d.c !== " ")); else cur.push(c); });
  flush();
  for (const w of words) delete w.lastX;
  return words;
}

// ---------- Reading ----------

// The tiles of an image h rows tall, searched one by one or several at once: about 800 rows of the detector
// each, neighbours overlapping by 128. A box belongs to the tile its middle is in, where it is whole.
export function tilesOf(h, scale, { tile = 800, overlap = 128 } = {}) {
  const ov = Math.round(overlap / scale), k = Math.max(1, Math.ceil((h * scale - overlap) / (tile - overlap)));
  if (k === 1) return [{ top: 0, bottom: h, lo: -Infinity, hi: Infinity }];
  const th = Math.ceil((h + (k - 1) * ov) / k);
  return Array.from({ length: k }, (_, i) => {
    const top = i * (th - ov), bottom = i === k - 1 ? h : Math.min(h, top + th);
    return { top, bottom, lo: i ? top + ov / 2 : -Infinity, hi: i === k - 1 ? Infinity : bottom - ov / 2 };
  });
}

// The boxes in groups of similar shape, read a group at a time (the padding of a group stays small).
export function batchesOf(img, boxes, size = 4) {
  const ratio = (b) => (Math.min(img.w, b.x1) - Math.max(0, b.x0)) / Math.max(1, Math.min(img.h, b.y1) - Math.max(0, b.y0));
  const sorted = boxes.map((b) => ({ b, r: ratio(b) })).sort((p, q) => p.r - q.r).map((x) => x.b);
  const out = [];
  for (let i = 0; i < sorted.length; i += size) out.push(sorted.slice(i, i + size));
  return out;
}

// One reading: the tiles searched, a slanted photo straightened (and searched again), the boxes read.
// run: where the models run, { load(img), detectTile(img, tile, scale, i), recognizeBatch(img, boxes, i),
// map(tasks, fn(task, i)) }: one engine (below), or several workers at once (ocr-import.js). The tiles and the
// groups are the same either way, so is the result.
export async function readWith(run, img, { width = 960, maxScale = 1.5, deskew = true, tile = 800, batch = 4, onProgress = () => {} } = {}) {
  const t0 = Date.now();
  const scale = Math.min(maxScale, width / img.w);
  const detect = async () => { await run.load(img); return (await run.map(tilesOf(img.h, scale, { tile }), (t, i) => run.detectTile(img, t, scale, i))).flat(); };
  let boxes = await detect();
  let skew = deskew ? skewOf(boxes) : 0;
  if (Math.abs(skew) > (0.5 * Math.PI) / 180) {
    img = rotate(img, -skew);
    boxes = await detect();
  } else skew = 0;
  const t1 = Date.now();
  let done = 0;
  const parts = await run.map(batchesOf(img, boxes, batch), async (b, i) => {
    const words = await run.recognizeBatch(img, b, i);
    onProgress(Math.min(1, (done += b.length) / boxes.length));
    return words;
  });
  return { words: parts.flat(), img, skew, ms: { det: t1 - t0, rec: Date.now() - t1, boxes: boxes.length } };
}

// ---------- Engine ----------

// ort: the ONNX Runtime module; models: { det, rec } (model bytes or paths), dict: the recognizer's characters.
export async function createEngine(ort, { det, rec, dict }, sessionOptions = {}) {
  const opts = { graphOptimizationLevel: "all", ...sessionOptions };
  const ds = await ort.InferenceSession.create(det, opts);
  const rs = await ort.InferenceSession.create(rec, opts);
  const run = async (s, data, dims) => {
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", data, dims) });
    return out[s.outputNames[0]];
  };

  // The text boxes of one tile (tilesOf), in image pixels.
  async function detectTile(img, t, scale) {
    const { w, data } = img;
    const inp = detInput(data.subarray(t.top * w * 4, t.bottom * w * 4), w, t.bottom - t.top, scale);
    const prob = (await run(ds, inp.data, [1, 3, inp.H, inp.W])).data;
    return detBoxes(prob, inp.W, inp.H, inp.sx, inp.sy).map((b) => ({ ...b, y0: b.y0 + t.top, y1: b.y1 + t.top }))
      .filter((b) => (b.y0 + b.y1) / 2 >= t.lo && (b.y0 + b.y1) / 2 < t.hi);
  }

  // A group of boxes (batchesOf) read -> words.
  async function recognizeBatch(img, boxes) {
    const { w, h, data } = img;
    const width = (b) => Math.min(3200, Math.max(8, Math.ceil((48 * Math.max(1, Math.min(w, b.x1) - Math.max(0, b.x0))) / Math.max(1, Math.min(h, b.y1) - Math.max(0, b.y0)))));
    const W = Math.ceil(Math.max(...boxes.map(width)) / 8) * 8, plane = 3 * 48 * W;
    const input = new Float32Array(plane * boxes.length);
    const metas = boxes.map((b, j) => recInput(data, w, h, b, { W, out: input, offset: j * plane }));
    const o = await run(rs, input, [boxes.length, 3, 48, W]);
    const [, T, C] = o.dims;
    return boxes.flatMap((b, j) => boxWords(b, ctcDecode(o.data, T, C, dict, metas[j], j * T * C)));
  }

  const steps = {
    load: async () => {},
    detectTile, recognizeBatch,
    map: async (tasks, fn) => { const out = []; for (const t of tasks) out.push(await fn(t, 0)); return out; },
  };
  let queue = Promise.resolve(); // one reading at a time
  return {
    // An image -> { words: [{ text, confidence, bbox }], img (straightened if it was held at a slant), skew }.
    // width: the detector's input width (a strip for a second look is searched larger).
    read(img, o) { const p = queue.then(() => readWith(steps, img, o)); queue = p.catch(() => {}); return p; },
    detectTile, recognizeBatch,
    release() { ds.release?.(); rs.release?.(); },
  };
}

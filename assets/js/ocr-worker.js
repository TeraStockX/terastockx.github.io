// A worker of the screenshot import (assets/js/ocr-import.js): one ONNX Runtime with the PP-OCR models.
// Several of them read the parts of a screenshot at once, on the phone's cores, and the page stays responsive.
import { createEngine } from "./ppocr.js";

let engine = null, img = null;
self.onmessage = async ({ data: m }) => {
  const reply = (out, transfer = []) => self.postMessage({ id: m.id, out }, transfer);
  try {
    if (m.type === "init") {
      const ort = await import(m.ort + "ort.wasm.min.mjs");
      ort.env.wasm.wasmPaths = m.ort;
      ort.env.wasm.numThreads = 1;
      engine = await createEngine(ort, m.models);
      reply(true);
    } else if (m.type === "load") { img = m.img; reply(true); }
    else if (m.type === "detect") reply(await engine.detectTile(img, m.tile, m.scale));
    else if (m.type === "recognize") reply(await engine.recognizeBatch(img, m.boxes));
    else if (m.type === "read") {
      const r = await engine.read(m.img, m.opts);
      reply({ words: r.words, skew: r.skew, ms: r.ms, img: r.skew ? r.img : null });
    }
  } catch (e) {
    self.postMessage({ id: m.id, error: String(e?.message || e) });
  }
};

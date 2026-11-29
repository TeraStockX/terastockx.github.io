// Compact lists for the site: column by column instead of row by row, repeated words (sectors, exchanges,
// industries, flags) as numbers into a dictionary, mostly empty columns as [index, value] pairs. The daily list
// of companies (data/list.json) and its prices (data/quotes.json) are written separately: the list changes once
// a day or when a company files, the prices every few minutes, so a visitor who comes back downloads the list
// again only when it changed. scripts/update-data.mjs writes them (toColumns), the site reads them (fromColumns).

const isNil = (v) => v === null || v === undefined;

// rows -> { count, dict, cols }. dictFields: fields with a few repeated values; listFields: arrays of such values;
// only: the fields to take (default: all but `skip`); round(field, value): how precisely a number is kept.
export function toColumns(rows, { dictFields = [], listFields = [], only = null, skip = [], round = null } = {}) {
  const keys = only || [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !skip.includes(k));
  const dict = {};
  for (const k of dictFields) if (keys.includes(k)) dict[k] = [...new Set(rows.map((r) => r[k]).filter((v) => !isNil(v)))].sort();
  for (const k of listFields) if (keys.includes(k)) dict[k] = [...new Set(rows.flatMap((r) => r[k] || []))].sort();
  const pos = Object.fromEntries(Object.entries(dict).map(([k, vs]) => [k, new Map(vs.map((v, i) => [v, i]))]));
  const cols = {};
  for (const k of keys) {
    const col = rows.map((r) => {
      let v = r[k];
      if (isNil(v)) return null;
      if (listFields.includes(k)) return v.map((x) => pos[k].get(x));
      if (dictFields.includes(k)) return pos[k].get(v);
      return round && typeof v === "number" ? round(k, v) : v;
    });
    const filled = col.reduce((s, v) => s + (isNil(v) ? 0 : 1), 0);
    if (!filled) continue;
    // Mostly empty: only the filled ones, with their position.
    cols[k] = filled * 4 <= rows.length ? { sparse: col.flatMap((v, i) => (isNil(v) ? [] : [[i, v]])) } : col;
  }
  return { count: rows.length, dict, cols };
}

// { count, dict, cols } -> rows. into: rows to add the fields to (the prices to the companies of the list).
export function fromColumns({ count, dict = {}, cols }, into = null) {
  const rows = into || Array.from({ length: count }, () => ({}));
  for (const [k, col] of Object.entries(cols)) {
    const d = dict[k];
    const dec = d ? (v) => (Array.isArray(v) ? v.map((i) => d[i]) : d[v]) : null;
    if (Array.isArray(col)) {
      for (let i = 0; i < col.length; i++) { const v = col[i]; if (!isNil(v) && rows[i]) rows[i][k] = dec ? dec(v) : v; }
    } else for (const [i, v] of col.sparse || []) if (rows[i]) rows[i][k] = dec ? dec(v) : v;
  }
  return rows;
}

// The fields of the company list that change with the price (data/quotes.json).
export const LIVE_FIELDS = ["px", "dc", "mc", "pe", "dy", "dd", "r1y", "xc", "xs", "xp"];
// Prices to the cent (to four significant digits under a dollar), market values and fund sizes to four
// significant digits, returns to a tenth of a per cent.
export function roundLive(k, v) {
  if (k === "mc" || k === "aum") return Number(v.toPrecision(4));
  if (k === "px" || k === "xp") return Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : Number(v.toPrecision(4));
  if (k === "dd" || k === "r1y") return Math.round(v * 1000) / 1000;
  return v;
}

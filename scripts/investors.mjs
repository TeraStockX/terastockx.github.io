// Well-known investors' holdings from their quarterly 13F reports to the SEC: which of them hold a company, how much
// of their portfolio it is, and what they bought and sold in the quarter (data/investors.json).
// - A 13F report lists a manager's US-listed shares at the end of a quarter, filed within 45 days after it. Only
//   long positions in shares are counted (options and bonds are left out).
// - The securities are named by CUSIP; the ticker comes from the SEC's fails-to-deliver lists (CUSIP, symbol), else
//   from the issuer's name when only one listed company has that name.

export const INVESTORS = [
  { id: "berkshire", cik: 1067983, name: "Berkshire Hathaway", person: "Warren Buffett", match: /berkshire/i },
  { id: "pershing", cik: 1336528, name: "Pershing Square", person: "Bill Ackman", match: /pershing/i },
  { id: "bridgewater", cik: 1350694, name: "Bridgewater Associates", person: "Ray Dalio", match: /bridgewater/i },
  { id: "appaloosa", cik: 1656456, name: "Appaloosa", person: "David Tepper", match: /appaloosa/i },
  { id: "duquesne", cik: 1536411, name: "Duquesne Family Office", person: "Stanley Druckenmiller", match: /duquesne/i },
  { id: "baupost", cik: 1061768, name: "Baupost Group", person: "Seth Klarman", match: /baupost/i },
  { id: "himalaya", cik: 1709323, name: "Himalaya Capital", person: "Li Lu", match: /himalaya/i },
  { id: "greenlight", cik: 1079114, name: "Greenlight Capital", person: "David Einhorn", match: /greenlight/i },
  { id: "thirdpoint", cik: 1040273, name: "Third Point", person: "Dan Loeb", match: /third point/i },
  { id: "soros", cik: 1029160, name: "Soros Fund Management", person: "George Soros", match: /soros/i },
  { id: "ark", cik: 1697748, name: "ARK Invest", person: "Cathie Wood", match: /ark invest/i },
  { id: "icahn", cik: 921669, name: "Icahn Enterprises", person: "Carl Icahn", match: /icahn/i },
  { id: "gates", cik: 1166559, name: "Gates Foundation Trust", person: "Gates Foundation", match: /gates/i },
  { id: "markel", cik: 1096343, name: "Markel Group", person: "Tom Gayner", match: /markel/i },
  { id: "fairfax", cik: 915191, name: "Fairfax Financial", person: "Prem Watsa", match: /fairfax/i },
];

const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const decode = (s) => String(s ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").trim();

// The rows of a 13F information table (XML, with or without a namespace prefix).
export function parseInfoTable(xml) {
  const rows = [];
  for (const m of String(xml || "").matchAll(/<(?:[\w-]+:)?infoTable\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?infoTable>/gi)) {
    const b = m[1];
    const f = (tag) => { const x = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([^<]*)<`, "i").exec(b); return x ? decode(x[1]) : null; };
    rows.push({
      name: f("nameOfIssuer") || "",
      cls: f("titleOfClass") || "",
      cusip: (f("cusip") || "").toUpperCase(),
      value: Number(f("value")),
      shares: Number(f("sshPrnamt")),
      type: (f("sshPrnamtType") || "").toUpperCase(),
      putCall: f("putCall") || null,
    });
  }
  return rows;
}

// A CUSIP has 9 characters; some filers leave out the leading zeros (from a spreadsheet), others write it with spaces.
const cusipOf = (s) => { const c = String(s || "").replace(/[^0-9A-Z]/gi, "").toUpperCase(); const p = c.length >= 6 && c.length < 9 && /^\d/.test(c) ? c.padStart(9, "0") : c; return /^[0-9A-Z]{9}$/.test(p) ? p : null; };

// Long positions in shares, one per CUSIP (a manager can report one security on several rows): { cusip -> { name,
// cls, shares, value } } and the total value.
export function positionsOf(rows) {
  const by = new Map();
  for (const r of rows) {
    const cusip = cusipOf(r.cusip);
    if (r.putCall || r.type !== "SH" || !cusip || !(r.shares > 0) || !isNum(r.value)) continue;
    const p = by.get(cusip) || { name: r.name, cls: r.cls, shares: 0, value: 0 };
    p.shares += r.shares;
    p.value += r.value;
    by.set(cusip, p);
  }
  const total = [...by.values()].reduce((s, p) => s + p.value, 0);
  return { by, total };
}

// A share count that changed by a whole factor (2, 3, … or 1/2, 1/3, …) is taken as a stock split, not a trade.
const isSplit = (r) => [2, 3, 4, 5, 8, 10, 15, 20, 25, 50].some((n) => Math.abs(r / n - 1) < 0.01 || Math.abs(r * n - 1) < 0.01);
// What happened to a position from one quarter to the next: "new", "sold", "add" or "cut" (5% or more), "same".
export function changeOf(now, before) {
  if (now && !before) return { kind: "new" };
  if (!now && before) return { kind: "sold" };
  const r = now.shares / before.shares;
  if (isSplit(r)) return { kind: "same" };
  if (r >= 1.05) return { kind: "add", pct: r - 1 };
  if (r <= 0.95) return { kind: "cut", pct: r - 1 };
  return { kind: "same" };
}

// CUSIP -> symbol from the SEC's fails-to-deliver lists ("SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY (FAILS)|DESCRIPTION|PRICE").
export function cusipsFromFails(text, into = new Map()) {
  for (const line of String(text || "").split(/\r?\n/)) {
    const c = line.split("|");
    if (c.length < 5 || !/^[0-9A-Z]{9}$/.test(c[1]?.trim() || "")) continue;
    const sym = c[2].trim().toUpperCase();
    if (sym) into.set(c[1].trim(), sym);
  }
  return into;
}

// The fails-to-deliver files of the last months, the newest first ("cnsfails202611b": the second half of November
// 2026); a half-month's file comes out a few weeks after it.
export function failsNames(now = new Date(), months = 4) {
  const out = [];
  let y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
  for (let i = 0; i < months; i++) {
    const ym = `${y}${String(m).padStart(2, "0")}`;
    out.push(`cnsfails${ym}b`, `cnsfails${ym}a`);
    if (--m === 0) { m = 12; y--; }
  }
  return out;
}

// A company's name in a simple form, for matching an issuer's name ("APPLE INC" and "Apple Inc." agree).
export const plainName = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/\b(the|corp|corporation|inc|incorporated|co|company|holdings?|group|ltd|limited|plc|llc|lp|l p|nv|n v|sa|ag|se|new|del|com|cl [a-z]|class [a-z])\b\.?/g, " ").replace(/[^a-z0-9]/g, "");

// The ticker of a CUSIP: from the fails-to-deliver symbol (dots and slashes left out), else the only listed company
// with the issuer's name. companies: [{ t, n }].
export function tickerResolver(companies, cusipSymbols) {
  const byKey = new Map(), byName = new Map();
  for (const c of companies) {
    byKey.set(c.t.replace(/[^A-Z0-9]/gi, "").toUpperCase(), c.t);
    // A name of two different companies (share classes too) does not tell which one is meant.
    const k = plainName(c.n);
    if (k) byName.set(k, byName.has(k) && byName.get(k) !== c.t ? null : c.t);
  }
  return (cusip, name) => {
    const sym = cusipSymbols.get(cusip);
    if (sym) { const t = byKey.get(sym.replace(/[^A-Z0-9]/g, "")); if (t) return t; }
    return byName.get(plainName(name)) || null;
  };
}

// One investor's quarter against the one before: the positions by ticker, with their weight in the portfolio and what
// changed. Returns { total, count, positions: [{ t, weight, value, shares, kind, pct }] } (sold ones with their
// weight before), the largest first.
export function compareQuarters(now, before, tickerOf) {
  const byT = (pos) => {
    const m = new Map();
    for (const [cusip, p] of pos.by) {
      const t = tickerOf(cusip, p.name);
      if (!t) continue;
      const x = m.get(t) || { shares: 0, value: 0 };
      x.shares += p.shares;
      x.value += p.value;
      m.set(t, x);
    }
    return m;
  };
  const a = byT(now), b = before ? byT(before) : null;
  const out = [];
  for (const [t, p] of a) out.push({ t, weight: now.total > 0 ? p.value / now.total : 0, value: p.value, shares: p.shares, ...(b ? changeOf(p, b.get(t)) : { kind: "same" }) });
  if (b) for (const [t, p] of b) if (!a.has(t)) out.push({ t, weight: before.total > 0 ? p.value / before.total : 0, value: 0, shares: 0, kind: "sold" });
  out.sort((x, y) => y.weight - x.weight);
  return { total: now.total, count: a.size, positions: out };
}

// The last day of the quarter before a day ("2026-11-14" -> "2026-09-30").
export const quarterBefore = (day) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "")) return null;
  const y = Number(day.slice(0, 4)), q = Math.floor((Number(day.slice(5, 7)) - 1) / 3);
  return new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10);
};

// The latest two 13F-HR reports of a manager from its EDGAR filing list (data.sec.gov submissions), newest first:
// [{ accession, filed, period }]. Amendments are left out; one report per quarter (the latest filed).
export function latestReports(sub, n = 2) {
  const r = sub?.filings?.recent;
  if (!r?.form) return [];
  const out = [], periods = new Set();
  for (let i = 0; i < r.form.length; i++) {
    if (r.form[i] !== "13F-HR") continue;
    // The quarter reported; when the list leaves it out, the quarter before the filing (filed within 45 days).
    const period = r.reportDate?.[i] || quarterBefore(r.filingDate?.[i]);
    if (!period || periods.has(period)) continue;
    periods.add(period);
    out.push({ accession: r.accessionNumber[i], filed: r.filingDate[i], period });
  }
  return out.sort((x, y) => (x.period < y.period ? 1 : -1)).slice(0, n);
}

// The information table of a 13F filing: the XML document of the filing that is not the cover page.
export function infoTableName(index) {
  const items = (index?.directory?.item || []).filter((x) => /\.xml$/i.test(x.name) && !/^primary_doc\.xml$/i.test(x.name));
  if (!items.length) return null;
  return (items.find((x) => /info/i.test(x.name)) || items.sort((x, y) => Number(y.size || 0) - Number(x.size || 0))[0]).name;
}

// data/investors.json: the investors (id, name, person, period, filed, total, count) and, per ticker, who holds it:
// by[t] = [[investor index, weight, kind, pct]] (pct: the change of the share count for "add" and "cut").
export function buildInvestors(results, { now = new Date() } = {}) {
  const investors = [], by = {}, from = currentFrom(results);
  for (const r of results) {
    if (!r?.compare || r.period < from) continue;
    const i = investors.length;
    const pos = r.compare.positions;
    investors.push({
      id: r.id, name: r.name, person: r.person, period: r.period, filed: r.filed, total: Math.round(r.compare.total), count: r.compare.count,
      top: pos.filter((p) => p.kind !== "sold").slice(0, 5).map((p) => [p.t, round4(p.weight)]),
      buys: pos.filter((p) => p.kind === "new" || p.kind === "add").slice(0, 5).map((p) => [p.t, p.kind, round4(p.weight), p.pct != null ? round4(p.pct) : null]),
      sells: pos.filter((p) => p.kind === "sold" || p.kind === "cut").slice(0, 5).map((p) => [p.t, p.kind, round4(p.weight), p.pct != null ? round4(p.pct) : null]),
    });
    for (const p of pos) (by[p.t] ||= []).push([i, round4(p.weight), p.kind, p.pct != null ? round4(p.pct) : null]);
  }
  for (const t of Object.keys(by)) by[t].sort((x, y) => y[1] - x[1]);
  return { generated: now.toISOString(), investors, by };
}
const round4 = (x) => Math.round(x * 10000) / 10000;

// The oldest quarter still shown: the one before the newest report. A manager whose newest report is older stopped
// filing, or files under another name, and its holdings would read as current.
export const currentFrom = (results) => quarterBefore(results.filter((r) => r?.compare).map((r) => r.period).sort().at(-1)) || "";

// The 13F filings of a manager after a day, newest first ("13F-NT 2026-11-14"): an amendment, or a notice that
// another manager reports its holdings.
export function filedAfter(sub, day, n = 3) {
  const r = sub?.filings?.recent;
  if (!r?.form) return [];
  return r.form.map((f, i) => [f, r.filingDate?.[i]]).filter(([f, d]) => /^13F/.test(f) && d > day).slice(0, n).map(([f, d]) => `${f} ${d}`);
}

// Downloads the reports and builds data/investors.json. get(url, type): the caller's fetch (null on 404);
// companies: [{ t, n }]; fails: texts of fails-to-deliver lists. Returns null when no report could be read.
export async function investorHoldings({ get, companies, fails = [], log = console.log }) {
  const cusips = new Map();
  for (const f of fails) cusipsFromFails(f, cusips);
  const tickerOf = tickerResolver(companies, cusips);
  const results = [];
  for (const inv of INVESTORS) {
    try {
      const sub = await get(`https://data.sec.gov/submissions/CIK${String(inv.cik).padStart(10, "0")}.json`, "json");
      if (!sub || !inv.match.test(sub.name || "")) { log(`  13F ${inv.id}: not found (${sub?.name || "no filing list"})`); continue; }
      const reports = latestReports(sub, 2);
      if (!reports.length) { log(`  13F ${inv.id}: no 13F-HR report`); continue; }
      const tables = [];
      for (const rep of reports) {
        const dir = `https://www.sec.gov/Archives/edgar/data/${inv.cik}/${rep.accession.replace(/-/g, "")}`;
        const name = infoTableName(await get(`${dir}/index.json`, "json"));
        const xml = name ? await get(`${dir}/${name}`, "text") : null;
        tables.push(xml ? positionsOf(parseInfoTable(xml)) : null);
      }
      if (!tables[0]?.by.size) { log(`  13F ${inv.id}: information table not read`); continue; }
      const compare = compareQuarters(tables[0], tables[1], tickerOf);
      const unmatched = [...tables[0].by].filter(([c, p]) => !tickerOf(c, p.name)).reduce((s, [, p]) => s + p.value, 0);
      const later = filedAfter(sub, reports[0].filed);
      log(`  13F ${inv.id}: ${reports[0].period}, ${compare.count} holdings matched (${Math.round((1 - unmatched / tables[0].total) * 100)}% of the value)${later.length ? `; filed later: ${later.join(", ")}` : ""}`);
      results.push({ ...inv, period: reports[0].period, filed: reports[0].filed, compare });
    } catch (e) {
      log(`  13F ${inv.id}: ${e.message}`);
    }
  }
  const from = currentFrom(results);
  for (const r of results) if (r.period < from) log(`  13F ${r.id}: left out, its newest report (${r.period}) is older than ${from}`);
  return results.length ? buildInvestors(results) : null;
}

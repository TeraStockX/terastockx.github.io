// Fresh insider purchases, read from the Form 4 filings themselves (EDGAR's daily index), for the weeks the SEC's
// quarterly data sets (scripts/insider.mjs) do not cover yet: a quarter's set comes out a few weeks after it ends.
// - Only open-market purchases (transaction code P) of at least 10,000 USD by the company's officers and directors:
//   shares they bought with their own money. Sales are far more frequent (plans, taxes) and stay with the
//   quarterly data.
// - data/insider-buys.json keeps the purchases filed after the newest data set (at most MAX_DAYS back) and the
//   filing days already read; every run reads the days not read yet, the newest first, within a time budget.

import { addDays, isFilingDay, nyDate } from "./us-calendar.mjs";

export const MIN_VALUE = 10000;
export const MAX_DAYS = 120;

const decode = (s) => String(s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const block = (s, tag) => { const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(s || ""); return m ? m[1] : null; };
// A field's text: "<transactionCode>P</transactionCode>" or "<transactionShares><value>100</value>…</transactionShares>".
const field = (s, tag) => { const b = block(s, tag); if (b == null) return null; const v = block(b, "value"); return decode(v ?? b.replace(/<[^>]*>/g, " ")); };
const number = (s) => { const x = Number(String(s ?? "").replace(/[,$\s]/g, "")); return s != null && s !== "" && Number.isFinite(x) ? x : null; };

// The daily master index's file of a day ("2026-12-16" -> .../daily-index/2026/QTR4/master.20261216.idx).
export const masterIndexUrl = (day) => `https://www.sec.gov/Archives/edgar/daily-index/${day.slice(0, 4)}/QTR${Math.ceil(Number(day.slice(5, 7)) / 3)}/master.${day.replace(/-/g, "")}.idx`;

// The Form 4 filings of a master index ("CIK|Company Name|Form Type|Date Filed|Filename"), once each: a filing is
// listed under the company and under every reporting person. [{ accession, path, ciks: Set }]
export function form4Filings(text) {
  const by = new Map();
  for (const line of String(text || "").split(/\r?\n/)) {
    const c = line.split("|");
    if (c.length !== 5 || c[2].trim() !== "4") continue;
    const path = c[4].trim(), m = /^edgar\/data\/\d+\/(\d{10}-\d{2}-\d{6})\.txt$/.exec(path);
    if (!m) continue;
    const f = by.get(m[1]) || { accession: m[1], path, ciks: new Set() };
    f.ciks.add(Number(c[0]));
    by.set(m[1], f);
  }
  return [...by.values()];
}

// The reporting person's role: "ceo", "cfo", "officer", "director", "owner10" (10% owner) or "other".
export function roleOf({ director, officer, owner10, title = "" }) {
  if (officer) {
    if (/chief executive|\bc\.?e\.?o\b/i.test(title)) return "ceo";
    if (/chief financial|\bc\.?f\.?o\b/i.test(title)) return "cfo";
    return "officer";
  }
  if (director) return "director";
  if (owner10) return "owner10";
  return "other";
}

// The open-market purchases of a Form 4 (the filing's text, with its XML ownership document): one row per day,
// several rows of one day (at different prices) added up. { cik, symbol, rows: [{ d, n, r, ti, sh, px, v }] }
export function form4Purchases(text) {
  const doc = block(text, "ownershipDocument");
  if (!doc || field(doc, "documentType") !== "4") return null;
  const issuer = block(doc, "issuer") || "";
  const owner = block(doc, "reportingOwner") || "";
  const rel = block(owner, "reportingOwnerRelationship") || "";
  const yes = (tag) => /^(1|true)$/i.test(field(rel, tag) || "");
  const title = field(rel, "officerTitle") || "";
  const r = roleOf({ director: yes("isDirector"), officer: yes("isOfficer"), owner10: yes("isTenPercentOwner"), title });
  const byDay = new Map();
  for (const m of doc.matchAll(/<nonDerivativeTransaction\b[^>]*>([\s\S]*?)<\/nonDerivativeTransaction>/gi)) {
    const b = m[1];
    if ((field(b, "transactionCode") || "").toUpperCase() !== "P") continue;
    if ((field(b, "transactionAcquiredDisposedCode") || "A").toUpperCase() !== "A") continue;
    const sh = number(field(b, "transactionShares")), px = number(field(b, "transactionPricePerShare"));
    const d = (field(b, "transactionDate") || "").slice(0, 10);
    if (!(sh > 0) || !(px > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const x = byDay.get(d) || { sh: 0, v: 0 };
    x.sh += sh;
    x.v += sh * px;
    byDay.set(d, x);
  }
  const rows = [...byDay].map(([d, x]) => ({ d, n: field(owner, "rptOwnerName") || "", r, ti: title || undefined, sh: Math.round(x.sh), px: +(x.v / x.sh).toFixed(4), v: Math.round(x.v) }));
  return { cik: number(field(issuer, "issuerCik")), symbol: (field(issuer, "issuerTradingSymbol") || "").toUpperCase(), rows };
}

// The filing days to read: after the newest data set (`since`) and at most MAX_DAYS back, up to the day before
// today (New York time: a day's index is complete after its evening), not read yet; the newest first.
export function daysToRead(state, now = new Date()) {
  const last = addDays(nyDate(now), -1), done = new Set(state?.days || []);
  const first = [state?.since ? addDays(state.since, 1) : addDays(last, -45), addDays(last, -MAX_DAYS)].sort().at(-1);
  const out = [];
  for (let d = last; d >= first; d = addDays(d, -1)) if (isFilingDay(d) && !done.has(d)) out.push(d);
  return out;
}

// The state after a run: the purchases and days kept (filed after `since`, at most MAX_DAYS back), the newest
// first. fresh: { buys: [{ a, f, … }], days: [the days read] }.
export function mergeBuys(old, fresh, { since = old?.since ?? null, now = new Date() } = {}) {
  const from = [since ? addDays(since, 1) : "", addDays(nyDate(now), -MAX_DAYS)].sort().at(-1);
  const seen = new Set(), buys = [];
  for (const b of [...(fresh?.buys || []), ...(old?.buys || [])]) {
    const key = `${b.a}|${b.d}`;
    if (b.f < from || seen.has(key)) continue;
    seen.add(key);
    buys.push(b);
  }
  buys.sort((x, y) => (x.f !== y.f ? (x.f < y.f ? 1 : -1) : y.v - x.v));
  const days = [...new Set([...(fresh?.days || []), ...(old?.days || [])])].filter((d) => d >= from).sort().reverse();
  return { generated: now.toISOString(), since, days, buys };
}

// Purchases that cannot be right are left out: a price far above the stock's own (a slip in the filing, such as a
// missing decimal point, or a price in another currency: SCHMID's CFO "1,731,429" dollars a share for about 1.73,
// a 103.9 billion purchase), and a trade date more than a year before the filing (the same filing's "2006").
// price(ticker): the stock's latest price in dollars, null when not known.
export const MAX_PRICE_RATIO = 10;
export function plausibleBuys(buys, price) {
  return buys.filter((b) => {
    const p = price(b.t);
    if (Number.isFinite(p) && p > 0 && b.px > p * MAX_PRICE_RATIO) return false;
    return !(b.d && b.f && b.d < addDays(b.f, -366));
  });
}

// Reads the days' Form 4 filings: { buys, days } for mergeBuys. get(url, "text"): the caller's fetch (null on 404);
// known: Map(issuer CIK -> [tickers]) of the companies on the site (other issuers' filings are not read).
export async function readPurchases({ get, days, known, budgetMs = 10 * 60000, rps = 8, workers = 4, log = console.log }) {
  const start = Date.now(), buys = [], done = [];
  let next = 0;
  const slot = async () => { const now = Date.now(), wait = Math.max(0, next - now); next = Math.max(now, next) + 1000 / rps; if (wait) await new Promise((r) => setTimeout(r, wait)); };
  for (const day of days) {
    if (Date.now() - start > budgetMs) break;
    await slot();
    const idx = await get(masterIndexUrl(day), "text").catch((e) => { log(`  insider purchases ${day}: ${e.message}`); return undefined; });
    if (idx === undefined) continue;
    if (idx === null) { done.push(day); continue; } // no index: EDGAR was closed that day
    const filings = form4Filings(idx).filter((f) => [...f.ciks].some((c) => known.has(c)));
    let i = 0, read = 0, failed = 0, stopped = false;
    const found = [];
    await Promise.all(Array.from({ length: Math.min(workers, filings.length) }, async () => {
      while (i < filings.length) {
        if (Date.now() - start > budgetMs * 1.5) { stopped = true; return; }
        const f = filings[i++];
        await slot();
        const text = await get(`https://www.sec.gov/Archives/${f.path}`, "text").catch(() => null);
        if (!text) { failed++; continue; }
        read++;
        const p = form4Purchases(text);
        if (!p?.rows.length || !known.has(p.cik)) continue;
        const tickers = known.get(p.cik);
        const t = tickers.includes(p.symbol) ? p.symbol : tickers[0];
        for (const r of p.rows) if (r.v >= MIN_VALUE && ["ceo", "cfo", "officer", "director"].includes(r.r)) found.push({ a: f.accession, f: day, t, ...r });
      }
    }));
    buys.push(...found);
    // A day is done when (nearly) all its filings were read; otherwise the next run reads it again.
    if (!stopped && failed <= Math.max(2, filings.length * 0.02)) done.push(day);
    log(`  insider purchases ${day}: ${read}/${filings.length} Form 4 read, ${found.length} purchases${stopped ? " (time budget reached)" : failed ? `, ${failed} not read` : ""}`);
    if (stopped) break;
  }
  return { buys, days: done };
}

// The purchases of one company filed after `after` (its quarterly data's last day), for its file:
// [{ date, filed, name, role, title, code: "P", shares, price, value }], the newest first.
export function freshFor(buys, ticker, after = "") {
  return buys.filter((b) => b.t === ticker && b.f > after)
    .map((b) => ({ date: b.d, filed: b.f, name: b.n, role: b.r, title: b.ti, code: "P", shares: b.sh, price: b.px, value: b.v }))
    .sort((x, y) => (x.date !== y.date ? (x.date < y.date ? 1 : -1) : y.value - x.value)).slice(0, 12);
}

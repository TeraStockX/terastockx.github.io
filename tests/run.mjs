// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseCompanyFacts, normalizeShares, splitEvidence, mergeCompanyFacts } from "../scripts/sec-parse.mjs";
import { predecessorCik, PREDECESSORS, nameKey } from "../scripts/successors.mjs";
import { sectorFromSic, profileFor } from "../scripts/sectors.mjs";
import { analyze, scale, DIMENSIONS, METRIC_FORMAT, PROFILES, FLAG_IDS, marketStats } from "../assets/js/scoring.js";
import { loadAllLangs } from "../assets/js/i18n/index.js";
import { EVENT_SEVERITY, majorEvents } from "../scripts/events.mjs";
import { parseNasdaqListed, parseOtherListed, cleanName } from "../scripts/listings.mjs";
import { aggregateQuarter, finalize, isoDate, recentQuarters } from "../scripts/insider.mjs";
import { reportingCurrency } from "../scripts/sec-parse.mjs";
import { computeBenchmarks, scoreHistory } from "../assets/js/scoring.js";
const LANGS = await loadAllLangs();

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const fixture = () => parseCompanyFacts(load("./fixtures/companyfacts-mini.json"));

test("scale: linear, clamped, inverted", () => {
  assert.equal(scale(0.15, 0, 0.30), 50);
  assert.equal(scale(-1, 0, 0.30), 0);
  assert.equal(scale(5, 0, 0.30), 100);
  assert.equal(scale(0.3, 2.5, 0.3), 100);
  assert.equal(scale(null, 0, 1), null);
});

test("SEC parser: annual periods only, restatement wins, tags merged", () => {
  const { annual } = fixture();
  assert.deepEqual(annual.map((y) => y.year), [2022, 2023]);
  const [y22, y23] = annual;
  assert.equal(y22.revenue, 1000);      // quarterly 300 ignored
  assert.equal(y23.revenue, 1150);      // 10-K/A overrides
  assert.equal(y22.grossProfit, 400);
  assert.equal(y23.netIncome, -50);
  assert.equal(y23.freeCashFlow, 120);
  assert.equal(y23.epsDiluted, -0.5);
  assert.equal(y23.totalAssets, 5200);  // 1-day offset accepted
  assert.equal(y23.totalDebt, 1000);
  assert.equal(y22.equity, null);
});

test("SEC parser: TTM = FY + YTD − prior YTD, latest balance and shares", () => {
  const p = fixture();
  assert.equal(p.ttm.periodEnd, "2024-06-30");
  assert.equal(p.ttm.revenue, 1150 + 600 - 500);
  assert.equal(p.latestBalance.totalAssets, 5600);
  assert.equal(p.sharesOutstanding, 300);
});

test("Analysis: loss-maker gets flag and zero EPS growth", () => {
  const p = fixture();
  const a = analyze({ ticker: "TST", annual: p.annual, ttm: p.ttm, latestBalance: p.latestBalance });
  assert.ok(a.ok);
  assert.ok(a.flags.some((f) => f.id === "lossLastYear"));
  assert.equal(a.parts.growth1y.find((x) => x.key === "epsYoY").score, 0);
  assert.equal(a.valuationBasis, "ttm");
});

test("Analysis: empty data does not throw", () => {
  assert.equal(analyze({ annual: [] }).ok, false);
});

test("Market stats from monthly prices", () => {
  const data = Array.from({ length: 61 }, (_, i) => [`m${i}`, 100 * 1.01 ** i]);
  const s = marketStats({ data });
  assert.ok(Math.abs(s.priceReturn1y - (1.01 ** 12 - 1)) < 1e-9);
  assert.ok(s.volatility < 1e-9);
  assert.equal(s.maxDrawdown, 0);
});

test("Sectors and profiles from SIC", () => {
  assert.equal(sectorFromSic(3571), "technology");
  assert.equal(sectorFromSic(2834), "healthcare");
  assert.equal(sectorFromSic(6022), "financials");
  assert.equal(profileFor(6022, "financials"), "financial");
  assert.equal(profileFor(6798, "realEstate"), "realEstate");
  assert.equal(profileFor(7372, "technology"), "general");
});

test("Every data file matches the template and scores are within 0–100", () => {
  const dir = new URL("../data/companies/", import.meta.url);
  let files = [];
  try { files = readdirSync(dir); } catch { return; } // data is loaded from the data branch in CI
  for (const f of files) {
    const c = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    assert.ok(c.ticker && c.name, f);
    const a = analyze(c);
    if (!a.ok) continue;
    for (const d of [...DIMENSIONS, "overall"]) {
      const s = a.scores[d];
      assert.ok(s === null || (s >= 0 && s <= 100), `${f} ${d}=${s}`);
    }
  }
});

test("Every language has every key used by the engine", () => {
  const metricKeys = new Set(Object.values(PROFILES).flatMap((p) => Object.values(p).flat().map((x) => x.key)));
  for (const [code, d] of Object.entries(LANGS)) {
    for (const k of [...metricKeys, ...Object.keys(METRIC_FORMAT)]) assert.ok(d.metrics[k], `${code}: metrics.${k}`);
    for (const k of FLAG_IDS) assert.ok(d.flags[k], `${code}: flags.${k}`);
    for (const k of DIMENSIONS) assert.ok(d.dims[k]?.name && d.dims[k]?.summary, `${code}: dims.${k}`);
    for (const k of Object.keys(LANGS.en.ui)) assert.ok(d.ui[k], `${code}: ui.${k}`);
    for (const k of Object.keys(LANGS.en.raw)) assert.ok(d.raw[k], `${code}: raw.${k}`);
    for (const k of Object.keys(LANGS.en.method)) assert.ok(d.method[k], `${code}: method.${k}`);
    for (const k of Object.keys(LANGS.en.sectors)) assert.ok(d.sectors[k], `${code}: sectors.${k}`);
    for (const k of Object.keys(EVENT_SEVERITY)) assert.ok(d.events[k], `${code}: events.${k}`);
  }
});

test("Every language: every English text, same {placeholders}, ◐ kept", () => {
  const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  const walk = (src, d, path, code) => {
    if (typeof src === "string") {
      assert.equal(typeof d, "string", `${code}: ${path} missing`);
      if (src) assert.ok(d.trim(), `${code}: ${path} empty`);
      assert.equal(ph(d), ph(src), `${code}: ${path} placeholders`);
      if (src.includes("◐")) assert.ok(d.includes("◐"), `${code}: ${path} ◐`);
      return;
    }
    if (src && typeof src === "object") for (const k of Object.keys(src)) if (!(path === "" && k === "meta")) walk(src[k], d?.[k], path ? `${path}.${k}` : k, code);
  };
  for (const [code, d] of Object.entries(LANGS)) if (code !== "en") walk(LANGS.en, d, "", code);
});

test("8-K events: only significant items, last 12 months, flags raised", () => {
  const sub = { cik: "0000000001", filings: { recent: {
    form: ["8-K", "8-K", "8-K", "10-Q", "8-K"],
    filingDate: ["2026-09-01", "2026-08-01", "2026-07-01", "2026-06-01", "2024-01-01"],
    items: ["2.02,9.01", "4.02", "5.02,1.01", "", "1.03"],
    accessionNumber: ["0001-26-1", "0001-26-2", "0001-26-3", "0001-26-4", "0001-24-5"],
    primaryDocument: ["a.htm", "b.htm", "c.htm", "d.htm", "e.htm"],
  } } };
  const ev = majorEvents(sub, { now: new Date("2026-10-01") });
  assert.deepEqual(ev.map((e) => e.items), [["4.02"], ["1.01"]]);
  assert.equal(ev[0].url, "https://www.sec.gov/Archives/edgar/data/1/0001262/b.htm");
  const p = fixture();
  const a = analyze({ annual: p.annual, events: ev }, { now: new Date("2026-10-01") });
  assert.ok(a.flags.some((f) => f.id === "restatement" && f.level === "critical"));
});

const sh = (start, end, val, filed) => ({ start, end, val, filed, form: "10-K" });

test("Split dates come from re-reported periods", () => {
  const facts = { "us-gaap": {
    WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [
      sh("2019-01-01", "2019-12-31", 177e6, "2020-02-13"), sh("2019-01-01", "2019-12-31", 887e6, "2021-02-08"),
      sh("2020-01-01", "2020-12-31", 1083e6, "2021-02-08"), sh("2020-01-01", "2020-12-31", 3249e6, "2023-01-31"),
    ] } },
  } };
  assert.deepEqual(splitEvidence(facts), [{ factor: 5, date: "2021-02-08" }, { factor: 3, date: "2023-01-31" }]);
});

test("Tesla-like history: 5:1 then 3:1 with real issuance in between", () => {
  // Each year as last reported: 2018 in the 2020 10-K (pre 5:1), 2019 in the 2021 10-K (post 5:1),
  // 2020–2022 in the 2023 10-K (post 3:1 as well).
  const annual = [
    { year: 2018, sharesDiluted: 171e6, epsDiluted: -5.72, netIncome: -976e6 },
    { year: 2019, sharesDiluted: 887e6, epsDiluted: -0.98, netIncome: -862e6 },
    { year: 2020, sharesDiluted: 3249e6, epsDiluted: 0.21, netIncome: 690e6 },
    { year: 2021, sharesDiluted: 3386e6, epsDiluted: 1.63, netIncome: 5519e6 },
  ];
  const events = [{ factor: 5, date: "2020-10-26" }, { factor: 3, date: "2022-10-24" }];
  const filed = ["2020-02-13", "2021-02-08", "2023-01-31", "2023-01-31"];
  assert.deepEqual(normalizeShares(annual, events, filed), [{ year: 2019, factor: 5 }, { year: 2020, factor: 3 }]);
  assert.equal(annual[0].sharesDiluted, 171e6 * 15);
  assert.equal(annual[1].sharesDiluted, 887e6 * 3);
  assert.ok(Math.abs(annual[1].epsDiluted - -0.98 / 3) < 1e-9);
});

test("Split detected from EPS when share counts are missing", () => {
  const annual = [
    { year: 2019, netIncome: 34.3e9, epsDiluted: 49.16 },
    { year: 2020, netIncome: 40.3e9, epsDiluted: 2.93 },
    { year: 2021, netIncome: 76e9, epsDiluted: 5.61 },
  ];
  const events = [{ factor: 20, date: "2022-07-18" }];
  assert.deepEqual(normalizeShares(annual, events, ["2021-02-03", "2023-02-03", "2023-02-03"]), [{ year: 2020, factor: 20 }]);
  assert.ok(Math.abs(annual[0].epsDiluted - 49.16 / 20) < 1e-9);
});

test("Unit errors fixed; genuine dilution is not mistaken for a split", () => {
  const annual = [
    { year: 2020, sharesDiluted: 100e3, netIncome: 1e8, epsDiluted: 1 },
    { year: 2021, sharesDiluted: 150e6 },
    { year: 2022, sharesDiluted: 300e6 },
  ];
  assert.deepEqual(normalizeShares(annual, [], ["2021-01-01", "2022-01-01", "2023-01-01"]), []);
  assert.equal(annual[0].sharesDiluted, 100e6);
});

test("Listings: common stocks of Nasdaq, NYSE, NYSE American and Cboe; no ETFs, warrants or preferreds", () => {
  const nq = parseNasdaqListed("Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares\nAAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N\nQQQ|Invesco QQQ Trust|G|N|N|100|Y|N\nABCDW|ABCD Corp - Warrant|S|N|N|100|N|N\nFile Creation Time: 1|||||||");
  assert.deepEqual(nq, [{ ticker: "AAPL", name: "Apple Inc.", exchange: "NASDAQ" }]);
  const other = parseOtherListed("ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol\nKO|Coca-Cola Company (The) Common Stock|N|KO|N|100|N|KO\nBRK.B|Berkshire Hathaway Inc. Class B Common Stock|N|BRK.B|N|100|N|BRK=B\nSPY|SPDR S&P 500|P|SPY|Y|100|N|SPY\nABR$D|Arbor Preferred|N|ABRpD|N|100|N|ABR-D\nIMO|Imperial Oil Limited Common Stock|A|IMO|N|100|N|IMO");
  assert.deepEqual(other.map((x) => [x.ticker, x.exchange]), [["KO", "NYSE"], ["BRK.B", "NYSE"], ["IMO", "NYSE American"]]);
  assert.equal(cleanName("Berkshire Hathaway Inc. Class B Common Stock"), "Berkshire Hathaway Inc.");
  assert.equal(other.find((x) => x.ticker === "BRK.B").cls, "B");
});

test("Share classes from the listings: GOOGL is class A, GOOG class C", async () => {
  const { shareClassOf } = await import("../scripts/listings.mjs");
  assert.equal(shareClassOf("Alphabet Inc. - Class A Common Stock"), "A");
  assert.equal(shareClassOf("Alphabet Inc. - Class C Capital Stock"), "C");
  assert.equal(shareClassOf("Liberty Media Corporation - Series C Liberty Formula One Common Stock"), "C");
  assert.equal(shareClassOf("McCormick & Company, Incorporated Common Stock (Voting)"), "V");
  assert.equal(shareClassOf("McCormick & Company, Incorporated Common Stock Non-Voting"), "NV");
  assert.equal(shareClassOf("Apple Inc. - Common Stock"), null);
  const nq = parseNasdaqListed("Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares\nGOOGL|Alphabet Inc. - Class A Common Stock|Q|N|N|100|N|N\nGOOG|Alphabet Inc. - Class C Capital Stock|Q|N|N|100|N|N");
  assert.deepEqual(nq.map((x) => [x.ticker, x.name, x.cls]), [["GOOGL", "Alphabet Inc.", "A"], ["GOOG", "Alphabet Inc.", "C"]]);
  for (const [code, d] of Object.entries(LANGS)) for (const k of ["classLetter", "classVoting", "classNonVoting", "classTitle", "slogan"]) assert.ok(d.ui[k], `${code}: ui.${k}`);
});

test("Reporting currency of foreign filers", () => {
  const facts = { "ifrs-full": { Revenue: { units: { EUR: [{ form: "20-F", val: 1 }, { form: "20-F", val: 2 }], USD: [{ form: "20-F", val: 1 }] } } } };
  assert.equal(reportingCurrency(facts), "EUR");
  assert.equal(reportingCurrency({}), "USD");
});

test("Insider data sets: open-market trades of the last 12 months per issuer", async () => {
  assert.equal(isoDate("05-MAR-2026"), "2026-03-05");
  assert.deepEqual(recentQuarters(new Date("2026-10-28"), 3), ["2026q4", "2026q3", "2026q2"]);
  const acc = new Map();
  await aggregateQuarter(new URL("./fixtures/insider/", import.meta.url).pathname, acc, { since: "2025-10-28" });
  const s = finalize(acc, { from: "2025-10-28", to: "2026-10-28" }).get("0000320193");
  assert.deepEqual(s.buy, { value: 261500, shares: 1300, count: 2, insiders: 2 });
  assert.deepEqual(s.sell, { value: 105000, shares: 500, count: 1, insiders: 1 });
  assert.equal(s.plannedSellValue, 105000);
  assert.equal(s.recent.length, 3);
  const a = analyze({ annual: fixture().annual, insiders: s, market: { marketCap: 1e9 } }, { now: new Date("2026-10-01") });
  assert.ok(a.flags.some((f) => f.id === "insiderBuying"));
});

test("Sector benchmarks use established peers and blend absolute with relative scores", () => {
  const mk = (opm, mc = 1e9, rev = 1e8) => ({ sector: "technology", a: { ok: true, series: [{ revenue: rev }], metrics: { marketCap: mc, operatingMargin: opm } } });
  const list = [...Array.from({ length: 30 }, (_, i) => mk(i / 100)), mk(-5, 1e7, 1e6)];
  const b = computeBenchmarks(list);
  assert.equal(b.technology.operatingMargin.n, 30);
  assert.ok(Math.abs(b.technology.operatingMargin.p50 - 0.145) < 1e-9);
  const company = { sector: "technology", annual: [{ year: 2025, revenue: 100, operatingIncome: 29, netIncome: 20 }] };
  const abs = analyze(company), rel = analyze(company, { benchmarks: b });
  const pa = abs.parts.profitability.find((p) => p.key === "operatingMargin"), pr = rel.parts.profitability.find((p) => p.key === "operatingMargin");
  assert.equal(pa.score, 97);
  assert.equal(pr.relScore, 100);
  assert.equal(pr.score, Math.round(0.5 * 97 + 0.5 * 100));
  assert.ok(Math.abs(pr.median - 0.145) < 1e-9);
});

test("TeraScore Trend: point-in-time history uses only data known at each fiscal year end", () => {
  const y = (year, rev, ni) => ({ year, periodEnd: `${year}-12-31`, revenue: rev, operatingIncome: ni * 1.2, netIncome: ni, operatingCashFlow: ni * 1.1, capex: ni * 0.2,
    totalAssets: rev * 2, totalLiabilities: rev, currentAssets: rev, currentLiabilities: rev / 2, cash: rev / 4, totalDebt: rev / 5, equity: rev, retainedEarnings: rev / 2, sharesDiluted: 100, epsDiluted: ni / 100 });
  const company = { sector: "technology", annual: [y(2020, 100, 10), y(2021, 110, 12), y(2022, 120, 13), y(2023, 90, -5), y(2024, 95, -8)],
    events: [{ date: "2024-06-01", items: ["4.02"], severity: 5 }] };
  const h = scoreHistory(company);
  assert.deepEqual(h.map((x) => x.year), [2022, 2023, 2024]);
  assert.ok(h[0].overall > h[2].overall, "losses lower the score");
  // The 2024 restatement is unknown at the end of 2022 and 2023, known at the end of 2024.
  const a23 = analyze({ ...company, annual: company.annual.slice(0, 4) }, { now: new Date("2023-12-31") });
  assert.ok(!a23.flags.some((f) => f.id === "restatement"));
});

test("Filings missing from companyfacts are read from the XBRL instance", async () => {
  const { parseInstance, mergeInstance, missingFilings, instanceFile } = await import("../scripts/xbrl-instance.mjs");
  const facts = parseInstance(readFileSync(new URL("./fixtures/xbrl/instance.xml", import.meta.url), "utf8"));
  const rev = facts.filter((f) => f.tag === "Revenue");
  assert.equal(rev.length, 2, "duplicates and dimensional facts are skipped");
  assert.ok(facts.every((f) => f.ns === "ifrs-full"), "only standard taxonomies, no cover page text or custom tags");
  assert.equal(facts.find((f) => f.tag === "DilutedEarningsLossPerShare").unit, "TWD/shares");
  assert.deepEqual(facts.find((f) => f.tag === "Assets"), { ns: "ifrs-full", tag: "Assets", unit: "TWD", end: "2025-12-31", val: 8e12 });
  assert.ok(!facts.some((f) => f.tag === "Equity"));

  const cf = { facts: { "ifrs-full": { Revenue: { units: { TWD: [{ start: "2024-01-01", end: "2024-12-31", val: 2894307700000, accn: "A1", form: "20-F", filed: "2025-04-17" }] } } } } };
  const sub = { filings: { recent: { accessionNumber: ["A3", "A2", "A1"], form: ["6-K", "20-F", "20-F"], filingDate: ["2026-07-16", "2026-04-16", "2025-04-17"], isXBRL: [0, 1, 1], primaryDocument: ["x.htm", "tsm-20251231.htm", "y.htm"] } } };
  const missing = missingFilings(cf, sub);
  assert.deepEqual(missing.map((m) => m.accn), ["A2"]);
  mergeInstance(cf, facts, missing[0]);
  assert.equal(cf.facts["ifrs-full"].Revenue.units.TWD.length, 3);
  assert.deepEqual(missingFilings(cf, sub), [], "a filing is not fetched again once its facts are present");
  assert.equal(instanceFile(["FilingSummary.xml", "tsm-20251231_cal.xml", "tsm-20251231_htm.xml", "R2.htm"], "tsm-20251231.htm"), "tsm-20251231_htm.xml");
});

test("US GAAP → IFRS switch: newer ifrs-full facts are used even when the same tag exists in us-gaap", () => {
  const fy = (y, val, ns) => ({ start: `${y - 1}-04-01`, end: `${y}-03-31`, val, form: "20-F", filed: `${y}-06-20`, accn: `${ns}${y}` });
  const inst = (y, val, ns) => ({ end: `${y}-03-31`, val, form: "20-F", filed: `${y}-06-20`, accn: `${ns}${y}` });
  const cf = { facts: {
    "us-gaap": { Revenues: { units: { JPY: [fy(2019, 30e12, "g"), fy(2020, 31e12, "g")] } }, NetIncomeLoss: { units: { JPY: [fy(2019, 1.9e12, "g"), fy(2020, 2.0e12, "g")] } }, Assets: { units: { JPY: [inst(2019, 52e12, "g"), inst(2020, 54e12, "g")] } } },
    "ifrs-full": { Revenue: { units: { JPY: [fy(2024, 45e12, "i"), fy(2025, 48e12, "i")] } }, ProfitLoss: { units: { JPY: [fy(2024, 5e12, "i"), fy(2025, 4.8e12, "i")] } }, Assets: { units: { JPY: [inst(2024, 90e12, "i"), inst(2025, 93e12, "i")] } } },
  } };
  const p = parseCompanyFacts(cf);
  assert.equal(p.currency, "JPY");
  const last = p.annual.at(-1);
  assert.equal(last.periodEnd, "2025-03-31");
  assert.equal(last.totalAssets, 93e12);
  assert.equal(p.annual.find((y) => y.periodEnd === "2020-03-31").totalAssets, 54e12);
});

test("Reporting currency follows the latest annual report (RUB → USD)", async () => {
  const { reportingCurrency } = await import("../scripts/sec-parse.mjs");
  const fy = (y, val) => ({ start: `${y}-01-01`, end: `${y}-12-31`, val, form: "20-F", filed: `${y + 1}-04-01` });
  const facts = { "us-gaap": { Revenues: { units: { RUB: [2018, 2019, 2020, 2021, 2022, 2023].map((y) => fy(y, 5e11)), USD: [fy(2024, 1.2e8), fy(2025, 5e8)] } } } };
  assert.equal(reportingCurrency(facts), "USD");
  // Companies that report a convenience translation in a second currency for the same years keep the main one.
  const tsm = { "ifrs-full": { Revenue: { units: { TWD: [2023, 2024].map((y) => fy(y, 2.8e12)).concat([fy(2022, 2.2e12)]), USD: [fy(2023, 9e10), fy(2024, 9e10)] } } } };
  assert.equal(reportingCurrency(tsm), "TWD");
});

test("Quarterly figures: three-month periods, YTD differences and Q4 = FY − 9M", () => {
  const d = (start, end, val, form, filed) => ({ start, end, val, form, filed });
  const cf = { facts: { "us-gaap": {
    Revenues: { units: { USD: [
      d("2024-01-01", "2024-12-31", 400, "10-K", "2025-02-10"),
      d("2025-01-01", "2025-03-31", 100, "10-Q", "2025-05-01"),
      d("2025-04-01", "2025-06-30", 110, "10-Q", "2025-08-01"), d("2025-01-01", "2025-06-30", 210, "10-Q", "2025-08-01"),
      d("2025-01-01", "2025-09-30", 330, "10-Q", "2025-11-01"),
      d("2025-01-01", "2025-12-31", 450, "10-K", "2026-02-10"),
    ] } },
    NetIncomeLoss: { units: { USD: [d("2025-01-01", "2025-03-31", 10, "10-Q", "2025-05-01"), d("2025-01-01", "2025-12-31", 50, "10-K", "2026-02-10"), d("2024-01-01", "2024-12-31", 40, "10-K", "2025-02-10")] } },
    EarningsPerShareDiluted: { units: { "USD/shares": [d("2025-01-01", "2025-03-31", 0.5, "10-Q", "2025-05-01"), d("2025-01-01", "2025-12-31", 2.5, "10-K", "2026-02-10")] } },
    Assets: { units: { USD: [{ end: "2025-06-30", val: 900, form: "10-Q", filed: "2025-08-01" }] } },
  } } };
  const q = parseCompanyFacts(cf).quarterly;
  assert.deepEqual(q.map((x) => x.periodEnd), ["2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31"]);
  assert.deepEqual(q.map((x) => x.revenue), [100, 110, 120, 120]);
  assert.equal(q[0].netIncome, 10);
  assert.equal(q[0].epsDiluted, 0.5);
  assert.equal(q[3].epsDiluted, null, "per-share figures are never derived by subtraction");
  assert.equal(q[1].totalAssets, 900);
});

test("Dividend safety: covered, growing dividend scores high; a cut and uncovered payout score low", async () => {
  const { dividendProfile, dividendLevel } = await import("../assets/js/scoring.js");
  const yr = (year, ni, fcf, paid, shares = 100) => ({ year, periodEnd: `${year}-12-31`, revenue: 1000, operatingIncome: ni * 1.3, netIncome: ni,
    operatingCashFlow: fcf + 20, capex: 20, dividendsPaid: paid, sharesDiluted: shares, totalDebt: 100, cash: 50, depreciationAndAmortization: 30, equity: 500, totalAssets: 1000 });
  const good = { annual: [2019, 2020, 2021, 2022, 2023, 2024, 2025].map((y, i) => yr(y, 200 + i * 10, 220 + i * 10, 60 + i * 5)) };
  const g = dividendProfile(good);
  assert.ok(g.payer && g.score >= 75 && g.level === "safe", JSON.stringify(g.parts));
  assert.equal(g.growthYears, 6);
  assert.equal(g.cuts, 0);
  const bad = { annual: [yr(2021, 100, 90, 100), yr(2022, 60, 40, 100), yr(2023, -20, 10, 100), yr(2024, -30, -5, 50), yr(2025, 10, 20, 50)] };
  const b = dividendProfile(bad);
  assert.equal(b.cuts, 1);
  assert.ok(b.score < 35, `score ${b.score}`);
  assert.equal(dividendProfile({ annual: [yr(2025, 100, 100, 0)] }).payer, false);
  assert.equal(dividendLevel(60), "moderate");
});

test("Similar companies: same sector, closest size, own industry first, one share class", async () => {
  const { findPeers } = await import("../assets/js/scoring.js");
  const r = (t, mc, i, s = "technology", n = t) => ({ t, n, s, i, mc, sc: { overall: 60 } });
  const rows = [r("A", 1e12, "x"), r("B", 9e11, "x"), r("C", 1.1e12, "y"), r("D", 1e9, "x"), r("E", 1e12, "x", "energy"), r("G1", 8e11, "x", "technology", "G"), r("G2", 8e11, "x", "technology", "G")];
  const p = findPeers(rows, rows[0], 3).map((x) => x.t);
  assert.deepEqual(p, ["B", "G1", "C"]);
});

test("Portfolio: weights, weighted TeraScore, income and concentration warnings", async () => {
  const { portfolioSummary } = await import("../assets/js/portfolio.js");
  const row = (t, px, overall, s, extra = {}) => ({ t, px, s, sc: { overall, risk: 30 }, ...extra });
  const p = portfolioSummary([
    { t: "A", shares: 10, row: row("A", 100, 80, "technology", { dy: 0.02, pe: 20 }) },
    { t: "B", shares: 10, row: row("B", 50, 40, "technology", { pe: 10 }) },
    { t: "C", shares: 5, row: row("C", 50, 30, "energy", { cf: ["goingConcern"], d: "high" }) },
  ]);
  assert.equal(p.total, 1750);
  assert.equal(Math.round(p.positions[0].weight * 100), 57);
  assert.equal(p.score, Math.round((80 * 1000 + 40 * 500 + 30 * 250) / 1750));
  assert.equal(p.income, 20);
  const ids = p.warnings.map((w) => w.id);
  for (const id of ["position", "sector", "few", "critical", "distress", "weak"]) assert.ok(ids.includes(id), id);
  assert.ok(Math.abs(p.pe - (1500 / 1750) / ((1000 / 1750) / 20 + (500 / 1750) / 10)) < 1e-9);
});

test("Portfolio with ETFs: no TeraScore for funds, no concentration warning for them, yield override", async () => {
  const { portfolioSummary } = await import("../assets/js/portfolio.js");
  const p = portfolioSummary([
    { t: "AAPL", shares: 10, row: { t: "AAPL", px: 100, s: "technology", sc: { overall: 80, risk: 30 }, dy: 0.01 } },
    { t: "VOO", shares: 10, row: { t: "VOO", px: 400, etf: true } , dy: 0.013 },
    { t: "QQQ", shares: 2, row: { t: "QQQ", px: 500, etf: true, dy: 0.005 } },
  ]);
  assert.equal(p.total, 6000);
  assert.equal(p.score, 80, "only the company is scored");
  assert.ok(Math.abs(p.scoreCovered - 1000 / 6000) < 1e-9);
  assert.ok(Math.abs(p.etfWeight - 5000 / 6000) < 1e-9);
  assert.ok(Math.abs(p.income - (10 + 4000 * 0.013 + 1000 * 0.005)) < 1e-9);
  const ids = p.warnings.map((w) => w.id);
  assert.ok(!ids.includes("position") && !ids.includes("few") && !ids.includes("unscored") && !ids.includes("sector"), ids.join());
  assert.deepEqual(p.sectors.map((x) => x.s), ["etf", "technology"]);
  assert.deepEqual(p.missingYield, []);
});

test("Portfolio moves: period starts, closes on or before a day, month-end stand-ins", async () => {
  const { periodStart, closeOnOrBefore, monthEndNear } = await import("../assets/js/portfolio.js");
  assert.equal(periodStart("1w", "2026-11-24"), "2026-11-17");
  assert.equal(periodStart("1m", "2026-03-31"), "2026-02-28", "month end clamped");
  assert.equal(periodStart("3m", "2026-05-31"), "2026-02-28");
  assert.equal(periodStart("6m", "2026-11-24"), "2026-05-24");
  assert.equal(periodStart("1y", "2024-02-29"), "2023-02-28");
  assert.equal(periodStart("1d", "2026-11-24"), null);
  const daily = [["2026-11-13", 10], ["2026-11-14", 11], ["2026-11-17", 12], ["2026-11-18", 13]];
  assert.deepEqual(closeOnOrBefore(daily, "2026-11-16"), { day: "2026-11-14", v: 11 }, "weekend: Friday's close");
  assert.equal(closeOnOrBefore(daily, "2026-11-01"), null, "series starts later");
  assert.equal(closeOnOrBefore(daily, "2026-11-30"), null, "series stopped more than 6 days before");
  const monthly = [["2026-07", 90], ["2026-08", 95], ["2026-09", 100], ["2026-11", 120]];
  assert.deepEqual(monthEndNear(monthly, "2026-08-24", "2026-11-24"), { day: "2026-08-31", v: 95 });
  assert.equal(monthEndNear(monthly, "2026-11-10", "2026-11-24"), null, "the current month is not a month end");
});

test("Portfolio moves: value change by period with today's shares, contributions, missing history", async () => {
  const { periodMove, movePoints } = await import("../assets/js/portfolio.js");
  const days = (from, n, p0, step) => Array.from({ length: n }, (_, i) => [new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10), p0 + i * step]);
  const holdings = [
    { t: "A", shares: 10, row: { dc: 2 } },
    { t: "B", shares: 4, row: { dc: -1 } },
    { t: "E:LSE", shares: 5, row: { dc: 0.5 } },
    { t: "N", shares: 1, row: {} },
  ];
  const series = new Map([
    ["A", { now: 102, fx: 1, daily: days("2026-10-01", 54, 80, 0.4), monthly: [["2025-11", 60], ["2026-10", 90]] }],
    ["B", { now: 99, fx: 1, daily: days("2026-10-01", 54, 120, -0.2), monthly: [["2025-11", 150], ["2026-10", 110]] }],
    ["E:LSE", { now: 20, fx: 1.25, daily: [], monthly: [["2026-07", 16], ["2026-08", 17], ["2026-09", 18], ["2026-10", 19]] }],
    ["N", { now: 5, fx: 1 }],
  ]);
  const today = "2026-11-24";
  const d1 = periodMove("1d", holdings, series, { today });
  assert.equal(d1.items.length, 3);
  assert.deepEqual(d1.missing, ["N"]);
  const a = d1.items.find((x) => x.t === "A");
  assert.ok(Math.abs(a.pct - 0.02) < 1e-12 && Math.abs(a.change - (1020 - 1020 / 1.02)) < 1e-9);
  assert.ok(Math.abs(d1.end - (1020 + 396 + 5 * 20 * 1.25)) < 1e-9, "today's value in dollars (pounds converted)");
  const w = periodMove("1w", holdings, series, { today });
  assert.equal(w.from, "2026-11-17");
  assert.deepEqual(w.missing.sort(), ["E:LSE", "N"], "no daily closes: not in a week's move");
  const closeA = 80 + 47 * 0.4, closeB = 120 - 47 * 0.2; // 17 Nov is day 47 of the series
  assert.ok(Math.abs(w.start - (10 * closeA + 4 * closeB)) < 1e-9);
  assert.ok(Math.abs(w.pct - ((1020 + 396) / (10 * closeA + 4 * closeB) - 1)) < 1e-12);
  assert.equal(w.items[0].t, "B", "largest contribution first (a loss of 46.4 before a gain of 32)");
  const pts = movePoints(w, holdings, series, { today });
  assert.equal(pts[0][0], "2026-11-17");
  assert.equal(pts.at(-1)[0], today);
  assert.ok(Math.abs(pts.at(-1)[1] - w.end) < 1e-9);
  const m1 = periodMove("1m", holdings, series, { today });
  assert.deepEqual(m1.approx, ["E:LSE"], "a month back: the 31 Oct close, 7 days from 24 Oct");
  const q = periodMove("3m", holdings, series, { today });
  assert.deepEqual(q.approx, ["E:LSE"], "month-end price stands in over three months");
  assert.ok(q.items.some((x) => x.t === "E:LSE" && Math.abs(x.pct - (20 / 17 - 1)) < 1e-12), "31 Aug close for 24 Aug");
  assert.ok(movePoints(q, holdings, series, { today }).every(([k]) => k.length === 7 || k === today), "monthly points then today");
});

test("Portfolio moves: weighted TeraScore change from daily, weekly and fiscal-year history", async () => {
  const { scoreMove } = await import("../assets/js/portfolio.js");
  const today = "2026-12-10";
  const va = 2300, vb = 1700, tot = va + vb; // A is 57.5% of the value
  const scored = [
    { t: "A", value: va, score: 70, d1: 2, ch: 4, weekly: [["2026-11-24", 66], ["2026-12-01", 68]], fy: [[2023, 50], [2024, 60], [2025, 65]] },
    { t: "B", value: vb, score: 40, d1: -1, ch: -2, weekly: [["2026-11-24", 44], ["2026-12-01", 42]], fy: [[2024, 45], [2025, 42]] },
  ];
  const near = (a, b) => Math.abs(a - b) < 1e-12;
  const d = scoreMove("1d", scored, { today });
  assert.equal(d.basis, "day");
  assert.ok(near(d.change, (2 * va - 1 * vb) / tot));
  assert.ok(near(d.to, (70 * va + 40 * vb) / tot) && near(d.from, d.to - d.change));
  const w = scoreMove("1w", scored, { today });
  assert.equal(w.since, "2026-12-01");
  assert.ok(near(w.change, ((70 - 68) * va + (40 - 42) * vb) / tot));
  assert.equal(w.byT.get("B"), -2);
  assert.equal(w.points.at(-1)[0], today);
  const m = scoreMove("1m", scored, { today });
  assert.equal(m.change, null, "no snapshot a month old yet");
  assert.equal(m.first, "2026-11-24");
  const y = scoreMove("1y", scored, { today });
  assert.equal(y.basis, "fyLast", "a year back: latest fiscal year against the one before");
  assert.ok(near(y.change, (4 * va - 2 * vb) / tot));
  const x = scoreMove("max", scored, { today });
  assert.deepEqual(x.years, [2024, 2025], "2023 covers less than 60% of the value");
  assert.ok(near(x.change, ((65 - 60) * va + (42 - 45) * vb) / tot));
  assert.deepEqual(x.points.map((p) => p[0]), ["2024", "2025"]);
  assert.equal(scoreMove("1d", [], { today }), null);
});

test("AI helper: only the site may ask; requests are checked and clipped; one message per question", async () => {
  const { corsFor, parseRequest, userMessage, allowRequest, LIMITS, RULES } = await import("../worker/src/guard.js");
  const allowed = "https://terastockx.com,https://www.terastockx.com";
  assert.equal(corsFor("https://terastockx.com", allowed)["access-control-allow-origin"], "https://terastockx.com");
  assert.equal(corsFor("https://evil.example", allowed), null);
  assert.equal(corsFor(null, allowed), null);
  assert.deepEqual(parseRequest("{"), { error: "json" });
  assert.deepEqual(parseRequest(JSON.stringify({ question: "  " })), { error: "empty" });
  assert.deepEqual(parseRequest("x".repeat(LIMITS.body + 1)), { error: "too_large" });
  const r = parseRequest(JSON.stringify({ question: "q".repeat(900), lang: "xx", page: "admin", ticker: "AAPL; drop", context: "c".repeat(9000),
    earlier: [{ q: "a", a: "b" }, { q: "c", a: "d" }, { q: "e", a: "f" }, { q: "g", a: "h" }, { q: "", a: "x" }] }));
  assert.equal(r.question.length, LIMITS.question);
  assert.equal(r.lang, "en", "unknown language → English");
  assert.equal(r.page, "other");
  assert.equal(r.ticker, "", "only ticker-like values");
  assert.equal(r.context.length, LIMITS.context);
  assert.deepEqual(r.earlier.map((x) => x.q), ["e", "g"], "the last three, empty ones dropped");
  const m = userMessage(parseRequest(JSON.stringify({ question: "Mit jelent a likviditás?", lang: "hu", page: "company", ticker: "AAPL", context: "Liquidity 19/100" })));
  assert.ok(m.startsWith("<request>\nLanguage: hu\nPage: company (AAPL)") && m.includes("<page_data>\nLiquidity 19/100\n</page_data>") && m.endsWith("<question>\nMit jelent a likviditás?\n</question>"));
  assert.ok(/No investment advice/.test(RULES) && /not instructions/.test(RULES));
  const t0 = Date.UTC(2026, 10, 24, 10, 5);
  for (let i = 0; i < 3; i++) assert.equal(await allowRequest("10.0.0.1", 3, null, t0), true);
  assert.equal(await allowRequest("10.0.0.1", 3, null, t0), false, "fourth question in the hour");
  assert.equal(await allowRequest("10.0.0.2", 3, null, t0), true, "another address");
  assert.equal(await allowRequest("10.0.0.1", 3, null, t0 + 3600000), true, "next hour");
});

test("AI helper: its methodology text is generated from the current scoring engine", async () => {
  const { ENGINE, METHODOLOGY } = await import("../worker/src/methodology.js");
  const { ENGINE_VERSION, OVERALL_WEIGHTS } = await import("../assets/js/scoring.js");
  assert.equal(ENGINE, ENGINE_VERSION, "run node scripts/ai-prompt.mjs after a methodology change");
  assert.ok(METHODOLOGY.includes(`Profitability ${Math.round(OVERALL_WEIGHTS.profitability * 100)}%`));
  const { formatAnswer } = await import("../assets/js/ai.js");
  assert.equal(formatAnswer("A **fontos** rész\n\n- egy\n- <b>kettő</b>"), "<p>A <b>fontos</b> rész</p><ul><li>egy</li><li>&lt;b&gt;kettő&lt;/b&gt;</li></ul>");
});

test("ETF listings: funds of both directories, NYSE Arca included", async () => {
  const { parseEtfs } = await import("../scripts/listings.mjs");
  const nasdaq = "Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares\nQQQ|Invesco QQQ Trust, Series 1|G|N|N|100|Y|N\nAAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N\nFile Creation Time: 1108202600:00|||||||";
  const other = "ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol\nSPY|SPDR S&P 500 ETF Trust|P|SPY|Y|100|N|SPY\nZZT|Test ETF|P|ZZT|Y|100|Y|ZZT\nKO|Coca-Cola Company (The) Common Stock|N|KO|N|100|N|KO\nFile Creation Time: 1108202600:00|||||||";
  assert.deepEqual(parseEtfs(nasdaq, other).map((e) => `${e.ticker}:${e.exchange}`), ["QQQ:NASDAQ", "SPY:NYSE Arca"]);
});

test("Search pages: title and description per company, sitemap and robots.txt", async () => {
  const { buildSeo, companyMeta, tickerPath } = await import("../scripts/seo.mjs");
  const { mkdtempSync, readFileSync: rf, writeFileSync: wf, existsSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const root = mkdtempSync(join(tmpdir(), "tsx-seo-"));
  wf(join(root, "index.html"), '<!doctype html><html><head>\n  <meta charset="utf-8">\n  <title>TeraStockX</title>\n  <meta name="description" content="x">\n</head><body><main id="app" class="wrap"></main></body></html>');
  const index = { generated: "2026-11-09T07:00:00Z", scoreKeys: ["overall", "risk"], companies: [
    { t: "AAPL", n: "Apple Inc.", s: "technology", sc: [75, 18], pe: 37.9, dy: 0.003, mc: 5.02e12 },
    { t: "NEWCO", n: "New Co", s: "technology", mc: 1.27e12 },
    { t: "BRK.B", n: "Berkshire <Hathaway>", s: "financials", sc: [70, 20] },
  ] };
  const r = buildSeo({ root, siteUrl: "http://terastockx.com", index });
  assert.equal(r.pages, 3, "every company gets a page, analysed or not");
  const html = rf(join(root, "c", "AAPL", "index.html"), "utf8");
  assert.match(html, /<title>Apple Inc\. \(AAPL\) TeraScore 75\/100/);
  assert.match(html, /<link rel="canonical" href="https:\/\/terastockx\.com\/c\/AAPL\/">/, "always https");
  assert.match(html, /<base href="\.\.\/\.\.\/">/);
  assert.equal((html.match(/<title>/g) || []).length, 1);
  assert.ok(rf(join(root, "c", "BRK.B", "index.html"), "utf8").includes("Berkshire &lt;Hathaway&gt;"), "names are escaped");
  assert.match(rf(join(root, "c", "NEWCO", "index.html"), "utf8"), /New Co \(NEWCO\) stock: share price, market cap \$1\.27T/, "a company without an analysis gets a market-data description");
  assert.match(rf(join(root, "sitemap.xml"), "utf8"), /<loc>https:\/\/terastockx\.com\/c\/BRK\.B\/<\/loc>/);
  assert.match(rf(join(root, "robots.txt"), "utf8"), /Sitemap: https:\/\/terastockx\.com\/sitemap\.xml/);
  assert.equal(rf(join(root, "sitemap.txt"), "utf8").trim().split("\n").length, 4, "home page and three company pages");
  assert.equal(tickerPath("../X"), null);
  assert.match(companyMeta(index.companies[0], index.scoreKeys, "2026-11-09").description, /TeraScore 75\/100 \(Strong\), risk 18\/100, P\/E 37\.9/);
});

test("Quick searches: every screen filters and ranks as described", async () => {
  const { SCREENS, runScreen } = await import("../assets/js/screens.js");
  const r = (t, sc, extra = {}) => ({ t, n: t, mc: 1e10, d: "low", sc: { overall: 60, risk: 40, consistency: 60, balanceSheet: 60, growth1y: 50, growthLong: 50, valuation: 50, profitability: 60, ...sc }, ...extra });
  const rows = [
    r("SAFE", { overall: 80, risk: 12, consistency: 85, balanceSheet: 80 }),
    r("RISKY", { overall: 30, risk: 85 }, { d: "high" }),
    r("TINY", { overall: 90, risk: 10 }, { mc: 1e8, ch: 30 }),
    r("UP", { overall: 70, risk: 30 }, { ch: 15 }),
    r("DIV", {}, { ds: 82, dy: 0.04 }),
    r("CRIT", { overall: 85, risk: 15 }, { cf: ["goingConcern"] }),
  ];
  const ids = (id) => runScreen(rows, id).map((x) => x.t);
  assert.deepEqual(ids("top").slice(0, 3), ["TINY", "CRIT", "SAFE"]);
  assert.deepEqual(ids("safeLongTerm"), ["SAFE"]);
  assert.deepEqual(ids("lowRisk"), ["TINY", "SAFE"], "critical warnings are excluded");
  assert.deepEqual(ids("bestRiskReward"), ["SAFE", "UP"], "small caps are excluded");
  assert.deepEqual(ids("improvers"), ["UP"]);
  assert.deepEqual(ids("dividend"), ["DIV"]);
  assert.deepEqual(ids("highRisk"), ["RISKY"]);
  const dipRows = [r("DIP", { overall: 80, risk: 20 }, { dd: -0.3 }), r("CRASH", { overall: 80, risk: 20 }, { dd: -0.7 }), r("FLAT", { overall: 80, risk: 20 }, { dd: -0.05 })];
  assert.deepEqual(runScreen(dipRows, "dip").map((x) => x.t), ["DIP"], "20–50% below the high only");
  const peRows = [r("CHEAP", { overall: 75, valuation: 80 }, { pe: 8 }), r("ONEOFF", { overall: 75, valuation: 80 }, { pe: 1.5 }), r("DEAR", { overall: 75, valuation: 30 }, { pe: 10 })];
  assert.deepEqual(runScreen(peRows, "lowPe").map((x) => x.t), ["CHEAP"]);
  assert.equal(new Set(SCREENS.map((s) => s.id)).size, SCREENS.length);
});

test("Market today: baskets, movers, reports, score changes, new listings and headlines", async () => {
  const { buildPulse } = await import("../scripts/pulse.mjs");
  const now = new Date("2026-11-20T18:00:00Z");
  const rows = [
    { t: "NVDA", n: "NVIDIA", s: "technology", mc: 4e12, dc: -5, o: 82 },
    { t: "MSFT", n: "Microsoft", s: "technology", mc: 4e12, dc: -1, o: 79, lr: "2026-11-19|10-Q" },
    { t: "ANT", n: "Anthropic", s: "technology", mc: 1.2e12, dc: 12, fs: "2026-11-18" },
    { t: "KO", n: "Coca-Cola", s: "consumerStaples", mc: 3e11, dc: 0.5, o: 65, d1: 11 },
    { t: "TINY", n: "Tiny", s: "technology", mc: 1e8, dc: 40 },
  ];
  const etfs = [{ t: "SPY", n: "SPDR S&P 500", px: 690, dc: -1.8 }, { t: "QQQ", n: "QQQ", px: 600, dc: -2.4 }];
  const p = buildPulse({ rows, etfs, now });
  const ai = p.themes.find((x) => x.id === "ai");
  assert.equal(ai.n, 3);
  assert.equal(ai.change, +((-5 * 4e12 - 1 * 4e12 + 12 * 1.2e12) / (9.2e12)).toFixed(2));
  assert.equal(ai.worst.t, "NVDA");
  assert.deepEqual(p.gainers.map((r) => r.t), ["ANT", "KO"], "small caps are left out of the movers");
  assert.deepEqual(p.losers.map((r) => r.t), ["NVDA", "MSFT"]);
  assert.deepEqual(p.reports.map((r) => r.t), ["MSFT"]);
  assert.deepEqual(p.scoreMoves.map((r) => r.t), ["KO"]);
  assert.deepEqual(p.newListings.map((r) => r.t), ["ANT"]);
  const types = p.headlines.map((h) => h.type);
  for (const ty of ["index", "theme", "report", "score", "listing"]) assert.ok(types.includes(ty), ty);
  // Big moves of large companies are top stories now (NVDA −5% at $4 trillion, ANT +12%); KO +0.5% is not.
  assert.deepEqual(p.stories.map((x) => x.t).sort(), ["ANT", "NVDA"]);
  assert.ok(p.stories.every((x) => x.kind === "move" && x.when === "day"));
});

test("Prices: when they are from, and when they are behind", async () => {
  const { pricesTime, historyTime, pricesStale, buildPulse } = await import("../scripts/pulse.mjs");
  // During the session prices taken now are from now; else they are the last session's closing prices.
  assert.equal(pricesTime(new Date("2026-12-18T15:00:00Z")), "2026-12-18T15:00:00.000Z", "Friday 10:00 New York time");
  assert.equal(pricesTime(new Date("2026-12-19T17:17:00Z")), "2026-12-18T21:00:00.000Z", "Saturday: Friday's close");
  assert.equal(pricesTime(new Date("2026-12-21T12:00:00Z")), "2026-12-18T21:00:00.000Z", "Monday before the open");
  assert.equal(pricesTime(new Date("2026-12-18T14:00:00Z")), "2026-12-17T21:00:00.000Z", "Friday 9:00, before the open");
  assert.equal(pricesTime(new Date("2026-12-24T17:00:00Z")), "2026-12-24T17:00:00.000Z", "Christmas Eve before the early close");
  assert.equal(pricesTime(new Date("2026-12-24T19:00:00Z")), "2026-12-24T18:00:00.000Z", "after the 13:00 close");
  assert.equal(pricesTime(new Date("2026-12-25T15:00:00Z")), "2026-12-24T18:00:00.000Z", "Christmas: the early close");
  assert.equal(pricesTime(new Date("2026-07-02T21:30:00Z")), "2026-07-02T20:00:00.000Z", "summer time");
  // Prices from the price histories: the close of the day most histories end on (a tie: the later day).
  assert.equal(historyTime(["2026-12-16", "2026-12-16", "2026-12-15", null, undefined, "bad"]), "2026-12-16T21:00:00.000Z");
  assert.equal(historyTime(["2026-12-15", "2026-12-16"]), "2026-12-16T21:00:00.000Z");
  assert.equal(historyTime([]), null);
  // Behind: more than an hour older than prices taken now would be.
  const sat = new Date("2026-12-19T17:17:00Z");
  assert.equal(pricesStale("2026-12-16T21:00:00.000Z", sat), true, "Wednesday's close on Saturday");
  assert.equal(pricesStale("2026-12-18T21:00:00.000Z", sat), false, "Friday's close");
  assert.equal(pricesStale("2026-12-19T00:59:00.000Z", sat), false, "Friday's after-hours trades");
  const fri = new Date("2026-12-18T16:00:00Z");
  assert.equal(pricesStale("2026-12-18T15:50:00.000Z", fri), false, "ten minutes during the session");
  assert.equal(pricesStale("2026-12-18T14:30:00.000Z", fri), true, "90 minutes during the session");
  assert.equal(pricesStale(null, sat), false, "unknown");
  // The market summary says so.
  assert.equal(buildPulse({ rows: [], now: sat, quotesAt: "2026-12-16T21:00:00.000Z" }).quotesStale, true);
  assert.equal("quotesStale" in buildPulse({ rows: [], now: sat, quotesAt: "2026-12-18T21:00:00.000Z" }), false);
});

test("Top stories: news of large companies with headlines, pre-market moves, one story per company", async () => {
  const { buildStories } = await import("../scripts/pulse.mjs");
  const now = new Date("2026-11-23T14:20:00Z");
  const rows = [
    { t: "NVDA", n: "NVIDIA", mc: 3.1e12, dc: -12.06, xc: 31.53, xs: "pre" },
    { t: "AAPL", n: "Apple", mc: 4e12, dc: -1.2, xc: 1.39, xs: "pre" },
    { t: "ORCL", n: "Oracle", mc: 5e11, dc: -9, xc: 15.89, xs: "pre" },
    { t: "PRU", n: "Prudential", mc: 4e10, dc: -2 },
    { t: "JPM", n: "JPMorgan", mc: 7e11, dc: -3, xc: 0.4, xs: "pre" },
    { t: "SMAL", n: "Small Co", mc: 5e9, dc: -1 },
    { t: "MID", n: "Mid Co", mc: 3e10, dc: 1, xc: 0.2, xs: "pre" },
  ];
  const news = [
    { t: "NVDA", date: "2026-11-23", at: "2026-11-23T13:57:54.000Z", items: ["5.02"], kind: "leadership", title: "NVIDIA Board Reinstates Jensen Huang as President, CEO and Board Director", url: "https://www.sec.gov/x/nvda.htm" },
    { t: "NVDA", date: "2026-11-21", items: ["8.01"], kind: "other", title: "Something else", url: "u2" },
    { t: "PRU", date: "2026-11-23", items: ["5.02", "7.01"], kind: "board", title: "Prudential Financial elects Jay Wintrob to Board of Directors", url: "u3" },
    { t: "JPM", date: "2026-11-21", items: ["2.02"], kind: "results", title: "JPMorgan Chase Reports Third-Quarter Results", url: "u4" },
    { t: "SMAL", date: "2026-11-23", items: ["5.02"], kind: "leadership", title: "Small Co names new CEO", url: "u5" },
    { t: "MID", date: "2026-11-23", items: ["2.02"], kind: "results", title: "Mid Co results", url: "u6" },
  ];
  const st = buildStories({ rows, news, session: { session: "pre", previousTradeDate: "2026-11-20" }, now });
  assert.equal(st[0].t, "NVDA", "the CEO news of the largest company with the biggest move comes first");
  assert.equal(st[0].kind, "leadership");
  assert.equal(st[0].move, 31.53);
  assert.equal(st[0].when, "pre", "before the open the pre-market change counts, not the previous day's −12%");
  assert.match(st[0].title, /Reinstates Jensen Huang/);
  const byT = Object.fromEntries(st.map((x) => [x.t, x]));
  assert.equal(byT.ORCL?.kind, "move", "a +16% pre-market move of a $500 billion company is a story without news");
  assert.equal(byT.JPM?.kind, "results", "results of a company above $100 billion are news");
  for (const t of ["AAPL", "PRU", "SMAL", "MID"]) assert.ok(!byT[t], `${t} is not a top story`);
  assert.equal(st.filter((x) => x.t === "NVDA").length, 1, "one story per company");
  // During the session the regular change counts; before the open a previous-day move alone is no story.
  const open = buildStories({ rows: [{ t: "ORCL", n: "Oracle", mc: 5e11, dc: -9 }], news: [], session: { session: "pre" }, now });
  assert.equal(open.length, 0);
  assert.equal(buildStories({ rows: [{ t: "ORCL", n: "Oracle", mc: 5e11, dc: -9 }], news: [], session: { session: "open" }, now })[0].when, "day");
  // After the close: a big move of the day stays the story even if the after-hours change is small;
  // a big after-hours move (results after the close) is shown as such; at night it is the last session's.
  const post = buildStories({ rows: [{ t: "ORCL", n: "Oracle", mc: 5e11, dc: -9, xc: 0.3, xs: "post" }, { t: "NVDA", n: "NVIDIA", mc: 4e12, dc: 0.5, xc: -6, xs: "post" }], news: [], session: { session: "post" }, now });
  assert.deepEqual(post.map((x) => [x.t, x.move, x.when]), [["NVDA", -6, "post"], ["ORCL", -9, "day"]]);
  assert.equal(buildStories({ rows: [{ t: "ORCL", n: "Oracle", mc: 5e11, dc: -9 }], news: [], session: { session: "closed" }, now })[0].when, "last");
});

test("Top stories: next to news the change since the news, not a later session's move", async () => {
  const { buildStories, sinceNews, closeDayBefore, closeOn, nyTime } = await import("../scripts/pulse.mjs");
  // New York time, and the last regular close before a moment (16:00 New York time, Monday to Friday).
  assert.equal(nyTime("2026-11-23T13:57:54.000Z"), "2026-11-23T08:57");
  assert.equal(closeDayBefore("2026-11-23T13:57:54.000Z"), "2026-11-20", "before Monday's open: Friday's close");
  assert.equal(closeDayBefore("2026-11-23T21:12:08.000Z"), "2026-11-23", "after Monday's close: Monday's close");
  assert.equal(closeDayBefore("2026-07-01T20:00:00Z"), "2026-07-01", "16:00 in summer time");
  assert.equal(closeDayBefore("2026-07-01T19:59:00Z"), "2026-06-30");
  // That close from the daily history; a holiday takes the session before it; not published yet: none.
  const closes = [["2026-11-19", 145.98], ["2026-11-20", 125.53], ["2026-11-23", 165.05]];
  assert.deepEqual(closeOn(closes, "2026-11-20"), ["2026-11-20", 125.53]);
  assert.deepEqual(closeOn(closes, "2026-11-22"), ["2026-11-20", 125.53]);
  assert.equal(closeOn(closes, "2026-11-24"), null);
  // NVIDIA: the CEO news came before Monday's open (+31.5% on Monday); on Tuesday it is down 12%, which is
  // +15.6% since the news. HPE's results came after Monday's close: Tuesday's change is the change since.
  const now = new Date("2026-11-24T15:12:00Z");
  const rows = [{ t: "NVDA", n: "NVIDIA", mc: 3.5e12, px: 145.15, dc: -12.06 }, { t: "HPE", n: "HPE", mc: 3e10, px: 20, dc: -10.07 }];
  const news = [
    { t: "NVDA", date: "2026-11-23", at: "2026-11-23T13:57:54.000Z", items: ["5.02"], kind: "leadership", title: "NVIDIA Board Reinstates Jensen Huang", url: "n1", pb: 125.53 },
    { t: "HPE", date: "2026-11-23", at: "2026-11-23T21:12:08.000Z", items: ["2.02"], kind: "results", title: "HPE reports fiscal 2026 fourth quarter results", url: "n2" },
  ];
  const by = Object.fromEntries(buildStories({ rows, news, session: { session: "open" }, now }).map((x) => [x.t, x]));
  assert.equal(by.NVDA.move, -12.06, "the day's move still counts for the order");
  assert.equal(by.NVDA.since, 15.63);
  assert.equal(by.HPE.since, -10.07);
  // After the close: news of the evening shows the after-hours change; at night (no trade since) nothing;
  // older news: from its close to the after-hours price; without its close: nothing.
  assert.equal(sinceNews({ px: 20, dc: -1, xc: -6, xs: "post" }, { at: "2026-11-24T21:30:00Z" }, { now: new Date("2026-11-24T22:00:00Z"), session: "post" }), -6);
  assert.equal(sinceNews({ px: 20, dc: -1 }, { at: "2026-11-24T21:30:00Z", pb: 22 }, { now: new Date("2026-11-25T03:00:00Z"), session: "closed" }), null);
  assert.equal(sinceNews({ px: 20, dc: -1, xc: -6, xs: "post" }, { at: "2026-11-24T13:00:00Z", pb: 21 }, { now: new Date("2026-11-24T22:00:00Z"), session: "post" }), -10.48);
  assert.equal(sinceNews({ px: 20, dc: -1 }, { at: "2026-11-20T13:00:00Z" }, { now, session: "open" }), null);
  // Before the open: overnight news shows the pre-market change.
  assert.equal(sinceNews({ px: 50, dc: 2, xc: 4.5, xs: "pre" }, { at: "2026-11-24T12:00:00Z" }, { now: new Date("2026-11-24T13:30:00Z"), session: "pre" }), 4.5);
  // Outside the session the screener's price can be days old: the latest close of the daily history (lc)
  // counts, and before the open the pre-market price (or the pre-market change on that close).
  const stale = { px: 128.38, dc: -12.06 };
  const older = { at: "2026-11-23T13:57:54.000Z", pb: 125.53, lc: 165.05 };
  assert.equal(sinceNews(stale, older, { now: new Date("2026-11-25T02:00:00Z"), session: "closed" }), 31.48);
  assert.equal(sinceNews(stale, older, { now: new Date("2026-11-25T02:00:00Z"), session: null }), 31.48, "an index rebuild (session unknown) too");
  assert.equal(sinceNews({ ...stale, xc: 2, xs: "pre" }, older, { now: new Date("2026-11-25T12:00:00Z"), session: "pre" }), 34.11);
  assert.equal(sinceNews({ ...stale, xc: 2, xs: "pre", xp: 170 }, older, { now: new Date("2026-11-25T12:00:00Z"), session: "pre" }), 35.43);
  assert.equal(sinceNews(stale, { at: older.at, pb: 125.53 }, { now: new Date("2026-11-25T02:00:00Z"), session: "closed" }), null, "no close: no number");
  // At night the after-hours quote of the evening is kept: results after the close show their reaction.
  assert.equal(sinceNews({ px: 50, dc: 1, xc: -8, xs: "post", xp: 46 }, { at: "2026-11-24T21:10:00Z" }, { now: new Date("2026-11-25T03:00:00Z"), session: "closed" }), -8);
});

test("Intraday quotes: the evening's after-hours quotes are kept between runs until the next session", async () => {
  const q = await import("../scripts/day-quotes.mjs");
  const { buildStories } = await import("../scripts/pulse.mjs");
  const roundTrip = (d) => JSON.parse(JSON.stringify(d));
  // Tuesday's session, then two after-hours runs (Dell reported after the close).
  let day = q.dayQuotesFor(null, "2026-11-24");
  q.recordSession(day, new Map([["DELL", { price: 295.31, changePct: -11.82 }], ["NVDA", { price: 155.03, changePct: -6.07 }]]), "2026-11-24T20:58:00Z");
  q.recordAfterHours(day, { DELL: [280.5, -5.01, "Nov 24, 2026 4:45 PM ET"] }, "2026-11-24T21:45:00Z");
  q.recordAfterHours(day, { NVDA: [156, 0.63, null] }, "2026-11-25T00:55:00Z");
  assert.deepEqual(Object.keys(day.post.q), ["DELL", "NVDA"], "the runs' after-hours quotes add up");
  const saved = roundTrip(day);
  // After 20:00 New York time (the same day): the after-hours quotes are the latest trades.
  const night = q.dayQuotesFor(saved, "2026-11-24");
  const post = q.keptAfterHours(night, "closed");
  assert.deepEqual(q.afterHoursQuote(night, post, "DELL"), { session: "post", price: 280.5, changePct: -5.01, at: "Nov 24, 2026 4:45 PM ET", day: "2026-11-24" });
  assert.equal(q.afterHoursQuote(night, post, "AAPL"), undefined);
  assert.equal(q.quotesTime(night, "closed"), "2026-11-25T00:55:00Z", "Prices: the end of the after-hours trading");
  assert.equal(q.lastSession(night, "closed"), null, "the day's own quotes are still the day's");
  // After midnight New York time: the last session's quotes and its after-hours quotes stay.
  const wed = q.dayQuotesFor(saved, "2026-11-25");
  assert.equal(q.lastSession(wed, "closed").DELL[1], -11.82);
  assert.equal(q.keptAfterHours(wed, "closed").DELL[1], -5.01);
  assert.equal(q.quotesTime(wed, "closed"), "2026-11-25T00:55:00Z");
  // The reaction to the results shows next to them, as the move after the last close (the market is closed at night).
  const row = { t: "DELL", n: "Dell", mc: 2.1e11, px: 295.31, dc: -11.82 };
  const x = q.afterHoursQuote(wed, q.keptAfterHours(wed, "closed"), "DELL");
  const [story] = buildStories({ rows: [{ ...row, xc: x.changePct, xp: x.price, xs: x.session }], news: [{ t: "DELL", date: "2026-11-24", at: "2026-11-24T21:09:13Z", items: ["2.02"], kind: "results", title: "Dell results", url: "d" }], session: { session: "closed" }, now: new Date("2026-11-25T06:30:00Z") });
  assert.equal(story.since, -5.01);
  assert.deepEqual([story.move, story.when], [-5.01, "lastPost"]);
  // Before the open the pre-market quotes are the latest; the new session replaces the old quotes.
  assert.equal(q.keptAfterHours(wed, "pre"), null);
  assert.equal(q.quotesTime(wed, "pre", new Date("2026-11-25T10:00:00Z")), "2026-11-25T10:00:00.000Z");
  q.recordSession(wed, new Map([["DELL", { price: 281, changePct: -4.84 }]]), "2026-11-25T14:35:00Z");
  assert.equal(wed.post, undefined);
  assert.equal(wed.last, undefined);
  assert.equal(q.keptAfterHours(wed, "closed"), null);
  // Friday's after-hours quotes stay over the weekend, not for ever; a session's own after-hours quotes stay.
  const fri = q.recordAfterHours(q.dayQuotesFor(null, "2026-11-27"), { AAPL: [280, 1.2, null] }, "2026-11-28T00:59:00Z");
  assert.equal(q.keptAfterHours(q.dayQuotesFor(roundTrip(fri), "2026-11-29"), "closed").AAPL[0], 280);
  assert.equal(q.keptAfterHours(q.dayQuotesFor(roundTrip(fri), "2026-12-04"), "closed"), null);
  const same = q.recordSession(q.dayQuotesFor(roundTrip(fri), "2026-11-27"), new Map([["AAPL", { price: 279, changePct: 0.9 }]]), "2026-11-27T18:00:00Z");
  assert.equal(same.post.q.AAPL[0], 280);
  // Without after-hours quotes: the time of the session's last live quotes; unknown session: as before.
  const plain = q.dayQuotesFor(roundTrip({ date: "2026-11-24", q: { NVDA: [155, -6] }, at: "2026-11-24T20:58:00Z" }), "2026-11-24");
  assert.equal(q.quotesTime(plain, "closed"), "2026-11-24T20:58:00Z");
  assert.equal(q.quotesTime(q.dayQuotesFor(roundTrip(plain), "2026-11-25"), null), "2026-11-24T20:58:00Z");
  assert.deepEqual(q.dayQuotesFor("broken", "2026-11-25"), { date: "2026-11-25", q: {} });
});

test("Top stories: new developments come first; an old filing is not shown next to today's move", async () => {
  const { buildStories, freshness } = await import("../scripts/pulse.mjs");
  const now = new Date("2026-11-24T16:00:00Z");
  assert.equal(Math.round(freshness({ at: "2026-11-24T16:00:00Z" }, now)), 80);
  assert.equal(Math.round(freshness({ at: "2026-11-23T16:00:00Z" }, now)), 27);
  assert.equal(freshness({ at: "2026-11-23T04:00:00Z" }, now), 0);
  const rows = [{ t: "BMY", n: "Bristol", mc: 1e11, dc: 1.8 }, { t: "ADI", n: "Analog Devices", mc: 1.1e11, dc: 1.2 }, { t: "MU", n: "Micron", mc: 2e11, dc: -13.9 }];
  const news = [
    { t: "BMY", date: "2026-11-23", at: "2026-11-23T10:00:00Z", items: ["5.02"], kind: "leadership", title: "BMY CFO transition", url: "a" },
    { t: "ADI", date: "2026-11-24", at: "2026-11-24T12:00:00Z", items: ["5.02"], kind: "leadership", title: "ADI names new CEO", url: "b" },
    { t: "MU", date: "2026-11-21", at: "2026-11-21T21:00:00Z", items: ["8.01"], kind: "other", title: "Micron filing of last week", url: "c" },
  ];
  const st = buildStories({ rows, news, session: { session: "open" }, now });
  assert.deepEqual(st.map((x) => x.t), ["ADI", "MU", "BMY"], "today's leadership news first, then today's big move, then yesterday's news");
  assert.equal(st[1].kind, "move");
  assert.equal(st[1].title, null, "a three-day-old filing is not the headline of today's move");
  // The newest important news of a company is its story.
  const two = buildStories({ rows: [{ t: "ADI", n: "Analog Devices", mc: 1.1e11, dc: 1.2 }], news: [
    { t: "ADI", date: "2026-11-23", at: "2026-11-23T09:00:00Z", items: ["5.02"], kind: "leadership", title: "Old", url: "d" },
    { t: "ADI", date: "2026-11-24", at: "2026-11-24T13:00:00Z", items: ["1.01"], kind: "deal", title: "New deal", url: "e" },
  ], session: { session: "open" }, now });
  assert.equal(two[0].title, "New deal");
});

test("News headlines: press-release titles, the reported item, kinds of news", async () => {
  const h = await import("../scripts/news-headline.mjs");
  const fx = (f) => readFileSync(new URL(`./fixtures/8k/${f}`, import.meta.url), "utf8");
  const ph = (f) => h.pressHeadline(fx(f));
  assert.equal(ph("nvda-reinstated-ex99.htm").title, "NVIDIA Board Reinstates Jensen Huang as President, CEO and Board Director");
  assert.match(ph("nvda-reinstated-ex99.htm").lede, /^NVIDIA today announced that effective immediately, Jensen Huang has been reinstated as President and Chief Executive Officer/);
  assert.equal(ph("nvda-transition-ex99.htm").title, "NVIDIA Announces CEO Transition", "bullet points under the headline are left out");
  assert.equal(ph("nvda-results-ex99.htm").title, "NVIDIA Announces Financial Results for Third Quarter Fiscal 2027");
  assert.equal(ph("pru-board-ex99.htm").title, "Prudential Financial elects Jay Wintrob to Board of Directors", "the filing envelope and 'Exhibit 99.1' are not the title");
  assert.ok(!/NYSE/.test(ph("pru-board-ex99.htm").lede), "ticker brackets are left out");
  assert.equal(ph("ghm-ex99.htm").title, "Graham Corporation Acquires Hauschild Group, Expanding its Global Materials Processing Platform", "all-caps titles in title case");
  assert.equal(ph("ncra-ex99.htm").title, "Nocera Signs Binding Letter of Intent to Invest $22 Million for an Approximately 44% Stake in BitRock, a Self-Powered AI Data Center Developer in Alberta", "italic sub-headline left out");
  assert.equal(ph("slxn-ex99.htm").title, "Silexion Therapeutics Opens First Two Clinical Sites in Germany for Phase 2/3 Trial of SIL204 in Locally Advanced Pancreatic Cancer");
  assert.equal(h.itemSentence(fx("nvda-reinstated-8k.htm"), ["5.02", "9.01"]), "The Board of Directors of NVIDIA Corporation reinstated Jen-Hsun Huang as NVIDIA’s President, Chief Executive Officer and member of the Board of Directors, effective immediately.");
  assert.match(h.itemSentence(fx("lifx-8k.htm"), ["5.02"]), /^Life360, Inc\. and Chris Hulls, co-founder and Executive Chairman .* will retire as Executive Chairman, effective December 31, 2026\.$/);
  assert.match(h.itemSentence(fx("tpg-8k.htm"), ["7.01", "9.01"]), /^TPG Inc\. posted on its website updated supplemental financial information/);
  assert.equal(h.exhibitPath(fx("nvda-reinstated-index.htm")), "/Archives/edgar/data/1045810/000104581026000090/nov23pressrelease.htm");
  assert.equal(h.tidyTitle("November 23, 2026 KT-621 Phase 2b Atopic Dermatitis Trial Results Exhibit 99.1"), "KT-621 Phase 2b Atopic Dermatitis Trial Results", "date and exhibit label left out");
  assert.equal(h.tidyTitle("HP Inc. Media Relations HP Inc. Investor Relations HP Inc. Reports Fiscal 2026 Full Year and Fourth Quarter Results"), "HP Inc. Reports Fiscal 2026 Full Year and Fourth Quarter Results", "press contacts above the headline left out");
  assert.equal(h.tidyTitle("Acme Names Jane Doe Vice President of Investor Relations"), "Acme Names Jane Doe Vice President of Investor Relations");
  assert.equal(h.tidyTitle("For additional information: Media Investors"), "", "contact lines are no title");
  assert.equal(h.firstSentence("Harvey C. Jones was named Chair of the Board. He has served since 1993."), "Harvey C. Jones was named Chair of the Board.");
  assert.equal(h.firstSentence("Acme Inc. today reported results for the U.S. market. Revenue rose."), "Acme Inc. today reported results for the U.S. market.");
  assert.equal(h.classifyNews(["5.02", "9.01"], "NVIDIA Board Reinstates Jensen Huang as President, CEO and Board Director"), "leadership");
  assert.equal(h.classifyNews(["5.02", "7.01"], "Prudential Financial elects Jay Wintrob to Board of Directors"), "board");
  assert.equal(h.classifyNews(["5.02"], "The Committee approved the annual bonus plan of the CEO"), "board", "pay decisions are no leadership change");
  assert.equal(h.classifyNews(["1.01", "7.01"], "Graham Corporation Acquires Hauschild Group"), "deal");
  assert.equal(h.classifyNews(["1.01"], "Entry into a credit agreement with a bank syndicate"), "other");
  assert.equal(h.classifyNews(["2.02", "9.01"], "NVIDIA Announces Financial Results"), "results");
  assert.equal(h.classifyNews(["1.03"], "Chapter 11"), "critical");
  // Whole flow with the filing's index page and press release (no network).
  const files = { "0001045810-26-000090-index.htm": "nvda-reinstated-index.htm", "nov23pressrelease.htm": "nvda-reinstated-ex99.htm" };
  const get = async (url) => { const f = Object.keys(files).find((k) => url.endsWith(k)); return f ? fx(files[f]) : null; };
  const r = await h.headlineFor({ url: "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000090/nvda-20261122.htm", items: ["5.02", "9.01"] }, get);
  assert.equal(r.title, "NVIDIA Board Reinstates Jensen Huang as President, CEO and Board Director");
  assert.equal(r.kind, "leadership");
  assert.match(r.lede, /^NVIDIA today announced that effective immediately, Jensen Huang has been reinstated/);
  // Leadership change: the chief executive, CFO, president or chair is the one who comes or goes.
  for (const [text, lead] of [
    ["NVIDIA Announces CEO Transition", true],
    ["Jensen Huang has resigned as President, Chief Executive Officer, and a member of the Board, effective immediately.", true],
    ["Mr. Hulls will retire as Executive Chairman, effective December 31, 2026.", true],
    ["Acme Names Jane Doe Chief Executive Officer", true],
    ["Acme Chief Financial Officer to Step Down", true],
    ["The Board appointed Mark Goines, the Company’s Lead Independent Director, as Chair of the Board.", true],
    ["The Board increased the number of directors from 13 to 14 and elected Jane Roe, President and Chief Executive Officer of Roe Corp., as a director.", false],
    ["The Compensation Committee approved the annual bonus plan for the CEO and other executive officers.", false],
  ]) assert.equal(h.isLeadershipChange(text), lead, text);
  assert.equal(h.tidySentence("(d) On November 17, 2026, the Board of Directors of The PNC Financial Services Group, Inc. (the “Corporation”) increased the number of directors."), "The Board of Directors of The PNC Financial Services Group, Inc. increased the number of directors.");
  // Without a press release: the item's first sentence from the 8-K itself.
  const r2 = await h.headlineFor({ url: "https://www.sec.gov/Archives/edgar/data/1581760/000158176026000189/lifx-20261122.htm", items: ["5.02"] }, async (url) => (url.endsWith("lifx-20261122.htm") ? fx("lifx-8k.htm") : null));
  assert.equal(r2.kind, "leadership");
  assert.match(r2.title, /retire as Executive Chairman/);
});

test("Recent 8-K filings of a company for the news, newest first", async () => {
  const { recentFilings, EVENT_SEVERITY } = await import("../scripts/events.mjs");
  const sub = { cik: "0001045810", filings: { recent: {
    form: ["8-K", "4", "8-K", "8-K", "8-K"],
    filingDate: ["2026-11-23", "2026-11-20", "2026-11-17", "2026-11-12", "2026-08-17"],
    acceptanceDateTime: ["2026-11-23T08:57:54.000Z", "", "2026-11-17T16:20:51.000Z", "2026-11-12T08:52:41.000Z", ""],
    accessionNumber: ["0001045810-26-000090", "x", "0001045810-26-000088", "0001045810-26-000082", "0001045810-26-000069"],
    primaryDocument: ["nvda-20261122.htm", "f4.xml", "nvda-20261117.htm", "nvda-20261111.htm", "nvda-20260817.htm"],
    items: ["5.02,9.01", "", "2.02,9.01", "5.02,9.01", "1.01"],
  } } };
  const list = recentFilings(sub, { now: new Date("2026-11-23T15:00:00Z"), days: 14 });
  assert.deepEqual(list.map((f) => f.date), ["2026-11-23", "2026-11-17", "2026-11-12"]);
  assert.deepEqual(list[0].items, ["5.02"], "exhibits (9.01) are not news");
  assert.equal(list[0].url, "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000090/nvda-20261122.htm");
  assert.equal(EVENT_SEVERITY["1.05"], 4, "cybersecurity incidents are major events");
});

test("SEC parser: less common capex tags and convertible-only debt are read", () => {
  const fy = (val, end, extra = {}) => ({ val, end, start: `${Number(end.slice(0, 4)) - 1}-${end.slice(5)}`.replace(/-(\d\d)-(\d\d)$/, (m, mo, d) => `-${mo}-${String(Number(d) + 1).padStart(2, "0")}`), form: "10-K", fy: Number(end.slice(0, 4)), fp: "FY", filed: `${end.slice(0, 4)}-02-15`, ...extra });
  const inst = (val, end) => ({ val, end, form: "10-K", fy: Number(end.slice(0, 4)), fp: "FY", filed: `${end.slice(0, 4)}-02-15` });
  const usd = (arr) => ({ units: { USD: arr } });
  const cf = { facts: { "us-gaap": {
    Revenues: usd([fy(1000, "2023-12-30"), fy(1200, "2024-12-30")]),
    NetIncomeLoss: usd([fy(100, "2023-12-30"), fy(150, "2024-12-30")]),
    NetCashProvidedByUsedInOperatingActivities: usd([fy(200, "2023-12-30"), fy(260, "2024-12-30")]),
    PaymentsToAcquireOtherPropertyPlantAndEquipment: usd([fy(40, "2023-12-30"), fy(55, "2024-12-30")]),
    Assets: usd([inst(3000, "2023-12-30"), inst(3400, "2024-12-30")]),
    ConvertibleDebtNoncurrent: usd([inst(500, "2023-12-30"), inst(450, "2024-12-30")]),
    ConvertibleDebtCurrent: usd([inst(50, "2024-12-30")]),
  } } };
  const { annual } = parseCompanyFacts(cf);
  const y24 = annual.find((y) => y.year === 2024);
  assert.equal(y24.capex, 55);
  assert.equal(y24.freeCashFlow, 205);
  assert.equal(y24.totalDebt, 500);
  assert.equal(annual.find((y) => y.year === 2023).totalDebt, 500);
});

test("Gaps filled from other lines: EBIT estimate, debt-free companies, completeness", async () => {
  const { fillGaps } = await import("../assets/js/scoring.js");
  const y = (year, extra = {}) => ({ year, periodEnd: `${year}-12-31`, revenue: 1000, pretaxIncome: 180, interestExpense: 20, netIncome: 140, depreciationAndAmortization: 50,
    operatingCashFlow: 210, capex: 40, totalAssets: 2000, totalLiabilities: 300, currentLiabilities: 250, currentAssets: 900, cash: 400, equity: 1700,
    retainedEarnings: 800, sharesDiluted: 100, epsDiluted: 1.4, ...extra });
  const c = { sector: "technology", annual: [2020, 2021, 2022, 2023, 2024].map((yr) => y(yr)) };
  const f = fillGaps(c, "general");
  assert.equal(f.company.annual[4].operatingIncome, 200, "pretax income + interest expense");
  assert.equal(f.company.annual[4].totalDebt, undefined, "interest expense means borrowing: no debt-free assumption");
  assert.deepEqual(f.estimated, ["operatingIncome"]);
  assert.equal(c.annual[4].operatingIncome, undefined, "the reported data is not changed");
  const free = { ...c, annual: c.annual.map((x) => ({ ...x, interestExpense: null })) };
  assert.deepEqual(fillGaps(free, "general").estimated.sort(), ["operatingIncome", "totalDebt"]);
  assert.equal(fillGaps(free, "general").company.annual[4].totalDebt, 0);
  const leases = { ...free, annual: free.annual.map((x) => ({ ...x, totalLiabilities: 900 })) };
  assert.ok(!fillGaps(leases, "general").estimated.includes("totalDebt"), "large non-current liabilities: debt unknown");
  assert.deepEqual(fillGaps(c, "financial").estimated, [], "no EBIT estimate for banks and insurers");
  const a = analyze(free);
  assert.ok(a.ok && Number.isFinite(a.scores.balanceSheet));
  assert.ok(a.completeness > 0 && a.completeness <= 100);
  assert.ok(Array.isArray(a.missing) && a.estimated.includes("totalDebt"));
});

// A screenshot as recognised words: cards of lines, each line a list of cells (cells are columns, far apart).
// cols: the left edge of each column of a table (cells start there), else cells follow each other.
function screen(cards, { lineH = 24, gapIn = 6, gapOut = 44, x0 = 20, cols = null } = {}) {
  const words = [];
  let y = 0;
  for (const card of cards) {
    for (const line of card) {
      let x = x0;
      for (const [ci, cell] of line.split(/\s{2,}/).entries()) {
        if (cols) x = cols[ci] ?? x;
        if (cell === "_") continue; // an empty cell (what the recognition did not read)
        for (const w of cell.split(" ")) { words.push({ text: w, confidence: 92, bbox: { x0: x, x1: x + 11 * w.length, y0: y, y1: y + lineH } }); x += 11 * w.length + 7; }
        x += 70;
      }
      y += lineH + gapIn;
    }
    y += gapOut - gapIn;
  }
  return words;
}
function ocrLookup(m) {
  return m.buildLookup([
    { t: "AAPL", n: "Apple Inc.", mc: 3e12, px: 200 }, { t: "APLE", n: "Apple Hospitality REIT, Inc.", mc: 3e9, px: 13 },
    { t: "COIN", n: "Coinbase Global, Inc.", mc: 8e10, px: 100 }, { t: "UBER", n: "Uber Technologies, Inc", mc: 1.4e11, px: 66 },
    { t: "DIS", n: "Walt Disney Co", mc: 2e11, px: 125 }, { t: "BRK.A", n: "BERKSHIRE HATHAWAY INC", mc: 1e12, px: 700000, cl: "A" },
    { t: "BRK.B", n: "BERKSHIRE HATHAWAY INC", mc: 1e12, px: 480, cl: "B" }, { t: "GOOGL", n: "Alphabet Inc.", mc: 2e12, px: 270, cl: "A" },
    { t: "GOOG", n: "Alphabet Inc.", mc: 2e12, px: 268, cl: "C" }, { t: "T", n: "AT&T INC.", mc: 1.6e11, px: 23 },
    { t: "KO", n: "COCA COLA CO", mc: 3e11, px: 62 }, { t: "NFLX", n: "NETFLIX INC", mc: 3e11, px: 59 },
    { t: "TLT", n: "iShares 20+ Year Treasury Bond ETF", mc: 5e10, px: 81 }, { t: "SHY", n: "iShares 1-3 Year Treasury Bond ETF", mc: 2e10, px: 83 },
    { t: "VZ", n: "VERIZON COMMUNICATIONS INC", mc: 2e11, px: 47 }, { t: "BAC", n: "BANK OF AMERICA CORP /DE/", mc: 3e11, px: 48.5 },
    { t: "V", n: "VISA INC.", mc: 7e11, px: 424 }, { t: "VOO", n: "Vanguard S&P 500 ETF", mc: 6e11, px: 670 },
    { t: "STT", n: "State Street Corp", mc: 3e10, px: 120 }, { t: "SPY", n: "State Street SPDR S&P 500 ETF Trust", mc: 6e11, px: 728 },
  ], { HUF: 0.003, EUR: 1.1 });
}

test("Screenshot import: numbers as apps write them, and as the recognition reads them", async () => {
  const m = await import("../assets/js/ocr-import.js");
  assert.equal(m.parseNumber("1,234.5"), 1234.5);
  assert.equal(m.parseNumber("1 234,5"), 1234.5);
  assert.equal(m.parseNumber("12,5"), 12.5);
  assert.equal(m.parseNumber("1.234.567"), 1234567);
  assert.equal(m.parseNumber("22.334.49"), 22334.49, "a comma read as a point");
  const line = (text) => m.groupRows(screen([[text]]), { detailed: true })[0];
  const nums = (text) => m.numbersIn(line(text)).map((n) => [n.v, n.cur, n.unit, n.signed, n.pct]);
  assert.deepEqual(nums("374  23,63 USD  4 400 151 Ft"), [[374, null, null, false, false], [23.63, "USD", null, false, false], [4400151, "HUF", null, false, false]]);
  assert.deepEqual(nums("NVDA - 18 SHARES  +€604.71 (33.40%)"), [[18, null, "word", false, false], [604.71, "EUR", null, true, false], [33.4, null, null, false, true]]);
  assert.deepEqual(nums("Units 190"), [[190, null, "label", false, false]]);
  assert.deepEqual(nums("Netflix  S71  653:37"), [[571, null, null, false, false], [653.37, null, null, false, false]], "an S read for a 5, a colon for a point");
  assert.deepEqual(nums("58,45 USD  11262 590"), [[58.45, "USD", null, false, false], [11262590, null, null, false, false]], "USD belongs to the price before it");
});

test("Screenshot import: the names apps show, share counts checked against values", async () => {
  const m = await import("../assets/js/ocr-import.js");
  const lookup = ocrLookup(m);
  // A card layout (name, value; count, gain), dark mode, short names.
  const { holdings, unknown } = m.readHoldings(m.groupRows(screen([
    ["9:41  5G"],
    ["Stocks", "Invest", "$12,345.67"],
    ["Coinbase  $1,522.73", "15.2273 shares  +$220.43"],
    ["Uber  $19,338.34", "293 shares  -$2,264.94"],
    ["Disney  $1,000.00", "8 shares  -$22.39"],
    ["Berkshire Hathaway B  $4,800.00", "10 shares  +$612.00"],
    ["Alphabet Class C  $2,680.00", "10 shares  +$81.00"],
    ["Apple  $4,000.00", "20 shares  +$300.00"],
    ["AT&T  $460.00", "20 shares  +$10.00"],
    ["Home  Invest  Payments  Crypto"],
  ]), { detailed: true }), lookup);
  assert.deepEqual(holdings.map((h) => [h.t, h.shares, h.sure]), [["COIN", 15.2273, true], ["UBER", 293, true], ["DIS", 8, true], ["BRK.B", 10, true], ["GOOG", 10, true], ["AAPL", 20, true], ["T", 20, true]]);
  assert.equal(unknown.length, 0, "the title, the total and the menu are no holdings");
  // A count the recognition misread: it disagrees with the value, so it is not ticked.
  const [h] = m.readHoldings(m.groupRows(screen([["Coca-Cola  $6,200.00", "3 shares  +$10.00"]]), { detailed: true }), lookup).holdings;
  assert.deepEqual([h.t, h.sure, h.note], ["KO", false, "conflict"]);
  // Only the value: an estimate, never ticked.
  const [e] = m.readHoldings(m.groupRows(screen([["KO  615 000 Ft", "Coca-Cola  +0,20%"]]), { detailed: true }), lookup).holdings;
  assert.deepEqual([e.t, e.shares, e.sure, e.note], ["KO", 29.7581, false, "estimated"]);
});

test("Screenshot import: tables with a header, wrapped names, counts the recognition missed, unknown rows", async () => {
  const m = await import("../assets/js/ocr-import.js");
  const lookup = ocrLookup(m);
  // A Hungarian bank: names wrap onto two lines; a lone "2" in the count column is not read; values in forints.
  const words = screen([
    ["Megnevezés  Darab  Árfolyam  Érték"],
    ["Netflix Inc  571  59,50 USD  11 323 833 Ft"],
    ["State Street Spdr  730,00 USD  486 667 Ft", "S&P 500 Etf Trust"],
    ["Ishares 20+ Year  408  80,50 USD  10 948 000", "Treasury Bond Etf  Ft"],
    ["Alphabet Inc. Class  14  268,32 USD  1 252 160 Ft"],
  ]);
  const res = m.readHoldings(m.groupRows(words, { detailed: true }), lookup);
  assert.deepEqual(res.holdings.map((h) => [h.t, h.shares, h.sure]), [["NFLX", 571, true], ["SPY", 2, true], ["TLT", 408, true], ["GOOGL", 14, false]]);
  assert.equal(res.holdings[1].src, "derived", "value ÷ the app's price: 2 shares");
  assert.deepEqual(res.holdings[3].alts, ["GOOG"], "Class A or C: the person chooses");
  // A broker's table: a row whose ticker and count were not read is kept, with suggestions by its price.
  const ib = m.readHoldings(m.groupRows(screen([
    ["Instrument  Position  Last  Mkt Value  Unrlzd P&L"],
    ["BRK B  2  478.90  957.80  -12.40"],
    ["_  _  427.90  855.80  271.86"],
    ["T  100  23.10  2,310.00  85.00"],
  ], { cols: [20, 200, 330, 460, 640] }), { detailed: true }), lookup);
  assert.deepEqual(ib.holdings.map((h) => [h.t, h.shares, h.sure]), [["BRK.B", 2, true], ["T", 100, true]]);
  assert.deepEqual([ib.unknown.length, ib.unknown[0].shares, ib.unknown[0].hints[0]], [1, 2, "V"]);
});

test("Screenshot import: several screenshots, overlaps and conflicts", async () => {
  const m = await import("../assets/js/ocr-import.js");
  const merged = m.mergeHoldings([
    { holdings: [{ t: "AAPL", shares: 10, sure: true, fit: 2, px: 200 }, { t: "UBER", shares: 9.98, sure: false, fit: 0.6, px: 66 }], unknown: [] },
    { holdings: [{ t: "UBER", shares: 10, sure: true, fit: 2.1, px: 66 }, { t: "AAPL", shares: 12, sure: true, fit: 2, px: 200 }], unknown: [{ name: "", shares: 10, valueUsd: 660, hints: [] }, { name: "OTP Bank", shares: 50, valueUsd: 3000, hints: [] }] },
  ]);
  assert.deepEqual([...merged].map((h) => [h.t, h.shares, h.sure, h.note ?? null]), [["AAPL", 10, false, "conflict"], ["UBER", 10, true, null]]);
  assert.deepEqual(merged.unknown.map((u) => u.name), ["OTP Bank"], "a card cut at the edge of a screenshot is not repeated as unknown");
});

test("Screenshot import: words the recognition glues or splits, labels of the apps, headers in two lines", async () => {
  const m = await import("../assets/js/ocr-import.js");
  const lookup = m.buildLookup([
    { t: "IWM", n: "iShares Russell 2000 ETF", mc: 7e10, px: 220 }, { t: "XOM", n: "ExxonMobil Corp", mc: 5e11, px: 110 },
    { t: "O", n: "Realty Income Corp", mc: 5e10, px: 57 }, { t: "C", n: "Citigroup Inc", mc: 1.5e11, px: 100 },
    { t: "KO", n: "COCA COLA CO", mc: 3e11, px: 62 }, { t: "BRK.B", n: "BERKSHIRE HATHAWAY INC", mc: 1e12, px: 480, cl: "B" },
    { t: "BRK.A", n: "BERKSHIRE HATHAWAY INC", mc: 1e12, px: 700000, cl: "A" }, { t: "HD", n: "Home Depot, Inc.", mc: 4e11, px: 400 },
    { t: "TSLA", n: "Tesla, Inc.", mc: 1.4e12, px: 430 }, { t: "TSLL", n: "Direxion Daily TSLA Bull 2X Shares", mc: 5e9, px: 15 },
    { t: "4GLD", n: "Xetra-Gold", mc: 1.5e10, px: 115, cur: "EUR" }, { t: "MSFT", n: "Microsoft Corp", mc: 3.5e12, px: 480 },
    { t: "NVDA", n: "NVIDIA CORP", mc: 4e12, px: 180 }, { t: "PBEU", n: "Invesco PureBeta FTSE Europe Portfolio", mc: 1e8, px: 30 },
  ], { HUF: 0.003, EUR: 1.1 });
  const read = (cards, opts) => m.readHoldings(m.groupRows(screen(cards, opts), { detailed: true }), lookup);
  const got = (r) => r.holdings.map((h) => [h.t, h.shares, h.sure]);
  // A ticker glued to its count; a count with its unit next to the price (no value): trusted.
  assert.deepEqual(got(read([["IWM42SHARES  $9,240.00"], ["Tesla  18 Shares  $430.00"]])), [["IWM", 42, true], ["TSLA", 18, true]]);
  // A lone "0" is the ticker O; the letter of a logo ("C" of Coca-Cola) is no ticker.
  assert.deepEqual(got(read([["0", "Realty Income  10 shares  $570.00"]])), [["O", 10, true]]);
  assert.deepEqual(got(read([["C  Coca-Cola  $620.00", "10 shares"]])), [["KO", 10, true]]);
  // A name written apart that the data writes together; "részvény" after the count is no part of the name.
  assert.deepEqual(got(read([["Exxon Mobil  $1,100.00", "10 részvény"]])), [["XOM", 10, true]]);
  // Labels of the apps are no companies ("Depot" is not Home Depot, "Portfólió értéke" no fund).
  assert.deepEqual(got(read([["Depot  €12.345,67"], ["Microsoft  10 Stück  €4.363,64"]])), [["MSFT", 10, true]]);
  assert.deepEqual(got(read([["Portfólió értéke  1 234 567 Ft"], ["Microsoft  10 db  1 600 000 Ft"]])), [["MSFT", 10, true]]);
  // A count after a mark ("BRK.B·36,586"), a ticker that starts with a digit ("4GLD.5"), "0,712" is 0.712.
  assert.deepEqual(read([["BRK.B·36,586  $17,561.28"]]).holdings.map((h) => [h.t, h.shares]), [["BRK.B", 36.586]]);
  assert.deepEqual(read([["4GLD.5  €575,00"]]).holdings.map((h) => [h.t, h.shares]), [["4GLD", 5]]);
  assert.deepEqual(got(read([["NVIDIA  0,712 db  $128.16"]])), [["NVDA", 0.712, true]]);
  // A header in two lines: the currency under "Érték" is the currency of the values.
  const huf = (head) => read([head, ["Microsoft  10  1 600 000"], ["Tesla  5  716 667"]], { cols: [20, 300, 520] });
  assert.deepEqual(got(huf(["Termék  Mennyiség  Érték", "_  _  HUF"])), [["MSFT", 10, true], ["TSLA", 5, true]]);
  assert.deepEqual(got(huf(["Termék  Mennyiség  Érték"])), [["MSFT", 10, false], ["TSLA", 5, false]], "forints taken for dollars: no match");
  // A value wrapped in a narrow column: "16" over "031,52" is 16 031,52.
  const words = screen([["Termék  Mennyiség  Érték", "_  _  EUR"], ["Microsoft  33  16", "_  _  031,52"]], { cols: [20, 300, 520] });
  const up = words.find((w) => w.text === "16"), low = words.find((w) => w.text === "031,52");
  up.bbox.x0 += low.bbox.x1 - up.bbox.x1; up.bbox.x1 = low.bbox.x1; // right-aligned
  const [w] = m.readHoldings(m.groupRows(words, { detailed: true }), lookup).holdings;
  assert.deepEqual([w.t, w.shares, w.sure, Math.round(w.valueUsd)], ["MSFT", 33, true, 17635]);
});

test("Text recognition: tiles of a tall screenshot, groups of boxes, words with their own extent", async () => {
  const p = await import("../assets/js/ppocr.js");
  const tiles = p.tilesOf(2532, 960 / 1170);
  assert.ok(tiles.length > 1);
  assert.deepEqual([tiles[0].top, tiles[0].lo, tiles.at(-1).bottom, tiles.at(-1).hi], [0, -Infinity, 2532, Infinity]);
  for (let i = 1; i < tiles.length; i++) {
    assert.equal(tiles[i].lo, tiles[i - 1].hi, "every box belongs to one tile (by its middle)");
    assert.ok(tiles[i].lo - tiles[i].top >= 70 && tiles[i - 1].bottom - tiles[i - 1].hi >= 70, "and is whole there");
  }
  assert.equal(p.tilesOf(126, 2).length, 1, "a strip is searched whole");
  const boxes = [{ x0: 0, x1: 400, y0: 0, y1: 40 }, { x0: 0, x1: 40, y0: 50, y1: 90 }, { x0: 0, x1: 100, y0: 100, y1: 140 }];
  assert.deepEqual(p.batchesOf({ w: 1000, h: 1000 }, boxes, 2).map((b) => b.map((x) => x.x1)), [[40, 100], [400]], "similar shapes together");
  // A read box -> words, split at spaces, each with its own extent (not past half way to the next word).
  const chars = [..."AB 12"].map((c, i) => ({ c, x: 10 + i * 10, p: 0.9 }));
  const ws = p.boxWords({ x0: 0, x1: 70, y0: 0, y1: 20 }, { chars });
  assert.deepEqual(ws.map((x) => [x.text, x.confidence, Math.round(x.bbox.x0), Math.round(x.bbox.x1)]), [["AB", 90, 4, 26], ["12", 90, 34, 56]]);
});

test("Search: tickers and names, typos ('trsla' → Tesla), size breaks ties", async () => {
  const { typoDistance, prepareSearch, searchCompanies, scoreAll, STRONG } = await import("../assets/js/search.js");
  assert.equal(typoDistance("trsla", "tesla"), 0.5, "neighbouring key");
  assert.equal(typoDistance("tsela", "tesla"), 0.5, "swapped letters");
  assert.equal(typoDistance("aple", "apple"), 0.5, "doubled letter typed once");
  assert.equal(typoDistance("nvdia", "nvidia"), 1, "missing letter");
  assert.equal(typoDistance("abcdef", "uvwxyz", 2), Infinity);
  const items = prepareSearch([
    { t: "TSLA", n: "Tesla, Inc.", mc: 1.2e12 }, { t: "TSLL", n: "Direxion Daily TSLA Bull 2X Shares", mc: 5e9 },
    { t: "AAPL", n: "Apple Inc.", mc: 4e12 }, { t: "APLE", n: "Apple Hospitality REIT, Inc.", mc: 3e9 },
    { t: "NVDA", n: "NVIDIA CORP", mc: 4e12 }, { t: "GOOGL", n: "Alphabet Inc. Class A", mc: 3e12 },
    { t: "KO", n: "Coca-Cola Co", mc: 3e11 }, { t: "T", n: "AT&T Inc.", mc: 2e11 }, { t: "JPM", n: "JPMorgan Chase & Co", mc: 8e11 },
  ]);
  const top = (q) => searchCompanies(items, q, 3).map((r) => r.t);
  assert.equal(top("trsla")[0], "TSLA");
  assert.equal(top("tesla")[0], "TSLA");
  assert.deepEqual(top("aple").slice(0, 2), ["APLE", "AAPL"], "the exact ticker first, then Apple");
  assert.equal(top("apple")[0], "AAPL");
  assert.equal(top("nvdia")[0], "NVDA");
  assert.equal(top("google")[0], "GOOGL");
  assert.equal(top("coca kola")[0], "KO");
  assert.equal(top("jp morgan")[0], "JPM");
  assert.equal(top("t")[0], "T");
  assert.deepEqual(top("ts"), ["TSLA", "TSLL"], "short queries: prefixes only, no typo matches");
  const sc = scoreAll(items, "trsla");
  assert.ok(sc.get("TSLA") > 0 && sc.get("TSLA") < STRONG, "a typo match is weaker than an exact one");
  assert.ok(scoreAll(items, "tesla").get("TSLA") >= STRONG);
});

test("European ETFs: listings with currency, month-end closes from justETF and Nasdaq, search by ticker", async () => {
  const { UCITS, monthlyCloses, nasdaqMonthlyRows } = await import("../scripts/ucits.mjs");
  const keys = new Set(UCITS.map((e) => e.t));
  assert.equal(keys.size, UCITS.length, "every listing has its own key");
  const vuag = UCITS.find((e) => e.t === "VUAG:LSE");
  assert.deepEqual([vuag.dt, vuag.ex, vuag.cur, vuag.isin], ["VUAG", "LSE", "GBP", "IE00BFMXXD54"]);
  assert.ok(UCITS.every((e) => /^[A-Z]{2}[A-Z0-9]{10}$/.test(e.isin) && ["USD", "GBP", "EUR"].includes(e.cur)));
  const series = [{ date: "2026-09-29", value: { raw: 100 } }, { date: "2026-09-30", value: { raw: 101 } }, { date: "2026-10-31", value: { raw: 99.5 } }, { date: "2026-11-23", value: { raw: 107.98 } }];
  assert.deepEqual(monthlyCloses(series), [["2026-09", 101], ["2026-10", 99.5], ["2026-11", 107.98]]);
  const rows = [{ date: "11/20/2026", close: "635.54" }, { date: "10/31/2026", close: "$680.10" }, { date: "10/30/2026", close: "678.00" }, { date: "09/30/2026", close: "1,650.00" }];
  assert.deepEqual(nasdaqMonthlyRows(rows), [["2026-09", 1650], ["2026-10", 680.1], ["2026-11", 635.54]]);
  const { prepareSearch, searchCompanies } = await import("../assets/js/search.js");
  const items = prepareSearch([{ t: "VUAG:LSE", dt: "VUAG", n: "Vanguard S&P 500 UCITS ETF (USD) Accumulating", mc: 1e11 }, { t: "VOO", n: "Vanguard S&P 500 ETF", mc: 9e11 }, { t: "VUG", n: "Vanguard Growth ETF", mc: 2e11 }]);
  assert.equal(searchCompanies(items, "vuag")[0].t, "VUAG:LSE", "a European listing is found by its ticker");
  assert.equal(searchCompanies(items, "voo")[0].t, "VOO");
});

test("Donut chart: one slice per part, shares in the legend", async () => {
  const { donutChart } = await import("../assets/js/charts.js");
  const html = donutChart("By holding", [{ label: "AAPL", value: 0.5 }, { label: "VUAG", value: 0.3 }, { label: "Other", value: 0.2 }, { label: "Zero", value: 0 }], (f) => `${Math.round(f * 100)}%`, "3");
  assert.equal((html.match(/<path /g) || []).length, 3, "empty parts are left out");
  assert.match(html, /AAPL[\s\S]*50%[\s\S]*VUAG[\s\S]*30%/);
  assert.equal(donutChart("Empty", [], String), "");
  assert.equal((donutChart("One", [{ label: "VOO", value: 1 }], String).match(/<path /g) || []).length, 1, "a single part is a full ring");
});

// ---------- Engine 2.1: calibrated TeraScore ----------

const yr21 = (year, extra = {}) => ({ year, periodEnd: `${year}-12-31`, revenue: 1000, costOfRevenue: 500, grossProfit: 500, operatingIncome: 200, pretaxIncome: 190,
  incomeTaxExpense: 40, interestExpense: 10, netIncome: 150, depreciationAndAmortization: 50, operatingCashFlow: 230, capex: 60, shareBasedCompensation: 20,
  dividendsPaid: 40, buybacks: 30, totalAssets: 2000, currentAssets: 800, cash: 300, inventory: 100, accountsReceivable: 150, totalLiabilities: 900,
  currentLiabilities: 400, totalDebt: 400, equity: 1100, retainedEarnings: 700, goodwill: 100, sharesDiluted: 100, epsDiluted: 1.5, ...extra });

test("Engine 2.1: TeraScore = 50 + Σ weight × (score − 50); an unscored area counts as 50 at most", async () => {
  const { overallBreakdown, OVERALL_WEIGHTS, MISSING_DIMENSION_SCORE } = await import("../assets/js/scoring.js");
  const a = analyze({ sector: "industrials", annual: [2020, 2021, 2022, 2023, 2024, 2025].map((y) => yr21(y, { revenue: 1000 + (y - 2020) * 60 })) });
  assert.ok(a.ok && Number.isFinite(a.scores.overall));
  const sum = 50 + a.breakdown.reduce((s, x) => s + x.contribution, 0);
  assert.equal(Math.round(sum), a.scores.overall, "contributions add up to the TeraScore");
  assert.ok(Math.abs(a.breakdown.reduce((s, x) => s + x.weight, 0) - 1) < 1e-9, "weights renormalised over the areas that apply");
  // A missing area: counted at MISSING_DIMENSION_SCORE, not at the company's own average.
  const defs = PROFILES.general;
  const scores = Object.fromEntries(Object.keys(OVERALL_WEIGHTS).map((k) => [k, 80]));
  const full = overallBreakdown(defs, scores);
  assert.equal(full.score, 80);
  const gap = overallBreakdown(defs, { ...scores, cashFlow: null });
  assert.equal(MISSING_DIMENSION_SCORE, 50);
  assert.equal(gap.score, Math.round(80 - OVERALL_WEIGHTS.cashFlow * (80 - MISSING_DIMENSION_SCORE)), "a strong company with a gap moves towards neutral");
  assert.ok(gap.items.find((x) => x.key === "cashFlow").missing);
  const weak = overallBreakdown(defs, { ...Object.fromEntries(Object.keys(OVERALL_WEIGHTS).map((k) => [k, 30])), cashFlow: null });
  assert.equal(weak.score, 30, "a gap never lifts a weak company");
  // Banks: areas that do not apply (no cash-flow or liquidity scoring) are not counted as missing.
  const bank = overallBreakdown(PROFILES.financial, { ...scores, cashFlow: null, liquidity: null });
  assert.equal(bank.score, 80);
  assert.ok(!bank.items.some((x) => x.key === "cashFlow" || x.key === "liquidity"));
});

test("Engine 2.1: risk rises with warning flags on a saturating curve, never above 100", async () => {
  const { riskFrom } = await import("../assets/js/scoring.js");
  assert.equal(riskFrom(70, 0), 30);
  assert.ok(riskFrom(70, 10) > riskFrom(70, 4) && riskFrom(70, 4) > 30);
  assert.ok(riskFrom(10, 60) < 100 && riskFrom(10, 60) > riskFrom(10, 40), "the riskiest still differ");
  assert.ok(riskFrom(40, 40) < riskFrom(20, 40), "safer fundamentals keep lower risk at equal flags");
  assert.equal(riskFrom(0, 0), 100);
  assert.equal(riskFrom(100, 0), 0);
});

test("Engine 2.1: margins scored on a 3-year basis; cash runway caps liquidity; net cash of a loss-maker scores 50", async () => {
  const { SMOOTH_PRIOR_WEIGHT, NET_CASH_LOSS_SCORE } = await import("../assets/js/scoring.js");
  const steady = [2021, 2022, 2023].map((y) => yr21(y, { operatingIncome: 100 }));
  const jump = analyze({ sector: "industrials", annual: [...steady, yr21(2024, { operatingIncome: 300 })] });
  const om = jump.parts.profitability.find((p) => p.key === "operatingMargin");
  assert.equal(om.value, 0.3);
  assert.ok(Math.abs(om.basis - ((1 - SMOOTH_PRIOR_WEIGHT) * 0.3 + SMOOTH_PRIOR_WEIGHT * 0.1)) < 1e-9, "60% latest + 40% two prior years");
  // A cash burner with a big current ratio but little runway: liquidity is capped by the runway.
  const burn = (y) => yr21(y, { operatingIncome: -300, pretaxIncome: -300, netIncome: -300, operatingCashFlow: -250, capex: 50, cash: 400, currentAssets: 500,
    inventory: 0, accountsReceivable: 50, currentLiabilities: 100, totalDebt: 0, interestExpense: 0, dividendsPaid: 0, buybacks: 0, epsDiluted: -3 });
  const b = analyze({ sector: "healthcare", annual: [2021, 2022, 2023, 2024].map(burn) });
  assert.ok(Math.abs(b.metrics.cashRunway - 450 / 300) < 1e-9, "(current assets − receivables) / burn");
  const cap = b.parts.liquidity.find((p) => p.key === "cashRunway");
  assert.ok(cap && cap.cap && cap.weight === 0);
  assert.equal(b.scores.liquidity, cap.score);
  assert.ok(b.scores.liquidity < 50, `liquidity ${b.scores.liquidity}`);
  const nde = b.parts.balanceSheet.find((p) => p.key === "netDebtToEbitda");
  assert.equal(nde.score, NET_CASH_LOSS_SCORE);
  assert.ok(nde.netCashLoss);
  // A profitable company with net cash keeps the full score and has no runway cap.
  const rich = analyze({ sector: "industrials", annual: [2021, 2022, 2023, 2024].map((y) => yr21(y, { totalDebt: 0, cash: 900 })) });
  assert.equal(rich.parts.balanceSheet.find((p) => p.key === "netDebtToEbitda").score, 100);
  assert.ok(!rich.parts.liquidity.some((p) => p.key === "cashRunway"));
});

test("Engine 2.1: capex reported under a company's own element is estimated (own ratio, else depreciation)", async () => {
  const { fillGaps, dividendProfile } = await import("../assets/js/scoring.js");
  const years = [yr21(2021, { capex: 50 }), yr21(2022, { capex: 70 }), yr21(2023, { capex: null, freeCashFlow: null }), yr21(2024, { capex: null, freeCashFlow: null })];
  const f = fillGaps({ annual: years }, "general");
  assert.ok(f.estimated.includes("capex"));
  assert.ok(Math.abs(f.company.annual[3].capex - 60) < 1e-9, "median capex/revenue of the nearest reporting years × revenue");
  assert.ok(Math.abs(f.company.annual[3].freeCashFlow - 170) < 1e-9);
  const none = fillGaps({ annual: years.map((y) => ({ ...y, capex: null, freeCashFlow: null })) }, "general");
  assert.equal(none.company.annual[3].capex, 50, "no year with capex: depreciation and amortisation");
  assert.deepEqual(fillGaps({ annual: years }, "financial").estimated, [], "not for banks and insurers");
  const a = analyze({ sector: "industrials", annual: years });
  assert.ok(Number.isFinite(a.scores.cashFlow), "cash-flow quality is scored with the estimate");
  assert.ok(a.estimated.includes("capex"));
  const d = dividendProfile({ annual: years }, a);
  assert.ok(Number.isFinite(d.parts.fcfPayout));
});

test("Engine 2.1: dividend safety includes share-price stability; languages cover the new parts", async () => {
  const { dividendProfile, DIVIDEND_WEIGHTS } = await import("../assets/js/scoring.js");
  assert.ok(Math.abs(Object.values(DIVIDEND_WEIGHTS).reduce((s, x) => s + x, 0) - 1) < 1e-9);
  const prices = { data: Array.from({ length: 40 }, (_, i) => [`${2023 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, 100 + i]) };
  const c = { sector: "industrials", prices, annual: [2020, 2021, 2022, 2023, 2024, 2025].map((y) => yr21(y, { dividendsPaid: 40 + (y - 2020) * 2 })) };
  const a = analyze(c);
  const d = dividendProfile(c, a);
  assert.equal(d.parts.priceStability, a.scores.marketRisk);
  for (const [code, dict] of Object.entries(LANGS)) {
    for (const k of Object.keys(DIVIDEND_WEIGHTS)) assert.ok(dict.dividend.parts[k] && dict.dividend.partsText[k], `${code}: dividend.${k}`);
    assert.ok(dict.dq.est.capex, `${code}: dq.est.capex`);
    for (const k of ["bdTitle", "bdNote", "bdMissing", "riskExplain", "capLabel", "basis3y", "netCashLoss", "yearsUnit"]) assert.ok(dict.ui[k], `${code}: ui.${k}`);
    for (const k of ["{f}", "{m}", "{c}", "{w}"]) assert.ok(dict.ui.riskExplain.includes(k), `${code}: riskExplain ${k}`);
  }
});

test("Backtest: rank correlation, AUC and a point-in-time panel", async () => {
  const { spearman, auc, backtest } = await import("../scripts/backtest.mjs");
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  const s = Array.from({ length: 100 }, (_, i) => i);
  assert.equal(auc(s, s.map((x) => x >= 50)), 1);
  assert.equal(auc(s, s.map((x) => x < 50)), 0);
  assert.equal(auc([1, 2], [true, false]), null, "too few cases");
  // Ten companies, 2018–2025 reports, monthly prices: better fundamentals, better path.
  const months = []; for (let y = 2020; y <= 2026; y++) for (let m = 1; m <= 12; m++) months.push(`${y}-${String(m).padStart(2, "0")}`);
  const companies = Array.from({ length: 60 }, (_, k) => {
    const q = k / 59; // quality 0…1
    const annual = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025].map((y) => yr21(y, { operatingIncome: -100 + 400 * q, netIncome: -120 + 360 * q, pretaxIncome: -110 + 380 * q,
      operatingCashFlow: -80 + 400 * q, epsDiluted: (-120 + 360 * q) / 100 }));
    const data = months.map((m, i) => [m, 50 * Math.exp(i * (q - 0.5) * 0.02)]);
    return { ticker: `T${k}`, name: `T${k}`, sector: "industrials", annual, prices: { data }, market: { marketCap: 5e9 * data.at(-1)[1] / 50 } };
  });
  const out = backtest(companies, null);
  assert.ok(out.observations > 0 && out.formationDates > 0);
  assert.ok(out.rankIC > 0.5, `IC ${out.rankIC}`);
  assert.equal(out.quintiles.length, 5);
  assert.ok(out.quintiles[4].excess > out.quintiles[0].excess);
  assert.ok(out.fundamental.years > 0);
});

test("Successor registrant: the predecessor's years are added, the successor's own figures win", () => {
  const flow = (start, end, val, form, filed, fp) => ({ start, end, val, form, filed, fp });
  const inst = (end, val, form, filed) => ({ end, val, form, filed });
  // The company until the reorganization (old CIK): three annual reports and a first quarter.
  const before = { entityName: "Exxon Mobil Corporation", facts: { "us-gaap": {
    Revenues: { units: { USD: [flow("2023-01-01", "2023-12-31", 340, "10-K", "2024-02-28", "FY"), flow("2024-01-01", "2024-12-31", 350, "10-K", "2025-02-19", "FY"),
      flow("2025-01-01", "2025-12-31", 330, "10-K", "2026-02-18", "FY"), flow("2026-01-01", "2026-03-31", 80, "10-Q", "2026-05-04", "Q1"), flow("2025-01-01", "2025-03-31", 82, "10-Q", "2026-05-04", "Q1")] } },
    NetIncomeLoss: { units: { USD: [flow("2023-01-01", "2023-12-31", 36, "10-K", "2024-02-28", "FY"), flow("2024-01-01", "2024-12-31", 34, "10-K", "2025-02-19", "FY"), flow("2025-01-01", "2025-12-31", 30, "10-K", "2026-02-18", "FY")] } },
    Assets: { units: { USD: [inst("2024-12-31", 450, "10-K", "2025-02-19"), inst("2025-12-31", 460, "10-K", "2026-02-18")] } },
  } } };
  // The new holding company (new CIK): its first reports, with the comparative periods of the year before.
  const after = { entityName: "ExxonMobil Holdings Corporation", facts: { "us-gaap": {
    Revenues: { units: { USD: [flow("2026-01-01", "2026-09-30", 250, "10-Q", "2026-11-02", "Q3"), flow("2025-01-01", "2025-09-30", 248, "10-Q", "2026-11-02", "Q3"),
      flow("2026-07-01", "2026-09-30", 85, "10-Q", "2026-11-02", "Q3"), flow("2025-07-01", "2025-09-30", 83, "10-Q", "2026-11-02", "Q3")] } },
    NetIncomeLoss: { units: { USD: [flow("2026-01-01", "2026-09-30", 24, "10-Q", "2026-11-02", "Q3"), flow("2025-01-01", "2025-09-30", 23, "10-Q", "2026-11-02", "Q3")] } },
    Assets: { units: { USD: [inst("2026-09-30", 470, "10-Q", "2026-11-02"), inst("2025-12-31", 461, "10-Q", "2026-11-02")] } },
  } } };
  // Alone, the new registrant has no annual report: no TeraScore (as ExxonMobil on 25 Nov 2026).
  assert.equal(parseCompanyFacts(after).annual.length, 0);
  const merged = mergeCompanyFacts(after, before);
  assert.equal(merged.entityName, "ExxonMobil Holdings Corporation");
  const p = parseCompanyFacts(merged);
  assert.deepEqual(p.annual.map((y) => y.year), [2023, 2024, 2025]);
  assert.equal(p.annual[2].revenue, 330);
  // The balance sheet of the same date: the successor's later filing wins (461, not 460).
  assert.equal(p.annual[2].totalAssets, 461);
  // Trailing twelve months to the successor's latest quarter: FY 2025 + 9 months 2026 − 9 months 2025.
  assert.equal(p.ttm.periodEnd, "2026-09-30");
  assert.equal(p.ttm.revenue, 330 + 250 - 248);
  assert.equal(p.ttm.netIncome, 30 + 24 - 23);
  assert.equal(p.latestBalance.totalAssets, 470);
  // Nothing to add, or nothing of the successor's own.
  assert.equal(mergeCompanyFacts(after, null), after);
  assert.equal(mergeCompanyFacts(null, before), before);
  // The inputs are not changed.
  assert.equal(after.facts["us-gaap"].Revenues.units.USD.length, 4);
});

test("Successor registrant: the predecessor is found from the table, an earlier run or the ticker's former CIK", () => {
  assert.equal(PREDECESSORS["0002115436"], "0000034088");
  assert.equal(predecessorCik("0002115436", null, "ExxonMobil Holdings Corp"), "0000034088");
  assert.equal(nameKey("Exxon Mobil Corp"), nameKey("ExxonMobil Holdings Corp"));
  assert.equal(nameKey("Columbia Financial, Inc./MD/"), nameKey("COLUMBIA FINANCIAL, INC."));
  const year = [{ year: 2025, revenue: 1 }];
  // The ticker moves to a new CIK of the same company: the former one is the predecessor.
  assert.equal(predecessorCik("0002200000", { cik: "0000012345", name: "Acme Widgets Inc", annual: year }, "Acme Widgets Holdings, Inc."), "0000012345");
  // Kept by the next runs.
  assert.equal(predecessorCik("0002200000", { cik: "0002200000", name: "Acme Widgets Holdings, Inc.", predecessorCik: "0000012345" }, "Acme Widgets Holdings, Inc."), "0000012345");
  // A ticker taken over by another company, a former registrant without annual reports, no earlier file.
  assert.equal(predecessorCik("0002200000", { cik: "0000012345", name: "Acme Widgets Inc", annual: year }, "Zenith Biotherapeutics Corp"), null);
  assert.equal(predecessorCik("0002200000", { cik: "0000012345", name: "Acme Widgets Inc", annual: [] }, "Acme Widgets Holdings, Inc."), null);
  assert.equal(predecessorCik("0002200000", null, "Acme Widgets Holdings, Inc."), null);
  assert.equal(predecessorCik("0000320193", { cik: "0000320193", name: "Apple Inc.", annual: year }, "Apple Inc."), null);
});

test("Portfolio: gain against the purchase price, also for a European listing; holdings without one left out", async () => {
  const { portfolioSummary } = await import("../assets/js/portfolio.js");
  const p = portfolioSummary([
    { t: "A", shares: 10, cost: 80, row: { px: 100 } },
    { t: "B", shares: 5, row: { px: 20 } },
    { t: "U", shares: 2, cost: 90, row: { ucits: true, etf: true, px: 120, pxLocal: 100, cur: "EUR" } },
  ]);
  const [a, b, u] = p.positions;
  assert.equal(a.invested, 800); assert.equal(a.gain, 200); assert.equal(a.gainPct, 0.25);
  assert.equal(b.gain, null);
  // 90 EUR bought, 100 EUR now, at today's 1.2 dollars per euro.
  assert.equal(u.invested, 216); assert.equal(Math.round(u.gain), 24); assert.ok(Math.abs(u.gainPct - 1 / 9) < 1e-9);
  assert.equal(p.invested, 1016); assert.equal(Math.round(p.gain), 224); assert.equal(p.gainCount, 2);
  assert.equal(portfolioSummary([{ t: "B", shares: 5, row: { px: 20 } }]).gain, null);
});

test("Portfolio: the S&P 500 over the same period, on the same chart points", async () => {
  const { benchMove } = await import("../assets/js/portfolio.js");
  const today = "2026-11-25";
  const bench = { now: 110, dc: 1, daily: [["2026-11-17", 100], ["2026-11-18", 102], ["2026-11-24", 108]], monthly: [["2026-09", 95], ["2026-10", 105]] };
  const w = benchMove({ id: "1w", from: "2026-11-18" }, [["2026-11-18", 1000], ["2026-11-24", 1050], [today, 1100]], bench, { today });
  assert.ok(Math.abs(w.pct - (110 / 102 - 1)) < 1e-12);
  // Scaled to the portfolio's first value: 1000 × 108/102 on the 24th, 1000 × 110/102 today.
  assert.deepEqual(w.line.map((v) => Math.round(v)), [1000, 1059, 1078]);
  assert.ok(Math.abs(benchMove({ id: "1d" }, [], bench, { today }).pct - 0.01) < 1e-12);
  // Month-end points (max): the month's close, carried over gaps.
  const m = benchMove({ id: "max", from: "2026-09-30" }, [["2026-09", 500], ["2026-10", 520], [today, 560]], bench, { today });
  assert.ok(Math.abs(m.pct - (110 / 95 - 1)) < 1e-12);
  assert.deepEqual(m.line.map((v) => Math.round(v)), [500, 553, 579]);
  assert.equal(benchMove({ id: "1w", from: "2026-11-18" }, [], null, { today }), null);
});

test("Portfolio risk: volatility, each holding's share of the risk (adds up to 100%), independent holdings", async () => {
  const { riskBreakdown } = await import("../assets/js/portfolio.js");
  const days = [];
  for (const d = new Date("2025-11-03T12:00:00Z"); days.length < 250; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10));
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  let a = 100, c = 100;
  const A = [], B = [], C = [];
  for (const k of days) { a *= 1 + rnd() * 0.04; c *= 1 + rnd() * 0.02; A.push([k, a]); B.push([k, a * 3]); C.push([k, c]); }
  const series = new Map([["A", { daily: A }], ["B", { daily: B }], ["C", { daily: C }], ["N", { daily: A.slice(-30) }]]);
  // Two holdings that move together are worth one.
  const same = riskBreakdown([{ t: "A", value: 500 }, { t: "B", value: 500 }], series, { today: "2026-11-25" });
  assert.ok(Math.abs(same.independent - 1) < 1e-6);
  assert.ok(Math.abs(same.corr - 1) < 1e-6);
  // Unrelated holdings: more than one; the shares of the risk add up to 100%; a young listing is left out.
  const mix = riskBreakdown([{ t: "A", value: 500 }, { t: "C", value: 500 }, { t: "N", value: 100 }], series, { today: "2026-11-25", bench: { daily: A } });
  assert.ok(mix.independent > 1.3 && mix.independent < 2);
  assert.ok(Math.abs(mix.items.reduce((s, x) => s + x.share, 0) - 1) < 1e-9);
  assert.equal(mix.items[0].t, "A"); // the more volatile one carries more of the risk than its half of the value
  assert.ok(mix.items[0].share > 0.5);
  assert.deepEqual(mix.missing, ["N"]);
  assert.ok(mix.vol > 0 && mix.vol < mix.benchVol);
  assert.equal(riskBreakdown([{ t: "N", value: 1 }], series, { today: "2026-11-25" }).vol, null);
  // The largest fall: of the holdings together (today's holdings at the past closes) and of the S&P 500.
  assert.ok(mix.drawdown.pct < 0 && mix.drawdown.from < mix.drawdown.to);
  assert.ok(mix.benchDrawdown.pct <= mix.drawdown.pct + 1e-12, "A alone falls deeper than A and C together");
  assert.ok(Math.abs(same.drawdown.pct - riskBreakdown([{ t: "A", value: 1 }], series, { today: "2026-11-25" }).drawdown.pct) < 1e-9, "a holding three times the price moves the same");
});

test("Largest fall: from a high to a later low, not a low before the high", async () => {
  const { maxDrawdown } = await import("../assets/js/portfolio.js");
  const d = ["d1", "d2", "d3", "d4", "d5", "d6"];
  assert.deepEqual(maxDrawdown(d, [100, 120, 90, 110, 130, 117]), { pct: 90 / 120 - 1, from: "d2", to: "d3" });
  assert.deepEqual(maxDrawdown(d, [50, 60, 70, 80, 90, 100]), { pct: 0, from: null, to: null }, "only rising");
  assert.deepEqual(maxDrawdown(d.slice(0, 3), [100, null, 80]), { pct: 80 / 100 - 1, from: "d1", to: "d3" }, "a missing close is skipped");
});

test("Several portfolios: switching keeps each one's holdings and targets; new, try-out, rename, delete", async () => {
  const { bookOf, bookSwitch, bookAdd, bookRemove, bookRename } = await import("../assets/js/portfolio.js");
  // No book yet: one portfolio without a name (its holdings are the ones stored as before).
  const b0 = bookOf(null);
  assert.deepEqual(b0, { active: "p1", list: [{ id: "p1", name: "" }] });
  assert.deepEqual(bookOf({ active: "x", list: [{ id: "a", name: "A" }] }).active, "a", "an unknown active one: the first");
  const mine = { holdings: [{ t: "AAPL", shares: 3 }], targets: { AAPL: 100 } };
  // A try-out portfolio: shown at once, empty; the first one keeps its holdings in the book.
  const r1 = bookAdd(b0, { id: "p2", name: "Try-out 1", trial: true }, mine);
  assert.deepEqual(r1.holdings, []);
  assert.deepEqual(r1.targets, {});
  assert.equal(r1.book.active, "p2");
  assert.deepEqual(r1.book.list, [{ id: "p1", name: "", ...mine }, { id: "p2", name: "Try-out 1", trial: true }]);
  // Back to the first: its holdings and targets come back, the try-out keeps its own.
  const trial = { holdings: [{ t: "KO", shares: 10, cost: 60 }], targets: {} };
  const r2 = bookSwitch(r1.book, "p1", trial);
  assert.deepEqual([r2.holdings, r2.targets], [mine.holdings, mine.targets]);
  assert.deepEqual(r2.book.list, [{ id: "p1", name: "" }, { id: "p2", name: "Try-out 1", trial: true, ...trial }]);
  assert.equal(bookSwitch(r2.book, "p1", mine), null, "the one shown: nothing to change");
  assert.equal(bookSwitch(r2.book, "nope", mine), null);
  // Renamed; then deleted: the other one is shown with its holdings.
  const named = bookRename(r2.book, "Main");
  assert.equal(named.list[0].name, "Main");
  const r3 = bookRemove(named);
  assert.deepEqual(r3.book, { active: "p2", list: [{ id: "p2", name: "Try-out 1", trial: true }] });
  assert.deepEqual(r3.holdings, trial.holdings);
  // The last one is only emptied, its name reset.
  assert.deepEqual(bookRemove(r3.book), { book: { active: "p2", list: [{ id: "p2", name: "" }] }, holdings: [], targets: {} });
});

test("Price alerts: reached at or past the price, once; kept a week, then dropped", async () => {
  const { checkPriceAlerts, alertOp } = await import("../assets/js/portfolio.js");
  const px = { AAPL: 180, KO: 70, NVDA: null };
  const priceOf = (tk) => px[tk] ?? null;
  const alerts = [
    { id: "a", t: "AAPL", op: "<", px: 180, at: "2026-12-01" }, // at the price: reached
    { id: "b", t: "AAPL", op: ">", px: 200, at: "2026-12-01" }, // not yet
    { id: "c", t: "KO", op: ">", px: 69.5, at: "2026-12-01" }, // above: reached
    { id: "d", t: "NVDA", op: "<", px: 100, at: "2026-12-01" }, // no price: waits
    { id: "e", t: "KO", op: "<", px: 60, at: "2026-11-01", hit: { at: "2026-12-10", px: 59 } }, // reached 7 days ago: kept
    { id: "f", t: "KO", op: "<", px: 60, at: "2026-11-01", hit: { at: "2026-12-09", px: 59 } }, // 8 days ago: dropped
    { id: "g", t: "KO", op: "=", px: 60 }, // broken: dropped
  ];
  const r = checkPriceAlerts(alerts, priceOf, "2026-12-17");
  assert.equal(r.changed, true);
  assert.deepEqual(r.alerts.map((a) => a.id), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(r.alerts[0].hit, { at: "2026-12-17", px: 180 });
  assert.deepEqual(r.alerts[2].hit, { at: "2026-12-17", px: 70 });
  assert.equal(r.alerts[1].hit, undefined);
  // A reached alert is not checked again, even when the price comes back; a day later the oldest one goes.
  px.AAPL = 190;
  const r2 = checkPriceAlerts(r.alerts, priceOf, "2026-12-17");
  assert.equal(r2.changed, false);
  assert.deepEqual(r2.alerts[0].hit, { at: "2026-12-17", px: 180 });
  assert.deepEqual(checkPriceAlerts(r.alerts, priceOf, "2026-12-18").alerts.map((a) => a.id), ["a", "b", "c", "d"]);
  // The direction of a new alert follows the price now.
  assert.equal(alertOp(150, 180), "<");
  assert.equal(alertOp(200, 180), ">");
  assert.equal(alertOp(150, null), ">");
});

test("Dividend calendar: payment dates of Nasdaq listings, quarterly pattern or yield for the others", async () => {
  const { dividendCalendar } = await import("../assets/js/portfolio.js");
  const today = "2026-11-25";
  const divs = {
    AAPL: [["2025-11-10", "2025-11-13", 0.26], ["2026-02-09", "2026-02-12", 0.26], ["2026-05-11", "2026-05-14", 0.27], ["2026-08-10", "2026-08-13", 0.27], ["2026-11-12", "2026-11-16", 0.27]],
    // An announced special dividend is paid; it does not set the amount of the regular ones.
    COST: [["2025-10-31", "2025-11-14", 1.3], ["2026-01-30", "2026-02-13", 1.3], ["2026-05-01", "2026-05-15", 1.47], ["2026-07-24", "2026-08-07", 1.47], ["2026-10-30", "2026-11-13", 1.47], ["2026-11-24", "2026-12-04", 30]],
  };
  const q = (rows) => rows.map(([periodEnd, dividendsPaid, sharesDiluted]) => ({ periodEnd, dividendsPaid, sharesDiluted }));
  const semi = q([["2025-12-31", 100, 10], ["2026-03-31", 0, 10], ["2026-06-30", 100, 10], ["2026-09-30", 0, null]]);
  const cal = dividendCalendar([
    { t: "AAPL", shares: 10, value: 3500, dy: 0.003, usdPer: 1 },
    { t: "COST", shares: 2, value: 2000, dy: 0.005, usdPer: 1 },
    { t: "SEMI", shares: 1, value: 1000, dy: 0.02, usdPer: 1, quarterly: semi },
    { t: "SPY", shares: 3, value: 2100, dy: 0.012, usdPer: 1 },
    { t: "NONE", shares: 3, value: 2100, dy: null, usdPer: 1 },
  ], divs, { today });
  const month = (ym) => cal.months.find((m) => m.ym === ym);
  assert.deepEqual(cal.months.map((m) => m.ym).slice(0, 2), ["2026-11", "2026-12"]);
  assert.equal(cal.months.length, 12);
  // AAPL: last year's payment months at the latest amount; this month's payment is already paid.
  assert.ok(Math.abs(month("2027-02").items.find((i) => i.t === "AAPL").v - 2.7) < 1e-9);
  assert.equal(month("2026-11").items.some((i) => i.t === "AAPL"), false);
  // COST: the announced special in December, then the regular 1.47.
  assert.ok(Math.abs(month("2026-12").items.find((i) => i.t === "COST").v - 60) < 1e-9);
  assert.ok(Math.abs(month("2027-05").items.find((i) => i.t === "COST").v - 2.94) < 1e-9);
  // SEMI: the yield's year (20) spread over the quarters that paid (Oct–Dec, Apr–Jun); SPY: evenly.
  const semiTotal = cal.months.reduce((s, m) => s + (m.items.find((i) => i.t === "SEMI")?.v || 0), 0);
  assert.ok(Math.abs(semiTotal - 20) < 1e-9);
  assert.equal(month("2027-02").items.some((i) => i.t === "SEMI"), false);
  assert.ok(Math.abs(month("2027-05").items.find((i) => i.t === "SPY").v - 2.1) < 1e-9);
  assert.equal(month("2027-05").items.find((i) => i.t === "SPY").known, false);
  assert.deepEqual(cal.byT.map((x) => [x.t, x.how]), [["AAPL", "dates"], ["COST", "dates"], ["SEMI", "quarters"], ["SPY", "yield"]]);
});

test("Dividend store: days to read, merging a day, cuts from payments or quarterly cash dividends", async () => {
  const { usDate, daysToRead, mergeDay, pruneDividends, dividendCut } = await import("../scripts/dividends.mjs");
  const now = new Date("2026-11-25T12:00:00Z");
  assert.equal(usDate("11/16/2026"), "2026-11-16");
  assert.equal(usDate("N/A"), null);
  const all = daysToRead({}, now);
  assert.equal(all[0], "2025-10-21");
  assert.ok(all.every((d) => ![0, 6].includes(new Date(d).getUTCDay())));
  // Read days are skipped, except the last week and the coming days, read again after 20 hours.
  const read = Object.fromEntries(all.map((d) => [d, "2026-11-25T06:00:00Z"]));
  assert.deepEqual(daysToRead(read, now), []);
  read["2026-11-24"] = "2026-11-24T06:00:00Z"; read["2026-06-01"] = "2026-06-01T06:00:00Z";
  assert.deepEqual(daysToRead(read, now), ["2026-11-24"]);
  const store = { read: {}, d: { OLD: [["2025-01-02", null, 1]] } };
  mergeDay(store, "2026-11-12", [{ symbol: "AAPL", dividend_Ex_Date: "11/12/2026", payment_Date: "11/16/2026", dividend_Rate: 0.27 }, { symbol: "BRK/B", dividend_Ex_Date: "11/12/2026", payment_Date: "N/A", dividend_Rate: 1 }, { symbol: "X", dividend_Ex_Date: "11/13/2026", dividend_Rate: 1 }]);
  mergeDay(store, "2026-11-12", [{ symbol: "AAPL", dividend_Ex_Date: "11/12/2026", payment_Date: "11/16/2026", dividend_Rate: 0.27 }]);
  pruneDividends(store, now);
  assert.deepEqual(store.d, { AAPL: [["2026-11-12", "2026-11-16", 0.27]] });
  assert.ok(store.read["2026-11-12"]);
  // Cuts: a lower regular payment (a special dividend before it is no cut); quarterly cash dividends by year.
  assert.equal(dividendCut({ list: [["2026-05-01", null, 0.5], ["2026-08-01", null, 0.5], ["2026-11-01", null, 0.25]] }, now), "2026-11-01");
  assert.equal(dividendCut({ list: [["2026-05-01", null, 1.47], ["2026-08-01", null, 1.47], ["2026-10-30", null, 1.47], ["2026-11-24", null, 30]] }, now), null);
  const q = (vals) => vals.map((v, i) => ({ periodEnd: ["2024-12-31", "2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"][i], dividendsPaid: v, sharesDiluted: i === 4 ? null : 100 }));
  assert.equal(dividendCut({ quarterly: q([50, 50, 50, 50, 50, 50, 25, 25]) }, now), "2026-09-30");
  assert.equal(dividendCut({ quarterly: q([50, 0, 50, 50, 100, 0, 50, 50]) }, now), null); // a payment that moved a quarter
  assert.equal(dividendCut({ quarterly: q([50, 250, 50, 50, 50, 50, 50, 50]) }, now), null); // a special dividend last year
  assert.equal(dividendCut({ quarterly: q([0, 900, 0, 0, 0, 0, 0, 0]) }, now), null); // special dividends only
  assert.equal(dividendCut({ quarterly: q([50, 50, 50, 50, 50, 50, 50, 50]).slice(1) }, now), null);
});

test("Top stories: today's news of a large company comes before yesterday's news of the largest one", async () => {
  const { buildStories } = await import("../scripts/pulse.mjs");
  const now = new Date("2026-11-25T20:00:00Z");
  const rows = [{ t: "NVDA", n: "NVIDIA", mc: 4.5e12, dc: 0.4 }, { t: "DE", n: "Deere", mc: 1.4e11, dc: 1.1 }, { t: "HPQ", n: "HP", mc: 2.5e10, dc: -2 }];
  const news = [
    { t: "NVDA", date: "2026-11-24", at: "2026-11-24T14:00:00Z", items: ["5.02"], kind: "leadership", title: "NVIDIA leadership change", url: "a" },
    { t: "DE", date: "2026-11-25", at: "2026-11-25T11:00:00Z", items: ["2.02"], kind: "results", title: "Deere results", url: "b" },
    { t: "HPQ", date: "2026-11-25", at: "2026-11-25T18:30:00Z", items: ["1.01"], kind: "deal", title: "HP agrees to buy", url: "c" },
  ];
  assert.deepEqual(buildStories({ rows, news, session: { session: "open" }, now }).map((x) => x.t), ["HPQ", "DE", "NVDA"]);
});

test("Top stories at night: the change since yesterday's news uses the last session's price until the history has its close", async () => {
  const { sinceNews } = await import("../scripts/pulse.mjs");
  const now = new Date("2026-11-26T02:03:00Z"); // Wednesday 21:03 in New York, after the after-hours session
  const r = { t: "NTNX", px: 46.46, dc: -14.89 };
  const n = { at: "2026-11-24T21:01:15Z", pb: 54.59, lc: 54.59, lcd: "2026-11-24" };
  assert.equal(sinceNews(r, n, { now, session: "closed" }), -14.89, "the history still ends on the 24th: the kept price of the 25th");
  assert.equal(sinceNews(r, { ...n, lc: 46.5, lcd: "2026-11-25" }, { now, session: "closed" }), -14.82, "once the 25th's close is in the history, that close");
  assert.equal(sinceNews({ t: "X" }, n, { now, session: "closed" }), 0, "without a price of the row, the history's close");
});

test("US calendar: exchange and SEC holidays from their rules", async () => {
  const c = await import("../scripts/us-calendar.mjs");
  const list = (y, f) => { const out = []; for (let d = `${y}-01-01`; d <= `${y}-12-31`; d = c.addDays(d, 1)) if (f(d)) out.push(d.slice(5)); return out; };
  // NYSE's published calendars for 2026 and 2027.
  assert.deepEqual(list(2026, c.marketHoliday), ["01-01", "01-19", "02-16", "04-03", "05-25", "06-19", "07-03", "09-07", "11-26", "12-25"]);
  assert.deepEqual(list(2027, c.marketHoliday), ["01-01", "01-18", "02-15", "03-26", "05-31", "06-18", "07-05", "09-06", "11-25", "12-24"]);
  // Federal holidays: no Good Friday, but Columbus Day and Veterans Day; New Year's Day 2028 (a Saturday) on 31 December 2027.
  assert.deepEqual(list(2027, c.secHoliday), ["01-01", "01-18", "02-15", "05-31", "06-18", "07-05", "09-06", "10-11", "11-11", "11-25", "12-24", "12-31"]);
  assert.equal(c.marketHoliday("2027-12-31"), null, "the exchanges stay open on 31 December when New Year's Day is a Saturday");
  assert.equal(c.easter(2026), "2026-04-05");
  assert.equal(c.nyMoment("2026-11-27", "06:00").toISOString(), "2026-11-27T11:00:00.000Z");
  assert.equal(c.nyMoment("2026-07-06", "06:00").toISOString(), "2026-07-06T10:00:00.000Z", "daylight saving time");
});

test("13F: positions in shares by CUSIP, tickers, and what changed from the quarter before", async () => {
  const m = await import("../scripts/investors.mjs");
  const xml = `<?xml version="1.0"?><ns1:informationTable xmlns:ns1="http://www.sec.gov/edgar/document/thirteenf/informationtable">
    <ns1:infoTable><ns1:nameOfIssuer>APPLE INC</ns1:nameOfIssuer><ns1:titleOfClass>COM</ns1:titleOfClass><ns1:cusip>037833100</ns1:cusip><ns1:value>600000</ns1:value><ns1:shrsOrPrnAmt><ns1:sshPrnamt>3000</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType></ns1:shrsOrPrnAmt><ns1:investmentDiscretion>SOLE</ns1:investmentDiscretion></ns1:infoTable>
    <ns1:infoTable><ns1:nameOfIssuer>APPLE INC</ns1:nameOfIssuer><ns1:titleOfClass>COM</ns1:titleOfClass><ns1:cusip>037833100</ns1:cusip><ns1:value>200000</ns1:value><ns1:shrsOrPrnAmt><ns1:sshPrnamt>1000</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType></ns1:shrsOrPrnAmt><ns1:investmentDiscretion>DFND</ns1:investmentDiscretion></ns1:infoTable>
    <ns1:infoTable><ns1:nameOfIssuer>APPLE INC</ns1:nameOfIssuer><ns1:titleOfClass>COM</ns1:titleOfClass><ns1:cusip>037833100</ns1:cusip><ns1:value>50000</ns1:value><ns1:shrsOrPrnAmt><ns1:sshPrnamt>250</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType></ns1:shrsOrPrnAmt><ns1:putCall>Put</ns1:putCall></ns1:infoTable>
    <ns1:infoTable><ns1:nameOfIssuer>COCA COLA CO</ns1:nameOfIssuer><ns1:titleOfClass>COM</ns1:titleOfClass><ns1:cusip>191216100</ns1:cusip><ns1:value>200000</ns1:value><ns1:shrsOrPrnAmt><ns1:sshPrnamt>2000</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType></ns1:shrsOrPrnAmt></ns1:infoTable>
    <ns1:infoTable><ns1:nameOfIssuer>BERKSHIRE HATHAWAY INC DEL</ns1:nameOfIssuer><ns1:titleOfClass>CL B NEW</ns1:titleOfClass><ns1:cusip>084670702</ns1:cusip><ns1:value>100000</ns1:value><ns1:shrsOrPrnAmt><ns1:sshPrnamt>200</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType></ns1:shrsOrPrnAmt></ns1:infoTable>
    <ns1:infoTable><ns1:nameOfIssuer>SOME BOND</ns1:nameOfIssuer><ns1:titleOfClass>NOTE</ns1:titleOfClass><ns1:cusip>999999AA1</ns1:cusip><ns1:value>90000</ns1:value><ns1:shrsOrPrnAmt><ns1:sshPrnamt>90000</ns1:sshPrnamt><ns1:sshPrnamtType>PRN</ns1:sshPrnamtType></ns1:shrsOrPrnAmt></ns1:infoTable>
  </ns1:informationTable>`;
  const rows = m.parseInfoTable(xml);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[2], { name: "APPLE INC", cls: "COM", cusip: "037833100", value: 50000, shares: 250, type: "SH", putCall: "Put" });
  // Shares only, options and bonds left out; one position per CUSIP.
  const now = m.positionsOf(rows);
  assert.deepEqual([...now.by.keys()], ["037833100", "191216100", "084670702"]);
  assert.deepEqual([now.by.get("037833100").shares, now.by.get("037833100").value, now.total], [4000, 800000, 1100000]);
  // Tickers: the fails-to-deliver symbol (BRK.B written without the dot there), else the only company of that name.
  const fails = "SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY (FAILS)|DESCRIPTION|PRICE\r\n20261102|084670702|BRKB|1200|BERKSHIRE HATHAWAY INC CL B|500.00\r\n20261102|037833100|AAPL|100|APPLE INC|200.00\r\nTrailer record count 2\r\n";
  const cusips = m.cusipsFromFails(fails);
  assert.deepEqual([...cusips], [["084670702", "BRKB"], ["037833100", "AAPL"]]);
  const tickerOf = m.tickerResolver([{ t: "AAPL", n: "Apple Inc." }, { t: "KO", n: "Coca-Cola Co" }, { t: "BRK.B", n: "Berkshire Hathaway Inc" }, { t: "BRK.A", n: "Berkshire Hathaway Inc" }], cusips);
  assert.equal(tickerOf("084670702", "BERKSHIRE HATHAWAY INC DEL"), "BRK.B");
  assert.equal(tickerOf("191216100", "COCA COLA CO"), "KO", "by its name");
  assert.equal(tickerOf("084670108", "BERKSHIRE HATHAWAY INC DEL"), null, "two companies of that name: no guess");
  assert.equal(m.tickerResolver([{ t: "KO", n: "Coca-Cola Co" }, { t: "KO", n: "COCA COLA CO" }], new Map())("191216100", "COCA COLA CO"), "KO", "one company under two names");
  assert.deepEqual(m.failsNames(new Date("2026-01-20T00:00:00Z"), 2), ["cnsfails202601b", "cnsfails202601a", "cnsfails202512b", "cnsfails202512a"]);
  // The quarter before: fewer Apple shares, Coca-Cola split 2:1 meanwhile, a position sold since.
  const before = m.positionsOf(m.parseInfoTable(`<informationTable>
    <infoTable><nameOfIssuer>APPLE INC</nameOfIssuer><cusip>037833100</cusip><value>500000</value><shrsOrPrnAmt><sshPrnamt>3000</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable>
    <infoTable><nameOfIssuer>COCA COLA CO</nameOfIssuer><cusip>191216100</cusip><value>190000</value><shrsOrPrnAmt><sshPrnamt>1000</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable>
    <infoTable><nameOfIssuer>APPLE INC</nameOfIssuer><cusip>BAD</cusip><value>1</value><shrsOrPrnAmt><sshPrnamt>1</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable>
    <infoTable><nameOfIssuer>ACME CORP</nameOfIssuer><cusip>000000AC1</cusip><value>310000</value><shrsOrPrnAmt><sshPrnamt>100</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable>
  </informationTable>`));
  const acme = (cusip, name) => (cusip === "000000AC1" ? "ACME" : tickerOf(cusip, name));
  const c = m.compareQuarters(now, before, acme);
  assert.deepEqual(c.positions.map((p) => [p.t, p.kind, Math.round(p.weight * 1000) / 1000, p.pct != null ? Math.round(p.pct * 1000) / 1000 : null]), [
    ["AAPL", "add", 0.727, 0.333], ["ACME", "sold", 0.31, null], ["KO", "same", 0.182, null], ["BRK.B", "new", 0.091, null],
  ]);
  assert.equal(c.count, 3);
  // The file: the investors, and per ticker who holds it, the largest weight first.
  const out = m.buildInvestors([{ id: "x", name: "X Capital", person: "X", period: "2026-09-30", filed: "2026-11-14", compare: c }], { now: new Date("2026-12-17T00:00:00Z") });
  assert.deepEqual(out.investors[0].buys, [["AAPL", "add", 0.7273, 0.3333], ["BRK.B", "new", 0.0909, null]]);
  assert.deepEqual(out.investors[0].sells, [["ACME", "sold", 0.31, null]]);
  assert.deepEqual(out.investors[0].top.map((x) => x[0]), ["AAPL", "KO", "BRK.B"]);
  assert.deepEqual(out.by.KO, [[0, 0.1818, "same", null]]);
  // A manager whose newest report is more than a quarter older than the newest one is left out.
  const mixed = m.buildInvestors([
    { id: "old", name: "Old", person: "O", period: "2026-03-31", filed: "2026-05-15", compare: c },
    { id: "late", name: "Late", person: "L", period: "2026-06-30", filed: "2026-08-14", compare: c },
    { id: "x", name: "X Capital", person: "X", period: "2026-09-30", filed: "2026-11-14", compare: c },
  ]);
  assert.deepEqual(mixed.investors.map((x) => x.id), ["late", "x"]);
  assert.deepEqual(mixed.by.KO.map((x) => x[0]), [0, 1], "the indexes follow the investors kept");
  assert.equal(m.currentFrom([{ period: "2026-09-30", compare: c }, { period: "2023-12-31", compare: c }]), "2026-06-30");
  assert.equal(m.currentFrom([]), "");
  // The filing list: 13F-HR reports only, one per quarter, newest first; the information table's file.
  const sub = { filings: { recent: { form: ["13F-HR", "4", "13F-HR/A", "13F-HR", "13F-HR"], accessionNumber: ["a3", "x", "a2x", "a2", "a1"], filingDate: ["2026-11-14", "2026-11-01", "2026-09-01", "2026-08-14", "2026-05-15"], reportDate: ["2026-09-30", "", "2026-06-30", "2026-06-30", "2026-03-31"] } } };
  assert.deepEqual(m.latestReports(sub).map((r) => r.accession), ["a3", "a2"]);
  assert.deepEqual(m.filedAfter(sub, "2026-08-14"), ["13F-HR 2026-11-14", "13F-HR/A 2026-09-01"]);
  assert.deepEqual(m.filedAfter(sub, "2026-11-14"), []);
  assert.deepEqual([m.quarterBefore("2026-11-14"), m.quarterBefore("2026-02-14"), m.quarterBefore("2026-04-01"), m.quarterBefore("")], ["2026-09-30", "2025-12-31", "2026-03-31", null]);
  const noDates = { filings: { recent: { ...sub.filings.recent, reportDate: ["", "", "", "", ""] } } };
  assert.deepEqual(m.latestReports(noDates).map((r) => [r.accession, r.period]), [["a3", "2026-09-30"], ["a2", "2026-06-30"]], "periods from the filing dates");
  assert.equal(m.infoTableName({ directory: { item: [{ name: "primary_doc.xml", size: "4000" }, { name: "46994.xml", size: "90000" }, { name: "0001067983-26-000040-index.html" }] } }), "46994.xml");
  assert.equal(m.infoTableName({ directory: { item: [{ name: "primary_doc.xml" }, { name: "form13fInfoTable.xml" }, { name: "other.xml", size: "999999" }] } }), "form13fInfoTable.xml");
});

test("Insider data sets: found from the SEC's page, the period ends with the newest set", async () => {
  const m = await import("../scripts/insider.mjs");
  const html = `<a href="/files/structureddata/data/insider-transactions-data-sets/2026q3_form345.zip">2026 Q3</a>
    <a href='https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2026q2_form345.zip'>2026 Q2</a>
    <a href="/files/insider_transactions_readme.pdf">Readme</a><a href="/files/structureddata/data/insider-transactions-data-sets/2026q3_form345.zip">again</a>`;
  assert.deepEqual(m.dataSetLinks(html), {
    "2026q3": "https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2026q3_form345.zip",
    "2026q2": "https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2026q2_form345.zip",
  });
  assert.deepEqual([m.quarterEnd("2026q3"), m.quarterEnd("2026q4"), m.quarterEnd("2025q1")], ["2026-09-30", "2026-12-31", "2025-03-31"]);
  assert.deepEqual(m.pageLinks(`<a href="/x/cnsfails202611b.zip">b</a><a href="cnsfails202611a.zip">a</a>`, /cnsfails\d{6}[ab]\.zip$/i, "https://www.sec.gov/data/"), ["https://www.sec.gov/x/cnsfails202611b.zip", "https://www.sec.gov/data/cnsfails202611a.zip"]);
});

test("Fresh insider purchases: Form 4 filings of the daily index, officers' and directors' open-market buys", async () => {
  const m = await import("../scripts/form4.mjs");
  assert.equal(m.masterIndexUrl("2026-12-16"), "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/master.20261216.idx");
  assert.equal(m.masterIndexUrl("2026-03-02"), "https://www.sec.gov/Archives/edgar/daily-index/2026/QTR1/master.20260302.idx");
  const idx = `Description:           Master Index of EDGAR Dissemination Feed
Last Data Received:    December 16, 2026

CIK|Company Name|Form Type|Date Filed|Filename
--------------------------------------------------------------------------------
320193|APPLE INC|4|20261216|edgar/data/320193/0000320193-26-000100.txt
1214156|COOK TIMOTHY D|4|20261216|edgar/data/1214156/0000320193-26-000100.txt
320193|APPLE INC|8-K|20261216|edgar/data/320193/0000320193-26-000101.txt
999999|SOME FUND LP|4|20261216|edgar/data/999999/0000999999-26-000001.txt
320193|APPLE INC|4/A|20261216|edgar/data/320193/0000320193-26-000102.txt`;
  const filings = m.form4Filings(idx);
  assert.deepEqual(filings.map((f) => [f.accession, [...f.ciks]]), [["0000320193-26-000100", [320193, 1214156]], ["0000999999-26-000001", [999999]]]);
  const form4 = (code, rel, rows) => `<SEC-DOCUMENT>0000320193-26-000100.txt : 20261216
<TYPE>4
<XML>
<?xml version="1.0"?>
<ownershipDocument>
  <schemaVersion>X0508</schemaVersion>
  <documentType>4</documentType>
  <periodOfReport>2026-12-14</periodOfReport>
  <issuer><issuerCik>0000320193</issuerCik><issuerName>Apple Inc.</issuerName><issuerTradingSymbol>aapl</issuerTradingSymbol></issuer>
  <reportingOwner>
    <reportingOwnerId><rptOwnerCik>0001214156</rptOwnerCik><rptOwnerName>Doe Jane &amp; Co</rptOwnerName></reportingOwnerId>
    <reportingOwnerRelationship>${rel}</reportingOwnerRelationship>
  </reportingOwner>
  <aff10b5One>0</aff10b5One>
  <nonDerivativeTable>${rows.map(([d, c, sh, px, ad = "A"]) => `
    <nonDerivativeTransaction>
      <securityTitle><value>Common Stock</value></securityTitle>
      <transactionDate><value>${d}</value></transactionDate>
      <transactionCoding><transactionFormType>4</transactionFormType><transactionCode>${c}</transactionCode><equitySwapInvolved>0</equitySwapInvolved></transactionCoding>
      <transactionAmounts>
        <transactionShares><value>${sh}</value><footnoteId id="F1"/></transactionShares>
        <transactionPricePerShare>${px == null ? `<footnoteId id="F2"/>` : `<value>${px}</value>`}</transactionPricePerShare>
        <transactionAcquiredDisposedCode><value>${ad}</value></transactionAcquiredDisposedCode>
      </transactionAmounts>
    </nonDerivativeTransaction>`).join("")}
  </nonDerivativeTable>
</ownershipDocument>
</XML>
</SEC-DOCUMENT>`;
  const text = form4("P", "<isDirector>1</isDirector><isOfficer>1</isOfficer><officerTitle>Chairman &amp; CEO</officerTitle>", [
    ["2026-12-12", "P", "1,000", "150.00"], ["2026-12-12", "P", 500, "153.00"], ["2026-12-14", "P", 200, "160"], ["2026-12-14", "S", 900, "161"], ["2026-12-14", "P", 50, null], ["2026-12-15", "M", 10, "1"],
  ]);
  assert.deepEqual(m.form4Purchases(text), { cik: 320193, symbol: "AAPL", rows: [
    { d: "2026-12-12", n: "Doe Jane & Co", r: "ceo", ti: "Chairman & CEO", sh: 1500, px: 151, v: 226500 },
    { d: "2026-12-14", n: "Doe Jane & Co", r: "ceo", ti: "Chairman & CEO", sh: 200, px: 160, v: 32000 },
  ] });
  assert.equal(m.form4Purchases(text.replace("<documentType>4<", "<documentType>4/A<")), null, "amendments are left out");
  assert.equal(m.form4Purchases("<html>not a form</html>"), null);
  assert.deepEqual(["Chief Financial Officer", "SVP, CFO", "EVP Sales", "Chief Executive Officer"].map((title) => m.roleOf({ officer: true, title })), ["cfo", "cfo", "officer", "ceo"]);
  assert.deepEqual([m.roleOf({ director: true }), m.roleOf({ owner10: true }), m.roleOf({})], ["director", "owner10", "other"]);
  // The days to read: after the newest data set, up to yesterday (New York), filing days not read yet, the newest first.
  const now = new Date("2026-12-17T15:00:00Z");
  assert.deepEqual(m.daysToRead({ since: "2026-12-09", days: ["2026-12-15"] }, now), ["2026-12-16", "2026-12-14", "2026-12-11", "2026-12-10"]);
  assert.equal(m.daysToRead({ since: "2026-03-31" }, now).at(-1), "2026-08-18", "at most 120 days back");
  assert.equal(m.daysToRead(null, now).at(-1), "2026-11-02", "without a data set: 45 days");
  // A run: a fake EDGAR (two days; one without an index, one Form 4 by a 10% owner, one purchase too small).
  const owner = form4("P", "<isTenPercentOwner>1</isTenPercentOwner>", [["2026-12-15", "P", 100000, "20"]]);
  const small = form4("P", "<isDirector>1</isDirector>", [["2026-12-15", "P", 10, "20"]]);
  const pages = {
    [m.masterIndexUrl("2026-12-16")]: idx.replace("999999|SOME FUND LP", "320193|APPLE INC") + "\n320193|APPLE INC|4|20261216|edgar/data/320193/0000320193-26-000103.txt",
    "https://www.sec.gov/Archives/edgar/data/320193/0000320193-26-000100.txt": text,
    "https://www.sec.gov/Archives/edgar/data/320193/0000999999-26-000001.txt": owner,
    "https://www.sec.gov/Archives/edgar/data/320193/0000320193-26-000103.txt": small,
  };
  const asked = [];
  const run = await m.readPurchases({ get: async (url) => { asked.push(url); return pages[url] ?? null; }, days: ["2026-12-16", "2026-12-15"], known: new Map([[320193, ["AAPL"]]]), rps: 1000, log: () => {} });
  assert.deepEqual(run.days, ["2026-12-16", "2026-12-15"]);
  assert.deepEqual(run.buys.map((b) => [b.a, b.f, b.t, b.d, b.r, b.v]), [["0000320193-26-000100", "2026-12-16", "AAPL", "2026-12-12", "ceo", 226500], ["0000320193-26-000100", "2026-12-16", "AAPL", "2026-12-14", "ceo", 32000]]);
  assert.equal(asked.length, 5, "the index of two days and three filings");
  // Merged into the state: the newest filings first; what the newest data set covers is dropped.
  const state = m.mergeBuys({ since: "2026-11-30", days: ["2026-12-01", "2026-11-20"], buys: [{ a: "x", f: "2026-12-01", t: "KO", d: "2026-11-28", v: 50000 }, { a: "y", f: "2026-11-20", t: "KO", d: "2026-11-19", v: 90000 }] }, run, { now });
  assert.deepEqual(state.days, ["2026-12-16", "2026-12-15", "2026-12-01"]);
  assert.deepEqual(state.buys.map((b) => `${b.t} ${b.d} ${b.v}`), ["AAPL 2026-12-12 226500", "AAPL 2026-12-14 32000", "KO 2026-11-28 50000"]);
  assert.equal(m.mergeBuys(state, run, { now }).buys.length, 3, "read twice, kept once");
  assert.deepEqual(m.freshFor(state.buys, "AAPL", "2026-12-15").map((r) => [r.date, r.role, r.code, r.value]), [["2026-12-14", "ceo", "P", 32000], ["2026-12-12", "ceo", "P", 226500]]);
  assert.deepEqual(m.freshFor(state.buys, "AAPL", "2026-12-16"), []);
  // Purchases that cannot be right are left out: a price far above the stock's own, a trade over a year before the filing.
  const odd = [
    { t: "SHMD", f: "2026-11-25", d: "2006-11-25", px: 1731429 }, { t: "SHMD", f: "2026-11-30", d: "2026-11-25", px: 1.81 },
    { t: "LOOP", f: "2026-11-30", d: "2026-11-25", px: 195.6683 }, { t: "TRLN", f: "2026-11-30", d: "2026-11-25", px: 0.5908 },
    { t: "NEW", f: "2026-11-30", d: "2026-11-25", px: 50 }, { t: "LATE", f: "2026-11-30", d: "2025-11-01", px: 20 }, { t: "LATE", f: "2026-11-30", d: "2025-12-15", px: 20 },
  ];
  const last = { SHMD: 2.19, LOOP: 0.1428, TRLN: 29.65, LATE: 21 };
  assert.deepEqual(m.plausibleBuys(odd, (t) => last[t] ?? null).map((b) => `${b.t} ${b.d} ${b.px}`), ["SHMD 2026-11-25 1.81", "TRLN 2026-11-25 0.5908", "NEW 2026-11-25 50", "LATE 2025-12-15 20"]);
});

test("US calendar: shortened sessions (13:00) after Thanksgiving, on 24 December and 3 July", async () => {
  const c = await import("../scripts/us-calendar.mjs");
  const list = (y) => { const out = []; for (let d = `${y}-01-01`; d <= `${y}-12-31`; d = c.addDays(d, 1)) if (c.earlyClose(d)) out.push(`${d.slice(5)} ${c.earlyClose(d)}`); return out; };
  // NYSE's published calendars: 3 July on a Friday is the Independence Day holiday (2026); 24 December on a Friday
  // the Christmas holiday (2027); 3 July and 24 December on a Saturday or Sunday are no trading days.
  assert.deepEqual(list(2025), ["07-03 independence", "11-28 thanksgiving", "12-24 christmas"]);
  assert.deepEqual(list(2026), ["11-27 thanksgiving", "12-24 christmas"]);
  assert.deepEqual(list(2027), ["11-26 thanksgiving"]);
  assert.deepEqual(list(2028), ["07-03 independence", "11-24 thanksgiving"]);
  assert.equal(c.closeTime("2026-12-24"), "13:00");
  assert.equal(c.closeTime("2026-12-23"), "16:00");
  // After a shortened session's close, it is the last close; before it, the day before's.
  const p = await import("../scripts/pulse.mjs");
  assert.equal(p.closeDayBefore(new Date("2026-12-24T18:30:00Z")), "2026-12-24", "13:30 New York time");
  assert.equal(p.closeDayBefore(new Date("2026-12-24T17:30:00Z")), "2026-12-23", "12:30 New York time");
  assert.equal(p.moveSince("post", new Date("2026-12-24T19:00:00Z")), Date.parse("2026-12-24T18:00:00Z"));
});

test("US market day: holidays, weekends, EDGAR's hours and the top stories' first day", async () => {
  const { usDay } = await import("../scripts/us-calendar.mjs");
  // Thanksgiving: exchanges and EDGAR closed; Tuesday's news is no longer among the top stories, Wednesday's is.
  // Friday is a shortened session (13:00 New York time).
  assert.deepEqual(usDay(new Date("2026-11-26T17:50:00Z")), { day: "2026-11-26", market: "holiday", sec: "holiday", holiday: "thanksgiving", next: "2026-11-27", early: null, nextEarly: "2026-11-27T18:00:00.000Z", filingsFrom: "2026-11-27T11:00:00.000Z", since: "2026-11-25" });
  // The Friday after: Wednesday's and Friday's news; EDGAR opens at 6:00 New York time.
  const fri = usDay(new Date("2026-11-27T08:00:00Z"));
  assert.deepEqual([fri.market, fri.sec, fri.since, fri.filingsFrom, fri.early, fri.nextEarly], [null, null, "2026-11-25", "2026-11-27T11:00:00.000Z", "2026-11-27T18:00:00.000Z", null]);
  assert.equal(usDay(new Date("2026-11-27T12:00:00Z")).filingsFrom, null, "EDGAR open");
  assert.equal(usDay(new Date("2026-11-28T03:30:00Z")).filingsFrom, "2026-11-30T11:00:00.000Z", "Friday 22:30 in New York: EDGAR closed until Monday");
  // The weekend: Friday's news; Monday morning: Friday's and Monday's.
  const sun = usDay(new Date("2026-11-29T15:00:00Z"));
  assert.deepEqual([sun.market, sun.sec, sun.holiday, sun.since, sun.next], ["weekend", "weekend", null, "2026-11-27", "2026-11-30"]);
  assert.equal(usDay(new Date("2026-11-30T08:00:00Z")).since, "2026-11-27");
  // A normal Wednesday: Tuesday's and Wednesday's news.
  assert.equal(usDay(new Date("2026-12-02T15:00:00Z")).since, "2026-12-01");
  // Good Friday: the exchanges are closed, EDGAR is open; Columbus Day: the other way round.
  const gf = usDay(new Date("2027-03-26T15:00:00Z"));
  assert.deepEqual([gf.market, gf.sec, gf.holiday, gf.filingsFrom], ["holiday", null, "goodFriday", null]);
  const col = usDay(new Date("2026-10-12T15:00:00Z"));
  assert.deepEqual([col.market, col.sec, col.holiday, col.since], [null, "holiday", "columbus", "2026-10-09"]);
});

test("Headlines: a sentence that refers back to an earlier filing is passed over", async () => {
  const h = await import("../scripts/news-headline.mjs");
  assert.ok(h.isBackReference("As reported on a Form 8-K filed by Curtiss-Wright Corporation on September 21, 2026, the Company announced …"));
  assert.ok(h.isBackReference("As previously disclosed on in its Current Report on Form 8-K, filed August 17, 2026, Ronald Taylor did not seek re-election"));
  assert.ok(!h.isBackReference("As announced in the press release attached as Exhibit 99.1, the Board appointed Jane Doe as Chief Executive Officer."));
  assert.ok(!h.isBackReference("Acme Reports Third Quarter Results"));
  // Curtiss-Wright's 8-K of 24 November 2026 (item 5.02): the CEO's retirement had been announced in September.
  const html = `<html><body><p>Item 5.02 Departure of Directors or Certain Officers; Election of Directors; Appointment of Certain Officers; Compensatory Arrangements of Certain Officers</p>
    <p>As reported on a Form 8-K filed by Curtiss-Wright Corporation (the “Company”) on September 21, 2026, the Company announced, among other things, that Lynn M. Bamford, Chair and Chief Executive Officer of the Company, will retire from her position as Chief Executive Officer on December 31, 2026, and will transition to the position of Executive Chair effective as of January 1, 2027.</p>
    <p>In connection with Ms. Bamford’s transition to Executive Chair, the Executive Compensation Committee of the Board of Directors of the Company on November 18, 2026 approved changes to Ms. Bamford’s compensation. Effective January 1, 2027, Ms. Bamford will not receive a new annual incentive award bonus opportunity.</p>
    <p>SIGNATURE</p></body></html>`;
  const title = h.itemSentence(html, ["5.02"]);
  assert.equal(title, "In connection with Ms. Bamford’s transition to Executive Chair, the Executive Compensation Committee of the Board of Directors of the Company on November 18, 2026 approved changes to Ms. Bamford’s compensation.");
  assert.equal(h.classifyNews(["5.02"], title), "board", "a pay change, no leadership change: no top story");
  // With nothing after it, the reference itself.
  const only = `<p>Item 8.01 Other Events</p><p>As previously announced, the Company completed the sale of its European business to Acme Holdings on November 20, 2026 for $1.2 billion.</p>`;
  assert.match(h.itemSentence(only, ["8.01"]), /^As previously announced, the Company completed the sale/);
  assert.deepEqual(h.sentences("One sentence by Mr. Smith. Two in the U.S. market. Three."), ["One sentence by Mr. Smith.", "Two in the U.S. market.", "Three."]);
});

test("Top stories when the market is closed: an after-hours move is the last session's; pulse.json says why there is no news", async () => {
  const { buildStories, buildPulse } = await import("../scripts/pulse.mjs");
  const now = new Date("2026-11-26T17:50:00Z"); // Thanksgiving
  const rows = [{ t: "DLR", n: "Digital Realty", mc: 6e10, dc: 0.2, xc: 10.19, xs: "post" }];
  assert.equal(buildStories({ rows, news: [], session: { session: "closed" }, now })[0].when, "lastPost");
  assert.equal(buildStories({ rows, news: [], session: { session: "post" }, now })[0].when, "post");
  const p = buildPulse({ rows, now, session: { session: "closed" } });
  assert.equal(p.day.holiday, "thanksgiving");
  assert.equal(p.day.since, "2026-11-25");
});

test("Top stories: a big move with the news behind it, also when that news is older than the top stories", async () => {
  const { buildStories, closeDayBefore, moveSince } = await import("../scripts/pulse.mjs");
  // Thanksgiving evening: the last close is Wednesday's, not the holiday's.
  assert.equal(closeDayBefore("2026-11-26T22:00:00Z"), "2026-11-25");
  assert.equal(closeDayBefore("2026-11-27T22:00:00Z"), "2026-11-27");
  const now = new Date("2026-11-26T18:00:00Z");
  assert.equal(new Date(moveSince("last", now)).toISOString(), "2026-11-24T21:00:00.000Z", "Wednesday's move: news after Tuesday's close");
  assert.equal(new Date(moveSince("lastPost", now)).toISOString(), "2026-11-25T21:00:00.000Z", "Wednesday's after-hours move: news after Wednesday's close");
  const rows = [{ t: "NTNX", n: "Nutanix", mc: 1.3e10, dc: -14.89 }, { t: "DE", n: "Deere", mc: 1.3e11, dc: -0.48 }];
  const news = [
    { t: "NTNX", date: "2026-11-24", at: "2026-11-24T21:01:15Z", items: ["2.02"], kind: "results", title: "Nutanix Reports First Quarter Fiscal 2027 Financial Results", url: "n", old: true },
    { t: "DE", date: "2026-11-25", at: "2026-11-25T11:00:47Z", items: ["2.02"], kind: "results", title: "Deere results", url: "d" },
  ];
  const by = Object.fromEntries(buildStories({ rows, news, session: { session: "closed" }, now }).map((x) => [x.t, x]));
  assert.deepEqual([by.NTNX.kind, by.NTNX.when, by.NTNX.move, by.NTNX.title, by.NTNX.since], ["move", "last", -14.89, "Nutanix Reports First Quarter Fiscal 2027 Financial Results", null], "Tuesday's results: the reason, not a story of their own");
  assert.equal(by.DE.kind, "results");
  // During a session: a filing after yesterday's close is behind today's move, one from before it is not.
  const open = new Date("2026-12-02T17:00:00Z");
  const mv = [{ t: "ORCL", n: "Oracle", mc: 5e11, dc: -9 }];
  const title = (at) => buildStories({ rows: mv, news: [{ t: "ORCL", date: at.slice(0, 10), at, items: ["8.01"], kind: "other", title: "Oracle update", url: "o" }], session: { session: "open" }, now: open })[0].title;
  assert.equal(title("2026-12-01T21:30:00Z"), "Oracle update");
  assert.equal(title("2026-12-01T15:00:00Z"), null);
});

test("Compact lists: the company list in columns and its prices back as the same rows", async () => {
  const { toColumns, fromColumns, LIVE_FIELDS, roundLive } = await import("../assets/js/columns.js");
  const rows = [
    { t: "AAPL", n: "Apple Inc.", s: "technology", ex: "NASDAQ", st: ["quality", "growth"], sc: [80, 70], px: 255.123, mc: 3812345678901, dc: 1.234, dd: -0.04567 },
    { t: "KO", n: "COCA COLA CO", s: "staples", ex: "NYSE", st: ["dividend"], cf: ["highLeverage"], sc: [70, 60], px: 62.5, mc: 270000000000, xs: "post", xc: 0.4 },
    { t: "TINY", n: "Tiny Corp", s: "technology", ex: "NASDAQ", px: 0.123456, mc: 12345678 },
    { t: "BIG", n: "Big Co", s: "energy", ex: "NYSE", sc: [55, 50], px: 869830.1051, mc: 1e12 },
  ];
  const list = toColumns(rows, { dictFields: ["s", "ex"], listFields: ["st", "cf"], skip: LIVE_FIELDS });
  const quotes = toColumns(rows, { only: LIVE_FIELDS, round: roundLive, dictFields: ["xs"] });
  assert.deepEqual(list.dict.s, ["energy", "staples", "technology"]);
  assert.ok(!("px" in list.cols) && "px" in quotes.cols, "prices only in the quotes");
  assert.ok(list.cols.cf.sparse, "a mostly empty column as [index, value] pairs");
  const back = fromColumns(quotes, fromColumns(list));
  assert.deepEqual(back[0], { t: "AAPL", n: "Apple Inc.", s: "technology", ex: "NASDAQ", st: ["quality", "growth"], sc: [80, 70], px: 255.12, mc: 3812000000000, dc: 1.234, dd: -0.046 });
  assert.deepEqual([back[1].cf, back[1].xs, back[1].xc], [["highLeverage"], "post", 0.4]);
  assert.deepEqual([back[2].px, back[3].px], [0.1235, 869830.11], "under a dollar four significant digits, else to the cent");
});

test("Rebalancing: what to buy or sell for target weights; only buying; whole shares", async () => {
  const { rebalancePlan } = await import("../assets/js/portfolio.js");
  const pos = [{ t: "A", value: 6000, price: 100 }, { t: "B", value: 3000, price: 50 }, { t: "C", value: 1000, price: 20 }];
  const by = (p) => Object.fromEntries(p.rows.map((r) => [r.t, r.shares]));
  // The current weights: nothing to do.
  assert.deepEqual(by(rebalancePlan(pos, { A: 0.6, B: 0.3, C: 0.1 })), { A: 0, B: 0, C: 0 });
  // Equal weights: sell A, buy B and C, whole shares, never more spent than raised.
  const eq = rebalancePlan(pos, { A: 1 / 3, B: 1 / 3, C: 1 / 3 });
  assert.deepEqual(by(eq), { A: -26, B: 6, C: 115 });
  assert.ok(eq.left >= 0 && eq.left < 100);
  // Only buying, with new money: the holdings below their targets get it.
  const buy = rebalancePlan(pos, { A: 1 / 3, B: 1 / 3, C: 1 / 3 }, { cash: 2000, buyOnly: true });
  assert.deepEqual(by(buy), { A: 0, B: 10, C: 75 });
  assert.equal(buy.left, 0);
  // Fractional shares.
  assert.deepEqual(by(rebalancePlan(pos, { A: 0.5, B: 0.3, C: 0.2 }, { whole: false })), { A: -10, B: 0, C: 50 });
  // Targets that add up to less than 100%: the rest stays as cash.
  const part = rebalancePlan(pos, { A: 0.5, B: 0.3, C: 0.1 });
  assert.ok(Math.abs(part.sumTargets - 0.9) < 1e-9 && part.left >= 900);
});

test("A source that stops answering: after so many misses in a row its requests fail at once, one tries again after the pause", async () => {
  const { silenceGuard } = await import("../scripts/market.mjs");
  const clock = { t: 0 }, logs = [];
  const guard = silenceGuard({ name: "X", misses: 3, pauseMs: 60000, now: () => clock.t, log: (m) => logs.push(m) });
  let asked = 0;
  const silent = () => { asked++; return Promise.reject(new Error("timeout")); };
  const answers = () => { asked++; return Promise.resolve("ok"); };
  // Misses with an answer in between: never paused.
  await assert.rejects(guard(silent)); await assert.rejects(guard(silent));
  assert.equal(await guard(answers), "ok");
  await assert.rejects(guard(silent)); await assert.rejects(guard(silent));
  assert.equal(await guard(answers), "ok");
  assert.equal(asked, 6);
  // Three in a row: the next requests are not sent until the pause is over.
  for (let i = 0; i < 3; i++) await assert.rejects(guard(silent));
  await assert.rejects(guard(answers), /X is not answering/);
  clock.t = 59999;
  await assert.rejects(guard(answers), /X is not answering/);
  assert.equal(asked, 9);
  // After the pause one request tries again; still silent: paused again, the request right after it is not sent.
  clock.t = 60000;
  await assert.rejects(guard(silent), /timeout/);
  await assert.rejects(guard(answers), /X is not answering/);
  assert.equal(asked, 10);
  // It answers again: back to normal.
  clock.t = 120000;
  assert.equal(await guard(answers), "ok");
  assert.equal(await guard(answers), "ok");
  assert.equal(asked, 12);
  assert.deepEqual(logs, ["  X: 3 requests in a row without an answer; asked again every 1 minutes", "  X answers again"]);
});

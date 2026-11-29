// The home page on a phone with a 4G connection: a first visit, then a returning visit (reload).
const { chromium, devices } = require("playwright");
(async () => {
  const url = "https://terastockx.com/";
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1 * 1024 * 1024) / 8 });
  let res = [], urls = new Map();
  cdp.on("Network.loadingFinished", (e) => res.push({ id: e.requestId, bytes: e.encodedDataLength }));
  cdp.on("Network.responseReceived", (e) => urls.set(e.requestId, e.response.url));
  async function visit(label, go) {
    res = []; urls = new Map();
    const t0 = Date.now();
    await go();
    await page.waitForSelector(".co, table.list tbody tr", { timeout: 120000 });
    const tList = Date.now() - t0;
    await page.waitForLoadState("networkidle", { timeout: 120000 }).catch(() => {});
    const rows = res.map((r) => ({ url: urls.get(r.id) || "", bytes: r.bytes })).filter((r) => r.url);
    const kb = (f) => Math.round(rows.filter(f).reduce((s, r) => s + r.bytes, 0) / 1024);
    const data = rows.filter((r) => /\/data\/(list|quotes|index)\.json/.test(r.url)).map((r) => `${r.url.replace(/^.*\/data\//, "")} ${Math.round(r.bytes / 1024)} KB`);
    const st = await page.evaluate(() => localStorage.getItem("tsx-list-hash"));
    console.log(`${label}: first company row ${tList} ms, ${kb(() => true)} KB in all, data: ${data.join(", ") || "-"}; kept list ${st}`);
  }
  await visit("first visit", () => page.goto(url, { waitUntil: "load", timeout: 120000 }));
  await page.waitForTimeout(1500);
  await visit("returning visit", () => page.reload({ waitUntil: "load", timeout: 120000 }));
  await page.waitForTimeout(1500);
  await visit("returning visit 2", () => page.reload({ waitUntil: "load", timeout: 120000 }));
  // After a new deploy every file has a new version (GitHub Pages): the browser's copies no longer count,
  // only the list kept by the page. Emptying the HTTP cache gives the same situation.
  await page.waitForTimeout(1500);
  await cdp.send("Network.clearBrowserCache");
  await visit("returning visit after a new deploy", () => page.reload({ waitUntil: "load", timeout: 120000 }));
  // The same without the kept list (as before this change).
  await page.waitForTimeout(1500);
  await cdp.send("Network.clearBrowserCache");
  await page.evaluate(async () => { localStorage.removeItem("tsx-list-hash"); await caches.delete("tsx-list"); });
  await visit("same, without the kept list", () => page.reload({ waitUntil: "load", timeout: 120000 }));
  const q = await (await fetch(url + "data/quotes.json", { cache: "no-store" })).json();
  console.log("quotes listHash", q.listHash, "generated", q.generated, "errors", JSON.stringify(errs));
  await b.close();
})();

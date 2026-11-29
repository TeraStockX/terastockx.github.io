// Live: load profile (first and repeat visit, 4G phone), the rebalancing and the bell on the portfolio page.
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", timezoneId: "Europe/Budapest" });
  await ctx.addInitScript(() => {
    if (localStorage.getItem("tsx-seeded")) return;
    localStorage.setItem("tsx-seeded", "1"); localStorage.setItem("tsx-lang", "hu"); localStorage.setItem("tsx-install-hide", "1");
    localStorage.setItem("tsx-portfolio", JSON.stringify([{ t: "AAPL", shares: 30 }, { t: "VOO", shares: 10 }, { t: "MSFT", shares: 4 }, { t: "KO", shares: 20 }, { t: "NVDA", shares: 25 }]));
    localStorage.setItem("tsx-watch", JSON.stringify(["TSLA", "AMD", "PLTR"]));
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1 * 1024 * 1024) / 8 });
  let bytes = 0, n = 0, n304 = 0;
  const urls = new Map();
  cdp.on("Network.responseReceived", (e) => { urls.set(e.requestId, e.response.status); });
  cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; n++; if (urls.get(e.requestId) === 304) n304++; });
  for (const visit of ["first", "repeat"]) {
    bytes = 0; n = 0; n304 = 0;
    const t0 = Date.now();
    await page.goto("https://terastockx.com/#/", { waitUntil: "load", timeout: 120000 });
    await page.waitForSelector("table.list tbody tr, .co", { timeout: 120000 });
    const tRow = Date.now() - t0;
    await page.waitForLoadState("networkidle", { timeout: 120000 }).catch(() => {});
    console.log(`${visit} visit: first company row ${tRow} ms, ${n} requests (${n304} not modified), ${Math.round(bytes / 1024)} KB`);
  }
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.goto("https://terastockx.com/#/portfolio", { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForSelector("#pf-rb .rb-grid", { timeout: 60000 }).catch(() => console.log("no rebalancing"));
  await page.click("#rb-equal").catch(() => {});
  await page.evaluate(() => document.querySelector("#pf-rb")?.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -90));
  await page.screenshot({ path: "out/live-rebalance.png" });
  console.log("rebalance:", await page.evaluate(() => [...document.querySelectorAll("#pf-rb .rb-do")].map((e) => e.innerText.replace(/\s+/g, " ")).join(" | ")));
  await page.evaluate(() => window.scrollTo(0, 0));
  console.log("bell badge:", await page.evaluate(() => document.querySelector(".bell-badge")?.innerText || "none"));
  await page.click("#bell-btn");
  await page.waitForTimeout(400);
  await page.screenshot({ path: "out/live-bell.png" });
  console.log("bell items:", await page.evaluate(() => [...document.querySelectorAll(".bell-panel li")].map((l) => l.innerText.replace(/\s+/g, " ")).join(" | ") || document.querySelector(".bell-none")?.innerText));
  const files = await page.evaluate(async () => { const out = {}; for (const f of ["list.json", "quotes.json", "etf-list.json"]) { const r = await fetch("data/" + f, { cache: "no-cache" }); out[f] = r.status + " " + (r.headers.get("etag") || ""); } return out; });
  console.log("files:", JSON.stringify(files));
  await b.close();
})();

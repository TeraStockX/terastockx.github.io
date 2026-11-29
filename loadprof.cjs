// What the home page and the portfolio page load (sizes, transfer, timing) on a phone with a slow connection.
const { chromium, devices } = require("playwright");
(async () => {
  const url = process.argv[2] || "https://terastockx.com/";
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1 * 1024 * 1024) / 8 });
  const res = [];
  cdp.on("Network.loadingFinished", (e) => res.push({ id: e.requestId, bytes: e.encodedDataLength }));
  const urls = new Map();
  cdp.on("Network.responseReceived", (e) => urls.set(e.requestId, { url: e.response.url, enc: e.response.headers["content-encoding"] || e.response.headers["Content-Encoding"] || "" }));
  const t0 = Date.now();
  await page.goto(url, { waitUntil: "load", timeout: 120000 });
  const tLoad = Date.now() - t0;
  await page.waitForSelector(".co, table.list tbody tr, .home-pulse", { timeout: 120000 }).catch(() => {});
  const tList = Date.now() - t0;
  await page.waitForLoadState("networkidle", { timeout: 120000 }).catch(() => {});
  const tIdle = Date.now() - t0;
  const rows = res.map((r) => ({ ...urls.get(r.id), bytes: r.bytes })).filter((r) => r.url).sort((a, b) => b.bytes - a.bytes);
  console.log(`load ${tLoad} ms, first company row ${tList} ms, network idle ${tIdle} ms, ${rows.length} requests, ${Math.round(rows.reduce((s, r) => s + r.bytes, 0) / 1024)} KB transferred`);
  for (const r of rows.slice(0, 14)) console.log(String(Math.round(r.bytes / 1024)).padStart(6), "KB", r.enc.padEnd(5), r.url.replace(/^https?:\/\/[^/]+/, ""));
  await b.close();
})();

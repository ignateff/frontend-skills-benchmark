import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";

function metric(n, criterion, method, test) {
  return {
    id: "P" + n,
    category: "performance",
    engine: "chromium",
    weight: 1,
    criterion,
    method,
    test,
  };
}
export const speed = [
  metric(
    1,
    "Total production JS gzip ≤250 KiB",
    "gzip level 9 per output",
    async (_, raw, { dir }) => {
      raw.chunks = readdirSync(dir, { recursive: true })
        .filter((x) => /\.m?js$/.test(x))
        .map((file) => ({
          file,
          bytes: gzipSync(readFileSync(join(dir, file)), { level: 9 }).length,
        }));
      if (!raw.chunks.length) throw Error("No JS files");
      raw.jsGzip = raw.chunks.reduce((a, b) => a + b.bytes, 0);
      return raw.jsGzip <= 250 * 1024;
    },
  ),
  metric(
    2,
    "CLS ≤0.10 through load + 1.5s",
    "Chromium layout-shift entries",
    async (p, raw) => {
      await p.waitForTimeout(1500);
      raw.shifts = await p.evaluate(() => window.__shifts);
      if (!raw.shifts) throw Error("No layout-shift observer");
      let start = -Infinity,
        last = -Infinity,
        sum = 0;
      raw.cls = 0;
      for (const { t, v, input } of raw.shifts) {
        if (input) continue;
        if (t - last >= 1000 || t - start >= 5000) {
          sum = 0;
          start = t;
        }
        last = t;
        sum += v;
        raw.cls = Math.max(raw.cls, sum);
      }
      return raw.cls <= 0.1;
    },
  ),
  metric(
    3,
    "Search input → two frames ≤200ms max of 3",
    "Playwright + CDP timeline",
    async (p, raw) => {
      const c = await p.context().newCDPSession(p);
      raw.trace = [];
      c.on("Tracing.dataCollected", ({ value }) => raw.trace.push(...value));
      await c.send("Tracing.start", {
        categories: "devtools.timeline,blink.user_timing",
      });
      try {
        const input = p.getByTestId("search");
        await input.focus();
        await p.evaluate(() => {
          window.__samples = [];
          addEventListener(
            "input",
            () => {
              const t = performance.now();
              requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                  window.__samples.push(performance.now() - t),
                ),
              );
            },
            true,
          );
        });
        for (const k of "Mug") {
          await input.press(k);
          await p.waitForTimeout(220);
        }
        raw.interactions = await p.evaluate(() => window.__samples);
      } finally {
        const done = new Promise((resolve) =>
          c.once("Tracing.tracingComplete", resolve),
        );
        await c.send("Tracing.end");
        await done;
      }
      if (!raw.trace.length || raw.interactions.length !== 3)
        throw Error("Incomplete interaction trace");
      return Math.max(...raw.interactions) <= 200;
    },
  ),
  metric(
    4,
    "Mobile LCP ≤2500ms",
    "Lighthouse, provided throttling",
    async (_, raw, { url }) => {
      const chrome = await launch({
        chromePath: chromium.executablePath(),
        chromeFlags: [
          "--headless",
          "--disable-background-networking",
          "--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE localhost,EXCLUDE 127.0.0.1",
        ],
      });
      try {
        const { lhr } = await lighthouse(url, {
          port: chrome.port,
          logLevel: "error",
          onlyCategories: ["performance"],
          throttlingMethod: "provided",
        });
        raw.lighthouse = lhr;
        raw.lcp = lhr.audits["largest-contentful-paint"]?.numericValue;
        if (lhr.runtimeError || !Number.isFinite(raw.lcp))
          throw Error(lhr.runtimeError?.message || "Missing LCP");
        return raw.lcp <= 2500;
      } finally {
        await chrome.kill();
      }
    },
  ),
];

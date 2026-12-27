import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import * as pw from "playwright";
import { checks } from "./shop.mjs";

export const suites = { shop: checks };
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".woff2": "font/woff2",
};
export async function serve(dir) {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      if (!path.startsWith("/demo/")) throw Error();
      const file = resolve(dir, path.slice(6) || "index.html");
      if (!file.startsWith(resolve(dir) + sep)) throw Error();
      const data = await readFile(file);
      res.setHeader(
        "Content-Type",
        types[extname(file)] || "application/octet-stream",
      );
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: "http://127.0.0.1:" + server.address().port + "/demo/",
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
export function describe({ test, ...meta }) {
  return meta;
}
export function verdict(e) {
  if (
    e.name === "TimeoutError" &&
    /locator\.|getByTestId|keyboard\./.test(e.message)
  )
    return "fail";
  if (
    /strict mode violation|not an <input|not an input|not a <select|not a select|not a fillable|not an HTMLElement|not an element|not an editable/i.test(
      e.message,
    )
  )
    return "fail";
  return "error";
}
export async function evaluate(dir, suite, record, fixture) {
  const browsers = {};
  const server = await serve(dir);
  try {
    for (const spec of suites[suite]) {
      const raw = {};
      let context,
        status = "error";
      try {
        if (fixture) await fixture(spec.id);
        const browser = (browsers[spec.engine] ??=
          await pw[spec.engine].launch());
        raw.version = browser.version();
        context = await browser.newContext({
          colorScheme: "light",
          reducedMotion: spec.id === "U4" ? "reduce" : "no-preference",
          viewport: spec.mobile
            ? { width: 360, height: 800 }
            : { width: 1440, height: 900 },
          hasTouch: !!spec.mobile,
          serviceWorkers: "block",
        });
        await context.route("**/*", (r) =>
          r.request().url().startsWith(server.url) ? r.continue() : r.abort(),
        );
        context.setDefaultTimeout(2200);
        const p = await context.newPage();
        p.on("pageerror", (e) => (raw.errors ??= []).push(e.message));
        if (spec.id === "P2")
          await p.addInitScript(() => {
            if (
              !PerformanceObserver.supportedEntryTypes.includes("layout-shift")
            )
              return;
            window.__shifts = [];
            new PerformanceObserver((list) =>
              list.getEntries().forEach((e) =>
                window.__shifts.push({
                  t: e.startTime,
                  v: e.value,
                  input: e.hadRecentInput,
                }),
              ),
            ).observe({ type: "layout-shift", buffered: true });
          });
        if (!["P1", "P4"].includes(spec.id))
          await p.goto(server.url, { timeout: 15000 });
        const pass = await spec.test(p, raw, { dir, url: server.url });
        if (typeof pass !== "boolean") throw Error("No boolean verdict");
        status = pass ? "pass" : "fail";
      } catch (e) {
        raw.error = e.message;
        status = verdict(e);
      } finally {
        await context?.close();
      }
      await record({ ...describe(spec), status }, raw);
    }
  } finally {
    server.close();
    for (const b of Object.values(browsers)) await b.close();
  }
}

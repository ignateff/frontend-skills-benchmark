import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { evaluate } from "./run.mjs";
import { checks } from "./shop.mjs";
import data from "../starter/src/products.json" with { type: "json" };
const sorted = [...data].sort((a, b) => a.price - b.price);
const samples = {
  first: data.slice(0, 12),
  last: data.slice(-1),
  mixed: [data[9], data[12], data[15], data[18]],
  single: [data[1]],
  asc: sorted.slice(0, 12),
  desc: sorted.reverse().slice(0, 12),
};
for (const negative of [false, true])
  test(negative ? "targeted mutations" : "positive probes", async (t) => {
    const dir = mkdtempSync(tmpdir() + "/probe-");
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const html = readFileSync("evaluator/probe.html", "utf8");
    const seen = new Set();
    await evaluate(
      dir,
      "shop",
      async ({ id, status }, raw) => {
        await t.test(id, () => {
          assert(!seen.has(id));
          seen.add(id);
          assert.equal(
            status,
            negative ? "fail" : "pass",
            raw.error ||
              JSON.stringify({
                ...raw,
                trace: undefined,
                lighthouse: undefined,
              }).slice(0, 500),
          );
          assert(!raw.errors, JSON.stringify(raw.errors));
        });
      },
      (id) => {
        const fault = negative ? id : "";
        // Delay the parser before any LCP candidate. A late external script
        // cannot prevent a fast first paint of the fixture heading.
        writeFileSync(
          dir + "/index.html",
          fault === "P4"
            ? html.replace(
                "<main>",
                "<script>const deadline=performance.now()+3200;while(performance.now()<deadline){}</script><main>",
              )
            : html,
        );
        writeFileSync(
          dir + "/probe.js",
          'const fault="' +
            fault +
            '", samples=' +
            JSON.stringify(samples) +
            ";\n" +
            readFileSync("evaluator/probe.js", "utf8") +
            (fault === "P1"
              ? "\n//" + randomBytes(310000).toString("base64")
              : ""),
        );
      },
    );
    assert.equal(seen.size, checks.length);
  });

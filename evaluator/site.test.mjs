import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { aggregate, site } from "../scripts/site.mjs";
import { usage, score, practice } from "../scripts/metrics.mjs";
import { config } from "../scripts/core.mjs";
import { serve } from "./run.mjs";
const ok = {
  id: "fixture-A",
  fixture: true,
  group: "A",
  task: "shop",
  model: "flash",
  hashes: { config: "fixture" },
  development: { status: "completed" },
  build: { status: "passed" },
  functional: 90,
  overall: 80,
  practices: null,
  metrics: { cls: 0 },
  go: { allowanceUSD: 0.024, listUSD: 0.1, balanceUSD: 0 },
};
const rows = [
  ok,
  { ...ok, id: "fixture-B", group: "B", practices: 70, overall: 60 },
  { ...ok, id: "fixture-timeout", development: { status: "timeout" } },
  { ...ok, id: "fixture-failure", build: { status: "failed" }, overall: null },
];
const pilots = config.pilotIds.map((id) => ({ ...ok, id, overall: 10 }));
test("pilots appear in the table but never affect group counts or scores", () => {
  const { runs, groups } = aggregate([...pilots, ok], { fixture: true });
  assert.equal(runs.filter((r) => r.pilot).length, pilots.length);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].n, 1);
  assert.equal(groups[0].overall, 80);
  assert.deepEqual(aggregate(pilots, { fixture: true }).groups, []);
});
test("synthetic rows, missing measurements and token accounting", () => {
  assert.throws(() => aggregate(rows));
  const { groups } = aggregate(rows, { fixture: true });
  assert.deepEqual(
    groups.map((x) => [x.n, x.complete, x.overall, x.practices]),
    [
      [3, 1, 80, null],
      [1, 1, 60, 70],
    ],
  );
  assert.equal(score([{ status: "error" }]), null);
  assert.equal(practice(null), null);
  const rates = config.models.flash.rates;
  assert.equal(usage({}, rates).estimatedUSD.peak, null);
  const dev = {
    requests: 1,
    usage: [
      {
        id: 1,
        usage: {
          prompt_tokens: 100,
          completion_tokens: 40,
          prompt_cache_hit_tokens: 50,
          completion_tokens_details: { reasoning_tokens: 15 },
        },
      },
    ],
  };
  assert.equal(
    usage(dev, rates).estimatedUSD.peak,
    (50 * 0.3 + 50 * 0.006 + 40 * 1.2) / 1e6,
  );
});
test("dashboard from subpath: empty and labelled test data", async (t) => {
  const tmp = mkdtempSync(tmpdir() + "/site-");
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  });
  for (const [name, inputs] of [
    ["empty", []],
    ["regular", rows],
    ["pilot", pilots],
  ]) {
    const fixture = name !== "empty";
    const dir = tmp + "/" + name;
    site(dir, aggregate(inputs, { fixture }));
    const server = await serve(dir);
    try {
      const p = await browser.newPage({
        viewport: { width: 375, height: 760 },
      });
      await p.goto(server.url);
      await p.waitForFunction(
        () => !document.querySelector("#groups").innerText.includes("Загрузка"),
      );
      assert.equal(await p.locator("tbody tr").count(), inputs.length);
      assert.equal(
        await p.locator("progress").count(),
        name === "regular" ? 3 : 0,
      );
      assert.equal(await p.locator("mark").count(), Number(fixture));
      if (name === "pilot") {
        assert.match(
          await p.locator("#groups").innerText(),
          /исключены из сравнения/,
        );
        assert.equal(
          await p.locator("tbody tr").filter({ hasText: "· пилот" }).count(),
          pilots.length,
        );
      }
      if (fixture)
        assert.deepEqual(
          (
            await p.locator("tbody tr").first().locator("td").allTextContents()
          ).slice(-4, -1),
          ["0.024", "0.1", "0"],
        );
      assert.match(
        await p.locator("body").innerText(),
        fixture ? /ТЕСТОВЫЕ ДАННЫЕ/ : /Пока нет/,
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.close();
    } finally {
      server.close();
    }
  }
});

import { verdict } from "./run.mjs";
import { dark } from "./shop.mjs";
test("browser canvas color and contract errors", async (t) => {
  const b = await chromium.launch();
  t.after(() => b.close());
  const p = await b.newPage();
  await p.setContent(
    '<html style="color-scheme:dark"><body><div data-testid="search">One</div></body></html>',
  );
  assert.equal(await dark(p), true);
  await assert.rejects(
    p.getByTestId("search").fill("text"),
    (e) => verdict(e) === "fail",
  );
  await p.setContent(
    '<input data-testid="search"><input data-testid="search">',
  );
  await assert.rejects(
    p.getByTestId("search").fill("text"),
    (e) => verdict(e) === "fail",
  );
  assert.equal(verdict(new Error("Chromium launch failure")), "error");
});

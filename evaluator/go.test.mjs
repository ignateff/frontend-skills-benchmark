import { test } from "node:test";
import assert from "node:assert/strict";
import { config, settings } from "../scripts/core.mjs";
import {
  preflight,
  completion,
  parseCompletion,
  billingIssue,
} from "../scripts/go.mjs";
import { usage } from "../scripts/metrics.mjs";
import { aggregate } from "../scripts/site.mjs";

const model = config.models.flash;
const base = "https://opencode.ai/inference/go/openai/v1";
const snapshot = {
  id: model.id,
  canonical_id: model.versionExpected,
  api: { "chat-completions": { base_url: base } },
  go: {},
};
const meter = { status: "ok", percent: 1, resetsAt: "2027-01-01T00:00:00Z" };
const meters = { rolling: meter, weekly: meter, monthly: meter };
const key = "test-only";
const sample = {
  prompt_tokens: 500,
  completion_tokens: 40,
  cost: 0,
  opencode: {
    allowance: 0.0002,
    list_cost: 0.0003,
    billing_source: "go",
    tokens: {
      input: 500,
      cache_read: 100,
      cache_write_5m: 0,
      cache_write_1h: 0,
      output: 40,
      reasoning: 8,
    },
  },
};
function endpoints(usage = meters, row = snapshot) {
  return async (url, init) => {
    assert.equal(init.redirect, "error");
    assert(!init.body);
    if (url === "https://opencode.ai/inference/go/v1/models") {
      assert(!init.headers.authorization);
      return Response.json({ data: [row] });
    }
    assert.equal(url, "https://opencode.ai/inference/go/v1/usage");
    assert.equal(init.headers.authorization, "Bearer " + key);
    if (typeof usage === "number") return new Response(null, { status: usage });
    return Response.json({ usage });
  };
}
test("Go preflight uses only metadata and rejects a changed model", async () => {
  const ok = await preflight(model, key, endpoints());
  assert.deepEqual(ok.before, meters);
  assert.equal(ok.snapshot.id, "deepseek-v4.1-flash");
  await assert.rejects(
    preflight(
      model,
      key,
      endpoints(meters, { ...snapshot, canonical_id: "new" }),
    ),
    /revision/,
  );
  for (const code of [401, 403, 429])
    await assert.rejects(
      preflight(model, key, endpoints(code)),
      new RegExp("HTTP " + code),
    );
});
test("Each Go window can block a run, incomplete usage fails closed", async () => {
  for (const name of Object.keys(meters)) {
    for (const over of [
      { ...meter, percent: 100 },
      { ...meter, status: "rate-limited" },
    ])
      await assert.rejects(
        preflight(model, key, endpoints({ ...meters, [name]: over })),
        /quota exhausted/,
      );
  }
  await assert.rejects(
    preflight(model, key, endpoints({})),
    /Invalid Go meter/,
  );
});
test("one Go endpoint and a stable session header, no credentials in agent settings", async () => {
  const cfg = JSON.parse(settings(model));
  assert.equal(cfg.model, "opencode-go/deepseek-v4.1-flash");
  assert.deepEqual(cfg.enabled_providers, ["opencode-go"]);
  assert(
    !Object.hasOwn(cfg.provider[model.provider].models[model.id], "limit"),
  );
  assert.equal(cfg.provider["opencode-go"].options.apiKey, "offline-relay");
  const request = { model: model.id, stream: true, messages: [] };
  const args = { request, model, key, sessionId: "a-run" };
  let seen = 0;
  const send = (url, init) => {
    seen++;
    assert.equal(url, base + "/chat/completions");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers["x-opencode-session"], "a-run");
    assert.match(init.headers["user-agent"], /frontend-skills-benchmark/);
    assert.equal(init.headers.authorization, "Bearer " + key);
    assert.equal(JSON.parse(init.body).stream_options.include_usage, true);
    assert(!init.body.includes(key));
  };
  completion(args, send);
  completion(args, send);
  assert.throws(() =>
    completion({ ...args, request: { ...request, model: "other" } }, send),
  );
  assert.equal(seen, 2);
});
test("Go stream records separate allowance, list price and balance without double counting", () => {
  const chunk = JSON.stringify({ model: model.id, usage: sample });
  const parsed = parseCompletion("data: " + chunk + "\r\n\r\ndata: [DONE]\r\n");
  assert(parsed.done);
  assert(!parseCompletion("data: " + chunk).done);
  assert.equal(billingIssue(parsed.usage), null);
  assert.equal(
    billingIssue({ ...sample, opencode: { billing_source: "balance" } }),
    "outside_plan",
  );
  assert.equal(billingIssue({ ...sample, cost: 0.1 }), "outside_plan");
  assert.equal(billingIssue(null), "billing_unknown");
  const dev = { requests: 1, usage: [{ id: 1, usage: parsed.usage }] };
  const result = usage(dev, model.rates);
  assert.deepEqual(result.tokens, {
    input: 600,
    cached: 100,
    output: 40,
    reasoning: 8,
  });
  assert.deepEqual(result.go, {
    allowanceUSD: 0.0002,
    listUSD: 0.0003,
    balanceUSD: 0,
    sources: ["go"],
  });
  assert.equal(result.billedUSD, null);
  const missing = usage({ ...dev, requests: 2 }, model.rates);
  assert.equal(missing.go.allowanceUSD, null);
  assert.equal(missing.go.balanceUSD, null);
  assert.equal(missing.tokens.input, null);
  const rows = [
    {
      ...result,
      fixture: true,
      id: "fixture-stop",
      group: "A",
      task: "shop",
      model: "flash",
      hashes: { config: "test" },
      development: { status: "rate_limited", go: { before: meters } },
      build: { status: "passed" },
      overall: 100,
    },
  ];
  const view = aggregate(rows, { fixture: true });
  assert.deepEqual(view.runs[0].go, result.go);
  assert(!JSON.stringify(view).includes("resetsAt"));
  assert.equal(view.groups[0].overall, null);
});

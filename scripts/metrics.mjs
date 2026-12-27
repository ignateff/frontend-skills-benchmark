import assert from "node:assert/strict";
export function usage(dev, rates) {
  const rows = dev.usage ?? [];
  function sum(fn, valid = Number.isSafeInteger) {
    const nums = rows.map((row) => fn(row.usage));
    return rows.length &&
      rows.length === dev.requests &&
      new Set(rows.map((r) => r.id)).size === rows.length &&
      nums.every((v) => valid(v) && v >= 0)
      ? nums.reduce((a, b) => a + b, 0)
      : null;
  }
  // Go's billed input excludes cache, whereas prompt_tokens normally includes it.
  function inputCount(x) {
    const t = x.opencode?.tokens;
    if (
      t &&
      [t.input, t.cache_read, t.cache_write_5m, t.cache_write_1h].every(
        Number.isSafeInteger,
      )
    )
      return t.input + t.cache_read + t.cache_write_5m + t.cache_write_1h;
    return x.prompt_tokens;
  }
  const input = sum(inputCount),
    output = sum((x) => x.opencode?.tokens?.output ?? x.completion_tokens),
    reasoning = sum(
      (x) =>
        x.opencode?.tokens?.reasoning ??
        x.completion_tokens_details?.reasoning_tokens,
    ),
    cached = sum(
      (x) =>
        x.opencode?.tokens?.cache_read ??
        x.prompt_cache_hit_tokens ??
        x.prompt_tokens_details?.cached_tokens,
    );
  const go = {
    allowanceUSD: sum((x) => x.opencode?.allowance, Number.isFinite),
    listUSD: sum((x) => x.opencode?.list_cost, Number.isFinite),
    balanceUSD: sum(
      (x) => (x.opencode?.estimated ? null : x.cost),
      Number.isFinite,
    ),
    sources: [
      ...new Set(
        rows.map((r) => r.usage.opencode?.billing_source).filter(Boolean),
      ),
    ],
  };
  function cost({ hit, miss, output: out }) {
    return [input, output, cached].includes(null) || input < cached
      ? null
      : ((input - cached) * miss + cached * hit + output * out) / rates.unit;
  }
  return {
    tokens: { input, output, reasoning, cached },
    estimatedUSD: { offPeak: cost(rates.offPeak), peak: cost(rates.peak) },
    go,
    billedUSD: null,
  };
}
export function score(checks) {
  if (
    !checks.length ||
    checks.some((x) => !["pass", "fail"].includes(x.status))
  )
    return null;
  return (
    Math.round(
      (1000 *
        checks.reduce((s, x) => s + (x.status === "pass" ? x.weight : 0), 0)) /
        checks.reduce((s, x) => s + x.weight, 0),
    ) / 10
  );
}
export const topics = ["modal", "gallery", "forms", "themes", "rendering"];
export function practice(review) {
  if (!review) return null;
  let sum = 0;
  for (const topic of topics) {
    const row = review[topic];
    if (!row || row.score === null) return null;
    assert(
      [0, 1, 2].includes(row.score) &&
        ["evidence", "benefit", "tradeoff"].every((key) => row[key]?.trim()),
    );
    sum += row.score;
  }
  return sum * 10;
}
export function result(meta, checks, metrics = {}, review = null) {
  const { development: dev, modelSpec } = meta;
  return {
    ...meta,
    checks,
    metrics,
    review,
    practices: practice(review),
    functional: score(checks.filter((c) => c.category === "function")),
    overall: score(checks),
    ...usage(dev, modelSpec.rates),
  };
}

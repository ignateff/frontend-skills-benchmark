import fs from "node:fs";
import { tmpdir } from "node:os";
import { compile } from "./build.mjs";
import { config, json, write, tree, validate, safe } from "./core.mjs";
import assert from "node:assert/strict";
import { suites, describe } from "../evaluator/run.mjs";

export function aggregate(rows, { fixture = false } = {}) {
  const groups = new Map(),
    seen = new Set();
  const runs = rows.map((row) => {
    assert.equal(!!row.fixture, fixture);
    const {
      id,
      group,
      model,
      task,
      hashes,
      development,
      build,
      functional,
      overall,
      practices,
      metrics,
    } = row;
    safe(id);
    assert(!seen.has(id));
    seen.add(id);
    const pilot = config.pilotIds.includes(id);
    if (!pilot) {
      const key = JSON.stringify([task, model, group, hashes]);
      if (!groups.has(key))
        groups.set(key, {
          task,
          model,
          group,
          hash: hashes.config.slice(0, 8),
          n: 0,
          eligible: 0,
          complete: 0,
          overall: [],
          practices: [],
        });
      const bucket = groups.get(key);
      bucket.n++;
      const eligible =
        development.status === "completed" && build.status === "passed";
      if (eligible) {
        bucket.eligible++;
        if (Number.isFinite(overall)) {
          bucket.overall.push(overall);
          bucket.complete++;
        }
        if (Number.isFinite(practices)) bucket.practices.push(practices);
      }
    }
    return {
      id,
      pilot,
      series: row.series ?? null,
      task,
      model,
      group,
      status: development.status,
      build: build.status,
      functional,
      overall,
      practices,
      metrics,
      guidance: development.guidance ?? null,
      skillCalls: development.skillCalls ?? null,
      seconds: development.seconds,
      tools: development.tools,
      fixes: development.fixes,
      tokens: row.tokens,
      estimatedUSD: row.estimatedUSD,
      go: row.go,
      provider: row.modelSpec?.provider,
      modelId: row.modelSpec?.id,
      checks: row.checks?.map(({ id, status }) => ({ id, status })),
      source: row.source,
      demo: row.demo,
    };
  });
  const mean = (values) =>
    values.length
      ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1))
      : null;
  return {
    fixture,
    runs,
    groups: [...groups.values()].map((g) => ({
      ...g,
      overall: mean(g.overall),
      reviewed: g.practices.length,
      practices: mean(g.practices),
    })),
  };
}
export function site(dest, data) {
  assert(!fs.existsSync(dest), "Output must be fresh");
  fs.cpSync("dashboard", dest, { recursive: true });
  write(dest + "/data.json", data);
  write(
    dest + "/criteria.json",
    Object.fromEntries(
      Object.entries(suites).map(([k, v]) => [k, v.map(describe)]),
    ),
  );
  fs.copyFileSync("protocol.md", dest + "/protocol.md");
}
if (
  process.argv[1] &&
  import.meta.filename === fs.realpathSync(process.argv[1])
) {
  const local = process.argv.includes("--local");
  const ids = local
    ? fs
        .readdirSync("results")
        .filter((id) => fs.existsSync("results/" + id + "/result.json"))
    : json("release.json");
  buildSite(ids, "_site", { local });
}
export function buildSite(ids, dest, { local = false, fixture = false } = {}) {
  const sha = process.env.GITHUB_SHA ?? "main";
  const scratch = fs.mkdtempSync(tmpdir() + "/pages-");
  try {
    const rows = ids.map((id) => {
      safe(id);
      const row = json("results/" + id + "/result.json");
      assert.equal(row.id, id);
      delete row.source;
      delete row.demo;
      delete row.dir;
      assert.equal(!!row.fixture, fixture);
      if (!local) {
        assert(
          fixture ||
            [
              "completed",
              "failed",
              "timeout",
              "error",
              "rate_limited",
              "outside_plan",
              "billing_unknown",
              "provider_error",
              "interrupted",
            ].includes(row.development.status),
        );
        const app = validate(row);
        row.source =
          "https://github.com/ignateff/frontend-skills-benchmark/tree/" +
          sha +
          "/" +
          app;
        if (row.build.status === "passed") {
          assert.equal(row.build.source, tree(app));
          const rebuilt = compile(scratch, app, config.tasks[row.task].starter);
          assert.equal(
            rebuilt.output,
            row.build.output,
            "Build differs from frozen artifact",
          );
          row.demo = "demos/" + id + "/";
          row.dir = rebuilt.dir;
        }
      }
      return row;
    });
    if (dest === "_site" && fs.existsSync(dest))
      fs.rmSync(dest, { recursive: true });
    site(dest, aggregate(rows, { fixture }));
    for (const row of rows)
      if (row.demo && !local)
        fs.cpSync(row.dir, dest + "/" + row.demo, { recursive: true });
    console.log("Dashboard:", rows.length, "runs");
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

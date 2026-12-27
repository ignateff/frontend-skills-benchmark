import { requireKey, preflight, meters, catalog } from "./go.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { compile } from "./build.mjs";
import {
  config,
  json,
  write,
  tree,
  prepare,
  validate,
  safe,
  taskPrompt,
} from "./core.mjs";
import { session, verify } from "./session.mjs";
import { evaluate, describe, suites } from "../evaluator/run.mjs";
import { result } from "./metrics.mjs";

const [cmd, id, ...args] = process.argv.slice(2);
function plan() {
  const schedule = [];
  let seed = config.seed;
  for (const task of Object.keys(config.tasks))
    for (const model of Object.keys(config.models)) {
      for (let r = 1; r <= config.repeats; r++) {
        const groups = Object.keys(config.groups);
        for (let i = groups.length - 1; i > 0; i--) {
          seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
          const j = Math.floor((seed / 2 ** 32) * (i + 1));
          [groups[i], groups[j]] = [groups[j], groups[i]];
        }
        for (const g of groups)
          schedule.push([
            safe([config.series, task, model, r, g].join("-")),
            g,
            task,
            model,
            r,
          ]);
      }
    }
  return schedule;
}
if (cmd === "plan" || cmd === "prepare-all") {
  for (const row of plan()) {
    if (cmd === "prepare-all") prepare(...row);
    console.log(row[0]);
  }
} else if (cmd === "prepare") {
  const [g, task, model] = args;
  prepare(id, g, task, model);
} else if (cmd === "go-check") {
  const model =
    config.models[safe(id === "--catalog" ? "flash" : (id ?? "flash"))];
  if (args.includes("--catalog") || id === "--catalog")
    console.log(await catalog(model));
  else console.log(await preflight(model, requireKey()));
} else if (cmd === "verify") {
  await verify();
} else if (cmd === "criteria") {
  console.table(suites[id ?? "shop"].map(describe));
} else if (["generate", "build", "evaluate", "report"].includes(cmd)) {
  const root = "runs/" + safe(id),
    file = root + "/meta.json",
    out = "results/" + id;
  const meta = json(file);
  assert.equal(meta.id, id);
  const task = config.tasks[meta.task];
  const suite = suites[task.suite];
  const app = validate(meta);
  const save = () => write(file, meta);
  const skipped = () =>
    suite.map((spec) => ({ ...describe(spec), status: "unmeasured" }));
  function report(checks = skipped(), metrics = {}) {
    fs.mkdirSync(out, { recursive: true });
    const review = fs.existsSync(root + "/review.json")
      ? json(root + "/review.json")
      : null;
    write(out + "/result.json", result(meta, checks, metrics, review));
  }
  if (cmd === "generate") {
    assert(
      args[0] === "--go",
      "Live stage requires --go. Disable Use balance in OpenCode Console first.",
    );
    assert(!meta.fixture, "Fixture IDs cannot start a paid session");
    assert.equal(meta.development.status, "prepared");
    assert.equal(tree(app), meta.hashes.starter);
    const key = requireKey();
    const profiles = await verify(meta.modelSpec, task);
    const go = await preflight(meta.modelSpec, key);
    const tag = profiles[meta.group].tag;
    meta.tools.image = tag;
    meta.tools.available = profiles[meta.group].skills;
    meta.development = {
      go,
      status: "running",
      started: new Date().toISOString(),
    };
    save();
    report();
    try {
      Object.assign(
        meta.development,
        await session({
          key,
          model: meta.modelSpec,
          app,
          tag,
          prompt: taskPrompt(task, meta.group),
          timeout: meta.limit,
          log: root,
        }),
      );
    } catch (e) {
      meta.development.status = "error";
      throw e;
    } finally {
      try {
        go.after = await meters(key);
      } catch {
        go.after = null;
        console.warn("Go quota after run unavailable");
      }
      save();
      report();
    }
    console.log(id, meta.development.status, meta.development.httpStatus ?? "");
    if (meta.development.status !== "completed") process.exitCode = 1;
  } else if (cmd === "build") {
    delete meta.raw;
    meta.build = { status: "error" };
    try {
      meta.build = compile(root, app, task.starter);
    } catch (e) {
      meta.build.status = [1, 2].includes(e.status) ? "failed" : "error";
      fs.writeFileSync(
        root + "/build.log",
        String(e.stdout ?? "") + "\n" + e.message,
      );
      process.exitCode = 1;
    } finally {
      save();
      report();
    }
  } else if (cmd === "report") {
    const old = json(out + "/result.json");
    if (fs.existsSync(root + "/annotations.json")) {
      const { fixes, evidence } = json(root + "/annotations.json");
      assert(Number.isSafeInteger(fixes) && fixes >= 0 && evidence?.trim());
      meta.development.fixes = fixes;
      meta.development.fixEvidence = evidence;
      save();
    }
    report(old.checks, old.metrics);
  } else {
    assert.equal(meta.build.status, "passed");
    assert.equal(meta.build.source, tree(app));
    assert.equal(meta.build.output, tree(meta.build.dir));
    const checks = skipped(),
      metrics = {};
    const rawDir = fs.mkdtempSync(out + "/raw-");
    meta.raw = rawDir;
    save();
    report(checks, metrics);
    await evaluate(meta.build.dir, task.suite, (check, raw) => {
      const i = checks.findIndex((x) => x.id === check.id);
      checks[i] = check;
      write(rawDir + "/" + check.id + ".json", raw);
      for (const k of ["jsGzip", "cls", "interactions", "lcp"])
        if (raw[k] != null) metrics[k] = raw[k];
      if (raw.lighthouse)
        metrics.lighthouse =
          raw.lighthouse.categories.performance?.score ?? null;
      if (check.status === "error") process.exitCode = 1;
      console.log(check.id, check.status);
      report(checks, metrics);
    });
  }
} else
  throw Error(
    "Expected plan | prepare-all | prepare ID GROUP [TASK MODEL] | verify | criteria | go-check [MODEL] [--catalog] | generate ID --go | build ID | evaluate ID | report ID",
  );

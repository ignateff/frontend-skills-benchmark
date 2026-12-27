import { buildSite } from "./site.mjs";
// Exercise the public CLI on throwaway, explicitly labelled probes.
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { json, read, tree } from "./core.mjs";
import { checks } from "../evaluator/shop.mjs";
const id = "fixture-" + randomUUID();
const root = "runs/" + id,
  out = "results/" + id;
const run = (cmd, ...args) =>
  spawnSync(process.execPath, ["scripts/bench.mjs", cmd, id, ...args], {
    stdio: "inherit",
  }).status;
const result = () => json(out + "/result.json");
assert.equal(run("prepare", "A"), 0);
try {
  const app = root + "/app";
  const hash = tree("starter");
  assert.equal(tree(app), hash);
  fs.writeFileSync(app + "/src/bad.ts", 'const a: number = "oops"');
  assert.equal(run("build"), 1);
  assert.equal(result().build.status, "failed");
  assert(
    result().fixture &&
      result().overall === null &&
      result().checks.every((x) => x.status === "unmeasured"),
  );
  fs.unlinkSync(app + "/src/bad.ts");
  const data = json("starter/src/products.json");
  const sorted = [...data].sort((a, b) => a.price - b.price);
  const samples = {
    first: data.slice(0, 12),
    last: data.slice(-1),
    mixed: [10, 13, 16, 19].map((i) => data[i - 1]),
    single: [data[1]],
    asc: sorted.slice(0, 12),
    desc: sorted.reverse().slice(0, 12),
  };
  fs.writeFileSync(
    app + "/index.html",
    read("evaluator/probe.html").replace(
      'src="probe.js"',
      'type="module" src="./src/probe.js"',
    ),
  );
  fs.writeFileSync(
    app + "/src/probe.js",
    'const fault="", samples=' +
      JSON.stringify(samples) +
      ";\n" +
      read("evaluator/probe.js"),
  );
  assert.equal(run("build"), 0);
  assert.equal(run("evaluate"), 0);
  assert.equal(result().checks.length, checks.length);
  assert.deepEqual(
    result()
      .checks.filter((c) => c.status !== "pass")
      .map((c) => c.id),
    [],
  );
  assert.equal(tree("starter"), hash);
  assert.equal(result().practices, null);
  assert.equal(result().estimatedUSD.peak, null);
  const before = read(out + "/result.json");
  const original = tree(root);
  buildSite([id], out + "/preview", { fixture: true });
  assert.equal(tree(root), original);
  assert.equal(read(out + "/result.json"), before);
  const page = json(out + "/preview/data.json");
  assert(page.fixture && page.runs[0].demo);
  assert(fs.existsSync(out + "/preview/" + page.runs[0].demo + "index.html"));
  console.log("CLI fixture verified");
} finally {
  for (const dir of [root, out])
    fs.rmSync(dir, { recursive: true, force: true });
}

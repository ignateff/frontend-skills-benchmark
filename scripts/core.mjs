import Ajv from "ajv";
import fs from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
export const read = (file) => fs.readFileSync(file, "utf8");
export const json = (file) => JSON.parse(read(file));
export const write = (file, value) =>
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
export const config = json("experiment.json");
const schema = new Ajv().compile(json("experiment.schema.json"));
assert(schema(config), JSON.stringify(schema.errors));
export const safe = (id) => {
  assert(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(id ?? ""), "Invalid ID");
  return id;
};
export const digest = (data) => createHash("sha256").update(data).digest("hex");
const ignored = new Set(["dist", ".DS_Store", "node_modules", ".git"]);
export function tree(root, filter = () => true) {
  const items = [];
  function walk(dir) {
    for (const name of fs.readdirSync(join(root, dir)).sort()) {
      const rel = join(dir, name);
      const file = join(root, rel);
      const stat = fs.lstatSync(file);
      assert(!stat.isSymbolicLink(), "Unexpected link " + file);
      if (ignored.has(name)) continue;
      if (stat.isDirectory()) walk(rel);
      else {
        assert(stat.isFile());
        if (filter(rel)) items.push([rel, digest(fs.readFileSync(file))]);
      }
    }
  }
  walk("");
  return digest(JSON.stringify(items));
}
export function freeze(task) {
  return {
    starter: tree(task.starter),
    prompt: digest(read(task.prompt)),
    config: digest(read("experiment.json")),
    profiles: tree("profiles"),
    scripts: tree("scripts"),
    evaluator: tree("evaluator"),
    lock: digest(read("package-lock.json")),
    dockerignore: digest(read(".dockerignore")),
  };
}
export function taskPrompt(task, group) {
  const base = read(task.prompt);
  const instruction = config.groups[group]?.instruction;
  return instruction ? base.trimEnd() + "\n\n" + instruction + "\n" : base;
}
export const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8", maxBuffer: 8e6 }).trim();
export const image = (target, starter = "starter") => {
  const args = [
    "build",
    "--quiet",
    "-f",
    "profiles/Dockerfile",
    "--target",
    safe(target),
    "--build-arg",
    "STARTER=" + starter,
    "--build-arg",
    "RUN_UID=" + (process.getuid() || 1000),
    ".",
  ];
  return docker(...args)
    .split("\n")
    .at(-1);
};
export const isolated = [
  "--rm",
  "--network=none",
  "--cap-drop=ALL",
  "--security-opt=no-new-privileges",
  "--pids-limit=256",
  "--memory=3g",
  "--cpus=2",
];
export function settings(model) {
  return JSON.stringify({
    model: model.provider + "/" + model.id,
    autoupdate: false,
    share: "disabled",
    permission: {
      external_directory: "allow",
      webfetch: "deny",
      websearch: "deny",
      task: "deny",
    },
    enabled_providers: [model.provider],
    provider: {
      [model.provider]: {
        npm: "@ai-sdk/openai-compatible",
        options: { baseURL: "http://127.0.0.1:9876", apiKey: "offline-relay" },
        models: {
          [model.id]: {
            name: model.id,
            tool_call: true,
          },
        },
      },
    },
  });
}
export function mounted(app, mode = "rw") {
  return ["src", "index.html"].flatMap((name) => [
    "-v",
    resolve(app, name) + ":/work/" + name + ":" + mode,
  ]);
}
export function prepare(
  id,
  group,
  taskName = "shop",
  modelName = "flash",
  repeat = 1,
) {
  const task = config.tasks[safe(taskName)],
    model = config.models[safe(modelName)];
  assert(task && model && Object.hasOwn(config.groups, safe(group)));
  assert(!config.pilotIds.includes(id), "Reserved pilot ID");
  const root = "runs/" + safe(id);
  fs.mkdirSync(root);
  fs.cpSync(task.starter, root + "/app", {
    recursive: true,
    filter: (file) => !ignored.has(file.split("/").at(-1)),
  });
  const hashes = freeze(task);
  assert.equal(tree(root + "/app"), hashes.starter);
  const meta = {
    id,
    series: config.series,
    fixture: id.startsWith("fixture-"),
    group,
    task: taskName,
    model: modelName,
    repeat,
    hashes,
    effectivePromptHash: digest(taskPrompt(task, group)),
    tools: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      npm: process.env.npm_config_user_agent ?? null,
      docker: docker("version", "--format", "{{.Server.Version}}"),
      packages: json("package.json").devDependencies,
      starter: json(task.starter + "/package.json"),
      opencode: json("profiles/package.json").dependencies["opencode-ai"],
      skills: config.groups[group].skills,
      guidance: config.groups[group].skills.includes("modern-web-guidance")
        ? json("profiles/B/package.json").dependencies["modern-web-guidance"]
        : null,
    },
    modelSpec: model,
    limit: config.seconds,
    development: { status: "prepared" },
    build: { status: "pending" },
  };
  write(root + "/meta.json", meta);
  return meta;
}
export function validate(meta) {
  const task = config.tasks[meta.task];
  assert.deepEqual(meta.hashes, freeze(task), "Protocol changed");
  assert.deepEqual(meta.modelSpec, config.models[meta.model]);
  assert.equal(meta.limit, config.seconds);
  assert.equal(meta.series, config.series);
  assert.equal(meta.effectivePromptHash, digest(taskPrompt(task, meta.group)));
  assert.deepEqual(meta.tools.skills, config.groups[meta.group].skills);
  const app = "runs/" + safe(meta.id) + "/app";
  const fixed = (f) =>
    f !== "index.html" && (!f.startsWith("src/") || f === "src/products.json");
  assert.equal(
    tree(app, fixed),
    tree(task.starter, fixed),
    "Frozen files changed",
  );
  return app;
}

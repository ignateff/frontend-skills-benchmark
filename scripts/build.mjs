import fs from "node:fs";
import { resolve } from "node:path";
import { docker, image, isolated, mounted, tree } from "./core.mjs";

// Rebuild only from the pinned toolchain; do not execute submitted npm scripts.
export function compile(root, app, starter) {
  const tag = image("base", starter);
  const dir = fs.mkdtempSync(root + "/dist-");
  const log = docker(
    "run",
    ...isolated,
    "--user",
    process.getuid() + ":" + process.getgid(),
    "-e",
    "HOME=/tmp",
    ...mounted(app, "ro"),
    "-v",
    resolve(dir) + ":/work/dist",
    tag,
    "npm",
    "run",
    "build",
  );
  fs.writeFileSync(root + "/build.log", log);
  return {
    status: "passed",
    image: tag,
    dir,
    source: tree(app),
    output: tree(dir),
  };
}

// Runs inside a networkless container. Only JSON messages cross stdio.
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { spawn } from "node:child_process";
const send = (data) => console.log(JSON.stringify(data));
let serial = 0;
const responses = new Map();
const server = createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/chat/completions")
    return res.writeHead(403).end();
  let body = "";
  for await (const part of req.setEncoding("utf8")) body += part;
  const id = ++serial;
  responses.set(id, res);
  send({ id, body });
});
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, chunk, status, end } = JSON.parse(line);
  const res = responses.get(id);
  if (!res) return;
  if (status && res.headersSent) {
    responses.delete(id);
    res.destroy();
    return;
  }
  if (status) res.writeHead(status, { "Content-Type": "text/event-stream" });
  if (chunk) res.write(Buffer.from(chunk, "base64"));
  if (end) {
    res.end();
    responses.delete(id);
  }
});
// Fail before a provider request if the container cannot edit its workspace.
import { accessSync, constants } from "node:fs";
for (const path of ["/work/src", "/work/index.html"])
  accessSync(path, constants.W_OK);
server.listen(9876, "127.0.0.1", () => {
  const child = spawn(
    "opencode",
    ["run", "--format", "json", "--model", process.env.MODEL, process.env.TASK],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  createInterface({ input: child.stdout }).on("line", (event) =>
    send({ event }),
  );
  child.on("close", (code) => process.exit(code ?? 1));
});

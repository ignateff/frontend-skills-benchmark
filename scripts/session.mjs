import { completion, billingIssue, parseCompletion } from "./go.mjs";
import { guidanceEvidence } from "./guidance.mjs";
import { createInterface } from "node:readline";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs, { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { config, docker, isolated, settings, mounted, image } from "./core.mjs";

// Only this host process knows the key. The container has no NIC, host mounts
// beyond this run's editable code, provider credentials or Docker socket.
export async function session({
  model,
  app,
  tag,
  prompt,
  timeout,
  log,
  key,
  mock = false,
}) {
  assert(
    mock || (key && log),
    "A live run requires a Go key and a log directory",
  );
  const start = Date.now(),
    name = "bench-" + randomUUID();
  const args = [
    "run",
    "-i",
    "--name",
    name,
    ...isolated,
    ...(app ? mounted(app) : []),
    "-e",
    "MODEL=" + model.provider + "/" + model.id,
    "-e",
    "TASK=" + prompt,
    "-e",
    "OPENCODE_CONFIG_CONTENT=" + settings(model),
    tag,
    "node",
    "/opt/relay.mjs",
  ];
  const child = spawn("docker", args, { stdio: ["pipe", "pipe", "inherit"] });
  const exit = new Promise((resolve, reject) => {
    child.on("close", resolve);
    child.on("error", reject);
  });
  let stopReason = null,
    httpStatus = null;
  const abort = new AbortController();
  function stop(reason) {
    if (stopReason) return;
    stopReason = reason;
    abort.abort();
    try {
      docker("kill", name);
    } catch {
      child.kill();
    }
  }
  const timer = setTimeout(() => stop("timeout"), timeout * 1000);
  child.stdin.on("error", () => {});
  const send = (x) => child.stdin.write(JSON.stringify(x) + "\n");
  const observedMaxTokens = new Set();
  const raw = [],
    events = [];
  let advertised = false,
    toolRequests = 0,
    requests = 0,
    failed = false;
  async function respond({ id, body }) {
    const request = JSON.parse(body);
    assert.equal(request.model, model.id);
    assert(request.stream);
    if (stopReason) return;
    requests++;
    if (request.tools?.length) {
      advertised ||= JSON.stringify(request).includes("modern-web-guidance");
      toolRequests++;
      observedMaxTokens.add(
        request.max_tokens ??
          request.max_completion_tokens ??
          request.max_output_tokens ??
          null,
      );
    }
    let response;
    if (mock === 429) {
      response = new Response(null, { status: 429 });
    } else if (mock) {
      // Verify what the model actually receives, as well as debug discovery.
      const probeWrite = request.tools?.length && toolRequests === 1;
      const delta = probeWrite
        ? {
            role: "assistant",
            tool_calls: [
              {
                index: 0,
                id: "fixture_call",
                type: "function",
                function: {
                  name: "write",
                  arguments: JSON.stringify({
                    filePath: "/work/src/probe.txt",
                    content: "offline",
                  }),
                },
              },
            ],
          }
        : { role: "assistant", content: "OK" };
      const lines = [delta, {}].map(
        (delta, i) =>
          "data: " +
          JSON.stringify({
            id: "fixture",
            object: "chat.completion.chunk",
            created: 1,
            model: model.id,
            choices: [
              {
                index: 0,
                delta,
                finish_reason: i ? (probeWrite ? "tool_calls" : "stop") : null,
              },
            ],
          }) +
          "\n\n",
      );
      const usage = {
        prompt_tokens: 15,
        completion_tokens: 4,
        cost: 0,
        opencode: {
          billing_source: "go",
          list_cost: 0.000004,
          allowance: 0.000004,
          tokens: {
            input: 10,
            output: 4,
            reasoning: 1,
            cache_read: 5,
            cache_write_5m: 0,
            cache_write_1h: 0,
          },
        },
      };
      lines.push(
        "data: " +
          JSON.stringify({ model: model.id, choices: [], usage }) +
          "\n\n",
      );
      response = new Response(lines.join("") + "data: [DONE]\n\n");
    } else {
      response = await completion({
        request,
        model,
        sessionId: name,
        key,
        signal: abort.signal,
      });
    }
    if (!response.ok) {
      httpStatus = response.status;
      stop(response.status === 429 ? "rate_limited" : "provider_error");
      await response.body?.cancel();
      return;
    }
    send({ id, status: response.status });
    let content = "";
    const decoder = new TextDecoder();
    for await (const chunk of response.body) {
      content += decoder.decode(chunk, { stream: true });
      send({ id, chunk: Buffer.from(chunk).toString("base64") });
    }
    const parsed = parseCompletion(content + decoder.decode());
    if (parsed.usage) {
      const row = {
        id,
        time: new Date().toISOString(),
        model: parsed.model,
        usage: parsed.usage,
      };
      raw.push(row);
      if (log) appendFileSync(log + "/usage.jsonl", JSON.stringify(row) + "\n");
    }
    const problem = billingIssue(parsed.usage);
    if (problem || !parsed.done) {
      stop(problem ?? "interrupted");
      return;
    }
    send({ id, end: true });
  }
  const jobs = [];
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      const msg = JSON.parse(line);
      if ("body" in msg) {
        jobs.push(respond(msg).catch(() => stop("provider_error")));
        continue;
      }
      if (log) appendFileSync(log + "/events.jsonl", msg.event + "\n");
      try {
        const e = JSON.parse(msg.event);
        events.push(e);
        if (e.type === "error") {
          console.error(e.error);
          failed = true;
        }
      } catch {
        failed = true;
      }
    }
    const code = await exit;
    await Promise.all(jobs);
    const completed = events.some((e) => e.type === "text");
    return {
      status:
        stopReason ??
        (code || failed || !completed || !requests ? "failed" : "completed"),
      httpStatus,
      seconds: (Date.now() - start) / 1000,
      requests,
      advertised,
      toolRequests,
      observedMaxTokens: [...observedMaxTokens],
      tools: events.length
        ? events.filter((e) => e.type === "tool_use").length
        : null,
      fixes: null,
      usage: raw,
      guidance: guidanceEvidence(events),
      skillCalls: events
        .filter((e) => e.part?.tool === "skill")
        .map((e) => e.part.state?.input?.name),
    };
  } finally {
    clearTimeout(timer);
    abort.abort();
    if (child.exitCode === null)
      try {
        docker("kill", name);
      } catch {}
  }
}

export async function verify(
  model = config.models.flash,
  task = config.tasks.shop,
) {
  const report = {};
  for (const [key, group] of Object.entries(config.groups)) {
    const tag = image(group.target, task.starter);
    const run = (...args) =>
      docker(
        "run",
        ...isolated,
        "-e",
        "OPENCODE_CONFIG_CONTENT=" + settings(model),
        tag,
        ...args,
      );
    const skills = JSON.parse(run("opencode", "debug", "skill"))
      .map((x) => x.name)
      .sort();
    const resolved = JSON.parse(run("opencode", "debug", "config"));
    assert.equal(resolved.model, model.provider + "/" + model.id);
    assert(!resolved.mcp || !Object.keys(resolved.mcp).length);
    run(
      "sh",
      "-ec",
      'test ! -e /var/run/docker.sock && test ! -e /work/.git && test ! -e /work/evaluator && test ! -e /work/runs && test ! -e /work/.agents && test -z "$OPENCODE_API_KEY" && npm run build',
    );
    if (key === "A") {
      assert(!skills.includes("modern-web-guidance"));
      run(
        "sh",
        "-ec",
        "! command -v modern-web-guidance && test ! -e /opt/guide",
      );
    } else if (group.skills.includes("modern-web-guidance")) {
      const guides = JSON.parse(
        run("modern-web-guidance", "search", "modal dialog"),
      );
      assert(guides.some((x) => x.id === "dialog"));
      assert.match(
        run("modern-web-guidance", "retrieve", "dialog"),
        /dialog|saved to/i,
      );
    }
    const app = fs.mkdtempSync(tmpdir() + "/bench-profile-");
    fs.cpSync(task.starter + "/src", app + "/src", { recursive: true });
    fs.copyFileSync(task.starter + "/index.html", app + "/index.html");
    try {
      const probe = await session({
        app,
        model,
        tag,
        prompt: "Return OK",
        timeout: 45,
        mock: true,
      });
      console.log(
        key,
        skills,
        probe.status,
        probe.requests,
        "max_tokens",
        probe.observedMaxTokens,
      );
      assert.equal(probe.status, "completed");
      assert(probe.toolRequests > 0);
      assert.equal(
        probe.advertised,
        group.skills.includes("modern-web-guidance"),
      );
      assert.equal(
        fs.readFileSync(app + "/src/probe.txt", "utf8").trim(),
        "offline",
      );
      assert(probe.tools >= 1);
      assert.equal(probe.usage.length, probe.requests);
      assert(
        probe.usage.every((row) => row.usage.opencode.billing_source === "go"),
      );
      if (key === "A") {
        const limited = await session({
          app,
          model,
          tag,
          prompt: "Offline quota check",
          timeout: 30,
          mock: 429,
        });
        assert.equal(limited.status, "rate_limited");
        assert.equal(limited.httpStatus, 429);
        console.log("Offline HTTP 429 stopped the session");
      }
      report[key] = { tag, skills, resolved, probe };
    } finally {
      fs.rmSync(app, { recursive: true, force: true });
    }
  }
  const baseline = report.A.skills;
  for (const [k, profile] of Object.entries(report)) {
    assert.deepEqual(
      profile.skills,
      [...baseline, ...config.groups[k].skills].sort(),
    );
    assert.deepEqual(profile.resolved, report.A.resolved);
    assert.deepEqual(
      profile.probe.observedMaxTokens,
      report.A.probe.observedMaxTokens,
    );
  }
  return report;
}

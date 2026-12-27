import assert from "node:assert/strict";

const root = "https://opencode.ai/inference/go";
const chat = root + "/openai/v1";
const client = "frontend-skills-benchmark/1.0 (OpenCode)";
const windows = ["rolling", "weekly", "monthly"];

export function requireKey() {
  const key = process.env.OPENCODE_API_KEY?.trim();
  if (!key)
    throw Error(
      "Set OPENCODE_API_KEY on the host using a key covered by OpenCode Go.",
    );
  delete process.env.OPENCODE_API_KEY; // Keep the key out of child process environments.
  return key;
}
async function get(path, key, transport) {
  const headers = { "user-agent": client };
  if (key) headers.authorization = "Bearer " + key;
  const response = await transport(root + path, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers,
  });
  if (!response.ok)
    throw Error("OpenCode Go " + path + " HTTP " + response.status);
  return response.json();
}

export async function catalog(model, transport = fetch) {
  assert.equal(model.provider, "opencode-go");
  const { data } = await get("/v1/models", null, transport);
  const row = data.find((x) => x.id === model.id);
  assert(row?.go, "Model is missing from the Go catalog");
  assert.equal(
    row.canonical_id,
    model.versionExpected,
    "Go model revision changed",
  );
  assert.equal(
    row.api?.["chat-completions"]?.base_url,
    chat,
    "Go endpoint changed",
  );
  return {
    id: row.id,
    canonicalId: row.canonical_id,
    checkedAt: new Date().toISOString(),
  };
}
export async function meters(key, transport = fetch) {
  const { usage } = await get("/v1/usage", key, transport);
  const result = {};
  for (const name of windows) {
    const { status, percent, resetsAt } = usage?.[name] ?? {};
    assert(
      ["ok", "rate-limited"].includes(status) &&
        Number.isFinite(percent) &&
        percent >= 0,
      "Invalid Go meter: " + name,
    );
    result[name] = { status, percent, resetsAt: resetsAt ?? null };
  }
  return result;
}
export async function preflight(model, key, transport = fetch) {
  const snapshot = await catalog(model, transport);
  const before = await meters(key, transport);
  const blocked = windows.filter(
    (k) => before[k].status !== "ok" || before[k].percent >= 100,
  );
  if (blocked.length)
    throw Error(
      "Go quota exhausted: " +
        blocked
          .map((k) => k + " resets " + (before[k].resetsAt ?? "unknown"))
          .join(", "),
    );
  return { snapshot, before };
}

// Origin, path, key and session are host-controlled. No forwarded client headers.
export function completion(
  { request, model, sessionId, key, signal },
  transport = fetch,
) {
  assert(
    model.provider === "opencode-go" &&
      request.model === model.id &&
      request.stream === true,
  );
  return transport(chat + "/chat/completions", {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      authorization: "Bearer " + key,
      "content-type": "application/json",
      "user-agent": client,
      "x-opencode-session": sessionId,
    },
    body: JSON.stringify({
      ...request,
      stream_options: { ...request.stream_options, include_usage: true },
    }),
  });
}

export function billingIssue(usage) {
  const source = usage?.opencode?.billing_source;
  if (!source) return "billing_unknown";
  if (!["go", "go-plus", "go-teams"].includes(source) || usage.cost > 0)
    return "outside_plan";
  return null;
}

export function parseCompletion(content) {
  let done = false,
    usage = null,
    model = null;
  for (const line of content.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (data === "[DONE]") {
      done = true;
      continue;
    }
    const event = JSON.parse(data);
    if (event.error) throw Error("Go stream error");
    model = event.model ?? model;
    if (event.usage) usage = event.usage;
  }
  return { done, usage, model };
}

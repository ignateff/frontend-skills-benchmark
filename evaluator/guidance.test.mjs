import assert from "node:assert/strict";
import { test } from "node:test";
import { config, read, taskPrompt } from "../scripts/core.mjs";
import { guidanceEvidence } from "../scripts/guidance.mjs";

test("v3 group A keeps the exact task and B gets only the configured instruction", () => {
  const task = config.tasks.shop;
  assert.equal(taskPrompt(task, "A"), read(task.prompt));
  assert.equal(
    taskPrompt(task, "B"),
    read(task.prompt).trimEnd() + "\n\n" + config.groups.B.instruction + "\n",
  );
  assert(config.pilotIds.includes("v2-shop-flash-1-A"));
  assert(config.pilotIds.includes("v2-shop-flash-1-B"));
});

test("records successful skill and guidance CLI events, not agent claims or failed commands", () => {
  const event = (tool, input, exit = 0, status = "completed") => ({
    type: "tool_use",
    part: { tool, state: { status, input, metadata: { exit } } },
  });
  const events = [
    { type: "text", part: { text: "I used modern-web-guidance" } },
    event("skill", { name: "modern-web-guidance" }, 0, "error"),
    event("skill", { name: "modern-web-guidance" }),
    event("bash", { command: "echo modern-web-guidance search test" }),
    event("bash", { command: "modern-web-guidance search dialog" }, 1),
    event("bash", { command: "modern-web-guidance search dialog" }),
    event("bash", {
      command: "cd /work && modern-web-guidance retrieve dialog",
    }),
  ];
  assert.deepEqual(guidanceEvidence(events), {
    loaded: true,
    searches: 1,
    retrievals: 1,
    evidence: [
      { line: 3, action: "load" },
      { line: 6, action: "search" },
      { line: 7, action: "retrieve" },
    ],
  });
  assert.deepEqual(guidanceEvidence([]), {
    loaded: false,
    searches: 0,
    retrievals: 0,
    evidence: [],
  });
});

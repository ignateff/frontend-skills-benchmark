// Evidence is taken from completed tool events, not agent assertions.
export function guidanceEvidence(events) {
  const evidence = [];
  for (const [i, event] of events.entries()) {
    if (event.type !== "tool_use") continue;
    const { tool, state } = event.part ?? {};
    if (state?.status !== "completed") continue;
    const input = state.input ?? {};
    if (tool === "skill" && input.name === "modern-web-guidance") {
      evidence.push({ line: i + 1, action: "load" });
    }
    if (tool !== "bash" || state.metadata?.exit !== 0) continue;
    const command = typeof input.command === "string" ? input.command : "";
    for (const action of ["search", "retrieve"]) {
      // Direct invocations, including after shell separators. The raw event
      // remains available for review of compound commands and actual output.
      const invoked = new RegExp(
        "(?:^|[;&|\\n])\\s*(?:/[^\\s;|&]+/)?modern-web-guidance\\s+" +
          action +
          "(?:\\s|$)",
      ).test(command);
      if (invoked) evidence.push({ line: i + 1, action });
    }
  }
  return {
    loaded: evidence.some((x) => x.action === "load"),
    searches: evidence.filter((x) => x.action === "search").length,
    retrievals: evidence.filter((x) => x.action === "retrieve").length,
    evidence,
  };
}

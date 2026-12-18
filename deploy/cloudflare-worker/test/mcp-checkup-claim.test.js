import assert from "node:assert/strict";
import test from "node:test";
import worker from "../src/index.js";

const origin = "https://agendamcp.dpdns.org";
const path = "/.well-known/mcp-checkup-claim.txt";
const proof = "d360a336-71a7-48d2-8bb9-f7b8c44debd3";
const expires = Date.parse("2026-12-19T09:26:33.347Z");

test("MCP Checkup proof is exact, scoped to the canonical HTTPS GET, and expires", async (t) => {
  const now = t.mock.method(Date, "now", () => expires - 1);
  const response = await worker.fetch(new Request(origin + path));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(await response.text(), proof);

  for (const [url, method] of [
    ["https://output-verification.agendamcp.dpdns.org" + path, "GET"],
    ["http://agendamcp.dpdns.org" + path, "GET"],
    [origin + path, "POST"],
    [origin + path + "/", "GET"]
  ]) {
    const unrelated = await worker.fetch(new Request(url, { method }));
    assert.notEqual(await unrelated.text(), proof);
  }

  now.mock.mockImplementation(() => expires);
  const expired = await worker.fetch(new Request(origin + path));
  assert.equal(expired.status, 404);
  assert.notEqual(await expired.text(), proof);
});

test("Agenda MCP discovery is unchanged", async () => {
  const response = await worker.fetch(new Request(origin + "/mcp/agent", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })
  }));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.ok(data.result.tools.some(tool => tool.name === "strategic_risk_triage"));
});

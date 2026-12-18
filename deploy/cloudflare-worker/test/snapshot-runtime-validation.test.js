import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleRequest } from "../src/index.js";
import { __resetCache, matchCounterparty } from "../src/upstream_snapshot.js";
import { SNAPSHOT_HOST, SNAPSHOT_PATH } from "../src/snapshot-assets.js";
import { publishedSnapshotFixture } from "./snapshot-test-fixture.js";

const deployedUrl = `https://${SNAPSHOT_HOST}${SNAPSHOT_PATH}`;
const request = JSON.parse(readFileSync(new URL("../../../examples/cis-secondary-sanctions/contract/ready_for_human_review.request.json", import.meta.url), "utf8"));
const environment = (raw) => ({
  AGENT_PROFILE: "cis_secondary_sanctions",
  VIZIER_DISABLED: "1",
  SNAPSHOT_INDEX_URL: deployedUrl,
  SNAPSHOT_ASSETS: { fetch: async () => Response.json(raw) }
});

test("CIS does not report zero name matches for fresh-looking invalid or incomplete snapshots", async () => {
  const invalidVariants = new Map([
    ["timestamp only", raw => ({ generated_at_utc: raw.generated_at_utc })],
    ["empty names", raw => ({...raw, entries: [], summary:{...raw.summary, name_count:0}})],
    ["inconsistent name count", raw => ({...raw, summary:{...raw.summary, name_count:99}})],
    ["missing official feed", raw => ({...raw, src:raw.src.slice(0,3), entries:raw.entries.slice(0,3), summary:{source_count:3,name_count:3}})],
    ["duplicate source", raw => ({...raw, src:[...raw.src.slice(0,3),raw.src[2]]})],
    ["declared feed without names", raw => ({...raw, entries:raw.entries.slice(0,3), summary:{source_count:4,name_count:3}})],
    ["invalid row reference", raw => ({...raw, entries:[...raw.entries.slice(0,3),["EXAMPLE UK RECORD",4]]})],
    ["invalid typed row", raw => ({...raw, schema_version:"sanctions-name-index-compact.v2",types:["entity"],entries:raw.entries.map(([name,src])=>[name,src,1])})]
  ]);
  for (const [label, change] of invalidVariants) {
    __resetCache();
    const env = environment(change(publishedSnapshotFixture()));
    const res = await handleRequest(new Request("https://example.test/v1/cis-secondary-sanctions/exposure", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request)
    }), env);
    assert.equal(res.status, 200, label);
    const response = await res.json();
    assert.equal(response.screening_assessment.status, "not_assessed", label);
    assert.equal(response.screening_assessment.name_matches, null, label);
    assert.equal(response.next_action, "insufficient", label);
    assert.equal(response.authorization_granted, false, label);
  }
  __resetCache();
});

test("exact normalized name prioritizes all matching official lists within the existing cap", async () => {
  __resetCache();
  const raw = publishedSnapshotFixture();
  raw.entries = Array.from({ length: 6 }, () => ["EXAMPLECO", 0]);
  raw.entries.push(["EXAMPLECO", 1], ["EXAMPLECO", 2], ["EXAMPLECO", 3]);
  raw.summary.name_count = raw.entries.length;
  const env = environment(raw);
  const result = await matchCounterparty(env, { name: "Exampleco" });
  assert.equal(result.status, "success");
  assert.equal(result.matches.length, 5);
  assert.deepEqual(result.matches.slice(0, 4).map(row => row.datasets[0]), raw.src.map(pair => pair.join(" / ")));
  assert.ok(result.matches.every(row => row.score === 1));
  const capped = await matchCounterparty(env, { name: "Exampleco", maxMatches: 2 });
  assert.deepEqual(capped.matches.map(row => row.datasets[0]), raw.src.slice(0,2).map(pair => pair.join(" / ")));
  const absent = await matchCounterparty(env, { name: "No synthetic candidate" });
  assert.equal(absent.status, "success");
  assert.deepEqual(absent.matches, []);
  __resetCache();
});

test("CIS EU coverage hold suppresses screening before and after the announcement regardless of build date", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-18T14:00:00Z"));
  for (const generated of ["2026-12-16T15:16:50Z", "2026-12-18T12:00:00Z"]) {
    __resetCache();
    const env = {...environment(publishedSnapshotFixture(generated)), SNAPSHOT_EU_PACKAGE_22_HOLD: "1"};
    const exactMatch = await matchCounterparty(env, { name: "EXAMPLE LISTED NAME" });
    assert.equal(exactMatch.status, "stale", generated);
    assert.ok(exactMatch.snapshot_age_ms < 72 * 3600 * 1000);
    assert.deepEqual(exactMatch.matches, []);
    assert.match(exactMatch.degrade_reason, /17 December 2026/);

    const health = await handleRequest(new Request("https://example.test/health/dependencies"), env);
    assert.equal(health.status, 503);
    const {snapshot} = await health.json();
    assert.equal(snapshot.status, "stale");
    assert.equal(snapshot.generated_at, generated);
    assert.match(snapshot.reason, /www\.consilium\.europa\.eu/);

    const rest = await handleRequest(new Request("https://example.test/v1/cis-secondary-sanctions/exposure", {
      method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(request)
    }), env);
    assert.equal(rest.status, 200);
    const response = await rest.json();
    assert.equal(response.live_retrieval_status, "stale");
    assert.equal(response.screening_assessment.status, "not_assessed");
    assert.equal(response.screening_assessment.name_matches, null);
    assert.equal(response.next_action, "insufficient");
    assert.equal(response.authorization_granted, false);
    assert.ok(response.evidence_gaps.some(gap => gap.includes("17 December 2026")));
  }

  __resetCache();
  const reviewed = environment(publishedSnapshotFixture("2026-12-18T12:00:00Z"));
  assert.equal((await matchCounterparty(reviewed, {name: "EXAMPLE LISTED NAME"})).status, "success");
  __resetCache();
  const aged = environment(publishedSnapshotFixture("2026-12-15T12:00:00Z"));
  assert.equal((await matchCounterparty(aged, {name: "EXAMPLE LISTED NAME"})).status, "stale");
  __resetCache();
});

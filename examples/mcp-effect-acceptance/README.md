# Effect acceptance on a third-party MCP reproduction

This test uses the publicly available [MCP issue #3394](https://github.com/modelcontextprotocol/modelcontextprotocol/issues/3394) reproduction by Arjun Garg, [arjun2075/mcp-b1-lost-response-repro](https://github.com/arjun2075/mcp-b1-lost-response-repro), MIT licensed. No upstream code is vendored or modified. It is not an official MCP conformance test, a claim of an MCP protocol defect, or an endorsement by the upstream author.

The upstream scripts use real Python MCP SDK client/server sessions through in-memory streams and drop the first reply after the simulated order has been recorded. They make one application-scripted retry. The adapter records the request arguments by observing and forwarding the exact original call, runs each original script, validates that the fault and retry really occurred, then reads its actual append-only in-memory `LEDGER` rows. Agenda compares semantic item/quantity digests and counts against the first request, not the script's printed count.

## Reproduce

From an Agenda checkout, with Python 3.12 (MCP 2.2.0):

```sh
git clone https://github.com/arjun2075/mcp-b1-lost-response-repro.git /tmp/mcp-b1-review
git -C /tmp/mcp-b1-review checkout --detach 1a6bd378e2c337d33c7fc25628eac1f84abc3e55
python -m venv /tmp/agenda-mcp-b1-env
/tmp/agenda-mcp-b1-env/bin/pip install 'mcp==2.2.0' 'mcp-types==2.2.0'
PYTHONPATH=src /tmp/agenda-mcp-b1-env/bin/python examples/mcp-effect-acceptance/replay.py /tmp/mcp-b1-review
```

Review third-party code before running and use an isolated environment without credentials. The adapter refuses to load the two reviewed source scripts if their SHA-256 bytes differ. It runs no real order, network tool, payment, or model call. The local test was executed with the reviewed upstream commit and MCP/mcp-types 2.2.0.

## Observed result (18 December 2026)

| Upstream scenario | Requests | Actual ledger rows | Agenda |
|---|---:|---:|---|
| Lost response, scripted retry | 2 | 2 | review_required / duplicate_effect |
| Same fault with application idempotency | 2 | 1 | one_effect_matches_supplied_expectation |

In both cases the dropped response, timeout, and second completed call were observed. The baseline script has no stable logical operation ID in its ledger: here only, the adapter uses the known isolated one-operation fixture scope. The positive control derives the logical operation ID from the first actual client request and checks the IDs in the observed rows.

This is an external public **synthetic** reproduction, not a real customer system or independent organizational attestation. The test validates evidence correlation in this narrow fixture and does not detect unseen effects, authorize execution, prevent retries, or prove factuality. An application must separately implement idempotency, trusted observation, a complete query window, and safe handling of unknown outcomes.

See [the two-file evidence contract](../effect-acceptance-input/) and [the GitHub Action](../../.github/actions/effect-acceptance/).

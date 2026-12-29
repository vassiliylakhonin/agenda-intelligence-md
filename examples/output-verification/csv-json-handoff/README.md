# CSV-to-JSON delivery handoff (local synthetic example)

Before allowing an agent's data conversion to advance, check its delivered
JSON against the exact source CSV and an explicit field contract. Then use
Output Verification to review **claims about the check**. These are different
tasks: the hosted evidence gate does not ingest or independently compare CSV
and JSON documents. The example is a dependency-free, bounded Python 3 local
preflight, not a new hosted tool or a change to the MCP contract.

## Reproduce

From this directory:

```sh
python3 preflight.py source.csv correct.json.txt
# exit 3: hold_for_human_review
python3 preflight.py source.csv missing.json.txt
# exit 2: hold_for_repair
```

Both examples are invented inventory records. The `.json.txt` files contain raw
JSON deliveries; only the `.packet.json` files are evidence-audit requests.
The CLI emits a JSON object with local `review` and suggested claim/evidence `packet`; the latter fits the
existing `agent_output_verification` request. Exit 2 means repair; exit 3
means human review; incorrect CLI usage exits 64. Neither route authorizes
release. The included packets can be tested offline at the actual MCP handler:

```sh
# from the repository root
python3 -m pytest tests/test_csv_json_handoff.py
node --test deploy/cloudflare-worker/test/csv-json-evidence-handoff.test.js
```

No wallet, credential, upload, model, or network is needed for these runs.

## Explicit toy contract

CSV uses columns `sku,label,units,available`, in any order. JSON is an
object containing exactly an `items` array. Each item must have these four
fields only: SKU and label are exact strings; units is a nonnegative integer
(up to nine digits in the source CSV); available is a Boolean mapped from
CSV `true`/`false`. SKU must be nonempty and unique in the source and
delivery. Reordering is allowed; missing, duplicate or unexpected rows and
unexpected fields are not. No coercion or whitespace normalization is done.
Invalid JSON, duplicate object keys and nonfinite constants are rejected.
The CLI is limited to 100 rows and 100,000 UTF-8 bytes per input file.
This is a small illustrative contract, not a generic schema engine, arbitrary
document parser, provenance verifier or production-grade validation service.

## Integration boundary

The local structural check determines discrepancies, independently of the
claim/evidence service. It reports reason codes without copying submitted
record values. When there are discrepancies, the adapter declares an
unsupported delivery-completeness claim; Output Verification blocks that
claim. When there are no discrepancies, the adapter attaches its own
caller-supplied summary as evidence; the existing service returns
`verify_before_relay`, still requiring human review. Neither outcome
proves that external sources are authentic, the input is authorized, or
the conversion is semantically correct in a real workflow.

Use this pattern with your own agreed schema and keep sensitive source and
output files private. Do not forward local packets automatically. A person
must check provenance and scope, and explicitly approve any consequential
handoff. The test packets are deliberately synthetic and safe for local
regression; no live workload, payment or deployment was tested.

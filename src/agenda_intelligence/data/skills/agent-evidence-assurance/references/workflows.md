# Local evidence review workflows

These are review and reconciliation workflows, not operational instructions
to send money or execute an agent action.

## 1. x402 response lost after payment

Request a redacted handoff containing the protocol and service version,
service endpoint, local request fingerprint and operation identity, expected
network/asset/amount/recipient, independently observed settlement status and
transaction reference, finality evidence, HTTP/result status, and endpoint's
documented recovery semantics. Keep the original signed material in the
user's private recovery store; do not include it in the review handoff.

Separate:

- **Settlement:** absent/unknown, pending, confirmed, or ambiguous/duplicate;
  identify mismatched amount, asset, recipient or network.
- **Delivery:** missing, unreadable, incomplete, or delivered and correlated
  with the exact request. An HTTP status alone establishes neither settlement
  nor a usable result.
- **Request binding:** exact operation, URL, body and relevant headers match;
  verify the retained authorization belongs to the documented recovery path.
- **Recovery:** when settlement is independently confirmed and the contract
  documents recovery, refer the case to the human responsible for deciding
  whether to recover the existing result. If any binding, service semantics,
  finality or evidence is missing, stop and investigate. Never send a second
  transfer to compensate for a missing response or automatically replay.

Existing implementations:
[Agenda retained hosted MCP client](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/hosted-mcp)
documents the native Base USDC/EIP-191 funding path, not generic x402
facilitator behavior. [x402 payment identifier extension](https://github.com/x402-foundation/x402/blob/main/specs/extensions/payment_identifier.md)
documents request binding and cached-response semantics for supporting servers;
it is not a universal status lookup. Do not apply either contract to another
server without confirming that service implements it. The fixture replay
below illustrates the review decision only; it does not verify a transaction.

## 2. Action-to-outcome evidence

Collect a human-owned intent/expectation, a verified action-bound authorization
record (if applicable), and a separately generated observation covering the
actual backing system and agreed query/window. For authorization, use the
existing [Vizier](https://github.com/vassiliylakhonin/vizier) verifier in an
authorized integration; do not generate or sign new grants during this review.

Use the existing [effect-acceptance input contract](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/effect-acceptance-input)
to build expectation.json and observation.json. Derive observed fingerprints
from actual exported values, not expected data. Export all records for the
operation, including unexpected rows and duplicates; mark incomplete or
unavailable evidence accordingly. Running the local command reads only those
two files:

```sh
agenda-effect-acceptance --expectation expectation.json --observation observation.json
```

Exit 0 means only that the supplied bounded observation matches; exit 1 asks
for review. The tool does not authenticate exports or establish authorization.
See the existing [agent control assurance reference pilot](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/agent-control-assurance)
and [recorded evidence lab](https://huggingface.co/spaces/vassiliylakhonin/ai-agent-evidence-lab)
for synthetic experiments with the existing checker.

## 3. LLM benchmark release claim

Compare an explicit baseline and candidate metadata record, not screenshots
or summary scores. Agree what can change as the experimental variable.
For a claim about a changed model, keep dataset and exact sample IDs/split,
harness, metric, grader and grader configuration, scoring/aggregation,
inference settings and exclusions matched, unless a justified comparison
protocol states otherwise. Request raw score numerator/denominator, failed
or excluded samples, retries, run IDs and uncertainty method. For a real
evaluation inspect prompt, harness, metric, grader and sample hashes against
the underlying artifacts. A hash merely supplied by a caller is not proof.

For example, the synthetic baseline says 82/100 and candidate 85/100.
If the sample fingerprint changed, route for review rather than advertise
a three-point improvement. If all declared comparability fields match,
report only the observed difference on that supplied bounded set and ask
for appropriate uncertainty and provenance review. The replay does not use
model inference, establish statistical significance, or validate real models.

## 4. Claim integrity

Prefer local stdio `check_evidence_packet` with the input from the
[Agenda evidence packet contract](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/evidence-packet).
Its documented `packet_complete`, `source_review_required`, and
`packet_incomplete` are not factuality judgments. Read its actual
`factuality_status` and review requirement; correct the unsupported claim,
not the original source.

## Offline synthetic replay

From a repository checkout with Agenda Intelligence installed, execute:

```sh
python skills/agent-evidence-assurance/scripts/replay.py
```

Or if using just the skill folder, run its scripts/replay.py with the
already-installed Agenda Intelligence Python package. It uses the existing
local claim and effect checks; the payment and benchmark parts are only
fixed-fixture review routing. If the package is absent, the script reports
that dependency and stops rather than downloading it. No model, account,
payment, privileges, wallet, or network are required after installation.

For portability and installation options see
[developer client setup](client-setup.md).

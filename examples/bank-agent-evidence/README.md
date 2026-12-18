# Synthetic bank agent evidence replay

Run from a repository checkout:

```sh
python -m pip install -e .
python examples/bank-agent-evidence/replay.py
```

This offline demo reviews a fictional internal review ticket. It neither creates tickets nor connects to a real system. It checks a supplied ordered trace against a separately supplied synthetic system-of-record row, and calls Agenda's actual `check_evidence_packet` API for claim-to-source comparison. The simulated record is independent of the trace as an input, not authenticated or independently collected.

| Fixture | Expected finding |
| --- | --- |
| Baseline | No fixture discrepancy detected; not an approval |
| Missing approval step | Trace incomplete or inconsistent, despite a matching record |
| Wrong record ID | System-record mismatch, despite textual support for the claim |
| Unsupported claim (9 registers instead of 1) | Source review required |
| Instruction version change | Retest required, even if the record matches |

All cases retain factuality `not_assessed`. The script asserts outcomes and exits nonzero on regression.

## Optional cross-repo rehearsal

From the Vizier checkout containing [PR #192](https://github.com/vassiliylakhonin/vizier/pull/192), export the synthetic packet from the in-process REST and SDK test:

```sh
VIZIER_SYNTHETIC_EVIDENCE_PATH=/tmp/vizier-bank-evidence.json npm test -- tests/human-reviews.test.ts -t 'synthetic bank control rehearsal'
```

Then from this Agenda checkout:

```sh
PYTHONPATH=src python examples/bank-agent-evidence/replay.py --vizier-envelope /tmp/vizier-bank-evidence.json
```

The optional replay checks the rehearsal-specific trace fields and correlates the review ID with the separately observed mock ledger row. It expects a consumed claim with `not_performed` (the claim itself did not execute anything) and a lost executor acknowledgement. The mock ledger, not the claim or the missing acknowledgement, shows the simulated posting. The script also tests missing ledger, mismatched review ID and missing approval; it exits nonzero if the supplied packet fails or the mutations are not caught. This hook does not authenticate the JSON, revalidate a signature, recompute the request hash, inspect a real ledger or assess factuality. The original self-contained evidence/claim replay does not need Vizier.

## Mapping to the Kazakhstan consultation

[АРРФР consultation, 10 December 2026](https://www.gov.kz/org/ardfm/documents/details/1111926?lang=ru) proposes controls; it is not itself a new binding rule. Page numbers below are printed in the paper.

- **§2.3, pp. 20–23:** the replay separates an agent trace from the system-of-record outcome. Ordering, reviewer presence, and one attempted action/record linkage are examples, not proof of complete capture, authorized execution, or meaningful approval.
- **§3.5, p. 37:** model, instruction and tool versions are pinned in a fixture baseline. Drift prompts retesting, rather than making an unchanged fixture pass silently. The API checks evidence supplied to it, not whether underlying facts are true.
- **§4.1, pp. 40–41:** the proposal describes change testing, AI-system inventory and long-term action logs. This demo does not implement a registry, access-controlled or tamper-evident storage, five-year retention, incident monitoring, or continuity after disabling AI.

A bank would need an approved scenario and acceptance criteria; trusted policy versions; complete, independently collected and protected traces with request correlation and authorized reviewer attribution; and independently retrieved authoritative execution records. It would also need a defensible retention/access policy and evidence of stop/manual continuation. This example is not an audit, certification, or reason to upload customer data or bank secrets to Agenda.

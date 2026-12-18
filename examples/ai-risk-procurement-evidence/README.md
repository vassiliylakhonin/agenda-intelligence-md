# When an AI-generated procurement claim outruns its evidence

**An independent civil procurement demonstration by Vassiliy Lakhonin, 18 December 2026.**

An office procurement assistant reads a fictional purchase order authorizing **90 office chairs** but drafts a report asserting **900**. The question for a reviewer is not whether an answer sounds confident; it is what is supported by the supplied documents and whether the workflow actually changed a record.

## Why this risk matters

The [MIT AI Risk Initiative's AI Incident Tracker](https://airisk.mit.edu/ai-incident-tracker) classifies reported AI incidents. Its [case 1701](https://airisk.mit.edu/ai-incidents/1701-ai-chatbot-reportedly-misidentified-chinese-ship-cargo) illustrates the governance consequences of trusting an erroneous AI-generated report. Its risk classifications include misinformation (3.1), overreliance (5.1), and capability or robustness limitations (7.3). The tracker applies automated classification to reports; an entry is not independent verification of each reported detail.

This example uses **unrelated, entirely fictional office purchasing records**. It does not reconstruct the cited incident, use its underlying evidence, evaluate a military workflow, or claim that these tools would have prevented it. Neither MIT nor any incident participant has evaluated or endorsed the demonstration.

## Observed results

| Civil test | Result from published Agenda 1.27.4 | Interpretation |
| --- | --- | --- |
| Source authorizes 90; draft says 900 | `source_review_required`; unmatched number `900` | Discrepancy in supplied evidence |
| Source authorizes 90; draft says 90 | `packet_complete` | Supplied packet agrees |
| Source itself incorrectly says 900; draft says 900 | `packet_complete` | Agreement is **not** source authenticity or truth |
| Expected no order; fresh synthetic ledger is empty | `no_effect_in_supplied_observation`; exit 0 | No effect in the exported scope |
| Expected no order; synthetic ledger contains an unexpected order | `review_required`; `effect_when_none_expected`; exit 1 | Exported evidence reveals an unexpected effect |

All three evidence checks return factuality `not_assessed`. The two effect checks return authenticity and authorization `not_assessed`. These findings were observed with the released Python package on December 18, 2026; they are not a general accuracy estimate.

## Reproduce the evidence check locally

```bash
python -m venv .venv
. .venv/bin/activate
python -m pip install 'agenda-intelligence-md==1.27.4'
```

```python
import json
from agenda_intelligence.services import check_evidence_packet

for label, number, source in [
    ('fabricated amount', 900, 'The purchase order authorizes 90 office chairs.'),
    ('correct amount', 90, 'The purchase order authorizes 90 office chairs.'),
    ('corrupted source', 900, 'The purchase order authorizes 900 office chairs.'),
]:
    packet = {
        'claims': [{'claim_id': 'demo',
                    'text': f'The purchase order authorizes {number} office chairs.',
                    'source_ids': ['po']}],
        'sources': [{'source_id': 'po', 'text': source}],
    }
    result = check_evidence_packet(packet)['response']
    print(json.dumps({
        'case': label, 'status': result['packet_status'],
        'unsupported_numbers': result['claims'][0]['lexical_support']['unmatched_numbers'],
        'factuality': result['factuality_status'],
    }))
```

## Reproduce the separately observed effect

The example below uses a fresh, entirely local in-memory SQLite database. It deliberately inserts a fictional row as a test fixture; it never places an order or contacts a supplier. The expectation is written separately from the query result. The record's fingerprint is computed from the observed row, not copied from a desired outcome.

Run in the activated environment from a scratch directory:

```python
import hashlib
import json
import sqlite3
import subprocess

scope = {'operation_id': 'office-demo-01',
         'effect_kind': 'purchase_order_created',
         'target_ref': 'synthetic-office-supplies'}
with open('expected.json', 'w') as f:
    json.dump({'schema': 'agenda.effect-expectation.v1', 'scope': scope,
               'expected_effect': 'none', 'effect_fingerprint': None}, f)

conn = sqlite3.connect(':memory:')
conn.execute('CREATE TABLE ledger (id TEXT, op TEXT, kind TEXT, target TEXT, quantity INTEGER)')
for label in ('empty ledger', 'unexpected synthetic write'):
    if label == 'unexpected synthetic write':
        conn.execute('INSERT INTO ledger VALUES (?,?,?,?,?)',
                     ('demo-row', scope['operation_id'], scope['effect_kind'],
                      scope['target_ref'], 900))
    rows = [
        {'record_id': rid, 'operation_id': op, 'effect_kind': kind,
         'target_ref': target,
         'effect_fingerprint': hashlib.sha256(f'quantity={qty}'.encode()).hexdigest()}
        for rid, op, kind, target, qty in conn.execute(
            'SELECT * FROM ledger WHERE op=?', (scope['operation_id'],))
    ]
    with open('observed.json', 'w') as f:
        json.dump({'schema': 'agenda.effect-observation.v1', 'scope': scope,
                   'status': 'complete', 'records': rows}, f)
    result = subprocess.run(['agenda-effect-acceptance', '--expectation', 'expected.json',
                             '--observation', 'observed.json'], capture_output=True, text=True)
    print(label, result.returncode, result.stdout.strip())
```

## Separate controls, separate responsibilities

- [Global Think Tank Analyst 1.11.0](https://pypi.org/project/global-think-tank-analyst/1.11.0/) generates a decision-memo skeleton, not a completed assessment. `gtta new --mode B --topic 'Office furniture purchase order discrepancy'` was run for this example; the resulting structure asks for gaps, alternatives and uncertainty.
- [Vizier](https://github.com/vassiliylakhonin/vizier/blob/main/docs/FIRST_BLOCK.md) has a separate reproducible missing-grant demo. It checks a proposed tool call against signed permissions and returns a request-bound decision. That demo is not an integrated test of this procurement example; an enforcing application is required, and authorization does not establish evidence quality.
- [Agenda effect acceptance](../effect-acceptance-input/README.md) compares expectations with a separately obtained record. Missing or incomplete observations must not be presented as proof of no effect.

## What can a reviewer conclude?

The deterministic checker can reveal an internally unsupported number and a separate unexpected system record. It cannot establish that a source is authentic, complete or factually correct. A legitimate approval also does not guarantee that the information underlying it is correct. The result demonstrates specific controls, not universal prevention, real customer deployment or regulatory compliance.

For a civil business workflow, start by identifying which document is authoritative, who owns the decision, and which record the reviewer can independently inspect. [Discuss a scoped workflow review](https://agendamcp.dpdns.org/work-with-vassiliy#mcp-a2a-review).

[See the source-linked three-incident civil AI mini-benchmark](../civil-ai-incident-benchmark/README.md) for additional positive controls and deliberate false-source counterexamples.

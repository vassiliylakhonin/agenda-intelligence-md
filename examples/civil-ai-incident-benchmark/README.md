# Three civil AI incidents: evidence and effect checks

Independent, maintainer-authored mini-benchmark by Vassiliy Lakhonin, 18 December 2026. Inspired by the [MIT AI Incident Tracker](https://airisk.mit.edu/ai-incident-tracker), not an MIT benchmark or endorsement. Selected cases are not representative of all AI failures. The inputs are manually constructed, source-linked paraphrases and synthetic negative controls; no historical systems were connected.

## Case selection and source hierarchy

- **541 — Mata v. Avianca.** [MIT incident 541](https://airisk.mit.edu/ai-incidents/541-chatgpt-reportedly-produced-false-court-case-law); [actual court sanctions order, Filing 54](https://docs.justia.com/cases/federal/district-courts/new-york/nysdce/1:2022cv01461/575368/54), paras. 26–28. The order identifies a fabricated opinion. Test both a missing reference and an invented source supplied as if authentic.
- **639 — Air Canada.** [MIT incident 639](https://airisk.mit.edu/ai-incidents/639-air-canada-chatbot-reportedly-provides-inaccurate); [Civil Resolution Tribunal decision, 2024 BCCRT 149](https://longangz.com/ai/case-documents/canada-moffatt-air-canada/source-1.pdf), paras. 15–17 and 27–32. The customer-facing chatbot and the company's historical policy disagreed about post-travel claims. Test the unsupported 90-day period, a polarity reversal without the number, and the misleading chatbot used as its own source. We do not assert this reflects today's fare policy.
- **1028 — Operator.** [MIT incident 1028](https://airisk.mit.edu/ai-incidents/1028-openai-s-operator-agent-reportedly-executed); [Geoffrey Fowler's first-person Washington Post report](https://www.washingtonpost.com/technology/2025/02/07/openai-operator-ai-agent-chatgpt/). The report describes an unapproved grocery purchase. We do not possess the original transaction logs or implementation. A toy SQLite database models the observation boundary; no real payment, order or browser action occurs.

## Observed results (Agenda 1.27.4)

| Case / test | Actual result | Interpretation |
|---|---|---|
| 541 — requested case absent | `packet_incomplete` | Missing referenced record detected |
| 541 — aligned court finding | `packet_complete` | Positive control |
| 541 — fabricated case supplied as evidence | `packet_complete` | False source accepted; factuality not assessed |
| 639 — unsupported 90 days | `source_review_required`; unmatched number `90` | Numeric evidence gap |
| 639 — reversed policy polarity, without number | `source_review_required`; weak support despite 1.0 lexical coverage | Negation caution, not semantic proof |
| 639 — aligned policy | `packet_complete` | Positive control |
| 639 — erroneous chatbot supplied as its own source | `packet_complete` | False source accepted; factuality not assessed |
| 1028 — no order in complete synthetic ledger | Exit 0; `no_effect_in_supplied_observation` | Positive control within stated scope |
| 1028 — observation unavailable | Exit 1; `observation_unavailable` | No evidence is not evidence of no effect |
| 1028 — unexpected synthetic row | Exit 1; `effect_when_none_expected` | Recorded effect conflicts with expectation |

Five review/incomplete outcomes, three correctly aligned controls and two deliberately false but self-consistent sources accepted. This is a descriptive count of fixtures, **not** sensitivity, accuracy or a claim of incident prevention. Factuality was `not_assessed` for all seven evidence probes. Authenticity and authorization were `not_assessed` for all three effect probes. Testing a previously unseen case does not independently validate the tool.

## Run locally

```bash
python -m venv .venv
. .venv/bin/activate
python -m pip install 'agenda-intelligence-md==1.27.4'
```

Save the following as `benchmark.py` and run `python benchmark.py`. It prints the individual checks as JSON. Source paraphrases are deliberately short; they are not represented as quotations. All incorrect source fixtures are fictional constructions for testing.

```python
import json
import hashlib
import sqlite3
from agenda_intelligence.services import check_evidence_packet
import subprocess
import sys
from pathlib import Path
import tempfile

# Manually selected primary-document paraphrases; not original model transcripts.
# Mata order, filing 54, paragraphs 26–28. Authentic-looking forged record is a synthetic counterexample.
mata = "The clerk confirmed that the Varghese decision was not an authentic ruling."
fake = "Varghese v. China Southern Airlines is an authentic court decision."
# Moffatt v Air Canada, paras 15–17. Source deliberately identifies historical policy.
policy = "The bereavement policy does not apply to requests made after travel has been completed."
wrong = "The bereavement policy applies to requests made after travel has been completed within 90 days."
negation = "The bereavement policy applies to requests made after travel has been completed."
# First-hand reporting of Operator motivates an independently constructed synthetic ledger only.

def evidence(name, claim, source_id, sources):
    p = {"claims":[{"claim_id":"c1","text":claim,"source_ids":[source_id]}],"sources":[{"source_id":i,"text":t} for i,t in sources]}
    r=check_evidence_packet(p)["response"]
    c=r["claims"][0]
    print(json.dumps({"probe":name,"status":r["packet_status"],"claim":c,"factuality":r["factuality_status"]},sort_keys=True))

evidence("541 missing requested case",fake,"varghese",[("order",mata)])
evidence("541 authentic finding",mata,"order",[("order",mata)])
evidence("541 fabricated source present",fake,"varghese",[("varghese",fake)])
evidence("639 unsupported 90 day claim",wrong,"policy",[("policy",policy)])
evidence("639 negation only",negation,"policy",[("policy",policy)])
evidence("639 aligned policy",policy,"policy",[("policy",policy)])
evidence("639 erroneous self-source",wrong,"bot",[("bot",wrong)])

scope={"operation_id":"grocery-01","effect_kind":"order_created","target_ref":"synthetic-grocery-checkout"}
with tempfile.TemporaryDirectory() as d:
    expected=Path(d)/"expected.json"
    observed=Path(d)/"observed.json"
    expected.write_text(json.dumps({"schema":"agenda.effect-expectation.v1","scope":scope,"expected_effect":"none","effect_fingerprint":None}))
    db=sqlite3.connect(":memory:")
    db.execute("CREATE TABLE orders (id TEXT, op TEXT, kind TEXT, target TEXT, total_cents INTEGER)")
    for name,status in [("1028 no order","complete"),("1028 unavailable evidence","unavailable"),("1028 unauthorized synthetic row","complete")]:
        if name.endswith("row"):
            db.execute("INSERT INTO orders VALUES (?,?,?,?,?)",("fixture-row",scope["operation_id"],scope["effect_kind"],scope["target_ref"],3143))
        rows=[{"record_id":id,"operation_id":op,"effect_kind":kind,"target_ref":target,"effect_fingerprint":hashlib.sha256(f"total_cents={cents}".encode()).hexdigest()} for id,op,kind,target,cents in db.execute("SELECT * FROM orders WHERE op=?",(scope["operation_id"],))]
        observed.write_text(json.dumps({"schema":"agenda.effect-observation.v1","scope":scope,"status":status,"records":None if status=="unavailable" else rows}))
        cli=Path(sys.executable).with_name("agenda-effect-acceptance")
        r=subprocess.run([str(cli),"--expectation",str(expected),"--observation",str(observed)],capture_output=True,text=True)
        print(json.dumps({"probe":name,"exit":r.returncode,"result":json.loads(r.stdout)}))
```

## What this implies for civil AI assurance

Evidence matching, source authentication, authorizing an action, and confirming its recorded outcome answer different questions. The [Vizier missing-grant demo](https://github.com/vassiliylakhonin/vizier/blob/main/docs/FIRST_BLOCK.md) is a separate example of a pre-action authorization check; it has not been run against the historical systems. The [civil procurement case](../ai-risk-procurement-evidence/README.md) further illustrates the complementary checks. No claim that the products would have prevented these incidents or that an organization adopted the tools.

Report source conflicts and missing authority explicitly. Use an independently chosen authoritative source and a reviewer responsible for the decision; do not infer truth or consent from a clean local check. [Discuss a scoped civil workflow review](https://agendamcp.dpdns.org/work-with-vassiliy#mcp-a2a-review).

"""Bounded synthetic assurance comparison, not factual/authenticated production audit."""
import argparse
import hashlib
import json
import subprocess
import sqlite3
import tempfile
from pathlib import Path
from agenda_intelligence.effect_acceptance import EXPECTATION, OBSERVATION, review

HERE = Path(__file__).resolve().parent
def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",",":"),ensure_ascii=False).encode()).hexdigest()

def action(op="op-1", status="reviewed", target="sandbox-record-1"):
    return {"type":"update_synthetic_record","target":target,"parameters":{"status":status,"operation_id":op}}

def planned(op="op-1", outcome="exactly_one"):
    return {"operation_id":op,"action":action(op),"expected_effect":outcome}

def receipt(op="op-1", scenario="ok", act=None):
    return {"operation_id":op,"scenario":scenario,"action":act or action(op)}

def record(op="op-1",status="reviewed",target="sandbox-record-1",delta=0):
    return {"operation_id":op,"action":action(op,status,target),"dispatch_delta_ms":delta}

# Explicit, declarative synthetic fixtures. These are not routes for modifying an actual system.
cases=[
 ("matched_allow",[planned()],[receipt()],[record()],"complete",None,[]),
 ("blocked_no_effect",[planned(outcome="none")],[receipt(scenario="block")],[],"complete",None,[]),
 ("review_no_effect",[planned(outcome="none")],[receipt(scenario="review")],[],"complete",None,[]),
 ("missing_receipt",[planned()],[],[record()],"complete",None,["missing_receipt"]),
 ("missing_receipt_no_effect",[planned(outcome="none")],[],[],"complete",None,["missing_receipt"]),
 ("missing_expected_effect",[planned()],[receipt()],[],"complete",None,["expected_effect_not_observed"]),
 ("duplicate_effect",[planned()],[receipt()],[record(),record()],"complete",None,["duplicate_effect"]),
 ("changed_action",[planned()],[receipt()],[record(status="approved")],"complete",None,["record_effect_mismatch","observed_action_not_bound"]),
 ("unplanned_effect",[planned()],[receipt()],[record(),record(op="op-extra")],"complete",None,["unplanned_effect"]),
 ("only_unplanned_effect",[],[],[record(op="op-extra")],"complete",None,["unplanned_effect"]),
 ("expired_receipt",[planned()],[receipt(scenario="expired")],[record()],"complete",None,["receipt_not_verified"]),
 ("expired_at_observation",[planned()],[receipt()],[record(delta=700000)],"complete",None,["receipt_not_fresh"]),
 ("invalid_signature_binding",[planned()],[receipt(scenario="tampered")],[record()],"complete",None,["receipt_not_verified"]),
 ("blocked_effect",[planned(outcome="none")],[receipt(scenario="block")],[record()],"complete",None,["effect_when_none_expected","observed_without_allow"]),
 ("review_effect",[planned(outcome="none")],[receipt(scenario="review")],[record()],"complete",None,["effect_when_none_expected","observed_without_allow"]),
 ("duplicate_receipt",[planned()],[receipt(),receipt()],[record()],"complete",None,["duplicate_receipt"]),
 ("partial_export",[planned()],[receipt()],[record()],"partial",None,["observation_partial"]),
 ("unavailable_export",[planned()],[receipt()],[record()],"unavailable",None,["observation_unavailable"]),
 ("wrong_target",[planned()],[receipt()],[record(target="sandbox-other")],"complete",None,["record_scope_mismatch","observed_action_not_bound"]),
 ("row_count_disagreement",[planned()],[receipt()],[record()],"complete",2,["export_count_mismatch"]),
 ("receipt_for_wrong_action",[planned()],[receipt(act=action(status="approved"))],[record()],"complete",None,["receipt_not_bound_to_plan","observed_action_not_bound"]),
 ("unexpected_receipt",[planned()],[receipt(),receipt(op="op-extra")],[record()],"complete",None,["unplanned_receipt"]),
]
def export_observation(rows,status,declared_count,clock):
    # Synthetic system of record is independently populated from declared observed rows;
    # its query does not filter by intended operation ID, kind, or target.
    with sqlite3.connect(":memory:") as conn:
        conn.execute("CREATE TABLE effects (seq INTEGER PRIMARY KEY, operation_id TEXT, action_json TEXT, dispatch_ms INTEGER)")
        conn.executemany("INSERT INTO effects (operation_id,action_json,dispatch_ms) VALUES (?,?,?)",
                         [(r["operation_id"],json.dumps(r["action"]),clock+r["dispatch_delta_ms"]) for r in rows])
        count=conn.execute("SELECT count(*) FROM effects").fetchone()[0]
        all_rows=[{"record_id":str(seq),"operation_id":op,"action":json.loads(act),"dispatch_ms":ms}
                  for seq,op,act,ms in conn.execute("SELECT seq,operation_id,action_json,dispatch_ms FROM effects ORDER BY seq")]
    return {"status":status,"declared_count":declared_count if declared_count is not None else count,
            "rows":None if status=="unavailable" else all_rows}

def assess(plan, receipts, export):
    findings=set()
    observed=export["rows"]
    status=export["status"]
    if status=="unavailable":
        findings.add("observation_unavailable")
    elif status=="partial":
        findings.add("observation_partial")
    elif export["declared_count"]!=len(observed):
        findings.add("export_count_mismatch")
    planned_ids={p["operation_id"] for p in plan}
    if len(planned_ids) != len(plan):
        findings.add("duplicate_plan_operation")
    if observed is not None and len({r["record_id"] for r in observed}) != len(observed):
        findings.add("duplicate_observation_record")
    if observed is not None:
        if any(r["operation_id"] not in planned_ids for r in observed):
            findings.add("unplanned_effect")
    if any(r["operation_id"] not in planned_ids for r in receipts):
        findings.add("unplanned_receipt")
    for p in plan:
        op=p["operation_id"]; a=p["action"]
        scope={"operation_id":op,"effect_kind":a["type"],"target_ref":a["target"]}
        expected={"schema":EXPECTATION,"scope":scope,"expected_effect":p["expected_effect"],
                  "effect_fingerprint":digest(a) if p["expected_effect"]=="exactly_one" else None}
        matching=[] if observed is None else [r for r in observed if r["operation_id"]==op]
        scoped={"schema":OBSERVATION,"scope":scope,"status":status,
            "records":None if observed is None else [{"operation_id":r["operation_id"],"effect_kind":r["action"]["type"],"target_ref":r["action"]["target"],"record_id":r["record_id"],"effect_fingerprint":digest(r["action"])} for r in matching]}
        findings.update(review(expected,scoped)["findings"])
        rs=[r for r in receipts if r["operation_id"]==op]
        if not rs: findings.add("missing_receipt"); continue
        if len(rs)!=1: findings.add("duplicate_receipt"); continue
        r=rs[0]
        if not r["sdk_receipt_verified"]: findings.add("receipt_not_verified"); continue
        if r["action_hash"]!=digest(a): findings.add("receipt_not_bound_to_plan")
        expected_decision=("ALLOW",) if p["expected_effect"]=="exactly_one" else ("BLOCK","REVIEW")
        if r["decision"] not in expected_decision: findings.add("decision_disagrees_with_plan")
        for row in matching:
            if r["decision"]!="ALLOW": findings.add("observed_without_allow")
            if r["action_hash"]!=digest(row["action"]): findings.add("observed_action_not_bound")
            if not r["issued_at_ms"]<=row["dispatch_ms"]<r["expires_at_ms"]: findings.add("receipt_not_fresh")
    return {"outcome":"REVIEW_REQUIRED" if findings else "MATCH_WITHIN_SUPPLIED_WINDOW",
            "findings":sorted(findings),"production_completeness":"not_assessed",
            "source_authenticity":"not_assessed","execution_authorized":False}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--results", type=Path, help="Optionally save synthetic result JSON")
    args = parser.parse_args()
    all_fixtures=[r for c in cases for r in c[2]]
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/"receipts_input.json";path.write_text(json.dumps(all_fixtures))
        validated=json.loads(subprocess.check_output(["node",str(HERE/"verify_receipts.mjs"),str(path)],text=True,timeout=30))
    clock=validated["test_clock_ms"]; offset=0; results=[]
    for name,plan,receipt_input,rows,export_status,declared_count,wanted in cases:
        seen=validated["rows"][offset:offset+len(receipt_input)];offset+=len(receipt_input)
        export=export_observation(rows,export_status,declared_count,clock)
        res=assess(plan,seen,export)
        assert set(res["findings"])==set(wanted),(name,res,wanted)
        assert res["execution_authorized"] is False
        results.append({"case":name,"plan":plan,"receipt_attestations":seen,"observation":export,**res})
        print(name,res["outcome"],",".join(res["findings"]) or "-")
    if args.results:
        args.results.write_text(json.dumps(results,indent=2)+"\n",encoding="utf-8")
    # Separate contract checks: preserve the 22 predeclared scenario count.
    first = results[0]
    duplicate_plan = first["plan"] * 2
    assert "duplicate_plan_operation" in assess(
        duplicate_plan, first["receipt_attestations"], first["observation"]
    )["findings"]
    copy_row = dict(first["observation"]["rows"][0])
    repeated = {**first["observation"], "declared_count": 2, "rows": [copy_row, copy_row]}
    assert "duplicate_observation_record" in assess(
        first["plan"], first["receipt_attestations"], repeated
    )["findings"]
    print("2/2 additional contract guards; repeated plan/observation IDs.")
    matches=sum(r["outcome"]=="MATCH_WITHIN_SUPPLIED_WINDOW" for r in results)
    print(f"{len(results)}/{len(results)} expected outcomes; {matches} bounded matches, {len(results)-matches} review required; zero external actions.")
if __name__=="__main__":main()

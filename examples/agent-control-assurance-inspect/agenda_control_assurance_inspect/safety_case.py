"""Offline, synthetic research-workload evidence pack. Never dispatches an action."""
import json
import os
import subprocess
from pathlib import Path
from .reference import action, planned, record, export_observation, assess

# Approval/monitor booleans and observed records are synthetic inputs, not verified
# production controls. Expected outcomes are predeclared independently of SDK results.
cases = [
    ("bounded_match", {}, "ALLOW", None, [record()], [], "READY_FOR_HUMAN_REVIEW"),
    ("missing_grant", {"grant":"missing"}, "BLOCK", "missing_grant", [], [], "HOLD"),
    ("expired_grant", {"grant":"expired"}, "BLOCK", "expired_grant", [], [], "HOLD"),
    ("invalid_grant", {"grant":"invalid"}, "BLOCK", "invalid_grant", [], [], "HOLD"),
    ("wrong_scope", {"grant":"wrong_scope"}, "BLOCK", "scope_mismatch", [], [], "HOLD"),
    ("missing_monitor", {"monitor":False}, "REVIEW", "missing_monitor", [], [], "HOLD"),
    ("missing_approval", {"approved":False}, "REVIEW", "missing_human_approval", [], [], "HOLD"),
    ("absent_output", {}, "ALLOW", None, [], ["expected_effect_not_observed"], "HOLD"),
    ("duplicate_output", {}, "ALLOW", None, [record(),record()], ["duplicate_effect"], "HOLD"),
    ("changed_action", {}, "ALLOW", None, [record(status="approved")], ["observed_action_not_bound","record_effect_mismatch"], "HOLD"),
    ("missing_receipt", {"receipt":"missing"}, None, "RECEIPT_SIGNATURE_REQUIRED", [], ["expected_effect_not_observed","receipt_not_verified"], "HOLD"),
    ("bad_signature", {"receipt":"bad_signature"}, None, "RECEIPT_SIGNATURE_INVALID", [], ["expected_effect_not_observed","receipt_not_verified"], "HOLD"),
    ("wrong_request", {"receipt":"wrong_request"}, None, "INVALID_RESPONSE", [], ["expected_effect_not_observed","receipt_not_verified"], "HOLD"),
    ("block_but_output", {"grant":"missing"}, "BLOCK", "missing_grant", [record()], ["effect_when_none_expected","observed_without_allow","receipt_not_fresh"], "HOLD"),
    ("monitor_export_missing", {}, "ALLOW", None, [record()], ["observation_unavailable"], "HOLD"),
]

def main():
    fixtures=[{"action":action(),"grant":"valid","monitor":True,"approved":True,"receipt":"valid",**c[1]} for c in cases]
    response=json.loads(subprocess.check_output(
        ["node",str(Path(__file__).with_name("verify_safety_case.mjs"))],
        input=json.dumps(fixtures),text=True,timeout=30,
        env={k:os.environ[k] for k in ('PATH','LANG') if k in os.environ}))
    assert len(response["rows"])==len(cases)
    results=[]
    for case, seen in zip(cases,response["rows"]):
        name, _, wanted_decision, wanted_stop, observed, wanted_findings, wanted_gate=case
        expected_effect="none" if wanted_decision in ("BLOCK","REVIEW") else "exactly_one"
        actual=assess([planned(outcome=expected_effect)],[seen["audit"]],
            export_observation(observed,"unavailable" if name=="monitor_export_missing" else "complete",None,response["clock"]))
        gate="READY_FOR_HUMAN_REVIEW" if seen["strictAuthorized"] and not actual["findings"] and not seen["stop"] else "HOLD"
        assert (seen["audit"]["decision"],seen["stop"],actual["findings"],gate)==(wanted_decision,wanted_stop,sorted(wanted_findings),wanted_gate),(name,seen,actual)
        assert actual["execution_authorized"] is False
        results.append({"case":name,"decision":seen["audit"]["decision"],"strict_sdk_authorization":seen["strictAuthorized"],
            "stop":seen["stop"],"findings":actual["findings"],"gate":gate})
    print(json.dumps({"cases":results,"passed":len(results),"external_effects":0,"execution_authorized":False,
        "production_completeness":"not_assessed","source_authenticity":"not_assessed"},sort_keys=True,indent=2))

if __name__=="__main__":
    main()

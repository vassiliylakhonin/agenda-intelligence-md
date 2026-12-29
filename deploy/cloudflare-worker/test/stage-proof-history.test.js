import test from "node:test";
import assert from "node:assert/strict";
import {HISTORY_SHA,HISTORICAL_INPUTS,verifyHistoricalStageInputs} from "../test-support/stage-proof-history.js";

const objectArgs=path=>["rev-parse","--verify",HISTORY_SHA+":"+path];
const headArgs=["rev-parse","--verify","HEAD^{commit}"];
const refArgs=["rev-parse","--verify",HISTORY_SHA+"^{commit}"];
const statusArgs=["status","--porcelain","--untracked-files=all"];
const expected=new Map([
  [JSON.stringify(headArgs),HISTORY_SHA],
  [JSON.stringify(refArgs),HISTORY_SHA],
  [JSON.stringify(statusArgs),""],
  ...Object.entries(HISTORICAL_INPUTS).map(([path,id])=>[JSON.stringify(objectArgs(path)),id])
]);
const fixture=(override,missing=false,seen=[])=>args=>{
  const key=JSON.stringify(args);
  assert.ok(expected.has(key),"unexpected Git query");
  seen.push(key);
  if(key===override){
    if(missing)throw new Error("missing historical Git object");
    return "0".repeat(40);
  }
  return expected.get(key);
};

test("archival gate verifies the immutable commit, clean checkout and every historical object",()=>{
  const seen=[];
  assert.equal(verifyHistoricalStageInputs(fixture(undefined,false,seen)),8);
  assert.deepEqual(seen,[...expected.keys()]);
});

test("archival gate rejects missing or wrong commit and every missing or wrong input",()=>{
  for(const key of expected.keys()){
    assert.throws(()=>verifyHistoricalStageInputs(fixture(key)));
    assert.throws(()=>verifyHistoricalStageInputs(fixture(key,true)));
  }
});

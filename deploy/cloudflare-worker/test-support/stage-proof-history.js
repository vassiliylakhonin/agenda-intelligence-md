// Test-only reference for completed, exact staged deployment proofs.
// No production proof/activation entrypoint imports this module.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath,pathToFileURL} from "node:url";
import {resolve} from "node:path";

export const HISTORY_SHA="4e5040c15f9da7b1017146b9c3567fb4eb492e42";
const STAGE_SCRIPT="deploy/cloudflare-worker/scripts/four-worker-version-stage.js";
export const HISTORICAL_INPUTS=Object.freeze({
  [STAGE_SCRIPT]:"3ae8801ad0f4c13db8b84d5c10f4cd16fcc46fbb",
  "deploy/cloudflare-worker/src":"7a8efa5a22d81f86e6f93cbb78c9a9c5fba178a9",
  "deploy/cloudflare-worker/wrangler.toml":"8d891fdf2520160469fdc9d16d162071f7282cba",
  "deploy/cloudflare-worker/package.json":"410983e1db62d83cc04bf5eea1eeec000a453228",
  "deploy/cloudflare-worker/package-lock.json":"231efd3b99e39ad39de590397aa4702b555785b4",
  "source-requirements":"c1908ae986f3fb4f63e8286617bd89c55af4353e",
  "schemas":"1e1c70bd3b423d39d8cfddd95aff5d70db4b1839",
  "examples/shipment-recovery":"69f372667875d4c1fce906240292091e55803cfb"
});
const root=fileURLToPath(new URL("../../",import.meta.url));
export const gitAt=cwd=>args=>execFileSync("/usr/bin/git",args,{
  cwd,encoding:"utf8",stdio:["ignore","pipe","ignore"]
}).trim();

// Independent integration gate, called on an isolated checkout of the fixed
// commit. A missing object, wrong commit, dirty checkout or mismatched tree
// fails the job; neither a mutable ref nor the current checkout is accepted.
export function verifyHistoricalStageInputs(git){
  assert.equal(git(["rev-parse","--verify","HEAD^{commit}"]),HISTORY_SHA);
  assert.equal(git(["rev-parse","--verify",HISTORY_SHA+"^{commit}"]),HISTORY_SHA);
  assert.equal(git(["status","--porcelain","--untracked-files=all"]),"");
  for(const [path,object] of Object.entries(HISTORICAL_INPUTS)){
    assert.equal(git(["rev-parse","--verify",HISTORY_SHA+":"+path]),object,path);
  }
  return Object.keys(HISTORICAL_INPUTS).length;
}

// Unit-test the unmodified production assertion against every pinned input.
// This is deliberately separate from the mandatory archival actual-Git check.
export function assertCurrentStagePinContract(check,{includeStageScript=true}={}){
  const paths=Object.keys(HISTORICAL_INPUTS).filter(path=>includeStageScript||path!==STAGE_SCRIPT);
  const seen=[];
  const fixture=(args,wrongPath,missing=false)=>{
    const path=String(args[2]??"").slice(5);
    assert.deepEqual(args,["rev-parse","--verify","HEAD:"+path]);
    assert.ok(paths.includes(path),"unexpected production input: "+path);
    seen.push(path);
    if(path===wrongPath){
      if(missing)throw new Error("Git object missing");
      return "0".repeat(40);
    }
    return HISTORICAL_INPUTS[path];
  };
  assert.doesNotThrow(()=>check(args=>fixture(args)));
  assert.deepEqual([...seen].sort(),[...paths].sort(),"all and only expected inputs are pinned");
  for(const path of paths){
    assert.throws(()=>check(args=>fixture(args,path)),/proof stopped/);
    assert.throws(()=>check(args=>fixture(args,path,true)),/Git object missing/);
  }

  // Observe the actual current HEAD and demand the unchanged production guard
  // reject it if any input drifted. The archive gate, not this observation,
  // establishes the historical positive Git case on every CI run.
  const liveGit=gitAt(root);
  let exact=true;
  for(const path of paths){
    try{if(liveGit(["rev-parse","--verify","HEAD:"+path])!==HISTORICAL_INPUTS[path])exact=false;}
    catch{exact=false;}
  }
  if(exact)assert.doesNotThrow(()=>check(liveGit));
  else assert.throws(()=>check(liveGit));
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  assert.equal(process.argv.length,3,"one historical checkout path required");
  const count=verifyHistoricalStageInputs(gitAt(resolve(process.argv[2])));
  console.log("Historical stage proof inputs verified:",count,HISTORY_SHA);
}

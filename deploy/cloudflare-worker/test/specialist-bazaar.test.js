import test from "node:test";
import assert from "node:assert/strict";
import Ajv2020 from "ajv/dist/2020.js";
import { handleRequest } from "../src/index.js";
import { decodeX402, x402Requirements } from "../src/x402-v2.js";
import { withCanonicalBazaar, canonicalBazaarTool } from "../src/canonical-bazaar.js";
import { withOutputVerificationBazaar } from "../src/output-verification-bazaar.js";
import { BASE_USDC_CONTRACT, BASE_USDC_WALLET } from "../src/profiles.js";

const profiles = [
  ["kazakhstan", "https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org", "/v1/middle-corridor/deal-risk"],
  ["agentic_interaction_trust", "https://interaction-trust.agendamcp.dpdns.org", "/v1/agentic-interaction/trust"],
  ["gulf_maritime_exposure", "https://gulf-maritime-exposure.agendamcp.dpdns.org", "/v1/gulf-maritime/exposure"],
  ["market_entry_readiness", "https://kazakhstan-market-entry-readiness.agendamcp.dpdns.org", "/v1/market-entry/readiness"],
  ["critical_minerals_due_diligence", "https://critical-minerals-due-diligence.agendamcp.dpdns.org", "/v1/critical-minerals/due-diligence"],
  ["cis_secondary_sanctions", "https://cis-secondary-sanctions.agendamcp.dpdns.org", "/v1/cis-secondary-sanctions/exposure"],
  ["dual_use_technology_export", "https://dual-use-technology-export.agendamcp.dpdns.org", "/v1/dual-use/technology-export"],
  ["m2m_escrow_arbiter", "https://m2m-escrow-arbiter.agendamcp.dpdns.org", "/v1/m2m-escrow/evaluate-dispute"],
];
const headers = {"content-type":"application/json"};
const changes = { BILLING_MODE:"pay_per_call", X402_STANDARD:"1", VIZIER_DISABLED:"1" };
const req = (url, body, extra={}) => new Request(url, { method:"POST", headers:{...headers,...extra}, body });
for (const [profile, origin, path] of profiles) {
  const endpoint = origin+path;
  const price = profile==="m2m_escrow_arbiter" ? 0.05 : 0.01;
  const env = { ...changes, AGENT_PROFILE:profile };
  test(profile+" canonical quote-only discovery, synthetic example and listed resource agree", async t => {
    t.mock.method(globalThis, "fetch", () => {throw Error("No network in discovery tests");});
    const ledger = new Proxy({}, {get(){throw Error("Discovery must not open ledger");}});
    const quoteEnv = {...env, PAYMENT_LEDGER:ledger, WORKER_FREE_TRIAL:"1"};
    let required;
    for (const body of [undefined,"","{}"]) {
      const res=await handleRequest(req(endpoint,body),quoteEnv);
      assert.equal(res.status,402);
      assert.equal(res.headers.get("cache-control"),"no-store");
      const data=await res.json();
      assert.equal(data.quote_only,true);
      assert.equal(data.evaluation_performed,false);
      assert.equal(data.attempt_consumed,false);
      const wire=res.headers.get("payment-required");
      assert.ok(wire.length < 4096, "discovery metadata must fit normal header budgets");
      const next=decodeX402(wire);
      if(required) assert.deepEqual(next,required);
      required=next;
    }
    assert.deepEqual(required.accepts,x402Requirements(req(endpoint),price).accepts);
    assert.equal(required.accepts[0].amount,String(price*1000000));
    assert.equal(required.accepts[0].network,"eip155:8453");
    assert.equal(required.accepts[0].asset,BASE_USDC_CONTRACT);
    assert.equal(required.accepts[0].payTo,BASE_USDC_WALLET);
    const {info,schema}=required.extensions.bazaar;
    assert.equal(new Ajv2020({strict:true}).compile(schema)(info),true);
    const fixture = info.input.body;
    const synthetic=await handleRequest(req(endpoint,JSON.stringify(fixture)),env);
    assert.equal(synthetic.status,402);
    assert.deepEqual(decodeX402(synthetic.headers.get("payment-required")),required);
    const privateInput = structuredClone(fixture);
    if(profile==="m2m_escrow_arbiter") privateInput.dispute_claim.reason="PRIVATE-EXAMPLE-MUST-NOT-LEAK";
    else privateInput[["market_entry_readiness","critical_minerals_due_diligence"].includes(profile) ? "decision_question" : "risk_question"]="PRIVATE-EXAMPLE-MUST-NOT-LEAK";
    const caller=await handleRequest(req(endpoint,JSON.stringify(privateInput)),env);
    assert.equal(caller.status,402);
    assert.deepEqual(decodeX402(caller.headers.get("payment-required")),required);
    const evaluated=await handleRequest(req(endpoint,JSON.stringify(fixture)),{...env,BILLING_MODE:"freemium"});
    assert.equal(evaluated.status,200);
    const result=await evaluated.json();
    for(const [key,value] of Object.entries(info.output.example)) {
      if(value && typeof value==="object") {
        for(const [field,expected] of Object.entries(value))assert.deepEqual(result[key][field],expected,key+"."+field);
      } else assert.deepEqual(result[key],value,key);
    }
    assert.equal(result.authorization_granted,false);
    const advisory = result.arbitration_ruling ?? result.export_risk_triage ?? result;
    assert.equal(advisory.human_review_required,true);
    if(profile==="m2m_escrow_arbiter")assert.equal(advisory.settlement_authorized,false);
    if(profile==="dual_use_technology_export")assert.equal(advisory.factual_verification_performed,false);
    const manifest=await (await handleRequest(new Request(origin+"/.well-known/x402"),quoteEnv)).json();
    assert.deepEqual(manifest.resources,[{
      resource:endpoint,url:endpoint,method:"POST",description:required.resource.description,
      mimeType:required.resource.mimeType,serviceName:required.resource.serviceName,tags:required.resource.tags,
      accepts:required.accepts,extensions:required.extensions,
    }]);
    assert.equal(new Ajv2020({strict:true}).compile(manifest.resources[0].extensions.bazaar.schema)(manifest.resources[0].extensions.bazaar.info),true);
    assert.ok(!JSON.stringify(manifest.resources).includes("PRIVATE-EXAMPLE-MUST-NOT-LEAK"));
    assert.ok(manifest.offers.some(offer=>offer.tool===canonicalBazaarTool(profile) && offer.payment_required===true));
    const free=await handleRequest(new Request(origin+"/landing-examples.json"),quoteEnv);
    assert.equal(free.status,200);
    assert.equal(free.headers.has("payment-required"),false);
    assert.equal((await free.json()).attempt_consumed,false);
  });
  test(profile+" invalid proofs, invalid shapes, noncanonical requests and access gates are unchanged",async t=>{
    t.mock.method(globalThis,"fetch",()=>{throw Error("Invalid inputs cannot access payment");});
    for(const name of ["payment-signature","x-payment-tx","x-payment-signature","authorization","x-api-key","cookie","x-production-key"]){
      for(const body of [undefined,"{}"]){
        const res=await handleRequest(req(endpoint,body,{[name]:"invalid"}),env);
        assert.equal(res.status,400,name);
        assert.equal(res.headers.has("payment-required"),false);
      }
    }
    for(const body of ["null","[]","bad",'{"risk_question":[]}']){
      const res=await handleRequest(req(endpoint,body),env);
      assert.equal(res.status,400,body);
      assert.equal(res.headers.has("payment-required"),false);
    }
    for(const url of [endpoint+"?x=1","https://example.test"+path,origin+"/mcp/agent"]){
      const original=x402Requirements(req(url),0.01);
      assert.equal(withCanonicalBazaar(req(url),original),original);
      const res=await handleRequest(req(url),env);
      assert.notEqual(res.status,402,url);
    }
    for(const environment of [{...env,X402_STANDARD:"0"},{...env,BILLING_MODE:"freemium"}]){
      const manifest=await(await handleRequest(new Request(origin+"/.well-known/x402"),environment)).json();
      assert.equal(manifest.resources,undefined);
    }
    if(["agentic_interaction_trust","cis_secondary_sanctions"].includes(profile)){
      const key=profile==="cis_secondary_sanctions"?"CIS_SECONDARY_SANCTIONS_API_KEY":"AGENTIC_INTERACTION_TRUST_API_KEY";
      const locked={...env,[key]:"synthetic-key"};
      const noAuth=await handleRequest(req(endpoint),locked);
      assert.equal(noAuth.status,401);
      assert.equal(noAuth.headers.has("payment-required"),false);
      const withAuth=await handleRequest(req(endpoint,"{}",{authorization:"Bearer synthetic-key"}),locked);
      assert.equal(withAuth.status,400);
      assert.equal(withAuth.headers.has("payment-required"),false);
      const manifest=await(await handleRequest(new Request(origin+"/.well-known/x402"),locked)).json();
      assert.equal(manifest.resources,undefined);
    }
  });
}
test("existing Output Verification discovery remains identical, noncanonical contracts unchanged",()=>{
  const ov=req("https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification");
  const original=x402Requirements(ov,0.01);
  assert.deepEqual(withCanonicalBazaar(ov,original),withOutputVerificationBazaar(ov,original));
  for(const url of ["https://agendamcp.dpdns.org/v1/corridor-bankability/screen","https://cis-secondary-sanctions.agendamcp.dpdns.org/v1/cis-secondary-sanctions/exposure/batch","https://dual-use-technology-export.agendamcp.dpdns.org/v1/dual-use/screen","https://output-verification.agendamcp.dpdns.org/v1/agent-output/pre-action-check"]){
    const q=req(url),base=x402Requirements(q,0.01);
    assert.equal(withCanonicalBazaar(q,base),base);
  }
});

test("Output Verification manifest supports both resource URL fields and exact live quote metadata", async t=>{
  t.mock.method(globalThis,"fetch",()=>{throw Error("Discovery must not use network");});
  const origin="https://output-verification.agendamcp.dpdns.org";
  const endpoint=origin+"/v1/agent-output/verification";
  const env={...changes,AGENT_PROFILE:"agent_output_verification"};
  const quote=await handleRequest(req(endpoint,"{}"),env);
  assert.equal(quote.status,402);
  const required=decodeX402(quote.headers.get("payment-required"));
  const manifest=await(await handleRequest(new Request(origin+"/.well-known/x402"),env)).json();
  assert.deepEqual(manifest.resources,[{
    resource:endpoint,url:endpoint,method:"POST",description:required.resource.description,
    mimeType:required.resource.mimeType,serviceName:required.resource.serviceName,tags:required.resource.tags,
    accepts:required.accepts,extensions:required.extensions,
  }]);
  assert.equal(required.accepts[0].amount,"10000");
  assert.equal(required.accepts[0].payTo,BASE_USDC_WALLET);
  assert.equal(new Ajv2020({strict:true}).compile(manifest.resources[0].extensions.bazaar.schema)(manifest.resources[0].extensions.bazaar.info),true);
  for(const config of [{...env,X402_STANDARD:"0"},{...env,BILLING_MODE:"freemium"}]){
    const m=await(await handleRequest(new Request(origin+"/.well-known/x402"),config)).json();
    assert.equal(m.resources,undefined);
  }
});

// The new contract is not a cross-profile paid route. Other hosts do not
// advertise it or accept payment for an evaluation they cannot serve.
test("Middle Corridor route is scope-limited and discovery is quote-only", async t => {
  t.mock.method(globalThis, "fetch", () => {throw Error("No network in scope tests");});
  const origin = "https://output-verification.agendamcp.dpdns.org";
  const env = {...changes, AGENT_PROFILE:"agent_output_verification"};
  const path = "/v1/middle-corridor/deal-risk";
  const result = await handleRequest(req(origin+path, "{}"), env);
  assert.equal(result.status,404);
  assert.equal(result.headers.has("payment-required"),false);
  const api = await (await handleRequest(new Request(origin+"/api/openapi.json"),env)).json();
  assert.equal(api.paths[path],undefined);
});

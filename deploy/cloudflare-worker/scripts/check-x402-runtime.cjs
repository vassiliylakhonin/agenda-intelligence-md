// Offline regression against the Worker runtime and local D1, not Node's
// Fetch implementation. All outbound requests are intercepted; the published
// synthetic signature expired in January 2024 and cannot settle on mainnet.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {createRequire} = require("node:module");
const {build} = require("esbuild");
const {keccak256, stringToHex} = require("viem");

async function main() {
  const base = path.resolve(__dirname, "..");
  const binary = process.env.PATH.split(path.delimiter).map(dir=>path.join(dir,"wrangler")).find(file=>fs.existsSync(file));
  const root = process.argv.slice(2).find(arg=>arg!=="--configured") ?? (binary && path.dirname(path.dirname(fs.realpathSync(binary))));
  assert.ok(root,"Run through npm exec --package=wrangler@4.176.0 or pass its package directory");
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).version,"4.176.0");
  const configured = process.argv.includes("--configured");
  const {Miniflare,convertV4MiniflareOptions} = createRequire(path.join(root,"package.json"))("miniflare");
  const fixture = JSON.parse(fs.readFileSync(path.join(base,"test/fixtures/x402-authorization-001.json"),"utf8"));
  const {authorization:a,signature} = fixture;
  const built = await build({stdin:{
    contents:'import {handleRequest} from "./src/index.js"; export default { async fetch(req,env,ctx){ Date.now=()=>1704067200000; return handleRequest(req,env,ctx); } };',
    resolveDir:base, sourcefile:"x402-runtime-fixture.js"
  },bundle:true,format:"esm",platform:"browser",write:false,external:["cloudflare:workers"]});
  const host="https://output-verification.agendamcp.dpdns.org";
  const endpoint=host+"/v1/agent-output/verification";
  const facilitator="https://facilitator.payai.network";
  const rpc1="https://base-rpc.publicnode.com/";
  const rpc2="https://mainnet.base.org/";
  const usdc="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
  const tx="0x"+"ab".repeat(32);
  const topic=value=>"0x"+value.slice(2).toLowerCase().padStart(64,"0");
  const used=keccak256(stringToHex("AuthorizationUsed(address,bytes32)"));
  const transfer=keccak256(stringToHex("Transfer(address,address,uint256)"));
  let calls=[], scenario="success", hits=0, receipts=0, settled=false;
  const redirect=()=>new Response("untrusted redirect",{status:307,headers:{location:"https://redirect-trap.invalid/never"}});
  const mf = new Miniflare(convertV4MiniflareOptions({cf:false,workers:[{
    name:"x402-runtime",modules:true,script:built.outputFiles[0].text,compatibilityDate:"2026-05-22",
    bindings:{AGENT_PROFILE:"agent_output_verification",X402_STANDARD:"1",BILLING_MODE:"pay_per_call",VIZIER_DISABLED:"1",STATS_TOKEN:"fixture-only-stats-token",...(configured?{BASE_RPC_URL:rpc2}:{})},
    d1Databases:{PAYMENT_LEDGER:"fixture-payment-ledger"},
    outboundService:async request=>{
      const url=request.url;
      calls.push(url);
      assert.ok([rpc1,rpc2,facilitator+"/verify",facilitator+"/settle"].includes(url),"Unexpected outbound request, including any redirect Location");
      const raw=await request.text(),data=JSON.parse(raw);
      if(url===facilitator+"/verify") {
        assert.equal(data.paymentPayload.payload.signature,signature);
        if(scenario==="verify-redirect")return redirect();
        return Response.json({isValid:true,payer:a.from});
      }
      if(url===facilitator+"/settle") {
        assert.equal(data.paymentPayload.payload.signature,signature);
        if(scenario==="settle-redirect")return redirect();
        settled=true;
        return Response.json({success:true,transaction:tx,network:"eip155:8453",payer:a.from});
      }
      assert.ok(!raw.includes(signature),"No signature can reach a public RPC");
      if(url===rpc1)return redirect(); // Worker must not follow Location.
      let result;
      switch(data.method){
        case "eth_chainId": result="0x2105"; break;
        case "eth_blockNumber": result=configured?["0x100","0x102","0x103"][Math.min(hits++,2)]:hits++?"0x120":"0x100"; break;
        case "eth_getLogs": result=settled?[{transactionHash:tx}]:[]; break;
        case "eth_getTransactionReceipt": result=settled&&(!configured||receipts++>0)?{status:"0x1",transactionHash:tx,blockNumber:"0x100",logs:[
          {address:usdc,topics:[used,topic(a.from),a.nonce],data:"0x"},
          {address:usdc,topics:[transfer,topic(a.from),topic(a.to)],data:"0x2710"}
        ]}:null; break;
        default: throw Error("Unexpected RPC method");
      }
      return Response.json({jsonrpc:"2.0",id:1,result});
    }
  }]}));
  try{
    const db=await mf.getD1Database("PAYMENT_LEDGER","x402-runtime");
    for(const file of ["0001_payment_ledger.sql","0002_paid_executions.sql"])
      await db.exec(fs.readFileSync(path.join(base,"migrations",file),"utf8").replace(/^--.*$/gm,"").replace(/\n/g," "));
    const input=JSON.stringify({claims:[{claim_id:"c1",claim:"Record active",support_level:"direct",evidence_ids:["e1"]}],evidence:[{evidence_id:"e1",content:"Record active"}]});
    const request=(proof)=>mf.dispatchFetch(endpoint,{method:"POST",headers:{"content-type":"application/json",...(proof?{"payment-signature":proof}:{})},body:input});
    const challenge=await request();
    assert.equal(challenge.status,402);
    const terms=JSON.parse(Buffer.from(challenge.headers.get("payment-required"),"base64").toString("utf8"));
    const proof=Buffer.from(JSON.stringify({x402Version:2,accepted:terms.accepts[0],payload:{signature,authorization:a}})).toString("base64");
    assert.equal(terms.accepts[0].amount,"10000");
    const reset=async (next)=>{
      await db.exec("DELETE FROM paid_executions; DELETE FROM payment_claims;");
      calls=[];hits=0;receipts=0;settled=false;scenario=next;
    };
    // Full signed HTTP path on the actual Cloudflare runtime, no compatibility
    // flags added. A manual redirect is refused and the next allowed RPC works.
    const first=await request(proof),data=await first.json();
    assert.ok(first.status===200,JSON.stringify({status:first.status,data}));
    assert.equal(data.authorization_granted,false);
    assert.equal(calls.filter(url=>url===facilitator+"/settle").length,1);
    if(configured){
      assert.ok(!calls.includes(rpc1)&&calls.includes(rpc2));
      assert.equal(receipts,3,"Receipt missing, then shallow, then confirmed");
    }else assert.ok(calls.includes(rpc1)&&calls.includes(rpc2));
    const previous=[...calls];
    const replay=await request(proof);
    assert.equal(replay.status,200);
    assert.equal(replay.headers.get("x-payment-replayed"),"1");
    assert.deepEqual(await replay.json(),data);
    assert.deepEqual(calls,previous,"Replayed result uses no new network or payment");
    await reset("verify-redirect");
    const denied=await request(proof);
    assert.equal(denied.status,503);
    assert.equal((await denied.json()).code,"x402_unavailable");
    assert.equal(calls.filter(url=>url===facilitator+"/settle").length,0);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM payment_claims").first()).n,0);
    await reset("settle-redirect");
    const pending=await request(proof);
    assert.equal(pending.status,503);
    assert.equal((await pending.json()).code,"x402_settlement_pending");
    assert.equal(calls.filter(url=>url===facilitator+"/settle").length,1);
    assert.equal(settled,false);
    console.log("PASS: Cloudflare runtime 2026-05-22, canonical signed HTTP path with "+(configured?"configured delayed receipt and confirmation":"fallback")+", exact replay, verify and settle redirect refusal. No live settlement.");
  }finally{ await mf.dispose(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

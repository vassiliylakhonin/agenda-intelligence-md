# From an aggregate signal to a regression test

Use telemetry to decide what to investigate, not what to change automatically.
An unknown method, a paid admission response, or repeated discovery does not
by itself mean the Worker is broken or that a human tried to buy something.

1. Record only a bounded category, the public profile/route, and the expected
   contract. Check the documented tool schema or protocol. If behavior matches
   that contract, add a regression only if protecting it would be useful;
   improve documentation rather than weakening the gate.
2. Recreate the shape by hand with public field names, invented values, and an
   `example.test` origin. Never copy production messages, request bodies,
   headers, identifiers, URLs with parameters, client/account details, trace
   identifiers, or credentials. Do not import or store raw logs. Drop any
   signal that cannot be reproduced without private input.
3. Add the case in
   [telemetry-contract-regression.test.js](../deploy/cloudflare-worker/test/telemetry-contract-regression.test.js)
   or link an existing equivalent test. Assert the intended observable
   behavior at the local Worker entry point, not telemetry IDs or wording.
   No production endpoints, bindings, retries, or payments are needed.
4. Run the targeted test, then the Worker suite. Open a PR with the public
   contract and a short explanation of what regressed (if anything). If a
   repair changes admission, authorization, or payment semantics, document
   that change separately for explicit human review. Green tests alone do not
   authorize a merge or deployment.

```sh
cd deploy/cloudflare-worker
node --test test/telemetry-contract-regression.test.js
npm test
```

The starting cases cover free discovery, unsupported A2A methods, incorrect
MCP argument placement, and a valid unpaid request stopping before evaluation.
These are synthetic contract baselines, not claims about observed traffic.

# Output Verification: x402 Bazaar discovery

The canonical, paid HTTP POST endpoint at
`https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification`
advertises a Bazaar v2 discovery object in its base64 `PAYMENT-REQUIRED` header.
This is limited to the exact canonical URL and POST method, when the existing
standard x402 challenge is emitted. Other hosts, aliases, query-bearing URLs,
MCP/A2A, invalid inputs and legacy payment responses are unchanged. The example
is fictional, static, and not derived from the caller's evidence. Its output
shows selected representative result fields, not a full response.

The discovery data follows the
[x402 Bazaar specification](https://github.com/x402-foundation/x402/blob/main/specs/extensions/bazaar.md).
The existing Base USDC price, merchant recipient, exact-request admission,
PayAI facilitator, settlement/replay validation and privacy boundary are
unchanged. In particular, this patch does **not** add discovery metadata to the
facilitator call. A successful local probe does not prove catalog listing.

[Agentic Market seller setup](https://agentic.market/validate/setup/prompt)
states that Coinbase's catalog requires a first successful CDP facilitator
verify and settle. The current PayAI integration is intentionally not switched
to CDP here. A separate reviewed integration would be required to evaluate
that requirement; do not infer Coinbase listing, change facilitators or
generate a payment on the basis of this patch. No deployment or paid call is
needed to run the local tests.

Offline:
```sh
cd deploy/cloudflare-worker
node --test test/output-verification-bazaar.test.js test/x402-v2.test.js test/x402-official-client.test.js
```

# Output Verification: browser checkout

**Scope:** the canonical Output Verification landing page, with x402 v2 and the existing free evidence trial enabled. Other worker profiles, MCP/A2A contracts, prices, keys and settlement policy are unchanged.

## Check a supplied evidence packet

1. Open [Output Verification](https://output-verification.agendamcp.dpdns.org/) and try the free example or prepare a redacted structured request.
2. Choose **Check for $0.01 USDC with a wallet** and review the structured request. The server returns a live quote before any signing.
3. Use an injected EVM wallet supporting EIP-712 `eth_signTypedData_v4` on **Base mainnet**. Review the token, recipient and amount in the wallet. The only supported authorization is a single USDC TransferWithAuthorization of 10,000 atomic units ($0.01), fixed to the canonical token and merchant address. No ERC-20 allowance, network switch, secret phrase, private key, or direct transfer transaction is requested by checkout.
4. The result and settlement transaction appear after server confirmation. The review is evidence assessment, not independent factual verification or authorization to act.

If the network or server fails after signing, do not sign a second authorization. **Recover paid result** replays the exact body and signed proof; a successful unchanged result is retained in the open page. Save the private recovery record locally if necessary; it contains your supplied evidence and a payment proof. Never share it publicly. Restore that file on the same canonical site to recover in a new tab. Import does not send a request. A delayed or expired authorization may require support; the client never automatically signs a new one. The server's existing replay and retention limits apply.

## Validation

`node --test deploy/cloudflare-worker/test/output-browser-checkout.test.js` exercises a synthetic local signer, official server-side x402 validation, quote mismatch rejection, refusal/cancellation, 503 and network-loss recovery, private file restore and same-request repeat clicks; it also checks the actual local Worker landing and HTTP 402 quote. No on-chain payment is made by the test. Independent real browser-wallet settlement is a separate external validation.

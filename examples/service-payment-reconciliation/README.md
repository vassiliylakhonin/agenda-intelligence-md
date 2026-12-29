# Offline service-payment reconciliation

This is a local, read-only diagnostic for an operator who already has two
separately sourced exports: observed Base USDC transfer events and completed
service-delivery records. It is not a live payment handler, AML product,
accounting decision, wallet monitor, or legal review. It performs no network
request, payment, signing, broadcast, payout, refund, or automatic action.

Run from the repository root with Python 3.9+ (standard library only):

```sh
python3 scripts/reconcile_service_receipts.py examples/service-payment-reconciliation/fixture.json
```

The synthetic fixture intentionally exits **2**: one matched record and one
unmatched receipt with an exact address-list warning. Exit 0 means every
supplied transfer and delivery matched, the supplied snapshot metadata is
within the age limit, and no exact address match was found. It never means
identity, origin of funds, sanctions clearance, verified revenue or authorization.

## Prepare local inputs

- `expected_recipient`: operator-reviewed EVM receiving address.
- `as_of`: explicit ISO date (YYYY-MM-DD) for the review; do not use a historic
  date to imply current-list freshness.
- `transfers`: each independently observed successful, incoming event must
  contain `chain_id: 8453`, the canonical Base-native USDC `asset_contract`,
  `transaction_hash`, integer `log_index`, `payer`, `recipient`,
  `amount_atomic` (canonical positive integer string, 6 decimals for USDC),
  `direction: "in"`, `receipt_status: "success"`, and non-empty
  `observation_ref` pointing to privately retained evidence. An on-chain
  transfer is not proof that the service was delivered.
- `deliveries`: same exact event, network, asset, payer, recipient and amount
  fields plus unique `execution_id`, `delivery_status: "completed"` and
  `delivery_evidence_ref` to independently retained delivery evidence.
  A transaction hash alone cannot identify an ERC-20 log or show delivery.
- Optional `sanctions_snapshot`: `list_name`, official source HTTPS
  `source_url` without credentials or query, `source_sha256` (of the original
  independently obtained source), `published_on`, `address_scope: "evm_exact"`
  and EVM `addresses` extracted privately by the operator. The script does not
  download or authenticate source bytes, validate the digest or verify extraction
  completeness. A snapshot >30 days old relative to the supplied `as_of`,
  future-dated, malformed, empty or absent cannot produce a no-match result.
  Even a stale exact match is a warning, not an identity or culpability finding.

The comparison rejects duplicate event IDs and duplicate execution IDs rather
than choosing a row. Different log indices within one transaction can match
separately. Unmatched or conflicting evidence is held for review, not recognized
as revenue, refunded, or retried. Exact matches in the supplied address data are
reported independently of payment reconciliation; a no-match finding only means
no exact match in that supplied snapshot. It is not a full AML, geographic,
beneficial-ownership or blockchain-history analysis.

The output contains input row indices and reason codes, not raw addresses,
transaction hashes, amounts, customer records or evidence references. Input
corpus completeness and authenticity remain unverified. Keep real exports and
reports private; the checked-in fixture is fictional and uses no real wallet
or transaction records. For material risks, review the original evidence,
current official sources and applicable law with a qualified reviewer before
any decision. The tool cannot control incoming transfers to public addresses.

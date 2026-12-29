# scripts/

Development and CI helper scripts. Not part of the published package.

| Script | Purpose |
|---|---|
| `reconcile_service_receipts.py` | Offline [service-payment reconciliation](../examples/service-payment-reconciliation/README.md); no AML or settlement authority |
| `agenda_intelligence.py` | Legacy CLI wrapper (kept for backward compatibility) |
| `update_contract_responses.py` | Regenerate public contract response fixtures from the service layer |
| `smoke_mcp.py` | Wire-protocol verification: JSON-RPC cycle against the stdio server |
| `smoke_mcp_config.py` | MCP config generation smoke test |
| `validate.py` | Repo-wide schema consistency validator |
| `validate_public_examples.py` | Validate all public examples against schemas |
| `eval_before_after.py` | Before/after evaluation runner |
| `install-hooks.sh` | Git hooks installer |

Common wrappers:

- `make update-contract-responses` regenerates all public contract response fixtures.
- `make smoke-live` runs the networked post-deploy Worker smoke test.

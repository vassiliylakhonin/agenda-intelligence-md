# Payment reference, delivery and result review (fictional example)

A reviewer has a fictional payment reference and the exact delivered bytes of a
citation claiming eight workshops. The packet contains a previously unavailable
source and an explicitly hand-mapped fictional draft, not an authenticated
payment receipt. Is the report ready to accept? Run this offline in a checkout
using Node 20+ and Python 3.10+; no wallet, network, model or new dependency.

    node examples/payment-delivery-review/replay.mjs

[Read the saved synthetic output](results.json) before running anything. The
runner invokes the existing source-recovery, typed-claim and bounded-finality
examples using a fixed scenario. It emits JSON with actual observations
and asserts these expected decisions:

| Review | Supplied evidence | Output |
| --- | --- | --- |
| Citation | Source absent, then exact source restored; all seven bindings unchanged | inconclusive, then matched |
| Claim | 8 workshops in the north-region mapped on both sides | matched declarations |
| Claim decoy | Same 8 and citation, independently mapped draft says all regions | hold: scope_mismatch |
| Archive effect | One record visible at tick 5, declared bound 10 | review: coverage ends before bound |
| Archive effect | At tick 10 a second record has committed at tick 8 | review: duplicate effect |
| Archive control | At tick 10 only the first record is present | matches supplied contract |

The archive schedule uses fictional logical ticks (not time) and an in-memory
SQLite table, with the same delivery identifier and digest used in the
acceptance checks. The alternate mappings and archive schedules are controlled
variants, not a single claim that was simultaneously accepted and rejected.
The synthetic payment identifier and digest are correlation labels. This is a
small offline composition, not a chained protocol proof, production integration
or real customer case. The caller must supply independently approved criteria,
bind the actual draft and source to its declarations, and establish ledger
authenticity and actual coverage. No payment settlement, source authenticity,
actual finality, factuality or authorization is assessed. All paths require
human review; no release, retry or payment is approved or performed.

See [citation source recovery](../output-verification/source-recovery/README.md),
[typed claim review](../output-verification/typed-claim-contract/README.md), and
[bounded finality evidence](../agent-effect-finality/README.md) for their exact
local input contracts and limitations.

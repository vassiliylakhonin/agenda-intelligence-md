# Shipment Recovery: replacement-carrier evidence review

When a booked haulier cancels, the dispatcher needs a replacement that can actually collect the same container, deliver within the required window, and return the empty unit. A lower headline rate is not enough.

This offline prototype compares **supplied** carrier offers. It does not discover capacity, contact hauliers, access a port, or book a truck. It is not a transport marketplace.

## Run the fictional scenario

Requires Node.js 22.12+; no packages, API key, network or database.

```sh
node examples/shipment-recovery/review.cjs examples/shipment-recovery/fixture.json
node --test examples/shipment-recovery/review.test.cjs
```

The fictional 40-foot container has a collection and delivery deadline, a gross-weight requirement and an empty-return deadline. No actual or identifiable shipment data, customer, PIN, carrier or rate is used.

| Offer | Example total GBP | Finding |
|---|---:|---|
| A | 850 | Carrier availability not confirmed |
| B | 1,050 | Candidate for dispatcher review |
| C | 800 | Unpriced exclusions remain |
| D | 950 | Delivery deadline missed |
| E | 1,150 | Candidate for dispatcher review |

Expected shortlist: B, E. Prices are invented, not market estimates. All amounts in the input are integer minor units (GBP pence in this fixture). Comparable supported totals are sorted ascending, then delivery time, then offer ID for determinism.

## Optional hosted MCP replay (synthetic only)

On an Agenda Root deployment that lists `shipment_recovery_demo` in `tools/list`, invoke it on `/mcp/agent` using:

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"shipment_recovery_demo","arguments":{}}}
```

The result comes from the same offline evaluator and fixed fixture; shows the shortlist, issues and links to local replay. It is free subject to configured limits. No payment, live carrier search, booking or real shipment inputs. Do not send contracts, PINs or shipment records. Check the serving tool listing for deployment status.

## Supply a real, redacted packet locally

1. Set `as_of` and an operationally appropriate maximum confirmation age (1–1440 minutes), all timestamps in UTC.
2. Enter the shipment scope: exact terminal/destination, equipment, gross kilograms, currency, pickup/delivery deadlines, agreed empty depot and return deadline. Use neutral IDs instead of private addresses where possible.
3. Confirm release without including the release code. Collect written carrier availability and a quote expiry. Provide evidence references and observed times for the supplied confirmations: carrier eligibility, insurance, cargo/vehicle compatibility, terminal appointment, empty return and price.
4. Enter same-currency minor units for haulage, terminal, waiting, empty return, tax, other, and any extra categories explicitly required by the shipment. Zero must be confirmed, not inferred. If charges are unresolved or conditional, set `no_unpriced_exclusions` to false rather than inventing a total.
5. Read issue codes before comparing a shortlist. The dispatcher independently checks originating records, reconfirms capacity and conditions, then decides.

Statuses: `SHIPMENT_REVIEW_REQUIRED` for incomplete request context; `NO_CONFIRMED_CANDIDATE` when no supplied offer passes; `SHORTLIST_FOR_HUMAN_REVIEW` when at least one supplied offer passes consistency checks. Exit codes: 0 shortlist, 2 review/no candidate, 1 invalid input. A candidate is not a confirmed booking or proof of legal eligibility. The tool does not verify authenticity, availability, rate validity, deadlines in the real world, or identity. Any binding commitment, expense or data sharing is separately authorized by the operator.

## Where Agenda and Corridor fit

- Agenda's evidence checking complements this review by flagging mismatched supplied source excerpts and claims.
- Corridor analysis can supply route context, but cannot substitute for a carrier's current dispatch record.
- Vizier can help an integrated operator check delegated authorization before an agent acts; this demo executes no external action.

For a pilot, compare an original booking failure and two anonymized replacements on one shipment. Do not upload contractual documents, release credentials, personal data or confidential rate sheets to the public repository. [Discuss a scoped pilot](https://agendamcp.dpdns.org/work-with-vassiliy).

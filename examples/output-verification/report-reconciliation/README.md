# Report evidence reconciliation — work locally, export a repair queue

Before submitting a progress, client, financial or operational report, compare its
numeric statements against the supplied source records. Use this workflow when
both documents can be exported or mapped to the same explicit metric IDs.

The reviewer gets **which report record to examine, which source record it
depends on, the exact numeric difference when comparable, and a conditional
next action**. This complements [the existing citation-text
review](../README.md), which detects missing references and quoted-text gaps.
It is not a new hosted agent or a replacement for either existing API.

## Use the workflow

The canonical Agenda homepage integration serves the same generated browser
script at `/report-evidence-reconciliation`, with a worked comparison and a
separate standalone download. The page is root-only and uses a restrictive
CSP (including no outbound connections). It is a local tool, not a hosted
evaluation API, and its optional capability-request link does not submit
or transmit input.


- **Browser:** download [report-reconciliation.html](report-reconciliation.html)
  from this folder, open it locally, load the fictional example or paste/select
  both CSVs, select **Compare and build repair queue**, then download CSV or JSON.
  The file is standalone: no server, network, wallet, hosted trial, credentials,
  or dependencies. The content stays in the page's memory; exported files are
  ordinary local documents and must be secured like the input.
- **CLI:** from the repository root, using Node.js 24:

```sh
node examples/output-verification/report-reconciliation/cli.mjs \
  examples/output-verification/report-reconciliation/draft.csv \
  examples/output-verification/report-reconciliation/sources.csv
```

Add `--format csv` and redirect stdout for the repair queue, e.g.
`--format csv > repair-queue.csv`. An invalid input exits with status 2 and
writes an error to stderr, not a misleading partial result. An unreconciled
row is a successful *review finding*, not a CLI failure.

## Input contract

Both CSVs must contain this exact header (with a comma separator):

```csv
metric_id,period,scope,unit,value,reference
```

Use the same case-sensitive metric identifier, reporting period and scope in
both files; units must also match before comparing values. Leading/trailing
field whitespace is trimmed. References identify the actual document page,
sheet row, system record or equivalent location. They are inert text; the tool
does not fetch or authenticate them. CSV quoting supports commas, newlines and
escaped double quotes. Decimal values use a dot, no thousands separators, up
to 15 integer digits and 9 fractional digits; the evaluator performs exact
scaled-integer subtraction without floating-point rounding.

Each file is limited to 500 records and 500,000 characters (maximum 2 MB file
size for local selection/CLI, with character limits applied to decoded text).
Fields are limited to 1,000 characters. Draft requires at least one record.
Source may contain only the header; the reviewer will see missing-source
findings. Map source data explicitly; PDF/Word extraction, automatic metric
identification, date normalization, conversions, aggregation and source
authentication are outside scope.

## Worked example

The supplied CSV files are entirely fictional, not validations of a real
donor report. The results are:

| Metric | Draft | Source | Outcome |
|---|---:|---:|---|
| Participants | 120 people | 102 people | Difference +18; review report p.7 with partner ledger row 13 |
| Workshops | 8 count | 8 count | Exact supplied numeric match; reviewer still checks meaning |
| Cost | 50,000 USD | 50,000 KZT | Unit mismatch; do not calculate a difference or substitute the source |
| Women | 57 people | 57 and 59 people | Ambiguous source; resolve competing records first |
| Reach | 200 people | absent | Missing source; request the relevant record |

Machine-readable `rows` contain draft/source reference and record numbers,
values, units, status, review action and a conditional suggested value only
for a single exact-key, exact-unit discrepancy. `source_only` in JSON lists
source records without any corresponding draft key. The CSV lists each
draft row, including matches; formula-looking cell contents are exported as
text to reduce spreadsheet formula execution risk. Use the JSON for exact
machine-readable numeric strings.

No automatic correction or approval is performed. An exact match does not
establish factuality, source authenticity, metric definition equivalence,
or legal/financial approval. A person decides which record is authoritative,
records their disposition, and reruns the check on revised inputs.

## Reuse in an agent or local pipeline

```js
import { reconcile, toCsv } from './examples/output-verification/report-reconciliation/reconcile.mjs';

const result = reconcile(draftCsvText, sourceCsvText);
const repairQueue = toCsv(result);
```

Use `result.summary.rows_requiring_review` as a queue size, not a risk score.
Any consumer must preserve the `human_review_required: true` and
`authorization_granted: false` boundaries. Do not send a file or start a
payment or external evaluation automatically.

## Reproduce

```sh
node --test examples/output-verification/report-reconciliation/test.mjs
node examples/output-verification/report-reconciliation/build-browser.mjs --check
```

Tests include decimal arithmetic, duplicate and ambiguous records, missing rows,
units, CSV quoting/export, actual CLI invocation, and the actual standalone
browser script under a minimal DOM. They do not measure external customer
use, commercial demand, or real-world accuracy. No paid calls or deployment
are needed.

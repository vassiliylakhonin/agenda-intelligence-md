# Agenda effect acceptance for GitHub Actions

Check the expected outcome of an agent action against a separately
obtained system-of-record observation. The step fails when review is
required and returns a compact JSON result. It never performs or retries
the action and does not grant authorization.

## Add one step

Follow the [input contract](../../../examples/effect-acceptance-input/README.md)
and produce the two JSON files from your own workflow. The runner needs
Bash and Python 3.9+; no API token, network request, service account, or
additional Python package is required by this action.

```yaml
permissions:
  contents: read
jobs:
  acceptance:
    runs-on: ubuntu-latest
    steps:
      # Populate expected.json and observed.json in an earlier step.
      - id: acceptance
        uses: vassiliylakhonin/agenda-intelligence-md/.github/actions/effect-acceptance@REPLACE_WITH_REVIEWED_COMMIT_SHA
        with:
          expectation: expected.json
          observation: observed.json
```

Replace the placeholder with a full reviewed commit SHA. To consume the
JSON, reference `${{ steps.acceptance.outputs.result }}` via an environment
variable instead of interpolating it into executable shell code. A nonzero
exit fails the step. If collecting a report after failures, use
`if: always()` for the report step and preserve the failed acceptance
status.

The verifier checks only the supplied operation, scope, semantic
fingerprint and count. A self-report or a count is not an observation.
Do not copy the expected fingerprint into the observed record: calculate it
from values actually retrieved from the source system. Complete inputs
must encompass the agreed operation window; missing or partial data
requires review. Authenticity and authorization remain unassessed.

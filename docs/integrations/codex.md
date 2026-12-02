# OpenAI Codex Integration

Codex can invoke the CLI through a child process or a function wrapper.

The wrapper should:
1. Accept a **command** string (e.g., `validate-brief`).
2. Pass optional **args**.
3. Return stdout/stderr as JSON to the Codex output.

## Preview schema changes with Vizier

The repository hook uses Vizier to preview Codex `apply_patch` edits to
`schemas/v1` and its packaged mirror. For those edits Codex receives the text of
[ADR 0003](../adr/0003-v1-compatibility-policy.md) and any compatibility issue
the preview can identify. The hook is advisory. CI checks the final committed
change, including parity with the mirror under
[ADR 0001](../adr/0001-top-level-assets-are-authoring-sources.md).

With Node.js 24 or later, build a Vizier checkout that includes `check-diff`:

```sh
npm ci --ignore-scripts
npm run build --workspace @agenda-intelligence/vizier-sdk
npm run build --workspace @agenda-intelligence/vizier-mcp-proxy
export VIZIER_CHECK_DIFF_BIN="$PWD/packages/mcp-proxy/dist/policy-cli.js"
chmod +x "$VIZIER_CHECK_DIFF_BIN"
```

Then open Codex in Agenda and approve the repository hook with `/hooks`.
The hook runs when Codex inherits `VIZIER_CHECK_DIFF_BIN`. To run the same
schema checks manually from Agenda, compare two committed revisions:

```sh
"$VIZIER_CHECK_DIFF_BIN" check-diff --base origin/main --head HEAD
```

Once the Agenda policy is on `main`, enable the **Vizier ADR check** workflow
by setting the repository Actions variable `VIZIER_CHECK_DIFF_REF` to the full
SHA of a published Vizier commit that includes `check-diff`. The job compares
the base SHA and the pull request merge commit. It reads the policy and ADRs
from the base commit.

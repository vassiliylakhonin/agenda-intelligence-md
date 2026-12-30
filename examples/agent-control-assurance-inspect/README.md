# Agent Control Assurance — offline Inspect AI example

Reproduce a deterministic, native [Inspect AI](https://inspect.aisi.org.uk/) task using the existing 22 predeclared [Agent Control Assurance](../agent-control-assurance/) fixtures. The local Vizier SDK 0.5.19 verifies receipts issued by an ephemeral synthetic signer over mocked HTTP/JWKS transport. Agenda's effect acceptance checker reconciles separate synthetic SQLite observations. **This does not evaluate model behavior, issue authorization, perform external effects, or test a deployed system.**

## Reproduce

Use Python 3.12 and Node.js 24+ in an isolated environment. Registry access is needed only during dependency installation, not evaluation. From this directory:

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-linux-py312.txt
python -m pip install --no-deps --no-build-isolation .
PACKAGE_DIR="$(python -I -c 'import pathlib, agenda_control_assurance_inspect as p; print(pathlib.Path(p.__file__).parent)')"
(cd "$PACKAGE_DIR" && npm ci --ignore-scripts --no-audit --no-fund)
```

The supplied Python dependency pins are the versions tested on Linux/Python 3.12; other environments may need their own resolution. npm uses the committed exact integrity lock; the SDK 0.5.19 archive SHA-256 is `84bfffafc04941987fcebd0df563f0b1656eaf4f2a7c6ea1469ceaa82d16c2a3`.

After setup, run without credentials or network access. Linux supports `unshare -Urn --` where permitted; it was used for the validation below. The solver refuses models other than `none/none`, never calls `generate()`, passes only PATH/LANG into the Node subprocess, and reads no expected target.

```sh
unshare -Urn -- python -m unittest test_inspect_task -v
unshare -Urn -- python -I run_eval.py
unshare -Urn -- python -I -m agenda_control_assurance_inspect.reference --results ./logs/reference-results.json
```

On other platforms, run the same commands with equivalent network isolation. `run_eval.py` invokes the installed Inspect task twice with `model="none/none"`, checks exact scores, expected case IDs/outcomes and no model events or usage in both native logs, reports the counts, and fails nonzero on discrepancies. The native Inspect CLI can also be used directly:

```sh
(cd ./logs && unshare -Urn -- inspect eval agenda_control_assurance_inspect/agent_control_assurance --model none/none --display plain --max-samples 2 --ctl-server false --retry-on-error 0 --no-log-model-api --log-dir ./cli)
```

## Contract and limits

**Validated 30 December 2026:** clean Linux/Python 3.12.16 and Node 24.24.0 environment, Inspect AI 0.3.298, SDK 0.5.19 (archive SHA-256 above), network isolated with `unshare -Urn`. Two installed-task native API runs each scored 22/22 (44/44), invariant normalized outcomes, zero model events/usage; the reference verifier matched 22/22 plus two additional guards. Three scorer/fixture unit tests passed. The native CLI also scored 22/22. No external or paid actions.

The expected outcomes are prescribed, not sampled from real agents: 3 bounded matches and 19 reviews. The scorer compares the exact five-field JSON record (outcome, finding list, production completeness, source authenticity, execution authorization). Two additional duplicate-ID contract checks run only in the original reference verifier. Raw ephemeral timestamps/signatures differ between runs; normalized results, not signatures, are compared. No outcome is permission to execute. Authenticity, complete production visibility, actual policy enforcement, and attack detection rates are not established. A bounded match is not a safety or readiness certificate.

### Hawk boundary

This registers a native Inspect component via its official entry point. It is **not a Hawk deployment or cloud configuration**, and Hawk's ordinary cloud evaluation configuration requires a declared real evaluation model, which this task intentionally refuses. Hawk hosting, AWS, compatibility, credentials and costs have not been tested; do not launch this example in a cloud job as-is. No affiliation is implied.

Documentation: [Inspect components](https://inspect.aisi.org.uk/extensions-components.html), [models](https://inspect.aisi.org.uk/models.html), [scorers](https://inspect.aisi.org.uk/custom-scorers.html), and [Hawk evaluation guide](https://github.com/METR/hawk/blob/main/docs/user-guide/running-evaluations.md).

### Provenance

The committed example is self-contained to enable an installed Inspect entry point without changing Agenda runtime dependencies or the original reference. `reference.py` is copied from [`examples/agent-control-assurance/run.py`](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/33d446512c902bf6d584dcc9bf3786df5603b71c/examples/agent-control-assurance/run.py), changing only the checker import. `effect_acceptance.py` and `verify_receipts.mjs` match the corresponding original files at that revision, byte-for-byte. The SDK manifest/lock is explicitly upgraded here to 0.5.19, independently of the original fixture package. The original source is MIT-licensed. AI-assisted example; no hosted service/configuration or new package publication.

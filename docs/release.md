# Release Notes for Maintainers

## Artifact Policy

This repository is source-only. Generated package artifacts must not be
committed:

- `dist/*`
- `build/*`
- `*.egg-info/*`

The normal CI workflow enforces this with `git ls-files` and fails if generated
artifacts become tracked again. Build outputs can still be created locally; they
are ignored by git and should be regenerated from source when needed.

## Pre-release Checks

Before publishing, the pull-request CI verifies the package path, not only the
editable development install:

- install package build tools;
- run the normal test, lint, type-check, CLI, docs, and example validation
  checks;
- build source distribution and wheel with `python3 -m build`;
- check package metadata with `python3 -m twine check dist/*`;
- verify that repository documentation links in the built README metadata use
  absolute GitHub URLs pinned to the new release tag, so PyPI readers do not
  resolve relative paths under `pypi.org/project/`;
- install the built wheel into a fresh smoke-test virtual environment;
- verify `agenda-intelligence --version` and `agenda-intelligence
  validate-manifest`.

For a local release sanity check, run:

```bash
python3 -m pip install build twine
python3 -m pytest --maxfail=1 --disable-warnings -q
python3 scripts/validate.py
python3 scripts/validate_public_examples.py
python3 -m build
python3 -m twine check dist/*
```

## Evidence Assembly Release Check

Before a release that changes response assembly, reports, validators, or
packaged skills, confirm:

- public endpoints and reports use the shared evidence assembly path when one
  exists, rather than re-reading raw source arrays ad hoc;
- protected or internal-only evidence cannot appear in public JSON, rendered
  reports, package mirrors, or examples;
- presentation renderers can add visible output fields but cannot mutate route,
  score, verdict, evidence, or contract fields;
- contract fixtures either remain byte-for-byte stable or are regenerated with
  an explicit migration note.

Worker verification also runs `node scripts/generate-worked-examples.js --check`
inside `deploy/cloudflare-worker`. Regenerate with the same command without
`--check` after intentional response changes. These saved synthetic responses
are displayed on the public landings and must match the actual offline handler;
successful live admission or a saved example is not a paid settlement test.

## PyPI Publishing

The release workflows currently publish with the GitHub secret `PYPI_API_TOKEN`.

They are also prepared for PyPI Trusted Publishing through GitHub OIDC once the PyPI-side publisher is configured.

Repository-side requirements are already configured:

- `.github/workflows/release.yml` grants `id-token: write`.
- `.github/workflows/publish.yml` grants `id-token: write`.
- Both workflows use `pypa/gh-action-pypi-publish@release/v1`.
- Both workflows clean `dist/` and `build/` before building.
- Both workflows build release artifacts from the checked-out source tree.
- Both workflows currently pass `password: ${{ secrets.PYPI_API_TOKEN }}` so releases continue working before PyPI Trusted Publishing is enabled.
- Both workflows set `attestations: false` while token publishing is active. PEP 740 attestations only work with PyPI Trusted Publishing.

Release entry points:

- Push a version tag matching `v*` to run `.github/workflows/release.yml`.
- Run `.github/workflows/publish.yml` manually when a manual PyPI publish is
  needed.

One-time PyPI setup is still required in the PyPI project settings:

| Field | Value |
|---|---|
| Owner | `vassiliylakhonin` |
| Repository | `agenda-intelligence-md` |
| Workflow filename | `release.yml` |
| Environment name | leave empty unless a GitHub environment is added |

If manual publishing should also use Trusted Publishing, add a second PyPI trusted publisher with workflow filename `publish.yml`.

After setup, remove the `password: ${{ secrets.PYPI_API_TOKEN }}` input from the publish steps and set `attestations: true`. Then the `PYPI_API_TOKEN` secret is no longer required for these workflows.

## MCP Registry metadata-only updates

Published Registry versions are immutable. To change discovery metadata without
releasing a new package, update `server.json` on main and run `Publish to MCP
Registry` on main with `version` equal to the current package version and
`registry_version` equal to the next patch plus `-registry.N` (for example,
`1.16.1-registry.1` while the package remains `1.16.0`). The workflow checks out
the immutable dispatch SHA, validates the package pins, changes only the
publication's top-level version, waits for the existing PyPI package and verifies
the exact latest Registry endpoints and website. The next normal patch release
sorts after its metadata prerelease. Do not republish or retag an existing release.

## Release Smoke

`post-release-smoke.yml` installs the published PyPI package and verifies:

- `agenda-intelligence --version`
- packaged manifest version
- `validate-brief`
- `validate-evidence`
- `score --evidence`
- `doctor --strict`
- MCP config and stdio server smoke checks
- installed RAG Output Verification API repair/recheck, empty-answer refusal
  and strict CLI success/failure in Python isolated mode (`-I`)
- installed memo replay module over the 13 synthetic cases, source fingerprints
  and incomplete-coverage refusal, without model API calls

It runs after a successful GitHub `Release` workflow or a successful manual\n`Publish to PyPI` run from the default branch. The smoke job checks out the\npublisher's exact source commit and installs the released package from PyPI.\nIt does not build, publish, or retag the package.\n\nTo smoke-test an already published package manually, set `version`. If its\nexpected `v<version>` tag does not exist, also set `source_commit` to the full\nSHA of a reviewed checkout with that version in `pyproject.toml`. The job\nchecks that the checkout and requested PyPI version agree. This verifies the\npublished package against that source's smoke fixtures, not artifact provenance.

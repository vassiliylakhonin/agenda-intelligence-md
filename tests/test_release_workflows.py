from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_mcp_registry_publish_waits_for_pypi_version():
    workflow = (ROOT / ".github/workflows/publish-mcp-registry.yml").read_text()

    availability_gate = workflow.index("Wait for package version on PyPI")
    registry_publish = workflow.index("Publish server to MCP Registry")
    assert availability_gate < registry_publish
    assert "https://pypi.org/pypi/agenda-intelligence-md/${VERSION}/json" in workflow
    assert "for attempt in {1..10}" in workflow


def test_post_release_smoke_exercises_new_verification_surfaces():
    workflow = (ROOT / ".github/workflows/post-release-smoke.yml").read_text()

    assert "grounded-check" in workflow
    assert "verify-claims" in workflow
    assert 'assert "grounded_check" in TOOLS' in workflow
    assert 'assert "verify_claims" in TOOLS' in workflow


def test_sanctions_watchdog_treats_a_fresh_source_outage_as_a_warning():
    workflow = (ROOT / ".github/workflows/check-sanctions-index.yml").read_text()

    published_check = workflow.index("Check the published index is healthy")
    rebuild = workflow.index("Rebuild the index from the official sources")
    assert published_check < rebuild
    assert "id: rebuild" in workflow
    assert "continue-on-error: true" in workflow
    assert "if: steps.rebuild.outcome == 'failure'" in workflow
    assert workflow.count("if: steps.rebuild.outcome == 'success'") == 2
    assert 'cron: "20 4 * * *"' in workflow


def test_sanctions_watchdog_preserves_a_recovery_artifact_before_failing_stale_publication():
    workflow = (ROOT / ".github/workflows/check-sanctions-index.yml").read_text()

    published_check = workflow.index("Check the published index is healthy")
    recovery_artifact = workflow.index("Preserve the rebuilt index for recovery")
    enforce_health = workflow.index("Enforce published-index health after recovery build")
    assert published_check < recovery_artifact < enforce_health
    assert "id: published" in workflow
    assert "actions/upload-artifact@v7" in workflow
    assert "sanctions-name-index-${{ github.run_id }}" in workflow
    assert "if: always() && steps.published.outcome == 'failure'" in workflow


def test_sanctions_index_has_only_one_scheduled_workflow():
    assert not (ROOT / ".github/workflows/refresh-sanctions-index.yml").exists()


def test_post_release_smoke_covers_tag_and_manual_publish_without_upload():
    workflow = (ROOT / ".github/workflows/post-release-smoke.yml").read_text()

    assert 'workflows: ["Release", "Publish to PyPI"]' in workflow
    assert "github.event.workflow_run.head_repository.full_name == github.repository" in workflow
    assert "github.event.workflow_run.head_branch == github.event.repository.default_branch" in workflow
    assert "UPSTREAM_SHA: ${{ github.event.workflow_run.head_sha }}" in workflow
    assert "source_commit:" in workflow
    assert "Source version differs from requested published version" in workflow
    assert "persist-credentials: false" in workflow
    assert "pypa/gh-action-pypi-publish" not in workflow
    assert "contents: read" in workflow

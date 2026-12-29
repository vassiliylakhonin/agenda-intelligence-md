# Changelog

## 1.4.3

- Correct installation instructions and release status. Documentation-only; no runtime changes.

## 1.4.2 — 2026-12-29

- Always require human review on non-rejected local fallback results, including when older configuration sets `failClosed` or `offlineFailClosed` to false. Local denylist matches remain rejection signals, not comprehensive sanctions screening.
- Do not present unverified local or hosted AML and velocity evidence as passing checks. Preserve explicit negative checks and do not grant payout, settlement or transaction authorization.
- Add contract tests for fail-closed fallback and unverified hosted checks. Existing npm installations require this release to receive the changes.

## 1.4.1 — 2026-12-23

- Fail closed to HOLD when a delivery review is present, even if conflicting legacy fields claim a ready payout. Malformed delivery reviews also cannot restore legacy readiness. Legacy replies without a delivery review remain advisory only; no settlement is authorized.

## 1.4.0 — 2026-10-30

- Expose the hosted HOLD-only delivery review and accept unverified attestation references. No settlement is authorized.

## 1.3.0 — 2026-10-18

- Default to the custom Financial Guard and Escrow hostnames.
- Preserve current advisory action and evidence status/scope metadata without granting transaction or settlement authority.
- Accept an externally signed x402 v2 PAYMENT-SIGNATURE proof after inspecting PAYMENT-REQUIRED; retain the exact request and proof for explicit recovery and expose unverified PAYMENT-RESPONSE metadata.
- Keep legacy transfer-hash/EIP-191 recovery, mandatory human review, and refusal of proof substitution or mixed payment formats. No automatic signing, funding or retries; no funded settlement claim.

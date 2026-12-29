# Changelog

## Unreleased

- Normalize unverified positive AML and velocity status and scope claims from financial and escrow responses. Retain negative risk signals, conservative review and rejection, without granting authorization or settlement.

## 2.2.1 — 2026-12-23

- Fail closed to HOLD when a delivery review is present, even if conflicting legacy fields claim a ready payout. Malformed delivery reviews also cannot restore legacy readiness. Legacy replies without a delivery review remain advisory only; no settlement is authorized.

## 2.2.0 — 2026-10-30

- Expose the hosted HOLD-only delivery review and accept unverified attestation references. No settlement is authorized.

## 2.1.0 — 2026-10-18

- Default to the custom Financial Guard and Escrow hostnames.
- Preserve current advisory action and evidence status/scope metadata without granting transaction or settlement authority.
- Accept an externally signed x402 v2 PAYMENT-SIGNATURE proof after inspecting PAYMENT-REQUIRED; retain the exact request and proof for explicit recovery and expose unverified PAYMENT-RESPONSE metadata.
- Keep legacy transfer-hash/EIP-191 recovery, mandatory human review, and refusal of proof substitution or mixed payment formats. No automatic signing, funding or retries; no funded settlement claim.

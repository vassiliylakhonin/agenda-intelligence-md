// One public HTTP offer only. Discovery is static metadata, never a
// payment/admission instruction and never built from caller-provided evidence.
const RESOURCE = "https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification";

export const isOutputVerificationBazaarRequest = request =>
  request.method === "POST" && request.url === RESOURCE;

export function withOutputVerificationBazaar(request, required) {
  if (!isOutputVerificationBazaarRequest(request)) return required;
  return {
    ...required,
    resource: {
      ...required.resource,
      serviceName: "Agenda Output Verification",
      tags: ["evidence-review", "ai-output", "citations"],
    },
    extensions: {
      ...required.extensions,
      bazaar: {
        info: {
          input: {
            type: "http",
            method: "POST",
            bodyType: "json",
            body: {
              claims: [{
                claim_id: "c1",
                claim: "Fictional report says 120 participants.",
                support_level: "direct",
                evidence_ids: ["e1"],
                supporting_quotes: [{ evidence_id: "e1", quote: "120 participants" }],
              }],
              evidence: [{
                evidence_id: "e1",
                name: "Synthetic source excerpt",
                source_type: "official_document",
                content: "102 participants",
              }],
            },
          },
          output: {
            type: "json",
            format: "Representative fields from a synthetic quote-mismatch result; not the full response.",
            example: {
              verdict: "block_unsafe_claims",
              factual_verification_performed: false,
              human_review_required: true,
            },
          },
        },
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          properties: {
            input: {
              type: "object",
              properties: {
                type: { type: "string", const: "http" },
                method: { type: "string", enum: ["POST"] },
                bodyType: { type: "string", enum: ["json"] },
                body: { type: "object" },
              },
              required: ["type", "method", "bodyType", "body"],
              additionalProperties: false,
            },
            output: {
              type: "object",
              properties: {
                type: { type: "string", const: "json" },
                format: { type: "string" },
                example: { type: "object" },
              },
              required: ["type", "example"],
              additionalProperties: false,
            },
          },
          required: ["input", "output"],
          additionalProperties: false,
        },
      },
    },
  };
}

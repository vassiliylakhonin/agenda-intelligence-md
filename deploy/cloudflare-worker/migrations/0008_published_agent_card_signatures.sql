-- Stable public ES256 signatures, one per exact signed payload and public key.
-- This stores only public data. It does not participate in payment admission.
CREATE TABLE published_agent_card_signatures (
  digest TEXT PRIMARY KEY NOT NULL,
  signature TEXT NOT NULL
);

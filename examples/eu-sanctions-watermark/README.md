# EU legal-act / deployed snapshot watermark assurance (offline proof)

**Purpose:** independent evidence quality control for one expensive failure:
a client or agent receives a negative name-screening result from a dataset
whose source may predate a new legal measure. A newly generated compact file
can conceal an older upstream file. The assurance receipt identifies evidence
that is missing or divergent; it is not another sanctions database, legal
opinion, transaction authorization, or list-update engine.

## Observed real case (27 Dec 2026)

The exact canonical [CIS snapshot](https://sanctions-index.agendamcp.dpdns.org/sanctions-name-index-compact.json)
was retrieved publicly: 3,304,357 bytes, SHA-256
`73aabad08ad13988c55c056b2a0ce01824d435303fba1e7fe9604f2bae25a601`,
built 22 Dec 11:19:58 UTC, 91,719 names and four source labels. The source
metadata in compact v1 is only the authority and list label; there is no
EU-specific generation date, source hash or retrieval time embedded in those
exact bytes. The 72-hour snapshot freshness budget is exceeded. The existing
EU package hold was explicitly present. The observed read-only asset routing
check [52087000065](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/52087000065)
matched config/route/digest/schema but blocked on this freshness condition;
configuration validity does not establish legal-source coverage.

At 09:15:47 UTC Dec27 the declared [official EU consolidated XML endpoint](https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList/content)
was retrieved through its existing public source URL from `scripts/sanctions_name_index.py`.
The complete XML parsed successfully: 32,285,798 bytes, source `globalFileId`
267728, SHA-256
`017f85628642bc94cd036eb357071b28ac92e7974df2e2a49f086817ed7dd8f5`,
root `generationDate` **16 Dec 2026 17:36:34.526 +01:00**. This is a current
source observation, not necessarily the feed used to build the Dec22 compact
file. Its chronology predates the legal package. The last successful snapshot
publisher [51044122247](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/51044122247)
was on Dec22; [Dec26 publisher](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/51937430343)
blocked because the same EU source date predates the existing chronology gate.
These are independent signals; neither identifies a specific absent listing
nor proves the entire older file was wrong. Do not rely on negative results.

## Official Journal change signals: scope and evidence grade

The [Council's official 17 Dec package announcement](https://www.consilium.europa.eu/en/press/press-releases/2026/12/17/22nd-package-of-sanctions-eu-extends-sanctions-for-three-more-years-and-cuts-off-russia-s-financial-networks-revenue-streams-and-access-to-the-eu/)
links ten legal instruments. The dossier preserves their exact OJ references,
CELEX IDs and official links. Full OJ acts and annexes returned a verification
challenge or were unavailable during these ordinary unauthenticated requests.
A public Council register PDF (ST/15352/2026/INIT) supporting 2829 was truncated
on both attempts; partial bytes are not a valid legal-document hash. No names,
identifiers, annex rows, or additions/deletions were reconstructed from mirrors.

| Official signal | Evidence-based classification | Action |
|---|---|---|
| [32026R2829](https://eur-lex.europa.eu/legal-content/ES/ALL/?uri=CELEX%3A32026R2829) | Implements 269/2014; indexed EUR-Lex document metadata explicitly identifies Annex I, publication/effect day 17 Dec; [ELI](https://data.europa.eu/eli/reg_impl/2026/2829/oj) | Asset-freeze designation signal; actual row additions/deletions/revisions unverified. |
| [32026R2843](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202602843) | Implements Article 8a(1) of 765/2006 (Belarus) | Asset-freeze designation signal; annex rows unverified. |
| [32026R2828](https://eur-lex.europa.eu/legal-content/ES/ALL/?uri=CELEX%3A32026R2828) and [32026R2845](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202602845) | Amend underlying listing/restriction frameworks; indexed 2828 metadata provides [ELI](https://data.europa.eu/eli/reg/2026/2828/oj) | Framework/possible exception changes; not a new name list. |
| [32026R2846](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202602846) | Regulation 833/2014 economic restrictions, including sectoral, trade and financial measures | Distinct legal measure classes; not all part of consolidated financial sanctions asset-freeze names. |
| 32026D2827, 32026D2847, 32026D2842, 32026D2844, 32026D2848 | CFSP decisions in same package; companion and framework signals, one other unresolved | Avoid double counting paired decisions and regulations; inspect actual legal scope before classification. |
| [32026D2847R(01)](https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32026D2847R%2801%29#page=1) | OJ L 2026/91101, 23 Dec; [ELI](https://data.europa.eu/eli/dec/2026/2847/corrigendum/2026-12-23/oj); official extracted one-page correction to the transaction wind-down provision in Article 1(23) | A later correction, not a designation annex. PDF bytes unavailable for independent binary hash. |

Council summary figures are evidence of change, not reconciliation totals:
163 listings overall; six additional frozen banks and 12 shadow-fleet-related
asset-freeze signals; 74 vessels added and 11 deleted, which are not equivalent
asset-freeze name entries; 19 export-restricted entities in 833/2014 Annex IV;
transaction bans separate from asset freeze. The Council release reports 64
additional financial institutions while its [timeline](https://www.consilium.europa.eu/en/policies/sanctions-against-russia/timeline-sanctions-against-russia/)
reports 63. Record the discrepancy; do not select one or sum the categories.
**No official full annex row comparison, no verified missing/delisted names, no
coverage clearance.** A later feed generation date is necessary chronology
comfort only, not proof of implementation of every legal row or correction.
The active EU hold and existing four-source, canary, freshness and drift gates
remain unchanged. No source-list refresh, merge or production deployment.

## Run the offline prototype

From the repository root:

```sh
python3 -I -B -S scripts/eu_legal_watermark_receipt.py \
  examples/eu-sanctions-watermark/incident-2026-12-27.json
python3 -I -B -S tests/test_eu_legal_watermark_receipt.py
```

The [input dossier](incident-2026-12-27.json) contains observed metadata and
primary links only, not persons or legal-list data. The deterministic [receipt](receipt-2026-12-27.json)
records source/snapshot digests, exact input-file and canonical metadata hashes,
independent time comparisons (Europe/Brussels calendar day; same-day ordering
is unknown), evidence grade, distinct measure/direction signals, and unresolved
counts. `review_required`, `hold_clearance: false`, `screening_verdict: null`,
and `no_data_merge: true` are unconditional. Input hashes are observed
provenance; the offline receipt does not re-fetch or assert a new source hash.
This deliberately narrow v1 tests one observed compact schema lacking
source watermarks. A future tool must independently verify richer customer
provenance and authentic complete annex bytes before accepting it; this
prototype does not trust a caller's asserted embedded watermark or acte hash.
It is not integrated into the existing runtime or publisher, and adds no live CI workflow.

## King Slide: narrow customer value, not novelty claim

Existing services already monitor sanctions changes and downstream completeness:
[OpenSanctions](https://www.opensanctions.org/articles/2026-12-17-year-in-review/)
monitors the Official Journal, [SWIFT Sanctions List Monitor](https://www.swift.com/swift-resource/2331/download)
checks downstream list completeness, and [ComplyAdvantage](https://support.complyadvantage.com/articles/2494350573-sanctions-what-are-they-and-what-sanctions-intelligence-does-complyadvantage-offer)
reports rapid source updates. Freshness monitoring itself is not the defensible
advantage. The narrower potential value is an independent, reproducible
receipt for the **exact customer or deployed bytes** and their upstream-source
watermark compared with authoritative legal change signals. It makes the
missing evidence visible to a reviewer rather than selling false reassurance.
One failing example is established; buyer demand, integration needs and pricing
are not yet proven. Do not market the prototype as coverage certification or a
replacement for qualified compliance review.

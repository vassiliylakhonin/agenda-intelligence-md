# Portfolio analytics
Measurements are limited to approved pages on the Agenda root: `/work-with-vassiliy`, the teaching case `/research/copper-shipment-evidence`, `/research/mointy-kyzylzhar-railway`, `/research/ecmr-d25a-handoff`, and `/research/aktau-port-financing` via a deferred first-party script. It counts a visible browser page load and selected link activations, at most once per action per page instance. Neither the page nor its links depend on measurement. Counts are **observed browser events**, not people, complete traffic, attributable journeys, emails sent, or agent calls.

Use `?src=linkedin` or `?src=youtube` before any section fragment in links on those platforms. `utm_source=linkedin` and `utm_source=youtube` also work; an allowlisted `src` wins. Tags are for new links; they do not backfill old traffic. An untagged visit uses a known referring host if supplied by the browser, else `other` or `unknown`. Entry is the URL section on page load; it is not scroll depth. An internal jump to Contact is separate from a link that opens an email app. Check the actual mailbox separately for inquiries. Tags are self-reported and not proof of origin.

The endpoint accepts short, same-origin requests with three allowlisted labels. The event contains source, entry, action and version only: no visitor keys, raw URLs, IP field, cookies, session recording, email or request text. The script omits credentials and only sends origin as the request referrer. It respects GPC and DNT when available. Ordinary Cloudflare operational metadata and retention are separate.

## Counts
There is no public report endpoint. In Cloudflare Workers Logs filter for `event = agenda_portfolio_engagement` on `agenda-intelligence-a2a`; inspect counts by `source`, `entry`, `action`. Or run `node scripts/portfolio-analytics.js 24` in the Worker package with the existing read-only `AGENDA_OBSERVABILITY_TOKEN` and `CF_ACCOUNT_ID`. Query retention and sampling depend on the account; this reader requests at most 72 hours, in six-hour slices. If coverage is capped or sampled, do not treat counts as exact totals. Low counts do not prove ranking or demand; no historical clicks are backfilled. Do not copy raw logs to the analytics vault; any retained summary should contain aggregate category counts only.

The copper case uses `copper_case_view` for visible document views and `copper_download_click` for observed activations of its single dossier download link. The latter does not prove a file was saved. Its footer contact link opens the portfolio contact section. Neither a view nor a download is an inquiry, adoption, or a demand measure. The case is educational, not a real pilot.

The Mointy case uses `mointy_case_view` for a visible case load and `mointy_contact_click` for activation of the footer link to the portfolio contact section. Filter on `entry=mointy`; divide observed clicks by observed case views over the same period only when coverage is comparable and the denominator is nonzero. This is not a visitor-level funnel and does not prove anyone made contact. The separate `mointy_case` action still counts portfolio-to-case clicks, not case views. To measure a LinkedIn entry, share the case URL with `?src=linkedin`.


The eCMR page records `ecmr_case_view` and `ecmr_contact_click` (links to the scoped freight review on the portfolio). Aktau records `aktau_case_view` and `aktau_contact_click` (its email link). Both are actions from the case page, not sent inquiries. Compare each action with its own denominator and label the two different destinations; do not count clicks as identical intent.

## Contact funnel: eCMR, Aktau, copper

1. `{case}_case_view`: the case document is visible.
2. `{case}_contact_visible`: at least half of either matching contact link geometrically enters the viewport while the tab is visible. This is an opportunity to see the link, not proof it was read. If browser observation is unavailable, this step is not measured.
3. `{case}_contact_click`: a trusted activation of a contact link, including keyboard activation. This can be counted even if it happened before the visibility callback. Downloads and source links do not count.

All stages deduplicate independently per page instance, with no visitor key. Do not subtract the counts to label individual drop-offs. For a comparison, use complete Monday–Sunday Almaty weeks **after** verified rollout. Run `node scripts/portfolio-analytics.js --week YYYY-MM-DD` with that Monday. The output breaks down the three stages by case and source; low volume, incomplete retention, capped or sampled windows can make comparison inconclusive. Treat low observable visibility as a reason to check placement, and comparable exposure without clicks as a reason to test wording; do not infer customer interest from a few events.

For a manual production smoke test, use Safari or Chromium with `?owner_test=1` on each case. Verify the case view, scroll until at least half the contact link is in view, then activate it once (do not send an email). Ensure `event = agenda_portfolio_engagement_test` contains the three expected events and the normal report excludes them. The marker grants no access; never share marked links in campaigns.

The public review-packages section may record two fixed quote-link actions: `email_mcp_review`, `email_recurring_review`. Direct section entries use `packages`, `mcp_review`, or `recurring_review`. The existing donor-report email link remains uninstrumented. These are local link activations only, never email delivery, case requests, payments, or commitments.

The optional fixed source tag `?src=mcp_provider#contact` on the provider
resource is a public referral label, not a visitor ID or a verified MCP
origin. The canonical contact URL remains unchanged. The portfolio logs
`email_programme_mel`, `email_donor_review`, `email_sanctions_review` and
`email_bank_review` on trusted activations of the matching mail links, with
the same three bounded labels, privacy controls and no message content.
These clicks are intent signals only, not inquiries received.

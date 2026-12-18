# Sanctions Feed Assurance: synthetic replay

Run from the repository root (Python 3.9+, no install or network):

```sh
python3 examples/sanctions-feed-assurance/replay.py
```

| Fixture | Expected |
|---|---|
| Matching required scope, feed build, and screening receipt | `PASS_SYNTHETIC_FIXTURE_ONLY` |
| Missing required scope despite a matching receipt | `BLOCKED_REVIEW` |
| System receipt observes a different version | `BLOCKED_REVIEW` |
| No screening receipt available | `BLOCKED_REVIEW` |

A real evidence report should cite the official act and agreed scope, capture the feed's source-update timestamp and build digest, and obtain a screening receipt from a separately controlled observation. Here all records, including the fixed receipt hashes and the reference event time, are fabricated for the offline example. A digest correlates supplied records, not their origin or authenticity. No actual listings, customer records, screening or clearance.

[Observed CIS case and review scope](https://agendamcp.dpdns.org/work-with-vassiliy#sanctions-feed-assurance)

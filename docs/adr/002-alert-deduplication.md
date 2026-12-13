# ADR 002: Per-device alert state plus durable D1 claims

- Status: Accepted for personal MVP
- Date: 2026-12-13

## Context
Each push recipient may have a different threshold override. KV is useful for the latest feed and short-lived alert state, but KV is eventually consistent; webhook and safety-net cron can process the same run concurrently.

## Decision
- Keep the requested `alertState:{incidentId}` KV key (`below` or `alerted`, six-hour TTL) as an incident-level marker.
- Use `alertState:{incidentId}:{deviceId}` as the authoritative per-recipient transition state, also with a six-hour TTL.
- Create a unique D1 `alert_claims` row for each `(incidentId, deviceId)` before sending. The claim has a two-minute lease while pending and is marked sent after Expo accepts the ticket. Retain sent claims so a long-lived incident cannot alert again after the KV TTL expires.
- On a verified actor feed, retain absent incidents and their missing-run counters for two successful runs; on the third consecutive absence, remove the incident from the snapshot and delete its KV alert-state keys.
- Suppress only a first-seen incident already above threshold when its `reportedAt` is older than 30 minutes, then mark it alerted for that recipient. A previously seen `below` incident still alerts when it later crosses threshold, even if its original report timestamp is old.

## Consequences

- Different device thresholds are evaluated independently.
- D1's unique key prevents duplicate pushes when the webhook and cron race.
- The D1 claim ledger grows with each unique incident/device pair; it is intentionally retained to satisfy the never-alert-twice rule. A future multi-user product should define an explicit retention and identity policy.
- KV remains a cache/snapshot store, not the only source of deduplication truth.

# Worker-specific instructions

Read the repository root `AGENTS.md`, `.github/copilot-instructions.md`, `PROJECT.md`, `RUNBOOK.md`, and `KNOWN_LIMITATIONS.md` before changing the Worker.

- Runtime sources include permitted public RSS/GeoRSS (Arrive Alive), public HTML pages (including Live Roads Gauteng) and the verified CityRadar GeoJSON feed, collected by the Worker cron. Apify is an optional source through its existing webhook/schedule. Never add an MCP client.
- Do not enable direct Waze Live Map or i-TRAFFIC automated extraction without written permission or an authorised feed. Do not bypass access controls, robots restrictions or rate limits.
- Use Hono, TypeScript strict, Cloudflare KV and D1. Keep Wrangler configuration and binding names aligned with Worker code; run `wrangler types` after installing dependencies and changing bindings.
- Apify credentials and webhook secret are Worker secrets. Never log tokens, webhook secrets, push tokens or full secret-bearing URLs.
- Validate the webhook secret before parsing/processing. A verified webhook pipeline failure must preserve the last good snapshot, write `meta:lastError`, log structured redacted details and return HTTP 200 to avoid retry storms.
- All external HTTP requests need bounded AbortController timeouts and handled failures. Use Cloudflare bindings rather than Cloudflare REST APIs.
- Use UTC ISO 8601 timestamps. Maintain per-device thresholds, KV alert state with six-hour TTL, D1 durable idempotency claims, three-run absence expiry, and stale backfill suppression.
- Never alert twice for the same incident ID/device. Retain D1 claims; delete KV alert state after three consecutive missing runs.
- Run public-source collection on the one-minute cron. Keep the 15-minute Apify cron as an optional safety net; the actor's own two-minute schedule/webhook remains optional. In mock mode, never call Apify.
- Keep source-specific health, last-success timestamps, ETag/Last-Modified conditional requests and exponential backoff. Preserve last-good incidents when a source fails; preserve first-seen and update last-seen timestamps.
- Run unit tests and TypeScript checks. Also test the Worker in the Workers runtime before deployment; Node-only tests do not prove Cloudflare binding behavior.

# ADR 001: Apify webhook to Cloudflare Worker to Expo Push

- Status: Accepted for personal MVP
- Date: 2026-12-13

## Context
The user already operates an Apify actor that scrapes Waze-based South African accident data and an MCP wrapper for development-time querying. The MCP server is not a runtime dependency. The app needs a small, low-ops personal alert pipeline driven by Apify's existing schedule.

## Decision
Use this runtime flow:

```text
Apify schedule (2 min)
  -> ACTOR.RUN.SUCCEEDED webhook
  -> Cloudflare Worker + Hono
  -> defensive normalization + threshold/diff
  -> Expo Push Service
  -> Android app
```

The Worker stores the latest normalized feed and per-incident state in KV. D1 stores Expo device tokens, per-device threshold overrides, durable notification claims and Expo ticket receipt references. Expo Router handles notification deep links. MapLibre Native uses an inline OpenStreetMap raster style; no Google Maps API key is needed.

The optional 15-minute Worker cron fetches the last successful Apify dataset as a safety net. Apify's own two-minute schedule remains the primary trigger. Mock mode skips Apify and synthesizes Waze-shaped rows every two-minute time bucket.

## Consequences

- No always-on polling loop or MCP client is required in production.
- Webhook and cron overlap is protected by D1 unique claims because KV reads are eventually consistent.
- Expo Push Service keeps FCM/APNs request handling out of the Worker, but Android still needs FCM V1 project credentials and a matching `google-services.json` for a fresh EAS project.
- MapLibre requires a custom native build; Expo Go is not supported.
- Public device registration is acceptable only for this personal prototype and must be hardened before wider distribution.

# Oopsie Daisy Alerts — Product and Engineering Brief

## Product promise

A friendly heads-up for South African roads: a Johannesburg-focused Android app that collects permitted public traffic sources, classifies and deduplicates road incidents, and notifies its owner about new MAJOR and MINOR incidents. Apify/Waze remains optional. The daisy-and-warning-mark identity uses deep navy, warm white and golden yellow; keep the interface approachable without trivialising road safety.

## Runtime

```text
Public RSS / HTML / GeoJSON sources
  -> Cloudflare Worker cron (every minute)
  -> bounded fetch, parsing, source health/backoff
  -> normalization, severity and cross-source dedupe
Optional Apify actor webhook / 15-minute safety net
  -> same Worker pipeline
Cloudflare Worker / Hono
  -> Expo Push Service
  -> Android app
```

The Apify MCP wrapper is development-time only and must not be included in app or Worker runtime.

Current prototype sources: TrafficLiveNPC live page, Padvark Gauteng page, CityRadar verified hazards GeoJSON, Arrive Alive road-safety RSS and Live Roads Gauteng (which credits SANRAL/TomTom). RSS is filtered for Gauteng/Johannesburg terms. Direct Waze and i-TRAFFIC extraction remain disabled pending permission; Apify is optional.

## Stack

- Android app: Expo React Native + TypeScript strict + expo-router.
- Map: MapLibre Native + OpenStreetMap raster tiles.
- Device: foreground-only expo-location, expo-notifications, AsyncStorage.
- Backend: Cloudflare Workers + Hono + KV + D1.
- Distribution/testing: EAS preview APK.

## Features

- First-launch safety disclaimer and permission onboarding.
- Local tow-job attendance workflow: En route → Arrived → Job completed, or Not attended; optional notes and date/status-filtered local job history.
- Qualifying incident list, map and incident detail.
- Google Maps navigation and direct Call 112 action.
- Per-device confirmation threshold (1–20), push on/off, last successful fetch and local test notification.
- Public HTML/RSS/GeoJSON collectors, per-source health/backoff, ETag/Last-Modified conditional requests, first/last-seen timestamps, stale snapshot fallback, cross-source deduplication and one-minute scheduled collection.
- Optional Apify webhook, mock feed and 15-minute recovery poll.

## Non-goals

Radio/scanner interception, CCTV, emergency dispatch, crowdsourced reporting and fleet-driver mode.

## Safety and privacy invariants

- The app is not an emergency service or official road authority. Call 112 in an emergency. Never use while driving.
- `nThumbsUp` is a confirmation proxy, not a literal count of independent reports.
- Location permission is foreground-only; coordinates stay in AsyncStorage and are not sent to the Worker.
- Push tokens are device-linked data stored in D1 and must never be logged.
- Direct Waze Live Map and i-TRAFFIC extraction are disabled pending written permission or an authorised feed; the optional Apify/Waze integration remains subject to Waze terms.
- OSM raster tiles are prototype/low-volume only and require compliance with tile usage policy.
- Android push needs FCM V1 credentials in EAS and a matching `google-services.json`; MapLibre needs a custom native build, not Expo Go.

## Source of truth

`app/` and `worker/` contain the implementation. `RUNBOOK.md` is the operational guide; `KNOWN_LIMITATIONS.md` and `docs/THREAT_MODEL.md` record material risks. Repository-wide engineering governance remains in `AGENTS.md` and scoped instruction files.

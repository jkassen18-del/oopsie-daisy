# Oopsie Daisy Alerts — Lightweight Threat Model

- Status: Initial design review; implementation still needs independent code review.
- Date: 2026-12-13
- Scope: public RSS/HTML/GeoJSON collectors, optional Apify webhook, Worker API, KV/D1, Expo Push Service, Android client and foreground location.

## Data-flow summary

```text
Public RSS / HTML / GeoJSON publishers
  -- HTTPS GET (bounded timeout/body) --> Cloudflare Worker scheduled collector
  -- normalized incidents + source health --> KV
  -- Expo Push --> Android
Optional Apify actor webhook / API remains a separate upstream.
```



```text
Apify actor (third party)
  -- HTTPS webhook + shared secret --> Cloudflare Worker
  -- dataset API + APIFY_TOKEN -----> Apify API
Cloudflare Worker
  -- normalized incident snapshot --> KV
  -- device token / threshold ------> D1
  -- push payload ------------------> Expo Push Service --> FCM --> Android
Android app
  -- Expo token + threshold --------> Worker /devices
  -- incident list/detail ----------> Worker
  -- foreground GPS ----------------> AsyncStorage only (never sent to Worker)
```

## Assets and trust boundaries

| Asset | Classification | Storage / owner |
|---|---|---|
| `APIFY_TOKEN`, webhook secret | Secret | Worker secret store |
| Expo push tokens | Device-linked personal data | D1, Worker-owned |
| Per-device threshold and enabled state | Personal preference | D1 + AsyncStorage |
| Accident coordinates and incident IDs | Public/third-party-derived location data | KV + app memory |
| Source URLs, parser results and freshness | Public-source operational metadata | Worker + KV |
| Foreground device location | Personal location data | AsyncStorage only; not transmitted |
| Expo push ticket IDs | Operational metadata | D1 |

## Threats and controls

| ID | Threat | Risk | Current control | Residual risk / action |
|---|---|---:|---|---|
| T1 | Internet attacker forges Apify webhook and triggers arbitrary dataset fetches / pushes | High | Shared secret checked before payload parsing; SHA-256 fixed-length comparison; optional actor ID match | Secret rotation and Apify header configuration required. Consider Cloudflare rate limiting. |
| T2 | Attacker replays a valid webhook or webhook/cron race duplicates notifications | Medium | D1 unique per-incident/device claims; run snapshots in KV | Claim lease retry and partial failures need integration testing. |
| T3 | Attacker registers arbitrary Expo tokens or changes device settings through public endpoints | High | Expo token format and threshold range validation | No end-user authentication; endpoint is public. Add authenticated device registration and rate limits before wider release. |
| T4 | Push tokens leak through logs or repository | High | Tokens are not logged; D1 stores them; `.gitignore` excludes local secret files | Review Cloudflare log retention/access and add token deletion endpoint before wider use. |
| T5 | Apify dataset contains malformed or malicious values | Medium | Defensive type/range parsing; accident-only allow condition; no dynamic code evaluation | Add fixture coverage as actor's real item schema becomes known. |
| T6 | Upstream failure causes false “all clear” or data loss | High | Last good KV snapshot is retained; stale flag after five minutes; webhook failures recorded in `meta:lastError` | UI must keep stale warning visible; monitoring/alerting still needs setup. |
| T7 | First deploy replays old incidents and causes alert storm | Medium | Only first-seen incidents already above threshold and older than 30 minutes are marked alerted without push | Actor timestamp semantics should be verified against real data. |
| T8 | Location data is collected or transmitted beyond user expectation | High | Foreground permission only; coordinates stored locally; no Worker location API | Verify no crash/log/analytics path exports location; add privacy notice. |
| T9 | Incorrect Waze-derived information leads to unsafe decisions | High | Disclaimer, Call 112 action, source ID, stale marker | Not verified emergency data; Waze terms and source reliability require review. |
| T10 | Push receipt is not checked and invalid tokens continue receiving attempts | Medium | D1 receipt table and 15-minute receipt polling; delete `DeviceNotRegistered` tokens | Expo receipts can take time; Expo/FCM/APNs have no delivery SLA. |

| T11 | Public source changes markup, serves oversized content or times out | Medium | HTTPS-only requests, 8-second timeout, 1.5 MB body limit, ETag/Last-Modified conditional requests, per-source backoff and health status | Parser fixtures cannot guarantee future publisher markup; review source terms and monitor zero-item responses. |
| T12 | Incorrect heuristic labels a minor incident as MAJOR or a hazard as an accident | High | Conservative keyword classifier, separate event types, UNKNOWN fallback and visible source reason | Compare against labelled real-world samples before production; never infer casualties. |

## Required follow-up before public distribution

1. Add authenticated device registration, a device deletion endpoint and rate limiting.
2. Complete POPIA assessment, privacy notice, retention and access controls for push tokens.
3. Confirm Waze scraping rights and the legal basis for continued use.
4. Configure and verify Expo/FCM credentials; test cold-start, background and foreground push on a physical Android device.
5. Run independent secure-code review and Worker integration tests in a local Cloudflare runtime.

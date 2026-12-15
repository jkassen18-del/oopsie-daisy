# Oopsie Daisy Alerts — Runbook

## Prerequisites

- Node.js 22.13+ (Expo SDK 58 baseline), npm, and an EAS account.
- Cloudflare account with Workers, KV and D1 access.
- Optional existing Apify actor and its two-minute schedule/webhook configuration (not required for public-source collection).
- An Android physical device for push testing. MapLibre is native code and does not run in Expo Go.

## Local development

### 1. Worker mock mode

Create the local D1 schema and start the Worker from the `worker/` directory:

```bash
cd worker
npm install
npx wrangler d1 migrations apply oopsie-daisy-alerts --local
npx wrangler types
npx wrangler dev
```

`wrangler.toml` defaults `MOCK_MODE = "false"` so the deployed Worker serves public-source incidents. For a local fixture-only demo, add `MOCK_MODE=true` to `worker/.dev.vars`; mock data contains 12 deterministic South African records and varies on a two-minute time bucket.

For a manual health check:

```bash
curl http://localhost:8787/health
curl http://localhost:8787/incidents?includeBelow=1
```

`includeBelow=1` is available only in mock mode. In Android emulator development, the app's default API URL is `http://10.0.2.2:8787`; set `EXPO_PUBLIC_API_BASE` to your reachable Worker URL or LAN address when needed.

### 2. Expo app

```bash
cd app
npm install
npx expo install --fix
npx expo-doctor
npx expo start
```

Expo CLI starts Metro, but the native MapLibre module requires a custom development build. Do not use Expo Go for this app. Build/install a development client or use the EAS preview APK. For a physical device, set `EXPO_PUBLIC_API_BASE` to the reachable Worker URL before starting Metro/building.

## Cloudflare resource setup

Create the KV namespace and D1 database in the intended account. Example commands from `worker/`:

```bash
npx wrangler kv namespace create INCIDENTS
npx wrangler kv namespace create INCIDENTS --preview
npx wrangler d1 create oopsie-daisy-alerts
```

Copy the returned IDs into `worker/wrangler.toml` (`id`, `preview_id`, and `database_id`). Keep the database name `oopsie-daisy-alerts` consistent with the D1 migration command. Apply the migration remotely:

```bash
npx wrangler d1 migrations apply oopsie-daisy-alerts --remote
```

The `wrangler.toml` contains local-development binding identifiers; replace them with the actual IDs before deployment. Never commit API tokens or webhook secrets.

## Public-source collection

The Worker polls six public sources every minute by default:

- LiveTrafficNPC public live page — https://trafficlive.co.za/live/
- Padvark Gauteng public traffic page — https://padvark.co.za/traffic/gauteng
- CityRadar verified road-hazards GeoJSON — https://pzdztwjcxortmzsvnoxu.supabase.co/functions/v1/public-road-hazards?verified=true (retain attribution)
- SABC South Africa RSS — https://www.sabcnews.com/sabcnews/category/south-africa/feed/ (filtered for Gauteng incident terms)
- Arrive Alive road-safety RSS — https://www.arrivealive.co.za/rss/rsswritedynamic.aspx (filtered for Gauteng incident terms)
- eNCA RSS — https://www.enca.com/rss (filtered for Gauteng incident terms)

The adapters use HTTPS-only requests, an 8-second timeout, a 1.5 MB response limit, per-source health, ETag/Last-Modified conditional requests and exponential backoff. Incidents retain first-seen and last-seen timestamps. Text-only reports remain in the incident feed without invented coordinates; only incidents with real coordinates appear as map markers. The /sources endpoint returns source health and freshness. Set PUBLIC_SOURCES_ENABLED=false to disable public collection. The default is enabled. MOCK_MODE defaults to false so a deployed Worker serves real source incidents. For a local fixture-only demo, add MOCK_MODE=true to worker/.dev.vars; do not commit that file.

Tow attendance is local to the phone: open an incident, mark En route, then Arrived and Job completed; use Not attended when the job does not proceed. Optional notes and date/status filters are available in the Jobs tab. This prototype does not sync jobs between devices.

The public pages and feed are experimental sources, not official emergency dispatch. Check each publisher's current terms and robots/access policy before production use. Direct Waze Live Map and i-TRAFFIC automated extraction are not enabled; use written permission or an authorised feed. CityRadar hazards are not accidents.

The scheduled Worker runs once per minute. The Android app refreshes every 30 seconds while foregrounded; Android background execution is best-effort and cannot guarantee that cadence.

## Apify wiring

1. Open the existing accident actor in Apify Console.
2. Create a Schedule with a two-minute interval (`*/2 * * * *`). Confirm the actor's input and output dataset are correct.
3. Add a webhook for `ACTOR.RUN.SUCCEEDED` pointing to:

   `https://<your-worker-subdomain>.workers.dev/webhooks/apify`

4. Configure the webhook request header `X-Apify-Webhook-Secret` to the same secret stored in Cloudflare. Prefer a header over a query string so the secret is not exposed in URL logs.
5. Set Worker secrets:

```bash
cd worker
npx wrangler secret put APIFY_TOKEN
npx wrangler secret put APIFY_WEBHOOK_SECRET
```

6. Set the actor ID and runtime variables in Wrangler/dashboard configuration (do not put the token in `[vars]`):

```toml
[vars]
APIFY_ACTOR_ID = "<your-existing-actor-id>"
DEFAULT_REPORT_THRESHOLD = "5"
MOCK_MODE = "false"
```

7. Deploy the Worker:

```bash
npx wrangler deploy
```

The Worker validates the webhook secret, resolves `actorRunId` and `resource.defaultDatasetId`, downloads the dataset, normalizes records and applies the alert pipeline. Failures are stored in `meta:lastError` and acknowledged with HTTP 200 to avoid webhook retry storms; invalid webhook secrets still receive 401.

The optional 15-minute safety-net poll pulls the last successful actor dataset. Public sources are collected separately once per minute. Webhook and cron overlap is protected by durable D1 per-incident/per-device claims in addition to KV alert state.

## Configure the app API

Set the public API base URL before bundling:

```bash
cd app
EXPO_PUBLIC_API_BASE=https://<your-worker-subdomain>.workers.dev npx expo start
```

For EAS builds, configure the same variable in the EAS project environment or `.env` build environment. `EXPO_PUBLIC_API_BASE` is public configuration, not a secret. The Apify token and webhook secret must never be added to the app.

## Build and install a standalone Android APK with GitHub Actions

For a phone-installable build that does not need Metro:

1. In GitHub, open **Actions** and run **Android APK (standalone release)** (or open its run from the pull request).
2. Wait for the **Build standalone Android release APK** job to pass. The workflow runs app typecheck, Expo Doctor, Android JS export, clean Expo prebuild and Gradle `:app:assembleRelease`.
3. The workflow inspects the APK and fails if `assets/index.android.bundle` is missing. This prevents publishing a debug/Metro-dependent artifact as a standalone build.
4. Download the `oopsie-daisy-alerts-android-standalone-release-apk` artifact, extract it, and install `app-release.apk` on the Android device.

The workflow uses GitHub-hosted runners, JDK 17 and Node 22; it does not require EAS credentials or a local Android SDK. The generated release APK is for direct internal testing, not Google Play publication.

Set the GitHub repository variable `EXPO_PUBLIC_API_BASE` to the deployed Worker HTTPS URL so the physical-device build can reach the API. If it is unset, the workflow warns and the app uses its Android-emulator development fallback (`10.0.2.2:8787`), which will not reach a Worker from a physical phone. This variable is public app configuration, not a secret.

The separate **Android APK (debug - Metro required)** workflow is only for development and needs Metro reachable on the device's network. Do not use its artifact for standalone installation.

## Build a test APK with EAS

```bash
cd app
eas login
eas build:configure
eas build -p android --profile preview
```

The `preview` profile uses `android.buildType = "apk"` for direct installation. `eas build:configure` / `eas init` links the app to an EAS project; its project ID is then used by Expo Push token registration. Expo's free tier may place builds in a queue and has usage limits. Remote push requires an EAS native build installed on a physical Android device; Expo Go is not suitable for this MapLibre native app and is not a valid remote-push test target for this setup.

**Android push credential caveat:** the app uses Expo Notifications and Expo Push Service (no Firebase client SDK or Firebase messaging code), but Expo's Android delivery transport is FCM. A fresh Android EAS project still needs FCM V1 credentials configured in EAS, and Android registration normally needs the matching `google-services.json` in the native build. This is a platform credential requirement, not an app-side Firebase integration. Configure it with `eas credentials` / the Expo project credentials UI before expecting remote Android push to work. Also download the matching `google-services.json`, place it at `app/google-services.json`, and add `"googleServicesFile": "./google-services.json"` inside `expo.android` in `app.json`. Keep the service-account private-key JSON out of Git; `google-services.json` contains public client identifiers but must match the FCM project used by EAS.

## Tune the threshold

Start at the default of 5. Observe real actor dataset `nThumbsUp` values over several days and compare them with the incidents you actually want to see. `nThumbsUp` is a proxy for community confirmation, not a literal number of independent accident reports. Use Settings to select 1–20; choosing the server default clears the device override. Change `DEFAULT_REPORT_THRESHOLD` on the Worker only after reviewing the observed distribution and false-positive rate.

## Operational checks

- `GET /health` shows `mockMode`, default threshold and last successful run time.
- `GET /incidents` serves the last good snapshot and marks it `stale: true` when older than five minutes.
- Inspect structured Worker logs and KV key `meta:lastError` after a failed webhook or cron.
- Expo push tickets are saved in D1 and receipts are checked on the 15-minute cron. `DeviceNotRegistered` receipts remove the token.
- Do not interpret an empty feed as proof that roads are clear.

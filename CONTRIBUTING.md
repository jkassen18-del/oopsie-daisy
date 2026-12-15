# Contributing to Oopsie Daisy Alerts

Thanks for helping make Oopsie Daisy a more useful road-awareness tool. Changes must preserve the app's safety, privacy and reliability boundaries.

## Product boundaries

- This is an informational accident-alert app, not emergency dispatch or an official traffic feed. Keep the Call 112 path and visible emergency disclaimer.
- No radio/scanner interception, CCTV, emergency dispatch, crowdsourced reports or fleet-driver mode.
- Location permission must remain foreground-only. Map-centre coordinates stay on-device and must not be sent to the Worker.
- Never log or commit Expo push tokens, Apify credentials, webhook secrets or personal information.
- `nThumbsUp` is a confirmation proxy, not independent witness count. Do not describe it as verified reports.
- Preserve the public-source collectors -> Cloudflare Worker -> Expo Push -> Android runtime. Apify remains optional; its MCP wrapper is development-only.
- Direct Waze and i-TRAFFIC extraction is disabled pending written permission or an authorised feed. Keep public sources separate by type and retain provenance.

## Development workflow

1. Read `AGENTS.md`, `CLAUDE.md`, `PROJECT.md`, `SKILLS.md`, the relevant `app/AGENTS.md` or `worker/AGENTS.md`, and the relevant ADRs.
2. Check existing issues and pull requests. For substantial work, record scope and acceptance criteria in Linear before implementation.
3. Create a branch from current `main` using `feature/`, `fix/`, `docs/` or `chore/` plus a short description.
4. Make a focused change and add regression tests for behaviour changes.
5. Run the relevant package tests, TypeScript checks, Expo doctor/config validation or Wrangler checks. Distinguish checks that were not run from checks that passed.
6. Open a pull request with user impact, safety/privacy implications, screenshots for UI changes, and exact test/build evidence.
7. Request independent review. The implementer must not approve their own work.

## App commands

```bash
cd app
npm install
npx expo install --fix
npx tsc --noEmit
npx expo-doctor
npx expo export --platform android
npx eas-cli build --platform android --profile preview
```

MapLibre requires a custom native build; Expo Go is not supported. Remote Android push additionally requires EAS FCM V1 credentials and a matching `google-services.json`.

## Worker commands

```bash
cd worker
npm install
npm test
npm run typecheck
npm run build
```

Use scripts actually present in the package manifest; if a command is unavailable, report that rather than inventing a successful result.

## Commits and pull requests

Use Conventional Commits, for example `feat(alerts): add incident age filter`. Keep PRs reviewable, document configuration or migration changes, and never weaken a failing security check to obtain a green build.

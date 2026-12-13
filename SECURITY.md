# Oopsie Daisy Alerts Security Policy

## Supported versions

Security fixes target the latest `main` branch and the latest published application release. This project is currently an MVP; older builds may not receive fixes. Update this policy when a supported release policy is established.

## Report a vulnerability privately

Do not disclose exploitable vulnerabilities in public issues, pull requests or discussions. Use GitHub's **Report a vulnerability** / private vulnerability reporting feature if enabled. If it is unavailable, contact the repository owner through an approved private channel.

Include the affected component (`app`, `worker`, build pipeline or configuration), impact, affected commit/version and a safe reproduction. Do not include real user data, raw Expo push tokens, access tokens, Apify credentials, webhook secrets or private keys.

## Security-critical data flows

- Apify webhook requests must be authenticated with `APIFY_WEBHOOK_SECRET`.
- `APIFY_TOKEN` belongs only in Cloudflare Worker secrets, never in the app or repository.
- Expo push tokens are device-linked data stored in D1; never log them.
- Foreground location remains local to the device and is not transmitted to the Worker.
- Treat Waze/Apify payloads and incident descriptions as untrusted external input.
- Keep Worker bindings and credentials least-privileged; use protected EAS credentials for Android push.

## Scope and response

Only test systems and accounts you own or are explicitly authorised to assess. Do not disrupt the live feed, send test notifications to other people's devices, access another user's data or perform destructive testing. Maintainers should acknowledge reports, assess severity, coordinate remediation and communicate release information where practical.

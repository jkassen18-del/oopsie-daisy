## Oopsie Daisy change

### Summary

<!-- What changed in the Android app, alert pipeline or project documentation? -->

### User impact

<!-- What will the owner see or experience? Include before/after screenshots for UI changes. -->

### Type

- [ ] Android UI / branding
- [ ] Incident feed / map / detail
- [ ] Notifications / thresholding
- [ ] Cloudflare Worker / Apify integration
- [ ] Security / privacy
- [ ] Documentation / templates
- [ ] Build / CI / dependencies

### Verification evidence

- [ ] Focused tests added/updated and passed
- [ ] TypeScript checks passed
- [ ] Expo config / Expo Doctor checked (app changes)
- [ ] Android export or native APK build checked (where applicable)
- [ ] Worker tests/typecheck/build checked (Worker changes)
- [ ] Manual testing described accurately

**Commands and actual results:**

<!-- Distinguish passed, failed, blocked and not run. A Metro export is not an APK. -->

### Safety and privacy

- [ ] Emergency disclaimer and Call 112 path remain intact
- [ ] No new background location collection or transmission of device location
- [ ] No secrets, raw push tokens or personal data added/logged
- [ ] False positives, stale data and notification behaviour considered
- [ ] `nThumbsUp` remains described as a confirmation proxy

### Deployment / rollback

<!-- EAS credentials, Worker secrets/bindings, migrations, rollback and external dependencies. -->

### Review

- [ ] I inspected the complete diff
- [ ] Documentation updated
- [ ] Independent reviewer requested; implementer has not self-approved

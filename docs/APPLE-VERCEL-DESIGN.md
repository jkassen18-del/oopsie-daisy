# Oopsie Daisy mobile design direction

## Decision

Use an **Apple × Vercel-inspired** mobile interface, grounded in the existing Oopsie Daisy brand. This is a design-language reference, not a rebrand or an endorsement by Apple or Vercel.

## Reference sources

- Enterprise Design Systems — Apple: https://github.com/jkassen18-del/enterprise-design-systems/tree/main/Apple
- Enterprise Design Systems — Vercel: https://github.com/jkassen18-del/enterprise-design-systems/tree/main/Vercel
- Shared reference policy: inspect the selected system's index, tokens, typography, components and examples; translate useful principles rather than copying an implementation.

The source systems are HTML/CSS reference implementations. The Android application is Expo React Native. Do not import their stylesheets or copy DOM-specific patterns.

## Product identity

The Oopsie Daisy brand remains authoritative:

| Token | Value | Purpose |
|---|---|---|
| Daisy navy | `#14264B` | Primary text, key actions |
| Golden yellow | `#FFB512` | Brand accent and restrained alert emphasis |
| Warm white | `#FFFDF7` | App canvas |
| Pale gold | `#FFF2C6` | Gentle emphasis |
| Slate | `#66718A` | Supporting text |
| Warning red | `#B23A35` | High-severity incidents only |

The supplied logo at `app/assets/logo.png` must remain undistorted.

## Experience principles

### Apple influence
- Use the platform's system font stack and a clear, restrained type hierarchy.
- Prefer native controls, platform navigation conventions and familiar interaction states.
- Group related settings and information into calm, readable sections.
- Use motion only when it clarifies state or navigation; respect reduced-motion preferences.
- Keep touch targets generous and support accessible labels and dynamic text.

### Vercel influence
- Use typography and spacing to establish hierarchy instead of decorative cards.
- Use subtle separators and borders rather than heavy shadows or nested containers.
- Keep surfaces quiet and neutral; reserve strong color for meaningful actions and incident states.
- Present operational information precisely: count, confirmation threshold, freshness and severity.
- Make loading, stale, empty and error states deliberate and consistent.

### Oopsie Daisy expression
- Friendly and reassuring without trivialising accidents.
- Prioritise incident location, confirmation proxy, freshness and next action.
- Make safety language clear and persistent where relevant.
- Do not present `nThumbsUp` as verified independent witnesses.
- Do not suggest that alerts are official or guaranteed.

## Native implementation

- Token source: `app/src/theme.ts`.
- Screen-level consumers should use semantic `color`, `space`, `radius` and `type` tokens.
- Shared components should live under `app/src/components/`.
- Do not add a styling framework or design dependency for this visual refresh.
- Do not introduce dark mode unless a complete accessible theme and user/system selection behaviour are designed and tested.

## Non-negotiable product invariants

- Keep the first-launch disclaimer and Call 112 action.
- Keep foreground-only location; map-centre coordinates remain on-device.
- Never send device coordinates to the Worker.
- Never log push tokens or secrets.
- Preserve MapLibre, API response contracts, threshold overrides, push controls and notification deep links.
- Never imply that the application is an emergency service or official road authority.

## Review checklist

- [ ] The Oopsie Daisy logo and palette remain intact.
- [ ] Screens use semantic tokens rather than new one-off color values.
- [ ] Loading, stale, empty and error states remain visible and understandable.
- [ ] Interactive controls have accessible labels and adequate touch targets.
- [ ] Text remains readable at narrow device widths and larger font settings.
- [ ] MapLibre and incident actions still work.
- [ ] Call 112 and emergency disclaimers remain present.
- [ ] No new dependency was added without approval.
- [ ] Typecheck, Expo Doctor, Android export/build and physical-device checks are reported separately.

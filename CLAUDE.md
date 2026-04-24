# CLAUDE.md

## Project

ResQMe — React Native (Expo) emergency response app. SOS broadcast, fall detection, live map, Digital Medical ID. Backend: Convex. Location: Google Maps API. Case study: UTHM campus.

## Commands

```bash
npx expo start          # dev server
npx expo start --android|--ios|--web
npm run lint
```

No test runner. `npm run reset-project` resets scaffold.

## Architecture

- **Routing**: Expo Router file-based. `app/_layout.tsx` (root stack) → `app/(tabs)/_layout.tsx` (tab nav). Add screens as files + `<Tabs.Screen>` entries.
- **Theming**: `constants/theme.ts` (Colors/Fonts). Use `components/themed-text.tsx` + `components/themed-view.tsx` for all themed UI.
- **Path alias**: `@/` = repo root. Use for all internal imports.
- **Platform splits**: `.ios.tsx` over `.tsx` on iOS, `.web.ts` over `.ts` on web.
- **Config**: portrait-only, `newArchEnabled: true`, TS strict mode.

## Rules

- Ask before assuming. Surface tradeoffs.
- Min code. No speculative features/abstractions.
- Touch only what the task requires. Match existing style.
- Remove only orphans YOUR changes created.

<!-- convex-ai-start -->

Backend is [Convex](https://convex.dev). **Always read `convex/_generated/ai/guidelines.md` first** before writing Convex code.

<!-- convex-ai-end -->

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ResQMe is a community-driven emergency response mobile app built with React Native (Expo). It broadcasts SOS alerts to nearby registered bystanders, includes automated fall detection via device accelerometer, live map tracking to guide responders, a Digital Medical ID, and expert-validated first aid guidelines. The primary case study environment is the UTHM campus.

Planned backend: Convex (real-time database + auth). Location: Google Maps API + LBS. Sensors: device accelerometer for fall detection.

## Commands

```bash
npx expo start          # Start dev server (scan QR with Expo Go)
npx expo start --android
npx expo start --ios
npx expo start --web
npm run lint            # ESLint via expo lint
```

There is no test runner configured yet. `npm run reset-project` resets the project scaffold via `scripts/reset-project.js`.

## Architecture

### Routing (Expo Router — file-based)

- `app/_layout.tsx` — Root Stack navigator; wraps the app in `@react-navigation/native` `ThemeProvider` (auto light/dark). The anchor route is `(tabs)`.
- `app/(tabs)/_layout.tsx` — Bottom tab navigator. New screens go here as new files; register them as `<Tabs.Screen>` entries.
- `app/modal.tsx` — Example modal pushed from the root stack.

### Theming

- `constants/theme.ts` exports `Colors` (light/dark palettes) and `Fonts` (platform-specific font stacks).
- `hooks/use-color-scheme.ts` / `hooks/use-color-scheme.web.ts` — platform-split hook for reading the active color scheme.
- `hooks/use-theme-color.ts` — resolves a color name from `Colors` for the active theme; accepts optional per-instance light/dark overrides.
- `components/themed-text.tsx` and `components/themed-view.tsx` consume `useThemeColor`. Always use these (or the same pattern) for new themed UI.

### Platform-split files

Expo resolves `.ios.tsx` before `.tsx` on iOS and `.web.ts` before `.ts` on web. Used in:
- `components/ui/icon-symbol.ios.tsx` (SF Symbols on iOS) vs `icon-symbol.tsx` (cross-platform fallback)
- `hooks/use-color-scheme.web.ts` vs `use-color-scheme.ts`

### Path alias

`@/` resolves to the repo root (`tsconfig.json` paths). Use `@/components/...`, `@/hooks/...`, `@/constants/...` for all internal imports.

### Key config

- `app.json`: portrait-only, new architecture enabled (`newArchEnabled: true`), typed routes and React Compiler experiments enabled.
- `eslint.config.js`: flat config extending `eslint-config-expo`.
- TypeScript strict mode is on.

## Behavioral Guidelines

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it — don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

<!-- convex-ai-start -->
This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read `convex/_generated/ai/guidelines.md` first** for important guidelines on how to correctly use Convex APIs and patterns. The file contains rules that override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running `npx convex ai-files install`.
<!-- convex-ai-end -->

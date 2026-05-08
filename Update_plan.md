# GoFit — Update Process

## How to use this file

1. Send a list of bugs, fixes, or features you want done
2. I classify each item into a tier (see below)
3. I create `Update_vX.Y.Z.md` with the full implementation plan
4. Version bump: patch (1.0.1) for fixes, minor (1.1.0) for features

---

## Tier Classification

### Tier 1 — Local dev (seconds, no APK rebuild)

Changes that only touch `.ts/.tsx` files under `src/`. Fast Refresh applies instantly.

Examples: layout fix, logic bug, store refactor, new screen using existing native
modules, i18n string change, Firebase query tweak, navigation config change.

### Tier 2 — EAS Update / OTA (minutes, no reinstall)

Same scope as Tier 1, but shipped to installed APKs without redistribution.

```bash
eas update --branch preview --message "fix: <description>"
```

Limitation: only works for JS-only changes. The installed APK must already have
`expo-updates` enabled (set up in Session 13).

### Tier 3 — New EAS Build (5-20 min, full native rebuild)

Required when the change touches native code or build config.

```bash
eas build -p android --profile preview
```

Triggers: new plugin in `app.config.ts`, npm package with native module,
`android.package` change, Expo SDK upgrade, `runtimeVersion` change,
`newArchEnabled`/`hermesEnabled` toggle.

### No APK needed

- Firestore rules: `firebase deploy --only firestore:rules`
- Cloud Functions: `firebase deploy --only functions`

---

## Quick classification rule

```
Only src/**/*.ts(x) changed?          → Tier 1/2
Added/removed app.config.ts plugin?   → Tier 3
New npm package with native module?   → Tier 3
Changed android config or manifest?   → Tier 3
Changed firestore.rules or functions? → firebase deploy (no APK)
```

---

## Workflow for each update cycle

1. **Intake** — receive issue list from user
2. **Classify** — assign each item a tier
3. **Group** — batch Tier 1/2 items together; Tier 3 items separately
4. **Plan** — create `Update_vX.Y.Z.md` with:
   - Version number and date
   - Grouped items by tier with implementation steps
   - TDD plan (failing test → fix → green)
   - Verification checklist
   - Build/deploy commands at the end
5. **Execute** — work through the plan, Tier 1/2 first, Tier 3 last
6. **Ship** — `eas update` for JS fixes, `eas build` if Tier 3 items exist

---

## Output file template (`Update_vX.Y.Z.md`)

```markdown
# Update vX.Y.Z — YYYY-MM-DD

## Changes

### Tier 1/2 (JS-only)

- [ ] Fix: <description> — `src/path/to/file.ts`
- [ ] Fix: <description> — `src/path/to/file.ts`

### Tier 3 (native rebuild)

- [ ] Feature: <description> — requires <package/plugin>

### Firebase deploy

- [ ] Rule change: <description>

## Implementation

### 1. <First fix>

**Test:** <what the failing test asserts>
**Fix:** <what code changes>
**Files:** `src/...`

### 2. <Second fix>

...

## Verification

- [ ] `npm test -- --runInBand` green
- [ ] `npx tsc --noEmit` clean
- [ ] Manual smoke on affected flows
- [ ] `eas update --branch preview` (if Tier 1/2)
- [ ] `eas build -p android --profile preview` (if Tier 3)

## Deploy

<exact commands to run>
```

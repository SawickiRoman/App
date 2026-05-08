# OpenFoodFacts Non-Food Filter — Plan

## Context

GoFit (React Native / Expo) uses OpenFoodFacts (OFF) as the backend for food search, barcode lookup, and nutrition data. Users have reported that OFF search results include **cosmetics** (and occasionally pet food, household products, medicines) because OFF's database is a general product database; only part of it is food. Today the app displays these items next to real foods, degrading search quality and risking nonsense entries if a user taps one and completes nutrition manually.

**Goal**: add a multi-layer filter that (a) suppresses non-food items at search time, (b) warns before logging a non-food via barcode, and (c) does not regress existing food entries or foods with incomplete macros (they should still appear with the current "Nutrition info unavailable" affordance).

**Non-goals**: changing already-persisted `UserMealEntry` records, redesigning the search UI, or introducing a second food database.

---

## Current state (confirmed)

- **Service**: [src/services/openFoodFacts.ts](src/services/openFoodFacts.ts) — three endpoint families: Search-a-licious (`search.openfoodfacts.org/search`), legacy world API (`world.openfoodfacts.org/cgi/search.pl`), locale mirrors (`ru.` / `he.`), plus product-detail (`/api/v2/product/{id}.json`) and barcode (`/api/v0/product/{barcode}.json`).
- **Normalization**: `normalizeOpenFoodFactsProduct` at [openFoodFacts.ts:172](src/services/openFoodFacts.ts:172) extracts only `code`, names, brand, image, `nutriments`. The only current filter is `isSelectable = nutritionPer100g !== null` — non-selectable items are still shown with red "Nutrition info unavailable" copy.
- **Fields NOT currently extracted** (available from OFF but ignored): `categories_tags`, `food_groups_tags`, `product_type`, `pnns_groups_1/2`, `states_tags`.
- **Consumers**: [SearchFoodScreen.tsx:103](src/screens/meal/SearchFoodScreen.tsx:103), [FoodDetailScreen.tsx:146](src/screens/meal/FoodDetailScreen.tsx:146), [BarcodeScanScreen.tsx:44](src/screens/meal/BarcodeScanScreen.tsx:44).
- **Tests**: [src/services/**tests**/openFoodFacts.test.ts](src/services/__tests__/openFoodFacts.test.ts) — Jest + mocked `fetch`.
- **i18n**: [src/i18n/en.json](src/i18n/en.json) — has `missingNutrition`, no "not food" messaging.

---

## Strategy: five-layer filter

### Layer 1 — Server-side query filtering (reduce noise at the API)

**Search-a-licious** accepts Lucene-style operators inside `q`. Prepend to every search:

```
+product_type:food  -categories_tags:"en:cosmetics"  -categories_tags:"en:pet-foods"  -categories_tags:"en:non-food-products"
```

`product_type` is OFF's unified field with values `food | petfood | beauty | product`. This is the cleanest single filter; the `-categories_tags` clauses are defense-in-depth for products still being migrated.

**Legacy `cgi/search.pl`** does not reliably honor `product_type`. Use its `tagtype_N` / `tag_contains_N` / `tag_N` tuples to exclude categories:

```
tagtype_0=categories&tag_contains_0=does_not_contain&tag_0=cosmetics
tagtype_1=categories&tag_contains_1=does_not_contain&tag_1=pet-foods
tagtype_2=categories&tag_contains_2=does_not_contain&tag_2=non-food-products
```

**Locale mirrors (ru / he)**: apply the same `cgi/search.pl` params. Mirrors inherit the global schema — `categories_tags` are always stored in the `en:` namespace — but the tag coverage on mirrors is thinner, so server filtering alone is insufficient. Always also apply Layer 2.

### Layer 2 — Client-side category classifier

Add a new module [src/services/openFoodFactsClassifier.ts](src/services/openFoodFactsClassifier.ts) (new file) with the blocklists and a pure `classifyProduct()` function. This is the source of truth; Layer 1 is an optimization.

**Hard non-food blocklist** (grouped by reason so we can tell the user _why_):

- `cosmetic` → `en:cosmetics`, `en:hygiene-products`, `en:beauty`, `en:skin-care`, `en:hair-care`, `en:body-care`, `en:makeup`, `en:perfumes`, `en:deodorants`, `en:soaps`, `en:toothpastes`, `en:shampoos`
- `pet_food` → `en:pet-foods`, `en:cat-food`, `en:dog-food`, `en:pet-supplies`, `en:animal-feed`
- `household` → `en:non-food-products`, `en:household`, `en:cleaning-products`, `en:detergents`
- `medical` → `en:medicines`, `en:medical-devices`

Also: `product_type ∈ { 'petfood', 'beauty', 'product' }` → non-food regardless of tags.

**Food-positive roots** (at least one must be present to overrule a blocklist hit — handles dual-purpose products like cocoa butter):

`en:foods`, `en:plant-based-foods-and-beverages`, `en:plant-based-foods`, `en:beverages`, `en:meats`, `en:dairies`, `en:cereals-and-potatoes`, `en:fruits`, `en:vegetables`, `en:fats`, `en:cooking-fats`, `en:sugary-snacks`, `en:salty-snacks`.

**Supplement carve-out** (soft): `en:food-supplements`, `en:dietary-supplements`, `en:vitamins` → keep as food, but tag with `nonFoodReason: 'supplement'` so the UI can show a small "Supplement" badge.

**Classification rules** (in order):

1. `product_type === 'food'` → `food`.
2. `product_type ∈ { petfood, beauty, product }` → `non_food` (reason from `product_type`).
3. Hard blocklist hit AND no food-positive tag → `non_food` (reason from blocklist).
4. Hard blocklist hit AND food-positive tag present → `food` (cocoa-butter carve-out).
5. Supplement tag → `food` with `nonFoodReason: 'supplement'`.
6. Food-positive tag present → `food`.
7. Otherwise (no tags, no `product_type`, no signals) → `unknown`.

### Layer 3 — Decision table for filtering output

| Classification           | Has macros | Action in search results                | Action on detail/barcode      |
| ------------------------ | ---------- | --------------------------------------- | ----------------------------- |
| `food`                   | yes        | show, selectable                        | proceed                       |
| `food`                   | no         | show, not selectable (current behavior) | allow manual entry            |
| `food` + supplement flag | any        | show with "Supplement" badge            | proceed                       |
| `non_food`               | any        | **drop from results**                   | confirm dialog before logging |
| `unknown`                | yes        | show, selectable                        | proceed                       |
| `unknown`                | no         | show, not selectable                    | allow manual entry            |

**Rationale**: `unknown` defaults to allow because most mirror responses lack tags. We only drop when we have _positive evidence of non-food_. This keeps false-negatives low.

### Layer 4 — Barcode path UX

Barcode scans bypass Layer 1. After `getByBarcode()`:

- `food` → navigate to detail silently (today's flow).
- `non_food` → show a confirm modal: title + reason-specific body + two actions. Default = Cancel; secondary = "Log as custom food" (opens manual entry with the product name prefilled but nutrition cleared).
- `unknown` → today's flow (user sees "missing nutrition" if macros absent).

Do this without changing `getByBarcode`'s return type — the classification travels on the returned `OpenFoodFactsFood`.

### Layer 5 — Dedupe & mirror reconciliation

`dedupeFoods` currently dedupes by `code`. Extend to **prefer the record with the more confident classification** when duplicates exist (`food` beats `unknown`; `unknown` beats `non_food` so a mirror with `non_food` doesn't override a richer primary record that says `food`). This handles the case where the primary endpoint has tags but the mirror does not.

---

## File-by-file changes

### 1. [src/services/openFoodFacts.ts](src/services/openFoodFacts.ts) — modify

- Extend `OpenFoodFactsProduct` interface with optional fields: `categories_tags`, `food_groups_tags`, `product_type`, `pnns_groups_1`, `pnns_groups_2`, `states_tags`.
- Extend `OpenFoodFactsFood` with: `classification: 'food' | 'non_food' | 'unknown'` and optional `nonFoodReason?: 'cosmetic' | 'pet_food' | 'household' | 'medical' | 'supplement' | 'unknown_non_food'`.
- In `normalizeOpenFoodFactsProduct()`: call `classifyProduct()`, attach results.
- In `searchFoods()`: after `dedupeFoods`, filter `classification !== 'non_food'`.
- In `buildSearchParams()` / wherever the query string is constructed: inject Layer 1 filters (product_type + tag exclusions) for Search-a-licious; tag exclusions for cgi/search.pl.
- In `dedupeFoods()`: prefer richer classification on dedup collision.
- No changes needed to `getByBarcode`/`getProduct` signatures — classification travels on the food object.

### 2. [src/services/openFoodFactsClassifier.ts](src/services/openFoodFactsClassifier.ts) — new

- `export const FOOD_POSITIVE_ROOTS: readonly string[]`
- `export const NON_FOOD_BLOCKLIST: Record<NonFoodReason, readonly string[]>` (grouped)
- `export const SUPPLEMENT_TAGS: readonly string[]`
- `export type FoodClassification = 'food' | 'non_food' | 'unknown'`
- `export type NonFoodReason = 'cosmetic' | 'pet_food' | 'household' | 'medical' | 'supplement' | 'unknown_non_food'`
- `export function classifyProduct(product: OpenFoodFactsProduct): { classification: FoodClassification; reason?: NonFoodReason }`
- Small internal helpers: `hasFoodPositiveTag`, `matchBlocklistReason`, `isSupplement`.

### 3. [src/services/**tests**/openFoodFactsClassifier.test.ts](src/services/__tests__/openFoodFactsClassifier.test.ts) — new

Pure-function unit tests — see "Test matrix" below.

### 4. [src/services/**tests**/openFoodFacts.test.ts](src/services/__tests__/openFoodFacts.test.ts) — augment

- Add cases: search response mixing a cosmetic + a food → only food returned.
- Add case: barcode lookup for a cosmetic → returns food object with `classification: 'non_food'`.
- Add case: cocoa butter with both cosmetic & food tags → kept.

### 5. [src/screens/meal/BarcodeScanScreen.tsx](src/screens/meal/BarcodeScanScreen.tsx) — modify

- After `getByBarcode`, branch on `food.classification`. If `non_food`, render confirm modal; on "Log as custom food", navigate to manual entry with prefilled name.

### 6. [src/screens/meal/FoodDetailScreen.tsx](src/screens/meal/FoodDetailScreen.tsx) — modify (small)

- If `food.nonFoodReason === 'supplement'`, show "Supplement" badge next to the brand line.

### 7. [src/i18n/en.json](src/i18n/en.json) (+ `ru.json`, `he.json` if present) — add keys

```
food.nonFoodDetected.title           = "Not a food product"
food.nonFoodDetected.cosmetic        = "This looks like a cosmetic or personal-care product."
food.nonFoodDetected.petFood         = "This looks like pet food."
food.nonFoodDetected.household       = "This looks like a household product."
food.nonFoodDetected.medical         = "This looks like a medicine."
food.nonFoodDetected.unknown         = "This does not appear to be food."
food.nonFoodDetected.logAnyway       = "Log as custom food"
food.nonFoodDetected.cancel          = "Cancel"
food.supplementBadge                 = "Supplement"
```

---

## Test matrix (classifier)

| Input                                             | Expected                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `product_type='food'`, no tags                    | `food`                                                                            |
| `product_type='beauty'`                           | `non_food` reason `cosmetic`                                                      |
| `product_type='petfood'`                          | `non_food` reason `pet_food`                                                      |
| tags `['en:cosmetics']`, no food-positive         | `non_food` reason `cosmetic`                                                      |
| tags `['en:cosmetics', 'en:fats']` (cocoa butter) | `food`                                                                            |
| tags `['en:pet-foods', 'en:snacks']` (dog treats) | `non_food` reason `pet_food` (blocklist wins; `en:snacks` is not a positive root) |
| tags `['en:food-supplements']`                    | `food` with `nonFoodReason: 'supplement'`                                         |
| tags `['en:plant-based-foods']`, empty nutriments | `food`, `isSelectable=false`                                                      |
| no tags, no nutriments, no `product_type`         | `unknown`                                                                         |
| tags `['en:medicines']`                           | `non_food` reason `medical`                                                       |
| tags `['en:cleaning-products']`                   | `non_food` reason `household`                                                     |

---

## Rollout order

1. **Phase 1 — Foundation (invisible)**: add types, add classifier module, add classifier tests. Wire classification into normalization but do NOT drop anything yet. Ship.
2. **Phase 2 — Enable dropping in search**: filter `non_food` out of `searchFoods` results. Add Layer 1 query params. Augment service tests. Ship.
3. **Phase 3 — Barcode UX**: add confirm modal in `BarcodeScanScreen`. Add i18n. Ship.
4. **Phase 4 — Polish**: supplement badge on detail screen.

Each phase is independently shippable; if Phase 2 over-rejects in practice, it can be reverted without touching Phase 1's scaffolding.

---

## Verification

- **Unit**: `npm test -- openFoodFactsClassifier` — all entries of the test matrix pass.
- **Unit**: `npm test -- openFoodFacts` — augmented service tests pass; existing tests still green.
- **Manual (search)**: in the app, search terms that previously surfaced cosmetics:
  - "nivea" → should return zero food results (was returning creams)
  - "pedigree" → should return zero
  - "cocoa butter" → should still return edible cocoa butter
  - "coca cola" → should return drinks unchanged (regression check)
  - "whey protein" → should return with "Supplement" badge (not dropped)
- **Manual (barcode)**: scan a cosmetic barcode (e.g., a shampoo bottle) → confirm modal appears with `cosmetic` wording; Cancel returns to scanner; "Log as custom food" opens manual entry with name prefilled, macros blank.
- **Manual (mirror)**: repeat the "nivea" search with app language set to Russian or Hebrew → still filtered.
- **Regression**: log a real food item via search and via barcode, confirm it persists correctly. Open a previously-logged meal entry; it must render unchanged.

---

## Edge cases & trade-offs

- **False negatives (food incorrectly dropped)**: possible when a food has only `en:cosmetics` and no food-positive tag. Mitigated by the cocoa-butter carve-out; residual risk is accepted because the current pollution problem is worse. If reports come in, relax rule 3 to require _two_ blocklist roots or inspect `pnns_groups_1`.
- **Supplements**: kept (users legitimately log whey, creatine, vitamins) but badged so the user knows the macros may be unusual.
- **`unknown` defaults to allow**: prevents the mirror-has-no-tags problem from wiping out Russian/Hebrew results.
- **Data on already-logged meals is untouched**: classification only runs at search / detail / barcode lookup time.
- **Category drift**: OFF occasionally renames tag roots. The blocklist is a constant in one file and easy to update; consider a yearly audit.

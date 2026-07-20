import React from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import { searchFood, type FoodSearchResult } from '../../services/foodSearch';
import { type FoodNutritionPer100g, type OpenFoodFactsFood } from '../../services/openFoodFacts';
import {
  calculatePremadeDishTotals,
  savePremadeDish,
  type PremadeDishRecord,
} from '../../services/premadeDishes';
import { useAuthStore } from '../../store/authStore';
import type { PremadeDishIngredient } from '../../types/firestore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

interface Props {
  navigation: {
    goBack: () => void;
  };
  route: {
    params?: {
      dish?: PremadeDishRecord;
    };
  };
}

interface DraftIngredient extends Omit<PremadeDishIngredient, 'grams' | 'nutritionPer100g'> {
  gramsInput: string;
  nutritionPer100g: FoodNutritionPer100g;
}

interface ManualIngredientForm {
  name: string;
  calories: string;
  protein: string;
  fat: string;
  carbs: string;
  grams: string;
}

type SearchError = 'network' | 'generic';

const emptyManualIngredientForm: ManualIngredientForm = {
  name: '',
  calories: '',
  protein: '',
  fat: '',
  carbs: '',
  grams: '100',
};

function parseNumber(value: string): number {
  const normalized = value.replace(',', '.').trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toDraftIngredient(ingredient: PremadeDishIngredient): DraftIngredient {
  return {
    ...ingredient,
    // Premade dishes saved before source-aware search contained only Open Food Facts items.
    source: ingredient.source ?? 'open_food_facts',
    gramsInput: String(ingredient.grams),
  };
}

function createDraftIngredientId(): string {
  return `ingredient-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildDraftIngredientFromFood(result: FoodSearchResult): DraftIngredient | null {
  const { food } = result;

  if (!food.nutritionPer100g) {
    return null;
  }

  return {
    id: createDraftIngredientId(),
    source: result.source,
    name: food.name,
    brand: food.brand,
    imageUrl: food.imageUrl,
    productId: food.id,
    gramsInput: '100',
    nutritionPer100g: food.nutritionPer100g,
  };
}

function normalizeDraftIngredients(drafts: DraftIngredient[]): PremadeDishIngredient[] {
  return drafts
    .map((draft) => ({
      id: draft.id,
      source: draft.source,
      name: draft.name,
      brand: draft.brand ?? null,
      imageUrl: draft.imageUrl ?? null,
      productId: draft.productId ?? null,
      grams: Math.max(0, Math.round(parseNumber(draft.gramsInput))),
      nutritionPer100g: draft.nutritionPer100g,
    }))
    .filter((ingredient) => ingredient.grams > 0);
}

function SearchResultRow({ food, onPress }: { food: OpenFoodFactsFood; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!food.isSelectable}
      onPress={onPress}
      style={[
        styles.resultCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: food.isSelectable ? 1 : 0.6,
        },
      ]}
    >
      {food.imageUrl ? <Image source={{ uri: food.imageUrl }} style={styles.resultImage} /> : null}
      <View style={styles.resultCopy}>
        <Text style={[styles.resultTitle, { color: colors.textPrimary }]}>{food.name}</Text>
        <Text style={[styles.resultMeta, { color: colors.textSecondary }]}>
          {food.brand ?? t('meal.unbranded')}
        </Text>
        <Text
          style={[styles.resultMeta, { color: food.isSelectable ? colors.primary : colors.error }]}
        >
          {food.isSelectable
            ? t('meal.searchResultMeta', {
                calories: food.nutritionPer100g?.calories ?? 0,
                protein: food.nutritionPer100g?.proteinGrams ?? 0,
                carbs: food.nutritionPer100g?.carbsGrams ?? 0,
              })
            : t('meal.missingNutrition')}
        </Text>
      </View>
    </Pressable>
  );
}

export function PremadeEditorScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const dish = route.params?.dish;
  const [name, setName] = React.useState(dish?.name ?? '');
  const [ingredients, setIngredients] = React.useState<DraftIngredient[]>(
    dish ? dish.ingredients.map((ingredient) => toDraftIngredient(ingredient)) : [],
  );
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchResults, setSearchResults] = React.useState<FoodSearchResult[]>([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [searchError, setSearchError] = React.useState<SearchError | null>(null);
  const [manualIngredient, setManualIngredient] =
    React.useState<ManualIngredientForm>(emptyManualIngredientForm);
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    const normalizedQuery = searchQuery.trim();

    if (!normalizedQuery) {
      setSearchResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    let isActive = true;
    const timeout = setTimeout(() => {
      setIsSearching(true);
      setSearchError(null);

      void searchFood(normalizedQuery, {
        language: i18n.resolvedLanguage ?? i18n.language,
      })
        .then((response) => {
          if (isActive) {
            setSearchResults(response.results);
            setSearchError(
              response.error === 'network' || response.error === 'generic' ? response.error : null,
            );
          }
        })
        .catch(() => {
          if (isActive) {
            setSearchResults([]);
            setSearchError('generic');
          }
        })
        .finally(() => {
          if (isActive) {
            setIsSearching(false);
          }
        });
    }, 300);

    return () => {
      isActive = false;
      clearTimeout(timeout);
    };
  }, [i18n.language, searchQuery]);

  const normalizedIngredients = normalizeDraftIngredients(ingredients);
  const totals = calculatePremadeDishTotals(normalizedIngredients);

  function addFoodIngredient(result: FoodSearchResult) {
    const nextIngredient = buildDraftIngredientFromFood(result);

    if (!nextIngredient) {
      return;
    }

    setIngredients((current) => [...current, nextIngredient]);
    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);
  }

  function addManualIngredient() {
    const trimmedName = manualIngredient.name.trim();
    const calories = parseNumber(manualIngredient.calories);
    const protein = parseNumber(manualIngredient.protein);
    const fat = parseNumber(manualIngredient.fat);
    const carbs = parseNumber(manualIngredient.carbs);
    const grams = Math.round(parseNumber(manualIngredient.grams));

    if (!trimmedName) {
      Alert.alert(t('meal.manualNameRequired'));
      return;
    }

    if (calories <= 0 || grams <= 0) {
      Alert.alert(t('meal.manualNutritionRequired'));
      return;
    }

    setIngredients((current) => [
      ...current,
      {
        id: createDraftIngredientId(),
        source: 'manual',
        name: trimmedName,
        brand: null,
        imageUrl: null,
        productId: null,
        gramsInput: String(grams),
        nutritionPer100g: {
          calories,
          proteinGrams: protein,
          fatGrams: fat,
          carbsGrams: carbs,
        },
      },
    ]);
    setManualIngredient(emptyManualIngredientForm);
  }

  async function handleSave() {
    if (!user?.uid) {
      return;
    }

    const trimmedName = name.trim();

    if (!trimmedName) {
      Alert.alert(t('meal.premadeNameRequired'));
      return;
    }

    if (normalizedIngredients.length === 0) {
      Alert.alert(t('meal.premadeIngredientsRequired'));
      return;
    }

    try {
      setIsSaving(true);

      await savePremadeDish(user.uid, {
        id: dish?.id,
        name: trimmedName,
        ingredients: normalizedIngredients,
        createdAt: dish?.createdAt,
      });

      navigation.goBack();
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {dish ? t('meal.editPremade') : t('meal.createPremade')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('meal.premadeEditorSubtitle')}
          </Text>
        </View>

        <TextField
          label={t('meal.premadeName')}
          onChangeText={setName}
          placeholder={t('meal.premadeNamePlaceholder')}
          value={name}
        />

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('meal.premadeSearchTitle')}
          </Text>
          <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
            {t('meal.premadeSearchBody')}
          </Text>
          <TextField
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSearchQuery}
            placeholder={t('meal.searchPlaceholder')}
            returnKeyType="search"
            value={searchQuery}
          />

          {isSearching ? (
            <View style={styles.searchSkeletonList}>
              {Array.from({ length: 2 }).map((_, index) => (
                <View
                  key={`premade-search-skeleton-${index}`}
                  style={[
                    styles.resultCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <SkeletonBlock height={64} width={64} borderRadius={radius.md} />
                  <View style={styles.resultCopy}>
                    <SkeletonBlock height={16} width="68%" />
                    <SkeletonBlock height={13} width="42%" />
                    <SkeletonBlock height={13} width="58%" />
                  </View>
                </View>
              ))}
            </View>
          ) : searchError ? (
            <Text style={[styles.inlineFeedback, { color: colors.error }]}>
              {t(`errors.${searchError}`)}
            </Text>
          ) : searchQuery.trim().length > 0 && searchResults.length === 0 ? (
            <Text style={[styles.inlineFeedback, { color: colors.textSecondary }]}>
              {t('meal.searchEmptyBody')}
            </Text>
          ) : (
            searchResults.map((food) => (
              <SearchResultRow
                key={food.id}
                food={food.food}
                onPress={() => addFoodIngredient(food)}
              />
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('meal.manualIngredientTitle')}
          </Text>
          <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
            {t('meal.manualIngredientBody')}
          </Text>

          <TextField
            label={t('meal.manualIngredientName')}
            onChangeText={(value) =>
              setManualIngredient((current) => ({
                ...current,
                name: value,
              }))
            }
            placeholder={t('meal.manualIngredientNamePlaceholder')}
            value={manualIngredient.name}
          />
          <TextField
            keyboardType="decimal-pad"
            label={t('meal.manualCalories')}
            onChangeText={(value) =>
              setManualIngredient((current) => ({
                ...current,
                calories: value,
              }))
            }
            value={manualIngredient.calories}
          />
          <TextField
            keyboardType="decimal-pad"
            label={t('meal.manualProtein')}
            onChangeText={(value) =>
              setManualIngredient((current) => ({
                ...current,
                protein: value,
              }))
            }
            value={manualIngredient.protein}
          />
          <TextField
            keyboardType="decimal-pad"
            label={t('meal.manualFat')}
            onChangeText={(value) =>
              setManualIngredient((current) => ({
                ...current,
                fat: value,
              }))
            }
            value={manualIngredient.fat}
          />
          <TextField
            keyboardType="decimal-pad"
            label={t('meal.manualCarbs')}
            onChangeText={(value) =>
              setManualIngredient((current) => ({
                ...current,
                carbs: value,
              }))
            }
            value={manualIngredient.carbs}
          />
          <TextField
            keyboardType="number-pad"
            label={t('meal.portion')}
            onChangeText={(value) =>
              setManualIngredient((current) => ({
                ...current,
                grams: value,
              }))
            }
            value={manualIngredient.grams}
          />

          <PrimaryButton label={t('meal.addManualIngredient')} onPress={addManualIngredient} />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('meal.ingredients')}
          </Text>

          {ingredients.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                {t('meal.noIngredientsTitle')}
              </Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                {t('meal.noIngredientsBody')}
              </Text>
            </View>
          ) : (
            ingredients.map((ingredient) => (
              <View
                key={ingredient.id}
                style={[
                  styles.ingredientCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.ingredientHeader}>
                  {ingredient.imageUrl ? (
                    <Image source={{ uri: ingredient.imageUrl }} style={styles.ingredientImage} />
                  ) : null}
                  <View style={styles.ingredientCopy}>
                    <Text style={[styles.ingredientName, { color: colors.textPrimary }]}>
                      {ingredient.name}
                    </Text>
                    <Text style={[styles.ingredientMeta, { color: colors.textSecondary }]}>
                      {ingredient.source === 'manual'
                        ? t('meal.manualSource')
                        : (ingredient.brand ?? t('meal.unbranded'))}
                    </Text>
                    <Text style={[styles.ingredientMeta, { color: colors.textSecondary }]}>
                      {t('meal.searchResultMeta', {
                        calories: ingredient.nutritionPer100g.calories,
                        protein: ingredient.nutritionPer100g.proteinGrams,
                        carbs: ingredient.nutritionPer100g.carbsGrams,
                      })}
                    </Text>
                  </View>
                </View>

                <TextField
                  keyboardType="number-pad"
                  label={t('meal.portion')}
                  onChangeText={(value) =>
                    setIngredients((current) =>
                      current.map((item) =>
                        item.id === ingredient.id ? { ...item, gramsInput: value } : item,
                      ),
                    )
                  }
                  value={ingredient.gramsInput}
                />

                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setIngredients((current) => current.filter((item) => item.id !== ingredient.id))
                  }
                >
                  <Text style={[styles.removeText, { color: colors.error }]}>
                    {t('meal.removeIngredient')}
                  </Text>
                </Pressable>
              </View>
            ))
          )}
        </View>

        <View
          style={[
            styles.summaryCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.summaryTitle, { color: colors.textPrimary }]}>
            {t('meal.premadeTotals')}
          </Text>
          <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
            {t('meal.premadeMacroSummary', {
              grams: totals.grams,
              protein: totals.proteinGrams,
              fat: totals.fatGrams,
              carbs: totals.carbsGrams,
            })}
          </Text>
          <Text style={[styles.summaryText, { color: colors.primary }]}>
            {t('meal.previewCalories', { calories: totals.calories })}
          </Text>
        </View>

        <PrimaryButton
          isLoading={isSaving}
          label={dish ? t('meal.savePremade') : t('meal.createPremade')}
          onPress={() => {
            void handleSave();
          }}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  sectionBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  resultCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  resultImage: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: '#D9D9D9',
  },
  resultCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  resultMeta: {
    fontSize: 13,
    lineHeight: 18,
  },
  feedback: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  searchSkeletonList: {
    gap: spacing.sm,
  },
  feedbackText: {
    fontSize: 14,
    lineHeight: 20,
  },
  inlineFeedback: {
    fontSize: 14,
    lineHeight: 20,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  ingredientCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  ingredientHeader: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  ingredientImage: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: '#D9D9D9',
  },
  ingredientCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  ingredientName: {
    fontSize: 17,
    fontWeight: '700',
  },
  ingredientMeta: {
    fontSize: 13,
    lineHeight: 18,
  },
  removeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  summaryText: {
    fontSize: 14,
    lineHeight: 20,
  },
});

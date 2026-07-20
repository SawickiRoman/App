import React from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { searchFood, type FoodSearchResult } from '../../services/foodSearch';
import type { OpenFoodFactsFood } from '../../services/openFoodFacts';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<AddMealStackParamList, 'SearchFood'>;
type SearchError = 'network' | 'generic';

function FoodSearchRow({ food, onPress }: { food: OpenFoodFactsFood; onPress: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const searchResultMetaKey =
    food.servingUnit === 'ml' ? 'meal.searchResultMetaWithUnit' : 'meal.searchResultMeta';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.resultCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      {food.imageUrl ? <Image source={{ uri: food.imageUrl }} style={styles.resultImage} /> : null}
      <View style={styles.resultCopy}>
        <Text style={[styles.resultTitle, { color: colors.textPrimary }]}>{food.name}</Text>
        <View style={styles.resultBrandRow}>
          <Text style={[styles.resultBrand, { color: colors.textSecondary }]}>
            {food.brand ?? t('meal.unbranded')}
          </Text>
          {food.nonFoodReason === 'supplement' ? (
            <View
              style={[
                styles.resultBadge,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.primary,
                },
              ]}
            >
              <Text style={[styles.resultBadgeText, { color: colors.primary }]}>
                {t('food.supplementBadge')}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[styles.resultMeta, { color: food.isSelectable ? colors.primary : colors.error }]}
        >
          {food.isSelectable
            ? t(searchResultMetaKey, {
                calories: food.nutritionPer100g?.calories ?? 0,
                protein: food.nutritionPer100g?.proteinGrams ?? 0,
                carbs: food.nutritionPer100g?.carbsGrams ?? 0,
                unit: t(`common.${food.servingUnit ?? 'g'}`),
              })
            : t('meal.missingNutrition')}
        </Text>
      </View>
    </Pressable>
  );
}

export function SearchFoodScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<FoodSearchResult[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<SearchError | null>(null);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const mealType = route.params.mealType;

  React.useEffect(() => {
    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
      setResults([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    let isActive = true;
    const timeout = setTimeout(() => {
      void (async () => {
        setIsLoading(true);
        setError(null);

        try {
          const response = await searchFood(normalizedQuery, {
            language,
            mealType,
            hourOfDay: new Date().getHours(),
          });

          if (isActive) {
            setResults(response.results);
            setError(
              response.error === 'network' || response.error === 'generic' ? response.error : null,
            );
          }
        } catch {
          if (!isActive) {
            return;
          }

          setResults([]);
          setError(null);
        } finally {
          if (isActive) {
            setIsLoading(false);
          }
        }
      })();
    }, 300);

    return () => {
      isActive = false;
      clearTimeout(timeout);
    };
  }, [language, mealType, query]);

  return (
    <Screen>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('meal.searchTitle', { mealType: t(`meal.${mealType}`) })}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('meal.searchSubtitle')}
          </Text>
        </View>

        <TextField
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setQuery}
          placeholder={t('meal.searchPlaceholder')}
          returnKeyType="search"
          value={query}
        />

        {isLoading ? (
          <View style={styles.skeletonList}>
            {Array.from({ length: 3 }).map((_, index) => (
              <View
                key={`search-skeleton-${index}`}
                style={[
                  styles.resultCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <SkeletonBlock height={72} width={72} borderRadius={radius.md} />
                <View style={styles.resultCopy}>
                  <SkeletonBlock height={16} width="70%" />
                  <SkeletonBlock height={14} width="42%" />
                  <SkeletonBlock height={14} width="58%" />
                </View>
              </View>
            ))}
          </View>
        ) : error ? (
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
              {t(error === 'network' ? 'errors.network' : 'errors.generic')}
            </Text>
          </View>
        ) : query.trim().length === 0 ? (
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
              {t('meal.searchPrompt')}
            </Text>
            <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
              {t('meal.searchPromptBody')}
            </Text>
          </View>
        ) : results.length === 0 ? (
          <View
            style={[
              styles.feedbackCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>
              {t('search.noMatch')}
            </Text>
          </View>
        ) : (
          <FlatList
            contentContainerStyle={styles.list}
            data={results}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <FoodSearchRow
                food={item.food}
                onPress={() =>
                  navigation.navigate('FoodDetail', {
                    mealType,
                    productId: item.id,
                    initialFood: item.food,
                    source: item.source,
                    skipLookup: item.source === 'local_food',
                  })
                }
              />
            )}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingTop: spacing.md,
    gap: spacing.md,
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
  list: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  resultCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  resultImage: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: '#D9D9D9',
  },
  resultCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  resultTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  resultBrand: {
    fontSize: 14,
    lineHeight: 20,
  },
  resultBrandRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  resultBadge: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  resultBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  resultMeta: {
    fontSize: 13,
    fontWeight: '700',
  },
  feedback: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  skeletonList: {
    gap: spacing.md,
  },
  feedbackCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  feedbackTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  feedbackText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

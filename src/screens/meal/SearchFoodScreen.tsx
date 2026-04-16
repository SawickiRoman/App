import React from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { SkeletonBlock } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { searchFoods, type OpenFoodFactsFood } from '../../services/openFoodFacts';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<AddMealStackParamList, 'SearchFood'>;

function FoodSearchRow({ food, onPress }: { food: OpenFoodFactsFood; onPress: () => void }) {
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
        <Text style={[styles.resultBrand, { color: colors.textSecondary }]}>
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

export function SearchFoodScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<OpenFoodFactsFood[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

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
      setIsLoading(true);
      setError(null);

      void searchFoods(normalizedQuery, i18n.resolvedLanguage ?? i18n.language)
        .then((foods) => {
          if (isActive) {
            setResults(foods);
          }
        })
        .catch(() => {
          if (isActive) {
            setError(t('errors.network'));
            setResults([]);
          }
        })
        .finally(() => {
          if (isActive) {
            setIsLoading(false);
          }
        });
    }, 300);

    return () => {
      isActive = false;
      clearTimeout(timeout);
    };
  }, [i18n.language, query, t]);

  return (
    <Screen>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('meal.searchTitle', { mealType: t(`meal.${route.params.mealType}`) })}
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
            <Text style={[styles.feedbackTitle, { color: colors.textPrimary }]}>{error}</Text>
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
              {t('meal.notFound')}
            </Text>
            <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
              {t('meal.searchEmptyBody')}
            </Text>
          </View>
        ) : (
          <FlatList
            contentContainerStyle={styles.list}
            data={results}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <FoodSearchRow
                food={item}
                onPress={() =>
                  navigation.navigate('FoodDetail', {
                    mealType: route.params.mealType,
                    productId: item.id,
                    initialFood: item,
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

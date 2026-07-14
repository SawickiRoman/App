import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { format } from 'date-fns';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import {
  addDishToDailyMenu,
  generateDailyMenuAsync,
  getDailyMenuForDate,
  removeMealFromDailyMenu,
  replaceDailyMenuMeal,
  saveDailyMenu,
  type BasicDish,
  type DailyMenu,
  type DailyMenuMeal,
} from '../../services/dailyMenu';
import { getDailyMenuCatalogWithCache } from '../../services/dailyMenuCatalog';
import { addMealToDay } from '../../services/dayMeals';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing, typography } from '../../theme/tokens';
import type { MealType } from '../../types/firestore';

const REGISTER_MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function areCatalogsEquivalent(left: BasicDish[], right: BasicDish[]): boolean {
  return (
    left.length === right.length &&
    left.every((dish, index) => dish.id === right[index]?.id && dish.name === right[index]?.name)
  );
}

function formatIngredientLine(ingredient: NonNullable<BasicDish['ingredients']>[number]): string {
  return `${ingredient.quantityText} ${ingredient.name}`.trim();
}

export function DailyMenuScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const [menu, setMenu] = React.useState<DailyMenu | null>(null);
  const [query, setQuery] = React.useState('');
  const [replaceMealId, setReplaceMealId] = React.useState<string | null>(null);
  const [registerMeal, setRegisterMeal] = React.useState<DailyMenuMeal | null>(null);
  const [detailMeal, setDetailMeal] = React.useState<DailyMenuMeal | null>(null);
  const [registerMealType, setRegisterMealType] = React.useState<MealType>('breakfast');
  const [portionText, setPortionText] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [loadState, setLoadState] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [isShuffling, setIsShuffling] = React.useState(false);
  const loadControllerRef = React.useRef<AbortController | null>(null);
  const shuffleControllerRef = React.useRef<AbortController | null>(null);
  const shuffleInFlightRef = React.useRef(false);
  const dateKey = format(new Date(), 'yyyy-MM-dd');
  const [catalog, setCatalog] = React.useState<BasicDish[]>([]);

  const loadMenu = React.useCallback(async () => {
    loadControllerRef.current?.abort();
    if (!user?.uid || !currentProfile?.goals) {
      setLoadState('error');
      return;
    }

    const controller = new AbortController();
    loadControllerRef.current = controller;
    setMenu(null);
    setLoadState('loading');
    try {
      const nextCatalog = await getDailyMenuCatalogWithCache();
      if (controller.signal.aborted) {
        return;
      }
      const nextMenu = await getDailyMenuForDate({
        uid: user.uid,
        dateKey,
        goals: currentProfile.goals,
        dishes: nextCatalog,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setCatalog((currentCatalog) =>
          areCatalogsEquivalent(currentCatalog, nextCatalog) ? currentCatalog : nextCatalog,
        );
        setMenu(nextMenu);
        setLoadState('ready');
      }
    } catch (error) {
      if (!isAbortError(error)) {
        setLoadState('error');
      }
    }
  }, [currentProfile?.goals, dateKey, user?.uid]);

  React.useEffect(() => {
    void loadMenu();
    return () => {
      loadControllerRef.current?.abort();
      shuffleControllerRef.current?.abort();
    };
  }, [loadMenu]);

  const getLocalizedDishName = React.useCallback(
    (dish: BasicDish): string => t(`dailyMenu.dishes.${dish.id}`, { defaultValue: dish.name }),
    [t],
  );

  const searchResults = React.useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return [];
    return catalog
      .filter(
        (dish) =>
          dish.name.toLocaleLowerCase().includes(normalized) ||
          getLocalizedDishName(dish).toLocaleLowerCase().includes(normalized),
      )
      .slice(0, 8);
  }, [catalog, getLocalizedDishName, query]);

  async function persist(nextMenu: DailyMenu) {
    setMenu(nextMenu);
    if (user?.uid) await saveDailyMenu(user.uid, nextMenu);
  }

  async function handleShuffle() {
    if (
      shuffleInFlightRef.current ||
      !user?.uid ||
      !currentProfile?.goals ||
      loadState !== 'ready'
    ) {
      return;
    }

    const controller = new AbortController();
    shuffleControllerRef.current?.abort();
    shuffleControllerRef.current = controller;
    shuffleInFlightRef.current = true;
    setIsShuffling(true);
    try {
      const nextMenu = await generateDailyMenuAsync({
        dateKey,
        goals: currentProfile.goals,
        dishes: catalog,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        await persist(nextMenu);
      }
    } catch (error) {
      if (!isAbortError(error)) {
        Alert.alert(t('errors.generic'));
      }
    } finally {
      if (shuffleControllerRef.current === controller) {
        shuffleInFlightRef.current = false;
        if (!controller.signal.aborted) {
          setIsShuffling(false);
        }
      }
    }
  }

  function handleSelectDish(dish: BasicDish) {
    if (!menu) return;
    const nextMenu = replaceMealId
      ? replaceDailyMenuMeal(menu, replaceMealId, dish)
      : addDishToDailyMenu(menu, dish);
    setReplaceMealId(null);
    setQuery('');
    void persist(nextMenu).catch(() => Alert.alert(t('errors.generic')));
  }

  function handleRemove(mealId: string) {
    if (!menu) return;
    void persist(removeMealFromDailyMenu(menu, mealId)).catch(() =>
      Alert.alert(t('errors.generic')),
    );
  }

  function openRegister(meal: DailyMenuMeal) {
    setRegisterMeal(meal);
    setRegisterMealType(meal.mealType);
    setPortionText(String(meal.grams));
  }

  async function handleRegister() {
    const grams = Number(portionText);
    if (!registerMeal || !user?.uid || !Number.isFinite(grams) || grams <= 0) {
      Alert.alert(t('dailyMenu.invalidPortion'));
      return;
    }
    setIsSaving(true);
    try {
      await addMealToDay({
        uid: user.uid,
        dateKey,
        mealType: registerMealType,
        productId: `daily-menu-${registerMeal.dish.id}`,
        source: 'curated_food',
        name: getLocalizedDishName(registerMeal.dish),
        grams,
        nutritionPer100g: registerMeal.dish.nutritionPer100g,
      });
      setRegisterMeal(null);
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Screen edges={['top']} noPadding>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t('dailyMenu.title')}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {t('dailyMenu.subtitle')}
            </Text>
          </View>
          {menu ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: isShuffling }}
              disabled={isShuffling}
              onPress={handleShuffle}
              style={styles.headerAction}
            >
              {isShuffling ? (
                <ActivityIndicator
                  accessibilityLabel={t('dailyMenu.updating')}
                  color={colors.primary}
                  size="small"
                />
              ) : null}
              <Text style={[styles.actionText, { color: colors.primary }]}>
                {t('dailyMenu.shuffleAll')}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {!menu && loadState === 'loading' ? (
          <View style={styles.loadingState}>
            <ActivityIndicator accessibilityLabel={t('dailyMenu.loading')} color={colors.primary} />
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {t('dailyMenu.loading')}
            </Text>
          </View>
        ) : !menu ? (
          <View style={styles.loadingState}>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {t('dailyMenu.loadError')}
            </Text>
            <SmallAction label={t('common.retry')} onPress={() => void loadMenu()} />
          </View>
        ) : (
          <>
            <TextField
              accessibilityLabel={t('dailyMenu.searchLabel')}
              onChangeText={setQuery}
              placeholder={
                replaceMealId
                  ? t('dailyMenu.replaceSearchPlaceholder')
                  : t('dailyMenu.searchPlaceholder')
              }
              value={query}
            />

            {query.trim() ? (
              <View style={[styles.searchPanel, { backgroundColor: colors.surface }]}>
                {searchResults.length > 0 ? (
                  searchResults.map((dish) => (
                    <Pressable
                      accessibilityRole="button"
                      key={dish.id}
                      onPress={() => handleSelectDish(dish)}
                      style={styles.searchRow}
                    >
                      <Text style={[styles.mealName, { color: colors.textPrimary }]}>
                        {getLocalizedDishName(dish)}
                      </Text>
                      <Text style={[styles.meta, { color: colors.textSecondary }]}>
                        {t('dailyMenu.per100g', { calories: dish.nutritionPer100g.calories })}
                      </Text>
                    </Pressable>
                  ))
                ) : (
                  <Text style={[styles.meta, { color: colors.textSecondary }]}>
                    {t('dailyMenu.noSearchResults')}
                  </Text>
                )}
              </View>
            ) : null}

            <View style={styles.menuGroup}>
              <View style={[styles.summary, { backgroundColor: colors.surface }]}>
                <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
                  {t('dailyMenu.calorieTargetTotal', {
                    calories: menu.totals.calories,
                    target: menu.targets.calories,
                  })}
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {t('dailyMenu.macroTargetTotal', {
                    protein: menu.totals.proteinGrams,
                    proteinTarget: menu.targets.proteinGrams,
                    fat: menu.totals.fatGrams,
                    fatTarget: menu.targets.fatGrams,
                    carbs: menu.totals.carbsGrams,
                    carbsTarget: menu.targets.carbsGrams,
                  })}
                </Text>
              </View>

              {menu.meals.map((meal) => (
                <View
                  key={meal.id}
                  style={[
                    styles.mealCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setDetailMeal(meal)}
                    style={styles.mealCardBody}
                  >
                    <Text style={[styles.mealType, { color: colors.primary }]}>
                      {t(`meal.${meal.mealType}`)}
                    </Text>
                    <Text style={[styles.mealName, { color: colors.textPrimary }]}>
                      {getLocalizedDishName(meal.dish)}
                    </Text>
                    <Text style={[styles.meta, { color: colors.textSecondary }]}>
                      {t('dailyMenu.mealSummary', {
                        grams: meal.grams,
                        calories: meal.nutrition.calories,
                        protein: meal.nutrition.proteinGrams,
                        fat: meal.nutrition.fatGrams,
                        carbs: meal.nutrition.carbsGrams,
                      })}
                    </Text>
                    {meal.dish.ingredients?.length ? (
                      <Text style={[styles.meta, { color: colors.textSecondary }]}>
                        {t('dailyMenu.ingredientCount', {
                          count: meal.dish.ingredients.length,
                        })}
                      </Text>
                    ) : null}
                  </Pressable>
                  <View style={styles.actions}>
                    <SmallAction
                      label={t('dailyMenu.change')}
                      onPress={() => {
                        setReplaceMealId(meal.id);
                      }}
                    />
                    <SmallAction
                      label={t('dailyMenu.remove')}
                      onPress={() => handleRemove(meal.id)}
                    />
                    <SmallAction
                      label={t('dailyMenu.register')}
                      onPress={() => openRegister(meal)}
                    />
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <Modal animationType="slide" transparent visible={Boolean(registerMeal)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surfaceElevated }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {t('dailyMenu.registerTitle', {
                name: registerMeal ? getLocalizedDishName(registerMeal.dish) : '',
              })}
            </Text>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              {t('dailyMenu.mealType')}
            </Text>
            <View style={styles.mealTypeOptions}>
              {REGISTER_MEAL_TYPES.map((mealType) => {
                const isSelected = registerMealType === mealType;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    key={mealType}
                    onPress={() => setRegisterMealType(mealType)}
                    style={[
                      styles.mealTypeOption,
                      {
                        backgroundColor: isSelected ? colors.primary : colors.background,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.mealTypeOptionText,
                        { color: isSelected ? '#FFFFFF' : colors.textPrimary },
                      ]}
                    >
                      {t(`meal.${mealType}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextField
              accessibilityLabel={t('dailyMenu.portionLabel')}
              keyboardType="decimal-pad"
              label={t('dailyMenu.portion')}
              onChangeText={setPortionText}
              value={portionText}
            />
            <PrimaryButton
              isLoading={isSaving}
              label={t('dailyMenu.addMealAction')}
              onPress={handleRegister}
            />
            <SmallAction label={t('common.cancel')} onPress={() => setRegisterMeal(null)} />
          </View>
        </View>
      </Modal>

      <Modal animationType="slide" transparent visible={Boolean(detailMeal)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surfaceElevated }]}>
            {detailMeal ? (
              <>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                  {getLocalizedDishName(detailMeal.dish)}
                </Text>
                <Text style={[styles.mealType, { color: colors.primary }]}>
                  {t(`meal.${detailMeal.mealType}`)}
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {t('dailyMenu.mealSummary', {
                    grams: detailMeal.grams,
                    calories: detailMeal.nutrition.calories,
                    protein: detailMeal.nutrition.proteinGrams,
                    fat: detailMeal.nutrition.fatGrams,
                    carbs: detailMeal.nutrition.carbsGrams,
                  })}
                </Text>
                {detailMeal.dish.ingredients?.length ? (
                  <>
                    <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>
                      {t('dailyMenu.ingredientCount', {
                        count: detailMeal.dish.ingredients.length,
                      })}
                    </Text>
                    <View style={styles.ingredientList}>
                      {detailMeal.dish.ingredients.map((ingredient, index) => (
                        <Text
                          key={`${ingredient.name}-${index}`}
                          style={[styles.ingredientText, { color: colors.textPrimary }]}
                        >
                          {formatIngredientLine(ingredient)}
                        </Text>
                      ))}
                    </View>
                  </>
                ) : (
                  <Text style={[styles.meta, { color: colors.textSecondary }]}>
                    {t('dailyMenu.ingredientsUnavailable')}
                  </Text>
                )}
                <SmallAction label={t('common.cancel')} onPress={() => setDetailMeal(null)} />
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function SmallAction({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.smallAction}>
      <Text style={[styles.actionText, { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  headerCopy: { flex: 1, gap: spacing.xs },
  title: { ...typography.largeTitle },
  subtitle: { ...typography.subhead },
  menuGroup: { gap: spacing.md },
  headerAction: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  actionText: { fontSize: 15, fontWeight: '700' },
  searchPanel: { borderRadius: radius.md, overflow: 'hidden', padding: spacing.sm },
  searchRow: { padding: spacing.sm, gap: spacing.xs },
  loadingState: { minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  summary: { borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  summaryValue: { ...typography.title2 },
  mealCard: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  mealCardBody: { gap: spacing.sm },
  mealType: { ...typography.label },
  mealName: { ...typography.headline },
  meta: { ...typography.footnote },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ingredientList: { gap: spacing.xs },
  ingredientText: { ...typography.body },
  smallAction: { minHeight: 40, justifyContent: 'center', paddingHorizontal: spacing.sm },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  modalCard: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalTitle: { ...typography.title2 },
  fieldLabel: { ...typography.label },
  mealTypeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  mealTypeOption: {
    borderWidth: 1,
    borderRadius: radius.sm,
    minHeight: 42,
    minWidth: '46%',
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  mealTypeOptionText: { fontSize: 15, fontWeight: '700' },
});

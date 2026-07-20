import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { format } from 'date-fns';
import { PrimaryButton } from '../../components/PrimaryButton';
import { AppBottomSheet } from '../../components/AppBottomSheet';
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

type DeferredRegistrationOutcome = {
  meal: DailyMenuMeal;
  status: 'success' | 'error';
  submission: number;
};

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
  const isFocused = useIsFocused();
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
  const scrollRef = React.useRef<ScrollView>(null);
  const searchInputRef = React.useRef<TextInput>(null);
  const menuRef = React.useRef<DailyMenu | null>(null);
  const lastPersistedMenuRef = React.useRef<DailyMenu | null>(null);
  const persistenceQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const menuRevisionRef = React.useRef(0);
  const replacementMealIdRef = React.useRef<string | null>(null);
  const replacementFocusFrameRef = React.useRef<number | null>(null);
  const registrationInFlightRef = React.useRef(false);
  const registrationSubmissionRef = React.useRef(0);
  const deferredRegistrationOutcomeRef = React.useRef<DeferredRegistrationOutcome | null>(null);
  const isScreenActiveRef = React.useRef(true);
  const isScreenFocusedRef = React.useRef(isFocused);

  const setCurrentMenu = React.useCallback((nextMenu: DailyMenu | null) => {
    menuRef.current = nextMenu;
    setMenu(nextMenu);
  }, []);

  const setReplacementTarget = React.useCallback((mealId: string | null) => {
    replacementMealIdRef.current = mealId;
    setReplaceMealId(mealId);
  }, []);

  const cancelScheduledReplacementFocus = React.useCallback(() => {
    if (replacementFocusFrameRef.current !== null) {
      cancelAnimationFrame(replacementFocusFrameRef.current);
      replacementFocusFrameRef.current = null;
    }
  }, []);

  const clearReplacement = React.useCallback(() => {
    cancelScheduledReplacementFocus();
    setQuery('');
    setReplacementTarget(null);
  }, [cancelScheduledReplacementFocus, setReplacementTarget]);

  const invalidateShuffle = React.useCallback(() => {
    menuRevisionRef.current += 1;
    shuffleControllerRef.current?.abort();
    shuffleControllerRef.current = null;
    shuffleInFlightRef.current = false;
    setIsShuffling(false);
  }, []);

  const cancelPendingMenuWork = React.useCallback(() => {
    menuRevisionRef.current += 1;
    cancelScheduledReplacementFocus();
    loadControllerRef.current?.abort();
    loadControllerRef.current = null;
    shuffleControllerRef.current?.abort();
    shuffleControllerRef.current = null;
    shuffleInFlightRef.current = false;
    setIsShuffling(false);
    setLoadState((currentState) =>
      currentState === 'loading' && menuRef.current ? 'ready' : currentState,
    );
  }, [cancelScheduledReplacementFocus]);

  const flushDeferredRegistrationOutcome = React.useCallback(() => {
    const outcome = deferredRegistrationOutcomeRef.current;
    if (
      !outcome ||
      !isScreenActiveRef.current ||
      !isScreenFocusedRef.current ||
      registrationSubmissionRef.current !== outcome.submission
    ) {
      return;
    }

    deferredRegistrationOutcomeRef.current = null;
    setIsSaving(false);
    if (outcome.status === 'success') {
      setRegisterMeal((currentMeal) => (currentMeal === outcome.meal ? null : currentMeal));
      return;
    }
    Alert.alert(t('errors.generic'));
  }, [t]);

  const commitMenuMutation = React.useCallback(
    (nextMenu: DailyMenu, previousMenu: DailyMenu) => {
      const uid = user?.uid;
      if (!uid) {
        Alert.alert(t('errors.generic'));
        return;
      }

      const revision = ++menuRevisionRef.current;
      setCurrentMenu(nextMenu);
      const write = async () => {
        try {
          await saveDailyMenu(uid, nextMenu);
          lastPersistedMenuRef.current = nextMenu;
        } catch {
          const isLatestMutation =
            menuRevisionRef.current === revision && menuRef.current === nextMenu;
          if (isLatestMutation && isScreenActiveRef.current && isScreenFocusedRef.current) {
            setCurrentMenu(lastPersistedMenuRef.current ?? previousMenu);
            Alert.alert(t('errors.generic'));
          }
        }
      };

      persistenceQueueRef.current = persistenceQueueRef.current.then(write, write);
    },
    [setCurrentMenu, t, user?.uid],
  );

  const loadMenu = React.useCallback(async () => {
    loadControllerRef.current?.abort();
    if (!isScreenFocusedRef.current) {
      return;
    }
    if (!user?.uid || !currentProfile?.goals) {
      setLoadState('error');
      return;
    }

    const controller = new AbortController();
    loadControllerRef.current = controller;
    clearReplacement();
    setCurrentMenu(null);
    setLoadState('loading');
    try {
      const nextCatalog = await getDailyMenuCatalogWithCache();
      if (controller.signal.aborted || !isScreenFocusedRef.current) {
        return;
      }
      const nextMenu = await getDailyMenuForDate({
        uid: user.uid,
        dateKey,
        goals: currentProfile.goals,
        dishes: nextCatalog,
        signal: controller.signal,
      });
      if (!controller.signal.aborted && isScreenFocusedRef.current) {
        setCatalog((currentCatalog) =>
          areCatalogsEquivalent(currentCatalog, nextCatalog) ? currentCatalog : nextCatalog,
        );
        setCurrentMenu(nextMenu);
        lastPersistedMenuRef.current = nextMenu;
        setLoadState('ready');
      }
    } catch (error) {
      if (!isAbortError(error) && isScreenFocusedRef.current) {
        setLoadState('error');
      }
    }
  }, [clearReplacement, currentProfile?.goals, dateKey, setCurrentMenu, user?.uid]);

  React.useEffect(() => {
    isScreenFocusedRef.current = isFocused;
    if (!isFocused) {
      cancelPendingMenuWork();
      return;
    }

    flushDeferredRegistrationOutcome();
    void loadMenu();
    return () => {
      isScreenFocusedRef.current = false;
      cancelPendingMenuWork();
    };
  }, [cancelPendingMenuWork, flushDeferredRegistrationOutcome, isFocused, loadMenu]);

  React.useEffect(() => {
    return () => {
      loadControllerRef.current?.abort();
      shuffleControllerRef.current?.abort();
    };
  }, []);

  React.useEffect(() => {
    isScreenActiveRef.current = true;
    return () => {
      isScreenActiveRef.current = false;
      registrationSubmissionRef.current += 1;
      cancelScheduledReplacementFocus();
    };
  }, [cancelScheduledReplacementFocus]);

  React.useEffect(() => {
    if (replaceMealId && !menu?.meals.some((meal) => meal.id === replaceMealId)) {
      clearReplacement();
    }
  }, [clearReplacement, menu, replaceMealId]);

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

  async function handleShuffle() {
    if (
      shuffleInFlightRef.current ||
      !isScreenFocusedRef.current ||
      !user?.uid ||
      !currentProfile?.goals ||
      loadState !== 'ready'
    ) {
      return;
    }

    if (replacementMealIdRef.current) {
      clearReplacement();
    }
    const shuffleRevision = menuRevisionRef.current;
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
      if (
        !controller.signal.aborted &&
        shuffleControllerRef.current === controller &&
        menuRevisionRef.current === shuffleRevision &&
        isScreenFocusedRef.current
      ) {
        const previousMenu = menuRef.current;
        if (previousMenu) {
          commitMenuMutation(nextMenu, previousMenu);
        }
      }
    } catch (error) {
      if (!isAbortError(error) && isScreenFocusedRef.current) {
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
    const currentMenu = menuRef.current;
    if (!currentMenu) return;

    const replacementMealId = replacementMealIdRef.current;
    if (replacementMealId && !currentMenu.meals.some((meal) => meal.id === replacementMealId)) {
      clearReplacement();
      return;
    }

    const nextMenu = replacementMealId
      ? replaceDailyMenuMeal(currentMenu, replacementMealId, dish)
      : addDishToDailyMenu(currentMenu, dish);
    clearReplacement();
    invalidateShuffle();
    commitMenuMutation(nextMenu, currentMenu);
  }

  function startReplacingMeal(mealId: string) {
    const currentMenu = menuRef.current;
    if (!currentMenu?.meals.some((meal) => meal.id === mealId)) {
      clearReplacement();
      return;
    }

    cancelScheduledReplacementFocus();
    setQuery('');
    setReplacementTarget(mealId);
    replacementFocusFrameRef.current = requestAnimationFrame(() => {
      replacementFocusFrameRef.current = null;
      if (
        replacementMealIdRef.current !== mealId ||
        !menuRef.current?.meals.some((meal) => meal.id === mealId)
      ) {
        return;
      }
      scrollRef.current?.scrollTo({ animated: true, y: 0 });
      searchInputRef.current?.focus();
    });
  }

  function cancelReplacement() {
    clearReplacement();
  }

  function handleRemove(mealId: string) {
    const currentMenu = menuRef.current;
    if (!currentMenu?.meals.some((meal) => meal.id === mealId)) return;

    if (replacementMealIdRef.current === mealId) {
      clearReplacement();
    }
    invalidateShuffle();
    commitMenuMutation(removeMealFromDailyMenu(currentMenu, mealId), currentMenu);
  }

  function openRegister(meal: DailyMenuMeal) {
    if (registrationInFlightRef.current) return;
    setRegisterMeal(meal);
    setRegisterMealType(meal.mealType);
    setPortionText(String(meal.grams));
  }

  async function handleRegister() {
    if (registrationInFlightRef.current) return;

    const registeringMeal = registerMeal;
    const uid = user?.uid;
    const grams = Number(portionText);
    if (!registeringMeal || !uid || !Number.isFinite(grams) || grams <= 0) {
      Alert.alert(t('dailyMenu.invalidPortion'));
      return;
    }

    const submission = ++registrationSubmissionRef.current;
    registrationInFlightRef.current = true;
    setIsSaving(true);
    try {
      await addMealToDay({
        uid,
        dateKey,
        mealType: registerMealType,
        productId: `daily-menu-${registeringMeal.dish.id}`,
        source: 'curated_food',
        name: getLocalizedDishName(registeringMeal.dish),
        grams,
        nutritionPer100g: registeringMeal.dish.nutritionPer100g,
      });
      settleRegistration(registeringMeal, 'success');
    } catch {
      settleRegistration(registeringMeal, 'error');
    } finally {
      // settleRegistration owns the token, busy state, and focused UI effects.
    }

    function settleRegistration(
      meal: DailyMenuMeal,
      status: DeferredRegistrationOutcome['status'],
    ) {
      if (registrationSubmissionRef.current !== submission || !isScreenActiveRef.current) {
        return;
      }

      registrationInFlightRef.current = false;
      deferredRegistrationOutcomeRef.current = {
        meal,
        status,
        submission,
      };
      flushDeferredRegistrationOutcome();
    }
  }

  function closeRegister() {
    if (!registrationInFlightRef.current) {
      setRegisterMeal(null);
    }
  }

  return (
    <Screen edges={['top']} noPadding>
      <ScrollView
        contentContainerStyle={styles.content}
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
      >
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
            {replaceMealId ? (
              <View style={[styles.replaceNotice, { backgroundColor: `${colors.primary}18` }]}>
                <Text style={[styles.replaceNoticeText, { color: colors.textPrimary }]}>
                  {t('dailyMenu.replacingMeal', {
                    mealType: t(
                      `meal.${menu.meals.find((meal) => meal.id === replaceMealId)?.mealType ?? 'breakfast'}`,
                    ),
                  })}
                </Text>
                <SmallAction label={t('dailyMenu.cancelReplacement')} onPress={cancelReplacement} />
              </View>
            ) : null}
            <TextField
              accessibilityLabel={t('dailyMenu.searchLabel')}
              onChangeText={setQuery}
              placeholder={
                replaceMealId
                  ? t('dailyMenu.replaceSearchPlaceholder')
                  : t('dailyMenu.searchPlaceholder')
              }
              ref={searchInputRef}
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
                      onPress={() => startReplacingMeal(meal.id)}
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

      <AppBottomSheet
        enableSwipeDown={!isSaving}
        onClose={closeRegister}
        visible={Boolean(registerMeal)}
      >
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
                disabled={isSaving}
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
          editable={!isSaving}
          value={portionText}
        />
        <PrimaryButton
          isLoading={isSaving}
          label={t('dailyMenu.addMealAction')}
          onPress={handleRegister}
        />
        <SmallAction disabled={isSaving} label={t('common.cancel')} onPress={closeRegister} />
      </AppBottomSheet>

      <AppBottomSheet onClose={() => setDetailMeal(null)} visible={Boolean(detailMeal)}>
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
      </AppBottomSheet>
    </Screen>
  );
}

function SmallAction({
  disabled = false,
  label,
  onPress,
}: {
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.smallAction}
    >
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
  replaceNotice: {
    alignItems: 'center',
    borderRadius: radius.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  replaceNoticeText: { ...typography.headline, flex: 1 },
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

import React from 'react';
import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { addMealsToDay } from '../../services/dayMeals';
import { parseFoodSpeechTranscript, type ParsedFoodSpeechItem } from '../../services/foodSpeechParser';
import {
  resolveFoodSpeechItems,
  type ResolvedSpeechFoodItem,
  type SpeechFoodMatch,
} from '../../services/foodSpeechSearch';
import { remember as rememberLocalFood } from '../../services/localFoodIndex';
import { getPremadeDishesWithCache } from '../../services/premadeDishes';
import {
  addSpeechRecognitionListeners,
  cancelListening,
  checkRecognitionSupport,
  isSpeechRecognitionAvailable,
  openSpeechSettings,
  requestModelDownload,
  startListening,
  stopListening,
} from '../../services/speechRecognition';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import type { FoodServingUnit } from '../../utils/foodPortions';

type Props = NativeStackScreenProps<AddMealStackParamList, 'SpeechFoodSearch'>;

interface ReviewItem extends ResolvedSpeechFoodItem {
  reviewId: string;
  gramsInput: string;
  queryInput: string;
  selectedMatchIndex: number | null;
}

interface SpeechGuidance {
  title: string;
  body: string;
  actionLabel: string;
  languageTag: string;
}

function getSpeechLanguageTag(language?: string): string {
  const normalized = language?.trim().toLowerCase().split(/[-_]/)[0];

  if (normalized === 'he') {
    return 'he-IL';
  }

  if (normalized === 'ru') {
    return 'ru-RU';
  }

  return 'en-US';
}

function prefersOnDeviceRecognition(languageTag: string): boolean {
  return !languageTag.toLowerCase().startsWith('he');
}

function getInitialGrams(item: ResolvedSpeechFoodItem, match = item.selectedMatch): number {
  if (item.parsed.quantity.kind === 'grams') {
    return item.parsed.quantity.grams;
  }

  if (match?.source === 'premade') {
    const portions = item.parsed.quantity.kind === 'portions' ? item.parsed.quantity.portions : 1;
    return Math.max(1, Math.round(match.dish.totals.grams * portions));
  }

  return 100;
}

function toReviewItem(item: ResolvedSpeechFoodItem, reviewId: string): ReviewItem {
  return {
    ...item,
    reviewId,
    gramsInput: String(getInitialGrams(item)),
    queryInput: item.parsed.query,
    selectedMatchIndex: item.selectedMatch ? 0 : null,
  };
}

function parseGrams(input: string): number | null {
  const parsed = Number(input.replace(',', '.').trim());

  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

function getMatchServingUnit(match: SpeechFoodMatch | null): FoodServingUnit {
  return match?.source !== 'premade' && match?.food.servingUnit === 'ml' ? 'ml' : 'g';
}

function getSelectedMatch(item: ReviewItem): SpeechFoodMatch | null {
  if (item.selectedMatchIndex === null) {
    return null;
  }

  return item.matches[item.selectedMatchIndex] ?? null;
}

function getMatchName(match: SpeechFoodMatch): string {
  return match.source === 'premade' ? match.dish.name : match.food.name;
}

function getMatchKey(match: SpeechFoodMatch): string {
  return match.source === 'premade' ? match.dish.id : match.food.id;
}

function getSourceLabelKey(source: SpeechFoodMatch['source']): string {
  switch (source) {
    case 'premade':
      return 'dashboard.mealSourcePremade';
    case 'curated_food':
      return 'dashboard.mealSourceCurated';
    case 'local_food':
      return 'dashboard.mealSourceLocal';
    case 'open_food_facts':
    default:
      return 'dashboard.mealSourceOpenFoodFacts';
  }
}

export function SpeechFoodSearchScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [isCheckingSupport, setIsCheckingSupport] = React.useState(true);
  const [isAvailable, setIsAvailable] = React.useState(false);
  const [hasMicrophonePermission, setHasMicrophonePermission] = React.useState(false);
  const [isListening, setIsListening] = React.useState(false);
  const [isResolving, setIsResolving] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [transcript, setTranscript] = React.useState('');
  const [partialTranscript, setPartialTranscript] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [guidance, setGuidance] = React.useState<SpeechGuidance | null>(null);
  const [transcriptAlternatives, setTranscriptAlternatives] = React.useState<string[]>([]);
  const [reviewItems, setReviewItems] = React.useState<ReviewItem[]>([]);
  const nextReviewId = React.useRef(0);
  const latestSearchRequestByReviewId = React.useRef(new Map<string, number>());

  const preferredLanguage = i18n.resolvedLanguage ?? i18n.language;

  React.useEffect(() => {
    let isActive = true;

    void (async () => {
      if (Platform.OS !== 'android') {
        if (isActive) {
          setIsCheckingSupport(false);
          setIsAvailable(false);
        }
        return;
      }

      const [available, permissionGranted] = await Promise.all([
        isSpeechRecognitionAvailable().catch(() => false),
        PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO).catch(() => false),
      ]);

      if (isActive) {
        setIsAvailable(available);
        setHasMicrophonePermission(permissionGranted);
        setIsCheckingSupport(false);
      }
    })();

    return () => {
      isActive = false;
    };
  }, []);

  React.useEffect(
    () =>
      addSpeechRecognitionListeners({
        onPartialResult: setPartialTranscript,
        onFinalResult: (event) => {
          setIsListening(false);
          setTranscript(event.text);
          setTranscriptAlternatives(event.alternatives.filter((value) => value !== event.text));
          setPartialTranscript('');
          void handleReviewTranscript(event.text);
        },
        onError: (speechError) => {
          setIsListening(false);
          const languageTag = getSpeechLanguageTag(preferredLanguage);
          if (
            prefersOnDeviceRecognition(languageTag) &&
            (speechError.code === 'language_unavailable' ||
              speechError.code === 'language_not_supported')
          ) {
            setGuidance(getLanguageGuidance(languageTag, t));
            return;
          }
          setError(t('meal.speechRecognitionFailed'));
        },
      }),
    [preferredLanguage, route.params.mealType],
  );

  async function requestMicrophonePermission(): Promise<boolean> {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
      title: t('meal.microphonePermissionTitle'),
      message: t('meal.microphonePermissionBody'),
      buttonPositive: t('meal.allowMicrophone'),
    });
    const granted = result === PermissionsAndroid.RESULTS.GRANTED;
    setHasMicrophonePermission(granted);
    return granted;
  }

  async function handleStartListening() {
    setError(null);
    setGuidance(null);

    const granted = hasMicrophonePermission || (await requestMicrophonePermission());

    if (!granted) {
      return;
    }

    const languageTag = getSpeechLanguageTag(preferredLanguage);
    const preferOnDevice = prefersOnDeviceRecognition(languageTag);
    const support = await checkRecognitionSupport({
      languageTag,
      preferOnDevice,
    }).catch(() => ({
      available: true,
      onDevice: preferOnDevice,
      languageStatus: 'unknown' as const,
    }));

    if (!support.available && (preferOnDevice || support.languageStatus === 'unsupported')) {
      if (preferOnDevice) {
        setGuidance(getLanguageGuidance(languageTag, t));
      } else {
        setError(t('meal.speechRecognitionFailed'));
      }
      return;
    }

    setPartialTranscript('');
    setIsListening(true);

    try {
      await startListening({
        languageTag,
        preferOnDevice,
      });
    } catch {
      setIsListening(false);
      setError(t('meal.speechStartFailed'));
    }
  }

  async function handleGuidanceAction() {
    if (!guidance) {
      return;
    }

    const startedDownload = await requestModelDownload({ languageTag: guidance.languageTag }).catch(
      () => false,
    );

    if (!startedDownload) {
      await openSpeechSettings().catch(() => undefined);
    }
  }

  async function handleStopListening() {
    await stopListening();
  }

  async function handleCancelListening() {
    await cancelListening();
    setIsListening(false);
    setPartialTranscript('');
  }

  async function resolveParsedItems(items: ParsedFoodSpeechItem[]) {
    const premadeDishes = user?.uid
      ? await getPremadeDishesWithCache(user.uid).catch(() => [])
      : [];
    const resolved = await resolveFoodSpeechItems(items, {
      language: preferredLanguage,
      mealType: route.params.mealType,
      hourOfDay: new Date().getHours(),
      premadeDishes,
    });

    latestSearchRequestByReviewId.current.clear();
    setReviewItems(
      resolved.map((item) => {
        nextReviewId.current += 1;
        return toReviewItem(item, `speech-review-${nextReviewId.current}`);
      }),
    );
  }

  async function handleReviewTranscript(nextTranscript = transcript) {
    const parsed = parseFoodSpeechTranscript(nextTranscript, preferredLanguage);

    setTranscript(parsed.transcript);
    setIsResolving(true);
    setError(null);

    try {
      await resolveParsedItems(parsed.items);
    } finally {
      setIsResolving(false);
    }
  }

  async function handleSearchAgain(reviewId: string) {
    const item = reviewItems.find((reviewItem) => reviewItem.reviewId === reviewId);

    if (!item) {
      return;
    }

    const requestId = (latestSearchRequestByReviewId.current.get(reviewId) ?? 0) + 1;
    latestSearchRequestByReviewId.current.set(reviewId, requestId);
    setIsResolving(true);
    try {
      const premadeDishes = user?.uid
        ? await getPremadeDishesWithCache(user.uid).catch(() => [])
        : [];
      const [resolved] = await resolveFoodSpeechItems(
        [
          {
            ...item.parsed,
            query: item.queryInput.trim(),
          },
        ],
        {
          language: preferredLanguage,
          mealType: route.params.mealType,
          hourOfDay: new Date().getHours(),
          premadeDishes,
        },
      );

      setReviewItems((current) => {
        if (latestSearchRequestByReviewId.current.get(reviewId) !== requestId) {
          return current;
        }

        return current.map((nextItem) =>
          nextItem.reviewId === reviewId
            ? {
                ...toReviewItem(resolved, reviewId),
                gramsInput: nextItem.gramsInput,
              }
            : nextItem,
        );
      });
    } finally {
      setIsResolving(false);
    }
  }

  function updateReviewItem(reviewId: string, patch: Partial<ReviewItem>) {
    setReviewItems((current) =>
      current.map((item) => (item.reviewId === reviewId ? { ...item, ...patch } : item)),
    );
  }

  function removeReviewItem(reviewId: string) {
    latestSearchRequestByReviewId.current.delete(reviewId);
    setReviewItems((current) => current.filter((item) => item.reviewId !== reviewId));
  }

  const readyItems = reviewItems
    .map((item) => ({
      item,
      grams: parseGrams(item.gramsInput),
      match: getSelectedMatch(item),
    }))
    .filter(
      (item) =>
        item.grams !== null &&
        item.match &&
        (item.match.source === 'premade' || item.match.food.nutritionPer100g),
    );
  const canConfirm = reviewItems.length > 0 && readyItems.length === reviewItems.length;

  async function handleConfirm() {
    if (!user?.uid || !canConfirm) {
      return;
    }

    setIsSaving(true);
    try {
      await addMealsToDay({
        uid: user.uid,
        dateKey: format(new Date(), 'yyyy-MM-dd'),
        meals: readyItems.map(({ grams, match }) => {
          if (match!.source === 'premade') {
            return {
              mealType: route.params.mealType,
              source: 'premade' as const,
              dishId: match!.dish.id,
              dish: match!.dish,
              grams: grams!,
            };
          }

          const servingUnit = getMatchServingUnit(match);

          return {
            mealType: route.params.mealType,
            productId: match!.food.id,
            name: match!.food.name,
            brand: match!.food.brand,
            imageUrl: match!.food.imageUrl,
            grams: grams!,
            ...(servingUnit !== 'g' ? { servingAmount: grams!, servingUnit } : {}),
            nutritionPer100g: match!.food.nutritionPer100g!,
            source: match!.source,
          };
        }),
      });
      await Promise.all(
        readyItems.map(({ match }) =>
          match!.source === 'premade'
            ? Promise.resolve()
            : rememberLocalFood(match!.food, route.params.mealType, new Date().getHours()),
        ),
      );

      navigation.popToTop();
      navigation.getParent()?.navigate('Dashboard');
    } catch {
      setError(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  }

  if (isCheckingSupport) {
    return (
      <Screen>
        <View style={styles.feedback}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
            {t('common.loading')}
          </Text>
        </View>
      </Screen>
    );
  }

  if (!isAvailable) {
    return (
      <Screen>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            {t('meal.speechUnavailableTitle')}
          </Text>
          <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
            {t('meal.speechUnavailableBody')}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('meal.speechTitle', { mealType: t(`meal.${route.params.mealType}`) })}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('meal.speechSubtitle')}
          </Text>
        </View>

        {!hasMicrophonePermission ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              {t('meal.microphonePermissionTitle')}
            </Text>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
              {t('meal.microphonePermissionBody')}
            </Text>
            <PrimaryButton
              label={t('meal.allowMicrophone')}
              onPress={() => {
                void requestMicrophonePermission();
              }}
            />
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TextField
            accessibilityLabel={t('meal.speechTranscriptAccessibilityLabel')}
            label={t('meal.transcript')}
            multiline
            onChangeText={setTranscript}
            placeholder={t('meal.speechTranscriptPlaceholder')}
            value={transcript}
          />
          {isListening ? (
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
              {partialTranscript || t('meal.speechListening')}
            </Text>
          ) : null}
          {!isListening && transcriptAlternatives.length > 0 ? (
            <View style={styles.alternatives}>
              <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
                {t('meal.transcriptAlternatives')}
              </Text>
              {transcriptAlternatives.map((alternative) => (
                <Pressable
                  key={alternative}
                  accessibilityRole="button"
                  onPress={() => {
                    setTranscript(alternative);
                    void handleReviewTranscript(alternative);
                  }}
                  style={[styles.alternativeButton, { borderColor: colors.border }]}
                >
                  <Text style={[styles.cardBody, { color: colors.textPrimary }]}>
                    {alternative}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.buttonRow}>
            {isListening ? (
              <>
                <PrimaryButton
                  label={t('meal.stopSpeaking')}
                  onPress={() => {
                    void handleStopListening();
                  }}
                  style={styles.flexButton}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void handleCancelListening();
                  }}
                  style={[styles.secondaryButton, { borderColor: colors.border }]}
                >
                  <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                    {t('common.cancel')}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <PrimaryButton
                  disabled={!hasMicrophonePermission}
                  label={t('meal.startSpeaking')}
                  onPress={() => {
                    void handleStartListening();
                  }}
                  style={styles.flexButton}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void handleReviewTranscript();
                  }}
                  style={[styles.secondaryButton, { borderColor: colors.border }]}
                >
                  <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                    {t('meal.reviewTranscript')}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </View>

        {error ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.error }]}>
            <Text style={[styles.cardBody, { color: colors.error }]}>{error}</Text>
          </View>
        ) : null}

        {guidance ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{guidance.title}</Text>
            <Text style={[styles.cardBody, { color: colors.textSecondary }]}>{guidance.body}</Text>
            <PrimaryButton
              label={guidance.actionLabel}
              onPress={() => {
                void handleGuidanceAction();
              }}
            />
          </View>
        ) : null}

        {isResolving ? (
          <View style={styles.feedback}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
              {t('meal.speechResolving')}
            </Text>
          </View>
        ) : null}

        {reviewItems.length > 0 ? (
          <View style={styles.reviewStack}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t('meal.detectedItems')}
            </Text>
            {reviewItems.map((item) => {
              const selectedMatch = getSelectedMatch(item);

              return (
                <View
                  key={item.reviewId}
                  style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.cardHeader}>
                    <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                      {item.queryInput || item.parsed.rawText}
                    </Text>
                    <Text
                      style={[
                        styles.statusText,
                        { color: selectedMatch ? colors.success : colors.error },
                      ]}
                    >
                      {selectedMatch ? t('meal.matched') : t('meal.needsAttention')}
                    </Text>
                  </View>
                  <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
                    {t('meal.detectedPhrase', { phrase: item.parsed.rawText })}
                  </Text>
                  <TextField
                    label={t('meal.speechFoodName')}
                    onChangeText={(value) => updateReviewItem(item.reviewId, { queryInput: value })}
                    value={item.queryInput}
                  />
                  <TextField
                    keyboardType="number-pad"
                    label={t('meal.portionWithUnit', {
                      unit: t(`common.${getMatchServingUnit(selectedMatch)}`),
                    })}
                    onChangeText={(value) => updateReviewItem(item.reviewId, { gramsInput: value })}
                    value={item.gramsInput}
                  />
                  {selectedMatch ? (
                    <View style={styles.selectedMatch}>
                      <Text style={[styles.matchTitle, { color: colors.textPrimary }]}>
                        {getMatchName(selectedMatch)}
                      </Text>
                      <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
                        {t(getSourceLabelKey(selectedMatch.source))}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.cardBody, { color: colors.error }]}>
                      {t('meal.speechNoMatch')}
                    </Text>
                  )}
                  {item.matches.length > 1 ? (
                    <View style={styles.alternatives}>
                      <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
                        {t('meal.alternatives')}
                      </Text>
                      {item.matches.map((match, matchIndex) => (
                        <Pressable
                          key={`${getMatchKey(match)}-${matchIndex}`}
                          accessibilityRole="button"
                          onPress={() => {
                            const patch: Partial<ReviewItem> = {
                              selectedMatchIndex: matchIndex,
                              selectedMatch: match,
                              status: 'matched',
                            };

                            if (item.parsed.quantity.kind !== 'grams') {
                              patch.gramsInput = String(getInitialGrams(item, match));
                            }

                            updateReviewItem(item.reviewId, patch);
                          }}
                          style={[
                            styles.alternativeButton,
                            {
                              borderColor:
                                item.selectedMatchIndex === matchIndex
                                  ? colors.primary
                                  : colors.border,
                            },
                          ]}
                        >
                          <Text style={[styles.cardBody, { color: colors.textPrimary }]}>
                            {getMatchName(match)}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <View style={styles.buttonRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void handleSearchAgain(item.reviewId);
                      }}
                      style={[styles.secondaryButton, { borderColor: colors.border }]}
                    >
                      <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                        {t('meal.searchAgain')}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => removeReviewItem(item.reviewId)}
                      style={[styles.secondaryButton, { borderColor: colors.error }]}
                    >
                      <Text style={[styles.secondaryButtonText, { color: colors.error }]}>
                        {t('meal.removeItem')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
            <PrimaryButton
              disabled={!canConfirm}
              isLoading={isSaving}
              label={t('meal.speechAddItems', { count: reviewItems.length })}
              onPress={() => {
                void handleConfirm();
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function getLanguageGuidance(languageTag: string, t: (key: string) => string): SpeechGuidance {
  if (languageTag.toLowerCase().startsWith('ru')) {
    return {
      title: t('meal.speechRussianModelTitle'),
      body: t('meal.speechRussianModelBody'),
      actionLabel: t('meal.installSpeechLanguage'),
      languageTag,
    };
  }

  return {
    title: t('meal.speechLanguageModelTitle'),
    body: t('meal.speechLanguageModelBody'),
    actionLabel: t('meal.openSpeechSettings'),
    languageTag,
  };
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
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
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flexButton: {
    flex: 1,
  },
  secondaryButton: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  feedback: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  feedbackText: {
    fontSize: 14,
    lineHeight: 20,
  },
  reviewStack: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  selectedMatch: {
    gap: spacing.xs,
  },
  matchTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  alternatives: {
    gap: spacing.sm,
  },
  alternativeButton: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
});

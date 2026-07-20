import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { calculateDailyGoals } from '../../calc/engine';
import { AppConfirmDialog } from '../../components/AppConfirmDialog';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { SegmentedToggle } from '../../components/SegmentedToggle';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { updateCurrentProfileGoals } from '../../services/profile';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import type { GoalDirection, UserGoalOverrides, UserGoalTargets } from '../../types/firestore';
import {
  applyGoalOverrides,
  normalizeGoalOverrides,
  shouldPromptGoalRecalculation,
} from '../../utils/goals';

function parseRequiredPositiveNumber(value: string): number | null {
  const parsed = Number(value.replace(',', '.').trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseOptionalPositiveNumber(value: string): number | null {
  if (!value.trim()) {
    return null;
  }

  return parseRequiredPositiveNumber(value);
}

interface GoalSnapshot {
  weightKg: number | null;
  desiredWeightKg: number | null;
  paceKgPerWeek: number | null;
  goalDirection: GoalDirection;
  overrides: UserGoalOverrides;
}

function normalizeWeight(value: number | null): number | null {
  return value === null ? null : Math.round(value * 10) / 10;
}

function normalizePace(value: number | null, goalDirection: GoalDirection): number | null {
  if (goalDirection === 'maintain') {
    return 0;
  }
  return value === null ? null : Math.max(Number(value.toFixed(2)), 0);
}

function buildGoalSnapshot({
  weightKg,
  desiredWeightKg,
  paceKgPerWeek,
  goalDirection,
  overrides,
}: {
  weightKg: number | null;
  desiredWeightKg: number | null;
  paceKgPerWeek: number | null;
  goalDirection: GoalDirection;
  overrides?: Partial<UserGoalOverrides> | null;
}): GoalSnapshot {
  return {
    weightKg: normalizeWeight(weightKg),
    desiredWeightKg: normalizeWeight(desiredWeightKg),
    paceKgPerWeek: normalizePace(paceKgPerWeek, goalDirection),
    goalDirection,
    overrides: normalizeGoalOverrides(overrides),
  };
}

function areGoalSnapshotsEqual(left: GoalSnapshot, right: GoalSnapshot): boolean {
  return (
    left.weightKg === right.weightKg &&
    left.desiredWeightKg === right.desiredWeightKg &&
    left.paceKgPerWeek === right.paceKgPerWeek &&
    left.goalDirection === right.goalDirection &&
    left.overrides.calories === right.overrides.calories &&
    left.overrides.proteinGrams === right.overrides.proteinGrams &&
    left.overrides.fatGrams === right.overrides.fatGrams &&
    left.overrides.carbsGrams === right.overrides.carbsGrams
  );
}

function GoalStatCard({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();

  return (
    <View
      style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.textPrimary }]}>{value}</Text>
    </View>
  );
}

function MacroRow({
  label,
  grams,
  percentage,
}: {
  label: string;
  grams: number;
  percentage: number;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.macroRow}>
      <Text style={[styles.macroLabel, { color: colors.textPrimary }]}>{label}</Text>
      <Text style={[styles.macroMeta, { color: colors.textSecondary }]}>
        {`${grams}${' '}${t('common.g')} · ${percentage}%`}
      </Text>
    </View>
  );
}

type Props = NativeStackScreenProps<MoreStackParamList, 'Goals'>;

export function GoalsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const setCurrentProfile = useAuthStore((state) => state.setCurrentProfile);
  const [isSaving, setIsSaving] = React.useState(false);
  const [currentWeight, setCurrentWeight] = React.useState('');
  const [desiredWeight, setDesiredWeight] = React.useState('');
  const [pace, setPace] = React.useState('');
  const [goalDirection, setGoalDirection] = React.useState<GoalDirection>('maintain');
  const [caloriesOverride, setCaloriesOverride] = React.useState('');
  const [proteinOverride, setProteinOverride] = React.useState('');
  const [fatOverride, setFatOverride] = React.useState('');
  const [carbsOverride, setCarbsOverride] = React.useState('');
  const [initialSnapshot, setInitialSnapshot] = React.useState<GoalSnapshot | null>(null);
  const [isRecalculationDialogVisible, setIsRecalculationDialogVisible] = React.useState(false);

  React.useEffect(() => {
    if (!currentProfile) {
      return;
    }

    setCurrentWeight(String(currentProfile.weightKg));
    setDesiredWeight(String(currentProfile.desiredWeightKg ?? currentProfile.weightKg));
    setPace(String(currentProfile.paceKgPerWeek));
    setGoalDirection(currentProfile.goalDirection);
    setCaloriesOverride(currentProfile.goalOverrides?.calories?.toString() ?? '');
    setProteinOverride(currentProfile.goalOverrides?.proteinGrams?.toString() ?? '');
    setFatOverride(currentProfile.goalOverrides?.fatGrams?.toString() ?? '');
    setCarbsOverride(currentProfile.goalOverrides?.carbsGrams?.toString() ?? '');
    setInitialSnapshot(
      buildGoalSnapshot({
        weightKg: currentProfile.weightKg,
        desiredWeightKg: currentProfile.desiredWeightKg ?? currentProfile.weightKg,
        paceKgPerWeek: currentProfile.paceKgPerWeek,
        goalDirection: currentProfile.goalDirection,
        overrides: currentProfile.goalOverrides,
      }),
    );
  }, [currentProfile]);

  if (!currentProfile) {
    return (
      <Screen>
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
            {t('common.loading')}
          </Text>
          <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
            {t('goals.loadingBody')}
          </Text>
        </View>
      </Screen>
    );
  }

  const parsedCurrentWeight = parseRequiredPositiveNumber(currentWeight);
  const parsedDesiredWeight = parseRequiredPositiveNumber(desiredWeight);
  const parsedPace = goalDirection === 'maintain' ? 0 : parseRequiredPositiveNumber(pace);
  const parsedOverrides = normalizeGoalOverrides({
    calories: parseOptionalPositiveNumber(caloriesOverride),
    proteinGrams: parseOptionalPositiveNumber(proteinOverride),
    fatGrams: parseOptionalPositiveNumber(fatOverride),
    carbsGrams: parseOptionalPositiveNumber(carbsOverride),
  });
  const draftSnapshot = buildGoalSnapshot({
    weightKg: parsedCurrentWeight,
    desiredWeightKg: parsedDesiredWeight,
    paceKgPerWeek: parsedPace,
    goalDirection,
    overrides: parsedOverrides,
  });
  const isDirty =
    initialSnapshot !== null && !areGoalSnapshotsEqual(initialSnapshot, draftSnapshot);

  const computedGoals: UserGoalTargets | null =
    parsedCurrentWeight && parsedDesiredWeight && (goalDirection === 'maintain' || parsedPace)
      ? calculateDailyGoals({
          sex: currentProfile.sex,
          age: currentProfile.age,
          weightKg: parsedCurrentWeight,
          heightCm: currentProfile.heightCm,
          goalDirection,
          paceKgPerWeek: goalDirection === 'maintain' ? 0 : (parsedPace ?? 0),
          activityLevel: currentProfile.activityLevel,
        })
      : null;
  const effectiveGoals = computedGoals ? applyGoalOverrides(computedGoals, parsedOverrides) : null;
  const macroPercentages = effectiveGoals
    ? {
        protein:
          effectiveGoals.calories > 0
            ? Math.round((effectiveGoals.proteinGrams * 4 * 100) / effectiveGoals.calories)
            : 0,
        fat:
          effectiveGoals.calories > 0
            ? Math.round((effectiveGoals.fatGrams * 9 * 100) / effectiveGoals.calories)
            : 0,
        carbs:
          effectiveGoals.calories > 0
            ? Math.round((effectiveGoals.carbsGrams * 4 * 100) / effectiveGoals.calories)
            : 0,
      }
    : null;

  const persist = async (): Promise<boolean> => {
    if (!user?.uid || !parsedCurrentWeight || !parsedDesiredWeight) {
      Alert.alert(t('goals.invalidWeights'));
      return false;
    }

    if (goalDirection !== 'maintain' && !parsedPace) {
      Alert.alert(t('goals.invalidPace'));
      return false;
    }

    const nextOverrides: Partial<UserGoalOverrides> = {
      calories: parseOptionalPositiveNumber(caloriesOverride),
      proteinGrams: parseOptionalPositiveNumber(proteinOverride),
      fatGrams: parseOptionalPositiveNumber(fatOverride),
      carbsGrams: parseOptionalPositiveNumber(carbsOverride),
    };

    try {
      setIsSaving(true);
      const nextProfile = await updateCurrentProfileGoals(user.uid, currentProfile, {
        weightKg: parsedCurrentWeight,
        desiredWeightKg: parsedDesiredWeight,
        goalDirection,
        paceKgPerWeek: goalDirection === 'maintain' ? 0 : (parsedPace ?? 0),
        goalOverrides: nextOverrides,
      });

      setCurrentProfile(nextProfile);
      setInitialSnapshot(
        buildGoalSnapshot({
          weightKg: nextProfile.weightKg,
          desiredWeightKg: nextProfile.desiredWeightKg ?? nextProfile.weightKg,
          paceKgPerWeek: nextProfile.paceKgPerWeek,
          goalDirection: nextProfile.goalDirection,
          overrides: nextProfile.goalOverrides,
        }),
      );
      Alert.alert(t('goals.savedTitle'), t('goals.savedBody'));
      return true;
    } catch {
      Alert.alert(t('errors.generic'));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = () => {
    if (!parsedCurrentWeight) {
      Alert.alert(t('goals.invalidWeights'));
      return;
    }

    if (shouldPromptGoalRecalculation(currentProfile.weightKg, parsedCurrentWeight)) {
      setIsRecalculationDialogVisible(true);
      return;
    }

    void persist();
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('more.goals')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('goals.subtitle')}
          </Text>
        </View>

        <View style={styles.statsGrid}>
          <GoalStatCard
            label={t('goals.startingWeight')}
            value={`${currentProfile.startingWeightKg ?? currentProfile.weightKg} ${t('common.kg')}`}
          />
          <GoalStatCard
            label={t('goals.lastWeighIn')}
            value={format(
              new Date(currentProfile.lastWeighInAt ?? new Date().toISOString()),
              'MMM d',
            )}
          />
        </View>

        <PrimaryButton
          accessibilityLabel={t('weight.manualEntryTitle')}
          label={t('weight.manualEntryTitle')}
          onPress={() => navigation.navigate('ManualWeightEntry')}
        />

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('goals.weightSection')}
          </Text>
          <TextField
            keyboardType="decimal-pad"
            label={t('goals.currentWeight')}
            onChangeText={setCurrentWeight}
            placeholder="75"
            value={currentWeight}
          />
          <TextField
            keyboardType="decimal-pad"
            label={t('goals.desiredWeight')}
            onChangeText={setDesiredWeight}
            placeholder="70"
            value={desiredWeight}
          />
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('goals.goalSection')}
          </Text>
          <SegmentedToggle<GoalDirection>
            options={[
              { label: t('onboarding.lose'), value: 'lose' },
              { label: t('onboarding.maintain'), value: 'maintain' },
              { label: t('onboarding.gain'), value: 'gain' },
            ]}
            value={goalDirection}
            onChange={setGoalDirection}
          />
          {goalDirection !== 'maintain' ? (
            <TextField
              keyboardType="decimal-pad"
              label={t('goals.weeklyPace')}
              onChangeText={setPace}
              placeholder="0.5"
              value={pace}
            />
          ) : null}
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.sectionHeader}>
            <View style={styles.sectionCopy}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t('goals.overrideTitle')}
              </Text>
              <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
                {t('goals.overrideBody')}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setCaloriesOverride('');
                setProteinOverride('');
                setFatOverride('');
                setCarbsOverride('');
              }}
            >
              <Text style={[styles.resetText, { color: colors.primary }]}>
                {t('goals.resetOverrides')}
              </Text>
            </Pressable>
          </View>
          <TextField
            keyboardType="number-pad"
            label={t('goals.caloriesTarget')}
            onChangeText={setCaloriesOverride}
            placeholder={
              currentProfile.computedGoals?.calories?.toString() ??
              currentProfile.goals.calories.toString()
            }
            value={caloriesOverride}
          />
          <TextField
            keyboardType="number-pad"
            label={t('onboarding.protein')}
            onChangeText={setProteinOverride}
            placeholder={
              currentProfile.computedGoals?.proteinGrams?.toString() ??
              currentProfile.goals.proteinGrams.toString()
            }
            value={proteinOverride}
          />
          <TextField
            keyboardType="number-pad"
            label={t('onboarding.fat')}
            onChangeText={setFatOverride}
            placeholder={
              currentProfile.computedGoals?.fatGrams?.toString() ??
              currentProfile.goals.fatGrams.toString()
            }
            value={fatOverride}
          />
          <TextField
            keyboardType="number-pad"
            label={t('onboarding.carbs')}
            onChangeText={setCarbsOverride}
            placeholder={
              currentProfile.computedGoals?.carbsGrams?.toString() ??
              currentProfile.goals.carbsGrams.toString()
            }
            value={carbsOverride}
          />
        </View>

        {effectiveGoals && macroPercentages ? (
          <View
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t('goals.previewTitle')}
            </Text>
            <Text style={[styles.previewCalories, { color: colors.primary }]}>
              {t('goals.previewCalories', { calories: effectiveGoals.calories })}
            </Text>
            <MacroRow
              label={t('onboarding.protein')}
              grams={effectiveGoals.proteinGrams}
              percentage={macroPercentages.protein}
            />
            <MacroRow
              label={t('onboarding.fat')}
              grams={effectiveGoals.fatGrams}
              percentage={macroPercentages.fat}
            />
            <MacroRow
              label={t('onboarding.carbs')}
              grams={effectiveGoals.carbsGrams}
              percentage={macroPercentages.carbs}
            />
            <Text style={[styles.previewWater, { color: colors.textSecondary }]}>
              {t('goals.previewWater', { waterMl: effectiveGoals.waterMl })}
            </Text>
          </View>
        ) : null}

        {isDirty ? (
          <PrimaryButton label={t('auth.save')} onPress={handleSave} isLoading={isSaving} />
        ) : null}
      </ScrollView>
      <AppConfirmDialog
        body={t('goals.recalculateBody')}
        cancelLabel={t('common.cancel')}
        onClose={() => setIsRecalculationDialogVisible(false)}
        primaryAction={{
          label: t('goals.recalculateConfirm'),
          onPress: async () => {
            if (await persist()) {
              setIsRecalculationDialogVisible(false);
            }
          },
        }}
        title={t('goals.recalculateTitle')}
        visible={isRecalculationDialogVisible}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  hero: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  emptyCard: {
    marginTop: spacing.md,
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
  statsGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  statCaption: {
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sectionCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sectionBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  resetText: {
    fontSize: 14,
    fontWeight: '700',
  },
  previewCalories: {
    fontSize: 24,
    fontWeight: '800',
  },
  macroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  macroLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  macroMeta: {
    fontSize: 14,
    fontWeight: '600',
  },
  previewWater: {
    fontSize: 14,
    lineHeight: 20,
  },
});

import React from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  addDays,
  addMonths,
  format,
  isSameDay,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Screen } from '../../components/Screen';
import { SegmentedToggle } from '../../components/SegmentedToggle';
import { TextField } from '../../components/TextField';
import { useTranslation } from '../../i18n';
import {
  addWeightEntry,
  getDefaultWeightDateKey,
  getLatestWeight,
  isValidDateKey,
} from '../../services/weights';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { roundWeightKg } from '../../utils/goals';

type WeightUnit = 'kg' | 'lb';

function kgToLb(weightKg: number): number {
  return Math.round((weightKg / 0.45359237) * 10) / 10;
}

function valueToKg(value: string, unit: WeightUnit): number | null {
  const normalized = Number(value.replace(',', '.'));
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return null;
  }

  return roundWeightKg(unit === 'kg' ? normalized : normalized * 0.45359237);
}

function dateKeyToDate(dateKey: string): Date {
  return isValidDateKey(dateKey) ? parseISO(dateKey) : new Date();
}

function DatePickerSheet({
  visible,
  selectedDateKey,
  onClose,
  onSelect,
}: {
  visible: boolean;
  selectedDateKey: string;
  onClose: () => void;
  onSelect: (dateKey: string) => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const selectedDate = dateKeyToDate(selectedDateKey);
  const [visibleMonth, setVisibleMonth] = React.useState(startOfMonth(selectedDate));

  React.useEffect(() => {
    if (visible) {
      setVisibleMonth(startOfMonth(selectedDate));
    }
  }, [selectedDateKey, visible]);

  const firstCalendarDate = startOfWeek(startOfMonth(visibleMonth), { weekStartsOn: 1 });
  const calendarDays = Array.from({ length: 42 }, (_, index) => addDays(firstCalendarDate, index));

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.calendarHeader}>
            <Pressable
              accessibilityLabel={t('weight.previousMonth')}
              accessibilityRole="button"
              onPress={() => setVisibleMonth((month) => subMonths(month, 1))}
              style={({ pressed }) => [styles.monthButton, pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.monthButtonText, { color: colors.primary }]}>‹</Text>
            </Pressable>
            <Text style={[styles.monthTitle, { color: colors.textPrimary }]}>
              {format(visibleMonth, 'MMMM yyyy')}
            </Text>
            <Pressable
              accessibilityLabel={t('weight.nextMonth')}
              accessibilityRole="button"
              onPress={() => setVisibleMonth((month) => addMonths(month, 1))}
              style={({ pressed }) => [styles.monthButton, pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.monthButtonText, { color: colors.primary }]}>›</Text>
            </Pressable>
          </View>

          <View style={styles.weekdayRow}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <Text key={day} style={[styles.weekday, { color: colors.textSecondary }]}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {calendarDays.map((day) => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const isSelected = isSameDay(day, selectedDate);
              const isOutsideMonth = day.getMonth() !== visibleMonth.getMonth();

              return (
                <Pressable
                  key={dateKey}
                  accessibilityLabel={format(day, 'MMMM d, yyyy')}
                  accessibilityRole="button"
                  onPress={() => {
                    onSelect(dateKey);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.dayButton,
                    isSelected && { backgroundColor: colors.primary },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      {
                        color: isSelected
                          ? colors.surface
                          : isOutsideMonth
                            ? colors.textSecondary
                            : colors.textPrimary,
                        opacity: isOutsideMonth && !isSelected ? 0.55 : 1,
                      },
                    ]}
                  >
                    {format(day, 'd')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.cancelButton,
              { backgroundColor: colors.surfaceElevated, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.cancelLabel, { color: colors.primary }]}>
              {t('common.cancel')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function ManualWeightEntryScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const setCurrentProfile = useAuthStore((state) => state.setCurrentProfile);
  const [dateKey, setDateKey] = React.useState(getDefaultWeightDateKey());
  const [unit, setUnit] = React.useState<WeightUnit>('kg');
  const [value, setValue] = React.useState(
    currentProfile?.weightKg ? String(roundWeightKg(currentProfile.weightKg)) : '',
  );
  const [dateError, setDateError] = React.useState<string | undefined>();
  const [weightError, setWeightError] = React.useState<string | undefined>();
  const [isSaving, setIsSaving] = React.useState(false);
  const [isCalendarVisible, setIsCalendarVisible] = React.useState(false);

  const handleUnitChange = (nextUnit: WeightUnit) => {
    const currentKg = valueToKg(value, unit);
    setUnit(nextUnit);
    if (currentKg) {
      setValue(String(nextUnit === 'kg' ? currentKg : kgToLb(currentKg)));
    }
  };

  const handleSave = async () => {
    if (!user?.uid) {
      return;
    }

    const trimmedDate = dateKey.trim();
    const weightKg = valueToKg(value, unit);

    if (!isValidDateKey(trimmedDate)) {
      setDateError(t('weight.invalidDate'));
      return;
    }

    if (!weightKg) {
      setWeightError(t('weight.invalidWeight'));
      return;
    }

    setIsSaving(true);
    try {
      await addWeightEntry(user.uid, {
        dateKey: trimmedDate,
        weightKg,
      });
      const latestEntry = await getLatestWeight(user.uid);

      if (currentProfile && latestEntry) {
        setCurrentProfile({
          ...currentProfile,
          weightKg: latestEntry.weightKg,
          lastWeighInAt: latestEntry.date,
          updatedAt: latestEntry.createdAt,
        });
      }

      navigation.goBack();
    } catch {
      Alert.alert(t('weight.manualEntryTitle'), t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('weight.manualEntryTitle')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t('weight.manualEntryBody')}
          </Text>
        </View>

        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.dateField}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              {t('weight.dateLabel')}
            </Text>
            <Pressable
              accessibilityLabel={t('weight.dateLabel')}
              accessibilityRole="button"
              onPress={() => {
                setDateError(undefined);
                setIsCalendarVisible(true);
              }}
              style={({ pressed }) => [
                styles.dateButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: dateError ? colors.error : colors.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.dateButtonText, { color: colors.textPrimary }]}>
                {format(dateKeyToDate(dateKey), 'MMM d, yyyy')}
              </Text>
              <Text style={[styles.dateButtonMeta, { color: colors.textSecondary }]}>
                {dateKey}
              </Text>
            </Pressable>
            {dateError ? (
              <Text style={[styles.error, { color: colors.error }]}>{dateError}</Text>
            ) : null}
          </View>
          <DatePickerSheet
            visible={isCalendarVisible}
            selectedDateKey={dateKey}
            onClose={() => setIsCalendarVisible(false)}
            onSelect={(nextDateKey) => {
              setDateKey(nextDateKey);
              setDateError(undefined);
            }}
          />
          <TextField
            accessibilityLabel={t('weight.valueLabel')}
            error={weightError}
            keyboardType="decimal-pad"
            label={t('weight.valueLabel')}
            onChangeText={(nextValue) => {
              setValue(nextValue);
              setWeightError(undefined);
            }}
            placeholder={unit === 'kg' ? '82.0' : '180.8'}
            value={value}
          />
          <SegmentedToggle
            value={unit}
            onChange={handleUnitChange}
            options={[
              { label: t('weight.kg'), value: 'kg' },
              { label: t('weight.lb'), value: 'lb' },
            ]}
          />
        </View>

        <PrimaryButton
          accessibilityLabel={t('weight.saveManualEntry')}
          label={t('weight.saveManualEntry')}
          onPress={() => void handleSave()}
          isLoading={isSaving}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.md,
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
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  dateField: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dateButton: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    justifyContent: 'center',
    gap: 2,
  },
  dateButtonText: {
    fontSize: 17,
    fontWeight: '700',
  },
  dateButtonMeta: {
    fontSize: 13,
    fontWeight: '500',
  },
  error: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  calendarHeader: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthButtonText: {
    fontSize: 34,
    fontWeight: '500',
    lineHeight: 38,
  },
  monthTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayButton: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  dayText: {
    fontSize: 16,
    fontWeight: '700',
  },
  cancelButton: {
    borderRadius: radius.md,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLabel: {
    fontSize: 17,
    fontWeight: '600',
  },
});

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, format, startOfWeek } from 'date-fns';
import { enUS, he, ru } from 'date-fns/locale';
import { useTranslation } from '../i18n';
import type { WeekDaySummary } from '../services/dashboard';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

const DATE_LOCALES = { en: enUS, he, ru };

interface WeekStripProps {
  selectedDate: Date;
  weekStart: 'sunday' | 'monday';
  calorieTarget: number;
  daySummaries: WeekDaySummary[];
  onSelectDate: (date: Date) => void;
}

export function WeekStrip({
  selectedDate,
  weekStart,
  calorieTarget,
  daySummaries,
  onSelectDate,
}: WeekStripProps) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const direction = i18n.dir(i18n.resolvedLanguage ?? i18n.language);
  const language = i18n.resolvedLanguage?.split('-')[0] as keyof typeof DATE_LOCALES | undefined;
  const dateLocale = language ? DATE_LOCALES[language] : enUS;
  const weekBase = startOfWeek(selectedDate, { weekStartsOn: weekStart === 'monday' ? 1 : 0 });
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekBase, index));
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const summaryMap = new Map(daySummaries.map((day) => [day.date, day.calories]));
  const maxCalories = Math.max(calorieTarget, ...daySummaries.map((day) => day.calories), 1);

  return (
    <View style={[styles.row, { direction }]}>
      {days.map((day) => {
        const dayKey = format(day, 'yyyy-MM-dd');
        const isSelected = dayKey === format(selectedDate, 'yyyy-MM-dd');
        const isToday = dayKey === todayKey;
        const calories = summaryMap.get(dayKey) ?? 0;
        const fillRatio = Math.min(calories / maxCalories, 1);

        return (
          <Pressable
            key={dayKey}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelectDate(day)}
            style={[
              styles.day,
              {
                backgroundColor: isSelected ? colors.primary : colors.surface,
                // Today gets a subtle primary ring when not selected
                borderWidth: isToday && !isSelected ? 1.5 : 0,
                borderColor: isToday && !isSelected ? `${colors.primary}66` : 'transparent',
              },
            ]}
          >
            {/* Day name */}
            <Text
              style={[
                styles.weekday,
                { color: isSelected ? 'rgba(255,255,255,0.75)' : colors.textSecondary },
              ]}
            >
              {format(day, 'EEEEEE', { locale: dateLocale }).toUpperCase()}
            </Text>

            {/* Mini calorie bar */}
            <View
              style={[
                styles.barTrack,
                {
                  backgroundColor: isSelected ? 'rgba(255,255,255,0.22)' : colors.background,
                },
              ]}
            >
              <View
                style={[
                  styles.barFill,
                  {
                    backgroundColor: isSelected ? '#FFFFFF' : colors.secondary,
                    height: `${Math.max(fillRatio * 100, calories > 0 ? 14 : 0)}%`,
                  },
                ]}
              />
            </View>

            {/* Day number */}
            <Text
              style={[
                styles.date,
                {
                  color: isSelected ? '#FFFFFF' : isToday ? colors.primary : colors.textPrimary,
                },
              ]}
            >
              {format(day, 'd')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
  },
  day: {
    flex: 1,
    minHeight: 104,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  weekday: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  date: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  barTrack: {
    width: 14,
    height: 36,
    borderRadius: 999,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 999,
    minHeight: 0,
  },
});

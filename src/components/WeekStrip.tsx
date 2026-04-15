import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, format, startOfWeek } from 'date-fns';
import type { WeekDaySummary } from '../services/dashboard';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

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
  const weekBase = startOfWeek(selectedDate, { weekStartsOn: weekStart === 'monday' ? 1 : 0 });
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekBase, index));
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const summaryMap = new Map(daySummaries.map((day) => [day.date, day.calories]));
  const maxCalories = Math.max(calorieTarget, ...daySummaries.map((day) => day.calories), 1);

  return (
    <View style={styles.row}>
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
                borderColor: isToday ? colors.secondary : colors.border,
              },
            ]}
          >
            <Text
              style={[styles.weekday, { color: isSelected ? '#FFFFFF' : colors.textSecondary }]}
            >
              {format(day, 'EEE')}
            </Text>
            <View
              style={[
                styles.barTrack,
                {
                  backgroundColor: isSelected ? 'rgba(255,255,255,0.18)' : colors.background,
                },
              ]}
            >
              <View
                style={[
                  styles.barFill,
                  {
                    backgroundColor: isSelected ? '#FFFFFF' : colors.secondary,
                    height: `${Math.max(fillRatio * 100, calories > 0 ? 12 : 0)}%`,
                  },
                ]}
              />
            </View>
            <Text style={[styles.date, { color: isSelected ? '#FFFFFF' : colors.textPrimary }]}>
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
    gap: spacing.sm,
  },
  day: {
    flex: 1,
    minHeight: 112,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  weekday: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  date: {
    fontSize: 18,
    fontWeight: '800',
  },
  barTrack: {
    width: 18,
    height: 42,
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

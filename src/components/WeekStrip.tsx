import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, format, startOfWeek } from 'date-fns';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';

interface WeekStripProps {
  selectedDate: Date;
  weekStart: 'sunday' | 'monday';
  onSelectDate: (date: Date) => void;
}

export function WeekStrip({ selectedDate, weekStart, onSelectDate }: WeekStripProps) {
  const { colors } = useTheme();
  const weekBase = startOfWeek(selectedDate, { weekStartsOn: weekStart === 'monday' ? 1 : 0 });
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekBase, index));
  const todayKey = format(new Date(), 'yyyy-MM-dd');

  return (
    <View style={styles.row}>
      {days.map((day) => {
        const dayKey = format(day, 'yyyy-MM-dd');
        const isSelected = dayKey === format(selectedDate, 'yyyy-MM-dd');
        const isToday = dayKey === todayKey;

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
    minHeight: 76,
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
});

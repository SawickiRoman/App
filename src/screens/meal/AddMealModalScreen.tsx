import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import type { MealType } from '../../types/firestore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<AddMealStackParamList, 'AddMealModal'>;

const mealTypes: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const sourceOptions: { key: 'search' | 'barcode' | 'premade' }[] = [
  { key: 'search' },
  { key: 'barcode' },
  { key: 'premade' },
];

export function AddMealModalScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [selectedMealType, setSelectedMealType] = React.useState<MealType>('breakfast');

  return (
    <Screen>
      <View style={styles.content}>
        <View style={styles.section}>
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
            {t('meal.pickMealType')}
          </Text>
          <View style={styles.grid}>
            {mealTypes.map((mealType) => {
              const selected = selectedMealType === mealType;

              return (
                <Pressable
                  key={mealType}
                  accessibilityRole="button"
                  onPress={() => setSelectedMealType(mealType)}
                  style={[
                    styles.choiceCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.choiceTitle,
                      { color: selected ? colors.primary : colors.textPrimary },
                    ]}
                  >
                    {t(`meal.${mealType}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
            {t('meal.pickSource')}
          </Text>
          <View style={styles.stack}>
            {sourceOptions.map((source) => (
              <Pressable
                key={source.key}
                accessibilityRole="button"
                onPress={() => {
                  if (source.key === 'search') {
                    navigation.navigate('SearchFood', { mealType: selectedMealType });
                    return;
                  }

                  if (source.key === 'barcode') {
                    navigation.navigate('BarcodeScan', { mealType: selectedMealType });
                    return;
                  }

                  navigation.navigate('PremadeList', { mealType: selectedMealType });
                }}
                style={[
                  styles.sourceCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={styles.sourceCopy}>
                  <Text style={[styles.sourceTitle, { color: colors.textPrimary }]}>
                    {t(`meal.${source.key}`)}
                  </Text>
                  <Text style={[styles.sourceBody, { color: colors.textSecondary }]}>
                    {t(
                      source.key === 'search'
                        ? 'meal.searchReady'
                        : source.key === 'barcode'
                          ? 'meal.barcodeReady'
                          : 'meal.premadeReady',
                    )}
                  </Text>
                </View>
                <Text style={[styles.sourceArrow, { color: colors.primary }]}>+</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingTop: spacing.md,
    gap: spacing.xl,
  },
  section: {
    gap: spacing.md,
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  choiceCard: {
    width: '47%',
    minHeight: 80,
    borderWidth: 1,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  choiceTitle: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  stack: {
    gap: spacing.md,
  },
  sourceCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sourceCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  sourceTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sourceBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  sourceArrow: {
    fontSize: 28,
    fontWeight: '300',
  },
});

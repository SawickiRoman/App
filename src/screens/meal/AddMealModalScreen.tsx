import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { ProductWalkthroughTarget } from '../../features/productWalkthrough/ProductWalkthroughTarget';
import { useProductWalkthroughStore } from '../../features/productWalkthrough/productWalkthroughStore';
import { useProductWalkthroughScrollPreparation } from '../../features/productWalkthrough/useProductWalkthroughScrollPreparation';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import type { MealType } from '../../types/firestore';

type Props = NativeStackScreenProps<AddMealStackParamList, 'AddMealModal'>;

const mealTypes: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const sourceOptions: { key: 'search' | 'barcode' | 'speech' | 'premade' }[] = [
  { key: 'search' },
  { key: 'barcode' },
  { key: 'speech' },
  { key: 'premade' },
];

const ADD_WALKTHROUGH_SCROLL_STEPS = [4, 5] as const;

export function AddMealModalScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const isFocused = useIsFocused();
  const activeStep = useProductWalkthroughStore((state) => state.activeStep);
  const isPreparingStep = useProductWalkthroughStore((state) => state.isPreparingStep);
  const markStepPrepared = useProductWalkthroughStore((state) => state.markStepPrepared);
  const [selectedMealType, setSelectedMealType] = React.useState<MealType>('breakfast');
  const [sourceSectionY, setSourceSectionY] = React.useState(0);
  const [methodsY, setMethodsY] = React.useState<number | null>(null);
  const [speechY, setSpeechY] = React.useState<number | null>(null);
  const targetY =
    activeStep === 4
      ? methodsY === null
        ? null
        : sourceSectionY + methodsY
      : activeStep === 5 && methodsY !== null && speechY !== null
        ? sourceSectionY + methodsY + speechY
        : null;
  const walkthroughScroll = useProductWalkthroughScrollPreparation({
    activeStep,
    eligibleSteps: ADD_WALKTHROUGH_SCROLL_STEPS,
    isFocused,
    isPreparingStep,
    markStepPrepared,
    targetY,
  });

  const captureY =
    (setter: React.Dispatch<React.SetStateAction<number | null>>) => (event: LayoutChangeEvent) => {
      setter(event.nativeEvent.layout.y);
    };

  const renderSourceOption = (source: (typeof sourceOptions)[number]) => {
    const card = (
      <Pressable
        accessibilityRole="button"
        android_ripple={{ color: colors.border }}
        onPress={() => {
          if (source.key === 'search') {
            navigation.navigate('SearchFood', { mealType: selectedMealType });
            return;
          }

          if (source.key === 'barcode') {
            navigation.navigate('BarcodeScan', { mealType: selectedMealType });
            return;
          }

          if (source.key === 'speech') {
            navigation.navigate('SpeechFoodSearch', { mealType: selectedMealType });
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
        <Text
          ellipsizeMode="tail"
          numberOfLines={1}
          style={[styles.sourceTitle, { color: colors.textPrimary }]}
        >
          {t(`meal.${source.key}`)}
        </Text>
        <Text style={[styles.sourceBody, { color: colors.textSecondary }]}>
          {t(
            source.key === 'search'
              ? 'meal.searchReady'
              : source.key === 'barcode'
                ? 'meal.barcodeReady'
                : source.key === 'speech'
                  ? 'meal.speechReady'
                  : 'meal.premadeReady',
          )}
        </Text>
      </Pressable>
    );

    return source.key === 'speech' ? (
      <ProductWalkthroughTarget
        key={source.key}
        onLayout={captureY(setSpeechY)}
        style={styles.speechTarget}
        targetId="add-method-speech"
      >
        {card}
      </ProductWalkthroughTarget>
    ) : (
      <React.Fragment key={source.key}>{card}</React.Fragment>
    );
  };

  return (
    <Screen>
      <ScrollView
        ref={walkthroughScroll.scrollRef}
        contentContainerStyle={styles.content}
        onContentSizeChange={walkthroughScroll.onContentSizeChange}
        onLayout={walkthroughScroll.onLayout}
        onMomentumScrollEnd={walkthroughScroll.onMomentumScrollEnd}
        onScroll={walkthroughScroll.onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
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
                    ellipsizeMode="tail"
                    numberOfLines={1}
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

        <View
          onLayout={(event) => setSourceSectionY(event.nativeEvent.layout.y)}
          style={styles.section}
          testID="walkthrough-add-source-section"
        >
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
            {t('meal.pickSource')}
          </Text>
          <ProductWalkthroughTarget
            onLayout={captureY(setMethodsY)}
            style={styles.stack}
            targetId="add-methods"
          >
            {sourceOptions.map(renderSourceOption)}
          </ProductWalkthroughTarget>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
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
  speechTarget: {
    width: '100%',
  },
  sourceCard: {
    width: '100%',
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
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
});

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
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { ProductWalkthroughTarget } from '../../features/productWalkthrough/ProductWalkthroughTarget';
import { useProductWalkthroughStore } from '../../features/productWalkthrough/productWalkthroughStore';
import { useProductWalkthroughScrollPreparation } from '../../features/productWalkthrough/useProductWalkthroughScrollPreparation';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { useTheme } from '../../theme';
import { radius, spacing, typography } from '../../theme/tokens';
import type { MealType } from '../../types/firestore';

type Props = NativeStackScreenProps<AddMealStackParamList, 'AddMealModal'>;
type SourceKey = 'search' | 'barcode' | 'speech' | 'premade';
type IconName = keyof typeof Ionicons.glyphMap;

const mealTypeOptions: { key: MealType; icon: IconName; accent: string }[] = [
  { key: 'breakfast', icon: 'cafe-outline', accent: '#D9822B' },
  { key: 'lunch', icon: 'sunny-outline', accent: '#4F9B5F' },
  { key: 'dinner', icon: 'restaurant-outline', accent: '#406AAF' },
  { key: 'snack', icon: 'nutrition-outline', accent: '#C95145' },
];

const sourceOptions: { key: SourceKey; icon: IconName; accent: string; bodyKey: string }[] = [
  { key: 'search', icon: 'search-outline', accent: '#406AAF', bodyKey: 'meal.searchReady' },
  { key: 'barcode', icon: 'barcode-outline', accent: '#4F9B5F', bodyKey: 'meal.barcodeReady' },
  { key: 'speech', icon: 'mic-outline', accent: '#D9822B', bodyKey: 'meal.speechReady' },
  { key: 'premade', icon: 'albums-outline', accent: '#C95145', bodyKey: 'meal.premadeReady' },
];

const ADD_WALKTHROUGH_SCROLL_STEPS = [4, 5] as const;

export function AddMealModalScreen({ navigation }: Props) {
  const { colors, scheme } = useTheme();
  const { t } = useTranslation();
  const isFocused = useIsFocused();
  const activeStep = useProductWalkthroughStore((state) => state.activeStep);
  const isPreparingStep = useProductWalkthroughStore((state) => state.isPreparingStep);
  const markStepPrepared = useProductWalkthroughStore((state) => state.markStepPrepared);
  const [selectedMealType, setSelectedMealType] = React.useState<MealType>('breakfast');
  const isDark = scheme === 'dark';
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

  const navigateToSource = (source: SourceKey) => {
    if (source === 'search') {
      navigation.navigate('SearchFood', { mealType: selectedMealType });
      return;
    }

    if (source === 'barcode') {
      navigation.navigate('BarcodeScan', { mealType: selectedMealType });
      return;
    }

    if (source === 'speech') {
      navigation.navigate('SpeechFoodSearch', { mealType: selectedMealType });
      return;
    }

    navigation.navigate('PremadeList', { mealType: selectedMealType });
  };

  const renderSourceOption = (source: (typeof sourceOptions)[number]) => {
    const card = (
      <Pressable
        accessibilityRole="button"
        android_ripple={{ color: colors.border }}
        onPress={() => navigateToSource(source.key)}
        style={[
          styles.sourceCard,
          source.key === 'speech' ? styles.sourceCardInTarget : null,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={[styles.sourceIcon, { backgroundColor: `${source.accent}1F` }]}>
          <Ionicons name={source.icon} size={24} color={source.accent} />
        </View>
        <Text
          ellipsizeMode="tail"
          numberOfLines={2}
          style={[styles.sourceTitle, { color: colors.textPrimary }]}
        >
          {t(`meal.${source.key}`)}
        </Text>
        <Text numberOfLines={3} style={[styles.sourceBody, { color: colors.textSecondary }]}>
          {t(source.bodyKey)}
        </Text>
      </Pressable>
    );

    return source.key === 'speech' ? (
      <ProductWalkthroughTarget
        key={source.key}
        onLayout={captureY(setSpeechY)}
        style={styles.sourceTarget}
        targetId="add-method-speech"
        testID="walkthrough-target-add-method-speech"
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
          <View style={styles.mealGrid}>
            {mealTypeOptions.map((mealType) => {
              const selected = selectedMealType === mealType.key;
              const selectedBackground = isDark ? `${mealType.accent}30` : `${mealType.accent}14`;

              return (
                <Pressable
                  key={mealType.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  android_ripple={{ color: colors.border }}
                  onPress={() => setSelectedMealType(mealType.key)}
                  style={[
                    styles.mealChip,
                    {
                      backgroundColor: selected ? selectedBackground : colors.surface,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.mealIcon,
                      {
                        backgroundColor: selected
                          ? mealType.accent
                          : isDark
                            ? colors.surfaceElevated
                            : '#F3F5F8',
                      },
                    ]}
                  >
                    <Ionicons
                      name={mealType.icon}
                      size={20}
                      color={selected ? '#FFFFFF' : mealType.accent}
                    />
                  </View>
                  <Text
                    ellipsizeMode="tail"
                    numberOfLines={1}
                    style={[
                      styles.mealTitle,
                      { color: selected ? colors.primary : colors.textPrimary },
                    ]}
                  >
                    {t(`meal.${mealType.key}`)}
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
            targetId="add-methods"
            testID="walkthrough-target-add-methods"
            style={styles.sourceGrid}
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
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.xxl,
  },
  section: {
    gap: spacing.md,
  },
  eyebrow: {
    ...typography.label,
    textTransform: 'uppercase',
  },
  mealGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  mealChip: {
    width: '48%',
    minHeight: 76,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  mealIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealTitle: {
    ...typography.headline,
    minWidth: 0,
    fontWeight: '700',
    textAlign: 'center',
  },
  sourceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  sourceTarget: {
    width: '47%',
  },
  sourceCard: {
    width: '47%',
    minHeight: 184,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 1,
  },
  sourceCardInTarget: {
    width: '100%',
  },
  sourceIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'center',
  },
  sourceTitle: {
    ...typography.headline,
    fontWeight: '700',
    textAlign: 'center',
  },
  sourceBody: {
    ...typography.footnote,
    flexGrow: 1,
    textAlign: 'center',
  },
});

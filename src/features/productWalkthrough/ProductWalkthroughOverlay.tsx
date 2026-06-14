import React from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Mask, Rect } from 'react-native-svg';
import { useTranslation } from '../../i18n';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import {
  PRODUCT_WALKTHROUGH_STEPS,
  PRODUCT_WALKTHROUGH_STEP_TARGETS,
  useProductWalkthroughStore,
  type ProductWalkthroughStep,
} from './productWalkthroughStore';

const COPY: Record<ProductWalkthroughStep, { title: string; body: string }> = {
  1: {
    title: "Today's Overview",
    body: "Main screen 'Today'. Shows day by day data for current week and today’s calories, macro and water.",
  },
  2: {
    title: 'Visualize Your Stats',
    body: '“Stats” tab showing graphs for your weight and calorie trends.',
  },
  3: {
    title: 'Picking a Meal Slot',
    body: 'Add meal button. Explain how does it work: Choosing first the meal slot.',
  },
  4: {
    title: '4 Ways to Add',
    body: 'Then choose one of the 4 options to add the meal (Manual search by food, scan barcode, speech search, premade dishes).',
  },
  5: {
    title: 'Speech Search',
    body: 'Click on the button start. You can give more than just one food or meal. After telling the dish or pre-made meal it will show you configuration.',
  },
  6: {
    title: 'Daily Menu',
    body: 'Daily menu. We prepare dishes for you and the app is able to make a menu based on your calories and macro. So it will make planning easier.',
  },
  7: {
    title: 'Adjust Your Goals',
    body: 'Showing the goal tab where you can readjust your goals.',
  },
  8: {
    title: 'Reminders',
    body: 'Reminders (for water and weight) to help you stay on track.',
  },
  9: {
    title: 'Premade Dishes',
    body: 'Pre made dishes. Show it is stored there and can be also adjusted.',
  },
};

const TOOLTIP_WIDTH = 320;
const TOOLTIP_ESTIMATED_HEIGHT = 220;
const SPOTLIGHT_PADDING = 8;

export function ProductWalkthroughOverlay() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const activeStep = useProductWalkthroughStore((state) => state.activeStep);
  const targets = useProductWalkthroughStore((state) => state.targets);
  const measurementGeneration = useProductWalkthroughStore((state) => state.measurementGeneration);
  const isPreparingStep = useProductWalkthroughStore((state) => state.isPreparingStep);
  const advance = useProductWalkthroughStore((state) => state.advance);
  const skip = useProductWalkthroughStore((state) => state.skip);
  const finish = useProductWalkthroughStore((state) => state.finish);

  const registration = activeStep ? targets[PRODUCT_WALKTHROUGH_STEP_TARGETS[activeStep]] : undefined;
  const target =
    registration?.generation === measurementGeneration && !isPreparingStep
      ? registration.layout
      : undefined;

  React.useEffect(() => {
    if (!activeStep || !target) return;
    const copy = COPY[activeStep];
    AccessibilityInfo.announceForAccessibility(`${copy.title}. ${copy.body}`);
  }, [activeStep, target]);

  if (!activeStep || !target) return null;

  const copy = COPY[activeStep];
  const spotlightPadding =
    PRODUCT_WALKTHROUGH_STEPS[activeStep].spotlightPadding ?? SPOTLIGHT_PADDING;
  const isFinal = activeStep === 9;
  const safeLeft = insets.left + spacing.md;
  const safeRight = width - insets.right - spacing.md;
  const safeTop = insets.top + spacing.sm;
  const safeBottom = height - insets.bottom - spacing.sm;
  const tooltipWidth = Math.min(TOOLTIP_WIDTH, safeRight - safeLeft);
  const left = Math.max(
    safeLeft,
    Math.min(target.x + target.width / 2 - tooltipWidth / 2, safeRight - tooltipWidth),
  );
  const spotlightTop = target.y - spotlightPadding;
  const spotlightBottom = target.y + target.height + spotlightPadding;
  const aboveTop = spotlightTop - spacing.md - TOOLTIP_ESTIMATED_HEIGHT;
  const belowTop = spotlightBottom + spacing.md;
  const canPlaceAbove = aboveTop >= safeTop;
  const placeAbove = canPlaceAbove;
  const top = placeAbove
    ? Math.max(safeTop, aboveTop)
    : Math.min(belowTop, safeBottom - TOOLTIP_ESTIMATED_HEIGHT);
  const direction = i18n.dir(i18n.resolvedLanguage ?? i18n.language);

  return (
    <View
      accessibilityViewIsModal
      pointerEvents="auto"
      style={StyleSheet.absoluteFill}
      testID="product-walkthrough-overlay"
    >
      <Svg height={height} pointerEvents="none" width={width}>
        <Defs>
          <Mask id="walkthrough-mask">
            <Rect fill="#FFFFFF" height={height} width={width} x={0} y={0} />
            <Rect
              fill="#000000"
              height={target.height + spotlightPadding * 2}
              rx={radius.lg}
              width={target.width + spotlightPadding * 2}
              x={target.x - spotlightPadding}
              y={target.y - spotlightPadding}
            />
          </Mask>
        </Defs>
        <Rect
          fill="rgba(0,0,0,0.68)"
          height={height}
          mask="url(#walkthrough-mask)"
          width={width}
          x={0}
          y={0}
        />
      </Svg>

      <View
        style={[
          styles.tooltip,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.border,
            direction,
            left,
            top,
            width: tooltipWidth,
          },
        ]}
        testID="product-walkthrough-tooltip"
      >
        <Text style={[styles.progress, { color: colors.primary }]}>
          {t('productWalkthrough.progress', {
            current: activeStep,
            total: 9,
            defaultValue: `${activeStep} of 9`,
          })}
        </Text>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          {t(`productWalkthrough.steps.${activeStep}.title`, { defaultValue: copy.title })}
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {t(`productWalkthrough.steps.${activeStep}.body`, { defaultValue: copy.body })}
        </Text>
        <View
          style={[styles.actions, { flexDirection: direction === 'rtl' ? 'row-reverse' : 'row' }]}
        >
          <Pressable accessibilityRole="button" onPress={() => void skip()} style={styles.action}>
            <Text style={[styles.skip, { color: colors.textSecondary }]}>
              {t('productWalkthrough.skip', { defaultValue: 'Skip' })}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (isFinal) {
                void finish();
              } else {
                advance();
              }
            }}
            style={[styles.primaryAction, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.primaryActionText}>
              {isFinal
                ? t('productWalkthrough.done', { defaultValue: 'Done' })
                : t('productWalkthrough.next', { defaultValue: 'Next' })}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 12,
  },
  progress: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
  },
  actions: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  action: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  skip: {
    fontSize: 15,
    fontWeight: '700',
  },
  primaryAction: {
    minHeight: 44,
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});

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
  PRODUCT_WALKTHROUGH_STEP_TARGETS,
  useProductWalkthroughStore,
  type ProductWalkthroughStep,
} from './productWalkthroughStore';

const COPY: Record<ProductWalkthroughStep, { title: string; body: string }> = {
  1: { title: 'Log Your Meals', body: 'Tap here to record what you eat throughout the day.' },
  2: {
    title: 'Choose Logging Method',
    body: 'Log via Barcode, Voice, Manual Search, or select from your Created Meals.',
  },
  3: {
    title: 'Set Your Targets',
    body: 'Update your daily calorie, macro, and fitness milestones right here.',
  },
  4: {
    title: 'Stay Accountable',
    body: 'Configure notifications so you never forget to log a meal or drink water.',
  },
  5: {
    title: 'Personalize Your View',
    body: 'Switch between Light and Dark mode to match your style preference.',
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
  const advance = useProductWalkthroughStore((state) => state.advance);
  const skip = useProductWalkthroughStore((state) => state.skip);
  const finish = useProductWalkthroughStore((state) => state.finish);

  const target = activeStep ? targets[PRODUCT_WALKTHROUGH_STEP_TARGETS[activeStep]] : undefined;

  React.useEffect(() => {
    if (!activeStep || !target) return;
    const copy = COPY[activeStep];
    AccessibilityInfo.announceForAccessibility(`${copy.title}. ${copy.body}`);
  }, [activeStep, target]);

  if (!activeStep || !target) return null;

  const copy = COPY[activeStep];
  const isFinal = activeStep === 5;
  const tooltipWidth = Math.min(TOOLTIP_WIDTH, width - spacing.md * 2);
  const left = Math.max(
    spacing.md,
    Math.min(target.x + target.width / 2 - tooltipWidth / 2, width - tooltipWidth - spacing.md),
  );
  const availableAbove = target.y - insets.top;
  const forceAbove = activeStep === 2;
  const placeAbove = forceAbove || availableAbove >= TOOLTIP_ESTIMATED_HEIGHT + spacing.md;
  const top = placeAbove
    ? Math.max(insets.top + spacing.sm, target.y - TOOLTIP_ESTIMATED_HEIGHT - spacing.md)
    : Math.min(
        height - insets.bottom - TOOLTIP_ESTIMATED_HEIGHT - spacing.sm,
        target.y + target.height + spacing.md,
      );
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
              height={target.height + SPOTLIGHT_PADDING * 2}
              rx={radius.lg}
              width={target.width + SPOTLIGHT_PADDING * 2}
              x={target.x - SPOTLIGHT_PADDING}
              y={target.y - SPOTLIGHT_PADDING}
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
            total: 5,
            defaultValue: `${activeStep} of 5`,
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

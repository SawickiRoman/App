import React from 'react';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { spacing } from '../theme/tokens';
import { ProductWalkthroughTarget } from '../features/productWalkthrough/ProductWalkthroughTarget';
import {
  useProductWalkthroughStore,
  type ProductWalkthroughStep,
  type ProductWalkthroughTargetId,
} from '../features/productWalkthrough/productWalkthroughStore';

// Ionicons per route — active/inactive variants for a crisp filled/outline look
const TAB_ICONS: Record<
  string,
  { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }
> = {
  Dashboard: { active: 'home', inactive: 'home-outline' },
  Stats: { active: 'bar-chart', inactive: 'bar-chart-outline' },
  DailyMenu: { active: 'restaurant', inactive: 'restaurant-outline' },
  More: { active: 'ellipsis-horizontal-circle', inactive: 'ellipsis-horizontal-circle-outline' },
};

const WALKTHROUGH_TAB_TARGETS: Partial<Record<string, ProductWalkthroughTargetId>> = {
  Stats: 'tab-stats',
  DailyMenu: 'tab-daily-menu',
};

const WALKTHROUGH_TAB_STEPS: Partial<Record<ProductWalkthroughStep, string>> = {
  2: 'Stats',
  3: 'Add',
  6: 'DailyMenu',
};

export function BottomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const direction = i18n.dir(i18n.resolvedLanguage ?? i18n.language);
  const activeWalkthroughStep = useProductWalkthroughStore((current) => current.activeStep);
  const isPreparingWalkthroughStep = useProductWalkthroughStore((current) => current.isPreparingStep);
  const markWalkthroughStepPrepared = useProductWalkthroughStore((current) => current.markStepPrepared);
  const laidOutTabs = React.useRef(new Set<string>());
  const focusedRouteName = state.routes[state.index]?.name;

  const prepareFocusedWalkthroughTab = React.useCallback(
    (routeName: string) => {
      if (
        activeWalkthroughStep &&
        isPreparingWalkthroughStep &&
        WALKTHROUGH_TAB_STEPS[activeWalkthroughStep] === routeName &&
        focusedRouteName === routeName &&
        laidOutTabs.current.has(routeName)
      ) {
        markWalkthroughStepPrepared(activeWalkthroughStep);
      }
    },
    [
      activeWalkthroughStep,
      focusedRouteName,
      isPreparingWalkthroughStep,
      markWalkthroughStepPrepared,
    ],
  );

  React.useEffect(() => {
    if (focusedRouteName) prepareFocusedWalkthroughTab(focusedRouteName);
  }, [focusedRouteName, prepareFocusedWalkthroughTab]);

  const handleTabLayout = (routeName: string) => {
    laidOutTabs.current.add(routeName);
    prepareFocusedWalkthroughTab(routeName);
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          direction,
        },
      ]}
    >
      {state.routes.map((route) => {
        const index = state.routes.findIndex((candidate) => candidate.key === route.key);
        const isFocused = state.index === index;
        const { options } = descriptors[route.key];
        const isCenterTab = route.name === 'Add';
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : typeof options.title === 'string'
              ? options.title
              : route.name;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        // ── Center FAB (Add) ──────────────────────────────────────────────
        if (isCenterTab) {
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={onPress}
              style={styles.centerSlot}
            >
              <ProductWalkthroughTarget
                onLayout={() => handleTabLayout(route.name)}
                style={styles.fabTarget}
                targetId="tab-add"
                testID="walkthrough-target-tab-add"
              >
                <View style={[styles.fab, { backgroundColor: colors.primary }]}>
                  <Ionicons name="add" size={28} color="#FFFFFF" />
                </View>
              </ProductWalkthroughTarget>
            </Pressable>
          );
        }

        // ── Regular tabs ──────────────────────────────────────────────────
        const activeColor = colors.primary;
        const inactiveColor = colors.textSecondary;
        const iconColor = isFocused ? activeColor : inactiveColor;

        const iconSet = TAB_ICONS[route.name];
        const iconName = iconSet
          ? isFocused
            ? iconSet.active
            : iconSet.inactive
          : 'ellipse-outline';
        const walkthroughTargetId = WALKTHROUGH_TAB_TARGETS[route.name];
        const tabContent = (
          <>
            <Ionicons name={iconName} size={24} color={iconColor} />

            <Text
              ellipsizeMode="tail"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[styles.label, { color: iconColor }, isFocused && styles.labelFocused]}
            >
              {label}
            </Text>

            {isFocused ? (
              <View style={[styles.activePill, { backgroundColor: activeColor }]} />
            ) : null}
          </>
        );

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: isFocused }}
            onPress={onPress}
            style={styles.tab}
          >
            {walkthroughTargetId ? (
              <ProductWalkthroughTarget
                onLayout={() => handleTabLayout(route.name)}
                targetId={walkthroughTargetId}
                testID={`walkthrough-target-${walkthroughTargetId}`}
                style={styles.tabTarget}
              >
                {tabContent}
              </ProductWalkthroughTarget>
            ) : (
              tabContent
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'flex-end',
    minHeight: 83,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    gap: 3,
  },
  tabTarget: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    fontSize: 11,
    fontFamily: 'Inter-Medium',
    letterSpacing: 0.2,
    flexShrink: 1,
    maxWidth: '100%',
    textAlign: 'center',
  },
  labelFocused: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 11.5,
  },
  activePill: {
    width: 16,
    height: 3,
    borderRadius: 2,
    marginTop: 1,
  },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  fabTarget: {
    width: 56,
    height: 56,
    marginTop: -36,
  },
});

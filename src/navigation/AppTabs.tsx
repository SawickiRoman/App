import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../theme';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Screen } from '../components/Screen';
import { PrimaryButton } from '../components/PrimaryButton';
import { signOutSession } from '../services/auth';
import { useTranslation } from '../i18n';

export type AppTabsParamList = {
  Dashboard: undefined;
  Add: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

// Placeholder screens — replaced in Sessions 6, 7, 10
function PlaceholderScreen({ name }: { name: string }) {
  const { colors } = useTheme();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: colors.textPrimary }}>{name}</Text>
    </View>
  );
}

function MoreScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Screen>
      <View style={styles.moreScreen}>
        <Text style={[styles.moreTitle, { color: colors.textPrimary }]}>{t('more.title')}</Text>
        <PrimaryButton label={t('auth.logout')} onPress={signOutSession} />
      </View>
    </Screen>
  );
}

function CenterFabTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[styles.tabBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const isCenter = index === 1;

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

        if (isCenter) {
          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={styles.fabWrapper}
              accessibilityRole="button"
            >
              <View style={[styles.fab, { backgroundColor: colors.primary }]}>
                <Text style={styles.fabIcon}>+</Text>
              </View>
            </TouchableOpacity>
          );
        }

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={styles.tabItem}
            accessibilityRole="button"
            accessibilityState={{ selected: isFocused }}
          >
            <Text
              style={[
                styles.tabLabel,
                { color: isFocused ? colors.primary : colors.textSecondary },
              ]}
            >
              {route.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function AppTabs() {
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      tabBar={(props) => <CenterFabTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen
        name="Dashboard"
        children={() => <PlaceholderScreen name={t('dashboard.title')} />}
      />
      <Tab.Screen name="Add" children={() => <PlaceholderScreen name={t('meal.addMeal')} />} />
      <Tab.Screen name="More" component={MoreScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    height: 64,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  fabWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fabIcon: {
    fontSize: 28,
    color: '#FFFFFF',
    lineHeight: 32,
  },
  moreScreen: {
    flex: 1,
    justifyContent: 'center',
    gap: 24,
  },
  moreTitle: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
});

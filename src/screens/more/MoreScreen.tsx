import React from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SettingsPickerModal } from '../../components/SettingsPickerModal';
import { AppConfirmDialog } from '../../components/AppConfirmDialog';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import type { MoreStackParamList } from '../../navigation/MoreStack';
import { deleteAccount } from '../../services/accountDeletion';
import { signOutSession } from '../../services/auth';
import { signOutAllDevices } from '../../services/sessionSecurity';
import { updateUserSettings } from '../../services/settings';
import {
  buildDefaultLocalReminderSettings,
  getLocalReminderSettings,
  type LocalWaterReminderSettings,
} from '../../services/localReminderSettings';
import { useAuthStore } from '../../store/authStore';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';
import { ProductWalkthroughTarget } from '../../features/productWalkthrough/ProductWalkthroughTarget';
import { useProductWalkthroughScrollPreparation } from '../../features/productWalkthrough/useProductWalkthroughScrollPreparation';
import {
  PRODUCT_WALKTHROUGH_STEP_TARGETS,
  useProductWalkthroughStore,
  type ProductWalkthroughTargetId,
} from '../../features/productWalkthrough/productWalkthroughStore';
import type { UserSettingsDoc } from '../../types/firestore';

type Props = NativeStackScreenProps<MoreStackParamList, 'MoreHome'>;
const MORE_WALKTHROUGH_SCROLL_STEPS = [7, 8, 9] as const;
type SettingsPicker = 'theme' | 'weekStart' | 'language';
type AccountConfirmation = 'logout' | 'signOutAllDevices' | 'deleteAccount';

interface MoreRowProps {
  title: string;
  body?: string;
  meta?: string;
  destructive?: boolean;
  disabled?: boolean;
  isLast?: boolean;
  onPress: () => void;
}

function MoreRow({
  title,
  body,
  meta,
  destructive = false,
  disabled = false,
  isLast = false,
  onPress,
}: MoreRowProps) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const defaultMeta = i18n.dir(i18n.resolvedLanguage ?? i18n.language) === 'rtl' ? '<' : '>';

  const row = (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { opacity: 0.6 },
        !isLast && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.border,
        },
        { opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <View style={styles.rowCopy}>
        <Text
          ellipsizeMode="tail"
          numberOfLines={1}
          style={[styles.rowTitle, { color: destructive ? colors.error : colors.textPrimary }]}
        >
          {title}
        </Text>
        {body ? (
          <Text style={[styles.rowBody, { color: colors.textSecondary }]}>{body}</Text>
        ) : null}
      </View>
      <Text style={[styles.rowMeta, { color: destructive ? colors.error : colors.primary }]}>
        {meta ?? defaultMeta}
      </Text>
    </Pressable>
  );

  return row;
}

export function MoreScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const currentProfile = useAuthStore((state) => state.currentProfile);
  const settings = useAuthStore((state) => state.settings);
  const setSettings = useAuthStore((state) => state.setSettings);
  const isFocused = useIsFocused();
  const activeWalkthroughStep = useProductWalkthroughStore((state) => state.activeStep);
  const isPreparingWalkthroughStep = useProductWalkthroughStore((state) => state.isPreparingStep);
  const markWalkthroughStepPrepared = useProductWalkthroughStore((state) => state.markStepPrepared);
  const replayWalkthrough = useProductWalkthroughStore((state) => state.replay);
  const [settingsSectionY, setSettingsSectionY] = React.useState(0);
  const [settingsCardY, setSettingsCardY] = React.useState(0);
  const [walkthroughRowOffsets, setWalkthroughRowOffsets] = React.useState<
    Partial<Record<ProductWalkthroughTargetId, number>>
  >({});
  const [waterReminders, setWaterReminders] = React.useState<LocalWaterReminderSettings>(
    buildDefaultLocalReminderSettings().water,
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = React.useState(false);
  const [activePicker, setActivePicker] = React.useState<SettingsPicker | null>(null);
  const [presentedPicker, setPresentedPicker] = React.useState<SettingsPicker>('theme');
  const [accountConfirmation, setAccountConfirmation] = React.useState<AccountConfirmation | null>(
    null,
  );
  const [presentedAccountConfirmation, setPresentedAccountConfirmation] =
    React.useState<AccountConfirmation>('logout');

  const persist = async (
    update: Partial<Pick<UserSettingsDoc, 'theme' | 'weekStart' | 'language'>>,
  ) => {
    if (!user?.uid) return;
    try {
      setIsSaving(true);
      const nextSettings = await updateUserSettings(user.uid, update);
      setSettings(nextSettings);
    } catch {
      Alert.alert(t('errors.generic'));
    } finally {
      setIsSaving(false);
    }
  };

  const themeValue = settings?.theme ?? 'system';
  const weekStartValue = settings?.weekStart ?? 'sunday';
  const languageValue = settings?.language ?? 'en';
  const themeLabel = t(`settings.theme${capitalize(themeValue)}`);
  const weekStartLabel = t(`settings.${weekStartValue}`);
  const languageLabel = t(getLanguageTitleKey(languageValue));

  React.useEffect(() => {
    if (!user?.uid || !isFocused) {
      return;
    }

    let isActive = true;

    void getLocalReminderSettings(user.uid).then((localSettings) => {
      if (isActive) {
        setWaterReminders(localSettings.water);
      }
    });

    return () => {
      isActive = false;
    };
  }, [isFocused, user?.uid]);

  const activeWalkthroughTargetId = activeWalkthroughStep
    ? PRODUCT_WALKTHROUGH_STEP_TARGETS[activeWalkthroughStep]
    : null;
  const activeWalkthroughRowY = activeWalkthroughTargetId
    ? walkthroughRowOffsets[activeWalkthroughTargetId]
    : undefined;
  const walkthroughTargetY =
    activeWalkthroughStep && activeWalkthroughStep >= 7 && activeWalkthroughRowY !== undefined
      ? Math.max(0, settingsSectionY + settingsCardY + activeWalkthroughRowY - 280)
      : null;
  const walkthroughScroll = useProductWalkthroughScrollPreparation({
    activeStep: activeWalkthroughStep,
    eligibleSteps: MORE_WALKTHROUGH_SCROLL_STEPS,
    isFocused,
    isPreparingStep: isPreparingWalkthroughStep,
    markStepPrepared: markWalkthroughStepPrepared,
    targetY: walkthroughTargetY,
  });

  const captureWalkthroughRowLayout =
    (targetId: ProductWalkthroughTargetId) => (event: LayoutChangeEvent) => {
      const rowY = event.nativeEvent.layout.y;
      setWalkthroughRowOffsets((current) =>
        current[targetId] === rowY ? current : { ...current, [targetId]: rowY },
      );
    };

  // Keep the picker mounted with its most recently presented content while its
  // bottom sheet animates out after `activePicker` is cleared.
  const pickerConfig =
    presentedPicker === 'theme'
      ? {
          title: t('more.theme'),
          selectedValue: themeValue,
          options: [
            { label: t('settings.themeSystem'), value: 'system' },
            { label: t('settings.themeLight'), value: 'light' },
            { label: t('settings.themeDark'), value: 'dark' },
          ],
          onSelect: (value: string) => {
            setActivePicker(null);
            void persist({ theme: value as UserSettingsDoc['theme'] });
          },
        }
      : presentedPicker === 'weekStart'
        ? {
            title: t('more.weekStart'),
            selectedValue: weekStartValue,
            options: [
              { label: t('settings.sunday'), value: 'sunday' },
              { label: t('settings.monday'), value: 'monday' },
            ],
            onSelect: (value: string) => {
              setActivePicker(null);
              void persist({ weekStart: value as UserSettingsDoc['weekStart'] });
            },
          }
        : {
            title: t('more.language'),
            selectedValue: languageValue,
            options: [
              { label: t('settings.english'), value: 'en' },
              { label: t('settings.hebrew'), value: 'he' },
              { label: t('settings.russian'), value: 'ru' },
            ],
            onSelect: (value: string) => {
              setActivePicker(null);
              void persist({ language: value as UserSettingsDoc['language'] });
            },
          };

  const openPicker = (picker: SettingsPicker) => {
    if (isSaving) return;
    setPresentedPicker(picker);
    setActivePicker(picker);
  };

  const handleLogout = () => {
    setPresentedAccountConfirmation('logout');
    setAccountConfirmation('logout');
  };

  const handleSignOutAllDevices = () => {
    setPresentedAccountConfirmation('signOutAllDevices');
    setAccountConfirmation('signOutAllDevices');
  };

  const handleDeleteAccount = () => {
    if (isDeletingAccount) return;

    setPresentedAccountConfirmation('deleteAccount');
    setAccountConfirmation('deleteAccount');
  };

  const confirmAccountAction = async () => {
    const action = accountConfirmation;
    if (!action) return;
    try {
      if (action === 'logout') await signOutSession();
      if (action === 'signOutAllDevices') {
        await signOutAllDevices();
        await signOutSession();
      }
      if (action === 'deleteAccount') {
        setIsDeletingAccount(true);
        await deleteAccount();
      }
      setAccountConfirmation(null);
    } catch {
      Alert.alert(action === 'deleteAccount' ? t('more.deleteAccountError') : t('errors.generic'));
      setAccountConfirmation(null);
    } finally {
      if (action === 'deleteAccount') setIsDeletingAccount(false);
    }
  };

  const confirmationCopy =
    presentedAccountConfirmation === 'logout'
      ? { title: t('more.logout'), body: t('more.logoutConfirm'), label: t('more.logout') }
      : presentedAccountConfirmation === 'signOutAllDevices'
        ? {
            title: t('more.signOutAllDevices'),
            body: t('more.signOutAllDevicesConfirm'),
            label: t('more.signOutAllDevices'),
          }
        : {
            title: t('more.deleteAccountTitle'),
            body: t('more.deleteAccountWarning'),
            label: t('more.deleteAccount'),
          };

  return (
    <Screen edges={['top']} noPadding>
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
        {/* Account card */}
        <View>
          <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
            {t('more.account')}
          </Text>
          <View style={[styles.sectionCard, { backgroundColor: colors.surface }]}>
            <View style={styles.accountRow}>
              {/* Avatar initial */}
              <View style={[styles.avatar, { backgroundColor: `${colors.primary}22` }]}>
                <Text style={[styles.avatarLetter, { color: colors.primary }]}>
                  {(profile?.nickname ?? '?')[0]?.toUpperCase()}
                </Text>
              </View>
              <View style={styles.accountCopy}>
                <Text style={[styles.accountName, { color: colors.textPrimary }]}>
                  {profile?.nickname ?? t('app.name')}
                </Text>
                <Text style={[styles.accountEmail, { color: colors.textSecondary }]}>
                  {profile?.email ?? t('common.loading')}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Settings section */}
        <View
          onLayout={(event) => setSettingsSectionY(event.nativeEvent.layout.y)}
          testID="walkthrough-settings-section"
        >
          <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
            {t('more.settings') ?? 'Settings'}
          </Text>
          <View
            onLayout={(event) => setSettingsCardY(event.nativeEvent.layout.y)}
            style={[styles.sectionCard, { backgroundColor: colors.surface, shadowColor: '#000' }]}
            testID="walkthrough-settings-card"
          >
            <ProductWalkthroughTarget
              onLayout={captureWalkthroughRowLayout('more-goals')}
              targetId="more-goals"
            >
              <MoreRow
                title={t('more.goals')}
                body={t('more.goalsSummary', {
                  calories: currentProfile?.goals.calories ?? 0,
                  weightKg: currentProfile?.weightKg ?? 0,
                })}
                meta={`${currentProfile?.goals.waterMl ?? 0}${t('common.ml')}`}
                onPress={() => navigation.navigate('Goals')}
              />
            </ProductWalkthroughTarget>
            <MoreRow
              title={t('more.theme')}
              meta={themeLabel}
              disabled={isSaving}
              onPress={() => openPicker('theme')}
            />
            <MoreRow
              title={t('more.weekStart')}
              meta={weekStartLabel}
              disabled={isSaving}
              onPress={() => openPicker('weekStart')}
            />
            <MoreRow
              title={t('more.language')}
              meta={languageLabel}
              disabled={isSaving}
              onPress={() => openPicker('language')}
            />
            <ProductWalkthroughTarget
              onLayout={captureWalkthroughRowLayout('more-reminders')}
              targetId="more-reminders"
            >
              <MoreRow
                title={t('more.reminders')}
                body={
                  waterReminders.enabled ? t('reminders.enabledBody') : t('reminders.disabledBody')
                }
                meta={
                  waterReminders.enabled
                    ? t('reminders.reminderSummary', { minutes: waterReminders.intervalMinutes })
                    : t('reminders.offSummary')
                }
                onPress={() => navigation.navigate('ReminderSettings')}
              />
            </ProductWalkthroughTarget>
            <ProductWalkthroughTarget
              onLayout={captureWalkthroughRowLayout('more-premade')}
              targetId="more-premade"
            >
              <MoreRow
                title={t('more.premadeDishes')}
                body={t('more.premadeSummary')}
                onPress={() => navigation.navigate('PremadeManage')}
              />
            </ProductWalkthroughTarget>
            <MoreRow
              title={t('connections.title')}
              body={t('connections.healthConnectSubtitle')}
              onPress={() => navigation.navigate('Connections')}
            />
            <MoreRow
              title={t('subscriptionManagement.title')}
              body={t('subscriptionManagement.moreSummary')}
              onPress={() => navigation.navigate('Subscription')}
            />
            <MoreRow
              title={t('more.appGuide')}
              body={t('more.appGuideSummary')}
              onPress={replayWalkthrough}
            />
            <MoreRow
              title={t('more.terms')}
              body={t('more.termsSummary')}
              onPress={() => navigation.navigate('Terms')}
            />
            <MoreRow
              title={t('more.feedback')}
              body={t('more.feedbackSummary')}
              isLast
              onPress={() => navigation.navigate('Feedback')}
            />
          </View>
        </View>

        {/* Danger zone */}
        <View>
          <View
            style={[styles.sectionCard, { backgroundColor: colors.surface, shadowColor: '#000' }]}
          >
            <MoreRow title={t('more.logout')} onPress={handleLogout} />
            <MoreRow title={t('more.signOutAllDevices')} onPress={handleSignOutAllDevices} />
            <MoreRow
              title={t('more.deleteAccount')}
              destructive
              disabled={isDeletingAccount}
              isLast
              onPress={handleDeleteAccount}
            />
          </View>
        </View>

        {isSaving ? (
          <Text style={[styles.savingText, { color: colors.textSecondary }]}>
            {t('settings.saving')}
          </Text>
        ) : null}
      </ScrollView>

      <SettingsPickerModal
        disabled={isSaving}
        onClose={() => setActivePicker(null)}
        onSelect={pickerConfig.onSelect}
        options={pickerConfig.options}
        selectedValue={pickerConfig.selectedValue}
        title={pickerConfig.title}
        visible={activePicker !== null}
      />
      <AppConfirmDialog
        body={confirmationCopy.body}
        cancelLabel={t('common.cancel')}
        onClose={() => setAccountConfirmation(null)}
        primaryAction={{
          label: confirmationCopy.label,
          onPress: confirmAccountAction,
          role: presentedAccountConfirmation === 'deleteAccount' ? 'destructive' : 'primary',
        }}
        title={confirmationCopy.title}
        visible={accountConfirmation !== null}
      />
    </Screen>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: 48,
    gap: spacing.md,
  },
  // iOS grouped section: uppercase label above the card
  sectionHeader: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.xs,
    marginBottom: 6,
  },
  sectionCard: {
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  // Account block inside sectionCard
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 20,
    fontWeight: '700',
  },
  accountCopy: {
    flex: 1,
    gap: 3,
  },
  accountName: {
    fontSize: 17,
    fontWeight: '700',
  },
  accountEmail: {
    fontSize: 13,
    lineHeight: 18,
  },
  // Row styles (shared with MoreRow)
  row: {
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    minHeight: 52,
  },
  rowCopy: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontSize: 17,
    fontWeight: '400',
  },
  rowBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  rowMeta: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'right',
    maxWidth: 132,
    paddingTop: 2,
  },
  savingText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
});

function getLanguageTitleKey(language: UserSettingsDoc['language']) {
  switch (language) {
    case 'he':
      return 'settings.hebrew';
    case 'ru':
      return 'settings.russian';
    case 'en':
    default:
      return 'settings.english';
  }
}

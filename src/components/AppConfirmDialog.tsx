import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../theme';
import { radius, spacing, typography } from '../theme/tokens';
import { ModalBackdrop, useModalTransition } from './ModalBackdrop';

export interface AppConfirmAction {
  label: string;
  onPress: () => void | Promise<void>;
  role?: 'primary' | 'destructive';
}

export interface AppConfirmDialogProps {
  visible: boolean;
  title: string;
  body?: string;
  cancelLabel: string;
  primaryAction: AppConfirmAction;
  onClose: () => void;
}

export function AppConfirmDialog({
  visible,
  title,
  body,
  cancelLabel,
  primaryAction,
  onClose,
}: AppConfirmDialogProps) {
  const { colors } = useTheme();
  const [isConfirming, setIsConfirming] = React.useState(false);
  const isConfirmingRef = React.useRef(false);
  const { isMounted, progress } = useModalTransition(visible);
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1],
  });

  React.useEffect(() => {
    if (visible) {
      setIsConfirming(false);
      isConfirmingRef.current = false;
    }
  }, [visible]);

  const handleConfirm = async () => {
    if (isConfirmingRef.current) {
      return;
    }

    isConfirmingRef.current = true;
    setIsConfirming(true);
    try {
      await primaryAction.onPress();
    } catch {
      // Callers own error messaging; a rejected action must not escape the press handler.
    } finally {
      isConfirmingRef.current = false;
      setIsConfirming(false);
    }
  };

  const isDestructive = primaryAction.role === 'destructive';
  const actionColor = isDestructive ? colors.error : colors.primary;
  const handleDismiss = () => {
    if (!isConfirmingRef.current) {
      onClose();
    }
  };

  return (
    <Modal animationType="none" onRequestClose={handleDismiss} transparent visible={isMounted}>
      <View accessibilityViewIsModal style={styles.container}>
        <ModalBackdrop
          onPress={handleDismiss}
          progress={progress}
          testID="app-confirm-backdrop"
          visible={visible}
        />
        <Animated.View
          pointerEvents={visible ? 'auto' : 'none'}
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: progress,
              transform: [{ scale }],
            },
          ]}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </Text>
          {body ? <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text> : null}
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={isConfirming}
              onPress={handleDismiss}
              style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
            >
              <Text style={[styles.cancelLabel, { color: colors.textPrimary }]}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy: isConfirming, disabled: isConfirming }}
              disabled={isConfirming}
              onPress={() => void handleConfirm()}
              style={({ pressed }) => [
                styles.confirmButton,
                { backgroundColor: actionColor, opacity: isConfirming || pressed ? 0.7 : 1 },
              ]}
            >
              {isConfirming ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmLabel}>{primaryAction.label}</Text>
              )}
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', flex: 1, justifyContent: 'center', padding: spacing.lg },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    maxWidth: 420,
    padding: spacing.lg,
    width: '100%',
  },
  title: { ...typography.title2 },
  body: { ...typography.subhead },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'flex-end',
    marginTop: spacing.md,
  },
  cancelButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  cancelLabel: { ...typography.headline },
  confirmButton: {
    alignItems: 'center',
    borderRadius: radius.sm,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 112,
    paddingHorizontal: spacing.md,
  },
  confirmLabel: { ...typography.headline, color: '#FFFFFF' },
  pressed: { opacity: 0.65 },
});

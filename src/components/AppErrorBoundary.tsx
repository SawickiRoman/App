import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from './Screen';
import { useTheme } from '../theme';
import { radius, spacing } from '../theme/tokens';
import i18n from '../i18n';
import { captureAppException } from '../services/glitchtip';

interface State {
  error: Error | null;
}

function ErrorFallback({
  error,
  onRetry,
}: {
  error: Error | null;
  onRetry: () => void;
}) {
  const { colors } = useTheme();

  return (
    <Screen>
      <View style={styles.layout}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {i18n.t('errors.boundaryTitle')}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {i18n.t('errors.boundaryBody')}
          </Text>
          {__DEV__ && error?.message ? (
            <Text style={[styles.debug, { color: colors.textSecondary }]}>{error.message}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t('errors.tryAgain')}
            onPress={onRetry}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.buttonLabel}>{i18n.t('errors.tryAgain')}</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = {
    error: null,
  };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    captureAppException(error, info.componentStack ?? undefined);
  }

  private handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return <ErrorFallback error={this.state.error} onRetry={this.handleRetry} />;
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  layout: {
    flex: 1,
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
  },
  body: {
    fontSize: 14,
    lineHeight: 22,
  },
  debug: {
    fontSize: 12,
    lineHeight: 18,
  },
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

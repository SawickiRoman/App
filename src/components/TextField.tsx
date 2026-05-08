import React, { forwardRef } from 'react';
import { TextInput, View, Text, StyleSheet, type TextInputProps } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { spacing, radius } from '../theme/tokens';

interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string;
}

export const TextField = forwardRef<TextInput, TextFieldProps>(
  ({ label, error, style, ...props }, ref) => {
    const { colors } = useTheme();
    const { i18n } = useTranslation();
    const isRtl = i18n.dir(i18n.resolvedLanguage ?? i18n.language) === 'rtl';

    return (
      <View style={styles.wrapper}>
        {label ? (
          <Text
            ellipsizeMode="tail"
            numberOfLines={1}
            style={[styles.label, { color: colors.textSecondary }]}
          >
            {label}
          </Text>
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={props.accessibilityLabel ?? label ?? props.placeholder}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: error ? colors.error : colors.border,
              color: colors.textPrimary,
              textAlign: isRtl ? 'right' : 'left',
              writingDirection: isRtl ? 'rtl' : 'ltr',
            },
            style,
          ]}
          placeholderTextColor={colors.textSecondary}
          {...props}
        />
        {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
      </View>
    );
  },
);

TextField.displayName = 'TextField';

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontSize: 17,
    minHeight: 50,
  },
  error: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
});

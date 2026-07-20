import React, { forwardRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';
import { TextField, type TextFieldProps } from './TextField';

interface PasswordFieldProps extends Omit<TextFieldProps, 'rightAccessory' | 'secureTextEntry'> {}

export const PasswordField = forwardRef<TextInput, PasswordFieldProps>((props, ref) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [isVisible, setIsVisible] = useState(false);

  return (
    <TextField
      {...props}
      ref={ref}
      secureTextEntry={!isVisible}
      rightAccessory={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(isVisible ? 'auth.hidePassword' : 'auth.showPassword')}
          onPress={() => setIsVisible((visible) => !visible)}
          style={styles.toggle}
        >
          <Ionicons name={isVisible ? 'eye-off' : 'eye'} size={22} color={colors.textSecondary} />
        </Pressable>
      }
    />
  );
});

PasswordField.displayName = 'PasswordField';

const styles = StyleSheet.create({
  toggle: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
  },
});

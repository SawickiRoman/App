import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View, Text } from 'react-native';
import { useTranslation } from '../i18n';
import { useTheme } from '../theme';

export type AuthStackParamList = {
  Login: undefined;
  SignUp: undefined;
  ForgotPassword: undefined;
  VerifyEmailGate: { email: string };
  NicknamePrompt: undefined;
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

// Placeholder screens — replaced in Session 2
function PlaceholderScreen({ name }: { name: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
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

export function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" children={() => <PlaceholderScreen name="Login" />} />
      <Stack.Screen name="SignUp" children={() => <PlaceholderScreen name="Sign Up" />} />
      <Stack.Screen
        name="ForgotPassword"
        children={() => <PlaceholderScreen name="Forgot Password" />}
      />
      <Stack.Screen
        name="VerifyEmailGate"
        children={() => <PlaceholderScreen name="Verify Email" />}
      />
      <Stack.Screen name="NicknamePrompt" children={() => <PlaceholderScreen name="Nickname" />} />
    </Stack.Navigator>
  );
}

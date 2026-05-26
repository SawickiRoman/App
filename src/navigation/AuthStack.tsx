import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { NicknamePromptScreen } from '../screens/auth/NicknamePromptScreen';
import { SignUpScreen } from '../screens/auth/SignUpScreen';
import { VerifyEmailGateScreen } from '../screens/auth/VerifyEmailGateScreen';
import { useTheme } from '../theme';

export type AuthStackParamList = {
  Login: undefined;
  SignUp: { email?: string } | undefined;
  ForgotPassword: { email?: string } | undefined;
  VerifyEmailGate: { email: string };
  NicknamePrompt: undefined;
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

interface AuthStackProps {
  initialRouteName?: keyof AuthStackParamList;
  verifyEmail?: string;
}

export function AuthStack({ initialRouteName = 'Login', verifyEmail }: AuthStackProps) {
  const { colors } = useTheme();

  return (
    <Stack.Navigator
      initialRouteName={initialRouteName}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="SignUp" component={SignUpScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen
        name="VerifyEmailGate"
        component={VerifyEmailGateScreen}
        initialParams={{ email: verifyEmail ?? '' }}
      />
      <Stack.Screen name="NicknamePrompt" component={NicknamePromptScreen} />
    </Stack.Navigator>
  );
}

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { colors, type ColorScheme, type ThemeColors } from './tokens';

interface ThemeContextValue {
  scheme: ColorScheme;
  colors: ThemeColors;
  setScheme: (scheme: ColorScheme | 'system') => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme() ?? 'dark';
  const settingsTheme = useAuthStore((state) => state.settings?.theme ?? 'system');
  const [override, setOverride] = useState<ColorScheme | 'system'>('system');

  const scheme: ColorScheme = override === 'system' ? systemScheme : override;

  useEffect(() => {
    setOverride(settingsTheme);
  }, [settingsTheme]);

  return (
    <ThemeContext.Provider value={{ scheme, colors: colors[scheme], setScheme: setOverride }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

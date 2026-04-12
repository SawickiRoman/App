// Design tokens from style.md — Premium Athletic Structuralism / Modern Indigo

export const colors = {
  dark: {
    primary: '#818CF8',
    secondary: '#38BDF8',
    tertiary: '#FB7185',
    background: '#0F172A',
    surface: '#1E293B',
    textPrimary: '#F1F5F9',
    textSecondary: '#94A3B8',
    border: '#334155',
    error: '#F87171',
    success: '#34D399',
  },
  light: {
    primary: '#6366F1',
    secondary: '#0EA5E9',
    tertiary: '#F43F5E',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    border: '#E2E8F0',
    error: '#EF4444',
    success: '#10B981',
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 24,
} as const;

export const typography = {
  display: { fontFamily: 'Outfit-Bold', fontSize: 36, letterSpacing: -0.72 },
  headline: { fontFamily: 'Outfit-SemiBold', fontSize: 20 },
  body: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21 },
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: 'uppercase' as const,
  },
} as const;

export type ColorScheme = 'light' | 'dark';
export type ThemeColors = typeof colors.dark | typeof colors.light;

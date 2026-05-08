// Design tokens — iOS System Design Language
// Colors match Apple UIKit semantic colors for both modes

export const colors = {
  dark: {
    primary: '#0A84FF', // iOS dark system blue
    secondary: '#30D158', // iOS dark system green  (water)
    tertiary: '#FF453A', // iOS dark system red   (fat macro / destructive)
    background: '#0B101E', // Deep navy background
    surface: '#1A2235', // Navy surface
    surfaceElevated: '#26304A', // Navy elevated surface (modals/sheets)
    textPrimary: '#FFFFFF', // iOS dark .label
    textSecondary: '#8E8E93', // iOS dark .secondaryLabel
    border: '#303C5A', // Navy border
    error: '#FF453A',
    success: '#30D158',
  },
  light: {
    primary: '#406AAF', // Custom blue
    secondary: '#67AE6E', // Custom green
    tertiary: '#EB4C4C', // Custom red
    background: '#F2F2F7', // iOS light systemGroupedBackground
    surface: '#FFFFFF', // iOS light secondarySystemGroupedBackground
    surfaceElevated: '#FFFFFF', // iOS light tertiarySystemGroupedBackground
    textPrimary: '#000000', // iOS light .label
    textSecondary: '#8E8E93', // iOS light .secondaryLabel
    border: '#C6C6C8', // iOS light .separator
    error: '#EB4C4C',
    success: '#67AE6E',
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
  xs: 6,
  sm: 10,
  md: 13,
  lg: 20,
  xl: 28,
} as const;

// iOS-aligned typography scale
// largeTitle → title1 → title2 → headline → body → subhead → footnote → caption → label
export const typography = {
  largeTitle: { fontFamily: 'Outfit-Bold', fontSize: 34, letterSpacing: -0.5 },
  title1: { fontFamily: 'Outfit-SemiBold', fontSize: 28, letterSpacing: -0.3 },
  title2: { fontFamily: 'Outfit-SemiBold', fontSize: 22, letterSpacing: -0.2 },
  headline: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  body: { fontFamily: 'Inter-Regular', fontSize: 17, lineHeight: 22 },
  subhead: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20 },
  footnote: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: 'Inter-Medium', fontSize: 12, letterSpacing: 0.2 },
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase' as const,
  },

  // Keep legacy aliases so existing code keeps compiling
  display: { fontFamily: 'Outfit-Bold', fontSize: 34, letterSpacing: -0.5 },
  display2: { fontFamily: 'Outfit-SemiBold', fontSize: 28, letterSpacing: -0.3 },
} as const;

export type ColorScheme = 'light' | 'dark';
export type ThemeColors = typeof colors.dark | typeof colors.light;

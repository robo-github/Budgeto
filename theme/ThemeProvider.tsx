import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';

import { ThemeMode } from '@/types';

import { darkColors, lightColors, ThemeColors } from './colors';
import { MIN_TOUCH_TARGET, radii, shadows, spacing } from './spacing';
import { fontFamilies, tabularNumsStyle, typography } from './typography';

export interface AppTheme {
  colors: ThemeColors;
  typography: typeof typography;
  fontFamilies: typeof fontFamilies;
  tabularNums: typeof tabularNumsStyle;
  spacing: typeof spacing;
  radii: typeof radii;
  shadows: typeof shadows;
  minTouchTarget: number;
  isDark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  reducedMotion: boolean;
}

const ThemeContext = createContext<AppTheme | null>(null);

interface ThemeProviderProps {
  children: React.ReactNode;
  initialMode?: ThemeMode;
}

export function ThemeProvider({ children, initialMode = 'system' }: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialMode);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReducedMotion(enabled);
        }
      })
      .catch(() => {
        // Ignore if platform query fails
      });

    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        setReducedMotion(enabled);
      }
    );

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');

  const value = useMemo<AppTheme>(
    () => ({
      colors: isDark ? darkColors : lightColors,
      typography,
      fontFamilies,
      tabularNums: tabularNumsStyle,
      spacing,
      radii,
      shadows,
      minTouchTarget: MIN_TOUCH_TARGET,
      isDark,
      themeMode,
      setThemeMode,
      reducedMotion,
    }),
    [isDark, themeMode, reducedMotion]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppTheme {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used within a ThemeProvider');
  }
  return ctx;
}


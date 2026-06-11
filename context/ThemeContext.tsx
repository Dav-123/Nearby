import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LightColors, DarkColors, Spacing, Radius, FontFamily, FontSize } from '../constants/Colors';

const THEME_KEY = 'bchat_theme_mode';

type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  isDark: boolean;
  themeMode: ThemeMode;
  colors: typeof LightColors;
  spacing: typeof Spacing;
  radius: typeof Radius;
  font: typeof FontFamily;
  fontSize: typeof FontSize;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Default: follow system, user can override
  const systemScheme = Appearance.getColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    systemScheme === 'dark' ? 'dark' : 'light'
  );

  // Load persisted preference on mount
  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY)
      .then((saved) => {
        if (saved === 'dark' || saved === 'light') {
          setThemeMode(saved);
        }
      })
      .catch(() => {});
  }, []);

  function setTheme(mode: ThemeMode) {
    setThemeMode(mode);
    AsyncStorage.setItem(THEME_KEY, mode).catch(() => {});
  }

  function toggleTheme() {
    setTheme(themeMode === 'dark' ? 'light' : 'dark');
  }

  const isDark = themeMode === 'dark';
  const colors = isDark ? DarkColors : LightColors;

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        themeMode,
        colors,
        spacing: Spacing,
        radius: Radius,
        font: FontFamily,
        fontSize: FontSize,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
export type ThemeColors = typeof import('../constants/Colors').LightColors;
export type Theme = ReturnType<typeof useTheme>;
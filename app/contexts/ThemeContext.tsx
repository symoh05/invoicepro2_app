import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type ThemeMode = 'light' | 'dark';

interface ThemeColors {
  background: string;
  card: string;
  cardSecondary: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryLight: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  purple: string;
}

interface ThemeContextType {
  mode: ThemeMode;
  colors: ThemeColors;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const lightColors: ThemeColors = {
  background: '#F5F5F5',
  card: '#FFFFFF',
  cardSecondary: '#F8F8F8',
  border: '#E5E5E5',
  text: '#1A1A1A',
  textMuted: '#6B7280',
  primary: '#000000',
  primaryLight: '#E8DDF5',
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  info: '#3b82f6',
  purple: '#C3B1E1',
};

const darkColors: ThemeColors = {
  background: '#000000',
  card: '#0A0A0A',
  cardSecondary: '#111111',
  border: '#333333',
  text: '#FFFFFF',
  textMuted: '#9CA3AF',
  primary: '#ffffff',
  primaryLight: '#2D2D3D',
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  info: '#3b82f6',
  purple: '#C3B1E1',
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [isReady, setIsReady] = useState(false);

  // Load saved theme once
  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedMode = await AsyncStorage.getItem('themeMode');
        if (savedMode === 'light' || savedMode === 'dark') {
          setModeState(savedMode);
        } else {
          setModeState(systemColorScheme === 'dark' ? 'dark' : 'light');
        }
      } catch (error) {
        console.error('Error loading theme:', error);
      } finally {
        setIsReady(true);
      }
    };
    loadTheme();
  }, []);

  // INSTANT theme switching - updates UI before saving
  const setMode = useCallback((newMode: ThemeMode) => {
    // Update UI immediately
    setModeState(newMode);
    // Save in background (don't wait for it)
    AsyncStorage.setItem('themeMode', newMode).catch(error => {
      console.error('Error saving theme:', error);
    });
  }, []);

  const toggleTheme = useCallback(() => {
    const newMode = mode === 'dark' ? 'light' : 'dark';
    setMode(newMode);
  }, [mode, setMode]);

  const colors = mode === 'dark' ? darkColors : lightColors;
  const isDark = mode === 'dark';

  if (!isReady) {
    return null;
  }

  return (
    <ThemeContext.Provider
      value={{
        mode,
        colors,
        isDark,
        setMode,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
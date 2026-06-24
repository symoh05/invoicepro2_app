import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  Orbitron_400Regular,
  Orbitron_500Medium,
  Orbitron_600SemiBold,
  Orbitron_700Bold,
  Orbitron_800ExtraBold,
  Orbitron_900Black,
} from '@expo-google-fonts/orbitron';
import { DataProvider } from './contexts/DataContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';

// Keep splash screen visible while loading fonts
SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  const { colors, isDark } = useTheme();

  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.background} />
      <SafeAreaProvider>
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
          <DataProvider>
            <Stack 
              screenOptions={{ 
                headerShown: false, 
                contentStyle: { backgroundColor: colors.background },
                animation: 'none',
                // THIS IS THE KEY FIX - keeps screens in memory
                detachPreviousScreen: false,
              }}
            >
              <Stack.Screen name="index" options={{ title: 'Dashboard' }} />
              <Stack.Screen name="invoices" options={{ title: 'Invoices' }} />
              <Stack.Screen name="quotations" options={{ title: 'Quotations' }} />
              <Stack.Screen name="more" options={{ title: 'More' }} />
              <Stack.Screen 
                name="create-options" 
                options={{ 
                  title: 'Create',
                  presentation: 'modal',
                }} 
              />
              <Stack.Screen 
                name="create-invoice" 
                options={{ 
                  title: 'Create Invoice',
                  presentation: 'modal',
                }} 
              />
              <Stack.Screen 
                name="create-quotation" 
                options={{ 
                  title: 'Create Quotation',
                  presentation: 'modal',
                }} 
              />
              <Stack.Screen 
                name="invoice-detail" 
                options={{ 
                  presentation: 'modal',
                }} 
              />
              <Stack.Screen 
                name="quotation-detail" 
                options={{ 
                  presentation: 'modal',
                }} 
              />
              <Stack.Screen name="add-client" options={{ title: 'Add Client' }} />
              <Stack.Screen name="client-detail" options={{ title: 'Client Details' }} />
              <Stack.Screen name="clients" options={{ title: 'Clients' }} />
              <Stack.Screen name="products" options={{ title: 'Products' }} />
              <Stack.Screen name="about-app" options={{ title: 'About' }} />
            </Stack>
          </DataProvider>
        </SafeAreaView>
      </SafeAreaProvider>
    </>
  );
}

export default function RootLayout() {
  // Load Orbitron fonts from the package
  const [fontsLoaded, fontError] = useFonts({
    Orbitron_400Regular,
    Orbitron_500Medium,
    Orbitron_600SemiBold,
    Orbitron_700Bold,
    Orbitron_800ExtraBold,
    Orbitron_900Black,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <ThemeProvider>
        <RootLayoutNav />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
});
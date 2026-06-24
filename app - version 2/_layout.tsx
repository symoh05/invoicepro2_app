import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet, View, Platform } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { DataProvider } from './contexts/DataContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';

// Keep splash screen visible
SplashScreen.preventAutoHideAsync();

// Inner component that uses theme
function RootLayoutNav() {
  const { colors, isDark } = useTheme();

  useEffect(() => {
    // Hide splash screen after 500ms
    const timer = setTimeout(() => {
      SplashScreen.hideAsync();
    }, 500);

    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <StatusBar 
        style={isDark ? 'light' : 'dark'} 
        backgroundColor={colors.background}
        translucent={false}
        animated={false}
      />
      
      <SafeAreaProvider>
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
          <DataProvider>
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'none',
                gestureEnabled: false,
                animationDuration: 0,
                contentStyle: { backgroundColor: colors.background },
                presentation: 'card',
                freezeOnBlur: true,
                lazy: true,
                headerStyle: { backgroundColor: colors.background },
                headerTintColor: colors.text,
                headerBackTitleVisible: false,
                ...Platform.select({
                  ios: {
                    gestureDirection: 'horizontal',
                    headerShadowVisible: false,
                  },
                  android: {
                    headerLargeTitle: false,
                    headerBackButtonMenuEnabled: false,
                  },
                }),
              }}
            >
              {/* Home Dashboard */}
              <Stack.Screen 
                name="index" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                  statusBarStyle: isDark ? 'light' : 'dark',
                  statusBarColor: colors.background,
                  statusBarTranslucent: false,
                }}
              />
              
              {/* Invoices Section */}
              <Stack.Screen 
                name="invoices" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* Quotations Section */}
              <Stack.Screen 
                name="quotations" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* More Options */}
              <Stack.Screen 
                name="more" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* Create Options */}
              <Stack.Screen 
                name="create-options" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* Create Invoice */}
              <Stack.Screen 
                name="create-invoice" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                  animation: 'none',
                  gestureEnabled: false,
                }}
              />
              
              {/* Create Quotation */}
              <Stack.Screen 
                name="create-quotation" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                  animation: 'none',
                  gestureEnabled: false,
                }}
              />
              
              {/* Invoice Detail */}
              <Stack.Screen 
                name="invoice-detail" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                  presentation: 'modal',
                }}
              />
              
              {/* Quotation Detail */}
              <Stack.Screen 
                name="quotation-detail" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                  presentation: 'modal',
                }}
              />
              
              {/* Add Client */}
              <Stack.Screen 
                name="add-client" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* Client Detail */}
              <Stack.Screen 
                name="client-detail" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* Clients Screen */}
              <Stack.Screen 
                name="clients" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* Products Screen */}
              <Stack.Screen 
                name="products" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
              
              {/* About App */}
              <Stack.Screen 
                name="about-app" 
                options={{
                  contentStyle: { backgroundColor: colors.background },
                }}
              />
            </Stack>
          </DataProvider>
        </SafeAreaView>
      </SafeAreaProvider>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.container}>
      <ThemeProvider>
        <RootLayoutNav />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
});
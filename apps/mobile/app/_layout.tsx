import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAuthStore } from '@/lib/auth-store';
import { colorScheme } from 'nativewind';
import '../global.css';

// The UI is designed light-only (fixed bg-canvas backgrounds, navy-900 titles),
// but `userInterfaceStyle: automatic` let the system's dark scheme activate every
// `dark:` variant — white titles on light pages, slate-600 text on dark cards.
// Pin NativeWind to the light scheme until real dark styling is added.
colorScheme.set('light');

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

export default function RootLayout() {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    const unsubscribe = bootstrap();
    return unsubscribe;
  }, [bootstrap]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)/login" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="complaint/[id]" options={{ headerShown: true, title: 'Complaint', headerBackTitle: 'Back' }} />
            <Stack.Screen name="emergency" options={{ headerShown: true, title: 'Emergency Assistance', presentation: 'modal' }} />
          </Stack>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

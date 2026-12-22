import React from 'react';
import { Tabs, Redirect } from 'expo-router';
import { Home, Car, PlusCircle, ClipboardList, User, LayoutDashboard } from 'lucide-react-native';
import { useAuthStore } from '@/lib/auth-store';

export default function TabsLayout() {
  const { uid, context, ready } = useAuthStore();
  if (ready && !uid) return <Redirect href="/(auth)/login" />;
  const role = context?.role ?? 'customer';

  if (role !== 'customer') {
    // Staff roles (dealership / manufacturer / super admin) use the web dashboards; mobile offers a read-only overview tab.
    return (
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: '#2563EB' }}>
        <Tabs.Screen name="dashboard" options={{ title: 'Overview', tabBarIcon: ({ color }) => <LayoutDashboard color={color} size={22} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <User color={color} size={22} /> }} />
        <Tabs.Screen name="home" options={{ href: null }} />
        <Tabs.Screen name="vehicles" options={{ href: null }} />
        <Tabs.Screen name="raise" options={{ href: null }} />
        <Tabs.Screen name="track" options={{ href: null }} />
      </Tabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#2563EB',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 6, borderTopColor: '#E2E8F0' },
        tabBarLabelStyle: { fontFamily: 'Inter_500Medium', fontSize: 11 },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: ({ color }) => <Home color={color} size={22} /> }} />
      <Tabs.Screen name="vehicles" options={{ title: 'My Vehicles', tabBarIcon: ({ color }) => <Car color={color} size={22} /> }} />
      <Tabs.Screen name="raise" options={{ title: 'Raise', tabBarIcon: ({ color }) => <PlusCircle color={color} size={26} /> }} />
      <Tabs.Screen name="track" options={{ title: 'Track', tabBarIcon: ({ color }) => <ClipboardList color={color} size={22} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <User color={color} size={22} /> }} />
      <Tabs.Screen name="dashboard" options={{ href: null }} />
    </Tabs>
  );
}

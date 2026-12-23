import React from 'react';
import { Tabs, Redirect } from 'expo-router';
import { View } from 'react-native';
import { Home, Car, PlusCircle, ClipboardList, User, LayoutDashboard } from 'lucide-react-native';
import { useAuthStore } from '@/lib/auth-store';

const ACTIVE = '#0D9488';
const INACTIVE = '#94A3B8';

export default function TabsLayout() {
  const { uid, context, ready } = useAuthStore();
  if (ready && !uid) return <Redirect href="/(auth)/login" />;
  const role = context?.role ?? 'customer';

  if (role !== 'customer') {
    // Staff roles (dealership / manufacturer / super admin) use the web dashboards; mobile offers a read-only overview tab.
    return (
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: ACTIVE,
          tabBarInactiveTintColor: INACTIVE,
          tabBarStyle: { height: 62, paddingBottom: 8, paddingTop: 6, backgroundColor: '#FFFFFF', borderTopColor: '#E2E8F0', elevation: 8 },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}
      >
        <Tabs.Screen name="dashboard" options={{ title: 'Overview', tabBarIcon: ({ color, focused }) => <LayoutDashboard color={color} size={21} strokeWidth={focused ? 2.2 : 1.8} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, focused }) => <User color={color} size={21} strokeWidth={focused ? 2.2 : 1.8} /> }} />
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
        tabBarActiveTintColor: ACTIVE,
        tabBarInactiveTintColor: INACTIVE,
        tabBarStyle: { height: 68, paddingBottom: 10, paddingTop: 7, backgroundColor: '#FFFFFF', borderTopColor: '#E2E8F0', elevation: 10 },
        tabBarLabelStyle: { fontSize: 10.5, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: ({ color, focused }) => <Home color={color} size={21} strokeWidth={focused ? 2.2 : 1.8} /> }} />
      <Tabs.Screen name="vehicles" options={{ title: 'Vehicles', tabBarIcon: ({ color, focused }) => <Car color={color} size={21} strokeWidth={focused ? 2.2 : 1.8} /> }} />
      <Tabs.Screen
        name="raise"
        options={{
          title: 'Raise',
          tabBarIcon: () => (
            <View
              style={{
                width: 48,
                height: 48,
                marginTop: -22,
                borderRadius: 16,
                backgroundColor: '#0D9488',
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 3,
                borderColor: '#FFFFFF',
                shadowColor: '#0F172A',
                shadowOpacity: 0.18,
                shadowRadius: 10,
                shadowOffset: { width: 0, height: 4 },
                elevation: 6,
              }}
            >
              <PlusCircle color="#FFFFFF" size={24} strokeWidth={2} />
            </View>
          ),
        }}
      />
      <Tabs.Screen name="track" options={{ title: 'Track', tabBarIcon: ({ color, focused }) => <ClipboardList color={color} size={21} strokeWidth={focused ? 2.2 : 1.8} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, focused }) => <User color={color} size={21} strokeWidth={focused ? 2.2 : 1.8} /> }} />
      <Tabs.Screen name="dashboard" options={{ href: null }} />
    </Tabs>
  );
}

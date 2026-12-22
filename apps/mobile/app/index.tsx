import React from 'react';
import { Redirect } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useAuthStore, roleHome } from '@/lib/auth-store';

export default function Index() {
  const { ready, uid, context } = useAuthStore();
  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-navy-900">
        <ActivityIndicator color="#22D3EE" size="large" />
      </View>
    );
  }
  if (!uid) return <Redirect href="/(auth)/login" />;
  return <Redirect href={roleHome(context?.role) as never} />;
}

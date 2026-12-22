import React from 'react';
import { View, Text, ScrollView, Pressable, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LogOut, ShieldCheck, Globe, Bell, MapPin, Phone, Mail } from 'lucide-react-native';
import { useAuthStore } from '@/lib/auth-store';
import { useMyProfile } from '@/lib/api';
import { Card, ScreenHeader, Body, Button } from '@/components/ui';

export default function ProfileScreen() {
  const router = useRouter();
  const { context, logout } = useAuthStore();
  const profile = useMyProfile();
  const p = (profile.data ?? context?.profile ?? {}) as { full_name?: string; email?: string; phone?: string; city?: string; state?: string; primary_role?: string; preferred_language?: string };
  const role = context?.role ?? p.primary_role ?? 'customer';

  const confirmLogout = () => {
    Alert.alert('Sign out?', 'You will need to sign in again to access your complaints.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: async () => { await logout(); router.replace('/(auth)/login'); } },
    ]);
  };

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="pt-3"><ScreenHeader title="Profile" subtitle="Your account and preferences." /></View>

        <Card className="mb-4 items-center py-6">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-electric-600">
            <Text className="font-display text-2xl text-white">{(p.full_name ?? 'EV').split(' ').map((x) => x[0]).join('').slice(0, 2)}</Text>
          </View>
          <Text className="mt-3 font-display text-lg text-navy-900">{p.full_name ?? 'Customer'}</Text>
          <View className="mt-2 flex-row items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1">
            <ShieldCheck color="#2563EB" size={14} />
            <Text className="font-semibold text-xs capitalize text-electric-700">{role.replace('_', ' ')}</Text>
          </View>
        </Card>

        <Card className="mb-4">
          <View className="mb-3 flex-row items-center gap-3"><Mail color="#64748B" size={18} /><Body>{p.email ?? '—'}</Body></View>
          <View className="mb-3 flex-row items-center gap-3"><Phone color="#64748B" size={18} /><Body>{p.phone ? `+91 ${p.phone}` : 'No mobile number'}</Body></View>
          <View className="mb-3 flex-row items-center gap-3"><MapPin color="#64748B" size={18} /><Body>{[p.city, p.state].filter(Boolean).join(', ') || 'No address saved'}</Body></View>
          <View className="flex-row items-center gap-3"><Globe color="#64748B" size={18} /><Body>Language: {p.preferred_language === 'ta' ? 'தமிழ்' : p.preferred_language === 'hi' ? 'हिन्दी' : 'English'}</Body></View>
        </Card>

        <Card className="mb-4">
          <View className="flex-row items-center gap-3"><Bell color="#64748B" size={18} /><View className="flex-1"><Text className="font-semibold text-sm text-navy-900">Notifications</Text><Body>Push alerts for status changes, messages and appointments via Firebase Cloud Messaging.</Body></View></View>
        </Card>

        <Card className="mb-5">
          <Text className="font-semibold text-sm text-navy-900">Security</Text>
          <Body className="mt-1">Sessions are issued by Firebase Authentication. Supabase verifies the Firebase ID token and enforces role-based Row Level Security on every request. Profile edits, vehicle management and data export are available in the web portal.</Body>
        </Card>

        <Button variant="danger" onPress={confirmLogout}>
          <View className="flex-row items-center gap-2"><LogOut color="#fff" size={18} /><Text className="font-semibold text-[15px] text-white">Sign out</Text></View>
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}

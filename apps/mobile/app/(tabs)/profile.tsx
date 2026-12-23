import React from 'react';
import { View, Text, ScrollView, Pressable, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LogOut, ShieldCheck, Globe, Bell, MapPin, Phone, Mail, ChevronRight, Sparkles } from 'lucide-react-native';
import { useAuthStore } from '@/lib/auth-store';
import { useMyProfile } from '@/lib/api';
import { Card, ScreenHeader, Body, softShadow } from '@/components/ui';

const ROLE_LABEL: Record<string, string> = {
  customer: 'Customer',
  dealership_owner: 'Dealership',
  manufacturer_owner: 'Manufacturer',
  super_admin: 'Super Admin',
};

export default function ProfileScreen() {
  const router = useRouter();
  const { context, logout } = useAuthStore();
  const profile = useMyProfile();
  const p = (profile.data ?? context?.profile ?? {}) as { full_name?: string; email?: string; phone?: string; city?: string; state?: string; primary_role?: string; preferred_language?: string };
  const role = context?.role ?? p.primary_role ?? 'customer';
  const org = (context?.organization as { name?: string } | null)?.name;
  const initials = (p.full_name ?? 'EV').split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();

  const confirmLogout = () => {
    Alert.alert('Sign out?', 'You will need to sign in again to access your complaints.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: async () => { await logout(); router.replace('/(auth)/login'); } },
    ]);
  };

  const rows = [
    { icon: <Mail color="#0D9488" size={17} />, label: 'Email address', value: p.email ?? '—' },
    { icon: <Phone color="#0D9488" size={17} />, label: 'Mobile number', value: p.phone ? `+91 ${p.phone}` : 'No mobile number' },
    { icon: <MapPin color="#0D9488" size={17} />, label: 'Location', value: [p.city, p.state].filter(Boolean).join(', ') || 'No address saved' },
    { icon: <Globe color="#0D9488" size={17} />, label: 'Language', value: p.preferred_language === 'ta' ? 'தமிழ் (Tamil)' : p.preferred_language === 'hi' ? 'हिन्दी (Hindi)' : 'English' },
  ];

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}>
        <View className="pt-3">
          <ScreenHeader eyebrow="Account" title="Profile" subtitle="Your account and preferences." />
        </View>

        {/* Identity card */}
        <Card className="mb-4 items-center overflow-hidden px-4 pb-5 pt-6">
          <View className="h-20 w-20 items-center justify-center rounded-2xl bg-electric-600">
            <Text className="text-[26px] font-bold text-white">{initials}</Text>
          </View>
          <Text className="mt-3 text-[19px] font-bold tracking-tight text-navy-900">{p.full_name ?? 'Customer'}</Text>
          {org ? <Text className="mt-0.5 text-[12px] text-slate-500">{org}</Text> : null}
          <View className="mt-2.5 flex-row items-center gap-1.5 rounded-full border border-electric-100 bg-electric-50 px-3 py-1">
            <ShieldCheck color="#0F766E" size={13} />
            <Text className="text-[11.5px] font-semibold text-electric-700">{ROLE_LABEL[role] ?? role}</Text>
          </View>
        </Card>

        {/* Contact details */}
        <Card className="mb-4 overflow-hidden p-0">
          {rows.map((row, i) => (
            <View key={row.label} className={`flex-row items-center gap-3 px-4 py-3.5 ${i > 0 ? 'border-t border-slate-100' : ''}`}>
              <View className="h-9 w-9 items-center justify-center rounded-lg bg-electric-50">{row.icon}</View>
              <View className="flex-1">
                <Text className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{row.label}</Text>
                <Text className="mt-0.5 text-[13.5px] font-medium text-navy-900" numberOfLines={1}>{row.value}</Text>
              </View>
            </View>
          ))}
        </Card>

        {/* Notifications */}
        <Card className="mb-4 flex-row items-center gap-3 p-4">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-sky-50"><Bell color="#0284C7" size={18} /></View>
          <View className="flex-1">
            <Text className="text-[13.5px] font-semibold text-navy-900">Notifications</Text>
            <Body className="mt-0.5 text-[12px]">Push alerts for status changes, messages and appointments via Firebase Cloud Messaging.</Body>
          </View>
          <ChevronRight color="#94A3B8" size={18} />
        </Card>

        {/* Security */}
        <Card className="mb-5 p-4">
          <View className="mb-2 flex-row items-center gap-2">
            <Sparkles color="#0D9488" size={15} />
            <Text className="text-[13.5px] font-semibold text-navy-900">Security &amp; workspace</Text>
          </View>
          <Body className="text-[12.5px] leading-5">
            Sessions are issued by Firebase Authentication. Supabase verifies the Firebase ID token and enforces role-based Row Level Security on every request. Profile edits, vehicle management and data export are available in the web portal.
          </Body>
        </Card>

        <Pressable
          onPress={confirmLogout}
          className="h-12 flex-row items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 active:bg-red-100"
          style={softShadow}
        >
          <LogOut color="#DC2626" size={18} />
          <Text className="text-[15px] font-semibold text-red-600">Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

import React from 'react';
import { View, Text, ScrollView, Pressable, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Phone, Siren, ShieldAlert, TriangleAlert } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { Button, Card, Body } from '@/components/ui';

export default function EmergencyScreen() {
  const router = useRouter();
  const contacts = useQuery({
    queryKey: ['emergency-contacts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('emergency_contacts').select('*').eq('is_active', true).order('sort_order');
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; label: string; description: string; phone: string; is_verified: boolean }>;
    },
  });

  const call = async (phone: string) => {
    const url = `tel:${phone.replace(/[^0-9+]/g, '')}`;
    const supported = await Linking.canOpenURL(url);
    if (supported) await Linking.openURL(url);
    else Alert.alert('Call unavailable', `Dial ${phone} from a phone.`);
  };

  const list = contacts.data ?? [
    { id: 'ec112', label: 'National Emergency Number (India)', description: 'Police, fire and emergency response', phone: '112', is_verified: true },
    { id: 'ec108', label: 'Ambulance (India)', description: 'Medical emergency ambulance service', phone: '108', is_verified: true },
  ];

  return (
    <SafeAreaView className="flex-1 bg-red-700">
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16 }}>
        <View className="mb-5 items-center pt-4">
          <View className="h-16 w-16 items-center justify-center rounded-3xl bg-white/20"><Siren color="#fff" size={32} /></View>
          <Text className="mt-3 text-center font-display text-2xl text-white">Need help right now?</Text>
          <Text className="mt-2 text-center font-sans text-sm leading-5 text-red-100">Smoke, fire, burning smell, brake failure or the vehicle shutting down in traffic? Stop safely and call emergency services first.</Text>
        </View>

        <Pressable onPress={() => void call('112')} className="mb-3 flex-row items-center justify-between rounded-card bg-white p-4">
          <View className="flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-red-600"><Phone color="#fff" size={20} /></View>
            <View><Text className="font-sans text-[11px] font-semibold uppercase text-slate-500">Call now</Text><Text className="font-display text-lg text-navy-900">112 — Emergency</Text></View>
          </View>
          <TriangleAlert color="#DC2626" size={20} />
        </Pressable>

        {list.map((c) => (
          <Pressable key={c.id} onPress={() => void call(c.phone)} className="mb-3 flex-row items-center justify-between rounded-card border border-white/25 bg-white/10 p-4">
            <View className="flex-1 pr-3">
              <View className="flex-row items-center gap-2">
                <ShieldAlert color="#fff" size={16} />
                <Text className="font-semibold text-sm text-white">{c.label}</Text>
              </View>
              <Text className="mt-0.5 font-sans text-xs text-red-100">{c.description ?? ''}</Text>
              <Text className="mt-1 font-mono text-base font-bold text-white">{c.phone}</Text>
            </View>
            <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white/20"><Phone color="#fff" size={18} /></View>
          </Pressable>
        ))}

        <Card className="mt-3">
          <Text className="font-display text-base text-navy-900">While you wait</Text>
          <Body className="mt-2">• Pull over away from traffic and switch on hazard lights.</Body>
          <Body className="mt-1">• If you see smoke or flames, switch off the vehicle and keep people at least 15 metres away.</Body>
          <Body className="mt-1">• Do not charge, restart or touch high-voltage components.</Body>
          <Body className="mt-1">• If anyone is injured, call 108 for an ambulance first.</Body>
        </Card>

        <Button className="mt-5" onPress={() => router.push('/(tabs)/raise')}>Raise an emergency complaint</Button>
        <Button variant="ghost" className="mt-2" onPress={() => router.back()}>Back</Button>
      </ScrollView>
    </SafeAreaView>
  );
}

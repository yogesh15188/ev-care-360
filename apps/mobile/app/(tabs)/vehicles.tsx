import React from 'react';
import { View, Text, FlatList, RefreshControl, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BadgeCheck, ShieldCheck } from 'lucide-react-native';
import { useVehicles } from '@/lib/api';
import { ScreenHeader, EmptyState, Card, Body } from '@/components/ui';

export default function VehiclesScreen() {
  const { data, isLoading, refetch, isRefetching } = useVehicles();
  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <FlatList
        className="flex-1 px-4"
        data={data ?? []}
        keyExtractor={(v) => v.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#2563EB" />}
        ListHeaderComponent={<View className="pt-3"><ScreenHeader title="My Vehicles" subtitle="Registered EVs under your account. Add vehicles from the web portal or the full app build." /></View>}
        ListEmptyComponent={isLoading ? <ActivityIndicator color="#2563EB" className="my-10" /> : <EmptyState title="No vehicles yet" hint="Register your EV to raise complaints and track warranty." />}
        renderItem={({ item }) => (
          <Card className="mb-3 overflow-hidden p-0">
            <View className="bg-electric-600 p-4">
              <View className="flex-row items-center justify-between">
                <Text className="font-display text-lg text-white">{item.vehicle_models?.name ?? 'Electric Vehicle'}</Text>
                <View className="flex-row items-center gap-1 rounded-full bg-white/20 px-2 py-0.5">
                  <BadgeCheck color="#fff" size={12} />
                  <Text className="text-[10px] font-semibold capitalize text-white">{item.verification_status}</Text>
                </View>
              </View>
              <Text className="mt-1 font-sans text-xs text-blue-100">{item.vehicle_variants?.name ?? 'Variant'} · {item.colour ?? 'Colour not set'}</Text>
              <View className="mt-3 self-start rounded-lg bg-navy-900/70 px-3 py-1">
                <Text className="font-mono text-sm font-bold tracking-widest text-white">{item.registration_number.replace(/(.{2})(\d{2})([A-Z]+)(\d{4})/, '$1 $2 $3 $4')}</Text>
              </View>
            </View>
            <View className="flex-row justify-between p-4">
              <View><Text className="font-sans text-[10px] uppercase text-slate-500">Odometer</Text><Text className="font-semibold text-sm text-navy-900">{item.odometer_km.toLocaleString('en-IN')} km</Text></View>
              <View><Text className="font-sans text-[10px] uppercase text-slate-500">Warranty</Text><View className="flex-row items-center gap-1"><ShieldCheck color="#10B981" size={14} /><Text className="font-semibold text-sm capitalize text-navy-900">{item.warranty_status}</Text></View></View>
              <View><Text className="font-sans text-[10px] uppercase text-slate-500">Battery</Text><Text className="font-semibold text-sm text-navy-900">{item.battery_capacity_kwh ? `${item.battery_capacity_kwh} kWh` : '—'}</Text></View>
            </View>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}

export function VehicleHint() {
  return <Body>Vehicle details are verified by your dealership.</Body>;
}

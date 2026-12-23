import React from 'react';
import { View, Text, FlatList, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BadgeCheck, ShieldCheck, Gauge, BatteryCharging, Car } from 'lucide-react-native';
import { useVehicles } from '@/lib/api';
import { ScreenHeader, EmptyState, Card, Body } from '@/components/ui';

const VEHICLE_PHOTOS: Record<string, number> = {
  'tiago-ev': require('../../assets/vehicles/tiago-ev.jpg'),
  'tigor-ev': require('../../assets/vehicles/tigor-ev.jpg'),
  'punch-ev': require('../../assets/vehicles/punch-ev.jpg'),
  'nexon-ev': require('../../assets/vehicles/nexon-ev.jpg'),
  'curvv-ev': require('../../assets/vehicles/curvv-ev.jpg'),
  'harrier-ev': require('../../assets/vehicles/harrier-ev.jpg'),
  'sierra-ev': require('../../assets/vehicles/sierra-ev.jpg'),
};

function formatPlate(reg: string) {
  return reg.replace(/(.{2})(\d{2})([A-Z]+)(\d{4})/, '$1 $2 $3 $4');
}

export default function VehiclesScreen() {
  const { data, isLoading, refetch, isRefetching } = useVehicles();
  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <FlatList
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 36 }}
        data={data ?? []}
        keyExtractor={(v) => v.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#0D9488" colors={['#0D9488']} />}
        ListHeaderComponent={
          <View className="pt-3">
            <ScreenHeader eyebrow="My garage" title="My Vehicles" subtitle="Registered EVs under your account, verified by your dealership." />
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator color="#0D9488" className="my-10" />
          ) : (
            <EmptyState title="No vehicles yet" hint="Register your EV to raise complaints and track warranty." icon={<Car color="#0D9488" size={22} />} />
          )
        }
        renderItem={({ item }) => {
          const slug = item.vehicle_models?.slug ?? '';
          const photo = VEHICLE_PHOTOS[slug] ?? VEHICLE_PHOTOS['nexon-ev'];
          const warrantyActive = item.warranty_status === 'active' || item.warranty_status === 'extended';
          return (
            <Card className="mb-4 overflow-hidden p-0">
              <View style={{ height: 170, backgroundColor: '#F1F5F9' }}>
                <Image source={photo} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                <View className="absolute left-3 top-3 flex-row items-center gap-1.5 rounded-lg border border-emerald-100 bg-white/95 px-2.5 py-1">
                  <BadgeCheck color="#059669" size={13} />
                  <Text className="text-[11px] font-semibold capitalize text-emerald-700">{item.verification_status}</Text>
                </View>
                <View className="absolute right-3 top-3 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1">
                  <Text className="font-mono text-[11px] font-bold tracking-widest text-navy-900">{formatPlate(item.registration_number)}</Text>
                </View>
                {item.is_primary ? (
                  <View className="absolute bottom-3 left-3 rounded-lg bg-navy-900/80 px-2.5 py-1">
                    <Text className="text-[10.5px] font-semibold uppercase tracking-wide text-white">Primary vehicle</Text>
                  </View>
                ) : null}
              </View>

              <View className="p-4">
                <Text className="text-[18px] font-bold leading-6 tracking-tight text-navy-900">{item.vehicle_models?.name ?? 'Electric Vehicle'}</Text>
                <Text className="mt-1 text-[12.5px] text-slate-500">
                  {item.vehicle_variants?.name ?? 'Variant'} · {item.colour ?? 'Colour not set'}
                </Text>

                <View className="mt-4 flex-row rounded-xl border border-slate-100 bg-slate-50">
                  <View className="flex-1 items-center px-2 py-3">
                    <Gauge color="#0D9488" size={16} />
                    <Text className="mt-1.5 text-[14px] font-bold text-navy-900" style={{ fontVariant: ['tabular-nums'] }}>
                      {item.odometer_km.toLocaleString('en-IN')}
                    </Text>
                    <Text className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">km driven</Text>
                  </View>
                  <View className="w-px bg-slate-200" />
                  <View className="flex-1 items-center px-2 py-3">
                    <ShieldCheck color={warrantyActive ? '#059669' : '#94A3B8'} size={16} />
                    <Text className={`mt-1.5 text-[14px] font-bold capitalize ${warrantyActive ? 'text-emerald-700' : 'text-slate-500'}`}>{item.warranty_status}</Text>
                    <Text className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">warranty</Text>
                  </View>
                  <View className="w-px bg-slate-200" />
                  <View className="flex-1 items-center px-2 py-3">
                    <BatteryCharging color="#0284C7" size={16} />
                    <Text className="mt-1.5 text-[14px] font-bold text-navy-900" style={{ fontVariant: ['tabular-nums'] }}>
                      {item.battery_capacity_kwh ? `${item.battery_capacity_kwh} kWh` : '—'}
                    </Text>
                    <Text className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">battery</Text>
                  </View>
                </View>
              </View>
            </Card>
          );
        }}
        ListFooterComponent={
          (data ?? []).length > 0 ? (
            <View className="flex-row items-center justify-center gap-2 py-2">
              <ShieldCheck color="#059669" size={14} />
              <Body className="text-[11.5px]">Vehicle details are verified by your dealership.</Body>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

export function VehicleHint() {
  return <Body>Vehicle details are verified by your dealership.</Body>;
}

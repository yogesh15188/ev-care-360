import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Zap, Plus, Siren, Bell, ShieldCheck, MapPin, ChevronRight, Clock } from 'lucide-react-native';
import { useAuthStore } from '@/lib/auth-store';
import { useComplaints, useVehicles, useNotifications } from '@/lib/api';
import { Card, Body, Title, StatusPill, PriorityPill, EmptyState } from '@/components/ui';

/** Studio photography per model (bundled, optimised 1280×854 JPEG). */
const VEHICLE_PHOTOS: Record<string, number> = {
  'tiago-ev': require('../../assets/vehicles/tiago-ev.jpg'),
  'tigor-ev': require('../../assets/vehicles/tigor-ev.jpg'),
  'punch-ev': require('../../assets/vehicles/punch-ev.jpg'),
  'nexon-ev': require('../../assets/vehicles/nexon-ev.jpg'),
  'curvv-ev': require('../../assets/vehicles/curvv-ev.jpg'),
  'harrier-ev': require('../../assets/vehicles/harrier-ev.jpg'),
  'sierra-ev': require('../../assets/vehicles/sierra-ev.jpg'),
};

export default function HomeScreen() {
  const router = useRouter();
  const { context, uid } = useAuthStore();
  const profile = context?.profile as { full_name?: string } | null;
  const vehicles = useVehicles();
  const complaints = useComplaints();
  const notifications = useNotifications();
  const refreshing = vehicles.isRefetching || complaints.isRefetching;
  const onRefresh = () => { void vehicles.refetch(); void complaints.refetch(); void notifications.refetch(); };

  const myVehicles = vehicles.data ?? [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const vehicle = myVehicles[Math.min(selectedIdx, Math.max(myVehicles.length - 1, 0))];
  const vehiclePhoto = vehicle ? VEHICLE_PHOTOS[(vehicle.vehicle_models as { slug?: string } | undefined)?.slug ?? ''] ?? VEHICLE_PHOTOS['nexon-ev'] : null;
  const open = (complaints.data ?? []).filter((c) => !['closed', 'cancelled', 'resolved_by_dealership', 'resolved_by_manufacturer'].includes(c.status));
  const unread = (notifications.data ?? []).filter((n) => (n as { user_id?: string; is_read?: boolean }).user_id === uid && !(n as { is_read?: boolean }).is_read).length;
  const needsYou = open.filter((c) => ['awaiting_customer_response', 'resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation'].includes(c.status));

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563EB" />}
      >
        <View className="mb-4 mt-3 flex-row items-center justify-between">
          <View className="flex-1">
            <Text className="font-sans text-xs uppercase tracking-wider text-slate-500">Welcome back</Text>
            <Title numberOfLines={1}>Hi, {(profile?.full_name ?? 'there').split(' ')[0]}</Title>
          </View>
          <Pressable onPress={() => router.push('/(tabs)/profile')} className="relative h-11 w-11 items-center justify-center rounded-2xl bg-white">
            <Bell color="#0F172A" size={20} />
            {unread > 0 ? <View className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-critical" /> : null}
          </Pressable>
        </View>

        {/* Vehicle showcase — studio photography is the hero of the home screen */}
        {vehicles.isLoading ? <ActivityIndicator color="#1649B8" className="my-6" /> : null}

        {myVehicles.length === 0 && !vehicles.isLoading ? (
          <View className="mb-5 overflow-hidden rounded-card border border-slate-200 bg-white">
            <Image source={require('../../assets/vehicles/hero-dark.jpg')} style={{ width: '100%', height: 150 }} resizeMode="cover" />
            <View className="p-4">
              <Text className="font-display text-lg text-navy-900">Add your electric vehicle</Text>
              <Body className="mt-1">Register your EV to raise complaints, track warranty and book service.</Body>
            </View>
          </View>
        ) : null}

        {vehicle ? (
          <View className="mb-4 overflow-hidden rounded-card border border-slate-200 bg-white">
            {myVehicles.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="border-b border-slate-200 bg-slate-50 px-3 py-2">
                {myVehicles.map((v, i) => {
                  const active = i === Math.min(selectedIdx, myVehicles.length - 1);
                  return (
                    <Pressable key={v.id} onPress={() => setSelectedIdx(i)} className={`mr-2 rounded-[9px] border px-3 py-1.5 ${active ? 'border-slate-300 bg-white' : 'border-transparent'}`}>
                      <Text className={`font-medium text-xs ${active ? 'text-navy-900' : 'text-slate-500'}`}>{(v.vehicle_models?.name ?? 'EV').replace('Tata ', '')}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            <View style={{ backgroundColor: '#EEF1F5', height: 190 }}>
              {vehiclePhoto ? <Image source={vehiclePhoto} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
            </View>
            <View className="p-4">
              <Text className="font-display text-[22px] leading-7 text-navy-900">{vehicle.vehicle_models?.name ?? 'Electric Vehicle'}</Text>
              <Text className="mt-0.5 font-sans text-[13px] text-slate-500">{vehicle.vehicle_variants?.name ?? 'Variant pending'} · {vehicle.colour ?? 'Colour not set'}</Text>
              <View className="mt-3 flex-row flex-wrap items-center gap-2">
                <View className="rounded-[7px] border border-slate-200 bg-white px-2.5 py-1">
                  <Text className="font-mono text-xs font-semibold tracking-widest text-navy-900">{vehicle.registration_number.replace(/(.{2})(\d{2})([A-Z]+)(\d{4})/, '$1 $2 $3 $4')}</Text>
                </View>
                <View className={`rounded-[7px] px-2 py-1 ${vehicle.warranty_status === 'active' || vehicle.warranty_status === 'extended' ? 'bg-emerald-50' : 'bg-slate-100'}`}>
                  <Text className={`text-[11px] font-medium capitalize ${vehicle.warranty_status === 'active' || vehicle.warranty_status === 'extended' ? 'text-emerald-600' : 'text-slate-500'}`}>Warranty {vehicle.warranty_status}</Text>
                </View>
                <View className="rounded-[7px] bg-slate-100 px-2 py-1">
                  <Text className="text-[11px] font-medium text-slate-600">{vehicle.odometer_km.toLocaleString('en-IN')} km</Text>
                </View>
              </View>
              <View className="mt-4 flex-row gap-2">
                <Pressable onPress={() => router.push('/(tabs)/raise')} className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-[10px] bg-electric-600 active:bg-electric-700">
                  <Plus color="#fff" size={18} />
                  <Text className="font-semibold text-[15px] text-white">Report an Issue</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/(tabs)/vehicles')} className="h-12 items-center justify-center rounded-[10px] border border-slate-300 px-4 active:bg-slate-50">
                  <Text className="font-semibold text-[14px] text-navy-900">Details</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}

        {/* Quick actions */}
        <View className="mb-4 flex-row gap-2.5">
          {[
            { label: 'Track', icon: <Clock color="#101214" size={19} />, onPress: () => router.push('/(tabs)/track') },
            { label: 'Vehicles', icon: <ChevronRight color="#101214" size={19} />, onPress: () => router.push('/(tabs)/vehicles') },
            { label: 'Emergency', icon: <Siren color="#C83232" size={19} />, onPress: () => router.push('/emergency') },
          ].map((a) => (
            <Pressable key={a.label} onPress={a.onPress} className="flex-1 items-center rounded-card border border-slate-200 bg-white py-3 active:bg-slate-50">
              {a.icon}
              <Text className="mt-1.5 font-medium text-xs text-navy-900">{a.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Compact summary */}
        <View className="mb-5 flex-row divide-x divide-slate-200 rounded-card border border-slate-200 bg-white py-3">
          {[
            { label: 'Active complaints', value: open.length },
            { label: 'Needs you', value: needsYou.length },
            { label: 'Vehicles', value: myVehicles.length },
          ].map((s) => (
            <View key={s.label} className="flex-1 items-center">
              <Text className="font-display text-[20px] text-navy-900">{s.value}</Text>
              <Text className="mt-0.5 font-sans text-[11px] text-slate-500">{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Active complaints */}
        <Text className="mb-2 mt-5 font-display text-base text-navy-900">Active complaints</Text>
        {complaints.isLoading ? <ActivityIndicator color="#2563EB" className="my-6" /> : null}
        {open.length === 0 && !complaints.isLoading ? (
          <EmptyState title="No active complaints" hint="If something goes wrong with your EV, raise a complaint and we will connect you to your service centre." />
        ) : (
          open.slice(0, 4).map((c) => (
            <Pressable key={c.id} onPress={() => router.push(`/complaint/${c.id}`)} className="mb-3 rounded-card border border-slate-200 bg-white p-4">
              <View className="flex-row items-center justify-between">
                <Text className="font-mono text-[11px] font-bold text-electric-600">{c.complaint_number}</Text>
                <PriorityPill priority={c.priority} />
              </View>
              <Text className="mt-1.5 font-semibold text-[15px] text-navy-900" numberOfLines={2}>{c.title}</Text>
              <View className="mt-2 flex-row items-center justify-between">
                <StatusPill status={c.status} />
                {c.sla_ack_due_at && !c.first_acknowledged_at ? (
                  <View className="flex-row items-center gap-1"><Clock color="#F59E0B" size={12} /><Text className="font-sans text-[11px] text-amber-600">Ack due {new Date(c.sla_ack_due_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</Text></View>
                ) : null}
              </View>
            </Pressable>
          ))
        )}

        <View className="mt-3 flex-row items-center justify-center gap-2">
          <ShieldCheck color="#10B981" size={14} />
          <Text className="font-sans text-[11px] text-slate-500">Live updates via Supabase Realtime · Push via FCM</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Plus, Siren, Bell, ShieldCheck, Clock, Car, ClipboardList, AlertTriangle, ArrowRight } from 'lucide-react-native';
import { useAuthStore } from '@/lib/auth-store';
import { useComplaints, useVehicles, useNotifications } from '@/lib/api';
import { Card, StatusPill, PriorityPill, EmptyState, SectionHeader, softShadow, cn } from '@/components/ui';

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

const RESOLVED_STATUSES = ['closed', 'cancelled', 'resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation'];

function formatPlate(reg: string) {
  return reg.replace(/(.{2})(\d{2})([A-Z]+)(\d{4})/, '$1 $2 $3 $4');
}

function ago(iso: string) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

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
  const all = complaints.data ?? [];
  const open = all.filter((c) => !RESOLVED_STATUSES.includes(c.status));
  const unread = (notifications.data ?? []).filter((n) => (n as { user_id?: string; is_read?: boolean }).user_id === uid && !(n as { is_read?: boolean }).is_read).length;
  const needsYou = open.filter((c) => ['awaiting_customer_response', 'resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation'].includes(c.status));
  const now = Date.now();

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 36 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#0D9488" colors={['#0D9488']} />}
      >
        {/* Greeting header */}
        <View className="mb-4 mt-3 flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">Welcome back</Text>
            <Text className="mt-1 text-[24px] font-bold leading-7 tracking-tight text-navy-900" numberOfLines={1}>
              Hi, {(profile?.full_name ?? 'there').split(' ')[0]}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            className="relative h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white active:bg-slate-50"
            style={softShadow}
            accessibilityLabel="Open profile"
          >
            <Bell color="#0F172A" size={20} />
            {unread > 0 ? (
              <View className="absolute right-1.5 top-1.5 h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1">
                <Text className="text-[9px] font-bold text-white">{unread > 9 ? '9+' : unread}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Vehicle showcase */}
        {vehicles.isLoading ? <ActivityIndicator color="#0D9488" className="my-8" /> : null}

        {myVehicles.length === 0 && !vehicles.isLoading ? (
          <Card className="mb-4 overflow-hidden p-0">
            <Image source={require('../../assets/vehicles/hero-dark.jpg')} style={{ width: '100%', height: 150 }} resizeMode="cover" />
            <View className="p-4">
              <Text className="text-[17px] font-bold text-navy-900">Add your electric vehicle</Text>
              <Text className="mt-1 text-[13px] leading-5 text-slate-500">Register your EV to raise complaints, track warranty and book service.</Text>
            </View>
          </Card>
        ) : null}

        {vehicle ? (
          <Card className="mb-4 overflow-hidden p-0">
            {myVehicles.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="border-b border-slate-100 bg-slate-50 px-3 py-2" contentContainerStyle={{ gap: 8 }}>
                {myVehicles.map((v, i) => {
                  const active = i === Math.min(selectedIdx, myVehicles.length - 1);
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => setSelectedIdx(i)}
                      className={cn('rounded-lg border px-3 py-1.5', active ? 'border-electric-200 bg-electric-50' : 'border-transparent bg-transparent')}
                    >
                      <Text className={cn('text-[12px] font-semibold', active ? 'text-electric-700' : 'text-slate-500')}>
                        {(v.vehicle_models?.name ?? 'EV').replace('Tata ', '')}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Studio photo with floating chips */}
            <View style={{ height: 210, backgroundColor: '#F1F5F9' }}>
              {vehiclePhoto ? <Image source={vehiclePhoto} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
              <View className="absolute left-3 top-3 flex-row items-center gap-1.5 rounded-lg border border-emerald-100 bg-white/95 px-2.5 py-1">
                <ShieldCheck color="#059669" size={13} />
                <Text className="text-[11px] font-semibold capitalize text-emerald-700">Warranty {vehicle.warranty_status}</Text>
              </View>
              <View className="absolute right-3 top-3 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1">
                <Text className="font-mono text-[11px] font-bold tracking-widest text-navy-900">{formatPlate(vehicle.registration_number)}</Text>
              </View>
              <View className="absolute bottom-3 right-3 rounded-lg bg-navy-900/80 px-2.5 py-1">
                <Text className="text-[11px] font-medium text-white" style={{ fontVariant: ['tabular-nums'] }}>{vehicle.odometer_km.toLocaleString('en-IN')} km</Text>
              </View>
            </View>

            <View className="p-4">
              <View className="flex-row items-end justify-between">
                <View className="flex-1 pr-3">
                  <Text className="text-[20px] font-bold leading-6 tracking-tight text-navy-900">{vehicle.vehicle_models?.name ?? 'Electric Vehicle'}</Text>
                  <Text className="mt-1 text-[12.5px] text-slate-500">
                    {vehicle.vehicle_variants?.name ?? 'Variant pending'} · {vehicle.colour ?? 'Colour not set'}
                  </Text>
                </View>
              </View>
              <View className="mt-4 flex-row gap-2">
                <Pressable
                  onPress={() => router.push('/(tabs)/raise')}
                  className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-electric-600 active:bg-electric-700"
                >
                  <Plus color="#fff" size={18} />
                  <Text className="text-[15px] font-semibold text-white">Report an Issue</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/(tabs)/vehicles')}
                  className="h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 active:bg-slate-50"
                >
                  <Text className="text-[14px] font-semibold text-navy-900">Details</Text>
                </Pressable>
              </View>
            </View>
          </Card>
        ) : null}

        {/* Summary tiles */}
        <View className="mb-4 flex-row gap-2.5">
          <Pressable onPress={() => router.push('/(tabs)/track')} className="flex-1 rounded-card border border-slate-200 bg-white p-3 active:bg-slate-50" style={softShadow}>
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-electric-50"><ClipboardList color="#0D9488" size={16} /></View>
            <Text className="mt-2.5 text-[22px] font-bold leading-none text-navy-900" style={{ fontVariant: ['tabular-nums'] }}>{open.length}</Text>
            <Text className="mt-1.5 text-[11px] font-medium text-slate-500">Active complaints</Text>
          </Pressable>
          <Pressable onPress={() => needsYou[0] && router.push(`/complaint/${needsYou[0].id}`)} className="flex-1 rounded-card border border-slate-200 bg-white p-3 active:bg-slate-50" style={softShadow}>
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-amber-50"><AlertTriangle color="#D97706" size={16} /></View>
            <Text className={cn('mt-2.5 text-[22px] font-bold leading-none', needsYou.length > 0 ? 'text-amber-600' : 'text-navy-900')} style={{ fontVariant: ['tabular-nums'] }}>{needsYou.length}</Text>
            <Text className="mt-1.5 text-[11px] font-medium text-slate-500">Needs you</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/(tabs)/vehicles')} className="flex-1 rounded-card border border-slate-200 bg-white p-3 active:bg-slate-50" style={softShadow}>
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-emerald-50"><Car color="#059669" size={16} /></View>
            <Text className="mt-2.5 text-[22px] font-bold leading-none text-navy-900" style={{ fontVariant: ['tabular-nums'] }}>{myVehicles.length}</Text>
            <Text className="mt-1.5 text-[11px] font-medium text-slate-500">Vehicles</Text>
          </Pressable>
        </View>

        {/* Attention callout */}
        {needsYou.length > 0 ? (
          <Pressable
            onPress={() => router.push(`/complaint/${needsYou[0].id}`)}
            className="mb-4 flex-row items-center gap-3 rounded-card border border-amber-200 bg-amber-50 p-3.5 active:bg-amber-100"
          >
            <View className="h-9 w-9 items-center justify-center rounded-lg bg-amber-100"><AlertTriangle color="#B45309" size={18} /></View>
            <View className="flex-1">
              <Text className="text-[13px] font-semibold text-amber-900">{needsYou.length} complaint{needsYou.length === 1 ? '' : 's'} need your response</Text>
              <Text className="mt-0.5 text-[11.5px] text-amber-700" numberOfLines={1}>{needsYou[0].title}</Text>
            </View>
            <ArrowRight color="#B45309" size={16} />
          </Pressable>
        ) : null}

        {/* Quick actions */}
        <View className="mb-5 flex-row gap-2.5">
          {[
            { label: 'Track', caption: 'All complaints', icon: <Clock color="#0D9488" size={18} />, bg: 'bg-electric-50', onPress: () => router.push('/(tabs)/track') },
            { label: 'Vehicles', caption: 'My garage', icon: <Car color="#0284C7" size={18} />, bg: 'bg-sky-50', onPress: () => router.push('/(tabs)/vehicles') },
            { label: 'Emergency', caption: '24×7 help', icon: <Siren color="#DC2626" size={18} />, bg: 'bg-red-50', onPress: () => router.push('/emergency') },
          ].map((a) => (
            <Pressable key={a.label} onPress={a.onPress} className="flex-1 rounded-card border border-slate-200 bg-white p-3 active:bg-slate-50" style={softShadow}>
              <View className={cn('h-9 w-9 items-center justify-center rounded-xl', a.bg)}>{a.icon}</View>
              <Text className="mt-2 text-[13px] font-semibold text-navy-900">{a.label}</Text>
              <Text className="mt-0.5 text-[10.5px] text-slate-500">{a.caption}</Text>
            </Pressable>
          ))}
        </View>

        {/* Active complaints */}
        <SectionHeader title="Active complaints" subtitle={`${open.length} open · sorted by latest update`} actionLabel="View all" onAction={() => router.push('/(tabs)/track')} />
        {complaints.isLoading ? <ActivityIndicator color="#0D9488" className="my-6" /> : null}
        {open.length === 0 && !complaints.isLoading ? (
          <EmptyState title="No active complaints" hint="If something goes wrong with your EV, raise a complaint and we will connect you to your service centre." icon={<ShieldCheck color="#059669" size={22} />} />
        ) : (
          open.slice(0, 4).map((c) => {
            const cat = (c as { complaints_categories?: { name?: string } }).complaints_categories?.name ?? 'General';
            const overdue = c.sla_resolve_due_at && !c.resolved_at && new Date(c.sla_resolve_due_at).getTime() < now && !RESOLVED_STATUSES.includes(c.status);
            const ackDue = c.sla_ack_due_at && !c.first_acknowledged_at;
            return (
              <Pressable key={c.id} onPress={() => router.push(`/complaint/${c.id}`)} className="mb-3">
                <Card className="p-4">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="font-mono text-[11.5px] font-semibold text-electric-700">{c.complaint_number}</Text>
                    <PriorityPill priority={c.priority} />
                  </View>
                  <Text className="mt-1.5 text-[14.5px] font-semibold leading-5 text-navy-900" numberOfLines={2}>{c.title}</Text>
                  <Text className="mt-1 text-[11.5px] text-slate-500">{cat} · Updated {ago(c.updated_at)}</Text>
                  <View className="mt-3 flex-row items-center justify-between border-t border-slate-100 pt-3">
                    <StatusPill status={c.status} />
                    {overdue ? (
                      <View className="flex-row items-center gap-1">
                        <Clock color="#DC2626" size={12} />
                        <Text className="text-[11px] font-semibold text-red-600">Resolution overdue</Text>
                      </View>
                    ) : ackDue ? (
                      <View className="flex-row items-center gap-1">
                        <Clock color="#D97706" size={12} />
                        <Text className="text-[11px] font-medium text-amber-600">
                          Ack due {new Date(c.sla_ack_due_at!).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}

        <View className="mt-3 flex-row items-center justify-center gap-2">
          <ShieldCheck color="#059669" size={14} />
          <Text className="text-[11px] text-slate-500">Synced with your service centre in real time</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

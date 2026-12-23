import React from 'react';
import { View, Text, ScrollView, Pressable, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ClipboardList, AlertTriangle, ShieldCheck, Building2, ExternalLink, ChevronRight } from 'lucide-react-native';
import { useComplaints } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { Card, Body, ScreenHeader, StatusPill, PriorityPill, SectionHeader, softShadow, cn } from '@/components/ui';

const ROLE_LABEL: Record<string, string> = {
  dealership_owner: 'Dealership',
  manufacturer_owner: 'Manufacturer',
  super_admin: 'Super Admin',
};

/** Read-only mobile overview for dealership / manufacturer / super admin accounts. */
export default function StaffDashboard() {
  const router = useRouter();
  const { context } = useAuthStore();
  const { data, refetch, isRefetching } = useComplaints();
  const org = context?.organization as { name?: string } | null;
  const role = context?.role ?? 'dealership_owner';
  const complaints = data ?? [];
  const open = complaints.filter((c) => !['closed', 'cancelled'].includes(c.status));
  const urgent = open.filter((c) => ['critical', 'emergency'].includes(c.priority));
  const escalated = open.filter((c) => c.status.startsWith('escalated') || c.status === 'under_manufacturer_review');
  const recent = [...complaints].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()).slice(0, 6);

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#0D9488" colors={['#0D9488']} />}
      >
        <View className="pt-3">
          <ScreenHeader
            eyebrow={`${ROLE_LABEL[role] ?? 'Staff'} workspace`}
            title={org?.name ?? 'Tata EV Care'}
            subtitle="Read-only mobile overview · full management in the web dashboard"
          />
        </View>

        {/* KPI tiles */}
        <View className="mb-4 flex-row gap-2.5">
          <View className="flex-1 rounded-card border border-slate-200 bg-white p-3.5" style={softShadow}>
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-electric-50"><ClipboardList color="#0D9488" size={16} /></View>
            <Text className="mt-2.5 text-[24px] font-bold leading-none text-navy-900" style={{ fontVariant: ['tabular-nums'] }}>{open.length}</Text>
            <Text className="mt-1.5 text-[11px] font-medium text-slate-500">Open</Text>
          </View>
          <View className="flex-1 rounded-card border border-slate-200 bg-white p-3.5" style={softShadow}>
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-red-50"><AlertTriangle color="#DC2626" size={16} /></View>
            <Text className={cn('mt-2.5 text-[24px] font-bold leading-none', urgent.length > 0 ? 'text-red-600' : 'text-navy-900')} style={{ fontVariant: ['tabular-nums'] }}>{urgent.length}</Text>
            <Text className="mt-1.5 text-[11px] font-medium text-slate-500">Critical</Text>
          </View>
          <View className="flex-1 rounded-card border border-slate-200 bg-white p-3.5" style={softShadow}>
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-violet-50"><ShieldCheck color="#4F46E5" size={16} /></View>
            <Text className={cn('mt-2.5 text-[24px] font-bold leading-none', escalated.length > 0 ? 'text-violet-600' : 'text-navy-900')} style={{ fontVariant: ['tabular-nums'] }}>{escalated.length}</Text>
            <Text className="mt-1.5 text-[11px] font-medium text-slate-500">Escalated</Text>
          </View>
        </View>

        {/* Web dashboard note */}
        <Card className="mb-5 flex-row items-center gap-3 border-electric-100 bg-electric-50 p-4">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-white"><Building2 color="#0D9488" size={19} /></View>
          <Body className="flex-1 text-[12.5px] text-electric-800">
            Full complaint management, estimates, warranty decisions, analytics and reports are available in the web dashboard.
          </Body>
          <ExternalLink color="#0F766E" size={16} />
        </Card>

        <SectionHeader title="Recently updated" subtitle={`${recent.length} latest complaints in your scope`} />
        {recent.map((c) => (
          <Pressable key={c.id} onPress={() => router.push(`/complaint/${c.id}`)} className="mb-3">
            <Card className="p-4">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="font-mono text-[11.5px] font-semibold text-electric-700">{c.complaint_number}</Text>
                <PriorityPill priority={c.priority} />
              </View>
              <Text className="mt-1.5 text-[14px] font-semibold leading-5 text-navy-900" numberOfLines={2}>{c.title}</Text>
              <View className="mt-3 flex-row items-center justify-between border-t border-slate-100 pt-3">
                <StatusPill status={c.status} />
                <ChevronRight color="#94A3B8" size={18} />
              </View>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

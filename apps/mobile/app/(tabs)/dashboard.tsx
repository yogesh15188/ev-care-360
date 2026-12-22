import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClipboardList, AlertTriangle, ShieldCheck, Building2, ExternalLink } from 'lucide-react-native';
import { useComplaints } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { Card, Body, ScreenHeader, StatusPill, PriorityPill } from '@/components/ui';

/** Read-only mobile overview for dealership / manufacturer / super admin accounts. */
export default function StaffDashboard() {
  const { context } = useAuthStore();
  const { data } = useComplaints();
  const org = context?.organization as { name?: string } | null;
  const role = context?.role ?? 'dealership_owner';
  const complaints = data ?? [];
  const open = complaints.filter((c) => !['closed', 'cancelled'].includes(c.status));
  const urgent = open.filter((c) => ['critical', 'emergency'].includes(c.priority));
  const escalated = open.filter((c) => c.status.startsWith('escalated') || c.status === 'under_manufacturer_review');
  const recent = [...complaints].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()).slice(0, 6);

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="pt-3"><ScreenHeader title={org?.name ?? 'Tata EV Care'} subtitle={`${role.replace('_', ' ')} · read-only mobile overview`} /></View>

        <View className="mb-4 flex-row gap-3">
          <Card className="flex-1 items-center py-4"><ClipboardList color="#2563EB" size={20} /><Text className="mt-1 font-display text-2xl text-navy-900">{open.length}</Text><Text className="font-sans text-[11px] text-slate-500">Open</Text></Card>
          <Card className="flex-1 items-center py-4"><AlertTriangle color="#EF4444" size={20} /><Text className="mt-1 font-display text-2xl text-navy-900">{urgent.length}</Text><Text className="font-sans text-[11px] text-slate-500">Critical</Text></Card>
          <Card className="flex-1 items-center py-4"><ShieldCheck color="#8B5CF6" size={20} /><Text className="mt-1 font-display text-2xl text-navy-900">{escalated.length}</Text><Text className="font-sans text-[11px] text-slate-500">Escalated</Text></Card>
        </View>

        <Card className="mb-4 flex-row items-center gap-3">
          <Building2 color="#2563EB" size={20} />
          <Body className="flex-1">Full complaint management, estimates, warranty decisions, analytics and reports are available in the web dashboard.</Body>
          <ExternalLink color="#64748B" size={16} />
        </Card>

        <Text className="mb-2 font-display text-base text-navy-900">Recently updated</Text>
        {recent.map((c) => (
          <Card key={c.id} className="mb-3">
            <View className="flex-row items-center justify-between">
              <Text className="font-mono text-[11px] font-bold text-electric-600">{c.complaint_number}</Text>
              <PriorityPill priority={c.priority} />
            </View>
            <Text className="mt-1 font-semibold text-sm text-navy-900" numberOfLines={2}>{c.title}</Text>
            <View className="mt-2"><StatusPill status={c.status} /></View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

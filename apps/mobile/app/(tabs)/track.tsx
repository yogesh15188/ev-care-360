import React, { useState } from 'react';
import { View, Text, FlatList, Pressable, RefreshControl, ActivityIndicator, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useComplaints } from '@/lib/api';
import { ScreenHeader, StatusPill, PriorityPill, EmptyState, Card } from '@/components/ui';

const FILTERS = ['all', 'open', 'resolved', 'closed'] as const;
const RESOLVED = ['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation'];

export default function TrackScreen() {
  const router = useRouter();
  const { data, isLoading, refetch, isRefetching } = useComplaints();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [query, setQuery] = useState('');

  const list = (data ?? []).filter((c) => {
    const q = query.trim().toLowerCase();
    if (q && !`${c.complaint_number} ${c.title}`.toLowerCase().includes(q)) return false;
    if (filter === 'open') return !['closed', 'cancelled', ...RESOLVED].includes(c.status);
    if (filter === 'resolved') return RESOLVED.includes(c.status);
    if (filter === 'closed') return c.status === 'closed';
    return true;
  });

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <FlatList
        className="flex-1 px-4"
        data={list}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#2563EB" />}
        ListHeaderComponent={
          <View className="pt-3">
            <ScreenHeader title="Track complaints" subtitle="Live status and SLA timers for every complaint." />
            <View className="mb-3 flex-row items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3">
              <Search color="#94A3B8" size={18} />
              <TextInput className="h-12 flex-1 font-sans text-base text-navy-900" placeholder="Search complaint ID or title" placeholderTextColor="#94A3B8" value={query} onChangeText={setQuery} />
            </View>
            <View className="mb-4 flex-row gap-2">
              {FILTERS.map((f) => (
                <Pressable key={f} onPress={() => setFilter(f)} className={`rounded-full px-3.5 py-1.5 ${filter === f ? 'bg-electric-600' : 'bg-slate-200'}`}>
                  <Text className={`font-semibold text-xs capitalize ${filter === f ? 'text-white' : 'text-slate-600'}`}>{f}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? <ActivityIndicator color="#2563EB" className="my-10" /> : <EmptyState title="No complaints found" hint={query || filter !== 'all' ? 'Try a different filter or search.' : 'Raise your first complaint from the Raise tab.'} />
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/complaint/${item.id}`)} className="mb-3">
            <Card>
              <View className="flex-row items-center justify-between">
                <Text className="font-mono text-[11px] font-bold text-electric-600">{item.complaint_number}</Text>
                <PriorityPill priority={item.priority} />
              </View>
              <Text className="mt-1.5 font-semibold text-[15px] leading-5 text-navy-900" numberOfLines={2}>{item.title}</Text>
              <Text className="mt-0.5 font-sans text-xs text-slate-500">{item.complaints_categories?.name ?? 'General'} · Updated {new Date(item.updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</Text>
              <View className="mt-2.5 flex-row items-center justify-between">
                <StatusPill status={item.status} />
              </View>
            </Card>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

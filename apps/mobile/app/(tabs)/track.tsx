import React, { useState } from 'react';
import { View, Text, FlatList, Pressable, RefreshControl, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Search, ClipboardList, ChevronRight, Clock } from 'lucide-react-native';
import { useComplaints } from '@/lib/api';
import { ScreenHeader, StatusPill, PriorityPill, EmptyState, Card, SearchField, Segmented } from '@/components/ui';

const FILTERS = ['all', 'open', 'resolved', 'closed'] as const;
const RESOLVED = ['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation'];

export default function TrackScreen() {
  const router = useRouter();
  const { data, isLoading, refetch, isRefetching } = useComplaints();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [query, setQuery] = useState('');
  const all = data ?? [];
  const now = Date.now();

  const matches = (c: (typeof all)[number], f: (typeof FILTERS)[number]) => {
    if (f === 'open') return !['closed', 'cancelled', ...RESOLVED].includes(c.status);
    if (f === 'resolved') return RESOLVED.includes(c.status);
    if (f === 'closed') return c.status === 'closed';
    return true;
  };

  const list = all.filter((c) => {
    const q = query.trim().toLowerCase();
    if (q && !`${c.complaint_number} ${c.title}`.toLowerCase().includes(q)) return false;
    return matches(c, filter);
  });

  const counts = {
    all: all.length,
    open: all.filter((c) => matches(c, 'open')).length,
    resolved: all.filter((c) => matches(c, 'resolved')).length,
    closed: all.filter((c) => matches(c, 'closed')).length,
  };

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <FlatList
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 36 }}
        data={list}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#0D9488" colors={['#0D9488']} />}
        ListHeaderComponent={
          <View className="pt-3">
            <ScreenHeader eyebrow="Service tracker" title="Track complaints" subtitle="Live status and SLA timers for every complaint." />
            <SearchField
              className="mb-3"
              icon={<Search color="#94A3B8" size={18} />}
              placeholder="Search complaint ID or title"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
            />
            <Segmented
              className="mb-4"
              value={filter}
              onChange={setFilter}
              options={[
                { key: 'all', label: 'All', count: counts.all },
                { key: 'open', label: 'Open', count: counts.open },
                { key: 'resolved', label: 'Resolved', count: counts.resolved },
                { key: 'closed', label: 'Closed', count: counts.closed },
              ]}
            />
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator color="#0D9488" className="my-10" />
          ) : (
            <EmptyState
              title="No complaints found"
              hint={query || filter !== 'all' ? 'Try a different filter or search.' : 'Raise your first complaint from the Raise tab.'}
              icon={<ClipboardList color="#0D9488" size={22} />}
            />
          )
        }
        renderItem={({ item }) => {
          const cat = (item as { complaints_categories?: { name?: string } }).complaints_categories?.name ?? 'General';
          const overdue = item.sla_resolve_due_at && !item.resolved_at && new Date(item.sla_resolve_due_at).getTime() < now && !['closed', 'cancelled', ...RESOLVED].includes(item.status);
          return (
            <Pressable onPress={() => router.push(`/complaint/${item.id}`)} className="mb-3">
              <Card className="p-4">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="font-mono text-[11.5px] font-semibold text-electric-700">{item.complaint_number}</Text>
                  <PriorityPill priority={item.priority} />
                </View>
                <Text className="mt-1.5 text-[14.5px] font-semibold leading-5 text-navy-900" numberOfLines={2}>{item.title}</Text>
                <Text className="mt-1 text-[11.5px] text-slate-500">
                  {cat} · Updated {new Date(item.updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </Text>
                <View className="mt-3 flex-row items-center justify-between border-t border-slate-100 pt-3">
                  <StatusPill status={item.status} />
                  {overdue ? (
                    <View className="flex-row items-center gap-1">
                      <Clock color="#DC2626" size={12} />
                      <Text className="text-[11px] font-semibold text-red-600">Resolution overdue</Text>
                    </View>
                  ) : (
                    <ChevronRight color="#94A3B8" size={18} />
                  )}
                </View>
              </Card>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

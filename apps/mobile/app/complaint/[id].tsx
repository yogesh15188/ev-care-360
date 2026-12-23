import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Send, CheckCheck, MessageSquare, Clock, ClipboardList, ChevronRight } from 'lucide-react-native';
import { useComplaint, useTimeline, useMessages, useSendMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { Card, Body, StatusPill, PriorityPill, EmptyState, SectionHeader, softShadow } from '@/components/ui';
import { isDemoMode, supabase } from '@/lib/supabase';

export default function ComplaintDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useAuthStore((s) => s.uid);
  const complaint = useComplaint(id);
  const timeline = useTimeline(id);
  const chat = useMessages(id, 'customer_dealership');
  const send = useSendMessage(id ?? '', 'customer_dealership');
  const [text, setText] = useState('');
  const scrollRef = useRef<ScrollView>(null);

  // Realtime: new history rows and messages appear live.
  useEffect(() => {
    if (!id || isDemoMode) return;
    const channel = supabase
      .channel(`complaint-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'complaint_status_history', filter: `complaint_id=eq.${id}` }, () => void timeline.refetch())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => void chat.refetch())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [id]);

  useEffect(() => {
    if (isDemoMode || !chat.data?.conversationId) return;
    void supabase.rpc('mark_conversation_read', { p_conversation_id: chat.data.conversationId });
  }, [chat.data?.conversationId, chat.data?.messages.length]);

  if (complaint.isLoading) return <View className="flex-1 items-center justify-center bg-canvas"><ActivityIndicator color="#0D9488" /></View>;
  const c = complaint.data;
  if (!c) return <View className="flex-1 items-center justify-center bg-canvas px-6"><EmptyState title="Complaint not found" hint="It may have been removed or you do not have access." icon={<ClipboardList color="#0D9488" size={22} />} /></View>;

  const submitMessage = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    send.mutate(body);
  };

  const now = Date.now();
  const overdue = c.sla_resolve_due_at && !c.resolved_at && new Date(c.sla_resolve_due_at).getTime() < now && !['closed', 'cancelled'].includes(c.status);
  const timelineRows = timeline.data ?? [];
  const messages = chat.data?.messages ?? [];

  return (
    <ScrollView
      ref={scrollRef}
      className="flex-1 bg-canvas"
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={complaint.isRefetching || timeline.isRefetching} onRefresh={() => { void complaint.refetch(); void timeline.refetch(); void chat.refetch(); }} tintColor="#0D9488" colors={['#0D9488']} />}
    >
      {/* Header card */}
      <Card className="mb-4 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="font-mono text-[12px] font-semibold text-electric-700">{c.complaint_number}</Text>
          <PriorityPill priority={c.priority} />
        </View>
        <Text className="mt-2 text-[18px] font-bold leading-6 tracking-tight text-navy-900">{c.title}</Text>
        <Text className="mt-1 text-[11.5px] text-slate-500">
          {(c as { complaints_categories?: { name?: string } }).complaints_categories?.name ?? 'General'} · Updated {new Date(c.updated_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
        </Text>
        <View className="mt-3 flex-row flex-wrap items-center gap-2">
          <StatusPill status={c.status} />
          {overdue ? (
            <View className="flex-row items-center gap-1.5 rounded-lg border border-red-100 bg-red-50 px-2 py-[3px]">
              <Clock color="#DC2626" size={12} />
              <Text className="text-[11px] font-semibold text-red-600">Resolution overdue</Text>
            </View>
          ) : c.sla_ack_due_at && !c.first_acknowledged_at ? (
            <View className="flex-row items-center gap-1.5 rounded-lg border border-amber-100 bg-amber-50 px-2 py-[3px]">
              <Clock color="#D97706" size={12} />
              <Text className="text-[11px] font-medium text-amber-700">
                Ack due {new Date(c.sla_ack_due_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          ) : null}
        </View>
        {c.description ? (
          <View className="mt-3 rounded-xl bg-slate-50 p-3">
            <Body className="text-[12.5px] leading-5 text-slate-600">{c.description}</Body>
          </View>
        ) : null}
        {c.resolution_summary ? (
          <View className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
            <Text className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-700">Resolution summary</Text>
            <Body className="mt-1 text-emerald-900">{c.resolution_summary}</Body>
          </View>
        ) : null}
      </Card>

      {/* Timeline */}
      <SectionHeader title="Timeline" subtitle={`${timelineRows.length} update${timelineRows.length === 1 ? '' : 's'} recorded`} />
      <Card className="mb-5 p-4">
        {timelineRows.length === 0 ? (
          <Body>No history yet.</Body>
        ) : (
          timelineRows.map((h, idx) => {
            const row = h as { id: string; to_status: string; remarks?: string; created_at: string; changed_by_role?: string };
            const last = idx === timelineRows.length - 1;
            return (
              <View key={row.id} className={`flex-row gap-3 ${last ? '' : 'pb-4'}`}>
                <View className="items-center">
                  <View className={`mt-1 h-2.5 w-2.5 rounded-full ${idx === 0 ? 'bg-electric-600' : 'bg-slate-300'}`} />
                  {!last ? <View className="mt-1 w-px flex-1 bg-slate-200" /> : null}
                </View>
                <View className="flex-1">
                  <StatusPill status={row.to_status} />
                  {row.remarks ? <Body className="mt-1.5 text-[12.5px] leading-5 text-slate-700">{row.remarks}</Body> : null}
                  <Text className="mt-1 text-[11px] text-slate-500">
                    {new Date(row.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {(row.changed_by_role ?? 'system').replace('_', ' ')}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </Card>

      {/* Chat */}
      <SectionHeader title="Chat with service centre" subtitle="Messages are visible to your service advisor" />
      <Card className="mb-2.5 p-3.5">
        {chat.isLoading ? <ActivityIndicator color="#0D9488" /> : null}
        {messages.length === 0 ? (
          <View className="items-center py-5">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-slate-100"><MessageSquare color="#64748B" size={20} /></View>
            <Body className="mt-2 text-center">No messages yet. Start the conversation below.</Body>
          </View>
        ) : (
          messages.map((m) => {
            const msg = m as { id: string; sender_id?: string; body?: string; kind?: string; created_at: string; read_by?: Record<string, string> };
            const mine = msg.sender_id === uid;
            if (msg.kind === 'system') {
              return (
                <View key={msg.id} className="my-2 flex-row justify-center">
                  <Text className="rounded-full bg-slate-100 px-3 py-1 text-center text-[10.5px] text-slate-500">{msg.body}</Text>
                </View>
              );
            }
            const read = msg.read_by && Object.keys(msg.read_by).some((k) => k !== uid);
            return (
              <View key={msg.id} className={`mb-2.5 max-w-[85%] rounded-2xl px-3.5 py-2.5 ${mine ? 'self-end rounded-br-md bg-electric-600' : 'self-start rounded-bl-md border border-slate-200 bg-white'}`} style={mine ? undefined : softShadow}>
                <Text className={`text-[13.5px] leading-5 ${mine ? 'text-white' : 'text-navy-900'}`}>{msg.body}</Text>
                <View className="mt-1 flex-row items-center gap-1 self-end">
                  <Text className={`text-[10px] ${mine ? 'text-electric-100' : 'text-slate-400'}`}>
                    {new Date(msg.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                  {mine && read ? <CheckCheck color="#CCFBF1" size={12} /> : null}
                </View>
              </View>
            );
          })
        )}
      </Card>
      <View className="flex-row items-center gap-2 pb-4">
        <TextInput
          className="h-12 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-[14px] text-navy-900"
          placeholder="Message the service centre…"
          placeholderTextColor="#94A3B8"
          value={text}
          onChangeText={setText}
        />
        <Pressable
          onPress={submitMessage}
          disabled={!text.trim() || send.isPending}
          className={`h-12 w-12 items-center justify-center rounded-xl ${text.trim() ? 'bg-electric-600 active:bg-electric-700' : 'bg-slate-300'}`}
          accessibilityLabel="Send message"
        >
          <Send color="#fff" size={18} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

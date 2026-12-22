import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Send, CheckCheck, MessageSquare } from 'lucide-react-native';
import { useComplaint, useTimeline, useMessages, useSendMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { Card, Body, StatusPill, PriorityPill, EmptyState } from '@/components/ui';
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

  if (complaint.isLoading) return <View className="flex-1 items-center justify-center bg-canvas"><ActivityIndicator color="#2563EB" /></View>;
  const c = complaint.data;
  if (!c) return <View className="flex-1 items-center justify-center bg-canvas px-6"><EmptyState title="Complaint not found" hint="It may have been removed or you do not have access." /></View>;

  const submitMessage = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    send.mutate(body);
  };

  return (
    <ScrollView
      ref={scrollRef}
      className="flex-1 bg-canvas"
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={complaint.isRefetching || timeline.isRefetching} onRefresh={() => { void complaint.refetch(); void timeline.refetch(); void chat.refetch(); }} tintColor="#2563EB" />}
    >
      <Card className="mb-4">
        <View className="flex-row items-center justify-between">
          <Text className="font-mono text-xs font-bold text-electric-600">{c.complaint_number}</Text>
          <PriorityPill priority={c.priority} />
        </View>
        <Text className="mt-1.5 font-display text-lg leading-6 text-navy-900">{c.title}</Text>
        <Text className="mt-1 font-sans text-xs text-slate-500">{(c as { complaints_categories?: { name?: string } }).complaints_categories?.name ?? 'General'} · Updated {new Date(c.updated_at).toLocaleString('en-IN')}</Text>
        <View className="mt-3"><StatusPill status={c.status} /></View>
        {c.resolution_summary ? (
          <View className="mt-3 rounded-xl bg-emerald-50 p-3">
            <Text className="font-semibold text-xs uppercase text-emerald-700">Resolution summary</Text>
            <Body className="mt-1 text-emerald-900">{c.resolution_summary}</Body>
          </View>
        ) : null}
      </Card>

      <Text className="mb-2 font-display text-base text-navy-900">Timeline</Text>
      <Card className="mb-4">
        {(timeline.data ?? []).length === 0 ? <Body>No history yet.</Body> : (timeline.data ?? []).map((h) => {
          const row = h as { id: string; to_status: string; remarks?: string; created_at: string; changed_by_role?: string };
          return (
            <View key={row.id} className="mb-4 flex-row gap-3 last:mb-0">
              <View className="items-center">
                <View className="mt-1 h-3 w-3 rounded-full bg-emerald-500" />
              </View>
              <View className="flex-1">
                <StatusPill status={row.to_status} />
                {row.remarks ? <Body className="mt-1 text-navy-900">{row.remarks}</Body> : null}
                <Text className="mt-0.5 font-sans text-[11px] text-slate-500">{new Date(row.created_at).toLocaleString('en-IN')} · {row.changed_by_role?.replace('_', ' ') ?? 'system'}</Text>
              </View>
            </View>
          );
        })}
      </Card>

      <Text className="mb-2 font-display text-base text-navy-900">Chat with service centre</Text>
      <Card className="mb-2">
        {chat.isLoading ? <ActivityIndicator color="#2563EB" /> : null}
        {(chat.data?.messages ?? []).length === 0 ? (
          <View className="items-center py-4"><MessageSquare color="#94A3B8" size={22} /><Body className="mt-1">No messages yet. Start the conversation below.</Body></View>
        ) : (
          (chat.data?.messages ?? []).map((m) => {
            const msg = m as { id: string; sender_id?: string; body?: string; kind?: string; created_at: string; read_by?: Record<string, string> };
            const mine = msg.sender_id === uid;
            if (msg.kind === 'system') return <Text key={msg.id} className="my-2 text-center font-sans text-[11px] text-slate-500">{msg.body}</Text>;
            const read = msg.read_by && Object.keys(msg.read_by).some((k) => k !== uid);
            return (
              <View key={msg.id} className={`mb-2 max-w-[85%] rounded-2xl px-3.5 py-2.5 ${mine ? 'self-end bg-electric-600' : 'self-start bg-slate-100'}`}>
                <Text className={`font-sans text-sm leading-5 ${mine ? 'text-white' : 'text-navy-900'}`}>{msg.body}</Text>
                <View className="mt-1 flex-row items-center gap-1 self-end">
                  <Text className={`font-sans text-[10px] ${mine ? 'text-blue-100' : 'text-slate-500'}`}>{new Date(msg.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</Text>
                  {mine && read ? <CheckCheck color="#BFDBFE" size={12} /> : null}
                </View>
              </View>
            );
          })
        )}
      </Card>
      <View className="flex-row items-center gap-2 pb-4">
        <TextInput className="h-12 flex-1 rounded-2xl border border-slate-300 bg-white px-4 font-sans text-base text-navy-900" placeholder="Message the service centre…" value={text} onChangeText={setText} />
        <Pressable onPress={submitMessage} disabled={!text.trim() || send.isPending} className={`h-12 w-12 items-center justify-center rounded-2xl ${text.trim() ? 'bg-electric-600' : 'bg-slate-300'}`}>
          <Send color="#fff" size={18} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

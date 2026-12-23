import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isDemoMode, supabase } from './supabase';
import { useAuthStore } from './auth-store';
import {
  DEMO_BRANCHES, DEMO_CATEGORIES, DEMO_MODELS, DEMO_VARIANTS,
  demoGetComplaint, demoGetMessages, demoGetNotifications, demoGetTimeline,
  demoListComplaints, demoListVehicles, demoProfile, demoSendMessage, demoSubmitComplaint,
} from './demo';

const demoUid = () => useAuthStore.getState().uid;

const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

export interface Vehicle {
  id: string;
  owner_id: string;
  model_id: string;
  variant_id: string | null;
  registration_number: string;
  chassis_number: string | null;
  odometer_km: number;
  colour: string | null;
  warranty_status: string;
  warranty_expiry_date: string | null;
  battery_capacity_kwh: number | null;
  verification_status: string;
  is_primary: boolean;
  vehicle_models?: { name: string; slug: string };
  vehicle_variants?: { name: string } | null;
}

export interface ComplaintRow {
  id: string;
  complaint_number: string;
  customer_id: string;
  vehicle_id: string;
  category_id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical' | 'emergency';
  status: string;
  responsible_party: string;
  current_branch_id: string | null;
  current_dealership_id: string | null;
  sla_ack_due_at: string | null;
  sla_resolve_due_at: string | null;
  first_acknowledged_at: string | null;
  resolution_summary: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
  complaints_categories?: { name: string } | null;
}

export function useMyProfile() {
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      if (isDemoMode) return demoProfile(demoUid());
      const { data, error } = await supabase.from('profiles').select('*').maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useVehicles() {
  return useQuery({
    queryKey: ['vehicles'],
    queryFn: async () => {
      if (isDemoMode) return demoListVehicles(demoUid()) as unknown as Vehicle[];
      const { data, error } = await supabase
        .from('vehicles')
        .select('*, vehicle_models(name, slug), vehicle_variants(name)')
        .eq('is_active', true)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Vehicle[];
    },
  });
}

export function useCatalogue() {
  return useQuery({
    queryKey: ['catalogue'],
    queryFn: async () => {
      if (isDemoMode) return { models: DEMO_MODELS, variants: DEMO_VARIANTS, categories: DEMO_CATEGORIES };
      const [models, variants, categories] = await Promise.all([
        supabase.from('vehicle_models').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('vehicle_variants').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('complaint_categories').select('*').eq('is_active', true).order('sort_order'),
      ]);
      if (models.error) throw models.error;
      if (variants.error) throw variants.error;
      if (categories.error) throw categories.error;
      return { models: models.data ?? [], variants: variants.data ?? [], categories: categories.data ?? [] };
    },
  });
}

export function useComplaints() {
  return useQuery({
    queryKey: ['complaints'],
    queryFn: async () => {
      if (isDemoMode) return demoListComplaints(demoUid()) as unknown as ComplaintRow[];
      const { data, error } = await supabase
        .from('complaints')
        .select('*, complaints_categories:complaint_categories(name)')
        .neq('status', 'draft')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ComplaintRow[];
    },
  });
}

export function useComplaint(id: string | undefined) {
  return useQuery({
    queryKey: ['complaint', id],
    enabled: Boolean(id),
    queryFn: async () => {
      if (isDemoMode) return demoGetComplaint(demoUid(), id) as unknown as ComplaintRow | null;
      const { data, error } = await supabase
        .from('complaints')
        .select('*, complaints_categories:complaint_categories(name)')
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as ComplaintRow | null;
    },
  });
}

export function useTimeline(id: string | undefined) {
  return useQuery({
    queryKey: ['timeline', id],
    enabled: Boolean(id),
    queryFn: async () => {
      if (isDemoMode) return demoGetTimeline(demoUid(), id);
      const { data, error } = await supabase
        .from('complaint_status_history')
        .select('*')
        .eq('complaint_id', id!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useMessages(complaintId: string | undefined, scope: string) {
  return useQuery({
    queryKey: ['conversation', complaintId, scope],
    enabled: Boolean(complaintId),
    queryFn: async () => {
      if (isDemoMode) return demoGetMessages(demoUid(), complaintId, scope);
      const { data: conv, error: convErr } = await supabase
        .from('conversations')
        .select('id')
        .eq('complaint_id', complaintId!)
        .eq('scope', scope)
        .maybeSingle();
      if (convErr) throw convErr;
      if (!conv) return { conversationId: null as string | null, messages: [] as Array<Record<string, unknown>> };
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conv.id)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return { conversationId: conv.id as string, messages: (data ?? []) as Array<Record<string, unknown>> };
    },
  });
}

export function useSendMessage(complaintId: string, scope: 'customer_dealership' | 'customer_manufacturer') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      if (isDemoMode) return demoSendMessage(demoUid(), complaintId, scope, body);
      const { data, error } = await supabase.rpc('send_message', {
        p_complaint_id: complaintId,
        p_scope: scope,
        p_body: body,
        p_kind: 'text',
        p_attachments: [],
        p_client_id: uuid(),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['conversation', complaintId, scope] }),
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      if (isDemoMode) return demoGetNotifications(demoUid());
      const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface ComplaintPayload {
  vehicle_id: string;
  category_id: string;
  title: string;
  description: string;
  priority: string;
  frequency: string;
  branch_id?: string;
  odometer_km?: number;
  battery_percentage?: number;
  warning_messages?: string[];
  charging_conditions?: string;
  vehicle_condition?: string;
  previous_occurrence?: boolean;
  incident_at?: string;
  location_consent?: boolean;
  location_city?: string;
  location_state?: string;
  source?: string;
  language?: string;
  ai?: Record<string, unknown>;
}

export interface AttachmentPayload {
  kind: 'image' | 'video' | 'audio' | 'document';
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds?: number;
  caption?: string;
  transcription?: string;
}

export function useSubmitComplaint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ payload, attachments }: { payload: ComplaintPayload; attachments: AttachmentPayload[] }) => {
      if (isDemoMode) {
        void attachments;
        return demoSubmitComplaint(demoUid(), payload) as unknown as ComplaintRow;
      }
      const { data, error } = await supabase.rpc('submit_complaint', { p_payload: payload, p_attachments: attachments });
      if (error) throw error;
      return data as unknown as ComplaintRow;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['complaints'] });
    },
  });
}

export function useRequestBranch() {
  return useQuery({
    queryKey: ['branches'],
    queryFn: async () => {
      if (isDemoMode) return DEMO_BRANCHES;
      const { data, error } = await supabase
        .from('branches')
        .select('id, name, city, district, state, phone, dealership_id, dealerships(name)')
        .eq('status', 'active')
        .eq('is_service_centre', true)
        .order('name');
      if (error) throw error;
      return data ?? [];
    },
  });
}

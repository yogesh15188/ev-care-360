/**
 * Live write bridge.
 *
 * In live mode the Zustand store still applies mutations optimistically to the
 * hydrated snapshot (so every screen stays synchronous and snappy), then calls
 * the matching Supabase RPC / table mutation here. After the server confirms,
 * `refreshLive()` re-pulls the RLS-filtered data so the UI reconciles with the
 * database. If the server rejects an action we surface the error and refresh,
 * which reverts the optimistic change.
 */
import { toast } from 'sonner';
import { supabase, uploadPrivateFile } from './supabase';
import { fetchLiveDb } from './live-data';
import { registerLiveSync, useAppStore } from '@/store/useAppStore';
import { compressImage } from './image';
import type { NewAttachment } from '@/store/useAppStore';
import { normalizeRegistration, slugify, uuid } from './utils';

let refreshing: Promise<void> | null = null;
let refreshQueued = false;

/** Re-fetches all RLS-visible data and reconciles the store. */
export async function refreshLive(): Promise<void> {
  if (useAppStore.getState().mode !== 'live') return;
  if (refreshing) {
    refreshQueued = true;
    return refreshing;
  }
  useAppStore.setState({ liveRefreshing: true });
  refreshing = (async () => {
    try {
      const db = await fetchLiveDb();
      const { liveCtx, userId } = useAppStore.getState();
      if (useAppStore.getState().mode === 'live' && userId) {
        useAppStore.getState().hydrateLive(db, userId, liveCtx);
      }
    } catch (err) {
      console.warn('[live] refresh failed', err);
    } finally {
      useAppStore.setState({ liveRefreshing: false });
      refreshing = null;
      if (refreshQueued) {
        refreshQueued = false;
        void refreshLive();
      }
    }
  })();
  return refreshing;
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

function dataUrlToBlob(url: string): Promise<Blob> {
  return fetch(url).then((r) => r.blob());
}

/** Uploads wizard evidence to complaint-media/<complaint_id>/<uid>/<file> and records the row. */
async function uploadComplaintAttachment(complaintId: string, uid: string, att: NewAttachment, isInternal = false): Promise<void> {
  if (!att.preview_url) return; // metadata-only demo attachments cannot be uploaded
  try {
    const blob = await dataUrlToBlob(att.preview_url);
    const safeName = att.file_name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const path = `${complaintId}/${uid}/${uuid()}-${safeName}`;
    await uploadPrivateFile('complaint-media', path, blob, att.mime_type || 'application/octet-stream');
    const { error } = await supabase.from('complaint_attachments').insert({
      complaint_id: complaintId,
      uploaded_by: uid,
      kind: att.kind,
      storage_path: path,
      file_name: att.file_name,
      mime_type: att.mime_type || 'application/octet-stream',
      size_bytes: att.size_bytes,
      duration_seconds: att.duration_seconds ?? null,
      caption: att.caption ?? null,
      transcription: att.transcription ?? null,
      is_internal: isInternal,
    });
    if (error) throw new Error(error.message);
  } catch (err) {
    toast.error(`Evidence upload failed: ${err instanceof Error ? err.message : 'unknown error'}`);
  }
}

type Args = unknown[];
type Handler = (args: Args, result: unknown, uid: string) => Promise<void>;

const handlers: Record<string, Handler> = {
  // --------------------------------------------------------------- profile
  async updateProfile([patch]) {
    const p = patch as Record<string, unknown>;
    const allowed = ['full_name', 'phone', 'alt_phone', 'avatar_url', 'address_line', 'city', 'district', 'state', 'pincode', 'preferred_language', 'preferred_contact_method'];
    const update: Record<string, unknown> = {};
    allowed.forEach((k) => { if (k in p) update[k] = p[k] ?? null; });
    if (Object.keys(update).length === 0) return;
    const { error } = await supabase.from('profiles').update(update).eq('id', useAppStore.getState().userId ?? '');
    if (error) throw new Error(error.message);
  },

  // --------------------------------------------------------------- vehicles
  async addVehicle([input], _result, uid) {
    const v = input as Record<string, unknown>;
    const { error } = await supabase.from('vehicles').insert({
      owner_id: uid,
      manufacturer_id: v.manufacturer_id,
      model_id: v.model_id,
      variant_id: v.variant_id ?? null,
      registration_number: normalizeRegistration(String(v.registration_number ?? '')),
      chassis_number: v.chassis_number ?? null,
      motor_number: v.motor_number ?? null,
      battery_serial_number: v.battery_serial_number ?? null,
      battery_capacity_kwh: v.battery_capacity_kwh ?? null,
      manufacturing_year: v.manufacturing_year ?? null,
      purchase_date: v.purchase_date ?? null,
      registration_date: v.registration_date ?? null,
      colour: v.colour ?? null,
      odometer_km: v.odometer_km ?? 0,
      selling_dealership_id: v.selling_dealership_id ?? null,
      preferred_branch_id: v.preferred_branch_id ?? null,
      warranty_status: v.warranty_status ?? 'unknown',
      warranty_expiry_date: v.warranty_expiry_date ?? null,
      insurance_provider: v.insurance_provider ?? null,
      insurance_policy_number: v.insurance_policy_number ?? null,
      insurance_expiry_date: v.insurance_expiry_date ?? null,
      previous_service_history: v.previous_service_history ?? null,
      is_primary: Boolean(v.is_primary),
      verification_status: 'unverified',
    });
    if (error) throw new Error(error.message);
  },

  async updateVehicle([id, patch]) {
    const p = patch as Record<string, unknown>;
    const allowed = ['variant_id', 'registration_number', 'chassis_number', 'motor_number', 'battery_serial_number', 'battery_capacity_kwh', 'manufacturing_year', 'purchase_date', 'registration_date', 'colour', 'odometer_km', 'selling_dealership_id', 'preferred_branch_id', 'warranty_status', 'warranty_expiry_date', 'insurance_provider', 'insurance_policy_number', 'insurance_expiry_date', 'previous_service_history', 'is_primary'];
    const update: Record<string, unknown> = {};
    allowed.forEach((k) => { if (k in p) update[k] = p[k] ?? null; });
    if (p.registration_number) update.registration_number = normalizeRegistration(String(p.registration_number));
    if (Object.keys(update).length === 0) return;
    const { error } = await supabase.from('vehicles').update(update).eq('id', id as string);
    if (error) throw new Error(error.message);
  },

  async removeVehicle([id]) {
    const { error } = await supabase.from('vehicles').delete().eq('id', id as string);
    if (error) throw new Error(error.message);
  },

  async verifyVehicle([id, status], _r, uid) {
    const { error } = await supabase.from('vehicles').update({ verification_status: status, verified_by: status === 'verified' ? uid : null, verified_at: status === 'verified' ? new Date().toISOString() : null }).eq('id', id as string);
    if (error) throw new Error(error.message);
  },

  // ------------------------------------------------------------- complaints
  async submitComplaint([input, attachments], result, uid) {
    const i = input as Record<string, unknown>;
    const payload = {
      vehicle_id: i.vehicle_id,
      category_id: i.category_id,
      title: i.title,
      description: i.description ?? '',
      incident_at: i.incident_at ?? null,
      frequency: i.frequency ?? 'once',
      location_address: i.location_address ?? null,
      location_city: i.location_city ?? null,
      location_state: i.location_state ?? null,
      location_consent: Boolean(i.location_consent),
      odometer_km: i.odometer_km ?? null,
      battery_percentage: i.battery_percentage ?? null,
      estimated_range_km: i.estimated_range_km ?? null,
      warning_messages: i.warning_messages ?? [],
      charging_conditions: i.charging_conditions ?? null,
      vehicle_condition: i.vehicle_condition ?? null,
      previous_occurrence: Boolean(i.previous_occurrence),
      previous_repair_details: i.previous_repair_details ?? null,
      preferred_service_date: i.preferred_service_date ?? null,
      preferred_contact_method: i.preferred_contact_method ?? 'app',
      priority: i.priority ?? 'medium',
      branch_id: i.branch_id ?? null,
      source: i.source ?? 'web',
      language: i.language ?? 'en',
      ai: i.ai_summary ? { summary: i.ai_summary } : null,
    };
    const created = (await rpc('submit_complaint', { p_payload: payload, p_attachments: [] })) as { id: string } | null;
    if (!created?.id) throw new Error('Complaint could not be created.');
    const list = (attachments as NewAttachment[]) ?? [];
    for (const att of list) {
      const prepared = att.kind === 'image' ? await compressImage(att) : att;
      await uploadComplaintAttachment(created.id, uid, prepared);
    }
    // Keep the optimistic record discoverable: if the wizard navigates using the optimistic id, remap it.
    const state = useAppStore.getState();
    const optimistic = result as { id?: string } | null;
    if (optimistic?.id && optimistic.id !== created.id) {
      const db = structuredClone(state.db);
      const row = db.complaints.find((c) => c.id === optimistic.id);
      if (row) row.id = created.id;
      db.attachments.forEach((a) => { if (a.complaint_id === optimistic.id) a.complaint_id = created.id; });
      db.history.forEach((h) => { if (h.complaint_id === optimistic.id) h.complaint_id = created.id; });
      db.assignments.forEach((a) => { if (a.complaint_id === optimistic.id) a.complaint_id = created.id; });
      db.notifications.forEach((n) => { if (n.complaint_id === optimistic.id) n.complaint_id = created.id; });
      useAppStore.setState({ db });
    }
  },

  async transitionComplaint([complaintId, toStatus, remarks, meta]) {
    await rpc('transition_complaint', {
      p_complaint_id: complaintId,
      p_to_status: toStatus,
      p_remarks: (remarks as string | undefined)?.trim() || null,
      p_attachments: [],
      p_metadata: (meta as Record<string, unknown>) ?? {},
    });
  },

  async escalateComplaint([complaintId, input]) {
    const i = input as { reason: string; requested_assistance: string; diagnostic_report_id?: string; priority?: string };
    await rpc('escalate_complaint', {
      p_complaint_id: complaintId,
      p_reason: i.reason,
      p_requested_assistance: i.requested_assistance,
      p_diagnostic_report_id: i.diagnostic_report_id || null,
      p_priority: i.priority ?? null,
    });
  },

  async submitResolution([complaintId, input]) {
    const i = input as { summary: string; work_performed: string; parts_replaced?: string; is_warranty: boolean; road_test_done: boolean; next_service_due?: string };
    await rpc('submit_resolution', {
      p_complaint_id: complaintId,
      p_summary: i.summary,
      p_work_performed: i.work_performed,
      p_parts_replaced: i.parts_replaced || null,
      p_is_warranty: i.is_warranty,
      p_before_attachments: [],
      p_after_attachments: [],
      p_road_test_done: i.road_test_done,
      p_next_service_due: i.next_service_due || null,
    });
  },

  async addAttachment([complaintId, att, isInternal], _r, uid) {
    await uploadComplaintAttachment(complaintId as string, uid, att as NewAttachment, Boolean(isInternal));
  },

  async addInternalNote([complaintId, body], _r, uid) {
    const ctx = useAppStore.getState().liveCtx;
    const { error } = await supabase.from('internal_notes').insert({
      complaint_id: complaintId,
      author_id: uid,
      org_type: ctx?.role === 'manufacturer_owner' ? 'manufacturer' : ctx?.role === 'super_admin' ? 'platform' : 'dealership',
      dealership_id: ctx?.dealershipId ?? null,
      manufacturer_id: ctx?.manufacturerId ?? null,
      body: String(body).trim(),
    });
    if (error) throw new Error(error.message);
  },

  async createInspection([input]) {
    const i = input as { complaint_id: string; branch_id: string; scheduled_for: string; technician_name?: string; notes?: string };
    const state = useAppStore.getState();
    const complaint = state.db.complaints.find((c) => c.id === i.complaint_id);
    const branch = state.db.branches.find((b) => b.id === i.branch_id);
    const { error } = await supabase.from('inspections').insert({
      complaint_id: i.complaint_id,
      dealership_id: branch?.dealership_id ?? complaint?.current_dealership_id,
      branch_id: i.branch_id,
      scheduled_for: i.scheduled_for,
      status: 'scheduled',
      created_by: state.userId,
    });
    if (error) throw new Error(error.message);
    if (complaint) {
      await supabase.from('appointments').insert({
        complaint_id: i.complaint_id,
        branch_id: i.branch_id,
        customer_id: complaint.customer_id,
        type: 'inspection',
        scheduled_for: i.scheduled_for,
        status: 'scheduled',
        notes: i.notes ?? null,
        created_by: state.userId,
      });
    }
  },

  async updateInspection([id, patch]) {
    const p = patch as Record<string, unknown>;
    const allowed = ['status', 'findings', 'recommendations', 'started_at', 'completed_at', 'odometer_km'];
    const update: Record<string, unknown> = {};
    allowed.forEach((k) => { if (k in p) update[k] = p[k] ?? null; });
    if (Object.keys(update).length === 0) return;
    const { error } = await supabase.from('inspections').update(update).eq('id', id as string);
    if (error) throw new Error(error.message);
  },

  async createDiagnosticReport([input], _r, uid) {
    const i = input as { complaint_id: string; title: string; summary: string; findings: string[] };
    const { error } = await supabase.from('diagnostic_reports').insert({
      complaint_id: i.complaint_id, uploaded_by: uid, title: i.title, summary: i.summary, findings: i.findings ?? [],
    });
    if (error) throw new Error(error.message);
  },

  async createEstimate([input], result) {
    const est = result as { dealership_id: string; branch_id: string; line_items: unknown; parts_amount: number; labour_amount: number; tax_amount: number; is_warranty_covered: boolean; valid_until?: string };
    const i = input as { complaint_id: string };
    const { error } = await supabase.from('repair_estimates').insert({
      complaint_id: i.complaint_id,
      dealership_id: est.dealership_id,
      branch_id: est.branch_id,
      submitted_by: useAppStore.getState().userId,
      line_items: est.line_items,
      parts_amount: est.parts_amount,
      labour_amount: est.labour_amount,
      tax_amount: est.tax_amount,
      status: 'submitted',
      is_warranty_covered: est.is_warranty_covered,
      valid_until: est.valid_until ?? null,
    });
    if (error) throw new Error(error.message);
  },

  async decideEstimate([estimateId, decision, remarks]) {
    await rpc('decide_estimate', { p_estimate_id: estimateId, p_decision: decision, p_remarks: remarks ?? null });
  },

  async createWarrantyClaim([input], result) {
    const claim = result as { complaint_id: string; vehicle_id: string; claim_type: string; description: string; requested_by_dealership_id: string; requested_amount?: number };
    const { error } = await supabase.from('warranty_claims').insert({
      complaint_id: claim.complaint_id,
      vehicle_id: claim.vehicle_id,
      claim_type: claim.claim_type,
      description: claim.description,
      requested_by_dealership_id: claim.requested_by_dealership_id,
      requested_amount: claim.requested_amount ?? null,
    });
    if (error) throw new Error(error.message);
  },

  async decideWarrantyClaim([claimId, decision, reason, approvedAmount]) {
    await rpc('decide_warranty_claim', { p_claim_id: claimId, p_decision: decision, p_reason: reason, p_approved_amount: approvedAmount ?? null });
  },

  async createSparePartRequest([input], result) {
    const req = result as { complaint_id: string; dealership_id: string; part_name: string; part_number?: string; quantity: number; estimated_cost?: number; required_by?: string };
    const { error } = await supabase.from('spare_parts_requests').insert({
      complaint_id: req.complaint_id,
      dealership_id: req.dealership_id,
      requested_by: useAppStore.getState().userId,
      part_name: req.part_name,
      part_number: req.part_number ?? null,
      quantity: req.quantity,
      estimated_cost: req.estimated_cost ?? null,
      required_by: req.required_by ?? null,
    });
    if (error) throw new Error(error.message);
  },

  async decideSparePart([requestId, decision, reason, expectedDelivery]) {
    await rpc('decide_spare_part', { p_request_id: requestId, p_decision: decision, p_reason: reason ?? null, p_expected_delivery: expectedDelivery ?? null });
  },

  // ---------------------------------------------------------- communication
  async sendMessage([complaintId, scope, body, kind, attachments]) {
    const cleanAttachments = ((attachments as Array<{ name: string; kind: string }> | undefined) ?? []).map((a) => ({ name: a.name, kind: a.kind }));
    await rpc('send_message', {
      p_complaint_id: complaintId,
      p_scope: scope,
      p_body: body,
      p_kind: kind ?? 'text',
      p_attachments: cleanAttachments,
      p_client_id: uuid(),
    });
  },

  async markConversationRead([conversationId]) {
    await rpc('mark_conversation_read', { p_conversation_id: conversationId });
  },

  async markNotificationRead([id]) {
    const { error } = await supabase.from('notifications').update({ is_read: true, read_at: new Date().toISOString() }).eq('id', id as string);
    if (error) throw new Error(error.message);
  },

  async markAllNotificationsRead(_args, _r, uid) {
    const { error } = await supabase.from('notifications').update({ is_read: true, read_at: new Date().toISOString() }).eq('user_id', uid).eq('is_read', false);
    if (error) throw new Error(error.message);
  },

  async submitFeedback([complaintId, rating, comments, tags]) {
    await rpc('submit_feedback', { p_complaint_id: complaintId, p_rating: rating, p_comments: comments ?? null, p_tags: tags ?? [] });
  },

  // ----------------------------------------------------------------- admin
  async adminReassignComplaint([complaintId, branchId, reason]) {
    await rpc('reassign_complaint', { p_complaint_id: complaintId, p_branch_id: branchId, p_reason: reason });
  },

  async adminSetUserActive([userId, active, reason]) {
    await rpc('admin_set_user_active', { p_user_id: userId, p_active: active, p_reason: reason });
  },

  async adminUpsertModel([model]) {
    const m = model as Record<string, unknown>;
    if (m.id) {
      const { error } = await supabase.from('vehicle_models').update({ name: m.name, segment: m.segment, body_type: m.body_type, is_active: m.is_active ?? true }).eq('id', m.id as string);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from('vehicle_models').insert({ manufacturer_id: m.manufacturer_id, name: m.name, slug: slugify(String(m.name)), segment: m.segment ?? null, body_type: m.body_type ?? null, is_active: true, sort_order: m.sort_order ?? 99 });
      if (error) throw new Error(error.message);
    }
  },

  async adminUpsertVariant([variant]) {
    const v = variant as Record<string, unknown>;
    if (v.id) {
      const { error } = await supabase.from('vehicle_variants').update({ name: v.name, battery_capacity_kwh: v.battery_capacity_kwh ?? null, range_km: v.range_km ?? null, specs_verified: Boolean(v.specs_verified), is_active: v.is_active ?? true }).eq('id', v.id as string);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from('vehicle_variants').insert({ model_id: v.model_id, name: v.name, battery_capacity_kwh: v.battery_capacity_kwh ?? null, range_km: v.range_km ?? null, specs_verified: Boolean(v.specs_verified), is_active: true });
      if (error) throw new Error(error.message);
    }
  },

  async adminDeleteVariant([id]) {
    const { error } = await supabase.from('vehicle_variants').update({ is_active: false }).eq('id', id as string);
    if (error) throw new Error(error.message);
  },

  async adminUpsertCategory([category]) {
    const c = category as Record<string, unknown>;
    if (c.id) {
      const { error } = await supabase.from('complaint_categories').update({ name: c.name, description: c.description ?? null, default_priority: c.default_priority ?? 'medium', is_safety_critical: Boolean(c.is_safety_critical), triggers_emergency: Boolean(c.triggers_emergency), is_active: c.is_active ?? true }).eq('id', c.id as string);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from('complaint_categories').insert({ name: c.name, code: (c.code as string) ?? slugify(String(c.name)).replace(/-/g, '_'), description: c.description ?? null, default_priority: c.default_priority ?? 'medium', is_safety_critical: Boolean(c.is_safety_critical), triggers_emergency: Boolean(c.triggers_emergency), is_active: true });
      if (error) throw new Error(error.message);
    }
  },

  async adminUpdateSla([ruleId, patch]) {
    const p = patch as Record<string, unknown>;
    const update: Record<string, unknown> = {};
    ['ack_minutes', 'resolve_minutes', 'auto_close_after_days', 'is_active'].forEach((k) => { if (k in p) update[k] = p[k]; });
    if (Object.keys(update).length === 0) return;
    const { error } = await supabase.from('sla_rules').update(update).eq('id', ruleId as string);
    if (error) throw new Error(error.message);
  },

  async adminUpdateSettings([key, value], _r, uid) {
    const { error } = await supabase.from('platform_settings').upsert({ key: key as string, value, updated_by: uid, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw new Error(error.message);
  },

  async adminApproveDealership([dealershipId, approve]) {
    const status = approve ? 'active' : 'inactive';
    const { error } = await supabase.from('dealerships').update({ status, approved_by: useAppStore.getState().userId, approved_at: new Date().toISOString() }).eq('id', dealershipId as string);
    if (error) throw new Error(error.message);
    const { error: branchError } = await supabase.from('branches').update({ status }).eq('dealership_id', dealershipId as string).eq('status', 'pending_approval');
    if (branchError) throw new Error(branchError.message);
  },

  async adminVerifyEmergencyContact([id, verified]) {
    const { error } = await supabase.from('emergency_contacts').update({ is_verified: verified, verified_at: verified ? new Date().toISOString() : null, verified_by: verified ? useAppStore.getState().userId : null }).eq('id', id as string);
    if (error) throw new Error(error.message);
  },

  async adminAddEmergencyContact([input]) {
    const i = input as { label: string; description: string; phone: string };
    const { error } = await supabase.from('emergency_contacts').insert({ label: i.label, description: i.description, phone: i.phone, is_24x7: true, is_verified: false });
    if (error) throw new Error(error.message);
  },
};

/** Actions the demo UI can optimistically apply but that have no server write yet. */
const UNSUPPORTED_IN_LIVE = new Set(['saveDraft']);

let errorStreak = 0;

export function installLiveBridge(): void {
  registerLiveSync((action, args, result) => {
    if (useAppStore.getState().mode !== 'live') return;
    const uid = useAppStore.getState().userId;
    if (!uid) return;
    if (UNSUPPORTED_IN_LIVE.has(action)) {
      toast.info('This action is only available in the demo workspace.');
      return;
    }
    const handler = handlers[action];
    if (!handler) return;
    void (async () => {
      try {
        await handler(args, result, uid);
        errorStreak = 0;
        await refreshLive();
      } catch (err) {
        errorStreak += 1;
        const message = err instanceof Error ? err.message : 'The server rejected this action.';
        toast.error(message, { duration: 6000 });
        // Revert optimistic state to what the server currently holds.
        await refreshLive();
        if (errorStreak >= 3) {
          toast.error('Several live actions failed. Check that your Firebase user has a profile and that Supabase migrations are applied.');
          errorStreak = 0;
        }
      }
    })();
  });
}

export function uninstallLiveBridge(): void {
  registerLiveSync(null);
}

export function liveActionNames(): string[] {
  return Object.keys(handlers);
}

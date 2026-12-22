import { supabase } from './supabase';
import type {
  Appointment, Branch, Complaint, ComplaintAssignment, ComplaintAttachment, ComplaintCategory, ComplaintStatus, Conversation, Dealership,
  DemoDb, DiagnosticReport, Escalation, Feedback, Inspection, InternalNote, Manufacturer, Message, Notification, Profile, RepairEstimate,
  RepairRecord, Role, SparePartRequest, SlaRule, StatusHistory, Vehicle, VehicleDocument, VehicleModel, VehicleVariant, WarrantyClaim, EmergencyContact,
} from './types';
import type { Ctx } from '@/store/useAppStore';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export function mapProfile(r: Row): Profile {
  return {
    id: r.id,
    full_name: r.full_name ?? '',
    email: r.email ?? '',
    phone: r.phone ?? '',
    alt_phone: r.alt_phone ?? undefined,
    avatar_url: r.avatar_url ?? undefined,
    address_line: r.address_line ?? undefined,
    city: r.city ?? undefined,
    district: r.district ?? undefined,
    state: r.state ?? undefined,
    pincode: r.pincode ?? undefined,
    preferred_language: (r.preferred_language ?? 'en') as Profile['preferred_language'],
    preferred_contact_method: (r.preferred_contact_method ?? 'app') as Profile['preferred_contact_method'],
    primary_role: (r.primary_role ?? 'customer') as Role,
    is_active: r.is_active ?? true,
    mfa_enrolled: r.mfa_enrolled ?? false,
    created_at: r.created_at ?? new Date().toISOString(),
  };
}

const mapVehicleDoc = (r: Row): VehicleDocument => ({
  id: r.id,
  vehicle_id: r.vehicle_id,
  doc_type: r.doc_type,
  file_name: r.file_name,
  size_bytes: Number(r.size_bytes ?? 0),
  mime_type: r.mime_type,
  created_at: r.created_at,
});

function mapVehicle(r: Row, docs: VehicleDocument[]): Vehicle {
  return {
    id: r.id,
    owner_id: r.owner_id,
    manufacturer_id: r.manufacturer_id,
    model_id: r.model_id,
    variant_id: r.variant_id ?? null,
    registration_number: r.registration_number,
    chassis_number: r.chassis_number ?? undefined,
    motor_number: r.motor_number ?? undefined,
    battery_serial_number: r.battery_serial_number ?? undefined,
    battery_capacity_kwh: num(r.battery_capacity_kwh),
    manufacturing_year: r.manufacturing_year ?? undefined,
    purchase_date: r.purchase_date ?? undefined,
    registration_date: r.registration_date ?? undefined,
    colour: r.colour ?? undefined,
    odometer_km: Number(r.odometer_km ?? 0),
    selling_dealership_id: r.selling_dealership_id ?? undefined,
    preferred_branch_id: r.preferred_branch_id ?? undefined,
    warranty_status: (r.warranty_status ?? 'unknown') as Vehicle['warranty_status'],
    warranty_expiry_date: r.warranty_expiry_date ?? undefined,
    insurance_provider: r.insurance_provider ?? undefined,
    insurance_policy_number: r.insurance_policy_number ?? undefined,
    insurance_expiry_date: r.insurance_expiry_date ?? undefined,
    previous_service_history: r.previous_service_history ?? undefined,
    verification_status: (r.verification_status ?? 'unverified') as Vehicle['verification_status'],
    is_primary: Boolean(r.is_primary),
    created_at: r.created_at ?? new Date().toISOString(),
    documents: docs,
  };
}

function mapComplaint(r: Row): Complaint {
  return {
    id: r.id,
    complaint_number: r.complaint_number,
    customer_id: r.customer_id,
    vehicle_id: r.vehicle_id,
    category_id: r.category_id,
    title: r.title ?? '',
    description: r.description ?? '',
    incident_at: r.incident_at ?? undefined,
    frequency: (r.frequency ?? 'once') as Complaint['frequency'],
    location_address: r.location_address ?? undefined,
    location_city: r.location_city ?? undefined,
    location_state: r.location_state ?? undefined,
    location_consent: Boolean(r.location_consent),
    odometer_km: num(r.odometer_km) ?? undefined,
    battery_percentage: num(r.battery_percentage) ?? undefined,
    estimated_range_km: num(r.estimated_range_km) ?? undefined,
    warning_messages: arr<string>(r.warning_messages),
    charging_conditions: r.charging_conditions ?? undefined,
    vehicle_condition: (r.vehicle_condition ?? undefined) as Complaint['vehicle_condition'],
    previous_occurrence: Boolean(r.previous_occurrence),
    previous_repair_details: r.previous_repair_details ?? undefined,
    preferred_service_date: r.preferred_service_date ?? undefined,
    preferred_contact_method: (r.preferred_contact_method ?? 'app') as Complaint['preferred_contact_method'],
    priority: (r.priority ?? 'medium') as Complaint['priority'],
    priority_overridden: Boolean(r.priority_overridden),
    status: (r.status ?? 'submitted') as ComplaintStatus,
    responsible_party: (r.responsible_party ?? 'dealership') as Complaint['responsible_party'],
    manufacturer_id: r.manufacturer_id,
    current_dealership_id: r.current_dealership_id ?? null,
    current_branch_id: r.current_branch_id ?? null,
    assigned_technician_id: r.assigned_technician_id ?? null,
    source: (r.source ?? 'web') as Complaint['source'],
    language: (r.language ?? 'en') as Complaint['language'],
    sla_ack_due_at: r.sla_ack_due_at ?? null,
    sla_resolve_due_at: r.sla_resolve_due_at ?? null,
    sla_confirm_due_at: r.sla_confirm_due_at ?? null,
    first_acknowledged_at: r.first_acknowledged_at ?? null,
    first_response_at: r.first_response_at ?? null,
    resolved_at: r.resolved_at ?? null,
    closed_at: r.closed_at ?? null,
    resolution_party: (r.resolution_party ?? null) as Complaint['resolution_party'],
    resolution_summary: r.resolution_summary ?? null,
    reopened_count: Number(r.reopened_count ?? 0),
    escalation_level: Number(r.escalation_level ?? 0),
    ai_summary: r.ai_summary ?? null,
    ai_suggested_priority: (r.ai_suggested_priority ?? null) as Complaint['ai_suggested_priority'],
    submitted_at: r.submitted_at ?? null,
    created_at: r.created_at ?? new Date().toISOString(),
    updated_at: r.updated_at ?? r.created_at ?? new Date().toISOString(),
  };
}

async function safeSelect(table: string, orderBy?: string, ascending = true, limit = 2000): Promise<Row[]> {
  let q = supabase.from(table).select('*').limit(limit);
  if (orderBy) q = q.order(orderBy, { ascending });
  const { data, error } = await q;
  if (error) {
    // RLS returns empty sets for tables the user may not read; surface only unexpected errors to the console.
    if (!/permission|denied|row-level/i.test(error.message)) console.warn(`[live-data] ${table}: ${error.message}`);
    return [];
  }
  return (data ?? []) as Row[];
}

export interface LiveRaw {
  profiles: Row[];
  manufacturers: Row[];
  dealerships: Row[];
  branches: Row[];
  models: Row[];
  variants: Row[];
  vehicles: Row[];
  vehicleDocuments: Row[];
  categories: Row[];
  complaints: Row[];
  attachments: Row[];
  history: Row[];
  assignments: Row[];
  inspections: Row[];
  diagnostics: Row[];
  estimates: Row[];
  repairs: Row[];
  escalations: Row[];
  claims: Row[];
  parts: Row[];
  appointments: Row[];
  conversations: Row[];
  messages: Row[];
  notes: Row[];
  notifications: Row[];
  feedback: Row[];
  sla: Row[];
  emergency: Row[];
  settings: Row[];
  audit: Row[];
}

async function fetchRaw(): Promise<LiveRaw> {
  const [
    profiles, manufacturers, dealerships, branches, models, variants, vehicles, vehicleDocuments, categories, complaints,
    attachments, history, assignments, inspections, diagnostics, estimates, repairs, escalations, claims, parts, appointments,
    conversations, messages, notes, notifications, feedback, sla, emergency, settings, audit,
  ] = await Promise.all([
    safeSelect('profiles'), safeSelect('manufacturers'), safeSelect('dealerships'), safeSelect('branches'),
    safeSelect('vehicle_models', 'sort_order'), safeSelect('vehicle_variants', 'sort_order'), safeSelect('vehicles', 'created_at', false),
    safeSelect('vehicle_documents'), safeSelect('complaint_categories', 'sort_order'), safeSelect('complaints', 'updated_at', false),
    safeSelect('complaint_attachments', 'created_at', false), safeSelect('complaint_status_history', 'created_at', true, 4000),
    safeSelect('complaint_assignments', 'created_at', false), safeSelect('inspections', 'scheduled_for', true), safeSelect('diagnostic_reports', 'created_at', false),
    safeSelect('repair_estimates', 'created_at', false), safeSelect('repair_records', 'created_at', false), safeSelect('escalations', 'created_at', false),
    safeSelect('warranty_claims', 'created_at', false), safeSelect('spare_parts_requests', 'created_at', false), safeSelect('appointments', 'scheduled_for', true),
    safeSelect('conversations'), safeSelect('messages', 'created_at', true, 4000), safeSelect('internal_notes', 'created_at', false),
    safeSelect('notifications', 'created_at', false, 300), safeSelect('feedback', 'created_at', false), safeSelect('sla_rules'), safeSelect('emergency_contacts', 'sort_order'),
    safeSelect('platform_settings'), safeSelect('audit_logs', 'created_at', false, 500),
  ]);
  return { profiles, manufacturers, dealerships, branches, models, variants, vehicles, vehicleDocuments, categories, complaints, attachments, history, assignments, inspections, diagnostics, estimates, repairs, escalations, claims, parts, appointments, conversations, messages, notes, notifications, feedback, sla, emergency, settings, audit };
}

/** Converts fetched rows (already RLS-filtered by Supabase) into the app's domain database shape. */
export function buildLiveDb(raw: LiveRaw): DemoDb {
  const docsByVehicle = new Map<string, VehicleDocument[]>();
  raw.vehicleDocuments.map(mapVehicleDoc).forEach((d) => {
    docsByVehicle.set(d.vehicle_id, [...(docsByVehicle.get(d.vehicle_id) ?? []), d]);
  });

  const slaRules: SlaRule[] = raw.sla.map((r) => ({
    id: r.id,
    name: r.name,
    priority: r.priority,
    ack_minutes: Number(r.ack_minutes),
    resolve_minutes: Number(r.resolve_minutes),
    escalate_after_minutes: Number(r.escalate_after_minutes ?? r.ack_minutes),
    notify_super_admin_after_minutes: Number(r.notify_super_admin_after_minutes ?? r.ack_minutes * 2),
    auto_close_after_days: Number(r.auto_close_after_days ?? 7),
    is_active: r.is_active ?? true,
  }));

  const settings: Record<string, unknown> = {};
  raw.settings.forEach((s) => {
    settings[s.key] = s.value;
  });

  return {
    profiles: raw.profiles.map(mapProfile),
    manufacturers: raw.manufacturers.map((m): Manufacturer => ({ id: m.id, name: m.name, slug: m.slug, legal_name: m.legal_name ?? m.name, status: m.status, support_email: m.support_email ?? '', support_phone: m.support_phone ?? '', website: m.website ?? undefined, created_at: m.created_at })),
    dealerships: raw.dealerships.map((d): Dealership => ({ id: d.id, manufacturer_id: d.manufacturer_id, name: d.name, legal_name: d.legal_name ?? d.name, code: d.code, email: d.email ?? '', phone: d.phone ?? '', status: d.status, onboarded_at: d.onboarded_at ?? d.created_at })),
    branches: raw.branches.map((b): Branch => ({ id: b.id, dealership_id: b.dealership_id, name: b.name, code: b.code, address_line: b.address_line ?? '', city: b.city, district: b.district, state: b.state, pincode: b.pincode ?? '', phone: b.phone ?? '', is_service_centre: b.is_service_centre ?? true, is_sales_outlet: b.is_sales_outlet ?? true, status: b.status, working_hours: typeof b.working_hours === 'object' && b.working_hours ? 'Mon–Sat · 09:00–18:30' : (b.working_hours ?? undefined) })),
    models: raw.models.map((m): VehicleModel => ({ id: m.id, manufacturer_id: m.manufacturer_id, name: m.name, slug: m.slug, segment: m.segment ?? 'EV', body_type: m.body_type ?? 'suv', is_active: m.is_active ?? true, sort_order: Number(m.sort_order ?? 0) })),
    variants: raw.variants.map((v): VehicleVariant => ({ id: v.id, model_id: v.model_id, name: v.name, battery_capacity_kwh: num(v.battery_capacity_kwh), range_km: num(v.range_km), specs_verified: Boolean(v.specs_verified), is_active: v.is_active ?? true })),
    vehicles: raw.vehicles.map((v) => mapVehicle(v, docsByVehicle.get(v.id) ?? [])),
    categories: raw.categories.map((c): ComplaintCategory => ({ id: c.id, code: c.code, name: c.name, description: c.description ?? '', icon: c.icon ?? 'CircleHelp', default_priority: c.default_priority ?? 'medium', is_safety_critical: Boolean(c.is_safety_critical), triggers_emergency: Boolean(c.triggers_emergency), is_active: c.is_active ?? true, sort_order: Number(c.sort_order ?? 0) })),
    complaints: raw.complaints.map(mapComplaint),
    attachments: raw.attachments.map((a): ComplaintAttachment => ({ id: a.id, complaint_id: a.complaint_id, uploaded_by: a.uploaded_by, kind: a.kind, file_name: a.file_name, mime_type: a.mime_type, size_bytes: Number(a.size_bytes ?? 0), duration_seconds: a.duration_seconds ?? undefined, caption: a.caption ?? undefined, transcription: a.transcription ?? undefined, is_internal: Boolean(a.is_internal), storage_path: a.storage_path, created_at: a.created_at })),
    history: raw.history.map((h): StatusHistory => ({ id: String(h.id), complaint_id: h.complaint_id, from_status: h.from_status ?? null, to_status: h.to_status, changed_by: h.changed_by ?? null, changed_by_role: h.changed_by_role ?? 'customer', actor_org_type: h.actor_org_type ?? null, remarks: h.remarks ?? undefined, attachments: arr(h.attachments), metadata: h.metadata ?? {}, created_at: h.created_at })),
    assignments: raw.assignments.map((a): ComplaintAssignment => ({ id: a.id, complaint_id: a.complaint_id, target_type: a.target_type, dealership_id: a.dealership_id ?? undefined, branch_id: a.branch_id ?? undefined, manufacturer_id: a.manufacturer_id ?? undefined, assigned_user_id: a.assigned_user_id ?? undefined, assigned_by: a.assigned_by ?? '', reason: a.reason ?? undefined, is_active: Boolean(a.is_active), created_at: a.created_at, ended_at: a.ended_at ?? undefined })),
    inspections: raw.inspections.map((i): Inspection => ({ id: i.id, complaint_id: i.complaint_id, dealership_id: i.dealership_id, branch_id: i.branch_id, technician_id: i.technician_id ?? undefined, technician_name: i.technician_id ? 'Assigned technician' : undefined, scheduled_for: i.scheduled_for, status: i.status, odometer_km: i.odometer_km ?? undefined, findings: i.findings ?? undefined, recommendations: i.recommendations ?? undefined, started_at: i.started_at ?? undefined, completed_at: i.completed_at ?? undefined, created_by: i.created_by ?? '', created_at: i.created_at })),
    diagnosticReports: raw.diagnostics.map((d): DiagnosticReport => ({ id: d.id, complaint_id: d.complaint_id, inspection_id: d.inspection_id ?? undefined, uploaded_by: d.uploaded_by, title: d.title, summary: d.summary ?? '', findings: arr<string>(d.findings), file_name: d.file_name ?? undefined, created_at: d.created_at })),
    estimates: raw.estimates.map((e): RepairEstimate => ({ id: e.id, estimate_number: e.estimate_number, complaint_id: e.complaint_id, dealership_id: e.dealership_id, branch_id: e.branch_id, submitted_by: e.submitted_by ?? '', line_items: arr(e.line_items), parts_amount: Number(e.parts_amount ?? 0), labour_amount: Number(e.labour_amount ?? 0), tax_amount: Number(e.tax_amount ?? 0), total_amount: Number(e.total_amount ?? 0), status: e.status, is_warranty_covered: Boolean(e.is_warranty_covered), valid_until: e.valid_until ?? undefined, customer_remarks: e.customer_remarks ?? undefined, decided_at: e.decided_at ?? undefined, created_at: e.created_at })),
    repairRecords: raw.repairs.map((r): RepairRecord => ({ id: r.id, complaint_id: r.complaint_id, dealership_id: r.dealership_id, branch_id: r.branch_id, technician_name: undefined, work_performed: r.work_performed, parts_replaced: r.parts_replaced ?? undefined, started_at: r.started_at ?? undefined, completed_at: r.completed_at ?? r.created_at, is_warranty: Boolean(r.is_warranty), road_test_done: Boolean(r.road_test_done), next_service_due: r.next_service_due ?? undefined, created_by: r.created_by ?? '', created_at: r.created_at })),
    escalations: raw.escalations.map((e): Escalation => ({ id: e.id, escalation_number: e.escalation_number, complaint_id: e.complaint_id, from_dealership_id: e.from_dealership_id, from_branch_id: e.from_branch_id ?? undefined, to_manufacturer_id: e.to_manufacturer_id, diagnostic_report_id: e.diagnostic_report_id ?? undefined, reason: e.reason, requested_assistance: e.requested_assistance, priority: e.priority, status: e.status, requested_by: e.requested_by ?? '', acknowledged_by: e.acknowledged_by ?? undefined, acknowledged_at: e.acknowledged_at ?? undefined, responded_by: e.responded_by ?? undefined, responded_at: e.responded_at ?? undefined, response_notes: e.response_notes ?? undefined, created_at: e.created_at })),
    warrantyClaims: raw.claims.map((c): WarrantyClaim => ({ id: c.id, claim_number: c.claim_number, complaint_id: c.complaint_id, escalation_id: c.escalation_id ?? undefined, vehicle_id: c.vehicle_id, claim_type: c.claim_type, description: c.description ?? '', requested_by_dealership_id: c.requested_by_dealership_id ?? '', requested_amount: num(c.requested_amount) ?? undefined, approved_amount: num(c.approved_amount) ?? undefined, status: c.status, decision_by: c.decision_by ?? undefined, decision_reason: c.decision_reason ?? undefined, decided_at: c.decided_at ?? undefined, created_at: c.created_at })),
    sparePartRequests: raw.parts.map((p): SparePartRequest => ({ id: p.id, request_number: p.request_number, complaint_id: p.complaint_id, escalation_id: p.escalation_id ?? undefined, dealership_id: p.dealership_id, part_name: p.part_name, part_number: p.part_number ?? undefined, quantity: Number(p.quantity ?? 1), estimated_cost: num(p.estimated_cost) ?? undefined, status: p.status, rejection_reason: p.rejection_reason ?? undefined, approved_by: p.approved_by ?? undefined, approved_at: p.approved_at ?? undefined, required_by: p.required_by ?? undefined, expected_delivery_date: p.expected_delivery_date ?? undefined, created_at: p.created_at })),
    appointments: raw.appointments.map((a): Appointment => ({ id: a.id, complaint_id: a.complaint_id ?? undefined, branch_id: a.branch_id, customer_id: a.customer_id, type: a.type, scheduled_for: a.scheduled_for, status: a.status, notes: a.notes ?? undefined, created_by: a.created_by ?? '', created_at: a.created_at })),
    conversations: raw.conversations.map((c): Conversation => ({ id: c.id, complaint_id: c.complaint_id, scope: c.scope, created_at: c.created_at, updated_at: c.updated_at ?? c.created_at })),
    messages: raw.messages.map((m): Message => ({ id: m.id, conversation_id: m.conversation_id, sender_id: m.sender_id ?? null, kind: m.kind ?? 'text', body: m.body ?? '', attachments: arr(m.attachments), read_by: m.read_by && typeof m.read_by === 'object' ? Object.keys(m.read_by) : [], created_at: m.created_at })),
    internalNotes: raw.notes.map((n): InternalNote => ({ id: n.id, complaint_id: n.complaint_id, author_id: n.author_id, org_type: n.org_type, body: n.body, created_at: n.created_at })),
    notifications: raw.notifications.map((n): Notification => ({ id: n.id, user_id: n.user_id, kind: n.kind, title: n.title, body: n.body ?? '', complaint_id: n.complaint_id ?? undefined, data: n.data ?? {}, is_read: Boolean(n.is_read), created_at: n.created_at })),
    feedback: raw.feedback.map((f): Feedback => ({ id: f.id, complaint_id: f.complaint_id, customer_id: f.customer_id, rating: Number(f.rating), comments: f.comments ?? undefined, tags: arr<string>(f.tags), created_at: f.created_at })),
    slaRules,
    emergencyContacts: raw.emergency.map((e): EmergencyContact => ({ id: e.id, label: e.label, description: e.description ?? '', phone: e.phone, is_24x7: Boolean(e.is_24x7), is_verified: Boolean(e.is_verified), sort_order: Number(e.sort_order ?? 0) })),
    auditLogs: raw.audit.map((a) => ({ id: String(a.id), actor_id: a.actor_id ?? null, actor_name: undefined, actor_role: a.actor_role ?? null, action: a.action, entity_type: a.entity_type, entity_id: a.entity_id ?? '', reason: a.reason ?? undefined, before_data: a.before_data, after_data: a.after_data, created_at: a.created_at })),
    settings,
    counters: { complaint: {}, estimate: raw.estimates.length + 1, escalation: raw.escalations.length + 1, claim: raw.claims.length + 1, part: raw.parts.length + 1 },
  };
}

/** Pulls every RLS-visible table and returns the hydrated live database. */
export async function fetchLiveDb(): Promise<DemoDb> {
  const raw = await fetchRaw();
  return buildLiveDb(raw);
}

/** Converts `get_my_context()` JSON into the store's Ctx shape. */
export function ctxFromLiveContext(live: { role: Role; profile: Row | null; organization: Row | null } | null, uid: string): Ctx | null {
  if (!live || !live.profile) return null;
  const role = live.role ?? 'customer';
  const profile = mapProfile({ ...live.profile, primary_role: role });
  return {
    userId: uid,
    profile,
    role,
    dealershipId: role === 'dealership_owner' ? (live.organization?.id as string | undefined) : undefined,
    manufacturerId: role === 'manufacturer_owner' ? (live.organization?.id as string | undefined) : undefined,
  };
}

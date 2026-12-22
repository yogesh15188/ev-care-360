import { create } from 'zustand';
import { STATUS_META, TRANSITIONS } from '@/lib/catalog';
import { createSeedDb } from '@/lib/seed';
import type {
  Appointment,
  Complaint,
  ComplaintAssignment,
  ComplaintAttachment,
  ComplaintStatus,
  DemoDb,
  DiagnosticReport,
  EstimateLineItem,
  Feedback,
  Inspection,
  InternalNote,
  Language,
  Message,
  Notification,
  Priority,
  Profile,
  RepairEstimate,
  RepairRecord,
  Role,
  SparePartRequest,
  StatusHistory,
  Vehicle,
  VehicleDocument,
  VehicleModel,
  VehicleVariant,
  WarrantyClaim,
} from '@/lib/types';
import { addDays, addMinutes, normalizeRegistration, uid } from '@/lib/utils';
import { signOutFirebase } from '@/lib/firebase';

const DB_KEY = 'evcare360.demo.db.v6';
const SESSION_KEY = 'evcare360.demo.session.v1';
const LANG_KEY = 'evcare360.lang';

type LiveSyncFn = (action: string, args: unknown[], result: unknown) => void;
let liveSyncFn: LiveSyncFn | null = null;
/** Registered by the live bridge (src/lib/live-bridge.ts) once the store exists. */
export function registerLiveSync(fn: LiveSyncFn | null) {
  liveSyncFn = fn;
}

function safeStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function loadDb(): DemoDb {
  const ls = safeStorage();
  if (ls) {
    try {
      const raw = ls.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoDb;
        if (parsed && Array.isArray(parsed.complaints) && parsed.complaints.length > 0) return parsed;
      }
    } catch {
      /* fall back to a fresh seed */
    }
  }
  const seeded = createSeedDb();
  if (ls) {
    try {
      ls.setItem(DB_KEY, JSON.stringify(seeded));
    } catch {
      /* storage may be full or disabled */
    }
  }
  return seeded;
}

function saveDb(db: DemoDb) {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* ignore quota errors */
  }
}

function loadSession(): string | null {
  return safeStorage()?.getItem(SESSION_KEY) ?? null;
}

function saveSession(userId: string | null) {
  const ls = safeStorage();
  if (!ls) return;
  if (userId) ls.setItem(SESSION_KEY, userId);
  else ls.removeItem(SESSION_KEY);
}

export interface Ctx {
  userId: string;
  profile: Profile;
  role: Role;
  dealershipId?: string;
  manufacturerId?: string;
}

const DEALERSHIP_OWNERS: Record<string, string> = { d_cbe: 'u_dealer_cbe', d_chn: 'u_dealer_chn', d_blr: 'u_dealer_blr', d_pending: 'u_dealer_cbe' };

export function contextFor(db: DemoDb, userId: string | null): Ctx | null {
  if (!userId) return null;
  const profile = db.profiles.find((p) => p.id === userId);
  if (!profile) return null;
  if (profile.primary_role === 'dealership_owner') {
    const dealershipId = Object.keys(DEALERSHIP_OWNERS).find((d) => DEALERSHIP_OWNERS[d] === userId && d !== 'd_pending') ?? 'd_cbe';
    return { userId, profile, role: profile.primary_role, dealershipId };
  }
  if (profile.primary_role === 'manufacturer_owner') return { userId, profile, role: profile.primary_role, manufacturerId: 'mfr_tata' };
  return { userId, profile, role: profile.primary_role };
}

export function canAccessComplaint(ctx: Ctx, c: Complaint, db?: DemoDb): boolean {
  if (ctx.role === 'super_admin') return true;
  if (ctx.role === 'customer') return c.customer_id === ctx.userId;
  if (ctx.role === 'dealership_owner') {
    if (c.current_dealership_id === ctx.dealershipId) return true;
    if (db) return db.assignments.some((a) => a.complaint_id === c.id && a.is_active && a.dealership_id === ctx.dealershipId);
    return false;
  }
  if (ctx.role === 'manufacturer_owner') return c.manufacturer_id === ctx.manufacturerId;
  return false;
}

export function dealerOwnerFor(db: DemoDb, dealershipId?: string | null): string | null {
  if (!dealershipId) return null;
  return DEALERSHIP_OWNERS[dealershipId] ?? null;
}

function pushNotification(db: DemoDb, n: Omit<Notification, 'id' | 'is_read' | 'created_at'>) {
  db.notifications.unshift({ ...n, id: uid('ntf'), is_read: false, created_at: new Date().toISOString() });
}

function pushHistory(db: DemoDb, h: Omit<StatusHistory, 'id' | 'created_at'>) {
  db.history.push({ ...h, id: uid('h'), created_at: new Date().toISOString() });
}

function audit(db: DemoDb, ctx: Ctx | null, action: string, entityType: string, entityId: string, reason: string, before?: unknown, after?: unknown) {
  db.auditLogs.unshift({
    id: uid('aud'),
    actor_id: ctx?.userId ?? null,
    actor_name: ctx?.profile.full_name ?? 'System',
    actor_role: ctx?.role ?? null,
    action,
    entity_type: entityType,
    entity_id: entityId,
    reason,
    before_data: before,
    after_data: after,
    created_at: new Date().toISOString(),
  });
}

function nextComplaintNumber(db: DemoDb, date = new Date()): string {
  const year = date.getFullYear();
  db.counters.complaint[year] = (db.counters.complaint[year] ?? 0) + 1;
  return `EVC-${year}-${String(db.counters.complaint[year]).padStart(6, '0')}`;
}

export interface VehicleInput {
  manufacturer_id?: string;
  model_id: string;
  variant_id?: string | null;
  registration_number: string;
  chassis_number?: string;
  motor_number?: string;
  battery_serial_number?: string;
  battery_capacity_kwh?: number | null;
  manufacturing_year?: number;
  purchase_date?: string;
  registration_date?: string;
  colour?: string;
  odometer_km?: number;
  selling_dealership_id?: string;
  preferred_branch_id?: string;
  warranty_status?: Vehicle['warranty_status'];
  warranty_expiry_date?: string;
  insurance_provider?: string;
  insurance_policy_number?: string;
  insurance_expiry_date?: string;
  previous_service_history?: string;
  is_primary?: boolean;
}

export interface NewAttachment {
  kind: ComplaintAttachment['kind'];
  file_name: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds?: number;
  caption?: string;
  transcription?: string;
  preview_url?: string;
}

export interface ComplaintInput {
  vehicle_id: string;
  category_id: string;
  title: string;
  description: string;
  incident_at?: string;
  frequency: Complaint['frequency'];
  location_address?: string;
  location_city?: string;
  location_state?: string;
  location_consent: boolean;
  odometer_km?: number;
  battery_percentage?: number;
  estimated_range_km?: number;
  warning_messages?: string[];
  charging_conditions?: string;
  vehicle_condition?: Complaint['vehicle_condition'];
  previous_occurrence?: boolean;
  previous_repair_details?: string;
  preferred_service_date?: string;
  preferred_contact_method: Complaint['preferred_contact_method'];
  priority: Priority;
  branch_id?: string;
  source?: Complaint['source'];
  language?: Language;
  ai_summary?: string;
}

export interface AppState {
  db: DemoDb;
  userId: string | null;
  mode: 'demo' | 'live';
  /** Authoritative context when signed in through Firebase (live mode). */
  liveCtx: Ctx | null;
  liveRefreshing: boolean;
  /** 'supabase' = full backend; 'local' = Firebase auth with the in-browser workspace (no Supabase env yet). */
  liveBackend: 'supabase' | 'local' | null;
  /** Replaces the store with a snapshot fetched from Supabase (RLS-filtered). */
  hydrateLive: (db: DemoDb, userId: string, ctx: Ctx | null) => void;
  /** Firebase-only session: links/creates a profile in the local workspace and grants a role. */
  enterFirebaseLocal: (user: { uid: string; email: string | null; name: string | null; phone: string | null; photoURL: string | null }) => Ctx;
  /** Leaves live mode and restores the local demo workspace. */
  exitLive: () => void;
  language: Language;
  signIn: (userId: string) => void;
  signOut: () => void;
  resetDemo: () => void;
  setLanguage: (lang: Language) => void;

  // profile & vehicles
  updateProfile: (patch: Partial<Profile>) => void;
  addVehicle: (input: VehicleInput, documents?: Array<Omit<VehicleDocument, 'id' | 'vehicle_id' | 'created_at'>>) => Vehicle;
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void;
  removeVehicle: (id: string) => void;
  verifyVehicle: (id: string, status: Vehicle['verification_status']) => void;
  addVehicleDocument: (vehicleId: string, doc: Omit<VehicleDocument, 'id' | 'vehicle_id' | 'created_at'>) => void;

  // complaints
  submitComplaint: (input: ComplaintInput, attachments: NewAttachment[]) => Complaint;
  saveDraft: (input: ComplaintInput) => Complaint;
  transitionComplaint: (complaintId: string, to: ComplaintStatus, remarks?: string, meta?: Record<string, string | undefined>) => Complaint;
  escalateComplaint: (complaintId: string, input: { reason: string; requested_assistance: string; diagnostic_report_id?: string; priority?: Priority }) => void;
  submitResolution: (complaintId: string, input: { summary: string; work_performed: string; parts_replaced?: string; is_warranty: boolean; road_test_done: boolean; next_service_due?: string }) => void;
  addAttachment: (complaintId: string, att: NewAttachment, isInternal?: boolean) => void;
  addInternalNote: (complaintId: string, body: string) => void;
  createInspection: (input: { complaint_id: string; branch_id: string; scheduled_for: string; technician_name?: string; notes?: string }) => void;
  updateInspection: (id: string, patch: Partial<Inspection>) => void;
  createDiagnosticReport: (input: { complaint_id: string; title: string; summary: string; findings: string[] }) => void;
  createEstimate: (input: { complaint_id: string; line_items: EstimateLineItem[]; is_warranty_covered: boolean; valid_until?: string }) => RepairEstimate;
  decideEstimate: (estimateId: string, decision: 'approved' | 'rejected', remarks?: string) => void;
  createWarrantyClaim: (input: { complaint_id: string; claim_type: WarrantyClaim['claim_type']; description: string; requested_amount?: number }) => void;
  decideWarrantyClaim: (claimId: string, decision: 'approved' | 'rejected' | 'info_requested', reason: string, approvedAmount?: number) => void;
  createSparePartRequest: (input: { complaint_id: string; part_name: string; part_number?: string; quantity: number; estimated_cost?: number; required_by?: string }) => void;
  decideSparePart: (requestId: string, decision: SparePartRequest['status'], reason?: string, expectedDelivery?: string) => void;
  scheduleAppointment: (input: { complaint_id?: string; branch_id: string; customer_id: string; type: Appointment['type']; scheduled_for: string; notes?: string }) => void;
  updateAppointment: (id: string, patch: Partial<Appointment>) => void;

  // communication
  sendMessage: (complaintId: string, scope: Message['kind'] extends never ? never : 'customer_dealership' | 'dealership_manufacturer' | 'customer_manufacturer', body: string, kind?: Message['kind'], attachments?: Message['attachments']) => void;
  markConversationRead: (conversationId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // feedback
  submitFeedback: (complaintId: string, rating: number, comments?: string, tags?: string[]) => Feedback;

  // admin / configuration
  adminReassignComplaint: (complaintId: string, branchId: string, reason: string) => void;
  adminSetUserActive: (userId: string, active: boolean, reason: string) => void;
  adminUpsertModel: (model: Partial<VehicleModel> & { name: string; manufacturer_id: string }) => void;
  adminUpsertVariant: (variant: Partial<VehicleVariant> & { model_id: string; name: string }) => void;
  adminDeleteVariant: (id: string) => void;
  adminUpsertCategory: (category: Partial<ComplaintCategoryInput> & { name: string }) => void;
  adminUpdateSla: (ruleId: string, patch: { ack_minutes?: number; resolve_minutes?: number; auto_close_after_days?: number; is_active?: boolean }) => void;
  adminUpdateSettings: (key: string, value: unknown) => void;
  adminApproveDealership: (dealershipId: string, approve: boolean) => void;
  adminVerifyEmergencyContact: (id: string, verified: boolean) => void;
  adminAddEmergencyContact: (input: { label: string; description: string; phone: string }) => void;
}

export type ComplaintCategoryInput = DemoDb['categories'][number];

export const useAppStore = create<AppState>((set, get) => {
  const commit = <T,>(fn: (draft: DemoDb, ctx: Ctx) => T): T => {
    const state = get();
    const ctx = state.liveCtx ?? contextFor(state.db, state.userId);
    if (!ctx) throw new Error('Please sign in to continue.');
    const draft = structuredClone(state.db);
    const result = fn(draft, ctx);
    set({ db: draft });
    if (state.mode === 'demo' || state.liveBackend === 'local') saveDb(draft);
    return result;
  };

  return {
    db: loadDb(),
    userId: loadSession(),
    mode: 'demo',
    liveCtx: null,
    liveRefreshing: false,
    liveBackend: null,
    hydrateLive: (db, userId, ctx) => set({ db, userId, mode: 'live', liveCtx: ctx, liveBackend: 'supabase' }),
    enterFirebaseLocal: (user) => {
      const state = get();
      const db = structuredClone(state.db);
      const email = (user.email ?? '').trim().toLowerCase();
      const adminEmails = ((import.meta.env.VITE_SUPER_ADMIN_EMAILS as string | undefined) ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      // 1. Match an existing demo profile by Firebase UID or verified email (links seeded data),
      //    otherwise create a fresh profile for this Google/email account.
      let profile = db.profiles.find((p) => p.id === user.uid) ?? (email ? db.profiles.find((p) => (p.email ?? '').toLowerCase() === email) : undefined);
      if (!profile) {
        const role: Role = email && adminEmails.includes(email) ? 'super_admin' : 'customer';
        profile = {
          id: user.uid,
          full_name: user.name?.trim() || (email ? email.split('@')[0] : 'Customer'),
          email: user.email ?? '',
          phone: (user.phone ?? '').replace(/[^0-9]/g, '').slice(-10),
          avatar_url: user.photoURL ?? undefined,
          preferred_language: 'en',
          preferred_contact_method: 'app',
          primary_role: role,
          is_active: true,
          mfa_enrolled: true,
          created_at: new Date().toISOString(),
        };
        db.profiles.push(profile);
      } else if (email && adminEmails.includes(email) && profile.primary_role !== 'super_admin') {
        // Owner-bootstrapped Super Admin for the local workspace (Firebase-only mode only).
        profile.primary_role = 'super_admin';
      }

      saveDb(db);
      const role = profile.primary_role;
      const dealershipId = role === 'dealership_owner' ? Object.keys(DEALERSHIP_OWNERS).find((d) => DEALERSHIP_OWNERS[d] === profile!.id) : undefined;
      const ctx: Ctx = {
        userId: profile.id,
        profile,
        role,
        dealershipId,
        manufacturerId: role === 'manufacturer_owner' ? 'mfr_tata' : undefined,
      };
      set({ db, userId: profile.id, mode: 'live', liveCtx: ctx, liveBackend: 'local' });
      return ctx;
    },
    exitLive: () => set({ db: loadDb(), userId: loadSession(), mode: 'demo', liveCtx: null, liveBackend: null }),
    language: (safeStorage()?.getItem(LANG_KEY) as Language) || 'en',

    signIn: (userId) => {
      if (get().mode === 'live') get().exitLive();
      saveSession(userId);
      set({ userId });
    },
    signOut: () => {
      if (get().mode === 'live') {
        // Clear local state immediately, then end the Firebase session.
        void signOutFirebase().catch(() => undefined);
        get().exitLive();
        return;
      }
      saveSession(null);
      set({ userId: null });
    },
    resetDemo: () => {
      const fresh = createSeedDb();
      saveDb(fresh);
      set({ db: fresh, userId: null, mode: 'demo', liveCtx: null, liveBackend: null });
    },
    setLanguage: (language) => {
      safeStorage()?.setItem(LANG_KEY, language);
      set({ language });
    },

    // ------------------------------------------------------------- profile
    updateProfile: (patch) =>
      commit((db, ctx) => {
        const idx = db.profiles.findIndex((p) => p.id === ctx.userId);
        if (idx < 0) throw new Error('Profile not found.');
        const next = { ...db.profiles[idx], ...patch };
        // never allow self-service privilege or status changes
        next.primary_role = db.profiles[idx].primary_role;
        next.is_active = db.profiles[idx].is_active;
        db.profiles[idx] = next;
      }),

    addVehicle: (input, documents = []) =>
      commit((db, ctx) => {
        const reg = normalizeRegistration(input.registration_number);
        if (!/^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/.test(reg)) throw new Error('Enter a valid Indian registration number (e.g. TN 38 AB 1234).');
        if (db.vehicles.some((v) => v.owner_id === ctx.userId && v.registration_number === reg)) throw new Error('You have already registered this vehicle.');
        if (db.vehicles.some((v) => v.registration_number === reg && v.verification_status === 'verified')) {
          throw new Error('This registration number is already verified on another account. Contact support if you are the owner.');
        }
        const model = db.models.find((m) => m.id === input.model_id);
        if (!model) throw new Error('Select a valid vehicle model.');
        const vehicle: Vehicle = {
          id: uid('veh'),
          owner_id: ctx.userId,
          manufacturer_id: model.manufacturer_id,
          model_id: model.id,
          variant_id: input.variant_id ?? null,
          registration_number: reg,
          chassis_number: input.chassis_number?.toUpperCase().trim() || undefined,
          motor_number: input.motor_number?.trim() || undefined,
          battery_serial_number: input.battery_serial_number?.trim() || undefined,
          battery_capacity_kwh: input.battery_capacity_kwh ?? null,
          manufacturing_year: input.manufacturing_year,
          purchase_date: input.purchase_date,
          registration_date: input.registration_date,
          colour: input.colour,
          odometer_km: input.odometer_km ?? 0,
          selling_dealership_id: input.selling_dealership_id,
          preferred_branch_id: input.preferred_branch_id,
          warranty_status: input.warranty_status ?? 'unknown',
          warranty_expiry_date: input.warranty_expiry_date,
          insurance_provider: input.insurance_provider,
          insurance_policy_number: input.insurance_policy_number,
          insurance_expiry_date: input.insurance_expiry_date,
          previous_service_history: input.previous_service_history,
          verification_status: 'unverified',
          is_primary: input.is_primary ?? db.vehicles.filter((v) => v.owner_id === ctx.userId).length === 0,
          created_at: new Date().toISOString(),
        };
        if (vehicle.is_primary) db.vehicles.filter((v) => v.owner_id === ctx.userId).forEach((v) => (v.is_primary = false));
        db.vehicles.push(vehicle);
        documents.forEach((d) => {
          db.vehicles.find((v) => v.id === vehicle.id)!.documents = [
            ...(db.vehicles.find((v) => v.id === vehicle.id)!.documents ?? []),
            { ...d, id: uid('vd'), vehicle_id: vehicle.id, created_at: new Date().toISOString() },
          ];
        });
        return db.vehicles.find((v) => v.id === vehicle.id)!;
      }),

    updateVehicle: (id, patch) =>
      commit((db, ctx) => {
        const v = db.vehicles.find((x) => x.id === id);
        if (!v || v.owner_id !== ctx.userId) throw new Error('Vehicle not found.');
        Object.assign(v, patch, {
          id: v.id,
          owner_id: v.owner_id,
          verification_status: v.verification_status,
          registration_number: patch.registration_number ? normalizeRegistration(patch.registration_number) : v.registration_number,
        });
      }),

    removeVehicle: (id) =>
      commit((db, ctx) => {
        const v = db.vehicles.find((x) => x.id === id);
        if (!v || v.owner_id !== ctx.userId) throw new Error('Vehicle not found.');
        if (db.complaints.some((c) => c.vehicle_id === id)) throw new Error('Vehicles linked to complaints cannot be removed.');
        db.vehicles = db.vehicles.filter((x) => x.id !== id);
      }),

    verifyVehicle: (id, status) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin' && ctx.role !== 'dealership_owner') throw new Error('Not authorised.');
        const v = db.vehicles.find((x) => x.id === id);
        if (!v) throw new Error('Vehicle not found.');
        // Dealerships may only verify vehicles sold by / serviced at their own organisation.
        if (ctx.role === 'dealership_owner') {
          const linked = v.selling_dealership_id === ctx.dealershipId || db.complaints.some((c) => c.vehicle_id === v.id && c.current_dealership_id === ctx.dealershipId);
          if (!linked) throw new Error('This vehicle is outside your dealership.');
        }
        if (status === 'verified' && db.vehicles.some((x) => x.id !== id && x.registration_number === v.registration_number && x.verification_status === 'verified')) {
          throw new Error('Another verified vehicle already uses this registration number.');
        }
        const before = v.verification_status;
        v.verification_status = status;
        audit(db, ctx, 'verify_vehicle', 'vehicles', id, `Verification set to ${status}`, { verification_status: before }, { verification_status: status });
      }),

    addVehicleDocument: (vehicleId, doc) =>
      commit((db, ctx) => {
        const v = db.vehicles.find((x) => x.id === vehicleId && x.owner_id === ctx.userId);
        if (!v) throw new Error('Vehicle not found.');
        v.documents = [...(v.documents ?? []), { ...doc, id: uid('vd'), vehicle_id: vehicleId, created_at: new Date().toISOString() }];
      }),

    // ----------------------------------------------------------- complaints
    submitComplaint: (input, attachments) =>
      commit((db, ctx) => {
        if (ctx.role !== 'customer') throw new Error('Only customers can raise complaints from this app.');
        if (!ctx.profile.is_active) throw new Error('Your account is inactive. Please contact support.');
        const vehicle = db.vehicles.find((v) => v.id === input.vehicle_id && v.owner_id === ctx.userId);
        if (!vehicle) throw new Error('Select one of your registered vehicles.');
        const category = db.categories.find((c) => c.id === input.category_id && c.is_active);
        if (!category) throw new Error('Select a valid problem category.');
        if (input.title.trim().length < 4) throw new Error('Give your complaint a short title (at least 4 characters).');

        let priority = input.priority;
        let priority_overridden = false;
        if (category.is_safety_critical && (priority === 'low' || priority === 'medium')) {
          priority = 'high';
          priority_overridden = true;
        }

        const branch = input.branch_id ? db.branches.find((b) => b.id === input.branch_id) : vehicle.preferred_branch_id ? db.branches.find((b) => b.id === vehicle.preferred_branch_id) : undefined;
        const nowIso = new Date().toISOString();
        const sla = db.slaRules.find((r) => r.priority === priority && r.is_active);
        const complaint: Complaint = {
          id: uid('cmp'),
          complaint_number: nextComplaintNumber(db),
          customer_id: ctx.userId,
          vehicle_id: vehicle.id,
          category_id: category.id,
          title: input.title.trim(),
          description: input.description.trim(),
          incident_at: input.incident_at,
          frequency: input.frequency,
          location_address: input.location_address,
          location_city: input.location_city ?? ctx.profile.city,
          location_state: input.location_state ?? ctx.profile.state,
          location_consent: input.location_consent,
          odometer_km: input.odometer_km,
          battery_percentage: input.battery_percentage,
          estimated_range_km: input.estimated_range_km,
          warning_messages: input.warning_messages ?? [],
          charging_conditions: input.charging_conditions,
          vehicle_condition: input.vehicle_condition,
          previous_occurrence: input.previous_occurrence ?? false,
          previous_repair_details: input.previous_repair_details,
          preferred_service_date: input.preferred_service_date,
          preferred_contact_method: input.preferred_contact_method,
          priority,
          priority_overridden,
          status: 'submitted',
          responsible_party: branch ? 'dealership' : 'platform',
          manufacturer_id: vehicle.manufacturer_id,
          current_dealership_id: branch?.dealership_id ?? null,
          current_branch_id: branch?.id ?? null,
          assigned_technician_id: null,
          source: input.source ?? 'mobile_app',
          language: input.language ?? 'en',
          sla_ack_due_at: sla ? addMinutes(nowIso, sla.ack_minutes) : null,
          sla_resolve_due_at: sla ? addMinutes(nowIso, sla.resolve_minutes) : null,
          sla_confirm_due_at: null,
          first_acknowledged_at: null,
          first_response_at: null,
          resolved_at: null,
          closed_at: null,
          resolution_party: null,
          resolution_summary: null,
          reopened_count: 0,
          escalation_level: 0,
          ai_summary: input.ai_summary ?? null,
          ai_suggested_priority: null,
          submitted_at: nowIso,
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.complaints.push(complaint);

        pushHistory(db, {
          complaint_id: complaint.id,
          from_status: null,
          to_status: 'submitted',
          changed_by: ctx.userId,
          changed_by_role: 'customer',
          remarks: 'Complaint submitted',
          metadata: { priority, source: complaint.source, emergency: priority === 'emergency' },
        });

        attachments.forEach((a) => {
          db.attachments.push({
            ...a,
            id: uid('att'),
            complaint_id: complaint.id,
            uploaded_by: ctx.userId,
            is_internal: false,
            created_at: nowIso,
          });
        });

        if (input.odometer_km && input.odometer_km > vehicle.odometer_km) vehicle.odometer_km = input.odometer_km;

        pushNotification(db, {
          user_id: ctx.userId,
          kind: 'complaint_submitted',
          title: `Complaint ${complaint.complaint_number} submitted`,
          body: branch ? `Assigned to ${branch.name}. Expected response: ${priority === 'emergency' ? 'immediately' : `${sla?.ack_minutes ?? 240} minutes`}.` : 'Our team will assign a service centre shortly.',
          complaint_id: complaint.id,
        });

        if (branch) {
          const dealer = dealerOwnerFor(db, branch.dealership_id);
          if (dealer) pushNotification(db, { user_id: dealer, kind: 'complaint_submitted', title: `${priority === 'emergency' ? 'EMERGENCY — ' : ''}New complaint ${complaint.complaint_number}`, body: complaint.title, complaint_id: complaint.id });
          // auto-route to the selected service centre
          const rule = TRANSITIONS.find((r) => r.from === 'submitted' && r.to === 'assigned_to_dealership')!;
          const at = new Date().toISOString();
          complaint.status = 'assigned_to_dealership';
          complaint.responsible_party = rule.next_responsible ?? 'dealership';
          complaint.updated_at = at;
          pushHistory(db, { complaint_id: complaint.id, from_status: 'submitted', to_status: 'assigned_to_dealership', changed_by: ctx.userId, changed_by_role: 'customer', remarks: 'Auto-assigned to the selected service centre', metadata: { auto: true } });
          db.assignments.push({ id: uid('asg'), complaint_id: complaint.id, target_type: 'dealership', dealership_id: branch.dealership_id, branch_id: branch.id, assigned_by: ctx.userId, reason: 'Auto-assigned to preferred service centre', is_active: true, created_at: at });
        }

        if (priority === 'emergency') {
          pushNotification(db, { user_id: 'u_mfr_1', kind: 'sla_breach', title: `EMERGENCY complaint ${complaint.complaint_number}`, body: complaint.title, complaint_id: complaint.id });
          pushNotification(db, { user_id: 'u_admin', kind: 'sla_breach', title: `EMERGENCY complaint ${complaint.complaint_number}`, body: complaint.title, complaint_id: complaint.id });
        }

        return complaint;
      }),

    saveDraft: (input) =>
      commit((db, ctx) => {
        const vehicle = db.vehicles.find((v) => v.id === input.vehicle_id && v.owner_id === ctx.userId);
        if (!vehicle) throw new Error('Select one of your registered vehicles.');
        const now = new Date().toISOString();
        const existing = db.complaints.find((c) => c.customer_id === ctx.userId && c.status === 'draft' && c.vehicle_id === input.vehicle_id);
        if (existing) {
          existing.title = input.title.trim() || existing.title;
          existing.description = input.description;
          existing.category_id = input.category_id || existing.category_id;
          existing.priority = input.priority;
          existing.updated_at = now;
          return existing;
        }
        const draft: Complaint = {
          id: uid('cmp'),
          complaint_number: nextComplaintNumber(db),
          customer_id: ctx.userId,
          vehicle_id: vehicle.id,
          category_id: input.category_id || db.categories[0].id,
          title: input.title.trim() || 'Draft complaint',
          description: input.description ?? '',
          frequency: input.frequency ?? 'once',
          priority: input.priority === 'emergency' ? 'high' : input.priority,
          status: 'draft',
          responsible_party: 'customer',
          manufacturer_id: vehicle.manufacturer_id,
          current_dealership_id: null,
          current_branch_id: null,
          location_consent: input.location_consent,
          warning_messages: input.warning_messages ?? [],
          previous_occurrence: false,
          preferred_contact_method: input.preferred_contact_method,
          source: input.source ?? 'mobile_app',
          language: input.language ?? 'en',
          reopened_count: 0,
          escalation_level: 0,
          submitted_at: null,
          created_at: now,
          updated_at: now,
        };
        db.complaints.push(draft);
        pushHistory(db, { complaint_id: draft.id, from_status: null, to_status: 'draft', changed_by: ctx.userId, changed_by_role: 'customer', remarks: 'Draft created' });
        return draft;
      }),

    transitionComplaint: (complaintId, toStatus, remarks, meta) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c) throw new Error('Complaint not found.');
        if (!canAccessComplaint(ctx, c, db)) throw new Error('You do not have access to this complaint.');
        const rule = TRANSITIONS.find((r) => r.from === c.status && r.to === toStatus);
        if (!rule) throw new Error(`Transition from "${STATUS_META[c.status].label}" to "${STATUS_META[toStatus].label}" is not permitted.`);
        const roleAllowed = rule.roles.includes(ctx.role);
        let override = false;
        if (!roleAllowed) {
          if (ctx.role === 'super_admin') override = true;
          else throw new Error(`Your role cannot move this complaint from "${STATUS_META[c.status].label}" to "${STATUS_META[toStatus].label}".`);
        }
        const trimmed = (remarks ?? '').trim();
        if ((rule.requires_remarks || override) && !trimmed) throw new Error('A remark is required for this action.');

        const nowIso = new Date().toISOString();
        const from = c.status;
        const sla = db.slaRules.find((r) => r.priority === c.priority && r.is_active);
        const responseStatuses: ComplaintStatus[] = ['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'awaiting_customer_response', 'awaiting_spare_parts', 'awaiting_warranty_approval', 'escalated_to_manufacturer', 'under_manufacturer_review', 'manufacturer_approved', 'returned_to_dealership', 'repair_completed', 'resolved_by_dealership', 'resolved_by_manufacturer'];

        c.status = toStatus;
        c.responsible_party = rule.next_responsible ?? c.responsible_party;
        c.updated_at = nowIso;
        if (responseStatuses.includes(toStatus) && !c.first_response_at) c.first_response_at = nowIso;
        if (toStatus === 'acknowledged') c.first_acknowledged_at = c.first_acknowledged_at ?? nowIso;
        if (toStatus === 'inspection_scheduled' || toStatus === 'in_progress' || toStatus === 'under_inspection') {
          c.sla_ack_due_at = c.first_acknowledged_at ? c.sla_ack_due_at : null;
        }
        if (toStatus === 'resolved_by_dealership' || toStatus === 'resolved_by_manufacturer') {
          c.resolved_at = nowIso;
          c.resolution_party = toStatus === 'resolved_by_dealership' ? 'dealership' : 'manufacturer';
          c.resolution_summary = meta?.resolution_summary?.trim() || trimmed || c.resolution_summary;
          c.sla_confirm_due_at = addDays(nowIso, sla?.auto_close_after_days ?? 7);
          c.sla_ack_due_at = null;
          c.sla_resolve_due_at = null;
        }
        if (toStatus === 'awaiting_customer_confirmation') {
          c.sla_confirm_due_at = c.sla_confirm_due_at ?? addDays(nowIso, sla?.auto_close_after_days ?? 7);
        }
        if (toStatus === 'closed') {
          c.closed_at = nowIso;
          c.sla_confirm_due_at = null;
        }
        if (toStatus === 'reopened') {
          c.reopened_count += 1;
          c.resolved_at = null;
          c.closed_at = null;
          c.resolution_party = null;
          c.sla_confirm_due_at = null;
          c.sla_ack_due_at = addMinutes(nowIso, sla?.ack_minutes ?? 1440);
          c.sla_resolve_due_at = addMinutes(nowIso, sla?.resolve_minutes ?? 4320);
        }
        if (toStatus === 'cancelled') {
          c.sla_ack_due_at = null;
          c.sla_resolve_due_at = null;
        }
        if (toStatus === 'escalated_to_manufacturer') {
          c.escalation_level += 1;
          c.sla_ack_due_at = addMinutes(nowIso, sla?.ack_minutes ?? 240);
        }
        if (toStatus === 'assigned_to_dealership' || toStatus === 'reopened') {
          if (c.current_branch_id) {
            db.assignments.filter((a) => a.complaint_id === c.id && a.target_type === 'dealership' && a.is_active).forEach((a) => { a.is_active = false; a.ended_at = nowIso; });
            db.assignments.push({ id: uid('asg'), complaint_id: c.id, target_type: 'dealership', dealership_id: c.current_dealership_id ?? undefined, branch_id: c.current_branch_id, assigned_by: ctx.userId, reason: trimmed || 'Assigned', is_active: true, created_at: nowIso });
          }
        }
        if (toStatus === 'escalated_to_manufacturer') {
          db.assignments.push({ id: uid('asg'), complaint_id: c.id, target_type: 'manufacturer', manufacturer_id: c.manufacturer_id, assigned_by: ctx.userId, reason: trimmed, is_active: true, created_at: nowIso });
          db.escalations.filter((e) => e.complaint_id === c.id && ['open', 'acknowledged', 'approved'].includes(e.status)).forEach((e) => { e.status = 'open'; });
        }
        if (['under_manufacturer_review'].includes(toStatus)) {
          db.escalations.filter((e) => e.complaint_id === c.id && ['open', 'acknowledged'].includes(e.status)).forEach((e) => { e.status = 'acknowledged'; e.acknowledged_by = ctx.userId; e.acknowledged_at = nowIso; });
        }
        if (['returned_to_dealership', 'resolved_by_manufacturer', 'closed', 'cancelled'].includes(toStatus)) {
          db.assignments.filter((a) => a.complaint_id === c.id && a.target_type === 'manufacturer' && a.is_active).forEach((a) => { a.is_active = false; a.ended_at = nowIso; });
          db.escalations.filter((e) => e.complaint_id === c.id && ['open', 'acknowledged', 'approved'].includes(e.status)).forEach((e) => {
            e.status = toStatus === 'returned_to_dealership' ? 'returned' : toStatus === 'resolved_by_manufacturer' ? 'resolved' : 'withdrawn';
            e.responded_by = ctx.userId;
            e.responded_at = nowIso;
            e.response_notes = trimmed || e.response_notes;
          });
        }
        if (meta?.assigned_technician_name) c.assigned_technician_id = meta.assigned_technician_name;

        pushHistory(db, {
          complaint_id: c.id,
          from_status: from,
          to_status: toStatus,
          changed_by: ctx.userId,
          changed_by_role: ctx.role,
          actor_org_type: ctx.role === 'dealership_owner' ? 'dealership' : ctx.role === 'manufacturer_owner' ? 'manufacturer' : ctx.role === 'super_admin' ? 'platform' : null,
          remarks: trimmed || undefined,
          metadata: { ...(meta ?? {}), override },
        });

        const label = STATUS_META[toStatus].label;
        if (ctx.userId !== c.customer_id) {
          const kind = ['resolved_by_dealership', 'resolved_by_manufacturer', 'closed'].includes(toStatus)
            ? 'complaint_resolved'
            : toStatus === 'inspection_scheduled'
              ? 'inspection_scheduled'
              : toStatus === 'escalated_to_manufacturer'
                ? 'manufacturer_escalation'
                : toStatus === 'repair_completed'
                  ? 'repair_completed'
                  : 'status_changed';
          pushNotification(db, { user_id: c.customer_id, kind, title: `Complaint ${c.complaint_number}: ${label}`, body: trimmed || `Your complaint status is now ${label}.`, complaint_id: c.id });
          if (['resolved_by_dealership', 'resolved_by_manufacturer'].includes(toStatus)) {
            pushNotification(db, { user_id: c.customer_id, kind: 'feedback_request', title: 'How was your service experience?', body: 'Confirm the resolution or reopen the complaint if the issue persists.', complaint_id: c.id });
          }
        }
        const dealer = dealerOwnerFor(db, c.current_dealership_id);
        if (dealer && dealer !== ctx.userId && ['escalated_to_manufacturer', 'returned_to_dealership', 'manufacturer_approved', 'resolved_by_manufacturer', 'closed', 'reopened', 'cancelled', 'assigned_to_dealership', 'in_progress'].includes(toStatus)) {
          pushNotification(db, { user_id: dealer, kind: toStatus === 'escalated_to_manufacturer' ? 'manufacturer_escalation' : 'status_changed', title: `Complaint ${c.complaint_number}: ${label}`, body: trimmed || `Status updated to ${label}.`, complaint_id: c.id });
        }
        if (['escalated_to_manufacturer', 'under_manufacturer_review', 'manufacturer_approved', 'returned_to_dealership', 'resolved_by_manufacturer', 'awaiting_warranty_approval', 'reopened'].includes(toStatus) && ctx.role !== 'manufacturer_owner') {
          pushNotification(db, { user_id: 'u_mfr_1', kind: toStatus === 'escalated_to_manufacturer' ? 'manufacturer_escalation' : 'status_changed', title: `Complaint ${c.complaint_number}: ${label}`, body: trimmed || `Status updated to ${label}.`, complaint_id: c.id });
        }
        if (toStatus === 'escalated_to_manufacturer') {
          pushNotification(db, { user_id: 'u_admin', kind: 'manufacturer_escalation', title: `Escalation on ${c.complaint_number}`, body: trimmed || 'Complaint escalated to manufacturer.', complaint_id: c.id });
        }
        return c;
      }),

    escalateComplaint: (complaintId, input) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c) throw new Error('Complaint not found.');
        if (ctx.role !== 'dealership_owner' && ctx.role !== 'super_admin') throw new Error('Only the assigned dealership can escalate a complaint.');
        if (ctx.role === 'dealership_owner' && c.current_dealership_id !== ctx.dealershipId) throw new Error('This complaint is not assigned to your dealership.');
        const allowed: ComplaintStatus[] = ['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'awaiting_customer_response', 'awaiting_spare_parts', 'awaiting_warranty_approval', 'reopened', 'returned_to_dealership'];
        if (!allowed.includes(c.status)) throw new Error(`Complaint must be acknowledged before escalation (current status: ${STATUS_META[c.status].label}).`);
        if (input.reason.trim().length < 10) throw new Error('Please provide a clear escalation reason (at least 10 characters).');
        if (input.requested_assistance.trim().length < 5) throw new Error('Describe the assistance required from the manufacturer.');
        const nowIso = new Date().toISOString();
        const year = new Date().getFullYear();
        db.counters.escalation += 1;
        const esc = {
          id: uid('esc'),
          escalation_number: `ESC-${year}-${String(db.counters.escalation).padStart(4, '0')}`,
          complaint_id: c.id,
          from_dealership_id: c.current_dealership_id ?? ctx.dealershipId ?? '',
          from_branch_id: c.current_branch_id ?? undefined,
          to_manufacturer_id: c.manufacturer_id,
          diagnostic_report_id: input.diagnostic_report_id,
          reason: input.reason.trim(),
          requested_assistance: input.requested_assistance.trim(),
          priority: input.priority ?? c.priority,
          status: 'open' as const,
          requested_by: ctx.userId,
          created_at: nowIso,
        };
        db.escalations.push(esc);
        if (input.priority && input.priority !== c.priority) {
          c.priority = input.priority;
          c.sla_ack_due_at = addMinutes(nowIso, db.slaRules.find((r) => r.priority === input.priority)?.ack_minutes ?? 240);
        }
        pushHistory(db, { complaint_id: c.id, from_status: c.status, to_status: 'escalated_to_manufacturer', changed_by: ctx.userId, changed_by_role: ctx.role, actor_org_type: ctx.role === 'super_admin' ? 'platform' : 'dealership', remarks: esc.reason, metadata: { escalation_id: esc.id } });
        c.status = 'escalated_to_manufacturer';
        c.responsible_party = 'manufacturer';
        c.escalation_level += 1;
        c.updated_at = nowIso;
        c.sla_ack_due_at = addMinutes(nowIso, db.slaRules.find((r) => r.priority === c.priority)?.ack_minutes ?? 240);
        db.assignments.push({ id: uid('asg'), complaint_id: c.id, target_type: 'manufacturer', manufacturer_id: c.manufacturer_id, assigned_by: ctx.userId, reason: esc.reason, is_active: true, created_at: nowIso });

        // dealership ↔ manufacturer conversation
        let conv = db.conversations.find((x) => x.complaint_id === c.id && x.scope === 'dealership_manufacturer');
        if (!conv) {
          conv = { id: uid('conv'), complaint_id: c.id, scope: 'dealership_manufacturer', created_at: nowIso, updated_at: nowIso };
          db.conversations.push(conv);
        }
        db.messages.push({ id: uid('msg'), conversation_id: conv.id, sender_id: ctx.userId, kind: 'system', body: `Case escalated to manufacturer. Requested assistance: ${esc.requested_assistance}`, read_by: [ctx.userId], created_at: nowIso });

        pushNotification(db, { user_id: 'u_mfr_1', kind: 'manufacturer_escalation', title: `Escalation ${esc.escalation_number}`, body: `${c.complaint_number}: ${c.title}`, complaint_id: c.id });
        pushNotification(db, { user_id: 'u_admin', kind: 'manufacturer_escalation', title: `Escalation on ${c.complaint_number}`, body: esc.reason, complaint_id: c.id });
        pushNotification(db, { user_id: c.customer_id, kind: 'manufacturer_escalation', title: `Complaint ${c.complaint_number} escalated`, body: 'Your complaint has been escalated to the manufacturer for expert review.', complaint_id: c.id });
      }),

    submitResolution: (complaintId, input) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c) throw new Error('Complaint not found.');
        if (ctx.role !== 'dealership_owner' && ctx.role !== 'super_admin') throw new Error('Only the assigned dealership can submit a resolution.');
        if (ctx.role === 'dealership_owner' && c.current_dealership_id !== ctx.dealershipId) throw new Error('This complaint is not assigned to your dealership.');
        const allowed: ComplaintStatus[] = ['in_progress', 'repair_completed', 'returned_to_dealership', 'manufacturer_approved', 'awaiting_spare_parts'];
        if (!allowed.includes(c.status)) throw new Error(`Resolution cannot be submitted from "${STATUS_META[c.status].label}".`);
        if (input.summary.trim().length < 10) throw new Error('Resolution summary must be at least 10 characters.');
        if (input.work_performed.trim().length < 5) throw new Error('Describe the work performed.');
        const nowIso = new Date().toISOString();
        const from = c.status;
        const record: RepairRecord = {
          id: uid('rr'),
          complaint_id: c.id,
          dealership_id: c.current_dealership_id ?? ctx.dealershipId ?? '',
          branch_id: c.current_branch_id ?? '',
          technician_name: c.assigned_technician_id ?? undefined,
          work_performed: input.work_performed.trim(),
          parts_replaced: input.parts_replaced?.trim(),
          completed_at: nowIso,
          is_warranty: input.is_warranty,
          road_test_done: input.road_test_done,
          next_service_due: input.next_service_due,
          created_by: ctx.userId,
          created_at: nowIso,
        };
        db.repairRecords.push(record);
        c.status = 'resolved_by_dealership';
        c.responsible_party = 'customer';
        c.resolved_at = nowIso;
        c.resolution_party = 'dealership';
        c.resolution_summary = input.summary.trim();
        c.updated_at = nowIso;
        c.sla_ack_due_at = null;
        c.sla_resolve_due_at = null;
        c.sla_confirm_due_at = addDays(nowIso, db.slaRules.find((r) => r.priority === c.priority)?.auto_close_after_days ?? 7);
        pushHistory(db, { complaint_id: c.id, from_status: from, to_status: 'resolved_by_dealership', changed_by: ctx.userId, changed_by_role: ctx.role, actor_org_type: 'dealership', remarks: input.summary.trim(), metadata: { repair_record_id: record.id } });
        db.assignments.filter((a) => a.complaint_id === c.id && a.is_active).forEach((a) => { a.is_active = false; a.ended_at = nowIso; });
        pushNotification(db, { user_id: c.customer_id, kind: 'complaint_resolved', title: `Complaint ${c.complaint_number} resolved`, body: input.summary.trim(), complaint_id: c.id });
        pushNotification(db, { user_id: c.customer_id, kind: 'feedback_request', title: 'Please confirm the resolution', body: 'Confirm the fix or reopen the complaint with a reason.', complaint_id: c.id });
      }),

    addAttachment: (complaintId, att, isInternal = false) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        db.attachments.push({ ...att, id: uid('att'), complaint_id: complaintId, uploaded_by: ctx.userId, is_internal: isInternal, created_at: new Date().toISOString() });
      }),

    addInternalNote: (complaintId, body) =>
      commit((db, ctx) => {
        if (ctx.role === 'customer') throw new Error('Internal notes are for service staff only.');
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        const note: InternalNote = { id: uid('note'), complaint_id: complaintId, author_id: ctx.userId, org_type: ctx.role === 'manufacturer_owner' ? 'manufacturer' : ctx.role === 'super_admin' ? 'platform' : 'dealership', body: body.trim(), created_at: new Date().toISOString() };
        if (!note.body) throw new Error('Note cannot be empty.');
        db.internalNotes.push(note);
      }),

    createInspection: (input) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === input.complaint_id);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        if (ctx.role !== 'dealership_owner' && ctx.role !== 'super_admin') throw new Error('Only the dealership can schedule inspections.');
        const branch = db.branches.find((b) => b.id === input.branch_id);
        if (!branch) throw new Error('Select a branch.');
        if (ctx.role === 'dealership_owner' && branch.dealership_id !== ctx.dealershipId) throw new Error('This branch belongs to another dealership.');
        db.inspections.push({
          id: uid('insp'), complaint_id: c.id, dealership_id: branch.dealership_id, branch_id: branch.id,
          technician_name: input.technician_name, scheduled_for: input.scheduled_for, status: 'scheduled',
          created_by: ctx.userId, created_at: new Date().toISOString(),
        });
        db.appointments.push({ id: uid('apt'), complaint_id: c.id, branch_id: branch.id, customer_id: c.customer_id, type: 'inspection', scheduled_for: input.scheduled_for, status: 'scheduled', notes: input.notes, created_by: ctx.userId, created_at: new Date().toISOString() });
        pushNotification(db, { user_id: c.customer_id, kind: 'inspection_scheduled', title: `Inspection scheduled for ${c.complaint_number}`, body: `${branch.name} on ${new Date(input.scheduled_for).toLocaleString('en-IN')}`, complaint_id: c.id });
      }),

    updateInspection: (id, patch) =>
      commit((db, ctx) => {
        if (ctx.role !== 'dealership_owner' && ctx.role !== 'super_admin') throw new Error('Only the service centre can update an inspection.');
        const insp = db.inspections.find((i) => i.id === id);
        if (!insp) throw new Error('Inspection not found.');
        const c = db.complaints.find((x) => x.id === insp.complaint_id)!;
        if (!canAccessComplaint(ctx, c, db)) throw new Error('Not authorised.');
        if (ctx.role === 'dealership_owner' && insp.dealership_id !== ctx.dealershipId) throw new Error('This inspection belongs to another dealership.');
        Object.assign(insp, patch, { id: insp.id, complaint_id: insp.complaint_id, dealership_id: insp.dealership_id });
      }),

    createDiagnosticReport: (input) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === input.complaint_id);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        if (ctx.role === 'customer') throw new Error('Only service staff can upload diagnostic reports.');
        const report: DiagnosticReport = { id: uid('diag'), complaint_id: c.id, uploaded_by: ctx.userId, title: input.title.trim(), summary: input.summary.trim(), findings: input.findings, file_name: 'diagnostic_report.pdf', created_at: new Date().toISOString() };
        if (!report.title) throw new Error('Report title is required.');
        db.diagnosticReports.push(report);
      }),

    createEstimate: (input) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === input.complaint_id);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        if (ctx.role !== 'dealership_owner' && ctx.role !== 'super_admin') throw new Error('Only the dealership can generate estimates.');
        if (input.line_items.length === 0) throw new Error('Add at least one line item.');
        if (db.estimates.some((e) => e.complaint_id === c.id && e.status === 'submitted')) throw new Error('An estimate is already awaiting customer approval.');
        const parts = input.line_items.filter((l) => l.type === 'part').reduce((a, l) => a + l.quantity * l.unit_price, 0);
        const labour = input.line_items.filter((l) => l.type === 'labour').reduce((a, l) => a + l.quantity * l.unit_price, 0);
        const other = input.line_items.filter((l) => l.type === 'other').reduce((a, l) => a + l.quantity * l.unit_price, 0);
        const tax = Math.round((parts + labour + other) * 0.18);
        const year = new Date().getFullYear();
        const est: RepairEstimate = {
          id: uid('est'),
          estimate_number: `EST-${year}-${String(db.counters.estimate++).padStart(6, '0')}`,
          complaint_id: c.id,
          dealership_id: c.current_dealership_id ?? ctx.dealershipId ?? '',
          branch_id: c.current_branch_id ?? '',
          submitted_by: ctx.userId,
          line_items: input.line_items,
          parts_amount: parts,
          labour_amount: labour + other,
          tax_amount: tax,
          total_amount: parts + labour + other + tax,
          status: 'submitted',
          is_warranty_covered: input.is_warranty_covered,
          valid_until: input.valid_until ?? addDays(new Date().toISOString(), 14),
          created_at: new Date().toISOString(),
        };
        db.estimates.push(est);
        pushNotification(db, { user_id: c.customer_id, kind: 'repair_estimate', title: `Repair estimate ${est.estimate_number}`, body: `Total ₹${est.total_amount.toLocaleString('en-IN')} — review and approve from your complaint.`, complaint_id: c.id });
        return est;
      }),

    decideEstimate: (estimateId, decision, remarks) =>
      commit((db, ctx) => {
        const est = db.estimates.find((e) => e.id === estimateId);
        if (!est) throw new Error('Estimate not found.');
        const c = db.complaints.find((x) => x.id === est.complaint_id)!;
        if (c.customer_id !== ctx.userId && ctx.role !== 'super_admin') throw new Error('Only the vehicle owner can decide on this estimate.');
        if (est.status !== 'submitted') throw new Error('This estimate has already been decided.');
        if (decision === 'rejected' && !remarks?.trim()) throw new Error('Please tell us why you are rejecting the estimate.');
        const nowIso = new Date().toISOString();
        est.status = decision;
        est.customer_remarks = remarks?.trim();
        est.decided_at = nowIso;
        const dealer = dealerOwnerFor(db, est.dealership_id);
        if (decision === 'approved') {
          if (c.status === 'awaiting_customer_response') {
            const from = c.status;
            c.status = 'in_progress';
            c.responsible_party = 'dealership';
            c.updated_at = nowIso;
            pushHistory(db, { complaint_id: c.id, from_status: from, to_status: 'in_progress', changed_by: ctx.userId, changed_by_role: ctx.role, remarks: 'Customer approved the repair estimate.', metadata: { estimate_id: est.id } });
          }
          pushNotification(db, { user_id: c.customer_id, kind: 'status_changed', title: 'Estimate approved', body: 'The service centre has been notified and will begin the repair.', complaint_id: c.id });
          if (dealer) pushNotification(db, { user_id: dealer, kind: 'repair_estimate', title: `Estimate ${est.estimate_number} approved`, body: `The customer approved the estimate for ${c.complaint_number}.`, complaint_id: c.id });
        } else {
          if (dealer) pushNotification(db, { user_id: dealer, kind: 'repair_estimate', title: `Estimate ${est.estimate_number} rejected`, body: remarks?.trim() || 'The customer rejected the estimate.', complaint_id: c.id });
          pushNotification(db, { user_id: c.customer_id, kind: 'status_changed', title: 'Estimate rejected', body: 'The service centre will contact you with a revised estimate.', complaint_id: c.id });
        }
      }),

    createWarrantyClaim: (input) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === input.complaint_id);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        if (ctx.role !== 'dealership_owner' && ctx.role !== 'super_admin') throw new Error('Only the dealership can raise warranty claims.');
        const year = new Date().getFullYear();
        db.counters.claim += 1;
        const claim: WarrantyClaim = {
          id: uid('wc'),
          claim_number: `WCL-${year}-${String(db.counters.claim).padStart(5, '0')}`,
          complaint_id: c.id,
          vehicle_id: c.vehicle_id,
          claim_type: input.claim_type,
          description: input.description,
          requested_by_dealership_id: c.current_dealership_id ?? ctx.dealershipId ?? '',
          requested_amount: input.requested_amount,
          status: 'pending',
          created_at: new Date().toISOString(),
        };
        db.warrantyClaims.push(claim);
        pushNotification(db, { user_id: 'u_mfr_1', kind: 'warranty_decision', title: `Warranty claim ${claim.claim_number}`, body: `${input.claim_type.replace(/_/g, ' ')} requested for ${c.complaint_number}`, complaint_id: c.id });
      }),

    decideWarrantyClaim: (claimId, decision, reason, approvedAmount) =>
      commit((db, ctx) => {
        const claim = db.warrantyClaims.find((x) => x.id === claimId);
        if (!claim) throw new Error('Warranty claim not found.');
        const c = db.complaints.find((x) => x.id === claim.complaint_id)!;
        if (ctx.role !== 'manufacturer_owner' && ctx.role !== 'super_admin') throw new Error('Only the manufacturer can decide warranty claims.');
        if (ctx.role === 'manufacturer_owner' && c.manufacturer_id !== ctx.manufacturerId) throw new Error('This claim belongs to another manufacturer.');
        if (!['pending', 'info_requested'].includes(claim.status)) throw new Error('This claim has already been decided.');
        if (decision !== 'info_requested' && reason.trim().length < 5) throw new Error('A detailed reason is mandatory for warranty decisions.');
        const nowIso = new Date().toISOString();
        claim.status = decision;
        claim.decision_reason = reason.trim();
        if (decision !== 'info_requested') {
          claim.decision_by = ctx.userId;
          claim.decided_at = nowIso;
        }
        if (decision === 'approved') claim.approved_amount = approvedAmount ?? claim.requested_amount;
        const canTransition = ['awaiting_warranty_approval', 'escalated_to_manufacturer', 'under_manufacturer_review'].includes(c.status);
        if (decision === 'approved') {
          if (canTransition) {
            const from = c.status;
            c.status = 'manufacturer_approved';
            c.responsible_party = 'dealership';
            c.updated_at = nowIso;
            c.sla_ack_due_at = null;
            pushHistory(db, { complaint_id: c.id, from_status: from, to_status: 'manufacturer_approved', changed_by: ctx.userId, changed_by_role: ctx.role, actor_org_type: 'manufacturer', remarks: reason.trim(), metadata: { warranty_claim_id: claim.id } });
          }
          pushNotification(db, { user_id: c.customer_id, kind: 'warranty_decision', title: 'Warranty claim approved', body: `Claim ${claim.claim_number}: ${reason.trim()}`, complaint_id: c.id });
        } else if (decision === 'rejected') {
          if (canTransition) {
            const from = c.status;
            c.status = 'returned_to_dealership';
            c.responsible_party = 'dealership';
            c.updated_at = nowIso;
            pushHistory(db, { complaint_id: c.id, from_status: from, to_status: 'returned_to_dealership', changed_by: ctx.userId, changed_by_role: ctx.role, actor_org_type: 'manufacturer', remarks: reason.trim(), metadata: { warranty_claim_id: claim.id } });
            db.escalations.filter((e) => e.complaint_id === c.id && ['open', 'acknowledged', 'approved'].includes(e.status)).forEach((e) => { e.status = 'rejected'; e.responded_by = ctx.userId; e.responded_at = nowIso; e.response_notes = reason.trim(); });
          }
          pushNotification(db, { user_id: c.customer_id, kind: 'warranty_decision', title: 'Warranty claim not approved', body: `Claim ${claim.claim_number}: ${reason.trim()}`, complaint_id: c.id });
        } else {
          pushNotification(db, { user_id: c.customer_id, kind: 'warranty_decision', title: 'More information needed', body: `The manufacturer requested additional information on claim ${claim.claim_number}.`, complaint_id: c.id });
        }
        const dealer = dealerOwnerFor(db, claim.requested_by_dealership_id);
        if (dealer) pushNotification(db, { user_id: dealer, kind: 'warranty_decision', title: `Warranty claim ${claim.claim_number} ${decision.replace('_', ' ')}`, body: reason.trim() || 'Decision recorded.', complaint_id: c.id });
      }),

    createSparePartRequest: (input) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === input.complaint_id);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        if (ctx.role !== 'dealership_owner' && ctx.role !== 'super_admin') throw new Error('Only the dealership can request spare parts.');
        const year = new Date().getFullYear();
        db.counters.part += 1;
        const req: SparePartRequest = {
          id: uid('spr'), request_number: `SPR-${year}-${String(db.counters.part).padStart(5, '0')}`, complaint_id: c.id,
          dealership_id: c.current_dealership_id ?? ctx.dealershipId ?? '', part_name: input.part_name, part_number: input.part_number,
          quantity: input.quantity, estimated_cost: input.estimated_cost, status: 'requested', required_by: input.required_by,
          created_at: new Date().toISOString(),
        };
        db.sparePartRequests.push(req);
        pushNotification(db, { user_id: 'u_mfr_1', kind: 'status_changed', title: `Spare part request ${req.request_number}`, body: `${input.part_name} × ${input.quantity} for ${c.complaint_number}`, complaint_id: c.id });
      }),

    decideSparePart: (requestId, decision, reason, expectedDelivery) =>
      commit((db, ctx) => {
        const req = db.sparePartRequests.find((r) => r.id === requestId);
        if (!req) throw new Error('Spare parts request not found.');
        if (ctx.role !== 'manufacturer_owner' && ctx.role !== 'super_admin') throw new Error('Only the manufacturer can decide spare parts requests.');
        if (ctx.role === 'manufacturer_owner') {
          const complaint = db.complaints.find((x) => x.id === req.complaint_id);
          if (complaint && complaint.manufacturer_id !== ctx.manufacturerId) throw new Error('This request belongs to another manufacturer.');
        }
        if (decision === 'rejected' && !reason?.trim()) throw new Error('A rejection reason is required.');
        const c = db.complaints.find((x) => x.id === req.complaint_id)!;
        req.status = decision;
        if (decision === 'approved' || decision === 'rejected') { req.approved_by = ctx.userId; req.approved_at = new Date().toISOString(); }
        if (decision === 'rejected') req.rejection_reason = reason?.trim();
        if (expectedDelivery) req.expected_delivery_date = expectedDelivery;
        const dealer = dealerOwnerFor(db, req.dealership_id);
        if (dealer) pushNotification(db, { user_id: dealer, kind: 'status_changed', title: `Spare part request ${req.request_number} ${decision}`, body: reason?.trim() || `${req.part_name} — ${decision}`, complaint_id: c.id });
        pushNotification(db, { user_id: c.customer_id, kind: 'status_changed', title: `Spare part update for ${c.complaint_number}`, body: `Your part request is now: ${decision}.`, complaint_id: c.id });
      }),

    scheduleAppointment: (input) =>
      commit((db, ctx) => {
        const c = input.complaint_id ? db.complaints.find((x) => x.id === input.complaint_id) : undefined;
        if (c && !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        if (ctx.role === 'customer' && input.customer_id !== ctx.userId) throw new Error('You can only book appointments for yourself.');
        if (ctx.role === 'manufacturer_owner') throw new Error('Manufacturers cannot book service appointments.');
        db.appointments.push({ id: uid('apt'), complaint_id: input.complaint_id, branch_id: input.branch_id, customer_id: input.customer_id, type: input.type, scheduled_for: input.scheduled_for, status: 'scheduled', notes: input.notes, created_by: ctx.userId, created_at: new Date().toISOString() });
        if (input.customer_id !== ctx.userId) {
          pushNotification(db, { user_id: input.customer_id, kind: 'inspection_scheduled', title: 'Appointment confirmed', body: `${input.type.replace('_', ' ')} on ${new Date(input.scheduled_for).toLocaleString('en-IN')}`, complaint_id: input.complaint_id });
        }
      }),

    updateAppointment: (id, patch) =>
      commit((db, ctx) => {
        const apt = db.appointments.find((a) => a.id === id);
        if (!apt) throw new Error('Appointment not found.');
        if (apt.customer_id !== ctx.userId && ctx.role === 'customer') throw new Error('Not authorised.');
        Object.assign(apt, patch);
      }),

    // --------------------------------------------------------- communication
    sendMessage: (complaintId, scope, body, kind = 'text', attachments) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c || !canAccessComplaint(ctx, c, db)) throw new Error('Complaint not found.');
        if (!body.trim() && (!attachments || attachments.length === 0)) throw new Error('Message cannot be empty.');
        const allowed =
          ctx.role === 'super_admin' ||
          (scope === 'customer_dealership' && (c.customer_id === ctx.userId || ctx.role === 'dealership_owner')) ||
          (scope === 'dealership_manufacturer' && (ctx.role === 'dealership_owner' || ctx.role === 'manufacturer_owner')) ||
          (scope === 'customer_manufacturer' && (c.customer_id === ctx.userId || ctx.role === 'manufacturer_owner'));
        if (!allowed) throw new Error('You are not a participant in this conversation.');
        const nowIso = new Date().toISOString();
        let conv = db.conversations.find((x) => x.complaint_id === complaintId && x.scope === scope);
        if (!conv) {
          conv = { id: uid('conv'), complaint_id: complaintId, scope, created_at: nowIso, updated_at: nowIso };
          db.conversations.push(conv);
        }
        conv.updated_at = nowIso;
        const msg: Message = { id: uid('msg'), conversation_id: conv.id, sender_id: ctx.userId, kind, body: body.trim(), attachments, read_by: [ctx.userId], created_at: nowIso };
        db.messages.push(msg);

        const title = `New message on ${c.complaint_number}`;
        const preview = body.trim().slice(0, 140) || 'Attachment shared';
        if (scope === 'customer_dealership') {
          if (c.customer_id === ctx.userId) {
            const dealer = dealerOwnerFor(db, c.current_dealership_id);
            if (dealer) pushNotification(db, { user_id: dealer, kind: 'new_message', title, body: preview, complaint_id: c.id });
          } else {
            pushNotification(db, { user_id: c.customer_id, kind: 'new_message', title: 'New message from the service centre', body: preview, complaint_id: c.id });
          }
        } else if (scope === 'dealership_manufacturer') {
          if (ctx.role === 'dealership_owner') pushNotification(db, { user_id: 'u_mfr_1', kind: 'new_message', title, body: preview, complaint_id: c.id });
          else {
            const dealer = dealerOwnerFor(db, c.current_dealership_id);
            if (dealer) pushNotification(db, { user_id: dealer, kind: 'new_message', title: 'New message from the manufacturer', body: preview, complaint_id: c.id });
          }
        } else {
          if (c.customer_id === ctx.userId) pushNotification(db, { user_id: 'u_mfr_1', kind: 'new_message', title, body: preview, complaint_id: c.id });
          else pushNotification(db, { user_id: c.customer_id, kind: 'new_message', title: 'New message from the manufacturer', body: preview, complaint_id: c.id });
        }
      }),

    markConversationRead: (conversationId) =>
      commit((db, ctx) => {
        db.messages.filter((m) => m.conversation_id === conversationId && !m.read_by.includes(ctx.userId)).forEach((m) => m.read_by.push(ctx.userId));
      }),

    markNotificationRead: (id) =>
      commit((db, ctx) => {
        const n = db.notifications.find((x) => x.id === id && x.user_id === ctx.userId);
        if (n) n.is_read = true;
      }),

    markAllNotificationsRead: () =>
      commit((db, ctx) => {
        db.notifications.filter((n) => n.user_id === ctx.userId && !n.is_read).forEach((n) => (n.is_read = true));
      }),

    submitFeedback: (complaintId, rating, comments, tags = []) =>
      commit((db, ctx) => {
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c || c.customer_id !== ctx.userId) throw new Error('Complaint not found.');
        if (!['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed'].includes(c.status)) throw new Error('Feedback is available once the complaint is resolved.');
        if (rating < 1 || rating > 5) throw new Error('Rating must be between 1 and 5.');
        const existing = db.feedback.find((f) => f.complaint_id === complaintId);
        const fb: Feedback = existing
          ? { ...existing, rating, comments: comments?.trim(), tags }
          : { id: uid('fb'), complaint_id: complaintId, customer_id: ctx.userId, rating, comments: comments?.trim(), tags, created_at: new Date().toISOString() };
        if (existing) Object.assign(existing, fb);
        else db.feedback.push(fb);
        const dealer = dealerOwnerFor(db, c.current_dealership_id);
        if (dealer) pushNotification(db, { user_id: dealer, kind: 'feedback_request', title: `New ${rating}★ feedback on ${c.complaint_number}`, body: comments?.trim().slice(0, 140) || 'Customer submitted feedback.', complaint_id: c.id });
        return fb;
      }),

    // --------------------------------------------------------------- admin
    adminReassignComplaint: (complaintId, branchId, reason) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can reassign complaints.');
        if (reason.trim().length < 5) throw new Error('A mandatory audit reason (at least 5 characters) is required.');
        const c = db.complaints.find((x) => x.id === complaintId);
        if (!c) throw new Error('Complaint not found.');
        if (['draft', 'closed', 'cancelled'].includes(c.status)) throw new Error('Closed, cancelled or draft complaints cannot be reassigned.');
        const branch = db.branches.find((b) => b.id === branchId && b.is_service_centre && b.status === 'active');
        if (!branch) throw new Error('Select an active service centre branch.');
        const nowIso = new Date().toISOString();
        const before = { branch_id: c.current_branch_id, dealership_id: c.current_dealership_id };
        db.assignments.filter((a) => a.complaint_id === c.id && a.target_type === 'dealership' && a.is_active).forEach((a) => { a.is_active = false; a.ended_at = nowIso; });
        c.current_branch_id = branch.id;
        c.current_dealership_id = branch.dealership_id;
        c.responsible_party = 'dealership';
        c.updated_at = nowIso;
        const asg: ComplaintAssignment = { id: uid('asg'), complaint_id: c.id, target_type: 'dealership', dealership_id: branch.dealership_id, branch_id: branch.id, assigned_by: ctx.userId, reason: reason.trim(), is_active: true, created_at: nowIso };
        db.assignments.push(asg);
        pushHistory(db, { complaint_id: c.id, from_status: c.status, to_status: c.status, changed_by: ctx.userId, changed_by_role: 'super_admin', actor_org_type: 'platform', remarks: reason.trim(), metadata: { reassigned: true, from_branch_id: before.branch_id, to_branch_id: branch.id } });
        audit(db, ctx, 'reassign_complaint', 'complaints', c.id, reason.trim(), before, { branch_id: branch.id, dealership_id: branch.dealership_id });
        const dealer = dealerOwnerFor(db, branch.dealership_id);
        if (dealer) pushNotification(db, { user_id: dealer, kind: 'status_changed', title: `Complaint ${c.complaint_number} assigned to your branch`, body: `Reassigned by platform administrator: ${reason.trim()}`, complaint_id: c.id });
        pushNotification(db, { user_id: c.customer_id, kind: 'status_changed', title: `Complaint ${c.complaint_number} reassigned`, body: `Your complaint has been reassigned to ${branch.name}.`, complaint_id: c.id });
      }),

    adminSetUserActive: (userId, active, reason) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can change account status.');
        if (ctx.userId === userId) throw new Error('You cannot change your own account status.');
        if (reason.trim().length < 5) throw new Error('A reason of at least 5 characters is required.');
        const p = db.profiles.find((x) => x.id === userId);
        if (!p) throw new Error('User not found.');
        const before = p.is_active;
        p.is_active = active;
        audit(db, ctx, active ? 'reactivate_user' : 'suspend_user', 'profiles', userId, reason.trim(), { is_active: before }, { is_active: active });
        pushNotification(db, { user_id: userId, kind: 'account', title: active ? 'Account reactivated' : 'Account suspended', body: active ? 'Your Tata EV Care account has been reactivated.' : `Your account has been suspended. Reason: ${reason.trim()}` });
      }),

    adminUpsertModel: (model) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can manage the catalogue.');
        if (model.id) {
          const existing = db.models.find((m) => m.id === model.id);
          if (!existing) throw new Error('Model not found.');
          const before = { name: existing.name, is_active: existing.is_active };
          Object.assign(existing, model, { id: existing.id });
          audit(db, ctx, 'update_vehicle_model', 'vehicle_models', existing.id, 'Catalogue update', before, { name: existing.name, is_active: existing.is_active });
        } else {
          const dup = db.models.some((m) => m.manufacturer_id === model.manufacturer_id && m.name.toLowerCase() === model.name.toLowerCase());
          if (dup) throw new Error('A model with this name already exists for the manufacturer.');
          const created: VehicleModel = { id: uid('vm'), manufacturer_id: model.manufacturer_id, name: model.name.trim(), slug: model.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), segment: model.segment ?? 'EV', body_type: model.body_type ?? 'suv', is_active: true, sort_order: model.sort_order ?? db.models.length + 1 };
          db.models.push(created);
          audit(db, ctx, 'create_vehicle_model', 'vehicle_models', created.id, 'Catalogue update', undefined, created);
        }
      }),

    adminUpsertVariant: (variant) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can manage the catalogue.');
        if (variant.id) {
          const existing = db.variants.find((v) => v.id === variant.id);
          if (!existing) throw new Error('Variant not found.');
          const before = { ...existing };
          Object.assign(existing, variant, { id: existing.id });
          const verifiedFields = variant.battery_capacity_kwh !== undefined || variant.range_km !== undefined;
          if (variant.specs_verified === true && verifiedFields) {
            audit(db, ctx, 'verify_variant_specs', 'vehicle_variants', existing.id, 'Specifications verified against manufacturer data', before, existing);
          } else {
            audit(db, ctx, 'update_vehicle_variant', 'vehicle_variants', existing.id, 'Variant updated', before, existing);
          }
        } else {
          const model = db.models.find((m) => m.id === variant.model_id);
          if (!model) throw new Error('Select a model.');
          const created: VehicleVariant = { id: uid('vv'), model_id: variant.model_id, name: variant.name.trim(), battery_capacity_kwh: variant.battery_capacity_kwh ?? null, range_km: variant.range_km ?? null, specs_verified: variant.specs_verified ?? false, is_active: true };
          db.variants.push(created);
          audit(db, ctx, 'create_vehicle_variant', 'vehicle_variants', created.id, 'Catalogue update', undefined, created);
        }
      }),

    adminDeleteVariant: (id) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can manage the catalogue.');
        const v = db.variants.find((x) => x.id === id);
        if (!v) throw new Error('Variant not found.');
        v.is_active = false;
        audit(db, ctx, 'deactivate_vehicle_variant', 'vehicle_variants', id, 'Variant deactivated', { is_active: true }, { is_active: false });
      }),

    adminUpsertCategory: (category) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can manage categories.');
        if (category.id) {
          const existing = db.categories.find((c) => c.id === category.id);
          if (!existing) throw new Error('Category not found.');
          Object.assign(existing, category, { id: existing.id });
          audit(db, ctx, 'update_complaint_category', 'complaint_categories', existing.id, 'Category updated', undefined, existing);
        } else {
          const created = {
            id: uid('cat'),
            code: category.code ?? category.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
            name: category.name.trim(),
            description: category.description ?? '',
            icon: category.icon ?? 'CircleHelp',
            default_priority: category.default_priority ?? 'medium',
            is_safety_critical: category.is_safety_critical ?? false,
            triggers_emergency: category.triggers_emergency ?? false,
            is_active: true,
            sort_order: category.sort_order ?? db.categories.length + 1,
          };
          db.categories.push(created);
          audit(db, ctx, 'create_complaint_category', 'complaint_categories', created.id, 'Category created', undefined, created);
        }
      }),

    adminUpdateSla: (ruleId, patch) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can update SLA rules.');
        const rule = db.slaRules.find((r) => r.id === ruleId);
        if (!rule) throw new Error('SLA rule not found.');
        const before = { ...rule };
        Object.assign(rule, patch);
        if (rule.ack_minutes < 5) throw new Error('Acknowledgement window must be at least 5 minutes.');
        audit(db, ctx, 'update_sla_rule', 'sla_rules', ruleId, 'SLA configuration updated', before, rule);
      }),

    adminUpdateSettings: (key, value) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can update settings.');
        const before = db.settings[key];
        db.settings[key] = value;
        audit(db, ctx, 'update_setting', 'platform_settings', key, 'Platform configuration updated', before, value);
      }),

    adminApproveDealership: (dealershipId, approve) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can approve dealerships.');
        const d = db.dealerships.find((x) => x.id === dealershipId);
        if (!d) throw new Error('Dealership not found.');
        const before = d.status;
        d.status = approve ? 'active' : 'inactive';
        db.branches.filter((b) => b.dealership_id === d.id).forEach((b) => { if (b.status === 'pending_approval') b.status = approve ? 'active' : 'inactive'; });
        audit(db, ctx, approve ? 'approve_dealership' : 'reject_dealership', 'dealerships', dealershipId, approve ? 'Documents verified; dealership approved' : 'Registration rejected', { status: before }, { status: d.status });
      }),

    adminVerifyEmergencyContact: (id, verified) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can verify contacts.');
        const contact = db.emergencyContacts.find((c) => c.id === id);
        if (!contact) throw new Error('Contact not found.');
        contact.is_verified = verified;
        audit(db, ctx, 'verify_emergency_contact', 'emergency_contacts', id, verified ? 'Contact verified with manufacturer' : 'Verification revoked', { is_verified: !verified }, { is_verified: verified });
      }),

    adminAddEmergencyContact: (input) =>
      commit((db, ctx) => {
        if (ctx.role !== 'super_admin') throw new Error('Only a Super Administrator can add contacts.');
        if (!/^[0-9+][0-9\s-]{2,15}$/.test(input.phone)) throw new Error('Enter a valid phone number.');
        db.emergencyContacts.push({ id: uid('ec'), label: input.label.trim(), description: input.description.trim(), phone: input.phone.trim(), is_24x7: true, is_verified: false, sort_order: db.emergencyContacts.length + 1 });
      }),
  };
});

/**
 * In live mode every mutation additionally dispatches to Supabase through the
 * registered bridge (see src/lib/live-bridge.ts). The demo logic still runs
 * first so screens stay synchronous; the bridge then reconciles with the server.
 */
const LIVE_BRIDGED_ACTIONS: Array<keyof AppState> = [
  'updateProfile', 'addVehicle', 'updateVehicle', 'removeVehicle', 'verifyVehicle',
  'submitComplaint', 'saveDraft', 'transitionComplaint', 'escalateComplaint', 'submitResolution', 'addAttachment',
  'addInternalNote', 'createInspection', 'updateInspection', 'createDiagnosticReport', 'createEstimate', 'decideEstimate',
  'createWarrantyClaim', 'decideWarrantyClaim', 'createSparePartRequest', 'decideSparePart', 'sendMessage',
  'markConversationRead', 'markNotificationRead', 'markAllNotificationsRead', 'submitFeedback',
  'adminReassignComplaint', 'adminSetUserActive', 'adminUpsertModel', 'adminUpsertVariant', 'adminDeleteVariant',
  'adminUpsertCategory', 'adminUpdateSla', 'adminUpdateSettings', 'adminApproveDealership',
  'adminVerifyEmergencyContact', 'adminAddEmergencyContact',
];

{
  const initial = useAppStore.getState();
  for (const name of LIVE_BRIDGED_ACTIONS) {
    const original = initial[name] as unknown as (...args: unknown[]) => unknown;
    if (typeof original !== 'function') continue;
    const wrapped = (...args: unknown[]) => {
      const result = original(...args);
      if (useAppStore.getState().mode === 'live' && liveSyncFn) {
        try {
          liveSyncFn(String(name), args, result);
        } catch (err) {
          console.warn('[live] sync dispatch failed', err);
        }
      }
      return result;
    };
    useAppStore.setState({ [name]: wrapped } as unknown as Partial<AppState>);
  }
}

export type Role = 'customer' | 'dealership_owner' | 'manufacturer_owner' | 'super_admin';

export type OrgType = 'platform' | 'manufacturer' | 'dealership';

export type Priority = 'low' | 'medium' | 'high' | 'critical' | 'emergency';

export type ComplaintStatus =
  | 'draft'
  | 'submitted'
  | 'assigned_to_dealership'
  | 'acknowledged'
  | 'inspection_scheduled'
  | 'under_inspection'
  | 'in_progress'
  | 'awaiting_customer_response'
  | 'awaiting_spare_parts'
  | 'awaiting_warranty_approval'
  | 'escalated_to_manufacturer'
  | 'under_manufacturer_review'
  | 'manufacturer_approved'
  | 'returned_to_dealership'
  | 'repair_completed'
  | 'resolved_by_dealership'
  | 'resolved_by_manufacturer'
  | 'awaiting_customer_confirmation'
  | 'closed'
  | 'reopened'
  | 'cancelled';

export type ResponsibleParty = 'customer' | 'dealership' | 'manufacturer' | 'platform';
export type Frequency = 'once' | 'intermittent' | 'frequent' | 'always';
export type ComplaintSource = 'mobile_app' | 'web' | 'voice' | 'whatsapp' | 'call_centre';
export type Language = 'en' | 'ta' | 'hi';
export type ConversationScope = 'customer_dealership' | 'dealership_manufacturer' | 'customer_manufacturer';
export type AttachmentKind = 'image' | 'video' | 'audio' | 'document';
export type VehicleCondition = 'drivable' | 'limited' | 'not_drivable' | 'towed' | 'at_dealership';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  alt_phone?: string;
  avatar_url?: string;
  address_line?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  preferred_language: Language;
  preferred_contact_method: 'app' | 'phone' | 'sms' | 'whatsapp' | 'email';
  primary_role: Role;
  is_active: boolean;
  mfa_enrolled?: boolean;
  created_at: string;
}

export interface Manufacturer {
  id: string;
  name: string;
  slug: string;
  legal_name: string;
  status: 'active' | 'pending_approval' | 'inactive' | 'suspended';
  support_email: string;
  support_phone: string;
  website?: string;
  created_at: string;
}

export interface Dealership {
  id: string;
  manufacturer_id: string;
  name: string;
  legal_name: string;
  code: string;
  email: string;
  phone: string;
  status: 'active' | 'pending_approval' | 'inactive' | 'suspended';
  onboarded_at: string;
}

export interface Branch {
  id: string;
  dealership_id: string;
  name: string;
  code: string;
  address_line: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  phone: string;
  is_service_centre: boolean;
  is_sales_outlet?: boolean;
  status: 'active' | 'pending_approval' | 'inactive' | 'suspended';
  working_hours?: string;
}

export interface VehicleModel {
  id: string;
  manufacturer_id: string;
  name: string;
  slug: string;
  segment: string;
  body_type: string;
  is_active: boolean;
  sort_order: number;
}

export interface VehicleVariant {
  id: string;
  model_id: string;
  name: string;
  battery_capacity_kwh: number | null;
  range_km: number | null;
  specs_verified: boolean;
  is_active: boolean;
}

export interface VehicleDocument {
  id: string;
  vehicle_id: string;
  doc_type: 'rc' | 'invoice' | 'insurance' | 'vehicle_photo' | 'other';
  file_name: string;
  size_bytes: number;
  mime_type: string;
  created_at: string;
}

export interface Vehicle {
  id: string;
  owner_id: string;
  manufacturer_id: string;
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
  odometer_km: number;
  selling_dealership_id?: string;
  preferred_branch_id?: string;
  warranty_status: 'active' | 'expired' | 'extended' | 'unknown';
  warranty_expiry_date?: string;
  insurance_provider?: string;
  insurance_policy_number?: string;
  insurance_expiry_date?: string;
  previous_service_history?: string;
  verification_status: 'unverified' | 'pending' | 'verified' | 'rejected';
  is_primary: boolean;
  created_at: string;
  documents?: VehicleDocument[];
}

export interface ComplaintCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  default_priority: Priority;
  is_safety_critical: boolean;
  triggers_emergency: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface ComplaintAttachment {
  id: string;
  complaint_id: string;
  uploaded_by: string;
  kind: AttachmentKind;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds?: number;
  caption?: string;
  transcription?: string;
  is_internal: boolean;
  /** Demo mode stores a local preview; live mode stores a private storage path. */
  preview_url?: string;
  storage_path?: string;
  created_at: string;
}

export interface Complaint {
  id: string;
  complaint_number: string;
  customer_id: string;
  vehicle_id: string;
  category_id: string;
  title: string;
  description: string;
  incident_at?: string;
  frequency: Frequency;
  location_address?: string;
  location_city?: string;
  location_state?: string;
  location_consent: boolean;
  odometer_km?: number;
  battery_percentage?: number;
  estimated_range_km?: number;
  warning_messages: string[];
  charging_conditions?: string;
  vehicle_condition?: VehicleCondition;
  previous_occurrence: boolean;
  previous_repair_details?: string;
  preferred_service_date?: string;
  preferred_contact_method: 'app' | 'phone' | 'sms' | 'whatsapp' | 'email';
  priority: Priority;
  priority_overridden?: boolean;
  status: ComplaintStatus;
  responsible_party: ResponsibleParty;
  manufacturer_id: string;
  current_dealership_id?: string | null;
  current_branch_id?: string | null;
  assigned_technician_id?: string | null;
  source: ComplaintSource;
  language: Language;
  sla_ack_due_at?: string | null;
  sla_resolve_due_at?: string | null;
  sla_confirm_due_at?: string | null;
  first_acknowledged_at?: string | null;
  first_response_at?: string | null;
  resolved_at?: string | null;
  closed_at?: string | null;
  resolution_party?: ResponsibleParty | null;
  resolution_summary?: string | null;
  reopened_count: number;
  escalation_level: number;
  ai_summary?: string | null;
  ai_suggested_priority?: Priority | null;
  submitted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StatusHistory {
  id: string;
  complaint_id: string;
  from_status: ComplaintStatus | null;
  to_status: ComplaintStatus;
  changed_by: string | null;
  changed_by_role: Role;
  actor_org_type?: OrgType | null;
  remarks?: string;
  attachments?: Array<{ name: string; kind: string }>;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface ComplaintAssignment {
  id: string;
  complaint_id: string;
  target_type: 'dealership' | 'manufacturer' | 'platform' | 'technician';
  dealership_id?: string;
  branch_id?: string;
  manufacturer_id?: string;
  assigned_user_id?: string;
  assigned_by: string;
  reason?: string;
  is_active: boolean;
  created_at: string;
  ended_at?: string;
}

export interface Inspection {
  id: string;
  complaint_id: string;
  dealership_id: string;
  branch_id: string;
  technician_id?: string;
  technician_name?: string;
  scheduled_for: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'missed';
  odometer_km?: number;
  findings?: string;
  recommendations?: string;
  started_at?: string;
  completed_at?: string;
  created_by: string;
  created_at: string;
}

export interface DiagnosticReport {
  id: string;
  complaint_id: string;
  inspection_id?: string;
  uploaded_by: string;
  title: string;
  summary: string;
  findings: string[];
  file_name?: string;
  created_at: string;
}

export type EstimateLineItem = { description: string; type: 'part' | 'labour' | 'other'; quantity: number; unit_price: number };

export interface RepairEstimate {
  id: string;
  estimate_number: string;
  complaint_id: string;
  dealership_id: string;
  branch_id: string;
  submitted_by: string;
  line_items: EstimateLineItem[];
  parts_amount: number;
  labour_amount: number;
  tax_amount: number;
  total_amount: number;
  status: 'submitted' | 'approved' | 'rejected' | 'revised' | 'expired';
  is_warranty_covered: boolean;
  valid_until?: string;
  customer_remarks?: string;
  decided_at?: string;
  created_at: string;
}

export interface RepairRecord {
  id: string;
  complaint_id: string;
  dealership_id: string;
  branch_id: string;
  technician_name?: string;
  work_performed: string;
  parts_replaced?: string;
  started_at?: string;
  completed_at: string;
  is_warranty: boolean;
  road_test_done: boolean;
  next_service_due?: string;
  created_by: string;
  created_at: string;
}

export interface Escalation {
  id: string;
  escalation_number: string;
  complaint_id: string;
  from_dealership_id: string;
  from_branch_id?: string;
  to_manufacturer_id: string;
  diagnostic_report_id?: string;
  reason: string;
  requested_assistance: string;
  priority: Priority;
  status: 'open' | 'acknowledged' | 'approved' | 'rejected' | 'returned' | 'resolved' | 'withdrawn';
  requested_by: string;
  acknowledged_by?: string;
  acknowledged_at?: string;
  responded_by?: string;
  responded_at?: string;
  response_notes?: string;
  created_at: string;
}

export interface WarrantyClaim {
  id: string;
  claim_number: string;
  complaint_id: string;
  escalation_id?: string;
  vehicle_id: string;
  claim_type: 'battery_replacement' | 'motor_replacement' | 'component_replacement' | 'repair' | 'labour' | 'other';
  description: string;
  requested_by_dealership_id: string;
  requested_amount?: number;
  approved_amount?: number;
  status: 'pending' | 'info_requested' | 'approved' | 'rejected' | 'withdrawn';
  decision_by?: string;
  decision_reason?: string;
  decided_at?: string;
  created_at: string;
}

export interface SparePartRequest {
  id: string;
  request_number: string;
  complaint_id: string;
  escalation_id?: string;
  dealership_id: string;
  part_name: string;
  part_number?: string;
  quantity: number;
  estimated_cost?: number;
  status: 'requested' | 'approved' | 'rejected' | 'ordered' | 'dispatched' | 'delivered' | 'cancelled';
  rejection_reason?: string;
  approved_by?: string;
  approved_at?: string;
  required_by?: string;
  expected_delivery_date?: string;
  created_at: string;
}

export interface Appointment {
  id: string;
  complaint_id?: string;
  branch_id: string;
  customer_id: string;
  type: 'inspection' | 'repair' | 'pickup' | 'delivery' | 'follow_up';
  scheduled_for: string;
  status: 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  complaint_id: string;
  scope: ConversationScope;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  kind: 'text' | 'image' | 'audio' | 'document' | 'system';
  body: string;
  attachments?: Array<{ name: string; kind: string; preview_url?: string }>;
  read_by: string[];
  created_at: string;
}

export interface InternalNote {
  id: string;
  complaint_id: string;
  author_id: string;
  org_type: OrgType;
  body: string;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  complaint_id?: string;
  data?: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface Feedback {
  id: string;
  complaint_id: string;
  customer_id: string;
  rating: number;
  comments?: string;
  tags: string[];
  created_at: string;
}

export interface SlaRule {
  id: string;
  name: string;
  priority: Priority;
  ack_minutes: number;
  resolve_minutes: number;
  escalate_after_minutes: number;
  notify_super_admin_after_minutes: number;
  auto_close_after_days: number;
  is_active: boolean;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_name?: string;
  actor_role: Role | null;
  action: string;
  entity_type: string;
  entity_id: string;
  reason?: string;
  before_data?: unknown;
  after_data?: unknown;
  created_at: string;
}

export interface EmergencyContact {
  id: string;
  label: string;
  description: string;
  phone: string;
  is_24x7: boolean;
  is_verified: boolean;
  sort_order: number;
}

export interface StatusMeta {
  status: ComplaintStatus;
  label: string;
  description: string;
  customer_label: string;
  is_terminal: boolean;
  is_resolved: boolean;
  is_open: boolean;
  tone: 'slate' | 'blue' | 'cyan' | 'amber' | 'red' | 'emerald' | 'violet';
}

export interface TransitionRule {
  from: ComplaintStatus;
  to: ComplaintStatus;
  roles: Role[];
  requires_remarks: boolean;
  next_responsible?: ResponsibleParty;
}

export interface DemoDb {
  profiles: Profile[];
  manufacturers: Manufacturer[];
  dealerships: Dealership[];
  branches: Branch[];
  models: VehicleModel[];
  variants: VehicleVariant[];
  vehicles: Vehicle[];
  categories: ComplaintCategory[];
  complaints: Complaint[];
  attachments: ComplaintAttachment[];
  history: StatusHistory[];
  assignments: ComplaintAssignment[];
  inspections: Inspection[];
  diagnosticReports: DiagnosticReport[];
  estimates: RepairEstimate[];
  repairRecords: RepairRecord[];
  escalations: Escalation[];
  warrantyClaims: WarrantyClaim[];
  sparePartRequests: SparePartRequest[];
  appointments: Appointment[];
  conversations: Conversation[];
  messages: Message[];
  internalNotes: InternalNote[];
  notifications: Notification[];
  feedback: Feedback[];
  slaRules: SlaRule[];
  emergencyContacts: EmergencyContact[];
  auditLogs: AuditLog[];
  settings: Record<string, unknown>;
  counters: { complaint: Record<string, number>; estimate: number; escalation: number; claim: number; part: number };
}

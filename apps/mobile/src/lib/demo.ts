/**
 * Offline demo workspace for the mobile app.
 * Used automatically when Supabase credentials are not configured (placeholder .env),
 * so the installed dev build can sign in and exercise every screen without a backend.
 * Mirrors the shape of the live Supabase RPC responses used by the screens.
 */

export type DemoRole = 'customer' | 'dealership_owner' | 'manufacturer_owner' | 'super_admin';

export interface DemoAccount {
  uid: string;
  full_name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  preferred_language: 'en' | 'ta' | 'hi';
  role: DemoRole;
  org_name: string;
  subtitle: string;
  accent: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    uid: 'demo_cust_1', full_name: 'Arjun Kumar', email: 'arjun.kumar@example.com', phone: '9876543210',
    city: 'Coimbatore', state: 'Tamil Nadu', preferred_language: 'en', role: 'customer',
    org_name: 'EV Owner', subtitle: 'Nexon.ev · Tiago.ev · Coimbatore', accent: '#0D9488',
  },
  {
    uid: 'demo_dealer_cbe', full_name: 'Ramesh Selvam', email: 'ramesh@sreerenga.example', phone: '9443011001',
    city: 'Coimbatore', state: 'Tamil Nadu', preferred_language: 'en', role: 'dealership_owner',
    org_name: 'Sree Renga Motors — Tata EV, Coimbatore', subtitle: 'Dealership workspace · 4 open complaints', accent: '#0EA5E9',
  },
  {
    uid: 'demo_mfr_1', full_name: 'Neha Deshmukh', email: 'neha.deshmukh@tatamotors.example', phone: '9810011004',
    city: 'Mumbai', state: 'Maharashtra', preferred_language: 'en', role: 'manufacturer_owner',
    org_name: 'Tata Motors Electric Vehicles', subtitle: 'Manufacturer workspace · escalations & warranty', accent: '#6366F1',
  },
  {
    uid: 'demo_admin', full_name: 'Vikram Nair', email: 'vikram.nair@evcare360.example', phone: '9820011005',
    city: 'Pune', state: 'Maharashtra', preferred_language: 'en', role: 'super_admin',
    org_name: 'Tata EV Care Platform', subtitle: 'Platform governance · whole-network overview', accent: '#F59E0B',
  },
];

export const ROLE_TITLE: Record<DemoRole, string> = {
  customer: 'Customer',
  dealership_owner: 'Dealership',
  manufacturer_owner: 'Manufacturer',
  super_admin: 'Super Admin',
};

const nowMs = Date.now();
const iso = (msAgo: number) => new Date(nowMs - msAgo).toISOString();
const HOUR = 3600_000;
const DAY = 24 * HOUR;

interface DemoComplaint {
  id: string;
  complaint_number: string;
  customer_id: string;
  customer_name: string;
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
  created_at: string;
  updated_at: string;
  complaints_categories: { name: string };
}

interface DemoVehicle {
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
  vehicle_models: { name: string; slug: string };
  vehicle_variants: { name: string } | null;
}

export const DEMO_MODELS = [
  { id: 'm_nexon', name: 'Tata Nexon.ev', slug: 'nexon-ev' },
  { id: 'm_tiago', name: 'Tata Tiago.ev', slug: 'tiago-ev' },
  { id: 'm_tigor', name: 'Tata Tigor.ev', slug: 'tigor-ev' },
  { id: 'm_punch', name: 'Tata Punch.ev', slug: 'punch-ev' },
  { id: 'm_curvv', name: 'Tata Curvv.ev', slug: 'curvv-ev' },
  { id: 'm_harrier', name: 'Tata Harrier.ev', slug: 'harrier-ev' },
  { id: 'm_sierra', name: 'Tata Sierra.ev', slug: 'sierra-ev' },
];

export const DEMO_VARIANTS = [
  { id: 'vv_nexon_fearless', model_id: 'm_nexon', name: 'Fearless' },
  { id: 'vv_tiago_xz', model_id: 'm_tiago', name: 'XZ+ Tech Lux' },
  { id: 'vv_tigor_xz', model_id: 'm_tigor', name: 'XZ+' },
  { id: 'vv_punch_emp', model_id: 'm_punch', name: 'Empowered+' },
  { id: 'vv_curvv_emp', model_id: 'm_curvv', name: 'Empowered+' },
  { id: 'vv_harrier_emp', model_id: 'm_harrier', name: 'Empowered+' },
  { id: 'vv_sierra_xz', model_id: 'm_sierra', name: 'XZ+' },
];

export const DEMO_CATEGORIES = [
  { id: 'c_battery', name: 'Battery & Range', description: 'Charging capacity, degradation or unexpected range drop.', is_safety_critical: false, default_priority: 'medium' },
  { id: 'c_charging', name: 'Charging Failure', description: 'Vehicle will not charge on AC or DC chargers.', is_safety_critical: false, default_priority: 'high' },
  { id: 'c_overheat', name: 'Battery Overheating', description: 'High battery temperature warnings or thermal alerts.', is_safety_critical: true, default_priority: 'critical' },
  { id: 'c_motor', name: 'Motor & Drivetrain', description: 'Power loss, unusual noise or vibration from the motor.', is_safety_critical: true, default_priority: 'high' },
  { id: 'c_shutdown', name: 'Unexpected Shutdown', description: 'Vehicle stopped or refused to start while driving.', is_safety_critical: true, default_priority: 'critical' },
  { id: 'c_brakes', name: 'Brakes & Safety', description: 'Brake feel, ABS warnings or other safety systems.', is_safety_critical: true, default_priority: 'high' },
  { id: 'c_software', name: 'Software & Infotainment', description: 'Display, connectivity, OTA updates or app glitches.', is_safety_critical: false, default_priority: 'medium' },
  { id: 'c_cooling', name: 'Air Conditioning & Cooling', description: 'Cabin cooling, blower or compressor issues.', is_safety_critical: false, default_priority: 'low' },
  { id: 'c_other', name: 'Other', description: 'Anything else you want the service centre to inspect.', is_safety_critical: false, default_priority: 'low' },
];

export const DEMO_BRANCHES = [
  { id: 'b_cbe', name: 'Sree Renga Motors — Coimbatore', city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', phone: '0422 400 1122', dealership_id: 'd_cbe', dealerships: { name: 'Sree Renga Motors — Tata EV, Coimbatore' } },
  { id: 'b_tir', name: 'Sree Renga Motors — Tirupur', city: 'Tirupur', district: 'Tirupur', state: 'Tamil Nadu', phone: '0421 400 1133', dealership_id: 'd_cbe', dealerships: { name: 'Sree Renga Motors — Tata EV, Coimbatore' } },
  { id: 'b_chn', name: 'KUN Motors — Chennai', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', phone: '044 400 1144', dealership_id: 'd_chn', dealerships: { name: 'KUN Motors — Tata EV, Chennai' } },
  { id: 'b_blr', name: 'Prerana Motors — Bengaluru', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', phone: '080 400 1155', dealership_id: 'd_blr', dealerships: { name: 'Prerana Motors — Tata EV, Bengaluru' } },
];

const DEFAULT_VEHICLES: DemoVehicle[] = [
  {
    id: 'v_arjun_nexon', owner_id: 'demo_cust_1', model_id: 'm_nexon', variant_id: 'vv_nexon_fearless', registration_number: 'TN38AB1234',
    chassis_number: 'MAT625421PXXXXXX', odometer_km: 18420, colour: 'Pristine White', warranty_status: 'active', warranty_expiry_date: '2027-06-28',
    battery_capacity_kwh: 45, verification_status: 'verified', is_primary: true,
    vehicle_models: { name: 'Tata Nexon.ev', slug: 'nexon-ev' }, vehicle_variants: { name: 'Fearless' },
  },
  {
    id: 'v_arjun_tiago', owner_id: 'demo_cust_1', model_id: 'm_tiago', variant_id: 'vv_tiago_xz', registration_number: 'TN38CD5678',
    chassis_number: 'MAT624112PXXXXXX', odometer_km: 9320, colour: 'Daytona Grey', warranty_status: 'active', warranty_expiry_date: '2027-02-10',
    battery_capacity_kwh: 24, verification_status: 'verified', is_primary: false,
    vehicle_models: { name: 'Tata Tiago.ev', slug: 'tiago-ev' }, vehicle_variants: { name: 'XZ+ Tech Lux' },
  },
  {
    id: 'v_priya_punch', owner_id: 'demo_cust_2', model_id: 'm_punch', variant_id: 'vv_punch_emp', registration_number: 'TN01EF9012',
    chassis_number: 'MAT627113PXXXXXX', odometer_km: 11480, colour: 'Empowered Oxide', warranty_status: 'active', warranty_expiry_date: '2028-01-15',
    battery_capacity_kwh: 35, verification_status: 'verified', is_primary: true,
    vehicle_models: { name: 'Tata Punch.ev', slug: 'punch-ev' }, vehicle_variants: { name: 'Empowered+' },
  },
  {
    id: 'v_karthik_curvv', owner_id: 'demo_cust_3', model_id: 'm_curvv', variant_id: 'vv_curvv_emp', registration_number: 'KA03GH3456',
    chassis_number: 'MAT628114PXXXXXX', odometer_km: 6890, colour: 'Pristine White', warranty_status: 'active', warranty_expiry_date: '2028-03-04',
    battery_capacity_kwh: 45, verification_status: 'verified', is_primary: true,
    vehicle_models: { name: 'Tata Curvv.ev', slug: 'curvv-ev' }, vehicle_variants: { name: 'Empowered+' },
  },
];

const C = (id: string) => DEMO_CATEGORIES.find((x) => x.id === id)!.name;

const DEFAULT_COMPLAINTS: DemoComplaint[] = [
  {
    id: 'demo_cmp_1', complaint_number: 'EVC-2026-000051', customer_id: 'demo_cust_1', customer_name: 'Arjun Kumar', vehicle_id: 'v_arjun_nexon',
    category_id: 'c_overheat', title: 'Battery pack gets very hot after highway drive', description: 'Battery temperature warning appeared after a 90 km highway drive. Cabin temperature rose and the vehicle limited power until it cooled down.',
    priority: 'emergency', status: 'in_progress', responsible_party: 'dealership', current_branch_id: 'b_cbe', current_dealership_id: 'd_cbe',
    sla_ack_due_at: iso(3 * HOUR - 4 * HOUR), sla_resolve_due_at: iso(-22 * HOUR), first_acknowledged_at: iso(3 * HOUR), resolution_summary: null,
    created_at: iso(4 * HOUR), updated_at: iso(35 * 60_000), complaints_categories: { name: C('c_overheat') },
  },
  {
    id: 'demo_cmp_2', complaint_number: 'EVC-2026-000027', customer_id: 'demo_cust_1', customer_name: 'Arjun Kumar', vehicle_id: 'v_arjun_nexon',
    category_id: 'c_motor', title: 'Whistling noise and power loss from motor', description: 'Whistling sound from the motor area above 60 km/h with noticeable power loss while climbing slopes.',
    priority: 'high', status: 'awaiting_spare_parts', responsible_party: 'dealership', current_branch_id: 'b_cbe', current_dealership_id: 'd_cbe',
    sla_ack_due_at: iso(2 * DAY), sla_resolve_due_at: iso(-3 * DAY), first_acknowledged_at: iso(26 * HOUR), resolution_summary: null,
    created_at: iso(2 * DAY + 2 * HOUR), updated_at: iso(5 * HOUR), complaints_categories: { name: C('c_motor') },
  },
  {
    id: 'demo_cmp_3', complaint_number: 'EVC-2026-000038', customer_id: 'demo_cust_1', customer_name: 'Arjun Kumar', vehicle_id: 'v_arjun_tiago',
    category_id: 'c_software', title: 'Charging port is loose and damaged', description: 'The charging connector feels loose and sometimes does not lock during AC charging. Infotainment shows a charging fault.',
    priority: 'high', status: 'awaiting_customer_response', responsible_party: 'dealership', current_branch_id: 'b_cbe', current_dealership_id: 'd_cbe',
    sla_ack_due_at: iso(4 * DAY), sla_resolve_due_at: iso(-1 * DAY), first_acknowledged_at: iso(4 * DAY - 2 * HOUR), resolution_summary: null,
    created_at: iso(4 * DAY), updated_at: iso(2 * HOUR), complaints_categories: { name: C('c_software') },
  },
  {
    id: 'demo_cmp_4', complaint_number: 'EVC-2026-000015', customer_id: 'demo_cust_1', customer_name: 'Arjun Kumar', vehicle_id: 'v_arjun_tiago',
    category_id: 'c_charging', title: 'DC fast charging much slower than before', description: 'Earlier the car charged at 50 kW on DC fast chargers, now it is limited to around 18 kW.',
    priority: 'medium', status: 'resolved_by_dealership', responsible_party: 'dealership', current_branch_id: 'b_cbe', current_dealership_id: 'd_cbe',
    sla_ack_due_at: iso(10 * DAY), sla_resolve_due_at: iso(7 * DAY), first_acknowledged_at: iso(10 * DAY - 90 * 60_000),
    resolution_summary: 'Battery management software updated to the latest calibration; DC charging restored to 48 kW on the 50 kW charger.',
    created_at: iso(10 * DAY), updated_at: iso(20 * HOUR), complaints_categories: { name: C('c_charging') },
  },
  {
    id: 'demo_cmp_5', complaint_number: 'EVC-2026-000006', customer_id: 'demo_cust_1', customer_name: 'Arjun Kumar', vehicle_id: 'v_arjun_nexon',
    category_id: 'c_battery', title: 'Battery capacity dropped noticeably in 8 months', description: 'Usable range has reduced from around 380 km to about 300 km on a full charge.',
    priority: 'high', status: 'under_manufacturer_review', responsible_party: 'manufacturer', current_branch_id: 'b_cbe', current_dealership_id: 'd_cbe',
    sla_ack_due_at: iso(8 * DAY), sla_resolve_due_at: iso(2 * DAY), first_acknowledged_at: iso(8 * DAY - HOUR),
    resolution_summary: null, created_at: iso(8 * DAY), updated_at: iso(16 * HOUR), complaints_categories: { name: C('c_battery') },
  },
  {
    id: 'demo_cmp_6', complaint_number: 'EVC-2026-000058', customer_id: 'demo_cust_1', customer_name: 'Arjun Kumar', vehicle_id: 'v_arjun_nexon',
    category_id: 'c_cooling', title: 'Air conditioning not cooling at low speed', description: 'AC works on the highway but stops cooling in slow traffic.',
    priority: 'medium', status: 'assigned_to_dealership', responsible_party: 'dealership', current_branch_id: 'b_cbe', current_dealership_id: 'd_cbe',
    sla_ack_due_at: iso(-2 * HOUR), sla_resolve_due_at: iso(-1 * DAY), first_acknowledged_at: null, resolution_summary: null,
    created_at: iso(3 * HOUR), updated_at: iso(3 * HOUR), complaints_categories: { name: C('c_cooling') },
  },
  {
    id: 'demo_cmp_7', complaint_number: 'EVC-2026-000071', customer_id: 'demo_cust_2', customer_name: 'Priya Raghavan', vehicle_id: 'v_priya_punch',
    category_id: 'c_shutdown', title: 'Vehicle shut down suddenly while driving', description: 'The vehicle switched off at a signal and would not restart for ten minutes.',
    priority: 'emergency', status: 'escalated_to_manufacturer', responsible_party: 'manufacturer', current_branch_id: 'b_chn', current_dealership_id: 'd_chn',
    sla_ack_due_at: iso(-1 * HOUR), sla_resolve_due_at: iso(-10 * HOUR), first_acknowledged_at: iso(6 * HOUR),
    resolution_summary: null, created_at: iso(9 * HOUR), updated_at: iso(50 * 60_000), complaints_categories: { name: C('c_shutdown') },
  },
  {
    id: 'demo_cmp_8', complaint_number: 'EVC-2026-000072', customer_id: 'demo_cust_3', customer_name: 'Karthik Subramanian', vehicle_id: 'v_karthik_curvv',
    category_id: 'c_software', title: 'OTA update stuck at 42% for two days', description: 'The scheduled software update has been stuck at 42% and the infotainment keeps restarting.',
    priority: 'medium', status: 'in_progress', responsible_party: 'dealership', current_branch_id: 'b_blr', current_dealership_id: 'd_blr',
    sla_ack_due_at: iso(-40 * 60_000), sla_resolve_due_at: iso(-2 * DAY), first_acknowledged_at: iso(5 * HOUR),
    resolution_summary: null, created_at: iso(12 * HOUR), updated_at: iso(90 * 60_000), complaints_categories: { name: C('c_software') },
  },
  {
    id: 'demo_cmp_9', complaint_number: 'EVC-2026-000039', customer_id: 'demo_cust_3', customer_name: 'Karthik Subramanian', vehicle_id: 'v_karthik_curvv',
    category_id: 'c_brakes', title: 'Regenerative braking feels inconsistent', description: 'Regen braking strength drops without warning when the battery is above 80%.',
    priority: 'high', status: 'acknowledged', responsible_party: 'dealership', current_branch_id: 'b_blr', current_dealership_id: 'd_blr',
    sla_ack_due_at: iso(3 * DAY), sla_resolve_due_at: iso(-1 * DAY), first_acknowledged_at: iso(2 * DAY),
    resolution_summary: null, created_at: iso(3 * DAY), updated_at: iso(2 * DAY), complaints_categories: { name: C('c_brakes') },
  },
  {
    id: 'demo_cmp_10', complaint_number: 'EVC-2026-000040', customer_id: 'demo_cust_2', customer_name: 'Priya Raghavan', vehicle_id: 'v_priya_punch',
    category_id: 'c_battery', title: 'Battery percentage drops quickly after 50%', description: 'State of charge falls from 50% to 20% within a few kilometres.',
    priority: 'high', status: 'closed', responsible_party: 'dealership', current_branch_id: 'b_chn', current_dealership_id: 'd_chn',
    sla_ack_due_at: iso(20 * DAY), sla_resolve_due_at: iso(17 * DAY), first_acknowledged_at: iso(20 * DAY - 2 * HOUR),
    resolution_summary: 'Battery cells balanced and BMS recalibrated. Customer confirmed the range is back to normal.',
    created_at: iso(20 * DAY), updated_at: iso(12 * DAY), complaints_categories: { name: C('c_battery') },
  },
];

const vehicles: DemoVehicle[] = [...DEFAULT_VEHICLES];
const complaints: DemoComplaint[] = [...DEFAULT_COMPLAINTS];

const timeline: Record<string, Array<{ id: string; complaint_id: string; to_status: string; remarks?: string; created_at: string; changed_by_role?: string }>> = {};
const messages: Record<string, Array<{ id: string; sender_id: string; body: string; kind: string; created_at: string; read_by: Record<string, string> }>> = {};
const notifications: Record<string, Array<{ id: string; user_id: string; kind: string; title: string; body: string; complaint_id?: string; is_read: boolean; created_at: string }>> = {};

function ensureTimeline(id: string) {
  if (timeline[id]) return timeline[id];
  const c = complaints.find((x) => x.id === id);
  if (!c) return [];
  const rows: Array<{ id: string; complaint_id: string; to_status: string; remarks?: string; created_at: string; changed_by_role?: string }> = [
    { id: `${id}_t0`, complaint_id: id, to_status: 'submitted', remarks: 'Complaint submitted from the mobile app', created_at: c.created_at, changed_by_role: 'customer' },
  ];
  if (c.first_acknowledged_at) rows.push({ id: `${id}_t1`, complaint_id: id, to_status: 'acknowledged', remarks: 'Service advisor acknowledged the complaint and will call before inspection.', created_at: c.first_acknowledged_at, changed_by_role: 'dealership_owner' });
  const terminal = new Set(['submitted', 'assigned_to_dealership', 'acknowledged']);
  if (!terminal.has(c.status)) {
    const remarks: Record<string, string> = {
      in_progress: 'Inspection completed. Technician is working on the vehicle.',
      awaiting_spare_parts: 'Part request raised with the manufacturer; waiting for allocation.',
      awaiting_customer_response: 'Inspection completed and repair estimate shared for your approval.',
      resolved_by_dealership: c.resolution_summary ?? 'Issue resolved by the dealership. Please confirm.',
      under_manufacturer_review: 'Escalated to the manufacturer for technical review.',
      escalated_to_manufacturer: 'Escalated to the manufacturer as an urgent safety case.',
      closed: c.resolution_summary ?? 'Complaint closed after customer confirmation.',
    };
    rows.push({ id: `${id}_t2`, complaint_id: id, to_status: c.status, remarks: remarks[c.status] ?? 'Status updated by the service centre.', created_at: c.updated_at, changed_by_role: c.status === 'under_manufacturer_review' || c.status === 'escalated_to_manufacturer' ? 'manufacturer_owner' : 'dealership_owner' });
  }
  rows.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  timeline[id] = rows;
  return rows;
}

function ensureMessages(complaintId: string) {
  if (!messages[complaintId]) {
    if (complaintId === 'demo_cmp_1') {
      messages[complaintId] = [
        { id: 'demo_msg_1', sender_id: 'demo_dealer_cbe', body: 'Good morning Mr. Kumar, we have received the battery overheating complaint and kept a service slot today at 2 PM.', kind: 'text', created_at: iso(3 * HOUR + 20 * 60_000), read_by: { demo_dealer_cbe: iso(3 * HOUR) } },
        { id: 'demo_msg_2', sender_id: 'demo_cust_1', body: 'Thank you. I will bring the car by 2 PM. Please check the cooling circuit as well.', kind: 'text', created_at: iso(3 * HOUR + 5 * 60_000), read_by: { demo_cust_1: iso(3 * HOUR) } },
        { id: 'demo_msg_3', sender_id: 'demo_dealer_cbe', body: 'Noted. Technician is inspecting the vehicle now and we will share an update shortly.', kind: 'text', created_at: iso(35 * 60_000), read_by: { demo_dealer_cbe: iso(35 * 60_000) } },
      ];
    } else {
      messages[complaintId] = [];
    }
  }
  return messages[complaintId];
}

function ensureNotifications(uid: string) {
  if (!notifications[uid]) {
    const map: Record<string, Array<{ kind: string; title: string; body: string; complaint_id?: string; is_read: boolean; msAgo: number }>> = {
      demo_cust_1: [
        { kind: 'status_changed', title: 'Complaint EVC-2026-000051 updated', body: 'Status: Work in progress — technician is inspecting the vehicle.', complaint_id: 'demo_cmp_1', is_read: false, msAgo: 35 * 60_000 },
        { kind: 'message', title: 'New message from Sree Renga Motors', body: 'Noted. Technician is inspecting the vehicle now and we will share an update shortly.', complaint_id: 'demo_cmp_1', is_read: false, msAgo: 35 * 60_000 },
        { kind: 'complaint_resolved', title: 'Complaint EVC-2026-000015 resolved', body: 'Please confirm the resolution or reopen the complaint if the issue persists.', complaint_id: 'demo_cmp_4', is_read: true, msAgo: 20 * HOUR },
        { kind: 'repair_estimate', title: 'Repair estimate awaiting your approval', body: 'Review the estimate and approve or reject it from the complaint screen.', complaint_id: 'demo_cmp_3', is_read: false, msAgo: 2 * HOUR },
      ],
      demo_dealer_cbe: [
        { kind: 'complaint_submitted', title: 'New complaint EVC-2026-000058', body: 'Air conditioning not cooling at low speed', complaint_id: 'demo_cmp_6', is_read: false, msAgo: 3 * HOUR },
        { kind: 'manufacturer_escalation', title: 'Escalation on EVC-2026-000051', body: 'Battery pack gets very hot after highway drive', complaint_id: 'demo_cmp_1', is_read: false, msAgo: 2 * HOUR },
        { kind: 'complaint_submitted', title: 'New complaint EVC-2026-000027', body: 'Whistling noise and power loss from motor', complaint_id: 'demo_cmp_2', is_read: true, msAgo: 2 * DAY },
      ],
      demo_mfr_1: [
        { kind: 'manufacturer_escalation', title: 'Escalated complaint EVC-2026-000071', body: 'Vehicle shut down suddenly while driving — currently Escalated to Manufacturer', complaint_id: 'demo_cmp_7', is_read: false, msAgo: 1 * HOUR },
        { kind: 'manufacturer_escalation', title: 'Escalated complaint EVC-2026-000006', body: 'Battery capacity dropped noticeably in 8 months — under review', complaint_id: 'demo_cmp_5', is_read: true, msAgo: 16 * HOUR },
      ],
      demo_admin: [
        { kind: 'manufacturer_escalation', title: 'Escalated complaint EVC-2026-000071', body: 'Vehicle shut down suddenly while driving — currently Escalated to Manufacturer', complaint_id: 'demo_cmp_7', is_read: false, msAgo: 1 * HOUR },
        { kind: 'sla_breach', title: 'SLA breach: unacknowledged critical complaints', body: 'Two complaints are past their acknowledgement deadline.', complaint_id: 'demo_cmp_6', is_read: false, msAgo: 8 * 60_000 },
        { kind: 'manufacturer_escalation', title: 'Escalated complaint EVC-2026-000006', body: 'Battery capacity dropped noticeably in 8 months — under manufacturer review', complaint_id: 'demo_cmp_5', is_read: true, msAgo: 16 * HOUR },
      ],
    };
    notifications[uid] = (map[uid] ?? []).map((n, i) => ({ id: `${uid}_n${i}`, user_id: uid, kind: n.kind, title: n.title, body: n.body, complaint_id: n.complaint_id, is_read: n.is_read, created_at: iso(n.msAgo) }));
  }
  return notifications[uid];
}

let seq = 80;

export function demoAccount(uid: string | null): DemoAccount | null {
  return DEMO_ACCOUNTS.find((a) => a.uid === uid) ?? null;
}

export function demoContext(uid: string | null) {
  const account = demoAccount(uid);
  if (!account) return null;
  return {
    role: account.role,
    profile: {
      id: account.uid, full_name: account.full_name, email: account.email, phone: account.phone,
      city: account.city, state: account.state, preferred_language: account.preferred_language,
      primary_role: account.role, is_active: true,
    },
    organization: { id: `org_${account.role}`, name: account.org_name },
    membership: { role: account.role, status: 'active' },
    pending_membership: null,
  };
}

function scopedComplaints(uid: string | null) {
  const account = demoAccount(uid);
  if (!account) return [];
  if (account.role === 'customer') return complaints.filter((c) => c.customer_id === account.uid);
  if (account.role === 'dealership_owner') return complaints.filter((c) => c.current_dealership_id === 'd_cbe' || c.current_branch_id === 'b_tir');
  return complaints;
}

export function demoListComplaints(uid: string | null) {
  return [...scopedComplaints(uid)].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()).map((c) => ({ ...c, complaints_categories: { ...c.complaints_categories } }));
}

export function demoGetComplaint(uid: string | null, id: string | undefined) {
  if (!id) return null;
  const found = scopedComplaints(uid).find((c) => c.id === id);
  return found ? { ...found } : null;
}

export function demoListVehicles(uid: string | null) {
  const account = demoAccount(uid);
  if (!account) return [];
  if (account.role === 'customer') {
    return vehicles.filter((v) => v.owner_id === account.uid).sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
  }
  return vehicles;
}

export function demoProfile(uid: string | null) {
  const account = demoAccount(uid);
  if (!account) return null;
  return { id: account.uid, full_name: account.full_name, email: account.email, phone: account.phone, city: account.city, state: account.state, preferred_language: account.preferred_language, primary_role: account.role, is_active: true };
}

export function demoGetTimeline(uid: string | null, id: string | undefined) {
  if (!id || !demoGetComplaint(uid, id)) return [];
  return [...ensureTimeline(id)].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function demoGetMessages(uid: string | null, complaintId: string | undefined, scope: string) {
  if (!complaintId || !demoGetComplaint(uid, complaintId)) return { conversationId: null as string | null, messages: [] as Array<Record<string, unknown>> };
  const list = ensureMessages(complaintId);
  return { conversationId: `demo_conv_${complaintId}_${scope}`, messages: list.map((m) => ({ ...m })) as unknown as Array<Record<string, unknown>> };
}

export function demoSendMessage(uid: string | null, complaintId: string, scope: string, body: string) {
  const account = demoAccount(uid);
  if (!account) throw new Error('Not signed in');
  const list = ensureMessages(complaintId);
  list.push({ id: `demo_msg_${Date.now()}`, sender_id: account.uid, body, kind: 'text', created_at: new Date().toISOString(), read_by: { [account.uid]: new Date().toISOString() } });
  const c = complaints.find((x) => x.id === complaintId);
  if (c) c.updated_at = new Date().toISOString();
  return true;
}

export function demoGetNotifications(uid: string | null) {
  if (!uid || !demoAccount(uid)) return [];
  return [...ensureNotifications(uid)].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function demoSubmitComplaint(
  uid: string | null,
  payload: { vehicle_id: string; category_id: string; title: string; description: string; priority: string; branch_id?: string; odometer_km?: number },
) {
  const account = demoAccount(uid);
  if (!account) throw new Error('Not signed in');
  const vehicle = vehicles.find((v) => v.id === payload.vehicle_id) ?? vehicles[0];
  const branch = DEMO_BRANCHES.find((b) => b.id === payload.branch_id) ?? DEMO_BRANCHES[0];
  const category = DEMO_CATEGORIES.find((c) => c.id === payload.category_id) ?? DEMO_CATEGORIES[DEMO_CATEGORIES.length - 1];
  const now = new Date();
  const nowIso = now.toISOString();
  const priority = (payload.priority as DemoComplaint['priority']) ?? 'medium';
  const ackMinutes = priority === 'emergency' ? 15 : priority === 'critical' || priority === 'high' ? 60 : 240;
  const resolveMinutes = priority === 'emergency' ? 360 : priority === 'critical' || priority === 'high' ? 2880 : 5760;
  const complaint: DemoComplaint = {
    id: `demo_cmp_${++seq}`,
    complaint_number: `EVC-2026-${String(++seq + 70).padStart(6, '0')}`,
    customer_id: account.uid,
    customer_name: account.full_name,
    vehicle_id: vehicle.id,
    category_id: category.id,
    title: payload.title,
    description: payload.description,
    priority,
    status: 'submitted',
    responsible_party: 'dealership',
    current_branch_id: branch.id,
    current_dealership_id: branch.dealership_id,
    sla_ack_due_at: new Date(now.getTime() + ackMinutes * 60_000).toISOString(),
    sla_resolve_due_at: new Date(now.getTime() + resolveMinutes * 60_000).toISOString(),
    first_acknowledged_at: null,
    resolution_summary: null,
    created_at: nowIso,
    updated_at: nowIso,
    complaints_categories: { name: category.name },
  };
  complaints.unshift(complaint);
  timeline[complaint.id] = [{ id: `${complaint.id}_t0`, complaint_id: complaint.id, to_status: 'submitted', remarks: 'Complaint submitted from the mobile app', created_at: nowIso, changed_by_role: 'customer' }];
  messages[complaint.id] = [];
  return { ...complaint };
}

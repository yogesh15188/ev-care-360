import type {
  ComplaintCategory,
  ComplaintStatus,
  EmergencyContact,
  Priority,
  Role,
  SlaRule,
  StatusMeta,
  TransitionRule,
  VehicleModel,
  VehicleVariant,
} from './types';

export const PRIORITY_META: Record<Priority, { label: string; description: string; tone: string; dot: string; ring: string }> = {
  low: { label: 'Low', description: 'Cosmetic or convenience issue, no urgency', tone: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20', dot: 'bg-slate-400', ring: 'ring-slate-400/30' },
  medium: { label: 'Medium', description: 'Functional issue affecting comfort or convenience', tone: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20', dot: 'bg-sky-500', ring: 'ring-sky-500/30' },
  high: { label: 'High', description: 'Significant impact on usability or safety concern', tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25', dot: 'bg-amber-500', ring: 'ring-amber-500/30' },
  critical: { label: 'Critical', description: 'Vehicle unusable or potential safety risk', tone: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25', dot: 'bg-red-500', ring: 'ring-red-500/30' },
  emergency: { label: 'Emergency', description: 'Immediate danger — smoke, fire, brake failure, shutdown', tone: 'bg-red-600 text-white border-red-600', dot: 'bg-red-500', ring: 'ring-red-500/40' },
};

export const PRIORITY_ORDER: Priority[] = ['low', 'medium', 'high', 'critical', 'emergency'];

export const STATUS_META: Record<ComplaintStatus, StatusMeta> = {
  draft: { status: 'draft', label: 'Draft', description: 'Saved but not submitted', customer_label: 'Draft', is_terminal: false, is_resolved: false, is_open: false, tone: 'slate' },
  submitted: { status: 'submitted', label: 'Submitted', description: 'Waiting for assignment to a dealership', customer_label: 'Submitted', is_terminal: false, is_resolved: false, is_open: true, tone: 'blue' },
  assigned_to_dealership: { status: 'assigned_to_dealership', label: 'Assigned to Dealership', description: 'Routed to the selected service centre', customer_label: 'Assigned to service centre', is_terminal: false, is_resolved: false, is_open: true, tone: 'blue' },
  acknowledged: { status: 'acknowledged', label: 'Acknowledged', description: 'Dealership has accepted ownership', customer_label: 'Acknowledged by service centre', is_terminal: false, is_resolved: false, is_open: true, tone: 'cyan' },
  inspection_scheduled: { status: 'inspection_scheduled', label: 'Inspection Scheduled', description: 'Inspection appointment booked', customer_label: 'Inspection scheduled', is_terminal: false, is_resolved: false, is_open: true, tone: 'cyan' },
  under_inspection: { status: 'under_inspection', label: 'Under Inspection', description: 'Technician is diagnosing the vehicle', customer_label: 'Vehicle under inspection', is_terminal: false, is_resolved: false, is_open: true, tone: 'cyan' },
  in_progress: { status: 'in_progress', label: 'In Progress', description: 'Repair or diagnostic work in progress', customer_label: 'Work in progress', is_terminal: false, is_resolved: false, is_open: true, tone: 'blue' },
  awaiting_customer_response: { status: 'awaiting_customer_response', label: 'Awaiting Customer Response', description: 'Dealership needs information or approval', customer_label: 'Action needed from you', is_terminal: false, is_resolved: false, is_open: true, tone: 'amber' },
  awaiting_spare_parts: { status: 'awaiting_spare_parts', label: 'Awaiting Spare Parts', description: 'Waiting for a part to arrive', customer_label: 'Awaiting spare part', is_terminal: false, is_resolved: false, is_open: true, tone: 'amber' },
  awaiting_warranty_approval: { status: 'awaiting_warranty_approval', label: 'Awaiting Warranty Approval', description: 'Warranty claim awaiting manufacturer decision', customer_label: 'Warranty approval in progress', is_terminal: false, is_resolved: false, is_open: true, tone: 'amber' },
  escalated_to_manufacturer: { status: 'escalated_to_manufacturer', label: 'Escalated to Manufacturer', description: 'Forwarded for technical or warranty support', customer_label: 'Escalated to manufacturer', is_terminal: false, is_resolved: false, is_open: true, tone: 'violet' },
  under_manufacturer_review: { status: 'under_manufacturer_review', label: 'Under Manufacturer Review', description: 'Manufacturer engineering team reviewing the case', customer_label: 'Under manufacturer review', is_terminal: false, is_resolved: false, is_open: true, tone: 'violet' },
  manufacturer_approved: { status: 'manufacturer_approved', label: 'Manufacturer Approved', description: 'Manufacturer approved the requested action', customer_label: 'Approved by manufacturer', is_terminal: false, is_resolved: false, is_open: true, tone: 'violet' },
  returned_to_dealership: { status: 'returned_to_dealership', label: 'Returned to Dealership', description: 'Manufacturer returned the case with instructions', customer_label: 'Returned to service centre', is_terminal: false, is_resolved: false, is_open: true, tone: 'blue' },
  repair_completed: { status: 'repair_completed', label: 'Repair Completed', description: 'Repair work finished, resolution being prepared', customer_label: 'Repair completed', is_terminal: false, is_resolved: false, is_open: true, tone: 'cyan' },
  resolved_by_dealership: { status: 'resolved_by_dealership', label: 'Resolved by Dealership', description: 'Dealership submitted the resolution report', customer_label: 'Resolved — awaiting your confirmation', is_terminal: false, is_resolved: true, is_open: true, tone: 'emerald' },
  resolved_by_manufacturer: { status: 'resolved_by_manufacturer', label: 'Resolved by Manufacturer', description: 'Manufacturer resolved the complaint directly', customer_label: 'Resolved by manufacturer — awaiting your confirmation', is_terminal: false, is_resolved: true, is_open: true, tone: 'emerald' },
  awaiting_customer_confirmation: { status: 'awaiting_customer_confirmation', label: 'Awaiting Customer Confirmation', description: 'Customer requested time to verify the fix', customer_label: 'Awaiting your confirmation', is_terminal: false, is_resolved: true, is_open: true, tone: 'emerald' },
  closed: { status: 'closed', label: 'Closed', description: 'Customer confirmed resolution or auto-closed', customer_label: 'Closed', is_terminal: true, is_resolved: true, is_open: false, tone: 'emerald' },
  reopened: { status: 'reopened', label: 'Reopened', description: 'Customer reopened the complaint with a reason', customer_label: 'Reopened', is_terminal: false, is_resolved: false, is_open: true, tone: 'red' },
  cancelled: { status: 'cancelled', label: 'Cancelled', description: 'Complaint withdrawn or cancelled', customer_label: 'Cancelled', is_terminal: true, is_resolved: false, is_open: false, tone: 'slate' },
};

export const ALL_STATUSES = Object.keys(STATUS_META) as ComplaintStatus[];

export const ROLE_LABELS: Record<Role, string> = {
  customer: 'Customer',
  dealership_owner: 'Dealership Owner',
  manufacturer_owner: 'Manufacturer',
  super_admin: 'Super Admin',
};

const C: Role[] = ['customer'];
const D: Role[] = ['dealership_owner'];
const M: Role[] = ['manufacturer_owner'];
const S: Role[] = ['super_admin'];
const DS: Role[] = ['dealership_owner', 'super_admin'];
const MS: Role[] = ['manufacturer_owner', 'super_admin'];
const CS: Role[] = ['customer', 'super_admin'];
const DMS: Role[] = ['dealership_owner', 'manufacturer_owner', 'super_admin'];
const CD: Role[] = ['customer', 'dealership_owner'];
const CDM: Role[] = ['customer', 'dealership_owner', 'manufacturer_owner'];

const t = (
  from: ComplaintStatus,
  to: ComplaintStatus,
  roles: Role[],
  requires_remarks = false,
  next_responsible?: TransitionRule['next_responsible'],
): TransitionRule => ({ from, to, roles, requires_remarks, next_responsible });

/** Mirrors public.complaint_status_transitions in the database. */
export const TRANSITIONS: TransitionRule[] = [
  t('draft', 'submitted', C, false, 'dealership'),
  t('draft', 'cancelled', CS),
  t('submitted', 'assigned_to_dealership', CS, false, 'dealership'),
  t('submitted', 'cancelled', CS, true),
  t('assigned_to_dealership', 'acknowledged', DS, false, 'dealership'),
  t('assigned_to_dealership', 'cancelled', CS, true),
  t('acknowledged', 'inspection_scheduled', DS, false, 'dealership'),
  t('acknowledged', 'in_progress', DS, false, 'dealership'),
  t('acknowledged', 'awaiting_customer_response', DMS, true, 'customer'),
  t('acknowledged', 'escalated_to_manufacturer', DS, true, 'manufacturer'),
  t('acknowledged', 'resolved_by_dealership', DS, true, 'customer'),
  t('acknowledged', 'cancelled', CS, true),
  t('inspection_scheduled', 'under_inspection', DS, false, 'dealership'),
  t('inspection_scheduled', 'in_progress', DS, false, 'dealership'),
  t('inspection_scheduled', 'awaiting_customer_response', DS, true, 'customer'),
  t('inspection_scheduled', 'escalated_to_manufacturer', DS, true, 'manufacturer'),
  t('inspection_scheduled', 'cancelled', CS, true),
  t('under_inspection', 'in_progress', DS, false, 'dealership'),
  t('under_inspection', 'awaiting_spare_parts', DS, true, 'dealership'),
  t('under_inspection', 'awaiting_warranty_approval', DS, true, 'manufacturer'),
  t('under_inspection', 'awaiting_customer_response', DS, true, 'customer'),
  t('under_inspection', 'escalated_to_manufacturer', DS, true, 'manufacturer'),
  t('in_progress', 'awaiting_spare_parts', DMS, true, 'dealership'),
  t('in_progress', 'awaiting_warranty_approval', DMS, true, 'manufacturer'),
  t('in_progress', 'awaiting_customer_response', DMS, true, 'customer'),
  t('in_progress', 'repair_completed', DMS, true, 'dealership'),
  t('in_progress', 'escalated_to_manufacturer', DS, true, 'manufacturer'),
  t('in_progress', 'resolved_by_dealership', DS, true, 'customer'),
  t('awaiting_customer_response', 'in_progress', CDM, true, 'dealership'),
  t('awaiting_customer_response', 'awaiting_spare_parts', DS, true, 'dealership'),
  t('awaiting_customer_response', 'escalated_to_manufacturer', DS, true, 'manufacturer'),
  t('awaiting_customer_response', 'cancelled', CS, true),
  t('awaiting_spare_parts', 'in_progress', DS, true, 'dealership'),
  t('awaiting_spare_parts', 'repair_completed', DS, true, 'dealership'),
  t('awaiting_spare_parts', 'awaiting_warranty_approval', DS, true, 'manufacturer'),
  t('awaiting_spare_parts', 'escalated_to_manufacturer', DS, true, 'manufacturer'),
  t('awaiting_warranty_approval', 'under_manufacturer_review', MS, true, 'manufacturer'),
  t('awaiting_warranty_approval', 'escalated_to_manufacturer', DMS, true, 'manufacturer'),
  t('awaiting_warranty_approval', 'in_progress', MS, true, 'dealership'),
  t('awaiting_warranty_approval', 'manufacturer_approved', MS, true, 'dealership'),
  t('awaiting_warranty_approval', 'returned_to_dealership', MS, true, 'dealership'),
  t('escalated_to_manufacturer', 'under_manufacturer_review', MS, false, 'manufacturer'),
  t('escalated_to_manufacturer', 'returned_to_dealership', MS, true, 'dealership'),
  t('escalated_to_manufacturer', 'resolved_by_manufacturer', MS, true, 'customer'),
  t('escalated_to_manufacturer', 'manufacturer_approved', MS, true, 'dealership'),
  t('escalated_to_manufacturer', 'cancelled', S, true),
  t('under_manufacturer_review', 'manufacturer_approved', MS, true, 'dealership'),
  t('under_manufacturer_review', 'returned_to_dealership', MS, true, 'dealership'),
  t('under_manufacturer_review', 'resolved_by_manufacturer', MS, true, 'customer'),
  t('manufacturer_approved', 'returned_to_dealership', MS, false, 'dealership'),
  t('manufacturer_approved', 'repair_completed', DS, true, 'dealership'),
  t('manufacturer_approved', 'resolved_by_manufacturer', MS, true, 'customer'),
  t('returned_to_dealership', 'in_progress', DS, false, 'dealership'),
  t('returned_to_dealership', 'repair_completed', DS, true, 'dealership'),
  t('returned_to_dealership', 'resolved_by_dealership', DS, true, 'customer'),
  t('returned_to_dealership', 'escalated_to_manufacturer', DS, true, 'manufacturer'),
  t('repair_completed', 'resolved_by_dealership', DS, true, 'customer'),
  t('repair_completed', 'resolved_by_manufacturer', MS, true, 'customer'),
  t('repair_completed', 'awaiting_customer_confirmation', DS, true, 'customer'),
  t('resolved_by_dealership', 'closed', CS, false),
  t('resolved_by_dealership', 'awaiting_customer_confirmation', C, true, 'customer'),
  t('resolved_by_dealership', 'reopened', CS, true, 'dealership'),
  t('resolved_by_manufacturer', 'closed', CS, false),
  t('resolved_by_manufacturer', 'awaiting_customer_confirmation', C, true, 'customer'),
  t('resolved_by_manufacturer', 'reopened', CS, true, 'manufacturer'),
  t('awaiting_customer_confirmation', 'closed', CS, false),
  t('awaiting_customer_confirmation', 'reopened', CS, true, 'dealership'),
  t('closed', 'reopened', CS, true, 'dealership'),
  t('reopened', 'assigned_to_dealership', S, true, 'dealership'),
  t('reopened', 'acknowledged', DS, false, 'dealership'),
  t('reopened', 'in_progress', DMS, false, 'dealership'),
  t('reopened', 'cancelled', CS, true),
];

export const STATUS_TONE_CLASSES: Record<StatusMeta['tone'], string> = {
  slate: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
  blue: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
  cyan: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
  amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  red: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25',
  emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25',
};

export const STATUS_DOT_CLASSES: Record<StatusMeta['tone'], string> = {
  slate: 'bg-slate-400',
  blue: 'bg-blue-500',
  cyan: 'bg-cyan-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  emerald: 'bg-emerald-500',
  violet: 'bg-violet-500',
};

export const TATA_MODELS: Array<Omit<VehicleModel, 'id' | 'manufacturer_id'> & { variants: string[] }> = [
  { name: 'Tata Tiago.ev', slug: 'tiago-ev', segment: 'Compact EV', body_type: 'hatchback', is_active: true, sort_order: 1, variants: ['XE', 'XM', 'XR', 'XZ+', 'XZ+ Tech Lux'] },
  { name: 'Tata Tigor.ev', slug: 'tigor-ev', segment: 'Compact Sedan EV', body_type: 'sedan', is_active: true, sort_order: 2, variants: ['XE', 'XM', 'XR', 'XZ+'] },
  { name: 'Tata Punch.ev', slug: 'punch-ev', segment: 'Micro SUV EV', body_type: 'suv', is_active: true, sort_order: 3, variants: ['Smart', 'Smart+', 'Adventure', 'Empowered', 'Empowered+'] },
  { name: 'Tata Nexon.ev', slug: 'nexon-ev', segment: 'Compact SUV EV', body_type: 'suv', is_active: true, sort_order: 4, variants: ['Creative', 'Creative+', 'Fearless', 'Fearless+', 'Empowered', 'Empowered+'] },
  { name: 'Tata Curvv.ev', slug: 'curvv-ev', segment: 'Coupe SUV EV', body_type: 'crossover', is_active: true, sort_order: 5, variants: ['Creative', 'Accomplished', 'Accomplished+', 'Empowered+'] },
  { name: 'Tata Harrier.ev', slug: 'harrier-ev', segment: 'SUV EV', body_type: 'suv', is_active: true, sort_order: 6, variants: ['Fearless', 'Fearless+', 'Empowered', 'Empowered+'] },
  { name: 'Tata Sierra.ev', slug: 'sierra-ev', segment: 'SUV EV', body_type: 'suv', is_active: true, sort_order: 7, variants: ['Standard', 'Long Range'] },
];

export const CATEGORY_SEED: Array<Omit<ComplaintCategory, 'id'>> = [
  { code: 'battery_overheating', name: 'Battery overheating', description: 'High battery temperature warnings or a hot battery pack', icon: 'Thermometer', default_priority: 'high', is_safety_critical: true, triggers_emergency: true, is_active: true, sort_order: 1 },
  { code: 'battery_degradation', name: 'Battery degradation', description: 'Reduced battery capacity or faster-than-expected drain', icon: 'BatteryCharging', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 2 },
  { code: 'charging_failure', name: 'Charging failure', description: 'Vehicle does not charge or charging stops unexpectedly', icon: 'PlugZap', default_priority: 'high', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 3 },
  { code: 'slow_charging', name: 'Slow charging', description: 'Charging slower than usual on AC or DC', icon: 'Timer', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 4 },
  { code: 'reduced_range', name: 'Reduced driving range', description: 'Noticeable drop in range or high energy consumption', icon: 'Gauge', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 5 },
  { code: 'motor_malfunction', name: 'Motor malfunction', description: 'Loss of power, noise or vibration from the motor', icon: 'Cog', default_priority: 'high', is_safety_critical: true, triggers_emergency: false, is_active: true, sort_order: 6 },
  { code: 'vehicle_starting_issue', name: 'Vehicle starting issue', description: 'Vehicle fails to power on or start', icon: 'PowerOff', default_priority: 'high', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 7 },
  { code: 'unexpected_shutdown', name: 'Unexpected vehicle shutdown', description: 'Vehicle powers off or enters limp mode while driving', icon: 'Power', default_priority: 'critical', is_safety_critical: true, triggers_emergency: true, is_active: true, sort_order: 8 },
  { code: 'brake_problems', name: 'Brake problems', description: 'Weak, noisy or unresponsive brakes', icon: 'OctagonAlert', default_priority: 'high', is_safety_critical: true, triggers_emergency: true, is_active: true, sort_order: 9 },
  { code: 'regen_braking', name: 'Regenerative braking issues', description: 'Regen braking weak, inconsistent or unavailable', icon: 'RotateCcw', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 10 },
  { code: 'steering_problems', name: 'Steering problems', description: 'Stiff, noisy or misaligned steering', icon: 'CircleDot', default_priority: 'high', is_safety_critical: true, triggers_emergency: false, is_active: true, sort_order: 11 },
  { code: 'software_malfunction', name: 'Software malfunction', description: 'Infotainment or vehicle software errors', icon: 'Cpu', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 12 },
  { code: 'dashboard_warning', name: 'Dashboard warning lights', description: 'Warning lights or error messages on the cluster', icon: 'TriangleAlert', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 13 },
  { code: 'electrical_problems', name: 'Electrical problems', description: 'Wiring, lights, 12V battery or electrical faults', icon: 'Zap', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 14 },
  { code: 'suspension_problems', name: 'Suspension problems', description: 'Noise, stiffness or an uneven ride', icon: 'Waves', default_priority: 'low', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 15 },
  { code: 'air_conditioning', name: 'Air conditioning problems', description: 'AC not cooling or blower issues', icon: 'Snowflake', default_priority: 'low', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 16 },
  { code: 'infotainment', name: 'Infotainment issues', description: 'Touchscreen, connectivity or audio problems', icon: 'MonitorSpeaker', default_priority: 'low', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 17 },
  { code: 'charging_port_damage', name: 'Charging port damage', description: 'Physical damage or a loose charging port', icon: 'Cable', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 18 },
  { code: 'home_charger_problems', name: 'Home charger problems', description: 'Wall-box or portable charger issues', icon: 'House', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 19 },
  { code: 'warranty_related', name: 'Warranty-related complaints', description: 'Warranty coverage, denial or claim delays', icon: 'ShieldCheck', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 20 },
  { code: 'dealership_service', name: 'Dealership service complaints', description: 'Service quality, delays or staff behaviour', icon: 'Store', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 21 },
  { code: 'spare_parts_delay', name: 'Spare parts delays', description: 'Parts unavailable or delayed', icon: 'Package', default_priority: 'medium', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 22 },
  { code: 'other', name: 'Other issues', description: 'Anything not covered by the categories above', icon: 'CircleHelp', default_priority: 'low', is_safety_critical: false, triggers_emergency: false, is_active: true, sort_order: 23 },
];

export const SLA_SEED: Array<Omit<SlaRule, 'id'>> = [
  { name: 'Emergency — immediate response', priority: 'emergency', ack_minutes: 15, resolve_minutes: 240, escalate_after_minutes: 15, notify_super_admin_after_minutes: 30, auto_close_after_days: 7, is_active: true },
  { name: 'Critical — acknowledge within 1 hour', priority: 'critical', ack_minutes: 60, resolve_minutes: 1440, escalate_after_minutes: 60, notify_super_admin_after_minutes: 120, auto_close_after_days: 7, is_active: true },
  { name: 'High — acknowledge within 4 hours', priority: 'high', ack_minutes: 240, resolve_minutes: 2880, escalate_after_minutes: 240, notify_super_admin_after_minutes: 480, auto_close_after_days: 7, is_active: true },
  { name: 'Medium — acknowledge within 24 hours', priority: 'medium', ack_minutes: 1440, resolve_minutes: 4320, escalate_after_minutes: 1440, notify_super_admin_after_minutes: 2880, auto_close_after_days: 7, is_active: true },
  { name: 'Low — acknowledge within 48 hours', priority: 'low', ack_minutes: 2880, resolve_minutes: 7200, escalate_after_minutes: 2880, notify_super_admin_after_minutes: 5760, auto_close_after_days: 10, is_active: true },
];

export const EMERGENCY_CONTACTS_SEED: Array<Omit<EmergencyContact, 'id'>> = [
  { label: 'National Emergency Number (India)', description: 'Police, fire and emergency response', phone: '112', is_24x7: true, is_verified: true, sort_order: 1 },
  { label: 'Ambulance (India)', description: 'Medical emergency ambulance service', phone: '108', is_24x7: true, is_verified: true, sort_order: 2 },
  { label: 'Tata Motors EV Customer Care', description: 'Demo contact — verify with the manufacturer before production use', phone: '18002097979', is_24x7: true, is_verified: false, sort_order: 3 },
];

export const EMERGENCY_KEYWORDS = [
  'smoke', 'fire', 'burning', 'flames', 'overheat', 'overheating', 'brake fail', 'brake failure', 'no brakes',
  'shutdown', 'shut down', 'turned off', 'caught fire', 'explosion', 'sparks', 'smell', 'emergency', 'danger',
];

export function looksLikeEmergency(text: string): boolean {
  const t = text.toLowerCase();
  return EMERGENCY_KEYWORDS.some((k) => t.includes(k));
}

/** Ordered statuses used by the progress visualiser. */
export const HAPPY_PATH: ComplaintStatus[] = [
  'submitted',
  'assigned_to_dealership',
  'acknowledged',
  'inspection_scheduled',
  'under_inspection',
  'in_progress',
  'repair_completed',
  'resolved_by_dealership',
  'closed',
];

export const CATEGORY_ICON_FALLBACK = 'CircleHelp';

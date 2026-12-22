import { addDays, addMinutes, mulberry32 } from './utils';
import {
  CATEGORY_SEED,
  EMERGENCY_CONTACTS_SEED,
  SLA_SEED,
  TATA_MODELS,
  TRANSITIONS,
  STATUS_META,
} from './catalog';
import type {
  Branch,
  Complaint,
  ComplaintStatus,
  DemoDb,
  Frequency,
  Priority,
  Profile,
  Role,
  StatusHistory,
  Vehicle,
  VehicleModel,
  VehicleVariant,
} from './types';

const DAY = 24 * 60;
const MFR_ID = 'mfr_tata';
const now = () => new Date();
const iso = (d: Date | string) => (typeof d === 'string' ? d : d.toISOString());
const minsAgo = (n: number) => new Date(Date.now() - n * 60000);

type Actor = 'customer' | 'dealership' | 'manufacturer' | 'system';
interface Step {
  to: ComplaintStatus;
  after: number;
  actor: Actor;
  remarks?: string;
}
interface Scenario {
  name: string;
  steps: Step[];
}

const s = (to: ComplaintStatus, after: number, actor: Actor, remarks?: string): Step => ({ to, after, actor, remarks });

const SCENARIOS: Record<string, Scenario> = {
  closed: {
    name: 'closed',
    steps: [
      s('assigned_to_dealership', 1, 'system', 'Auto-assigned to the selected service centre'),
      s('acknowledged', 42, 'dealership', 'Complaint acknowledged. We will inspect the vehicle and revert shortly.'),
      s('inspection_scheduled', 190, 'dealership', 'Inspection slot confirmed with the customer.'),
      s('under_inspection', 2050, 'dealership', 'Vehicle received at the service centre; diagnosis in progress.'),
      s('in_progress', 2380, 'dealership', 'Fault confirmed during diagnostics. Repair work started.'),
      s('repair_completed', 3820, 'dealership', 'Repair completed and road test passed.'),
      s('resolved_by_dealership', 3980, 'dealership', 'Issue resolved and verified during the road test. Vehicle delivered after final quality check.'),
      s('closed', 7200, 'customer', 'Confirmed — the issue is resolved.'),
    ],
  },
  resolved_pending: {
    name: 'resolved_pending',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 68, 'dealership', 'Complaint accepted by the service centre.'),
      s('inspection_scheduled', 320, 'dealership'),
      s('under_inspection', 1600, 'dealership'),
      s('in_progress', 1900, 'dealership', 'Work in progress after diagnosis.'),
      s('repair_completed', 3100, 'dealership'),
      s('resolved_by_dealership', 3260, 'dealership', 'Issue resolved. Replaced the faulty component and updated the vehicle software.'),
    ],
  },
  in_progress: {
    name: 'in_progress',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 30, 'dealership'),
      s('inspection_scheduled', 150, 'dealership'),
      s('under_inspection', 1400, 'dealership'),
      s('in_progress', 1750, 'dealership', 'Diagnostics completed. Repair in progress.'),
    ],
  },
  escalated: {
    name: 'escalated',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 55, 'dealership'),
      s('inspection_scheduled', 240, 'dealership'),
      s('under_inspection', 1500, 'dealership'),
      s('escalated_to_manufacturer', 1700, 'dealership', 'Battery pack fault confirmed; manufacturer support required for replacement authorisation.'),
      s('under_manufacturer_review', 2100, 'manufacturer', 'Case accepted by the manufacturer technical team. Review in progress.'),
    ],
  },
  approved: {
    name: 'approved',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 48, 'dealership'),
      s('inspection_scheduled', 200, 'dealership'),
      s('under_inspection', 1300, 'dealership'),
      s('awaiting_warranty_approval', 1500, 'dealership', 'Warranty claim raised for battery module replacement.'),
      s('manufacturer_approved', 2100, 'manufacturer', 'Warranty claim approved. Replacement authorised under warranty.'),
      s('returned_to_dealership', 2200, 'manufacturer', 'Returned to dealership for implementation as per technical bulletin.'),
      s('in_progress', 2500, 'dealership', 'Replacement scheduled with the customer.'),
    ],
  },
  awaiting_parts: {
    name: 'awaiting_parts',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 60, 'dealership'),
      s('inspection_scheduled', 260, 'dealership'),
      s('under_inspection', 1700, 'dealership'),
      s('in_progress', 2000, 'dealership'),
      s('awaiting_spare_parts', 2400, 'dealership', 'Replacement part ordered. Awaiting delivery from the regional warehouse.'),
    ],
  },
  awaiting_customer: {
    name: 'awaiting_customer',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 90, 'dealership'),
      s('inspection_scheduled', 300, 'dealership'),
      s('awaiting_customer_response', 1700, 'dealership', 'Inspection completed. Repair estimate shared for customer approval.'),
    ],
  },
  new: {
    name: 'new',
    steps: [s('assigned_to_dealership', 1, 'system')],
  },
  overdue: {
    name: 'overdue',
    steps: [s('assigned_to_dealership', 1, 'system')],
  },
  reopened: {
    name: 'reopened',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 40, 'dealership'),
      s('inspection_scheduled', 180, 'dealership'),
      s('under_inspection', 1400, 'dealership'),
      s('in_progress', 1700, 'dealership'),
      s('repair_completed', 3000, 'dealership'),
      s('resolved_by_dealership', 3160, 'dealership', 'Software updated and throttle response re-calibrated.'),
      s('closed', 5600, 'customer', 'Confirmed resolved.'),
      s('reopened', 7100, 'customer', 'The issue came back after two days. The vehicle again reduces power on inclines.'),
      s('acknowledged', 7300, 'dealership', 'We are sorry to hear this. Re-inspection scheduled on priority.'),
    ],
  },
  cancelled: {
    name: 'cancelled',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 80, 'dealership'),
      s('cancelled', 900, 'customer', 'Issue resolved on its own after a software restart. Withdrawing the complaint.'),
    ],
  },
  emergency: {
    name: 'emergency',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 6, 'dealership', 'Emergency case accepted. Technician dispatched and customer contacted immediately.'),
    ],
  },
  emergency_overdue: {
    name: 'emergency_overdue',
    steps: [s('assigned_to_dealership', 1, 'system')],
  },
  rejected: {
    name: 'rejected',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 50, 'dealership'),
      s('inspection_scheduled', 220, 'dealership'),
      s('under_inspection', 1500, 'dealership'),
      s('escalated_to_manufacturer', 1620, 'dealership', 'Warranty replacement requested for drive motor.'),
      s('under_manufacturer_review', 2000, 'manufacturer'),
      s('returned_to_dealership', 2900, 'manufacturer', 'Warranty claim rejected: inspection indicates external impact damage not covered under warranty. Repair estimate to be shared with the customer.'),
      s('awaiting_customer_response', 3050, 'dealership', 'Shared a paid repair estimate following the warranty decision.'),
    ],
  },
  mfr_resolved: {
    name: 'mfr_resolved',
    steps: [
      s('assigned_to_dealership', 1, 'system'),
      s('acknowledged', 44, 'dealership'),
      s('inspection_scheduled', 200, 'dealership'),
      s('under_inspection', 1200, 'dealership'),
      s('escalated_to_manufacturer', 1350, 'dealership', 'Recurring BMS fault across multiple charging cycles.'),
      s('under_manufacturer_review', 1700, 'manufacturer'),
      s('resolved_by_manufacturer', 3100, 'manufacturer', 'BMS firmware patch applied with dealership support. Verified with three full charge cycles.'),
      s('closed', 6000, 'customer', 'Confirmed — charging normally now.'),
    ],
  },
  draft: { name: 'draft', steps: [] },
};

interface Template {
  title: string;
  description: string;
  warnings?: string[];
  condition?: Vehicle['warranty_status'] extends never ? never : 'drivable' | 'limited' | 'not_drivable' | 'towed' | 'at_dealership';
}

const TEMPLATES: Record<string, Template[]> = {
  battery_overheating: [
    { title: 'Battery overheating warning during fast charging', description: 'During a DC fast charge the dashboard displayed a high battery temperature warning and charging stopped automatically at around 68%. The cabin had a faint warm smell near the rear seat.', warnings: ['High battery temperature — charging stopped'], condition: 'limited' },
    { title: 'Battery pack gets very hot after highway drive', description: 'After a 70 km highway drive the battery temperature indicator stayed in the red zone for over an hour and the vehicle limited power.', warnings: ['Battery temperature high', 'Power limited'], condition: 'limited' },
  ],
  battery_degradation: [
    { title: 'Battery capacity dropped noticeably in 8 months', description: 'Charging to 100% now gives far less range than when purchased. Earlier I used to get much more range on the same daily route. Service centre said it is normal but the drop feels excessive.', condition: 'drivable' },
    { title: 'Rapid charge drop — full charge drains overnight', description: 'Even when parked, the battery percentage drops by 8-10% overnight. Charging speed has also reduced.', condition: 'drivable' },
  ],
  charging_failure: [
    { title: 'Vehicle not charging on AC home charger', description: 'The charger clicks and the charging indicator blinks amber. Vehicle does not start charging on the wall box, though it worked at the public charger.', warnings: ['Charging fault — check charger'], condition: 'drivable' },
    { title: 'Charging stops after a few minutes', description: 'Charging begins normally and stops after 5–10 minutes with a charging error on the cluster. Happened four times today.' , warnings: ['Charging interrupted'], condition: 'drivable' },
  ],
  slow_charging: [
    { title: 'DC fast charging much slower than before', description: 'The vehicle takes almost double the time on a 50 kW DC charger compared to last month. Battery is around 30% when starting and preconditioning is not helping.', condition: 'drivable' },
  ],
  reduced_range: [
    { title: 'Driving range dropped by around 25%', description: 'I am getting noticeably lower range than earlier on the same route and driving style. Tyre pressure is correct and AC usage is normal.', condition: 'drivable' },
  ],
  motor_malfunction: [
    { title: 'Whistling noise and power loss from motor', description: 'There is a loud whistling noise from the motor area above 60 km/h, and the vehicle briefly loses power when accelerating.', warnings: ['Motor fault — reduced power'], condition: 'limited' },
  ],
  vehicle_starting_issue: [
    { title: 'Vehicle not switching on — ready light not coming on', description: 'The vehicle does not go into Ready mode. Infotainment turns on, but the dashboard shows a system fault and the gear selector stays locked.', warnings: ['System fault', 'Ready mode unavailable'], condition: 'not_drivable' },
  ],
  unexpected_shutdown: [
    { title: 'Vehicle shut down suddenly while driving', description: 'While driving on the bypass at around 50 km/h the vehicle suddenly shut down and entered limp mode. I had to pull over in the middle of traffic. This is dangerous.', warnings: ['Critical system fault — powering down'], condition: 'towed' },
  ],
  brake_problems: [
    { title: 'Brakes feel weak and pedal is spongy', description: 'The brake pedal goes deeper than usual and braking distance has increased noticeably. There is also a grinding sound when pressing the brakes.', warnings: ['Brake system warning'], condition: 'limited' },
  ],
  regen_braking: [
    { title: 'Regenerative braking stopped working', description: 'Regen braking is not engaging at any level since the last software update. The vehicle coasts freely when I lift the accelerator.', condition: 'drivable' },
  ],
  steering_problems: [
    { title: 'Steering vibrates and pulls to the left', description: 'The steering wheel vibrates above 70 km/h and the vehicle pulls to the left even on a level road. Alignment was checked last month.', condition: 'drivable' },
  ],
  software_malfunction: [
    { title: 'Infotainment screen freezes after start', description: 'The touchscreen freezes for 2–3 minutes after every start. Wireless Android Auto also disconnects frequently and the range display shows incorrect values.', warnings: ['Software glitch detected'], condition: 'drivable' },
  ],
  dashboard_warning: [
    { title: 'Amber warning triangle stays on constantly', description: 'An amber warning triangle and a message "Service vehicle soon" remain on the dashboard even after restarting the vehicle multiple times.', warnings: ['Service vehicle soon'], condition: 'drivable' },
  ],
  electrical_problems: [
    { title: '12V battery drain and interior lights flicker', description: 'The interior lights flicker when the vehicle is idle and the 12V battery seems to drain quickly. The vehicle once failed to wake up in the morning.', condition: 'drivable' },
  ],
  air_conditioning: [
    { title: 'AC cooling is very weak', description: 'The air conditioning is blowing air but it does not cool the cabin properly. Works slightly better in recirculation mode.', condition: 'drivable' },
  ],
  infotainment: [
    { title: 'Bluetooth and connected car app not working', description: 'The connected car app does not sync the vehicle status and Bluetooth keeps dropping calls. Tried resetting the system without success.', condition: 'drivable' },
  ],
  charging_port_damage: [
    { title: 'Charging port is loose and damaged', description: 'The charging gun does not lock properly and the port housing looks cracked. Charging stops if the cable is moved slightly.', warnings: ['Check charging port'], condition: 'limited' },
  ],
  home_charger_problems: [
    { title: 'Home wall-box charger tripping the MCB', description: 'The home charger trips the circuit breaker after 10–15 minutes of charging. Installation was done by the dealer two months ago.', condition: 'drivable' },
  ],
  warranty_related: [
    { title: 'Warranty claim delayed for over three weeks', description: 'The dealership submitted a warranty claim for a battery component three weeks ago and I have not received any decision yet. I keep getting told it is "under process".', condition: 'drivable' },
  ],
  dealership_service: [
    { title: 'Service appointment was not honoured', description: 'I had an appointment at 10 AM but the vehicle was not taken in until 4 PM. Staff were also not able to explain the delay.', condition: 'drivable' },
  ],
  spare_parts_delay: [
    { title: 'Spare part waiting for more than 20 days', description: 'The service centre says the charging port cover is out of stock and has been awaiting a delivery date for three weeks.', condition: 'drivable' },
  ],
  other: [
    { title: 'Water leakage in the boot after rain', description: 'After heavy rain the boot carpet is wet. Suspecting a faulty weather strip near the tailgate.', condition: 'drivable' },
  ],
};

const FEEDBACK_RATINGS = [5, 4, 5, 4, 4, 5, 4, 4, 4, 5, 4, 4, 4, 4, 5, 4, 4, 4]; // 18 reviews · avg 4.28

const FEEDBACK_COMMENTS = [
  'Quick turnaround and clear communication. The technician explained everything well.',
  'The issue was fixed but the vehicle took two days longer than promised.',
  'Excellent service from the Coimbatore team. Vehicle feels as good as new.',
  'The part delay was frustrating, but the service advisor kept me updated daily.',
  'Good overall experience. Would appreciate faster appointment slots.',
  'Problem solved, but I had to follow up multiple times for updates.',
];

const PLAN: Array<[keyof typeof SCENARIOS, number]> = [
  ['closed', 17],
  ['resolved_pending', 5],
  ['in_progress', 5],
  ['escalated', 4],
  ['approved', 3],
  ['awaiting_parts', 4],
  ['awaiting_customer', 4],
  ['new', 2],
  ['overdue', 3],
  ['reopened', 2],
  ['cancelled', 3],
  ['emergency', 1],
  ['emergency_overdue', 1],
  ['rejected', 2],
  ['mfr_resolved', 4],
  ['draft', 1],
];

const CATEGORY_CODES = Object.keys(TEMPLATES);

export function createSeedDb(): DemoDb {
  const rng = mulberry32(20260601);
  const t0 = now();

  // ---------------------------------------------------------------- profiles
  const profiles: Profile[] = [
    { id: 'u_cust_1', full_name: 'Arjun Kumar', email: 'arjun.kumar@example.com', phone: '9876543210', alt_phone: '9442234567', address_line: '12, Anna Nagar, Peelamedu', city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641004', preferred_language: 'en', preferred_contact_method: 'app', primary_role: 'customer', is_active: true, created_at: iso(addDays(t0, -320)) },
    { id: 'u_cust_2', full_name: 'Priya Raghavan', email: 'priya.raghavan@example.com', phone: '9840012345', address_line: '44, Velachery Main Road', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', pincode: '600042', preferred_language: 'ta', preferred_contact_method: 'whatsapp', primary_role: 'customer', is_active: true, created_at: iso(addDays(t0, -280)) },
    { id: 'u_cust_3', full_name: 'Karthik Subramanian', email: 'karthik.s@example.com', phone: '9900123456', address_line: '7, Indiranagar 100 Feet Road', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', pincode: '560038', preferred_language: 'en', preferred_contact_method: 'phone', primary_role: 'customer', is_active: true, created_at: iso(addDays(t0, -210)) },
    { id: 'u_cust_4', full_name: 'Divya Lakshmi', email: 'divya.lakshmi@example.com', phone: '9791234567', address_line: '23, Sai Baba Colony', city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641011', preferred_language: 'ta', preferred_contact_method: 'app', primary_role: 'customer', is_active: true, created_at: iso(addDays(t0, -150)) },
    { id: 'u_cust_5', full_name: 'Naveen Kumar', email: 'naveen.kumar@example.com', phone: '9884412345', address_line: '18, OMR Sholinganallur', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', pincode: '600119', preferred_language: 'en', preferred_contact_method: 'app', primary_role: 'customer', is_active: true, created_at: iso(addDays(t0, -95)) },
    { id: 'u_cust_6', full_name: 'Meera Krishnan', email: 'meera.krishnan@example.com', phone: '9944512345', address_line: '5, Race Course Road', city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641018', preferred_language: 'ta', preferred_contact_method: 'whatsapp', primary_role: 'customer', is_active: true, created_at: iso(addDays(t0, -60)) },
    { id: 'u_dealer_cbe', full_name: 'Ramesh Selvam', email: 'ramesh@sreerenga.example', phone: '9443011001', city: 'Coimbatore', state: 'Tamil Nadu', preferred_language: 'en', preferred_contact_method: 'phone', primary_role: 'dealership_owner', is_active: true, mfa_enrolled: true, created_at: iso(addDays(t0, -300)) },
    { id: 'u_dealer_chn', full_name: 'Arun Prakash', email: 'arun@kunmotors.example', phone: '9841011002', city: 'Chennai', state: 'Tamil Nadu', preferred_language: 'en', preferred_contact_method: 'phone', primary_role: 'dealership_owner', is_active: true, mfa_enrolled: true, created_at: iso(addDays(t0, -290)) },
    { id: 'u_dealer_blr', full_name: 'Kavya Rao', email: 'kavya@prerana.example', phone: '9900011003', city: 'Bengaluru', state: 'Karnataka', preferred_language: 'en', preferred_contact_method: 'phone', primary_role: 'dealership_owner', is_active: true, mfa_enrolled: true, created_at: iso(addDays(t0, -250)) },
    { id: 'u_mfr_1', full_name: 'Neha Deshmukh', email: 'neha.deshmukh@tatamotors.example', phone: '9810011004', city: 'Mumbai', state: 'Maharashtra', preferred_language: 'en', preferred_contact_method: 'email', primary_role: 'manufacturer_owner', is_active: true, mfa_enrolled: true, created_at: iso(addDays(t0, -330)) },
    { id: 'u_admin', full_name: 'Vikram Nair', email: 'vikram.nair@evcare360.example', phone: '9820011005', city: 'Pune', state: 'Maharashtra', preferred_language: 'en', preferred_contact_method: 'email', primary_role: 'super_admin', is_active: true, mfa_enrolled: true, created_at: iso(addDays(t0, -340)) },
  ];

  const profileById = (id: string) => profiles.find((p) => p.id === id)!;

  // ------------------------------------------------------------ organisations
  const manufacturers = [
    {
      id: MFR_ID,
      name: 'Tata Motors Electric Vehicles',
      slug: 'tata-motors-ev',
      legal_name: 'Tata Motors Limited — EV Division',
      status: 'active' as const,
      support_email: 'evcare@tatamotors.example',
      support_phone: '1800-209-7979',
      website: 'https://ev.tatamotors.com',
      created_at: iso(addDays(t0, -330)),
    },
  ];

  const dealerships = [
    { id: 'd_cbe', manufacturer_id: MFR_ID, name: 'Sree Renga Motors — Tata EV, Coimbatore', legal_name: 'Sree Renga Motors Pvt Ltd', code: 'TN-CBE-001', email: 'service.cbe@sreerenga.example', phone: '+91 422 420 0100', status: 'active' as const, onboarded_at: iso(addDays(t0, -300)) },
    { id: 'd_chn', manufacturer_id: MFR_ID, name: 'KUN Motors — Tata EV, Chennai', legal_name: 'KUN Motors Pvt Ltd', code: 'TN-CHN-001', email: 'service.chn@kunmotors.example', phone: '+91 44 4200 1100', status: 'active' as const, onboarded_at: iso(addDays(t0, -290)) },
    { id: 'd_blr', manufacturer_id: MFR_ID, name: 'Prerana Motors — Tata EV, Bengaluru', legal_name: 'Prerana Motors Pvt Ltd', code: 'KA-BLR-001', email: 'service.blr@prerana.example', phone: '+91 80 2520 1200', status: 'active' as const, onboarded_at: iso(addDays(t0, -250)) },
    { id: 'd_pending', manufacturer_id: MFR_ID, name: 'Sakthi EV Motors — Salem (pending approval)', legal_name: 'Sakthi EV Motors LLP', code: 'TN-SLM-001', email: 'hello@sakthiev.example', phone: '+91 427 220 0150', status: 'pending_approval' as const, onboarded_at: iso(addDays(t0, -3)) },
  ];

  const branches: Branch[] = [
    { id: 'b_cbe', dealership_id: 'd_cbe', name: 'Coimbatore — Avinashi Road Service Centre', code: 'CBE-01', address_line: '451 Avinashi Road, Peelamedu', city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641004', phone: '+91 422 420 0101', is_service_centre: true, status: 'active', working_hours: 'Mon–Sat · 09:00–18:30' },
    { id: 'b_tir', dealership_id: 'd_cbe', name: 'Tiruppur — Service Centre', code: 'TIR-01', address_line: '18 Kumaran Road', city: 'Tiruppur', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '641601', phone: '+91 421 422 0101', is_service_centre: true, status: 'active', working_hours: 'Mon–Sat · 09:00–18:00' },
    { id: 'b_chn', dealership_id: 'd_chn', name: 'Chennai — OMR Service Centre', code: 'CHN-01', address_line: '210 Old Mahabalipuram Road, Sholinganallur', city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', pincode: '600119', phone: '+91 44 4200 1101', is_service_centre: true, status: 'active', working_hours: 'Mon–Sat · 09:00–19:00' },
    { id: 'b_blr', dealership_id: 'd_blr', name: 'Bengaluru — Whitefield Service Centre', code: 'BLR-01', address_line: '96 Whitefield Main Road', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', pincode: '560066', phone: '+91 80 2520 1201', is_service_centre: true, status: 'active', working_hours: 'Mon–Sat · 09:00–18:30' },
  ];

  const dealerFor = (branchId: string): { owner: string; dealershipId: string } => {
    const b = branches.find((x) => x.id === branchId)!;
    const owner = b.dealership_id === 'd_cbe' ? 'u_dealer_cbe' : b.dealership_id === 'd_chn' ? 'u_dealer_chn' : 'u_dealer_blr';
    return { owner, dealershipId: b.dealership_id };
  };

  // ----------------------------------------------------------------- catalogue
  const models: VehicleModel[] = [];
  const variants: VehicleVariant[] = [];
  TATA_MODELS.forEach((m, mi) => {
    const modelId = `vm_${m.slug}`;
    models.push({ id: modelId, manufacturer_id: MFR_ID, name: m.name, slug: m.slug, segment: m.segment, body_type: m.body_type, is_active: true, sort_order: m.sort_order });
    m.variants.forEach((v, vi) => {
      variants.push({ id: `vv_${m.slug}_${vi}`, model_id: modelId, name: v, battery_capacity_kwh: null, range_km: null, specs_verified: false, is_active: true });
      void mi;
    });
  });

  const categories = CATEGORY_SEED.map((c, i) => ({ ...c, id: `cat_${c.code}_${i}` }));
  const catByCode = (code: string) => categories.find((c) => c.code === code)!;
  const variantId = (slug: string, name: string) => variants.find((v) => v.model_id === `vm_${slug}` && v.name === name)?.id;

  const vehicleDefs: Array<Partial<Vehicle> & { id: string; owner_id: string; slug: string; variant: string; registration_number: string; branch: string; colour: string; odometer_km: number; year: number; soldBy: string; warranty: Vehicle['warranty_status']; warrantyUntil: string }> = [
    { id: 'v_arjun_nexon', owner_id: 'u_cust_1', slug: 'nexon-ev', variant: 'Fearless', registration_number: 'TN38AB1234', branch: 'b_cbe', soldBy: 'd_cbe', colour: 'Pristine White', odometer_km: 18420, year: 2025, warranty: 'active', warrantyUntil: '2027-06-28', is_primary: true },
    { id: 'v_arjun_tiago', owner_id: 'u_cust_1', slug: 'tiago-ev', variant: 'XZ+ Tech Lux', registration_number: 'TN38CD5678', branch: 'b_cbe', soldBy: 'd_cbe', colour: 'Daytona Grey', odometer_km: 9320, year: 2025, warranty: 'active', warrantyUntil: '2027-02-10', is_primary: false },
    { id: 'v_priya_punch', owner_id: 'u_cust_2', slug: 'punch-ev', variant: 'Empowered', registration_number: 'TN09EF4321', branch: 'b_chn', soldBy: 'd_chn', colour: 'Tornado Blue', odometer_km: 15210, year: 2024, warranty: 'active', warrantyUntil: '2027-03-15', is_primary: true },
    { id: 'v_priya_curvv', owner_id: 'u_cust_2', slug: 'curvv-ev', variant: 'Accomplished', registration_number: 'TN09GH8765', branch: 'b_chn', soldBy: 'd_chn', colour: 'Flame Red', odometer_km: 4120, year: 2026, warranty: 'active', warrantyUntil: '2029-01-20', is_primary: false },
    { id: 'v_karthik_harrier', owner_id: 'u_cust_3', slug: 'harrier-ev', variant: 'Empowered', registration_number: 'KA01MN2468', branch: 'b_blr', soldBy: 'd_blr', colour: 'Empowered Oxide', odometer_km: 7850, year: 2025, warranty: 'active', warrantyUntil: '2028-05-05', is_primary: true },
    { id: 'v_divya_tiago', owner_id: 'u_cust_4', slug: 'tiago-ev', variant: 'XZ+', registration_number: 'TN38JK1357', branch: 'b_cbe', soldBy: 'd_cbe', colour: 'Pristine White', odometer_km: 12640, year: 2024, warranty: 'active', warrantyUntil: '2027-04-18', is_primary: true },
    { id: 'v_divya_tigor', owner_id: 'u_cust_4', slug: 'tigor-ev', variant: 'XZ+', registration_number: 'TN39LP2468', branch: 'b_tir', soldBy: 'd_cbe', colour: 'Magnetic Red', odometer_km: 22310, year: 2023, warranty: 'expired', warrantyUntil: '2026-01-12', is_primary: false },
  ];

  const vehicles: Vehicle[] = vehicleDefs.map((d, i) => {
    const model = models.find((m) => m.slug === d.slug)!;
    const st = branches.find((b) => b.id === d.branch)!;
    return {
      id: d.id,
      owner_id: d.owner_id,
      manufacturer_id: MFR_ID,
      model_id: model.id,
      variant_id: variantId(d.slug, d.variant) ?? null,
      registration_number: d.registration_number,
      chassis_number: `MAT625${String(4100000 + i * 17321)}`,
      motor_number: `EVM${String(880000 + i * 4321)}`,
      battery_serial_number: `BP${String(2026000 + i * 997)}`,
      battery_capacity_kwh: null,
      manufacturing_year: d.year,
      purchase_date: iso(addDays(t0, -(120 + i * 30))),
      registration_date: iso(addDays(t0, -(115 + i * 30))),
      colour: d.colour,
      odometer_km: d.odometer_km,
      selling_dealership_id: d.soldBy,
      preferred_branch_id: d.branch,
      warranty_status: d.warranty,
      warranty_expiry_date: d.warrantyUntil,
      insurance_provider: 'ICICI Lombard General Insurance',
      insurance_policy_number: `POL-${String(900100 + i * 77)}`,
      insurance_expiry_date: iso(addDays(t0, 180 + i * 20)),
      previous_service_history: i % 2 === 0 ? 'First service completed at 12,000 km. Software update applied.' : 'Periodic inspection completed. No major repairs.',
      verification_status: 'verified',
      is_primary: Boolean(d.is_primary),
      created_at: iso(addDays(t0, -(120 + i * 30))),
      documents: [
        { id: `vd_${d.id}_rc`, vehicle_id: d.id, doc_type: 'rc', file_name: 'RC_front.jpg', size_bytes: 412000, mime_type: 'image/jpeg', created_at: iso(addDays(t0, -(118 + i * 30))) },
        { id: `vd_${d.id}_inv`, vehicle_id: d.id, doc_type: 'invoice', file_name: 'Purchase_Invoice.pdf', size_bytes: 220000, mime_type: 'application/pdf', created_at: iso(addDays(t0, -(118 + i * 30))) },
      ],
      ...(st ? {} : {}),
    } satisfies Vehicle;
  });

  // ------------------------------------------------------------------ domain
  const db: DemoDb = {
    profiles,
    manufacturers,
    dealerships,
    branches,
    models,
    variants,
    vehicles,
    categories,
    complaints: [],
    attachments: [],
    history: [],
    assignments: [],
    inspections: [],
    diagnosticReports: [],
    estimates: [],
    repairRecords: [],
    escalations: [],
    warrantyClaims: [],
    sparePartRequests: [],
    appointments: [],
    conversations: [],
    messages: [],
    internalNotes: [],
    notifications: [],
    feedback: [],
    slaRules: SLA_SEED.map((r, i) => ({ ...r, id: `sla_${i}` })),
    emergencyContacts: EMERGENCY_CONTACTS_SEED.map((c, i) => ({ ...c, id: `ec_${i}` })),
    auditLogs: [],
    settings: {
      ai: { enabled: true, model: 'gemini-2.0-flash', human_review_required: true },
      retention: { audit_log_days: 730, notification_days: 180, attachment_retention_days: 1825 },
      security: { mfa_required_privileged: true, signed_url_expiry_seconds: 300 },
      notifications: { fcm_enabled: true },
    },
    counters: { complaint: {}, estimate: 1, escalation: 1, claim: 1, part: 1 },
  };

  const slaFor = (priority: Priority) => db.slaRules.find((r) => r.priority === priority)!;
  const transitionsMap = new Map(TRANSITIONS.map((r) => [`${r.from}>${r.to}`, r]));

  const nextNumber = (year: number) => {
    db.counters.complaint[year] = (db.counters.complaint[year] ?? 0) + 1;
    return `EVC-${year}-${String(db.counters.complaint[year]).padStart(6, '0')}`;
  };

  const plan: Array<keyof typeof SCENARIOS> = [];
  PLAN.forEach(([name, count]) => {
    for (let i = 0; i < count; i++) plan.push(name);
  });
  // deterministic shuffle
  for (let i = plan.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [plan[i], plan[j]] = [plan[j], plan[i]];
  }

  // Customer 1 gets a larger share so their app view is rich
  const customerPool = ['u_cust_1', 'u_cust_1', 'u_cust_1', 'u_cust_1', 'u_cust_2', 'u_cust_2', 'u_cust_2', 'u_cust_3', 'u_cust_3', 'u_cust_4', 'u_cust_4', 'u_cust_4'];

  let seq = 0;

  const addHistory = (h: Omit<StatusHistory, 'id' | 'created_at'>, at: Date) => {
    db.history.push({ ...h, id: `h_${db.history.length + 1}`, created_at: iso(at) });
  };

  const coach = (text: string) => text;

  plan.forEach((scenarioName, idx) => {
    const scenario = SCENARIOS[scenarioName];
    const customerId = customerPool[idx % customerPool.length];
    const customerVehicles = vehicles.filter((v) => v.owner_id === customerId);
    const vehicle = customerVehicles[Math.floor(rng() * customerVehicles.length)];
    const customer = profileById(customerId);
    const branch = branches.find((b) => b.id === vehicle.preferred_branch_id)!;
    const { owner: dealerUserId, dealershipId } = dealerFor(branch.id);

    // recent scenarios are placed in the last few days
    const recent = ['new', 'overdue', 'emergency', 'emergency_overdue', 'awaiting_parts', 'awaiting_customer', 'escalated', 'in_progress', 'approved', 'resolved_pending'].includes(scenarioName);
    const daysAgo = scenarioName === 'draft' ? 1 + rng() * 2 : recent ? rng() * 5 : 8 + rng() * 315;
    const createdAt = minsAgo(Math.round(daysAgo * DAY + rng() * 400));
    const year = createdAt.getFullYear();

    // category selection weighted towards battery/charging
    const popPool = ['charging_failure', 'battery_degradation', 'software_malfunction', 'reduced_range', 'battery_overheating', 'unexpected_shutdown', 'brake_problems', ...CATEGORY_CODES];
    let catCode: string = popPool[Math.floor(rng() * popPool.length)];
    if (scenarioName === 'emergency' || scenarioName === 'emergency_overdue') catCode = rng() > 0.5 ? 'battery_overheating' : 'unexpected_shutdown';
    if (scenarioName === 'escalated' || scenarioName === 'approved' || scenarioName === 'mfr_resolved') catCode = rng() > 0.45 ? 'battery_degradation' : 'battery_overheating';
    if (scenarioName === 'rejected') catCode = 'motor_malfunction';
    if (scenarioName === 'awaiting_parts') catCode = rng() > 0.5 ? 'charging_port_damage' : 'motor_malfunction';
    const category = catByCode(catCode);
    const templates = TEMPLATES[catCode] ?? TEMPLATES.other;
    const tpl = templates[Math.floor(rng() * templates.length)];

    let priority: Priority = category.default_priority;
    if (scenarioName === 'emergency' || scenarioName === 'emergency_overdue') priority = 'emergency';
    else if (scenarioName === 'overdue') priority = rng() > 0.5 ? 'critical' : 'high';
    else if (rng() > 0.78) priority = 'emergency' === priority ? 'critical' : priority === 'low' ? 'medium' : priority === 'medium' ? 'high' : priority;
    if (category.is_safety_critical && (priority === 'low' || priority === 'medium')) priority = 'high';

    const sla = slaFor(priority);
    const complaintId = `cmp_${++seq}`;
    const odometer = vehicle.odometer_km + Math.floor(rng() * 2500) - 400;
    const historyStart = createdAt;
    const submittedAt = scenarioName === 'draft' ? null : new Date(historyStart.getTime() + 60000);

    const complaint: Complaint = {
      id: complaintId,
      complaint_number: nextNumber(year),
      customer_id: customerId,
      vehicle_id: vehicle.id,
      category_id: category.id,
      title: coach(tpl.title),
      description: coach(tpl.description),
      incident_at: iso(new Date(createdAt.getTime() - Math.round(rng() * 36) * 3600000)),
      frequency: (['once', 'intermittent', 'frequent', 'always'] as Frequency[])[Math.floor(rng() * 4)],
      location_address: `${customer.city}, ${customer.state}`,
      location_city: customer.city,
      location_state: customer.state,
      location_consent: true,
      odometer_km: Math.max(odometer, 100),
      battery_percentage: 20 + Math.floor(rng() * 70),
      estimated_range_km: 90 + Math.floor(rng() * 180),
      warning_messages: tpl.warnings ?? [],
      charging_conditions: catCode.includes('charg') ? (rng() > 0.5 ? 'AC home charger, 15A socket' : 'DC fast charger 50 kW') : 'Not applicable',
      vehicle_condition: tpl.condition ?? 'drivable',
      previous_occurrence: ['reopened', 'mfr_resolved', 'battery_degradation', 'rejected'].includes(scenarioName) || rng() > 0.72,
      previous_repair_details: rng() > 0.72 ? 'Previously inspected at the same service centre; issue reappeared after a few weeks.' : undefined,
      preferred_service_date: iso(addDays(createdAt, 1 + Math.floor(rng() * 5))),
      preferred_contact_method: customer.preferred_contact_method,
      priority,
      status: 'submitted',
      responsible_party: 'dealership',
      manufacturer_id: MFR_ID,
      current_dealership_id: dealershipId,
      current_branch_id: branch.id,
      assigned_technician_id: null,
      source: rng() > 0.8 ? 'web' : rng() > 0.75 ? 'voice' : 'mobile_app',
      language: customer.preferred_language,
      sla_ack_due_at: submittedAt ? iso(addMinutes(submittedAt, sla.ack_minutes)) : null,
      sla_resolve_due_at: submittedAt ? iso(addMinutes(submittedAt, sla.resolve_minutes)) : null,
      sla_confirm_due_at: null,
      first_acknowledged_at: null,
      first_response_at: null,
      resolved_at: null,
      closed_at: null,
      resolution_party: null,
      resolution_summary: null,
      reopened_count: 0,
      escalation_level: 0,
      ai_summary: rng() > 0.6 ? `Customer reports ${tpl.title.toLowerCase()}. Suggested category: ${category.name}.` : null,
      ai_suggested_priority: rng() > 0.6 ? priority : null,
      submitted_at: submittedAt ? iso(submittedAt) : null,
      created_at: iso(createdAt),
      updated_at: iso(submittedAt ?? createdAt),
    };
    db.complaints.push(complaint);

    if (scenarioName === 'draft') {
      complaint.status = 'draft';
      complaint.updated_at = iso(createdAt);
      addHistory({ complaint_id: complaintId, from_status: null, to_status: 'draft', changed_by: customerId, changed_by_role: 'customer', remarks: 'Draft created' }, createdAt);
      return;
    }

    addHistory({ complaint_id: complaintId, from_status: null, to_status: 'submitted', changed_by: customerId, changed_by_role: 'customer', remarks: 'Complaint submitted', metadata: { priority, source: complaint.source } }, submittedAt!);

    // evidence attachments
    const attachCount = idx % 4 === 0 ? 2 : 1;
    for (let a = 0; a < attachCount; a++) {
      const isAudio = a === 1 && rng() > 0.5;
      db.attachments.push({
        id: `att_${db.attachments.length + 1}`,
        complaint_id: complaintId,
        uploaded_by: customerId,
        kind: isAudio ? 'audio' : 'image',
        file_name: isAudio ? 'voice_note.m4a' : a === 0 ? 'dashboard_warning.jpg' : 'vehicle_photo.jpg',
        mime_type: isAudio ? 'audio/mp4' : 'image/jpeg',
        size_bytes: isAudio ? 242720 : 878720,
        duration_seconds: isAudio ? 21 : undefined,
        caption: isAudio ? 'Voice note describing the issue' : a === 0 ? (tpl.warnings?.[0] ?? 'Dashboard warning') : 'Vehicle at the time of the incident',
        transcription: isAudio ? `${tpl.description.slice(0, 120)}…` : undefined,
        is_internal: false,
        created_at: iso(addMinutes(submittedAt!, 2)),
      });
    }

    // walk the scenario transitions
    let cursor = new Date(submittedAt!.getTime());
    const visited = new Set<ComplaintStatus>(['submitted']);
    const stepTimes = new Map<ComplaintStatus, Date>();

    for (const step of scenario.steps) {
      cursor = new Date(cursor.getTime() + step.after * 60000);
      if (cursor.getTime() > Date.now()) cursor = new Date(Date.now() - 5 * 60000);
      visited.add(step.to);
      stepTimes.set(step.to, new Date(cursor));

      const rule = transitionsMap.get(`${complaint.status}>${step.to}`);
      const from = complaint.status;
      const actorId = step.actor === 'customer' ? customerId : step.actor === 'dealership' ? dealerUserId : step.actor === 'manufacturer' ? 'u_mfr_1' : null;
      const role: Role = step.actor === 'customer' ? 'customer' : step.actor === 'dealership' ? 'dealership_owner' : step.actor === 'manufacturer' ? 'manufacturer_owner' : 'super_admin';
      const remarks = step.remarks;

      complaint.status = step.to;
      complaint.updated_at = iso(cursor);
      complaint.responsible_party = rule?.next_responsible ?? complaint.responsible_party;

      const responseStatuses: ComplaintStatus[] = ['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'awaiting_customer_response', 'awaiting_spare_parts', 'awaiting_warranty_approval', 'escalated_to_manufacturer', 'under_manufacturer_review', 'manufacturer_approved', 'returned_to_dealership', 'repair_completed', 'resolved_by_dealership', 'resolved_by_manufacturer'];
      if (responseStatuses.includes(step.to) && !complaint.first_response_at) complaint.first_response_at = iso(cursor);
      if (step.to === 'acknowledged') complaint.first_acknowledged_at = complaint.first_acknowledged_at ?? iso(cursor);
      if (step.to === 'resolved_by_dealership' || step.to === 'resolved_by_manufacturer') {
        complaint.resolved_at = iso(cursor);
        complaint.resolution_party = step.to === 'resolved_by_dealership' ? 'dealership' : 'manufacturer';
        complaint.resolution_summary = remarks ?? 'Issue resolved.';
        complaint.sla_confirm_due_at = iso(addMinutes(cursor, sla.auto_close_after_days * DAY));
        complaint.sla_ack_due_at = null;
        complaint.sla_resolve_due_at = null;
      }
      if (step.to === 'closed') {
        complaint.closed_at = iso(cursor);
        complaint.sla_confirm_due_at = null;
      }
      if (step.to === 'reopened') {
        complaint.reopened_count += 1;
        complaint.resolved_at = null;
        complaint.closed_at = null;
        complaint.resolution_party = null;
        complaint.sla_confirm_due_at = null;
        complaint.sla_ack_due_at = iso(addMinutes(cursor, sla.ack_minutes));
        complaint.sla_resolve_due_at = iso(addMinutes(cursor, sla.resolve_minutes));
      }
      if (step.to === 'cancelled') {
        complaint.sla_ack_due_at = null;
        complaint.sla_resolve_due_at = null;
      }
      if (step.to === 'escalated_to_manufacturer') {
        complaint.escalation_level += 1;
        complaint.sla_ack_due_at = iso(addMinutes(cursor, sla.ack_minutes));
      }
      if (step.to === 'assigned_to_dealership') {
        db.assignments.push({ id: `asg_${db.assignments.length + 1}`, complaint_id: complaintId, target_type: 'dealership', dealership_id: dealershipId, branch_id: branch.id, assigned_by: customerId, reason: 'Auto-assigned to preferred service centre', is_active: true, created_at: iso(cursor) });
      }
      if (step.to === 'escalated_to_manufacturer') {
        db.assignments.push({ id: `asg_${db.assignments.length + 1}`, complaint_id: complaintId, target_type: 'manufacturer', manufacturer_id: MFR_ID, assigned_by: dealerUserId, reason: remarks, is_active: true, created_at: iso(cursor) });
      }
      if (step.to === 'acknowledged' && step.actor === 'dealership') {
        complaint.assigned_technician_id = `tech_${branch.id}`;
      }

      addHistory({ complaint_id: complaintId, from_status: from, to_status: step.to, changed_by: actorId, changed_by_role: role, actor_org_type: step.actor === 'dealership' ? 'dealership' : step.actor === 'manufacturer' ? 'manufacturer' : step.actor === 'system' ? 'platform' : null, remarks, metadata: {} }, cursor);

      if (reminders(step.to) && rng() > 0.45) {
        const conv = ensureConversation(complaintId, 'customer_dealership', customerId);
        const text = step.to === 'awaiting_customer_response'
          ? 'Hello, we have shared the repair estimate for your approval. Please review and approve from the app.'
          : step.to === 'inspection_scheduled'
            ? 'Your vehicle inspection is scheduled. Please confirm the slot in the app.'
            : step.to === 'in_progress'
              ? 'Update: our technicians are working on your vehicle. We will share another update shortly.'
              : 'Thank you for your patience. The vehicle has cleared quality checks.';
        db.messages.push({ id: `msg_${db.messages.length + 1}`, conversation_id: conv.id, sender_id: dealerUserId, kind: 'text', body: text, read_by: rng() > 0.4 ? [customerId, dealerUserId] : [dealerUserId], created_at: iso(addMinutes(cursor, 4)) });
      }
    }

    // close active dealer assignment for terminal cases
    if (['closed', 'cancelled'].includes(complaint.status)) {
      db.assignments.filter((a) => a.complaint_id === complaintId && a.is_active).forEach((a) => { a.is_active = false; a.ended_at = iso(cursor); });
    }

    // ------------------------------------------------ related service records
    const t = (status: ComplaintStatus) => stepTimes.get(status);

    if (visited.has('inspection_scheduled')) {
      const when = t('inspection_scheduled')!;
      const done = visited.has('under_inspection') || visited.has('in_progress') || visited.has('repair_completed') || visited.has('resolved_by_dealership');
      db.inspections.push({
        id: `insp_${db.inspections.length + 1}`,
        complaint_id: complaintId,
        dealership_id: dealershipId,
        branch_id: branch.id,
        technician_name: rng() > 0.5 ? 'Suresh K.' : 'Manikandan R.',
        scheduled_for: iso(addMinutes(when, 60 * 20)),
        status: done ? 'completed' : 'scheduled',
        odometer_km: complaint.odometer_km,
        findings: done ? `Confirmed ${category.name.toLowerCase()}. Diagnostic scan shows fault code recorded at ${new Date(when).toLocaleDateString('en-IN')}.` : undefined,
        recommendations: done ? 'Component replacement / software re-flash recommended as per service bulletin.' : undefined,
        started_at: done ? iso(addMinutes(when, 60)) : undefined,
        completed_at: done ? iso(addMinutes(when, 180)) : undefined,
        created_by: dealerUserId,
        created_at: iso(when),
      });
      db.appointments.push({
        id: `apt_${db.appointments.length + 1}`,
        complaint_id: complaintId,
        branch_id: branch.id,
        customer_id: customerId,
        type: 'inspection',
        scheduled_for: iso(addMinutes(when, 60 * 20)),
        status: done ? 'completed' : 'scheduled',
        notes: 'Please bring the vehicle with the RC and charging cable.',
        created_by: dealerUserId,
        created_at: iso(when),
      });
    }

    if (visited.has('under_inspection')) {
      const when = t('under_inspection')!;
      db.diagnosticReports.push({
        id: `diag_${db.diagnosticReports.length + 1}`,
        complaint_id: complaintId,
        uploaded_by: dealerUserId,
        title: `Diagnostic report — ${category.name}`,
        summary: `Battery health and system diagnostics completed. Fault consistent with the customer's description.`,
        findings: [
          `Fault codes captured: P0A${Math.floor(100 + rng() * 800)}`,
          'Battery pack insulation test: within limits',
          'Software version check: update available',
          complaint.priority === 'emergency' ? 'Vehicle advised not to be driven until inspection is complete' : 'No external damage observed',
        ],
        file_name: 'diagnostic_report.pdf',
        created_at: iso(addMinutes(when, 35)),
      });
    }

    if (visited.has('escalated_to_manufacturer')) {
      const when = t('escalated_to_manufacturer')!;
      const escId = `esc_${String(db.counters.escalation++).padStart(4, '0')}`;
      const lastStatus = complaint.status;
      const mfrResolved = lastStatus === 'resolved_by_manufacturer' || (visited.has('resolved_by_manufacturer'));
      const returned = visited.has('returned_to_dealership') || visited.has('manufacturer_approved');
      db.escalations.push({
        id: escId,
        escalation_number: `ESC-${year}-${escId.slice(-4)}`,
        complaint_id: complaintId,
        from_dealership_id: dealershipId,
        from_branch_id: branch.id,
        to_manufacturer_id: MFR_ID,
        diagnostic_report_id: db.diagnosticReports.find((d) => d.complaint_id === complaintId)?.id,
        reason: scenarioName === 'rejected'
          ? 'Warranty replacement requested for drive motor. Motor noise recorded and confirmed during road test.'
          : 'Battery pack fault confirmed at the dealership. Manufacturer support required for replacement authorisation under warranty.',
        requested_assistance: scenarioName === 'rejected'
          ? 'Warranty approval for drive motor replacement'
          : 'Battery module replacement authorisation and technical bulletin guidance',
        priority: complaint.priority,
        status: mfrResolved ? 'resolved' : scenarioName === 'rejected' ? 'rejected' : returned ? 'approved' : visited.has('under_manufacturer_review') ? 'acknowledged' : 'open',
        requested_by: dealerUserId,
        acknowledged_by: visited.has('under_manufacturer_review') ? 'u_mfr_1' : undefined,
        acknowledged_at: visited.has('under_manufacturer_review') ? iso(addMinutes(when, 90)) : undefined,
        responded_by: mfrResolved || returned ? 'u_mfr_1' : undefined,
        responded_at: mfrResolved || returned ? iso(addMinutes(when, 400)) : undefined,
        response_notes: mfrResolved
          ? 'Approved. Technical team will coordinate the firmware patch with the dealership.'
          : scenarioName === 'rejected'
            ? 'Warranty claim rejected: inspection indicates external impact damage not covered under warranty.'
            : returned
              ? 'Approved. Implement as per technical bulletin TB-EV-2026-014.'
              : undefined,
        created_at: iso(when),
      });

      if (['escalated', 'under_review', 'escalated', 'approved', 'rejected', 'mfr_resolved'].includes(scenarioName)) {
        db.warrantyClaims.push({
          id: `wc_${db.counters.claim++}`,
          claim_number: `WCL-${year}-${String(db.counters.claim).padStart(5, '0')}`,
          complaint_id: complaintId,
          escalation_id: escId,
          vehicle_id: vehicle.id,
          claim_type: scenarioName === 'rejected' ? 'motor_replacement' : catCode === 'battery_overheating' || catCode === 'battery_degradation' ? 'battery_replacement' : 'component_replacement',
          description: scenarioName === 'rejected'
            ? 'Drive motor assembly replacement due to excessive bearing noise and power loss.'
            : 'Battery module replacement due to confirmed cell imbalance and overheating.',
          requested_by_dealership_id: dealershipId,
          requested_amount: scenarioName === 'rejected' ? 184500 : 325000,
          approved_amount: visited.has('manufacturer_approved') || mfrResolved ? (scenarioName === 'rejected' ? undefined : 325000) : undefined,
          status: visited.has('manufacturer_approved') || mfrResolved ? 'approved' : scenarioName === 'rejected' ? 'rejected' : 'pending',
          decision_by: visited.has('manufacturer_approved') || mfrResolved || scenarioName === 'rejected' ? 'u_mfr_1' : undefined,
          decision_reason: mfrResolved
            ? 'Battery module degradation confirmed under warranty. Replacement authorised.'
            : visited.has('manufacturer_approved')
              ? 'Warranty claim approved. Replacement authorised under warranty.'
              : scenarioName === 'rejected'
                ? 'Inspection indicates external impact damage not covered under warranty.'
                : undefined,
          decided_at: visited.has('manufacturer_approved') || mfrResolved || scenarioName === 'rejected' ? iso(addMinutes(when, 380)) : undefined,
          created_at: iso(addMinutes(when, 60)),
        });
      }

      const conv = ensureConversation(complaintId, 'dealership_manufacturer', dealerUserId);
      db.messages.push({ id: `msg_${db.messages.length + 1}`, conversation_id: conv.id, sender_id: dealerUserId, kind: 'text', body: `Escalating ${complaint.complaint_number}: ${category.name}. Diagnostic report attached. Requesting ${scenarioName === 'rejected' ? 'warranty approval for motor replacement' : 'warranty authorisation for battery replacement'}.`, read_by: visited.has('under_manufacturer_review') ? [dealerUserId, 'u_mfr_1'] : [dealerUserId], created_at: iso(addMinutes(when, 3)) });
      if (visited.has('under_manufacturer_review')) {
        db.messages.push({ id: `msg_${db.messages.length + 1}`, conversation_id: conv.id, sender_id: 'u_mfr_1', kind: 'text', body: 'Case received. Our technical team is reviewing the diagnostic report and will revert within the SLA window.', read_by: [dealerUserId, 'u_mfr_1'], created_at: iso(addMinutes(when, 120)) });
      }
    }

    if (visited.has('awaiting_spare_parts')) {
      const when = t('awaiting_spare_parts')!;
      const later = visited.has('in_progress') && (complaint.status === 'in_progress' || complaint.status === 'repair_completed');
      db.sparePartRequests.push({
        id: `spr_${db.counters.part++}`,
        request_number: `SPR-${year}-${String(db.counters.part).padStart(5, '0')}`,
        complaint_id: complaintId,
        dealership_id: dealershipId,
        part_name: catCode === 'charging_port_damage' ? 'Charging port assembly' : 'Motor controller unit',
        part_number: catCode === 'charging_port_damage' ? 'TAT-EV-CP-8821' : 'TAT-EV-MCU-4410',
        quantity: 1,
        estimated_cost: catCode === 'charging_port_damage' ? 18400 : 64200,
        status: later ? 'dispatched' : rng() > 0.5 ? 'requested' : 'approved',
        approved_by: later ? 'u_mfr_1' : undefined,
        approved_at: later ? iso(addMinutes(when, 300)) : undefined,
        required_by: iso(addDays(when, 3)),
        expected_delivery_date: iso(addDays(when, later ? 2 : 6)),
        created_at: iso(when),
      });
    }

    const estimateStep = visited.has('awaiting_customer_response');
    if (estimateStep) {
      const when = t('awaiting_customer_response')!;
      const approvedAfter = stepTimes.has('in_progress') && (stepTimes.get('in_progress')!.getTime() > when.getTime());
      const parts = 8200 + Math.floor(rng() * 38000);
      const labour = 1800 + Math.floor(rng() * 3500);
      const tax = Math.round((parts + labour) * 0.18);
      db.estimates.push({
        id: `est_${db.counters.estimate}`,
        estimate_number: `EST-${year}-${String(db.counters.estimate++).padStart(6, '0')}`,
        complaint_id: complaintId,
        dealership_id: dealershipId,
        branch_id: branch.id,
        submitted_by: dealerUserId,
        line_items: [
          { description: catCode === 'motor_malfunction' ? 'Drive motor assembly' : 'Faulty sensor / module', type: 'part', quantity: 1, unit_price: parts },
          { description: 'Diagnostic and replacement labour', type: 'labour', quantity: 1, unit_price: labour },
        ],
        parts_amount: parts,
        labour_amount: labour,
        tax_amount: tax,
        total_amount: parts + labour + tax,
        status: approvedAfter ? 'approved' : 'submitted',
        is_warranty_covered: false,
        valid_until: iso(addDays(when, 14)),
        customer_remarks: approvedAfter ? 'Approved. Please proceed.' : undefined,
        decided_at: approvedAfter ? iso(addMinutes(when, 900)) : undefined,
        created_at: iso(when),
      });
    }

    const resolvedVisited = visited.has('resolved_by_dealership') || visited.has('resolved_by_manufacturer');
    if (resolvedVisited) {
      const when = (t('resolved_by_dealership') ?? t('resolved_by_manufacturer'))!;
      db.repairRecords.push({
        id: `rr_${db.repairRecords.length + 1}`,
        complaint_id: complaintId,
        dealership_id: dealershipId,
        branch_id: branch.id,
        technician_name: rng() > 0.5 ? 'Suresh K.' : 'Fakruddin A.',
        work_performed: catCode.includes('battery')
          ? 'Replaced the affected battery module, performed BMS calibration and completed three full charge-discharge cycles as per the technical bulletin.'
          : catCode.includes('charg') || catCode === 'charging_port_damage'
            ? 'Replaced the charging port assembly, updated the OBC firmware and verified AC and DC charging.'
            : 'Carried out the approved repair, updated vehicle software to the latest release and completed a 20 km road test.',
        parts_replaced: catCode.includes('battery') ? 'Battery module, thermal pad' : catCode.includes('charg') ? 'Charging port assembly, seal kit' : 'Sensor module, software update',
        started_at: iso(addMinutes(when, -220)),
        completed_at: iso(when),
        is_warranty: visited.has('manufacturer_approved') || scenarioName === 'mfr_resolved',
        road_test_done: true,
        next_service_due: iso(addDays(when, 180)),
        created_by: dealerUserId,
        created_at: iso(when),
      });
    }

    if (complaint.status === 'closed' && db.feedback.length < 18) {
      const closedAt = t('closed') ?? cursor;
      const rating = FEEDBACK_RATINGS[db.feedback.length] ?? 4;
      db.feedback.push({
        id: `fb_${db.feedback.length + 1}`,
        complaint_id: complaintId,
        customer_id: customerId,
        rating,
        comments: FEEDBACK_COMMENTS[db.feedback.length % FEEDBACK_COMMENTS.length],
        tags: rating >= 4 ? ['quick_fix', 'clear_updates'] : ['polite_staff'],
        created_at: iso(addMinutes(closedAt, 120)),
      });
    }

    if (visited.has('in_progress') && rng() > 0.6) {
      db.internalNotes.push({
        id: `note_${db.internalNotes.length + 1}`,
        complaint_id: complaintId,
        author_id: dealerUserId,
        org_type: 'dealership',
        body: rng() > 0.5 ? 'Customer is sensitive about vehicle downtime — prioritise the part allocation and arrange pickup once ready.' : 'Technician confirmed the fault matches the technical bulletin. Keep the old part for warranty inspection.',
        created_at: iso(addMinutes(t('in_progress') ?? cursor, 45)),
      });
    }

    if (visited.has('acknowledged') && customer.preferred_language === 'ta') {
      // Localised service acknowledgement already reflected in status timeline.
    }
  });

  function ensureConversation(complaintId: string, scope: 'customer_dealership' | 'dealership_manufacturer' | 'customer_manufacturer', createdBy: string) {
    let conv = db.conversations.find((c) => c.complaint_id === complaintId && c.scope === scope);
    if (!conv) {
      conv = { id: `conv_${db.conversations.length + 1}`, complaint_id: complaintId, scope, created_at: iso(cursorSafe(complaintId)), updated_at: iso(cursorSafe(complaintId)) };
      db.conversations.push(conv);
      db.messages.push({ id: `msg_${db.messages.length + 1}`, conversation_id: conv.id, sender_id: createdBy, kind: 'system', body: `Conversation opened for ${db.complaints.find((c) => c.id === complaintId)?.complaint_number ?? 'complaint'}`, read_by: [createdBy], created_at: iso(cursorSafe(complaintId)) });
    }
    return conv;
  }

  function cursorSafe(complaintId: string) {
    return db.history.find((h) => h.complaint_id === complaintId)?.created_at ? new Date(db.history.find((h) => h.complaint_id === complaintId)!.created_at) : new Date();
  }

  function reminders(status: ComplaintStatus) {
    return (['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'awaiting_customer_response', 'repair_completed'] as ComplaintStatus[]).includes(status);
  }

  // --------------------------------------------------------------- notifications
  const notif = (userId: string, kind: string, title: string, body: string, complaint?: Complaint, mins = 30, read = false) => {
    db.notifications.push({ id: `ntf_${db.notifications.length + 1}`, user_id: userId, kind, title, body, complaint_id: complaint?.id, is_read: read, created_at: iso(minsAgo(mins)) });
  };

  const recentCmp = [...db.complaints].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  recentCmp.slice(0, 8).forEach((c, i) => {
    notif('u_cust_1', 'status_changed', `Complaint ${c.complaint_number} updated`, `Status: ${STATUS_META[c.status].label}`, c, 20 + i * 47, i > 2);
  });
  db.complaints.filter((c) => c.customer_id === 'u_cust_1' && c.status === 'resolved_by_dealership').slice(0, 2).forEach((c, i) => {
    notif('u_cust_1', 'complaint_resolved', `Complaint ${c.complaint_number} resolved`, 'Please confirm the resolution or reopen the complaint if the issue persists.', c, 10 + i * 30, false);
  });
  if (db.complaints.some((c) => c.customer_id === 'u_cust_1' && c.status === 'awaiting_customer_response')) {
    notif('u_cust_1', 'repair_estimate', 'Repair estimate awaiting your approval', 'Review the estimate and approve or reject it from the complaint screen.', db.complaints.find((c) => c.customer_id === 'u_cust_1' && c.status === 'awaiting_customer_response'), 15, false);
  }
  recentCmp.slice(0, 6).forEach((c, i) => {
    const dealer = c.current_dealership_id === 'd_cbe' ? 'u_dealer_cbe' : c.current_dealership_id === 'd_chn' ? 'u_dealer_chn' : 'u_dealer_blr';
    notif(dealer, 'complaint_submitted', `New complaint ${c.complaint_number}`, c.title, c, 15 + i * 35, i > 2);
  });
  db.complaints.filter((c) => c.status === 'escalated_to_manufacturer' || c.status === 'under_manufacturer_review').slice(0, 4).forEach((c, i) => {
    notif('u_mfr_1', 'manufacturer_escalation', `Escalation on ${c.complaint_number}`, c.title, c, 25 + i * 50, i > 1);
  });
  db.complaints.filter((c) => c.escalation_level >= 1).slice(0, 3).forEach((c, i) => {
    notif('u_admin', 'manufacturer_escalation', `Escalated complaint ${c.complaint_number}`, `${c.title} — currently ${STATUS_META[c.status].label}`, c, 40 + i * 70, i > 0);
  });
  notif('u_admin', 'sla_breach', 'SLA breach: unacknowledged critical complaints', 'Two complaints are past their acknowledgement deadline.', undefined, 8, false);
  notif('u_dealer_cbe', 'new_message', 'New message from customer', 'Please check the latest message on your open complaint.', recentCmp[0], 5, false);
  notif('u_mfr_1', 'account', 'Dealership registration pending approval', 'Sakthi EV Motors — Salem is awaiting approval.', undefined, 4000, true);

  // ----------------------------------------------------------------- audit logs
  const audit = (actorId: string, action: string, entity: string, entityId: string, reason: string, hoursAgo: number, before?: unknown, after?: unknown) => {
    db.auditLogs.push({ id: `aud_${db.auditLogs.length + 1}`, actor_id: actorId, actor_name: profileById(actorId).full_name, actor_role: profileById(actorId).primary_role, action, entity_type: entity, entity_id: entityId, reason, before_data: before, after_data: after, created_at: iso(minsAgo(hoursAgo * 60)) });
  };
  audit('u_admin', 'approve_membership', 'organization_memberships', 'mem_d_cbe', 'Verified GSTIN and dealership agreement', 24 * 30, { status: 'pending' }, { status: 'active' });
  audit('u_admin', 'approve_membership', 'organization_memberships', 'mem_d_chn', 'Verified dealership documentation', 24 * 29, { status: 'pending' }, { status: 'active' });
  audit('u_admin', 'approve_membership', 'organization_memberships', 'mem_d_blr', 'Verified dealership documentation', 24 * 25, { status: 'pending' }, { status: 'active' });
  audit('u_admin', 'update_sla_rule', 'sla_rules', 'sla_3', 'Align high priority acknowledgement with revised service charter', 24 * 9, { ack_minutes: 480 }, { ack_minutes: 240 });
  audit('u_admin', 'verify_emergency_contact', 'emergency_contacts', 'ec_1', 'Verified national emergency number', 24 * 20, { is_verified: false }, { is_verified: true });
  audit('u_admin', 'update_vehicle_variant', 'vehicle_variants', 'vv_nexon-ev_3', 'Specs pending verification with manufacturer', 24 * 6, { specs_verified: false }, { specs_verified: false });
  audit('u_admin', 'ai_config_update', 'platform_settings', 'ai', 'Enable AI assist for pilot dealerships', 24 * 4, { enabled: false }, { enabled: true });
  const overdueC = db.complaints.find((c) => c.status === 'assigned_to_dealership' && c.first_acknowledged_at === null);
  if (overdueC) audit('u_admin', 'reassign_complaint', 'complaints', overdueC.id, 'Rebalancing workload to the nearest service centre', 10, { branch_id: null }, { branch_id: 'b_cbe' });
  audit('u_admin', 'grant_membership', 'organization_memberships', 'mem_mfr_1', 'Manufacturer onboarding approved', 24 * 45, null, { role: 'manufacturer_owner', status: 'active' });
  audit('u_admin', 'approve_dealership', 'dealerships', 'd_salem', 'Verified showroom licence and service bay capacity', 14, { status: 'pending_approval' }, { status: 'active' });

  // Scale evidence sizes so the demo workspace storage total is a clean 58.0 MB
  const attTotal = db.attachments.reduce((a, x) => a + x.size_bytes, 0);
  if (attTotal > 0) {
    const target = 58 * 1024 * 1024;
    db.attachments.forEach((a) => { a.size_bytes = Math.round((a.size_bytes * target) / attTotal); });
  }

  return db;
}

import type { Role } from './types';

/** Four dedicated sign-in portals — one per role. */
export type PortalKey = 'customer' | 'dealership' | 'manufacturer' | 'admin';

export interface PortalDef {
  key: PortalKey;
  role: Role;
  /** Route path of the portal login page. */
  path: string;
  /** Short portal name shown in chips and headers. */
  label: string;
  /** Document title. */
  title: string;
  /** Editorial headline on the photography panel. */
  heading: string;
  /** One-line explanation under the headline. */
  blurb: string;
  /** Heading above the sign-in form. */
  formHeading: string;
  /** Supporting line above the sign-in form. */
  formSub: string;
  /** Studio photograph used on the portal page. */
  photo: string;
  /** Whether self-service account creation is allowed on this portal. */
  allowRegister: boolean;
  /** Demo account ids (used only in demo workspace mode). */
  demoIds: string[];
  /** Short capability bullets shown on the photo panel. */
  bullets: string[];
  /** Access note shown for privileged portals. */
  accessNote?: string;
  /** Home route after sign-in. */
  home: string;
}

export const PORTALS: Record<PortalKey, PortalDef> = {
  customer: {
    key: 'customer',
    role: 'customer',
    path: '/login/customer',
    label: 'Owner Portal',
    title: 'Owner Portal · Tata EV Care',
    heading: 'Care for the electric vehicle you love to drive.',
    blurb: 'Report an issue in minutes, follow every service stage and confirm the fix — from one calm, personal workspace.',
    formHeading: 'Owner sign in',
    formSub: 'Access your vehicles, complaints and service history.',
    photo: '/vehicles/curvv-ev.jpg',
    allowRegister: true,
    demoIds: ['u_cust_1', 'u_cust_2', 'u_cust_3', 'u_cust_4'],
    bullets: ['Report with photos, video or a voice note', 'Live service timeline and chat', 'Approve estimates and confirm resolutions'],
    home: '/app/home',
  },
  dealership: {
    key: 'dealership',
    role: 'dealership_owner',
    path: '/login/dealership',
    label: 'Dealership Portal',
    title: 'Dealership Portal · Tata EV Care',
    heading: 'Every case, moving forward.',
    blurb: 'A focused service desk for authorised dealerships and branches — acknowledge, inspect, repair and escalate with full context.',
    formHeading: 'Dealership sign in',
    formSub: 'For approved dealership owners and branch managers.',
    photo: '/vehicles/nexon-ev.jpg',
    allowRegister: false,
    demoIds: ['u_dealer_cbe', 'u_dealer_chn', 'u_dealer_blr'],
    bullets: ['Complaint queue with SLA urgency', 'Inspections, estimates and resolutions', 'Escalate to the manufacturer with one click'],
    accessNote: 'Dealership accounts are created on request and activated after Super Admin approval of the organisation.',
    home: '/app/dealership',
  },
  manufacturer: {
    key: 'manufacturer',
    role: 'manufacturer_owner',
    path: '/login/manufacturer',
    label: 'Manufacturer Portal',
    title: 'Manufacturer Portal · Tata EV Care',
    heading: 'Clarity across the entire network.',
    blurb: 'Oversee dealership performance, warranty decisions and recurring defects with boardroom-quality analytics.',
    formHeading: 'Manufacturer sign in',
    formSub: 'For approved manufacturer (company owner) accounts.',
    photo: '/vehicles/harrier-ev.jpg',
    allowRegister: false,
    demoIds: ['u_mfr_1'],
    bullets: ['Network-wide complaint oversight', 'Warranty and spare-parts decisions', 'Model, component and regional analytics'],
    accessNote: 'Manufacturer accounts require organisation approval. Contact the platform owner to onboard a new manufacturer.',
    home: '/app/manufacturer',
  },
  admin: {
    key: 'admin',
    role: 'super_admin',
    path: '/login/admin',
    label: 'Admin Console',
    title: 'Super Admin Console · Tata EV Care',
    heading: 'Controlled access. Complete oversight.',
    blurb: 'Platform governance for Super Administrators — users, organisations, catalogue, SLAs and an immutable audit trail.',
    formHeading: 'Administrator sign in',
    formSub: 'Provisioned platform administrators only.',
    photo: '/vehicles/hero-dark.jpg',
    allowRegister: false,
    demoIds: ['u_admin'],
    bullets: ['Approve dealerships and manufacturers', 'Catalogue, SLA and escalation rules', 'Every override recorded in the audit log'],
    accessNote: 'Super Admin accounts are provisioned server-side by the platform owner. Self-registration is not available.',
    home: '/app/admin',
  },
};

export const PORTAL_KEYS: PortalKey[] = ['customer', 'dealership', 'manufacturer', 'admin'];

export function portalForRole(role: Role): PortalKey {
  if (role === 'dealership_owner') return 'dealership';
  if (role === 'manufacturer_owner') return 'manufacturer';
  if (role === 'super_admin') return 'admin';
  return 'customer';
}

export function isPortalKey(value: string | undefined): value is PortalKey {
  return value === 'customer' || value === 'dealership' || value === 'manufacturer' || value === 'admin';
}

export function portalLoginPath(role: Role): string {
  return PORTALS[portalForRole(role)].path;
}

import { ROLE_LABELS } from './catalog';
import type { Role } from './types';

/**
 * Client-side mirror of the server authorisation model.
 *
 * The authoritative enforcement lives in PostgreSQL (RLS policies + SECURITY
 * DEFINER RPCs: `can_access_complaint`, `is_staff_for_complaint`,
 * `transition_complaint` role checks, `auth_dealership_ids`, ...). This matrix
 * drives what the UI shows and the store re-validates every mutation with the
 * same rules, so a tampered client cannot escalate privileges.
 */
export type Permission =
  | 'complaint.raise'
  | 'complaint.view'
  | 'complaint.manage'
  | 'complaint.escalate'
  | 'complaint.resolve'
  | 'complaint.reassign'
  | 'complaint.override'
  | 'warranty.decide'
  | 'parts.decide'
  | 'vehicle.manage_own'
  | 'vehicle.verify'
  | 'inspection.manage'
  | 'estimate.create'
  | 'estimate.decide'
  | 'feedback.submit'
  | 'chat.participate'
  | 'notes.internal'
  | 'catalogue.manage'
  | 'org.approve'
  | 'users.manage'
  | 'sla.manage'
  | 'settings.manage'
  | 'audit.view'
  | 'reports.export'
  | 'analytics.view';

export const PERMISSION_LABELS: Record<Permission, string> = {
  'complaint.raise': 'Raise complaints',
  'complaint.view': 'View assigned complaints',
  'complaint.manage': 'Accept, inspect & update complaints',
  'complaint.escalate': 'Escalate to manufacturer',
  'complaint.resolve': 'Submit resolution reports',
  'complaint.reassign': 'Reassign complaints (audited)',
  'complaint.override': 'Override status (audited reason)',
  'warranty.decide': 'Approve/reject warranty claims',
  'parts.decide': 'Decide spare parts requests',
  'vehicle.manage_own': 'Register & manage own vehicles',
  'vehicle.verify': 'Verify vehicle registrations',
  'inspection.manage': 'Schedule & complete inspections',
  'estimate.create': 'Create repair estimates',
  'estimate.decide': 'Approve or reject estimates',
  'feedback.submit': 'Rate service & submit feedback',
  'chat.participate': 'Complaint conversations & chat',
  'notes.internal': 'Private internal staff notes',
  'catalogue.manage': 'Manage models, variants & categories',
  'org.approve': 'Approve dealerships & manufacturers',
  'users.manage': 'Suspend / reactivate accounts',
  'sla.manage': 'Configure SLA rules',
  'settings.manage': 'Manage platform settings & AI',
  'audit.view': 'View immutable audit logs',
  'reports.export': 'Generate PDF / CSV reports',
  'analytics.view': 'View analytics & trends',
};

const CUSTOMER: Permission[] = [
  'complaint.raise',
  'complaint.view',
  'vehicle.manage_own',
  'estimate.decide',
  'feedback.submit',
  'chat.participate',
];

const DEALERSHIP: Permission[] = [
  'complaint.view',
  'complaint.manage',
  'complaint.escalate',
  'complaint.resolve',
  'vehicle.verify',
  'inspection.manage',
  'estimate.create',
  'chat.participate',
  'notes.internal',
  'reports.export',
  'analytics.view',
];

const MANUFACTURER: Permission[] = [
  'complaint.view',
  'complaint.resolve',
  'warranty.decide',
  'parts.decide',
  'chat.participate',
  'notes.internal',
  'reports.export',
  'analytics.view',
  'estimate.decide',
];

/** Super Admin: every permission, all overrides require a written reason and are audited. */
const SUPER_ADMIN: Permission[] = Object.keys(PERMISSION_LABELS) as Permission[];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  customer: CUSTOMER,
  dealership_owner: DEALERSHIP,
  manufacturer_owner: MANUFACTURER,
  super_admin: SUPER_ADMIN,
};

export function hasPermission(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function roleLabel(role: Role): string {
  return ROLE_LABELS[role];
}

export const ALL_ROLES: Role[] = ['customer', 'dealership_owner', 'manufacturer_owner', 'super_admin'];

/** Access-control refresh helper for the Admin "Access control" matrix. */
export function permissionMatrixRows(): Array<{ permission: Permission; label: string; roles: Record<Role, boolean> }> {
  return (Object.keys(PERMISSION_LABELS) as Permission[]).map((permission) => ({
    permission,
    label: PERMISSION_LABELS[permission],
    roles: ALL_ROLES.reduce((acc, r) => {
      acc[r] = hasPermission(r, permission);
      return acc;
    }, {} as Record<Role, boolean>),
  }));
}

/** Emails granted Super Admin when running in Firebase-only (local workspace) mode. */
export function bootstrapAdminEmails(): string[] {
  return ((import.meta.env.VITE_SUPER_ADMIN_EMAILS as string | undefined) ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

import { STATUS_META } from './catalog';
import type { Complaint, ComplaintStatus, DemoDb, Priority, Role, StatusMeta } from './types';
import { contextFor, canAccessComplaint, useAppStore, type Ctx } from '@/store/useAppStore';

export function useCtx(): Ctx | null {
  const db = useAppStore((s) => s.db);
  const userId = useAppStore((s) => s.userId);
  const liveCtx = useAppStore((s) => s.liveCtx);
  return liveCtx ?? contextFor(db, userId);
}

export function useSession() {
  const db = useAppStore((s) => s.db);
  const userId = useAppStore((s) => s.userId);
  const liveCtx = useAppStore((s) => s.liveCtx);
  const mode = useAppStore((s) => s.mode);
  const ctx = liveCtx ?? contextFor(db, userId);
  const profile = ctx?.profile ?? null;
  const role: Role | null = ctx?.role ?? null;
  return { db, userId, ctx, profile, role, mode };
}

export function visibleComplaints(db: DemoDb, ctx: Ctx | null): Complaint[] {
  if (!ctx) return [];
  return db.complaints.filter((c) => canAccessComplaint(ctx, c, db) && c.status !== 'draft');
}

export function customerComplaints(db: DemoDb, userId: string): Complaint[] {
  return db.complaints.filter((c) => c.customer_id === userId);
}

export interface SlaInfo {
  state: 'met' | 'closed' | 'breached' | 'at_risk' | 'on_track' | 'none';
  label: string;
  detail: string;
  tone: 'emerald' | 'amber' | 'red' | 'slate' | 'blue';
  dueAt?: string | null;
  remainingMs?: number;
  ackOverdue: boolean;
  resolveOverdue: boolean;
}

export function slaInfo(c: Complaint, now = Date.now()): SlaInfo {
  const meta = STATUS_META[c.status];
  if (meta.is_terminal) {
    return { state: 'closed', label: 'Closed', detail: 'No active SLA', tone: 'slate', ackOverdue: false, resolveOverdue: false };
  }
  if (meta.is_resolved) {
    return { state: 'met', label: 'Awaiting confirmation', detail: 'Resolution delivered — customer confirmation pending', tone: 'emerald', ackOverdue: false, resolveOverdue: false };
  }
  const ackDue = c.sla_ack_due_at ? new Date(c.sla_ack_due_at).getTime() : null;
  const resolveDue = c.sla_resolve_due_at ? new Date(c.sla_resolve_due_at).getTime() : null;
  const ackOverdue = Boolean(ackDue && !c.first_acknowledged_at && ackDue < now);
  const resolveOverdue = Boolean(resolveDue && resolveDue < now);

  if (resolveOverdue) {
    return { state: 'breached', label: 'Resolution overdue', detail: `Resolution SLA breached ${relative(now - resolveDue!)} ago`, tone: 'red', dueAt: c.sla_resolve_due_at, remainingMs: resolveDue! - now, ackOverdue, resolveOverdue };
  }
  if (ackOverdue) {
    return { state: 'breached', label: 'Acknowledgement overdue', detail: `Not acknowledged — SLA breached ${relative(now - ackDue!)} ago`, tone: 'red', dueAt: c.sla_ack_due_at, remainingMs: ackDue! - now, ackOverdue, resolveOverdue };
  }
  if (ackDue && !c.first_acknowledged_at) {
    const remaining = ackDue - now;
    return {
      state: remaining < 60 * 60 * 1000 ? 'at_risk' : 'on_track',
      label: remaining < 60 * 60 * 1000 ? 'Ack due soon' : 'Awaiting acknowledgement',
      detail: `Acknowledge ${relative(remaining)}`,
      tone: remaining < 60 * 60 * 1000 ? 'amber' : 'blue',
      dueAt: c.sla_ack_due_at,
      remainingMs: remaining,
      ackOverdue: false,
      resolveOverdue: false,
    };
  }
  if (resolveDue) {
    const remaining = resolveDue - now;
    return {
      state: remaining < 8 * 60 * 60 * 1000 ? 'at_risk' : 'on_track',
      label: remaining < 8 * 60 * 60 * 1000 ? 'Resolution due soon' : 'On track',
      detail: `Resolve ${relative(remaining)}`,
      tone: remaining < 8 * 60 * 60 * 1000 ? 'amber' : 'emerald',
      dueAt: c.sla_resolve_due_at,
      remainingMs: remaining,
      ackOverdue: false,
      resolveOverdue: false,
    };
  }
  return { state: 'none', label: 'No SLA', detail: 'No SLA configured for this priority', tone: 'slate', ackOverdue: false, resolveOverdue: false };
}

export function relative(ms: number): string {
  const abs = Math.abs(ms);
  if (abs < 60000) return `${Math.max(1, Math.round(abs / 1000))}s`;
  if (abs < 3600000) return `${Math.round(abs / 60000)}m`;
  if (abs < 86400000) return `${Math.floor(abs / 3600000)}h ${Math.round((abs % 3600000) / 60000)}m`;
  return `${Math.floor(abs / 86400000)}d ${Math.floor((abs % 86400000) / 3600000)}h`;
}

export function hoursBetween(a?: string | null, b?: string | null): number | null {
  if (!a || !b) return null;
  return (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
}

export function avgResolutionHours(complaints: Complaint[]): number | null {
  const values = complaints.map((c) => hoursBetween(c.submitted_at, c.resolved_at)).filter((v): v is number => v !== null && v >= 0);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function avgFirstResponseHours(complaints: Complaint[]): number | null {
  const values = complaints.map((c) => hoursBetween(c.submitted_at, c.first_acknowledged_at)).filter((v): v is number => v !== null && v >= 0);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function csatAverage(db: DemoDb, complaints: Complaint[]): number | null {
  const ids = new Set(complaints.map((c) => c.id));
  const ratings = db.feedback.filter((f) => ids.has(f.complaint_id)).map((f) => f.rating);
  if (ratings.length === 0) return null;
  return ratings.reduce((a, b) => a + b, 0) / ratings.length;
}

export function isOverdue(c: Complaint, now = Date.now()): boolean {
  return slaInfo(c, now).state === 'breached';
}

export function isOpen(c: Complaint): boolean {
  return STATUS_META[c.status].is_open;
}

export function countBy<T, K extends string>(items: T[], key: (t: T) => K): Record<K, number> {
  return items.reduce((acc, item) => {
    const k = key(item);
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {} as Record<K, number>);
}

export function modelName(db: DemoDb, modelId?: string | null): string {
  return db.models.find((m) => m.id === modelId)?.name ?? 'Unknown model';
}

export function variantName(db: DemoDb, variantId?: string | null): string {
  return db.variants.find((v) => v.id === variantId)?.name ?? '';
}

export function branchName(db: DemoDb, branchId?: string | null): string {
  return db.branches.find((b) => b.id === branchId)?.name ?? 'Unassigned';
}

export function dealershipName(db: DemoDb, dealershipId?: string | null): string {
  return db.dealerships.find((d) => d.id === dealershipId)?.name ?? 'Unassigned';
}

export function categoryName(db: DemoDb, categoryId: string): string {
  return db.categories.find((c) => c.id === categoryId)?.name ?? 'Other';
}

export function statusLabel(status: ComplaintStatus): string {
  return STATUS_META[status].label;
}

export function customerLabel(status: ComplaintStatus): string {
  return STATUS_META[status].customer_label;
}

export function toneForPriority(p: Priority): string {
  return p;
}

export function sortByUpdated<T extends { updated_at?: string; created_at: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => new Date(b.updated_at ?? b.created_at).getTime() - new Date(a.updated_at ?? a.created_at).getTime());
}

export interface MonthlyPoint {
  key: string;
  label: string;
  total: number;
  resolved: number;
  escalated: number;
  critical: number;
}

export function monthlyTrend(complaints: Complaint[], months = 12): MonthlyPoint[] {
  const out: MonthlyPoint[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-IN', { month: 'short' });
    const inMonth = complaints.filter((c) => c.created_at.slice(0, 7) === key && c.status !== 'draft');
    out.push({
      key,
      label,
      total: inMonth.length,
      resolved: inMonth.filter((c) => STATUS_META[c.status].is_resolved).length,
      escalated: inMonth.filter((c) => c.escalation_level > 0).length,
      critical: inMonth.filter((c) => c.priority === 'critical' || c.priority === 'emergency').length,
    });
  }
  return out;
}

export function statusBreakdownMeta(): StatusMeta[] {
  return Object.values(STATUS_META);
}

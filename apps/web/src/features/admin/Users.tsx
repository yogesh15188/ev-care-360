import * as React from 'react';
import { toast } from 'sonner';
import { Ban, CheckCircle2, Download, Eye, Search, ShieldCheck, ShieldOff, Users as UsersIcon } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { ROLE_LABELS } from '@/lib/catalog';
import { ALL_ROLES, permissionMatrixRows } from '@/lib/access';
import { Check, Minus } from 'lucide-react';
import { cn, formatNumber, maskEmail, maskPhone, timeAgo } from '@/lib/utils';
import { exportCsv } from '@/lib/export';
import type { Role } from '@/lib/types';
import { Avatar, Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { EmptyState, PageHeader, StatCard } from '@/components/shared';

const ROLE_DOT: Record<Role, string> = {
  customer: 'bg-primary',
  dealership_owner: 'bg-cyan-500',
  manufacturer_owner: 'bg-violet-500',
  super_admin: 'bg-emerald-500',
};

export default function AdminUsers() {
  const { db, ctx } = useSession();
  const adminSetUserActive = useAppStore((s) => s.adminSetUserActive);
  const [query, setQuery] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<'all' | Role>('all');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'suspended'>('all');
  const [action, setAction] = React.useState<{ userId: string; activate: boolean } | null>(null);
  const [reason, setReason] = React.useState('');

  if (!ctx) return null;

  const users = db.profiles.filter((p) => {
    const q = query.trim().toLowerCase();
    if (q && ![p.full_name, p.email, p.phone, p.city ?? ''].join(' ').toLowerCase().includes(q)) return false;
    if (roleFilter !== 'all' && p.primary_role !== roleFilter) return false;
    if (statusFilter === 'active' && !p.is_active) return false;
    if (statusFilter === 'suspended' && p.is_active) return false;
    return true;
  });

  const complaintsFor = (userId: string) => db.complaints.filter((c) => c.customer_id === userId).length;
  const vehiclesFor = (userId: string) => db.vehicles.filter((v) => v.owner_id === userId).length;

  const applyAction = () => {
    if (!action) return;
    try {
      adminSetUserActive(action.userId, action.activate, reason);
      toast.success(action.activate ? 'Account reactivated' : 'Account suspended');
      setAction(null);
      setReason('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Identity & access"
        title="User management"
        description="All accounts on the platform. Privileged roles are stored in PostgreSQL memberships — never in client-editable claims."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              exportCsv(
                'ev-care-360-users',
                db.profiles.map((p) => ({
                  id: p.id,
                  name: p.full_name,
                  email: p.email,
                  phone: p.phone,
                  role: p.primary_role,
                  city: p.city ?? '',
                  state: p.state ?? '',
                  is_active: p.is_active ? 'yes' : 'no',
                  mfa: p.mfa_enrolled ? 'yes' : 'no',
                  created_at: p.created_at,
                })),
              )
            }
          >
            <Download /> Export users
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total accounts" value={formatNumber(db.profiles.length)} icon={<UsersIcon />} hint="All roles" />
        <StatCard label="Customers" value={db.profiles.filter((p) => p.primary_role === 'customer').length} icon={<CheckCircle2 />} tone="primary" hint="Self-registered" />
        <StatCard label="Privileged accounts" value={db.profiles.filter((p) => p.primary_role !== 'customer').length} icon={<ShieldCheck />} tone="violet" hint="MFA enforced" />
        <StatCard label="Suspended" value={db.profiles.filter((p) => !p.is_active).length} icon={<Ban />} tone={db.profiles.some((p) => !p.is_active) ? 'red' : 'slate'} hint="Access revoked" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/70 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search name, email, phone, city…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Select className="w-[170px]" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}>
            <option value="all">All roles</option>
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </Select>
          <Select className="w-[150px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
            <option value="all">Any status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </Select>
        </div>

        {users.length === 0 ? (
          <EmptyState className="m-5 border-0" icon={<UsersIcon />} title="No users match" description="Try a different search or filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-border/70 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">User</th>
                  <th className="px-4 py-2.5 font-semibold">Role</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Vehicles</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Complaints</th>
                  <th className="px-4 py-2.5 font-semibold">Security</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {users.map((u) => {
                  const isSelf = u.id === ctx.userId;
                  return (
                    <tr key={u.id} className={cn('transition-colors hover:bg-muted/40', !u.is_active && 'opacity-60')}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={u.full_name} className="size-9 text-[11px]" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-medium">
                              {u.full_name}
                              {isSelf && <Badge variant="outline" className="px-1.5 py-0 text-[9px]">You</Badge>}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">{u.email}</p>
                            <p className="text-[11px] text-muted-foreground">{maskPhone(u.phone)} · {[u.city, u.state].filter(Boolean).join(', ') || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] font-semibold">
                          <span className={cn('size-1.5 rounded-full', ROLE_DOT[u.primary_role])} /> {ROLE_LABELS[u.primary_role]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center tabular-nums">{u.primary_role === 'customer' ? vehiclesFor(u.id) : '—'}</td>
                      <td className="px-4 py-3 text-center tabular-nums">{complaintsFor(u.id)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={u.is_active ? 'success' : 'danger'}>{u.is_active ? 'Active' : 'Suspended'}</Badge>
                          <Badge variant={u.mfa_enrolled ? 'outline' : 'warning'}>{u.mfa_enrolled ? 'MFA' : 'No MFA'}</Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="View activity"
                            onClick={() => toast.info(`${u.full_name}: ${vehiclesFor(u.id)} vehicles, ${complaintsFor(u.id)} complaints, joined ${timeAgo(u.created_at)}`)}
                          >
                            <Eye />
                          </Button>
                          {!isSelf && (
                            u.is_active ? (
                              <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10" onClick={() => { setAction({ userId: u.id, activate: false }); setReason(''); }}>
                                <ShieldOff /> Suspend
                              </Button>
                            ) : (
                              <Button size="sm" variant="ghost" className="text-emerald-600 hover:bg-emerald-500/10" onClick={() => { setAction({ userId: u.id, activate: true }); setReason(''); }}>
                                <CheckCircle2 /> Reactivate
                              </Button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-border/70 px-4 py-3 text-[11px] text-muted-foreground">
          Contact details shown to Super Admins are additionally masked in audit logs. Role changes and suspensions always require a written reason and are recorded permanently.
        </p>
      </Card>

      {/* Access-control matrix: single view of what each role may do */}
      <Card className="mt-6 overflow-hidden">
        <div className="border-b border-border/70 p-4">
          <h2 className="font-display text-base font-semibold">Role permissions matrix</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Enforced by UI route guards, store-level validation and (for live backends) PostgreSQL RLS policies + RPC role checks. Super Admin overrides always require a written, audited reason.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border/70 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2.5 font-semibold">Permission</th>
                {ALL_ROLES.map((r) => (
                  <th key={r} className="px-3 py-2.5 text-center font-semibold">{ROLE_LABELS[r]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {permissionMatrixRows().map((row) => (
                <tr key={row.permission} className="hover:bg-muted/40">
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{row.label}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{row.permission}</p>
                  </td>
                  {ALL_ROLES.map((r) => (
                    <td key={r} className="px-3 py-2.5 text-center">
                      {row.roles[r] ? (
                        <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"><Check className="size-3.5" /></span>
                      ) : (
                        <span className="inline-flex size-6 items-center justify-center rounded-full bg-muted text-muted-foreground/50"><Minus className="size-3.5" /></span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={action !== null} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{action?.activate ? 'Reactivate account' : 'Suspend account'}</DialogTitle>
            <DialogDescription>
              {action?.activate
                ? 'The user regains access immediately and suspended memberships are restored.'
                : 'The user loses access immediately, including organisation memberships. A written reason is mandatory and audited.'}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="rounded-xl bg-muted/40 p-3.5 text-sm">
              <p className="font-medium">{db.profiles.find((p) => p.id === action?.userId)?.full_name}</p>
              <p className="text-xs text-muted-foreground">{maskEmail(db.profiles.find((p) => p.id === action?.userId)?.email)} · {ROLE_LABELS[db.profiles.find((p) => p.id === action?.userId)?.primary_role ?? 'customer']}</p>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Reason <span className="text-destructive">*</span></span>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                placeholder="e.g. Repeated fraudulent complaints verified by investigation."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button variant={action?.activate ? 'success' : 'destructive'} onClick={applyAction}>
              {action?.activate ? 'Reactivate account' : 'Suspend account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

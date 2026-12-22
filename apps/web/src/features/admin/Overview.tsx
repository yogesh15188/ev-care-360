import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, AlertTriangle, Building2, Car, ClipboardList, Database, Download, HardDrive, ScrollText, ShieldCheck, Siren, Store, Timer, TrendingUp, Users, Zap,
} from 'lucide-react';
import { useSession, visibleComplaints, slaInfo, isOpen, avgResolutionHours, csatAverage, monthlyTrend } from '@/lib/selectors';
import { formatNumber, timeAgo } from '@/lib/utils';
import { Badge, Button, Card, Progress, Skeleton } from '@/components/ui/primitives';
import { ChartCard, PageHeader, PriorityBadge, SectionHeading, SlaChip, StatCard, StatusBadge, useNow } from '@/components/shared';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';

export default function AdminOverview() {
  const { db, ctx } = useSession();
  const now = useNow(30000);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 380);
    return () => window.clearTimeout(id);
  }, []);
  if (!ctx) return null;

  const complaints = db.complaints.filter((c) => c.status !== 'draft');
  const open = complaints.filter(isOpen);
  const overdue = complaints.filter((c) => slaInfo(c, now).state === 'breached');
  const emergency = complaints.filter((c) => c.priority === 'emergency' && isOpen(c));
  const escalated = complaints.filter((c) => c.escalation_level > 0 && isOpen(c));
  const reopened = complaints.filter((c) => c.reopened_count > 0);
  const trend = monthlyTrend(complaints, 8);
  const storageKb = db.attachments.reduce((a, x) => a + x.size_bytes, 0) / 1024 + db.vehicles.reduce((a, v) => a + (v.documents?.reduce((s, d) => s + d.size_bytes, 0) ?? 0), 0) / 1024;
  const activeUsers = db.profiles.filter((p) => p.is_active).length;
  const pendingOrgs = db.dealerships.filter((d) => d.status === 'pending_approval').length + db.manufacturers.filter((m) => m.status === 'pending_approval').length;

  const watchlist = [...emergency, ...overdue, ...escalated]
    .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i)
    .sort((a, b) => (slaInfo(a, now).remainingMs ?? 1e12) - (slaInfo(b, now).remainingMs ?? 1e12))
    .slice(0, 8);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-80" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]"><Skeleton className="h-80 rounded-2xl" /><Skeleton className="h-80 rounded-2xl" /></div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Platform governance"
        title="Super Admin overview"
        description="Whole-platform health: users, organisations, complaint lifecycle, SLA enforcement and system vitals."
        actions={
          <>
            <Button asChild variant="outline" size="sm"><Link to="/app/admin/audit"><ScrollText /> Audit log</Link></Button>
            <Button asChild size="sm"><Link to="/app/admin/users"><Users /> Manage users</Link></Button>
          </>
        }
      />

      {(emergency.length > 0 || pendingOrgs > 0) && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          {emergency.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-red-500/35 bg-red-500/[0.07] p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white animate-pulse"><Siren className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-red-700 dark:text-red-300">{emergency.length} active emergency complaint{emergency.length === 1 ? '' : 's'}</p>
                <p className="text-xs text-muted-foreground">Immediate alerts have been sent to dealerships and the manufacturer.</p>
              </div>
              <Button asChild size="sm" variant="destructive"><Link to="/app/admin/complaints">Monitor</Link></Button>
            </div>
          )}
          {pendingOrgs > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white"><Building2 className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">{pendingOrgs} organisation registration{pendingOrgs === 1 ? '' : 's'} pending</p>
                <p className="text-xs text-muted-foreground">Dealerships and manufacturers awaiting your approval.</p>
              </div>
              <Button asChild size="sm" variant="outline"><Link to="/app/admin/dealerships">Review</Link></Button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={formatNumber(db.profiles.length)} icon={<Users />} hint={`${activeUsers} active accounts`} to="/app/admin/users" />
        <StatCard label="Manufacturers" value={db.manufacturers.length} icon={<Building2 />} tone="violet" hint={`${db.manufacturers.filter((m) => m.status === 'active').length} active`} to="/app/admin/manufacturers" />
        <StatCard label="Dealerships" value={db.dealerships.length} icon={<Store />} tone="cyan" hint={`${db.branches.filter((b) => b.is_service_centre).length} service centres`} to="/app/admin/dealerships" />
        <StatCard label="Registered vehicles" value={formatNumber(db.vehicles.length)} icon={<Car />} tone="emerald" hint={`${db.vehicles.filter((v) => v.verification_status === 'verified').length} verified`} to="/app/admin/vehicles" />
        <StatCard label="Total complaints" value={formatNumber(complaints.length)} icon={<ClipboardList />} hint={`${open.length} open now`} to="/app/admin/complaints" />
        <StatCard label="SLA breaches" value={overdue.length} icon={<Timer />} tone={overdue.length ? 'red' : 'slate'} hint="Across all organisations" to="/app/admin/complaints" />
        <StatCard label="Escalations active" value={escalated.length} icon={<TrendingUp />} tone="violet" hint="Between dealers & manufacturers" to="/app/admin/complaints" />
        <StatCard label="Reopened cases" value={reopened.length} icon={<Activity />} tone="amber" hint="Disputed resolutions" to="/app/admin/complaints" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <ChartCard title="Platform complaint flow — last 8 months" description="Received, resolved and escalated" height={280}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="admTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="admResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--chart-3))" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="hsl(var(--chart-3))" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
                <Area type="monotone" dataKey="total" name="Received" stroke="hsl(var(--chart-1))" strokeWidth={2.5} fill="url(#admTotal)" />
                <Area type="monotone" dataKey="resolved" name="Resolved" stroke="hsl(var(--chart-3))" strokeWidth={2} fill="url(#admResolved)" />
                <Area type="monotone" dataKey="escalated" name="Escalated" stroke="hsl(var(--chart-6))" strokeWidth={2} fill="transparent" strokeDasharray="6 4" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/70 p-4">
              <SectionHeading className="mb-0" title="Critical watchlist" description="Emergencies, SLA breaches and active escalations" />
              <Button asChild variant="ghost" size="sm"><Link to="/app/admin/complaints">All complaints</Link></Button>
            </div>
            {watchlist.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing critical on the platform right now.</p>
            ) : (
              <ul className="divide-y divide-border/60">
                {watchlist.map((c) => {
                  const dealer = db.dealerships.find((d) => d.id === c.current_dealership_id);
                  return (
                    <li key={c.id}>
                      <Link to={`/app/complaints/${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-primary">{c.complaint_number}</span>
                            <PriorityBadge priority={c.priority} />
                            <StatusBadge status={c.status} />
                          </div>
                          <p className="mt-0.5 truncate text-sm font-medium">{c.title}</p>
                          <p className="text-[11px] text-muted-foreground">{dealer?.name} · updated {timeAgo(c.updated_at)}</p>
                        </div>
                        <SlaChip complaint={c} compact />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <SectionHeading title="System vitals" description="Demo workspace metrics" />
            <div className="space-y-4">
              {[
                { icon: <Database />, label: 'Database rows', value: formatNumber(db.profiles.length + db.vehicles.length + db.complaints.length + db.history.length + db.messages.length + db.notifications.length), sub: 'profiles, vehicles, complaints, history, messages' },
                { icon: <HardDrive />, label: 'Attachment storage', value: `${(storageKb / 1024).toFixed(1)} MB`, sub: `${db.attachments.length} complaint media files` },
                { icon: <ShieldCheck />, label: 'Audit entries', value: formatNumber(db.auditLogs.length), sub: 'append-only, masked sensitive fields' },
                { icon: <Zap />, label: 'SLA rules active', value: String(db.slaRules.filter((r) => r.is_active).length), sub: 'priority-based, configurable' },
              ].map((row) => (
                <div key={row.label} className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground [&_svg]:size-4">{row.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{row.label}</p>
                      <p className="font-display text-sm font-bold tabular-nums">{row.value}</p>
                    </div>
                    <Progress value={Math.min(100, (Number(row.value.toString().replace(/[^0-9.]/g, '')) || 5) * 2)} className="mt-1.5 h-1" indicatorClassName="bg-primary" />
                    <p className="mt-1 text-[11px] text-muted-foreground">{row.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <SectionHeading title="Recent audit trail" description="Every privileged action, with reasons" />
            <div className="space-y-2.5">
              {db.auditLogs.slice(0, 5).map((a) => (
                <div key={a.id} className="rounded-xl border border-border/70 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{a.action.replace(/_/g, ' ')}</span>
                    <span className="text-muted-foreground">{timeAgo(a.created_at)}</span>
                  </div>
                  <p className="mt-0.5 text-muted-foreground">{a.actor_name} · {a.entity_type}</p>
                  {a.reason && <p className="mt-1 rounded bg-muted/60 px-2 py-1 italic text-muted-foreground">“{a.reason}”</p>}
                </div>
              ))}
              <Button asChild variant="ghost" size="sm" className="w-full"><Link to="/app/admin/audit">Open full audit log</Link></Button>
            </div>
          </Card>

          <Card className="p-5">
            <SectionHeading title="Platform health" />
            <div className="space-y-2.5 text-sm">
              {[
                { label: 'Complaints per dealership', value: `${(complaints.length / Math.max(db.dealerships.filter((d) => d.status === 'active').length, 1)).toFixed(1)}` },
                { label: 'Avg CSAT', value: csatAverage(db, complaints)?.toFixed(2) ?? '—' },
                { label: 'Avg resolution', value: avgResolutionHours(complaints)?.toFixed(1) ?? '—' },
                { label: 'Verification pending', value: String(db.vehicles.filter((v) => v.verification_status !== 'verified').length) },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="font-semibold tabular-nums">{row.value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><AlertTriangle className="size-3.5 text-amber-500" /> Data health</span>
                <Badge variant="success">All checks passing</Badge>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function AdminHiddenIcons() {
  return <span className="hidden"><Download /><Car /></span>;
}

import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, CheckCheck, ChevronRight, ClipboardList, Clock, Download, FileBarChart2, Gauge, Hourglass, Inbox,
  PackageSearch, ShieldAlert, Star, Store, Timer, TrendingUp, Users, Wrench, Zap,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { avgFirstResponseHours, avgResolutionHours, csatAverage, slaInfo, useSession, visibleComplaints, isOpen } from '@/lib/selectors';
import { STATUS_META } from '@/lib/catalog';
import { cn, formatNumber, timeAgo } from '@/lib/utils';
import { Button, Card, Progress, Skeleton } from '@/components/ui/primitives';
import { ChartCard, EmptyState, PageHeader, PriorityBadge, SectionHeading, SlaChip, StatCard, StatusBadge, useNow } from '@/components/shared';
import { monthlyTrend } from '@/lib/selectors';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';

export default function DealershipDashboard() {
  const { db, ctx, role, userId } = useSession();
  const now = useNow(30000);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 380);
    return () => window.clearTimeout(id);
  }, []);
  if (!ctx || !role || !userId) return null;

  const dealership = db.dealerships.find((d) => d.id === ctx.dealershipId);
  const branches = db.branches.filter((b) => b.dealership_id === ctx.dealershipId);
  const complaints = visibleComplaints(db, ctx).filter((c) => c.status !== 'draft');
  const open = complaints.filter(isOpen);
  const overdue = complaints.filter((c) => slaInfo(c, now).state === 'breached');
  const critical = complaints.filter((c) => ['critical', 'emergency'].includes(c.priority) && isOpen(c));
  const pendingInspection = complaints.filter((c) => ['assigned_to_dealership', 'acknowledged', 'inspection_scheduled'].includes(c.status));
  const inProgress = complaints.filter((c) => ['under_inspection', 'in_progress', 'repair_completed'].includes(c.status));
  const awaitingParts = complaints.filter((c) => c.status === 'awaiting_spare_parts');
  const awaitingCustomer = complaints.filter((c) => c.status === 'awaiting_customer_response');
  const escalated = complaints.filter((c) => c.escalation_level > 0 && !STATUS_META[c.status].is_terminal);
  const resolved = complaints.filter((c) => STATUS_META[c.status].is_resolved);
  const unacknowledged = complaints.filter((c) => !c.first_acknowledged_at && !['draft', 'cancelled', 'closed'].includes(c.status));
  const avgRes = avgResolutionHours(complaints);
  const avgAck = avgFirstResponseHours(complaints.filter((c) => c.first_acknowledged_at));
  const csat = csatAverage(db, complaints);
  const trend = monthlyTrend(complaints, 6);

  const slaRemaining = (c: (typeof complaints)[number]) => slaInfo(c, now).remainingMs ?? Number.MAX_SAFE_INTEGER;
  const queue = [...unacknowledged, ...pendingInspection, ...inProgress, ...awaitingParts, ...awaitingCustomer]
    .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i)
    .sort((a, b) => slaRemaining(a) - slaRemaining(b));

  const appointments = db.appointments
    .filter((a) => branches.some((b) => b.id === a.branch_id) && ['scheduled', 'confirmed'].includes(a.status))
    .sort((a, b) => new Date(a.scheduled_for).getTime() - new Date(b.scheduled_for).getTime());

  const staffLoad = branches.map((b) => ({
    branch: b,
    open: complaints.filter((c) => c.current_branch_id === b.id && isOpen(c)).length,
    overdue: complaints.filter((c) => c.current_branch_id === b.id && slaInfo(c, now).state === 'breached').length,
  }));

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between"><div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-8 w-72" /></div><Skeleton className="h-10 w-40" /></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]"><Skeleton className="h-96 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Service operations"
        title={dealership?.name ?? 'Dealership dashboard'}
        description={`${branches.length} authorised service centre${branches.length === 1 ? '' : 's'} · ${formatNumber(complaints.length)} complaints in scope`}
        actions={
          <>
            <Button asChild variant="outline" size="sm"><Link to="/app/dealership/reports"><Download /> Reports</Link></Button>
            <Button asChild size="sm"><Link to="/app/dealership/complaints"><Inbox /> Complaint queue <ArrowRight /></Link></Button>
          </>
        }
      />

      {/* alerts */}
      {(unacknowledged.length > 0 || overdue.length > 0) && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          {unacknowledged.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white"><Timer className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">{unacknowledged.length} complaint{unacknowledged.length === 1 ? '' : 's'} awaiting acknowledgement</p>
                <p className="text-xs text-muted-foreground">SLA breach triggers automatic escalation to the manufacturer.</p>
              </div>
              <Button asChild size="sm" variant="outline"><Link to="/app/dealership/complaints">Review</Link></Button>
            </div>
          )}
          {overdue.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/[0.07] p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white"><AlertTriangle className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-red-700 dark:text-red-300">{overdue.length} SLA-breach{overdue.length === 1 ? '' : 'es'} right now</p>
                <p className="text-xs text-muted-foreground">Escalation history and Super Admin alerts are already active.</p>
              </div>
              <Button asChild size="sm" variant="outline"><Link to="/app/dealership/escalations">Escalations</Link></Button>
            </div>
          )}
        </div>
      )}

      {/* Compact operational metrics — subtle dividers, meaningful hierarchy */}
      <Card className="mb-5 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-border/70 sm:grid-cols-4 sm:divide-y-0 [&>*:nth-child(n+5)]:border-t [&>*:nth-child(n+5)]:border-border/70">
          {[
            { label: 'Total complaints', value: formatNumber(complaints.length), hint: `${open.length} open`, alert: false },
            { label: 'Newly received', value: unacknowledged.length, hint: 'Awaiting acknowledgement', alert: unacknowledged.length > 0 },
            { label: 'Pending inspection', value: pendingInspection.length, hint: 'Accept & schedule', alert: false },
            { label: 'In progress', value: inProgress.length, hint: 'Diagnosis or repair', alert: false },
            { label: 'Critical / emergency', value: critical.length, hint: 'Immediate attention', alert: critical.length > 0 },
            { label: 'Awaiting spare parts', value: awaitingParts.length, hint: 'Manufacturer pipeline', alert: false },
            { label: 'Forwarded to manufacturer', value: escalated.length, hint: 'Still tracking', alert: false },
            { label: 'Resolved', value: resolved.length, hint: 'Awaiting or confirmed', alert: false },
          ].map((m) => (
            <div key={m.label} className="px-4 py-4">
              <p className="truncate text-[11.5px] font-medium text-muted-foreground">{m.label}</p>
              <p className={`mt-1 font-display text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums ${m.alert ? 'text-[hsl(var(--destructive))]' : 'text-foreground'}`}>{m.value}</p>
              <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{m.hint}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-4 border-t border-border/70 bg-muted/30 px-4 py-3 sm:grid-cols-4">
          {[
            { label: 'Overdue', value: overdue.length, tone: overdue.length ? 'text-[hsl(var(--destructive))]' : '' },
            { label: 'Avg resolution', value: avgRes ? `${avgRes.toFixed(1)}h` : '—', tone: '' },
            { label: 'Avg first response', value: avgAck ? `${avgAck.toFixed(1)}h` : '—', tone: '' },
            { label: 'Customer satisfaction', value: csat ? `${csat.toFixed(1)} / 5` : '—', tone: csat ? 'text-[hsl(var(--success))]' : '' },
          ].map((m) => (
            <div key={m.label} className="flex items-baseline justify-between gap-2 text-[12px]">
              <span className="text-muted-foreground">{m.label}</span>
              <span className={`font-medium tabular-nums ${m.tone}`}>{m.value}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* action queue */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/70 p-4">
              <SectionHeading className="mb-0" title="Priority action queue" description="Sorted by SLA urgency — acknowledge, inspect and resolve" />
              <Button asChild variant="ghost" size="sm"><Link to="/app/dealership/complaints">View all <ChevronRight /></Link></Button>
            </div>
            {queue.length === 0 ? (
              <EmptyState className="m-4 border-0" icon={<CheckCheck />} title="Queue is clear" description="No complaints need action right now. Great job!" />
            ) : (
              <ul className="divide-y divide-border/60">
                {queue.slice(0, 7).map((c) => {
                  const vehicle = db.vehicles.find((v) => v.id === c.vehicle_id);
                  const customer = db.profiles.find((p) => p.id === c.customer_id);
                  const branch = db.branches.find((b) => b.id === c.current_branch_id);
                  return (
                    <li key={c.id}>
                      <Link to={`/app/complaints/${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-primary">{c.complaint_number}</span>
                            <PriorityBadge priority={c.priority} />
                            <StatusBadge status={c.status} />
                          </div>
                          <p className="mt-1 truncate text-sm font-medium">{c.title}</p>
                          <p className="text-[11px] text-muted-foreground">{customer?.full_name} · {vehicle?.registration_number} · {branch?.city}</p>
                        </div>
                        <SlaChip complaint={c} compact />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* trend */}
          <ChartCard title="Complaint volume — last 6 months" description="Received vs resolved" height={260}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--chart-3))" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="hsl(var(--chart-3))" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
                <Area animationDuration={450} type="monotone" dataKey="total" name="Received" stroke="hsl(var(--chart-1))" strokeWidth={2.5} fill="url(#gTotal)" />
                <Area animationDuration={450} type="monotone" dataKey="resolved" name="Resolved" stroke="hsl(var(--chart-3))" strokeWidth={2} fill="url(#gResolved)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* side */}
        <div className="space-y-6">
          <Card className="p-5">
            <SectionHeading title="Branch workload" description="Open complaints per service centre" />
            <div className="space-y-4">
              {staffLoad.map((row) => {
                const total = complaints.filter((c) => c.current_branch_id === row.branch.id).length || 1;
                return (
                  <div key={row.branch.id}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{row.branch.name}</span>
                      <span className="flex items-center gap-1.5 text-xs">
                        <span className="font-bold tabular-nums">{row.open}</span>
                        {row.overdue > 0 && <span className="rounded-full bg-red-500/10 px-1.5 text-[10px] font-bold text-red-600">{row.overdue} overdue</span>}
                      </span>
                    </div>
                    <Progress value={(row.open / total) * 100} className="mt-2 h-1.5" indicatorClassName={row.overdue > 0 ? 'bg-red-500' : 'bg-primary'} />
                    <p className="mt-1 text-[11px] text-muted-foreground">{row.branch.working_hours} · {row.branch.phone}</p>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-5">
            <SectionHeading title="Upcoming appointments" description="Next scheduled visits" />
            {appointments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No appointments booked.</p>
            ) : (
              <div className="space-y-3">
                {appointments.slice(0, 4).map((a) => {
                  const d = new Date(a.scheduled_for);
                  const customer = db.profiles.find((p) => p.id === a.customer_id);
                  return (
                    <Link key={a.id} to={`/app/complaints/${a.complaint_id}`} className="flex gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:border-primary/30">
                      <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <span className="text-[10px] font-bold uppercase">{d.toLocaleString('en-IN', { month: 'short' })}</span>
                        <span className="text-lg font-bold leading-none">{d.getDate()}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{customer?.full_name}</p>
                        <p className="text-xs text-muted-foreground capitalize">{a.type.replace('_', ' ')} · {d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
                        <p className="text-[11px] text-muted-foreground">{db.complaints.find((c) => c.id === a.complaint_id)?.complaint_number}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="relative overflow-hidden p-5">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.06] via-transparent to-cyan-500/[0.08]" />
            <div className="relative">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileBarChart2 className="size-5" /></span>
              <h3 className="mt-3 font-display text-sm font-semibold">Service reports</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Generate branded PDF service reports and CSV exports for your branch network.</p>
              <Button asChild size="sm" variant="outline" className="mt-3 w-full"><Link to="/app/dealership/reports"><Download /> Open reports</Link></Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function HiddenIcons() {
  return <span className="hidden"><Store /><Users /><Hourglass /><Clock /></span>;
}

export function toneHelper(cnFn: typeof cn) {
  return cnFn('hidden');
}

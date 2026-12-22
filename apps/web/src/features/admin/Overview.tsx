import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, ArrowRight, ArrowUpRight, Building2, Car, CheckCircle2, ClipboardList, Database, HardDrive, ScrollText, ShieldCheck, Siren, Store, Timer, TrendingUp, Users, X,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { avgResolutionHours, csatAverage, isOpen, monthlyTrend, slaInfo, useSession } from '@/lib/selectors';
import { cn, formatNumber, timeAgo } from '@/lib/utils';
import { Button, Skeleton } from '@/components/ui/primitives';
import { PageHeader, PriorityBadge, StatusBadge, useNow } from '@/components/shared';
import type { Complaint } from '@/lib/types';

type WatchFilter = 'all' | 'emergency' | 'breached' | 'escalated';

const PRIORITY_WEIGHT: Record<string, number> = { emergency: 0, critical: 1, high: 2, medium: 3, low: 4 };

export default function AdminOverview() {
  const { db, ctx } = useSession();
  const now = useNow(30000);
  const [loading, setLoading] = React.useState(true);
  const [bannerDismissed, setBannerDismissed] = React.useState(false);
  const [watchFilter, setWatchFilter] = React.useState<WatchFilter>('all');
  const [series, setSeries] = React.useState({ received: true, resolved: true, escalated: true });

  React.useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 320);
    return () => window.clearTimeout(id);
  }, []);

  if (!ctx) return null;

  const complaints = db.complaints.filter((c) => c.status !== 'draft');
  const open = complaints.filter(isOpen);
  const breached = complaints.filter((c) => slaInfo(c, now).state === 'breached');
  const breachedIds = new Set(breached.map((c) => c.id));
  const emergency = complaints.filter((c) => c.priority === 'emergency' && isOpen(c));
  const escalated = complaints.filter((c) => c.escalation_level > 0 && isOpen(c));
  const reopened = complaints.filter((c) => c.reopened_count > 0);
  const emergencyIds = new Set(emergency.map((c) => c.id));
  const escalatedIds = new Set(escalated.map((c) => c.id));
  const trend = monthlyTrend(complaints, 8);

  const activeUsers = db.profiles.filter((p) => p.is_active).length;
  const activeManufacturers = db.manufacturers.filter((m) => m.status === 'active').length;
  const serviceCentres = db.branches.filter((b) => b.is_service_centre).length;
  const verifiedVehicles = db.vehicles.filter((v) => v.verification_status === 'verified').length;
  const verificationPending = db.vehicles.length - verifiedVehicles;

  const attachmentCount = db.attachments.length;
  const storageBytes = db.attachments.reduce((a, x) => a + x.size_bytes, 0);
  const storageMb = (storageBytes / 1024 / 1024).toFixed(1);
  const auditEntries = db.auditLogs.length;
  const activeSlaRules = db.slaRules.filter((r) => r.is_active).length;

  let databaseRows = 0;
  for (const value of Object.values(db)) {
    if (Array.isArray(value)) databaseRows += value.length;
  }

  const csat = csatAverage(db, complaints);
  const avgRes = avgResolutionHours(complaints);
  const complaintsPerDealership = db.dealerships.length ? (complaints.length / db.dealerships.length).toFixed(1) : '0.0';
  const dataHealthy = verificationPending === 0;

  /* ---------------------------------------------------------------- Watchlist */
  const watchPool = [...complaints]
    .filter((c) => emergencyIds.has(c.id) || breachedIds.has(c.id) || escalatedIds.has(c.id))
    .sort((a, b) => {
      const aBreach = breachedIds.has(a.id) ? 0 : 1;
      const bBreach = breachedIds.has(b.id) ? 0 : 1;
      const aEm = a.priority === 'emergency' ? 0 : 1;
      const bEm = b.priority === 'emergency' ? 0 : 1;
      if (aBreach !== bBreach) return aBreach - bBreach;
      if (aEm !== bEm) return aEm - bEm;
      const pw = (PRIORITY_WEIGHT[a.priority] ?? 9) - (PRIORITY_WEIGHT[b.priority] ?? 9);
      if (pw !== 0) return pw;
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });

  const filterFn: Record<WatchFilter, (c: Complaint) => boolean> = {
    all: () => true,
    emergency: (c) => c.priority === 'emergency',
    breached: (c) => breachedIds.has(c.id),
    escalated: (c) => c.escalation_level > 0,
  };
  const pills: Array<{ key: WatchFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: watchPool.length },
    { key: 'emergency', label: 'Emergency', count: emergency.length },
    { key: 'breached', label: 'SLA Breached', count: breached.length },
    { key: 'escalated', label: 'Escalated', count: escalated.length },
  ];
  const watchlist = watchPool.filter(filterFn[watchFilter]).slice(0, 5);

  /* ---------------------------------------------------------------- Audit trail */
  const auditTrail = [...db.auditLogs]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6);

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[112px] rounded-xl" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[360px] rounded-xl lg:col-span-7" />
          <Skeleton className="h-[360px] rounded-xl lg:col-span-5" />
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[380px] rounded-xl lg:col-span-8" />
          <Skeleton className="h-[380px] rounded-xl lg:col-span-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Platform governance"
        title="Super Admin overview"
        description="Whole-platform health: users, organisations, complaint lifecycle, SLA enforcement and system vitals."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/app/admin/audit"><ScrollText /> Audit log</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/app/admin/users"><Users /> Manage users</Link>
            </Button>
          </>
        }
      />

      {/* Emergency alert banner */}
      {emergency.length > 0 && !bannerDismissed && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 shadow-soft dark:border-red-500/30 dark:bg-red-500/10 sm:flex-row sm:items-center"
        >
          <span className="flex size-10 shrink-0 animate-pulse-ring items-center justify-center rounded-lg bg-[hsl(var(--destructive))] text-white">
            <Siren className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-red-700 dark:text-red-300">
              {emergency.length} active emergency complaint{emergency.length === 1 ? '' : 's'}
            </p>
            <p className="mt-0.5 text-[12.5px] text-red-600/85 dark:text-red-200/75">
              Immediate alerts have been sent to dealerships and the manufacturer.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button asChild size="sm" variant="destructive">
              <Link to="/app/admin/complaints?priority=emergency">Monitor</Link>
            </Button>
            <button
              onClick={() => setBannerDismissed(true)}
              className="rounded-lg p-1.5 text-red-500/70 transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-red-300/70 dark:hover:text-red-200"
              aria-label="Dismiss emergency alert"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* KPI grid — 4 × 2 compact cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total users" value={formatNumber(db.profiles.length)} hint={`${activeUsers} active`} icon={<Users />} tone="teal" to="/app/admin/users" />
        <KpiCard label="Manufacturers" value={formatNumber(db.manufacturers.length)} hint={`${activeManufacturers} active`} icon={<Building2 />} tone="violet" to="/app/admin/manufacturers" />
        <KpiCard label="Dealerships" value={formatNumber(db.dealerships.length)} hint={`${serviceCentres} service centres`} icon={<Store />} tone="sky" to="/app/admin/dealerships" />
        <KpiCard label="Registered vehicles" value={formatNumber(db.vehicles.length)} hint={`${verifiedVehicles} verified`} icon={<Car />} tone="emerald" to="/app/admin/vehicles" />
        <KpiCard label="Total complaints" value={formatNumber(complaints.length)} hint={`${open.length} open now`} icon={<ClipboardList />} tone="teal" to="/app/admin/complaints" />
        <KpiCard label="SLA breaches" value={formatNumber(breached.length)} hint="Across all organisations" icon={<Timer />} tone="red" to="/app/admin/complaints?sla=breached" />
        <KpiCard label="Escalations active" value={formatNumber(escalated.length)} hint="Between dealerships & manufacturer" icon={<TrendingUp />} tone="amber" to="/app/admin/complaints?status=open" />
        <KpiCard label="Reopened cases" value={formatNumber(reopened.length)} hint="Disputed resolutions" icon={<Activity />} tone="slate" to="/app/admin/complaints?status=open" />
      </div>

      {/* Analytics row — 7 / 5 split */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="surface lg:col-span-7" aria-label="Platform complaint flow">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em]">Platform Complaint Flow</h2>
              <p className="mt-0.5 text-[12px] text-muted-foreground">Last 8 months · received, resolved and escalated</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Toggle chart series">
              <LegendToggle label="Received" color="hsl(var(--chart-1))" active={series.received} onClick={() => setSeries((s) => ({ ...s, received: !s.received }))} />
              <LegendToggle label="Resolved" color="hsl(var(--chart-2))" active={series.resolved} onClick={() => setSeries((s) => ({ ...s, resolved: !s.resolved }))} />
              <LegendToggle label="Escalated" color="hsl(var(--chart-3))" active={series.escalated} onClick={() => setSeries((s) => ({ ...s, escalated: !s.escalated }))} />
            </div>
          </div>
          <div className="h-[290px] px-2 pb-4 pt-4 sm:px-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="flowReceived" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.26} />
                    <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="flowResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--chart-2))" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="hsl(var(--chart-2))" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} dy={6} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} width={44} />
                <RTooltip
                  cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }}
                  contentStyle={{
                    background: 'hsl(var(--card))',
                    color: 'hsl(var(--foreground))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 10,
                    fontSize: 12,
                    boxShadow: '0 8px 24px -12px rgb(15 23 42 / 0.25)',
                  }}
                  labelStyle={{ color: 'hsl(var(--muted-foreground))', fontSize: 11, marginBottom: 4 }}
                />
                {series.received && (
                  <Area type="monotone" dataKey="total" name="Received" stroke="hsl(var(--chart-1))" strokeWidth={2} fill="url(#flowReceived)" animationDuration={450} dot={false} activeDot={{ r: 3.5 }} />
                )}
                {series.resolved && (
                  <Area type="monotone" dataKey="resolved" name="Resolved" stroke="hsl(var(--chart-2))" strokeWidth={2} fill="url(#flowResolved)" animationDuration={450} dot={false} activeDot={{ r: 3.5 }} />
                )}
                {series.escalated && (
                  <Area type="monotone" dataKey="escalated" name="Escalated" stroke="hsl(var(--chart-3))" strokeWidth={2} fill="transparent" strokeDasharray="5 4" animationDuration={450} dot={false} activeDot={{ r: 3.5 }} />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="surface lg:col-span-5" aria-label="System vitals and platform health">
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em]">System Vitals &amp; Platform Health</h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">Storage, governance and data quality at a glance</p>
          </div>
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3">
              <VitalTile icon={<Database />} label="Database rows" value={formatNumber(databaseRows)} sub="Across all tables" />
              <VitalTile icon={<HardDrive />} label="Attachment storage" value={`${storageMb} MB`} sub={`${attachmentCount} files`} />
              <VitalTile icon={<ScrollText />} label="Audit entries" value={formatNumber(auditEntries)} sub="Immutable trail" />
              <VitalTile icon={<ShieldCheck />} label="SLA rules active" value={formatNumber(activeSlaRules)} sub="Applied platform-wide" />
            </div>

            <div className="border-t border-border pt-4">
              <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
                <HealthStat label="Complaints / dealership" value={complaintsPerDealership} />
                <HealthStat label="Avg CSAT" value={csat !== null ? `${csat.toFixed(2)}/5` : '—'} />
                <HealthStat label="Avg resolution" value={avgRes !== null ? `${avgRes.toFixed(1)} hrs` : '—'} />
                <HealthStat label="Verification pending" value={formatNumber(verificationPending)} />
                <div className="col-span-2 flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2">
                  <dt className="text-[12px] text-muted-foreground">Data health</dt>
                  <dd className={cn('flex items-center gap-1.5 text-[12px] font-medium', dataHealthy ? 'text-[hsl(var(--success))]' : 'text-amber-600 dark:text-amber-400')}>
                    <span className={cn('size-2 rounded-full', dataHealthy ? 'bg-[hsl(var(--success))]' : 'bg-amber-500')} />
                    {dataHealthy ? 'All checks passing' : `${verificationPending} pending verification`}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      </div>

      {/* Operational row — 8 / 4 split */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="surface overflow-hidden lg:col-span-8" aria-label="Critical watchlist">
          <div className="border-b border-border px-5 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em]">Critical Watchlist</h2>
                <p className="mt-0.5 text-[12px] text-muted-foreground">Auto-prioritised by SLA risk, emergency status and escalations</p>
              </div>
              <Link to="/app/admin/complaints" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-primary hover:underline">
                All complaints <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter critical watchlist">
              {pills.map((pill) => (
                <button
                  key={pill.key}
                  onClick={() => setWatchFilter(pill.key)}
                  aria-pressed={watchFilter === pill.key}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-150',
                    watchFilter === pill.key
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:border-foreground/20 hover:text-foreground',
                  )}
                >
                  {pill.label}
                  <span className={cn('tabular-nums text-[10.5px]', watchFilter === pill.key ? 'text-primary-foreground/75' : 'text-muted-foreground/80')}>{pill.count}</span>
                </button>
              ))}
            </div>
          </div>

          {watchlist.length === 0 ? (
            <p className="px-5 py-12 text-center text-[13px] text-muted-foreground">Nothing matches this filter right now.</p>
          ) : (
            <ul className="divide-y divide-border">
              {watchlist.map((c) => {
                const dealer = db.dealerships.find((d) => d.id === c.current_dealership_id);
                const branchCity = db.branches.find((b) => b.id === c.current_branch_id)?.city;
                const isBreached = breachedIds.has(c.id);
                return (
                  <li key={c.id}>
                    <Link to={`/app/complaints/${c.id}`} className="flex items-start gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-muted/50">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11.5px] font-semibold tracking-tight text-primary">{c.complaint_number}</span>
                          <PriorityBadge priority={c.priority} />
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="mt-1.5 truncate text-[13.5px] font-medium leading-snug text-foreground">{c.title}</p>
                        <p className="mt-1 truncate text-[11.5px] text-muted-foreground">
                          {dealer?.name ?? 'Unassigned'}
                          {branchCity && !(dealer?.name ?? '').includes(branchCity) ? ` · ${branchCity}` : ''} · {timeAgo(c.updated_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
                        {isBreached && (
                          <span className="inline-flex items-center whitespace-nowrap rounded-md border border-red-200 bg-red-50 px-2 py-[3px] text-[10.5px] font-semibold text-red-600 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                            Resolution overdue
                          </span>
                        )}
                        <ArrowUpRight className="size-4 text-muted-foreground/50" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="surface flex flex-col overflow-hidden lg:col-span-4" aria-label="Recent audit trail">
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em]">Recent Audit Trail</h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">Governance actions across the platform</p>
          </div>
          <ol className="flex-1 space-y-0 px-5 py-4">
            {auditTrail.map((entry, idx) => (
              <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                {idx < auditTrail.length - 1 && <span className="absolute left-[5px] top-4 h-[calc(100%-8px)] w-px bg-border" aria-hidden />}
                <span className="relative mt-1.5 flex size-[11px] shrink-0 items-center justify-center rounded-full border-2 border-card bg-primary shadow-[0_0_0_2px_hsl(var(--primary)/0.18)]" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[12.5px] font-semibold text-foreground">{entry.actor_name ?? 'System'}</span>
                    <span className="inline-flex items-center rounded-md border border-border bg-muted/70 px-1.5 py-px font-mono text-[10px] font-medium lowercase tracking-tight text-muted-foreground">
                      {entry.action.replace(/_/g, ' ')}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] text-muted-foreground tabular-nums">{timeAgo(entry.created_at)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                    {entry.entity_type.replace(/_/g, ' ')} · <span className="font-mono text-[10.5px]">{entry.entity_id}</span>
                  </p>
                  {entry.reason && (
                    <p className="mt-1.5 border-l-2 border-border pl-2 text-[11.5px] italic leading-snug text-muted-foreground">
                      “{entry.reason}”
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <div className="border-t border-border px-5 py-3">
            <Link to="/app/admin/audit" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary hover:underline">
              Open full audit log <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Small building blocks */

const KPI_TONES: Record<string, { tile: string; value?: string }> = {
  teal: { tile: 'bg-primary/10 text-[hsl(var(--primary-ink))]' },
  violet: { tile: 'bg-violet-500/10 text-violet-600 dark:text-violet-300' },
  sky: { tile: 'bg-sky-500/10 text-sky-600 dark:text-sky-300' },
  emerald: { tile: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' },
  amber: { tile: 'bg-amber-500/10 text-amber-600 dark:text-amber-300', value: 'text-amber-600 dark:text-amber-300' },
  red: { tile: 'bg-red-500/10 text-red-600 dark:text-red-400', value: 'text-red-600 dark:text-red-400' },
  slate: { tile: 'bg-slate-500/10 text-slate-600 dark:text-slate-300' },
};

function KpiCard({
  label, value, hint, icon, tone, to,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone: keyof typeof KPI_TONES | string;
  to: string;
}) {
  const t = KPI_TONES[tone] ?? KPI_TONES.teal;
  return (
    <Link
      to={to}
      className="hover-lift group rounded-xl border border-border bg-card p-4 shadow-soft focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium text-muted-foreground">{label}</p>
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-[16px] [&_svg]:stroke-[1.9]', t.tile)}>{icon}</span>
      </div>
      <p className={cn('mt-2.5 text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums', t.value ?? 'text-foreground')}>{value}</p>
      <p className="mt-2 truncate text-[11.5px] text-muted-foreground">{hint}</p>
    </Link>
  );
}

function LegendToggle({ label, color, active, onClick }: { label: string; color: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-150',
        active ? 'border-border bg-card text-foreground' : 'border-transparent bg-muted/50 text-muted-foreground/60',
      )}
    >
      <span className="size-2 rounded-full transition-opacity" style={{ background: color, opacity: active ? 1 : 0.35 }} />
      <span className={cn(!active && 'line-through decoration-1')}>{label}</span>
    </button>
  );
}

function VitalTile({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-border/70 bg-muted/40 p-3">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <span className="[&_svg]:size-3.5 [&_svg]:stroke-[1.9]">{icon}</span>
        <p className="text-[11px] font-medium">{label}</p>
      </div>
      <p className="mt-1.5 text-[16px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground">{value}</p>
      <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{sub}</p>
    </div>
  );
}

function HealthStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="truncate text-[12px] text-muted-foreground">{label}</dt>
      <dd className="shrink-0 text-[12.5px] font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

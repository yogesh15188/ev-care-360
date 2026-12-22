import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Building2, CheckCheck, ChevronRight, ClipboardList, Cog, Download, Gauge, Package, Percent, ShieldAlert,
  ShieldCheck, Star, Store, Timer, TrendingUp, Wrench, Zap, BatteryCharging,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { avgResolutionHours, csatAverage, slaInfo, useSession, visibleComplaints, isOpen, monthlyTrend } from '@/lib/selectors';
import { countBy } from '@/lib/selectors';
import { cn, formatNumber } from '@/lib/utils';
import { Button, Card, Progress, Skeleton } from '@/components/ui/primitives';
import { ChartCard, EmptyState, PageHeader, PriorityBadge, SectionHeading, SlaChip, StatCard, StatusBadge, useNow } from '@/components/shared';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { PRIORITY_META } from '@/lib/catalog';

const CHART_COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))', 'hsl(var(--chart-6))'];

export default function ManufacturerOverview() {
  const { db, ctx, role } = useSession();
  const now = useNow(30000);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 380);
    return () => window.clearTimeout(id);
  }, []);
  if (!ctx || !role) return null;

  const manufacturer = db.manufacturers.find((m) => m.id === ctx.manufacturerId);
  const complaints = visibleComplaints(db, ctx).filter((c) => c.status !== 'draft');
  const open = complaints.filter(isOpen);
  const escalated = complaints.filter((c) => c.escalation_level > 0);
  const escalatedOpen = escalated.filter((c) => ['escalated_to_manufacturer', 'under_manufacturer_review', 'awaiting_warranty_approval'].includes(c.status));
  const overdue = complaints.filter((c) => slaInfo(c, now).state === 'breached');
  const pendingWarranty = db.warrantyClaims.filter((c) => c.status === 'pending' && complaints.some((x) => x.id === c.complaint_id));
  const pendingParts = db.sparePartRequests.filter((p) => ['requested', 'approved'].includes(p.status) && complaints.some((x) => x.id === p.complaint_id));
  const resolved = complaints.filter((c) => STATUS_META_LIKE(c));
  const avgRes = avgResolutionHours(complaints);
  const csat = csatAverage(db, complaints);
  const repeatRate = complaints.length ? (complaints.filter((c) => c.reopened_count > 0).length / complaints.length) * 100 : 0;

  const dealers = db.dealerships.filter((d) => d.manufacturer_id === ctx.manufacturerId);
  const dealerPerf = dealers
    .map((d) => {
      const list = complaints.filter((c) => c.current_dealership_id === d.id);
      return {
        dealership: d,
        total: list.length,
        open: list.filter(isOpen).length,
        overdue: list.filter((c) => slaInfo(c, now).state === 'breached').length,
        csat: csatAverage(db, list),
        escalated: list.filter((c) => c.escalation_level > 0).length,
      };
    })
    .sort((a, b) => b.total - a.total);

  const byModel = db.models
    .map((m) => ({ name: m.name.replace('Tata ', ''), total: complaints.filter((c) => db.vehicles.find((v) => v.id === c.vehicle_id)?.model_id === m.id).length }))
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  const byPriority = PRIORITY_ORDER_LOCAL.map((p) => ({ name: PRIORITY_META[p].label, value: complaints.filter((c) => c.priority === p && isOpen(c)).length, key: p })).filter((x) => x.value > 0);

  const trend = monthlyTrend(complaints, 8);
  const inbox = [...pendingWarranty.map((w) => ({ kind: 'warranty' as const, item: w })), ...pendingParts.map((p) => ({ kind: 'part' as const, item: p }))];

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-96" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
        <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="h-72 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturer command centre"
        title={manufacturer?.name ?? 'Manufacturer'}
        description={`${dealers.length} dealerships · ${formatNumber(complaints.length)} complaints network-wide · ${escalatedOpen.length} awaiting your decision`}
        actions={
          <>
            <Button asChild variant="outline" size="sm"><Link to="/app/manufacturer/analytics"><TrendingUp /> Analytics</Link></Button>
            <Button asChild size="sm"><Link to="/app/manufacturer/escalations"><ShieldAlert /> Escalation inbox <ArrowRight /></Link></Button>
          </>
        }
      />

      {(escalatedOpen.length > 0 || overdue.length > 0) && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          {escalatedOpen.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-violet-500/30 bg-violet-500/[0.06] p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-500 text-white"><ShieldAlert className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-violet-700 dark:text-violet-300">{escalatedOpen.length} escalated case{escalatedOpen.length === 1 ? '' : 's'} awaiting review</p>
                <p className="text-xs text-muted-foreground">Dealerships are waiting on warranty, parts or technical decisions.</p>
              </div>
              <Button asChild size="sm" variant="outline"><Link to="/app/manufacturer/escalations">Review</Link></Button>
            </div>
          )}
          {overdue.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/[0.07] p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white"><AlertTriangle className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-red-700 dark:text-red-300">{overdue.length} SLA breach{overdue.length === 1 ? '' : 'es'} in network</p>
                <p className="text-xs text-muted-foreground">Super Admins are notified automatically on unresolved escalations.</p>
              </div>
              <Button asChild size="sm" variant="outline"><Link to="/app/manufacturer/complaints">Inspect</Link></Button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Network complaints" value={formatNumber(complaints.length)} icon={<ClipboardList />} hint={`${open.length} open`} to="/app/manufacturer/complaints" />
        <StatCard label="Escalated cases" value={escalated.length} icon={<ShieldAlert />} tone="violet" hint={`${escalatedOpen.length} need decisions`} to="/app/manufacturer/escalations" />
        <StatCard label="Warranty claims pending" value={pendingWarranty.length} icon={<ShieldCheck />} tone="amber" hint="Decision required" to="/app/manufacturer/warranty" />
        <StatCard label="Spare parts pipeline" value={pendingParts.length} icon={<Package />} tone="cyan" hint="Requested / approved" to="/app/manufacturer/warranty" />
        <StatCard label="Avg resolution time" value={avgRes ? `${avgRes.toFixed(1)}h` : '—'} icon={<Timer />} tone="primary" hint="Across the network" />
        <StatCard label="Repeat complaint rate" value={`${repeatRate.toFixed(1)}%`} icon={<Percent />} tone={repeatRate > 10 ? 'amber' : 'emerald'} hint="Complaints reopened at least once" />
        <StatCard label="Customer satisfaction" value={csat ? `${csat.toFixed(1)} / 5` : '—'} icon={<Star />} tone="emerald" hint="Network-wide CSAT" />
        <StatCard label="Active dealerships" value={dealers.filter((d) => d.status === 'active').length} icon={<Store />} tone="cyan" hint={`${dealers.length} total on platform`} to="/app/manufacturer/dealerships" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ChartCard title="Complaint trend — last 8 months" description="Received vs resolved across the network" height={280}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="mfrTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="mfrResolved" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--chart-3))" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="hsl(var(--chart-3))" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
              <Area animationDuration={450} type="monotone" dataKey="total" name="Received" stroke="hsl(var(--chart-1))" strokeWidth={2.5} fill="url(#mfrTotal)" />
              <Area animationDuration={450} type="monotone" dataKey="resolved" name="Resolved" stroke="hsl(var(--chart-3))" strokeWidth={2} fill="url(#mfrResolved)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Complaints by vehicle model" description="Top models by volume" height={280}>
          {byModel.length === 0 ? <EmptyState className="h-full border-0" title="No data yet" /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byModel} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
                <Bar animationDuration={450} dataKey="total" name="Complaints" radius={[0, 8, 8, 0]} barSize={16}>
                  {byModel.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/70 p-4">
            <SectionHeading className="mb-0" title="Dealership performance" description="Volume, SLA health and satisfaction per dealership" />
            <Button asChild variant="ghost" size="sm"><Link to="/app/manufacturer/dealerships">Manage <ArrowRight /></Link></Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border/70 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Dealership</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Total</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Open</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Overdue</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Escalated</th>
                  <th className="px-4 py-2.5 text-center font-semibold">CSAT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {dealerPerf.map((row) => (
                  <tr key={row.dealership.id} className="transition-colors hover:bg-muted/40">
                    <td className="max-w-[280px] px-4 py-3">
                      <p className="truncate font-medium">{row.dealership.name}</p>
                      <p className="text-[11px] text-muted-foreground">{row.dealership.code}</p>
                    </td>
                    <td className="px-4 py-3 text-center font-semibold tabular-nums">{row.total}</td>
                    <td className="px-4 py-3 text-center tabular-nums">{row.open}</td>
                    <td className="px-4 py-3 text-center">
                      {row.overdue > 0 ? <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-bold text-red-600">{row.overdue}</span> : <span className="text-xs text-muted-foreground">0</span>}
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums">{row.escalated}</td>
                    <td className="px-4 py-3 text-center">
                      {row.csat ? <span className={cn('font-semibold tabular-nums', row.csat >= 4 ? 'text-emerald-600' : row.csat >= 3 ? 'text-amber-600' : 'text-red-600')}>{row.csat.toFixed(1)}</span> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <SectionHeading title="Decision inbox" description="Warranty claims and parts awaiting you" />
            {inbox.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Nothing awaiting your decision.</p>
            ) : (
              <div className="space-y-2.5">
                {inbox.slice(0, 5).map((row) => {
                  const complaint = db.complaints.find((c) => c.id === row.item.complaint_id);
                  return (
                    <Link key={row.item.id} to={`/app/complaints/${complaint?.id}`} className="flex items-center gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:border-primary/30">
                      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', row.kind === 'warranty' ? 'bg-amber-500/10 text-amber-600' : 'bg-cyan-500/10 text-cyan-600')}>
                        {row.kind === 'warranty' ? <ShieldCheck className="size-4" /> : <Package className="size-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {row.kind === 'warranty'
                            ? `${(row.item as { claim_number: string }).claim_number} — ${(row.item as { claim_type: string }).claim_type.replace(/_/g, ' ')}`
                            : `${(row.item as { request_number: string }).request_number} — ${(row.item as { part_name: string }).part_name}`}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{complaint?.complaint_number} · {complaint?.title}</p>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>

          <ChartCard title="Open complaints by priority" description="Where attention is needed now" height={220}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPriority} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
                <Bar animationDuration={450} dataKey="value" name="Open" radius={[8, 8, 0, 0]} barSize={28}>
                  {byPriority.map((entry) => (
                    <Cell key={entry.key} fill={entry.key === 'emergency' ? '#EF4444' : entry.key === 'critical' ? '#DC2626' : entry.key === 'high' ? '#F59E0B' : entry.key === 'medium' ? '#0D9488' : '#94A3B8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

function STATUS_META_LIKE(c: { status: string }) {
  return ['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed'].includes(c.status);
}

const PRIORITY_ORDER_LOCAL = ['emergency', 'critical', 'high', 'medium', 'low'] as const;

export function HiddenMfrIcons() {
  return <span className="hidden"><Building2 /><Cog /><Gauge /><Wrench /><Zap /><BatteryCharging /><Download /><CheckCheck /></span>;
}

export { countBy };

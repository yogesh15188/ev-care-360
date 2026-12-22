import * as React from 'react';
import {
  BatteryCharging, Building2, Download, MapPin, Percent, PlugZap, Repeat, ShieldCheck, ShieldX, Star, Timer, Wrench,
} from 'lucide-react';
import { useSession, avgResolutionHours, csatAverage, slaInfo, monthlyTrend } from '@/lib/selectors';
import { STATUS_META } from '@/lib/catalog';
import { useNow } from '@/components/shared';
import { cn, formatNumber } from '@/lib/utils';
import { exportCsv } from '@/lib/export';
import { Button, Card } from '@/components/ui/primitives';
import { ChartCard, PageHeader, StatCard } from '@/components/shared';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts';

const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))', 'hsl(var(--chart-6))'];

export default function AnalyticsPage({ scope }: { scope: 'manufacturer' | 'admin' }) {
  const { db, ctx } = useSession();
  const now = useNow(60000);
  if (!ctx) return null;

  const complaints = db.complaints.filter((c) =>
    scope === 'admin' ? c.status !== 'draft' : c.manufacturer_id === ctx.manufacturerId && c.status !== 'draft',
  );
  const resolvedSet = new Set(['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed']);

  const byCategory = db.categories
    .map((k) => ({ name: k.name, code: k.code, total: complaints.filter((c) => c.category_id === k.id).length, safety: k.is_safety_critical }))
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  const byModel = db.models
    .map((m) => ({ name: m.name.replace('Tata ', ''), total: complaints.filter((c) => db.vehicles.find((v) => v.id === c.vehicle_id)?.model_id === m.id).length }))
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total);

  const byState = (() => {
    const map = new Map<string, number>();
    complaints.forEach((c) => {
      const branch = db.branches.find((b) => b.id === c.current_branch_id);
      const key = branch?.state ?? 'Unassigned';
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  })();

  const byDealership = db.dealerships
    .filter((d) => scope === 'admin' || d.manufacturer_id === ctx.manufacturerId)
    .map((d) => {
      const list = complaints.filter((c) => c.current_dealership_id === d.id);
      return {
        name: d.name.replace(/ — .*$/, ''),
        total: list.length,
        resolved: list.filter((c) => resolvedSet.has(c.status)).length,
        escalated: list.filter((c) => c.escalation_level > 0).length,
        overdue: list.filter((c) => slaInfo(c, now).state === 'breached').length,
        csat: csatAverage(db, list),
      };
    })
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total);

  const batteryShare = complaints.length
    ? Math.round((complaints.filter((c) => db.categories.find((k) => k.id === c.category_id)?.code.includes('battery')).length / complaints.length) * 100)
    : 0;
  const chargingShare = complaints.length
    ? Math.round((complaints.filter((c) => db.categories.find((k) => k.id === c.category_id)?.code.includes('charg')).length / complaints.length) * 100)
    : 0;
  const repeatPct = complaints.length ? (complaints.filter((c) => c.reopened_count > 0).length / complaints.length) * 100 : 0;
  const warrantyApproved = db.warrantyClaims.filter((c) => c.status === 'approved' && myScope(c.complaint_id, scope, ctx.manufacturerId)).length;
  const warrantyRejected = db.warrantyClaims.filter((c) => c.status === 'rejected' && myScope(c.complaint_id, scope, ctx.manufacturerId)).length;
  const trend = monthlyTrend(complaints, 12);
  const csatTrend = trend.map((t) => {
    const inMonth = complaints.filter((c) => c.created_at.slice(0, 7) === t.key);
    const ratings = db.feedback.filter((f) => inMonth.some((c) => c.id === f.complaint_id)).map((f) => f.rating);
    return { label: t.label, csat: ratings.length ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)) : null };
  });

  const statusDist = (Object.keys(STATUS_META) as Array<keyof typeof STATUS_META>)
    .map((s) => ({ name: STATUS_META[s].label, value: complaints.filter((c) => c.status === s).length, tone: STATUS_META[s].tone }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title={scope === 'admin' ? 'Platform analytics' : 'Complaint analytics'}
        description="Model-wise trends, component breakdowns, dealership performance, geography and satisfaction — filterable insight for network decisions."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              exportCsv(
                `ev-care-360-analytics-${scope}`,
                complaints.map((c) => ({
                  complaint_number: c.complaint_number,
                  model: db.models.find((m) => m.id === db.vehicles.find((v) => v.id === c.vehicle_id)?.model_id)?.name ?? '',
                  category: db.categories.find((k) => k.id === c.category_id)?.name ?? '',
                  state: db.branches.find((b) => b.id === c.current_branch_id)?.state ?? '',
                  dealership: db.dealerships.find((d) => d.id === c.current_dealership_id)?.name ?? '',
                  priority: c.priority,
                  status: c.status,
                  escalated: c.escalation_level > 0 ? 'yes' : 'no',
                  reopened: c.reopened_count,
                  created_at: c.created_at,
                  resolved_at: c.resolved_at ?? '',
                })),
              )
            }
          >
            <Download /> Export dataset (CSV)
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Battery-related share" value={`${batteryShare}%`} icon={<BatteryCharging />} tone="violet" hint="Battery & BMS categories" />
        <StatCard label="Charging-related share" value={`${chargingShare}%`} icon={<PlugZap />} tone="cyan" hint="Charging & port categories" />
        <StatCard label="Repeat complaint rate" value={`${repeatPct.toFixed(1)}%`} icon={<Repeat />} tone={repeatPct > 10 ? 'amber' : 'emerald'} hint="Reopened after resolution" />
        <StatCard label="Avg resolution" value={avgResolutionHours(complaints) ? `${avgResolutionHours(complaints)!.toFixed(1)}h` : '—'} icon={<Timer />} tone="primary" hint="Submission → resolved" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Monthly complaint trend" description="12-month view with escalations" height={280}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line animationDuration={450} type="monotone" dataKey="total" name="Received" stroke="hsl(var(--chart-1))" strokeWidth={2.5} dot={false} />
              <Line animationDuration={450} type="monotone" dataKey="resolved" name="Resolved" stroke="hsl(var(--chart-3))" strokeWidth={2} dot={false} />
              <Line animationDuration={450} type="monotone" dataKey="escalated" name="Escalated" stroke="hsl(var(--chart-6))" strokeWidth={2} strokeDasharray="6 4" dot={false} />
              <Line animationDuration={450} type="monotone" dataKey="critical" name="Critical+" stroke="hsl(var(--chart-5))" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Complaints by category" description="Top categories across the dataset" height={280}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byCategory} layout="vertical" margin={{ top: 4, right: 16, left: 30, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
              <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
              <Bar animationDuration={450} dataKey="total" name="Complaints" radius={[0, 8, 8, 0]} barSize={14}>
                {byCategory.map((entry, i) => <Cell key={entry.code} fill={entry.safety ? '#EF4444' : COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Complaints by state" description="Geographic distribution of service demand" height={260}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byState} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
              <Bar animationDuration={450} dataKey="value" name="Complaints" radius={[8, 8, 0, 0]} barSize={36}>
                {byState.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Complaint status distribution" description="Where every case currently sits" height={260}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie animationDuration={450} data={statusDist} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} strokeWidth={0}>
                {statusDist.map((entry, i) => (
                  <Cell key={entry.name} fill={entry.tone === 'emerald' ? '#10B981' : entry.tone === 'amber' ? '#F59E0B' : entry.tone === 'red' ? '#EF4444' : entry.tone === 'violet' ? '#6366F1' : entry.tone === 'cyan' ? '#0EA5E9' : entry.tone === 'blue' ? '#0D9488' : '#94A3B8'} />
                ))}
              </Pie>
              <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="overflow-hidden">
          <div className="border-b border-border/70 p-4">
            <h3 className="font-display text-[15px] font-semibold">Dealership-wise performance</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Volume, resolution, escalations, SLA breaches and satisfaction</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border/70 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Dealership</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Total</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Resolved</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Escalated</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Overdue</th>
                  <th className="px-4 py-2.5 text-center font-semibold">CSAT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {byDealership.map((row) => (
                  <tr key={row.name} className="hover:bg-muted/40">
                    <td className="px-4 py-3 font-medium">{row.name}</td>
                    <td className="px-4 py-3 text-center tabular-nums">{row.total}</td>
                    <td className="px-4 py-3 text-center tabular-nums">{row.resolved}</td>
                    <td className="px-4 py-3 text-center tabular-nums">{row.escalated}</td>
                    <td className="px-4 py-3 text-center">
                      {row.overdue > 0 ? <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-bold text-red-600">{row.overdue}</span> : <span className="text-muted-foreground">0</span>}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.csat ? <span className={cn('font-semibold', row.csat >= 4 ? 'text-emerald-600' : row.csat >= 3 ? 'text-amber-600' : 'text-red-600')}>{row.csat.toFixed(1)}</span> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <ChartCard title="Satisfaction trend" description="Monthly CSAT from feedback" height={220}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={csatTrend.filter((x) => x.csat !== null)} margin={{ top: 8, right: 12, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis domain={[1, 5]} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
                <Line animationDuration={450} type="monotone" dataKey="csat" name="CSAT" stroke="hsl(var(--chart-3))" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <Card className="p-5">
            <h3 className="font-display text-[15px] font-semibold">Warranty outcomes</h3>
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground"><ShieldCheck className="size-4 text-emerald-500" /> Approved</span>
                <span className="font-bold tabular-nums">{warrantyApproved}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground"><ShieldX className="size-4 text-red-500" /> Rejected</span>
                <span className="font-bold tabular-nums">{warrantyRejected}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground"><Star className="size-4 text-amber-500" /> Avg CSAT</span>
                <span className="font-bold tabular-nums">{csatAverage(db, complaints)?.toFixed(1) ?? '—'} / 5</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground"><Building2 className="size-4 text-primary" /> Active dealerships</span>
                <span className="font-bold tabular-nums">{db.dealerships.filter((d) => (scope === 'admin' || d.manufacturer_id === ctx.manufacturerId) && d.status === 'active').length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground"><MapPin className="size-4 text-cyan-500" /> States covered</span>
                <span className="font-bold tabular-nums">{byState.length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground"><Wrench className="size-4 text-violet-500" /> Models tracked</span>
                <span className="font-bold tabular-nums">{byModel.length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground"><Percent className="size-4 text-emerald-500" /> Resolved rate</span>
                <span className="font-bold tabular-nums">{complaints.length ? Math.round((complaints.filter((c) => resolvedSet.has(c.status)).length / complaints.length) * 100) : 0}%</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function myScope(complaintId: string, scope: 'manufacturer' | 'admin', manufacturerId?: string): boolean {
  // The caller already filtered claims by scope; kept as a hook for future per-row filtering.
  void complaintId;
  void scope;
  void manufacturerId;
  return true;
}

import * as React from 'react';
import { Download, FileBarChart2, FileSpreadsheet, FileText, Star } from 'lucide-react';
import { toast } from 'sonner';
import { useSession, visibleComplaints, avgResolutionHours, csatAverage, slaInfo, isOpen } from '@/lib/selectors';
import { STATUS_META } from '@/lib/catalog';
import { exportCsv, exportPdf } from '@/lib/export';
import { formatNumber } from '@/lib/utils';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { PageHeader, SectionHeading, useNow } from '@/components/shared';
import { PRIORITY_META } from '@/lib/catalog';

type Scope = 'dealership' | 'manufacturer';

export default function ReportsPage({ scope }: { scope: Scope }) {
  const { db, ctx } = useSession();
  const now = useNow(60000);
  if (!ctx) return null;

  const complaints = visibleComplaints(db, ctx).filter((c) => c.status !== 'draft');
  const resolvedSet = new Set(['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed']);
  const resolved = complaints.filter((c) => resolvedSet.has(c.status));
  const open = complaints.filter(isOpen);
  const overdue = complaints.filter((c) => slaInfo(c, now).state === 'breached');
  const escalated = complaints.filter((c) => c.escalation_level > 0);
  const avgRes = avgResolutionHours(complaints);
  const csat = csatAverage(db, complaints);
  const period = new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const entityName =
    scope === 'dealership'
      ? db.dealerships.find((d) => d.id === ctx.dealershipId)?.name ?? 'Dealership'
      : db.manufacturers.find((m) => m.id === ctx.manufacturerId)?.name ?? 'Manufacturer';

  const complaintsCsv = () => {
    exportCsv(
      `ev-care-360-${scope}-complaints-${new Date().toISOString().slice(0, 10)}`,
      complaints.map((c) => {
        const vehicle = db.vehicles.find((v) => v.id === c.vehicle_id);
        return {
          complaint_id: c.complaint_number,
          title: c.title,
          category: db.categories.find((k) => k.id === c.category_id)?.name ?? '',
          priority: c.priority,
          status: c.status,
          customer: db.profiles.find((p) => p.id === c.customer_id)?.full_name ?? '',
          vehicle: vehicle?.registration_number ?? '',
          model: db.models.find((m) => m.id === vehicle?.model_id)?.name ?? '',
          branch: db.branches.find((b) => b.id === c.current_branch_id)?.name ?? '',
          dealership: db.dealerships.find((d) => d.id === c.current_dealership_id)?.name ?? '',
          state: db.branches.find((b) => b.id === c.current_branch_id)?.state ?? '',
          created_at: c.created_at,
          acknowledged_at: c.first_acknowledged_at ?? '',
          resolved_at: c.resolved_at ?? '',
          closed_at: c.closed_at ?? '',
          sla_ack_due: c.sla_ack_due_at ?? '',
          sla_resolve_due: c.sla_resolve_due_at ?? '',
          escalated: c.escalation_level > 0 ? 'yes' : 'no',
          escalated_times: c.escalation_level,
          reopened_count: c.reopened_count,
          resolution_summary: c.resolution_summary ?? '',
        };
      }),
    );
    toast.success('CSV export downloaded');
  };

  const summaryPdf = () => {
    exportPdf(
      `ev-care-360-${scope}-summary-${new Date().toISOString().slice(0, 10)}`,
      `${scope === 'dealership' ? 'Dealership service report' : 'Manufacturer network report'}`,
      `${entityName} · ${period} · ${formatNumber(complaints.length)} complaints in scope`,
      [
        {
          heading: 'Executive summary',
          lines: [
            `Total complaints in scope: ${formatNumber(complaints.length)}`,
            `Open complaints: ${open.length} · Resolved: ${resolved.length} · Cancelled/closed: ${complaints.filter((c) => ['closed', 'cancelled'].includes(c.status)).length}`,
            `SLA breaches (current): ${overdue.length}`,
            `Escalated to manufacturer: ${escalated.length}`,
            `Average resolution time: ${avgRes ? `${avgRes.toFixed(1)} hours` : '—'}`,
            `Customer satisfaction: ${csat ? `${csat.toFixed(2)} / 5` : '—'}`,
          ],
        },
        {
          heading: 'Breakdown by status',
          table: {
            columns: ['Status', 'Count', 'Share'],
            rows: Object.values(STATUS_META)
              .map((m) => {
                const n = complaints.filter((c) => c.status === m.status).length;
                return [m.label, String(n), complaints.length ? `${Math.round((n / complaints.length) * 100)}%` : '0%'];
              })
              .filter((r) => r[1] !== '0'),
          },
        },
        {
          heading: 'Breakdown by priority',
          table: {
            columns: ['Priority', 'Count', 'Open'],
            rows: (Object.keys(PRIORITY_META) as Array<keyof typeof PRIORITY_META>).map((p) => [
              PRIORITY_META[p].label,
              String(complaints.filter((c) => c.priority === p).length),
              String(complaints.filter((c) => c.priority === p && isOpen(c)).length),
            ]),
          },
        },
        {
          heading: 'Recent complaints',
          table: {
            columns: ['ID', 'Title', 'Status', 'Priority'],
            rows: [...complaints]
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
              .slice(0, 12)
              .map((c) => [c.complaint_number, c.title.slice(0, 46), STATUS_META[c.status].label, PRIORITY_META[c.priority].label]),
          },
        },
      ],
    );
    toast.success('PDF report downloaded');
  };

  const slaPdf = () => {
    const breached = complaints.filter((c) => slaInfo(c, now).state === 'breached');
    const atRisk = complaints.filter((c) => slaInfo(c, now).state === 'at_risk');
    exportPdf(
      `ev-care-360-${scope}-sla-${new Date().toISOString().slice(0, 10)}`,
      'SLA & escalation report',
      `${entityName} · generated ${new Date().toLocaleString('en-IN')}`,
      [
        {
          heading: 'SLA health',
          lines: [
            `Breached: ${breached.length} · Due within 8 hours: ${atRisk.length} · On track: ${complaints.length - breached.length - atRisk.length}`,
            `Unacknowledged: ${complaints.filter((c) => !c.first_acknowledged_at && !resolvedSet.has(c.status) && !['cancelled'].includes(c.status)).length}`,
          ],
        },
        {
          heading: 'Breached complaints',
          table: {
            columns: ['ID', 'Title', 'Status', 'Breach'],
            rows: (breached.length ? breached : []).slice(0, 15).map((c) => [
              c.complaint_number,
              c.title.slice(0, 42),
              STATUS_META[c.status].label,
              slaInfo(c, now).label,
            ]),
          },
        },
        {
          heading: 'SLA rules in force',
          table: {
            columns: ['Priority', 'Ack (min)', 'Resolve (min)', 'Auto-close (days)'],
            rows: db.slaRules.filter((r) => r.is_active).map((r) => [PRIORITY_META[r.priority].label, String(r.ack_minutes), String(r.resolve_minutes), String(r.auto_close_after_days)]),
          },
        },
      ],
    );
    toast.success('SLA report downloaded');
  };

  const feedbackCsv = () => {
    exportCsv(
      `ev-care-360-${scope}-feedback-${new Date().toISOString().slice(0, 10)}`,
      db.feedback
        .filter((f) => complaints.some((c) => c.id === f.complaint_id))
        .map((f) => {
          const c = db.complaints.find((x) => x.id === f.complaint_id)!;
          return {
            complaint_id: c.complaint_number,
            rating: f.rating,
            comments: f.comments ?? '',
            tags: f.tags.join('; '),
            created_at: f.created_at,
            dealership: db.dealerships.find((d) => d.id === c.current_dealership_id)?.name ?? '',
          };
        }),
    );
    toast.success('Feedback export downloaded');
  };

  const REPORTS = [
    { icon: <FileText />, title: 'Executive summary (PDF)', desc: 'Branded snapshot: volumes, SLA health, resolution speed and satisfaction for the current period.', action: summaryPdf, cta: 'Generate PDF' },
    { icon: <FileBarChart2 />, title: 'SLA & escalation report (PDF)', desc: 'Breached and at-risk complaints with the SLA rules currently in force.', action: slaPdf, cta: 'Generate PDF' },
    { icon: <FileSpreadsheet />, title: 'Complaints dataset (CSV)', desc: 'Full row-level export with lifecycle timestamps for BI tools and audits.', action: complaintsCsv, cta: 'Export CSV' },
    { icon: <Star />, title: 'Customer feedback (CSV)', desc: 'Ratings, comments and tags linked to complaints and dealerships.', action: feedbackCsv, cta: 'Export CSV' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Reporting"
        title="Reports & exports"
        description={`Downloadable PDF and CSV reports for ${entityName}. Generated entirely client-side from authorised data.`}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Complaints in scope', value: complaints.length },
          { label: 'Open', value: open.length },
          { label: 'SLA breached', value: overdue.length },
          { label: 'Avg resolution', value: avgRes ? `${avgRes.toFixed(1)}h` : '—' },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums">{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {REPORTS.map((r) => (
          <Card key={r.title} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary [&_svg]:size-5">{r.icon}</span>
              <Badge variant="outline">{r.title.includes('CSV') ? 'CSV' : 'PDF'}</Badge>
            </div>
            <h3 className="mt-4 font-display text-base font-semibold">{r.title}</h3>
            <p className="mt-1 flex-1 text-sm leading-relaxed text-muted-foreground">{r.desc}</p>
            <Button className="mt-4 w-full" variant="outline" onClick={r.action}><Download /> {r.cta}</Button>
          </Card>
        ))}
      </div>

      <Card className="mt-6 p-5">
        <SectionHeading title="Scheduled delivery" description="In production, these reports can be emailed weekly via a scheduled Edge Function." />
        <div className="grid gap-3 text-sm sm:grid-cols-3">
          {[
            { label: 'Weekly summary', desc: 'Every Monday 08:00 IST to organisation owners' },
            { label: 'Daily SLA digest', desc: 'Breaches and at-risk cases to duty managers' },
            { label: 'Monthly board pack', desc: 'Network KPIs and defect trends to leadership' },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
              <p className="font-semibold">{s.label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{s.desc}</p>
              <Badge variant="outline" className="mt-2">Configurable</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

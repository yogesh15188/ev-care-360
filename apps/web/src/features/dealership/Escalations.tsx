import * as React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldAlert, ShieldCheck, Building2, Clock, FileText, Inbox } from 'lucide-react';
import { useSession, slaInfo } from '@/lib/selectors';
import { STATUS_META } from '@/lib/catalog';
import { cn, formatCurrency, timeAgo } from '@/lib/utils';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { EmptyState, PageHeader, PriorityBadge, SlaChip, StatCard, StatusBadge, useNow } from '@/components/shared';

export default function DealershipEscalations({ mode = 'dealership' }: { mode?: 'dealership' | 'manufacturer' }) {
  const { db, ctx, role } = useSession();
  const now = useNow(30000);
  if (!ctx) return null;

  const isManufacturerView = mode === 'manufacturer' || role === 'manufacturer_owner';

  const escs = db.escalations
    .filter((e) =>
      isManufacturerView
        ? e.to_manufacturer_id === ctx.manufacturerId
        : e.from_dealership_id === ctx.dealershipId,
    )
    .sort((a, b) => {
      const rank = (s: string) => (s === 'open' ? 0 : s === 'acknowledged' ? 1 : s === 'approved' ? 2 : 3);
      return rank(a.status) - rank(b.status) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const open = escs.filter((e) => e.status === 'open');
  const acknowledged = escs.filter((e) => e.status === 'acknowledged');
  const decided = escs.filter((e) => ['approved', 'rejected', 'resolved', 'returned'].includes(e.status));

  const claimsByEscalation = (id: string) => db.warrantyClaims.filter((c) => c.escalation_id === id);
  const partsByEscalation = (id: string) => db.sparePartRequests.filter((p) => p.escalation_id === id);

  const statuses = ['open', 'acknowledged', 'approved', 'returned', 'rejected', 'resolved'] as const;

  return (
    <div>
      <PageHeader
        eyebrow={isManufacturerView ? 'Manufacturer escalations' : 'Escalated to manufacturer'}
        title={isManufacturerView ? 'Escalation inbox' : 'Escalations'}
        description={
          isManufacturerView
            ? 'Cases forwarded by your dealership network requiring technical support, warranty decisions or parts authorisation.'
            : 'Cases you forwarded to the manufacturer. The dealership stays assigned and keeps tracking until resolution.'
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open escalations" value={open.length} icon={<Inbox />} tone={open.length ? 'red' : 'slate'} hint="Awaiting first response" />
        <StatCard label="Under review" value={acknowledged.length} icon={<Clock />} tone="violet" hint="Manufacturer reviewing" />
        <StatCard label="Decided" value={decided.length} icon={<ShieldCheck />} tone="emerald" hint="Approved / returned / resolved" />
        <StatCard
          label="Avg response time"
          value={(() => {
            const vals = escs.filter((e) => e.responded_at).map((e) => (new Date(e.responded_at!).getTime() - new Date(e.created_at).getTime()) / 3600000);
            return vals.length ? `${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)}h` : '—';
          })()}
          icon={<Clock />}
          tone="cyan"
          hint="Escalation → decision"
        />
      </div>

      {escs.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert />}
          title={isManufacturerView ? 'No escalations received' : 'No escalations raised'}
          description={isManufacturerView ? 'Dealership escalations will appear here for review and decision.' : 'Escalate a complaint when you need manufacturer support, warranty approval or parts authorisation.'}
        />
      ) : (
        <div className="space-y-4">
          {escs.map((e) => {
            const complaint = db.complaints.find((c) => c.id === e.complaint_id);
            if (!complaint) return null;
            const vehicle = db.vehicles.find((v) => v.id === complaint.vehicle_id);
            const model = db.models.find((m) => m.id === vehicle?.model_id);
            const dealer = db.dealerships.find((d) => d.id === e.from_dealership_id);
            const claims = claimsByEscalation(e.id);
            const parts = partsByEscalation(e.id);
            const snapshot = e as unknown as { snapshot?: unknown };
            void snapshot;
            return (
              <Card key={e.id} className="overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 bg-violet-500/[0.03] p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-violet-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-600 dark:text-violet-300">{e.escalation_number}</span>
                      <Badge variant={e.status === 'open' ? 'danger' : e.status === 'acknowledged' ? 'info' : e.status === 'approved' || e.status === 'resolved' ? 'success' : 'slate'} className="capitalize">{e.status}</Badge>
                      <PriorityBadge priority={e.priority} />
                      {complaint.escalation_level > 1 && <Badge variant="violet">Level {complaint.escalation_level}</Badge>}
                    </div>
                    <p className="mt-1.5 font-display text-[15px] font-semibold">{complaint.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {isManufacturerView ? `${dealer?.name} · ` : ''}{model?.name} {vehicle ? `· ${vehicle.registration_number}` : ''} · {complaint.complaint_number} · raised {timeAgo(e.created_at)}
                    </p>
                  </div>
                  <SlaChip complaint={complaint} compact />
                </div>

                <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="min-w-0 space-y-3">
                    <div>
                      <p className="eyebrow mb-1">Reason for escalation</p>
                      <p className="text-sm leading-relaxed">{e.reason}</p>
                    </div>
                    <div>
                      <p className="eyebrow mb-1">Requested assistance</p>
                      <p className="text-sm leading-relaxed">{e.requested_assistance}</p>
                    </div>
                    {e.response_notes && (
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3 text-sm">
                        <p className="eyebrow mb-1 text-emerald-700 dark:text-emerald-300">Manufacturer response</p>
                        <p className="leading-relaxed">{e.response_notes}</p>
                      </div>
                    )}
                    {claims.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {claims.map((c) => (
                          <Badge key={c.id} variant={c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'danger' : 'warning'} className="capitalize">
                            {c.claim_number} · {c.claim_type.replace(/_/g, ' ')}{c.requested_amount ? ` · ${formatCurrency(c.requested_amount)}` : ''}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {parts.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {parts.map((p) => (
                          <Badge key={p.id} variant={p.status === 'rejected' ? 'danger' : 'info'} className="capitalize">
                            {p.request_number} · {p.part_name} ×{p.quantity} · {p.status}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-border/70 p-3">
                      <p className="eyebrow mb-1.5">Case status</p>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2"><span className="text-muted-foreground">Complaint status</span><StatusBadge status={complaint.status} /></div>
                        <div className="flex items-center justify-between gap-2"><span className="text-muted-foreground">Raised</span><span className="font-medium">{timeAgo(e.created_at)}</span></div>
                        {e.acknowledged_at && <div className="flex items-center justify-between gap-2"><span className="text-muted-foreground">Acknowledged</span><span className="font-medium">{timeAgo(e.acknowledged_at)}</span></div>}
                        {e.responded_at && <div className="flex items-center justify-between gap-2"><span className="text-muted-foreground">Responded</span><span className="font-medium">{timeAgo(e.responded_at)}</span></div>}
                        {db.diagnosticReports.filter((d) => d.complaint_id === e.complaint_id).length > 0 && (
                          <div className="flex items-center justify-between gap-2"><span className="text-muted-foreground">Diagnostics</span><span className="font-medium">{db.diagnosticReports.filter((d) => d.complaint_id === e.complaint_id).length} attached</span></div>
                        )}
                      </div>
                    </div>
                    <Button asChild size="sm" variant="outline" className="w-full">
                      <Link to={`/app/complaints/${complaint.id}`}>Open case workspace <ArrowRight /></Link>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* status summary strip */}
      {escs.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {statuses.map((s) => (
            <Card key={s} className="p-3.5 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{s}</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums">{escs.filter((e) => e.status === s).length}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}


export function HiddenEscalationIcons() {
  return <span className={cn('hidden')}><Building2 /><FileText /></span>;
}

export function statusTone(status: keyof typeof STATUS_META) {
  return STATUS_META[status].tone;
}

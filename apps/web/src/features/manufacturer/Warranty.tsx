import * as React from 'react';
import { Link } from 'react-router-dom';
import { Package, ShieldCheck, ShieldX, TrendingUp } from 'lucide-react';
import { useSession } from '@/lib/selectors';
import { formatCurrency, timeAgo } from '@/lib/utils';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { EmptyState, PageHeader, StatCard } from '@/components/shared';
import { SparePartsPanel, WarrantyClaimsPanel } from '@/features/complaints/ComplaintActions';

export default function ManufacturerWarranty() {
  const { db, ctx } = useSession();
  if (!ctx) return null;
  const myComplaintIds = new Set(db.complaints.filter((c) => c.manufacturer_id === ctx.manufacturerId).map((c) => c.id));
  const claims = db.warrantyClaims.filter((c) => myComplaintIds.has(c.complaint_id)).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const parts = db.sparePartRequests.filter((p) => myComplaintIds.has(p.complaint_id)).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const pending = claims.filter((c) => c.status === 'pending');
  const approved = claims.filter((c) => c.status === 'approved');
  const rejected = claims.filter((c) => c.status === 'rejected');
  const approvalRate = claims.length ? (approved.length / (approved.length + rejected.length || 1)) * 100 : 0;
  const totalApproved = approved.reduce((a, c) => a + (c.approved_amount ?? 0), 0);
  const batteryClaims = claims.filter((c) => c.claim_type === 'battery_replacement');

  const complaintOf = (id: string) => db.complaints.find((c) => c.id === id);

  const DecisionRow = ({ id }: { id: string }) => {
    const complaint = complaintOf(id);
    if (!complaint) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{complaint.title}</p>
          <p className="font-mono text-[11px] text-muted-foreground">{complaint.complaint_number}</p>
        </div>
        <Button asChild size="sm" variant="outline"><Link to={`/app/complaints/${complaint.id}`}>Open case</Link></Button>
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Warranty & parts"
        title="Warranty decisions"
        description="Approve or reject claims with mandatory reasons, authorise battery / motor replacements and manage the spare parts pipeline."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending decisions" value={pending.length} icon={<ShieldCheck />} tone={pending.length ? 'amber' : 'slate'} hint="Awaiting your review" />
        <StatCard label="Approval rate" value={`${approvalRate.toFixed(0)}%`} icon={<TrendingUp />} tone={approvalRate >= 70 ? 'emerald' : 'amber'} hint={`${approved.length} approved · ${rejected.length} rejected`} />
        <StatCard label="Warranty value approved" value={formatCurrency(totalApproved)} icon={<ShieldCheck />} tone="emerald" hint="Lifetime approved amount" />
        <StatCard label="Battery claims" value={batteryClaims.length} icon={<BatteryFallback />} tone="violet" hint={`${batteryClaims.filter((c) => c.status === 'pending').length} pending`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">Warranty claims</h2>
              <p className="text-xs text-muted-foreground">{claims.length} total · decisions require a written reason</p>
            </div>
            <Badge variant={pending.length ? 'warning' : 'outline'}>{pending.length} pending</Badge>
          </div>
          {claims.length === 0 ? (
            <EmptyState icon={<ShieldCheck />} title="No warranty claims" description="Claims raised by dealerships will appear here for decision." />
          ) : (
            <div className="space-y-6">
              {pending.length > 0 && (
                <div>
                  <p className="eyebrow mb-2.5">Awaiting decision</p>
                  <WarrantyClaimsPanel complaint={complaintOf(pending[0].complaint_id)!} />
                </div>
              )}
              {claims.filter((c) => c.status !== 'pending').length > 0 && (
                <div>
                  <p className="eyebrow mb-2.5">Decision history</p>
                  <div className="space-y-2">
                    {claims.filter((c) => c.status !== 'pending').map((c) => {
                      const complaint = complaintOf(c.complaint_id);
                      return (
                        <div key={c.id} className="rounded-xl border border-border/70 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-primary">{c.claim_number}</span>
                            <Badge variant={c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'danger' : 'info'} className="capitalize">{c.status.replace('_', ' ')}</Badge>
                          </div>
                          <p className="mt-1 text-sm capitalize">{c.claim_type.replace(/_/g, ' ')} · {c.approved_amount ? formatCurrency(c.approved_amount) : c.requested_amount ? formatCurrency(c.requested_amount) : '—'}</p>
                          {c.decision_reason && <p className="mt-1 text-xs text-muted-foreground">{c.decision_reason}</p>}
                          <p className="mt-1 text-[11px] text-muted-foreground">{complaint?.complaint_number} · decided {timeAgo(c.decided_at ?? c.created_at)}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {pending.length > 1 && (
                <div>
                  <p className="eyebrow mb-2.5">Also pending ({pending.length - 1})</p>
                  <div className="space-y-2">
                    {pending.slice(1).map((c) => <DecisionRow key={c.id} id={c.complaint_id} />)}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">Spare parts requests</h2>
              <p className="text-xs text-muted-foreground">{parts.length} total · approve, dispatch and track delivery</p>
            </div>
            <Badge variant={parts.some((p) => p.status === 'requested') ? 'warning' : 'outline'}>
              {parts.filter((p) => p.status === 'requested').length} new
            </Badge>
          </div>
          {parts.length === 0 ? (
            <EmptyState icon={<Package />} title="No spare parts requests" description="Dealership requests for parts will appear here." />
          ) : (
            <div className="space-y-6">
              {parts.filter((p) => p.status === 'requested').length > 0 && (
                <div>
                  <p className="eyebrow mb-2.5">New requests</p>
                  <SparePartsPanel complaint={complaintOf(parts.find((p) => p.status === 'requested')!.complaint_id)!} />
                </div>
              )}
              <div>
                <p className="eyebrow mb-2.5">Pipeline</p>
                <div className="space-y-2">
                  {parts.map((p) => {
                    const complaint = complaintOf(p.complaint_id);
                    return (
                      <div key={p.id} className="rounded-xl border border-border/70 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-primary">{p.request_number}</span>
                          <Badge variant={['approved', 'dispatched', 'delivered'].includes(p.status) ? 'success' : p.status === 'rejected' ? 'danger' : 'warning'} className="capitalize">{p.status}</Badge>
                        </div>
                        <p className="mt-1 text-sm font-medium">{p.part_name} × {p.quantity}{p.part_number ? ` · ${p.part_number}` : ''}</p>
                        <p className="text-xs text-muted-foreground">{p.estimated_cost ? formatCurrency(p.estimated_cost) : 'Cost TBD'}{p.expected_delivery_date ? ` · ETA ${new Date(p.expected_delivery_date).toLocaleDateString('en-IN')}` : ''}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">{complaint?.complaint_number}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function BatteryFallback() {
  return <ShieldCheck className="size-5" />;
}

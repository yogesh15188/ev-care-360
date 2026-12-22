import * as React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Star, Store } from 'lucide-react';
import { useSession, slaInfo, csatAverage, avgResolutionHours, isOpen } from '@/lib/selectors';
import { cn, formatNumber } from '@/lib/utils';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { Progress } from '@/components/ui/primitives';
import { EmptyState, PageHeader, StatCard, useNow } from '@/components/shared';

export default function ManufacturerDealerships() {
  const { db, ctx } = useSession();
  const now = useNow(30000);
  if (!ctx) return null;
  const dealers = db.dealerships.filter((d) => d.manufacturer_id === ctx.manufacturerId);
  const branchesByDealer = (id: string) => db.branches.filter((b) => b.dealership_id === id);

  return (
    <div>
      <PageHeader
        eyebrow="Network"
        title="Dealership network"
        description="Authorised sales and service partners, their branches and live performance."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total dealerships" value={dealers.length} icon={<Store />} hint={`${dealers.filter((d) => d.status === 'active').length} active`} />
        <StatCard label="Service centres" value={db.branches.filter((b) => dealers.some((d) => d.id === b.dealership_id) && b.is_service_centre).length} icon={<MapPin />} tone="cyan" hint="Across all dealerships" />
        <StatCard label="Cities covered" value={new Set(db.branches.filter((b) => dealers.some((d) => d.id === b.dealership_id)).map((b) => b.city)).size} icon={<MapPin />} tone="emerald" hint="Districts served" />
        <StatCard label="Network vehicles" value={db.vehicles.filter((v) => dealers.some((d) => d.id === v.selling_dealership_id)).length} icon={<Star />} tone="violet" hint="Sold through this network" />
      </div>

      {dealers.length === 0 ? (
        <EmptyState icon={<Store />} title="No dealerships yet" description="Dealerships appear here after Super Admin approval." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {dealers.map((d) => {
            const branches = branchesByDealer(d.id);
            const complaints = db.complaints.filter((c) => c.current_dealership_id === d.id && c.status !== 'draft');
            const open = complaints.filter(isOpen);
            const overdue = complaints.filter((c) => slaInfo(c, now).state === 'breached');
            const csat = csatAverage(db, complaints);
            const avg = avgResolutionHours(complaints);
            return (
              <Card key={d.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-bold">{d.name}</h3>
                      <Badge variant={d.status === 'active' ? 'success' : d.status === 'pending_approval' ? 'warning' : 'slate'} className="capitalize">{d.status.replace('_', ' ')}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{d.legal_name} · {d.code}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Phone className="size-3" /> {d.phone} · {d.email}</p>
                  </div>
                  {csat && (
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">CSAT</p>
                      <p className={cn('font-display text-xl font-bold', csat >= 4 ? 'text-emerald-600' : csat >= 3 ? 'text-amber-600' : 'text-red-600')}>{csat.toFixed(1)}</p>
                    </div>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 rounded-xl border border-border/70 p-3 text-center">
                  <div><p className="font-display text-lg font-bold tabular-nums">{complaints.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</p></div>
                  <div><p className="font-display text-lg font-bold tabular-nums">{open.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Open</p></div>
                  <div><p className={cn('font-display text-lg font-bold tabular-nums', overdue.length ? 'text-red-600' : '')}>{overdue.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Overdue</p></div>
                  <div><p className="font-display text-lg font-bold tabular-nums">{avg ? `${avg.toFixed(0)}h` : '—'}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Avg fix</p></div>
                </div>

                <div className="mt-4">
                  <p className="eyebrow mb-2">Branches & service centres ({branches.length})</p>
                  <div className="space-y-2">
                    {branches.map((b) => (
                      <div key={b.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{b.name}</p>
                          <p className="text-[11px] text-muted-foreground">{b.city}, {b.state} · {b.pincode}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {b.is_service_centre && <Badge variant="info">Service</Badge>}
                          {b.is_sales_outlet && <Badge variant="outline">Sales</Badge>}
                          <Badge variant={b.status === 'active' ? 'success' : 'slate'} className="capitalize">{b.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Open complaint load</span>
                    <span className="font-semibold">{open.length} / {Math.max(complaints.length, 1)}</span>
                  </div>
                  <Progress value={(open.length / Math.max(complaints.length, 1)) * 100} className="mt-1.5 h-1.5" indicatorClassName={overdue.length ? 'bg-red-500' : 'bg-primary'} />
                </div>

                <div className="mt-4 flex gap-2">
                  <Button asChild size="sm" variant="outline" className="flex-1"><Link to="/app/manufacturer/complaints">View complaints ({formatNumber(complaints.length)})</Link></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

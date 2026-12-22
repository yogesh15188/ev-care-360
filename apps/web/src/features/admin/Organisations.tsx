import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Building2, CheckCircle2, MapPin, Phone, ShieldCheck, Store, XCircle } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession, isOpen } from '@/lib/selectors';
import { cn, timeAgo } from '@/lib/utils';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { EmptyState, PageHeader, StatCard } from '@/components/shared';

export default function AdminOrganisations({ tab }: { tab: 'manufacturers' | 'dealerships' }) {
  const { db } = useSession();
  const approveDealership = useAppStore((s) => s.adminApproveDealership);
  const adminUpdateSettings = useAppStore((s) => s.adminUpdateSettings);
  const [rejecting, setRejecting] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState('');

  const manufacturers = db.manufacturers;
  const dealerships = db.dealerships;

  const approveManufacturer = (id: string, approve: boolean) => {
    const m = manufacturers.find((x) => x.id === id);
    if (!m) return;
    adminUpdateSettings('manufacturers_registry', { ...(db.settings.manufacturers_registry as object ?? {}), [id]: approve ? 'active' : 'inactive' });
    if (approve) toast.success(`${m.name} approved`);
    else toast.success(`${m.name} marked inactive`);
  };

  const manufacturersPanel = (
    <div>
      {manufacturers.length === 0 ? (
        <EmptyState icon={<Building2 />} title="No manufacturers" description="Manufacturer registrations appear here for approval." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {manufacturers.map((m) => {
            const complaints = db.complaints.filter((c) => c.manufacturer_id === m.id);
            return (
              <Card key={m.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-white"><Building2 className="size-5" /></span>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold">{m.name}</h3>
                      <p className="truncate text-xs text-muted-foreground">{m.legal_name} · {m.slug}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Phone className="size-3" /> {m.support_phone}</p>
                    </div>
                  </div>
                  <Badge variant={m.status === 'active' ? 'success' : m.status === 'pending_approval' ? 'warning' : 'slate'} className="capitalize">{m.status.replace('_', ' ')}</Badge>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border/70 p-3 text-center text-sm">
                  <div><p className="font-display text-lg font-bold tabular-nums">{db.dealerships.filter((d) => d.manufacturer_id === m.id).length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Dealers</p></div>
                  <div><p className="font-display text-lg font-bold tabular-nums">{db.models.filter((x) => x.manufacturer_id === m.id).length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Models</p></div>
                  <div><p className="font-display text-lg font-bold tabular-nums">{complaints.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Complaints</p></div>
                </div>
                <div className="mt-4 flex gap-2">
                  {m.status === 'active' ? (
                    <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive/10" onClick={() => approveManufacturer(m.id, false)}><XCircle /> Deactivate</Button>
                  ) : (
                    <Button size="sm" variant="success" onClick={() => approveManufacturer(m.id, true)}><CheckCircle2 /> Activate</Button>
                  )}
                  <Button asChild size="sm" variant="ghost"><Link to="/app/admin/vehicles">Catalogue</Link></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );

  const dealershipsPanel = (
    <div>
      {dealerships.length === 0 ? (
        <EmptyState icon={<Store />} title="No dealerships" description="Dealership registrations appear here for approval." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {dealerships.map((d) => {
            const branches = db.branches.filter((b) => b.dealership_id === d.id);
            const complaints = db.complaints.filter((c) => c.current_dealership_id === d.id);
            const open = complaints.filter(isOpen);
            const mfr = db.manufacturers.find((x) => x.id === d.manufacturer_id);
            return (
              <Card key={d.id} className={cn('p-5', d.status === 'pending_approval' && 'border-amber-500/40 bg-amber-500/[0.03]')}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[hsl(var(--success))] text-white"><Store className="size-5" /></span>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold">{d.name}</h3>
                      <p className="truncate text-xs text-muted-foreground">{mfr?.name} · {d.code}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Phone className="size-3" /> {d.phone}</p>
                    </div>
                  </div>
                  <Badge variant={d.status === 'active' ? 'success' : d.status === 'pending_approval' ? 'warning' : 'slate'} className="capitalize">{d.status.replace('_', ' ')}</Badge>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border/70 p-3 text-center text-sm">
                  <div><p className="font-display text-lg font-bold tabular-nums">{branches.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Branches</p></div>
                  <div><p className="font-display text-lg font-bold tabular-nums">{complaints.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Complaints</p></div>
                  <div><p className="font-display text-lg font-bold tabular-nums">{open.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Open</p></div>
                </div>

                <div className="mt-4 space-y-1.5">
                  {branches.map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs">
                      <span className="flex min-w-0 items-center gap-1.5"><MapPin className="size-3 shrink-0 text-muted-foreground" /><span className="truncate">{b.name} — {b.city}, {b.state}</span></span>
                      <Badge variant={b.status === 'active' ? 'success' : 'slate'} className="shrink-0 capitalize">{b.status}</Badge>
                    </div>
                  ))}
                </div>

                {d.status === 'pending_approval' ? (
                  <div className="mt-4 flex gap-2">
                    <Button size="sm" variant="success" className="flex-1" onClick={() => { approveDealership(d.id, true); toast.success(`${d.name} approved — branches activated`); }}>
                      <CheckCircle2 /> Approve registration
                    </Button>
                    <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive/10" onClick={() => { setRejecting(d.id); setReason(''); }}>
                      <XCircle /> Reject
                    </Button>
                  </div>
                ) : (
                  <div className="mt-4 flex gap-2">
                    {d.status === 'active' ? (
                      <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive/10" onClick={() => { approveDealership(d.id, false); toast.success('Dealership deactivated'); }}>
                        <XCircle /> Deactivate
                      </Button>
                    ) : (
                      <Button size="sm" variant="success" onClick={() => { approveDealership(d.id, true); toast.success('Dealership reactivated'); }}>
                        <CheckCircle2 /> Activate
                      </Button>
                    )}
                    <Button asChild size="sm" variant="ghost"><Link to="/app/admin/complaints">Complaints ({complaints.length})</Link></Button>
                  </div>
                )}
                <p className="mt-3 text-[11px] text-muted-foreground">Onboarded {timeAgo(d.onboarded_at)} · approval recorded in the audit log with your reason.</p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Organisations"
        title="Manufacturers & dealerships"
        description="Approve registrations, manage the network and keep the organisation registry clean. Approvals are always audited."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Manufacturers" value={manufacturers.length} icon={<Building2 />} tone="violet" hint={`${manufacturers.filter((m) => m.status === 'active').length} active`} />
        <StatCard label="Dealerships" value={dealerships.length} icon={<Store />} tone="cyan" hint={`${dealerships.filter((d) => d.status === 'active').length} active`} />
        <StatCard label="Pending approval" value={manufacturers.filter((m) => m.status === 'pending_approval').length + dealerships.filter((d) => d.status === 'pending_approval').length} icon={<ShieldCheck />} tone="amber" hint="Action required" />
        <StatCard label="Service centres" value={db.branches.filter((b) => b.is_service_centre).length} icon={<MapPin />} tone="emerald" hint="Across the network" />
      </div>

      <Card className="overflow-hidden">
        <Tabs value={tab}>
          <div className="border-b border-border/70 p-4">
            <TabsList>
              <TabsTrigger value="dealerships"><Store /> Dealerships ({dealerships.length})</TabsTrigger>
              <TabsTrigger value="manufacturers"><Building2 /> Manufacturers ({manufacturers.length})</TabsTrigger>
            </TabsList>
          </div>
          <div className="p-4">
            <TabsContent value="dealerships">{dealershipsPanel}</TabsContent>
            <TabsContent value="manufacturers">{manufacturersPanel}</TabsContent>
          </div>
        </Tabs>
      </Card>

      <Dialog open={rejecting !== null} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject registration</DialogTitle>
            <DialogDescription>The applicant is notified with your reason. The record stays for audit purposes.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Reason <span className="text-destructive">*</span></span>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                placeholder="e.g. Dealership licence could not be verified; please resubmit with valid documents."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (reason.trim().length < 5) return toast.error('A reason of at least 5 characters is required.');
                approveDealership(rejecting!, false);
                toast.success('Registration rejected');
                setRejecting(null);
              }}
            >
              Reject registration
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

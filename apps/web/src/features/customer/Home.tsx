import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowRight, ArrowUpRight, Bell, CalendarClock, CalendarPlus, Car, CheckCircle2, ChevronRight, ClipboardList, Clock, MessageSquare,
  Plus, ShieldCheck, Siren, Sparkles, Store, Wrench,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession, slaInfo, isOpen } from '@/lib/selectors';
import { useT } from '@/lib/i18n';
import { cn, formatNumber, formatRegistration, timeAgo, toDateTimeInput } from '@/lib/utils';
import { HAPPY_PATH, STATUS_META } from '@/lib/catalog';
import { vehicleImage } from '@/lib/vehicleImages';
import { Badge, Button, Card, Field, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { EmptyState, PriorityBadge, SectionHeading, SlaChip, StatusBadge, StatCard, useNow } from '@/components/shared';
import { VehicleCard } from './VehicleCard';
import { SupportChatButton } from './SupportChat';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const JOURNEY_STAGES = ['Submitted', 'Assigned', 'Inspection', 'In repair', 'Resolution'];

function stageIndexOf(status: string, escalated: boolean): number {
  if (status === 'submitted') return 0;
  if (status === 'assigned_to_dealership' || status === 'acknowledged' || status === 'reopened') return 1;
  if (['inspection_scheduled', 'under_inspection', 'awaiting_customer_response', 'awaiting_spare_parts', 'awaiting_warranty_approval'].includes(status)) return 2;
  if (['in_progress', 'escalated_to_manufacturer', 'under_manufacturer_review', 'manufacturer_approved', 'returned_to_dealership', 'repair_completed'].includes(status)) return escalated ? 3 : 3;
  if (['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed'].includes(status)) return 4;
  return 1;
}

export default function CustomerHome() {
  const navigate = useNavigate();
  const { db, ctx, userId } = useSession();
  const t = useT();
  const now = useNow(30000);
  const scheduleAppointment = useAppStore((s) => s.scheduleAppointment);
  const [loading, setLoading] = React.useState(true);
  const [selectedVehicleId, setSelectedVehicleId] = React.useState<string | null>(null);
  const [bookOpen, setBookOpen] = React.useState(false);
  const [bookBranch, setBookBranch] = React.useState('');
  const [bookType, setBookType] = React.useState<'inspection' | 'repair' | 'follow_up'>('inspection');
  const [bookDate, setBookDate] = React.useState(toDateTimeInput(new Date(Date.now() + 86400000).toISOString()));
  const [bookNotes, setBookNotes] = React.useState('');

  React.useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 320);
    return () => window.clearTimeout(id);
  }, []);

  if (!ctx || !userId) return null;

  const myVehicles = db.vehicles.filter((v) => v.owner_id === userId);
  const myComplaints = db.complaints.filter((c) => c.customer_id === userId && c.status !== 'draft');
  const open = myComplaints.filter(isOpen);
  const awaitingMe = myComplaints.filter((c) => ['awaiting_customer_response', 'resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'reopened'].includes(c.status) && c.responsible_party === 'customer');
  const resolved = myComplaints.filter((c) => STATUS_META[c.status].is_resolved);
  const active = open
    .filter((c) => !['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation'].includes(c.status))
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  const appointments = db.appointments
    .filter((a) => a.customer_id === userId && ['scheduled', 'confirmed'].includes(a.status) && new Date(a.scheduled_for).getTime() > now - 3600000)
    .sort((a, b) => new Date(a.scheduled_for).getTime() - new Date(b.scheduled_for).getTime());
  const unread = db.notifications.filter((n) => n.user_id === userId && !n.is_read).length;
  const branches = db.branches.filter((b) => b.status === 'active' && b.is_service_centre);

  const vehicle = myVehicles.find((v) => v.id === selectedVehicleId) ?? myVehicles.find((v) => v.is_primary) ?? myVehicles[0];
  const model = vehicle ? db.models.find((m) => m.id === vehicle.model_id) : undefined;
  const variant = vehicle ? db.variants.find((v) => v.id === vehicle.variant_id) : undefined;
  const photo = vehicleImage(model?.slug);

  const openBooking = () => {
    setBookBranch(vehicle?.preferred_branch_id ?? branches[0]?.id ?? '');
    setBookType('inspection');
    setBookDate(toDateTimeInput(new Date(Date.now() + 86400000).toISOString()));
    setBookNotes('');
    setBookOpen(true);
  };

  const submitBooking = () => {
    if (!bookBranch) return toast.error('Select a service centre.');
    if (!bookDate) return toast.error('Choose a preferred date and time.');
    try {
      scheduleAppointment({ branch_id: bookBranch, customer_id: userId, type: bookType, scheduled_for: new Date(bookDate).toISOString(), notes: bookNotes || undefined });
      toast.success('Service appointment requested');
      setBookOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to book the appointment');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2"><Skeleton className="h-3 w-32" /><Skeleton className="h-8 w-64" /></div>
        <Skeleton className="aspect-[16/9] w-full rounded-[18px] sm:aspect-[16/7]" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px] rounded-[14px]" />)}</div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4"><Skeleton className="h-40 rounded-[14px]" /><Skeleton className="h-40 rounded-[14px]" /></div>
          <div className="space-y-4"><Skeleton className="h-44 rounded-[14px]" /></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1 className="mt-1.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.03em] sm:text-[32px]">
            {greeting()}, {ctx.profile.full_name.split(' ')[0]}
          </h1>
          <p className="mt-1 text-[13.5px] text-muted-foreground">{t('customer.tagline')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="relative">
            <Link to="/app/notifications">
              <Bell /> Notifications
              {unread > 0 && <span className="ml-0.5 rounded-[5px] bg-[hsl(var(--destructive))] px-1.5 text-[10px] font-semibold text-white">{unread}</span>}
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-7">
          {/* ------------------------------------------------ Vehicle showcase */}
          {vehicle ? (
            <section aria-label="My vehicle" className="surface-studio">
              {/* Vehicle selector */}
              {myVehicles.length > 1 && (
                <div className="scrollbar-thin relative z-10 flex gap-2 overflow-x-auto border-b border-border/70 bg-card/70 px-4 py-3 backdrop-blur">
                  {myVehicles.map((v) => {
                    const m = db.models.find((x) => x.id === v.model_id);
                    const activeChip = v.id === vehicle.id;
                    return (
                      <button
                        key={v.id}
                        onClick={() => setSelectedVehicleId(v.id)}
                        className={cn(
                          'flex shrink-0 items-center gap-2 rounded-[9px] border px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-150',
                          activeChip ? 'border-foreground/15 bg-card text-foreground shadow-soft' : 'border-transparent text-muted-foreground hover:bg-card/70 hover:text-foreground',
                        )}
                      >
                        <span className={cn('size-1.5 rounded-full', activeChip ? 'bg-primary' : 'bg-muted-foreground/40')} />
                        {(m?.name ?? 'EV').replace('Tata ', '')}
                        <span className="text-[11px] font-normal text-muted-foreground">{v.registration_number.slice(-4)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Photograph */}
              <div className="relative aspect-[16/10] w-full overflow-hidden sm:aspect-[16/8]">
                {photo ? (
                  <img
                    src={photo}
                    alt={`${model?.name ?? 'Electric vehicle'} — three-quarter studio view`}
                    className="absolute inset-0 h-full w-full scale-[1.03] object-cover"
                    width={1280}
                    height={854}
                    fetchPriority="high"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="font-display text-[28px] font-semibold text-muted-foreground/40">{model?.name ?? 'Electric Vehicle'}</span>
                  </div>
                )}
              </div>

              {/* Identity & actions */}
              <div className="relative border-t border-border/70 bg-card/85 px-5 py-5 backdrop-blur sm:px-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.03em] text-foreground sm:text-[32px]">{model?.name ?? 'Electric Vehicle'}</h2>
                    <p className="mt-1 text-[13.5px] text-muted-foreground">
                      {variant?.name ?? 'Variant pending'}{vehicle.colour ? ` · ${vehicle.colour}` : ''}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="reg-plate text-[12.5px]">{formatRegistration(vehicle.registration_number)}</span>
                      <span className={cn('inline-flex items-center gap-1.5 rounded-[7px] border px-2 py-1 text-[11.5px] font-medium', vehicle.warranty_status === 'active' || vehicle.warranty_status === 'extended' ? 'border-[hsl(var(--success)/0.3)] bg-[hsl(var(--success)/0.07)] text-[hsl(var(--success))]' : 'border-border bg-card text-muted-foreground')}>
                        <ShieldCheck className="size-3.5" />
                        {vehicle.warranty_status === 'active' || vehicle.warranty_status === 'extended'
                          ? `Warranty active${vehicle.warranty_expiry_date ? ` · ${new Date(vehicle.warranty_expiry_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}` : ''}`
                          : 'Warranty not active'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-border bg-card px-2 py-1 text-[11.5px] font-medium text-muted-foreground">
                        {formatNumber(vehicle.odometer_km)} km
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                    <Button asChild size="lg" className="shadow-lift">
                      <Link to="/app/raise"><Plus /> Report an Issue</Link>
                    </Button>
                    <Button asChild size="lg" variant="outline">
                      <Link to="/app/vehicles">View Vehicle Details</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <EmptyState
              icon={<Car />}
              title="Add your electric vehicle"
              description="Register your EV to raise complaints, track warranty and book service."
              action={<Button asChild><Link to="/app/vehicles"><Plus /> Add vehicle</Link></Button>}
            />
          )}

          {/* ------------------------------------------------ Quick actions */}
          <section aria-label="Quick actions">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { icon: <Plus />, label: 'Report Issue', sub: 'Raise a complaint', to: '/app/raise' },
                { icon: <ClipboardList />, label: 'Track Complaint', sub: `${active.length} active`, to: '/app/complaints' },
                { icon: <Store />, label: 'Vehicle Shop', sub: 'Explore new EVs', to: '/app/shop' },
                { icon: <Car />, label: 'My Vehicles', sub: `${myVehicles.length} in garage`, to: '/app/vehicles' },
              ].map((a) => {
                const inner = (
                  <>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-foreground [&_svg]:size-[19px] [&_svg]:stroke-[1.75]">{a.icon}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-medium text-foreground">{a.label}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">{a.sub}</span>
                    </span>
                  </>
                );
                return (
                  <Link key={a.label} to={a.to} className="flex items-center gap-3 rounded-[14px] border border-border bg-card p-4 text-left shadow-soft transition-all duration-150 hover:-translate-y-px hover:border-foreground/15 hover:shadow-lift">
                    {inner}
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Vehicle Shop */}
          <section aria-label="Vehicle Shop">
            <Link to="/app/shop" className="surface-studio group block overflow-hidden">
              <div className="grid sm:grid-cols-[1.05fr_1fr]">
                <div className="relative aspect-[16/9] overflow-hidden sm:aspect-auto sm:min-h-[190px]">
                  <img src={vehicleImage('curvv-ev') ?? ''} alt="Tata Curvv.ev in a studio" className="absolute inset-0 h-full w-full scale-[1.04] object-cover transition-transform duration-300 group-hover:scale-[1.07]" loading="lazy" decoding="async" width={1280} height={854} />
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-[7px] border border-border bg-card/90 px-2 py-[3px] text-[10.5px] font-medium text-foreground backdrop-blur">
                    <Store className="size-3" /> New arrivals
                  </span>
                </div>
                <div className="flex flex-col justify-center border-t border-border/70 bg-card/85 p-5 backdrop-blur sm:border-l sm:border-t-0">
                  <p className="eyebrow">Vehicle Shop</p>
                  <h2 className="mt-1.5 font-display text-[19px] font-semibold tracking-[-0.02em]">Explore the new Tata EV line-up</h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">Compare models and variants, and book a test drive at your nearest dealership.</p>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary">Open Vehicle Shop <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" /></span>
                </div>
              </div>
            </Link>
          </section>

          {/* ------------------------------------------------ Active complaints */}
          <section>
            <SectionHeading
              title="Active service"
              description="Live progress for your open complaints"
              action={<Button asChild variant="ghost" size="sm"><Link to="/app/complaints">View all <ChevronRight /></Link></Button>}
            />
            {active.length === 0 ? (
              <EmptyState icon={<CheckCircle2 />} title="No active complaints" description="Everything is running smoothly. If something comes up, report it and we’ll connect you to your service centre." />
            ) : (
              <div className="space-y-3">
                {active.slice(0, 4).map((c) => {
                  const v = db.vehicles.find((x) => x.id === c.vehicle_id);
                  const m = db.models.find((x) => x.id === v?.model_id);
                  const category = db.categories.find((k) => k.id === c.category_id);
                  const dealer = db.dealerships.find((d) => d.id === c.current_dealership_id);
                  const info = slaInfo(c, now);
                  const stage = stageIndexOf(c.status, c.escalation_level > 0);
                  const expected = c.sla_resolve_due_at ?? c.sla_confirm_due_at;
                  return (
                    <Link key={c.id} to={`/app/complaints/${c.id}`} className="group block rounded-[14px] border border-border bg-card p-4 shadow-soft transition-all duration-150 hover:-translate-y-px hover:border-foreground/15 hover:shadow-lift sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="font-mono text-[11.5px] font-semibold text-primary">{c.complaint_number}</span>
                          <PriorityBadge priority={c.priority} />
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={c.status} customer />
                          <span className="text-[11.5px] text-muted-foreground">Updated {timeAgo(c.updated_at)}</span>
                        </div>
                      </div>

                      <h3 className="mt-2 font-display text-[16px] font-semibold leading-snug tracking-[-0.01em] text-foreground group-hover:text-primary">{c.title}</h3>
                      <p className="mt-1 text-[12.5px] text-muted-foreground">
                        {category?.name} · {m?.name} {v ? `· ${formatRegistration(v.registration_number)}` : ''}{dealer ? ` · ${dealer.name}` : ''}
                      </p>

                      {/* Minimal horizontal progress */}
                      <div className="mt-4">
                        <div className="grid grid-cols-5 gap-1.5" aria-hidden>
                          {JOURNEY_STAGES.map((_, i) => (
                            <span key={i} className={cn('h-1 rounded-full', i < stage ? 'bg-[hsl(var(--success))]' : i === stage ? 'bg-primary' : 'bg-border')} />
                          ))}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                          <span className="font-medium text-foreground">{JOURNEY_STAGES[stage]} <span className="font-normal text-muted-foreground">· {STATUS_META[c.status].description}</span></span>
                          <span className={cn('tabular-nums', info.state === 'breached' ? 'font-medium text-[hsl(var(--destructive))]' : 'text-muted-foreground')}>
                            {expected
                              ? `${STATUS_META[c.status].is_resolved ? 'Confirm by' : 'Expected resolution'} ${new Date(expected).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                              : info.detail}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* ------------------------------------------------ Service history (recent) */}
          {resolved.length > 0 && (
            <section>
              <SectionHeading title={t('customer.recentService')} description="Completed repairs and resolutions" action={<Button asChild variant="ghost" size="sm"><Link to="/app/complaints?status=resolved">History <ChevronRight /></Link></Button>} />
              <Card className="divide-y divide-border/70">
                {db.repairRecords
                  .filter((r) => myComplaints.some((c) => c.id === r.complaint_id))
                  .sort((a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime())
                  .slice(0, 3)
                  .map((r) => {
                    const c = db.complaints.find((x) => x.id === r.complaint_id);
                    const branch = db.branches.find((b) => b.id === r.branch_id);
                    return (
                      <Link key={r.id} to={`/app/complaints/${r.complaint_id}`} className="flex items-start gap-3.5 p-4 transition-colors duration-150 first:rounded-t-[14px] last:rounded-b-[14px] hover:bg-muted/40">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground"><Wrench className="size-4 stroke-[1.75]" /></span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-[13.5px] font-medium">{c?.title ?? 'Service record'}</p>
                            {r.is_warranty && <span className="rounded-[6px] border border-[hsl(var(--success)/0.25)] bg-[hsl(var(--success)/0.08)] px-1.5 py-0.5 text-[10px] font-medium text-[hsl(var(--success))]">Warranty</span>}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[12.5px] text-muted-foreground">{r.work_performed}</p>
                          <p className="mt-1 text-[11.5px] text-muted-foreground/80">{branch?.name} · {new Date(r.completed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                        </div>
                        <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    );
                  })}
              </Card>
            </section>
          )}
        </div>

        {/* -------------------------------------------------- Side column */}
        <div className="space-y-5">
          {/* Needs your attention */}
          {awaitingMe.length > 0 && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border/80 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-[hsl(var(--warning))]" />
                  <h3 className="font-display text-[14px] font-semibold">Needs your attention</h3>
                </div>
                <span className="rounded-[6px] bg-[hsl(var(--warning)/0.1)] px-1.5 py-0.5 text-[11px] font-semibold text-[hsl(var(--warning))]">{awaitingMe.length}</span>
              </div>
              <div className="divide-y divide-border/70">
                {awaitingMe.slice(0, 3).map((c) => (
                  <Link key={c.id} to={`/app/complaints/${c.id}`} className="block px-5 py-3.5 transition-colors duration-150 hover:bg-muted/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-primary">{c.complaint_number}</span>
                      <StatusBadge status={c.status} customer />
                    </div>
                    <p className="mt-1.5 text-[13px] font-medium leading-snug">{c.status === 'awaiting_customer_response' ? 'Review and approve the repair estimate' : 'Confirm the resolution or reopen the complaint'}</p>
                    <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{c.title}</p>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {/* Quick metrics */}
          <Card className="grid grid-cols-3 divide-x divide-border p-0">
            {[
              { label: 'Active', value: active.length },
              { label: 'Awaiting you', value: awaitingMe.length },
              { label: 'Resolved', value: resolved.length },
            ].map((s) => (
              <div key={s.label} className="px-3 py-4 text-center">
                <p className="font-display text-[22px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{s.value}</p>
                <p className="mt-1.5 text-[11px] text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </Card>

          {/* Upcoming service */}
          <Card className="p-5">
            <SectionHeading className="mb-3" title="Upcoming service" description="Scheduled visits" action={<Button size="sm" variant="ghost" onClick={openBooking}><CalendarPlus /> Book</Button>} />
            {appointments.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-border px-4 py-5 text-center text-[12.5px] text-muted-foreground">No upcoming appointments.</p>
            ) : (
              <div className="space-y-2.5">
                {appointments.slice(0, 3).map((a) => {
                  const branch = db.branches.find((b) => b.id === a.branch_id);
                  const d = new Date(a.scheduled_for);
                  return (
                    <div key={a.id} className="flex gap-3 rounded-[10px] border border-border/80 p-3">
                      <div className="flex size-11 shrink-0 flex-col items-center justify-center rounded-[9px] bg-muted text-foreground">
                        <span className="text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">{d.toLocaleString('en-IN', { month: 'short' })}</span>
                        <span className="font-display text-[16px] font-semibold leading-none">{d.getDate()}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium capitalize">{a.type.replace('_', ' ')}</p>
                        <p className="truncate text-[12px] text-muted-foreground">{branch?.name}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-muted-foreground"><CalendarClock className="size-3" /> {d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Warranty */}
          {myVehicles.length > 0 && (
            <Card className="p-5">
              <SectionHeading className="mb-3" title="Warranty" description="Coverage across your vehicles" />
              <div className="space-y-4">
                {myVehicles.map((v) => {
                  const m = db.models.find((x) => x.id === v.model_id);
                  const expiry = v.warranty_expiry_date ? new Date(v.warranty_expiry_date) : null;
                  const total = 3 * 365 * 86400000;
                  const remaining = expiry ? Math.max(0, expiry.getTime() - now) : 0;
                  const pct = expiry ? Math.min(100, (remaining / total) * 100) : 0;
                  const activeW = remaining > 0 && (v.warranty_status === 'active' || v.warranty_status === 'extended');
                  return (
                    <div key={v.id}>
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="truncate font-medium">{m?.name}</span>
                        <span className={cn('text-[11.5px] font-medium', activeW ? 'text-[hsl(var(--success))]' : 'text-muted-foreground')}>
                          {activeW ? `${Math.ceil(remaining / (30 * 86400000))} months left` : 'Expired'}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className={cn('h-full rounded-full transition-all duration-500', activeW ? 'bg-[hsl(var(--success))]' : 'bg-slate-400')} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1.5 text-[11px] text-muted-foreground">{expiry ? `Valid till ${expiry.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Warranty date not provided'}</p>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Emergency */}
          <Link to="/app/emergency" className="flex items-center gap-3 rounded-[14px] border border-[hsl(var(--destructive)/0.25)] bg-[hsl(var(--destructive)/0.04)] p-4 transition-colors duration-150 hover:bg-[hsl(var(--destructive)/0.08)]">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[hsl(var(--destructive)/0.1)] text-[hsl(var(--destructive))]"><Siren className="size-[19px] stroke-[1.8]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-medium text-foreground">Emergency assistance</span>
              <span className="block text-[11.5px] text-muted-foreground">Smoke, fire, brake or safety issue — verified helplines, 24×7</span>
            </span>
            <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>

          {/* Support */}
          <Card className="p-5">
            <span className="flex size-10 items-center justify-center rounded-[10px] bg-muted text-foreground"><Sparkles className="size-[19px] stroke-[1.75]" /></span>
            <h3 className="mt-3 font-display text-[14.5px] font-semibold">Customer support</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">Quick guidance on charging, range, warranty or your complaint. Safety questions route straight to emergency assistance.</p>
            <SupportChatButton className="mt-4 w-full" variant="outline" />
          </Card>
        </div>
      </div>

      {/* -------------------------------------------------- Book service dialog */}
      <Dialog open={bookOpen} onOpenChange={setBookOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Book a service visit</DialogTitle>
            <DialogDescription>Choose a service centre and a preferred slot. The dealership will confirm your appointment.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Service centre" required>
              <Select value={bookBranch} onChange={(e) => setBookBranch(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} — {b.city}</option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Visit type">
                <Select value={bookType} onChange={(e) => setBookType(e.target.value as typeof bookType)}>
                  <option value="inspection">Inspection</option>
                  <option value="repair">Repair</option>
                  <option value="follow_up">Follow-up</option>
                </Select>
              </Field>
              <Field label="Preferred date & time" required>
                <Input type="datetime-local" value={bookDate} min={toDateTimeInput(new Date().toISOString())} onChange={(e) => setBookDate(e.target.value)} />
              </Field>
            </div>
            <Field label="Note for the service centre">
              <Textarea rows={2} placeholder="Anything the technician should know before your visit?" value={bookNotes} onChange={(e) => setBookNotes(e.target.value)} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBookOpen(false)}>Cancel</Button>
            <Button onClick={submitBooking}><CalendarPlus /> Request appointment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <span className="hidden"><StatCard label="" value="" /><MessageSquare /></span>
    </div>
  );
}

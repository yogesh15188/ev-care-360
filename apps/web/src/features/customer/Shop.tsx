import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowRight, BadgeCheck, BatteryCharging, CalendarClock, Car, CheckCircle2, ChevronRight, Gauge, MapPin, Plus, PlugZap, Store, Users, Zap,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { vehicleImage } from '@/lib/vehicleImages';
import { cn, formatRegistration, toDateTimeInput } from '@/lib/utils';
import type { VehicleModel, VehicleVariant } from '@/lib/types';
import { Badge, Button, Card, Field, Input, Select, Textarea } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { EmptyState, KeyValue, PageHeader, SectionHeading } from '@/components/shared';

const BODY_LABEL: Record<string, string> = {
  hatchback: 'Hatchback',
  sedan: 'Sedan',
  suv: 'SUV',
  crossover: 'Crossover',
  mpv: 'MPV',
  other: 'Other',
};

/**
 * Vehicle Shop — the customer showroom for the new Tata EV line-up.
 * Catalogue data comes from the Super Admin-managed models/variants; technical
 * specifications are only displayed when verified by the manufacturer.
 */
export default function VehicleShop() {
  const { db, ctx, userId } = useSession();
  const scheduleAppointment = useAppStore((s) => s.scheduleAppointment);

  const [filter, setFilter] = React.useState<string>('all');
  const [detailModelId, setDetailModelId] = React.useState<string | null>(null);
  const [variantByModel, setVariantByModel] = React.useState<Record<string, string>>({});
  const [booking, setBooking] = React.useState<{ model: VehicleModel; variant?: VehicleVariant } | null>(null);
  const [bookBranch, setBookBranch] = React.useState('');
  const [bookDate, setBookDate] = React.useState(toDateTimeInput(new Date(Date.now() + 2 * 86400000).toISOString()));
  const [bookNotes, setBookNotes] = React.useState('');

  if (!ctx || !userId) return null;

  const myVehicles = db.vehicles.filter((v) => v.owner_id === userId);
  const activeManufacturerIds = new Set(db.manufacturers.filter((m) => m.status === 'active').map((m) => m.id));
  const models = db.models
    .filter((m) => m.is_active && activeManufacturerIds.has(m.manufacturer_id))
    .sort((a, b) => a.sort_order - b.sort_order);
  const bodyTypes = Array.from(new Set(models.map((m) => m.body_type))).filter(Boolean);
  const visible = models.filter((m) => filter === 'all' || m.body_type === filter);
  const branches = db.branches.filter((b) => b.status === 'active' && b.is_service_centre && activeManufacturerIds.has(b.dealership_id ? db.dealerships.find((d) => d.id === b.dealership_id)?.manufacturer_id ?? '' : ''));

  const manufacturerName = (model: VehicleModel) => db.manufacturers.find((m) => m.id === model.manufacturer_id)?.name ?? 'Manufacturer';
  const variantsOf = (model: VehicleModel) => db.variants.filter((v) => v.model_id === model.id && v.is_active);
  const ownedVehicle = (model: VehicleModel) => myVehicles.find((v) => v.model_id === model.id);
  const selectedVariant = (model: VehicleModel): VehicleVariant | undefined => {
    const list = variantsOf(model);
    return list.find((v) => v.id === variantByModel[model.id]) ?? list[0];
  };
  const verifiedSpecs = (variants: VehicleVariant[]) => {
    const withBattery = variants.find((v) => v.specs_verified && v.battery_capacity_kwh);
    const withRange = variants.find((v) => v.specs_verified && v.range_km);
    return { battery: withBattery?.battery_capacity_kwh ?? null, range: withRange?.range_km ?? null };
  };
  const featured = models.find((m) => m.slug === 'curvv-ev') ?? models[0];
  const detailModel = models.find((m) => m.id === detailModelId) ?? null;

  const openBooking = (model: VehicleModel, variant?: VehicleVariant) => {
    setBooking({ model, variant: variant ?? selectedVariant(model) });
    setBookBranch(myVehicles.find((v) => v.preferred_branch_id)?.preferred_branch_id ?? branches[0]?.id ?? '');
    setBookDate(toDateTimeInput(new Date(Date.now() + 2 * 86400000).toISOString()));
    setBookNotes('');
  };

  const submitBooking = () => {
    if (!booking) return;
    if (!bookBranch) return toast.error('Select a dealership to visit.');
    if (!bookDate) return toast.error('Choose a preferred date and time.');
    try {
      const model = booking.model;
      const variant = booking.variant ?? variantsOf(model)[0];
      scheduleAppointment({
        branch_id: bookBranch,
        customer_id: userId,
        type: 'follow_up',
        scheduled_for: new Date(bookDate).toISOString(),
        notes: `Test drive request — ${model.name}${variant ? ` · ${variant.name}` : ''}${bookNotes.trim() ? ` · ${bookNotes.trim()}` : ''}`,
      });
      toast.success(`Test drive requested — ${model.name}${variant ? ` ${variant.name}` : ''}`);
      setBooking(null);
      setDetailModelId(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to request a test drive');
    }
  };

  const SpecPill = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null }) => (
    <div className="flex items-center gap-3 rounded-[10px] border border-border/80 bg-card px-3.5 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-muted text-foreground [&_svg]:size-[18px] [&_svg]:stroke-[1.75]">{icon}</span>
      <div className="min-w-0">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
        <p className={cn('mt-0.5 truncate text-[13.5px] font-medium', value ? 'text-foreground' : 'text-muted-foreground')}>{value ?? 'On request'}</p>
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Vehicle Shop"
        title="Explore the new Tata EV line-up"
        description="Discover the latest electric vehicles, compare variants and book a test drive at your nearest dealership. Specifications are shown only once verified by the manufacturer."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/app/vehicles"><Car /> My garage</Link>
          </Button>
        }
      />

      {/* Featured model */}
      {featured && (
        <section className="surface-studio mb-8">
          <div className="grid md:grid-cols-[1.25fr_1fr]">
            <div className="relative aspect-[16/10] md:aspect-auto md:min-h-[300px]">
              {vehicleImage(featured.slug) ? (
                <img src={vehicleImage(featured.slug)!} alt={featured.name} className="absolute inset-0 h-full w-full scale-[1.03] object-cover" width={1280} height={854} fetchPriority="high" />
              ) : (
                <div className="flex h-full min-h-[220px] items-center justify-center"><span className="font-display text-[26px] font-semibold text-muted-foreground/40">{featured.name}</span></div>
              )}
              <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                <Badge variant="default">Featured</Badge>
                {ownedVehicle(featured) && <Badge variant="success"><BadgeCheck className="size-3" /> In your garage</Badge>}
              </div>
            </div>
            <div className="flex flex-col justify-center border-t border-border/70 bg-card/85 p-6 backdrop-blur md:border-l md:border-t-0 lg:p-8">
              <p className="eyebrow">{manufacturerName(featured)}</p>
              <h2 className="mt-2 font-display text-[26px] font-semibold leading-tight tracking-[-0.03em] sm:text-[30px]">{featured.name}</h2>
              <p className="mt-1 text-[13.5px] text-muted-foreground">{featured.segment} · {BODY_LABEL[featured.body_type] ?? featured.body_type}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {variantsOf(featured).slice(0, 5).map((v) => (
                  <span key={v.id} className="rounded-[7px] border border-border bg-card px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground">{v.name}</span>
                ))}
                {variantsOf(featured).length > 5 && <span className="rounded-[7px] bg-muted px-2.5 py-1 text-[11.5px] text-muted-foreground">+{variantsOf(featured).length - 5} more</span>}
              </div>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button onClick={() => openBooking(featured)}><CalendarClock /> Book a test drive</Button>
                <Button variant="outline" onClick={() => setDetailModelId(featured.id)}>View details</Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Filters */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setFilter('all')}
          className={cn('rounded-[9px] border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors duration-150', filter === 'all' ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}
        >
          All models
        </button>
        {bodyTypes.map((b) => (
          <button
            key={b}
            onClick={() => setFilter(b)}
            className={cn('rounded-[9px] border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors duration-150', filter === b ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}
          >
            {BODY_LABEL[b] ?? b}
          </button>
        ))}
        <span className="ml-auto text-[12px] text-muted-foreground">{visible.length} model{visible.length === 1 ? '' : 's'}</span>
      </div>

      {/* Model grid */}
      {visible.length === 0 ? (
        <EmptyState icon={<Car />} title="No models available" description="The catalogue is being updated by the manufacturer." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((m) => {
            const variants = variantsOf(m);
            const specs = verifiedSpecs(variants);
            const owned = ownedVehicle(m);
            const img = vehicleImage(m.slug);
            return (
              <Card key={m.id} className="group flex flex-col overflow-hidden p-0 transition-all duration-200 hover:-translate-y-px hover:border-foreground/15 hover:shadow-lift">
                <button type="button" onClick={() => setDetailModelId(m.id)} className="relative block aspect-[16/10] overflow-hidden bg-[#EEF1F5] text-left dark:bg-[#1E232B]" aria-label={`View ${m.name}`}>
                  {img ? (
                    <img src={img} alt={m.name} loading="lazy" decoding="async" width={1280} height={854} className="absolute inset-0 h-full w-full scale-[1.05] object-cover transition-transform duration-300 group-hover:scale-[1.08]" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center font-display text-[20px] font-semibold text-muted-foreground/40">{m.name}</span>
                  )}
                  {owned && (
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-[7px] border border-border bg-card/90 px-2 py-[3px] text-[10.5px] font-medium text-foreground backdrop-blur">
                      <BadgeCheck className="size-3 text-[hsl(var(--success))]" /> In your garage
                    </span>
                  )}
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[17px] font-semibold tracking-[-0.015em]">{m.name}</h3>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">{m.segment} · {BODY_LABEL[m.body_type] ?? m.body_type}</p>
                    </div>
                    <span className="shrink-0 rounded-[7px] border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{variants.length} variants</span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
                    <div className="flex items-center gap-2 rounded-[9px] bg-muted/60 px-3 py-2">
                      <BatteryCharging className="size-4 stroke-[1.75] text-muted-foreground" />
                      <span className="truncate">{specs.battery ? `${specs.battery} kWh` : 'Battery on request'}</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-[9px] bg-muted/60 px-3 py-2">
                      <Gauge className="size-4 stroke-[1.75] text-muted-foreground" />
                      <span className="truncate">{specs.range ? `${specs.range} km range` : 'Range on request'}</span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-1 items-end gap-2">
                    <Button size="sm" className="flex-1" onClick={() => openBooking(m, selectedVariant(m))}><CalendarClock /> Test drive</Button>
                    <Button size="sm" variant="outline" onClick={() => setDetailModelId(m.id)}>Details <ChevronRight /></Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* How it works */}
      <section className="mt-10">
        <SectionHeading title="How buying works" description="From showroom to your garage in three simple steps" />
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { step: '01', title: 'Book a test drive', text: 'Pick a model and variant, choose a dealership and a convenient time. The dealership confirms your slot.' },
            { step: '02', title: 'Visit the dealership', text: 'Experience the vehicle, discuss variants, financing and delivery timelines with the sales team.' },
            { step: '03', title: 'Add it to your garage', text: 'After delivery, register the vehicle in My Vehicles to track warranty, service and complaints.' },
          ].map((s) => (
            <Card key={s.step} className="p-5">
              <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-muted-foreground">{s.step}</p>
              <h3 className="mt-2 font-display text-[16px] font-semibold tracking-[-0.015em]">{s.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{s.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <div className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-border bg-muted/40 p-4 text-[12px] leading-relaxed text-muted-foreground">
        <BadgeCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p>
          Vehicle specifications (battery capacity, range and charging) are maintained by the manufacturer and are shown only when marked as verified — otherwise they appear as “on request”.
          To register a vehicle you already own, use <Link to="/app/vehicles" className="link">My garage</Link>.
        </p>
      </div>

      {/* -------------------------------------------------- Model detail dialog */}
      <Dialog open={detailModel !== null} onOpenChange={(o) => !o && setDetailModelId(null)}>
        <DialogContent className="max-w-2xl">
          {detailModel && (() => {
            const variants = variantsOf(detailModel);
            const variant = selectedVariant(detailModel);
            const specs = verifiedSpecs(variants);
            const owned = ownedVehicle(detailModel);
            const img = vehicleImage(detailModel.slug);
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex flex-wrap items-center gap-2">
                    {detailModel.name}
                    {owned && <Badge variant="success"><BadgeCheck className="size-3" /> In your garage · {formatRegistration(owned.registration_number)}</Badge>}
                  </DialogTitle>
                  <DialogDescription>{manufacturerName(detailModel)} · {detailModel.segment} · {BODY_LABEL[detailModel.body_type] ?? detailModel.body_type}</DialogDescription>
                </DialogHeader>
                <DialogBody>
                  <div className="relative aspect-[16/9] overflow-hidden rounded-[12px] border border-border bg-[#EEF1F5] dark:bg-[#1E232B]">
                    {img ? (
                      <img src={img} alt={detailModel.name} className="absolute inset-0 h-full w-full scale-[1.04] object-cover" width={1280} height={854} />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center font-display text-[22px] font-semibold text-muted-foreground/40">{detailModel.name}</span>
                    )}
                  </div>

                  <div>
                    <p className="eyebrow mb-2">Choose a variant</p>
                    <div className="flex flex-wrap gap-2">
                      {variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setVariantByModel((s) => ({ ...s, [detailModel.id]: v.id }))}
                          className={cn(
                            'rounded-[9px] border px-3.5 py-2 text-[12.5px] font-medium transition-colors duration-150',
                            variant?.id === v.id ? 'border-primary bg-primary-soft/70 text-primary' : 'border-border bg-card text-muted-foreground hover:border-foreground/20 hover:text-foreground',
                          )}
                        >
                          {v.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="eyebrow mb-2">Specifications · {variant?.name ?? 'Select a variant'}</p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <SpecPill icon={<BatteryCharging />} label="Battery capacity" value={variant?.specs_verified && variant.battery_capacity_kwh ? `${variant.battery_capacity_kwh} kWh` : specs.battery ? `${specs.battery} kWh` : null} />
                      <SpecPill icon={<Gauge />} label="Rated range" value={variant?.specs_verified && variant.range_km ? `${variant.range_km} km` : specs.range ? `${specs.range} km` : null} />
                      <SpecPill icon={<Zap />} label="Data status" value={variant?.specs_verified ? 'Verified by manufacturer' : null} />
                      <SpecPill icon={<PlugZap />} label="Segment" value={`${detailModel.segment} · ${BODY_LABEL[detailModel.body_type] ?? detailModel.body_type}`} />
                    </div>
                    {!variant?.specs_verified && (
                      <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
                        Detailed specifications for this variant are being verified with the manufacturer and will appear here once confirmed. Please ask the dealership for the latest brochure.
                      </p>
                    )}
                  </div>

                  {owned && (
                    <div className="rounded-[10px] border border-[hsl(var(--success)/0.25)] bg-[hsl(var(--success)/0.06)] p-3.5 text-[12.5px]">
                      <p className="flex items-center gap-2 font-medium text-foreground"><CheckCircle2 className="size-4 text-[hsl(var(--success))]" /> You already own this model</p>
                      <p className="mt-1 text-muted-foreground">{formatRegistration(owned.registration_number)} · {variants.find((v) => v.id === owned.variant_id)?.name ?? 'Variant'} — manage it from <Link to="/app/vehicles" className="link" onClick={() => setDetailModelId(null)}>My garage</Link>.</p>
                    </div>
                  )}
                </DialogBody>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDetailModelId(null)}>Close</Button>
                  <Button onClick={() => openBooking(detailModel, variant)}><CalendarClock /> Book a test drive</Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* -------------------------------------------------- Test drive dialog */}
      <Dialog open={booking !== null} onOpenChange={(o) => !o && setBooking(null)}>
        <DialogContent>
          {booking && (
            <>
              <DialogHeader>
                <DialogTitle>Book a test drive</DialogTitle>
                <DialogDescription>{booking.model.name}{booking.variant ? ` · ${booking.variant.name}` : ''} — choose a dealership and a preferred time. The dealership will confirm your slot.</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <Field label="Dealership / showroom" required>
                  <Select value={bookBranch} onChange={(e) => setBookBranch(e.target.value)}>
                    {branches.map((b) => {
                      const dealer = db.dealerships.find((d) => d.id === b.dealership_id);
                      return <option key={b.id} value={b.id}>{dealer?.name ?? b.name} — {b.city}</option>;
                    })}
                  </Select>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Variant">
                    <Select value={booking.variant?.id ?? ''} onChange={(e) => {
                      const v = variantsOf(booking.model).find((x) => x.id === e.target.value);
                      setBooking({ ...booking, variant: v });
                    }}>
                      {variantsOf(booking.model).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="Preferred date & time" required>
                    <Input type="datetime-local" value={bookDate} min={toDateTimeInput(new Date().toISOString())} onChange={(e) => setBookDate(e.target.value)} />
                  </Field>
                </div>
                <div className="flex items-start gap-3 rounded-[10px] border border-border/80 bg-muted/40 p-3.5 text-[12px] text-muted-foreground">
                  <Store className="mt-0.5 size-4 shrink-0" />
                  <p>{db.branches.find((b) => b.id === bookBranch)?.name ?? 'Select a dealership'} · {db.branches.find((b) => b.id === bookBranch)?.city ?? ''}{db.branches.find((b) => b.id === bookBranch)?.phone ? ` · ${db.branches.find((b) => b.id === bookBranch)?.phone}` : ''}</p>
                </div>
                <Field label="Note for the dealership">
                  <Textarea rows={2} placeholder="Anything you would like to discuss — exchange, finance, preferred colour…" value={bookNotes} onChange={(e) => setBookNotes(e.target.value)} />
                </Field>
                <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground"><MapPin className="size-3.5" /> Your request will appear under Upcoming service on your dashboard.</p>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setBooking(null)}>Cancel</Button>
                <Button onClick={submitBooking}><CalendarClock /> Request test drive</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <span className="hidden"><Users /><Plus /><ArrowRight /></span>
    </div>
  );
}

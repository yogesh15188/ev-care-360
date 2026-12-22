import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle, ArrowRight, BadgeCheck, CheckCircle2, Flame, FlameKindling, MapPin, Phone, PhoneCall, ShieldAlert, Siren, TriangleAlert, Wind, Zap,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { formatRegistration } from '@/lib/utils';
import type { Complaint } from '@/lib/types';
import { Badge, Button, Card, Field, Select, Textarea } from '@/components/ui/primitives';
import { KeyValue } from '@/components/shared';

const SAFETY_TIPS = [
  { icon: <MapPin />, title: 'Stop safely', text: 'Pull over away from traffic, switch on hazard lights and engage the parking brake.' },
  { icon: <Wind />, title: 'Move away from smoke or fire', text: 'If you see smoke or flames, switch off the vehicle, keep people at least 15 metres away and call 112.' },
  { icon: <Zap />, title: 'Do not charge or restart', text: 'Do not attempt to charge, jump-start or drive a vehicle with a burning smell or battery warning.' },
  { icon: <Phone />, title: 'Call before towing', text: 'Use the verified helplines below. If anyone is injured, call 108 for an ambulance first.' },
];

export default function Emergency() {
  const { db, ctx, userId } = useSession();
  const submitComplaint = useAppStore((s) => s.submitComplaint);
  const myVehicles = db.vehicles.filter((v) => v.owner_id === userId);
  const emergencyCategories = db.categories.filter((c) => c.triggers_emergency && c.is_active);
  const contacts = [...db.emergencyContacts].sort((a, b) => Number(b.is_verified) - Number(a.is_verified) || a.sort_order - b.sort_order);

  const [vehicleId, setVehicleId] = React.useState(myVehicles.find((v) => v.is_primary)?.id ?? myVehicles[0]?.id ?? '');
  const [categoryId, setCategoryId] = React.useState(emergencyCategories[0]?.id ?? '');
  const [description, setDescription] = React.useState('');
  const [locationConsent, setLocationConsent] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<Complaint | null>(null);

  if (!ctx || !userId) return null;

  const category = emergencyCategories.find((c) => c.id === categoryId);
  const vehicle = myVehicles.find((v) => v.id === vehicleId);

  const submit = () => {
    if (!vehicle) return toast.error('Select your vehicle.');
    if (!category) return toast.error('Select what is happening.');
    setSubmitting(true);
    window.setTimeout(() => {
      try {
        const title = `EMERGENCY — ${category.name}${vehicle ? ` (${formatRegistration(vehicle.registration_number)})` : ''}`;
        const created = submitComplaint(
          {
            vehicle_id: vehicle.id,
            category_id: category.id,
            title: title.slice(0, 150),
            description: description.trim() || `Customer reported an emergency situation: ${category.name}. Vehicle requires immediate assistance.`,
            frequency: 'once',
            incident_at: new Date().toISOString(),
            location_consent: locationConsent,
            location_address: locationConsent ? `${ctx.profile.city ?? ''}, ${ctx.profile.state ?? ''}` : undefined,
            location_city: ctx.profile.city,
            location_state: ctx.profile.state,
            odometer_km: vehicle.odometer_km,
            vehicle_condition: category.code === 'brake_problems' ? 'limited' : 'not_drivable',
            previous_occurrence: false,
            preferred_contact_method: 'phone',
            priority: 'emergency',
            branch_id: vehicle.preferred_branch_id,
            source: 'mobile_app',
            language: ctx.profile.preferred_language,
          },
          [],
        );
        setResult(created);
        toast.error('Emergency complaint raised — help is being notified', { duration: 6000 });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Unable to raise emergency complaint');
      } finally {
        setSubmitting(false);
      }
    }, 500);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-red-700 via-red-600 to-rose-600 p-6 text-white shadow-lift sm:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(90%_90%_at_100%_0%,rgba(255,255,255,0.22),transparent_60%)]" />
        <div className="absolute -right-10 -top-10 size-56 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest backdrop-blur">
              <Siren className="size-3.5 animate-pulse" /> Emergency assistance
            </span>
            <h1 className="mt-4 font-display text-2xl font-extrabold leading-tight sm:text-3xl">Is someone in danger right now?</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/90">
              If there is smoke, fire, a burning smell, severe overheating, brake failure or the vehicle shuts down in traffic — call emergency services first, then raise an urgent complaint. You do not need to fill a long form.
            </p>
          </div>
          <div className="relative flex size-20 shrink-0 items-center justify-center rounded-3xl bg-white/15 backdrop-blur">
            <ShieldAlert className="size-10 animate-pulse-ring rounded-full" />
          </div>
        </div>
        <div className="relative mt-6 grid gap-3 sm:grid-cols-2">
          <a href="tel:112" className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-navy-900 shadow-lg transition-transform hover:scale-[1.01]">
            <span className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-red-500 text-white"><PhoneCall className="size-5" /></span>
              <span>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Call now</span>
                <span className="block font-display text-lg font-extrabold">112 — Emergency</span>
              </span>
            </span>
            <ArrowRight className="size-4 text-slate-400" />
          </a>
          <a href="tel:108" className="flex items-center justify-between gap-3 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 backdrop-blur transition-colors hover:bg-white/15">
            <span className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/20"><TriangleAlert className="size-5" /></span>
              <span>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-white/70">Medical emergency</span>
                <span className="block font-display text-lg font-extrabold">108 — Ambulance</span>
              </span>
            </span>
            <ArrowRight className="size-4 text-white/60" />
          </a>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {/* Urgent complaint */}
          {result ? (
            <div className="">
              <Card className="overflow-hidden">
                <div className="flex items-center gap-3 border-b border-emerald-500/20 bg-emerald-500/[0.07] px-5 py-4">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-500 text-white"><CheckCircle2 className="size-5" /></span>
                  <div>
                    <p className="font-display text-base font-bold">Emergency complaint raised</p>
                    <p className="text-xs text-muted-foreground">The service centre and manufacturer have been alerted with emergency priority.</p>
                  </div>
                </div>
                <div className="grid gap-3 p-5 sm:grid-cols-2">
                  <KeyValue label="Complaint ID" value={<span className="font-mono">{result.complaint_number}</span>} />
                  <KeyValue label="Priority" value={<Badge variant="danger">Emergency · immediate response</Badge>} />
                  <KeyValue label="Assigned dealership" value={db.dealerships.find((d) => d.id === result.current_dealership_id)?.name ?? 'Routing'} />
                  <KeyValue label="Service centre" value={db.branches.find((b) => b.id === result.current_branch_id)?.name ?? '—'} />
                </div>
                <div className="flex flex-col gap-2 border-t border-border/70 bg-muted/20 px-5 py-4 sm:flex-row">
                  <Button asChild className="flex-1"><Link to={`/app/complaints/${result.id}`}>Track emergency complaint <ArrowRight /></Link></Button>
                  <Button variant="outline" onClick={() => setResult(null)}>Raise another</Button>
                </div>
              </Card>
            </div>
          ) : (
            <Card className="p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-600"><AlertTriangle className="size-5" /></span>
                <div>
                  <h2 className="font-display text-lg font-semibold">Urgent reporting — 3 fields only</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Send an emergency alert to your service centre. Our team will call you back on the number linked to your account.</p>
                </div>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Vehicle" required>
                  <Select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                    <option value="">Select your vehicle</option>
                    {myVehicles.map((v) => (
                      <option key={v.id} value={v.id}>{db.models.find((m) => m.id === v.model_id)?.name} · {formatRegistration(v.registration_number)}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="What is happening?" required>
                  <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                    {emergencyCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Briefly describe the situation (optional)" className="mt-4">
                <Textarea rows={3} placeholder="e.g. Strong burning smell from under the rear seat after fast charging, vehicle parked on the roadside." value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
              <label className="mt-4 flex items-center gap-2.5 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={locationConsent} onChange={(e) => setLocationConsent(e.target.checked)} />
                Share my approximate location ({ctx.profile.city ?? 'current city'}) with the emergency team
              </label>
              <Button variant="destructive" size="lg" className="mt-5 w-full animate-pulse-ring" onClick={submit} disabled={submitting || !vehicleId}>
                <Siren /> {submitting ? 'Sending alert…' : 'Send emergency alert'}
              </Button>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">This creates a real complaint with Emergency priority, an immediate alert to the dealership and manufacturer, and the shortest SLA (15 minutes).</p>
            </Card>
          )}

          {/* Contacts */}
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold">Emergency contacts</h2>
            <p className="mt-1 text-sm text-muted-foreground">Only contacts verified by the platform administrator are highlighted as verified.</p>
            <div className="mt-4 space-y-3">
              {contacts.map((c) => (
                <div key={c.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${c.is_verified ? 'border-emerald-500/25 bg-emerald-500/[0.04]' : 'border-amber-500/25 bg-amber-500/[0.04]'}`}>
                  <div className="flex min-w-0 gap-3">
                    <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${c.is_verified ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'}`}>
                      <Phone className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{c.label}</p>
                        {c.is_verified ? <Badge variant="success"><BadgeCheck className="size-3" /> Verified</Badge> : <Badge variant="warning">Awaiting verification</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{c.description}</p>
                      <p className="mt-1 font-mono text-sm font-bold">{c.phone}</p>
                    </div>
                  </div>
                  {c.is_verified ? (
                    <Button asChild variant="success"><a href={`tel:${c.phone}`}><PhoneCall /> Call now</a></Button>
                  ) : (
                    <Button variant="outline" onClick={() => toast.info('This number is not yet verified. For immediate danger always call 112.')}>Verify locally</Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Side */}
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-display text-base font-semibold">While you wait</h2>
            <div className="mt-4 space-y-4">
              {SAFETY_TIPS.map((tip) => (
                <div key={tip.title} className="flex gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-600 [&_svg]:size-4">{tip.icon}</span>
                  <div>
                    <p className="text-sm font-semibold">{tip.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{tip.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="border-red-500/25 p-5">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <FlameKindling className="size-4" />
              <p className="text-sm font-semibold">Smoke or fire?</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Evacuate the vehicle immediately, keep bystanders away and call <a href="tel:112" className="link">112</a> before contacting the service centre. Do not open the bonnet or touch high-voltage components.</p>
            <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><Flame className="size-3.5 text-orange-500" /> Thermal runaway incidents are safety-critical and reviewed by the manufacturer.</div>
          </Card>

          <Button asChild variant="outline" className="w-full"><Link to="/app/home">Back to home</Link></Button>
        </div>
      </div>
    </div>
  );
}

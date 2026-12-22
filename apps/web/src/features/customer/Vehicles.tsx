import * as React from 'react';
import { toast } from 'sonner';
import {
  BadgeCheck, BatteryCharging, Calendar, Car, FileText, Plus, ShieldCheck, Star, Trash2, Upload, Eye, EyeOff, Wrench, MapPin, Store,
} from 'lucide-react';
import { useAppStore, type VehicleInput } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { COUNTRY_STATES, formatNumber, formatRegistration, isValidIndianRegistration, maskVin, normalizeRegistration, toDateInput } from '@/lib/utils';
import type { Vehicle } from '@/lib/types';
import { Badge, Button, Card, Field, Input, Select, Textarea } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { EmptyState, KeyValue, PageHeader } from '@/components/shared';
import { VehicleCard } from './VehicleCard';

interface FormState {
  model_id: string;
  variant_id: string;
  registration_number: string;
  chassis_number: string;
  motor_number: string;
  battery_serial_number: string;
  battery_capacity_kwh: string;
  manufacturing_year: string;
  purchase_date: string;
  registration_date: string;
  colour: string;
  odometer_km: string;
  selling_dealership_id: string;
  preferred_branch_id: string;
  warranty_status: Vehicle['warranty_status'];
  warranty_expiry_date: string;
  insurance_provider: string;
  insurance_policy_number: string;
  insurance_expiry_date: string;
  previous_service_history: string;
  is_primary: boolean;
}

const EMPTY_FORM: FormState = {
  model_id: '', variant_id: '', registration_number: '', chassis_number: '', motor_number: '', battery_serial_number: '',
  battery_capacity_kwh: '', manufacturing_year: String(new Date().getFullYear()), purchase_date: '', registration_date: '',
  colour: '', odometer_km: '0', selling_dealership_id: '', preferred_branch_id: '', warranty_status: 'active',
  warranty_expiry_date: '', insurance_provider: '', insurance_policy_number: '', insurance_expiry_date: '', previous_service_history: '', is_primary: false,
};

export default function CustomerVehicles() {
  const { db, userId } = useSession();
  const addVehicle = useAppStore((s) => s.addVehicle);
  const updateVehicle = useAppStore((s) => s.updateVehicle);
  const removeVehicle = useAppStore((s) => s.removeVehicle);
  const addVehicleDocument = useAppStore((s) => s.addVehicleDocument);

  const [addOpen, setAddOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Vehicle | null>(null);
  const [detail, setDetail] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [showVin, setShowVin] = React.useState(false);
  const [files, setFiles] = React.useState<Array<{ name: string; size: number; type: string; docType: 'rc' | 'invoice' | 'insurance' | 'vehicle_photo' | 'other' }>>([]);

  if (!userId) return null;
  const vehicles = db.vehicles.filter((v) => v.owner_id === userId);
  const activeBranches = db.branches.filter((b) => b.status === 'active' && b.is_service_centre);
  const activeDealers = db.dealerships.filter((d) => d.status === 'active');
  const manufacturer = db.manufacturers[0];
  const models = db.models.filter((m) => m.manufacturer_id === manufacturer.id && m.is_active);
  const variants = db.variants.filter((v) => v.model_id === form.model_id && v.is_active);
  const detailVehicle = vehicles.find((v) => v.id === detail) ?? null;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: '' }));
  };

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, is_primary: vehicles.length === 0 });
    setErrors({});
    setFiles([]);
    setEditing(null);
    setAddOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setForm({
      ...EMPTY_FORM,
      model_id: v.model_id,
      variant_id: v.variant_id ?? '',
      registration_number: v.registration_number,
      chassis_number: v.chassis_number ?? '',
      motor_number: v.motor_number ?? '',
      battery_serial_number: v.battery_serial_number ?? '',
      battery_capacity_kwh: v.battery_capacity_kwh != null ? String(v.battery_capacity_kwh) : '',
      manufacturing_year: v.manufacturing_year ? String(v.manufacturing_year) : '',
      purchase_date: toDateInput(v.purchase_date),
      registration_date: toDateInput(v.registration_date),
      colour: v.colour ?? '',
      odometer_km: String(v.odometer_km),
      selling_dealership_id: v.selling_dealership_id ?? '',
      preferred_branch_id: v.preferred_branch_id ?? '',
      warranty_status: v.warranty_status,
      warranty_expiry_date: toDateInput(v.warranty_expiry_date),
      insurance_provider: v.insurance_provider ?? '',
      insurance_policy_number: v.insurance_policy_number ?? '',
      insurance_expiry_date: toDateInput(v.insurance_expiry_date),
      previous_service_history: v.previous_service_history ?? '',
      is_primary: v.is_primary,
    });
    setErrors({});
    setFiles([]);
    setEditing(v);
    setAddOpen(true);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.model_id) e.model_id = 'Select the vehicle model.';
    if (!isValidIndianRegistration(form.registration_number)) e.registration_number = 'Use a valid Indian registration number, e.g. TN 38 AB 1234.';
    if (form.chassis_number && !/^[A-HJ-NPR-Z0-9]{11,17}$/i.test(form.chassis_number.trim())) e.chassis_number = 'VIN / chassis number must be 11–17 letters or digits (no I, O, Q).';
    if (form.odometer_km !== '' && (Number(form.odometer_km) < 0 || Number.isNaN(Number(form.odometer_km)))) e.odometer_km = 'Enter a valid odometer reading.';
    if (form.battery_capacity_kwh && (Number(form.battery_capacity_kwh) <= 0 || Number(form.battery_capacity_kwh) > 300)) e.battery_capacity_kwh = 'Enter battery capacity in kWh (e.g. 45).';
    if (form.manufacturing_year && (Number(form.manufacturing_year) < 2000 || Number(form.manufacturing_year) > new Date().getFullYear() + 1)) e.manufacturing_year = 'Enter a valid manufacturing year.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = () => {
    if (!validate()) return;
    const payload: VehicleInput = {
      manufacturer_id: manufacturer.id,
      model_id: form.model_id,
      variant_id: form.variant_id || null,
      registration_number: normalizeRegistration(form.registration_number),
      chassis_number: form.chassis_number || undefined,
      motor_number: form.motor_number || undefined,
      battery_serial_number: form.battery_serial_number || undefined,
      battery_capacity_kwh: form.battery_capacity_kwh ? Number(form.battery_capacity_kwh) : null,
      manufacturing_year: form.manufacturing_year ? Number(form.manufacturing_year) : undefined,
      purchase_date: form.purchase_date || undefined,
      registration_date: form.registration_date || undefined,
      colour: form.colour || undefined,
      odometer_km: Number(form.odometer_km) || 0,
      selling_dealership_id: form.selling_dealership_id || undefined,
      preferred_branch_id: form.preferred_branch_id || undefined,
      warranty_status: form.warranty_status,
      warranty_expiry_date: form.warranty_expiry_date || undefined,
      insurance_provider: form.insurance_provider || undefined,
      insurance_policy_number: form.insurance_policy_number || undefined,
      insurance_expiry_date: form.insurance_expiry_date || undefined,
      previous_service_history: form.previous_service_history || undefined,
      is_primary: form.is_primary,
    };
    try {
      if (editing) {
        updateVehicle(editing.id, {
          ...payload,
          variant_id: payload.variant_id,
          chassis_number: payload.chassis_number,
          odometer_km: payload.odometer_km ?? editing.odometer_km,
          battery_capacity_kwh: payload.battery_capacity_kwh ?? null,
        });
        toast.success('Vehicle updated');
      } else {
        const created = addVehicle(payload, files.map((f) => ({ doc_type: f.docType, file_name: f.name, size_bytes: f.size, mime_type: f.type || 'application/octet-stream' })));
        toast.success(`${formatRegistration(created.registration_number)} added to your garage`);
      }
      setAddOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save vehicle');
    }
  };

  const branchFor = (v: Vehicle) => db.branches.find((b) => b.id === v.preferred_branch_id);
  const modelFor = (v: Vehicle) => db.models.find((m) => m.id === v.model_id);
  const variantFor = (v: Vehicle) => db.variants.find((x) => x.id === v.variant_id);

  const docTypeLabel: Record<string, string> = { rc: 'Registration Certificate', invoice: 'Purchase Invoice', insurance: 'Insurance', vehicle_photo: 'Vehicle photograph', other: 'Other document' };

  return (
    <div>
      <PageHeader
        eyebrow="My garage"
        title="My Vehicles"
        description="Register multiple electric vehicles under one account. Unavailable or non-essential details stay optional — you can add them later."
        actions={<Button onClick={openAdd}><Plus /> Add vehicle</Button>}
      />

      {vehicles.length === 0 ? (
        <EmptyState icon={<Car />} title="Your garage is empty" description="Register your EV to raise complaints, track warranty and book service." action={<Button onClick={openAdd}><Plus /> Add vehicle</Button>} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((v) => (
            <div key={v.id} className="space-y-3">
              <VehicleCard vehicle={v} onClick={() => setDetail(v.id)} />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setDetail(v.id)}><FileText /> Details & documents</Button>
                <Button size="sm" variant="ghost" onClick={() => openEdit(v)}>Edit</Button>
                {!v.is_primary && (
                  <Button size="sm" variant="ghost" onClick={() => { updateVehicle(v.id, { is_primary: true }); toast.success('Primary vehicle updated'); }}>
                    <Star /> Make primary
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    try { removeVehicle(v.id); toast.success('Vehicle removed'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Cannot remove vehicle'); }
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 rounded-2xl border border-border/70 bg-muted/30 p-4 text-xs leading-relaxed text-muted-foreground">
        <p className="font-semibold text-foreground">Verification & duplicates</p>
        <p className="mt-1">Registration numbers are validated against Indian formats and stored in canonical form. A registration number can be verified only once across the platform; dealerships or platform administrators verify the RC and invoice you upload. Demo: vehicles you add start as "Unverified".</p>
      </div>

      {/* ------------------------------------------------ Add / edit dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit vehicle' : 'Add a vehicle'}</DialogTitle>
            <DialogDescription>All technical fields are optional where information is not available to you.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="space-y-5">
              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Vehicle identity</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Manufacturer">
                    <Select value={manufacturer.id} disabled><option value={manufacturer.id}>{manufacturer.name}</option></Select>
                  </Field>
                  <Field label="Model" required error={errors.model_id}>
                    <Select value={form.model_id} onChange={(e) => { set('model_id', e.target.value); set('variant_id', ''); }}>
                      <option value="">Select model</option>
                      {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="Variant">
                    <Select value={form.variant_id} onChange={(e) => set('variant_id', e.target.value)} disabled={!form.model_id}>
                      <option value="">{form.model_id ? 'Select variant' : 'Select a model first'}</option>
                      {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="Registration number" required error={errors.registration_number} hint="Format: TN 38 AB 1234">
                    <Input
                      placeholder="TN 38 AB 1234"
                      className="font-mono uppercase tracking-wider"
                      value={form.registration_number}
                      onChange={(e) => set('registration_number', e.target.value.toUpperCase())}
                      onBlur={(e) => set('registration_number', formatRegistration(e.target.value))}
                    />
                  </Field>
                  <Field label="Chassis number / VIN" error={errors.chassis_number} hint="17 characters, usually starts with MAT">
                    <Input className="font-mono uppercase" value={form.chassis_number} onChange={(e) => set('chassis_number', e.target.value.toUpperCase())} maxLength={17} />
                  </Field>
                  <Field label="Colour">
                    <Input placeholder="Pristine White" value={form.colour} onChange={(e) => set('colour', e.target.value)} />
                  </Field>
                  <Field label="Manufacturing year">
                    <Input type="number" value={form.manufacturing_year} onChange={(e) => set('manufacturing_year', e.target.value)} />
                  </Field>
                  <Field label="Current odometer (km)" error={errors.odometer_km}>
                    <Input type="number" inputMode="numeric" value={form.odometer_km} onChange={(e) => set('odometer_km', e.target.value)} />
                  </Field>
                </div>
              </div>

              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">EV & battery details</p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Battery serial number">
                    <Input value={form.battery_serial_number} onChange={(e) => set('battery_serial_number', e.target.value)} />
                  </Field>
                  <Field label="Motor number" hint="Where applicable">
                    <Input value={form.motor_number} onChange={(e) => set('motor_number', e.target.value)} />
                  </Field>
                  <Field label="Battery capacity (kWh)" error={errors.battery_capacity_kwh} hint="From your invoice / RC">
                    <Input type="number" step="0.1" placeholder="e.g. 45" value={form.battery_capacity_kwh} onChange={(e) => set('battery_capacity_kwh', e.target.value)} />
                  </Field>
                </div>
              </div>

              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Ownership, warranty & insurance</p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Purchase date">
                    <Input type="date" value={form.purchase_date} onChange={(e) => set('purchase_date', e.target.value)} max={new Date().toISOString().slice(0, 10)} />
                  </Field>
                  <Field label="Registration date">
                    <Input type="date" value={form.registration_date} onChange={(e) => set('registration_date', e.target.value)} max={new Date().toISOString().slice(0, 10)} />
                  </Field>
                  <Field label="Warranty status">
                    <Select value={form.warranty_status} onChange={(e) => set('warranty_status', e.target.value as Vehicle['warranty_status'])}>
                      <option value="active">Active</option>
                      <option value="extended">Extended</option>
                      <option value="expired">Expired</option>
                      <option value="unknown">Not sure</option>
                    </Select>
                  </Field>
                  <Field label="Warranty expiry date">
                    <Input type="date" value={form.warranty_expiry_date} onChange={(e) => set('warranty_expiry_date', e.target.value)} />
                  </Field>
                  <Field label="Insurance provider">
                    <Input placeholder="e.g. ICICI Lombard" value={form.insurance_provider} onChange={(e) => set('insurance_provider', e.target.value)} />
                  </Field>
                  <Field label="Insurance expiry date">
                    <Input type="date" value={form.insurance_expiry_date} onChange={(e) => set('insurance_expiry_date', e.target.value)} />
                  </Field>
                  <Field label="Policy number" className="sm:col-span-2">
                    <Input value={form.insurance_policy_number} onChange={(e) => set('insurance_policy_number', e.target.value)} />
                  </Field>
                </div>
                <Field label="Previous service history" className="mt-4" hint="Optional — any repairs or services before this account">
                  <Textarea className="min-h-[70px]" placeholder="e.g. First service at 12,000 km, software update applied" value={form.previous_service_history} onChange={(e) => set('previous_service_history', e.target.value)} />
                </Field>
              </div>

              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Dealership & service preference</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Selling dealership">
                    <Select value={form.selling_dealership_id} onChange={(e) => set('selling_dealership_id', e.target.value)}>
                      <option value="">Select dealership</option>
                      {activeDealers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="Preferred service centre">
                    <Select value={form.preferred_branch_id} onChange={(e) => set('preferred_branch_id', e.target.value)}>
                      <option value="">Select service centre</option>
                      {activeBranches.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.city}</option>)}
                    </Select>
                  </Field>
                </div>
              </div>

              {!editing && (
                <div>
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Documents (optional)</p>
                  <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center transition-colors hover:border-primary/40 hover:bg-primary/[0.03]">
                    <Upload className="size-5 text-primary" />
                    <span className="text-sm font-medium">Upload RC, purchase invoice, insurance or vehicle photos</span>
                    <span className="text-xs text-muted-foreground">PDF, JPG, PNG, HEIC · up to 25 MB each</span>
                    <input
                      type="file"
                      className="hidden"
                      multiple
                      accept="application/pdf,image/*"
                      onChange={(e) => {
                        const list = Array.from(e.target.files ?? []);
                        setFiles((f) => [
                          ...f,
                          ...list.map((file, i) => ({
                            name: file.name,
                            size: file.size,
                            type: file.type,
                            docType: (/rc|reg/i.test(file.name) ? 'rc' : /invoice|bill/i.test(file.name) ? 'invoice' : /insur|policy/i.test(file.name) ? 'insurance' : i === 0 && /\.(jpe?g|png|heic)$/i.test(file.name) ? 'vehicle_photo' : 'other') as 'rc' | 'invoice' | 'insurance' | 'vehicle_photo' | 'other',
                          })),
                        ]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {files.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {files.map((f, i) => (
                        <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2 text-sm">
                          <span className="flex min-w-0 items-center gap-2"><FileText className="size-4 shrink-0 text-primary" /><span className="truncate">{f.name}</span></span>
                          <span className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{(f.size / 1024).toFixed(0)} KB</span>
                            <button type="button" className="text-muted-foreground hover:text-destructive" onClick={() => setFiles((x) => x.filter((_, idx) => idx !== i))}><Trash2 className="size-4" /></button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <label className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={form.is_primary} onChange={(e) => set('is_primary', e.target.checked)} />
                Set as my primary vehicle
              </label>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button onClick={submit}>{editing ? 'Save changes' : 'Add vehicle'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------ Detail dialog */}
      <Dialog open={Boolean(detailVehicle)} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl">
          {detailVehicle && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {modelFor(detailVehicle)?.name}
                  {detailVehicle.verification_status === 'verified' ? <Badge variant="success"><BadgeCheck className="size-3" /> Verified</Badge> : <Badge variant="warning">{detailVehicle.verification_status}</Badge>}
                </DialogTitle>
                <DialogDescription>{variantFor(detailVehicle)?.name ?? 'Variant not specified'} · {formatRegistration(detailVehicle.registration_number)}</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <Tabs defaultValue="overview">
                  <TabsList className="w-full">
                    <TabsTrigger value="overview" className="flex-1">Overview</TabsTrigger>
                    <TabsTrigger value="documents" className="flex-1">Documents ({detailVehicle.documents?.length ?? 0})</TabsTrigger>
                    <TabsTrigger value="service" className="flex-1">Service</TabsTrigger>
                  </TabsList>
                  <TabsContent value="overview">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <KeyValue label="Registration number" value={<span className="font-mono">{formatRegistration(detailVehicle.registration_number)}</span>} />
                      <KeyValue label="Colour" value={detailVehicle.colour} />
                      <KeyValue label="Chassis / VIN" value={
                        <span className="flex items-center gap-2 font-mono text-xs">
                          {showVin ? detailVehicle.chassis_number : maskVin(detailVehicle.chassis_number)}
                          {detailVehicle.chassis_number && (
                            <button onClick={() => setShowVin((s) => !s)} className="text-muted-foreground hover:text-foreground" aria-label="Toggle VIN visibility">{showVin ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}</button>
                          )}
                        </span>
                      } />
                      <KeyValue label="Motor number" value={detailVehicle.motor_number} />
                      <KeyValue label="Battery serial" value={detailVehicle.battery_serial_number} />
                      <KeyValue label="Battery capacity" value={detailVehicle.battery_capacity_kwh ? `${detailVehicle.battery_capacity_kwh} kWh` : 'Not provided'} />
                      <KeyValue label="Manufacturing year" value={detailVehicle.manufacturing_year} />
                      <KeyValue label="Odometer" value={`${formatNumber(detailVehicle.odometer_km)} km`} />
                      <KeyValue label="Purchase date" value={detailVehicle.purchase_date ? new Date(detailVehicle.purchase_date).toLocaleDateString('en-IN') : '—'} />
                      <KeyValue label="Registration date" value={detailVehicle.registration_date ? new Date(detailVehicle.registration_date).toLocaleDateString('en-IN') : '—'} />
                      <KeyValue label="Warranty" value={<span className="capitalize">{detailVehicle.warranty_status}{detailVehicle.warranty_expiry_date ? ` · till ${new Date(detailVehicle.warranty_expiry_date).toLocaleDateString('en-IN')}` : ''}</span>} />
                      <KeyValue label="Insurance" value={detailVehicle.insurance_provider ? `${detailVehicle.insurance_provider}${detailVehicle.insurance_expiry_date ? ` · till ${new Date(detailVehicle.insurance_expiry_date).toLocaleDateString('en-IN')}` : ''}` : '—'} />
                      <KeyValue label="Selling dealership" value={db.dealerships.find((d) => d.id === detailVehicle.selling_dealership_id)?.name} />
                      <KeyValue label="Preferred service centre" value={branchFor(detailVehicle)?.name} />
                    </div>
                    {detailVehicle.previous_service_history && (
                      <div className="mt-4 rounded-xl border border-border/70 bg-muted/30 p-3.5 text-sm">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Previous service history</p>
                        <p className="mt-1 leading-relaxed">{detailVehicle.previous_service_history}</p>
                      </div>
                    )}
                  </TabsContent>
                  <TabsContent value="documents">
                    {(detailVehicle.documents ?? []).length === 0 ? (
                      <EmptyState icon={<FileText />} title="No documents uploaded" description="Upload your RC and purchase invoice to speed up verification." />
                    ) : (
                      <ul className="space-y-2">
                        {(detailVehicle.documents ?? []).map((d) => (
                          <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3.5 py-2.5">
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><FileText className="size-4" /></span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium">{d.file_name}</span>
                                <span className="block text-[11px] text-muted-foreground">{docTypeLabel[d.doc_type]} · {(d.size_bytes / 1024).toFixed(0)} KB</span>
                              </span>
                            </span>
                            <Badge variant="outline" className="shrink-0">Private</Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                    <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 py-4 text-sm font-medium text-primary transition-colors hover:border-primary/40 hover:bg-primary/[0.03]">
                      <Upload className="size-4" /> Upload a document
                      <input
                        type="file"
                        className="hidden"
                        accept="application/pdf,image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          addVehicleDocument(detailVehicle.id, { doc_type: /rc|reg/i.test(file.name) ? 'rc' : /invoice/i.test(file.name) ? 'invoice' : /insur/i.test(file.name) ? 'insurance' : 'other', file_name: file.name, size_bytes: file.size, mime_type: file.type || 'application/octet-stream' });
                          toast.success('Document attached');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </TabsContent>
                  <TabsContent value="service">
                    {(() => {
                      const list = db.complaints.filter((c) => c.vehicle_id === detailVehicle.id && c.status !== 'draft').sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                      if (list.length === 0) return <EmptyState icon={<Wrench />} title="No complaints for this vehicle" description="Service records appear here once a complaint is resolved." />;
                      return (
                        <ul className="space-y-2">
                          {list.slice(0, 8).map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3.5 py-2.5">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{c.title}</p>
                                <p className="text-[11px] text-muted-foreground"><span className="font-mono">{c.complaint_number}</span> · {new Date(c.created_at).toLocaleDateString('en-IN')}</p>
                              </div>
                              <Badge variant="outline" className="shrink-0 capitalize">{c.status.replace(/_/g, ' ')}</Badge>
                            </li>
                          ))}
                        </ul>
                      );
                    })()}
                  </TabsContent>
                </Tabs>
                <div className="grid gap-2 pt-1 sm:grid-cols-3">
                  <div className="flex items-center gap-2 rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground"><Store className="size-3.5" /> {branchFor(detailVehicle)?.city ?? 'No branch'}</div>
                  <div className="flex items-center gap-2 rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground"><MapPin className="size-3.5" /> {branchFor(detailVehicle)?.state ?? '—'}</div>
                  <div className="flex items-center gap-2 rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground"><Calendar className="size-3.5" /> Added {new Date(detailVehicle.created_at).toLocaleDateString('en-IN')}</div>
                </div>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDetail(null)}>Close</Button>
                <Button onClick={() => { setDetail(null); openEdit(detailVehicle); }}>Edit vehicle</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Hidden helper to keep icons referenced */}
      <div className="hidden"><ShieldCheck /><BatteryCharging /><span>{COUNTRY_STATES.length}</span></div>
    </div>
  );
}

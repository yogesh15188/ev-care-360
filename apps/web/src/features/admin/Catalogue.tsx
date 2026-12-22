import * as React from 'react';
import { toast } from 'sonner';
import { BadgeCheck, BatteryCharging, Car, CircleHelp, Cog, Package, Pencil, Plus, ShieldAlert, ShieldCheck, Trash2, TriangleAlert, Wrench } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { PRIORITY_META } from '@/lib/catalog';
import { cn, formatNumber } from '@/lib/utils';
import { Badge, Button, Card, Field, Input, Select, Switch } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { EmptyState, PageHeader, StatCard } from '@/components/shared';
import type { Priority } from '@/lib/types';

const ICONS: Record<string, React.ReactNode> = { BatteryCharging: <BatteryCharging />, Cog: <Cog />, Package: <Package />, ShieldCheck: <ShieldCheck />, Wrench: <Wrench />, TriangleAlert: <TriangleAlert />, CircleHelp: <CircleHelp /> };

export default function AdminCatalogue() {
  const { db } = useSession();
  const upsertModel = useAppStore((s) => s.adminUpsertModel);
  const upsertVariant = useAppStore((s) => s.adminUpsertVariant);
  const deleteVariant = useAppStore((s) => s.adminDeleteVariant);
  const upsertCategory = useAppStore((s) => s.adminUpsertCategory);
  const verifyVehicle = useAppStore((s) => s.verifyVehicle);

  const manufacturer = db.manufacturers[0];
  const [modelOpen, setModelOpen] = React.useState(false);
  const [modelForm, setModelForm] = React.useState({ id: '', name: '', segment: 'EV', body_type: 'suv' });
  const [variantOpen, setVariantOpen] = React.useState<string | null>(null);
  const [variantForm, setVariantForm] = React.useState({ id: '', name: '', battery: '', range: '', verified: false });
  const [categoryOpen, setCategoryOpen] = React.useState(false);
  const [categoryForm, setCategoryForm] = React.useState({ id: '', name: '', description: '', priority: 'medium' as Priority, safety: false, emergency: false });
  const [vehicleQuery, setVehicleQuery] = React.useState('');

  const models = db.models.filter((m) => m.manufacturer_id === manufacturer.id);
  const vehicles = db.vehicles.filter((v) => {
    const q = vehicleQuery.trim().toLowerCase();
    if (!q) return true;
    const model = db.models.find((m) => m.id === v.model_id);
    const owner = db.profiles.find((p) => p.id === v.owner_id);
    return [v.registration_number, v.chassis_number ?? '', model?.name ?? '', owner?.full_name ?? ''].join(' ').toLowerCase().includes(q);
  });

  const saveModel = () => {
    try {
      if (modelForm.name.trim().length < 2) throw new Error('Model name is required.');
      upsertModel(modelForm.id ? { id: modelForm.id, name: modelForm.name.trim(), segment: modelForm.segment, body_type: modelForm.body_type, manufacturer_id: manufacturer.id } : { name: modelForm.name.trim(), segment: modelForm.segment, body_type: modelForm.body_type, manufacturer_id: manufacturer.id });
      toast.success(modelForm.id ? 'Model updated' : 'Model added to the catalogue');
      setModelOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to save model');
    }
  };

  const saveVariant = () => {
    try {
      if (variantForm.name.trim().length < 1) throw new Error('Variant name is required.');
      upsertVariant({
        id: variantForm.id || undefined,
        model_id: variantOpen!,
        name: variantForm.name.trim(),
        battery_capacity_kwh: variantForm.battery ? Number(variantForm.battery) : null,
        range_km: variantForm.range ? Number(variantForm.range) : null,
        specs_verified: variantForm.verified,
      });
      toast.success(variantForm.verified ? 'Variant saved — specifications marked verified' : 'Variant saved');
      setVariantOpen(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to save variant');
    }
  };

  const saveCategory = () => {
    try {
      if (categoryForm.name.trim().length < 3) throw new Error('Category name is required.');
      upsertCategory(categoryForm.id ? { id: categoryForm.id, name: categoryForm.name.trim(), description: categoryForm.description, default_priority: categoryForm.priority, is_safety_critical: categoryForm.safety, triggers_emergency: categoryForm.emergency } : { name: categoryForm.name.trim(), description: categoryForm.description, default_priority: categoryForm.priority, is_safety_critical: categoryForm.safety, triggers_emergency: categoryForm.emergency });
      toast.success(categoryForm.id ? 'Category updated' : 'Category created');
      setCategoryOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to save category');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue & governance"
        title="Vehicles & categories"
        description="Models, variants, battery specifications and complaint categories are fully data-driven — nothing is hardcoded in the apps. Technical specs stay unverified until you confirm them."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Models" value={models.length} icon={<Car />} hint={`${manufacturer.name}`} />
        <StatCard label="Variants" value={db.variants.filter((v) => models.some((m) => m.id === v.model_id)).length} icon={<Cog />} tone="cyan" hint={`${db.variants.filter((v) => v.specs_verified).length} specs verified`} />
        <StatCard label="Complaint categories" value={db.categories.length} icon={<Wrench />} tone="violet" hint={`${db.categories.filter((c) => c.is_safety_critical).length} safety-critical`} />
        <StatCard label="Customer vehicles" value={db.vehicles.length} icon={<Package />} tone="emerald" hint={`${db.vehicles.filter((v) => v.verification_status === 'verified').length} verified registrations`} />
      </div>

      <Card className="overflow-hidden">
        <Tabs defaultValue="models">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 p-4">
            <TabsList>
              <TabsTrigger value="models"><Car /> Models & variants</TabsTrigger>
              <TabsTrigger value="categories"><Wrench /> Complaint categories</TabsTrigger>
              <TabsTrigger value="vehicles"><Package /> Customer vehicles</TabsTrigger>
            </TabsList>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { setCategoryForm({ id: '', name: '', description: '', priority: 'medium', safety: false, emergency: false }); setCategoryOpen(true); }}><Plus /> Category</Button>
              <Button size="sm" onClick={() => { setModelForm({ id: '', name: '', segment: 'EV', body_type: 'suv' }); setModelOpen(true); }}><Plus /> Model</Button>
            </div>
          </div>

          {/* Models & variants */}
          <TabsContent value="models" className="p-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {models.map((m) => {
                const variants = db.variants.filter((v) => v.model_id === m.id);
                return (
                  <Card key={m.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-sm font-bold">{m.name}</h3>
                        <p className="text-[11px] text-muted-foreground">{m.segment} · {m.body_type}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="icon-sm" variant="ghost" onClick={() => { setModelForm({ id: m.id, name: m.name, segment: m.segment, body_type: m.body_type }); setModelOpen(true); }}><Pencil /></Button>
                        <Button size="icon-sm" variant="ghost" onClick={() => { setVariantOpen(m.id); setVariantForm({ id: '', name: '', battery: '', range: '', verified: false }); }} title="Add variant"><Plus /></Button>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5">
                      {variants.map((v) => (
                        <div key={v.id} className={cn('flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs', v.is_active ? 'border-border/70' : 'border-border/40 opacity-50')}>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{v.name}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {v.battery_capacity_kwh ? `${v.battery_capacity_kwh} kWh` : 'kWh pending'}{v.range_km ? ` · ${v.range_km} km` : ''}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            {v.specs_verified ? <Badge variant="success" className="px-1.5 py-0 text-[9px]"><BadgeCheck className="size-2.5" /> Verified</Badge> : <Badge variant="warning" className="px-1.5 py-0 text-[9px]"><ShieldAlert className="size-2.5" /> Unverified</Badge>}
                            <button className="text-muted-foreground hover:text-primary" onClick={() => { setVariantOpen(m.id); setVariantForm({ id: v.id, name: v.name, battery: v.battery_capacity_kwh?.toString() ?? '', range: v.range_km?.toString() ?? '', verified: v.specs_verified }); }}><Pencil className="size-3.5" /></button>
                            {v.is_active && <button className="text-muted-foreground hover:text-destructive" onClick={() => { deleteVariant(v.id); toast.success('Variant deactivated'); }}><Trash2 className="size-3.5" /></button>}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[10px] text-muted-foreground">Unverified specs are shown as “pending” everywhere in the product until you confirm them here.</p>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* Categories */}
          <TabsContent value="categories" className="p-4">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {db.categories.map((c) => (
                <button key={c.id} onClick={() => { setCategoryForm({ id: c.id, name: c.name, description: c.description, priority: c.default_priority, safety: c.is_safety_critical, emergency: c.triggers_emergency }); setCategoryOpen(true); }} className="rounded-2xl border border-border/70 p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className={cn('flex size-8 items-center justify-center rounded-lg [&_svg]:size-4', c.is_safety_critical ? 'bg-red-500/10 text-red-500' : 'bg-primary/10 text-primary')}>{ICONS[c.icon] ?? <CircleHelp />}</span>
                      <span className="text-sm font-semibold">{c.name}</span>
                    </span>
                    <Pencil className="size-3.5 shrink-0 text-muted-foreground" />
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-muted-foreground">{c.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="outline" className="text-[9px]">{c.code}</Badge>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold ${PRIORITY_META[c.default_priority].tone}`}>{PRIORITY_META[c.default_priority].label} default</span>
                    {c.is_safety_critical && <Badge variant="danger" className="px-1.5 py-0 text-[9px]">Safety-critical</Badge>}
                    {c.triggers_emergency && <Badge variant="danger" className="px-1.5 py-0 text-[9px]">Emergency flow</Badge>}
                  </div>
                </button>
              ))}
            </div>
          </TabsContent>

          {/* Vehicles */}
          <TabsContent value="vehicles" className="p-4">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Input className="max-w-sm" placeholder="Search registration, VIN, model or owner…" value={vehicleQuery} onChange={(e) => setVehicleQuery(e.target.value)} />
              <Badge variant="outline">{vehicles.length} vehicles</Badge>
            </div>
            {vehicles.length === 0 ? (
              <EmptyState icon={<Car />} title="No vehicles found" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-3 py-2.5 font-semibold">Vehicle</th>
                      <th className="px-3 py-2.5 font-semibold">Owner</th>
                      <th className="px-3 py-2.5 font-semibold">Registration</th>
                      <th className="px-3 py-2.5 font-semibold">VIN</th>
                      <th className="px-3 py-2.5 font-semibold">Verification</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {vehicles.map((v) => {
                      const model = db.models.find((m) => m.id === v.model_id);
                      const owner = db.profiles.find((p) => p.id === v.owner_id);
                      return (
                        <tr key={v.id} className="hover:bg-muted/40">
                          <td className="px-3 py-2.5">
                            <p className="font-medium">{model?.name}</p>
                            <p className="text-[11px] text-muted-foreground">{db.variants.find((x) => x.id === v.variant_id)?.name ?? '—'} · {v.colour ?? '—'}</p>
                          </td>
                          <td className="px-3 py-2.5">{owner?.full_name}<p className="text-[11px] text-muted-foreground">{owner?.city}</p></td>
                          <td className="px-3 py-2.5 font-mono text-xs">{v.registration_number}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">{v.chassis_number ? `${v.chassis_number.slice(0, 4)}••••${v.chassis_number.slice(-3)}` : '—'}</td>
                          <td className="px-3 py-2.5">
                            <Badge variant={v.verification_status === 'verified' ? 'success' : v.verification_status === 'rejected' ? 'danger' : 'warning'} className="capitalize">{v.verification_status}</Badge>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              {v.verification_status !== 'verified' && (
                                <Button size="sm" variant="outline" onClick={() => { try { verifyVehicle(v.id, 'verified'); toast.success(`${v.registration_number} verified`); } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed'); } }}>
                                  <BadgeCheck /> Verify
                                </Button>
                              )}
                              {v.verification_status === 'verified' && (
                                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { verifyVehicle(v.id, 'rejected'); toast.success('Verification revoked'); }}>
                                  <ShieldAlert /> Revoke
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </Card>

      {/* model dialog */}
      <Dialog open={modelOpen} onOpenChange={setModelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{modelForm.id ? 'Edit model' : 'Add vehicle model'}</DialogTitle>
            <DialogDescription>Models and variants are shared instantly with the mobile app and web dashboard.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Model name" required className="sm:col-span-2"><Input placeholder="e.g. Tata Avinya.ev" value={modelForm.name} onChange={(e) => setModelForm((f) => ({ ...f, name: e.target.value }))} /></Field>
              <Field label="Segment"><Input value={modelForm.segment} onChange={(e) => setModelForm((f) => ({ ...f, segment: e.target.value }))} /></Field>
              <Field label="Body type">
                <Select value={modelForm.body_type} onChange={(e) => setModelForm((f) => ({ ...f, body_type: e.target.value }))}>
                  <option value="hatchback">Hatchback</option>
                  <option value="sedan">Sedan</option>
                  <option value="suv">SUV</option>
                  <option value="crossover">Crossover</option>
                  <option value="mpv">MPV</option>
                </Select>
              </Field>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModelOpen(false)}>Cancel</Button>
            <Button onClick={saveModel}>Save model</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* variant dialog */}
      <Dialog open={variantOpen !== null} onOpenChange={(o) => !o && setVariantOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{variantForm.id ? 'Edit variant' : 'Add variant'}</DialogTitle>
            <DialogDescription>Only tick “verified” when the specification is confirmed against manufacturer data.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Variant name" required className="sm:col-span-2"><Input placeholder="e.g. Empowered+" value={variantForm.name} onChange={(e) => setVariantForm((f) => ({ ...f, name: e.target.value }))} /></Field>
              <Field label="Battery capacity (kWh)"><Input type="number" step="0.1" placeholder="e.g. 45" value={variantForm.battery} onChange={(e) => setVariantForm((f) => ({ ...f, battery: e.target.value }))} /></Field>
              <Field label="Rated range (km)"><Input type="number" placeholder="e.g. 465" value={variantForm.range} onChange={(e) => setVariantForm((f) => ({ ...f, range: e.target.value }))} /></Field>
              <label className="flex items-center gap-2.5 rounded-xl border border-border/70 p-3 text-sm sm:col-span-2">
                <Switch checked={variantForm.verified} onCheckedChange={(v) => setVariantForm((f) => ({ ...f, verified: v }))} />
                <span>
                  <span className="block font-medium">Specifications verified</span>
                  <span className="block text-xs text-muted-foreground">Marking verified records an audit entry with your reason trail.</span>
                </span>
              </label>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVariantOpen(null)}>Cancel</Button>
            <Button onClick={saveVariant}>Save variant</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* category dialog */}
      <Dialog open={categoryOpen} onOpenChange={setCategoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{categoryForm.id ? 'Edit category' : 'New complaint category'}</DialogTitle>
            <DialogDescription>Safety-critical categories can never be filed below High priority.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Name" required><Input value={categoryForm.name} onChange={(e) => setCategoryForm((f) => ({ ...f, name: e.target.value }))} /></Field>
            <Field label="Description"><Input value={categoryForm.description} onChange={(e) => setCategoryForm((f) => ({ ...f, description: e.target.value }))} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Default priority">
                <Select value={categoryForm.priority} onChange={(e) => setCategoryForm((f) => ({ ...f, priority: e.target.value as Priority }))}>
                  {(['low', 'medium', 'high', 'critical'] as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
                </Select>
              </Field>
              <div className="space-y-3 pt-1">
                <label className="flex items-center gap-2.5 text-sm"><Switch checked={categoryForm.safety} onCheckedChange={(v) => setCategoryForm((f) => ({ ...f, safety: v }))} /> Safety-critical</label>
                <label className="flex items-center gap-2.5 text-sm"><Switch checked={categoryForm.emergency} onCheckedChange={(v) => setCategoryForm((f) => ({ ...f, emergency: v }))} /> Triggers emergency flow</label>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCategoryOpen(false)}>Cancel</Button>
            <Button onClick={saveCategory}>Save category</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

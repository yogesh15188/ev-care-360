import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Download, Globe, LogOut, Mail, MapPin, Phone, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { LANGUAGES } from '@/lib/i18n';
import { COUNTRY_STATES, downloadBlob, isValidPhone, isValidPin } from '@/lib/utils';
import { Avatar, Badge, Button, Card, Field, Input, Select } from '@/components/ui/primitives';
import { Tabs, TabsContent, TabsList, TabsTrigger, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogBody } from '@/components/ui/overlays';
import { PageHeader, SectionHeading } from '@/components/shared';

export default function CustomerProfile() {
  const navigate = useNavigate();
  const { db, ctx, userId } = useSession();
  const updateProfile = useAppStore((s) => s.updateProfile);
  const signOut = useAppStore((s) => s.signOut);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);

  const [form, setForm] = React.useState({
    full_name: ctx?.profile.full_name ?? '',
    phone: ctx?.profile.phone ?? '',
    alt_phone: ctx?.profile.alt_phone ?? '',
    email: ctx?.profile.email ?? '',
    address_line: ctx?.profile.address_line ?? '',
    city: ctx?.profile.city ?? '',
    district: ctx?.profile.district ?? '',
    state: ctx?.profile.state ?? 'Tamil Nadu',
    pincode: ctx?.profile.pincode ?? '',
    preferred_contact_method: ctx?.profile.preferred_contact_method ?? 'app',
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [eraseOpen, setEraseOpen] = React.useState(false);
  const [digestOpen, setDigestOpen] = React.useState(false);

  if (!ctx || !userId) return null;
  const profile = ctx.profile;
  const myVehicles = db.vehicles.filter((v) => v.owner_id === userId);
  const myComplaints = db.complaints.filter((c) => c.customer_id === userId);

  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.full_name.trim().length < 3) errs.full_name = 'Enter your full name.';
    if (form.phone && !isValidPhone(form.phone)) errs.phone = 'Enter a valid mobile number (10–15 digits).';
    if (form.alt_phone && !isValidPhone(form.alt_phone)) errs.alt_phone = 'Enter a valid alternative number.';
    if (form.pincode && !isValidPin(form.pincode)) errs.pincode = 'PIN code must be 6 digits.';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    updateProfile({
      full_name: form.full_name.trim(),
      phone: form.phone.replace(/[\s-]/g, ''),
      alt_phone: form.alt_phone.replace(/[\s-]/g, '') || undefined,
      address_line: form.address_line || undefined,
      city: form.city || undefined,
      district: form.district || undefined,
      state: form.state || undefined,
      pincode: form.pincode || undefined,
      preferred_contact_method: form.preferred_contact_method as typeof profile.preferred_contact_method,
      preferred_language: language,
    });
    toast.success('Profile updated');
  };

  const downloadMyData = () => {
    const data = {
      generated_at: new Date().toISOString(),
      profile,
      vehicles: myVehicles,
      complaints: myComplaints.map((c) => ({ ...c, history: db.history.filter((h) => h.complaint_id === c.id) })),
      feedback: db.feedback.filter((f) => f.customer_id === userId),
      notifications: db.notifications.filter((n) => n.user_id === userId),
    };
    downloadBlob(JSON.stringify(data, null, 2), `evcare360-data-${userId}.json`, 'application/json');
    toast.success('Your data export has been downloaded');
  };

  return (
    <div>
      <PageHeader eyebrow="Account" title="My Profile" description="Manage your personal details, communication preferences and data." />

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Summary card */}
        <div className="space-y-6">
          <Card className="relative overflow-hidden p-6 text-center">
            <div className="absolute inset-x-0 top-0 h-24 bg-primary" />
            <div className="relative mx-auto mt-4 w-fit rounded-full ring-4 ring-card">
              <Avatar name={profile.full_name} className="size-20 text-xl" />
            </div>
            <h2 className="mt-3 font-display text-lg font-bold">{profile.full_name}</h2>
            <p className="text-sm text-muted-foreground">{profile.email}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Badge variant="default"><ShieldCheck className="size-3" /> Customer</Badge>
              <Badge variant="success">Active</Badge>
              {profile.mfa_enrolled && <Badge variant="outline">MFA enrolled</Badge>}
            </div>
            <div className="mt-5 grid grid-cols-3 divide-x divide-border/70 rounded-xl border border-border/70 py-3">
              <div><p className="font-display text-lg font-bold">{myVehicles.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Vehicles</p></div>
              <div><p className="font-display text-lg font-bold">{myComplaints.length}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Complaints</p></div>
              <div><p className="font-display text-lg font-bold">{new Date(profile.created_at).getFullYear()}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Member since</p></div>
            </div>
            <div className="mt-4 space-y-2 text-left text-sm">
              <p className="flex items-center gap-2 text-muted-foreground"><Phone className="size-3.5" /> {profile.phone ? `+91 ${profile.phone}` : 'No mobile number'}</p>
              <p className="flex items-center gap-2 text-muted-foreground"><MapPin className="size-3.5" /> {[profile.city, profile.state].filter(Boolean).join(', ') || 'No address saved'}</p>
              <p className="flex items-center gap-2 text-muted-foreground"><Mail className="size-3.5" /> {profile.preferred_contact_method} preferred</p>
            </div>
            <Button variant="outline" className="mt-5 w-full text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { signOut(); navigate('/login/customer'); }}>
              <LogOut /> Sign out
            </Button>
          </Card>

          <Card className="p-5">
            <SectionHeading title="Language" description="Choose your preferred app language." />
            <div className="grid gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => { setLanguage(l.code); toast.success(`Language set to ${l.label}`); }}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${language === l.code ? 'border-primary bg-primary/[0.06] font-semibold text-primary' : 'border-border/70 hover:bg-muted/50'}`}
                >
                  <span>{l.native}</span>
                  <span className="text-xs text-muted-foreground">{l.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground"><Globe className="size-3.5" /> Tamil content uses Noto Sans Tamil for crisp rendering.</p>
          </Card>
        </div>

        {/* Details */}
        <Card className="p-5 sm:p-6">
          <Tabs defaultValue="personal">
            <TabsList className="w-full sm:w-auto">
              <TabsTrigger value="personal"><UserRound /> Personal details</TabsTrigger>
              <TabsTrigger value="contact"><Phone /> Contact preferences</TabsTrigger>
              <TabsTrigger value="privacy"><ShieldCheck /> Privacy & data</TabsTrigger>
            </TabsList>

            <TabsContent value="personal">
              <form onSubmit={save} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Full name" required error={errors.full_name}>
                    <Input value={form.full_name} onChange={(e) => set('full_name', e.target.value)} />
                  </Field>
                  <Field label="Email address" hint="Managed by your sign-in provider">
                    <Input value={form.email} disabled />
                  </Field>
                  <Field label="Mobile number" required error={errors.phone}>
                    <Input inputMode="numeric" value={form.phone} onChange={(e) => set('phone', e.target.value.replace(/[^\d]/g, '').slice(0, 10))} />
                  </Field>
                  <Field label="Alternative mobile number" error={errors.alt_phone}>
                    <Input inputMode="numeric" value={form.alt_phone} onChange={(e) => set('alt_phone', e.target.value.replace(/[^\d]/g, '').slice(0, 10))} />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Address" className="sm:col-span-2">
                    <Input placeholder="House / street / area" value={form.address_line} onChange={(e) => set('address_line', e.target.value)} />
                  </Field>
                  <Field label="City">
                    <Input value={form.city} onChange={(e) => set('city', e.target.value)} />
                  </Field>
                  <Field label="District">
                    <Input value={form.district} onChange={(e) => set('district', e.target.value)} />
                  </Field>
                  <Field label="State">
                    <Select value={form.state} onChange={(e) => set('state', e.target.value)}>
                      {COUNTRY_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </Select>
                  </Field>
                  <Field label="PIN code" error={errors.pincode}>
                    <Input inputMode="numeric" maxLength={6} value={form.pincode} onChange={(e) => set('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))} />
                  </Field>
                </div>
                <Button type="submit">Save changes</Button>
              </form>
            </TabsContent>

            <TabsContent value="contact">
              <div className="space-y-5">
                <div>
                  <p className="text-sm font-semibold">Preferred contact method</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">How dealerships and manufacturers should reach you about complaints.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {[
                      { value: 'app', label: 'In-app chat & notifications', desc: 'Fastest — real-time updates with read receipts' },
                      { value: 'phone', label: 'Phone call', desc: 'For urgent or complex issues' },
                      { value: 'whatsapp', label: 'WhatsApp', desc: 'Updates on the registered mobile number' },
                      { value: 'sms', label: 'SMS', desc: 'Status alerts and appointment reminders' },
                      { value: 'email', label: 'Email', desc: 'Reports and estimates to your email' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => set('preferred_contact_method', opt.value)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${form.preferred_contact_method === opt.value ? 'border-primary bg-primary/[0.05] ring-2 ring-primary/15' : 'border-border/70 hover:border-primary/30'}`}
                      >
                        <p className="text-sm font-semibold">{opt.label}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold">Preferred language</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {LANGUAGES.map((l) => (
                      <Button key={l.code} size="sm" variant={language === l.code ? 'default' : 'outline'} onClick={() => setLanguage(l.code)}>{l.native}</Button>
                    ))}
                  </div>
                </div>
                <Button
                  onClick={() => {
                    updateProfile({ preferred_contact_method: form.preferred_contact_method as typeof profile.preferred_contact_method, preferred_language: language });
                    toast.success('Contact preferences saved');
                  }}
                >
                  Save preferences
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="privacy">
              <div className="space-y-4">
                <div className="rounded-2xl border border-border/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">Download my data</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Profile, vehicles, complaints with full history, feedback and notifications as JSON.</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setDigestOpen(true)}><Download /> Request export</Button>
                  </div>
                </div>
                <div className="rounded-2xl border border-border/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">What we store about you</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Complaint records are kept for safety, warranty and legal audit purposes even after account erasure; personal identifiers are anonymised.</p>
                    </div>
                    <Badge variant="outline">Retention: 730 days (audit)</Badge>
                  </div>
                </div>
                <div className="rounded-2xl border border-destructive/25 bg-destructive/[0.04] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-destructive">Erase my personal data</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Anonymises your profile and disables the account. Complaint records remain for legal and safety audits.</p>
                    </div>
                    <Button variant="destructive" size="sm" onClick={() => setEraseOpen(true)}><Trash2 /> Erase data</Button>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Security: sessions are issued by Firebase Authentication and verified by Supabase. Signed attachment URLs expire after 300 seconds. Sensitive identifiers such as VIN, email and mobile are masked in audit logs. Demo workspace data is stored only in this browser.
                </p>
              </div>
            </TabsContent>
          </Tabs>
        </Card>
      </div>

      <Dialog open={digestOpen} onOpenChange={setDigestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Download your data</DialogTitle>
            <DialogDescription>A JSON export of your Tata EV Care records will be generated in your browser.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-2 text-sm">
              <p className="flex justify-between rounded-lg bg-muted/50 px-3 py-2"><span className="text-muted-foreground">Vehicles</span><span className="font-semibold">{myVehicles.length}</span></p>
              <p className="flex justify-between rounded-lg bg-muted/50 px-3 py-2"><span className="text-muted-foreground">Complaints</span><span className="font-semibold">{myComplaints.length}</span></p>
              <p className="flex justify-between rounded-lg bg-muted/50 px-3 py-2"><span className="text-muted-foreground">Feedback entries</span><span className="font-semibold">{db.feedback.filter((f) => f.customer_id === userId).length}</span></p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDigestOpen(false)}>Cancel</Button>
            <Button onClick={() => { downloadMyData(); setDigestOpen(false); }}><Download /> Download JSON</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={eraseOpen} onOpenChange={setEraseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Erase your personal data?</DialogTitle>
            <DialogDescription>This anonymises your profile and signs you out. It cannot be undone in the demo workspace without resetting the demo.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="rounded-xl border border-destructive/25 bg-destructive/[0.04] p-3.5 text-sm text-muted-foreground">
              Your name, email, phone, address and insurance details will be removed. Your complaints remain linked to an anonymised "Deleted user" record for safety and warranty audits. Demo note: profile anonymisation is applied to the local demo database only.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEraseOpen(false)}>Keep my account</Button>
            <Button
              variant="destructive"
              onClick={() => {
                updateProfile({ full_name: 'Deleted user', email: '', phone: '', alt_phone: undefined, address_line: undefined, city: undefined, district: undefined, state: undefined, pincode: undefined });
                setEraseOpen(false);
                toast.success('Personal data anonymised');
                signOut();
                navigate('/login/customer');
              }}
            >
              <Trash2 /> Erase & sign out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

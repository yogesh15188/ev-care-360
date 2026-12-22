import * as React from 'react';
import { toast } from 'sonner';
import {
  Bell, Bot, CheckCircle2, Clock, Database, ExternalLink, Globe, Lock, Phone, RefreshCcw, Save, ShieldCheck, Sliders, Trash2, UserCog,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { LANGUAGES } from '@/lib/i18n';
import { PageHeader, SectionHeading, StatusPill, useNow } from '@/components/shared';
import { Badge, Button, Card, Field, Input, Label, Select, Separator, Switch } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { PRIORITY_META } from '@/lib/catalog';
import { formatNumber } from '@/lib/utils';

export default function SettingsPage() {
  const { db, ctx, role, profile } = useSession();
  const setLanguage = useAppStore((s) => s.setLanguage);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const language = useAppStore((s) => s.language);
  const adminUpdateSla = useAppStore((s) => s.adminUpdateSla);
  const adminUpdateSettings = useAppStore((s) => s.adminUpdateSettings);
  const adminVerifyEmergencyContact = useAppStore((s) => s.adminVerifyEmergencyContact);
  const adminAddEmergencyContact = useAppStore((s) => s.adminAddEmergencyContact);
  const resetDemo = useAppStore((s) => s.resetDemo);

  const [slaDraft, setSlaDraft] = React.useState<Record<string, { ack_minutes: number; resolve_minutes: number; auto_close_after_days: number }>>({});
  const [contactForm, setContactForm] = React.useState({ label: '', description: '', phone: '' });
  const [contactOpen, setContactOpen] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [savingProfile, setSavingProfile] = React.useState(false);

  const ai = (db.settings.ai ?? { enabled: false }) as { enabled: boolean; model: string; human_review_required: boolean };
  const isAdmin = role === 'super_admin';

  if (!ctx || !profile) return null;

  const saveSla = (ruleId: string) => {
    const draft = slaDraft[ruleId];
    if (!draft) return;
    try {
      adminUpdateSla(ruleId, draft);
      toast.success('SLA rule updated — new deadlines apply to future complaints');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to update SLA rule');
    }
  };

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      updateProfile({ preferred_language: language, full_name: profile.full_name });
      toast.success('Preferences saved');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={isAdmin ? 'Platform governance' : 'Workspace'}
        title={isAdmin ? 'System settings' : 'Settings'}
        description={isAdmin ? 'Service-level agreements, escalation automation, AI layer, notification channels and data retention.' : 'Manage your account preferences, communication settings and security.'}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {/* Profile */}
          <Card className="p-5">
            <SectionHeading title="Your profile" description="Visible to the people you work with on complaints." />
            <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name">
                <Input defaultValue={profile.full_name} onBlur={(e) => updateProfile({ full_name: e.target.value })} />
              </Field>
              <Field label="Email">
                <Input value={profile.email} disabled />
              </Field>
              <Field label="Preferred language">
                <Select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'ta' | 'hi')}>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.native} ({l.label})</option>
                  ))}
                </Select>
              </Field>
              <Field label="Contact method">
                <Select value={profile.preferred_contact_method} onChange={(e) => updateProfile({ preferred_contact_method: e.target.value as typeof profile.preferred_contact_method })}>
                  <option value="app">In-app</option>
                  <option value="phone">Phone call</option>
                  <option value="sms">SMS</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                </Select>
              </Field>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={savingProfile}><Save /> Save preferences</Button>
              </div>
            </form>
          </Card>

          {/* SLA rules */}
          <Card className="p-5">
            <SectionHeading
              title="Service-level agreements"
              description={isAdmin ? 'Deadlines are calculated from submission time using the complaint priority.' : 'Read-only view of the SLA rules enforced on every complaint.'}
              action={<Badge variant="outline"><Clock className="size-3" /> Live</Badge>}
            />
            <div className="space-y-3">
              {db.slaRules.map((rule) => {
                const draft = slaDraft[rule.id] ?? { ack_minutes: rule.ack_minutes, resolve_minutes: rule.resolve_minutes, auto_close_after_days: rule.auto_close_after_days };
                const dirty = draft.ack_minutes !== rule.ack_minutes || draft.resolve_minutes !== rule.resolve_minutes || draft.auto_close_after_days !== rule.auto_close_after_days;
                return (
                  <div key={rule.id} className="rounded-2xl border border-border/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${PRIORITY_META[rule.priority].tone}`}>
                          <span className={`size-1.5 rounded-full ${PRIORITY_META[rule.priority].dot}`} /> {PRIORITY_META[rule.priority].label}
                        </span>
                        <span className="text-sm font-medium text-foreground">{rule.name}</span>
                      </div>
                      <span className="text-[11px] text-muted-foreground">Escalate to manufacturer after {rule.escalate_after_minutes} min</span>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <div>
                        <Label className="text-xs text-muted-foreground">Acknowledge (min)</Label>
                        <Input
                          className="mt-1 h-9"
                          type="number"
                          min={5}
                          disabled={!isAdmin}
                          value={draft.ack_minutes}
                          onChange={(e) => setSlaDraft((s) => ({ ...s, [rule.id]: { ...draft, ack_minutes: Number(e.target.value) } }))}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Resolve (min)</Label>
                        <Input
                          className="mt-1 h-9"
                          type="number"
                          min={30}
                          disabled={!isAdmin}
                          value={draft.resolve_minutes}
                          onChange={(e) => setSlaDraft((s) => ({ ...s, [rule.id]: { ...draft, resolve_minutes: Number(e.target.value) } }))}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Auto-close (days)</Label>
                        <Input
                          className="mt-1 h-9"
                          type="number"
                          min={1}
                          max={60}
                          disabled={!isAdmin}
                          value={draft.auto_close_after_days}
                          onChange={(e) => setSlaDraft((s) => ({ ...s, [rule.id]: { ...draft, auto_close_after_days: Number(e.target.value) } }))}
                        />
                      </div>
                      <div className="flex items-end">
                        {isAdmin ? (
                          <Button size="sm" className="w-full" disabled={!dirty} onClick={() => saveSla(rule.id)}>
                            <Save /> Apply
                          </Button>
                        ) : (
                          <div className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-muted text-xs text-muted-foreground">
                            <Lock className="size-3.5" /> Managed by Super Admin
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/[0.04] p-3.5 text-xs text-muted-foreground">
              <Sliders className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>
                <span className="font-semibold text-foreground">Escalation automation:</span> complaints not acknowledged within the SLA window are auto-escalated to the manufacturer; overdue escalations alert the Super Admin; unresolved items are auto-closed {db.slaRules[0]?.auto_close_after_days ?? 7} days after resolution if the customer does not respond.
              </p>
            </div>
          </Card>

          {isAdmin && (
            <>
              {/* AI layer */}
              <Card className="p-5">
                <SectionHeading title="AI assistance layer" description="Advisory only — humans review every safety-critical decision, warranty rejection and final diagnosis." />
                <div className="flex items-start justify-between gap-4 rounded-2xl border border-border/70 p-4">
                  <div className="flex gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500"><Bot className="size-5" /></span>
                    <div>
                      <p className="text-sm font-semibold">AI assist</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Complaint classification, summarisation, duplicate detection and the support chatbot. Keys live only in Edge Function secrets.</p>
                    </div>
                  </div>
                  <Switch
                    checked={ai.enabled}
                    onCheckedChange={(v) => {
                      adminUpdateSettings('ai', { ...ai, enabled: v });
                      toast.success(v ? 'AI assist enabled (advisory suggestions only)' : 'AI assist disabled');
                    }}
                  />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Model">
                    <Input className="h-9" value={ai.model} onChange={(e) => adminUpdateSettings('ai', { ...ai, model: e.target.value })} />
                  </Field>
                  <Field label="Human review">
                    <div className="flex h-9 items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="size-4" /> Always required — locked on
                    </div>
                  </Field>
                </div>
              </Card>

              {/* Notification channels */}
              <Card className="p-5">
                <SectionHeading title="Notification channels" description="Push notifications are delivered through Firebase Cloud Messaging; in-app updates use Supabase Realtime." />
                <div className="space-y-2">
                  {[
                    { icon: <Bell className="size-4" />, title: 'Push notifications (FCM)', desc: 'Complaint submission, acknowledgements, inspections, messages, estimates, warranty decisions and resolution alerts.', enabled: true, key: 'notifications' },
                    { icon: <Globe className="size-4" />, title: 'Quiet hours', desc: 'Non-emergency pushes are held between 22:00 and 07:00 local time. Emergency alerts always deliver immediately.', enabled: false, key: 'quiet' },
                    { icon: <Database className="size-4" />, title: 'Immutable audit trail', desc: 'Every privileged action is recorded with actor, reason, before/after values. Audit records cannot be edited or deleted.', enabled: true, key: 'audit' },
                  ].map((item) => (
                    <div key={item.title} className="flex items-center justify-between gap-4 rounded-xl border border-border/70 px-4 py-3">
                      <div className="flex min-w-0 gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">{item.icon}</span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{item.title}</p>
                          <p className="text-xs text-muted-foreground">{item.desc}</p>
                        </div>
                      </div>
                      <Switch
                        checked={item.enabled}
                        onCheckedChange={(v) => {
                          if (item.key === 'quiet') toast.info('Quiet hours are configured in the notifications policy.');
                          else toast.success(`${item.title} ${v ? 'enabled' : 'disabled'}`);
                        }}
                      />
                    </div>
                  ))}
                </div>
              </Card>

              {/* Emergency contacts */}
              <Card className="p-5">
                <SectionHeading
                  title="Emergency contacts"
                  description="Only verified contacts are highlighted on the customer emergency screen."
                  action={<Button size="sm" variant="outline" onClick={() => setContactOpen(true)}><Phone /> Add contact</Button>}
                />
                <div className="space-y-2">
                  {db.emergencyContacts.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 px-4 py-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold">{c.label}</p>
                          {c.is_verified ? <Badge variant="success"><CheckCircle2 className="size-3" /> Verified</Badge> : <Badge variant="warning">Awaiting verification</Badge>}
                        </div>
                        <p className="text-xs text-muted-foreground">{c.description} · <span className="font-mono">{c.phone}</span></p>
                      </div>
                      <Button size="sm" variant={c.is_verified ? 'outline' : 'default'} onClick={() => { adminVerifyEmergencyContact(c.id, !c.is_verified); toast.success(c.is_verified ? 'Verification revoked' : 'Contact verified'); }}>
                        {c.is_verified ? 'Revoke' : 'Verify'}
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Data & security */}
              <Card className="p-5">
                <SectionHeading title="Data, security & retention" description="Policies enforced by the database and Edge Functions." />
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { label: 'Audit log retention', value: '730 days' },
                    { label: 'Notification retention', value: '180 days' },
                    { label: 'Signed URL expiry', value: '300 seconds' },
                    { label: 'Privileged MFA', value: 'Required' },
                  ].map((i) => (
                    <div key={i.label} className="rounded-xl border border-border/70 bg-muted/30 px-4 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{i.label}</p>
                      <p className="mt-0.5 text-sm font-semibold">{i.value}</p>
                    </div>
                  ))}
                </div>
                <Separator className="my-5" />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/25 bg-destructive/[0.04] p-4">
                  <div>
                    <p className="text-sm font-semibold text-destructive">Reset demo workspace</p>
                    <p className="text-xs text-muted-foreground">Restores the seeded Tata Motors demo network and 50+ complaints. Local changes are lost.</p>
                  </div>
                  <Button variant="destructive" size="sm" onClick={() => setResetOpen(true)}><RefreshCcw /> Reset demo data</Button>
                </div>
              </Card>
            </>
          )}
        </div>

        {/* Side column */}
        <div className="space-y-6">
          <Card className="p-5">
            <SectionHeading title="Security posture" />
            <div className="space-y-3 text-sm">
              {[
                { icon: <Lock className="size-4" />, label: 'Multi-factor authentication', value: profile.mfa_enrolled ? 'Enrolled' : 'Not enrolled' },
                { icon: <ShieldCheck className="size-4" />, label: 'Role', value: profile.primary_role.replace(/_/g, ' ') },
                { icon: <UserCog className="size-4" />, label: 'Session', value: 'Active · 60 min idle timeout' },
                { icon: <Database className="size-4" />, label: 'Storage', value: `${formatNumber(db.attachments.length)} attachments` },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3 border-b border-border/60 pb-3 last:border-0 last:pb-0">
                  <span className="flex items-center gap-2 text-muted-foreground">{row.icon} {row.label}</span>
                  <span className="text-right text-xs font-semibold capitalize text-foreground">{row.value}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <SectionHeading title="Connected services" />
            <div className="space-y-2.5">
              {[
                { name: 'Firebase Authentication', desc: 'Google, Email, Mobile OTP', status: 'Demo mode' },
                { name: 'Supabase PostgreSQL + RLS', desc: '17 migrations · 60+ policies', status: 'Schema ready' },
                { name: 'Firebase Cloud Messaging', desc: 'Push via notify-push edge function', status: 'Configured' },
                { name: 'Supabase Realtime', desc: 'Complaints, chat, notifications', status: 'Enabled' },
              ].map((s) => (
                <div key={s.name} className="rounded-xl border border-border/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">{s.name}</p>
                    <Badge variant="outline" className="text-[10px]">{s.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{s.desc}</p>
                </div>
              ))}
              <a href="https://supabase.com/docs/guides/auth/third-party/firebase" target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 text-xs">
                Firebase ↔ Supabase integration guide <ExternalLink className="size-3" />
              </a>
            </div>
          </Card>

          <Card className="p-5">
            <SectionHeading title="Try another language" description="The interface switches instantly." />
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((l) => (
                <Button key={l.code} size="sm" variant={language === l.code ? 'default' : 'outline'} onClick={() => setLanguage(l.code)}>
                  {l.native}
                </Button>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Add emergency contact dialog */}
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add emergency contact</DialogTitle>
            <DialogDescription>New contacts stay unverified until the manufacturer confirms them.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Label" required>
              <Input placeholder="e.g. Roadside assistance — Tamil Nadu" value={contactForm.label} onChange={(e) => setContactForm((f) => ({ ...f, label: e.target.value }))} />
            </Field>
            <Field label="Description">
              <Input placeholder="What this helpline handles" value={contactForm.description} onChange={(e) => setContactForm((f) => ({ ...f, description: e.target.value }))} />
            </Field>
            <Field label="Phone number" required>
              <Input placeholder="1800 XXXXXXX" value={contactForm.phone} onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setContactOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                try {
                  adminAddEmergencyContact(contactForm);
                  toast.success('Emergency contact added — pending verification');
                  setContactForm({ label: '', description: '', phone: '' });
                  setContactOpen(false);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Unable to add contact');
                }
              }}
            >
              Add contact
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset dialog */}
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset demo workspace?</DialogTitle>
            <DialogDescription>This clears local demo changes and re-seeds the Tata Motors network. You will be signed out.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/[0.04] p-3.5 text-sm">
              <Trash2 className="mt-0.5 size-4 shrink-0 text-destructive" />
              <p className="text-muted-foreground">Your uploaded demo evidence, new complaints and settings will be removed.</p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetOpen(false)}>Keep my data</Button>
            <Button
              variant="destructive"
              onClick={() => {
                resetDemo();
                setResetOpen(false);
                toast.success('Demo workspace reset');
                window.location.href = '/';
              }}
            >
              <RefreshCcw /> Reset workspace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function StatusLegend() {
  const now = useNow(60000);
  return <span className="sr-only">{new Date(now).toISOString()}</span>;
}

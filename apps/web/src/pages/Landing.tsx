import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, BatteryCharging, Building2, CheckCircle2, Clock, Database, FileCheck2, Fingerprint, Gauge, Globe2,
  Lock, MessageSquare, Mic, Moon, Shield, ShieldAlert, ShieldCheck, Siren, Store, Sun, UserRound, Users, Workflow, Wrench, Zap,
} from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { useAppStore } from '@/store/useAppStore';
import { Button, Card } from '@/components/ui/primitives';
import { Logo, StatusBadge } from '@/components/shared';
import { vehicleImage, HERO_IMAGE } from '@/lib/vehicleImages';
import type { Role } from '@/lib/types';
import { PORTALS, type PortalKey } from '@/lib/portals';

const ROLES: Array<{ role: Role; portal: PortalKey; userId: string; title: string; icon: React.ReactNode; summary: string; points: string[]; cta: string }> = [
  {
    role: 'customer',
    portal: 'customer',
    userId: 'u_cust_1',
    title: 'For owners',
    icon: <UserRound />,
    summary: 'A calm, personal space for every electric vehicle you own.',
    points: ['Report with photos, video or a voice note', 'Follow every service stage in real time', 'Approve estimates, confirm or reopen resolutions'],
    cta: 'Open the owner app',
  },
  {
    role: 'dealership_owner',
    portal: 'dealership',
    userId: 'u_dealer_cbe',
    title: 'For dealerships',
    icon: <Store />,
    summary: 'A focused service desk that keeps every case moving.',
    points: ['Accept, inspect and schedule appointments', 'Estimates, repairs and resolution reports', 'Escalate to the manufacturer with full context'],
    cta: 'Open dealership workspace',
  },
  {
    role: 'manufacturer_owner',
    portal: 'manufacturer',
    userId: 'u_mfr_1',
    title: 'For manufacturers',
    icon: <Building2 />,
    summary: 'Network-wide clarity on quality, warranty and service.',
    points: ['Oversight across the dealer network', 'Warranty and parts decisions with reasons', 'Model, component and regional analytics'],
    cta: 'Open manufacturer workspace',
  },
  {
    role: 'super_admin',
    portal: 'admin',
    userId: 'u_admin',
    title: 'For platform teams',
    icon: <Shield />,
    summary: 'Controlled, fully audited platform administration.',
    points: ['Approve dealerships and manufacturers', 'Catalogue, SLAs and escalation rules', 'Immutable audit log for every override'],
    cta: 'Open admin console',
  },
];

const MODELS = [
  { slug: 'nexon-ev', name: 'Tata Nexon.ev', body: 'Compact SUV' },
  { slug: 'punch-ev', name: 'Tata Punch.ev', body: 'Micro SUV' },
  { slug: 'curvv-ev', name: 'Tata Curvv.ev', body: 'Coupe SUV' },
  { slug: 'harrier-ev', name: 'Tata Harrier.ev', body: 'SUV' },
  { slug: 'tiago-ev', name: 'Tata Tiago.ev', body: 'Hatchback' },
  { slug: 'tigor-ev', name: 'Tata Tigor.ev', body: 'Sedan' },
  { slug: 'sierra-ev', name: 'Tata Sierra.ev', body: 'SUV' },
];

const FEATURES = [
  { icon: <Mic />, title: 'Report in minutes', text: 'Photos, video or a voice note — a long written description is never required.' },
  { icon: <Workflow />, title: 'One transparent journey', text: 'A single complaint ID across 21 service stages, from submission to confirmed resolution.' },
  { icon: <Clock />, title: 'Service-level commitments', text: 'Priority-based response and resolution targets with live countdowns and automatic escalation.' },
  { icon: <MessageSquare />, title: 'Contextual conversations', text: 'Owner ↔ dealership, dealership ↔ manufacturer and private internal notes — all in one thread per case.' },
  { icon: <ShieldAlert />, title: 'Safety comes first', text: 'Smoke, fire, brake failure or sudden shutdown routes straight to verified emergency help.' },
  { icon: <Gauge />, title: 'Defect intelligence', text: 'Model-wise trends, recurring defects and warranty statistics for engineering teams.' },
];

const TRUST = [
  { icon: <Lock />, label: 'Row Level Security on every table' },
  { icon: <Fingerprint />, label: 'Firebase Auth + server-side role validation' },
  { icon: <FileCheck2 />, label: 'Signed, expiring attachment URLs' },
  { icon: <Database />, label: 'Immutable, masked audit history' },
];

export default function Landing() {
  const navigate = useNavigate();
  const theme = useTheme((s) => s.theme);
  const toggle = useTheme((s) => s.toggle);


  return (
    <div className="min-h-screen overflow-x-hidden bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-8">
          <Logo />
          <nav className="hidden items-center gap-7 text-[13px] font-medium text-muted-foreground md:flex">
            <a href="#roles" className="transition-colors hover:text-foreground">Workspaces</a>
            <a href="#models" className="transition-colors hover:text-foreground">Supported models</a>
            <a href="#journey" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#security" className="transition-colors hover:text-foreground">Security</a>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme" className="size-10">
              {theme === 'dark' ? <Sun /> : <Moon />}
            </Button>
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/login">Get started <ArrowRight /></Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-[1200px] px-5 pb-14 pt-12 sm:px-8 lg:pb-20 lg:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
          <div>
            <p className="eyebrow">Electric vehicle care · Report. Track. Resolve.</p>
            <h1 className="mt-4 font-display text-[34px] font-semibold leading-[1.06] tracking-[-0.035em] text-foreground sm:text-[46px] lg:text-[54px]">
              Complete care for your electric vehicle.
            </h1>
            <p className="mt-5 max-w-[460px] text-[15px] leading-relaxed text-muted-foreground sm:text-[16px]">
              Tata EV Care brings owners, dealerships and manufacturers into one transparent service journey — from the first report to a confirmed resolution.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={() => navigate(PORTALS.customer.path)} className="shadow-lift">
                <Zap /> Open the owner portal <ArrowRight />
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/login">Sign in</Link>
              </Button>
            </div>
            <div className="mt-9 grid max-w-md grid-cols-3 divide-x divide-border">
              {[
                { value: '7', label: 'Tata EV models' },
                { value: '21', label: 'Service stages' },
                { value: '4', label: 'Role workspaces' },
              ].map((s) => (
                <div key={s.label} className="px-4 first:pl-0">
                  <p className="font-display text-[24px] font-semibold tracking-[-0.02em]">{s.value}</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Studio hero photograph */}
          <div className="relative">
            <div className="surface-studio aspect-[16/11] w-full sm:aspect-[16/10]">
              <img
                src={vehicleImage('curvv-ev') ?? HERO_IMAGE}
                alt="Tata Curvv.ev in a light grey automotive studio"
                className="absolute inset-0 h-full w-full scale-[1.04] object-cover"
                width={1280}
                height={854}
                fetchPriority="high"
                decoding="async"
              />
              <div className="absolute left-5 top-5 flex items-center gap-2">
                <span className="reg-plate text-[12px] shadow-soft">TN 01 AB 1234</span>
                <span className="inline-flex items-center gap-1 rounded-[7px] border border-border bg-card/90 px-2 py-[3px] text-[11px] font-medium text-foreground backdrop-blur">
                  <BadgeCheck className="size-3.5 text-[hsl(var(--success))]" /> Verified
                </span>
              </div>
              <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 rounded-[12px] border border-border/80 bg-card/90 px-4 py-3 backdrop-blur">
                <div>
                  <p className="font-display text-[16px] font-semibold tracking-[-0.015em]">Tata Curvv.ev</p>
                  <p className="text-[12px] text-muted-foreground">Accomplished · Flame Red · Warranty active</p>
                </div>
                <StatusBadge status="under_inspection" className="shrink-0" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported models */}
      <section id="models" className="border-y border-border/70 bg-card">
        <div className="mx-auto max-w-[1200px] px-5 py-14 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Built for the Tata Motors EV line-up</p>
              <h2 className="mt-2 font-display text-[26px] font-semibold tracking-[-0.025em] sm:text-[30px]">One platform, every model</h2>
            </div>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
              Models, variants and specifications are managed dynamically — ready for additional manufacturers as the network grows.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-7">
            {MODELS.map((m) => (
              <Link key={m.slug} to="/login" className="group block">
                <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-[#EEF1F5] dark:bg-[#1E232B]">
                  <img
                    src={vehicleImage(m.slug) ?? ''}
                    alt={m.name}
                    loading="lazy"
                    decoding="async"
                    width={1280}
                    height={854}
                    className="absolute inset-0 h-full w-full scale-[1.06] object-cover transition-transform duration-300 group-hover:scale-[1.1]"
                  />
                </div>
                <p className="mt-2.5 truncate text-[13px] font-medium text-foreground">{m.name.replace('Tata ', '')}</p>
                <p className="text-[11.5px] text-muted-foreground">{m.body}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Workspaces */}
      <section id="roles" className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="eyebrow">Four dedicated workspaces</p>
          <h2 className="mt-2 font-display text-[28px] font-semibold tracking-[-0.025em] sm:text-[34px]">One service journey. Built for every role.</h2>
          <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">Each workspace has its own navigation, permissions and data boundary — enforced in PostgreSQL, not just in the interface.</p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((r) => (
            <Card key={r.role} className="flex flex-col p-5">
              <span className="flex size-10 items-center justify-center rounded-[10px] bg-muted text-foreground [&_svg]:size-[19px] [&_svg]:stroke-[1.7]">{r.icon}</span>
              <h3 className="mt-4 font-display text-[17px] font-semibold tracking-[-0.015em]">{r.title}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{r.summary}</p>
              <ul className="mt-4 flex-1 space-y-2">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-2 text-[12.5px] leading-snug text-muted-foreground">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[hsl(var(--success))]" /> {p}
                  </li>
                ))}
              </ul>
              <Button className="mt-5 w-full" variant="outline" onClick={() => navigate(PORTALS[r.portal].path)}>
                {r.cta} <ArrowRight />
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {/* Journey */}
      <section id="journey" className="border-y border-border/70 bg-card">
        <div className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 lg:py-20">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl">
              <p className="eyebrow">Report · Track · Resolve</p>
              <h2 className="mt-2 font-display text-[28px] font-semibold tracking-[-0.025em] sm:text-[34px]">From a first report to a confirmed fix</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status="submitted" />
              <StatusBadge status="acknowledged" />
              <StatusBadge status="in_progress" />
              <StatusBadge status="escalated_to_manufacturer" />
              <StatusBadge status="resolved_by_dealership" />
              <StatusBadge status="closed" />
            </div>
          </div>

          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              { step: '01', title: 'Report', text: 'Select your vehicle, choose what happened and add photos, video or a voice note. Emergency keywords surface verified helplines immediately.' },
              { step: '02', title: 'Track', text: 'Follow a real-time timeline with response commitments and a direct conversation with your service centre. Review and approve estimates in the app.' },
              { step: '03', title: 'Resolve', text: 'Your dealership resolves directly or escalates to the manufacturer with the full case file. You confirm the fix or reopen — nothing closes silently.' },
            ].map((s) => (
              <div key={s.step} className="border-t border-border pt-5">
                <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-muted-foreground">{s.step}</p>
                <h3 className="mt-2 font-display text-[19px] font-semibold tracking-[-0.015em]">{s.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="eyebrow">Capabilities</p>
          <h2 className="mt-2 font-display text-[28px] font-semibold tracking-[-0.025em] sm:text-[34px]">Thoughtful where it matters</h2>
        </div>
        <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-border bg-card text-foreground [&_svg]:size-[19px] [&_svg]:stroke-[1.7]">{f.icon}</span>
              <div>
                <h3 className="font-display text-[15.5px] font-semibold tracking-[-0.01em]">{f.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Security */}
      <section id="security" className="bg-[#0B0F19] text-[#F9FAFB]">
        <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1fr] lg:items-center lg:py-20">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5EEAD4]">Security &amp; access control</p>
            <h2 className="mt-3 font-display text-[28px] font-semibold tracking-[-0.025em] sm:text-[34px]">Trust is enforced below the interface.</h2>
            <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-[#A9B2BE]">
              Firebase Authentication is the identity provider; Supabase verifies Firebase ID tokens through its third-party auth integration. Roles, organisation memberships and every data boundary live in PostgreSQL and drive Row Level Security.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {TRUST.map((item) => (
                <div key={item.label} className="flex items-center gap-3 rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-white/[0.06] text-[#5EEAD4] [&_svg]:size-4 [&_svg]:stroke-[1.8]">{item.icon}</span>
                  <span className="text-[12.5px] leading-snug text-[#D7DCE3]">{item.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#0A0C0E]">
            <div className="flex items-center gap-2 border-b border-white/[0.07] px-4 py-3">
              <span className="size-2.5 rounded-full bg-[#EF4444]/80" />
              <span className="size-2.5 rounded-full bg-[#A65D00]/80" />
              <span className="size-2.5 rounded-full bg-[#16794A]/80" />
              <span className="ml-2 font-mono text-[11px] text-[#7C8794]">rls_policies.sql</span>
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[12px] leading-[1.7] text-[#B8C2CE]">{`-- Dealerships only see complaints routed to their organisation
create policy complaints_select on public.complaints
  for select to authenticated
  using (public.can_access_complaint(id));

-- Every status change passes through the workflow engine
create or replace function public.transition_complaint(...)
  -- validates role, organisation scope, allowed transition,
  -- mandatory remarks and appends complaint_status_history

-- Audit history is append-only
create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function private.protect_audit_logs();`}</pre>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="surface-studio relative overflow-hidden px-6 py-12 sm:px-12 sm:py-14">
          <img src={vehicleImage('nexon-ev') ?? ''} alt="" aria-hidden className="pointer-events-none absolute bottom-0 right-0 hidden h-full w-[55%] object-cover object-center opacity-95 lg:block" loading="lazy" decoding="async" />
          <div className="relative max-w-lg">
            <p className="eyebrow">Report. Track. Resolve.</p>
            <h2 className="mt-2 font-display text-[28px] font-semibold tracking-[-0.025em] sm:text-[34px]">See the complete workspace in action.</h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">Four roles, a fully seeded Tata Motors EV network and live service commitments — no setup required.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => navigate(PORTALS.customer.path)}><UserRound /> Owner portal <ArrowRight /></Button>
              <Button size="lg" variant="outline" onClick={() => navigate(PORTALS.admin.path)}><Shield /> Admin console</Button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/70">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-4 px-5 py-8 text-[12.5px] text-muted-foreground sm:flex-row sm:px-8">
          <Logo />
          <p>© {new Date().getFullYear()} Tata EV Care · Report. Track. Resolve.</p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-[hsl(var(--success))]" /> RLS everywhere</span>
            <span className="flex items-center gap-1.5"><Globe2 className="size-3.5" /> English · தமிழ் · हिन्दी</span>
          </div>
        </div>
      </footer>

      <span className="hidden"><Wrench /><BatteryCharging /><Users /></span>
    </div>
  );
}

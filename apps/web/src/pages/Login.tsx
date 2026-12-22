import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, Shield, ShieldCheck, Store, UserRound } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useLiveAuth } from '@/store/useLiveAuth';
import { Logo, BrandMark } from '@/components/shared';
import { Button } from '@/components/ui/primitives';
import { ROLE_LABELS } from '@/lib/catalog';
import { PORTALS, PORTAL_KEYS, portalForRole, type PortalKey } from '@/lib/portals';
import { ROLE_HOME } from '@/components/layout';
import { cn } from '@/lib/utils';
import type { Role } from '@/lib/types';

const PORTAL_META: Record<PortalKey, { icon: React.ReactNode; summary: string; tag: string; accent: string }> = {
  customer: {
    icon: <UserRound />,
    summary: 'Your vehicles, complaints, service timeline and warranty — in one calm place.',
    tag: 'Self-registration',
    accent: 'border-primary/25 bg-primary/10 text-primary',
  },
  dealership: {
    icon: <Store />,
    summary: 'The service desk for authorised dealerships and branches.',
    tag: 'Approval required',
    accent: 'border-[hsl(var(--info)/0.25)] bg-[hsl(var(--info)/0.1)] text-[hsl(var(--info))]',
  },
  manufacturer: {
    icon: <Building2 />,
    summary: 'Network oversight, warranty decisions and quality analytics.',
    tag: 'Approval required',
    accent: 'border-[#5E7DA3]/25 bg-[#5E7DA3]/10 text-[#3E5675] dark:text-[#A9C0DA]',
  },
  admin: {
    icon: <Shield />,
    summary: 'Platform governance, organisations, SLAs and the audit trail.',
    tag: 'Provisioned',
    accent: 'border-[hsl(var(--success)/0.25)] bg-[hsl(var(--success)/0.1)] text-[hsl(var(--success))]',
  },
};

/**
 * Portal hub — every role has its own dedicated, role-enforced sign-in page:
 * /login/customer · /login/dealership · /login/manufacturer · /login/admin
 */
export default function Login() {
  const navigate = useNavigate();
  const db = useAppStore((s) => s.db);
  const userId = useAppStore((s) => s.userId);
  const mode = useAppStore((s) => s.mode);
  const live = useLiveAuth();
  const profile = db.profiles.find((p) => p.id === userId) ?? null;
  const role: Role | null = mode === 'live' ? live.context?.role ?? profile?.primary_role ?? null : profile?.primary_role ?? null;

  React.useEffect(() => {
    document.title = 'Sign in · Tata EV Care';
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto grid min-h-screen max-w-[1240px] px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
        {/* Brand column */}
        <aside className="relative hidden flex-col justify-between py-10 lg:flex xl:py-14">
          <div className="flex items-center gap-2.5">
            <BrandMark size={36} />
            <span className="flex flex-col leading-none">
              <span className="font-display text-[18px] font-semibold tracking-[-0.025em]">Tata <span className="text-primary">EV Care</span></span>
              <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Report · Track · Resolve</span>
            </span>
          </div>

          <div className="relative overflow-hidden rounded-[20px] border border-border bg-[#EEF1F5] dark:bg-[#1E232B]">
            <img src="/vehicles/hero-dark.jpg" alt="Electric SUV in a studio" className="aspect-[4/3] w-full object-cover" width={1920} height={1084} fetchPriority="high" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0A0C0E] via-[#0A0C0E]/60 to-transparent p-7 pt-16">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#5EEAD4]">One journey, four workspaces</p>
              <h1 className="mt-2 max-w-sm font-display text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] text-white">Choose the workspace you belong to.</h1>
              <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-white/65">Each portal has its own sign-in, navigation and permissions. Your account role decides which doors open.</p>
            </div>
          </div>

          <div className="flex items-center gap-5 text-[12px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-[hsl(var(--success))]" /> Role-enforced access</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 className="size-3.5 text-[hsl(var(--success))]" /> Firebase + Supabase RLS</span>
          </div>
        </aside>

        {/* Portal chooser */}
        <main className="flex flex-col justify-center py-10 lg:py-14">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Logo />
            <Link to="/" className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <ArrowLeft className="size-4" /> Home
            </Link>
          </div>
          <div className="hidden justify-end lg:flex">
            <Link to="/" className="inline-flex items-center gap-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
              <ArrowLeft className="size-4" /> Back to home
            </Link>
          </div>

          <p className="eyebrow mt-6 lg:mt-0">Sign in</p>
          <h2 className="mt-2 font-display text-[28px] font-semibold tracking-[-0.03em] sm:text-[34px]">Which portal are you signing in to?</h2>
          <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-muted-foreground">
            Separate sign-in pages keep every role focused and secure. Choose your workspace — you can only enter the portal that matches your account role.
          </p>

          {role && profile && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-primary/25 bg-primary-soft/60 p-3.5">
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">You are already signed in</p>
                <p className="truncate text-[13.5px] font-medium">{profile.full_name} · {ROLE_LABELS[role]}</p>
              </div>
              <Button size="sm" onClick={() => navigate(ROLE_HOME[role])}>Continue to workspace <ArrowRight /></Button>
            </div>
          )}

          <div className="mt-7 grid gap-3.5 sm:grid-cols-2">
            {PORTAL_KEYS.map((key) => {
              const portal = PORTALS[key];
              const meta = PORTAL_META[key];
              return (
                <Link
                  key={key}
                  to={portal.path}
                  className="group relative flex flex-col rounded-[14px] border border-border bg-card p-5 shadow-soft transition-all duration-150 hover:-translate-y-px hover:border-foreground/20 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className={cn('flex size-10 items-center justify-center rounded-[10px] border [&_svg]:size-[19px] [&_svg]:stroke-[1.7]', meta.accent)}>{meta.icon}</span>
                    <span className="rounded-[6px] border border-border bg-muted/60 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">{meta.tag}</span>
                  </div>
                  <h3 className="mt-4 font-display text-[17px] font-semibold tracking-[-0.015em] text-foreground">{portal.label}</h3>
                  <p className="mt-1 flex-1 text-[12.5px] leading-relaxed text-muted-foreground">{meta.summary}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary">
                    Sign in <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[12px] text-muted-foreground">
            <span>
              {live.configured
                ? live.backend === 'supabase'
                  ? 'Live authentication · Firebase → Supabase RLS'
                  : 'Firebase authentication connected · local workspace'
                : 'Demo workspace · seeded accounts are listed on each portal page'}
            </span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Wrong-portal sign-ins are rejected</span>
          </div>
        </main>
      </div>
    </div>
  );
}

export function portalPathForRole(role: Role): string {
  return PORTALS[portalForRole(role)].path;
}

import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Cloud, Lock, Mail, MessageSquare, Shield, ShieldCheck, Smartphone, UserRound, Building2, Store,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { liveRoleHome, toE164, useLiveAuth } from '@/store/useLiveAuth';
import { Button, Field, Input, Spinner } from '@/components/ui/primitives';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Logo, BrandMark } from '@/components/shared';
import { PORTALS, portalForRole, isPortalKey, type PortalKey } from '@/lib/portals';
import { ROLE_HOME } from '@/components/layout';
import { ROLE_LABELS } from '@/lib/catalog';
import type { Role } from '@/lib/types';
import { cn } from '@/lib/utils';

const RECAPTCHA_ID = 'evcare-recaptcha-container';

const PORTAL_ICONS: Record<PortalKey, React.ReactNode> = {
  customer: <UserRound />,
  dealership: <Store />,
  manufacturer: <Building2 />,
  admin: <Shield />,
};

function GoogleGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-[18px]', className)} aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.24 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}

/**
 * Dedicated, role-enforced sign-in page for one portal.
 * The account's role must match the portal; a mismatch is rejected with a
 * pointer to the correct portal. The same check exists server-side (RLS/RPCs).
 */
export default function PortalLogin({ portalKey }: { portalKey: string }) {
  const key: PortalKey = isPortalKey(portalKey) ? portalKey : 'customer';
  const portal = PORTALS[key];
  const targetRole = portal.role;

  const navigate = useNavigate();
  const db = useAppStore((s) => s.db);
  const signIn = useAppStore((s) => s.signIn);
  const signOut = useAppStore((s) => s.signOut);
  const userId = useAppStore((s) => s.userId);
  const storeMode = useAppStore((s) => s.mode);
  const live = useLiveAuth();
  const liveReady = live.configured;

  const currentProfile = db.profiles.find((p) => p.id === userId) ?? null;
  const currentRole: Role | null = storeMode === 'live' ? live.context?.role ?? currentProfile?.primary_role ?? null : currentProfile?.primary_role ?? null;

  const [tab, setTab] = React.useState<'email' | 'otp' | 'demo'>('email');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [register, setRegister] = React.useState(false);
  const [phone, setPhone] = React.useState('');
  const [otp, setOtp] = React.useState('');
  const [otpSent, setOtpSent] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [roleError, setRoleError] = React.useState<{ actual: Role; message: string } | null>(null);

  React.useEffect(() => {
    document.title = portal.title;
  }, [portal.title]);

  // Already signed in with the right role → go straight to the workspace.
  React.useEffect(() => {
    if (currentRole === targetRole && userId && !roleError) {
      navigate(portal.home, { replace: true });
    }
  }, [currentRole, targetRole, userId, roleError, portal.home, navigate]);

  const rejectWrongRole = (actual: Role, who?: string): void => {
    setRoleError({
      actual,
      message: `${who ? `${who} is` : 'This account is'} registered as ${ROLE_LABELS[actual]}. Please sign in through the ${PORTALS[portalForRole(actual)].label}.`,
    });
  };

  const finishDemo = (id: string) => {
    const user = db.profiles.find((p) => p.id === id);
    if (!user) return toast.error('Account not found in the demo workspace.');
    if (!user.is_active) return toast.error('This account is suspended. Contact the platform administrator.');
    if (user.primary_role !== targetRole) {
      rejectWrongRole(user.primary_role, user.full_name);
      return;
    }
    signIn(id);
    navigate(ROLE_HOME[user.primary_role], { replace: true });
  };

  const finishLive = (role: Role | undefined | null) => {
    if (role && role !== targetRole) {
      // Sign out immediately: the account is valid, but it belongs to another portal.
      void live.signOut();
      rejectWrongRole(role);
      return;
    }
    toast.success(`Signed in to the ${portal.label}`);
    navigate(portal.home, { replace: true });
  };

  const handleGoogle = async () => {
    setRoleError(null);
    if (!liveReady) {
      setBusy('google');
      window.setTimeout(() => {
        setBusy(null);
        const demo = db.profiles.find((p) => p.id === portal.demoIds[0]);
        toast.success('Google sign-in simulated (demo workspace)');
        if (demo) finishDemo(demo.id);
      }, 450);
      return;
    }
    if (live.status === 'signing_in') return;
    setBusy('google');
    try {
      const ok = await live.signInGoogle();
      if (ok) finishLive(useLiveAuth.getState().context?.role);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setBusy(null);
    }
  };

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast.error('Enter a valid email address.');
    if (password.length < 6) return toast.error('Password must be at least 6 characters.');
    if (register && fullName.trim().length < 3) return toast.error('Enter your full name to create an account.');

    if (!liveReady) {
      const user = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
      if (!user) return toast.error('No account found for this email in the demo workspace. Use a demo account below.');
      if (user.primary_role !== targetRole) {
        rejectWrongRole(user.primary_role, user.full_name);
        return;
      }
      setBusy('email');
      window.setTimeout(() => {
        setBusy(null);
        toast.success(`Signed in as ${user.full_name}`);
        signIn(user.id);
        navigate(ROLE_HOME[user.primary_role], { replace: true });
      }, 300);
      return;
    }

    setBusy('email');
    try {
      if (register) {
        if (!portal.allowRegister) return;
        await live.signUpWithPassword(fullName.trim(), email, password);
      } else {
        await live.signInWithPassword(email, password);
      }
      finishLive(useLiveAuth.getState().context?.role);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(null);
    }
  };

  const handleForgotPassword = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast.error('Enter your email address first, then choose “Forgot password?”.');
    if (!liveReady) {
      toast.info('Password reset is handled by Firebase Authentication in live mode.');
      return;
    }
    setBusy('reset');
    try {
      await live.resetPassword(email);
      toast.success('Password reset email sent — check your inbox.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the reset email');
    } finally {
      setBusy(null);
    }
  };

  const handleSendOtp = async () => {
    setRoleError(null);
    const clean = phone.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) return toast.error('Enter a valid 10-digit mobile number.');
    if (!liveReady) {
      const user = db.profiles.find((p) => p.phone.replace(/\D/g, '').endsWith(clean));
      if (!user) return toast.error('No account linked to this mobile number in the demo workspace.');
      if (user.primary_role !== targetRole) {
        rejectWrongRole(user.primary_role, user.full_name);
        return;
      }
      setBusy('otp');
      window.setTimeout(() => {
        setBusy(null);
        setOtpSent(true);
        toast.success('Demo OTP sent — enter any 6 digits (e.g. 123456).');
      }, 350);
      return;
    }
    setBusy('otp');
    try {
      await live.sendOtp(toE164(phone), RECAPTCHA_ID);
      setOtpSent(true);
      toast.success(`Code sent to ${toE164(phone)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the code');
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyOtp = async () => {
    if (!/^\d{6}$/.test(otp)) return toast.error('Enter the 6-digit code.');
    setRoleError(null);
    if (!liveReady) {
      const clean = phone.replace(/\D/g, '').slice(-10);
      const user = db.profiles.find((p) => p.phone.replace(/\D/g, '').endsWith(clean));
      if (!user) return toast.error('No account linked to this number.');
      if (user.primary_role !== targetRole) {
        rejectWrongRole(user.primary_role, user.full_name);
        return;
      }
      toast.success('Mobile number verified (demo)');
      signIn(user.id);
      navigate(ROLE_HOME[user.primary_role], { replace: true });
      return;
    }
    setBusy('verify');
    try {
      await live.verifyOtp(otp);
      finishLive(useLiveAuth.getState().context?.role);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(null);
    }
  };

  const demoAccounts = portal.demoIds.map((id) => db.profiles.find((p) => p.id === id)).filter(Boolean) as Array<{ id: string; full_name: string; email: string; city?: string; state?: string }>;
  const liveRestoring = liveReady && (live.status === 'loading' || live.status === 'signing_in') && !currentProfile;
  const modeLabel =
    liveReady && live.backend === 'supabase' ? 'Live · Firebase → Supabase RLS' : liveReady ? 'Firebase connected · local workspace' : 'Demo workspace';
  const WrongPortal = ({ actual, message }: { actual: Role; message: string }) => {
    const target = PORTALS[portalForRole(actual)];
    return (
      <div className="mt-5 rounded-[12px] border border-[hsl(var(--warning)/0.35)] bg-[hsl(var(--warning)/0.07)] p-3.5 text-[12.5px]">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[hsl(var(--warning))]" />
          <div>
            <p className="font-semibold text-foreground">This account belongs to another portal</p>
            <p className="mt-0.5 leading-relaxed text-muted-foreground">{message}</p>
            <Link to={target.path} className="mt-2 inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
              Open {target.label} <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[55fr_45fr]">
      {/* Photography panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-[#0B0F19] lg:block">
        <img src={portal.photo} alt="" className="absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0A0C0E]/70 to-transparent" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-12">
          <div className="flex items-center justify-between">
            <Logo onDark />
            <span className="inline-flex items-center gap-2 rounded-[7px] border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
              {PORTAL_ICONS[key]} {portal.label}
            </span>
          </div>
          <div className="max-w-[560px] rounded-[18px] border border-white/10 bg-[#0A0C0E]/88 p-7 backdrop-blur-md">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5EEAD4]">{portal.label} · Tata EV Care</p>
            <h1 className="mt-3 font-display text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-white xl:text-[40px]">{portal.heading}</h1>
            <p className="mt-3 text-[14.5px] leading-relaxed text-white/65">{portal.blurb}</p>
            <ul className="mt-6 space-y-2.5">
              {portal.bullets.map((b) => (
                <li key={b} className="flex items-center gap-2.5 text-[13px] text-white/80">
                  <CheckCircle2 className="size-3.5 shrink-0 text-[#5EEAD4]" /> {b}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-[11px] text-white/40">© {new Date().getFullYear()} Tata EV Care · Report. Track. Resolve.</p>
        </div>
      </aside>

      {/* Auth column */}
      <div className="flex min-h-screen flex-col">
        {/* Mobile photo header */}
        <div className="relative h-44 overflow-hidden bg-[#0B0F19] sm:h-52 lg:hidden">
          <img src={portal.photo} alt="" className="absolute inset-0 h-full w-full object-cover object-center" fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0C0E] via-[#0A0C0E]/55 to-[#0A0C0E]/25" />
          <div className="relative flex h-full flex-col justify-between p-5">
            <div className="flex items-center justify-between">
              <Logo onDark />
              <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-white/15 bg-white/10 px-2 py-1 text-[10.5px] font-medium text-white">
                {PORTAL_ICONS[key]} {portal.label}
              </span>
            </div>
            <p className="max-w-sm font-display text-[20px] font-semibold leading-tight tracking-[-0.02em] text-white">{portal.heading}</p>
          </div>
        </div>

        <div className="flex flex-1 flex-col px-5 py-6 sm:px-8 lg:px-12 xl:px-16">
          <div className="flex items-center justify-between">
            <Link to="/login" className="inline-flex items-center gap-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
              <ArrowLeft className="size-4" /> All portals
            </Link>
            <span className={cn('inline-flex items-center gap-1.5 text-[11.5px] font-medium', liveReady ? 'text-[hsl(var(--success))]' : 'text-muted-foreground')}>
              <span className={cn('size-1.5 rounded-full', liveReady ? 'bg-[hsl(var(--success))]' : 'bg-muted-foreground/50')} />
              {modeLabel}
            </span>
          </div>

          <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-8">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-[10px] bg-muted text-foreground [&_svg]:size-[18px] [&_svg]:stroke-[1.75]">{PORTAL_ICONS[key]}</span>
              <span className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{portal.label}</span>
            </div>
            <h2 className="mt-4 font-display text-[28px] font-semibold tracking-[-0.025em] sm:text-[30px]">{portal.formHeading}</h2>
            <p className="mt-1.5 text-[14px] text-muted-foreground">{portal.formSub}</p>

            {/* Already signed in (different role / same role restoring) */}
            {currentProfile && currentRole && currentRole !== targetRole && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-primary/25 bg-primary-soft/60 p-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">Currently signed in as</p>
                  <p className="truncate text-[13px] font-medium">{currentProfile.full_name} · {ROLE_LABELS[currentRole]}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => navigate(ROLE_HOME[currentRole])}>My workspace</Button>
                  <Button size="sm" variant="ghost" onClick={() => { signOut(); toast.success('Signed out'); }}>Sign out</Button>
                </div>
              </div>
            )}

            {live.status === 'error' && live.error && (
              <div className="mt-4 rounded-[10px] border border-destructive/30 bg-destructive/[0.06] px-3.5 py-2.5 text-[12px] text-destructive">
                <p className="font-semibold">Session could not be restored</p>
                <p className="mt-0.5">{live.error}</p>
                <button className="mt-1.5 font-medium underline" onClick={() => { live.clearError(); void live.signOut(); }}>Sign out and try again</button>
              </div>
            )}

            {roleError && <WrongPortal actual={roleError.actual} message={roleError.message} />}

            {/* Google */}
            <button
              type="button"
              onClick={() => void handleGoogle()}
              disabled={busy === 'google' || live.status === 'signing_in' || liveRestoring || Boolean(currentRole && currentRole !== targetRole)}
              className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-[10px] border border-border bg-card text-[14px] font-medium text-foreground shadow-soft transition-all duration-150 hover:border-foreground/20 hover:bg-muted/40 active:scale-[0.99] disabled:opacity-50"
            >
              {busy === 'google' || live.status === 'signing_in' ? <Spinner /> : <GoogleGlyph />}
              Continue with Google
            </button>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-border" />
              <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground/80">or continue with</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="email">Email</TabsTrigger>
                <TabsTrigger value="otp">Mobile OTP</TabsTrigger>
                <TabsTrigger value="demo">Demo</TabsTrigger>
              </TabsList>

              {/* Email */}
              <TabsContent value="email" className="mt-4">
                <form onSubmit={handleEmail} className="space-y-4">
                  {register && portal.allowRegister && (
                    <Field label="Full name" required>
                      <Input autoComplete="name" placeholder="e.g. Arjun Kumar" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </Field>
                  )}
                  <Field label="Email address" required>
                    <Input type="email" autoComplete="email" placeholder={portal.allowRegister ? 'you@example.com' : `name@${key === 'customer' ? 'example' : key + '.example'}`} value={email} onChange={(e) => setEmail(e.target.value)} />
                  </Field>
                  <Field label="Password" required>
                    <Input type="password" autoComplete={register ? 'new-password' : 'current-password'} placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </Field>
                  <div className="flex items-center justify-between">
                    <button type="button" className="text-[12.5px] font-medium text-primary hover:underline" onClick={() => void handleForgotPassword()} disabled={busy === 'reset'}>
                      {busy === 'reset' ? 'Sending…' : 'Forgot password?'}
                    </button>
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground"><Lock className="size-3" /> Encrypted session</span>
                  </div>
                  <Button type="submit" className="w-full" size="lg" disabled={busy === 'email'}>
                    {busy === 'email' ? <Spinner /> : <Mail />} {register && portal.allowRegister ? 'Create owner account' : 'Sign in'}
                  </Button>
                  {portal.allowRegister ? (
                    <p className="text-center text-[12.5px] text-muted-foreground">
                      {register ? 'Already have an account?' : 'New to Tata EV Care?'}{' '}
                      <button type="button" className="font-medium text-primary hover:underline" onClick={() => setRegister((r) => !r)}>
                        {register ? 'Sign in instead' : 'Create an account'}
                      </button>
                    </p>
                  ) : (
                    <p className="text-center text-[12px] leading-relaxed text-muted-foreground">Accounts on this portal are created by approval — self-registration is disabled.</p>
                  )}
                </form>
              </TabsContent>

              {/* OTP */}
              <TabsContent value="otp" className="mt-4">
                {!otpSent ? (
                  <div className="space-y-4">
                    <Field label="Mobile number" required hint={liveReady ? 'We’ll send a one-time code by SMS.' : 'Demo: use a mobile number from a demo account.'}>
                      <div className="flex gap-2">
                        <span className="flex h-11 items-center rounded-[10px] border border-input bg-muted px-3 text-[14px] font-medium text-muted-foreground">+91</span>
                        <Input inputMode="numeric" maxLength={10} placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
                      </div>
                    </Field>
                    <Button className="w-full" size="lg" onClick={() => void handleSendOtp()} disabled={busy === 'otp'}>
                      {busy === 'otp' ? <Spinner /> : <MessageSquare />} Send code
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-[10px] border border-border bg-muted/40 px-3.5 py-3">
                      <p className="text-[13px] font-medium">Code sent to +91 {phone}</p>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">{liveReady ? 'Enter the 6-digit code from the SMS.' : 'Demo mode: enter any 6 digits, e.g. 123456.'}</p>
                    </div>
                    <Field label="Verification code" required>
                      <Input inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder="••••••" className="text-center font-mono text-[18px] tracking-[0.5em]" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                    </Field>
                    <Button className="w-full" size="lg" onClick={() => void handleVerifyOtp()} disabled={busy === 'verify'}>
                      {busy === 'verify' ? <Spinner /> : <ShieldCheck />} Verify &amp; sign in
                    </Button>
                    <Button variant="ghost" className="w-full" onClick={() => { setOtpSent(false); setOtp(''); }}>Use a different number</Button>
                  </div>
                )}
              </TabsContent>

              {/* Demo */}
              <TabsContent value="demo" className="mt-4">
                <div className="divide-y divide-border/70 overflow-hidden rounded-[12px] border border-border bg-card">
                  {demoAccounts.map((acc) => (
                    <button key={acc.id} onClick={() => finishDemo(acc.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-muted/50">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-[#0D9488] text-[11px] font-semibold text-white">
                        {acc.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">{acc.full_name}</span>
                        <span className="block truncate text-[11.5px] text-muted-foreground">{acc.city ? `${acc.city}, ${acc.state}` : acc.email}</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-center text-[11.5px] leading-relaxed text-muted-foreground">
                  Demo {portal.label.toLowerCase()} accounts use the local workspace with seeded data.
                  {liveReady ? ' Choosing one signs you out of any live Firebase session.' : ''}
                </p>
              </TabsContent>
            </Tabs>

            {portal.accessNote && (
              <div className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-border bg-muted/40 p-3.5 text-[12px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>{portal.accessNote}</span>
              </div>
            )}

            <p className="mt-6 text-center text-[11.5px] text-muted-foreground">
              Looking for a different workspace?{' '}
              <Link to="/login" className="font-medium text-primary hover:underline">View all portals</Link>
            </p>
          </div>
        </div>
      </div>

      <div id={RECAPTCHA_ID} />
      <span className="hidden"><Smartphone /><Cloud /><BrandMark size={1} /></span>
    </div>
  );
}

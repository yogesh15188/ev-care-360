import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ROLE_BADGE, ROLE_HOME } from '@/components/layout';
import { ROLE_LABELS } from '@/lib/catalog';
import { useSession } from '@/lib/selectors';
import { useAppStore } from '@/store/useAppStore';
import { Button, Card } from '@/components/ui/primitives';
import type { Role } from '@/lib/types';

/**
 * 403 screen shown when a signed-in user opens a route outside their role.
 * The same boundary is enforced again by PostgreSQL RLS/RPCs for live backends.
 */
export function AccessDenied({ required, resource }: { required?: Role[]; resource?: string }) {
  const { role, profile, mode } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const signOut = useAppStore((s) => s.signOut);
  if (!role) return null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-10 text-center sm:py-16">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-red-500/10 text-red-600 dark:text-red-400">
        <ShieldAlert className="size-8" />
      </span>
      <p className="mt-5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-red-600 dark:text-red-400">Error 403 · Access denied</p>
      <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">You don't have access to this area</h1>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
        {resource ? <>The page <span className="font-mono text-foreground">{resource}</span> is restricted.</> : <>This page is restricted.</>}{' '}
        You are signed in as <span className="font-semibold text-foreground">{profile?.full_name ?? 'a user'}</span> with the{' '}
        <span className="font-semibold text-foreground">{ROLE_LABELS[role]}</span> role.
      </p>

      <Card className="mt-6 w-full p-5 text-left">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Lock className="size-5" /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">Role-based access control</p>
            <div className="mt-1.5 space-y-1.5 text-xs text-muted-foreground">
              <p>• Requested route: <span className="font-mono text-foreground">{location.pathname}</span></p>
              <p>• Your role: <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ROLE_BADGE[role].className}`}>{ROLE_LABELS[role]}</span></p>
              {required && required.length > 0 && (
                <p>• Allowed role{required.length > 1 ? 's' : ''}: <span className="font-medium text-foreground">{required.map((r) => ROLE_LABELS[r]).join(', ')}</span></p>
              )}
              <p>• Data boundary: {role === 'customer' ? 'your own vehicles, complaints and conversations' : role === 'dealership_owner' ? 'complaints routed to your authorised branches' : role === 'manufacturer_owner' ? 'your organisation’s dealership network and complaints' : 'platform-wide oversight, every override audited'}</p>
              <p>• Enforced by: {mode === 'live' ? 'UI role guard + PostgreSQL Row Level Security & RPC role checks' : 'UI role guard + demo-backend role validation (mirrors the SQL policies)'}</p>
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button onClick={() => navigate(ROLE_HOME[role], { replace: true })}><ArrowLeft /> Go to my dashboard</Button>
        <Button variant="outline" onClick={() => { signOut(); navigate('/login', { replace: true }); }}><LogOut /> Sign in with a different account</Button>
      </div>

      <p className="mt-6 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <ShieldCheck className="size-3.5 text-emerald-500" /> If you believe you need access, ask a Super Administrator to grant an organisation membership.
      </p>
      <Link to={ROLE_HOME[role]} className="sr-only">Dashboard</Link>
    </div>
  );
}

export default AccessDenied;

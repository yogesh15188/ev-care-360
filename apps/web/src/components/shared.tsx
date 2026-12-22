import * as React from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, ArrowUpRight, Clock, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PRIORITY_META, STATUS_META } from '@/lib/catalog';
import { slaInfo, relative } from '@/lib/selectors';
import type { Complaint, ComplaintStatus, Priority } from '@/lib/types';
import { Badge, Card, type BadgeProps } from './ui/primitives';

export function useNow(intervalMs = 30000) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/* ============================================================================
   Brand identity — original geometric monogram:
   an open "C" (Care) completed by a mobility chevron and a 360° orbital dot.
   ========================================================================== */
export function BrandMark({ className, size = 36, tone = 'auto' }: { className?: string; size?: number; tone?: 'auto' | 'onDark' | 'plain' }) {
  const onDark = tone === 'onDark';
  const plain = tone === 'plain';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden',
        plain ? 'bg-transparent' : onDark ? 'bg-white/[0.10]' : 'bg-[#101214] dark:bg-[#20242B]',
        className,
      )}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
      aria-hidden
    >
      <svg width={size * 0.74} height={size * 0.74} viewBox="0 0 40 40" fill="none">
        <path d="M28.4 12.8A12 12 0 1 0 28.4 27.2" stroke={plain ? 'currentColor' : '#F4F6F8'} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M16.4 15.5 20.9 20l-4.5 4.5" stroke={plain ? 'currentColor' : onDark ? '#FFD24A' : undefined} className={plain || onDark ? undefined : 'stroke-[#F5B800] dark:stroke-[#FFD24A]'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="27.6" cy="20" r="1.7" fill={plain ? 'currentColor' : onDark ? '#FFD24A' : undefined} className={plain || onDark ? undefined : 'fill-[#F5B800] dark:fill-[#FFD24A]'} />
      </svg>
    </span>
  );
}

export function Logo({ compact = false, className, onDark = false }: { compact?: boolean; className?: string; onDark?: boolean }) {
  return (
    <Link to="/" className={cn('flex items-center gap-2.5', className)} aria-label="EV Care 360 home">
      <BrandMark size={34} tone={onDark ? 'onDark' : 'auto'} />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-display text-[17px] font-semibold tracking-[-0.025em]', onDark ? 'text-white' : 'text-foreground')}>
            EV Care <span className={onDark ? 'text-[#FFD24A]' : 'text-primary'}>360</span>
          </span>
          <span className={cn('mt-1 text-[8.5px] font-semibold uppercase tracking-[0.18em]', onDark ? 'text-white/45' : 'text-muted-foreground')}>Report · Track · Resolve</span>
        </span>
      )}
    </Link>
  );
}

/* ============================================================================
   Status & priority indicators — restrained neutral chips with a semantic dot
   ========================================================================== */
const DOT_BY_TONE: Record<string, string> = {
  slate: 'bg-slate-400',
  blue: 'bg-blue-500',
  cyan: 'bg-[hsl(var(--info))]',
  amber: 'bg-[hsl(var(--warning))]',
  red: 'bg-[hsl(var(--destructive))]',
  emerald: 'bg-[hsl(var(--success))]',
  violet: 'bg-[#5E7DA3] dark:bg-[#9FB8D6]',
};

export function StatusBadge({ status, customer = false, className, withDot = true }: { status: ComplaintStatus; customer?: boolean; className?: string; withDot?: boolean }) {
  const meta = STATUS_META[status];
  const accent = status === 'reopened';
  return (
    <span
      title={meta.description}
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 truncate rounded-[7px] border px-2 py-[3px] text-[11px] font-medium leading-4',
        accent
          ? 'border-[hsl(var(--destructive)/0.3)] bg-[hsl(var(--destructive)/0.07)] text-[hsl(var(--destructive))]'
          : 'border-border/90 bg-card text-foreground',
        className,
      )}
    >
      {withDot && <span className={cn('size-1.5 shrink-0 rounded-full', DOT_BY_TONE[meta.tone])} />}
      {customer ? meta.customer_label : meta.label}
    </span>
  );
}

/** Alias retained for older imports — same quiet chip style, slightly larger. */
export function StatusPill({ status, className }: { status: ComplaintStatus; className?: string }) {
  return <StatusBadge status={status} className={cn('px-2.5 py-1 text-[11.5px]', className)} />;
}

export function PriorityBadge({ priority, className, short = false }: { priority: Priority; className?: string; short?: boolean }) {
  const meta = PRIORITY_META[priority];
  const label = short ? meta.label.slice(0, 4).toUpperCase() : meta.label;
  if (priority === 'emergency') {
    return <span className={cn('inline-flex items-center gap-1.5 rounded-[7px] bg-[hsl(var(--destructive))] px-2 py-[3px] text-[10.5px] font-semibold uppercase tracking-wide text-white', className)}>{label}</span>;
  }
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-[7px] border border-border/90 bg-card px-2 py-[3px] text-[11px] font-medium text-foreground', className)}>
      <span className={cn('size-1.5 rounded-full', meta.dot)} />
      {label}
    </span>
  );
}

const SLA_TONES: Record<string, string> = {
  emerald: 'border-[hsl(var(--success)/0.3)] bg-[hsl(var(--success)/0.07)] text-[hsl(var(--success))]',
  amber: 'border-[hsl(var(--warning)/0.3)] bg-[hsl(var(--warning)/0.07)] text-[hsl(var(--warning))]',
  red: 'border-[hsl(var(--destructive)/0.3)] bg-[hsl(var(--destructive)/0.07)] text-[hsl(var(--destructive))]',
  slate: 'border-border bg-muted/60 text-muted-foreground',
  blue: 'border-border bg-card text-muted-foreground',
};

export function SlaChip({ complaint, className, compact = false }: { complaint: Complaint; className?: string; compact?: boolean }) {
  const now = useNow(30000);
  const info = slaInfo(complaint, now);
  const Icon = info.state === 'breached' ? AlarmClock : Clock;
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-[7px] border px-2 py-[3px] text-[11px] font-medium tabular-nums', SLA_TONES[info.tone], className)} title={info.detail}>
      <Icon className="size-3" />
      {compact ? info.label : `${info.label}${info.remainingMs !== undefined ? ` · ${relative(info.remainingMs)}` : ''}`}
    </span>
  );
}

/* ============================================================================
   Layout primitives
   ========================================================================== */
export function PageHeader({ title, description, actions, eyebrow, className }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0 space-y-1.5">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[30px]">{title}</h1>
        {description && <p className="max-w-2xl text-[14px] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'slate',
  trend,
  to,
  className,
  loading,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
  tone?: 'primary' | 'cyan' | 'emerald' | 'amber' | 'red' | 'violet' | 'slate';
  trend?: { value: string; positive?: boolean };
  to?: string;
  className?: string;
  loading?: boolean;
}) {
  const iconTone: Record<string, string> = {
    slate: 'bg-muted text-muted-foreground',
    primary: 'bg-muted text-muted-foreground',
    cyan: 'bg-muted text-muted-foreground',
    violet: 'bg-muted text-muted-foreground',
    emerald: 'bg-[hsl(var(--success)/0.09)] text-[hsl(var(--success))]',
    amber: 'bg-[hsl(var(--warning)/0.09)] text-[hsl(var(--warning))]',
    red: 'bg-[hsl(var(--destructive)/0.09)] text-[hsl(var(--destructive))]',
  };
  const inner = (
    <Card className={cn('group relative overflow-hidden p-5 transition-all duration-150', to && 'hover:-translate-y-px hover:border-foreground/15 hover:shadow-lift', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
          {loading ? <div className="skeleton mt-2 h-8 w-20" /> : <p className="mt-1.5 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">{value}</p>}
          {hint && <p className="mt-2 text-[12px] leading-snug text-muted-foreground">{hint}</p>}
        </div>
        {icon && <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-[10px] [&_svg]:size-[18px] [&_svg]:stroke-[1.75]', iconTone[tone])}>{icon}</span>}
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-1.5 text-[12px]">
          <span className={cn('inline-flex items-center gap-0.5 rounded-[6px] px-1.5 py-0.5 font-semibold', trend.positive ? 'bg-[hsl(var(--success)/0.1)] text-[hsl(var(--success))]' : 'bg-[hsl(var(--destructive)/0.1)] text-[hsl(var(--destructive))]')}>
            <ArrowUpRight className={cn('size-3', !trend.positive && 'rotate-90')} />
            {trend.value}
          </span>
          <span className="text-muted-foreground">vs previous period</span>
        </div>
      )}
      {to && <span className="absolute inset-0" aria-hidden />}
    </Card>
  );
  if (to) {
    return (
      <Link to={to} className="block rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        {inner}
      </Link>
    );
  }
  return inner;
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 rounded-[14px] border border-dashed border-border bg-card/50 px-6 py-12 text-center', className)}>
      <span className="flex size-11 items-center justify-center rounded-[12px] border border-border bg-card text-muted-foreground shadow-soft [&_svg]:size-[20px] [&_svg]:stroke-[1.6]">{icon ?? <Inbox />}</span>
      <div className="space-y-1">
        <p className="font-display text-[15px] font-semibold text-foreground">{title}</p>
        {description && <p className="mx-auto max-w-sm text-[13px] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionHeading({ title, description, action, className }: { title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex items-end justify-between gap-3', className)}>
      <div>
        <h2 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-foreground">{title}</h2>
        {description && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function InfoRow({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2 text-[13.5px]', className)}>
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-foreground">{value}</span>
    </div>
  );
}

export function KeyValue({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-[10px] border border-border/70 bg-muted/40 px-3.5 py-2.5">
      <p className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-[13.5px] font-medium leading-snug text-foreground">{value || '—'}</p>
    </div>
  );
}

export function ChartCard({ title, description, children, action, className, height = 280 }: { title: string; description?: string; children: React.ReactNode; action?: React.ReactNode; className?: string; height?: number }) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-5">
        <div>
          <h3 className="font-display text-[15px] font-semibold tracking-[-0.015em]">{title}</h3>
          {description && <p className="mt-0.5 text-[12px] text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className="px-3 pb-4" style={{ height }}>
        {children}
      </div>
    </Card>
  );
}

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-[hsl(var(--warning))]', className)} aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 20 20" className="size-3.5" fill={n <= Math.round(rating) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
          <path d="M10 2.5l2.35 4.76 5.25.77-3.8 3.7.9 5.23L10 14.5l-4.7 2.46.9-5.23-3.8-3.7 5.25-.77L10 2.5z" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

export function BadgeHidden() {
  return <Badge variant="outline" className="hidden" />;
}

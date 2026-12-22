import * as React from 'react';
import { Download, Fingerprint, ScrollText, Search, ShieldCheck } from 'lucide-react';
import { useSession } from '@/lib/selectors';
import { cn, formatNumber, timeAgo } from '@/lib/utils';
import { exportCsv } from '@/lib/export';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { EmptyState, PageHeader, StatCard } from '@/components/shared';

export default function AdminAudit() {
  const { db } = useSession();
  const [query, setQuery] = React.useState('');
  const [entity, setEntity] = React.useState('all');

  const logs = db.auditLogs.filter((a) => {
    const q = query.trim().toLowerCase();
    if (q && ![a.action, a.entity_type, a.entity_id, a.actor_name ?? '', a.reason ?? ''].join(' ').toLowerCase().includes(q)) return false;
    if (entity !== 'all' && a.entity_type !== entity) return false;
    return true;
  });

  const entities = Array.from(new Set(db.auditLogs.map((a) => a.entity_type)));

  return (
    <div>
      <PageHeader
        eyebrow="Security & compliance"
        title="Audit logs"
        description="Append-only record of every privileged action: actor, role, organisation, before/after values and the mandatory reason. Updates and deletes are blocked at the database level."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              exportCsv(
                'ev-care-360-audit-logs',
                db.auditLogs.map((a) => ({
                  timestamp: a.created_at,
                  actor: a.actor_name ?? 'System',
                  role: a.actor_role ?? '',
                  action: a.action,
                  entity_type: a.entity_type,
                  entity_id: a.entity_id,
                  reason: a.reason ?? '',
                })),
              )
            }
          >
            <Download /> Export audit trail
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Audit entries" value={formatNumber(db.auditLogs.length)} icon={<ScrollText />} hint="Append-only" />
        <StatCard label="Privileged actions" value={db.auditLogs.filter((a) => a.actor_role === 'super_admin').length} icon={<ShieldCheck />} tone="violet" hint="By Super Admins" />
        <StatCard label="With reasons" value={db.auditLogs.filter((a) => a.reason).length} icon={<Fingerprint />} tone="emerald" hint="Mandatory for overrides" />
        <StatCard label="Entity types" value={entities.length} icon={<ScrollText />} tone="cyan" hint="Monitored tables" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/70 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search action, actor, entity or reason…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Select className="w-[200px]" value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option value="all">All entity types</option>
            {entities.map((e) => <option key={e} value={e}>{e}</option>)}
          </Select>
        </div>

        {logs.length === 0 ? (
          <EmptyState className="m-5 border-0" icon={<ScrollText />} title="No audit entries match" description="Adjust the search or filter." />
        ) : (
          <ul className="divide-y divide-border/60">
            {logs.map((a) => (
              <li key={a.id} className="px-4 py-3.5 transition-colors hover:bg-muted/40">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('rounded-md px-2 py-0.5 font-mono text-[11px] font-bold', a.action.includes('suspend') || a.action.includes('revoke') || a.action.includes('reject') ? 'bg-red-500/10 text-red-600' : a.action.includes('approve') || a.action.includes('grant') ? 'bg-emerald-500/10 text-emerald-600' : 'bg-primary/10 text-primary')}>
                        {a.action.replace(/_/g, ' ')}
                      </span>
                      <Badge variant="outline">{a.entity_type}</Badge>
                      {a.actor_role && <Badge variant="slate" className="capitalize">{a.actor_role.replace('_', ' ')}</Badge>}
                    </div>
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">{a.actor_name ?? 'System'}</span>
                      <span className="text-muted-foreground"> → {a.entity_id.slice(0, 18)}{a.entity_id.length > 18 ? '…' : ''}</span>
                    </p>
                    {a.reason && <p className="mt-1 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs italic text-muted-foreground">“{a.reason}”</p>}
                    {Boolean(a.before_data || a.after_data) && (
                      <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                        {a.before_data ? `before: ${JSON.stringify(a.before_data).slice(0, 90)}` : ''}
                        {a.before_data && a.after_data ? ' → ' : ''}
                        {a.after_data ? `after: ${JSON.stringify(a.after_data).slice(0, 90)}` : ''}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(a.created_at)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-border/70 px-4 py-3 text-[11px] text-muted-foreground">
          In production this view is backed by <span className="font-mono">public.audit_logs</span> with RLS limited to Super Admins; triggers on 18 tables write entries automatically and the retention job purges entries older than 730 days.
        </p>
      </Card>
    </div>
  );
}

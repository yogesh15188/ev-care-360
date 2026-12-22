import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown, ChevronLeft, ChevronRight, ClipboardList, Download, Filter, Plus, Search, Siren, X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession, visibleComplaints, slaInfo, isOpen } from '@/lib/selectors';
import { STATUS_META } from '@/lib/catalog';
import { PRIORITY_META, PRIORITY_ORDER } from '@/lib/catalog';
import { ALL_STATUSES } from '@/lib/catalog';
import { cn, formatNumber, timeAgo } from '@/lib/utils';
import { exportCsv } from '@/lib/export';
import type { Complaint, ComplaintStatus, Priority } from '@/lib/types';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { EmptyState, PageHeader, PriorityBadge, SlaChip, StatusBadge, useNow } from '@/components/shared';

type Scope = 'customer' | 'dealership' | 'manufacturer' | 'admin';

const PAGE_SIZE = 12;

export default function ComplaintList({ scope }: { scope: Scope }) {
  const navigate = useNavigate();
  const { db, ctx, userId } = useSession();
  const now = useNow(30000);
  const [params, setParams] = useSearchParams();

  const [query, setQuery] = React.useState(params.get('q') ?? '');
  const initialStatus = params.get('status');
  const [status, setStatus] = React.useState<'all' | 'open' | 'overdue' | 'resolved' | 'closed' | 'draft' | ComplaintStatus>(
    initialStatus && ['all', 'open', 'overdue', 'resolved', 'closed', 'draft'].includes(initialStatus) ? (initialStatus as 'all' | 'open' | 'overdue' | 'resolved' | 'closed' | 'draft') : 'all',
  );
  const initialPriority = params.get('priority');
  const [priority, setPriority] = React.useState<'all' | Priority>(
    initialPriority && ['emergency', 'critical', 'high', 'medium', 'low'].includes(initialPriority) ? (initialPriority as Priority) : 'all',
  );
  const [categoryId, setCategoryId] = React.useState('all');
  const [dealershipId, setDealershipId] = React.useState('all');
  const initialSla = params.get('sla');
  const [slaFilter, setSlaFilter] = React.useState<'all' | 'breached' | 'at_risk'>(
    initialSla === 'breached' || initialSla === 'at_risk' ? initialSla : 'all',
  );
  const [sort, setSort] = React.useState<'newest' | 'priority' | 'sla'>('newest');
  const [page, setPage] = React.useState(1);
  const [showFilters, setShowFilters] = React.useState(false);

  React.useEffect(() => {
    const q = params.get('q');
    if (q !== null && q !== query) setQuery(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  React.useEffect(() => {
    setPage(1);
  }, [query, status, priority, categoryId, dealershipId, slaFilter, sort]);

  if (!ctx || !userId) return null;

  const isCustomer = scope === 'customer';
  const includeDrafts = isCustomer;
  const base: Complaint[] = isCustomer
    ? db.complaints.filter((c) => c.customer_id === userId && (includeDrafts || c.status !== 'draft'))
    : visibleComplaints(db, ctx);
  const scoped = base.filter((c) => (isCustomer ? true : scope === 'dealership' && ctx.role === 'super_admin' ? true : true));

  const stats = {
    total: scoped.length,
    open: scoped.filter(isOpen).length,
    overdue: scoped.filter((c) => slaInfo(c, now).state === 'breached').length,
    critical: scoped.filter((c) => (c.priority === 'critical' || c.priority === 'emergency') && isOpen(c)).length,
  };

  const dealershipsInScope = Array.from(new Set(scoped.map((c) => c.current_dealership_id).filter(Boolean))) as string[];

  const filtered = scoped.filter((c) => {
    const q = query.trim().toLowerCase();
    if (q) {
      const vehicle = db.vehicles.find((v) => v.id === c.vehicle_id);
      const category = db.categories.find((k) => k.id === c.category_id);
      const customer = db.profiles.find((p) => p.id === c.customer_id);
      const hay = [c.complaint_number, c.title, c.description, vehicle?.registration_number, category?.name, customer?.full_name].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (status === 'open' && !isOpen(c)) return false;
    if (status === 'overdue' && slaInfo(c, now).state !== 'breached') return false;
    if (status === 'resolved' && !STATUS_META[c.status].is_resolved) return false;
    if (status === 'closed' && c.status !== 'closed') return false;
    if (status === 'draft' && c.status !== 'draft') return false;
    if (status !== 'all' && status !== 'open' && status !== 'overdue' && status !== 'resolved' && status !== 'closed' && status !== 'draft' && c.status !== status) return false;
    if (priority !== 'all' && c.priority !== priority) return false;
    if (categoryId !== 'all' && c.category_id !== categoryId) return false;
    if (dealershipId !== 'all' && c.current_dealership_id !== dealershipId) return false;
    if (slaFilter === 'breached' && slaInfo(c, now).state !== 'breached') return false;
    if (slaFilter === 'at_risk' && slaInfo(c, now).state !== 'at_risk') return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'priority') return PRIORITY_ORDER.indexOf(b.priority) - PRIORITY_ORDER.indexOf(a.priority) || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    if (sort === 'sla') {
      const av = slaInfo(a, now).remainingMs ?? Number.MAX_SAFE_INTEGER;
      const bv = slaInfo(b, now).remainingMs ?? Number.MAX_SAFE_INTEGER;
      return av - bv;
    }
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paged = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const activeFilterCount = [status !== 'all', priority !== 'all', categoryId !== 'all', dealershipId !== 'all', slaFilter !== 'all'].filter(Boolean).length;

  const clearFilters = () => {
    setStatus('all'); setPriority('all'); setCategoryId('all'); setDealershipId('all'); setSlaFilter('all'); setQuery('');
    setParams({});
  };

  const exportRows = () => {
    exportCsv(
      `ev-care-360-${scope}-complaints`,
      sorted.map((c) => {
        const vehicle = db.vehicles.find((v) => v.id === c.vehicle_id);
        return {
          complaint_id: c.complaint_number,
          title: c.title,
          category: db.categories.find((k) => k.id === c.category_id)?.name ?? '',
          priority: c.priority,
          status: c.status,
          customer: db.profiles.find((p) => p.id === c.customer_id)?.full_name ?? '',
          vehicle: vehicle?.registration_number ?? '',
          model: db.models.find((m) => m.id === vehicle?.model_id)?.name ?? '',
          dealership: db.dealerships.find((d) => d.id === c.current_dealership_id)?.name ?? '',
          branch: db.branches.find((b) => b.id === c.current_branch_id)?.name ?? '',
          created_at: c.created_at,
          acknowledged_at: c.first_acknowledged_at ?? '',
          resolved_at: c.resolved_at ?? '',
          sla_ack_due: c.sla_ack_due_at ?? '',
          sla_resolve_due: c.sla_resolve_due_at ?? '',
          escalated: c.escalation_level > 0 ? 'yes' : 'no',
          reopened_count: c.reopened_count,
        };
      }),
    );
  };

  const titles: Record<Scope, { eyebrow: string; title: string; description: string }> = {
    customer: { eyebrow: 'My complaints', title: 'Track complaints', description: 'Every complaint you have raised, with live SLA timers and real-time status.' },
    dealership: { eyebrow: 'Service operations', title: 'Complaints', description: 'Complaints routed to your authorised branches. Accept, inspect, resolve or escalate.' },
    manufacturer: { eyebrow: 'Network oversight', title: 'Complaints', description: 'All complaints across your dealership network and escalated cases.' },
    admin: { eyebrow: 'Platform oversight', title: 'All complaints', description: 'Every complaint on Tata EV Care with full history and audit trail.' },
  };

  return (
    <div>
      <PageHeader
        eyebrow={titles[scope].eyebrow}
        title={titles[scope].title}
        description={titles[scope].description}
        actions={
          <>
            {isCustomer && (
              <Button asChild variant="gradient"><Link to="/app/raise"><Plus /> Raise a complaint</Link></Button>
            )}
            {!isCustomer && (
              <Button variant="outline" onClick={exportRows}><Download /> Export CSV</Button>
            )}
          </>
        }
      />

      {/* Stats */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: isCustomer ? 'Total complaints' : 'Total in scope', value: stats.total, tone: 'text-foreground' },
          { label: 'Open', value: stats.open, tone: 'text-primary' },
          { label: 'SLA breached', value: stats.overdue, tone: stats.overdue > 0 ? 'text-red-600 dark:text-red-400' : 'text-foreground' },
          { label: 'Critical / emergency open', value: stats.critical, tone: stats.critical > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-foreground' },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</p>
            <p className={cn('mt-1 font-display text-2xl font-bold tabular-nums', s.tone)}>{formatNumber(s.value)}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        {/* Toolbar */}
        <div className="space-y-3 border-b border-border/70 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by complaint ID, title, vehicle, customer…"
                value={query}
                onChange={(e) => { setQuery(e.target.value); if (e.target.value) setParams({ q: e.target.value }); else setParams({}); }}
              />
              {query && (
                <button className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => { setQuery(''); setParams({}); }} aria-label="Clear search">
                  <X className="size-4" />
                </button>
              )}
            </div>
            <Button variant="outline" size="default" onClick={() => setShowFilters((s) => !s)} className={cn(activeFilterCount > 0 && 'border-primary/40 text-primary')}>
              <Filter /> Filters {activeFilterCount > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{activeFilterCount}</span>}
            </Button>
            <div className="relative">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Select className="w-[150px] pl-9" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="newest">Newest activity</option>
                <option value="priority">Priority</option>
                <option value="sla">SLA urgency</option>
              </Select>
            </div>
          </div>

          {showFilters && (
            <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Status</p>
                <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                  <option value="all">All statuses</option>
                  <option value="open">Open (any stage)</option>
                  <option value="overdue">SLA breached</option>
                  <option value="resolved">Resolved (awaiting confirmation)</option>
                  <option value="closed">Closed</option>
                  {isCustomer && <option value="draft">Drafts</option>}
                  <optgroup label="Specific status">
                    {ALL_STATUSES.filter((s) => isCustomer || s !== 'draft').map((s) => (
                      <option key={s} value={s}>{STATUS_META[s].label}</option>
                    ))}
                  </optgroup>
                </Select>
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Priority</p>
                <Select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
                  <option value="all">All priorities</option>
                  {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
                </Select>
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Category</p>
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="all">All categories</option>
                  {db.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </div>
              {!isCustomer && scope !== 'dealership' && (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Dealership</p>
                  <Select value={dealershipId} onChange={(e) => setDealershipId(e.target.value)}>
                    <option value="all">All dealerships</option>
                    {dealershipsInScope.map((d) => <option key={d} value={d}>{db.dealerships.find((x) => x.id === d)?.name ?? d}</option>)}
                  </Select>
                </div>
              )}
              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">SLA</p>
                <Select value={slaFilter} onChange={(e) => setSlaFilter(e.target.value as typeof slaFilter)}>
                  <option value="all">Any SLA state</option>
                  <option value="breached">Breached</option>
                  <option value="at_risk">Due soon</option>
                </Select>
              </div>
              {activeFilterCount > 0 && (
                <div className="flex items-end lg:col-span-5">
                  <Button variant="ghost" size="sm" onClick={clearFilters}><X /> Clear all filters</Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* List */}
        {paged.length === 0 ? (
          <EmptyState
            className="m-5 border-0"
            icon={<ClipboardList />}
            title={scoped.length === 0 ? 'No complaints yet' : 'No complaints match these filters'}
            description={scoped.length === 0 ? (isCustomer ? 'When something goes wrong with your EV, raise a complaint and track it here.' : 'New complaints routed to you will appear here.') : 'Try clearing some filters or searching for a different keyword.'}
            action={scoped.length === 0 && isCustomer ? <Button asChild><Link to="/app/raise"><Plus /> Raise a complaint</Link></Button> : activeFilterCount > 0 ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        ) : (
          <ul className="divide-y divide-border/60">
            {paged.map((c) => {
              const vehicle = db.vehicles.find((v) => v.id === c.vehicle_id);
              const model = db.models.find((m) => m.id === vehicle?.model_id);
              const category = db.categories.find((k) => k.id === c.category_id);
              const customer = db.profiles.find((p) => p.id === c.customer_id);
              const dealer = db.dealerships.find((d) => d.id === c.current_dealership_id);
              const branch = db.branches.find((b) => b.id === c.current_branch_id);
              const info = slaInfo(c, now);
              return (
                <li key={c.id}>
                  <button
                    onClick={() => navigate(`/app/complaints/${c.id}`)}
                    className="grid w-full grid-cols-1 gap-3 px-4 py-4 text-left transition-colors duration-150 hover:bg-muted/50 focus-visible:bg-muted/50 sm:px-5 lg:grid-cols-[minmax(0,1fr)_200px_170px] lg:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-primary">{c.complaint_number}</span>
                        <PriorityBadge priority={c.priority} />
                        {c.priority === 'emergency' && <Siren className="size-3.5 text-red-500" />}
                        {c.escalation_level > 0 && <Badge variant="violet">Escalated L{c.escalation_level}</Badge>}
                        {c.reopened_count > 0 && <Badge variant="danger">Reopened ×{c.reopened_count}</Badge>}
                      </div>
                      <p className="mt-1 truncate font-display text-[15px] font-semibold text-foreground">{c.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span>{category?.name}</span>
                        <span>·</span>
                        <span>{model?.name} {vehicle ? formatNumber(vehicle.odometer_km) && `· ${vehicle.registration_number}` : ''}</span>
                        {!isCustomer && customer && <><span>·</span><span>{customer.full_name}</span></>}
                        {scope !== 'dealership' && dealer && <><span className="hidden sm:inline">·</span><span className="hidden sm:inline">{branch?.city ?? dealer.name}</span></>}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-start lg:gap-1.5">
                      <StatusBadge status={c.status} customer={isCustomer} />
                      <SlaChip complaint={c} compact />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground lg:flex-col lg:items-end lg:gap-1">
                      <span>Updated {timeAgo(c.updated_at)}</span>
                      <span className="hidden lg:inline">Opened {new Date(c.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                      {info.state === 'breached' && <span className="font-semibold text-red-600 dark:text-red-400">SLA breached</span>}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Pagination */}
        {sorted.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 py-3 text-sm">
            <p className="text-xs text-muted-foreground">
              Showing <span className="font-semibold text-foreground">{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, sorted.length)}</span> of <span className="font-semibold text-foreground">{sorted.length}</span>
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft /> Prev</Button>
              <span className="px-2 text-xs tabular-nums text-muted-foreground">Page {page} / {totalPages}</span>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight /></Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

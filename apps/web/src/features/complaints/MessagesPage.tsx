import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Search } from 'lucide-react';
import { useSession } from '@/lib/selectors';
import { cn, timeAgo } from '@/lib/utils';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { EmptyState, PageHeader, StatusBadge } from '@/components/shared';
import { ChatPanel } from './ComplaintActions';

export default function MessagesPage() {
  const navigate = useNavigate();
  const { db, ctx, role } = useSession();
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState<string | null>(null);

  if (!ctx || !role) return null;
  if (role === 'customer') {
    // customers use the complaint detail chat; route them
    return (
      <div>
        <PageHeader eyebrow="Messages" title="Conversations" description="Chat lives inside each complaint so every message stays in context." />
        <EmptyState icon={<MessageSquare />} title="Chat is per complaint" description="Open a complaint to chat with your service centre or manufacturer." action={<Button onClick={() => navigate('/app/complaints')}>Open complaints</Button>} />
      </div>
    );
  }

  const myComplaintIds = new Set(
    db.complaints
      .filter((c) =>
        role === 'dealership_owner'
          ? c.current_dealership_id === ctx.dealershipId || db.assignments.some((a) => a.complaint_id === c.id && a.is_active && a.dealership_id === ctx.dealershipId)
          : role === 'manufacturer_owner'
            ? c.manufacturer_id === ctx.manufacturerId
            : true,
      )
      .map((c) => c.id),
  );

  const conversations = db.conversations
    .filter((conv) => myComplaintIds.has(conv.complaint_id))
    .map((conv) => {
      const complaint = db.complaints.find((c) => c.id === conv.complaint_id)!;
      const msgs = db.messages.filter((m) => m.conversation_id === conv.id);
      const last = msgs[msgs.length - 1];
      const unread = msgs.filter((m) => m.sender_id !== ctx.userId && !m.read_by.includes(ctx.userId)).length;
      return { conv, complaint, last, unread, msgCount: msgs.length };
    })
    .filter((row) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      const vehicle = db.vehicles.find((v) => v.id === row.complaint.vehicle_id);
      const customer = db.profiles.find((p) => p.id === row.complaint.customer_id);
      return [row.complaint.complaint_number, row.complaint.title, vehicle?.registration_number, customer?.full_name].join(' ').toLowerCase().includes(q);
    })
    .sort((a, b) => new Date(b.last?.created_at ?? b.conv.updated_at).getTime() - new Date(a.last?.created_at ?? a.conv.updated_at).getTime());

  const active = conversations.find((row) => row.conv.id === selected) ?? conversations[0] ?? null;
  const activeComplaint = active ? db.complaints.find((c) => c.id === active.conv.complaint_id) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Communication"
        title="Messages"
        description="Complaint-scoped conversations between you, your counterparties and customers. Internal notes stay private in the complaint workspace."
      />

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* conversation list */}
        <Card className="flex h-[640px] flex-col overflow-hidden">
          <div className="border-b border-border/70 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Search conversations…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          <div className="scrollbar-thin flex-1 divide-y divide-border/60 overflow-y-auto">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">No conversations yet. Chats open automatically when complaints move between parties.</div>
            ) : (
              conversations.map((row) => {
                const vehicle = db.vehicles.find((v) => v.id === row.complaint.vehicle_id);
                const customer = db.profiles.find((p) => p.id === row.complaint.customer_id);
                const scopeLabel = row.conv.scope === 'customer_dealership' ? 'Customer' : row.conv.scope === 'dealership_manufacturer' ? 'Manufacturer' : 'Customer ↔ Mfr';
                return (
                  <button
                    key={row.conv.id}
                    onClick={() => setSelected(row.conv.id)}
                    className={cn('block w-full px-4 py-3.5 text-left transition-colors', active?.conv.id === row.conv.id ? 'bg-primary/[0.06]' : 'hover:bg-muted/50')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-primary">{row.complaint.complaint_number}</span>
                      {row.unread > 0 && <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{row.unread}</span>}
                    </div>
                    <p className="mt-0.5 truncate text-sm font-semibold">{row.complaint.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Badge variant="outline" className="px-1.5 py-0 text-[9px]">{scopeLabel}</Badge>
                      {role === 'dealership_owner' ? customer?.full_name : vehicle?.registration_number}
                    </p>
                    {row.last && (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {row.last.sender_id === ctx.userId ? 'You: ' : ''}
                        {row.last.body || row.last.kind} · {timeAgo(row.last.created_at)}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* chat */}
        <div className="space-y-3">
          {activeComplaint ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-card px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{activeComplaint.title}</p>
                  <p className="text-xs text-muted-foreground">{activeComplaint.complaint_number} · {db.categories.find((k) => k.id === activeComplaint.category_id)?.name}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={activeComplaint.status} />
                  <Button size="sm" variant="outline" onClick={() => navigate(`/app/complaints/${activeComplaint.id}`)}>Open complaint</Button>
                </div>
              </div>
              <ChatPanel complaint={activeComplaint} />
            </>
          ) : (
            <EmptyState icon={<MessageSquare />} title="No conversation selected" description="Conversations appear when a complaint is acknowledged or escalated." />
          )}
        </div>
      </div>
    </div>
  );
}

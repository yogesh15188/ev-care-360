import * as React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { NotificationList } from '@/components/layout';
import { EmptyState, PageHeader } from '@/components/shared';
import { Button, Card, Skeleton } from '@/components/ui/primitives';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';

export default function NotificationsPage() {
  const { db, userId } = useSession();
  const markRead = useAppStore((s) => s.markNotificationRead);
  const markAll = useAppStore((s) => s.markAllNotificationsRead);
  const [tab, setTab] = React.useState<'all' | 'unread'>('all');

  const mine = db.notifications
    .filter((n) => n.user_id === userId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const unread = mine.filter((n) => !n.is_read);

  if (!userId) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Notification centre"
        title="Notifications"
        description="Complaint updates, SLA alerts, messages and decisions — delivered in-app and via Firebase Cloud Messaging."
        actions={
          <Button variant="outline" size="sm" onClick={markAll} disabled={unread.length === 0}>
            <CheckCheck /> Mark all as read
          </Button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Total notifications', value: mine.length },
          { label: 'Unread', value: unread.length },
          { label: 'Last 24 hours', value: mine.filter((n) => Date.now() - new Date(n.created_at).getTime() < 86400000).length },
        ].map((s) => (
          <Card key={s.label} className="flex items-center justify-between p-4">
            <span className="text-sm text-muted-foreground">{s.label}</span>
            <span className="font-display text-xl font-bold tabular-nums">{s.value}</span>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'unread')}>
          <div className="flex items-center justify-between gap-3 border-b border-border/70 p-4">
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="unread">Unread {unread.length > 0 && <span className="ml-1 rounded-full bg-primary/15 px-1.5 text-[10px] font-bold text-primary">{unread.length}</span>}</TabsTrigger>
            </TabsList>
            <Bell className="size-4 text-muted-foreground" />
          </div>
          <TabsContent value="all" className="mt-0">
            {mine.length === 0 ? (
              <EmptyState className="m-5 border-0" icon={<Bell />} title="No notifications yet" description="Updates about your complaints and messages will appear here." />
            ) : (
              <NotificationList notifications={mine} onRead={markRead} />
            )}
          </TabsContent>
          <TabsContent value="unread" className="mt-0">
            {unread.length === 0 ? (
              <EmptyState className="m-5 border-0" icon={<CheckCheck />} title="You're all caught up" description="No unread notifications right now." />
            ) : (
              <NotificationList notifications={unread} onRead={markRead} />
            )}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}

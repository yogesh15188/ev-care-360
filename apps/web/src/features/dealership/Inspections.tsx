import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarClock, CalendarPlus, CheckCircle2, Gauge, Play, Wrench } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { cn, timeAgo, toDateTimeInput } from '@/lib/utils';
import { Badge, Button, Card, Field, Input, Select, Textarea } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { EmptyState, PageHeader, PriorityBadge, StatusBadge } from '@/components/shared';

export default function DealershipInspections() {
  const { db, ctx } = useSession();
  const createInspection = useAppStore((s) => s.createInspection);
  const updateInspection = useAppStore((s) => s.updateInspection);
  const transitionComplaint = useAppStore((s) => s.transitionComplaint);
  const [scheduleFor, setScheduleFor] = React.useState<string | null>(null);
  const [findingFor, setFindingFor] = React.useState<string | null>(null);
  const [when, setWhen] = React.useState(toDateTimeInput(new Date(Date.now() + 86400000).toISOString()));
  const [tech, setTech] = React.useState('Suresh K.');
  const [notes, setNotes] = React.useState('');
  const [findings, setFindings] = React.useState('');
  const [recommendations, setRecommendations] = React.useState('');

  if (!ctx) return null;
  const branches = db.branches.filter((b) => b.dealership_id === ctx.dealershipId);
  const branchIds = new Set(branches.map((b) => b.id));
  const inspections = db.inspections
    .filter((i) => branchIds.has(i.branch_id))
    .sort((a, b) => new Date(a.scheduled_for).getTime() - new Date(b.scheduled_for).getTime());
  const scheduled = inspections.filter((i) => i.status === 'scheduled');
  const needsScheduling = db.complaints.filter(
    (c) => branchIds.has(c.current_branch_id ?? '') && ['acknowledged', 'reopened'].includes(c.status) && !inspections.some((i) => i.complaint_id === c.id && i.status === 'scheduled'),
  );

  const complaintOf = (id: string) => db.complaints.find((c) => c.id === id);

  const schedule = () => {
    const complaint = complaintOf(scheduleFor!);
    if (!complaint) return;
    const branch = branches.find((b) => b.id === complaint.current_branch_id) ?? branches[0];
    try {
      createInspection({ complaint_id: complaint.id, branch_id: branch.id, scheduled_for: new Date(when).toISOString(), technician_name: tech, notes: notes || undefined });
      if (['acknowledged', 'reopened'].includes(complaint.status)) {
        transitionComplaint(complaint.id, 'inspection_scheduled', `Inspection scheduled with ${tech}`);
      }
      toast.success('Inspection scheduled');
      setScheduleFor(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to schedule');
    }
  };

  const complete = () => {
    const inspection = inspections.find((i) => i.id === findingFor);
    if (!inspection) return;
    if (findings.trim().length < 10) return toast.error('Record the findings (at least 10 characters).');
    try {
      updateInspection(inspection.id, { status: 'completed', findings, recommendations: recommendations || undefined, started_at: inspection.started_at ?? new Date().toISOString(), completed_at: new Date().toISOString() });
      const complaint = complaintOf(inspection.complaint_id)!;
      if (['inspection_scheduled', 'acknowledged'].includes(complaint.status)) {
        transitionComplaint(complaint.id, 'under_inspection', 'Inspection in progress at the service centre.');
      }
      toast.success('Inspection completed');
      setFindingFor(null);
      setFindings('');
      setRecommendations('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to complete inspection');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Workshop operations"
        title="Inspections"
        description="Schedule vehicle inspections, assign technicians and record findings that feed diagnostics and manufacturer escalations."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Scheduled inspections', value: scheduled.length, icon: <CalendarClock /> },
          { label: 'Awaiting scheduling', value: needsScheduling.length, icon: <CalendarPlus /> },
          { label: 'Completed (all time)', value: inspections.filter((i) => i.status === 'completed').length, icon: <CheckCircle2 /> },
        ].map((s) => (
          <Card key={s.label} className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{s.value}</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary [&_svg]:size-5">{s.icon}</span>
          </Card>
        ))}
      </div>

      {needsScheduling.length > 0 && (
        <Card className="mb-5 overflow-hidden">
          <div className="border-b border-border/70 px-5 py-3.5">
            <p className="font-display text-sm font-semibold">Awaiting inspection scheduling</p>
            <p className="text-xs text-muted-foreground">Acknowledged complaints that need a slot booked.</p>
          </div>
          <ul className="divide-y divide-border/60">
            {needsScheduling.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-primary">{c.complaint_number}</span>
                    <PriorityBadge priority={c.priority} />
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-0.5 truncate text-sm">{c.title}</p>
                </div>
                <Button size="sm" onClick={() => { setScheduleFor(c.id); setWhen(toDateTimeInput(new Date(Date.now() + 86400000).toISOString())); setNotes(''); }}>
                  <CalendarPlus /> Schedule
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {inspections.length === 0 ? (
        <EmptyState icon={<Gauge />} title="No inspections yet" description="Schedule inspections from acknowledged complaints to start the diagnostic workflow." />
      ) : (
        <div className="space-y-3">
          {inspections.map((i) => {
            const c = complaintOf(i.complaint_id);
            return (
              <Card key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-primary">{c?.complaint_number}</span>
                    <Badge variant={i.status === 'completed' ? 'success' : i.status === 'in_progress' ? 'info' : i.status === 'missed' ? 'danger' : 'warning'} className="capitalize">{i.status}</Badge>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold">{c?.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {new Date(i.scheduled_for).toLocaleString('en-IN')} · {i.technician_name ?? 'Technician TBD'} · {db.branches.find((b) => b.id === i.branch_id)?.name}
                  </p>
                  {i.findings && <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">Findings: {i.findings}</p>}
                </div>
                <div className="flex gap-2">
                  {i.status === 'scheduled' && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => { updateInspection(i.id, { status: 'in_progress', started_at: new Date().toISOString() }); toast.success('Inspection started'); }}>
                        <Play /> Start
                      </Button>
                      <Button size="sm" onClick={() => setFindingFor(i.id)}><Wrench /> Record findings</Button>
                    </>
                  )}
                  {i.status === 'in_progress' && (
                    <Button size="sm" onClick={() => setFindingFor(i.id)}><CheckCircle2 /> Complete</Button>
                  )}
                  <Link to={`/app/complaints/${i.complaint_id}`} className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-xs font-semibold hover:border-primary/40">Open</Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* schedule dialog */}
      <Dialog open={scheduleFor !== null} onOpenChange={(o) => !o && setScheduleFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule inspection</DialogTitle>
            <DialogDescription>The customer is notified immediately with the slot details.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Technician" required>
                <Select value={tech} onChange={(e) => setTech(e.target.value)}>
                  <option>Suresh K.</option>
                  <option>Manikandan R.</option>
                  <option>Fakruddin A.</option>
                  <option>Deepa S.</option>
                </Select>
              </Field>
              <Field label="Date & time" required>
                <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </Field>
              <Field label="Note for customer" className="sm:col-span-2">
                <Textarea rows={2} placeholder="e.g. Please bring the RC and charging cable." value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleFor(null)}>Cancel</Button>
            <Button onClick={schedule}><CalendarPlus /> Schedule inspection</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* findings dialog */}
      <Dialog open={findingFor !== null} onOpenChange={(o) => !o && setFindingFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record inspection findings</DialogTitle>
            <DialogDescription>Findings feed the diagnostic report and any manufacturer escalation snapshot.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Findings" required>
              <Textarea rows={4} placeholder="What did the inspection reveal? Fault codes, measurements, observations…" value={findings} onChange={(e) => setFindings(e.target.value)} />
            </Field>
            <Field label="Recommendations">
              <Textarea rows={2} placeholder="Recommended repair action, parts or technical bulletin reference" value={recommendations} onChange={(e) => setRecommendations(e.target.value)} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFindingFor(null)}>Cancel</Button>
            <Button variant="success" onClick={complete}><CheckCircle2 /> Complete inspection</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function InspectionToneHelper({ className }: { className?: string }) {
  return <span className={cn('hidden', className)} />;
}

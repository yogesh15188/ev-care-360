import * as React from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, ArrowRight, BadgeCheck, CalendarPlus, Check, CheckCheck, CheckCircle2, ClipboardCheck, Clock, FileText, Image as ImageIcon,
  MessageSquare, Mic, ReceiptIndianRupee, RotateCcw, Send, ShieldAlert, ShieldCheck, Star, Stethoscope, ThumbsUp, Upload, X, XCircle, Package, Wrench,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { PRIORITY_META, PRIORITY_ORDER, STATUS_META, TRANSITIONS } from '@/lib/catalog';
import { cn, formatCurrency, timeAgo, toDateInput, toDateTimeInput } from '@/lib/utils';
import type { Complaint, ComplaintStatus, EstimateLineItem, Priority, RepairEstimate, SparePartRequest, WarrantyClaim } from '@/lib/types';
import { Badge, Button, Card, Field, Input, Label, Select, Separator, Spinner, Textarea } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Tabs, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { SectionHeading, Stars } from '@/components/shared';

const ACTION_LABELS: Partial<Record<ComplaintStatus, string>> = {
  submitted: 'Submit complaint',
  assigned_to_dealership: 'Assign to dealership',
  acknowledged: 'Acknowledge complaint',
  inspection_scheduled: 'Schedule inspection',
  under_inspection: 'Start inspection',
  in_progress: 'Start repair work',
  awaiting_customer_response: 'Request customer response',
  awaiting_spare_parts: 'Mark awaiting spare parts',
  awaiting_warranty_approval: 'Request warranty approval',
  escalated_to_manufacturer: 'Escalate to manufacturer',
  under_manufacturer_review: 'Start manufacturer review',
  manufacturer_approved: 'Approve request',
  returned_to_dealership: 'Return to dealership',
  repair_completed: 'Mark repair completed',
  resolved_by_dealership: 'Resolve complaint',
  resolved_by_manufacturer: 'Resolve as manufacturer',
  awaiting_customer_confirmation: 'Ask customer to verify',
  closed: 'Confirm resolution & close',
  reopened: 'Reopen complaint',
  cancelled: 'Cancel complaint',
};

const PRIMARY_TARGETS: ComplaintStatus[] = ['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'under_manufacturer_review', 'manufacturer_approved', 'closed'];

function allowedFor(c: Complaint, role: 'customer' | 'dealership_owner' | 'manufacturer_owner' | 'super_admin') {
  return TRANSITIONS.filter((r) => r.from === c.status && (r.roles.includes(role) || role === 'super_admin'));
}

export function ActionBar({ complaint }: { complaint: Complaint }) {
  const { db, ctx, role } = useSession();
  const transitionComplaint = useAppStore((s) => s.transitionComplaint);
  const [remarksOpen, setRemarksOpen] = React.useState<ComplaintStatus | null>(null);
  const [remarks, setRemarks] = React.useState('');
  const [dialog, setDialog] = React.useState<null | 'inspect' | 'escalate' | 'resolve' | 'estimate' | 'diagnostic' | 'claim' | 'parts' | 'reassign' | 'override'>(null);
  const [busy, setBusy] = React.useState(false);

  if (!ctx || !role) return null;
  if (complaint.customer_id !== ctx.userId && role === 'customer') return null;

  const targets = allowedFor(complaint, role);
  const meta = STATUS_META[complaint.status];
  const existingInspection = db.inspections.find((i) => i.complaint_id === complaint.id && i.status === 'scheduled');

  const doTransition = (to: ComplaintStatus, text: string, metaExtra?: Record<string, string>) => {
    try {
      transitionComplaint(complaint.id, to, text, metaExtra);
      toast.success(`Status updated: ${STATUS_META[to].label}`);
      setRemarksOpen(null);
      setRemarks('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed');
    }
  };

  const handleClick = (to: ComplaintStatus) => {
    if (meta.is_terminal && to === 'closed') return setRemarksOpen(to);
    if (to === 'closed') return setRemarksOpen(to);
    if (to === 'reopened') return setRemarksOpen(to);
    if (to === 'cancelled') return setRemarksOpen(to);
    // specialist flows
    if (to === 'escalated_to_manufacturer' && (role === 'dealership_owner' || role === 'super_admin')) return setDialog('escalate');
    if (to === 'inspection_scheduled' && (role === 'dealership_owner' || role === 'super_admin')) return setDialog('inspect');
    if (to === 'resolved_by_dealership' && (role === 'dealership_owner' || role === 'super_admin')) return setDialog('resolve');
    if (to === 'assigned_to_dealership' && role === 'super_admin') return setDialog('reassign');
    setRemarksOpen(to);
  };

  const sortedTargets = [...targets].sort((a, b) => {
    const ap = PRIMARY_TARGETS.includes(a.to) ? 0 : 1;
    const bp = PRIMARY_TARGETS.includes(b.to) ? 0 : 1;
    return ap - bp;
  });

  const openDialog = (name: 'estimate' | 'diagnostic' | 'claim' | 'parts' | 'reassign' | 'override') => setDialog(name);

  const isStaff = role !== 'customer';
  const showEstimate = isStaff && ['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'awaiting_customer_response', 'returned_to_dealership', 'reopened'].includes(complaint.status);
  const showDiagnostic = isStaff && ['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress'].includes(complaint.status);
  const showClaim = isStaff && complaint.status !== 'draft';
  const showParts = isStaff && ['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'awaiting_spare_parts', 'returned_to_dealership'].includes(complaint.status);

  return (
    <div className="space-y-2.5">
      {sortedTargets.length === 0 && (
        <p className="rounded-xl bg-muted/50 px-3.5 py-3 text-xs text-muted-foreground">
          {meta.is_terminal ? (complaint.status === 'closed' ? 'This complaint is closed. A customer can reopen it within the allowed window.' : 'This complaint is cancelled and cannot move forward.') : 'No actions are available for your role at this stage.'}
        </p>
      )}

      {sortedTargets.map((rule) => {
        const primary = PRIMARY_TARGETS.includes(rule.to);
        const destructive = rule.to === 'cancelled';
        const label = ACTION_LABELS[rule.to] ?? STATUS_META[rule.to].label;
        return (
          <Button
            key={rule.to}
            className="w-full justify-start"
            variant={destructive ? 'ghost' : primary ? 'default' : 'outline'}
            onClick={() => handleClick(rule.to)}
          >
            {rule.to === 'escalated_to_manufacturer' ? <ShieldAlert /> : rule.to === 'cancelled' ? <XCircle /> : rule.to === 'reopened' ? <RotateCcw /> : rule.to === 'closed' ? <CheckCheck /> : rule.to === 'resolved_by_dealership' || rule.to === 'resolved_by_manufacturer' ? <Wrench /> : rule.to === 'inspection_scheduled' ? <CalendarPlus /> : <ArrowRight />}
            <span className="flex-1 text-left">{label}</span>
            {rule.requires_remarks && <span className="text-[10px] font-normal opacity-70">remark</span>}
          </Button>
        );
      })}

      {isStaff && (showEstimate || showDiagnostic || showClaim || showParts) && (
        <>
          <Separator className="my-3" />
          <p className="eyebrow mb-2">Service tools</p>
          <div className="grid grid-cols-2 gap-2">
            {showDiagnostic && <Button size="sm" variant="outline" onClick={() => openDialog('diagnostic')}><Stethoscope /> Diagnostic report</Button>}
            {showEstimate && <Button size="sm" variant="outline" onClick={() => openDialog('estimate')}><ReceiptIndianRupee /> Repair estimate</Button>}
            {showClaim && <Button size="sm" variant="outline" onClick={() => openDialog('claim')}><ShieldCheck /> Warranty claim</Button>}
            {showParts && <Button size="sm" variant="outline" onClick={() => openDialog('parts')}><Package /> Spare part request</Button>}
          </div>
        </>
      )}

      {role === 'super_admin' && !meta.is_terminal && (
        <>
          <Separator className="my-3" />
          <p className="eyebrow mb-2">Super Admin overrides</p>
          <div className="grid gap-2">
            <Button size="sm" variant="outline" onClick={() => openDialog('reassign')}><ClipboardCheck /> Reassign branch</Button>
            <Button size="sm" variant="outline" onClick={() => openDialog('override')}><ShieldAlert /> Override status (audited)</Button>
          </div>
        </>
      )}

      {/* Generic transition / remarks dialog */}
      <Dialog open={remarksOpen !== null} onOpenChange={(o) => { if (!o) { setRemarksOpen(null); setRemarks(''); } }}>
        <DialogContent>
          {remarksOpen && (
            <>
              <DialogHeader>
                <DialogTitle>{ACTION_LABELS[remarksOpen] ?? STATUS_META[remarksOpen].label}</DialogTitle>
                <DialogDescription>
                  {remarksOpen === 'closed'
                    ? 'Confirming the resolution closes the complaint. The full history is retained.'
                    : remarksOpen === 'reopened'
                      ? 'Tell us what is still wrong. The service centre will pick the complaint up again.'
                      : remarksOpen === 'cancelled'
                        ? 'Cancelling stops all SLA clocks. This is recorded in the complaint history.'
                        : `Your remark is recorded in the complaint history with your role and timestamp.`}
                </DialogDescription>
              </DialogHeader>
              <DialogBody>
                {remarksOpen === 'closed' && (
                  <div className="flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3.5 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    <p className="text-muted-foreground">By confirming you agree the issue is resolved. You can still rate the service afterwards.</p>
                  </div>
                )}
                <Field label={remarksOpen === 'reopened' ? 'Reason for reopening' : remarksOpen === 'closed' ? 'Remarks (optional)' : 'Remarks'} required={remarksOpen === 'reopened' || remarksOpen === 'cancelled' || (TRANSITIONS.find((r) => r.from === complaint.status && r.to === remarksOpen)?.requires_remarks ?? false)}>
                  <Textarea
                    rows={4}
                    placeholder={remarksOpen === 'reopened' ? 'e.g. The warning came back after two days of driving.' : 'Add a clear remark for the record…'}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </Field>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => { setRemarksOpen(null); setRemarks(''); }}>Cancel</Button>
                <Button
                  variant={remarksOpen === 'cancelled' ? 'destructive' : remarksOpen === 'closed' ? 'success' : 'default'}
                  onClick={() => {
                    const rule = TRANSITIONS.find((r) => r.from === complaint.status && r.to === remarksOpen);
                    if ((rule?.requires_remarks || remarksOpen === 'reopened' || remarksOpen === 'cancelled') && !remarks.trim()) {
                      toast.error('A remark is required for this action.');
                      return;
                    }
                    doTransition(remarksOpen, remarks.trim());
                  }}
                >
                  {remarksOpen === 'closed' ? 'Confirm & close' : remarksOpen === 'reopened' ? 'Reopen complaint' : 'Confirm'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {dialog === 'inspect' && <InspectionDialog complaint={complaint} onClose={() => setDialog(null)} onDone={() => setDialog(null)} existingBranchId={complaint.current_branch_id ?? ''} />}
      {dialog === 'escalate' && <EscalateDialog complaint={complaint} onClose={() => setDialog(null)} />}
      {dialog === 'resolve' && <ResolveDialog complaint={complaint} onClose={() => setDialog(null)} />}
      {dialog === 'estimate' && <EstimateDialog complaint={complaint} onClose={() => setDialog(null)} />}
      {dialog === 'diagnostic' && <DiagnosticDialog complaint={complaint} onClose={() => setDialog(null)} />}
      {dialog === 'claim' && <ClaimDialog complaint={complaint} onClose={() => setDialog(null)} />}
      {dialog === 'parts' && <PartsDialog complaint={complaint} onClose={() => setDialog(null)} />}
      {dialog === 'reassign' && <ReassignDialog complaint={complaint} onClose={() => setDialog(null)} />}
      {dialog === 'override' && <OverrideDialog complaint={complaint} onClose={() => setDialog(null)} />}
      <span className="hidden">{busy}</span>
    </div>
  );
}

// ---------------------------------------------------------------- Dialogs
function InspectionDialog({ complaint, onClose, onDone, existingBranchId }: { complaint: Complaint; onClose: () => void; onDone: () => void; existingBranchId: string }) {
  const { db } = useSession();
  const createInspection = useAppStore((s) => s.createInspection);
  const transitionComplaint = useAppStore((s) => s.transitionComplaint);
  const branches = db.branches.filter((b) => b.dealership_id === complaint.current_dealership_id && b.is_service_centre);
  const [branchId, setBranchId] = React.useState(existingBranchId || branches[0]?.id || '');
  const [when, setWhen] = React.useState(toDateTimeInput(new Date(Date.now() + 86400000).toISOString()));
  const [tech, setTech] = React.useState('Suresh K.');
  const [notes, setNotes] = React.useState('Please bring the RC and charging cable.');

  const submit = () => {
    if (!when) return toast.error('Choose a date and time.');
    try {
      createInspection({ complaint_id: complaint.id, branch_id: branchId, scheduled_for: new Date(when).toISOString(), technician_name: tech, notes });
      if (complaint.status === 'acknowledged' || complaint.status === 'reopened') {
        transitionComplaint(complaint.id, 'inspection_scheduled', `Inspection scheduled with ${tech} on ${new Date(when).toLocaleString('en-IN')}`);
      }
      toast.success('Inspection scheduled and customer notified');
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to schedule inspection');
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule inspection</DialogTitle>
          <DialogDescription>The customer receives an appointment and push notification immediately.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Service branch" required>
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Technician">
              <Select value={tech} onChange={(e) => setTech(e.target.value)}>
                <option>Suresh K.</option>
                <option>Manikandan R.</option>
                <option>Fakruddin A.</option>
                <option>Deepa S.</option>
              </Select>
            </Field>
            <Field label="Date & time" required className="sm:col-span-2">
              <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </Field>
            <Field label="Note for the customer" className="sm:col-span-2">
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}><CalendarPlus /> Schedule inspection</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EscalateDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const { db } = useSession();
  const escalate = useAppStore((s) => s.escalateComplaint);
  const reports = db.diagnosticReports.filter((d) => d.complaint_id === complaint.id);
  const [reason, setReason] = React.useState('');
  const [assistance, setAssistance] = React.useState('');
  const [reportId, setReportId] = React.useState(reports[0]?.id ?? '');
  const [priority, setPriority] = React.useState<Priority>(complaint.priority);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Escalate to manufacturer</DialogTitle>
          <DialogDescription>The manufacturer receives the complete case: complaint, customer, vehicle, diagnostics, evidence and full status history.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Reason for escalation" required hint="Minimum 10 characters">
            <Textarea rows={3} placeholder="e.g. Confirmed battery module fault; replacement requires manufacturer authorisation under warranty." value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Field label="Requested assistance" required>
            <Textarea rows={2} placeholder="e.g. Warranty approval for battery module replacement and technical bulletin guidance" value={assistance} onChange={(e) => setAssistance(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Attach diagnostic report">
              <Select value={reportId} onChange={(e) => setReportId(e.target.value)} disabled={reports.length === 0}>
                <option value="">{reports.length === 0 ? 'No diagnostic reports yet' : 'Select report'}</option>
                {reports.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
              </Select>
            </Field>
          </div>
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/[0.05] p-3.5 text-xs text-muted-foreground">
            The dealership stays assigned and keeps tracking the complaint. A dealership ↔ manufacturer conversation is opened automatically so both teams can coordinate.
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              try {
                escalate(complaint.id, { reason, requested_assistance: assistance, diagnostic_report_id: reportId || undefined, priority });
                toast.success('Complaint escalated to the manufacturer');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to escalate');
              }
            }}
          >
            <ShieldAlert /> Escalate case
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResolveDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const submitResolution = useAppStore((s) => s.submitResolution);
  const [summary, setSummary] = React.useState('');
  const [work, setWork] = React.useState('');
  const [parts, setParts] = React.useState('');
  const [warranty, setWarranty] = React.useState(false);
  const [roadTest, setRoadTest] = React.useState(true);
  const [nextService, setNextService] = React.useState(toDateInput(new Date(Date.now() + 180 * 86400000).toISOString()));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Submit resolution report</DialogTitle>
          <DialogDescription>The customer is asked to confirm the fix or reopen the complaint. Nothing closes silently.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Resolution summary for the customer" required hint="Minimum 10 characters">
            <Textarea rows={3} placeholder="Explain what was wrong and how it was fixed, in plain language." value={summary} onChange={(e) => setSummary(e.target.value)} />
          </Field>
          <Field label="Work performed" required>
            <Textarea rows={2} placeholder="e.g. Replaced the faulty sensor, updated BMS firmware, completed 20 km road test." value={work} onChange={(e) => setWork(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Parts replaced">
              <Input placeholder="e.g. Battery module, seal kit" value={parts} onChange={(e) => setParts(e.target.value)} />
            </Field>
            <Field label="Next service due">
              <Input type="date" value={nextService} onChange={(e) => setNextService(e.target.value)} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-5 rounded-xl border border-border/70 p-3.5 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-primary" checked={warranty} onChange={(e) => setWarranty(e.target.checked)} /> Covered under warranty</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-primary" checked={roadTest} onChange={(e) => setRoadTest(e.target.checked)} /> Road test completed</label>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant="success"
            onClick={() => {
              try {
                submitResolution(complaint.id, { summary, work_performed: work, parts_replaced: parts, is_warranty: warranty, road_test_done: roadTest, next_service_due: nextService || undefined });
                toast.success('Resolution submitted — customer confirmation requested');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to submit resolution');
              }
            }}
          >
            <CheckCircle2 /> Submit resolution
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EstimateDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const createEstimate = useAppStore((s) => s.createEstimate);
  const transitionComplaint = useAppStore((s) => s.transitionComplaint);
  const { db } = useSession();
  const [items, setItems] = React.useState<EstimateLineItem[]>([{ description: 'Faulty component', type: 'part', quantity: 1, unit_price: 12500 }]);
  const [warranty, setWarranty] = React.useState(false);
  const totals = {
    parts: items.filter((i) => i.type === 'part').reduce((a, i) => a + i.quantity * i.unit_price, 0),
    labour: items.filter((i) => i.type !== 'part').reduce((a, i) => a + i.quantity * i.unit_price, 0),
  };
  const tax = Math.round((totals.parts + totals.labour) * 0.18);

  const update = (idx: number, patch: Partial<EstimateLineItem>) => setItems((list) => list.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Generate repair estimate</DialogTitle>
          <DialogDescription>The customer approves or rejects the estimate in the app. Tax is calculated at 18%.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-2.5">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 rounded-xl border border-border/70 p-2.5">
                <Input className="col-span-12 h-9 sm:col-span-5" placeholder="Description" value={it.description} onChange={(e) => update(idx, { description: e.target.value })} />
                <Select className="col-span-5 h-9 sm:col-span-2" value={it.type} onChange={(e) => update(idx, { type: e.target.value as EstimateLineItem['type'] })}>
                  <option value="part">Part</option>
                  <option value="labour">Labour</option>
                  <option value="other">Other</option>
                </Select>
                <Input className="col-span-3 h-9 sm:col-span-1" type="number" min={1} value={it.quantity} onChange={(e) => update(idx, { quantity: Math.max(1, Number(e.target.value)) })} />
                <Input className="col-span-4 h-9 sm:col-span-2" type="number" min={0} value={it.unit_price} onChange={(e) => update(idx, { unit_price: Math.max(0, Number(e.target.value)) })} />
                <Button size="icon-sm" variant="ghost" className="col-span-12 justify-self-end text-muted-foreground hover:text-destructive sm:col-span-2 sm:justify-self-auto" onClick={() => setItems((l) => l.filter((_, i) => i !== idx))} disabled={items.length === 1}><X /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => setItems((l) => [...l, { description: '', type: 'labour', quantity: 1, unit_price: 1500 }])}><Wrench /> Add line item</Button>
          </div>
          <div className="rounded-xl bg-muted/40 p-4 text-sm">
            <div className="flex justify-between py-0.5"><span className="text-muted-foreground">Parts</span><span className="tabular-nums">{formatCurrency(totals.parts)}</span></div>
            <div className="flex justify-between py-0.5"><span className="text-muted-foreground">Labour & other</span><span className="tabular-nums">{formatCurrency(totals.labour)}</span></div>
            <div className="flex justify-between py-0.5"><span className="text-muted-foreground">GST (18%)</span><span className="tabular-nums">{formatCurrency(tax)}</span></div>
            <Separator className="my-2" />
            <div className="flex justify-between font-display text-base font-bold"><span>Total</span><span className="tabular-nums">{formatCurrency(totals.parts + totals.labour + tax)}</span></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={warranty} onChange={(e) => setWarranty(e.target.checked)} /> Entire estimate covered under warranty (customer pays ₹0)</label>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              try {
                const clean = items.filter((i) => i.description.trim() && i.unit_price >= 0);
                if (clean.length === 0) throw new Error('Add at least one line item with a description.');
                createEstimate({ complaint_id: complaint.id, line_items: clean, is_warranty_covered: warranty });
                if (['acknowledged', 'inspection_scheduled', 'under_inspection', 'in_progress', 'returned_to_dealership'].includes(complaint.status)) {
                  transitionComplaint(complaint.id, 'awaiting_customer_response', `Repair estimate shared for approval (${formatCurrency(totals.parts + totals.labour + tax)}).`);
                }
                toast.success('Estimate shared with the customer');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to create estimate');
              }
            }}
          >
            <ReceiptIndianRupee /> Send estimate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DiagnosticDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const createDiagnosticReport = useAppStore((s) => s.createDiagnosticReport);
  const [title, setTitle] = React.useState(`Diagnostic report — ${complaint.complaint_number}`);
  const [summary, setSummary] = React.useState('');
  const [findings, setFindings] = React.useState('Fault code confirmed on scan\nBattery insulation test within limits\nSoftware version check completed');

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload diagnostic report</DialogTitle>
          <DialogDescription>Attached to the complaint and included in any manufacturer escalation snapshot.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Title" required><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Summary" required><Textarea rows={2} placeholder="One or two lines summarising the diagnosis" value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
          <Field label="Findings" hint="One finding per line">
            <Textarea rows={4} value={findings} onChange={(e) => setFindings(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              try {
                createDiagnosticReport({ complaint_id: complaint.id, title, summary, findings: findings.split('\n').map((f) => f.trim()).filter(Boolean) });
                toast.success('Diagnostic report attached');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to save report');
              }
            }}
          >
            <Upload /> Attach report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClaimDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const createWarrantyClaim = useAppStore((s) => s.createWarrantyClaim);
  const [type, setType] = React.useState<WarrantyClaim['claim_type']>('battery_replacement');
  const [description, setDescription] = React.useState('');
  const [amount, setAmount] = React.useState('325000');

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Raise warranty claim</DialogTitle>
          <DialogDescription>The manufacturer approves or rejects with a mandatory reason. Human review is always required.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Claim type" required>
              <Select value={type} onChange={(e) => setType(e.target.value as WarrantyClaim['claim_type'])}>
                <option value="battery_replacement">Battery replacement</option>
                <option value="motor_replacement">Motor replacement</option>
                <option value="component_replacement">Component replacement</option>
                <option value="repair">Repair</option>
                <option value="labour">Labour</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Estimated amount (₹)">
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
          </div>
          <Field label="Technical justification" required>
            <Textarea rows={3} placeholder="Describe the confirmed fault and why it is covered under warranty." value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              try {
                if (description.trim().length < 10) throw new Error('Provide a technical justification (at least 10 characters).');
                createWarrantyClaim({ complaint_id: complaint.id, claim_type: type, description: description.trim(), requested_amount: Number(amount) || undefined });
                toast.success('Warranty claim raised for manufacturer review');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to raise claim');
              }
            }}
          >
            <ShieldCheck /> Raise claim
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PartsDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const createSparePartRequest = useAppStore((s) => s.createSparePartRequest);
  const transitionComplaint = useAppStore((s) => s.transitionComplaint);
  const [partName, setPartName] = React.useState('');
  const [partNumber, setPartNumber] = React.useState('');
  const [qty, setQty] = React.useState('1');
  const [cost, setCost] = React.useState('');
  const [requiredBy, setRequiredBy] = React.useState(toDateInput(new Date(Date.now() + 3 * 86400000).toISOString()));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request spare part</DialogTitle>
          <DialogDescription>The manufacturer is notified and can approve, reject or dispatch the part.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Part name" required><Input placeholder="e.g. Charging port assembly" value={partName} onChange={(e) => setPartName(e.target.value)} /></Field>
            <Field label="Part number"><Input placeholder="e.g. TAT-EV-CP-8821" value={partNumber} onChange={(e) => setPartNumber(e.target.value)} /></Field>
            <Field label="Quantity" required><Input type="number" min={1} max={100} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
            <Field label="Estimated cost (₹)"><Input type="number" value={cost} onChange={(e) => setCost(e.target.value)} /></Field>
            <Field label="Required by" className="sm:col-span-2"><Input type="date" value={requiredBy} onChange={(e) => setRequiredBy(e.target.value)} /></Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              try {
                if (!partName.trim()) throw new Error('Part name is required.');
                createSparePartRequest({ complaint_id: complaint.id, part_name: partName.trim(), part_number: partNumber || undefined, quantity: Number(qty) || 1, estimated_cost: cost ? Number(cost) : undefined, required_by: requiredBy || undefined });
                if (['in_progress', 'under_inspection', 'acknowledged'].includes(complaint.status)) {
                  transitionComplaint(complaint.id, 'awaiting_spare_parts', `Spare part requested: ${partName}${partNumber ? ` (${partNumber})` : ''}`);
                }
                toast.success('Spare part request sent to the manufacturer');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to request part');
              }
            }}
          >
            <Package /> Request part
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReassignDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const { db } = useSession();
  const reassign = useAppStore((s) => s.adminReassignComplaint);
  const branches = db.branches.filter((b) => b.is_service_centre && b.status === 'active' && db.dealerships.find((d) => d.id === b.dealership_id)?.manufacturer_id === complaint.manufacturer_id);
  const [branchId, setBranchId] = React.useState(complaint.current_branch_id ?? branches[0]?.id ?? '');
  const [reason, setReason] = React.useState('');

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reassign complaint</DialogTitle>
          <DialogDescription>Reassignment requires a mandatory audit reason and is recorded permanently.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="New service branch" required>
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name} — {db.dealerships.find((d) => d.id === b.dealership_id)?.name}</option>)}
            </Select>
          </Field>
          <Field label="Audit reason" required hint="Minimum 5 characters — visible to the dealership and stored in audit_logs">
            <Textarea rows={3} placeholder="e.g. Original branch at capacity; customer proximity to Coimbatore branch." value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              try {
                reassign(complaint.id, branchId, reason);
                toast.success('Complaint reassigned and audited');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to reassign');
              }
            }}
          >
            Reassign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OverrideDialog({ complaint, onClose }: { complaint: Complaint; onClose: () => void }) {
  const transitionComplaint = useAppStore((s) => s.transitionComplaint);
  const options = TRANSITIONS.filter((r) => r.from === complaint.status);
  const [to, setTo] = React.useState<ComplaintStatus | ''>('');
  const [reason, setReason] = React.useState('');

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Override complaint status</DialogTitle>
          <DialogDescription>Super Admin override bypasses role restrictions but never bypasses the transition table, remarks or audit history.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="New status" required>
            <Select value={to} onChange={(e) => setTo(e.target.value as ComplaintStatus)}>
              <option value="">Select target status</option>
              {options.map((r) => <option key={r.to} value={r.to}>{STATUS_META[r.to].label}</option>)}
            </Select>
          </Field>
          <Field label="Mandatory audit reason" required>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this override is necessary." />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (!to) return toast.error('Select a target status.');
              try {
                transitionComplaint(complaint.id, to, reason);
                toast.success('Override applied and audited');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Override failed');
              }
            }}
          >
            Apply override
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Decision panels
export function EstimateCards({ complaint }: { complaint: Complaint }) {
  const { db, role, ctx } = useSession();
  const decideEstimate = useAppStore((s) => s.decideEstimate);
  const list = db.estimates.filter((e) => e.complaint_id === complaint.id).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const [rejectId, setRejectId] = React.useState<string | null>(null);
  const [remarks, setRemarks] = React.useState('');
  const isCustomer = role === 'customer' && ctx?.userId === complaint.customer_id;

  if (list.length === 0) return <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No repair estimates yet.</p>;

  return (
    <div className="space-y-3">
      {list.map((est: RepairEstimate) => (
        <div key={est.id} className="rounded-2xl border border-border/70 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] font-bold text-primary">{est.estimate_number}</p>
              <p className="mt-0.5 text-sm font-semibold">{est.is_warranty_covered ? 'Warranty covered estimate' : 'Repair estimate'}</p>
              <p className="text-xs text-muted-foreground">{new Date(est.created_at).toLocaleString('en-IN')}{est.valid_until ? ` · valid till ${new Date(est.valid_until).toLocaleDateString('en-IN')}` : ''}</p>
            </div>
            <Badge variant={est.status === 'approved' ? 'success' : est.status === 'rejected' ? 'danger' : est.status === 'submitted' ? 'warning' : 'slate'} className="capitalize">{est.status}</Badge>
          </div>
          <ul className="mt-3 divide-y divide-border/60 rounded-xl bg-muted/30 px-3 text-sm">
            {est.line_items.map((li, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{li.description} <span className="text-xs text-muted-foreground">× {li.quantity} · {li.type}</span></span>
                <span className="shrink-0 tabular-nums">{formatCurrency(li.quantity * li.unit_price)}</span>
              </li>
            ))}
            <li className="flex justify-between py-2 text-xs text-muted-foreground"><span>Parts {formatCurrency(est.parts_amount)} · Labour {formatCurrency(est.labour_amount)} · GST {formatCurrency(est.tax_amount)}</span></li>
            <li className="flex justify-between py-2 font-display text-base font-bold"><span>Total</span><span className="tabular-nums">{est.is_warranty_covered ? '₹0 (warranty)' : formatCurrency(est.total_amount)}</span></li>
          </ul>
          {est.customer_remarks && <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-xs"><span className="font-semibold">Customer remark:</span> {est.customer_remarks}</p>}
          {isCustomer && est.status === 'submitted' && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="success" onClick={() => { try { decideEstimate(est.id, 'approved'); toast.success('Estimate approved — repair will proceed'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed'); } }}>
                <ThumbsUp /> Approve estimate
              </Button>
              <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive/10" onClick={() => { setRejectId(est.id); setRemarks(''); }}>
                <XCircle /> Reject
              </Button>
            </div>
          )}
        </div>
      ))}
      <Dialog open={rejectId !== null} onOpenChange={(o) => !o && setRejectId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject estimate</DialogTitle>
            <DialogDescription>Tell the service centre why, so they can revise the estimate.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Reason for rejection" required>
              <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. The labour charge seems too high; please share a breakdown." />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectId(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                try {
                  decideEstimate(rejectId!, 'rejected', remarks);
                  toast.success('Estimate rejected — the service centre has been notified');
                  setRejectId(null);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Failed');
                }
              }}
            >
              Reject estimate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function WarrantyClaimsPanel({ complaint }: { complaint: Complaint }) {
  const { db, role } = useSession();
  const decide = useAppStore((s) => s.decideWarrantyClaim);
  const claims = db.warrantyClaims.filter((c) => c.complaint_id === complaint.id).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [decision, setDecision] = React.useState<'approved' | 'rejected' | 'info_requested'>('approved');
  const [reason, setReason] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const canDecide = role === 'manufacturer_owner' || role === 'super_admin';
  const claim = claims.find((c) => c.id === openId);

  if (claims.length === 0) return <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No warranty claims raised for this complaint.</p>;

  return (
    <div className="space-y-3">
      {claims.map((c) => (
        <div key={c.id} className="rounded-2xl border border-border/70 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] font-bold text-primary">{c.claim_number}</p>
              <p className="mt-0.5 text-sm font-semibold capitalize">{c.claim_type.replace(/_/g, ' ')}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{c.description}</p>
            </div>
            <Badge variant={c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'danger' : c.status === 'pending' ? 'warning' : 'info'} className="capitalize">{c.status.replace('_', ' ')}</Badge>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <span>Requested: <span className="font-semibold text-foreground">{c.requested_amount ? formatCurrency(c.requested_amount) : '—'}</span></span>
            {c.approved_amount != null && <span>Approved: <span className="font-semibold text-emerald-600">{formatCurrency(c.approved_amount)}</span></span>}
            <span>Raised {timeAgo(c.created_at)}</span>
          </div>
          {c.decision_reason && <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-xs"><span className="font-semibold">Manufacturer decision:</span> {c.decision_reason}</p>}
          {canDecide && ['pending', 'info_requested'].includes(c.status) && (
            <Button size="sm" className="mt-3" onClick={() => { setOpenId(c.id); setDecision('approved'); setReason(''); setAmount(String(c.requested_amount ?? '')); }}>
              <ShieldCheck /> Review & decide
            </Button>
          )}
        </div>
      ))}
      <Dialog open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent>
          {claim && (
            <>
              <DialogHeader>
                <DialogTitle>Warranty decision — {claim.claim_number}</DialogTitle>
                <DialogDescription>A reason is mandatory for every decision. Decisions are recorded with your name and timestamp.</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <div className="grid grid-cols-3 gap-2">
                  {(['approved', 'rejected', 'info_requested'] as const).map((d) => (
                    <button key={d} onClick={() => setDecision(d)} className={cn('rounded-xl border p-3 text-center text-xs font-semibold capitalize transition-all', decision === d ? 'border-primary bg-primary/[0.06] text-primary ring-2 ring-primary/15' : 'border-border/70 text-muted-foreground hover:bg-muted/50')}>
                      {d === 'info_requested' ? 'Request info' : d}
                    </button>
                  ))}
                </div>
                {decision === 'approved' && (
                  <Field label="Approved amount (₹)">
                    <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </Field>
                )}
                <Field label={decision === 'rejected' ? 'Rejection reason (mandatory)' : decision === 'approved' ? 'Approval note (mandatory)' : 'Information requested'} required>
                  <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={decision === 'rejected' ? 'e.g. External impact damage observed; not covered under warranty.' : 'e.g. Battery module degradation confirmed under warranty. Replacement authorised.'} />
                </Field>
                <p className="text-[11px] text-muted-foreground">Human review is mandatory for warranty decisions — AI never approves or rejects claims.</p>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpenId(null)}>Cancel</Button>
                <Button
                  variant={decision === 'rejected' ? 'destructive' : 'success'}
                  onClick={() => {
                    try {
                      decide(claim.id, decision, reason, amount ? Number(amount) : undefined);
                      toast.success(`Warranty claim ${decision.replace('_', ' ')}`);
                      setOpenId(null);
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : 'Unable to record decision');
                    }
                  }}
                >
                  Record decision
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function SparePartsPanel({ complaint }: { complaint: Complaint }) {
  const { db, role } = useSession();
  const decide = useAppStore((s) => s.decideSparePart);
  const requests = db.sparePartRequests.filter((r) => r.complaint_id === complaint.id).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [decision, setDecision] = React.useState<SparePartRequest['status']>('approved');
  const [reason, setReason] = React.useState('');
  const [eta, setEta] = React.useState(toDateInput(new Date(Date.now() + 4 * 86400000).toISOString()));
  const canDecide = role === 'manufacturer_owner' || role === 'super_admin';
  const req = requests.find((r) => r.id === openId);

  if (requests.length === 0) return <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No spare part requests for this complaint.</p>;

  return (
    <div className="space-y-3">
      {requests.map((r) => (
        <div key={r.id} className="rounded-2xl border border-border/70 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] font-bold text-primary">{r.request_number}</p>
              <p className="mt-0.5 text-sm font-semibold">{r.part_name} <span className="font-normal text-muted-foreground">× {r.quantity}</span></p>
              <p className="text-xs text-muted-foreground">{r.part_number ? `Part ${r.part_number} · ` : ''}{r.estimated_cost ? formatCurrency(r.estimated_cost) : 'Cost TBD'}{r.expected_delivery_date ? ` · ETA ${new Date(r.expected_delivery_date).toLocaleDateString('en-IN')}` : ''}</p>
            </div>
            <Badge variant={['approved', 'dispatched', 'delivered'].includes(r.status) ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'} className="capitalize">{r.status}</Badge>
          </div>
          {r.rejection_reason && <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">{r.rejection_reason}</p>}
          {canDecide && !['rejected', 'cancelled', 'delivered'].includes(r.status) && (
            <Button size="sm" variant="outline" className="mt-3" onClick={() => { setOpenId(r.id); setDecision(r.status === 'requested' ? 'approved' : r.status === 'approved' ? 'dispatched' : 'delivered'); setReason(''); }}>
              Update request
            </Button>
          )}
        </div>
      ))}
      <Dialog open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent>
          {req && (
            <>
              <DialogHeader>
                <DialogTitle>Spare part — {req.request_number}</DialogTitle>
                <DialogDescription>{req.part_name} × {req.quantity}</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <div className="grid grid-cols-2 gap-2">
                  {(['approved', 'rejected', 'ordered', 'dispatched', 'delivered'] as const).map((d) => (
                    <button key={d} onClick={() => setDecision(d)} className={cn('rounded-xl border px-3 py-2.5 text-xs font-semibold capitalize transition-all', decision === d ? 'border-primary bg-primary/[0.06] text-primary ring-2 ring-primary/15' : 'border-border/70 text-muted-foreground hover:bg-muted/50')}>
                      {d}
                    </button>
                  ))}
                </div>
                <Field label="Expected delivery date"><Input type="date" value={eta} onChange={(e) => setEta(e.target.value)} /></Field>
                <Field label={decision === 'rejected' ? 'Rejection reason (mandatory)' : 'Note to dealership'}>
                  <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                </Field>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpenId(null)}>Cancel</Button>
                <Button
                  variant={decision === 'rejected' ? 'destructive' : 'default'}
                  onClick={() => {
                    try {
                      decide(req.id, decision, reason, eta || undefined);
                      toast.success(`Spare part request updated: ${decision}`);
                      setOpenId(null);
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : 'Unable to update');
                    }
                  }}
                >
                  Save decision
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function InternalNotesPanel({ complaint }: { complaint: Complaint }) {
  const { db, role, ctx } = useSession();
  const addInternalNote = useAppStore((s) => s.addInternalNote);
  const [body, setBody] = React.useState('');
  if (role === 'customer' || !ctx) return null;
  const notes = db.internalNotes.filter((n) => n.complaint_id === complaint.id).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
        Internal staff notes are private — customers never see them, and they are excluded from customer-facing exports.
      </div>
      <div className="flex gap-2">
        <Textarea rows={2} placeholder="Add a private note for your team…" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[60px]" />
        <Button
          className="shrink-0"
          onClick={() => {
            try {
              addInternalNote(complaint.id, body);
              setBody('');
              toast.success('Internal note added');
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Unable to add note');
            }
          }}
          disabled={!body.trim()}
        >
          <Send /> Post
        </Button>
      </div>
      {notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No internal notes yet.</p>
      ) : (
        <ul className="space-y-2.5">
          {notes.map((n) => (
            <li key={n.id} className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold">{db.profiles.find((p) => p.id === n.author_id)?.full_name ?? 'Staff'} <span className="font-normal capitalize text-muted-foreground">· {n.org_type}</span></span>
                <span className="text-muted-foreground">{timeAgo(n.created_at)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FeedbackPanel({ complaint }: { complaint: Complaint }) {
  const { db, role, ctx } = useSession();
  const submitFeedback = useAppStore((s) => s.submitFeedback);
  const existing = db.feedback.find((f) => f.complaint_id === complaint.id);
  const [rating, setRating] = React.useState(existing?.rating ?? 0);
  const [comments, setComments] = React.useState(existing?.comments ?? '');
  const canRate = role === 'customer' && ctx?.userId === complaint.customer_id && ['resolved_by_dealership', 'resolved_by_manufacturer', 'awaiting_customer_confirmation', 'closed'].includes(complaint.status);

  if (existing && !canRate) {
    return (
      <div className="rounded-2xl border border-border/70 p-4">
        <div className="flex items-center justify-between"><p className="text-sm font-semibold">Customer feedback</p><Stars rating={existing.rating} /></div>
        {existing.comments && <p className="mt-2 text-sm italic text-muted-foreground">“{existing.comments}”</p>}
      </div>
    );
  }
  if (!canRate) return null;

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/[0.03] p-4">
      <p className="text-sm font-semibold">Rate the service you received</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Your feedback helps the dealership and manufacturer improve.</p>
      <div className="mt-3 flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setRating(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} className="rounded-md p-0.5 transition-transform hover:scale-110">
            <Star className={cn('size-7', n <= rating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} />
          </button>
        ))}
        <span className="ml-2 text-xs text-muted-foreground">{rating > 0 ? `${rating} / 5` : 'Tap to rate'}</span>
      </div>
      <Textarea className="mt-3 min-h-[70px]" rows={2} placeholder="Any comments about the repair or service? (optional)" value={comments} onChange={(e) => setComments(e.target.value)} />
      <Button
        className="mt-3"
        size="sm"
        disabled={rating === 0}
        onClick={() => {
          try {
            submitFeedback(complaint.id, rating, comments);
            toast.success('Thank you for your feedback');
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Unable to save feedback');
          }
        }}
      >
        <Star /> Submit feedback
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------- Chat
export function ChatPanel({ complaint }: { complaint: Complaint }) {
  const { db, ctx, role } = useSession();
  const sendMessage = useAppStore((s) => s.sendMessage);
  const markConversationRead = useAppStore((s) => s.markConversationRead);
  const markReadRef = React.useRef(markConversationRead);
  markReadRef.current = markConversationRead;

  const scopes = React.useMemo(() => {
    if (role === 'customer') return ['customer_dealership', 'customer_manufacturer'] as const;
    if (role === 'dealership_owner') return ['customer_dealership', 'dealership_manufacturer'] as const;
    if (role === 'manufacturer_owner') return ['dealership_manufacturer', 'customer_manufacturer'] as const;
    return ['customer_dealership', 'dealership_manufacturer', 'customer_manufacturer'] as const;
  }, [role]);

  const available = scopes.filter((s) => db.conversations.some((c) => c.complaint_id === complaint.id && c.scope === s));
  const [active, setActive] = React.useState<string>(available[0] ?? scopes[0]);
  const [text, setText] = React.useState('');
  const [uploading, setUploading] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement>(null);

  const conv = db.conversations.find((c) => c.complaint_id === complaint.id && c.scope === active);
  const messages = conv ? db.messages.filter((m) => m.conversation_id === conv.id).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) : [];

  React.useEffect(() => {
    if (conv) markReadRef.current(conv.id);
  }, [conv?.id, messages.length]);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, active]);

  if (!ctx || !role) return null;

  const scopeLabel: Record<string, string> = {
    customer_dealership: 'Customer ↔ Dealership',
    dealership_manufacturer: 'Dealership ↔ Manufacturer',
    customer_manufacturer: 'Customer ↔ Manufacturer',
  };

  const send = (body: string, kind: 'text' | 'image' | 'document' = 'text') => {
    if (!body.trim()) return;
    try {
      sendMessage(complaint.id, active as 'customer_dealership', body, kind);
      setText('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to send message');
    }
  };

  return (
    <div className="flex h-[520px] flex-col overflow-hidden rounded-2xl border border-border/70">
      <div className="flex flex-wrap gap-1.5 border-b border-border/70 bg-muted/30 p-2.5">
        {scopes.map((s) => {
          const exists = db.conversations.some((c) => c.complaint_id === complaint.id && c.scope === s);
          return (
            <button
              key={s}
              onClick={() => setActive(s)}
              className={cn('rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors', active === s ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground', !exists && 'opacity-60')}
            >
              {scopeLabel[s]}
            </button>
          );
        })}
      </div>

      <div className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-muted/20 p-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <MessageSquare className="size-6 opacity-50" />
            <p>No messages in {scopeLabel[active]} yet.</p>
            <p className="text-xs">Start the conversation — messages are delivered in real time.</p>
          </div>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === ctx.userId;
          const sender = db.profiles.find((p) => p.id === m.sender_id);
          if (m.kind === 'system') {
            return (
              <div key={m.id} className="mx-auto max-w-[90%] rounded-full bg-muted px-3.5 py-1.5 text-center text-[11px] text-muted-foreground">
                {m.body} · {timeAgo(m.created_at)}
              </div>
            );
          }
          const readByOther = m.read_by.some((id) => id !== ctx.userId);
          return (
            <div key={m.id} className={cn('flex gap-2.5', mine && 'flex-row-reverse')}>
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold', mine ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground shadow-sm ring-1 ring-border')}>
                {(sender?.full_name ?? 'EV').split(' ').map((x) => x[0]).join('').slice(0, 2)}
              </span>
              <div className={cn('max-w-[78%]', mine && 'items-end text-right')}>
                <div className={cn('rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm', mine ? 'rounded-tr-sm bg-primary text-primary-foreground' : 'rounded-tl-sm border border-border/70 bg-card text-foreground')}>
                  {m.kind === 'image' && m.attachments?.[0]?.preview_url ? (
                    <img src={m.attachments[0].preview_url} alt="Shared attachment" className="mb-1.5 max-h-48 rounded-lg" />
                  ) : null}
                  {m.kind !== 'text' && (
                    <p className={cn('mb-1 flex items-center gap-1.5 text-[11px] font-semibold', mine ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                      {m.kind === 'image' ? <ImageIcon className="size-3.5" /> : m.kind === 'audio' ? <Mic className="size-3.5" /> : <FileText className="size-3.5" />}
                      {m.attachments?.[0]?.name ?? m.kind}
                    </p>
                  )}
                  {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                </div>
                <div className={cn('mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground', mine && 'justify-end')}>
                  <span>{mine ? 'You' : sender?.full_name ?? 'Staff'} · {new Date(m.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                  {mine && (readByOther ? <span className="inline-flex items-center gap-0.5 text-primary"><CheckCheck className="size-3" /> Read</span> : <span className="inline-flex items-center gap-0.5"><Check className="size-3" /> Sent</span>)}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="border-t border-border/70 bg-card p-3">
        <div className="flex items-center gap-2">
          <label className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary" title="Share an image">
            {uploading ? <Spinner /> : <ImageIcon className="size-4" />}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 10 * 1024 * 1024) { toast.error('Image must be under 10 MB'); return; }
                setUploading(true);
                const reader = new FileReader();
                reader.onload = () => {
                  try {
                    sendMessage(complaint.id, active as 'customer_dealership', `Shared an image: ${file.name}`, 'image', [{ name: file.name, kind: 'image', preview_url: String(reader.result) }]);
                    setUploading(false);
                  } catch (err) {
                    setUploading(false);
                    toast.error(err instanceof Error ? err.message : 'Upload failed');
                  }
                };
                reader.readAsDataURL(file);
                e.target.value = '';
              }}
            />
          </label>
          <Input
            className="flex-1"
            placeholder={`Message in ${scopeLabel[active]}…`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }}
          />
          <Button size="icon" onClick={() => send(text)} disabled={!text.trim()} aria-label="Send message"><Send /></Button>
        </div>
      </div>
    </div>
  );
}

export function useActionHints(complaint: Complaint) {
  const { db } = useSession();
  const pendingInspection = db.inspections.find((i) => i.complaint_id === complaint.id && i.status === 'scheduled');
  return { pendingInspection };
}

export function WarningBadge() {
  return <AlertTriangle className="hidden" />;
}

export function PriorityBadgeHidden() {
  return <BadgeCheck className="hidden" />;
}

export function ClockIconHidden() {
  return <Clock className="hidden" />;
}

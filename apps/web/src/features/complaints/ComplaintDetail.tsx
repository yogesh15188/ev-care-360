import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft, CheckCheck, ClipboardList, Download, Eye, FileText, Gauge,
  Image as ImageIcon, MapPin, Mic, ShieldAlert, Store, User, Video, Wrench, Clock, FileCheck2, Upload, Phone, MessageSquare, Loader2 as SpinnerIcon,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSession, slaInfo, branchName } from '@/lib/selectors';
import { PRIORITY_META, STATUS_META, HAPPY_PATH } from '@/lib/catalog';
import { cn, formatCurrency, formatNumber, formatRegistration, maskEmail, maskPhone, maskVin, timeAgo } from '@/lib/utils';
import { exportPdf } from '@/lib/export';
import type { Complaint } from '@/lib/types';
import { Badge, Button, Card, Separator, Spinner } from '@/components/ui/primitives';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { EmptyState, KeyValue, PriorityBadge, SlaChip, Stars, StatusBadge, StatusPill, useNow } from '@/components/shared';
import { ActionBar, ChatPanel, EstimateCards, FeedbackPanel, InternalNotesPanel, SparePartsPanel, WarrantyClaimsPanel } from './ComplaintActions';

export default function ComplaintDetail() {
  const { complaintId } = useParams();
  const { db, ctx, role } = useSession();
  const now = useNow(30000);
  const complaint = db.complaints.find((c) => c.id === complaintId);
  const [showContact, setShowContact] = React.useState(false);
  const [tab, setTab] = React.useState('timeline');
  const addAttachment = useAppStore((s) => s.addAttachment);
  const [uploading, setUploading] = React.useState(false);

  if (!ctx || !role) return null;
  if (!complaint) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<ClipboardList />}
          title="Complaint not found"
          description="This complaint may have been removed, or you may not have access to it."
          action={<Button asChild><Link to="/app">Back to dashboard</Link></Button>}
        />
      </div>
    );
  }

  const vehicle = db.vehicles.find((v) => v.id === complaint.vehicle_id);
  const model = db.models.find((m) => m.id === vehicle?.model_id);
  const variant = db.variants.find((v) => v.id === vehicle?.variant_id);
  const category = db.categories.find((k) => k.id === complaint.category_id);
  const customer = db.profiles.find((p) => p.id === complaint.customer_id);
  const dealer = db.dealerships.find((d) => d.id === complaint.current_dealership_id);
  const branch = db.branches.find((b) => b.id === complaint.current_branch_id);
  const history = db.history.filter((h) => h.complaint_id === complaint.id).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const attachments = db.attachments.filter((a) => a.complaint_id === complaint.id && !a.is_internal);
  const internalAttachments = db.attachments.filter((a) => a.complaint_id === complaint.id && a.is_internal);
  const inspections = db.inspections.filter((i) => i.complaint_id === complaint.id);
  const diagnostics = db.diagnosticReports.filter((d) => d.complaint_id === complaint.id);
  const repairRecords = db.repairRecords.filter((r) => r.complaint_id === complaint.id);
  const escalations = db.escalations.filter((e) => e.complaint_id === complaint.id);
  const appointments = db.appointments.filter((a) => a.complaint_id === complaint.id);
  const isCustomer = role === 'customer';
  const isStaff = !isCustomer;
  const meta = STATUS_META[complaint.status];
  const info = slaInfo(complaint, now);
  const feedback = db.feedback.find((f) => f.complaint_id === complaint.id);

  const pathIndex = HAPPY_PATH.indexOf(complaint.status);
  const progress = complaint.escalation_level > 0 ? 55 : pathIndex >= 0 ? ((pathIndex + 1) / HAPPY_PATH.length) * 100 : 30;

  const exportReport = () => {
    exportPdf(
      `evcare360-${complaint.complaint_number}.pdf`,
      `Complaint ${complaint.complaint_number}`,
      `${complaint.title} · ${category?.name} · ${PRIORITY_META[complaint.priority].label} priority · ${meta.label}`,
      [
        {
          heading: 'Complaint details',
          lines: [
            `Customer: ${customer?.full_name ?? '—'}`,
            `Vehicle: ${model?.name ?? '—'} ${variant ? `(${variant.name})` : ''} · ${vehicle ? formatRegistration(vehicle.registration_number) : ''}`,
            `Reported: ${new Date(complaint.created_at).toLocaleString('en-IN')}`,
            `Incident: ${complaint.incident_at ? new Date(complaint.incident_at).toLocaleString('en-IN') : '—'} · Frequency: ${complaint.frequency}`,
            `Vehicle condition: ${complaint.vehicle_condition?.replace(/_/g, ' ') ?? '—'} · Odometer: ${complaint.odometer_km ? `${formatNumber(complaint.odometer_km)} km` : '—'}`,
            complaint.battery_percentage != null ? `Battery: ${complaint.battery_percentage}% · Estimated range: ${complaint.estimated_range_km ?? '—'} km` : '',
            complaint.warning_messages.length ? `Warnings: ${complaint.warning_messages.join(', ')}` : '',
            complaint.charging_conditions ? `Charging conditions: ${complaint.charging_conditions}` : '',
            `Dealership: ${dealer?.name ?? '—'} · Branch: ${branch?.name ?? '—'}`,
          ].filter(Boolean),
        },
        {
          heading: 'Description',
          lines: [complaint.description || '(No written description — see attachments)'],
        },
        {
          heading: 'Status history',
          table: {
            columns: ['When', 'From', 'To', 'By', 'Remark'],
            rows: history.map((h) => [
              new Date(h.created_at).toLocaleString('en-IN'),
              h.from_status ? STATUS_META[h.from_status].label : '—',
              STATUS_META[h.to_status].label,
              db.profiles.find((p) => p.id === h.changed_by)?.full_name ?? 'System',
              h.remarks ?? '',
            ]),
          },
        },
        ...(repairRecords.length
          ? [{
              heading: 'Repair & resolution',
              lines: repairRecords.flatMap((r) => [
                `Work performed: ${r.work_performed}`,
                r.parts_replaced ? `Parts replaced: ${r.parts_replaced}` : '',
                `Completed: ${new Date(r.completed_at).toLocaleString('en-IN')}${r.is_warranty ? ' (under warranty)' : ''}${r.road_test_done ? ' · Road test done' : ''}`,
              ]).filter(Boolean),
            }]
          : []),
        ...(diagnostics.length
          ? [{
              heading: 'Diagnostic reports',
              lines: diagnostics.flatMap((d) => [`• ${d.title}: ${d.summary}`, ...d.findings.map((f) => `   - ${f}`)]),
            }]
          : []),
        ...(feedback ? [{ heading: 'Customer feedback', lines: [`Rating: ${feedback.rating}/5`, feedback.comments ?? ''] }] : []),
      ],
    );
    toast.success('Resolution report downloaded');
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-5">
        <Link to={isCustomer ? '/app/complaints' : role === 'dealership_owner' ? '/app/dealership/complaints' : role === 'manufacturer_owner' ? '/app/manufacturer/complaints' : '/app/admin/complaints'} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="size-4" /> Back to complaints
        </Link>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-xs font-bold text-primary">{complaint.complaint_number}</span>
              <PriorityBadge priority={complaint.priority} />
              <StatusBadge status={complaint.status} customer={isCustomer} />
              {complaint.escalation_level > 0 && <Badge variant="violet"><ShieldAlert className="size-3" /> Escalated to manufacturer</Badge>}
              {complaint.reopened_count > 0 && <Badge variant="danger">Reopened ×{complaint.reopened_count}</Badge>}
            </div>
            <h1 className="mt-2 font-display text-xl font-bold tracking-tight sm:text-2xl">{complaint.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {category?.name} · {model?.name} {vehicle ? `· ${formatRegistration(vehicle.registration_number)}` : ''} · Raised {timeAgo(complaint.created_at)}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <SlaChip complaint={complaint} />
            <Button variant="outline" size="sm" onClick={exportReport}><Download /> Report (PDF)</Button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Main */}
        <div className="min-w-0 space-y-6">
          {/* progress */}
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Journey progress</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{meta.description}</p>
              </div>
              <span className="font-display text-2xl font-bold tabular-nums text-primary">{Math.round(progress)}%</span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full rounded-full transition-all duration-700', info.state === 'breached' ? 'bg-red-500' : info.tone === 'emerald' ? 'bg-emerald-500' : 'bg-primary')}
                style={{ width: progress + '%' }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1"><Clock className="size-3" /> Submitted {complaint.submitted_at ? new Date(complaint.submitted_at).toLocaleString('en-IN') : '—'}</span>
              <span className="flex items-center gap-1"><Wrench className="size-3" /> Responsible: <span className="font-semibold capitalize text-foreground">{complaint.responsible_party}</span></span>
              {complaint.resolved_at && <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><CheckCheck className="size-3" /> Resolved {new Date(complaint.resolved_at).toLocaleDateString('en-IN')}</span>}
            </div>
            {complaint.resolution_summary && (
              <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3.5 text-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Resolution summary ({complaint.resolution_party})</p>
                <p className="mt-1 leading-relaxed text-foreground">{complaint.resolution_summary}</p>
              </div>
            )}
          </Card>

          {/* Tabs */}
          <Card className="overflow-hidden">
            <Tabs value={tab} onValueChange={setTab}>
              <div className="border-b border-border/70 px-4 pt-3">
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="timeline"><Gauge /> Timeline</TabsTrigger>
                  <TabsTrigger value="evidence"><ImageIcon /> Evidence ({attachments.length})</TabsTrigger>
                  <TabsTrigger value="chat"><Wrench className="hidden" /><ChatIcon /> Chat</TabsTrigger>
                  <TabsTrigger value="service"><FileCheck2 /> Service & decisions</TabsTrigger>
                  {isStaff && <TabsTrigger value="notes">Internal notes</TabsTrigger>}
                </TabsList>
              </div>

              {/* Timeline */}
              <TabsContent value="timeline" className="p-5">
                <ol className="relative space-y-0 border-l-2 border-border/70 pl-6">
                  {history.map((h, i) => {
                    const actor = db.profiles.find((p) => p.id === h.changed_by);
                    const isLatest = i === history.length - 1;
                    const toMeta = STATUS_META[h.to_status];
                    return (
                      <li
                        key={h.id}
                        className="relative pb-6 last:pb-0"
                        style={{ animationDelay: `${Math.min(i * 50, 400)}ms` }}
                      >
                        <span className={cn('absolute -left-[31px] flex size-5 items-center justify-center rounded-full ring-4 ring-card', h.to_status === 'closed' ? 'bg-emerald-500' : isLatest ? 'bg-primary' : 'bg-emerald-500/80')}>
                          {h.from_status === null ? <ClipboardList className="size-2.5 text-white" /> : <CheckCheck className="size-3 text-white" />}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill status={h.to_status} />
                          {h.metadata?.override === true && <Badge variant="danger">Admin override</Badge>}
                          {h.metadata?.system === true && <Badge variant="slate">Automated</Badge>}
                          {h.metadata?.reassigned === true && <Badge variant="warning">Reassigned</Badge>}
                        </div>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-foreground">{h.remarks ?? `${toMeta.label}`}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {new Date(h.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          {actor ? ` · ${actor.full_name} (${h.changed_by_role.replace('_', ' ')})` : ' · System'}
                          {h.actor_org_type ? ` · ${h.actor_org_type}` : ''}
                        </p>
                      </li>
                    );
                  })}
                </ol>
                {escalations.length > 0 && (
                  <>
                    <Separator className="my-5" />
                    <p className="eyebrow mb-3">Escalation history</p>
                    <div className="space-y-3">
                      {escalations.map((e) => (
                        <div key={e.id} className="rounded-xl border border-violet-500/25 bg-violet-500/[0.04] p-3.5 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-violet-600 dark:text-violet-300">{e.escalation_number}</span>
                            <Badge variant="violet" className="capitalize">{e.status}</Badge>
                          </div>
                          <p className="mt-1.5 leading-relaxed">{e.reason}</p>
                          <p className="mt-1 text-xs text-muted-foreground">Requested assistance: {e.requested_assistance}</p>
                          {e.response_notes && <p className="mt-1 rounded-lg bg-card px-2.5 py-1.5 text-xs">Manufacturer: {e.response_notes}</p>}
                          <p className="mt-1.5 text-[11px] text-muted-foreground">Raised {timeAgo(e.created_at)}{e.acknowledged_at ? ` · acknowledged ${timeAgo(e.acknowledged_at)}` : ''}{e.responded_at ? ` · responded ${timeAgo(e.responded_at)}` : ''}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </TabsContent>

              {/* Evidence */}
              <TabsContent value="evidence" className="p-5">
                {/* Upload supporting evidence — available to the complaint owner and assigned staff */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-dashed border-border bg-muted/30 px-4 py-3">
                  <div>
                    <p className="text-[13px] font-medium">Add supporting evidence</p>
                    <p className="text-[11.5px] text-muted-foreground">Photos, video, audio or PDF · stored privately and shared only with your service team</p>
                  </div>
                  <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border border-border bg-card px-3 text-[12.5px] font-medium shadow-soft transition-colors hover:border-foreground/20">
                    {uploading ? <SpinnerIcon className="size-4 animate-spin" /> : <Upload className="size-4" />}
                    {uploading ? 'Uploading…' : 'Upload files'}
                    <input
                      type="file"
                      multiple
                      className="hidden"
                      accept="image/*,video/*,audio/*,application/pdf"
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        if (files.length === 0) return;
                        setUploading(true);
                        void (async () => {
                          try {
                            for (const file of files) {
                              const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : 'document';
                              if (kind === 'image' || kind === 'audio') {
                                const dataUrl = await new Promise<string>((resolve, reject) => {
                                  const r = new FileReader();
                                  r.onload = () => resolve(String(r.result));
                                  r.onerror = () => reject(r.error);
                                  r.readAsDataURL(file);
                                });
                                let att = { kind, file_name: file.name, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, preview_url: dataUrl, caption: '' } as Parameters<typeof addAttachment>[1];
                                if (kind === 'image') {
                                  const { compressImage } = await import('@/lib/image');
                                  att = await compressImage(att);
                                }
                                addAttachment(complaint.id, att);
                              } else {
                                addAttachment(complaint.id, { kind, file_name: file.name, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, caption: '' });
                              }
                            }
                            toast.success(`${files.length} file${files.length === 1 ? '' : 's'} added to evidence`);
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Upload failed');
                          } finally {
                            setUploading(false);
                          }
                        })();
                      }}
                    />
                  </label>
                </div>
                {attachments.length === 0 ? (
                  <EmptyState icon={<ImageIcon />} title="No evidence attached" description="Photos, videos, voice notes and documents added by the customer and staff appear here." />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {attachments.map((a) => (
                      <div key={a.id} className="overflow-hidden rounded-2xl border border-border/70">
                        {a.kind === 'image' && a.preview_url ? (
                          <img src={a.preview_url} alt={a.file_name} className="h-40 w-full bg-muted object-cover" />
                        ) : (
                          <div className={cn('flex h-28 items-center justify-center', a.kind === 'audio' ? 'bg-emerald-500/[0.06] text-emerald-600 dark:text-emerald-400' : a.kind === 'video' ? 'bg-violet-500/[0.06] text-violet-600 dark:text-violet-400' : 'bg-primary/[0.06] text-primary')}>
                            {a.kind === 'audio' ? <Mic className="size-8" /> : a.kind === 'video' ? <Video className="size-8" /> : <FileText className="size-8" />}
                          </div>
                        )}
                        <div className="p-3">
                          <p className="truncate text-sm font-medium">{a.file_name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {a.kind.toUpperCase()} · {(a.size_bytes / 1024).toFixed(0)} KB{a.duration_seconds ? ` · ${a.duration_seconds}s` : ''} · {timeAgo(a.created_at)}
                          </p>
                          {a.caption && <p className="mt-1 text-xs text-muted-foreground">{a.caption}</p>}
                          {a.kind === 'audio' && a.preview_url && <audio controls src={a.preview_url} className="mt-2 h-9 w-full" />}
                          {a.transcription && <p className="mt-2 rounded-lg bg-muted/50 px-2.5 py-1.5 text-[11px] italic leading-relaxed text-muted-foreground">“{a.transcription}”</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {isStaff && internalAttachments.length > 0 && (
                  <>
                    <Separator className="my-4" />
                    <p className="eyebrow mb-3">Internal evidence ({internalAttachments.length}) — not visible to customers</p>
                    <ul className="space-y-2">
                      {internalAttachments.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.04] px-3.5 py-2.5 text-sm">
                          <span className="truncate">{a.file_name}</span>
                          <Badge variant="warning">Internal</Badge>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </TabsContent>

              {/* Chat */}
              <TabsContent value="chat" className="p-4">
                <ChatPanel complaint={complaint} />
              </TabsContent>

              {/* Service & decisions */}
              <TabsContent value="service" className="space-y-6 p-5">
                {/* inspections & appointments */}
                <div>
                  <p className="eyebrow mb-3">Inspections & appointments</p>
                  {inspections.length === 0 && appointments.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">No inspections scheduled yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {inspections.map((i) => (
                        <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-3.5">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">Inspection · {i.technician_name ?? 'Technician TBD'}</p>
                            <p className="text-xs text-muted-foreground">{new Date(i.scheduled_for).toLocaleString('en-IN')} · {branchName(db, i.branch_id)}</p>
                            {i.findings && <p className="mt-1 text-xs text-muted-foreground">Findings: {i.findings}</p>}
                          </div>
                          <Badge variant={i.status === 'completed' ? 'success' : i.status === 'scheduled' ? 'info' : 'slate'} className="capitalize">{i.status}</Badge>
                        </div>
                      ))}
                      {appointments.map((a) => (
                        <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-3.5">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold capitalize">{a.type.replace('_', ' ')} appointment</p>
                            <p className="text-xs text-muted-foreground">{new Date(a.scheduled_for).toLocaleString('en-IN')}</p>
                            {a.notes && <p className="mt-0.5 text-xs text-muted-foreground">{a.notes}</p>}
                          </div>
                          <Badge variant={a.status === 'completed' ? 'success' : 'info'} className="capitalize">{a.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Separator />

                {/* estimates */}
                <div>
                  <p className="eyebrow mb-3">Repair estimates</p>
                  <EstimateCards complaint={complaint} />
                </div>

                {/* diagnostics */}
                {diagnostics.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <p className="eyebrow mb-3">Diagnostic reports</p>
                      <div className="space-y-2.5">
                        {diagnostics.map((d) => (
                          <div key={d.id} className="rounded-xl border border-border/70 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold">{d.title}</p>
                              <span className="text-[11px] text-muted-foreground">{timeAgo(d.created_at)}</span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">{d.summary}</p>
                            {d.findings.length > 0 && (
                              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                                {d.findings.map((f, i) => <li key={i} className="flex gap-1.5"><span className="text-primary">•</span> {f}</li>)}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* repair records */}
                {repairRecords.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <p className="eyebrow mb-3">Repair records</p>
                      <div className="space-y-2.5">
                        {repairRecords.map((r) => (
                          <div key={r.id} className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-3.5">
                            <p className="text-sm font-semibold">Work performed</p>
                            <p className="mt-1 text-sm leading-relaxed">{r.work_performed}</p>
                            {r.parts_replaced && <p className="mt-1.5 text-xs text-muted-foreground">Parts replaced: {r.parts_replaced}</p>}
                            <div className="mt-2 flex flex-wrap gap-2">
                              {r.is_warranty && <Badge variant="success">Warranty covered</Badge>}
                              {r.road_test_done && <Badge variant="info">Road test done</Badge>}
                              {r.next_service_due && <Badge variant="outline">Next service {new Date(r.next_service_due).toLocaleDateString('en-IN')}</Badge>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <Separator />

                {/* warranty */}
                <div>
                  <p className="eyebrow mb-3">Warranty claims</p>
                  <WarrantyClaimsPanel complaint={complaint} />
                </div>

                {/* spare parts */}
                <div>
                  <p className="eyebrow mb-3">Spare parts</p>
                  <SparePartsPanel complaint={complaint} />
                </div>

                {/* feedback */}
                <div>
                  <p className="eyebrow mb-3">Feedback</p>
                  <FeedbackPanel complaint={complaint} />
                </div>
              </TabsContent>

              {/* Internal notes */}
              {isStaff && (
                <TabsContent value="notes" className="p-5">
                  <InternalNotesPanel complaint={complaint} />
                </TabsContent>
              )}
            </Tabs>
          </Card>
        </div>

        {/* Side */}
        <div className="space-y-5">
          {/* Actions */}
          <Card className="p-4">
            <p className="eyebrow mb-3">Actions · {meta.is_terminal ? 'terminal state' : `as ${role.replace('_', ' ')}`}</p>
            <ActionBar complaint={complaint} />
          </Card>

          {/* SLA */}
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="eyebrow">SLA status</p>
              <SlaChip complaint={complaint} compact />
            </div>
            <div className="mt-3 space-y-2.5 text-sm">
              {[
                { label: 'Acknowledge by', value: complaint.sla_ack_due_at ? new Date(complaint.sla_ack_due_at).toLocaleString('en-IN') : '—', tone: complaint.first_acknowledged_at ? 'text-emerald-600' : info.ackOverdue ? 'text-red-600' : '' },
                { label: 'Acknowledge at', value: complaint.first_acknowledged_at ? new Date(complaint.first_acknowledged_at).toLocaleString('en-IN') : 'Pending' },
                { label: 'Resolve by', value: complaint.sla_resolve_due_at ? new Date(complaint.sla_resolve_due_at).toLocaleString('en-IN') : '—', tone: complaint.resolved_at ? 'text-emerald-600' : info.resolveOverdue ? 'text-red-600' : '' },
                { label: 'Confirm by', value: complaint.sla_confirm_due_at ? new Date(complaint.sla_confirm_due_at).toLocaleString('en-IN') : '—' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className={cn('text-xs font-semibold tabular-nums', row.tone)}>{row.value}</span>
                </div>
              ))}
            </div>
            {info.state === 'breached' && (
              <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/[0.06] px-3 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                {info.detail}. Automatic escalation rules apply.
              </div>
            )}
            {complaint.escalation_level > 0 && (
              <p className="mt-3 text-[11px] text-muted-foreground">Escalation level {complaint.escalation_level} · SLA clocks were reset when the case moved upstream.</p>
            )}
          </Card>

          {/* People */}
          <Card className="p-5">
            <p className="eyebrow mb-3">People & assignment</p>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><User className="size-4" /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{customer?.full_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {isStaff ? (
                      showContact ? (
                        <span className="tabular-nums">{maskPhone(customer?.phone)} · {customer?.email ? maskEmail(customer.email) : '—'}</span>
                      ) : (
                        <button className="link inline-flex items-center gap-1 text-xs" onClick={() => setShowContact(true)}><Eye className="size-3" /> Show contact</button>
                      )
                    ) : (
                      'Complaint owner'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-foreground"><Store className="size-4 stroke-[1.75]" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{dealer?.name ?? 'Awaiting assignment'}</p>
                  <p className="truncate text-[12px] text-muted-foreground">{branch ? `${branch.name} · ${branch.city}` : 'No branch assigned'}</p>
                  {branch && (
                    <p className="mt-1 flex items-center gap-3 text-[11.5px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Phone className="size-3" /> {branch.phone}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {branch.working_hours ?? 'Mon–Sat · 09:00–18:30'}</span>
                    </p>
                  )}
                  {(isCustomer || isStaff) && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => setTab('chat')}><MessageSquare /> Message {isCustomer ? 'service centre' : 'customer'}</Button>
                      {isCustomer && <Button size="sm" variant="ghost" onClick={() => setTab('evidence')}><Upload /> Upload evidence</Button>}
                    </div>
                  )}
                </div>
              </div>
              {complaint.assigned_technician_id && (
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"><Wrench className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Technician</p>
                    <p className="text-xs text-muted-foreground">{complaint.assigned_technician_id.replace('tech_', '') === 'b_cbe' ? 'Suresh K.' : complaint.assigned_technician_id}</p>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Vehicle */}
          {vehicle && (
            <Card className="p-5">
              <p className="eyebrow mb-3">Vehicle</p>
              <div className="space-y-2.5 text-sm">
                <KeyValue label="Model" value={`${model?.name ?? '—'}${variant ? ` · ${variant.name}` : ''}`} />
                <KeyValue label="Registration" value={<span className="font-mono">{formatRegistration(vehicle.registration_number)}</span>} />
                <KeyValue label="Chassis / VIN" value={<span className="font-mono text-xs">{maskVin(vehicle.chassis_number)}</span>} />
                <KeyValue label="Battery serial" value={vehicle.battery_serial_number ?? '—'} />
                <KeyValue label="Odometer" value={`${formatNumber(vehicle.odometer_km)} km`} />
                <KeyValue label="Warranty" value={<span className="capitalize">{vehicle.warranty_status}{vehicle.warranty_expiry_date ? ` · till ${new Date(vehicle.warranty_expiry_date).toLocaleDateString('en-IN')}` : ''}</span>} />
              </div>
            </Card>
          )}

          {/* Complaint facts */}
          <Card className="p-5">
            <p className="eyebrow mb-3">Reported details</p>
            <div className="space-y-2.5 text-sm">
              <KeyValue label="Incident at" value={complaint.incident_at ? new Date(complaint.incident_at).toLocaleString('en-IN') : '—'} />
              <KeyValue label="Frequency" value={<span className="capitalize">{complaint.frequency}</span>} />
              <KeyValue label="Vehicle condition" value={complaint.vehicle_condition?.replace(/_/g, ' ') ?? '—'} />
              <KeyValue label="Odometer (reported)" value={complaint.odometer_km ? `${formatNumber(complaint.odometer_km)} km` : '—'} />
              <KeyValue label="Battery" value={complaint.battery_percentage != null ? `${complaint.battery_percentage}%${complaint.estimated_range_km ? ` · ~${complaint.estimated_range_km} km` : ''}` : '—'} />
              <KeyValue label="Charging" value={complaint.charging_conditions ?? '—'} />
              {complaint.warning_messages.length > 0 && <KeyValue label="Warnings" value={complaint.warning_messages.join(', ')} />}
              <KeyValue label="Previous occurrence" value={complaint.previous_occurrence ? (complaint.previous_repair_details ?? 'Yes') : 'No'} />
              <KeyValue label="Source" value={<span className="capitalize">{complaint.source.replace(/_/g, ' ')}</span>} />
              <KeyValue label="Preferred date" value={complaint.preferred_service_date ? new Date(complaint.preferred_service_date).toLocaleDateString('en-IN') : '—'} />
              {complaint.location_consent && <KeyValue label="Location" value={<span className="flex items-center gap-1"><MapPin className="size-3.5 text-primary" /> {complaint.location_address ?? 'Shared'}</span>} />}
              {complaint.ai_summary && <KeyValue label="AI summary" value={<span className="text-xs italic text-muted-foreground">{complaint.ai_summary}</span>} />}
            </div>
          </Card>

          {isCustomer && feedback && (
            <Card className="p-5">
              <p className="eyebrow mb-2">Your feedback</p>
              <Stars rating={feedback.rating} />
              {feedback.comments && <p className="mt-2 text-sm italic text-muted-foreground">“{feedback.comments}”</p>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    </svg>
  );
}

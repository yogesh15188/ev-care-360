import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  ArrowLeft, ArrowRight, BatteryCharging, Cable, Camera, Check, CheckCircle2, CircleDot, CircleHelp, Clock, Cog, Cpu,
  FileText, Gauge, House, MapPin, Mic, MonitorSpeaker, Package, PlugZap, Power, PowerOff, RotateCcw, Save, ShieldCheck, Snowflake,
  Sparkles, Square, Store, Thermometer, Timer, TriangleAlert, Upload, Video, Waves, X, Zap, Siren, Calendar, Phone, MessageSquare,
} from 'lucide-react';
import { useAppStore, type NewAttachment } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { looksLikeEmergency, PRIORITY_META, PRIORITY_ORDER } from '@/lib/catalog';
import { formatNumber, formatRegistration, toDateTimeInput, toDateInput } from '@/lib/utils';
import type { Complaint, Priority } from '@/lib/types';
import { Button, Card, Field, Input, Label, Progress, Select, Spinner, Switch, Textarea } from '@/components/ui/primitives';
import { PageHeader } from '@/components/shared';
import { VehicleCard } from './VehicleCard';

const ICONS: Record<string, React.ReactNode> = {
  BatteryCharging: <BatteryCharging />, Thermometer: <Thermometer />, PlugZap: <PlugZap />, Timer: <Timer />, Gauge: <Gauge />, Cog: <Cog />,
  PowerOff: <PowerOff />, Power: <Power />, OctagonAlert: <TriangleAlert />, RotateCcw: <RotateCcw />, CircleDot: <CircleDot />, Cpu: <Cpu />,
  TriangleAlert: <TriangleAlert />, Zap: <Zap />, Waves: <Waves />, Snowflake: <Snowflake />, MonitorSpeaker: <MonitorSpeaker />, Cable: <Cable />,
  House: <House />, ShieldCheck: <ShieldCheck />, Store: <Store />, Package: <Package />, CircleHelp: <CircleHelp />,
};

const STEP_TITLES = ['Select vehicle', 'Problem category', 'Describe the problem', 'Supporting evidence', 'Service centre', 'Review & submit'];

/** Eight owner-friendly groups that map onto the 23 detailed problem categories. */
const CATEGORY_GROUPS: Array<{ key: string; label: string; hint: string; iconKey: string; codes: string[] }> = [
  { key: 'battery', label: 'Battery', hint: 'Degradation, overheating', iconKey: 'BatteryCharging', codes: ['battery_degradation', 'battery_overheating'] },
  { key: 'charging', label: 'Charging', hint: 'Charging failure, port, home charger', iconKey: 'PlugZap', codes: ['charging_failure', 'slow_charging', 'charging_port_damage', 'home_charger_problems'] },
  { key: 'motor', label: 'Motor & drive', hint: 'Motor, starting, shutdown', iconKey: 'Cog', codes: ['motor_malfunction', 'vehicle_starting_issue', 'unexpected_shutdown'] },
  { key: 'braking', label: 'Braking', hint: 'Brakes, regenerative braking', iconKey: 'TriangleAlert', codes: ['brake_problems', 'regen_braking'] },
  { key: 'software', label: 'Software', hint: 'Software, warnings, infotainment', iconKey: 'Cpu', codes: ['software_malfunction', 'dashboard_warning', 'infotainment'] },
  { key: 'electrical', label: 'Electrical', hint: 'Electrical faults, air conditioning', iconKey: 'Zap', codes: ['electrical_problems', 'air_conditioning'] },
  { key: 'performance', label: 'Vehicle performance', hint: 'Range, suspension, steering', iconKey: 'Gauge', codes: ['reduced_range', 'suspension_problems', 'steering_problems'] },
  { key: 'other', label: 'Other issues', hint: 'Warranty, service, spare parts', iconKey: 'CircleHelp', codes: ['warranty_related', 'dealership_service', 'spare_parts_delay', 'other'] },
];

/** Device-local wizard snapshot so progress survives an accidental refresh. */
const WIZARD_KEY = 'evcare360.wizard.v1';
function readWizardSnapshot(): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(WIZARD_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
function writeWizardSnapshot(data: Record<string, unknown>) {
  try {
    window.localStorage.setItem(WIZARD_KEY, JSON.stringify(data));
  } catch {
    /* storage unavailable */
  }
}
function clearWizardSnapshot() {
  try {
    window.localStorage.removeItem(WIZARD_KEY);
  } catch {
    /* ignore */
  }
}

const KEYWORD_CATEGORY: Array<[RegExp, string]> = [
  [/overheat|hot battery|temperature/, 'battery_overheating'],
  [/charg.*(fail|not|stop|error)|not charging/, 'charging_failure'],
  [/slow.*charg|charging.*slow/, 'slow_charging'],
  [/degrad|capacity|drain/, 'battery_degradation'],
  [/range|mileage/, 'reduced_range'],
  [/motor|whistl|vibration/, 'motor_malfunction'],
  [/start|ready mode|won'?t switch/, 'vehicle_starting_issue'],
  [/shut ?down|limp|powered off|turned off/, 'unexpected_shutdown'],
  [/brake|pedal/, 'brake_problems'],
  [/regen/, 'regen_braking'],
  [/steer|alignment|pull/, 'steering_problems'],
  [/software|screen|freez|infotainment|bluetooth|app/, 'software_malfunction'],
  [/warning|triangle|cluster/, 'dashboard_warning'],
  [/12v|flicker|electrical|wiring/, 'electrical_problems'],
  [/suspension|ride|noise over/, 'suspension_problems'],
  [/ac|air condition|cooling|blower/, 'air_conditioning'],
  [/port|gun|lock/, 'charging_port_damage'],
  [/wall.?box|home charger|mcB/, 'home_charger_problems'],
  [/warranty/, 'warranty_related'],
  [/service.*delay|appointment|staff/, 'dealership_service'],
  [/spare|part/, 'spare_parts_delay'],
];

const titleSchema = z.string().trim().min(4, 'Give your complaint a short title (at least 4 characters).').max(160, 'Keep the title under 160 characters.');
const descSchema = z.string().max(8000, 'Description is too long.').optional().default('');

export default function RaiseWizard() {
  const navigate = useNavigate();
  const { db, ctx, userId } = useSession();
  const submitComplaint = useAppStore((s) => s.submitComplaint);
  const saveDraft = useAppStore((s) => s.saveDraft);

  const myVehicles = React.useMemo(() => db.vehicles.filter((v) => v.owner_id === userId), [db.vehicles, userId]);
  const activeBranches = db.branches.filter((b) => b.status === 'active' && b.is_service_centre);
  const categories = db.categories.filter((c) => c.is_active).sort((a, b) => a.sort_order - b.sort_order);

  const [step, setStep] = React.useState(1);
  const [vehicleId, setVehicleId] = React.useState(myVehicles.find((v) => v.is_primary)?.id ?? myVehicles[0]?.id ?? '');
  const [categoryId, setCategoryId] = React.useState('');
  const [groupKey, setGroupKey] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [incidentAt, setIncidentAt] = React.useState(() => toDateTimeInput(new Date(Date.now() - 3600000).toISOString()));
  const [frequency, setFrequency] = React.useState<'once' | 'intermittent' | 'frequent' | 'always'>('once');
  const [odometer, setOdometer] = React.useState('');
  const [batteryPct, setBatteryPct] = React.useState('');
  const [rangeKm, setRangeKm] = React.useState('');
  const [warnings, setWarnings] = React.useState('');
  const [chargingConditions, setChargingConditions] = React.useState('');
  const [condition, setCondition] = React.useState<'drivable' | 'limited' | 'not_drivable' | 'towed' | 'at_dealership'>('drivable');
  const [previousOccurrence, setPreviousOccurrence] = React.useState(false);
  const [previousRepair, setPreviousRepair] = React.useState('');
  const [priority, setPriority] = React.useState<Priority>('medium');
  const [locationConsent, setLocationConsent] = React.useState(true);
  const [address, setAddress] = React.useState(ctx?.profile.city ? `${ctx.profile.city}, ${ctx.profile.state}` : '');
  const [branchId, setBranchId] = React.useState('');
  const [preferredDate, setPreferredDate] = React.useState(toDateInput(new Date(Date.now() + 86400000).toISOString()));
  const [contactMethod, setContactMethod] = React.useState<'app' | 'phone' | 'sms' | 'whatsapp' | 'email'>('app');
  const [attachments, setAttachments] = React.useState<NewAttachment[]>([]);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState<Complaint | null>(null);
  const [aiBusy, setAiBusy] = React.useState(false);
  const [aiNote, setAiNote] = React.useState<string | null>(null);

  // recording state
  const [recording, setRecording] = React.useState(false);
  const [recordSeconds, setRecordSeconds] = React.useState(0);
  const [simulatedRec, setSimulatedRec] = React.useState(false);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<number | null>(null);
  const autoStopRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (!branchId && vehicleId) {
      const v = myVehicles.find((x) => x.id === vehicleId);
      if (v?.preferred_branch_id) setBranchId(v.preferred_branch_id);
    }
  }, [branchId, vehicleId, myVehicles]);

  // Restore an in-progress wizard after a refresh (device-local only).
  React.useEffect(() => {
    const d = readWizardSnapshot();
    if (!d) return;
    const v = typeof d.vehicleId === 'string' ? d.vehicleId : '';
    if (v && myVehicles.some((x) => x.id === v)) setVehicleId(v);
    if (typeof d.categoryId === 'string' && d.categoryId) {
      setCategoryId(d.categoryId);
      const grp = CATEGORY_GROUPS.find((g) => categories.some((c) => c.id === d.categoryId && g.codes.includes(c.code)));
      if (grp) setGroupKey(grp.key);
    }
    if (typeof d.title === 'string') setTitle(d.title);
    if (typeof d.description === 'string') setDescription(d.description);
    if (typeof d.odometer === 'string') setOdometer(d.odometer);
    if (typeof d.batteryPct === 'string') setBatteryPct(d.batteryPct);
    if (typeof d.rangeKm === 'string') setRangeKm(d.rangeKm);
    if (typeof d.warnings === 'string') setWarnings(d.warnings);
    if (typeof d.priority === 'string') setPriority(d.priority as Priority);
    if (typeof d.branchId === 'string' && d.branchId) setBranchId(d.branchId);
    if (typeof d.step === 'number' && d.step >= 1 && d.step <= 6) setStep(d.step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save progress on this device as the customer moves through the steps.
  React.useEffect(() => {
    if (submitted) return;
    const t = window.setTimeout(() => {
      writeWizardSnapshot({ step, vehicleId, categoryId, title, description, odometer, batteryPct, rangeKm, warnings, priority, branchId });
    }, 350);
    return () => window.clearTimeout(t);
  }, [step, vehicleId, categoryId, title, description, odometer, batteryPct, rangeKm, warnings, priority, branchId, submitted]);

  React.useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (autoStopRef.current) window.clearTimeout(autoStopRef.current);
    recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  if (!ctx || !userId) return null;

  const vehicle = myVehicles.find((v) => v.id === vehicleId);
  const category = categories.find((c) => c.id === categoryId);
  const branch = activeBranches.find((b) => b.id === branchId);
  const emergency = looksLikeEmergency(`${title} ${description}`);
  const slaRule = db.slaRules.find((r) => r.priority === priority && r.is_active);
  const aiConfig = (db.settings.ai ?? { enabled: false }) as { enabled: boolean };

  const totalSteps = 6;
  const progress = submitted ? 100 : ((step - 1) / totalSteps) * 100 + 100 / totalSteps / 2;

  const validateStep = (s: number): boolean => {
    const errs: string[] = [];
    if (s === 1 && !vehicle) errs.push('Select the vehicle you are reporting about.');
    if (s === 2 && !category) errs.push('Choose the problem category that best matches the issue.');
    if (s === 3) {
      const t = titleSchema.safeParse(title);
      if (!t.success) errs.push(t.error.issues[0].message);
      const d = descSchema.safeParse(description);
      if (!d.success) errs.push(d.error.issues[0].message);
      if (odometer && (Number(odometer) < 0 || Number.isNaN(Number(odometer)))) errs.push('Enter a valid odometer reading.');
      if (batteryPct && (Number(batteryPct) < 0 || Number(batteryPct) > 100)) errs.push('Battery percentage must be between 0 and 100.');
    }
    if (s === 5 && !branch) errs.push('Select a service centre so your complaint can be routed.');
    setErrors(errs);
    return errs.length === 0;
  };

  const next = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(totalSteps, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const back = () => {
    setErrors([]);
    setStep((s) => Math.max(1, s - 1));
  };

  const addFiles = (files: FileList | File[], kind: 'image' | 'video' | 'document') => {
    const maxMb = kind === 'video' ? 100 : 25;
    Array.from(files).forEach((file) => {
      if (file.size > maxMb * 1024 * 1024) {
        toast.error(`${file.name} is larger than ${maxMb} MB`);
        return;
      }
      const att: NewAttachment = {
        kind,
        file_name: file.name,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
        caption: '',
      };
      if (kind === 'image') {
        const reader = new FileReader();
        reader.onload = () => setAttachments((a) => [...a, { ...att, preview_url: String(reader.result) }]);
        reader.readAsDataURL(file);
      } else {
        setAttachments((a) => [...a, att]);
      }
    });
  };

  // ------------------------------------------------------------ audio notes
  const tick = () => {
    setRecordSeconds(0);
    timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const preview = URL.createObjectURL(blob);
        setRecordSeconds((sec) => {
          const duration = Math.max(1, sec);
          setAttachments((a) => [...a, { kind: 'audio', file_name: `voice_note_${a.filter((x) => x.kind === 'audio').length + 1}.webm`, mime_type: blob.type || 'audio/webm', size_bytes: blob.size, duration_seconds: duration, caption: 'Voice note describing the issue', preview_url: preview }]);
          return sec;
        });
        stream.getTracks().forEach((t) => t.stop());
        setSimulatedRec(false);
      };
      recorderRef.current = mr;
      mr.start();
      setSimulatedRec(false);
      setRecording(true);
      tick();
      autoStopRef.current = window.setTimeout(() => stopRecording(), 120000);
      if (autoStopRef.current) window.clearTimeout(autoStopRef.current);
      autoStopRef.current = window.setTimeout(() => stopRecording(), 120000);
    } catch {
      // Microphone unavailable/denied → simulated recording keeps the demo flowing
      setSimulatedRec(true);
      setRecording(true);
      tick();
    }
  };

  const stopRecording = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (autoStopRef.current) window.clearTimeout(autoStopRef.current);
    timerRef.current = null;
    autoStopRef.current = null;
    setRecording(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
      recorderRef.current = null;
    } else if (simulatedRec) {
      const duration = Math.max(1, recordSeconds);
      setAttachments((a) => [...a, { kind: 'audio', file_name: `voice_note_${a.filter((x) => x.kind === 'audio').length + 1}.m4a`, mime_type: 'audio/mp4', size_bytes: duration * 8000, duration_seconds: duration, caption: 'Voice note describing the issue (demo recording)', transcription: description ? description.slice(0, 140) : undefined }]);
      setSimulatedRec(false);
    }
  };

  // ------------------------------------------------------- AI assist (demo)
  const runAiSuggest = () => {
    if (!title.trim() && !description.trim()) {
      toast.error('Add a title or description first.');
      return;
    }
    setAiBusy(true);
    window.setTimeout(() => {
      const text = `${title} ${description}`.toLowerCase();
      const match = KEYWORD_CATEGORY.find(([re]) => re.test(text));
      const suggestedCategory = match ? categories.find((c) => c.code === match[1]) : undefined;
      let suggestedPriority: Priority = suggestedCategory?.default_priority ?? 'medium';
      if (looksLikeEmergency(text)) suggestedPriority = 'emergency';
      else if (/not drivable|towed|won'?t start|dead/.test(text)) suggestedPriority = suggestedPriority === 'low' ? 'medium' : suggestedPriority;
      if (suggestedCategory) setCategoryId(suggestedCategory.id);
      setPriority(suggestedPriority);
      setAiNote(`Suggested category: ${suggestedCategory?.name ?? 'Other issues'} · priority: ${PRIORITY_META[suggestedPriority].label}. ${suggestedCategory && (suggestedPriority === 'low' || suggestedPriority === 'medium') && suggestedCategory.is_safety_critical ? 'Safety-critical category — priority raised to High.' : ''} You can change both before submitting.`);
      setAiBusy(false);
      toast.success('AI suggestion applied — please review');
    }, 650);
  };

  // ------------------------------------------------------- submit & draft
  const draftPayload = () => ({
    vehicle_id: vehicleId,
    category_id: categoryId,
    title: title.trim() || 'Draft complaint',
    description,
    incident_at: incidentAt ? new Date(incidentAt).toISOString() : undefined,
    frequency,
    location_address: locationConsent ? address : undefined,
    location_city: ctx.profile.city,
    location_state: ctx.profile.state,
    location_consent: locationConsent,
    odometer_km: odometer ? Number(odometer) : undefined,
    battery_percentage: batteryPct ? Number(batteryPct) : undefined,
    estimated_range_km: rangeKm ? Number(rangeKm) : undefined,
    warning_messages: warnings.split(',').map((w) => w.trim()).filter(Boolean),
    charging_conditions: chargingConditions || undefined,
    vehicle_condition: condition,
    previous_occurrence: previousOccurrence,
    previous_repair_details: previousRepair || undefined,
    preferred_service_date: preferredDate || undefined,
    preferred_contact_method: contactMethod,
    priority,
    branch_id: branchId || undefined,
    source: 'web' as const,
    language: ctx.profile.preferred_language,
    ai_summary: aiNote ? `AI suggested: ${aiNote}` : undefined,
  });

  const handleSaveDraft = () => {
    if (!vehicle) return toast.error('Select a vehicle to save a draft.');
    try {
      saveDraft(draftPayload());
      toast.success('Draft saved — find it in Track → Drafts');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to save draft');
    }
  };

  const handleSubmit = () => {
    for (const s of [1, 2, 3, 5]) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }
    if (emergency && priority !== 'emergency') {
      setErrors(['Your description mentions a potential emergency. Please choose Emergency priority or use the Emergency Assistance screen.']);
      return;
    }
    setSubmitting(true);
    window.setTimeout(() => {
      try {
        const created = submitComplaint(
          { ...draftPayload(), branch_id: branchId || undefined },
          attachments,
        );
        setSubmitted(created);
        clearWizardSnapshot();
        toast.success(`Complaint ${created.complaint_number} submitted`);
        window.scrollTo({ top: 0 });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Unable to submit complaint');
      } finally {
        setSubmitting(false);
      }
    }, 700);
  };

  // ------------------------------------------------------ success screen
  if (submitted) {
    const dealer = db.dealerships.find((d) => d.id === submitted.current_dealership_id);
    const b = db.branches.find((x) => x.id === submitted.current_branch_id);
    const ackMinutes = db.slaRules.find((r) => r.priority === submitted.priority)?.ack_minutes ?? 240;
    const expected = ackMinutes < 60 ? `${ackMinutes} minutes` : ackMinutes < 1440 ? `${Math.round(ackMinutes / 60)} hour${ackMinutes >= 120 ? 's' : ''}` : `${Math.round(ackMinutes / 1440)} business day${ackMinutes >= 2880 ? 's' : ''}`;
    return (
      <div className="mx-auto max-w-2xl">
        <div className="">
          <Card className="overflow-hidden">
            <div className="relative overflow-hidden bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 px-6 pb-8 pt-9 text-center text-white">
              <div className="absolute inset-0 bg-[radial-gradient(80%_80%_at_50%_0%,rgba(255,255,255,0.25),transparent_60%)]" />
              <div className="relative mx-auto flex size-16 items-center justify-center rounded-full bg-white/15 backdrop-blur">
                <CheckCircle2 className="size-9" />
              </div>
              <h1 className="relative mt-4 font-display text-2xl font-bold">Complaint submitted</h1>
              <p className="relative mt-1 text-sm text-white/85">Your complaint ID is</p>
              <p className="relative mt-2 inline-block rounded-xl border border-white/25 bg-navy-950/30 px-4 py-2 font-mono text-xl font-bold tracking-wider backdrop-blur">{submitted.complaint_number}</p>
            </div>
            <div className="grid gap-3 p-6 sm:grid-cols-2">
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Assigned dealership</p>
                <p className="mt-1 text-sm font-semibold">{dealer?.name ?? 'Awaiting assignment'}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{b?.name} · {b?.city}</p>
              </div>
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Submitted on</p>
                <p className="mt-1 text-sm font-semibold">{new Date(submitted.submitted_at ?? submitted.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Priority: {PRIORITY_META[submitted.priority].label}</p>
              </div>
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Current status</p>
                <p className="mt-1 text-sm font-semibold">{submitted.status === 'assigned_to_dealership' ? 'Assigned to Dealership' : 'Submitted'}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Responsible: {submitted.responsible_party}</p>
              </div>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Expected response time</p>
                <p className="mt-1 text-sm font-semibold">Within {expected}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">SLA acknowledgement deadline</p>
              </div>
            </div>
            <div className="flex flex-col gap-2 border-t border-border/70 bg-muted/20 px-6 py-5 sm:flex-row">
              <Button className="flex-1" onClick={() => navigate('/app/complaints')}><Clock /> Track my complaints <ArrowRight /></Button>
              <Button variant="outline" onClick={() => navigate('/app/home')}>Back to home</Button>
              <Button variant="ghost" onClick={() => window.location.reload()}>Raise another</Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------- wizard
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Smart complaint registration"
        title="Raise a complaint"
        description="Six quick steps. Add photos, video or a voice note — a long written description is never mandatory."
        actions={
          <Button variant="outline" size="sm" onClick={handleSaveDraft}><Save /> Save draft</Button>
        }
      />

      {/* Stepper */}
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>Step {step} of {totalSteps} · <span className="text-foreground">{STEP_TITLES[step - 1]}</span></span>
          <span className="tabular-nums">{Math.round(progress)}%</span>
        </div>
        <Progress value={progress} className="h-2" indicatorClassName="bg-primary" />
        <div className="mt-3 hidden justify-between sm:flex">
          {STEP_TITLES.map((label, i) => (
            <button
              key={label}
              type="button"
              disabled={i + 1 > step}
              onClick={() => { if (i + 1 < step) setStep(i + 1); }}
              className={`flex items-center gap-1.5 text-[11px] font-medium transition-colors ${i + 1 === step ? 'text-primary' : i + 1 < step ? 'text-emerald-600 dark:text-emerald-400 hover:underline' : 'text-muted-foreground/60'}`}
            >
              <span className={`flex size-5 items-center justify-center rounded-full text-[10px] font-bold ${i + 1 < step ? 'bg-emerald-500 text-white' : i + 1 === step ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                {i + 1 < step ? <Check className="size-3" /> : i + 1}
              </span>
              <span className="hidden md:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {errors.length > 0 && (
        <div className="mb-4 space-y-1 rounded-xl border border-destructive/30 bg-destructive/[0.06] px-4 py-3 text-sm text-destructive">
          {errors.map((e) => <p key={e}>• {e}</p>)}
        </div>
      )}

      {emergency && step >= 3 && (
        <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-red-500/40 bg-red-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white animate-pulse-ring"><Siren className="size-5" /></span>
            <div>
              <p className="text-sm font-bold text-red-700 dark:text-red-300">This may be an emergency</p>
              <p className="mt-0.5 text-xs text-red-700/80 dark:text-red-300/80">If there is smoke, fire, brake failure or immediate danger, stop safely and call for help first.</p>
            </div>
          </div>
          <Button asChild variant="destructive" size="sm"><Link to="/app/emergency"><Phone /> Emergency screen</Link></Button>
        </div>
      )}

      
        <div key={step} className="">
          {/* ---------------------------------------------- STEP 1 */}
          {step === 1 && (
            <Card className="p-5 sm:p-6">
              <h2 className="font-display text-lg font-semibold">Which vehicle is this about?</h2>
              <p className="mt-1 text-sm text-muted-foreground">Choose from your registered vehicles.</p>
              {myVehicles.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-border p-8 text-center">
                  <p className="text-sm font-medium">You have no registered vehicles.</p>
                  <Button asChild className="mt-3"><Link to="/app/vehicles">Add a vehicle</Link></Button>
                </div>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {myVehicles.map((v) => (
                    <div key={v.id} className={`rounded-2xl transition-all ${vehicleId === v.id ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`}>
                      <VehicleCard vehicle={v} compact onClick={() => setVehicleId(v.id)} />
                      <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-muted-foreground">
                        <span>{db.branches.find((b) => b.id === v.preferred_branch_id)?.name ?? 'No preferred service centre'}</span>
                        {vehicleId === v.id && <span className="flex items-center gap-1 font-semibold text-primary"><Check className="size-3" /> Selected</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {vehicle && (
                <div className="mt-5 grid gap-3 rounded-2xl bg-muted/40 p-4 sm:grid-cols-3">
                  <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground">Registration</p><p className="font-mono text-sm font-semibold">{formatRegistration(vehicle.registration_number)}</p></div>
                  <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground">Last known odometer</p><p className="text-sm font-semibold">{formatNumber(vehicle.odometer_km)} km</p></div>
                  <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground">Warranty</p><p className="text-sm font-semibold capitalize">{vehicle.warranty_status}</p></div>
                </div>
              )}
            </Card>
          )}

          {/* ---------------------------------------------- STEP 2 */}
          {step === 2 && (
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">What kind of problem are you facing?</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Pick the closest match. Safety-critical categories are flagged automatically.</p>
                </div>
                {aiConfig.enabled && (
                  <Button variant="outline" size="sm" onClick={runAiSuggest} disabled={aiBusy || (!title && !description)}>
                    {aiBusy ? <Spinner /> : <Sparkles />} Suggest from description
                  </Button>
                )}
              </div>
              {aiConfig.enabled && !title && !description && <p className="mt-2 text-xs text-muted-foreground">Tip: add a title and description in step 3, then come back to use AI suggestions.</p>}
              {/* Step 2a — broad problem area tiles */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4" role="radiogroup" aria-label="Problem area">
                {CATEGORY_GROUPS.map((g) => {
                  const groupCats = categories.filter((c) => g.codes.includes(c.code));
                  const hasSelected = groupCats.some((c) => c.id === categoryId);
                  const active = groupKey === g.key || (hasSelected && !groupKey);
                  const safety = groupCats.some((c) => c.is_safety_critical);
                  return (
                    <button
                      key={g.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setGroupKey(g.key)}
                      className={`flex flex-col items-start gap-2.5 rounded-[12px] border p-3.5 text-left transition-all duration-150 ${active ? 'border-foreground/25 bg-card shadow-soft ring-1 ring-primary/30' : 'border-border bg-card/60 hover:border-foreground/20 hover:bg-card'}`}
                    >
                      <span className="flex w-full items-start justify-between">
                        <span className="flex size-9 items-center justify-center rounded-[9px] bg-muted text-foreground [&_svg]:size-[18px] [&_svg]:stroke-[1.75]">{ICONS[g.iconKey] ?? <CircleHelp />}</span>
                        {safety && <span className="mt-1 size-1.5 rounded-full bg-[hsl(var(--destructive))]" title="Includes safety-critical issues" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-medium text-foreground">{g.label}</span>
                        <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">{g.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Step 2b — specific issue inside the chosen area */}
              {(() => {
                const grp = CATEGORY_GROUPS.find((g) => g.key === groupKey);
                if (!grp) {
                  return <p className="mt-5 rounded-[10px] border border-dashed border-border px-4 py-4 text-center text-[12.5px] text-muted-foreground">Select a problem area above to see the specific issues.</p>;
                }
                const list = categories.filter((c) => grp.codes.includes(c.code));
                return (
                  <div className="mt-5 border-t border-border/80 pt-4">
                    <p className="eyebrow mb-3">{grp.label} · choose the specific issue</p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {list.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => { setCategoryId(c.id); if (c.is_safety_critical && (priority === 'low' || priority === 'medium')) setPriority('high'); if (c.triggers_emergency && looksLikeEmergency(`${title} ${description}`)) setPriority('emergency'); }}
                          className={`flex items-start gap-3 rounded-[12px] border p-3.5 text-left transition-all duration-150 ${categoryId === c.id ? 'border-primary bg-primary-soft/70 shadow-glow' : 'border-border bg-card hover:border-foreground/20 hover:bg-muted/40'}`}
                        >
                          <span className={`flex size-9 shrink-0 items-center justify-center rounded-[9px] [&_svg]:size-[18px] [&_svg]:stroke-[1.75] ${c.is_safety_critical ? 'bg-[hsl(var(--destructive)/0.1)] text-[hsl(var(--destructive))]' : 'bg-muted text-foreground'}`}>{ICONS[c.icon] ?? <CircleHelp />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[13.5px] font-medium text-foreground">{c.name}</span>
                              {c.is_safety_critical && <TriangleAlert className="size-3.5 shrink-0 text-[hsl(var(--destructive))]" />}
                            </span>
                            <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-muted-foreground">{c.description}</span>
                          </span>
                          {categoryId === c.id && <Check className="size-4 shrink-0 text-primary" />}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </Card>
          )}

          {/* ---------------------------------------------- STEP 3 */}
          {step === 3 && (
            <Card className="space-y-5 p-5 sm:p-6">
              <div>
                <h2 className="font-display text-lg font-semibold">Describe the problem</h2>
                <p className="mt-1 text-sm text-muted-foreground">A short title is enough — add details only if you know them.</p>
              </div>

              <Field label="Complaint title" required error={errors.find((e) => e.toLowerCase().includes('title'))}>
                <Input placeholder="e.g. Battery overheating warning during fast charging" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
              </Field>

              <Field label="What happened?" hint="Optional — you can also attach a voice note or photos in the next step.">
                <div className="relative">
                  <Textarea rows={5} placeholder="Tell us when it started, what you noticed, any warning messages on the dashboard…" value={description} onChange={(e) => setDescription(e.target.value)} className="pr-12" />
                  <button type="button" className="absolute right-2.5 top-2.5 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary" title="Voice note — record in step 4" onClick={() => { setStep(4); toast.info('Record a voice note in the evidence step.'); }}>
                    <Mic className="size-4" />
                  </button>
                </div>
              </Field>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="When did it happen?">
                  <Input type="datetime-local" value={incidentAt} max={toDateTimeInput(new Date().toISOString())} onChange={(e) => setIncidentAt(e.target.value)} />
                </Field>
                <Field label="How often?">
                  <Select value={frequency} onChange={(e) => setFrequency(e.target.value as typeof frequency)}>
                    <option value="once">Only once</option>
                    <option value="intermittent">Intermittent</option>
                    <option value="frequent">Frequent</option>
                    <option value="always">Every time</option>
                  </Select>
                </Field>
                <Field label="Vehicle condition now">
                  <Select value={condition} onChange={(e) => setCondition(e.target.value as typeof condition)}>
                    <option value="drivable">Drivable</option>
                    <option value="limited">Drivable with limited power</option>
                    <option value="not_drivable">Not drivable</option>
                    <option value="towed">Towed</option>
                    <option value="at_dealership">Already at dealership</option>
                  </Select>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <Field label="Odometer (km)">
                  <Input type="number" inputMode="numeric" placeholder={vehicle ? String(vehicle.odometer_km) : '18420'} value={odometer} onChange={(e) => setOdometer(e.target.value)} />
                </Field>
                <Field label="Battery (%)">
                  <Input type="number" min={0} max={100} placeholder="45" value={batteryPct} onChange={(e) => setBatteryPct(e.target.value)} />
                </Field>
                <Field label="Estimated range (km)">
                  <Input type="number" placeholder="180" value={rangeKm} onChange={(e) => setRangeKm(e.target.value)} />
                </Field>
                <Field label="Charging conditions">
                  <Select value={chargingConditions} onChange={(e) => setChargingConditions(e.target.value)}>
                    <option value="">Not applicable</option>
                    <option value="AC home charger">AC home charger</option>
                    <option value="AC public charger">AC public charger</option>
                    <option value="DC fast charger">DC fast charger</option>
                    <option value="Not charging">Not charging related</option>
                  </Select>
                </Field>
              </div>

              <Field label="Dashboard warning messages" hint="Separate multiple messages with commas.">
                <Input placeholder="e.g. High battery temperature, Power limited" value={warnings} onChange={(e) => setWarnings(e.target.value)} />
              </Field>

              <div className="rounded-2xl border border-border/70 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label className="text-sm">Has this happened before?</Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">Previous occurrence or repair details help technicians prepare.</p>
                  </div>
                  <Switch checked={previousOccurrence} onCheckedChange={setPreviousOccurrence} />
                </div>
                {previousOccurrence && (
                  <Textarea className="mt-3 min-h-[70px]" placeholder="What was repaired earlier and when?" value={previousRepair} onChange={(e) => setPreviousRepair(e.target.value)} />
                )}
              </div>

              <div>
                <Label className="mb-2 block">Priority level</Label>
                <div className="grid gap-2 sm:grid-cols-5">
                  {PRIORITY_ORDER.map((p) => {
                    const meta = PRIORITY_META[p];
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`rounded-xl border p-3 text-left transition-all ${priority === p ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20' : 'border-border/80 hover:border-primary/30'} ${p === 'emergency' ? 'border-red-500/40' : ''}`}
                      >
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.tone}`}><span className={`size-1.5 rounded-full ${meta.dot}`} />{meta.label}</span>
                        <span className="mt-1.5 block text-[10px] leading-tight text-muted-foreground">{meta.description}</span>
                      </button>
                    );
                  })}
                </div>
                {category?.is_safety_critical && (priority === 'low' || priority === 'medium') && (
                  <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400">This category is safety-critical — priority will be raised to High automatically.</p>
                )}
              </div>

              <div className="rounded-2xl border border-border/70 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <MapPin className="size-4 text-primary" />
                    <div>
                      <Label className="text-sm">Share current vehicle location</Label>
                      <p className="mt-0.5 text-xs text-muted-foreground">Used only to route your complaint to the nearest service centre.</p>
                    </div>
                  </div>
                  <Switch checked={locationConsent} onCheckedChange={setLocationConsent} />
                </div>
                {locationConsent && <Input className="mt-3" placeholder="Area, city, state" value={address} onChange={(e) => setAddress(e.target.value)} />}
              </div>
            </Card>
          )}

          {/* ---------------------------------------------- STEP 4 */}
          {step === 4 && (
            <Card className="space-y-5 p-5 sm:p-6">
              <div>
                <h2 className="font-display text-lg font-semibold">Add supporting evidence</h2>
                <p className="mt-1 text-sm text-muted-foreground">Photos, video, a voice note or a PDF — whatever is easiest for you. All uploads are private and shared only with your service team.</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/[0.03]">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Camera className="size-5" /></span>
                  <span>
                    <span className="block text-sm font-semibold">Take a photo</span>
                    <span className="block text-xs text-muted-foreground">Dashboard, warning light or damage · up to 10 MB</span>
                  </span>
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { if (e.target.files) addFiles(e.target.files, 'image'); e.target.value = ''; }} />
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/[0.03]">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"><Upload className="size-5" /></span>
                  <span>
                    <span className="block text-sm font-semibold">Upload images or documents</span>
                    <span className="block text-xs text-muted-foreground">JPG, PNG, HEIC, PDF · multiple files</span>
                  </span>
                  <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => { if (e.target.files) { Array.from(e.target.files).forEach((f) => addFiles([f], f.type === 'application/pdf' ? 'document' : 'image')); } e.target.value = ''; }} />
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/[0.03]">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400"><Video className="size-5" /></span>
                  <span>
                    <span className="block text-sm font-semibold">Upload a video</span>
                    <span className="block text-xs text-muted-foreground">MP4, MOV, WebM · up to 100 MB</span>
                  </span>
                  <input type="file" accept="video/*" className="hidden" onChange={(e) => { if (e.target.files) addFiles(e.target.files, 'video'); e.target.value = ''; }} />
                </label>
                <div className="rounded-2xl border border-border/80 bg-card p-4">
                  <div className="flex items-center gap-3">
                    <span className={`flex size-10 items-center justify-center rounded-xl ${recording ? 'bg-red-500 text-white animate-pulse' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'}`}>
                      {recording ? <Square className="size-4" /> : <Mic className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{recording ? `Recording… ${String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:${String(recordSeconds % 60).padStart(2, '0')}` : 'Record a voice note'}</p>
                      <p className="text-xs text-muted-foreground">{recording ? (simulatedRec ? 'Demo mode — microphone unavailable' : 'Speak clearly, up to 2 minutes') : 'Describe the issue in your own language'}</p>
                    </div>
                    {recording ? (
                      <Button size="sm" variant="destructive" onClick={stopRecording}><Square /> Stop</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={startRecording}><Mic /> Record</Button>
                    )}
                  </div>
                  {recording && (
                    <div className="mt-3 flex h-8 items-end gap-1">
                      {Array.from({ length: 24 }).map((_, i) => (
                        <span key={i} className="flex-1 animate-pulse rounded-full bg-red-400/70" style={{ height: `${20 + Math.abs(Math.sin((i + recordSeconds) * 1.3)) * 70}%`, animationDelay: `${i * 40}ms` }} />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {attachments.length > 0 ? (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{attachments.length} attachment{attachments.length === 1 ? '' : 's'}</p>
                  {attachments.map((a, i) => (
                    <div key={`${a.file_name}-${i}`} className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-3">
                      {a.kind === 'image' && a.preview_url ? (
                        <img src={a.preview_url} alt={a.file_name} className="size-14 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className={`flex size-14 shrink-0 items-center justify-center rounded-xl ${a.kind === 'audio' ? 'bg-emerald-500/10 text-emerald-600' : a.kind === 'video' ? 'bg-violet-500/10 text-violet-600' : 'bg-primary/10 text-primary'}`}>
                          {a.kind === 'audio' ? <Mic className="size-5" /> : a.kind === 'video' ? <Video className="size-5" /> : <FileText className="size-5" />}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{a.file_name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {a.kind.toUpperCase()} · {(a.size_bytes / 1024).toFixed(0)} KB{a.duration_seconds ? ` · ${a.duration_seconds}s` : ''}
                        </p>
                        {a.kind === 'audio' && a.preview_url && (
                          <audio controls src={a.preview_url} className="mt-2 h-8 w-full max-w-xs" />
                        )}
                        {a.kind === 'audio' && !a.preview_url && <p className="mt-0.5 text-[11px] italic text-muted-foreground">Voice note attached — transcription available in the live app</p>}
                      </div>
                      <Button size="icon-sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => setAttachments((x) => x.filter((_, idx) => idx !== i))} aria-label="Remove attachment">
                        <X />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
                  No evidence attached yet. Evidence is optional — you can add more later from the complaint screen.
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-xl bg-primary/[0.04] p-3.5 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                <p>Files are validated for type and size, stored in a private bucket, and served only through short-lived signed URLs. Maximum 10 MB per image, 25 MB per document or audio note, 100 MB per video.</p>
              </div>
            </Card>
          )}

          {/* ---------------------------------------------- STEP 5 */}
          {step === 5 && (
            <Card className="space-y-5 p-5 sm:p-6">
              <div>
                <h2 className="font-display text-lg font-semibold">Choose your service centre</h2>
                <p className="mt-1 text-sm text-muted-foreground">Your complaint will be routed directly to the selected branch.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {activeBranches.map((b) => {
                  const dealer = db.dealerships.find((d) => d.id === b.dealership_id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBranchId(b.id)}
                      className={`rounded-2xl border p-4 text-left transition-all ${branchId === b.id ? 'border-primary bg-primary/[0.05] shadow-glow' : 'border-border/80 hover:border-primary/30 hover:bg-muted/30'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><Store className="size-4" /></span>
                        {branchId === b.id && <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground"><Check className="size-3" /> Selected</span>}
                      </div>
                      <p className="mt-2.5 text-sm font-semibold leading-snug">{b.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{dealer?.name}</p>
                      <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" /> {b.city}, {b.state} — {b.pincode}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" /> {b.working_hours ?? 'Mon–Sat · 09:00–18:30'}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Preferred service date">
                  <Input type="date" value={preferredDate} min={toDateInput(new Date().toISOString())} onChange={(e) => setPreferredDate(e.target.value)} />
                </Field>
                <Field label="Preferred communication method">
                  <Select value={contactMethod} onChange={(e) => setContactMethod(e.target.value as typeof contactMethod)}>
                    <option value="app">In-app chat & notifications</option>
                    <option value="phone">Phone call</option>
                    <option value="sms">SMS</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                  </Select>
                </Field>
              </div>
            </Card>
          )}

          {/* ---------------------------------------------- STEP 6 */}
          {step === 6 && (
            <Card className="space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Review and submit</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Check the details below. You can go back to any step to make changes.</p>
                </div>
                {aiConfig.enabled && (
                  <Button variant="outline" size="sm" onClick={runAiSuggest} disabled={aiBusy}>
                    {aiBusy ? <Spinner /> : <Sparkles />} Re-run AI suggestion
                  </Button>
                )}
              </div>

              {aiNote && (
                <div className="flex items-start gap-2.5 rounded-xl border border-violet-500/25 bg-violet-500/[0.05] p-3.5 text-xs">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-violet-500" />
                  <div>
                    <p className="font-semibold text-foreground">AI suggestion <span className="font-normal text-muted-foreground">· human review required</span></p>
                    <p className="mt-0.5 text-muted-foreground">{aiNote}</p>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-border/70 p-4">
                  <p className="eyebrow mb-2">Vehicle</p>
                  <p className="text-sm font-semibold">{vehicle ? db.models.find((m) => m.id === vehicle.model_id)?.name : '—'}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">{vehicle ? formatRegistration(vehicle.registration_number) : ''}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{vehicle ? `${formatNumber(vehicle.odometer_km)} km on record` : ''}</p>
                </div>
                <div className="rounded-2xl border border-border/70 p-4">
                  <p className="eyebrow mb-2">Category & priority</p>
                  <p className="text-sm font-semibold">{category?.name ?? '—'}</p>
                  <div className="mt-1.5"><span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${PRIORITY_META[priority].tone}`}><span className={`size-1.5 rounded-full ${PRIORITY_META[priority].dot}`} />{PRIORITY_META[priority].label} priority</span></div>
                </div>
                <div className="rounded-2xl border border-border/70 p-4 sm:col-span-2">
                  <p className="eyebrow mb-2">Problem</p>
                  <p className="text-sm font-semibold">{title || '—'}</p>
                  {description && <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{description}</p>}
                  <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                    <span>Frequency: <span className="font-medium text-foreground">{frequency}</span></span>
                    <span>Condition: <span className="font-medium text-foreground">{condition.replace('_', ' ')}</span></span>
                    <span>Evidence: <span className="font-medium text-foreground">{attachments.length} file{attachments.length === 1 ? '' : 's'}</span></span>
                    {odometer && <span>Odometer: <span className="font-medium text-foreground">{Number(odometer).toLocaleString('en-IN')} km</span></span>}
                    {batteryPct && <span>Battery: <span className="font-medium text-foreground">{batteryPct}%</span></span>}
                    {rangeKm && <span>Range: <span className="font-medium text-foreground">{rangeKm} km</span></span>}
                    {warnings && <span className="sm:col-span-3">Warnings: <span className="font-medium text-foreground">{warnings}</span></span>}
                    {locationConsent && address && <span className="sm:col-span-3">Location: <span className="font-medium text-foreground">{address}</span></span>}
                  </div>
                </div>
                <div className="rounded-2xl border border-border/70 p-4">
                  <p className="eyebrow mb-2">Service centre</p>
                  <p className="text-sm font-semibold">{branch?.name ?? '—'}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{db.dealerships.find((d) => d.id === branch?.dealership_id)?.name}</p>
                  <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Calendar className="size-3" /> Preferred date: {preferredDate || 'Anytime'}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MessageSquare className="size-3" /> Updates via {contactMethod}</p>
                </div>
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4">
                  <p className="eyebrow mb-2 text-emerald-700 dark:text-emerald-300">Expected response</p>
                  <p className="text-sm font-semibold">{slaRule ? `${slaRule.ack_minutes < 60 ? `${slaRule.ack_minutes} minutes` : slaRule.ack_minutes < 1440 ? `${Math.round(slaRule.ack_minutes / 60)} hours` : `${Math.round(slaRule.ack_minutes / 1440)} day(s)`}` : 'As per SLA'}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Acknowledgement deadline for {PRIORITY_META[priority].label.toLowerCase()} priority complaints.</p>
                  <Progress value={100} className="mt-3 h-1.5" indicatorClassName="bg-emerald-500" />
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-muted/50 p-3.5 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                <p>By submitting you confirm the information is accurate. Your complaint gets a unique ID (e.g. EVC-{new Date().getFullYear()}-000001) and every status change is recorded with who made it and why.</p>
              </div>
            </Card>
          )}
        </div>

      {/* Sticky action bar */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-card/95 px-4 py-3 backdrop-blur-xl sm:-mx-0 sm:rounded-[14px] sm:border">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <Button variant="outline" onClick={back} disabled={step === 1}><ArrowLeft /> Back</Button>
          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 text-[11.5px] text-muted-foreground md:flex">
              <Check className="size-3.5 text-[hsl(var(--success))]" /> Draft saved on this device
              <span className="text-border">·</span>
              Step {step} of {totalSteps}
            </span>
            {step < totalSteps ? (
              <Button onClick={next} className="min-w-[124px]">Continue <ArrowRight /></Button>
            ) : (
              <Button variant="success" size="lg" onClick={handleSubmit} disabled={submitting} className="min-w-[180px]">
                {submitting ? <Spinner /> : <CheckCircle2 />} Submit complaint
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

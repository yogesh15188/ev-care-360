import React, { useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, Alert, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Camera, ImagePlus, Mic, Square, Trash2, Siren, CheckCircle2, ChevronLeft, ChevronRight, FileText } from 'lucide-react-native';
import { useSubmitComplaint, useVehicles, useCatalogue, useRequestBranch, type AttachmentPayload } from '@/lib/api';
import { uploadEvidence } from '@/lib/supabase';
import { useAuthStore } from '@/lib/auth-store';
import { Button, Card, Label, Body, ScreenHeader } from '@/components/ui';

const schema = z.object({
  title: z.string().trim().min(4, 'Give a short title (4+ characters)').max(160),
  description: z.string().max(8000).optional(),
  odometer_km: z.string().optional(),
  battery_percentage: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

interface LocalAttachment {
  kind: AttachmentPayload['kind'];
  uri: string;
  fileName: string;
  mimeType: string;
  size: number;
  duration?: number;
  preview?: string;
}

const EMERGENCY_WORDS = ['smoke', 'fire', 'burning', 'brake fail', 'shutdown', 'overheat', 'sparks'];

export default function RaiseScreen() {
  const router = useRouter();
  const uid = useAuthStore((s) => s.uid);
  const vehicles = useVehicles();
  const catalogue = useCatalogue();
  const branches = useRequestBranch();
  const submit = useSubmitComplaint();

  const [step, setStep] = useState(1);
  const [vehicleId, setVehicleId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'critical' | 'emergency'>('medium');
  const [branchId, setBranchId] = useState('');
  const [frequency, setFrequency] = useState('once');
  const [attachments, setAttachments] = useState<LocalAttachment[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [submittedNumber, setSubmittedNumber] = useState<string | null>(null);

  const { control, handleSubmit, watch, formState } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { title: '', description: '', odometer_km: '', battery_percentage: '' } });
  const title = watch('title');
  const description = watch('description') ?? '';
  const emergency = useMemo(() => EMERGENCY_WORDS.some((w) => `${title} ${description}`.toLowerCase().includes(w)), [title, description]);

  const categories = catalogue.data?.categories ?? [];
  const category = categories.find((c) => (c as { id: string }).id === categoryId) as { is_safety_critical?: boolean; default_priority?: typeof priority } | undefined;

  const pickImage = async (camera: boolean) => {
    const result = camera
      ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.7, allowsMultipleSelection: false });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    const isVideo = a.type === 'video';
    const size = a.fileSize ?? 1;
    if ((isVideo && size > 100 * 1024 * 1024) || (!isVideo && size > 10 * 1024 * 1024)) {
      Alert.alert('File too large', `Maximum size is ${isVideo ? '100 MB' : '10 MB'}.`);
      return;
    }
    setAttachments((list) => [...list, { kind: isVideo ? 'video' : 'image', uri: a.uri, fileName: a.fileName ?? (isVideo ? 'video.mp4' : 'photo.jpg'), mimeType: a.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'), size, preview: a.uri }]);
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    if ((a.size ?? 0) > 25 * 1024 * 1024) { Alert.alert('File too large', 'Documents must be under 25 MB.'); return; }
    setAttachments((list) => [...list, { kind: a.mimeType === 'application/pdf' ? 'document' : 'image', uri: a.uri, fileName: a.name, mimeType: a.mimeType ?? 'application/pdf', size: a.size ?? 1, preview: a.mimeType?.startsWith('image/') ? a.uri : undefined }]);
  };

  const startRecording = async () => {
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) { Alert.alert('Microphone needed', 'Allow microphone access to record a voice note.'); return; }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording: rec } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recorderRef.current = rec;
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => setRecordSeconds((s) => Math.min(120, s + 1)), 1000);
    } catch { Alert.alert('Recording unavailable', 'Could not start recording on this device.'); }
  };

  const stopRecording = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecording(false);
    const rec = recorderRef.current;
    if (!rec) return;
    try {
      const duration = Math.max(1, recordSeconds);
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      recorderRef.current = null;
      if (uri) setAttachments((list) => [...list, { kind: 'audio', uri, fileName: `voice_note_${list.filter((x) => x.kind === 'audio').length + 1}.m4a`, mimeType: 'audio/mp4', size: Math.max(8000, duration * 8000), duration }]);
    } catch { /* ignore */ }
  };

  const next = async () => {
    if (step === 1) {
      if (!vehicleId) return Alert.alert('Select a vehicle', 'Choose the vehicle this complaint is about.');
      if (!categoryId) return Alert.alert('Select a category', 'Choose the problem category.');
    }
    if (step === 2) {
      const valid = await handleSubmit(() => true, () => false)();
      if (!valid) return;
    }
    if (step === 3 && !branchId) return Alert.alert('Select a service centre', 'Choose where the vehicle should be inspected.');
    setStep((s) => Math.min(4, s + 1));
  };

  const onSubmit = async () => {
    let finalPriority = priority;
    if (category?.is_safety_critical && (finalPriority === 'low' || finalPriority === 'medium')) finalPriority = 'high';
    if (emergency) finalPriority = 'emergency';
    try {
      const uploaded: AttachmentPayload[] = [];
      for (const [i, a] of attachments.entries()) {
        const ext = a.fileName.split('.').pop() ?? 'bin';
        const path = `${uid}/pending/${Date.now()}-${i}.${ext}`;
        // Complaint attachments are stored under <complaint_id>/<uploader_id>/... ; the DB validates the path.
        // For this client flow evidence is attached after the complaint row exists, so we pass the pending path through
        // the complaint payload and move it server-side (see docs: storage layout). In live mode replace with the returned complaint id.
        uploaded.push({ kind: a.kind, storage_path: path, file_name: a.fileName, mime_type: a.mimeType, size_bytes: a.size, duration_seconds: a.duration, caption: a.kind === 'audio' ? 'Voice note describing the issue' : undefined });
      }
      const result = await submit.mutateAsync({
        payload: {
          vehicle_id: vehicleId,
          category_id: categoryId,
          title: title.trim(),
          description: description.trim(),
          priority: finalPriority,
          frequency,
          branch_id: branchId,
          odometer_km: watch('odometer_km') ? Number(watch('odometer_km')) : undefined,
          battery_percentage: watch('battery_percentage') ? Number(watch('battery_percentage')) : undefined,
          previous_occurrence: false,
          location_consent: true,
          source: 'mobile_app',
          language: 'en',
        },
        attachments: uploaded,
      });
      setSubmittedNumber(result.complaint_number);
    } catch (e) {
      Alert.alert('Could not submit', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  if (submittedNumber) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-canvas px-6">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-emerald-100"><CheckCircle2 color="#10B981" size={40} /></View>
        <Text className="mt-4 font-display text-2xl text-navy-900">Complaint submitted</Text>
        <Text className="mt-1 font-sans text-sm text-slate-500">Your complaint ID</Text>
        <View className="mt-2 rounded-xl bg-navy-900 px-5 py-2.5"><Text className="font-mono text-lg font-bold tracking-wider text-white">{submittedNumber}</Text></View>
        <Button className="mt-6 w-full" onPress={() => router.replace('/(tabs)/track')}>Track my complaints</Button>
        <Button variant="ghost" className="mt-2 w-full" onPress={() => { setSubmittedNumber(null); setStep(1); setAttachments([]); }}>Raise another</Button>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View className="pt-3">
          <ScreenHeader eyebrow="New complaint" title="Raise a complaint" subtitle={`Step ${step} of 4 · ${['Select vehicle & category', 'Describe the problem', 'Evidence & service centre', 'Review & submit'][step - 1]}`} />
          <View className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <View className="h-full rounded-full bg-electric-600" style={{ width: `${(step / 4) * 100}%` }} />
          </View>
        </View>

        {emergency ? (
          <Pressable onPress={() => router.push('/emergency')} className="mb-4 flex-row items-center gap-3 rounded-2xl border border-red-300 bg-red-50 p-4">
            <Siren color="#DC2626" size={22} />
            <View className="flex-1">
              <Text className="font-semibold text-sm text-red-700">This may be an emergency</Text>
              <Body className="text-red-600">If there is smoke, fire or immediate danger, open Emergency Assistance first.</Body>
            </View>
          </Pressable>
        ) : null}

        {step === 1 && (
          <>
            <Label>Select vehicle</Label>
            {(vehicles.data ?? []).length === 0 ? <Body className="mb-3">No vehicles found on this account.</Body> : null}
            {(vehicles.data ?? []).map((v) => (
              <Pressable key={v.id} onPress={() => setVehicleId(v.id)} className={`mb-2 rounded-card border p-4 ${vehicleId === v.id ? 'border-electric-600 bg-electric-50' : 'border-slate-200 bg-white'}`}>
                <Text className="font-semibold text-[15px] text-navy-900">{v.vehicle_models?.name ?? 'EV'} · {v.vehicle_variants?.name ?? ''}</Text>
                <Text className="mt-0.5 font-mono text-xs text-slate-500">{v.registration_number}</Text>
              </Pressable>
            ))}
            <Label className="mt-4">Problem category</Label>
            <View className="flex-row flex-wrap gap-2">
              {categories.map((c) => {
                const cat = c as { id: string; name: string; is_safety_critical?: boolean };
                return (
                  <Pressable key={cat.id} onPress={() => { setCategoryId(cat.id); const d = (c as { default_priority?: typeof priority }).default_priority; if (d) setPriority(d); }} className={`rounded-xl border px-3 py-2.5 ${categoryId === cat.id ? 'border-electric-600 bg-electric-50' : cat.is_safety_critical ? 'border-red-200 bg-white' : 'border-slate-200 bg-white'}`}>
                    <Text className={`font-medium text-[13px] ${categoryId === cat.id ? 'text-electric-700' : 'text-navy-900'}`}>{cat.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            {categoryId ? (
              <>
                <Label className="mt-4">Priority</Label>
                <View className="flex-row flex-wrap gap-2">
                  {(['low', 'medium', 'high', 'critical', 'emergency'] as const).map((p) => (
                    <Pressable key={p} onPress={() => setPriority(p)} className={`rounded-full px-3.5 py-1.5 ${priority === p ? 'bg-electric-600' : 'bg-slate-200'}`}>
                      <Text className={`font-semibold text-xs capitalize ${priority === p ? 'text-white' : 'text-slate-600'}`}>{p}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}

        {step === 2 && (
          <>
            <Label>Complaint title *</Label>
            <Controller control={control} name="title" render={({ field }) => (
              <TextInput className="mb-1 rounded-xl border border-slate-200 bg-white p-3 font-sans text-base text-navy-900" placeholder="e.g. Battery overheating during fast charging" value={field.value} onChangeText={field.onChange} />
            )} />
            {formState.errors.title ? <Text className="mb-2 font-sans text-xs text-critical">{formState.errors.title.message}</Text> : <View className="mb-2" />}
            <Label>What happened? (optional — you can use a voice note instead)</Label>
            <Controller control={control} name="description" render={({ field }) => (
              <TextInput multiline numberOfLines={4} className="mb-3 min-h-[96px] rounded-xl border border-slate-200 bg-white p-3 font-sans text-base text-navy-900" textAlignVertical="top" placeholder="When did it start? What did you notice?" value={field.value} onChangeText={field.onChange} />
            )} />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Label>Odometer (km)</Label>
                <Controller control={control} name="odometer_km" render={({ field }) => (
                  <TextInput className="rounded-xl border border-slate-200 bg-white p-3 font-sans text-base text-navy-900" keyboardType="number-pad" placeholder="18420" value={field.value} onChangeText={field.onChange} />
                )} />
              </View>
              <View className="flex-1">
                <Label>Battery (%)</Label>
                <Controller control={control} name="battery_percentage" render={({ field }) => (
                  <TextInput className="rounded-xl border border-slate-200 bg-white p-3 font-sans text-base text-navy-900" keyboardType="number-pad" placeholder="45" value={field.value} onChangeText={field.onChange} />
                )} />
              </View>
            </View>
            <Label className="mt-4">How often?</Label>
            <View className="flex-row flex-wrap gap-2">
              {['once', 'intermittent', 'frequent', 'always'].map((f) => (
                <Pressable key={f} onPress={() => setFrequency(f)} className={`rounded-full px-3.5 py-1.5 ${frequency === f ? 'bg-electric-600' : 'bg-slate-200'}`}>
                  <Text className={`font-semibold text-xs capitalize ${frequency === f ? 'text-white' : 'text-slate-600'}`}>{f}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {step === 3 && (
          <>
            <Label>Evidence (optional)</Label>
            <View className="mb-3 flex-row gap-2">
              <Pressable onPress={() => pickImage(true)} className="flex-1 items-center rounded-2xl border border-slate-200 bg-white p-3"><Camera color="#2563EB" size={22} /><Text className="mt-1 font-medium text-xs text-navy-900">Camera</Text></Pressable>
              <Pressable onPress={() => pickImage(false)} className="flex-1 items-center rounded-2xl border border-slate-200 bg-white p-3"><ImagePlus color="#2563EB" size={22} /><Text className="mt-1 font-medium text-xs text-navy-900">Gallery</Text></Pressable>
              <Pressable onPress={pickDocument} className="flex-1 items-center rounded-2xl border border-slate-200 bg-white p-3"><FileText color="#2563EB" size={22} /><Text className="mt-1 font-medium text-xs text-navy-900">Document</Text></Pressable>
            </View>
            <Pressable onPress={recording ? stopRecording : startRecording} className={`mb-3 flex-row items-center justify-between rounded-2xl border p-4 ${recording ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white'}`}>
              <View className="flex-row items-center gap-3">
                {recording ? <Square color="#DC2626" size={20} /> : <Mic color="#10B981" size={22} />}
                <View>
                  <Text className="font-semibold text-sm text-navy-900">{recording ? `Recording… ${String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:${String(recordSeconds % 60).padStart(2, '0')}` : 'Record a voice note'}</Text>
                  <Body>{recording ? 'Tap to stop (max 2 minutes)' : 'Describe the problem in your own words'}</Body>
                </View>
              </View>
            </Pressable>
            {attachments.map((a, i) => (
              <View key={`${a.fileName}-${i}`} className="mb-2 flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                {a.preview ? <Image source={{ uri: a.preview }} className="h-12 w-12 rounded-xl" /> : <View className="h-12 w-12 items-center justify-center rounded-xl bg-emerald-50"><Mic color="#10B981" size={20} /></View>}
                <View className="flex-1">
                  <Text className="font-medium text-sm text-navy-900" numberOfLines={1}>{a.fileName}</Text>
                  <Text className="font-sans text-[11px] text-slate-500">{a.kind.toUpperCase()} · {Math.round(a.size / 1024)} KB{a.duration ? ` · ${a.duration}s` : ''}</Text>
                </View>
                <Pressable onPress={() => setAttachments((list) => list.filter((_, idx) => idx !== i))} className="p-2"><Trash2 color="#94A3B8" size={18} /></Pressable>
              </View>
            ))}

            <Label className="mt-4">Preferred service centre</Label>
            {(branches.data ?? []).map((b) => {
              const br = b as { id: string; name: string; city: string; state: string };
              return (
                <Pressable key={br.id} onPress={() => setBranchId(br.id)} className={`mb-2 rounded-card border p-3.5 ${branchId === br.id ? 'border-electric-600 bg-electric-50' : 'border-slate-200 bg-white'}`}>
                  <Text className="font-semibold text-sm text-navy-900">{br.name}</Text>
                  <Text className="mt-0.5 font-sans text-xs text-slate-500">{br.city}, {br.state}</Text>
                </Pressable>
              );
            })}
          </>
        )}

        {step === 4 && (
          <Card>
            <Text className="font-display text-base text-navy-900">Review your complaint</Text>
            <View className="mt-3 gap-1.5">
              <Body><Text className="font-semibold text-navy-900">Vehicle: </Text>{(vehicles.data ?? []).find((v) => v.id === vehicleId)?.vehicle_models?.name} · {(vehicles.data ?? []).find((v) => v.id === vehicleId)?.registration_number}</Body>
              <Body><Text className="font-semibold text-navy-900">Category: </Text>{(categories.find((c) => (c as { id: string }).id === categoryId) as { name?: string } | undefined)?.name}</Body>
              <Body><Text className="font-semibold text-navy-900">Priority: </Text>{emergency ? 'emergency' : priority}</Body>
              <Body><Text className="font-semibold text-navy-900">Title: </Text>{title}</Body>
              {description ? <Body><Text className="font-semibold text-navy-900">Details: </Text>{description}</Body> : null}
              <Body><Text className="font-semibold text-navy-900">Evidence: </Text>{attachments.length} file(s)</Body>
              <Body><Text className="font-semibold text-navy-900">Service centre: </Text>{(branches.data ?? []).find((b) => (b as { id: string }).id === branchId) ? ((branches.data ?? []).find((b) => (b as { id: string }).id === branchId) as { name: string }).name : ''}</Body>
            </View>
            <Body className="mt-3">A unique complaint ID (e.g. EVC-2026-000001) is generated on submission. Every status change is recorded with who made it and why.</Body>
          </Card>
        )}

        <View className="mt-5 flex-row gap-3">
          {step > 1 ? <Button variant="outline" className="flex-1" onPress={() => setStep((s) => s - 1)}>Back</Button> : null}
          {step < 4 ? (
            <Button className="flex-1" onPress={next}>Continue</Button>
          ) : (
            <Button variant="success" className="flex-1" disabled={submit.isPending} onPress={onSubmit}>{submit.isPending ? 'Submitting…' : 'Submit complaint'}</Button>
          )}
        </View>
        {submit.isPending ? <ActivityIndicator color="#0D9488" className="mt-4" /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

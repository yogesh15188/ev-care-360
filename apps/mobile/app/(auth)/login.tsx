import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Mail, Smartphone, ShieldCheck, ArrowRight } from 'lucide-react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { signInWithEmail, registerWithEmail, sendPasswordReset, sendPhoneOtp, confirmPhoneOtp, signInWithGoogle } from '@/lib/firebase';
import { isDemoMode, isSupabaseConfigured } from '@/lib/supabase';
import { DEMO_ACCOUNTS, ROLE_TITLE } from '@/lib/demo';
import { useAuthStore, roleHome } from '@/lib/auth-store';
import { Button, Label } from '@/components/ui';
import { BrandMark } from '@/components/brand';

type Mode = 'email' | 'register' | 'otp' | 'forgot';

export default function LoginScreen() {
  const router = useRouter();
  const refreshContext = useAuthStore((s) => s.refreshContext);
  const signInDemo = useAuthStore((s) => s.signInDemo);
  const signInLocalGoogle = useAuthStore((s) => s.signInLocalGoogle);
  const [mode, setMode] = useState<Mode>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<Awaited<ReturnType<typeof sendPhoneOtp>> | null>(null);
  const [busy, setBusy] = useState(false);

  const loginDemo = async (accountUid: string) => {
    setBusy(true);
    try {
      await signInDemo(accountUid);
      const ctx = useAuthStore.getState().context;
      router.replace(roleHome(ctx?.role) as never);
    } catch (e) {
      Alert.alert('Demo sign-in failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const googleLive = async () => {
    setBusy(true);
    try {
      const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      if (!webClientId || /xxxx|000000000000/.test(webClientId)) {
        throw new Error('Google client ID is not configured for this build yet.');
      }
      GoogleSignin.configure({ webClientId, iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, offlineAccess: false });
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await GoogleSignin.signIn();
      const idToken = (res as { data?: { idToken?: string | null }; idToken?: string | null }).data?.idToken ?? (res as { idToken?: string | null }).idToken;
      if (!idToken) throw new Error('Google Sign-In did not return an ID token');
      const user = await signInWithGoogle(idToken);
      if (isDemoMode) {
        await signInLocalGoogle({ uid: user.uid, displayName: user.displayName, email: user.email });
        const ctx = useAuthStore.getState().context;
        router.replace(roleHome(ctx?.role) as never);
      } else {
        await finish();
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === statusCodes.SIGN_IN_CANCELLED || code === statusCodes.IN_PROGRESS) return;
      Alert.alert('Google sign-in failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    await refreshContext();
    const ctx = useAuthStore.getState().context;
    router.replace(roleHome(ctx?.role) as never);
  };

  const run = async (fn: () => Promise<unknown>) => {
    if (!isSupabaseConfigured) {
      Alert.alert('Configuration needed', 'Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env, then rebuild the dev client.');
      return;
    }
    setBusy(true);
    try {
      await fn();
      await finish();
    } catch (e) {
      Alert.alert('Sign in failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          {/* Studio photograph header — first impression */}
          <View style={{ height: 270, backgroundColor: '#0B0F19', overflow: 'hidden' }}>
            <Image source={require('../../assets/vehicles/hero-dark.jpg')} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(10,12,14,0.42)' }} />
            <View style={{ flex: 1, justifyContent: 'space-between', padding: 24, paddingTop: 44 }}>
              <View className="flex-row items-center gap-2.5">
                <BrandMark size={36} />
                <View>
                  <Text className="font-display text-[17px] text-white">Tata EV Care</Text>
                  <Text className="font-sans text-[9px] uppercase tracking-[0.18em] text-white/50">Report · Track · Resolve</Text>
                </View>
              </View>
              <View>
                <Text className="font-display text-[26px] leading-8 text-white">Complete care for your electric vehicle.</Text>
                <Text className="mt-1 font-sans text-xs text-slate-200">Report. Track. Resolve.</Text>
              </View>
            </View>
          </View>

          <View className="-mt-6 rounded-t-sheet bg-canvas px-5 pb-10 pt-6">
          <View className="mb-4">
            <Text className="font-display text-[22px] text-navy-900">Welcome back</Text>
            <Text className="mt-1 font-sans text-sm leading-5 text-slate-500">
              Sign in to raise EV complaints, track every service step and confirm resolutions.
            </Text>
          </View>

          <View className="rounded-card border border-slate-200 bg-white p-5">
            {isDemoMode ? (
              <View>
                <View className="mb-3 self-start rounded-full bg-amber-100 px-3 py-1">
                  <Text className="font-semibold text-[11px] uppercase tracking-wide text-amber-800">Demo workspace</Text>
                </View>
                <Text className="font-display text-[17px] text-navy-900">Continue as a demo account</Text>
                <Text className="mt-1 font-sans text-xs leading-5 text-slate-500">
                  Live backend keys are not configured in this build, so sign-in uses the offline seed data. Pick a role to explore the app.
                </Text>
                <View className="mt-4 gap-2.5">
                  {DEMO_ACCOUNTS.map((a) => (
                    <Pressable
                      key={a.uid}
                      disabled={busy}
                      onPress={() => loginDemo(a.uid)}
                      className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 active:bg-slate-100"
                    >
                      <View style={{ backgroundColor: a.accent, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>{a.full_name.split(' ').map((x) => x[0]).join('').slice(0, 2)}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View className="flex-row items-center gap-2">
                          <Text className="font-semibold text-[14px] text-navy-900">{a.full_name}</Text>
                          <View className="rounded-full bg-white px-2 py-0.5">
                            <Text className="font-semibold text-[10px] uppercase tracking-wide text-slate-500">{ROLE_TITLE[a.role]}</Text>
                          </View>
                        </View>
                        <Text className="mt-0.5 font-sans text-[11px] text-slate-500" numberOfLines={1}>{a.org_name}</Text>
                      </View>
                      <ArrowRight color="#94A3B8" size={18} />
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  disabled={busy}
                  onPress={googleLive}
                  className="mt-4 h-12 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white active:bg-slate-50"
                >
                  <Text style={{ fontWeight: '700', fontSize: 16, color: '#0F172A' }}>G</Text>
                  <Text className="font-semibold text-[15px] text-navy-900">{busy ? 'Signing in…' : 'Continue with Google'}</Text>
                </Pressable>
                <Text className="mt-3 font-sans text-[11px] leading-4 text-slate-400">
                  Google sign-in uses your real Firebase identity and opens the demo customer workspace until Supabase is configured.
                </Text>
              </View>
            ) : (
            <>
            <View className="mb-5 flex-row gap-2">
              {([
                { key: 'email', label: 'Email' },
                { key: 'otp', label: 'Mobile OTP' },
                { key: 'register', label: 'Register' },
              ] as const).map((t) => (
                <Pressable key={t.key} onPress={() => setMode(t.key)} className={`flex-1 rounded-xl py-2.5 ${mode === t.key ? 'bg-electric-600' : 'bg-slate-100'}`}>
                  <Text className={`text-center font-semibold text-sm ${mode === t.key ? 'text-white' : 'text-slate-600'}`}>{t.label}</Text>
                </Pressable>
              ))}
            </View>

            {(mode === 'email' || mode === 'register') && (
              <>
                {mode === 'register' && (
                  <View className="mb-3">
                    <Label>Full name</Label>
                    <TextInput className="h-12 rounded-xl border border-slate-300 px-3 font-sans text-base text-navy-900" placeholder="e.g. Arjun Kumar" value={name} onChangeText={setName} />
                  </View>
                )}
                <View className="mb-3">
                  <Label>Email address</Label>
                  <TextInput className="h-12 rounded-xl border border-slate-300 px-3 font-sans text-base text-navy-900" autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" value={email} onChangeText={setEmail} />
                </View>
                <View className="mb-2">
                  <Label>Password</Label>
                  <TextInput className="h-12 rounded-xl border border-slate-300 px-3 font-sans text-base text-navy-900" secureTextEntry placeholder="••••••••" value={password} onChangeText={setPassword} />
                </View>
                {mode === 'email' && (
                  <Pressable onPress={() => setMode('forgot')} className="mb-4 self-end">
                    <Text className="font-medium text-xs text-electric-600">Forgot password?</Text>
                  </Pressable>
                )}
                <Button disabled={busy} onPress={() => run(() => (mode === 'email' ? signInWithEmail(email, password) : registerWithEmail(name, email, password)))}>
                  {busy ? 'Please wait…' : mode === 'email' ? 'Sign in with email' : 'Create customer account'}
                </Button>
              </>
            )}

            {mode === 'forgot' && (
              <>
                <Label>Email address</Label>
                <TextInput className="mb-4 h-12 rounded-xl border border-slate-300 px-3 font-sans text-base text-navy-900" autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" value={email} onChangeText={setEmail} />
                <Button disabled={busy} onPress={() => run(async () => { await sendPasswordReset(email); Alert.alert('Reset email sent', 'Check your inbox for the password reset link.'); })}>Send reset link</Button>
                <Pressable onPress={() => setMode('email')} className="mt-3 self-center"><Text className="text-sm text-slate-500">Back to sign in</Text></Pressable>
              </>
            )}

            {mode === 'otp' && (
              <>
                <Label>Mobile number (with country code)</Label>
                <TextInput className="mb-3 h-12 rounded-xl border border-slate-300 px-3 font-sans text-base text-navy-900" keyboardType="phone-pad" placeholder="+91 98765 43210" value={phone} onChangeText={setPhone} editable={!confirmation} />
                {confirmation ? (
                  <>
                    <Label>Enter 6-digit OTP</Label>
                    <TextInput className="mb-4 h-12 rounded-xl border border-slate-300 px-3 text-center font-mono text-lg tracking-widest text-navy-900" keyboardType="number-pad" maxLength={6} placeholder="••••••" value={otp} onChangeText={setOtp} />
                    <Button disabled={busy} onPress={() => run(() => confirmPhoneOtp(confirmation, otp))}>{busy ? 'Verifying…' : 'Verify & sign in'}</Button>
                  </>
                ) : (
                  <Button disabled={busy} onPress={() => run(async () => { const c = await sendPhoneOtp(phone.replace(/\s/g, '')); setConfirmation(c); })}>
                    <View className="flex-row items-center gap-2">{busy ? <ActivityIndicator color="#fff" /> : <Smartphone color="#fff" size={16} />}<Text className="font-semibold text-[15px] text-white">Send OTP</Text></View>
                  </Button>
                )}
              </>
            )}

            <View className="my-5 flex-row items-center gap-3">
              <View className="h-px flex-1 bg-slate-200" />
              <Text className="font-sans text-xs text-slate-400">or continue with</Text>
              <View className="h-px flex-1 bg-slate-200" />
            </View>

            <Pressable
              className="h-12 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-300"
              disabled={busy}
              onPress={googleLive}
            >
              <Mail color="#0F172A" size={18} />
              <Text className="font-semibold text-[15px] text-navy-900">Continue with Google</Text>
            </Pressable>
            </>
            )}
          </View>

          <View className="mt-5 flex-row items-center justify-center gap-2">
            <ShieldCheck color="#16794A" size={16} />
            <Text className="font-sans text-xs text-slate-500">{isDemoMode ? 'Demo workspace · offline seed · no backend required' : 'Protected by Firebase Auth · Roles enforced by Supabase RLS'}</Text>
          </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

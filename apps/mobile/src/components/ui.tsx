import React from 'react';
import { Pressable, ScrollView, Text, TextInput, View, type PressableProps, type TextInputProps, type TextProps, type ViewProps } from 'react-native';
import { ArrowRight } from 'lucide-react-native';

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

/** Soft elevation matching the web cards (1px slate border + soft shadow). */
export const softShadow = {
  shadowColor: '#0F172A',
  shadowOpacity: 0.05,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
} as const;

export function Card({ className, style, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('rounded-card border border-slate-200 bg-white', className)} style={[softShadow, style]} {...props} />;
}

export function Title({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('text-[24px] font-bold leading-7 tracking-tight text-navy-900', className)} {...props} />;
}

export function Body({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('text-[13.5px] leading-5 text-slate-600', className)} {...props} />;
}

export function Label({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500', className)} {...props} />;
}

export function Eyebrow({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500', className)} {...props} />;
}

export function Button({ className, variant = 'primary', size = 'md', ...props }: PressableProps & { className?: string; variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'success' | 'soft'; size?: 'md' | 'sm' | 'lg' }) {
  const styles = {
    primary: 'bg-electric-600 active:bg-electric-700',
    outline: 'border border-slate-200 bg-white active:bg-slate-50',
    ghost: 'active:bg-slate-100',
    danger: 'bg-red-500 active:bg-red-600',
    success: 'bg-emerald-500 active:bg-emerald-600',
    soft: 'bg-electric-50 active:bg-electric-100',
  }[variant];
  const heights = { sm: 'h-10 px-3.5', md: 'h-12 px-4', lg: 'h-13 px-5' }[size];
  const text = variant === 'outline' ? 'text-navy-900' : variant === 'ghost' ? 'text-slate-700' : variant === 'soft' ? 'text-electric-700' : 'text-white';
  return (
    <Pressable className={cn('flex-row items-center justify-center rounded-xl', heights, styles, className)} {...props}>
      {typeof props.children === 'string' ? (
        <Text className={cn('text-[15px] font-semibold', text)}>{props.children}</Text>
      ) : (
        props.children
      )}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ Pills */
type Tone = 'teal' | 'sky' | 'amber' | 'red' | 'emerald' | 'violet' | 'slate';

const TONE_SOFT: Record<Tone, { wrap: string; text: string; dot: string }> = {
  teal: { wrap: 'bg-electric-50 border-electric-100', text: 'text-electric-700', dot: 'bg-electric-500' },
  sky: { wrap: 'bg-sky-50 border-sky-100', text: 'text-sky-700', dot: 'bg-sky-500' },
  amber: { wrap: 'bg-amber-50 border-amber-100', text: 'text-amber-700', dot: 'bg-amber-500' },
  red: { wrap: 'bg-red-50 border-red-100', text: 'text-red-600', dot: 'bg-red-500' },
  emerald: { wrap: 'bg-emerald-50 border-emerald-100', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  violet: { wrap: 'bg-violet-50 border-violet-100', text: 'text-violet-600', dot: 'bg-violet-500' },
  slate: { wrap: 'bg-slate-100 border-slate-200', text: 'text-slate-600', dot: 'bg-slate-400' },
};

const STATUS_TONE: Record<string, Tone> = {
  submitted: 'teal',
  assigned_to_dealership: 'teal',
  in_progress: 'teal',
  acknowledged: 'sky',
  inspection_scheduled: 'sky',
  under_inspection: 'sky',
  repair_completed: 'sky',
  awaiting_customer_response: 'amber',
  awaiting_spare_parts: 'amber',
  awaiting_warranty_approval: 'amber',
  escalated_to_manufacturer: 'violet',
  under_manufacturer_review: 'violet',
  manufacturer_approved: 'violet',
  returned_to_dealership: 'violet',
  resolved_by_dealership: 'emerald',
  resolved_by_manufacturer: 'emerald',
  awaiting_customer_confirmation: 'emerald',
  closed: 'emerald',
  reopened: 'red',
  cancelled: 'slate',
  draft: 'slate',
};

export function StatusPill({ status, className, size = 'md' }: { status: string; className?: string; size?: 'sm' | 'md' }) {
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const t = TONE_SOFT[STATUS_TONE[status] ?? 'slate'];
  return (
    <View className={cn('flex-row items-center gap-1.5 self-start rounded-lg border px-2 py-[3px]', size === 'sm' ? 'py-0.5' : '', t.wrap, className)}>
      <View className={cn('h-1.5 w-1.5 rounded-full', t.dot)} />
      <Text className={cn('text-[11px] font-medium', t.text)}>{label}</Text>
    </View>
  );
}

const PRIORITY_TONE: Record<string, Tone> = { emergency: 'red', critical: 'red', high: 'amber', medium: 'sky', low: 'slate' };

export function PriorityPill({ priority, className, solid = true }: { priority: string; className?: string; solid?: boolean }) {
  if (priority === 'emergency' && solid) {
    return (
      <View className={cn('flex-row items-center gap-1.5 self-start rounded-lg bg-red-500 px-2 py-[3px]', className)}>
        <View className="h-1.5 w-1.5 rounded-full bg-white" />
        <Text className="text-[10.5px] font-semibold uppercase tracking-wide text-white">Emergency</Text>
      </View>
    );
  }
  const t = TONE_SOFT[PRIORITY_TONE[priority] ?? 'slate'];
  const label = priority.charAt(0).toUpperCase() + priority.slice(1);
  return (
    <View className={cn('flex-row items-center gap-1.5 self-start rounded-lg border px-2 py-[3px]', t.wrap, className)}>
      <View className={cn('h-1.5 w-1.5 rounded-full', t.dot)} />
      <Text className={cn('text-[11px] font-medium', t.text)}>{label}</Text>
    </View>
  );
}

export function Chip({ children, tone = 'slate', className, icon }: { children: React.ReactNode; tone?: Tone; className?: string; icon?: React.ReactNode }) {
  const t = TONE_SOFT[tone];
  return (
    <View className={cn('flex-row items-center gap-1 rounded-lg border px-2 py-1', t.wrap, className)}>
      {icon}
      <Text className={cn('text-[11px] font-medium', t.text)}>{children}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ States & headers */
export function EmptyState({ title, hint, icon }: { title: string; hint?: string; icon?: React.ReactNode }) {
  return (
    <View className="items-center justify-center rounded-card border border-dashed border-slate-300 bg-white px-6 py-10">
      {icon ? <View className="mb-3 h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">{icon}</View> : null}
      <Text className="text-center text-[15px] font-semibold text-navy-900">{title}</Text>
      {hint ? <Body className="mt-1 text-center">{hint}</Body> : null}
    </View>
  );
}

export function ScreenHeader({ title, subtitle, right, eyebrow }: { title: string; subtitle?: string; right?: React.ReactNode; eyebrow?: string }) {
  return (
    <View className="mb-4 flex-row items-start justify-between">
      <View className="flex-1 pr-3">
        {eyebrow ? <Eyebrow className="mb-1.5">{eyebrow}</Eyebrow> : null}
        <Title numberOfLines={2}>{title}</Title>
        {subtitle ? <Body className="mt-1">{subtitle}</Body> : null}
      </View>
      {right}
    </View>
  );
}

export function SectionHeader({ title, subtitle, actionLabel, onAction }: { title: string; subtitle?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View className="mb-2.5 flex-row items-end justify-between">
      <View className="flex-1 pr-3">
        <Text className="text-[16px] font-bold text-navy-900">{title}</Text>
        {subtitle ? <Text className="mt-0.5 text-[12px] text-slate-500">{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} className="flex-row items-center gap-1 pb-0.5 active:opacity-70">
          <Text className="text-[12.5px] font-semibold text-electric-700">{actionLabel}</Text>
          <ArrowRight color="#0F766E" size={14} />
        </Pressable>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ Tiles, controls */
const STAT_TONES: Record<Tone, { tile: string; icon: string; value?: string }> = {
  teal: { tile: 'bg-electric-50', icon: '#0D9488' },
  sky: { tile: 'bg-sky-50', icon: '#0284C7' },
  amber: { tile: 'bg-amber-50', icon: '#D97706', value: 'text-amber-600' },
  red: { tile: 'bg-red-50', icon: '#DC2626', value: 'text-red-600' },
  emerald: { tile: 'bg-emerald-50', icon: '#059669', value: 'text-emerald-700' },
  violet: { tile: 'bg-violet-50', icon: '#4F46E5', value: 'text-violet-600' },
  slate: { tile: 'bg-slate-100', icon: '#475569' },
};

export function StatTile({ label, value, hint, icon, tone = 'teal', className, onPress }: { label: string; value: string | number; hint?: string; icon?: React.ReactNode; tone?: Tone; className?: string; onPress?: () => void }) {
  const t = STAT_TONES[tone];
  const inner = (
    <>
      <View className="flex-row items-start justify-between gap-2">
        <Text className="flex-1 text-[12px] font-medium text-slate-500">{label}</Text>
        {icon ? <View className={cn('h-8 w-8 items-center justify-center rounded-lg', t.tile)}>{icon}</View> : null}
      </View>
      <Text className={cn('mt-2 text-[26px] font-bold leading-none text-navy-900', t.value)} style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
      {hint ? <Text className="mt-1.5 text-[11px] text-slate-500" numberOfLines={1}>{hint}</Text> : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} className={cn('flex-1 rounded-card border border-slate-200 bg-white p-3.5 active:bg-slate-50', className)} style={softShadow}>
        {inner}
      </Pressable>
    );
  }
  return <View className={cn('flex-1 rounded-card border border-slate-200 bg-white p-3.5', className)} style={softShadow}>{inner}</View>;
}

export function IconTile({ children, tone = 'teal', size = 'md' }: { children: React.ReactNode; tone?: Tone; size?: 'sm' | 'md' | 'lg' }) {
  const t = STAT_TONES[tone];
  const dims = { sm: 'h-8 w-8 rounded-lg', md: 'h-10 w-10 rounded-xl', lg: 'h-12 w-12 rounded-2xl' }[size];
  return <View className={cn('items-center justify-center', dims, t.tile)}>{children}</View>;
}

export function Segmented<K extends string>({ options, value, onChange, className }: { options: Array<{ key: K; label: string; count?: number }>; value: K; onChange: (key: K) => void; className?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className={className} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            className={cn('flex-row items-center gap-1.5 rounded-full border px-3.5 py-2', active ? 'border-electric-600 bg-electric-600' : 'border-slate-200 bg-white')}
          >
            <Text className={cn('text-[12.5px] font-semibold', active ? 'text-white' : 'text-slate-600')}>{o.label}</Text>
            {typeof o.count === 'number' ? (
              <Text className={cn('text-[11px] font-semibold', active ? 'text-white/80' : 'text-slate-400')} style={{ fontVariant: ['tabular-nums'] }}>{o.count}</Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SearchField({ value, onChangeText, placeholder, className, icon, ...rest }: TextInputProps & { className?: string; icon?: React.ReactNode }) {
  return (
    <View className={cn('h-12 flex-row items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5', className)} style={softShadow}>
      {icon}
      <TextInput
        className="flex-1 text-[14px] text-navy-900"
        placeholderTextColor="#94A3B8"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        {...rest}
      />
    </View>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <View className={cn('rounded-xl bg-slate-200/80', className)} />;
}

export function Avatar({ name, size = 36, tone = 'teal' }: { name: string; size?: number; tone?: Tone }) {
  const initials = name.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  const t = STAT_TONES[tone];
  return (
    <View className={cn('items-center justify-center rounded-xl', t.tile)} style={{ width: size, height: size }}>
      <Text style={{ color: t.icon, fontWeight: '700', fontSize: Math.round(size * 0.36) }}>{initials}</Text>
    </View>
  );
}

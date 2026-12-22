import React from 'react';
import { Pressable, Text, View, type PressableProps, type TextProps, type ViewProps } from 'react-native';

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export function Card({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn('rounded-card border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900', className)} {...props} />;
}

export function Title({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('font-display text-xl text-navy-900 dark:text-white', className)} {...props} />;
}

export function Body({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('font-sans text-sm leading-5 text-slate-600 dark:text-slate-300', className)} {...props} />;
}

export function Label({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('mb-1.5 font-semibold text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400', className)} {...props} />;
}

export function Button({ className, variant = 'primary', ...props }: PressableProps & { className?: string; variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'success' }) {
  const styles = {
    primary: 'bg-electric-600 active:bg-electric-700',
    outline: 'border border-slate-300 bg-white active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900',
    ghost: 'active:bg-slate-100 dark:active:bg-slate-800',
    danger: 'bg-critical active:bg-red-600',
    success: 'bg-emerald-500 active:bg-emerald-600',
  }[variant];
  const text = variant === 'outline' || variant === 'ghost' ? 'text-navy-900 dark:text-white' : 'text-white';
  return (
    <Pressable className={cn('h-12 flex-row items-center justify-center rounded-2xl px-4', styles, className)} {...props}>
      <Text className={cn('font-semibold text-[15px]', text)}>{typeof props.children === 'string' ? props.children : ''}</Text>
    </Pressable>
  );
}

const STATUS_COLORS: Record<string, string> = {
  submitted: 'bg-blue-100 text-blue-700',
  assigned_to_dealership: 'bg-blue-100 text-blue-700',
  acknowledged: 'bg-cyan-100 text-cyan-700',
  inspection_scheduled: 'bg-cyan-100 text-cyan-700',
  under_inspection: 'bg-cyan-100 text-cyan-700',
  in_progress: 'bg-blue-100 text-blue-700',
  awaiting_customer_response: 'bg-amber-100 text-amber-700',
  awaiting_spare_parts: 'bg-amber-100 text-amber-700',
  awaiting_warranty_approval: 'bg-amber-100 text-amber-700',
  escalated_to_manufacturer: 'bg-violet-100 text-violet-700',
  under_manufacturer_review: 'bg-violet-100 text-violet-700',
  manufacturer_approved: 'bg-violet-100 text-violet-700',
  returned_to_dealership: 'bg-blue-100 text-blue-700',
  repair_completed: 'bg-cyan-100 text-cyan-700',
  resolved_by_dealership: 'bg-emerald-100 text-emerald-700',
  resolved_by_manufacturer: 'bg-emerald-100 text-emerald-700',
  awaiting_customer_confirmation: 'bg-emerald-100 text-emerald-700',
  closed: 'bg-emerald-100 text-emerald-700',
  reopened: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-200 text-slate-600',
};

export function StatusPill({ status }: { status: string }) {
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <View className={cn('self-start rounded-full px-2.5 py-1', STATUS_COLORS[status] ?? 'bg-slate-200 text-slate-700')}>
      <Text className="font-semibold text-[11px]">{label}</Text>
    </View>
  );
}

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-slate-200 text-slate-700',
  medium: 'bg-sky-100 text-sky-700',
  high: 'bg-amber-100 text-amber-700',
  critical: 'bg-red-100 text-red-700',
  emergency: 'bg-red-600 text-white',
};

export function PriorityPill({ priority }: { priority: string }) {
  return (
    <View className={cn('self-start rounded-full px-2.5 py-1', PRIORITY_COLORS[priority] ?? 'bg-slate-200')}>
      <Text className="font-semibold text-[11px] uppercase">{priority}</Text>
    </View>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <View className="items-center justify-center rounded-card border border-dashed border-slate-300 bg-slate-50 px-6 py-12 dark:border-slate-700 dark:bg-slate-900">
      <Text className="font-semibold text-base text-navy-900 dark:text-white">{title}</Text>
      {hint ? <Body className="mt-1 text-center">{hint}</Body> : null}
    </View>
  );
}

export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <View className="mb-4 flex-row items-start justify-between">
      <View className="flex-1 pr-3">
        <Title>{title}</Title>
        {subtitle ? <Body className="mt-1">{subtitle}</Body> : null}
      </View>
      {right}
    </View>
  );
}

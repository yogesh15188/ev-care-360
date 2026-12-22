import { BadgeCheck, ShieldCheck, Star } from 'lucide-react';
import { cn, formatNumber, formatRegistration } from '@/lib/utils';
import { useSession } from '@/lib/selectors';
import { vehicleImage } from '@/lib/vehicleImages';
import type { Vehicle } from '@/lib/types';

/** Kept for backwards compatibility with older imports. */
export function EvSilhouette({ className }: { className?: string }) {
  return <span className={cn('hidden', className)} />;
}

/**
 * Vehicle card — studio photography first.
 * The customer's registered model resolves to its own studio image; a soft
 * platinum stage keeps the composition grounded in light and dark themes.
 */
export function VehicleCard({ vehicle, onClick, className, compact = false }: { vehicle: Vehicle; onClick?: () => void; className?: string; compact?: boolean }) {
  const { db } = useSession();
  const model = db.models.find((m) => m.id === vehicle.model_id);
  const variant = db.variants.find((v) => v.id === vehicle.variant_id);
  const image = vehicleImage(model?.slug);
  const warrantyActive = vehicle.warranty_status === 'active' || vehicle.warranty_status === 'extended';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        'group relative w-full overflow-hidden rounded-[14px] border border-border bg-card text-left shadow-soft transition-all duration-200',
        onClick && 'hover:-translate-y-px hover:border-foreground/15 hover:shadow-lift',
        className,
      )}
    >
      {/* Studio photograph */}
      <div className={cn('relative overflow-hidden bg-[#EEF1F5] dark:bg-[#1E232B]', compact ? 'aspect-[16/9]' : 'aspect-[16/10]')}>
        {image ? (
          <img
            src={image}
            alt={`${model?.name ?? 'Electric vehicle'} in a studio`}
            className="absolute inset-0 h-full w-full scale-[1.05] object-cover transition-transform duration-300 group-hover:scale-[1.08]"
            loading="lazy"
            decoding="async"
            width={1280}
            height={854}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-display text-[22px] font-semibold tracking-[-0.02em] text-muted-foreground/50">{model?.name ?? 'EV'}</span>
          </div>
        )}

        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className="reg-plate text-[11px] shadow-soft">{formatRegistration(vehicle.registration_number)}</span>
          <div className="flex flex-col items-end gap-1">
            {vehicle.is_primary && (
              <span className="inline-flex items-center gap-1 rounded-[7px] border border-border bg-card/90 px-2 py-[3px] text-[10.5px] font-medium text-foreground backdrop-blur">
                <Star className="size-3 fill-current" /> Primary
              </span>
            )}
            {vehicle.verification_status === 'verified' && (
              <span className="inline-flex items-center gap-1 rounded-[7px] border border-border bg-card/90 px-2 py-[3px] text-[10.5px] font-medium text-foreground backdrop-blur">
                <BadgeCheck className="size-3 text-[hsl(var(--success))]" /> Verified
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Identity */}
      <div className="px-4 pb-3 pt-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-[16px] font-semibold tracking-[-0.015em] text-foreground">{model?.name ?? 'Electric Vehicle'}</p>
            <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{variant?.name ?? 'Variant pending'} · {vehicle.colour ?? 'Colour not set'}</p>
          </div>
          <span className={cn('mt-0.5 shrink-0 text-[11.5px] font-medium', warrantyActive ? 'text-[hsl(var(--success))]' : 'text-muted-foreground')}>
            {warrantyActive ? 'Warranty active' : vehicle.warranty_status === 'expired' ? 'Warranty expired' : 'Warranty unknown'}
          </span>
        </div>

        <div className={cn('mt-3 grid grid-cols-3 divide-x divide-border border-t border-border/80 pt-3', compact ? 'text-[11.5px]' : 'text-[12px]')}>
          <div className="pr-2">
            <p className="text-muted-foreground">Odometer</p>
            <p className="mt-0.5 font-medium tabular-nums text-foreground">{formatNumber(vehicle.odometer_km)} km</p>
          </div>
          <div className="px-2">
            <p className="text-muted-foreground">Battery</p>
            <p className="mt-0.5 font-medium text-foreground">{vehicle.battery_capacity_kwh ? `${vehicle.battery_capacity_kwh} kWh` : '—'}</p>
          </div>
          <div className="pl-2">
            <p className="text-muted-foreground">Ownership</p>
            <p className="mt-0.5 flex items-center gap-1 font-medium text-foreground"><ShieldCheck className="size-3 text-muted-foreground" /> {vehicle.warranty_expiry_date ? new Date(vehicle.warranty_expiry_date).getFullYear() : '—'}</p>
          </div>
        </div>
      </div>
    </button>
  );
}

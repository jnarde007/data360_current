import { Check } from 'lucide-react';

interface Props {
  network: string;
  size: string;
  price: string;
  active: boolean;
  onClick: () => void;
}

type NetworkKey = 'MTN' | 'Telecel' | 'AirtelTigo';

function resolveNetwork(net: string): NetworkKey {
  const upper = (net || '').toUpperCase();
  // Check AirtelTigo / AT first because "AIRTELTIGO" contains "TEL"
  if (upper.includes('AIR') || upper.startsWith('AT') || upper === 'ATL') return 'AirtelTigo';
  if (upper.includes('TELE') || upper.includes('VODA')) return 'Telecel';
  return 'MTN';
}

const TILE_STYLES: Record<
  NetworkKey,
  {
    bgGradient: string;
    borderInactive: string;
    borderActive: string;
    badgeActive: string;
    badgeInactive: string;
    priceText: string;
  }
> = {
  MTN: {
    bgGradient: 'from-amber-500/[0.08] to-card',
    borderInactive: 'border-amber-500/25 hover:border-amber-500/50 hover:shadow-2xs',
    borderActive: 'border-amber-500 ring-2 ring-amber-500/40 shadow-[0_4px_14px_-2px_rgba(245,158,11,0.3)]',
    badgeActive: 'bg-amber-500 text-amber-950 font-bold',
    badgeInactive: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
    priceText: 'text-amber-700 dark:text-amber-400',
  },
  Telecel: {
    bgGradient: 'from-red-500/[0.07] to-card',
    borderInactive: 'border-red-500/25 hover:border-red-500/50 hover:shadow-2xs',
    borderActive: 'border-red-600 ring-2 ring-red-500/40 shadow-[0_4px_14px_-2px_rgba(225,29,72,0.3)]',
    badgeActive: 'bg-red-600 text-white font-bold',
    badgeInactive: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/25',
    priceText: 'text-red-600 dark:text-red-400',
  },
  AirtelTigo: {
    bgGradient: 'from-blue-500/[0.07] to-card',
    borderInactive: 'border-blue-500/25 hover:border-blue-500/50 hover:shadow-2xs',
    borderActive: 'border-blue-600 ring-2 ring-blue-500/40 shadow-[0_4px_14px_-2px_rgba(37,99,235,0.3)]',
    badgeActive: 'bg-blue-600 text-white font-bold',
    badgeInactive: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25',
    priceText: 'text-blue-600 dark:text-blue-400',
  },
};

export function BundleTile({ network, size, price, active, onClick }: Props) {
  const netKey = resolveNetwork(network);
  const theme = TILE_STYLES[netKey];

  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`relative group overflow-hidden flex flex-col justify-between rounded-2xl p-2.5 sm:p-3 transition-all duration-150 active:scale-[0.98] text-left border bg-gradient-to-b ${theme.bgGradient} ${
        active
          ? `${theme.borderActive} scale-[1.02]`
          : `${theme.borderInactive} hover:-translate-y-0.5`
      }`}
    >
      <div className="flex items-center justify-between gap-1 w-full">
        <span className="text-sm sm:text-base font-display font-extrabold text-foreground tracking-tight leading-tight">
          {size}
        </span>
        {active ? (
          <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 shadow-2xs ${theme.badgeActive}`}>
            <Check className="w-2.5 h-2.5" strokeWidth={3} />
          </span>
        ) : (
          <span className={`text-[8px] font-semibold uppercase tracking-wider px-1 py-0.5 rounded-full border shrink-0 leading-none ${theme.badgeInactive}`}>
            No Exp
          </span>
        )}
      </div>

      <div className="mt-2 pt-1.5 border-t border-border/40 flex items-center justify-between gap-1 w-full">
        <span className="text-[9px] text-muted-foreground font-medium">Price</span>
        <span className={`text-xs sm:text-sm font-bold tracking-tight ${theme.priceText}`}>
          {price}
        </span>
      </div>
    </button>
  );
}

import { Check } from 'lucide-react';
import { getNetworkTile } from '@/lib/network-colors';

interface Props {
  network: string;
  size: string;
  price: string;
  active: boolean;
  onClick: () => void;
  outOfStock?: boolean;
}

export function BundleTile({ network, size, price, active, onClick, outOfStock }: Props) {
  return (
    <button
      type="button"
      role="radio"
      disabled={outOfStock}
      aria-checked={active}
      aria-disabled={outOfStock}
      onClick={outOfStock ? undefined : onClick}
      className={`relative overflow-hidden flex flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-3 text-white transition-all duration-150 ${getNetworkTile(network)} ${
        outOfStock
          ? 'opacity-40 grayscale-[40%] cursor-not-allowed'
          : active
          ? 'ring-2 ring-offset-2 ring-offset-background ring-foreground/70 scale-[1.03]'
          : 'opacity-90 hover:opacity-100 hover:-translate-y-0.5 active:scale-[0.97]'
      }`}
    >
      <span className="pointer-events-none absolute -top-6 -right-6 w-14 h-14 rounded-full bg-white/15" />
      {outOfStock && (
        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider rounded-md bg-destructive text-destructive-foreground shadow-sm">
          Sold Out
        </span>
      )}
      {!outOfStock && active && (
        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white/90 flex items-center justify-center">
          <Check className="w-3 h-3 text-foreground" strokeWidth={3} />
        </span>
      )}
      <span className="relative text-base font-extrabold tracking-tight drop-shadow-sm">{size}</span>
      <span className="relative text-[11px] font-semibold text-white/90">
        {outOfStock ? 'Out of Stock' : price}
      </span>
    </button>
  );
}

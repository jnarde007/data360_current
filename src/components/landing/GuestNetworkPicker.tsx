import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { ArrowRight, ChevronRight, Search } from 'lucide-react';

import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';
import waecCheckerBanner from '@/assets/waec-checker.png';
import mtnAfaBanner from '@/assets/mtn-afa.png';

interface PriceItem {
  size: string;
  price: number;
  network: string;
}

const NETWORKS = [
  { id: 'MTN', name: 'MTN', logo: mtnLogo, theme: 'mtn' },
  { id: 'Telecel', name: 'Telecel', logo: telecelLogo, theme: 'telecel' },
  { id: 'AT', name: 'AirtelTigo', logo: atLogo, theme: 'at' },
] as const;

type NetworkId = typeof NETWORKS[number]['id'];

const NETWORK_THEMES: Record<NetworkId, {
  activeTab: string;
  cardBg: string;
  cardBorder: string;
  badge: string;
  priceColor: string;
  btnHover: string;
}> = {
  MTN: {
    activeTab: 'bg-amber-400 text-amber-950 shadow-xs font-semibold',
    cardBg: 'bg-amber-500/[0.04] dark:bg-amber-500/[0.03]',
    cardBorder: 'border-amber-400/30 dark:border-amber-500/20 hover:border-amber-400/60',
    badge: 'bg-amber-400/15 text-amber-800 dark:text-amber-300 border-amber-400/30',
    priceColor: 'text-amber-700 dark:text-amber-300',
    btnHover: 'group-hover:bg-amber-500 group-hover:text-white',
  },
  Telecel: {
    activeTab: 'bg-red-500 text-white shadow-xs font-semibold',
    cardBg: 'bg-red-500/[0.04] dark:bg-red-500/[0.03]',
    cardBorder: 'border-red-500/30 dark:border-red-500/20 hover:border-red-500/60',
    badge: 'bg-red-500/15 text-red-800 dark:text-red-300 border-red-500/30',
    priceColor: 'text-red-700 dark:text-red-300',
    btnHover: 'group-hover:bg-red-500 group-hover:text-white',
  },
  AT: {
    activeTab: 'bg-blue-600 text-white shadow-xs font-semibold',
    cardBg: 'bg-blue-500/[0.04] dark:bg-blue-500/[0.03]',
    cardBorder: 'border-blue-500/30 dark:border-blue-500/20 hover:border-blue-500/60',
    badge: 'bg-blue-500/15 text-blue-800 dark:text-blue-300 border-blue-500/30',
    priceColor: 'text-blue-700 dark:text-blue-300',
    btnHover: 'group-hover:bg-blue-600 group-hover:text-white',
  },
};

function parseSizeGB(size: string): number {
  const match = size.match(/^([\d.]+)\s*(GB|MB)?$/i);
  if (!match) return 999;
  const val = parseFloat(match[1]);
  const unit = (match[2] || 'GB').toUpperCase();
  return unit === 'MB' ? val / 1024 : val;
}

function formatSize(size: string): string {
  const upper = size.toUpperCase().trim();
  if (upper.endsWith('GB') || upper.endsWith('MB')) return upper;
  return `${upper} GB`;
}

export default function GuestNetworkPicker() {
  const [selectedNetwork, setSelectedNetwork] = useState<NetworkId>('MTN');
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const refCode = searchParams.get('ref');

  useEffect(() => {
    supabase
      .from('public_price_items')
      .select('size, price, network')
      .eq('product', 'Data')
      .order('price', { ascending: true })
      .then(({ data }) => {
        if (data) {
          const clean = data.filter((item) => {
            const lower = (item.size || '').toLowerCase();
            return !lower.includes('registration') && !lower.includes('afa') && !lower.includes('per');
          });
          setPrices(clean);
        }
        setLoading(false);
      });
  }, []);

  const activeTheme = NETWORK_THEMES[selectedNetwork];

  const networkBundles = prices
    .filter((p) => p.network === selectedNetwork)
    .sort((a, b) => parseSizeGB(a.size) - parseSizeGB(b.size))
    .slice(0, 6);

  const getGuestBuyUrl = (size: string) => {
    const params = new URLSearchParams();
    params.set('network', selectedNetwork);
    params.set('bundle', size);
    if (refCode) params.set('ref', refCode);
    return `/guest-buy?${params.toString()}`;
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-8">
      {/* Network Tabs & Live Bundle Grid */}
      <div className="p-4 sm:p-6 rounded-2xl border border-border/70 bg-card/60 backdrop-blur-xs shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
              Instant Data Bundles
            </h2>
            <p className="text-xs text-muted-foreground">
              Select your network and pick a bundle for instant MoMo delivery
            </p>
          </div>

          {/* Network Selector Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-muted/50 border border-border/50 max-w-xs w-full">
            {NETWORKS.map((net) => {
              const isActive = selectedNetwork === net.id;
              return (
                <button
                  key={net.id}
                  type="button"
                  onClick={() => setSelectedNetwork(net.id)}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${
                    isActive
                      ? NETWORK_THEMES[net.id].activeTab
                      : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                  }`}
                >
                  <img src={net.logo} alt={net.name} className="w-3.5 h-3.5 object-contain rounded-xs" />
                  <span>{net.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Bundles Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 py-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-muted/40 animate-pulse border border-border/40" />
            ))}
          </div>
        ) : networkBundles.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No live data packages currently available for {selectedNetwork}.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
            {networkBundles.map((b) => (
              <Link
                key={b.size}
                to={getGuestBuyUrl(b.size)}
                className={`group relative flex flex-col justify-between p-3 rounded-xl border transition-all duration-150 ${activeTheme.cardBg} ${activeTheme.cardBorder} hover:shadow-xs`}
              >
                <div className="flex items-start justify-between gap-1.5 mb-1.5">
                  <span className="text-sm sm:text-base font-black text-foreground tracking-tight">
                    {formatSize(b.size)}
                  </span>
                  <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-sm border ${activeTheme.badge}`}>
                    No Expiry
                  </span>
                </div>

                <div className="flex items-center justify-between mt-auto pt-1">
                  <span className={`text-xs sm:text-sm font-bold ${activeTheme.priceColor}`}>
                    GH₵ {b.price.toFixed(2)}
                  </span>
                  <span className="text-[11px] font-semibold text-muted-foreground group-hover:text-foreground inline-flex items-center gap-0.5">
                    Buy
                    <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Footer Link to All Network Packages */}
        <div className="mt-4 pt-3 border-t border-border/40 flex items-center justify-between text-xs">
          <span className="text-muted-foreground text-[11px]">
            Showing most popular {selectedNetwork} bundles
          </span>
          <Link
            to={getGuestBuyUrl('')}
            className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            View all {selectedNetwork} packages
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Track Guest Order Button */}
      <div className="flex justify-center">
        <Link
          to="/guest/track"
          className="inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold rounded-xl border border-border/80 bg-background text-foreground hover:bg-muted/50 transition-colors shadow-2xs"
        >
          <Search className="w-3.5 h-3.5 text-muted-foreground" />
          Track Guest Transaction
        </Link>
      </div>

      {/* Other Services: WAEC Result Checker & MTN AFA Registration */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="h-px flex-1 bg-border/60" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-2">
            Other Services
          </span>
          <div className="h-px flex-1 bg-border/60" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* WAEC Result Checker Card */}
          <Link
            to={refCode ? `/checker?ref=${refCode}` : '/checker'}
            className="group flex flex-col rounded-2xl border border-border/70 bg-card hover:border-blue-500/40 hover:shadow-xs transition-all duration-150 overflow-hidden"
          >
            <div className="w-full h-28 sm:h-32 bg-amber-50 dark:bg-slate-900/60 flex items-center justify-center p-3 border-b border-border/50">
              <img
                src={waecCheckerBanner}
                alt="WAEC Results Checker"
                className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-102"
              />
            </div>

            <div className="p-4 flex flex-col flex-1 justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <h3 className="text-sm font-bold text-foreground tracking-tight">
                    WAEC Results Checker
                  </h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                    Instant SMS
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Buy and check your BECE and WASSCE results instantly. Your serial number and PIN are delivered to you via SMS.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <span>Buy Checker PINs</span>
                <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </div>
          </Link>

          {/* MTN AFA Registration Card */}
          <Link
            to={refCode ? `/afa?ref=${refCode}` : '/afa'}
            className="group flex flex-col rounded-2xl border border-border/70 bg-card hover:border-amber-400/50 hover:shadow-xs transition-all duration-150 overflow-hidden"
          >
            <div className="w-full h-28 sm:h-32 bg-amber-400/15 dark:bg-amber-500/10 flex items-center justify-center p-3 border-b border-border/50">
              <img
                src={mtnAfaBanner}
                alt="MTN AFA Registration"
                className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-102"
              />
            </div>

            <div className="p-4 flex flex-col flex-1 justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <h3 className="text-sm font-bold text-foreground tracking-tight">
                    MTN AFA Registration
                  </h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-900 dark:text-amber-300 border border-amber-400/30">
                    Call & Data
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Register your MTN number and enjoy talking to your loved ones and family with affordable rates.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <span>Register Your Number</span>
                <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}

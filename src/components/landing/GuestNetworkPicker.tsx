import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Search, Loader2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';

const WAEC_LOGO = 'https://id-preview--fa3e733e-63a0-45a2-8bca-bf8ffb1c8790.lovable.app/__l5e/assets-v1/06dfaa21-b874-4fe2-ab51-3dcb7575d6c7/waec-checker.png';
const MTN_AFA_LOGO = 'https://id-preview--fa3e733e-63a0-45a2-8bca-bf8ffb1c8790.lovable.app/__l5e/assets-v1/37fc809d-89ea-4692-81f9-1419e2b8f9ab/mtn-afa.png';

const fadeUp = { hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } };
const stagger = { visible: { transition: { staggerChildren: 0.04 } } };

type NetworkKey = 'MTN' | 'Telecel' | 'AirtelTigo';

interface PriceItem {
  size: string;
  price: number;
  network: string;
}

const NETWORKS: { key: NetworkKey; name: string; logo: string }[] = [
  { key: 'MTN', name: 'MTN', logo: mtnLogo },
  { key: 'Telecel', name: 'Telecel', logo: telecelLogo },
  { key: 'AirtelTigo', name: 'AirtelTigo', logo: atLogo },
];

const NETWORK_THEMES: Record<
  NetworkKey,
  {
    activeTab: string;
    cardBg: string;
    cardBorder: string;
    badge: string;
    priceColor: string;
    btnHover: string;
  }
> = {
  MTN: {
    activeTab: 'bg-amber-400 text-amber-950 font-bold shadow-sm',
    cardBg: 'from-amber-500/[0.08] to-card',
    cardBorder: 'border-amber-500/25 hover:border-amber-500/50',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    priceColor: 'text-amber-700 dark:text-amber-300',
    btnHover: 'group-hover:bg-amber-500 group-hover:text-amber-950',
  },
  Telecel: {
    activeTab: 'bg-red-600 text-primary-foreground font-bold shadow-sm',
    cardBg: 'from-red-500/[0.07] to-card',
    cardBorder: 'border-red-500/25 hover:border-red-500/50',
    badge: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
    priceColor: 'text-red-600 dark:text-red-400',
    btnHover: 'group-hover:bg-red-600 group-hover:text-primary-foreground',
  },
  AirtelTigo: {
    activeTab: 'bg-blue-600 text-primary-foreground font-bold shadow-sm',
    cardBg: 'from-blue-500/[0.07] to-card',
    cardBorder: 'border-blue-500/25 hover:border-blue-500/50',
    badge: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
    priceColor: 'text-blue-600 dark:text-blue-400',
    btnHover: 'group-hover:bg-blue-600 group-hover:text-primary-foreground',
  },
};

function parseSizeGB(size: string): number {
  const match = size.match(/([\d.]+)\s*(GB|MB)/i);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  return match[2].toUpperCase() === 'MB' ? val / 1024 : val;
}

function formatSize(s: string) {
  const up = s.toUpperCase().trim();
  return /GB|MB/i.test(up) ? up : `${up} GB`;
}

function matchesNetwork(itemNet: string, targetNet: NetworkKey): boolean {
  const i = itemNet.toLowerCase().trim();
  const t = targetNet.toLowerCase().trim();
  if (t === 'airteltigo') {
    return i === 'airteltigo' || i === 'at' || i === 'atl';
  }
  return i === t;
}

export default function GuestNetworkPicker({ affiliateCode }: { affiliateCode: string }) {
  const [activeNetwork, setActiveNetwork] = useState<NetworkKey>('MTN');
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('public_price_items' as any)
      .select('size, price, network, product')
      .eq('product', 'Data')
      .then(({ data }) => {
        if (data) {
          setPrices(
            (data as any[])
              .filter((d) => d.size && d.price != null && d.network)
              .map((d) => ({
                size: String(d.size),
                price: Number(d.price),
                network: String(d.network),
              }))
          );
        }
        setLoading(false);
      });
  }, []);

  const currentBundles = useMemo(() => {
    return prices
      .filter((p) => {
        if (!matchesNetwork(p.network, activeNetwork)) return false;
        const s = p.size.toLowerCase();
        if (s.includes('registration') || s.includes('afa') || s.includes('per')) return false;
        return parseSizeGB(p.size) > 0;
      })
      .sort((a, b) => parseSizeGB(a.size) - parseSizeGB(b.size))
      .slice(0, 6);
  }, [prices, activeNetwork]);

  const theme = NETWORK_THEMES[activeNetwork];

  const resolveTargetNetwork = () => {
    const match = prices.find((p) => matchesNetwork(p.network, activeNetwork));
    return match ? match.network : activeNetwork;
  };

  const buildBuyLink = (size: string) => {
    const params = new URLSearchParams({ network: resolveTargetNetwork(), bundle: size });
    if (affiliateCode) params.set('ref', affiliateCode);
    return `/guest-buy?${params.toString()}`;
  };

  const viewAllLink = () => {
    const params = new URLSearchParams({ network: resolveTargetNetwork() });
    if (affiliateCode) params.set('ref', affiliateCode);
    return `/guest-buy?${params.toString()}`;
  };

  return (
    <section className="relative px-3 sm:px-4 max-w-4xl mx-auto -mt-2 pb-6">
      <div className="rounded-3xl border border-border/80 bg-card/60 backdrop-blur-md p-3.5 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3 px-0.5">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-foreground tracking-tight">
              Instant Data Bundles
            </h2>
            <p className="text-[11px] sm:text-xs text-muted-foreground">
              Select a network and package for automated delivery
            </p>
          </div>
        </div>

        {/* Network Selection Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-muted/60 rounded-2xl mb-4 border border-border/50">
          {NETWORKS.map((net) => {
            const isActive = activeNetwork === net.key;
            return (
              <button
                key={net.key}
                type="button"
                onClick={() => setActiveNetwork(net.key)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs transition-all duration-150 ${
                  isActive
                    ? NETWORK_THEMES[net.key].activeTab
                    : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                }`}
              >
                <img src={net.logo} alt={net.name} className="w-4 h-4 rounded-full object-contain shrink-0" />
                <span className="truncate">{net.name}</span>
              </button>
            );
          })}
        </div>

        {/* Live Bundles Grid */}
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Loading packages...</span>
          </div>
        ) : currentBundles.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No active bundles found for {activeNetwork}.
          </div>
        ) : (
          <motion.div
            key={activeNetwork}
            variants={stagger}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5"
          >
            {currentBundles.map((item) => (
              <motion.div key={`${item.network}-${item.size}`} variants={fadeUp}>
                <Link
                  to={buildBuyLink(item.size)}
                  className={`group relative flex flex-col justify-between p-3 sm:p-3.5 rounded-2xl bg-gradient-to-b ${theme.cardBg} border ${theme.cardBorder} hover:shadow-md hover:-translate-y-0.5 transition-all h-full`}
                >
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="font-extrabold text-sm sm:text-base text-foreground tracking-tight">
                      {formatSize(item.size)}
                    </span>
                    <span
                      className={`text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${theme.badge} shrink-0`}
                    >
                      No Expiry
                    </span>
                  </div>

                  <div className="flex items-end justify-between gap-1 pt-1 border-t border-border/40">
                    <div>
                      <span className="text-[10px] text-muted-foreground block -mb-0.5">Price</span>
                      <span className={`text-xs sm:text-sm font-bold ${theme.priceColor}`}>
                        GH₵ {item.price.toFixed(2)}
                      </span>
                    </div>

                    <span
                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-card border border-border flex items-center justify-center text-foreground shrink-0 ${theme.btnHover} transition-colors shadow-2xs`}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        )}

        {/* View all packages link */}
        <div className="text-center mt-3">
          <Link
            to={viewAllLink()}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            View all {activeNetwork} packages <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {/* Track Guest Order Button */}
        <div className="text-center mt-4">
          <Link to="/guest/track">
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-4 text-xs font-medium border-border bg-card text-foreground hover:bg-muted rounded-xl"
            >
              <Search className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
              Track Guest Transaction
            </Button>
          </Link>
        </div>

        {/* Other services */}
        <div className="mt-8">
          <div className="flex items-center gap-3 mb-4">
            <span className="h-px flex-1 bg-border" />
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
              Other Services
            </h3>
            <span className="h-px flex-1 bg-border" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            {/* Result Checker Card */}
            <Link to="/guest/checker" className="block group">
              <div className="h-full flex flex-col rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-lg transition-all p-4 sm:p-5">
                {/* Banner with WAEC Logo on Left & Student Photo on Right */}
                <div className="w-full h-28 sm:h-32 rounded-xl bg-gradient-to-r from-blue-950/10 via-sky-500/5 to-muted/40 border border-border/60 flex items-center justify-between p-3 mb-4 overflow-hidden relative">
                  <div className="h-full max-h-20 flex items-center shrink-0 z-10 pl-1">
                    <img
                      src={WAEC_LOGO}
                      alt="WAEC Results Checker"
                      className="h-full max-h-16 sm:max-h-20 object-contain group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>

                  <div className="h-full flex items-center shrink-0 pr-1">
                    <img
                      src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=300&q=80"
                      alt="Students smiling"
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-border/60 shadow-xs group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                </div>

                <div className="flex-1 flex flex-col">
                  <h4 className="text-base sm:text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                    Result Checker
                  </h4>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mt-2">
                    Buy your BECE or WASSCE result checker instantly. Your serial number and PIN will be sent directly to you by SMS.
                  </p>

                  <div className="mt-4 pt-4 border-t border-border/50">
                    <span className="text-xs font-semibold text-primary inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Buy Checker PINs <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            </Link>

            {/* MTN AFA Registration Card */}
            <Link
              to={affiliateCode ? `/guest/afa?ref=${encodeURIComponent(affiliateCode)}` : '/guest/afa'}
              className="block group"
            >
              <div className="h-full flex flex-col rounded-2xl bg-card border border-border hover:border-amber-400/50 hover:shadow-lg transition-all p-4 sm:p-5">
                {/* Banner with MTN AFA Logo on Left & Happy Phone Call on Right */}
                <div className="w-full h-28 sm:h-32 rounded-xl bg-gradient-to-r from-amber-500/15 via-amber-400/10 to-muted/40 border border-amber-400/30 flex items-center justify-between p-3 mb-4 overflow-hidden relative">
                  <div className="h-full max-h-20 flex items-center shrink-0 z-10 pl-1">
                    <img
                      src={MTN_AFA_LOGO}
                      alt="MTN AFA Registration"
                      className="h-full max-h-16 sm:max-h-20 object-contain group-hover:scale-105 transition-transform duration-300 drop-shadow-xs"
                    />
                  </div>

                  <div className="h-full flex items-center shrink-0 pr-1">
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80"
                      alt="Person happy on call"
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-amber-400/40 shadow-xs group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                </div>

                <div className="flex-1 flex flex-col">
                  <h4 className="text-base sm:text-lg font-bold text-foreground group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    MTN AFA Registration
                  </h4>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mt-2">
                    Register your MTN number for AFA and enjoy great value on data and calls while staying connected with family, friends, and loved ones.
                  </p>

                  <div className="mt-4 pt-4 border-t border-border/50">
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Register MTN Number <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

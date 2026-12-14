import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Search, Loader2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';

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
    activeTab: 'bg-red-600 text-white font-bold shadow-sm',
    cardBg: 'from-red-500/[0.07] to-card',
    cardBorder: 'border-red-500/25 hover:border-red-500/50',
    badge: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
    priceColor: 'text-red-600 dark:text-red-400',
    btnHover: 'group-hover:bg-red-600 group-hover:text-white',
  },
  AirtelTigo: {
    activeTab: 'bg-blue-600 text-white font-bold shadow-sm',
    cardBg: 'from-blue-500/[0.07] to-card',
    cardBorder: 'border-blue-500/25 hover:border-blue-500/50',
    badge: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
    priceColor: 'text-blue-600 dark:text-blue-400',
    btnHover: 'group-hover:bg-blue-600 group-hover:text-white',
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

// Crisp official-style WAEC Crest Badge
function WaecBadge() {
  return (
    <div className="w-12 h-12 rounded-xl bg-[#002147] border border-[#d4af37]/40 flex flex-col items-center justify-center shrink-0 shadow-sm relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-[#003366] to-[#001733] opacity-80" />
      <span className="text-[11px] font-extrabold text-[#FFD700] tracking-wider z-10 leading-none">
        WAEC
      </span>
      <span className="text-[7px] font-bold text-white/80 uppercase tracking-widest z-10 mt-0.5">
        GHANA
      </span>
    </div>
  );
}

// Crisp official MTN Badge
function MtnBadge() {
  return (
    <div className="w-12 h-12 rounded-xl bg-[#FFCC00] border border-amber-400 flex items-center justify-center shrink-0 shadow-sm p-1.5">
      <img src={mtnLogo} alt="MTN" className="w-full h-full object-contain" />
    </div>
  );
}

export default function GuestNetworkPicker({ affiliateCode }: { affiliateCode: string }) {
  const [activeNetwork, setActiveNetwork] = useState<NetworkKey>('MTN');
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('public_price_items' as any)
      .select('size, price, network')
      .then(({ data }) => {
        if (data) {
          setPrices(data.filter((d: any) => d.size && d.price != null && d.network) as PriceItem[]);
        }
        setLoading(false);
      });
  }, []);

  const currentBundles = useMemo(() => {
    return prices
      .filter((p) => p.network === activeNetwork)
      .sort((a, b) => parseSizeGB(a.size) - parseSizeGB(b.size))
      .slice(0, 6);
  }, [prices, activeNetwork]);

  const theme = NETWORK_THEMES[activeNetwork];

  const buildBuyLink = (size: string) => {
    const params = new URLSearchParams({ network: activeNetwork, bundle: size });
    if (affiliateCode) params.set('ref', affiliateCode);
    return `/guest-buy?${params.toString()}`;
  };

  const viewAllLink = () => {
    const params = new URLSearchParams({ network: activeNetwork });
    if (affiliateCode) params.set('ref', affiliateCode);
    return `/guest-buy?${params.toString()}`;
  };

  return (
    <section className="px-4 py-3 sm:py-6">
      <div className="container mx-auto max-w-md sm:max-w-3xl">
        {/* Section heading */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          className="text-center mb-4"
        >
          <h2 className="text-base sm:text-lg font-display font-semibold text-foreground">
            Instant Data Bundles
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select a network and package for automated delivery
          </p>
        </motion.div>

        {/* Network Selection Tabs */}
        <div className="flex items-center justify-center p-1 rounded-2xl bg-muted/70 border border-border max-w-xs sm:max-w-sm mx-auto mb-4">
          {NETWORKS.map((net) => {
            const isActive = activeNetwork === net.key;
            return (
              <button
                key={net.key}
                onClick={() => setActiveNetwork(net.key)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs transition-all duration-150 ${
                  isActive
                    ? NETWORK_THEMES[net.key].activeTab
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <img src={net.logo} alt={net.name} className="w-4 h-4 rounded-full object-cover" />
                <span>{net.name}</span>
              </button>
            );
          })}
        </div>

        {/* Live Bundle Cards Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : currentBundles.length === 0 ? (
          <div className="text-center py-8 text-xs text-muted-foreground">
            No active bundles found for {activeNetwork}.
          </div>
        ) : (
          <motion.div
            key={activeNetwork}
            initial="hidden"
            animate="visible"
            variants={stagger}
            className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3"
          >
            {currentBundles.map((item) => (
              <motion.div key={`${item.network}-${item.size}`} variants={fadeUp}>
                <Link
                  to={buildBuyLink(item.size)}
                  className={`group relative flex flex-col justify-between p-3.5 rounded-2xl bg-gradient-to-b ${theme.cardBg} border ${theme.cardBorder} hover:shadow-md hover:-translate-y-0.5 transition-all h-full`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-base sm:text-lg font-display font-extrabold text-foreground leading-none">
                      {formatSize(item.size)}
                    </span>
                    <span
                      className={`text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${theme.badge}`}
                    >
                      No Expiry
                    </span>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-border/40 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-muted-foreground block leading-tight">Price</span>
                      <span className={`text-sm sm:text-base font-bold ${theme.priceColor}`}>
                        GH₵ {item.price.toFixed(2)}
                      </span>
                    </div>

                    <span
                      className={`w-7 h-7 rounded-lg bg-card border border-border flex items-center justify-center text-foreground ${theme.btnHover} transition-colors shadow-2xs`}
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
              className="h-8 px-4 text-xs font-medium border-border bg-card text-foreground hover:bg-muted rounded-lg"
            >
              <Search className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
              Track Guest Transaction
            </Button>
          </Link>
        </div>

        {/* OTHER SERVICES (Taller, Rich WAEC & MTN Brand Cards) */}
        <div className="mt-7">
          <div className="flex items-center gap-3 mb-3">
            <span className="h-px flex-1 bg-border" />
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
              Other Services
            </h3>
            <span className="h-px flex-1 bg-border" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Result Checker Card */}
            <Link to="/guest/checker" className="block group">
              <div className="h-full flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-card border border-border hover:border-primary/40 hover:shadow-md transition-all">
                <WaecBadge />
                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-foreground">Result Checker</span>
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">
                      SMS Delivery
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    BECE & WASSCE (School & Private)
                  </p>
                  <span className="text-xs font-semibold text-primary inline-flex items-center gap-0.5 mt-1">
                    Buy PINs <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            </Link>

            {/* MTN AFA Registration Card */}
            <Link
              to={affiliateCode ? `/guest/afa?ref=${encodeURIComponent(affiliateCode)}` : '/guest/afa'}
              className="block group"
            >
              <div className="h-full flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-card border border-border hover:border-amber-400/50 hover:shadow-md transition-all">
                <MtnBadge />
                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-foreground">MTN AFA Registration</span>
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Special Rate
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    1GB for GH₵4.50 & cheaper calls
                  </p>
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5 mt-1">
                    Register Now <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

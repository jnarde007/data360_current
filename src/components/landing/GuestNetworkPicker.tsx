import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Search, Loader2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';
import waecCheckerImg from '@/assets/waec-checker.png';
import mtnAfaImg from '@/assets/mtn-afa.png';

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
        if (p.network !== activeNetwork) return false;
        const s = p.size.toLowerCase();
        if (s.includes('registration') || s.includes('afa') || s.includes('per')) return false;
        return parseSizeGB(p.size) > 0;
      })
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
                  className={`group relative flex flex-col justify-between p-3 sm:p-3.5 rounded-2xl bg-gradient-to-b ${theme.cardBg} border ${theme.cardBorder} hover:shadow-md hover:-translate-y-0.5 transition-all h-full`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-base sm:text-lg font-display font-extrabold text-foreground tracking-tight">
                      {formatSize(item.size)}
                    </span>
                    <span
                      className={`text-[8px] sm:text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${theme.badge}`}
                    >
                      No Expiry
                    </span>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-border/40 flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <span className="text-[9px] text-muted-foreground block leading-none">Price</span>
                      <span className={`text-sm sm:text-base font-bold leading-tight ${theme.priceColor}`}>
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
              className="h-8 px-4 text-xs font-medium border-border bg-card text-foreground hover:bg-muted rounded-lg"
            >
              <Search className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
              Track Guest Transaction
            </Button>
          </Link>
        </div>

        {/* OTHER SERVICES (Taller, Rich WAEC & MTN Brand Cards with Uploaded Images) */}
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
              <div className="h-full flex flex-col justify-between rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-lg transition-all p-4 sm:p-5">
                {/* Visual Header with Uploaded WAEC Graphic */}
                <div className="w-full h-28 sm:h-32 rounded-xl bg-[#faf7ef] dark:bg-[#1a1f2c] border border-border/50 flex items-center justify-center p-2.5 mb-3.5 overflow-hidden">
                  <img
                    src={waecCheckerImg}
                    alt="WAEC Results Checker"
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                </div>

                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                      <span className="text-base sm:text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                        Result Checker
                      </span>
                      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 shrink-0">
                        Instant SMS
                      </span>
                      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                        BECE & WASSCE
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Check BECE & WASSCE results instantly. Serial and PIN delivered via SMS and displayed on screen.
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between">
                    <span className="text-xs font-semibold text-primary inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Buy Checker PINs <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground">
                      Official WAEC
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
              <div className="h-full flex flex-col justify-between rounded-2xl bg-card border border-border hover:border-amber-400/50 hover:shadow-lg transition-all p-4 sm:p-5">
                {/* Visual Header with Uploaded MTN AFA Graphic */}
                <div className="w-full h-28 sm:h-32 rounded-xl bg-amber-400/15 dark:bg-amber-950/30 border border-amber-400/30 flex items-center justify-center p-3 mb-3.5 overflow-hidden">
                  <img
                    src={mtnAfaImg}
                    alt="MTN AFA Registration"
                    className="h-full max-h-24 object-contain group-hover:scale-105 transition-transform duration-300 drop-shadow-xs"
                  />
                </div>

                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                      <span className="text-base sm:text-lg font-bold text-foreground group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                        MTN AFA Registration
                      </span>
                      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                        1GB = GH₵ 4.50
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Register your MTN number for the AFA scheme to unlock 1GB data at GH₵4.50 and heavily discounted call rates.
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Register Number <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground">
                      Member Rate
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

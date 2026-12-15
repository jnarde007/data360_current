import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Search, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';

const WAEC_FALLBACK = 'https://id-preview--fa3e733e-63a0-45a2-8bca-bf8ffb1c8790.lovable.app/__l5e/assets-v1/06dfaa21-b874-4fe2-ab51-3dcb7575d6c7/waec-checker.png';
const MTN_AFA_FALLBACK = 'https://id-preview--fa3e733e-63a0-45a2-8bca-bf8ffb1c8790.lovable.app/__l5e/assets-v1/37fc809d-89ea-4692-81f9-1419e2b8f9ab/mtn-afa.png';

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

function matchesNetwork(itemNet: string, target: string): boolean {
  const a = (itemNet || '').toLowerCase().trim();
  const b = (target || '').toLowerCase().trim();
  if (b === 'airteltigo' || b === 'at') {
    return a === 'airteltigo' || a === 'at' || a === 'atl';
  }
  return a === b;
}

export default function GuestNetworkPicker({ affiliateCode }: { affiliateCode: string }) {
  const [activeNetwork, setActiveNetwork] = useState<NetworkKey>('MTN');
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('public_price_items' as any)
      .select('size, price, network, product, is_available')
      .eq('product', 'Data')
      .then(({ data }) => {
        if (data) {
          setPrices(
            (data as any[])
              .filter((d) => d.size && d.price != null && d.network && d.is_available !== false)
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
        <div className="grid grid-cols-3 gap-2 p-1 bg-muted/60 dark:bg-muted/30 rounded-2xl border border-border/60 mb-5">
          {NETWORKS.map((net) => {
            const isActive = activeNetwork === net.key;
            return (
              <button
                key={net.key}
                type="button"
                onClick={() => setActiveNetwork(net.key)}
                className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ${
                  isActive
                    ? theme.activeTab
                    : 'text-muted-foreground hover:text-foreground hover:bg-card/60'
                }`}
              >
                <img src={net.logo} alt={net.name} className="w-5 h-5 object-contain rounded-full shrink-0" />
                <span>{net.name}</span>
              </button>
            );
          })}
        </div>

        {/* Live Bundles Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            <span className="text-xs">Loading live bundle rates...</span>
          </div>
        ) : currentBundles.length === 0 ? (
          <div className="text-center py-10 bg-card/60 rounded-2xl border border-border p-6">
            <p className="text-sm font-medium text-muted-foreground">
              No active {activeNetwork} bundles available right now.
            </p>
            <Link to={viewAllLink()} className="inline-block mt-3">
              <Button size="sm" variant="outline" className="text-xs">
                Check {activeNetwork} Portal
              </Button>
            </Link>
          </div>
        ) : (
          <motion.div
            key={activeNetwork}
            initial="hidden"
            animate="visible"
            variants={stagger}
            className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3"
          >
            {currentBundles.map((b) => (
              <motion.div key={`${activeNetwork}-${b.size}`} variants={fadeUp}>
                <Link to={buildBuyLink(b.size)} className="block group">
                  <div
                    className={`h-full p-3.5 sm:p-4 rounded-2xl bg-gradient-to-b ${theme.cardBg} border ${theme.cardBorder} transition-all duration-200 group-hover:scale-[1.02] group-hover:shadow-md flex flex-col justify-between`}
                  >
                    <div className="flex items-start justify-between gap-1 mb-2">
                      <span className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                        {formatSize(b.size)}
                      </span>
                      <span
                        className={`text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded-md border shrink-0 ${theme.badge}`}
                      >
                        No Expiry
                      </span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-border/40 flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-muted-foreground">Price</span>
                        <span className={`text-sm sm:text-base font-extrabold ${theme.priceColor}`}>
                          GH₵ {b.price.toFixed(2)}
                        </span>
                      </div>
                      <span
                        className={`w-7 h-7 rounded-full bg-card border border-border/60 flex items-center justify-center text-muted-foreground transition-colors ${theme.btnHover}`}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        )}

        {/* View All & Track Row */}
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2">
          <Link to={viewAllLink()} className="w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto text-xs font-semibold rounded-xl h-10 px-4 border-border/70 hover:border-primary/50"
            >
              View All {activeNetwork} Packages
              <ChevronRight className="w-3.5 h-3.5 ml-1 text-muted-foreground" />
            </Button>
          </Link>

          <Link to="/guest/track" className="w-full sm:w-auto">
            <Button
              variant="ghost"
              size="sm"
              className="w-full sm:w-auto text-xs text-muted-foreground hover:text-foreground h-10 rounded-xl"
            >
              <Search className="w-3.5 h-3.5 mr-1.5" />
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
                <div className="w-full h-28 sm:h-32 rounded-xl bg-[#fefee9] dark:bg-muted/40 border border-border/50 flex items-center justify-center p-3 mb-4 overflow-hidden">
                  <img
                    src="/images/waec-checker.png"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = WAEC_FALLBACK;
                    }}
                    alt="WAEC Results Checker"
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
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
                <div className="w-full h-28 sm:h-32 rounded-xl bg-[#fdf6e2] dark:bg-amber-950/30 border border-amber-400/30 flex items-center justify-center p-3 mb-4 overflow-hidden">
                  <img
                    src="/images/mtn-afa.png"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = MTN_AFA_FALLBACK;
                    }}
                    alt="MTN AFA Registration"
                    className="h-full max-h-24 object-contain group-hover:scale-105 transition-transform duration-300 drop-shadow-xs"
                  />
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


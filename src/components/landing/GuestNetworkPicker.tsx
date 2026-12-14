import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, Search, GraduationCap, UserPlus, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';

const fadeUp = { hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } };
const stagger = { visible: { transition: { staggerChildren: 0.04 } } };

type NetworkKey = 'MTN' | 'Telecel' | 'AirtelTigo';

interface NetworkTheme {
  key: NetworkKey;
  name: string;
  logo: string;
  logoBg: string;
  activeTab: string;
  cardBg: string;
  cardBorder: string;
  cardHover: string;
  badge: string;
  actionText: string;
  indicatorColor: string;
}

const NETWORK_THEMES: Record<NetworkKey, NetworkTheme> = {
  MTN: {
    key: 'MTN',
    name: 'MTN',
    logo: mtnLogo,
    logoBg: 'bg-yellow-400',
    activeTab: 'bg-amber-400/20 text-amber-900 dark:text-amber-200 border-amber-400/60 shadow-sm',
    cardBg: 'bg-gradient-to-b from-amber-500/[0.08] via-amber-500/[0.02] to-card dark:from-amber-500/[0.12] dark:to-card/90',
    cardBorder: 'border-amber-300/40 dark:border-amber-600/30',
    cardHover: 'hover:border-amber-500/70 hover:shadow-lg hover:shadow-amber-500/5',
    badge: 'bg-amber-500/15 text-amber-900 dark:text-amber-200 border border-amber-400/30',
    actionText: 'text-amber-700 dark:text-amber-400 group-hover:text-amber-600',
    indicatorColor: 'text-amber-600 dark:text-amber-400',
  },
  Telecel: {
    key: 'Telecel',
    name: 'Telecel',
    logo: telecelLogo,
    logoBg: 'bg-red-500',
    activeTab: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/60 shadow-sm',
    cardBg: 'bg-gradient-to-b from-red-500/[0.07] via-red-500/[0.02] to-card dark:from-red-500/[0.12] dark:to-card/90',
    cardBorder: 'border-red-300/40 dark:border-red-600/30',
    cardHover: 'hover:border-red-500/70 hover:shadow-lg hover:shadow-red-500/5',
    badge: 'bg-red-500/15 text-red-800 dark:text-red-200 border border-red-400/30',
    actionText: 'text-red-600 dark:text-red-400 group-hover:text-red-500',
    indicatorColor: 'text-red-600 dark:text-red-400',
  },
  AirtelTigo: {
    key: 'AirtelTigo',
    name: 'AirtelTigo',
    logo: atLogo,
    logoBg: 'bg-blue-600',
    activeTab: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/60 shadow-sm',
    cardBg: 'bg-gradient-to-b from-blue-500/[0.07] via-blue-500/[0.02] to-card dark:from-blue-500/[0.12] dark:to-card/90',
    cardBorder: 'border-blue-300/40 dark:border-blue-600/30',
    cardHover: 'hover:border-blue-500/70 hover:shadow-lg hover:shadow-blue-500/5',
    badge: 'bg-blue-500/15 text-blue-800 dark:text-blue-200 border border-blue-400/30',
    actionText: 'text-blue-600 dark:text-blue-400 group-hover:text-blue-500',
    indicatorColor: 'text-blue-600 dark:text-blue-400',
  },
};

const PROVIDER_LIST: NetworkKey[] = ['MTN', 'Telecel', 'AirtelTigo'];

interface PriceItem {
  id: string;
  network: string;
  product: string;
  size: string;
  price: number;
}

export default function GuestNetworkPicker({ affiliateCode }: { affiliateCode: string }) {
  const [selectedNetwork, setSelectedNetwork] = useState<NetworkKey>('MTN');
  const [priceItems, setPriceItems] = useState<PriceItem[]>([]);
  const [loading, setLoading] = useState(true);

  const theme = NETWORK_THEMES[selectedNetwork];

  useEffect(() => {
    async function loadPrices() {
      try {
        const { data, error } = await supabase
          .from('public_price_items' as any)
          .select('id, network, product, size, price')
          .eq('product', 'Data')
          .order('price', { ascending: true });

        if (!error && data) {
          setPriceItems(
            (data as any[]).map((d) => ({ ...d, price: Number(d.price) }))
          );
        }
      } catch (err) {
        console.error('Failed to load prices on landing', err);
      } finally {
        setLoading(false);
      }
    }
    loadPrices();
  }, []);

  const buildLink = (network: string, bundleSize?: string) => {
    const params = new URLSearchParams({ network });
    if (bundleSize) params.set('bundle', bundleSize);
    if (affiliateCode) params.set('ref', affiliateCode);
    return `/guest-buy?${params.toString()}`;
  };

  // Top 6 most popular sizes for the selected network
  const currentBundles = useMemo(() => {
    return priceItems
      .filter((p) => p.network.toLowerCase() === selectedNetwork.toLowerCase())
      .slice(0, 6);
  }, [priceItems, selectedNetwork]);

  return (
    <section className="px-4 py-2 sm:py-4">
      <div className="container mx-auto max-w-md sm:max-w-3xl">
        {/* Clean, uncrowded section heading */}
        <div className="text-center mb-4">
          <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground tracking-tight">
            Select Your Network
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Instant Mobile Money checkout. No account required.
          </p>
        </div>

        {/* Network Selector Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-muted/50 border border-border/80 mb-3.5">
          {PROVIDER_LIST.map((key) => {
            const item = NETWORK_THEMES[key];
            const isSelected = selectedNetwork === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedNetwork(key)}
                className={`flex items-center justify-center gap-2 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  isSelected
                    ? item.activeTab
                    : 'text-muted-foreground hover:text-foreground hover:bg-card/50'
                }`}
              >
                <div className={`w-5 h-5 rounded-md ${item.logoBg} flex items-center justify-center shrink-0`}>
                  <img src={item.logo} alt={item.name} className="w-3.5 h-3.5 rounded object-cover" />
                </div>
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        {/* Themed Bundles Container */}
        <div className="rounded-2xl border border-border/70 bg-card/40 backdrop-blur-sm p-3.5 sm:p-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin mb-2 text-primary" />
              <p className="text-xs">Loading live bundle rates...</p>
            </div>
          ) : currentBundles.length > 0 ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedNetwork}
                initial="hidden"
                animate="visible"
                exit="hidden"
                variants={stagger}
                className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
              >
                {currentBundles.map((b) => (
                  <motion.div key={b.id} variants={fadeUp}>
                    <Link
                      to={buildLink(selectedNetwork, b.size)}
                      className={`group flex flex-col justify-between p-3.5 rounded-xl border transition-all duration-200 ${theme.cardBg} ${theme.cardBorder} ${theme.cardHover}`}
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-lg font-black text-foreground tracking-tight">
                          {b.size}
                        </span>
                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${theme.badge}`}>
                          No Expiry
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between pt-1 border-t border-border/30">
                        <div>
                          <span className="text-xs text-muted-foreground font-normal mr-1">GH₵</span>
                          <span className="text-base font-extrabold text-foreground">
                            {b.price.toFixed(2)}
                          </span>
                        </div>
                        <span className={`text-xs font-bold inline-flex items-center transition-transform group-hover:translate-x-0.5 ${theme.actionText}`}>
                          Buy <ArrowRight className="w-3 h-3 ml-0.5" />
                        </span>
                      </div>
                    </Link>
                  </motion.div>
                ))}
              </motion.div>
            </AnimatePresence>
          ) : (
            <div className="py-8 text-center text-muted-foreground text-xs">
              No packages currently listed for {selectedNetwork}.
            </div>
          )}

          {/* Footer link to full view */}
          <div className="mt-3.5 pt-3 border-t border-border/60 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Looking for bigger or custom sizes?</span>
            <Link
              to={buildLink(selectedNetwork)}
              className={`font-semibold hover:underline inline-flex items-center gap-1 ${theme.indicatorColor}`}
            >
              View all {selectedNetwork} packages <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Track Guest Order */}
        <div className="text-center mt-4">
          <Link to="/guest/track">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-3.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
            >
              <Search className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
              Track Guest Transaction
            </Button>
          </Link>
        </div>

        {/* Other Services */}
        <div className="mt-6">
          <div className="flex items-center gap-3 mb-3">
            <span className="h-px flex-1 bg-border/60" />
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
              Other Services
            </h3>
            <span className="h-px flex-1 bg-border/60" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                to: '/guest/checker',
                icon: GraduationCap,
                title: 'Result Checker',
                desc: 'BECE & WASSCE PINs',
                cta: 'Buy now',
                tone: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',
              },
              {
                to: affiliateCode ? `/guest/afa?ref=${encodeURIComponent(affiliateCode)}` : '/guest/afa',
                icon: UserPlus,
                title: 'MTN AFA',
                desc: 'Agent registration',
                cta: 'Register',
                tone: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              },
            ].map(({ to, icon: Icon, title, desc, cta, tone }) => (
              <Link key={title} to={to} className="block group">
                <div className="h-full flex flex-col gap-2.5 p-3.5 rounded-2xl bg-card border border-border/80 hover:border-primary/40 hover:shadow-sm hover:-translate-y-0.5 transition-all">
                  <div className={`w-9 h-9 rounded-xl ${tone} flex items-center justify-center`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-semibold text-foreground leading-tight">{title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{desc}</div>
                  </div>
                  <div className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    {cta} <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

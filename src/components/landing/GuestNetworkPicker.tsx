import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, Search, GraduationCap, UserPlus, Zap, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';

const fadeUp = { hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } };
const stagger = { visible: { transition: { staggerChildren: 0.04 } } };

type NetworkKey = 'MTN' | 'Telecel' | 'AirtelTigo';

type Provider = {
  key: NetworkKey;
  name: string;
  logo: string;
  accent: string;
  activeColor: string;
};

const PROVIDERS: Provider[] = [
  { key: 'MTN', name: 'MTN', logo: mtnLogo, accent: 'bg-yellow-400', activeColor: 'border-yellow-500 bg-yellow-500/10 text-yellow-700 dark:text-yellow-400' },
  { key: 'Telecel', name: 'Telecel', logo: telecelLogo, accent: 'bg-red-500', activeColor: 'border-red-500 bg-red-500/10 text-red-600 dark:text-red-400' },
  { key: 'AirtelTigo', name: 'AirtelTigo', logo: atLogo, accent: 'bg-blue-600', activeColor: 'border-blue-600 bg-blue-600/10 text-blue-600 dark:text-blue-400' },
];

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

  // Filter bundles for selected network (take top 6 most popular sizes)
  const currentBundles = useMemo(() => {
    const filtered = priceItems.filter(
      (p) => p.network.toLowerCase() === selectedNetwork.toLowerCase()
    );
    return filtered.slice(0, 6);
  }, [priceItems, selectedNetwork]);

  return (
    <section className="px-4 py-4 sm:py-6">
      <div className="container mx-auto max-w-md sm:max-w-3xl">
        {/* Section heading */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          className="text-center mb-5"
        >
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-2">
            <Zap className="w-3.5 h-3.5" /> Instant MoMo Checkout
          </div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground">
            Instant Data Bundles
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            No registration needed. Select your network and bundle to buy now.
          </p>
        </motion.div>

        {/* Network Selector Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-muted/60 border border-border mb-4">
          {PROVIDERS.map((p) => {
            const isSelected = selectedNetwork === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => setSelectedNetwork(p.key)}
                className={`flex items-center justify-center gap-2 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  isSelected
                    ? 'bg-card text-foreground shadow-sm border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <div className={`w-5 h-5 rounded-md ${p.accent} flex items-center justify-center shrink-0`}>
                  <img src={p.logo} alt={p.name} className="w-3.5 h-3.5 rounded object-cover" />
                </div>
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>

        {/* Live Bundles Grid */}
        <div className="rounded-2xl border border-border bg-card/60 p-3 sm:p-4 mb-4">
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin mb-2 text-primary" />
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
                      className="group flex flex-col justify-between p-3 rounded-xl bg-card border border-border hover:border-primary/50 hover:shadow-md hover:-translate-y-0.5 transition-all"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-base font-extrabold text-foreground tracking-tight">
                          {b.size}
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                          No Expiry
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-sm font-bold text-foreground">
                          GH₵ {b.price.toFixed(2)}
                        </span>
                        <span className="text-[11px] font-semibold text-primary group-hover:translate-x-0.5 transition-transform flex items-center">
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
              No bundles available right now.
            </div>
          )}

          {/* Full catalog link */}
          <div className="mt-3.5 pt-3 border-t border-border/80 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Looking for other sizes?</span>
            <Link
              to={buildLink(selectedNetwork)}
              className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              View all {selectedNetwork} packages <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Track Transaction */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          className="text-center mt-4"
        >
          <Link to="/guest/track">
            <Button
              variant="ghost"
              size="sm"
              className="h-9 px-4 text-xs font-medium bg-card text-foreground border border-border hover:bg-muted hover:border-primary/40 rounded-lg"
            >
              <Search className="w-3.5 h-3.5 mr-1.5" />
              Track Guest Order
            </Button>
          </Link>
        </motion.div>

        {/* Other Services */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          className="mt-6"
        >
          <div className="flex items-center gap-3 mb-3">
            <span className="h-px flex-1 bg-border" />
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
              Other Services
            </h3>
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                to: '/guest/checker',
                icon: GraduationCap,
                title: 'Result Checker',
                desc: 'BECE & WASSCE',
                cta: 'Buy now',
                tone: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',
              },
              {
                to: affiliateCode ? `/guest/afa?ref=${encodeURIComponent(affiliateCode)}` : '/guest/afa',
                icon: UserPlus,
                title: 'MTN AFA',
                desc: 'Quick registration',
                cta: 'Register',
                tone: 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-300',
              },
            ].map(({ to, icon: Icon, title, desc, cta, tone }) => (
              <Link key={title} to={to} className="block group">
                <div className="h-full flex flex-col gap-3 p-4 rounded-2xl bg-card border border-border hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 transition-all">
                  <div className={`w-11 h-11 rounded-xl ${tone} flex items-center justify-center`}>
                    <Icon className="w-5 h-5" />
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
        </motion.div>
      </div>
    </section>
  );
}

import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { 
  Sun, Moon, ArrowRight, MessageCircle, Users, Mail, Zap, ShieldCheck, RotateCcw, X, ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import logo from '@/assets/logo.png';
import InstallBanner from '@/components/InstallBanner';
import GuestNetworkPicker from '@/components/landing/GuestNetworkPicker';

const fadeUp = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } };
const stagger = { visible: { transition: { staggerChildren: 0.06 } } };

const WHATSAPP_NUMBER = '+233543761951';
const WHATSAPP_DIGITS = '233543761951';

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [contactOpen, setContactOpen] = useState(false);
  const [channelUrl, setChannelUrl] = useState('');

  const affiliateCode = searchParams.get('ref') || searchParams.get('affiliate') || '';

  useEffect(() => {
    supabase
      .from('platform_settings')
      .select('key, value')
      .eq('key', 'whatsapp_channel_url')
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value) setChannelUrl(data.value);
      });
  }, []);

  return (
    <div className="min-h-screen font-body premium-app-shell text-foreground">
      {/* Compact Navbar */}
      <nav className="sticky top-0 z-50 premium-topbar border-b border-border">
        <div className="container mx-auto px-4 py-2.5 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="DATA360" className="w-7 h-7 rounded-lg object-cover" />
            <span className="font-display font-semibold text-base text-foreground tracking-tight">
              DATA360
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="px-4 pt-10 pb-4 sm:pt-14 sm:pb-6">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={stagger}
          className="max-w-2xl mx-auto text-center"
        >
          <motion.h1
            variants={fadeUp}
            className="text-5xl sm:text-6xl font-display font-extrabold tracking-tight mb-3 leading-none"
          >
            <span className="text-foreground">DATA</span>
            <span className="text-primary">360</span>
          </motion.h1>
          <motion.p
            variants={fadeUp}
            className="text-sm sm:text-base text-muted-foreground mb-5 max-w-xl mx-auto sm:whitespace-nowrap px-2"
          >
            Affordable data bundles, AFA registration, and result checkers at your fingertips.
          </motion.p>

          <motion.div variants={fadeUp} className="flex items-center justify-center gap-2.5">
            {user ? (
              <Link to="/dashboard">
                <Button
                  size="sm"
                  className="h-10 px-5 text-sm font-semibold gradient-primary text-primary-foreground border-0 rounded-lg"
                >
                  Go to Dashboard <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            ) : (
              <>
                <Link
                  to={
                    affiliateCode
                      ? `/auth?tab=signup&ref=${encodeURIComponent(affiliateCode)}`
                      : '/auth?tab=signup'
                  }
                >
                  <Button
                    size="sm"
                    className="h-10 px-5 text-sm font-semibold gradient-primary text-primary-foreground border-0 rounded-lg"
                  >
                    Create Account <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </Link>
                <Link to={affiliateCode ? `/auth?ref=${encodeURIComponent(affiliateCode)}` : '/auth'}>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 px-5 text-sm font-semibold border-border bg-card text-foreground hover:bg-muted rounded-lg"
                  >
                    Sign In
                  </Button>
                </Link>
              </>
            )}
          </motion.div>

          <motion.ul
            variants={fadeUp}
            className="mt-6 flex flex-wrap items-center justify-center gap-2"
          >
            {[
              { icon: Zap, label: 'Instant delivery' },
              { icon: ShieldCheck, label: 'Secure Paystack payment' },
              { icon: RotateCcw, label: 'Automatic refunds' },
            ].map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-[11px] sm:text-xs font-medium text-muted-foreground"
              >
                <Icon className="w-3.5 h-3.5 text-primary" />
                {label}
              </li>
            ))}
          </motion.ul>
        </motion.div>
      </section>

      {/* Guest live bundles + Other Services */}
      <GuestNetworkPicker affiliateCode={affiliateCode} />

      {/* Footer / Clean WhatsApp Contact */}
      <footer className="mt-8 pb-20 pt-2">
        <div className="container mx-auto px-4 max-w-md sm:max-w-3xl">
          <div className="flex items-center gap-3 mb-3">
            <span className="h-px flex-1 bg-border" />
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
              Contact & Support
            </h3>
            <span className="h-px flex-1 bg-border" />
          </div>

          {/* Clean Contact Action Bar */}
          <div 
            onClick={() => setContactOpen(true)}
            className="group cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-card border border-border hover:border-emerald-500/50 hover:shadow-md transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#25D366]/15 flex items-center justify-center text-[#25D366] shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="text-left min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">Contact & Community</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Online
                  </span>
                </div>
                <p className="text-xs text-muted-foreground truncate mt-0.5">
                  Tap to chat with Admin, join WhatsApp channel, or email support
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              className="w-full sm:w-auto h-8 px-4 text-xs font-semibold !bg-[#25D366] hover:!bg-[#20bd5a] text-white !bg-none border-0 rounded-xl shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5 mr-1" /> Contact Us
            </Button>
          </div>

          <p className="text-[11px] text-muted-foreground text-center mt-5">
            © {new Date().getFullYear()} DATA360. All rights reserved.
          </p>
        </div>
      </footer>

      {/* WhatsApp / Contact Modal Sheet */}
      <AnimatePresence>
        {contactOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-sm rounded-3xl bg-card border border-border p-4 sm:p-5 shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#25D366]/15 flex items-center justify-center text-[#25D366]">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">Contact & Community</h3>
                    <p className="text-[11px] text-muted-foreground">Select an option to connect with us</p>
                  </div>
                </div>
                <button
                  onClick={() => setContactOpen(false)}
                  className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-col gap-2.5 mt-3.5">
                {/* 1. Chat with Admin */}
                <a
                  href={`https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent('Hello DATA360 Admin, I need assistance.')}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setContactOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-muted/50 hover:bg-muted border border-border/60 hover:border-emerald-500/40 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      Chat with WhatsApp Admin
                      <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-foreground" />
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {WHATSAPP_NUMBER} · Direct live assistance
                    </p>
                  </div>
                </a>

                {/* 2. Join WhatsApp Channel */}
                <a
                  href={channelUrl || `https://wa.me/${WHATSAPP_DIGITS}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setContactOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-muted/50 hover:bg-muted border border-border/60 hover:border-emerald-500/40 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#25D366]/20 text-[#25D366] flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      Join WhatsApp Channel
                      <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-foreground" />
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      Daily discounts, updates & community news
                    </p>
                  </div>
                </a>

                {/* 3. Email Support */}
                <a
                  href="mailto:support@buy-data360.com"
                  onClick={() => setContactOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-muted/50 hover:bg-muted border border-border/60 hover:border-primary/40 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      Email Support Desk
                      <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-foreground" />
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      support@buy-data360.com · Inquiries & refunds
                    </p>
                  </div>
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <InstallBanner />
    </div>
  );
}

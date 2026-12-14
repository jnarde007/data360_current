import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from 'next-themes';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  ShieldCheck,
  RotateCcw,
  ArrowRight,
  Sun,
  Moon,
  MessageCircle,
  Users,
  Mail,
  X,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import GuestNetworkPicker from '@/components/landing/GuestNetworkPicker';

const fadeUp = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } };

export default function LandingPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [searchParams] = useSearchParams();
  const affiliateCode = searchParams.get('ref') || '';
  const [contactOpen, setContactOpen] = useState(false);
  const [supportUrl, setSupportUrl] = useState('');
  const [channelUrl, setChannelUrl] = useState('');

  useEffect(() => {
    supabase
      .from('platform_settings')
      .select('key, value')
      .in('key', ['support_whatsapp_url', 'whatsapp_channel_url'])
      .then(({ data }) => {
        if (data) {
          data.forEach((r) => {
            if (r.key === 'support_whatsapp_url' && r.value) setSupportUrl(r.value);
            if (r.key === 'whatsapp_channel_url' && r.value) setChannelUrl(r.value);
          });
        }
      });
  }, []);

  const adminWhatsApp = supportUrl || 'https://wa.me/233543761951';
  const whatsappChannel = channelUrl || 'https://whatsapp.com/channel/0029Vb7B3mQId7nNfC5d2r3S';

  const registerLink = affiliateCode
    ? `/register?ref=${encodeURIComponent(affiliateCode)}`
    : '/register';

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-primary/20">
      {/* Top micro-bar */}
      <header className="w-full border-b border-border/40 bg-background/80 backdrop-blur-md sticky top-0 z-30">
        <div className="container mx-auto px-4 h-14 max-w-md sm:max-w-3xl flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-foreground">
              DATA<span className="text-primary">360</span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className="w-8 h-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            >
              <Sun className="w-4 h-4 hidden dark:block" />
              <Moon className="w-4 h-4 block dark:hidden" />
            </button>

            {user ? (
              <Link to={user.role === 'admin' ? '/admin' : '/dashboard'}>
                <Button size="sm" className="h-8 px-3 text-xs font-semibold rounded-lg">
                  Dashboard <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button variant="ghost" size="sm" className="h-8 px-3 text-xs font-medium">
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-6 sm:pt-10 pb-3 sm:pb-4 text-center px-4">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          transition={{ duration: 0.35 }}
          className="container mx-auto max-w-md sm:max-w-2xl"
        >
          {/* Status pill */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[11px] font-semibold mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Automated Delivery · Active 24/7
          </div>

          <h1 className="text-3xl sm:text-4xl font-display font-extrabold tracking-tight text-foreground">
            DATA<span className="text-primary">360</span>
          </h1>

          <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
            Affordable data bundles, AFA registration, and result checkers at your fingertips.
          </p>

          {/* Action buttons */}
          {!user && (
            <div className="mt-4 flex items-center justify-center gap-2.5">
              <Link to={registerLink}>
                <Button size="sm" className="h-9 px-4 text-xs font-semibold rounded-xl shadow-sm">
                  Create Account <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
              <Link to="/login">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-4 text-xs font-semibold rounded-xl border-border bg-card hover:bg-muted"
                >
                  Sign In
                </Button>
              </Link>
            </div>
          )}

          {/* Single-strip trust badges */}
          <motion.ul
            variants={fadeUp}
            className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 mt-4 text-[11px] text-muted-foreground"
          >
            <li className="flex items-center gap-1 bg-muted/60 px-2.5 py-0.5 rounded-full border border-border/40 whitespace-nowrap">
              <Sparkles className="w-3 h-3 text-primary shrink-0" />
              <span>Instant delivery</span>
            </li>
            <li className="flex items-center gap-1 bg-muted/60 px-2.5 py-0.5 rounded-full border border-border/40 whitespace-nowrap">
              <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
              <span>Secure Paystack</span>
            </li>
            <li className="flex items-center gap-1 bg-muted/60 px-2.5 py-0.5 rounded-full border border-border/40 whitespace-nowrap">
              <RotateCcw className="w-3 h-3 text-primary shrink-0" />
              <span>Auto refunds</span>
            </li>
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
            className="group cursor-pointer flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-card border border-border hover:border-emerald-500/50 hover:shadow-md transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#25D366]/15 flex items-center justify-center text-[#25D366] shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="text-left min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground">Contact & Community</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Online
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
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
                    <h4 className="text-sm font-bold text-foreground">Contact & Support</h4>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                      Active · 24/7 Response
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setContactOpen(false)}
                  className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3.5 space-y-2">
                {/* 1. Chat with Admin */}
                <a
                  href={adminWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl bg-muted/60 hover:bg-[#25D366]/10 border border-border hover:border-[#25D366]/40 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#25D366] text-white flex items-center justify-center shadow-xs">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs font-bold text-foreground group-hover:text-[#25D366] transition-colors">
                        Chat with Admin
                      </div>
                      <div className="text-[11px] text-muted-foreground">+233 54 376 1951</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-[#25D366]" />
                </a>

                {/* 2. Join WhatsApp Channel */}
                <a
                  href={whatsappChannel}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl bg-muted/60 hover:bg-primary/10 border border-border hover:border-primary/40 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                        Join WhatsApp Channel
                      </div>
                      <div className="text-[11px] text-muted-foreground">Updates & Promos</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-primary" />
                </a>

                {/* 3. Email Support */}
                <a
                  href="mailto:support@buy-data360.com"
                  className="flex items-center justify-between p-3 rounded-xl bg-muted/60 hover:bg-blue-500/10 border border-border hover:border-blue-500/40 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs font-bold text-foreground group-hover:text-blue-600 transition-colors">
                        Email Support
                      </div>
                      <div className="text-[11px] text-muted-foreground">support@buy-data360.com</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-blue-600" />
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

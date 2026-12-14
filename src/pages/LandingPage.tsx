import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Zap,
  ArrowRight,
  Headphones,
  ExternalLink,
  MessageCircle,
  Sun,
  Moon,
  X,
  Mail,
  Users,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import GuestNetworkPicker from '@/components/landing/GuestNetworkPicker';

export default function LandingPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const refCode = searchParams.get('ref');
  const { theme, toggleTheme } = useTheme();

  const [contactOpen, setContactOpen] = useState(false);
  const [adminWhatsAppUrl, setAdminWhatsAppUrl] = useState('https://wa.me/233543761951');
  const [whatsappChannelUrl, setWhatsappChannelUrl] = useState('https://whatsapp.com/channel/0029Vb7B3mQId7nNfC5d2r3S');

  useEffect(() => {
    supabase
      .from('platform_settings')
      .select('key, value')
      .in('key', ['support_whatsapp_url', 'whatsapp_channel_url'])
      .then(({ data }) => {
        if (data) {
          data.forEach((item) => {
            if (item.key === 'support_whatsapp_url' && item.value) {
              setAdminWhatsAppUrl(item.value);
            }
            if (item.key === 'whatsapp_channel_url' && item.value) {
              setWhatsappChannelUrl(item.value);
            }
          });
        }
      });
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col selection:bg-primary/20">
      {/* Main Content */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 pt-10 sm:pt-14 pb-12 flex flex-col items-center">
        {/* Hero Section */}
        <section className="w-full text-center mb-8 sm:mb-10 flex flex-col items-center">
          {/* Prominent DATA360 Wordmark */}
          <h1 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tight text-foreground mb-3 sm:mb-4">
            DATA<span className="text-primary">360</span>
          </h1>

          <p className="text-sm sm:text-base md:text-lg text-muted-foreground max-w-md mx-auto mb-6 sm:mb-7 leading-relaxed font-normal">
            Buy affordable high-speed data bundles across all networks in Ghana with instant mobile money delivery.
          </p>

          {/* Primary Action Buttons */}
          <div className="flex items-center justify-center gap-2.5 sm:gap-3 w-full max-w-xs sm:max-w-sm mb-6">
            {user ? (
              <Button asChild size="lg" className="w-full h-11 text-sm font-semibold rounded-xl shadow-sm">
                <Link to={user.role === 'admin' ? '/admin' : '/dashboard'} className="inline-flex items-center justify-center gap-2">
                  Go to Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg" className="flex-1 h-11 text-sm font-semibold rounded-xl shadow-sm">
                  <Link to={refCode ? `/signup?ref=${refCode}` : '/signup'}>
                    Create Account
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="flex-1 h-11 text-sm font-semibold rounded-xl border-border/80">
                  <Link to="/login">
                    Sign In
                  </Link>
                </Button>
              </>
            )}
          </div>

          {/* Trust Highlights Pill */}
          <div className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground/90 font-medium px-4 py-1.5 rounded-full bg-muted/40 border border-border/50">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              Instant Delivery
            </span>
            <span className="text-border hidden sm:inline">•</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Secure Paystack
            </span>
            <span className="text-border hidden sm:inline">•</span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-500" />
              Auto Refunds
            </span>
          </div>
        </section>

        {/* Live Bundles, WAEC Result Checker & MTN AFA */}
        <section className="w-full">
          <GuestNetworkPicker />
        </section>
      </main>

      {/* Footer / Community & Contact Bar */}
      <footer className="w-full border-t border-border/50 bg-card/40 backdrop-blur-sm mt-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 flex flex-col items-center gap-4">
          {/* Interactive Contact & Community Bar */}
          <div className="w-full p-3 sm:p-3.5 rounded-2xl border border-border/70 bg-card flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 text-center sm:text-left">
              <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                <MessageCircle className="w-4 h-4" />
                <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
              </div>
              <div>
                <div className="text-xs sm:text-sm font-semibold text-foreground">
                  Contact & Community
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Chat with Admin, join our WhatsApp channel, or email support
                </div>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setContactOpen(true)}
              className="w-full sm:w-auto h-9 px-4 text-xs font-semibold rounded-xl text-white shadow-xs !bg-[#25D366] !bg-none hover:opacity-90 transition-opacity"
            >
              <Headphones className="w-3.5 h-3.5 mr-1.5" />
              Contact Us
            </Button>
          </div>

          {/* Compact Footer Row with Clean Boxed Theme Button */}
          <div className="w-full flex items-center justify-between text-xs text-muted-foreground/80 pt-1">
            <p className="text-[11px] sm:text-xs">
              © {new Date().getFullYear()} DATA360. All rights reserved.
            </p>

            {/* Clean Boxed Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-border/80 bg-background text-foreground/80 hover:text-foreground hover:bg-muted/60 transition-colors shadow-xs"
              aria-label="Toggle theme"
              title={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-500" />
              ) : (
                <Moon className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Contact & Community Modal */}
      <AnimatePresence>
        {contactOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-background/80 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-sm bg-card border border-border rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 shadow-xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border/60 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Contact & Support</h3>
                    <p className="text-[11px] text-muted-foreground">We usually respond in minutes</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setContactOpen(false)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 pt-1">
                {/* Chat with Admin */}
                <a
                  href={adminWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#25D366] text-white flex items-center justify-center">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground">Chat with Admin</div>
                      <div className="text-[11px] text-muted-foreground">+233 54 376 1951 · WhatsApp</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-emerald-600" />
                </a>

                {/* WhatsApp Community Channel */}
                <a
                  href={whatsappChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl border border-border/80 bg-muted/30 hover:bg-muted/60 transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground">Join WhatsApp Channel</div>
                      <div className="text-[11px] text-muted-foreground">Price updates, promos & promos</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-emerald-600" />
                </a>

                {/* Email Support */}
                <a
                  href="mailto:support@buy-data360.com"
                  className="flex items-center justify-between p-3 rounded-xl border border-border/80 bg-muted/30 hover:bg-muted/60 transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground">Email Support</div>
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

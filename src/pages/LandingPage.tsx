import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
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
  const { theme, toggleTheme } = useTheme();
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
          data.forEach((row: { key: string; value: string | null }) => {
            if (row.key === 'support_whatsapp_url' && row.value) setSupportUrl(row.value);
            if (row.key === 'whatsapp_channel_url' && row.value) setChannelUrl(row.value);
          });
        }
      });
  }, []);

  const whatsappSupport = supportUrl || 'https://wa.me/233538415712';
  const whatsappChannel = channelUrl || 'https://whatsapp.com/channel/0029Vb7B3mQId7nNfC5d2r3S';

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-primary/20">
      {/* Floating Dark / Light Mode Toggle on the bottom left */}
      <div className="fixed bottom-6 left-6 z-40">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          className="h-11 w-11 rounded-full border border-border bg-card/90 backdrop-blur-md shadow-lg flex items-center justify-center text-foreground hover:scale-105 active:scale-95 transition-all"
        >
          {theme === 'dark' ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-foreground" />}
        </button>
      </div>

      {/* Main Content */}
      <div>
        {/* Clean Hero Section */}
        <section className="pt-10 pb-6 px-4 text-center">
          <div className="container mx-auto max-w-2xl">
            <motion.div
              initial="hidden"
              animate="visible"
              variants={fadeUp}
              transition={{ duration: 0.4 }}
              className="flex flex-col items-center"
            >
              <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight font-display text-foreground leading-none mb-3">
                DATA<span className="text-primary">360</span>
              </h1>

              <p className="text-sm sm:text-base text-muted-foreground max-w-md mx-auto mb-6">
                Fast, reliable data bundles for MTN, Telecel, and AirtelTigo. Instant automated delivery.
              </p>

              {/* Action Buttons */}
              <div className="flex items-center justify-center gap-2.5 w-full max-w-xs mb-6">
                <Link to={affiliateCode ? `/signup?ref=${encodeURIComponent(affiliateCode)}` : '/signup'} className="flex-1">
                  <Button className="w-full font-semibold rounded-xl h-11 text-sm shadow-md hover:shadow-lg transition-all">
                    Create Account
                    <ArrowRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </Link>
                <Link to="/login" className="flex-1">
                  <Button variant="outline" className="w-full font-semibold rounded-xl h-11 text-sm border-border hover:border-primary/50">
                    Sign In
                  </Button>
                </Link>
              </div>

              {/* Trust Indicators */}
              <div className="flex items-center justify-center gap-4 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  Instant Top-up
                </span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  Secure MoMo
                </span>
                <span className="inline-flex items-center gap-1">
                  <RotateCcw className="w-3.5 h-3.5 text-blue-500" />
                  Auto-Refund
                </span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Live Bundle Storefront & Other Services */}
        <GuestNetworkPicker affiliateCode={affiliateCode} />
      </div>

      {/* Footer Strip */}
      <footer className="border-t border-border/40 py-6 px-4 bg-card/40 mt-10">
        <div className="container mx-auto max-w-3xl flex flex-col items-center gap-4">
          <div className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-muted/40 border border-border/70">
            <div className="flex items-center gap-3">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <div className="text-left">
                <div className="text-xs font-semibold text-foreground">Contact & Community</div>
                <div className="text-[11px] text-muted-foreground">Support online · Active WhatsApp community</div>
              </div>
            </div>

            <Button
              size="sm"
              onClick={() => setContactOpen(true)}
              className="text-xs font-semibold rounded-xl h-9 px-3.5 gap-1.5 shadow-sm !bg-[#25D366] hover:!bg-[#20ba59] text-white !bg-none"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Contact Us
            </Button>
          </div>

          <div className="text-[11px] text-muted-foreground">
            © {new Date().getFullYear()} DATA360. All rights reserved.
          </div>
        </div>
      </footer>

      {/* Contact & Community Modal */}
      <AnimatePresence>
        {contactOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setContactOpen(false)}
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-sm rounded-2xl bg-card border border-border p-5 shadow-2xl z-10"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border/60">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-sm font-bold text-foreground">Support & Community</h3>
                </div>
                <button
                  onClick={() => setContactOpen(false)}
                  className="w-7 h-7 rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3.5 space-y-2">
                <a
                  href={whatsappSupport}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl bg-muted/60 hover:bg-emerald-500/10 border border-border hover:border-emerald-500/40 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#25D366] text-white flex items-center justify-center shadow-xs">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs font-bold text-foreground group-hover:text-emerald-600 transition-colors">
                        Chat with WhatsApp Admin
                      </div>
                      <div className="text-[11px] text-muted-foreground">Order issues & inquiries</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-emerald-600" />
                </a>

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

                <a
                  href="mailto:support@buy-data360.com"
                  className="flex items-center justify-between p-3 rounded-xl bg-muted/60 hover:bg-primary/10 border border-border hover:border-primary/40 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                        Email Support
                      </div>
                      <div className="text-[11px] text-muted-foreground">support@buy-data360.com</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-primary" />
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

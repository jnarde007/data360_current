import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageCircle,
  Zap,
  ShieldCheck,
  CreditCard,
  UserPlus,
  LogIn,
  Sun,
  Moon,
  ExternalLink,
  Users,
  Mail,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/contexts/ThemeContext';
import GuestNetworkPicker from '@/components/landing/GuestNetworkPicker';

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [contactOpen, setContactOpen] = useState(false);

  const adminWhatsApp =
    'https://wa.me/233543761951?text=' +
    encodeURIComponent('Hello DATA360 Admin, I need assistance with a data purchase.');
  const whatsappChannel = 'https://whatsapp.com/channel/0029Vb7B3mQId7nNfC5d2r3S';

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-primary/20">
      {/* Clean Centered Hero */}
      <header className="pt-8 sm:pt-12 pb-4 px-4 text-center max-w-3xl mx-auto">
        {/* Brand Title */}
        <h1 className="text-5xl sm:text-6xl md:text-7xl font-black tracking-tight text-foreground leading-none">
          DATA<span className="text-primary">360</span>
        </h1>

        <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto mt-2.5 leading-relaxed">
          Affordable, non-expiring data bundles for MTN, Telecel, and AirtelTigo. Instant automated delivery.
        </p>

        {/* Primary Actions: Create Account & Sign In */}
        <div className="flex items-center justify-center gap-2.5 mt-5">
          <Link to="/signup">
            <Button
              size="sm"
              className="h-10 px-5 text-xs font-bold rounded-xl shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
            >
              <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Create Account
            </Button>
          </Link>
          <Link to="/login">
            <Button
              size="sm"
              variant="outline"
              className="h-10 px-5 text-xs font-semibold rounded-xl border-border bg-card hover:bg-muted transition-all"
            >
              <LogIn className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" /> Sign In
            </Button>
          </Link>
        </div>

        {/* Concise Trust Strip */}
        <div className="flex items-center justify-center gap-4 sm:gap-6 mt-5 text-[11px] text-muted-foreground flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <Zap className="w-3 h-3 text-primary shrink-0" /> Instant Delivery
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CreditCard className="w-3 h-3 text-emerald-500 shrink-0" /> Direct MoMo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3 h-3 text-primary shrink-0" /> Non-Expiring
          </span>
        </div>
      </header>

      {/* Main Storefront: Network Selector, Live Bundles, Other Services */}
      <main className="flex-1">
        <GuestNetworkPicker affiliateCode="" />
      </main>

      {/* Floating Dark/Light Toggle on the Bottom Left */}
      <div className="fixed bottom-6 left-6 z-40">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          className="h-11 w-11 rounded-2xl border border-border bg-card/90 backdrop-blur-md text-foreground shadow-lg hover:border-primary/50 hover:bg-muted flex items-center justify-center transition-all hover:scale-105 active:scale-95"
        >
          {theme === 'dark' ? (
            <Sun className="w-5 h-5 text-amber-400" />
          ) : (
            <Moon className="w-5 h-5 text-slate-700 dark:text-slate-300" />
          )}
        </button>
      </div>

      {/* Footer & Contact Section */}
      <footer className="px-4 pb-8 pt-2 max-w-4xl mx-auto w-full">
        <div className="pt-4 border-t border-border/60">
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
            className="group cursor-pointer flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-card border border-border hover:border-success/50 hover:shadow-md transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center text-success shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="text-left min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground">Contact & Community</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-success bg-success/10 px-2 py-0.5 rounded-full whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" /> Online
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
              className="w-full sm:w-auto h-9 px-4 text-xs font-semibold !bg-success hover:!bg-success/90 !text-success-foreground !bg-none border-0 rounded-xl shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5 mr-1" /> Contact Us
            </Button>
          </div>

          {/* Footer copyright */}
          <div className="text-center mt-5 text-[11px] text-muted-foreground">
            <span>© {new Date().getFullYear()} DATA360. All rights reserved.</span>
          </div>
        </div>
      </footer>

      {/* WhatsApp / Contact Modal Sheet */}
      <AnimatePresence>
        {contactOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-foreground/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              className="w-full max-w-sm rounded-2xl bg-card border border-border p-4 shadow-xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-success/15 text-success flex items-center justify-center">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Contact & Community</div>
                    <div className="text-[11px] text-muted-foreground">We respond within minutes</div>
                  </div>
                </div>
                <button
                  onClick={() => setContactOpen(false)}
                  aria-label="Close contact menu"
                  className="w-8 h-8 rounded-xl border border-border bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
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
                  className="flex items-center justify-between p-3 rounded-xl bg-muted/60 hover:bg-success/10 border border-border hover:border-success/40 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-success text-success-foreground flex items-center justify-center shadow-xs">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-xs font-bold text-foreground group-hover:text-success transition-colors">
                        Chat with Admin
                      </div>
                      <div className="text-[11px] text-muted-foreground">+233 54 376 1951</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-success" />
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

import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Sun, Moon, ArrowRight, MessageCircle, LifeBuoy, Tag, Mail, Store, Zap, ShieldCheck, RotateCcw, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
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

  const affiliateCode = searchParams.get('ref') || searchParams.get('affiliate') || '';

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
      <section className="px-4 pt-10 pb-6 sm:pt-14 sm:pb-8">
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

      {/* Guest network picker + other services */}
      <GuestNetworkPicker affiliateCode={affiliateCode} />

      {/* Footer / Contact */}
      <footer className="mt-6 pb-24 pt-2">
        <div className="container mx-auto px-4 max-w-md sm:max-w-3xl">
          <div className="flex items-center gap-3 mb-2.5">
            <span className="h-px flex-1 bg-border" />
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
              Contact & Support
            </h3>
            <span className="h-px flex-1 bg-border" />
          </div>

          {/* Primary WhatsApp Direct Chat Strip */}
          <a
            href={`https://wa.me/${WHATSAPP_DIGITS}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl bg-card border border-border hover:border-emerald-500/40 hover:bg-emerald-500/[0.02] transition-all group"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
              </div>
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-semibold text-foreground">WhatsApp Support</span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Online
                  </span>
                </div>
                <div className="text-[10px] sm:text-xs text-muted-foreground truncate">{WHATSAPP_NUMBER} · Instant response</div>
              </div>
            </div>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-0.5 shrink-0 group-hover:translate-x-0.5 transition-transform">
              Chat <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </a>

          {/* Secondary Email Channels (Compact 3-column chips) */}
          <div className="grid grid-cols-3 gap-2 mt-2">
            {[
              {
                href: 'mailto:support@buy-data360.com',
                icon: LifeBuoy,
                title: 'Support',
                desc: 'Complaints',
                tone: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
              },
              {
                href: 'mailto:sales@buy-data360.com',
                icon: Tag,
                title: 'Sales',
                desc: 'Bulk orders',
                tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
              },
              {
                href: 'mailto:info@buy-data360.com',
                icon: Mail,
                title: 'General',
                desc: 'Inquiries',
                tone: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
              },
            ].map(({ href, icon: Icon, title, desc, tone }) => (
              <a
                key={title}
                href={href}
                className="flex items-center gap-2 p-2 sm:px-3 sm:py-2 rounded-xl bg-card border border-border hover:border-primary/40 transition-all text-left group"
              >
                <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg ${tone} flex items-center justify-center shrink-0`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-semibold text-foreground truncate">{title}</div>
                  <div className="text-[9px] sm:text-[10px] text-muted-foreground truncate hidden xs:block">{desc}</div>
                </div>
              </a>
            ))}
          </div>

          <p className="text-[11px] text-muted-foreground text-center mt-4">
            © {new Date().getFullYear()} DATA360
          </p>
        </div>
      </footer>
      <InstallBanner />
    </div>
  );
}

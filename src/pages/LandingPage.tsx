import { useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Sun, Moon, ArrowRight, MessageCircle, LifeBuoy, Tag, Mail, Zap, ShieldCheck, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';
import logo from '@/assets/logo.png';
import InstallBanner from '@/components/InstallBanner';
import GuestNetworkPicker from '@/components/landing/GuestNetworkPicker';

const fadeUp = { hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } };
const stagger = { visible: { transition: { staggerChildren: 0.05 } } };

const WHATSAPP_NUMBER = '+233543761951';
const WHATSAPP_DIGITS = '233543761951';

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Instant redirect for logged-in users straight to their dashboard
  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    }
  }, [user, navigate]);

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

      {/* Hero Section — streamlined & decluttered */}
      <section className="px-4 pt-8 pb-4 sm:pt-12 sm:pb-6">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={stagger}
          className="max-w-xl mx-auto text-center"
        >
          <motion.div variants={fadeUp} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Automated Delivery · Active 24/7
          </motion.div>

          <motion.h1
            variants={fadeUp}
            className="text-4xl sm:text-5xl font-display font-extrabold tracking-tight mb-2.5 leading-tight"
          >
            <span className="text-foreground">DATA</span>
            <span className="text-primary">360</span>
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="text-xs sm:text-sm text-muted-foreground mb-4 max-w-md mx-auto leading-relaxed"
          >
            Affordable data bundles, AFA registration, and result checkers delivered instantly to your phone.
          </motion.p>

          {/* Clean Dual CTAs */}
          <motion.div variants={fadeUp} className="flex items-center justify-center gap-2 mb-4">
            <Link
              to={
                affiliateCode
                  ? `/auth?tab=signup&ref=${encodeURIComponent(affiliateCode)}`
                  : '/auth?tab=signup'
              }
            >
              <Button
                size="sm"
                className="h-9 px-4 text-xs sm:text-sm font-semibold gradient-primary text-primary-foreground border-0 rounded-lg shadow-sm"
              >
                Create Account <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </Link>
            <Link to={affiliateCode ? `/auth?ref=${encodeURIComponent(affiliateCode)}` : '/auth'}>
              <Button
                size="sm"
                variant="outline"
                className="h-9 px-4 text-xs sm:text-sm font-semibold border-border bg-card text-foreground hover:bg-muted rounded-lg"
              >
                Sign In
              </Button>
            </Link>
          </motion.div>

          {/* Sleek single-strip trust indicators */}
          <motion.div
            variants={fadeUp}
            className="flex items-center justify-center gap-4 text-[11px] text-muted-foreground/80 font-medium"
          >
            <span className="inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" /> Instant Delivery
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-500" /> Secure Paystack
            </span>
            <span className="inline-flex items-center gap-1">
              <RotateCcw className="w-3 h-3 text-blue-500" /> Auto Refunds
            </span>
          </motion.div>
        </motion.div>
      </section>

      {/* Guest network picker & live color-themed bundles */}
      <GuestNetworkPicker affiliateCode={affiliateCode} />

      {/* Footer / Contact */}
      <footer className="mt-8 pb-20 pt-2">
        <div className="container mx-auto px-4 max-w-md sm:max-w-3xl">
          <div className="flex items-center gap-3 mb-3">
            <span className="h-px flex-1 bg-border/60" />
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-muted-foreground">
              Contact & Support
            </h3>
            <span className="h-px flex-1 bg-border/60" />
          </div>

          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              {
                href: `https://wa.me/${WHATSAPP_DIGITS}`,
                external: true,
                icon: MessageCircle,
                title: 'WhatsApp',
                value: WHATSAPP_NUMBER,
                desc: 'Chat with Admin',
                iconClass: 'text-emerald-600 dark:text-emerald-400',
              },
              {
                href: 'mailto:support@buy-data360.com',
                icon: LifeBuoy,
                title: 'Support',
                value: 'support@buy-data360.com',
                desc: 'Help & complaints',
                iconClass: 'text-blue-600 dark:text-blue-400',
              },
              {
                href: 'mailto:sales@buy-data360.com',
                icon: Tag,
                title: 'Sales',
                value: 'sales@buy-data360.com',
                desc: 'Bulk purchases',
                iconClass: 'text-amber-600 dark:text-amber-400',
              },
              {
                href: 'mailto:info@buy-data360.com',
                icon: Mail,
                title: 'General',
                value: 'info@buy-data360.com',
                desc: 'General info',
                iconClass: 'text-purple-600 dark:text-purple-400',
              },
            ].map(({ href, external, icon: Icon, title, value, desc, iconClass }) => (
              <li key={title}>
                <a
                  href={href}
                  {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="h-full flex flex-col gap-1.5 p-3 rounded-xl bg-card border border-border/80 hover:border-primary/40 hover:shadow-sm transition-all"
                >
                  <div className="w-8 h-8 rounded-lg bg-muted/60 flex items-center justify-center">
                    <Icon className={`w-3.5 h-3.5 ${iconClass}`} />
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-xs font-semibold text-foreground leading-tight">{title}</div>
                    <div className="text-[10px] text-muted-foreground leading-tight mt-0.5">{desc}</div>
                    <div className="text-[10px] text-foreground/80 truncate mt-1">{value}</div>
                  </div>
                </a>
              </li>
            ))}
          </ul>

          <p className="text-[10px] text-muted-foreground text-center mt-4">
            © {new Date().getFullYear()} DATA360. All rights reserved.
          </p>
        </div>
      </footer>
      <InstallBanner />
    </div>
  );
}

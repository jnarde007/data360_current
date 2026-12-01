const fs = require('fs');

// 1. Update src/pages/LandingPage.tsx
const landingContent = `import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Sun, Moon, ArrowRight, MessageCircle, LifeBuoy, Tag, Mail, Zap, ShieldCheck, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';
import logo from '@/assets/logo.png';
import InstallBanner from '@/components/InstallBanner';
import GuestNetworkPicker from '@/components/landing/GuestNetworkPicker';

const fadeUp = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } };
const stagger = { visible: { transition: { staggerChildren: 0.06 } } };

const WHATSAPP_NUMBER = '+233543761951';
const WHATSAPP_CHAT_LINK = 'https://wa.me/233543761951?text=' + encodeURIComponent('Hi DATA360, I need help with an order/data bundle');

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const affiliateCode = searchParams.get('ref') || searchParams.get('affiliate') || '';

  return (
    <div className="min-h-screen font-body premium-app-shell text-foreground flex flex-col justify-between relative overflow-x-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[340px] bg-primary/10 blur-[130px] rounded-full pointer-events-none -z-10" />

      {/* Hero Section */}
      <section className="px-4 pt-10 pb-6 sm:pt-14 sm:pb-8">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={stagger}
          className="max-w-2xl mx-auto text-center"
        >
          {/* Live Status Pill */}
          <motion.div variants={fadeUp} className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold mb-4 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Automated Instant Delivery • Online 24/7</span>
          </motion.div>

          {/* Logo + Brand Name Centerpiece */}
          <motion.div variants={fadeUp} className="flex items-center justify-center gap-3 sm:gap-4 mb-3">
            <img
              src={logo}
              alt="DATA360"
              className="w-13 h-13 sm:w-16 sm:h-16 rounded-2xl shadow-lg border border-border/80 object-cover ring-2 ring-primary/20"
            />
            <h1 className="text-4xl sm:text-6xl font-display font-extrabold tracking-tight leading-none">
              <span className="text-foreground">DATA</span>
              <span className="text-primary">360</span>
            </h1>
          </motion.div>

          <motion.p
            variants={fadeUp}
            className="text-sm sm:text-base text-muted-foreground mb-6 max-w-xl mx-auto px-2 leading-relaxed"
          >
            Affordable data bundles, AFA registration, and BECE/WASSCE result checkers with automated delivery and instant support.
          </motion.p>

          {/* Action CTAs */}
          <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            {user ? (
              <Link to="/dashboard">
                <Button
                  size="sm"
                  className="h-10 px-6 text-sm font-semibold gradient-primary text-primary-foreground border-0 rounded-xl shadow-md hover:shadow-lg transition-all hover:opacity-95"
                >
                  Go to Dashboard <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link
                  to={
                    affiliateCode
                      ? \`/auth?tab=signup&ref=\${encodeURIComponent(affiliateCode)}\`
                      : '/auth?tab=signup'
                  }
                >
                  <Button
                    size="sm"
                    className="h-10 px-5 text-sm font-semibold gradient-primary text-primary-foreground border-0 rounded-xl shadow-md hover:shadow-lg transition-all hover:opacity-95"
                  >
                    Create Account <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </Link>
                <Link to={affiliateCode ? \`/auth?ref=\${encodeURIComponent(affiliateCode)}\` : '/auth'}>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 px-5 text-sm font-semibold border-border bg-card/80 backdrop-blur-xs text-foreground hover:bg-muted rounded-xl shadow-2xs"
                  >
                    Sign In
                  </Button>
                </Link>
                <a
                  href={WHATSAPP_CHAT_LINK}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block"
                >
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 px-4 text-sm font-semibold border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 rounded-xl gap-2 shadow-2xs transition-all"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <MessageCircle className="w-4 h-4 text-emerald-500" />
                    <span>Chat with Admin</span>
                  </Button>
                </a>
              </>
            )}
          </motion.div>

          {/* Trust Badges */}
          <motion.ul
            variants={fadeUp}
            className="mt-6 flex flex-wrap items-center justify-center gap-2"
          >
            {[
              { icon: Zap, label: 'Instant auto-delivery' },
              { icon: ShieldCheck, label: 'Secure Paystack payment' },
              { icon: RotateCcw, label: 'Automatic refunds' },
            ].map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/70 backdrop-blur-xs px-3 py-1 text-[11px] sm:text-xs font-medium text-muted-foreground shadow-2xs"
              >
                <Icon className="w-3.5 h-3.5 text-primary" />
                {label}
              </li>
            ))}
          </motion.ul>
        </motion.div>

        {/* Guest Purchase Section */}
        <div className="max-w-2xl mx-auto mt-6">
          <GuestNetworkPicker affiliateCode={affiliateCode} />
        </div>
      </section>

      {/* Footer & Contacts */}
      <footer className="mt-8 border-t border-border bg-card/40 backdrop-blur-xs py-8 px-4">
        <div className="container max-w-2xl mx-auto">
          <div className="flex items-center gap-2 mb-4">
            <span className="h-px flex-1 bg-border" />
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Contact & Support
            </span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                href: WHATSAPP_CHAT_LINK,
                external: true,
                icon: MessageCircle,
                title: 'WhatsApp',
                value: WHATSAPP_NUMBER,
                desc: 'Chat with Admin',
                iconClass: 'text-green-600 dark:text-green-400',
                badge: 'Live',
              },
              {
                href: 'mailto:support@buy-data360.com',
                icon: LifeBuoy,
                title: 'Support',
                value: 'support@buy-data360.com',
                desc: 'Help & refunds',
                iconClass: 'text-blue-600 dark:text-blue-400',
              },
              {
                href: 'mailto:sales@buy-data360.com',
                icon: Tag,
                title: 'Sales',
                value: 'sales@buy-data360.com',
                desc: 'Bulk packages',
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
            ].map(({ href, external, icon: Icon, title, value, desc, iconClass, badge }) => (
              <li key={title}>
                <a
                  href={href}
                  {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="h-full flex flex-col gap-2 p-3.5 rounded-2xl bg-card border border-border hover:border-primary/40 hover:shadow-md transition-all group relative"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-8 h-8 rounded-xl bg-muted flex items-center justify-center">
                      <Icon className={\`w-4 h-4 \${iconClass}\`} />
                    </div>
                    {badge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        {badge}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-[12px] font-semibold text-foreground leading-tight group-hover:text-primary transition-colors">{title}</div>
                    <div className="text-[10.5px] text-muted-foreground leading-tight mt-0.5">{desc}</div>
                    <div className="text-[11px] text-foreground/80 truncate mt-1.5 font-medium">{value}</div>
                  </div>
                </a>
              </li>
            ))}
          </ul>

          {/* Bottom Bar: Copyright + Theme Toggle */}
          <div className="flex items-center justify-between mt-6 pt-4 border-t border-border/50 text-[11px] text-muted-foreground">
            <span>© {new Date().getFullYear()} DATA360. All rights reserved.</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              className="h-7 px-2.5 gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </Button>
          </div>
        </div>
      </footer>

      {/* Floating Instant WhatsApp Button for Guests */}
      <div className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-50 flex items-center gap-2.5 group">
        <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card/95 backdrop-blur-md border border-border text-xs font-semibold text-foreground shadow-lg group-hover:border-emerald-500/40 transition-all pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          Chat with Admin
        </span>
        <a
          href={WHATSAPP_CHAT_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className="w-12 h-12 rounded-full bg-[#25D366] text-white shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 flex items-center justify-center transition-all"
          aria-label="Chat with Admin on WhatsApp"
        >
          <MessageCircle className="w-6 h-6 fill-white text-white" />
        </a>
      </div>

      <InstallBanner />
    </div>
  );
}
`;

// 2. Update src/components/landing/GuestNetworkPicker.tsx
const guestPickerContent = `import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Search, GraduationCap, UserPlus, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import mtnLogo from '@/assets/mtn-logo.png';
import telecelLogo from '@/assets/telecel-logo.png';
import atLogo from '@/assets/at-logo.png';

const fadeUp = { hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } };
const stagger = { visible: { transition: { staggerChildren: 0.05 } } };

type Provider = {
  key: 'MTN' | 'Telecel' | 'AirtelTigo';
  name: string;
  tagline: string;
  logo: string;
  accentBg: string;
  borderHover: string;
  tagColor: string;
};

const PROVIDERS: Provider[] = [
  {
    key: 'MTN',
    name: 'MTN',
    tagline: 'Instant UP2U Delivery',
    logo: mtnLogo,
    accentBg: 'bg-yellow-400/90',
    borderHover: 'hover:border-yellow-400/50',
    tagColor: 'text-amber-600 dark:text-amber-400 bg-amber-500/10',
  },
  {
    key: 'Telecel',
    name: 'Telecel',
    tagline: 'Direct Super-Fast Bundles',
    logo: telecelLogo,
    accentBg: 'bg-red-500',
    borderHover: 'hover:border-red-500/50',
    tagColor: 'text-rose-600 dark:text-rose-400 bg-rose-500/10',
  },
  {
    key: 'AirtelTigo',
    name: 'AirtelTigo',
    tagline: 'Big Time & Direct Bundles',
    logo: atLogo,
    accentBg: 'bg-primary',
    borderHover: 'hover:border-primary/50',
    tagColor: 'text-blue-600 dark:text-blue-400 bg-blue-500/10',
  },
];

export default function GuestNetworkPicker({ affiliateCode = '' }: { affiliateCode?: string }) {
  const buildLink = (network: string) => {
    const params = new URLSearchParams({ network });
    if (affiliateCode) params.set('ref', affiliateCode);
    return \`/guest-buy?\${params.toString()}\`;
  };

  return (
    <section className="px-2 py-4 sm:py-6">
      <div className="container mx-auto max-w-md sm:max-w-2xl">
        {/* Section heading */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          className="text-center mb-5"
        >
          <h2 className="text-base sm:text-lg font-display font-bold text-foreground tracking-tight">
            Buy Without Creating an Account
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">Select your preferred telecom network below.</p>
        </motion.div>

        {/* Network cards */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={stagger}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {PROVIDERS.map((p) => (
            <motion.div key={p.key} variants={fadeUp}>
              <Link to={buildLink(p.key)} className="block group h-full">
                <div className={\`h-full flex sm:flex-col items-center sm:items-start justify-between gap-3 p-4 rounded-2xl bg-card border border-border \${p.borderHover} hover:shadow-md hover:-translate-y-0.5 transition-all\`}>
                  <div className="flex items-center sm:flex-col sm:items-start gap-3 w-full">
                    <div className={\`w-12 h-12 rounded-xl \${p.accentBg} flex items-center justify-center shrink-0 shadow-xs\`}>
                      <img src={p.logo} alt={p.name} className="w-8 h-8 rounded-lg object-cover" />
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <div className="text-sm font-bold text-foreground flex items-center gap-1.5">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                        {p.tagline}
                      </div>
                    </div>
                  </div>
                  <div className="mt-auto pt-1 sm:pt-2 w-full flex items-center justify-end sm:justify-between text-xs font-semibold text-primary">
                    <span className="hidden sm:inline-block text-[11px] text-muted-foreground">Select network</span>
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-primary group-hover:translate-x-0.5 transition-transform">
                      Buy Data <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>

        {/* Track Transaction Bar */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
          className="mt-5"
        >
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-card/60 backdrop-blur-xs border border-border">
            <div className="text-left text-xs">
              <span className="font-semibold text-foreground">Already placed an order?</span>{' '}
              <span className="text-muted-foreground">Check your delivery and payment status.</span>
            </div>
            <Link to="/guest/track" className="w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto h-8 px-3.5 text-xs font-semibold bg-background hover:bg-muted border-border rounded-xl shadow-2xs gap-1.5"
              >
                <Search className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Track Transaction</span>
              </Button>
            </Link>
          </div>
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
                desc: 'BECE & WASSCE Checkers',
                cta: 'Buy Checker',
                tone: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',
              },
              {
                to: affiliateCode ? \`/guest/afa?ref=\${encodeURIComponent(affiliateCode)}\` : '/guest/afa',
                icon: UserPlus,
                title: 'MTN AFA',
                desc: 'Quick registration for lines',
                cta: 'Register Line',
                tone: 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-300',
              },
            ].map(({ to, icon: Icon, title, desc, cta, tone }) => (
              <Link key={title} to={to} className="block group">
                <div className="h-full flex flex-col gap-2.5 p-3.5 sm:p-4 rounded-2xl bg-card border border-border hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 transition-all">
                  <div className={\`w-10 h-10 rounded-xl \${tone} flex items-center justify-center\`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-bold text-foreground leading-tight">{title}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{desc}</div>
                  </div>
                  <div className="mt-auto pt-1 inline-flex items-center gap-1 text-[11.5px] font-bold text-primary">
                    {cta} <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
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
`;

fs.writeFileSync('src/pages/LandingPage.tsx', landingContent, 'utf8');
fs.writeFileSync('src/components/landing/GuestNetworkPicker.tsx', guestPickerContent, 'utf8');

console.log('? Successfully rewritten LandingPage.tsx and GuestNetworkPicker.tsx!');
console.log('? All changes ready for git commit and push.');

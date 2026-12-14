import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import logo from '@/assets/logo.png';
import { Eye, EyeOff, Zap, Shield, Clock, Mail, Send, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { validateEmail, validatePhone, validatePassword, normalizePhone } from '@/lib/validation';
import { toast as sonnerToast } from 'sonner';

export default function CustomerAuthPage() {
  const [searchParams] = useSearchParams();
  const refCode = searchParams.get('ref') || '';
  const [tab, setTab] = useState<'login' | 'signup'>(refCode ? 'signup' : 'login');
  const [signupResult, setSignupResult] = useState<{ email: string; needsVerification: boolean; userId?: string } | null>(null);

  // Show "Check your email" screen after signup with verification ON
  if (signupResult?.needsVerification) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-primary/10 via-background to-background flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="w-full max-w-md bg-card border border-border/60 rounded-[28px] p-6 sm:p-8 shadow-xl text-center"
        >
          <div className="flex items-center justify-center gap-2.5 mb-5">
            <img src={logo} alt="DATA360" className="w-10 h-10 rounded-xl object-cover shadow-sm ring-1 ring-border/40" />
            <span className="font-display font-bold text-xl text-foreground tracking-tight">DATA360</span>
          </div>

          <div className="w-14 h-14 rounded-full bg-amber-500/15 flex items-center justify-center mx-auto mb-4">
            <Mail className="w-7 h-7 text-amber-500" />
          </div>
          <h1 className="font-display font-bold text-2xl text-foreground tracking-tight mb-2">Check Your Email</h1>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            We've sent a verification link to <span className="text-foreground font-semibold">{signupResult.email}</span>. Please click the link to verify your account.
          </p>

          <ResendVerificationInline email={signupResult.email} />

          <Button
            variant="outline"
            className="w-full rounded-xl mt-6 h-11 text-sm font-semibold border-border/70"
            onClick={() => { setSignupResult(null); setTab('login'); }}
          >
            Back to Login
          </Button>
        </motion.div>
      </div>
    );
  }

  // Show "Account created" screen after signup with verification OFF
  if (signupResult && !signupResult.needsVerification) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-br from-primary/10 via-background to-background flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="w-full max-w-md bg-card border border-border/60 rounded-[28px] p-6 sm:p-8 shadow-xl text-center"
        >
          <div className="flex items-center justify-center gap-2.5 mb-5">
            <img src={logo} alt="DATA360" className="w-10 h-10 rounded-xl object-cover shadow-sm ring-1 ring-border/40" />
            <span className="font-display font-bold text-xl text-foreground tracking-tight">DATA360</span>
          </div>

          <div className="w-14 h-14 rounded-full bg-emerald-500/15 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-7 h-7 text-emerald-500" />
          </div>
          <h1 className="font-display font-bold text-2xl text-foreground tracking-tight mb-2">Account Created!</h1>
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            Your account is ready. You can now sign in to your dashboard.
          </p>

          <Button
            className="w-full rounded-xl h-11 text-sm font-semibold !bg-primary text-primary-foreground shadow-md"
            onClick={() => { setSignupResult(null); setTab('login'); }}
          >
            Continue to Sign In
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between bg-gradient-to-b from-primary/20 via-background to-background sm:items-center sm:justify-center sm:p-6 sm:bg-slate-900/40">
      {/* Mobile Top Curved Header Banner (Native App Style) */}
      <div className="relative sm:hidden w-full pt-8 pb-10 px-5 bg-gradient-to-br from-primary via-blue-600 to-indigo-700 text-white overflow-hidden">
        <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/10 blur-xl pointer-events-none" />
        <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-white/10 blur-lg pointer-events-none" />
        
        <div className="relative flex items-center justify-between mb-4">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/90 hover:text-white transition-colors py-1 px-2.5 rounded-full bg-white/15 backdrop-blur-xs">
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
          <div className="flex items-center gap-2">
            <img src={logo} alt="DATA360" className="w-6 h-6 rounded-md object-cover ring-1 ring-white/30" />
            <span className="font-display font-bold text-sm tracking-tight text-white">DATA360</span>
          </div>
        </div>

        <h1 className="text-2xl font-display font-extrabold tracking-tight text-white">
          {tab === 'login' ? 'Sign In' : 'Create Account'}
        </h1>
        <p className="text-xs text-white/80 mt-0.5">
          {tab === 'login' ? 'Access your instant data & wallet' : 'Join DATA360 for discounted data & tools'}
        </p>
      </div>

      {/* Main Full-Bleed Sheet on Mobile / Centered Floating Card on Desktop */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="w-full sm:max-w-md flex-1 sm:flex-initial flex flex-col justify-between -mt-4 sm:mt-0 rounded-t-[32px] sm:rounded-[28px] bg-card border-t sm:border border-border/60 shadow-2xl p-6 sm:p-8"
      >
        <div>
          {/* Desktop Logo Header (Hidden on Mobile) */}
          <div className="hidden sm:flex items-center justify-between mb-6">
            <Link to="/" className="flex items-center gap-2.5">
              <img src={logo} alt="DATA360" className="w-9 h-9 rounded-xl object-cover shadow-2xs ring-1 ring-border/40" />
              <div>
                <span className="font-display font-bold text-lg text-foreground tracking-tight block leading-tight">DATA360</span>
                <span className="text-[10px] text-muted-foreground/60 font-semibold tracking-wider uppercase">Portal</span>
              </div>
            </Link>
            <Link to="/" className="text-xs text-muted-foreground hover:text-foreground font-medium flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </Link>
          </div>

          {/* Top Capsule Switcher (Log in / Create account) */}
          <div className="p-1 rounded-2xl bg-muted/80 border border-border/60 flex items-center gap-1 mb-6">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all duration-150 ${
                tab === 'login'
                  ? '!bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => setTab('signup')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all duration-150 ${
                tab === 'signup'
                  ? '!bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Create account
            </button>
          </div>

          {/* Header Title & Custom Business Copy */}
          <div className="mb-6">
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-foreground tracking-tight">
              {tab === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
              {tab === 'login'
                ? 'Sign in to buy data, manage your wallet, and track orders.'
                : 'Get instant data delivery, wallet top-ups, and referral earnings.'}
            </p>
          </div>

          {/* Active Form */}
          {tab === 'login' ? (
            <LoginForm onSwitchToSignup={() => setTab('signup')} />
          ) : (
            <SignupForm
              onSuccess={(result) => setSignupResult(result)}
              initialRefCode={refCode}
            />
          )}
        </div>

        {/* Trust Badges Footer */}
        <div className="mt-8 pt-5 border-t border-border/40 flex items-center justify-around text-muted-foreground/70 text-xs">
          <div className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-primary" />
            <span className="font-medium text-[11px]">Instant Delivery</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-primary" />
            <span className="font-medium text-[11px]">Secure MoMo</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-primary" />
            <span className="font-medium text-[11px]">24/7 Active</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function ResendVerificationInline({ email }: { email: string }) {
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleResend = useCallback(async () => {
    if (sending || cooldown > 0) return;
    setSending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
      });
      if (error) throw error;
      sonnerToast.success('Verification email sent!', { description: 'Check your inbox for a new verification link.' });
      setCooldown(60);
      setSent(true);
    } catch {
      sonnerToast.error('Failed to send', { description: 'Please try again in a moment.' });
    } finally {
      setSending(false);
    }
  }, [email, sending, cooldown]);

  return (
    <div className="pt-1">
      <button
        onClick={handleResend}
        disabled={sending || cooldown > 0}
        className="inline-flex items-center justify-center gap-2 text-sm font-medium text-amber-500 hover:text-amber-600 disabled:opacity-50 transition-colors"
      >
        <Send className="w-3.5 h-3.5" />
        {sending ? 'Sending...' : cooldown > 0 ? `Resend in ${cooldown}s` : sent ? 'Resend again' : 'Resend verification email'}
      </button>
    </div>
  );
}

function LoginForm({ onSwitchToSignup }: { onSwitchToSignup: () => void }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [accountNotFound, setAccountNotFound] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountNotFound(false);
    if (!identifier || !password) {
      toast({ title: 'Missing credentials', description: 'Please enter your phone number, username or email and password.', variant: 'destructive' });
      return;
    }
    setLoading(true);

    let emailToUse = identifier.trim();

    // Check if phone or username (doesn't contain '@')
    if (!emailToUse.includes('@')) {
      const { data: resolvedEmail, error } = await supabase.rpc('get_email_by_identifier' as any, { p_identifier: emailToUse });
      if (!resolvedEmail || error) {
        const { data: usernameEmail } = await supabase.rpc('get_email_by_username', { p_username: emailToUse });
        if (!usernameEmail) {
          setLoading(false);
          setAccountNotFound(true);
          return;
        }
        emailToUse = usernameEmail;
      } else {
        emailToUse = resolvedEmail;
      }
    }

    const result = await login(emailToUse, password);
    setLoading(false);
    if (result.success) {
      setTimeout(() => navigate('/dashboard'), 150);
    } else {
      if (/invalid.*credentials/i.test(result.message || '')) {
        setAccountNotFound(true);
      } else {
        toast({ title: 'Sign-in unsuccessful', description: result.message || 'Please check your credentials and try again.', variant: 'destructive' });
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {accountNotFound && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm">
          <p className="font-semibold text-destructive mb-1 text-[13px]">Sign-in unsuccessful</p>
          <p className="text-muted-foreground mb-2 text-xs leading-relaxed">We couldn't sign you in with those details. Please check your credentials or create an account.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-destructive/30 text-destructive hover:bg-destructive/15 rounded-xl text-xs font-semibold"
            onClick={onSwitchToSignup}
          >
            Create an Account
          </Button>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-foreground block">Phone, Username or Email</label>
        <Input
          placeholder="024XXXXXXX or name@example.com"
          value={identifier}
          onChange={e => { setIdentifier(e.target.value); setAccountNotFound(false); }}
          className="h-12 rounded-xl bg-background border-border/70 text-sm px-3.5 focus-visible:ring-primary shadow-2xs"
          autoComplete="username"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-foreground block">Password</label>
          <Link to="/reset-password" className="text-xs font-semibold text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Input
            type={showPw ? 'text' : 'password'}
            placeholder="••••••••"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="h-12 rounded-xl bg-background border-border/70 text-sm px-3.5 pr-11 focus-visible:ring-primary shadow-2xs"
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShowPw(!showPw)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="w-full h-12 rounded-xl font-bold text-sm !bg-primary text-primary-foreground shadow-md hover:shadow-lg transition-all active:scale-[0.99] mt-2"
      >
        {loading ? 'Logging in...' : 'Log In'}
      </Button>
    </form>
  );
}

function SignupForm({ onSuccess, initialRefCode = '' }: { onSuccess: (result: { email: string; needsVerification: boolean; userId?: string }) => void; initialRefCode?: string }) {
  const [form, setForm] = useState({ username: '', email: '', phone: '', password: '', referral_code: initialRefCode });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signup } = useAuth();
  const { toast } = useToast();

  const update = (k: string, v: string) => {
    setForm(f => ({ ...f, [k]: v }));
    setErrors(e => ({ ...e, [k]: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    if (!form.username.trim() || form.username.trim().length < 2) newErrors.username = 'Username is required (at least 2 characters)';
    const emailErr = validateEmail(form.email);
    if (emailErr) newErrors.email = emailErr;
    const phoneErr = validatePhone(form.phone);
    if (phoneErr) newErrors.phone = phoneErr;
    const pwErr = validatePassword(form.password);
    if (pwErr) newErrors.password = pwErr;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Check duplicate email
    const { data: existingEmail } = await supabase
      .from('customers')
      .select('id')
      .eq('email', form.email.trim().toLowerCase())
      .not('status', 'in', '("deleted","archived")')
      .is('deleted_at', null)
      .maybeSingle();
    if (existingEmail) {
      toast({ title: 'Email already registered', description: 'An account with this email already exists. Try logging in instead.', variant: 'destructive' }); return;
    }

    // Check duplicate phone
    const { data: existingPhone } = await supabase
      .from('customers')
      .select('id')
      .eq('phone', form.phone.trim())
      .not('status', 'in', '("deleted","archived")')
      .is('deleted_at', null)
      .maybeSingle();
    if (existingPhone) {
      toast({ title: 'Phone number already registered', description: 'An account with this phone number already exists. Try logging in instead.', variant: 'destructive' }); return;
    }

    // Check duplicate username
    const { data: resolvedEmail } = await supabase.rpc('get_email_by_username', { p_username: form.username.trim() });
    if (resolvedEmail) {
      toast({ title: 'Username unavailable', description: 'This username is already taken. Please choose a different one.', variant: 'destructive' }); return;
    }

    setLoading(true);
    const result = await signup({
      full_name: form.username.trim(),
      email: form.email,
      phone: form.phone,
      password: form.password,
      referral_code: form.referral_code,
      username: form.username.trim(),
    });
    setLoading(false);

    if (result.success) {
      onSuccess({
        email: form.email.trim().toLowerCase(),
        needsVerification: result.needsVerification ?? false,
        userId: result.userId,
      });
    } else {
      toast({ title: 'Signup failed', description: result.message || 'Something went wrong. Please try again or contact support.', variant: 'destructive' });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div className="space-y-1">
        <label className="text-xs font-semibold text-foreground block">Username *</label>
        <Input
          placeholder="e.g. kwame360"
          value={form.username}
          onChange={e => update('username', e.target.value)}
          className="h-11 rounded-xl bg-background border-border/70 text-sm px-3.5 focus-visible:ring-primary shadow-2xs"
          autoComplete="username"
        />
        {errors.username && <p className="text-xs text-destructive">{errors.username}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold text-foreground block">Email *</label>
        <Input
          type="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={e => update('email', e.target.value)}
          className="h-11 rounded-xl bg-background border-border/70 text-sm px-3.5 focus-visible:ring-primary shadow-2xs"
          autoComplete="email"
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold text-foreground block">Phone *</label>
        <Input
          placeholder="0241234567"
          value={form.phone}
          onChange={e => update('phone', normalizePhone(e.target.value))}
          className="h-11 rounded-xl bg-background border-border/70 text-sm px-3.5 focus-visible:ring-primary shadow-2xs"
          autoComplete="tel"
          type="tel"
          inputMode="numeric"
        />
        {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold text-foreground block">Password *</label>
        <div className="relative">
          <Input
            type={showPw ? 'text' : 'password'}
            placeholder="Min 6 characters"
            value={form.password}
            onChange={e => update('password', e.target.value)}
            className="h-11 rounded-xl bg-background border-border/70 text-sm px-3.5 pr-11 focus-visible:ring-primary shadow-2xs"
            autoComplete="new-password"
          />
          <button
            type="button"
            onClick={() => setShowPw(!showPw)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="w-full h-12 rounded-xl font-bold text-sm !bg-primary text-primary-foreground shadow-md hover:shadow-lg transition-all active:scale-[0.99] mt-3"
      >
        {loading ? 'Creating account...' : 'Create Account'}
      </Button>
    </form>
  );
}

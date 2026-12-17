import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import logo from '@/assets/logo.png';
import { Eye, EyeOff, Mail, Send, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { validateEmail, validatePhone, validatePassword } from '@/lib/validation';
import { toast as sonnerToast } from 'sonner';

export default function CustomerAuthPage() {
    const location = useLocation();
  const [searchParams] = useSearchParams();
  const refCode = searchParams.get('ref') || '';
  const isSignupRoute = location.pathname === '/signup' || location.pathname === '/register' || searchParams.get('tab') === 'signup' || Boolean(refCode);
  const [tab, setTab] = useState(isSignupRoute ? 'signup' : 'login');

  // Keep tab in sync if route changes
  useEffect(() => {
    if (location.pathname === '/signup' || location.pathname === '/register' || searchParams.get('tab') === 'signup' || searchParams.get('ref')) {
      setTab('signup');
    } else if (location.pathname === '/login') {
      setTab('login');
    }
  }, [location.pathname, searchParams]);
  const [signupResult, setSignupResult] = useState<{ email: string; needsVerification: boolean; userId?: string } | null>(null);

  // Post-signup: Verification required
  if (signupResult?.needsVerification) {
    return (
      <div className="min-h-dvh bg-slate-900/60 dark:bg-slate-950 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full max-w-sm rounded-[28px] bg-card p-6 shadow-2xl border border-border/40 text-center space-y-4"
        >
          <div className="w-14 h-14 rounded-full bg-amber-500/20 flex items-center justify-center mx-auto">
            <Mail className="w-7 h-7 text-amber-500" />
          </div>
          <h1 className="font-display font-bold text-xl text-foreground">Check Your Email</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            We've sent a verification link to <span className="text-foreground font-medium">{signupResult.email}</span>. Click the link in your email to verify your account.
          </p>
          <ResendVerificationInline email={signupResult.email} />
          <div className="pt-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl text-xs w-full h-10"
              onClick={() => { setSignupResult(null); setTab('login'); }}
            >
              Back to Login
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Post-signup: Auto-confirmed
  if (signupResult && !signupResult.needsVerification) {
    return (
      <div className="min-h-dvh bg-slate-900/60 dark:bg-slate-950 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full max-w-sm rounded-[28px] bg-card p-6 shadow-2xl border border-border/40 text-center space-y-4"
        >
          <div className="w-14 h-14 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7 text-emerald-500" />
          </div>
          <h1 className="font-display font-bold text-xl text-foreground">Account Created!</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Your account has been created successfully. You can now log in to continue.
          </p>
          <Button
            className="w-full h-11 rounded-xl !bg-primary text-primary-foreground font-semibold !bg-none"
            onClick={() => { setSignupResult(null); setTab('login'); }}
          >
            Go to Login
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh w-full flex flex-col sm:items-center sm:justify-center bg-[#2563EB] sm:bg-slate-900/40 sm:dark:bg-slate-950/80 sm:p-6 sm:py-12">
      {/* -- MOBILE BLUE HEADER (Takes ~1/3 of the phone screen, ONLY 'Sign In') -- */}
      <header className="sm:hidden min-h-[20vh] max-h-[160px] flex flex-col justify-end items-center pb-5 pt-8 px-6 bg-gradient-to-b from-blue-700 via-blue-600 to-[#2563EB] text-white">
        <h1 className="text-3xl font-extrabold tracking-tight drop-shadow-sm">
          {tab === 'login' ? 'Sign In' : 'Create Account'}
        </h1>
      </header>

      {/* -- WHITE CARD CONTAINER (Mobile: Fills all remaining space to bottom; Desktop: Centered elevated card) -- */}
      <main className="flex-1 w-full bg-card rounded-t-[32px] sm:rounded-[28px] sm:max-w-md sm:flex-initial sm:border sm:border-border/60 sm:shadow-2xl px-6 pt-7 pb-16 sm:p-8 flex flex-col justify-between">
        <div className="w-full">
          {/* Desktop Logo (Centered Square) */}
          <div className="hidden sm:flex flex-col items-center mb-5">
            <img
              src={logo}
              alt="DATA360"
              className="w-14 h-14 rounded-2xl object-cover shadow-md border border-border/40"
            />
          </div>

          {/* Heading & Subtitle */}
          <div className="text-center mb-5">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              {tab === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {tab === 'login'
                ? 'Sign in to buy data, manage your wallet, and track orders.'
                : 'Join DATA360 for instant bundles, resale profits, and fast MoMo checkout.'}
            </p>
          </div>

          {/* Capsule Switcher: [ Log in ] [ Create account ] */}
          <div className="p-1 rounded-full bg-muted/80 border border-border/50 grid grid-cols-2 gap-1 mb-6">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`py-2 text-xs sm:text-sm font-semibold rounded-full transition-all duration-200 ${
                tab === 'login'
                  ? '!bg-[#2563EB] text-white shadow-sm !bg-none'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => setTab('signup')}
              className={`py-2 text-xs sm:text-sm font-semibold rounded-full transition-all duration-200 ${
                tab === 'signup'
                  ? '!bg-[#2563EB] text-white shadow-sm !bg-none'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Create account
            </button>
          </div>

          {/* Form Area */}
          {tab === 'login' ? (
            <LoginForm onSwitchToSignup={() => setTab('signup')} />
          ) : (
            <SignupForm
              onSuccess={(result) => setSignupResult(result)}
              initialRefCode={refCode}
            />
          )}
        </div>
      </main>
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
      toast({
        title: 'Missing credentials',
        description: 'Please enter your phone number, username, or email and password.',
        variant: 'destructive',
      });
      return;
    }
    setLoading(true);

    let emailToUse = identifier.trim();

    if (!emailToUse.includes('@')) {
      const { data: resolvedEmail, error } = await supabase.rpc('get_email_by_identifier', {
        p_identifier: emailToUse,
      });

      if (!resolvedEmail || error) {
        const { data: fallbackEmail } = await supabase.rpc('get_email_by_username', {
          p_username: emailToUse,
        });
        if (!fallbackEmail) {
          setLoading(false);
          setAccountNotFound(true);
          return;
        }
        emailToUse = fallbackEmail;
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
        toast({
          title: 'Sign-in unsuccessful',
          description: result.message || 'Please check your credentials and try again.',
          variant: 'destructive',
        });
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {accountNotFound && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive">
          <p className="font-semibold mb-1">Sign-in unsuccessful</p>
          <p className="text-muted-foreground mb-2">
            No active account matches those details. Check your phone, username, or password.
          </p>
          <button
            type="button"
            onClick={onSwitchToSignup}
            className="text-xs font-semibold text-primary underline"
          >
            Create a new account
          </button>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-foreground mb-1.5">
          Phone, Username or Email
        </label>
        <Input
          placeholder="024XXXXXXX or name@example.com"
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            setAccountNotFound(false);
          }}
          className="h-11 rounded-xl bg-background border-border"
          autoComplete="username"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-foreground mb-1.5">
          Password
        </label>
        <div className="relative">
          <Input
            type={showPw ? 'text' : 'password'}
            placeholder="��������"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 rounded-xl bg-background border-border pr-11"
          <Input type={showPw ? 'text' : 'password'} placeholder={"\u2022".repeat(8)} value={password} onChange={e => setPassword(e.target.value)} className="auth-input pr-12" autoComplete="current-password" />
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

      {/* Log In Button */}
      <Button
        type="submit"
        disabled={loading}
        className="w-full h-12 rounded-xl !bg-[#2563EB] hover:!bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-600/25 !bg-none mt-2"
      >
        {loading ? 'Signing in...' : 'Log In'}
      </Button>

      {/* Forgot Password Link (Blue & Centered beneath Log In) */}
      <div className="text-center pt-2">
        <Link
          to="/reset-password"
          className="text-xs sm:text-sm text-[#2563EB] hover:text-blue-700 hover:underline font-medium transition-colors"
        >
          Forgot your password?
        </Link>
      </div>
    </form>
  );
}

function SignupForm({
  onSuccess,
  initialRefCode = '',
}: {
  onSuccess: (result: { email: string; needsVerification: boolean; userId?: string }) => void;
  initialRefCode?: string;
}) {
  const [form, setForm] = useState({
    username: '',
    email: '',
    phone: '',
    password: '',
    referral_code: initialRefCode,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signup } = useAuth();
  const { toast } = useToast();

  const update = (k: string, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    if (!form.username.trim() || form.username.trim().length < 2) {
      newErrors.username = 'Username is required (at least 2 characters)';
    }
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

    setLoading(true);

    const { data: existingEmail } = await supabase
      .from('customers')
      .select('id')
      .eq('email', form.email.trim().toLowerCase())
      .not('status', 'in', '("deleted","archived")')
      .is('deleted_at', null)
      .maybeSingle();

    if (existingEmail) {
      setLoading(false);
      toast({
        title: 'Email already registered',
        description: 'An account with this email already exists. Try logging in.',
        variant: 'destructive',
      });
      return;
    }

    const { data: existingPhone } = await supabase
      .from('customers')
      .select('id')
      .eq('phone', form.phone.trim())
      .not('status', 'in', '("deleted","archived")')
      .is('deleted_at', null)
      .maybeSingle();

    if (existingPhone) {
      setLoading(false);
      toast({
        title: 'Phone already registered',
        description: 'An account with this phone number already exists.',
        variant: 'destructive',
      });
      return;
    }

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
      });
    } else {
      toast({
        title: 'Sign-up failed',
        description: result.message || 'Could not create account. Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-foreground mb-1">Username</label>
        <Input
          placeholder="your_username"
          value={form.username}
          onChange={(e) => update('username', e.target.value)}
          className="h-11 rounded-xl bg-background border-border"
          autoComplete="username"
        />
        {errors.username && <p className="text-[11px] text-destructive mt-1">{errors.username}</p>}
      </div>

      <div>
        <label className="block text-xs font-medium text-foreground mb-1">Email Address</label>
        <Input
          type="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={(e) => update('email', e.target.value)}
          className="h-11 rounded-xl bg-background border-border"
          autoComplete="email"
        />
        {errors.email && <p className="text-[11px] text-destructive mt-1">{errors.email}</p>}
      </div>

      <div>
        <label className="block text-xs font-medium text-foreground mb-1">Phone Number</label>
        <Input
          placeholder="024XXXXXXX"
          value={form.phone}
          onChange={(e) => update('phone', e.target.value)}
          className="h-11 rounded-xl bg-background border-border"
          autoComplete="tel"
        />
        {errors.phone && <p className="text-[11px] text-destructive mt-1">{errors.phone}</p>}
      </div>

      <div>
        <label className="block text-xs font-medium text-foreground mb-1">Password</label>
        <div className="relative">
          <Input
            type={showPw ? 'text' : 'password'}
            placeholder="Min. 6 characters"
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
            className="h-11 rounded-xl bg-background border-border pr-11"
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
        {errors.password && <p className="text-[11px] text-destructive mt-1">{errors.password}</p>}
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="w-full h-12 rounded-xl !bg-[#2563EB] hover:!bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-600/25 !bg-none mt-2"
      >
        {loading ? 'Creating account...' : 'Create Account'}
      </Button>
    </form>
  );
}

function ResendVerificationInline({ email }: { email: string }) {
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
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
      sonnerToast.success('Verification email sent!', {
        description: 'Check your inbox for a new verification link.',
      });
      setCooldown(60);
      setSent(true);
    } catch {
      sonnerToast.error('Failed to send', {
        description: 'Please try again in a moment.',
      });
    } finally {
      setSending(false);
    }
  }, [email, sending, cooldown]);

  return (
    <div className="pt-1">
      <button
        onClick={handleResend}
        disabled={sending || cooldown > 0}
        className="inline-flex items-center justify-center gap-2 text-sm font-medium text-[#2563EB] hover:text-blue-700 disabled:opacity-50 transition-colors"
      >
        <Send className="w-3.5 h-3.5" />
        {sending
          ? 'Sending...'
          : cooldown > 0
          ? `Resend in ${cooldown}s`
          : sent
          ? 'Resend again'
          : 'Resend verification email'}
      </button>
    </div>
  );
}

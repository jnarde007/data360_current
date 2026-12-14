import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import logo from '@/assets/logo.png';
import { Eye, EyeOff, Mail, Send, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { toast as sonnerToast } from 'sonner';

export default function CustomerAuthPage() {
  const [searchParams] = useSearchParams();
  const refCode = searchParams.get('ref') || '';
  const initialTab = searchParams.get('tab') === 'signup' || refCode ? 'signup' : 'login';
  const [tab, setTab] = useState<'login' | 'signup'>(initialTab);
  const [signupResult, setSignupResult] = useState<{ email: string; needsVerification: boolean; userId?: string } | null>(null);

  // Verification Screen
  if (signupResult?.needsVerification) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md bg-card border border-border p-6 sm:p-8 rounded-[28px] shadow-xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 flex items-center justify-center mx-auto border border-amber-500/30">
            <Mail className="w-7 h-7 text-amber-500" />
          </div>
          <h1 className="font-display font-bold text-2xl text-foreground">Check Your Email</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            We've sent a verification link to <span className="text-foreground font-semibold">{signupResult.email}</span>. Please verify your email to continue.
          </p>
          <ResendVerificationInline email={signupResult.email} />
          <Button variant="outline" className="w-full rounded-xl" onClick={() => { setSignupResult(null); setTab('login'); }}>
            Back to Login
          </Button>
        </motion.div>
      </div>
    );
  }

  // Account Created Screen
  if (signupResult && !signupResult.needsVerification) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md bg-card border border-border p-6 sm:p-8 rounded-[28px] shadow-xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 flex items-center justify-center mx-auto border border-emerald-500/30">
            <CheckCircle2 className="w-7 h-7 text-emerald-500" />
          </div>
          <h1 className="font-display font-bold text-2xl text-foreground">Account Created!</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Your account is ready. You can now log in to buy data and manage your wallet.
          </p>
          <Button className="w-full rounded-xl !bg-primary text-primary-foreground font-semibold" onClick={() => { setSignupResult(null); setTab('login'); }}>
            Go to Login
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col justify-between">
      {/* 1. Phone View: Curved Royal Blue Header with ONLY "Sign In" / "Create Account" */}
      <div className="sm:hidden bg-gradient-to-br from-blue-600 via-primary to-indigo-700 text-white px-6 pt-12 pb-14 text-center shadow-inner">
        <h1 className="text-3xl font-display font-extrabold tracking-tight">
          {tab === 'login' ? 'Sign In' : 'Create Account'}
        </h1>
      </div>

      {/* 2. Main Sheet / Container */}
      <div className="flex-1 flex items-start sm:items-center justify-center sm:p-6 -mt-6 sm:mt-0 relative z-10">
        <div className="w-full sm:max-w-md bg-card sm:border sm:border-border rounded-t-[32px] sm:rounded-[28px] p-6 sm:p-8 shadow-xl sm:shadow-2xl">
          
          {/* Desktop Only: Square DATA360 Logo in Box (Centered) */}
          <div className="hidden sm:flex justify-center mb-6">
            <div className="w-14 h-14 rounded-2xl p-2 bg-card border border-border shadow-sm flex items-center justify-center">
              <img src={logo} alt="DATA360" className="w-full h-full object-contain rounded-xl" />
            </div>
          </div>

          {/* Heading & Subtitle */}
          <div className="text-left sm:text-center mb-5">
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-foreground tracking-tight">
              {tab === 'login' ? 'Welcome back' : 'Create account'}
            </h2>
            <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">
              {tab === 'login'
                ? 'Sign in to buy data, manage your wallet, and track orders.'
                : 'Sign up to buy data bundles, register AFA, and resell.'}
            </p>
          </div>

          {/* Capsule Switcher: [ Log in ] [ Create account ] */}
          <div className="p-1 rounded-2xl bg-muted/80 border border-border flex items-center mb-6">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`flex-1 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all duration-150 ${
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
              className={`flex-1 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all duration-150 ${
                tab === 'signup'
                  ? '!bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Create account
            </button>
          </div>

          {/* Forms */}
          {tab === 'login' ? (
            <LoginForm onSwitchToSignup={() => setTab('signup')} />
          ) : (
            <SignupForm onSuccess={(result) => setSignupResult(result)} initialRefCode={refCode} />
          )}
        </div>
      </div>
    </div>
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
      sonnerToast.success('Verification email sent!', { description: 'Check your inbox for a new link.' });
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
        className="inline-flex items-center justify-center gap-2 text-xs font-semibold text-primary hover:underline disabled:opacity-50"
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
      toast({ title: 'Missing credentials', description: 'Please enter your phone, username or email and password.', variant: 'destructive' });
      return;
    }
    setLoading(true);

    let emailToUse = identifier.trim();

    // Supports Ghanaian phone numbers (0XXXXXXXXX) and usernames
    if (!emailToUse.includes('@')) {
      const { data: resolvedEmail } = await supabase.rpc('get_email_by_identifier', { p_identifier: emailToUse });
      if (resolvedEmail) {
        emailToUse = resolvedEmail;
      } else {
        const { data: fallbackEmail } = await supabase.rpc('get_email_by_username', { p_username: emailToUse });
        if (fallbackEmail) {
          emailToUse = fallbackEmail;
        } else {
          setLoading(false);
          setAccountNotFound(true);
          return;
        }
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
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-foreground">
          <p className="font-semibold text-destructive mb-1">Sign-in unsuccessful</p>
          <p className="text-muted-foreground mb-2">We couldn't sign you in with those details. Please check your credentials.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-lg text-xs"
            onClick={onSwitchToSignup}
          >
            Create an Account
          </Button>
        </div>
      )}

      {/* Field 1: Phone, Username or Email */}
      <div>
        <label className="text-xs font-semibold text-foreground block mb-1.5">
          Phone, Username or Email
        </label>
        <Input
          placeholder="024XXXXXXX or name@example.com"
          value={identifier}
          onChange={(e) => { setIdentifier(e.target.value); setAccountNotFound(false); }}
          className="h-12 rounded-xl bg-background border-border focus:border-primary text-sm px-3.5"
          autoComplete="username"
        />
      </div>

      {/* Field 2: Password */}
      <div>
        <label className="text-xs font-semibold text-foreground block mb-1.5">
          Password
        </label>
        <div className="relative">
          <Input
            type={showPw ? 'text' : 'password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-12 rounded-xl bg-background border-border focus:border-primary text-sm px-3.5 pr-11"
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShowPw(!showPw)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            aria-label={showPw ? 'Hide password' : 'Show password'}
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Primary Action: Log In */}
      <Button
        type="submit"
        disabled={loading}
        className="w-full h-12 rounded-xl !bg-primary hover:!bg-primary/90 text-primary-foreground font-semibold text-sm shadow-md shadow-primary/25 !bg-none transition-all mt-2"
      >
        {loading ? 'Signing in...' : 'Log In'}
      </Button>

      {/* Centered Forgot Password Link */}
      <div className="text-center pt-2">
        <Link
          to="/reset-password"
          className="text-xs font-medium text-muted-foreground hover:text-primary transition-colors hover:underline"
        >
          Forgot your password?
        </Link>
      </div>
    </form>
  );
}

function SignupForm({ onSuccess, initialRefCode }: { onSuccess: (result: { email: string; needsVerification: boolean; userId?: string }) => void; initialRefCode?: string }) {
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [refCode, setRefCode] = useState(initialRefCode || '');
  const [loading, setLoading] = useState(false);
  const { signup } = useAuth();
  const { toast } = useToast();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone || !username || !email || !password) {
      toast({ title: 'Missing details', description: 'Please fill in all fields.', variant: 'destructive' });
      return;
    }
    setLoading(true);
    const res = await signup(email, password, { phone, username, referralCode: refCode });
    setLoading(false);
    if (res.success) {
      onSuccess({ email, needsVerification: res.needsVerification || false, userId: res.userId });
    } else {
      toast({ title: 'Registration failed', description: res.message || 'Please check your information.', variant: 'destructive' });
    }
  };

  return (
    <form onSubmit={handleSignup} className="space-y-3.5">
      <div>
        <label className="text-xs font-semibold text-foreground block mb-1.5">Phone Number</label>
        <Input placeholder="024XXXXXXX" value={phone} onChange={e => setPhone(e.target.value)} className="h-11 rounded-xl bg-background border-border text-sm" />
      </div>
      <div>
        <label className="text-xs font-semibold text-foreground block mb-1.5">Username</label>
        <Input placeholder="johndoe" value={username} onChange={e => setUsername(e.target.value)} className="h-11 rounded-xl bg-background border-border text-sm" />
      </div>
      <div>
        <label className="text-xs font-semibold text-foreground block mb-1.5">Email Address</label>
        <Input type="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} className="h-11 rounded-xl bg-background border-border text-sm" />
      </div>
      <div>
        <label className="text-xs font-semibold text-foreground block mb-1.5">Password</label>
        <div className="relative">
          <Input type={showPw ? 'text' : 'password'} placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} className="h-11 rounded-xl bg-background border-border text-sm pr-10" />
          <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>
      <Button type="submit" disabled={loading} className="w-full h-12 rounded-xl !bg-primary text-primary-foreground font-semibold text-sm shadow-md shadow-primary/25 !bg-none mt-2">
        {loading ? 'Creating account...' : 'Create Account'}
      </Button>
    </form>
  );
}

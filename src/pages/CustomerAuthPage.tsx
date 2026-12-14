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
    if (!identifier.trim() || !password) {
      toast({
        title: 'Missing credentials',
        description: 'Please enter your phone number, username, or email and password to continue.',
        variant: 'destructive',
      });
      return;
    }
    setLoading(true);

    let emailToUse = identifier.trim();

    // If identifier is not already an email, resolve via RPC (matches username or phone)
    if (!emailToUse.includes('@')) {
      const { data: resolvedEmail, error } = await supabase.rpc('get_email_by_identifier', {
        p_identifier: emailToUse,
      });

      if (!resolvedEmail || error) {
        setLoading(false);
        setAccountNotFound(true);
        return;
      }
      emailToUse = resolvedEmail;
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
    <form onSubmit={handleSubmit} className="space-y-3">
      {accountNotFound && (
        <div className="rounded-xl border border-red-400/50 bg-red-950/80 backdrop-blur-sm p-3.5 text-sm">
          <p className="font-semibold text-red-300 mb-1 text-[13px]">Sign-in unsuccessful</p>
          <p className="text-white/80 mb-2.5 text-xs leading-relaxed">
            We couldn't sign you in with those details. Please check your phone number, username, or email and password, then try again.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-red-400/40 bg-red-500/20 text-white hover:bg-red-500/30 rounded-lg text-xs font-medium"
            onClick={onSwitchToSignup}
          >
            Create an Account
          </Button>
        </div>
      )}
      <div>
        <label className="auth-label">Phone, Username or Email</label>
        <Input
          placeholder="054XXXXXXX, username, or email"
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            setAccountNotFound(false);
          }}
          className="auth-input mt-1"
          autoComplete="username"
        />
      </div>
      <div>
        <label className="auth-label">Password</label>
        <div className="relative mt-1">
          <Input
            type={showPw ? 'text' : 'password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="auth-input pr-12"
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShowPw(!showPw)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>
      <div className="text-right">
        <Link
          to="/reset-password"
          className="text-xs text-muted-foreground hover:text-primary hover:underline font-medium"
        >
          Forgot password?
        </Link>
      </div>
      <Button type="submit" disabled={loading} className="auth-btn">
        {loading ? 'Logging in...' : 'Log In'}
      </Button>
    </form>
  );
}

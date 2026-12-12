import { Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import { CustomerLayout } from '@/components/CustomerLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { formatGHS } from '@/lib/utils';
import { Store, Menu, ArrowLeft, ChevronRight, Settings, Plus, Copy, ExternalLink, TrendingUp, ShoppingBag, Wallet, Users, Loader2, Eye, ArrowDownToLine, Upload, MousePointerClick, ShoppingCart, CheckCircle2, Clock, AlertTriangle, XCircle, PauseCircle, Download, GraduationCap, Phone, Search, type LucideIcon } from 'lucide-react';
import { StoreOnboardingTour } from '@/components/store/StoreOnboardingTour';
import { exportRowsToCSV, csvTimestamp } from '@/lib/csv-export';
import { buildStoreWithdrawalHistory, type StoreWithdrawalHistoryItem } from '@/lib/store-withdrawal-history';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { StatusBadge } from '@/components/StatusBadge';
import { Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis, CartesianGrid, Bar, BarChart, Pie, PieChart, Cell, Legend, Area, AreaChart } from 'recharts';

interface StoreRow {
  id: string; name: string; slug: string; description: string; logo_url: string; banner_url: string; status: string; created_at: string;
  owner_id?: string;
  contact_whatsapp?: string; contact_group_link?: string; contact_email?: string;
  afa_enabled?: boolean; afa_price?: number;
  rejection_reason?: string | null; rejected_at?: string | null;
  onboarding_completed?: boolean | null;
  onboarding_step?: number | null;
}
interface PriceItem { id: string; network: string; size: string; product: string; price: number; }
interface CheckerProduct { id: string; name: string; exam_type: string; price: number; status: string; }
interface StoreProduct { id: string; kind: 'data'|'checker'; price_item_id: string | null; checker_product_id: string | null; selling_price: number; active: boolean; }
interface WalletRow { available_balance: number; pending_balance: number; withdrawn_balance: number; locked_balance?: number; }
type Withdrawal = StoreWithdrawalHistoryItem;

const PERIODS = [
  { v: 'all', l: 'All Time' },
  { v: 'today', l: 'Today' },
  { v: 'week', l: 'This Week' },
  { v: 'month', l: 'This Month' },
  { v: 'year', l: 'This Year' },
  { v: 'custom', l: 'Custom Range' },
];

const SOURCE_COLORS = ['hsl(var(--primary))', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6', '#64748b'];

function periodRange(period: string, from?: string, to?: string): { from: Date; to: Date } {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const start = new Date(now);
  if (period === 'all') start.setTime(new Date('2024-01-01').getTime());
  else if (period === 'today') start.setHours(0, 0, 0, 0);
  else if (period === 'week') { start.setDate(now.getDate() - 6); start.setHours(0, 0, 0, 0); }
  else if (period === 'month') { start.setDate(1); start.setHours(0, 0, 0, 0); }
  else if (period === 'year') { start.setMonth(0, 1); start.setHours(0, 0, 0, 0); }
  else if (period === 'custom' && from && to) {
    return { from: new Date(from + 'T00:00:00'), to: new Date(to + 'T23:59:59') };
  }
  return { from: start, to: end };
}

export default function MyStorePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [financialWallet, setFinancialWallet] = useState<WalletRow | null>(null);
  const [financialWithdrawals, setFinancialWithdrawals] = useState<Withdrawal[]>([]);
  const [financialHistoryError, setFinancialHistoryError] = useState<string | null>(null);
  const [storeLogoFailed, setStoreLogoFailed] = useState(false);
  const justCreatedStoreIdRef = useRef<string | null>(null);
  const autoTourShownRef = useRef<Set<string>>(new Set());

  const loadStores = useCallback(async (showLoading = true) => {
    if (!user?.id) return;
    if (showLoading) setLoading(true);
    const { data } = await supabase.from('stores' as any).select('*').neq('status', 'deleted').order('created_at', { ascending: false });
    const rows = (data as any) || [];
    setStores(rows);
    if (rows.length && !activeStoreId) {
      const live = rows.find((r: StoreRow) => r.status !== 'rejected');
      setActiveStoreId((live || rows[0]).id);
    }
    if (showLoading) setLoading(false);
  }, [user?.id, activeStoreId]);

  useEffect(() => { loadStores(); }, [loadStores]);

  // Realtime: refresh when any of the user's stores change status (admin approval, etc.)
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`my-stores-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores', filter: `owner_id=eq.${user.id}` }, () => loadStores(false))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, loadStores]);

  const handleCreate = async () => {
    if (!newName.trim() || !newSlug.trim()) {
      toast({ title: 'Missing fields', description: 'Name and slug are required.', variant: 'destructive' });
      return;
    }
    setCreating(true);
    const { data, error } = await supabase.rpc('create_store' as any, {
      p_name: newName.trim(),
      p_slug: newSlug.trim().toLowerCase(),
      p_description: newDesc.trim(),
    });
    setCreating(false);
    if (error) {
      toast({ title: 'Could not create store', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Store submitted for approval', description: 'An admin will review your store shortly. You can set up products in the meantime.' });
    const newStoreId = (data as any)?.store_id || '';
    if (newStoreId) {
      supabase.functions.invoke('store-owner-notify', {
        body: { event: 'store_created', store_id: newStoreId },
      }).catch(() => {});
    }
    setNewName(''); setNewSlug(''); setNewDesc('');
    setActiveStoreId(newStoreId);
    justCreatedStoreIdRef.current = newStoreId;
    loadStores();
  };

  const activeStore = stores.find(s => s.id === activeStoreId);
  const storeNameParts = (activeStore?.name || '').trim().split(/\s+/).filter(Boolean);
  const storeMonogram = (storeNameParts.length > 1
    ? storeNameParts.slice(0, 2).map(part => part.charAt(0)).join('')
    : (storeNameParts[0] || '').slice(0, 2)
  ).toUpperCase() || 'ST';

  useEffect(() => {
    setStoreLogoFailed(false);
  }, [activeStore?.id, activeStore?.logo_url]);

  const loadStoreFinancial = useCallback(async () => {
    const walletTransfersQuery = supabase.from('wallet_transactions')
      .select('id, amount, description, reference, created_at, type')
      .eq('type', 'credit')
      .like('reference', 'STW-%')
      .order('created_at', { ascending: false })
      .limit(200);
    const ownerWalletTransfersQuery = activeStore?.owner_id
      ? walletTransfersQuery.eq('customer_id', activeStore.owner_id)
      : walletTransfersQuery;
    const [w, payouts, legacy, walletTransfers] = await Promise.all([
      supabase.from('store_wallets' as any).select('*').maybeSingle(),
      supabase.from('payouts')
        .select('id, short_id, amount, status, created_at, completed_at, momo_number, momo_name, paystack_transfer_reference, admin_note, failure_reason, network')
        .eq('payout_type', 'store')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase.from('store_withdrawals' as any).select('*').order('created_at', { ascending: false }).limit(200),
      ownerWalletTransfersQuery,
    ]);

    setFinancialWallet((w.data as any) || { available_balance: 0, pending_balance: 0, withdrawn_balance: 0, locked_balance: 0 });
    const historyErrors = [w.error, payouts.error, legacy.error, walletTransfers.error].filter(Boolean);
    if (historyErrors.length) {
      console.error('Could not load all store financial history:', historyErrors);
      setFinancialHistoryError('Some financial history could not be loaded. Please refresh and try again.');
    } else {
      setFinancialHistoryError(null);
    }

    setFinancialWithdrawals(buildStoreWithdrawalHistory({
      payouts: payouts.data || [],
      legacyWithdrawals: legacy.data || [],
      walletTransfers: walletTransfers.data || [],
    }));
  }, [activeStore?.owner_id]);

  useEffect(() => {
    if (activeStore) void loadStoreFinancial();
  }, [activeStore?.id, loadStoreFinancial]);

  useEffect(() => {
    if (!activeStore) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void loadStoreFinancial(); }, 300);
    };
    const channel = supabase
      .channel('store-earnings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_wallets' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_withdrawals' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payouts' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wallet_transactions' }, refresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [activeStore?.id, loadStoreFinancial]);

  const availableStoreProfit = Number(financialWallet?.available_balance || 0);
  const hasPendingStorePayout = financialWithdrawals.some(
    w => w.source === 'payout' && ['pending_approval', 'approved', 'processing'].includes(w.status),
  );

    // Onboarding tour is opened explicitly by user action, preventing unwanted popups
  useEffect(() => {
    // Disabled background popup to ensure seamless navigation across tabs
  }, []);

    const handleRestartTour = useCallback(() => {
    if (activeStore?.id) {
      try {
        window.localStorage.removeItem(`store_tour_seen_v1:${activeStore.id}`);
        window.localStorage.removeItem(`store_tour_done_v1:${activeStore.id}`);
      } catch { /* noop */ }
      autoTourShownRef.current.delete(activeStore.id);
    }
    setTourStep(0);
    setTourOpen(true);
  }, [activeStore?.id]);

    if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (stores.length === 0) {
    return (
      <CustomerLayout>
        <div className="space-y-6 max-w-2xl mx-auto py-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Store className="w-6 h-6 text-primary" />
              <h2 className="text-xl font-bold">Create Your First Store</h2>
            </div>
            <p className="text-sm text-muted-foreground">Sell data bundles at your own prices and earn the difference. Share your store link to start selling.</p>
            <CreateStoreForm
              name={newName} setName={setNewName} slug={newSlug} setSlug={setNewSlug}
              desc={newDesc} setDesc={setNewDesc} onCreate={handleCreate} loading={creating}
            />
          </Card>
        </div>
      </CustomerLayout>
    );
  }

  if (activeStore?.status === 'rejected') {
    return (
      <CustomerLayout>
        <div className="space-y-4 max-w-2xl mx-auto py-6">
          <StoreStatusCard store={activeStore} />
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Store className="w-6 h-6 text-primary" />
              <h2 className="text-xl font-bold">Create a New Store</h2>
            </div>
            <p className="text-sm text-muted-foreground">Fix the issue mentioned above and resubmit. Your new store will go through review again.</p>
            <CreateStoreForm
              name={newName} setName={setNewName} slug={newSlug} setSlug={setNewSlug}
              desc={newDesc} setDesc={setNewDesc} onCreate={handleCreate} loading={creating}
            />
          </Card>
        </div>
      </CustomerLayout>
    );
  }

  return (
    <div className="min-h-screen bg-muted/20 dark:bg-background text-foreground flex flex-col">
      {/* Standalone Merchant Studio Navigation Bar */}
      <header className="sticky top-0 z-30 w-full border-b border-border/50 bg-background/85 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 rounded-full border border-border/50 bg-muted/40 px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Link to="/dashboard">
                <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                Portal
              </Link>
            </Button>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-2.5">
              {activeStore?.logo_url && !storeLogoFailed ? (
                <img
                  src={activeStore.logo_url}
                  alt={`${activeStore.name} logo`}
                  onError={() => setStoreLogoFailed(true)}
                  className="h-8 w-8 shrink-0 rounded-xl border border-border/80 object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-xs font-bold text-primary">
                  {storeMonogram}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <span className="max-w-[140px] truncate text-sm font-semibold text-foreground sm:max-w-[220px]">
                    {activeStore?.name}
                  </span>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    activeStore?.status === 'active'
                      ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${activeStore?.status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {activeStore?.status ? `${activeStore.status.charAt(0).toUpperCase()}${activeStore.status.slice(1)}` : 'Store'}
                  </span>
                </div>
                <div className="truncate text-[10px] text-muted-foreground">store/{activeStore?.slug}</div>
              </div>
          </div>

          {/* Desktop 3-Lines (☰) Store Menu Button */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMoreOpen(true)}
              className="h-9 gap-2 text-xs font-semibold border-border/80 hover:bg-muted/60 rounded-xl"
            >
              <Menu className="w-4 h-4" />
              <span>Store Menu</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Merchant Studio Workspace */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 w-full flex-1 space-y-6 pb-24 sm:pb-28">
        {activeStore && (activeStore.status === 'pending' || activeStore.status === 'suspended') && (
          <StoreStatusCard store={activeStore} />
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsContent value="dashboard" className="m-0 focus-visible:outline-none">
            <AnalyticsTab storeId={activeStore.id} mode="overview" />
          </TabsContent>
          <TabsContent value="products" className="m-0 focus-visible:outline-none">
            <StoreProductsTab storeId={activeStore.id} />
          </TabsContent>
          <TabsContent value="orders" className="m-0 focus-visible:outline-none">
            <StoreOrdersTab storeId={activeStore.id} />
          </TabsContent>
          <TabsContent value="financial" className="m-0 focus-visible:outline-none">
            <StoreFinancialTab
              storeId={activeStore.id}
              wallet={financialWallet}
              withdrawals={financialWithdrawals}
              historyError={financialHistoryError}
              onWithdraw={() => setWithdrawOpen(true)}
            />
          </TabsContent>
          <TabsContent value="settings" className="m-0 focus-visible:outline-none">
            <StoreSettingsTab store={activeStore} onSaved={loadStores} onRestartTour={handleRestartTour} />
          </TabsContent>
        </Tabs>
      </main>

      <nav
        aria-label="Merchant navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-background/85 backdrop-blur-md border-t border-border/50 px-3 py-1.5 shadow-lg"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        <div className="grid grid-cols-5 max-w-lg mx-auto">
          {[
            { id: 'dashboard', label: 'Overview', icon: TrendingUp },
            { id: 'products', label: 'Products', icon: ShoppingBag },
            { id: 'orders', label: 'Orders', icon: ShoppingCart },
            { id: 'financial', label: 'Earnings', icon: Wallet },
          ].map(item => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition-colors ${
                  active
                    ? 'text-primary font-semibold bg-primary/10'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <item.icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* 5th Button: More (☰) Drawer */}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium transition-colors ${
              activeTab === 'settings'
                ? 'text-primary font-semibold bg-primary/10'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Menu className="w-5 h-5" strokeWidth={activeTab === 'settings' ? 2.2 : 1.8} />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Sheet / Drawer */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-md p-4 sm:p-6 h-full overflow-y-auto z-50"
        >
          <SheetHeader className="text-left">
            <div className="flex items-center gap-3 border-b border-border/50 pb-4 pr-10">
              {activeStore?.logo_url && !storeLogoFailed ? (
                <img
                  src={activeStore.logo_url}
                  alt={activeStore.name}
                  onError={() => setStoreLogoFailed(true)}
                  className="h-10 w-10 shrink-0 rounded-xl border border-border/80 object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-sm font-bold text-primary">
                  {(activeStore?.name || 'ST').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="min-w-0 truncate text-base font-semibold leading-tight text-foreground">
                    {activeStore?.name || 'My Store'}
                  </SheetTitle>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    activeStore?.status === 'active'
                      ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${activeStore?.status === 'active' ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'}`} />
                    {activeStore?.status === 'active'
                      ? 'Active'
                      : activeStore?.status
                        ? `${activeStore.status.charAt(0).toUpperCase()}${activeStore.status.slice(1)}`
                        : 'Store'}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">store/{activeStore?.slug}</p>
              </div>
            </div>
          </SheetHeader>

          <div className="py-4">
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setMoreOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="group flex w-full items-center justify-between rounded-2xl border border-border/60 bg-card/60 p-3.5 text-left transition-all hover:bg-muted/50 active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-muted/60 text-foreground transition-colors group-hover:text-primary">
                    <Settings className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">Store Settings</p>
                    <p className="truncate text-[11px] text-muted-foreground">Branding, WhatsApp contact &amp; pricing</p>
                  </div>
                </div>
                <ChevronRight className="ml-2 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
              </button>

              {activeStore && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    const url = `${window.location.origin}/store/${encodeURIComponent(activeStore.slug)}`;
                    try {
                      if (navigator.clipboard && window.isSecureContext) {
                        navigator.clipboard.writeText(url)
                          .then(() => toast({ title: 'Store link copied!', description: url }))
                          .catch(() => {
                            const ta = document.createElement('textarea');
                            ta.value = url;
                            document.body.appendChild(ta);
                            ta.select();
                            document.execCommand('copy');
                            document.body.removeChild(ta);
                            toast({ title: 'Store link copied!', description: url });
                          });
                      } else {
                        const ta = document.createElement('textarea');
                        ta.value = url;
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand('copy');
                        document.body.removeChild(ta);
                        toast({ title: 'Store link copied!', description: url });
                      }
                    } catch {
                      toast({ title: 'Store Link', description: url });
                    }
                  }}
                  className="group flex w-full items-center justify-between rounded-2xl border border-border/60 bg-card/60 p-3.5 text-left transition-all hover:bg-muted/50 active:scale-[0.99]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-muted/60 text-foreground transition-colors group-hover:text-primary">
                      <Copy className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">Copy Store Link</p>
                      <p className="truncate text-[11px] text-muted-foreground">Share link with customers</p>
                    </div>
                  </div>
                  <ChevronRight className="ml-2 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                </button>
              )}

              {activeStore && (
                <a
                  href={`/store/${encodeURIComponent(activeStore.slug)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMoreOpen(false)}
                  className="group flex w-full items-center justify-between rounded-2xl border border-border/60 bg-card/60 p-3.5 text-left transition-all hover:bg-muted/50 active:scale-[0.99]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-muted/60 text-foreground transition-colors group-hover:text-primary">
                      <ExternalLink className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">View Live Store</p>
                      <p className="truncate text-[11px] text-muted-foreground">Open customer-facing shop</p>
                    </div>
                  </div>
                  <ChevronRight className="ml-2 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                </a>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  window.setTimeout(handleRestartTour, 350);
                }}
                className="group flex w-full items-center justify-between rounded-2xl border border-border/60 bg-card/60 p-3.5 text-left transition-all hover:bg-muted/50 active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-muted/60 text-foreground transition-colors group-hover:text-primary">
                    <GraduationCap className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">Setup Tutorial</p>
                    <p className="truncate text-[11px] text-muted-foreground">Replay walkthrough</p>
                  </div>
                </div>
                <ChevronRight className="ml-2 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
              </button>
            </div>

            <div className="my-4 border-t border-border/60" />

            <Link
              to="/dashboard"
              onClick={() => setMoreOpen(false)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border/50 bg-muted/30 p-3.5 text-left transition-colors hover:bg-muted/60"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-background/70 text-muted-foreground">
                  <ArrowLeft className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Back to DATA360 Portal</p>
                  <p className="truncate text-[11px] text-muted-foreground">Return to main customer portal</p>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">← Back</span>
            </Link>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl p-4 sm:p-6"
        >
          <SheetHeader className="mb-5 pr-8 text-left">
            <SheetTitle>Withdraw Store Profit</SheetTitle>
            <SheetDescription>Choose where you want your available store earnings sent.</SheetDescription>
          </SheetHeader>
          <RequestStorePayoutCard
            available={availableStoreProfit}
            hasPending={hasPendingStorePayout}
            onDone={loadStoreFinancial}
          />
        </SheetContent>
      </Sheet>

      {activeStore && activeStore.status !== 'rejected' && activeStore.status !== 'deleted' && (
        <StoreOnboardingTour store={activeStore} open={tourOpen} initialStep={tourStep}
          onOpenChange={setTourOpen}
          onCompleted={() => loadStores(false)}
        />
      )}
    </div>
  );
}

function CreateStoreForm({ name, setName, slug, setSlug, desc, setDesc, onCreate, loading }: any) {
  return (
    <div className="space-y-3">
      <div>
        <Label>Store name</Label>
        <Input value={name} onChange={e => { setName(e.target.value); if (!slug) setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)); }} placeholder="e.g. Kofi Data Hub" />
      </div>
      <div>
        <Label>Store URL slug</Label>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">/store/</span>
          <Input value={slug} onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40))} placeholder="kofi-data-hub" />
        </div>
        <p className="text-[11px] text-muted-foreground mt-1">3-40 chars, lowercase letters, numbers, hyphens.</p>
      </div>
      <div>
        <Label>Description (optional)</Label>
        <Textarea value={desc} onChange={e => setDesc(e.target.value)} placeholder="What does your store sell?" rows={2} />
      </div>
      <Button onClick={onCreate} disabled={loading}>
        {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
        Create Store
      </Button>
    </div>
  );
}

function StoreStatusCard({ store }: { store: StoreRow }) {
  if (store.status === 'pending') {
    return (
      <Card className="p-5 border-amber-500/40 bg-amber-500/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">Pending review</div>
              <h3 className="text-lg font-bold mt-0.5">Your store is awaiting admin approval</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              "{store.name}" is hidden from buyers while an admin reviews it. We typically respond within 24 hours.
            </p>
            <div className="text-sm text-foreground/90">
              <div className="font-semibold mb-1">What you can do now:</div>
              <ul className="list-disc pl-5 space-y-0.5 text-muted-foreground">
                <li>Add products and set your selling prices under <span className="font-medium text-foreground">Products</span>.</li>
                <li>Polish your logo, banner and description under <span className="font-medium text-foreground">Settings</span>.</li>
                <li>Add WhatsApp and contact details so buyers can reach you once you're live.</li>
              </ul>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (store.status === 'rejected') {
    return (
      <Card className="p-5 border-destructive/40 bg-destructive/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-destructive/20 flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5 text-destructive" />
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-destructive">Not approved</div>
              <h3 className="text-lg font-bold mt-0.5">Your store was not approved</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              "{store.name}" was reviewed{store.rejected_at ? ` on ${new Date(store.rejected_at).toLocaleDateString()}` : ''} and could not be approved at this time.
            </p>
            {store.rejection_reason && (
              <div className="rounded-md border border-destructive/30 bg-background/60 p-3 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wide text-destructive mb-1">Reason from admin</div>
                <p className="text-foreground/90 whitespace-pre-wrap">{store.rejection_reason}</p>
              </div>
            )}
            <div className="text-sm text-foreground/90">
              <div className="font-semibold mb-1">Next steps:</div>
              <ul className="list-disc pl-5 space-y-0.5 text-muted-foreground">
                <li>Address the reason above (update business details, contact info, or pricing as needed).</li>
                <li>Create a new store below — you can reuse your original handle and name.</li>
                <li>Reach out via Support if you need clarification.</li>
              </ul>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (store.status === 'suspended') {
    return (
      <Card className="p-5 border-destructive/40 bg-destructive/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-destructive/20 flex items-center justify-center shrink-0">
            <PauseCircle className="w-5 h-5 text-destructive" />
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-destructive">Suspended</div>
              <h3 className="text-lg font-bold mt-0.5">Your store is currently suspended</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              "{store.name}" is hidden from buyers and cannot accept new orders. Please contact support for details on how to reactivate it.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return null;
}



function AnalyticsTab({ storeId, mode }: { storeId: string; mode: 'overview' | 'traffic' | 'funnel' | 'products' }) {
  const [period, setPeriod] = useState('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    const { from, to } = periodRange(period, customFrom, customTo);
    const { data, error } = await supabase.rpc('get_store_analytics' as any, {
      p_store_id: storeId, p_from: from.toISOString(), p_to: to.toISOString(),
    });
    if (!error) setData(data);
    if (showSpinner) setLoading(false);
  }, [storeId, period, customFrom, customTo]);

  useEffect(() => { load(true); }, [load]);

  // Realtime: refresh dashboard automatically when store activity changes
  useEffect(() => {
    if (!storeId) return;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => load(false), 400);
    };
    const channel = supabase
      .channel(`store-analytics-${storeId}-${mode}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_orders', filter: `store_id=eq.${storeId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_visits', filter: `store_id=eq.${storeId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_product_clicks', filter: `store_id=eq.${storeId}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_checkout_initiations', filter: `store_id=eq.${storeId}` }, refresh)
      .subscribe();
    return () => {
      if (debounce) clearTimeout(debounce);
      supabase.removeChannel(channel);
    };
  }, [storeId, mode, load]);

  const summary = data?.summary || {};
  const series = (data?.series || []).map((d: any) => ({ ...d, day: new Date(d.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }));
  const hasChartData = (series || []).some((s: any) => Number(s.revenue || 0) > 0 || Number(s.orders || 0) > 0);
  const trafficTrend = (data?.traffic_trend || []).map((d: any) => ({ ...d, day: new Date(d.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }));
  const top = data?.top_products || [];
  const mostViewed = data?.most_viewed || [];
  const funnel = data?.funnel || {};
  const sources = data?.sources || [];
  const recent = data?.recent_orders || [];
  const visits = Number(funnel.visits || 0);
  const uniqueVisitors = Number(funnel.unique_visitors || 0);
  const clicks = Number(funnel.product_clicks || 0);
  const checkouts = Number(funnel.checkout_initiations || 0);
  const completed = Number(funnel.completed_orders || 0);
  const conv = visits > 0 ? ((completed / visits) * 100).toFixed(1) : '0';
  const avgSession = Number(summary.avg_session_seconds || 0);
  const returning = Number(summary.returning_visitors || 0);
  const returningPct = visits > 0 ? ((returning / visits) * 100).toFixed(1) : '0';
  const fmtSession = (s: number) => s >= 60 ? `${Math.floor(s/60)}m ${Math.round(s%60)}s` : `${Math.round(s)}s`;

  return (
    <div className="space-y-6 mt-4">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label className="text-xs">Period</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{PERIODS.map(p => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {period === 'custom' && (
          <>
            <div><Label className="text-xs">From</Label><Input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} /></div>
            <div><Label className="text-xs">To</Label><Input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} /></div>
          </>
        )}
      </div>

      {loading ? <Card className="p-8 text-center"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card> : (
        <>
          {mode === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <MetricCard label="Total Profit" value={formatGHS(Number(summary.total_profit || 0))} icon={TrendingUp} tone="success" />
                <MetricCard label="Total Revenue" value={formatGHS(Number(summary.total_revenue || 0))} icon={Wallet} />
                <MetricCard label="Orders Completed" value={String(completed)} icon={ShoppingBag} />
                <MetricCard label="Store Visits" value={String(visits)} icon={Eye} />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/50 bg-muted/20 px-4 py-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Conversion rate</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold">{conv}%</p>
                </div>
                <div className="h-8 w-px bg-border/70" />
                <div className="flex items-center gap-2">
                  <MousePointerClick className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Product clicks</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold">{clicks}</p>
                  </div>
                </div>
              </div>
              {hasChartData && (
                <Card className="rounded-2xl border-border/60 bg-card/75 p-4 backdrop-blur-sm">
                  <h4 className="mb-3 text-sm font-semibold">Revenue &amp; Profit Over Time</h4>
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={series}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="day" fontSize={11} />
                      <YAxis fontSize={11} />
                      <RTooltip formatter={(value: number) => formatGHS(Number(value))} />
                      <Legend />
                      <Line type="monotone" name="Revenue" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2} />
                      <Line type="monotone" name="Profit" dataKey="profit" stroke="#22c55e" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </Card>
              )}
              <Card className="rounded-2xl border-border/60 bg-card/75 p-4 backdrop-blur-sm">
                <h4 className="mb-3 text-sm font-semibold">Top Products</h4>
                {top.length === 0 ? <p className="text-sm text-muted-foreground">No sales yet.</p> : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Variant</TableHead><TableHead>Orders</TableHead><TableHead>Revenue</TableHead><TableHead>Profit</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {top.map((t: any, i: number) => (
                        <TableRow key={i}>
                          <TableCell>{t.network}</TableCell><TableCell>{t.size}</TableCell>
                          <TableCell>{t.orders}</TableCell>
                          <TableCell>{formatGHS(Number(t.revenue))}</TableCell>
                          <TableCell className="text-primary font-semibold">{formatGHS(Number(t.profit))}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
              <Card className="rounded-2xl border-border/60 bg-card/75 p-4 backdrop-blur-sm">
                <h4 className="mb-3 text-sm font-semibold">Recent Orders</h4>
                {recent.length === 0 ? <p className="text-sm text-muted-foreground">No orders yet.</p> : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Order</TableHead><TableHead>Product</TableHead><TableHead>Buyer</TableHead><TableHead>Paid</TableHead><TableHead>Profit</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {recent.map((r: any) => (
                        <TableRow key={r.id}>
                          <TableCell className="text-xs">{new Date(r.created_at).toLocaleString()}</TableCell>
                          <TableCell className="text-xs">{r.short_id || '—'}</TableCell>
                          <TableCell className="text-xs">{r.network} {r.size}</TableCell>
                          <TableCell className="text-xs">{r.buyer_phone}</TableCell>
                          <TableCell>{formatGHS(Number(r.amount_paid))}</TableCell>
                          <TableCell className="text-primary">{formatGHS(Number(r.profit))}</TableCell>
                          <TableCell><StatusBadge status={r.status} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </>
          )}

          {mode === 'traffic' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <MetricCard label="Visitors Today" value={String(summary.visitors_today || 0)} icon={Eye} tone="teal" />
                <MetricCard label="Visitors / 7d" value={String(summary.visitors_week || 0)} icon={Eye} tone="purple" />
                <MetricCard label="Visitors / 30d" value={String(summary.visitors_month || 0)} icon={Eye} tone="amber" />
                <MetricCard label="Unique Visitors (all-time)" value={String(summary.unique_visitors_total || 0)} icon={Users} tone="primary" />
                <MetricCard label="Returning visitors" value={`${returning} (${returningPct}%)`} icon={Users} tone="success" />
                <MetricCard label="Total Clicks" value={String(clicks)} icon={MousePointerClick} tone="purple" />
                <MetricCard label="Avg Session" value={fmtSession(avgSession)} icon={Clock} tone="amber" />
                <MetricCard label="Conversion Rate" value={`${Number(summary.conversion_rate || 0)}%`} icon={TrendingUp} tone="success" />
              </div>
              <Card className="p-4">
                <h4 className="text-sm font-semibold mb-3">Traffic Trend</h4>
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={trafficTrend}>
                    <defs>
                      <linearGradient id="visGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="uniqGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--teal))" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="hsl(var(--teal))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="day" fontSize={11} />
                    <YAxis fontSize={11} />
                    <RTooltip />
                    <Legend />
                    <Area type="monotone" name="Visits" dataKey="visits" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#visGrad)" strokeWidth={2} />
                    <Area type="monotone" name="Unique Visitors" dataKey="unique_visitors" stroke="hsl(var(--teal))" fillOpacity={1} fill="url(#uniqGrad)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>
              <Card className="p-4">
                <h4 className="text-sm font-semibold mb-3">Traffic Sources</h4>
                {sources.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No visits in this period yet.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    <ResponsiveContainer width="100%" height={240}>
                      <PieChart>
                        <Pie data={sources} dataKey="visits" nameKey="source" cx="50%" cy="50%" outerRadius={80} label>
                          {sources.map((_: any, i: number) => <Cell key={i} fill={SOURCE_COLORS[i % SOURCE_COLORS.length]} />)}
                        </Pie>
                        <Legend />
                        <RTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <Table>
                      <TableHeader><TableRow><TableHead>Source</TableHead><TableHead>Visits</TableHead><TableHead>%</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {sources.map((s: any) => (
                          <TableRow key={s.source}>
                            <TableCell className="capitalize">{s.source}</TableCell>
                            <TableCell>{s.visits}</TableCell>
                            <TableCell>{visits ? ((Number(s.visits)/visits)*100).toFixed(1) : 0}%</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Card>
            </>
          )}

          {mode === 'products' && (
            <>
              <Card className="p-4">
                <h4 className="text-sm font-semibold mb-3">Most Viewed Products</h4>
                {mostViewed.length === 0 ? <p className="text-sm text-muted-foreground">No product views yet.</p> : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Variant</TableHead><TableHead>Views</TableHead><TableHead>Orders</TableHead><TableHead>Conversion</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {mostViewed.map((m: any, i: number) => (
                        <TableRow key={i}>
                          <TableCell>{m.network}</TableCell>
                          <TableCell>{m.size}</TableCell>
                          <TableCell className="font-semibold">{m.clicks}</TableCell>
                          <TableCell>{m.orders}</TableCell>
                          <TableCell className="text-primary">{Number(m.conversion_pct).toFixed(1)}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
              <Card className="p-4">
                <h4 className="text-sm font-semibold mb-3">Top Sellers (by revenue)</h4>
                {top.length === 0 ? <p className="text-sm text-muted-foreground">No sales yet.</p> : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Variant</TableHead><TableHead>Orders</TableHead><TableHead>Revenue</TableHead><TableHead>Profit</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {top.map((t: any, i: number) => (
                        <TableRow key={i}>
                          <TableCell>{t.network}</TableCell><TableCell>{t.size}</TableCell>
                          <TableCell>{t.orders}</TableCell>
                          <TableCell>{formatGHS(Number(t.revenue))}</TableCell>
                          <TableCell className="text-primary font-semibold">{formatGHS(Number(t.profit))}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </>
          )}

          {mode === 'funnel' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <FunnelStep label="Visits" value={visits} pct={100} icon={Eye} />
                <FunnelStep label="Product Clicks" value={clicks} pct={visits ? (clicks/visits)*100 : 0} icon={MousePointerClick} />
                <FunnelStep label="Checkout Started" value={checkouts} pct={visits ? (checkouts/visits)*100 : 0} icon={ShoppingCart} />
                <FunnelStep label="Purchased" value={completed} pct={visits ? (completed/visits)*100 : 0} icon={CheckCircle2} highlight />
              </div>
              <Card className="p-4">
                <h4 className="text-sm font-semibold mb-3">Conversion Funnel</h4>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart layout="vertical" data={[
                    { stage: 'Visits', count: visits },
                    { stage: 'Clicks', count: clicks },
                    { stage: 'Checkout', count: checkouts },
                    { stage: 'Purchased', count: completed },
                  ]}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis type="number" fontSize={11} />
                    <YAxis dataKey="stage" type="category" fontSize={12} width={90} />
                    <RTooltip />
                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
              <Card className="p-4 space-y-3">
                <h4 className="text-sm font-semibold">Funnel rates</h4>
                <RateRow label="Visit → Click" pct={visits ? (clicks/visits)*100 : 0} />
                <RateRow label="Click → Checkout" pct={clicks ? (checkouts/clicks)*100 : 0} />
                <RateRow label="Checkout → Purchase" pct={checkouts ? (completed/checkouts)*100 : 0} />
                <RateRow label="Overall Conversion" pct={Number(conv)} highlight />
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}

function FunnelStep({ label, value, pct, icon: Icon, highlight }: {
  label: string;
  value: ReactNode;
  pct: number;
  icon: LucideIcon;
  highlight?: boolean;
}) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <Card className="rounded-2xl border-border/60 bg-card/75 p-4 backdrop-blur-sm transition-all hover:border-border hover:shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="line-clamp-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-[11px]">{label}</span>
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border/40 bg-muted/60 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
      <p className={`font-mono text-xl font-bold tracking-tight sm:text-2xl ${highlight ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'}`}>{value}</p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full transition-all ${highlight ? 'bg-emerald-500' : 'bg-primary'}`} style={{ width: `${v}%` }} />
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground">{v.toFixed(1)}% of visits</p>
    </Card>
  );
}

function RateRow({ label, pct, highlight }: { label: string; pct: number; highlight?: boolean }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className={`font-mono ${highlight ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'font-semibold'}`}>{v.toFixed(1)}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full transition-all ${highlight ? 'bg-emerald-500' : 'bg-primary/70'}`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon, highlight, tone }: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  highlight?: boolean;
  tone?: 'primary' | 'success' | 'teal' | 'purple' | 'amber' | 'warning' | 'destructive';
}) {
  const isPositive = tone === 'success' || highlight;
  return (
    <Card className="rounded-2xl border-border/60 bg-card/75 p-4 backdrop-blur-sm transition-all hover:border-border hover:shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="line-clamp-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-[11px]">{label}</span>
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border/40 bg-muted/60 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
      <p className={`font-mono text-xl font-bold tracking-tight sm:text-2xl ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'}`}>{value}</p>
    </Card>
  );
}

type DraftRow = { key: string; kind: 'data' | 'checker'; productId: string; label1: string; label2: string; basePrice: number; price: string; active: boolean; origPrice: number; origActive: boolean; existed: boolean; };

const NETWORK_TABS: { value: string; label: string }[] = [
  { value: 'MTN', label: 'MTN' },
  { value: 'AirtelTigo', label: 'AirtelTigo' },
  { value: 'Telecel', label: 'Telecel' },
];

function StoreProductsTab({ storeId }: { storeId: string }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<PriceItem[]>([]);
  const [checkers, setCheckers] = useState<CheckerProduct[]>([]);
  const [mine, setMine] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'data' | 'checker'>('data');
  const [network, setNetwork] = useState<string>('MTN');
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const [pi, cp, sp] = await Promise.all([
      supabase.from('public_price_items' as any).select('*').eq('product', 'Data').order('network').order('price'),
      supabase.from('checker_products' as any).select('id, name, exam_type, price, status').eq('status', 'active').order('name'),
      supabase.from('store_products' as any).select('*').eq('store_id', storeId),
    ]);
    const piRows: PriceItem[] = (pi.data as any) || [];
    const cpRows: CheckerProduct[] = (cp.data as any) || [];
    const spRows: StoreProduct[] = (sp.data as any) || [];
    setItems(piRows);
    setCheckers(cpRows);
    setMine(spRows);
    const dataMap = Object.fromEntries(spRows.filter(m => m.kind === 'data').map(m => [m.price_item_id!, m]));
    const checkerMap = Object.fromEntries(spRows.filter(m => m.kind === 'checker').map(m => [m.checker_product_id!, m]));
    const next: Record<string, DraftRow> = {};
    piRows.forEach(p => {
      const sp = dataMap[p.id];
      next[`data:${p.id}`] = {
        key: `data:${p.id}`, kind: 'data', productId: p.id, label1: p.network, label2: p.size, basePrice: Number(p.price),
        price: Number(sp ? sp.selling_price : p.price).toFixed(2),
        active: sp ? sp.active : true,
        origPrice: sp ? Number(sp.selling_price) : Number(p.price),
        origActive: sp ? sp.active : true,
        existed: !!sp,
      };
    });
    cpRows.forEach(c => {
      const sp = checkerMap[c.id];
      next[`checker:${c.id}`] = {
        key: `checker:${c.id}`, kind: 'checker', productId: c.id, label1: c.name, label2: c.exam_type, basePrice: Number(c.price),
        price: Number(sp ? sp.selling_price : c.price).toFixed(2),
        active: sp ? sp.active : true,
        origPrice: sp ? Number(sp.selling_price) : Number(c.price),
        origActive: sp ? sp.active : true,
        existed: !!sp,
      };
    });
    setDrafts(next);
    setLoading(false);
  }, [storeId]);

  useEffect(() => { load(); }, [load]);

  // Realtime: refresh when products change for this store
  useEffect(() => {
    if (!storeId) return;
    const channel = supabase
      .channel(`store-products-${storeId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_products', filter: `store_id=eq.${storeId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [storeId, load]);

  const updateRow = (key: string, patch: Partial<DraftRow>) => {
    setDrafts(d => ({ ...d, [key]: { ...d[key], ...patch } }));
  };

  const dirtyKeys = useMemo(() => {
    return Object.values(drafts).filter(r => {
      const priceChanged = (parseFloat(r.price) || 0) !== r.origPrice;
      const activeChanged = r.active !== r.origActive;
      // also save newly-touched rows that don't exist yet but differ from base, OR active state different
      if (!r.existed) {
        return priceChanged || !r.active; // creating only when changed from defaults
      }
      return priceChanged || activeChanged;
    }).map(r => r.key);
  }, [drafts]);


  const saveAll = async () => {
    if (dirtyKeys.length === 0) { toast({ title: 'No changes to save' }); return; }
    setSaving(true);
    const results = await Promise.all(dirtyKeys.map(k => {
      const r = drafts[k];
      const p = (parseFloat(r.price) || 0).toFixed(2);
      return supabase.rpc('upsert_store_product' as any, {
        p_store_id: storeId, p_kind: r.kind, p_product_id: r.productId, p_selling_price: p, p_active: r.active,
      }).then(({ error }) => ({ key: k, error }));
    }));
    setSaving(false);
    const failed = results.filter(r => r.error);
    if (failed.length) {
      toast({ title: `${failed.length} failed`, description: failed[0].error?.message, variant: 'destructive' });
    } else {
      toast({ title: `Saved ${results.length} change${results.length > 1 ? 's' : ''}` });
    }
    load();
  };

  const resetAll = () => {
    setDrafts(d => {
      const next = { ...d };
      Object.values(next).forEach(r => {
        next[r.key] = { ...r, price: r.origPrice.toFixed(2), active: r.origActive };
      });
      return next;
    });
  };

  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;

  const networkRows = Object.values(drafts).filter(r => r.kind === 'data' && r.label1 === network);
  const checkerRows = Object.values(drafts).filter(r => r.kind === 'checker');

  return (
    <Card className="p-4 mt-4">
      <h4 className="text-sm font-semibold mb-1">Choose products and set your selling price</h4>
      <p className="text-xs text-muted-foreground mb-4">Your selling price must be at least the platform cost price. Your profit per sale is the difference. Edit anything and click <span className="font-semibold">Save changes</span> at the bottom.</p>

      <Tabs value={tab} onValueChange={(v) => setTab(v as any)} className="mb-3">
        <TabsList>
          <TabsTrigger value="data">Data Bundles</TabsTrigger>
          <TabsTrigger value="checker">Results Checkers</TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'data' && (
        <>
          <Tabs value={network} onValueChange={setNetwork} className="mb-3">
            <TabsList>
              {NETWORK_TABS.map(n => <TabsTrigger key={n.value} value={n.value}>{n.label}</TabsTrigger>)}
            </TabsList>
          </Tabs>


          <div className="space-y-2.5 md:hidden">
            {networkRows.length === 0
              ? <div className="rounded-2xl border border-dashed py-6 text-center text-xs text-muted-foreground">No bundles available for {network}.</div>
              : networkRows.map(r => <DraftRowView key={r.key} row={r} onChange={(p) => updateRow(r.key, p)} variant="mobile" />)}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader><TableRow><TableHead>Size</TableHead><TableHead>Cost Price</TableHead><TableHead>Your Price (GHS)</TableHead><TableHead>Profit</TableHead><TableHead>Active</TableHead></TableRow></TableHeader>
              <TableBody>
                {networkRows.length === 0 && <TableRow><TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">No bundles available for {network}.</TableCell></TableRow>}
                {networkRows.map(r => <DraftRowView key={r.key} row={r} onChange={(p) => updateRow(r.key, p)} variant="desktop" />)}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {tab === 'checker' && (
        <>
          <div className="space-y-2.5 md:hidden">
            {checkerRows.length === 0
              ? <div className="rounded-2xl border border-dashed py-6 text-center text-xs text-muted-foreground">No active checker products available.</div>
              : checkerRows.map(r => <DraftRowView key={r.key} row={r} showLabels onChange={(p) => updateRow(r.key, p)} variant="mobile" />)}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Exam</TableHead><TableHead>Cost Price</TableHead><TableHead>Your Price (GHS)</TableHead><TableHead>Profit</TableHead><TableHead>Active</TableHead></TableRow></TableHeader>
              <TableBody>
                {checkerRows.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-6">No active checker products available.</TableCell></TableRow>}
                {checkerRows.map(r => <DraftRowView key={r.key} row={r} showLabels onChange={(p) => updateRow(r.key, p)} variant="desktop" />)}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <div className="sticky bottom-0 z-30 mt-4 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur">
        <p className="text-xs text-muted-foreground">
          {dirtyKeys.length > 0 ? <span className="text-foreground font-semibold">{dirtyKeys.length} unsaved change{dirtyKeys.length > 1 ? 's' : ''}</span> : 'All changes saved'}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={resetAll} disabled={saving || dirtyKeys.length === 0}>Discard</Button>
          <Button onClick={saveAll} disabled={saving || dirtyKeys.length === 0}>
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Save changes{dirtyKeys.length > 0 ? ` (${dirtyKeys.length})` : ''}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function DraftRowView({ row, onChange, showLabels, variant }: {
  row: DraftRow;
  onChange: (patch: Partial<DraftRow>) => void;
  showLabels?: boolean;
  variant: 'mobile' | 'desktop';
}) {
  const priceNum = parseFloat(row.price) || 0;
  const profit = priceNum - row.basePrice;
  const dirty = priceNum !== row.origPrice || row.active !== row.origActive;
  const belowBase = priceNum < row.basePrice;
  if (variant === 'desktop') {
    return (
      <TableRow className={`hidden md:table-row ${dirty ? 'bg-primary/5' : ''}`}>
        {showLabels && <TableCell>{row.label1}</TableCell>}
        <TableCell>{row.label2}</TableCell>
        <TableCell>{formatGHS(row.basePrice)}</TableCell>
        <TableCell>
          <Input
            type="number"
            step="0.01"
            value={row.price}
            onChange={e => onChange({ price: e.target.value })}
            onBlur={() => {
              const val = parseFloat(row.price);
              if (!isNaN(val)) {
                onChange({ price: val.toFixed(2) });
              }
            }}
            className={`w-28 ${belowBase ? 'border-destructive' : ''}`}
          />
        </TableCell>
        <TableCell className={profit < 0 ? 'text-destructive' : profit > 0 ? 'text-primary font-semibold' : 'text-muted-foreground'}>
          {formatGHS(profit)}
        </TableCell>
        <TableCell><Switch checked={row.active} onCheckedChange={(v) => onChange({ active: v })} /></TableCell>
      </TableRow>
    );
  }

  return (
    <div className={`block rounded-2xl border p-3 transition-all md:hidden ${
      dirty ? 'border-primary/30 bg-primary/5' : 'border-border/60 bg-card'
    } ${!row.active ? 'opacity-60' : ''}`}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-bold text-foreground">
            {showLabels ? row.label1 : row.label2 || row.label1}
          </span>
          {showLabels && row.label2 && (
            <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              {row.label2}
            </span>
          )}
          <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
            Cost Price {formatGHS(row.basePrice)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">{row.active ? 'Active' : 'Off'}</span>
          <Switch checked={row.active} onCheckedChange={(v) => onChange({ active: v })} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border/40 pt-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="whitespace-nowrap text-xs text-muted-foreground">Your Price:</span>
          <div className="relative max-w-[130px] flex-1">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">GH₵</span>
            <Input
              type="number"
              step="0.01"
              value={row.price}
              onChange={e => onChange({ price: e.target.value })}
              onBlur={() => {
                const val = parseFloat(row.price);
                if (!isNaN(val)) {
                  onChange({ price: val.toFixed(2) });
                }
              }}
              className={`h-9 pl-10 pr-2 font-mono text-sm ${belowBase ? 'border-destructive text-destructive' : ''}`}
            />
          </div>
        </div>
        <div className="shrink-0 text-right">
          <span className={`font-mono text-xs font-semibold ${
            profit < 0 ? 'text-destructive' : profit > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'
          }`}>
            {profit > 0 ? `+${formatGHS(profit)}` : formatGHS(profit)}
          </span>
          <p className="text-[10px] text-muted-foreground">profit/sale</p>
        </div>
      </div>
      {belowBase && <p className="mt-1 text-[10px] font-medium text-destructive">Price cannot be lower than cost price</p>}
    </div>
  );
}

const GH_NETWORK_PREFIXES: Record<string, string> = {
  '024': 'MTN', '054': 'MTN', '055': 'MTN', '059': 'MTN', '053': 'MTN', '025': 'MTN',
  '027': 'AT', '057': 'AT', '026': 'AT', '056': 'AT',
  '020': 'Telecel', '050': 'Telecel',
};

function getNetworkFromPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const clean = phone.replace(/[^0-9]/g, '');
  const prefix = clean.startsWith('233') ? '0' + clean.slice(3, 5) : clean.slice(0, 3);
  return GH_NETWORK_PREFIXES[prefix] || null;
}

function StoreOrdersTab({ storeId }: { storeId: string }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [priceItemMap, setPriceItemMap] = useState<Record<string, { network: string | null; size: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [orderFilter, setOrderFilter] = useState<'all' | 'MTN' | 'Telecel' | 'AT' | 'checker'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const { toast } = useToast();
  const load = useCallback(async () => {
    const [{ data: orderRows, error: ordersError }, { data: priceItems, error: priceItemsError }] = await Promise.all([
      supabase
        .from('store_orders' as any)
        .select('*, checker_products(name, exam_type), orders(short_id, status)')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('public_price_items' as any)
        .select('id, network, size'),
    ]);

    if (ordersError || priceItemsError) {
      const error = ordersError || priceItemsError;
      toast({ title: 'Could not load store orders', description: error.message, variant: 'destructive' });
      setLoading(false);
      return;
    }

    const pMap: Record<string, { network: string | null; size: string | null }> = {};
    (priceItems || []).forEach((pi: any) => {
      if (pi.id) pMap[pi.id] = { network: pi.network, size: pi.size };
    });
    setPriceItemMap(pMap);
    setOrders((orderRows as any) || []);
    setLoading(false);
  }, [storeId, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!storeId) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => { if (t) clearTimeout(t); t = setTimeout(() => load(), 300); };
    const channel = supabase
      .channel(`store-orders-tab-${storeId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_orders', filter: `store_id=eq.${storeId}` }, refresh)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(channel); };
  }, [storeId, load]);

  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;

  const isCheckerOrder = (o: any) => o.kind === 'checker' || Boolean(o.checker_products);
  const orderNetworkGroup = (o: any): 'MTN' | 'Telecel' | 'AT' | null => {
    if (isCheckerOrder(o)) return null;
    const pi = priceItemMap[o.price_item_id];
    const network = String(pi?.network || '')
      .trim()
      .toLowerCase()
      .replace(/[\s_-]/g, '');
    if (network === 'mtn') return 'MTN';
    if (network === 'telecel') return 'Telecel';
    if (network === 'at' || network === 'airteltigo') return 'AT';
    const phoneNetwork = getNetworkFromPhone(o.buyer_phone);
    if (phoneNetwork === 'MTN' || phoneNetwork === 'Telecel' || phoneNetwork === 'AT') return phoneNetwork;
    return null;
  };
  const productLabel = (o: any) => {
    if (o.kind === 'checker') return o.checker_products?.name || 'Results Checker';
    const pi = priceItemMap[o.price_item_id];
    const rawNetwork = pi?.network || getNetworkFromPhone(o.buyer_phone) || 'Data';
    const normalizedNetwork = String(rawNetwork).trim().toLowerCase().replace(/[\s_-]/g, '');
    const network = normalizedNetwork === 'airteltigo' || normalizedNetwork === 'at'
      ? 'AT'
      : normalizedNetwork === 'mtn'
        ? 'MTN'
        : normalizedNetwork === 'telecel'
          ? 'Telecel'
          : rawNetwork;
    const size = pi?.size;
    if (size) return `${network} ${size}`;
    return network === 'Data' ? 'Data Bundle' : `${network} Data Bundle`;
  };
  const checkerCount = orders.filter(isCheckerOrder).length;
  const filterCounts = {
    all: orders.length,
    MTN: orders.filter(o => orderNetworkGroup(o) === 'MTN').length,
    Telecel: orders.filter(o => orderNetworkGroup(o) === 'Telecel').length,
    AT: orders.filter(o => orderNetworkGroup(o) === 'AT').length,
    checker: checkerCount,
  };
  const filters = [
    { value: 'all' as const, label: 'All' },
    { value: 'MTN' as const, label: 'MTN' },
    { value: 'Telecel' as const, label: 'Telecel' },
    { value: 'AT' as const, label: 'AT' },
    { value: 'checker' as const, label: 'Checkers' },
  ].filter(filter => filter.value !== 'checker' || checkerCount > 0);
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleOrders = orders.filter(o => {
    const matchesFilter = orderFilter === 'all'
      || (orderFilter === 'checker' ? isCheckerOrder(o) : orderNetworkGroup(o) === orderFilter);
    const matchesSearch = !normalizedSearch
      || String(o.buyer_phone || '').toLowerCase().includes(normalizedSearch)
      || String(o.orders?.short_id || '').toLowerCase().includes(normalizedSearch);
    return matchesFilter && matchesSearch;
  });
  const filteredEmptyMessage = normalizedSearch
    ? 'No orders match your search.'
    : orderFilter === 'all'
      ? 'No orders yet.'
      : orderFilter === 'checker'
        ? 'No checker orders found.'
        : `No ${orderFilter} orders found.`;

  const formatOrderTimestamp = (value: string) => {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    const datePart = date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timePart = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${datePart} · ${timePart}`;
  };

  const handleExport = () => {
    const rows = orders.map((o: any) => ({
      date: new Date(o.created_at).toISOString(),
      order_id: o.orders?.short_id || '',
      product: productLabel(o),
      buyer_phone: o.buyer_phone || '',
      amount_paid: Number(o.amount_paid || 0).toFixed(2),
      profit: Number(o.profit || 0).toFixed(2),
      status: o.status,
    }));
    exportRowsToCSV(`store-orders-${csvTimestamp()}.csv`, rows, [
      { key: 'date', label: 'Date' },
      { key: 'order_id', label: 'Order ID' },
      { key: 'product', label: 'Product' },
      { key: 'buyer_phone', label: 'Buyer Phone' },
      { key: 'amount_paid', label: 'Amount Paid (GHS)' },
      { key: 'profit', label: 'Profit (GHS)' },
      { key: 'status', label: 'Status' },
    ]);
  };

  return (
    <Card className="p-3 sm:p-4 mt-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold">Orders ({orders.length})</h4>
        <Button size="sm" variant="outline" onClick={handleExport} disabled={!orders.length}>
          <Download className="w-4 h-4 mr-2" />Export CSV
        </Button>
      </div>
      {orders.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">No orders yet.</div>
      ) : (
        <>
          <div className="mb-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search by phone or Order ID..."
                aria-label="Search orders by phone or order ID"
                className="h-9 pl-9 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {filters.map(filter => (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={orderFilter === filter.value}
                  onClick={() => setOrderFilter(filter.value)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    orderFilter === filter.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {filter.label} ({filterCounts[filter.value]})
                </button>
              ))}
            </div>
          </div>
          {visibleOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
              {filteredEmptyMessage}
            </div>
          ) : (
            <>
              <div className="space-y-2 md:hidden">
                {visibleOrders.map((o: any) => {
                  const profit = Number(o.profit || 0);
                  return (
                    <article key={o.id} className="rounded-xl border bg-background p-3.5 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold" title={productLabel(o)}>
                          {productLabel(o)}
                        </p>
                        <div className="shrink-0"><StatusBadge status={o.status} /></div>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{o.buyer_phone || 'Buyer phone unavailable'}</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                          {formatOrderTimestamp(o.created_at)}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                        <span className="text-xs text-muted-foreground">
                          Paid <span className="font-semibold text-foreground">{formatGHS(Number(o.amount_paid || 0))}</span>
                        </span>
                        <span className={`font-mono text-xs font-semibold ${profit < 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {profit >= 0 ? '+' : '−'}{formatGHS(Math.abs(profit))} profit
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <Table className="min-w-[720px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap px-4">Date</TableHead>
                      <TableHead className="px-4">Product</TableHead>
                      <TableHead className="px-4">Buyer</TableHead>
                      <TableHead className="whitespace-nowrap px-4">Paid</TableHead>
                      <TableHead className="whitespace-nowrap px-4">Profit</TableHead>
                      <TableHead className="px-4">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleOrders.map((o: any) => (
                      <TableRow key={o.id}>
                        <TableCell className="whitespace-nowrap px-4 text-xs">{formatOrderTimestamp(o.created_at)}</TableCell>
                        <TableCell className="px-4 text-xs">{productLabel(o)}</TableCell>
                        <TableCell className="whitespace-nowrap px-4 text-xs">{o.buyer_phone || '—'}</TableCell>
                        <TableCell className="whitespace-nowrap px-4">{formatGHS(Number(o.amount_paid || 0))}</TableCell>
                        <TableCell className="whitespace-nowrap px-4 text-emerald-600 dark:text-emerald-400">{formatGHS(Number(o.profit || 0))}</TableCell>
                        <TableCell className="px-4"><StatusBadge status={o.status} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </>
      )}
    </Card>
  );
}

function RequestStorePayoutCard({ available, hasPending, onDone }: { available: number; hasPending: boolean; onDone: () => void }) {
  const { toast } = useToast();
  const [method, setMethod] = useState<'wallet' | 'momo'>('wallet');
  const [minPayout, setMinPayout] = useState<number | null>(null);
  const MIN = minPayout ?? 20;

  // Wallet transfer states
  const [walletAmount, setWalletAmount] = useState('');
  const [walletSubmitting, setWalletSubmitting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletResult, setWalletResult] = useState<{ amount: number; reference: string; newBal: number } | null>(null);
  const walletIdempotencyRef = useRef<{ amount: number; key: string } | null>(null);

  // MoMo payout states
  const [amount, setAmount] = useState('');
  const [momo, setMomo] = useState('');
  const [name, setName] = useState('');
  const [network, setNetwork] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ amount: number; short_id: string; created_at: string } | null>(null);
  const idemRef = useRef<string>(crypto.randomUUID());
  const inFlight = useRef(false);

  useEffect(() => {
    supabase
      .from('platform_settings')
      .select('key, value')
      .eq('key', 'payout_min_store')
      .maybeSingle()
      .then(({ data }) => {
        const v = Number((data as any)?.value);
        if (Number.isFinite(v) && v > 0) setMinPayout(v);
      });
  }, []);

  const handleWalletTransfer = async () => {
    if (walletSubmitting) return;
    setWalletError(null);
    setWalletResult(null);
    const amt = Number(walletAmount);
    if (!amt || amt <= 0) return setWalletError('Enter a valid amount.');
    if (amt < MIN) return setWalletError(`Minimum transfer amount is GH₵ ${MIN}.`);
    if (amt > available) return setWalletError('Insufficient available profit.');

    setWalletSubmitting(true);
    try {
      const currentRequest = walletIdempotencyRef.current;
      const idempotencyKey = currentRequest?.amount === amt ? currentRequest.key : crypto.randomUUID();
      walletIdempotencyRef.current = { amount: amt, key: idempotencyKey };

      const { data, error: rpcErr } = await supabase.rpc('transfer_store_profit_to_wallet', {
        p_amount: amt,
        p_idempotency_key: idempotencyKey,
      });
      const result = data && typeof data === 'object' && !Array.isArray(data) ? data : null;
      if (rpcErr) {
        console.error('Store profit wallet transfer RPC failed:', rpcErr);
        setWalletError(rpcErr.message || 'Could not transfer to wallet. Please try again.');
        return;
      }
      if (!result || result.success !== true) {
        setWalletError(typeof result?.error === 'string' ? result.error : 'Could not transfer to wallet. Please try again.');
        return;
      }
      setWalletResult({
        amount: typeof result.amount === 'number' ? result.amount : amt,
        reference: typeof result.reference === 'string' ? result.reference : '',
        newBal: typeof result.wallet_balance === 'number' ? result.wallet_balance : 0,
      });
      walletIdempotencyRef.current = null;
      toast({
        title: 'Profit transferred to main wallet!',
        description: `GH₵ ${amt.toFixed(2)} is now in your main wallet balance.`,
      });
      setWalletAmount('');
      onDone();
    } finally {
      setWalletSubmitting(false);
    }
  };

  const submitMomo = async () => {
    if (inFlight.current) return;
    setError(null);
    setResult(null);
    const amt = Number(amount);
    const num = momo.replace(/\D/g, '');
    if (!amt || amt <= 0) return setError('Enter a valid amount.');
    if (amt < MIN) return setError(`Minimum payout is GH₵ ${MIN}.`);
    if (amt > available) return setError('Insufficient available balance.');
    if (!/^0[235]\d{8}$/.test(num)) return setError('Enter a valid 10-digit Mobile Money number starting with 0.');
    if (name.trim().length < 2) return setError('Enter the name on the Mobile Money account.');
    if (!network) return setError('Choose a Mobile Money network.');
    inFlight.current = true;
    setSubmitting(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('request_store_payout', {
        p_amount: amt, p_momo_number: num, p_momo_name: name.trim(), p_network: network, p_idempotency_key: idemRef.current,
      });
      const payout = data && typeof data === 'object' && !Array.isArray(data) ? data : null;
      if (rpcErr) {
        console.error('Store MoMo payout RPC failed:', rpcErr);
        setError(rpcErr.message || 'Could not submit your request. Please try again.');
        return;
      }
      if (!payout || payout.success !== true) {
        setError(typeof payout?.error === 'string' ? payout.error : 'Could not submit your request. Please try again.');
        return;
      }
      setResult({
        amount: typeof payout.amount === 'number' ? payout.amount : amt,
        short_id: typeof payout.short_id === 'string' ? payout.short_id : '',
        created_at: typeof payout.created_at === 'string' ? payout.created_at : new Date().toISOString(),
      });
      toast({ title: 'Withdrawal request submitted successfully.' });
      idemRef.current = crypto.randomUUID();
      setAmount('');
      onDone();
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">Minimum withdrawal is GH₵ {MIN}.</p>

      {/* 2-Option Card Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Option 1: Main Wallet */}
        <button
          type="button"
          onClick={() => setMethod('wallet')}
          className={`flex items-start gap-3.5 p-4 rounded-xl text-left transition-all border ${
            method === 'wallet'
              ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20 shadow-sm'
              : 'border-border/60 hover:border-border hover:bg-muted/40'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="font-semibold text-sm">Main Wallet</span>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-success/15 text-success">
                Instant · 0 Fee
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Instantly credit your DATA360 wallet to buy data, airtime, or checkers without approval delay.
            </p>
          </div>
        </button>

        {/* Option 2: Mobile Money */}
        <button
          type="button"
          onClick={() => setMethod('momo')}
          className={`flex items-start gap-3.5 p-4 rounded-xl text-left transition-all border ${
            method === 'momo'
              ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20 shadow-sm'
              : 'border-border/60 hover:border-border hover:bg-muted/40'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <ArrowDownToLine className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="font-semibold text-sm">Mobile Money</span>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                MoMo Payout
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Send payout directly to your MTN MoMo, Telecel Cash, or AT Money account (admin approved).
            </p>
          </div>
        </button>
      </div>

      {/* Main Wallet Form */}
      {method === 'wallet' && (
        <div className="space-y-4 pt-1">
          {walletResult && (
            <div className="rounded-xl bg-success/10 border border-success/20 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-success flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Transfer completed successfully!
              </p>
              <p className="text-foreground">
                <span className="font-semibold">{formatGHS(walletResult.amount)}</span> has been credited to your main customer wallet.
              </p>
              <p className="text-muted-foreground text-[11px] font-mono">Ref: {walletResult.reference}</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Transfer Amount (GH₵)</Label>
                {available >= MIN && (
                  <button
                    type="button"
                    onClick={() => setWalletAmount(available.toFixed(2))}
                    className="text-[11px] text-primary hover:underline font-semibold"
                  >
                    Transfer Max ({formatGHS(available)})
                  </button>
                )}
              </div>
              <div className="relative">
                <Input
                  type="number"
                  inputMode="decimal"
                  min={MIN}
                  step="0.01"
                  value={walletAmount}
                  onChange={e => setWalletAmount(e.target.value)}
                  placeholder={`Available to transfer: ${formatGHS(available)}`}
                  className="h-11 text-sm font-medium pr-16"
                />
                {available >= MIN && (
                  <button
                    type="button"
                    onClick={() => setWalletAmount(available.toFixed(2))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  >
                    MAX
                  </button>
                )}
              </div>
            </div>

            {walletError && <p className="text-xs text-destructive sm:col-span-2">{walletError}</p>}

            <Button
              className="sm:col-span-2 h-12 text-sm font-semibold !bg-primary !bg-none text-primary-foreground shadow-sm hover:opacity-95"
              disabled={walletSubmitting || available < MIN}
              onClick={handleWalletTransfer}
            >
              {walletSubmitting ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Transferring to Wallet…</>
              ) : (
                `Transfer to Main Wallet (Min GH₵ ${MIN})`
              )}
            </Button>

            {available < MIN && (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                You need at least GH₵ {MIN} in available profit to make a transfer. (Current: {formatGHS(available)})
              </p>
            )}
          </div>
        </div>
      )}

      {/* MoMo Form */}
      {method === 'momo' && (
        <div className="space-y-4 pt-1">
          {result && (
            <div className="rounded-xl bg-success/10 border border-success/20 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-success flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Withdrawal request submitted!
              </p>
              <p className="text-foreground">
                Amount: <span className="font-semibold">{formatGHS(result.amount)}</span>
                {result.short_id && <> · Ref: <span className="font-mono">{result.short_id}</span></>}
              </p>
              <p className="text-muted-foreground">Status: Pending admin review and payout disbursement.</p>
            </div>
          )}

          {hasPending ? (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-3.5 text-xs text-amber-700 dark:text-amber-300">
              You already have a Mobile Money payout request in progress. You can request another once the pending one is completed or rejected.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Amount (GH₵)</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={MIN}
                  step="0.01"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder={`Available: ${formatGHS(available)}`}
                  className="h-11"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Network</Label>
                <Select value={network} onValueChange={setNetwork}>
                  <SelectTrigger className="h-11"><SelectValue placeholder="Choose network" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MTN">MTN MoMo</SelectItem>
                    <SelectItem value="VOD">Telecel Cash</SelectItem>
                    <SelectItem value="ATL">AirtelTigo Money</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Mobile Money Number</Label>
                <Input
                  inputMode="numeric"
                  maxLength={10}
                  value={momo}
                  onChange={e => setMomo(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="0241234567"
                  className="h-11"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Account Name</Label>
                <Input
                  value={name}
                  maxLength={100}
                  onChange={e => setName(e.target.value)}
                  placeholder="Name on MoMo account"
                  className="h-11"
                />
              </div>
              {error && <p className="text-xs text-destructive sm:col-span-2">{error}</p>}
              <Button
                className="sm:col-span-2 h-12 text-sm font-semibold !bg-primary !bg-none text-primary-foreground shadow-sm hover:opacity-95"
                disabled={submitting || available < MIN}
                onClick={submitMomo}
              >
                {submitting ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Submitting Payout Request…</>
                ) : (
                  `Request MoMo Payout (Min GH₵ ${MIN})`
                )}
              </Button>
              {available < MIN && (
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  You need at least GH₵ ${MIN} available to request a payout.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StoreFinancialOverviewCards({ wallet, onWithdraw }: { wallet: WalletRow | null; onWithdraw: () => void }) {
  const available = Number(wallet?.available_balance || 0);
  const locked = Number(wallet?.locked_balance || 0);
  const pending = Number(wallet?.pending_balance || 0);
  const withdrawn = Number(wallet?.withdrawn_balance || 0);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.04] p-4 transition-shadow hover:shadow-sm dark:bg-emerald-500/[0.08] sm:p-5">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 sm:text-[11px]">Available Profit</span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Ready
            </span>
          </div>
          <p className="truncate font-mono text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 sm:text-3xl">{formatGHS(available)}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onWithdraw}
          className="h-9 shrink-0 border-emerald-500/30 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-300 dark:hover:text-emerald-300"
        >
          <ArrowDownToLine className="mr-1 h-3.5 w-3.5" />
          Withdraw
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Pending', amount: pending, tone: 'text-amber-600 dark:text-amber-400' },
          { label: 'Locked', amount: locked, tone: 'text-foreground' },
          { label: 'Withdrawn', amount: withdrawn, tone: 'text-foreground' },
        ].map(({ label, amount, tone }) => (
          <div key={label} className="min-w-0 rounded-xl border border-border/60 bg-card/75 p-3 backdrop-blur-sm">
            <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-xs">{label}</p>
            <p className={`mt-1 whitespace-nowrap font-mono text-base font-bold tabular-nums tracking-tight max-[360px]:text-sm sm:text-lg ${tone}`}>
              <span className="mr-1 text-[10px] sm:text-xs">GH₵</span>{amount.toFixed(2)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function StoreFinancialTab({ storeId, wallet, withdrawals, historyError, onWithdraw }: {
  storeId?: string;
  wallet: WalletRow | null;
  withdrawals: Withdrawal[];
  historyError: string | null;
  onWithdraw: () => void;
}) {
  const [financeView, setFinanceView] = useState<'payouts' | 'ledger'>('payouts');

  return (
    <div className="mt-2 space-y-4">
      <StoreFinancialOverviewCards wallet={wallet} onWithdraw={onWithdraw} />
      {historyError && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {historyError}
        </p>
      )}

      <div className="space-y-3">
        <div className="flex min-w-0 items-center gap-2 border-b border-border/70 pb-2">
          <div className="flex min-w-0 flex-1 items-center gap-1 rounded-lg bg-muted/60 p-1">
            <Button
              type="button"
              variant={financeView === 'payouts' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setFinanceView('payouts')}
              aria-label={`Payout History (${withdrawals.length})`}
              className="h-8 min-w-0 flex-1 whitespace-nowrap rounded-md px-2 text-[10px] font-semibold sm:text-xs"
            >
              <span className="truncate">Payout History ({withdrawals.length})</span>
            </Button>
            {storeId && (
              <Button
                type="button"
                variant={financeView === 'ledger' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setFinanceView('ledger')}
                aria-label="Store Sales Ledger"
                className="h-8 min-w-0 flex-1 whitespace-nowrap rounded-md px-2 text-[10px] font-semibold sm:text-xs"
              >
                <span className="truncate">Store Sales Ledger</span>
              </Button>
            )}
          </div>
          {financeView === 'payouts' && (
            <Button
              size="sm"
              variant="outline"
              disabled={!withdrawals.length}
              className="h-8 shrink-0 whitespace-nowrap px-2 text-[10px] sm:px-3 sm:text-xs"
              onClick={() => {
                exportRowsToCSV(`store-payouts-${csvTimestamp()}.csv`, withdrawals.map(w => ({
                  date: new Date(w.created_at).toISOString(),
                  amount: Number(w.amount).toFixed(2),
                  momo_number: w.momo_number,
                  momo_name: w.momo_name,
                  network: w.network || '',
                  status: w.status,
                  reference: w.paystack_reference || '',
                  source: w.source,
                  notes: w.admin_notes || '',
                  failure_reason: w.failure_reason || '',
                })), [
                  { key: 'date', label: 'Date' },
                  { key: 'amount', label: 'Amount (GHS)' },
                  { key: 'momo_number', label: 'MoMo Number' },
                  { key: 'momo_name', label: 'MoMo Name' },
                  { key: 'network', label: 'Network' },
                  { key: 'status', label: 'Status' },
                  { key: 'reference', label: 'Reference' },
                  { key: 'source', label: 'Source' },
                  { key: 'notes', label: 'Notes' },
                  { key: 'failure_reason', label: 'Failure Reason' },
                ]);
              }}
            >
              <Download className="mr-1 h-3.5 w-3.5" />Export CSV
            </Button>
          )}
        </div>

        {financeView === 'payouts' ? (
          withdrawals.length === 0 ? (
            <Card className="border-border/70 px-4 py-10 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Wallet className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold">No payouts yet</h3>
              <p className="mt-1 text-xs text-muted-foreground">Your withdrawal requests will appear here.</p>
            </Card>
          ) : (
            <div className="space-y-2">
              <div className="space-y-2 md:hidden">
                {withdrawals.map(w => {
                  const destination = w.momo_number
                    ? `${w.momo_number}${w.network ? ` · ${w.network}` : ''}`
                    : 'Wallet Transfer';
                  const reference = w.paystack_reference || w.short_id || w.id;
                  return (
                    <article key={`${w.source}-${w.id}`} className="rounded-xl border border-border/70 bg-card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <time className="min-w-0 truncate text-xs text-muted-foreground">
                          {new Date(w.created_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}
                        </time>
                        <StatusBadge status={w.status} />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="font-mono text-base font-bold tabular-nums">{formatGHS(Number(w.amount))}</span>
                        <span className="min-w-0 truncate text-right text-xs text-muted-foreground">{destination}</span>
                      </div>
                      <div className="mt-1 truncate text-[11px] text-muted-foreground">
                        Ref <span className="font-mono">{reference}</span>
                      </div>
                      {(w.failure_reason || w.admin_notes) && (
                        <p className="mt-1 truncate text-[11px] text-muted-foreground">{w.failure_reason || w.admin_notes}</p>
                      )}
                    </article>
                  );
                })}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <Table className="min-w-[820px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap text-[11px] uppercase tracking-wider">Date</TableHead>
                      <TableHead className="whitespace-nowrap text-[11px] uppercase tracking-wider">Amount</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider">MoMo Account</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider">Status</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider">Reference</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider">Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {withdrawals.map(w => (
                      <TableRow key={`${w.source}-${w.id}`}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground font-mono">{new Date(w.created_at).toLocaleString()}</TableCell>
                        <TableCell className="whitespace-nowrap font-semibold font-mono text-sm">{formatGHS(Number(w.amount))}</TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-foreground">{w.momo_number || 'Wallet Transfer'} {w.network && <span className="text-muted-foreground text-[10px]">({w.network})</span>}</div>
                          <div className="text-muted-foreground text-[11px]">{w.momo_name}</div>
                        </TableCell>
                        <TableCell><StatusBadge status={w.status} /></TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">{w.paystack_reference || w.short_id || '—'}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{w.failure_reason || w.admin_notes || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )
        ) : storeId ? (
          <StoreTransactionsTab storeId={storeId} withdrawals={withdrawals} />
        ) : null}
      </div>
    </div>
  );
}

function StoreSettingsTab({ store, onSaved, onRestartTour }: { store: StoreRow; onSaved: () => void; onRestartTour?: () => void }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [name, setName] = useState(store.name);
  const [desc, setDesc] = useState(store.description || '');
  const [logo, setLogo] = useState(store.logo_url || '');
  const [banner, setBanner] = useState(store.banner_url || '');
  const [whatsapp, setWhatsapp] = useState(store.contact_whatsapp || '');
  const [groupLink, setGroupLink] = useState(store.contact_group_link || '');
  const [email, setEmail] = useState(store.contact_email || '');
  const [afaEnabled, setAfaEnabled] = useState<boolean>(!!store.afa_enabled);
  const [afaPrice, setAfaPrice] = useState<string>(String(store.afa_price ?? ''));
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [logoProgress, setLogoProgress] = useState(0);
  const [bannerProgress, setBannerProgress] = useState(0);
  const logoInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(store.name); setDesc(store.description || '');
    setLogo(store.logo_url || ''); setBanner(store.banner_url || '');
    setWhatsapp(store.contact_whatsapp || '');
    setGroupLink(store.contact_group_link || '');
    setEmail(store.contact_email || '');
    setAfaEnabled(!!store.afa_enabled);
    setAfaPrice(String(store.afa_price ?? ''));
  }, [store.id]);

  // Size + MIME limits (kept in sync with the helper text shown to users).
  const MAX_LOGO_BYTES = 2 * 1024 * 1024;       // 2 MB
  const MAX_BANNER_BYTES = 5 * 1024 * 1024;     // 5 MB
  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
  const ALLOWED_LABEL = 'JPG, PNG, WebP, GIF or SVG';

  const formatBytes = (n: number) =>
    n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;

  const upload = async (file: File, bucket: 'store-logos' | 'store-banners', kind: 'logo'|'banner') => {
    if (!user?.id) return;
    const maxBytes = kind === 'logo' ? MAX_LOGO_BYTES : MAX_BANNER_BYTES;
    const kindLabel = kind === 'logo' ? 'Logo' : 'Banner';

    // 1) Type validation
    if (!file.type.startsWith('image/') || !ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast({
        title: 'Unsupported file type',
        description: `${kindLabel} must be ${ALLOWED_LABEL}. You uploaded ${file.type || 'an unknown file type'}.`,
        variant: 'destructive',
      });
      return;
    }
    // 2) Size validation
    if (file.size > maxBytes) {
      toast({
        title: 'File too large',
        description: `${kindLabel} must be ${formatBytes(maxBytes)} or smaller. Your file is ${formatBytes(file.size)}.`,
        variant: 'destructive',
      });
      return;
    }

    const setBusy = kind === 'logo' ? setUploadingLogo : setUploadingBanner;
    const setProgress = kind === 'logo' ? setLogoProgress : setBannerProgress;
    setBusy(true);
    setProgress(5);

    // Simulated progress — Supabase storage-js doesn't expose XHR progress yet,
    // so we ramp toward 90% while the request is in flight, then snap to 100%.
    const ramp = setInterval(() => {
      setProgress(p => (p < 90 ? p + Math.max(1, Math.round((90 - p) / 8)) : p));
    }, 180);

    try {
      // Storage RLS keys uploads by the auth user id (auth.uid()), not the customer id.
      const { data: authData } = await supabase.auth.getUser();
      const authUid = authData.user?.id || user.auth_user_id;
      if (!authUid) {
        throw new Error('Not signed in. Please refresh and try again.');
      }
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `${authUid}/${store.id}-${kind}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(bucket).upload(path, file, {
        upsert: true,
        contentType: file.type,
      });
      if (upErr) throw upErr;
      const { data: publicImage } = supabase.storage.from(bucket).getPublicUrl(path);
      const url = publicImage.publicUrl;
      if (kind === 'logo') setLogo(url); else setBanner(url);
      setProgress(100);
      toast({ title: `${kindLabel} uploaded`, description: 'Click Save Changes to apply it to your store.' });
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err?.message || 'Please try again.', variant: 'destructive' });
      setProgress(0);
    } finally {
      clearInterval(ramp);
      setBusy(false);
      // Let the bar linger at 100% briefly before resetting.
      setTimeout(() => setProgress(p => (p === 100 ? 0 : p)), 1200);
    }
  };

  const save = async () => {
    if (email && !email.includes('@')) {
      toast({ title: 'Invalid email', description: 'Please enter a valid email address.', variant: 'destructive' });
      return;
    }
    const afaPriceNum = afaEnabled ? parseFloat(afaPrice || '0') : 0;
    if (afaEnabled && (!afaPriceNum || afaPriceNum <= 0)) {
      toast({ title: 'AFA price required', description: 'Set a price greater than 0 to enable AFA.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('stores' as any).update({
      name, description: desc, logo_url: logo, banner_url: banner,
      contact_whatsapp: whatsapp.trim(),
      contact_group_link: groupLink.trim(),
      contact_email: email.trim(),
      afa_enabled: afaEnabled,
      afa_price: afaPriceNum,
    }).eq('id', store.id);
    setSaving(false);
    if (error) toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    else { setSavedAt(Date.now()); toast({ title: 'Saved' }); onSaved(); }
  };

  // Auto-clear the "Saved" indicator after a few seconds.
  useEffect(() => {
    if (!savedAt) return;
    const t = setTimeout(() => setSavedAt(null), 3000);
    return () => clearTimeout(t);
  }, [savedAt]);

  return (
    <>
    <Card className="p-4 space-y-4 mt-4 max-w-2xl">
      <div><Label>Store Name</Label><Input value={name} onChange={e => setName(e.target.value)} /></div>
      <div><Label>Slug</Label><Input value={store.slug} disabled /><p className="text-[11px] text-muted-foreground mt-1">Slug cannot be changed.</p></div>
      <div><Label>Description</Label><Textarea value={desc} onChange={e => setDesc(e.target.value)} rows={3} placeholder="A short tagline shown beneath your store name." /></div>

      <div className="space-y-2">
        <Label>Store Logo</Label>
        <div className="flex items-center gap-3">
          {logo ? <img src={logo} alt="logo" className="w-16 h-16 rounded-xl object-cover border" /> : <div className="w-16 h-16 rounded-xl bg-muted" />}
          <input ref={logoInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" hidden onChange={e => { const f = e.target.files?.[0]; if (f) upload(f, 'store-logos', 'logo'); e.target.value = ''; }} />
          <Button variant="outline" size="sm" onClick={() => logoInput.current?.click()} disabled={uploadingLogo}>
            {uploadingLogo ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Upload className="w-4 h-4 mr-2" />}
            {uploadingLogo ? 'Uploading…' : 'Upload Logo'}
          </Button>
          {logo && !uploadingLogo && <Button variant="ghost" size="sm" onClick={() => setLogo('')}>Remove</Button>}
        </div>
        {(uploadingLogo || logoProgress > 0) && (
          <div className="space-y-1">
            <Progress value={logoProgress} className="h-1.5" />
            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
              {logoProgress >= 100 && !uploadingLogo ? (
                <><CheckCircle2 className="w-3 h-3 text-success" /> Upload complete — click Save Changes to apply.</>
              ) : (
                <>Uploading logo… {logoProgress}%</>
              )}
            </p>
          </div>
        )}
        <Input value={logo} onChange={e => setLogo(e.target.value)} placeholder="Or paste an image URL" />
        <p className="text-[11px] text-muted-foreground">{ALLOWED_LABEL}. Max {formatBytes(MAX_LOGO_BYTES)}. Square ratio recommended.</p>
      </div>

      <div className="space-y-2">
        <Label>Store Banner</Label>
        <div className="space-y-2">
          {banner && <img src={banner} alt="banner" className="w-full h-32 rounded-xl object-cover border" />}
          <div className="flex items-center gap-3">
            <input ref={bannerInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" hidden onChange={e => { const f = e.target.files?.[0]; if (f) upload(f, 'store-banners', 'banner'); e.target.value = ''; }} />
            <Button variant="outline" size="sm" onClick={() => bannerInput.current?.click()} disabled={uploadingBanner}>
              {uploadingBanner ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Upload className="w-4 h-4 mr-2" />}
              {uploadingBanner ? 'Uploading…' : 'Upload Banner'}
            </Button>
            {banner && !uploadingBanner && <Button variant="ghost" size="sm" onClick={() => setBanner('')}>Remove</Button>}
          </div>
          {(uploadingBanner || bannerProgress > 0) && (
            <div className="space-y-1">
              <Progress value={bannerProgress} className="h-1.5" />
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                {bannerProgress >= 100 && !uploadingBanner ? (
                  <><CheckCircle2 className="w-3 h-3 text-success" /> Upload complete — click Save Changes to apply.</>
                ) : (
                  <>Uploading banner… {bannerProgress}%</>
                )}
              </p>
            </div>
          )}
          <Input value={banner} onChange={e => setBanner(e.target.value)} placeholder="Or paste an image URL" />
        </div>
        <p className="text-[11px] text-muted-foreground">{ALLOWED_LABEL}. Max {formatBytes(MAX_BANNER_BYTES)}. Recommended banner ratio: 4:1.</p>
      </div>

      <div className="border-t pt-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Contact Info</h3>
          <p className="text-[11px] text-muted-foreground">Shown on your public store so buyers can reach you.</p>
        </div>
        <div>
          <Label>WhatsApp Number</Label>
          <Input value={whatsapp} onChange={e => setWhatsapp(e.target.value)} placeholder="e.g. +233543761951 or 0543761951" />
          <p className="text-[11px] text-muted-foreground mt-1">A "Chat on WhatsApp" link will appear on your store.</p>
        </div>
        <div>
          <Label>WhatsApp Group / Channel Link (optional)</Label>
          <Input value={groupLink} onChange={e => setGroupLink(e.target.value)} placeholder="https://chat.whatsapp.com/... or https://whatsapp.com/channel/..." />
        </div>
        <div>
          <Label>Contact Email (optional)</Label>
          <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        </div>
      </div>

      <div className="border-t pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">MTN AFA Registration</h3>
            <p className="text-[11px] text-muted-foreground">Offer AFA Registration on your store at your own price.</p>
          </div>
          <Switch checked={afaEnabled} onCheckedChange={setAfaEnabled} />
        </div>
        {afaEnabled && (
          <div>
            <Label>AFA Selling Price (GHS)</Label>
            <Input type="number" inputMode="decimal" step="0.01" min="0" value={afaPrice} onChange={e => setAfaPrice(e.target.value)} placeholder="e.g. 18.00" />
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 pt-1">
        <Button onClick={save} disabled={saving || uploadingLogo || uploadingBanner}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
          {saving ? 'Saving…' : 'Save Changes'}
        </Button>
        {(uploadingLogo || uploadingBanner) && (
          <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin" /> Waiting for upload to finish…
          </span>
        )}
        {savedAt && !saving && !uploadingLogo && !uploadingBanner && (
          <span className="text-xs text-success flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> All changes saved
          </span>
        )}
      </div>
    </Card>
    <Card className="p-4 mt-4 max-w-2xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Help & Tutorial</h3>
            <p className="text-[12px] text-muted-foreground">Restart the in-app walkthrough that explains products, orders, earnings and sharing your store.</p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={() => onRestartTour?.()} disabled={!onRestartTour}>
          Restart tour
        </Button>
      </div>
    </Card>
    <NotificationPreferencesPanel ownerUserId={user?.id || ''} />
    </>
  );
}

// ── Notification Preferences ────────────────────────────────────────────
function NotificationPreferencesPanel({ ownerUserId }: { ownerUserId: string }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState<Record<string, boolean>>({
    new_order_in_app: true,
    profit_unlocked_in_app: true,
    profit_digest_sms: true,
    marketing: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const customerIdRef = useRef<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!ownerUserId) return;
      const { data } = await supabase
        .from('customers')
        .select('id, notification_preferences')
        .eq('auth_user_id', ownerUserId)
        .maybeSingle();
      if (data) {
        customerIdRef.current = (data as any).id;
        setPrefs(p => ({ ...p, ...(((data as any).notification_preferences as any) || {}) }));
      }
      setLoading(false);
    })();
  }, [ownerUserId]);

  const save = async (next: Record<string, boolean>) => {
    setPrefs(next);
    if (!customerIdRef.current) return;
    setSaving(true);
    const { error } = await supabase
      .from('customers')
      .update({ notification_preferences: next as any })
      .eq('id', customerIdRef.current);
    setSaving(false);
    if (error) toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
  };

  const Row = ({ k, label, desc, locked }: { k: string; label: string; desc: string; locked?: boolean }) => (
    <div className="flex items-start justify-between gap-4 py-2 border-b last:border-b-0">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
      <Switch
        checked={locked ? true : !!prefs[k]}
        disabled={locked || saving}
        onCheckedChange={(v) => !locked && save({ ...prefs, [k]: v })}
      />
    </div>
  );

  if (loading) return null;

  return (
    <Card className="p-4 space-y-2 mt-4 max-w-2xl">
      <div className="mb-2">
        <h4 className="text-sm font-semibold">Notification Preferences</h4>
        <p className="text-xs text-muted-foreground">Critical security and financial events always notify you — they can't be turned off.</p>
      </div>
      <Row k="new_order_in_app" label="New order (in-app)" desc="Bell notification each time you receive a paid order." />
      <Row k="profit_unlocked_in_app" label="Profit unlocked (in-app)" desc="Bell notification when an order is delivered and profit becomes available." />
      <Row k="profit_digest_sms" label="Daily profit summary (SMS)" desc="One SMS per day summarising profit unlocked. Replaces per-order SMS." />
      <Row k="marketing" label="Marketing & tips" desc="Occasional product updates, growth tips and announcements." />
      <div className="pt-3 border-t mt-3 space-y-2">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Always on</p>
        <Row k="_lock_security" label="Security alerts" desc="Login alerts, account changes." locked />
        <Row k="_lock_store" label="Store approval / rejection / suspension" desc="Critical store status changes." locked />
        <Row k="_lock_withdrawals" label="Withdrawals & payouts" desc="Requests, payouts paid, payout failures." locked />
        <Row k="_lock_first_sale" label="First sale celebration" desc="One-time SMS when your store gets its first paid order." locked />
      </div>
    </Card>
  );
}

function StoreAnalyticsHub({ storeId }: { storeId: string }) {
  const [sub, setSub] = useState<'traffic' | 'funnel' | 'products'>('traffic');
  return (
    <div className="mt-4 space-y-4">
      <Tabs value={sub} onValueChange={(v) => setSub(v as any)}>
        <TabsList>
          <TabsTrigger value="traffic">Traffic</TabsTrigger>
          <TabsTrigger value="funnel">Funnel</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
        </TabsList>
      </Tabs>
      <AnalyticsTab storeId={storeId} mode={sub} />
    </div>
  );
}

function StoreTransactionsTab({ storeId, withdrawals }: { storeId: string; withdrawals: Withdrawal[] }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const orders = await supabase.from('store_orders' as any)
      .select('id, created_at, amount_paid, profit, status, kind, buyer_phone, price_items(network, size), checker_products(name, exam_type), orders(short_id)')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .limit(500);
    if (orders.error) {
      console.error('Could not load store sales transactions:', orders.error);
      setLoadError('Store sales could not be loaded. Withdrawal history is still shown.');
    } else {
      setLoadError(null);
    }
    const orderRows = ((orders.data as any[]) || []).map((o: any) => ({
      kind: 'sale' as const,
      id: o.id,
      created_at: o.created_at,
      label: o.kind === 'checker'
        ? (o.checker_products?.name || 'Results Checker')
        : `${o.price_items?.network || ''} ${o.price_items?.size || ''}`.trim() || o.orders?.short_id || 'Data Bundle',
      reference: o.orders?.short_id || '—',
      counterparty: o.buyer_phone || '',
      credit: o.status === 'delivered' ? Number(o.profit || 0) : 0,
      debit: 0,
      gross: Number(o.amount_paid || 0),
      status: o.status,
    }));
    const withdrawalRows = withdrawals.map(w => {
      const isWalletTransfer = w.source === 'wallet';
      const refunded = ['cancelled', 'failed', 'rejected', 'reversed'].includes(w.status);
      return {
        kind: isWalletTransfer ? 'wallet_transfer' as const : 'withdrawal' as const,
        id: w.id,
        created_at: w.created_at,
        label: isWalletTransfer ? 'Profit transferred to main wallet' : 'Withdrawal to MoMo',
        reference: w.paystack_reference || w.short_id || '—',
        counterparty: isWalletTransfer
          ? 'Main wallet'
          : `${w.momo_number || ''} ${w.momo_name ? `(${w.momo_name})` : ''}`.trim(),
        credit: 0,
        debit: refunded ? 0 : Number(w.amount || 0),
        gross: Number(w.amount || 0),
        status: w.status,
      };
    });
    const merged = [...orderRows, ...withdrawalRows].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    setRows(merged);
    setLoading(false);
  }, [storeId, withdrawals]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!storeId) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => { if (t) clearTimeout(t); t = setTimeout(() => load(), 300); };
    const channel = supabase
      .channel(`store-transactions-${storeId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_orders', filter: `store_id=eq.${storeId}` }, refresh)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(channel); };
  }, [storeId, load]);

  const handleExport = () => {
    exportRowsToCSV(`store-transactions-${csvTimestamp()}.csv`, rows.map(r => ({
      date: new Date(r.created_at).toISOString(),
      type: r.kind,
      label: r.label,
      reference: r.reference,
      counterparty: r.counterparty,
      credit: r.credit.toFixed(2),
      debit: r.debit.toFixed(2),
      status: r.status,
    })), [
      { key: 'date', label: 'Date' },
      { key: 'type', label: 'Type' },
      { key: 'label', label: 'Description' },
      { key: 'reference', label: 'Reference' },
      { key: 'counterparty', label: 'Counterparty' },
      { key: 'credit', label: 'Credit (GHS)' },
      { key: 'debit', label: 'Debit (GHS)' },
      { key: 'status', label: 'Status' },
    ]);
  };

  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;

  return (
    <Card className="p-3 sm:p-4 mt-4">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-semibold">Financial Transactions</h4>
          <p className="text-xs text-muted-foreground">Profit credits from sales and debits from withdrawal payouts.</p>
        </div>
        <Button size="sm" variant="outline" onClick={handleExport} disabled={!rows.length} className="shrink-0 self-start sm:self-auto">
          <Download className="w-4 h-4 mr-2" />Export CSV
        </Button>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">No transactions yet.</div>
      ) : (
        <>
          <div className="space-y-2 md:hidden">
            {rows.map(r => {
              const amount = r.credit > 0
                ? `+${formatGHS(r.credit)}`
                : r.debit > 0
                  ? `−${formatGHS(r.debit)}`
                  : formatGHS(r.gross);
              const amountDescription = r.credit > 0
                ? 'Profit credit'
                : r.debit > 0
                  ? r.kind === 'wallet_transfer' ? 'Wallet transfer' : 'Payout debit'
                  : 'Profit pending';
              const counterparty = r.counterparty || (r.kind === 'withdrawal' ? 'Wallet Transfer' : 'Buyer details unavailable');
              return (
                <article key={`${r.kind}-${r.id}`} className="rounded-xl border border-border/70 bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <time className="min-w-0 truncate text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}
                    </time>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{r.label}</p>
                      <p className="truncate text-xs text-muted-foreground">{counterparty}</p>
                    </div>
                    <span className={`shrink-0 whitespace-nowrap font-mono text-sm font-bold tabular-nums ${r.credit > 0 ? 'text-emerald-600 dark:text-emerald-400' : r.debit > 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {amount}
                      <span className="block text-right font-sans text-[10px] font-normal text-muted-foreground">{amountDescription}</span>
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    Ref <span className="font-mono">{r.reference}</span>
                  </p>
                </article>
              );
            })}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <Table className="min-w-[820px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap px-4">Date</TableHead>
                  <TableHead className="px-4">Type</TableHead>
                  <TableHead className="px-4">Description</TableHead>
                  <TableHead className="px-4">Reference</TableHead>
                  <TableHead className="whitespace-nowrap px-4">Credit</TableHead>
                  <TableHead className="whitespace-nowrap px-4">Debit</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(r => (
                  <TableRow key={`${r.kind}-${r.id}`}>
                    <TableCell className="whitespace-nowrap px-4 text-xs">{new Date(r.created_at).toLocaleString()}</TableCell>
                    <TableCell className="px-4 text-xs capitalize">{r.kind === 'sale' ? 'Sale' : r.kind === 'wallet_transfer' ? 'Wallet transfer' : 'Withdrawal'}</TableCell>
                    <TableCell className="px-4 text-xs">{r.label}<div className="text-[10px] text-muted-foreground">{r.counterparty}</div></TableCell>
                    <TableCell className="whitespace-nowrap px-4 text-xs font-mono">{r.reference}</TableCell>
                    <TableCell className="whitespace-nowrap px-4 font-semibold text-emerald-600 dark:text-emerald-400">{r.credit > 0 ? formatGHS(r.credit) : '—'}</TableCell>
                    <TableCell className="whitespace-nowrap px-4 font-semibold text-destructive">{r.debit > 0 ? formatGHS(r.debit) : '—'}</TableCell>
                    <TableCell className="px-4"><StatusBadge status={r.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </Card>
  );
}

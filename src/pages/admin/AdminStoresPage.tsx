import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { formatGHS } from '@/lib/utils';
import { Store, Loader2, Pause, Play, Check, X, ExternalLink, TrendingUp, Eye, MousePointerClick, ShoppingCart, Trash2, Search, ArrowUpDown, Wallet, Copy, RotateCcw } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { AdminLayout } from '@/components/AdminLayout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Pagination } from '@/components/Pagination';
import { format } from 'date-fns';

const PAGE_SIZE = 20;

export default function AdminStoresPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [storesCount, setStoresCount] = useState(0);
  const [pendingWithdrawalsCount, setPendingWithdrawalsCount] = useState(0);

  const loadTabCounts = useCallback(async () => {
    const [storesResult, withdrawalsResult] = await Promise.all([
      supabase.rpc('admin_store_management_list' as any),
      supabase.from('store_withdrawals' as any).select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ]);
    if (storesResult.error || withdrawalsResult.error) {
      const error = storesResult.error || withdrawalsResult.error;
      toast({ title: 'Could not load store counts', description: error?.message, variant: 'destructive' });
      return;
    }
    setStoresCount(Array.isArray(storesResult.data) ? storesResult.data.length : 0);
    setPendingWithdrawalsCount(withdrawalsResult.count || 0);
  }, [toast]);

  useEffect(() => { loadTabCounts(); }, [loadTabCounts]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(loadTabCounts, 400);
    };
    const channel = supabase
      .channel('admin-store-tab-counts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_withdrawals' }, refresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [loadTabCounts]);

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10">
            <Store className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">Store Management</h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {storesCount} Registered
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Manage vendor stores, payouts, performance, and owner communications.</p>
          </div>
        </div>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="flex w-full items-center gap-1.5 overflow-x-auto rounded-xl bg-muted/60 p-1 no-scrollbar sm:w-auto">
            <TabsTrigger value="overview" className="shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium">Overview</TabsTrigger>
            <TabsTrigger value="top" className="shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium">Top Stores</TabsTrigger>
            <TabsTrigger value="stores" className="shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium">
              All Stores <span className="ml-1 rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] tabular-nums">({storesCount})</span>
            </TabsTrigger>
            <TabsTrigger value="withdrawals" className="shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium">
              Withdrawals
              <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${pendingWithdrawalsCount > 0 ? 'bg-amber/15 text-amber' : 'bg-background/70 text-muted-foreground'}`}>
                ({pendingWithdrawalsCount})
              </span>
            </TabsTrigger>
            <TabsTrigger value="sms" className="shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium">
              SMS Templates <span className="ml-1 rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] tabular-nums">({SMS_EVENTS.length})</span>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview"><GlobalOverview onOpenWithdrawals={() => setActiveTab('withdrawals')} /></TabsContent>
          <TabsContent value="top"><TopStores /></TabsContent>
          <TabsContent value="stores"><StoresList /></TabsContent>
          <TabsContent value="withdrawals"><WithdrawalsList /></TabsContent>
          <TabsContent value="sms"><SmsTemplates /></TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}


function daysAgo(n: number): string {
  const d = new Date(); d.setDate(d.getDate() - n); d.setHours(0,0,0,0); return d.toISOString();
}

function GlobalOverview({ onOpenWithdrawals }: { onOpenWithdrawals: () => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    const { data } = await supabase.rpc('admin_global_store_metrics' as any, {
      p_from: daysAgo(30), p_to: new Date().toISOString(),
    });
    setData(data); if (showSpinner) setLoading(false);
  }, []);
  useEffect(() => { load(true); }, [load]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => { if (t) clearTimeout(t); t = setTimeout(() => load(false), 500); };
    const channel = supabase
      .channel('admin-store-overview')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_orders' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_visits' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_product_clicks' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_checkout_initiations' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_withdrawals' }, refresh)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(channel); };
  }, [load]);

  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;
  const d = data || {};
  const visits = Number(d.total_visits || 0);
  const clicks = Number(d.total_clicks || 0);
  const checkouts = Number(d.total_checkouts || 0);
  const revenue = Number(d.gross_revenue || 0);
  const profit = Number(d.total_owner_profit || 0);
  const conv = visits > 0 ? ((Number(d.total_orders || 0) / visits) * 100).toFixed(1) : '0.0';
  const clickThrough = visits > 0 ? ((clicks / visits) * 100).toFixed(1) : '0.0';
  const margin = revenue > 0 ? ((profit / revenue) * 100).toFixed(1) : '0.0';
  return (
    <div className="mt-4 space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MetricCard label="Total Stores" value={String(d.total_stores || 0)} subtitle={`${d.active_stores || 0} active`} icon={Store} accent="blue" />
        <MetricCard label="Gross Revenue (30d)" value={formatGHS(revenue)} icon={TrendingUp} accent="green" valueClassName="font-mono font-bold" />
        <MetricCard label="Owner Profit (30d)" value={formatGHS(profit)} subtitle={`${margin}% margin`} icon={TrendingUp} accent="teal" valueClassName="font-mono font-bold" />
        <MetricCard
          label="Pending Payouts"
          value={formatGHS(Number(d.pending_withdrawals || 0))}
          icon={Wallet}
          accent="amber"
          valueClassName="font-mono font-bold"
          onClick={onOpenWithdrawals}
        />
      </div>
      <div className="grid grid-cols-2 divide-y divide-border/60 rounded-2xl border border-border/60 bg-card p-3 md:grid-cols-4 md:divide-x md:divide-y-0">
        <FunnelMetric label="Visits" value={visits.toLocaleString()} icon={Eye} />
        <FunnelMetric label="Product Clicks" value={clicks.toLocaleString()} detail={`${clickThrough}% click-through`} icon={MousePointerClick} />
        <FunnelMetric label="Checkouts" value={checkouts.toLocaleString()} icon={ShoppingCart} />
        <FunnelMetric label="Conversion Rate" value={`${conv}%`} icon={TrendingUp} highlight />
      </div>
    </div>
  );
}

function FunnelMetric({ label, value, detail, icon: Icon, highlight }: { label: string; value: string; detail?: string; icon: typeof Eye; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-3 md:py-2">
      <div className="min-w-0">
        <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${highlight ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'}`}>{value}</p>
        {detail && <p className="text-[10px] text-muted-foreground">{detail}</p>}
      </div>
      <Icon className={`h-4 w-4 shrink-0 ${highlight ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`} />
    </div>
  );
}

const ACCENTS: Record<string, { icon: string; ring: string; value: string; bar: string }> = {
  blue:   { icon: 'icon-box-primary',     ring: 'border-l-[3px] border-l-primary/60',     value: 'text-primary',     bar: 'from-primary/[0.06]' },
  green:  { icon: 'icon-box-success',     ring: 'border-l-[3px] border-l-success/60',     value: 'text-success',     bar: 'from-success/[0.06]' },
  teal:   { icon: 'icon-box-teal',        ring: 'border-l-[3px] border-l-teal/60',        value: 'text-teal',        bar: 'from-teal/[0.06]' },
  purple: { icon: 'icon-box-purple',      ring: 'border-l-[3px] border-l-purple/60',      value: 'text-purple',      bar: 'from-purple/[0.06]' },
  amber:  { icon: 'icon-box-amber',       ring: 'border-l-[3px] border-l-amber/60',       value: 'text-amber',       bar: 'from-amber/[0.06]' },
  red:    { icon: 'icon-box-destructive', ring: 'border-l-[3px] border-l-destructive/60', value: 'text-destructive', bar: 'from-destructive/[0.06]' },
};

function MetricCard({ label, value, icon: Icon, accent = 'blue', subtitle, valueClassName = '', onClick }: any) {
  const a = ACCENTS[accent] || ACCENTS.blue;
  const content = (
    <Card className={`relative h-full overflow-hidden p-4 ${a.ring} transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md`}>
      <div className={`absolute inset-0 bg-gradient-to-br ${a.bar} to-transparent pointer-events-none`} />
      <div className="relative flex items-start justify-between gap-2 mb-3">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80 leading-tight">{label}</span>
        <div className={`icon-box icon-box-sm ${a.icon}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <p className={`relative text-xl font-bold tabular-nums tracking-tight ${a.value} ${valueClassName}`}>{value}</p>
      {subtitle && <p className="relative mt-1 text-[11px] text-muted-foreground">{subtitle}</p>}
    </Card>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
      {content}
    </button>
  ) : content;
}

function TopStores() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    const [{ data: topData }, { data: storeData }] = await Promise.all([
      supabase.rpc('admin_top_stores' as any, {
        p_from: daysAgo(30), p_to: new Date().toISOString(), p_limit: 25,
      }),
      supabase.rpc('admin_store_management_list' as any),
    ]);
    const stores = Array.isArray(storeData) ? storeData : [];
    const storeById = new Map(stores.map(store => [store.store_id, store]));
    const topRows = Array.isArray(topData) ? topData : [];
    setRows(topRows
      .filter(r => r.status !== 'deleted')
      .map(r => {
        const store = storeById.get(r.store_id);
        return { ...r, owner_email: store?.owner_email, owner_phone: store?.owner_phone };
      }));
    if (showSpinner) setLoading(false);
  }, []);
  useEffect(() => { load(true); }, [load]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => { if (t) clearTimeout(t); t = setTimeout(() => load(false), 500); };
    const channel = supabase
      .channel('admin-top-stores')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_orders' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, refresh)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(channel); };
  }, [load]);
  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;
  return (
    <Card className="p-4 mt-4">
      <h3 className="text-sm font-semibold mb-3">Top stores by revenue (last 30 days)</h3>
      <div className="space-y-2 md:hidden">
        {rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No store sales in this period.</p>}
        {rows.map((r: any, index: number) => (
          <div key={r.store_id} className="rounded-2xl border border-border/60 bg-card/60 p-3.5">
            <div className="flex items-start gap-3">
              <span className={`flex h-9 min-w-[2.25rem] shrink-0 items-center justify-center rounded-full border px-1.5 font-mono text-xs font-bold ${
                index === 0 ? 'border-amber-400/40 bg-amber-400/15 text-amber-700 dark:text-amber-300'
                  : index === 1 ? 'border-slate-400/40 bg-slate-400/15 text-slate-700 dark:text-slate-300'
                    : index === 2 ? 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                      : 'border-border/60 bg-muted text-muted-foreground'
              }`}>#{index + 1}</span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-xs font-bold text-primary">
                {(r.name || 'ST').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <a href={`/store/${r.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-sm font-semibold text-foreground hover:text-primary hover:underline">
                  <span className="truncate">{r.name}</span><ExternalLink className="h-3 w-3 shrink-0" />
                </a>
                <p className="truncate text-[11px] text-muted-foreground">{r.owner_name || 'Store owner'}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/50 pt-3">
              <div><p className="text-[9px] uppercase tracking-wide text-muted-foreground">Orders</p><p className="mt-0.5 font-mono text-sm font-semibold">{r.orders}</p></div>
              <div><p className="text-[9px] uppercase tracking-wide text-muted-foreground">Revenue</p><p className="mt-0.5 font-mono text-xs font-semibold">{formatGHS(Number(r.revenue))}</p></div>
              <div><p className="text-[9px] uppercase tracking-wide text-muted-foreground">Profit</p><p className="mt-0.5 font-mono text-xs font-semibold text-success">{formatGHS(Number(r.profit))}</p></div>
            </div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <Table>
          <TableHeader className="bg-muted/90"><TableRow><TableHead>Rank</TableHead><TableHead>Store</TableHead><TableHead>Owner contact</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Orders</TableHead><TableHead className="text-right">Revenue</TableHead><TableHead className="text-right">Profit</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-8">No store sales in this period.</TableCell></TableRow>}
            {rows.map((r: any, index: number) => (
              <TableRow key={r.store_id}>
                <TableCell className="font-mono font-semibold text-muted-foreground">#{index + 1}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-xs font-bold text-primary">{(r.name || 'ST').slice(0, 2).toUpperCase()}</div>
                    <a href={`/store/${r.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 text-sm font-semibold text-foreground hover:text-primary hover:underline">{r.name}<ExternalLink className="h-3 w-3 shrink-0" /></a>
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  <div className="font-medium">{r.owner_name || '—'}</div>
                  <div className="text-muted-foreground">{r.owner_email || 'No email'}</div>
                  <div className="text-muted-foreground">{r.owner_phone || 'No phone'}</div>
                </TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
                <TableCell className="text-right font-mono tabular-nums">{r.orders}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatGHS(Number(r.revenue))}</TableCell>
                <TableCell className="text-right font-mono font-semibold tabular-nums text-success">{formatGHS(Number(r.profit))}</TableCell>
                <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link to={`/admin/stores/${r.store_id}`}>View Store <span aria-hidden="true">→</span></Link></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}


type SortKey = 'created_at' | 'name' | 'total_revenue' | 'total_orders' | 'wallet_available' | 'last_activity_at';

function StoresList() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [storeToDelete, setStoreToDelete] = useState<any | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [storeToApprove, setStoreToApprove] = useState<any | null>(null);
  const [approveLoading, setApproveLoading] = useState(false);
  const [storeToSuspend, setStoreToSuspend] = useState<any | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendLoading, setSuspendLoading] = useState(false);

  const load = useCallback(async (show = true) => {
    if (show) setLoading(true);
    const { data } = await supabase.rpc('admin_store_management_list' as any);
    setRows((data as any) || []);
    if (show) setLoading(false);
  }, []);

  useEffect(() => { load(true); }, [load]);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => { if (t) clearTimeout(t); t = setTimeout(() => load(false), 600); };
    const channel = supabase
      .channel('admin-store-mgmt-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_orders' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_wallets' }, refresh)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(channel); };
  }, [load]);

  const toggleStatus = async (s: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (s.status === 'active') {
      setSuspendReason('');
      setStoreToSuspend(s);
      return;
    }
    const { error } = await supabase.rpc('admin_set_store_status' as any, { p_store_id: s.store_id, p_status: 'active' });
    if (error) { toast({ title: 'Failed', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Store active' });
    load(false);
  };

  const doSuspendStore = async () => {
    if (!storeToSuspend) return;
    setSuspendLoading(true);
    const reason = suspendReason.trim();
    const { error } = await supabase.rpc('admin_set_store_status' as any, {
      p_store_id: storeToSuspend.store_id,
      p_status: 'suspended',
    });
    setSuspendLoading(false);
    if (error) {
      toast({ title: 'Failed', description: error.message, variant: 'destructive' });
      return;
    }
    supabase.functions.invoke('store-owner-notify', {
      body: { event: 'store_suspended', store_id: storeToSuspend.store_id, reason },
    }).catch(() => {});
    toast({ title: 'Store suspended' });
    setStoreToSuspend(null);
    load(false);
  };


  const openDeleteDialog = (s: any, e: React.MouseEvent) => {
    e.stopPropagation();
    setStoreToDelete(s);
    setDeleteReason('');
  };

  const openApproveDialog = (s: any, e: React.MouseEvent) => {
    e.stopPropagation();
    setStoreToApprove(s);
  };

  const doDeleteStore = async () => {
    if (!storeToDelete) return;
    if (storeToDelete.status === 'pending' && !deleteReason.trim()) {
      toast({ title: 'Reason required', description: 'Please provide a reason for rejecting this store.', variant: 'destructive' });
      return;
    }
    setDeleteLoading(true);
    const { error } = await supabase.rpc('admin_delete_store' as any, {
      p_store_id: storeToDelete.store_id,
      p_reason: deleteReason,
    });
    setDeleteLoading(false);
    if (error) {
      toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    } else {
      const isReject = storeToDelete.status === 'pending';
      if (isReject) {
        supabase.functions.invoke('store-owner-notify', {
          body: { event: 'store_rejected', store_id: storeToDelete.store_id, reason: deleteReason },
        }).catch(() => {});
      }
      toast({ title: isReject ? 'Store rejected' : 'Store deleted', description: 'Owner can now create a new store.' });
      setStoreToDelete(null);
      load(false);
    }
  };

  const doApproveStore = async () => {
    if (!storeToApprove) return;
    setApproveLoading(true);
    const { error } = await supabase.rpc('admin_set_store_status' as any, { p_store_id: storeToApprove.store_id, p_status: 'active' });
    setApproveLoading(false);
    if (error) {
      toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    } else {
      supabase.functions.invoke('store-owner-notify', {
        body: { event: 'store_approved', store_id: storeToApprove.store_id },
      }).catch(() => {});
      toast({ title: 'Store approved', description: `"${storeToApprove.name}" is now live.` });
      setStoreToApprove(null);
      load(false);
    }
  };

  const filtered = useMemo(() => {
    const ql = q.toLowerCase().trim();
    let r = rows.slice();
    if (statusFilter !== 'all') r = r.filter(x => x.status === statusFilter);
    if (ql) r = r.filter(x =>
      x.name?.toLowerCase().includes(ql) ||
      x.slug?.toLowerCase().includes(ql) ||
      x.owner_name?.toLowerCase().includes(ql) ||
      x.owner_email?.toLowerCase().includes(ql) ||
      x.owner_phone?.toLowerCase().includes(ql),
    );
    r.sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      const cmp = typeof av === 'string' ? av.localeCompare(String(bv)) : Number(av) - Number(bv);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return r;
  }, [rows, q, statusFilter, sortKey, sortDir]);

  useEffect(() => { setPage(1); }, [q, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const statusFilters = [
    { value: 'all', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'pending', label: 'Pending' },
    { value: 'suspended', label: 'Suspended' },
  ].map(filter => ({
    ...filter,
    count: filter.value === 'all' ? rows.length : rows.filter(row => row.status === filter.value).length,
  }));

  const SortHeader = ({ k, children, align }: { k: SortKey; children: React.ReactNode; align?: 'right' }) => (
    <TableHead className={align === 'right' ? 'text-right' : ''}>
      <button
        onClick={() => {
          if (sortKey === k) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
          else { setSortKey(k); setSortDir('desc'); }
        }}
        className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
      >
        {children}<ArrowUpDown className="w-3 h-3 opacity-60" />
      </button>
    </TableHead>
  );

  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;

  return (
    <Card className="mt-4 overflow-hidden">
      <div className="space-y-3 border-b border-border/50 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search store, owner, email, phone…"
              value={q}
              onChange={e => setQ(e.target.value)}
              className="pl-9 pr-9"
            />
            {q && (
              <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <span className="ml-auto text-xs tabular-nums text-muted-foreground">{filtered.length} store{filtered.length === 1 ? '' : 's'}</span>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter stores by status">
          {statusFilters.map(filter => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === filter.value
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted'
              }`}
            >
              {filter.label} ({filter.count})
            </button>
          ))}
        </div>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block overflow-x-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-muted/90">
            <TableRow>
              <SortHeader k="name">Store</SortHeader>
              <TableHead>Owner</TableHead>
              <TableHead>Contact</TableHead>
              <SortHeader k="total_revenue" align="right">Revenue</SortHeader>
              <SortHeader k="total_orders" align="right">Orders</SortHeader>
              <SortHeader k="wallet_available" align="right">Wallet</SortHeader>
              <TableHead>Status</TableHead>
              <SortHeader k="last_activity_at">Last Activity</SortHeader>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.length === 0 && (
              <TableRow><TableCell colSpan={9} className="text-center text-sm text-muted-foreground py-12">
                <Store className="w-8 h-8 mx-auto mb-2 opacity-30" />
                No stores match these filters.
              </TableCell></TableRow>
            )}
            {pageRows.map(s => (
              <TableRow
                key={s.store_id}
                onClick={() => navigate(`/admin/stores/${s.store_id}`)}
                className="cursor-pointer"
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    {s.logo_url ? (
                      <img src={s.logo_url} alt="" className="w-9 h-9 rounded-lg object-cover border border-border/50" />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Store className="w-4 h-4 text-primary" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{s.name}</div>
                      <a href={`/store/${s.slug}`} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-[11px] text-muted-foreground hover:text-primary inline-flex items-center gap-1">
                        /{s.slug}<ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  <div className="font-medium">{s.owner_name || '—'}</div>
                  {s.owner_username && <div className="text-muted-foreground">@{s.owner_username}</div>}
                </TableCell>
                <TableCell className="text-xs">
                  <div className="truncate max-w-[180px]">{s.owner_email || '—'}</div>
                  <div className="text-muted-foreground">{s.owner_phone || '—'}</div>
                </TableCell>
                <TableCell className="text-right font-mono font-semibold tabular-nums">{formatGHS(Number(s.total_revenue))}</TableCell>
                <TableCell className="text-right text-xs">
                  <div className="font-mono font-semibold tabular-nums">{s.total_orders}</div>
                  <div className="text-[10px] text-muted-foreground">{s.successful_orders} ok · {s.pending_orders} pending</div>
                </TableCell>
                <TableCell className="text-right text-xs">
                  <div className="font-mono font-semibold text-success tabular-nums">{formatGHS(Number(s.wallet_available))}</div>
                  <div className="font-mono text-[10px] text-muted-foreground tabular-nums">+{formatGHS(Number(s.wallet_pending))} pending</div>
                </TableCell>
                <TableCell><StatusBadge status={s.status} /></TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                  {s.last_activity_at ? format(new Date(s.last_activity_at), 'MMM d, yyyy') : '—'}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1 flex-wrap">
                    {s.status === 'pending' && (
                      <Button size="sm" onClick={(e) => openApproveDialog(s, e)}>
                        <Check className="w-3.5 h-3.5 mr-1" />Approve
                      </Button>
                    )}
                    {s.status !== 'pending' && (
                      <Button size="icon" variant="ghost" title={s.status === 'active' ? 'Suspend store' : 'Activate store'} aria-label={s.status === 'active' ? 'Suspend store' : 'Activate store'} onClick={(e) => toggleStatus(s, e)}>
                        {s.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" title="Manage store" aria-label="Manage store" onClick={(e) => { e.stopPropagation(); navigate(`/admin/stores/${s.store_id}`); }}>
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" title="Delete store" aria-label="Delete store" onClick={(e) => openDeleteDialog(s, e)} className="text-destructive hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <div className="space-y-3 bg-muted/20 p-3 md:hidden">
        {pageRows.length === 0 && (
          <div className="p-8 text-center text-sm text-muted-foreground">No stores match these filters.</div>
        )}
        {pageRows.map(s => (
          <div key={s.store_id} className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm">
            <div className="flex items-start gap-3 p-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-bold text-primary">
                {(s.name || 'ST').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <a href={`/store/${s.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-sm font-semibold text-foreground hover:text-primary hover:underline">
                  <span className="truncate">{s.name}</span><ExternalLink className="h-3 w-3 shrink-0" />
                </a>
                <p className="mt-1 truncate text-xs text-muted-foreground">{s.owner_name || 'Owner unavailable'}</p>
                <p className="truncate text-[11px] text-muted-foreground">{s.owner_phone || 'No phone'} · {s.owner_email || 'No email'}</p>
              </div>
              <StatusBadge status={s.status} />
            </div>

            <div className="grid grid-cols-3 border-y border-border/50 bg-muted/30">
              <div className="min-w-0 border-r border-border/50 px-2 py-2.5 text-center">
                <p className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground">Rev</p>
                <p className="mt-0.5 truncate font-mono text-xs font-semibold tabular-nums">{formatGHS(Number(s.total_revenue))}</p>
              </div>
              <div className="min-w-0 border-r border-border/50 px-2 py-2.5 text-center">
                <p className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground">Orders</p>
                <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums">{s.total_orders}</p>
              </div>
              <div className="min-w-0 px-2 py-2.5 text-center">
                <p className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground">Wallet</p>
                <p className="mt-0.5 truncate font-mono text-xs font-semibold tabular-nums text-success">{formatGHS(Number(s.wallet_available))}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
              <Button size="sm" className={`h-10 w-full text-xs ${s.status === 'pending' ? 'col-span-2 sm:col-span-1' : ''}`} onClick={() => navigate(`/admin/stores/${s.store_id}`)}>
                <Eye className="mr-1.5 h-3.5 w-3.5" />Manage
              </Button>
              {s.status === 'pending' && (
                <Button size="sm" variant="outline" className="h-10 w-full text-xs" onClick={(e) => openApproveDialog(s, e)}>
                  <Check className="w-3.5 h-3.5 mr-1" />Approve
                </Button>
              )}
              {s.status !== 'pending' && (
                <Button
                  size="sm"
                  variant={s.status === 'active' ? 'outline' : 'default'}
                  className="h-10 w-full text-xs"
                  onClick={(e) => toggleStatus(s, e)}
                >
                  {s.status === 'active' ? (
                    <><Pause className="mr-1.5 h-3.5 w-3.5" />Suspend</>
                  ) : (
                    <><Play className="mr-1.5 h-3.5 w-3.5" />Activate</>
                  )}
                </Button>
              )}
              <Button
                size="sm"
                variant="destructive"
                className="h-10 w-full text-xs"
                onClick={(e) => openDeleteDialog(s, e)}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />Delete
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} label="stores" />

      <ConfirmDialog
        open={!!storeToDelete}
        onOpenChange={(open) => { if (!open) { setStoreToDelete(null); setDeleteReason(''); } }}
        title={storeToDelete?.status === 'pending' ? `Reject store "${storeToDelete?.name || ''}"?` : `Delete store "${storeToDelete?.name || ''}"?`}
        description={
          <div className="space-y-2">
            {storeToDelete?.status === 'pending' ? (
              <p>This will reject the store application and free the handle so the owner can create a new store.</p>
            ) : (
              <>
                <p>This will <strong>soft-delete</strong> the store, removing it from the marketplace and freeing the handle so the owner can create a new store.</p>
                <p>All historical orders, withdrawals, and analytics will remain intact.</p>
              </>
            )}
          </div>
        }
        confirmLabel={storeToDelete?.status === 'pending' ? 'Reject Store' : 'Delete Store'}
        cancelLabel="Cancel"
        destructive
        loading={deleteLoading}
        onConfirm={doDeleteStore}
      >
        <div className="mt-3">
          <label className="text-xs text-muted-foreground block mb-1">
            {storeToDelete?.status === 'pending' ? 'Reason for rejection *' : 'Optional reason'}
          </label>
          <Textarea
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            placeholder={storeToDelete?.status === 'pending' ? 'e.g. Missing business details…' : 'e.g. Violated content policy…'}
            className="min-h-[60px] text-sm"
          />
        </div>
      </ConfirmDialog>
      <ConfirmDialog
        open={!!storeToApprove}
        onOpenChange={(open) => { if (!open) setStoreToApprove(null); }}
        title={`Approve store "${storeToApprove?.name || ''}"?`}
        description={`This will publish the store to the marketplace and allow customers to start placing orders.`}
        confirmLabel="Approve Store"
        cancelLabel="Cancel"
        loading={approveLoading}
        onConfirm={doApproveStore}
      />
      <ConfirmDialog
        open={!!storeToSuspend}
        onOpenChange={(open) => {
          if (!open) {
            setStoreToSuspend(null);
            setSuspendReason('');
          }
        }}
        title={`Suspend store "${storeToSuspend?.name || ''}"?`}
        description="The store will be hidden from customers. You may optionally include a reason to send to its owner by SMS."
        confirmLabel="Suspend Store"
        cancelLabel="Cancel"
        destructive
        loading={suspendLoading}
        onConfirm={doSuspendStore}
      >
        <div className="mt-3 space-y-1.5">
          <label className="block text-xs font-medium text-muted-foreground" htmlFor="store-suspension-reason">Reason (optional)</label>
          <Textarea
            id="store-suspension-reason"
            value={suspendReason}
            onChange={event => setSuspendReason(event.target.value)}
            placeholder="Add a brief reason for the owner..."
            className="min-h-[80px] text-sm"
          />
        </div>
      </ConfirmDialog>
    </Card>
  );
}

function getMomoNetwork(phone?: string | null): string | null {
  if (!phone) return null;
  const clean = phone.replace(/\D/g, '');
  const prefix = clean.startsWith('233') ? `0${clean.slice(3, 5)}` : clean.slice(0, 3);
  const networks: Record<string, string> = {
    '024': 'MTN', '054': 'MTN', '055': 'MTN', '059': 'MTN', '053': 'MTN', '025': 'MTN',
    '027': 'AirtelTigo', '057': 'AirtelTigo', '026': 'AirtelTigo', '056': 'AirtelTigo',
    '020': 'Telecel', '050': 'Telecel',
  };
  return networks[prefix] || null;
}


function WithdrawalsList() {
  const { toast } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [withdrawalToComplete, setWithdrawalToComplete] = useState<any | null>(null);
  const [paystackReference, setPaystackReference] = useState('');
  const [completing, setCompleting] = useState(false);
  const [withdrawalToReject, setWithdrawalToReject] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'rejected'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('store_withdrawals' as any)
      .select('*, customers!store_withdrawals_owner_id_fkey(full_name, email)')
      .order('created_at', { ascending: false }).limit(200);
    setItems((data as any) || []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  // Realtime: new withdrawal requests appear instantly
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => { if (t) clearTimeout(t); t = setTimeout(() => load(), 400); };
    const channel = supabase
      .channel('admin-store-withdrawals')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_withdrawals' }, refresh)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(channel); };
  }, [load]);

  const complete = async () => {
    if (!withdrawalToComplete) return;
    setCompleting(true);
    const { error } = await supabase.rpc('admin_complete_store_withdrawal' as any, {
      p_id: withdrawalToComplete.id,
      p_paystack_reference: paystackReference.trim(),
    });
    setCompleting(false);
    if (error) toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    else {
      supabase.functions.invoke('store-owner-notify', {
        body: { event: 'store_withdrawal_paid', withdrawal_id: withdrawalToComplete.id },
      }).catch(() => {});
      toast({ title: 'Marked as paid' });
      setWithdrawalToComplete(null);
      setPaystackReference('');
      load();
    }
  };
  const reject = async () => {
    if (!withdrawalToReject) return;
    const reason = rejectionReason.trim();
    if (!reason) {
      toast({ title: 'Reason required', description: 'Please provide a reason for rejecting this withdrawal.', variant: 'destructive' });
      return;
    }
    setRejecting(true);
    const { error } = await supabase.rpc('admin_reject_store_withdrawal' as any, {
      p_id: withdrawalToReject.id,
      p_reason: reason,
    });
    setRejecting(false);
    if (error) toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    else {
      supabase.functions.invoke('store-owner-notify', {
        body: { event: 'store_withdrawal_rejected', withdrawal_id: withdrawalToReject.id, reason },
      }).catch(() => {});
      toast({ title: 'Rejected and refunded' });
      setWithdrawalToReject(null);
      setRejectionReason('');
      load();
    }
  };

  const filteredItems = useMemo(() => items.filter(item => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'pending') return item.status === 'pending';
    if (statusFilter === 'completed') return item.status === 'paid';
    return item.status === 'rejected';
  }), [items, statusFilter]);
  const withdrawalFilters = [
    { value: 'all', label: 'All', count: items.length },
    { value: 'pending', label: 'Pending', count: items.filter(item => item.status === 'pending').length },
    { value: 'completed', label: 'Completed', count: items.filter(item => item.status === 'paid').length },
    { value: 'rejected', label: 'Rejected', count: items.filter(item => item.status === 'rejected').length },
  ] as const;

  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;
  return (
    <Card className="mt-4 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/50 p-3" role="group" aria-label="Filter withdrawals by status">
        {withdrawalFilters.map(filter => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={statusFilter === filter.value}
            onClick={() => setStatusFilter(filter.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === filter.value ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:bg-muted'
            }`}
          >
            {filter.label} ({filter.count})
          </button>
        ))}
      </div>
      <div className="space-y-3 p-3 md:hidden">
        {filteredItems.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No {statusFilter === 'all' ? '' : `${statusFilter} `}withdrawals.</p>}
        {filteredItems.map(w => (
          <div key={w.id} className="space-y-3 rounded-2xl border border-border/60 bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">{format(new Date(w.created_at), 'MMM d, yyyy · h:mm a')}</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{formatGHS(Number(w.amount))}</p>
              </div>
              <StatusBadge status={w.status} />
            </div>
            <div className="grid gap-2 border-t border-border/50 pt-3 text-xs sm:grid-cols-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Owner</p>
                <p className="truncate font-medium">{w.customers?.full_name || '—'}</p>
                <p className="truncate text-muted-foreground">{w.customers?.email || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Mobile Money</p>
                <p className="font-medium">{w.momo_number || '—'} <span className="text-muted-foreground">· {w.network || getMomoNetwork(w.momo_number) || 'MoMo'}</span></p>
                <p className="text-muted-foreground">{w.momo_name || '—'}</p>
              </div>
            </div>
            {w.status === 'pending' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button className="w-full" onClick={() => {
                  setPaystackReference('');
                  setWithdrawalToComplete(w);
                }}>
                  <Check className="mr-2 h-4 w-4" />Mark Paid
                </Button>
                <Button variant="destructive" className="w-full" onClick={() => {
                  setRejectionReason('');
                  setWithdrawalToReject(w);
                }}>
                  <X className="mr-2 h-4 w-4" />Reject
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <Table>
          <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Owner</TableHead><TableHead>Amount</TableHead><TableHead>MoMo</TableHead><TableHead>Status</TableHead><TableHead>Paystack Ref</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {filteredItems.map(w => (
              <TableRow key={w.id}>
                <TableCell className="text-xs">{format(new Date(w.created_at), 'MMM d, yyyy · h:mm a')}</TableCell>
                <TableCell className="text-xs">{w.customers?.full_name}<br /><span className="text-muted-foreground">{w.customers?.email}</span></TableCell>
                <TableCell className="font-semibold">{formatGHS(Number(w.amount))}</TableCell>
                <TableCell className="text-xs">{w.momo_number}<br /><span className="text-muted-foreground">{w.momo_name}</span></TableCell>
                <TableCell><StatusBadge status={w.status} /></TableCell>
                <TableCell className="text-xs font-mono">{w.paystack_reference || '—'}</TableCell>
                <TableCell>
                  {w.status === 'pending' && (
                    <div className="flex gap-1">
                      <Button size="sm" onClick={() => {
                        setPaystackReference('');
                        setWithdrawalToComplete(w);
                      }}>
                        <Check className="mr-1 h-3.5 w-3.5" />Complete / Mark Paid
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => {
                        setRejectionReason('');
                        setWithdrawalToReject(w);
                      }}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {filteredItems.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">No matching withdrawals.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!withdrawalToComplete} onOpenChange={open => {
        if (!open && !completing) {
          setWithdrawalToComplete(null);
          setPaystackReference('');
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark withdrawal as paid</DialogTitle>
            <DialogDescription>Confirm that this withdrawal has been paid to the owner.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="store-withdrawal-paystack-reference">Paystack / MoMo reference (optional)</Label>
            <Input
              id="store-withdrawal-paystack-reference"
              value={paystackReference}
              onChange={event => setPaystackReference(event.target.value)}
              placeholder="Enter the transfer reference"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWithdrawalToComplete(null)} disabled={completing}>Cancel</Button>
            <Button onClick={complete} disabled={completing}>
              {completing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!withdrawalToReject}
        onOpenChange={open => {
          if (!open && !rejecting) {
            setWithdrawalToReject(null);
            setRejectionReason('');
          }
        }}
        title={`Reject withdrawal request${withdrawalToReject?.customers?.full_name ? ` from ${withdrawalToReject.customers.full_name}` : ''}?`}
        description="The withdrawal will be rejected and refunded. A reason is required and will be sent to the owner by SMS."
        confirmLabel="Reject Withdrawal"
        cancelLabel="Cancel"
        destructive
        loading={rejecting}
        onConfirm={reject}
      >
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="store-withdrawal-rejection-reason">Reason (required)</Label>
          <Textarea
            id="store-withdrawal-rejection-reason"
            required
            value={rejectionReason}
            onChange={event => setRejectionReason(event.target.value)}
            placeholder="Add a brief reason for the owner..."
            className="min-h-[80px] text-sm"
          />
        </div>
      </ConfirmDialog>
    </Card>
  );
}

// ── SMS Templates panel ────────────────────────────────────────────────
type SmsEvent =
  | 'store_created'
  | 'store_approved'
  | 'store_rejected'
  | 'store_new_order'
  | 'store_first_sale'
  | 'store_withdrawal_requested'
  | 'store_withdrawal_paid'
  | 'store_withdrawal_rejected'
  | 'store_payout_failed'
  | 'store_suspended'
  | 'store_profit_digest';

type SmsEventMeta = {
  key: SmsEvent;
  label: string;
  description: string;
  placeholders: string[];
  sample: Record<string, string>;
  // Whether the SMS is currently wired and firing automatically in production.
  active: boolean;
};

const SMS_EVENTS: SmsEventMeta[] = [
  {
    key: 'store_created',
    label: 'Store submitted (in-app only)',
    description: 'Deprecated as SMS. Owners now see a bell notification when they submit a store; no SMS is sent for this event.',
    placeholders: ['store_name', 'slug'],
    sample: { store_name: 'Kofi Data Hub', slug: 'kofi-data-hub' },
    active: false,
  },
  {
    key: 'store_approved',
    label: 'Store approved',
    description: 'Sent when an admin approves the store and it goes live. Includes the public storefront URL.',
    placeholders: ['store_name', 'slug'],
    sample: { store_name: 'Kofi Data Hub', slug: 'kofi-data-hub' },
    active: true,
  },
  {
    key: 'store_rejected',
    label: 'Store rejected',
    description: 'Sent when an admin rejects a pending store. The reason suffix shows when the admin provides one.',
    placeholders: ['store_name', 'slug', 'reason', 'reason_suffix'],
    sample: { store_name: 'Kofi Data Hub', slug: 'kofi-data-hub', reason: 'Missing business details', reason_suffix: ' Reason: Missing business details.' },
    active: true,
  },
  {
    key: 'store_suspended',
    label: 'Store suspended',
    description: 'Sent when an admin suspends an active store.',
    placeholders: ['store_name', 'reason', 'reason_suffix'],
    sample: { store_name: 'Kofi Data Hub', reason: 'Policy violation', reason_suffix: ' Reason: Policy violation.' },
    active: true,
  },
  {
    key: 'store_new_order',
    label: 'New order received (in-app only)',
    description: 'Deprecated as SMS. Per-order notifications are now in-app only to prevent SMS fatigue. Owners receive a daily profit digest SMS instead.',
    placeholders: ['store_name', 'short_id', 'amount', 'profit'],
    sample: { store_name: 'Kofi Data Hub', short_id: 'A1B2C3', amount: '12.00', profit: '2.50' },
    active: false,
  },
  {
    key: 'store_first_sale',
    label: 'First sale (congrats)',
    description: 'Sent automatically the very first time a store receives a paid order. This is the only per-order SMS the owner receives.',
    placeholders: ['store_name', 'short_id', 'amount'],
    sample: { store_name: 'Kofi Data Hub', short_id: 'A1B2C3', amount: '12.00' },
    active: true,
  },
  {
    key: 'store_profit_digest',
    label: 'Daily profit digest',
    description: 'Replaces the per-order "profit available" SMS. Sent once a day (19:00 Africa/Accra) summarising the day\'s unlocked profit. Per-order profit unlocks are surfaced as in-app notifications instead.',
    placeholders: ['daily_profit', 'order_count', 'available_total'],
    sample: { daily_profit: '12.40', order_count: '5', available_total: '78.20' },
    active: true,
  },
  {
    key: 'store_withdrawal_requested',
    label: 'Withdrawal requested',
    description: 'Sent when the owner submits a withdrawal request.',
    placeholders: ['amount', 'momo_number'],
    sample: { amount: '50.00', momo_number: '0241234567' },
    active: true,
  },
  {
    key: 'store_withdrawal_paid',
    label: 'Withdrawal paid',
    description: 'Sent when an admin marks the withdrawal as paid. The Ref suffix only shows when a Paystack reference exists.',
    placeholders: ['amount', 'momo_number', 'paystack_reference', 'paystack_reference_suffix'],
    sample: { amount: '50.00', momo_number: '0241234567', paystack_reference: 'TRF_xyz123', paystack_reference_suffix: 'Ref: TRF_xyz123. ' },
    active: true,
  },
  {
    key: 'store_withdrawal_rejected',
    label: 'Withdrawal rejected',
    description: 'Sent when an admin rejects a pending withdrawal. Funds are returned to the available balance automatically.',
    placeholders: ['amount', 'momo_number', 'reason', 'reason_suffix'],
    sample: { amount: '50.00', momo_number: '0241234567', reason: 'Mismatched MoMo name', reason_suffix: ' Reason: Mismatched MoMo name.' },
    active: true,
  },
  {
    key: 'store_payout_failed',
    label: 'Payout failed',
    description: 'Sent when a payout attempt to MoMo could not be completed and the owner should retry.',
    placeholders: ['amount', 'momo_number', 'reason', 'reason_suffix'],
    sample: { amount: '50.00', momo_number: '0241234567', reason: 'Invalid recipient', reason_suffix: ' Reason: Invalid recipient.' },
    active: true,
  },
];

const DEFAULT_TEMPLATES: Record<SmsEvent, string> = {
  store_created: "Store {store_name} submitted for review. Approval usually within 24h. You'll get an SMS once it's live.",
  store_approved: 'Store {store_name} is live. Share your link: buy-data360.com/s/{slug}. Manage products and orders in My Store.',
  store_rejected: "Store {store_name} wasn't approved.{reason_suffix} Update your details in My Store and resubmit for review.",
  store_suspended: 'Your store {store_name} has been temporarily suspended.{reason_suffix} Contact support or review details in My Store.',
  store_new_order: 'New sale on {store_name}. Order {short_id} - GHS {amount}. GHS {profit} profit unlocks after delivery. View in My Store.',
  store_first_sale: 'Congratulations! {store_name} just received its first sale (Order {short_id}, GHS {amount}). Keep sharing your link to grow.',
  store_profit_digest: 'Today GHS {daily_profit} profit became available from {order_count} delivered order(s). Available balance: GHS {available_total}.',
  store_withdrawal_requested: "Withdrawal of GHS {amount} to {momo_number} received. Typically paid within 24h on business days. You'll get an SMS on payout.",
  store_withdrawal_paid: 'GHS {amount} paid to MoMo {momo_number}. {paystack_reference_suffix}Check your phone for the MoMo confirmation.',
  store_withdrawal_rejected: 'Your withdrawal of GHS {amount} was not approved.{reason_suffix} Funds returned to your available balance.',
  store_payout_failed: 'We could not complete your payout of GHS {amount} to {momo_number}. Please verify your MoMo details and try again from My Store.',
};

function renderPreview(template: string, data: Record<string, string>): string {
  return template
    .replace(/\{(\w+)\}/g, (_, k) => (data[k] ?? ''))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

// GSM-7 single-segment is 160 chars; concatenated parts are 153 chars each.
// If any non-GSM character is present (rare here), switch to UCS-2: 70 / 67.
const GSM7 = /^[A-Za-z0-9 @£$¥èéùìòÇØøÅåÆæßÉ!"#%&'()*+,\-./:;<=>?_\n\r¡¿§ÄÖÑÜäöñüà^{}\\[\]~|€]*$/;
function smsSegments(msg: string): { segments: number; perSegment: number; encoding: 'GSM-7' | 'UCS-2' } {
  if (!msg) return { segments: 0, perSegment: 160, encoding: 'GSM-7' };
  const gsm = GSM7.test(msg);
  const perSingle = gsm ? 160 : 70;
  const perConcat = gsm ? 153 : 67;
  if (msg.length <= perSingle) return { segments: 1, perSegment: perSingle, encoding: gsm ? 'GSM-7' : 'UCS-2' };
  return { segments: Math.ceil(msg.length / perConcat), perSegment: perConcat, encoding: gsm ? 'GSM-7' : 'UCS-2' };
}

function SmsTemplates() {
  const { toast } = useToast();
  const [templates, setTemplates] = useState<Record<SmsEvent, string>>({} as any);
  const [original, setOriginal] = useState<Record<SmsEvent, string>>({} as any);
  const [updatedAt, setUpdatedAt] = useState<Record<SmsEvent, string | null>>({} as any);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<SmsEvent | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const keys = SMS_EVENTS.map(e => `store_sms_template_${e.key}`);
    const { data } = await supabase.from('platform_settings').select('key, value, updated_at').in('key', keys);
    const map: any = {};
    const ts: any = {};
    SMS_EVENTS.forEach(e => {
      const row = data?.find(r => r.key === `store_sms_template_${e.key}`);
      map[e.key] = (row?.value as string | undefined) ?? DEFAULT_TEMPLATES[e.key];
      ts[e.key] = (row as any)?.updated_at ?? null;
    });
    setTemplates(map);
    setOriginal(map);
    setUpdatedAt(ts);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async (ev: SmsEvent) => {
    setSaving(ev);
    const { error } = await supabase
      .from('platform_settings')
      .upsert({ key: `store_sms_template_${ev}`, value: templates[ev] }, { onConflict: 'key' });
    setSaving(null);
    if (error) {
      toast({ title: 'Could not save', description: error.message, variant: 'destructive' });
      return;
    }
    setOriginal(o => ({ ...o, [ev]: templates[ev] }));
    setUpdatedAt(u => ({ ...u, [ev]: new Date().toISOString() }));
    toast({ title: 'Template saved', description: 'New wording will apply to future SMS.' });
  };

  const reset = (ev: SmsEvent) => setTemplates(t => ({ ...t, [ev]: DEFAULT_TEMPLATES[ev] }));
  const copyVariable = async (variable: string) => {
    try {
      await navigator.clipboard.writeText(`{${variable}}`);
      toast({ title: 'Variable copied', description: `{${variable}} copied to clipboard.` });
    } catch (error) {
      toast({
        title: 'Could not copy variable',
        description: error instanceof Error ? error.message : 'Clipboard access is unavailable.',
        variant: 'destructive',
      });
    }
  };

  if (loading) return <Card className="p-8 text-center mt-4"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></Card>;

  const allVariables = Array.from(new Set(SMS_EVENTS.flatMap(e => e.placeholders))).sort();

  return (
    <div className="space-y-4 mt-4">
      <Card className="p-4 bg-muted/40">
        <h3 className="text-sm font-semibold mb-1">Store owner SMS</h3>
        <p className="text-xs text-muted-foreground">
          These are the only SMS sent to store owners. Buyers in stores receive no SMS at all.
          Use <code className="px-1 rounded bg-background">{'{placeholder}'}</code> tokens — they are replaced from each event's real data at send time.
          Aim to keep messages within one segment (160 GSM-7 characters) to avoid double billing.
        </p>
      </Card>

      <Card className="p-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Variable reference</div>
        <div className="flex flex-wrap gap-1.5">
          {allVariables.map(v => (
            <button
              key={v}
              type="button"
              onClick={() => copyVariable(v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] font-mono text-primary transition-colors hover:bg-primary/15"
              title={`Copy {${v}}`}
            >
              {'{' + v + '}'}<Copy className="h-3 w-3" />
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          Tip: <code className="px-1 rounded bg-muted">{'{reason_suffix}'}</code> and <code className="px-1 rounded bg-muted">{'{paystack_reference_suffix}'}</code> already include their own leading space and trailing punctuation, so write them inline without extra spaces.
        </p>
      </Card>

      {SMS_EVENTS.map(ev => {
        const value = templates[ev.key] ?? '';
        const preview = renderPreview(value, ev.sample);
        const dirty = value !== original[ev.key];
        const len = preview.length;
        const seg = smsSegments(preview);
        const overOne = len > seg.perSegment;
        const segColor = overOne
          ? 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
        const lastSaved = updatedAt[ev.key];
        return (
          <Card key={ev.key} className="p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-semibold">{ev.label}</h4>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${ev.active ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-muted text-muted-foreground'}`}>
                    {ev.active ? 'Active' : 'Inactive'}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">{ev.key}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{ev.description}</p>
                {lastSaved && (
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Last modified {format(new Date(lastSaved), 'MMM d, yyyy • HH:mm')}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {ev.placeholders.map(p => (
                  <span key={p} className="inline-flex items-center overflow-hidden rounded-full border border-primary/20 bg-primary/10">
                    <button
                      type="button"
                      onClick={() => setTemplates(t => ({ ...t, [ev.key]: (t[ev.key] || '') + `{${p}}` }))}
                      className="px-2 py-1 text-[10px] font-mono text-primary hover:bg-primary/10"
                      title={`Insert {${p}} into the template`}
                    >
                      {'{' + p + '}'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Copy {${p}}`}
                      onClick={() => copyVariable(p)}
                      className="border-l border-primary/20 px-1.5 py-1 text-primary/80 hover:bg-primary/10"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center justify-between">
                  <span>Template</span>
                  <span className="font-mono">{value.length} chars</span>
                </div>
                <Textarea
                  value={value}
                  onChange={e => setTemplates(t => ({ ...t, [ev.key]: e.target.value }))}
                  rows={4}
                  className="font-mono text-sm"
                />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center justify-between gap-2">
                  <span>Live preview (sample data)</span>
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-mono font-medium ${segColor}`}>
                    {len} chars • {seg.segments} segment{seg.segments === 1 ? '' : 's'} • {seg.encoding}
                  </span>
                </div>
                <div className="min-h-[96px] rounded-2xl rounded-tl-md border border-primary/15 bg-primary/5 p-4 text-sm leading-relaxed whitespace-pre-wrap">
                  {preview || <span className="text-muted-foreground italic">Empty template</span>}
                </div>
                {overOne && (
                  <p className="text-[11px] text-amber-600">
                    Preview exceeds one SMS segment — this message will be billed as {seg.segments} parts.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => reset(ev.key)} disabled={value === DEFAULT_TEMPLATES[ev.key] || saving === ev.key}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />Reset
              </Button>
              <Button size="sm" onClick={() => save(ev.key)} disabled={!dirty || saving === ev.key}>
                {saving === ev.key ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Saving</> : 'Save'}
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}


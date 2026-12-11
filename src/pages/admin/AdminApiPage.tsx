import { useState, useEffect } from 'react';
import { AdminLayout } from '@/components/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Eye, EyeOff, Loader2, Wifi, Copy, Check, CreditCard, Key } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { Navigate } from 'react-router-dom';

interface NetworkApiConfig {
  id: string;
  network: string;
  api_base_url: string;
  api_key: string;
  api_secret: string;
  enabled: boolean;
  available_for_purchase: boolean;
  extra_params: Record<string, string>;
}

interface MtnManagement {
  portal02_api_enabled: boolean;
  iget_api_enabled: boolean;
  powergh_api_enabled: boolean;
  powerconnect_api_enabled: boolean;
  delivery_mode: string;
  iget_bundle_type: string;
  powergh_service_tier: string;
  powerconnect_product: string;
  active_mode_label?: string;
  switched_at?: string;
  switched_by_name?: string;
}

type PendingMtnChange = { provider: 'Portal-02' | 'iGet' | 'PowerGH' | 'PowerConnect' | 'Manual'; label: string } | null;

export default function AdminApiPage() {
  const { user: authUser } = useAuth();
  const isSuperAdmin = authUser?.adminRole === 'Super Admin';
  const { toast } = useToast();
  const [configs, setConfigs] = useState<NetworkApiConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // MTN multi-provider state
  const [mtnMgmt, setMtnMgmt] = useState<MtnManagement | null>(null);
  const [mtnBundleType, setMtnBundleType] = useState('mtnup2u');
  const [powerghTier, setPowerghTier] = useState('mtn1');
  const [powerconnectProduct, setPowerconnectProduct] = useState('mtn2');
  const [savingMtn, setSavingMtn] = useState(false);
  const [pendingMtnChange, setPendingMtnChange] = useState<PendingMtnChange>(null);

  // SMS settings
  const [smsSettings, setSmsSettings] = useState({ sms_api_base_url: '', sms_app_id: '', sms_app_secret: '', sms_sender_id: '', sms_callback_url: '' });
  const [savingSms, setSavingSms] = useState(false);

  // Paystack settings
  const [paystackSettings, setPaystackSettings] = useState({ paystack_public_key: '', paystack_secret_key: '' });
  const [savingPaystack, setSavingPaystack] = useState(false);
  const [showPaystackSecret, setShowPaystackSecret] = useState(false);

  useEffect(() => {
    if (!isSuperAdmin) return;
    loadConfigs();
    loadMtnManagement();
    loadPlatformSettings();
  }, [isSuperAdmin]);

  if (!isSuperAdmin) {
    return <Navigate to="/admin" replace />;
  }

  const loadConfigs = async () => {
    try {
      const { data, error } = await supabase
        .from('network_api_configs')
        .select('*')
        .order('network');
      if (error) throw error;
      setConfigs((data || []).map((c: any) => ({
        ...c,
        available_for_purchase: c.available_for_purchase !== false,
        extra_params: typeof c.extra_params === 'object' ? c.extra_params : {},
      })));
    } catch {
      toast({ title: 'Failed to load API configs', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const loadMtnManagement = async () => {
    try {
      const { data, error } = await supabase.rpc('admin_get_mtn_provider_management');
      if (error) throw error;
      const state = data as unknown as MtnManagement;
      setMtnMgmt(state);
      if (state.iget_bundle_type) setMtnBundleType(state.iget_bundle_type);
      if (state.powergh_service_tier) setPowerghTier(state.powergh_service_tier);
      if (state.powerconnect_product) setPowerconnectProduct(state.powerconnect_product);
    } catch (error) {
      toast({ title: 'Unable to load MTN provider settings', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    }
  };

  const loadPlatformSettings = async () => {
    const { data } = await supabase.from('platform_settings').select('key, value');
    if (data) {
      const map: Record<string, string> = {};
      data.forEach((r: any) => { map[r.key] = r.value; });
      setSmsSettings({
        sms_api_base_url: map.sms_api_base_url || '',
        sms_app_id: map.sms_app_id || '',
        sms_app_secret: map.sms_app_secret || '',
        sms_sender_id: map.sms_sender_id || '',
        sms_callback_url: map.sms_callback_url || '',
      });
      setPaystackSettings({
        paystack_public_key: map.paystack_public_key || '',
        paystack_secret_key: map.paystack_secret_key || '',
      });
    }
  };

  const updateConfig = (id: string, field: keyof NetworkApiConfig, value: any) => {
    setConfigs(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const autoSaveToggle = async (id: string, field: 'enabled' | 'available_for_purchase', value: boolean) => {
    updateConfig(id, field, value);
    try {
      const cfg = configs.find(c => c.id === id);
      const network = cfg?.network;
      const label = field === 'available_for_purchase' ? 'Customer availability' : 'API delivery';
      const stateDesc = value ? 'turned ON' : 'turned OFF';

      const payload: Record<string, any> = {
        [field]: value,
        updated_at: new Date().toISOString(),
      };
      if (network === 'MTN' && field === 'enabled') return;

      const { error } = await supabase
        .from('network_api_configs')
        .update(payload)
        .eq('id', id);
      if (error) throw error;
      toast({
        title: `${network} ${label} ${stateDesc}`,
        description: field === 'available_for_purchase'
          ? (value ? `${network} is now visible to customers and stores.` : `${network} is hidden from purchase.`)
          : (value ? `New ${network} orders will be delivered automatically via API.` : `New ${network} orders will route to the manual queue.`),
        variant: 'success',
      });
    } catch {
      updateConfig(id, field, !value);
      toast({ title: 'Failed to save setting', variant: 'destructive' });
    }
  };

  // --- MTN multi-provider switching (backend enforces mutual exclusion) ---
  const currentMtnProvider: 'Portal-02' | 'iGet' | 'PowerGH' | 'PowerConnect' | 'Manual' = mtnMgmt
    ? mtnMgmt.portal02_api_enabled ? 'Portal-02'
      : mtnMgmt.iget_api_enabled ? 'iGet'
      : mtnMgmt.powergh_api_enabled ? 'PowerGH'
      : mtnMgmt.powerconnect_api_enabled ? 'PowerConnect'
      : 'Manual'
    : 'Manual';

  const requestMtnToggle = (target: 'Portal-02' | 'iGet' | 'PowerGH' | 'PowerConnect' | 'Manual', turnOn: boolean) => {
    if (!mtnMgmt) return;
    if (target === 'Manual' || !turnOn) {
      setPendingMtnChange({ provider: 'Manual', label: 'Manual processing (all APIs OFF)' });
    } else {
      setPendingMtnChange({ provider: target, label: target === 'PowerGH' ? 'POWER GH TOP' : target });
    }
  };

  const confirmMtnChange = async () => {
    if (!mtnMgmt || !pendingMtnChange || savingMtn) return;
    setSavingMtn(true);
    try {
      const { data, error } = await supabase.rpc('admin_switch_mtn_provider', {
        p_provider: pendingMtnChange.provider,
        p_bundle_type: mtnBundleType,
        p_powergh_tier: powerghTier,
        p_powerconnect_product: powerconnectProduct,
        p_expected_provider: currentMtnProvider,
      } as any);
      if (error) throw error;
      setMtnMgmt(data as unknown as MtnManagement);
      toast({
        title: 'MTN delivery provider updated',
        description: `Active provider: ${pendingMtnChange.label}. Applies to new orders.`,
        variant: 'success'
      });
    } catch (error) {
      toast({
        title: 'Change not saved',
        description: (error as any)?.message || 'Please refresh and try again.',
        variant: 'destructive'
      });
    } finally {
      setSavingMtn(false);
      setPendingMtnChange(null);
    }
  };

  // Auto-save dropdown sub-options (bundle type, powergh tier, powerconnect product)
  const updateMtnOption = async (updates: { p_bundle_type?: string; p_powergh_tier?: string; p_powerconnect_product?: string }) => {
    try {
      const { data, error } = await supabase.rpc('admin_switch_mtn_provider', {
        p_provider: currentMtnProvider,
        p_bundle_type: updates.p_bundle_type || mtnBundleType,
        p_powergh_tier: updates.p_powergh_tier || powerghTier,
        p_powerconnect_product: updates.p_powerconnect_product || powerconnectProduct,
        p_expected_provider: currentMtnProvider,
      } as any);
      if (error) throw error;
      setMtnMgmt(data as unknown as MtnManagement);
      toast({ title: 'Saved automatically', description: 'Updated provider configuration.', variant: 'success' });
    } catch (err: any) {
      toast({ title: 'Auto-save failed', description: err?.message, variant: 'destructive' });
    }
  };

  const saveSmsSettings = async () => {
    setSavingSms(true);
    try {
      for (const [key, value] of Object.entries(smsSettings)) {
        await supabase.from('platform_settings').update({ value, updated_at: new Date().toISOString() }).eq('key', key);
      }
      toast({ title: 'SMS settings saved!', variant: 'success' });
    } catch {
      toast({ title: 'Failed to save SMS settings', variant: 'destructive' });
    } finally {
      setSavingSms(false);
    }
  };

  const savePaystackSettings = async () => {
    setSavingPaystack(true);
    try {
      for (const [key, value] of Object.entries(paystackSettings)) {
        await supabase.from('platform_settings').update({ value, updated_at: new Date().toISOString() }).eq('key', key);
      }
      toast({ title: 'Paystack settings saved!', variant: 'success' });
    } catch {
      toast({ title: 'Failed to save Paystack settings', variant: 'destructive' });
    } finally {
      setSavingPaystack(false);
    }
  };

  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
  const publicApiUrl = `https://${projectId}.supabase.co/functions/v1/public-api`;
  const igetWebhookUrl = `https://${projectId}.supabase.co/functions/v1/order-webhook`;
  const igetBaseUrl = 'https://iget.onrender.com';

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </AdminLayout>
    );
  }

  const mtnConfig = configs.find(c => c.network === 'MTN');
  const otherConfigs = configs.filter(c => c.network !== 'MTN');

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold font-display text-foreground">API Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure supplier APIs, network availability, and automated delivery routing.
          </p>
        </div>

        <Tabs defaultValue="networks" className="w-full">
          <TabsList className="grid w-full grid-cols-4 max-w-lg">
            <TabsTrigger value="networks">Network APIs</TabsTrigger>
            <TabsTrigger value="paystack">Paystack</TabsTrigger>
            <TabsTrigger value="sms">SMS API</TabsTrigger>
            <TabsTrigger value="public">Our API</TabsTrigger>
          </TabsList>

          {/* ======================================================== */}
          {/* TAB 1: NETWORK APIs (SWITCHBOARD + CREDENTIALS)           */}
          {/* ======================================================== */}
          <TabsContent value="networks" className="space-y-6 mt-4">
            
            {/* 1. DISPATCH SWITCHBOARD */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                    <Wifi className="w-4 h-4 text-primary" /> Network Dispatch Switchboard
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Instantly toggle customer purchase availability and choose automated delivery providers.
                  </p>
                </div>
              </div>

              {/* Network 1: MTN Ghana */}
              {mtnConfig && (
                <div className="glass-card glow-border p-5 rounded-2xl space-y-4" aria-label="MTN Dispatch Card">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/50">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 flex items-center justify-center font-bold text-xs">
                        MTN
                      </div>
                      <div>
                        <h4 className="font-semibold text-foreground text-sm">MTN Ghana</h4>
                        <p className="text-xs text-muted-foreground">
                          {mtnConfig.available_for_purchase ? 'Available in customer store' : 'Hidden from store & purchase'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Label htmlFor="mtn-avail" className="text-xs text-muted-foreground">Store Available</Label>
                      <Switch
                        id="mtn-avail"
                        checked={mtnConfig.available_for_purchase}
                        onCheckedChange={v => autoSaveToggle(mtnConfig.id, 'available_for_purchase', v)}
                      />
                    </div>
                  </div>

                  {/* MTN Multi-Provider Selector */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-medium text-foreground">Active Automatic Delivery Provider</Label>
                      <span className="text-[11px] font-mono text-primary font-semibold bg-primary/10 px-2.5 py-0.5 rounded-full">
                        Active: {currentMtnProvider === 'PowerGH' ? 'POWER GH TOP' : currentMtnProvider}
                      </span>
                    </div>

                    {/* 5-way Provider Selector Pill Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {[
                        { id: 'iGet', label: 'iGet', sub: mtnBundleType },
                        { id: 'PowerGH', label: 'POWER GH TOP', sub: powerghTier },
                        { id: 'PowerConnect', label: 'PowerConnect', sub: powerconnectProduct },
                        { id: 'Portal-02', label: 'Portal-02', sub: 'Direct API' },
                        { id: 'Manual', label: 'Manual', sub: 'All APIs OFF' },
                      ].map(p => {
                        const isActive = currentMtnProvider === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              if (p.id === 'Manual') requestMtnToggle('Manual' as any, false);
                              else requestMtnToggle(p.id as any, true);
                            }}
                            className={`p-3 rounded-xl border text-left transition-all ${
                              isActive
                                ? 'border-primary bg-primary/10 ring-1 ring-primary text-foreground shadow-sm'
                                : 'border-border bg-card/40 hover:bg-muted/40 text-muted-foreground'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-semibold text-xs text-foreground">{p.label}</span>
                              <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-primary' : 'bg-muted-foreground/30'}`} />
                            </div>
                            <span className="text-[10px] block truncate font-mono opacity-80">{p.sub}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Sub-tier selector depending on active provider */}
                    {currentMtnProvider === 'PowerGH' && (
                      <div className="mt-2 p-3 rounded-xl bg-muted/40 border border-border/50 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">POWER GH Service Tier (Auto-saves):</span>
                        <Select value={powerghTier} onValueChange={(val) => { setPowerghTier(val); void updateMtnOption({ p_powergh_tier: val }); }}>
                          <SelectTrigger className="w-[180px] h-8 text-xs font-mono"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="mtn1">mtn1</SelectItem>
                            <SelectItem value="mtn2">mtn2</SelectItem>
                            <SelectItem value="mtn3">mtn3</SelectItem>
                            <SelectItem value="mtn4">mtn4</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {currentMtnProvider === 'iGet' && (
                      <div className="mt-2 p-3 rounded-xl bg-muted/40 border border-border/50 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">iGet Bundle Type (Auto-saves):</span>
                        <Select value={mtnBundleType} onValueChange={(val) => { setMtnBundleType(val); void updateMtnOption({ p_bundle_type: val }); }}>
                          <SelectTrigger className="w-[180px] h-8 text-xs font-mono"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="mtnup2u">mtnup2u (Default)</SelectItem>
                            <SelectItem value="mtn-justforu">mtn-justforu</SelectItem>
                            <SelectItem value="mtn-fibre">mtn-fibre</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {currentMtnProvider === 'PowerConnect' && (
                      <div className="mt-2 p-3 rounded-xl bg-muted/40 border border-border/50 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">PowerConnect Product (Auto-saves):</span>
                        <Select value={powerconnectProduct} onValueChange={(val) => { setPowerconnectProduct(val); void updateMtnOption({ p_powerconnect_product: val }); }}>
                          <SelectTrigger className="w-[180px] h-8 text-xs font-mono"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="mtn2">mtn2 (Standard)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Networks 2 & 3: AirtelTigo and Telecel */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {otherConfigs.map(config => (
                  <div key={config.id} className="glass-card glow-border p-5 rounded-2xl space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-border/50">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                          config.network === 'Telecel' ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        }`}>
                          {config.network === 'Telecel' ? 'TC' : 'AT'}
                        </div>
                        <div>
                          <h4 className="font-semibold text-foreground text-sm">{config.network}</h4>
                          <p className="text-xs text-muted-foreground">Fulfillment via iGet API</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <Label className="text-xs font-medium text-foreground">Available for Customers</Label>
                          <p className="text-[11px] text-muted-foreground">Show in customer and store catalog</p>
                        </div>
                        <Switch
                          checked={config.available_for_purchase}
                          onCheckedChange={v => autoSaveToggle(config.id, 'available_for_purchase', v)}
                        />
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-border/40">
                        <div>
                          <Label className="text-xs font-medium text-foreground">API Delivery</Label>
                          <p className="text-[11px] text-muted-foreground">
                            {config.enabled ? 'Auto-delivered via iGet API' : 'Manual processing in Fulfillment Queue'}
                          </p>
                        </div>
                        <Switch
                          checked={config.enabled}
                          onCheckedChange={v => autoSaveToggle(config.id, 'enabled', v)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. TECHNICAL CREDENTIALS & WEBHOOKS (Expandable) */}
            <div className="pt-2">
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="credentials" className="border border-border/60 rounded-2xl glass-card px-5">
                  <AccordionTrigger className="text-sm font-semibold hover:no-underline py-4">
                    <div className="flex items-center gap-2.5">
                      <Key className="w-4 h-4 text-primary" />
                      <span>Provider API Credentials & Webhook Endpoints</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pt-2 pb-5 space-y-5">
                    <p className="text-xs text-muted-foreground">
                      Base URLs and webhook endpoints used by automated dispatchers. API keys are managed securely in backend secrets.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* iGet Credentials */}
                      <div className="p-4 rounded-xl bg-background/50 border border-border/50 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-foreground">iGet API Endpoints</span>
                          <span className="text-[10px] bg-secondary px-2 py-0.5 rounded font-mono">Shared for MTN/AT/TC</span>
                        </div>
                        <div>
                          <Label className="text-[11px]">Base URL</Label>
                          <Input value={igetBaseUrl} readOnly className="mt-1 font-mono text-xs h-8" />
                        </div>
                        <div>
                          <Label className="text-[11px]">Webhook Callback</Label>
                          <div className="flex gap-2 mt-1">
                            <Input value={igetWebhookUrl} readOnly className="font-mono text-xs h-8" />
                            <Button type="button" variant="outline" size="sm" className="h-8 px-2.5" onClick={() => copyToClipboard(igetWebhookUrl, 'iget')}>
                              {copied === 'iget' ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                            </Button>
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Uses secret <code className="bg-background px-1 py-0.5 rounded font-mono">IGET_API_KEY</code>.</p>
                      </div>

                      {/* POWER GH TOP Credentials */}
                      <div className="p-4 rounded-xl bg-background/50 border border-border/50 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-foreground">POWER GH TOP Endpoints</span>
                          <span className="text-[10px] bg-secondary px-2 py-0.5 rounded font-mono">MTN Dedicated</span>
                        </div>
                        <div>
                          <Label className="text-[11px]">Base URL</Label>
                          <Input value="https://www.powergh.top/api/v1" readOnly className="mt-1 font-mono text-xs h-8" />
                        </div>
                        <div>
                          <Label className="text-[11px]">Webhook Callback</Label>
                          <div className="flex gap-2 mt-1">
                            <Input value={igetWebhookUrl} readOnly className="font-mono text-xs h-8" />
                            <Button type="button" variant="outline" size="sm" className="h-8 px-2.5" onClick={() => copyToClipboard(igetWebhookUrl, 'powergh')}>
                              {copied === 'powergh' ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                            </Button>
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Uses secret <code className="bg-background px-1 py-0.5 rounded font-mono">POWERGH_API_KEY</code>.</p>
                      </div>

                      {/* PowerConnect Credentials */}
                      <div className="p-4 rounded-xl bg-background/50 border border-border/50 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-foreground">PowerConnect Endpoints</span>
                          <span className="text-[10px] bg-secondary px-2 py-0.5 rounded font-mono">MTN Dedicated</span>
                        </div>
                        <div>
                          <Label className="text-[11px]">Base URL</Label>
                          <Input value="https://powerconnectgh.com" readOnly className="mt-1 font-mono text-xs h-8" />
                        </div>
                        <p className="text-[11px] text-muted-foreground pt-1">Uses secret <code className="bg-background px-1 py-0.5 rounded font-mono">POWERCONNECT_API_KEY</code>.</p>
                      </div>

                      {/* Portal-02 Credentials */}
                      <div className="p-4 rounded-xl bg-background/50 border border-border/50 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-foreground">Portal-02 Endpoints</span>
                          <span className="text-[10px] bg-secondary px-2 py-0.5 rounded font-mono">Legacy MTN</span>
                        </div>
                        <div>
                          <Label className="text-[11px]">Base URL</Label>
                          <Input value={mtnConfig?.api_base_url || 'https://www.portal-02.com/api/v1'} readOnly className="mt-1 font-mono text-xs h-8" />
                        </div>
                        <p className="text-[11px] text-muted-foreground pt-1">Configured in MTN network API credentials.</p>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </TabsContent>

          {/* Paystack */}
          <TabsContent value="paystack" className="space-y-4 mt-4">
            <div className="glass-card glow-border p-5 space-y-5">
              <div className="flex items-center gap-3">
                <CreditCard className="w-5 h-5 text-primary" />
                <div>
                  <h3 className="font-display font-semibold text-foreground text-lg">Paystack Integration</h3>
                  <p className="text-xs text-muted-foreground mt-1">Configure Paystack keys for automatic wallet top-ups</p>
                </div>
              </div>
              <div>
                <Label>Paystack Public Key</Label>
                <Input placeholder="pk_test_... or pk_live_..." value={paystackSettings.paystack_public_key}
                  onChange={e => setPaystackSettings(p => ({ ...p, paystack_public_key: e.target.value }))}
                  className="mt-1 font-mono text-xs" />
              </div>
              <div>
                <Label>Paystack Secret Key</Label>
                <div className="relative mt-1">
                  <Input type={showPaystackSecret ? 'text' : 'password'} placeholder="sk_test_... or sk_live_..."
                    value={paystackSettings.paystack_secret_key}
                    onChange={e => setPaystackSettings(p => ({ ...p, paystack_secret_key: e.target.value }))}
                    className="mt-1 font-mono text-xs pr-10" />
                  <button type="button" onClick={() => setShowPaystackSecret(!showPaystackSecret)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                    {showPaystackSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Get your keys from your{' '}
                  <a href="https://dashboard.paystack.com/#/settings/developers" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    Paystack Dashboard
                  </a>
                </p>
              </div>
              <Button onClick={savePaystackSettings} disabled={savingPaystack} className="gap-2">
                {savingPaystack && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Paystack Settings
              </Button>
            </div>
          </TabsContent>

          {/* SMS API */}
          <TabsContent value="sms" className="space-y-4 mt-4">
            <div className="glass-card glow-border p-5 space-y-4">
              <h3 className="font-display font-semibold text-foreground text-lg">SMS Gateway (Wittyflow)</h3>
              <p className="text-xs text-muted-foreground">Configure Wittyflow SMS credentials for notifications and delivery alerts</p>
              <div>
                <Label>Base URL</Label>
                <Input placeholder="https://api.wittyflow.com/v1" value={smsSettings.sms_api_base_url}
                  onChange={e => setSmsSettings(p => ({ ...p, sms_api_base_url: e.target.value }))} className="mt-1 font-mono text-xs" />
              </div>
              <div>
                <Label>App ID</Label>
                <Input placeholder="Enter Wittyflow App ID" value={smsSettings.sms_app_id}
                  onChange={e => setSmsSettings(p => ({ ...p, sms_app_id: e.target.value }))} className="mt-1 font-mono text-xs" />
              </div>
              <div>
                <Label>App Secret</Label>
                <Input placeholder="Enter Wittyflow App Secret" value={smsSettings.sms_app_secret} type="password"
                  onChange={e => setSmsSettings(p => ({ ...p, sms_app_secret: e.target.value }))} className="mt-1 font-mono text-xs" />
              </div>
              <div>
                <Label>Sender ID</Label>
                <Input placeholder="e.g. DATA360" value={smsSettings.sms_sender_id}
                  onChange={e => setSmsSettings(p => ({ ...p, sms_sender_id: e.target.value }))} className="mt-1" />
              </div>
              <div>
                <Label>Callback URL <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input placeholder="https://your-domain.com/sms-callback" value={smsSettings.sms_callback_url}
                  onChange={e => setSmsSettings(p => ({ ...p, sms_callback_url: e.target.value }))} className="mt-1 font-mono text-xs" />
              </div>
              <Button onClick={saveSmsSettings} disabled={savingSms} className="gap-2">
                {savingSms && <Loader2 className="w-4 h-4 animate-spin" />}
                Save SMS Settings
              </Button>
            </div>
          </TabsContent>

          {/* Public API */}
          <TabsContent value="public" className="space-y-4 mt-4">
            <div className="glass-card glow-border p-5 space-y-4">
              <h3 className="font-display font-semibold text-foreground text-lg">DATA360 Public API</h3>
              <p className="text-sm text-muted-foreground">
                Share this API endpoint with third-party integrators who want to connect their websites to DATA360 for data purchases.
              </p>
              <div>
                <Label>API Endpoint</Label>
                <div className="flex gap-2 mt-1">
                  <Input value={publicApiUrl} readOnly className="font-mono text-xs" />
                  <Button variant="outline" size="icon" onClick={() => copyToClipboard(publicApiUrl, 'public')}>
                    {copied === 'public' ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
              <div className="rounded-lg bg-secondary/50 p-4 space-y-3">
                <h4 className="font-semibold text-foreground text-sm">API Documentation</h4>
                <div className="text-xs text-muted-foreground space-y-2">
                  <p><strong>POST</strong> <code className="bg-background px-1 py-0.5 rounded">/place-order</code></p>
                  <p>Headers: <code className="bg-background px-1 py-0.5 rounded">Authorization: Bearer YOUR_API_KEY</code></p>
                  <p>Body:</p>
                  <pre className="bg-background p-3 rounded-lg overflow-x-auto text-xs">
{`{
  "network": "MTN",
  "phone": "0241234567",
  "volume_gb": 5,
  "reference": "your-order-ref-123"
}`}
                  </pre>
                  <p>Response:</p>
                  <pre className="bg-background p-3 rounded-lg overflow-x-auto text-xs">
{`{
  "success": true,
  "order_id": "ORD-1234",
  "status": "processing"
}`}
                  </pre>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* MTN Provider Switch Confirmation Dialog */}
        <AlertDialog open={!!pendingMtnChange} onOpenChange={open => { if (!open && !savingMtn) setPendingMtnChange(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Switch MTN Provider to {pendingMtnChange?.label}?</AlertDialogTitle>
              <AlertDialogDescription>
                {pendingMtnChange?.provider === 'Manual'
                  ? 'This turns OFF all MTN API delivery. New MTN orders will require manual dispatch by an administrator.'
                  : `This activates ${pendingMtnChange?.label} and automatically turns off all other MTN providers. Only new orders are affected.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={savingMtn}>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={savingMtn} onClick={confirmMtnChange}>
                {savingMtn ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Confirm Switch
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}


const fs = require('fs');
const path = require('path');

// ==========================================
// 1. UPDATE mtn-provider-policy.ts
// ==========================================
const policyPath = path.resolve('supabase/functions/_shared/mtn-provider-policy.ts');
let policy = fs.readFileSync(policyPath, 'utf8');

policy = policy.replace(
  "if (order.provider_name === 'Portal-02' || order.provider_name === 'iGet') return order.provider_name;",
  "if (order.provider_name === 'Portal-02' || order.provider_name === 'iGet' || order.provider_name === 'PowerGH' || order.provider_name === 'PowerConnect' || order.provider_name === 'Manual') return order.provider_name;"
);
fs.writeFileSync(policyPath, policy, 'utf8');
console.log('✓ 1. Updated mtn-provider-policy.ts');

// ==========================================
// 2. UPDATE deliver-order/index.ts
// ==========================================
const deliverPath = path.resolve('supabase/functions/deliver-order/index.ts');
let deliver = fs.readFileSync(deliverPath, 'utf8');

// Allow admin_send to accept target_provider
const repinAnchor = `    if (order.network === 'MTN' && order.provider_name === 'Manual' && reqBody?.admin_send === true) {`;
const repinReplacement = `    if (order.network === 'MTN' && (order.provider_name === 'Manual' || reqBody?.target_provider) && reqBody?.admin_send === true) {
      const token = (req.headers.get('Authorization') || '').replace(/^Bearer\\s+/i, '');
      const { data: authData } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
      const uid = authData?.user?.id;
      const { data: adminRow } = uid
        ? await supabase.from('admin_users').select('id').eq('auth_user_id', uid).eq('status', 'active').maybeSingle()
        : { data: null };
      const { data: mtnSettings } = await supabase.from('mtn_provider_settings').select('*').eq('singleton', true).maybeSingle();
      
      const requestedProvider = reqBody?.target_provider;
      const validTarget = requestedProvider && ['Portal-02', 'iGet', 'PowerGH', 'PowerConnect'].includes(requestedProvider);
      const active = validTarget 
        ? requestedProvider 
        : (mtnSettings?.portal02_api_enabled ? 'Portal-02' 
           : mtnSettings?.iget_api_enabled ? 'iGet' 
           : mtnSettings?.powergh_api_enabled ? 'PowerGH' 
           : mtnSettings?.powerconnect_api_enabled ? 'PowerConnect' 
           : null);

      if (adminRow && active && !mustHoldMtnSubmission(order)) {
        let bundleType = null;
        if (active === 'iGet') bundleType = mtnSettings?.iget_bundle_type || 'mtnup2u';
        else if (active === 'PowerGH') bundleType = mtnSettings?.powergh_service_tier || 'mtn1';
        else if (active === 'PowerConnect') bundleType = mtnSettings?.powerconnect_product || 'mtn2';

        const { error: repinErr } = await supabase.from('orders')
          .update({ provider_name: active, provider_bundle_type: bundleType, provider_routing_version: 1 })
          .eq('id', order_id);
        if (!repinErr) {
          order.provider_name = active;
          order.provider_bundle_type = bundleType;
          order.provider_routing_version = 1;
          console.log(JSON.stringify({ event: 'mtn_manual_repinned', order_id, short_id: order.short_id, provider: active, admin_id: adminRow.id }));
        }
      }
    }`;

// Replace admin repin block
const repinEndIdx = deliver.indexOf(`const mtnPinnedApi = order.network === 'MTN'`, deliver.indexOf(repinAnchor));
if (repinEndIdx !== -1) {
  deliver = deliver.slice(0, deliver.indexOf(repinAnchor)) + repinReplacement + '\n\n    ' + deliver.slice(repinEndIdx);
}

// Update mtnPinnedApi check
deliver = deliver.replace(
  /const mtnPinnedApi = order\.network === 'MTN'[\s\S]*?&& !!order\.provider_routing_version;/,
  "const mtnPinnedApi = order.network === 'MTN' && ['iGet', 'Portal-02', 'PowerGH', 'PowerConnect'].includes(order.provider_name) && !!order.provider_routing_version;"
);

// Add PowerGH & PowerConnect dispatch branches if not already present
if (!deliver.includes('providerName === "PowerGH"')) {
  const portalBranchAnchor = `    } else {
      // Portal-02 API — used for MTN`;
  
  const multiProviderBranches = `    } else if (providerName === "PowerGH") {
      const apiKey = Deno.env.get("POWERGH_API_KEY") || "";
      if (!apiKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "POWERGH_API_KEY secret not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ error: "POWERGH_API_KEY secret not configured" }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const tier = order.provider_bundle_type || "mtn1";
      let packageId = null;
      try {
        const pkgsRes = await fetch(\`https://www.powergh.top/api/v1/packages?service=\${tier}\`, { headers: { Authorization: \`Bearer \${apiKey}\` } });
        const pkgsData = await pkgsRes.json();
        const packages = pkgsData?.data || pkgsData?.packages || (Array.isArray(pkgsData) ? pkgsData : []);
        const matched = packages.find((p: any) => {
          const pMb = Number(p.data_mb || p.volume_mb || 0);
          const pGb = Number(p.data_gb || p.volume_gb || 0);
          const pName = String(p.name || p.package_name || '').toLowerCase();
          return pMb === volume * 1000 || pMb === volume * 1024 || pGb === volume || pName.includes(\`\${volume}gb\`) || pName.includes(\`\${volume} gb\`);
        }) || packages[0];
        packageId = matched?.id || matched?.package_id;
      } catch (e) {
        console.error("Failed to query PowerGH packages", e);
      }
      if (!packageId) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: \`Could not match \${order.bundle_size} on Power GH tier \${tier}\` } }).eq("id", order_id);
        return new Response(JSON.stringify({ error: \`Package not found for \${order.bundle_size}\` }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const recipientNumber = order.recipient_phone.replace(/^\\+233/, "0");
      providerUrl = "https://www.powergh.top/api/v1/orders";
      providerHeaders = { "Content-Type": "application/json", "Authorization": \`Bearer \${apiKey}\` };
      providerBody = { service: tier, package_id: packageId, phone: recipientNumber, reference: order.short_id };

    } else if (providerName === "PowerConnect") {
      const apiKey = Deno.env.get("POWERCONNECT_API_KEY") || "";
      if (!apiKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "POWERCONNECT_API_KEY secret not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ error: "POWERCONNECT_API_KEY secret not configured" }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const product = order.provider_bundle_type || "mtn2";
      const recipientNumber = order.recipient_phone.replace(/^\\+233/, "0");
      providerUrl = "https://powerconnectgh.com/api/v1/orders";
      providerHeaders = { "Content-Type": "application/json", "Authorization": \`Bearer \${apiKey}\` };
      providerBody = { product, phone: recipientNumber, capacity: volume, reference: order.short_id };

    } else {
      // Portal-02 API — used for MTN`;

  deliver = deliver.replace(portalBranchAnchor, multiProviderBranches);
}

fs.writeFileSync(deliverPath, deliver, 'utf8');
console.log('✓ 2. Updated deliver-order/index.ts');

// ==========================================
// 3. UPDATE AdminApiPage.tsx
// ==========================================
const apiPagePath = path.resolve('src/pages/admin/AdminApiPage.tsx');
let apiPage = fs.readFileSync(apiPagePath, 'utf8');

// Interface with all 4
apiPage = apiPage.replace(
  /interface MtnManagement \{[\s\S]*?\}/,
  `interface MtnManagement {
  portal02_api_enabled: boolean;
  iget_api_enabled: boolean;
  powergh_api_enabled: boolean;
  powerconnect_api_enabled: boolean;
  delivery_mode: string;
  iget_bundle_type: string;
  powergh_service_tier: string;
  powerconnect_product: string;
}`
);

// Type
apiPage = apiPage.replace(
  /type PendingMtnChange = [^;]*;/,
  "type PendingMtnChange = { provider: 'Portal-02' | 'iGet' | 'PowerGH' | 'PowerConnect' | 'Manual'; label: string } | null;"
);

// State variables
if (!apiPage.includes('const [powerghTier, setPowerghTier]')) {
  apiPage = apiPage.replace(
    "const [savingMtn, setSavingMtn] = useState(false);",
    "const [powerghTier, setPowerghTier] = useState('mtn1');\n  const [powerconnectProduct, setPowerconnectProduct] = useState('mtn2');\n  const [savingMtn, setSavingMtn] = useState(false);"
  );
}

// Auto-save helper
if (!apiPage.includes('const updateMtnOption =')) {
  const autoSaveHelper = `  const updateMtnOption = async (updates: { p_bundle_type?: string; p_powergh_tier?: string; p_powerconnect_product?: string }) => {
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
      toast({ title: 'Saved', description: 'Updated automatically.', variant: 'success' });
    } catch (err: any) {
      toast({ title: 'Update failed', description: err?.message, variant: 'destructive' });
    }
  };

  const loadConfigs = async () => {`;
  apiPage = apiPage.replace("  const loadConfigs = async () => {", autoSaveHelper);
}

// Current provider resolution
apiPage = apiPage.replace(
  /const currentMtnProvider: 'Portal-02' \| 'iGet'[\s\S]*?: 'Manual';/,
  `const currentMtnProvider: 'Portal-02' | 'iGet' | 'PowerGH' | 'PowerConnect' | 'Manual' = mtnMgmt
    ? mtnMgmt.portal02_api_enabled ? 'Portal-02'
      : mtnMgmt.iget_api_enabled ? 'iGet'
      : mtnMgmt.powergh_api_enabled ? 'PowerGH'
      : mtnMgmt.powerconnect_api_enabled ? 'PowerConnect'
      : 'Manual'
    : 'Manual';`
);

// Request toggle signature
apiPage = apiPage.replace(
  /const requestMtnToggle = \(target: [^,]+, turnOn: boolean\) => \{/,
  "const requestMtnToggle = (target: 'Portal-02' | 'iGet' | 'PowerGH' | 'PowerConnect', turnOn: boolean) => {"
);

// Confirm toggle call
apiPage = apiPage.replace(
  /const \{ data, error \} = await supabase\.rpc\('admin_switch_mtn_provider', \{[\s\S]*?\}\);/,
  `const { data, error } = await supabase.rpc('admin_switch_mtn_provider', {
        p_provider: pendingMtnChange.provider,
        p_bundle_type: mtnBundleType,
        p_powergh_tier: powerghTier,
        p_powerconnect_product: powerconnectProduct,
        p_expected_provider: currentMtnProvider,
      } as any);`
);

// Clean error message
apiPage = apiPage.replace(
  "description: error instanceof Error ? error.message : 'Please refresh and try again.'",
  "description: (error as any)?.message || 'Please refresh and try again.'"
);

// All 4 Cards layout
const all4Cards = `{/* MTN Multi-Provider Grid (4 APIs, 1 Active at a time) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Card 1 — MTN / iGet */}
            <div className="glass-card glow-border p-5 space-y-4" aria-label="MTN / iGet provider configuration">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-primary" />
                <h3 className="font-display font-semibold text-foreground text-lg">MTN / iGet</h3>
              </div>
              <div className="space-y-3">
                {renderToggleRow(
                  'API Delivery',
                  mtnMgmt?.iget_api_enabled
                    ? 'Orders delivered automatically via iGet. Switching this ON turns all other MTN APIs OFF.'
                    : 'OFF — new MTN orders are processed by another provider or manually.',
                  mtnMgmt?.iget_api_enabled === true,
                  v => requestMtnToggle('iGet', v),
                  !mtnMgmt || savingMtn,
                  'iGet API delivery'
                )}
              </div>
              <div>
                <Label>Base URL</Label>
                <Input value={igetBaseUrl} readOnly className="mt-1 font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="iget-bundle-type">Bundle Type (Auto-saves on change)</Label>
                <Select value={mtnBundleType} onValueChange={(val) => { setMtnBundleType(val); void updateMtnOption({ p_bundle_type: val }); }}>
                  <SelectTrigger id="iget-bundle-type" className="w-[200px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mtnup2u">mtnup2u (Default)</SelectItem>
                    <SelectItem value="mtn-justforu">mtn-justforu</SelectItem>
                    <SelectItem value="mtn-fibre">mtn-fibre</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Webhook URL</Label>
                <div className="flex gap-2 mt-1">
                  <Input value={igetWebhookUrl} readOnly className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="sm" onClick={() => copyToClipboard(igetWebhookUrl)}>
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            </div>

            {/* Card 2 — MTN / POWER GH TOP */}
            <div className="glass-card glow-border p-5 space-y-4" aria-label="MTN / POWER GH TOP provider configuration">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-primary" />
                <h3 className="font-display font-semibold text-foreground text-lg">MTN / POWER GH TOP</h3>
              </div>
              <div className="space-y-3">
                {renderToggleRow(
                  'API Delivery',
                  mtnMgmt?.powergh_api_enabled
                    ? 'Orders delivered automatically via POWER GH TOP API. Switching this ON turns all other MTN APIs OFF.'
                    : 'OFF — new MTN orders are processed by another provider or manually.',
                  mtnMgmt?.powergh_api_enabled === true,
                  v => requestMtnToggle('PowerGH', v),
                  !mtnMgmt || savingMtn,
                  'Power GH API delivery'
                )}
              </div>
              <div>
                <Label>Base URL</Label>
                <Input value="https://www.powergh.top/api/v1" readOnly className="mt-1 font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="powergh-tier">Service Tier (Auto-saves on change)</Label>
                <Select value={powerghTier} onValueChange={(val) => { setPowerghTier(val); void updateMtnOption({ p_powergh_tier: val }); }}>
                  <SelectTrigger id="powergh-tier" className="w-[200px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mtn1">mtn1</SelectItem>
                    <SelectItem value="mtn2">mtn2</SelectItem>
                    <SelectItem value="mtn3">mtn3</SelectItem>
                    <SelectItem value="mtn4">mtn4</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Webhook URL</Label>
                <div className="flex gap-2 mt-1">
                  <Input value={igetWebhookUrl} readOnly className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="sm" onClick={() => copyToClipboard(igetWebhookUrl)}>
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            </div>

            {/* Card 3 — MTN / PowerConnect */}
            <div className="glass-card glow-border p-5 space-y-4" aria-label="MTN / PowerConnect provider configuration">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-primary" />
                <h3 className="font-display font-semibold text-foreground text-lg">MTN / PowerConnect</h3>
              </div>
              <div className="space-y-3">
                {renderToggleRow(
                  'API Delivery',
                  mtnMgmt?.powerconnect_api_enabled
                    ? 'Orders delivered automatically via PowerConnect API. Switching this ON turns all other MTN APIs OFF.'
                    : 'OFF — new MTN orders are processed by another provider or manually.',
                  mtnMgmt?.powerconnect_api_enabled === true,
                  v => requestMtnToggle('PowerConnect', v),
                  !mtnMgmt || savingMtn,
                  'PowerConnect API delivery'
                )}
              </div>
              <div>
                <Label>Base URL</Label>
                <Input value="https://powerconnectgh.com" readOnly className="mt-1 font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="powerconnect-product">Product (Auto-saves on change)</Label>
                <Select value={powerconnectProduct} onValueChange={(val) => { setPowerconnectProduct(val); void updateMtnOption({ p_powerconnect_product: val }); }}>
                  <SelectTrigger id="powerconnect-product" className="w-[200px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mtn2">mtn2 (Standard / Default)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Card 4 — MTN / Portal-02 */}
            <div className="glass-card glow-border p-5 space-y-4" aria-label="MTN / Portal-02 provider configuration">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-primary" />
                <h3 className="font-display font-semibold text-foreground text-lg">MTN / Portal-02</h3>
              </div>
              <div className="space-y-3">
                {renderToggleRow(
                  'API Delivery',
                  mtnMgmt?.portal02_api_enabled
                    ? 'Orders delivered automatically via Portal-02. Switching this ON turns all other MTN APIs OFF.'
                    : 'OFF — new MTN orders are processed by another provider or manually.',
                  mtnMgmt?.portal02_api_enabled === true,
                  v => requestMtnToggle('Portal-02', v),
                  !mtnMgmt || savingMtn,
                  'Portal-02 API delivery'
                )}
              </div>
              <div>
                <Label>Base URL</Label>
                <Input value={configs.find(c => c.network === 'MTN')?.api_base_url || 'https://02portal.xyz/api'} readOnly className="mt-1 font-mono text-xs" />
              </div>
            </div>
          </div>`;

const mtnCardsStart = apiPage.indexOf('{/* Card 1 — MTN / iGet');
const mtnCardsEnd = apiPage.indexOf('</TabsContent>', mtnCardsStart);
if (mtnCardsStart !== -1 && mtnCardsEnd !== -1) {
  apiPage = apiPage.slice(0, mtnCardsStart) + all4Cards + '\n\n        ' + apiPage.slice(mtnCardsEnd);
}

fs.writeFileSync(apiPagePath, apiPage, 'utf8');
console.log('✓ 3. Updated AdminApiPage.tsx with 4 provider cards and auto-save');

// ==========================================
// 4. UPDATE AdminFulfillmentQueuePage.tsx
// ==========================================
const queuePath = path.resolve('src/pages/admin/AdminFulfillmentQueuePage.tsx');
let queue = fs.readFileSync(queuePath, 'utf8');

// Add Dialog imports if missing
if (!queue.includes('DialogHeader')) {
  queue = queue.replace(
    "import { ConfirmDialog } from '@/components/ConfirmDialog';",
    "import { ConfirmDialog } from '@/components/ConfirmDialog';\nimport { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';"
  );
}

// Add state for target order and provider choice
if (!queue.includes('sendTargetOrder')) {
  queue = queue.replace(
    "const [inspectOrderId, setInspectOrderId] = useState<string | null>(null);",
    "const [inspectOrderId, setInspectOrderId] = useState<string | null>(null);\n  const [sendTargetOrder, setSendTargetOrder] = useState<QueueOrder | null>(null);\n  const [chosenProvider, setChosenProvider] = useState<'PowerGH' | 'iGet' | 'PowerConnect' | 'Portal-02'>('PowerGH');\n  const [sendingChoice, setSendingChoice] = useState(false);"
  );
}

// Intercept sendToApi for MTN orders
const sendToApiAnchor = `  const sendToApi = async (id: string`;
if (queue.includes(sendToApiAnchor)) {
  const oldSend = queue.slice(queue.indexOf(sendToApiAnchor), queue.indexOf('const toggleSelect =', queue.indexOf(sendToApiAnchor)));
  const newSend = `  const executeSend = async (id: string, targetProvider?: string) => {
    const order = orders.find(o => o.id === id);
    toast({ title: 'Sending to API…', description: \`Submitting \${order?.short_id || 'order'} to \${targetProvider || 'provider'}\` });
    try {
      if (order && order.status !== 'pending' && order.status !== 'pending_confirmation') {
        await supabase.from('orders').update({ status: 'pending' }).eq('id', id);
      }
      const { data, error } = await supabase.functions.invoke('deliver-order', {
        body: { order_id: id, admin_send: true, target_provider: targetProvider }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.mode === 'manual') {
        toast({ title: 'Order stayed manual', description: data?.message || 'API disabled', variant: 'destructive' });
      } else if (data?.success === false) {
        toast({ title: 'Provider rejected', description: data?.error || 'API error', variant: 'destructive' });
      } else {
        toast({ title: 'Sent to API', description: \`Delivered via \${data?.provider || targetProvider || 'API'}\`, variant: 'success' });
      }
      loadOrders();
    } catch (err: any) {
      toast({ title: 'Send to API failed', description: err?.message, variant: 'destructive' });
    }
  };

  const sendToApi = async (id: string) => {
    const order = orders.find(o => o.id === id);
    if (order?.network === 'MTN') {
      setSendTargetOrder(order);
      return;
    }
    await executeSend(id);
  };\n\n  `;
  queue = queue.replace(oldSend, newSend);
}

// Add the Send to Provider Dialog markup before </AdminLayout>
if (!queue.includes('Send MTN Order to API')) {
  const dialogMarkup = `      {/* Dialog: Send MTN Order to Specific Provider */}
      <Dialog open={!!sendTargetOrder} onOpenChange={(open) => { if (!open) setSendTargetOrder(null); }}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Send MTN Order to API</DialogTitle>
            <DialogDescription>
              Choose which API provider should fulfill order <span className="font-semibold text-foreground">{sendTargetOrder?.short_id}</span> ({sendTargetOrder?.bundle_size} to {sendTargetOrder?.recipient_phone}):
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 py-3">
            {[
              { id: 'PowerGH', name: 'POWER GH TOP', desc: 'Automated delivery via Power GH Developer API' },
              { id: 'iGet', name: 'iGet API', desc: 'Direct bundle delivery via iGet' },
              { id: 'PowerConnect', name: 'PowerConnect', desc: 'Alternative MTN REST provider' },
              { id: 'Portal-02', name: 'Portal-02', desc: 'Official Portal-02 endpoint' },
            ].map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setChosenProvider(p.id as any)}
                className={\`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 \${
                  chosenProvider === p.id
                    ? 'border-primary bg-primary/10 ring-1 ring-primary'
                    : 'border-border bg-card/60 hover:bg-muted/50'
                }\`}
              >
                <div className={\`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center \${chosenProvider === p.id ? 'border-primary bg-primary' : 'border-muted-foreground'}\`}>
                  {chosenProvider === p.id && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-foreground">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{p.desc}</div>
                </div>
              </button>
            ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" disabled={sendingChoice} onClick={() => setSendTargetOrder(null)}>Cancel</Button>
            <Button
              disabled={sendingChoice}
              onClick={async () => {
                if (!sendTargetOrder) return;
                setSendingChoice(true);
                const orderId = sendTargetOrder.id;
                const prov = chosenProvider;
                setSendTargetOrder(null);
                await executeSend(orderId, prov);
                setSendingChoice(false);
              }}
            >
              {sendingChoice ? 'Submitting…' : \`Send to \${chosenProvider === 'PowerGH' ? 'POWER GH TOP' : chosenProvider}\`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>\n\n    </AdminLayout>`;

  queue = queue.replace('    </AdminLayout>', dialogMarkup);
}

fs.writeFileSync(queuePath, queue, 'utf8');
console.log('✓ 4. Updated AdminFulfillmentQueuePage.tsx with provider selector dialog');

console.log('\nAll 4 files updated successfully!');

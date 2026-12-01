const fs = require('fs');

// 1. Update mtn-provider-policy.ts
const policyPath = 'supabase/functions/_shared/mtn-provider-policy.ts';
let policy = fs.readFileSync(policyPath, 'utf8');
policy = policy.replace(
  "if (order.provider_name === 'Portal-02' || order.provider_name === 'iGet') return order.provider_name;",
  "if (order.provider_name === 'Portal-02' || order.provider_name === 'iGet' || order.provider_name === 'PowerGH') return order.provider_name;"
);
fs.writeFileSync(policyPath, policy, 'utf8');
console.log('✓ Updated mtn-provider-policy.ts');

// 2. Update order-webhook/index.ts
const webhookPath = 'supabase/functions/order-webhook/index.ts';
let webhook = fs.readFileSync(webhookPath, 'utf8');
webhook = webhook.replace(
  "const { event, orderId, localOrderId, reference, status, recipient, volume, timestamp, previousStatus } = payload;",
  "const { event, localOrderId, recipient, volume, timestamp, previousStatus } = payload;\n    const orderId = payload.orderId || payload.order_id;\n    const reference = payload.reference;\n    const status = payload.status;"
);
webhook = webhook.replace(
  'completed: "delivered",',
  'completed: "delivered",\n      fulfilled: "delivered",\n      paid: "processing",'
);
fs.writeFileSync(webhookPath, webhook, 'utf8');
console.log('✓ Updated order-webhook/index.ts');

// 3. Update deliver-order/index.ts
const deliverPath = 'supabase/functions/deliver-order/index.ts';
let deliver = fs.readFileSync(deliverPath, 'utf8');

// Update active provider check in admin repin
deliver = deliver.replace(
  "const active = mtnSettings?.portal02_api_enabled ? 'Portal-02' : mtnSettings?.iget_api_enabled ? 'iGet' : null;",
  "const active = mtnSettings?.portal02_api_enabled ? 'Portal-02' : mtnSettings?.iget_api_enabled ? 'iGet' : mtnSettings?.powergh_api_enabled ? 'PowerGH' : null;"
);
deliver = deliver.replace(
  "const bundleType = active === 'iGet' ? (mtnSettings?.iget_bundle_type || 'mtnup2u') : null;",
  "const bundleType = active === 'iGet' ? (mtnSettings?.iget_bundle_type || 'mtnup2u') : active === 'PowerGH' ? (mtnSettings?.powergh_service_tier || 'mtn1') : null;"
);
deliver = deliver.replace(
  "(order.provider_name === 'iGet' || order.provider_name === 'Portal-02')",
  "(order.provider_name === 'iGet' || order.provider_name === 'Portal-02' || order.provider_name === 'PowerGH')"
);

// Add PowerGH order dispatch block before Portal-02 block
const portalDispatchAnchor = "    } else {\n      // Portal-02 API — used for MTN";
const powerghDispatchBlock = `    } else if (providerName === "PowerGH") {
      console.log(JSON.stringify({ event: "powergh_order_placed", order_id, short_id: order.short_id, network: order.network, bundle_size: order.bundle_size, recipient_phone: order.recipient_phone, timestamp: new Date().toISOString() }));
      const powerghApiKey = Deno.env.get("POWERGH_API_KEY") || "";
      if (!powerghApiKey) {
        await supabase
          .from("orders")
          .update({ status: "failed", provider_response: { error: "POWERGH_API_KEY secret not configured" } })
          .eq("id", order_id);
        return new Response(JSON.stringify({ error: "Power GH API key not configured" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const serviceTier = order.provider_bundle_type || "mtn1";
      
      // Resolve package_id dynamically from Power GH packages endpoint
      let packageId: number | null = null;
      let packagePrice: number | null = null;
      try {
        const pkgRes = await fetch(\`https://www.powergh.top/api/v1/packages?service=\${encodeURIComponent(serviceTier)}\`, {
          headers: { Authorization: \`Bearer \${powerghApiKey}\` },
        });
        if (pkgRes.ok) {
          const pkgData = await pkgRes.json();
          if (pkgData?.success && Array.isArray(pkgData.packages)) {
            const cleanSize = (order.bundle_size || "").replace(/\\s+/g, "").toUpperCase();
            const gbMatch = order.bundle_size.match(/^(\\d+)\\s*gb$/i);
            const gbVal = gbMatch ? parseInt(gbMatch[1], 10) : null;

            const byName = pkgData.packages.find((p: any) => String(p.name || "").replace(/\\s+/g, "").toUpperCase() === cleanSize);
            if (byName?.package_id) {
              packageId = byName.package_id;
              packagePrice = byName.price;
            } else if (gbVal) {
              const byMb = pkgData.packages.find((p: any) => p.data_mb === gbVal * 1000 || p.data_mb === gbVal * 1024);
              if (byMb?.package_id) {
                packageId = byMb.package_id;
                packagePrice = byMb.price;
              }
            }
          }
        }
      } catch (err) {
        console.error("Error querying Power GH packages:", err);
      }

      if (!packageId) {
        await supabase
          .from("orders")
          .update({ status: "failed", provider_response: { error: \`Could not resolve Power GH package for \${order.bundle_size} on \${serviceTier}\` } })
          .eq("id", order_id);
        return new Response(JSON.stringify({ error: \`Package not found for \${order.bundle_size} on \${serviceTier}\` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const localPhone = order.recipient_phone.replace(/\\s+/g, "").replace(/^(\\+?233)/, "0");
      providerUrl = "https://www.powergh.top/api/v1/orders";
      providerHeaders = {
        "Content-Type": "application/json",
        "Authorization": \`Bearer \${powerghApiKey}\`,
      };
      providerBody = {
        service: serviceTier,
        package_id: packageId,
        phone: localPhone,
        reference: order.short_id,
      };
${portalDispatchAnchor}`;

deliver = deliver.replace(portalDispatchAnchor, powerghDispatchBlock);

// Add PowerGH response mapping
const responseMapAnchor = '      } else {\n        // Portal-02 (MTN): respect the provider\'s reported status';
const powerghResponseMap = `      } else if (providerName === "PowerGH") {
        const rawStatus = (providerData.status || "").toLowerCase();
        if (rawStatus === "fulfilled") {
          initialStatus = "delivered";
        } else if (rawStatus === "paid" || rawStatus === "processing") {
          initialStatus = "processing";
        } else if (rawStatus === "failed" || rawStatus === "refunded") {
          initialStatus = "failed";
        } else {
          initialStatus = "pending";
        }
        console.log(JSON.stringify({ event: "powergh_status_mapped", order_id, raw_status: providerData.status, mapped_to: initialStatus, timestamp: new Date().toISOString() }));
${responseMapAnchor}`;

deliver = deliver.replace(responseMapAnchor, powerghResponseMap);

// Add PowerGH provider order id and purchase cost assignment
const updateDataAnchor = "      if (providerName === \"iGet\" && providerData.data?.order) {\n        updateData.provider_order_id = providerData.data.order.id || \"\";\n        updateData.provider_reference = providerData.data.order.orderReference || \"\";\n      } else {";
const powerghUpdateData = `      if (providerName === "iGet" && providerData.data?.order) {
        updateData.provider_order_id = providerData.data.order.id || "";
        updateData.provider_reference = providerData.data.order.orderReference || "";
      } else if (providerName === "PowerGH") {
        updateData.provider_order_id = providerData.order_id || "";
        updateData.provider_reference = providerData.reference || order.short_id;
        if (typeof providerData.price === "number") {
          updateData.provider_purchase_cost = providerData.price;
        }
      } else {`;

deliver = deliver.replace(updateDataAnchor, powerghUpdateData);
fs.writeFileSync(deliverPath, deliver, 'utf8');
console.log('✓ Updated deliver-order/index.ts');

// 4. Update AdminApiPage.tsx
const adminApiPath = 'src/pages/admin/AdminApiPage.tsx';
let adminApi = fs.readFileSync(adminApiPath, 'utf8');

// Update MtnManagement interface
adminApi = adminApi.replace(
  '  iget_api_enabled: boolean;\n  delivery_mode: string;',
  '  iget_api_enabled: boolean;\n  powergh_api_enabled?: boolean;\n  powergh_service_tier?: string;\n  delivery_mode: string;'
);

// Update PendingMtnChange type
adminApi = adminApi.replace(
  "type PendingMtnChange = { provider: 'Portal-02' | 'iGet' | 'Manual'; label: string } | null;",
  "type PendingMtnChange = { provider: 'Portal-02' | 'iGet' | 'PowerGH' | 'Manual'; label: string } | null;"
);

// Add powerghTier state
adminApi = adminApi.replace(
  "const [pendingMtnChange, setPendingMtnChange] = useState<PendingMtnChange>(null);",
  "const [pendingMtnChange, setPendingMtnChange] = useState<PendingMtnChange>(null);\n  const [powerghTier, setPowerghTier] = useState('mtn1');"
);

// Sync powerghTier on loadMtnManagement
adminApi = adminApi.replace(
  "setMtnBundleType(state.iget_bundle_type || 'mtnup2u');",
  "setMtnBundleType(state.iget_bundle_type || 'mtnup2u');\n      setPowerghTier(state.powergh_service_tier || 'mtn1');"
);

// Update currentMtnProvider calculation
adminApi = adminApi.replace(
  "mtnMgmt.portal02_api_enabled ? 'Portal-02' : mtnMgmt.iget_api_enabled ? 'iGet' : 'Manual'",
  "mtnMgmt.portal02_api_enabled ? 'Portal-02' : mtnMgmt.iget_api_enabled ? 'iGet' : mtnMgmt.powergh_api_enabled ? 'PowerGH' : 'Manual'"
);

// Update requestMtnToggle signature
adminApi = adminApi.replace(
  "const requestMtnToggle = (target: 'Portal-02' | 'iGet', turnOn: boolean) => {",
  "const requestMtnToggle = (target: 'Portal-02' | 'iGet' | 'PowerGH', turnOn: boolean) => {"
);

// Pass p_powergh_tier in confirmMtnChange
adminApi = adminApi.replace(
  "p_bundle_type: mtnBundleType,\n        p_expected_provider: currentMtnProvider,",
  "p_bundle_type: mtnBundleType,\n        p_expected_provider: currentMtnProvider,\n        p_powergh_tier: powerghTier,"
);

// Add savePowerghTier helper function
const saveBundleAnchor = "  const saveMtnBundleType = async () => {";
const powerghSaveHelper = `  const savePowerghTier = async () => {
    if (!mtnMgmt || savingMtn) return;
    setSavingMtn(true);
    try {
      const { data, error } = await supabase.rpc('admin_switch_mtn_provider', {
        p_provider: currentMtnProvider,
        p_bundle_type: mtnBundleType,
        p_expected_provider: currentMtnProvider,
        p_powergh_tier: powerghTier,
      } as any);
      if (error) throw error;
      setMtnMgmt(data as unknown as MtnManagement);
      toast({ title: 'Power GH service tier saved', description: 'Applies to new Power GH orders.', variant: 'success' });
    } catch (error) {
      toast({ title: 'Not saved', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally { setSavingMtn(false); }
  };

  const saveMtnBundleType = async () => {`;
adminApi = adminApi.replace(saveBundleAnchor, powerghSaveHelper);

// Add Card 3: Power GH Top card into the UI
const mtnPortalCardEnd = `              </div>
            )}
          </div>
        </div>`;

const powerghCardMarkup = `              </div>
            )}

            {/* Card 3 — MTN / POWER GH TOP */}
            <div className="glass-card glow-border p-5 space-y-4" aria-label="MTN / POWER GH TOP provider configuration">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-primary" />
                <h3 className="font-display font-semibold text-foreground text-lg">MTN / POWER GH TOP</h3>
              </div>

              <div className="space-y-3">
                {renderToggleRow(
                  'API Delivery',
                  mtnMgmt?.powergh_api_enabled
                    ? 'Orders delivered automatically via POWER GH TOP API. Switching this ON turns Portal-02 and iGet OFF.'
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
                <p className="text-[11px] text-muted-foreground mt-1">Official Power GH Developer API endpoint.</p>
              </div>

              <div>
                <Label>API Key</Label>
                <div className="relative mt-1">
                  <Input type="password" value="••••••••••••••••••••" readOnly
                    className="font-mono text-xs pr-10" aria-label="Power GH API Key" />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Configured securely in backend secrets as <code className="bg-background px-1 py-0.5 rounded font-mono">POWERGH_API_KEY</code>.</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="powergh-service-tier">MTN Service Tier</Label>
                <Select value={powerghTier} onValueChange={setPowerghTier}>
                  <SelectTrigger id="powergh-service-tier" className="w-[200px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mtn1">mtn1</SelectItem>
                    <SelectItem value="mtn2">mtn2</SelectItem>
                    <SelectItem value="mtn3">mtn3</SelectItem>
                    <SelectItem value="mtn4">mtn4</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">Select which Power GH tier to use for MTN delivery. You can change this anytime based on price and supplier availability.</p>
              </div>

              <div>
                <Label>Webhook URL (for status callbacks)</Label>
                <div className="flex gap-2 mt-1">
                  <Input value={igetWebhookUrl} readOnly className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="sm" onClick={() => copyToClipboard(igetWebhookUrl)}>
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Paste this in your Power GH Dashboard &gt; Developer tab under Webhooks.</p>
              </div>

              <Button onClick={() => void savePowerghTier()} disabled={!mtnMgmt || savingMtn || powerghTier === mtnMgmt.powergh_service_tier} className="gap-2">
                {savingMtn && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Power GH Tier
              </Button>
            </div>
          </div>
        </div>`;

adminApi = adminApi.replace(mtnPortalCardEnd, powerghCardMarkup);
fs.writeFileSync(adminApiPath, adminApi, 'utf8');
console.log('✓ Updated AdminApiPage.tsx');

// 5. Update unit tests in mtn-provider-policy.test.ts
const testPath = 'src/test/mtn-provider-policy.test.ts';
let testCode = fs.readFileSync(testPath, 'utf8');
testCode = testCode.replace(
  "    expect(resolveMtnProvider({ provider_name: 'iGet', provider_routing_version: 1 })).toBe('iGet');\n  });",
  "    expect(resolveMtnProvider({ provider_name: 'iGet', provider_routing_version: 1 })).toBe('iGet');\n  });\n  it('uses the saved PowerGH provider, not a later selection', () => {\n    expect(resolveMtnProvider({ provider_name: 'PowerGH', provider_routing_version: 1 })).toBe('PowerGH');\n  });"
);
fs.writeFileSync(testPath, testCode, 'utf8');
console.log('✓ Updated mtn-provider-policy.test.ts');
console.log('\nAll files updated successfully!');

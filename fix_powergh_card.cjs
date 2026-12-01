const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('src/pages/admin/AdminApiPage.tsx');
let code = fs.readFileSync(targetPath, 'utf8');

// 1. Clean interface
code = code.replace(/powerconnect_api_enabled\?: boolean;\s*powerconnect_product\?: string;/, "powergh_api_enabled?: boolean;\n  powergh_service_tier?: string;");

// 2. Clean type
code = code.replace(/'PowerConnect'/g, "'PowerGH'");

// 3. Remove obsolete powerProduct and showPowerKey states if present
code = code.replace(/\s*const \[powerProduct, setPowerProduct\] = useState\([^)]*\);/, "");
code = code.replace(/\s*const \[showPowerKey, setShowPowerKey\] = useState\([^)]*\);/, "");

// 4. Ensure powerghTier state exists
if (!code.includes('const [powerghTier, setPowerghTier]')) {
  code = code.replace("const [pendingMtnChange, setPendingMtnChange] = useState<PendingMtnChange>(null);", "const [pendingMtnChange, setPendingMtnChange] = useState<PendingMtnChange>(null);\n  const [powerghTier, setPowerghTier] = useState('mtn1');");
}

// 5. Clean loadMtnManagement state sync
code = code.replace(/if \(raw\?\.powerconnect_product\)[^;]*;/, "if (raw?.powergh_service_tier) setPowerghTier(raw.powergh_service_tier);");

// 6. Clean currentMtnProvider calculation
code = code.replace(/mtnMgmt\.powerconnect_api_enabled\s*\?\s*'PowerConnect'/g, "mtnMgmt.powergh_api_enabled ? 'PowerGH'");

// 7. Clean confirmMtnChange parameters & surface real error messages
code = code.replace(/p_product:\s*powerProduct,/, "p_powergh_tier: powerghTier,");
code = code.replace("description: error instanceof Error ? error.message : 'Please refresh and try again.'", "description: (error as any)?.message || (error instanceof Error ? error.message : 'Please refresh and try again.')");

// 8. Update toggle descriptions
code = code.replace(/Portal-02 & PowerConnect/g, "Portal-02 & POWER GH TOP");
code = code.replace(/iGet & PowerConnect/g, "iGet & POWER GH TOP");

// 9. Replace Card 2 with POWER GH TOP Card
const powerGhCard = `{/* Card 2 — MTN / POWER GH TOP */}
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

              <Button onClick={() => void savePowerghTier()} disabled={!mtnMgmt || savingMtn || powerghTier === mtnMgmt?.powergh_service_tier} className="gap-2">
                {savingMtn && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Power GH Tier
              </Button>
            </div>`;

// Replace Card 2 block
const card2Start = code.indexOf('{/* Card 2');
const card3Start = code.indexOf('{/* Card 3');
if (card2Start !== -1 && card3Start !== -1) {
  code = code.slice(0, card2Start) + powerGhCard + '\n\n            ' + code.slice(card3Start);
  console.log('✓ Replaced Card 2 with POWER GH TOP');
} else {
  console.log('Card 2 markers not found by index, checking regex...');
  code = code.replace(/\{\/\*\s*Card 2[\s\S]*?Save PowerConnect Config\s*<\/Button>\s*<\/div>/, powerGhCard);
}

fs.writeFileSync(targetPath, code, 'utf8');
console.log('✓ AdminApiPage.tsx updated successfully!');

const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('src/pages/admin/AdminApiPage.tsx');
let code = fs.readFileSync(targetPath, 'utf8');

// 1. Update interface
code = code.replace(/powerconnect_api_enabled\?: boolean;\s*powerconnect_product\?: string;/, "powergh_api_enabled?: boolean;\n  powergh_service_tier?: string;");

// 2. Update PendingMtnChange type
code = code.replace("'PowerConnect'", "'PowerGH'");

// 3. Update state sync on load
code = code.replace("if (raw?.powerconnect_product) setPowerProduct(raw.powerconnect_product);", "if (raw?.powergh_service_tier) setPowerghTier(raw.powergh_service_tier);\n      if (raw?.iget_bundle_type) setMtnBundleType(raw.iget_bundle_type);");

// 4. Update current provider check
code = code.replace("mtnMgmt.powerconnect_api_enabled \n      ? 'PowerConnect' ", "mtnMgmt.powergh_api_enabled ? 'PowerGH' ");
code = code.replace("mtnMgmt.powerconnect_api_enabled \r\n      ? 'PowerConnect' ", "mtnMgmt.powergh_api_enabled ? 'PowerGH' ");
code = code.replace("mtnMgmt.powerconnect_api_enabled ? 'PowerConnect'", "mtnMgmt.powergh_api_enabled ? 'PowerGH'");

// 5. Update requestMtnToggle target type
code = code.replace("target: 'Portal-02' | 'iGet' | 'PowerConnect'", "target: 'Portal-02' | 'iGet' | 'PowerGH'");

// 6. Update confirmMtnChange parameters
code = code.replace(/p_product:\s*powerProduct,/, "p_powergh_tier: powerghTier,");

// 7. Update toggle helper descriptions
code = code.replace(/Portal-02 & PowerConnect/g, "Portal-02 & POWER GH TOP");
code = code.replace(/iGet & PowerConnect/g, "iGet & POWER GH TOP");

// 8. Replace Card 2 (old PowerConnect card) with POWER GH TOP
const newPowerGhCard = `{/* Card 2 — MTN / POWER GH TOP */}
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

// Replace Card 2 regex from {/* Card 2... */} to the start of Card 3
const card2Regex = /\{\/\*\s*Card 2[^*]*\*\/\s*<div[\s\S]*?Save PowerConnect Config\s*<\/Button>\s*<\/div>/;
if (card2Regex.test(code)) {
  code = code.replace(card2Regex, newPowerGhCard);
  console.log('✓ Successfully replaced PowerConnect card with POWER GH TOP card');
} else {
  console.log('Card 2 pattern did not match regex, attempting substring replacement...');
  const startIdx = code.indexOf('{/* Card 2');
  const endIdx = code.indexOf('{/* Card 3');
  if (startIdx !== -1 && endIdx !== -1) {
    code = code.slice(0, startIdx) + newPowerGhCard + '\n\n            ' + code.slice(endIdx);
    console.log('✓ Successfully replaced Card 2 via index slice');
  } else {
    console.log('Could not find Card 2 markers');
  }
}

fs.writeFileSync(targetPath, code, 'utf8');
console.log('Updated AdminApiPage.tsx successfully!');

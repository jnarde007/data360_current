const fs = require('fs');
const path = require('path');

const targetFile = path.join(__dirname, 'src', 'pages', 'admin', 'AdminFulfillmentQueuePage.tsx');

if (!fs.existsSync(targetFile)) {
  console.error('Target file not found at:', targetFile);
  process.exit(1);
}

// Normalize CRLF line endings for consistent matching on Windows
let code = fs.readFileSync(targetFile, 'utf8').replace(/\r\n/g, '\n');

// 1. Add grace_period_ends_at to QueueOrder interface
code = code.replace(
  '  affiliate_code: string;\n  payment_method: string;\n}',
  '  affiliate_code: string;\n  payment_method: string;\n  grace_period_ends_at: string | null;\n}'
);

// 2. Select grace_period_ends_at in query
code = code.replace(
  'affiliate_code, payment_method, customers(full_name)',
  'affiliate_code, payment_method, grace_period_ends_at, customers(full_name)'
);

// 3. Map grace_period_ends_at in loadOrders
code = code.replace(
  "payment_method: o.payment_method || 'wallet',",
  "payment_method: o.payment_method || 'wallet',\n        grace_period_ends_at: o.grace_period_ends_at || null,"
);

// 4. Do not include orders in grace period in bulk manual selection
code = code.replace(
  "const manualOnPage = paginated.filter(o => o.delivery_mode === 'manual');",
  "const manualOnPage = paginated.filter(o => o.delivery_mode === 'manual' && o.status !== 'pending_confirmation');"
);

// 5. Hide checkbox during grace period on mobile card
code = code.replace(
  "{o.delivery_mode === 'manual' && (",
  "{o.delivery_mode === 'manual' && o.status !== 'pending_confirmation' && ("
);

// 6. Hide checkbox during grace period on desktop row
code = code.replace(
  "{o.delivery_mode === 'manual' ? (",
  "{o.delivery_mode === 'manual' && o.status !== 'pending_confirmation' ? ("
);

// 7. Replace Mode badge with 'In Grace Period' indicator when in pending_confirmation
const replacementBadge = `{o.status === 'pending_confirmation' ? (
                            <Badge variant="outline" className="text-[9px] gap-1 px-1.5 py-0.5 font-semibold text-blue-600 bg-blue-50 border-blue-200 dark:text-blue-400 dark:bg-blue-950/40 dark:border-blue-800">
                              <Clock className="w-2.5 h-2.5 animate-spin" style={{ animationDuration: '3s' }} /> In Grace Period
                            </Badge>
                          ) : (
                            <FulfillmentModeBadge mode={o.delivery_mode} />
                          )}`;

code = code.split('<FulfillmentModeBadge mode={o.delivery_mode} />').join(replacementBadge);

fs.writeFileSync(targetFile, code, 'utf8');
console.log('Successfully updated AdminFulfillmentQueuePage.tsx!');

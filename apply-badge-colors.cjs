const fs = require('fs');

// 1. Update Pending in StatusBadge.tsx to the vibrant electric blue (#0072F5)
const sbPath = 'src/components/StatusBadge.tsx';
if (fs.existsSync(sbPath)) {
  let sb = fs.readFileSync(sbPath, 'utf8');

  sb = sb.replace(
    /pending:\s*\{\s*bg:\s*'[^']+',\s*text:\s*'[^']+',\s*border:\s*'[^']+',\s*label:\s*'Pending',\s*icon:\s*'pending'\s*\}/,
    "pending:                      { bg: '#0072F5', text: '#FFFFFF', border: '#0072F5', label: 'Pending', icon: 'pending' }"
  );
  sb = sb.replace(
    /pending_confirmation:\s*\{\s*bg:\s*'[^']+',\s*text:\s*'[^']+',\s*border:\s*'[^']+',\s*label:\s*'Awaiting Processing',\s*icon:\s*'pending'\s*\}/,
    "pending_confirmation:         { bg: '#0072F5', text: '#FFFFFF', border: '#0072F5', label: 'Awaiting Processing', icon: 'pending' }"
  );
  sb = sb.replace(
    /pending_manual:\s*\{\s*bg:\s*'[^']+',\s*text:\s*'[^']+',\s*border:\s*'[^']+',\s*label:\s*'Pending',\s*icon:\s*'pending'\s*\}/,
    "pending_manual:               { bg: '#0072F5', text: '#FFFFFF', border: '#0072F5', label: 'Pending', icon: 'pending' }"
  );

  fs.writeFileSync(sbPath, sb, 'utf8');
  console.log('✅ 1. StatusBadge.tsx updated: Pending badges set to vibrant electric blue (#0072F5)!');
} else {
  console.error('❌ StatusBadge.tsx not found!');
}

// 2. Update Customer BuyerTypeBadge in AdminBadges.tsx to Deep Charcoal (#1E293B)
const abPath = 'src/components/admin/AdminBadges.tsx';
if (fs.existsSync(abPath)) {
  let ab = fs.readFileSync(abPath, 'utf8');

  // Replace Customer pill styling with the new charcoal palette
  ab = ab.replace(
    /<Badge variant="outline" className="text-\[9px\] gap-0\.5 px-1\.5 py-0\.5 font-semibold" style=\{\{ background: '[^']+', color: '[^']+', borderColor: '[^']+' \}\}>\s*<User className="w-2\.5 h-2\.5" \/> Customer\s*<\/Badge>/,
    `<Badge variant="outline" className="text-[9px] gap-0.5 px-1.5 py-0.5 font-semibold" style={{ background: '#1E293B', color: '#F8FAFC', borderColor: '#334155' }}>
          <User className="w-2.5 h-2.5" /> Customer
        </Badge>`
  );

  fs.writeFileSync(abPath, ab, 'utf8');
  console.log('✅ 2. AdminBadges.tsx updated: Customer pill set to Deep Charcoal (#1E293B)!');
} else {
  console.error('❌ AdminBadges.tsx not found!');
}

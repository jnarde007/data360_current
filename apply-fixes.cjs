const fs = require('fs');

// ── 1. Fix AdminSupportPage.tsx ──
const adminPath = 'src/pages/admin/AdminSupportPage.tsx';
if (fs.existsSync(adminPath)) {
  let admin = fs.readFileSync(adminPath, 'utf8');

  // Insert handleBackToList if missing
  if (!admin.includes('const handleBackToList =')) {
    admin = admin.replace(
      /const \[activeTicketId,\s*setActiveTicketId\]\s*=\s*useState<[^>]*>\(null\);/,
      `const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  const handleBackToList = useCallback(() => {
    setActiveTicketId(null);
    setSearchParams({});
  }, [setSearchParams]);`
    );
  }

  // Clean up timestamp styling in admin bubbles
  admin = admin.replace(
    /isAdmin \? '!bg-\[#4E89E8\] !text-white[^']*' : '!bg-\[#E8F0FA\] !text-slate-900[^']*'/,
    "isAdmin ? 'text-white/80' : 'text-slate-500'"
  );
  admin = admin.replace(/text-sky-300/g, 'text-blue-100');

  fs.writeFileSync(adminPath, admin, 'utf8');
  console.log('✅ AdminSupportPage.tsx updated (handleBackToList added & timestamps cleaned)');
} else {
  console.error('❌ AdminSupportPage.tsx not found!');
}

// ── 2. Fix SupportPage.tsx ──
const custPath = 'src/pages/SupportPage.tsx';
if (fs.existsSync(custPath)) {
  let cust = fs.readFileSync(custPath, 'utf8');

  // Update customer timestamp text color and contrast
  cust = cust.replace(
    /<div className="flex items-center justify-end gap-1 mt-1 text-\[10px\] text-slate-400\/80">/g,
    `<div className={\`flex items-center justify-end gap-1 mt-0.5 text-[10.5px] select-none \${isCustomer ? 'text-white/80 font-medium' : 'text-slate-500 font-medium'}\`}>`
  );

  // Polish customer checkmark colors
  cust = cust.replace(/<CheckCheck className="w-3\.5 h-3\.5 text-sky-400" \/>/g, '<CheckCheck className="w-3.5 h-3.5 text-blue-100" />');
  cust = cust.replace(/<Check className="w-3\.5 h-3\.5" \/>/g, '<Check className="w-3.5 h-3.5 text-white/70" />');

  fs.writeFileSync(custPath, cust, 'utf8');
  console.log('✅ SupportPage.tsx updated (crisp white outgoing timestamps & soft cyan checkmarks)');
} else {
  console.error('❌ SupportPage.tsx not found!');
}

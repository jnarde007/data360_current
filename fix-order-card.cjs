const fs = require('fs');

const adminPath = 'src/pages/admin/AdminSupportPage.tsx';
if (fs.existsSync(adminPath)) {
  let admin = fs.readFileSync(adminPath, 'utf8');

  // 1. Replace the washed-out order card with clean white card & status pill
  const oldCardRegex = /\{orderCardData && \([\s\S]*?<\/div>\s*\)\}/;
  const newCard = `{orderCardData && (
                                <div className="mb-2 p-2.5 rounded-xl bg-white border border-blue-200/80 text-slate-900 text-xs shadow-2xs">
                                  <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-blue-100">
                                    <div className="flex items-center gap-1.5 font-bold text-blue-700">
                                      <Package className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                      <span>Order: {orderCardData.shortId}</span>
                                    </div>
                                    <span className={\`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase \${
                                      orderCardData.status?.toLowerCase() === "delivered"
                                        ? "bg-emerald-100 text-emerald-800"
                                        : orderCardData.status?.toLowerCase() === "rejected" || orderCardData.status?.toLowerCase() === "failed"
                                        ? "bg-rose-100 text-rose-800"
                                        : "bg-blue-100 text-blue-800"
                                    }\`}>
                                      {orderCardData.status || "REPORTED"}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px]">
                                    {orderCardData.network && (
                                      <div>
                                        <span className="font-bold text-blue-700">Network: </span>
                                        <span className="text-slate-700 font-medium">{orderCardData.network}</span>
                                      </div>
                                    )}
                                    {orderCardData.volume && (
                                      <div>
                                        <span className="font-bold text-blue-700">Bundle: </span>
                                        <span className="text-slate-700 font-medium">{orderCardData.volume}</span>
                                      </div>
                                    )}
                                    {orderCardData.phone && (
                                      <div className="col-span-2">
                                        <span className="font-bold text-blue-700">Recipient: </span>
                                        <span className="text-slate-700 font-medium font-mono">{orderCardData.phone}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}`;

  admin = admin.replace(oldCardRegex, newCard);

  // 2. Upgrade message bubble text size to 15px
  admin = admin.replace("text-xs sm:text-[13px] leading-relaxed break-words", "text-[15px] leading-[1.45] break-words");

  // 3. Ensure clean timestamp styling for both outgoing and incoming
  admin = admin.replace(
    /isAdmin \? '!bg-\[#4E89E8\] !text-white[^']*' : '!bg-\[#E8F0FA\] !text-slate-900[^']*'/,
    "isAdmin ? 'text-white/80 font-medium' : 'text-slate-500 font-medium'"
  );

  fs.writeFileSync(adminPath, admin, 'utf8');
  console.log('✅ AdminSupportPage.tsx order card and text size polished!');
} else {
  console.error('❌ AdminSupportPage.tsx not found!');
}

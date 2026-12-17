import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/StatusBadge';
import { formatPhoneSpaced, getNetworkAccent } from '@/lib/network-colors';
import { CheckCircle2, Copy, Share2, RotateCcw, Check, LifeBuoy } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { useNavigate } from 'react-router-dom';

export interface ReceiptOrder {
  id?: string;
  short_id: string;
  network: string;
  bundle_size: string;
  recipient_phone: string;
  total_amount: number | string;
  status: string;
  created_at: string;
  payment_method?: string | null;
  payment_reference?: string | null;
}

interface OrderReceiptModalProps {
  order: ReceiptOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReportIssue?: (order: ReceiptOrder) => void;
}

export function OrderReceiptModal({ order, open, onOpenChange, onReportIssue }: OrderReceiptModalProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  if (!order) return null;

  const accent = getNetworkAccent(order.network);
  const formattedDate = new Date(order.created_at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const formattedTime = new Date(order.created_at).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const formattedAmount = `GH₵${Number(order.total_amount).toFixed(2)}`;

  const buildSummaryText = () => {
    return [
      `*DATA360 ORDER RECEIPT*`,
      `----------------------------`,
      `📦 Package: ${order.network} ${order.bundle_size}`,
      `📱 Recipient: ${formatPhoneSpaced(order.recipient_phone)}`,
      `💰 Amount: ${formattedAmount}`,
      `🔖 Order ID: ${order.short_id}`,
      `📅 Date: ${formattedDate} at ${formattedTime}`,
      `✅ Status: ${order.status.replace(/_/g, ' ').toUpperCase()}`,
      `----------------------------`,
      `Verified via DATA360 • https://buy-data360.com`,
    ].join('\n');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildSummaryText());
      setCopied(true);
      toast({
        title: 'Receipt copied',
        description: 'Formatted receipt copied to your clipboard.',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: 'Unable to copy',
        description: 'Please copy the text manually.',
        variant: 'destructive',
      });
    }
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(buildSummaryText());
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const handleBuyAgain = () => {
    onOpenChange(false);
    navigate(`/buy-data?network=${encodeURIComponent(order.network)}&size=${encodeURIComponent(order.bundle_size)}&phone=${encodeURIComponent(order.recipient_phone)}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px] p-0 overflow-hidden border-border/40 shadow-2xl rounded-3xl">
        <div className={accent.topBar} />

        {/* Header */}
        <div className={`px-6 pt-5 pb-4 ${accent.headerGlow}`}>
          <DialogHeader className="space-y-1">
            <div className="flex items-center justify-between pr-8">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                <CheckCircle2 className="w-3 h-3" />
                <span>Verified Transaction</span>
              </div>
              <span className="font-mono text-xs font-semibold text-muted-foreground">
                {order.short_id}
              </span>
            </div>
            <DialogTitle className="text-lg font-display font-bold text-foreground tracking-tight pt-1">
              Payment & Delivery Receipt
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Issued by DATA360 on {formattedDate} • {formattedTime}
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Receipt Body */}
        <div className="px-6 py-4 space-y-4">
          <div className={`rounded-2xl p-4 border ${accent.summaryBox} space-y-3`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase font-semibold text-muted-foreground tracking-wider">Package</p>
                <p className="text-base font-bold text-foreground mt-0.5">
                  {order.network} • {order.bundle_size}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase font-semibold text-muted-foreground tracking-wider">Amount</p>
                <p className={`text-lg font-display font-extrabold ${accent.totalText} tabular-nums mt-0.5`}>
                  {formattedAmount}
                </p>
              </div>
            </div>

            <div className="h-px bg-border/40" />

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-muted-foreground block">Recipient</span>
                <span className="font-mono font-bold text-foreground text-sm tracking-wide">
                  {formatPhoneSpaced(order.recipient_phone)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground block">Status</span>
                <div className="mt-1 inline-block">
                  <StatusBadge status={order.status} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <span className="text-muted-foreground block">Payment Method</span>
                <span className="font-medium text-foreground capitalize">
                  {order.payment_method?.includes('paystack') ? 'Paystack (Card/MoMo)' : 'DATA360 Wallet'}
                </span>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground block">Date & Time</span>
                <span className="font-medium text-foreground">
                  {formattedDate}, {formattedTime}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <Button
              className="w-full h-11 gap-2 font-semibold !bg-none !bg-emerald-600 hover:!bg-emerald-700 text-white shadow-md shadow-emerald-600/20 transition-all"
              onClick={handleShareWhatsApp}
            >
              <Share2 className="w-4 h-4" />
              Share on WhatsApp
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="h-10 text-xs font-semibold gap-1.5 border-border/60 hover:bg-muted/80"
                onClick={handleCopySummary}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Text'}
              </Button>

              <Button
                variant="outline"
                className="h-10 text-xs font-semibold gap-1.5 border-border/60 hover:bg-muted/80 text-primary"
                onClick={handleBuyAgain}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Buy Again
              </Button>
            </div>

            {onReportIssue && (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onReportIssue(order);
                }}
                className="w-full text-center text-xs text-muted-foreground hover:text-foreground hover:underline py-1 flex items-center justify-center gap-1 transition-colors"
              >
                <LifeBuoy className="w-3 h-3" />
                Having an issue with this order? Report here
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
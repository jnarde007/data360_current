import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Loader2, Zap, CheckCircle2 } from 'lucide-react';

export interface TargetOrder {
  id: string;
  short_id: string;
  network: string;
  bundle_size?: string | null;
  recipient_phone: string;
  delivery_mode?: string;
  provider_name?: string | null;
}

interface SendToApiDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orders: TargetOrder[];
  onConfirm: (provider: string, bundleType?: string) => Promise<void>;
  loading?: boolean;
}

const MTN_OPTIONS = [
  { id: 'PowerTop', label: 'POWER GH TOP', badge: 'Tier 1 (mtn1)', defaultBundle: 'mtn1', desc: 'Cheapest 1GB–8GB wholesale rate (UP2U line)' },
  { id: 'PowerTop-2', label: 'POWER GH TOP', badge: 'Tier 2 (mtn2)', defaultBundle: 'mtn2', desc: 'Direct agent line — works for unverified numbers' },
  { id: 'PowerTop-3', label: 'POWER GH TOP', badge: 'Tier 3 (mtn3)', defaultBundle: 'mtn3', desc: 'Alternative direct route — bypasses UP2U restrictions' },
  { id: 'iGet', label: 'iGet', badge: 'UP2U (mtnup2u)', defaultBundle: 'mtnup2u', desc: 'Cheapest 10GB+ wholesale rate (Requires verified beneficiary)' },
];

const OTHER_NETWORKS: Record<string, { provider: string; label: string; badge: string; defaultBundle: string; desc: string }> = {
  Telecel: {
    provider: 'iGet',
    label: 'iGet',
    badge: 'Telecel-5959',
    defaultBundle: 'Telecel-5959',
    desc: 'Direct automated dispatch to iGet Telecel API',
  },
  AirtelTigo: {
    provider: 'iGet',
    label: 'iGet',
    badge: 'AT-ishare',
    defaultBundle: 'AT-ishare',
    desc: 'Direct automated dispatch to iGet AirtelTigo API',
  },
};

export const SendToApiDialog: React.FC<SendToApiDialogProps> = ({
  open,
  onOpenChange,
  orders,
  onConfirm,
  loading = false,
}) => {
  const isBulk = orders.length > 1;
  const singleOrder = orders[0];
  const network = singleOrder?.network || 'MTN';
  const isMtn = network === 'MTN';

  const [selectedMtnOption, setSelectedMtnOption] = useState<string>('PowerTop');

  useEffect(() => {
    if (open) {
      setSelectedMtnOption('PowerTop');
    }
  }, [open, singleOrder]);

  const handleConfirm = async () => {
    if (isMtn) {
      const opt = MTN_OPTIONS.find(o => o.id === selectedMtnOption) || MTN_OPTIONS[0];
      const provider = opt.id.startsWith('PowerTop') ? 'PowerTop' : opt.id;
      await onConfirm(provider, opt.defaultBundle);
    } else {
      const dedicated = OTHER_NETWORKS[network] || OTHER_NETWORKS.Telecel;
      await onConfirm(dedicated.provider, dedicated.defaultBundle);
    }
  };

  const dedicatedOther = OTHER_NETWORKS[network];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-lg">
                {isBulk ? `Send ${orders.length} orders to API` : `Send ${singleOrder?.short_id || 'Order'} to API`}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {isBulk
                  ? `Dispatching ${orders.length} ${network} orders directly to wholesale supplier.`
                  : `Recipient: ${singleOrder?.recipient_phone} • ${network} ${singleOrder?.bundle_size || ''}`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="py-2 space-y-4">
          {isMtn ? (
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Select MTN Service Tier
              </Label>
              <RadioGroup
                value={selectedMtnOption}
                onValueChange={setSelectedMtnOption}
                className="space-y-2"
              >
                {MTN_OPTIONS.map(opt => (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                      selectedMtnOption === opt.id
                        ? 'border-primary bg-primary/5 shadow-sm'
                        : 'border-border/60 hover:bg-muted/40'
                    }`}
                  >
                    <RadioGroupItem value={opt.id} className="mt-1" />
                    <div className="flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{opt.label}</span>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono">
                          {opt.badge}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{opt.desc}</p>
                    </div>
                  </label>
                ))}
              </RadioGroup>
            </div>
          ) : (
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Target Supplier
              </Label>
              <div className="flex items-start gap-3 p-3.5 rounded-lg border border-primary/40 bg-primary/5">
                <CheckCircle2 className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{dedicatedOther?.label || 'iGet'}</span>
                    <Badge variant="secondary" className="text-[10px] font-mono">
                      {dedicatedOther?.badge || 'Dedicated Route'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {dedicatedOther?.desc || 'Automatically dispatches straight to supplier API.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className="gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Zap className="w-4 h-4" />
                {isMtn
                  ? `Send to ${selectedMtnOption.startsWith('PowerTop') ? 'POWER GH TOP' : 'iGet'}`
                  : `Send to ${dedicatedOther?.label || 'iGet'}`}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
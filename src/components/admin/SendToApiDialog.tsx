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
import { Loader2, Zap } from 'lucide-react';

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

interface ProviderOption {
  id: string;
  provider: string;
  label: string;
  badge: string;
  defaultBundle: string;
  desc: string;
}

const MTN_OPTIONS: ProviderOption[] = [
  {
    id: 'powertop_mtn1',
    provider: 'PowerTop',
    label: 'POWER GH TOP',
    badge: 'Tier 1 (mtn1)',
    defaultBundle: 'mtn1',
    desc: 'Automated dispatch via powergh.top (MTN Tier 1)',
  },
  {
    id: 'powertop_mtn2',
    provider: 'PowerTop',
    label: 'POWER GH TOP',
    badge: 'Tier 2 (mtn2)',
    defaultBundle: 'mtn2',
    desc: 'Automated dispatch via powergh.top (MTN Tier 2)',
  },
  {
    id: 'powertop_mtn3',
    provider: 'PowerTop',
    label: 'POWER GH TOP',
    badge: 'Tier 3 (mtn3)',
    defaultBundle: 'mtn3',
    desc: 'Automated dispatch via powergh.top (MTN Tier 3)',
  },
  {
    id: 'iget_mtnup2u',
    provider: 'iGet',
    label: 'iGet',
    badge: 'UP2U (mtnup2u)',
    defaultBundle: 'mtnup2u',
    desc: 'iGet UP2U automated API',
  },
];

const OTHER_OPTIONS: Record<string, ProviderOption[]> = {
  Telecel: [
    {
      id: 'iget_telecel',
      provider: 'iGet',
      label: 'iGet',
      badge: 'Telecel Data',
      defaultBundle: 'Telecel-5959',
      desc: 'Telecel bundle via iGet automated API',
    },
  ],
  AirtelTigo: [
    {
      id: 'iget_at',
      provider: 'iGet',
      label: 'iGet',
      badge: 'AirtelTigo Data',
      defaultBundle: 'AT-ishare',
      desc: 'AirtelTigo bundle via iGet automated API',
    },
  ],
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

  const options = network === 'MTN'
    ? MTN_OPTIONS
    : OTHER_OPTIONS[network] || [MTN_OPTIONS[0]];

  const [selectedOptionId, setSelectedOptionId] = useState<string>(options[0]?.id || 'powertop_mtn1');

  useEffect(() => {
    if (open) {
      setSelectedOptionId(options[0]?.id || 'powertop_mtn1');
    }
  }, [open, network]);

  const currentOption = options.find(o => o.id === selectedOptionId) || options[0];

  const handleConfirm = async () => {
    if (!currentOption) return;
    await onConfirm(currentOption.provider, currentOption.defaultBundle);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" />
            {isBulk ? `Send ${orders.length} orders to API` : `Send ${singleOrder?.short_id || 'Order'} to API`}
          </DialogTitle>
          <DialogDescription>
            Select the provider and service tier to dispatch this order through.
          </DialogDescription>
        </DialogHeader>

        {!isBulk && singleOrder && (
          <div className="bg-muted/40 rounded-lg p-3 text-xs space-y-1.5 border border-border/50">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order:</span>
              <span className="font-mono font-medium">{singleOrder.short_id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Recipient:</span>
              <span className="font-mono font-medium">{singleOrder.recipient_phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Network & Package:</span>
              <span className="font-medium">{singleOrder.network} {singleOrder.bundle_size || ''}</span>
            </div>
          </div>
        )}

        <div className="space-y-3 py-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Select Service Tier
          </Label>

          <RadioGroup value={selectedOptionId} onValueChange={setSelectedOptionId} className="space-y-2">
            {options.map((opt) => {
              const isSelected = selectedOptionId === opt.id;
              return (
                <label
                  key={opt.id}
                  htmlFor={opt.id}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border/60 hover:bg-muted/30'
                  }`}
                >
                  <RadioGroupItem value={opt.id} id={opt.id} className="mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-foreground">{opt.label}</span>
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-mono">
                        {opt.badge}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{opt.desc}</p>
                  </div>
                </label>
              );
            })}
          </RadioGroup>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={loading} className="gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            Send via {currentOption.badge}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

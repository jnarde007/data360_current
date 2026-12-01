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

const MTN_OPTIONS = [
  { id: 'POWER GH TOP', label: 'POWER GH TOP', badge: 'Tier 1 (mtn1)', defaultBundle: 'mtn1', desc: 'Automated dispatch via powergh.top' },
  { id: 'PowerConnect', label: 'PowerConnect', badge: 'MTN Data (mtn2)', defaultBundle: 'mtn2', desc: 'Direct automated dispatch via powerconnectgh.com' },
  { id: 'iGet', label: 'iGet', badge: 'UP2U (mtnup2u)', defaultBundle: 'mtnup2u', desc: 'iGet UP2U automated API' },
  { id: 'Portal-02', label: 'Portal-02', badge: 'Direct API', defaultBundle: '', desc: 'Direct Portal-02 gateway' },
];

const OTHER_OPTIONS: Record<string, Array<{ id: string; label: string; badge: string; defaultBundle: string; desc: string }>> = {
  Telecel: [
    { id: 'iGet', label: 'iGet', badge: 'Telecel Data', defaultBundle: 'telecel', desc: 'Telecel bundle via iGet API' },
    { id: 'Portal-02', label: 'Portal-02', badge: 'Direct API', defaultBundle: '', desc: 'Direct Portal-02 gateway' },
  ],
  AirtelTigo: [
    { id: 'iGet', label: 'iGet', badge: 'AirtelTigo Data', defaultBundle: 'at', desc: 'AirtelTigo bundle via iGet API' },
    { id: 'Portal-02', label: 'Portal-02', badge: 'Direct API', defaultBundle: '', desc: 'Direct Portal-02 gateway' },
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
    : OTHER_OPTIONS[network] || [{ id: 'Portal-02', label: 'Portal-02', badge: 'Default', defaultBundle: '', desc: 'Standard API' }];

  const [selectedProvider, setSelectedProvider] = useState<string>(options[0]?.id || 'POWER GH TOP');

  useEffect(() => {
    if (open) {
      const match = options.find(o => o.id === singleOrder?.provider_name);
      setSelectedProvider(match ? match.id : options[0]?.id || 'POWER GH TOP');
    }
  }, [open, singleOrder]);

  const handleConfirm = async () => {
    const opt = options.find(o => o.id === selectedProvider);
    await onConfirm(selectedProvider, opt?.defaultBundle);
  };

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
                {isBulk ? `Dispatch ${orders.length} Orders to API` : `Send ${singleOrder?.short_id || 'Order'} to API`}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Select the provider to dispatch {isBulk ? 'these orders' : 'this order'} through.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {!isBulk && singleOrder && (
          <div className="bg-muted/50 rounded-lg p-3 text-xs space-y-1 border border-border/50">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order:</span>
              <span className="font-semibold text-foreground">{singleOrder.short_id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Recipient:</span>
              <span className="font-mono font-medium text-foreground">{singleOrder.recipient_phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Network & Package:</span>
              <span className="font-medium text-foreground">{singleOrder.network} {singleOrder.bundle_size || ''}</span>
            </div>
            {singleOrder.provider_name && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Previous Provider:</span>
                <Badge variant="outline" className="text-[10px] py-0">{singleOrder.provider_name}</Badge>
              </div>
            )}
          </div>
        )}

        {isBulk && (
          <div className="bg-muted/50 rounded-lg p-3 text-xs border border-border/50 flex justify-between items-center">
            <span className="text-muted-foreground">Total selected:</span>
            <span className="font-semibold text-primary">{orders.length} orders ({network})</span>
          </div>
        )}

        <div className="space-y-3 py-2">
          <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Select Target Provider
          </Label>
          <RadioGroup value={selectedProvider} onValueChange={setSelectedProvider} className="gap-2">
            {options.map((opt) => {
              const isSelected = selectedProvider === opt.id;
              return (
                <label
                  key={opt.id}
                  htmlFor={`provider-${opt.id}`}
                  className={`flex items-start justify-between p-3 rounded-lg border cursor-pointer transition-all ${
                    isSelected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border/70 hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <RadioGroupItem value={opt.id} id={`provider-${opt.id}`} className="mt-0.5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{opt.label}</span>
                        {opt.badge && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 font-normal">
                            {opt.badge}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{opt.desc}</p>
                    </div>
                  </div>
                </label>
              );
            })}
          </RadioGroup>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleConfirm} disabled={loading} className="gap-1.5 font-medium">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            {loading ? 'Submitting…' : `Send to ${selectedProvider}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
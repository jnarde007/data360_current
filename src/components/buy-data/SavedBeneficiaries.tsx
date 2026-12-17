import React, { useState, useEffect } from 'react';
import { formatPhoneSpaced } from '@/lib/network-colors';
import { Bookmark, X, Plus } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

export interface Beneficiary {
  phone: string;
  label?: string;
  lastUsed?: number;
}

interface SavedBeneficiariesProps {
  currentPhone: string;
  onSelectPhone: (phone: string) => void;
  userId?: string;
}

export function SavedBeneficiaries({ currentPhone, onSelectPhone, userId }: SavedBeneficiariesProps) {
  const { toast } = useToast();
  const storageKey = `data360_beneficiaries_${userId || 'guest'}`;
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [savingLabel, setSavingLabel] = useState(false);
  const [labelInput, setLabelInput] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setBeneficiaries(parsed.slice(0, 10));
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, [storageKey]);

  const cleanCurrent = (currentPhone || '').replace(/\D/g, '');
  const isValid10Digit = cleanCurrent.length === 10;
  const isAlreadySaved = beneficiaries.some(b => b.phone === cleanCurrent);

  const saveCurrent = (label?: string) => {
    if (!isValid10Digit) return;
    const next: Beneficiary[] = [
      { phone: cleanCurrent, label: (label || '').trim() || undefined, lastUsed: Date.now() },
      ...beneficiaries.filter(b => b.phone !== cleanCurrent),
    ].slice(0, 10);

    setBeneficiaries(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
    setSavingLabel(false);
    setLabelInput('');
    toast({
      title: 'Number saved',
      description: `${formatPhoneSpaced(cleanCurrent)} added to your saved numbers.`,
    });
  };

  const removeBeneficiary = (e: React.MouseEvent, phoneToRemove: string) => {
    e.stopPropagation();
    const next = beneficiaries.filter(b => b.phone !== phoneToRemove);
    setBeneficiaries(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  if (beneficiaries.length === 0 && !isValid10Digit) {
    return null;
  }

  return (
    <div className="space-y-2 pb-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-medium flex items-center gap-1">
          <Bookmark className="w-3.5 h-3.5 text-primary" />
          Saved Numbers
        </span>

        {isValid10Digit && !isAlreadySaved && !savingLabel && (
          <button
            type="button"
            onClick={() => setSavingLabel(true)}
            className="text-primary hover:underline font-semibold flex items-center gap-1 text-[11px]"
          >
            <Plus className="w-3 h-3" />
            Save {formatPhoneSpaced(cleanCurrent)}
          </button>
        )}
      </div>

      {savingLabel && (
        <div className="flex items-center gap-1.5 p-2 rounded-xl bg-muted/60 border border-border/60">
          <input
            type="text"
            placeholder="Label e.g. Mum, My Phone, Work (optional)"
            value={labelInput}
            onChange={e => setLabelInput(e.target.value)}
            className="flex-1 bg-transparent text-xs text-foreground focus:outline-none placeholder:text-muted-foreground"
            autoFocus
            onKeyDown={e => {
              if (e.key === 'Enter') saveCurrent(labelInput);
              if (e.key === 'Escape') setSavingLabel(false);
            }}
          />
          <button
            type="button"
            onClick={() => saveCurrent(labelInput)}
            className="px-2.5 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setSavingLabel(false)}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {beneficiaries.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {beneficiaries.map(b => {
            const isSelected = cleanCurrent === b.phone;
            return (
              <button
                key={b.phone}
                type="button"
                onClick={() => onSelectPhone(b.phone)}
                className={`group shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-all border ${
                  isSelected
                    ? 'bg-primary text-primary-foreground border-primary shadow-sm font-semibold'
                    : 'bg-card hover:bg-muted/70 text-foreground border-border/70'
                }`}
              >
                <span>{b.label ? `${b.label} (${b.phone.slice(-4)})` : formatPhoneSpaced(b.phone)}</span>
                <span
                  onClick={e => removeBeneficiary(e, b.phone)}
                  className={`p-0.5 rounded-full hover:bg-foreground/10 transition-colors ${
                    isSelected ? 'text-primary-foreground/70 hover:text-primary-foreground' : 'text-muted-foreground hover:text-destructive'
                  }`}
                  title="Remove number"
                >
                  <X className="w-3 h-3" />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
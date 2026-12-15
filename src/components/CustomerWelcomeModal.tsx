import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface CustomerWelcomeModalProps {
  customerId?: string;
  fullName?: string;
  username?: string;
  totalOrders?: number;
  loadingOrders?: boolean;
}

export function CustomerWelcomeModal({
  customerId,
  fullName,
  username,
  totalOrders = 0,
  loadingOrders = false,
}: CustomerWelcomeModalProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    // Wait until customer and order stats are fully loaded
    if (!customerId || loadingOrders) return;

    // Existing buyers who already have orders should NEVER see the welcome modal
    if (totalOrders > 0) return;

    const storageKey = `data360_welcome_seen_${customerId}`;
    const alreadySeen = localStorage.getItem(storageKey);

    // Only show to brand new signups who haven't dismissed it yet
    if (!alreadySeen) {
      const timer = setTimeout(() => {
        setOpen(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [customerId, totalOrders, loadingOrders]);

  const handleDismiss = () => {
    if (customerId) {
      localStorage.setItem(`data360_welcome_seen_${customerId}`, "true");
    }
    setOpen(false);
  };

  const handleFundWallet = () => {
    handleDismiss();
    navigate("/topup");
  };

  const handleExploreBundles = () => {
    handleDismiss();
    navigate("/buy-data");
  };

  // Get customer's first name, fallback to username or 'there'
  const firstName = fullName?.trim()?.split(/\s+/)[0] || username?.trim() || "there";

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleDismiss()}>
      <DialogContent className="max-w-[420px] rounded-3xl p-6 sm:p-8 bg-card text-card-foreground shadow-2xl border border-border/40 sm:rounded-3xl">
        <div className="flex flex-col items-center text-center pt-2">
          {/* Header */}
          <DialogTitle className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground leading-snug">
            Welcome to DATA360,<br />
            {firstName}! ??
          </DialogTitle>

          {/* Option 1 Body */}
          <p className="mt-3.5 text-sm sm:text-[15px] text-muted-foreground leading-relaxed px-1">
            Your account is verified and ready. Enjoy instant, 24/7 delivery on MTN, Telecel, and AirtelTigo data bundles at wholesale prices.
          </p>

          {/* Subtitle prompt */}
          <p className="mt-5 text-sm sm:text-[15px] font-medium text-foreground">
            Where would you like to start?
          </p>

          {/* Action buttons */}
          <div className="mt-6 w-full space-y-3">
            <Button
              onClick={handleFundWallet}
              className="w-full h-12 rounded-xl text-base font-semibold !bg-[#2563EB] hover:!bg-[#1D4ED8] text-white shadow-sm !bg-none transition-all"
            >
              Fund Wallet
            </Button>

            <Button
              onClick={handleExploreBundles}
              variant="outline"
              className="w-full h-12 rounded-xl text-base font-medium border border-border/80 bg-background hover:bg-muted/60 text-foreground transition-all"
            >
              Explore Bundles
            </Button>

            <button
              onClick={handleDismiss}
              type="button"
              className="w-full pt-1 pb-0.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

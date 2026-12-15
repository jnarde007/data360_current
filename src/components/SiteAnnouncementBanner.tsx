import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from "lucide-react";

interface AnnouncementData {
  enabled: boolean;
  title: string;
  message: string;
  type: "active" | "info" | "warning" | "urgent";
  version: string;
}

// Detect if running as an installed PWA / standalone app
const isPWA = (): boolean => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    document.referrer.includes("android-app://")
  );
};

// Routes where notices should NEVER appear (auth, admin, support)
const isHiddenRoute = (pathname: string): boolean => {
  const p = pathname.toLowerCase();
  return (
    p.startsWith("/admin") ||
    p.startsWith("/support") ||
    p === "/login" ||
    p === "/signup" ||
    p === "/auth" ||
    p === "/reset-password" ||
    p === "/verify-email"
  );
};

// Active transactional / checkout flows where PWA foregrounding should NOT interrupt
const isCheckoutOrPaymentRoute = (pathname: string): boolean => {
  const p = pathname.toLowerCase();
  return (
    p.includes("/checkout") ||
    p.includes("/payment") ||
    p.includes("/guest-buy") ||
    p.includes("/guest/afa") ||
    p.includes("/guest/checker") ||
    p.includes("/buy-data") ||
    p.includes("/topup") ||
    p.includes("/afa") ||
    p.includes("/checker")
  );
};

// Clean bullet point and paragraph formatting
const formatAnnouncementMessage = (text: string): string => {
  if (!text) return "";
  let formatted = text.replace(/([^\n])\s*•\s*/g, "$1\n• ");
  formatted = formatted.replace(/^\s*•\s*/, "• ");
  formatted = formatted.replace(/\n{3,}/g, "\n\n");
  return formatted.trim();
};

// Clean title and remove redundant "NOTICE:" prefix
const formatTitle = (raw: string): string => {
  const trimmed = (raw || "").trim();
  const stripped = trimmed.replace(/^notice\s*[:\-\u2013\u2014]\s*/i, "").trim();
  const cleaned = stripped.replace(/[:\-\u2013\u2014]+$/, "").trim();
  return cleaned || "Service Update";
};

export const SiteAnnouncementBanner: React.FC = () => {
  const location = useLocation();
  const [data, setData] = useState<AnnouncementData | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  // In-memory flag to ensure once dismissed, internal page navigation NEVER re-triggers the dialog
  const dismissedInSessionRef = useRef<boolean>(false);
  const lastBackgroundedAtRef = useRef<number>(0);

  // Fetch announcement settings from platform_settings
  const fetchAnnouncement = useCallback(async () => {
    try {
      const { data: rows, error } = await supabase
        .from("platform_settings")
        .select("key, value, updated_at")
        .in("key", [
          "announcement_enabled",
          "announcement_title",
          "announcement_message",
          "announcement_type",
        ]);

      if (error || !rows || rows.length === 0) {
        setData(null);
        return;
      }

      const map: Record<string, string> = {};
      let latestUpdated = "";

      rows.forEach((r) => {
        map[r.key] = r.value;
        if (r.updated_at && (!latestUpdated || r.updated_at > latestUpdated)) {
          latestUpdated = r.updated_at;
        }
      });

      const enabled = map.announcement_enabled === "true";
      const title = (map.announcement_title || "").trim();
      const message = (map.announcement_message || "").trim();

      // Normalize notice style to active | info | warning | urgent
      const rawType = (map.announcement_type || "active").toLowerCase();
      let type: AnnouncementData["type"] = "active";
      if (rawType.includes("urgent") || rawType.includes("destructive") || rawType.includes("error")) {
        type = "urgent";
      } else if (rawType.includes("warn")) {
        type = "warning";
      } else if (rawType.includes("info") || rawType.includes("blue")) {
        type = "info";
      }

      if (!enabled || !message) {
        setData(null);
        setIsOpen(false);
        return;
      }

      // Generate a stable version key for localStorage
      const versionSeed = `${latestUpdated}_${title}_${message}_${type}`;
      let version = "v1";
      try {
        version = btoa(encodeURIComponent(versionSeed)).slice(0, 32);
      } catch {
        version = `${latestUpdated || "cur"}_${title.slice(0, 10)}_${message.slice(0, 10)}`;
      }

      const announcementData: AnnouncementData = {
        enabled,
        title,
        message,
        type,
        version,
      };

      setData(announcementData);

      // Evaluate whether dialog should be open on initial load
      const standalone = isPWA();
      const onHiddenRoute = isHiddenRoute(location.pathname);
      const onCheckout = isCheckoutOrPaymentRoute(location.pathname);

      if (onHiddenRoute || (standalone && onCheckout)) {
        return;
      }

      if (standalone) {
        // Installed PWA: show if not dismissed in current active foreground session
        if (!dismissedInSessionRef.current) {
          setIsOpen(true);
        }
      } else {
        // Standard Browser: check versioned localStorage dismissal
        const storageKey = `data360_dismissed_notice_${version}`;
        const isDismissed = Boolean(localStorage.getItem(storageKey));
        if (!isDismissed && !dismissedInSessionRef.current) {
          setIsOpen(true);
        }
      }
    } catch (err) {
      console.error("Failed to load platform announcement:", err);
      setData(null);
    }
  }, [location.pathname]);

  useEffect(() => {
    fetchAnnouncement();
  }, [fetchAnnouncement]);

  // Handle PWA foreground / background switching
  useEffect(() => {
    if (!isPWA()) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        lastBackgroundedAtRef.current = Date.now();
      } else if (document.visibilityState === "visible") {
        const timeAway = Date.now() - lastBackgroundedAtRef.current;

        // If the user was away for > 15 seconds, reset session lock on foreground return
        if (lastBackgroundedAtRef.current > 0 && timeAway > 15000) {
          dismissedInSessionRef.current = false;

          // Only open if announcement is active, not on auth/admin, and not in active checkout
          if (
            data?.enabled &&
            data.message &&
            !isHiddenRoute(location.pathname) &&
            !isCheckoutOrPaymentRoute(location.pathname)
          ) {
            setIsOpen(true);
          }
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [data, location.pathname]);

  // Prevent showing on hidden routes
  useEffect(() => {
    if (isHiddenRoute(location.pathname) && isOpen) {
      setIsOpen(false);
    }
  }, [location.pathname, isOpen]);

  const handleDismiss = () => {
    dismissedInSessionRef.current = true;
    setIsOpen(false);

    if (data?.version) {
      try {
        const storageKey = `data360_dismissed_notice_${data.version}`;
        localStorage.setItem(storageKey, Date.now().toString());
      } catch {
        // Ignore quota or private browsing errors
      }
    }
  };

  if (!data || !data.enabled || !data.message) {
    return null;
  }

  // Theme styling based on Notice Style in Platform Settings
  const getTheme = () => {
    switch (data.type) {
      case "urgent":
        return {
          badgeText: "URGENT",
          badgeClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
          iconBoxClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25",
          Icon: AlertCircle,
          buttonClass: "!bg-rose-600 hover:!bg-rose-700 !text-white !bg-none",
        };
      case "warning":
        return {
          badgeText: "WARNING",
          badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
          iconBoxClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25",
          Icon: AlertTriangle,
          buttonClass: "!bg-amber-600 hover:!bg-amber-700 !text-white !bg-none",
        };
      case "info":
        return {
          badgeText: "INFO",
          badgeClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
          iconBoxClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/25",
          Icon: Info,
          buttonClass: "!bg-sky-600 hover:!bg-sky-700 !text-white !bg-none",
        };
      case "active":
      default:
        return {
          badgeText: "SERVICE ACTIVE",
          badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
          iconBoxClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
          Icon: CheckCircle2,
          buttonClass: "!bg-emerald-600 hover:!bg-emerald-700 !text-white !bg-none",
        };
    }
  };

  const theme = getTheme();
  const displayTitle = formatTitle(data.title);
  const formattedMessage = formatAnnouncementMessage(data.message);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (!open ? handleDismiss() : setIsOpen(true))}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-md p-6 rounded-2xl border bg-card text-card-foreground shadow-2xl transition-all duration-200"
        hideDefaultClose
      >
        {/* Custom rounded dismiss button */}
        <button
          onClick={handleDismiss}
          aria-label="Close notification"
          className="absolute right-4 top-4 rounded-full p-2 text-muted-foreground/80 hover:text-foreground hover:bg-muted/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          <X className="w-4 h-4" />
        </button>

        <DialogHeader className="p-0 text-left space-y-0">
          <div className="flex items-center gap-3.5 pr-8">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${theme.iconBoxClass}`}
            >
              <theme.Icon className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border ${theme.badgeClass}`}
              >
                {theme.badgeText}
              </span>
              <DialogTitle className="text-lg font-bold leading-tight tracking-tight text-foreground truncate">
                {displayTitle}
              </DialogTitle>
            </div>
          </div>
        </DialogHeader>

        {/* Message body */}
        <div className="mt-4 bg-muted/40 dark:bg-muted/20 rounded-xl p-4 border border-border/40">
          <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap break-words font-normal max-h-[45vh] overflow-y-auto pr-1">
            {formattedMessage}
          </p>
        </div>

        {/* Action Button */}
        <div className="mt-5">
          <Button
            onClick={handleDismiss}
            className={`w-full h-11 font-semibold rounded-xl transition-transform active:scale-[0.99] shadow-sm ${theme.buttonClass}`}
          >
            Got it, thanks
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SiteAnnouncementBanner;

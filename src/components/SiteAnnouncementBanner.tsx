import { useAuth } from '@/contexts/AuthContext';
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Info, AlertTriangle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface NoticeTheme {
  label: string;
  badge: string;
  button: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const THEMES: Record<string, NoticeTheme> = {
  active: {
    label: "SERVICE ACTIVE",
    badge:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300",
    button: "!bg-emerald-600 hover:!bg-emerald-700 text-white",
    Icon: CheckCircle2,
  },
  info: {
    label: "ANNOUNCEMENT",
    badge:
      "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-300",
    button: "!bg-sky-600 hover:!bg-sky-700 text-white",
    Icon: Info,
  },
  warning: {
    label: "ADVISORY",
    badge:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300",
    button: "!bg-amber-600 hover:!bg-amber-700 text-white",
    Icon: AlertTriangle,
  },
  urgent: {
    label: "MAINTENANCE",
    badge:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300",
    button: "!bg-rose-600 hover:!bg-rose-700 text-white",
    Icon: AlertCircle,
  },
};

const HIDDEN_PATH_PREFIXES = [
  "/admin",
  "/support",
  "/login",
  "/signup",
  "/auth",
  "/reset-password",
  "/verify-email",
  "/checkout",
  "/payment",
];

function computeNoticeHash(title: string, message: string, type: string): string {
  const str = `${title}:::${message}:::${type}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function formatMessageLines(raw: string): string {
  return raw
    .replace(/\s*[•\u2022]\s*/g, "\n• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatHeading(raw: string): string {
  const cleaned = raw
    .replace(/^notice\s*:\s*/i, "")
    .replace(/^announcement\s*:\s*/i, "")
    .trim();
  return cleaned || "Service Update";
}

function getStorageTarget(versionHash: string, type: string) {
  // Urgent / Maintenance alerts show on each fresh session until resolved
  if (type === "urgent") {
    return {
      key: `data360_notice_urgent_${versionHash}`,
      storage: sessionStorage,
    };
  }
  // Active, Announcement, and Advisory show once per calendar day
  const today = new Date().toISOString().slice(0, 10);
  return {
    key: `data360_notice_daily_${versionHash}_${today}`,
    storage: localStorage,
  };
}

export const SiteAnnouncementBanner: React.FC = () => {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [notice, setNotice] = useState<{
    enabled: boolean;
    title: string;
    message: string;
    type: string;
    versionHash: string;
  } | null>(null);

  const pathname = location.pathname.toLowerCase();
  const isHiddenRoute = useMemo(
    () => HIDDEN_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix)),
    [pathname]
  );

  const checkNoticeStatus = useCallback((activeNotice: {
    enabled: boolean;
    title: string;
    message: string;
    type: string;
    versionHash: string;
  }) => {
    if (!activeNotice.enabled || !activeNotice.message) {
      setIsOpen(false);
      return;
    }
    const { key, storage } = getStorageTarget(activeNotice.versionHash, activeNotice.type);
    const dismissed = storage.getItem(key);
    setIsOpen(!dismissed);
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("key, value")
        .in("key", [
          "announcement_enabled",
          "announcement_title",
          "announcement_message",
          "announcement_type",
        ]);

      if (error || !data) return;

      const map = new Map<string, string>();
      data.forEach((item) => map.set(item.key, item.value));

      const enabled = map.get("announcement_enabled") === "true";
      const title = (map.get("announcement_title") || "").trim();
      const message = (map.get("announcement_message") || "").trim();
      const type = (map.get("announcement_type") || "active").toLowerCase();

      const versionHash = computeNoticeHash(title, message, type);
      const parsed = { enabled, title, message, type, versionHash };

      setNotice(parsed);
      checkNoticeStatus(parsed);
    } catch {
      // Fail closed silently
    }
  }, [checkNoticeStatus]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchSettings();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [fetchSettings]);

  const handleDismiss = useCallback(() => {
    if (notice?.versionHash) {
      const { key, storage } = getStorageTarget(notice.versionHash, notice.type);
      storage.setItem(key, "true");
    }
    setIsOpen(false);
  }, [notice]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        handleDismiss();
      } else {
        setIsOpen(true);
      }
    },
    [handleDismiss]
  );

  if (isHiddenRoute || !isOpen || !notice || !notice.enabled || !notice.message) {
    return null;
  }

  const theme = THEMES[notice.type] || THEMES.active;
  const displayTitle = formatHeading(notice.title);
  const formattedMessage = formatMessageLines(notice.message);

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="w-[92vw] max-w-[440px] rounded-2xl sm:rounded-3xl p-5 sm:p-6 gap-5 border border-border/80 shadow-2xl bg-card [&>button.absolute]:w-8 [&>button.absolute]:h-8 [&>button.absolute]:rounded-full [&>button.absolute]:border [&>button.absolute]:border-border/80 [&>button.absolute]:bg-muted/40 [&>button.absolute]:hover:bg-muted [&>button.absolute]:text-muted-foreground [&>button.absolute]:hover:text-foreground [&>button.absolute]:opacity-100 [&>button.absolute]:top-4 sm:[&>button.absolute]:top-5 [&>button.absolute]:right-4 sm:[&>button.absolute]:right-5 [&>button.absolute]:transition-colors [&>button.absolute]:focus:outline-none [&>button.absolute]:focus:ring-0 [&>button.absolute]:focus-visible:ring-0"
      >
        {/* Single vertical column header */}
        <div className="flex flex-col items-start gap-2.5 pr-8">
          {/* Compact pill badge with checkmark icon inside */}
          <span
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-semibold tracking-wide uppercase border",
              theme.badge
            )}
          >
            <theme.Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{theme.label}</span>
          </span>

          {/* Flush-left bold title */}
          <DialogTitle className="text-xl sm:text-[22px] font-bold text-foreground leading-snug tracking-tight break-words text-left">
            {displayTitle}
          </DialogTitle>
        </div>

        {/* Message body container */}
        <div className="w-full rounded-2xl border border-border/80 bg-muted/20 dark:bg-muted/10 p-4 sm:p-5 text-sm sm:text-[15px] leading-relaxed text-foreground">
          <div className="whitespace-pre-wrap break-words space-y-1">
            {formattedMessage}
          </div>
        </div>

        {/* Solid CTA button without outer rings */}
        <Button
          type="button"
          onClick={handleDismiss}
          className={cn(
            "w-full h-12 rounded-xl text-base font-semibold text-white shadow-sm transition-all duration-150 border-0 outline-none ring-0 focus:ring-0 focus-visible:ring-0 focus:outline-none !bg-none",
            theme.button
          )}
        >
          Got it, thanks
        </Button>
      </DialogContent>
    </Dialog>
  );
};

export default SiteAnnouncementBanner;

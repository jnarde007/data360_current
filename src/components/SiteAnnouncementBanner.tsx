import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface NoticeTheme {
  label: string;
  badge: string;
  iconBg: string;
  button: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const THEMES: Record<string, NoticeTheme> = {
  active: {
    label: "SERVICE ACTIVE",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20",
    iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
    button: "!bg-emerald-600 hover:!bg-emerald-700 text-white !bg-none shadow-sm",
    Icon: CheckCircle2,
  },
  info: {
    label: "ANNOUNCEMENT",
    badge: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-500/20",
    iconBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20",
    button: "!bg-sky-600 hover:!bg-sky-700 text-white !bg-none shadow-sm",
    Icon: Info,
  },
  warning: {
    label: "ADVISORY",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20",
    iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
    button: "!bg-amber-600 hover:!bg-amber-700 text-white !bg-none shadow-sm",
    Icon: AlertTriangle,
  },
  urgent: {
    label: "MAINTENANCE",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20",
    iconBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
    button: "!bg-rose-600 hover:!bg-rose-700 text-white !bg-none shadow-sm",
    Icon: AlertCircle,
  },
};

function getTheme(type: string): NoticeTheme {
  const key = (type || "").toLowerCase().trim();
  if (key === "urgent" || key === "destructive") return THEMES.urgent;
  if (key === "warning") return THEMES.warning;
  if (key === "info") return THEMES.info;
  return THEMES.active;
}

function formatAnnouncementMessage(text: string): string {
  if (!text) return "";
  let formatted = text.replace(/([^\n])\s*•\s*/g, "$1\n• ");
  formatted = formatted.replace(/^\s*•\s*/, "• ");
  formatted = formatted.replace(/\n{3,}/g, "\n\n");
  return formatted.trim();
}

function cleanHeadingTitle(raw: string): string {
  if (!raw) return "Service Update";
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^(notice|announcement|service update)\s*[:\-–—]?\s*/i, "");
  cleaned = cleaned.replace(/[:\-–—]+$/, "").trim();
  return cleaned || "Service Update";
}

function computeNoticeHash(title: string, message: string, type: string): string {
  const str = `${title || ""}|${message || ""}|${type || ""}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function isPwaStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes("android-app://")
  );
}

const isDismissedThisSession = false;

export const SiteAnnouncementBanner: React.FC = () => {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [noticeType, setNoticeType] = useState("active");
  const [activeHash, setActiveHash] = useState("");

  const hasCheckedInitialRef = useRef(false);
  const sessionDismissedRef = useRef(isDismissedThisSession);

  const isHiddenRoute = useCallback((pathname: string) => {
    return (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/support") ||
      pathname === "/login" ||
      pathname === "/signup" ||
      pathname === "/auth" ||
      pathname === "/reset-password" ||
      pathname === "/verify-email" ||
      pathname.includes("/checkout")
    );
  }, []);

  const fetchAnnouncement = useCallback(async () => {
    if (sessionDismissedRef.current) return;
    if (isHiddenRoute(location.pathname)) {
      setIsOpen(false);
      return;
    }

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

      const settingsMap: Record<string, string> = {};
      data.forEach((row: { key: string; value: string }) => {
        settingsMap[row.key] = row.value;
      });

      const enabled = settingsMap["announcement_enabled"] === "true";
      const rawMsg = settingsMap["announcement_message"] || "";
      const rawTitle = settingsMap["announcement_title"] || "";
      const rawType = settingsMap["announcement_type"] || "active";

      if (!enabled || !rawMsg.trim()) {
        setIsOpen(false);
        return;
      }

      const versionHash = computeNoticeHash(rawTitle, rawMsg, rawType);
      setActiveHash(versionHash);

      const sessionKey = `dismissed_notice_${versionHash}`;
      if (sessionStorage.getItem(sessionKey) === "1") {
        sessionDismissedRef.current = true;
        setIsOpen(false);
        return;
      }

      setTitle(rawTitle);
      setMessage(rawMsg);
      setNoticeType(rawType);
      setIsOpen(true);
    } catch {
      // Fail quietly
    }
  }, [location.pathname, isHiddenRoute]);

  useEffect(() => {
    if (!hasCheckedInitialRef.current) {
      hasCheckedInitialRef.current = true;
      fetchAnnouncement();
    }
  }, [fetchAnnouncement]);

  useEffect(() => {
    if (isHiddenRoute(location.pathname)) {
      setIsOpen(false);
    }
  }, [location.pathname, isHiddenRoute]);

  useEffect(() => {
    if (!isPwaStandalone()) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sessionDismissedRef.current = false;
        fetchAnnouncement();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchAnnouncement]);

  const handleDismiss = () => {
    sessionDismissedRef.current = true;
    if (activeHash) {
      sessionStorage.setItem(`dismissed_notice_${activeHash}`, "1");
    }
    setIsOpen(false);
  };

  if (isHiddenRoute(location.pathname) || !message) {
    return null;
  }

  const theme = getTheme(noticeType);
  const formattedMessage = formatAnnouncementMessage(message);
  const displayTitle = cleanHeadingTitle(title);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleDismiss(); }}>
      <DialogContent className="premium-card max-w-md p-6 gap-5 sm:rounded-2xl border-border/60 shadow-2xl [&>button.absolute]:w-8 [&>button.absolute]:h-8 [&>button.absolute]:rounded-full [&>button.absolute]:border [&>button.absolute]:border-border/80 [&>button.absolute]:bg-muted/40 [&>button.absolute]:hover:bg-muted [&>button.absolute]:flex [&>button.absolute]:items-center [&>button.absolute]:justify-center [&>button.absolute]:opacity-90 [&>button.absolute]:hover:opacity-100 [&>button.absolute]:text-muted-foreground [&>button.absolute]:hover:text-foreground [&>button.absolute]:transition-colors [&>button.absolute]:top-4 [&>button.absolute]:right-4">
        {/* Header: Left Icon Box + Right Stack (Pill Badge + Title) */}
        <div className="flex items-start gap-3.5 pr-10">
          <div className={cn("w-11 h-11 shrink-0 rounded-xl flex items-center justify-center", theme.iconBg)}>
            <theme.Icon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0 space-y-1 pt-0.5">
            <div>
              <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase", theme.badge)}>
                {theme.label}
              </span>
            </div>
            <DialogTitle className="text-base sm:text-lg font-display font-bold text-foreground break-words leading-snug text-left">
              {displayTitle}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Service notice and system status
            </DialogDescription>
          </div>
        </div>

        {/* Message Body Inset Card */}
        <div className="rounded-xl bg-muted/40 border border-border/40 p-4 max-h-[45vh] overflow-y-auto">
          <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap break-words text-left">
            {formattedMessage}
          </p>
        </div>

        {/* Action Button: Full-width green button */}
        <Button
          type="button"
          onClick={handleDismiss}
          className={cn("w-full h-11 font-medium rounded-xl transition-all shadow-sm", theme.button)}
        >
          Got it, thanks
        </Button>
      </DialogContent>
    </Dialog>
  );
};

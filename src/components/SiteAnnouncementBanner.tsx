import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CheckCircle2, Bell, AlertCircle, Info } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface AnnouncementData {
  enabled: boolean;
  title: string;
  message: string;
  type: "warning" | "destructive" | "info";
}

// Cleanly format any message text: splits inline bullets into clean lines with proper breathing room
function formatAnnouncementMessage(text: string): string {
  if (!text) return "";
  let formatted = text.replace(/([^\n])\s*•\s*/g, "$1\n• ");
  formatted = formatted.replace(/^•\s*/, "• ");
  formatted = formatted.replace(/\n{3,}/g, "\n\n");
  return formatted.trim();
}

export function SiteAnnouncementBanner() {
  const location = useLocation();
  const [data, setData] = useState<AnnouncementData>({
    enabled: false,
    title: "",
    message: "",
    type: "warning",
  });
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    fetchAnnouncement();
  }, [location.pathname]);

  const fetchAnnouncement = async () => {
    try {
      const { data: rows, error } = await supabase
        .from("platform_settings")
        .select("key, value")
        .in("key", [
          "announcement_enabled",
          "announcement_title",
          "announcement_message",
          "announcement_type",
        ]);

      if (error) throw error;

      if (rows) {
        const rowMap = new Map(rows.map((r) => [r.key, r.value]));
        const isEnabled = rowMap.get("announcement_enabled") === "true";
        const title = rowMap.get("announcement_title") || "Notice";
        const message = rowMap.get("announcement_message") || "";
        const type = (rowMap.get("announcement_type") as any) || "warning";

        setData({ enabled: isEnabled, title, message, type });

        // Show once per session for this specific announcement message
        if (isEnabled && message) {
          const sessionKey = "dismissed_announcement_" + message.slice(0, 32);
          const alreadyDismissed = sessionStorage.getItem(sessionKey) === "true";
          if (!alreadyDismissed) {
            setIsOpen(true);
          }
        }
      }
    } catch (err) {
      console.error("Failed to fetch announcement:", err);
    }
  };

  const handleDismiss = () => {
    if (data.message) {
      const sessionKey = "dismissed_announcement_" + data.message.slice(0, 32);
      sessionStorage.setItem(sessionKey, "true");
    }
    setIsOpen(false);
  };

  // Suppress completely on auth, admin, and support routes
  const isHiddenRoute =
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/support") ||
    ["/login", "/signup", "/auth", "/reset-password", "/verify-email"].some(
      (path) => location.pathname === path || location.pathname.startsWith(path + "/")
    );

  if (isHiddenRoute || !data.enabled || !data.message) {
    return null;
  }

  // Choose appropriate icon and tone: friendly checkmark for open/available, bell for general, alert for maintenance
  const getTheme = () => {
    const combined = ((data.title || "") + " " + (data.message || "")).toLowerCase();
    const isAvailableOrOpen = /open|available|restored|normal|active|online|working|operational/i.test(combined);

    if (data.type === "destructive") {
      return {
        categoryLabel: "Maintenance",
        badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
        iconBg: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25",
        icon: <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />,
        button: "bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20",
      };
    }

    if (isAvailableOrOpen) {
      return {
        categoryLabel: "Service Active",
        badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20",
        iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25",
        icon: <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
        button: "bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/20",
      };
    }

    if (data.type === "info") {
      return {
        categoryLabel: "Announcement",
        badge: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20",
        iconBg: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25",
        icon: <Info className="w-5 h-5 text-sky-600 dark:text-sky-400" />,
        button: "bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/20",
      };
    }

    // Default friendly Bell icon (never a harsh warning triangle for routine notices)
    return {
      categoryLabel: "Notice",
      badge: "bg-primary/10 text-primary border border-primary/20",
      iconBg: "bg-primary/15 text-primary border border-primary/25",
      icon: <Bell className="w-5 h-5 text-primary" />,
      button: "bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/20",
    };
  };

  const theme = getTheme();

  // Clean title: remove trailing colons, fallback gracefully
  const rawTitle = (data.title || "Notice").replace(/[:\s]+$/, "");
  const displayTitle = rawTitle.length > 0 ? rawTitle : "Notice";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleDismiss(); }}>
      <DialogContent className="max-w-[420px] w-[90vw] rounded-2xl p-5 sm:p-6 shadow-2xl border border-border/60 bg-card text-card-foreground">
        <DialogHeader className="text-left space-y-0">
          {/* Streamlined header: Icon + Category Badge + Clean Title */}
          <div className="flex items-center gap-3 pr-7">
            <div className={"w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm " + theme.iconBg}>
              {theme.icon}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <span className={"inline-block text-[10.5px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full " + theme.badge}>
                {theme.categoryLabel}
              </span>
              <DialogTitle className="text-base sm:text-lg font-bold tracking-tight text-foreground truncate block">
                {displayTitle}
              </DialogTitle>
            </div>
          </div>

          {/* Clean, well-spaced message container */}
          <DialogDescription asChild>
            <div className="mt-4 bg-muted/40 dark:bg-muted/20 rounded-xl p-4 sm:p-4.5 border border-border/40 text-[13.5px] sm:text-sm leading-relaxed text-foreground/85 whitespace-pre-wrap break-words max-h-[45vh] overflow-y-auto">
              {formatAnnouncementMessage(data.message)}
            </div>
          </DialogDescription>
        </DialogHeader>

        {/* Full-width action button */}
        <div className="pt-2">
          <Button
            onClick={handleDismiss}
            className={"w-full font-semibold rounded-xl h-11 text-sm shadow-md transition-all active:scale-[0.99] " + theme.button}
          >
            Got it, thanks
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default SiteAnnouncementBanner;

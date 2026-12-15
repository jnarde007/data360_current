import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, Info, AlertCircle } from "lucide-react";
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
        const title = rowMap.get("announcement_title") || "Service Notice";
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

  // Dynamic theme based on announcement severity
  const getTheme = () => {
    switch (data.type) {
      case "destructive":
        return {
          categoryLabel: "Maintenance Alert",
          iconBg: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25",
          badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
          icon: <AlertCircle className="w-6 h-6 text-rose-600 dark:text-rose-400" />,
          button: "bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20",
        };
      case "info":
        return {
          categoryLabel: "Announcement",
          iconBg: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25",
          badge: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20",
          icon: <Info className="w-6 h-6 text-sky-600 dark:text-sky-400" />,
          button: "bg-sky-600 hover:bg-sky-700 text-white shadow-sky-600/20",
        };
      case "warning":
      default:
        return {
          categoryLabel: "Service Update",
          iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25",
          badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
          icon: <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />,
          button: "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20",
        };
    }
  };

  const theme = getTheme();
  const cleanTitle = (data.title || theme.categoryLabel).replace(/[:\s]+$/, "");

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleDismiss(); }}>
      <DialogContent className="max-w-[420px] w-[92vw] rounded-2xl p-6 shadow-2xl border border-border/60 bg-card text-card-foreground">
        <DialogHeader className="text-left space-y-3">
          {/* Category pill */}
          <div className="flex items-center justify-between">
            <span className={"inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wide uppercase " + theme.badge}>
              {theme.categoryLabel}
            </span>
          </div>

          {/* Icon + Title block */}
          <div className="flex items-start gap-3.5 pt-1">
            <div className={"w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm " + theme.iconBg}>
              {theme.icon}
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground leading-snug">
                {cleanTitle}
              </DialogTitle>
              <p className="text-xs text-muted-foreground">Official DATA360 notice</p>
            </div>
          </div>

          {/* Message container - adaptive to any admin format (paragraphs, maintenance text, bullet lists) */}
          <DialogDescription asChild>
            <div className="mt-3 bg-muted/40 dark:bg-muted/20 rounded-xl p-4 border border-border/40 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap break-words max-h-[45vh] overflow-y-auto">
              {data.message}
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

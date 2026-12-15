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
        const title = rowMap.get("announcement_title") || "Important Notice";
        const message = rowMap.get("announcement_message") || "";
        const type = (rowMap.get("announcement_type") as any) || "warning";

        setData({ enabled: isEnabled, title, message, type });

        // Show modal once per session per unique announcement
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

  const getTheme = () => {
    switch (data.type) {
      case "destructive":
        return {
          icon: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
          badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30",
          button: "bg-rose-600 hover:bg-rose-700 text-white",
        };
      case "info":
        return {
          icon: <Info className="w-5 h-5 text-sky-500 shrink-0" />,
          badge: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30",
          button: "bg-sky-600 hover:bg-sky-700 text-white",
        };
      case "warning":
      default:
        return {
          icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
          badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30",
          button: "bg-amber-600 hover:bg-amber-700 text-white",
        };
    }
  };

  const theme = getTheme();

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleDismiss(); }}>
      <DialogContent className="max-w-md w-[92vw] rounded-2xl p-5 sm:p-6 shadow-2xl border border-border/60 bg-card text-card-foreground">
        <DialogHeader className="text-left space-y-2.5">
          <div className="flex items-center gap-2">
            <span className={"inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide uppercase " + theme.badge}>
              {theme.icon}
              {data.title || "NOTICE"}
            </span>
          </div>
          <DialogTitle className="text-lg font-bold tracking-tight text-foreground pt-1">
            {data.title || "Important Announcement"}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed pt-1">
            {data.message}
          </DialogDescription>
        </DialogHeader>

        <div className="pt-4 flex justify-end">
          <Button
            onClick={handleDismiss}
            className={"w-full sm:w-auto font-medium rounded-xl h-11 px-6 " + theme.button}
          >
            Got it, thanks
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default SiteAnnouncementBanner;

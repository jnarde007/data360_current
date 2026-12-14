import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, Info, AlertCircle, ChevronRight, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

interface AnnouncementData {
  enabled: boolean;
  title: string;
  message: string;
  type: "warning" | "destructive" | "info";
}

export function SiteAnnouncementBanner() {
  const location = useLocation();

  // Suppress banner on all auth pages (login, signup, reset password, email verification), admin, and support
  const isAuthRoute = [
    '/login',
    '/signup',
    '/auth',
    '/reset-password',
    '/verify-email'
  ].some((route) => location.pathname === route || location.pathname.startsWith(route + '/'));

  if (isAuthRoute || location.pathname.startsWith('/admin') || location.pathname.startsWith('/support')) {
    return null;
  }

  return (<>
      <div
        onClick={() => setIsDialogOpen(true)}
        className={"relative z-30 flex items-center h-9 sm:h-10 px-3 text-xs select-none transition-all duration-200 shadow-2xs cursor-pointer transform-gpu [transform:translateZ(0)] antialiased " + theme.banner}
        title="Tap or click to read full announcement"
      >
        <div className="flex items-center justify-between gap-2.5 w-full">
          
          {/* Left badge */}
          <div className="flex items-center gap-1.5 shrink-0 font-bold z-10 pr-1">
            {theme.icon}
            <span className={"text-[10px] tracking-wide uppercase px-2 py-0.5 rounded-full " + theme.badge}>
              {data.title || "UPDATE"}
            </span>
          </div>

          {/* Scrolling Marquee on BOTH PC and Phone: Starts immediately at 0%, full width on phone */}
          <div className="flex-1 overflow-hidden relative whitespace-nowrap">
            <div className="animate-ticker-marquee font-medium text-xs sm:text-[13px] inline-flex items-center">
              {/* Half 1 */}
              <span className="inline-flex items-center">
                <span>{data.message}</span>
                <span className="mx-8 opacity-40">•</span>
                <span>{data.message}</span>
                <span className="mx-8 opacity-40">•</span>
              </span>
              {/* Half 2 (seamless duplicate for infinite continuous scroll) */}
              <span className="inline-flex items-center" aria-hidden="true">
                <span>{data.message}</span>
                <span className="mx-8 opacity-40">•</span>
                <span>{data.message}</span>
                <span className="mx-8 opacity-40">•</span>
              </span>
            </div>
          </div>

          {/* Eye-catching "Tap for details" Pill Button - Shown ONLY on computer/desktop */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsDialogOpen(true);
            }}
            className={"hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-tight cursor-pointer transition-all duration-150 hover:scale-105 active:scale-95 shrink-0 " + theme.pill}
            title="Read full announcement details"
          >
            <span>Tap for details</span>
            <ChevronRight className="w-3 h-3 -mr-0.5 stroke-[2.5]" />
          </button>

          {/* Dismiss button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDismissed(true);
            }}
            className="shrink-0 p-1 -mr-1 rounded-md opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
            aria-label="Dismiss banner"
            title="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {theme.icon}
              <span>{data.title || "Announcement"}</span>
            </DialogTitle>
            <DialogDescription className="text-foreground whitespace-pre-wrap leading-relaxed pt-2 text-sm">
              {data.message}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}


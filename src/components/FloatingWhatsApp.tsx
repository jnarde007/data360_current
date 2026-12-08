import { useState, useEffect, useRef, useCallback } from 'react';
import { MessageCircle, X, Headphones, Users, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeRefresh } from '@/hooks/use-realtime-refresh';
import { useToast } from '@/hooks/use-toast';
import { FloatingSupportChat } from '@/components/support/FloatingSupportChat';

function useScrollDirection() {
  const [visible, setVisible] = useState(true);
  const lastY = useRef(0);
  const ticking = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const down = y > lastY.current && y > 80;
        lastY.current = y;
        if (down) {
          setVisible(false);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setVisible(true), 1200);
        } else {
          setVisible(true);
          clearTimeout(timer.current);
        }
        ticking.current = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      clearTimeout(timer.current);
    };
  }, []);

  return visible;
}

export function FloatingWhatsApp() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { toasts } = useToast();
  const hasActiveToast = toasts.some(t => t.open);
  const [supportUrl, setSupportUrl] = useState('');
  const [channelUrl, setChannelUrl] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
    const scrollVisible = useScrollDirection();

  // Listen for global open-support-chat event (e.g. from top notification bell)
  useEffect(() => {
    const handleOpen = () => {
      setChatOpen(true);
      setOpen(false);
    };
    window.addEventListener('open-support-chat', handleOpen);
    return () => window.removeEventListener('open-support-chat', handleOpen);
  }, []);

  const fetchUrls = useCallback(() => {
    supabase
      .from('platform_settings')
      .select('key, value')
      .in('key', ['support_whatsapp_url', 'whatsapp_channel_url'])
      .then(({ data }) => {
        data?.forEach((r: { key: string; value: string }) => {
          if (r.key === 'support_whatsapp_url') setSupportUrl(r.value || '');
          if (r.key === 'whatsapp_channel_url') setChannelUrl(r.value || '');
        });
      });
  }, []);

  useEffect(() => { fetchUrls(); }, [fetchUrls]);
  useRealtimeRefresh(['platform_settings'], fetchUrls, 'whatsapp-settings');

  // Database-backed unread support messages count
  const fetchUnreadCount = useCallback(async () => {
    if (!user?.id) {
      setUnreadCount(0);
      return;
    }
    try {
      const { data: tickets } = await supabase
        .from('support_tickets')
        .select('id')
        .eq('customer_id', user.id);

      if (!tickets || tickets.length === 0) {
        setUnreadCount(0);
        return;
      }

      const ticketIds = tickets.map(t => t.id);
      const { count } = await supabase
        .from('support_messages')
        .select('id', { count: 'exact', head: true })
        .in('ticket_id', ticketIds)
        .eq('sender_role', 'admin')
        .eq('is_read', false);

      setUnreadCount(count || 0);
    } catch {
      // silent
    }
  }, [user?.id]);

  useEffect(() => {
    if (user?.id) {
      fetchUnreadCount();
      const channel = supabase
        .channel('support-unread-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'support_messages' },
          () => {
            fetchUnreadCount();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [user?.id, fetchUnreadCount]);

  // Close popup menu on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const shouldShow = !hasActiveToast && (scrollVisible || open || chatOpen);

  return (
    <>
      <FloatingSupportChat
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        unreadCount={unreadCount}
        setUnreadCount={setUnreadCount}
        supportWhatsAppUrl={supportUrl}
      />

      <AnimatePresence>
        {shouldShow && (
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, scale: 0.8, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 12 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed bottom-20 lg:bottom-6 right-3 lg:right-6 z-50 flex flex-col items-end gap-2"
          >
            <AnimatePresence>
              {open && (
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12, scale: 0.9 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col gap-2 mb-2"
                >
                  {/* Live Support Chat Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setChatOpen(true);
                      setOpen(false);
                    }}
                    className="flex items-center gap-3 bg-card border border-primary/40 rounded-xl px-4 py-3 shadow-lg hover:shadow-xl transition-all hover:scale-[1.02] group min-w-[210px] text-left cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0 relative">
                      <MessageSquare className="w-4 h-4 text-primary" />
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-foreground">Live Support Chat</p>
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      </div>
                      <p className="text-[10px] text-muted-foreground">Chat with admin directly</p>
                    </div>
                  </button>

                  {/* WhatsApp Support Link */}
                  {supportUrl && (
                    <a
                      href={supportUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3 shadow-lg hover:shadow-xl transition-all hover:scale-[1.02] group min-w-[210px]"
                    >
                      <div className="w-9 h-9 rounded-full bg-[#25D366]/10 flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4 text-[#25D366]" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">WhatsApp Support</p>
                        <p className="text-[10px] text-muted-foreground">Talk to our team</p>
                      </div>
                    </a>
                  )}

                  {/* WhatsApp Channel Link */}
                  {channelUrl && (
                    <a
                      href={channelUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3 shadow-lg hover:shadow-xl transition-all hover:scale-[1.02] group min-w-[210px]"
                    >
                      <div className="w-9 h-9 rounded-full bg-[#25D366]/10 flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4 text-[#25D366]" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">Join Channel</p>
                        <p className="text-[10px] text-muted-foreground">Get updates & offers</p>
                      </div>
                    </a>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Main Floating Trigger Button */}
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                if (unreadCount > 0 && !chatOpen) {
                  setChatOpen(true);
                  setOpen(false);
                } else {
                  setOpen(o => !o);
                }
              }}
              className="relative w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-[#25D366] text-white shadow-md hover:shadow-lg flex items-center justify-center transition-shadow cursor-pointer"
              style={{ transform: 'translateZ(0)', backfaceVisibility: 'hidden' }}
              aria-label="Support options"
            >
              {unreadCount > 0 && !open && !chatOpen && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-destructive text-destructive-foreground text-xs font-bold rounded-full flex items-center justify-center shadow-md animate-bounce ring-2 ring-background">
                  {unreadCount}
                </span>
              )}

              <AnimatePresence mode="wait" initial={false}>
                {open ? (
                  <motion.span key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
                    <X className="w-4 h-4 lg:w-5 lg:h-5" />
                  </motion.span>
                ) : (
                  <motion.span key="wa" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.15 }}>
                    <MessageCircle className="w-4 h-4 lg:w-5 lg:h-5" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
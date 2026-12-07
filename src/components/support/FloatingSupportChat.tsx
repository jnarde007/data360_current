import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, X, Send, Paperclip, Loader2, Headphones, Minimize2, LifeBuoy } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { AttachmentRenderer } from '@/components/support/AttachmentRenderer';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { format, isToday, isYesterday } from 'date-fns';

interface FloatingSupportChatProps {
  open: boolean;
  onClose: () => void;
  unreadCount: number;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  supportWhatsAppUrl?: string;
}

interface Message {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_role: string;
  message: string;
  attachment_url: string | null;
  created_at: string;
  is_read?: boolean;
}

interface ActiveTicket {
  id: string;
  short_id: string;
  status: string;
}

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {}
}

export function FloatingSupportChat({
  open,
  onClose,
  unreadCount,
  setUnreadCount,
  supportWhatsAppUrl,
}: FloatingSupportChatProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [ticket, setTicket] = useState<ActiveTicket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  openRef.current = open;

  // Mark messages as read in database
  const markAsReadInDatabase = useCallback(async (ticketId: string) => {
    try {
      await supabase.rpc('mark_support_messages_read', { p_ticket_id: ticketId });
      setUnreadCount(0);
    } catch (e) {
      console.warn('mark_support_messages_read failed:', e);
    }
  }, [setUnreadCount]);

  useEffect(() => {
    if (open && ticket?.id) {
      markAsReadInDatabase(ticket.id);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  }, [open, ticket?.id, markAsReadInDatabase]);

  // Load ticket
  const initTicket = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('id, short_id, status')
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) throw error;
      let currentTicket = data && data.length > 0 ? data[0] : null;

      if (!currentTicket) {
        const { data: newTicket, error: createErr } = await supabase
          .from('support_tickets')
          .insert({
            customer_id: user.id,
            subject: 'Live Support Chat',
            category: 'General',
            message: 'Chat session started',
            priority: 'medium',
            status: 'open',
          } as any)
          .select('id, short_id, status')
          .single();

        if (createErr) throw createErr;
        currentTicket = newTicket;
      }

      setTicket(currentTicket);

      if (currentTicket) {
        const { data: msgs, error: msgErr } = await supabase
          .from('support_messages')
          .select('*')
          .eq('ticket_id', currentTicket.id)
          .order('created_at', { ascending: true });

        if (!msgErr && msgs) {
          setMessages(msgs as any);

          // If chat is currently open, mark read in DB; else calculate unread
          if (openRef.current) {
            markAsReadInDatabase(currentTicket.id);
          } else {
            const unread = msgs.filter(m => m.sender_role === 'admin' && m.is_read === false).length;
            setUnreadCount(unread);
          }
        }
      }
    } catch (err) {
      console.warn('Support chat initialization error:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id, markAsReadInDatabase, setUnreadCount]);

  useEffect(() => {
    if (user?.id) initTicket();
  }, [user?.id, initTicket]);

  // Real-time messages sync
  useEffect(() => {
    if (!ticket?.id) return;

    const channel = supabase
      .channel(`support-chat-${ticket.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'support_messages',
          filter: `ticket_id=eq.${ticket.id}`,
        },
        payload => {
          if (payload.eventType === 'INSERT') {
            const newMsg = payload.new as Message;
            setMessages(prev => {
              if (prev.some(m => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });

            if (newMsg.sender_role === 'admin') {
              playSoftChime();
              if (openRef.current) {
                markAsReadInDatabase(ticket.id);
              } else {
                setUnreadCount(c => c + 1);
              }
            }

            setTimeout(() => {
              messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            }, 100);
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Message;
            setMessages(prev => prev.map(m => m.id === updated.id ? { ...m, ...updated } : m));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticket?.id, markAsReadInDatabase, setUnreadCount]);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  // Send reply
  const handleSend = async () => {
    const text = inputText.trim();
    if ((!text && !attachment) || !ticket?.id || !user?.id || sending) return;

    setSending(true);
    try {
      let attachmentUrl: string | null = null;

      if (attachment) {
        const ext = attachment.name.split('.').pop()?.toLowerCase() || 'bin';
        const path = `${user.id}/${ticket.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('support-attachments')
          .upload(path, attachment);

        if (uploadErr) throw uploadErr;

        const { data: urlData } = supabase.storage
          .from('support-attachments')
          .getPublicUrl(path);
        attachmentUrl = urlData.publicUrl;
      }

      if (ticket.status === 'resolved' || ticket.status === 'closed') {
        await supabase
          .from('support_tickets')
          .update({ status: 'open' } as any)
          .eq('id', ticket.id);
        setTicket(prev => (prev ? { ...prev, status: 'open' } : null));
      }

      const { error } = await supabase.from('support_messages').insert({
        ticket_id: ticket.id,
        sender_id: user.id,
        sender_role: 'customer',
        message: text || (attachmentUrl ? '[Attachment]' : ''),
        attachment_url: attachmentUrl,
        is_read: false,
      } as any);

      if (error) throw error;

      setInputText('');
      setAttachment(null);
    } catch {
      toast({
        title: 'Failed to send',
        description: 'Could not send message. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      toast({
        title: 'Invalid file',
        description: 'Only PNG, JPG, WebP, and PDF files are allowed.',
        variant: 'destructive',
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: 'File too large',
        description: 'Maximum file size is 5MB.',
        variant: 'destructive',
      });
      return;
    }
    setAttachment(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.95 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="fixed bottom-20 lg:bottom-6 right-2 sm:right-4 lg:right-6 z-[60] w-[94vw] sm:w-[390px] h-[550px] max-h-[82vh] bg-card/95 backdrop-blur-xl border border-border/70 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-border/50 bg-muted/40 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                360
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-foreground">DATA360 Support</span>
                <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium px-1.5 py-0.2 rounded-full">
                  Online
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">Typically replies in minutes</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={onClose}
              aria-label="Minimize chat"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={onClose}
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Guest View Notice */}
        {!user ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <Headphones className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground text-sm">Need help with an order?</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-[260px]">
                Please log in to use on-site chat, or message our team directly on WhatsApp.
              </p>
            </div>
            <div className="flex flex-col gap-2 w-full max-w-[220px]">
              <Button asChild size="sm" className="w-full">
                <a href="/auth">Log In to Chat</a>
              </Button>
              {supportWhatsAppUrl && (
                <Button asChild variant="outline" size="sm" className="w-full gap-2">
                  <a href={supportWhatsAppUrl} target="_blank" rel="noreferrer">
                    <MessageSquare className="w-4 h-4 text-[#25D366]" /> Chat on WhatsApp
                  </a>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
              {loading ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading conversation…
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center p-4 space-y-2">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <LifeBuoy className="w-5 h-5" />
                  </div>
                  <h4 className="font-semibold text-xs text-foreground">How can we help you?</h4>
                  <p className="text-[11px] text-muted-foreground max-w-[220px]">
                    Send us your question. If it is about a delayed or failed order, please include your Order ID.
                  </p>
                </div>
              ) : (
                messages.map((m, index) => {
                  const isAdmin = m.sender_role === 'admin';
                  const date = new Date(m.created_at);
                  const showDateDivider =
                    index === 0 ||
                    new Date(messages[index - 1].created_at).toDateString() !== date.toDateString();

                  let dateLabel = format(date, 'MMM d, yyyy');
                  if (isToday(date)) dateLabel = 'Today';
                  else if (isYesterday(date)) dateLabel = 'Yesterday';

                  return (
                    <div key={m.id} className="space-y-2">
                      {showDateDivider && (
                        <div className="flex items-center justify-center my-2">
                          <span className="text-[10px] text-muted-foreground/80 bg-muted/60 px-2 py-0.5 rounded-full border border-border/40">
                            {dateLabel}
                          </span>
                        </div>
                      )}
                      <div className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}>
                        <div
                          className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                            isAdmin
                              ? 'bg-muted/80 text-foreground border border-border/40 rounded-tl-sm'
                              : 'bg-primary text-primary-foreground rounded-tr-sm shadow-sm'
                          }`}
                        >
                          {isAdmin && (
                            <div className="text-[10px] font-bold text-primary mb-1 uppercase tracking-wider">
                              Support
                            </div>
                          )}
                          {m.message && m.message !== '[Attachment]' && (
                            <p className="whitespace-pre-wrap break-words">{m.message}</p>
                          )}
                          {m.attachment_url && (
                            <div className="mt-2">
                              <AttachmentRenderer url={m.attachment_url} compact />
                            </div>
                          )}
                          <div
                            className={`text-[9px] mt-1 text-right ${
                              isAdmin ? 'text-muted-foreground' : 'text-primary-foreground/70'
                            }`}
                          >
                            {format(date, 'HH:mm')}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Attachment preview if selected */}
            {attachment && (
              <div className="px-3 py-1.5 bg-muted/40 border-t border-border/40 flex items-center justify-between text-xs">
                <span className="truncate max-w-[240px] text-muted-foreground">
                  📎 {attachment.name}
                </span>
                <button
                  onClick={() => setAttachment(null)}
                  className="text-muted-foreground hover:text-destructive p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Input Footer */}
            <div className="p-2.5 border-t border-border/50 bg-background/80 backdrop-blur flex items-center gap-2">
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleFileSelect}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                onClick={() => fileInputRef.current?.click()}
                title="Attach picture or receipt"
              >
                <Paperclip className="w-4 h-4" />
              </Button>
              <input
                type="text"
                placeholder="Type your message…"
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                className="flex-1 bg-muted/40 border border-border/60 rounded-xl px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/60"
              />
              <Button
                type="button"
                size="icon"
                className="h-8 w-8 shrink-0 rounded-xl"
                disabled={(!inputText.trim() && !attachment) || sending}
                onClick={handleSend}
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          </>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
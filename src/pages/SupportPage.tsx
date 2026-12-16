import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { AttachmentRenderer } from '@/components/support/AttachmentRenderer';
import { useToast } from '@/hooks/use-toast';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '@/components/ui/alert-dialog';
import {
  Loader2, ArrowLeft, Send, LifeBuoy, MoreVertical, Trash2, Paperclip, Check, CheckCheck, X
} from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { useNavigate } from 'react-router-dom';

interface Message {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_role: string;
  message: string;
  attachment_url: string | null;
  created_at: string;
  read_at: string | null;
}

function formatDateDivider(dateStr: string) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEEE, MMM d, yyyy');
}

export default function SupportPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [ticketId, setTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const customerIdRef = useRef<string | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isNearBottomRef = useRef(true);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    if (smooth) {
      try {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      } catch {
        el.scrollTop = el.scrollHeight;
      }
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const forceScrollToBottom = useCallback((smooth = false) => {
    scrollToBottom(smooth);
    const raf = requestAnimationFrame(() => {
      scrollToBottom(smooth);
      requestAnimationFrame(() => scrollToBottom(smooth));
    });
    const t1 = setTimeout(() => scrollToBottom(smooth), 60);
    const t2 = setTimeout(() => scrollToBottom(smooth), 180);
    const t3 = setTimeout(() => scrollToBottom(smooth), 350);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [scrollToBottom]);

  const handleScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceToBottom < 80;
  }, []);

  useEffect(() => {
    if (!user?.id) return;

    let isMounted = true;
    customerIdRef.current = user.id;

    async function loadActiveChat() {
      setLoading(true);
      try {
        const { data: tickets, error: ticketErr } = await supabase
          .from('support_tickets')
          .select('id, status, created_at')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1);

        if (ticketErr) throw ticketErr;

        if (tickets && tickets.length > 0) {
          const activeTicket = tickets[0];
          if (isMounted) setTicketId(activeTicket.id);

          const { data: msgs, error: msgsErr } = await supabase
            .from('support_messages')
            .select('*')
            .eq('ticket_id', activeTicket.id)
            .order('created_at', { ascending: true });

          if (msgsErr) throw msgsErr;
          if (isMounted) {
            setMessages(msgs || []);
            forceScrollToBottom();
          }
        } else {
          if (isMounted) {
            setTicketId(null);
            setMessages([]);
          }
        }
      } catch (err: any) {
        console.error('Failed to load support chat:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadActiveChat();

    return () => {
      isMounted = false;
    };
  }, [user?.id, forceScrollToBottom]);

  useEffect(() => {
    if (!ticketId) return;

    const channel = supabase
      .channel(`support_realtime_${ticketId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `ticket_id=eq.${ticketId}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages((prev) => {
            const clean = prev.filter(
              (m) =>
                m.id !== newMsg.id &&
                !(
                  m.id.startsWith('temp-') &&
                  m.message === newMsg.message &&
                  m.sender_role === newMsg.sender_role
                )
            );
            return [...clean, newMsg];
          });
          if (isNearBottomRef.current || newMsg.sender_role === 'customer') {
            forceScrollToBottom(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticketId, forceScrollToBottom]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = replyText.trim();
    if ((!text && !attachment) || sending || !user?.id) return;

    setSending(true);
    let activeTicketId = ticketId;

    try {
      if (!activeTicketId) {
        const { data: newTicket, error: createTicketErr } = await supabase
          .from('support_tickets')
          .insert({
            customer_id: user.id,
            subject: text.slice(0, 60) || 'Customer Inquiry',
            message: text || 'Support inquiry started',
            status: 'open',
            priority: 'medium',
            category: 'general',
          })
          .select('id')
          .single();

        if (createTicketErr) throw createTicketErr;
        activeTicketId = newTicket.id;
        setTicketId(activeTicketId);
      }

      let attachmentUrl: string | null = null;
      if (attachment) {
        const ext = attachment.name.split('.').pop() || 'dat';
        const fileName = `${user.id}/${activeTicketId}/${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('support-attachments')
          .upload(fileName, attachment);

        if (uploadErr) throw uploadErr;
        const { data: pubData } = supabase.storage
          .from('support-attachments')
          .getPublicUrl(fileName);
        attachmentUrl = pubData.publicUrl;
      }

      const tempId = `temp-${Date.now()}`;
      const optimisticMsg: Message = {
        id: tempId,
        ticket_id: activeTicketId,
        sender_id: user.id,
        sender_role: 'customer',
        message: text,
        attachment_url: attachmentUrl,
        created_at: new Date().toISOString(),
        read_at: null,
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      setReplyText('');
      setAttachment(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      forceScrollToBottom(true);

      const { data: insertedMsg, error: sendErr } = await supabase
        .from('support_messages')
        .insert({
          ticket_id: activeTicketId,
          sender_id: user.id,
          sender_role: 'customer',
          message: text || '[Attachment]',
          attachment_url: attachmentUrl,
        })
        .select('*')
        .single();

      if (sendErr) throw sendErr;

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? (insertedMsg as Message) : m))
      );

      await supabase
        .from('support_tickets')
        .update({
          status: 'open',
          updated_at: new Date().toISOString(),
        })
        .eq('id', activeTicketId);

    } catch (err: any) {
      console.error('Error sending message:', err);
      toast({
        title: 'Could not send message',
        description: err.message || 'Please check your connection and try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const handleClearHistory = async () => {
    if (!ticketId || deleting) return;
    setDeleting(true);
    try {
      await supabase.from('support_messages').delete().eq('ticket_id', ticketId);
      await supabase.from('support_tickets').delete().eq('id', ticketId);
      setTicketId(null);
      setMessages([]);
      setDeleteDialogOpen(false);
      toast({
        title: 'Chat cleared',
        description: 'Your conversation history has been cleared.',
      });
    } catch (err: any) {
      console.error('Error clearing chat:', err);
      toast({
        title: 'Error',
        description: 'Failed to clear chat history.',
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setReplyText(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const groupedMessages = useMemo(() => {
    const groups: { dateLabel: string; items: Message[] }[] = [];
    messages.forEach((msg) => {
      const label = formatDateDivider(msg.created_at);
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && lastGroup.dateLabel === label) {
        lastGroup.items.push(msg);
      } else {
        groups.push({ dateLabel: label, items: [msg] });
      }
    });
    return groups;
  }, [messages]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground overflow-hidden font-sans select-none">
      {/* Header */}
      <header className="h-14 shrink-0 bg-card border-b border-border/60 px-3 sm:px-4 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/dashboard')}
            className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full shrink-0 -ml-1"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>

          <div className="relative shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary font-bold text-xs sm:text-sm shadow-xs">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
          </div>

          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-foreground truncate flex items-center gap-2">
              DATA360 Support
            </h1>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium leading-none">
              Online
            </p>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full"
            >
              <MoreVertical className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 bg-popover border-border text-popover-foreground shadow-md">
            <DropdownMenuItem
              onClick={() => setDeleteDialogOpen(true)}
              className="text-rose-600 dark:text-rose-400 focus:text-rose-500 focus:bg-rose-500/10 cursor-pointer text-xs gap-2"
            >
              <Trash2 className="w-4 h-4" />
              Delete Messages
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {/* Messages Scroll Area */}
      <main
        ref={messagesContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 space-y-3 bg-slate-50/70 dark:bg-card/40 overscroll-contain"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, rgba(0,0,0,0.03) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3 text-primary">
              <LifeBuoy className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-foreground">Welcome to DATA360 Support</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              How can we help you today? Send a message to start chatting with an agent.
            </p>
          </div>
        ) : (
          groupedMessages.map((group) => (
            <div key={group.dateLabel} className="space-y-2">
              {group.dateLabel && (
                <div className="flex justify-center my-3">
                  <span className="px-2.5 py-0.5 rounded-md bg-muted/80 border border-border/60 text-[11px] font-medium text-muted-foreground shadow-xs">
                    {group.dateLabel}
                  </span>
                </div>
              )}

              {group.items.map((msg) => {
                const isCustomer = msg.sender_role === 'customer';

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`relative max-w-[85%] sm:max-w-[70%] rounded-2xl px-3 py-2 text-xs sm:text-[13px] leading-relaxed shadow-xs ${
                        isCustomer
                          ? 'bg-blue-600 text-white rounded-tr-xs'
                          : 'bg-white dark:bg-card text-foreground border border-border/80 shadow-xs rounded-tl-xs'
                      }`}
                    >
                      {msg.attachment_url && (
                        <div className="mb-2">
                          <AttachmentRenderer url={msg.attachment_url} />
                        </div>
                      )}

                      {msg.message && msg.message !== '[Attachment]' && (
                        <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                      )}

                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-muted-foreground/80">
                        <span>{format(new Date(msg.created_at), 'h:mm a')}</span>
                        {isCustomer && (
                          <span>
                            {msg.id.startsWith('temp-') ? (
                              <span className="opacity-50">...</span>
                            ) : msg.read_at ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </main>

      {/* Composer */}
      <footer className="shrink-0 bg-card border-t border-border/60 p-2 sm:p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {attachment && (
          <div className="mb-2 px-2.5 py-1.5 bg-muted rounded-lg flex items-center justify-between text-xs border border-border">
            <span className="truncate max-w-[200px] text-foreground font-mono">
              {attachment.name}
            </span>
            <button
              onClick={() => setAttachment(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSendMessage} className="flex items-end gap-1.5 sm:gap-2">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/*,.pdf,.doc,.docx"
            onChange={(e) => {
              if (e.target.files?.[0]) setAttachment(e.target.files[0]);
            }}
          />

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip className="w-5 h-5" />
          </Button>

          <Textarea
            ref={textareaRef}
            value={replyText}
            onChange={handleTextareaInput}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            rows={1}
            className="min-h-[42px] max-h-[120px] resize-none py-2.5 px-3.5 rounded-2xl bg-muted/40 border border-border/60 text-foreground placeholder:text-muted-foreground text-xs sm:text-[13px] focus-visible:ring-1 focus-visible:ring-primary leading-relaxed"
          />

          <Button
            type="submit"
            disabled={(!replyText.trim() && !attachment) || sending}
            size="icon"
            className="h-10 w-10 shrink-0 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs disabled:opacity-40"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </form>
      </footer>

      {/* Clear Chat Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="max-w-[340px] rounded-2xl bg-card border-border text-foreground shadow-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-semibold">
              Delete Message History?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              This will clear your messages from your view.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2 justify-end">
            <AlertDialogCancel
              disabled={deleting}
              className="text-xs h-9 mt-0 bg-transparent border-border text-muted-foreground hover:bg-muted"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearHistory}
              disabled={deleting}
              className="text-xs h-9 bg-rose-600 hover:bg-rose-700 text-white"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

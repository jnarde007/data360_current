import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Send, Paperclip, Loader2, ArrowLeft, Headphones, MessageSquare, Check, CheckCheck
} from 'lucide-react';
import { AttachmentRenderer } from '@/components/support/AttachmentRenderer';
import { useToast } from '@/hooks/use-toast';
import { format, isToday, isYesterday } from 'date-fns';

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

interface FloatingSupportChatProps {
  open: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
}

export function FloatingSupportChat({ open, onClose, onUnreadChange }: FloatingSupportChatProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [ticket, setTicket] = useState<{ id: string; short_id: string; status: string } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback((smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Check for existing active ticket on load (DO NOT create one if missing)
  const initChat = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('id, short_id, status')
        .eq('customer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) throw error;

      const currentTicket = data && data.length > 0 ? data[0] : null;
      setTicket(currentTicket);

      if (currentTicket) {
        const { data: msgs, error: msgErr } = await supabase
          .from('support_messages')
          .select('*')
          .eq('ticket_id', currentTicket.id)
          .order('created_at', { ascending: true });

        if (!msgErr && msgs) {
          setMessages(msgs as any);

          if (open) {
            supabase
              .rpc('mark_support_messages_read', { p_ticket_id: currentTicket.id })
              .then(() => onUnreadChange?.(0))
              .catch(() => {});
          } else {
            const unread = msgs.filter(m => m.sender_role === 'admin' && !(m as any).is_read).length;
            onUnreadChange?.(unread);
          }
        }
      } else {
        setMessages([]);
        onUnreadChange?.(0);
      }
    } catch (err) {
      console.error('Error loading chat session:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id, open, onUnreadChange]);

  useEffect(() => {
    if (open) {
      initChat();
    }
  }, [open, initChat]);

  // Realtime subscription for incoming admin replies
  useEffect(() => {
    if (!ticket?.id) return;

    const channel = supabase
      .channel(`customer-chat-${ticket.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `ticket_id=eq.${ticket.id}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages(prev => {
            if (prev.some(m => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });

          if (open) {
            supabase
              .rpc('mark_support_messages_read', { p_ticket_id: ticket.id })
              .then(() => onUnreadChange?.(0))
              .catch(() => {});
            setTimeout(() => scrollToBottom(true), 100);
          } else if (newMsg.sender_role === 'admin') {
            onUnreadChange?.(1);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticket?.id, open, onUnreadChange, scrollToBottom]);

  useEffect(() => {
    if (open && messages.length > 0) {
      setTimeout(() => scrollToBottom(false), 50);
    }
  }, [open, messages.length, scrollToBottom]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if ((!trimmed && !attachment) || sending || !user?.id) return;

    setSending(true);
    let attachmentUrl: string | null = null;

    try {
      if (attachment) {
        setUploading(true);
        const ext = attachment.name.split('.').pop();
        const path = `${user.id}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('support-attachments')
          .upload(path, attachment);
        if (upErr) throw upErr;

        const { data: pubData } = supabase.storage
          .from('support-attachments')
          .getPublicUrl(path);
        attachmentUrl = pubData.publicUrl;
      }

      let activeTicket = ticket;

      // Lazy creation: Create ticket ONLY when customer actually sends their first message
      if (!activeTicket) {
        const { data: newTicket, error: createErr } = await supabase
          .from('support_tickets')
          .insert({
            customer_id: user.id,
            subject: 'Live Support Chat',
            category: 'General',
            message: trimmed.slice(0, 100) || 'Support inquiry',
            priority: 'medium',
            status: 'open',
          } as any)
          .select('id, short_id, status')
          .single();

        if (createErr) throw createErr;
        activeTicket = newTicket;
        setTicket(newTicket);
      } else if (activeTicket.status === 'resolved' || activeTicket.status === 'closed') {
        // Automatically reopen if customer was resolved
        await supabase
          .from('support_tickets')
          .update({ status: 'open', updated_at: new Date().toISOString() })
          .eq('id', activeTicket.id);
        activeTicket = { ...activeTicket, status: 'open' };
        setTicket(activeTicket);
      }

      const tempId = `temp-${Date.now()}`;
      const optimisticMsg: Message = {
        id: tempId,
        ticket_id: activeTicket.id,
        sender_id: user.id,
        sender_role: 'customer',
        message: trimmed || (attachmentUrl ? 'Attachment sent' : ''),
        attachment_url: attachmentUrl,
        created_at: new Date().toISOString(),
        read_at: null,
      };

      setMessages(prev => [...prev, optimisticMsg]);
      setText('');
      setAttachment(null);
      setTimeout(() => scrollToBottom(true), 50);

      const { data: savedMsg, error: sendErr } = await supabase
        .from('support_messages')
        .insert({
          ticket_id: activeTicket.id,
          sender_id: user.id,
          sender_role: 'customer',
          message: trimmed || (attachmentUrl ? 'Attachment sent' : ''),
          attachment_url: attachmentUrl,
        })
        .select()
        .single();

      if (sendErr) throw sendErr;

      setMessages(prev => prev.map(m => (m.id === tempId ? (savedMsg as Message) : m)));
    } catch (err: any) {
      console.error('Error sending message:', err);
      toast({
        title: 'Error sending message',
        description: err.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
      setUploading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-end justify-end pointer-events-none p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.96 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="pointer-events-auto w-full sm:w-[380px] h-[92vh] sm:h-[560px] max-h-[92vh] bg-background border border-border/60 sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/40 bg-card/80 backdrop-blur-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">DATA360 Support</p>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <p className="text-[11px] text-muted-foreground">Typically replies in minutes</p>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Messages Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/20">
          {loading ? (
            <div className="h-full flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                <MessageSquare className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-foreground">How can we help you today?</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-[240px]">
                Type your message below to start chatting directly with our support team.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isMe = m.sender_role === 'customer';
              return (
                <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs break-words ${
                      isMe
                        ? 'bg-primary text-primary-foreground rounded-br-xs'
                        : 'bg-card border border-border/40 text-foreground rounded-bl-xs'
                    }`}
                  >
                    {m.message}
                    {m.attachment_url && (
                      <div className="mt-2">
                        <AttachmentRenderer url={m.attachment_url} />
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-1 px-1">
                    {format(new Date(m.created_at), 'h:mm a')}
                  </span>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Attachment preview */}
        {attachment && (
          <div className="px-3 py-1.5 bg-muted/50 border-t border-border/40 flex items-center justify-between text-xs">
            <span className="truncate max-w-[240px] text-muted-foreground">📎 {attachment.name}</span>
            <button
              onClick={() => setAttachment(null)}
              className="text-muted-foreground hover:text-destructive"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Footer Composer */}
        <div className="p-3 border-t border-border/40 bg-card/60 flex items-end gap-2">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/*,application/pdf"
            onChange={(e) => {
              if (e.target.files?.[0]) setAttachment(e.target.files[0]);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-full transition-colors"
          >
            <Paperclip className="w-4 h-4" />
          </button>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Type your message..."
            rows={1}
            className="flex-1 max-h-24 resize-none bg-muted/40 border border-border/40 rounded-xl px-3 py-2 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
          />
          <button
            onClick={handleSend}
            disabled={(!text.trim() && !attachment) || sending}
            className="p-2 bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 rounded-full transition-colors"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

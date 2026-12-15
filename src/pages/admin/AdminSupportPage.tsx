import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AdminLayout } from '@/components/AdminLayout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { AttachmentRenderer } from '@/components/support/AttachmentRenderer';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '@/components/ui/alert-dialog';
import {
  Loader2, ArrowLeft, Send, LifeBuoy, MoreVertical, Trash2, Paperclip,
  Check, CheckCheck, X, Search, CheckCircle2, RotateCcw, ExternalLink
} from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { useNavigate, useSearchParams } from 'react-router-dom';

interface CustomerThread {
  ticketId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  status: string;
}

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
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'MMM d, yyyy');
}

export default function AdminSupportPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [threads, setThreads] = useState<CustomerThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'resolved'>('all');

  const [attachment, setAttachment] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isNearBottomRef = useRef(true);

  const scrollToBottom = useCallback((smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  const fetchThreads = useCallback(async () => {
    try {
      const { data: tickets, error } = await supabase
        .from('support_tickets')
        .select('id, customer_id, updated_at, admin_cleared_at, message, created_at, status')
        .order('updated_at', { ascending: false });

      if (error) throw error;
      if (!tickets || tickets.length === 0) {
        setThreads([]);
        setLoading(false);
        return;
      }

      const customerIds = [...new Set(tickets.map((t) => t.customer_id).filter(Boolean))];

      const [{ data: customersData }, { data: allMessages }] = await Promise.all([
        supabase
          .from('customers')
          .select('id, full_name, email, phone, username')
          .in('id', customerIds),
        supabase
          .from('support_messages')
          .select('id, ticket_id, message, created_at, sender_role, read_at')
          .in('ticket_id', tickets.map((t) => t.id))
          .order('created_at', { ascending: false }),
      ]);

      const customerMap = new Map((customersData || []).map((c) => [c.id, c]));
      const ticketMessagesMap = new Map<string, any[]>();
      (allMessages || []).forEach((m) => {
        const list = ticketMessagesMap.get(m.ticket_id) || [];
        list.push(m);
        ticketMessagesMap.set(m.ticket_id, list);
      });

      const threadList: CustomerThread[] = [];

      tickets.forEach((ticket) => {
        const cust = customerMap.get(ticket.customer_id);
        const ticketMsgs = ticketMessagesMap.get(ticket.id) || [];

        const clearedAt = ticket.admin_cleared_at ? new Date(ticket.admin_cleared_at).getTime() : 0;
        const validMsgs = ticketMsgs.filter((m) => new Date(m.created_at).getTime() > clearedAt);

        // GHOST FILTER: Ignore abandoned sessions with zero messages
        const isGhost = validMsgs.length === 0 && (ticket.message === 'Chat session started' || !ticket.message);
        if (isGhost) return;

        const latestMsg = validMsgs[0];
        const unreadCount = validMsgs.filter(
          (m) => m.sender_role === 'customer' && !m.read_at
        ).length;

        const resolvedName =
          cust?.full_name?.trim() || cust?.username || cust?.email?.split('@')[0] || 'Customer';
        const resolvedEmail = cust?.email || 'No email';
        const resolvedPhone = cust?.phone || undefined;

        threadList.push({
          ticketId: ticket.id,
          customerId: ticket.customer_id,
          customerName: resolvedName,
          customerEmail: resolvedEmail,
          customerPhone: resolvedPhone,
          lastMessage: latestMsg?.message || ticket.message || 'Support inquiry',
          lastMessageTime: latestMsg?.created_at || ticket.updated_at || ticket.created_at,
          unreadCount,
          status: ticket.status || 'open',
        });
      });

      threadList.sort(
        (a, b) => new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime()
      );

      setThreads(threadList);

      if (!activeTicketId && threadList.length > 0 && window.innerWidth >= 768) {
        setActiveTicketId(threadList[0].ticketId);
      }
    } catch (err: any) {
      console.error('Error fetching support threads:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTicketId]);

  const fetchMessages = useCallback(async (ticketId: string) => {
    setLoadingMessages(true);
    try {
      const { data: ticket } = await supabase
        .from('support_tickets')
        .select('admin_cleared_at')
        .eq('id', ticketId)
        .maybeSingle();

      const { data, error } = await supabase
        .from('support_messages')
        .select('*')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      let valid = (data || []) as Message[];
      if (ticket?.admin_cleared_at) {
        const clearedTime = new Date(ticket.admin_cleared_at).getTime();
        valid = valid.filter((m) => new Date(m.created_at).getTime() > clearedTime);
      }

      setMessages(valid);

      // Auto mark read
      supabase
        .rpc('mark_support_messages_read', { p_ticket_id: ticketId })
        .then(() => {
          setThreads((prev) =>
            prev.map((t) => (t.ticketId === ticketId ? { ...t, unreadCount: 0 } : t))
          );
        })
        .catch(() => {});
    } catch (err: any) {
      console.error('Error fetching messages:', err);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  useEffect(() => {
    if (activeTicketId) {
      fetchMessages(activeTicketId);
    }
  }, [activeTicketId, fetchMessages]);

  // Realtime subscription for active chat
  useEffect(() => {
    if (!activeTicketId) return;

    const channel = supabase
      .channel(`admin-chat-live-${activeTicketId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `ticket_id=eq.${activeTicketId}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });

          if (newMsg.sender_role === 'customer') {
            supabase
              .rpc('mark_support_messages_read', { p_ticket_id: activeTicketId })
              .catch(() => {});
          }

          setThreads((prev) =>
            prev.map((t) =>
              t.ticketId === activeTicketId
                ? {
                    ...t,
                    lastMessage: newMsg.message || 'Attachment sent',
                    lastMessageTime: newMsg.created_at,
                    unreadCount: 0,
                    status: 'open',
                  }
                : t
            )
          );

          setTimeout(() => scrollToBottom(true), 80);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeTicketId, scrollToBottom]);

  const activeThread = useMemo(
    () => threads.find((t) => t.ticketId === activeTicketId),
    [threads, activeTicketId]
  );

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      const matchSearch =
        t.customerName.toLowerCase().includes(search.toLowerCase()) ||
        t.customerEmail.toLowerCase().includes(search.toLowerCase()) ||
        (t.customerPhone && t.customerPhone.includes(search));

      const matchFilter =
        filter === 'all'
          ? true
          : filter === 'unread'
          ? t.unreadCount > 0
          : t.status === 'resolved';

      return matchSearch && matchFilter;
    });
  }, [threads, search, filter]);

  // Handle Mark Resolved / Reopen
  const handleToggleResolve = async () => {
    if (!activeTicketId || !activeThread || updatingStatus) return;
    const nextStatus = activeThread.status === 'resolved' ? 'open' : 'resolved';
    setUpdatingStatus(true);

    try {
      const { error } = await supabase
        .from('support_tickets')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', activeTicketId);

      if (error) throw error;

      setThreads((prev) =>
        prev.map((t) => (t.ticketId === activeTicketId ? { ...t, status: nextStatus } : t))
      );

      toast({
        title: nextStatus === 'resolved' ? 'Conversation Resolved' : 'Conversation Reopened',
        description:
          nextStatus === 'resolved'
            ? 'Ticket moved to Resolved tab. New customer messages will reopen it automatically.'
            : 'Ticket is now active.',
      });
    } catch (err: any) {
      toast({
        title: 'Failed to update status',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendMessage = async () => {
    const text = replyText.trim();
    if ((!text && !attachment) || !activeTicketId || !user?.id || sending) return;

    setSending(true);
    let attachmentUrl: string | null = null;

    try {
      if (attachment) {
        setUploading(true);
        const ext = attachment.name.split('.').pop();
        const path = `admin/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('support-attachments')
          .upload(path, attachment);
        if (upErr) throw upErr;

        const { data: pubData } = supabase.storage
          .from('support-attachments')
          .getPublicUrl(path);
        attachmentUrl = pubData.publicUrl;
      }

      const tempId = `temp-${Date.now()}`;
      const optimisticMsg: Message = {
        id: tempId,
        ticket_id: activeTicketId,
        sender_id: user.id,
        sender_role: 'admin',
        message: text || (attachmentUrl ? 'Attachment sent' : ''),
        attachment_url: attachmentUrl,
        created_at: new Date().toISOString(),
        read_at: null,
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      setReplyText('');
      setAttachment(null);
      setTimeout(() => scrollToBottom(true), 50);

      const { data: insertedMsg, error: sendErr } = await supabase
        .from('support_messages')
        .insert({
          ticket_id: activeTicketId,
          sender_id: user.id,
          sender_role: 'admin',
          message: text || (attachmentUrl ? 'Attachment sent' : ''),
          attachment_url: attachmentUrl,
        })
        .select()
        .single();

      if (sendErr) throw sendErr;

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? (insertedMsg as Message) : m))
      );

      setThreads((prev) =>
        prev.map((t) =>
          t.ticketId === activeTicketId
            ? {
                ...t,
                lastMessage: text || (attachmentUrl ? 'Attachment sent' : ''),
                lastMessageTime: new Date().toISOString(),
              }
            : t
        )
      );
    } catch (err: any) {
      console.error('Send error:', err);
      toast({
        title: 'Error sending reply',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setSending(false);
      setUploading(false);
    }
  };

  const handleClearHistory = async () => {
    if (!activeTicketId) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from('support_tickets')
        .update({ admin_cleared_at: new Date().toISOString() })
        .eq('id', activeTicketId);

      if (error) throw error;

      setMessages([]);
      setThreads((prev) =>
        prev.map((t) =>
          t.ticketId === activeTicketId ? { ...t, lastMessage: 'Cleared by admin', unreadCount: 0 } : t
        )
      );

      toast({ title: 'Chat cleared from admin view' });
      setDeleteDialogOpen(false);
    } catch (err: any) {
      toast({ title: 'Failed to clear chat', description: err.message, variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout>
      <div className="h-[calc(100vh-4.25rem)] -m-4 sm:-m-6 flex bg-background overflow-hidden select-none">
        {/* Left Sidebar (Thread List) */}
        <aside
          className={`${
            activeTicketId ? 'hidden md:flex' : 'flex'
          } w-full md:w-80 lg:w-96 flex-col border-r border-border/40 bg-card/60 shrink-0`}
        >
          {/* Search & Tabs */}
          <div className="p-3 border-b border-border/40 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search customers or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-muted/50 border border-border/40 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="flex gap-1.5 text-xs">
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                  filter === 'all'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilter('unread')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                  filter === 'unread'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground'
                }`}
              >
                Unread
              </button>
              <button
                onClick={() => setFilter('resolved')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                  filter === 'resolved'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground'
                }`}
              >
                Resolved
              </button>
            </div>
          </div>

          {/* Thread List */}
          <div className="flex-1 overflow-y-auto divide-y divide-border/20">
            {loading ? (
              <div className="p-8 text-center">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" />
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No conversations found.
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = t.ticketId === activeTicketId;
                const initials = t.customerName.slice(0, 2).toUpperCase();

                return (
                  <button
                    key={t.ticketId}
                    onClick={() => setActiveTicketId(t.ticketId)}
                    className={`w-full text-left p-3 flex items-start gap-3 transition-colors ${
                      isSelected
                        ? 'bg-primary/10 border-l-2 border-primary'
                        : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-primary/15 text-primary font-semibold text-xs flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {t.customerName}
                        </p>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {format(new Date(t.lastMessageTime), 'h:mm a')}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {t.lastMessage}
                      </p>
                      {t.customerPhone && (
                        <p className="text-[10px] text-muted-foreground/80 mt-0.5 font-mono">
                          {t.customerPhone}
                        </p>
                      )}
                    </div>
                    {t.unreadCount > 0 && (
                      <span className="w-4 h-4 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shrink-0">
                        {t.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Panel (Chat Conversation) */}
        <section
          className={`${
            activeTicketId ? 'flex' : 'hidden md:flex'
          } flex-1 flex-col bg-card/30 overflow-hidden`}
        >
          {activeThread ? (
            <>
              {/* Header */}
              <header className="px-4 py-3 border-b border-border/40 bg-card/80 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setActiveTicketId(null)}
                    className="md:hidden text-muted-foreground hover:text-foreground p-1"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="w-9 h-9 rounded-full bg-primary/15 text-primary font-semibold text-xs flex items-center justify-center">
                    {activeThread.customerName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {activeThread.customerName}
                      </p>
                      {activeThread.status === 'resolved' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-muted text-muted-foreground">
                          Resolved
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-500/15 text-emerald-600">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {activeThread.customerEmail}
                      {activeThread.customerPhone && ` • ${activeThread.customerPhone}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleToggleResolve}
                    disabled={updatingStatus}
                    className={`h-8 gap-1.5 text-xs ${
                      activeThread.status === 'resolved'
                        ? 'text-muted-foreground hover:bg-muted'
                        : 'text-emerald-600 border-emerald-600/30 hover:bg-emerald-500/10'
                    }`}
                  >
                    {activeThread.status === 'resolved' ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </>
                    )}
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem
                        onClick={() => navigate(`/admin/customers/${activeThread.customerId}`)}
                        className="text-xs gap-2"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> View Customer Profile
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setDeleteDialogOpen(true)}
                        className="text-xs gap-2 text-destructive focus:text-destructive"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Clear History
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </header>

              {/* Resolved notice banner */}
              {activeThread.status === 'resolved' && (
                <div className="bg-muted/40 border-b border-border/30 px-4 py-2 text-center text-xs text-muted-foreground">
                  This conversation is marked as resolved. New messages from the customer will automatically reopen it.
                </div>
              )}

              {/* Messages Body */}
              <div
                ref={messagesContainerRef}
                className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/15"
              >
                {loadingMessages ? (
                  <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                    <LifeBuoy className="w-10 h-10 mb-2 opacity-30 text-primary" />
                    <p className="text-sm font-medium text-foreground">No messages in this chat</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Type below to send a reply to {activeThread.customerName}.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMe = m.sender_role === 'admin';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs break-words ${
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

              {/* Attachment Preview */}
              {attachment && (
                <div className="px-3 py-1.5 bg-muted/50 border-t border-border/40 flex items-center justify-between text-xs">
                  <span className="truncate max-w-[240px] text-muted-foreground">
                    📎 {attachment.name}
                  </span>
                  <button
                    onClick={() => setAttachment(null)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Footer Composer */}
              <footer className="p-3 border-t border-border/40 bg-card/70 flex items-end gap-2">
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
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={`Reply to ${activeThread.customerName}...`}
                  rows={1}
                  className="flex-1 max-h-24 resize-none bg-muted/40 border border-border/40 rounded-xl px-3 py-2 text-xs focus:outline-hidden focus:ring-1 focus:ring-primary"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={(!replyText.trim() && !attachment) || sending}
                  className="p-2 bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 rounded-full transition-colors"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </footer>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
              <LifeBuoy className="w-12 h-12 mb-3 opacity-20 text-primary" />
              <p className="text-sm font-semibold text-foreground">Select a conversation</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                Pick a customer thread from the left sidebar to read messages and reply.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Clear Chat History Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="max-w-[340px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-semibold">
              Clear Conversation History?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              This will clear this customer's messages from your admin view.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2 justify-end">
            <AlertDialogCancel disabled={deleting} className="text-xs h-9 mt-0">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearHistory}
              disabled={deleting}
              className="text-xs h-9 bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              {deleting ? 'Clearing...' : 'Clear'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

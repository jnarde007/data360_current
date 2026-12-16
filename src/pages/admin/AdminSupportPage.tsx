import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AdminLayout } from '@/components/AdminLayout';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeRefresh } from '@/hooks/use-realtime-refresh';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusBadge } from '@/components/StatusBadge';
import { Pagination } from '@/components/Pagination';
import { DateFilter, filterByDate, type DatePreset } from '@/components/DateFilter';
import { AttachmentRenderer } from '@/components/support/AttachmentRenderer';
import { useToast } from '@/hooks/use-toast';
import { formatGHS } from '@/lib/utils';
import {
  Loader2, ArrowLeft, Send, LifeBuoy, Search, X, Paperclip, FileText,
  Image as ImageIcon, Hash, AlertTriangle, Tag, User, Phone,
  Mail, Wallet, CheckCircle2, RotateCcw, ChevronDown, ChevronUp, ShoppingBag,
  Calendar
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { useSearchParams } from 'react-router-dom';

const PAGE_SIZE = 15;

interface Ticket {
  id: string;
  short_id: string;
  customer_id: string;
  subject: string;
  category: string;
  message: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
  related_order_id: string | null;
  related_wallet_transaction_id: string | null;
}

interface Message {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_role: string;
  message: string;
  attachment_url: string | null;
  created_at: string;
}

interface RecentOrder {
  id: string;
  short_id: string;
  network: string;
  bundle_size: string;
  recipient_phone: string;
  total_amount: number;
  status: string;
  created_at: string;
}

const priorityColors: Record<string, string> = {
  low: 'bg-muted text-muted-foreground',
  medium: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  high: 'bg-destructive/10 text-destructive border-destructive/20',
};

const CATEGORIES = ['All', 'Order delayed', 'Order failed', 'Wrong bundle received', 'Wallet top-up issue', 'Payment issue', 'Refund issue', 'Account issue', 'Other'];
const STATUSES = ['all', 'open', 'pending', 'resolved', 'closed'];
const PRIORITIES_FILTER = ['all', 'low', 'medium', 'high'];

const QUICK_REPLIES = [
  'We are checking this order with the provider right now.',
  'Your data bundle has been delivered successfully.',
  'Please confirm the recipient phone number.',
  'Your wallet balance has been credited accordingly.',
  'Issue resolved. Thank you for your patience!',
];

export default function AdminSupportPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customDate, setCustomDate] = useState<Date | undefined>(undefined);
  const [page, setPage] = useState(1);

  // Selected ticket & thread state
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  // Customer context & collapsible toggles
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerWalletBalance, setCustomerWalletBalance] = useState<number>(0);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [relatedOrderShortId, setRelatedOrderShortId] = useState<string | null>(null);

  // Collapsibles (closed by default)
  const [showDetails, setShowDetails] = useState(false);
  const [showOrders, setShowOrders] = useState(false);

  const [attachment, setAttachment] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const deepLinkedRef = useRef(false);

  const loadTickets = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      setTickets((data || []) as any);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTickets(); }, [loadTickets]);
  useRealtimeRefresh(['support_tickets' as any], loadTickets, 'admin-tickets-live');

  // Deep-link: auto-open ticket from ?ticket= param
  useEffect(() => {
    if (deepLinkedRef.current || loading || tickets.length === 0) return;
    const ticketParam = searchParams.get('ticket');
    if (!ticketParam) return;
    const match = tickets.find(t => t.id === ticketParam || t.short_id === ticketParam);
    if (match) {
      deepLinkedRef.current = true;
      openTicket(match);
      setSearchParams({}, { replace: true });
    }
  }, [tickets, loading, searchParams]);

  const filtered = useMemo(() => {
    return filterByDate(
      tickets.filter(t => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (search) {
          const q = search.toLowerCase();
          if (!t.short_id.toLowerCase().includes(q) && !t.subject.toLowerCase().includes(q)) return false;
        }
        return true;
      }),
      (t: Ticket) => t.created_at,
      datePreset, customDate
    );
  }, [tickets, statusFilter, categoryFilter, priorityFilter, search, datePreset, customDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const loadMessages = useCallback(async (ticketId: string) => {
    setMessagesLoading(true);
    try {
      const { data, error } = await supabase
        .from('support_messages')
        .select('*')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      setMessages((data || []) as any);
    } catch {
      // silent
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  const openTicket = async (ticket: Ticket) => {
    setSelectedTicket(ticket);
    setShowDetails(false);
    setShowOrders(false);
    loadMessages(ticket.id);

    // Fetch customer profile & balance
    const { data: customerData } = await supabase
      .from('customers')
      .select('full_name, email, phone, wallet_balance')
      .eq('id', ticket.customer_id)
      .maybeSingle();

    setCustomerName(customerData?.full_name || 'Customer');
    setCustomerEmail(customerData?.email || '');
    setCustomerPhone(customerData?.phone || '');
    setCustomerWalletBalance(Number(customerData?.wallet_balance || 0));

    // Fetch recent 3 orders for context
    const { data: ordersData } = await supabase
      .from('orders')
      .select('id, short_id, network, bundle_size, recipient_phone, total_amount, status, created_at')
      .eq('customer_id', ticket.customer_id)
      .order('created_at', { ascending: false })
      .limit(3);
    setRecentOrders((ordersData || []) as any);

    // Fetch related order short_id if linked
    if (ticket.related_order_id) {
      const { data: orderData } = await supabase
        .from('orders')
        .select('short_id')
        .eq('id', ticket.related_order_id)
        .maybeSingle();
      setRelatedOrderShortId(orderData?.short_id || null);
    } else {
      setRelatedOrderShortId(null);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!selectedTicket) return;
    const channel = supabase
      .channel(`admin-ticket-msgs-${selectedTicket.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'support_messages',
        filter: `ticket_id=eq.${selectedTicket.id}`,
      }, (payload) => {
        const msg = payload.new as any;
        setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedTicket?.id]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxSize = 5 * 1024 * 1024;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      toast({ title: 'Invalid file type', description: 'Only PNG, JPG, WebP, and PDF files are allowed.', variant: 'destructive' });
      return;
    }
    if (file.size > maxSize) {
      toast({ title: 'File too large', description: 'Maximum file size is 5MB.', variant: 'destructive' });
      return;
    }
    setAttachment(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const sendReply = async (textToSend?: string) => {
    const text = (textToSend ?? replyText).trim();
    if ((!text && !attachment) || !selectedTicket || !user) return;
    setSending(true);
    try {
      let attachmentUrl: string | null = null;
      if (attachment) {
        const ext = attachment.name.split('.').pop()?.toLowerCase() || 'bin';
        const path = `admin/${selectedTicket.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadErr } = await supabase.storage.from('support-attachments').upload(path, attachment);
        if (uploadErr) throw uploadErr;
        const { data: urlData } = supabase.storage.from('support-attachments').getPublicUrl(path);
        attachmentUrl = urlData.publicUrl;
      }
      const { error } = await supabase.from('support_messages').insert({
        ticket_id: selectedTicket.id,
        sender_id: user.id,
        sender_role: 'admin',
        message: text || (attachmentUrl ? '[Attachment]' : ''),
        attachment_url: attachmentUrl,
      } as any);
      if (error) throw error;
      setReplyText('');
      setAttachment(null);
      toast({ title: 'Reply sent', description: 'Your reply has been sent to the customer.' });
    } catch {
      toast({ title: 'Failed to send', description: 'Could not send your reply. Please try again.', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async (newStatus: string) => {
    if (!selectedTicket) return;
    await supabase.from('support_tickets').update({ status: newStatus } as any).eq('id', selectedTicket.id);
    setSelectedTicket(prev => prev ? { ...prev, status: newStatus } : null);
    loadTickets();
  };

  const toggleResolve = async () => {
    if (!selectedTicket) return;
    const isResolved = selectedTicket.status === 'resolved' || selectedTicket.status === 'closed';
    const nextStatus = isResolved ? 'open' : 'resolved';
    await changeStatus(nextStatus);
    toast({
      title: isResolved ? 'Ticket reopened' : 'Ticket resolved',
      description: isResolved ? `Ticket ${selectedTicket.short_id} has been reopened.` : `Ticket ${selectedTicket.short_id} is marked as resolved.`
    });
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setCategoryFilter('All');
    setPriorityFilter('all');
    setDatePreset('all');
    setCustomDate(undefined);
    setPage(1);
  };

  // ─── Ticket Detail View ───
  let threadView: JSX.Element | null = null;
  if (selectedTicket) {
    const customerInitial = customerName.charAt(0).toUpperCase() || 'C';
    const isResolved = selectedTicket.status === 'resolved' || selectedTicket.status === 'closed';

    threadView = (
      <div className="space-y-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => { setSelectedTicket(null); setRelatedOrderShortId(null); setAttachment(null); }}
          className="gap-1.5 lg:hidden -ml-1 text-xs"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Tickets
        </Button>

        {/* ── 1. Unified Header Card ── */}
        <Card className="overflow-hidden border-border/60 shadow-xs">
          <CardContent className="p-0">
            {/* Top decorative accent bar */}
            <div className="h-1 bg-gradient-to-r from-primary via-primary/50 to-transparent" />

            {/* Primary Header Row: ID, Subject, Status Dropdown, Resolve Toggle */}
            <div className="p-4 sm:p-5 pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-muted text-foreground border border-border/50">
                      {selectedTicket.short_id}
                    </span>
                    <StatusBadge status={selectedTicket.status} />
                  </div>
                  <h1 className="text-base sm:text-lg font-display font-bold text-foreground leading-snug break-words">
                    {selectedTicket.subject}
                  </h1>
                </div>

                {/* Controls: Status Dropdown & Resolve Button */}
                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                  <Select value={selectedTicket.status} onValueChange={changeStatus}>
                    <SelectTrigger className="w-[115px] h-8 text-xs font-medium">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.filter(s => s !== 'all').map(s => (
                        <SelectItem key={s} value={s} className="capitalize text-xs">{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    size="sm"
                    variant={isResolved ? "outline" : "default"}
                    onClick={toggleResolve}
                    className={`h-8 text-xs font-medium gap-1.5 px-3 ${
                      !isResolved
                        ? '!bg-emerald-600 hover:!bg-emerald-700 !text-white !bg-none border-0'
                        : 'border-border/80'
                    }`}
                  >
                    {isResolved ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Tidy Customer Info Sub-line */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground mt-3 pt-3 border-t border-border/40">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate max-w-[160px] sm:max-w-[220px]">{customerName}</span>
                </div>
                {customerPhone && (
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Phone className="w-3 h-3 shrink-0" />
                    <span className="font-mono text-[11px]">{customerPhone}</span>
                  </div>
                )}
                {customerEmail && (
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Mail className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-[180px]">{customerEmail}</span>
                  </div>
                )}
                <div className="flex items-center gap-1 sm:ml-auto font-semibold text-foreground">
                  <Wallet className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>Wallet: <span className="text-primary font-bold">{formatGHS(customerWalletBalance)}</span></span>
                </div>
              </div>
            </div>

            {/* Collapsible Trigger Buttons */}
            <div className="flex items-center divide-x divide-border/40 border-t border-border/40 bg-muted/20 text-xs">
              <button
                type="button"
                onClick={() => setShowDetails(prev => !prev)}
                className="flex-1 px-4 py-2 flex items-center justify-between text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors font-medium"
              >
                <span className="flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  Ticket Details
                </span>
                {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setShowOrders(prev => !prev)}
                className="flex-1 px-4 py-2 flex items-center justify-between text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors font-medium"
              >
                <span className="flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Recent Orders ({recentOrders.length})
                </span>
                {showOrders ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* ── 2. Clickable Expandable Section: Ticket Details ── */}
            {showDetails && (
              <div className="p-4 bg-muted/30 border-t border-border/40 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-semibold flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Priority
                  </p>
                  <Badge variant="outline" className={`text-[10px] font-medium capitalize ${priorityColors[selectedTicket.priority]}`}>
                    {selectedTicket.priority}
                  </Badge>
                </div>

                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-semibold flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Category
                  </p>
                  <Badge variant="secondary" className="text-[10px] font-medium">
                    {selectedTicket.category}
                  </Badge>
                </div>

                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-semibold flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Created
                  </p>
                  <p className="text-[11px] text-foreground font-medium">
                    {format(new Date(selectedTicket.created_at), 'dd MMM yyyy, h:mm a')}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-semibold flex items-center gap-1">
                    <Hash className="w-3 h-3" /> Reference
                  </p>
                  {relatedOrderShortId ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-primary">
                      Order: {relatedOrderShortId}
                    </span>
                  ) : selectedTicket.related_wallet_transaction_id ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-primary">
                      Txn: {selectedTicket.related_wallet_transaction_id.slice(0, 8)}…
                    </span>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">None linked</span>
                  )}
                </div>
              </div>
            )}

            {/* ── 2. Clickable Expandable Section: Recent Orders ── */}
            {showOrders && (
              <div className="p-4 bg-muted/30 border-t border-border/40 space-y-2 text-xs">
                {recentOrders.length === 0 ? (
                  <p className="text-muted-foreground text-[11px] py-1">No orders found for this customer.</p>
                ) : (
                  <div className="space-y-2">
                    {recentOrders.map(order => (
                      <div
                        key={order.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-card border border-border/50 shadow-2xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-foreground text-xs">{order.short_id}</span>
                          <span className="font-medium text-xs text-foreground">{order.network} · {order.bundle_size}</span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="font-mono">{order.recipient_phone}</span>
                          <span className="font-semibold text-foreground">{formatGHS(order.total_amount)}</span>
                          <StatusBadge status={order.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* ── 3. Cleaner Conversation Thread ── */}
        <div className="space-y-4 py-2 min-h-[180px]">
          {/* Clean White Card Thread */}
          <Card className="overflow-hidden border-border/60 shadow-sm bg-card">
            <div className="p-4 sm:p-5 space-y-5 bg-white dark:bg-card">
              {/* Customer Initial Inquiry */}
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center border border-border/80 shadow-xs">
                  <span className="text-[11px] font-bold text-muted-foreground">{customerInitial}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-semibold text-foreground">{customerName}</span>
                    <span className="text-[10px] text-muted-foreground/50">
                      {format(new Date(selectedTicket.created_at), 'dd MMM yyyy, h:mm a')}
                    </span>
                  </div>
                  <div className="rounded-2xl rounded-tl-sm px-4 py-3 bg-white dark:bg-muted/40 border border-border/80 max-w-[88%] shadow-xs">
                    <p className="text-[13px] text-foreground whitespace-pre-wrap leading-relaxed">{selectedTicket.message}</p>
                  </div>
                </div>
              </div>

              {/* Messages Thread */}
              <div className="space-y-4 pt-1">
                {messagesLoading ? (
                  <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : messages.length === 0 ? (
                  <p className="text-xs text-muted-foreground/50 text-center py-6">No replies yet</p>
                ) : (
                  messages.map(m => {
                    const isAdmin = m.sender_role === 'admin';
                    const senderLabel = isAdmin ? 'You (Admin)' : customerName;
                    const avatarLetter = isAdmin ? 'A' : customerInitial;
                    return (
                      <div key={m.id} className="flex items-start gap-3">
                        <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center shadow-xs ${
                          isAdmin
                            ? 'bg-blue-500/15 border border-blue-500/25'
                            : 'bg-muted border border-border/80'
                        }`}>
                          <span className={`text-[11px] font-bold ${isAdmin ? 'text-blue-600 dark:text-blue-400' : 'text-muted-foreground'}`}>{avatarLetter}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-xs font-semibold ${isAdmin ? 'text-primary' : 'text-foreground'}`}>{senderLabel}</span>
                            <span className="text-[10px] text-muted-foreground/50">
                              {format(new Date(m.created_at), 'h:mm a')}
                            </span>
                          </div>
                          <div className={`rounded-2xl px-4 py-3 max-w-[88%] shadow-xs ${
                            isAdmin
                              ? 'rounded-tl-sm bg-blue-500/[0.08] border border-blue-500/20'
                              : 'rounded-tl-sm bg-white dark:bg-muted/40 border border-border/80'
                          }`}>
                            {m.attachment_url && (
                              <div className="mb-2.5">
                                <AttachmentRenderer url={m.attachment_url} />
                              </div>
                            )}
                            {m.message && m.message !== '[Attachment]' && (
                              <p className="text-[13px] text-foreground whitespace-pre-wrap leading-relaxed">{m.message}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>
          </Card>
{/* ── 3. Reply Composer with Quick-Reply Chips ── */}
        <Card className="overflow-hidden border-border/60 shadow-xs">
          <CardContent className="p-0">
            {/* Quick Reply Chips Bar */}
            <div className="p-2.5 bg-muted/20 border-b border-border/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 shrink-0 px-1">
                Quick replies:
              </span>
              {QUICK_REPLIES.map((quick, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setReplyText(quick)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-card hover:bg-muted text-foreground border border-border/60 hover:border-border transition-colors shrink-0 shadow-2xs"
                >
                  {quick.length > 38 ? quick.slice(0, 38) + '…' : quick}
                </button>
              ))}
            </div>

            {/* Attached file chip */}
            {attachment && (
              <div className="flex items-center gap-2.5 px-4 py-2 border-b border-border/30 bg-muted/30">
                {attachment.type.startsWith('image/') ? (
                  <ImageIcon className="w-4 h-4 text-muted-foreground shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                )}
                <span className="truncate text-foreground text-xs font-medium">{attachment.name}</span>
                <span className="text-muted-foreground/50 text-[10px] shrink-0">
                  ({(attachment.size / 1024).toFixed(0)} KB)
                </span>
                <button onClick={() => setAttachment(null)} className="ml-auto shrink-0 p-1 rounded-md hover:bg-muted transition-colors">
                  <X className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              </div>
            )}

            {/* Textarea */}
            <div className="p-3">
              <Textarea
                placeholder="Type your reply (or select a quick reply above)..."
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                rows={3}
                className="resize-none border-0 shadow-none focus-visible:ring-0 px-1 text-[13px] leading-relaxed"
                maxLength={2000}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendReply();
                  }
                }}
              />
            </div>

            {/* Composer Footer Actions */}
            <div className="flex items-center justify-between px-3 pb-3 pt-1 border-t border-border/20">
              <div className="flex items-center gap-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground/70 hover:text-muted-foreground"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach file (image or PDF)"
                >
                  <Paperclip className="w-4 h-4" />
                </Button>
                <span className="text-[11px] text-muted-foreground/50 hidden sm:inline ml-1">
                  Press Enter to send, Shift+Enter for new line
                </span>
              </div>

              <Button
                size="sm"
                onClick={() => sendReply()}
                disabled={sending || (!replyText.trim() && !attachment)}
                className="h-8 px-4 gap-1.5 text-xs font-medium"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send Reply
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ─── Inbox + Thread Workspace ───
  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className={selectedTicket ? 'hidden lg:block' : 'block'}>
          <h1 className="text-xl lg:text-2xl font-display font-bold text-foreground">Support Tickets</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Manage customer support requests · {filtered.length} shown</p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(320px,400px)_1fr] lg:gap-5 lg:items-start">
          <div className={`${selectedTicket ? 'hidden lg:block' : 'block'} space-y-3 lg:sticky lg:top-24`}>
            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10 pointer-events-none" />
                <Input placeholder="Search tickets..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="pl-9 h-9 text-sm" />
              </div>
              <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                <SelectTrigger className="flex-1 min-w-[100px] h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s === 'all' ? 'All Status' : s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={v => { setCategoryFilter(v); setPage(1); }}>
                <SelectTrigger className="flex-1 min-w-[130px] h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c === 'All' ? 'All Categories' : c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={priorityFilter} onValueChange={v => { setPriorityFilter(v); setPage(1); }}>
                <SelectTrigger className="flex-1 min-w-[100px] h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PRIORITIES_FILTER.map(p => <SelectItem key={p} value={p} className="capitalize">{p === 'all' ? 'All Priority' : p}</SelectItem>)}
                </SelectContent>
              </Select>
              <DateFilter datePreset={datePreset} onPresetChange={v => { setDatePreset(v); setPage(1); }} customDate={customDate} onCustomDateChange={setCustomDate} />
              {(search || statusFilter !== 'all' || categoryFilter !== 'All' || priorityFilter !== 'all' || datePreset !== 'all') && (
                <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9 gap-1 text-xs">
                  <X className="w-3 h-3" /> Reset
                </Button>
              )}
            </div>

            {loading ? (
              <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-12 glass-card">
                <LifeBuoy className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
                <p className="text-sm font-medium text-muted-foreground">No support tickets found</p>
              </div>
            ) : (
              <>
                <div className="space-y-2 lg:max-h-[calc(100vh-20rem)] lg:overflow-y-auto lg:pr-1">
                  {paged.map(t => {
                    const active = selectedTicket?.id === t.id;
                    return (
                      <button key={t.id} onClick={() => openTicket(t)}
                        className={`w-full text-left rounded-2xl border p-3.5 transition-colors ${active ? 'border-primary/40 bg-primary/5' : 'border-border/50 bg-card hover:bg-muted/40'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground truncate">{t.subject}</p>
                          <StatusBadge status={t.status} />
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-1 mt-1">{t.message}</p>
                        <div className="flex items-center gap-2 mt-2 text-[10px] text-muted-foreground/70">
                          <span className="font-mono">{t.short_id}</span>
                          <span className="truncate">{t.category}</span>
                          <Badge variant="outline" className={`text-[9px] px-1.5 py-0 capitalize ${priorityColors[t.priority]}`}>{t.priority}</Badge>
                          <span className="ml-auto shrink-0">{formatDistanceToNow(new Date(t.updated_at), { addSuffix: true })}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
              </>
            )}
          </div>

          <div className={selectedTicket ? 'block' : 'hidden lg:block'}>
            {threadView ?? (
              <div className="glass-card flex flex-col items-center justify-center text-center py-24 px-6">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
                  <LifeBuoy className="w-6 h-6 text-primary" />
                </div>
                <p className="text-sm font-semibold text-foreground">Select a ticket</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-xs">Choose a ticket on the left to read the conversation and reply.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

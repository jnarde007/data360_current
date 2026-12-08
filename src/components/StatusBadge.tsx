import { Badge } from '@/components/ui/badge';
import { RefreshCw, Clock } from 'lucide-react';

type StatusConfigEntry = {
  bg: string;
  text: string;
  border: string;
  dot: string;
  label: string;
  icon?: 'pending' | 'processing';
};

const statusConfig: Record<string, StatusConfigEntry> = {
  // Order statuses
  pending:                      { bg: '#EFF6FF', text: '#2563EB', border: '#BFDBFE', dot: '#3B82F6', label: 'Pending', icon: 'pending' },
  pending_confirmation:         { bg: '#EFF6FF', text: '#2563EB', border: '#BFDBFE', dot: '#3B82F6', label: 'Awaiting Confirmation', icon: 'pending' },
  pending_manual:               { bg: '#EFF6FF', text: '#2563EB', border: '#BFDBFE', dot: '#3B82F6', label: 'Pending', icon: 'pending' },
  processing:                   { bg: '#EEF2FF', text: '#4F46E5', border: '#C7D2FE', dot: '#6366F1', label: 'Processing', icon: 'processing' },
  awaiting_manual_fulfillment:  { bg: '#EEF2FF', text: '#4F46E5', border: '#C7D2FE', dot: '#6366F1', label: 'Processing', icon: 'processing' },
  delivered:                    { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0', dot: '#10B981', label: 'Completed' },
  approved:                     { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0', dot: '#10B981', label: 'Approved' },
  failed:                       { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA', dot: '#EF4444', label: 'Failed' },
  // Derived customer-facing statuses
  being_resolved:               { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A', dot: '#F59E0B', label: 'Being Resolved', icon: 'processing' },
  refund_processing:            { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A', dot: '#F59E0B', label: 'Refund Processing', icon: 'processing' },
  failed_refunded:              { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA', dot: '#EF4444', label: 'Failed — Refunded' },
  rejected:                     { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA', dot: '#EF4444', label: 'Refunded' },
  refunded:                     { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A', dot: '#F59E0B', label: 'Refunded' },
  cancelled:                    { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1', dot: '#64748B', label: 'Cancelled' },
  customer_cancelled:           { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1', dot: '#64748B', label: 'Cancelled' },
  cancelled_before_processing:  { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1', dot: '#64748B', label: 'Cancelled' },
  // Customer / ticket statuses
  active:                       { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0', dot: '#10B981', label: 'Active' },
  suspended:                    { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA', dot: '#EF4444', label: 'Suspended' },
  submitted:                    { bg: '#F3E8FF', text: '#7E22CE', border: '#D8B4FE', dot: '#A855F7', label: 'Submitted' },
  open:                         { bg: '#EFF6FF', text: '#2563EB', border: '#BFDBFE', dot: '#3B82F6', label: 'Open' },
  resolved:                     { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0', dot: '#10B981', label: 'Resolved' },
  closed:                       { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1', dot: '#64748B', label: 'Closed' },
};

const fallback: StatusConfigEntry = { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1', dot: '#64748B', label: '' };

export function StatusBadge({ status }: { status: string }) {
  const config = statusConfig[status] || { ...fallback, label: status };

  const renderIndicator = () => {
    if (config.icon === 'pending') {
      return <Clock className="w-3 h-3 animate-spin shrink-0" style={{ animationDuration: '2s' }} />;
    }
    if (config.icon === 'processing') {
      return <RefreshCw className="w-3 h-3 animate-spin shrink-0" style={{ animationDuration: '2s' }} />;
    }
    return <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: config.dot }} />;
  };

  return (
    <Badge
      variant="outline"
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border capitalize select-none transition-all shadow-none"
      style={{ backgroundColor: config.bg, color: config.text, borderColor: config.border }}
    >
      {renderIndicator()}
      <span>{config.label}</span>
    </Badge>
  );
}
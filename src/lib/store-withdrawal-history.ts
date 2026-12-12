export type StoreWithdrawalSource = 'payout' | 'legacy' | 'wallet';

export interface StoreWithdrawalHistoryItem {
  id: string;
  source: StoreWithdrawalSource;
  short_id?: string | null;
  amount: number;
  status: string;
  created_at: string;
  completed_at?: string | null;
  momo_number: string;
  momo_name: string;
  paystack_reference: string;
  admin_notes: string;
  failure_reason?: string | null;
  network?: string | null;
}

interface StorePayoutRecord {
  id: string;
  short_id?: string | null;
  amount: number | string;
  status: string;
  created_at: string;
  completed_at?: string | null;
  momo_number?: string | null;
  momo_name?: string | null;
  paystack_transfer_reference?: string | null;
  admin_note?: string | null;
  failure_reason?: string | null;
  network?: string | null;
}

interface LegacyStoreWithdrawal {
  id: string;
  amount: number | string;
  status: string;
  created_at: string;
  momo_number?: string | null;
  momo_name?: string | null;
  paystack_reference?: string | null;
  admin_notes?: string | null;
}

interface StoreWalletTransfer {
  id: string;
  amount: number | string;
  description?: string | null;
  reference: string;
  created_at: string;
  type: string;
}

export function buildStoreWithdrawalHistory({
  payouts,
  legacyWithdrawals,
  walletTransfers,
}: {
  payouts: StorePayoutRecord[];
  legacyWithdrawals: LegacyStoreWithdrawal[];
  walletTransfers: StoreWalletTransfer[];
}): StoreWithdrawalHistoryItem[] {
  const payoutRows = payouts.map((payout): StoreWithdrawalHistoryItem => ({
    id: payout.id,
    source: 'payout',
    short_id: payout.short_id,
    amount: Number(payout.amount),
    status: payout.status,
    created_at: payout.created_at,
    completed_at: payout.completed_at,
    momo_number: payout.momo_number || '',
    momo_name: payout.momo_name || '',
    paystack_reference: payout.paystack_transfer_reference || '',
    admin_notes: payout.admin_note || '',
    failure_reason: payout.failure_reason,
    network: payout.network,
  }));
  const legacyRows = legacyWithdrawals.map((withdrawal): StoreWithdrawalHistoryItem => ({
    id: withdrawal.id,
    source: 'legacy',
    amount: Number(withdrawal.amount),
    status: withdrawal.status,
    created_at: withdrawal.created_at,
    momo_number: withdrawal.momo_number || '',
    momo_name: withdrawal.momo_name || '',
    paystack_reference: withdrawal.paystack_reference || '',
    admin_notes: withdrawal.admin_notes || '',
  }));
  const walletRows = walletTransfers
    .filter(transfer => transfer.type === 'credit' && transfer.reference.startsWith('STW-'))
    .map((transfer): StoreWithdrawalHistoryItem => ({
      id: transfer.id,
      source: 'wallet',
      short_id: transfer.reference,
      amount: Number(transfer.amount),
      status: 'completed',
      created_at: transfer.created_at,
      completed_at: transfer.created_at,
      momo_number: '',
      momo_name: 'Main wallet',
      paystack_reference: transfer.reference,
      admin_notes: transfer.description || '',
    }));

  return [...payoutRows, ...legacyRows, ...walletRows].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

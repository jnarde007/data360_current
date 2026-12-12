import { describe, expect, it } from 'vitest';
import { buildStoreWithdrawalHistory } from '../lib/store-withdrawal-history';

describe('store withdrawal history', () => {
  it('includes wallet transfers, current MoMo payouts, and legacy withdrawals in newest-first order', () => {
    const history = buildStoreWithdrawalHistory({
      payouts: [{
        id: 'momo-payout',
        short_id: 'PO-123',
        amount: 25,
        status: 'pending_approval',
        created_at: '2026-12-12T10:00:00Z',
        momo_number: '0241234567',
        momo_name: 'Store Owner',
        network: 'MTN',
      }],
      legacyWithdrawals: [{
        id: 'legacy-momo-withdrawal',
        amount: 15,
        status: 'paid',
        created_at: '2026-12-11T11:00:00Z',
        momo_number: '0551234567',
        momo_name: 'Store Owner',
        paystack_reference: 'OLD-123',
      }],
      walletTransfers: [{
        id: 'wallet-transfer',
        amount: 30,
        description: 'Store profit transferred to main wallet',
        reference: 'STW-owner-hash',
        created_at: '2026-12-12T11:00:00Z',
        type: 'credit',
      }],
    });

    expect(history.map(item => item.id)).toEqual([
      'wallet-transfer',
      'momo-payout',
      'legacy-momo-withdrawal',
    ]);
    expect(history[0]).toMatchObject({
      source: 'wallet',
      status: 'completed',
      paystack_reference: 'STW-owner-hash',
      momo_name: 'Main wallet',
    });
    expect(history[1]).toMatchObject({
      source: 'payout',
      status: 'pending_approval',
      momo_number: '0241234567',
      network: 'MTN',
    });
    expect(history[2]).toMatchObject({
      source: 'legacy',
      status: 'paid',
      momo_number: '0551234567',
      paystack_reference: 'OLD-123',
    });
  });

  it('does not show unrelated wallet credits as store withdrawals', () => {
    const history = buildStoreWithdrawalHistory({
      payouts: [],
      legacyWithdrawals: [],
      walletTransfers: [{
        id: 'regular-wallet-credit',
        amount: 10,
        reference: 'PAY-123',
        created_at: '2026-12-12T11:00:00Z',
        type: 'credit',
      }],
    });

    expect(history).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { matchPowerGhOrder } from '../../supabase/functions/_shared/mtn-provider-policy';

describe('Power GH order matching', () => {
  const providerOrders = [
    { order_id: 'PT-123', reference: 'store-ref-123', status: 'COMPLETED', phone: '0241234567' },
  ];

  it('matches on the exact provider order ID or reference', () => {
    expect(matchPowerGhOrder({ provider_order_id: 'PT-123' }, providerOrders)).toEqual(providerOrders[0]);
    expect(matchPowerGhOrder({ short_id: 'store-ref-123' }, providerOrders)).toEqual(providerOrders[0]);
  });

  it('does not match an order by recipient phone alone', () => {
    expect(matchPowerGhOrder({
      provider_order_id: 'PT-999',
      provider_reference: 'different-ref',
      short_id: 'different-short-id',
    }, providerOrders)).toBeNull();
  });
});

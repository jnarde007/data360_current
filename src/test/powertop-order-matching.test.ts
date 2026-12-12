import { describe, expect, it } from 'vitest';
import {
  isPowerGhProvider,
  matchPowerGhOrder,
  normalizePowerGhBaseUrl,
} from '../../supabase/functions/_shared/mtn-provider-policy';

describe('Power GH order matching', () => {
  const providerOrders = [
    { order_id: 'PT-123', reference: 'store-ref-123', status: 'COMPLETED', phone: '0241234567' },
  ];

  it.each(['PowerTop', 'POWER GH TOP', 'powergh.top'])('recognizes provider name %s', providerName => {
    expect(isPowerGhProvider(providerName)).toBe(true);
  });

  it('does not classify an unrelated provider as PowerTop', () => {
    expect(isPowerGhProvider('unknown-provider')).toBe(false);
  });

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

  it('uses the canonical PowerTop host to avoid auth-stripping redirects', () => {
    expect(normalizePowerGhBaseUrl('https://powergh.top/')).toBe('https://www.powergh.top');
    expect(normalizePowerGhBaseUrl()).toBe('https://www.powergh.top');
  });

  it('preserves custom PowerTop API hosts and configured paths', () => {
    expect(normalizePowerGhBaseUrl('https://api.powergh.top/v1/')).toBe('https://api.powergh.top/v1');
  });
});

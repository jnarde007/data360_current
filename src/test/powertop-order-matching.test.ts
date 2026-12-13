import { describe, expect, it } from 'vitest';
import {
  extractPowerGhOrders,
  extractPowerGhOrderId,
  extractPowerGhReference,
  extractPowerGhStatus,
  isPowerGhProvider,
  mapPowerGhPollingStatus,
  mapPowerGhStatus,
  matchPowerGhOrder,
  normalizePowerGhBaseUrl,
} from '../../supabase/functions/_shared/mtn-provider-policy';

describe('Power GH order matching', () => {
  const providerOrders = [
    { order_id: 'PC-MTN1-MI0Z3K2A-7QX4FD', reference: 'store-ref-123', status: 'FULFILLED', phone: '0241234567' },
  ];

  it.each(['PowerTop', 'POWER GH TOP', 'powergh.top'])('recognizes provider name %s', providerName => {
    expect(isPowerGhProvider(providerName)).toBe(true);
  });

  it('does not classify an unrelated provider as PowerTop', () => {
    expect(isPowerGhProvider('unknown-provider')).toBe(false);
  });

  it('matches by provider order ID first, then the exact submitted reference', () => {
    expect(matchPowerGhOrder({ provider_order_id: 'PC-MTN1-MI0Z3K2A-7QX4FD' }, providerOrders)).toEqual(providerOrders[0]);
    expect(matchPowerGhOrder({ provider_order_id: 'other-id', provider_reference: 'store-ref-123' }, providerOrders)).toEqual(providerOrders[0]);
    expect(matchPowerGhOrder({ short_id: 'store-ref-123' }, providerOrders)).toBeNull();
  });

  it('does not match an order by recipient phone or a local short ID alone', () => {
    expect(matchPowerGhOrder({
      provider_order_id: 'PT-999',
      provider_reference: 'different-ref',
      short_id: 'store-ref-123',
    }, providerOrders)).toBeNull();
  });

  it('extracts the documented top-level provider order ID and reference', () => {
    const response = {
      success: true,
      order_id: 'PC-MTN1-MI0Z3K2A-7QX4FD',
      status: 'PAID',
      reference: 'order-1001',
    };

    expect(extractPowerGhOrderId(response)).toBe('PC-MTN1-MI0Z3K2A-7QX4FD');
    expect(extractPowerGhReference(response)).toBe('order-1001');
    expect(extractPowerGhOrderId({ reference: 'order-1001' })).toBeNull();
    expect(extractPowerGhReference({}, 'order-1001')).toBe('order-1001');
  });

  it('reads the documented orders list envelope and its top-level fields', () => {
    const response = {
      success: true,
      orders: [{
        order_id: 'PC-MTN1-MI0Z3K2A-7QX4FD',
        status: 'FULFILLED',
        reference: 'order-1001',
      }],
      total: 1,
      page: 1,
      limit: 20,
    };

    expect(extractPowerGhOrders(response)).toEqual([{
      order_id: 'PC-MTN1-MI0Z3K2A-7QX4FD',
      status: 'FULFILLED',
      reference: 'order-1001',
    }]);
    expect(extractPowerGhOrders({ data: response.orders })).toEqual([]);
  });

  it('maps the documented FULFILLED response to delivered', () => {
    const deliveredResponse = {
      success: true,
      order_id: 'PC-MTN1-MI0Z3K2A-7QX4FD',
      service: 'mtn1',
      phone: '0244123456',
      package: '1GB',
      price: 4.5,
      status: 'FULFILLED',
      reference: 'order-1001',
      created_at: '...',
      updated_at: '...',
    };

    const status = extractPowerGhStatus(deliveredResponse);
    expect(status).toBe('FULFILLED');
    expect(mapPowerGhPollingStatus(status)).toBe('delivered');
  });

  it('keeps undocumented terminal-looking statuses nonterminal', () => {
    expect(mapPowerGhPollingStatus('COMPLETED')).toBeNull();
    expect(mapPowerGhPollingStatus('SUCCESS')).toBeNull();
    expect(mapPowerGhStatus('COMPLETED')).toBe('processing');
  });

  it.each([
    ['PAID', 'processing'],
    ['PROCESSING', 'processing'],
    ['FULFILLED', 'delivered'],
    ['FAILED', 'failed'],
    ['REFUNDED', 'refunded'],
  ] as const)('maps documented provider status %s to %s', (providerStatus, expected) => {
    expect(mapPowerGhPollingStatus(providerStatus)).toBe(expected);
  });

  it('uses the canonical PowerTop host to avoid auth-stripping redirects', () => {
    expect(normalizePowerGhBaseUrl('https://powergh.top/')).toBe('https://www.powergh.top');
    expect(normalizePowerGhBaseUrl()).toBe('https://www.powergh.top');
  });

  it('preserves custom PowerTop API hosts and configured paths', () => {
    expect(normalizePowerGhBaseUrl('https://api.powergh.top/v1/')).toBe('https://api.powergh.top/v1');
  });
});

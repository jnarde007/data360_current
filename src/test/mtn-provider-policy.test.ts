import { describe, expect, it } from 'vitest';
import {
  resolveMtnProvider,
  validateMtnIgetPurchase,
  mapIgetStatus,
  mustHoldMtnSubmission,
  capacitiesFromCatalog,
  matchPowerTopPackage,
  shouldHoldForManualDelivery,
} from '../../supabase/functions/_shared/mtn-provider-policy';

describe('MTN provider safeguards', () => {
  it('uses the saved PowerTop provider, not a later selection', () => {
    expect(resolveMtnProvider({ provider_name: 'PowerTop', provider_routing_version: 1 })).toBe('PowerTop');
  });
  it('uses the saved iGet provider, not a later selection', () => {
    expect(resolveMtnProvider({ provider_name: 'iGet', provider_routing_version: 1 })).toBe('iGet');
  });
  it('uses the saved PowerTop alias, not a later selection', () => {
    expect(resolveMtnProvider({ provider_name: 'POWER GH TOP', provider_routing_version: 1 })).toBe('POWER GH TOP');
  });
  it('keeps unassigned legacy MTN orders manual', () => {
    expect(resolveMtnProvider({ provider_name: '', provider_routing_version: 0 })).toBe('Manual');
  });
  it('rejects missing provider on newly pinned orders', () => {
    expect(() => resolveMtnProvider({ provider_name: '', provider_routing_version: 1 })).toThrow();
  });
  const catalog = capacitiesFromCatalog([
    { product: 'Data', size: '1GB' }, { product: 'Data', size: '3GB' }, { product: 'Data', size: '8GB' },
    { product: 'Data', size: '50Gb' }, { product: 'AFA Registration', size: 'Per Registration' },
  ]);
  it('builds allowed sizes from the MTN price list only', () => {
    expect(catalog).toEqual([1, 3, 8, 50]);
  });
  it.each([3, 8, 50])('accepts catalog size %s GB (e.g. 3GB and 8GB)', capacity => {
    expect(() => validateMtnIgetPurchase('0241234567', capacity, 'mtnup2u', catalog)).not.toThrow();
  });
  it.each([2, 7, 0, -1, 1.5])('rejects size %s not in the price list', capacity => {
    expect(() => validateMtnIgetPurchase('0241234567', capacity, 'mtnup2u', catalog)).toThrow();
  });
  it.each(['mtnup2u', 'mtn-justforu', 'mtn-fibre'])('accepts requested type %s', type => {
    expect(() => validateMtnIgetPurchase('0241234567', 1, type, catalog)).not.toThrow();
  });
  it('rejects other networks as MTN bundle types', () => {
    expect(() => validateMtnIgetPurchase('0241234567', 1, 'AT-ishare', catalog)).toThrow();
  });
  it('rejects malformed recipient numbers', () => {
    expect(() => validateMtnIgetPurchase('0241234', 1, 'mtnup2u', catalog)).toThrow();
  });
  it.each(['pending', 'processing', undefined, 'queued', 'accepted', 201])('does not deliver on status %s', status => {
    expect(mapIgetStatus(status)).not.toBe('delivered');
  });
  it.each(['completed', 'success', 'delivered'])('delivers only when provider confirms %s', status => {
    expect(mapIgetStatus(status)).toBe('delivered');
  });
  it('holds uncertain submissions without purchase retry', () => {
    expect(mustHoldMtnSubmission({ provider_submission_uncertain: true })).toBe(true);
  });
  it('holds submissions already started even without returned references', () => {
    expect(mustHoldMtnSubmission({ provider_submission_started_at: '2026-11-03T16:00:00Z' })).toBe(true);
  });
  it('holds orders with provider order IDs even without a reference', () => {
    expect(mustHoldMtnSubmission({ provider_order_id: 'provider-order-123' })).toBe(true);
  });
  it('holds orders with a provider submission reference', () => {
    expect(mustHoldMtnSubmission({ provider_submission_reference: 'submission-123' })).toBe(true);
  });
  it('allows only a fresh submission without provider evidence', () => {
    expect(mustHoldMtnSubmission({})).toBe(false);
  });
  it('matches PowerTop packages by service and exact capacity', () => {
    expect(matchPowerTopPackage([
      { package_id: 'wrong-service', service: 'mtn2', data_mb: 1000 },
      { package_id: 'wrong-size', service: 'mtn1', data_mb: 2000 },
      { package_id: 'match', service: 'MTN 1', data_mb: 1000 },
    ], 'mtn1', 1)?.package_id).toBe('match');
  });
  it('does not accept an ambiguous size substring from another capacity', () => {
    expect(matchPowerTopPackage([
      { package_id: '11gb', service: 'mtn1', name: 'MTN 11GB' },
    ], 'mtn1', 1)).toBeNull();
  });
  it('dispatches MTN orders pinned to an API without requiring a generic network API row', () => {
    expect(shouldHoldForManualDelivery({
      mtnPinnedApi: true,
      mtnPinnedManual: false,
      networkApiEnabled: false,
    })).toBe(false);
  });
  it('holds Manual-pinned MTN orders even when an API is enabled', () => {
    expect(shouldHoldForManualDelivery({
      mtnPinnedApi: false,
      mtnPinnedManual: true,
      networkApiEnabled: true,
    })).toBe(true);
  });
  it('keeps other networks manual when their API config is missing or disabled', () => {
    expect(shouldHoldForManualDelivery({
      mtnPinnedApi: false,
      mtnPinnedManual: false,
      networkApiEnabled: false,
    })).toBe(true);
  });
});

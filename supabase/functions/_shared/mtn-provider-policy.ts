/** Parses a catalog size label like "8GB" / "50Gb" into whole GB; null if not a GB data size. */
export function parseCapacityGb(size: string | null | undefined): number | null {
  const m = String(size ?? '').trim().match(/^(\d+)\s*gb$/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return n > 0 ? n : null;
}

export function capacitiesFromCatalog(items: { product?: string | null; size?: string | null }[]): number[] {
  const set = new Set<number>();
  for (const it of items) {
    if ((it.product ?? '').toLowerCase() !== 'data') continue;
    const gb = parseCapacityGb(it.size);
    if (gb) set.add(gb);
  }
  return [...set].sort((a, b) => a - b);
}

export const MTN_PROVIDERS = ['iGet', 'POWER GH TOP', 'PowerConnect', 'Portal-02', 'Manual'] as const;
export type MtnProviderName = typeof MTN_PROVIDERS[number];

export const MTN_IGET_BUNDLE_TYPES = ['mtnup2u', 'mtn-justforu', 'mtn-fibre'] as const;

export const POWER_GH_PROVIDER_NAMES = ['PowerTop', 'POWER GH TOP', 'powergh.top'] as const;

export function isPowerGhProvider(providerName: string | null | undefined): boolean {
  return POWER_GH_PROVIDER_NAMES.some(name => name === providerName);
}

export interface PowerGhOrder {
  order_id?: string | null;
  reference?: string | null;
  status?: string | null;
}

export function matchPowerGhOrder(
  order: { provider_order_id?: string | null; provider_reference?: string | null; short_id?: string | null },
  providerOrders: readonly PowerGhOrder[],
): PowerGhOrder | null {
  const references = new Set([order.provider_reference, order.short_id].filter(
    (reference): reference is string => Boolean(reference),
  ));

  return providerOrders.find(providerOrder =>
    Boolean(order.provider_order_id && providerOrder.order_id === order.provider_order_id) ||
    Boolean(providerOrder.reference && references.has(providerOrder.reference))
  ) ?? null;
}

export function mapPowerGhStatus(rawStatus?: string | null): 'pending' | 'processing' | 'delivered' | 'failed' {
  const s = String(rawStatus ?? '').trim().toUpperCase();
  if (s === 'FULFILLED' || s === 'DELIVERED' || s === 'COMPLETED' || s === 'SUCCESS') return 'delivered';
  if (s === 'PROCESSING') return 'processing';
  if (s === 'FAILED' || s === 'REFUNDED' || s === 'CANCELLED') return 'failed';
  return 'pending'; // PAID, PENDING, QUEUED
}

export function mapPowerConnectStatus(rawStatus?: string | null): 'pending' | 'processing' | 'delivered' | 'failed' {
  const s = String(rawStatus ?? '').trim().toLowerCase();
  if (s === 'completed' || s === 'delivered' || s === 'success') return 'delivered';
  if (s === 'processing' || s === 'in_progress') return 'processing';
  if (s === 'failed' || s === 'refunded' || s === 'cancelled') return 'failed';
  return 'pending'; // pending, queued - NEVER map pending to processing!
}

export function mapIgetStatus(rawStatus?: string | null): 'pending' | 'processing' | 'delivered' | 'failed' {
  const s = String(rawStatus ?? '').trim().toLowerCase();
  if (s === 'completed' || s === 'delivered' || s === 'success') return 'delivered';
  if (s === 'processing' || s === 'in_progress') return 'processing';
  if (s === 'failed' || s === 'cancelled' || s === 'rejected') return 'failed';
  return 'pending';
}

export function mapPortal02Status(rawStatus?: string | null): 'pending' | 'processing' | 'delivered' | 'failed' | 'refunded' {
  const s = String(rawStatus ?? '').trim().toLowerCase();
  if (s === 'completed' || s === 'delivered' || s === 'success') return 'delivered';
  if (s === 'processing') return 'processing';
  if (s === 'refunded' || s === 'refund' || s === 'reversed') return 'refunded';
  if (s === 'failed' || s === 'cancelled') return 'failed';
  return 'pending';
}

export function resolveMtnProvider(order: { provider_name?: string | null; provider_routing_version?: number | null }): MtnProviderName {
  if (order.provider_name === 'Portal-02' || order.provider_name === 'iGet' || order.provider_name === 'POWER GH TOP' || order.provider_name === 'PowerConnect' || order.provider_name === 'Manual') {
    return order.provider_name as MtnProviderName;
  }
  if (!order.provider_routing_version) return 'Portal-02';
  return 'Manual';
}

export function validateMtnIgetPurchase(phone: string, capacity: number, bundleType: string, allowedCapacities: number[]) {
  if (!/^0[235]\d{8}$/.test(phone)) throw new Error('Invalid Ghana mobile number');
  if (!Number.isInteger(capacity) || capacity <= 0 || !allowedCapacities.includes(capacity)) throw new Error('Unsupported iGet MTN capacity');
  if (!MTN_IGET_BUNDLE_TYPES.some(value => value === bundleType)) throw new Error('Unsupported iGet MTN bundle type');
}

export function mustHoldMtnSubmission(order: {
  provider_submission_started_at?: string | null;
  provider_submission_uncertain?: boolean | null;
  provider_reference?: string | null;
  provider_order_id?: string | null;
}) {
  return Boolean(order.provider_submission_started_at || order.provider_submission_uncertain || order.provider_reference || order.provider_order_id);
}

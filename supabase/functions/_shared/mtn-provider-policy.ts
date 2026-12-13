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

export const MTN_PROVIDERS = ['iGet', 'PowerTop', 'POWER GH TOP', 'powergh.top', 'Manual'] as const;
export type MtnProviderName = typeof MTN_PROVIDERS[number];

export const MTN_IGET_BUNDLE_TYPES = ['mtnup2u', 'mtn-justforu', 'mtn-fibre'] as const;

export const POWER_GH_PROVIDER_NAMES = ['PowerTop', 'POWER GH TOP', 'powergh.top'] as const;
export const POWER_TOP_SERVICES = ['mtn1', 'mtn2', 'mtn3'] as const;
export type PowerTopService = typeof POWER_TOP_SERVICES[number];

export interface PowerTopCatalogPackage {
  package_id?: string | number | null;
  service?: string | null;
  network?: string | null;
  data_mb?: number | string | null;
  name?: string | null;
  package_name?: string | null;
  size?: string | null;
}

export function isPowerTopService(value: string): value is PowerTopService {
  return POWER_TOP_SERVICES.some(service => service === value);
}

export function shouldHoldForManualDelivery(input: {
  mtnPinnedApi: boolean;
  mtnPinnedManual: boolean;
  networkApiEnabled: boolean;
  networkAvailable: boolean;
}): boolean {
  return input.mtnPinnedManual || (
    !input.mtnPinnedApi &&
    (!input.networkApiEnabled || !input.networkAvailable)
  );
}

export function matchPowerTopPackage(
  packages: readonly PowerTopCatalogPackage[],
  service: PowerTopService,
  capacityGb: number,
): PowerTopCatalogPackage | null {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const targetMb = [Math.round(capacityGb * 1000), Math.round(capacityGb * 1024)];

  return packages.find(item => {
    if (item.package_id === null || item.package_id === undefined || String(item.package_id).trim() === '') return false;
    if (item.service?.trim() && normalize(item.service) !== normalize(service)) return false;
    if (
      !item.service?.trim() &&
      item.network?.trim() &&
      normalize(item.network) !== 'mtn' &&
      normalize(item.network) !== normalize(service)
    ) return false;

    if (item.data_mb !== null && item.data_mb !== undefined && String(item.data_mb).trim() !== '') {
      const dataMb = Number(item.data_mb);
      if (Number.isFinite(dataMb)) return targetMb.includes(Math.round(dataMb));
    }

    const labels = [item.name, item.package_name, item.size, typeof item.data_mb === 'string' ? item.data_mb : null]
      .filter((value): value is string => Boolean(value));
    return labels.some(label => {
      const match = label.match(/(?:^|[^0-9])(\d+(?:\.\d+)?)\s*GB(?:$|[^A-Z0-9])/i);
      return match !== null && Number(match[1]) === capacityGb;
    });
  }) ?? null;
}

export function buildPowerTopOrderPayload(input: {
  service: PowerTopService;
  packageId: string | number;
  phone: string;
  reference: string;
}) {
  return {
    service: input.service,
    package_id: input.packageId,
    phone: input.phone,
    reference: input.reference,
  };
}

export function isPowerGhProvider(providerName: string | null | undefined): boolean {
  return POWER_GH_PROVIDER_NAMES.some(name => name === providerName);
}

export function normalizePowerGhBaseUrl(baseUrl?: string | null): string {
  const url = new URL(baseUrl?.trim() || 'https://www.powergh.top');
  if (url.hostname.toLowerCase() === 'powergh.top') {
    url.hostname = 'www.powergh.top';
  }
  return url.toString().replace(/\/+$/, '');
}

export interface PowerGhOrder {
  order_id?: string | null;
  reference?: string | null;
  status?: string | null;
}

export function extractPowerGhOrders(response: unknown): PowerGhOrder[] {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return [];
  const orders = (response as Record<string, unknown>).orders;
  if (!Array.isArray(orders)) return [];

  return orders.flatMap((item): PowerGhOrder[] => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const record = item as Record<string, unknown>;
    return [{
      order_id: typeof record.order_id === 'string' ? record.order_id : null,
      reference: typeof record.reference === 'string' ? record.reference : null,
      status: typeof record.status === 'string' ? record.status : null,
    }];
  });
}

export function extractPowerGhOrderId(response: unknown): string | null {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return null;
  const orderId = (response as Record<string, unknown>).order_id;
  return typeof orderId === 'string' && orderId.trim() ? orderId.trim() : null;
}

export function extractPowerGhReference(
  response: unknown,
  submittedReference?: string | null,
): string | null {
  if (response && typeof response === 'object' && !Array.isArray(response)) {
    const reference = (response as Record<string, unknown>).reference;
    if (typeof reference === 'string' && reference.trim()) return reference.trim();
  }
  return submittedReference?.trim() || null;
}

export function extractPowerGhStatus(response: unknown): string {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return '';
  const status = (response as Record<string, unknown>).status;
  return typeof status === 'string' ? status.trim().toUpperCase() : '';
}

export function matchPowerGhOrder(
  order: { provider_order_id?: string | null; provider_reference?: string | null; short_id?: string | null },
  providerOrders: readonly PowerGhOrder[],
): PowerGhOrder | null {
  const byId = order.provider_order_id
    ? providerOrders.find(providerOrder => providerOrder.order_id === order.provider_order_id)
    : undefined;
  if (byId) return byId;
  if (!order.provider_reference) return null;
  return providerOrders.find(providerOrder => providerOrder.reference === order.provider_reference) ?? null;
}

export function mapPowerGhStatus(rawStatus?: string | null): 'pending' | 'processing' | 'delivered' | 'failed' {
  const s = String(rawStatus ?? '').trim().toUpperCase();
  if (s === 'FULFILLED') return 'delivered';
  if (s === 'PAID' || s === 'PROCESSING') return 'processing';
  if (s === 'FAILED' || s === 'REFUNDED') return 'failed';
  return 'processing';
}

export function mapPowerGhPollingStatus(
  rawStatus?: string | null,
): 'processing' | 'delivered' | 'failed' | 'refunded' | null {
  const s = String(rawStatus ?? '').trim().toUpperCase();
  if (s === 'FULFILLED') return 'delivered';
  if (s === 'FAILED') return 'failed';
  if (s === 'REFUNDED') return 'refunded';
  if (s === 'PAID' || s === 'PROCESSING') return 'processing';
  return null;
}

export function mapIgetStatus(rawStatus?: string | null): 'pending' | 'processing' | 'delivered' | 'failed' {
  const s = String(rawStatus ?? '').trim().toLowerCase();
  if (s === 'completed' || s === 'delivered' || s === 'success') return 'delivered';
  if (s === 'processing' || s === 'in_progress') return 'processing';
  if (s === 'failed' || s === 'cancelled' || s === 'rejected') return 'failed';
  return 'pending';
}

export function resolveMtnProvider(order: { provider_name?: string | null; provider_routing_version?: number | null }): MtnProviderName {
  if (order.provider_name === 'iGet' || order.provider_name === 'PowerTop' || order.provider_name === 'POWER GH TOP' || order.provider_name === 'powergh.top' || order.provider_name === 'Manual') {
    return order.provider_name as MtnProviderName;
  }
  if (!order.provider_routing_version) return 'Manual';
  throw new Error('Missing MTN provider for routed order');
}

export function validateMtnIgetPurchase(phone: string, capacity: number, bundleType: string, allowedCapacities: number[]) {
  if (!/^0[235]\d{8}$/.test(phone)) throw new Error('Invalid Ghana mobile number');
  if (!Number.isInteger(capacity) || capacity <= 0 || !allowedCapacities.includes(capacity)) throw new Error('Unsupported iGet MTN capacity');
  if (!MTN_IGET_BUNDLE_TYPES.some(value => value === bundleType)) throw new Error('Unsupported iGet MTN bundle type');
}

export function mustHoldMtnSubmission(order: {
  provider_submission_reference?: string | null;
  provider_submission_started_at?: string | null;
  provider_submission_uncertain?: boolean | null;
  provider_reference?: string | null;
  provider_order_id?: string | null;
}) {
  return Boolean(
    order.provider_submission_reference ||
    order.provider_submission_started_at ||
    order.provider_submission_uncertain ||
    order.provider_reference ||
    order.provider_order_id
  );
}

export function canAdminRepinManualMtnOrder(order: {
  provider_routing_version?: number | null;
  provider_submission_reference?: string | null;
  provider_submission_started_at?: string | null;
  provider_submission_uncertain?: boolean | null;
  provider_reference?: string | null;
  provider_order_id?: string | null;
}) {
  const routingVersion = order.provider_routing_version ?? 1;
  return Number.isInteger(routingVersion)
    && routingVersion >= 0
    && routingVersion <= 2
    && !mustHoldMtnSubmission(order);
}

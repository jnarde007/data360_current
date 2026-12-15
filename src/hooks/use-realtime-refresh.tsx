import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

type TableName = 'customers' | 'orders' | 'topups' | 'wallet_transactions' | 'network_api_configs' | 'platform_settings' | 'price_items' | 'affiliate_withdrawals' | 'support_tickets' | 'support_messages' | 'payment_attempts' | 'payouts' | 'refunds';

/**
 * Subscribe to Supabase realtime changes on one or more tables.
 * Calls `onUpdate` (debounced) whenever a change arrives, or when the PWA is foregrounded.
 */
export function useRealtimeRefresh(
  tables: TableName[],
  onUpdate: () => void,
  channelName: string,
) {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (tables.length === 0) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const debouncedRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        onUpdateRef.current();
      }, 150);
    };

    // Auto-refresh when customer unlocks phone or returns to PWA
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        debouncedRefresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    let channel = supabase.channel(channelName);

    for (const table of tables) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        debouncedRefresh,
      );
    }

    channel.subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      supabase.removeChannel(channel);
    };
  }, [channelName, tables.join(',')]);
}

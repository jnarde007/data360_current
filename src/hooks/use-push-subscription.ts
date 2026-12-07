import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

// Standard VAPID Public Key (Safe to expose in frontend)
export const VAPID_PUBLIC_KEY = 'BBwUxX3q71Af7fXPBap6jEyLiyRHC73SMUPZCLN8CDSsxuwddmX6TazKND8Uq1etCxGAooeQ3oV1ON4UjD1BWqM';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushSubscription() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
      setIsSupported(true);
      if (Notification.permission === 'granted') {
        navigator.serviceWorker.ready.then(reg => {
          reg.pushManager.getSubscription().then(sub => {
            setIsSubscribed(!!sub);
          });
        });
      }
    }
  }, []);

  const subscribe = useCallback(async () => {
    if (!user?.id || !isSupported) return false;
    setLoading(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast({
          title: 'Notifications disabled',
          description: 'You can enable notifications in your browser settings to receive order and chat alerts.',
          variant: 'default',
        });
        setLoading(false);
        return false;
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();

      if (!sub) {
        const convertedVapidKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedVapidKey,
        });
      }

      const rawSub = sub.toJSON();
      if (!rawSub.endpoint || !rawSub.keys?.p256dh || !rawSub.keys?.auth) {
        throw new Error('Push keys missing from subscription');
      }

      // Upsert into push_subscriptions
      const { error } = await supabase.from('push_subscriptions' as any).upsert({
        user_id: user.id,
        customer_id: user.customer_id || null,
        endpoint: rawSub.endpoint,
        p256dh: rawSub.keys.p256dh,
        auth: rawSub.keys.auth,
        user_agent: navigator.userAgent.slice(0, 255),
        is_admin: user.is_admin || false,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'endpoint' });

      if (error) throw error;

      setIsSubscribed(true);
      toast({
        title: 'Push notifications active',
        description: 'You will now receive order and support updates on this device.',
        variant: 'success',
      });
      return true;
    } catch (err: any) {
      console.error('[Push Subscription] Failed:', err);
      toast({
        title: 'Subscription failed',
        description: err.message || 'Could not subscribe to push notifications.',
        variant: 'destructive',
      });
      return false;
    } finally {
      setLoading(false);
    }
  }, [user, isSupported, toast]);

  return { isSupported, isSubscribed, loading, subscribe };
}
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") || "BBwUxX3q71Af7fXPBap6jEyLiyRHC73SMUPZCLN8CDSsxuwddmX6TazKND8Uq1etCxGAooeQ3oV1ON4UjD1BWqM";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") || "TmoPnfRE0HhiF99KEvEvyQqVWNNL15PiAesqRuvheR0";
const VAPID_SUBJECT = "mailto:support@buy-data360.com";

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const payload = await req.json();
    const { target_type, target_id, type, title, message, metadata } = payload;

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    let query = supabaseAdmin.from("push_subscriptions").select("*");
    if (target_type === "admin") {
      query = query.eq("is_admin", true);
    } else if (target_type === "customer" && target_id) {
      query = query.or(`customer_id.eq.${target_id},user_id.eq.${target_id}`);
    } else {
      return new Response(JSON.stringify({ skipped: "No target" }), { headers: corsHeaders });
    }

    const { data: subs, error: subsErr } = await query;
    if (subsErr) throw subsErr;
    if (!subs || subs.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: "No active push subscriptions" }), { headers: corsHeaders });
    }

    let targetUrl = target_type === "admin" ? "/admin" : "/dashboard";
    const meta = metadata || {};
    if (type === "support") {
      const ticketId = meta.ticket_id || meta.entity_id;
      targetUrl = target_type === "admin"
        ? (ticketId ? `/admin/support?ticket=${ticketId}` : "/admin/support")
        : "/dashboard";
    } else if (type === "order_update" || type === "failure") {
      const orderId = meta.order_id || meta.short_id || meta.reference;
      targetUrl = target_type === "admin"
        ? (orderId ? `/admin/orders?order=${orderId}` : "/admin/orders")
        : (orderId ? `/orders?order=${orderId}` : "/orders");
    } else if (type === "wallet" || type === "topup_update" || type === "refund") {
      targetUrl = target_type === "admin" ? "/admin/wallet-ledger" : "/wallet";
    }

    const pushPayload = JSON.stringify({
      title: title || "DATA360",
      body: message || "",
      icon: "/favicon.png",
      badge: "/favicon.png",
      url: targetUrl,
      type,
      tag: meta.ticket_id ? `ticket-${meta.ticket_id}` : (meta.order_id ? `order-${meta.order_id}` : `notif-${payload.id || Date.now()}`),
    });

    const results = await Promise.allSettled(
      subs.map(async (sub) => {
        const pushSubscription = {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        };
        try {
          await webpush.sendNotification(pushSubscription, pushPayload);
          return { endpoint: sub.endpoint, success: true };
        } catch (err: any) {
          if (err.statusCode === 410 || err.statusCode === 404) {
            await supabaseAdmin.from("push_subscriptions").delete().eq("id", sub.id);
          }
          throw err;
        }
      })
    );

    const sent = results.filter(r => r.status === "fulfilled").length;
    return new Response(JSON.stringify({ sent, total: subs.length }), { headers: corsHeaders });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});
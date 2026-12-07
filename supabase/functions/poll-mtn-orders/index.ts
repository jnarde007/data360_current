import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { mapPowerGhStatus, mapPowerConnectStatus, mapPortal02Status } from "../_shared/mtn-provider-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // Find non-terminal MTN orders using Portal-02, POWER GH TOP, or PowerConnect
    const { data: orders, error } = await supabase
      .from("orders")
      .select("id, short_id, network, status, provider_name, provider_reference, provider_order_id, customer_id, bundle_size, total_amount, recipient_phone, buyer_phone")
      .in("provider_name", ["Portal-02", "POWER GH TOP", "PowerConnect"])
      .in("status", ["pending", "processing"])
      .not("provider_reference", "eq", "")
      .limit(50);

    if (error) throw error;
    if (!orders || orders.length === 0) {
      return new Response(
        JSON.stringify({ checked: 0, message: "No MTN orders to poll" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Load configs
    const { data: mtnConfig } = await supabase
      .from("network_api_configs")
      .select("api_key, api_base_url")
      .eq("network", "MTN")
      .maybeSingle();

    const powerGhKey = Deno.env.get("POWERGH_API_KEY");
    const powerConnectKey = Deno.env.get("POWERCONNECT_API_KEY");

    let updated = 0;
    let checked = 0;
    const results: any[] = [];

    for (const order of orders) {
      checked++;
      const ref = order.provider_reference;
      const currentLocalStatus = order.status;
      let mappedStatus: 'pending' | 'processing' | 'delivered' | 'failed' | 'refunded' = 'pending';
      let rawData: any = null;

      try {
        if (order.provider_name === 'Portal-02') {
          if (!mtnConfig?.api_key || !mtnConfig?.api_base_url) continue;
          const res = await fetch(`${mtnConfig.api_base_url}/order/status/${ref}`, {
            headers: { "x-api-key": mtnConfig.api_key, "Content-Type": "application/json" }
          });
          if (!res.ok) continue;
          rawData = await res.json();
          const orderObj = rawData.order || rawData;
          const itemStatus = Array.isArray(orderObj.items) && orderObj.items.length > 0 ? orderObj.items[0].status : null;
          mappedStatus = mapPortal02Status(itemStatus || orderObj.status || rawData.status || rawData.state);

        } else if (order.provider_name === 'POWER GH TOP') {
          if (!powerGhKey) continue;
          const res = await fetch(`https://www.powergh.top/api/v1/orders/${ref}`, {
            headers: { "Authorization": `Bearer ${powerGhKey}`, "Accept": "application/json" }
          });
          if (!res.ok) continue;
          rawData = await res.json();
          mappedStatus = mapPowerGhStatus(rawData.data?.status || rawData.status);

        } else if (order.provider_name === 'PowerConnect') {
          if (!powerConnectKey) continue;
          const res = await fetch(`https://powerconnectgh.com/api/v1/order-status/${ref}`, {
            headers: { "x-api-key": powerConnectKey }
          });
          if (!res.ok) continue;
          rawData = await res.json();
          mappedStatus = mapPowerConnectStatus(rawData.data?.status || rawData.status);
        }

        // Handle Status Transitions
        if (mappedStatus === 'refunded') {
          await supabase.from("orders").update({ provider_response: rawData }).eq("id", order.id);
          await supabase.functions.invoke("process-order-refund", {
            body: { order_id: order.id, provider_reference: ref, provider_name: order.provider_name, reason: "Provider auto-refund" }
          });
          updated++;
          results.push({ short_id: order.short_id, ref, status: "refunded" });

        } else if (mappedStatus === 'delivered' && currentLocalStatus !== 'delivered') {
          await supabase.from("orders").update({ status: "delivered", provider_response: rawData }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "delivered" });

          // Send delivery email
          if (order.customer_id) {
            fetch(`${supabaseUrl}/functions/v1/send-transactional-email`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${supabaseServiceKey}` },
              body: JSON.stringify({
                template: "order-delivered",
                customer_id: order.customer_id,
                data: {
                  short_id: order.short_id,
                  recipient_phone: order.recipient_phone,
                  network: order.network,
                  bundle_size: order.bundle_size,
                  total_amount: order.total_amount,
                },
              }),
            }).catch(() => {});
          }

        } else if (mappedStatus === 'failed' && currentLocalStatus !== 'failed') {
          await supabase.from("orders").update({ status: "failed", provider_response: rawData }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "failed" });

        } else if (mappedStatus === 'processing' && currentLocalStatus === 'pending') {
          await supabase.from("orders").update({ status: "processing", provider_response: rawData }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "processing" });

        } else if (mappedStatus === 'pending' && currentLocalStatus === 'processing') {
          // SYNC BACK TO PENDING: fixes orders stuck in processing when provider is pending
          await supabase.from("orders").update({ status: "pending", provider_response: rawData }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "pending_synced" });

        } else {
          results.push({ short_id: order.short_id, ref, status: mappedStatus, action: "no_change" });
        }

        if (checked < orders.length) await new Promise((r) => setTimeout(r, 100));

      } catch (err) {
        results.push({ short_id: order.short_id, error: String(err) });
      }
    }

    return new Response(JSON.stringify({ checked, updated, results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
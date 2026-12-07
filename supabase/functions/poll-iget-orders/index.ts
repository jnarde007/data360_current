import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { resolveIgetConfig } from "../_shared/iget-config.ts";
import { mapIgetStatus } from "../_shared/mtn-provider-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const { data: orders, error } = await supabase
      .from("orders")
      .select("id, short_id, network, status, provider_name, provider_reference, provider_order_id, customer_id, bundle_size, total_amount, recipient_phone, buyer_phone")
      .eq("provider_name", "iGet")
      .in("status", ["pending", "processing"])
      .not("provider_reference", "eq", "")
      .limit(50);

    if (error) throw error;
    if (!orders || orders.length === 0) {
      return new Response(JSON.stringify({ checked: 0, message: "No iGet orders to poll" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const igetNetworks = [...new Set(orders.map((o) => o.network))];
    const { data: configs } = await supabase
      .from("network_api_configs")
      .select("network, api_key, api_base_url")
      .in("network", [...new Set([...igetNetworks, "Telecel", "AirtelTigo"])]);

    const configMap: Record<string, { api_key: string; api_base_url: string }> = {};
    for (const network of igetNetworks) {
      const config = resolveIgetConfig(network, configs || [], Deno.env.get("IGET_API_KEY") || "");
      if (config.api_key && config.api_base_url) configMap[network] = config;
    }

    let updated = 0;
    let checked = 0;
    const results: any[] = [];

    for (const order of orders) {
      checked++;
      try {
        const config = configMap[order.network];
        if (!config) continue;
        const ref = order.provider_reference;
        const res = await fetch(`${config.api_base_url}/api/developer/orders/reference/${ref}`, {
          method: "GET",
          headers: { "X-API-Key": config.api_key },
        });

        if (!res.ok) continue;
        const data = await res.json();
        const igetOrder = data?.data?.order;
        if (!igetOrder) continue;

        const currentLocalStatus = order.status;
        const mappedStatus = mapIgetStatus(igetOrder.status);

        if (mappedStatus === "delivered" && currentLocalStatus !== "delivered") {
          await supabase.from("orders").update({ status: "delivered", provider_response: data.data }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "delivered" });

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

        } else if (mappedStatus === "failed" && currentLocalStatus !== "failed") {
          await supabase.from("orders").update({
            status: "failed",
            provider_response: { ...data.data, failure_reason: igetOrder.failureReason || "Unknown failure" },
          }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "failed" });

        } else if (mappedStatus === "processing" && currentLocalStatus === "pending") {
          await supabase.from("orders").update({ status: "processing", provider_response: data.data }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "processing" });

        } else if (mappedStatus === "pending" && currentLocalStatus === "processing") {
          // SYNC BACK TO PENDING: fixes orders stuck in processing when provider is pending
          await supabase.from("orders").update({ status: "pending", provider_response: data.data }).eq("id", order.id);
          updated++;
          results.push({ short_id: order.short_id, ref, status: "pending_synced" });

        } else {
          results.push({ short_id: order.short_id, ref, status: mappedStatus, action: "no_change" });
        }

        if (checked < orders.length) await new Promise((r) => setTimeout(r, 100));
      } catch (orderErr) {
        results.push({ short_id: order.short_id, error: String(orderErr) });
      }
    }

    return new Response(JSON.stringify({ checked, updated, results }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
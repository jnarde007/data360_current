import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { resolveIgetConfig } from "../_shared/iget-config.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STATUS_MAP: Record<string, string> = {
  completed: "delivered",
  delivered: "delivered",
  success: "delivered",
  successful: "delivered",
  failed: "failed",
  cancelled: "failed",
  rejected: "failed",
  processing: "processing",
  in_progress: "processing",
  pending: "pending",
  queued: "pending",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // Find all iGet orders still pending or processing
    const { data: orders, error } = await supabase
      .from("orders")
      .select("id, short_id, network, status, provider_name, provider_reference, provider_order_id, customer_id, bundle_size, total_amount, recipient_phone, buyer_phone")
      .eq("provider_name", "iGet")
      .in("status", ["pending", "processing"])
      .limit(50);

    if (error) throw error;
    if (!orders || orders.length === 0) {
      return new Response(
        JSON.stringify({ checked: 0, message: "No iGet orders to poll" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch configs for iGet networks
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

    if (Object.keys(configMap).length === 0) {
      return new Response(
        JSON.stringify({ error: "No iGet API configs found for networks: " + igetNetworks.join(", ") }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let pollSource = "cron";
    try {
      const body = await req.clone().json();
      if (body?.time === "fast-poll") pollSource = "fast-poll";
    } catch (_) {}

    let updated = 0;
    let checked = 0;
    const results: any[] = [];

    for (const order of orders) {
      checked++;
      try {
        const config = configMap[order.network];
        if (!config) {
          results.push({ short_id: order.short_id, error: `No config for network ${order.network}` });
          continue;
        }

        // Use provider_reference or fallback to short_id
        const ref = order.provider_reference || order.short_id;
        if (!ref) {
          results.push({ short_id: order.short_id, error: "Missing order reference" });
          continue;
        }

        const statusUrl = `${config.api_base_url}/api/developer/orders/reference/${encodeURIComponent(ref)}`;
        const res = await fetch(statusUrl, {
          method: "GET",
          headers: { "X-API-Key": config.api_key },
        });

        if (!res.ok) {
          const body = await res.text();
          console.error(`iGet status check failed for ${ref}:`, res.status, body);
          results.push({ short_id: order.short_id, ref, error: `HTTP ${res.status}` });
          continue;
        }

        const data = await res.json();
        const igetOrder = data?.data?.order || data?.data;
        if (!igetOrder) {
          results.push({ short_id: order.short_id, ref, error: "No order data in response" });
          continue;
        }

        // Normalise status string safely (lowercase, trim)
        const rawStatus = String(igetOrder.status || "").toLowerCase().trim();
        const targetStatus = STATUS_MAP[rawStatus] || null;
        const currentLocalStatus = order.status;

        console.log(JSON.stringify({
          event: "iget_poll_check",
          short_id: order.short_id,
          network: order.network,
          ref,
          raw_provider_status: rawStatus,
          mapped_target_status: targetStatus,
          current_local_status: currentLocalStatus,
        }));

        if (targetStatus === "delivered" && currentLocalStatus !== "delivered") {
          const { error: updateErr } = await supabase
            .from("orders")
            .update({
              status: "delivered",
              provider_response: data.data,
            })
            .eq("id", order.id);

          if (updateErr) {
            console.error(`Failed to mark ${order.short_id} delivered:`, updateErr);
            results.push({ short_id: order.short_id, ref, error: updateErr.message });
          } else {
            updated++;
            results.push({ short_id: order.short_id, ref, status: "delivered" });

            // Trigger delivery email
            try {
              await fetch(`${supabaseUrl}/functions/v1/send-transactional-email`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${supabaseServiceKey}`,
                },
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
              });
            } catch (_) {}
          }
        } else if (targetStatus === "failed" && currentLocalStatus !== "failed") {
          const reason = igetOrder.failureReason || igetOrder.reason || "Provider reported failure";
          const { error: updateErr } = await supabase
            .from("orders")
            .update({
              status: "failed",
              provider_response: { ...data.data, failure_reason: reason },
            })
            .eq("id", order.id);

          if (updateErr) {
            console.error(`Failed to mark ${order.short_id} failed:`, updateErr);
            results.push({ short_id: order.short_id, ref, error: updateErr.message });
          } else {
            updated++;
            results.push({ short_id: order.short_id, ref, status: "failed", reason });
          }
        } else if (targetStatus === "processing" && currentLocalStatus === "pending") {
          const { error: updateErr } = await supabase
            .from("orders")
            .update({ status: "processing", provider_response: data.data })
            .eq("id", order.id);

          if (!updateErr) {
            updated++;
            results.push({ short_id: order.short_id, ref, status: "processing" });
          }
        } else {
          results.push({ short_id: order.short_id, ref, status: rawStatus, action: "no_change" });
        }

        if (checked < orders.length) {
          await new Promise((r) => setTimeout(r, 100));
        }
      } catch (orderErr) {
        console.error(`Error polling order ${order.short_id}:`, orderErr);
        results.push({ short_id: order.short_id, error: String(orderErr) });
      }
    }

    return new Response(
      JSON.stringify({ checked, updated, results }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
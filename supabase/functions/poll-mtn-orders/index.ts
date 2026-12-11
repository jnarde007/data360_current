import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // 1. Fetch MTN config for Power Top
    const { data: config } = await supabase
      .from("network_api_configs")
      .select("api_key, api_base_url")
      .eq("network", "MTN")
      .maybeSingle();

    const apiKey = config?.api_key || Deno.env.get("POWERGH_API_KEY") || "";
    const baseUrl = (config?.api_base_url || "https://www.powergh.top").replace(/\/+$/, "");

    // 2. Fetch pending or processing Power Top orders
    const { data: orders, error: ordersErr } = await supabase
      .from("orders")
      .select("id, short_id, status, provider_name, provider_order_id, provider_reference, customer_id, phone, network")
      .in("provider_name", ["PowerTop", "Portal-02"])
      .in("status", ["pending", "processing"])
      .order("created_at", { ascending: true })
      .limit(50);

    if (ordersErr) throw ordersErr;
    if (!orders || orders.length === 0) {
      return new Response(JSON.stringify({ message: "No in-flight Power Top orders", polled: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results = [];

    for (const order of orders) {
      const orderRef = order.provider_order_id || order.provider_reference;
      if (!orderRef) continue;

      try {
        let isPowerTop = !baseUrl.includes("portal") && !order.provider_name?.includes("Portal");
        let statusUrl = isPowerTop
          ? `${baseUrl}/api/v1/orders/${encodeURIComponent(orderRef)}`
          : `${baseUrl}/order/status/${encodeURIComponent(orderRef)}`;

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (isPowerTop) {
          headers["Authorization"] = `Bearer ${apiKey}`;
        } else {
          headers["x-api-key"] = apiKey;
        }

        const res = await fetch(statusUrl, { headers });
        if (!res.ok) {
          results.push({ id: order.short_id, status: "http_error", code: res.status });
          continue;
        }

        const data = await res.json();
        const rawStatus = (
          data?.status ||
          data?.order?.status ||
          data?.data?.status ||
          ""
        ).toString().toUpperCase();

        let newStatus: string | null = null;
        if (["FULFILLED", "COMPLETED", "DELIVERED", "SUCCESS"].includes(rawStatus)) {
          newStatus = "delivered";
        } else if (["FAILED", "CANCELLED"].includes(rawStatus)) {
          newStatus = "failed";
        } else if (["REFUNDED"].includes(rawStatus)) {
          newStatus = "refunded";
        } else if (["PROCESSING", "PENDING"].includes(rawStatus)) {
          newStatus = "processing";
        }

        if (newStatus && newStatus !== order.status) {
          if (newStatus === "refunded") {
            await supabase.functions.invoke("process-order-refund", {
              body: {
                order_id: order.id,
                reason: `Provider auto-refund (${rawStatus})`,
                source: "powertop_poller",
              },
            });
          } else {
            await supabase
              .from("orders")
              .update({
                status: newStatus,
                provider_response: data,
                updated_at: new Date().toISOString(),
              })
              .eq("id", order.id);
          }
          results.push({ id: order.short_id, old: order.status, next: newStatus });
        } else {
          results.push({ id: order.short_id, status: rawStatus, changed: false });
        }
      } catch (err) {
        results.push({ id: order.short_id, error: String(err) });
      }

      await new Promise((r) => setTimeout(r, 100));
    }

    return new Response(JSON.stringify({ success: true, processed: results.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

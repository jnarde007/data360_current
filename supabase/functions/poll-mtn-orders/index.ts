import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import {
  isPowerGhProvider,
  matchPowerGhOrder,
  POWER_GH_PROVIDER_NAMES,
  type PowerGhOrder,
} from "../_shared/mtn-provider-policy.ts";

interface InFlightMtnOrder {
  id: string;
  short_id: string;
  network: string;
  status: string;
  provider_name: string;
  provider_reference: string | null;
  provider_order_id: string | null;
  customer_id: string | null;
  bundle_size: string | null;
  total_amount: number | null;
  recipient_phone: string | null;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function extractProviderStatus(data: any): string {
  return String(
    data?.status ||
    data?.order?.status ||
    data?.data?.status ||
    data?.data?.order?.status ||
    "",
  ).trim().toUpperCase();
}

function mapProviderStatus(status: string): string | null {
  if (["FULFILLED", "COMPLETED", "DELIVERED", "SUCCESS"].includes(status)) return "delivered";
  if (["FAILED", "CANCELLED"].includes(status)) return "failed";
  if (["REFUNDED", "REFUND", "REVERSED"].includes(status)) return "refunded";
  if (["PROCESSING", "PENDING", "PAID"].includes(status)) return "processing";
  return null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const configRes = await supabase
      .from("network_api_configs")
      .select("api_key, api_base_url")
      .eq("network", "MTN")
      .maybeSingle();

    if (configRes.error) throw configRes.error;

    const config = configRes.data;
    const powerGhApiKey = Deno.env.get("POWERGH_API_KEY") || config?.api_key || Deno.env.get("POWERTOP_API_KEY") || "";
    const baseUrl = (config?.api_base_url || "https://www.powergh.top").replace(/\/+$/, "");
    const orders: InFlightMtnOrder[] = [];
    const pageSize = 100;
    for (let from = 0; ; from += pageSize) {
      const { data: page, error } = await supabase
        .from("orders")
        .select("id, short_id, network, status, provider_name, provider_reference, provider_order_id, customer_id, bundle_size, total_amount, recipient_phone")
        .eq("network", "MTN")
        .in("provider_name", [...POWER_GH_PROVIDER_NAMES, "Portal-02"])
        .in("status", ["pending", "processing"])
        .order("created_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw error;
      if (!page?.length) break;
      orders.push(...page);
      if (page.length < pageSize) break;
    }

    if (!orders?.length) {
      return new Response(JSON.stringify({ checked: 0, updated: 0, message: "No in-flight MTN provider orders" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const powerGhOrders = orders.filter(order => isPowerGhProvider(order.provider_name));
    const portalOrders = orders.filter(order => order.provider_name === "Portal-02");
    if (powerGhOrders.length && !powerGhApiKey) {
      throw new Error("Power Top API key is not configured");
    }
    if (portalOrders.length && !config?.api_key) {
      throw new Error("MTN Portal-02 API key is not configured");
    }

    let providerOrders: PowerGhOrder[] = [];
    if (powerGhOrders.length) {
      const response = await fetch(`${baseUrl}/api/v1/orders?limit=100`, {
        headers: { Authorization: `Bearer ${powerGhApiKey}`, "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error(`Power GH order list failed with HTTP ${response.status}`);
      const ptData = await response.json();
      providerOrders = Array.isArray(ptData?.orders)
        ? ptData.orders
        : Array.isArray(ptData?.data) ? ptData.data : [];
    }

    let updated = 0;
    const results: Array<Record<string, unknown>> = [];

    for (const order of orders) {
      try {
        let providerResponse: any;
        let rawStatus: string;
        let providerOrderId = order.provider_order_id;

        if (order.provider_name === "Portal-02") {
          const orderReference = order.provider_order_id || order.provider_reference;
          if (!orderReference) {
            results.push({ short_id: order.short_id, changed: false, reason: "missing_provider_reference" });
            continue;
          }

          const response = await fetch(`${baseUrl}/order/status/${encodeURIComponent(orderReference)}`, {
            headers: { "Content-Type": "application/json", "x-api-key": config?.api_key || "" },
          });
          if (!response.ok) throw new Error(`Portal-02 status check failed with HTTP ${response.status}`);
          providerResponse = await response.json();
          rawStatus = extractProviderStatus(providerResponse);
        } else {
          const matched = matchPowerGhOrder(order, providerOrders);
          providerResponse = matched;
          rawStatus = extractProviderStatus(matched);
          providerOrderId = matched?.order_id || providerOrderId;

          if (!rawStatus) {
            const orderReference = order.provider_order_id || order.provider_reference;
            if (!orderReference) {
              results.push({ short_id: order.short_id, changed: false, reason: "missing_provider_reference" });
              continue;
            }

            const response = await fetch(`${baseUrl}/api/v1/orders/${encodeURIComponent(orderReference)}`, {
              headers: { Authorization: `Bearer ${powerGhApiKey}` },
            });
            if (!response.ok) throw new Error(`Power GH status check failed with HTTP ${response.status}`);
            providerResponse = await response.json();
            rawStatus = extractProviderStatus(providerResponse);
            providerOrderId = providerResponse?.order_id || providerResponse?.data?.order_id || providerOrderId;
          }
        }

        const newStatus = mapProviderStatus(rawStatus);
        if (!newStatus || newStatus === order.status) {
          results.push({ short_id: order.short_id, status: rawStatus || "unknown", changed: false });
          continue;
        }

        if (newStatus === "refunded") {
          const { data: refundResult, error: refundError } = await supabase.functions.invoke("process-order-refund", {
            body: {
              order_id: order.id,
              provider_reference: order.provider_reference || order.provider_order_id || "",
              provider_name: order.provider_name,
              reason: `Provider auto-refund (${rawStatus})`,
            },
          });
          if (refundError) throw refundError;
          if (!refundResult?.success) {
            results.push({ short_id: order.short_id, from: order.status, to: newStatus, error: refundResult?.error || "Refund processing failed" });
            continue;
          }
        } else {
          const { data: updatedOrder, error: updateError } = await supabase
            .from("orders")
            .update({
              status: newStatus,
              provider_response: providerResponse,
              provider_order_id: providerOrderId,
              updated_at: new Date().toISOString(),
            })
            .eq("id", order.id)
            .eq("status", order.status)
            .select("id")
            .maybeSingle();

          if (updateError) throw updateError;
          if (!updatedOrder) {
            results.push({ short_id: order.short_id, changed: false, reason: "status_changed_concurrently" });
            continue;
          }
        }

        updated++;
        results.push({ short_id: order.short_id, from: order.status, to: newStatus, provider_order_id: providerOrderId });

        if (newStatus === "delivered" && order.customer_id) {
          try {
            const emailResponse = await fetch(`${supabaseUrl}/functions/v1/send-transactional-email`, {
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
            });
            if (!emailResponse.ok) {
              console.error(`Delivery email failed for ${order.short_id}: HTTP ${emailResponse.status}`);
            }
          } catch (emailError) {
            console.error(`Delivery email failed for ${order.short_id}:`, errorMessage(emailError));
          }
        }
      } catch (orderError) {
        const message = errorMessage(orderError);
        console.error(`Failed to poll MTN order ${order.short_id}:`, message);
        results.push({ short_id: order.short_id, error: message });
      }

      await new Promise(resolve => setTimeout(resolve, 100));
    }

    return new Response(JSON.stringify({ success: true, checked: orders.length, updated, results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: errorMessage(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

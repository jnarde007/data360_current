import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { resolveMtnProvider, mustHoldMtnSubmission, validateMtnIgetPurchase, capacitiesFromCatalog, mapPowerGhStatus, mapPowerConnectStatus } from "../_shared/mtn-provider-policy.ts";
import { resolveIgetConfig } from "../_shared/iget-config.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function parseVolume(bundleSize: string): number | null {
  const match = bundleSize.match(/^(\d+(?:\.\d+)?)\s*GB$/i);
  return match ? parseFloat(match[1]) : null;
}

function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("233") && cleaned.length === 12) {
    return "0" + cleaned.slice(3);
  }
  if (cleaned.length === 9) {
    return "0" + cleaned;
  }
  return cleaned;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const reqBody = await req.json().catch(() => ({}));
    const { order_id } = reqBody;
    if (!order_id) {
      return new Response(JSON.stringify({ error: "order_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("*")
      .eq("id", order_id)
      .single();

    if (orderError || !order) {
      return new Response(JSON.stringify({ error: "Order not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (order.status === "submitting" && !reqBody?.admin_send) {
      return new Response(
        JSON.stringify({ success: false, message: "Order is already submitting" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const allowedStatuses = ["pending", "pending_confirmation", "submitting"];
    if (!allowedStatuses.includes(order.status) && !reqBody?.admin_send) {
      return new Response(
        JSON.stringify({ success: false, message: `Order status is '${order.status}', cannot deliver` }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (order.status === "pending_confirmation" && !reqBody?.admin_send) {
      const graceEnd = order.grace_period_ends_at ? new Date(order.grace_period_ends_at) : null;
      if (graceEnd && graceEnd > new Date()) {
        return new Response(
          JSON.stringify({ success: false, message: "Order is still within grace period" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const { data: claimData, error: claimError } = await supabase
      .from("orders")
      .update({
        status: "submitting",
        provider_submission_started_at: new Date().toISOString(),
      })
      .eq("id", order_id)
      .in("status", ["pending", "pending_confirmation", "submitting"])
      .select("id, status")
      .single();

    if (claimError || !claimData) {
      return new Response(
        JSON.stringify({ success: false, message: "Order was already claimed by another process" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: config } = await supabase
      .from("network_api_configs")
      .select("*")
      .eq("network", order.network)
      .maybeSingle();

    // Admin override / repin on "Send to API"
    if (order.network === 'MTN' && (order.provider_name === 'Manual' || reqBody?.admin_send === true)) {
      const { data: mtnSettings } = await supabase.from('mtn_provider_settings').select('*').eq('singleton', true).maybeSingle();
      const active = mtnSettings?.iget_api_enabled ? 'iGet'
        : mtnSettings?.powergh_api_enabled ? 'POWER GH TOP'
        : mtnSettings?.powerconnect_api_enabled ? 'PowerConnect'
        : mtnSettings?.portal02_api_enabled ? 'Portal-02'
        : null;

      if (active) {
        const bundleType = active === 'iGet' ? (mtnSettings?.iget_bundle_type || 'mtnup2u')
          : active === 'POWER GH TOP' ? (mtnSettings?.powergh_tier || 'mtn1')
          : active === 'PowerConnect' ? (mtnSettings?.powerconnect_product || 'mtn2')
          : null;

        await supabase.from('orders')
          .update({ provider_name: active, provider_bundle_type: bundleType, delivery_mode: 'api' })
          .eq('id', order_id);

        order.provider_name = active;
        order.provider_bundle_type = bundleType;
        order.delivery_mode = 'api';
      }
    }

    const extraParams = typeof config?.extra_params === "object" ? config.extra_params : {};
    const providerName = order.network === 'MTN'
      ? resolveMtnProvider(order)
      : (extraParams as Record<string, string>).provider || "Portal-02";

    if (order.network === 'MTN' && providerName === 'Manual') {
      await supabase
        .from("orders")
        .update({ delivery_mode: "manual", status: "pending", provider_submission_started_at: null })
        .eq("id", order_id);

      return new Response(
        JSON.stringify({ success: true, mode: "manual", message: "MTN API toggles OFF; order routed to manual fulfillment" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const volume = parseVolume(order.bundle_size);
    if (!volume) {
      await supabase
        .from("orders")
        .update({ status: "failed", provider_response: { error: "Invalid bundle size" } })
        .eq("id", order_id);
      return new Response(JSON.stringify({ error: "Invalid bundle size" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let providerUrl: string;
    let providerHeaders: Record<string, string>;
    let providerBody: Record<string, unknown>;

    if (providerName === "iGet") {
      const isMtn = order.network === 'MTN';
      let igetConfigs = [config];
      if (isMtn) {
        const { data: sharedCfg } = await supabase
          .from("network_api_configs")
          .select("network, api_key")
          .in("network", ["Telecel", "AirtelTigo"])
          .not("api_key", "is", null)
          .neq("api_key", "")
          .limit(1)
          .maybeSingle();
        igetConfigs = sharedCfg ? [config, sharedCfg] : [config];
      }
      const igetConfig = resolveIgetConfig(order.network, igetConfigs, Deno.env.get("IGET_API_KEY") || "");
      const igetApiKey = igetConfig.api_key;
      const bundleType = isMtn
        ? (order.provider_bundle_type || "mtnup2u")
        : (extraParams as Record<string, string>).bundle_type;

      if (!igetApiKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "IGET_API_KEY secret not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ error: "iGet API key not configured" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      providerUrl = `${igetConfig.api_base_url}/api/developer/orders/place`;
      providerHeaders = { "Content-Type": "application/json", "X-API-Key": igetApiKey };
      const igetWebhookUrl = ((extraParams as Record<string, string>).webhook_url || `${supabaseUrl}/functions/v1/order-webhook`).replace(/^http:/, "https:");
      providerBody = {
        recipientNumber: normalizePhone(order.recipient_phone),
        capacity: volume,
        bundleType,
        webhookUrl: igetWebhookUrl,
      };

    } else if (providerName === "POWER GH TOP") {
      const powerghKey = Deno.env.get("POWERGH_API_KEY");
      if (!powerghKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "POWERGH_API_KEY secret not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ error: "POWERGH_API_KEY secret not configured" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const service = order.provider_bundle_type || "mtn1";
      const pkgRes = await fetch(`https://www.powergh.top/api/v1/packages?service=${encodeURIComponent(service)}`, {
        headers: { "Authorization": `Bearer ${powerghKey}`, "Accept": "application/json" }
      });
      const pkgData = await pkgRes.json().catch(() => ({}));
      const packages = Array.isArray(pkgData.data) ? pkgData.data : (Array.isArray(pkgData) ? pkgData : []);
      const matchedPkg = packages.find((p: any) => {
        const pMb = Number(p.data_mb || 0);
        const pGb = pMb > 0 ? pMb / 1000 : parseVolume(p.name || "");
        return pGb === volume || (p.name && p.name.toUpperCase().includes(`${volume}GB`));
      });

      if (!matchedPkg || !matchedPkg.package_id) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: `No matching POWER GH package found for ${volume}GB` } }).eq("id", order_id);
        return new Response(JSON.stringify({ error: `Package not found for ${volume}GB on POWER GH TOP` }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      providerUrl = "https://www.powergh.top/api/v1/orders";
      providerHeaders = { "Content-Type": "application/json", "Authorization": `Bearer ${powerghKey}` };
      providerBody = {
        service,
        package_id: matchedPkg.package_id,
        phone: normalizePhone(order.recipient_phone),
        reference: order.short_id || order.id,
      };

    } else if (providerName === "PowerConnect") {
      const powerConnectKey = Deno.env.get("POWERCONNECT_API_KEY");
      if (!powerConnectKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "POWERCONNECT_API_KEY secret not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ error: "POWERCONNECT_API_KEY secret not configured" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const product = order.provider_bundle_type || "mtn2";
      providerUrl = "https://powerconnectgh.com/api/v1/purchase";
      providerHeaders = {
        "Content-Type": "application/json",
        "x-api-key": powerConnectKey,
      };
      providerBody = {
        network: "MTN",
        product,
        phoneNumber: normalizePhone(order.recipient_phone),
        capacity: `${volume}GB`,
        reference: order.short_id || order.id,
      };

    } else {
      // Portal-02
      const webhookUrl = (extraParams as Record<string, string>).webhook_url || `${supabaseUrl}/functions/v1/order-webhook`;
      providerUrl = `${config.api_base_url}/api/v1/orders`;
      providerHeaders = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.api_key}`,
      };
      providerBody = {
        network: order.network,
        recipient_phone: normalizePhone(order.recipient_phone),
        data_volume: volume,
        reference: order.short_id,
        webhook_url: webhookUrl,
      };
    }

    const providerRes = await fetch(providerUrl, {
      method: "POST",
      headers: providerHeaders,
      body: JSON.stringify(providerBody),
    });

    const providerData = await providerRes.json().catch(() => ({}));

    if (!providerRes.ok) {
      await supabase
        .from("orders")
        .update({
          status: "failed",
          provider_response: providerData,
          provider_submission_started_at: null,
        })
        .eq("id", order_id);

      return new Response(
        JSON.stringify({ success: false, error: "Provider rejected order", details: providerData }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let initialStatus = "processing";
    let providerRef = null;

    if (providerName === "PowerConnect") {
      initialStatus = mapPowerConnectStatus(providerData.status);
      providerRef = providerData.reference || null;
    } else if (providerName === "POWER GH TOP") {
      initialStatus = mapPowerGhStatus(providerData.status);
      providerRef = providerData.order_id || providerData.data?.order_id || null;
    } else if (providerName === "iGet") {
      const igetStatus = providerData.data?.order?.status || providerData.status;
      initialStatus = igetStatus === "completed" ? "delivered" : "processing";
      providerRef = providerData.data?.order?.id || providerData.order_id || null;
    } else {
      initialStatus = providerData.status === "completed" ? "delivered" : "processing";
      providerRef = providerData.order_id || providerData.reference || null;
    }

    await supabase
      .from("orders")
      .update({
        status: initialStatus,
        provider_name: providerName,
        provider_order_id: providerRef,
        provider_response: providerData,
        provider_submission_started_at: null,
      })
      .eq("id", order_id);

    return new Response(
      JSON.stringify({
        success: true,
        provider: providerName,
        status: initialStatus,
        reference: providerRef,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import { resolveIgetConfig } from "../_shared/iget-config.ts";
import {
  resolveMtnProvider,
  mustHoldMtnSubmission,
  validateMtnIgetPurchase,
  capacitiesFromCatalog,
  isPowerGhProvider,
  mapPowerGhStatus,
  mapPowerConnectStatus,
} from "../_shared/mtn-provider-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function parseVolume(bundleSize: string | null | undefined): number {
  if (!bundleSize) return 0;
  const match = bundleSize.match(/^(\d+(?:\.\d+)?)\s*GB$/i);
  return match ? parseFloat(match[1]) : 0;
}

function normalizeGhanaPhone(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("233")) {
    cleaned = "0" + cleaned.slice(3);
  }
  return cleaned;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const reqBody = await req.json().catch(() => ({}));
    const { order_id, admin_send, provider_override, bundle_type: overrideBundleType } = reqBody;
    const isAdminSend = admin_send === true;

    if (!order_id) {
      return new Response(JSON.stringify({ error: "Missing order_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Atomic claim: only claim orders in non-final statuses
    const claimableStatuses = isAdminSend
      ? ["pending", "pending_confirmation", "awaiting_manual_fulfillment", "submitting", "failed"]
      : ["pending", "pending_confirmation"];

    const { data: claimed, error: claimErr } = await supabase
      .from("orders")
      .update({ status: "submitting" })
      .eq("id", order_id)
      .in("status", claimableStatuses)
      .select("*");

    if (claimErr) {
      console.error("Atomic claim error:", claimErr);
      return new Response(JSON.stringify({ error: "Failed to claim order" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!claimed || claimed.length === 0) {
      const { data: current } = await supabase
        .from("orders")
        .select("status, delivery_mode, provider_name, short_id")
        .eq("id", order_id)
        .single();

      console.log(`Order ${order_id} could not be claimed; current status: ${current?.status}`);
      return new Response(
        JSON.stringify({
          success: true,
          skipped: true,
          current_status: current?.status,
          message: `Order is already in '${current?.status}' status`,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const order = claimed[0];

    // Grace period check: non-admin requests must wait
    if (!isAdminSend && order.grace_period_ends_at) {
      const graceEnd = new Date(order.grace_period_ends_at).getTime();
      if (Date.now() < graceEnd) {
        await supabase
          .from("orders")
          .update({ status: "pending_confirmation" })
          .eq("id", order_id);

        return new Response(
          JSON.stringify({
            success: true,
            in_grace_period: true,
            message: "Order is within grace period. Awaiting auto-dispatch or admin release.",
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Verification check for Paystack
    if (order.payment_method === "paystack" && order.payment_status !== "completed") {
      const { data: verifiedTx } = await supabase
        .from("paystack_transactions")
        .select("id, status")
        .eq("order_id", order_id)
        .eq("status", "success")
        .maybeSingle();

      if (!verifiedTx) {
        await supabase
          .from("orders")
          .update({ status: "rejected", provider_response: { error: "payment_not_verified_guard" } })
          .eq("id", order_id);

        return new Response(
          JSON.stringify({ error: "Order payment not verified." }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Fetch network config
    const { data: config } = await supabase
      .from("network_api_configs")
      .select("*")
      .eq("network", order.network)
      .single();

    // If Admin explicitly chose a provider override, re-pin immediately
    if (isAdminSend && provider_override) {
      let targetBundle = overrideBundleType;
      if (!targetBundle) {
        if (provider_override === 'POWER GH TOP') targetBundle = 'mtn1';
        else if (provider_override === 'PowerConnect') targetBundle = 'mtn2';
        else if (provider_override === 'iGet') targetBundle = order.network === 'MTN' ? 'mtnup2u' : (config?.extra_params?.bundle_type || 'default');
      }

      await supabase.from('orders').update({
        delivery_mode: 'api',
        provider_name: provider_override,
        provider_bundle_type: targetBundle,
        provider_submission_started_at: null,
        provider_submission_uncertain: false,
      }).eq('id', order_id);

      order.provider_name = provider_override;
      order.provider_bundle_type = targetBundle;
      order.delivery_mode = 'api';
      order.provider_submission_started_at = null;
      order.provider_submission_uncertain = false;
    }

    // If automated/customer order: check if global API is enabled
    if (!isAdminSend) {
      const mtnPinnedApi = order.network === 'MTN'
        && (order.provider_name === 'iGet' || order.provider_name === 'Portal-02' || order.provider_name === 'POWER GH TOP' || order.provider_name === 'PowerConnect')
        && !!order.provider_routing_version;
      const mtnPinnedManual = order.network === 'MTN' && order.provider_name === 'Manual';
      const apiDisabled = !config || mtnPinnedManual || (!mtnPinnedApi && !config.enabled);
      const networkUnavailable = !!config && config.available_for_purchase === false;

      if (apiDisabled || networkUnavailable) {
        await supabase
          .from("orders")
          .update({ delivery_mode: "manual", status: "pending" })
          .eq("id", order_id);

        return new Response(
          JSON.stringify({
            success: true,
            mode: "manual",
            message: networkUnavailable
              ? "Network unavailable for purchase, order routed to manual review"
              : "Network API not enabled, order is manual",
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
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

    const extraParams = typeof config?.extra_params === "object" ? config.extra_params : {};
    let providerName = provider_override || (order.network === 'MTN'
      ? resolveMtnProvider(order)
      : (extraParams as Record<string, string>).provider || "Portal-02");

    // If order was pinned manual and no override given, fallback to active provider or hold
    if (providerName === 'Manual' && !isAdminSend) {
      await supabase.from('orders').update({ status: 'pending', delivery_mode: 'manual' }).eq('id', order_id);
      return new Response(JSON.stringify({ success: true, mode: 'manual', message: 'Order held for manual processing' }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let providerUrl = "";
    let providerHeaders: Record<string, string> = {};
    let providerBody: Record<string, unknown> = {};

    const normalizedPhone = normalizeGhanaPhone(order.recipient_phone);

    // ================= DISPATCH TO CHOSEN PROVIDER =================
    if (providerName === "PowerConnect") {
      const apiKey = Deno.env.get("POWERCONNECT_API_KEY");
      if (!apiKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "POWERCONNECT_API_KEY not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ success: false, error: "POWERCONNECT_API_KEY not configured" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      providerUrl = "https://powerconnectgh.com/api/v1/purchase";
      providerHeaders = {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      };
      const product = order.provider_bundle_type || "mtn2";
      providerBody = {
        network: "MTN",
        product: product,
        phoneNumber: normalizedPhone,
        capacity: `${volume}GB`,
        reference: order.short_id,
      };

    } else if (isPowerGhProvider(providerName)) {
      const apiKey = Deno.env.get("POWERGH_API_KEY") || config?.api_key;
      if (!apiKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "POWERGH_API_KEY not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ success: false, error: "POWERGH_API_KEY not configured" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const service = order.provider_bundle_type || "mtn1";
      const pkgRes = await fetch(`https://www.powergh.top/api/v1/packages?service=${service}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const pkgData = await pkgRes.json();
      const packages: any[] = Array.isArray(pkgData?.packages) ? pkgData.packages : [];
      const targetMb1000 = Math.round(volume * 1000);
      const targetMb1024 = Math.round(volume * 1024);
      const matchedPkg = packages.find((p) => p.data_mb === targetMb1000 || p.data_mb === targetMb1024 || String(p.name).toLowerCase().includes(`${volume}gb`));

      if (!matchedPkg) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: `No package found on POWER GH TOP for ${volume}GB` } }).eq("id", order_id);
        return new Response(JSON.stringify({ success: false, error: `No matching package found for ${volume}GB on POWER GH TOP` }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      providerUrl = "https://www.powergh.top/api/v1/orders";
      providerHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      };
      providerBody = {
        service,
        package_id: matchedPkg.package_id,
        phone: normalizedPhone,
        reference: order.short_id,
      };

    } else if (providerName === "iGet") {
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
      const bundleType = isMtn ? (order.provider_bundle_type || "mtnup2u") : ((extraParams as Record<string, string>).bundle_type || "");

      if (!igetApiKey) {
        await supabase.from("orders").update({ status: "failed", provider_response: { error: "iGet API key not configured" } }).eq("id", order_id);
        return new Response(JSON.stringify({ success: false, error: "iGet API key not configured" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      providerUrl = `${igetConfig.api_base_url}/api/developer/orders/place`;
      providerHeaders = {
        "Content-Type": "application/json",
        "X-API-Key": igetApiKey,
      };
      const igetWebhookUrl = `${supabaseUrl}/functions/v1/order-webhook`;
      providerBody = {
        recipientNumber: normalizedPhone,
        capacity: volume,
        bundleType,
        webhookUrl: igetWebhookUrl,
      };

    } else {
      // Portal-02
      const webhookUrl = `${supabaseUrl}/functions/v1/order-webhook`;
      providerUrl = `${config?.api_base_url || 'https://portal02.com'}/order/${order.network.toLowerCase()}`;
      providerHeaders = {
        "Content-Type": "application/json",
        "x-api-key": config?.api_key || "",
      };
      providerBody = {
        type: "single",
        volume,
        phone: normalizedPhone,
        offerSlug: "master_beneficiary_data_bundle",
        webhookUrl,
      };
    }

    // Set submission started
    await supabase.from('orders').update({
      delivery_mode: 'api',
      provider_name: providerName,
      provider_submission_started_at: new Date().toISOString(),
      provider_submission_uncertain: false,
    }).eq('id', order_id);

    // Call provider API
    let providerRes: Response;
    try {
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 30_000);
      providerRes = await fetch(providerUrl, {
        method: "POST",
        headers: providerHeaders,
        body: JSON.stringify(providerBody),
        signal: ctrl.signal,
      });
      clearTimeout(timeout);
    } catch (fetchError) {
      await supabase.from('orders').update({
        status: 'failed',
        provider_submission_uncertain: true,
        provider_response: { error: 'SUBMISSION_UNCERTAIN', detail: (fetchError as Error).message },
      }).eq('id', order_id);
      return new Response(JSON.stringify({ success: false, error: 'Provider request timed out; order flagged for reconciliation' }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const providerData = await providerRes.json().catch(() => ({}));

    if (providerRes.ok && (providerData.success || providerData.status === 'processing' || providerData.reference || !providerData.error)) {
      let initialStatus = 'processing';
      if (isPowerGhProvider(providerName)) {
        initialStatus = mapPowerGhStatus(providerData.data?.status || providerData.status);
      } else if (providerName === 'PowerConnect') {
        initialStatus = mapPowerConnectStatus(providerData.status);
      } else if (providerName === 'iGet') {
        const rawStatus = providerData.data?.order?.status || providerData.status;
        initialStatus = (rawStatus || '').toLowerCase() === 'completed' ? 'delivered' : 'processing';
      } else {
        initialStatus = (providerData.status || '').toLowerCase() === 'completed' ? 'delivered' : 'processing';
      }

      const orderRef = providerData.reference || providerData.data?.order?.orderReference || providerData.data?.order_id || providerData.orderId || '';
      const orderIdVal = String(providerData.order_id || providerData.data?.order_id || providerData.data?.order?.id || providerData.data?.id || providerData.orderId || orderRef);

      await supabase.from('orders').update({
        status: initialStatus,
        delivery_mode: 'api',
        provider_name: providerName,
        provider_order_id: orderIdVal,
        provider_reference: orderRef,
        provider_response: providerData,
        provider_submission_uncertain: false,
      }).eq('id', order_id);

      return new Response(
        JSON.stringify({ success: true, mode: 'api', provider: providerName, reference: orderRef }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      const failureReason = providerData?.message || providerData?.error || "Provider rejected the order";
      await supabase.from('orders').update({
        status: 'failed',
        delivery_mode: 'api',
        provider_name: providerName,
        provider_response: providerData,
      }).eq('id', order_id);

      return new Response(
        JSON.stringify({ success: false, error: failureReason }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

  } catch (error) {
    console.error("deliver-order error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

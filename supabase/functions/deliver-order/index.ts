import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { resolveMtnProvider, mustHoldMtnSubmission, validateMtnIgetPurchase, capacitiesFromCatalog, mapPowerGhStatus } from "../_shared/mtn-provider-policy.ts";
import { resolveIgetConfig } from "../_shared/iget-config.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function normalizeGhanaPhone(phone: string): string {
  const cleaned = phone.replace(/\s+/g, "").replace(/^0/, "233");
  if (cleaned.startsWith("+")) return cleaned.slice(1);
  return cleaned;
}

function parseVolume(bundleSize: string): number | null {
  const match = bundleSize.match(/(\d+)/);
  return match ? parseInt(match[1]) : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const reqBody = await req.json();
    const { order_id } = reqBody;
    if (!order_id) {
      return new Response(JSON.stringify({ error: "Missing order_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const claimableStatuses = reqBody?.admin_send === true ? ["pending_confirmation", "pending", "submitting"] : ["pending_confirmation", "pending"];
    const { data: claimed, error: claimError } = await supabase
      .from("orders")
      .update({ status: "submitting" })
      .eq("id", order_id)
      .in("status", claimableStatuses)
      .or("provider_reference.is.null,provider_reference.eq.")
      .select("*");

    if (claimError || !claimed || claimed.length === 0) {
      const { data: existing } = await supabase
        .from("orders")
        .select("id, status, short_id, delivery_mode, provider_reference, provider_order_id")
        .eq("id", order_id)
        .maybeSingle();

      if (existing?.provider_reference || existing?.provider_order_id) {
        return new Response(
          JSON.stringify({ success: true, skipped: true, message: "Order already submitted to provider" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          error: "Order is not in a deliverable state or is already being processed",
          current_status: existing?.status,
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const order = claimed[0];

    // For MTN: check if submission must be held for reconciliation
    if (order.network === 'MTN' && mustHoldMtnSubmission(order)) {
      await supabase.from('orders').update({ status: 'pending', delivery_mode: 'manual' }).eq('id', order_id);
      return new Response(
        JSON.stringify({ success: false, held: true, error: "MTN order has in-flight submission evidence; held for admin review" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch network API config for legacy fallback / base URLs
    const { data: config } = await supabase
      .from("network_api_configs")
      .select("*")
      .eq("network", order.network)
      .maybeSingle();

    // Re-pin Manual MTN order if admin requested send-to-api
    if (order.network === 'MTN' && order.provider_name === 'Manual' && reqBody?.admin_send === true) {
      const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const { data: authData } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
      const uid = authData?.user?.id;
      const { data: adminRow } = uid
        ? await supabase.from('admin_users').select('id').eq('auth_user_id', uid).eq('status', 'active').maybeSingle()
        : { data: null };
      const { data: mtnSettings } = await supabase.from('mtn_provider_settings').select('*').eq('singleton', true).maybeSingle();
      
      let active: string | null = null;
      let bundleType: string | null = null;
      if (mtnSettings?.portal02_api_enabled) {
        active = 'Portal-02';
      } else if (mtnSettings?.iget_api_enabled) {
        active = 'iGet';
        bundleType = mtnSettings?.iget_bundle_type || 'mtnup2u';
      } else if (mtnSettings?.powergh_api_enabled) {
        active = 'POWER GH TOP';
        bundleType = mtnSettings?.powergh_tier || 'mtn1';
      } else if (mtnSettings?.powerconnect_api_enabled) {
        active = 'PowerConnect';
        bundleType = mtnSettings?.powerconnect_product || 'MTN-DATA';
      }

      if (adminRow && active && !mustHoldMtnSubmission(order)) {
        const { error: repinErr } = await supabase.from('orders')
          .update({ provider_name: active, provider_bundle_type: bundleType })
          .eq('id', order_id).eq('provider_name', 'Manual');
        if (!repinErr) {
          order.provider_name = active;
          order.provider_bundle_type = bundleType;
          console.log(JSON.stringify({ event: 'mtn_manual_repinned', order_id, short_id: order.short_id, provider: active, admin_id: adminRow.id }));
        }
      }
    }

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

    // API delivery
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

    const extraParams = typeof config.extra_params === "object" ? config.extra_params : {};
    const providerName = order.network === 'MTN'
      ? resolveMtnProvider(order)
      : (extraParams as Record<string, string>).provider || "Portal-02";

    if (order.network === 'MTN' && providerName === 'Manual') {
      await supabase.from('orders').update({ status: 'pending', delivery_mode: 'manual' }).eq('id', order_id);
      return new Response(JSON.stringify({ success: true, mode: 'manual', message: 'MTN order pinned to manual processing at creation' }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let providerUrl: string;
    let providerHeaders: Record<string, string>;
    let providerBody: Record<string, unknown>;

    if (providerName === "POWER GH TOP") {
      console.log(JSON.stringify({ event: "powergh_order_placement_started", order_id, short_id: order.short_id, volume }));
      const powerghKey = Deno.env.get("POWERGH_API_KEY");
      if (!powerghKey) {
        await supabase
          .from("orders")
          .update({ status: "failed", provider_response: { error: "POWERGH_API_KEY secret not configured" } })
          .eq("id", order_id);
        return new Response(JSON.stringify({ error: "POWERGH_API_KEY secret not configured" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const service = (order.provider_bundle_type || "mtn1").toLowerCase();
      const localPhone = order.recipient_phone.replace(/\s+/g, "").replace(/^\+?233/, "0");

      let packageId: number | null = null;
      try {
        const pkgRes = await fetch(`https://www.powergh.top/api/v1/packages?service=${service}`, {
          headers: { "Authorization": `Bearer ${powerghKey}` },
        });
        if (pkgRes.ok) {
          const pkgData = await pkgRes.json();
          const packages = pkgData.packages || [];
          const matched = packages.find((p: any) =>
            p.data_mb === volume * 1000 ||
            String(p.name).toLowerCase() === `${volume}gb` ||
            String(p.name).toLowerCase().includes(`${volume}gb`)
          );
          if (matched) packageId = matched.package_id;
        }
      } catch (e) {
        console.error("Failed to fetch POWER GH packages:", e);
      }

      if (!packageId) {
        await supabase
          .from("orders")
          .update({ status: "failed", provider_response: { error: `Could not match ${volume}GB to a package on POWER GH TOP (${service})` } })
          .eq("id", order_id);
        return new Response(JSON.stringify({ error: `Could not match package for ${volume}GB` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      providerUrl = "https://www.powergh.top/api/v1/orders";
      providerHeaders = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${powerghKey}`,
      };
      providerBody = {
        service,
        package_id: packageId,
        phone: localPhone,
        reference: order.short_id || order.id,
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
      const bundleType = isMtn
        ? (order.provider_bundle_type || "")
        : (extraParams as Record<string, string>).bundle_type;

      if (isMtn && !igetApiKey) {
        await supabase
          .from("orders")
          .update({ status: "failed", provider_response: { error: "IGET_API_KEY secret not configured" } })
          .eq("id", order_id);
        return new Response(JSON.stringify({ error: "iGet API key not configured" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (isMtn) {
        try {
          const { data: mtnItems } = await supabase
            .from("price_items")
            .select("product, size")
            .eq("network", "MTN");
          validateMtnIgetPurchase(order.recipient_phone, volume, bundleType, capacitiesFromCatalog(mtnItems || []));
        } catch (validationError) {
          await supabase
            .from("orders")
            .update({ status: "failed", provider_response: { error: (validationError as Error).message } })
            .eq("id", order_id);
          return new Response(JSON.stringify({ error: (validationError as Error).message }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      const igetBaseUrl = igetConfig.api_base_url;
      providerUrl = `${igetBaseUrl}/api/developer/orders/place`;
      providerHeaders = {
        "Content-Type": "application/json",
        "X-API-Key": igetApiKey,
      };
      const igetWebhookUrl = ((extraParams as Record<string, string>).webhook_url
        || `${supabaseUrl}/functions/v1/order-webhook`).replace(/^http:/, "https:");
      providerBody = {
        recipientNumber: order.recipient_phone,
        capacity: volume,
        bundleType,
        webhookUrl: igetWebhookUrl,
        webhook_url: igetWebhookUrl,
        callbackUrl: igetWebhookUrl,
      };

    } else {
      // Portal-02 API
      const webhookUrl = (extraParams as Record<string, string>).webhook_url || `${supabaseUrl}/functions/v1/order-webhook`;
      const normalizedPhone = normalizeGhanaPhone(order.recipient_phone);

      providerUrl = `${config.api_base_url}/order/${order.network.toLowerCase()}`;
      providerHeaders = {
        "Content-Type": "application/json",
        "x-api-key": config.api_key,
      };
      providerBody = {
        type: "single",
        volume,
        phone: normalizedPhone,
        offerSlug: "master_beneficiary_data_bundle",
        webhookUrl,
      };
    }

    if (order.network === 'MTN') {
      await supabase
        .from('orders')
        .update({ provider_submission_started_at: new Date().toISOString() })
        .eq('id', order_id);
    }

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
      if (order.network === 'MTN') {
        await supabase.from('orders').update({
          status: 'failed',
          provider_submission_uncertain: true,
          provider_response: { error: 'SUBMISSION_UNCERTAIN', detail: (fetchError as Error).message },
        }).eq('id', order_id);
        return new Response(JSON.stringify({ success: false, error: 'Provider request uncertain; order held for admin reconciliation', uncertain: true }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw fetchError;
    }

    const providerData = await providerRes.json();

    if (providerRes.ok && (providerData.success || !providerData.error)) {
      const statusMap: Record<string, string> = {
        pending: "pending",
        queued: "pending",
        processing: "processing",
        completed: "delivered",
        delivered: "delivered",
        success: "delivered",
        failed: "failed",
      };

      let initialStatus: string;
      if (providerName === "POWER GH TOP") {
        initialStatus = mapPowerGhStatus(providerData.status);
      } else if (providerName === "iGet") {
        const igetOrderStatus = providerData.data?.order?.status;
        const normalised = (igetOrderStatus || "").toLowerCase();
        initialStatus = normalised ? (statusMap[normalised] || "pending") : "pending";
      } else {
        const providerStatus = (providerData.status || providerData.state || "").toLowerCase();
        initialStatus = statusMap[providerStatus] || "pending";
      }

      const updateData: Record<string, unknown> = {
        delivery_mode: "api",
        provider_name: providerName,
        provider_response: providerData,
        status: initialStatus,
      };

      if (providerName === "POWER GH TOP") {
        updateData.provider_order_id = providerData.order_id || "";
        updateData.provider_reference = providerData.reference || order.short_id || "";
      } else if (providerName === "iGet" && providerData.data?.order) {
        updateData.provider_order_id = providerData.data.order.id || "";
        updateData.provider_reference = providerData.data.order.orderReference || "";
      } else {
        updateData.provider_order_id = providerData.orderId || "";
        updateData.provider_reference = providerData.reference || "";
      }

      await supabase.from("orders").update(updateData).eq("id", order_id);

      return new Response(
        JSON.stringify({ success: true, mode: "api", provider: providerName, provider_reference: updateData.provider_reference }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      const failureReason =
        providerData?.error ||
        providerData?.message ||
        "Provider could not fulfill the order";

      await supabase
        .from("orders")
        .update({
          delivery_mode: "api",
          provider_name: providerName,
          provider_response: providerData,
          status: "failed",
        })
        .eq("id", order_id);

      return new Response(
        JSON.stringify({ success: false, error: failureReason, auto_refund: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (error) {
    console.error("deliver-order error:", error);
    const msg = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});


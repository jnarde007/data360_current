import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import { resolveIgetConfig } from "../_shared/iget-config.ts";
import {
  canAdminRepinManualMtnOrder,
  isPowerGhProvider,
  isPowerTopService,
  MTN_IGET_BUNDLE_TYPES,
  matchPowerTopPackage,
  buildPowerTopOrderPayload,
  shouldHoldForManualDelivery,
  type PowerTopCatalogPackage,
  extractPowerGhOrderId,
  extractPowerGhReference,
  extractPowerGhStatus,
  mapPowerGhStatus,
  normalizePowerGhBaseUrl,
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

function canonicalMtnProvider(provider: string | null | undefined): "PowerTop" | "iGet" | null {
  if (!provider) return null;
  if (isPowerGhProvider(provider) || provider === "PowerTop" || provider === "PowerGH" || provider === "Portal-02") {
    return "PowerTop";
  }
  if (provider === "iGet") return "iGet";
  return null;
}

function powerTopPackagesFrom(data: unknown): PowerTopCatalogPackage[] {
  if (!data || typeof data !== "object") return [];
  const record = data as Record<string, unknown>;
  const nested = record.data;
  const nestedRecord = nested && typeof nested === "object" && !Array.isArray(nested)
    ? nested as Record<string, unknown>
    : null;
  const packages = Array.isArray(record.packages)
    ? record.packages
    : Array.isArray(nested)
      ? nested
      : nestedRecord && Array.isArray(nestedRecord.packages)
        ? nestedRecord.packages
        : [];
  return packages.filter((item): item is PowerTopCatalogPackage =>
    Boolean(item && typeof item === "object" && !Array.isArray(item))
  );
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
    const {
      order_id,
      admin_send,
      provider_override: requestedProviderOverride,
      target_provider: targetProvider,
      provider: legacyProviderField,
      bundle_type: overrideBundleType,
      powertop_service: requestedPowerTopService,
    } = reqBody;

    const requestedAdminProvider = requestedProviderOverride || targetProvider || legacyProviderField;
    let isAdminSend = false;
    let adminUserId: string | null = null;
    let adminRecordId: string | null = null;

    if (!order_id) {
      return new Response(JSON.stringify({ error: "Missing order_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (admin_send === true) {
      const authHeader = req.headers.get("authorization") || "";
      const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (!tokenMatch) {
        return new Response(JSON.stringify({ error: "Authenticated admin access required" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: userData, error: authError } = await supabase.auth.getUser(tokenMatch[1]);
      if (authError || !userData.user) {
        return new Response(JSON.stringify({ error: "Authenticated admin access required" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: adminRecord, error: adminError } = await supabase
        .from("admin_users")
        .select("id")
        .eq("auth_user_id", userData.user.id)
        .eq("status", "active")
        .maybeSingle();
      if (adminError) throw adminError;
      if (!adminRecord) {
        return new Response(JSON.stringify({ error: "Active admin access required" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      isAdminSend = true;
      adminUserId = userData.user.id;
      adminRecordId = adminRecord.id;
    }

    let preflightManualMtnStatus: string | null = null;
    if (isAdminSend) {
      const { data: preflightOrder, error: preflightError } = await supabase
        .from("orders")
        .select("id, network, provider_name, provider_routing_version, status, provider_submission_reference, provider_submission_started_at, provider_submission_uncertain, provider_reference, provider_order_id")
        .eq("id", order_id)
        .maybeSingle();
      if (preflightError) throw preflightError;
      if (!preflightOrder) {
        return new Response(JSON.stringify({ error: "Order not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (preflightOrder.network === "MTN" && preflightOrder.provider_name === "Manual") {
        if (!canAdminRepinManualMtnOrder(preflightOrder)) {
          return new Response(
            JSON.stringify({ error: "This MTN order already has submission evidence or has already been re-pinned once." }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const chosenProvider = canonicalMtnProvider(requestedAdminProvider);
        if (!chosenProvider) {
          return new Response(
            JSON.stringify({ error: "Select PowerTop or iGet in the Send to API dialog for Manual MTN orders." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        preflightManualMtnStatus = preflightOrder.status;
      } else if (preflightOrder.network === "MTN" && requestedAdminProvider) {
        const pinnedProvider = canonicalMtnProvider(preflightOrder.provider_name);
        const requestedProvider = canonicalMtnProvider(requestedAdminProvider);
        const hasConfirmedReference = Boolean(
          preflightOrder.provider_reference ||
          preflightOrder.provider_order_id ||
          preflightOrder.provider_submission_uncertain
        );
        // Only block switching if the order has an active/confirmed provider reference
        if (hasConfirmedReference && requestedProvider && pinnedProvider && requestedProvider !== pinnedProvider) {
          return new Response(
            JSON.stringify({ error: "MTN order already has an active or confirmed provider reference; it cannot be switched." }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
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

    // Fetch MTN provider settings
    const { data: mtnSettingsRow } = await supabase
      .from("mtn_provider_settings")
      .select("*")
      .eq("singleton", true)
      .maybeSingle();

    const mtnSettings = mtnSettingsRow as {
      powertop_api_enabled?: boolean;
      portal02_api_enabled?: boolean;
      powertop_service?: string;
      iget_api_enabled?: boolean;
      iget_bundle_type?: string;
    } | null;

    // Admin can choose or switch provider for an MTN order if no active reference exists
    if (isAdminSend && order.network === "MTN") {
      const restoreManualOrderStatus = async () => {
        const { error: restoreError } = await supabase
          .from("orders")
          .update({ status: preflightManualMtnStatus || "pending" })
          .eq("id", order_id)
          .eq("status", "submitting");
        if (restoreError) console.error("Could not restore MTN order status:", restoreError);
      };

      const requestedTarget = canonicalMtnProvider(requestedAdminProvider);
      const activeFallback = (mtnSettings?.powertop_api_enabled || mtnSettings?.portal02_api_enabled)
        ? "PowerTop"
        : mtnSettings?.iget_api_enabled
          ? "iGet"
          : null;
      const chosenProvider = requestedTarget || activeFallback;

      if (!chosenProvider) {
        await restoreManualOrderStatus();
        return new Response(
          JSON.stringify({ error: "Select PowerTop or iGet in the Send to API dialog for MTN orders." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const savedPowerTopService = mtnSettings?.powertop_service || "";
      const candidatePowerTopService = requestedPowerTopService || overrideBundleType || savedPowerTopService || "mtn1";
      const candidateIgetBundleType = overrideBundleType || mtnSettings?.iget_bundle_type || "mtnup2u";

      if (
        (chosenProvider === "PowerTop" && !isPowerTopService(candidatePowerTopService)) ||
        (chosenProvider === "iGet" && !MTN_IGET_BUNDLE_TYPES.some(b => b === candidateIgetBundleType))
      ) {
        await restoreManualOrderStatus();
        return new Response(
          JSON.stringify({ error: "The selected MTN service tier is invalid." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const bundleType = chosenProvider === "PowerTop" ? candidatePowerTopService : candidateIgetBundleType;

      const { data: repinnedOrder, error: repinError } = await supabase
        .from("orders")
        .update({
          delivery_mode: "api",
          provider_name: chosenProvider,
          provider_bundle_type: bundleType,
          provider_routing_version: 1,
          provider_submission_started_at: null,
          provider_submission_uncertain: false,
        })
        .eq("id", order_id)
        .select("*")
        .maybeSingle();

      if (repinError || !repinnedOrder) {
        console.error("MTN order re-pin failed:", repinError);
        await restoreManualOrderStatus();

        return new Response(
          JSON.stringify({ error: repinError?.message || "MTN order could not be re-pinned." }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      Object.assign(order, repinnedOrder);
      console.log(JSON.stringify({
        event: "mtn_admin_provider_routed",
        order_id,
        short_id: order.short_id,
        provider: chosenProvider,
        service_or_bundle: bundleType,
        admin_id: adminRecordId,
        admin_auth_user_id: adminUserId,
      }));
    }

    // Non-MTN admin overrides retain their existing behavior
    if (isAdminSend && requestedAdminProvider && order.network !== "MTN") {
      let targetBundle = overrideBundleType;
      if (!targetBundle) {
        if (isPowerGhProvider(requestedAdminProvider)) targetBundle = "mtn1";
        else if (requestedAdminProvider === "iGet") targetBundle = config?.extra_params?.bundle_type || "default";
      }

      await supabase.from("orders").update({
        delivery_mode: "api",
        provider_name: requestedAdminProvider,
        provider_bundle_type: targetBundle,
        provider_submission_started_at: null,
        provider_submission_uncertain: false,
      }).eq("id", order_id);

      order.provider_name = requestedAdminProvider;
      order.provider_bundle_type = targetBundle;
      order.delivery_mode = "api";
      order.provider_submission_started_at = null;
      order.provider_submission_uncertain = false;
    }

    // Automated/customer order routing: global toggles govern automated checkout only.
    if (!isAdminSend) {
      const isPowertopOn = Boolean(mtnSettings?.powertop_api_enabled || mtnSettings?.portal02_api_enabled);
      const isIgetOn = Boolean(mtnSettings?.iget_api_enabled);
      const mtnUnassignedApiEnabled = order.network === "MTN"
        && !order.provider_name
        && !order.provider_routing_version
        && (isPowertopOn || isIgetOn);
      const mtnPinnedApi = order.network === "MTN"
        && (
          (order.provider_name === "iGet" || isPowerGhProvider(order.provider_name))
          || mtnUnassignedApiEnabled
        );
      const mtnPinnedManual = order.network === "MTN" && order.provider_name === "Manual";
      const networkAvailable = order.network === "MTN" || config?.available_for_purchase !== false;
      const apiDisabled = shouldHoldForManualDelivery({
        mtnPinnedApi,
        mtnPinnedManual,
        networkApiEnabled: config?.enabled === true,
        networkAvailable,
      });

      if (apiDisabled) {
        await supabase
          .from("orders")
          .update({ delivery_mode: "manual", status: "pending" })
          .eq("id", order_id);

        return new Response(
          JSON.stringify({
            success: true,
            mode: "manual",
            message: !networkAvailable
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

    const activeMtnProvider = (mtnSettings?.powertop_api_enabled || mtnSettings?.portal02_api_enabled)
      ? "PowerTop"
      : mtnSettings?.iget_api_enabled
        ? "iGet"
        : null;
    const pinnedMtnProvider = order.network === "MTN"
      ? canonicalMtnProvider(order.provider_name)
      : null;

    const providerName = order.network === "MTN"
      ? (pinnedMtnProvider || (order.provider_name === "Manual" ? "Manual" : activeMtnProvider) || "Manual")
      : (requestedAdminProvider || (extraParams as Record<string, string>).provider || "iGet");

    if (providerName === "Manual") {
      await supabase.from("orders").update({ status: "pending", delivery_mode: "manual" }).eq("id", order_id);
      return new Response(JSON.stringify({ success: true, mode: "manual", message: "Order held for manual processing" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let providerUrl = "";
    let providerHeaders: Record<string, string> = {};
    let providerBody: Record<string, unknown> = {};

    const normalizedPhone = normalizeGhanaPhone(order.recipient_phone);
    const holdForManualReview = async (reason: string, detail?: string) => {
      const providerResponse = {
        error: reason,
        ...(detail ? { detail } : {}),
        manual_fallback: true,
      };
      const { error } = await supabase
        .from("orders")
        .update({
          status: "pending",
          delivery_mode: "manual",
          provider_response: providerResponse,
        })
        .eq("id", order_id);
      if (error) throw error;
      return new Response(JSON.stringify({
        success: true,
        mode: "manual",
        message: `${reason}; order held for manual review.`,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    };

    // ================= DISPATCH TO CHOSEN PROVIDER =================
    if (isPowerGhProvider(providerName)) {
      const apiKey = Deno.env.get("POWERGH_API_KEY") || Deno.env.get("POWERTOP_API_KEY") || config?.api_key;
      if (!apiKey) {
        return holdForManualReview("PowerTop API key is not configured");
      }

      const powerTopBaseUrl = normalizePowerGhBaseUrl(config?.api_base_url);
      const requestedService = order.provider_bundle_type || mtnSettings?.powertop_service || "mtn1";
      if (!isPowerTopService(requestedService)) {
        await supabase.from("orders").update({
          status: "failed",
          provider_response: { error: `Unsupported PowerTop service: ${requestedService}` },
        }).eq("id", order_id);
        return new Response(JSON.stringify({ success: false, error: "Unsupported PowerTop service" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const service = requestedService;
      const catalogUrl = new URL(`${powerTopBaseUrl}/api/v1/packages`);
      catalogUrl.searchParams.set("service", service);
      let pkgRes: Response;
      let pkgData: Record<string, unknown> | null;
      const catalogController = new AbortController();
      const catalogTimeout = setTimeout(() => catalogController.abort(), 15_000);
      try {
        pkgRes = await fetch(catalogUrl, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: catalogController.signal,
        });
        pkgData = await pkgRes.json().catch(() => null);
      } catch (catalogError) {
        const detail = catalogError instanceof Error ? catalogError.message : String(catalogError);
        console.error("PowerTop package catalog request failed:", detail);
        return holdForManualReview("PowerTop package catalog request failed", detail);
      } finally {
        clearTimeout(catalogTimeout);
      }
      if (!pkgRes.ok) {
        const detail = typeof pkgData?.error === "string"
          ? pkgData.error
          : typeof pkgData?.message === "string"
            ? pkgData.message
            : `HTTP ${pkgRes.status}`;
        return holdForManualReview("PowerTop package catalog request failed", detail);
      }
      const packages = powerTopPackagesFrom(pkgData);
      const matchedPkg = matchPowerTopPackage(packages, service, volume);

      if (!matchedPkg || matchedPkg.package_id === null || matchedPkg.package_id === undefined) {
        return holdForManualReview(`No PowerTop package found for ${volume}GB on ${service}`);
      }

      providerUrl = `${powerTopBaseUrl}/api/v1/orders`;
      providerHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      };
      providerBody = buildPowerTopOrderPayload({
        service,
        packageId: matchedPkg.package_id,
        phone: normalizedPhone,
        reference: order.short_id,
      });

    } else if (providerName === "iGet") {
      const isMtn = order.network === "MTN";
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
        return holdForManualReview("iGet API key is not configured");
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
    }

    if (!providerUrl) {
      await supabase.from("orders").update({
        status: "failed",
        provider_response: { error: `Unsupported delivery provider: ${providerName || "not configured"}` },
      }).eq("id", order_id);
      return new Response(JSON.stringify({ success: false, error: "Unsupported delivery provider" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Set submission started
    await supabase.from("orders").update({
      delivery_mode: "api",
      provider_name: providerName,
      provider_submission_started_at: new Date().toISOString(),
      provider_submission_uncertain: false,
    }).eq("id", order_id);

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
      await supabase.from("orders").update({
        status: "failed",
        provider_submission_uncertain: true,
        provider_response: { error: "SUBMISSION_UNCERTAIN", detail: (fetchError as Error).message },
      }).eq("id", order_id);
      return new Response(JSON.stringify({ success: false, error: "Provider request timed out; order flagged for reconciliation" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const providerData = await providerRes.json().catch(() => ({}));

    if (providerRes.ok && (providerData.success || providerData.status === "processing" || providerData.reference || (!providerData.error && providerData.status !== "failed"))) {
      let initialStatus = "processing";
      if (isPowerGhProvider(providerName)) {
        initialStatus = mapPowerGhStatus(extractPowerGhStatus(providerData));
      } else if (providerName === "iGet") {
        const rawStatus = providerData.data?.order?.status || providerData.status;
        initialStatus = (rawStatus || "").toLowerCase() === "completed" ? "delivered" : "processing";
      }

      const isPowerTopOrder = isPowerGhProvider(providerName);
      const orderRef = isPowerTopOrder
        ? extractPowerGhReference(providerData, order.short_id) || ""
        : providerData.reference || providerData.data?.order?.orderReference || providerData.data?.order_id || providerData.orderId || "";
      const orderIdVal = isPowerTopOrder
        ? extractPowerGhOrderId(providerData)
        : String(providerData.order_id || providerData.data?.order_id || providerData.data?.order?.id || providerData.data?.id || providerData.orderId || orderRef);

      const { data: savedOrder, error: saveOrderError } = await supabase.from("orders").update({
        status: initialStatus,
        delivery_mode: "api",
        provider_name: providerName,
        provider_order_id: orderIdVal,
        provider_reference: orderRef || null,
        provider_response: providerData,
        provider_submission_uncertain: false,
      }).eq("id", order_id).select("id").maybeSingle();

      if (saveOrderError || !savedOrder) {
        console.error("Provider accepted an order but DATA360 could not persist its response", {
          order_id,
          provider_order_id: orderIdVal,
          error: saveOrderError?.message || "Order row was not updated",
        });
        return new Response(
          JSON.stringify({ success: false, error: "Provider accepted the order but local status could not be saved; manual reconciliation is required." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, mode: "api", provider: providerName, reference: orderRef }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      const failureReason = providerData?.message || providerData?.error || "Provider rejected the order";
      const failureType = (providerData?.type || "").toString().toUpperCase();

      // Check if failure was due to insufficient provider balance / wallet
      const isInsufficientFunds = /insufficient.*(balance|funds|wallet)|low.*balance|wallet.*balance.*low|not enough.*(balance|funds)/i.test(
        `${failureReason} ${failureType} ${JSON.stringify(providerData)}`
      );

      if (isInsufficientFunds) {
        // DO NOT FAIL PERMANENTLY OR AUTO-REFUND.
        // Route to Manual queue so admin can re-route to another provider or retry when topped up.
        const providerDisplayName = isPowerGhProvider(providerName) ? "PowerTop" : providerName;
        await supabase
          .from("orders")
          .update({
            delivery_mode: "manual",
            status: "pending",
            provider_submission_started_at: null,
            provider_submission_uncertain: false,
            provider_response: {
              error: "INSUFFICIENT_PROVIDER_BALANCE",
              provider: providerDisplayName,
              detail: failureReason,
              timestamp: new Date().toISOString(),
            },
          })
          .eq("id", order_id);

        console.log(JSON.stringify({
          event: "deliver_order_insufficient_funds_routed_manual",
          order_id,
          short_id: order.short_id,
          network: order.network,
          provider: providerDisplayName,
          reason: failureReason,
          timestamp: new Date().toISOString(),
        }));

        return new Response(
          JSON.stringify({
            success: false,
            routed_to_manual: true,
            error: `${providerDisplayName} has insufficient balance. Order moved to Manual for Admin review.`,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Other failure (invalid phone, blocked number): mark as failed
      await supabase.from("orders").update({
        status: "failed",
        delivery_mode: "api",
        provider_name: providerName,
        provider_response: providerData,
      }).eq("id", order_id);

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

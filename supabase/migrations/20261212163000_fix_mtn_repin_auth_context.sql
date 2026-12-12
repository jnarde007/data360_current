CREATE OR REPLACE FUNCTION public.enforce_mtn_order_pinning()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_uid uuid;
  v_is_admin boolean := false;
  v_role text := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    coalesce(auth.role(), '')
  );
  v_new_provider text;
  v_old_provider text;
BEGIN
  IF NEW.network IS DISTINCT FROM 'MTN' THEN
    RETURN NEW;
  END IF;

  v_old_provider := coalesce(OLD.provider_name, '');
  v_new_provider := coalesce(NEW.provider_name, '');

  IF v_old_provider <> '' AND v_old_provider <> 'Manual'
     AND v_new_provider IS DISTINCT FROM OLD.provider_name THEN
    RAISE EXCEPTION 'MTN provider pins are immutable once assigned (% -> %)', v_old_provider, v_new_provider
      USING ERRCODE = 'P0001';
  END IF;

  IF v_old_provider = 'Manual' AND v_new_provider <> 'Manual' AND v_new_provider <> '' THEN
    IF v_new_provider NOT IN ('PowerTop', 'powergh', 'iGet') THEN
      RAISE EXCEPTION 'Invalid MTN re-pin target provider: %', v_new_provider
        USING ERRCODE = 'P0001';
    END IF;

    IF coalesce(OLD.provider_routing_version, 1) > 2 THEN
      RAISE EXCEPTION 'MTN Manual order has already been re-pinned once'
        USING ERRCODE = 'P0001';
    END IF;

    IF coalesce(OLD.provider_submission_reference, '') <> ''
       OR OLD.provider_submission_started_at IS NOT NULL
       OR coalesce(OLD.provider_submission_uncertain, false)
       OR coalesce(OLD.provider_reference, '') <> ''
       OR coalesce(OLD.provider_order_id, '') <> '' THEN
      RAISE EXCEPTION 'Cannot re-pin an MTN order that already has submission evidence'
        USING ERRCODE = 'P0001';
    END IF;

    v_uid := auth.uid();
    IF v_uid IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.admin_users au
        WHERE au.auth_user_id = v_uid
          AND au.status = 'active'
      ) INTO v_is_admin;

      IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Active admin privileges required to re-pin MTN orders'
          USING ERRCODE = '42501';
      END IF;
    ELSIF v_role NOT IN ('service_role', 'postgres', 'supabase_admin')
          AND current_user NOT IN ('postgres', 'supabase_admin') THEN
      RAISE EXCEPTION 'Unauthorized MTN order re-pin attempt'
        USING ERRCODE = '42501';
    END IF;

    NEW.provider_routing_version := GREATEST(coalesce(OLD.provider_routing_version, 1) + 1, 2);

    IF to_regclass('public.admin_audit_logs') IS NOT NULL THEN
      INSERT INTO public.admin_audit_logs (
        admin_auth_user_id,
        action,
        entity_type,
        entity_id,
        metadata
      )
      VALUES (
        v_uid,
        'mtn_manual_order_repinned',
        'order',
        NEW.id,
        jsonb_build_object(
          'short_id', NEW.short_id,
          'from_provider', OLD.provider_name,
          'to_provider', NEW.provider_name,
          'provider_bundle_type', NEW.provider_bundle_type,
          'routing_version', NEW.provider_routing_version
        )
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_mtn_order_pinning() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_mtn_order_pinning ON public.orders;
CREATE TRIGGER trg_enforce_mtn_order_pinning
BEFORE UPDATE OF provider_name, provider_bundle_type, provider_routing_version ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.enforce_mtn_order_pinning();

NOTIFY pgrst, 'reload schema';
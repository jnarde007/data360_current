DROP TRIGGER IF EXISTS trg_pin_mtn_provider ON public.orders;

CREATE OR REPLACE FUNCTION public.enforce_mtn_order_pinning()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_uid uuid;
  v_is_admin boolean := false;
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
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
    ELSIF v_role <> 'service_role' THEN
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

CREATE OR REPLACE FUNCTION public.pin_mtn_order_provider()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_settings public.mtn_provider_settings%ROWTYPE;
  v_active text;
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.network='MTN' THEN
      SELECT * INTO v_settings
      FROM public.mtn_provider_settings
      WHERE singleton=true
      FOR SHARE;

      IF COALESCE(v_settings.powertop_api_enabled,false) THEN
        NEW.provider_name:='PowerTop';
        NEW.provider_bundle_type:=COALESCE(v_settings.powertop_service,'mtn1');
      ELSIF COALESCE(v_settings.iget_api_enabled,false) THEN
        NEW.provider_name:='iGet';
        NEW.provider_bundle_type:=COALESCE(v_settings.iget_bundle_type,'mtnup2u');
      ELSE
        NEW.provider_name:='Manual';
        NEW.provider_bundle_type:=NULL;
      END IF;
      NEW.provider_routing_version:=1;
      NEW.provider_submission_reference:=NULL;
      NEW.provider_submission_started_at:=NULL;
      NEW.provider_submission_uncertain:=false;
    END IF;
  ELSIF OLD.network='MTN' AND (COALESCE(OLD.provider_routing_version,0)>=1 OR OLD.provider_name='Manual') THEN
    IF NEW.provider_name IS DISTINCT FROM OLD.provider_name
      OR NEW.provider_bundle_type IS DISTINCT FROM OLD.provider_bundle_type
      OR NEW.network IS DISTINCT FROM OLD.network
      OR NEW.provider_routing_version IS DISTINCT FROM OLD.provider_routing_version
    THEN
      SELECT * INTO v_settings
      FROM public.mtn_provider_settings
      WHERE singleton=true;

      v_active := CASE
        WHEN COALESCE(v_settings.powertop_api_enabled,false) THEN 'PowerTop'
        WHEN COALESCE(v_settings.iget_api_enabled,false) THEN 'iGet'
        ELSE NULL
      END;

      IF NOT (
        OLD.provider_name='Manual'
        AND v_active IS NOT NULL
        AND NEW.provider_name=v_active
        AND NEW.network=OLD.network
        AND NEW.provider_routing_version=GREATEST(COALESCE(OLD.provider_routing_version,1)+1,2)
        AND COALESCE(OLD.provider_routing_version,0) IN (0,1,2)
        AND (
          (v_active='PowerTop' AND COALESCE(NEW.provider_bundle_type,'') IN ('mtn1','mtn2','mtn3'))
          OR (v_active='iGet' AND COALESCE(NEW.provider_bundle_type,'') IN ('mtnup2u','mtn-justforu','mtn-fibre'))
        )
        AND COALESCE(OLD.provider_submission_reference,'')=''
        AND OLD.provider_submission_started_at IS NULL
        AND NOT COALESCE(OLD.provider_submission_uncertain,false)
        AND COALESCE(OLD.provider_reference,'')=''
        AND COALESCE(OLD.provider_order_id,'')=''
        AND NEW.provider_submission_reference IS NOT DISTINCT FROM OLD.provider_submission_reference
        AND NEW.provider_submission_started_at IS NOT DISTINCT FROM OLD.provider_submission_started_at
        AND NEW.provider_submission_uncertain IS NOT DISTINCT FROM OLD.provider_submission_uncertain
        AND OLD.status IN ('pending','pending_confirmation','awaiting_manual_fulfillment','submitting')
      ) THEN
        RAISE EXCEPTION 'MTN provider and bundle type are immutable after order creation';
      END IF;
    END IF;

    IF OLD.provider_submission_reference IS NOT NULL
      AND NEW.provider_submission_reference IS DISTINCT FROM OLD.provider_submission_reference
    THEN
      RAISE EXCEPTION 'Provider submission reference is immutable';
    END IF;
    IF OLD.provider_submission_started_at IS NOT NULL
      AND NEW.provider_submission_started_at IS DISTINCT FROM OLD.provider_submission_started_at
    THEN
      RAISE EXCEPTION 'Provider submission start is immutable';
    END IF;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.pin_mtn_order_provider() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_pin_mtn_order_provider ON public.orders;
CREATE TRIGGER trg_pin_mtn_order_provider
BEFORE INSERT OR UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.pin_mtn_order_provider();

NOTIFY pgrst, 'reload schema';

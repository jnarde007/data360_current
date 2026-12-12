DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='mtn_provider_settings' AND column_name='portal02_api_enabled'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='mtn_provider_settings' AND column_name='powertop_api_enabled'
  ) THEN
    ALTER TABLE public.mtn_provider_settings RENAME COLUMN portal02_api_enabled TO powertop_api_enabled;
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='mtn_provider_settings' AND column_name='portal02_api_enabled'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='mtn_provider_settings' AND column_name='powertop_api_enabled'
  ) THEN
    ALTER TABLE public.mtn_provider_settings DROP COLUMN portal02_api_enabled;
  END IF;
END $$;

ALTER TABLE public.mtn_provider_settings
  ADD COLUMN IF NOT EXISTS powertop_api_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.mtn_provider_settings
  ADD COLUMN IF NOT EXISTS powertop_service text NOT NULL DEFAULT 'mtn1';
ALTER TABLE public.mtn_provider_settings
  DROP CONSTRAINT IF EXISTS mtn_provider_mutual_exclusion;
ALTER TABLE public.mtn_provider_settings
  ADD CONSTRAINT mtn_provider_mutual_exclusion
  CHECK (NOT (powertop_api_enabled AND iget_api_enabled));

DO $$
DECLARE
  v_constraint record;
BEGIN
  FOR v_constraint IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid='public.mtn_provider_settings'::regclass
      AND contype='c'
      AND pg_get_constraintdef(oid) ILIKE '%active_provider%'
  LOOP
    EXECUTE format('ALTER TABLE public.mtn_provider_settings DROP CONSTRAINT %I', v_constraint.conname);
  END LOOP;
END $$;

ALTER TABLE public.mtn_provider_settings
  ALTER COLUMN active_provider SET DEFAULT 'PowerTop';
UPDATE public.mtn_provider_settings
SET active_provider=CASE
  WHEN powertop_api_enabled THEN 'PowerTop'
  WHEN iget_api_enabled THEN 'iGet'
  ELSE 'Manual'
END;
ALTER TABLE public.mtn_provider_settings
  ADD CONSTRAINT mtn_provider_settings_active_provider_check
  CHECK (active_provider IN ('PowerTop','iGet','Manual'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='mtn_powertop_service_check'
      AND conrelid='public.mtn_provider_settings'::regclass
  ) THEN
    ALTER TABLE public.mtn_provider_settings
      ADD CONSTRAINT mtn_powertop_service_check
      CHECK (powertop_service IN ('mtn1','mtn2','mtn3'));
  END IF;
END $$;

COMMENT ON COLUMN public.mtn_provider_settings.powertop_service
  IS 'PowerTop MTN catalog service pinned to new orders and Manual-order re-pins.';

CREATE OR REPLACE FUNCTION public.admin_get_mtn_provider_management()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_settings public.mtn_provider_settings%ROWTYPE;
  v_balance public.provider_balance_current%ROWTYPE;
  v_configured boolean;
  v_admin_name text;
  v_mode text;
  v_provider text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE auth_user_id=auth.uid() AND status='active' AND role='Super Admin'
  ) THEN
    RAISE EXCEPTION 'Super Admin access required' USING ERRCODE='42501';
  END IF;

  SELECT * INTO v_settings FROM public.mtn_provider_settings WHERE singleton=true;
  SELECT * INTO v_balance FROM public.provider_balance_current WHERE provider='PowerTop';
  SELECT EXISTS (
    SELECT 1 FROM public.network_api_configs
    WHERE network='MTN' AND api_base_url<>'' AND api_key<>''
  ) INTO v_configured;
  SELECT name INTO v_admin_name FROM public.admin_users WHERE id=v_settings.switched_by;

  v_provider := CASE
    WHEN COALESCE(v_settings.powertop_api_enabled,false) THEN 'PowerTop'
    WHEN COALESCE(v_settings.iget_api_enabled,false) THEN 'iGet'
    ELSE 'Manual'
  END;
  v_mode := CASE
    WHEN v_provider='PowerTop' THEN 'POWERTOP AUTOMATIC DELIVERY'
    WHEN v_provider='iGet' THEN 'IGET AUTOMATIC DELIVERY'
    ELSE 'MANUAL PROCESSING'
  END;

  RETURN jsonb_build_object(
    'powertop_api_enabled',COALESCE(v_settings.powertop_api_enabled,false),
    'iget_api_enabled',COALESCE(v_settings.iget_api_enabled,false),
    'delivery_mode',v_mode,
    'active_provider',v_provider,
    'powertop_service',COALESCE(v_settings.powertop_service,'mtn1'),
    'iget_bundle_type',COALESCE(v_settings.iget_bundle_type,'mtnup2u'),
    'switched_at',v_settings.switched_at,
    'switched_by_name',v_admin_name,
    'powertop_configured',v_configured,
    'powertop_last_check',v_balance.last_checked_at,
    'powertop_last_status',v_balance.status,
    'iget_activation_ready',true,
    'iget_connection_status','reuses verified AT/Telecel iGet integration',
    'iget_blocker',NULL
  );
END $$;

REVOKE ALL ON FUNCTION public.admin_get_mtn_provider_management() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_get_mtn_provider_management() TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.admin_switch_mtn_provider(
  p_provider text,
  p_bundle_type text,
  p_expected_provider text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_admin_id uuid;
  v_settings public.mtn_provider_settings%ROWTYPE;
  v_powertop boolean;
  v_iget boolean;
  v_current text;
BEGIN
  SELECT id INTO v_admin_id
  FROM public.admin_users
  WHERE auth_user_id=auth.uid() AND status='active' AND role='Super Admin';
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Super Admin access required' USING ERRCODE='42501';
  END IF;

  IF p_provider IS NULL OR p_provider NOT IN ('PowerTop','iGet','Manual') OR p_bundle_type IS NULL THEN
    RAISE EXCEPTION 'Invalid MTN provider or service type' USING ERRCODE='22023';
  END IF;
  IF p_provider='PowerTop' AND p_bundle_type NOT IN ('mtn1','mtn2','mtn3') THEN
    RAISE EXCEPTION 'Invalid PowerTop service type' USING ERRCODE='22023';
  ELSIF p_provider='iGet' AND p_bundle_type NOT IN ('mtnup2u','mtn-justforu','mtn-fibre') THEN
    RAISE EXCEPTION 'Invalid iGet bundle type' USING ERRCODE='22023';
  ELSIF p_provider='Manual' AND p_bundle_type NOT IN ('mtn1','mtn2','mtn3','mtnup2u','mtn-justforu','mtn-fibre') THEN
    RAISE EXCEPTION 'Invalid MTN service type' USING ERRCODE='22023';
  END IF;

  INSERT INTO public.mtn_provider_settings(singleton)
  VALUES(true)
  ON CONFLICT(singleton) DO NOTHING;
  SELECT * INTO v_settings
  FROM public.mtn_provider_settings
  WHERE singleton=true
  FOR UPDATE;

  v_current := CASE
    WHEN v_settings.powertop_api_enabled THEN 'PowerTop'
    WHEN v_settings.iget_api_enabled THEN 'iGet'
    ELSE 'Manual'
  END;
  IF p_expected_provider IS DISTINCT FROM v_current THEN
    RAISE EXCEPTION 'Provider changed by another administrator; refresh and confirm again';
  END IF;

  v_powertop := p_provider='PowerTop';
  v_iget := p_provider='iGet';
  UPDATE public.mtn_provider_settings
  SET active_provider=p_provider,
      powertop_api_enabled=v_powertop,
      iget_api_enabled=v_iget,
      powertop_service=CASE WHEN v_powertop THEN p_bundle_type ELSE powertop_service END,
      iget_bundle_type=CASE WHEN v_iget THEN p_bundle_type ELSE iget_bundle_type END,
      switched_at=now(),
      switched_by=v_admin_id
  WHERE singleton=true;

  INSERT INTO public.admin_activity_logs(admin_id,action,target_type,target_id,details)
  VALUES(
    v_admin_id,
    'switch_mtn_provider',
    'mtn_provider',
    'MTN',
    jsonb_build_object(
      'previous_provider',v_current,
      'new_provider',p_provider,
      'powertop_service',CASE WHEN v_powertop THEN p_bundle_type ELSE v_settings.powertop_service END,
      'iget_bundle_type',CASE WHEN v_iget THEN p_bundle_type ELSE v_settings.iget_bundle_type END
    )
  );

  RETURN public.admin_get_mtn_provider_management();
END $$;

REVOKE ALL ON FUNCTION public.admin_switch_mtn_provider(text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_switch_mtn_provider(text,text,text) TO authenticated,service_role;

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
  ELSIF OLD.network='MTN' AND (OLD.provider_routing_version=1 OR OLD.provider_name='Manual') THEN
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
        AND NEW.provider_routing_version=1
        AND COALESCE(OLD.provider_routing_version,0) IN (0,1)
        AND NEW.provider_bundle_type IS NOT DISTINCT FROM CASE
          WHEN v_active='PowerTop' THEN COALESCE(v_settings.powertop_service,'mtn1')
          WHEN v_active='iGet' THEN COALESCE(v_settings.iget_bundle_type,'mtnup2u')
          ELSE NULL
        END
        AND COALESCE(OLD.provider_submission_reference,'')=''
        AND OLD.provider_submission_started_at IS NULL
        AND NOT OLD.provider_submission_uncertain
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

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
UPDATE public.mtn_provider_settings
SET iget_api_enabled=false
WHERE powertop_api_enabled AND iget_api_enabled;
ALTER TABLE public.mtn_provider_settings
  DROP CONSTRAINT IF EXISTS mtn_provider_mutual_exclusion;
ALTER TABLE public.mtn_provider_settings
  ADD CONSTRAINT mtn_provider_mutual_exclusion
  CHECK (NOT (powertop_api_enabled AND iget_api_enabled));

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

NOTIFY pgrst, 'reload schema';

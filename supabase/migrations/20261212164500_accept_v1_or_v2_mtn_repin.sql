CREATE OR REPLACE FUNCTION public.pin_mtn_order_provider()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_settings public.mtn_provider_settings%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.network = 'MTN' THEN
      SELECT * INTO v_settings
      FROM public.mtn_provider_settings
      WHERE singleton = true
      FOR SHARE;

      IF COALESCE(v_settings.powertop_api_enabled, false) THEN
        NEW.provider_name := 'PowerTop';
        NEW.provider_bundle_type := COALESCE(v_settings.powertop_service, 'mtn1');
      ELSIF COALESCE(v_settings.iget_api_enabled, false) THEN
        NEW.provider_name := 'iGet';
        NEW.provider_bundle_type := COALESCE(v_settings.iget_bundle_type, 'mtnup2u');
      ELSE
        NEW.provider_name := 'Manual';
        NEW.provider_bundle_type := NULL;
      END IF;
      NEW.provider_routing_version := 1;
      NEW.provider_submission_reference := NULL;
      NEW.provider_submission_started_at := NULL;
      NEW.provider_submission_uncertain := false;
    END IF;
  ELSIF OLD.network = 'MTN' AND (COALESCE(OLD.provider_routing_version, 0) >= 1 OR OLD.provider_name = 'Manual') THEN
    IF NEW.provider_name IS DISTINCT FROM OLD.provider_name
      OR NEW.provider_bundle_type IS DISTINCT FROM OLD.provider_bundle_type
      OR NEW.network IS DISTINCT FROM OLD.network
      OR NEW.provider_routing_version IS DISTINCT FROM OLD.provider_routing_version
    THEN
      IF NOT (
        OLD.provider_name = 'Manual'
        AND NEW.provider_name IN ('PowerTop', 'powergh', 'iGet')
        AND NEW.network = OLD.network
        AND COALESCE(NEW.provider_routing_version, 2) IN (1, 2)
        AND COALESCE(OLD.provider_routing_version, 0) IN (0, 1, 2)
        AND (
          (NEW.provider_name IN ('PowerTop', 'powergh') AND COALESCE(NEW.provider_bundle_type, '') IN ('mtn1', 'mtn2', 'mtn3'))
          OR (NEW.provider_name = 'iGet' AND COALESCE(NEW.provider_bundle_type, '') IN ('mtnup2u', 'mtn-justforu', 'mtn-fibre'))
        )
        AND COALESCE(OLD.provider_submission_reference, '') = ''
        AND OLD.provider_submission_started_at IS NULL
        AND NOT COALESCE(OLD.provider_submission_uncertain, false)
        AND COALESCE(OLD.provider_reference, '') = ''
        AND COALESCE(OLD.provider_order_id, '') = ''
        AND NEW.provider_submission_reference IS NOT DISTINCT FROM OLD.provider_submission_reference
        AND NEW.provider_submission_started_at IS NOT DISTINCT FROM OLD.provider_submission_started_at
        AND NEW.provider_submission_uncertain IS NOT DISTINCT FROM OLD.provider_submission_uncertain
        AND OLD.status IN ('pending', 'pending_confirmation', 'awaiting_manual_fulfillment', 'submitting', 'failed')
      ) THEN
        RAISE EXCEPTION 'MTN provider and bundle type are immutable after order creation';
      END IF;
      NEW.provider_routing_version := GREATEST(COALESCE(OLD.provider_routing_version, 1) + 1, 2);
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

REVOKE ALL ON FUNCTION public.pin_mtn_order_provider() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_pin_mtn_order_provider ON public.orders;
CREATE TRIGGER trg_pin_mtn_order_provider
BEFORE INSERT OR UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.pin_mtn_order_provider();

NOTIFY pgrst, 'reload schema';